//! Reading S3's XML answers the way the provider does: with regular
//! expressions, not a parser.
//!
//! Every reader in the TypeScript is one pattern,
//! `<(?:prefix:)?Tag(?:\s[^>]*)?>([\s\S]*?)</(?:prefix:)?Tag>`, matched once
//! (`textOf`) or repeatedly (`blocksOf`). Its quirks are part of what the
//! caller gets back: a self-closing `<Tag/>` never matches, nested tags of
//! the same name end at the first closing tag, and only the five named
//! entities are decoded. A real XML parser would answer differently, so the
//! pattern itself is implemented here.

use super::js;

/// One match of the element pattern.
struct Element<'a> {
    /// The text between the tags, undecoded.
    content: &'a str,
    /// The byte offset just past the closing tag.
    end: usize,
}

fn is_prefix_start(byte: u8) -> bool {
    byte.is_ascii_alphabetic() || byte == b'_'
}

fn is_prefix_char(byte: u8) -> bool {
    byte.is_ascii_alphanumeric() || matches!(byte, b'_' | b'.' | b'-')
}

/// The length of a namespace prefix `[A-Za-z_][\w.-]*:` at the start of
/// `text`, colon included.
fn prefix_length(text: &str) -> Option<usize> {
    let bytes = text.as_bytes();
    if !bytes.first().copied().is_some_and(is_prefix_start) {
        return None;
    }
    let name = bytes
        .iter()
        .take_while(|byte| is_prefix_char(**byte))
        .count();
    (bytes.get(name) == Some(&b':')).then_some(name + 1)
}

/// What follows `(?:prefix:)?Tag` at the start of `text`, for each way the
/// optional prefix can match: with it first, as the regex engine tries.
fn after_name<'a>(text: &'a str, tag: &str) -> [Option<&'a str>; 2] {
    let prefixed = prefix_length(text).and_then(|length| text[length..].strip_prefix(tag));
    [prefixed, text.strip_prefix(tag)]
}

/// The rest of an opening tag after its name: `>` at once, or whitespace and
/// then anything up to the next `>`. Returns what follows the tag.
fn after_attributes(text: &str) -> Option<&str> {
    if let Some(rest) = text.strip_prefix('>') {
        return Some(rest);
    }
    let first = text.chars().next()?;
    if !js::is_js_whitespace(first) {
        return None;
    }
    let close = text.find('>')?;
    Some(&text[close + 1..])
}

/// The text after an opening tag that starts at `text` (which begins `<`).
fn after_open<'a>(text: &'a str, tag: &str) -> Option<&'a str> {
    let inner = text.strip_prefix('<')?;
    after_name(inner, tag)
        .into_iter()
        .flatten()
        .find_map(after_attributes)
}

/// The text after a closing tag that starts at `text` (which begins `</`).
fn after_close<'a>(text: &'a str, tag: &str) -> Option<&'a str> {
    let inner = text.strip_prefix("</")?;
    after_name(inner, tag)
        .into_iter()
        .flatten()
        .find_map(|rest| rest.strip_prefix('>'))
}

/// The first closing tag in `text`: its offset and the offset just past it.
fn find_close(text: &str, tag: &str) -> Option<(usize, usize)> {
    text.match_indices("</").find_map(|(offset, _)| {
        let rest = after_close(&text[offset..], tag)?;
        Some((offset, text.len() - rest.len()))
    })
}

/// The first match of the element pattern at or after byte `from`.
fn find_element<'a>(xml: &'a str, from: usize, tag: &str) -> Option<Element<'a>> {
    let haystack = &xml[from..];
    let (open, body) = haystack.match_indices('<').find_map(|(offset, _)| {
        let body = after_open(&haystack[offset..], tag)?;
        Some((offset, body))
    })?;
    // A later opening tag cannot match either when nothing closes this one.
    let (close_start, close_end) = find_close(body, tag)?;
    let body_start = from + open + (haystack.len() - open - body.len());
    Some(Element {
        content: &body[..close_start],
        end: body_start + close_end,
    })
}

/// `decodeXml`: the five named entities, `&amp;` last.
pub fn decode(text: &str) -> String {
    text.replace("&quot;", "\"")
        .replace("&apos;", "'")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&amp;", "&")
}

/// `blocksOf(xml, tag)`: the raw content of every element named `tag`, in
/// order, each search resuming after the previous closing tag.
pub fn blocks_of<'a>(xml: &'a str, tag: &str) -> Vec<&'a str> {
    let mut blocks = Vec::new();
    let mut from = 0;
    while let Some(element) = find_element(xml, from, tag) {
        blocks.push(element.content);
        from = element.end;
    }
    blocks
}

/// `blocksOf(xml, tag)[0]`.
pub fn first_block<'a>(xml: &'a str, tag: &str) -> Option<&'a str> {
    find_element(xml, 0, tag).map(|element| element.content)
}

/// `textOf(xml, tag)`: the decoded content of the first element named `tag`.
pub fn text_of(xml: &str, tag: &str) -> Option<String> {
    first_block(xml, tag).map(decode)
}

/// `textsOf(xml, tag)`: the decoded content of every element named `tag`.
pub fn texts_of(xml: &str, tag: &str) -> Vec<String> {
    blocks_of(xml, tag).into_iter().map(decode).collect()
}

/// `numberOf(xml, tag)`: the element's text as a finite number.
pub fn number_of(xml: &str, tag: &str) -> Option<f64> {
    let parsed = js::number(&text_of(xml, tag)?)?;
    parsed.is_finite().then_some(parsed)
}

/// `boolOf(xml, tag)`: whether the element's text is `true`, in any case.
pub fn bool_of(xml: &str, tag: &str) -> Option<bool> {
    text_of(xml, tag).map(|text| text.to_lowercase() == "true")
}

/// `granteeTypeOf(xml)`: the first non-empty `type="…"` attribute value.
pub fn grantee_type(xml: &str) -> Option<&str> {
    const OPEN: &str = "type=\"";
    xml.match_indices(OPEN).find_map(|(offset, _)| {
        let rest = &xml[offset + OPEN.len()..];
        let close = rest.find('"')?;
        (close > 0).then(|| &rest[..close])
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn text_of_reads_the_first_element() {
        let xml = "<R><Name>one</Name><Name>two</Name></R>";
        assert_eq!(text_of(xml, "Name").as_deref(), Some("one"));
        assert_eq!(text_of(xml, "Missing"), None);
        assert_eq!(text_of("<Name></Name>", "Name").as_deref(), Some(""));
    }

    #[test]
    fn a_tag_name_is_not_a_prefix_of_another() {
        let xml = "<KeyMarker>m</KeyMarker><Key>k</Key>";
        assert_eq!(text_of(xml, "Key").as_deref(), Some("k"));
        assert_eq!(text_of(xml, "KeyMarker").as_deref(), Some("m"));
    }

    #[test]
    fn attributes_and_namespace_prefixes_are_skipped() {
        assert_eq!(
            text_of("<Key a=\"1\" b='2'>k</Key>", "Key").as_deref(),
            Some("k")
        );
        assert_eq!(text_of("<Key\n>k</Key>", "Key").as_deref(), Some("k"));
        assert_eq!(text_of("<s3:Key>k</s3:Key>", "Key").as_deref(), Some("k"));
        assert_eq!(
            text_of("<a.b-c_d:Key>k</x:Key>", "Key").as_deref(),
            Some("k")
        );
        assert_eq!(text_of("<Key:Key>k</Key:Key>", "Key").as_deref(), Some("k"));
        assert_eq!(text_of("<1:Key>k</1:Key>", "Key"), None);
        assert_eq!(text_of("<Key>k</Key >", "Key"), None);
    }

    #[test]
    fn a_self_closing_tag_only_matches_with_a_space() {
        assert_eq!(text_of("<Key/><Key>k</Key>", "Key").as_deref(), Some("k"));
        // `<Key />` reads as an opening tag with attributes ` /`.
        assert_eq!(
            text_of("<Key /><Other>o</Other><Key>k</Key>", "Key").as_deref(),
            Some("<Other>o</Other><Key>k")
        );
    }

    #[test]
    fn content_stops_at_the_first_closing_tag() {
        let xml = "<Owner><Owner>inner</Owner>tail</Owner>";
        assert_eq!(first_block(xml, "Owner"), Some("<Owner>inner"));
        assert_eq!(blocks_of(xml, "Owner"), ["<Owner>inner"]);
    }

    #[test]
    fn an_unclosed_element_matches_nothing() {
        assert_eq!(text_of("<Key>k", "Key"), None);
        assert!(blocks_of("<Key>a</Key><Key>b", "Key") == ["a"]);
    }

    #[test]
    fn blocks_are_found_in_order_without_overlap() {
        let xml = "<Bucket><Name>a</Name></Bucket>\n<Bucket><Name>b &amp; c</Name></Bucket>";
        assert_eq!(
            blocks_of(xml, "Bucket"),
            ["<Name>a</Name>", "<Name>b &amp; c</Name>"]
        );
        assert_eq!(texts_of(xml, "Name"), ["a", "b & c"]);
        assert!(blocks_of(xml, "Nope").is_empty());
    }

    #[test]
    fn only_the_five_named_entities_decode() {
        assert_eq!(
            decode("&lt;a&gt; &quot;b&quot; &apos;c&apos; &amp; &#39; &amp;lt;"),
            "<a> \"b\" 'c' & &#39; &lt;"
        );
    }

    #[test]
    fn numbers_and_booleans_follow_javascript() {
        assert_eq!(number_of("<Size>1024</Size>", "Size"), Some(1024.0));
        assert_eq!(number_of("<Size></Size>", "Size"), Some(0.0));
        assert_eq!(number_of("<Size> 7\n</Size>", "Size"), Some(7.0));
        assert_eq!(number_of("<Size>big</Size>", "Size"), None);
        assert_eq!(number_of("<Size>Infinity</Size>", "Size"), None);
        assert_eq!(number_of("<Other>1</Other>", "Size"), None);
        assert_eq!(bool_of("<T>TRUE</T>", "T"), Some(true));
        assert_eq!(bool_of("<T>true </T>", "T"), Some(false));
        assert_eq!(bool_of("<T>false</T>", "T"), Some(false));
        assert_eq!(bool_of("", "T"), None);
    }

    #[test]
    fn grantee_type_is_the_first_non_empty_type_attribute() {
        assert_eq!(
            grantee_type("<Grantee xmlns:xsi=\"x\" xsi:type=\"CanonicalUser\"><ID>1</ID>"),
            Some("CanonicalUser")
        );
        assert_eq!(
            grantee_type("<a type=\"\" b=\"\"/><c type=\"Group\"/>"),
            Some("Group")
        );
        assert_eq!(grantee_type("<Grantee><ID>1</ID></Grantee>"), None);
        assert_eq!(grantee_type("type=\"unterminated"), None);
    }
}
