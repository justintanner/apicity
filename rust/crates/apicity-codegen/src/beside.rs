//! Emit what a package exports beside its client that does more than answer:
//! the middleware, the stream readers and the upload helpers, the parts of
//! the client that have a factory of their own, and the clients its other
//! factories make.

use indexmap::IndexMap;
use serde::Deserialize;

use crate::js::js_string;
use crate::model::{Node, Provider};
use crate::names::js_key;

/// The functions that modules of the runtime have.
const IN_THE_RUNTIME: [(&str, &[&str]); 2] = [
    (
        "../runtime/middleware.js",
        &[
            "createRateLimiter",
            "withFallback",
            "withRateLimit",
            "withRetry",
            "withStreamFallback",
            "withStreamRetry",
        ],
    ),
    (
        "../runtime/events.js",
        &["parseAnthropicStream", "sseDataToIterable", "sseToIterable"],
    ),
];
/// The module of a provider that has the others.
const OWN: &str = "./beside.js";

/// What the bindings of one provider have written by hand.
pub struct Written {
    provider: &'static str,
    /// `beside.js` and `beside.d.ts`.
    pub module: &'static str,
    pub types: &'static str,
    /// The end of its Rust module.
    pub rust: &'static str,
    /// What that needs of the core, beside what every module has.
    pub uses: &'static str,
}

const WRITTEN: [Written; 4] = [
    Written {
        provider: "alibaba",
        module: include_str!("../templates/beside/alibaba.js"),
        types: include_str!("../templates/beside/alibaba.d.ts"),
        rust: include_str!("../templates/beside/alibaba.rs"),
        uses: "use crate::Error;\n",
    },
    Written {
        provider: "fal",
        module: include_str!("../templates/beside/fal.js"),
        types: include_str!("../templates/beside/fal.d.ts"),
        rust: include_str!("../templates/beside/fal.rs"),
        uses: "use crate::Error;\nuse apicity_core::Body;\n",
    },
    Written {
        provider: "free-media-upload",
        module: include_str!("../templates/beside/free-media-upload.js"),
        types: include_str!("../templates/beside/free-media-upload.d.ts"),
        rust: include_str!("../templates/beside/free-media-upload.rs"),
        uses: "use crate::Error;\n",
    },
    Written {
        provider: "kie",
        module: include_str!("../templates/beside/kie.js"),
        types: include_str!("../templates/beside/kie.d.ts"),
        rust: include_str!("../templates/beside/kie.rs"),
        uses: "",
    },
];

/// A client that another factory of the package makes.
#[derive(Debug, Deserialize)]
pub struct Other {
    /// The options it cannot do without.
    pub needs: Vec<String>,
    /// True for a function whose request carries the signal that ends it.
    #[serde(default, rename = "ownSignal")]
    pub own_signal: bool,
}

/// Where a part of the client hangs, or where each of its members does.
#[derive(Debug, Deserialize)]
#[serde(untagged)]
pub enum Place {
    At(String),
    Members(IndexMap<String, Place>),
}

fn module_of(function: &str) -> &'static str {
    let has = |(_, names): &&(&str, &[&str])| names.contains(&function);
    IN_THE_RUNTIME
        .iter()
        .find(has)
        .map_or(OWN, |(module, _)| module)
}

/// The names the package exports from each module.
fn exported(provider: &Provider) -> IndexMap<&'static str, Vec<String>> {
    let mut modules: IndexMap<&str, Vec<String>> = IndexMap::new();
    for (name, function) in &provider.surface.beside {
        let renamed = || format!("{function} as {name}");
        let text = if name == function {
            name.clone()
        } else {
            renamed()
        };
        modules.entry(module_of(function)).or_default().push(text);
    }
    modules
}

/// The lines that export them, which a module and its declarations share.
pub fn exports_js(provider: &Provider) -> String {
    let line = |(module, names): (&str, Vec<String>)| {
        format!(
            "export {{\n  {},\n}} from {};\n",
            names.join(",\n  "),
            js_string(module)
        )
    };
    exported(provider).into_iter().map(line).collect()
}

/// The same with the types that go with them.
pub fn exports_dts(provider: &Provider) -> String {
    let types = exported(provider)
        .into_keys()
        .map(|module| format!("export type * from {};\n", js_string(module)));
    exports_js(provider) + &types.collect::<String>()
}

/// What is written by hand for a provider.
pub fn written(provider: &str) -> Option<&'static Written> {
    WRITTEN.iter().find(|written| written.provider == provider)
}

/// The expression for a part of `whole`.
fn part_js(place: &Place, depth: usize) -> String {
    let members = match place {
        Place::At(path) => return format!("whole.{path}"),
        Place::Members(members) => members,
    };
    let pad = "  ".repeat(depth + 1);
    let lines = members
        .iter()
        .map(|(name, place)| format!("{pad}{}: {},\n", js_key(name), part_js(place, depth + 1)));
    format!("{{\n{}{}}}", lines.collect::<String>(), "  ".repeat(depth))
}

/// The factories of the client's parts.
pub fn parts_js(provider: &Provider) -> String {
    let factory = &provider.spec.factory;
    let function = |(name, place): (&String, &Place)| {
        format!(
            "\n/** A part of the client, by itself. */\nexport function {name}(baseURL, apiKey, fetch, timeout) {{\n  const whole = {factory}({{ baseURL, apiKey, fetch, timeout }});\n  return {};\n}}\n",
            part_js(place, 1)
        )
    };
    provider.surface.parts.iter().map(function).collect()
}

/// The type of a part of the client `client`.
fn part_dts(place: &Place, client: &str, depth: usize) -> String {
    let members = match place {
        Place::At(path) => {
            let member = |name: &str| format!("[{}]", js_string(name));
            return format!(
                "{client}{}",
                path.split('.').map(member).collect::<String>()
            );
        }
        Place::Members(members) => members,
    };
    let pad = "  ".repeat(depth + 1);
    let lines = members.iter().map(|(name, place)| {
        format!(
            "{pad}{}: {};\n",
            js_key(name),
            part_dts(place, client, depth + 1)
        )
    });
    format!("{{\n{}{}}}", lines.collect::<String>(), "  ".repeat(depth))
}

/// The declarations of the factories of the parts of `client`.
pub fn parts_dts(provider: &Provider, client: &str) -> String {
    let function = |(name, place): (&String, &Place)| {
        format!(
            "\n/** A part of the client, by itself. */\nexport declare function {name}(\n  baseURL: string,\n  apiKey: string,\n  fetch?: typeof globalThis.fetch,\n  timeout?: number\n): {};\n",
            part_dts(place, client, 0)
        )
    };
    provider.surface.parts.iter().map(function).collect()
}

/// What another factory makes is called: a client, or a single function.
pub fn made_name(factory: &str, root: &Node) -> (String, &'static str) {
    let name = factory
        .strip_prefix("create")
        .unwrap_or(factory)
        .to_string();
    let ending = if root.endpoint.is_some() {
        "Function"
    } else {
        "Provider"
    };
    (name, ending)
}
