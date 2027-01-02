//! Inputs from the SSE and YouTube helpers that the public bindings do not
//! export under the names used in the original tests.
use apicity_core::{build_request, Context, Input, ProviderSpec, StreamDecoder};
use serde_json::{json, Value};

fn decode(rule: Value, chunks: &[&str]) -> Vec<Value> {
    let mut decoder = StreamDecoder::new(serde_json::from_value(rule).unwrap());
    let mut items = Vec::new();
    for chunk in chunks {
        items.extend(decoder.feed(chunk.as_bytes()));
    }
    items.extend(decoder.finish());
    assert!(decoder.take_failure().is_none());
    items
}

#[test]
fn raw_sse_reads_only_data_lines_across_chunks() {
    let lines = |chunks: &[&str]| decode(json!({"data":"raw","lines":true}), chunks);
    assert_eq!(
        lines(&[": comment\nevent: update\ndata: payload\n\n"]),
        [json!("payload")]
    );
    assert_eq!(
        lines(&[": comment\nevent: update\ndata: first\ndata: second\n\n"]),
        [json!("first"), json!("second")]
    );
    assert_eq!(lines(&["da", "ta: split"]), [json!("split")]);
    assert!(lines(&["event: no_data"]).is_empty());
}

#[test]
fn sse_events_need_data_and_keep_a_trailing_event() {
    let events = |body: &str| decode(json!({"data":"event"}), &[body]);
    assert_eq!(
        events("event: ping\n\ndata: real\n\n"),
        [json!({"event":"message","data":"real"})]
    );
    for end in ["\n\n", ""] {
        let text = format!(": comment\nevent: custom_event\ndata: {{\"key\":\"value\"}}{end}");
        assert_eq!(
            events(&text),
            [json!({"event":"custom_event","data":r#"{"key":"value"}"#})]
        );
    }
    assert!(events("event: empty_event").is_empty());
}

#[test]
fn empty_youtube_parameters_produce_no_query_suffix() {
    let provider: ProviderSpec =
        serde_json::from_str(include_str!("../../../spec/providers/youtube.json")).unwrap();
    let endpoint = provider
        .endpoints
        .iter()
        .find(|e| e.dot_path == "channels.list")
        .unwrap();
    let binding = endpoint.http.as_ref().unwrap();
    for (params, expected) in [(json!({}), ""), (json!({"mine":true}), "?mine=true")] {
        let input = Input::new(Default::default(), Some(params));
        let req = build_request(binding, &input, &Context::default()).unwrap();
        assert_eq!(
            req.url
                .strip_prefix("https://www.googleapis.com/youtube/v3/channels"),
            Some(expected)
        );
    }
}
