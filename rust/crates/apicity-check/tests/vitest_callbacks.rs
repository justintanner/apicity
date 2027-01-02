//! The original callback fixtures have complete JSON values. Compare
//! the parsed value too, so losing a result URL or a MIDI note fails here.
use apicity_check::Schemas;
use serde_json::{json, Value};
use std::fs;
use std::path::Path;
use std::sync::OnceLock;

fn read(provider: &str) -> Schemas {
    let path = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../spec/schemas")
        .join(format!("{provider}.json"));
    Schemas::read(fs::read_to_string(path).unwrap().leak()).unwrap()
}

fn kie() -> &'static Schemas {
    static DATA: OnceLock<Schemas> = OnceLock::new();
    DATA.get_or_init(|| read("kie"))
}

fn round_trip(schemas: &'static Schemas, name: &str, input: Value) {
    let id = schemas.named()[name];
    let actual = schemas.judge(id, Some(&input)).unwrap().unwrap();
    assert_eq!(actual, input, "{name}");
    assert!(
        schemas.judge(id, Some(&Value::Null)).unwrap().is_err(),
        "{name}"
    );
}

#[test]
fn vendored_chat_fragments() {
    // The Fireworks and OpenAI vendored modules are identical copies
    // of shared/provider-src/chat-fragments-zod.ts. Fireworks exports
    // the two tool schemas. OpenAI also exports all three content parts
    // and uses ChatToolChoiceSchema directly as its tool_choice field.
    let openai = Box::leak(Box::new(read("openai")));
    let fireworks = Box::leak(Box::new(read("fireworks")));
    round_trip(
        openai,
        "OpenAiTextPartSchema",
        json!({
            "type": "text",
            "text": "hello"
        }),
    );
    round_trip(
        openai,
        "OpenAiImageUrlPartSchema",
        json!({
            "type": "image_url",
            "image_url": {
                "url": "https://example.com/image.png",
                "detail": "auto"
            }
        }),
    );
    round_trip(
        openai,
        "OpenAiContentPartSchema",
        json!({
            "type": "text",
            "text": "hello"
        }),
    );
    round_trip(
        fireworks,
        "FireworksToolFunctionSchema",
        json!({
            "name": "lookup",
            "parameters": {
                "type": "object"
            }
        }),
    );
    round_trip(
        fireworks,
        "FireworksToolSchema",
        json!({
            "type": "function",
            "function": {
                "name": "lookup"
            }
        }),
    );
    round_trip(
        openai,
        "OpenAiChatRequestSchema",
        json!({
            "messages": [],
            "tool_choice": "auto"
        }),
    );
    round_trip(
        openai,
        "OpenAiChatRequestSchema",
        json!({
            "messages": [],
            "tool_choice": {
                "type": "function",
                "function": {
                    "name": "lookup"
                }
            }
        }),
    );
}

#[test]
fn flux_kontext_result_urls() {
    round_trip(
        kie(),
        "FluxKontextCallbackPayloadSchema",
        json!({
            "code": 200,
            "msg": "BFL image generated successfully.",
            "data": {
                "taskId": "task12345",
                "info": {
                    "originImageUrl": "https://example.com/original.jpg",
                    "resultImageUrl": "https://example.com/result.jpg"
                }
            }
        }),
    );
    round_trip(
        kie(),
        "FluxKontextCallbackPayloadSchema",
        json!({
            "code": 501,
            "msg": "Image generation task failed",
            "data": {
                "taskId": "task12345",
                "info": {
                    "originImageUrl": "",
                    "resultImageUrl": ""
                }
            }
        }),
    );
}

#[test]
fn gpt_image_callback_info_and_null() {
    round_trip(
        kie(),
        "Gpt4oImageCallbackPayloadSchema",
        json!({
            "code": 200,
            "msg": "success",
            "data": {
                "taskId": "task12345",
                "info": {
                    "result_urls": [
                        "https://example.com/result/image1.png"
                    ]
                }
            }
        }),
    );
    round_trip(
        kie(),
        "Gpt4oImageCallbackPayloadSchema",
        json!({
            "code": 400,
            "msg": "Your content was flagged by OpenAI as violating content policies",
            "data": {
                "taskId": "task12345",
                "info": null
            }
        }),
    );
}

#[test]
fn runway_generate_both_statuses() {
    round_trip(
        kie(),
        "RunwayGenerateCallbackPayloadSchema",
        json!({
            "code": 200,
            "msg": "All generated successfully.",
            "data": {
                "task_id": "ee603959-debb-48d1-98c4-a6d1c717eba6",
                "video_id": "485da89c-7fca-4340-8c04-101025b2ae71",
                "video_url": "https://file.com/k/xxxxxxx.mp4",
                "image_url": "https://file.com/m/xxxxxxxx.png"
            }
        }),
    );
    round_trip(
        kie(),
        "RunwayGenerateCallbackPayloadSchema",
        json!({
            "code": 400,
            "msg": "Inappropriate content detected. Please replace the image or video.",
            "data": {
                "task_id": "ee603959-debb-48d1-98c4-a6d1c717eba6",
                "video_id": "",
                "video_url": "",
                "image_url": ""
            }
        }),
    );
}

#[test]
fn runway_extend_uses_the_same_fields() {
    round_trip(
        kie(),
        "RunwayExtendCallbackPayloadSchema",
        json!({
            "code": 200,
            "msg": "ok",
            "data": {
                "task_id": "t1",
                "video_url": "https://example.com/v.mp4"
            }
        }),
    );
}

#[test]
fn generate_music_callbacks() {
    round_trip(
        kie(),
        "SunoGenerateCallbackPayloadSchema",
        json!({
            "code": 200,
            "msg": "All generated successfully.",
            "data": {
                "callbackType": "complete",
                "task_id": "2fac****9f72",
                "data": [
                    {
                        "id": "e231****-****-****-****-****8cadc7dc",
                        "audio_url": "https://example.cn/****.mp3",
                        "stream_audio_url": "https://example.cn/****",
                        "image_url": "https://example.cn/****.jpeg",
                        "prompt": "[Verse] Night city lights shining bright",
                        "model_name": "chirp-v3-5",
                        "title": "Iron Man",
                        "tags": "electrifying, rock",
                        "createTime": "2025-01-01 00:00:00",
                        "duration": 198.44
                    }
                ]
            }
        }),
    );
    round_trip(
        kie(),
        "SunoGenerateCallbackPayloadSchema",
        json!({
            "code": 501,
            "msg": "Audio generation failed",
            "data": {
                "callbackType": "error",
                "task_id": "2fac****9f72",
                "data": null
            }
        }),
    );
}

#[test]
fn extend_music_callbacks() {
    round_trip(
        kie(),
        "SunoExtendCallbackPayloadSchema",
        json!({
            "code": 200,
            "msg": "Text generation completed.",
            "data": {
                "callbackType": "text",
                "task_id": "2fac****9f72",
                "data": []
            }
        }),
    );
    round_trip(
        kie(),
        "SunoExtendCallbackPayloadSchema",
        json!({
            "code": 501,
            "msg": "Audio generation failed.",
            "data": {
                "callbackType": "error",
                "task_id": "2fac****9f72",
                "data": []
            }
        }),
    );
}

#[test]
fn cover_upload_callbacks() {
    round_trip(
        kie(),
        "SunoUploadCoverCallbackPayloadSchema",
        json!({
            "code": 200,
            "msg": "All generated successfully.",
            "data": {
                "callbackType": "complete",
                "task_id": "2fac****9f72",
                "data": [
                    {
                        "id": "e231****-****-****-****-****8cadc7dc",
                        "audio_url": "https://example.cn/****.mp3",
                        "source_audio_url": "https://example.cn/****.mp3",
                        "stream_audio_url": "https://example.cn/****",
                        "source_stream_audio_url": "https://example.cn/****",
                        "image_url": "https://example.cn/****.jpeg",
                        "source_image_url": "https://example.cn/****.jpeg",
                        "prompt": "[Verse] Night city lights shining bright",
                        "model_name": "chirp-v3-5",
                        "title": "Iron Man",
                        "tags": "electrifying, rock",
                        "createTime": "2025-01-01 00:00:00",
                        "duration": 198.44
                    }
                ]
            }
        }),
    );
    round_trip(
        kie(),
        "SunoUploadCoverCallbackPayloadSchema",
        json!({
            "code": 501,
            "msg": "Audio generation failed.",
            "data": {
                "callbackType": "error",
                "task_id": "2fac****9f72",
                "data": []
            }
        }),
    );
}

#[test]
fn extended_upload_callback() {
    round_trip(
        kie(),
        "SunoUploadExtendCallbackPayloadSchema",
        json!({
            "code": 200,
            "msg": "First track generated successfully.",
            "data": {
                "callbackType": "first",
                "task_id": "2fac****9f72",
                "data": [
                    {
                        "id": "e231****-****-****-****-****8cadc7dc",
                        "audio_url": "https://example.cn/****.mp3",
                        "source_audio_url": "https://example.cn/****.mp3",
                        "stream_audio_url": "https://example.cn/****",
                        "source_stream_audio_url": "https://example.cn/****",
                        "image_url": "https://example.cn/****.jpeg",
                        "source_image_url": "https://example.cn/****.jpeg",
                        "prompt": "[Verse] Night city lights shining bright",
                        "model_name": "chirp-v3-5",
                        "title": "Iron Man",
                        "tags": "electrifying, rock",
                        "createTime": "2025-01-01 00:00:00",
                        "duration": 198.44
                    }
                ]
            }
        }),
    );
}

#[test]
fn instrumental_and_vocals_callbacks() {
    round_trip(
        kie(),
        "SunoAddInstrumentalCallbackPayloadSchema",
        json!({
            "code": 200,
            "msg": "All generated successfully.",
            "data": {
                "callbackType": "complete",
                "task_id": "2fac****9f72",
                "data": [
                    {
                        "id": "e231****-****-****-****-****8cadc7dc",
                        "audio_url": "https://example.cn/****.mp3",
                        "stream_audio_url": "https://example.cn/****",
                        "image_url": "https://example.cn/****.jpeg",
                        "prompt": "[Verse] Night city lights shining bright",
                        "model_name": "chirp-v4-5",
                        "title": "Iron Man",
                        "tags": "electrifying, rock",
                        "createTime": "2025-01-01 00:00:00",
                        "duration": 198.44
                    }
                ]
            }
        }),
    );
    round_trip(
        kie(),
        "SunoAddInstrumentalCallbackPayloadSchema",
        json!({
            "code": 501,
            "msg": "Audio generation failed",
            "data": {
                "callbackType": "error",
                "task_id": "2fac****9f72",
                "data": null
            }
        }),
    );
    round_trip(
        kie(),
        "SunoAddVocalsCallbackPayloadSchema",
        json!({
            "code": 200,
            "msg": "All generated successfully.",
            "data": {
                "callbackType": "complete",
                "task_id": "2fac****9f72",
                "data": [
                    {
                        "id": "e231****-****-****-****-****8cadc7dc",
                        "audio_url": "https://example.cn/****.mp3",
                        "stream_audio_url": "https://example.cn/****",
                        "image_url": "https://example.cn/****.jpeg",
                        "prompt": "[Verse] Night city lights shining bright",
                        "model_name": "chirp-v4-5",
                        "title": "Iron Man",
                        "tags": "electrifying, rock",
                        "createTime": "2025-01-01 00:00:00",
                        "duration": 198.44
                    }
                ]
            }
        }),
    );
    round_trip(
        kie(),
        "SunoAddVocalsCallbackPayloadSchema",
        json!({
            "code": 501,
            "msg": "Audio generation failed",
            "data": {
                "callbackType": "error",
                "task_id": "2fac****9f72",
                "data": null
            }
        }),
    );
}

#[test]
fn cover_image_callbacks() {
    round_trip(
        kie(),
        "SunoCoverCallbackPayloadSchema",
        json!({
            "code": 200,
            "data": {
                "images": [
                    "https://tempfile.aiquickdraw.com/s/1753958521_6c1b3015141849d1a9bf17b738ce9347.png",
                    "https://tempfile.aiquickdraw.com/s/1753958524_c153143acc6340908431cf0e90cbce9e.png"
                ],
                "taskId": "21aee3c3c2a01fa5e030b3799fa4dd56"
            },
            "msg": "success"
        }),
    );
    round_trip(
        kie(),
        "SunoCoverCallbackPayloadSchema",
        json!({
            "code": 501,
            "msg": "Cover generation failed",
            "data": {
                "taskId": "21aee3c3c2a01fa5e030b3799fa4dd56",
                "images": null
            }
        }),
    );
}

#[test]
fn replace_section_callbacks() {
    round_trip(
        kie(),
        "SunoReplaceSectionCallbackPayloadSchema",
        json!({
            "code": 200,
            "msg": "All generated successfully.",
            "data": {
                "callbackType": "complete",
                "task_id": "2fac****9f72",
                "data": [
                    {
                        "id": "e231****-****-****-****-****8cadc7dc",
                        "audio_url": "https://example.cn/****.mp3",
                        "stream_audio_url": "https://example.cn/****",
                        "image_url": "https://example.cn/****.jpeg",
                        "prompt": "A calm and relaxing piano track.",
                        "model_name": "chirp-v3-5",
                        "title": "Relaxing Piano",
                        "tags": "Jazz",
                        "createTime": "2025-01-01 00:00:00",
                        "duration": 198.44
                    }
                ]
            }
        }),
    );
    round_trip(
        kie(),
        "SunoReplaceSectionCallbackPayloadSchema",
        json!({
            "code": 501,
            "msg": "Audio generation failed.",
            "data": {
                "callbackType": "error",
                "task_id": "2fac****9f72",
                "error": "Generation failed due to technical issues"
            }
        }),
    );
}

#[test]
fn vocal_separation_modes() {
    round_trip(
        kie(),
        "SunoVocalSeparationCallbackPayloadSchema",
        json!({
            "code": 200,
            "msg": "vocal separation generated successfully.",
            "data": {
                "task_id": "3e63b4cc88d52611159371f6af5571e7",
                "vocal_separation_info": {
                    "instrumental_url": "https://file.aiquickdraw.com/s/d92a13bf-c6f4-4ade-bb47-f69738435528_Instrumental.mp3",
                    "origin_url": "",
                    "vocal_url": "https://file.aiquickdraw.com/s/3d7021c9-fa8b-4eda-91d1-3b9297ddb172_Vocals.mp3"
                }
            }
        }),
    );
    round_trip(
        kie(),
        "SunoVocalSeparationCallbackPayloadSchema",
        json!({
            "code": 200,
            "msg": "vocal separation generated successfully.",
            "data": {
                "task_id": "e649edb7abfd759285bd41a47a634b10",
                "vocal_separation_info": {
                    "origin_url": "",
                    "backing_vocals_url": "https://file.aiquickdraw.com/s/aadc51a3-4c88-4c8e-a4c8-e867c539673d_Backing_Vocals.mp3",
                    "bass_url": "https://file.aiquickdraw.com/s/a3c2da5a-b364-4422-adb5-2692b9c26d33_Bass.mp3",
                    "brass_url": "https://file.aiquickdraw.com/s/334b2d23-0c65-4a04-92c7-22f828afdd44_Brass.mp3",
                    "drums_url": "https://file.aiquickdraw.com/s/ac75c5ea-ac77-4ad2-b7d9-66e140b78e44_Drums.mp3",
                    "fx_url": "https://file.aiquickdraw.com/s/a8822c73-6629-4089-8f2a-d19f41f0007d_FX.mp3",
                    "guitar_url": "https://file.aiquickdraw.com/s/064dd08e-d5d2-4201-9058-c5c40fb695b4_Guitar.mp3",
                    "keyboard_url": "https://file.aiquickdraw.com/s/adc934e0-df7d-45da-8220-1dba160d74e0_Keyboard.mp3",
                    "percussion_url": "https://file.aiquickdraw.com/s/0f70884d-047c-41f1-a6d0-7044618b7dc6_Percussion.mp3",
                    "strings_url": "https://file.aiquickdraw.com/s/49829425-a5b0-424e-857a-75d4c63a426b_Strings.mp3",
                    "synth_url": "https://file.aiquickdraw.com/s/56b2d94a-eb92-4d21-bc43-3460de0c8348_Synth.mp3",
                    "vocal_url": "https://file.aiquickdraw.com/s/07420749-29a2-4054-9b62-e6a6f8b90ccb_Vocals.mp3",
                    "woodwinds_url": "https://file.aiquickdraw.com/s/d81545b1-6f94-4388-9785-1aaa6ecabb02_Woodwinds.mp3"
                }
            }
        }),
    );
    round_trip(
        kie(),
        "SunoVocalSeparationCallbackPayloadSchema",
        json!({
            "code": 200,
            "msg": "vocal Removal generated successfully.",
            "data": {
                "task_id": "7220be2955295dda60de46ec6e4ead4c",
                "vocal_removal_info": {
                    "origin_data": [
                        {
                            "extract": {
                                "duration": 194.92,
                                "audio_url": "https://tempfile.aiquickdraw.com/r/eb7d0f18-8349-4735-a65e-1812705d5ddf_Lead Vocal.mp3",
                                "stem_type_group_name": "Lead Vocal",
                                "id": "eb7d0f18-8349-4735-a65e-1812705d5ddf"
                            },
                            "remove": {
                                "duration": 194.92,
                                "audio_url": "https://tempfile.aiquickdraw.com/r/706d32df-e988-412e-bce4-42c9302e5478_Lead Vocal.mp3",
                                "stem_type_group_name": "Lead Vocal",
                                "id": "706d32df-e988-412e-bce4-42c9302e5478"
                            }
                        }
                    ]
                }
            }
        }),
    );
    round_trip(
        kie(),
        "SunoVocalSeparationCallbackPayloadSchema",
        json!({
            "code": 500,
            "msg": "Vocal separation failed",
            "data": {
                "task_id": "3e63b4cc88d52611159371f6af5571e7",
                "vocal_separation_info": null
            }
        }),
    );
}

#[test]
fn midi_note_time_types() {
    round_trip(
        kie(),
        "SunoMidiCallbackPayloadSchema",
        json!({
            "code": 200,
            "msg": "success",
            "data": {
                "taskId": "5c79****be8e",
                "state": "complete",
                "instruments": [
                    {
                        "name": "Drums",
                        "notes": [
                            {
                                "pitch": 73,
                                "start": "0.036458333333333336",
                                "end": "0.18229166666666666",
                                "velocity": 1
                            },
                            {
                                "pitch": 61,
                                "start": 0.046875,
                                "end": "0.19270833333333334",
                                "velocity": 1
                            }
                        ]
                    }
                ]
            }
        }),
    );
    round_trip(
        kie(),
        "SunoMidiCallbackPayloadSchema",
        json!({
            "code": 500,
            "msg": "MIDI generation failed",
            "data": {
                "taskId": "5c79****be8e"
            }
        }),
    );
}

#[test]
fn wav_callbacks() {
    round_trip(
        kie(),
        "SunoWavCallbackPayloadSchema",
        json!({
            "code": 200,
            "msg": "success",
            "data": {
                "audioWavUrl": "https://example.com/s/04e6****e727.wav",
                "task_id": "988e****c8d3"
            }
        }),
    );
    round_trip(
        kie(),
        "SunoWavCallbackPayloadSchema",
        json!({
            "code": 500,
            "msg": "Internal Error - Please try again later",
            "data": {
                "audioWavUrl": null,
                "task_id": "988e****c8d3"
            }
        }),
    );
}

#[test]
fn lyrics_callbacks() {
    round_trip(
        kie(),
        "SunoLyricsCallbackPayloadSchema",
        json!({
            "code": 200,
            "msg": "All generated successfully.",
            "data": {
                "callbackType": "complete",
                "task_id": "3b66882fde0a5d398bd269cab6d9542b",
                "data": [
                    {
                        "error_message": "",
                        "status": "complete",
                        "text": "[Verse]\nMoonlight spreads across the windowsill",
                        "title": "Starry Night Dreams"
                    }
                ]
            }
        }),
    );
    round_trip(
        kie(),
        "SunoLyricsCallbackPayloadSchema",
        json!({
            "code": 400,
            "msg": "Song Description flagged for moderation",
            "data": {
                "callbackType": "complete",
                "task_id": "3b66882fde0a5d398bd269cab6d9542b",
                "data": null
            }
        }),
    );
}

#[test]
fn music_video_callbacks() {
    round_trip(
        kie(),
        "SunoMp4CallbackPayloadSchema",
        json!({
            "code": 200,
            "msg": "success",
            "data": {
                "task_id": "task_id_5bbe7721119d",
                "video_url": "video_url_847715e66259"
            }
        }),
    );
    round_trip(
        kie(),
        "SunoMp4CallbackPayloadSchema",
        json!({
            "code": 500,
            "msg": "Internal Error - Please try again later",
            "data": {
                "task_id": "task_id_5bbe7721119d",
                "video_url": null
            }
        }),
    );
}

#[test]
fn voice_generation_callbacks() {
    round_trip(
        kie(),
        "SunoVoiceGenerateCallbackPayloadSchema",
        json!({
            "code": 200,
            "msg": "success",
            "data": {
                "taskId": "xxx_task_id_xxx",
                "voiceId": "voice_xxx",
                "status": "success",
                "errorCode": null,
                "errorMessage": ""
            }
        }),
    );
    round_trip(
        kie(),
        "SunoVoiceGenerateCallbackPayloadSchema",
        json!({
            "code": 500,
            "msg": "Voice generation failed",
            "data": {
                "taskId": "xxx_task_id_xxx",
                "voiceId": null,
                "status": "fail",
                "errorCode": 500,
                "errorMessage": "Voice generation failed"
            }
        }),
    );
}

#[test]
fn voice_validation_callbacks() {
    round_trip(
        kie(),
        "SunoVoiceValidateCallbackPayloadSchema",
        json!({
            "code": 200,
            "msg": "success",
            "data": {
                "taskId": "xxx_task_id_xxx",
                "validateInfo": "Harmonies fill the air with joyful melodies tonight",
                "status": "wait_validating",
                "errorCode": null,
                "errorMessage": ""
            }
        }),
    );
    round_trip(
        kie(),
        "SunoVoiceValidateCallbackPayloadSchema",
        json!({
            "code": 500,
            "msg": "Validation phrase generation failed",
            "data": {
                "taskId": "xxx_task_id_xxx",
                "validateInfo": null,
                "status": "processing_validate_fail",
                "errorCode": 500,
                "errorMessage": "Failed to generate validation phrase"
            }
        }),
    );
}

#[test]
fn add_vocals_requires_nonempty_negative_tags() {
    let id = kie().endpoint("POST api.v1.generate.addVocals").unwrap();
    let mut payload = json!({
        "uploadUrl": "https://example.com/instrumental.mp3",
        "prompt": "A calm vocal about summer dreams",
        "title": "Summer Dreams",
        "style": "soft pop",
        "negativeTags": "heavy metal, strong drum beats",
        "callBackUrl": "https://example.com/cb",
        "model": "V4_5PLUS"
    });
    let accepted = kie().judge(id, Some(&payload)).unwrap().unwrap();
    assert_eq!(accepted["negativeTags"], payload["negativeTags"]);
    payload["negativeTags"] = json!("");
    let issues = kie().judge(id, Some(&payload)).unwrap().unwrap_err();
    assert!(issues
        .iter()
        .any(|issue| issue.as_object()["path"] == json!(["negativeTags"])));
}
