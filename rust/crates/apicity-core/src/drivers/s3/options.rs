//! The options of the provider factory: `createS3(opts)` and `createB2(opts)`.
//!
//! They arrive in `Context::options` under their JavaScript names
//! (`accessKeyId`, `secretAccessKey`, `region`, `endpoint`, `forcePathStyle`,
//! `signingService`, `sessionToken`). The TypeScript factory validates none
//! of them, so each is kept as the value JavaScript would hold and coerced
//! only where the provider coerces it.

use serde_json::{Map, Value};

use super::js::{self, Js};
use crate::error::Result;
use crate::request::Context;

/// The endpoint of `us-east-1`, which is also the factory's `baseURL`.
pub const US_EAST_1_ENDPOINT: &str = "https://s3.us-east-1.amazonaws.com";

/// Which factory the options are for.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Flavor {
    /// `createS3`: Amazon S3 and anything that speaks its API.
    S3,
    /// `createB2`: Backblaze B2 through the same code, path-style by default.
    B2,
}

impl Flavor {
    /// The factory a provider name stands for.
    pub fn of(provider: &str) -> Flavor {
        match provider {
            "b2" => Flavor::B2,
            _ => Flavor::S3,
        }
    }
}

/// What `createS3` closes over.
#[derive(Debug, Clone, PartialEq)]
pub struct Options {
    /// `opts.accessKeyId`, as a template string prints it.
    pub access_key_id: String,
    /// `opts.secretAccessKey`, as a template string prints it.
    pub secret_access_key: String,
    /// `opts.region`, whatever it is.
    pub region: Option<Value>,
    /// `opts.endpoint` as given, when it is neither `undefined` nor `null`.
    pub endpoint_option: Option<String>,
    /// Where requests go: the endpoint option or the region's endpoint,
    /// without trailing slashes.
    pub endpoint: String,
    /// `opts.forcePathStyle` as a truth value; `None` leaves the choice to
    /// the bucket name and the host.
    pub force_path_style: Option<bool>,
    /// The service a request is signed for unless its endpoint names one.
    pub signing_service: Value,
    /// `opts.sessionToken`.
    pub session_token: Option<Value>,
}

/// `endpointForRegion(region, baseURL)`.
pub fn endpoint_for_region(region: Js) -> String {
    if js::as_str(region) == Some("us-east-1") {
        return US_EAST_1_ENDPOINT.to_string();
    }
    format!("https://s3.{}.amazonaws.com", js::text(region))
}

/// `(opts.endpoint ?? endpointForRegion(…)).replace(/\/+$/, "")`: a set
/// endpoint must be a string for `replace` to exist.
fn endpoint_text(endpoint: Js) -> Result<Option<String>> {
    match endpoint {
        None | Some(Value::Null) => Ok(None),
        Some(Value::String(text)) => Ok(Some(text.clone())),
        Some(_) => Err(js::type_error(
            "(opts.endpoint ?? endpointForRegion(...)).replace is not a function",
        )),
    }
}

/// The options as `createB2` hands them to `createS3`: its own default
/// endpoint, path-style unless told otherwise, and nothing else passed on.
fn b2_overrides(options: &Map<String, Value>) -> Map<String, Value> {
    let mut out = options.clone();
    if js::nullish(options.get("endpoint")) {
        let endpoint = format!(
            "https://s3.{}.backblazeb2.com",
            js::text(options.get("region"))
        );
        out.insert("endpoint".to_string(), Value::String(endpoint));
    }
    if js::nullish(options.get("forcePathStyle")) {
        out.insert("forcePathStyle".to_string(), Value::Bool(true));
    }
    out.insert(
        "signingService".to_string(),
        Value::String("s3".to_string()),
    );
    out.shift_remove("sessionToken");
    out
}

impl Options {
    /// Read the factory options of `flavor` from a call's context.
    ///
    /// `context.base_url` is not read: the TypeScript factories take no
    /// `baseURL`, only `endpoint`.
    pub fn read(flavor: Flavor, context: &Context) -> Result<Options> {
        let b2_options;
        let options = match flavor {
            Flavor::S3 => &context.options,
            Flavor::B2 => {
                b2_options = b2_overrides(&context.options);
                &b2_options
            }
        };
        let region = options.get("region");
        let endpoint_option = endpoint_text(options.get("endpoint"))?;
        let endpoint = endpoint_option
            .clone()
            .unwrap_or_else(|| endpoint_for_region(region))
            .trim_end_matches('/')
            .to_string();
        let access_key_id = match (options.get("accessKeyId"), &context.credential) {
            (None, Some(credential)) => credential.clone(),
            (value, _) => js::text(value),
        };
        let signing_service = js::or_else(
            options.get("signingService"),
            Some(&Value::String("s3".to_string())),
        )
        .cloned()
        .unwrap_or(Value::Null);
        Ok(Options {
            access_key_id,
            secret_access_key: js::text(options.get("secretAccessKey")),
            region: region.cloned(),
            endpoint_option,
            endpoint,
            force_path_style: options
                .get("forcePathStyle")
                .map(|value| js::truthy(Some(value))),
            signing_service,
            session_token: options.get("sessionToken").cloned(),
        })
    }

    /// `opts.region` as a template string prints it.
    pub fn region_text(&self) -> String {
        js::text(self.region.as_ref())
    }

    /// `Boolean(opts.endpoint)`: an empty endpoint counts as none.
    pub fn has_endpoint(&self) -> bool {
        self.endpoint_option
            .as_deref()
            .is_some_and(|endpoint| !endpoint.is_empty())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn context(options: Value) -> Context {
        Context {
            options: options.as_object().cloned().unwrap_or_default(),
            ..Context::default()
        }
    }

    fn s3(options: Value) -> Options {
        Options::read(Flavor::S3, &context(options)).unwrap()
    }

    fn b2(options: Value) -> Options {
        Options::read(Flavor::B2, &context(options)).unwrap()
    }

    #[test]
    fn s3_defaults_follow_the_region() {
        let east = s3(json!({"accessKeyId": "AK", "secretAccessKey": "SK", "region": "us-east-1"}));
        assert_eq!(east.endpoint, "https://s3.us-east-1.amazonaws.com");
        assert_eq!(east.endpoint_option, None);
        assert_eq!(east.force_path_style, None);
        assert_eq!(east.signing_service, json!("s3"));
        assert_eq!(east.session_token, None);
        assert_eq!(east.access_key_id, "AK");
        assert_eq!(east.secret_access_key, "SK");
        assert!(!east.has_endpoint());

        let west = s3(json!({"region": "eu-west-1"}));
        assert_eq!(west.endpoint, "https://s3.eu-west-1.amazonaws.com");
    }

    #[test]
    fn missing_options_print_as_javascript_prints_them() {
        let empty = s3(json!({}));
        assert_eq!(empty.access_key_id, "undefined");
        assert_eq!(empty.secret_access_key, "undefined");
        assert_eq!(empty.region, None);
        assert_eq!(empty.endpoint, "https://s3.undefined.amazonaws.com");
        assert_eq!(
            s3(json!({"region": null})).endpoint,
            "https://s3.null.amazonaws.com"
        );
    }

    #[test]
    fn the_access_key_falls_back_to_the_credential() {
        let mut bare = context(json!({"region": "us-east-1"}));
        bare.credential = Some("FROMCREDENTIAL".to_string());
        assert_eq!(
            Options::read(Flavor::S3, &bare).unwrap().access_key_id,
            "FROMCREDENTIAL"
        );
        let mut both = context(json!({"accessKeyId": "FROMOPTION"}));
        both.credential = Some("FROMCREDENTIAL".to_string());
        assert_eq!(
            Options::read(Flavor::S3, &both).unwrap().access_key_id,
            "FROMOPTION"
        );
    }

    #[test]
    fn an_endpoint_option_loses_its_trailing_slashes() {
        let custom =
            s3(json!({"region": "us-east-1", "endpoint": "https://minio.example:9000///"}));
        assert_eq!(custom.endpoint, "https://minio.example:9000");
        assert_eq!(
            custom.endpoint_option.as_deref(),
            Some("https://minio.example:9000///")
        );
        assert!(custom.has_endpoint());

        let null = s3(json!({"region": "eu-west-1", "endpoint": null}));
        assert_eq!(null.endpoint, "https://s3.eu-west-1.amazonaws.com");
        assert_eq!(null.endpoint_option, None);

        let empty = s3(json!({"region": "us-east-1", "endpoint": ""}));
        assert_eq!(empty.endpoint, "");
        assert_eq!(empty.endpoint_option.as_deref(), Some(""));
        assert!(!empty.has_endpoint());
    }

    /// The message is V8's, from `createS3({endpoint: 5})`.
    #[test]
    fn an_endpoint_that_is_not_a_string_fails_in_the_factory() {
        for endpoint in [json!(5), json!(["https://x"]), json!({}), json!(true)] {
            let error =
                Options::read(Flavor::S3, &context(json!({"endpoint": endpoint}))).unwrap_err();
            assert_eq!(error.name.as_deref(), Some("TypeError"));
            assert_eq!(
                error.message,
                "(opts.endpoint ?? endpointForRegion(...)).replace is not a function"
            );
        }
    }

    #[test]
    fn force_path_style_is_a_truth_value_once_set() {
        assert_eq!(
            s3(json!({"forcePathStyle": true})).force_path_style,
            Some(true)
        );
        assert_eq!(
            s3(json!({"forcePathStyle": false})).force_path_style,
            Some(false)
        );
        assert_eq!(
            s3(json!({"forcePathStyle": null})).force_path_style,
            Some(false)
        );
        assert_eq!(
            s3(json!({"forcePathStyle": 0})).force_path_style,
            Some(false)
        );
        assert_eq!(
            s3(json!({"forcePathStyle": "no"})).force_path_style,
            Some(true)
        );
    }

    #[test]
    fn s3_passes_signing_service_and_session_token_through() {
        let options = s3(json!({"signingService": "execute-api", "sessionToken": "T"}));
        assert_eq!(options.signing_service, json!("execute-api"));
        assert_eq!(options.session_token, Some(json!("T")));
        assert_eq!(
            s3(json!({"signingService": null})).signing_service,
            json!("s3")
        );
        assert_eq!(s3(json!({"signingService": 5})).signing_service, json!(5));
    }

    #[test]
    fn b2_has_its_own_endpoint_and_path_style() {
        let plain =
            b2(json!({"accessKeyId": "AK", "secretAccessKey": "SK", "region": "us-west-004"}));
        assert_eq!(plain.endpoint, "https://s3.us-west-004.backblazeb2.com");
        assert_eq!(
            plain.endpoint_option.as_deref(),
            Some("https://s3.us-west-004.backblazeb2.com")
        );
        assert_eq!(plain.force_path_style, Some(true));
        assert!(plain.has_endpoint());

        let tuned = b2(json!({
            "region": "us-west-004", "endpoint": "https://b2.example/", "forcePathStyle": false,
            "signingService": "x", "sessionToken": "T",
        }));
        assert_eq!(tuned.endpoint, "https://b2.example");
        assert_eq!(tuned.force_path_style, Some(false));
        assert_eq!(tuned.signing_service, json!("s3"));
        assert_eq!(tuned.session_token, None);

        assert_eq!(
            b2(json!({"region": "us-west-004", "forcePathStyle": null})).force_path_style,
            Some(true)
        );
        assert_eq!(
            b2(json!({})).endpoint,
            "https://s3.undefined.backblazeb2.com"
        );
    }
}
