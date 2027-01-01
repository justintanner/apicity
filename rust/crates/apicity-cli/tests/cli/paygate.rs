//! Tier 3, differential: the pay gate. Which calls it stops, what it says,
//! which files it reads and writes, and that a stopped call sends nothing.
//!
//! In the TypeScript CLI a `gate: "cli"` row is checked by the CLI and a
//! `gate: "sdk"` row inside its provider's package. Both kinds are here,
//! because the Rust CLI decides both itself.

#![cfg(unix)]

use std::fs;
use std::os::unix::fs::PermissionsExt;
use std::path::Path;
use std::sync::Arc;
use std::thread;

use crate::common;
use common::calls::{to_server, Call};
use common::oracle::Oracle;
use common::server::{Answer, Server};
use common::tokens::{
    changed, grant, grant_payload, marker_name, now_seconds, otp, otp_payload, signed_grant,
    signed_otp, FAR_FUTURE, SECRET,
};
use common::{case, run_in, Case, Cli, Sandbox};
use serde_json::{json, Value};

static ORACLE: Oracle = Oracle::new(module_path!());

const SECRET_FILE: &str = "work/secret.txt";
const LEDGER: &str = "home/.config/apicity/paygate-consumed";
const GRANTS: &str = "home/.config/apicity/paygate-grants";

/// One gated endpoint, the request sent to it, and that request in
/// canonical form as the gate hashes it.
struct Target {
    provider: &'static str,
    dot_path: &'static str,
    key_variable: &'static str,
    path: &'static [&'static str],
    data: &'static str,
    canonical: &'static str,
}

/// Checked by the CLI, no path parameter.
const PLAIN: Target = Target {
    provider: "openai",
    dot_path: "v1.images.generations",
    key_variable: "OPENAI_API_KEY",
    path: &[],
    data: r#"{"prompt":"a","model":"gpt-image-2","n":1}"#,
    canonical: r#"{"model":"gpt-image-2","n":1,"prompt":"a"}"#,
};

/// Checked by the CLI, bound to its path parameter too.
const WITH_PATH: Target = Target {
    provider: "elevenlabs",
    dot_path: "v1.textToSpeech",
    key_variable: "ELEVENLABS_API_KEY",
    path: &["--voiceId", "voice-1"],
    data: r#"{"text":"hi","model_id":"eleven_v3"}"#,
    canonical: r#"{"body":{"model_id":"eleven_v3","text":"hi"},"path":{"voiceId":"voice-1"}}"#,
};

/// Checked inside the provider's package.
const IN_PACKAGE: Target = Target {
    provider: "xai",
    dot_path: "v1.images.generations",
    key_variable: "XAI_API_KEY",
    path: &[],
    data: r#"{"prompt":"a","model":"grok-imagine-image"}"#,
    canonical: r#"{"model":"grok-imagine-image","prompt":"a"}"#,
};

const TARGETS: [&Target; 3] = [&PLAIN, &WITH_PATH, &IN_PACKAGE];

fn unarmed(target: &Target) -> Case {
    let mut args = vec![target.provider, target.dot_path, "--method", "POST"];
    args.extend_from_slice(target.path);
    args.extend_from_slice(&["--data", target.data]);
    to_server(case(&args)).env(target.key_variable, "test-key")
}

fn armed(target: &Target) -> Case {
    unarmed(target)
        .file(SECRET_FILE, SECRET)
        .arg("--paygate-secret-file")
        .arg("secret.txt")
}

fn payload(target: &Target) -> Value {
    otp_payload(target.provider, "POST", target.dot_path, target.canonical)
}

fn with_otp(case: Case, token: &str) -> Case {
    case.arg(&format!("--otp={token}"))
}

fn with_grant(case: Case, target: &Target, token: &str) -> Case {
    case.file(&format!("{GRANTS}/{}.grant", target.provider), token)
}

fn answered(cases: Vec<Case>) -> Vec<Call> {
    cases
        .into_iter()
        .map(|case| Call::new(case, Answer::json(r#"{"ok":1}"#)))
        .collect()
}

/// The same cases for every kind of gated row.
fn for_every_target(build: impl Fn(&Target) -> Vec<Case>) -> Vec<Call> {
    answered(TARGETS.into_iter().flat_map(build).collect())
}

#[test]
fn arming_the_gate_is_the_same() {
    let with_file = |target: &Target, content: &str| {
        unarmed(target)
            .file(SECRET_FILE, content)
            .env("APICITY_PAYGATE_SECRET_FILE", "secret.txt")
    };
    ORACLE.assert_same_calls(
        "arming the gate",
        for_every_target(|target| {
            let token = otp(&payload(target));
            vec![
                unarmed(target),
                unarmed(target).arg("--verbose"),
                with_otp(unarmed(target), &token),
                with_otp(unarmed(target), ""),
                with_otp(unarmed(target), &token).tty(),
                with_file(target, SECRET),
                with_file(target, SECRET).tty(),
                with_otp(with_file(target, SECRET), &token),
                with_otp(with_file(target, &format!("  {SECRET}\r\n\n")), &token),
                with_file(target, ""),
                with_file(target, " \n"),
                with_file(target, SECRET)
                    .arg("--paygate-secret-file")
                    .arg("elsewhere.txt"),
                unarmed(target).env("APICITY_PAYGATE_SECRET_FILE", ""),
                unarmed(target)
                    .arg("--paygate-secret-file")
                    .arg("missing.txt"),
                unarmed(target).arg("--paygate-secret-file").arg("."),
                unarmed(target).arg("--paygate-secret-file="),
            ]
        }),
    );
}

#[test]
fn a_good_password_is_spent_the_same() {
    ORACLE.assert_same_calls(
        "a good password",
        for_every_target(|target| {
            let token = otp(&payload(target));
            vec![
                with_otp(armed(target), &token),
                with_otp(armed(target), &token).arg("--verbose"),
                with_otp(armed(target), &token).tty(),
                with_otp(armed(target), &token).env("APICITY_PAYGATE_LEDGER_DIR", "ledger/deep"),
                with_otp(
                    armed(target),
                    &otp(&changed(&payload(target), "jti", json!("../../up"))),
                ),
                with_otp(
                    armed(target),
                    &otp(&changed(&payload(target), "jti", json!(""))),
                ),
                with_otp(
                    armed(target),
                    &otp(&changed(&payload(target), "exp", json!(4102444800.5))),
                ),
                with_otp(
                    armed(target),
                    &otp(&changed(&payload(target), "extra", json!(1))),
                ),
            ]
        }),
    );
}

/// The password is spent before the call, whatever becomes of the call.
#[test]
fn a_failed_call_spends_the_password_the_same() {
    let calls = TARGETS
        .into_iter()
        .flat_map(|target| {
            let case = || with_otp(armed(target), &otp(&payload(target)));
            let down = Answer::status_json(500, r#"{"error":{"message":"down"}}"#);
            // No header can carry this key, so the call is never sent.
            let two_lines = case().env(target.key_variable, "key-1\nkey-2");
            [
                Call::new(case(), down),
                Call::new(two_lines, Answer::json(r#"{"ok":1}"#)),
            ]
        })
        .collect();
    ORACLE.assert_same_calls("a failed call", calls);
}

#[test]
fn a_bad_password_is_refused_the_same() {
    ORACLE.assert_same_calls(
        "a bad password",
        for_every_target(|target| {
            let good = payload(target);
            let token = otp(&good);
            let segment = token.split('.').next().unwrap_or_default().to_string();
            let mut cases: Vec<Case> = [
                ("exp", json!(1_700_000_600)),
                ("exp", json!("soon")),
                ("iat", Value::Null),
                ("v", json!(2)),
                ("v", json!("1")),
                ("jti", json!(7)),
                ("jti", Value::Null),
                ("provider", json!("fal")),
                ("method", json!("GET")),
                ("dotPath", json!("v1.other")),
                ("requestHash", json!("sha256:00")),
                ("requestHash", Value::Null),
            ]
            .into_iter()
            .map(|(field, value)| with_otp(armed(target), &otp(&changed(&good, field, value))))
            .collect();
            cases.extend(
                [
                    String::new(),
                    " ".to_string(),
                    "no-dot".to_string(),
                    ".".to_string(),
                    format!("{token}.more"),
                    format!("{segment}."),
                    format!("{segment}.AAAA"),
                    format!("{token}="),
                    signed_otp("another secret", &good.to_string()),
                    signed_otp(SECRET, "not json"),
                    signed_otp(SECRET, "null"),
                    signed_otp(SECRET, "[1]"),
                    signed_otp(SECRET, "7"),
                ]
                .iter()
                .map(|token| with_otp(armed(target), token)),
            );
            cases.push(armed(target));
            cases.push(armed(target).tty());
            cases.push(armed(target).arg("--verbose"));
            cases.push(with_otp(armed(target), "no-dot").tty());
            cases
        }),
    );
}

/// A password for one request does not open another.
#[test]
fn a_password_is_bound_to_its_request_the_same() {
    let other_voice = to_server(case(&[
        "elevenlabs",
        "v1.textToSpeech",
        "--method",
        "POST",
        "--voiceId",
        "voice-2",
        "--data",
        WITH_PATH.data,
    ]))
    .env("ELEVENLABS_API_KEY", "test-key");
    let sorted = |provider: &str, dot_path: &str, variable: &str, data: &str, canonical: &str| {
        let token = otp(&otp_payload(provider, "POST", dot_path, canonical));
        with_otp(
            to_server(case(&[
                provider, dot_path, "--method", "POST", "--data", data,
            ]))
            .env(variable, "test-key")
            .file(SECRET_FILE, SECRET)
            .env("APICITY_PAYGATE_SECRET_FILE", "secret.txt"),
            &token,
        )
    };
    let openai = |data: &str, canonical: &str| {
        sorted(
            "openai",
            "v1.images.generations",
            "OPENAI_API_KEY",
            data,
            canonical,
        )
    };
    let xai = |data: &str, canonical: &str| {
        sorted(
            "xai",
            "v1.images.generations",
            "XAI_API_KEY",
            data,
            canonical,
        )
    };
    ORACLE.assert_same_calls(
        "a password bound to its request",
        answered(vec![
            with_otp(
                other_voice
                    .file(SECRET_FILE, SECRET)
                    .env("APICITY_PAYGATE_SECRET_FILE", "secret.txt"),
                &otp(&payload(&WITH_PATH)),
            ),
            openai(
                r#"{"b":{"d":1,"c":[{"z":1,"a":2}]},"a":null}"#,
                r#"{"a":null,"b":{"c":[{"a":2,"z":1}],"d":1}}"#,
            ),
            openai(
                r#"{"n":1.0,"m":1e3,"k":0.10,"j":-0}"#,
                r#"{"j":0,"k":0.1,"m":1000,"n":1}"#,
            ),
            openai(
                r#"{"é":1,"z":2,"😀":3,"":4}"#,
                "{\"z\":2,\"é\":1,\"😀\":3,\"\u{e000}\":4}",
            ),
            openai(
                r#"{"t":"line\nbreak é 😀 \u0001"}"#,
                r#"{"t":"line\nbreak é 😀 \u0001"}"#,
            ),
            openai(r#"{"10":1,"9":2,"a":3}"#, r#"{"9":2,"10":1,"a":3}"#),
            openai(r#"{}"#, r#"{}"#),
            xai(
                r#"{"prompt":"p","b":{"y":1,"x":2}}"#,
                r#"{"b":{"x":2,"y":1},"prompt":"p"}"#,
            ),
            xai(r#"{"prompt":"p"}"#, r#"{"prompt":"q"}"#),
        ]),
    );
}

fn marker(jti: &str, content: &str) -> (String, String) {
    (
        format!("{LEDGER}/{}", marker_name(jti)),
        content.to_string(),
    )
}

fn with_marker(case: Case, (path, content): (String, String)) -> Case {
    case.file(&path, &content)
}

fn lock_ledger(root: &Path) {
    let directory = root.join(LEDGER);
    fs::create_dir_all(&directory).expect("the ledger directory can be made");
    fs::set_permissions(directory, fs::Permissions::from_mode(0o500)).expect("and locked");
}

#[test]
fn the_ledger_behaves_the_same() {
    const JTI: &str = "0123456789abcdef0123456789abcdef";
    ORACLE.assert_same_calls(
        "the ledger",
        for_every_target(|target| {
            let token = otp(&payload(target));
            let call = || with_otp(armed(target), &token);
            vec![
                with_marker(call(), marker(JTI, "{\"v\":1,\"exp\":4102444800}\n")),
                with_marker(call(), marker(JTI, "{\"v\":1,\"exp\":4102444800}\n")).tty(),
                // An expired marker is pruned, even this password's own.
                with_marker(call(), marker(JTI, "{\"v\":1,\"exp\":1700000000}\n")),
                with_marker(call(), marker("old", "{\"v\":1,\"exp\":1700000000}\n")),
                with_marker(call(), marker("odd", "not json")),
                with_marker(call(), marker("odd", "{\"exp\":\"1\"}")),
                with_marker(call(), marker("odd", "")),
                call().file(&format!("{LEDGER}/note.txt"), "{\"exp\":1}"),
                call().file(LEDGER, "a file where the directory should be"),
                call().file("home/.config", "a file above it"),
                call()
                    .file("work/ledger", "a file")
                    .env("APICITY_PAYGATE_LEDGER_DIR", "ledger"),
                call().arrange(lock_ledger),
                // Refused before the ledger is looked at.
                with_otp(armed(target), "no-dot").file(LEDGER, "a file"),
            ]
        }),
    );
}

#[test]
fn a_grant_stands_in_for_a_password_the_same() {
    let now = now_seconds();
    ORACLE.assert_same_calls(
        "a grant",
        for_every_target(|target| {
            let good = grant_payload(target.provider, now);
            let token = grant(&good);
            let bind_token = |case: Case| case.bind("{grant:valid}", &token);
            let call = || bind_token(with_grant(armed(target), target, &token));
            vec![
                call(),
                call().tty(),
                call().arg("--verbose"),
                bind_token(with_grant(armed(target), target, &format!("\n {token} \n"))),
                call().file(&format!("{GRANTS}/uses.jsonl"), "{\"earlier\":1}\n"),
                bind_token(
                    armed(target)
                        .file(&format!("work/grants/{}.grant", target.provider), &token)
                        .env("APICITY_PAYGATE_GRANT_DIR", "grants"),
                ),
                // A grant says nothing without the secret that signed it.
                bind_token(with_grant(unarmed(target), target, &token)),
                // A password, even a bad one, is judged instead of the grant.
                with_otp(call(), &otp(&payload(target))),
                with_otp(call(), "no-dot"),
                with_otp(call(), ""),
            ]
        }),
    );
}

fn lock_grants(root: &Path) {
    let directory = root.join(GRANTS);
    fs::set_permissions(directory, fs::Permissions::from_mode(0o500)).expect("can be locked");
}

fn hide_grant(root: &Path) {
    for entry in fs::read_dir(root.join(GRANTS)).expect("the grants are there") {
        let path = entry.expect("an entry").path();
        fs::set_permissions(path, fs::Permissions::from_mode(0o000)).expect("can be hidden");
    }
}

#[test]
fn a_bad_grant_is_refused_the_same() {
    let now = now_seconds();
    ORACLE.assert_same_calls(
        "a bad grant",
        for_every_target(|target| {
            let good = grant_payload(target.provider, now);
            let token = grant(&good);
            let segments = token.rsplit_once('.').expect("a grant has a signature");
            let mut cases: Vec<Case> = [
                (
                    "exp-past",
                    "exp",
                    json!(now - 10),
                    Some(("{now-10}", now - 10)),
                ),
                ("exp-over-24h", "exp", json!(now + 86_401), None),
                ("exp-float", "exp", json!(now as f64 + 0.5), None),
                ("exp-str", "exp", json!("later"), None),
                (
                    "iat-1000",
                    "iat",
                    json!(now + 1000),
                    Some(("{now+1000}", now + 1000)),
                ),
                (
                    "iat-100",
                    "iat",
                    json!(now + 100),
                    Some(("{now+100}", now + 100)),
                ),
                (
                    "iat-4000",
                    "iat",
                    json!(now + 4000),
                    Some(("{now+4000}", now + 4000)),
                ),
                ("iat-null", "iat", Value::Null, None),
                ("v-2", "v", json!(2), None),
                ("jti-empty", "jti", json!(""), None),
                ("jti-num", "jti", json!(3), None),
                ("provider-fal", "provider", json!("fal"), None),
                ("provider-bad", "provider", json!("Not A Name"), None),
                ("extra", "extra", json!(true), None),
            ]
            .into_iter()
            .map(|(tag, field, value, time_binding)| {
                let text = grant(&changed(&good, field, value));
                let mut case = with_grant(armed(target), target, &text)
                    .bind(&format!("{{grant:{tag}}}"), &text);
                if let Some((placeholder, seconds)) = time_binding {
                    case = case.bind(placeholder, seconds.to_string());
                }
                case
            })
            .collect();
            cases.push(with_grant(
                armed(target),
                target,
                &grant(&changed(
                    &changed(&good, "iat", json!(1_700_000_000)),
                    "exp",
                    json!(1_700_003_600),
                )),
            ));
            let dynamic_shapes: [(&str, String); 7] = [
                ("no-sig", segments.0.to_string()),
                ("empty-sig", format!("{}.", segments.0)),
                ("bad-sig", format!("{}.AAAA", segments.0)),
                ("extra-dot", format!("{token}.more")),
                ("padding", format!("{token}=")),
                ("v2-prefix", token.replace("-v1.", "-v2.")),
                (
                    "other-secret",
                    signed_grant("another secret", &good.to_string()),
                ),
            ];
            for (tag, text) in dynamic_shapes {
                cases.push(
                    with_grant(armed(target), target, &text)
                        .bind(&format!("{{grant:{tag}}}"), &text),
                );
            }
            cases.extend(
                [
                    String::new(),
                    "nothing like a grant".to_string(),
                    signed_grant(SECRET, "not json"),
                    signed_grant(SECRET, "[1]"),
                    signed_grant(SECRET, "null"),
                    signed_grant(SECRET, "{}"),
                ]
                .iter()
                .map(|text| with_grant(armed(target), target, text)),
            );
            cases.push(with_grant(armed(target), target, "bad").tty());
            cases.push(
                armed(target).file(&format!("{GRANTS}/{}.grant/inside", target.provider), "x"),
            );
            cases.push(
                with_grant(armed(target), target, &token)
                    .bind("{grant:valid}", &token)
                    .arrange(hide_grant),
            );
            cases.push(
                with_grant(armed(target), target, &token)
                    .bind("{grant:valid}", &token)
                    .arrange(lock_grants),
            );
            cases.push(
                with_grant(armed(target), target, &token)
                    .bind("{grant:valid}", &token)
                    .file(&format!("{GRANTS}/uses.jsonl/inside"), "x"),
            );
            cases
        }),
    );
}

/// `--otp` on a row nothing gates.
#[test]
fn a_password_for_a_free_call_is_treated_the_same() {
    let models =
        || to_server(case(&["openai", "v1.models", "--method", "GET"])).env("OPENAI_API_KEY", "k");
    ORACLE.assert_same_calls(
        "a free call",
        answered(vec![
            models().arg("--otp").arg("x.y"),
            models().arg("--otp=").tty(),
            models()
                .file(SECRET_FILE, SECRET)
                .arg("--paygate-secret-file")
                .arg("secret.txt"),
            models()
                .file(SECRET_FILE, SECRET)
                .arg("--paygate-secret-file")
                .arg("secret.txt")
                .arg("--otp")
                .arg("x.y"),
            models().arg("--paygate-secret-file").arg("missing.txt"),
        ]),
    );
}

/// What the grant's record says about when it ends: the comparison above
/// only sees that a time is there.
#[test]
fn a_recorded_use_names_the_end_of_the_grant() {
    let server = Server::start(common::server::always(Answer::json("{}")));
    let sandbox = Sandbox::with_server(&server.origin());
    let now = now_seconds();
    let mut payload = grant_payload("openai", now);
    payload["exp"] = json!(now + 60);
    let call = with_grant(armed(&PLAIN), &PLAIN, &grant(&payload));
    let outcome = run_in(Cli::Rust, &call, &sandbox);
    assert_eq!(outcome.code, 0, "{}", outcome.stderr);
    let uses = fs::read_to_string(
        sandbox
            .home()
            .join(".config/apicity/paygate-grants/uses.jsonl"),
    )
    .expect("the use was recorded");
    let record: Value = serde_json::from_str(uses.trim()).expect("one JSON line");
    let end = (now + 60).to_string();
    let when = match cfg!(target_os = "macos") {
        true => vec!["-r".to_string(), end],
        false => vec!["-d".to_string(), format!("@{end}")],
    };
    let expected = common::output(
        std::process::Command::new("/bin/date")
            .arg("-u")
            .args(when)
            .arg("+%Y-%m-%dT%H:%M:%S.000Z"),
    )
    .expect("date answers");
    assert_eq!(
        record["expires"],
        String::from_utf8_lossy(&expected.stdout).trim()
    );
}

/// Eight calls racing on one password: exactly one goes out.
#[test]
fn one_password_opens_one_call_even_in_a_race() {
    common::require_network_jail();
    let server = Arc::new(Server::start(common::server::always(Answer::json("{}"))));
    let sandbox = Sandbox::with_server(&server.origin());
    let token = otp(&changed(&payload(&PLAIN), "exp", json!(FAR_FUTURE)));
    // All eight calls share the sandbox. A per-call fixture would let run_in
    // truncate the file while another process was reading it.
    fs::write(sandbox.root.join(SECRET_FILE), SECRET).expect("write the shared test secret");
    let call = unarmed(&PLAIN)
        .arg("--paygate-secret-file")
        .arg("secret.txt");
    let call = with_otp(call, &token);
    let codes: Vec<i32> = thread::scope(|scope| {
        let runs: Vec<_> = (0..8)
            .map(|_| scope.spawn(|| run_in(Cli::Rust, &call, &sandbox).code))
            .collect();
        runs.into_iter()
            .map(|run| run.join().expect("a run ends"))
            .collect()
    });
    let passed = codes.iter().filter(|code| **code == 0).count();
    let refused = codes.iter().filter(|code| **code == 4).count();
    assert_eq!((passed, refused), (1, 7), "{codes:?}");
    assert_eq!(server.take_seen().len(), 1);
}
