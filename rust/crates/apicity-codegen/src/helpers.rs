//! Emit the small functions a package exports beside its client: the core
//! runs them (`apicity_core::helpers`), the bindings give them their names.

use apicity_core::spec::{Helper, HelperParameter};

use crate::js::js_string;
use crate::model::Provider;
use crate::names::{rust_ident, Names};

/// The helpers one module of the package exports: `index` or `zod`.
fn helpers_in<'a>(provider: &'a Provider, module: &'a str) -> impl Iterator<Item = &'a Helper> {
    provider
        .spec
        .helpers
        .iter()
        .filter(move |helper| helper.module == module)
}

/// The helpers of a module as JavaScript, or nothing when it has none. The
/// module has to import `PROVIDER`.
pub fn helpers_js(provider: &Provider, module: &str) -> String {
    helpers_in(provider, module)
        .map(|Helper { name, .. }| {
            format!(
                "export const {name} = /* @__PURE__ */ helper(PROVIDER, {});\n",
                js_string(name)
            )
        })
        .collect()
}

/// The import the lines of [`helpers_js`] need.
pub fn import_js(provider: &Provider, module: &str) -> &'static str {
    match helpers_in(provider, module).next() {
        Some(_) => "import { helper } from \"../runtime/helpers.js\";\n",
        None => "",
    }
}

fn parameter_dts(parameter: &HelperParameter) -> String {
    let HelperParameter {
        name,
        kind,
        optional,
        rest,
    } = parameter;
    match (rest, optional) {
        (true, _) => format!("...{name}: {kind}[]"),
        (false, true) => format!("{name}?: {kind}"),
        (false, false) => format!("{name}: {kind}"),
    }
}

/// The declarations of a module's helpers.
pub fn helpers_dts(provider: &Provider, module: &str) -> String {
    let declared = |helper: &Helper| {
        let parameters: Vec<String> = helper.parameters.iter().map(parameter_dts).collect();
        format!(
            "export declare function {}({}): {};\n",
            helper.name,
            parameters.join(", "),
            helper.returns
        )
    };
    helpers_in(provider, module).map(declared).collect()
}

/// Whether every type of a union is a text, or stands for one.
fn is_text(kind: &str) -> bool {
    kind.split(" | ")
        .all(|part| part == "string" || part.starts_with('"'))
}

/// The Rust type of a parameter that is neither optional nor a list.
fn type_rust(kind: &str) -> &'static str {
    match kind {
        kind if is_text(kind) => "&str",
        "boolean" => "bool",
        "number" => "f64",
        _ => "impl Into<Value>",
    }
}

/// What a helper returns, and the function that narrows its answer to it.
fn result_rust(returns: &str) -> (&'static str, &'static str) {
    match returns {
        "boolean" => ("bool", "flag"),
        "undefined | string" => ("Option<String>", "maybe_text"),
        kind if is_text(kind) => ("String", "plain_text"),
        _ => ("Value", "value"),
    }
}

/// The parameters of a helper, and the expression of the list it is given.
fn arguments_rust(helper: &Helper) -> (String, String) {
    let mut names = Names::default();
    let mut parameters = Vec::new();
    let mut values = Vec::new();
    for parameter in &helper.parameters {
        let name = names.unique(&rust_ident(&parameter.name));
        let kind = type_rust(&parameter.kind);
        if parameter.rest {
            return (
                format!("{name}: &[Value]"),
                format!("{name}.iter().cloned().map(Some).collect()"),
            );
        }
        let (kind, value) = match parameter.optional {
            true => (format!("Option<{kind}>"), format!("{name}.map(Into::into)")),
            false => (kind.to_string(), format!("Some({name}.into())")),
        };
        parameters.push(format!("{name}: {kind}"));
        values.push(value);
    }
    (
        parameters.join(", "),
        format!("vec![{}]", values.join(", ")),
    )
}

fn helper_rust(provider: &str, helper: &Helper) -> String {
    let Helper { name, returns, .. } = helper;
    let (parameters, values) = arguments_rust(helper);
    let (returns, narrow) = result_rust(returns);
    let function = rust_ident(name);
    format!(
        "\n/// `{name}` of the package. It sends nothing.\npub fn {function}({parameters}) -> Result<{returns}> {{\n    client::{narrow}(client::helper({provider:?}, {name:?}, {values}))\n}}\n"
    )
}

/// All helpers of a provider as functions of its Rust module.
pub fn helpers_rs(provider: &Provider) -> String {
    let spec = &provider.spec;
    spec.helpers
        .iter()
        .map(|helper| helper_rust(&spec.provider, helper))
        .collect()
}
