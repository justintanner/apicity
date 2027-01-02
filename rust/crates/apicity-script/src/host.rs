//! EXPERIMENT (ac-1see66), only with the feature `host`: the two things a
//! JavaScript host has already, regular expressions and `new URL`, asked of
//! it and not carried. The host answers with a block as `apicity-abi` lays
//! one out: four bytes of length, then JSON text; 0 is "no".

use serde::de::DeserializeOwned;

#[link(wasm_import_module = "host")]
extern "C" {
    fn url(text: *const u8, len: usize) -> *mut u8;
    fn regex(source: *const u8, len: usize, flags: *const u8, flags_len: usize) -> u32;
    #[cfg(not(feature = "code"))]
    fn run(asked: *const u8, len: usize) -> *mut u8;
    fn exec(regex: u32, text: *const u8, len: usize, from: usize) -> *mut u8;
}

fn read<T: DeserializeOwned>(block: *mut u8) -> Option<T> {
    if block.is_null() {
        return None;
    }
    // SAFETY: the host wrote the block into memory of `apicity_alloc`.
    unsafe {
        let len = u32::from_le_bytes(*block.cast::<[u8; 4]>()) as usize;
        let bytes = Box::from_raw(std::ptr::slice_from_raw_parts_mut(block, 4 + len));
        serde_json::from_slice(&bytes[4..]).ok()
    }
}

/// `new URL(text)`: href, origin, protocol, username, password, host,
/// hostname, port, pathname, search and hash; `None` when it throws.
pub fn url_parts(text: &str) -> Option<Vec<String>> {
    // SAFETY: the host only reads the text.
    read(unsafe { url(text.as_ptr(), text.len()) })
}

/// A stub for measuring: what a host that runs the functions would answer.
#[cfg(not(feature = "code"))]
pub fn ask(text: &str) -> Result<crate::value::Value, String> {
    // SAFETY: the host only reads the text.
    let answer: Option<serde_json::Value> = read(unsafe { run(text.as_ptr(), text.len()) });
    answer
        .map(|value| crate::value::from_json(&value))
        .ok_or_else(|| "thrown".to_string())
}

pub type Span = Option<(usize, usize)>;

#[derive(Debug)]
pub struct Regex {
    pub source: String,
    pub flags: String,
    handle: u32,
}

impl Regex {
    pub fn new(source: &str, flags: &str) -> Result<Self, String> {
        // SAFETY: the host only reads the texts.
        let handle = unsafe { regex(source.as_ptr(), source.len(), flags.as_ptr(), flags.len()) };
        if handle == 0 {
            return Err(format!("unsupported regular expression /{source}/{flags}"));
        }
        let (source, flags) = (source.to_string(), flags.to_string());
        Ok(Self { source, flags, handle })
    }

    fn first_from(&self, text: &str, from: usize) -> Option<Vec<Span>> {
        // SAFETY: the host only reads the text.
        read(unsafe { exec(self.handle, text.as_ptr(), text.len(), from) })
    }

    pub fn exec(&self, text: &[char]) -> Option<Vec<Span>> {
        self.first_from(&text.iter().collect::<String>(), 0)
    }

    pub fn is_global(&self) -> bool {
        self.flags.contains('g')
    }

    pub fn all(&self, text: &[char]) -> Vec<Vec<Span>> {
        let whole: String = text.iter().collect();
        let mut found: Vec<Vec<Span>> = Vec::new();
        let mut from = 0;
        while from <= text.len() {
            let Some(spans) = self.first_from(&whole, from) else {
                break;
            };
            let (start, end) = spans[0].unwrap_or((from, from));
            from = if end == start { end + 1 } else { end };
            found.push(spans);
        }
        found
    }

    pub fn test(&self, text: &str) -> bool {
        self.first_from(text, 0).is_some()
    }
}
