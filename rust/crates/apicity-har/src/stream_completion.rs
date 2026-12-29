//! Did a stream end where its protocol ends?
//!
//! The lines are inspected as they arrive, including those outside the saved
//! head and tail. An unknown protocol needs only a complete final line. The
//! token protocols known here also need their final usage frame, before
//! anyone may read a cost from the recording.

use serde_json::Value;

use crate::js::json::parse;
use crate::js::text::trim;

/// A line longer than this is not looked at.
const LONGEST_LINE: usize = 1024 * 1024;

/// What `TextDecoder` drops from the start of a text.
const BYTE_ORDER_MARK: &[u8] = b"\xEF\xBB\xBF";

/// The events that end an OpenAI Responses stream.
const FINAL_EVENTS: [&str; 4] = [
    "response.completed",
    "response.incomplete",
    "response.failed",
    "response.done",
];

/// `new TextDecoder().decode(bytes)`.
pub fn decode_utf8(bytes: &[u8]) -> String {
    let bytes = bytes.strip_prefix(BYTE_ORDER_MARK).unwrap_or(bytes);
    String::from_utf8_lossy(bytes).into_owned()
}

/// What the frames seen so far say about the stream.
#[derive(Debug, Default)]
struct Verdict {
    is_recognized: bool,
    is_final: bool,
    is_unclassified: bool,
}

fn is_object(value: Option<&Value>) -> bool {
    value.is_some_and(Value::is_object)
}

fn first_member<'a>(items: &'a [Value], name: &str) -> Option<&'a Value> {
    items.first().and_then(|item| item.get(name))
}

fn is_typed_event(kind: &str) -> bool {
    ["message_", "content_block_", "response."]
        .iter()
        .any(|prefix| kind.starts_with(prefix))
}

impl Verdict {
    fn inspect(&mut self, line: &str) {
        let Some(data) = line.strip_prefix("data:") else {
            return;
        };
        if trim(data) == "[DONE]" {
            return;
        }
        match parse(data) {
            Ok(frame) if frame.is_object() || frame.is_array() => self.read_frame(&frame),
            _ => self.is_unclassified = true,
        }
    }

    fn read_frame(&mut self, frame: &Value) {
        let kind = frame.get("type").and_then(Value::as_str);
        if let Some(kind) = kind.filter(|kind| is_typed_event(kind)) {
            self.is_recognized = true;
            self.is_final |= match kind {
                "message_delta" => is_object(frame.get("usage")),
                _ => FINAL_EVENTS.contains(&kind) && is_object(frame.pointer("/response/usage")),
            };
            return;
        }
        if let Some(choices) = frame.get("choices").and_then(Value::as_array) {
            self.is_recognized = true;
            let reason = first_member(choices, "finish_reason");
            let has_ended = choices.is_empty() || reason.is_some_and(|reason| !reason.is_null());
            self.is_final |= is_object(frame.get("usage")) && has_ended;
            return;
        }
        if let Some(candidates) = frame.get("candidates").and_then(Value::as_array) {
            self.is_recognized = true;
            let reason = first_member(candidates, "finishReason");
            self.is_final |= is_object(frame.get("usageMetadata")) && reason.is_some();
            return;
        }
        self.is_unclassified |= kind != Some("ping");
    }
}

/// A stream, read as it arrives.
#[derive(Debug, Default)]
pub struct StreamCompletion {
    /// The bytes since the last line end.
    line: Vec<u8>,
    /// The line is over the limit and no longer kept.
    is_line_skipped: bool,
    has_line: bool,
    last_byte: Option<u8>,
    verdict: Verdict,
}

impl StreamCompletion {
    fn extend_line(&mut self, part: &[u8]) {
        if self.is_line_skipped {
            return;
        }
        self.line.extend_from_slice(part);
        if self.line.len() > LONGEST_LINE {
            self.line = Vec::new();
            self.is_line_skipped = true;
            self.verdict.is_unclassified = true;
        }
    }

    fn end_line(&mut self) {
        let is_first = !std::mem::replace(&mut self.has_line, true);
        let is_skipped = std::mem::take(&mut self.is_line_skipped);
        let line = std::mem::take(&mut self.line);
        if is_skipped {
            return;
        }
        let text = match is_first {
            true => decode_utf8(&line),
            false => String::from_utf8_lossy(&line).into_owned(),
        };
        self.verdict.inspect(&text);
    }

    /// The next bytes of the stream.
    pub fn push(&mut self, bytes: &[u8]) {
        self.last_byte = bytes.last().copied().or(self.last_byte);
        let mut lines = bytes.split(|byte| *byte == b'\n');
        self.extend_line(lines.next().unwrap_or_default());
        for part in lines {
            self.end_line();
            self.extend_line(part);
        }
    }

    /// True when the stream stopped before its protocol does.
    pub fn is_cut(&self) -> bool {
        let is_open = self.last_byte.is_some_and(|byte| byte != b'\n');
        let Verdict {
            is_recognized,
            is_final,
            is_unclassified,
        } = self.verdict;
        is_open || (is_recognized && (!is_final || is_unclassified))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn is_cut(body: &str) -> bool {
        let mut whole = StreamCompletion::default();
        whole.push(body.as_bytes());
        let mut bytewise = StreamCompletion::default();
        for byte in body.as_bytes() {
            bytewise.push(std::slice::from_ref(byte));
        }
        assert_eq!(whole.is_cut(), bytewise.is_cut(), "{body}");
        whole.is_cut()
    }

    #[test]
    fn an_unknown_protocol_needs_a_complete_line() {
        assert!(!is_cut(""));
        assert!(!is_cut("data: {\"a\":1}\n\n"));
        assert!(is_cut("data: {\"a\":1}"));
    }

    #[test]
    fn a_chat_stream_needs_its_usage_frame() {
        let head = "data: {\"choices\":[{\"delta\":{}}]}\n\n";
        let end = "data: {\"choices\":[],\"usage\":{\"total_tokens\":3}}\n\ndata: [DONE]\n\n";
        assert!(is_cut(head));
        assert!(!is_cut(&format!("{head}{end}")));
        assert!(is_cut(&format!("{head}data: oops\n{end}")));
        assert!(!is_cut(&format!("\u{feff}{end}")));
    }

    #[test]
    fn a_messages_stream_needs_its_delta_usage() {
        let start = "event: message_start\ndata: {\"type\":\"message_start\"}\n\n";
        let ping = "data: {\"type\":\"ping\"}\n\n";
        let delta = "data: {\"type\":\"message_delta\",\"usage\":{\"output_tokens\":1}}\n\n";
        assert!(is_cut(&format!("{start}{ping}")));
        assert!(!is_cut(&format!("{start}{ping}{delta}")));
    }

    #[test]
    fn a_line_over_the_limit_leaves_a_known_stream_unsettled() {
        let end = "data: {\"choices\":[],\"usage\":{}}\n";
        let long = "x".repeat(LONGEST_LINE);
        let mut completion = StreamCompletion::default();
        completion.push(format!("{long}\n{end}").as_bytes());
        assert!(!completion.is_cut());
        completion.push(format!("{long}x\n{end}").as_bytes());
        assert!(completion.is_cut());
    }
}
