//! Emit the Rust bindings: one module per provider, a method per endpoint,
//! nested the way the provider object nests.

use apicity_core::local;
use apicity_core::session::kind_of;
use apicity_core::spec::{EndpointSpec, ProviderSpec};
use indexmap::IndexMap;
use serde_json::Value;

use crate::beside::{self, Other};
use crate::helpers::helpers_rs;
use crate::model::{self, Declared, Node, Provider};
use crate::names::{pascal_case, rust_ident, Names};
use crate::rust_sessions;

/// The provider struct's name: the factory's name without `create`.
pub fn provider_type(provider: &ProviderSpec) -> String {
    match provider.factory.strip_prefix("create") {
        Some(rest) if !rest.is_empty() => rest.to_string(),
        _ => pascal_case(&provider.provider),
    }
}

/// The module a provider's bindings live in.
pub fn module_name(provider: &ProviderSpec) -> String {
    rust_ident(&provider.provider)
}

/// What a method returns, and the helper that narrows the result to it.
fn result_of(endpoint: &EndpointSpec) -> (&'static str, Option<&'static str>) {
    if local::is_local(endpoint) {
        return ("Value", Some("json"));
    }
    let Some(response) = &endpoint.response else {
        return ("Output", None);
    };
    let either = response.invalid.as_deref() == Some("text") || !response.cases.is_empty();
    if response.stream.is_some() || either {
        return ("Output", None);
    }
    let odd_empty = matches!(
        response.empty.as_deref(),
        Some("undefined") | Some("string")
    );
    match response.ok.as_str() {
        "json" if !odd_empty => ("Value", Some("json")),
        "text" => ("String", Some("text")),
        "void" => ("()", Some("unit")),
        "bytes" => ("Payload", Some("bytes")),
        _ => ("Output", None),
    }
}

/// The Rust parameter type of a declared argument.
fn declared_type(argument: &Declared) -> String {
    let base = match argument.kind.as_str() {
        "string" => "&str",
        "number" => "f64",
        "boolean" => "bool",
        "string[]" => "&[&str]",
        "file" => "&File",
        _ => "Value",
    };
    if argument.optional {
        format!("Option<{base}>")
    } else {
        base.to_string()
    }
}

/// The expression that turns a declared argument into `Option<Value>`.
fn declared_value(argument: &Declared, name: &str) -> String {
    let convert = match argument.kind.as_str() {
        "file" => "File::to_value",
        "string[]" => "client::strings",
        "string" | "number" | "boolean" => "Value::from",
        _ => "",
    };
    match (argument.optional, convert.is_empty()) {
        (true, true) => name.to_string(),
        (true, false) => format!("{name}.map({convert})"),
        (false, true) => format!("Some({name})"),
        (false, false) => format!("Some({convert}({name}))"),
    }
}

/// A short name for a schema's type, for the field list in a doc comment.
fn type_word(schema: &Value) -> &'static str {
    if schema.get("enum").is_some() || schema.get("const").is_some() {
        return "enum";
    }
    match schema.get("type").and_then(Value::as_str) {
        Some("string") => "string",
        Some("number") => "number",
        Some("integer") => "integer",
        Some("boolean") => "boolean",
        Some("array") => "array",
        Some("object") => "object",
        _ => "any",
    }
}

/// What the fields of the endpoint's schema are fields of; nothing when the
/// docs name them elsewhere. A session's schema is that of the event which
/// names the model.
fn fields_title(endpoint: &EndpointSpec) -> Option<&'static str> {
    match endpoint.session.as_deref() {
        None => Some("Request fields"),
        Some(session) => kind_of(session).map(|_| "The fields of the event that names the model"),
    }
}

/// One doc line per request field: its name, type and whether it is needed.
fn field_docs(endpoint: &EndpointSpec, pad: &str) -> String {
    let Some(title) = fields_title(endpoint) else {
        return String::new();
    };
    let Some(properties) = endpoint
        .schema
        .as_ref()
        .and_then(|schema| schema.get("properties"))
        .and_then(Value::as_object)
    else {
        return String::new();
    };
    let required: Vec<&str> = endpoint
        .schema
        .as_ref()
        .and_then(|schema| schema.get("required"))
        .and_then(Value::as_array)
        .map(|names| names.iter().filter_map(Value::as_str).collect())
        .unwrap_or_default();
    if properties.is_empty() {
        return String::new();
    }
    let mut out = format!("{pad}///\n{pad}/// {title}:\n");
    for (name, schema) in properties {
        let need = if required.contains(&name.as_str()) {
            "required"
        } else {
            "optional"
        };
        out.push_str(&format!(
            "{pad}/// - `{name}`: {}, {need}\n",
            type_word(schema)
        ));
    }
    out
}

fn endpoint_docs(endpoint: &EndpointSpec, pad: &str) -> String {
    if let Some(reason) = &endpoint.deprecated {
        return format!("{pad}#[deprecated(note = {reason:?})]\n");
    }
    let mut out = format!("{pad}/// `{} {}`\n", endpoint.method, endpoint.full_url);
    if !endpoint.docs_url.is_empty() {
        out.push_str(&format!(
            "{pad}///\n{pad}/// Docs: <{}>\n",
            endpoint.docs_url
        ));
    }
    if endpoint.paid {
        out.push_str(&format!(
            "{pad}///\n{pad}/// This endpoint is billed by the provider.\n"
        ));
    }
    out.push_str(&field_docs(endpoint, pad));
    out
}

/// The parameters and the body expression of one endpoint method.
struct Arguments {
    /// `name: Type` for each parameter after `&self`.
    parameters: Vec<String>,
    /// `("param", Some(name))` for each URL placeholder.
    positional: Vec<String>,
    /// Statements that build `body`, when it is not one expression.
    setup: Vec<String>,
    /// The expression for the body argument.
    body: String,
}

fn arguments_of(endpoint: &EndpointSpec) -> Arguments {
    let signature = model::signature(endpoint);
    let mut names = Names::with_reserved(&["self", "body", "on_item", "otp"]);
    let mut out = Arguments {
        parameters: Vec::new(),
        positional: Vec::new(),
        setup: Vec::new(),
        body: "None".to_string(),
    };
    for entry in &signature.positional {
        let name = names.unique(&rust_ident(&entry.param));
        let (kind, value) = match entry.optional {
            true => ("Option<&str>", name.clone()),
            false => ("&str", format!("Some({name})")),
        };
        out.parameters.push(format!("{name}: {kind}"));
        out.positional.push(format!("({:?}, {value})", entry.param));
    }
    if !signature.declared.is_empty() {
        out.setup
            .push("let mut body = serde_json::Map::new();".to_string());
        let mut declared: Vec<&Declared> = signature.declared.iter().collect();
        declared.sort_by_key(|argument| argument.index);
        for argument in declared {
            let name = names.unique(&rust_ident(&argument.param));
            out.parameters
                .push(format!("{name}: {}", declared_type(argument)));
            out.setup.push(format!(
                "client::put(&mut body, {:?}, {});",
                argument.param,
                declared_value(argument, &name)
            ));
        }
        out.body = "Some(Value::Object(body))".to_string();
        return out;
    }
    if signature.takes_body {
        let name = names.unique("request");
        out.parameters
            .push(format!("{name}: impl Into<Option<Value>>"));
        out.body = format!("{name}.into()");
    }
    out
}

/// The ways one endpoint is offered as a method.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Variant {
    Plain,
    /// Takes the one-time password that approves a paid call.
    Approved,
    /// Takes a callback for the items of a streamed answer.
    Streaming,
}

impl Variant {
    /// The parameter it takes after all the others.
    fn parameter(self) -> Option<String> {
        match self {
            Variant::Plain => None,
            Variant::Approved => Some("otp: &str".to_string()),
            Variant::Streaming => Some("on_item: impl FnMut(&Value) -> F".to_string()),
        }
    }

    /// What it is generic over.
    fn generics(self) -> &'static str {
        match self {
            Variant::Plain | Variant::Approved => "",
            Variant::Streaming => "<F: client::Flow>",
        }
    }

    fn docs(self) -> &'static str {
        match self {
            Variant::Plain => "",
            Variant::Approved => {
                "    ///\n    /// With the one-time password that approves this request, for a client whose\n    /// pay gate is armed.\n"
            }
            Variant::Streaming => {
                "    ///\n    /// Hands each item of a streamed answer to `on_item` as it arrives, until that\n    /// returns `ControlFlow::Break(())`; an answer that does not stream is returned\n    /// whole.\n"
            }
        }
    }
}

/// One endpoint as a method named `name`.
fn endpoint_method(
    endpoint: &EndpointSpec,
    index: usize,
    name: &str,
    client: &str,
    variant: Variant,
) -> String {
    let arguments = arguments_of(endpoint);
    let (returns, narrow) = match variant {
        Variant::Streaming => ("Output", None),
        Variant::Plain | Variant::Approved => result_of(endpoint),
    };
    let mut parameters = vec!["&self".to_string()];
    parameters.extend(arguments.parameters.iter().cloned());
    parameters.extend(variant.parameter());
    let mut out = endpoint_docs(endpoint, "    ");
    out.push_str(variant.docs());
    out.push_str(&format!(
        "    pub fn {name}{}({}) -> Result<{returns}> {{\n",
        variant.generics(),
        parameters.join(", ")
    ));
    for line in &arguments.setup {
        out.push_str(&format!("        {line}\n"));
    }
    let target = format!(
        "client::at({index}, {:?}, {:?})",
        endpoint.method, endpoint.dot_path
    );
    let given = format!(
        "client::given(&[{}], {})",
        arguments.positional.join(", "),
        arguments.body
    );
    let call = match variant {
        Variant::Plain => format!("{client}.call({target}, {given})"),
        Variant::Approved => format!("{client}.call({target}, {given}.approved_by(otp))"),
        Variant::Streaming => format!("{client}.call_streaming({target}, {given}, on_item)"),
    };
    match narrow {
        Some(helper) => out.push_str(&format!("        client::{helper}({call})\n")),
        None => out.push_str(&format!("        {call}\n")),
    }
    out.push_str("    }\n");
    out
}

/// The methods one endpoint contributes: the call, and the same call with a
/// one-time password when it is paid, or with a callback for the items when
/// it may stream.
fn endpoint_methods(
    provider: &ProviderSpec,
    index: usize,
    name: &str,
    client: &str,
    names: &mut Names,
) -> String {
    let Some(endpoint) = provider.callable(index) else {
        return String::new();
    };
    if endpoint.session.is_some() {
        let docs = endpoint_docs(endpoint, "    ");
        return rust_sessions::session_method(endpoint, &docs, index, name, client);
    }
    let bare = name.trim_start_matches("r#");
    let others = [
        (model::is_gated(endpoint), "approved", Variant::Approved),
        (model::may_stream(endpoint), "streaming", Variant::Streaming),
    ];
    let mut out = endpoint_method(endpoint, index, name, client, Variant::Plain);
    for (_, suffix, variant) in others.into_iter().filter(|(is_offered, ..)| *is_offered) {
        let name = names.unique(&format!("{bare}_{suffix}"));
        out.push('\n');
        out.push_str(&endpoint_method(endpoint, index, &name, client, variant));
    }
    out
}

/// Everything being generated for one provider module.
struct Module<'a> {
    provider: &'a ProviderSpec,
    /// The whole tree, for the namespaces that hang in two places.
    root: &'a Node,
    /// What the names of its namespaces' types begin with.
    prefix: &'a str,
    /// The type of each namespace made so far, by its path.
    made: IndexMap<String, String>,
    /// Struct names taken so far.
    types: Names,
    /// Namespace structs, in the order they were reached.
    structs: Vec<String>,
}

impl Module<'_> {
    /// The methods of one namespace: an accessor for each child that has
    /// children of its own, a method for each child that is an endpoint.
    /// Queues the struct of every child namespace.
    ///
    /// `client` is the expression for the client inside a method: `self.0`
    /// in a namespace struct, `self.client` in the provider struct.
    fn members(&mut self, node: &Node, path: &[String], client: &str, lifetime: &str) -> String {
        // A reference to the client, to build a child namespace from.
        let reference = if client == "self.0" {
            client.to_string()
        } else {
            format!("&{client}")
        };
        let mut names = Names::with_reserved(&["new", "from_env", "client", "call", "with_client"]);
        let mut chunks: Vec<String> = Vec::new();
        for (key, child) in &node.children {
            let name = names.unique(&rust_ident(key));
            let mut child_path = path.to_vec();
            child_path.push(key.clone());
            if child.members(self.root).children.is_empty() {
                if let Some(index) = child.endpoint {
                    chunks.push(endpoint_methods(
                        self.provider,
                        index,
                        &name,
                        client,
                        &mut names,
                    ));
                }
                continue;
            }
            let type_name = self.namespace(child, &child_path);
            chunks.push(format!(
                "    /// The `{}` namespace.\n    pub fn {name}(&self) -> {type_name}<{lifetime}> {{\n        {type_name}({reference})\n    }}\n",
                child_path.join(".")
            ));
        }
        chunks.retain(|chunk| !chunk.is_empty());
        chunks.join("\n")
    }

    /// Emit the struct for a namespace node; returns its name. One that hangs
    /// in two places has one struct, named after the first.
    fn namespace(&mut self, node: &Node, path: &[String]) -> String {
        let first = node.same.clone().unwrap_or_else(|| path.join("."));
        if let Some(type_name) = self.made.get(&first) {
            return type_name.clone();
        }
        let node = node.members(self.root);
        let path: Vec<String> = first.split('.').map(str::to_string).collect();
        let path = path.as_slice();
        let segments: String = path.iter().map(|segment| pascal_case(segment)).collect();
        let wanted = format!("{}{segments}", self.prefix);
        let type_name = self.types.unique(&wanted);
        self.made.insert(first, type_name.clone());
        let mut body = String::new();
        if let Some(index) = node.endpoint {
            let mut names = Names::default();
            body.push_str(&endpoint_methods(
                self.provider,
                index,
                "call",
                "self.0",
                &mut names,
            ));
        }
        let members = self.members(node, path, "self.0", "'a");
        if !body.is_empty() && !members.is_empty() {
            body.push('\n');
        }
        body.push_str(&members);
        self.structs.push(format!(
            "/// The `{}` namespace of `{}`.\npub struct {type_name}<'a>(&'a Client);\n\nimpl<'a> {type_name}<'a> {{\n{body}}}\n",
            path.join("."),
            self.provider.provider
        ));
        type_name
    }
}

fn constructors(provider: &Provider, type_name: &str) -> String {
    let callbacks = &provider.surface.callbacks;
    let provider = &provider.spec;
    let name = &provider.provider;
    let mut out = String::new();
    if provider.env_var.is_empty() {
        out.push_str(&format!(
            "    /// A client. `{name}` needs no credential.\n    pub fn new() -> Self {{\n        Self {{\n            client: Client::new({name:?}, None),\n        }}\n    }}\n\n"
        ));
    } else {
        out.push_str(&format!(
            "    /// A client that authenticates with `credential` (`{}`).\n    pub fn new(credential: impl Into<String>) -> Self {{\n        Self {{\n            client: Client::new({name:?}, Some(credential.into())),\n        }}\n    }}\n\n",
            provider.env_var
        ));
        out.push_str(&format!(
            "    /// A client with the credential read from `{}`.\n    pub fn from_env() -> Result<Self> {{\n        Ok(Self {{\n            client: Client::from_env({name:?})?,\n        }})\n    }}\n\n",
            provider.env_var
        ));
    }
    out.push_str(&client_methods(type_name));
    if let Some((name, option)) = &callbacks.key {
        let method = rust_ident(&format!("set_{name}"));
        out.push_str(&format!(
            r#"
    /// Ask for a fresh `{option}` on each call that uses it. An empty
    /// string omits the credential, even when a fixed one is configured.
    pub fn {method}(
        &mut self,
        provide: impl Fn() -> Result<String> + Send + Sync + 'static,
    ) -> &mut Self {{
        self.client.key_provider = Some(({option:?}, Box::new(provide)));
        self
    }}
"#
        ));
    }
    if let Some(name) = &callbacks.signer {
        let method = rust_ident(&format!("set_{name}"));
        out.push_str(&format!(
            r#"
    /// Use the package's `{name}` callback in place of stored
    /// credentials. The argument and result have the same JSON fields
    /// as the package. Returning an error stops the request.
    pub fn {method}(
        &mut self,
        sign: impl Fn(&Value) -> Result<Value> + Send + Sync + 'static,
    ) -> &mut Self {{
        self.client.signer = Some(({name:?}, Box::new(sign)));
        self
    }}
"#
        ));
    }
    out
}

/// The methods of a client type that reach the client underneath.
fn client_methods(type_name: &str) -> String {
    format!(
        "    /// A {type_name} over a client you configured yourself.\n    pub fn with_client(client: Client) -> Self {{\n        Self {{ client }}\n    }}\n\n    /// The client underneath: set a base URL, a timeout or an option on it.\n    pub fn client(&mut self) -> &mut Client {{\n        &mut self.client\n    }}\n"
    )
}

/// How a client is made that another factory of the package makes: with the
/// options it cannot do without.
fn other_constructors(
    provider: &ProviderSpec,
    factory: &str,
    other: &Other,
    type_name: &str,
) -> String {
    let parameters: Vec<String> = other
        .needs
        .iter()
        .map(|option| format!("{}: impl Into<String>", rust_ident(option)))
        .collect();
    let set = other.needs.iter().map(|option| {
        format!(
            "        client.set_option({option:?}, Value::from({}.into()));\n",
            rust_ident(option)
        )
    });
    let set: String = set.collect();
    let mark = if set.is_empty() { "" } else { "mut " };
    format!(
        "    /// What `{factory}` of the package makes.\n    pub fn new({}) -> Self {{\n        let {mark}client = Client::new({:?}, None);\n{set}        Self {{ client }}\n    }}\n\n{}",
        parameters.join(", "),
        provider.provider,
        client_methods(type_name)
    )
}

/// A client type: its constructors, and a member for each child of its tree.
fn client_type(about: &str, type_name: &str, constructors: &str, members: &str) -> String {
    let gap = if members.is_empty() { "" } else { "\n" };
    format!("/// {about}\npub struct {type_name} {{\n    client: Client,\n}}\n\nimpl {type_name} {{\n{constructors}{gap}{members}}}\n")
}

/// The type of what another factory of the package makes, and the types of
/// its namespaces; `types` are the names the module has taken.
fn other_types(
    provider: &ProviderSpec,
    factory: &str,
    other: &Other,
    root: &Node,
    types: &mut Names,
) -> String {
    let (type_name, _) = beside::made_name(factory, root);
    let type_name = types.unique(&type_name);
    let mut module = Module {
        provider,
        root,
        prefix: &type_name,
        made: IndexMap::new(),
        types: std::mem::take(types),
        structs: Vec::new(),
    };
    let own = root.endpoint.map(|index| {
        endpoint_methods(
            provider,
            index,
            "call",
            "self.client",
            &mut Names::default(),
        )
    });
    let members = own.unwrap_or_default() + &module.members(root, &[], "self.client", "'_");
    let about = format!(
        "What `{factory}` of the `{}` package makes.",
        provider.provider
    );
    let constructors = other_constructors(provider, factory, other, &type_name);
    let whole = client_type(&about, &type_name, &constructors, &members);
    let structs = module.structs.iter().map(|item| format!("\n{item}"));
    let out = format!("\n{whole}{}", structs.collect::<String>());
    *types = module.types;
    out
}

/// `src/<provider>.rs`.
pub fn provider_module(provider: &Provider) -> String {
    let spec = &provider.spec;
    let trees = provider.trees();
    let type_name = provider_type(spec);
    let mut module = Module {
        provider: spec,
        root: &trees.client,
        prefix: "",
        made: IndexMap::new(),
        types: Names::with_reserved(&[
            type_name.as_str(),
            "Client",
            "Connection",
            "File",
            "Output",
            "Payload",
            "Result",
            "Transcription",
            "Value",
        ]),
        structs: Vec::new(),
    };
    let members = module.members(&trees.client, &[], "self.client", "'_");
    let mut out = format!(
        "//! The `{}` provider: {} endpoints.\n//!\n//! GENERATED by apicity-codegen from rust/spec/providers/{} — do not edit.\n\n",
        spec.provider,
        spec.endpoints.len(),
        provider.source
    );
    out.push_str("#![allow(clippy::too_many_arguments, clippy::new_without_default)]\n\n");
    out.push_str("#[allow(unused_imports)]\nuse serde_json::Value;\n\n");
    out.push_str("#[allow(unused_imports)]\nuse crate::client::{self, Client, File};\n#[allow(unused_imports)]\nuse crate::{Connection, Output, Payload, Result, Transcription};\n");
    let written = beside::written(&spec.provider);
    out.push_str(written.map_or("", |written| written.uses));
    out.push('\n');
    let about = format!("The `{}` provider.", spec.provider);
    out.push_str(&client_type(
        &about,
        &type_name,
        &constructors(provider, &type_name),
        &members,
    ));
    for item in &module.structs {
        out.push('\n');
        out.push_str(item);
    }
    let mut types = module.types;
    for (factory, root) in &trees.others {
        out.push_str(&other_types(
            spec,
            factory,
            &provider.surface.others[factory],
            root,
            &mut types,
        ));
    }
    out.push_str(&helpers_rs(provider));
    out.push_str(&rust_sessions::functions(&spec.provider));
    out.push_str(written.map_or("", |written| written.rust));
    out
}

/// `src/lib.rs` of the bindings crate.
pub fn lib_rs(providers: &[Provider]) -> String {
    let total: usize = providers
        .iter()
        .map(|provider| provider.spec.endpoints.len())
        .sum();
    let mut out = format!(
        "//! Apicity: {} providers, {total} endpoints, each a Rust method.\n//!\n//! Every provider is a module. Make its client and call an endpoint at the\n//! path the upstream URL spells:\n//!\n//! ```no_run\n//! use serde_json::json;\n//!\n//! let openai = apicity::openai::OpenAi::from_env()?;\n//! let answer = openai.post().v1().chat().completions(\n//!     None,\n//!     json!({{\"model\": \"gpt-5\", \"messages\": [{{\"role\": \"user\", \"content\": \"hi\"}}]}}),\n//! )?;\n//! # Ok::<(), apicity::Error>(())\n//! ```\n//!\n//! GENERATED by apicity-codegen from rust/spec/providers — do not edit.\n\n",
        providers.len()
    );
    out.push_str("pub mod client;\npub mod middleware;\n\n");
    for provider in providers {
        out.push_str(&format!("pub mod {};\n", module_name(&provider.spec)));
    }
    out.push_str("\npub use apicity_core::{paygate, Error, ErrorKind, Output, Payload, Result};\npub use apicity_transport::{Closed, Connection, Events, Quiet, Transcription, Transport};\npub use client::{Client, File, Flow};\n");
    out
}
