//! Build the URL of a request up to its query: the path a template and its
//! slots describe, on the provider's own host or on one the caller gave.

use serde_json::Value;

use crate::drivers::Entropy;
use crate::encode::{encode_path_keeping_slashes, encode_uri_component, form_encode};
use crate::error::{Error, ErrorKind};
use crate::json::{js_coerce, js_trim};
use crate::request::{credential_text, get_path, holds, is_truthy, Context, Input};
use crate::spec::{AppendSlot, BaseRule, HttpBinding, PathSlot};

fn encode_path_value(value: &str, encode: &str) -> String {
    match encode {
        "raw" => value.to_string(),
        "path" => encode_path_keeping_slashes(value),
        "form" => form_encode(value),
        "colons" => encode_uri_component(value).replace("%3A", ":"),
        // A provider's own encoder: `encodeURIComponent` with `:` and `@` kept.
        "segment" => encode_uri_component(value)
            .replace("%3A", ":")
            .replace("%40", "@"),
        _ => encode_uri_component(value),
    }
}

/// A path given as a list, or as text with slashes in it: every piece
/// trimmed, the empty ones dropped, the others encoded.
fn encode_segments(value: Option<&Value>) -> String {
    let pieces: Vec<String> = match value {
        Some(Value::Array(items)) => items.iter().map(js_coerce).collect(),
        Some(other) => js_coerce(other).split('/').map(str::to_string).collect(),
        None => Vec::new(),
    };
    let encoded: Vec<String> = pieces
        .iter()
        .map(|piece| js_trim(piece))
        .filter(|piece| !piece.is_empty())
        .map(encode_uri_component)
        .collect();
    encoded.join("/")
}

/// What an overriding base URL puts before the rest of the URL.
fn base_prefix(rule: &BaseRule, base_url: &str) -> String {
    if rule.mode.as_deref() == Some("origin") {
        return url_origin(base_url);
    }
    let trimmed = trim_trailing_slashes(base_url);
    let dropped = rule
        .drops
        .as_deref()
        .and_then(|end| trimmed.strip_suffix(end));
    match dropped {
        Some(rest) => format!("{rest}/"),
        None if rule.keeps_slash == Some(true) => base_url.to_string(),
        None => trimmed.to_string(),
    }
}

/// The base URL the caller gave for this endpoint, and what it replaces: an
/// option for the endpoint's own host goes before the general one.
fn given_base<'a>(
    binding: &'a HttpBinding,
    context: &'a Context,
) -> Option<(&'a BaseRule, &'a str)> {
    let own = binding
        .options
        .iter()
        .filter(|rule| rule.base.at.is_some())
        .find_map(|rule| Some((&rule.base, context.option_str(&rule.name)?)));
    own.or_else(|| Some((&binding.base, context.base_url.as_deref()?)))
}

fn trim_trailing_slashes(url: &str) -> &str {
    url.trim_end_matches('/')
}

/// The origin of an absolute URL: scheme, host and port.
pub fn url_origin(url: &str) -> String {
    let Some(scheme_end) = url.find("://") else {
        return url.to_string();
    };
    let rest = &url[scheme_end + 3..];
    let end = rest.find(['/', '?', '#']).unwrap_or(rest.len());
    format!("{}{}", &url[..scheme_end + 3], &rest[..end])
}

struct Renderer<'a> {
    binding: &'a HttpBinding,
    input: &'a Input,
    /// The request as the binding's rewrites leave it.
    body: Option<&'a Value>,
    context: &'a Context,
    consumed: Vec<String>,
}

impl<'a> Renderer<'a> {
    fn slot_value(&mut self, slot: &PathSlot) -> Option<String> {
        match slot.from.as_str() {
            "positional" => {
                let name = slot.name.as_deref()?;
                self.input.positional.get(name).cloned()
            }
            "field" => {
                let path = slot.path.as_deref()?;
                if path.len() == 1 {
                    self.consumed.push(path[0].clone());
                }
                let given = get_path(self.body, path);
                match given.filter(|value| !value.is_null()) {
                    Some(value) => Some(js_coerce(value)),
                    None => stand_in(slot, self.context).or_else(|| given.map(js_coerce)),
                }
            }
            "credential" => Some(credential_text(self.binding, self.context).to_string()),
            _ => slot.value.clone(),
        }
    }

    /// Whether JavaScript would take the slot's value as true.
    fn slot_is_truthy(&self, slot: &PathSlot) -> bool {
        match slot.from.as_str() {
            "positional" => slot
                .name
                .as_deref()
                .and_then(|name| self.input.positional.get(name))
                .is_some_and(|value| !value.is_empty()),
            "field" => slot
                .path
                .as_deref()
                .is_some_and(|path| is_truthy(get_path(self.body, path))),
            "credential" => self
                .context
                .credential
                .as_deref()
                .is_some_and(|value| !value.is_empty()),
            _ => slot.value.as_deref().is_some_and(|value| !value.is_empty()),
        }
    }

    /// One placeholder's text. A slot with a `prefix` is an optional piece
    /// of the path: `value ? prefix + value : ""`.
    fn slot_text(&mut self, slot: &PathSlot) -> String {
        // JavaScript's String(undefined) is what a missing value renders as;
        // the caller-facing check happens earlier.
        let value = self
            .slot_value(slot)
            .unwrap_or_else(|| "undefined".to_string());
        let encoded = match (slot.encode.as_str(), slot.path.as_deref()) {
            ("segments", Some(path)) => encode_segments(get_path(self.body, path)),
            _ => encode_path_value(&mapped(slot, value), &slot.encode),
        };
        match &slot.prefix {
            Some(prefix) if self.slot_is_truthy(slot) => format!("{prefix}{encoded}"),
            Some(_) => String::new(),
            None => encoded,
        }
    }

    /// A base URL with the first placeholder of the name its rule gives
    /// filled, if there is one.
    fn filled(&mut self, rule: &BaseRule, base_url: &str) -> String {
        let Some(name) = &rule.fills else {
            return base_url.to_string();
        };
        let place = format!("{{{name}}}");
        let text = self.render(&place);
        base_url.replacen(&place, &text, 1)
    }

    /// Fill every `{placeholder}` of `template` that names a slot.
    fn render(&mut self, template: &str) -> String {
        let mut out = String::with_capacity(template.len());
        let mut rest = template;
        while let Some(open) = rest.find('{') {
            let Some(close) = rest[open..].find('}') else {
                break;
            };
            let name = &rest[open + 1..open + close];
            out.push_str(&rest[..open]);
            let is_word = !name.is_empty()
                && name
                    .bytes()
                    .all(|byte| byte.is_ascii_alphanumeric() || byte == b'_');
            match (is_word, self.binding.path.get(name)) {
                (true, Some(slot)) => out.push_str(&self.slot_text(slot)),
                _ => out.push_str(&rest[open..=open + close]),
            }
            rest = &rest[open + close + 1..];
        }
        out.push_str(rest);
        out
    }
}

/// The text a slot's value stands for, or the value itself.
fn mapped(slot: &PathSlot, value: String) -> String {
    let Some(map) = &slot.map else {
        return value;
    };
    match map.values.get(&value) {
        Some(known) => known.clone(),
        None => map.other.replace("{value}", &value),
    }
}

/// What stands in for a path field the request leaves out: a constant, or a
/// value made up for this one request.
fn stand_in(slot: &PathSlot, context: &Context) -> Option<String> {
    match slot.generate.as_deref() {
        // filebin.net: a new bin for every upload that names none.
        Some("filebin-bin") => {
            let random = Entropy::new(&context.entropy).fraction();
            let suffix = base36_fraction(random, 6);
            Some(format!(
                "apicity-{}-{suffix}",
                context.now_ms.unwrap_or_default()
            ))
        }
        _ => slot.default.clone(),
    }
}

/// `value.toString(36).slice(2, 2 + digits)` for a fraction in `[0, 1)`.
fn base36_fraction(value: f64, digits: usize) -> String {
    let mut rest = value;
    let mut out = String::new();
    while out.len() < digits && rest > 0.0 {
        rest *= 36.0;
        let digit = rest.floor();
        rest -= digit;
        out.push(char::from_digit(digit as u32, 36).unwrap_or('0'));
    }
    out
}

/// What an append slot adds to the path: a request field when it is truthy,
/// a positional when it was given.
fn appended_value(slot: &AppendSlot, input: &Input, body: Option<&Value>) -> Option<String> {
    if let Some(path) = &slot.path {
        let value = get_path(body, path);
        return is_truthy(value).then(|| value.map(js_coerce)).flatten();
    }
    input.positional.get(slot.name.as_deref()?).cloned()
}

/// The URL up to its query. The names of the request fields it took are
/// added to `consumed`.
pub(crate) fn build_url(
    binding: &HttpBinding,
    input: &Input,
    body: Option<&Value>,
    context: &Context,
    consumed: &mut Vec<String>,
) -> Result<String, Error> {
    let mut renderer = Renderer {
        binding,
        input,
        body,
        context,
        consumed: Vec::new(),
    };
    let other = binding
        .url_cases
        .iter()
        .find(|entry| holds(Some(&entry.when), body));
    let given = given_base(binding, context).and_then(|(rule, url)| Some((rule, url, rule.at?)));
    let mut url = match (other, given) {
        (Some(entry), _) => renderer.render(&entry.url),
        (None, Some((rule, base_url, at))) => {
            let (Some(head), Some(tail)) = (binding.url.get(..at), binding.url.get(at..)) else {
                return Err(Error::new(
                    ErrorKind::Spec,
                    format!("base offset {at} is outside the URL template"),
                ));
            };
            // Its placeholders are consumed although the text is replaced.
            renderer.render(head);
            let base_url = renderer.filled(rule, base_url);
            format!("{}{}", base_prefix(rule, &base_url), renderer.render(tail))
        }
        (None, None) => renderer.render(&binding.url),
    };
    for slot in &binding.append {
        if let Some(value) = appended_value(slot, input, body) {
            url.push('/');
            url.push_str(&encode_path_value(&value, &slot.encode));
        }
    }
    consumed.append(&mut renderer.consumed);
    Ok(url)
}
