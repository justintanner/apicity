//! Differential and invariant Rust tests for the S6a vitest command-line
//! suite: discovery, grammar, argument binding, file input, output, downloads,
//! flow2api, ids-in-addresses, and google-veo.
//!
//! Each differential case runs the real `apicity` binary against the
//! TypeScript CLI's committed answer in `rust/spec/oracle/vitest_discovery.jsonl.gz`
//! (`APICITY_ORACLE=write` regenerates it from Node). Every test runs inside
//! the loopback-only network jail with no Node required.

#![cfg(unix)]

use std::collections::{BTreeMap, BTreeSet};
use std::fs;
use std::os::unix::fs::{symlink, PermissionsExt};
use std::path::Path;
use std::sync::Arc;

use crate::common;
use common::calls::{run_call, to_server, with_media, Call, NamedResponder};
use common::oracle::Oracle;
use common::server::{Answer, Pace, Seen, Server};
use common::sweep::Swept;
use common::tokens::{grant, grant_payload, now_seconds, SECRET};
use common::vectors::{
    calls_named, first_of_each_provider, loose_headers, ordinary_answer, recorded, with_credentials,
};
use common::{both_forms, case, line, repo_root, run, run_in, Case, Cli, Sandbox};
use serde_json::{json, Value};

static ORACLE: Oracle = Oracle::new(module_path!());

const FAKE: &str = "test-key";

fn answered(cases: Vec<Case>) -> Vec<Call> {
    cases
        .into_iter()
        .map(|case| Call::new(case, Answer::json(r#"{"ok":true}"#)))
        .collect()
}

// ---------------------------------------------------------------------------
// tests/integration/google-veo.test.ts
// ---------------------------------------------------------------------------

#[test]
fn google_veo_fetch_operation_not_found() {
    let call = Call::new(
        to_server(case(&[
            "google",
            "v1.projects.locations.publishers.google.models.fetchPredictOperation",
            "--project",
            "apicity-youtube",
            "--location",
            "us-central1",
            "--model",
            "veo-3.1-lite-generate-001",
            "--data",
            r#"{"operationName":"projects/apicity-youtube/locations/us-central1/publishers/google/models/veo-3.1-lite-generate-001/operations/00000000-0000-0000-0000-000000000000"}"#,
        ]))
        .env("GOOGLE_API_KEY", FAKE),
        Answer::status_json(
            404,
            r#"{"error":{"code":404,"message":"Operation not found.","status":"NOT_FOUND"}}"#,
        ),
    );
    ORACLE.assert_same_calls("google veo fetchPredictOperation 404", vec![call]);
}

#[test]
fn google_veo_predict_and_saves_mp4() {
    // Minimal ftyp MP4 header bytes encoded as base64 ("AAAAIGZ0eXBpc29tAA==").
    let predict = Call::new(
        to_server(case(&[
            "google",
            "v1.projects.locations.publishers.google.models.predictLongRunning",
            "--project",
            "apicity-youtube",
            "--location",
            "us-central1",
            "--model",
            "veo-3.1-lite-generate-001",
            "--data",
            r#"{"instances":[{"prompt":"A red paper boat drifts slowly across a still pond."}],"parameters":{"aspectRatio":"16:9","durationSeconds":4,"resolution":"720p","generateAudio":false,"sampleCount":1}}"#,
        ]))
        .env("GOOGLE_API_KEY", FAKE),
        Answer::json(
            r#"{"name":"projects/apicity-youtube/locations/us-central1/publishers/google/models/veo-3.1-lite-generate-001/operations/op-1"}"#,
        ),
    );
    let fetch_done = Call::new(
        to_server(case(&[
            "google",
            "v1.projects.locations.publishers.google.models.fetchPredictOperation",
            "--project",
            "apicity-youtube",
            "--location",
            "us-central1",
            "--model",
            "veo-3.1-lite-generate-001",
            "--data",
            r#"{"operationName":"projects/apicity-youtube/locations/us-central1/publishers/google/models/veo-3.1-lite-generate-001/operations/op-1"}"#,
            "--output-dir",
            "out",
        ]))
        .env("GOOGLE_API_KEY", FAKE),
        Answer::json(
            r#"{"name":"projects/apicity-youtube/locations/us-central1/publishers/google/models/veo-3.1-lite-generate-001/operations/op-1","done":true,"response":{"videos":[{"mimeType":"video/mp4","bytesBase64Encoded":"AAAAIGZ0eXBpc29tAA=="}]}}"#,
        ),
    );
    ORACLE.assert_same_calls("google veo predict and save MP4", vec![predict, fetch_done]);
}

// ---------------------------------------------------------------------------
// tests/unit/cli-argument-binding.test.ts
// ---------------------------------------------------------------------------

#[test]
fn cli_argument_binding_x_media_id() {
    let x = |extra: &[&str]| {
        let mut c = to_server(case(&["x", "v2.media.upload", "--method", "GET"]))
            .env("X_ACCESS_TOKEN", FAKE);
        for word in extra {
            c = c.arg(word);
        }
        c
    };
    let x_no_creds = |extra: &[&str]| {
        let mut c = to_server(case(&["x", "v2.media.upload", "--method", "GET"]));
        for word in extra {
            c = c.arg(word);
        }
        c
    };
    let cases = vec![
        // All seven valid spellings.
        x(&["--data", r#"{"media_id":"123"}"#]),
        x(&["--data", r#"{"mediaId":"123"}"#]),
        x(&["--mediaId", "123"]),
        x(&["--media_id=123"]),
        x(&["--media_id", "123", "--data", r#"{"media_id":"other"}"#]),
        x(&["--media_id", "123", "--mediaId", "123"]),
        x(&["--data", r#""123""#]),
        // Large quoted media ID preserves every digit.
        x(&["--data", r#"{"media_id":"1880028106020515841"}"#]),
        // Numeric media IDs refused.
        x(&["--data", r#"{"media_id":1880028106020515840}"#]),
        x(&["--data", "123"]),
        // Unknown flag usage hint names both accepted flags.
        x(&["--unknown", "123"]),
        // Conflicting spellings rejected before credentials.
        x_no_creds(&["--mediaId", "1", "--media_id", "2"]),
        x_no_creds(&["--mediaId", "1", "--data", r#"{"media_id":"2"}"#]),
        // Missing, conflicting in --data, and stray field refused.
        x(&[]),
        x(&["--data", r#"{"media_id":"1","mediaId":"2"}"#]),
        x(&["--data", r#"{"media_id":"1","command":"STATUS"}"#]),
    ];
    ORACLE.assert_same_calls("x v2.media.upload argument binding", answered(cases));
}

#[test]
fn cli_argument_binding_x_media_id_paygate() {
    let armed = |extra: &[&str]| {
        let mut c = to_server(case(&[
            "x",
            "v2.media.upload",
            "--method",
            "GET",
            "--paygate-secret-file",
            "paygate.secret",
        ]))
        .env("X_ACCESS_TOKEN", FAKE)
        .file("work/paygate.secret", "made-up-shared-secret\n");
        for word in extra {
            c = c.arg(word);
        }
        c
    };
    let same_id: Vec<Case> = vec![
        armed(&["--data", r#"{"media_id":"123"}"#]),
        armed(&["--data", r#"{"mediaId":"123"}"#]),
        armed(&["--mediaId", "123"]),
        armed(&["--media_id", "123"]),
        armed(&["--data", r#""123""#]),
    ];
    let other_id = armed(&["--media_id", "124"]);

    let mut all = same_id.clone();
    all.push(other_id.clone());
    ORACLE.assert_same_calls("x v2.media.upload paygate requestHash", answered(all));

    // Also prove directly on the Rust CLI that all five spellings produce one
    // identical requestHash and a different id produces a different hash.
    let hash_of = |c: &Case| -> String {
        let out = run(Cli::Rust, c);
        assert_eq!(out.code, 4, "{}", out.stderr);
        let v: Value = serde_json::from_str(out.stderr.trim()).expect("JSON error envelope");
        assert_eq!(v["code"], "paygate");
        v["meta"]["requestHash"]
            .as_str()
            .expect("requestHash present")
            .to_string()
    };
    let expected = hash_of(&same_id[0]);
    assert!(expected.starts_with("sha256:"), "{expected}");
    for c in &same_id[1..] {
        assert_eq!(hash_of(c), expected, "{}", c.label());
    }
    assert_ne!(hash_of(&other_id), expected);
}

#[test]
fn cli_argument_binding_xai_file_ids() {
    // managementApi.x.ai ignores --base-url, so --verbose proves the exact
    // built query string before the network jail refuses the outbound socket.
    let xai = |extra: &[&str]| {
        let mut c = case(&[
            "xai",
            "managementApi.v1.collections.documents.batchGet",
            "--collectionId",
            "c1",
            "--verbose",
        ])
        .env("XAI_API_KEY", FAKE);
        for word in extra {
            c = c.arg(word);
        }
        c
    };
    let cases = vec![
        xai(&["--data", r#"{"fileIds":["f1","f2"]}"#]),
        xai(&["--data", r#"{"file_ids":["f1","f2"]}"#]),
        xai(&["--data", r#"["f1","f2"]"#]),
        xai(&["--fileIds", "f1"]),
        xai(&["--data", r#"{"fileIds":"f1"}"#]),
        // Also covers `bindArguments > puts each argument at its declared position`:
        // x GET v2.media.upload binds media_id at argument 0.
        to_server(case(&[
            "x",
            "v2.media.upload",
            "--method",
            "GET",
            "--data",
            r#"{"media_id":"123"}"#,
        ]))
        .env("X_ACCESS_TOKEN", FAKE),
    ];
    ORACLE.assert_same_calls("xai batchGet fileIds binding", answered(cases));
}

#[test]
fn cli_argument_binding_elevenlabs_rag_index() {
    let el = |args: &[&str]| to_server(case(args)).env("ELEVENLABS_API_KEY", FAKE);
    let cases = vec![
        el(&[
            "elevenlabs",
            "v1.convai.knowledgeBase.ragIndex",
            "--method",
            "GET",
        ]),
        el(&[
            "elevenlabs",
            "v1.convai.knowledgeBase.ragIndex.get",
            "--documentationId",
            "doc_1",
        ]),
        el(&[
            "elevenlabs",
            "v1.convai.knowledgeBase.ragIndex",
            "--method",
            "GET",
            "--data",
            r#"{"documentationId":"doc_1"}"#,
        ]),
        el(&[
            "elevenlabs",
            "v1.convai.knowledgeBase.ragIndex",
            "--method",
            "GET",
            "--data",
            r#""doc_1""#,
        ]),
        el(&[
            "elevenlabs",
            "v1.convai.knowledgeBase.ragIndex",
            "--method",
            "GET",
            "--data",
            "{}",
        ]),
        // Also covers `bindArguments > throws for a body the endpoint cannot take`:
        // x GET v2.media.upload refuses an extra body field ("unknown request field: extra").
        to_server(case(&[
            "x",
            "v2.media.upload",
            "--method",
            "GET",
            "--data",
            r#"{"media_id":"1","extra":true}"#,
        ]))
        .env("X_ACCESS_TOKEN", FAKE),
    ];
    ORACLE.assert_same_calls("elevenlabs ragIndex overview vs get", answered(cases));
}

#[test]
fn cli_argument_binding_bare_data_optional_positional() {
    let models = |extra: &[&str]| {
        let mut c = to_server(case(&["openai", "v1.models", "--method", "GET"]))
            .env("OPENAI_API_KEY", FAKE);
        for word in extra {
            c = c.arg(word);
        }
        c
    };
    let cases = vec![
        models(&["--data", r#""gpt-5""#]),
        models(&["--id", "gpt-5"]),
        models(&["--id", "gpt-5", "--data", r#""extra""#]),
        models(&["--data", r#"{"id":"gpt-5"}"#]),
    ];
    ORACLE.assert_same_calls("bare --data on optional positional", answered(cases));
}

#[test]
fn cli_argument_binding_unsaid_deletes_inventory() {
    let prefixes = ["del", "remove", "cancel", "abort", "unassign", "unpublish"];
    let mut by_path: BTreeMap<(&str, &str), usize> = BTreeMap::new();
    for provider in apicity_spec::providers() {
        for ep in &provider.endpoints {
            *by_path
                .entry((ep.provider.as_str(), ep.dot_path.as_str()))
                .or_default() += 1;
        }
    }
    let mut unsaid: Vec<String> = Vec::new();
    for provider in apicity_spec::providers() {
        for ep in &provider.endpoints {
            let leaf = ep.dot_path.rsplit('.').next().unwrap_or("");
            let says_so = prefixes.iter().any(|p| leaf.starts_with(p));
            if ep.method == "DELETE"
                && by_path[&(ep.provider.as_str(), ep.dot_path.as_str())] == 1
                && !says_so
            {
                unsaid.push(format!("{} {}", ep.provider, ep.dot_path));
            }
        }
    }
    unsaid.sort();
    assert_eq!(
        unsaid,
        vec![
            "fal v1.models.requests.payloads",
            "fireworks inference.v1.accounts.apiKeys",
            "simplefunctions api.dashboard2.marketWatch.panels",
            "simplefunctions api.portfolio.secrets",
            "simplefunctions api.thesis.positions",
            "simplefunctions api.thesis.strategies",
        ]
    );
}

#[test]
fn cli_argument_binding_file_markers_before_credentials() {
    // No credentials in env: all four must fail with usage (exit 1), not auth (exit 3).
    let cases = vec![
        to_server(case(&[
            "anthropic",
            "v1.files",
            "--data",
            r#"{"file":"x"}"#,
        ])),
        to_server(case(&[
            "anthropic",
            "v1.skills.create",
            "--data",
            r#"{"display_title":"t","files":[{"path":"p","data":"x"}]}"#,
        ])),
        to_server(case(&[
            "anthropic",
            "v1.skills.versions.create",
            "--skillId",
            "s1",
            "--data",
            r#"{"files":[{"path":"p","data":"x"}]}"#,
        ])),
        to_server(case(&[
            "xai",
            "v1.files",
            "--method",
            "POST",
            "--data",
            r#"{"file":"x","filename":"x.txt"}"#,
        ])),
    ];
    ORACLE.assert_same_calls("file arguments refused before credentials", answered(cases));
}

// ---------------------------------------------------------------------------
// tests/unit/cli-call-shapes.test.ts & cli-catalog*.test.ts spec invariants
// ---------------------------------------------------------------------------

#[test]
fn cli_call_shapes_spec_invariants() {
    let mut declared: Vec<String> = Vec::new();
    let mut sdk_offenders: Vec<String> = Vec::new();
    let mut seen_triples: BTreeSet<(&str, &str, &str)> = BTreeSet::new();
    let mut duplicates: Vec<String> = Vec::new();
    let mut invalid_urls: Vec<String> = Vec::new();
    let valid_http = ["GET", "POST", "PUT", "DELETE", "PATCH", "HEAD"];

    for provider in apicity_spec::providers() {
        for ep in &provider.endpoints {
            if !seen_triples.insert((&ep.provider, &ep.dot_path, &ep.method)) {
                duplicates.push(format!("{} {} {}", ep.provider, ep.method, ep.dot_path));
            }
            if ep.method == "WS" {
                if !ep.full_url.starts_with("wss://") || ep.full_url.contains(char::is_whitespace) {
                    invalid_urls.push(format!("{} {}: {}", ep.provider, ep.dot_path, ep.full_url));
                }
            } else if !valid_http.contains(&ep.method.as_str())
                || !(ep.full_url.starts_with("http://") || ep.full_url.starts_with("https://"))
                || ep.full_url.contains(char::is_whitespace)
            {
                invalid_urls.push(format!(
                    "{} {} {}: {}",
                    ep.provider, ep.method, ep.dot_path, ep.full_url
                ));
            }
            if let Some(shape) = &ep.call_shape {
                if let Some(args) = &shape.arguments {
                    let parts: Vec<String> = args
                        .iter()
                        .map(|a| {
                            format!(
                                "{}{}:{}@{}",
                                a.param,
                                if a.optional { "?" } else { "" },
                                a.kind,
                                a.index
                            )
                        })
                        .collect();
                    declared.push(format!(
                        "{} {} {}: {}",
                        ep.provider,
                        ep.method,
                        ep.dot_path,
                        parts.join(", ")
                    ));
                }
                if ep.gate == "sdk"
                    && (shape.arguments.is_some() || shape.body.as_deref() == Some("none"))
                {
                    sdk_offenders.push(format!("{} {} {}", ep.provider, ep.method, ep.dot_path));
                }
            }
        }
    }
    declared.sort();
    assert_eq!(
        declared,
        vec![
            "anthropic POST v1.files: file:file@0",
            "anthropic POST v1.skills.create: displayTitle:string@0, files:json@1",
            "anthropic POST v1.skills.versions.create: files:json@1",
            "x GET v2.media.upload: mediaId:string@0",
            "xai GET managementApi.v1.collections.documents.batchGet: fileIds:string[]@1",
            "xai POST v1.files: file:file@0, filename:string@1, purpose?:string@2",
        ]
    );
    assert!(sdk_offenders.is_empty(), "{sdk_offenders:?}");
    assert!(duplicates.is_empty(), "{duplicates:?}");
    assert!(invalid_urls.is_empty(), "{invalid_urls:?}");
}

#[test]
fn cli_catalog_write_endpoints_have_schemas() {
    let bodyless: BTreeSet<&str> = [
        "anthropic POST v1.messages.batches.cancel",
        "dropbox POST users.getCurrentAccount",
        "elevenlabs POST v1.convai.agents.branches.rebase",
        "elevenlabs POST v1.convai.batchCalling.cancel",
        "elevenlabs POST v1.convai.batchCalling.retry",
        "elevenlabs POST v1.convai.conversations.analysis",
        "elevenlabs POST v1.convai.knowledgeBase.refresh",
        "elevenlabs POST v1.productions.orders.submit",
        "elevenlabs POST v1.singleUseToken",
        "elevenlabs POST v1.studio.projects.chapters.convert",
        "elevenlabs POST v1.studio.projects.convert",
        "elevenlabs POST v1.studio.projects.snapshots.archive",
        "elevenlabs POST v1.voices.pvc.samples.separateSpeakers",
        "fireworks POST inference.v1.accounts.deployments.undelete",
        "fireworks POST inference.v1.accounts.dpoJobs.resume",
        "fireworks POST inference.v1.accounts.evaluators.validateUpload",
        "fireworks POST inference.v1.accounts.reinforcementFineTuningJobs.resume",
        "fireworks POST inference.v1.accounts.rlorTrainerJobs.resume",
        "machgen POST api.v0.adapters.commit",
        "openai POST v1.batches.cancel",
        "openai POST v1.fineTuning.jobs.cancel",
        "openai POST v1.fineTuning.jobs.pause",
        "openai POST v1.fineTuning.jobs.resume",
        "openai POST v1.responses.cancel",
        "polymarket POST clob.auth.builderApiKey",
        "polymarket POST clob.heartbeats",
        "x POST v2.media.upload.finalize",
        "xai PATCH managementApi.v1.collections.documents",
        "xai POST v1.batches.cancel",
        "xai POST v1.files.publicUrl.revoke",
    ]
    .into_iter()
    .collect();

    let mut seen: BTreeSet<String> = BTreeSet::new();
    let mut missing: Vec<String> = Vec::new();
    let mut stale: Vec<String> = Vec::new();
    for provider in apicity_spec::providers() {
        for ep in &provider.endpoints {
            if !matches!(ep.method.as_str(), "POST" | "PUT" | "PATCH") {
                continue;
            }
            let key = format!("{} {} {}", ep.provider, ep.method, ep.dot_path);
            let has_schema = apicity_spec::schema(ep).is_some();
            if !has_schema && !bodyless.contains(key.as_str()) {
                missing.push(key.clone());
            }
            if has_schema && bodyless.contains(key.as_str()) {
                stale.push(key.clone());
            }
            seen.insert(key);
        }
    }
    let unknown: Vec<&str> = bodyless
        .iter()
        .copied()
        .filter(|key| !seen.contains(*key))
        .collect();
    assert!(missing.is_empty(), "missing schemas: {missing:?}");
    assert!(stale.is_empty(), "stale exemptions: {stale:?}");
    assert!(unknown.is_empty(), "unknown exemptions: {unknown:?}");
}

// ---------------------------------------------------------------------------
// tests/unit/cli-catalog-resolution.test.ts (paygate invariants)
// ---------------------------------------------------------------------------

#[test]
fn cli_catalog_resolution_sdk_and_suno_paygate() {
    let mut cases: Vec<Case> = Vec::new();

    // Every sdk-gated row in the spec must refuse with exit 4 (paygate) when
    // armed without an OTP, before any request reaches the server.
    for provider in apicity_spec::providers() {
        for ep in &provider.endpoints {
            if ep.gate != "sdk" {
                continue;
            }
            let mut c = with_credentials(
                to_server(case(&[
                    &ep.provider,
                    &ep.dot_path,
                    "--method",
                    &ep.method,
                    "--paygate-secret-file",
                    "secret.txt",
                ])),
                &ep.provider,
            )
            .file("work/secret.txt", SECRET);
            if ep.dot_path == "api.v1.veo.get1080pVideo" {
                c = c.arg("--taskId").arg("task-1");
            } else {
                c = c.arg("--data").arg("{}");
            }
            cases.push(c);
        }
    }

    // Unlisted gate=none Suno rows reach the transport even with the gate armed.
    for dot_path in [
        "api.v1.generate.recordInfo",
        "api.v1.lyrics.recordInfo",
        "api.v1.midi.recordInfo",
        "api.v1.mp4.recordInfo",
        "api.v1.vocalRemoval.recordInfo",
        "api.v1.voice.recordInfo",
        "api.v1.voice.validateInfo",
        "api.v1.wav.recordInfo",
    ] {
        cases.push(
            with_credentials(
                to_server(case(&[
                    "kie",
                    dot_path,
                    "--method",
                    "GET",
                    "--taskId",
                    "task-1",
                    "--paygate-secret-file",
                    "secret.txt",
                ])),
                "kie",
            )
            .file("work/secret.txt", SECRET),
        );
    }
    cases.push(
        with_credentials(
            to_server(case(&[
                "kie",
                "api.v1.voice.checkVoice",
                "--method",
                "POST",
                "--data",
                r#"{"audioUrl":"https://example.com/a.mp3"}"#,
                "--paygate-secret-file",
                "secret.txt",
            ])),
            "kie",
        )
        .file("work/secret.txt", SECRET),
    );

    // Every unlisted cli-gated Suno row accepts a provider grant and reaches the
    // server, whereas an sdk-gated Suno row refuses the same grant.
    let now = now_seconds();
    let token = grant(&grant_payload("kie", now));
    let suno_cli_gated: BTreeSet<&str> = [
        "api.v1.generate.addInstrumental",
        "api.v1.generate.addVocals",
        "api.v1.generate.extend",
        "api.v1.generate.getTimestampedLyrics",
        "api.v1.generate.mashup",
        "api.v1.generate.replaceSection",
        "api.v1.generate.sounds",
        "api.v1.generate.uploadCover",
        "api.v1.generate.uploadExtend",
        "api.v1.lyrics",
        "api.v1.style.generate",
    ]
    .into_iter()
    .collect();
    let mut matched_cli_suno: BTreeSet<String> = BTreeSet::new();
    for swept in calls_named("full", &[ordinary_answer()]) {
        if swept.case.args.first().map(String::as_str) == Some("kie")
            && swept
                .case
                .args
                .get(1)
                .is_some_and(|dp| suno_cli_gated.contains(dp.as_str()))
        {
            matched_cli_suno.insert(swept.case.args[1].clone());
            cases.push(
                swept
                    .case
                    .arg("--paygate-secret-file")
                    .arg("secret.txt")
                    .file("work/secret.txt", SECRET)
                    .file("home/.config/apicity/paygate-grants/kie.grant", &token)
                    .bind("{grant:kie}", &token),
            );
        }
    }
    assert_eq!(matched_cli_suno.len(), suno_cli_gated.len());
    cases.push(
        with_credentials(
            to_server(case(&[
                "kie",
                "api.v1.generate",
                "--method",
                "POST",
                "--data",
                r#"{"prompt":"p"}"#,
                "--paygate-secret-file",
                "secret.txt",
            ])),
            "kie",
        )
        .file("work/secret.txt", SECRET)
        .file("home/.config/apicity/paygate-grants/kie.grant", &token)
        .bind("{grant:kie}", &token),
    );

    ORACLE.assert_same_calls("sdk-gated and Suno paygate invariants", answered(cases));
}

// ---------------------------------------------------------------------------
// tests/unit/cli-catalog.test.ts
// ---------------------------------------------------------------------------

#[test]
fn cli_catalog_configured_fixtures_match_providers() {
    let mut all_configured = line("providers --json");
    for provider in apicity_spec::providers() {
        all_configured = with_credentials(all_configured, &provider.provider);
    }
    let partial = line("providers --json")
        .env("OPENAI_API_KEY", "dummy-openai")
        .env("S3_ACCESS_KEY_ID", "dummy-s3-id");
    let cases = vec![
        line("providers --json"),
        all_configured,
        partial,
        line("describe openai v1.models --method POST"),
        line("describe xai v1.stt"),
        line("describe xai v1.stt --method WS"),
        line("describe xai v1.stt --method ws"),
        line("describe alibaba apiWs.v1.inference"),
        line("describe alibaba apiWs.v1.inference --method WS"),
        line("describe openai v1.chat.completions"),
    ];
    ORACLE.assert_same_batched("catalog configured fixtures and selection", cases);

    // Also prove actual endpoint calls agree with `configured` for every
    // provider: nothing configured, everything configured, and partial config.
    let providers_none: Value =
        serde_json::from_str(&run(Cli::Rust, &line("providers --json")).stdout)
            .expect("providers JSON");
    let configured_when_empty: BTreeMap<String, bool> = providers_none["data"]
        .as_array()
        .expect("providers array")
        .iter()
        .map(|row| {
            (
                row["provider"].as_str().unwrap().to_string(),
                row["configured"].as_bool().unwrap(),
            )
        })
        .collect();

    // Pick one representative call per provider (using a public endpoint for
    // the four optional-credential providers so empty credentials never fail
    // with upstream/local auth). Pass --verbose so fixed-host providers still
    // log the built URL rather than ending in a blind fetch failure.
    let mut sample_by_provider: BTreeMap<String, Swept> = BTreeMap::new();
    for mut swept in first_of_each_provider(calls_named("min", &[ordinary_answer()]), 1) {
        swept.case = swept.case.arg("--verbose");
        sample_by_provider.insert(swept.case.args[0].clone(), swept);
    }
    for (prov, dp, method, extra) in [
        ("polymarket", "gamma.markets", "GET", &[][..]),
        (
            "simplefunctions",
            "api.agent.feed",
            "GET",
            &["--topic=general"][..],
        ),
        ("thesportsdb", "v1.allCountries", "GET", &[][..]),
        (
            "youtube",
            "videoMetadata",
            "GET",
            &["--data", r#"{"videoId":"dQw4w9WgXcQ"}"#][..],
        ),
    ] {
        let mut c = case(&[prov, dp, "--method", method]);
        if prov != "thesportsdb" {
            c = to_server(c);
        }
        for arg in extra {
            c = c.arg(arg);
        }
        c = c.arg("--verbose");
        sample_by_provider.insert(
            prov.to_string(),
            Swept {
                case: with_credentials(c, prov),
                answer: ordinary_answer(),
                loose_headers: loose_headers(prov),
            },
        );
    }
    assert_eq!(sample_by_provider.len(), configured_when_empty.len());

    let mut sweep_calls: Vec<Swept> = Vec::new();
    for (provider, base) in &sample_by_provider {
        // 1. Nothing configured: unconfigured providers exit 3 (auth); always-
        // configured providers build and attempt their request (exit != 3).
        let mut empty = base.clone();
        empty.case.env.clear();
        let outcome_empty = run(Cli::Rust, &empty.case);
        let expect_configured = configured_when_empty[provider];
        assert_eq!(
            outcome_empty.code != 3,
            expect_configured,
            "{provider} empty env: configured={expect_configured}, code={}, stderr={}",
            outcome_empty.code,
            outcome_empty.stderr
        );
        sweep_calls.push(empty);

        // 2. Everything configured: no provider exits 3 (auth).
        let outcome_full = run(Cli::Rust, &base.case);
        assert_ne!(
            outcome_full.code, 3,
            "{provider} configured env exited 3: {}",
            outcome_full.stderr
        );
        sweep_calls.push(base.clone());
    }

    // 3. Partial config: OPENAI_API_KEY + S3_ACCESS_KEY_ID only -> openai runs
    // (code != 3), s3 fails with exit 3 (auth).
    let mut partial_openai = sample_by_provider["openai"].clone();
    partial_openai.case.env.clear();
    partial_openai.case = partial_openai
        .case
        .env("OPENAI_API_KEY", "dummy-openai")
        .env("S3_ACCESS_KEY_ID", "dummy-s3-id");
    assert_ne!(run(Cli::Rust, &partial_openai.case).code, 3);
    sweep_calls.push(partial_openai);

    let mut partial_s3 = sample_by_provider["s3"].clone();
    partial_s3.case.env.clear();
    partial_s3.case = partial_s3
        .case
        .env("OPENAI_API_KEY", "dummy-openai")
        .env("S3_ACCESS_KEY_ID", "dummy-s3-id");
    assert_eq!(run(Cli::Rust, &partial_s3.case).code, 3);
    sweep_calls.push(partial_s3);

    ORACLE.assert_same_sweep("configured agrees with building client", sweep_calls);
}

// ---------------------------------------------------------------------------
// tests/unit/cli-discovery.test.ts
// ---------------------------------------------------------------------------

#[test]
fn cli_discovery_op_token_alias_and_forwarding() {
    let mut cases = Vec::new();
    for (first, last) in [
        ("--op-token=", "--op-service-token=env:T"),
        ("--op-service-token=env:T", "--op-token="),
        ("--op-service-token=", "--op-token=env:T"),
        ("--op-token=env:T", "--op-service-token="),
    ] {
        cases.push(case(&[
            "providers",
            "--op-vault",
            "Apicity",
            first,
            last,
            "--json",
        ]));
        cases.push(case(&[
            "kie",
            "--op-vault",
            "Apicity",
            first,
            last,
            "--json",
        ]));
    }
    cases.push(case(&[
        "kie",
        "--op-vault",
        "Apicity",
        "--op-token",
        "env:T",
        "--json",
    ]));
    cases.push(case(&[
        "kie",
        "api.v1.jobs.createTask",
        "--help",
        "--op-vault",
        "Apicity",
        "--op-token",
        "env:T",
        "--json",
    ]));
    // Vault + APICITY_OP_SERVICE_TOKEN inside the env file marks all 38
    // providers configured.
    let vault_in_env_file = line("providers --json").file(
        "home/.config/apicity/.env",
        "APICITY_OP_VAULT=Apicity\nAPICITY_OP_SERVICE_TOKEN=env:T\n",
    );
    let out = run(Cli::Rust, &vault_in_env_file);
    assert_eq!(out.code, 0, "{}", out.stderr);
    let parsed: Value = serde_json::from_str(&out.stdout).expect("providers JSON");
    let rows = parsed["data"].as_array().expect("providers array");
    assert_eq!(rows.len(), 38);
    assert!(
        rows.iter()
            .all(|row| row["configured"] == Value::Bool(true)),
        "expected all 38 providers configured from env file vault+token"
    );
    cases.push(vault_in_env_file);

    // A vault without a token in the env file does not mark credentialed providers configured.
    let vault_only_env_file =
        line("providers --json").file("home/.config/apicity/.env", "APICITY_OP_VAULT=Apicity\n");
    let vault_only_out = run(Cli::Rust, &vault_only_env_file);
    assert_eq!(vault_only_out.code, 0, "{}", vault_only_out.stderr);
    let vault_only_parsed: Value =
        serde_json::from_str(&vault_only_out.stdout).expect("providers JSON");
    let vault_only_rows = vault_only_parsed["data"]
        .as_array()
        .expect("providers array");
    assert_eq!(
        vault_only_rows
            .iter()
            .find(|r| r["provider"] == "openai")
            .unwrap()["configured"],
        Value::Bool(false)
    );
    assert_eq!(
        vault_only_rows
            .iter()
            .find(|r| r["provider"] == "binance")
            .unwrap()["configured"],
        Value::Bool(true)
    );
    cases.push(vault_only_env_file);

    // Command-line --env-file and 1Password flags across commands, providers, and describe.
    cases.push(
        case(&[
            "commands",
            "--provider",
            "xai",
            "--env-file",
            "{sandbox}/home/named.env",
            "--json",
        ])
        .file("home/named.env", "XAI_API_KEY=xai-file-literal\n"),
    );
    cases.push(line("providers --op-vault Apicity --op-token env:T --json"));
    cases.push(line(
        "describe kie api.v1.jobs.createTask --op-vault Apicity --op-service-token env:T --json",
    ));

    // Partial S3 env file lists all envVars, reports configured=false, and leaks no value.
    let partial_s3_env_file = line("providers --json").file(
        "home/.config/apicity/.env",
        "S3_ACCESS_KEY_ID=AKIA-file-sentinel\n",
    );
    let partial_s3_out = run(Cli::Rust, &partial_s3_env_file);
    assert_eq!(partial_s3_out.code, 0, "{}", partial_s3_out.stderr);
    assert!(!partial_s3_out.stdout.contains("sentinel"));
    let partial_s3_parsed: Value =
        serde_json::from_str(&partial_s3_out.stdout).expect("providers JSON");
    let s3_row = partial_s3_parsed["data"]
        .as_array()
        .expect("providers array")
        .iter()
        .find(|r| r["provider"] == "s3")
        .expect("s3 row");
    assert_eq!(s3_row["configured"], Value::Bool(false));
    cases.push(partial_s3_env_file);

    ORACLE.assert_same_batched("op token alias precedence and forwarding", cases);
}

#[test]
fn cli_discovery_free_sdk_gate_reasons() {
    let mut cases: Vec<Case> = Vec::new();
    let mut count = 0usize;
    for provider in apicity_spec::providers() {
        for ep in &provider.endpoints {
            if ep.paid && ep.billing == "free" {
                count += 1;
                let c = case(&[
                    "describe",
                    &ep.provider,
                    &ep.dot_path,
                    "--method",
                    &ep.method,
                ]);
                let tty_out = run(Cli::Rust, &c.clone().tty());
                assert_eq!(tty_out.code, 0, "{}", tty_out.stderr);
                assert!(
                    tty_out.stdout.contains("gateReason:"),
                    "terminal describe missing gateReason for {} {}: {}",
                    ep.provider,
                    ep.dot_path,
                    tty_out.stdout
                );
                cases.push(c);
            }
        }
    }
    assert_eq!(count, 5, "expected five documented-free SDK-gated rows");
    ORACLE.assert_same_batched("documented-free SDK gate reasons", both_forms(cases));
}

#[test]
fn cli_discovery_never_runs_op() {
    // Fake `op` on sandbox PATH leaves a marker file if executed. Discovery
    // commands must agree with TypeScript and leave no marker; an actual call
    // with the same vault/token must leave the marker (proving the hook works).
    let op_script = "#!/bin/sh\necho ran >> '{sandbox}/work/op-ran'\necho '[]'\n";
    let make = |args: &[&str]| {
        case(args)
            .env("APICITY_OP_VAULT", "Apicity")
            .env("APICITY_OP_SERVICE_TOKEN", "env:NOT_A_TOKEN")
            .file("bin/op", op_script)
    };
    let cases = vec![
        make(&["providers", "--json"]),
        make(&["commands", "--provider", "openligadb", "--json"]),
        make(&["describe", "openligadb", "getcurrentgroup", "--json"]),
    ];
    ORACLE.assert_same_batched("discovery never invokes op", cases.clone());
    for c in &cases {
        let sandbox = Sandbox::new();
        let outcome = run_in(Cli::Rust, c, &sandbox);
        assert_eq!(outcome.code, 0, "{}", outcome.stderr);
        assert!(
            !sandbox.work().join("op-ran").exists(),
            "{} unexpectedly invoked op",
            c.label()
        );
    }

    // Positive control: a real endpoint call with vault+token DOES invoke op
    // and writes the marker file.
    let invoke = to_server(case(&[
        "openai",
        "v1.models",
        "--method",
        "GET",
        "--op-vault",
        "Apicity",
        "--op-token",
        "env:OP_TEST_TOK",
    ]))
    .env("OP_TEST_TOK", "ops_fake")
    .file("bin/op", op_script);
    let sandbox = Sandbox::new();
    let _ = run_in(Cli::Rust, &invoke, &sandbox);
    assert!(
        sandbox.work().join("op-ran").exists(),
        "positive control must prove bin/op marker is written when op runs"
    );
}

#[test]
fn cli_discovery_help_environment_matches_skill() {
    let outcome = run(Cli::Rust, &line("help environment"));
    assert_eq!(outcome.code, 0, "{}", outcome.stderr);
    // Extract whole uppercase env-var identifiers from `help environment` so a
    // shorter prefix cannot match a longer variable name.
    let help_vars: BTreeSet<&str> = outcome
        .stdout
        .split(|c: char| !(c.is_ascii_uppercase() || c.is_ascii_digit() || c == '_'))
        .filter(|tok| {
            tok.len() >= 2
                && tok.as_bytes()[0].is_ascii_uppercase()
                && tok.bytes().any(|b| b == b'_')
        })
        .collect();
    let skill = fs::read_to_string(repo_root().join("skills/apicity/SKILL.md"))
        .expect("SKILL.md must be readable");
    let start = skill
        .find("Other variables the CLI reads:")
        .expect("SKILL.md must list other CLI variables");
    let end = skill[start..]
        .find("`apicity help environment` lists them.")
        .expect("SKILL.md sentence end");
    let sentence = &skill[start..start + end];
    let mut vars: Vec<&str> = Vec::new();
    let mut rest = sentence;
    while let Some(pos) = rest.find("`$") {
        let after = &rest[pos + 2..];
        if let Some(close) = after.find('`') {
            let name = &after[..close];
            if !name.is_empty()
                && name
                    .bytes()
                    .all(|b| b.is_ascii_uppercase() || b.is_ascii_digit() || b == b'_')
            {
                vars.push(name);
            }
            rest = &after[close + 1..];
        } else {
            break;
        }
    }
    assert!(!vars.is_empty(), "must extract variables from SKILL.md");
    for var in vars {
        assert!(
            help_vars.contains(var),
            "help environment missing whole variable {var} named in SKILL.md"
        );
    }

    // Also verify `help environment` names exactly the always-configured providers
    // reported by `providers --json`, grouped under `no credential` and
    // `optional credential`, and names no provider credential variable.
    let providers_out = run(Cli::Rust, &line("providers --json"));
    assert_eq!(providers_out.code, 0, "{}", providers_out.stderr);
    let providers_json: Value =
        serde_json::from_str(&providers_out.stdout).expect("providers JSON");
    let rows = providers_json["data"].as_array().expect("providers array");
    let text = &outcome.stdout;
    let provider_words: BTreeSet<&str> = text
        .split(|c: char| !(c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-'))
        .filter(|tok| !tok.is_empty())
        .collect();
    let mut always_no_cred: Vec<String> = Vec::new();
    let mut always_opt_cred: Vec<String> = Vec::new();
    for row in rows {
        let name = row["provider"].as_str().expect("provider string");
        let configured = row["configured"].as_bool().expect("configured bool");
        let env_vars = row["envVars"].as_array().expect("envVars array");
        assert_eq!(
            provider_words.contains(name),
            configured,
            "help environment mention mismatch for provider {name} (configured={configured})"
        );
        if configured {
            if env_vars.is_empty() {
                always_no_cred.push(name.to_string());
            } else {
                always_opt_cred.push(name.to_string());
            }
        }
        for ev in env_vars {
            let var = ev.as_str().expect("envVar string");
            assert!(
                !help_vars.contains(var),
                "help environment must not list provider credential var {var} ({name})"
            );
        }
    }
    always_no_cred.sort();
    always_opt_cred.sort();
    assert!(!always_no_cred.is_empty());
    let row_of = |label: &str| -> Vec<String> {
        let prefix = format!("  {label}");
        let mut items: Vec<String> = text
            .lines()
            .find(|l| l.starts_with(&prefix))
            .map(|l| l[prefix.len()..].trim())
            .unwrap_or("")
            .split(", ")
            .filter(|s| !s.is_empty())
            .map(ToString::to_string)
            .collect();
        items.sort();
        items
    };
    assert_eq!(row_of("no credential"), always_no_cred);
    assert_eq!(row_of("optional credential"), always_opt_cred);
    assert!(!text.contains("no credential at all"));
    assert!(text.contains("Any other provider is reported as configured"));
    assert!(text.contains("That check never runs `op`."));
}

#[test]
fn cli_discovery_aliases_and_flag_placement() {
    let pairs = [
        (
            line("openligadb --json"),
            line("commands --provider openligadb --json"),
            false,
        ),
        (
            line("openligadb"),
            line("commands --provider openligadb"),
            false,
        ),
        (
            line("openligadb --json --quiet"),
            line("commands --provider openligadb --json --quiet"),
            false,
        ),
        (
            line("openai v1.chat.completions --help --json"),
            line("describe openai v1.chat.completions --method POST --json"),
            true,
        ),
        (
            line("openai v1.chat.completions --help"),
            line("describe openai v1.chat.completions --method POST"),
            true,
        ),
        (
            line("openai v1.chat.completions --help --json --quiet"),
            line("describe openai v1.chat.completions --method POST --json --quiet"),
            true,
        ),
    ];
    let mut cases: Vec<Case> = Vec::new();
    for (alias, builtin, expect_other_methods_note) in &pairs {
        let alias_out = run(Cli::Rust, alias);
        let builtin_out = run(Cli::Rust, builtin);
        assert_eq!(alias_out.code, 0, "{}", alias_out.stderr);
        assert_eq!(builtin_out.code, 0, "{}", builtin_out.stderr);
        assert_eq!(alias_out.stdout, builtin_out.stdout, "{}", alias.label());
        if *expect_other_methods_note {
            assert!(
                alias_out
                    .stderr
                    .contains("openai v1.chat.completions also answers DELETE, GET"),
                "expected other-methods note on stderr: {}",
                alias_out.stderr
            );
        }
        cases.push(alias.clone());
        cases.push(builtin.clone());
    }
    cases.push(line("describe kie --quiet api.v1.jobs.createTask --json"));
    ORACLE.assert_same_batched("discovery aliases and flag placement", cases);
}

// ---------------------------------------------------------------------------
// tests/unit/cli-dispatch.test.ts
// ---------------------------------------------------------------------------

#[test]
fn cli_dispatch_no_provider_builtin_collision() {
    // Read the built-in command names from the program's own --help output so
    // any newly added built-in command is checked automatically.
    let help = run(Cli::Rust, &line("--help"));
    assert_eq!(help.code, 0, "{}", help.stderr);
    let mut builtins: BTreeSet<String> = BTreeSet::new();
    let mut in_commands = false;
    for row in help.stdout.lines() {
        if row.trim() == "Commands:" {
            in_commands = true;
            continue;
        }
        if in_commands {
            if row.trim().is_empty() {
                break;
            }
            if let Some(first) = row.split_whitespace().next() {
                if first != "apicity" {
                    builtins.insert(first.to_string());
                }
            }
        }
    }
    assert!(
        builtins.contains("commands") && builtins.contains("help") && builtins.len() >= 10,
        "unexpected parsed built-ins from --help: {builtins:?}"
    );
    let collisions: Vec<&str> = apicity_spec::provider_names()
        .filter(|name| builtins.contains(*name))
        .collect();
    assert!(collisions.is_empty(), "collisions: {collisions:?}");
}

#[test]
fn cli_dispatch_ignores_cwd_endpoint_docs_tsv() {
    let c = line("commands --json").file(
        "work/scripts/endpoint-docs.tsv",
        "provider\tdotPath\tmethod\tfullUrl\tdocsUrl\n\
         openai\tv1.models\tGET\thttps://api.openai.com/v1/models\thttps://example.com/docs\n",
    );
    ORACLE.assert_same_batched("ignore cwd endpoint-docs.tsv", vec![c]);
}

// ---------------------------------------------------------------------------
// tests/unit/cli-file-input.test.ts
// ---------------------------------------------------------------------------

#[test]
fn cli_file_input_xai_filename_and_markers() {
    let anthropic = |data: &str| {
        to_server(case(&[
            "anthropic",
            "v1.files",
            "--method",
            "POST",
            "--data",
            data,
        ]))
        .env("ANTHROPIC_API_KEY", FAKE)
        .file(
            "work/local/report.txt",
            "only the upload should see these bytes",
        )
    };
    let skills = |data: &str| {
        to_server(case(&["anthropic", "v1.skills.create", "--data", data]))
            .env("ANTHROPIC_API_KEY", FAKE)
            .file(
                "work/local/report.txt",
                "only the upload should see these bytes",
            )
    };
    let xai = |data: &str| {
        to_server(case(&[
            "xai", "v1.files", "--method", "POST", "--data", data,
        ]))
        .env("XAI_API_KEY", FAKE)
        .file(
            "work/local/report.txt",
            "only the upload should see these bytes",
        )
    };
    let cases = vec![
        // Binary file read through a symlink with unknown extension (.raw -> type "").
        anthropic(r#"{"file":{"$file":"local/upload.raw"}}"#)
            .arg("--json")
            .bytes_file("work/binary", &[0, 0xff, 0x80, 10, 0])
            .arrange(|root: &Path| {
                symlink(root.join("work/binary"), root.join("work/local/upload.raw"))
                    .expect("symlink");
            }),
        // Positional --skillId on versions.create.
        to_server(case(&[
            "anthropic",
            "v1.skills.versions.create",
            "--skillId",
            "skill_1",
            "--data",
            r#"{"files":[{"path":"reports/SKILL.md","data":{"$file":"local/report.txt"}}]}"#,
        ]))
        .env("ANTHROPIC_API_KEY", FAKE)
        .file(
            "work/local/report.txt",
            "only the upload should see these bytes",
        ),
        // xAI filename missing and marker checked before --filename override.
        xai(r#"{"file":{"$file":"local/report.txt","name":"a"}}"#),
        xai(r#"{"file":{"$file":"local/report.txt"},"filename":{"$file":"local/report.txt"}}"#)
            .arg("--filename")
            .arg("ok.txt"),
        // Curl-style @path string rejected as invalid $file marker.
        anthropic(r#"{"file":"@local/report.txt"}"#),
        // Control chars in type, empty/numeric skill path, extra $file in skill item,
        // and misplaced $file on v1.messages.
        anthropic(r#"{"file":{"$file":"local/report.txt","type":"text/plain\r\n"}}"#),
        skills(
            r#"{"display_title":"T","files":[{"path":"","data":{"$file":"local/report.txt"}}]}"#,
        ),
        skills(r#"{"display_title":"T","files":[{"path":3,"data":{"$file":"local/report.txt"}}]}"#),
        skills(
            r#"{"display_title":"T","files":[{"path":"file","extra":{"$file":"local/report.txt"},"data":{"$file":"local/report.txt"}}]}"#,
        ),
        to_server(case(&[
            "anthropic",
            "v1.messages",
            "--method",
            "POST",
            "--data",
            r#"{"messages":[{"content":[{"$file":"local/report.txt"}]}]}"#,
        ]))
        .env("ANTHROPIC_API_KEY", FAKE)
        .file(
            "work/local/report.txt",
            "only the upload should see these bytes",
        ),
    ];
    ORACLE.assert_same_calls("file input markers and xai filename rules", answered(cases));
}

#[test]
fn cli_file_input_protected_paths_and_symlinks() {
    let base = || {
        to_server(case(&[
            "anthropic",
            "v1.files",
            "--method",
            "POST",
            "--data",
            r#"{"file":{"$file":"local/report.txt"}}"#,
        ]))
        .env("ANTHROPIC_API_KEY", "op://test/no-read/value")
        .file(
            "work/local/report.txt",
            "only the upload should see these bytes",
        )
    };
    let with_data = |data: &str| {
        to_server(case(&[
            "anthropic",
            "v1.files",
            "--method",
            "POST",
            "--data",
            data,
        ]))
        .env("ANTHROPIC_API_KEY", "op://test/no-read/value")
        .env("APICITY_ENV_FILE", "{sandbox}/work/settings")
        .env("APICITY_PAYGATE_SECRET_FILE", "{sandbox}/work/secret")
        .file(
            "work/local/report.txt",
            "only the upload should see these bytes",
        )
        .file("work/settings", "private-test-value")
        .file("work/secret", "private-test-value")
        .file("home/.config/apicity/private", "private-test-value")
    };

    // All 10 blocked inputs from cli-file-input.test.ts must exit 1 before
    // resolving credentials and must never leak `private-test-value`.
    let ten_blocked = vec![
        with_data(r#"{"file":{"$file":"missing"}}"#),
        with_data(r#"{"file":{"$file":"local"}}"#),
        with_data(r#"{"file":{"$file":"unreadable"}}"#)
            .file("work/unreadable", "private-test-value")
            .arrange(|root: &Path| {
                fs::set_permissions(
                    root.join("work/unreadable"),
                    fs::Permissions::from_mode(0o000),
                )
                .expect("chmod");
            }),
        with_data(r#"{"file":{"$file":"hardlink"}}"#).arrange(|root: &Path| {
            fs::hard_link(root.join("work/secret"), root.join("work/hardlink")).expect("hard_link");
        }),
        with_data(r#"{"file":{"$file":"/dev/null"}}"#),
        with_data(r#"{"file":{"$file":"large"}}"#).arrange(|root: &Path| {
            let f = fs::File::create(root.join("work/large")).expect("create");
            f.set_len(512 * 1024 * 1024 + 1).expect("set_len");
        }),
        with_data(r#"{"file":{"$file":"settings"}}"#),
        with_data(r#"{"file":{"$file":"secret"}}"#),
        with_data(r#"{"file":{"$file":"{sandbox}/home/.config/apicity/private"}}"#),
        with_data(r#"{"file":{"$file":"alias_private"}}"#).arrange(|root: &Path| {
            symlink(
                root.join("home/.config/apicity/private"),
                root.join("work/alias_private"),
            )
            .expect("symlink");
        }),
    ];
    for blocked in &ten_blocked {
        let out = run(Cli::Rust, blocked);
        assert_eq!(out.code, 1, "{}: {}", blocked.label(), out.stderr);
        assert!(
            !out.stderr.contains("private-test-value"),
            "{} leaked private-test-value: {}",
            blocked.label(),
            out.stderr
        );
    }

    let mut cases = ten_blocked;
    cases.extend(vec![
        // Capture dir set inside the selected --env-file is protected.
        base()
            .file("work/settings", "APICITY_HAR_DIR={sandbox}/work/local\n")
            .arg("--env-file")
            .arg("settings"),
        // --env-file and --paygate-secret-file via symlink.
        base()
            .arg("--env-file")
            .arg("alias")
            .arrange(|root: &Path| {
                symlink(root.join("work/local/report.txt"), root.join("work/alias"))
                    .expect("symlink");
            }),
        base()
            .arg("--paygate-secret-file")
            .arg("alias")
            .arrange(|root: &Path| {
                symlink(root.join("work/local/report.txt"), root.join("work/alias"))
                    .expect("symlink");
            }),
        // Directory env vars resolved through symlinks.
        base()
            .env("APICITY_PAYGATE_GRANT_DIR", "alias")
            .arrange(|root: &Path| {
                symlink(root.join("work/local"), root.join("work/alias")).expect("symlink");
            }),
        base()
            .env("APICITY_PAYGATE_LEDGER_DIR", "alias")
            .arrange(|root: &Path| {
                symlink(root.join("work/local"), root.join("work/alias")).expect("symlink");
            }),
        base()
            .env("APICITY_HAR_DIR", "alias")
            .arrange(|root: &Path| {
                symlink(root.join("work/local"), root.join("work/alias")).expect("symlink");
            }),
    ]);
    ORACLE.assert_same_calls("file input protected paths and symlinks", answered(cases));
}

#[test]
fn cli_file_input_paygate_hash_and_har_capture() {
    let bytes = "only the upload should see these bytes";
    let xai = |path: &str, extra: &[&str]| {
        let data = format!(
            r#"{{"file":{{"$file":"{path}"}},"filename":"remote.txt","purpose":"assistants"}}"#
        );
        let mut c = to_server(case(&[
            "xai", "v1.files", "--method", "POST", "--data", &data,
        ]))
        .env("XAI_API_KEY", FAKE)
        .file("work/local/report.txt", bytes)
        .file("work/report.txt", bytes)
        .file("work/changed.txt", "only the upload should see these byte!")
        .file("work/test.secret", "fake-paygate-test-key");
        for word in extra {
            c = c.arg(word);
        }
        c
    };
    let cases = vec![
        // Paygate refusal hashes bytes+metadata regardless of local directory,
        // and records scrubbed descriptor in HAR capture without bytes or path.
        xai(
            "local/report.txt",
            &[
                "--paygate-secret-file",
                "test.secret",
                "--verbose",
                "--capture-har=all",
            ],
        ),
        xai(
            "report.txt",
            &[
                "--paygate-secret-file",
                "test.secret",
                "--verbose",
                "--capture-har=all",
            ],
        ),
        xai(
            "changed.txt",
            &[
                "--paygate-secret-file",
                "test.secret",
                "--verbose",
                "--capture-har=all",
            ],
        ),
        // Successful multipart upload HAR capture omits bytes and local path.
        xai("local/report.txt", &["--capture-har=all", "--verbose"]),
        // Skill creation HAR capture keeps paths/title and omits file bytes.
        to_server(case(&[
            "anthropic",
            "v1.skills.create",
            "--method",
            "POST",
            "--data",
            r#"{"display_title":"Reports","files":[{"path":"reports/SKILL.md","data":{"$file":"local/report.txt"}},{"path":"reports/notes.txt","data":{"$file":"local/notes.txt"}}]}"#,
            "--capture-har=all",
            "--verbose",
        ]))
        .env("ANTHROPIC_API_KEY", FAKE)
        .file("work/local/report.txt", bytes)
        .file("work/local/notes.txt", "second"),
    ];
    ORACLE.assert_same_calls(
        "file input paygate hash and HAR capture",
        answered(cases.clone()),
    );

    // Directly verify on the Rust CLI that local/report.txt and report.txt
    // produce one identical requestHash, changed.txt differs, and the written
    // HAR omits file bytes and local paths.
    let refusal_hash = |c: &Case| -> String {
        let sandbox = Sandbox::new();
        let out = run_in(Cli::Rust, c, &sandbox);
        assert_eq!(out.code, 4, "{}", out.stderr);
        let json_line = out
            .stderr
            .lines()
            .rfind(|l| l.trim_start().starts_with('{'))
            .expect("JSON error envelope");
        let env: Value = serde_json::from_str(json_line).expect("parse JSON envelope");
        let har_path = env["meta"]["har"].as_str().expect("meta.har");
        let real_har = if let Some(rel) = har_path.strip_prefix("<SANDBOX>/") {
            sandbox.work().parent().expect("sandbox root").join(rel)
        } else {
            std::path::PathBuf::from(har_path)
        };
        let har_text = fs::read_to_string(&real_har).expect("HAR readable");
        assert!(!har_text.contains(bytes));
        assert!(!har_text.contains("local/report.txt"));
        assert!(!out.stderr.contains(bytes));
        env["meta"]["requestHash"]
            .as_str()
            .expect("requestHash")
            .to_string()
    };
    let h_nested = refusal_hash(&cases[0]);
    let h_root = refusal_hash(&cases[1]);
    let h_changed = refusal_hash(&cases[2]);
    assert_eq!(h_nested, h_root);
    assert_ne!(h_nested, h_changed);
}

// ---------------------------------------------------------------------------
// tests/unit/cli-grammar.test.ts
// ---------------------------------------------------------------------------

#[test]
fn cli_grammar_field_and_injected_placeholders() {
    let s3 = |extra: &[&str]| {
        let mut c = case(&["s3", "buckets.create"])
            .env("S3_ACCESS_KEY_ID", "AKIAFAKE")
            .env("S3_SECRET_ACCESS_KEY", FAKE)
            .env("S3_ENDPOINT", "{server}");
        for word in extra {
            c = c.arg(word);
        }
        c
    };
    let tg = |extra: &[&str]| {
        let mut c = to_server(case(&["telegram", "sendMessage"])).env("TELEGRAM_BOT_KEY", FAKE);
        for word in extra {
            c = c.arg(word);
        }
        c
    };
    let mut calls = vec![
        Call::new(
            s3(&[
                "--data",
                r#"{"bucket":"from-body","acl":"private"}"#,
                "--bucket",
                "from-flag",
            ]),
            Answer::json(r#"{"ok":true}"#),
        )
        .loose(&["authorization"]),
        Call::new(s3(&[]), Answer::json(r#"{"ok":true}"#)),
    ];
    calls.extend(answered(vec![
        to_server(case(&[
            "openai",
            "v1.files",
            "--method=DELETE",
            "--id=file_abc",
        ]))
        .env("OPENAI_API_KEY", FAKE),
        tg(&["--token", "12345:secret", "--data", r#"{"text":"hi"}"#]),
        tg(&["--data", r#"{"chat_id":1,"text":"hi"}"#]),
        tg(&["--nope", "1"]),
        // --help on endpoint form needs no credentials.
        case(&["kie", "api.v1.jobs.recordInfo", "--help", "--json"]),
        // Provider form with a flag and no dotPath.
        case(&["openligadb", "--taskId", "x"]),
    ]));
    ORACLE.assert_same_calls("grammar field and injected placeholders", calls);
}

#[test]
fn cli_grammar_websocket_refusal_and_sibling_post() {
    // Describe every real WebSocket row (and the POST+WS xai sibling) first.
    let describe_cases = vec![
        line("describe alibaba apiWs.v1.inference --json"),
        line("describe alibaba apiWs.v1.realtime --json"),
        line("describe alibaba apiWs.v1.live --json"),
        line("describe fal microsoft.maiTranscribe2Streaming.realtime --json"),
        line("describe xai v1.stt --json"),
        line("describe xai v1.stt --method POST --json"),
        line("describe xai v1.stt --method WS --json"),
    ];
    ORACLE.assert_same_batched("WebSocket describe rows", describe_cases);

    let op_script = "#!/bin/sh\necho ran >> '{sandbox}/work/op-ran'\necho '[]'\n";
    let ws_before_creds = case(&[
        "alibaba",
        "apiWs.v1.inference",
        "--data",
        "-",
        "--op-vault",
        "Apicity",
        "--op-token",
        "tok",
    ])
    .env(
        "DASHSCOPE_API_KEY",
        "op://Apicity/DASHSCOPE_API_KEY/password",
    )
    .stdin("{}")
    .file("bin/op", op_script);

    // Passing a missing --data-file must still give the WebSocket refusal (not
    // a file-not-found error), proving the body is never read before refusing.
    let ws_before_body_file = case(&[
        "alibaba",
        "apiWs.v1.inference",
        "--data-file",
        "does-not-exist.json",
        "--op-vault",
        "Apicity",
        "--op-token",
        "tok",
    ])
    .env(
        "DASHSCOPE_API_KEY",
        "op://Apicity/DASHSCOPE_API_KEY/password",
    )
    .file("bin/op", op_script);

    let cases = vec![
        ws_before_creds.clone(),
        ws_before_body_file.clone(),
        // WS-only endpoints refused without --method WS too.
        case(&["alibaba", "apiWs.v1.inference", "--data", "{}"]),
        case(&[
            "alibaba",
            "apiWs.v1.realtime",
            "--data",
            r#"{"model":"qwen-audio-3.0-realtime-plus"}"#,
        ]),
        case(&[
            "alibaba",
            "apiWs.v1.live",
            "--data",
            r#"{"model":"qwen-audio-4-live"}"#,
        ]),
        case(&[
            "fal",
            "microsoft.maiTranscribe2Streaming.realtime",
            "--data",
            r#"{"type":"input_audio_buffer.commit"}"#,
        ]),
        // POST+WS sibling: bare call picks POST and sends the request; --method WS refuses.
        to_server(case(&[
            "xai",
            "v1.stt",
            "--data",
            r#"{"model":"grok","url":"https://example.com/a.mp3"}"#,
        ]))
        .env("XAI_API_KEY", FAKE),
        case(&["xai", "v1.stt", "--method", "WS", "--data", "{}"]),
    ];
    ORACLE.assert_same_calls("WebSocket refusal and POST sibling", answered(cases));

    // Verify WS refusal neither invoked op nor failed trying to read the missing file.
    for c in [&ws_before_creds, &ws_before_body_file] {
        let sandbox = Sandbox::new();
        let outcome = run_in(Cli::Rust, c, &sandbox);
        assert_eq!(outcome.code, 1, "{}", outcome.stderr);
        assert!(
            outcome.stderr.contains("WebSocket"),
            "{}: {}",
            c.label(),
            outcome.stderr
        );
        assert!(!sandbox.work().join("op-ran").exists());
    }
}

#[test]
fn cli_grammar_overloaded_collection_rows() {
    struct Row {
        provider: &'static str,
        method: &'static str,
        dot_path: &'static str,
        plain_flag: &'static str,
        legacy_flag: &'static str,
        sample_id: &'static str,
        base_flags: &'static [&'static str],
        default_data: Option<&'static str>,
        by_id_data: Option<&'static str>,
        uses_base_url: bool,
    }
    let rows = [
        Row {
            provider: "openai",
            method: "POST",
            dot_path: "v1.chat.completions",
            plain_flag: "id",
            legacy_flag: "reqOrId",
            sample_id: "chatcmpl_123",
            base_flags: &[],
            default_data: Some(r#"{"model":"gpt-4o","messages":[{"role":"user","content":"hi"}]}"#),
            by_id_data: Some(r#"{"metadata":{"k":"v"}}"#),
            uses_base_url: true,
        },
        Row {
            provider: "openai",
            method: "GET",
            dot_path: "v1.batches",
            plain_flag: "id",
            legacy_flag: "idOrOpts",
            sample_id: "batch_123",
            base_flags: &[],
            default_data: None,
            by_id_data: None,
            uses_base_url: true,
        },
        Row {
            provider: "openai",
            method: "GET",
            dot_path: "v1.chat.completions",
            plain_flag: "id",
            legacy_flag: "idOrOpts",
            sample_id: "chatcmpl_123",
            base_flags: &[],
            default_data: None,
            by_id_data: None,
            uses_base_url: true,
        },
        Row {
            provider: "openai",
            method: "GET",
            dot_path: "v1.files",
            plain_flag: "id",
            legacy_flag: "idOrOpts",
            sample_id: "file_123",
            base_flags: &[],
            default_data: None,
            by_id_data: None,
            uses_base_url: true,
        },
        Row {
            provider: "openai",
            method: "GET",
            dot_path: "v1.fineTuning.jobs",
            plain_flag: "id",
            legacy_flag: "idOrOpts",
            sample_id: "ftjob_123",
            base_flags: &[],
            default_data: None,
            by_id_data: None,
            uses_base_url: true,
        },
        Row {
            provider: "openai",
            method: "GET",
            dot_path: "v1.organization.projects",
            plain_flag: "id",
            legacy_flag: "idOrOpts",
            sample_id: "proj_123",
            base_flags: &[],
            default_data: None,
            by_id_data: None,
            uses_base_url: true,
        },
        Row {
            provider: "openai",
            method: "GET",
            dot_path: "v1.vectorStores",
            plain_flag: "id",
            legacy_flag: "idOrOpts",
            sample_id: "vs_123",
            base_flags: &[],
            default_data: None,
            by_id_data: None,
            uses_base_url: true,
        },
        Row {
            provider: "polymarket",
            method: "GET",
            dot_path: "clob.markets",
            plain_flag: "conditionId",
            legacy_flag: "paramsOrConditionIdOrSignal",
            sample_id: "cond_123",
            base_flags: &[],
            default_data: None,
            by_id_data: None,
            uses_base_url: false,
        },
        Row {
            provider: "polymarket",
            method: "GET",
            dot_path: "gamma.comments",
            plain_flag: "id",
            legacy_flag: "paramsOrIdOrSignal",
            sample_id: "comment_123",
            base_flags: &[],
            default_data: None,
            by_id_data: None,
            uses_base_url: false,
        },
        Row {
            provider: "polymarket",
            method: "GET",
            dot_path: "gamma.events",
            plain_flag: "id",
            legacy_flag: "paramsOrIdOrSignal",
            sample_id: "event_123",
            base_flags: &[],
            default_data: None,
            by_id_data: None,
            uses_base_url: false,
        },
        Row {
            provider: "polymarket",
            method: "GET",
            dot_path: "gamma.markets",
            plain_flag: "id",
            legacy_flag: "paramsOrIdOrSignal",
            sample_id: "market_123",
            base_flags: &[],
            default_data: None,
            by_id_data: None,
            uses_base_url: false,
        },
        Row {
            provider: "polymarket",
            method: "GET",
            dot_path: "gamma.series",
            plain_flag: "id",
            legacy_flag: "paramsOrIdOrSignal",
            sample_id: "series_123",
            base_flags: &[],
            default_data: None,
            by_id_data: None,
            uses_base_url: false,
        },
        Row {
            provider: "polymarket",
            method: "GET",
            dot_path: "gamma.tags",
            plain_flag: "id",
            legacy_flag: "paramsOrIdOrSignal",
            sample_id: "tag_123",
            base_flags: &[],
            default_data: None,
            by_id_data: None,
            uses_base_url: false,
        },
        Row {
            provider: "xai",
            method: "GET",
            dot_path: "v1.batches",
            plain_flag: "id",
            legacy_flag: "paramsOrIdOrSignal",
            sample_id: "batch_123",
            base_flags: &[],
            default_data: None,
            by_id_data: None,
            uses_base_url: true,
        },
        Row {
            provider: "xai",
            method: "GET",
            dot_path: "managementApi.v1.collections",
            plain_flag: "id",
            legacy_flag: "paramsOrIdOrSignal",
            sample_id: "col_123",
            base_flags: &[],
            default_data: None,
            by_id_data: None,
            uses_base_url: false,
        },
        Row {
            provider: "xai",
            method: "GET",
            dot_path: "managementApi.v1.collections.documents",
            plain_flag: "fileId",
            legacy_flag: "paramsOrFileId",
            sample_id: "file_123",
            base_flags: &["--collectionId", "col_1"],
            default_data: None,
            by_id_data: None,
            uses_base_url: false,
        },
        Row {
            provider: "xai",
            method: "GET",
            dot_path: "v1.customVoices",
            plain_flag: "voiceId",
            legacy_flag: "paramsOrVoiceIdOrSignal",
            sample_id: "voice_123",
            base_flags: &[],
            default_data: None,
            by_id_data: None,
            uses_base_url: true,
        },
        Row {
            provider: "xai",
            method: "GET",
            dot_path: "v1.files",
            plain_flag: "fileId",
            legacy_flag: "paramsOrFileIdOrSignal",
            sample_id: "file_123",
            base_flags: &[],
            default_data: None,
            by_id_data: None,
            uses_base_url: true,
        },
        Row {
            provider: "xai",
            method: "GET",
            dot_path: "v1.imageGenerationModels",
            plain_flag: "modelId",
            legacy_flag: "modelIdOrSignal",
            sample_id: "grok-2-image",
            base_flags: &[],
            default_data: None,
            by_id_data: None,
            uses_base_url: true,
        },
        Row {
            provider: "xai",
            method: "GET",
            dot_path: "v1.languageModels",
            plain_flag: "modelId",
            legacy_flag: "modelIdOrSignal",
            sample_id: "grok-4",
            base_flags: &[],
            default_data: None,
            by_id_data: None,
            uses_base_url: true,
        },
        Row {
            provider: "xai",
            method: "GET",
            dot_path: "v1.models",
            plain_flag: "modelId",
            legacy_flag: "modelIdOrSignal",
            sample_id: "grok-4",
            base_flags: &[],
            default_data: None,
            by_id_data: None,
            uses_base_url: true,
        },
        Row {
            provider: "xai",
            method: "GET",
            dot_path: "v1.videoGenerationModels",
            plain_flag: "modelId",
            legacy_flag: "modelIdOrSignal",
            sample_id: "grok-imagine-video",
            base_flags: &[],
            default_data: None,
            by_id_data: None,
            uses_base_url: true,
        },
    ];

    let mut cases = Vec::new();
    for row in &rows {
        let base = || {
            let mut c = case(&[row.provider, row.dot_path, "--method", row.method]);
            for f in row.base_flags {
                c = c.arg(f);
            }
            if row.uses_base_url {
                c = to_server(c);
            } else {
                // Endpoints with fixed hosts still log the built URL under --verbose
                // before the loopback jail refuses the outbound socket.
                c = c.arg("--verbose");
            }
            if row.provider == "polymarket" {
                c
            } else {
                with_credentials(c, row.provider)
            }
        };

        // 1. Default (collection/create) form.
        let mut def = base();
        if let Some(data) = row.default_data {
            def = def.arg("--data").arg(data);
        }
        cases.push(def);

        // 2. Plain flag form.
        let mut plain = base()
            .arg(&format!("--{}", row.plain_flag))
            .arg(row.sample_id);
        if let Some(data) = row.by_id_data {
            plain = plain.arg("--data").arg(data);
        }
        cases.push(plain);

        // 3. Legacy internal overload alias form.
        let mut legacy = base()
            .arg(&format!("--{}", row.legacy_flag))
            .arg(row.sample_id);
        if let Some(data) = row.by_id_data {
            legacy = legacy.arg("--data").arg(data);
        }
        cases.push(legacy);

        // 4. Unknown flag hint advertises plain flag, never legacy alias.
        cases.push(base().arg("--bogusFlag").arg("x"));
    }
    ORACLE.assert_same_calls("overloaded collection/by-id rows", answered(cases));
}

// ---------------------------------------------------------------------------
// tests/unit/cli-output.test.ts
// ---------------------------------------------------------------------------

#[test]
fn cli_output_help_exit_codes_matches_readme() {
    let outcome = run(Cli::Rust, &line("help exit-codes"));
    assert_eq!(outcome.code, 0, "{}", outcome.stderr);
    let readme = fs::read_to_string(repo_root().join("packages/cli/README.md"))
        .expect("packages/cli/README.md must exist");
    let table_block = outcome.stdout.trim_end();
    // Extract the plain-text exit table from `help exit-codes` and verify the
    // README embeds it byte-for-byte inside its ```text block.
    let table_lines: Vec<&str> = table_block
        .lines()
        .skip_while(|line| !line.starts_with("code "))
        .take_while(|line| !line.is_empty())
        .collect();
    assert!(
        !table_lines.is_empty(),
        "help exit-codes must print a table"
    );
    let table = table_lines.join("\n");
    assert!(
        readme.contains(&format!("```text\n{table}\n```")),
        "packages/cli/README.md missing exit code table:\n{table}"
    );
    for code in [
        "usage",
        "skill_unmanaged",
        "not_found",
        "auth",
        "forbidden",
        "paygate",
        "rate_limit",
        "network",
        "api",
        "setup_incomplete",
        "ambiguous",
    ] {
        assert!(table.contains(code), "exit table missing {code}");
    }
}

#[test]
fn cli_output_exit_codes_all_nine_and_network() {
    let openai_get =
        || to_server(line("openai v1.models --method GET")).env("OPENAI_API_KEY", FAKE);

    // Real CLI commands that reach every exit status 0 through 8, including
    // both exit-6 `network` triggers (refused port + DNS failure) and a
    // statusless exit-7 `api` exception.
    let expected_codes: Vec<(i32, Option<&str>, Call)> = vec![
        (0, None, Call::new(openai_get(), Answer::json(r#"{"ok":true}"#))),
        (
            1,
            Some("usage"),
            Call::new(openai_get().arg("--nope").arg("1"), Answer::json("{}")),
        ),
        (
            2,
            Some("not_found"),
            Call::new(
                openai_get(),
                Answer::status_json(404, r#"{"error":{"message":"no such model"}}"#),
            ),
        ),
        (
            3,
            Some("auth"),
            Call::new(
                to_server(line("openai v1.models --method GET")),
                Answer::json("{}"),
            ),
        ),
        (
            3,
            Some("auth"),
            Call::new(
                openai_get(),
                Answer::status_json(401, r#"{"error":{"message":"bad key"}}"#),
            ),
        ),
        (
            4,
            Some("forbidden"),
            Call::new(
                openai_get(),
                Answer::status_json(403, r#"{"error":{"message":"not allowed"}}"#),
            ),
        ),
        (
            4,
            Some("paygate"),
            Call::new(
                to_server(case(&[
                    "kie",
                    "api.v1.jobs.createTask",
                    "--paygate-secret-file",
                    "secret.txt",
                    "--data",
                    "{}",
                ]))
                .env("KIE_API_KEY", FAKE)
                .file("work/secret.txt", SECRET),
                Answer::json("{}"),
            ),
        ),
        (
            5,
            Some("rate_limit"),
            Call::new(
                openai_get(),
                Answer::status_json(429, r#"{"error":{"message":"slow down"}}"#),
            ),
        ),
        (
            6,
            Some("network"),
            Call::new(
                case(&[
                    "fal",
                    "storage.upload.completeMultipart",
                    "--verbose",
                    "--data",
                    r#"{"upload_url":"http://127.0.0.1:9/up","parts":[{"partNumber":1,"etag":"e"}]}"#,
                ])
                .env("FAL_API_KEY", FAKE),
                Answer::json("{}"),
            ),
        ),
        (
            6,
            Some("network"),
            Call::new(
                case(&[
                    "fal",
                    "storage.upload.completeMultipart",
                    "--verbose",
                    "--data",
                    r#"{"upload_url":"http://no-such-host.invalid/up","parts":[{"partNumber":1,"etag":"e"}]}"#,
                ])
                .env("FAL_API_KEY", FAKE),
                Answer::json("{}"),
            ),
        ),
        (
            6,
            Some("network"),
            Call::new(
                case(&[
                    "fal",
                    "storage.upload.initiate",
                    "--verbose",
                    "--data",
                    r#"{"content_type":"image/png","file_name":"a.png"}"#,
                ])
                .env("FAL_API_KEY", FAKE),
                Answer::json("{}"),
            ),
        ),
        (
            7,
            Some("api"),
            Call::new(
                openai_get(),
                Answer::status_json(500, r#"{"error":{"message":"upstream exploded"}}"#),
            ),
        ),
        (
            7,
            Some("api"),
            Call::new(
                case(&[
                    "zaicoding",
                    "api.coding.paas.v4.chat.completions",
                    "--data",
                    r#"{"model":"glm-4.5","stream":true,"messages":[]}"#,
                ])
                .env("ZAI_CODING_PLAN_API_KEY", FAKE),
                Answer::json("{}"),
            ),
        ),
        (
            8,
            Some("ambiguous"),
            Call::new(
                to_server(case(&["openai", "v1.files", "--id", "file_abc"]))
                    .env("OPENAI_API_KEY", FAKE),
                Answer::json("{}"),
            ),
        ),
    ];

    let calls: Vec<Call> = expected_codes.iter().map(|(_, _, c)| c.clone()).collect();
    ORACLE.assert_same_calls("all nine exit codes and exit 6 network", calls);

    let mut reached: BTreeSet<i32> = BTreeSet::new();
    for (want_exit, want_code, call) in &expected_codes {
        let server = Server::start(call.respond.clone());
        let res = run_call(Cli::Rust, call, &server);
        assert_eq!(
            res.outcome.code,
            *want_exit,
            "{}: stderr={}",
            call.case.label(),
            res.outcome.stderr
        );
        reached.insert(res.outcome.code);
        if let Some(code) = want_code {
            assert!(res.outcome.stdout.is_empty(), "{}", call.case.label());
            if *want_exit == 6 {
                assert!(
                    res.outcome
                        .stderr
                        .lines()
                        .any(|l| l.starts_with("[apicity] ") && l.contains(" http")),
                    "exit-6 network call must log target URL under --verbose: {}",
                    res.outcome.stderr
                );
            }
            let json_line = res
                .outcome
                .stderr
                .lines()
                .rfind(|l| !l.trim().is_empty())
                .expect("non-empty stderr");
            let env: Value = serde_json::from_str(json_line).expect("JSON error envelope");
            assert_eq!(env["ok"], Value::Bool(false));
            assert_eq!(env["code"], Value::String((*code).to_string()));
        }
    }
    assert_eq!(reached, (0..=8).collect::<BTreeSet<i32>>());
}

// ---------------------------------------------------------------------------
// tests/unit/cli-output-downloads.test.ts
// ---------------------------------------------------------------------------

fn media_file(name: &str) -> Answer {
    match name {
        "preview.png" => Answer::new(200, "image/png", &[1, 2, 3]),
        "one.png" => Answer::new(200, "image/png", &[1]),
        "two.png" => Answer::new(200, "image/png", &[2]),
        "three.png" => Answer::new(200, "image/png", &[3]),
        "clip" => Answer::new(200, "application/octet-stream", &[4, 5, 6]),
        "captions.srt" => Answer::new(
            200,
            "text/plain; charset=utf-8",
            b"1\n00:00:00,000 --> 00:00:01,000\nA cat.\n",
        ),
        "page" => {
            Answer::new(200, "text/html; charset=utf-8", b"<!DOCTYPE html><html>").pace(Pace::Open)
        }
        other if other.starts_with("mask-") => Answer::new(200, "image/png", other.as_bytes()),
        _ => Answer::new(404, "text/plain", b"not found"),
    }
}

fn wavespeed_media(result: &str) -> Call {
    let case = to_server(line(
        "wavespeed api.v3.predictions.result --id abc --output-dir out",
    ))
    .env("WAVESPEED_API_KEY", FAKE);
    Call::with(case, with_media(Answer::json(result), media_file))
}

#[test]
fn cli_output_downloads_upload_tickets_and_pages() {
    let calls = vec![
        // fal storage.upload.initiate / initiateMultipart use restBaseURL
        // (https://rest.fal.ai), which --base-url does not move; these two cases
        // prove the CLI dispatches both endpoints to rest.fal.ai while the two
        // local-server ticket cases below prove the media walk skips upload
        // tickets without fetching either file_url or upload_url.
        Call::new(
            case(&[
                "fal",
                "storage.upload.initiate",
                "--verbose",
                "--data",
                r#"{"file_name":"cat1.jpg","content_type":"image/jpeg"}"#,
            ])
            .env("FAL_API_KEY", FAKE),
            Answer::json("{}"),
        ),
        Call::new(
            case(&[
                "fal",
                "storage.upload.initiateMultipart",
                "--verbose",
                "--data",
                r#"{"file_name":"cat1.jpg","content_type":"image/jpeg"}"#,
            ])
            .env("FAL_API_KEY", FAKE),
            Answer::json("{}"),
        ),
        // Upload tickets: upload_url / uploadUrl suppress fetching file_url.
        wavespeed_media(
            r#"{"file_url":"{server}/media/preview.png","upload_url":"{server}/media/put?sig=test"}"#,
        ),
        wavespeed_media(
            r#"{"file_url":"{server}/media/preview.png","uploadUrl":"{server}/media/put?sig=test"}"#,
        ),
        // Web page whose body stays open is left unread; .srt text/plain saves.
        wavespeed_media(r#"{"citation":{"url":"{server}/media/page"}}"#),
        wavespeed_media(r#"{"captions":{"url":"{server}/media/captions.srt"}}"#),
        // Non-http(s) fileData.fileUri schemes are never fetched.
        wavespeed_media(
            r#"{"candidates":[{"content":{"parts":[{"fileData":{"mimeType":"video/mp4","fileUri":"extend://media-id"}}]}}]}"#,
        ),
        wavespeed_media(
            r#"{"candidates":[{"content":{"parts":[{"fileData":{"mimeType":"video/mp4","fileUri":"data:video/mp4;base64,AAAA"}}]}}]}"#,
        ),
        wavespeed_media(
            r#"{"candidates":[{"content":{"parts":[{"fileData":{"mimeType":"video/mp4","fileUri":"gs://bucket/clip.mp4"}}]}}]}"#,
        ),
        wavespeed_media(
            r#"{"candidates":[{"content":{"parts":[{"fileData":{"mimeType":"video/mp4","fileUri":"file:///etc/hostname"}}]}}]}"#,
        ),
    ];
    ORACLE.assert_same_calls("upload tickets, pages, and fileUri schemes", calls);
}

#[test]
fn cli_output_downloads_inline_media() {
    const B64_A: &str = "bm90IHJlYWxseSBhbiBpbWFnZQ==";
    const B64_B: &str = "YW5vdGhlciBpbWFnZQ==";

    let flow2api_gen = |body: &str| {
        Call::new(
            to_server(case(&[
                "flow2api",
                "v1beta.models.generateContent",
                "--model",
                "gemini-x",
                "--data",
                r#"{"contents":[{"parts":[{"text":"a cat"}]}]}"#,
                "--output-dir",
                "out",
            ]))
            .env("FLOW2API_API_KEY", FAKE),
            Answer::json(body),
        )
    };
    let veo_fetch = |body: &str| {
        Call::new(
            to_server(case(&[
                "google",
                "v1.projects.locations.publishers.google.models.fetchPredictOperation",
                "--project",
                "apicity-youtube",
                "--location",
                "us-central1",
                "--model",
                "veo-3.1-lite-generate-001",
                "--data",
                r#"{"operationName":"projects/apicity-youtube/locations/us-central1/publishers/google/models/veo-3.1-lite-generate-001/operations/op-1"}"#,
                "--output-dir",
                "out",
            ]))
            .env("GOOGLE_API_KEY", FAKE),
            Answer::json(body),
        )
    };
    let google_interactions = |body: &str| {
        Call::new(
            to_server(case(&[
                "google",
                "v1.projects.locations.global.interactions",
                "--method",
                "POST",
                "--project",
                "test-proj",
                "--data",
                r#"{"model":"lyria-3-pro-preview","input":"ambient"}"#,
                "--output-dir",
                "out",
            ]))
            .env("GOOGLE_API_KEY", FAKE),
            Answer::json(body),
        )
    };
    let nunchux_interactions = |body: &str| {
        Call::new(
            to_server(case(&[
                "nunchux",
                "v2.google.v1beta.interactions",
                "--method",
                "POST",
                "--data",
                r#"{"model":"gemini-x","input":"p"}"#,
                "--output-dir",
                "out",
            ]))
            .env("NUNCHUX_API_KEY", FAKE),
            Answer::json(body),
        )
    };
    let eleven_ts = |output_format: &str, body: &str| {
        Call::new(
            to_server(case(&[
                "elevenlabs",
                "v1.textToSpeech.withTimestamps",
                "--voiceId",
                "21m00Tcm4TlvDq8ikWAM",
                "--data",
                &format!(r#"{{"text":"hi","output_format":"{output_format}"}}"#),
                "--output-dir",
                "out",
            ]))
            .env("ELEVENLABS_API_KEY", FAKE),
            Answer::json(body),
        )
    };

    let flow2api_img = format!(
        r#"{{"candidates":[{{"content":{{"role":"model","parts":[{{"inlineData":{{"mimeType":"image/jpeg","data":"{B64_A}"}}}}]}},"finishReason":"STOP"}}]}}"#
    );
    let flow2api_sse = format!(
        "data: {{\"candidates\":[{{\"content\":{{\"role\":\"model\",\"parts\":[{{\"text\":\"progress\"}}]}}}}]}}\n\ndata: {flow2api_img}\n\n"
    );
    let eleven_stream_chunks = format!(
        "{{\"audio_base64\":\"{B64_A}\",\"alignment\":null}}\n{{\"audio_base64\":\"{B64_B}\",\"alignment\":null}}\n"
    );

    let calls = vec![
        // Gemini inlineData: png, jpeg, wav, and non-media data strings left alone
        // (via flow2api v1beta.models.generateContent, which accepts --base-url).
        flow2api_gen(&format!(
            r#"{{"candidates":[{{"content":{{"parts":[{{"inlineData":{{"mimeType":"image/png","data":"{B64_A}"}}}}]}}}}]}}"#
        )),
        flow2api_gen(&format!(
            r#"{{"candidates":[{{"content":{{"parts":[{{"inlineData":{{"mimeType":"image/jpeg","data":"{B64_A}"}}}}]}}}}]}}"#
        )),
        flow2api_gen(&format!(
            r#"{{"candidates":[{{"content":{{"parts":[{{"inlineData":{{"mimeType":"audio/wav","data":"{B64_A}"}}}}]}}}}]}}"#
        )),
        flow2api_gen(&format!(
            r#"{{"data":"{B64_A}","item":{{"mimeType":"image/png","data":"{B64_A}"}},"inlineData":{{"data":"{B64_A}"}}}}"#
        )),
        // Veo gcsUri download failure records gcsUri_savedTo error without throwing.
        veo_fetch(
            r#"{"name":"op-1","done":true,"response":{"videos":[{"gcsUri":"gs://bucket/dir/clip.mp4","mimeType":"video/mp4"}]}}"#,
        ),
        // OpenAI Images b64_json: two images under one output_format ("webp") save -1.webp and -2.webp.
        Call::new(
            to_server(case(&[
                "openai",
                "v1.images.generations",
                "--data",
                r#"{"model":"m","prompt":"p"}"#,
                "--output-dir",
                "out",
            ]))
            .env("OPENAI_API_KEY", FAKE),
            Answer::json(&format!(
                r#"{{"created":1,"output_format":"webp","data":[{{"b64_json":"{B64_A}"}},{{"b64_json":"{B64_B}"}}]}}"#
            )),
        ),
        // Nunchux v1.videos.generations b64_json saves as .mp4; null left alone.
        Call::new(
            to_server(case(&[
                "nunchux",
                "v1.videos.generations",
                "--data",
                r#"{"model":"m","prompt":"p"}"#,
                "--output-dir",
                "out",
            ]))
            .env("NUNCHUX_API_KEY", FAKE),
            Answer::json(&format!(
                r#"{{"data":[{{"b64_json":"{B64_A}","duration":4}}]}}"#
            )),
        ),
        Call::new(
            to_server(case(&[
                "openai",
                "v1.images.generations",
                "--data",
                r#"{"model":"m","prompt":"p"}"#,
                "--output-dir",
                "out",
            ]))
            .env("OPENAI_API_KEY", FAKE),
            Answer::json(r#"{"data":[{"b64_json":null,"url":null}]}"#),
        ),
        // flow2api generateContent and streamGenerateContent save inline jpeg.
        Call::new(
            to_server(case(&[
                "flow2api",
                "v1beta.models.generateContent",
                "--model",
                "nano-banana-3",
                "--data",
                r#"{"contents":[{"parts":[{"text":"a cat"}]}]}"#,
                "--output-dir",
                "out",
            ]))
            .env("FLOW2API_API_KEY", FAKE),
            Answer::json(&flow2api_img),
        ),
        Call::new(
            to_server(case(&[
                "flow2api",
                "v1beta.models.streamGenerateContent",
                "--model",
                "nano-banana-3",
                "--data",
                r#"{"contents":[{"parts":[{"text":"a cat"}]}]}"#,
                "--output-dir",
                "out",
            ]))
            .env("FLOW2API_API_KEY", FAKE),
            Answer::new(200, "text/event-stream", flow2api_sse.as_bytes()),
        ),
        // Gemini Interactions steps[].content[] media and non-media signatures.
        google_interactions(&format!(
            r#"{{"object":"interaction","steps":[{{"type":"thought","signature":"AY89a18iw9WMTFPGXSnYJF+wTX06Ve"}},{{"type":"model_output","content":[{{"type":"video","mime_type":"video/mp4","data":"{B64_A}"}}]}}]}}"#
        )),
        google_interactions(&format!(
            r#"{{"object":"interaction","steps":[{{"type":"thought","signature":"EvnQIgr10CIBWNUHe4GhQ61VPtpSys"}},{{"type":"model_output","content":[{{"type":"audio","mime_type":"audio/mpeg","data":"{B64_A}"}}]}}]}}"#
        )),
        nunchux_interactions(&format!(
            r#"{{"object":"interaction","steps":[{{"type":"thought","signature":"AY89a18iw9WMTFPGXSnYJF+wTX06Ve"}},{{"type":"model_output","content":[{{"type":"image","mime_type":"image/jpeg","data":"{B64_A}"}}]}}]}}"#
        )),
        google_interactions(&format!(
            r#"{{"thoughtSignature":"{B64_A}","steps":[{{"type":"thought","signature":"{B64_A}"}},{{"type":"model_output","content":[{{"type":"text","mime_type":"image/png","data":"{B64_A}"}},{{"type":"image","mime_type":"application/json","data":"{B64_A}"}},{{"type":"image","mime_type":"image/","data":"{B64_A}"}},{{"type":"image","data":"{B64_A}"}},{{"mime_type":"image/png","data":"{B64_A}"}},{{"type":"image","mime_type":"image/jpeg","data":""}}]}}]}}"#
        )),
        // ElevenLabs audio_base64 outputFormat variants and streamed chunks.
        eleven_ts(
            "wav_44100",
            &format!(r#"{{"audio_base64":"{B64_A}","alignment":null}}"#),
        ),
        eleven_ts(
            "opus_48000_128",
            &format!(r#"{{"audio_base64":"{B64_A}","alignment":null}}"#),
        ),
        eleven_ts(
            "ulaw_8000",
            &format!(r#"{{"audio_base64":"{B64_A}","alignment":null}}"#),
        ),
        eleven_ts(
            "mp3_44100_128",
            &format!(r#"{{"audio_base64":"{B64_A}","alignment":null}}"#),
        ),
        Call::new(
            to_server(case(&[
                "elevenlabs",
                "v1.textToSpeech.stream.withTimestamps",
                "--voiceId",
                "21m00Tcm4TlvDq8ikWAM",
                "--data",
                r#"{"text":"hi","output_format":"wav_44100"}"#,
                "--output-dir",
                "out",
            ]))
            .env("ELEVENLABS_API_KEY", FAKE),
            Answer::new(200, "application/jsonl", eleven_stream_chunks.as_bytes()),
        ),
        // ElevenLabs previews[].audio_base_64: two previews typed by media_type
        // (audio/mpeg -> .mp3 and audio/wav -> .wav) plus empty preview left untouched.
        Call::new(
            to_server(case(&[
                "elevenlabs",
                "v1.textToVoice.design",
                "--data",
                r#"{"voice_description":"warm","text":"hello"}"#,
                "--output-dir",
                "out",
            ]))
            .env("ELEVENLABS_API_KEY", FAKE),
            Answer::json(&format!(
                r#"{{"previews":[{{"audio_base_64":"{B64_A}","generated_voice_id":"voice-1","media_type":"audio/mpeg"}},{{"audio_base_64":"{B64_B}","generated_voice_id":"voice-2","media_type":"audio/wav"}}]}}"#
            )),
        ),
        Call::new(
            to_server(case(&[
                "elevenlabs",
                "v1.textToVoice.design",
                "--data",
                r#"{"voice_description":"warm","text":"hello"}"#,
                "--output-dir",
                "out",
            ]))
            .env("ELEVENLABS_API_KEY", FAKE),
            Answer::json(
                r#"{"previews":[{"audio_base_64":"","generated_voice_id":"voice-empty","media_type":"audio/mpeg"}]}"#,
            ),
        ),
    ];
    ORACLE.assert_same_calls("inline media outputs", calls.clone());
    // Prove every inline-media case actually reached the server and exited 0.
    for call in &calls {
        let server = Server::start(call.respond.clone());
        let res = run_call(Cli::Rust, call, &server);
        assert_eq!(
            res.outcome.code,
            0,
            "{}: {}",
            call.case.label(),
            res.outcome.stderr
        );
        assert!(
            !res.requests.trim().is_empty(),
            "{}: no request reached server",
            call.case.label()
        );
    }
}

#[test]
fn cli_output_downloads_lists_and_result_json() {
    let calls = vec![
        // Three distinct .png URLs in one result save three distinct -1/-2/-3.png files.
        wavespeed_media(
            r#"{"items":[{"url":"{server}/media/one.png"},{"url":"{server}/media/two.png"},{"url":"{server}/media/three.png"}]}"#,
        ),
        // resultUrls list saves every link in order as -1.png, -2.png.
        wavespeed_media(
            r#"{"data":{"resultUrls":["{server}/media/one.png","{server}/media/two.png"]}}"#,
        ),
        // Mixed outputs list keeps place of a web page, non-URL string, 404 error, and media file.
        wavespeed_media(
            r#"{"outputs":["{server}/media/page","a caption","{server}/media/gone","{server}/media/clip"]}"#,
        ),
        // All-page / empty / malformed / non-string list items come back as sent.
        wavespeed_media(
            r#"{"page":{"outputs":["{server}/media/page"]},"json":{"resultJson":"{\"resultUrls\":[\"{server}/media/page\"]}"},"waiting":{"outputs":[],"resultJson":""},"broken":{"resultJson":"{\"resultUrls\":[\"{server}/media/one.png\""},"objects":{"outputs":[{"type":"text","text":"hello"}]}}"#,
        ),
        // Upload tickets with resultUrls / resultJson are never fetched.
        wavespeed_media(
            r#"{"ticket":{"upload_url":"{server}/media/put","resultUrls":["{server}/media/one.png"],"resultJson":"{\"resultUrls\":[\"{server}/media/one.png\"]}"},"nested":{"resultJson":"{\"upload_url\":\"{server}/media/put\",\"resultUrls\":[\"{server}/media/one.png\"]}"}}"#,
        ),
        // Unconfirmed KIE keys and Suno stream_audio_url are left untouched.
        wavespeed_media(
            r#"{"response":{"resultUrl":"{server}/media/clip","originUrls":["{server}/media/clip"],"fullResultUrls":["{server}/media/clip"],"imageUrls":["{server}/media/one.png"],"resultImageUrl":"{server}/media/two.png","stream_audio_url":"{server}/media/clip"},"resultJson":"{\"resultUrl\":\"{server}/media/clip\",\"originUrls\":[\"{server}/media/clip\"],\"fullResultUrls\":[\"{server}/media/clip\"],\"imageUrls\":[\"{server}/media/one.png\"],\"resultImageUrl\":\"{server}/media/two.png\",\"stream_audio_url\":\"{server}/media/clip\"}"}"#,
        ),
        // resultJson deduplicates distinct links and ignores echoed param inputs.
        wavespeed_media(
            r#"{"param":"{\"image_url\":\"{server}/media/three.png\"}","resultJson":"{\"data\":[{\"audio_url\":\"{server}/media/clip\",\"image_url\":\"{server}/media/one.png\"}],\"resultUrls\":[\"{server}/media/one.png\",\"{server}/media/two.png\"]}"}"#,
        ),
    ];
    ORACLE.assert_same_calls("result lists and resultJson edge cases", calls);
}

#[test]
fn cli_output_downloads_finished_tasks() {
    let kie_record = |task_id: &str, body: String| {
        Call::with(
            to_server(case(&[
                "kie",
                "api.v1.jobs.recordInfo",
                "--taskId",
                task_id,
                "--output-dir",
                "out",
                "--json",
                "--quiet",
            ]))
            .env("KIE_API_KEY", FAKE),
            with_media(Answer::json(&body), media_file),
        )
    };
    let mask_segments = |count: usize, with_response: bool, task_id: &str| -> String {
        let segs: Vec<String> = (1..=count)
            .map(|i| format!(r#"{{"maskUrl":"{{server}}/media/mask-{i:02}.png"}}"#))
            .collect();
        let inner = format!(r#"{{"resultObject":{{"segments":[{}]}}}}"#, segs.join(","));
        let inner_escaped = inner.replace('\\', r#"\\"#).replace('"', r#"\""#);
        if with_response {
            format!(
                r#"{{"code":200,"msg":"success","data":{{"taskId":"{task_id}","state":"success","resultJson":"{inner_escaped}","response":{inner}}}}}"#
            )
        } else {
            format!(
                r#"{{"code":200,"msg":"success","data":{{"taskId":"{task_id}","state":"success","resultJson":"{inner_escaped}"}}}}"#
            )
        }
    };
    let calls = vec![
        // 1. KIE resultUrls + resultJson + layers_data.url deduplicated to 2 downloads (seedream-5-5).
        kie_record(
            "ddd95074ec8264624aace805c1435993",
            r#"{"code":200,"msg":"success","data":{"taskId":"ddd95074ec8264624aace805c1435993","state":"success","resultJson":"{\"resultUrls\":[\"{server}/media/one.png\",\"{server}/media/two.png\"]}","response":{"resultUrls":["{server}/media/one.png","{server}/media/two.png"],"resultObject":{"layers_data":[{"url":"{server}/media/one.png"},{"url":"{server}/media/two.png"}]}}}}"#.to_string(),
        ),
        // 2. KIE maskUrl in both resultJson and response.resultObject.segments (segment-edit, 10 masks).
        kie_record(
            "307f3813e6f11f5c709c2880945d8bdd",
            mask_segments(10, true, "307f3813e6f11f5c709c2880945d8bdd"),
        ),
        // 3. KIE maskUrl in both resultJson and response.resultObject.segments (segment-map, 36 masks).
        kie_record(
            "a2714c68328b3780918a2592ed4f42c0",
            mask_segments(36, true, "a2714c68328b3780918a2592ed4f42c0"),
        ),
        // 4. KIE maskUrl carried only inside resultJson (lifecycle, 9 masks).
        kie_record(
            "6251dd4cb45cc605f964799d9aa15c33",
            mask_segments(9, false, "6251dd4cb45cc605f964799d9aa15c33"),
        ),
        // 5. WaveSpeed outputs saved in order (4 outputs).
        Call::with(
            to_server(case(&[
                "wavespeed",
                "api.v3.predictions.result",
                "--id",
                "eb33365bcd1e491f894233474dd5c78e",
                "--output-dir",
                "out",
                "--json",
                "--quiet",
            ]))
            .env("WAVESPEED_API_KEY", FAKE),
            with_media(
                Answer::json(
                    r#"{"code":200,"data":{"id":"eb33365bcd1e491f894233474dd5c78e","status":"completed","outputs":["{server}/media/one.png","{server}/media/two.png","{server}/media/three.png","{server}/media/preview.png"]}}"#,
                ),
                media_file,
            ),
        ),
    ];
    ORACLE.assert_same_calls("finished KIE and WaveSpeed task downloads", calls);
}

// ---------------------------------------------------------------------------
// tests/unit/flow2api-cli.test.ts
// ---------------------------------------------------------------------------

#[test]
fn cli_flow2api_base_url_and_hints() {
    let mut calls = answered(vec![
        // FLOW2API_BASE_URL is a setting, not a credential: FLOW2API_BASE_URL alone
        // does not configure flow2api, whereas FLOW2API_API_KEY alone does.
        line("providers --json").env("FLOW2API_BASE_URL", "http://flow2api.example.test:8000"),
        line("providers --json").env("FLOW2API_API_KEY", FAKE),
        case(&["flow2api", "v1.models", "--method", "GET"])
            .env("FLOW2API_API_KEY", "")
            .env("FLOW2API_BASE_URL", "http://flow2api.example.test:8000"),
        // FLOW2API_BASE_URL from the process environment is passed to the factory.
        case(&["flow2api", "v1.models", "--method", "GET"])
            .env("FLOW2API_API_KEY", FAKE)
            .env("FLOW2API_BASE_URL", "{server}"),
        // --base-url wins over FLOW2API_BASE_URL.
        to_server(case(&["flow2api", "v1.models", "--method", "GET"]))
            .env("FLOW2API_API_KEY", FAKE)
            .env("FLOW2API_BASE_URL", "http://127.0.0.1:9"),
        // Empty FLOW2API_BASE_URL falls back to factory default http://localhost:8000.
        case(&["flow2api", "v1.models", "--method", "GET", "--verbose"])
            .env("FLOW2API_API_KEY", FAKE)
            .env("FLOW2API_BASE_URL", ""),
    ]);
    // UNKNOWN_MODEL_KEY error carries the provider's hint in the error envelope.
    calls.push(Call::new(
        to_server(case(&[
            "flow2api",
            "v1beta.models.generateContent",
            "--model",
            "nano-banana-3",
            "--data",
            r#"{"contents":[{"role":"user","parts":[{"text":"a lake"}]}],"generationConfig":{"imageConfig":{"aspectRatio":"16:9","imageSize":"4K"},"thinkingConfig":{"thinkingLevel":"HIGH"}}}"#,
        ]))
        .env("FLOW2API_API_KEY", FAKE),
        Answer::status_json(
            500,
            r#"{"error":{"code":500,"message":"Generation failed: Flow frontend RPC rejected: rpc=ogiZ0b, code=[5, None, [['type.googleapis.com/google.rpc.ErrorInfo', ['UNKNOWN_MODEL_KEY']]]]","status":"INTERNAL"}}"#,
        ),
    ));
    ORACLE.assert_same_calls("flow2api base URL and UNKNOWN_MODEL_KEY hint", calls);
}

// ---------------------------------------------------------------------------
// tests/unit/ids-in-addresses.test.ts
// ---------------------------------------------------------------------------

#[test]
fn ids_in_addresses_dot_segments_and_fal_dir() {
    let fal = |dir: &str| {
        to_server(case(&[
            "fal",
            "v1.serverless.files.list",
            "--data",
            &format!(r#"{{"dir":"{dir}"}}"#),
        ]))
        .env("FAL_API_KEY", FAKE)
    };
    let xai_del = |file_id: &str| {
        case(&[
            "xai",
            "managementApi.v1.collections.documents",
            "--method",
            "DELETE",
            "--collectionId",
            "col-1",
            "--fileId",
            file_id,
        ])
        .env("XAI_API_KEY", FAKE)
    };
    let poly_order = |order_id: &str| {
        with_credentials(
            case(&["polymarket", "clob.data.order", "--orderID", order_id]),
            "polymarket",
        )
    };
    let cases = vec![
        fal("a/b?c#d"),
        fal("."),
        fal(".."),
        fal("a/./b"),
        fal("a/../b"),
        xai_del(".."),
        xai_del("."),
        poly_order(".."),
        poly_order("."),
    ];
    let responder = NamedResponder::new(
        "ids_in_addresses_empty_array",
        Arc::new(|_: &Seen| Answer::json("[]")),
    );
    let calls: Vec<Call> = cases
        .into_iter()
        .map(|c| Call::with(c, responder.clone()))
        .collect();
    ORACLE.assert_same_calls("ids in addresses dot segments and fal dir", calls);
}

/// Differential cases for endpoints whose ids were not reached in the generic
/// `every_endpoint` id sweep because of missing file inputs, unexpected bodies
/// on body-less endpoints, or an invalid `full` vector body:
/// - anthropic `POST v1.skills.versions.create` (needs a valid file array)
/// - elevenlabs `GET v1.productions.orders.languages` and `POST v1.singleUseToken` (no body)
/// - polymarket `GET clob.markets` and `GET gamma.{comments,events,markets,series,tags}` (no body, recorded)
/// - google `POST v1.projects.locations.global.interactions` (valid request body)
#[test]
fn ids_in_addresses_unreached_endpoints() {
    let mut calls: Vec<Call> = Vec::new();
    let ok = Answer::json(r#"{"ok":true}"#);

    // 1. anthropic POST v1.skills.versions.create with a real file and splitting/dot skillId.
    for id in ["a/b?c#d", ".", ".."] {
        let skill_id = format!("--skillId={id}");
        let c = to_server(case(&[
            "anthropic",
            "v1.skills.versions.create",
            "--method",
            "POST",
            &skill_id,
            "--data",
            r#"{"files":[{"path":"x/SKILL.md","data":{"$file":"SKILL.md"}}]}"#,
        ]))
        .env("ANTHROPIC_API_KEY", FAKE)
        .file("work/SKILL.md", "---\nname: x\n---\n");
        calls.push(Call::new(c, ok.clone()));
    }

    // 2. elevenlabs GET v1.productions.orders.languages and POST v1.singleUseToken without a body.
    for (method, dot_path, flag) in [
        ("GET", "v1.productions.orders.languages", "--orderItemKind"),
        ("POST", "v1.singleUseToken", "--tokenType"),
    ] {
        for id in ["a/b?c#d", ".", ".."] {
            let arg = format!("{flag}={id}");
            let c = to_server(case(&["elevenlabs", dot_path, "--method", method, &arg]))
                .env("ELEVENLABS_API_KEY", FAKE);
            calls.push(Call::new(c, ok.clone()));
        }
    }

    // 3. polymarket GET clob.markets and gamma.{comments,events,markets,series,tags} without a body.
    // These have fixed upstream hosts, so each call is recorded (`APICITY_HAR_CAPTURE=all`) to
    // compare the exact outgoing request URL (e.g. `/comments/a%2Fb%3Fc%23d`) and dot refusals.
    for (dot_path, flag) in [
        ("clob.markets", "--conditionId"),
        ("gamma.comments", "--id"),
        ("gamma.events", "--id"),
        ("gamma.markets", "--id"),
        ("gamma.series", "--id"),
        ("gamma.tags", "--id"),
    ] {
        for id in ["a/b?c#d", ".", ".."] {
            let arg = format!("{flag}={id}");
            let c = recorded(with_credentials(
                case(&["polymarket", dot_path, "--method", "GET", &arg]),
                "polymarket",
            ));
            calls.push(Call::new(c, ok.clone()).loose(loose_headers("polymarket")));
        }
    }

    // 4. google POST v1.projects.locations.global.interactions with a valid body.
    for id in ["a/b?c#d", ".", ".."] {
        let project = format!("--project={id}");
        let c = to_server(case(&[
            "google",
            "v1.projects.locations.global.interactions",
            "--method",
            "POST",
            &project,
            "--data",
            r#"{"model":"gemini-omni-1.2-flash","input":"hello"}"#,
        ]))
        .env("GOOGLE_API_KEY", FAKE);
        calls.push(Call::new(c, ok.clone()));
    }

    ORACLE.assert_same_calls("ids in addresses unreached endpoints", calls);
}

/// Unit proof for `fal POST v1.serverless.files.uploadLocal`: the CLI cannot
/// supply a `Blob` for its undeclared `file` field, so exercise `Call::start`
/// directly to prove `target_path` keeps slashes while escaping `?`/`#` and
/// refuses `.`, `..`, `a/./b`, and `a/../b` before any request is sent.
#[test]
fn fal_upload_local_keeps_target_path_in_place() {
    use apicity_core::{Call as CoreCall, Context, Input};
    use indexmap::IndexMap;

    let (provider, endpoint) =
        apicity_spec::endpoint("fal", "POST", "v1.serverless.files.uploadLocal")
            .expect("fal uploadLocal endpoint");
    let blob = json!({"$blob": {"base64": "eA==", "filename": "a.txt", "type": "text/plain"}});

    let (_, req) = CoreCall::start(
        provider,
        endpoint,
        Input::new(
            IndexMap::new(),
            Some(json!({"target_path": "a/b?c#d", "file": blob})),
        ),
        Context::with_credential(FAKE),
    )
    .expect("uploadLocal should accept a/b?c#d");
    assert_eq!(req.method, "POST");
    assert_eq!(
        req.url,
        "https://api.fal.ai/v1/serverless/files/file/local/a/b%3Fc%23d"
    );

    for bad in [".", "..", "a/./b", "a/../b"] {
        let err = match CoreCall::start(
            provider,
            endpoint,
            Input::new(
                IndexMap::new(),
                Some(json!({"target_path": bad, "file": blob})),
            ),
            Context::with_credential(FAKE),
        ) {
            Err(err) => err,
            Ok((_, req)) => panic!(
                "uploadLocal must refuse stepping target_path {bad:?}, sent {} {}",
                req.method, req.url
            ),
        };
        assert!(
            err.message.contains("path segment")
                || err.message.contains("'.'")
                || err.message.contains(".."),
            "unexpected refusal for {bad:?}: {}",
            err.message
        );
    }
}
