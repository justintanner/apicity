//! Emit the WebSocket sessions as Rust: a method of the client for every
//! endpoint that is one, and what the package exports under `/realtime`.

use apicity_core::session::feed::{feed_of, Feed};
use apicity_core::session::{kind_of, kinds_for, Kind};
use apicity_core::spec::EndpointSpec;

use crate::model;
use crate::names::{rust_ident, Names};

/// An option of a session: its name, and what there is to say of it.
type Option_ = (&'static str, &'static str);

/// What every session takes.
const COMMON: [Option_; 2] = [
    ("headers", "more headers for the handshake"),
    (
        "timeout",
        "milliseconds of silence until the socket is open; 15000 unless given, 0 for no limit",
    ),
];

const CALL_OR_MODEL: [Option_; 2] = [
    ("callId", "the call to join"),
    ("model", "or the model to talk to"),
];

/// The options only this kind of session takes.
fn own_options(kind: &Kind) -> &'static [Option_] {
    match kind.name {
        "openai-realtime" | "xai-realtime" => &CALL_OR_MODEL,
        "xai-stt" => &[(
            "params",
            "an object: `model`, `sample_rate`, `keyterm` and so on",
        )],
        "alibaba-realtime" | "alibaba-live" => {
            &[("params", "an object with the `model`; required")]
        }
        "elevenlabs-stt" => &[(
            "params",
            "an object with the `model_id`, and `audio_format`, `keyterms` and so on; required",
        )],
        _ => &[],
    }
}

/// Who calls, and where: what a client knows, and a package's own function
/// has to be told.
fn target_options(kind: &Kind) -> &'static [Option_] {
    const BASE: Option_ = ("baseURL", "the provider's own unless given");
    match kind.name {
        "alibaba-live" => &[
            ("apiKey", "required"),
            ("baseURL", "a Model Studio workspace URL; required"),
        ],
        "elevenlabs-convai" => &[("clientSecret", "required"), BASE],
        "google-bidi" => &[
            ("location", "such as `us` or `us-central1`; required"),
            ("apiKey", "the key"),
            ("oauthToken", "or the token"),
            BASE,
        ],
        _ => &[("apiKey", "required"), BASE],
    }
}

fn feed_options(feed: Feed) -> &'static [Option_] {
    match feed {
        Feed::FireworksTranscription => &[
            ("language", "the language spoken"),
            ("prompt", "what to go by"),
            ("temperature", "from 0 to 1"),
            ("response_format", "such as `verbose_json`"),
            ("timestamp_granularities", "a list of `word` and `segment`"),
            ("baseURL", "another place than the client's"),
        ],
        Feed::XaiRealtime => &[
            ("model", "the voice agent to talk to"),
            ("token", "a client secret to use in place of the key"),
        ],
    }
}

fn option_docs(options: impl IntoIterator<Item = Option_>, pad: &str) -> String {
    let lines = options
        .into_iter()
        .map(|(name, about)| format!("{pad}/// - `{name}`: {about}\n"));
    format!(
        "{pad}///\n{pad}/// The options:\n{}",
        lines.collect::<String>()
    )
}

/// What a session's connection does beyond sending events and hearing them.
fn talents(kind: &Kind) -> &'static str {
    match (kind.takes_audio(), kind.commits()) {
        (false, _) => "",
        (true, false) => " Audio goes out with `send_audio`.",
        (true, true) => " Audio goes out with `send_audio`, and `commit` ends it.",
    }
}

/// How one session is opened by a method: what its docs add to the
/// endpoint's, the method of the client that does it, and what that returns.
fn opening(name: &str) -> (String, &'static str, &'static str) {
    if let Some(kind) = kind_of(name) {
        let docs = format!("    /// Opens a WebSocket session.{}\n", talents(kind));
        let options = own_options(kind).iter().chain(&COMMON).copied();
        return (
            docs + &option_docs(options, "    "),
            "connect",
            "Connection",
        );
    }
    let feed = feed_of(name).unwrap_or_else(|| panic!("no session is called {name}"));
    let (about, open, returns) = match feed {
        Feed::FireworksTranscription => (
            "Opens a WebSocket that turns audio into text while it is spoken.",
            "transcribe",
            "Transcription",
        ),
        Feed::XaiRealtime => (
            "Opens a WebSocket session with a voice agent.",
            "converse",
            "Connection",
        ),
    };
    let docs = format!(
        "    /// {about}\n{}",
        option_docs(feed_options(feed).iter().copied(), "    ")
    );
    (docs, open, returns)
}

/// The method that opens the session `endpoint` is; `docs` are what is said
/// of every endpoint.
pub fn session_method(
    endpoint: &EndpointSpec,
    docs: &str,
    index: usize,
    name: &str,
    client: &str,
) -> String {
    let session = endpoint.session.as_deref().unwrap_or_default();
    let (more, open, returns) = opening(session);
    let mut names = Names::with_reserved(&["self", "options"]);
    let placed = model::signature(endpoint)
        .positional
        .into_iter()
        .map(|entry| {
            let name = names.unique(&rust_ident(&entry.param));
            (
                format!("{name}: &str, "),
                format!("({:?}, Some({name}))", entry.param),
            )
        });
    let (parameters, positional): (Vec<String>, Vec<String>) = placed.unzip();
    format!(
        "{docs}    ///\n{more}    pub fn {name}(&self, {}options: impl Into<Option<Value>>) -> Result<{returns}> {{\n        \
         {client}.{open}(client::at({index}, {:?}, {:?}), client::given(&[{}], options.into()))\n    }}\n",
        parameters.concat(),
        endpoint.method,
        endpoint.dot_path,
        positional.join(", "),
    )
}

/// The function of the package that opens a session without a client.
fn connect_function(kind: &Kind) -> String {
    let options = target_options(kind)
        .iter()
        .chain(own_options(kind))
        .chain(&COMMON);
    format!(
        "\n/// What `{}` of the package does: open a WebSocket session without a\n/// client.{}\n{}pub fn {}(options: impl Into<Value>) -> Result<Connection> {{\n    \
         client::session({:?}, &options.into())\n}}\n",
        kind.connect,
        talents(kind),
        option_docs(options.copied(), ""),
        rust_ident(kind.connect),
        kind.name,
    )
}

/// The parameter for one option of a function that says where a socket is,
/// and the value it has among the options.
fn place_parameter(option: &str) -> (String, String) {
    let name = rust_ident(option);
    let (kind, value) = match option {
        "location" => ("&str", format!("Some({name}.into())")),
        "params" => ("impl Into<Option<Value>>", format!("{name}.into()")),
        _ => ("Option<&str>", format!("{name}.map(Value::from)")),
    };
    (format!("{name}: {kind}"), format!("({option:?}, {value})"))
}

/// The function of the package that says where a session's socket is.
fn locate_function(kind: &Kind) -> String {
    let Some((locate, options)) = kind.locate else {
        return String::new();
    };
    let (parameters, values): (Vec<String>, Vec<String>) =
        options.iter().map(|option| place_parameter(option)).unzip();
    format!(
        "\n/// Where the socket of [`{}`] is: `{locate}` of the package.\npub fn {}({}) -> Result<String> {{\n    \
         client::socket_url({:?}, [{}])\n}}\n",
        rust_ident(kind.connect),
        rust_ident(locate),
        parameters.join(", "),
        kind.name,
        values.join(", "),
    )
}

/// What only ElevenLabs exports beside its sessions.
const SAMPLE_RATE: &str = "\n/// The sample rate that an audio format such as `pcm_24000` names, or\n/// 16000: `elevenLabsSpeechToTextRealtimeSampleRate` of the package.\npub fn eleven_labs_speech_to_text_realtime_sample_rate(audio_format: Option<&str>) -> f64 {\n    client::sample_rate(audio_format)\n}\n";

/// The functions of a package's sessions.
pub fn functions(provider: &str) -> String {
    let each = |kind: &'static Kind| {
        let rate = if kind.name == "elevenlabs-stt" {
            SAMPLE_RATE
        } else {
            ""
        };
        connect_function(kind) + &locate_function(kind) + rate
    };
    kinds_for(provider).map(each).collect()
}
