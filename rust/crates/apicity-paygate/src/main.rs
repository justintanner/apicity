//! `apicity-paygate`: the operator mints here what lets a paid endpoint be
//! called, a password for one request or a grant for one provider.
//!
//! The shared secret is read from a file, never from a variable.

mod arguments;
mod grants;
mod otp;
mod tokens;

use std::process::ExitCode;

const HELP: &str = include_str!("help.txt");

/// The command the arguments name, if there is one.
fn run(arguments: &[String]) -> Option<Result<(), String>> {
    let (words, rest) = arguments.split_at(arguments.len().min(2));
    let words: Vec<&str> = words.iter().map(String::as_str).collect();
    match words[..] {
        ["otp", "mint"] => Some(otp::mint(rest)),
        ["grant", "mint"] => Some(grants::mint(rest)),
        ["grant", "list"] => Some(grants::list(rest)),
        ["grant", "revoke"] => Some(grants::revoke(rest)),
        _ => None,
    }
}

fn main() -> ExitCode {
    let arguments: Vec<String> = std::env::args_os()
        .skip(1)
        .map(|word| word.to_string_lossy().into_owned())
        .collect();
    if matches!(
        arguments.first().map(String::as_str),
        None | Some("--help" | "-h")
    ) {
        eprint!("{HELP}");
        return ExitCode::SUCCESS;
    }
    match run(&arguments) {
        Some(Ok(())) => ExitCode::SUCCESS,
        Some(Err(message)) => {
            eprintln!("[apicity-paygate] fatal: {message}");
            ExitCode::FAILURE
        }
        None => {
            eprintln!(
                "[apicity-paygate] supported commands: 'otp mint', 'grant mint', 'grant list', \
                 'grant revoke'."
            );
            eprint!("{HELP}");
            ExitCode::FAILURE
        }
    }
}
