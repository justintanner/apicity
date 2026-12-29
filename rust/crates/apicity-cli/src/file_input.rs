//! Local files in a request: `{"$file": "<path>"}` at a declared file
//! argument becomes the file's bytes, and nowhere else is it accepted.
//!
//! Port of `file-input.ts`. Every shape check comes before any file is read;
//! the CLI's own files (its env file, the pay gate's secret, grants, ledger
//! and captures) are never uploaded.

use std::fs;
use std::io::Read;
use std::os::unix::fs::{MetadataExt, OpenOptionsExt};

use apicity_core::spec::{CallShape, CallShapeArgument};
use base64::Engine;
use serde_json::{Map, Value};
use sha2::{Digest, Sha256};

use crate::credentials::CredentialSources;
use crate::errors::{CliError, CliResult};
use crate::jstext::{node_basename, node_extname, node_join, node_resolve};
use crate::session::{home_of, Session};

const MAX_BYTES: u64 = 512 * 1024 * 1024;

/// The media type a file's extension stands for, when the caller named none.
fn type_for_extension(extension: &str) -> &'static str {
    match extension {
        ".txt" => "text/plain",
        ".md" => "text/markdown",
        ".csv" => "text/csv",
        ".json" => "application/json",
        ".jsonl" => "application/jsonl",
        ".pdf" => "application/pdf",
        ".zip" => "application/zip",
        ".png" => "image/png",
        ".jpg" | ".jpeg" => "image/jpeg",
        ".webp" => "image/webp",
        ".gif" => "image/gif",
        _ => "",
    }
}

/// One `{"$file": ...}` value, checked.
#[derive(Debug, Clone, PartialEq)]
struct FileReference {
    file: String,
    name: Option<String>,
    kind: Option<String>,
}

/// What the file arguments of one call need to know about the process.
pub struct FileOptions<'a> {
    pub session: &'a Session,
    pub sources: &'a CredentialSources,
    pub paygate_secret_file: Option<&'a str>,
}

/// A file read for upload: the value the runtime sends and the path-free
/// description that stands for it everywhere else.
struct Upload {
    blob: Value,
    description: Value,
}

/// The result of resolving a request's file arguments.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct FileInputs {
    /// The only value that goes to the runtime.
    pub body: Option<Value>,
    /// A path-free request for approval, capture and output.
    pub request: Option<Value>,
    /// File metadata for the `--verbose` line, without the rest of the body.
    pub descriptors: Option<Vec<Value>>,
}

/// A character of Unicode's control category (`\p{Cc}`).
fn is_control(ch: char) -> bool {
    matches!(ch, '\u{0}'..='\u{1f}' | '\u{7f}'..='\u{9f}')
}

/// A multipart filename, or a skill path, that names a file: not empty, no
/// control character, and not ending in a separator.
fn valid_part_name(value: Option<&Value>) -> bool {
    match value.and_then(Value::as_str) {
        Some(text) => {
            !text.is_empty() && !text.chars().any(is_control) && !text.ends_with(['\\', '/'])
        }
        None => false,
    }
}

fn needs_local_file(slot: &str) -> CliError {
    CliError::usage(format!("{slot} needs a local file"))
        .with_hint("pass {\"$file\":\"<path>\"} with optional string fields \"name\" and \"type\"")
}

fn valid_reference_name(value: &Value) -> bool {
    valid_part_name(Some(value))
        && !value
            .as_str()
            .is_some_and(|name| name.contains(['\\', '/']))
}

fn valid_reference_type(value: &Value) -> bool {
    value
        .as_str()
        .is_some_and(|kind| kind.chars().all(|ch| (' '..='~').contains(&ch)))
}

/// Read one `{"$file": "<path>", "name"?, "type"?}` value.
fn reference(value: Option<&Value>, slot: &str) -> CliResult<FileReference> {
    let refused = || needs_local_file(slot);
    let map = value.and_then(Value::as_object).ok_or_else(refused)?;
    let file = map
        .get("$file")
        .and_then(Value::as_str)
        .filter(|file| !file.is_empty())
        .ok_or_else(refused)?;
    if map
        .keys()
        .any(|key| !["$file", "name", "type"].contains(&key.as_str()))
    {
        return Err(refused());
    }
    if map
        .get("name")
        .is_some_and(|name| !valid_reference_name(name))
    {
        return Err(refused());
    }
    if map
        .get("type")
        .is_some_and(|kind| !valid_reference_type(kind))
    {
        return Err(refused());
    }
    Ok(FileReference {
        file: file.to_string(),
        name: map.get("name").and_then(Value::as_str).map(str::to_string),
        kind: map.get("type").and_then(Value::as_str).map(str::to_string),
    })
}

/// One step into a JSON document.
#[derive(Debug, Clone, PartialEq)]
enum Step {
    Key(String),
    Index(usize),
}

type JsonPath = Vec<Step>;

fn at<'a>(root: &'a Value, path: &[Step]) -> Option<&'a Value> {
    path.iter().try_fold(root, |node, step| match step {
        Step::Key(key) => node.as_object()?.get(key),
        Step::Index(index) => node.as_array()?.get(*index),
    })
}

/// Where a place in the body the caller wrote sits in the normalized
/// request: a body that was not an object became the first argument, and an
/// alias became its parameter.
struct BodyMapping<'a> {
    wrapped_as: Option<&'a str>,
    aliases: Vec<(&'a str, &'a str)>,
}

impl<'a> BodyMapping<'a> {
    fn new(shape: Option<&'a CallShape>, raw: &Value) -> Self {
        let arguments: &[CallShapeArgument] = shape
            .and_then(|shape| shape.arguments.as_deref())
            .unwrap_or(&[]);
        let wrapped_as = match raw {
            Value::Object(_) => None,
            _ => arguments.first().map(|first| first.param.as_str()),
        };
        let aliases = arguments
            .iter()
            .filter_map(|argument| Some((argument.alias.as_deref()?, argument.param.as_str())))
            .collect();
        Self {
            wrapped_as,
            aliases,
        }
    }

    fn normalized_path(&self, raw_path: &[Step]) -> JsonPath {
        if let Some(param) = self.wrapped_as {
            let mut path = vec![Step::Key(param.to_string())];
            path.extend(raw_path.iter().cloned());
            return path;
        }
        let mut path = raw_path.to_vec();
        if let Some(Step::Key(first)) = path.first_mut() {
            if let Some((_, param)) = self.aliases.iter().find(|(alias, _)| alias == first) {
                *first = param.to_string();
            }
        }
        path
    }
}

fn misplaced_reference() -> CliError {
    CliError::usage("$file is allowed only at a declared file argument")
        .with_hint("check callShape.arguments in apicity describe --json")
}

/// Refuse a `$file` anywhere but at a declared file argument.
///
/// The body is checked as the caller wrote it, not only as normalized: a
/// flag that overrides a field must never turn a misplaced `$file` into a
/// value that is silently ignored.
fn reject_other_references(
    raw: Option<&Value>,
    normalized: Option<&Value>,
    declared: &[JsonPath],
    mapping: &BodyMapping,
) -> CliResult<()> {
    let Some(raw) = raw else {
        return Ok(());
    };
    let mut todo: Vec<(JsonPath, &Value)> = vec![(Vec::new(), raw)];
    while let Some((path, value)) = todo.pop() {
        let mapped = mapping.normalized_path(&path);
        let is_declared = declared.contains(&mapped)
            && normalized.and_then(|root| at(root, &mapped)) == Some(value);
        if is_declared {
            continue;
        }
        match value {
            Value::Object(map) => {
                if map.contains_key("$file") {
                    return Err(misplaced_reference());
                }
                for (key, child) in map {
                    let mut next = path.clone();
                    next.push(Step::Key(key.clone()));
                    todo.push((next, child));
                }
            }
            Value::Array(items) => {
                for (index, child) in items.iter().enumerate() {
                    let mut next = path.clone();
                    next.push(Step::Index(index));
                    todo.push((next, child));
                }
            }
            _ => {}
        }
    }
    Ok(())
}

/// True when `path` is `root` or lies below it. Both are resolved paths.
fn inside(path: &str, root: &str) -> bool {
    if path == root || root == "/" {
        return true;
    }
    path.strip_prefix(root)
        .is_some_and(|rest| rest.starts_with('/'))
}

/// The CLI's own directories and credential files, as they resolve now.
struct ProtectedLocations {
    roots: Vec<String>,
    credentials: Vec<(u64, u64)>,
}

impl ProtectedLocations {
    fn covers(&self, path: &str, dev: u64, ino: u64) -> bool {
        self.roots.iter().any(|root| inside(path, root)) || self.credentials.contains(&(dev, ino))
    }
}

/// The resolved form of each path that exists. One that cannot be checked
/// for any reason but absence stops the upload.
fn existing(paths: &[Option<String>], cwd: &str) -> CliResult<Vec<String>> {
    let mut out: Vec<String> = Vec::new();
    for path in paths.iter().flatten().filter(|path| !path.is_empty()) {
        match fs::canonicalize(node_resolve(cwd, path)) {
            Ok(real) => {
                let real = real.to_string_lossy().into_owned();
                if !out.contains(&real) {
                    out.push(real);
                }
            }
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => {}
            Err(_) => {
                return Err(CliError::usage(format!(
                    "cannot verify protected location {path}"
                )))
            }
        }
    }
    Ok(out)
}

fn protected_locations(options: &FileOptions) -> CliResult<ProtectedLocations> {
    let env = &options.sources.env;
    let cwd = &options.session.cwd;
    let config = node_join(&[&home_of(env), ".config", "apicity"]);
    let directory = |variable: &str, name: &str| {
        Some(match env.truthy(variable) {
            Some(value) => value.to_string(),
            None => node_join(&[&config, name]),
        })
    };
    let directories = [
        Some(config.clone()),
        directory("APICITY_PAYGATE_GRANT_DIR", "paygate-grants"),
        directory("APICITY_PAYGATE_LEDGER_DIR", "paygate-consumed"),
        directory("APICITY_HAR_DIR", "har"),
    ];
    let secret_file = options
        .paygate_secret_file
        .map(str::to_string)
        .or_else(|| env.get("APICITY_PAYGATE_SECRET_FILE").map(str::to_string));
    let files = [Some(options.sources.env_file.path.clone()), secret_file];
    let roots = existing(&directories, cwd)?;
    let credentials = existing(&files, cwd)?
        .iter()
        .filter_map(|path| fs::metadata(path).ok())
        .map(|stat| (stat.dev(), stat.ino()))
        .collect();
    Ok(ProtectedLocations { roots, credentials })
}

fn cannot_upload(reference: &FileReference, reason: &str) -> CliError {
    CliError::usage(format!("cannot upload {}. {reason}", reference.file))
}

/// The checked path is opened as itself, and a FIFO that slipped in cannot
/// block the read.
const OPEN_FLAGS: i32 = libc::O_NOFOLLOW | libc::O_NONBLOCK;

/// Read exactly the bytes of the file that was checked.
fn read_checked(reference: &FileReference, path: &str, stat: &fs::Metadata) -> CliResult<Vec<u8>> {
    let unreadable = || cannot_upload(reference, "The path is missing or unreadable");
    let mut file = fs::OpenOptions::new()
        .read(true)
        .custom_flags(OPEN_FLAGS)
        .open(path)
        .map_err(|_| unreadable())?;
    let opened = file.metadata().map_err(|_| unreadable())?;
    let same = opened.is_file()
        && opened.dev() == stat.dev()
        && opened.ino() == stat.ino()
        && opened.size() == stat.size();
    if !same {
        return Err(cannot_upload(
            reference,
            "The file changed while opening it",
        ));
    }
    let wanted = opened.size();
    let mut bytes = Vec::with_capacity(wanted as usize);
    file.by_ref()
        .take(wanted)
        .read_to_end(&mut bytes)
        .map_err(|_| unreadable())?;
    let grown = file
        .metadata()
        .map(|now| now.size() != wanted)
        .unwrap_or(true);
    if bytes.len() as u64 != wanted || grown {
        return Err(cannot_upload(
            reference,
            "The file changed while reading it",
        ));
    }
    Ok(bytes)
}

fn text(value: &str) -> Value {
    Value::String(value.to_string())
}

/// Check one referenced file and read it.
fn read_upload(
    reference: &FileReference,
    cwd: &str,
    protected: &ProtectedLocations,
) -> CliResult<Upload> {
    let unreadable = || cannot_upload(reference, "The path is missing or unreadable");
    let real = fs::canonicalize(node_resolve(cwd, &reference.file)).map_err(|_| unreadable())?;
    let path = real.to_string_lossy().into_owned();
    let stat = fs::metadata(&path).map_err(|_| unreadable())?;
    if protected.covers(&path, stat.dev(), stat.ino()) {
        return Err(cannot_upload(
            reference,
            "This is a protected Apicity file or directory",
        ));
    }
    if !stat.is_file() {
        return Err(cannot_upload(reference, "A regular file is required"));
    }
    if stat.mode() & 0o444 == 0 {
        return Err(cannot_upload(reference, "The file is unreadable"));
    }
    if stat.size() > MAX_BYTES {
        return Err(cannot_upload(
            reference,
            "The file exceeds the 512 MiB limit",
        ));
    }
    let name = match &reference.name {
        Some(name) => name.clone(),
        None => node_basename(&reference.file),
    };
    if !valid_part_name(Some(&text(&name))) {
        return Err(cannot_upload(reference, "A valid filename is required"));
    }
    let bytes = read_checked(reference, &path, &stat)?;
    // A `File` keeps its type in lower case.
    let kind = match &reference.kind {
        Some(kind) => kind.to_ascii_lowercase(),
        None => type_for_extension(&node_extname(&reference.file).to_lowercase()).to_string(),
    };
    let mut blob = Map::new();
    blob.insert("filename".to_string(), text(&name));
    blob.insert("type".to_string(), text(&kind));
    blob.insert(
        "base64".to_string(),
        text(&base64::engine::general_purpose::STANDARD.encode(&bytes)),
    );
    let mut wrapped = Map::new();
    wrapped.insert("$blob".to_string(), Value::Object(blob));
    let mut described = Map::new();
    described.insert(
        "sha256".to_string(),
        text(&hex::encode(Sha256::digest(&bytes))),
    );
    described.insert("bytes".to_string(), Value::from(bytes.len() as u64));
    described.insert("name".to_string(), text(&name));
    described.insert("type".to_string(), text(&kind));
    let mut description = Map::new();
    description.insert("$file".to_string(), Value::Object(described));
    Ok(Upload {
        blob: Value::Object(wrapped),
        description: Value::Object(description),
    })
}

/// A declared place a file goes, found before any file is read.
struct Pending {
    reference: FileReference,
    /// Where the reference sits in the normalized request.
    path: JsonPath,
}

/// Find the file references of one argument that is a list of files, each
/// `{path, data: {"$file": ...}}`.
fn pending_in_list(
    param: &str,
    value: Option<&Value>,
    pending: &mut Vec<Pending>,
) -> CliResult<()> {
    let items = value
        .and_then(Value::as_array)
        .filter(|items| !items.is_empty())
        .ok_or_else(|| CliError::usage(format!("{param} must be a non-empty array of files")))?;
    for (index, item) in items.iter().enumerate() {
        let slot = format!("{param}[{index}]");
        let named = item
            .as_object()
            .is_some_and(|record| valid_part_name(record.get("path")));
        if !named {
            return Err(CliError::usage(format!("{slot}.path must name a file")));
        }
        pending.push(Pending {
            reference: reference(item.get("data"), &format!("{slot}.data"))?,
            path: vec![
                Step::Key(param.to_string()),
                Step::Index(index),
                Step::Key("data".to_string()),
            ],
        });
    }
    Ok(())
}

fn find_pending(shape: &CallShape, normalized: &Map<String, Value>) -> CliResult<Vec<Pending>> {
    let mut pending = Vec::new();
    for argument in shape.arguments.iter().flatten() {
        let value = normalized.get(&argument.param);
        if value.is_none() && argument.optional {
            continue;
        }
        if argument.kind == "file" {
            pending.push(Pending {
                reference: reference(value, &argument.param)?,
                path: vec![Step::Key(argument.param.clone())],
            });
        }
        let lists_files = argument
            .files
            .as_ref()
            .is_some_and(|files| files.iter().any(|slot| slot == "[].data"));
        if lists_files {
            pending_in_list(&argument.param, value, &mut pending)?;
        }
    }
    Ok(pending)
}

fn set_at(root: &mut Value, path: &[Step], replacement: Value) {
    let mut node = root;
    for step in path {
        let next = match step {
            Step::Key(key) => node.as_object_mut().and_then(|map| map.get_mut(key)),
            Step::Index(index) => node.as_array_mut().and_then(|items| items.get_mut(*index)),
        };
        match next {
            Some(next) => node = next,
            None => return,
        }
    }
    *node = replacement;
}

/// Resolve the declared file arguments of one request, and nothing else.
pub fn resolve_file_inputs(
    shape: Option<&CallShape>,
    raw: Option<&Value>,
    normalized: Option<Value>,
    options: &FileOptions,
) -> CliResult<FileInputs> {
    let mapping = BodyMapping::new(shape, raw.unwrap_or(&Value::Null));
    let declares_arguments = shape.is_some_and(|shape| shape.arguments.is_some());
    let record = normalized.as_ref().and_then(Value::as_object);
    let (Some(shape), Some(record), true) = (shape, record, declares_arguments) else {
        reject_other_references(raw, normalized.as_ref(), &[], &mapping)?;
        return Ok(FileInputs {
            body: normalized,
            ..FileInputs::default()
        });
    };
    let pending = find_pending(shape, record)?;
    let declared: Vec<JsonPath> = pending.iter().map(|item| item.path.clone()).collect();
    reject_other_references(raw, normalized.as_ref(), &declared, &mapping)?;
    if pending.is_empty() {
        return Ok(FileInputs {
            body: normalized,
            ..FileInputs::default()
        });
    }
    if record.contains_key("filename") && !valid_part_name(record.get("filename")) {
        return Err(CliError::usage("filename must name a file"));
    }
    let protected = protected_locations(options)?;
    let mut body = Value::Object(record.clone());
    let mut request = Value::Object(record.clone());
    let mut descriptors = Vec::new();
    for item in &pending {
        let upload = read_upload(&item.reference, &options.session.cwd, &protected)?;
        set_at(&mut body, &item.path, upload.blob);
        set_at(&mut request, &item.path, upload.description.clone());
        descriptors.push(upload.description);
    }
    Ok(FileInputs {
        body: Some(body),
        request: Some(request),
        descriptors: Some(descriptors),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn a_reference_is_a_path_with_optional_name_and_type() {
        let good = json!({"$file": "a.txt", "name": "b.txt", "type": "text/plain"});
        assert_eq!(
            reference(Some(&good), "file").unwrap(),
            FileReference {
                file: "a.txt".to_string(),
                name: Some("b.txt".to_string()),
                kind: Some("text/plain".to_string()),
            }
        );
        for bad in [
            json!("a.txt"),
            json!({"$file": ""}),
            json!({"$file": "a", "extra": 1}),
            json!({"$file": "a", "name": "dir/b"}),
            json!({"$file": "a", "name": null}),
            json!({"$file": "a", "type": "caf\u{e9}"}),
        ] {
            assert_eq!(
                reference(Some(&bad), "file").unwrap_err().message,
                "file needs a local file",
                "{bad}"
            );
        }
    }

    #[test]
    fn a_part_name_names_a_file() {
        assert!(valid_part_name(Some(&json!("skill/SKILL.md"))));
        assert!(!valid_part_name(Some(&json!("skill/"))));
        assert!(!valid_part_name(Some(&json!("a\nb"))));
        assert!(!valid_part_name(Some(&json!(""))));
        assert!(!valid_part_name(Some(&json!(3))));
        assert!(!valid_part_name(None));
    }

    #[test]
    fn inside_means_the_directory_or_below_it() {
        assert!(inside("/a/b", "/a/b"));
        assert!(inside("/a/b/c", "/a/b"));
        assert!(!inside("/a/bc", "/a/b"));
        assert!(!inside("/a", "/a/b"));
    }
}
