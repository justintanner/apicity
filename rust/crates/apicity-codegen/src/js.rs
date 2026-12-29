//! Emit the JavaScript of one provider: its factory, its spec and its
//! request schemas.

use std::collections::{HashMap, HashSet};

use apicity_core::local;
use apicity_core::session::{self, Kind};
use apicity_core::spec::{EndpointSpec, HandsOver, HidesKey, ProviderSpec, ResponseSpec};
use serde_json::Value;

use crate::beside;
use crate::helpers;
use crate::model::{self, Node, Provider, Signature};
use crate::names::js_key;
use crate::surface;

/// Errors the runtime itself has a class for.
const SHARED_ERRORS: [&str; 5] = [
    "Error",
    "TypeError",
    "SyntaxError",
    "RangeError",
    "ZodError",
];

/// The names of the error classes a provider has of its own, in spec order:
/// what its answers raise, then what it refuses with.
pub fn error_names(provider: &ProviderSpec) -> Vec<String> {
    let answers = provider.error_profiles.iter().map(|profile| &profile.name);
    let refusals = provider.refusals.iter().map(|refusal| &refusal.name);
    let mut names: Vec<String> = Vec::new();
    for name in answers.chain(refusals) {
        let is_shared = name.is_empty() || SHARED_ERRORS.contains(&name.as_str());
        if !is_shared && !names.contains(name) {
            names.push(name.clone());
        }
    }
    names
}

/// True when a driver carries the call: it may sign, and so need the clock
/// and random bytes.
fn drives(endpoint: &EndpointSpec) -> bool {
    !matches!(endpoint.transport.as_str(), "http" | "local" | "websocket")
}

/// True when a part of the path is made up when the caller leaves it out.
fn generates(endpoint: &EndpointSpec) -> bool {
    let slots = endpoint.http.iter().flat_map(|http| http.path.values());
    slots.into_iter().any(|slot| slot.generate.is_some())
}

/// True when a 2xx answer that is JSON is the result as it stands: the
/// runtime then reads it with `JSON.parse`, as the package does, and asks
/// the core about everything else.
fn is_plain(provider: &ProviderSpec, endpoint: &EndpointSpec) -> bool {
    let hides = provider.hides_key == Some(HidesKey::Every);
    let Some(response) = endpoint
        .response
        .as_ref()
        .filter(|_| !hides && !drives(endpoint))
    else {
        return false;
    };
    let ResponseSpec {
        ok,
        unwrap,
        object,
        reader,
        stream,
        cases,
        fails,
        twins,
        ..
    } = response;
    ok == "json"
        && unwrap.is_none()
        && object.is_none()
        && reader.is_none()
        && stream.is_none()
        && cases.is_empty()
        && fails.is_none()
        && twins.is_empty()
}

pub fn js_string(text: &str) -> String {
    Value::String(text.to_string()).to_string()
}

/// The fields of what the runtime has to know of a kind of session.
pub fn session_facts(kind: &Kind) -> Vec<String> {
    let audio = if kind.sends_audio_as_bytes() {
        "bytes"
    } else {
        "event"
    };
    let optional = [
        (kind.takes_audio(), format!("audio: {}", js_string(audio))),
        (kind.commits(), "commits: true".to_string()),
        (kind.packs(), "packs: true".to_string()),
        (kind.tells_close(), "tellsClose: true".to_string()),
    ];
    let named = [
        format!("session: {}", js_string(kind.name)),
        format!("listener: {}", js_string(kind.listener())),
    ];
    let present = optional
        .into_iter()
        .filter_map(|(has, field)| has.then_some(field));
    named.into_iter().chain(present).collect()
}

/// What the function of a WebSocket endpoint opens, as a field.
fn socket_field(endpoint: &EndpointSpec) -> Option<String> {
    let name = endpoint.session.as_deref()?;
    Some(match session::kind_of(name) {
        Some(kind) => format!("session: {{ {} }}", session_facts(kind).join(", ")),
        None => format!("feed: {}", js_string(name)),
    })
}

/// The positional names of a call, an optional one marked with `?`.
fn positional_list(signature: &Signature) -> String {
    let names: Vec<String> = signature
        .positional
        .iter()
        .map(|entry| {
            let mark = if entry.optional { "?" } else { "" };
            js_string(&format!("{}{mark}", entry.param))
        })
        .collect();
    format!("[{}]", names.join(", "))
}

/// The rarely needed facts of an endpoint, as an object literal.
fn extra_of(provider: &Provider, endpoint: &EndpointSpec, signature: &Signature) -> Option<String> {
    let mut fields: Vec<String> = Vec::new();
    if is_plain(&provider.spec, endpoint) {
        fields.push("plain: true".to_string());
    }
    if local::is_local(endpoint) {
        fields.push("local: true".to_string());
    }
    if !signature.takes_body {
        fields.push("bare: true".to_string());
    }
    if model::is_gated(endpoint) {
        fields.push("gated: true".to_string());
    }
    if endpoint.unread {
        fields.push("unread: true".to_string());
    }
    if drives(endpoint) || generates(endpoint) {
        fields.push("random: true".to_string());
    }
    if endpoint.transport == "s3" {
        fields.push("hashes: true".to_string());
    }
    if !signature.declared.is_empty() {
        let pairs: Vec<String> = signature
            .declared
            .iter()
            .map(|argument| format!("[{}, {}]", js_string(&argument.param), argument.index))
            .collect();
        fields.push(format!("declared: [{}]", pairs.join(", ")));
    }
    let bytes = endpoint
        .response
        .as_ref()
        .filter(|response| response.ok == "bytes")
        .and_then(|response| response.bytes_as.as_deref());
    if let Some(kind) = bytes.filter(|kind| *kind != "ArrayBuffer") {
        fields.push(format!("bytes: {}", js_string(kind)));
    }
    if let Some(what) = endpoint.hands_over.filter(|_| bytes != Some("Response")) {
        let what = match what {
            HandsOver::Within if drives(endpoint) => "within",
            HandsOver::Within => "file",
            HandsOver::Stream => "stream",
            HandsOver::Response => "response",
        };
        fields.push(format!("handsOver: {}", js_string(what)));
    }
    if model::may_stream(endpoint) {
        fields.push("stream: true".to_string());
    }
    if provider.is_lazy(endpoint) {
        fields.push("lazy: true".to_string());
    }
    if provider.sends_form(endpoint) {
        fields.push("form: true".to_string());
    }
    if provider.has_own_signal(endpoint) {
        fields.push("ownSignal: true".to_string());
    }
    if provider.spec.provider == "zaicoding" {
        fields.push("signalOption: true".to_string());
    }
    let key = provider.surface.callbacks.key.as_ref();
    if key.is_some_and(|(_, option)| model::reads_option(endpoint, option)) {
        fields.push("keyed: true".to_string());
    }
    fields.extend(socket_field(endpoint));
    if fields.is_empty() {
        return None;
    }
    Some(format!("{{ {} }}", fields.join(", ")))
}

/// `e(12, ["id"], {...})`: the call that makes one endpoint function.
fn endpoint_call(provider: &Provider, index: usize, endpoint: &EndpointSpec) -> String {
    let signature = model::signature(endpoint);
    let extra = extra_of(provider, endpoint, &signature);
    match (signature.positional.is_empty(), extra) {
        (true, None) => format!("e({index})"),
        (false, None) => format!("e({index}, {})", positional_list(&signature)),
        (_, Some(extra)) => format!("e({index}, {}, {extra})", positional_list(&signature)),
    }
}

/// Count owning placements (`same.is_none()`) and whether any carries children.
fn scan_endpoints(
    node: &Node,
    owners: &mut HashMap<usize, usize>,
    has_children: &mut HashSet<usize>,
) {
    if let Some(index) = node.endpoint {
        if node.same.is_none() {
            *owners.entry(index).or_insert(0) += 1;
        }
        if !node.children.is_empty() {
            has_children.insert(index);
        }
    }
    for child in node.children.values() {
        scan_endpoints(child, owners, has_children);
    }
}

/// Assign each endpoint placement a variable name. An endpoint that hangs at
/// more than one owning path and carries children at any of them needs its own
/// function per owning path, so `Object.assign` on one does not overwrite the
/// other.
fn collect_bindings(
    node: &Node,
    path: &str,
    split: &HashSet<usize>,
    seen_shared: &mut HashSet<usize>,
    seen_split: &mut HashMap<usize, usize>,
    bindings: &mut Vec<(String, usize)>,
    by_path: &mut HashMap<String, String>,
) {
    if let Some(index) = node.endpoint {
        if split.contains(&index) {
            if node.same.is_none() {
                let count = seen_split.entry(index).or_insert(0);
                *count += 1;
                let name = if *count == 1 {
                    format!("f{index}")
                } else {
                    format!("f{index}_{count}")
                };
                bindings.push((name.clone(), index));
                by_path.insert(path.to_string(), name);
            }
        } else if seen_shared.insert(index) {
            bindings.push((format!("f{index}"), index));
        }
    }
    for (name, child) in &node.children {
        collect_bindings(
            child,
            &under(path, name),
            split,
            seen_shared,
            seen_split,
            bindings,
            by_path,
        );
    }
}

/// The path of a child of the node at `path`.
fn under(path: &str, name: &str) -> String {
    if path.is_empty() {
        name.to_string()
    } else {
        format!("{path}.{name}")
    }
}

/// The namespaces that hang in two places, by the path of the first one: each
/// is made once, and both places hold the same object.
fn twice(node: &Node, out: &mut Vec<String>) {
    for child in node.children.values() {
        let path = child
            .same
            .as_ref()
            .filter(|path| child.endpoint.is_none() && !out.contains(path));
        out.extend(path.cloned());
        twice(child, out);
    }
}

/// Put `path`, one of the `shared`, behind every other one that its members
/// name.
fn order(root: &Node, shared: &[String], path: &str, out: &mut Vec<String>) {
    if out.iter().any(|done| done == path) {
        return;
    }
    if let Some(node) = root.at(path) {
        order_members(root, shared, node, path, out);
    }
    out.push(path.to_string());
}

fn order_members(root: &Node, shared: &[String], node: &Node, path: &str, out: &mut Vec<String>) {
    for (name, child) in &node.children {
        let own = under(path, name);
        let first = child.same.as_deref().unwrap_or(&own);
        if shared.iter().any(|shared| shared == first) {
            order(root, shared, first, out);
        } else {
            order_members(root, shared, child, &own, out);
        }
    }
}

/// The object tree as JavaScript.
struct Tree {
    root: Node,
    shared: Vec<String>,
    bindings: Vec<(String, usize)>,
    by_path: HashMap<String, String>,
}

impl Tree {
    fn of(root: Node) -> Self {
        let (mut unordered, mut shared) = (Vec::new(), Vec::new());
        twice(&root, &mut unordered);
        for path in &unordered {
            order(&root, &unordered, path, &mut shared);
        }
        let (mut owners, mut has_children) = (HashMap::new(), HashSet::new());
        scan_endpoints(&root, &mut owners, &mut has_children);
        let split: HashSet<usize> = owners
            .into_iter()
            .filter(|(index, count)| *count > 1 && has_children.contains(index))
            .map(|(index, _)| index)
            .collect();
        let (mut seen_shared, mut seen_split) = (HashSet::new(), HashMap::new());
        let (mut bindings, mut by_path) = (Vec::new(), HashMap::new());
        collect_bindings(
            &root,
            "",
            &split,
            &mut seen_shared,
            &mut seen_split,
            &mut bindings,
            &mut by_path,
        );
        Self {
            root,
            shared,
            bindings,
            by_path,
        }
    }

    /// The variable holding the callable at `path`.
    fn binding(&self, node: &Node, path: &str) -> Option<String> {
        let index = node.endpoint?;
        let target = node.same.as_deref().unwrap_or(path);
        Some(
            self.by_path
                .get(target)
                .cloned()
                .unwrap_or_else(|| format!("f{index}")),
        )
    }

    /// The expression for the node at `path`: a function or a shared namespace
    /// by name, or a namespace literal.
    fn expression(&self, node: &Node, path: &str, depth: usize) -> String {
        if let Some(name) = self.binding(node, path) {
            return name;
        }
        let first = node.same.as_deref().unwrap_or(path);
        match self.shared.iter().position(|shared| shared == first) {
            Some(number) => format!("n{number}"),
            None => self.namespace(node, path, depth),
        }
    }

    fn namespace(&self, node: &Node, path: &str, depth: usize) -> String {
        if node.children.is_empty() {
            return "{}".to_string();
        }
        let pad = "  ".repeat(depth + 1);
        let mut out = String::from("{\n");
        for (name, child) in &node.children {
            let member = self.expression(child, &under(path, name), depth + 1);
            out.push_str(&format!("{pad}{}: {member},\n", js_key(name)));
        }
        out.push_str(&format!("{}}}", "  ".repeat(depth)));
        out
    }

    /// `const n0 = {...}` for every shared namespace.
    fn definitions(&self) -> String {
        let define = |(number, path): (usize, &String)| {
            let node = self.root.at(path)?;
            Some(format!(
                "  const n{number} = {};\n",
                self.namespace(node, path, 1)
            ))
        };
        self.shared.iter().enumerate().filter_map(define).collect()
    }

    /// `Object.assign(f3, {...})` for every function that carries children.
    fn assignments(&self, node: &Node, path: &str) -> String {
        let mut out = String::new();
        if let (Some(name), false) = (self.binding(node, path), node.children.is_empty()) {
            out.push_str(&format!(
                "  Object.assign({name}, {});\n",
                self.namespace(node, path, 1)
            ));
        }
        for (name, child) in &node.children {
            out.push_str(&self.assignments(child, &under(path, name)));
        }
        out
    }
}

fn header(provider: &Provider) -> String {
    format!(
        "// GENERATED by apicity-codegen from rust/spec/providers/{} — do not edit.\n",
        provider.source
    )
}

/// A function that makes a client with the functions of `root`, or the one
/// function that `root` is.
fn factory_js(provider: &Provider, name: &str, about: &str, root: Node) -> String {
    let mut out = format!("\n/** {about} */\nexport function {name}(options = {{}}) {{\n");
    out.push_str("  const e = createClient(PROVIDER, options);\n");
    let tree = Tree::of(root);
    for (var, index) in &tree.bindings {
        let Some(endpoint) = provider.spec.callable(*index) else {
            continue;
        };
        out.push_str(&format!(
            "  const {var} = {};\n",
            endpoint_call(provider, *index, endpoint)
        ));
    }
    out.push_str(&tree.definitions());
    out.push_str(&tree.assignments(&tree.root, ""));
    let made = tree.expression(&tree.root, "", 1);
    let has_members = name == provider.spec.factory && !provider.surface.members.is_empty();
    let made = if has_members {
        format!("withMembers({made}, MEMBERS)")
    } else {
        made
    };
    out.push_str(&format!("  return {made};\n}}\n"));
    out
}

/// `index.js`: the factory and the error classes.
pub fn index_js(provider: &Provider) -> String {
    let spec = &provider.spec;
    let trees = provider.trees();
    let has_members = !provider.surface.members.is_empty();
    let mut out = header(provider);
    let runtime = if has_members {
        "createClient, withMembers"
    } else {
        "createClient"
    };
    out.push_str(&format!(
        "import {{ {runtime} }} from \"../runtime/core.js\";\n"
    ));
    if model::has_gate(spec) {
        out.push_str("export { PayGateError } from \"../runtime/core.js\";\n");
    }
    if has_members {
        out.push_str("import MEMBERS from \"./members.js\";\n");
    }
    out.push_str(helpers::import_js(provider, "index"));
    out.push_str("import { ERRORS, PROVIDER } from \"./provider.js\";\n");
    let exports = &provider.surface.exports.index;
    if !exports.is_empty() {
        out.push_str(&format!(
            "export {{\n  {},\n}} from \"./zod.js\";\n",
            exports.join(",\n  ")
        ));
    }
    out.push_str(&beside::exports_js(provider));
    out.push('\n');
    for name in surface::error_class_names(provider) {
        out.push_str(&format!("export const {name} = ERRORS.{name};\n"));
    }
    out.push_str(&helpers::helpers_js(provider, "index"));
    let about = format!("The `{}` provider, on the Rust runtime.", spec.provider);
    out.push_str(&factory_js(provider, &spec.factory, &about, trees.client));
    for (name, root) in trees.others {
        let about = "Another client of the package, with options of its own.";
        out.push_str(&factory_js(provider, &name, about, root));
    }
    out.push_str(&beside::parts_js(provider));
    out.push_str(&format!("\nexport default {};\n", spec.factory));
    out
}

/// What of an endpoint the core never reads.
const DOCUMENTATION: [&str; 5] = ["schema", "example", "docsUrl", "gateReason", "billing"];

/// The provider's spec as the core reads it: no schema, no example.
fn runtime_spec(provider: &Provider) -> Result<String, String> {
    let mut value = serde_json::to_value(&provider.spec).map_err(|error| error.to_string())?;
    let spec = value.as_object_mut().ok_or("the spec is no object")?;
    spec.remove("tree");
    for list in ["endpoints", "functions"] {
        let endpoints = spec.get_mut(list).and_then(Value::as_array_mut);
        for endpoint in endpoints.into_iter().flatten() {
            let fields = endpoint.as_object_mut().ok_or("an endpoint is no object")?;
            fields.retain(|key, _| !DOCUMENTATION.contains(&key.as_str()));
        }
    }
    Ok(value.to_string())
}

/// A module whose default export is `text`, as one string.
pub fn text_module(provider: &Provider, text: &str) -> String {
    format!("{}export default {};\n", header(provider), js_string(text))
}

/// `spec.js`: the provider's spec, as JSON text for the core.
pub fn spec_js(provider: &Provider) -> Result<String, String> {
    Ok(text_module(provider, &runtime_spec(provider)?))
}
