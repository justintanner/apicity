//! The command line of the `har` commands: paths and a few flags.

use std::collections::{HashMap, HashSet};

use crate::errors::{CliError, CliResult};

#[derive(Debug, Clone, Default)]
pub struct HarArguments {
    pub values: HashMap<String, String>,
    pub switches: HashSet<String>,
    pub paths: Vec<String>,
}

/// Read `--name value`, `--name=value`, bare switches and paths. The last
/// value of a repeated flag wins.
pub fn read_arguments(
    args: &[String],
    value_flags: &[&str],
    switches: &[&str],
) -> CliResult<HarArguments> {
    let mut read = HarArguments::default();
    let mut args = args.iter();
    while let Some(arg) = args.next() {
        let Some(flag) = arg.strip_prefix("--") else {
            read.paths.push(arg.clone());
            continue;
        };
        let (name, inline) = match flag.split_once('=') {
            Some((name, value)) => (name, Some(value.to_string())),
            None => (flag, None),
        };
        if inline.is_none() && switches.contains(&name) {
            read.switches.insert(name.to_string());
            continue;
        }
        if !value_flags.contains(&name) {
            return Err(CliError::usage(format!("unknown flag: --{name}")));
        }
        let value = inline.or_else(|| args.next().cloned()).unwrap_or_default();
        if value.is_empty() || value.starts_with("--") {
            return Err(CliError::usage(format!("--{name} needs a value")));
        }
        read.values.insert(name.to_string(), value);
    }
    Ok(read)
}
