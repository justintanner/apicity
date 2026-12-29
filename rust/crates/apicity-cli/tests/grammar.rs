//! Tier 3, differential: command lines nobody thought of. A generator puts
//! the words of the grammar together at random, always the same way, so the
//! two parsers are compared where no hand-written case looks.
//!
//! No call can get through: there is no server, and both CLIs run in the
//! network jail.

mod common;

use apicity_core::EndpointSpec;
use common::dice::Dice;
use common::oracle::assert_same_batched;
use common::vectors::with_credentials;
use common::{require_network_jail, Case};

/// Words every JavaScript object seems to have a member for, and text that
/// is hard to split, quote or print.
const TRAPS: [&str; 18] = [
    "constructor",
    "toString",
    "__proto__",
    "hasOwnProperty",
    "valueOf",
    "--constructor",
    "--__proto__",
    "--toString=1",
    "--",
    "-",
    "-x",
    "--=x",
    "=",
    "",
    " ",
    "é😀",
    "a|b\nc",
    "\u{FEFF}--json",
];

const COMMANDS: [&str; 24] = [
    "commands",
    "providers",
    "describe",
    "frontier",
    "skill",
    "help",
    "version",
    "--help",
    "-h",
    "--version",
    "har",
    "setup",
    "openai",
    "kie",
    "s3",
    "telegram",
    "openligadb",
    "nobody",
    "cost",
    "plugin",
    "commands",
    "describe",
    "frontier",
    "providers",
];

const BUILTIN_WORDS: [&str; 62] = [
    "--json",
    "--quiet",
    "--verbose",
    "--help",
    "-h",
    "--version",
    "--method",
    "--provider",
    "--provider=openai",
    "--provider=",
    "--provider=nobody",
    "--method=get",
    "--method=POST",
    "--method=",
    "--type",
    "--capture-har",
    "--capture-har=all",
    "--capture-har=none",
    "all",
    "failures",
    "--env-file",
    "--env-file=nowhere",
    "--env-file=",
    "--op-vault",
    "--op-token",
    "--op-service-token=x",
    "--otp",
    "--timeout",
    "--base-url",
    "--output-dir",
    "--data",
    "--data-file",
    "--paygate-secret-file",
    "--json=1",
    "--quiet=0",
    "--remove",
    "--no-verify",
    "--since",
    "openai",
    "kie",
    "fal",
    "openligadb",
    "image",
    "video",
    "music",
    "speech",
    "tts",
    "v1.models",
    "v1.chat.completions",
    "v1.files",
    "v1.nope",
    "GET",
    "post",
    "DELETE",
    "0",
    "install",
    "list",
    "show",
    "output",
    "environment",
    "exit-codes",
    "agents",
];

/// Words after a command, now and then one of the traps.
fn tail(dice: &mut Dice, words: &[&str], longest: usize) -> Vec<String> {
    let count = dice.roll(longest + 1);
    (0..count)
        .map(|_| match dice.one_in(9) {
            true => dice.pick(&TRAPS).to_string(),
            false => dice.pick(words).to_string(),
        })
        .collect()
}

#[test]
fn commands_with_random_words_answer_the_same() {
    let mut dice = Dice::new(0x00A9_1C17);
    let mut cases = Vec::new();
    for _ in 0..3_000 {
        let command = if dice.one_in(12) {
            dice.pick(&TRAPS)
        } else {
            dice.pick(&COMMANDS)
        };
        let mut args = vec![command.to_string()];
        args.extend(tail(&mut dice, &BUILTIN_WORDS, 5));
        cases.push(Case {
            args,
            tty: dice.one_in(3),
            ..Case::default()
        });
    }
    assert_same_batched("random commands", cases);
}

/// One endpoint of each kind of call shape, whose package checks nothing
/// before it sends.
const ENDPOINTS: [(&str, &str, &str); 24] = [
    ("openai", "POST", "v1.chat.completions"),
    ("openai", "GET", "v1.chat.completions"),
    ("openai", "GET", "v1.models"),
    ("openai", "GET", "v1.batches"),
    ("openai", "GET", "v1.vectorStores.files"),
    ("openai", "POST", "v1.vectorStores.search"),
    ("openai", "POST", "v1.realtime.calls.hangup"),
    ("anthropic", "POST", "v1.files"),
    ("anthropic", "POST", "v1.skills.create"),
    ("anthropic", "POST", "v1.skills.versions.create"),
    ("anthropic", "GET", "v1.skills.versions.list"),
    ("alibaba", "GET", "api.v1.tasks"),
    ("alibaba", "GET", "compatibleMode.v1.models"),
    ("b2", "PUT", "buckets.create"),
    ("s3", "GET", "buckets.listDirectory"),
    ("s3", "GET", "buckets.createSession"),
    ("kie", "GET", "api.v1.suno.recovery.recordInfo"),
    ("thesportsdb", "GET", "v1.lookupplayer"),
    ("thesportsdb", "GET", "v1.allCountries"),
    ("x", "GET", "v2.media.upload"),
    ("xai", "POST", "v1.files"),
    ("xai", "GET", "v1.imageGenerationModels"),
    (
        "xai",
        "GET",
        "managementApi.v1.collections.documents.batchGet",
    ),
    ("binance", "GET", "api.v3.klines"),
];

/// Not among them, since the two command lines are known to differ on them:
/// a number beyond a double, which JavaScript reads as `Infinity`, and a
/// member named `__proto__`, which its request hash leaves out.
const BODIES: [&str; 23] = [
    "{}",
    "{\"model\":\"m\"}",
    "{\"model\":",
    "[]",
    "[1]",
    "\"text\"",
    "5",
    "null",
    "true",
    "",
    " ",
    "-",
    "{\"a\":1,\"a\":2}",
    "{\"10\":1,\"2\":2,\"x\":3}",
    "{\"file\":{\"$file\":\"a.txt\"}}",
    "{\"file\":\"a.txt\",\"purpose\":\"x\"}",
    "{\"files\":[{\"$file\":\"a.txt\"}]}",
    "{\"display_title\":\"x\",\"files\":[]}",
    "{\"file_ids\":[\"a\",\"b\"]}",
    "{\"fileIds\":[\"a\"],\"file_ids\":[\"b\"]}",
    "{\"media_id\":\"7\",\"mediaId\":\"7\"}",
    "{\"mediaId\":7}",
    "{'a':1}",
];

const ENDPOINT_WORDS: [&str; 34] = [
    "--json",
    "--quiet",
    "--help",
    "-h",
    "--version",
    "--data",
    "--data-file",
    "--data-file=body.json",
    "--data-file=nowhere",
    "--data-file=-",
    "--method",
    "--method=GET",
    "--method=post",
    "--method=",
    "--capture-har=none",
    "--env-file=keys.env",
    "--env-file=nowhere",
    "--timeout=30000",
    "--timeout=soon",
    "--timeout=-1",
    "--timeout=",
    "--otp=x",
    "--paygate-secret-file=secret",
    "--paygate-secret-file=nowhere",
    "--paygate-secret-file=empty",
    "--output-dir=out",
    "--base-url=http://127.0.0.1:9",
    "--base-url=nonsense",
    "--model=m",
    "--limit=5",
    "--x",
    "word",
    "GET",
    "some-id",
];

/// The flags an endpoint's own parameters have, under every name.
fn own_flags(endpoint: &EndpointSpec) -> Vec<String> {
    let Some(shape) = &endpoint.call_shape else {
        return Vec::new();
    };
    let positional = shape.positional.iter().flat_map(|entry| {
        [
            Some(&entry.placeholder),
            Some(&entry.param),
            entry.alias.as_ref(),
        ]
    });
    let fields = shape
        .fields
        .iter()
        .flat_map(|entry| [Some(&entry.placeholder), Some(&entry.property)]);
    let arguments = shape
        .arguments
        .iter()
        .flatten()
        .flat_map(|entry| [Some(&entry.param), entry.alias.as_ref()]);
    let supplied = shape.injected.iter().chain(&shape.derived).map(Some);
    let names = positional.chain(fields).chain(arguments).chain(supplied);
    names.flatten().map(|name| format!("--{name}")).collect()
}

/// The words of one call. Most calls name what the endpoint needs, so not
/// every one ends at the first missing flag.
fn call_words(dice: &mut Dice, endpoint: &EndpointSpec) -> Vec<String> {
    let mut words = Vec::new();
    for flag in own_flags(endpoint) {
        match dice.roll(6) {
            0 | 1 => words.push(format!("{flag}=some-id")),
            2 => words.extend([flag, "some id".to_string()]),
            3 => words.push(format!("{flag}={}", dice.pick(&TRAPS))),
            _ => {}
        }
    }
    if !dice.one_in(3) {
        words.push(format!("--data={}", dice.pick(&BODIES)));
    }
    for word in tail(dice, &ENDPOINT_WORDS, 3) {
        let place = dice.roll(words.len() + 1);
        words.insert(place, word);
    }
    words
}

/// Whether the two command lines are known to answer the call differently.
/// TheSportsDB's package puts the key into a URL and names the URL when it is
/// none, where Rust hides the key; and a list for a request has a method
/// `filter`, which the package takes for the field.
fn is_known(dot_path: &str, args: &[String], bodies: [&str; 2]) -> bool {
    let is_given = |word: &str| args.iter().any(|arg| arg == word);
    let data = args.iter().filter_map(|arg| arg.strip_prefix("--data="));
    let is_list = data.chain(bodies).any(|body| body.starts_with('['));
    let shows_key = args[0] == "thesportsdb" && is_given("--base-url=nonsense");
    shows_key || (dot_path == "v1.vectorStores.files" && is_list)
}

#[test]
fn calls_with_random_words_answer_the_same() {
    require_network_jail();
    let mut dice = Dice::new(0x00CA_11ED);
    let mut cases = Vec::new();
    for turn in 0..4_800 {
        let (provider, method, dot_path) = ENDPOINTS[turn % ENDPOINTS.len()];
        let (_, endpoint) = apicity_spec::endpoint(provider, method, dot_path)
            .unwrap_or_else(|| panic!("{provider} {method} {dot_path} is in the spec"));
        let mut args = vec![provider.to_string(), dot_path.to_string()];
        if !dice.one_in(6) {
            args.push(format!("--method={method}"));
        }
        args.extend(call_words(&mut dice, endpoint));
        let (piped, filed) = (dice.pick(&BODIES), dice.pick(&BODIES));
        if is_known(dot_path, &args, [piped, filed]) {
            continue;
        }
        let case = Case {
            args,
            tty: dice.one_in(4),
            ..Case::default()
        }
        .stdin(piped)
        .file("work/a.txt", "file text")
        .file("work/body.json", filed)
        .file("work/secret", "hush\n")
        .file("work/empty", " \n")
        .file(
            "work/keys.env",
            "OPENAI_API_KEY=sk-from-file\n# x\nXAI_API_KEY='a b'\n",
        );
        let has_key = !dice.one_in(5);
        cases.push(if has_key {
            with_credentials(case, provider)
        } else {
            case
        });
    }
    assert_same_batched("random calls", cases);
}
