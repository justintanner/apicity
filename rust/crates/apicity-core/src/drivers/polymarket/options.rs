//! The factory options the provider reads, by their JavaScript names.
//!
//! A caller passes the same options it would pass `createPolymarket`. The
//! provider reads each with `??` or a truthiness test and never checks its
//! type, so each reader here says which of the two it mirrors.

use serde_json::{Map, Value};

use super::js::{self, Js};

/// The CLOB host every trading and account endpoint lives on.
pub const CLOB_HOST: &str = "https://clob.polymarket.com";

/// The Gamma host the public search lives on.
pub const GAMMA_HOST: &str = "https://gamma-api.polymarket.com";

/// One option, `undefined` when the caller did not set it.
pub fn option<'a>(options: &'a Map<String, Value>, name: &str) -> Js<'a> {
    options.get(name)
}

/// `opts[name] ?? fallback`, dropped into a template string.
fn base_url(options: &Map<String, Value>, name: &str, fallback: &str) -> String {
    let chosen = option(options, name);
    if js::nullish(chosen) {
        return fallback.to_string();
    }
    js::text(chosen)
}

/// `opts.clobBaseURL ?? "https://clob.polymarket.com"`.
pub fn clob_base(options: &Map<String, Value>) -> String {
    base_url(options, "clobBaseURL", CLOB_HOST)
}

/// `opts.gammaBaseURL ?? "https://gamma-api.polymarket.com"`.
pub fn gamma_base(options: &Map<String, Value>) -> String {
    base_url(options, "gammaBaseURL", GAMMA_HOST)
}

#[cfg(test)]
mod tests {
    use super::super::testing::options;
    use super::*;
    use serde_json::json;

    #[test]
    fn a_base_falls_back_only_when_nullish() {
        assert_eq!(clob_base(&options(json!({}))), CLOB_HOST);
        assert_eq!(clob_base(&options(json!({"clobBaseURL": null}))), CLOB_HOST);
        assert_eq!(clob_base(&options(json!({"clobBaseURL": ""}))), "");
        assert_eq!(clob_base(&options(json!({"clobBaseURL": 5}))), "5");
        assert_eq!(
            clob_base(&options(
                json!({"clobBaseURL": "http://localhost:8080/proxy"})
            )),
            "http://localhost:8080/proxy"
        );
        assert_eq!(
            gamma_base(&options(json!({"clobBaseURL": "x"}))),
            GAMMA_HOST
        );
        assert_eq!(
            gamma_base(&options(json!({"gammaBaseURL": "http://g"}))),
            "http://g"
        );
    }
}
