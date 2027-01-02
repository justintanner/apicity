//! The checks that run after a value has the right type.
//!
//! Each mirrors one of zod's (`zod/v4/core/checks.js`), as does the order in
//! which they run and stop (`$ZodType` in `schemas.js`).

use std::cell::RefCell;
use std::rc::Rc;

use apicity_script::{
    get_property, is_instance, iterate, js, ordered_entries, to_json, Code, FunctionId, ObjectMap,
    Value,
};
use serde_json::{Number, Value as Json};
#[cfg(feature = "own")]
use url::Url;

use crate::parse::Payload;
use crate::raised::{stops, stops_all, Raised};
use crate::schema::{Check, Kind, Node, Pattern, Refinement, Rule, UrlRule};
use crate::Failure;

/// The checks of one schema.
pub struct Checker<'a> {
    pub node: &'static Node,
    pub code: &'a Rc<Code>,
}

type Found = Result<Vec<Raised>, Failure>;

fn number(value: &Number) -> f64 {
    value.as_f64().unwrap_or(f64::NAN)
}

/// A value where a number or a text is expected, as JavaScript compares it.
fn numeric(value: &Value) -> f64 {
    value.to_number().unwrap_or(f64::NAN)
}

/// `value.length`, `None` when it has none.
fn length_of(value: &Value) -> Option<Value> {
    if value.is_nullish() {
        return None;
    }
    match get_property(value, "length") {
        Ok(Value::Undefined) | Err(_) => None,
        Ok(length) => Some(length),
    }
}

/// How long a value is: a text in characters, anything else by its `length`.
fn measure(value: &Value, length: &Value) -> f64 {
    match value {
        Value::Str(text) => text.chars().count() as f64,
        _ => numeric(length),
    }
}

fn length_origin(value: &Value) -> &'static str {
    match value {
        Value::Array(_) => "array",
        Value::Str(_) => "string",
        _ => "unknown",
    }
}

/// Whether a rule looks at a length: those run even on a value of the wrong
/// type, if it has one.
fn is_length_rule(rule: &Rule) -> bool {
    matches!(
        rule,
        Rule::MinLength(_) | Rule::MaxLength(_) | Rule::LengthEquals(_)
    )
}

/// The issue about a bound that is not kept.
fn out_of_bounds(
    value: &Value,
    origin: &str,
    (code, limit): (&str, &str),
    bound: &Number,
    inclusive: bool,
) -> Raised {
    Raised::about(
        value,
        [
            ("origin", origin.into()),
            ("code", code.into()),
            (limit, Json::Number(bound.clone())),
            ("inclusive", inclusive.into()),
        ],
    )
}

const TOO_BIG: (&str, &str) = ("too_big", "maximum");
const TOO_SMALL: (&str, &str) = ("too_small", "minimum");

fn length_issue(rule: &Rule, value: &Value) -> Option<Raised> {
    let length = measure(value, &length_of(value)?);
    // Something under `length` that is no number keeps no bound.
    let below = |bound: &Number| length.is_nan() || length < number(bound);
    let above = |bound: &Number| length.is_nan() || length > number(bound);
    let origin = length_origin(value);
    let issue = |side, bound| out_of_bounds(value, origin, side, bound, true);
    match rule {
        Rule::MinLength(least) if below(least) => Some(issue(TOO_SMALL, least)),
        Rule::MaxLength(most) if above(most) => Some(issue(TOO_BIG, most)),
        Rule::LengthEquals(exact) if length != number(exact) => {
            let side = match length > number(exact) {
                true => TOO_BIG,
                false => TOO_SMALL,
            };
            Some(issue(side, exact).with("exact", true.into()))
        }
        _ => None,
    }
}

fn bound_issue(value: &Value, side: (&str, &str), bound: &Number, inclusive: bool) -> Vec<Raised> {
    let (given, limit) = (numeric(value), number(bound));
    let is_kept = match side.0 {
        "too_big" => given < limit || inclusive && given == limit,
        _ => given > limit || inclusive && given == limit,
    };
    match is_kept {
        true => Vec::new(),
        false => vec![out_of_bounds(value, "number", side, bound, inclusive)],
    }
}

/// Zod's `floatSafeRemainder(value, step) === 0`.
fn is_multiple(value: f64, step: f64) -> bool {
    let ratio = value / step;
    let rounded = js::round(ratio);
    let tolerance = 4.0 * f64::EPSILON * ratio.abs().max(1.0);
    (ratio - rounded).abs() < tolerance || ratio - rounded == 0.0
}

fn multiple_issue(value: &Value, step: &Number) -> Vec<Raised> {
    if is_multiple(numeric(value), number(step)) {
        return Vec::new();
    }
    vec![Raised::about(
        value,
        [
            ("origin", value.type_of().into()),
            ("code", "not_multiple_of".into()),
            ("divisor", Json::Number(step.clone())),
        ],
    )]
}

/// An integer that JavaScript can count to.
fn integer_issue(value: &Value) -> Option<Raised> {
    let given = numeric(value);
    if !js::is_integer(given) {
        let fields = [
            ("expected", "int".into()),
            ("format", "safeint".into()),
            ("code", "invalid_type".into()),
        ];
        return Some(Raised::about(value, fields).going_on(false));
    }
    if js::is_safe_integer(given) {
        return None;
    }
    let ((code, limit), bound) = match given > 0.0 {
        true => (TOO_BIG, js::MAX_SAFE_INTEGER),
        false => (TOO_SMALL, -js::MAX_SAFE_INTEGER),
    };
    let fields = [
        ("code", code.into()),
        (limit, js::number_value(bound)),
        (
            "note",
            "Integers must be within the safe integer range.".into(),
        ),
        ("origin", "int".into()),
        ("inclusive", true.into()),
    ];
    Some(Raised::about(value, fields))
}

/// A text of the wrong form. `extra` says what was asked of it.
fn format_issue(value: &Value, format: &str, extra: (&str, String)) -> Raised {
    Raised::about(
        value,
        [
            ("origin", "string".into()),
            ("code", "invalid_format".into()),
            ("format", format.into()),
            (extra.0, extra.1.into()),
        ],
    )
}

fn text_of(value: &Value) -> Result<String, Failure> {
    value.to_text().map_err(Failure::from_script)
}

fn pattern_issue(value: &Value, format: &str, pattern: &Pattern) -> Found {
    if pattern.test(&text_of(value)?)? {
        return Ok(Vec::new());
    }
    let wanted = ("pattern", pattern.literal());
    Ok(vec![format_issue(value, format, wanted)])
}

/// What `atob` takes, whole groups of four characters only.
fn is_base64(text: &str) -> bool {
    if text.is_empty() {
        return true;
    }
    let digits = text.trim_end_matches('=');
    text.len().is_multiple_of(4)
        && text.len() - digits.len() <= 2
        && digits
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'+' | b'/'))
}

// --- addresses -------------------------------------------------------------

fn url_issue(value: &Value, note: Option<&str>, pattern: Option<&Pattern>) -> Raised {
    let mut issue = Raised::about(
        value,
        [("code", "invalid_format".into()), ("format", "url".into())],
    );
    if let Some(note) = note {
        issue = issue.with("note", note.into());
    }
    match pattern {
        Some(pattern) => issue.with("pattern", pattern.source.as_str().into()),
        None => issue,
    }
}

/// Zod's own guard for addresses that must be http or https: it asks for the
/// slashes `new URL` can do without.
fn lacks_slashes(rule: &UrlRule, text: &str) -> bool {
    let is_http = |pattern: &Pattern| pattern.source == "^https?$";
    let start = text.get(..8).unwrap_or(text).to_ascii_lowercase();
    rule.protocol.as_ref().is_some_and(is_http)
        && !start.starts_with("http://")
        && !start.starts_with("https://")
}

/// Check an address, and take the spaces around it and the line breaks in it
/// out of the value.
fn check_url(rule: &UrlRule, payload: &mut Payload) -> Result<(), Failure> {
    let value = payload.value.clone();
    let text = text_of(&value)?;
    let trimmed = js::trim(&text);
    if lacks_slashes(rule, trimmed) {
        payload
            .issues
            .push(url_issue(&value, Some("Invalid URL format"), None));
        return Ok(());
    }
    #[cfg(feature = "own")]
    let parsed = Url::parse(trimmed)
        .map(|url| (url.host_str().unwrap_or("").to_string(), url.scheme().to_string()))
        .ok();
    #[cfg(not(feature = "own"))]
    let parsed = apicity_script::host::url_parts(trimmed)
        .map(|parts| (parts[6].clone(), parts[2].trim_end_matches(':').to_string()));
    let Some((hostname, scheme)) = parsed else {
        payload.issues.push(url_issue(&value, None, None));
        return Ok(());
    };
    let parts = [
        (
            &rule.hostname,
            "Invalid hostname",
            hostname.as_str(),
        ),
        (&rule.protocol, "Invalid protocol", scheme.as_str()),
    ];
    for (pattern, note, part) in parts {
        let Some(pattern) = pattern else { continue };
        if !pattern.test(part)? {
            payload
                .issues
                .push(url_issue(&value, Some(note), Some(pattern)));
        }
    }
    payload.value = Value::str(&trimmed.replace(['\t', '\n', '\r'], ""));
    Ok(())
}

// --- hand-written checks ---------------------------------------------------

/// The path an issue names, as JSON.
fn path_of(path: &Value) -> Result<Vec<Json>, Failure> {
    let steps = iterate(path).unwrap_or_default();
    steps.iter().map(json_of).collect()
}

fn json_of(value: &Value) -> Result<Json, Failure> {
    to_json(value)
        .map(Option::unwrap_or_default)
        .map_err(Failure::from_script)
}

/// An issue a `superRefine` function added: its object with what is missing
/// filled in.
fn added_issue(added: &Value, value: &Value) -> Result<Raised, Failure> {
    let Value::Object(object) = added else {
        let text = text_of(added)?;
        let issue = Raised::about(value, []).saying(text);
        return Ok(issue.with("code", "custom".into()));
    };
    let mut issue = Raised::about(value, []).going_on(true);
    let mut has_code = false;
    for (name, field) in ordered_entries(&object.borrow()) {
        issue = match (name.as_ref(), &field) {
            ("fatal", _) if field.truthy() => issue.with("fatal", json_of(&field)?).going_on(false),
            ("continue", Value::Bool(goes_on)) => issue.going_on(*goes_on),
            ("input" | "inst" | "schema" | "continue", _) | (_, Value::Undefined) => issue,
            ("path", path) => issue.at(path_of(path)?),
            ("message", Value::Str(text)) if !text.is_empty() => issue.saying(text.to_string()),
            (name, field) => {
                has_code = has_code || name == "code";
                issue.with(name, json_of(field)?)
            }
        };
    }
    Ok(match has_code {
        true => issue,
        false => issue.with("code", "custom".into()),
    })
}

impl Checker<'_> {
    /// An array's first checks, when one of them finds it too long: its items
    /// are not looked at then.
    pub fn oversized(&self, payload: &Payload) -> Result<Option<Payload>, Failure> {
        let (Kind::Array(_), Value::Array(items)) = (&self.node.kind, &payload.value) else {
            return Ok(None);
        };
        let length = items.borrow().len() as f64;
        let leading = self
            .node
            .checks
            .iter()
            .take_while(|check| is_length_rule(&check.rule));
        let exceeded = leading.into_iter().find(|check| match &check.rule {
            Rule::MaxLength(most) | Rule::LengthEquals(most) => length > number(most),
            _ => false,
        });
        let Some(check) = exceeded else {
            return Ok(None);
        };
        let mut refused = Payload::new(payload.value.clone());
        refused.issues.extend(payload.issues.iter().cloned());
        refused.issues.extend(
            length_issue(&check.rule, &payload.value)
                .map(|issue| self.worded(check, issue).going_on(false)),
        );
        Ok(Some(refused))
    }

    /// Run the checks in order on what the schema made of the value.
    pub fn run(&self, mut payload: Payload) -> Result<Payload, Failure> {
        let mut stopped = payload.stops();
        for check in &self.node.checks {
            let is_skipped = match is_length_rule(&check.rule) {
                true => payload.aborted || stops_all(&payload.issues),
                false => stopped,
            };
            if is_skipped {
                continue;
            }
            let before = payload.issues.len();
            self.check(check, &mut payload)?;
            for issue in &mut payload.issues[before..] {
                issue.say_if_silent(check.error.as_ref());
                issue.say_if_silent(self.node.error.as_ref());
            }
            stopped = stopped || payload.aborted || stops(&payload.issues[before..]);
        }
        Ok(payload)
    }

    /// The issue in the words its check, or else its schema, was given.
    fn worded(&self, check: &Check, mut issue: Raised) -> Raised {
        issue.say_if_silent(check.error.as_ref());
        issue.say_if_silent(self.node.error.as_ref());
        issue
    }

    /// Call a hand-written function.
    fn call(&self, id: FunctionId, args: &[Value]) -> Result<Value, Failure> {
        self.code.call(id, args).map_err(Failure::from_script)
    }

    fn check(&self, check: &Check, payload: &mut Payload) -> Result<(), Failure> {
        let before = payload.issues.len();
        let found = match &check.rule {
            Rule::Url(rule) => {
                check_url(rule, payload)?;
                Vec::new()
            }
            Rule::Overwrite(call) => {
                payload.value = self.call(*call, std::slice::from_ref(&payload.value))?;
                Vec::new()
            }
            Rule::SuperRefine(call) => return self.super_refine(*call, payload),
            Rule::InstanceOf(class) => {
                let is_other = !is_instance(&payload.value, class);
                let issue = Raised::invalid_type(class, &payload.value).at(Vec::new());
                payload.issues.extend(is_other.then_some(issue));
                return Ok(());
            }
            Rule::Refine(refinement) => self.refine(refinement, &payload.value)?,
            rule => simple_rule(rule, &payload.value)?,
        };
        payload.issues.extend(found);
        for issue in &mut payload.issues[before..] {
            issue.goes_on = issue.goes_on.or(Some(!check.abort));
        }
        Ok(())
    }

    fn refine(&self, refinement: &Refinement, value: &Value) -> Found {
        if self
            .call(refinement.call, std::slice::from_ref(value))?
            .truthy()
        {
            return Ok(Vec::new());
        }
        let issue = Raised::about(value, [("code", "custom".into())]).at(refinement.path.clone());
        let Some(tree) = refinement.params else {
            return Ok(vec![issue]);
        };
        let params = self.code.evaluate(tree).map_err(Failure::from_script)?;
        Ok(vec![issue.with("params", json_of(&params)?)])
    }

    /// A function that adds its own issues.
    fn super_refine(&self, call: FunctionId, payload: &mut Payload) -> Result<(), Failure> {
        let added: Rc<RefCell<Vec<Value>>> = Rc::default();
        let sink = added.clone();
        let add_issue = Value::Native(Rc::new(move |args: &[Value]| {
            sink.borrow_mut().extend(args.first().cloned());
            Ok(Value::Undefined)
        }));
        let context = ObjectMap::from_iter([
            ("addIssue".into(), add_issue),
            ("value".into(), payload.value.clone()),
        ]);
        let args = [payload.value.clone(), Value::object(context)];
        self.call(call, &args)?;
        for issue in added.take() {
            payload.issues.push(added_issue(&issue, &payload.value)?);
        }
        Ok(())
    }
}

/// The rules that only look at the value.
fn simple_rule(rule: &Rule, value: &Value) -> Found {
    Ok(match rule {
        Rule::GreaterThan(bound, inclusive) => bound_issue(value, TOO_SMALL, bound, *inclusive),
        Rule::LessThan(bound, inclusive) => bound_issue(value, TOO_BIG, bound, *inclusive),
        Rule::MultipleOf(step) => multiple_issue(value, step),
        Rule::Integer => integer_issue(value).into_iter().collect(),
        Rule::Regex(pattern) => pattern_issue(value, "regex", pattern)?,
        Rule::Date(pattern) => pattern_issue(value, "date", pattern)?,
        Rule::StartsWith(prefix) if !text_of(value)?.starts_with(prefix) => {
            vec![format_issue(
                value,
                "starts_with",
                ("prefix", prefix.clone()),
            )]
        }
        Rule::Base64 if !is_base64(&text_of(value)?) => {
            let fields = [
                ("code", "invalid_format".into()),
                ("format", "base64".into()),
            ];
            vec![Raised::about(value, fields)]
        }
        rule => length_issue(rule, value).into_iter().collect(),
    })
}
