//! Generate the JavaScript, TypeScript and Rust bindings from the endpoint
//! spec.
//!
//! ```text
//! apicity-codegen [js|rust|all] [--check] [--spec DIR] [--out DIR] [--wasm DIR]
//! ```
//!
//! `--check` writes nothing and exits 1 when what is on disk differs from
//! what would be generated. `--wasm` is where cargo put the WebAssembly
//! modules.

mod answers;
mod beside;
mod cost;
mod dts;
mod har;
mod helpers;
mod js;
mod model;
mod names;
mod output;
mod realtime;
mod rust;
mod rust_sessions;
mod surface;
mod tstype;

use std::path::{Path, PathBuf};
use std::process::ExitCode;

use base64::{engine::general_purpose::STANDARD, Engine};
use model::Provider;
use output::FileSet;

/// The modules every JavaScript provider runs on.
const RUNTIME_JS: [(&str, &str); 18] = [
    ("answer.js", include_str!("../templates/runtime/answer.js")),
    (
        "arguments.js",
        include_str!("../templates/runtime/arguments.js"),
    ),
    (
        "callbacks.js",
        include_str!("../templates/runtime/callbacks.js"),
    ),
    ("core.js", include_str!("../templates/runtime/core.js")),
    ("errors.js", include_str!("../templates/runtime/errors.js")),
    ("events.js", include_str!("../templates/runtime/events.js")),
    (
        "exchange.js",
        include_str!("../templates/runtime/exchange.js"),
    ),
    ("feed.js", include_str!("../templates/runtime/feed.js")),
    (
        "helpers.js",
        include_str!("../templates/runtime/helpers.js"),
    ),
    (
        "middleware.js",
        include_str!("../templates/runtime/middleware.js"),
    ),
    ("module.js", include_str!("../templates/runtime/module.js")),
    (
        "paygate.js",
        include_str!("../templates/runtime/paygate.js"),
    ),
    ("schema.js", include_str!("../templates/runtime/schema.js")),
    (
        "session.js",
        include_str!("../templates/runtime/session.js"),
    ),
    ("values.js", include_str!("../templates/runtime/values.js")),
    ("node.js", include_str!("../templates/runtime/node.js")),
    ("web.js", include_str!("../templates/runtime/web.js")),
    ("wasm.js", include_str!("../templates/runtime/wasm.js")),
];
/// The declarations of those that a provider exports something from.
const RUNTIME_DTS: [(&str, &str); 3] = [
    ("core.d.ts", include_str!("../templates/runtime/core.d.ts")),
    (
        "events.d.ts",
        include_str!("../templates/runtime/events.d.ts"),
    ),
    (
        "middleware.d.ts",
        include_str!("../templates/runtime/middleware.d.ts"),
    ),
];
const CLIENT_RS: &str = include_str!("../templates/client.rs");
const BINDINGS_CARGO: &str = include_str!("../templates/bindings.Cargo.toml");
const BINDINGS_RUSTFMT: &str = include_str!("../templates/bindings.rustfmt.toml");
const JS_TESTS: [(&str, &str); 16] = [
    (
        "answers.test.mjs",
        include_str!("../templates/test/answers.test.mjs"),
    ),
    ("beside.mjs", include_str!("../templates/test/beside.mjs")),
    ("calls.mjs", include_str!("../templates/test/calls.mjs")),
    ("compare.mjs", include_str!("../templates/test/compare.mjs")),
    (
        "cost.test.mjs",
        include_str!("../templates/test/cost.test.mjs"),
    ),
    ("gates.mjs", include_str!("../templates/test/gates.mjs")),
    (
        "har-calls.mjs",
        include_str!("../templates/test/har-calls.mjs"),
    ),
    (
        "har.test.mjs",
        include_str!("../templates/test/har.test.mjs"),
    ),
    ("helpers.mjs", include_str!("../templates/test/helpers.mjs")),
    (
        "members.test.mjs",
        include_str!("../templates/test/members.test.mjs"),
    ),
    ("quotes.mjs", include_str!("../templates/test/quotes.mjs")),
    ("replay.mjs", include_str!("../templates/test/replay.mjs")),
    (
        "sessions.test.mjs",
        include_str!("../templates/test/sessions.test.mjs"),
    ),
    (
        "silences.mjs",
        include_str!("../templates/test/silences.mjs"),
    ),
    (
        "types.test.ts",
        include_str!("../templates/test/types.test.ts"),
    ),
    (
        "vectors.test.mjs",
        include_str!("../templates/test/vectors.test.mjs"),
    ),
];
const JS_TSCONFIG: &str = include_str!("../templates/tsconfig.json");
/// What the sessions run over; nothing else needs a package.
const WS_VERSION: &str = "^8.23.0";
const MIDDLEWARE_RS: &str = include_str!("../templates/middleware.rs");
/// The tests of the Rust bindings, and the server they share.
const RUST_TESTS: [(&str, &str); 7] = [
    (
        "beside.rs",
        include_str!("../templates/rust-test/beside.rs"),
    ),
    (
        "callbacks.rs",
        include_str!("../templates/rust-test/callbacks.rs"),
    ),
    (
        "helpers.rs",
        include_str!("../templates/rust-test/helpers.rs"),
    ),
    ("local.rs", include_str!("../templates/rust-test/local.rs")),
    (
        "middleware.rs",
        include_str!("../templates/rust-test/middleware.rs"),
    ),
    (
        "server/mod.rs",
        include_str!("../templates/rust-test/server.rs"),
    ),
    (
        "sessions.rs",
        include_str!("../templates/rust-test/sessions.rs"),
    ),
];

/// What a run was asked to do.
#[derive(Debug)]
struct Options {
    javascript: bool,
    rust: bool,
    check: bool,
    spec: PathBuf,
    out: PathBuf,
    wasm: PathBuf,
}

fn workspace() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../..")
}

fn default_options() -> Options {
    let root = workspace();
    Options {
        javascript: true,
        rust: true,
        check: false,
        spec: root.join("spec"),
        out: root.join("bindings"),
        wasm: root.join("target/wasm32-unknown-unknown/release"),
    }
}

fn parse(arguments: &[String]) -> Result<Options, String> {
    let mut options = default_options();
    let mut rest = arguments.iter();
    while let Some(argument) = rest.next() {
        let mut value = |name: &str| {
            rest.next()
                .map(PathBuf::from)
                .ok_or_else(|| format!("{name} needs a value"))
        };
        match argument.as_str() {
            "all" => (options.javascript, options.rust) = (true, true),
            "js" | "ts" => (options.javascript, options.rust) = (true, false),
            "rust" => (options.javascript, options.rust) = (false, true),
            "--check" => options.check = true,
            "--spec" => options.spec = value("--spec")?,
            "--out" => options.out = value("--out")?,
            "--wasm" => options.wasm = value("--wasm")?,
            other => return Err(format!("unknown argument: {other}")),
        }
    }
    Ok(options)
}

/// `package.json` of the JavaScript bindings: one export per provider.
fn package_json(providers: &[Provider]) -> String {
    let mut exports = serde_json::Map::new();
    exports.insert(
        "./runtime".to_string(),
        serde_json::json!({ "types": "./runtime/core.d.ts", "default": "./runtime/core.js" }),
    );
    let module = |name: &str, file: &str| {
        serde_json::json!({
            "types": format!("./{name}/{file}.d.ts"),
            "default": format!("./{name}/{file}.js"),
        })
    };
    exports.insert("./cost".to_string(), module("cost", "index"));
    exports.insert("./har".to_string(), module("har", "index"));
    for provider in providers {
        let name = &provider.spec.provider;
        exports.insert(format!("./{name}"), module(name, "index"));
        exports.insert(format!("./{name}/zod"), module(name, "zod"));
        if realtime::has_sessions(provider) {
            exports.insert(format!("./{name}/realtime"), module(name, "realtime"));
        }
    }
    let source = |dir: &str| {
        serde_json::json!({
            "workerd": format!("./{dir}/worker.js"),
            "default": format!("./{dir}/inline.js"),
        })
    };
    let host = |dir: &str, node: &str| {
        serde_json::json!({
            "workerd": format!("./{dir}/web.js"),
            "node": format!("./{dir}/{node}.js"),
            "default": format!("./{dir}/web.js"),
        })
    };
    let package = serde_json::json!({
        "name": "@apicity/rust-bindings",
        "version": env!("CARGO_PKG_VERSION"),
        "private": true,
        "description": "Apicity provider clients generated from the Rust runtime: one WebAssembly core, one module per provider.",
        "type": "module",
        "sideEffects": false,
        "engines": { "node": ">=18" },
        "exports": exports,
        "imports": {
            "#apicity-core": source("runtime"),
            "#apicity-cost": source("cost"),
            "#apicity-har": source("har"),
            "#apicity-host": host("runtime", "node"),
            "#apicity-capture": host("har", "capture"),
        },
        "dependencies": { "ws": WS_VERSION },
    });
    format!(
        "{}\n",
        serde_json::to_string_pretty(&package).unwrap_or_default()
    )
}

/// Whether a module names the folder of cargo's sources, which only a build
/// without `migrate/wasm.mjs` leaves in it: a path of the machine it ran on.
fn names_this_machine(module: &[u8]) -> bool {
    const SOURCES: &[u8] = b"/registry/src/";
    module.windows(SOURCES.len()).any(|bytes| bytes == SOURCES)
}

/// The WebAssembly module cargo made of a crate.
fn module_bytes(wasm: &Path, name: &str) -> Result<Vec<u8>, String> {
    let file = wasm.join(format!("{}.wasm", name.replace('-', "_")));
    let refused = |reason: String| {
        let shown = file.display();
        format!("{shown}: {reason}\nbuild it with: node rust/migrate/wasm.mjs")
    };
    let module = std::fs::read(&file).map_err(|error| refused(error.to_string()))?;
    if names_this_machine(&module) {
        return Err(refused("it holds paths of this machine".to_string()));
    }
    Ok(module)
}

/// Keep the two forms together. Wrangler links the static import to a
/// WebAssembly.Module. Other bundlers can inline or discard the JS literal.
fn add_module(files: &mut FileSet, dir: &str, name: &str, bytes: Vec<u8>) {
    let path = format!("js/{dir}");
    let header = "// GENERATED by apicity-codegen — do not edit.";
    files.add(
        format!("{path}/inline.js"),
        format!(
            "{header}\nexport default \"{}\";\n",
            STANDARD.encode(&bytes)
        ),
    );
    files.add(
        format!("{path}/worker.js"),
        format!("{header}\nexport {{ default }} from \"./apicity_{name}.wasm\";\n"),
    );
    files.add(format!("{path}/apicity_{name}.wasm"), bytes);
}

fn javascript_files(
    providers: &[Provider],
    wasm: &Path,
    files: &mut FileSet,
) -> Result<(), String> {
    files.add("js/package.json", package_json(providers));
    files.add("js/tsconfig.json", JS_TSCONFIG);
    for (name, text) in RUNTIME_JS.into_iter().chain(RUNTIME_DTS) {
        files.add(format!("js/runtime/{name}"), text);
    }
    add_module(
        files,
        "runtime",
        "core",
        module_bytes(wasm, "apicity-wasm")?,
    );
    cost::files(wasm, files)?;
    har::files(wasm, files)?;
    for (name, text) in JS_TESTS {
        files.add(format!("js/test/{name}"), text);
    }
    for provider in providers {
        let name = &provider.spec.provider;
        files.add(format!("js/{name}/index.js"), js::index_js(provider));
        files.add(format!("js/{name}/index.d.ts"), dts::index_dts(provider));
        files.add(
            format!("js/{name}/answers.d.ts"),
            answers::answers_dts(provider),
        );
        files.add(
            format!("js/{name}/provider.js"),
            surface::provider_js(provider),
        );
        files.add(format!("js/{name}/spec.js"), js::spec_js(provider)?);
        files.add(format!("js/{name}/checks.js"), surface::checks_js(provider));
        files.add(
            format!("js/{name}/examples.js"),
            surface::examples_js(provider),
        );
        files.add(format!("js/{name}/zod.js"), surface::zod_js(provider));
        files.add(format!("js/{name}/zod.d.ts"), surface::zod_dts(provider)?);
        if let Some(members) = surface::members_js(provider) {
            files.add(format!("js/{name}/members.js"), members);
        }
        if let Some(written) = beside::written(name) {
            files.add(format!("js/{name}/beside.js"), written.module);
            files.add(format!("js/{name}/beside.d.ts"), written.types);
        }
        if realtime::has_sessions(provider) {
            files.add(
                format!("js/{name}/realtime.js"),
                realtime::realtime_js(provider),
            );
            files.add(
                format!("js/{name}/realtime.d.ts"),
                realtime::realtime_dts(provider),
            );
        }
    }
    Ok(())
}

fn rust_files(providers: &[Provider], files: &mut FileSet) {
    files.add("rust/apicity/Cargo.toml", BINDINGS_CARGO);
    files.add("rust/apicity/rustfmt.toml", BINDINGS_RUSTFMT);
    files.add("rust/apicity/src/lib.rs", rust::lib_rs(providers));
    files.add("rust/apicity/src/client.rs", CLIENT_RS);
    files.add("rust/apicity/src/middleware.rs", MIDDLEWARE_RS);
    for (name, text) in RUST_TESTS {
        files.add(format!("rust/apicity/tests/{name}"), text);
    }
    for provider in providers {
        let module = rust::module_name(&provider.spec);
        let file = module.trim_start_matches("r#");
        files.add(
            format!("rust/apicity/src/{file}.rs"),
            rust::provider_module(provider),
        );
    }
}

/// Names the functions of the TypeScript providers the bindings lack.
fn report_extras(providers: &[Provider]) {
    let total: usize = providers
        .iter()
        .map(|provider| model::extras(&provider.spec).len())
        .sum();
    if total == 0 {
        return;
    }
    eprintln!("not generated: {total} provider functions the spec does not describe");
    for provider in providers {
        let extras = model::extras(&provider.spec);
        if !extras.is_empty() {
            eprintln!("  {}: {}", provider.spec.provider, extras.join(", "));
        }
    }
}

fn run(options: &Options) -> Result<ExitCode, String> {
    let providers = model::load_providers(&options.spec)?;
    let mut files = FileSet::default();
    if options.javascript {
        javascript_files(&providers, &options.wasm, &mut files)?;
    }
    if options.rust {
        rust_files(&providers, &mut files);
    }
    let endpoints: usize = providers
        .iter()
        .map(|provider| provider.spec.callables().count())
        .sum();
    if options.check {
        let drift = files.check(&options.out);
        for line in &drift {
            eprintln!("{line}");
        }
        if !drift.is_empty() {
            eprintln!(
                "{} generated files are out of date: run apicity-codegen",
                drift.len()
            );
            return Ok(ExitCode::from(1));
        }
        println!("{} generated files are up to date", files.len());
        return Ok(ExitCode::SUCCESS);
    }
    let changed = files.write(&options.out)?;
    report_extras(&providers);
    println!(
        "{} providers, {endpoints} functions: {} files ({} KB), {changed} changed, in {}",
        providers.len(),
        files.len(),
        files.bytes() / 1024,
        options.out.display()
    );
    Ok(ExitCode::SUCCESS)
}

fn main() -> ExitCode {
    let arguments: Vec<String> = std::env::args().skip(1).collect();
    let outcome = parse(&arguments).and_then(|options| run(&options));
    match outcome {
        Ok(code) => code,
        Err(message) => {
            eprintln!("apicity-codegen: {message}");
            ExitCode::from(2)
        }
    }
}
