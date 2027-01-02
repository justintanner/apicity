//! Answers of the TypeScript CLI that prove nothing when the Rust CLI gives
//! the same one.
//!
//! - **Dead**: the case names an endpoint that is not in the catalog. Both
//!   CLIs say so, and nothing the case was written for ever runs.
//! - **Blind**: the request went to a host of the endpoint's own, which the
//!   network jail cuts off. Both CLIs say `fetch failed`, and neither shows
//!   where the request was going, so a wrong address would pass.
//!
//! The oracle refuses a case with such an answer as it is asked, and
//! `tests/cli/answers.rs` looks for them in every stored answer. A blind case
//! is mended with [`recorded`] or `--verbose`: both show the address that was
//! built, whoever answers there.
//!
//! [`recorded`]: super::vectors::recorded

use super::oracle::{NormalizedCaseKey, OracleAnswer};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Fault {
    Dead,
    Blind,
}

impl Fault {
    pub fn explained(self) -> &'static str {
        match self {
            Fault::Dead => "names no endpoint of the catalog, so what it is for never runs",
            Fault::Blind => "sends a request that nothing shows: record it, or add --verbose",
        }
    }
}

/// Cases that are meant to end this way.
pub struct Meant {
    pub fault: Fault,
    /// The file of `rust/spec/oracle` that holds them, without its endings.
    pub answers: &'static str,
    /// The words their command lines start with. No words: every case.
    pub commands: &'static [&'static str],
    pub why: &'static str,
}

/// The only cases that may prove nothing. Each entry must still be needed:
/// `tests/cli/answers.rs` refuses one that no stored answer calls for.
pub const MEANT: [Meant; 5] = [
    Meant {
        fault: Fault::Dead,
        answers: "grammar",
        commands: &[""],
        why: "the words are random, and an unknown endpoint is one of the things they spell",
    },
    Meant {
        fault: Fault::Dead,
        answers: "calls",
        commands: &[
            "openai v1.nope",
            "openai v1.realtime --method WS",
            "openai v1.chat.completions --method POST",
        ],
        why: "a path and two methods that are not there, among the calls that are refused",
    },
    Meant {
        fault: Fault::Dead,
        answers: "discovery",
        commands: &[
            "describe nope",
            "describe OpenAI",
            "describe openai V1.MODELS",
            "describe openai v1",
            "describe openai v1.chat",
            "describe openai v1.nope",
            "describe openai realtime",
            "describe openai v1.chat.completions --method",
            "describe s3 object.get",
            "describe xai v1.realtime",
        ],
        why: "what `describe` says about an endpoint it does not know",
    },
    Meant {
        fault: Fault::Dead,
        answers: "foundations",
        commands: &["describe toString openai"],
        why: "a word every JavaScript object has is no provider",
    },
    Meant {
        fault: Fault::Dead,
        answers: "vitest_discovery",
        commands: &["describe openai v1.models --method POST"],
        why: "checks that `describe` reports a method the dotPath does not answer as not_found",
    },
];

impl Meant {
    pub fn covers(&self, fault: Fault, answers: &str, key: &NormalizedCaseKey) -> bool {
        let command = key.args.join(" ");
        let starts = |words: &&str| match command.strip_prefix(*words) {
            Some(rest) => words.is_empty() || rest.is_empty() || rest.starts_with(' '),
            None => false,
        };
        self.fault == fault && self.answers == answers && self.commands.iter().any(starts)
    }
}

/// The exit status of `not_found`. A `404` ends with it too, but that is the
/// answer to a request.
const NOT_FOUND: i32 = 2;

/// Whether an answer says that what the command names is no endpoint. A case
/// with a server was written to call one, so there an unknown provider
/// counts as well.
fn is_dead(key: &NormalizedCaseKey, answer: &OracleAnswer) -> bool {
    if answer.code != NOT_FOUND || has_requests(answer) {
        return false;
    }
    let said = [&answer.stdout, &answer.stderr];
    let says = |words: &str| said.iter().any(|text| text.contains(words));
    says(" endpoint at ")
        || says("no such endpoint")
        || (key.server.is_some() && says("unknown command: "))
}

fn has_requests(answer: &OracleAnswer) -> bool {
    let requests = answer.requests.as_deref().unwrap_or_default();
    !requests.trim().is_empty()
}

/// Whether `--verbose` or a recording shows the address of a request.
fn shows_an_address(answer: &OracleAnswer) -> bool {
    // `[apicity] GET https://… → TypeError`; the case's own server is there
    // as `{server}`.
    let logged = |line: &str| line.starts_with("[apicity] ") && line.contains(" → ");
    let files = answer.files.as_deref().unwrap_or_default();
    answer.stderr.lines().any(logged) || files.contains("\"url\": \"")
}

/// Whether a request failed on its way and nothing says which it was.
fn is_blind(answer: &OracleAnswer) -> bool {
    let failed = [&answer.stdout, &answer.stderr]
        .iter()
        .any(|text| text.contains("fetch failed"));
    failed && !has_requests(answer) && !shows_an_address(answer)
}

/// Why an answer proves nothing, or `None` when it proves something.
pub fn fault_of(key: &NormalizedCaseKey, answer: &OracleAnswer) -> Option<Fault> {
    if is_dead(key, answer) {
        return Some(Fault::Dead);
    }
    is_blind(answer).then_some(Fault::Blind)
}

/// The same, unless the case is meant to end that way.
pub fn fault_to_mend(
    answers: &str,
    key: &NormalizedCaseKey,
    answer: &OracleAnswer,
) -> Option<Fault> {
    let fault = fault_of(key, answer)?;
    let is_meant = MEANT.iter().any(|entry| entry.covers(fault, answers, key));
    (!is_meant).then_some(fault)
}
