//! Which endpoint of a catalog a recorded request called.
//!
//! Three passes, and the first match wins:
//!
//! 1. strict: the whole URL, a `{name}` placeholder standing for one path
//!    segment or a part of one;
//! 2. lenient: one provider's rows, the path alone, for a provider that
//!    serves the same path from several hosts; the row with the most literal
//!    segments wins;
//! 3. spanning: the whole URL again, but fal's `{endpoint_id}` covers
//!    several segments (`fal-ai/flux/dev`).

use serde_json::Value;

/// Placeholders whose values span path segments, by provider.
fn spanning_placeholders(provider: &str) -> &'static [&'static str] {
    match provider {
        "fal" => &["endpoint_id"],
        _ => &[],
    }
}

/// One part of a URL pattern.
#[derive(Debug, Clone, PartialEq, Eq)]
enum Piece {
    Text(String),
    /// One or more characters of one path segment.
    Segment,
    /// One or more whole segments.
    Segments,
}

/// A text with `{name}` placeholders, cut into its parts.
fn pieces_of(text: &str, spanning: &[&str]) -> Vec<Piece> {
    let mut pieces: Vec<Piece> = Vec::new();
    let mut literal = String::new();
    let mut rest = text;
    while let Some(open) = rest.find('{') {
        let (before, from_open) = rest.split_at(open);
        literal.push_str(before);
        let Some(close) = from_open.find('}').filter(|close| *close > 1) else {
            literal.push('{');
            rest = &from_open[1..];
            continue;
        };
        if !literal.is_empty() {
            pieces.push(Piece::Text(std::mem::take(&mut literal)));
        }
        let is_spanning = spanning.contains(&&from_open[1..close]);
        pieces.push(if is_spanning {
            Piece::Segments
        } else {
            Piece::Segment
        });
        rest = &from_open[close + 1..];
    }
    literal.push_str(rest);
    if !literal.is_empty() {
        pieces.push(Piece::Text(literal));
    }
    pieces
}

/// Where a piece that starts here may end, in bytes.
fn ends_of(piece: &Piece, text: &str) -> Vec<usize> {
    let ends = || text.char_indices().map(|(at, ch)| (at + ch.len_utf8(), ch));
    match piece {
        Piece::Text(literal) => match text.starts_with(literal.as_str()) {
            true => vec![literal.len()],
            false => Vec::new(),
        },
        Piece::Segment => ends()
            .take_while(|(_, ch)| *ch != '/')
            .map(|(end, _)| end)
            .collect(),
        Piece::Segments => ends()
            .take_while(|(end, _)| !text.starts_with('/') && !text[..*end].ends_with("//"))
            .filter(|(_, ch)| *ch != '/')
            .map(|(end, _)| end)
            .collect(),
    }
}

/// True when the pieces cover the whole text.
fn covers(pieces: &[Piece], text: &str) -> bool {
    match pieces.split_first() {
        None => text.is_empty(),
        Some((piece, rest)) => ends_of(piece, text)
            .iter()
            .any(|end| covers(rest, &text[*end..])),
    }
}

fn without_query_marker(url: &str) -> String {
    url.replace("{query}", "")
}

/// The URL a strict match compares: no query marker, nothing after `?`.
fn comparable_url(url: &str) -> String {
    let url = without_query_marker(url);
    url.split('?').next().unwrap_or_default().to_string()
}

fn after_scheme(url: &str) -> Option<&str> {
    ["https://", "http://"].iter().find_map(|scheme| {
        let head = url.get(..scheme.len())?;
        head.eq_ignore_ascii_case(scheme)
            .then(|| &url[scheme.len()..])
    })
}

/// What follows the host; a text that is no web address stays as it is.
fn without_host(url: &str) -> &str {
    let Some(rest) = after_scheme(url).filter(|rest| !rest.is_empty() && !rest.starts_with('/'))
    else {
        return url;
    };
    let path = rest.find('/').map_or("/", |at| &rest[at..]);
    let has_line_end = path.contains(['\n', '\r', '\u{2028}', '\u{2029}']);
    if has_line_end {
        return url;
    }
    path
}

fn path_segments(url: &str) -> Vec<String> {
    let path = without_query_marker(without_host(url));
    let path = path.split(['?', '#']).next().unwrap_or_default();
    path.split('/')
        .filter(|segment| !segment.is_empty())
        .map(str::to_string)
        .collect()
}

/// `v1`, `V2.5`: the version a path may or may not start with.
fn is_version(segment: &str) -> bool {
    let is_number = |text: &str| !text.is_empty() && text.bytes().all(|byte| byte.is_ascii_digit());
    let Some(number) = segment.strip_prefix(['v', 'V']) else {
        return false;
    };
    match number.split_once('.') {
        Some((major, minor)) => is_number(major) && is_number(minor),
        None => is_number(number),
    }
}

/// The path's segments without a leading version.
fn comparable_segments(url: &str) -> Vec<String> {
    let mut segments = path_segments(url);
    if segments.first().is_some_and(|segment| is_version(segment)) {
        segments.remove(0);
    }
    segments
}

fn is_placeholder(segment: &str) -> bool {
    segment.starts_with('{') && segment.ends_with('}')
}

fn matches_segment(pattern: &str, segment: &str) -> bool {
    pattern == segment || covers(&pieces_of(pattern, &[]), segment)
}

/// True when the pattern, its placeholders optional, covers a run of
/// neighbouring segments anywhere in the path.
fn matches_run(pattern: &[String], path: &[String]) -> bool {
    let literals = pattern
        .iter()
        .filter(|segment| !is_placeholder(segment))
        .count();
    if literals > path.len() {
        return false;
    }
    (0..=path.len()).any(|start| {
        let mut reached = vec![start];
        for part in pattern {
            let mut next: Vec<usize> = Vec::new();
            for at in reached {
                let can_skip = is_placeholder(part);
                let segment = path.get(at);
                let can_take = segment.is_some_and(|text| can_skip || matches_segment(part, text));
                next.extend(can_skip.then_some(at));
                next.extend(can_take.then_some(at + 1));
            }
            next.sort_unstable();
            next.dedup();
            reached = next;
        }
        !reached.is_empty()
    })
}

/// One catalog row, ready to be compared with recorded requests.
#[derive(Debug, Clone)]
pub struct EndpointPattern {
    provider: String,
    method: String,
    url: Vec<Piece>,
    /// The URL with its spanning placeholder, for a row that has one.
    spanning_url: Option<Vec<Piece>>,
    segments: Vec<String>,
    /// How many literal segments its path has, the version included.
    literal_count: usize,
}

impl EndpointPattern {
    pub fn new(provider: &str, method: &str, full_url: &str) -> Self {
        let url = comparable_url(full_url);
        let spanning: Vec<&str> = spanning_placeholders(provider)
            .iter()
            .copied()
            .filter(|name| full_url.contains(&format!("{{{name}}}")))
            .collect();
        Self {
            provider: provider.to_string(),
            method: method.to_uppercase(),
            url: pieces_of(&url, &[]),
            spanning_url: (!spanning.is_empty()).then(|| pieces_of(&url, &spanning)),
            segments: comparable_segments(full_url),
            literal_count: path_segments(full_url)
                .iter()
                .filter(|segment| !is_placeholder(segment))
                .count(),
        }
    }

    pub fn has_method(&self, method: &str) -> bool {
        self.method == method.to_uppercase()
    }

    fn is_strict(&self, target: &Target) -> bool {
        self.method == target.method && covers(&self.url, &target.url)
    }

    fn is_lenient(&self, target: &Target) -> bool {
        let is_open = self.segments.iter().all(|segment| is_placeholder(segment));
        let matches = || match is_open {
            true => target.segments.is_empty(),
            false => matches_run(&self.segments, &target.segments),
        };
        self.method == target.method && matches()
    }

    fn is_spanning(&self, target: &Target) -> bool {
        let spanning = self.spanning_url.as_ref();
        self.method == target.method && spanning.is_some_and(|pieces| covers(pieces, &target.url))
    }
}

/// How closely a request has to match a row.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Closeness {
    Strict,
    Lenient,
    Spanning,
}

/// A recorded request as the passes compare it.
#[derive(Debug)]
struct Target {
    method: String,
    url: String,
    segments: Vec<String>,
}

fn target_of(entry: &Value) -> Option<Target> {
    let text = |name: &str| {
        entry
            .get("request")?
            .get(name)?
            .as_str()
            .filter(|text| !text.is_empty())
    };
    let (method, url) = (text("method")?, text("url")?);
    Some(Target {
        method: method.to_uppercase(),
        url: comparable_url(url),
        segments: comparable_segments(url),
    })
}

/// Whether a request matches one row, by one of the passes alone.
pub fn matches(entry: &Value, row: &EndpointPattern, closeness: Closeness) -> bool {
    target_of(entry).is_some_and(|target| match closeness {
        Closeness::Strict => row.is_strict(&target),
        Closeness::Lenient => row.is_lenient(&target),
        Closeness::Spanning => row.is_spanning(&target),
    })
}

/// Whether the row's whole URL is the request's, the spanning form included.
pub fn matches_whole_url(entry: &Value, row: &EndpointPattern) -> bool {
    target_of(entry).is_some_and(|target| row.is_strict(&target) || row.is_spanning(&target))
}

/// The row a request matches best, or none.
pub fn find_matching_row<'a, R: AsRef<EndpointPattern>>(
    entry: &Value,
    rows: &'a [R],
    provider: Option<&str>,
) -> Option<&'a R> {
    let target = target_of(entry)?;
    let strict = rows.iter().find(|row| row.as_ref().is_strict(&target));
    if strict.is_some() {
        return strict;
    }
    let mut best: Option<&R> = None;
    let lenient = rows
        .iter()
        .filter(|row| provider == Some(row.as_ref().provider.as_str()))
        .filter(|row| row.as_ref().is_lenient(&target));
    for row in lenient {
        let count = row.as_ref().literal_count;
        if best.is_none_or(|best| count > best.as_ref().literal_count) {
            best = Some(row);
        }
    }
    best.or_else(|| rows.iter().find(|row| row.as_ref().is_spanning(&target)))
}

impl AsRef<EndpointPattern> for EndpointPattern {
    fn as_ref(&self) -> &EndpointPattern {
        self
    }
}

/// `text` as a regular expression reads it to the letter.
fn escaped(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    for ch in text.chars() {
        if ".*+?^${}()|[]\\".contains(ch) {
            out.push('\\');
        }
        out.push(ch);
    }
    out
}

/// The source of a JavaScript regular expression that matches the URLs of a
/// row. A placeholder named in `spanning` covers several segments.
pub fn url_pattern(full_url: &str, spanning: &[&str]) -> String {
    let written = |piece: &Piece| match piece {
        Piece::Text(text) => escaped(text),
        Piece::Segment => "[^/]+".to_string(),
        Piece::Segments => "[^/]+(?:/[^/]+)*".to_string(),
    };
    let pieces = pieces_of(&comparable_url(full_url), spanning);
    format!("^{}$", pieces.iter().map(written).collect::<String>())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn is_covered(pattern: &str, text: &str) -> bool {
        covers(&pieces_of(pattern, &["many"]), text)
    }

    #[test]
    fn a_placeholder_is_one_segment_or_a_part_of_one() {
        assert!(is_covered("/files/{id}", "/files/a.b"));
        assert!(is_covered("/models/{model}:run", "/models/x:y:run"));
        assert!(!is_covered("/files/{id}", "/files/a/b"));
        assert!(!is_covered("/files/{id}", "/files/"));
        assert!(is_covered("/a{}b", "/a{}b"));
    }

    #[test]
    fn a_spanning_placeholder_is_whole_segments() {
        assert!(is_covered("/{many}", "/fal-ai/flux/dev"));
        assert!(is_covered("/{many}/requests", "/fal-ai/flux/requests"));
        for text in ["/", "/a/", "//a", "/a//b"] {
            assert!(!is_covered("/{many}", text), "{text}");
        }
    }

    #[test]
    fn a_pattern_is_written_for_javascript() {
        let pattern = |url: &str| url_pattern(url, &["many"]);
        assert_eq!(
            pattern("https://a.b/x/{id}:go?y={z}"),
            "^https://a\\.b/x/[^/]+:go$"
        );
        assert_eq!(pattern("/{many}{query}/{}"), "^/[^/]+(?:/[^/]+)*/\\{\\}$");
    }

    #[test]
    fn a_path_is_read_without_host_and_version() {
        assert_eq!(comparable_segments("https://a.b/v1/x/y?z=1"), ["x", "y"]);
        assert_eq!(comparable_segments("HTTP://a.b"), Vec::<String>::new());
        assert_eq!(comparable_segments("/V2.5/x#y"), ["x"]);
        assert_eq!(
            comparable_segments("https://a.b/version/x"),
            ["version", "x"]
        );
    }

    #[test]
    fn optional_placeholders_match_a_run() {
        let run =
            |pattern: &str, path: &str| matches_run(&path_segments(pattern), &path_segments(path));
        assert!(run("/models/{id}/x", "/a/models/x"));
        assert!(run("/models/{id}/x", "/a/models/m/x/b"));
        assert!(!run("/models/{id}/x", "/models/m/n/x"));
    }
}
