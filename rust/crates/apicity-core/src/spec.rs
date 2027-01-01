//! The declarative endpoint spec, as `rust/spec/providers/<provider>.json`
//! holds it. Every provider, endpoint and request binding the runtime, the
//! CLI and the code generators know comes from these types.

pub use apicity_check::SchemaSource;
use apicity_script::{FunctionId, LibrarySource};
use indexmap::IndexMap;
use serde::{Deserialize, Serialize};
use serde_json::Value;

/// One provider: its credential variables and every endpoint it serves.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProviderSpec {
    pub provider: String,
    /// The npm package name, `@apicity/<provider>`.
    pub package: String,
    /// The factory function the JavaScript package exports.
    pub factory: String,
    /// The primary credential variable; empty when the provider needs none.
    pub env_var: String,
    /// The factory option the primary credential is passed as.
    pub option_key: String,
    #[serde(default)]
    pub extra_env_vars: Vec<String>,
    #[serde(default)]
    pub settings_env_vars: Vec<String>,
    #[serde(default)]
    pub credential_optional: bool,
    /// `http` for the declarative binding, else the name of a driver.
    pub driver: String,
    /// Which answers its package takes the caller's key out of before it
    /// reads them.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub hides_key: Option<HidesKey>,
    /// The headers its package looks through before `fetch` does, as it
    /// spells and orders them; it looks at the address after them. `None`
    /// for one whose driver has these checks.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub guarded_headers: Option<Vec<String>>,
    /// Its package takes the key from `env_var` when it is given none.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub reads_env: bool,
    #[serde(default)]
    pub tree: Vec<TreeNode>,
    /// Functions of its package that tell an error answer from a result and
    /// make its error; the profiles and response rules name them.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub code: Option<LibrarySource>,
    /// The small functions its package exports beside its client.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub helpers: Vec<Helper>,
    /// How this provider's error answers become errors; endpoints index it.
    #[serde(default)]
    pub error_profiles: Vec<ErrorProfile>,
    /// The errors its package raises before it sends anything; the
    /// endpoints' `refuses` rules index it.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub refusals: Vec<Refusal>,
    /// What the package makes of requests that get no answer; endpoints name
    /// their rules by number.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub silences: Vec<SilenceRule>,
    pub endpoints: Vec<EndpointSpec>,
    /// Functions of the JavaScript provider the catalog has no row for: the
    /// streaming twin of an endpoint, at its own dot path. The CLI does not
    /// list them; the generated bindings offer them.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub functions: Vec<EndpointSpec>,
    /// What requests are validated with. It comes in a document of its own.
    #[serde(skip)]
    pub schemas: Option<&'static SchemaSource>,
}

/// A function of a package that sends nothing.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Helper {
    pub name: String,
    /// The module of the package that exports it: `index` or `zod`.
    pub module: String,
    pub parameters: Vec<HelperParameter>,
    /// The TypeScript type of what it gives.
    pub returns: String,
    /// The function of the provider's `code` that is it. It gives an object
    /// with a `value`, or with the `error` it would throw. None for one that
    /// is written by hand here.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub call: Option<FunctionId>,
}

/// What a helper takes.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HelperParameter {
    pub name: String,
    /// Its TypeScript type; `unknown` for an object.
    #[serde(rename = "type")]
    pub kind: String,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub optional: bool,
    /// It stands for all the arguments from here on.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub rest: bool,
}

/// The answers a package puts `[REDACTED]` in the place of its key in.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum HidesKey {
    Every,
    /// Those with a status outside 200 to 299.
    Failures,
}

impl ProviderSpec {
    /// Everything that can be called: the endpoints, then the functions.
    pub fn callables(&self) -> impl Iterator<Item = &EndpointSpec> {
        self.endpoints.iter().chain(&self.functions)
    }

    /// The callable at `index` of [`Self::callables`].
    pub fn callable(&self, index: usize) -> Option<&EndpointSpec> {
        match index.checked_sub(self.endpoints.len()) {
            None => self.endpoints.get(index),
            Some(rest) => self.functions.get(rest),
        }
    }
}

/// One node of the provider object the JavaScript factory returns.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TreeNode {
    pub path: String,
    pub callable: bool,
    pub children: usize,
    /// The first path the same function or namespace sits at, when this node
    /// is an alias.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub same: Option<String>,
}

/// One endpoint, as `apicity commands` and `apicity describe` report it.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EndpointSpec {
    pub provider: String,
    pub dot_path: String,
    pub method: String,
    pub full_url: String,
    #[serde(default)]
    pub docs_url: String,
    #[serde(default)]
    pub path_params: Vec<String>,
    #[serde(default)]
    pub request_params: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub data_params: Option<Vec<String>>,
    pub paid: bool,
    pub gated: bool,
    pub gate: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub gate_reason: Option<String>,
    #[serde(default)]
    pub billing: String,
    /// It deletes something and its name does not say so: the CLI calls it
    /// only when it is told `--method DELETE`.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub unsaid_delete: bool,
    /// Why nobody should call the function any more, and what to call
    /// instead.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub deprecated: Option<String>,
    /// Where the function sits in the JavaScript provider tree.
    #[serde(default)]
    pub access_path: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub call_shape: Option<CallShape>,
    /// The request schema as JSON Schema. The spec files leave it out, since
    /// it can be written from the provider's schemas; the generators fill it
    /// in for what they make of it.
    #[serde(skip)]
    pub schema: Option<Value>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub example: Option<Value>,
    /// The declarative request binding; absent for a driver or adapter.
    #[serde(default)]
    pub http: Option<HttpBinding>,
    /// When the package refuses the call without sending it, first check
    /// first.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub refuses: Vec<RefusalRule>,
    /// The package takes a request of `null` for no request.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub null_is_absent: bool,
    /// How the answer is read; absent for a driver or adapter.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub response: Option<ResponseSpec>,
    /// What of the answer itself is in the result, besides what `response`
    /// says: a host that still holds the answer puts its own copy there.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub hands_over: Option<HandsOver>,
    /// For each request of a call, its rule in the provider's `silences`; the
    /// last one holds for the requests after it. Without any it is the first.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub silence: Vec<usize>,
    /// The timer of the call's first request is the timer of them all.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub one_timer: bool,
    /// The field of the request that says for how many seconds the server may
    /// hold it open: the timer runs that much longer.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub held_by: Option<String>,
    /// The package never reads the body of a good answer.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub unread: bool,
    /// The package looks at the headers of a good answer before its body, and
    /// may refuse it for them.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub head_first: bool,
    /// The error of a stream that breaks off is worded like that of any other
    /// answer, where most packages let it through.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub wraps_cut: bool,
    /// `http`, `websocket`, `local` for a function that sends nothing, or a
    /// driver name such as `s3`.
    #[serde(default = "default_transport")]
    pub transport: String,
    /// The kind of WebSocket session it opens: a name [`crate::session`] knows.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub session: Option<String>,
    /// Why the declarative binding could not describe this endpoint.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub unbound: Option<String>,
}

/// What a result has of the answer itself.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum HandsOver {
    /// The body in one field of the result: the marker `{"$bytes": …}`.
    Within,
    /// The body in one field too, but as a stream nobody has read yet: the
    /// marker `{"$stream": …}`.
    Stream,
    /// All of it: the result is the last answer.
    Response,
}

fn default_transport() -> String {
    "http".to_string()
}

impl EndpointSpec {
    /// `provider METHOD dotPath`, the key every lookup uses.
    pub fn key(&self) -> String {
        format!("{} {} {}", self.provider, self.method, self.dot_path)
    }

    /// True when the function refuses every call.
    pub fn only_refuses(&self) -> bool {
        self.refuses.iter().any(|rule| rule.cause == Cause::Always)
    }

    /// True when the endpoint declares arguments instead of a request object.
    pub fn has_declared_arguments(&self) -> bool {
        self.call_shape
            .as_ref()
            .and_then(|shape| shape.arguments.as_ref())
            .is_some_and(|arguments| !arguments.is_empty())
    }
}

/// How the CLI binds flags and `--data` to one endpoint.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CallShape {
    pub provider: String,
    pub method: String,
    pub dot_path: String,
    #[serde(default)]
    pub positional: Vec<CallShapePositional>,
    #[serde(default)]
    pub fields: Vec<CallShapeField>,
    #[serde(default)]
    pub injected: Vec<String>,
    #[serde(default)]
    pub derived: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub arguments: Option<Vec<CallShapeArgument>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub body: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CallShapePositional {
    pub placeholder: String,
    pub param: String,
    pub optional: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub alias: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CallShapeField {
    pub placeholder: String,
    pub property: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CallShapeArgument {
    pub param: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub alias: Option<String>,
    pub index: usize,
    pub optional: bool,
    #[serde(rename = "type")]
    pub kind: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub files: Option<Vec<String>>,
}

/// An error a package raises before it sends anything. Its texts have places
/// to fill in: `{path}` for the path of the endpoint's URL, the parameters in
/// braces; `{value}` for what the check was made on; `{issues}` for all that
/// is wrong with the request, `{issue}` for the first of it, and `{json}` for
/// all of it as indented JSON. A text that is `{issues}` alone, outside the
/// message, is the list of issues itself.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Refusal {
    /// The error's class.
    pub name: String,
    pub message: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub status: Option<u16>,
    /// `null` for a class that says it has no body, absent for one without
    /// the property.
    #[serde(
        default,
        deserialize_with = "given",
        skip_serializing_if = "Option::is_none"
    )]
    pub body: Option<Value>,
    /// Its other properties.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub extra: Option<serde_json::Map<String, Value>>,
}

/// A field that is there, whatever it holds: `null` stays apart from absent.
fn given<'de, D: serde::Deserializer<'de>>(reader: D) -> Result<Option<Value>, D::Error> {
    Value::deserialize(reader).map(Some)
}

/// What a package makes of a request that gets no answer. An error left out
/// is raised as `fetch` raised it.
///
/// Messages have places: `{error}` is what `fetch` raised, `{reason}` its
/// message, `{url}` where the request went.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SilenceRule {
    /// How long the package waits when the caller does not say; without it,
    /// for ever.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub timeout_ms: Option<u32>,
    /// The timer runs until the body is read, not only until the head is
    /// there.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub times_body: bool,
    /// The timer is off for a caller with a signal of its own, unless the
    /// caller also says how long to wait.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub yields: bool,
    /// A caller who says to wait for no time at all waits for ever.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub zero_is_none: bool,
    /// The connection failed.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub lost: Option<Refusal>,
    /// The timer ran out.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub late: Option<Refusal>,
    /// The caller gave up.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub stopped: Option<Refusal>,
    /// The answer broke off half way.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cut: Option<Refusal>,
    /// An error answer broke off half way, when that is not worded like
    /// `cut`. Its status, at `{status}`, is the answer's unless this names one.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub failed: Option<Refusal>,
    /// The error for a request without an answer has as its `body` what
    /// `fetch` raised, of which `lost` holds the JSON.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub raised_is_body: bool,
    /// An error of the package's own class, raised by the `fetch` of its
    /// caller, gets this message, with its status at `{status}`. Without this
    /// the package lets it through.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub own_message: Option<String>,
    /// Such an error is worded like a lost connection.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub wraps_own: bool,
}

/// A call the package refuses before it sends anything.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RefusalRule {
    pub cause: Cause,
    /// The client option, for `noOption`; for `strayRequest`, the path
    /// parameter that takes the request's place when it is given; for
    /// `badParameter`, and for `invalid` when it is not the request that is
    /// held against a schema, the path parameter.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    /// What the path parameter must match, for `badParameter`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pattern: Option<String>,
    /// For `invalid`: the schema is the one for the request's model, not the
    /// endpoint's own. A model without one is not checked.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub by_model: bool,
    /// For `invalid`: a missing request, or `null`, is taken for `{}`.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub absent_is_empty: bool,
    /// For `invalid`: the package goes on with what the schema gives back.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub parses: bool,
    /// The package's own function, for `rejected`, and what it is given; for
    /// `badOptions`, the name of the schema.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub check: Option<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub given: Vec<Given>,
    /// The places of which one must be given, for `noField`; the place that
    /// is looked at, for `oddField`.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub fields: Vec<Vec<String>>,
    /// The kinds of value that are odd, for `oddField`.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub kinds: Vec<Kind>,
    /// Applies only when this holds.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub when: Option<When>,
    /// The error, by its place in the provider's `refusals`.
    pub error: usize,
    /// The error for an empty text, when that is another one.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub blank: Option<usize>,
}

/// What JavaScript finds in a field.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Kind {
    Undefined,
    Null,
    /// A number or a boolean.
    Scalar,
    String,
    List,
    /// A list with a `null` in it.
    Holed,
    Object,
}

/// An argument of a package's own check.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Given {
    /// A path parameter.
    Parameter(String),
    /// A place in the request; the request itself for an empty path.
    Field(Vec<String>),
}

/// What is wrong with a call.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Cause {
    /// The client has no credential, or an empty one.
    NoCredential,
    /// The client has not been given an option, or only an empty text.
    NoOption,
    /// The function was called without its request.
    NoRequest,
    /// The request has nothing at any of some places.
    NoField,
    /// A field holds a kind of value the package's code trips over.
    OddField,
    /// The function was given a request it does not take.
    StrayRequest,
    /// Nothing tells the media type of the file to send.
    NoMediaType,
    /// The request says what the rule's `when` describes.
    Asked,
    /// The function was called with `null` for its request.
    NullRequest,
    /// A path parameter does not read as it must.
    BadParameter,
    /// The request, or a path parameter, does not meet its schema.
    Invalid,
    /// A check of the package's own finds something wrong.
    Rejected,
    /// The client's base URL is no URL, and the package parses it.
    BadBase,
    /// The client's base URL has a step in its path, and the package looks
    /// for one by itself.
    SteppedBase,
    /// The client's options do not meet their schema.
    BadOptions,
    /// Nothing: the function refuses every call.
    Always,
}

/// What a client without a credential sends, where that is not the text
/// `undefined` in the credential's place.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Keyless {
    /// Headers left out, for an empty credential too.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub drops: Vec<String>,
    /// What is written in the credential's place.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub text: Option<String>,
}

/// The declarative request binding of one endpoint.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HttpBinding {
    pub method: String,
    /// The URL template, `{placeholder}`s filled from `path`.
    pub url: String,
    /// What a base-URL override replaces.
    #[serde(flatten)]
    pub base: BaseRule,
    /// What each client option changes: the host, or a header.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub options: Vec<OptionRule>,
    /// Texts of the request, and path parameters, that lose the spaces around
    /// them.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub trims: Vec<String>,
    /// Fields the provider sends under another name.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub rename: Vec<RenameSlot>,
    /// Fields it fills in when the request leaves them out: for each name,
    /// the first case that holds.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub defaults: Vec<DefaultSlot>,
    /// Fields that hold a media reference, or a list of them, whose
    /// `image_url` is sent as `url`.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub references: Vec<String>,
    /// The request's keys in the order they are sent, for a provider that
    /// parses the request with its schema first; other keys follow.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub order: Option<Vec<KeyOrder>>,
    /// Requests that go to another host: the first case that holds is the
    /// whole URL, and no base-URL override applies to it.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub url_cases: Vec<UrlCase>,
    /// Optional positionals the template does not name, appended as segments.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub append: Vec<AppendSlot>,
    #[serde(default, skip_serializing_if = "IndexMap::is_empty")]
    pub path: IndexMap<String, PathSlot>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub query: Vec<QuerySlot>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub query_rest: Option<QueryRest>,
    /// `form` (URLSearchParams) unless `component` (encodeURIComponent).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub query_encode: Option<String>,
    /// A router that wants `/path/?query`: a slash that only comes with a query.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub query_slash: Option<bool>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub headers: Vec<HeaderSlot>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub body: Option<BodySpec>,
    /// `manual` when a redirect is the answer, not a step to it.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub redirect: Option<String>,
    /// What changes for a client without a credential.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub keyless: Option<Keyless>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UrlCase {
    pub when: When,
    pub url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppendSlot {
    /// The positional parameter appended when it is given.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    /// The request field appended when it is truthy.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub path: Option<Vec<String>>,
    pub encode: String,
}

/// Where one `{placeholder}` of the URL gets its value.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PathSlot {
    /// `positional`, `field`, `credential` or `const`.
    pub from: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub path: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub value: Option<String>,
    /// `component`, `path` (slashes stay), `raw`, `form` (as
    /// `URLSearchParams` writes a value), `segment` (`:` and `@` stay) or
    /// `segments` (a list, or text with slashes, piece by piece).
    pub encode: String,
    /// Written before a truthy value; a falsy one leaves nothing at all.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub prefix: Option<String>,
    /// What stands in for a request field that is left out.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub default: Option<String>,
    /// The name of a value made up when the field is left out.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub generate: Option<String>,
    /// What is written for a value, where that is not the value itself: the
    /// host a region is served from.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub map: Option<PathMap>,
}

/// The text each value of a path slot stands for.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PathMap {
    #[serde(default, skip_serializing_if = "IndexMap::is_empty")]
    pub values: IndexMap<String, String>,
    /// Any other value, in place of `{value}`.
    pub other: String,
}

/// A key in the order a provider's schema lists them, with the order of the
/// object it holds, or of each object in the list it holds, when that has one.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(untagged)]
pub enum KeyOrder {
    Name(String),
    Nested(String, Vec<KeyOrder>),
}

/// How a base URL the caller gives takes the default one's place.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BaseRule {
    /// How many characters of the URL template it replaces.
    #[serde(default, rename = "base", skip_serializing_if = "Option::is_none")]
    pub at: Option<usize>,
    /// `origin` when it contributes only its origin.
    #[serde(default, rename = "baseMode", skip_serializing_if = "Option::is_none")]
    pub mode: Option<String>,
    /// True when it is used as given, trailing slashes and all.
    #[serde(
        default,
        rename = "baseKeepsSlash",
        skip_serializing_if = "Option::is_none"
    )]
    pub keeps_slash: Option<bool>,
    /// The ending it loses: `/v1` for a provider whose paths start with it.
    #[serde(default, rename = "baseDrops", skip_serializing_if = "Option::is_none")]
    pub drops: Option<String>,
    /// The placeholder of the URL template that it may have as well.
    #[serde(default, rename = "baseFills", skip_serializing_if = "Option::is_none")]
    pub fills: Option<String>,
}

/// What a client option changes in a request once it is given.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OptionRule {
    /// The option's JavaScript name.
    pub name: String,
    /// For an option that is a base URL of its own.
    #[serde(flatten)]
    pub base: BaseRule,
    /// Headers it sets; `{option}` in the value stands for the option.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub headers: Vec<OptionHeader>,
    /// Headers that are not sent when it is given.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub drops: Vec<String>,
}

/// A header a client option sets.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OptionHeader {
    pub name: String,
    pub value: String,
}

/// A field sent under another name, unless the request gives that one too:
/// `next_cursor` as `after_cursor`, or with `key` as the object it stands
/// for, `image_file_id: "f"` as `image: {file_id: "f"}`.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RenameSlot {
    pub field: String,
    pub to: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub key: Option<String>,
    /// The field is a list, sent as a list of such objects.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub each: Option<bool>,
}

/// The value of a field the request leaves out.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DefaultSlot {
    pub name: String,
    pub value: Value,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub when: Option<When>,
}

/// A condition on the request: the value at `path` is truthy as JavaScript
/// reads it, or, with `equals`, is exactly that value. A path step into a
/// list is an index: `["fields", "0"]` holds when the list has a first item.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct When {
    pub path: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub equals: Option<Value>,
    /// Holds for text that starts with this.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub prefix: Option<String>,
    /// Does not hold for this value.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub not: Option<Value>,
    /// Asks this of the value, not whether it is truthy.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub is: Option<Presence>,
    /// It holds as well when this one does.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub or: Option<Box<When>>,
}

/// What a condition may ask of a value besides its truth.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Presence {
    /// `value !== undefined`
    Given,
    /// `value === undefined`
    Absent,
    /// `value?.length > 0`
    Filled,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QuerySlot {
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub path: Option<Vec<String>>,
    /// How a list is written: `repeat` (one pair per item), `csv` (its items
    /// joined by commas, an empty list left out), `bareCsv` (the comma itself
    /// not encoded, empty items left out), `text` (`String(list)`), `json` or
    /// `brackets` (`name[]=item`); `deep` for an object sent as one pair per
    /// key, `metadata[key]=value`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub array: Option<String>,
    /// Sent even when the value is absent, as the text `undefined`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub always: Option<bool>,
    /// A `null` goes out as the text `null`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sends_null: Option<bool>,
    /// A `null` in a list is left out.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub drops_nulls: Option<bool>,
    /// An empty text or list is left out.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub skip_empty: Option<bool>,
    /// A constant; `{credential}` is filled in.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub value: Option<String>,
    /// Sent only when this holds.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub when: Option<When>,
    /// Sent only when the positional parameter of this name is not given: a
    /// list's filters, where the same endpoint also reads one item by id.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub without: Option<String>,
    /// The path of a list of `{field, op, value}` comparisons, one pair
    /// each: `field=value` for `=`, the key `field` + `op` otherwise.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub comparisons: Option<Vec<String>>,
    /// What is sent when the request leaves the field out.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub default: Option<Value>,
    /// `flag`: a boolean is sent as `1` or `0`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub map: Option<String>,
}

/// Every request property no other slot consumed goes to the query string.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QueryRest {
    #[serde(default)]
    pub from: Vec<String>,
    /// The field that is the whole query when it holds an object.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub own: Option<String>,
    /// Without such an object, nothing is sent.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub own_only: bool,
    /// `start` or `end`, relative to the listed slots.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub position: Option<String>,
    /// How lists are written, as in a slot.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub array: Option<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub skip: Vec<String>,
    /// Sent only when the positional parameter of this name is not given.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub without: Option<String>,
    /// A `null` goes out as the text `null`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sends_null: Option<bool>,
    /// A `null` in a list is left out.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub drops_nulls: Option<bool>,
    /// An empty text or list is left out.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub skip_empty: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HeaderSlot {
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub value: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub path: Option<Vec<String>>,
    /// Sent only when the request has a body.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub if_body: Option<bool>,
    /// Sent only when this holds.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub when: Option<When>,
    /// The request, or a part of it, as JSON text.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub json: Option<JsonHeader>,
    /// Sent only when a `fetch` body goes out as JSON.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub if_json: Option<bool>,
    /// What stands in for a field that is left out.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub default: Option<String>,
    /// Sent as the text `undefined` when the field is left out.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub always: Option<bool>,
    /// A `null` goes out as the text `null`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sends_null: Option<bool>,
}

/// Which part of the request a JSON header carries.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct JsonHeader {
    #[serde(default)]
    pub from: Vec<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub omit: Vec<String>,
    /// Every character from U+007F up is written `\uXXXX`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub escapes: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BodySpec {
    /// `json`, `text`, `bytes`, `multipart`, `form`, `const`, or `fetch`: a
    /// string as text, a file as bytes, anything else as JSON.
    pub kind: String,
    /// Sent only when this holds.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub when: Option<When>,
    /// What is sent when `when` does not hold; nothing without it.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub otherwise: Option<Box<BodySpec>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub from: Option<Vec<String>>,
    /// What an absent request sends: `none`, or `own`, the fields of `pre`
    /// and `post` alone.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub absent: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub omit: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pick: Option<Vec<String>>,
    /// Defaults the request may override, written first.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pre: Option<serde_json::Map<String, Value>>,
    /// Constants that override the request, written last.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub post: Option<serde_json::Map<String, Value>>,
    /// `none` when an object left empty sends no body at all.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub empty: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub parts: Option<Vec<PartSlot>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub text: Option<String>,
    /// The fields of a `form` body, in order; on a `json` body, the object
    /// written field by field.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub fields: Option<Vec<FormField>>,
    /// The key a `json` body is sent under: `{ request: body }`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub wrap: Option<String>,
    /// What is sent when the request has no field at `from`: the request
    /// itself.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub or_self: Option<OrSelf>,
    /// `attach` when a `json` body that holds a file is sent as a form: a
    /// part per field, and a file inside a field by reference, `attach://…`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub files: Option<String>,
    /// The request's own fields as parts of a `multipart` body, beside the
    /// ones `parts` names.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rest: Option<RestParts>,
}

/// The request itself as a body, less some of its fields.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OrSelf {
    #[serde(default)]
    pub omit: Vec<String>,
}

/// Every request field no named part and no other slot took, as form parts
/// in the order the request gives them.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RestParts {
    /// `start` or `end`, relative to the named parts.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub position: Option<String>,
    /// Fields whose list is one part per item; other lists are JSON text.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub each: Vec<String>,
    /// Every list is one part per item.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub every_list: Option<bool>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub skip: Vec<String>,
}

/// One field of an `application/x-www-form-urlencoded` body.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FormField {
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub path: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub value: Option<String>,
    /// A factory option, by its JavaScript name.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub option: Option<String>,
    /// Sent as the text `undefined` when the request leaves it out.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub always: Option<bool>,
    /// Sent only when this holds.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub when: Option<When>,
    /// True for the place of the request's own fields, each under its name.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub spread: Option<bool>,
    /// The fields of a `json` body's field that is an object of its own.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub fields: Option<Vec<FormField>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PartSlot {
    pub name: String,
    /// Sent only when this holds.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub when: Option<When>,
    /// Sent as the text `undefined` when the request leaves it out.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub always: Option<bool>,
    /// A `null` goes out as the text `null`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sends_null: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub path: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub value: Option<String>,
    /// One part per array item.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub each: Option<bool>,
    /// Array items go under `name[]`, a single value under `name`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub brackets: Option<bool>,
    /// `for (const item of value)`: a text is sent one character at a time.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub iterates: Option<bool>,
    /// `new Blob([value])`: text is sent as a file of that text, and a
    /// missing value as one that holds the word `undefined`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub wraps: Option<bool>,
    /// Objects and lists are sent as JSON text, not as `String(value)`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub json: Option<bool>,
    /// So is everything else: a text goes out in quotes.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub json_always: Option<bool>,
    /// Lists alone are.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub json_list: Option<bool>,
    /// What joins the items of a list into one text.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub join: Option<String>,
    /// Where an item of the list holds its file.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub item: Option<Vec<String>>,
    /// How a file part is named, when not after the file itself.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub filename: Option<FilenameRule>,
    /// The media type a file part is sent as, when not the file's own.
    #[serde(default, rename = "type", skip_serializing_if = "Option::is_none")]
    pub media_type: Option<MediaTypeRule>,
    /// What is sent when the request leaves the field out.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub default: Option<Value>,
}

/// The filename of a multipart file part: the request field at `path` when
/// it is given, else the file's own name when `keep` is set, else
/// `default`, else the file's own name.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FilenameRule {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub path: Option<Vec<String>>,
    /// A `null` there names the file `null`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sends_null: Option<bool>,
    /// The field of the list item that names its file.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub item: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub default: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub keep: Option<bool>,
}

/// The media type of a file part: the request field at `path` when it is
/// given, else the file's own when `keep` is set, else the one `types` has
/// for the extension of the name at `extensionOf`, else `default`.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MediaTypeRule {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub path: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub keep: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub extension_of: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "IndexMap::is_empty")]
    pub types: IndexMap<String, String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub default: Option<String>,
}

/// A request whose answer is read as `ok` instead of the endpoint's own.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResponseCase {
    pub when: When,
    /// `json` or `text`.
    pub ok: String,
}

/// How one endpoint's answer becomes its result.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResponseSpec {
    /// `json`, `text`, `bytes`, `void` or `sse`.
    pub ok: String,
    /// The hand-written reader of the answer, where these rules do not reach
    /// (see `readers`); only the error profile is used with one.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reader: Option<String>,
    /// For `bytes`: the JavaScript type the TypeScript endpoint returns
    /// (`ArrayBuffer`, `Uint8Array`, `Buffer`, `Response`), for the
    /// generated JavaScript bindings.
    #[serde(default, rename = "as", skip_serializing_if = "Option::is_none")]
    pub bytes_as: Option<String>,
    /// The field of the JSON answer that is the result.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub unwrap: Option<Vec<String>>,
    /// True when an answer without that field is itself the result.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub unwrap_fallback: Option<bool>,
    /// Fields of the answer that name one thing: when the first that is given
    /// holds a value, the ones left out get it too.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub twins: Vec<Vec<String>>,
    /// True when a JSON answer that is not an object is an error.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub object: Option<bool>,
    /// True when a `void` endpoint still reads its answer as JSON.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub parse: Option<bool>,
    /// True when a `text` answer loses its surrounding whitespace.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub trim: Option<bool>,
    /// A 2xx answer that is not JSON: `error` (the default) or `text`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub invalid: Option<String>,
    /// A 2xx answer with no body: `error` (the default), `undefined`,
    /// `null`, `object`, `array` or `string`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub empty: Option<String>,
    /// What an answer with status 204 gives, by the same names, where any
    /// other empty answer is an error.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub no_content: Option<String>,
    /// The request field that, when `true`, turns the answer into a stream.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub stream: Option<StreamSpec>,
    /// Requests that are answered in another form: the first case that
    /// holds replaces `ok`.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub cases: Vec<ResponseCase>,
    /// The function of the provider's `code` that makes the error of a 2xx
    /// JSON answer that is a failure all the same, and gives nothing for the
    /// others.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub fails: Option<FunctionId>,
    /// Index into the provider's `errorProfiles`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub errors: Option<usize>,
}

/// When and how an endpoint streams server-sent events.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StreamSpec {
    /// The request field that asks for a stream: with `true`, or with any
    /// truthy value when `truthy` is set.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub when: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub truthy: Option<bool>,
    /// True when an answer typed `text/event-stream` is what makes a stream.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sniff: Option<bool>,
    /// `json` when each `data:` line is parsed, `raw` when kept as text;
    /// `event` when an item is the event itself, `{event, data}`.
    pub data: String,
    /// True when every `data:` line is an item, whatever event it is in.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub lines: Option<bool>,
    /// True when an item that is not JSON ends the stream with an error
    /// instead of being passed over.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub strict: Option<bool>,
    /// True when an item that is not JSON is yielded as
    /// `{"type": "raw", "data": "…"}`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub wraps: Option<bool>,
    /// True when JSON that is no object is passed over.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub objects: Option<bool>,
    /// The function of the provider's `code` that makes the error of an event
    /// that reports one, and gives nothing for the others.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub fails: Option<FunctionId>,
    /// The `data:` payload that ends the stream, e.g. `[DONE]`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub done: Option<String>,
    /// True when the stream goes on after it.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub goes_on: Option<bool>,
    /// True when the terminator itself is yielded as the last item.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub keep_done: Option<bool>,
    /// The event whose name ends the stream, itself not yielded.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub stop_event: Option<String>,
    /// An item yielded once the stream has ended.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub done_item: Option<Value>,
}

/// How the answers of some of a provider's endpoints become errors.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ErrorProfile {
    /// The JavaScript class name, e.g. `OpenAiError`.
    pub name: String,
    /// The function of the provider's `code` that makes the error of an
    /// answer that is no 2xx.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub failure: Option<FunctionId>,
    /// A 2xx answer that should have been JSON and is not.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub invalid: Option<ErrorRecord>,
    /// A 2xx answer that should have been JSON and has no body.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub invalid_empty: Option<ErrorRecord>,
    /// A 2xx JSON answer that should have been an object and is not.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub not_object: Option<ErrorRecord>,
}

/// The error one kind of answer produces.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ErrorRecord {
    /// `{status}`, `{text}` and `{parse}`, what V8 says of a text that is no
    /// JSON, are filled in.
    pub message: String,
    /// A fixed status; the answer's own when absent.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub status: Option<u16>,
    /// True when the error carries no status at all (a rethrown parse error).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub bare: Option<bool>,
    /// What `body` holds: `json`, `text`, `null` or `absent`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub body: Option<String>,
    /// Overrides the profile's class name (a rethrown `SyntaxError`).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    /// Properties only some errors have (`type`).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub set: Option<serde_json::Map<String, Value>>,
}
