//! Emit the TypeScript declarations of one provider.

use std::collections::HashMap;

use apicity_check::SchemaId;
use apicity_core::local;
use apicity_core::session;
use apicity_core::spec::{EndpointSpec, ProviderSpec};
use indexmap::IndexMap;

use crate::answers::Way;
use crate::beside::{self, Other};
use crate::helpers;
use crate::model::{self, Declared, Node, Provider, SignalPlace, Signature};
use crate::names::{js_key, pascal_case, Names};
use crate::realtime::type_name;
use crate::surface;
use crate::tstype::{doc_text, is_optional_request, type_of};

/// The name of an endpoint's request type, from where it sits in the tree.
fn request_type_name(endpoint: &EndpointSpec) -> String {
    let path = endpoint
        .access_path
        .as_deref()
        .unwrap_or(&endpoint.dot_path);
    let name: String = path.split('.').map(pascal_case).collect();
    format!("{name}Request")
}

/// The TypeScript type of a declared argument.
fn declared_type(argument: &Declared) -> &'static str {
    match argument.kind.as_str() {
        "string" => "string",
        "number" => "number",
        "boolean" => "boolean",
        "string[]" => "string[]",
        "file" => "FileInput",
        _ => "unknown",
    }
}

/// The parameters after the URL placeholders: declared arguments, or one
/// request object. A parameter after an optional one is optional too.
fn tail_parameters(
    endpoint: &EndpointSpec,
    signature: &Signature,
    request: Option<&str>,
) -> Vec<String> {
    if !signature.declared.is_empty() {
        let mut optional = false;
        let mut declared: Vec<&Declared> = signature.declared.iter().collect();
        declared.sort_by_key(|argument| argument.index);
        return declared
            .iter()
            .map(|argument| {
                optional = optional || argument.optional;
                let mark = if optional { "?" } else { "" };
                format!("{}{mark}: {}", argument.param, declared_type(argument))
            })
            .collect();
    }
    if !signature.takes_body {
        return Vec::new();
    }
    let kind = request.unwrap_or("Record<string, unknown>");
    let mark = if is_optional_request(endpoint.schema.as_ref()) {
        "?"
    } else {
        ""
    };
    let approval = model::is_gated(endpoint).then(|| "approval?: PayGateApproval".to_string());
    [format!("request{mark}: {kind}")]
        .into_iter()
        .chain(approval)
        .collect()
}

/// The request of a function that takes its signal inside it.
const WITH_SIGNAL: &str = "{ [field: string]: unknown; signal?: AbortSignal }";

/// The parameter `request` for the calls that `when` tells from others: they
/// have this value in this field, and may leave a `false` out.
fn told_apart(request: &str, when: &IndexMap<String, bool>) -> String {
    let (name, kind) = request.split_once(": ").unwrap_or((request, "unknown"));
    let is_given = when.values().any(|value| *value);
    let (name, mark) = if is_given {
        (name.trim_end_matches('?'), "")
    } else {
        (name, "?")
    };
    let fields = when
        .iter()
        .map(|(field, value)| format!("{}{mark}: {value}", js_key(field)));
    let fields: Vec<String> = fields.collect();
    format!("{name}: {kind} & {{ {} }}", fields.join("; "))
}

/// The parameter a caller's signal goes in.
fn signal_parameter(place: SignalPlace) -> &'static str {
    match place {
        SignalPlace::Options => "options?: { signal?: AbortSignal }",
        SignalPlace::Last | SignalPlace::Request => "signal?: AbortSignal",
    }
}

/// How a function is called that opens a WebSocket session: with what its
/// path takes, and the options of its kind of session.
fn session_signature(endpoint: &EndpointSpec, name: &str, request: Option<&str>) -> String {
    let positional = model::signature(endpoint).positional;
    let lead = positional
        .iter()
        .map(|entry| format!("{}: string, ", entry.param));
    let lead: String = lead.collect();
    match (session::kind_of(name), name) {
        (Some(kind), _) => {
            let name = type_name(kind);
            format!("({lead}options: {name}SessionOptions): Promise<{name}Connection>")
        }
        (None, "xai-feed") => {
            "(options?: { token?: string; model?: string }): ConversationFeed".to_string()
        }
        (None, _) => {
            let kind = request.unwrap_or("Record<string, unknown>");
            format!("(options?: {kind}): TranscriptionFeed")
        }
    }
}

/// A signature, from its parameters and what it gives.
fn written(parameters: &[String], way: &Way) -> String {
    let generic = if way.generic.is_empty() {
        String::new()
    } else {
        format!("<{}>", way.generic.join(", "))
    };
    format!("{generic}({}): {}", parameters.join(", "), way.gives)
}

/// Every way `endpoint` can be called: one signature, two when a leading URL
/// placeholder may be left out, or one more for each value of a field that
/// changes what the call gives.
fn call_signatures(
    provider: &Provider,
    endpoint: &EndpointSpec,
    request: Option<&str>,
) -> Vec<String> {
    if let Some(name) = &endpoint.session {
        return vec![session_signature(endpoint, name, request)];
    }
    let answers = &provider.answers;
    let place = provider.signal_place(endpoint);
    // What only signs a URL has nothing to be stopped in.
    let signal = (!local::is_local(endpoint)).then(|| signal_parameter(place).to_string());
    let call = |lead: &[String], tail: &[String], way: &Way| {
        let parameters = lead.iter().chain(tail).chain(&signal).cloned();
        written(&parameters.collect::<Vec<String>>(), way)
    };
    let signature = model::signature(endpoint);
    let all: Vec<String> = signature
        .positional
        .iter()
        .map(|entry| format!("{}: string", entry.param))
        .collect();
    let Some(usual) = answers.usual(endpoint) else {
        // Overloads told apart by their request parameter type.
        let approval = model::is_gated(endpoint).then(|| "approval?: PayGateApproval".to_string());
        return answers
            .ways(endpoint)
            .iter()
            .filter_map(|way| {
                let takes = way.takes.as_deref()?;
                let tail: Vec<String> = [format!("request: {takes}")]
                    .into_iter()
                    .chain(approval.clone())
                    .collect();
                Some(call(&all, &tail, way))
            })
            .collect();
    };
    if place == SignalPlace::Request {
        return vec![written(&[format!("request: {WITH_SIGNAL}")], usual)];
    }
    let tail = tail_parameters(endpoint, &signature, request);
    let required: Vec<String> = signature
        .positional
        .iter()
        .filter(|entry| !entry.optional)
        .map(|entry| format!("{}: string", entry.param))
        .collect();
    if required.len() == all.len() || !signature.declared.is_empty() {
        let told = answers.ways(endpoint).iter().filter_map(|way| {
            let (request, others) = tail.split_first()?;
            let request = told_apart(request, way.when.as_ref()?);
            Some(call(&all, &[&[request], others].concat(), way))
        });
        return told.chain([call(&all, &tail, usual)]).collect();
    }
    // With the optional placeholder given, the request may be left out.
    let loose: Vec<String> = tail
        .iter()
        .map(|text| text.replacen(": ", "?: ", 1).replace("??", "?"))
        .collect();
    vec![
        call(&required, &tail, usual),
        call(&all, &loose, answers.by_id(endpoint).unwrap_or(usual)),
    ]
}

fn endpoint_doc(endpoint: &EndpointSpec, depth: usize) -> String {
    let pad = "  ".repeat(depth);
    if let Some(reason) = &endpoint.deprecated {
        let reason = doc_text(reason);
        return format!("{pad}/** @deprecated {reason} */\n");
    }
    let mut out = format!(
        "{pad}/**\n{pad} * `{} {}`\n",
        endpoint.method,
        doc_text(&endpoint.full_url)
    );
    if !endpoint.docs_url.is_empty() {
        out.push_str(&format!("{pad} * @see {}\n", doc_text(&endpoint.docs_url)));
    }
    out.push_str(&format!("{pad} */\n"));
    out
}

/// What the type of a node is made from.
struct Types<'a> {
    provider: &'a Provider,
    /// The names of the package's types, by the place of their schema.
    names: &'a HashMap<usize, String>,
    /// The whole tree, for the members of a node that hangs in two places.
    root: &'a Node,
    /// The request type of every callable, by its index.
    requests: &'a [Option<String>],
}

/// The type of one node of the provider object.
fn node_type(types: &Types, node: &Node, depth: usize) -> String {
    let members = members_of(types, node, depth);
    let called = node
        .endpoint
        .and_then(|index| Some((types.provider.spec.callable(index)?, &types.requests[index])));
    let Some((endpoint, request)) = called else {
        return members.unwrap_or_else(|| "{}".to_string());
    };
    let signatures = call_signatures(types.provider, endpoint, request.as_deref());
    let pad = "  ".repeat(depth + 1);
    let mut out = String::from("{\n");
    for signature in signatures {
        let signature = signature.replace('\n', &format!("\n{pad}"));
        out.push_str(&format!("{pad}{signature};\n"));
    }
    if let Some(request) = request {
        let key = model::key_of(endpoint);
        let place = types.provider.tables.endpoint(&key);
        let schema = named_type(types.names, place)
            .or_else(|| {
                types
                    .provider
                    .schema_types
                    .unnamed
                    .get(&key)
                    .map(|data| data.declaration())
            })
            .unwrap_or_else(|| format!("RequestSchema<{request}>"));
        out.push_str(&format!("{pad}/** The request schema: what a call takes, and `safeParse`. */\n{pad}readonly schema: {schema};\n"));
    }
    for (name, schema) in types
        .provider
        .tables
        .carried(&model::key_of(endpoint))
        .into_iter()
        .flatten()
    {
        let kind = named_type(types.names, Some(*schema))
            .unwrap_or_else(|| "RequestSchema<unknown>".to_string());
        out.push_str(&format!("{pad}readonly {name}: {kind};\n"));
    }
    if endpoint.example.is_some() {
        out.push_str(&format!(
            "{pad}/** A recorded example. */\n{pad}readonly example: Json;\n"
        ));
    }
    out.push_str(&format!("{}}}", "  ".repeat(depth)));
    match members {
        Some(members) => format!("{out} & {members}"),
        None => out,
    }
}

/// The properties a node carries, or `None` when it has none.
fn members_of(types: &Types, node: &Node, depth: usize) -> Option<String> {
    let node = node.members(types.root);
    if node.children.is_empty() {
        return None;
    }
    let pad = "  ".repeat(depth + 1);
    let mut out = String::from("{\n");
    for (name, child) in &node.children {
        if let Some(endpoint) = child
            .endpoint
            .and_then(|index| types.provider.spec.callable(index))
        {
            out.push_str(&endpoint_doc(endpoint, depth + 1));
        }
        out.push_str(&format!(
            "{pad}{}: {};\n",
            js_key(name),
            node_type(types, child, depth + 1)
        ));
    }
    out.push_str(&format!("{}}}", "  ".repeat(depth)));
    Some(out)
}

/// The type a schema has in `zod.d.ts`, if the package exports it.
fn named_type(names: &HashMap<usize, String>, schema: Option<SchemaId>) -> Option<String> {
    let name = names.get(&schema?.place())?;
    Some(format!("typeof zod.{name}"))
}

/// One exported request type per endpoint that has a schema.
fn request_types(
    provider: &Provider,
    exported: &HashMap<usize, String>,
) -> (String, Vec<Option<String>>) {
    let mut names = Names::default();
    let mut out = String::new();
    let mut by_endpoint = Vec::new();
    for endpoint in provider.spec.callables() {
        let Some(schema) = &endpoint.schema else {
            by_endpoint.push(None);
            continue;
        };
        let name = names.unique(&request_type_name(endpoint));
        let place = provider.tables.endpoint(&model::key_of(endpoint));
        // A separate request interface may accept more than the validator's
        // input. A ZodType<Output> declaration can leave that input unknown.
        let text = place
            .and_then(|id| exported.get(&id.place()))
            .and_then(|name| {
                let data = &provider.schema_types.schemas[name];
                if let Some(request) = &data.request {
                    return Some(format!("zod.{request}"));
                }
                (data.input != "unknown")
                    .then(|| format!("zod.SchemaTypes<typeof zod.{name}>[\"input\"]"))
            })
            .unwrap_or_else(|| type_of(schema, 0));
        out.push_str(&format!(
            "/** The request of `{} {}`. */\nexport type {name} = {text};\n\n",
            endpoint.method,
            doc_text(&endpoint.dot_path),
        ));
        by_endpoint.push(Some(name));
    }
    (out, by_endpoint)
}

/// True when a client can be made without a key: it needs none, or its
/// package looks for one in the environment.
fn is_key_optional(provider: &ProviderSpec) -> bool {
    provider.credential_optional || provider.reads_env || provider.env_var.is_empty()
}

fn options_interface(provider: &ProviderSpec, name: &str) -> String {
    let mut out = format!(
        "/** Options of `{}`. */\nexport interface {name}Options extends ClientOptions {{\n",
        provider.factory
    );
    if !provider.option_key.is_empty() {
        let mark = if is_key_optional(provider) { "?" } else { "" };
        let source = if provider.env_var.is_empty() {
            "The credential.".to_string()
        } else {
            format!("The credential (`{}`).", provider.env_var)
        };
        out.push_str(&format!(
            "  /** {source} */\n  {}{mark}: string;\n",
            js_key(&provider.option_key)
        ));
    }
    if model::has_gate(provider) {
        out.push_str("  /** Arms the pay gate in front of the paid endpoints. */\n  paygate?: PayGateConfig;\n");
    }
    out.push_str("}\n\n");
    out
}

/// The types of the sessions the client can open, from `realtime.d.ts`.
fn session_imports(provider: &ProviderSpec) -> String {
    let kinds = provider
        .callables()
        .filter_map(|endpoint| session::kind_of(endpoint.session.as_deref()?));
    let names: Vec<String> = kinds
        .map(type_name)
        .flat_map(|name| [format!("{name}Connection"), format!("{name}SessionOptions")])
        .collect();
    if names.is_empty() {
        return String::new();
    }
    format!(
        "import type {{\n  {},\n}} from \"./realtime.js\";\n",
        names.join(",\n  ")
    )
}

/// The declarations of what another factory of the package makes; `client`
/// is what the package's client is called.
fn other_dts(types: &Types, factory: &str, other: &Other, client: &str) -> String {
    let (name, ending) = beside::made_name(factory, types.root);
    let made = node_type(types, types.root, 0);
    let mut out =
        format!("\n/** What `{factory}` returns. */\nexport type {name}{ending} = {made};\n");
    let needs: String = other
        .needs
        .iter()
        .map(|option| format!("  {}: string;\n", js_key(option)))
        .collect();
    let options = if needs.is_empty() { client } else { &name };
    if !needs.is_empty() {
        out.push_str(&format!(
            "\n/** Options of `{factory}`. */\nexport interface {name}Options extends ClientOptions {{\n{needs}}}\n"
        ));
    }
    let mark = if needs.is_empty() { "?" } else { "" };
    out.push_str(&format!(
        "\nexport declare function {factory}(options{mark}: {options}Options): {name}{ending};\n"
    ));
    out
}

/// `index.d.ts`: request types, the provider object's type, the factory.
pub fn index_dts(provider: &Provider) -> String {
    let spec = &provider.spec;
    let trees = provider.trees();
    let tree = trees.client;
    let name = crate::rust::provider_type(spec);
    let mut out = format!(
        "// GENERATED by apicity-codegen from rust/spec/providers/{} — do not edit.\n",
        provider.source
    );
    let shared = [
        "ApicityError",
        "ClientOptions",
        "Download",
        "FileInput",
        "Json",
        "JsonSchema",
        "PayGateApproval",
        "PayGateConfig",
        "RequestSchema",
    ];
    let feeds = ["ConversationFeed", "TranscriptionFeed"];
    let has_feed = spec.callables().any(|endpoint| {
        endpoint
            .session
            .as_deref()
            .is_some_and(|name| session::kind_of(name).is_none())
    });
    let shared: Vec<&str> = shared
        .into_iter()
        .chain(feeds.into_iter().filter(|_| has_feed))
        .collect();
    out.push_str(&format!(
        "import type {{\n  {},\n}} from \"../runtime/core.js\";\n",
        shared.join(",\n  ")
    ));
    out.push_str(&session_imports(spec));
    if !provider.tables.named().is_empty() {
        out.push_str("import type * as zod from \"./zod.js\";\n");
    }
    out.push_str(&provider.answers.exports_dts());
    out.push('\n');
    out.push_str(&format!(
        "export type {{\n  {},\n}};\n\n",
        shared.join(",\n  ")
    ));
    if model::has_gate(spec) {
        out.push_str("export { PayGateError } from \"../runtime/core.js\";\n");
    }
    out.push_str(&crate::surface::index_exports(provider));
    let names = surface::schema_names(provider);
    if !names.is_empty() {
        out.push_str("export type * from \"./zod.js\";\n");
    }
    out.push_str(&beside::exports_dts(provider));
    out.push_str(&surface::error_class_dts(provider));
    out.push_str(&helpers::helpers_dts(provider, "index"));
    out.push('\n');
    out.push_str(&options_interface(spec, &name));
    let (types, requests) = request_types(provider, &names);
    out.push_str(&types);
    let parts = Types {
        provider,
        names: &names,
        root: &tree,
        requests: &requests,
    };
    let functions = members_of(&parts, &tree, 0).unwrap_or_else(|| "{}".to_string());
    let carried = provider
        .surface
        .members
        .keys()
        .map(|name| format!(" & {{\n  readonly {}: Json;\n}}", js_key(name)));
    let members: String = [functions].into_iter().chain(carried).collect();
    out.push_str(&format!(
        "/** The object `{}` returns: every endpoint at its path. */\nexport type {name}Provider = {members};\n\n",
        spec.factory
    ));
    let mark = if is_key_optional(spec) { "?" } else { "" };
    out.push_str(&format!(
        "export declare function {}(options{mark}: {name}Options): {name}Provider;\n",
        spec.factory
    ));
    for (factory, root) in &trees.others {
        let types = Types { root, ..parts };
        let other = &provider.surface.others[factory];
        out.push_str(&other_dts(&types, factory, other, &name));
    }
    out.push_str(&beside::parts_dts(provider, &format!("{name}Provider")));
    out.push_str(&format!("\nexport default {};\n", spec.factory));
    out
}
