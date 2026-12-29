//! Node's `path.posix`, on texts: what a program prints of a path has to be
//! the text Node would have made of it.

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
        Some(index) if base == ".." => {
            let _ = index;
            String::new()
        }
        Some(index) => base[index..].to_string(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn join_and_normalize_match_node() {
        assert_eq!(
            join(&["/home/u", ".config", "apicity", ".env"]),
            "/home/u/.config/apicity/.env"
        );
        assert_eq!(join(&["", ".config", "apicity"]), ".config/apicity");
        assert_eq!(join(&["a", "../b"]), "b");
        assert_eq!(normalize("/a/./b//c/.."), "/a/b");
        assert_eq!(normalize("../a"), "../a");
        assert_eq!(normalize("/.."), "/");
        assert_eq!(normalize("a/"), "a/");
    }

    #[test]
    fn resolve_dirname_basename_extname_match_node() {
        assert_eq!(resolve("/w", "a/../b"), "/w/b");
        assert_eq!(resolve("/w", "/x/"), "/x");
        assert_eq!(dirname("/a/b/c"), "/a/b");
        assert_eq!(dirname("/a"), "/");
        assert_eq!(dirname("a"), ".");
        assert_eq!(basename("/a/b.txt"), "b.txt");
        assert_eq!(extname("/a/b.tar.gz"), ".gz");
        assert_eq!(extname(".bashrc"), "");
        assert_eq!(extname("a"), "");
    }
}
