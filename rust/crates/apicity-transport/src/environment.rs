//! The clock and the random bytes a call may need.

use std::time::{SystemTime, UNIX_EPOCH};

use apicity_core::Context;

/// Milliseconds since the epoch.
pub(crate) fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|elapsed| elapsed.as_millis() as i64)
        .unwrap_or(0)
}

/// Give a context the clock and random bytes a signing driver reads, unless
/// the caller pinned them.
pub fn with_environment(mut context: Context) -> Context {
    if context.now_ms.is_none() {
        context.now_ms = Some(now_ms());
    }
    if context.entropy.is_empty() {
        let mut bytes = vec![0u8; 256];
        if getrandom::getrandom(&mut bytes).is_ok() {
            context.entropy = bytes;
        }
    }
    context
}
