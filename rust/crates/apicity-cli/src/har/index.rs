//! The capture directory's index: one JSON line per recording.

use apicity_har::scrub::unreadable;
use serde_json::Value;

use crate::jstext::{js_trim, node_join, node_resolve};
use crate::v8_json;
use apicity_node::fs::read_text;

/// The fields every row has, all of them text.
const TEXT_FIELDS: [&str; 6] = ["ts", "callId", "provider", "endpoint", "outcome", "file"];

/// A text field of a row [`read_index`] accepted.
pub fn text_of<'a>(row: &'a Value, field: &str) -> &'a str {
    row.get(field).and_then(Value::as_str).unwrap_or_default()
}

fn read_row(line: &str) -> Result<Value, String> {
    let row = v8_json::parse(line)?;
    if row.is_null() {
        return Err(unreadable(Some(&row), TEXT_FIELDS[0]));
    }
    let is_whole = TEXT_FIELDS
        .iter()
        .all(|field| row.get(field).is_some_and(Value::is_string));
    match is_whole {
        true => Ok(row),
        false => Err("invalid capture index row".to_string()),
    }
}

/// Every row, oldest first; none when nothing was ever captured there.
pub fn read_index(directory: &str) -> Result<Vec<Value>, String> {
    let path = node_join(&[directory, "index.jsonl"]);
    let is_missing =
        std::fs::metadata(&path).is_err_and(|error| error.kind() == std::io::ErrorKind::NotFound);
    if is_missing {
        return Ok(Vec::new());
    }
    read_text(&path)?
        .split('\n')
        .filter(|line| !js_trim(line).is_empty())
        .map(read_row)
        .collect()
}

/// Where a row's recording is. An index that points out of its own
/// directory is not one this CLI wrote.
pub fn indexed_path(directory: &str, file: &str) -> Result<String, String> {
    let target = node_resolve(directory, file);
    let root = directory.trim_end_matches('/');
    let inside = match target.strip_prefix(root) {
        Some("") => true,
        Some(rest) => rest.starts_with('/') && !rest.starts_with("/.."),
        None => false,
    };
    match inside {
        true => Ok(target),
        false => Err("capture index file escapes its directory".to_string()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_row_stays_in_its_directory() {
        assert_eq!(indexed_path("/a/b", "c/d.har").unwrap(), "/a/b/c/d.har");
        assert_eq!(indexed_path("/a/b", "").unwrap(), "/a/b");
        for file in ["../c.har", "/etc/hosts", "c/../../x", "..x"] {
            assert!(indexed_path("/a/b", file).is_err(), "{file}");
        }
        assert!(indexed_path("/a/b", "../bc/d").is_err());
    }
}
