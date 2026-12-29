//! The look the packages take at a request before `fetch` gets it, at its
//! headers and then at its address. Node quotes a header's value it refuses,
//! and that is often a key: one read from a file that has two lines. And it
//! takes a step in a path, `.` or `..`, by itself: an id that is one would
//! move the request to another address.

use std::borrow::Cow;

/// What `fetch` takes off both ends of a value.
const OUTER: [char; 4] = ['\t', '\n', '\r', ' '];

/// A header's value as it is sent.
pub(crate) fn trimmed(value: &str) -> &str {
    value.trim_matches(OUTER)
}

fn is_refused(value: &str) -> bool {
    trimmed(value).contains(['\0', '\n', '\r'])
}

/// `checkHeaders(headers)`: the message of its `TypeError`, which names the
/// first header HTTP does not allow and leaves the value out.
pub(crate) fn refusal<'a>(headers: impl IntoIterator<Item = (&'a str, &'a str)>) -> Option<String> {
    let (name, _) = headers.into_iter().find(|(_, value)| is_refused(value))?;
    Some(format!(
        "The {name} header was not sent: its value has a line break or NUL character inside, \
         which HTTP does not allow"
    ))
}

/// What a URL parser leaves out wherever it stands in an address.
const LEFT_OUT: [char; 3] = ['\t', '\n', '\r'];

/// What follows the `//` of an address, `None` when nothing says that a host
/// comes first.
fn after_slashes(address: &str) -> Option<&str> {
    if let Some(rest) = address.strip_prefix("//") {
        return Some(rest);
    }
    let (scheme, rest) = address.split_once(':')?;
    let is_scheme = scheme.starts_with(|ch: char| ch.is_ascii_alphabetic())
        && scheme
            .chars()
            .all(|ch| ch.is_ascii_alphanumeric() || "+.-".contains(ch));
    rest.strip_prefix("//").filter(|_| is_scheme)
}

/// Whether a part of a path is a step in it: one dot or two, each of them
/// also as `%2e`.
fn is_step(part: &str) -> bool {
    matches!(
        part.to_ascii_lowercase().replace("%2e", ".").as_str(),
        "." | ".."
    )
}

/// Whether the path of an address has a step in it, as it is written: a
/// parsed one has none left.
pub(crate) fn has_step(address: &str) -> bool {
    let address = address.trim_matches(|ch: char| ch <= ' ');
    let address: Cow<str> = match address.contains(LEFT_OUT) {
        true => address.replace(LEFT_OUT, "").into(),
        false => address.into(),
    };
    let end = address.find(['?', '#']).unwrap_or(address.len());
    let written = &address[..end];
    let path = after_slashes(written).map_or(written, |rest| {
        let start = rest.find(['/', '\\']).unwrap_or(rest.len());
        &rest[start..]
    });
    path.split(['/', '\\']).any(is_step)
}

/// `checkAddress(address)`: the message of its `TypeError`, which leaves the
/// address out, as that may hold a key.
pub(crate) fn address_refusal(address: &str) -> Option<&'static str> {
    has_step(address)
        .then_some("The request was not sent: its address has a \".\" or \"..\" path segment")
}

/// The headers of a request by the names in `spelled`, in that order, and
/// after them those it does not have.
pub(crate) fn as_written<'a>(
    headers: &'a [(String, String)],
    spelled: &'a [String],
) -> impl Iterator<Item = (&'a str, &'a str)> {
    let known = spelled.iter().filter_map(|name| {
        let (_, value) = headers
            .iter()
            .find(|(own, _)| own.eq_ignore_ascii_case(name))?;
        Some((name.as_str(), value.as_str()))
    });
    let is_known = |name: &str| spelled.iter().any(|one| one.eq_ignore_ascii_case(name));
    let others = headers
        .iter()
        .filter(move |(name, _)| !is_known(name))
        .map(|(name, value)| (name.as_str(), value.as_str()));
    known.chain(others)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn said(value: &str) -> Option<String> {
        refusal([("Accept", "a"), ("Authorization", value)])
    }

    #[test]
    fn a_line_break_or_nul_inside_a_value_is_refused_by_name() {
        for value in ["a\nb", "a\rb", "a\r\nb", " a\0b ", "\0"] {
            let message = said(value).expect(value);
            assert!(
                message.starts_with("The Authorization header was not sent: "),
                "{message}"
            );
        }
    }

    #[test]
    fn white_space_around_a_value_is_no_reason() {
        for value in ["", "a", " a ", "a\r\n", "\n\ta b\tc\n", "\u{e9}"] {
            assert_eq!(said(value), None, "{value:?}");
        }
    }

    /// The addresses are those of `tests/unit/guard-headers.test.ts` and
    /// what a URL parser makes of others.
    #[test]
    fn a_step_in_a_path_is_noticed_as_it_is_written() {
        let stepped = [
            "https://api.example.com/v1/files/..",
            "https://api.example.com/v1/files/.",
            "https://api.example.com/v1/../files",
            "https://api.example.com/v1/%2e%2E/files",
            "https://api.example.com/v1/.%2e?x=1",
            "https://api.example.com/v1/%2e#x",
            "https://api.example.com\\..\\files",
            "https://api.example.com/v1/.\t./files",
            " \u{1}https://api.example.com/v1/..\n ",
            "//api.example.com/..",
            "/v1/../files",
            "..",
            "no url/..",
            "1https://a/..",
        ];
        for address in stepped {
            assert!(has_step(address), "{address:?}");
        }
        let plain = [
            "",
            "https://api.example.com",
            "https://..",
            "https://../v1",
            "https://user:..@api.example.com/v1",
            "https://api.example.com/v1/...",
            "https://api.example.com/v1/..:cancel",
            "https://api.example.com/v1/%252e%252e",
            "https://api.example.com/v1/a..b/.well-known",
            "https://api.example.com/v1?path=/../x",
            "https://api.example.com/v1#/../x",
            "https://api.example.com/v1/%2e%2e%2f",
        ];
        for address in plain {
            assert!(!has_step(address), "{address:?}");
        }
    }

    #[test]
    fn headers_come_as_the_package_writes_them() {
        let pairs = |items: &[(&str, &str)]| -> Vec<(String, String)> {
            let own = |(name, value): &(&str, &str)| (name.to_string(), value.to_string());
            items.iter().map(own).collect()
        };
        let headers = pairs(&[("authorization", "1"), ("x-b", "2"), ("x-key", "3")]);
        let spelled = ["X-Key", "Accept", "Authorization"].map(str::to_string);
        assert_eq!(
            as_written(&headers, &spelled).collect::<Vec<_>>(),
            [("X-Key", "3"), ("Authorization", "1"), ("x-b", "2")]
        );
    }
}
