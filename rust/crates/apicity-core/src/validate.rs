//! Holds a request against the schema its package holds it against, and runs
//! the package's own checks on it.

use apicity_check::{Failure, SchemaId, Schemas, Verdict};
use apicity_script::Regex;
use serde_json::{Map, Value};

use crate::error::{Error, ErrorKind, Result};
use crate::json::js_coerce;
use crate::refusal::{Finding, Trouble};
use crate::request::{get_path, Context, Input};
use crate::spec::{EndpointSpec, Given, ProviderSpec, RefusalRule};

fn as_error(failure: Failure) -> Error {
    match failure {
        // Code of the schema itself trips over the request.
        Failure::Thrown(message) => Error::type_error(message),
        Failure::Unsupported(problem) => Error::unsupported(problem),
    }
}

fn schemas_of(provider: &ProviderSpec) -> Result<&'static Schemas> {
    let source = provider.schemas.ok_or_else(|| {
        let name = &provider.provider;
        Error::new(
            ErrorKind::Spec,
            format!("the schemas of {name} are not loaded"),
        )
    })?;
    source.schemas().map_err(as_error)
}

/// The schema a rule names and the value it is for, `None` when the package
/// has no schema for this request.
fn subject(
    rule: &RefusalRule,
    schemas: &Schemas,
    endpoint: &EndpointSpec,
    input: &Input,
) -> Option<(SchemaId, Option<Value>)> {
    let key = format!("{} {}", endpoint.method, endpoint.dot_path);
    if let Some(name) = &rule.name {
        let value = input.positional.get(name).cloned().map(Value::String);
        return Some((schemas.parameter(&key, name)?, value));
    }
    let body = input.body.clone();
    if rule.by_model {
        let model = get_path(body.as_ref(), &["model".to_string()])?;
        return Some((schemas.guard(&js_coerce(model))?, body));
    }
    let empty = || Some(Value::Object(Map::new()));
    let body = match body {
        None | Some(Value::Null) if rule.absent_is_empty => empty(),
        body => body,
    };
    Some((schemas.endpoint(&key)?, body))
}

/// The schema at a place of the provider's table: how the generated bindings
/// name one.
fn placed(provider: &ProviderSpec, place: usize) -> Result<(&'static Schemas, SchemaId)> {
    let schemas = schemas_of(provider)?;
    let missing = || Error::usage(format!("{} has no schema {place}", provider.provider));
    Ok((schemas, schemas.at(place).ok_or_else(missing)?))
}

/// `schema.safeParse(value)`, `None` being `undefined`: what a schema makes
/// of a value JavaScript told, whether or not the package itself asks.
pub fn safe_parse(provider: &ProviderSpec, place: usize, value: Option<&Value>) -> Result<Verdict> {
    let (schemas, schema) = placed(provider, place)?;
    schemas.judge_told(schema, value).map_err(as_error)
}

/// A schema as a JSON Schema document.
pub fn document(provider: &ProviderSpec, place: usize) -> Result<Value> {
    let (schemas, schema) = placed(provider, place)?;
    schemas.document(schema).map_err(as_error)
}

/// What the schema makes of the request, or of a path parameter.
pub(crate) fn judged(
    rule: &RefusalRule,
    provider: &ProviderSpec,
    endpoint: &EndpointSpec,
    input: &Input,
) -> Result<Finding> {
    let schemas = schemas_of(provider)?;
    let Some((schema, value)) = subject(rule, schemas, endpoint, input) else {
        return Ok(Finding::Fine);
    };
    let verdict = schemas.judge(schema, value.as_ref()).map_err(as_error)?;
    Ok(match verdict {
        Ok(parsed) if rule.parses => Finding::Parsed(parsed),
        verdict => finding_of(verdict),
    })
}

fn finding_of(verdict: Verdict) -> Finding {
    match verdict {
        Ok(_) => Finding::Fine,
        Err(issues) => Finding::Wrong(Trouble {
            issues,
            ..Trouble::default()
        }),
    }
}

/// What the schema of the client's options makes of them.
pub(crate) fn options_judged(
    rule: &RefusalRule,
    provider: &ProviderSpec,
    context: &Context,
) -> Result<Finding> {
    let schemas = schemas_of(provider)?;
    let name = rule.check.as_deref().unwrap_or_default();
    let missing = || Error::new(ErrorKind::Spec, format!("no schema {name}"));
    let schema = *schemas.named().get(name).ok_or_else(missing)?;
    let mut options = context.options.clone();
    if let Some(key) = &context.credential {
        options.insert(provider.option_key.clone(), Value::from(key.as_str()));
    }
    let verdict = schemas.judge(schema, Some(&Value::Object(options)));
    Ok(finding_of(verdict.map_err(as_error)?))
}

/// What a check of the package's own says about the request.
pub(crate) fn looked_over(
    rule: &RefusalRule,
    provider: &ProviderSpec,
    input: &Input,
) -> Result<Finding> {
    let parameters: Vec<Option<Value>> = rule
        .given
        .iter()
        .map(|given| match given {
            Given::Parameter(name) => input.positional.get(name).cloned().map(Value::String),
            Given::Field(path) => get_path(input.body.as_ref(), path).cloned(),
        })
        .collect();
    let arguments: Vec<Option<&Value>> = parameters.iter().map(Option::as_ref).collect();
    let check = rule.check.as_deref().unwrap_or_default();
    let complaint = schemas_of(provider)?
        .complaint(check, &arguments)
        .map_err(as_error)?;
    Ok(match complaint {
        None => Finding::Fine,
        complaint => Finding::Wrong(Trouble {
            complaint,
            ..Trouble::default()
        }),
    })
}

/// Whether a path parameter matches the pattern of its rule.
pub(crate) fn parameter_reads(rule: &RefusalRule, input: &Input) -> Result<bool> {
    let pattern = rule.pattern.as_deref().unwrap_or_default();
    let regex = Regex::new(pattern, "").map_err(Error::unsupported)?;
    let value = rule
        .name
        .as_ref()
        .and_then(|name| input.positional.get(name));
    Ok(regex.test(value.map_or("undefined", String::as_str)))
}
