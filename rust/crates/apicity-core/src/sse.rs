//! Server-sent events, as the packages read them.
//!
//! They share one reader (`shared/provider-src/sse.ts`), which is not the
//! one the HTML Standard describes: spaces around a line do not matter, and
//! of several `data:` lines in an event the last one counts, or each is an
//! item of its own.

use apicity_script::LibrarySource;
use serde_json::{json, Value};

use crate::error::{Error, Result};
use crate::faults::{Maker, Told};
use crate::json::{js_trim, js_trim_start};
use crate::redact::hide_key;
use crate::request::Input;
use crate::spec::StreamSpec;
use crate::v8_json;

/// One server-sent event: the last `event:` name and `data:` of a block, or
/// one `data:` line of it.
#[derive(Debug, Clone, PartialEq)]
struct SseEvent {
    name: Option<String>,
    data: String,
}

/// `TextDecoder.decode(bytes, { stream: true })`: takes from `pending` what
/// can be read by now, and leaves an unfinished character there.
fn decode_ready(pending: &mut Vec<u8>) -> String {
    let mut out = String::new();
    let mut at = 0;
    while at < pending.len() {
        let rest = &pending[at..];
        let error = match std::str::from_utf8(rest) {
            Ok(text) => {
                out.push_str(text);
                at = pending.len();
                break;
            }
            Err(error) => error,
        };
        let (valid, bad) = rest.split_at(error.valid_up_to());
        out.push_str(&String::from_utf8_lossy(valid));
        at += valid.len();
        let Some(length) = error.error_len() else {
            break;
        };
        out.push(char::REPLACEMENT_CHARACTER);
        at += length.min(bad.len());
    }
    pending.drain(..at);
    out
}

/// Cuts a growing text at its blank lines: `buffer.split(/\r?\n\r?\n/)`.
#[derive(Debug, Default)]
struct Blocks {
    buffer: String,
    /// How far the buffer is known to hold no blank line.
    searched: usize,
}

/// Where the first blank line at or after `from` starts and ends.
fn blank_line(text: &[u8], from: usize) -> Option<(usize, usize)> {
    let is_newline = |at: usize| text.get(at) == Some(&b'\n');
    let ends_at = |at: usize| match text.get(at + 1) {
        Some(b'\n') => Some(at + 2),
        Some(b'\r') if is_newline(at + 2) => Some(at + 3),
        _ => None,
    };
    let (at, end) = (from..text.len())
        .filter(|&at| is_newline(at))
        .find_map(|at| Some((at, ends_at(at)?)))?;
    let has_return = at > 0 && text[at - 1] == b'\r';
    Some((at - usize::from(has_return), end))
}

impl Blocks {
    fn push(&mut self, text: &str) {
        self.buffer.push_str(text);
    }

    /// The next block that a blank line ends.
    fn next(&mut self) -> Option<String> {
        let Some((start, end)) = blank_line(self.buffer.as_bytes(), self.searched) else {
            // The end of the buffer may be the start of a blank line.
            self.searched = self.buffer.len().saturating_sub(2);
            return None;
        };
        let block = self.buffer[..start].to_string();
        self.buffer.drain(..end);
        self.searched = 0;
        Some(block)
    }

    /// What no blank line ended.
    fn rest(&mut self) -> String {
        std::mem::take(&mut self.buffer)
    }
}

/// The events of a block: one per `data:` line when `by_line`, and otherwise
/// the last of them, unless it is empty.
fn events_in(block: &str, by_line: bool) -> Vec<SseEvent> {
    let mut events = Vec::new();
    let mut name = None;
    for line in block.split('\n').map(js_trim_start) {
        if let Some(rest) = line.strip_prefix("event:") {
            name = Some(js_trim(rest).to_string());
        } else if let Some(rest) = line.strip_prefix("data:") {
            let data = js_trim(rest).to_string();
            events.push(SseEvent { name: None, data });
        }
    }
    if by_line {
        return events;
    }
    let last = events.pop().filter(|event| !event.data.is_empty());
    Vec::from_iter(last.map(|event| SseEvent { name, ..event }))
}

/// Turns a streamed answer into the items an endpoint yields, as the bytes
/// arrive: a transport feeds chunks of any size and takes items out.
#[derive(Debug)]
pub struct StreamDecoder {
    spec: StreamSpec,
    /// What makes an error of an event that reports one, and the request it
    /// may quote.
    fault: Option<(Maker, Input)>,
    /// The caller's key, when its package takes it out of every event.
    hidden_key: Option<String>,
    blocks: Blocks,
    /// Bytes of a character the last chunk cut in two.
    pending: Vec<u8>,
    started: bool,
    done: bool,
    failure: Option<Error>,
}

impl StreamDecoder {
    pub fn new(spec: StreamSpec) -> Self {
        Self {
            spec,
            fault: None,
            hidden_key: None,
            blocks: Blocks::default(),
            pending: Vec::new(),
            started: false,
            done: false,
            failure: None,
        }
    }

    /// Tell the events that report an error with the functions in `code`.
    pub(crate) fn of_request(mut self, code: Option<LibrarySource>, input: &Input) -> Self {
        let maker = code
            .zip(self.spec.fails)
            .map(|(code, call)| Maker { code, call });
        self.fault = maker.map(|maker| (maker, input.clone()));
        self
    }

    /// Take `key` out of every event before it is read.
    pub fn hiding(mut self, key: Option<String>) -> Self {
        self.hidden_key = key;
        self
    }

    /// The error that ended the stream, once: an event that reports one, or
    /// one that is not JSON for an endpoint that does not pass it over.
    pub fn take_failure(&mut self) -> Option<Error> {
        self.failure.take()
    }

    /// True once the stream's end marker has been read: nothing more comes.
    pub fn is_done(&self) -> bool {
        self.done
    }

    fn fail(&mut self, error: Error) {
        self.failure = Some(error);
        self.done = true;
    }

    /// The end marker, `[DONE]` for most.
    fn on_marker(&mut self, data: String, items: &mut Vec<Value>) {
        if self.spec.keep_done == Some(true) {
            items.push(Value::String(data));
        }
        items.extend(self.spec.done_item.clone());
        self.done = self.spec.goes_on != Some(true);
    }

    fn on_json(&mut self, item: Value, data: &str, items: &mut Vec<Value>) {
        // `typeof event !== "object"`: a list is an object, `null` is none.
        if self.spec.objects == Some(true) && !(item.is_object() || item.is_array()) {
            return;
        }
        let told = Told {
            text: data,
            body: Some(&item),
            ..Told::default()
        };
        let fault = self.fault.as_ref();
        let failure = fault.and_then(|(maker, input)| maker.error_of(told, input));
        match failure {
            Some(error) => self.fail(error),
            None => items.push(item),
        }
    }

    fn on_event(&mut self, event: SseEvent, items: &mut Vec<Value>) {
        let SseEvent { name, data } = event;
        if self.spec.stop_event.is_some() && self.spec.stop_event == name {
            self.done = true;
            return;
        }
        if self.spec.done.as_deref() == Some(data.as_str()) {
            return self.on_marker(data, items);
        }
        if self.spec.data == "raw" {
            items.push(Value::String(data));
            return;
        }
        if self.spec.data == "event" {
            items.push(json!({ "event": name.unwrap_or("message".to_string()), "data": data }));
            return;
        }
        let is_strict = self.spec.strict == Some(true);
        let data = match &self.hidden_key {
            Some(key) => hide_key(&data, key),
            None => data,
        };
        match v8_json::parse(&data) {
            Ok(item) => self.on_json(item, &data, items),
            Err(_) if self.spec.wraps == Some(true) => {
                items.push(json!({ "type": "raw", "data": data }));
            }
            // An empty line of data is passed over all the same.
            Err(message) if is_strict && !data.is_empty() => {
                self.fail(Error::js("SyntaxError", message));
            }
            Err(_) => {}
        }
    }

    fn on_block(&mut self, block: &str, items: &mut Vec<Value>) {
        for event in events_in(block, self.spec.lines == Some(true)) {
            if self.done {
                return;
            }
            self.on_event(event, items);
        }
    }

    /// Feed more of the body; returns every item it completed.
    pub fn feed(&mut self, chunk: &[u8]) -> Vec<Value> {
        self.pending.extend_from_slice(chunk);
        let text = decode_ready(&mut self.pending);
        let is_first = !self.started && !text.is_empty();
        self.started |= is_first;
        let text = match is_first {
            true => text.strip_prefix('\u{feff}').unwrap_or(&text),
            false => &text,
        };
        self.blocks.push(text);
        let mut items = Vec::new();
        while let Some(block) = self.blocks.next() {
            self.on_block(&block, &mut items);
        }
        items
    }

    /// The body ended: returns whatever was still unfinished. Bytes of an
    /// unfinished character are lost, as the packages lose them.
    pub fn finish(&mut self) -> Vec<Value> {
        let mut items = Vec::new();
        let rest = self.blocks.rest();
        self.on_block(js_trim(&rest), &mut items);
        items
    }

    /// Every item of a complete body, or the error that cuts it short.
    pub fn read(mut self, body: &[u8]) -> Result<Vec<Value>> {
        let mut items = self.feed(body);
        items.extend(self.finish());
        match self.take_failure() {
            Some(error) => Err(error),
            None => Ok(items),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn spec(rule: Value) -> StreamSpec {
        serde_json::from_value(rule).unwrap()
    }

    fn items_of(text: &str, spec: &StreamSpec) -> Vec<Value> {
        StreamDecoder::new(spec.clone())
            .read(text.as_bytes())
            .unwrap()
    }

    /// What `sseToIterable` and `sseDataToIterable` yield for this text.
    const FRAMED: &str = "event: zz\ndata: {\"n\":1}\ndata: {\"n\":2}\r\n\r\n  data:   {\"n\":3}  \n\ndata:\n\nid: 7\ndata:{\"n\":4}\n\r\n\ndata: {\"n\":5}";

    fn numbers(items: &[Value]) -> Vec<i64> {
        items.iter().filter_map(|item| item["n"].as_i64()).collect()
    }

    #[test]
    fn the_last_data_line_of_an_event_counts() {
        let items = items_of(FRAMED, &spec(json!({ "data": "json" })));
        assert_eq!(numbers(&items), [2, 3, 4, 5]);
    }

    #[test]
    fn or_each_data_line_is_an_item() {
        let rule = json!({ "data": "json", "lines": true, "wraps": true });
        let items = items_of(FRAMED, &spec(rule));
        assert_eq!(numbers(&items), [1, 2, 3, 4, 5]);
        assert_eq!(items[3], json!({ "type": "raw", "data": "" }));
    }

    #[test]
    fn or_an_item_is_the_event_itself() {
        let items = items_of(
            "event: a\ndata: 1\n\ndata: 2\n\nevent: b\n\n",
            &spec(json!({ "data": "event" })),
        );
        let expected = [
            json!({ "event": "a", "data": "1" }),
            json!({ "event": "message", "data": "2" }),
        ];
        assert_eq!(items, expected);
    }

    #[test]
    fn a_stream_may_go_on_after_its_marker() {
        let text = "data: {\"n\":1}\n\ndata: [DONE]\n\ndata: {\"n\":2}\n\n";
        let rule = json!({ "data": "json", "done": "[DONE]", "doneItem": { "type": "done" }, "goesOn": true });
        let items = items_of(text, &spec(rule));
        assert_eq!(
            items,
            [
                json!({ "n": 1 }),
                json!({ "type": "done" }),
                json!({ "n": 2 })
            ]
        );
    }

    #[test]
    fn bytes_that_are_no_text_are_replaced_and_an_unfinished_character_waits() {
        let mut pending = b"a\xffb\xe2\x82".to_vec();
        assert_eq!(decode_ready(&mut pending), "a\u{fffd}b");
        assert_eq!(pending, b"\xe2\x82");
        pending.push(0xac);
        assert_eq!(decode_ready(&mut pending), "\u{20ac}");
        assert!(pending.is_empty());
    }

    #[test]
    fn a_decoder_yields_the_same_items_however_the_bytes_are_cut() {
        let spec = spec(json!({"data": "json", "done": "[DONE]"}));
        let text = "\u{feff}data: {\"t\":\"h\u{e9}llo \u{1f600}\"}\n\ndata: {\"n\":2}\n\ndata: [DONE]\n\ndata: {\"n\":3}\n\n";
        let whole = items_of(text.trim_start_matches('\u{feff}'), &spec);
        assert_eq!(whole.len(), 2);
        for size in 1..9 {
            let mut decoder = StreamDecoder::new(spec.clone());
            let mut items = Vec::new();
            for chunk in text.as_bytes().chunks(size) {
                items.extend(decoder.feed(chunk));
            }
            items.extend(decoder.finish());
            assert_eq!(items, whole, "chunk size {size}");
            assert!(decoder.is_done());
        }
    }

    #[test]
    fn done_ends_a_json_stream() {
        let spec = spec(json!({"data": "json", "done": "[DONE]"}));
        let items = items_of(
            "data: {\"n\":1}\n\ndata: [DONE]\n\ndata: {\"n\":2}\n\n",
            &spec,
        );
        assert_eq!(items, vec![json!({"n": 1})]);
    }

    #[test]
    fn a_strict_stream_of_lines_stops_at_text_that_is_not_json() {
        let spec = spec(json!({"data": "json", "lines": true, "strict": true}));
        let mut decoder = StreamDecoder::new(spec);
        let items =
            decoder.feed(b"  data: {\"n\":1}\ndata:\ndata:{\"n\":2}\n\ndata: [DONE]\ndata: 3\n\n");
        assert_eq!(items, vec![json!({"n": 1}), json!({"n": 2})]);
        let error = decoder.take_failure().unwrap();
        assert_eq!(error.name.as_deref(), Some("SyntaxError"));
        assert!(decoder.is_done());
    }
}
