//! Every committed Polly recording, read and checked against itself.
//!
//! The recordings under `tests/recordings` were written by Polly through
//! `tests/harness.ts`. They are the ground truth for four things this crate
//! ports: the HAR shape, Polly's writer, Polly's request identity and the
//! answer a replay hands back. Run with `--nocapture` to see the counts.

mod common;

use std::collections::{BTreeMap, BTreeSet, HashMap};

use apicity_har::js::{base64, json};
use apicity_har::{
    har_to_value, infer_match_config, match_evidence, parse_document, polly_entry_id,
    polly_recording_dir, request_id, response_of, write_capture_document, write_polly_document,
    write_polly_har, HarEntry, MatchConfig, Recording,
};
use common::{corpus, sent_request, with_request, Loaded, SentBody};

/// The entries whose hashed body is in neither the recording nor the
/// repository, as `(recording name, entry index)`.
///
/// `meta/media-publish` entry 0 uploaded `tests/fixtures/jump.mp4`
/// (1,318,021 bytes) to a file host. The fixture was deleted in 8ee4c221e
/// (`RETIRED_INPUTS["jump.mp4"]` in `tests/retired-input-helpers.ts`), and the
/// test that owns the recording no longer makes that request. With the bytes
/// taken from git history the id does reproduce.
const BODIES_NOT_IN_THE_TREE: &[(&str, usize)] = &[("meta/media-publish", 0)];

/// How one recording file compares with what the writers produce.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
enum WriterMatch {
    /// Polly's writer reproduces the file from the typed model.
    Polly,
    /// Only a writer that keeps key order reproduces it: the file was edited
    /// by hand or written by another tool.
    KeyOrderKept,
    /// No writer reproduces it.
    Neither,
}

fn writer_match(recording: &Loaded) -> WriterMatch {
    let document = parse_document(&recording.text).expect("a recording is JSON");
    let typed = har_to_value(&recording.har).expect("the typed model serializes");
    assert!(
        json::same_json(&typed, &document),
        "{}: the typed model does not round-trip the file's JSON",
        recording.relative
    );
    let from_typed = write_polly_har(&recording.har).expect("the typed model serializes");
    let from_document = write_polly_document(&document);
    assert_eq!(
        from_typed, from_document,
        "{}: the typed model and the document write differently",
        recording.relative
    );
    if from_typed == recording.text {
        return WriterMatch::Polly;
    }
    if write_capture_document(&document) == recording.text {
        return WriterMatch::KeyOrderKept;
    }
    WriterMatch::Neither
}

#[test]
fn every_recording_parses_and_round_trips() {
    let recordings = corpus();
    assert!(
        recordings.len() >= 1226,
        "expected the committed recordings, found {}",
        recordings.len()
    );
    let mut counts: BTreeMap<WriterMatch, Vec<&str>> = BTreeMap::new();
    let mut entries = 0;
    for recording in recordings {
        entries += recording.har.log.entries.len();
        counts
            .entry(writer_match(recording))
            .or_default()
            .push(&recording.relative);
    }
    let polly = counts.get(&WriterMatch::Polly).map_or(0, Vec::len);
    let kept = counts
        .get(&WriterMatch::KeyOrderKept)
        .cloned()
        .unwrap_or_default();
    let neither = counts
        .get(&WriterMatch::Neither)
        .cloned()
        .unwrap_or_default();
    eprintln!(
        "recordings: {} files, {entries} entries; typed model equal to the file's JSON: {}; \
         byte-identical through Polly's writer: {polly}; only through the key-order-keeping \
         writer: {} {kept:?}; through neither: {} {neither:?}",
        recordings.len(),
        recordings.len(),
        kept.len(),
        neither.len()
    );
    // Polly wrote every recording that carries `timings` on each entry and
    // `pages` on its log; the others were written by hand.
    for recording in recordings {
        let hand_written = recording.har.log.pages.is_none()
            || recording.har.log.comment.is_some()
            || recording
                .har
                .log
                .entries
                .iter()
                .any(|entry| entry.timings.is_none());
        if !hand_written {
            continue;
        }
        eprintln!("  hand-written: {}", recording.relative);
    }
    assert!(
        polly * 100 >= recordings.len() * 99,
        "Polly's writer reproduces only {polly} of {} recordings",
        recordings.len()
    );
}

#[test]
fn every_recording_sits_in_the_directory_of_its_name() {
    for recording in corpus() {
        let expected = format!(
            "tests/recordings/{}/recording.har",
            polly_recording_dir(recording.name())
        );
        assert_eq!(recording.relative, expected, "{}", recording.name());
    }
}

/// The ids the port of `pollyEntryId` gives an entry with and without its
/// body.
fn ported_ids(entry: &HarEntry) -> (String, String) {
    let with_body = polly_entry_id(&entry.request, &MatchConfig::harness().identity_options());
    let without_body = polly_entry_id(
        &entry.request,
        &MatchConfig::harness_ignoring_body().identity_options(),
    );
    (
        with_body.expect("a recorded URL parses"),
        without_body.expect("a recorded URL parses"),
    )
}

#[test]
fn the_entry_id_port_agrees_with_the_request_id() {
    // `polly_entry_id` reads the URL with the WHATWG parser, as `polly.ts`
    // does; `request_id` reads it as Polly does. On recorded URLs both must
    // give one answer.
    let (mut entries, mut with_body, mut without_body) = (0, 0, 0);
    for recording in corpus() {
        for entry in &recording.har.log.entries {
            entries += 1;
            let ported = ported_ids(entry);
            let stored = SentBody::Text(
                entry
                    .request
                    .post_data
                    .as_ref()
                    .and_then(|post_data| post_data.text.clone())
                    .unwrap_or_default(),
            );
            let live = (
                with_request(entry, &stored, |request| {
                    request_id(request, &MatchConfig::harness())
                }),
                with_request(entry, &stored, |request| {
                    request_id(request, &MatchConfig::harness_ignoring_body())
                }),
            );
            assert_eq!(
                (Ok(ported.0.clone()), Ok(ported.1.clone())),
                live,
                "{} {}",
                recording.relative,
                entry.request.url
            );
            let id = entry.id.as_deref().unwrap_or("");
            if ported.0 == id {
                with_body += 1;
            } else if ported.1 == id {
                without_body += 1;
            }
        }
    }
    eprintln!(
        "pollyEntryId port over stored fields: {entries} entries, {with_body} equal `_id` with \
         the body, {without_body} more without it, {} with neither",
        entries - with_body - without_body
    );
}

#[test]
fn every_entry_id_is_reproduced() {
    let mut by_recovery: BTreeMap<String, usize> = BTreeMap::new();
    let mut lost: BTreeSet<(String, usize)> = BTreeSet::new();
    let mut body_ignored: Vec<&str> = Vec::new();
    let mut mixed: Vec<&str> = Vec::new();
    let mut sources: BTreeMap<String, usize> = BTreeMap::new();
    let mut entries = 0;
    for recording in corpus() {
        let evidence = match_evidence(&recording.har);
        let config = infer_match_config(&recording.har);
        if !config.body {
            body_ignored.push(recording.name());
        }
        if evidence.body_ignored > 0 && evidence.body_hashed > 0 {
            mixed.push(recording.name());
        }
        for index in 0..recording.har.log.entries.len() {
            entries += 1;
            let Some(sent) = sent_request(recording, index, &config) else {
                lost.insert((recording.name().to_string(), index));
                continue;
            };
            *by_recovery
                .entry(format!("{:?}", sent.recovery))
                .or_default() += 1;
            for source in sent.sources {
                *sources.entry(source).or_default() += 1;
            }
        }
    }
    eprintln!(
        "request ids: {entries} entries; reproduced {} {by_recovery:?}; not reproducible from \
         the tree: {lost:?}",
        entries - lost.len()
    );
    eprintln!(
        "recordings matched without the body: {}; with both kinds of evidence: {mixed:?}",
        body_ignored.len()
    );
    eprintln!("bytes put back from: {sources:?}");
    let expected: BTreeSet<(String, usize)> = BODIES_NOT_IN_THE_TREE
        .iter()
        .map(|(name, index)| ((*name).to_string(), *index))
        .collect();
    assert_eq!(
        lost, expected,
        "every entry's `_id` must be reproduced from its request; for a new upload, add the \
         bytes the test builds to INLINE_BODIES in tests/common/mod.rs"
    );
    assert!(
        mixed.is_empty(),
        "a recording is matched one way: {mixed:?}"
    );
}

#[test]
fn every_response_decodes() {
    let (mut entries, mut bodies, mut bytes, mut base64_bodies, mut no_body) = (0, 0, 0usize, 0, 0);
    let mut size_differs = 0;
    let mut statuses: BTreeMap<u16, usize> = BTreeMap::new();
    for recording in corpus() {
        for entry in &recording.har.log.entries {
            entries += 1;
            let response = response_of(entry)
                .unwrap_or_else(|error| panic!("{}: {error}", recording.relative));
            *statuses.entry(response.status).or_default() += 1;
            let content = &entry.response.content;
            let Some(body) = response.body else {
                no_body += 1;
                assert!(
                    content.text.is_none()
                        || (response.status == 204 && content.text.as_deref() == Some("")),
                    "{}: a recorded text was dropped",
                    recording.relative
                );
                continue;
            };
            bodies += 1;
            bytes += body.len();
            let text = content.text.as_deref().expect("a body comes from a text");
            if content.encoding.is_some() {
                base64_bodies += 1;
                assert_eq!(base64::encode(&body), text, "{}", recording.relative);
            } else {
                assert_eq!(body, text.as_bytes(), "{}", recording.relative);
            }
            // `content.size` is what Polly measured before the harness
            // redacted the body, so it is counted, not asserted.
            if content.size.and_then(|size| usize::try_from(size).ok()) != Some(body.len()) {
                size_differs += 1;
            }
        }
    }
    eprintln!(
        "responses: {entries} entries, {bodies} bodies ({bytes} bytes, {base64_bodies} from \
         base64), {no_body} without a body; {size_differs} whose `content.size` is not the \
         body's length; statuses {statuses:?}"
    );
}

/// Replays one recording against itself: every entry's request, in file
/// order, must be answered by that entry.
fn replay_recording(recording: &Loaded, misplaced: &mut Vec<String>) -> usize {
    let mut replay = Recording::from_har(recording.har.clone());
    let config = replay.config().clone();
    let mut answered = 0;
    for index in 0..recording.har.log.entries.len() {
        let entry = &recording.har.log.entries[index];
        let Some(sent) = sent_request(recording, index, &config) else {
            continue;
        };
        let answer = with_request(entry, &sent.body, |request| replay.answer_request(request))
            .unwrap_or_else(|error| panic!("{}: {error}", recording.relative));
        let Some(answer) = answer else {
            misplaced.push(format!("{}[{index}] found no answer", recording.relative));
            continue;
        };
        if answer.index != index {
            misplaced.push(format!(
                "{}[{index}] was answered by entry {}",
                recording.relative, answer.index
            ));
            continue;
        }
        let expected = response_of(entry).expect("a recorded response decodes");
        assert_eq!(answer.status, expected.status);
        assert_eq!(answer.headers, expected.headers);
        assert_eq!(answer.body, expected.body);
        answered += 1;
    }
    answered
}

#[test]
fn every_recording_replays_itself() {
    let mut misplaced: Vec<String> = Vec::new();
    let mut answered = 0;
    let mut entries = 0;
    for recording in corpus() {
        entries += recording.har.log.entries.len();
        answered += replay_recording(recording, &mut misplaced);
    }
    eprintln!(
        "self-replay: {answered} of {entries} entries answered by themselves; {} not: {:?}",
        misplaced.len(),
        &misplaced[..misplaced.len().min(20)]
    );
    let allowed = BODIES_NOT_IN_THE_TREE.len();
    assert!(
        misplaced.is_empty() && answered + allowed == entries,
        "{} entries were not answered by themselves",
        entries - answered
    );
}

#[test]
fn ids_and_orders_are_unique_within_a_recording() {
    for recording in corpus() {
        let mut seen: HashMap<(&str, u64), usize> = HashMap::new();
        for (index, entry) in recording.har.log.entries.iter().enumerate() {
            let key = (
                entry.id.as_deref().expect("a Polly entry has an `_id`"),
                entry.order.expect("a Polly entry has an `_order`"),
            );
            assert!(
                seen.insert(key, index).is_none(),
                "{}: entry {index} repeats an (_id, _order)",
                recording.relative
            );
        }
    }
}
