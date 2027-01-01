//! The memory a WebAssembly module shares with its host.
//!
//! The host writes JSON text (or raw bytes) into memory from
//! [`apicity_alloc`] and calls a function with its place. The function
//! returns the address of an answer block: four bytes of length
//! (little-endian), then that many bytes of JSON text. The host reads the
//! answer and gives the block back with [`apicity_free`]. No generated glue,
//! no imports: a module needs nothing from its host.

use serde_json::Value;

/// Hand `text` to the host as one block: its length in the first four
/// bytes (little-endian), then the text. The host owns the block until it
/// calls [`apicity_free`] with the block's whole size, `4 + length`.
fn give(text: String) -> *mut u8 {
    let mut block = Vec::with_capacity(4 + text.len());
    block.extend_from_slice(&(text.len() as u32).to_le_bytes());
    block.extend_from_slice(text.as_bytes());
    let mut block = block.into_boxed_slice();
    let ptr = block.as_mut_ptr();
    std::mem::forget(block);
    ptr
}

/// Hand a JSON answer to the host as one block.
pub fn give_json(value: Value) -> *mut u8 {
    give(value.to_string())
}

/// The bytes the host wrote at `ptr`.
///
/// # Safety
/// `ptr` must come from [`apicity_alloc`] with at least `len` bytes written.
pub unsafe fn bytes_at<'a>(ptr: *const u8, len: usize) -> &'a [u8] {
    if ptr.is_null() || len == 0 {
        return &[];
    }
    std::slice::from_raw_parts(ptr, len)
}

/// Reserve `len` bytes for the host to write an argument into.
#[no_mangle]
pub extern "C" fn apicity_alloc(len: usize) -> *mut u8 {
    let mut bytes = vec![0u8; len].into_boxed_slice();
    let ptr = bytes.as_mut_ptr();
    std::mem::forget(bytes);
    ptr
}

/// Give back memory from [`apicity_alloc`] or from a returned answer.
///
/// # Safety
/// `ptr` and `len` must describe exactly one such block, freed once.
#[no_mangle]
pub unsafe extern "C" fn apicity_free(ptr: *mut u8, len: usize) {
    if ptr.is_null() {
        return;
    }
    drop(Box::from_raw(std::ptr::slice_from_raw_parts_mut(ptr, len)));
}

/// The host's half of the bargain, for the tests of a module: write an
/// argument, read and free an answer.
pub mod host {
    use super::{apicity_alloc, apicity_free, bytes_at, Value};

    /// Copy `bytes` into the module's memory; its place and its length.
    pub fn write(bytes: &[u8]) -> (*mut u8, usize) {
        let ptr = apicity_alloc(bytes.len());
        // SAFETY: the block was reserved with exactly this many bytes.
        unsafe { std::ptr::copy_nonoverlapping(bytes.as_ptr(), ptr, bytes.len()) };
        (ptr, bytes.len())
    }

    /// Read an answer block and give it back.
    ///
    /// # Safety
    /// `block` must be an answer of this module that nobody freed yet.
    pub unsafe fn read(block: *mut u8) -> Value {
        let head: [u8; 4] = bytes_at(block, 4).try_into().expect("four bytes");
        let len = u32::from_le_bytes(head) as usize;
        let text = bytes_at(block.add(4), len);
        let value = serde_json::from_slice(text).expect("an answer is JSON");
        apicity_free(block, 4 + len);
        value
    }
}
