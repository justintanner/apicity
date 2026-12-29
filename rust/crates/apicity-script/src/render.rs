//! How Node words an error that quotes the code it failed in.
//!
//! JavaScript throws when an exported function trips over a payload, and Node's
//! message quotes the expression: `raw.trim is not a function`, `turns is not
//! iterable`. The caller passes that message on, so the evaluator writes
//! it the way Node does. Only the wording lives here; what counts as an error
//! is decided where the value is used.

use super::ast::{BinaryOp, Element, Expr, UnaryOp};
use super::value::Value;
use crate::js;

/// What Node writes for a value it does not quote as code.
const HIDDEN: &str = "(intermediate value)";

fn elements(items: &[Element]) -> String {
    let parts: Vec<String> = items
        .iter()
        .map(|item| match item {
            Element::Item(expr) => code(expr),
            Element::Spread(expr) => format!("(...{})", code(expr)),
            Element::Hole => HIDDEN.to_string(),
        })
        .collect();
    parts.join(",")
}

fn unary(op: UnaryOp, operand: &Expr) -> String {
    let symbol = match op {
        UnaryOp::Not => "!",
        UnaryOp::Neg => "-",
        UnaryOp::Pos => "+",
        UnaryOp::Typeof => "typeof ",
    };
    format!("({symbol}{})", code(operand))
}

fn binary(op: BinaryOp, left: &Expr, right: &Expr) -> String {
    let (left, right) = (code(left), code(right));
    match op {
        BinaryOp::StrictNe => format!("(!({left} === {right}))"),
        BinaryOp::LooseNe => format!("(!({left} == {right}))"),
        _ => format!("({left} {} {right})", op.symbol()),
    }
}

fn index(object: &Expr, index: &Expr, optional: bool) -> String {
    let link = if optional { "?." } else { "" };
    match index {
        Expr::Text(name) => format!(
            "{}{}{name}",
            code(object),
            if optional { "?." } else { "." }
        ),
        other => format!("{}{link}[{}]", code(object), code(other)),
    }
}

/// An expression as Node quotes it.
pub fn code(expr: &Expr) -> String {
    match expr {
        Expr::Number(number) => js::number_to_string(*number),
        Expr::Text(text) => format!("\"{text}\""),
        Expr::Bool(flag) => flag.to_string(),
        Expr::Null => "null".to_string(),
        Expr::Ident(name) => name.to_string(),
        Expr::Template(_, spans) => spans.iter().map(|(part, _)| code(part)).collect(),
        Expr::Array(items) => format!("[{}]", elements(items)),
        Expr::Object(properties) => format!("{{{}}}", HIDDEN.repeat(properties.len())),
        Expr::Function(_) | Expr::New(..) | Expr::Paren(_) => HIDDEN.to_string(),
        Expr::Member {
            object,
            name,
            optional,
        } => format!(
            "{}{}{name}",
            code(object),
            if *optional { "?." } else { "." }
        ),
        Expr::Index {
            object,
            index: key,
            optional,
        } => index(object, key, *optional),
        Expr::Call { callee, .. } => format!("{}(...)", code(callee)),
        Expr::Binary(op, left, right) => binary(*op, left, right),
        Expr::Logical(op, left, right) => {
            format!("({} {} {})", code(left), op.symbol(), code(right))
        }
        Expr::Unary(op, operand) => unary(*op, operand),
        Expr::Conditional(..) => HIDDEN.repeat(3),
        Expr::Assign(_, target, _) => code(target),
        Expr::Update {
            target,
            prefix,
            delta,
        } => {
            let symbol = if *delta < 0.0 { "--" } else { "++" };
            if *prefix {
                format!("({symbol}{})", code(target))
            } else {
                format!("({}{symbol})", code(target))
            }
        }
        Expr::Regex(source, flags) => format!("/{source}/{flags}"),
    }
}

/// A value as Node names it when it has no code to quote.
fn named(value: &Value) -> String {
    match value {
        Value::Undefined => "undefined".to_string(),
        Value::Null => "object null".to_string(),
        Value::Bool(flag) => format!("boolean {flag}"),
        Value::Number(number) => format!("number {}", js::number_to_string(*number)),
        Value::Str(text) => format!("string \"{text}\""),
        other => other.type_of().to_string(),
    }
}

/// The function a chain of calls starts with: `f` of `f(1)(2)`.
fn called(expr: &Expr) -> &Expr {
    match expr {
        Expr::Call { callee, .. } => called(callee),
        other => other,
    }
}

/// The message for calling something that is no function.
pub fn not_a_function(callee: &Expr) -> String {
    format!("{} is not a function", code(callee))
}

/// The message for a callback that is no function.
pub fn callback_not_a_function(callback: &Value) -> String {
    format!("{} is not a function", named(callback))
}

/// The message for a value with no items, where Node quotes no code.
pub fn value_not_iterable(value: &Value) -> String {
    format!(
        "{} is not iterable (cannot read property Symbol(Symbol.iterator))",
        named(value)
    )
}

/// The message for `for (.. of expr)` and `[...expr]` over a value with no
/// items.
pub fn not_iterable(expr: &Expr, value: &Value) -> String {
    match expr {
        Expr::Call { .. } => format!(
            "{} is not a function or its return value is not iterable",
            code(called(expr))
        ),
        Expr::Conditional(..) => value_not_iterable(value),
        other => format!("{} is not iterable", code(other)),
    }
}

/// The message for `f(...expr)` over a value with no items.
pub fn arguments_not_iterable(expr: &Expr, value: &Value) -> String {
    match value {
        Value::Undefined | Value::Null => format!(
            "{} is not iterable (cannot read property {})",
            code(expr),
            if matches!(value, Value::Null) {
                "null"
            } else {
                "undefined"
            }
        ),
        _ => "Spread syntax requires ...iterable[Symbol.iterator] to be a function".to_string(),
    }
}

/// The message for `const [a] = expr` over a value with no items.
pub fn array_pattern_not_iterable(expr: &Expr, value: &Value) -> String {
    match expr {
        Expr::Ident(_) | Expr::Call { .. } => not_iterable(expr, value),
        _ => value_not_iterable(value),
    }
}
