//! Emit the TypeScript declarations of one provider.

use std::collections::HashMap;

use apicity_check::SchemaId;
use apicity_core::local;
use apicity_core::session;
use apicity_core::spec::{EndpointSpec, HandsOver, ProviderSpec};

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

/// What the functions return that send nothing: they sign a URL.
const PRESIGNED: &str = "{ url: string; headers: Record<string, string>; expiresAt: string }";

/// What a call resolves to.
fn result_type(endpoint: &EndpointSpec, is_lazy: bool) -> String {
    if local::is_local(endpoint) {
        return PRESIGNED.to_string();
    }
    if endpoint.only_refuses() {
        return "Promise<never>".to_string();
    }
    match endpoint.hands_over {
        Some(HandsOver::Response) => return "Promise<Response>".to_string(),
        Some(HandsOver::Within | HandsOver::Stream) => return "Promise<Download>".to_string(),
        None => {}
    }
    let Some(response) = &endpoint.response else {
        return "Promise<unknown>".to_string();
    };
    if model::always_streams(endpoint) {
        return if is_lazy {
            "AsyncIterable<Json>"
        } else {
            "Promise<AsyncIterable<Json>>"
        }
        .to_string();
    }
    let whole = match response.ok.as_str() {
        "text" => "string",
        "void" => "void",
        "bytes" => match response.bytes_as.as_deref() {
            Some("Response") => "Response",
            Some("Uint8Array") | Some("Buffer") => "Uint8Array",
            _ => "ArrayBuffer",
        },
        _ => "Json",
    };
    if response.stream.is_some() {
        return format!("Promise<{whole} | AsyncIterable<Json>>");
    }
    if !response.cases.is_empty() {
        return "Promise<Json | string>".to_string();
    }
    if response.invalid.as_deref() == Some("text") {
        return format!("Promise<{whole} | string>");
    }
    format!("Promise<{whole}>")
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

fn call_signature(lead: &[String], tail: &[String], signal: &str, result: &str) -> String {
    let mut parameters: Vec<String> = lead.to_vec();
    parameters.extend_from_slice(tail);
    if result != PRESIGNED {
        parameters.push(signal.to_string());
    }
    format!("({}): {result}", parameters.join(", "))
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

/// Every way `endpoint` can be called: one signature, or two when a leading
/// URL placeholder may be left out.
fn call_signatures(
    provider: &Provider,
    endpoint: &EndpointSpec,
    request: Option<&str>,
) -> Vec<String> {
    if let Some(name) = &endpoint.session {
        return vec![session_signature(endpoint, name, request)];
    }
    let signature = model::signature(endpoint);
    let result = result_type(endpoint, provider.is_lazy(endpoint));
    let signal = signal_parameter(provider.signal_place(endpoint));
    let tail = tail_parameters(endpoint, &signature, request);
    let all: Vec<String> = signature
        .positional
        .iter()
        .map(|entry| format!("{}: string", entry.param))
        .collect();
    let required: Vec<String> = signature
        .positional
        .iter()
        .filter(|entry| !entry.optional)
        .map(|entry| format!("{}: string", entry.param))
        .collect();
    if required.len() == all.len() || !signature.declared.is_empty() {
        return vec![call_signature(&all, &tail, signal, &result)];
    }
    // With the optional placeholder given, the request may be left out.
    let loose: Vec<String> = tail
        .iter()
        .map(|text| text.replacen(": ", "?: ", 1).replace("??", "?"))
        .collect();
    vec![
        call_signature(&required, &tail, signal, &result),
        call_signature(&all, &loose, signal, &result),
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
    let signatures = if types.provider.signal_place(endpoint) == SignalPlace::Request {
        vec![format!(
            "(request: {WITH_SIGNAL}): {}",
            result_type(endpoint, false)
        )]
    } else {
        call_signatures(types.provider, endpoint, request.as_deref())
    };
    let pad = "  ".repeat(depth + 1);
    let mut out = String::from("{\n");
    for signature in signatures {
        out.push_str(&format!("{pad}{signature};\n"));
    }
    if let Some(request) = request {
        out.push_str(&format!("{pad}/** The request schema: what a call takes, and `safeParse`. */\n{pad}readonly schema: RequestSchema<{request}>;\n"));
    }
    for (name, schema) in types
        .provider
        .tables
        .carried(&model::key_of(endpoint))
        .into_iter()
        .flatten()
    {
        let kind = named_type(types.names, Some(*schema)).unwrap_or_else(|| "unknown".to_string());
        out.push_str(&format!("{pad}readonly {name}: RequestSchema<{kind}>;\n"));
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
    Some(format!("zod.{name}"))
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
        let text = named_type(exported, place).unwrap_or_else(|| type_of(schema, 0));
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
    out.push('\n');
    out.push_str(&format!(
        "export type {{\n  {},\n}};\n\n",
        shared.join(",\n  ")
    ));
    if model::has_gate(spec) {
        out.push_str("export { PayGateError } from \"../runtime/core.js\";\n");
    }
    let exports = &provider.surface.exports.index;
    if !exports.is_empty() {
        out.push_str(&format!(
            "export {{\n  {},\n}} from \"./zod.js\";\n",
            exports.join(",\n  ")
        ));
    }
    let names = surface::type_names(provider);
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
