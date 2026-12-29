//! Replace the parts of a text that differ between any two runs of the same
//! CLI: times, random ids and measured durations.
//!
//! Each rule matches one exact shape and nothing looser, so a wrong
//! timestamp format or a missing id still shows as a difference.

/// `9` stands for a digit, `x` for a lower-case hex digit, `*` for a letter
/// or digit; everything else is itself.
const SHAPES: &[(&str, &str)] = &[
    // The timestamp in a saved file's name.
    ("9999-99-99T99-99-99-999Z", "<STAMP>"),
    // The one in a recording's name, which keeps the dot.
    ("9999-99-99T99-99-99.999Z", "<STAMP>"),
    // An ISO time, as in an envelope or an index line.
    ("9999-99-99T99:99:99.999Z", "<TIME>"),
    // `x-amz-date`.
    ("99999999T999999Z", "<AMZ-DATE>"),
    ("xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx", "<UUID>"),
    // The second a pay-gate check ran at.
    ("now is 9999999999", "now is <NOW>"),
    // The private directory of one `op inject` template.
    ("apicity-op-inject-******/", "apicity-op-inject-<RANDOM>/"),
    // The bin an upload to filebin.net makes up when none is named.
    ("apicity-9999999999999-******/", "apicity-<BIN>/"),
];

fn fits(shape: u8, byte: u8) -> bool {
    match shape {
        b'9' => byte.is_ascii_digit(),
        b'x' => byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte),
        b'*' => byte.is_ascii_alphanumeric(),
        other => byte == other,
    }
}

fn starts_with_shape(text: &[u8], shape: &str) -> bool {
    text.len() >= shape.len()
        && shape
            .bytes()
            .zip(text)
            .all(|(shape, byte)| fits(shape, *byte))
}

/// `(12 ms)` becomes `(N ms)`: the time a call took, in a `--verbose` line.
fn elapsed(text: &[u8]) -> Option<usize> {
    let digits = text
        .strip_prefix(b"(")?
        .iter()
        .take_while(|byte| byte.is_ascii_digit())
        .count();
    let rest = text.get(1 + digits..)?;
    (digits > 0 && rest.starts_with(b" ms)")).then_some(1 + digits + 4)
}

/// The length of what stands at the start of `text`, and its placeholder.
fn volatile_at(text: &[u8]) -> Option<(usize, &'static str)> {
    if let Some(length) = elapsed(text) {
        return Some((length, "(N ms)"));
    }
    SHAPES
        .iter()
        .find(|(shape, _)| starts_with_shape(text, shape))
        .map(|(shape, name)| (shape.len(), *name))
}

/// `text` with every volatile part replaced by its placeholder.
pub fn stable(text: &str) -> String {
    let bytes = text.as_bytes();
    let mut out: Vec<u8> = Vec::with_capacity(bytes.len());
    let mut index = 0;
    while index < bytes.len() {
        match volatile_at(&bytes[index..]) {
            Some((length, name)) => {
                out.extend_from_slice(name.as_bytes());
                index += length;
            }
            None => {
                out.push(bytes[index]);
                index += 1;
            }
        }
    }
    String::from_utf8_lossy(&out).into_owned()
}

/// What Node says of itself on standard error, each with the lines it may go
/// on with: how many listeners its own `fetch` holds, which a loop of
/// redirects brings up or not as fast as the answers come, and that a timer
/// cannot wait for so long.
const NODE_NOTES: [(&str, &str); 2] = [
    (
        ") MaxListenersExceededWarning: ",
        "(Use `node --trace-warnings",
    ),
    (
        ") TimeoutOverflowWarning: ",
        "Timeout duration was set to 1.",
    ),
];
const NODE_HINT: &str = "(Use `node --trace-warnings";

/// The second line of the note that `line` begins, if it begins one.
fn note_begun_by(line: &str) -> Option<&'static str> {
    let rest = line.strip_prefix("(node:")?;
    let rest = rest.trim_start_matches(|c: char| c.is_ascii_digit());
    let (_, second) = NODE_NOTES
        .iter()
        .find(|(first, _)| rest.starts_with(first))?;
    Some(second)
}

/// `text` without those notes.
pub fn without_node_notes(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut lines = text.split_inclusive('\n').peekable();
    while let Some(line) = lines.next() {
        match note_begun_by(line) {
            Some(second) => {
                lines.next_if(|line| line.starts_with(second));
                lines.next_if(|line| line.starts_with(NODE_HINT));
            }
            None => out.push_str(line),
        }
    }
    out
}

#[test]
fn only_two_notes_of_node_are_left_out() {
    let hint = "(Use `node --trace-warnings ...` to show where the warning was created)\n";
    let listeners = "(node:1) MaxListenersExceededWarning: Possible EventEmitter memory leak\n";
    let timer = "(node:12) TimeoutOverflowWarning: 1e+21 does not fit into a 32-bit signed \
                 integer.\nTimeout duration was set to 1.\n";
    let other = "(node:1) Warning: Setting the NODE_TLS_REJECT_UNAUTHORIZED\n";
    let text = format!("a\n{listeners}{hint}{timer}{hint}{other}{hint}{timer}b");
    assert_eq!(without_node_notes(&text), format!("a\n{other}{hint}b"));
}

#[test]
fn only_the_exact_shapes_are_replaced() {
    assert_eq!(
        stable("a__2026-12-28T01-02-03-456Z.png 2026-12-28T01:02:03.456Z"),
        "a__<STAMP>.png <TIME>"
    );
    assert_eq!(stable("200 (7 ms)"), "200 (N ms)");
    assert_eq!(stable("(ms) ( ms) 2026-12-28"), "(ms) ( ms) 2026-12-28");
    assert_eq!(stable("20261228T010203Z"), "<AMZ-DATE>");
    assert_eq!(
        stable("/apicity-1798450782790-5h8km8/a"),
        "/apicity-<BIN>/a"
    );
    assert_eq!(stable("0f8fad5b-d9cb-469f-a165-70867728950e"), "<UUID>");
}
