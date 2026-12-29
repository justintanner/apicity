//! YouTube: a video upload that writes its own envelope, captions read off
//! the page a video is watched on, and the public card of a video.

use serde_json::{json, Map, Value};

use super::{field_of, read_like};
use crate::call::{CallState, Driver, Step};
use crate::error::{Error, Result};
use crate::json::{js_coerce, stringify};
use crate::number::{js_number, number_value, text_to_number};
use crate::request::{Blob, Body, Piece, PreparedRequest};
use crate::response::{HttpResponse, Output};
use crate::v8_json;
use crate::web::SearchParams;

const API: &str = "https://www.googleapis.com/youtube/v3";
const BROWSER: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
const BOUNDARY: &str = "foo_bar_baz";
const VIDEO_ID_LENGTH: usize = 11;

fn error(message: impl Into<String>, status: u16) -> Error {
    Error::api("YouTubeError", message, status).with_body(Value::Null)
}

// -- the id of a video ------------------------------------------------------

/// The eleven characters of a video id at the start of `text`.
fn leading_id(text: &str) -> Option<&str> {
    let id = text.get(..VIDEO_ID_LENGTH)?;
    let allowed = |byte: u8| byte.is_ascii_alphanumeric() || matches!(byte, b'_' | b'-');
    id.bytes().all(allowed).then_some(id)
}

/// youtube.ts `extractVideoId`: an id by itself, or the one in an address.
fn video_id_in(text: &str) -> Option<&str> {
    if text.len() == VIDEO_ID_LENGTH && leading_id(text).is_some() {
        return Some(text);
    }
    const BEFORE: [&str; 3] = ["youtube.com/watch?v=", "youtu.be/", "youtube.com/embed/"];
    text.char_indices().find_map(|(at, _)| {
        let rest = BEFORE.iter().find_map(|lead| text[at..].strip_prefix(lead));
        leading_id(rest?)
    })
}

/// The video id of the request, from an id or an address.
fn video_id(state: &CallState) -> Result<String> {
    let told = field_of(state, "videoId")?;
    let given = match told {
        None | Some(Value::Null) => return Err(Error::cannot_read(told, "match")),
        Some(given) => given,
    };
    let text = js_coerce(given);
    let plain = given.is_string() || text.len() == VIDEO_ID_LENGTH;
    if !plain {
        return Err(Error::type_error("input.match is not a function"));
    }
    video_id_in(&text).map(str::to_string).ok_or_else(|| {
        error(
            "Invalid videoId: must be an 11-character YouTube video ID or a full URL",
            400,
        )
    })
}

/// A page asked for the way a browser does.
fn page(url: String) -> PreparedRequest {
    PreparedRequest {
        method: "GET".to_string(),
        url,
        headers: vec![("user-agent".to_string(), BROWSER.to_string())],
        ..PreparedRequest::default()
    }
}

// -- transcripts ------------------------------------------------------------

/// The object a watch page assigns to `ytInitialPlayerResponse`, found by
/// counting braces as the package does: one inside a text counts too.
fn player_response(html: &str) -> Option<Value> {
    let marker = html.find("ytInitialPlayerResponse")?;
    let start = marker + html[marker..].find('{')?;
    let mut depth = 0usize;
    for (at, byte) in html.bytes().enumerate().skip(start) {
        match byte {
            b'{' => depth += 1,
            b'}' => depth -= 1,
            _ => {}
        }
        if depth == 0 {
            return v8_json::parse(&html[start..=at]).ok();
        }
    }
    None
}

/// The caption track in the language asked for, else the first.
fn track<'a>(tracks: &'a [Value], lang: Option<&Value>) -> Option<&'a Value> {
    let lang = lang.and_then(Value::as_str).filter(|lang| !lang.is_empty());
    let spoken = |track: &&Value| track.get("languageCode").and_then(Value::as_str) == lang;
    lang.and_then(|_| tracks.iter().find(spoken))
        .or_else(|| tracks.first())
}

fn decode_entities(text: &str) -> String {
    const ENTITIES: [(&str, &str); 7] = [
        ("&quot;", "\""),
        ("&amp;", "&"),
        ("&lt;", "<"),
        ("&gt;", ">"),
        ("&#39;", "'"),
        ("&#x27;", "'"),
        ("&apos;", "'"),
    ];
    ENTITIES
        .iter()
        .fold(text.to_string(), |text, (entity, plain)| {
            text.replace(entity, plain)
        })
}

/// `parseFloat` of digits and dots: as far as they make one number.
fn leading_float(text: &str) -> f64 {
    let whole = text.find('.').unwrap_or(text.len());
    let end = match text.get(whole + 1..).and_then(|rest| rest.find('.')) {
        Some(second) => whole + 1 + second,
        None => text.len(),
    };
    match text[..end].bytes().any(|byte| byte.is_ascii_digit()) {
        true => text_to_number(&text[..end]),
        false => f64::NAN,
    }
}

/// The last `name="1.5"` of `tag`, with where it starts and ends.
fn last_timing<'a>(tag: &'a str, name: &str) -> Option<(usize, usize, &'a str)> {
    tag.rmatch_indices(name).find_map(|(at, _)| {
        let from = at + name.len();
        let length = tag[from..].find(|ch: char| !ch.is_ascii_digit() && ch != '.')?;
        let closed = length > 0 && tag[from + length..].starts_with('"');
        closed.then(|| (at, from + length + 1, &tag[from..from + length]))
    })
}

/// The start and length in a `<text …>` tag: the last start that a length
/// follows, and the last length after it.
fn timings(tag: &str) -> Option<(&str, &str)> {
    let mut until = tag.len();
    loop {
        let (at, end, start) = last_timing(&tag[..until], "start=\"")?;
        if let Some((_, _, length)) = last_timing(&tag[end..], "dur=\"") {
            return Some((start, length));
        }
        // An earlier start may share its first letters with this one.
        until = at + "start=".len();
    }
}

/// The caption at the start of `rest`, just after `<text`, and how far it
/// reaches.
fn caption(rest: &str) -> Option<(Value, usize)> {
    const CLOSE: &str = "</text>";
    let tag_end = rest.find('>')?;
    let (start, length) = timings(&rest[..tag_end])?;
    let body = &rest[tag_end + 1..];
    let body_end = body.find('<')?;
    let segment = json!({
        "start": number_value(leading_float(start)),
        "duration": number_value(leading_float(length)),
        "text": decode_entities(&body[..body_end]),
    });
    let closed = body[body_end..].starts_with(CLOSE);
    closed.then(|| (segment, tag_end + 1 + body_end + CLOSE.len()))
}

/// youtube.ts `parseTranscriptXml`
fn segments(xml: &str) -> Vec<Value> {
    const OPEN: &str = "<text";
    let mut found = Vec::new();
    let mut at = 0;
    while let Some(next) = xml[at..].find(OPEN) {
        at += next + OPEN.len();
        if let Some((segment, length)) = caption(&xml[at..]) {
            found.push(segment);
            at += length;
        }
    }
    found
}

fn transcript(xml: &str) -> Value {
    let segments = segments(xml);
    let lines: Vec<&str> = segments
        .iter()
        .filter_map(|segment| segment["text"].as_str())
        .collect();
    let plain = lines.join(" ");
    json!({ "segments": segments, "plainText": plain })
}

/// The address of the captions a watch page offers.
fn caption_request(state: &CallState, html: &str) -> Result<PreparedRequest> {
    let player = player_response(html).ok_or_else(|| {
        error(
            "Could not extract player response from watch page. The video may be private, unavailable, or age-restricted.",
            404,
        )
    })?;
    let tracks = player
        .pointer("/captions/playerCaptionsTracklistRenderer/captionTracks")
        .and_then(Value::as_array)
        .map(Vec::as_slice)
        .unwrap_or(&[]);
    let track = track(tracks, field_of(state, "lang")?).ok_or_else(|| {
        error(
            "No captions available for this video. Captions may be disabled or the video may not have any.",
            404,
        )
    })?;
    Ok(PreparedRequest {
        method: "GET".to_string(),
        url: track
            .get("baseUrl")
            .map_or("undefined".to_string(), js_coerce),
        ..PreparedRequest::default()
    })
}

/// youtube.ts `getTranscript`
pub(super) struct Transcript;

impl Driver for Transcript {
    fn start(&self, state: &mut CallState) -> Result<PreparedRequest> {
        let id = video_id(state)?;
        Ok(page(format!("https://www.youtube.com/watch?v={id}")))
    }

    fn advance(&self, state: &mut CallState, response: HttpResponse) -> Result<Step> {
        let asked_for = if state.step == 0 {
            "watch page"
        } else {
            "captions"
        };
        if !response.is_success() {
            let message = format!("Failed to fetch {asked_for}: {}", response.status);
            return Err(error(message, response.status));
        }
        let text = response.text();
        if state.step == 0 {
            return Ok(Step::Send(caption_request(state, &text)?));
        }
        Ok(Step::Done(Output::Json(transcript(&text))))
    }
}

// -- videoMetadata ----------------------------------------------------------

/// `String(data[name] ?? "")`
fn text_field(data: &Value, name: &str) -> Value {
    let value = data.get(name).filter(|value| !value.is_null());
    Value::String(value.map_or(String::new(), js_coerce))
}

/// `Number(data[name] ?? 0)`
fn number_field(data: &Value, name: &str) -> Value {
    let value = data.get(name).filter(|value| !value.is_null());
    value.map_or(json!(0), |value| number_value(js_number(Some(value))))
}

fn metadata(data: &Value) -> Value {
    json!({
        "title": text_field(data, "title"),
        "authorName": text_field(data, "author_name"),
        "authorUrl": text_field(data, "author_url"),
        "type": text_field(data, "type"),
        "html": text_field(data, "html"),
        "width": number_field(data, "width"),
        "height": number_field(data, "height"),
        "thumbnailUrl": text_field(data, "thumbnail_url"),
        "thumbnailWidth": number_field(data, "thumbnail_width"),
        "thumbnailHeight": number_field(data, "thumbnail_height"),
        "providerName": text_field(data, "provider_name"),
        "providerUrl": text_field(data, "provider_url"),
    })
}

/// The JSON of a card, or JavaScript's own error for reading one.
fn card(text: &str) -> Result<Value> {
    match v8_json::parse(text) {
        Ok(Value::Null) => Err(Error::cannot_read(Some(&Value::Null), "title")),
        Ok(data) => Ok(data),
        Err(message) => Err(Error::js("SyntaxError", message)),
    }
}

/// `YouTube metadata request failed: ${error}`
fn metadata_failure(cause: &Error) -> Error {
    let name = cause.name.as_deref().unwrap_or("Error");
    let message = format!("YouTube metadata request failed: {name}: {}", cause.message);
    error(message, 500)
}

/// youtube.ts `getVideoMetadata`
pub(super) struct Metadata;

impl Driver for Metadata {
    fn start(&self, state: &mut CallState) -> Result<PreparedRequest> {
        let id = video_id(state)?;
        Ok(page(format!(
            "https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v={id}&format=json"
        )))
    }

    fn advance(&self, _state: &mut CallState, response: HttpResponse) -> Result<Step> {
        let text = response.text();
        if !response.is_success() {
            let told = v8_json::parse(&text).unwrap_or(Value::Null);
            let message = format!("oEmbed request failed: {}", response.status);
            return Err(error(message, response.status).with_body(told));
        }
        let data = card(&text).map_err(|cause| metadata_failure(&cause))?;
        Ok(Step::Done(Output::Json(metadata(&data))))
    }
}

// -- videos.insert ----------------------------------------------------------

/// The fields that describe the video, in the order they are sent and named.
const RESOURCE: [&str; 4] = ["snippet", "status", "recordingDetails", "localizations"];

fn resource(state: &CallState) -> Result<Map<String, Value>> {
    let mut resource = Map::new();
    for name in RESOURCE {
        if let Some(value) = field_of(state, name)? {
            resource.insert(name.to_string(), value.clone());
        }
    }
    Ok(resource)
}

/// The query of an upload: what it carries and on whose behalf.
fn upload_query(state: &CallState, resource: &Map<String, Value>) -> Result<String> {
    let parts: Vec<&str> = resource.keys().map(String::as_str).collect();
    let mut query = SearchParams::new();
    query.append("uploadType", "multipart".to_string());
    query.append("part", parts.join(","));
    for name in [
        "notifySubscribers",
        "onBehalfOfContentOwner",
        "onBehalfOfContentOwnerChannel",
    ] {
        if let Some(value) = field_of(state, name)? {
            query.append(name, js_coerce(value));
        }
    }
    Ok(query.to_text())
}

/// The description, the video and the boundaries around them.
fn envelope(resource: Map<String, Value>, video: Option<&Value>) -> Result<Vec<Piece>> {
    let video = match video {
        None | Some(Value::Null) => return Err(Error::cannot_read(video, "type")),
        Some(video) => video,
    };
    let (file, own_type) = match Blob::from_value(video) {
        Some(blob) => {
            let own_type = blob.content_type.clone().filter(|own| !own.is_empty());
            (Piece::File(blob), own_type)
        }
        None => (Piece::Text(js_coerce(video)), None),
    };
    let media_type = own_type.unwrap_or("application/octet-stream".to_string());
    let described = stringify(&Value::Object(resource));
    let head = format!(
        "--{BOUNDARY}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n{described}\r\n--{BOUNDARY}\r\nContent-Type: {media_type}\r\n\r\n"
    );
    Ok(vec![
        Piece::Text(head),
        file,
        Piece::Text(format!("\r\n--{BOUNDARY}--")),
    ])
}

/// youtube.ts `videosInsert`
pub(super) struct VideoInsert;

impl Driver for VideoInsert {
    fn start(&self, state: &mut CallState) -> Result<PreparedRequest> {
        let resource = resource(state)?;
        let query = upload_query(state, &resource)?;
        let body = envelope(resource, field_of(state, "video")?)?;
        let base = state.context.base_url.as_deref().unwrap_or(API);
        let base = base.replacen("/youtube/v3", "/upload/youtube/v3", 1);
        let token = state.context.credential.as_deref().unwrap_or("");
        let authorization = format!("Bearer {token}");
        Ok(PreparedRequest {
            method: "POST".to_string(),
            url: format!("{base}/videos?{query}"),
            headers: vec![
                (
                    "authorization".to_string(),
                    authorization.trim_end().to_string(),
                ),
                (
                    "content-type".to_string(),
                    format!("multipart/related; boundary={BOUNDARY}"),
                ),
            ],
            body: Body::Joined(body),
            ..PreparedRequest::default()
        })
    }

    fn advance(&self, state: &mut CallState, response: HttpResponse) -> Result<Step> {
        let answer = read_like(state, "GET", "videos.list", response)?;
        Ok(Step::Done(Output::Json(answer)))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_video_id_is_found_alone_or_in_an_address() {
        let id = "dQw4w9WgXcQ";
        assert_eq!(video_id_in(id), Some(id));
        for address in [
            "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=4",
            "youtu.be/dQw4w9WgXcQ?si=zz",
            "https://youtube.com/embed/dQw4w9WgXcQ",
            // The first address holds no id, so the next one counts.
            "youtu.be/short youtu.be/dQw4w9WgXcQ",
        ] {
            assert_eq!(video_id_in(address), Some(id), "{address}");
        }
        for other in [
            "",
            "dQw4w9WgXc",
            "dQw4w9WgXcQQ",
            "https://x.test/dQw4w9WgXcQ",
            "\u{e9}Qw4w9WgXc",
        ] {
            assert_eq!(video_id_in(other), None, "{other}");
        }
    }

    #[test]
    fn captions_are_read_the_way_the_expression_reads_them() {
        let xml = concat!(
            "<text start=\"0\" dur=\"1.5\">Rock &amp;amp; roll</text>",
            "<text start=\"4\">no length</text>",
            "<text start=\"1\" dur=\"2\" start=\"3\" dur=\"4\">last ones</text>",
            "<text start=\"1\" dur=\"2\" start=\"3\">start before the length</text>",
            "<text start=\"5\" dur=\"1\">a <b>b</b></text>",
            "<text dur=\"1\" start=\"5\">backwards</text>",
            "<text start=\".\" dur=\"1.2.3\">odd</text>",
        );
        let told: Vec<(Value, Value, String)> = segments(xml)
            .into_iter()
            .map(|segment| {
                let text = segment["text"].as_str().unwrap().to_string();
                (segment["start"].clone(), segment["duration"].clone(), text)
            })
            .collect();
        assert_eq!(
            told,
            vec![
                (json!(0), json!(1.5), "Rock &amp; roll".to_string()),
                (json!(3), json!(4), "last ones".to_string()),
                (json!(1), json!(2), "start before the length".to_string()),
                (Value::Null, json!(1.2), "odd".to_string()),
            ]
        );
    }

    #[test]
    fn entities_are_decoded_one_kind_after_the_other() {
        assert_eq!(
            decode_entities("&amp;lt;b&gt; &amp;quot; &#39;&#x27;&apos;"),
            "<b> &quot; '''"
        );
    }

    #[test]
    fn a_player_response_ends_where_the_braces_balance() {
        let html = "x ytInitialPlayerResponse = {\"a\":{\"b\":1}};var c = {};";
        assert_eq!(player_response(html), Some(json!({"a": {"b": 1}})));
        assert_eq!(
            player_response("ytInitialPlayerResponse = {\"a\":\"}\",\"b\":1}"),
            None
        );
        assert_eq!(player_response("ytInitialPlayerResponse = {{}"), None);
        assert_eq!(player_response("{\"a\":1}"), None);
    }
}
