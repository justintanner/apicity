//! The MessagePack tests of fal's transcription socket
//! (`tests/functional/fal-mai-transcribe-2-streaming-realtime-transport.test.ts`).

use apicity_core::session::msgpack::{decode, encode, Malformed};
use base64::Engine;
use serde_json::{json, Map, Value};
use sha2::{Digest, Sha256};

fn hex_of(value: &Value) -> String {
    hex::encode(encode(value).expect("a value that is not too deep"))
}

/// What a `Uint8Array` is among values.
fn bytes(bytes: &[u8]) -> Value {
    json!({"$bytes": {
        "as": "Uint8Array",
        "size": bytes.len(),
        "sha256": hex::encode(Sha256::digest(bytes)),
        "base64": base64::engine::general_purpose::STANDARD.encode(bytes),
    }})
}

/// Each value of the test's sample, and the bytes the package's own
/// `encodeMsgpack` wrote for it.
fn sample() -> Vec<(&'static str, Value, String)> {
    let counted = (0..20).map(|n| (format!("k{n}"), json!(n)));
    let counted_bytes: String = (0..20)
        .map(|n| {
            let key = format!("k{n}");
            format!("a{}{}{n:02x}", key.len(), hex::encode(key))
        })
        .collect();
    let plain = |name, value, written: &str| (name, value, written.to_string());
    vec![
        plain("nil", json!(null), "c0"),
        plain("yes", json!(true), "c3"),
        plain("no", json!(false), "c2"),
        plain("zero", json!(0), "00"),
        plain("posFix", json!(127), "7f"),
        plain("u8", json!(200), "ccc8"),
        plain("u16", json!(40_000), "cd9c40"),
        plain("u32", json!(3_000_000_000_u32), "ceb2d05e00"),
        plain(
            "u64",
            json!(9_007_199_254_740_991_u64),
            "cf001fffffffffffff",
        ),
        plain("negFix", json!(-32), "e0"),
        plain("i8", json!(-100), "d09c"),
        plain("i16", json!(-20_000), "d1b1e0"),
        plain("i32", json!(-1_000_000_000), "d2c4653600"),
        plain(
            "i64",
            json!(-9_007_199_254_740_991_i64),
            "d3ffe0000000000001",
        ),
        plain("flt", json!(std::f64::consts::PI), "cb400921fb54442d18"),
        plain("fixStr", json!("short"), "a573686f7274"),
        (
            "str8",
            json!("a".repeat(120)),
            format!("d978{}", "61".repeat(120)),
        ),
        (
            "str16",
            json!("b".repeat(400)),
            format!("da0190{}", "62".repeat(400)),
        ),
        plain(
            "utf8",
            json!("日本語 🎙️ café"),
            "b7e697a5e69cace8aa9e20f09f8e99efb88f20636166c3a9",
        ),
        plain("bin8", bytes(&[1, 2, 3, 255]), "c404010203ff"),
        (
            "bin16",
            bytes(&[0xab; 300]),
            format!("c5012c{}", "ab".repeat(300)),
        ),
        plain(
            "arr",
            json!([1, "two", {"three": [true, false, null]}]),
            "9301a374776f81a5746872656593c3c2c0",
        ),
        plain(
            "arr16",
            (0..20).collect(),
            "dc0014000102030405060708090a0b0c0d0e0f10111213",
        ),
        (
            "bigMap",
            counted.collect(),
            format!("de0014{counted_bytes}"),
        ),
    ]
}

/// The test also has a key whose value is `undefined`, which it expects to be
/// left out. A `Value` cannot hold one, so there is nothing to leave out.
#[test]
fn every_kind_of_value_goes_there_and_back() {
    let mut whole = Map::new();
    let mut written = "de0018".to_string();
    for (name, value, bytes) in sample() {
        assert_eq!(hex_of(&value), bytes, "{name}");
        written += &hex_of(&json!(name));
        written += &bytes;
        whole.insert(name.to_string(), value);
    }
    let whole = Value::Object(whole);
    assert_eq!(hex_of(&whole), written);
    let read = decode(&encode(&whole).expect("shallow")).expect("a message");
    assert_eq!(read, whole);
    assert_eq!(read.get("omitted"), None);
}

#[test]
fn a_float32_is_read_and_proto_is_a_key_like_another() {
    assert_eq!(decode(&[0xca, 0x3f, 0xc0, 0x00, 0x00]), Ok(json!(1.5)));
    let value = json!({"__proto__": {"polluted": true}});
    assert_eq!(
        hex_of(&value),
        "81a95f5f70726f746f5f5f81a8706f6c6c75746564c3"
    );
    let read = decode(&encode(&value).expect("shallow")).expect("a message");
    assert_eq!(read, value);
    assert_eq!(read.get("polluted"), None);
}

/// The package words the four differently, and its socket throws the words
/// away: either way the caller is told "Invalid realtime event".
#[test]
fn what_is_cut_short_runs_on_has_no_kind_or_nests_too_deep_is_refused() {
    let nested = |levels: usize| [vec![0x91; levels], vec![0x01]].concat();
    for (refused, control) in [
        (vec![0xd9, 0x05, 0x61], vec![0xd9, 0x01, 0x61]),
        (vec![0x01, 0x02], vec![0x01]),
        (vec![0xc1], vec![0xc0]),
        (vec![0x91; 80], nested(64)),
        (nested(65), nested(64)),
    ] {
        assert_eq!(decode(&refused), Err(Malformed), "{refused:02x?}");
        assert!(decode(&control).is_ok(), "{control:02x?}");
    }
}
