//! Tier 3, differential: the inputs of the vitest files on credentials,
//! 1Password, env files, provider settings, `setup`, `doctor`, `skill` and the
//! Claude Code plugin that no other suite gives the program. The vitest tests
//! call the TypeScript functions in-process; these cases give the same inputs
//! to both programs. `rust/suite/maps/s6b.tsv` says which vitest test each
//! function stands for, and the comment above a group names them by file and
//! title.
//!
//! What a call resolved is read from where it went: the headers and query the
//! local server received, or, for S3 and B2, the answer of a server that says
//! which key id, region and secret signed the request.

#![cfg(unix)]

use std::collections::BTreeSet;
use std::fs;
use std::os::unix::fs::{symlink, PermissionsExt};
use std::path::Path;
use std::process::Command;
use std::sync::Arc;

use hmac::{Hmac, Mac};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};

use crate::common;
use common::calls::{judge, run_call, to_server, Call, NamedResponder};
use common::fake_op::{with_failing_op, with_op};
use common::oracle::Oracle;
use common::server::{Answer, Seen, Server};
use common::vectors::{
    calls_from, command_line, first_of_each_provider, ordinary_answer, with_credentials, Vector,
};
use common::{
    assert_no_reports, case, check_all, line, node, repo_root, require_network_jail, run, Case,
    Cli, Sandbox,
};

static ORACLE: Oracle = Oracle::new(module_path!());

const ENV_FILE: &str = "home/.config/apicity/.env";
const SECRET: &str = "sk-test-SECRET";
const TOKEN: &str = "ops_SENTINEL_token";
const EMBED: &str = r#"{"model":"m","input":"hi sk-test-SECRET"}"#;
const PAIR_LINES: &str =
    "APICITY_OP_VAULT=Apicity\nAPICITY_OP_SERVICE_TOKEN=env:OP_SERVICE_ACCOUNT_TOKEN\n";

fn answered(cases: Vec<Case>) -> Vec<Call> {
    let call = |case| Call::new(case, Answer::json(r#"{"ok":1}"#));
    cases.into_iter().map(call).collect()
}

/// What `op item list` prints for a vault with these items.
fn vault_of(titles: &[&str]) -> String {
    let items: Vec<Value> = titles.iter().map(|title| json!({"title": title})).collect();
    Value::Array(items).to_string()
}

/// Every variable a provider can take a secret from.
fn every_variable() -> Vec<&'static str> {
    apicity_spec::providers()
        .flat_map(|spec| std::iter::once(&spec.env_var).chain(&spec.extra_env_vars))
        .map(String::as_str)
        .filter(|name| !name.is_empty())
        .collect()
}

/// The vault and token `setup 1password` leaves behind, in the environment.
fn with_vault(case: Case) -> Case {
    case.env("APICITY_OP_VAULT", "Apicity")
        .env("APICITY_OP_SERVICE_TOKEN", "ops_token")
}

/// An `op inject` that puts the file `op/values/<variable>` where the template
/// asks for that variable, byte for byte, and nothing where there is none.
const RESOLVES: &str = r#"while IFS= read -r line; do
  case "$line" in
    *'={{ '*)
      name="${line%%=*}"
      printf '%s=' "$name"
      if [ -f "$root/values/$name" ]; then cat "$root/values/$name"; fi
      echo ;;
    *) printf '%s\n' "$line" ;;
  esac
done < "$3"
"#;

fn resolving(case: Case, items: &str, values: &[(&str, &str)]) -> Case {
    let case = with_failing_op(case, items, "inject", RESOLVES);
    let add =
        |case: Case, (name, value): &(&str, &str)| case.file(&format!("op/values/{name}"), value);
    values.iter().fold(case, add)
}

/// An `op` that answers as usual, and logs what it sees of its own stdin and
/// stdout: nothing of what the program was given, and no terminal.
const WATCHES_ITS_STREAMS: &str = r#"if [ -t 1 ]; then out="a terminal"; else out="no terminal"; fi
if IFS= read -r typed; then in="$typed"; else in="nothing"; fi
echo "  stdin: $in, stdout: $out" >> "$root/op.log"
echo "a warning from op" >&2
if [ "$1" = item ]; then cat "$root/items.json"; else echo 2.31.0; fi
"#;

/// An `op` that never ends by itself, and logs how long it was left alone:
/// the limit lies between the last line it wrote and the next one.
fn stays(before: u32, after: u32) -> String {
    let rest = after - before;
    format!(
        "sleep {before} >/dev/null 2>&1; echo \"  still there after {before} s\" >> \"$root/op.log\"\n\
         sleep {rest} >/dev/null 2>&1; echo \"  still there after {after} s\" >> \"$root/op.log\"\n\
         exec sleep 30"
    )
}

fn hmac(key: &[u8], text: &str) -> Vec<u8> {
    let mut mac = Hmac::<Sha256>::new_from_slice(key).expect("a key of any length");
    mac.update(text.as_bytes());
    mac.finalize().into_bytes().to_vec()
}

/// What an S3 request was signed with: the key id and the region its
/// `authorization` names, and the one of `secrets` that makes its signature.
fn signer_of(seen: &Seen, secrets: &[&str]) -> Option<Value> {
    let header = |name: &str| seen.header(name);
    let signed = header("authorization")?.strip_prefix("AWS4-HMAC-SHA256 ")?;
    let part = |name: &str| signed.split(", ").find_map(|part| part.strip_prefix(name));
    let names = part("SignedHeaders=")?;
    let signature = part("Signature=")?;
    // The id can hold a slash, so the scope is the last four parts.
    let credential = part("Credential=")?;
    let (at, _) = credential.rmatch_indices('/').nth(3)?;
    let (id, scope) = (&credential[..at], &credential[at + 1..]);
    let scope_parts: Vec<&str> = scope.split('/').collect();
    let headers: String = names
        .split(';')
        .map(|name| format!("{name}:{}\n", header(name).unwrap_or_default()))
        .collect();
    let (path, query) = seen.target.split_once('?').unwrap_or((&seen.target, ""));
    let hash = header("x-amz-content-sha256")?;
    let request = [&seen.method, path, query, &headers, names, hash].join("\n");
    let text = format!(
        "AWS4-HMAC-SHA256\n{}\n{scope}\n{}",
        header("x-amz-date")?,
        hex::encode(Sha256::digest(request))
    );
    let signs = |secret: &&&str| {
        let key = format!("AWS4{secret}").into_bytes();
        let key = scope_parts.iter().fold(key, |key, part| hmac(&key, part));
        hex::encode(hmac(&key, &text)) == signature
    };
    let secret = secrets.iter().find(signs);
    Some(json!({"id": id, "region": scope_parts.get(1), "secret": secret}))
}

/// Calls to a server that answers who signed the request, by `signer_of`.
fn signed(cases: Vec<Case>, secrets: &'static [&'static str]) -> Vec<Call> {
    let names_its_signer = NamedResponder::new(
        format!("signer:{secrets:?}"),
        Arc::new(move |seen: &Seen| {
            let signer = signer_of(seen, secrets).unwrap_or_default();
            Answer::json(&signer.to_string())
        }),
    );
    cases
        .into_iter()
        .map(|case| {
            Call::with(case, names_its_signer.clone()).loose(&["authorization", "x-amz-date"])
        })
        .collect()
}

fn s3() -> Case {
    line("s3 buckets.list").env("S3_ENDPOINT", "{server}")
}

fn b2() -> Case {
    line("b2 buckets.list").env("B2_ENDPOINT", "{server}")
}

fn fireworks() -> Case {
    let data = r#"{"model":"m","input":"x"}"#;
    to_server(case(&[
        "fireworks",
        "inference.v1.embeddings",
        "--data",
        data,
    ]))
}

fn openai() -> Case {
    to_server(line("openai v1.models --method GET"))
}

const FIREWORKS_LINE: &str = "FIREWORKS_API_KEY=op://Apicity/FIREWORKS_AI_API_KEY/password\n";

/// cli-credentials: "explains an unreadable default env file before resolving
/// credentials". The reference in the environment is never resolved.
#[test]
fn credentials_stop_at_an_unreadable_env_file() {
    let call = || {
        with_op(
            with_vault(openai()).env("OPENAI_API_KEY", "op://a/b/c"),
            "[]",
        )
    };
    ORACLE.assert_same_calls(
        "a default env file that is a directory",
        answered(vec![
            call().file(&format!("{ENV_FILE}/a-directory"), ""),
            call().file(ENV_FILE, "UNRELATED=1\n"),
        ]),
    );
}

/// cli-credentials, "precedence": an env file's reference goes ahead of the
/// vault convention, which then lists nothing. "op:// references": a token
/// without a vault is handed to `op`.
#[test]
fn credentials_resolve_a_reference_before_the_vault() {
    let items = vault_of(&["FIREWORKS_API_KEY", "OPENAI_API_KEY"]);
    ORACLE.assert_same_calls(
        "a reference and a vault",
        answered(vec![
            with_op(
                with_vault(fireworks()).file(ENV_FILE, FIREWORKS_LINE),
                &items,
            ),
            with_op(with_vault(openai()), &items),
            with_op(
                openai()
                    .env("APICITY_OP_SERVICE_TOKEN", "env:T")
                    .env("T", "ops_token_from_T")
                    .env("OPENAI_API_KEY", "op://Apicity/openai/credential"),
                "[]",
            ),
        ]),
    );
}

/// cli-credentials, "op:// references": which of two values a call takes when
/// the environment and the env file both have one, and that `op` runs only
/// when a reference wins. `credentials.rs` gives the same inputs and compares
/// no key; here the header shows it.
#[test]
fn credentials_rank_literals_and_references() {
    let reference = "op://work/OpenAI/key";
    let in_file = |value: &str| openai().file(ENV_FILE, &format!("OPENAI_API_KEY={value}\n"));
    let other = in_file("op://file/x/y");
    ORACLE.assert_same_calls(
        "a literal and a reference",
        answered(vec![
            with_op(in_file(reference), "[]"),
            with_op(other.clone().env("OPENAI_API_KEY", reference), "[]"),
            with_op(in_file("literal").env("OPENAI_API_KEY", reference), "[]"),
            with_op(other.env("OPENAI_API_KEY", "literal"), "[]"),
        ]),
    );
}

const BUNDLE: &[&str] = &[
    "secret-from-reference",
    "secret-literal",
    "resolved:Apicity/S3_SECRET_ACCESS_KEY/password",
    "resolved:V/S3_SECRET_ACCESS_KEY/value",
];

/// A provider of several variables. cli-credentials: the mixed file, the one
/// batch, S3_REGION and "reads only the addressed provider's variables".
/// cli-one-password: "batch resolves existing vault items", "does not
/// overwrite resolved env vars" and "keeps a multi-variable required provider
/// whole". cli-provider-settings: "batches credentials and settings once".
#[test]
fn credentials_fill_the_whole_s3_bundle() {
    let secret = [("S3_SECRET_ACCESS_KEY", "secret-from-reference")];
    let both = [("S3_ACCESS_KEY_ID", "id-from-reference"), secret[0]];
    let region = [both[0], ("S3_REGION", "eu-west-1")];
    let names = [
        "S3_ACCESS_KEY_ID",
        "S3_SECRET_ACCESS_KEY",
        "S3_REGION",
        "S3_ENDPOINT",
    ];
    let ignored = [
        "B2_ENDPOINT",
        "POLYMARKET_SIGNATURE_TYPE",
        "FIREWORKS_ACCOUNT_ID",
        "XAI_MANAGEMENT_API_KEY",
    ];
    let everything: String = names
        .iter()
        .chain(&ignored)
        .map(|name| format!("{name}=op://V/{name}/value\n"))
        .collect();
    let in_file = |content: &str| s3().file(ENV_FILE, content);
    let full = vault_of(&["S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY", "OPENAI_API_KEY"]);
    ORACLE.assert_same_calls(
        "the s3 bundle",
        signed(
            vec![
                resolving(
                    in_file(
                        "S3_ACCESS_KEY_ID=AKIA-literal\n\
                         S3_SECRET_ACCESS_KEY=op://Apicity/s3/secret\n\
                         OPENAI_API_KEY=sk-literal",
                    ),
                    "[]",
                    &secret,
                ),
                resolving(
                    in_file(
                        "S3_ACCESS_KEY_ID=op://Apicity/s3/id\n\
                         S3_SECRET_ACCESS_KEY=op://Apicity/s3/secret\n",
                    ),
                    "[]",
                    &both,
                ),
                resolving(
                    in_file(
                        "S3_ACCESS_KEY_ID=op://Apicity/s3/id\n\
                         S3_SECRET_ACCESS_KEY=secret-literal\n\
                         S3_REGION=op://Apicity/s3/region\n\
                         OPENAI_API_KEY=op://Apicity/openai/credential",
                    ),
                    "[]",
                    &region,
                ),
                // Four settings and credentials of this provider in one batch,
                // and none of four others.
                resolving(
                    line("s3 buckets.list").file(ENV_FILE, &everything),
                    "[]",
                    &[
                        ("S3_ACCESS_KEY_ID", "resolved-id"),
                        secret[0],
                        ("S3_REGION", "resolved-region"),
                        ("S3_ENDPOINT", "{server}"),
                    ],
                ),
                // The vault convention: both, the one that is missing, and
                // one that the vault lacks.
                with_op(with_vault(s3()), &full),
                with_op(with_vault(s3()).env("S3_ACCESS_KEY_ID", "AKIA-set"), &full),
                with_op(with_vault(s3()), &vault_of(&["S3_ACCESS_KEY_ID"])),
            ],
            BUNDLE,
        ),
    );
}

/// Writes down how it was called, then answers.
const WATCHFUL: &str = r#"{
  echo "arguments: $# $1 $2"
  echo "mode: $(ls -l "$3" | cut -c1-10)"
  echo "file: ${3##*/}"
  case "$3" in *"$OP_SERVICE_ACCOUNT_TOKEN"*) echo "the token is in the path" ;; esac
  case "$(cat "$3")" in *"$OP_SERVICE_ACCOUNT_TOKEN"*) echo "the token is in the file" ;; esac
  echo "token: $OP_SERVICE_ACCOUNT_TOKEN"
} > "$root/seen"
sed -e 's/{{ [^}]* }}/from-fake-op/' "$3"
"#;

/// cli-credentials: "hand op inject its template in a private file, with the
/// token only in its environment". `tmp/` is empty again afterwards.
#[test]
fn credentials_hand_op_a_private_template() {
    let call = fireworks()
        .file(ENV_FILE, FIREWORKS_LINE)
        .env("APICITY_OP_SERVICE_TOKEN", "ops_fake_token")
        .tools(&["/bin/ls", "/usr/bin/cut"]);
    ORACLE.assert_same_calls(
        "the template op reads",
        answered(vec![with_failing_op(call, "[]", "inject", WATCHFUL)]),
    );
}

/// cli-credentials: "names the variables to set when nothing is configured".
#[test]
fn credentials_name_the_variables_to_set() {
    ORACLE.assert_same_calls(
        "nothing is configured",
        answered(vec![line("s3 buckets.create --bucket b")]),
    );
}

fn embeddings() -> Case {
    to_server(case(&["openai", "v1.embeddings", "--data", EMBED])).env("OPENAI_API_KEY", SECRET)
}

/// cli-credentials, "no credential value is ever printed": the listings, a
/// failing call, a `--verbose` line, and the same for a resolved reference.
#[test]
fn credentials_are_never_printed() {
    let value = [("FIREWORKS_API_KEY", "fw_SENTINEL_resolved_value")];
    let resolved = |case: Case| resolving(case.file(ENV_FILE, FIREWORKS_LINE), "[]", &value);
    let no = Answer::status_json(500, r#"{"error":{"message":"upstream said no"}}"#);
    let mut calls = answered(vec![
        line("providers --json").env("OPENAI_API_KEY", SECRET),
        line("commands --json --provider openai").env("OPENAI_API_KEY", SECRET),
        resolved(fireworks().arg("--verbose")),
    ]);
    calls.push(Call::new(embeddings(), no.clone()));
    calls.push(Call::new(
        embeddings().arg("--verbose"),
        Answer::status_json(201, "{}"),
    ));
    calls.push(Call::new(resolved(fireworks()), no));
    ORACLE.assert_same_calls("a credential in what is printed", calls);
}

/// The call of a vector at the provider's own address, which the jail keeps
/// out of reach: the line `--verbose` logs for it shows the whole URL.
fn logged(vector: &Vector) -> Case {
    let mut call = command_line(vector).arg("--verbose");
    if let Some(at) = call.args.iter().position(|arg| arg == "--base-url") {
        call.args.drain(at..at + 2);
    }
    let provider = call.args[0].clone();
    let (variable, key) = key_in_url(&provider);
    call.env(variable, key)
}

/// The providers that put their credential in the URL, and a fake one each.
fn key_in_url(provider: &str) -> (&'static str, &'static str) {
    match provider {
        "telegram" => ("TELEGRAM_BOT_KEY", "000000:FAKETOKEN"),
        _ => ("THESPORTSDB_API_KEY", "FAKEKEY"),
    }
}

fn has_key_in_url(provider: &str) -> bool {
    let spec = apicity_spec::provider(provider).expect("a provider of the spec");
    let mut shapes = spec
        .endpoints
        .iter()
        .filter_map(|row| row.call_shape.as_ref());
    shapes.any(|shape| !shape.injected.is_empty())
}

/// cli-credentials: "masks every factory-injected URL credential in the
/// catalog", with every row that has one.
#[test]
fn credentials_in_urls_are_masked_for_every_endpoint() {
    let providers: Vec<&str> = apicity_spec::provider_names()
        .filter(|name| has_key_in_url(name))
        .collect();
    assert_eq!(providers, ["telegram", "thesportsdb"]);
    // Each provider's vectors that get as far as a request: Telegram refuses
    // the extra field of "full", TheSportsDB needs the data "min" leaves out.
    let calls: Vec<_> = [("min", "telegram"), ("full", "thesportsdb")]
        .into_iter()
        .flat_map(|(name, provider)| {
            let calls = calls_from(name, &[ordinary_answer()], logged);
            calls
                .into_iter()
                .filter(move |call| call.case.args[0] == provider)
        })
        .collect();
    let rows: usize = providers
        .iter()
        .filter_map(|name| apicity_spec::provider(name))
        .map(|spec| spec.endpoints.len())
        .sum();
    assert_eq!(calls.len(), rows, "every endpoint is called");
    ORACLE.assert_same_sweep("a credential in a URL", calls);
}

/// cli-credentials: "keeps the … credential out of both CLI streams", for the
/// provider's own address and for a base of the caller's, and "logs a failed
/// request by error name". The server of the second answers 401.
#[test]
fn credentials_in_urls_are_masked_in_the_log() {
    let call = |args: &str| {
        let case = line(args).arg("--verbose").arg("--json");
        let (variable, key) = key_in_url(&case.args[0]);
        case.env(variable, key)
    };
    let cases = [
        call("telegram getMe"),
        call("telegram getMe --base-url {server}/{token}"),
        call("thesportsdb v1.allSports"),
        call("thesportsdb v1.allSports --base-url {server}/sports"),
    ];
    let refused = |case| Call::new(case, Answer::status_json(401, "{}"));
    ORACLE.assert_same_calls("a masked URL", cases.map(refused).to_vec());
}

/// cli-credentials: "removes signed download credentials only from the logged
/// URL". The download itself asks for the whole address.
#[test]
fn credentials_of_a_signed_download_are_not_logged() {
    let media = NamedResponder::new(
        "a signed link",
        Arc::new(|seen: &Seen| match seen.path() {
            "/media/file.png" => Answer::new(200, "image/png", b"\x89PNG picture"),
            _ => {
                let host = seen.header("host").unwrap_or_default();
                let query = format!("X-Amz-Signature={SECRET}&size=large");
                let link = format!("http://{host}/media/file.png?{query}");
                Answer::json(&json!({"data": [{"url": link}]}).to_string())
            }
        }),
    );
    let data = r#"{"model":"m","prompt":"p"}"#;
    let call = to_server(case(&["openai", "v1.images.generations", "--data", data]))
        .env("OPENAI_API_KEY", "k")
        .arg("--output-dir")
        .arg("out")
        .arg("--verbose")
        .arrange(|root| fs::create_dir(root.join("work/out")).expect("can be made"));
    ORACLE.assert_same_calls("a signed download", vec![Call::with(call, media)]);
}

fn channels() -> Case {
    let data = r#"{"part":"snippet"}"#;
    case(&[
        "youtube",
        "channels.list",
        "--method",
        "GET",
        "--data",
        data,
    ])
}

/// A provider whose credential is optional. cli-credentials, "the vault
/// convention for credential-optional providers", and cli-one-password, "the
/// vault convention by provider class": what the vault lacks is skipped, what
/// it has is used, and an `op` that fails still fails the call.
#[test]
fn credentials_that_are_optional_are_taken_when_there() {
    let other = vault_of(&["OPENAI_API_KEY"]);
    let sports = || with_vault(to_server(line("thesportsdb v1.allSports")));
    let youtube = || with_vault(to_server(channels()));
    let polymarket = || with_vault(status());
    let partial = vault_of(&["POLYMARKET_CLOB_API_KEY", "POLYMARKET_CLOB_API_SECRET"]);
    let token = vault_of(&["YOUTUBE_ACCESS_TOKEN"]);
    let failing = |message: &str| {
        let script = format!("echo \"{message}\" >&2; return 1");
        with_failing_op(sports(), &other, "item", &script)
    };
    ORACLE.assert_same_calls(
        "an optional credential",
        answered(vec![
            with_op(polymarket(), &other),
            with_op(sports(), &other),
            with_op(youtube(), &other),
            with_op(
                with_vault(to_server(line("simplefunctions api.agent.world"))),
                &other,
            ),
            with_op(polymarket(), &partial),
            with_op(polymarket().env("POLYMARKET_SIGNATURE_TYPE", "0"), &partial),
            // An item that is there and empty, and one with a value.
            resolving(youtube(), &token, &[("YOUTUBE_ACCESS_TOKEN", "")]),
            resolving(youtube(), &token, &[("YOUTUBE_ACCESS_TOKEN", "yt-value")]),
            // No `op`, and every way one can fail.
            sports(),
            failing("vault not found"),
            failing("network endpoint does not exist"),
            failing("You are not currently signed in."),
            with_failing_op(
                youtube(),
                &token,
                "inject",
                "echo 'op inject: vault access denied' >&2; return 1",
            ),
        ]),
    );
}

/// cli-one-password: "puts every provider in exactly one class", "fails a
/// credential-required provider on its first absent item" and "skips a
/// credential-optional provider's absent items". One call of every provider
/// with an empty vault.
#[test]
fn one_password_sorts_every_provider_into_its_class() {
    let with_empty_vault = |vector: &Vector| with_op(with_vault(command_line(vector)), "[]");
    let calls = calls_from("min", &[ordinary_answer()], with_empty_vault);
    let calls = first_of_each_provider(calls, 1);
    assert_eq!(calls.len(), apicity_spec::provider_names().count());
    ORACLE.assert_same_sweep("an empty vault", calls);
    // One provider of each class whose item is there: now it is asked for.
    let items = vault_of(&["OPENAI_API_KEY", "YOUTUBE_ACCESS_TOKEN"]);
    let with_item = |case: Case| with_op(with_vault(case), &items);
    ORACLE.assert_same_calls(
        "a vault with the item",
        answered(vec![with_item(openai()), with_item(to_server(channels()))]),
    );
}

const MULTILINE: &[&str] = &[
    "-----BEGIN KEY-----\nfirst\nsecond\n-----END KEY-----\n",
    "\r\nfirst\r\nsecond\r\n",
    "first\nB2_REGION=not-the-other-region\nlast=value",
    "  first\n\n\u{96ea}='quoted'\n  ",
];
const B2_LINES: &str = "B2_ACCESS_KEY_ID=op://test/B2_ACCESS_KEY_ID/password\n\
                        B2_SECRET_ACCESS_KEY=op://test/B2_SECRET_ACCESS_KEY/password\n\
                        B2_REGION=op://test/B2_REGION/password\n";

/// The three values of B2, by references and by the vault convention.
fn both_ways() -> [Case; 2] {
    [b2().file(ENV_FILE, B2_LINES), with_vault(b2())]
}

fn b2_items() -> String {
    vault_of(&["B2_ACCESS_KEY_ID", "B2_SECRET_ACCESS_KEY", "B2_REGION"])
}

/// cli-one-password-multiline: "preserves value bytes in one batch". The
/// value of several lines is a secret that signs; its neighbours are read
/// around it.
#[test]
fn one_password_keeps_the_bytes_of_a_value() {
    let cases = MULTILINE.iter().flat_map(|value| {
        both_ways().map(|call| {
            let values = [
                ("B2_ACCESS_KEY_ID", "the-id"),
                ("B2_SECRET_ACCESS_KEY", *value),
                ("B2_REGION", "the-region"),
            ];
            resolving(call, &b2_items(), &values)
        })
    });
    ORACLE.assert_same_calls(
        "a value of several lines",
        signed(cases.collect(), MULTILINE),
    );
}

/// An `op inject` that answers every variable with one value and then breaks
/// the frame around the values, each in its own way.
const COLLISION: &str = r#"while IFS= read -r line; do
  case "$line" in
    __*) frame="$line"; echo "$line" ;;
    *'={{ '*)
      echo "${line%%=*}=synthetic-private-value"
      if [ -z "$once" ]; then once=1; echo "$frame"; echo; fi ;;
    *) printf '%s\n' "$line" ;;
  esac
done < "$3"
"#;
const TRUNCATED: &str = r#"end='
'
while IFS= read -r line; do
  if [ -n "$started" ]; then printf '%s' "$between$held"; between="$end"; fi
  started=1
  case "$line" in
    *'={{ '*) held="${line%%=*}=synthetic-private-value" ;;
    *) held="$line" ;;
  esac
done < "$3"
"#;
const WRONG_KEY: &str = r#"while IFS= read -r line; do
  case "$line" in
    B2_REGION=*) echo "OTHER_KEY=synthetic-private-value" ;;
    *'={{ '*) echo "${line%%=*}=synthetic-private-value" ;;
    *) printf '%s\n' "$line" ;;
  esac
done < "$3"
"#;
const NUL: &str = r#"while IFS= read -r line; do
  case "$line" in
    *'={{ '*) printf '%s=synthetic-private-value\000tail\n' "${line%%=*}" ;;
    *) printf '%s\n' "$line" ;;
  esac
done < "$3"
"#;

/// cli-one-password-multiline: "rejects … output without exporting or
/// disclosing a value".
#[test]
fn one_password_refuses_a_broken_batch() {
    let cases = [COLLISION, TRUNCATED, WRONG_KEY, NUL]
        .iter()
        .flat_map(|script| {
            both_ways().map(|call| with_failing_op(call, &b2_items(), "inject", script))
        });
    ORACLE.assert_same_calls("a broken batch", signed(cases.collect(), MULTILINE));
}

const SIGNATURE_TYPE: &str = "POLYMARKET_SIGNATURE_TYPE";

/// The trading credentials, and no signature type.
fn trading(case: Case) -> Case {
    let mut case = with_credentials(case, "polymarket");
    case.env.retain(|(name, _)| name != SIGNATURE_TYPE);
    case
}

/// A call that sends the signature type it was configured with. Polymarket
/// has an address of its own for each API and takes no `--base-url`: the log
/// says what was asked for.
fn balance() -> Case {
    let data = r#"{"asset_type":"COLLATERAL"}"#;
    let args = ["polymarket", "clob.balanceAllowance", "--method", "GET"];
    case(&args).arg("--data").arg(data).arg("--verbose")
}

/// A public Polymarket call, logged for the same reason.
fn status() -> Case {
    line("polymarket gamma.status --verbose")
}

/// cli-provider-settings, "%s setting %s": the six tests of one setting. The
/// call must work when the setting has `value`.
fn each_source_of(name: &str, value: &str, call: &dyn Fn() -> Case) -> Vec<Case> {
    let file = "op://Settings/file/field";
    let process = "op://Settings/process/field";
    let values = [(name, value)];
    let in_file = |value: &str| call().file(ENV_FILE, &format!("{name}={value}\n"));
    vec![
        resolving(in_file(file), "[]", &values),
        resolving(call().env(name, process), "[]", &values),
        resolving(in_file(file).env(name, value), "[]", &[]),
        with_failing_op(
            in_file(file),
            "[]",
            "inject",
            "echo 'synthetic failure' >&2; return 1",
        ),
        resolving(in_file(file).env(name, process), "[]", &values),
        resolving(in_file(value).env(name, process), "[]", &[]),
    ]
}

#[test]
fn provider_settings_of_s3_and_b2_resolve_like_credentials() {
    const SECRETS: &[&str] = &["the-secret"];
    let s3 = || {
        line("s3 buckets.list")
            .env("S3_ACCESS_KEY_ID", "the-id")
            .env("S3_SECRET_ACCESS_KEY", SECRETS[0])
    };
    let s3_at_server = || s3().env("S3_ENDPOINT", "{server}");
    let b2 = || {
        line("b2 buckets.list")
            .env("B2_ACCESS_KEY_ID", "the-id")
            .env("B2_SECRET_ACCESS_KEY", SECRETS[0])
            .env("B2_REGION", "us-west-004")
    };
    let mut cases = each_source_of("S3_REGION", "eu-west-1", &s3_at_server);
    cases.extend(each_source_of("S3_ENDPOINT", "{server}", &s3));
    cases.extend(each_source_of("B2_ENDPOINT", "{server}", &b2));
    ORACLE.assert_same_calls("a setting of s3 or b2", signed(cases, SECRETS));
}

#[test]
fn provider_settings_of_flow2api_and_polymarket_resolve_like_credentials() {
    let flow2api = || line("flow2api v1.models --method GET").env("FLOW2API_API_KEY", "k");
    let mut cases = each_source_of("FLOW2API_BASE_URL", "{server}/flow", &flow2api);
    cases.extend(each_source_of(SIGNATURE_TYPE, "2", &|| trading(balance())));
    ORACLE.assert_same_calls("a setting of flow2api or polymarket", answered(cases));
}

/// cli-provider-settings: "does not add settings to required credentials or
/// vault-convention lookup" and "does not introduce a new … input".
#[test]
fn provider_settings_are_not_required_and_not_looked_up() {
    let keys = |case: Case| {
        case.env("S3_ACCESS_KEY_ID", "the-id")
            .env("S3_SECRET_ACCESS_KEY", "secret-literal")
    };
    let other = |name: &str| format!("{name}=op://V/item/field\n");
    let with_key = |name: &str| format!("{name}=op://V/key/field\n");
    // The vault has every setting too; only the missing credential is asked for.
    let everything = vault_of(&["S3_SECRET_ACCESS_KEY", "S3_REGION", "S3_ENDPOINT"]);
    let mut calls = signed(
        vec![
            with_op(with_vault(keys(s3())), "[]"),
            with_op(
                with_vault(s3().env("S3_ACCESS_KEY_ID", "the-id")),
                &everything,
            ),
        ],
        BUNDLE,
    );
    calls.extend(answered(vec![
        keys(line("providers --json"))
            .env("B2_ACCESS_KEY_ID", "id")
            .env("B2_SECRET_ACCESS_KEY", "secret")
            .env("B2_REGION", "us-west-004"),
        line("providers --json").env("S3_REGION", "eu-west-1"),
        with_op(
            fireworks()
                .env("FIREWORKS_API_KEY", "k")
                .file(ENV_FILE, &other("FIREWORKS_ACCOUNT_ID")),
            "[]",
        ),
        with_op(
            to_server(line("xai v1.models --method GET"))
                .env("XAI_API_KEY", "k")
                .file(ENV_FILE, &other("XAI_MANAGEMENT_API_KEY")),
            "[]",
        ),
        // The key is a reference as well: it is resolved and the other is not.
        with_op(
            fireworks().file(
                ENV_FILE,
                &(with_key("FIREWORKS_API_KEY") + &other("FIREWORKS_ACCOUNT_ID")),
            ),
            "[]",
        ),
        with_op(
            to_server(line("xai v1.models --method GET")).file(
                ENV_FILE,
                &(with_key("XAI_API_KEY") + &other("XAI_MANAGEMENT_API_KEY")),
            ),
            "[]",
        ),
    ]));
    ORACLE.assert_same_calls("a setting that is not needed", calls);
}

/// cli-env-file: "parseEnvFile", "loadEnvFile" and "envFileReferences". Every
/// file is read by one call for each provider it names.
#[test]
fn env_files_are_read_line_by_line() {
    let plain = "# providers\n\nOPENAI_API_KEY=sk-openai\n  XAI_API_KEY = xai-key  \n\
                 not-an-assignment\n=no-key";
    let quoted = "OPENAI_API_KEY=\"sk-openai\"\nXAI_API_KEY='xai-key'\n\
                  ANTHROPIC_API_KEY=\"mismatched'";
    let mixed = "OPENAI_API_KEY=op://Apicity/OPENAI_API_KEY/password\nXAI_API_KEY=xai-key";
    let references = "OPENAI_API_KEY=op://Apicity/OPENAI/password\n\
                      XAI_API_KEY=xai-literal\n\
                      OPENAI_API_KEY=op://Other/OPENAI/password\n\
                      # FIREWORKS_API_KEY=op://Apicity/commented/password\n\
                      FIREWORKS_API_KEY=\"op://Apicity/FIREWORKS_AI_API_KEY/password\"";
    let xai = || to_server(line("xai v1.models --method GET"));
    let anthropic = || to_server(line("anthropic v1.models.list --method GET"));
    let cases = [
        (openai(), plain),
        (xai(), plain),
        (openai(), quoted),
        (xai(), quoted),
        (anthropic(), quoted),
        (openai(), mixed),
        (xai(), mixed),
        (openai(), references),
        (xai(), references),
        (fireworks(), references),
    ];
    let reads = |(call, content): (Case, &str)| with_op(call.file(ENV_FILE, content), "[]");
    ORACLE.assert_same_calls("an env file", answered(cases.map(reads).to_vec()));
}

fn setup() -> Case {
    line("setup 1password --no-verify --op-vault Apicity --op-token env:OP_SERVICE_ACCOUNT_TOKEN")
}

/// cli-env-file, "the env-file editor", and the merging tests of cli-setup:
/// the file `setup 1password` leaves behind, which is compared whole. The
/// second run of the same command gets the first one's file.
#[test]
fn env_files_are_edited_line_by_line() {
    let once = "# mine\r\nKIE_API_KEY=abc\nAPICITY_OP_VAULT=Apicity\n\
                APICITY_OP_SERVICE_TOKEN=env:OP_SERVICE_ACCOUNT_TOKEN\n";
    let written = [
        "",
        "# mine\nKIE_API_KEY=abc\nAPICITY_OP_VAULT=Old\n\n# tail\n",
        "APICITY_OP_VAULT=Old\nKIE_API_KEY=abc\nAPICITY_OP_VAULT=Older\n",
        "APICITY_OP_VAULT=Old\r\nKIE_API_KEY=abc\r\nAPICITY_OP_VAULT=Older\r\n",
        "# APICITY_OP_VAULT=commented\n",
        "KIE_API_KEY=abc\r\nAPICITY_OP_VAULT=Old\r\nX=1",
        "# mine\r\nKIE_API_KEY=abc\nAPICITY_OP_VAULT=Old",
        once,
        "  APICITY_OP_VAULT = abc \n# APICITY_OP_VAULT=Old\n\n=no-key\nnot-an-assignment\n",
    ];
    let removed = [
        "# mine\nAPICITY_OP_SERVICE_TOKEN=t\nKIE_API_KEY=abc\nAPICITY_OP_VAULT=Apicity\n\
         APICITY_OP_SERVICE_TOKEN=again\n# APICITY_OP_VAULT=kept\n",
        "KIE_API_KEY=abc",
    ];
    let mut cases: Vec<Case> = written
        .iter()
        .map(|content| setup().file(ENV_FILE, content))
        .collect();
    cases.extend(removed.map(|content| line("setup 1password --remove").file(ENV_FILE, content)));
    cases.push(
        setup()
            .file(ENV_FILE, "# mine\nKIE_API_KEY=abc\nAPICITY_OP_VAULT=Old\n")
            .arrange(|root| {
                let mode = fs::Permissions::from_mode(0o640);
                fs::set_permissions(root.join(ENV_FILE), mode).expect("a settable mode");
            }),
    );
    ORACLE.assert_same_calls("an edited env file", answered(cases));
}

/// cli-env-file, "Polymarket public signature configuration".
#[test]
fn polymarket_signature_types_are_checked_and_sent() {
    let secrets = apicity_spec::provider("polymarket")
        .map(|spec| spec.extra_env_vars.as_slice())
        .expect("a provider of the spec");
    let placeholder = || status().env("POLYMARKET_CLOB_API_KEY", "test-placeholder");
    // The vault has every item, and one for the signature type, which is
    // never asked for.
    let names: Vec<&str> = secrets
        .iter()
        .map(String::as_str)
        .chain([SIGNATURE_TYPE])
        .collect();
    let held = trading(Case::default()).env;
    let values: Vec<(&str, &str)> = held
        .iter()
        .map(|(name, value)| (name.as_str(), value.as_str()))
        .collect();
    let filled = |case: Case| resolving(with_vault(case), &vault_of(&names), &values);
    let mut cases: Vec<Case> = ["0", "1", "2", "3"]
        .iter()
        .map(|kind| trading(balance()).env(SIGNATURE_TYPE, kind))
        .collect();
    cases.extend(["03", "3 ", "4"].map(|kind| placeholder().env(SIGNATURE_TYPE, kind)));
    cases.push(placeholder());
    cases.push(filled(
        balance().file(ENV_FILE, &format!("{SIGNATURE_TYPE}=3\n")),
    ));
    cases.push(filled(balance().env(SIGNATURE_TYPE, "2")));
    cases.push(names.iter().fold(status(), |case, name| case.env(name, "")));
    ORACLE.assert_same_calls("a signature type", answered(cases));
}

/// cli-setup, "apicity setup 1password": the file is never an input, both
/// inputs must be one line, and the other forms never open the file.
#[test]
fn setup_1password_keeps_to_its_own_inputs_and_file() {
    let held = |case: Case| case.file(ENV_FILE, &format!("# sentinel\n{PAIR_LINES}"));
    let args = ["setup", "1password", "--no-verify", "--op-vault"];
    let probe = || {
        line("setup 1password --op-vault Apicity --op-token env:T").env("T", "ops_resolved_value")
    };
    let broken =
        |vault: &str, token: &str| held(case(&args).arg(vault).arg("--op-token").arg(token));
    ORACLE.assert_same_calls(
        "the inputs of setup 1password",
        answered(vec![
            held(line("setup 1password --no-verify")),
            held(line("setup 1password --no-verify"))
                .env("APICITY_OP_VAULT", "FromEnv")
                .env("APICITY_OP_SERVICE_TOKEN", "env:OP_SERVICE_ACCOUNT_TOKEN"),
            broken("A\nKIE_API_KEY=x", "env:OP_SERVICE_ACCOUNT_TOKEN"),
            broken("Apicity", "ops_token\r"),
            held(line("setup --remove --json")),
            held(line("setup claude --remove --json")),
            held(line("setup 1password --remove --json")),
            // The probe, by an `op` that says what it was given: its streams,
            // and its time.
            with_failing_op(
                probe().stdin("typed at the program\n").tty(),
                "[]",
                "item",
                WATCHES_ITS_STREAMS,
            ),
            with_failing_op(probe(), "[]", "item", &stays(8, 12)),
        ]),
    );
}

const SKILL_DIR: &str = "home/.agents/skills/apicity";
const PLUGINS: &str = "home/.claude/plugins/installed_plugins.json";

/// A machine on which nothing is left to do: every provider has its
/// variables, and both agents have the plugin and the skill of this version.
fn complete_host(case: Case) -> Case {
    let version = env!("CARGO_PKG_VERSION");
    let record = json!({"version": 2, "plugins": {"apicity@apicity": [{"version": version}]}});
    every_variable()
        .iter()
        .fold(case, |case, name| case.env(name, "k"))
        .file(&format!("{SKILL_DIR}/SKILL.md"), "the skill\n")
        .file(&format!("{SKILL_DIR}/.managed-by-apicity"), "")
        .file(&format!("{SKILL_DIR}/.installed-version"), version)
        .file(PLUGINS, &record.to_string())
        .file("home/.codex/config.toml", "")
        .arrange(|root| {
            fs::create_dir(root.join("home/.claude/skills")).expect("can be made");
            let link = root.join("home/.claude/skills/apicity");
            symlink("../../.agents/skills/apicity", link).expect("a link can be made");
        })
}

/// The Node Version row differs on purpose: see `agents.rs`.
fn doctor_difference(call: &Call) -> Option<String> {
    let server = Server::start(call.respond.clone());
    let typescript = ORACLE.typescript_call_transformed("doctor", call, &server, |mut outcome| {
        let output = common::output(Command::new(node()).arg("--version")).expect("node answers");
        let version = String::from_utf8_lossy(&output.stdout).trim().to_string();
        outcome.outcome.stdout = outcome.outcome.stdout.replacen(&version, "not used", 1);
        outcome
    });
    let rust = run_call(Cli::Rust, call, &server);
    judge(&call.case, &typescript, &rust)
}

/// cli-doctor, and the doctor test of cli-credentials: a vault that holds
/// everything, variables that come from elsewhere, a listing that quotes the
/// token, the paygate file an env file names, a missing Codex skill, a plugin
/// record with no version, and a host with nothing to do.
#[test]
fn doctor_reads_what_a_call_reads() {
    let doctor = || line("doctor --json");
    let vault = "APICITY_OP_VAULT=Apicity\nAPICITY_OP_SERVICE_TOKEN=env:OP_TEST_TOKEN\n";
    let with_token = || doctor().env("OP_TEST_TOKEN", "ops_test_value");
    let token_alone = || with_token().env("APICITY_OP_SERVICE_TOKEN", "env:OP_TEST_TOKEN");
    let elsewhere = format!("{vault}{FIREWORKS_LINE}XAI_API_KEY=xai-literal-sentinel\n");
    let quotes = format!("echo '[ERROR] token {TOKEN} rejected' >&2; return 1");
    let literal = format!("APICITY_OP_VAULT=Apicity\nAPICITY_OP_SERVICE_TOKEN={TOKEN}\n");
    let paygate = |case: Case, named: &str| {
        case.file(
            ENV_FILE,
            &format!("APICITY_PAYGATE_SECRET_FILE={{sandbox}}/work/{named}\n"),
        )
        .file("work/paygate.secret", "shared-secret\n")
        .file("work/empty.secret", "  \n")
    };
    let calls = answered(vec![
        with_op(
            with_token().file(ENV_FILE, vault),
            &vault_of(&every_variable()),
        ),
        with_op(
            with_token()
                .file(ENV_FILE, &elsewhere)
                .env("OPENAI_API_KEY", "sk-process-sentinel"),
            "[]",
        ),
        with_failing_op(doctor().file(ENV_FILE, &literal), "[]", "item", &quotes),
        paygate(doctor(), "paygate.secret"),
        paygate(doctor(), "empty.secret"),
        paygate(doctor(), "empty.secret").env(
            "APICITY_PAYGATE_SECRET_FILE",
            "{sandbox}/work/paygate.secret",
        ),
        doctor()
            .env("OPENAI_API_KEY", SECRET)
            .file(&format!("{SKILL_DIR}/SKILL.md"), "hand authored\n"),
        // Codex with no skill, and a plugin record that has no version.
        doctor().file("home/.codex/config.toml", ""),
        complete_host(doctor()).file(
            PLUGINS,
            r#"{"version":2,"plugins":{"apicity@apicity":[{"scope":"user"}]}}"#,
        ),
        complete_host(doctor()),
        complete_host(line("doctor")).tty(),
        line("doctor")
            .file(&format!("{SKILL_DIR}/SKILL.md"), "hand authored\n")
            .tty(),
        // Files with secrets in them, and an `op` nothing needs.
        with_op(
            doctor()
                .env("APICITY_ENV_FILE", "keys.env")
                .env("APICITY_PAYGATE_SECRET_FILE", "paygate.secret")
                .file(
                    "work/keys.env",
                    &format!("OPENAI_API_KEY={SECRET}\n{FIREWORKS_LINE}"),
                )
                .file("work/paygate.secret", "shared-secret\n"),
            "[]",
        ),
        // What `op` is given: its streams, and its time.
        with_failing_op(
            with_token()
                .file(ENV_FILE, vault)
                .stdin("typed at the program\n")
                .tty(),
            "[]",
            "item",
            WATCHES_ITS_STREAMS,
        )
        .file("op/--version.sh", WATCHES_ITS_STREAMS),
        // A token and no vault: `op --version` is all that runs.
        with_failing_op(
            token_alone().stdin("typed at the program\n").tty(),
            "[]",
            "--version",
            WATCHES_ITS_STREAMS,
        ),
        with_failing_op(token_alone(), "[]", "--version", &stays(3, 7)),
        with_failing_op(
            with_token().file(ENV_FILE, vault),
            "[]",
            "item",
            &stays(8, 12),
        ),
    ]);
    require_network_jail();
    let reports = check_all(&calls, doctor_difference);
    assert_no_reports("doctor", calls.len(), reports);
}

fn repository_file(path: &str) -> String {
    fs::read_to_string(repo_root().join(path)).expect("a file of this repository")
}

/// cli-skill, and "reads the repository's skill byte-for-byte" of
/// cli-skill-install: the text the program prints, held to what makes it
/// usable. `agents.rs` compares the same text with the TypeScript program's.
#[test]
fn skill_it_prints_keeps_its_contract() {
    require_network_jail();
    let skill = run(Cli::Rust, &line("skill")).stdout;
    assert_eq!(skill, repository_file("skills/apicity/SKILL.md"));
    assert!(skill.len() <= 65_536, "{} bytes", skill.len());

    let (front, body) = skill
        .strip_prefix("---\n")
        .and_then(|rest| rest.split_once("\n---\n"))
        .expect("front matter");
    assert!(front.lines().any(|line| line == "name: apicity"));
    let (_, described) = front.split_once("description: |\n").expect("a block");
    let (description, triggers) = described.split_once("\ntriggers:\n").expect("a list");
    assert!(description.trim().len() > 80, "{description}");
    assert!(description.to_lowercase().contains("provider api"));
    assert!(triggers.lines().any(|line| line.trim() == "- apicity"));

    let sections: Vec<&str> = body
        .lines()
        .filter_map(|line| line.strip_prefix("## "))
        .collect();
    assert_eq!(
        sections,
        [
            "Agent Invariants",
            "Output and exit codes",
            "Quick Reference",
            "Decision Tree",
            "Provider Reference",
            "Credentials and configuration",
            "Paid endpoints",
            "Troubleshooting",
        ]
    );

    let words: Vec<&str> = body
        .split(|letter: char| letter.is_whitespace() || "`|(\"'".contains(letter))
        .filter(|word| !word.is_empty())
        .collect();
    let calls: BTreeSet<(&str, &str)> = words
        .windows(3)
        .filter(|three| three[0] == "apicity" && apicity_spec::provider(three[1]).is_some())
        .filter(|three| !three[2].starts_with(['-', '<']))
        .map(|three| (three[1], three[2]))
        .collect();
    assert!((1..=150).contains(&calls.len()), "{} calls", calls.len());
}

/// cli-plugin, ".claude-plugin manifests": what Claude Code reads to install
/// this program's plugin, and the version it must share with the program.
#[test]
fn plugin_is_the_one_of_this_program() {
    require_network_jail();
    let read = |path: &str| -> Value {
        serde_json::from_str(&repository_file(&format!(".claude-plugin/{path}"))).expect("JSON")
    };
    let plugin = read("plugin.json");
    let version = run(Cli::Rust, &line("--version")).stdout;
    assert_eq!(plugin["version"], version.trim());
    let home = "https://github.com/justintanner/apicity";
    assert_eq!(plugin["name"], "apicity");
    assert_eq!(plugin["license"], "MIT");
    assert_eq!(plugin["homepage"], home);
    assert_eq!(plugin["repository"], home);
    assert_eq!(plugin["author"]["name"], "Justin Tanner");
    let described = |value: &Value| {
        value["description"]
            .as_str()
            .unwrap_or_default()
            .to_string()
    };
    assert!(described(&plugin).contains("apicity CLI"));

    let marketplace = read("marketplace.json");
    assert_eq!(marketplace["name"], "apicity");
    assert!(!described(&marketplace).is_empty());
    assert_eq!(marketplace["owner"]["name"], "Justin Tanner");
    let listed = marketplace["plugins"].as_array().expect("a list");
    assert_eq!(listed.len(), 1);
    assert_eq!(listed[0]["name"], "apicity");
    assert_eq!(listed[0]["source"], "./");
    assert_eq!(listed[0]["category"], "development");

    let hooks = read("hooks/hooks.json");
    let start = hooks["hooks"]["SessionStart"].as_array().expect("a list");
    assert_eq!(start.len(), 1);
    assert_eq!(
        start[0]["hooks"][0],
        json!({
            "type": "command",
            "command": "${CLAUDE_PLUGIN_ROOT}/hooks/session-start.sh",
            "timeout": 5,
        })
    );

    let link = repo_root().join(".claude-plugin/skills/apicity");
    let target = fs::read_link(&link).expect("a link");
    assert_eq!(target, Path::new("../../skills/apicity"));
    assert_eq!(
        repository_file(".claude-plugin/skills/apicity/SKILL.md"),
        run(Cli::Rust, &line("skill")).stdout
    );
}

/// cli-plugin: "ships the hook executable and syntactically valid" and "names
/// the install command when the CLI is not on PATH".
#[test]
fn plugin_hook_says_how_to_install_the_program() {
    let hook = repo_root().join(".claude-plugin/hooks/session-start.sh");
    let mode = fs::metadata(&hook)
        .expect("the hook is there")
        .permissions();
    assert_ne!(mode.mode() & 0o111, 0);
    let sandbox = Sandbox::new();
    sandbox.link_tools(&["/bin/bash", "/bin/cat"]);
    let say = |command: &mut Command| {
        let started = command.env_clear().env("PATH", sandbox.search_path());
        let output = common::output(started).expect("bash starts");
        assert!(output.status.success(), "{output:?}");
        assert!(output.stderr.is_empty(), "{output:?}");
        String::from_utf8_lossy(&output.stdout).into_owned()
    };
    let checked = say(Command::new(sandbox.root.join("bin/bash"))
        .arg("-n")
        .arg(&hook));
    assert_eq!(checked, "");
    assert_eq!(
        say(&mut Command::new(&hook)),
        "<hook-output>\napicity plugin active \u{2014} CLI not found on PATH.\n\
         Install: npm install -g @apicity/cli\n</hook-output>\n"
    );
}

/// How often the Rust files below `dir` read stdin, by file name.
fn readers_of_stdin(dir: &Path) -> Vec<String> {
    let mut readers = Vec::new();
    for entry in fs::read_dir(dir).expect("the source") {
        let path = entry.expect("an entry").path();
        if path.is_dir() {
            readers.extend(readers_of_stdin(&path));
            continue;
        }
        let text = fs::read_to_string(&path).expect("a source file");
        let name = path.file_name().unwrap_or_default().to_string_lossy();
        readers.extend(text.matches("io::stdin()").map(|_| name.to_string()));
    }
    readers
}

/// cli-credentials, "non-interactive": nothing in the program asks a person.
/// One place reads stdin, for `--data -`, and no library for prompts is used.
#[test]
fn credentials_are_never_asked_for_at_a_prompt() {
    let crate_root = Path::new(env!("CARGO_MANIFEST_DIR"));
    assert_eq!(readers_of_stdin(&crate_root.join("src")), ["args.rs"]);
    let manifest = fs::read_to_string(crate_root.join("Cargo.toml")).expect("the manifest");
    for library in ["dialoguer", "inquire", "rustyline", "rpassword", "readline"] {
        assert!(!manifest.contains(library), "{library}");
    }
}
