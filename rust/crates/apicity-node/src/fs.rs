//! File-system error messages in Node's words.
//!
//! The TypeScript CLI puts `err.message` of a failed `readFileSync` or
//! `writeFileSync` into its hints (`ENOENT: no such file or directory, open
//! 'x.json'`), so the same failure has to read the same way here.

use std::ffi::CString;
use std::fs::Metadata;
use std::io;
use std::os::unix::fs::DirBuilderExt;

/// The errno name and libuv's description of `error`.
fn code_and_text(error: &io::Error) -> (&'static str, &'static str) {
    // An error made without an errno has only a kind, and a chain of links
    // that never ends has no stable one.
    match error.raw_os_error() {
        Some(libc::ELOOP) => return ("ELOOP", "too many symbolic links encountered"),
        Some(libc::EPERM) => return ("EPERM", "operation not permitted"),
        Some(libc::ENOENT) => return ("ENOENT", "no such file or directory"),
        Some(libc::EIO) => return ("EIO", "i/o error"),
        Some(libc::EBADF) => return ("EBADF", "bad file descriptor"),
        Some(libc::EACCES) => return ("EACCES", "permission denied"),
        Some(libc::EBUSY) => return ("EBUSY", "resource busy or locked"),
        Some(libc::EEXIST) => return ("EEXIST", "file already exists"),
        Some(libc::EXDEV) => return ("EXDEV", "cross-device link not permitted"),
        Some(libc::ENOTDIR) => return ("ENOTDIR", "not a directory"),
        Some(libc::EISDIR) => return ("EISDIR", "illegal operation on a directory"),
        Some(libc::EINVAL) => return ("EINVAL", "invalid argument"),
        Some(libc::ENFILE) => return ("ENFILE", "file table overflow"),
        Some(libc::EMFILE) => return ("EMFILE", "too many open files"),
        Some(libc::ENOSPC) => return ("ENOSPC", "no space left on device"),
        Some(libc::EROFS) => return ("EROFS", "read-only file system"),
        Some(libc::EMLINK) => return ("EMLINK", "too many links"),
        Some(libc::EPIPE) => return ("EPIPE", "broken pipe"),
        _ => {}
    }
    match error.kind() {
        io::ErrorKind::NotFound => ("ENOENT", "no such file or directory"),
        io::ErrorKind::PermissionDenied => ("EACCES", "permission denied"),
        io::ErrorKind::AlreadyExists => ("EEXIST", "file already exists"),
        io::ErrorKind::IsADirectory => ("EISDIR", "illegal operation on a directory"),
        io::ErrorKind::NotADirectory => ("ENOTDIR", "not a directory"),
        io::ErrorKind::DirectoryNotEmpty => ("ENOTEMPTY", "directory not empty"),
        io::ErrorKind::ReadOnlyFilesystem => ("EROFS", "read-only file system"),
        io::ErrorKind::StorageFull => ("ENOSPC", "no space left on device"),
        io::ErrorKind::InvalidFilename => ("ENAMETOOLONG", "name too long"),
        io::ErrorKind::InvalidInput => ("EINVAL", "invalid argument"),
        io::ErrorKind::ResourceBusy => ("EBUSY", "resource busy or locked"),
        io::ErrorKind::CrossesDevices => ("EXDEV", "cross-device link not permitted"),
        _ => ("EIO", "i/o error"),
    }
}

/// The errno name alone: `ENOENT`, `EACCES`, …
pub fn error_code(error: &io::Error) -> &'static str {
    code_and_text(error).0
}

/// `CODE: description, syscall 'path'`.
pub fn syscall_error(error: &io::Error, syscall: &str, path: &str) -> String {
    let (code, text) = code_and_text(error);
    format!("{code}: {text}, {syscall} '{path}'")
}

/// The message of a failed `readFileSync(path)`. A directory opens fine and
/// fails at the read, which Node reports without a path.
pub fn read_file_error(error: &io::Error, path: &str) -> String {
    let (code, text) = code_and_text(error);
    if code == "EISDIR" {
        return format!("{code}: {text}, read");
    }
    format!("{code}: {text}, open '{path}'")
}

/// `readFileSync(path, "utf8")`: the bytes as text, invalid UTF-8 replaced,
/// or Node's message for why not.
pub fn read_text(path: &str) -> Result<String, String> {
    match std::fs::read(path) {
        Ok(bytes) => Ok(String::from_utf8_lossy(&bytes).into_owned()),
        Err(error) => Err(read_file_error(&error, path)),
    }
}

/// `writeFileSync(path, text)`, or Node's message for why not.
pub fn write_text(path: &str, text: &str) -> Result<(), String> {
    std::fs::write(path, text).map_err(|error| syscall_error(&error, "open", path))
}

/// `mkdirSync(path, {recursive: true, mode})`. Node names the whole path in
/// its message, whichever part of it could not be made.
pub fn make_directories(path: &str, mode: u32) -> Result<(), String> {
    if path.is_empty() {
        let missing = io::Error::from(io::ErrorKind::NotFound);
        return Err(syscall_error(&missing, "mkdir", path));
    }
    std::fs::DirBuilder::new()
        .recursive(true)
        .mode(mode)
        .create(path)
        .map_err(|error| syscall_error(&error, "mkdir", path))
}

/// `readdirSync(path)`, in its order, or Node's message for why not.
pub fn entry_names(path: &str) -> Result<Vec<String>, String> {
    let message = |error: io::Error| syscall_error(&error, "scandir", path);
    let mut names = std::fs::read_dir(path)
        .map_err(message)?
        .map(|entry| {
            entry
                .map(|entry| entry.file_name().to_string_lossy().into_owned())
                .map_err(message)
        })
        .collect::<Result<Vec<String>, String>>()?;
    names.sort();
    Ok(names)
}

fn remove_directory(path: &str) -> io::Result<()> {
    match std::fs::remove_dir(path) {
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(()),
        other => other,
    }
}

/// `rmSync(path, {recursive: true, force: true})` for a directory.
///
/// Like Node, it tries the directory itself before what is in it, so one
/// that cannot be removed keeps its content.
pub fn remove_tree(path: &str) -> Result<(), String> {
    match remove_directory(path) {
        Ok(()) => return Ok(()),
        Err(error) if matches!(error_code(&error), "ENOTEMPTY" | "EEXIST" | "EPERM") => {}
        Err(error) => return Err(syscall_error(&error, "rmdir", path)),
    }
    for name in entry_names(path)? {
        let child = format!("{path}/{name}");
        match look_at(&child) {
            Some(info) if info.is_dir() => remove_tree(&child)?,
            Some(_) => std::fs::remove_file(&child)
                .map_err(|error| syscall_error(&error, "unlink", &child))?,
            None => {}
        }
    }
    remove_directory(path).map_err(|error| syscall_error(&error, "rmdir", path))
}

/// What is at `path` itself, a link not followed. Anything that cannot be
/// looked at counts as absent.
pub fn look_at(path: &str) -> Option<Metadata> {
    std::fs::symlink_metadata(path).ok()
}

/// A regular file at `path`, through any link.
pub fn is_regular_file(path: &str) -> bool {
    std::fs::metadata(path).is_ok_and(|info| info.is_file())
}

/// A directory at `path`, through any link.
pub fn is_directory(path: &str) -> bool {
    std::fs::metadata(path).is_ok_and(|info| info.is_dir())
}

/// What `accessSync` can ask about.
pub const READABLE: i32 = libc::R_OK;
pub const WRITABLE: i32 = libc::W_OK;
pub const EXECUTABLE: i32 = libc::X_OK;

/// `accessSync(path, mode)`: may this process do all of `mode` there?
pub fn can_access(path: &str, mode: i32) -> bool {
    let Ok(path) = CString::new(path) else {
        return false;
    };
    // SAFETY: `path` is a valid NUL-terminated string for the whole call.
    unsafe { libc::access(path.as_ptr(), mode) == 0 }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_missing_file_reads_as_node_says_it() {
        let message = read_text("/nonexistent/apicity-node-fs-test").unwrap_err();
        assert_eq!(
            message,
            "ENOENT: no such file or directory, open '/nonexistent/apicity-node-fs-test'"
        );
    }

    #[test]
    fn a_directory_fails_at_the_read() {
        let message = read_text("/").unwrap_err();
        assert_eq!(message, "EISDIR: illegal operation on a directory, read");
    }
}
