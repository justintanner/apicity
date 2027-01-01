//! OpenLigaDB: any request to its API, as its package sends the others.

use serde_json::Value;

use super::{field_of, read_like, refused_by_fetch};
use crate::call::{CallState, Driver, Step};
use crate::encode::encode_uri_component;
use crate::error::{Error, Result};
use crate::helpers::search;
use crate::json::{js_coerce, stringify};
use crate::request::{Body, PreparedRequest};
use crate::response::{HttpResponse, Output};

const API: &str = "https://api.openligadb.de";

/// openligadb.ts `createOpenLigaDBRequest(…)`.
pub(super) struct AnyRequest;

/// The path: segments to encode, or text that is one already.
fn path_of(path: Option<&Value>) -> Result<String> {
    match path {
        Some(Value::Array(segments)) => {
            let segments: Vec<String> = segments
                .iter()
                .map(|segment| encode_uri_component(&js_coerce(segment)))
                .collect();
            Ok(format!("/{}", segments.join("/")))
        }
        Some(Value::String(path)) if path.starts_with('/') => Ok(path.clone()),
        Some(Value::String(path)) => Ok(format!("/{path}")),
        None | Some(Value::Null) => Err(Error::cannot_read(path, "startsWith")),
        Some(_) => Err(Error::type_error("path.startsWith is not a function")),
    }
}

/// The methods `fetch` spells in capitals, however they are given.
const SPELLED: [&str; 6] = ["DELETE", "GET", "HEAD", "OPTIONS", "POST", "PUT"];
const FORBIDDEN: [&str; 3] = ["CONNECT", "TRACE", "TRACK"];

/// The method as `fetch` sends it, or why it does not.
fn method_sent(method: &str, has_body: bool) -> std::result::Result<String, String> {
    let is_token = |byte: u8| byte.is_ascii_alphanumeric() || b"!#$%&'*+-.^_`|~".contains(&byte);
    if method.is_empty() || !method.bytes().all(is_token) {
        return Err(format!("'{method}' is not a valid HTTP method."));
    }
    let spelled = method.to_ascii_uppercase();
    if FORBIDDEN.contains(&spelled.as_str()) {
        return Err(format!("'{method}' HTTP method is unsupported."));
    }
    if has_body && ["GET", "HEAD"].contains(&spelled.as_str()) {
        return Err("Request with GET/HEAD method cannot have body.".to_string());
    }
    let is_spelled = SPELLED.contains(&spelled.as_str());
    Ok(if is_spelled {
        spelled
    } else {
        method.to_string()
    })
}

impl Driver for AnyRequest {
    fn start(&self, state: &mut CallState) -> Result<PreparedRequest> {
        let method = field_of(state, "method")?.filter(|method| !method.is_null());
        let path = path_of(field_of(state, "path")?)?;
        let nothing = Value::Object(Default::default());
        let query = field_of(state, "query")?.filter(|query| !query.is_null());
        let query = search(Some(query.unwrap_or(&nothing)), true)?;
        let base = state
            .context
            .base_url
            .as_deref()
            .unwrap_or(API)
            .trim_end_matches('/');
        let url = format!("{base}{path}{query}");
        let body = field_of(state, "body")?;
        let json = ("content-type".to_string(), "application/json".to_string());
        let method = method.map_or("GET".to_string(), js_coerce);
        let method = method_sent(&method, body.is_some());
        Ok(PreparedRequest {
            method: method.map_err(|complaint| refused_by_fetch(state, &url, &complaint))?,
            url,
            headers: body.map(|_| json).into_iter().collect(),
            body: body.map_or(Body::None, |body| Body::Text(stringify(body))),
            ..PreparedRequest::default()
        })
    }

    /// An empty answer stands for what the request says it does.
    fn advance(&self, state: &mut CallState, mut response: HttpResponse) -> Result<Step> {
        let instead = field_of(state, "emptyResponse")?.filter(|instead| !instead.is_null());
        if let (true, Some(instead)) = (response.body.is_empty(), instead) {
            response.body = stringify(instead).into_bytes();
        }
        let answer = read_like(state, "GET", "getavailablesports", response)?;
        Ok(Step::Done(Output::Json(answer)))
    }
}
