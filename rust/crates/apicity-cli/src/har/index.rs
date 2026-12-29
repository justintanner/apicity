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
    let inside = {
        #[cfg(not(windows))]
        {
            let root = directory.trim_end_matches('/');
            match target.strip_prefix(root) {
                Some("") => true,
                Some(rest) => rest.starts_with('/') && !rest.starts_with("/.."),
                None => false,
            }
        }
        #[cfg(windows)]
        {
            let root = node_resolve(directory, "");
            let target_lc = target.to_lowercase();
            let root_lc = root.to_lowercase();
            if target_lc == root_lc {
                true
            } else if root_lc.ends_with('\\') {
                target_lc
                    .strip_prefix(&root_lc)
                    .is_some_and(|rest| !rest.starts_with(".."))
            } else {
                target_lc
                    .strip_prefix(&root_lc)
                    .is_some_and(|rest| rest.starts_with('\\') && !rest.starts_with("\\.."))
            }
        }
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
        #[cfg(not(windows))]
        let (root, joined, escaped) = ("/a/b", "/a/b/c/d.har", "/etc/hosts");
        #[cfg(windows)]
        let (root, joined, escaped) = ("C:\\a\\b", "C:\\a\\b\\c\\d.har", "D:\\etc\\hosts");
        assert_eq!(indexed_path(root, "c/d.har").unwrap(), joined);
        assert_eq!(indexed_path(root, "").unwrap(), root);
        for file in ["../c.har", escaped, "c/../../x", "..x"] {
            assert!(indexed_path(root, file).is_err(), "{file}");
        }
        assert!(indexed_path(root, "../bc/d").is_err());
    }
}
