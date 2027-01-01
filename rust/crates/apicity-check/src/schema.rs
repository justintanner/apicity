//! The schema tables, as `rust/migrate/export-schemas.mjs` writes them.
//!
//! A provider's table can hold thousands of schemas and a request needs a few
//! dozen, so each is read the first time it is used.

use std::collections::{BTreeMap, HashMap};
use std::rc::Rc;
use std::sync::OnceLock;

use apicity_script::{to_json, Code, FunctionId, Library, Regex, Value};
use indexmap::IndexMap;
use serde::Deserialize;
use serde_json::value::RawValue;
use serde_json::{Number, Value as Json};

use crate::parse::seen;
use crate::Failure;

type Raw = &'static RawValue;

/// Where a schema is in its provider's table.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(transparent)]
pub struct SchemaId(usize);

impl SchemaId {
    pub fn place(self) -> usize {
        self.0
    }
}

/// What a value must be.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "snake_case", bound(deserialize = "'de: 'static"))]
pub enum Kind {
    String,
    Number,
    Boolean,
    Null,
    Undefined,
    Unknown,
    Never,
    Function,
    /// Anything, the checks decide.
    Custom,
    /// One of these plain values.
    OneOf(Vec<Json>),
    Object(ObjectSchema),
    Array(SchemaId),
    Tuple(TupleSchema),
    Record(RecordSchema),
    Union(Vec<SchemaId>),
    TaggedUnion(TaggedUnion),
    Optional(SchemaId),
    Nullable(SchemaId),
    Lazy(SchemaId),
    /// A schema, and the expression that stands in for a missing value.
    Default(SchemaId, Raw),
    /// The same, but the stand-in is held against the schema too.
    Prefault(SchemaId, Raw),
    Pipe(SchemaId, SchemaId),
}

#[derive(Debug, Deserialize)]
pub struct ObjectSchema {
    /// The known keys, in the order they are looked at.
    pub shape: Vec<(String, SchemaId)>,
    /// What the other keys must hold; left out of the result without it.
    pub rest: Option<SchemaId>,
}

#[derive(Debug, Deserialize)]
pub struct TupleSchema {
    pub items: Vec<SchemaId>,
    pub rest: Option<SchemaId>,
}

#[derive(Debug, Deserialize)]
pub struct RecordSchema {
    pub key: SchemaId,
    pub value: SchemaId,
    /// The keys it asks for, when its key schema names them.
    pub keys: Option<Vec<Json>>,
}

/// Options told apart by the value of one field.
#[derive(Debug, Deserialize)]
pub struct TaggedUnion {
    pub options: Vec<SchemaId>,
    pub tag: String,
    /// The field's values and the option each stands for, `{}` meaning no
    /// value; `None` for a value that several options claim.
    pub values: Vec<(Json, Option<usize>)>,
}

/// How a schema takes a missing value.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Absent {
    /// It may be missing.
    Allowed,
    /// Something is put in its place.
    Replaced,
}

/// A regular expression, compiled the first time it is used.
#[derive(Debug, Deserialize)]
#[serde(from = "(String, String)")]
pub struct Pattern {
    pub source: String,
    pub flags: String,
    compiled: OnceLock<Result<Regex, String>>,
}

impl From<(String, String)> for Pattern {
    fn from((source, flags): (String, String)) -> Self {
        Self {
            source,
            flags,
            compiled: OnceLock::new(),
        }
    }
}

impl Pattern {
    pub fn test(&self, text: &str) -> Result<bool, Failure> {
        let compiled = self
            .compiled
            .get_or_init(|| Regex::new(&self.source, &self.flags));
        match compiled {
            Ok(regex) => Ok(regex.test(text)),
            Err(problem) => Err(Failure::Unsupported(problem.clone())),
        }
    }

    /// The pattern as JavaScript prints it.
    pub fn literal(&self) -> String {
        format!("/{}/{}", self.source, self.flags)
    }
}

#[derive(Debug, Default, Deserialize)]
pub struct UrlRule {
    pub protocol: Option<Pattern>,
    pub hostname: Option<Pattern>,
}

#[derive(Debug, Deserialize)]
#[serde(bound(deserialize = "'de: 'static"))]
pub struct Refinement {
    pub call: FunctionId,
    #[serde(default)]
    pub path: Vec<Json>,
    pub params: Option<Raw>,
}

/// What a check asks of a value of the right type.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "snake_case", bound(deserialize = "'de: 'static"))]
pub enum Rule {
    MinLength(Number),
    MaxLength(Number),
    LengthEquals(Number),
    /// A bound, and whether it is allowed itself.
    GreaterThan(Number, bool),
    LessThan(Number, bool),
    MultipleOf(Number),
    Integer,
    Regex(Pattern),
    Date(Pattern),
    StartsWith(String),
    Base64,
    Url(UrlRule),
    Refine(Refinement),
    InstanceOf(String),
    SuperRefine(FunctionId),
    Overwrite(FunctionId),
}

#[derive(Debug, Deserialize)]
#[serde(bound(deserialize = "'de: 'static"))]
pub struct Check {
    pub rule: Rule,
    /// The message that replaces the usual one.
    pub error: Option<String>,
    /// Leave out the checks after this one when it fails.
    #[serde(default)]
    pub abort: bool,
}

#[derive(Debug, Deserialize)]
#[serde(bound(deserialize = "'de: 'static"))]
pub struct Node {
    pub kind: Kind,
    #[serde(default)]
    pub checks: Vec<Check>,
    /// The message that replaces the usual one.
    pub error: Option<String>,
    /// `None` when the value must be there.
    pub absent: Option<Absent>,
    /// Whether the result may be missing.
    #[serde(default)]
    pub optional: bool,
    /// Whether [`Kind::OneOf`] is a literal and no enum.
    #[serde(default)]
    pub literal: bool,
    /// What the package says of it.
    pub about: Option<String>,
}

/// A function of the package's own that looks a request over.
#[derive(Debug, Clone, Copy, Deserialize)]
pub struct OwnCheck {
    pub call: FunctionId,
    /// Whether it throws what it finds. Otherwise it gives back a list of
    /// issues.
    pub throws: bool,
}

#[derive(Debug, Deserialize)]
#[serde(bound(deserialize = "'de: 'static"))]
struct Tables {
    endpoints: HashMap<String, SchemaId>,
    guards: HashMap<String, SchemaId>,
    parameters: HashMap<String, HashMap<String, SchemaId>>,
    checks: HashMap<String, OwnCheck>,
    /// The other schemas some functions carry, by name.
    carried: HashMap<String, IndexMap<String, SchemaId>>,
    /// The schemas the package exports, by name.
    named: BTreeMap<String, SchemaId>,
    /// The maps of schemas it exports, by name.
    maps: BTreeMap<String, IndexMap<String, SchemaId>>,
    nodes: Vec<Raw>,
    /// The hand-written functions.
    code: Library,
}

/// One provider's schemas.
#[derive(Debug)]
pub struct Schemas {
    tables: Tables,
    nodes: Vec<OnceLock<Node>>,
}

impl Schemas {
    /// The schemas in a document `export-schemas.mjs` wrote.
    pub fn read(text: &'static str) -> Result<Self, String> {
        let tables: Tables = serde_json::from_str(text).map_err(|error| error.to_string())?;
        let nodes = tables.nodes.iter().map(|_| OnceLock::new()).collect();
        Ok(Self { tables, nodes })
    }

    /// The endpoints that have a request schema, by `"METHOD dotPath"`.
    pub fn endpoints(&self) -> impl Iterator<Item = &String> {
        self.tables.endpoints.keys()
    }

    /// The request schema of an endpoint, by `"METHOD dotPath"`.
    pub fn endpoint(&self, key: &str) -> Option<SchemaId> {
        self.tables.endpoints.get(key).copied()
    }

    /// The schema a request for `model` must also meet.
    pub fn guard(&self, model: &str) -> Option<SchemaId> {
        self.tables.guards.get(model).copied()
    }

    /// The schema of an endpoint's path parameter, when it has one.
    pub fn parameter(&self, key: &str, name: &str) -> Option<SchemaId> {
        self.tables.parameters.get(key)?.get(name).copied()
    }

    /// The schemas an endpoint's function carries besides that of its
    /// request, such as the one for its answer.
    pub fn carried(&self, key: &str) -> Option<&IndexMap<String, SchemaId>> {
        self.tables.carried.get(key)
    }

    /// The schemas the package exports, by name.
    pub fn named(&self) -> &BTreeMap<String, SchemaId> {
        &self.tables.named
    }

    /// The maps of schemas the package exports, by name.
    pub fn maps(&self) -> &BTreeMap<String, IndexMap<String, SchemaId>> {
        &self.tables.maps
    }

    /// The schema at a place in the table.
    pub fn at(&self, place: usize) -> Option<SchemaId> {
        (place < self.nodes.len()).then_some(SchemaId(place))
    }

    pub(crate) fn own_check(&self, name: &str) -> Result<OwnCheck, Failure> {
        let missing = || Failure::Unsupported(format!("unsupported: there is no check {name}"));
        self.tables.checks.get(name).copied().ok_or_else(missing)
    }

    pub(crate) fn node(&self, id: SchemaId) -> Result<&Node, Failure> {
        let missing = || Failure::Unsupported(format!("unsupported: there is no schema {}", id.0));
        let cell = self.nodes.get(id.0).ok_or_else(missing)?;
        if let Some(node) = cell.get() {
            return Ok(node);
        }
        let node = serde_json::from_str(self.tables.nodes[id.0].get()).map_err(|error| {
            Failure::Unsupported(format!(
                "unsupported: schema {} does not read: {error}",
                id.0
            ))
        })?;
        Ok(cell.get_or_init(|| node))
    }

    /// The value that stands in for a missing one; `None` is `undefined`.
    pub(crate) fn stand_in(&'static self, tree: Raw) -> Result<Option<Json>, Failure> {
        let value = self.code().evaluate(tree).map_err(Failure::from_script)?;
        to_json(&value).map_err(Failure::from_script)
    }

    pub(crate) fn code(&'static self) -> Rc<Code> {
        Code::with_schemas(&self.tables.code, move |place| seen(self, SchemaId(place)))
    }

    /// Call one of the hand-written functions.
    pub(crate) fn call(&'static self, id: FunctionId, args: &[Value]) -> Result<Value, Failure> {
        self.code().call(id, args).map_err(Failure::from_script)
    }
}

/// A document of schemas, read when the first request is held against it.
#[derive(Debug)]
pub struct SchemaSource {
    text: &'static str,
    read: OnceLock<Result<Schemas, String>>,
}

impl SchemaSource {
    pub const fn new(text: &'static str) -> Self {
        Self {
            text,
            read: OnceLock::new(),
        }
    }

    pub fn schemas(&'static self) -> Result<&'static Schemas, Failure> {
        let unread = |problem: &String| {
            Failure::Unsupported(format!("unsupported: the schemas do not read: {problem}"))
        };
        self.read
            .get_or_init(|| Schemas::read(self.text))
            .as_ref()
            .map_err(unread)
    }
}
