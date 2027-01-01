//! What a HAR recording says about the run that made it, replaced so two
//! recordings of the same call can be compared.
//!
//! A recording is indented JSON, one member per line. Only these are
//! touched, and only when they hold the kind of value they should:
//!
//! - `time`, `wait` and `durationMs`: measured milliseconds;
//! - `runtime`: the TypeScript CLI names the Node it runs on, the Rust CLI
//!   says `rust`;
//! - the boundary of a multipart form, which is random;
//! - the `content-encoding` and `content-length` headers of a body that came
//!   compressed: `ureq` drops both once it has decoded it, so the Rust CLI
//!   cannot record them.

const MEASURED: [&str; 3] = ["\"time\": ", "\"wait\": ", "\"durationMs\": "];
const RUNTIME: &str = "\"runtime\": ";

fn is_measured(member: &str) -> bool {
    MEASURED.iter().any(|name| {
        member.strip_prefix(name).is_some_and(|value| {
            let digits = value.trim_end_matches(',');
            !digits.is_empty() && digits.bytes().all(|byte| byte.is_ascii_digit())
        })
    })
}

fn is_runtime(member: &str) -> bool {
    member.strip_prefix(RUNTIME).is_some_and(|value| {
        let value = value.trim_end_matches(',');
        value == "\"rust\"" || value.starts_with("\"node v")
    })
}

fn without_boundary(line: &str) -> String {
    match line.split_once("boundary=") {
        Some((before, after)) => {
            let rest = after.trim_start_matches(|ch: char| ch.is_ascii_alphanumeric() || ch == '-');
            format!("{before}boundary=BOUNDARY{rest}")
        }
        None => line.to_string(),
    }
}

fn stable_line(line: &str) -> String {
    let member = line.trim_start();
    if is_measured(member) || is_runtime(member) {
        let name = line.split_once(": ").map_or(line, |(name, _)| name);
        let comma = if line.ends_with(',') { "," } else { "" };
        return format!("{name}: <OF THE RUN>{comma}");
    }
    without_boundary(line)
}

/// The name and the value of the header whose object starts at `lines`.
fn header_at<'a>(lines: &[&'a str]) -> Option<(&'a str, &'a str)> {
    let [open, name, value, close, ..] = lines else {
        return None;
    };
    let is_object = open.trim() == "{" && close.trim().trim_end_matches(',') == "}";
    let name = name.trim().strip_prefix("\"name\": ")?;
    let value = value.trim().strip_prefix("\"value\": ")?;
    is_object.then_some((name, value))
}

/// The lines without the headers of a compressed body.
fn without_compression<'a>(lines: &[&'a str]) -> Vec<&'a str> {
    let mut kept = Vec::new();
    let mut is_compressed = false;
    let mut index = 0;
    while index < lines.len() {
        let header = header_at(&lines[index..]);
        let is_encoding = header == Some(("\"content-encoding\",", "\"gzip\""));
        is_compressed = is_encoding || (is_compressed && lines[index].trim() != "],");
        let is_length = header.is_some_and(|(name, _)| name == "\"content-length\",");
        if is_encoding || (is_compressed && is_length) {
            index += 4;
            continue;
        }
        kept.push(lines[index]);
        index += 1;
    }
    kept
}

/// A recording with everything about its own run replaced.
pub fn stable_recording(text: &str) -> String {
    let lines: Vec<&str> = text.split('\n').collect();
    let lines = without_compression(&lines).into_iter().map(stable_line);
    lines.collect::<Vec<_>>().join("\n")
}

#[test]
fn only_a_compressed_body_loses_its_length() {
    let header = |name: &str, value: &str| {
        format!("  {{\n    \"name\": \"{name}\",\n    \"value\": \"{value}\"\n  }},")
    };
    let length = header("content-length", "12");
    let kind = header("content-type", "x");
    let compressed = [
        header("content-encoding", "gzip"),
        length.clone(),
        kind.clone(),
    ]
    .join("\n");
    assert_eq!(stable_recording(&compressed), kind);
    let other = [
        header("content-encoding", "br"),
        length.clone(),
        kind.clone(),
    ]
    .join("\n");
    assert_eq!(stable_recording(&other), other);
    let next = [compressed, "],".to_string(), length.clone()].join("\n");
    assert_eq!(
        stable_recording(&next),
        [kind, "],".to_string(), length].join("\n")
    );
}

#[test]
fn only_the_members_of_the_run_are_replaced() {
    assert_eq!(
        stable_recording("  \"time\": 12,"),
        "  \"time\": <OF THE RUN>,"
    );
    assert_eq!(
        stable_recording("\"runtime\": \"node v22.1.0\","),
        "\"runtime\": <OF THE RUN>,"
    );
    for same in [
        "\"time\": \"12\",",
        "\"runtime\": \"deno\"",
        "\"status\": 200",
    ] {
        assert_eq!(stable_recording(same), same);
    }
    assert_eq!(
        stable_recording("a; boundary=--x9\","),
        "a; boundary=BOUNDARY\","
    );
}
