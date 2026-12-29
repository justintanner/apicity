//! The program against the TypeScript one: the same command lines, each in a
//! home of its own, say the same and leave the same files.
//!
//! Every secret here is made up, and no file outside a temporary directory
//! is read or written.

use std::collections::BTreeMap;
use std::fs;
#[cfg(unix)]
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};
use std::process::Command;

use apicity_core::paygate::{canonical_hash, split_otp, verify_grant, verify_otp, GateKey};
use serde_json::{Map, Value};

const SECRET: &str = "a-made-up-secret";
const PASSWORD_CALL: [&str; 6] = [
    "otp",
    "mint",
    "--secret-file",
    "secret",
    "--dot-path",
    "api.v1.jobs.createTask",
];
const HASH: &str = "sha256:00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff";

/// The words of a command line.
type Line = Vec<&'static str>;

/// Variables a command line is run with, by name.
type Variables = &'static [(&'static str, &'static str)];

/// Which program is run.
#[derive(Clone, Copy, PartialEq)]
enum Program {
    Rust,
    TypeScript,
}

/// A directory of one program: its home, and where it is started.
struct Home {
    program: Program,
    path: PathBuf,
}

#[derive(Debug, PartialEq)]
struct Said {
    code: Option<i32>,
    stdout: String,
    stderr: String,
}

fn typescript() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../../packages/provider/cost/dist/src/paygate-cli.js")
}

/// Whether a word is `count` lowercase hexadecimal digits.
fn is_hex(word: &str, count: usize) -> bool {
    word.len() == count
        && word
            .bytes()
            .all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte))
}

fn masked_word(word: &str) -> &str {
    let bare = word.trim_matches(['(', ')']);
    match () {
        () if is_hex(bare, 32) => "<id>",
        () if bare.len() == 24 && bare.ends_with('Z') && bare.contains('T') => "<date>",
        () if bare.matches('.').count() == 1 && bare.len() > 150 => "<password>",
        () if word.ends_with(".tmp'") => "<draft>",
        () => word,
    }
}

impl Home {
    fn new(program: Program, name: &str) -> Self {
        let which = if program == Program::Rust {
            "rust"
        } else {
            "node"
        };
        let unique = format!("apicity-paygate-{}-{name}-{which}", std::process::id());
        let path = std::env::temp_dir().join(unique);
        let _ = fs::remove_dir_all(&path);
        fs::create_dir_all(&path).expect("a home");
        let path = strip_verbatim(path.canonicalize().expect("a home"));
        let home = Self { program, path };
        home.write("secret", &format!("  {SECRET}\n"));
        home.write("empty", " \n");
        home.write(
            "request.json",
            r#"{"model":"m","input":{"b":1.0,"a":[1e21,"ü"]}}"#,
        );
        home.write("broken.json", r#"{"model":"#);
        home
    }

    fn write(&self, name: &str, text: &str) {
        fs::write(self.path.join(name), text).expect("a file");
    }

    fn command(&self) -> Command {
        match self.program {
            Program::Rust => Command::new(env!("CARGO_BIN_EXE_apicity-paygate")),
            Program::TypeScript => {
                let mut command = Command::new("node");
                command.arg(typescript());
                command
            }
        }
    }

    fn run_with(&self, arguments: &[&str], variables: &[(&str, &str)]) -> Said {
        let mut command = self.command();
        command
            .args(arguments)
            .current_dir(&self.path)
            .env_clear()
            .env("PATH", std::env::var_os("PATH").unwrap_or_default())
            .env("HOME", &self.path);
        #[cfg(windows)]
        if let Some(root) = std::env::var_os("SYSTEMROOT") {
            command.env("SYSTEMROOT", root);
        }
        let output = command
            .envs(variables.iter().copied())
            .output()
            .expect("the program runs");
        let text = |bytes: Vec<u8>| String::from_utf8(bytes).expect("UTF-8");
        Said {
            code: output.status.code(),
            stdout: text(output.stdout),
            stderr: text(output.stderr),
        }
    }

    /// What it said, without what no two runs share.
    fn masked(&self, said: Said) -> Said {
        let home = self.path.to_string_lossy().into_owned();
        let mask = |text: String| {
            let lines = text.lines().map(|line| {
                let words: Vec<&str> = line.split(' ').map(masked_word).collect();
                words.join(" ").replace(&home, "<home>")
            });
            lines.collect::<Vec<String>>().join("\n")
        };
        Said {
            code: said.code,
            stdout: mask(said.stdout),
            stderr: mask(said.stderr),
        }
    }

    /// Every file and directory below the home, with its mode.
    fn files(&self) -> BTreeMap<String, u32> {
        let mut found = BTreeMap::new();
        let mut left = vec![self.path.clone()];
        while let Some(directory) = left.pop() {
            for entry in fs::read_dir(&directory).expect("a directory") {
                let path = entry.expect("an entry").path();
                #[cfg(unix)]
                let mode = path.metadata().expect("its mode").permissions().mode() & 0o777;
                #[cfg(not(unix))]
                let mode = 0;
                let name = path.strip_prefix(&self.path).expect("below the home");
                found.insert(name.to_string_lossy().replace('\\', "/"), mode);
                if path.is_dir() {
                    left.push(path);
                }
            }
        }
        found
    }
}

/// Remove the `\\?\` prefix `canonicalize` adds to Windows drive paths so
/// both programs see the same form in `HOME` and `cwd`.
fn strip_verbatim(path: PathBuf) -> PathBuf {
    #[cfg(windows)]
    if let Some(text) = path.to_str() {
        if let Some(stripped) = text.strip_prefix("\\\\?\\") {
            if stripped.as_bytes().get(1) == Some(&b':') {
                return PathBuf::from(stripped);
            }
        }
    }
    path
}

impl Drop for Home {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.path);
    }
}

fn both(name: &str) -> [Home; 2] {
    [Program::Rust, Program::TypeScript].map(|program| Home::new(program, name))
}

/// Run the same command lines in both homes, one after another, and see that
/// each says the same and that the same files are left.
fn agree(name: &str, steps: &[(Line, Variables)]) {
    let homes = both(name);
    for (arguments, variables) in steps {
        let [rust, node] = homes
            .each_ref()
            .map(|home| home.masked(home.run_with(arguments, variables)));
        assert_eq!(rust, node, "{arguments:?}");
    }
    assert_eq!(homes[0].files(), homes[1].files(), "{name}: the files");
}

/// The same for command lines that need no variables.
fn agree_on(name: &str, lines: Vec<Line>) {
    let steps: Vec<(Line, Variables)> = lines.into_iter().map(|line| (line, &[][..])).collect();
    agree(name, &steps);
}

#[test]
fn help_and_unknown_commands_read_the_same() {
    let lines = vec![
        vec![],
        vec!["--help"],
        vec!["-h"],
        vec!["otp"],
        vec!["otp", "make"],
        vec!["grant"],
        vec!["grant", "--help"],
        vec!["nothing", "at", "all"],
    ];
    agree_on("help", lines);
}

#[test]
fn a_password_is_refused_in_the_same_words() {
    let with = |more: &[&'static str]| [&PASSWORD_CALL[..], more].concat();
    let lines = vec![
        vec!["otp", "mint"],
        vec!["otp", "mint", "--dot-path", "a"],
        vec!["otp", "mint", "--dot-path"],
        vec!["otp", "mint", "--secret-file=secret", "extra", "--what"],
        with(&[]),
        with(&["--payload-file", "request.json", "--request-hash", HASH]),
        with(&["--payload-file", "missing.json"]),
        with(&["--payload-file", "broken.json"]),
        with(&["--payload-file", "."]),
        with(&["--payload-file"]),
        with(&["--request-hash", "sha256:00"]),
        with(&["--request-hash="]),
        with(&["--request-hash", HASH, "--ttl", "soon"]),
        with(&["--request-hash", HASH, "--ttl="]),
        with(&["--request-hash", HASH, "--secret-file", "empty"]),
        with(&["--request-hash", HASH, "--secret-file", "nowhere"]),
        with(&["--request-hash", HASH, "--secret-file="]),
        with(&["--request-hash", HASH, "--provider", "xai"]),
        with(&["--request-hash", HASH, "--dot-path", "v1.nothing"]),
        with(&["--request-hash", HASH, "--method="]),
    ];
    agree_on("refused", lines);
}

#[test]
fn a_password_is_minted_in_the_same_form() {
    let with = |more: &[&'static str]| [&PASSWORD_CALL[..], more].concat();
    let lines = vec![
        with(&["--payload-file", "request.json"]),
        with(&["--payload-file=request.json", "--ttl=30s", "--unknown"]),
        with(&[
            "--request-hash",
            HASH,
            "--provider",
            "kie",
            "--method",
            "POST",
        ]),
        with(&["--request-hash", HASH, "--provider=any", "--method=PATCH"]),
    ];
    agree_on("minted", lines);
}

fn password(home: &Home, more: &[&str]) -> String {
    let said = home.run_with(&[&PASSWORD_CALL[..], more].concat(), &[]);
    assert_eq!(said.code, Some(0), "{}", said.stderr);
    said.stdout.trim().to_string()
}

/// When a password was minted, in seconds since 1970.
fn minted_at(otp: &str) -> f64 {
    let (payload, _) = split_otp(otp).expect("a password");
    payload["iat"].as_f64().expect("a time")
}

/// What a password says, without its number and its times, and for how many
/// seconds it is good.
fn claims(otp: &str) -> (Map<String, Value>, f64) {
    let (payload, _) = split_otp(otp).expect("a password");
    let mut claims = payload.as_object().expect("an object").clone();
    let mut taken = |name: &str| claims.shift_remove(name).expect("a claim");
    let id = taken("jti");
    assert!(is_hex(id.as_str().expect("text"), 32), "{id}");
    let [begins, ends] = ["iat", "exp"].map(|name| taken(name).as_f64().expect("a time"));
    (claims, ends - begins)
}

#[test]
fn both_programs_mint_a_password_the_gate_accepts() {
    let key = GateKey {
        provider: "kie",
        method: "POST",
        dot_path: "api.v1.jobs.createTask",
    };
    let request: Value =
        serde_json::from_str(r#"{"input":{"a":[1e21,"ü"],"b":1},"model":"m"}"#).expect("JSON");
    let hash = canonical_hash(&request);
    let passwords = both("accepted")
        .each_ref()
        .map(|home| password(home, &["--payload-file", "request.json", "--ttl", "90s"]));
    for otp in &passwords {
        let soon = minted_at(otp) + 1.0;
        assert!(verify_otp(&key, &hash, otp, SECRET, soon).is_ok());
        assert!(verify_otp(&key, &hash, otp, "another secret", soon).is_err());
        assert!(verify_otp(&key, HASH, otp, SECRET, soon).is_err());
        assert!(verify_otp(&key, &hash, otp, SECRET, soon + 90.0).is_err());
    }
    assert_eq!(claims(&passwords[0]), claims(&passwords[1]));
    assert_eq!(claims(&passwords[0]).1, 90.0);
}

/// Numbers no double holds, and characters JSON may escape, are hashed as
/// JavaScript reads them.
#[test]
fn both_programs_hash_a_request_alike() {
    let requests = [
        r#"{"n":12345678901234567890,"m":9007199254740993}"#,
        r#"{"b":-0,"a":1.0,"10":1,"9":2}"#,
        r#"{"a":"\u00fc\/\u2028","é":"\ud83d\ude00"}"#,
        r#"[1E3, 1e-7, true, null, {"z":{},"a":[]}]"#,
        r#"{"a":1,"a":2}"#,
        r#"{"a":1,"__proto__":{"__proto__":2,"a":[]}}"#,
    ];
    let homes = both("hashes");
    for request in requests {
        let [rust, node] = homes.each_ref().map(|home| {
            home.write("one.json", request);
            claims(&password(home, &["--payload-file", "one.json"]))
        });
        assert_eq!(rust, node, "{request}");
    }
}

#[test]
fn grants_are_refused_in_the_same_words() {
    let lines: [&[&'static str]; 19] = [
        &["grant", "mint"],
        &["grant", "mint", "--provider", "kie"],
        &["grant", "mint", "--secret-file", "secret"],
        &["grant", "mint", "--secret-file", "secret", "--provider="],
        &[
            "grant",
            "mint",
            "--secret-file",
            "secret",
            "--provider",
            "nobody",
        ],
        &[
            "grant",
            "mint",
            "--secret-file",
            "secret",
            "--provider",
            "../kie",
        ],
        &[
            "grant",
            "mint",
            "--secret-file",
            "empty",
            "--provider",
            "kie",
        ],
        &[
            "grant",
            "mint",
            "--secret-file",
            "secret",
            "--provider",
            "kie",
            "--ttl",
            "25h",
        ],
        &[
            "grant",
            "mint",
            "--secret-file",
            "secret",
            "--provider",
            "kie",
            "--ttl",
            "0s",
        ],
        &[
            "grant",
            "mint",
            "--secret-file",
            "secret",
            "--provider",
            "kie",
            "--ttl",
            "1w",
        ],
        &[
            "grant",
            "mint",
            "--secret-file",
            "secret",
            "--provider",
            "kie",
            "--grant-dir",
            "secret",
        ],
        &[
            "grant",
            "mint",
            "--secret-file",
            "secret",
            "--provider",
            "kie",
            "--grant-dir=",
        ],
        &["grant", "mint", "--what"],
        &["grant", "list"],
        &[
            "grant",
            "list",
            "--secret-file",
            "secret",
            "--grant-dir",
            "secret",
        ],
        &["grant", "list", "--provider", "kie"],
        &["grant", "revoke"],
        &["grant", "revoke", "--provider", "nobody"],
        &[
            "grant",
            "revoke",
            "--provider",
            "kie",
            "--secret-file",
            "secret",
        ],
    ];
    agree_on("grant-refused", lines.map(<[&str]>::to_vec).to_vec());
}

#[test]
fn a_grant_is_minted_listed_and_revoked_alike() {
    let secret = ["--secret-file", "secret"];
    let mint = |provider: &'static str, more: &[&'static str]| {
        [
            &["grant", "mint", "--provider", provider][..],
            &secret[..],
            more,
        ]
        .concat()
    };
    let list = |more: &[&'static str]| [&["grant", "list"][..], &secret[..], more].concat();
    let revoke = |more: &[&'static str]| [&["grant", "revoke"][..], more].concat();
    let own: Variables = &[("APICITY_PAYGATE_GRANT_DIR", "own/./grants/")];
    let empty: Variables = &[("APICITY_PAYGATE_GRANT_DIR", "")];
    let profile: Variables = &[("HOME", ""), ("USERPROFILE", "profile")];
    let steps: Vec<(Line, Variables)> = vec![
        (list(&[]), &[]),
        (mint("kie", &[]), &[]),
        (mint("openai", &["--ttl", "24h"]), empty),
        (mint("kie", &["--ttl=10m"]), &[]),
        (list(&[]), &[]),
        (mint("xai", &["--grant-dir", "a/../other"]), &[]),
        (mint("fal", &[]), own),
        (list(&[]), own),
        (mint("fal", &[]), profile),
        (list(&["--grant-dir", "other"]), &[]),
        (
            list(&["--grant-dir=other", "--secret-file", "request.json"]),
            &[],
        ),
        (revoke(&["--provider", "kie"]), &[]),
        (revoke(&["--provider", "kie"]), &[]),
        (revoke(&["--provider=xai", "--grant-dir=other"]), &[]),
        (list(&[]), &[]),
    ];
    agree("grants", &steps);
}

/// A folder is in the way of the grant's file, so its draft cannot take the
/// place. It must not stay behind: it holds a grant that is good.
#[test]
fn a_mint_that_fails_leaves_no_draft() {
    let mint = [
        "grant",
        "mint",
        "--provider",
        "kie",
        "--secret-file",
        "secret",
        "--grant-dir",
        "grants",
    ];
    let homes = both("draft");
    let [rust, node] = homes.each_ref().map(|home| {
        fs::create_dir_all(home.path.join("grants/kie.grant/full")).expect("a folder");
        home.masked(home.run_with(&mint, &[]))
    });
    assert_eq!(rust, node);
    assert_eq!(rust.code, Some(1));
    for home in &homes {
        let mut left: Vec<String> = home.files().into_keys().collect();
        left.retain(|name| name.starts_with("grants/"));
        assert_eq!(left, ["grants/kie.grant", "grants/kie.grant/full"]);
    }
}

/// Another signature than `signature`: the first letter holds six of its bits.
fn damaged(signature: &str) -> String {
    let other = if signature.starts_with('A') { "B" } else { "A" };
    format!("{other}{}", &signature[1..])
}

/// Files that are no grants, or no longer good, are named the same way.
#[test]
fn a_list_says_the_same_of_every_file() {
    let homes = both("listed");
    let outputs = homes.each_ref().map(|home| {
        let mint = [
            "grant",
            "mint",
            "--secret-file",
            "secret",
            "--provider",
            "kie",
        ];
        assert_eq!(home.run_with(&mint, &[]).code, Some(0));
        let grants = home.path.join(".config/apicity/paygate-grants");
        let token = fs::read_to_string(grants.join("kie.grant")).expect("the grant");
        let (body, signature) = token.trim().rsplit_once('.').expect("a signature");
        let files = [
            ("openai.grant", token.clone()),
            ("fal.grant", String::new()),
            ("xai.grant", format!("{body}.{}", damaged(signature))),
            ("Odd name.grant", token.clone()),
            ("notes.txt", "no grant".to_string()),
            (".grant", token.clone()),
        ];
        for (name, text) in files {
            fs::write(grants.join(name), text).expect("a file");
        }
        fs::create_dir(grants.join("folder.grant")).expect("a directory");
        let list = home.masked(home.run_with(&["grant", "list", "--secret-file", "secret"], &[]));
        let revoke = ["grant", "revoke", "--provider", "google"];
        fs::create_dir(grants.join("google.grant")).expect("a directory");
        (list, home.masked(home.run_with(&revoke, &[])))
    });
    assert_eq!(outputs[0], outputs[1]);
    for word in ["grant-mismatched-provider", "grant-invalid-signature"] {
        assert!(outputs[0].0.stdout.contains(word), "{word}");
    }
}

/// Each program accepts what the other minted.
#[test]
fn a_grant_of_one_program_is_good_for_the_other() {
    let homes = both("crossed");
    for (maker, reader) in [(&homes[0], &homes[1]), (&homes[1], &homes[0])] {
        let mint = [
            "grant",
            "mint",
            "--secret-file",
            "secret",
            "--provider",
            "kie",
        ];
        assert_eq!(maker.run_with(&mint, &[]).code, Some(0));
        let made = maker.path.join(".config/apicity/paygate-grants");
        let directory = made.to_string_lossy().into_owned();
        let list = [
            "grant",
            "list",
            "--secret-file",
            "secret",
            "--grant-dir",
            &directory,
        ];
        let said = reader.run_with(&list, &[]);
        assert!(
            said.stdout.contains("kie.grant): valid until 20"),
            "{}",
            said.stdout
        );
        let token = fs::read_to_string(made.join("kie.grant")).expect("the grant");
        assert!(verify_grant(token.trim(), SECRET, "kie", 0.0).is_err());
    }
}
