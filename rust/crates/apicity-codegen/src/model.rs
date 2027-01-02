//! What the generators read: every provider's spec, and the object tree its
//! endpoints hang in.

use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::Path;

use apicity_check::{SchemaId, Schemas};
use apicity_core::spec::{CallShape, EndpointSpec, ProviderSpec};
use indexmap::IndexMap;
use serde::de::DeserializeOwned;
use serde_json::Value;

use crate::answers::Answers;
use crate::surface::{SchemaTypes, Surface};

/// One provider, loaded from `rust/spec/providers/<name>.json`.
#[derive(Debug)]
pub struct Provider {
    pub spec: ProviderSpec,
    /// The document its requests are validated with, as JSON text.
    pub schemas: &'static str,
    /// The same, read.
    pub tables: &'static Schemas,
    /// What each named validator accepts and returns in TypeScript.
    pub schema_types: SchemaTypes,
    /// What the package offers beside its calls.
    pub surface: Surface,
    /// What it declares its endpoints to answer with.
    pub answers: Answers,
    /// The spec file's name, for the header of what is generated from it.
    pub source: String,
}

impl Provider {
    /// A schema as a JSON Schema document.
    pub fn document(&self, schema: SchemaId) -> Result<Value, String> {
        let failed = |failure| {
            format!(
                "{} schema {}: {failure:?}",
                self.spec.provider,
                schema.place()
            )
        };
        self.tables.document(schema).map_err(failed)
    }

    /// Whether the endpoint's function gives a stream at once and sends
    /// nothing until somebody reads it.
    pub fn is_lazy(&self, endpoint: &EndpointSpec) -> bool {
        self.surface.lazy.contains(&key_of(endpoint))
    }

    /// Whether the endpoint's function hands `fetch` a form.
    pub fn sends_form(&self, endpoint: &EndpointSpec) -> bool {
        self.surface.forms.contains(&key_of(endpoint))
    }

    /// Where the endpoint's function takes the signal that ends its call.
    pub fn signal_place(&self, endpoint: &EndpointSpec) -> SignalPlace {
        let made = endpoint
            .access_path
            .as_deref()
            .and_then(|path| self.surface.others.get(path));
        if made.is_some_and(|other| other.own_signal) {
            return SignalPlace::Request;
        }
        if self.surface.signals.in_options.contains(&key_of(endpoint)) {
            return SignalPlace::Options;
        }
        SignalPlace::Last
    }

    /// Whether the endpoint's function ends with the reason its caller gives
    /// for ending it.
    pub fn passes_reason(&self, endpoint: &EndpointSpec) -> bool {
        self.surface.signals.with_reason.contains(&key_of(endpoint))
    }

    /// The client's tree, and that of what each other factory makes.
    pub fn trees(&self) -> Trees {
        let (mut client, _) = build_tree(&self.spec);
        let factories = self.surface.others.keys();
        let others = factories
            .filter_map(|name| Some((name.clone(), client.children.shift_remove(name)?)))
            .collect();
        Trees { client, others }
    }
}

/// Where a function takes its caller's signal.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SignalPlace {
    /// It is the last argument.
    Last,
    /// It is a field of the request.
    Request,
    /// It is in an object behind the request.
    Options,
}

/// What a package makes: its client, and by their names what the other
/// factories do.
pub struct Trees {
    pub client: Node,
    pub others: Vec<(String, Node)>,
}

/// `"METHOD dotPath"`: what the schemas know an endpoint by.
pub fn key_of(endpoint: &EndpointSpec) -> String {
    format!("{} {}", endpoint.method, endpoint.dot_path)
}

/// Every provider spec in `dir/providers`, in name order, with its schemas
/// from `dir/schemas`, its surface from `dir/surface` and its answers from
/// `dir/answers`.
pub fn load_providers(dir: &Path) -> Result<Vec<Provider>, String> {
    let specs = dir.join("providers");
    let mut paths: Vec<_> = fs::read_dir(&specs)
        .map_err(|error| format!("{}: {error}", specs.display()))?
        .filter_map(|entry| entry.ok().map(|entry| entry.path()))
        .filter(|path| path.extension().is_some_and(|ext| ext == "json"))
        .collect();
    paths.sort();
    paths.iter().map(|path| load_provider(path, dir)).collect()
}

fn read<T: DeserializeOwned>(path: &Path) -> Result<T, String> {
    let text = fs::read_to_string(path).map_err(|error| format!("{}: {error}", path.display()))?;
    serde_json::from_str(&text).map_err(|error| format!("{}: {error}", path.display()))
}

/// Write the request schema of every endpoint into its spec, which the files
/// leave out.
fn with_documents(provider: Provider) -> Result<Provider, String> {
    let mut documents: Vec<Option<Value>> = Vec::new();
    for endpoint in provider.spec.callables() {
        let schema = provider.tables.endpoint(&key_of(endpoint));
        documents.push(schema.map(|schema| provider.document(schema)).transpose()?);
    }
    let Provider { mut spec, .. } = provider;
    let callables = spec.endpoints.iter_mut().chain(&mut spec.functions);
    for (endpoint, document) in callables.zip(documents) {
        endpoint.schema = document;
    }
    Ok(Provider { spec, ..provider })
}

fn load_provider(path: &Path, dir: &Path) -> Result<Provider, String> {
    let spec: ProviderSpec = read(path)?;
    let source = path
        .file_name()
        .and_then(|name| name.to_str())
        .unwrap_or_default()
        .to_string();
    let answers: Answers = read(&dir.join("answers").join(&source))?;
    if let Some(key) = answers.lacks(spec.callables()) {
        return Err(format!(
            "answers of {source}: nothing on {key}\nask for it with: node rust/migrate/answers.mjs"
        ));
    }
    let schemas: Value = read(&dir.join("schemas").join(&source))?;
    // The generator runs once and needs them to its end.
    let schemas: &'static str = Box::leak(schemas.to_string().into_boxed_str());
    let tables = Schemas::read(schemas).map_err(|error| format!("schemas of {source}: {error}"))?;
    let schema_types: SchemaTypes = read(&dir.join("schema-types").join(&source))?;
    if !schema_types.schemas.keys().eq(tables.named().keys()) {
        return Err(format!(
            "schema types of {source} are stale: run node rust/migrate/schema-types.mjs"
        ));
    }
    with_documents(Provider {
        spec,
        schemas,
        tables: Box::leak(Box::new(tables)),
        schema_types,
        surface: read(&dir.join("surface").join(&source))?,
        answers,
        source,
    })
}

/// One node of the provider object: a namespace, an endpoint, or both.
#[derive(Debug, Default)]
pub struct Node {
    /// Index into [`ProviderSpec::callables`] when the node can be called.
    pub endpoint: Option<usize>,
    pub children: IndexMap<String, Node>,
    /// Where its members hang, for a node that hangs in two places.
    pub same: Option<String>,
}

impl Node {
    /// The node at a dot path under this one.
    pub fn at(&self, path: &str) -> Option<&Node> {
        path.split('.')
            .try_fold(self, |node, segment| node.children.get(segment))
    }

    /// The node that holds this one's members; `root` is the whole tree.
    pub fn members<'a>(&'a self, root: &'a Node) -> &'a Node {
        self.same
            .as_deref()
            .and_then(|path| root.at(path))
            .unwrap_or(self)
    }

    fn child_at(&mut self, path: &[&str]) -> &mut Node {
        let mut node = self;
        for segment in path {
            node = node.children.entry(segment.to_string()).or_default();
        }
        node
    }

    /// Put the members in the order of their paths; `path` is this node's.
    fn arrange(&mut self, path: &str, places: &HashMap<&str, usize>) {
        let own = |name: &str| {
            if path.is_empty() {
                name.to_string()
            } else {
                format!("{path}.{name}")
            }
        };
        self.children.sort_by_cached_key(|name, _| {
            places
                .get(own(name).as_str())
                .copied()
                .unwrap_or(usize::MAX)
        });
        for (name, child) in &mut self.children {
            child.arrange(&own(name), places);
        }
    }
}

/// The provider object as a tree: each endpoint at its access path, and at
/// every other path the TypeScript provider hangs the same function.
/// Returns the tree and the endpoints that found no place in it.
pub fn build_tree(provider: &ProviderSpec) -> (Node, Vec<usize>) {
    let mut root = Node::default();
    let mut by_path: IndexMap<&str, usize> = IndexMap::new();
    let mut homeless = Vec::new();
    for (index, endpoint) in provider.callables().enumerate() {
        match endpoint.access_path.as_deref() {
            Some(path) if !path.is_empty() && !by_path.contains_key(path) => {
                by_path.insert(path, index);
            }
            _ => homeless.push(index),
        }
    }
    for (path, index) in &by_path {
        let segments: Vec<&str> = path.split('.').collect();
        root.child_at(&segments).endpoint = Some(*index);
    }
    // A function that only does the same as another has its members, if any,
    // listed under its own path; one that hangs in two places has them once.
    let holders: HashSet<&str> = provider
        .tree
        .iter()
        .filter_map(|node| Some(node.path.rsplit_once('.')?.0))
        .collect();
    for node in &provider.tree {
        let Some(same) = node.same.as_deref().filter(|same| root.at(same).is_some()) else {
            continue;
        };
        let has_members = node.children > 0
            && root.at(same).is_some_and(|node| !node.children.is_empty())
            && !holders.contains(node.path.as_str());
        let segments: Vec<&str> = node.path.split('.').collect();
        let place = root.child_at(&segments);
        if place.endpoint.is_none() {
            place.endpoint = by_path.get(same).copied();
        }
        place.same = has_members.then(|| same.to_string());
    }
    let places = provider
        .tree
        .iter()
        .enumerate()
        .map(|(place, node)| (node.path.as_str(), place));
    root.arrange("", &places.collect());
    (root, homeless)
}

/// Functions of the TypeScript provider that are neither in the spec nor an
/// alias of one that is: helpers and variants nothing here describes.
pub fn extras(provider: &ProviderSpec) -> Vec<String> {
    let endpoints: HashSet<&str> = provider
        .callables()
        .filter_map(|endpoint| endpoint.access_path.as_deref())
        .collect();
    provider
        .tree
        .iter()
        .filter(|node| node.callable && !endpoints.contains(node.path.as_str()))
        .filter(|node| {
            !node
                .same
                .as_deref()
                .is_some_and(|same| endpoints.contains(same))
        })
        .map(|node| node.path.clone())
        .collect()
}

/// One leading argument that fills a URL placeholder.
#[derive(Debug, Clone, PartialEq)]
pub struct Positional {
    pub param: String,
    pub optional: bool,
}

/// One argument an endpoint declares besides its URL placeholders.
#[derive(Debug, Clone, PartialEq)]
pub struct Declared {
    pub param: String,
    pub index: usize,
    pub optional: bool,
    /// `string`, `number`, `boolean`, `string[]`, `json` or `file`.
    pub kind: String,
}

/// How an endpoint function takes its arguments.
#[derive(Debug, Clone, PartialEq, Default)]
pub struct Signature {
    pub positional: Vec<Positional>,
    pub declared: Vec<Declared>,
    /// False when the endpoint takes no request object.
    pub takes_body: bool,
}

fn shape_signature(shape: &CallShape) -> Signature {
    Signature {
        positional: shape
            .positional
            .iter()
            .map(|entry| Positional {
                param: entry.param.clone(),
                optional: entry.optional,
            })
            .collect(),
        declared: shape
            .arguments
            .iter()
            .flatten()
            .map(|argument| Declared {
                param: argument.param.clone(),
                index: argument.index,
                optional: argument.optional,
                kind: argument.kind.clone(),
            })
            .collect(),
        takes_body: shape.body.as_deref() != Some("none"),
    }
}

/// The signature of `endpoint`: from its call shape when it has one, else
/// one request object and nothing else.
pub fn signature(endpoint: &EndpointSpec) -> Signature {
    match &endpoint.call_shape {
        Some(shape) => shape_signature(shape),
        None => Signature {
            takes_body: true,
            ..Signature::default()
        },
    }
}

/// True for a paid endpoint that takes an approval beside its request.
pub fn is_gated(endpoint: &EndpointSpec) -> bool {
    endpoint.gate == "sdk"
}

/// True when the client's `option` changes the request of the endpoint.
pub fn reads_option(endpoint: &EndpointSpec, option: &str) -> bool {
    endpoint
        .http
        .iter()
        .flat_map(|http| &http.options)
        .any(|rule| rule.name == option)
}

/// True when the provider's client can be made with a pay gate.
pub fn has_gate(provider: &ProviderSpec) -> bool {
    provider.callables().any(is_gated)
}

/// True when the answer may arrive as a stream of items.
pub fn may_stream(endpoint: &EndpointSpec) -> bool {
    endpoint
        .response
        .as_ref()
        .is_some_and(|response| response.stream.is_some() || response.ok == "sse")
}
