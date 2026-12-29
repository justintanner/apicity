//! Tier 3, differential: where a call's credentials come from. The process
//! environment, an env file, `op://` references and the vault convention, in
//! every order of precedence, and every way each can fail. The key a call
//! ends up with is what the local server receives in its headers.

mod common;

use std::fs;
use std::os::unix::fs::PermissionsExt;
use std::path::Path;
use std::slice::from_ref;

use common::calls::{assert_same_calls, judge, run_call, to_server, Call};
use common::fake_op::{with_failing_op, with_op};
use common::server::{Answer, Server};
use common::sweep::assert_same_sweep;
use common::vectors::{
    calls_from, can_stream, command_with_key, first_of_each_provider, stream_answer, with_stream,
};
use common::{case, line, Case, Cli};
use serde_json::Value;

/// A provider key no provider ever issued.
const FAKE: &str = "test-key";
const DEFAULT_ENV_FILE: &str = "home/.config/apicity/.env";
const REFERENCE: &str = "op://work/OpenAI/key";
const ITEMS: &str =
    r#"[{"id":"1","title":"OPENAI_API_KEY"},{"title":"FAL_API_KEY"},{"title":7},null,"x"]"#;

fn openai() -> Case {
    to_server(line("openai v1.models --method GET"))
}

fn answered(cases: Vec<Case>) -> Vec<Call> {
    cases
        .into_iter()
        .map(|case| Call::new(case, Answer::json(r#"{"ok":1}"#)))
        .collect()
}

#[test]
fn a_literal_is_found_the_same() {
    let from_file = |content: &str| {
        openai()
            .file("work/keys.env", content)
            .arg("--env-file")
            .arg("keys.env")
    };
    assert_same_calls(
        "a literal credential",
        answered(vec![
            openai(),
            openai().tty(),
            openai().env("OPENAI_API_KEY", "process"),
            openai().env("OPENAI_API_KEY", ""),
            openai().env("OPENAI_API_KEY", " spaced "),
            from_file("OPENAI_API_KEY=file\n"),
            from_file("OPENAI_API_KEY=file\n").env("OPENAI_API_KEY", "process"),
            from_file("OPENAI_API_KEY=file\n").env("OPENAI_API_KEY", ""),
            from_file("# comment\r\n\r\n  OPENAI_API_KEY = \"quoted value\"  \r\nOTHER=1"),
            from_file("OPENAI_API_KEY='single'\n"),
            from_file("OPENAI_API_KEY='mixed\"\n"),
            from_file("OPENAI_API_KEY=\"\n"),
            from_file("OPENAI_API_KEY=a=b=c # not a comment\n"),
            from_file("OPENAI_API_KEY=first\nOPENAI_API_KEY=second\n"),
            from_file("OPENAI_API_KEY=\nOPENAI_API_KEY=second\n"),
            from_file("export OPENAI_API_KEY=exported\n"),
            from_file("=x\nnoequals\nOPENAI_API_KEY\n"),
            from_file(""),
            from_file("\u{feff}OPENAI_API_KEY=marked\n"),
            openai().file(DEFAULT_ENV_FILE, "OPENAI_API_KEY=default\n"),
            openai()
                .file(DEFAULT_ENV_FILE, "OPENAI_API_KEY=default\n")
                .file("work/named", "OPENAI_API_KEY=named\n")
                .env("APICITY_ENV_FILE", "named"),
            openai()
                .file("work/named", "OPENAI_API_KEY=named\n")
                .file("work/flag", "OPENAI_API_KEY=flag\n")
                .env("APICITY_ENV_FILE", "{sandbox}/work/named")
                .arg("--env-file")
                .arg("{sandbox}/work/flag"),
            openai()
                .file(DEFAULT_ENV_FILE, "OPENAI_API_KEY=default\n")
                .env("APICITY_ENV_FILE", ""),
            openai()
                .file(DEFAULT_ENV_FILE, "OPENAI_API_KEY=default\n")
                .arg("--env-file")
                .arg(""),
            // A setting other than the credential comes from the file too.
            to_server(line("flow2api v1.models --method GET"))
                .file(DEFAULT_ENV_FILE, "FLOW2API_API_KEY=k\n"),
            line("flow2api v1.models --method GET").file(
                DEFAULT_ENV_FILE,
                "FLOW2API_API_KEY=k\nFLOW2API_BASE_URL={server}/base\n",
            ),
            line("flow2api v1.models --method GET").env("FLOW2API_API_KEY", "k"),
        ]),
    );
}

#[test]
fn an_env_file_that_cannot_be_read_ends_the_same() {
    let locked = |root: &Path| {
        let path = root.join("home/.config/apicity/.env");
        fs::set_permissions(path, fs::Permissions::from_mode(0o000)).expect("a settable mode");
    };
    assert_same_calls(
        "an unreadable env file",
        answered(vec![
            openai().arg("--env-file").arg("missing"),
            openai().arg("--env-file").arg("missing").tty(),
            openai().arg("--env-file").arg("."),
            openai().env("APICITY_ENV_FILE", "missing"),
            openai()
                .file("work/plain", "x")
                .env("APICITY_ENV_FILE", "plain/below"),
            openai()
                .file(DEFAULT_ENV_FILE, "OPENAI_API_KEY=x")
                .arrange(locked),
            openai()
                .file(DEFAULT_ENV_FILE, "OPENAI_API_KEY=x")
                .arrange(locked)
                .tty(),
            openai().file("home/.config/apicity/.env/x", ""),
            // A provider that needs no credential still reads the file.
            to_server(line("binance api.v3.time"))
                .arg("--env-file")
                .arg("missing"),
            to_server(line("binance api.v3.time")),
        ]),
    );
}

#[test]
fn a_reference_is_resolved_the_same() {
    let in_file = |content: &str| openai().file(DEFAULT_ENV_FILE, content);
    let process = || openai().env("OPENAI_API_KEY", REFERENCE);
    let s3 = "S3_ACCESS_KEY_ID=op://v/s3/id\nS3_SECRET_ACCESS_KEY=op://v/s3/secret\n\
              S3_REGION=op://v/s3/region\nS3_ENDPOINT={server}\nOTHER=op://v/other/x\n";
    assert_same_calls(
        "an op:// reference",
        answered(vec![
            with_op(process(), ITEMS),
            with_op(process(), ITEMS)
                .arg("--op-token")
                .arg("ops_literal"),
            with_op(in_file(&format!("OPENAI_API_KEY={REFERENCE}\n")), ITEMS),
            with_op(
                in_file("OPENAI_API_KEY=op://file/x/y\n").env("OPENAI_API_KEY", REFERENCE),
                ITEMS,
            ),
            with_op(
                in_file("OPENAI_API_KEY=literal\n").env("OPENAI_API_KEY", REFERENCE),
                ITEMS,
            ),
            with_op(
                in_file("OPENAI_API_KEY=op://file/x/y\n").env("OPENAI_API_KEY", "literal"),
                ITEMS,
            ),
            with_op(
                in_file("OPENAI_API_KEY=op://a/b/c\nOPENAI_API_KEY=op://d/e/f\n"),
                ITEMS,
            ),
            with_op(in_file("FAL_API_KEY=op://a/b/c\n"), ITEMS),
            with_op(in_file("OPENAI_API_KEY=op://a/{{x}}/c\n"), ITEMS),
            with_op(openai().env("OPENAI_API_KEY", "op://a/b\nc"), ITEMS),
            // No `op` at all.
            process(),
            process().tty(),
            in_file(&format!("OPENAI_API_KEY={REFERENCE}\n")),
            // Several variables and settings in one batch.
            with_op(line("s3 buckets.list").file(DEFAULT_ENV_FILE, s3), ITEMS),
            with_op(
                line("flow2api v1.models --method GET").file(
                    DEFAULT_ENV_FILE,
                    "FLOW2API_API_KEY=op://v/flow/key\nFLOW2API_BASE_URL={server}\n",
                ),
                ITEMS,
            ),
        ])
        .into_iter()
        .map(|call| call.loose(&["authorization", "x-amz-date"]))
        .collect(),
    );
    // The key itself, where only the header carries it.
    assert_same_calls(
        "the resolved key",
        answered(vec![with_op(process(), ITEMS)]),
    );
}

#[test]
fn the_vault_convention_fills_the_same() {
    let vault = || {
        openai()
            .arg("--op-vault")
            .arg("Team Keys")
            .arg("--op-token")
            .arg("ops_literal")
    };
    let from_env = || {
        openai()
            .env("APICITY_OP_VAULT", "Env")
            .env("APICITY_OP_SERVICE_TOKEN", "ops_env")
    };
    assert_same_calls(
        "the vault convention",
        answered(vec![
            with_op(vault(), ITEMS),
            with_op(vault().env("OPENAI_API_KEY", "literal"), ITEMS),
            with_op(vault().env("OPENAI_API_KEY", REFERENCE), ITEMS),
            with_op(from_env(), ITEMS),
            with_op(from_env().arg("--op-vault").arg("Flag"), ITEMS),
            with_op(
                openai().file(
                    DEFAULT_ENV_FILE,
                    "APICITY_OP_VAULT=File\nAPICITY_OP_SERVICE_TOKEN=ops_file\n",
                ),
                ITEMS,
            ),
            // The item, or everything, is missing.
            with_op(vault(), "[]"),
            with_op(vault(), "[]").tty(),
            with_op(vault(), "{}"),
            with_op(vault(), "not json"),
            with_op(vault(), ""),
            vault(),
            // Half of a pair.
            with_op(openai().arg("--op-vault").arg("V"), ITEMS),
            with_op(openai().arg("--op-token").arg("t"), ITEMS),
            with_op(
                openai()
                    .env("OPENAI_API_KEY", "k")
                    .arg("--op-vault")
                    .arg("V"),
                ITEMS,
            ),
            // A provider whose credential is optional takes what there is.
            with_op(
                to_server(line("thesportsdb v1.allSports --op-vault V --op-token t")),
                ITEMS,
            ),
            with_op(
                to_server(line("thesportsdb v1.allSports --op-vault V --op-token t")),
                r#"[{"title":"THESPORTSDB_API_KEY"}]"#,
            ),
            with_op(
                to_server(line("binance api.v3.time --op-vault V --op-token t")),
                ITEMS,
            ),
        ]),
    );
}

#[test]
fn every_form_of_the_token_reads_the_same() {
    let token = |form: &str| {
        with_op(
            openai()
                .env("MY_TOKEN", "ops_from_variable")
                .env("EMPTY", "")
                .arg("--op-vault")
                .arg("V")
                .arg("--op-token")
                .arg(form),
            ITEMS,
        )
    };
    assert_same_calls(
        "a form of the token",
        answered(
            [
                "ops_literal",
                "env:MY_TOKEN",
                "$MY_TOKEN",
                "MY_TOKEN",
                "env:",
                "$",
                "env:MISSING",
                "$MISSING",
                "MISSING",
                "env:EMPTY",
                "$EMPTY",
                "EMPTY",
                "",
                "op://a/b/c",
            ]
            .iter()
            .map(|form| token(form))
            .collect(),
        ),
    );
}

#[test]
fn a_failing_op_is_reported_the_same() {
    let vault = || {
        openai()
            .arg("--op-vault")
            .arg("V")
            .arg("--op-token")
            .arg("ops_secret")
    };
    let reference = || {
        openai()
            .env("OPENAI_API_KEY", REFERENCE)
            .arg("--op-token")
            .arg("ops_secret")
    };
    let both = |verb: &str, script: &str| {
        vec![
            with_failing_op(vault(), ITEMS, verb, script),
            with_failing_op(reference(), ITEMS, verb, script),
        ]
    };
    let mut cases = Vec::new();
    for script in [
        "echo '[ERROR] no such item for ops_secret' >&2; echo second >&2; return 1",
        "return 3",
        "echo partial; echo '  ' >&2; return 6",
        "kill -9 $$",
        "return 0",
        "echo unframed",
        "cat \"$3\"",
        "sed -e 's/{{.*}}//' \"$3\"",
        "sed -e 's/OPENAI_API_KEY=/WRONG=/' \"$3\"",
        "sed -e 's/{{.*}}/  padded  /' \"$3\"; echo warning >&2",
        // Longer than the ten seconds it gets.
        "exec sleep 30",
    ] {
        cases.extend(both("inject", script));
    }
    for script in [
        "echo '[ERROR] vault not found: ops_secret' >&2; return 1",
        "return 3",
        "echo '[]'; echo warning >&2",
        "kill -9 $$",
        "exec sleep 30",
    ] {
        cases.push(with_failing_op(vault(), ITEMS, "item", script));
    }
    let unusable = |root: &Path| {
        fs::set_permissions(root.join("bin/op"), fs::Permissions::from_mode(0o644))
            .expect("a settable mode");
    };
    cases.push(with_op(vault(), ITEMS).arrange(unusable));
    cases.push(with_op(reference(), ITEMS).arrange(unusable));
    assert_same_calls("a failing op", answered(cases));
}

/// The one thing the Rust CLI changes on purpose. The TypeScript CLI prints
/// the caller's key in this failure, as `printed`. A key does not belong in an
/// error message, so the Rust CLI says `[REDACTED]` there; everything else
/// must be the same.
fn assert_only_the_key_differs(call: &Call, printed: &str) {
    let server = Server::start(call.respond.clone());
    let mut typescript = run_call(Cli::TypeScript, call, &server);
    let rust = run_call(Cli::Rust, call, &server);
    let said = &typescript.outcome.stderr;
    assert!(said.contains(printed), "{said}");
    typescript.outcome.stderr = said.replace(printed, "[REDACTED]");
    assert_eq!(judge(&call.case, &typescript, &rust), None);
}

/// `fetch` refuses a header value with a line break, and quotes it.
#[test]
fn a_key_that_fits_no_header_is_not_printed() {
    let script = "sed -e 's/{{.*}}/line1\\\nline2/' \"$3\"";
    let vault = openai().arg("--op-vault").arg("V");
    let reference = openai().env("OPENAI_API_KEY", REFERENCE);
    for case in [vault, reference] {
        let case = with_failing_op(
            case.arg("--op-token").arg("ops_secret"),
            ITEMS,
            "inject",
            script,
        );
        assert_only_the_key_differs(&Call::new(case, Answer::json("{}")), "line1\\nline2");
    }
}

/// An answer that is no JSON. The error about it quotes it.
fn no_json() -> Answer {
    Answer::new(200, "text/plain", FAKE.as_bytes())
}

/// WaveSpeed's package hides the key in what the server says about a failure,
/// but forgets it in the words of `JSON.parse`.
#[test]
fn a_key_in_an_answer_that_is_no_json_is_not_printed() {
    let case = to_server(line("wavespeed api.v3.predictions.result --id x"))
        .env("WAVESPEED_API_KEY", FAKE);
    assert_only_the_key_differs(&Call::new(case, no_json()), FAKE);
}

/// Some packages hide the caller's key when a server sends it back: in every
/// answer, in failures only, or in each item of a stream. The others print
/// what they got.
#[test]
fn a_key_that_is_sent_back_is_hidden_the_same() {
    let explained = r#"{"error":{"message":"no test-key","code":"test-key"},"message":"test-key is bad","detail":"test-key","msg":"test-key"}"#;
    let result = r#"{"id":"test-key","data":{"id":"test-key","url":"https://a.example/?k=test-key"},"list":["test-key"]}"#;
    let events = "data: {\"id\":\"test-key\",\"n\":[\"a test-key b\"]}\n\ndata: test-key\n\ndata: [DONE]\n\n";
    let answers = [
        Answer::status_json(401, explained),
        Answer::new(500, "text/plain", b"who is test-key?"),
        Answer::json(result),
    ];
    let first_calls = |answer: &Answer| {
        first_of_each_provider(calls_from("min", from_ref(answer), command_with_key), 2)
    };
    let quoted = first_calls(&no_json())
        .into_iter()
        // See `a_key_in_an_answer_that_is_no_json_is_not_printed`.
        .filter(|call| call.case.args[0] != "wavespeed");
    let whole = answers.iter().flat_map(first_calls).chain(quoted);
    let asking = |vector: &Value| command_with_key(&with_stream(vector));
    let streams = calls_from("min", &[stream_answer(events)], asking);
    let calls = whole
        .chain(streams.into_iter().filter(can_stream))
        .collect();
    assert_same_sweep("a key that is sent back", calls);
}

/// Quo's package also hides the phone numbers of the request.
#[test]
fn phone_numbers_that_are_sent_back_are_hidden_the_same() {
    let explained = r#"{"message":"+15555550101 cannot text +15555550100 with test-key","code":"5 of +15555550101"}"#;
    let numbers = [
        r#""from":"+15555550100","to":["+15555550101"]"#,
        r#""from":"+15555550100","to":["+15555550101","+15555550102"]"#,
        r#""from":"+15555550100","to":"+15555550101""#,
        r#""from":"+15555550100","to":[5,"+15555550101",null]"#,
        r#""from":"+15555550100","to":[]"#,
        r#""from":"+15555550100","to":""#,
        r#""from":"+15555550100","to":5"#,
        r#""from":"+15555550100","to":null"#,
        r#""from":"+15555550100","to":{"a":1}"#,
        r#""from":"","to":["+15555550101"]"#,
        r#""from":5,"to":["+15555550101"]"#,
        r#""from":null,"to":["+15555550101"]"#,
    ];
    let answers = [
        Answer::status_json(400, explained),
        Answer::status_json(403, r#"{"code":"+15555550101"}"#),
        Answer::json(explained),
    ];
    let calls = numbers.iter().flat_map(|numbers| {
        let data = format!(r#"{{"content":"x",{numbers}}}"#);
        let case =
            to_server(case(&["quo", "v1.messages", "--data", &data])).env("QUO_API_KEY", FAKE);
        answers
            .clone()
            .map(|answer| Call::new(case.clone(), answer))
    });
    assert_same_calls("numbers that are sent back", calls.collect());
}
