//! A recorded entry's Polly identity and a recording's directory name.
//!
//! A port of `polly.ts`. [`polly_entry_id`] recomputes the `_id` Polly gave
//! an entry from the entry's own request fields; [`crate::replay`] computes
//! the id of a request that has not been recorded yet.

use url::Url;

use crate::error::HarError;
use crate::js::json::{cmp_utf16, write_string};
use crate::js::text::{lower, upper};
use crate::md5;
use crate::polly_query::polly_query;
use crate::types::HarRequest;

/// The request headers `tests/harness.ts` leaves out of a request's identity.
pub const HARNESS_EXCLUDED_HEADERS: [&str; 9] = [
    "authorization",
    "user-agent",
    "x-api-key",
    "xi-api-key",
    "x-dashscope-ossresourceresolve",
    "x-goog-api-key",
    "x-amz-date",
    "x-amz-security-token",
    "api-key",
];

/// The parts of a recording's `matchRequestsBy` configuration that change an
/// entry's identity.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PollyIdentityOptions {
    /// Lower-case header names left out of the identity.
    pub exclude_headers: Vec<String>,
    /// False when the recording matches no headers at all.
    pub headers: bool,
    /// False when the recording does not match on the body.
    pub body: bool,
}

impl Default for PollyIdentityOptions {
    /// The harness default: its header exclusions, headers and body matched.
    fn default() -> Self {
        PollyIdentityOptions {
            exclude_headers: HARNESS_EXCLUDED_HEADERS.map(String::from).to_vec(),
            headers: true,
            body: true,
        }
    }
}

impl PollyIdentityOptions {
    /// The harness's `setupPollyForFileUploads` and `setupPollyIgnoringBody`
    /// configuration: the default without the body.
    pub fn ignoring_body() -> Self {
        PollyIdentityOptions {
            body: false,
            ..PollyIdentityOptions::default()
        }
    }
}

/// The identity of a recorded request: the MD5 Polly stores as the entry's
/// `_id`, recomputed from the request as the HAR holds it.
///
/// The URL is read with the WHATWG parser, as `polly.ts` does. An entry whose
/// body the harness rewrote before saving (a multipart summary, a summarized
/// inline image, bytes with no text) hashes differently from its `_id`: Polly
/// hashed the body that was sent.
pub fn polly_entry_id(
    request: &HarRequest,
    options: &PollyIdentityOptions,
) -> Result<String, HarError> {
    Ok(md5::hex_digest(
        entry_identity(request, options)?.as_bytes(),
    ))
}

/// The text [`polly_entry_id`] hashes: the request's identifiers with their
/// keys sorted.
pub fn entry_identity(
    request: &HarRequest,
    options: &PollyIdentityOptions,
) -> Result<String, HarError> {
    let mut url = Url::parse(&request.url)
        .map_err(|error| HarError::Url(format!("{}: {error}", request.url)))?;
    let search = match url.query() {
        Some(query) if !query.is_empty() => format!("?{query}"),
        _ => String::new(),
    };
    let query = polly_query(&search);
    url.set_query(None);
    // Polly's default `matchRequestsBy.url` ignores the fragment.
    url.set_fragment(None);
    let identity_url = format!("{}{}", url.as_str(), query);
    let headers: Option<Vec<(String, &str)>> = options.headers.then(|| {
        request
            .headers
            .iter()
            .map(|header| (lower(&header.name), header.value.as_str()))
            .filter(|(name, _)| !options.exclude_headers.contains(name))
            .collect()
    });
    let body = request
        .post_data
        .as_ref()
        .and_then(|post_data| post_data.text.as_deref())
        .filter(|text| options.body && !text.is_empty());
    Ok(identity_text(
        &upper(&request.method),
        &identity_url,
        headers,
        body,
    ))
}

/// Writes a request's identifiers the way `fast-json-stable-stringify` does:
/// compact JSON with sorted keys, which puts `body`, `headers`, `method` and
/// `url` in that order.
///
/// A header name that appears twice keeps its last value, as assigning to an
/// object does.
pub(crate) fn identity_text(
    method: &str,
    url: &str,
    headers: Option<Vec<(String, &str)>>,
    body: Option<&str>,
) -> String {
    let mut out = String::with_capacity(url.len() + body.map_or(0, str::len) + 256);
    out.push('{');
    if let Some(body) = body {
        out.push_str("\"body\":");
        write_string(&mut out, body);
        out.push(',');
    }
    if let Some(mut headers) = headers {
        out.push_str("\"headers\":{");
        // A stable sort keeps same-named headers in their original order, so
        // the last of a run is the one an object would hold.
        headers.sort_by(|left, right| cmp_utf16(&left.0, &right.0));
        let mut first = true;
        for (index, (name, value)) in headers.iter().enumerate() {
            let shadowed = headers.get(index + 1).is_some_and(|next| next.0 == *name);
            if shadowed {
                continue;
            }
            if !first {
                out.push(',');
            }
            first = false;
            write_string(&mut out, name);
            out.push(':');
            write_string(&mut out, value);
        }
        out.push_str("},");
    }
    out.push_str("\"method\":");
    write_string(&mut out, method);
    out.push_str(",\"url\":");
    write_string(&mut out, url);
    out.push('}');
    out
}

/// The 32-bit FNV-1a hash of `bytes`.
fn fnv1a(bytes: &[u8]) -> u32 {
    bytes.iter().fold(2_166_136_261_u32, |hash, byte| {
        (hash ^ u32::from(*byte)).wrapping_mul(16_777_619)
    })
}

/// One path segment of a recording directory: the name with every non-word
/// UTF-16 code unit turned into `-`, cut so the whole stays within 100
/// characters, then `_` and the FNV-1a hash of the name.
fn recording_segment(segment: &str) -> String {
    let suffix = fnv1a(segment.as_bytes()).to_string();
    let mut slug = String::with_capacity(segment.len());
    for ch in segment.chars() {
        if ch.is_ascii_alphanumeric() || ch == '_' {
            slug.push(ch);
        } else {
            slug.extend(std::iter::repeat_n('-', ch.len_utf16()));
        }
    }
    slug.truncate(99_usize.saturating_sub(suffix.len()));
    format!("{slug}_{suffix}")
}

/// The directory, under the recordings root, of the recording made under
/// `name`: Polly's `guid-for-recording` as the package's `pollyRecordingDir`
/// spells it.
pub fn polly_recording_dir(name: &str) -> String {
    name.split('/')
        .map(recording_segment)
        .collect::<Vec<String>>()
        .join("/")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn recording_dir_hashes_each_segment() {
        assert_eq!(fnv1a(b""), 2_166_136_261);
        assert_eq!(fnv1a(b"a"), 0xe40c_292c);
        assert_eq!(
            polly_recording_dir("kie/kling-v3-turbo-text-to-video"),
            format!(
                "kie_{}/kling-v3-turbo-text-to-video_{}",
                fnv1a(b"kie"),
                fnv1a(b"kling-v3-turbo-text-to-video")
            )
        );
    }

    #[test]
    fn identity_text_sorts_and_dedupes_headers() {
        let headers = vec![
            ("b".to_string(), "1"),
            ("a".to_string(), "2"),
            ("b".to_string(), "3"),
        ];
        assert_eq!(
            identity_text("GET", "https://x/", Some(headers), Some("{}")),
            r#"{"body":"{}","headers":{"a":"2","b":"3"},"method":"GET","url":"https://x/"}"#
        );
        assert_eq!(
            identity_text("GET", "https://x/", None, None),
            r#"{"method":"GET","url":"https://x/"}"#
        );
    }
}
