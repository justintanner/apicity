//! The embedded cost tables.
//!
//! `build.rs` compiles every JSON file under `rust/spec/cost` in as text.
//! Nothing here is parsed at startup: a file is parsed the first time
//! something asks for it, and a family of files (one per provider) parses
//! only the member that is asked for.

use std::sync::OnceLock;

use serde::de::DeserializeOwned;

include!(concat!(env!("OUT_DIR"), "/embedded.rs"));

/// The text of one embedded file, e.g. `pricing/fal.json`.
pub(crate) fn text(name: &str) -> Option<&'static str> {
    EMBEDDED
        .binary_search_by(|(candidate, _)| (*candidate).cmp(name))
        .ok()
        .map(|index| EMBEDDED[index].1)
}

/// Parse embedded text. The files are written by `export-cost.mjs` and read
/// by the types beside them, so a failure here is a build defect, not input.
pub(crate) fn parse_text<T: DeserializeOwned>(name: &str, text: &str) -> T {
    serde_json::from_str(text)
        .unwrap_or_else(|error| panic!("embedded rust/spec/cost/{name} does not parse: {error}"))
}

/// Parse one embedded file that must exist.
pub(crate) fn parse<T: DeserializeOwned>(name: &str) -> T {
    let text =
        text(name).unwrap_or_else(|| panic!("rust/spec/cost/{name} is not embedded in this build"));
    parse_text(name, text)
}

struct LazyFile<T> {
    stem: &'static str,
    name: &'static str,
    text: &'static str,
    value: OnceLock<T>,
}

/// The JSON files directly inside one embedded directory, each parsed on
/// first use: `LazyFiles::new("pricing/")` holds `pricing/<stem>.json`.
pub(crate) struct LazyFiles<T: 'static> {
    directory: &'static str,
    files: OnceLock<Vec<LazyFile<T>>>,
}

impl<T: DeserializeOwned> LazyFiles<T> {
    pub(crate) const fn new(directory: &'static str) -> Self {
        Self {
            directory,
            files: OnceLock::new(),
        }
    }

    fn files(&self) -> &[LazyFile<T>] {
        self.files.get_or_init(|| {
            let mut files: Vec<LazyFile<T>> = EMBEDDED
                .iter()
                .filter_map(|(name, text)| {
                    let stem = name.strip_prefix(self.directory)?.strip_suffix(".json")?;
                    (!stem.contains('/')).then_some(LazyFile {
                        stem,
                        name,
                        text,
                        value: OnceLock::new(),
                    })
                })
                .collect();
            files.sort_by_key(|file| file.stem);
            files
        })
    }

    /// The file names without directory or extension, sorted.
    pub(crate) fn stems(&self) -> impl Iterator<Item = &'static str> + '_ {
        self.files().iter().map(|file| file.stem)
    }

    /// One file's parsed content, or `None` when there is no such file.
    pub(crate) fn get(&self, stem: &str) -> Option<&T> {
        let files = self.files();
        let index = files.binary_search_by(|file| file.stem.cmp(stem)).ok()?;
        let file = &files[index];
        Some(file.value.get_or_init(|| parse_text(file.name, file.text)))
    }
}
