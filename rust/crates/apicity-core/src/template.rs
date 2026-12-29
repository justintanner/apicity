//! Texts with places in braces: `{path} needs a key`.

/// `template` with its places filled in; `text_for` says what goes where,
/// and `None` for a name it does not know, which stays as it stands. What is
/// put in is not looked at again: it may hold braces of its own.
pub(crate) fn fill(template: &str, text_for: impl Fn(&str) -> Option<String>) -> String {
    let mut out = String::new();
    let mut rest = template;
    while let Some(start) = rest.find('{') {
        let (before, from) = rest.split_at(start);
        out.push_str(before);
        let found = from.find('}').and_then(|end| {
            let text = text_for(&from[1..end])?;
            Some((text, &from[end + 1..]))
        });
        let (text, after) = found.unwrap_or_else(|| ("{".to_string(), &from[1..]));
        out.push_str(&text);
        rest = after;
    }
    out.push_str(rest);
    out
}

#[cfg(test)]
mod tests {
    use super::fill;

    #[test]
    fn known_places_are_filled_once_and_others_stay() {
        let text_for = |place: &str| (place == "a").then(|| "{a}{b}".to_string());
        assert_eq!(fill("x{a}y{b}z{", text_for), "x{a}{b}y{b}z{");
    }
}
