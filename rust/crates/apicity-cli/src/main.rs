//! The `apicity` command line: every provider endpoint, one binary.
//!
//! A port of the TypeScript CLI in `packages/cli`, module for module. This
//! file is its `bin.ts` and the dispatcher of its `main.ts`: read the first
//! word, hand the rest to the command that owns it, and turn whatever it
//! raises into one envelope and one exit status.

mod args;
mod catalog;
mod client;
mod clock;
mod commands;
mod credentials;
mod discovery;
mod doctor;
mod endpoint;
mod env_file;
mod envelope;
mod errors;
mod file_input;
mod frontier;
mod har;
mod help;
mod invoke;
mod js_date;
mod json_text;
mod jstext;
mod not_ported;
mod one_password;
mod output;
mod patient;
mod paygate;
mod paygate_ledger;
#[cfg(test)]
mod paygate_rows;
mod persist;
mod plugin;
mod providers;
mod random;
mod session;
mod setup;
mod setup_one_password;
mod skill;
mod stable_sort;
mod subprocess;
mod trust;
mod v8_json;
mod verbose;
mod version;

use indexmap::IndexMap;

use crate::args::parse_global_flags;
use crate::credentials::CredentialFlags;
use crate::discovery::{run_commands, run_describe, run_providers, DiscoveryOptions};
use crate::envelope::{failure, print_usage, OutputRule, Writer};
use crate::errors::{CliError, CliResult};
use crate::frontier::{run_frontier, FrontierRequest};
use crate::help::print_help_topic;
use crate::jstext::js_key_order;
use crate::providers::is_provider;
use crate::session::Session;

/// What the discovery commands' small flag parser reads off the line.
#[derive(Debug, Default)]
struct ParsedFlags {
    positional: Vec<String>,
    options: IndexMap<String, String>,
    json: bool,
    quiet: bool,
}

/// Split `--flag value`, `--flag=value` and the bare `--json` and `--quiet`
/// out of the argv tail.
///
/// Deliberately small, and deliberately separate from `parse_global_flags`.
/// This parser serves the discovery commands, which take a handful of string
/// options; the endpoint form uses `args.rs`, because its grammar is the
/// addressed row's own call shape. The two answer different grammars.
fn parse_flags(argv: &[String]) -> CliResult<ParsedFlags> {
    let mut parsed = ParsedFlags::default();
    let mut index = 0;
    while index < argv.len() {
        let arg = argv[index].as_str();
        index += 1;
        let Some(body) = arg.strip_prefix("--") else {
            parsed.positional.push(arg.to_string());
            continue;
        };
        if body == "json" {
            parsed.json = true;
            continue;
        }
        if body == "quiet" {
            parsed.quiet = true;
            continue;
        }
        if let Some(eq) = body.find('=') {
            set_option(&mut parsed.options, &body[..eq], &body[eq + 1..]);
            continue;
        }
        match argv.get(index) {
            Some(next) if !next.starts_with("--") => {
                set_option(&mut parsed.options, body, next);
                index += 1;
            }
            _ => return Err(CliError::usage(format!("{arg} needs a value"))),
        }
    }
    Ok(parsed)
}

/// Record one option. `__proto__` is the one name a JavaScript object does
/// not keep as a key, so it is dropped here too.
fn set_option(options: &mut IndexMap<String, String>, name: &str, value: &str) {
    if name != "__proto__" {
        options.insert(name.to_string(), value.to_string());
    }
}

/// Whether `--json` was asked for, read before anything can fail. A line the
/// global table cannot parse leaves the terminal rule to pick the form.
fn requests_json(argv: &[String]) -> bool {
    parse_global_flags(argv)
        .map(|parsed| parsed.flags.json)
        .unwrap_or(false)
}

fn names_capture_har(argv: &[String]) -> bool {
    argv.iter()
        .any(|arg| arg == "--capture-har" || arg.starts_with("--capture-har="))
}

fn run_help_topic(writer: &mut Writer, rest: &[String]) -> CliResult<i32> {
    let topic = rest.first().map(String::as_str);
    if let Some(topic) = topic {
        if print_help_topic(writer, topic) {
            return Ok(0);
        }
    }
    Err(CliError::not_found(format!(
        "unknown help topic: {}",
        topic.unwrap_or("undefined")
    ))
    .with_hint("run: apicity help"))
}

/// `apicity frontier`, once its command line reads as one.
fn run_frontier_command(
    flags: &ParsedFlags,
    writer: &mut Writer,
    session: &Session,
    options: &DiscoveryOptions,
) -> CliResult<i32> {
    if flags.positional.len() > 1 {
        return Err(CliError::usage("frontier takes at most one type")
            .with_hint("run: apicity frontier <type>"));
    }
    let keys = js_key_order(flags.options.keys().map(String::as_str));
    if let Some(unknown) = keys.into_iter().find(|name| *name != "provider") {
        return Err(CliError::usage(format!("unknown flag: --{unknown}"))
            .with_hint("run: apicity frontier <type> [--provider <provider>]"));
    }
    if flags.positional.is_empty() && flags.options.contains_key("provider") {
        return Err(CliError::usage("frontier --provider needs a type")
            .with_hint("run: apicity frontier <type> --provider <provider>"));
    }
    let request = FrontierRequest {
        kind: flags.positional.first().map(String::as_str),
        provider: flags.options.get("provider").map(String::as_str),
    };
    run_frontier(writer, session, options, request)
}

/// The discovery commands and the unknown-command answer: everything that
/// reads its argv through the small flag parser.
fn run_discovery(
    first: &str,
    rest: &[String],
    writer: &mut Writer,
    session: &Session,
) -> CliResult<i32> {
    let flags = parse_flags(rest)?;
    let options = DiscoveryOptions {
        json: flags.json,
        quiet: flags.quiet,
        flags: CredentialFlags::from_global(&parse_global_flags(rest)?.flags),
    };
    match first {
        "commands" => run_commands(
            writer,
            session,
            &options,
            flags.options.get("provider").map(String::as_str),
        ),
        "providers" => run_providers(writer, session, &options),
        "describe" => {
            let (Some(provider), Some(dot_path)) =
                (flags.positional.first(), flags.positional.get(1))
            else {
                return Err(CliError::usage("describe needs a provider and a dotPath")
                    .with_hint("run: apicity describe <provider> <dotPath> [--method GET]"));
            };
            run_describe(
                writer,
                session,
                &options,
                provider,
                dot_path,
                flags.options.get("method").map(String::as_str),
            )
        }
        "frontier" => run_frontier_command(&flags, writer, session, &options),
        _ => Err(CliError::not_found(format!("unknown command: {first}"))
            .with_hint("run: apicity providers")),
    }
}

fn dispatch(
    first: Option<&str>,
    rest: &[String],
    writer: &mut Writer,
    session: &mut Session,
) -> CliResult<i32> {
    let Some(first) = first else {
        print_usage(writer);
        return Ok(0);
    };
    if first == "--help" || first == "-h" || (first == "help" && rest.is_empty()) {
        print_usage(writer);
        return Ok(0);
    }
    if !is_provider(first) && names_capture_har(rest) {
        return Err(CliError::usage(
            "--capture-har is only supported on endpoint commands",
        ));
    }
    match first {
        "help" => run_help_topic(writer, rest),
        "version" | "--version" => {
            writer.out(version::package_version());
            Ok(0)
        }
        "skill" => skill::run_skill_command(rest, writer, session),
        "setup" => setup::run_setup_command(rest, writer, session),
        "har" => har::run_har_command(rest, writer, session),
        "doctor" => doctor::run_doctor(rest, writer, session),
        provider if is_provider(provider) => {
            Ok(endpoint::run_endpoint(provider, rest, writer, session))
        }
        _ => run_discovery(first, rest, writer, session),
    }
}

/// Dispatch one invocation and answer its exit status.
///
/// A built-in failure follows the same output rule as an endpoint failure:
/// the envelope for `--json` and for a stdout that is not a terminal,
/// `Error:` and `hint:` lines for a human at one.
fn run_main(argv: &[String], writer: &mut Writer, session: &mut Session) -> i32 {
    let first = argv.first().map(String::as_str);
    let rest = argv.get(1..).unwrap_or(&[]);
    match dispatch(first, rest, writer, session) {
        Ok(code) => code,
        Err(error) => {
            let rule = OutputRule::new(requests_json(rest), false, session.stdout_is_tty);
            failure(writer, &rule, &error)
        }
    }
}

fn main() {
    let argv: Vec<String> = std::env::args_os()
        .skip(1)
        .map(|arg| arg.to_string_lossy().into_owned())
        .collect();
    let mut writer = Writer::new();
    let mut session = Session::from_process();
    let code = run_main(&argv, &mut writer, &mut session);
    std::process::exit(writer.finish(code));
}
