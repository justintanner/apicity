//! HAR recordings of calls: whether calls are recorded, where to, and the
//! `apicity har` commands over them. Port of `har.ts`.

pub mod arguments;
pub mod capture;
pub mod corpus;
pub mod cost;
pub mod exchange;
pub mod index;
pub mod library;
pub mod masked_url;
pub mod provider_exchange;
pub mod report;
pub mod reports;
pub mod table;
pub mod values;

use std::path::Path;

use crate::envelope::Writer;
use crate::errors::{CliError, CliResult};
use crate::har::cost::run_har_cost;
use crate::har::library::{run_library_command, LibraryCommand};
use crate::har::report::run_har_report;
use crate::jstext::{node_dirname, node_join, node_resolve};
use crate::session::Session;
use apicity_node::fs::{can_access, is_directory, EXECUTABLE, WRITABLE};

/// Which calls are recorded.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CaptureMode {
    Off,
    All,
    Failures,
}

impl CaptureMode {
    pub fn as_str(self) -> &'static str {
        match self {
            CaptureMode::Off => "off",
            CaptureMode::All => "all",
            CaptureMode::Failures => "failures",
        }
    }

    fn parse(text: &str) -> Option<Self> {
        match text {
            "off" => Some(CaptureMode::Off),
            "all" => Some(CaptureMode::All),
            "failures" => Some(CaptureMode::Failures),
            _ => None,
        }
    }
}

/// The capture directory: `APICITY_HAR_DIR`, else `~/.config/apicity/har`.
pub fn capture_directory(session: &Session) -> String {
    let named = session.env.truthy("APICITY_HAR_DIR").map(str::to_string);
    let directory = named.unwrap_or_else(|| node_join(&[&session.home(), ".config/apicity/har"]));
    node_resolve(&session.cwd, &directory)
}

/// The mode in force: `--capture-har`, else `APICITY_HAR_CAPTURE`, else off.
pub fn capture_mode(flag: Option<&str>, session: &Session) -> CliResult<CaptureMode> {
    let mode = flag
        .or_else(|| session.env.get("APICITY_HAR_CAPTURE"))
        .unwrap_or("off");
    CaptureMode::parse(mode)
        .ok_or_else(|| CliError::usage("APICITY_HAR_CAPTURE must be all, failures or off"))
}

/// Could a capture be written there? Read-only: a directory that does not
/// exist yet is made on first use, so its nearest parent answers for it.
pub fn is_capture_writable(directory: &str) -> bool {
    let mut parent = directory.to_string();
    while !Path::new(&parent).exists() {
        let above = node_dirname(&parent);
        if above == parent {
            break;
        }
        parent = above;
    }
    is_directory(&parent) && can_access(&parent, WRITABLE | EXECUTABLE)
}

/// `apicity har list|show|scrub|report|cost`.
pub fn run_har_command(argv: &[String], writer: &mut Writer, session: &Session) -> CliResult<i32> {
    let (name, args) = match argv.split_first() {
        Some((name, args)) => (name.as_str(), args),
        None => ("", argv),
    };
    if let Some(command) = LibraryCommand::parse(name) {
        return run_library_command(command, args, writer, session);
    }
    match name {
        "report" => run_har_report(args, writer, session),
        "cost" => run_har_cost(args, writer, session),
        _ => Err(CliError::usage(
            "run: apicity har list|show|scrub|report|cost",
        )),
    }
}
