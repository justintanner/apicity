//! MessagePack, as fal's realtime endpoints speak it.
//!
//! Numbers are JavaScript's: an integer the package can hold exactly takes the
//! shortest integer form, any other number a double. Bytes, which JSON has no
//! form for, travel in a value as the marker of [`inline_bytes`].

use base64::Engine;
use serde_json::{Map, Number, Value};

use crate::error::{Error, Result};
use crate::json::{js_coerce, js_ordered};
use crate::number::{from_json, number_value};
use crate::wire::inline_bytes;

const MAX_DEPTH: usize = 64;
/// `Number.MAX_SAFE_INTEGER`.
const MAX_SAFE: f64 = 9_007_199_254_740_991.0;

/// Why bytes are no MessagePack. The caller is told only that the event is
/// invalid, so nothing more is kept.
#[derive(Debug, PartialEq)]
pub struct Malformed;

fn too_deep() -> Error {
    Error::js("RangeError", "MessagePack nesting depth exceeded")
}

/// The bytes a marker stands for.
fn marked_bytes(map: &Map<String, Value>) -> Option<Vec<u8>> {
    let encoded = map.get("$bytes")?.get("base64")?.as_str()?;
    base64::engine::general_purpose::STANDARD
        .decode(encoded)
        .ok()
}

/// A length after its tag: one of the short forms, else 8, 16 or 32 bits.
fn write_length(
    out: &mut Vec<u8>,
    length: usize,
    short: Option<(u8, usize)>,
    tags: [Option<u8>; 3],
) {
    if let Some((tag, _)) = short.filter(|(_, most)| length <= *most) {
        out.push(tag | length as u8);
        return;
    }
    if let Some(tag) = tags[0].filter(|_| length <= 0xff) {
        out.extend([tag, length as u8]);
        return;
    }
    if let Some(tag) = tags[1].filter(|_| length <= 0xffff) {
        out.push(tag);
        out.extend((length as u16).to_be_bytes());
        return;
    }
    out.push(tags[2].unwrap_or_default());
    out.extend((length as u32).to_be_bytes());
}

fn write_positive(out: &mut Vec<u8>, value: u64) {
    match value {
        0..=0x7f => out.push(value as u8),
        0x80..=0xff => out.extend([0xcc, value as u8]),
        0x100..=0xffff => {
            out.push(0xcd);
            out.extend((value as u16).to_be_bytes());
        }
        0x1_0000..=0xffff_ffff => {
            out.push(0xce);
            out.extend((value as u32).to_be_bytes());
        }
        _ => {
            out.push(0xcf);
            out.extend(value.to_be_bytes());
        }
    }
}

fn write_negative(out: &mut Vec<u8>, value: i64) {
    if value >= -32 {
        out.push(value as i8 as u8);
    } else if let Ok(byte) = i8::try_from(value) {
        out.extend([0xd0, byte as u8]);
    } else if let Ok(short) = i16::try_from(value) {
        out.push(0xd1);
        out.extend(short.to_be_bytes());
    } else if let Ok(int) = i32::try_from(value) {
        out.push(0xd2);
        out.extend(int.to_be_bytes());
    } else {
        out.push(0xd3);
        out.extend(value.to_be_bytes());
    }
}

fn write_number(out: &mut Vec<u8>, number: &Number) {
    let value = from_json(number);
    if value.fract() != 0.0 || value.abs() > MAX_SAFE || !value.is_finite() {
        out.push(0xcb);
        out.extend(value.to_be_bytes());
    } else if value >= 0.0 {
        write_positive(out, value as u64);
    } else {
        write_negative(out, value as i64);
    }
}

fn write_text(out: &mut Vec<u8>, text: &str) {
    write_length(
        out,
        text.len(),
        Some((0xa0, 31)),
        [Some(0xd9), Some(0xda), Some(0xdb)],
    );
    out.extend(text.as_bytes());
}

fn write_map(out: &mut Vec<u8>, map: &Map<String, Value>, depth: usize) -> Result<()> {
    write_length(
        out,
        map.len(),
        Some((0x80, 15)),
        [None, Some(0xde), Some(0xdf)],
    );
    for (key, value) in js_ordered(map) {
        // The key is one level down as well.
        if depth >= MAX_DEPTH {
            return Err(too_deep());
        }
        write_text(out, key);
        write_value(out, value, depth + 1)?;
    }
    Ok(())
}

fn write_value(out: &mut Vec<u8>, value: &Value, depth: usize) -> Result<()> {
    if depth > MAX_DEPTH {
        return Err(too_deep());
    }
    match value {
        Value::Null => out.push(0xc0),
        Value::Bool(flag) => out.push(if *flag { 0xc3 } else { 0xc2 }),
        Value::Number(number) => write_number(out, number),
        Value::String(text) => write_text(out, text),
        Value::Array(items) => {
            write_length(
                out,
                items.len(),
                Some((0x90, 15)),
                [None, Some(0xdc), Some(0xdd)],
            );
            for item in items {
                write_value(out, item, depth + 1)?;
            }
        }
        Value::Object(map) => match marked_bytes(map) {
            Some(bytes) => {
                write_length(out, bytes.len(), None, [Some(0xc4), Some(0xc5), Some(0xc6)]);
                out.extend(bytes);
            }
            None => write_map(out, map, depth)?,
        },
    }
    Ok(())
}

/// `encodeMsgpack(value)`.
pub fn encode(value: &Value) -> Result<Vec<u8>> {
    let mut out = Vec::new();
    write_value(&mut out, value, 0)?;
    Ok(out)
}

/// Bytes still to be read.
struct Reader<'a> {
    rest: &'a [u8],
}

impl<'a> Reader<'a> {
    fn take(&mut self, count: usize) -> std::result::Result<&'a [u8], Malformed> {
        if count > self.rest.len() {
            return Err(Malformed);
        }
        let (taken, rest) = self.rest.split_at(count);
        self.rest = rest;
        Ok(taken)
    }

    /// A big-endian number of `count` bytes.
    fn uint(&mut self, count: usize) -> std::result::Result<u64, Malformed> {
        let bytes = self.take(count)?;
        Ok(bytes
            .iter()
            .fold(0, |sum, byte| (sum << 8) | u64::from(*byte)))
    }

    fn length(&mut self, count: usize) -> std::result::Result<usize, Malformed> {
        usize::try_from(self.uint(count)?).map_err(|_| Malformed)
    }

    /// `new TextDecoder("utf-8", { fatal: true })`, which drops a byte order
    /// mark at the start.
    fn text(&mut self, count: usize) -> std::result::Result<Value, Malformed> {
        let text = std::str::from_utf8(self.take(count)?).map_err(|_| Malformed)?;
        Ok(Value::from(text.strip_prefix('\u{feff}').unwrap_or(text)))
    }

    fn bytes(&mut self, count: usize) -> std::result::Result<Value, Malformed> {
        Ok(inline_bytes(self.take(count)?, "Uint8Array"))
    }
}

/// A double as JavaScript holds it; `null` for one that is no number.
fn double(value: f64) -> Value {
    if value.is_finite() {
        number_value(value)
    } else {
        Value::Null
    }
}

/// `String(key)` for a key that need not be a text.
fn key_text(key: Value) -> String {
    match key {
        Value::String(text) => text,
        Value::Object(map) => match marked_bytes(&map) {
            Some(bytes) => {
                let numbers: Vec<String> = bytes.iter().map(u8::to_string).collect();
                numbers.join(",")
            }
            None => js_coerce(&Value::Object(map)),
        },
        other => js_coerce(&other),
    }
}

fn read_items(
    reader: &mut Reader,
    count: usize,
    depth: usize,
) -> std::result::Result<Value, Malformed> {
    // Not reserved ahead: the count is the sender's word.
    let mut items = Vec::new();
    for _ in 0..count {
        items.push(read_value(reader, depth + 1)?);
    }
    Ok(Value::Array(items))
}

fn read_map(
    reader: &mut Reader,
    count: usize,
    depth: usize,
) -> std::result::Result<Value, Malformed> {
    let mut map = Map::new();
    for _ in 0..count {
        let key = key_text(read_value(reader, depth + 1)?);
        map.insert(key, read_value(reader, depth + 1)?);
    }
    Ok(Value::Object(map))
}

fn read_value(reader: &mut Reader, depth: usize) -> std::result::Result<Value, Malformed> {
    if depth > MAX_DEPTH {
        return Err(Malformed);
    }
    let tag = reader.take(1)?[0];
    Ok(match tag {
        0x00..=0x7f => Value::from(tag),
        0x80..=0x8f => read_map(reader, usize::from(tag & 0x0f), depth)?,
        0x90..=0x9f => read_items(reader, usize::from(tag & 0x0f), depth)?,
        0xa0..=0xbf => reader.text(usize::from(tag & 0x1f))?,
        0xc0 => Value::Null,
        0xc2 => Value::Bool(false),
        0xc3 => Value::Bool(true),
        0xc4..=0xc6 => {
            let count = reader.length(1 << (tag - 0xc4))?;
            reader.bytes(count)?
        }
        0xca => double(f64::from(f32::from_bits(reader.uint(4)? as u32))),
        0xcb => double(f64::from_bits(reader.uint(8)?)),
        0xcc..=0xce => Value::from(reader.uint(1 << (tag - 0xcc))?),
        0xcf => double(reader.uint(8)? as f64),
        0xd0 => Value::from(reader.uint(1)? as u8 as i8),
        0xd1 => Value::from(reader.uint(2)? as u16 as i16),
        0xd2 => Value::from(reader.uint(4)? as u32 as i32),
        0xd3 => double(reader.uint(8)? as i64 as f64),
        0xd9..=0xdb => {
            let count = reader.length(1 << (tag - 0xd9))?;
            reader.text(count)?
        }
        0xdc | 0xdd => {
            let count = reader.length(2 << (tag - 0xdc))?;
            read_items(reader, count, depth)?
        }
        0xde | 0xdf => {
            let count = reader.length(2 << (tag - 0xde))?;
            read_map(reader, count, depth)?
        }
        0xe0..=0xff => Value::from(tag as i8),
        _ => return Err(Malformed),
    })
}

/// `decodeMsgpack(bytes)`: one value and nothing after it.
pub fn decode(bytes: &[u8]) -> std::result::Result<Value, Malformed> {
    let mut reader = Reader { rest: bytes };
    let value = read_value(&mut reader, 0)?;
    if reader.rest.is_empty() {
        Ok(value)
    } else {
        Err(Malformed)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn hex_of(value: Value) -> String {
        hex::encode(encode(&value).expect("a value that is not too deep"))
    }

    /// Bytes the package's own `encodeMsgpack` wrote for the same values.
    #[test]
    fn numbers_take_the_shortest_form() {
        let numbers = json!([
            0,
            127,
            128,
            255,
            256,
            65535,
            65536,
            4294967295u32,
            4294967296u64,
            9007199254740991u64,
            9007199254740992u64,
            -1,
            -32,
            -33,
            -128,
            -129,
            -32768,
            -32769,
            -2147483648i64,
            -2147483649i64,
            0.5,
            1e21,
            5.0
        ]);
        let expected = "dc0017\
            007fcc80ccffcd0100cdffffce00010000ceffffffffcf0000000100000000\
            cf001fffffffffffffcb4340000000000000ffe0d0dfd080d1ff7fd18000\
            d2ffff7fffd280000000d3ffffffff7fffffffcb3fe0000000000000\
            cb444b1ae4d6e2ef5005";
        assert_eq!(hex_of(numbers), expected);
    }

    #[test]
    fn a_value_comes_back_as_it_went() {
        let value = json!({
            "type": "input_audio_buffer.append",
            "text": "é".repeat(40),
            "long": "x".repeat(70_000),
            "list": (0..20).collect::<Vec<u32>>(),
            "nested": { "a": [null, true, false, -5, 1.25], "": {} },
            "bytes": inline_bytes(&[1, 2, 255], "Uint8Array"),
        });
        assert_eq!(decode(&encode(&value).expect("shallow")), Ok(value));
    }

    #[test]
    fn a_key_is_read_as_text() {
        // {1: "a", nil: "b", bin[1, 2]: "c"}
        let bytes = [
            0x83, 0x01, 0xa1, b'a', 0xc0, 0xa1, b'b', 0xc4, 2, 1, 2, 0xa1, b'c',
        ];
        assert_eq!(
            decode(&bytes),
            Ok(json!({ "1": "a", "null": "b", "1,2": "c" }))
        );
    }

    #[test]
    fn what_is_no_message_is_refused() {
        for bytes in [
            &[][..],
            &[0xc1],
            &[0xa2, b'x'],
            &[0x01, 0x02],
            &[0xa1, 0xff],
            &[0xdd, 0xff, 0xff, 0xff, 0xff],
            &[0x91; 70],
        ] {
            assert_eq!(decode(bytes), Err(Malformed), "{bytes:?}");
        }
    }

    #[test]
    fn what_nests_too_deep_is_refused() {
        let nested = |levels: usize| (0..levels).fold(json!(1), |inner, _| json!([inner]));
        assert!(encode(&nested(64)).is_ok());
        let error = encode(&nested(65)).expect_err("65 levels");
        assert_eq!(error.message, "MessagePack nesting depth exceeded");
        assert_eq!(error.name.as_deref(), Some("RangeError"));
    }
}
