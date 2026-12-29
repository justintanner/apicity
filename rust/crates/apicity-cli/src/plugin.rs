//! Which coding agents are installed on this host, and what Claude Code
//! records about its apicity plugin. Port of `plugin.ts`.

use serde_json::Value;

use crate::jstext::{js_key_order, node_join};
use crate::session::Session;
use crate::v8_json;
use apicity_node::fs::{can_access, is_directory, is_regular_file, read_text, EXECUTABLE};
use apicity_node::path::PATH_DELIMITER;

/// What `claude plugin marketplace add` clones, and the name the
/// marketplace and the plugin are known by afterwards.
pub const MARKETPLACE_SOURCE: &str = "justintanner/apicity";
pub const MARKETPLACE_NAME: &str = "apicity";
pub const PLUGIN_KEY: &str = "apicity@apicity";
const PLUGIN_PREFIX: &str = "apicity@";

/// Candidate filenames for `name` in one directory: bare `name` on Unix, or
/// each `PATHEXT` extension on Windows so `.exe`/`.cmd` shims win over
/// extensionless shell scripts.
fn binary_candidates(dir: &str, name: &str, session: &Session) -> Vec<String> {
    #[cfg(not(windows))]
    {
        let _ = session;
        vec![node_join(&[dir, name])]
    }
    #[cfg(windows)]
    {
        let pathext = session
            .env
            .truthy("PATHEXT")
            .unwrap_or(".COM;.EXE;.BAT;.CMD");
        let mut candidates = Vec::new();
        for ext in pathext.split(';').filter(|ext| !ext.is_empty()) {
            let suffix = ext.to_ascii_lowercase();
            candidates.push(node_join(&[dir, &format!("{name}{suffix}")]));
        }
        candidates
    }
}

/// Walk `PATH` for one program, then the `~/.local/bin` both Claude Code
/// and Codex install into.
fn find_binary(name: &str, session: &Session) -> Option<String> {
    let on_path = session
        .env
        .get("PATH")
        .unwrap_or_default()
        .split(PATH_DELIMITER)
        .filter(|directory| !directory.is_empty())
        .map(str::to_string);
    let local_bin = node_join(&[&session.home(), ".local", "bin"]);
    on_path
        .chain(std::iter::once(local_bin))
        .flat_map(|directory| binary_candidates(&directory, name, session))
        .find(|path| is_regular_file(path) && can_access(path, EXECUTABLE))
}

/// Where the `claude` program lives.
pub fn find_claude_binary(session: &Session) -> Option<String> {
    find_binary("claude", session)
}

/// Is Claude Code installed? Its directory is asked first: an install
/// through an IDE extension leaves no `claude` on the shell's `PATH`.
pub fn detect_claude(session: &Session) -> bool {
    is_directory(&node_join(&[&session.home(), ".claude"])) || find_claude_binary(session).is_some()
}

/// Is Codex installed? `CODEX_HOME` comes first, because whoever moved it
/// has no `~/.codex` at all.
pub fn detect_codex(session: &Session) -> bool {
    session.env.truthy("CODEX_HOME").is_some_and(is_directory)
        || is_directory(&node_join(&[&session.home(), ".codex"]))
        || find_binary("codex", session).is_some()
}

/// Claude Code's record of one installed plugin.
#[derive(Debug, Clone, PartialEq)]
pub struct InstalledPlugin {
    /// `apicity@<marketplace>`.
    pub key: String,
    /// Absent when the record tracks none.
    pub version: Option<String>,
}

/// Lists of records that each name their own plugin.
fn named_entries(items: &[Value]) -> Vec<(String, &Value)> {
    items
        .iter()
        .filter_map(|item| {
            let record = item.as_object()?;
            let name = ["key", "name", "id"]
                .iter()
                .find_map(|field| record.get(*field).and_then(Value::as_str))?;
            Some((name.to_string(), item))
        })
        .collect()
}

fn keyed_entries(map: &serde_json::Map<String, Value>) -> Vec<(String, &Value)> {
    js_key_order(map.keys().map(String::as_str))
        .into_iter()
        .map(|key| (key.to_string(), &map[key]))
        .collect()
}

/// The three shapes the file has had: a map under `plugins`, the same map at
/// the top level, and a list of records.
fn plugin_entries(parsed: &Value) -> Vec<(String, &Value)> {
    match parsed {
        Value::Array(items) => named_entries(items),
        Value::Object(map) => match map.get("plugins") {
            Some(Value::Array(items)) => named_entries(items),
            Some(Value::Object(plugins)) => keyed_entries(plugins),
            _ => keyed_entries(map),
        },
        _ => Vec::new(),
    }
}

/// The first version a record carries: itself, a field, or one of a list.
fn version_of(value: &Value) -> Option<String> {
    match value {
        Value::String(text) => Some(text.clone()),
        Value::Array(items) => items.iter().find_map(version_of),
        Value::Object(map) => map
            .get("version")
            .and_then(Value::as_str)
            .map(str::to_string),
        _ => None,
    }
}

/// Claude Code's record of the apicity plugin, from any marketplace. A file
/// that cannot be read or parsed records nothing.
pub fn read_installed_plugin(session: &Session) -> Option<InstalledPlugin> {
    let path = node_join(&[
        &session.home(),
        ".claude",
        "plugins",
        "installed_plugins.json",
    ]);
    let parsed = v8_json::parse(&read_text(&path).ok()?).ok()?;
    let entries = plugin_entries(&parsed);
    let (key, value) = entries
        .iter()
        .find(|(key, _)| key == PLUGIN_KEY)
        .or_else(|| {
            entries
                .iter()
                .find(|(key, _)| key.starts_with(PLUGIN_PREFIX))
        })?;
    Some(InstalledPlugin {
        key: key.clone(),
        version: version_of(value),
    })
}
