//! A schema as a JSON Schema document, the way `packages/cli/src/schema.ts`
//! writes one: what `apicity describe` prints, what the types of the generated
//! bindings are made of, and what their `toJSONSchema()` gives back.

use serde_json::{Map, Number, Value as Json};

use crate::schema::{Check, Kind, Node, RecordSchema, Rule, SchemaId, Schemas, TaggedUnion};
use crate::Failure;

type Document = Map<String, Json>;

fn typed(kind: &str) -> Document {
    Document::from_iter([("type".to_string(), Json::from(kind))])
}

fn holding(key: &str, value: Json) -> Document {
    Document::from_iter([(key.to_string(), value)])
}

fn put(out: &mut Document, key: &str, value: impl Into<Json>) {
    out.insert(key.to_string(), value.into());
}

/// The type all the values have, if they have one in common.
fn type_of(values: &[Json]) -> Document {
    let name = |value: &Json| match value {
        Json::Null => "null",
        Json::Bool(_) => "boolean",
        Json::Number(_) => "number",
        Json::String(_) => "string",
        Json::Array(_) => "array",
        Json::Object(_) => "object",
    };
    let first = values.first().map(name);
    let shared = first.filter(|first| values.iter().all(|value| name(value) == *first));
    shared.map(typed).unwrap_or_default()
}

fn one_of(node: &Node, values: &[Json]) -> Document {
    if let (true, [value]) = (node.literal, values) {
        return holding("const", value.clone());
    }
    let mut out = type_of(values);
    put(&mut out, "enum", values.to_vec());
    out
}

/// True when the last of the text formats among the checks is a URL: zod
/// keeps that one as the format of the schema.
fn is_url(checks: &[Check]) -> bool {
    let format = checks.iter().rev().find(|check| {
        matches!(
            check.rule,
            Rule::Url(_) | Rule::Regex(_) | Rule::Date(_) | Rule::Base64
        )
    });
    matches!(
        format,
        Some(Check {
            rule: Rule::Url(_),
            ..
        })
    )
}

fn limit_text(out: &mut Document, checks: &[Check]) {
    if is_url(checks) {
        put(out, "format", "uri");
    }
    for check in checks {
        match &check.rule {
            Rule::Url(_) => put(out, "format", "uri"),
            Rule::Regex(pattern) => put(out, "pattern", pattern.source.as_str()),
            rule => limit_length(out, rule, ["minLength", "maxLength"]),
        }
    }
}

fn limit_length(out: &mut Document, rule: &Rule, [least, most]: [&str; 2]) {
    match rule {
        Rule::MinLength(count) => put(out, least, count.clone()),
        Rule::MaxLength(count) => put(out, most, count.clone()),
        Rule::LengthEquals(count) => {
            put(out, least, count.clone());
            put(out, most, count.clone());
        }
        _ => {}
    }
}

/// True for a number that has to be whole: zod says so of every multiple of a
/// whole number too.
fn is_whole(checks: &[Check]) -> bool {
    let step = checks.iter().find_map(|check| match &check.rule {
        Rule::MultipleOf(step) => step.as_f64(),
        _ => None,
    });
    let is_integer = |check: &Check| matches!(check.rule, Rule::Integer);
    checks.iter().any(is_integer) || step.is_some_and(|step| step.fract() == 0.0)
}

fn limit_number(out: &mut Document, checks: &[Check]) {
    if is_whole(checks) {
        put(out, "type", "integer");
    }
    let bound = |inclusive: bool, keys: [&'static str; 2]| keys[usize::from(!inclusive)];
    for check in checks {
        let (key, value): (&str, &Number) = match &check.rule {
            Rule::GreaterThan(value, inclusive) => {
                (bound(*inclusive, ["minimum", "exclusiveMinimum"]), value)
            }
            Rule::LessThan(value, inclusive) => {
                (bound(*inclusive, ["maximum", "exclusiveMaximum"]), value)
            }
            _ => continue,
        };
        put(out, key, value.clone());
    }
}

fn piped(input: Document, output: Document) -> Document {
    let is_composed = ["anyOf", "oneOf", "allOf"]
        .iter()
        .any(|key| output.contains_key(*key));
    let is_object = input.get("type").and_then(Json::as_str) == Some("object");
    if is_object && is_composed {
        let mut out = input;
        out.extend(output);
        put(&mut out, "type", "object");
        return out;
    }
    if output.is_empty() {
        input
    } else {
        output
    }
}

impl Schemas {
    /// The schema as a JSON Schema document.
    pub fn document(&'static self, schema: SchemaId) -> Result<Json, Failure> {
        self.written(schema).map(Json::Object)
    }

    fn written(&'static self, schema: SchemaId) -> Result<Document, Failure> {
        let node = self.node(schema)?;
        let mut out = self.kind_of(node)?;
        if let Some(about) = node.about.as_ref().filter(|about| !about.is_empty()) {
            put(&mut out, "description", about.as_str());
        }
        match node.kind {
            Kind::String => limit_text(&mut out, &node.checks),
            Kind::Number => limit_number(&mut out, &node.checks),
            Kind::Array(_) => node
                .checks
                .iter()
                .for_each(|check| limit_length(&mut out, &check.rule, ["minItems", "maxItems"])),
            _ => {}
        }
        Ok(out)
    }

    fn all(&'static self, schemas: &[SchemaId]) -> Result<Json, Failure> {
        let written: Result<Vec<Json>, Failure> = schemas
            .iter()
            .map(|schema| self.document(*schema))
            .collect();
        written.map(Json::Array)
    }

    /// What the document says before its description and its limits.
    fn kind_of(&'static self, node: &'static Node) -> Result<Document, Failure> {
        Ok(match &node.kind {
            Kind::String => typed("string"),
            Kind::Number => typed("number"),
            Kind::Boolean => typed("boolean"),
            Kind::Null | Kind::Undefined => typed("null"),
            Kind::Never => holding("not", Json::Object(Document::new())),
            Kind::OneOf(values) => one_of(node, values),
            Kind::Object(object) => self.object(&object.shape)?,
            Kind::Array(item) => {
                let mut out = typed("array");
                put(&mut out, "items", self.document(*item)?);
                out
            }
            Kind::Tuple(tuple) => {
                let mut out = typed("array");
                put(&mut out, "items", self.all(&tuple.items)?);
                out
            }
            Kind::Record(RecordSchema { value, .. }) => {
                let mut out = typed("object");
                put(&mut out, "additionalProperties", self.document(*value)?);
                out
            }
            Kind::Union(options) | Kind::TaggedUnion(TaggedUnion { options, .. }) => {
                holding("anyOf", self.all(options)?)
            }
            Kind::Optional(inner) => self.written(*inner)?,
            Kind::Nullable(inner) => {
                let null = Json::Object(typed("null"));
                holding("anyOf", Json::Array(vec![self.document(*inner)?, null]))
            }
            Kind::Default(inner, tree) => {
                let mut out = self.written(*inner)?;
                if let Some(value) = self.stand_in(tree)? {
                    put(&mut out, "default", value);
                }
                out
            }
            Kind::Pipe(first, second) => piped(self.written(*first)?, self.written(*second)?),
            Kind::Unknown | Kind::Function | Kind::Custom | Kind::Lazy(_) | Kind::Prefault(..) => {
                Document::new()
            }
        })
    }

    fn object(&'static self, shape: &[(String, SchemaId)]) -> Result<Document, Failure> {
        let mut properties = Document::new();
        let mut required: Vec<Json> = Vec::new();
        for (key, schema) in shape {
            properties.insert(key.clone(), self.document(*schema)?);
            if !self.may_be_missing(*schema)? {
                required.push(Json::from(key.as_str()));
            }
        }
        let mut out = typed("object");
        put(&mut out, "properties", properties);
        if !required.is_empty() {
            put(&mut out, "required", required);
        }
        Ok(out)
    }

    /// True when the schema takes `undefined`.
    fn may_be_missing(&'static self, schema: SchemaId) -> Result<bool, Failure> {
        match self.node(schema)?.kind {
            Kind::Optional(_) | Kind::Default(..) => Ok(true),
            Kind::Nullable(inner) | Kind::Pipe(inner, _) => self.may_be_missing(inner),
            _ => match self.judge(schema, None) {
                Ok(verdict) => Ok(verdict.is_ok()),
                Err(Failure::Thrown(_)) => Ok(false),
                Err(failure) => Err(failure),
            },
        }
    }
}
