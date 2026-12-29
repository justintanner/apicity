//! What a package looks at before it sends anything: a client without its
//! key, a function called without its request, a request that does not meet
//! its schema. The rules of the spec say what it checks, in its order, and
//! which error it raises.

use apicity_check::Issue;
use serde_json::{Map, Value};

use crate::body::told_media_type;
use crate::error::{Error, ErrorKind, Result};
use crate::guard_headers::has_step;
use crate::json::{js_string, stringify_indented};
use crate::request::{get_path, holds, is_truthy, Context, Input};
use crate::spec::{Cause, EndpointSpec, Kind, MediaTypeRule, ProviderSpec, Refusal, RefusalRule};
use crate::template::fill;
use crate::validate;

/// How a client option was given.
#[derive(Clone, Copy, PartialEq, Eq)]
enum Given {
    No,
    Blank,
    Yes,
}

fn given_text(text: Option<&str>) -> Given {
    match text {
        None => Given::No,
        Some("") => Given::Blank,
        Some(_) => Given::Yes,
    }
}

fn given_option(value: Option<&Value>) -> Given {
    match value {
        None | Some(Value::Null) => Given::No,
        Some(Value::String(text)) => given_text(Some(text)),
        Some(_) => Given::Yes,
    }
}

/// What a rule makes of a call.
pub(crate) enum Finding {
    /// Nothing is wrong.
    Fine,
    /// Nothing is wrong, and the package goes on with this request.
    Parsed(Value),
    Wrong(Trouble),
}

impl Finding {
    fn wrong_if(is_wrong: bool) -> Self {
        if is_wrong {
            return Self::Wrong(Trouble::default());
        }
        Self::Fine
    }

    fn of_given(given: Given) -> Self {
        match given {
            Given::Yes => Self::Fine,
            Given::No => Self::Wrong(Trouble::default()),
            Given::Blank => Self::Wrong(Trouble {
                is_blank: true,
                ..Trouble::default()
            }),
        }
    }
}

/// What is wrong, as far as an error tells it.
#[derive(Default)]
pub(crate) struct Trouble {
    /// An empty text stands where something must be.
    pub is_blank: bool,
    /// What the check was made on.
    pub value: String,
    pub issues: Vec<Issue>,
    /// What a check of the package's own says.
    pub complaint: Option<String>,
}

fn issue_line(issue: &Issue) -> String {
    let path: Vec<String> = issue.path().iter().map(js_string).collect();
    if path.is_empty() {
        return issue.message().to_string();
    }
    format!("{}: {}", path.join("."), issue.message())
}

impl Trouble {
    fn list(&self) -> Value {
        let objects = self.issues.iter().map(|issue| issue.as_object().clone());
        Value::Array(objects.map(Value::Object).collect())
    }

    /// The text for a place of a refusal, `None` for a name it does not know.
    fn text_for(&self, place: &str, path: &str) -> Option<String> {
        let first = || self.issues.first().map(|issue| issue.message().to_string());
        Some(match place {
            "path" => path.to_string(),
            "value" => self.value.clone(),
            "issue" => self.complaint.clone().or_else(first).unwrap_or_default(),
            "issues" => {
                let lines: Vec<String> = self.issues.iter().map(issue_line).collect();
                lines.join("; ")
            }
            "json" => stringify_indented(&self.list()),
            _ => return None,
        })
    }

    fn fill(&self, template: &str, path: &str) -> String {
        fill(template, |place| self.text_for(place, path))
    }

    /// `value` with every text in it filled in.
    fn fill_all(&self, value: &Value, path: &str) -> Value {
        match value {
            Value::String(text) if text == "{list}" => self.list(),
            Value::String(text) => Value::String(self.fill(text, path)),
            Value::Array(items) => items.iter().map(|item| self.fill_all(item, path)).collect(),
            Value::Object(map) => Value::Object(self.fill_map(map, path)),
            other => other.clone(),
        }
    }

    fn fill_map(&self, map: &Map<String, Value>, path: &str) -> Map<String, Value> {
        map.iter()
            .map(|(key, item)| (key.clone(), self.fill_all(item, path)))
            .collect()
    }

    fn raise(&self, refusal: &Refusal, path: &str) -> Error {
        let kind = match refusal.status {
            Some(401) => ErrorKind::Auth,
            _ => ErrorKind::Api,
        };
        let mut error = Error::new(kind, self.fill(&refusal.message, path));
        error.name = Some(refusal.name.clone());
        error.status = refusal.status;
        error.body = refusal.body.as_ref().map(|body| self.fill_all(body, path));
        let extra = refusal.extra.as_ref();
        error.extra = extra
            .map(|extra| self.fill_map(extra, path))
            .unwrap_or_default();
        error.code = error.extra.shift_remove("code");
        error
    }
}

/// The path of the endpoint's URL, its parameters still in braces.
fn path_template(endpoint: &EndpointSpec) -> &str {
    let url = &endpoint.full_url;
    let host = url.find("://").map_or(0, |scheme| scheme + 3);
    let path = url[host..]
        .find('/')
        .map_or("", |start| &url[host + start..]);
    path.strip_suffix("{query}").unwrap_or(path)
}

/// Whether the request is one the function does not take.
fn is_stray(rule: &RefusalRule, input: &Input) -> bool {
    let takes_its_place = |name: &String| input.positional.contains_key(name);
    is_truthy(input.body.as_ref()) && rule.name.as_ref().is_none_or(takes_its_place)
}

fn is_of_kind(value: Option<&Value>, kind: Kind) -> bool {
    match value {
        None => kind == Kind::Undefined,
        Some(Value::Null) => kind == Kind::Null,
        Some(Value::Bool(_) | Value::Number(_)) => kind == Kind::Scalar,
        Some(Value::String(_)) => kind == Kind::String,
        Some(Value::Object(_)) => kind == Kind::Object,
        Some(Value::Array(items)) => {
            kind == Kind::List || (kind == Kind::Holed && items.contains(&Value::Null))
        }
    }
}

/// How V8 names a value for which the code has no name.
fn called_value(value: Option<&Value>) -> String {
    let named = |kind: &str| format!("{kind} {}", value.map_or_else(String::new, js_string));
    match value {
        None => "undefined undefined".to_string(),
        Some(Value::String(text)) => format!("string \"{text}\""),
        Some(Value::Null) => "object null".to_string(),
        Some(Value::Bool(_)) => named("boolean"),
        Some(Value::Number(_)) => named("number"),
        Some(Value::Array(_) | Value::Object(_)) => "object".to_string(),
    }
}

/// Whether the rule's field holds something the package's code trips over.
fn odd_field(rule: &RefusalRule, body: Option<&Value>) -> Finding {
    let value = rule.fields.first().and_then(|path| get_path(body, path));
    if !rule.kinds.iter().any(|kind| is_of_kind(value, *kind)) {
        return Finding::Fine;
    }
    Finding::Wrong(Trouble {
        value: called_value(value),
        ..Trouble::default()
    })
}

/// The rule that finds a media type for the endpoint's file, if it has one.
fn media_type_rule(endpoint: &EndpointSpec) -> Option<&MediaTypeRule> {
    let parts = endpoint.http.as_ref()?.body.as_ref()?.parts.as_deref()?;
    parts.iter().find_map(|slot| {
        let rule = slot.media_type.as_ref()?;
        rule.extension_of.is_some().then_some(rule)
    })
}

/// Whether nothing tells the media type of the endpoint's file. It is looked
/// up by the end of the file's name, so the name must be a text.
fn untyped_file(endpoint: &EndpointSpec, input: &Input) -> Result<Finding> {
    let Some(rule) = media_type_rule(endpoint) else {
        return Ok(Finding::Fine);
    };
    let body = input.body.as_ref();
    let at = |path: Option<&[String]>| {
        let value = get_path(body, path?);
        value.filter(|value| !value.is_null())
    };
    let given = at(rule.path.as_deref());
    if given.is_none() && at(rule.extension_of.as_deref()).is_none() {
        let name = rule
            .extension_of
            .as_ref()
            .and_then(|path| get_path(body, path));
        return Err(Error::cannot_read(name, "split"));
    }
    let is_told = match given {
        Some(value) => is_truthy(Some(value)),
        None => told_media_type(rule, None, body).is_some(),
    };
    if is_told {
        return Ok(Finding::Fine);
    }
    let name = at(rule.extension_of.as_deref());
    if name.is_some_and(|name| !name.is_string()) {
        return Err(Error::type_error("filename.split is not a function"));
    }
    Ok(Finding::Wrong(Trouble {
        value: name.map_or_else(|| "undefined".to_string(), js_string),
        ..Trouble::default()
    }))
}

/// Whether the client was given a base URL that is no URL.
fn bad_base(given: Option<&str>) -> Finding {
    match given {
        Some(base) if url::Url::parse(base).is_err() => Finding::Wrong(Trouble {
            value: base.to_string(),
            ..Trouble::default()
        }),
        _ => Finding::Fine,
    }
}

fn finding(
    rule: &RefusalRule,
    provider: &ProviderSpec,
    endpoint: &EndpointSpec,
    input: &Input,
    context: &Context,
) -> Result<Finding> {
    let body = input.body.as_ref();
    let option = || context.options.get(rule.name.as_ref()?);
    let has_field = |path: &Vec<String>| get_path(body, path).is_some();
    Ok(match rule.cause {
        Cause::NoCredential => Finding::of_given(given_text(context.credential.as_deref())),
        Cause::NoOption => Finding::of_given(given_option(option())),
        Cause::NoRequest => Finding::wrong_if(body.is_none()),
        Cause::NullRequest => Finding::wrong_if(body.is_some_and(Value::is_null)),
        Cause::NoField => Finding::wrong_if(!rule.fields.iter().any(has_field)),
        Cause::OddField => odd_field(rule, body),
        Cause::StrayRequest => Finding::wrong_if(is_stray(rule, input)),
        Cause::Asked | Cause::Always => Finding::wrong_if(true),
        Cause::NoMediaType => untyped_file(endpoint, input)?,
        Cause::BadParameter => Finding::wrong_if(!validate::parameter_reads(rule, input)?),
        Cause::Invalid => validate::judged(rule, provider, endpoint, input)?,
        Cause::Rejected => validate::looked_over(rule, provider, input)?,
        Cause::BadBase => bad_base(context.base_url.as_deref()),
        Cause::SteppedBase => Finding::wrong_if(context.base_url.as_deref().is_some_and(has_step)),
        Cause::BadOptions => validate::options_judged(rule, provider, context)?,
    })
}

/// The input as the package goes on with it, or the error it raises before
/// it sends anything.
pub(crate) fn admitted(
    provider: &ProviderSpec,
    endpoint: &EndpointSpec,
    mut input: Input,
    context: &Context,
) -> Result<Input> {
    if endpoint.null_is_absent && input.body == Some(Value::Null) {
        input.body = None;
    }
    for rule in &endpoint.refuses {
        if !holds(rule.when.as_ref(), input.body.as_ref()) {
            continue;
        }
        match finding(rule, provider, endpoint, &input, context)? {
            Finding::Fine => {}
            Finding::Parsed(body) => input.body = Some(body),
            Finding::Wrong(trouble) => {
                let index = rule
                    .blank
                    .filter(|_| trouble.is_blank)
                    .unwrap_or(rule.error);
                let refusal = provider
                    .refusals
                    .get(index)
                    .ok_or_else(|| Error::new(ErrorKind::Spec, format!("no refusal {index}")))?;
                return Err(trouble.raise(refusal, path_template(endpoint)));
            }
        }
    }
    Ok(input)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn provider() -> ProviderSpec {
        serde_json::from_value(json!({
            "provider": "p", "package": "@apicity/p", "factory": "createP",
            "envVar": "P_KEY", "optionKey": "apiKey", "driver": "http",
            "refusals": [
                { "name": "PError", "message": "{path} needs a key", "status": 401,
                  "body": { "error": "{path} needs a key" } },
                { "name": "TypeError", "message": "no request" },
                { "name": "PError", "message": "the key is empty" },
                { "name": "PError", "message": "a bad {id}" },
            ],
            "endpoints": [{
                "provider": "p", "dotPath": "v1.things", "method": "GET",
                "fullUrl": "https://p.example/v1/things/{id}{query}", "docsUrl": "",
                "paid": false, "gated": false, "gate": "", "billing": "",
                "refuses": [
                    { "cause": "noCredential", "error": 0, "blank": 2 },
                    { "cause": "noRequest", "error": 1 },
                    { "cause": "badParameter", "name": "id", "pattern": "^[a-z]+$", "error": 3 },
                ],
            }],
        }))
        .unwrap()
    }

    fn admit(input: Input, context: Context) -> Result<Input> {
        let provider = provider();
        admitted(&provider, &provider.endpoints[0], input, &context)
    }

    fn call(id: &str) -> Input {
        let positional = [("id".to_string(), id.to_string())].into_iter().collect();
        Input::new(positional, Some(json!({})))
    }

    #[test]
    fn a_missing_key_is_noticed_before_a_missing_request() {
        let error = admit(Input::default(), Context::default()).unwrap_err();
        assert_eq!(error.message, "/v1/things/{id} needs a key");
        assert_eq!(
            error.body,
            Some(json!({ "error": "/v1/things/{id} needs a key" }))
        );
        assert_eq!((error.kind, error.status), (ErrorKind::Auth, Some(401)));
    }

    #[test]
    fn an_empty_key_has_an_error_of_its_own() {
        let error = admit(Input::default(), Context::with_credential("")).unwrap_err();
        assert_eq!(error.message, "the key is empty");
    }

    #[test]
    fn a_call_with_everything_goes_through() {
        let context = || Context::with_credential("key");
        let error = admit(Input::default(), context()).unwrap_err();
        assert_eq!(error.message, "no request");
        assert!(admit(call("thing"), context()).is_ok());
    }

    #[test]
    fn a_path_parameter_must_read_as_the_rule_says() {
        let error = admit(call("Thing 1"), Context::with_credential("key")).unwrap_err();
        // `{id}` is no place the errors know, so it stays.
        assert_eq!(error.message, "a bad {id}");
    }

    #[test]
    fn what_is_filled_in_is_not_filled_in_again() {
        let trouble = Trouble {
            value: "{path} {issue}".to_string(),
            complaint: Some("{value}".to_string()),
            ..Trouble::default()
        };
        let filled = trouble.fill("{value} at {path}: {issue} {", "/v1");
        assert_eq!(filled, "{path} {issue} at /v1: {value} {");
    }
}
