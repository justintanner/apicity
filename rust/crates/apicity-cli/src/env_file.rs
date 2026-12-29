//! The dotenv file the CLI reads credentials from, and the line-preserving
//! editor `apicity setup 1password` writes it with.

use indexmap::IndexMap;

use crate::jstext::js_trim;
use crate::session::Env;
use apicity_node::fs as node_fs;

/// One `KEY=value` assignment of an env file.
pub type EnvFileEntry = (String, String);

/// The key one env-file line assigns, or `None` for a blank line, a comment
/// or a line that assigns nothing.
///
/// The parser and the `setup 1password` editor share this one rule, so the
/// editor replaces exactly the lines the parser would read.
pub fn env_file_key(raw_line: &str) -> Option<String> {
    let line = js_trim(raw_line);
    if line.is_empty() || line.starts_with('#') {
        return None;
    }
    let eq = line.find('=')?;
    if eq == 0 {
        return None;
    }
    let key = js_trim(&line[..eq]);
    if key.is_empty() {
        return None;
    }
    Some(key.to_string())
}

fn strip_quotes(value: &str) -> &str {
    let mut chars = value.chars();
    let (Some(first), Some(last)) = (chars.next(), chars.next_back()) else {
        return value;
    };
    if (first == '"' && last == '"') || (first == '\'' && last == '\'') {
        return &value[1..value.len() - 1];
    }
    value
}

/// Split on `\r?\n`, as the TypeScript parser's regular expression does.
fn split_lines(content: &str) -> impl Iterator<Item = &str> {
    content
        .split('\n')
        .map(|line| line.strip_suffix('\r').unwrap_or(line))
}

/// Every assignment of an env file, in file order.
pub fn parse_env_file(content: &str) -> Vec<EnvFileEntry> {
    let mut entries = Vec::new();
    for raw_line in split_lines(content) {
        let Some(key) = env_file_key(raw_line) else {
            continue;
        };
        let line = js_trim(raw_line);
        let after = line.find('=').map(|eq| &line[eq + 1..]).unwrap_or("");
        let value = strip_quotes(js_trim(after));
        entries.push((key, value.to_string()));
    }
    entries
}

/// A 1Password secret reference: the value `op run` and `op inject` resolve.
pub fn is_op_reference(value: &str) -> bool {
    value.starts_with("op://")
}

fn has_resolved_value(value: Option<&str>) -> bool {
    value.is_some_and(|value| !value.is_empty() && !is_op_reference(value))
}

/// Apply parsed entries to `env`: a value the environment already resolves
/// wins, a reference is skipped, and a literal replaces an unresolved
/// reference.
pub fn apply_env_file_entries(entries: &[EnvFileEntry], env: &mut Env) {
    for (key, value) in entries {
        if has_resolved_value(env.get(key)) || is_op_reference(value) {
            continue;
        }
        env.set(key, value);
    }
}

/// Every `op://` reference the entries assign, keyed by variable, first
/// occurrence winning. Nothing is resolved or exported here.
pub fn env_file_references(entries: &[EnvFileEntry]) -> IndexMap<String, String> {
    let mut references = IndexMap::new();
    for (key, value) in entries {
        if !is_op_reference(value) || references.contains_key(key) {
            continue;
        }
        references.insert(key.clone(), value.clone());
    }
    references
}

/// Read an env file as text; the error is the message a call reports.
pub fn read_env_file(path: &str) -> Result<String, String> {
    node_fs::read_text(path)
        .map_err(|message| format!("--env-file {path} could not be read: {message}"))
}

/// One line of an env file, kept apart from its line ending.
#[derive(Debug, Clone, PartialEq)]
struct EnvFileLine {
    /// The line without its `\n`; a CRLF line keeps its `\r` here.
    text: String,
    /// `"\n"`, or `""` for a last line with no newline.
    eol: &'static str,
}

fn split_file_lines(content: &str) -> Vec<EnvFileLine> {
    let mut lines = Vec::new();
    let mut rest = content;
    while !rest.is_empty() {
        match rest.find('\n') {
            None => {
                lines.push(EnvFileLine {
                    text: rest.to_string(),
                    eol: "",
                });
                break;
            }
            Some(newline) => {
                lines.push(EnvFileLine {
                    text: rest[..newline].to_string(),
                    eol: "\n",
                });
                rest = &rest[newline + 1..];
            }
        }
    }
    lines
}

fn join_file_lines(lines: &[EnvFileLine]) -> String {
    lines
        .iter()
        .map(|line| format!("{}{}", line.text, line.eol))
        .collect()
}

/// Replace the first line assigning `key`, drop any later one. Returns
/// whether the key was found.
fn replace_assignment(lines: &mut Vec<EnvFileLine>, key: &str, value: &str) -> bool {
    let mut found = false;
    let mut kept = Vec::with_capacity(lines.len());
    for line in lines.drain(..) {
        if env_file_key(&line.text).as_deref() != Some(key) {
            kept.push(line);
            continue;
        }
        if found {
            continue;
        }
        found = true;
        let cr = if line.text.ends_with('\r') { "\r" } else { "" };
        kept.push(EnvFileLine {
            text: format!("{key}={value}{cr}"),
            eol: line.eol,
        });
    }
    *lines = kept;
    found
}

/// Set each `KEY=value` in the file's content and change nothing else.
///
/// The first line assigning a key is replaced in place, keeping its `\r` if
/// it had one, and later lines assigning the same key are removed. A key the
/// file does not assign is appended at the end, after a newline when the
/// content lacks a final one. Every other byte stays as it was, so a second
/// identical run returns its input.
pub fn set_env_file_assignments(content: &str, assignments: &[EnvFileEntry]) -> String {
    let mut lines = split_file_lines(content);
    for (key, value) in assignments {
        if replace_assignment(&mut lines, key, value) {
            continue;
        }
        if let Some(last) = lines.last_mut() {
            if last.eol.is_empty() {
                last.eol = "\n";
            }
        }
        lines.push(EnvFileLine {
            text: format!("{key}={value}"),
            eol: "\n",
        });
    }
    join_file_lines(&lines)
}

/// What `remove_env_file_assignments` did.
#[derive(Debug, Clone, PartialEq)]
pub struct RemovedEnvFileAssignments {
    pub content: String,
    /// The keys found and removed, once each, in file order.
    pub removed: Vec<String>,
}

/// Delete every line assigning one of `keys`, and nothing else.
pub fn remove_env_file_assignments(content: &str, keys: &[&str]) -> RemovedEnvFileAssignments {
    let mut removed: Vec<String> = Vec::new();
    let mut kept = Vec::new();
    for line in split_file_lines(content) {
        match env_file_key(&line.text) {
            Some(key) if keys.contains(&key.as_str()) => {
                if !removed.contains(&key) {
                    removed.push(key);
                }
            }
            _ => kept.push(line),
        }
    }
    RemovedEnvFileAssignments {
        content: join_file_lines(&kept),
        removed,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_parser_reads_assignments_and_skips_the_rest() {
        let entries = parse_env_file("# c\nA=1\r\n B = \"two\" \nC='3'\n=x\nnope\nD=op://v/i/f\n");
        assert_eq!(
            entries,
            vec![
                ("A".to_string(), "1".to_string()),
                ("B".to_string(), "two".to_string()),
                ("C".to_string(), "3".to_string()),
                ("D".to_string(), "op://v/i/f".to_string()),
            ]
        );
    }

    #[test]
    fn applying_keeps_what_the_environment_already_resolves() {
        let mut env = Env::from_pairs([("A", "kept"), ("B", "op://v/b/f"), ("C", "")]);
        let entries = parse_env_file("A=new\nB=literal\nC=filled\nD=op://v/d/f\n");
        apply_env_file_entries(&entries, &mut env);
        assert_eq!(env.get("A"), Some("kept"));
        assert_eq!(env.get("B"), Some("literal"));
        assert_eq!(env.get("C"), Some("filled"));
        assert_eq!(env.get("D"), None);
        assert_eq!(
            env_file_references(&entries).get("D").map(String::as_str),
            Some("op://v/d/f")
        );
    }

    #[test]
    fn the_editor_changes_only_the_assigned_lines() {
        let content = "# keep\r\nA=1\r\nB=2\nA=3";
        let edited = set_env_file_assignments(
            content,
            &[
                ("A".to_string(), "9".to_string()),
                ("Z".to_string(), "z".to_string()),
            ],
        );
        assert_eq!(edited, "# keep\r\nA=9\r\nB=2\nZ=z\n");
        let removed = remove_env_file_assignments(&edited, &["A", "Q"]);
        assert_eq!(removed.content, "# keep\r\nB=2\nZ=z\n");
        assert_eq!(removed.removed, vec!["A".to_string()]);
    }
}
