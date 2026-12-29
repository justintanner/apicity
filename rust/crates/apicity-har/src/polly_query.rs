//! Polly's query identity.
//!
//! Polly keeps a request's query the way `qs` 6.16 parses it
//! (`strictNullHandling`, `plainObjects`, `ignoreQueryPrefix`) and writes it
//! back with the array format it detected. When it identifies the request it
//! parses that text again, sorts the keys and writes it once more. This is a
//! port of `polly-query.ts`, which carries only the `qs` code paths those
//! options reach.
//!
//! `qs` leans on JavaScript objects: integer-like keys list first, an array
//! may have holes, and an array that outgrows twenty items turns into an
//! object that remembers its highest index. [`Query`] and [`QueryMap`] model
//! exactly that much.

use crate::js::json::{array_index, cmp_utf16, number_to_string};
use crate::js::text::is_space;
use crate::js::uri::{decode_uri_component_or_raw, encode_uri_component};

/// `qs` turns an array longer than this into an object.
const ARRAY_LIMIT: usize = 20;
/// How many bracket groups of a key `qs` reads before keeping the rest whole.
const DEPTH: usize = 5;
/// How many `&`-separated parts `qs` reads.
const PARAMETER_LIMIT: usize = 1000;

/// How array items are written back: `a[0]=x`, `a[]=x` or `a=x`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ArrayFormat {
    Indices,
    Brackets,
    Repeat,
}

/// One parsed query value.
#[derive(Debug, Clone, PartialEq)]
pub enum Query {
    /// A key with no `=`.
    Null,
    Text(String),
    /// An array; `None` is a hole.
    List(Vec<Option<Query>>),
    Map(QueryMap),
}

/// A JavaScript object as `qs` uses one: keys in JavaScript order, plus the
/// overflow mark `qs` keeps for an array that outgrew [`ARRAY_LIMIT`].
#[derive(Debug, Clone, PartialEq, Default)]
pub struct QueryMap {
    entries: Vec<(String, Query)>,
    /// The highest index of an overflowed array, when this object is one.
    overflow: Option<f64>,
}

impl QueryMap {
    /// The entries in JavaScript key order.
    pub fn entries(&self) -> &[(String, Query)] {
        &self.entries
    }

    fn position(&self, key: &str) -> Option<usize> {
        self.entries.iter().position(|(name, _)| name == key)
    }

    /// `object[key] = value`: an existing key keeps its place, a new
    /// array-index key goes among the leading index keys in ascending order,
    /// any other new key goes last.
    fn set(&mut self, key: String, value: Query) {
        if let Some(at) = self.position(&key) {
            self.entries[at].1 = value;
            return;
        }
        let Some(index) = array_index(&key) else {
            self.entries.push((key, value));
            return;
        };
        let at = self
            .entries
            .iter()
            .take_while(|(name, _)| array_index(name).is_some_and(|other| other < index))
            .count();
        self.entries.insert(at, (key, value));
    }

    /// Takes the value out of an existing key, leaving `Null` in its place.
    fn take(&mut self, key: &str) -> Option<Query> {
        let at = self.position(key)?;
        Some(std::mem::replace(&mut self.entries[at].1, Query::Null))
    }
}

/// Polly's normalized query for a URL search string: `""` or `"?..."`.
pub fn polly_query(search: &str) -> String {
    // The query Polly keeps on the request, which is also what it writes to
    // the HAR.
    let kept = stringify_query(&parse_query(search), array_format(search));
    // What Polly's `normalize-request` does with it.
    let sorted = sort_keys(parse_query(&kept));
    stringify_query(&sorted, array_format(&kept))
}

/// The array format Polly reads off a query string, or none when no key shows
/// one. Polly's own function throws on a malformed key escape; like the
/// TypeScript port, this keeps the raw key instead.
pub fn array_format(query: &str) -> Option<ArrayFormat> {
    let stripped = query.replacen('?', "", 1);
    let keys: Vec<String> = stripped
        .split('&')
        .map(|part| decode_uri_component_or_raw(part.split('=').next().unwrap_or("")))
        .collect();
    for key in &keys {
        if ends_with_index_group(key) {
            return Some(ArrayFormat::Indices);
        }
        if key.ends_with("[]") {
            return Some(ArrayFormat::Brackets);
        }
    }
    let repeated = keys
        .iter()
        .enumerate()
        .any(|(index, key)| keys[..index].contains(key));
    repeated.then_some(ArrayFormat::Repeat)
}

/// `/\[\d+\]$/.test(key)`.
fn ends_with_index_group(key: &str) -> bool {
    let Some(inner) = key.strip_suffix(']') else {
        return false;
    };
    let digits = inner.bytes().rev().take_while(u8::is_ascii_digit).count();
    digits > 0 && inner[..inner.len() - digits].ends_with('[')
}

/// `qs`'s `utils.decode`: `+` is a space, then `decodeURIComponent`, and the
/// text as it stood when that throws.
fn decode(text: &str) -> String {
    decode_uri_component_or_raw(&text.replace('+', " "))
}

/// `qs`'s `utils.encode` (RFC 3986): `encodeURIComponent`, then `!'()*`.
fn encode(text: &str) -> String {
    let encoded = encode_uri_component(text);
    if !encoded.contains(['!', '\'', '(', ')', '*']) {
        return encoded;
    }
    let mut out = String::with_capacity(encoded.len() + 8);
    for ch in encoded.chars() {
        match ch {
            '!' => out.push_str("%21"),
            '\'' => out.push_str("%27"),
            '(' => out.push_str("%28"),
            ')' => out.push_str("%29"),
            '*' => out.push_str("%2A"),
            other => out.push(other),
        }
    }
    out
}

/// Replaces every `%5B` and `%5D`, in either case, with its bracket.
fn decode_brackets(text: &str) -> String {
    let bytes = text.as_bytes();
    let mut out = String::with_capacity(text.len());
    let mut start = 0;
    let mut at = 0;
    while at + 2 < bytes.len() {
        let bracket = match (bytes[at], bytes[at + 1], bytes[at + 2]) {
            (b'%', b'5', b'B' | b'b') => '[',
            (b'%', b'5', b'D' | b'd') => ']',
            _ => {
                at += 1;
                continue;
            }
        };
        out.push_str(&text[start..at]);
        out.push(bracket);
        at += 3;
        start = at;
    }
    out.push_str(&text[start..]);
    out
}

/// `qs.parse`: reads each `key=value` part, nests it by its bracket groups,
/// merges the results and drops array holes.
pub fn parse_query(query: &str) -> QueryMap {
    let text = decode_brackets(query.strip_prefix('?').unwrap_or(query));
    let mut values = QueryMap::default();
    for part in text.split('&').take(PARAMETER_LIMIT) {
        let (key, value) = split_part(part);
        let combined = match values.take(&key) {
            Some(existing) => combine(existing, value),
            None => value,
        };
        values.set(key, combined);
    }
    let mut result = Query::Map(QueryMap::default());
    for (key, value) in values.entries {
        if !key.is_empty() {
            result = merge(result, parse_object(&key_segments(&key), value));
        }
    }
    match compact(result) {
        Query::Map(map) => map,
        // A merge into an object always yields an object.
        _ => QueryMap::default(),
    }
}

/// One part's decoded key and value. The key ends at the first `]=`, or at the
/// first `=` when there is none; a part with no `=` has a null value.
fn split_part(part: &str) -> (String, Query) {
    let equals = match part.find("]=") {
        Some(bracket) => Some(bracket + 1),
        None => part.find('='),
    };
    match equals {
        Some(at) => (decode(&part[..at]), Query::Text(decode(&part[at + 1..]))),
        None => (decode(part), Query::Null),
    }
}

/// `qs`'s `splitKeyIntoSegments`: `a[b][c]` is `a`, `[b]`, `[c]`. At most
/// [`DEPTH`] bracket groups are read; what is left stays one segment.
fn key_segments(key: &str) -> Vec<String> {
    let bytes = key.as_bytes();
    let first = key.find('[');
    let mut segments: Vec<String> = match first {
        Some(0) => Vec::new(),
        Some(at) => vec![key[..at].to_string()],
        None => vec![key.to_string()],
    };
    let mut open = first;
    let mut groups = 0;
    while let Some(start) = open {
        if groups == DEPTH {
            break;
        }
        let Some(close) = closing_bracket(bytes, start) else {
            segments.push(format!("[{}]", &key[start..]));
            return segments;
        };
        segments.push(key[start..=close].to_string());
        open = key[close + 1..].find('[').map(|at| at + close + 1);
        groups += 1;
    }
    if let Some(start) = open {
        segments.push(format!("[{}]", &key[start..]));
    }
    segments
}

/// The index of the `]` that closes the `[` at `open`, counting nested pairs.
fn closing_bracket(bytes: &[u8], open: usize) -> Option<usize> {
    let mut level = 1;
    for (offset, byte) in bytes[open + 1..].iter().enumerate() {
        match byte {
            b'[' => level += 1,
            b']' => {
                level -= 1;
                if level == 0 {
                    return Some(open + 1 + offset);
                }
            }
            _ => {}
        }
    }
    None
}

/// The number a bracket name spells when JavaScript would print that number
/// back as the same text: `0`, `7` and `25`, not `07`, `-1` or `1e3`.
fn canonical_index(name: &str) -> Option<f64> {
    if name.is_empty() || !name.bytes().all(|byte| byte.is_ascii_digit()) {
        return None;
    }
    let value: f64 = name.parse().ok()?;
    (number_to_string(value) == name).then_some(value)
}

/// `parseInt(text, 10)`; `NaN` when no digits lead.
fn parse_int(text: &str) -> f64 {
    let trimmed = text.trim_start_matches(is_space);
    let (negative, digits) = match trimmed.as_bytes().first() {
        Some(b'-') => (true, &trimmed[1..]),
        Some(b'+') => (false, &trimmed[1..]),
        _ => (false, trimmed),
    };
    let count = digits.bytes().take_while(u8::is_ascii_digit).count();
    let Ok(value) = digits[..count].parse::<f64>() else {
        return f64::NAN;
    };
    if negative {
        -value
    } else {
        value
    }
}

/// The property key JavaScript makes of a number.
fn number_key(value: f64) -> String {
    if value.is_nan() {
        return "NaN".to_string();
    }
    if value.is_infinite() {
        return if value > 0.0 { "Infinity" } else { "-Infinity" }.to_string();
    }
    number_to_string(value)
}

/// `qs`'s `parseObject`: wraps a value in one array or object per segment,
/// from the innermost out.
fn parse_object(segments: &[String], value: Query) -> Query {
    let mut leaf = value;
    for root in segments.iter().rev() {
        if root == "[]" {
            if !is_overflow(&leaf) {
                leaf = combine(Query::List(Vec::new()), leaf);
            }
            continue;
        }
        // A segment that starts with `[` and ends with `]` has both, so it is
        // at least two bytes long.
        let bracketed = root.starts_with('[') && root.ends_with(']');
        let name: &str = if bracketed {
            &root[1..root.len() - 1]
        } else {
            root
        };
        let index = bracketed.then(|| canonical_index(name)).flatten();
        leaf = wrap_leaf(name, index, leaf);
    }
    leaf
}

/// One level of [`parse_object`]: a sparse array for a small index, else an
/// object, marked as an overflowed array when the name is a large index.
fn wrap_leaf(name: &str, index: Option<f64>, leaf: Query) -> Query {
    if let Some(index) = index.filter(|index| *index < ARRAY_LIMIT as f64) {
        let mut list: Vec<Option<Query>> = vec![None; index as usize];
        list.push(Some(leaf));
        return Query::List(list);
    }
    let mut object = QueryMap {
        entries: Vec::new(),
        overflow: index,
    };
    if index.is_some() || name != "__proto__" {
        object.set(name.to_string(), leaf);
    }
    Query::Map(object)
}

fn is_overflow(value: &Query) -> bool {
    matches!(value, Query::Map(map) if map.overflow.is_some())
}

/// True for an array or an object: what `value && typeof value === "object"`
/// accepts.
fn is_object(value: &Query) -> bool {
    matches!(value, Query::List(_) | Query::Map(_))
}

/// True for what JavaScript treats as false here: null and the empty string.
fn is_falsy(value: &Query) -> bool {
    match value {
        Query::Null => true,
        Query::Text(text) => text.is_empty(),
        _ => false,
    }
}

/// `[].concat(...)` for one argument: an array is spread, holes and all, and
/// anything else is appended whole.
fn concat_into(list: &mut Vec<Option<Query>>, value: Query) {
    match value {
        Query::List(items) => list.extend(items),
        other => list.push(Some(other)),
    }
}

/// `qs`'s `arrayToObject`, marked as overflowed with `highest` as its index.
fn overflow_object(list: Vec<Option<Query>>, highest: usize) -> Query {
    let mut object = array_to_object(list);
    object.overflow = Some(highest as f64);
    Query::Map(object)
}

fn array_to_object(list: Vec<Option<Query>>) -> QueryMap {
    let mut object = QueryMap::default();
    for (index, item) in list.into_iter().enumerate() {
        if let Some(item) = item {
            object.set(index.to_string(), item);
        }
    }
    object
}

/// A list, or the overflow object `qs` makes of one past [`ARRAY_LIMIT`].
fn list_or_overflow(list: Vec<Option<Query>>) -> Query {
    if list.len() > ARRAY_LIMIT {
        let highest = list.len() - 1;
        return overflow_object(list, highest);
    }
    Query::List(list)
}

/// `qs`'s `utils.combine`: joins two values into one array, or appends to an
/// array that already overflowed.
fn combine(first: Query, second: Query) -> Query {
    let first = match first {
        Query::Map(map) if map.overflow.is_some() => return append_overflow(map, second),
        other => other,
    };
    let mut list: Vec<Option<Query>> = Vec::new();
    concat_into(&mut list, first);
    concat_into(&mut list, second);
    list_or_overflow(list)
}

/// Appends to an overflowed array at the indexes after its highest.
fn append_overflow(mut map: QueryMap, value: Query) -> Query {
    let mut index = map.overflow.unwrap_or(0.0);
    let items = match value {
        Query::List(items) => items,
        other => vec![Some(other)],
    };
    for item in items {
        index += 1.0;
        if let Some(item) = item {
            map.set(number_key(index), item);
        }
    }
    map.overflow = Some(index);
    Query::Map(map)
}

/// `qs`'s `utils.merge` with `strictMerge`, which `qs` 6.16 turns on.
fn merge(target: Query, source: Query) -> Query {
    if is_falsy(&source) {
        return target;
    }
    match source {
        Query::Text(text) => merge_text(target, text),
        structure => merge_structure(target, structure),
    }
}

/// Merges a non-empty string into `target`.
fn merge_text(target: Query, source: String) -> Query {
    match target {
        Query::List(mut list) => {
            let length = list.len();
            list.push(Some(Query::Text(source)));
            if length >= ARRAY_LIMIT {
                return overflow_object(list, length);
            }
            Query::List(list)
        }
        Query::Map(mut map) if map.overflow.is_some() => {
            let index = map.overflow.unwrap_or(0.0) + 1.0;
            map.set(number_key(index), Query::Text(source));
            map.overflow = Some(index);
            Query::Map(map)
        }
        other => Query::List(vec![Some(other), Some(Query::Text(source))]),
    }
}

/// Merges an array or an object into `target`.
fn merge_structure(target: Query, source: Query) -> Query {
    if !is_object(&target) {
        return merge_into_scalar(target, source);
    }
    match (target, source) {
        (Query::List(target), Query::List(source)) => merge_lists(target, source),
        (target, source) => merge_entries(target, source),
    }
}

/// `target` is null or a string: it becomes the first item, and the source's
/// items follow.
fn merge_into_scalar(target: Query, source: Query) -> Query {
    let source = match source {
        Query::Map(map) if map.overflow.is_some() => return shift_overflow(target, map),
        other => other,
    };
    let mut list: Vec<Option<Query>> = vec![Some(target)];
    concat_into(&mut list, source);
    list_or_overflow(list)
}

/// Puts `target` at index 0 of an overflowed array and moves every other item
/// up by one.
fn shift_overflow(target: Query, source: QueryMap) -> Query {
    let mut shifted = QueryMap::default();
    shifted.set("0".to_string(), target);
    for (key, value) in source.entries {
        shifted.set(number_key(parse_int(&key) + 1.0), value);
    }
    shifted.overflow = Some(source.overflow.unwrap_or(0.0) + 1.0);
    Query::Map(shifted)
}

/// Merges array into array: a hole takes the item, two structures merge, and
/// anything else is appended.
fn merge_lists(mut target: Vec<Option<Query>>, source: Vec<Option<Query>>) -> Query {
    for (index, item) in source.into_iter().enumerate() {
        let Some(item) = item else {
            continue;
        };
        if index >= target.len() {
            target.resize(index, None);
            target.push(Some(item));
            continue;
        }
        match target[index].take() {
            None => target[index] = Some(item),
            Some(current) if is_object(&current) && is_object(&item) => {
                target[index] = Some(merge(current, item));
            }
            Some(current) => {
                target[index] = Some(current);
                target.push(Some(item));
            }
        }
    }
    list_or_overflow(target)
}

/// Merges the source's own keys into the target as an object, carrying the
/// overflow mark across.
fn merge_entries(target: Query, source: Query) -> Query {
    let mut result = match target {
        Query::List(list) => array_to_object(list),
        Query::Map(map) => map,
        _ => QueryMap::default(),
    };
    let (entries, source_overflow) = match source {
        Query::List(list) => (array_to_object(list).entries, None),
        Query::Map(map) => (map.entries, map.overflow),
        _ => (Vec::new(), None),
    };
    for (key, value) in entries {
        let merged = match result.take(&key) {
            Some(existing) => merge(existing, value),
            None => value,
        };
        let index = canonical_index(&key);
        result.set(key, merged);
        if result.overflow.is_none() {
            result.overflow = source_overflow;
        }
        if let (Some(highest), Some(index)) = (result.overflow, index) {
            if index > highest {
                result.overflow = Some(index);
            }
        }
    }
    Query::Map(result)
}

/// `qs`'s `utils.compact`: drops array holes at every depth.
fn compact(value: Query) -> Query {
    match value {
        Query::List(items) => Query::List(
            items
                .into_iter()
                .flatten()
                .map(|item| Some(compact(item)))
                .collect(),
        ),
        Query::Map(mut map) => {
            for entry in &mut map.entries {
                let item = std::mem::replace(&mut entry.1, Query::Null);
                entry.1 = compact(item);
            }
            Query::Map(map)
        }
        scalar => scalar,
    }
}

/// `JSON.parse(stableStringify(query))`: every object's keys sorted by UTF-16
/// code unit, then read back, which moves array-index keys to the front.
pub(crate) fn sort_keys(map: QueryMap) -> QueryMap {
    let mut entries: Vec<(String, Query)> = map
        .entries
        .into_iter()
        .map(|(key, value)| (key, sort_value(value)))
        .collect();
    entries.sort_by(
        |left, right| match (array_index(&left.0), array_index(&right.0)) {
            (Some(left), Some(right)) => left.cmp(&right),
            (Some(_), None) => std::cmp::Ordering::Less,
            (None, Some(_)) => std::cmp::Ordering::Greater,
            (None, None) => cmp_utf16(&left.0, &right.0),
        },
    );
    QueryMap {
        entries,
        overflow: None,
    }
}

fn sort_value(value: Query) -> Query {
    match value {
        Query::List(items) => {
            Query::List(items.into_iter().map(|item| item.map(sort_value)).collect())
        }
        Query::Map(map) => Query::Map(sort_keys(map)),
        scalar => scalar,
    }
}

/// `qs.stringify` with `addQueryPrefix` and `strictNullHandling`. `qs` writes
/// indices when Polly detected no array format.
pub fn stringify_query(query: &QueryMap, format: Option<ArrayFormat>) -> String {
    let format = format.unwrap_or(ArrayFormat::Indices);
    let mut parts: Vec<String> = Vec::new();
    for (key, value) in &query.entries {
        write_value(&mut parts, value, key, format);
    }
    if parts.is_empty() {
        return String::new();
    }
    format!("?{}", parts.join("&"))
}

fn write_value(parts: &mut Vec<String>, value: &Query, prefix: &str, format: ArrayFormat) {
    match value {
        Query::Null => parts.push(encode(prefix)),
        Query::Text(text) => parts.push(format!("{}={}", encode(prefix), encode(text))),
        Query::Map(map) => {
            for (key, item) in &map.entries {
                write_value(parts, item, &format!("{prefix}[{key}]"), format);
            }
        }
        Query::List(items) => {
            for (index, item) in items.iter().enumerate() {
                let Some(item) = item else {
                    continue;
                };
                let child = match format {
                    ArrayFormat::Indices => format!("{prefix}[{index}]"),
                    ArrayFormat::Brackets => format!("{prefix}[]"),
                    ArrayFormat::Repeat => prefix.to_string(),
                };
                write_value(parts, item, &child, format);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn key_segments_split_bracket_groups() {
        let cases: [(&str, &[&str]); 8] = [
            ("a", &["a"]),
            ("a[b][c]", &["a", "[b]", "[c]"]),
            ("[a]", &["[a]"]),
            ("a[", &["a", "[[]"]),
            ("[", &["[[]"]),
            ("a[b[c]]", &["a", "[b[c]]"]),
            (
                "a[1][2][3][4][5][6][7]",
                &["a", "[1]", "[2]", "[3]", "[4]", "[5]", "[[6][7]]"],
            ),
            ("a]b", &["a]b"]),
        ];
        for (key, expected) in cases {
            assert_eq!(key_segments(key), expected, "{key}");
        }
    }

    #[test]
    fn array_format_reads_the_first_telling_key() {
        assert_eq!(array_format("?a[0]=1&b[]=2"), Some(ArrayFormat::Indices));
        assert_eq!(array_format("a%5B%5D=1"), Some(ArrayFormat::Brackets));
        assert_eq!(array_format("a=1&b=2&a=3"), Some(ArrayFormat::Repeat));
        assert_eq!(array_format("a=1&b=2"), None);
        assert_eq!(array_format(""), None);
        assert_eq!(array_format("a[x]=1"), None);
        assert_eq!(array_format("a[]x=1"), None);
    }

    #[test]
    fn parse_int_and_keys_follow_javascript() {
        assert_eq!(parse_int("12abc"), 12.0);
        assert_eq!(parse_int(" -7"), -7.0);
        assert!(parse_int("x").is_nan());
        assert!(parse_int("").is_nan());
        assert_eq!(number_key(f64::NAN), "NaN");
        assert_eq!(number_key(21.0), "21");
        assert_eq!(canonical_index("25"), Some(25.0));
        assert_eq!(canonical_index("025"), None);
        assert_eq!(canonical_index("100000000000000000000"), Some(1e20));
        assert_eq!(canonical_index("1000000000000000000000"), None);
    }
}
