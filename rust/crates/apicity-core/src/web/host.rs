//! Host parsing as the WHATWG URL Standard defines it for `http(s)` URLs.
//!
//! Callers' text ends up in a host in several places: the configured
//! endpoint, and for S3 `url.hostname = "<bucket>.<host>"`. What the
//! JavaScript `URL` makes of that text decides where the request goes (a
//! bucket name the setter rejects leaves the host alone), so the rules are
//! reproduced here: percent-decoding, lower-casing, the forbidden code
//! points, and the IPv4 and IPv6 forms. A name that is not all ASCII, or has
//! a label in punycode, goes through the `url` crate, which has the IDNA
//! tables.

use crate::encode::percent_decode;

/// True for a "forbidden domain code point" of the URL Standard.
fn is_forbidden_in_domain(ch: char) -> bool {
    ch <= '\u{20}'
        || matches!(
            ch,
            '#' | '/' | ':' | '<' | '>' | '?' | '@' | '[' | '\\' | ']' | '^' | '|' | '%' | '\u{7f}'
        )
}

/// One IPv4 part as a number: decimal, `0x` hexadecimal or `0` octal.
/// `None` is a failure; a value too large for 64 bits saturates.
fn parse_ipv4_number(part: &str) -> Option<u64> {
    if part.is_empty() {
        return None;
    }
    let bytes = part.as_bytes();
    let (digits, radix) = if bytes.len() >= 2 && bytes[0] == b'0' && matches!(bytes[1], b'x' | b'X')
    {
        (&part[2..], 16)
    } else if bytes.len() >= 2 && bytes[0] == b'0' {
        (&part[1..], 8)
    } else {
        (part, 10)
    };
    if digits.is_empty() {
        return Some(0);
    }
    let mut value: u64 = 0;
    for ch in digits.chars() {
        let digit = u64::from(ch.to_digit(radix)?);
        value = value.saturating_mul(u64::from(radix)).saturating_add(digit);
    }
    Some(value)
}

/// The `.`-separated parts with one trailing empty part dropped, as both the
/// "ends in a number" check and the IPv4 parser want them.
fn dotted_parts(domain: &str) -> Vec<&str> {
    let mut parts: Vec<&str> = domain.split('.').collect();
    if parts.len() > 1 && parts.last() == Some(&"") {
        parts.pop();
    }
    parts
}

/// The URL Standard's "ends in a number" check: such a host must be IPv4.
fn ends_in_number(domain: &str) -> bool {
    let parts = dotted_parts(domain);
    let Some(last) = parts.last() else {
        return false;
    };
    if last.is_empty() {
        return false;
    }
    if last.bytes().all(|byte| byte.is_ascii_digit()) {
        return true;
    }
    parse_ipv4_number(last).is_some()
}

/// The IPv4 parser: up to four numbers, the last filling what is left.
fn parse_ipv4(domain: &str) -> Option<u32> {
    let parts = dotted_parts(domain);
    if parts.len() > 4 {
        return None;
    }
    let numbers: Vec<u64> = parts
        .iter()
        .map(|part| parse_ipv4_number(part))
        .collect::<Option<Vec<u64>>>()?;
    let (last, leading) = numbers.split_last()?;
    if leading.iter().any(|number| *number > 255) {
        return None;
    }
    if *last >= 256u64.pow(5 - numbers.len() as u32) {
        return None;
    }
    let mut address = *last;
    for (index, number) in leading.iter().enumerate() {
        address += number * 256u64.pow(3 - index as u32);
    }
    Some(address as u32)
}

fn serialize_ipv4(address: u32) -> String {
    let [a, b, c, d] = address.to_be_bytes();
    format!("{a}.{b}.{c}.{d}")
}

/// The eight 16-bit pieces of an IPv6 address.
type Ipv6 = [u16; 8];

/// A cursor over the characters of an IPv6 literal.
struct Cursor<'a> {
    chars: &'a [char],
    at: usize,
}

impl Cursor<'_> {
    fn peek(&self) -> Option<char> {
        self.chars.get(self.at).copied()
    }

    fn peek_next(&self) -> Option<char> {
        self.chars.get(self.at + 1).copied()
    }
}

/// Up to four hexadecimal digits: their value and how many were read.
fn read_hex_piece(cursor: &mut Cursor) -> (u16, usize) {
    let mut value: u16 = 0;
    let mut length = 0;
    while length < 4 {
        let Some(digit) = cursor.peek().and_then(|ch| ch.to_digit(16)) else {
            break;
        };
        value = value * 0x10 + digit as u16;
        cursor.at += 1;
        length += 1;
    }
    (value, length)
}

/// One decimal part of an embedded IPv4 address: no leading zero, at most 255.
fn read_ipv4_piece(cursor: &mut Cursor) -> Option<u16> {
    let mut piece: Option<u16> = None;
    while let Some(digit) = cursor.peek().and_then(|ch| ch.to_digit(10)) {
        let next = match piece {
            None => digit as u16,
            Some(0) => return None,
            Some(value) => value * 10 + digit as u16,
        };
        if next > 255 {
            return None;
        }
        piece = Some(next);
        cursor.at += 1;
    }
    piece
}

/// The dotted IPv4 tail of an IPv6 literal, written into two pieces.
fn read_embedded_ipv4(
    cursor: &mut Cursor,
    address: &mut Ipv6,
    piece_index: &mut usize,
) -> Option<()> {
    if *piece_index > 6 {
        return None;
    }
    let mut numbers_seen = 0;
    while cursor.peek().is_some() {
        if numbers_seen > 0 {
            if cursor.peek() != Some('.') || numbers_seen >= 4 {
                return None;
            }
            cursor.at += 1;
        }
        let piece = read_ipv4_piece(cursor)?;
        address[*piece_index] = address[*piece_index] * 0x100 + piece;
        numbers_seen += 1;
        if numbers_seen == 2 || numbers_seen == 4 {
            *piece_index += 1;
        }
    }
    (numbers_seen == 4).then_some(())
}

/// Move the pieces read after `::` to the end of the address.
fn expand_compression(address: &mut Ipv6, compress: usize, piece_index: usize) {
    let mut swaps = piece_index - compress;
    let mut index = 7;
    while index != 0 && swaps > 0 {
        address.swap(index, compress + swaps - 1);
        index -= 1;
        swaps -= 1;
    }
}

/// The IPv6 parser of the URL Standard, for the text between the brackets.
fn parse_ipv6(input: &str) -> Option<Ipv6> {
    let chars: Vec<char> = input.chars().collect();
    let mut cursor = Cursor {
        chars: &chars,
        at: 0,
    };
    let mut address: Ipv6 = [0; 8];
    let mut piece_index = 0;
    let mut compress: Option<usize> = None;
    if cursor.peek() == Some(':') {
        if cursor.peek_next() != Some(':') {
            return None;
        }
        cursor.at += 2;
        piece_index += 1;
        compress = Some(piece_index);
    }
    while cursor.peek().is_some() {
        if piece_index == 8 {
            return None;
        }
        if cursor.peek() == Some(':') {
            if compress.is_some() {
                return None;
            }
            cursor.at += 1;
            piece_index += 1;
            compress = Some(piece_index);
            continue;
        }
        let (value, length) = read_hex_piece(&mut cursor);
        match cursor.peek() {
            Some('.') => {
                if length == 0 {
                    return None;
                }
                cursor.at -= length;
                read_embedded_ipv4(&mut cursor, &mut address, &mut piece_index)?;
                break;
            }
            Some(':') => {
                cursor.at += 1;
                cursor.peek()?;
            }
            Some(_) => return None,
            None => {}
        }
        address[piece_index] = value;
        piece_index += 1;
    }
    match compress {
        Some(compress) => expand_compression(&mut address, compress, piece_index),
        None if piece_index != 8 => return None,
        None => {}
    }
    Some(address)
}

/// Where the first longest run of two or more zero pieces starts.
fn compression_start(address: &Ipv6) -> Option<usize> {
    let mut best: Option<(usize, usize)> = None;
    let mut index = 0;
    while index < 8 {
        if address[index] != 0 {
            index += 1;
            continue;
        }
        let start = index;
        while index < 8 && address[index] == 0 {
            index += 1;
        }
        let length = index - start;
        if length > 1 && best.is_none_or(|(_, longest)| length > longest) {
            best = Some((start, length));
        }
    }
    best.map(|(start, _)| start)
}

fn serialize_ipv6(address: &Ipv6) -> String {
    let compress = compression_start(address);
    let mut out = String::new();
    let mut ignore_zeros = false;
    for (index, piece) in address.iter().enumerate() {
        if ignore_zeros && *piece == 0 {
            continue;
        }
        ignore_zeros = false;
        if compress == Some(index) {
            out.push_str(if index == 0 { "::" } else { ":" });
            ignore_zeros = true;
            continue;
        }
        out.push_str(&format!("{piece:x}"));
        if index != 7 {
            out.push(':');
        }
    }
    out
}

/// A bracketed IPv6 literal, serialized back with its brackets.
fn parse_bracketed(input: &str) -> Option<String> {
    let inner = input.strip_prefix('[')?.strip_suffix(']')?;
    Some(format!("[{}]", serialize_ipv6(&parse_ipv6(inner)?)))
}

/// Whether a label of `domain` is in punycode, or says it is.
fn has_punycode(domain: &str) -> bool {
    let is_punycode = |label: &str| {
        let start = label.as_bytes().get(..4);
        start.is_some_and(|start| start.eq_ignore_ascii_case(b"xn--"))
    };
    domain.split('.').any(is_punycode)
}

/// The host of an `http(s)` URL, serialized the way `url.hostname` reads
/// back; `None` when the URL Standard rejects it.
pub fn parse_host(input: &str) -> Option<String> {
    if input.starts_with('[') {
        return parse_bracketed(input);
    }
    let decoded = percent_decode(input);
    // Bytes that are no UTF-8, or the character that stands for them: no
    // host name may hold it.
    if decoded.contains(char::REPLACEMENT_CHARACTER) {
        return None;
    }
    if !decoded.is_ascii() || has_punycode(&decoded) {
        return url::Host::parse(input).ok().map(|host| host.to_string());
    }
    let domain = decoded.to_ascii_lowercase();
    if domain.is_empty() || domain.chars().any(is_forbidden_in_domain) {
        return None;
    }
    if ends_in_number(&domain) {
        return parse_ipv4(&domain).map(serialize_ipv4);
    }
    Some(domain)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Each expectation is what Node 22 prints for
    /// `u = new URL("https://x/"); u.hostname = input; u.hostname`,
    /// `None` where the setter left `x` in place.
    #[test]
    fn domains_follow_the_hostname_setter() {
        let cases: [(&str, Option<&str>); 28] = [
            ("A_B", Some("a_b")),
            ("a%41b", Some("aab")),
            ("a..b", Some("a..b")),
            ("a.", Some("a.")),
            (".a", Some(".a")),
            ("a!\"$&'()*+,-.;=_`{}~b", Some("a!\"$&'()*+,-.;=_`{}~b")),
            ("xn--bcher-kva", Some("xn--bcher-kva")),
            ("XN--BCHER-KVA", Some("xn--bcher-kva")),
            ("a.xn--bcher-kva.example", Some("a.xn--bcher-kva.example")),
            ("xn--a", None),
            ("xn--", None),
            ("a.xn--a.example", None),
            ("xn--bcher-kva.xn--$", None),
            ("axn--a", Some("axn--a")),
            ("a b", None),
            ("a%zz", None),
            ("a%2Fb", None),
            ("a@b", None),
            ("a[b", None),
            ("a]b", None),
            ("a^b", None),
            ("a|b", None),
            ("a<b", None),
            ("a>b", None),
            ("a%b", None),
            ("a\u{7f}b", None),
            ("a\u{1}b", None),
            ("", None),
        ];
        for (input, want) in cases {
            assert_eq!(parse_host(input).as_deref(), want, "hostname = {input:?}");
        }
    }

    /// Same oracle: hosts that end in a number must parse as IPv4.
    #[test]
    fn hosts_ending_in_a_number_are_ipv4() {
        let cases: [(&str, Option<&str>); 18] = [
            ("1.2.3.4", Some("1.2.3.4")),
            ("10", Some("0.0.0.10")),
            ("0x10", Some("0.0.0.16")),
            ("1.2.3", Some("1.2.0.3")),
            ("0x", Some("0.0.0.0")),
            ("4294967295", Some("255.255.255.255")),
            ("127.1", Some("127.0.0.1")),
            ("1.2.3.4.", Some("1.2.3.4")),
            ("a.1", None),
            ("bucket.127.0.0.1", None),
            ("999999999999", None),
            ("a.0x", None),
            ("08", None),
            ("a.08", None),
            ("1.2.3.4.5", None),
            ("256.1", None),
            ("4294967296", None),
            ("1.2.3.256", None),
        ];
        for (input, want) in cases {
            assert_eq!(parse_host(input).as_deref(), want, "hostname = {input:?}");
        }
    }

    /// Expectations from Node 22: `new URL("http://" + input).hostname`.
    #[test]
    fn ipv6_literals_are_parsed_and_compressed() {
        let cases: [(&str, Option<&str>); 14] = [
            ("[::1]", Some("[::1]")),
            ("[0:0:0:0:0:0:0:1]", Some("[::1]")),
            (
                "[2001:DB8::8:800:200C:417A]",
                Some("[2001:db8::8:800:200c:417a]"),
            ),
            ("[::ffff:1.2.3.4]", Some("[::ffff:102:304]")),
            ("[1:0:0:2:0:0:0:3]", Some("[1:0:0:2::3]")),
            ("[1:2:3:4:5:6:7:8]", Some("[1:2:3:4:5:6:7:8]")),
            ("[::]", Some("[::]")),
            ("[1::]", Some("[1::]")),
            ("[1:0:2:0:3:0:4:0]", Some("[1:0:2:0:3:0:4:0]")),
            ("[::1", None),
            ("[1:2:3:4:5:6:7]", None),
            ("[1:2:3:4:5:6:7:8:9]", None),
            ("[::1::2]", None),
            ("[::ffff:1.2.3]", None),
        ];
        for (input, want) in cases {
            assert_eq!(parse_host(input).as_deref(), want, "host {input:?}");
        }
    }

    /// Expectations are Node 22's `new URL(…).hostname`.
    #[test]
    fn names_beyond_ascii_are_written_in_their_ascii_form() {
        assert_eq!(parse_host("bücher").as_deref(), Some("xn--bcher-kva"));
        assert_eq!(
            parse_host("b%C3%BCcher.example").as_deref(),
            Some("xn--bcher-kva.example")
        );
        assert_eq!(parse_host("１２７.0.0.1").as_deref(), Some("127.0.0.1"));
        assert_eq!(
            parse_host("ＥＸＡＭＰＬＥ.com").as_deref(),
            Some("example.com")
        );
        assert_eq!(parse_host("a%FFb"), None);
        assert_eq!(parse_host("ü b"), None);
    }
}
