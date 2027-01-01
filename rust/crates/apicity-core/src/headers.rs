//! Build the headers a declarative binding describes.

use serde_json::Value;

use crate::body::BuiltBody;
use crate::json::{js_coerce, stringify};
use crate::request::{fill_template, get_path, holds, without_keys, Context};
use crate::spec::{HeaderSlot, HttpBinding};

/// JSON `text` with every UTF-16 unit from U+007F up written `\uXXXX`.
fn in_ascii(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut units = [0u16; 2];
    for character in text.chars() {
        if (character as u32) < 0x7f {
            out.push(character);
            continue;
        }
        for unit in character.encode_utf16(&mut units) {
            out.push_str(&format!("\\u{unit:04x}"));
        }
    }
    out
}

/// Change the headers as the client's options say.
fn apply_option_headers(
    headers: &mut Vec<(String, String)>,
    binding: &HttpBinding,
    context: &Context,
) {
    for rule in &binding.options {
        let Some(given) = context.options.get(&rule.name) else {
            continue;
        };
        headers.retain(|(name, _)| !rule.drops.contains(name));
        for header in &rule.headers {
            let value = header.value.replace("{option}", &js_coerce(given));
            match headers.iter_mut().find(|(name, _)| *name == header.name) {
                Some(entry) => entry.1 = value,
                None => headers.push((header.name.clone(), value)),
            }
        }
    }
}

/// What a header slot sends for a missing or null field: its stand-in, the
/// text JavaScript makes of the value, or nothing.
fn missing_header(slot: &HeaderSlot, given: Option<&Value>) -> Option<String> {
    let sends_null = given.is_some() && slot.sends_null == Some(true);
    if let (Some(default), false) = (&slot.default, sends_null) {
        return Some(default.clone());
    }
    let text = given.map_or("undefined", |_| "null");
    (sends_null || slot.always == Some(true)).then(|| text.to_string())
}

/// The text a header slot sends, `None` when it sends nothing.
fn header_text(
    slot: &HeaderSlot,
    binding: &HttpBinding,
    body: Option<&Value>,
    context: &Context,
) -> Option<String> {
    if let Some(value) = &slot.value {
        return Some(fill_template(value, binding, context));
    }
    if let Some(json) = &slot.json {
        // `JSON.stringify(undefined)` is not text: nothing to send.
        let text = stringify(&without_keys(body, &json.from, &json.omit)?);
        return Some(match json.escapes {
            Some(true) => in_ascii(&text),
            _ => text,
        });
    }
    let given = get_path(body, slot.path.as_deref().unwrap_or(&[]));
    match given.filter(|value| !value.is_null()) {
        Some(value) => Some(js_coerce(value)),
        None => missing_header(slot, given),
    }
}

/// The headers a client without a credential leaves out.
fn keyless_drops<'a>(binding: &'a HttpBinding, context: &Context) -> &'a [String] {
    let has_credential = context
        .credential
        .as_deref()
        .is_some_and(|key| !key.is_empty());
    match &binding.keyless {
        Some(keyless) if !has_credential => &keyless.drops,
        _ => &[],
    }
}

/// A header's value as JavaScript's `Headers` keeps it.
fn header_value(value: String) -> String {
    let is_blank = |c: char| matches!(c, ' ' | '\t' | '\n' | '\r');
    match value.starts_with(is_blank) || value.ends_with(is_blank) {
        true => value.trim_matches(is_blank).to_string(),
        false => value,
    }
}

/// Every header of the request, by name.
pub(crate) fn build_headers(
    binding: &HttpBinding,
    body: Option<&Value>,
    context: &Context,
    built: &BuiltBody,
) -> Vec<(String, String)> {
    let dropped = keyless_drops(binding, context);
    let is_sent = |slot: &&HeaderSlot| {
        let has_what_it_needs = slot.if_body != Some(true) || !built.body.is_none();
        let is_for_json = slot.if_json != Some(true) || built.is_json;
        has_what_it_needs
            && is_for_json
            && !dropped.contains(&slot.name)
            && holds(slot.when.as_ref(), body)
    };
    let mut headers: Vec<(String, String)> = binding
        .headers
        .iter()
        .filter(is_sent)
        .filter_map(|slot| {
            Some((
                slot.name.clone(),
                header_text(slot, binding, body, context)?,
            ))
        })
        .collect();
    apply_option_headers(&mut headers, binding, context);
    headers.sort_by(|a, b| a.0.cmp(&b.0));
    headers
        .into_iter()
        .map(|(name, value)| (name, header_value(value)))
        .collect()
}
