//! Node's `path` module (`path.posix` on Unix, `path.win32` on Windows), on
//! texts: what a program prints of a path has to be the text Node would have
//! made of it.

/// Separator between directories in `PATH` (`:` on Unix, `;` on Windows).
#[cfg(not(windows))]
pub const PATH_DELIMITER: char = ':';
#[cfg(windows)]
pub const PATH_DELIMITER: char = ';';

#[cfg(not(windows))]
pub use posix::{basename, dirname, extname, is_inside, join, normalize, resolve};
#[cfg(windows)]
pub use win32::{basename, dirname, extname, is_inside, join, normalize, resolve};

/// Node's `path.posix`.
pub mod posix {
    /// `path.posix.normalize(path)`.
    pub fn normalize(path: &str) -> String {
        if path.is_empty() {
            return ".".to_string();
        }
        let absolute = path.starts_with('/');
        let trailing = path.ends_with('/');
        let mut parts: Vec<&str> = Vec::new();
        for part in path.split('/') {
            match part {
                "" | "." => {}
                ".." => match parts.last() {
                    Some(&last) if last != ".." => {
                        parts.pop();
                    }
                    _ if absolute => {}
                    _ => parts.push(".."),
                },
                other => parts.push(other),
            }
        }
        let mut out = parts.join("/");
        if out.is_empty() {
            if absolute {
                return "/".to_string();
            }
            return if trailing {
                "./".to_string()
            } else {
                ".".to_string()
            };
        }
        if trailing {
            out.push('/');
        }
        if absolute {
            format!("/{out}")
        } else {
            out
        }
    }

    /// `path.posix.join(...parts)`: empty parts are skipped, the rest joined
    /// with `/` and normalized.
    pub fn join(parts: &[&str]) -> String {
        let joined = parts
            .iter()
            .filter(|part| !part.is_empty())
            .copied()
            .collect::<Vec<_>>()
            .join("/");
        if joined.is_empty() {
            return ".".to_string();
        }
        normalize(&joined)
    }

    /// `path.posix.resolve(cwd, path)` for one path against a working directory.
    pub fn resolve(cwd: &str, path: &str) -> String {
        let combined = if path.starts_with('/') {
            path.to_string()
        } else if path.is_empty() {
            cwd.to_string()
        } else {
            format!("{cwd}/{path}")
        };
        let normalized = normalize(&combined);
        if normalized.len() > 1 && normalized.ends_with('/') {
            return normalized[..normalized.len() - 1].to_string();
        }
        normalized
    }

    /// `path.posix.dirname(path)`.
    pub fn dirname(path: &str) -> String {
        if path.is_empty() {
            return ".".to_string();
        }
        let absolute = path.starts_with('/');
        let trimmed = path.trim_end_matches('/');
        if trimmed.is_empty() {
            return "/".to_string();
        }
        match trimmed.rfind('/') {
            None => ".".to_string(),
            Some(0) => "/".to_string(),
            Some(index) => {
                let head = trimmed[..index].trim_end_matches('/');
                if head.is_empty() && absolute {
                    "/".to_string()
                } else {
                    head.to_string()
                }
            }
        }
    }

    /// `path.posix.basename(path)`.
    pub fn basename(path: &str) -> String {
        let trimmed = path.trim_end_matches('/');
        match trimmed.rfind('/') {
            None => trimmed.to_string(),
            Some(index) => trimmed[index + 1..].to_string(),
        }
    }

    /// `path.posix.extname(path)`: the last `.suffix` of the base name, or empty.
    pub fn extname(path: &str) -> String {
        let base = basename(path);
        match base.rfind('.') {
            None | Some(0) => String::new(),
            Some(_) if base == ".." => String::new(),
            Some(index) => base[index..].to_string(),
        }
    }

    /// True when `path` is `root` or lies below it. Both are resolved paths.
    pub fn is_inside(path: &str, root: &str) -> bool {
        if path == root || root == "/" {
            return true;
        }
        let root = root.trim_end_matches('/');
        path.strip_prefix(root)
            .is_some_and(|rest| rest.starts_with('/'))
    }
}

/// Node's `path.win32`.
pub mod win32 {
    fn is_sep_byte(byte: u8) -> bool {
        byte == b'/' || byte == b'\\'
    }

    fn is_sep(ch: char) -> bool {
        ch == '/' || ch == '\\'
    }

    fn has_drive(bytes: &[u8]) -> bool {
        bytes.len() >= 2 && bytes[0].is_ascii_alphabetic() && bytes[1] == b':'
    }

    /// Split a Windows path into `(device, is_absolute, rest)` matching
    /// `path.win32`:
    /// - `\\server\share\rest` -> `("\\server\\share", true, "rest")`
    /// - `C:\rest` -> `("C:", true, "rest")`
    /// - `C:rest` -> `("C:", false, "rest")`
    /// - `\rest` -> `("", true, "rest")`
    /// - `rest` -> `("", false, "rest")`
    fn split_root(path: &str) -> (String, bool, &str) {
        let bytes = path.as_bytes();
        if bytes.is_empty() {
            return (String::new(), false, "");
        }
        if is_sep_byte(bytes[0]) {
            if bytes.len() > 2 && is_sep_byte(bytes[1]) && !is_sep_byte(bytes[2]) {
                let first_end = bytes[2..]
                    .iter()
                    .position(|&b| is_sep_byte(b))
                    .map(|offset| 2 + offset);
                if let Some(first_end) = first_end {
                    let after_first = first_end + 1;
                    if after_first < bytes.len() && !is_sep_byte(bytes[after_first]) {
                        let second_end = bytes[after_first..]
                            .iter()
                            .position(|&b| is_sep_byte(b))
                            .map(|offset| after_first + offset)
                            .unwrap_or(bytes.len());
                        let device = format!(
                            "\\\\{}\\{}",
                            &path[2..first_end],
                            &path[after_first..second_end]
                        );
                        let rest = if second_end < bytes.len() {
                            &path[second_end + 1..]
                        } else {
                            ""
                        };
                        return (device, true, rest);
                    }
                }
            }
            return (String::new(), true, &path[1..]);
        }
        if has_drive(bytes) {
            let device = path[..2].to_string();
            if bytes.len() > 2 && is_sep_byte(bytes[2]) {
                return (device, true, &path[3..]);
            }
            return (device, false, &path[2..]);
        }
        (String::new(), false, path)
    }

    fn is_unc(device: &str) -> bool {
        device.starts_with("\\\\")
    }

    /// `path.win32.normalize(path)`.
    pub fn normalize(path: &str) -> String {
        if path.is_empty() {
            return ".".to_string();
        }
        let trailing = path.as_bytes().last().copied().is_some_and(is_sep_byte);
        let (device, absolute, rest) = split_root(path);
        let mut parts: Vec<&str> = Vec::new();
        for part in rest.split(is_sep) {
            match part {
                "" | "." => {}
                ".." => match parts.last() {
                    Some(&last) if last != ".." => {
                        parts.pop();
                    }
                    _ if absolute => {}
                    _ => parts.push(".."),
                },
                other => parts.push(other),
            }
        }
        let mut tail = parts.join("\\");
        if tail.is_empty() {
            if absolute {
                return format!("{device}\\");
            }
            let dot = if trailing { ".\\" } else { "." };
            return format!("{device}{dot}");
        }
        if trailing {
            tail.push('\\');
        }
        if absolute {
            format!("{device}\\{tail}")
        } else {
            format!("{device}{tail}")
        }
    }

    /// `path.win32.join(...parts)`.
    pub fn join(parts: &[&str]) -> String {
        let non_empty: Vec<&str> = parts
            .iter()
            .copied()
            .filter(|part| !part.is_empty())
            .collect();
        let Some(&first) = non_empty.first() else {
            return ".".to_string();
        };
        let mut joined = non_empty.join("\\");
        // Match Node's guard against turning a rooted non-UNC join into a UNC
        // path (`join("\\", "\\a") => "\\a"`), while preserving real UNC paths.
        let first_bytes = first.as_bytes();
        let mut needs_replace = true;
        let mut slash_count = 0usize;
        if is_sep_byte(first_bytes[0]) {
            slash_count += 1;
            if first_bytes.len() > 1 && is_sep_byte(first_bytes[1]) {
                slash_count += 1;
                if first_bytes.len() > 2 {
                    if is_sep_byte(first_bytes[2]) {
                        slash_count += 1;
                    } else {
                        needs_replace = false;
                    }
                }
            }
        }
        if needs_replace {
            let joined_bytes = joined.as_bytes();
            while slash_count < joined_bytes.len() && is_sep_byte(joined_bytes[slash_count]) {
                slash_count += 1;
            }
            if slash_count >= 2 {
                joined = format!("\\{}", &joined[slash_count..]);
            }
        }
        normalize(&joined)
    }

    fn strip_trailing_non_root(normalized: String) -> String {
        let (device, absolute, rest) = split_root(&normalized);
        if absolute && rest.is_empty() {
            return normalized;
        }
        let _ = is_unc(&device);
        if normalized.ends_with('\\') && normalized.len() > 1 {
            return normalized[..normalized.len() - 1].to_string();
        }
        normalized
    }

    /// `path.win32.resolve(cwd, path)` for one path against a working directory.
    pub fn resolve(cwd: &str, path: &str) -> String {
        let combined = if path.is_empty() {
            cwd.to_string()
        } else {
            let (p_dev, p_abs, p_rest) = split_root(path);
            let (c_dev, _, _) = split_root(cwd);
            if !p_dev.is_empty() && p_abs {
                path.to_string()
            } else if p_dev.is_empty() && p_abs {
                if c_dev.is_empty() {
                    format!("\\{p_rest}")
                } else {
                    format!("{c_dev}\\{p_rest}")
                }
            } else if !p_dev.is_empty() {
                if p_dev.eq_ignore_ascii_case(&c_dev) {
                    format!("{cwd}\\{p_rest}")
                } else {
                    format!("{p_dev}\\{p_rest}")
                }
            } else {
                format!("{cwd}\\{path}")
            }
        };
        strip_trailing_non_root(normalize(&combined))
    }

    /// `path.win32.dirname(path)`.
    pub fn dirname(path: &str) -> String {
        if path.is_empty() {
            return ".".to_string();
        }
        let bytes = path.as_bytes();
        // UNC / device prefix `\\host\share` without trailing separator has
        // `dirname("\\host\share") == "\\host\share"`.
        let (device, absolute, rest) = split_root(path);
        if rest.is_empty() {
            if !device.is_empty() {
                let ended_with_sep = bytes.last().copied().is_some_and(is_sep_byte);
                return if absolute && ended_with_sep {
                    format!("{device}\\")
                } else {
                    device
                };
            }
            return if absolute {
                "\\".to_string()
            } else {
                ".".to_string()
            };
        }
        let trimmed = rest.trim_end_matches(is_sep);
        if trimmed.is_empty() {
            return if absolute {
                format!("{device}\\")
            } else if !device.is_empty() {
                device
            } else {
                ".".to_string()
            };
        }
        match trimmed.rfind(is_sep) {
            None => {
                if absolute {
                    format!("{device}\\")
                } else if !device.is_empty() {
                    device
                } else {
                    ".".to_string()
                }
            }
            Some(index) => {
                let head = trimmed[..index].trim_end_matches(is_sep);
                if head.is_empty() {
                    if absolute {
                        format!("{device}\\")
                    } else if !device.is_empty() {
                        device
                    } else {
                        ".".to_string()
                    }
                } else if absolute {
                    format!("{device}\\{head}")
                } else {
                    format!("{device}{head}")
                }
            }
        }
    }

    /// `path.win32.basename(path)`.
    pub fn basename(path: &str) -> String {
        let without_drive = if has_drive(path.as_bytes()) {
            &path[2..]
        } else {
            path
        };
        let trimmed = without_drive.trim_end_matches(is_sep);
        match trimmed.rfind(is_sep) {
            None => trimmed.to_string(),
            Some(index) => trimmed[index + 1..].to_string(),
        }
    }

    /// `path.win32.extname(path)`: the last `.suffix` of the base name, or empty.
    pub fn extname(path: &str) -> String {
        let base = basename(path);
        match base.rfind('.') {
            None | Some(0) => String::new(),
            Some(_) if base == ".." => String::new(),
            Some(index) => base[index..].to_string(),
        }
    }

    /// True when `path` is `root` or lies below it on Windows (case-insensitive).
    pub fn is_inside(path: &str, root: &str) -> bool {
        let path = strip_trailing_non_root(normalize(path)).to_lowercase();
        let root = strip_trailing_non_root(normalize(root)).to_lowercase();
        if path == root {
            return true;
        }
        if root.ends_with('\\') {
            return path.starts_with(&root);
        }
        path.strip_prefix(&root)
            .is_some_and(|rest| rest.starts_with('\\'))
    }
}

#[cfg(test)]
mod tests {
    use super::{posix, win32};

    #[test]
    fn posix_join_and_normalize_match_node() {
        assert_eq!(
            posix::join(&["/home/u", ".config", "apicity", ".env"]),
            "/home/u/.config/apicity/.env"
        );
        assert_eq!(posix::join(&["", ".config", "apicity"]), ".config/apicity");
        assert_eq!(posix::join(&["a", "../b"]), "b");
        assert_eq!(posix::normalize("/a/./b//c/.."), "/a/b");
        assert_eq!(posix::normalize("../a"), "../a");
        assert_eq!(posix::normalize("/.."), "/");
        assert_eq!(posix::normalize("a/"), "a/");
    }

    #[test]
    fn posix_resolve_dirname_basename_extname_match_node() {
        assert_eq!(posix::resolve("/w", "a/../b"), "/w/b");
        assert_eq!(posix::resolve("/w", "/x/"), "/x");
        assert_eq!(posix::dirname("/a/b/c"), "/a/b");
        assert_eq!(posix::dirname("/a"), "/");
        assert_eq!(posix::dirname("a"), ".");
        assert_eq!(posix::basename("/a/b.txt"), "b.txt");
        assert_eq!(posix::extname("/a/b.tar.gz"), ".gz");
        assert_eq!(posix::extname(".bashrc"), "");
        assert_eq!(posix::extname("a"), "");
        assert!(posix::is_inside("/a/b", "/a/b"));
        assert!(posix::is_inside("/a/b/c", "/a/b"));
        assert!(!posix::is_inside("/a/bc", "/a/b"));
        assert!(!posix::is_inside("/a", "/a/b"));
    }

    #[test]
    fn win32_normalize_matches_node() {
        for (input, expected) in [
            ("", "."),
            (".", "."),
            ("./", ".\\"),
            ("a/b", "a\\b"),
            ("a\\b\\", "a\\b\\"),
            ("C:\\a\\b\\..", "C:\\a"),
            ("C:\\a\\..", "C:\\"),
            ("C:\\..", "C:\\"),
            ("C:", "C:."),
            ("C:a\\..", "C:."),
            ("C:a\\b", "C:a\\b"),
            ("C:/a/./b//c/..", "C:\\a\\b"),
            ("/a/b", "\\a\\b"),
            ("\\\\server\\share\\a\\..", "\\\\server\\share\\"),
            ("\\\\server\\share", "\\\\server\\share\\"),
            ("\\\\server\\share\\", "\\\\server\\share\\"),
            ("\\\\?\\C:\\a\\..\\b", "\\\\?\\C:\\b"),
            ("../a", "..\\a"),
            ("a/", "a\\"),
        ] {
            assert_eq!(win32::normalize(input), expected, "{input}");
        }
    }

    #[test]
    fn win32_join_resolve_dirname_basename_extname_match_node() {
        assert_eq!(
            win32::join(&["C:\\Users\\u", ".config", "apicity", ".env"]),
            "C:\\Users\\u\\.config\\apicity\\.env"
        );
        assert_eq!(
            win32::join(&["C:\\Users\\u", ".config/apicity/har"]),
            "C:\\Users\\u\\.config\\apicity\\har"
        );
        assert_eq!(
            win32::join(&["..", "..", ".agents", "skills", "apicity"]),
            "..\\..\\.agents\\skills\\apicity"
        );
        assert_eq!(win32::join(&["\\", "\\a"]), "\\a");
        assert_eq!(win32::join(&["C:", "a"]), "C:\\a");
        assert_eq!(win32::join(&["\\\\s\\sh", "a", "b"]), "\\\\s\\sh\\a\\b");

        assert_eq!(win32::resolve("C:\\w", "a/../b"), "C:\\w\\b");
        assert_eq!(win32::resolve("C:\\w", "C:\\x\\"), "C:\\x");
        assert_eq!(win32::resolve("C:\\w", "D:\\x\\y"), "D:\\x\\y");
        assert_eq!(win32::resolve("C:\\w", "/x/"), "C:\\x");
        assert_eq!(win32::resolve("C:\\w", "C:a\\b"), "C:\\w\\a\\b");
        assert_eq!(win32::resolve("C:\\w", ""), "C:\\w");
        assert_eq!(win32::resolve("C:\\w", "\\\\s\\sh\\a\\"), "\\\\s\\sh\\a");
        assert_eq!(win32::resolve("\\\\s\\sh\\w", "/a/b"), "\\\\s\\sh\\a\\b");
        assert_eq!(win32::resolve("\\\\s\\sh\\w", "a/b"), "\\\\s\\sh\\w\\a\\b");

        for (input, expected) in [
            ("", "."),
            (".", "."),
            ("a", "."),
            ("a\\b", "a"),
            ("C:\\a\\b", "C:\\a"),
            ("C:\\a", "C:\\"),
            ("C:\\", "C:\\"),
            ("C:", "C:"),
            ("C:a", "C:"),
            ("C:a\\b", "C:a"),
            ("\\a", "\\"),
            ("\\", "\\"),
            ("\\\\s\\sh\\a\\b", "\\\\s\\sh\\a"),
            ("\\\\s\\sh\\a", "\\\\s\\sh\\"),
            ("\\\\s\\sh\\", "\\\\s\\sh\\"),
            ("\\\\s\\sh", "\\\\s\\sh"),
        ] {
            assert_eq!(win32::dirname(input), expected, "dirname({input})");
        }

        for (input, expected) in [
            ("", ""),
            ("a", "a"),
            ("C:\\a\\b.txt", "b.txt"),
            ("C:\\a\\", "a"),
            ("C:\\", ""),
            ("C:a.txt", "a.txt"),
            ("C:", ""),
            ("\\\\s\\sh\\a.txt", "a.txt"),
            ("\\\\s\\sh\\", "sh"),
            ("a/b.txt", "b.txt"),
        ] {
            assert_eq!(win32::basename(input), expected, "basename({input})");
        }

        for (input, expected) in [
            ("C:\\a\\b.tar.gz", ".gz"),
            ("C:\\.bashrc", ""),
            ("C:\\a", ""),
            ("C:a.txt", ".txt"),
            ("C:.env", ""),
            ("a\\b..", "."),
        ] {
            assert_eq!(win32::extname(input), expected, "extname({input})");
        }

        assert!(win32::is_inside("C:\\a\\b", "C:\\a\\b"));
        assert!(win32::is_inside("C:\\a\\b\\c", "c:\\a\\b"));
        assert!(!win32::is_inside("C:\\a\\bc", "C:\\a\\b"));
        assert!(!win32::is_inside("C:\\a", "C:\\a\\b"));
        assert!(win32::is_inside("\\\\?\\C:\\a\\b\\c", "\\\\?\\c:\\a\\b"));
        assert!(win32::is_inside("\\\\?\\C:\\foo", "\\\\?\\C:\\"));
        assert!(!win32::is_inside("D:\\a", "C:\\"));
    }
}
