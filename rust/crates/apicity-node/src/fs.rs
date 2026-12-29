//! File-system error messages in Node's words, and the few platform
//! differences around permissions, links and access checks.
//!
//! The TypeScript CLI puts `err.message` of a failed `readFileSync` or
//! `writeFileSync` into its hints (`ENOENT: no such file or directory, open
//! 'x.json'`), so the same failure has to read the same way here.

use std::fs::{File, Metadata, OpenOptions};
use std::io;

use crate::path::join;

/// The errno name and libuv's description of `error`.
fn code_and_text(error: &io::Error) -> (&'static str, &'static str) {
    #[cfg(unix)]
    if let Some(code) = unix_code_and_text(error.raw_os_error()) {
        return code;
    }
    #[cfg(windows)]
    if let Some(code) = windows_code_and_text(error.raw_os_error()) {
        return code;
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
        io::ErrorKind::BrokenPipe => ("EPIPE", "broken pipe"),
        _ => ("EIO", "i/o error"),
    }
}

#[cfg(unix)]
fn unix_code_and_text(raw: Option<i32>) -> Option<(&'static str, &'static str)> {
    // An error made without an errno has only a kind, and a chain of links
    // that never ends has no stable one.
    let pair = match raw? {
        libc::ELOOP => ("ELOOP", "too many symbolic links encountered"),
        libc::EPERM => ("EPERM", "operation not permitted"),
        libc::ENOENT => ("ENOENT", "no such file or directory"),
        libc::EIO => ("EIO", "i/o error"),
        libc::EBADF => ("EBADF", "bad file descriptor"),
        libc::EACCES => ("EACCES", "permission denied"),
        libc::EBUSY => ("EBUSY", "resource busy or locked"),
        libc::EEXIST => ("EEXIST", "file already exists"),
        libc::EXDEV => ("EXDEV", "cross-device link not permitted"),
        libc::ENOTDIR => ("ENOTDIR", "not a directory"),
        libc::EISDIR => ("EISDIR", "illegal operation on a directory"),
        libc::EINVAL => ("EINVAL", "invalid argument"),
        libc::ENFILE => ("ENFILE", "file table overflow"),
        libc::EMFILE => ("EMFILE", "too many open files"),
        libc::ENOSPC => ("ENOSPC", "no space left on device"),
        libc::EROFS => ("EROFS", "read-only file system"),
        libc::EMLINK => ("EMLINK", "too many links"),
        libc::EPIPE => ("EPIPE", "broken pipe"),
        _ => return None,
    };
    Some(pair)
}

/// libuv's `uv_translate_sys_error` mapping for Win32 file-system errors.
#[cfg(windows)]
fn windows_code_and_text(raw: Option<i32>) -> Option<(&'static str, &'static str)> {
    const ERROR_FILE_NOT_FOUND: i32 = 2;
    const ERROR_PATH_NOT_FOUND: i32 = 3;
    const ERROR_TOO_MANY_OPEN_FILES: i32 = 4;
    const ERROR_ACCESS_DENIED: i32 = 5;
    const ERROR_INVALID_HANDLE: i32 = 6;
    const ERROR_INVALID_DRIVE: i32 = 15;
    const ERROR_NOT_SAME_DEVICE: i32 = 17;
    const ERROR_NO_MORE_FILES: i32 = 18;
    const ERROR_WRITE_PROTECT: i32 = 19;
    const ERROR_SHARING_VIOLATION: i32 = 32;
    const ERROR_LOCK_VIOLATION: i32 = 33;
    const ERROR_HANDLE_DISK_FULL: i32 = 39;
    const ERROR_BAD_NETPATH: i32 = 53;
    const ERROR_BAD_NET_NAME: i32 = 67;
    const ERROR_FILE_EXISTS: i32 = 80;
    const ERROR_INVALID_PARAMETER: i32 = 87;
    const ERROR_BROKEN_PIPE: i32 = 109;
    const ERROR_DISK_FULL: i32 = 112;
    const ERROR_INVALID_NAME: i32 = 123;
    const ERROR_MOD_NOT_FOUND: i32 = 126;
    const ERROR_BUSY_DRIVE: i32 = 142;
    const ERROR_DIR_NOT_EMPTY: i32 = 145;
    const ERROR_BAD_PATHNAME: i32 = 161;
    const ERROR_BUSY: i32 = 170;
    const ERROR_ALREADY_EXISTS: i32 = 183;
    const ERROR_FILENAME_EXCED_RANGE: i32 = 206;
    const ERROR_NO_DATA: i32 = 232;
    const ERROR_DIRECTORY: i32 = 267;
    const ERROR_PRIVILEGE_NOT_HELD: i32 = 1314;
    const ERROR_CANT_ACCESS_FILE: i32 = 1920;
    const ERROR_CANT_RESOLVE_FILENAME: i32 = 1921;

    let pair = match raw? {
        ERROR_FILE_NOT_FOUND | ERROR_PATH_NOT_FOUND | ERROR_INVALID_DRIVE | ERROR_NO_MORE_FILES
        | ERROR_BAD_NETPATH | ERROR_BAD_NET_NAME | ERROR_INVALID_NAME | ERROR_MOD_NOT_FOUND
        | ERROR_BAD_PATHNAME => ("ENOENT", "no such file or directory"),
        ERROR_TOO_MANY_OPEN_FILES => ("EMFILE", "too many open files"),
        ERROR_ACCESS_DENIED | ERROR_PRIVILEGE_NOT_HELD => ("EPERM", "operation not permitted"),
        ERROR_CANT_ACCESS_FILE => ("EACCES", "permission denied"),
        ERROR_INVALID_HANDLE => ("EBADF", "bad file descriptor"),
        ERROR_NOT_SAME_DEVICE => ("EXDEV", "cross-device link not permitted"),
        ERROR_WRITE_PROTECT => ("EROFS", "read-only file system"),
        ERROR_SHARING_VIOLATION | ERROR_LOCK_VIOLATION | ERROR_BUSY_DRIVE | ERROR_BUSY => {
            ("EBUSY", "resource busy or locked")
        }
        ERROR_HANDLE_DISK_FULL | ERROR_DISK_FULL => ("ENOSPC", "no space left on device"),
        ERROR_FILE_EXISTS | ERROR_ALREADY_EXISTS => ("EEXIST", "file already exists"),
        ERROR_INVALID_PARAMETER => ("EINVAL", "invalid argument"),
        ERROR_BROKEN_PIPE | ERROR_NO_DATA => ("EPIPE", "broken pipe"),
        ERROR_DIR_NOT_EMPTY => ("ENOTEMPTY", "directory not empty"),
        ERROR_FILENAME_EXCED_RANGE => ("ENAMETOOLONG", "name too long"),
        ERROR_DIRECTORY => ("ENOTDIR", "not a directory"),
        ERROR_CANT_RESOLVE_FILENAME => ("ELOOP", "too many symbolic links encountered"),
        _ => return None,
    };
    Some(pair)
}

/// The errno name alone: `ENOENT`, `EACCES`, …
pub fn error_code(error: &io::Error) -> &'static str {
    code_and_text(error).0
}

/// On Windows, Node.js resolves paths via `path.toNamespacedPath` before
/// calling libuv, so syscall errors report the resolved absolute path (without
/// a `\\?\` namespace prefix). Empty paths stay empty.
#[cfg(windows)]
fn error_path(path: &str) -> String {
    if path.is_empty() {
        return String::new();
    }
    let cwd = std::env::current_dir()
        .map(|dir| {
            let text = dir.to_string_lossy();
            if let Some(stripped) = text.strip_prefix("\\\\?\\") {
                if stripped.as_bytes().get(1) == Some(&b':') {
                    return stripped.to_string();
                }
            }
            text.into_owned()
        })
        .unwrap_or_else(|_| "\\".to_string());
    crate::path::resolve(&cwd, path)
}

#[cfg(not(windows))]
fn error_path(path: &str) -> String {
    path.to_string()
}

/// `CODE: description, syscall 'path'`.
pub fn syscall_error(error: &io::Error, syscall: &str, path: &str) -> String {
    let (code, text) = code_and_text(error);
    let path = error_path(path);
    format!("{code}: {text}, {syscall} '{path}'")
}

/// `CODE: description, rename 'from' -> 'to'`.
pub fn rename_error(error: &io::Error, from: &str, to: &str) -> String {
    let to = error_path(to);
    format!("{} -> '{to}'", syscall_error(error, "rename", from))
}

/// `CODE: description, symlink 'target' -> 'path'`.
///
/// The link target stays as given (relative targets are resolved from the
/// link's parent, not `cwd`), while `path` is normalized like other syscall
/// paths.
pub fn symlink_error(error: &io::Error, target: &str, path: &str) -> String {
    let (code, text) = code_and_text(error);
    let path = error_path(path);
    format!("{code}: {text}, symlink '{target}' -> '{path}'")
}

/// The message of a failed `readFileSync(path)`. A directory opens fine and
/// fails at the read, which Node reports without a path.
pub fn read_file_error(error: &io::Error, path: &str) -> String {
    #[cfg(windows)]
    if is_directory(path) {
        return "EISDIR: illegal operation on a directory, read".to_string();
    }
    let (code, text) = code_and_text(error);
    if code == "EISDIR" {
        return format!("{code}: {text}, read");
    }
    let path = error_path(path);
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
    std::fs::write(path, text).map_err(|error| {
        #[cfg(windows)]
        if is_directory(path) {
            let path = error_path(path);
            return format!("EISDIR: illegal operation on a directory, open '{path}'");
        }
        syscall_error(&error, "open", path)
    })
}

/// Apply `mode` to a `DirBuilder` on Unix; ignored elsewhere.
pub fn make_directories_io(path: &str, mode: u32) -> io::Result<()> {
    let mut builder = std::fs::DirBuilder::new();
    builder.recursive(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::DirBuilderExt;
        builder.mode(mode);
    }
    #[cfg(not(unix))]
    let _ = mode;
    builder.create(path)
}

/// `mkdirSync(path, {recursive: true, mode})`. Node names the whole path in
/// its message, whichever part of it could not be made.
pub fn make_directories(path: &str, mode: u32) -> Result<(), String> {
    if path.is_empty() {
        let missing = io::Error::from(io::ErrorKind::NotFound);
        return Err(syscall_error(&missing, "mkdir", path));
    }
    make_directories_io(path, mode).map_err(|error| syscall_error(&error, "mkdir", path))
}

/// `chmodSync(path, mode)` on Unix; a no-op elsewhere.
pub fn set_mode_io(path: &str, mode: u32) -> io::Result<()> {
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        std::fs::set_permissions(path, std::fs::Permissions::from_mode(mode))
    }
    #[cfg(not(unix))]
    {
        let _ = (path, mode);
        Ok(())
    }
}

/// `chmodSync(path, mode)`, failing with Node's message.
pub fn set_mode(path: &str, mode: u32) -> Result<(), String> {
    set_mode_io(path, mode).map_err(|error| syscall_error(&error, "chmod", path))
}

fn with_open_mode(options: &mut OpenOptions, mode: u32) -> &mut OpenOptions {
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.mode(mode)
    }
    #[cfg(not(unix))]
    {
        let _ = mode;
        options
    }
}

/// Open `path` for writing, creating or truncating it with `mode` on Unix.
pub fn open_create_truncate(path: &str, mode: u32) -> io::Result<File> {
    let mut options = OpenOptions::new();
    options.write(true).create(true).truncate(true);
    with_open_mode(&mut options, mode).open(path)
}

/// Open `path` for appending, creating it with `mode` on Unix.
pub fn open_append(path: &str, mode: u32) -> io::Result<File> {
    let mut options = OpenOptions::new();
    options.append(true).create(true);
    with_open_mode(&mut options, mode).open(path)
}

/// Exclusively create `path` for writing (`O_CREAT | O_EXCL`), with `mode` on Unix.
pub fn open_create_new(path: &str, mode: u32) -> io::Result<File> {
    let mut options = OpenOptions::new();
    options.write(true).create_new(true);
    with_open_mode(&mut options, mode).open(path)
}

/// Remove a symbolic link without touching its target (including a directory
/// symlink on Windows).
pub fn remove_link(path: &str) -> Result<(), String> {
    #[cfg(windows)]
    {
        use std::os::windows::fs::FileTypeExt;
        if look_at(path).is_some_and(|info| info.file_type().is_symlink_dir()) {
            return std::fs::remove_dir(path)
                .map_err(|error| syscall_error(&error, "unlink", path));
        }
    }
    std::fs::remove_file(path).map_err(|error| syscall_error(&error, "unlink", path))
}

/// `readdirSync(path)`, in its order, or Node's message for why not.
pub fn entry_names(path: &str) -> Result<Vec<String>, String> {
    let message = |error: io::Error| {
        #[cfg(windows)]
        if is_regular_file(path) {
            let path = error_path(path);
            return format!("ENOTDIR: not a directory, scandir '{path}'");
        }
        syscall_error(&error, "scandir", path)
    };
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
        let child = join(&[path, &name]);
        match look_at(&child) {
            Some(info) if info.is_symlink() => remove_link(&child)?,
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
#[cfg(unix)]
pub const READABLE: i32 = libc::R_OK;
#[cfg(unix)]
pub const WRITABLE: i32 = libc::W_OK;
#[cfg(unix)]
pub const EXECUTABLE: i32 = libc::X_OK;

#[cfg(not(unix))]
pub const READABLE: i32 = 4;
#[cfg(not(unix))]
pub const WRITABLE: i32 = 2;
#[cfg(not(unix))]
pub const EXECUTABLE: i32 = 1;

/// `accessSync(path, mode)`: may this process do all of `mode` there?
#[cfg(unix)]
pub fn can_access(path: &str, mode: i32) -> bool {
    let Ok(path) = std::ffi::CString::new(path) else {
        return false;
    };
    // SAFETY: `path` is a valid NUL-terminated string for the whole call.
    unsafe { libc::access(path.as_ptr(), mode) == 0 }
}

/// `accessSync(path, mode)` on Windows: mirrors libuv's `uv_fs_access`, plus
/// verifying readability via opening the handle or directory.
#[cfg(not(unix))]
pub fn can_access(path: &str, mode: i32) -> bool {
    let Ok(meta) = std::fs::metadata(path) else {
        return false;
    };
    if mode & WRITABLE != 0 && !meta.is_dir() && meta.permissions().readonly() {
        return false;
    }
    if mode & READABLE != 0 {
        let readable = if meta.is_dir() {
            std::fs::read_dir(path).is_ok()
        } else {
            File::open(path).is_ok()
        };
        if !readable {
            return false;
        }
    }
    let _ = EXECUTABLE;
    true
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_missing_file_reads_as_node_says_it() {
        let missing = if cfg!(windows) {
            "C:\\nonexistent\\apicity-node-fs-test"
        } else {
            "/nonexistent/apicity-node-fs-test"
        };
        let message = read_text(missing).unwrap_err();
        assert_eq!(
            message,
            format!("ENOENT: no such file or directory, open '{missing}'")
        );
    }

    #[test]
    fn a_directory_fails_at_the_read() {
        let dir = std::env::temp_dir();
        for path in [dir.to_string_lossy().into_owned(), ".".to_string()] {
            let message = read_text(&path).unwrap_err();
            assert_eq!(message, "EISDIR: illegal operation on a directory, read");
        }
    }
}
