//! Which cache retention an Anthropic request asks for.

use serde_json::Value;

use crate::js::JsonObject;

/// The retention a request's `cache_control` blocks declare.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AnthropicCacheTtl {
    /// No block asks for more than the five-minute default.
    FiveMinutes,
    /// At least one block asks for one hour and none is invalid.
    OneHour,
    /// A block declares a `ttl` that is neither `5m` nor `1h`.
    Invalid,
}

impl AnthropicCacheTtl {
    /// `"5m"`, `"1h"` or `"invalid"`, as the TypeScript names them.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::FiveMinutes => "5m",
            Self::OneHour => "1h",
            Self::Invalid => "invalid",
        }
    }
}

/// Fold one `cache_control` block's declared `ttl` into the answer so far.
fn fold_declared(ttl: AnthropicCacheTtl, declared: Option<&Value>) -> AnthropicCacheTtl {
    match declared {
        None => ttl,
        Some(Value::String(text)) if text == "5m" => ttl,
        Some(Value::String(text)) if text == "1h" => match ttl {
            AnthropicCacheTtl::Invalid => ttl,
            _ => AnthropicCacheTtl::OneHour,
        },
        Some(_) => AnthropicCacheTtl::Invalid,
    }
}

/// Fold one property of an object: a `cache_control` object is read and not
/// walked into; anything else is walked.
fn fold_property(ttl: AnthropicCacheTtl, key: &str, child: &Value) -> AnthropicCacheTtl {
    if key != "cache_control" {
        return fold_node(ttl, child);
    }
    match child {
        Value::Object(control) => fold_declared(ttl, control.get("ttl")),
        // An array is an object with no `ttl`; anything else has nothing
        // inside to walk.
        _ => ttl,
    }
}

fn fold_node(ttl: AnthropicCacheTtl, node: &Value) -> AnthropicCacheTtl {
    match node {
        Value::Array(items) => items.iter().fold(ttl, fold_node),
        Value::Object(object) => object
            .iter()
            .fold(ttl, |ttl, (key, child)| fold_property(ttl, key, child)),
        _ => ttl,
    }
}

/// Cache controls may sit on the request, on system blocks or on message
/// blocks: walk the whole value and report the retention it asks for.
pub fn anthropic_cache_ttl(value: &Value) -> AnthropicCacheTtl {
    fold_node(AnthropicCacheTtl::FiveMinutes, value)
}

/// The same for a request body, which is always an object.
pub fn anthropic_cache_ttl_of_payload(payload: &JsonObject) -> AnthropicCacheTtl {
    payload
        .iter()
        .fold(AnthropicCacheTtl::FiveMinutes, |ttl, (key, child)| {
            fold_property(ttl, key, child)
        })
}
