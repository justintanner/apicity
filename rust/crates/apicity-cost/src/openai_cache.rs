//! OpenAI prompt-cache retention and Responses breakpoint TTL validation
//! (`openai-cache.ts`).
//!
//! The bundled OpenAI token tables carry only the default 30-minute
//! cache-write rate. Extended 12-hour writes bill twice that, and the older
//! models' 24-hour retention is not bundled either. OpenAI documents three
//! places where a request sets retention:
//!
//! - the legacy `prompt_cache_retention` (`in_memory`, `24h`, and `12h`);
//! - the Responses `prompt_cache_options`: `{ mode?, ttl? }`;
//! - a per-breakpoint `prompt_cache_breakpoint`: `{ mode?, ttl? }`.
//!
//! In implicit mode (the default) the request-level `ttl` applies to the
//! implicit breakpoint and to every explicit breakpoint without its own
//! `ttl`. In explicit mode only the breakpoints write cache entries, and one
//! that omits `ttl` inherits the request's.

use serde_json::Value;

use crate::js::{self, JsonObject};

const EXTENDED_CACHE_WARNING: &str =
    "openai: extended cache writes (12h/24h) are not bundled; the table stores the 30m write rate";

/// The request-level cache lifetime: `"30m"` or `"12h"`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum RequestTtl {
    ThirtyMinutes,
    TwelveHours,
}

/// Who writes cache entries: `"implicit"` or `"explicit"`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum CacheMode {
    Implicit,
    Explicit,
}

/// What a walk over a value found among its `prompt_cache_breakpoint`s.
#[derive(Debug, Default)]
struct BreakpointScan {
    /// The first breakpoint that is malformed, in the walk's order.
    error: Option<String>,
    count: usize,
    has_extended: bool,
}

/// `value !== undefined && value !== null`.
fn present(value: Option<&Value>) -> Option<&Value> {
    value.filter(|value| !value.is_null())
}

/// Read one `prompt_cache_breakpoint`. Its content is judged and not walked.
fn read_breakpoint(child: &Value, request_ttl: RequestTtl, scan: &mut BreakpointScan) {
    let breakpoint = match child {
        Value::Null => return,
        Value::Object(breakpoint) => breakpoint,
        _ => {
            scan.error = Some("openai: prompt_cache_breakpoint must be an object".to_string());
            return;
        }
    };
    let unsupported_mode =
        present(breakpoint.get("mode")).filter(|mode| mode.as_str() != Some("explicit"));
    if let Some(mode) = unsupported_mode {
        scan.error = Some(format!(
            "openai: prompt_cache_breakpoint.mode {} is not supported; expected \"explicit\"",
            js::json_stringify(mode)
        ));
        return;
    }
    match present(breakpoint.get("ttl")) {
        None => scan.has_extended |= request_ttl == RequestTtl::TwelveHours,
        Some(Value::String(ttl)) if ttl == "30m" => {}
        Some(Value::String(ttl)) if ttl == "12h" || ttl == "24h" => scan.has_extended = true,
        Some(ttl) => {
            scan.error = Some(format!(
                "openai: prompt_cache_breakpoint.ttl {} is not supported; only \"30m\" writes are bundled",
                js::json_stringify(ttl)
            ));
            return;
        }
    }
    scan.count += 1;
}

/// Walk an object's properties in `Object.entries` order; the first
/// malformed breakpoint ends the walk.
fn visit_object(object: &JsonObject, request_ttl: RequestTtl, scan: &mut BreakpointScan) {
    for (key, child) in js::object_entries(object) {
        if scan.error.is_some() {
            return;
        }
        if key == "prompt_cache_breakpoint" {
            read_breakpoint(child, request_ttl, scan);
        } else {
            visit(child, request_ttl, scan);
        }
    }
}

fn visit(node: &Value, request_ttl: RequestTtl, scan: &mut BreakpointScan) {
    if scan.error.is_some() {
        return;
    }
    match node {
        Value::Array(items) => items.iter().for_each(|item| visit(item, request_ttl, scan)),
        Value::Object(object) => visit_object(object, request_ttl, scan),
        _ => {}
    }
}

/// Every breakpoint below `root`: how many, whether any writes an extended
/// entry, and the first one that is malformed.
fn scan_breakpoints(root: &Value, request_ttl: RequestTtl) -> BreakpointScan {
    let mut scan = BreakpointScan::default();
    visit(root, request_ttl, &mut scan);
    scan
}

/// The same for the request body itself.
fn scan_payload(payload: &JsonObject, request_ttl: RequestTtl) -> BreakpointScan {
    let mut scan = BreakpointScan::default();
    visit_object(payload, request_ttl, &mut scan);
    scan
}

/// Why the legacy `prompt_cache_retention` is not priced, if it is not.
fn retention_problem(payload: &JsonObject) -> Option<String> {
    let retention = present(payload.get("prompt_cache_retention"))?;
    match retention.as_str() {
        Some("12h" | "24h") => Some(EXTENDED_CACHE_WARNING.to_string()),
        Some("in_memory" | "30m") => None,
        _ => Some(format!(
            "openai: prompt_cache_retention {} is not supported; only default 30m/in_memory retention is bundled",
            js::json_stringify(retention)
        )),
    }
}

/// `prompt_cache_options.mode`, or the warning for one that is not known.
fn options_mode(options: &JsonObject) -> Result<CacheMode, String> {
    let Some(mode) = present(options.get("mode")) else {
        return Ok(CacheMode::Implicit);
    };
    match mode.as_str() {
        Some("implicit") => Ok(CacheMode::Implicit),
        Some("explicit") => Ok(CacheMode::Explicit),
        _ => Err(format!(
            "openai: prompt_cache_options.mode {} is not supported; expected \"implicit\" or \"explicit\"",
            js::json_stringify(mode)
        )),
    }
}

/// `prompt_cache_options.ttl`, or the warning for one that is not bundled.
fn options_ttl(options: &JsonObject) -> Result<RequestTtl, String> {
    let Some(ttl) = present(options.get("ttl")) else {
        return Ok(RequestTtl::ThirtyMinutes);
    };
    match ttl.as_str() {
        Some("30m") => Ok(RequestTtl::ThirtyMinutes),
        Some("12h") => Ok(RequestTtl::TwelveHours),
        Some("24h") => Err(EXTENDED_CACHE_WARNING.to_string()),
        _ => Err(format!(
            "openai: prompt_cache_options.ttl {} is not supported; only \"30m\" writes are bundled",
            js::json_stringify(ttl)
        )),
    }
}

/// The request-level mode and lifetime, or the warning that ends the check.
fn request_options(payload: &JsonObject) -> Result<(CacheMode, RequestTtl), String> {
    let Some(options) = present(payload.get("prompt_cache_options")) else {
        return Ok((CacheMode::Implicit, RequestTtl::ThirtyMinutes));
    };
    let Value::Object(options) = options else {
        return Err("openai: prompt_cache_options must be an object".to_string());
    };
    let mode = options_mode(options)?;
    let ttl = options_ttl(options)?;
    Ok((mode, ttl))
}

/// `value !== undefined && value !== null && value !== ""`.
fn names_history(value: Option<&Value>) -> bool {
    present(value).is_some_and(|value| value.as_str() != Some(""))
}

/// A request-level 12-hour default is priced only when explicit mode and
/// explicit 30-minute breakpoints in `input` leave nothing to write at 12h.
fn twelve_hour_problem(payload: &JsonObject, mode: CacheMode) -> Option<String> {
    let extended = || Some(EXTENDED_CACHE_WARNING.to_string());
    if mode != CacheMode::Explicit {
        return extended();
    }
    let has_prior_history = names_history(payload.get("previous_response_id"))
        || names_history(payload.get("conversation"));
    let input = payload.get("input").filter(|input| input.is_array());
    let Some(input) = input.filter(|_| !has_prior_history) else {
        return extended();
    };
    let input_scan = scan_breakpoints(input, RequestTtl::TwelveHours);
    if input_scan.error.is_some() {
        return input_scan.error;
    }
    if input_scan.count == 0 || input_scan.has_extended {
        return extended();
    }
    None
}

/// Why OpenAI's bundled 30-minute cache-write rate does not price this
/// request, if it does not: an extended retention, or a cache setting that
/// is malformed.
pub fn openai_cache_problem(payload: &JsonObject) -> Option<String> {
    if let Some(problem) = retention_problem(payload) {
        return Some(problem);
    }
    let (mode, request_ttl) = match request_options(payload) {
        Ok(options) => options,
        Err(problem) => return Some(problem),
    };
    // The whole payload is scanned for malformed or extended breakpoints;
    // `input` is scanned again below to see whether explicit breakpoints
    // replace a request-level 12h default.
    let all_scan = scan_payload(payload, request_ttl);
    if all_scan.error.is_some() {
        return all_scan.error;
    }
    if all_scan.has_extended {
        return Some(EXTENDED_CACHE_WARNING.to_string());
    }
    if request_ttl == RequestTtl::TwelveHours {
        return twelve_hour_problem(payload, mode);
    }
    None
}
