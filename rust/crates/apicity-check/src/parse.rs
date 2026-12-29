//! Holds a value against a schema, step for step as zod does.
//!
//! Every function here mirrors one of zod's (`zod/v4/core/schemas.js`), down
//! to which issues are dropped and which keys the result gets, because the
//! result is what some packages send.

use std::rc::Rc;

use apicity_script::{
    from_json, from_json_object, get_property, has_property, js, looped_keys, own_keys,
    same_value_zero, set_property, Code, ObjectMap, Value,
};
use serde_json::Value as Json;

use crate::issue::Issue;
use crate::raised::{finished, stops, Message, Raised};
use crate::rules::Checker;
use crate::schema::{
    Absent, Kind, Node, ObjectSchema, RecordSchema, SchemaId, Schemas, TaggedUnion, TupleSchema,
};
use crate::Failure;

/// A value on its way through a schema, with what was found wrong so far.
pub struct Payload {
    pub value: Value,
    pub issues: Vec<Raised>,
    /// No check may follow, whatever the issues say.
    pub aborted: bool,
}

impl Payload {
    pub fn new(value: Value) -> Self {
        Self {
            value,
            issues: Vec::new(),
            aborted: false,
        }
    }

    pub fn stops(&self) -> bool {
        self.aborted || stops(&self.issues)
    }

    fn found(mut self, issue: Raised) -> Self {
        self.issues.push(issue);
        self
    }

    /// Take the issues of a part of this value, `step` being where it is.
    fn take_issues(&mut self, step: &Json, issues: Vec<Raised>) {
        for mut issue in issues {
            issue.move_under(step.clone());
            self.issues.push(issue);
        }
    }
}

type Ran = Result<Payload, Failure>;

/// `schema.safeParse(value)`: the value it gives back or what is wrong.
pub fn parse(
    schemas: &'static Schemas,
    schema: SchemaId,
    value: Value,
) -> Result<Result<Value, Vec<Issue>>, Failure> {
    let parser = Parser {
        schemas,
        code: schemas.code(),
    };
    let payload = parser.run(schema, Payload::new(value))?;
    if payload.issues.is_empty() {
        return Ok(Ok(payload.value));
    }
    Ok(Err(payload
        .issues
        .into_iter()
        .map(Raised::finish)
        .collect()))
}

fn object_of<const N: usize>(properties: [(&str, Value); N]) -> Value {
    let named = properties.map(|(name, value)| (name.into(), value));
    Value::object(ObjectMap::from_iter(named))
}

/// What `safeParse` gives a hand-written function that asks a schema.
fn told(verdict: Result<Value, Vec<Issue>>) -> Value {
    match verdict {
        Ok(data) => object_of([("success", Value::Bool(true)), ("data", data)]),
        Err(issues) => {
            let issues = issues
                .iter()
                .map(|issue| from_json_object(issue.as_object()));
            let error = object_of([("issues", Value::array(issues.collect()))]);
            object_of([("success", Value::Bool(false)), ("error", error)])
        }
    }
}

/// A schema as a hand-written function sees it: all it asks is `safeParse`.
pub fn seen(schemas: &'static Schemas, schema: SchemaId) -> Value {
    let safe_parse = move |args: &[Value]| {
        let value = args.first().cloned().unwrap_or(Value::Undefined);
        let verdict = parse(schemas, schema, value).map_err(Failure::into_script)?;
        Ok(told(verdict))
    };
    object_of([("safeParse", Value::Native(Rc::new(safe_parse)))])
}

struct Parser {
    schemas: &'static Schemas,
    code: Rc<Code>,
}

fn is_undefined(value: &Value) -> bool {
    matches!(value, Value::Undefined)
}

/// Zod's `isObject`: anything `typeof` calls an object but null and arrays.
fn is_object(value: &Value) -> bool {
    value.type_of() == "object" && !matches!(value, Value::Null | Value::Array(_))
}

fn script<T>(result: Result<T, String>) -> Result<T, Failure> {
    result.map_err(Failure::from_script)
}

fn step(place: usize) -> Json {
    Json::from(place)
}

/// How many of a tuple's last items may be left out: the place where that
/// tail starts.
fn tail_start(nodes: &[&Node], may_miss: impl Fn(&Node) -> bool) -> usize {
    nodes
        .iter()
        .rposition(|node| !may_miss(node))
        .map_or(0, |last| last + 1)
}

/// `Number.toString()` texts and what `/^-?\d+(?:\.\d+)?$/` takes with them.
fn is_numeric(key: &str) -> bool {
    let digits = key.strip_prefix('-').unwrap_or(key);
    let mut parts = digits.splitn(2, '.');
    let is_digits = |part: &str| !part.is_empty() && part.bytes().all(|b| b.is_ascii_digit());
    parts.next().is_some_and(is_digits) && parts.next().is_none_or(is_digits)
}

impl Parser {
    fn node(&self, id: SchemaId) -> Result<&'static Node, Failure> {
        self.schemas.node(id)
    }

    /// A schema with its checks.
    fn run(&self, id: SchemaId, payload: Payload) -> Ran {
        let node = self.node(id)?;
        let checker = Checker {
            node,
            code: &self.code,
        };
        if let Some(too_long) = checker.oversized(&payload)? {
            return Ok(too_long);
        }
        let parsed = self.parse_kind(node, payload)?;
        checker.run(parsed)
    }

    fn run_value(&self, id: SchemaId, value: Value) -> Ran {
        self.run(id, Payload::new(value))
    }

    fn parse_kind(&self, node: &'static Node, payload: Payload) -> Ran {
        match &node.kind {
            Kind::Unknown | Kind::Custom => Ok(payload),
            Kind::String => Ok(self.plain(node, payload, "string", |v| matches!(v, Value::Str(_)))),
            Kind::Number => Ok(self.number(node, payload)),
            Kind::Boolean => {
                Ok(self.plain(node, payload, "boolean", |v| matches!(v, Value::Bool(_))))
            }
            Kind::Null => Ok(self.plain(node, payload, "null", |v| matches!(v, Value::Null))),
            Kind::Undefined => Ok(self.plain(node, payload, "undefined", is_undefined)),
            Kind::Never => Ok(self.plain(node, payload, "never", |_| false)),
            Kind::Function => Ok(match payload.value.is_callable() {
                true => payload,
                false => self.refuse(node, payload, |v| Raised::invalid_type("function", v)),
            }),
            Kind::OneOf(values) => Ok(self.one_of(node, values, payload)),
            Kind::Object(object) => self.object(node, object, payload),
            Kind::Array(element) => self.array(node, *element, payload),
            Kind::Tuple(tuple) => self.tuple(node, tuple, payload),
            Kind::Record(record) => self.record(node, record, payload),
            Kind::Union(options) => self.union(node, options, payload),
            Kind::TaggedUnion(union) => self.tagged_union(node, union, payload),
            Kind::Lazy(inner) => self.run(*inner, payload),
            Kind::Optional(inner) => self.optional(*inner, payload),
            Kind::Nullable(inner) => match payload.value {
                Value::Null => Ok(payload),
                _ => self.run(*inner, payload),
            },
            Kind::Default(inner, tree) => self.defaulted(*inner, tree, payload),
            Kind::Prefault(inner, tree) => {
                let payload = self.fill(tree, payload)?;
                self.run(*inner, payload)
            }
            Kind::Pipe(first, second) => self.pipe(*first, *second, payload),
        }
    }

    /// The payload with one more issue, which the schema itself raised.
    fn refuse(
        &self,
        node: &Node,
        payload: Payload,
        issue: impl FnOnce(&Value) -> Raised,
    ) -> Payload {
        let mut issue = issue(&payload.value);
        issue.say_if_silent(node.error.as_ref());
        payload.found(issue)
    }

    fn plain(
        &self,
        node: &Node,
        payload: Payload,
        expected: &str,
        fits: impl Fn(&Value) -> bool,
    ) -> Payload {
        match fits(&payload.value) {
            true => payload,
            false => self.refuse(node, payload, |value| Raised::wrong_type(expected, value)),
        }
    }

    fn number(&self, node: &Node, payload: Payload) -> Payload {
        match payload.value {
            Value::Number(number) if number.is_finite() => payload,
            Value::Number(number) => self.refuse(node, payload, |value| {
                Raised::wrong_type("number", value)
                    .with("received", js::number_to_string(number).into())
            }),
            _ => self.refuse(node, payload, |value| Raised::wrong_type("number", value)),
        }
    }

    fn one_of(&self, node: &Node, values: &[Json], payload: Payload) -> Payload {
        let is_given = |value: &Json| same_value_zero(&from_json(value), &payload.value);
        if values.iter().any(is_given) {
            return payload;
        }
        let allowed = Json::Array(values.to_vec());
        self.refuse(node, payload, |value| {
            Raised::about(
                value,
                [("code", "invalid_value".into()), ("values", allowed)],
            )
        })
    }

    // --- containers --------------------------------------------------------

    /// One key of an object: its value's issues and its place in the result.
    /// A key that is missing where it may be adds neither.
    fn object_key(
        &self,
        input: &Value,
        key: &str,
        schema: SchemaId,
        made: &mut Payload,
    ) -> Result<(), Failure> {
        let node = self.node(schema)?;
        let name = Value::str(key);
        let present = script(has_property(input, &name))?;
        let result = self.run_value(schema, script(get_property(input, key))?)?;
        let failed = !result.issues.is_empty();
        if !present
            && node.optional
            && (node.absent == Some(Absent::Allowed) || failed && node.absent.is_some())
        {
            return Ok(());
        }
        made.take_issues(&key.into(), result.issues);
        if !present && node.absent.is_none() {
            if !failed {
                let missing = Raised::invalid_type("nonoptional", &Value::Undefined);
                made.issues.push(missing.at(vec![key.into()]));
            }
            return Ok(());
        }
        let is_filled = node.absent == Some(Absent::Replaced) && !node.optional;
        if is_undefined(&result.value) && !present && !is_filled {
            return Ok(());
        }
        script(set_property(&made.value, &key.into(), result.value))
    }

    fn object(&self, node: &Node, object: &ObjectSchema, payload: Payload) -> Ran {
        if !is_object(&payload.value) {
            return Ok(self.refuse(node, payload, |value| Raised::wrong_type("object", value)));
        }
        let input = payload.value;
        let mut made = Payload {
            value: Value::object(Default::default()),
            ..payload
        };
        for (key, schema) in &object.shape {
            if key != "__proto__" {
                self.object_key(&input, key, *schema, &mut made)?;
            }
        }
        let Some(rest) = object.rest else {
            return Ok(made);
        };
        self.other_keys(node, object, rest, &input, made)
    }

    /// The keys an object's shape does not name.
    fn other_keys(
        &self,
        node: &Node,
        object: &ObjectSchema,
        rest: SchemaId,
        input: &Value,
        mut made: Payload,
    ) -> Ran {
        let refuses_all = matches!(self.node(rest)?.kind, Kind::Never);
        let mut unknown: Vec<Json> = Vec::new();
        for key in looped_keys(input) {
            if object.shape.iter().any(|(known, _)| *known == *key) {
                continue;
            }
            if refuses_all {
                unknown.push(key.as_ref().into());
            } else if key.as_ref() != "__proto__" {
                self.object_key(input, &key, rest, &mut made)?;
            }
        }
        Ok(self.with_unknown_keys(node, input, unknown, made))
    }

    fn with_unknown_keys(
        &self,
        node: &Node,
        input: &Value,
        keys: Vec<Json>,
        mut made: Payload,
    ) -> Payload {
        if keys.is_empty() {
            return made;
        }
        let mut issue = Raised::about(
            input,
            [
                ("code", "unrecognized_keys".into()),
                ("keys", Json::Array(keys)),
            ],
        )
        .going_on(true);
        issue.say_if_silent(node.error.as_ref());
        made.issues.push(issue);
        made
    }

    fn array(&self, node: &Node, element: SchemaId, payload: Payload) -> Ran {
        let Value::Array(items) = &payload.value else {
            return Ok(self.refuse(node, payload, |value| Raised::wrong_type("array", value)));
        };
        let items = items.borrow().clone();
        let mut results: Vec<Value> = Vec::with_capacity(items.len());
        let mut made = payload;
        for (place, item) in items.into_iter().enumerate() {
            let result = self.run_value(element, item)?;
            made.take_issues(&step(place), result.issues);
            results.push(result.value);
        }
        made.value = Value::array(results);
        Ok(made)
    }

    fn tuple(&self, node: &Node, tuple: &TupleSchema, payload: Payload) -> Ran {
        let Value::Array(items) = &payload.value else {
            return Ok(self.refuse(node, payload, |value| Raised::wrong_type("tuple", value)));
        };
        let input = items.borrow().clone();
        let nodes = tuple
            .items
            .iter()
            .map(|item| self.node(*item))
            .collect::<Result<Vec<&Node>, Failure>>()?;
        let needed = tail_start(&nodes, |item| item.absent.is_some());
        let mut made = payload;
        if tuple.rest.is_none() && input.len() != nodes.len() {
            let is_short = input.len() < needed;
            if is_short || input.len() > nodes.len() {
                made = self.wrong_length(
                    node,
                    made,
                    is_short,
                    if is_short { needed } else { nodes.len() },
                );
            }
            if is_short {
                made.value = Value::array(Vec::new());
                return Ok(made);
            }
        }
        self.tuple_items(tuple, &nodes, &input, made)
    }

    fn wrong_length(&self, node: &Node, payload: Payload, is_short: bool, bound: usize) -> Payload {
        let (code, limit) = match is_short {
            true => ("too_small", "minimum"),
            false => ("too_big", "maximum"),
        };
        self.refuse(node, payload, |value| {
            Raised::about(
                value,
                [
                    ("code", code.into()),
                    (limit, bound.into()),
                    ("inclusive", true.into()),
                    ("origin", "array".into()),
                ],
            )
        })
    }

    /// The items of a tuple. Missing ones at the end may be left out of the
    /// result, and what is wrong with those is not told.
    fn tuple_items(
        &self,
        tuple: &TupleSchema,
        nodes: &[&Node],
        input: &[Value],
        mut made: Payload,
    ) -> Ran {
        let tail = tail_start(nodes, |item| item.optional);
        let mut results: Vec<Value> = Vec::with_capacity(input.len());
        let mut firsts: Vec<Payload> = Vec::with_capacity(nodes.len());
        for (place, schema) in tuple.items.iter().enumerate() {
            let item = input.get(place).cloned().unwrap_or(Value::Undefined);
            firsts.push(self.run_value(*schema, item)?);
        }
        let mut rest: Vec<(usize, Payload)> = Vec::new();
        if let Some(schema) = tuple.rest {
            for (place, item) in input.iter().enumerate().skip(nodes.len()) {
                rest.push((place, self.run_value(schema, item.clone())?));
            }
        }
        // Zod tells what is wrong with the rest before the named items.
        let mut others: Vec<Value> = Vec::with_capacity(rest.len());
        for (place, result) in rest {
            made.take_issues(&step(place), result.issues);
            others.push(result.value);
        }
        for (place, result) in firsts.into_iter().enumerate() {
            let is_missing = place >= input.len() && place >= tail;
            let is_dropped =
                nodes[place].absent == Some(Absent::Allowed) || !result.issues.is_empty();
            if is_missing && is_dropped {
                break;
            }
            made.take_issues(&step(place), result.issues);
            results.push(result.value);
        }
        while results.len() > input.len()
            && nodes[results.len() - 1].optional
            && results.last().is_some_and(is_undefined)
        {
            results.pop();
        }
        results.extend(others);
        made.value = Value::array(results);
        Ok(made)
    }

    // --- records -----------------------------------------------------------

    fn record(&self, node: &Node, record: &RecordSchema, payload: Payload) -> Ran {
        if !matches!(payload.value, Value::Object(_)) {
            return Ok(self.refuse(node, payload, |value| Raised::wrong_type("record", value)));
        }
        let input = payload.value;
        let made = Payload {
            value: Value::object(Default::default()),
            ..payload
        };
        match &record.keys {
            Some(keys) => self.named_keys(node, record, keys, &input, made),
            None => self.any_keys(node, record, &input, made),
        }
    }

    fn invalid_key(&self, node: &Node, key: &Value, step: Json, issues: Vec<Raised>) -> Raised {
        let mut issue = Raised::about(
            key,
            [
                ("code", "invalid_key".into()),
                ("origin", "record".into()),
                ("issues", finished(issues)),
            ],
        )
        .at(vec![step]);
        issue.say_if_silent(node.error.as_ref());
        issue
    }

    fn record_value(
        &self,
        record: &RecordSchema,
        input: &Value,
        key: &str,
        step: &Json,
        name: &Value,
        made: &mut Payload,
    ) -> Result<(), Failure> {
        let name = script(name.to_key())?;
        if name.as_ref() == "__proto__" {
            return Ok(());
        }
        let result = self.run_value(record.value, script(get_property(input, key))?)?;
        made.take_issues(step, result.issues);
        script(set_property(&made.value, &name, result.value))
    }

    /// A record whose keys are listed: each is asked for, and no other is
    /// taken.
    fn named_keys(
        &self,
        node: &Node,
        record: &RecordSchema,
        keys: &[Json],
        input: &Value,
        mut made: Payload,
    ) -> Ran {
        let mut known: Vec<String> = Vec::with_capacity(keys.len());
        for key in keys {
            if !matches!(key, Json::String(_) | Json::Number(_)) {
                continue;
            }
            let name = js::to_js_string(key);
            known.push(name.clone());
            if name == "__proto__" {
                continue;
            }
            let key_value = from_json(key);
            let result = self.run_value(record.key, key_value.clone())?;
            if !result.issues.is_empty() {
                let issue = self.invalid_key(node, &key_value, key.clone(), result.issues);
                made.issues.push(issue);
                continue;
            }
            self.record_value(record, input, &name, key, &result.value, &mut made)?;
        }
        let unknown = own_keys(input)
            .iter()
            .filter(|key| !known.iter().any(|known| *known == ***key))
            .map(|key| key.as_ref().into())
            .collect();
        Ok(self.with_unknown_keys(node, input, unknown, made))
    }

    /// The result of a key against a key schema: a key that reads as a number
    /// may fit as one.
    fn key(&self, record: &RecordSchema, key: &str) -> Ran {
        let result = self.run_value(record.key, Value::str(key))?;
        if result.issues.is_empty() || !is_numeric(key) {
            return Ok(result);
        }
        let number = Value::Number(js::string_to_number(key));
        let retried = self.run_value(record.key, number)?;
        Ok(if retried.issues.is_empty() {
            retried
        } else {
            result
        })
    }

    /// A record whose keys must each fit a schema.
    fn any_keys(
        &self,
        node: &Node,
        record: &RecordSchema,
        input: &Value,
        mut made: Payload,
    ) -> Ran {
        for key in own_keys(input) {
            if key.as_ref() == "__proto__" {
                continue;
            }
            let step = Json::from(key.as_ref());
            let result = self.key(record, &key)?;
            if !result.issues.is_empty() {
                let issue = self.invalid_key(node, &Value::Str(key), step, result.issues);
                made.issues.push(issue);
                continue;
            }
            self.record_value(record, input, &key, &step, &result.value, &mut made)?;
        }
        Ok(made)
    }

    // --- choices -----------------------------------------------------------

    fn union(&self, node: &Node, options: &[SchemaId], payload: Payload) -> Ran {
        if let [only] = options {
            return self.run(*only, payload);
        }
        let mut results: Vec<Payload> = Vec::with_capacity(options.len());
        for option in options {
            let result = self.run_value(*option, payload.value.clone())?;
            if result.issues.is_empty() {
                return Ok(result);
            }
            results.push(result);
        }
        // One option whose checks alone failed is the one that was meant.
        let mut meant = results
            .iter()
            .enumerate()
            .filter(|(_, result)| !result.stops());
        if let (Some((place, _)), None) = (meant.next(), meant.next()) {
            return Ok(results.swap_remove(place));
        }
        let errors = results.into_iter().map(|result| finished(result.issues));
        let errors = Json::Array(errors.collect());
        Ok(self.refuse(node, payload, |value| {
            Raised::about(
                value,
                [("code", "invalid_union".into()), ("errors", errors)],
            )
        }))
    }

    fn tagged_union(&self, node: &Node, union: &TaggedUnion, payload: Payload) -> Ran {
        if !is_object(&payload.value) {
            return Ok(self.refuse(node, payload, |value| Raised::invalid_type("object", value)));
        }
        let tag = script(get_property(&payload.value, &union.tag))?;
        let stands_for = |value: &Json| match value {
            Json::Object(_) => is_undefined(&tag),
            plain => same_value_zero(&from_json(plain), &tag),
        };
        let chosen = union.values.iter().find(|(value, _)| stands_for(value));
        if let Some((_, Some(option))) = chosen {
            return self.run(union.options[*option], payload);
        }
        Ok(self.refuse(node, payload, |value| no_such_option(union, value)))
    }

    // --- wrappers ----------------------------------------------------------

    fn optional(&self, inner: SchemaId, mut payload: Payload) -> Ran {
        if !is_undefined(&payload.value) {
            return self.run(inner, payload);
        }
        if self.node(inner)?.absent != Some(Absent::Replaced) {
            return Ok(payload);
        }
        let result = self.run_value(inner, Value::Undefined)?;
        if result.issues.is_empty() {
            payload.value = result.value;
        }
        Ok(payload)
    }

    /// Put the stand-in where there is no value.
    fn fill(&self, tree: &'static serde_json::value::RawValue, mut payload: Payload) -> Ran {
        if is_undefined(&payload.value) {
            payload.value = script(self.code.evaluate(tree))?;
        }
        Ok(payload)
    }

    fn defaulted(
        &self,
        inner: SchemaId,
        tree: &'static serde_json::value::RawValue,
        payload: Payload,
    ) -> Ran {
        if is_undefined(&payload.value) {
            return self.fill(tree, payload);
        }
        let result = self.run(inner, payload)?;
        self.fill(tree, result)
    }

    /// The second schema sees what the first gives back, unless something is
    /// wrong with more than the names of its keys.
    fn pipe(&self, first: SchemaId, second: SchemaId, payload: Payload) -> Ran {
        let mut left = self.run(first, payload)?;
        if left
            .issues
            .iter()
            .any(|issue| issue.code() != "unrecognized_keys")
        {
            left.aborted = true;
            return Ok(left);
        }
        let next = Payload {
            value: left.value,
            issues: left.issues,
            aborted: false,
        };
        self.run(second, next)
    }
}

/// The issue about a field that tells none of the options.
fn no_such_option(union: &TaggedUnion, value: &Value) -> Raised {
    let known = union.values.iter().filter(|(_, option)| option.is_some());
    let mut options: Vec<Json> = Vec::new();
    let mut names: Vec<String> = Vec::new();
    for (value, _) in known {
        let is_missing = value.is_object();
        options.push(if is_missing {
            Json::Null
        } else {
            value.clone()
        });
        names.push(match is_missing {
            true => "'undefined'".to_string(),
            false => format!("'{}'", js::to_js_string(value)),
        });
    }
    let mut issue = Raised::about(
        value,
        [
            ("code", "invalid_union".into()),
            ("errors", Json::Array(Vec::new())),
            ("note", "No matching discriminator".into()),
            ("discriminator", union.tag.as_str().into()),
            ("options", Json::Array(options)),
        ],
    )
    .at(vec![union.tag.as_str().into()]);
    if !names.is_empty() {
        let expected = names.join(" | ");
        issue.message =
            Message::Worded(format!("Invalid discriminator value. Expected {expected}"));
    }
    issue
}
