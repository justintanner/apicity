//! `JSON.parse`, with the error message V8 gives when it fails.
//!
//! Providers put the parser's own message inside theirs (`OpenAI request
//! failed: SyntaxError: …`), and the command line shows it for a body that is
//! not JSON, so text that does not parse has to be described in Node's words.
//! This is V8's JSON grammar walked the way V8 walks it
//! (`src/json/json-parser.cc`): the first thing it would report is what this
//! reports, at the same position.

use serde_json::Value;

/// How many code units of the source V8 quotes on each side of a bad token.
const CONTEXT: usize = 10;

/// A source shorter than this is quoted whole.
const MIN_LENGTH_FOR_CONTEXT: usize = CONTEXT * 2 + 1;

/// The whole sources V8 reports as themselves: what `String(value)` gives
/// for the values people pass to `JSON.parse` by mistake.
const SPECIAL_SOURCES: [&str; 4] = ["[object Object]", "undefined", "Infinity", "NaN"];

/// What V8 says a character is before it looks any further.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Token {
    String,
    Number,
    LeftBrace,
    RightBrace,
    LeftBracket,
    RightBracket,
    Colon,
    Comma,
    True,
    False,
    Null,
    Whitespace,
    Illegal,
    End,
}

fn token_of(unit: u16) -> Token {
    match unit {
        0x22 => Token::String,
        0x2d | 0x30..=0x39 => Token::Number,
        0x7b => Token::LeftBrace,
        0x7d => Token::RightBrace,
        0x5b => Token::LeftBracket,
        0x5d => Token::RightBracket,
        0x3a => Token::Colon,
        0x2c => Token::Comma,
        0x74 => Token::True,
        0x66 => Token::False,
        0x6e => Token::Null,
        0x20 | 0x09 | 0x0a | 0x0d => Token::Whitespace,
        _ => Token::Illegal,
    }
}

fn is_digit(unit: Option<u16>) -> bool {
    matches!(unit, Some(0x30..=0x39))
}

fn is_hex_digit(unit: Option<u16>) -> bool {
    matches!(unit, Some(0x30..=0x39 | 0x41..=0x46 | 0x61..=0x66))
}

/// The messages V8 formats with a position, line and column.
#[derive(Debug, Clone, Copy)]
enum Positioned {
    UnexpectedNumber,
    UnexpectedString,
    UnterminatedString,
    ExpectedPropNameOrRBrace,
    ExpectedCommaOrRBrack,
    ExpectedCommaOrRBrace,
    ExpectedColonAfterPropertyName,
    ExpectedDoubleQuotedPropertyName,
    ExponentPartMissingNumber,
    UnterminatedFractionalNumber,
    NoNumberAfterMinusSign,
    BadControlCharacter,
    BadUnicodeEscape,
    BadEscapedCharacter,
    UnexpectedNonWhiteSpaceCharacter,
}

impl Positioned {
    fn text(self) -> &'static str {
        match self {
            Positioned::UnexpectedNumber => "Unexpected number in JSON",
            Positioned::UnexpectedString => "Unexpected string in JSON",
            Positioned::UnterminatedString => "Unterminated string in JSON",
            Positioned::ExpectedPropNameOrRBrace => "Expected property name or '}' in JSON",
            Positioned::ExpectedCommaOrRBrack => "Expected ',' or ']' after array element in JSON",
            Positioned::ExpectedCommaOrRBrace => "Expected ',' or '}' after property value in JSON",
            Positioned::ExpectedColonAfterPropertyName => {
                "Expected ':' after property name in JSON"
            }
            Positioned::ExpectedDoubleQuotedPropertyName => {
                "Expected double-quoted property name in JSON"
            }
            Positioned::ExponentPartMissingNumber => "Exponent part is missing a number in JSON",
            Positioned::UnterminatedFractionalNumber => "Unterminated fractional number in JSON",
            Positioned::NoNumberAfterMinusSign => "No number after minus sign in JSON",
            Positioned::BadControlCharacter => "Bad control character in string literal in JSON",
            Positioned::BadUnicodeEscape => "Bad Unicode escape in JSON",
            Positioned::BadEscapedCharacter => "Bad escaped character in JSON",
            Positioned::UnexpectedNonWhiteSpaceCharacter => {
                "Unexpected non-whitespace character after JSON"
            }
        }
    }
}

struct Scanner<'a> {
    units: &'a [u16],
    cursor: usize,
}

type Scan = Result<(), String>;

/// What sits on the stack while a container's members are read.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Open {
    Object,
    Array,
}

impl Scanner<'_> {
    fn current(&self) -> Option<u16> {
        self.units.get(self.cursor).copied()
    }

    fn token(&self) -> Token {
        self.current().map(token_of).unwrap_or(Token::End)
    }

    fn skip_whitespace(&mut self) {
        while self.token() == Token::Whitespace {
            self.cursor += 1;
        }
    }

    /// Line and column of the cursor, both from 1. `\r\n` is one break.
    fn location(&self) -> (usize, usize) {
        let mut line = 1;
        let mut last_break = 0;
        let mut index = 0;
        while index < self.cursor {
            let unit = self.units[index];
            if unit == 0x0d && index + 1 < self.cursor && self.units[index + 1] == 0x0a {
                index += 1;
            }
            if self.units[index] == 0x0d || self.units[index] == 0x0a {
                line += 1;
                last_break = index + 1;
            }
            index += 1;
        }
        (line, 1 + self.cursor - last_break)
    }

    fn positioned(&self, message: Positioned) -> String {
        let (line, column) = self.location();
        format!(
            "{} at position {} (line {line} column {column})",
            message.text(),
            self.cursor
        )
    }

    fn fail<T>(&self, message: Positioned) -> Result<T, String> {
        Err(self.positioned(message))
    }

    fn source_text(&self, start: usize, end: usize) -> String {
        String::from_utf16_lossy(&self.units[start..end])
    }

    /// `Unexpected token 'x', …"context"… is not valid JSON`.
    fn unexpected_token(&self) -> String {
        let length = self.units.len();
        let whole = self.source_text(0, length);
        if SPECIAL_SOURCES.contains(&whole.as_str()) {
            return format!("\"{whole}\" is not valid JSON");
        }
        let position = self.cursor;
        let token = self.source_text(position, position + 1);
        if length < MIN_LENGTH_FOR_CONTEXT {
            return format!("Unexpected token '{token}', \"{whole}\" is not valid JSON");
        }
        if position < CONTEXT {
            let context = self.source_text(0, position + CONTEXT);
            return format!("Unexpected token '{token}', \"{context}\"... is not valid JSON");
        }
        if position < length - CONTEXT {
            let context = self.source_text(position - CONTEXT, position + CONTEXT);
            return format!("Unexpected token '{token}', ...\"{context}\"... is not valid JSON");
        }
        let context = self.source_text(position - CONTEXT, length);
        format!("Unexpected token '{token}', ...\"{context}\" is not valid JSON")
    }

    /// The message for whatever sits under the cursor where it may not.
    fn unexpected(&self) -> String {
        match self.token() {
            Token::End => "Unexpected end of JSON input".to_string(),
            Token::Number => self.positioned(Positioned::UnexpectedNumber),
            Token::String => self.positioned(Positioned::UnexpectedString),
            _ => self.unexpected_token(),
        }
    }

    /// The rest of a string, the cursor just past its opening quote.
    fn scan_string(&mut self) -> Scan {
        loop {
            let Some(unit) = self.current() else {
                return self.fail(Positioned::UnterminatedString);
            };
            match unit {
                0x22 => {
                    self.cursor += 1;
                    return Ok(());
                }
                0x5c => self.scan_escape()?,
                0x00..=0x1f => return self.fail(Positioned::BadControlCharacter),
                _ => self.cursor += 1,
            }
        }
    }

    /// One escape, the cursor on its backslash.
    fn scan_escape(&mut self) -> Scan {
        self.cursor += 1;
        let Some(unit) = self.current() else {
            return Err(self.unexpected());
        };
        if unit > 0xff {
            return Err(self.unexpected());
        }
        match unit {
            0x22 | 0x5c | 0x2f | 0x62 | 0x66 | 0x6e | 0x72 | 0x74 => {
                self.cursor += 1;
                Ok(())
            }
            0x75 => {
                for _ in 0..4 {
                    self.cursor += 1;
                    if !is_hex_digit(self.current()) {
                        return self.fail(Positioned::BadUnicodeEscape);
                    }
                }
                self.cursor += 1;
                Ok(())
            }
            _ => self.fail(Positioned::BadEscapedCharacter),
        }
    }

    fn skip_digits(&mut self) {
        while is_digit(self.current()) {
            self.cursor += 1;
        }
    }

    /// A number, the cursor on its first character.
    fn scan_number(&mut self) -> Scan {
        let negative = self.current() == Some(0x2d);
        if negative {
            self.cursor += 1;
        }
        if self.current() == Some(0x30) {
            self.cursor += 1;
            if is_digit(self.current()) {
                return self.fail(Positioned::UnexpectedNumber);
            }
        } else {
            if !is_digit(self.current()) {
                return self.fail(Positioned::NoNumberAfterMinusSign);
            }
            self.skip_digits();
        }
        if self.current() == Some(0x2e) {
            self.cursor += 1;
            if !is_digit(self.current()) {
                return self.fail(Positioned::UnterminatedFractionalNumber);
            }
            self.skip_digits();
        }
        if matches!(self.current(), Some(0x65 | 0x45)) {
            self.cursor += 1;
            if matches!(self.current(), Some(0x2b | 0x2d)) {
                self.cursor += 1;
            }
            if !is_digit(self.current()) {
                return self.fail(Positioned::ExponentPartMissingNumber);
            }
            self.skip_digits();
        }
        Ok(())
    }

    /// `true`, `false` or `null`, the cursor on its first letter.
    fn scan_literal(&mut self, literal: &str) -> Scan {
        self.cursor += 1;
        for expected in literal.encode_utf16().skip(1) {
            match self.current() {
                None => return Err("Unexpected end of JSON input".to_string()),
                Some(unit) if unit == expected => self.cursor += 1,
                Some(_) => return Err(self.unexpected()),
            }
        }
        Ok(())
    }

    /// After `{` or a `,` inside an object: a quoted key and its colon.
    fn scan_key(&mut self, missing: Positioned) -> Scan {
        self.skip_whitespace();
        if self.token() != Token::String {
            return self.fail(missing);
        }
        self.cursor += 1;
        self.scan_string()?;
        self.skip_whitespace();
        if self.token() != Token::Colon {
            return self.fail(Positioned::ExpectedColonAfterPropertyName);
        }
        self.cursor += 1;
        Ok(())
    }

    /// Read up to the end of one scalar or empty container, opening every
    /// container met on the way. Returns once a value is complete.
    fn produce_value(&mut self, stack: &mut Vec<Open>) -> Scan {
        loop {
            self.skip_whitespace();
            match self.token() {
                Token::String => {
                    self.cursor += 1;
                    return self.scan_string();
                }
                Token::Number => return self.scan_number(),
                Token::LeftBrace => {
                    self.cursor += 1;
                    self.skip_whitespace();
                    if self.token() == Token::RightBrace {
                        self.cursor += 1;
                        return Ok(());
                    }
                    stack.push(Open::Object);
                    self.scan_key(Positioned::ExpectedPropNameOrRBrace)?;
                }
                Token::LeftBracket => {
                    self.cursor += 1;
                    self.skip_whitespace();
                    if self.token() == Token::RightBracket {
                        self.cursor += 1;
                        return Ok(());
                    }
                    stack.push(Open::Array);
                }
                Token::True => return self.scan_literal("true"),
                Token::False => return self.scan_literal("false"),
                Token::Null => return self.scan_literal("null"),
                _ => return Err(self.unexpected()),
            }
        }
    }

    /// A value just ended: close every container it completes. Returns
    /// `true` when another value has to be read, `false` at the top.
    fn consume_value(&mut self, stack: &mut Vec<Open>) -> Result<bool, String> {
        loop {
            let Some(open) = stack.last().copied() else {
                return Ok(false);
            };
            self.skip_whitespace();
            if self.token() == Token::Comma {
                self.cursor += 1;
                if open == Open::Object {
                    self.scan_key(Positioned::ExpectedDoubleQuotedPropertyName)?;
                }
                return Ok(true);
            }
            let (closer, missing) = match open {
                Open::Object => (Token::RightBrace, Positioned::ExpectedCommaOrRBrace),
                Open::Array => (Token::RightBracket, Positioned::ExpectedCommaOrRBrack),
            };
            if self.token() != closer {
                return self.fail(missing);
            }
            self.cursor += 1;
            stack.pop();
        }
    }

    fn scan_document(&mut self) -> Scan {
        let mut stack: Vec<Open> = Vec::new();
        loop {
            self.produce_value(&mut stack)?;
            if !self.consume_value(&mut stack)? {
                break;
            }
        }
        self.skip_whitespace();
        if self.token() != Token::End {
            return self.fail(Positioned::UnexpectedNonWhiteSpaceCharacter);
        }
        Ok(())
    }
}

/// Why `text` is not JSON, in V8's words; `None` when it is.
pub fn parse_error(text: &str) -> Option<String> {
    let units: Vec<u16> = text.encode_utf16().collect();
    let mut scanner = Scanner {
        units: &units,
        cursor: 0,
    };
    scanner.scan_document().err()
}

/// Is this unit a high surrogate, or a low one?
fn is_high_surrogate(unit: u16) -> bool {
    (0xd800..0xdc00).contains(&unit)
}

fn is_low_surrogate(unit: u16) -> bool {
    (0xdc00..0xe000).contains(&unit)
}

/// The code unit of a `\uXXXX` escape at the start of `text`.
fn escaped_unit(text: &str) -> Option<u16> {
    let digits = text.strip_prefix("\\u")?.get(..4)?;
    u16::from_str_radix(digits, 16).ok()
}

/// The length of the escape at the start of `text`, and what stands for it
/// in text `serde_json` reads: a surrogate without its other half has no
/// place in a Rust string and becomes U+FFFD.
fn readable_escape(text: &str) -> (usize, &str) {
    let pair = escaped_unit(text).map(|first| (first, text.get(6..).and_then(escaped_unit)));
    match pair {
        Some((first, Some(second))) if is_high_surrogate(first) && is_low_surrogate(second) => {
            (12, &text[..12])
        }
        Some((first, _)) if is_high_surrogate(first) || is_low_surrogate(first) => (6, "\\ufffd"),
        Some(_) => (6, &text[..6]),
        None => (2, &text[..2]),
    }
}

/// The length of the number at the start of `text`, when there is one.
fn number_length(text: &str) -> usize {
    text.bytes()
        .take_while(|byte| {
            byte.is_ascii_digit() || matches!(byte, b'-' | b'+' | b'.' | b'e' | b'E')
        })
        .count()
}

/// Valid JSON text without the two things `serde_json` refuses and V8 takes:
/// a number beyond a double's range, which JavaScript reads as `Infinity`
/// and prints as `null`, and half of a surrogate pair.
pub fn readable(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut rest = text;
    let mut in_string = false;
    while let Some(first) = rest.chars().next() {
        let starts_number = !in_string && (first == '-' || first.is_ascii_digit());
        let (length, shown) = if in_string && first == '\\' {
            readable_escape(rest)
        } else if starts_number {
            let length = number_length(rest);
            let infinite = rest[..length].parse::<f64>().is_ok_and(f64::is_infinite);
            (length, if infinite { "null" } else { &rest[..length] })
        } else {
            in_string ^= first == '"';
            (first.len_utf8(), &rest[..first.len_utf8()])
        };
        out.push_str(shown);
        rest = &rest[length..];
    }
    out
}

/// `JSON.parse(text)`, or the message of the `SyntaxError` V8 raises.
///
/// An integer beyond 2^53 keeps every digit here, where JavaScript rounds it.
pub fn parse(text: &str) -> Result<Value, String> {
    if let Ok(value) = serde_json::from_str(text) {
        return Ok(value);
    }
    match parse_error(text) {
        Some(message) => Err(message),
        None => serde_json::from_str(&readable(text)).map_err(|error| error.to_string()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn message(text: &str) -> String {
        parse_error(text).unwrap_or_else(|| "<valid>".to_string())
    }

    #[test]
    fn structural_errors_carry_position_line_and_column() {
        assert_eq!(message(""), "Unexpected end of JSON input");
        assert_eq!(
            message("{"),
            "Expected property name or '}' in JSON at position 1 (line 1 column 2)"
        );
        assert_eq!(
            message("[1"),
            "Expected ',' or ']' after array element in JSON at position 2 (line 1 column 3)"
        );
        assert_eq!(
            message("{\"a\":1,}"),
            "Expected double-quoted property name in JSON at position 7 (line 1 column 8)"
        );
        assert_eq!(
            message("\n\n{\"a\":\n1,,}"),
            "Expected double-quoted property name in JSON at position 10 (line 4 column 3)"
        );
        assert_eq!(
            message("1 2"),
            "Unexpected non-whitespace character after JSON at position 2 (line 1 column 3)"
        );
    }

    #[test]
    fn a_bad_token_is_quoted_with_its_context() {
        assert_eq!(
            message("[1,]"),
            "Unexpected token ']', \"[1,]\" is not valid JSON"
        );
        assert_eq!(message("undefined"), "\"undefined\" is not valid JSON");
        assert_eq!(
            message("{\"key\": \"value\", \"broken\": nope, \"more\": 1}"),
            "Unexpected token 'o', ...\"broken\": nope, \"more\"... is not valid JSON"
        );
        assert_eq!(
            message("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaab"),
            "Unexpected token 'a', \"aaaaaaaaaa\"... is not valid JSON"
        );
        assert_eq!(
            message("[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,x]"),
            "Unexpected token 'x', ...\",17,18,19,x]\" is not valid JSON"
        );
    }

    #[test]
    fn numbers_and_strings_report_what_v8_reports() {
        assert_eq!(
            message("-"),
            "No number after minus sign in JSON at position 1 (line 1 column 2)"
        );
        assert_eq!(
            message("01"),
            "Unexpected number in JSON at position 1 (line 1 column 2)"
        );
        assert_eq!(
            message("1."),
            "Unterminated fractional number in JSON at position 2 (line 1 column 3)"
        );
        assert_eq!(
            message("1e+"),
            "Exponent part is missing a number in JSON at position 3 (line 1 column 4)"
        );
        assert_eq!(
            message("\"abc"),
            "Unterminated string in JSON at position 4 (line 1 column 5)"
        );
        assert_eq!(
            message("\"\\u12G4\""),
            "Bad Unicode escape in JSON at position 5 (line 1 column 6)"
        );
        assert_eq!(message("\"\\"), "Unexpected end of JSON input");
        assert_eq!(message("tru"), "Unexpected end of JSON input");
    }

    #[test]
    fn valid_documents_parse_with_every_digit() {
        assert_eq!(message("{\"a\":[1,2,{\"b\":null}]}"), "<valid>");
        let value = parse("{\"id\":12345678901234567890}").unwrap();
        assert_eq!(value, serde_json::json!({"id": 12345678901234567890u64}));
    }

    #[test]
    fn what_serde_refuses_and_v8_takes_is_read() {
        assert_eq!(
            parse("[1e400, -1E999, 1e-400]").unwrap(),
            serde_json::json!([null, null, 0.0])
        );
        assert_eq!(
            parse(r#"{"1e400":"1e400 \ud83d\ude00 \ud83d \ude00x"}"#).unwrap(),
            serde_json::json!({"1e400": "1e400 \u{1f600} \u{fffd} \u{fffd}x"})
        );
        assert_eq!(readable(r#"{"a\\":"\"-1"}"#), r#"{"a\\":"\"-1"}"#);
    }
}
