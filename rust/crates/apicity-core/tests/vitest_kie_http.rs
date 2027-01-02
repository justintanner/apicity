//! Exercise the same header and answer handling without a transport.
use apicity_core::{build_request, Call, Catalog, Context, HttpResponse, Input, Output, Step};
use serde_json::{json, Value};

fn catalog() -> Catalog {
    Catalog::from_json([include_str!("../../../spec/providers/kie.json")]).unwrap()
}

#[test]
fn post_uses_the_supplied_bearer_credential() {
    let providers = catalog();
    let endpoint = providers
        .endpoint("kie", "POST", "api.v1.generate")
        .unwrap();
    let http = endpoint.http.as_ref().unwrap();
    let surface: Value =
        serde_json::from_str(include_str!("../../../spec/surface/kie.json")).unwrap();
    assert_eq!(surface["headers"]["authorization"], "Authorization");

    // The helper test makes an empty POST to /test. Keep the actual KIE
    // header rules, then exercise the Suno endpoint at its original URL.
    let mut helper = http.clone();
    helper.url = "https://api.kie.ai/test".to_owned();
    let song = json!({
        "prompt": "A happy pop song about summer",
        "model": "V4",
        "instrumental": false,
        "customMode": true,
        "callBackUrl": "https://example.com/cb"
    });
    for (binding, body, key, expected) in [
        (&helper, None, "my-api-key", "Bearer my-api-key"),
        (http, Some(song), "test-api-key", "Bearer test-api-key"),
    ] {
        let input = Input::new(Default::default(), body);
        let request = build_request(binding, &input, &Context::with_credential(key)).unwrap();
        assert_eq!(request.method, "POST");
        assert_eq!(request.url, binding.url);
        let auth: Vec<_> = request
            .headers
            .iter()
            .filter(|(name, _)| name == "authorization")
            .map(|(_, value)| value.as_str())
            .collect();
        assert_eq!(auth, [expected]);
    }
}

#[test]
fn midi_record_info_returns_the_complete_nested_answer() {
    let providers = catalog();
    let provider = providers.provider("kie").unwrap();
    let endpoint = providers
        .endpoint("kie", "GET", "api.v1.midi.recordInfo")
        .unwrap();
    let mut input = Input::default();
    input.positional.insert("taskId".into(), "task-1".into());
    let (mut call, request) = Call::start(
        provider,
        endpoint,
        input,
        Context::with_credential("test-api-key"),
    )
    .unwrap();
    assert_eq!(
        request.url,
        "https://api.kie.ai/api/v1/midi/record-info?taskId=task-1"
    );
    let populated = json!({
        "code": 200,
        "msg": "success",
        "data": {
            "taskId": "5c79****be8e",
            "recordTaskId": -1,
            "audioId": "e231****-****-****-****-****8cadc7dc",
            "callbackUrl": "https://example.callback",
            "completeTime": 1760335255000_i64,
            "createTime": 1760335251000_i64,
            "successFlag": 1,
            "errorCode": null,
            "errorMessage": null,
            "midiData": {
                "state": "complete",
                "instruments": [{
                    "name": "Drums",
                    "notes": [{
                        "pitch": 73,
                        "start": 0.036458333333333336,
                        "end": 0.18229166666666666,
                        "velocity": 1
                    }]
                }]
            }
        }
    });
    let answer = HttpResponse::new(200, vec![], serde_json::to_vec(&populated).unwrap());
    let Step::Done(Output::Json(result)) = call.advance(answer).unwrap() else {
        panic!("record info must finish with JSON");
    };
    assert_eq!(result, populated);
}
