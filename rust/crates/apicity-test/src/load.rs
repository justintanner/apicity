//! Read the committed spec from disk.

use std::fs;
use std::io::Read;
use std::path::{Path, PathBuf};

use apicity_check::SchemaSource;
use apicity_core::{Catalog, ProviderSpec};
use flate2::read::GzDecoder;
use serde_json::Value;

fn read(path: &Path) -> Result<String, String> {
    fs::read_to_string(path).map_err(|error| format!("{}: {error}", path.display()))
}

/// The text of a file packed with gzip.
pub fn read_gzip(path: &Path) -> std::io::Result<String> {
    let mut text = String::new();
    GzDecoder::new(fs::File::open(path)?).read_to_string(&mut text)?;
    Ok(text)
}

/// The vectors of a packed file, which has one on every line.
pub fn read_lines(path: &Path) -> Result<Vec<Value>, String> {
    let text = read_gzip(path).map_err(|error| format!("{}: {error}", path.display()))?;
    let parse = |line: &str| {
        serde_json::from_str(line).map_err(|error| format!("{}: {error}", path.display()))
    };
    text.lines().map(parse).collect()
}

fn json_files(dir: &Path) -> Result<Vec<PathBuf>, String> {
    let entries = fs::read_dir(dir).map_err(|error| format!("{}: {error}", dir.display()))?;
    let mut paths: Vec<PathBuf> = entries
        .filter_map(|entry| entry.ok().map(|entry| entry.path()))
        .filter(|path| path.extension().is_some_and(|ext| ext == "json"))
        .collect();
    paths.sort();
    Ok(paths)
}

/// A provider's schemas. The run needs them to its end, so nothing frees them.
fn load_schemas(path: &Path) -> Result<Option<&'static SchemaSource>, String> {
    if !path.exists() {
        return Ok(None);
    }
    let source = SchemaSource::new(Box::leak(read(path)?.into_boxed_str()));
    Ok(Some(Box::leak(Box::new(source))))
}

/// Load every `providers/<provider>.json` under `spec`, each with its
/// `schemas/<provider>.json`.
pub fn load_catalog(spec: &Path) -> Result<Catalog, String> {
    let providers = json_files(&spec.join("providers"))?
        .iter()
        .map(|path| {
            let provider: ProviderSpec = serde_json::from_str(&read(path)?)
                .map_err(|error| format!("{}: {error}", path.display()))?;
            let file = format!("schemas/{}.json", provider.provider);
            let schemas = load_schemas(&spec.join(file))?;
            Ok(ProviderSpec {
                schemas,
                ..provider
            })
        })
        .collect::<Result<Vec<ProviderSpec>, String>>()?;
    Ok(Catalog::new(providers))
}
