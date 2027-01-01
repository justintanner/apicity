//! One Polly recording, loaded and ready to answer requests.
//!
//! This is the small surface a replay runner needs: load a
//! `recording.har`, hand it each request the client builds, and get back the
//! recorded answer the TypeScript test would have got from Polly.
//!
//! ```no_run
//! use apicity_har::{Recording, RequestBody};
//! # fn main() -> Result<(), apicity_har::HarError> {
//! let mut recording = Recording::load(std::path::Path::new("recording.har"))?;
//! let headers = vec![("content-type".to_string(), "application/json".to_string())];
//! let body = RequestBody::Text("{\"model\":\"x\"}");
//! match recording.answer("POST", "https://api.example.com/v1/chat", &headers, body)? {
//!     Some(answer) => println!("{} {:?}", answer.status, answer.body.map(|b| b.len())),
//!     None => println!("no recorded answer"),
//! }
//! # Ok(())
//! # }
//! ```

use std::collections::HashMap;
use std::path::Path;

use crate::document::read_har;
use crate::error::HarError;
use crate::replay::{
    find_entry_by_id, request_id, response_of, MatchConfig, PollyRequest, RequestBody,
};
use crate::types::{Har, HarEntry};

/// A recorded answer, with where it came from.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Answer {
    /// The position of the answering entry in [`Recording::entries`].
    pub index: usize,
    /// The request's Polly id, equal to the entry's `_id`.
    pub id: String,
    /// The entry's `_order`: how many earlier requests had the same id.
    pub order: u64,
    pub status: u16,
    /// Polly's reason phrase for the status.
    pub status_text: String,
    /// Lower-case names in sorted order; repeated names joined with `","`.
    pub headers: Vec<(String, String)>,
    /// The body bytes, base64 already decoded. `None` when the response has
    /// no body.
    pub body: Option<Vec<u8>>,
}

/// What a recording's own entries say about how it was matched.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct MatchEvidence {
    /// Entries that carry a body and whose `_id` leaves the body out: the
    /// recording was made by `setupPollyForFileUploads` or
    /// `setupPollyIgnoringBody`.
    pub body_ignored: usize,
    /// Entries that carry a body and whose `_id` does not leave it out: the
    /// body was hashed.
    pub body_hashed: usize,
    /// Entries whose stored body holds a summarized-media placeholder and
    /// whose `_id` hashes that stored body: the recording was made by
    /// `setupPollyByStoredBody`.
    pub stored_body: usize,
}

/// True when a stored body holds a placeholder written by
/// `summarize_json_request_body_media`.
fn has_summarized_media(text: &str) -> bool {
    text.contains("<inline ")
        && (text.contains(" data URL — replace with a real URL or upload>")
            || text.contains("<inline base64 data; "))
}

/// The request an entry stores, as a replay request with its body read as
/// text. `headers` has to outlive the returned request.
fn stored_request<'a>(entry: &'a HarEntry, headers: &'a [(String, String)]) -> PollyRequest<'a> {
    let text = entry
        .request
        .post_data
        .as_ref()
        .and_then(|post_data| post_data.text.as_deref());
    PollyRequest {
        method: &entry.request.method,
        url: &entry.request.url,
        headers,
        body: text.map_or(RequestBody::None, RequestBody::Text),
    }
}

/// An entry's request headers as plain pairs.
pub fn stored_headers(entry: &HarEntry) -> Vec<(String, String)> {
    entry
        .request
        .headers
        .iter()
        .map(|header| (header.name.clone(), header.value.clone()))
        .collect()
}

/// Counts, over the entries that carry a body, how many ids include the body
/// and how many leave it out.
///
/// Method, URL and headers are stored as they were hashed, so an id that
/// leaves the body out can always be recomputed. An entry that has a body and
/// whose id is not that one had its body hashed, whether or not the stored
/// text still equals what was sent.
pub fn match_evidence(har: &Har) -> MatchEvidence {
    let ignoring = MatchConfig::harness_ignoring_body();
    let hashed = MatchConfig::harness();
    let mut evidence = MatchEvidence::default();
    for entry in &har.log.entries {
        let Some(post_data) = &entry.request.post_data else {
            continue;
        };
        let headers = stored_headers(entry);
        let stored = stored_request(entry, &headers);
        let Ok(without_body) = request_id(&stored, &ignoring) else {
            continue;
        };
        if entry.id.as_deref() == Some(without_body.as_str()) {
            evidence.body_ignored += 1;
        } else {
            evidence.body_hashed += 1;
            if post_data.text.as_deref().is_some_and(has_summarized_media) {
                if let Ok(with_stored_body) = request_id(&stored, &hashed) {
                    if entry.id.as_deref() == Some(with_stored_body.as_str()) {
                        evidence.stored_body += 1;
                    }
                }
            }
        }
    }
    evidence
}

/// The harness configuration a recording was made under, read off its
/// entries: body ignored when an entry with a body has an id without it,
/// stored body when an entry with summarized inline media hashes to its
/// stored text, otherwise the default raw-body match.
pub fn infer_match_config(har: &Har) -> MatchConfig {
    let evidence = match_evidence(har);
    if evidence.body_ignored > 0 {
        MatchConfig::harness_ignoring_body()
    } else if evidence.stored_body > 0 {
        MatchConfig::harness_stored_body()
    } else {
        MatchConfig::harness()
    }
}

/// A recording and the state of one replay against it.
#[derive(Debug, Clone)]
pub struct Recording {
    har: Har,
    config: MatchConfig,
    /// How many requests each id has had so far.
    seen: HashMap<String, u64>,
}

impl Recording {
    /// Reads a `recording.har` and works out how it matches requests.
    pub fn load(path: &Path) -> Result<Recording, HarError> {
        Ok(Recording::from_har(read_har(path)?))
    }

    /// Wraps a parsed recording, with the configuration its entries show.
    pub fn from_har(har: Har) -> Recording {
        let config = infer_match_config(&har);
        Recording::with_config(har, config)
    }

    /// Wraps a parsed recording under a configuration the caller names.
    pub fn with_config(har: Har, config: MatchConfig) -> Recording {
        Recording {
            har,
            config,
            seen: HashMap::new(),
        }
    }

    /// The name the recording was made under, such as `kie/veo-3`.
    pub fn name(&self) -> Option<&str> {
        self.har.log.recording_name.as_deref()
    }

    pub fn har(&self) -> &Har {
        &self.har
    }

    /// The entries in file order, which is the order they were recorded in.
    pub fn entries(&self) -> &[HarEntry] {
        &self.har.log.entries
    }

    pub fn config(&self) -> &MatchConfig {
        &self.config
    }

    /// True when the recording matches requests without their bodies.
    pub fn ignores_body(&self) -> bool {
        !self.config.body
    }

    /// Starts a new replay: forgets how many requests each id has had.
    pub fn restart(&mut self) {
        self.seen.clear();
    }

    /// The recorded answer of the entry at `index`.
    pub fn answer_at(&self, index: usize) -> Result<Answer, HarError> {
        let entry = self
            .har
            .log
            .entries
            .get(index)
            .ok_or_else(|| HarError::Shape(format!("the recording has no entry {index}")))?;
        let response = response_of(entry)?;
        Ok(Answer {
            index,
            id: entry.id.clone().unwrap_or_default(),
            order: entry.order.unwrap_or(0),
            status: response.status,
            status_text: response.status_text,
            headers: response.headers,
            body: response.body,
        })
    }

    /// The recorded answer to a request, as Polly's replay finds it: the
    /// entry with the request's id and with as many earlier same-id requests
    /// as this replay has made.
    ///
    /// `Ok(None)` is Polly's "Recording for the following request is not
    /// found". The request still counts toward the order of later ones.
    pub fn answer(
        &mut self,
        method: &str,
        url: &str,
        headers: &[(String, String)],
        body: RequestBody<'_>,
    ) -> Result<Option<Answer>, HarError> {
        self.answer_request(&PollyRequest {
            method,
            url,
            headers,
            body,
        })
    }

    /// [`Recording::answer`] for a request already gathered into one value.
    pub fn answer_request(
        &mut self,
        request: &PollyRequest<'_>,
    ) -> Result<Option<Answer>, HarError> {
        let id = request_id(request, &self.config)?;
        let seen = self.seen.entry(id.clone()).or_insert(0);
        let order = if self.config.order { *seen } else { 0 };
        *seen += 1;
        let Some(entry) = find_entry_by_id(&self.har, &id, order) else {
            return Ok(None);
        };
        let index = self
            .har
            .log
            .entries
            .iter()
            .position(|candidate| std::ptr::eq(candidate, entry))
            .unwrap_or(0);
        self.answer_at(index).map(Some)
    }
}
