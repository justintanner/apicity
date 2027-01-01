//! Tier 3, differential: `skill`, `setup` and `doctor`, the commands that
//! connect coding agents to this CLI.
//!
//! They write below the home directory, so every case has a home of its own
//! and the files left behind are compared, links and modes included. The
//! `claude` and `op` a case finds are shell scripts it brought along.

#![cfg(unix)]

use std::fs;
use std::os::unix::fs::{symlink, PermissionsExt};
use std::path::Path;
use std::process::Command;

use crate::common;
use common::calls::{judge, run_call, Call};
use common::crash::as_reported;
use common::fake_op::{with_failing_op, with_op};
use common::oracle::{uses_node, Oracle};
use common::server::{Answer, Server};
use common::{
    assert_no_reports, both_forms, case, check_all, line, node, require_network_jail, Case, Cli,
};

static ORACLE: Oracle = Oracle::new(module_path!());

const SKILL_DIR: &str = "home/.agents/skills/apicity";
const LINK: &str = "home/.claude/skills/apicity";
const MARKER: &str = ".managed-by-apicity";
const PLUGINS: &str = "home/.claude/plugins/installed_plugins.json";
const RECORD: &str =
    r#"{"version":2,"plugins":{"apicity@apicity":[{"scope":"user","version":"1.2.3"}]}}"#;

/// None of these commands makes a request; the server is there to notice if
/// one ever does.
fn quiet(cases: Vec<Case>) -> Vec<Call> {
    cases
        .into_iter()
        .map(|case| Call::new(case, Answer::json("{}")))
        .collect()
}

fn command_difference(call: &Call) -> Option<String> {
    let server = Server::start(call.respond.clone());
    let typescript = ORACLE.typescript_call_transformed("command", call, &server, |mut outcome| {
        outcome.outcome = as_reported(&call.case, outcome.outcome);
        outcome
    });
    let rust = run_call(Cli::Rust, call, &server);
    judge(&call.case, &typescript, &rust)
}

fn assert_same_commands(what: &str, cases: Vec<Case>) {
    require_network_jail();
    let calls = quiet(cases);
    let reports = check_all(&calls, command_difference);
    assert_no_reports(what, calls.len(), reports);
}

/// A `claude` on the `PATH` that logs what it is asked, and answers as
/// `script` says. `$record` is where Claude Code keeps its plugins.
fn with_claude(case: Case, script: &str) -> Case {
    let program = format!(
        "#!/bin/sh\nrecord=\"{{sandbox}}/{PLUGINS}\"\necho \"claude $*\" >> \"{{sandbox}}/claude.log\"\n{script}\n"
    );
    case.tools(&["/bin/mkdir", "/usr/bin/dirname", "/bin/rm"])
        .file("bin/claude", &program)
}

/// An absent or non-executable fixture must never fall through to a real
/// helper. Check the search path without trying to start anything on it.
#[test]
fn both_clis_search_only_the_sandbox_for_helpers() {
    let sandbox = common::Sandbox::new();
    let clis: &[Cli] = if uses_node() {
        &[Cli::TypeScript, Cli::Rust]
    } else {
        &[Cli::Rust]
    };
    for case in [
        line("doctor"),
        with_op(line("doctor"), "[]"),
        with_claude(line("setup claude"), ""),
    ] {
        for &cli in clis {
            let command = common::command_for(cli, &case, &sandbox);
            let path = command
                .get_envs()
                .find(|(name, _)| *name == "PATH")
                .and_then(|(_, value)| value)
                .expect("an unset PATH can fall back to the system directories");
            assert_eq!(
                std::env::split_paths(path).collect::<Vec<_>>(),
                [sandbox.root.join("bin")],
                "{cli:?} {}",
                case.label()
            );
        }
    }
}

/// Installs the plugin the way Claude Code records it.
const INSTALLS: &str = r#"case "$2" in
  install) mkdir -p "$(dirname "$record")"; echo '{"plugins":{"apicity@apicity":[{"version":"1.2.3"}]}}' > "$record" ;;
  uninstall) rm -f "$record" ;;
esac"#;

fn marked(case: Case, directory: &str) -> Case {
    case.file(&format!("{directory}/{MARKER}"), "ours\n")
        .file(&format!("{directory}/SKILL.md"), "an older skill\n")
        .file(&format!("{directory}/.installed-version"), "0.0.1")
}

fn link(root: &Path, target: &str, path: &str) {
    let path = root.join(path);
    fs::create_dir_all(path.parent().expect("a link has a parent")).expect("can be made");
    symlink(target, path).expect("a link can be made");
}

fn own_link(root: &Path) {
    link(root, "../../.agents/skills/apicity", LINK);
}

fn foreign_link(root: &Path) {
    link(root, "/somewhere/else", LINK);
}

fn lock(root: &Path, path: &str) {
    fs::create_dir_all(root.join(path)).expect("can be made");
    fs::set_permissions(root.join(path), fs::Permissions::from_mode(0o500)).expect("can be locked");
}

/// A home directory in every state an install can meet, for `command`.
fn hosts(command: &str) -> Vec<Case> {
    let new = || line(command);
    let claude = || new().file("home/.claude/settings.json", "{}");
    vec![
        new(),
        claude(),
        claude().arrange(own_link),
        claude().arrange(foreign_link),
        new().file("home/.codex/config.toml", ""),
        new()
            .file("moved/config.toml", "")
            .env("CODEX_HOME", "{sandbox}/moved"),
        new().env("CODEX_HOME", "{sandbox}/missing"),
        marked(new(), SKILL_DIR),
        marked(claude(), SKILL_DIR).arrange(own_link),
        marked(marked(claude(), SKILL_DIR), LINK),
        marked(marked(claude(), SKILL_DIR), LINK).file(&format!("{LINK}/mine.md"), "mine"),
        marked(claude(), SKILL_DIR).file(&format!("{SKILL_DIR}/mine.md"), "mine"),
        claude().file(&format!("{LINK}/SKILL.md"), "somebody's own"),
        claude().file(LINK, "a file"),
        new().file(&format!("{SKILL_DIR}/SKILL.md"), "somebody's own"),
        new().file(SKILL_DIR, "a file"),
        new().file("home/.agents", "a file"),
        claude().file("home/.claude/skills", "a file"),
        new().arrange(|root| fs::create_dir_all(root.join(SKILL_DIR)).expect("can be made")),
        new().arrange(|root| link(root, "/somewhere/else", SKILL_DIR)),
        marked(new(), SKILL_DIR).arrange(|root| {
            let skill = root.join(SKILL_DIR).join("SKILL.md");
            fs::remove_file(&skill).expect("is there");
            symlink("/etc/hosts", skill).expect("a link can be made");
        }),
        new().arrange(|root| link(root, "/etc/hosts", &format!("{SKILL_DIR}/{MARKER}"))),
        new().arrange(|root| lock(root, "home")),
        claude().arrange(|root| lock(root, "home/.claude")),
        // An empty HOME is a home all the same: the working directory.
        new().env("HOME", ""),
    ]
}

#[test]
fn the_skill_prints_the_same() {
    assert_same_commands(
        "skill",
        both_forms(vec![
            line("skill"),
            line("skill --json"),
            line("skill --quiet"),
            line("skill --anything"),
            line("skill unknown"),
            line("skill unknown --json"),
            line("skill install extra"),
            line("skill install --bogus"),
            line("skill install --env-file"),
            case(&["skill", ""]),
        ]),
    );
}

#[test]
fn the_skill_installs_the_same_on_every_host() {
    let mut cases = hosts("skill install");
    cases.extend(
        hosts("skill install --json")
            .into_iter()
            .map(Case::tty)
            .take(4),
    );
    cases.extend(hosts("skill install --quiet").into_iter().take(4));
    cases.extend(hosts("skill install").into_iter().map(Case::tty).take(4));
    cases.push(with_claude(line("skill install"), ""));
    cases.push(with_claude(line("skill install"), "").arrange(|root| {
        let program = root.join("bin/claude");
        fs::set_permissions(program, fs::Permissions::from_mode(0o644)).expect("a settable mode");
    }));
    cases.push(
        line("skill install")
            .file("home/.local/bin/claude", "")
            .arrange(|root| {
                let program = root.join("home/.local/bin/claude");
                fs::set_permissions(program, fs::Permissions::from_mode(0o755))
                    .expect("a settable mode");
            }),
    );
    assert_same_commands("skill install", cases);
}

#[test]
fn setup_reads_its_command_line_the_same() {
    assert_same_commands(
        "setup's command line",
        both_forms(vec![
            line("setup --bogus"),
            line("setup claude --bogus"),
            line("setup claude codex"),
            line("setup nonsense"),
            line("setup --no-verify"),
            line("setup claude --no-verify"),
            line("setup agents --remove --no-verify"),
            line("setup --remove --remove"),
            line("setup --env-file"),
            line("setup --json=1"),
            case(&["setup", ""]),
        ]),
    );
}

#[test]
fn setup_agents_is_the_same_on_every_host() {
    let mut cases = hosts("setup");
    cases.extend(hosts("setup agents --json"));
    for selector in ["claude", "codex", "all", "none", " Claude ", "both", ""] {
        let choose = |case: Case| case.env("APICITY_SETUP_AGENT", selector);
        cases.push(choose(line("setup")));
        cases.push(choose(line("setup").file("home/.codex/x", "")));
        cases.push(choose(with_claude(line("setup"), INSTALLS)));
        cases.push(choose(with_claude(
            line("setup").file("home/.codex/x", ""),
            INSTALLS,
        )));
    }
    cases.push(with_claude(
        line("setup").file("home/.codex/x", ""),
        INSTALLS,
    ));
    assert_same_commands("setup agents", cases);
}

#[test]
fn setup_claude_and_codex_are_the_same() {
    let claude = |script: &str| with_claude(line("setup claude"), script);
    let mut cases = hosts("setup claude");
    cases.extend(hosts("setup codex"));
    cases.extend([
        claude(INSTALLS),
        claude(INSTALLS).tty(),
        claude(INSTALLS).arg("--quiet").arg("--json"),
        claude(&format!(
            "[ \"$2\" = marketplace ] && {{ echo 'already there' >&2; exit 1; }}\n{INSTALLS}"
        )),
        claude(&format!(
            "[ \"$2\" = marketplace ] && {{ echo; echo '  on stdout  '; exit 7; }}\n{INSTALLS}"
        )),
        claude(&format!("[ \"$2\" = marketplace ] && exit 9\n{INSTALLS}")),
        claude("[ \"$2\" = install ] && { echo 'no such plugin' >&2; echo more >&2; exit 2; }"),
        claude("[ \"$2\" = install ] && exit 3"),
        claude("[ \"$2\" = install ] && kill -9 $$"),
        // Reports success and records nothing.
        claude(""),
        claude("").tty(),
        claude("").file(PLUGINS, "{\"plugins\":{\"other@market\":[]}}"),
        claude("").file(PLUGINS, RECORD),
        // Installed, and the skill refused: nothing is asked of `claude`.
        claude(INSTALLS).file(SKILL_DIR, "a file"),
    ]);
    assert_same_commands("setup claude and codex", cases);
}

#[test]
fn removing_a_setup_is_the_same_on_every_host() {
    let mut cases = hosts("setup --remove");
    cases.extend(
        hosts("setup claude --remove --json")
            .into_iter()
            .map(Case::tty)
            .take(10),
    );
    let installed = |script: &str| {
        marked(with_claude(line("setup --remove"), script), SKILL_DIR)
            .file(PLUGINS, RECORD)
            .arrange(own_link)
    };
    cases.extend([
        installed(INSTALLS),
        installed("exit 1"),
        installed("exit 1").tty(),
        with_claude(line("setup codex --remove"), INSTALLS).file(PLUGINS, "{}"),
        marked(line("setup --remove"), SKILL_DIR).arrange(|root| lock(root, "home/.agents/skills")),
        marked(line("setup --remove"), SKILL_DIR).arrange(|root| lock(root, SKILL_DIR)),
        line("setup --remove").arrange(|root| {
            own_link(root);
            lock(root, "home/.claude/skills");
        }),
    ]);
    assert_same_commands("setup --remove", cases);
}

/// The records Claude Code has written over time, and some it never did.
const RECORDS: [&str; 14] = [
    RECORD,
    r#"{"plugins":{"apicity@elsewhere":{"version":"2.0.0"}}}"#,
    r#"{"plugins":{"apicity@elsewhere":"3.0.0","apicity@apicity":"4.0.0"}}"#,
    r#"{"version":1,"apicity@apicity":{"scope":"user"}}"#,
    r#"{"plugins":[{"name":"apicity@apicity","version":"5.0.0"}]}"#,
    r#"[{"id":"apicity@apicity"},{"key":7,"name":"apicity@x","version":"6"}]"#,
    r#"{"plugins":{"apicity@apicity":[{},{"version":7},{"version":"8.0.0"}]}}"#,
    r#"{"plugins":{"apicity":{"version":"9"}}}"#,
    r#"{"plugins":null,"apicity@apicity":"10"}"#,
    r#"{"plugins":{"apicity@apicity":[]}}"#,
    "not json",
    "null",
    "7",
    "",
];

fn doctor_cases() -> Vec<Case> {
    let doctor = || line("doctor");
    let mut cases = hosts("doctor");
    cases.extend(hosts("doctor --json").into_iter().map(Case::tty));
    cases.extend(hosts("doctor").into_iter().map(Case::tty));
    cases.extend(RECORDS.map(|record| doctor().file(PLUGINS, record)));
    cases.extend([
        doctor().arg("stray").arg("words"),
        doctor().arg("--bogus").tty(),
        doctor().arg("--env-file"),
        doctor().arg("--quiet"),
        doctor().arg("--quiet").tty(),
        doctor().arg("--quiet").arg("--json"),
        doctor().env("OPENAI_API_KEY", "k").env("FAL_API_KEY", ""),
        doctor().file(
            "home/.config/apicity/.env",
            "XAI_API_KEY=1\nFAL_API_KEY=op://v/i/f\n",
        ),
        doctor()
            .file("work/keys", "XAI_API_KEY=1")
            .arg("--env-file")
            .arg("keys"),
        doctor().arg("--env-file").arg("missing"),
        doctor().env("APICITY_ENV_FILE", "missing"),
        doctor()
            .file(
                "work/keys",
                "APICITY_PAYGATE_SECRET_FILE=secret\nAPICITY_OUTPUT_DIR=out",
            )
            .env("APICITY_ENV_FILE", "keys"),
        doctor()
            .file("work/secret", "s")
            .arg("--paygate-secret-file")
            .arg("secret"),
        doctor()
            .file("work/secret", " \n")
            .env("APICITY_PAYGATE_SECRET_FILE", "secret"),
        doctor().env("APICITY_PAYGATE_SECRET_FILE", "missing"),
        doctor().env("APICITY_PAYGATE_SECRET_FILE", "."),
        doctor().env("APICITY_PAYGATE_SECRET_FILE", ""),
        doctor().arg("--output-dir").arg("missing"),
        doctor().env("APICITY_OUTPUT_DIR", "{sandbox}/home"),
        doctor().env("CLAUDE_PROJECT_DIR", "{sandbox}/home"),
        doctor()
            .env("CLAUDE_PROJECT_DIR", "{sandbox}/locked")
            .arrange(|root| lock(root, "locked")),
        doctor().env("APICITY_HAR_CAPTURE", "all"),
        doctor()
            .env("APICITY_HAR_CAPTURE", "failures")
            .env("APICITY_HAR_DIR", "deep/er/still"),
        doctor().env("APICITY_HAR_CAPTURE", "sometimes"),
        doctor().env("APICITY_HAR_CAPTURE", ""),
        // A non-existent directory under a read-only ancestor (`{sandbox}/locked`,
        // mode 0o500) exercises the unwritable-capture branch consistently across
        // both non-root hosts (CI) and UID-0 containers where `/` is owned by UID 0.
        doctor()
            .env("APICITY_HAR_CAPTURE", "all")
            .env("APICITY_HAR_DIR", "{sandbox}/locked/at/all")
            .arrange(|root| lock(root, "locked")),
        doctor()
            .env("APICITY_HAR_CAPTURE", "off")
            .env("APICITY_HAR_DIR", "{sandbox}/locked/nowhere")
            .arrange(|root| lock(root, "locked")),
        doctor()
            .env("APICITY_HAR_CAPTURE", "all")
            .env("APICITY_HAR_DIR", "f/x")
            .file("work/f", ""),
    ]);
    cases.extend(one_password_cases());
    cases
}

fn one_password_cases() -> Vec<Case> {
    const EVERY: &str = r#"[{"title":"OPENAI_API_KEY"},{"title":"FAL_API_KEY"}]"#;
    let vault = |case: Case| case.arg("--op-vault").arg("Work");
    let token = |case: Case| case.arg("--op-token").arg("ops_secret");
    let doctor = || line("doctor");
    let version =
        |script: &str| with_failing_op(token(vault(doctor())), EVERY, "--version", script);
    let listing = |script: &str| with_failing_op(token(vault(doctor())), EVERY, "item", script);
    vec![
        token(vault(doctor())),
        with_op(vault(doctor()), EVERY),
        with_op(token(doctor()), EVERY),
        with_op(token(vault(doctor())), EVERY),
        with_op(token(vault(doctor())), EVERY).tty(),
        with_op(token(vault(doctor())), EVERY).env("XAI_API_KEY", "k"),
        with_op(doctor(), EVERY)
            .env("APICITY_OP_VAULT", "Env")
            .env("APICITY_OP_SERVICE_TOKEN", "env:MY_TOKEN")
            .env("MY_TOKEN", "t"),
        with_op(doctor(), EVERY).env("APICITY_OP_SERVICE_TOKEN", "$MY_TOKEN"),
        with_op(doctor(), EVERY)
            .env("APICITY_OP_SERVICE_TOKEN", "MY_TOKEN")
            .env("MY_TOKEN", "t"),
        with_op(vault(doctor()), EVERY)
            .env("APICITY_OP_SERVICE_TOKEN", "MY_TOKEN")
            .env("MY_TOKEN", ""),
        with_op(doctor(), EVERY).file(
            "home/.config/apicity/.env",
            "APICITY_OP_VAULT=File\nAPICITY_OP_SERVICE_TOKEN=ops_file\n",
        ),
        with_op(token(vault(doctor())), "[]"),
        with_op(token(vault(doctor())), "not json"),
        version("exit 1"),
        version("echo; exit 0"),
        version("exec sleep 30"),
        listing("echo 'no access for ops_secret' >&2; exit 1"),
        listing("exit 4"),
    ]
}

/// The one row that differs on purpose: the TypeScript CLI prints the Node
/// it runs on under `Node Version`. The Rust CLI runs on none and says `not
/// used`, keeping the row so the list keeps its shape.
fn doctor_difference(call: &Call) -> Option<String> {
    let server = Server::start(call.respond.clone());
    let typescript = ORACLE.typescript_call_transformed("doctor", call, &server, |mut outcome| {
        outcome.outcome.stdout = outcome
            .outcome
            .stdout
            .replacen(&node_version(), "not used", 1);
        outcome
    });
    let rust = run_call(Cli::Rust, call, &server);
    judge(&call.case, &typescript, &rust)
}

fn node_version() -> String {
    let output = Command::new(node())
        .arg("--version")
        .output()
        .expect("node answers");
    String::from_utf8_lossy(&output.stdout).trim().to_string()
}

#[test]
fn the_doctor_finds_the_same() {
    let calls = quiet(doctor_cases());
    let reports = check_all(&calls, doctor_difference);
    assert_no_reports("doctor", calls.len(), reports);
}

const PAIR: &str = "setup 1password --op-vault Work --op-token ops_secret";
const ENV_FILE: &str = "home/.config/apicity/.env";

#[test]
fn setup_1password_is_the_same() {
    let verified = |case: Case| with_op(case, "[]");
    let failing = |script: &str| with_failing_op(line(PAIR), "[]", "item", script);
    assert_same_commands(
        "setup 1password",
        vec![
            line("setup 1password"),
            line("setup 1password --op-vault Work"),
            line("setup 1password --op-token t").tty(),
            line("setup 1password --op-vault= --op-token=t"),
            line("setup 1password")
                .env("APICITY_OP_VAULT", "")
                .env("APICITY_OP_SERVICE_TOKEN", "t"),
            case(&[
                "setup",
                "1password",
                "--op-vault",
                "a\nb",
                "--op-token",
                "t",
            ]),
            case(&["setup", "1password", "--op-vault", "a", "--op-token", "t\r"]),
            line(PAIR).arg("--no-verify"),
            line(PAIR).arg("--no-verify").tty(),
            line(PAIR),
            verified(line(PAIR)),
            verified(line(PAIR)).arg("--json").arg("--quiet"),
            verified(line("setup 1password"))
                .env("APICITY_OP_VAULT", "Env")
                .env("APICITY_OP_SERVICE_TOKEN", "env:TOKEN")
                .env("TOKEN", "t"),
            verified(line("setup 1password --op-vault V --op-token env:UNSET")),
            verified(line("setup 1password --op-vault V --op-token $UNSET")).tty(),
            verified(line("setup 1password --op-vault V --op-token env:")),
            failing("echo '[ERROR] ops_secret is not allowed' >&2; exit 1"),
            failing("exit 5"),
            failing("exec sleep 30"),
            line(PAIR)
                .arg("--no-verify")
                .file(ENV_FILE, "A=1\nAPICITY_OP_VAULT=old\r\nB=2"),
            line(PAIR).arg("--no-verify").file(
                ENV_FILE,
                "APICITY_OP_VAULT=Work\nAPICITY_OP_SERVICE_TOKEN=ops_secret\n",
            ),
            line(PAIR).arg("--no-verify").file(
                ENV_FILE,
                "APICITY_OP_VAULT=1\n# APICITY_OP_VAULT=2\nAPICITY_OP_VAULT=3\n",
            ),
            line(PAIR)
                .arg("--no-verify")
                .arg("--env-file")
                .arg("new/deep/.env"),
            line(PAIR).arg("--no-verify").arg("--env-file").arg("here"),
            line(PAIR)
                .arg("--no-verify")
                .env("APICITY_ENV_FILE", "named"),
            line(PAIR).arg("--no-verify").arg("--env-file").arg("."),
            line(PAIR).arg("--no-verify").file("home/.config", "a file"),
            line(PAIR)
                .arg("--no-verify")
                .arrange(|root| lock(root, "home")),
            line(PAIR)
                .arg("--no-verify")
                .file(ENV_FILE, "A=1\n")
                .arrange(|root| {
                    fs::set_permissions(root.join(ENV_FILE), fs::Permissions::from_mode(0o400))
                        .expect("a settable mode");
                }),
            line("setup 1password --remove"),
            line("setup 1password --remove").tty(),
            line("setup 1password --remove --no-verify").file(
                ENV_FILE,
                "A=1\nAPICITY_OP_SERVICE_TOKEN=t\nAPICITY_OP_VAULT=v\r\nAPICITY_OP_VAULT=w\n",
            ),
            line("setup 1password --remove").file(ENV_FILE, "A=1\n"),
        ],
    );
}
