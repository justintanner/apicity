//! Tier 1, differential: usage, help and its topics, version, and every
//! error the argument parsers raise before a command runs. Each case runs on
//! the TypeScript CLI and on the Rust CLI; stdout, stderr and the exit status
//! must be equal, with stdout a pipe and with stdout a terminal.

#![cfg(unix)]

use crate::common;
use common::oracle::Oracle;
use common::{both_forms, case, line, Case};

static ORACLE: Oracle = Oracle::new(module_path!());

#[test]
fn usage_help_and_version_print_the_same() {
    let cases: Vec<Case> = [
        "",
        "--help",
        "-h",
        "help",
        "--help extra words",
        "-h --json",
        "help output",
        "help exit-codes",
        "help environment",
        "help agents",
        "help output extra",
        "help output --json",
        "version",
        "--version",
        "version --json",
        "version extra --quiet",
        "--version --nope",
    ]
    .iter()
    .map(|text| line(text))
    .collect();
    ORACLE.assert_same("usage, help and version", both_forms(cases));
}

#[test]
fn the_help_topics_read_the_same_whatever_is_configured() {
    // `help environment` lists variable names only; a set variable changes
    // nothing it prints.
    let cases = vec![
        line("help environment").env("OPENAI_API_KEY", "test-key"),
        line("help environment").env("APICITY_ENV_FILE", "{sandbox}/home/none.env"),
        line("help agents").env("CLAUDE_PROJECT_DIR", "{sandbox}/work"),
    ];
    ORACLE.assert_same("help topics with an environment", both_forms(cases));
}

#[test]
fn unknown_words_fail_the_same() {
    let cases: Vec<Case> = [
        "help nope",
        "help nope --json",
        "help --json",
        "nope",
        "nope --json",
        "nope --quiet",
        "nope more words",
        "--nope",
        "-x",
        "--json",
        "--quiet",
        "Version",
        "COMMANDS",
    ]
    .iter()
    .map(|text| line(text))
    .collect();
    ORACLE.assert_same("unknown commands and topics", both_forms(cases));
}

#[test]
fn a_flag_without_its_value_fails_the_same() {
    let cases: Vec<Case> = [
        "commands --provider",
        "commands --provider --json",
        "commands --json --provider",
        "commands --verbose",
        "commands --env-file",
        "commands --op-vault",
        "commands --op-token",
        "commands --op-service-token",
        "commands --output-dir",
        "commands --paygate-secret-file",
        "commands --base-url",
        "commands --timeout",
        "commands --method",
        "commands --otp",
        "commands --data",
        "commands --data-file",
        "commands --nope",
        "providers --env-file",
        "providers --op-vault --json",
        "describe --method",
        "describe openai v1.models --method",
        "describe openai v1.models --method --json",
        "frontier --provider",
        "nope --flag",
    ]
    .iter()
    .map(|text| line(text))
    .collect();
    ORACLE.assert_same("a flag without its value", both_forms(cases));
}

#[test]
fn the_global_flag_table_reads_the_line_the_same() {
    // The discovery commands read their own small grammar first and the
    // global table second; each can refuse the line.
    let cases: Vec<Case> = [
        "commands --provider openai --help",
        "commands --provider openai -h",
        "commands --provider openai --verbose x",
        "commands --provider openai --output-dir=out",
        "commands --provider=openai",
        "commands --provider= --json",
        "commands --provider openai --timeout 5 --base-url http://127.0.0.1:1",
        "commands --provider openai --otp=abc --data {} --data-file nothing",
        "commands --provider openai extra positional",
        "commands --provider openai --unknown value",
        "commands --provider openai --unknown=value",
        "providers extra --unknown=value",
        "providers --quiet --json",
        "describe openai v1.models extra",
        "describe openai v1.models --method=GET",
        "describe openai v1.models --method get",
        "describe --method GET openai v1.models",
        "describe openai --method GET v1.models --quiet",
    ]
    .iter()
    .map(|text| line(text))
    .collect();
    ORACLE.assert_same("global flags on discovery commands", both_forms(cases));
}

#[test]
fn capture_har_is_refused_off_the_endpoint_form() {
    let cases: Vec<Case> = [
        "commands --capture-har",
        "commands --capture-har=all",
        "commands --capture-har=failures --json",
        "commands --capture-har=nope",
        "providers --capture-har all",
        "describe openai v1.models --capture-har",
        "version --capture-har",
        "help output --capture-har",
        "nope --capture-har",
        "frontier --capture-har",
        "--capture-har",
        "--help --capture-har",
        "help --capture-har",
    ]
    .iter()
    .map(|text| line(text))
    .collect();
    ORACLE.assert_same("--capture-har off the endpoint form", both_forms(cases));
}

#[test]
fn describe_and_frontier_usage_errors_are_the_same() {
    let cases: Vec<Case> = [
        "describe",
        "describe --json",
        "describe openai",
        "describe openai --json",
        "describe --method GET",
        "frontier a b",
        "frontier a b --json",
        "frontier --nope x",
        "frontier image --nope x",
        "frontier image --nope=x --json",
        "frontier --provider openai",
        "frontier --provider=openai --json",
        "frontier image --10 a --b c",
        "frontier image --b c --2 a --1 z",
    ]
    .iter()
    .map(|text| line(text))
    .collect();
    ORACLE.assert_same("describe and frontier usage errors", both_forms(cases));
}

#[test]
fn words_a_javascript_object_already_has_are_read_the_same() {
    // The TypeScript flag tables are plain objects, so a word that names an
    // inherited property (`constructor`, `toString`) is read as a flag.
    let cases: Vec<Case> = vec![
        line("commands --provider openai constructor"),
        line("commands --provider openai toString valueOf"),
        line("commands --provider openai __proto__"),
        line("commands --provider openai hasOwnProperty=1"),
        line("commands --provider openai --constructor x"),
        line("commands --provider openai --__proto__ x"),
        line("commands --provider openai --__proto__=x"),
        line("describe toString openai"),
        line("describe openai v1.models constructor"),
        line("providers constructor"),
        line("frontier --constructor x"),
        line("help constructor"),
        line("help toString"),
        line("constructor"),
        line("toString --json"),
        case(&[
            "commands",
            "--provider",
            "openai",
            "isPrototypeOf",
            "propertyIsEnumerable",
        ]),
    ];
    ORACLE.assert_same("inherited property names as words", both_forms(cases));
}
