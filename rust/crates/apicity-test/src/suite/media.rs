//! Expand long runs of base64 once. A byte range in an existing recording
//! or fixture is stored by reference; verify it before using it as evidence.

use std::collections::HashMap;
use std::fs;
use std::path::{Component, Path};

use base64::{engine::general_purpose::STANDARD_NO_PAD, Engine};
use serde::Deserialize;
use sha2::{Digest, Sha256};

const MARK: &str = "@apicity-media:";

#[derive(Deserialize)]
struct Entry {
    sha256: String,
    #[serde(flatten)]
    source: Source,
}

#[derive(Deserialize)]
#[serde(untagged)]
enum Source {
    Literal {
        text: String,
    },
    Slice {
        file: String,
        start: usize,
        length: usize,
    },
    Fixture {
        file: String,
        base64: bool,
    },
}

fn read(repo: &Path, file: &str) -> Result<Vec<u8>, String> {
    let path = Path::new(file);
    if !(path.starts_with("tests/recordings") || path.starts_with("tests/fixtures"))
        || !path.components().all(|c| matches!(c, Component::Normal(_)))
    {
        return Err(format!("invalid media path {file}"));
    }
    fs::read(repo.join(path)).map_err(|e| format!("{file}: {e}"))
}

impl Source {
    fn resolve(self, repo: &Path) -> Result<String, String> {
        match self {
            Self::Literal { text } => Ok(text),
            Self::Slice {
                file,
                start,
                length,
            } => {
                let bytes = read(repo, &file)?;
                let slice = bytes
                    .get(start..start.saturating_add(length))
                    .ok_or_else(|| format!("invalid media range in {file}"))?;
                String::from_utf8(slice.to_vec()).map_err(|e| e.to_string())
            }
            Self::Fixture { file, base64: true } => Ok(STANDARD_NO_PAD.encode(read(repo, &file)?)),
            Self::Fixture { .. } => Err("invalid media encoding".into()),
        }
    }
}

#[derive(Default)]
pub(super) struct Media(HashMap<String, String>);

impl Media {
    pub fn load(dir: &Path, repo: &Path) -> Result<Self, String> {
        let path = dir.join("media.jsonl.gz");
        let mut media = HashMap::new();
        if path.exists() {
            super::lines(&path, |line| {
                let entry: Entry = serde_json::from_str(line).map_err(|e| e.to_string())?;
                let text = entry.source.resolve(repo)?;
                if hex::encode(Sha256::digest(&text)) != entry.sha256
                    || !text
                        .bytes()
                        .all(|b| b.is_ascii_alphanumeric() || b"+/-_".contains(&b))
                {
                    return Err(format!("media differs for {}", entry.sha256));
                }
                media.insert(entry.sha256, text);
                Ok(())
            })?;
        }
        Ok(Self(media))
    }

    pub fn expand<'a>(&self, line: &'a str) -> Result<std::borrow::Cow<'a, str>, String> {
        if !line.contains(MARK) {
            return Ok(line.into());
        }
        let mut pieces = line.split(MARK);
        let mut text = pieces.next().unwrap().to_string();
        for piece in pieces {
            let (key, tail) = piece.split_at_checked(64).ok_or("short media reference")?;
            text.push_str(
                self.0
                    .get(key)
                    .ok_or_else(|| format!("missing media {key}"))?,
            );
            text.push_str(tail);
        }
        Ok(text.into())
    }
}
