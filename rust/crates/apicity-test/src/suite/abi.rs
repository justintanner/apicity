//! Exactly the ABI used by moduleAt: lead numbers, then (pointer, length)
//! pairs. The host compares the response before either side parses the JSON.

use apicity_abi::{apicity_free, bytes_at, host};
use apicity_wasm as core;
use base64::{engine::general_purpose::STANDARD, Engine};
use serde::Deserialize;

use super::media::Media;

#[derive(Deserialize)]
pub(super) struct Call {
    pub id: String,
    pub module: String,
    pub name: String,
    lead: Vec<u32>,
    blocks: Vec<Block>,
    answer: Option<String>,
}

#[derive(Deserialize)]
#[serde(untagged)]
enum Block {
    Text(String),
    Bytes { base64: String },
}

/// Free every argument, including when a later block or the arity is invalid.
struct Argument(*mut u8, usize);

impl Argument {
    fn new(block: &Block, media: &Media) -> Result<Self, String> {
        let (ptr, len) = match block {
            Block::Text(text) => host::write(media.expand(text)?.as_bytes()),
            Block::Bytes { base64 } => host::write(
                &STANDARD
                    .decode(media.expand(base64)?.as_bytes())
                    .map_err(|e| e.to_string())?,
            ),
        };
        Ok(Self(ptr, len))
    }
}

impl Drop for Argument {
    fn drop(&mut self) {
        // SAFETY: host::write made this allocation and the callee only read it.
        unsafe { apicity_free(self.0, self.1) }
    }
}

impl Call {
    pub fn replay(&self, media: &Media) -> Result<(), String> {
        let args = self
            .blocks
            .iter()
            .map(|block| Argument::new(block, media))
            .collect::<Result<Vec<_>, _>>()?;
        let answer = self
            .answer
            .as_deref()
            .map(|text| media.expand(text))
            .transpose()?;
        let key = (
            self.module.as_str(),
            self.name.as_str(),
            self.lead.as_slice(),
            args.as_slice(),
        );
        // SAFETY: match on the full signature. Each argument is live and was
        // allocated by the ABI. Each ask gives us one owned answer block.
        let block = unsafe {
            match key {
                ("core", "load", [], [a, b]) => core::apicity_load(a.0, a.1, b.0, b.1),
                ("core", "check", [], [a]) => core::apicity_check(a.0, a.1),
                ("core", "document", [], [a]) => core::apicity_document(a.0, a.1),
                ("core", "gate", [], [a]) => core::apicity_gate(a.0, a.1),
                ("core", "local", [], [a]) => core::apicity_local(a.0, a.1),
                ("core", "helper", [], [a]) => core::apicity_helper(a.0, a.1),
                ("core", "start", [], [a]) => core::apicity_start(a.0, a.1),
                ("core", "head", [id], [a]) => core::apicity_head(*id, a.0, a.1),
                ("core", "advance", [id], [a, b]) => core::apicity_advance(*id, a.0, a.1, b.0, b.1),
                ("core", "unanswered", [id], [a]) => core::apicity_unanswered(*id, a.0, a.1),
                ("core", "events", [], [a]) => core::apicity_events(a.0, a.1),
                ("core", "feed", [id], [a]) => core::apicity_feed(*id, a.0, a.1),
                ("core", "finish", [id], []) => core::apicity_finish(*id),
                ("core", "version", [], []) => core::apicity_version(),
                ("core", "session_locate", [], [a]) => core::apicity_session_locate(a.0, a.1),
                ("core", "session_open", [], [a]) => core::apicity_session_open(a.0, a.1),
                ("core", "session", [id], [a]) => core::apicity_session(*id, a.0, a.1),
                ("core", "session_frame", [id, binary], [a]) => {
                    core::apicity_session_frame(*id, *binary, a.0, a.1)
                }
                ("core", "feed_open", [], [a]) => core::apicity_feed_open(a.0, a.1),
                ("core", "feed_control", [], [a]) => core::apicity_feed_control(a.0, a.1),
                ("core", "drop", [id], []) if self.answer.is_none() => {
                    return Ok(core::apicity_drop(*id))
                }
                ("core", "session_drop", [id], []) if self.answer.is_none() => {
                    return Ok(core::apicity_session_drop(*id))
                }
                ("cost", "call", [], [a, b]) => apicity_cost_wasm::apicity_call(a.0, a.1, b.0, b.1),
                ("har", "call", [], [a, b]) => apicity_har_wasm::apicity_call(a.0, a.1, b.0, b.1),
                ("har", "placeholder", [], [a]) => apicity_har_wasm::apicity_placeholder(a.0, a.1),
                ("har", "push", [id], [a]) => apicity_har_wasm::apicity_push(*id, a.0, a.1),
                _ => return Err("unknown function or invalid arguments".into()),
            }
        };
        // SAFETY: the ABI prefixes the JSON answer with its length as a
        // little-endian u32. Compare in place, then free the whole block.
        unsafe {
            let len = u32::from_le_bytes(bytes_at(block, 4).try_into().unwrap()) as usize;
            let result = compare(answer.as_deref(), bytes_at(block.add(4), len));
            apicity_free(block, 4 + len);
            result
        }
    }
}

fn compare(expected: Option<&str>, actual: &[u8]) -> Result<(), String> {
    let expected = expected.ok_or("missing answer")?.as_bytes();
    if actual == expected {
        return Ok(());
    }
    let byte = actual
        .iter()
        .zip(expected)
        .take_while(|(a, b)| a == b)
        .count();
    Err(format!(
        "answer differs at byte {byte} (expected {:?}, got {:?})",
        expected.get(byte),
        actual.get(byte)
    ))
}
