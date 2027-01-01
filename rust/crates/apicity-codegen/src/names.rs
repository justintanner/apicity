//! Identifiers: turning the camelCase segments of a JavaScript access path
//! into names each target language accepts.

use std::collections::HashSet;

/// Split `gemini36FlashOpenai` into `gemini36`, `Flash`, `Openai`: words
/// start at an upper-case letter that follows a lower-case letter or digit,
/// and at the last capital of a run before a lower-case letter (`HTTPServer`
/// is `HTTP`, `Server`). Anything that is not a letter or digit separates.
pub fn words(name: &str) -> Vec<String> {
    let chars: Vec<char> = name.chars().collect();
    let mut out: Vec<String> = Vec::new();
    let mut current = String::new();
    for (index, &ch) in chars.iter().enumerate() {
        if !ch.is_ascii_alphanumeric() {
            flush(&mut current, &mut out);
            continue;
        }
        let previous = index.checked_sub(1).map(|at| chars[at]);
        let next = chars.get(index + 1).copied();
        let after_lower = previous.is_some_and(|p| p.is_ascii_lowercase() || p.is_ascii_digit());
        let run_end = previous.is_some_and(|p| p.is_ascii_uppercase())
            && next.is_some_and(|n| n.is_ascii_lowercase());
        if ch.is_ascii_uppercase() && (after_lower || run_end) {
            flush(&mut current, &mut out);
        }
        current.push(ch);
    }
    flush(&mut current, &mut out);
    out
}

fn flush(current: &mut String, out: &mut Vec<String>) {
    if !current.is_empty() {
        out.push(std::mem::take(current));
    }
}

/// `chatCompletions` as `chat_completions`.
pub fn snake_case(name: &str) -> String {
    words(name)
        .iter()
        .map(|word| word.to_ascii_lowercase())
        .collect::<Vec<String>>()
        .join("_")
}

fn capitalised(word: &str) -> String {
    let mut chars = word.chars();
    match chars.next() {
        Some(first) => {
            first.to_ascii_uppercase().to_string() + &chars.as_str().to_ascii_lowercase()
        }
        None => String::new(),
    }
}

/// `tiktok-creative-center` as `TiktokCreativeCenter`.
pub fn pascal_case(name: &str) -> String {
    words(name).iter().map(|word| capitalised(word)).collect()
}

const RUST_KEYWORDS: &[&str] = &[
    "as", "async", "await", "break", "const", "continue", "crate", "dyn", "else", "enum", "extern",
    "false", "fn", "for", "if", "impl", "in", "let", "loop", "match", "mod", "move", "mut", "pub",
    "ref", "return", "self", "Self", "static", "struct", "super", "trait", "true", "type",
    "unsafe", "use", "where", "while", "abstract", "become", "box", "do", "final", "macro",
    "override", "priv", "try", "typeof", "unsized", "virtual", "yield", "gen",
];

/// Names a raw identifier cannot spell.
const RUST_UNRAWABLE: &[&str] = &["self", "Self", "super", "crate"];

/// A Rust method or module name for a JavaScript property.
pub fn rust_ident(name: &str) -> String {
    let snake = snake_case(name);
    let snake = if snake.is_empty() {
        "_".to_string()
    } else {
        snake
    };
    if snake.starts_with(|ch: char| ch.is_ascii_digit()) {
        return format!("_{snake}");
    }
    if RUST_UNRAWABLE.contains(&snake.as_str()) {
        return format!("{snake}_");
    }
    if RUST_KEYWORDS.contains(&snake.as_str()) {
        return format!("r#{snake}");
    }
    snake
}

/// Hands out names, giving a later duplicate a numeric suffix.
#[derive(Debug, Default)]
pub struct Names {
    taken: HashSet<String>,
}

impl Names {
    pub fn with_reserved(reserved: &[&str]) -> Self {
        Self {
            taken: reserved.iter().map(|name| name.to_string()).collect(),
        }
    }

    pub fn unique(&mut self, wanted: &str) -> String {
        if self.taken.insert(wanted.to_string()) {
            return wanted.to_string();
        }
        let mut suffix = 2;
        loop {
            let candidate = format!("{wanted}_{suffix}");
            if self.taken.insert(candidate.clone()) {
                return candidate;
            }
            suffix += 1;
        }
    }
}

/// True when `name` can be written as a JavaScript property without quotes.
pub fn is_js_identifier(name: &str) -> bool {
    let mut chars = name.chars();
    let Some(first) = chars.next() else {
        return false;
    };
    (first.is_ascii_alphabetic() || first == '_' || first == '$')
        && chars.all(|ch| ch.is_ascii_alphanumeric() || ch == '_' || ch == '$')
}

/// A JavaScript or TypeScript property key.
pub fn js_key(name: &str) -> String {
    if is_js_identifier(name) {
        return name.to_string();
    }
    serde_json::Value::String(name.to_string()).to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn words_split_on_case_and_separators() {
        assert_eq!(
            words("gemini36FlashOpenai"),
            ["gemini36", "Flash", "Openai"]
        );
        assert_eq!(words("HTTPServerError"), ["HTTP", "Server", "Error"]);
        assert_eq!(
            words("tiktok-creative-center"),
            ["tiktok", "creative", "center"]
        );
        assert_eq!(words("v1"), ["v1"]);
    }

    #[test]
    fn names_fit_each_language() {
        assert_eq!(snake_case("chatCompletions"), "chat_completions");
        assert_eq!(pascal_case("free-media-upload"), "FreeMediaUpload");
        assert_eq!(rust_ident("type"), "r#type");
        assert_eq!(rust_ident("self"), "self_");
        assert_eq!(rust_ident("3dModels"), "_3d_models");
        assert_eq!(js_key("v1"), "v1");
        assert_eq!(js_key("a-b"), "\"a-b\"");
    }

    #[test]
    fn duplicates_get_a_suffix() {
        let mut names = Names::default();
        assert_eq!(names.unique("get"), "get");
        assert_eq!(names.unique("get"), "get_2");
        assert_eq!(names.unique("get"), "get_3");
    }
}
