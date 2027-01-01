//! Tier 3, differential: local files in a request. `{"$file": "<path>"}` at
//! a declared file argument becomes the file's bytes; everything else about
//! it is refused with the same words, before anything is sent.

#![cfg(unix)]

use std::fs;
use std::os::unix::fs::{symlink, PermissionsExt};
use std::path::Path;

use crate::common;
use common::calls::{run_call, to_server, Call};
use common::oracle::Oracle;
use common::server::{Answer, Server};
use common::{case, Case, Cli};

static ORACLE: Oracle = Oracle::new(module_path!());

const ANSWER: &str = r#"{"id":"file_1","type":"file"}"#;

fn anthropic(data: &str) -> Case {
    to_server(case(&[
        "anthropic",
        "v1.files",
        "--method",
        "POST",
        "--data",
        data,
    ]))
    .env("ANTHROPIC_API_KEY", "test-key")
    .file("work/a.txt", "hello\n")
}

fn xai(data: &str) -> Case {
    to_server(case(&[
        "xai", "v1.files", "--method", "POST", "--data", data,
    ]))
    .env("XAI_API_KEY", "test-key")
    .file("work/a.txt", "hello\n")
}

fn answered(cases: Vec<Case>) -> Vec<Call> {
    cases
        .into_iter()
        .map(|case| Call::new(case, Answer::json(ANSWER)))
        .collect()
}

#[test]
fn a_file_is_sent_the_same() {
    let mut cases = vec![
        anthropic(r#"{"file":{"$file":"a.txt"}}"#),
        anthropic(r#"{"$file":"a.txt"}"#),
        anthropic(r#"{"file":{"$file":"./a.txt","name":"b.md"}}"#),
        anthropic(r#"{"file":{"$file":"a.txt","type":"Application/X-Thing"}}"#),
        anthropic(r#"{"file":{"$file":"a.txt","name":"quo\"te é ☃.txt","type":""}}"#),
        anthropic(r#"{"file":{"$file":"{sandbox}/work/a.txt"}}"#),
        anthropic(r#"{"file":{"$file":"../work/a.txt"}}"#),
        anthropic(r#"{"file":{"$file":"a.txt"},"extra":1}"#),
        anthropic(r#"{"file":{"$file":"a.txt"}}"#).arg("--verbose"),
        anthropic(r#"{"file":{"$file":"a.txt","name":"b.md"}}"#)
            .arg("--json")
            .tty(),
        xai(r#"{"file":{"$file":"a.txt"}}"#),
        xai(r#"{"file":{"$file":"a.txt"},"filename":"renamed.txt"}"#),
        xai(r#"{"file":{"$file":"a.txt"},"filename":"renamed.txt","purpose":"assistants"}"#),
        xai(r#"{"file":{"$file":"a.txt"},"purpose":"assistants"}"#).arg("--verbose"),
        xai(r#"{"file":{"$file":"a.txt"}}"#)
            .arg("--filename")
            .arg("flag.txt"),
        xai(r#"{"file":{"$file":"a.txt"},"purpose":"two\nlines\r\nand\rmore\n"}"#),
        xai(r#"{"file":{"$file":"a.txt"},"filename":"two\nlines.txt"}"#),
        xai(r#"{"file":{"$file":"a.txt"},"filename":""}"#),
        anthropic(r#"{"file":{"$file":"a.txt","name":""}}"#),
    ];
    // The type each extension stands for, and content that is not text.
    for name in [
        "x.md",
        "x.csv",
        "x.json",
        "x.jsonl",
        "x.pdf",
        "x.zip",
        "x.png",
        "x.JPG",
        "x.jpeg",
        "x.webp",
        "x.gif",
        "x.bin",
        "noext",
        ".hidden",
        "a b.txt",
        "ünï.txt",
    ] {
        let data = format!(r#"{{"file":{{"$file":"{name}"}}}}"#);
        cases.push(anthropic(&data).bytes_file(&format!("work/{name}"), b"\x00\xff\xfebytes\r\n"));
    }
    cases.push(anthropic(r#"{"file":{"$file":"empty.txt"}}"#).file("work/empty.txt", ""));
    cases.push(
        anthropic(r#"{"file":{"$file":"link.txt"}}"#).arrange(|root: &Path| {
            symlink("a.txt", root.join("work/link.txt")).expect("a link must be creatable");
        }),
    );
    ORACLE.assert_same_calls("a file argument", answered(cases));
}

/// The upload never leaves this machine; `--verbose` shows where it was meant
/// to go.
#[test]
fn a_bin_nobody_named_is_made_up_the_same() {
    let upload = case(&["free-media-upload", "filebin.upload", "--verbose", "--data"])
        .arg(r#"{"file":"text","bin":null,"filename":"b.txt"}"#);
    let call = Call::new(upload, Answer::json(ANSWER));
    let rust = run_call(Cli::Rust, &call, &Server::start(call.respond.clone()));
    assert!(
        rust.outcome
            .stderr
            .contains("https://filebin.net/apicity-<BIN>/b.txt"),
        "{}",
        rust.outcome.stderr
    );
    ORACLE.assert_same_calls("a bin without a name", vec![call]);
}

#[test]
fn a_request_with_a_file_comes_from_every_source() {
    let with_file = |args: &[&str]| {
        to_server(case(args))
            .env("ANTHROPIC_API_KEY", "test-key")
            .file("work/a.txt", "hello\n")
            .file("work/body.json", r#"{"file":{"$file":"a.txt"}}"#)
    };
    let base = ["anthropic", "v1.files", "--method", "POST"];
    let and = |more: &[&str]| -> Case {
        let args: Vec<&str> = base.iter().chain(more).copied().collect();
        with_file(&args)
    };
    ORACLE.assert_same_calls(
        "where the request comes from",
        answered(vec![
            and(&["--data-file", "body.json"]),
            and(&["--data", "-"]).stdin(r#"{"file":{"$file":"a.txt"}}"#),
            and(&["--data-file", "-"]).stdin(r#"{"file":{"$file":"a.txt"}}"#),
            and(&["--file", r#"{"$file":"a.txt"}"#]),
            and(&["--file", "a.txt"]),
            and(&["--data", r#"{"file":{"$file":"a.txt"}}"#, "--file", "a.txt"]),
            and(&[]),
        ]),
    );
}

#[test]
fn skill_files_are_sent_the_same() {
    let skills = |data: &str| {
        to_server(case(&["anthropic", "v1.skills.create", "--data", data]))
            .env("ANTHROPIC_API_KEY", "test-key")
            .file("work/SKILL.md", "---\nname: x\n---\n")
            .file("work/run.sh", "echo\n")
    };
    let cases = [
        r#"{"displayTitle":"T","files":[{"path":"x/SKILL.md","data":{"$file":"SKILL.md"}}]}"#,
        r#"{"display_title":"T","files":[{"path":"x/SKILL.md","data":{"$file":"SKILL.md"}},{"path":"x/run.sh","data":{"$file":"run.sh","type":"text/x-sh"}}]}"#,
        r#"{"displayTitle":"T","files":[]}"#,
        r#"{"displayTitle":"T","files":"SKILL.md"}"#,
        r#"{"displayTitle":"T"}"#,
        r#"{"displayTitle":"T","files":[{"data":{"$file":"SKILL.md"}}]}"#,
        r#"{"displayTitle":"T","files":[{"path":"x/","data":{"$file":"SKILL.md"}}]}"#,
        r#"{"displayTitle":"T","files":[{"path":"x/SKILL.md","data":"text"}]}"#,
        r#"{"displayTitle":"T","files":[{"path":"x/SKILL.md","data":{"$file":"missing.md"}}]}"#,
        r#"{"files":[{"path":"x/SKILL.md","data":{"$file":"SKILL.md"}}]}"#,
    ];
    let mut calls = answered(cases.iter().map(|data| skills(data)).collect());
    calls.extend(answered(vec![to_server(case(&[
        "anthropic",
        "v1.skills.versions.create",
        "--id",
        "skill_1",
        "--data",
        r#"{"files":[{"path":"x/SKILL.md","data":{"$file":"SKILL.md"}}]}"#,
    ]))
    .env("ANTHROPIC_API_KEY", "test-key")
    .file("work/SKILL.md", "---\nname: x\n---\n")]));
    ORACLE.assert_same_calls("skill files", calls);
}

#[test]
fn a_bad_file_reference_is_refused_the_same() {
    let references = [
        r#"{"file":"a.txt"}"#,
        r#"{"file":null}"#,
        r#"{"file":{}}"#,
        r#"{"file":{"$file":""}}"#,
        r#"{"file":{"$file":7}}"#,
        r#"{"file":{"$file":"a.txt","mode":1}}"#,
        r#"{"file":{"$file":"a.txt","name":""}}"#,
        r#"{"file":{"$file":"a.txt","name":"dir/b.txt"}}"#,
        r#"{"file":{"$file":"a.txt","name":"dir\\b.txt"}}"#,
        r#"{"file":{"$file":"a.txt","name":"b\n.txt"}}"#,
        r#"{"file":{"$file":"a.txt","name":null}}"#,
        r#"{"file":{"$file":"a.txt","type":7}}"#,
        r#"{"file":{"$file":"a.txt","type":"é"}}"#,
        r#"{"file":{"$file":"missing.txt"}}"#,
        r#"{"file":{"$file":"."}}"#,
        r#"{"file":{"$file":".."}}"#,
        r#"{"file":{"$file":"/dev/null"}}"#,
        r#"{"file":{"$file":"a.txt/b"}}"#,
        r#"{"file":{"$file":"a.txt"},"other":{"$file":"a.txt"}}"#,
        r#"{"file":{"$file":"a.txt"},"other":[{"deep":{"$file":"a.txt"}}]}"#,
        r#"{"other":{"$file":"a.txt"}}"#,
        r#"[{"$file":"a.txt"}]"#,
        r#""a.txt""#,
        "7",
        "null",
        "{}",
    ];
    let mut cases: Vec<Case> = references.iter().map(|data| anthropic(data)).collect();
    cases.extend(references.iter().map(|data| xai(data)));
    cases.extend([
        xai(r#"{"file":{"$file":"a.txt"},"filename":""}"#),
        xai(r#"{"file":{"$file":"a.txt"},"filename":"x/"}"#),
        xai(r#"{"file":{"$file":"a.txt"},"filename":7}"#),
        xai(r#"{"file":{"$file":"a.txt"},"filename":"x/y"}"#),
        // An endpoint that declares no file argument takes none.
        to_server(case(&[
            "openai",
            "v1.files",
            "--method",
            "POST",
            "--data",
            r#"{"file":{"$file":"a.txt"},"purpose":"batch"}"#,
        ]))
        .env("OPENAI_API_KEY", "test-key")
        .file("work/a.txt", "x"),
        to_server(case(&[
            "openai",
            "v1.models",
            "--method",
            "GET",
            "--data",
            r#"[[{"$file":"a"}]]"#,
        ]))
        .env("OPENAI_API_KEY", "test-key"),
    ]);
    cases.push(cases[0].clone().tty());
    ORACLE.assert_same_calls("a bad file reference", answered(cases));
}

fn hard_link(root: &Path, from: &str, to: &str) {
    fs::hard_link(root.join(from), root.join(to)).expect("a hard link must be creatable");
}

#[test]
fn the_clis_own_files_are_never_uploaded() {
    let secret = "home/.config/apicity/.env";
    let protected = |data: &str| anthropic(data).file(secret, "FOO=bar\n");
    let cases = vec![
        protected(r#"{"file":{"$file":"{sandbox}/home/.config/apicity/.env"}}"#),
        protected(r#"{"file":{"$file":"linked.txt"}}"#).arrange(|root: &Path| {
            symlink(
                root.join("home/.config/apicity/.env"),
                root.join("work/linked.txt"),
            )
            .expect("a link must be creatable");
        }),
        protected(r#"{"file":{"$file":"hard.txt"}}"#).arrange(|root: &Path| {
            hard_link(root, "home/.config/apicity/.env", "work/hard.txt");
        }),
        protected(r#"{"file":{"$file":"{sandbox}/home/.config/apicity/har/x.har"}}"#)
            .file("home/.config/apicity/har/x.har", "{}"),
        // Named locations count too, wherever they are.
        anthropic(r#"{"file":{"$file":"creds/env"}}"#)
            .file("work/creds/env", "A=b\n")
            .arg("--env-file")
            .arg("creds/env"),
        anthropic(r#"{"file":{"$file":"creds/env"}}"#)
            .file("work/creds/env", "A=b\n")
            .env("APICITY_ENV_FILE", "creds/env"),
        anthropic(r#"{"file":{"$file":"creds/secret"}}"#)
            .file("work/creds/secret", "s\n")
            .arg("--paygate-secret-file")
            .arg("creds/secret"),
        anthropic(r#"{"file":{"$file":"creds/secret"}}"#)
            .file("work/creds/secret", "s\n")
            .env("APICITY_PAYGATE_SECRET_FILE", "{sandbox}/work/creds/secret"),
        anthropic(r#"{"file":{"$file":"grants/g.json"}}"#)
            .file("work/grants/g.json", "{}")
            .env("APICITY_PAYGATE_GRANT_DIR", "grants"),
        anthropic(r#"{"file":{"$file":"ledger/x"}}"#)
            .file("work/ledger/x", "{}")
            .env("APICITY_PAYGATE_LEDGER_DIR", "{sandbox}/work/ledger"),
        anthropic(r#"{"file":{"$file":"captures/x.har"}}"#)
            .file("work/captures/x.har", "{}")
            .env("APICITY_HAR_DIR", "captures"),
        // A neighbour whose name only starts the same is not protected.
        anthropic(r#"{"file":{"$file":"captures2/x.har"}}"#)
            .file("work/captures2/x.har", "{}")
            .file("work/captures/x.har", "{}")
            .env("APICITY_HAR_DIR", "captures"),
        // A location that cannot be checked stops the upload.
        anthropic(r#"{"file":{"$file":"a.txt"}}"#).env("APICITY_HAR_DIR", "a.txt/har"),
        anthropic(r#"{"file":{"$file":"a.txt"}}"#)
            .env("APICITY_HAR_DIR", "a.txt/har")
            .env("APICITY_PAYGATE_SECRET_FILE", "a.txt/secret"),
    ];
    ORACLE.assert_same_calls("the CLI's own files", answered(cases));
}

#[test]
fn a_file_that_cannot_be_read_is_refused_the_same() {
    let cases = vec![
        anthropic(r#"{"file":{"$file":"locked.txt"}}"#)
            .file("work/locked.txt", "x")
            .arrange(|root: &Path| {
                fs::set_permissions(
                    root.join("work/locked.txt"),
                    fs::Permissions::from_mode(0o000),
                )
                .expect("a mode must be settable");
            }),
        anthropic(r#"{"file":{"$file":"others.txt"}}"#)
            .file("work/others.txt", "x")
            .arrange(|root: &Path| {
                fs::set_permissions(
                    root.join("work/others.txt"),
                    fs::Permissions::from_mode(0o004),
                )
                .expect("a mode must be settable");
            }),
        anthropic(r#"{"file":{"$file":"pipe"}}"#).arrange(|root: &Path| {
            let path = root.join("work/pipe").to_string_lossy().into_owned() + "\0";
            // SAFETY: the path ends in the NUL that `mkfifo` reads up to.
            let made = unsafe { libc::mkfifo(path.as_ptr().cast(), 0o644) };
            assert_eq!(made, 0, "a pipe must be creatable");
        }),
        anthropic(r#"{"file":{"$file":"loop"}}"#).arrange(|root: &Path| {
            symlink("loop", root.join("work/loop")).expect("a link must be creatable");
        }),
        anthropic(r#"{"file":{"$file":"dangling"}}"#).arrange(|root: &Path| {
            symlink("nowhere", root.join("work/dangling")).expect("a link must be creatable");
        }),
        // Sparse: larger than the limit without taking the space.
        anthropic(r#"{"file":{"$file":"huge.bin"}}"#).arrange(|root: &Path| {
            let file = fs::File::create(root.join("work/huge.bin")).expect("a file");
            file.set_len(512 * 1024 * 1024 + 1)
                .expect("a length must be settable");
        }),
    ];
    ORACLE.assert_same_calls("a file that cannot be read", answered(cases));
}
