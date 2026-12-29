//! The clock, and dates as JavaScript prints them.

use std::time::{SystemTime, UNIX_EPOCH};

pub use apicity_cost::date::iso_string;

/// `Date.now()`: milliseconds since the epoch.
pub fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|elapsed| elapsed.as_millis() as i64)
        .unwrap_or(0)
}

/// The timestamp a saved file's name carries: the ISO string with `:` and
/// `.` replaced by `-`.
pub fn file_stamp(ms: i64) -> String {
    iso_string(ms).replace([':', '.'], "-")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_file_stamp_is_the_date_without_colons() {
        assert_eq!(file_stamp(1_767_323_045_678), "2026-01-02T03-04-05-678Z");
    }
}
