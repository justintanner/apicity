//! `JSON.parse` for the CLI: the runtime's reader, which refuses what V8
//! refuses in V8's words, with the numbers JavaScript would have made of it.

use serde_json::Value;

use crate::json_text::with_js_numbers;

/// `JSON.parse(text)`, or the message of the `SyntaxError` V8 raises.
///
/// The TypeScript CLI sends and hashes an integer beyond 2^53 as the double
/// it became, so this side has to as well; the runtime keeps every digit.
pub fn parse(text: &str) -> Result<Value, String> {
    apicity_core::v8_json::parse(text).map(with_js_numbers)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn numbers_are_the_ones_javascript_holds() {
        let value = parse("{\"id\":12345678901234567890}").unwrap();
        assert_eq!(
            apicity_core::json::stringify(&value),
            "{\"id\":12345678901234567000}"
        );
    }

    #[test]
    fn a_failure_is_worded_as_v8_words_it() {
        assert_eq!(
            parse("{\"cut\": ").unwrap_err(),
            "Unexpected end of JSON input"
        );
    }
}
