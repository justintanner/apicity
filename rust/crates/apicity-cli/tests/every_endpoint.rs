//! Tier 3, differential: every endpoint both CLIs know, called with every
//! parameter given, with text that needs escaping, with no request at all,
//! with `null` for one and without a key; and answered with failures, with
//! streams and with answers that break off. The server is a real local one.

#![cfg(unix)]

mod common;

use std::slice::from_ref;

use common::calls::to_server;
use common::sweep::assert_same_sweep;
use common::vectors::{
    broken_answers, calls_from, calls_named, can_stream, command_line, command_with_key,
    explained_answers, one_of_each_reader, ordinary_answer, stream_answers, unwelcome_answers,
    with_credentials, with_null_request, with_stream, without_method, without_request,
};
use common::{assert_same, both_forms, case, run, Case, Cli};
use serde_json::Value;

#[test]
fn every_endpoint_with_every_parameter_does_the_same() {
    assert_same_sweep("every parameter", calls_named("full", &[ordinary_answer()]));
}

/// A path with several methods has to be told which, and so has one that only
/// deletes when its name does not say so. The other sweeps name every method.
#[test]
fn every_endpoint_without_its_method_named_does_the_same() {
    let unnamed = |vector: &Value| without_method(command_with_key(vector));
    assert_same_sweep(
        "no method",
        calls_from("full", &[ordinary_answer()], unnamed),
    );
}

#[test]
fn every_endpoint_escapes_its_parameters_the_same() {
    assert_same_sweep("escaping", calls_named("enc", &[ordinary_answer()]));
}

#[test]
fn every_endpoint_reports_an_unwelcome_answer_the_same() {
    assert_same_sweep(
        "unwelcome answers",
        calls_named("min", &unwelcome_answers()),
    );
}

/// Each provider names the reason of a failure in a field of its own.
#[test]
fn every_field_that_explains_a_failure_is_read_the_same() {
    let answers = explained_answers();
    let calls = answers
        .iter()
        .flat_map(|answer| one_of_each_reader(calls_named("min", from_ref(answer))));
    assert_same_sweep("explained failures", calls.collect());
}

#[test]
fn every_endpoint_copes_with_a_broken_answer_the_same() {
    assert_same_sweep("broken answers", calls_named("min", &broken_answers()));
}

/// Which S3 calls need the body differs from one to the next.
#[test]
fn every_s3_call_copes_with_a_broken_result_the_same() {
    let mut calls = calls_named("min", &broken_answers()[1..2]);
    calls.retain(|call| matches!(call.case.args[0].as_str(), "s3" | "b2"));
    assert_same_sweep("broken S3 results", calls);
}

#[test]
fn every_stream_ends_the_same() {
    let asking = |vector: &Value| command_with_key(&with_stream(vector));
    let answers = stream_answers();
    let calls = answers
        .iter()
        .flat_map(|answer| calls_from("min", from_ref(answer), asking));
    assert_same_sweep("streams", calls.filter(can_stream).collect());
}

#[test]
fn every_endpoint_without_a_request_does_the_same() {
    let bare = |vector: &Value| command_with_key(&without_request(vector));
    assert_same_sweep("no request", calls_from("full", &[ordinary_answer()], bare));
}

#[test]
fn every_endpoint_with_a_null_request_does_the_same() {
    let null = |vector: &Value| command_with_key(&with_null_request(vector));
    assert_same_sweep(
        "null request",
        calls_from("full", &[ordinary_answer()], null),
    );
}

#[test]
fn every_endpoint_without_a_key_does_the_same() {
    assert_same_sweep(
        "no key",
        calls_from("full", &[ordinary_answer()], command_line),
    );
}

/// Neither CLI opens a WebSocket: the row is there to be described. It has to
/// be asked for, because the same path can have a `POST` row as well.
#[test]
fn every_websocket_endpoint_is_refused_the_same() {
    let rows = apicity_spec::providers()
        .flat_map(|provider| &provider.endpoints)
        .filter(|endpoint| endpoint.method == "WS");
    let cases = rows.flat_map(|row| {
        let call = to_server(case(&[&row.provider, &row.dot_path, "--method", "WS"]));
        let call = with_credentials(call, &row.provider);
        [call.clone(), call.arg("--data").arg("{}")]
    });
    let cases: Vec<Case> = cases.collect();
    for case in &cases {
        let refusal = run(Cli::Rust, case).stderr;
        assert!(
            refusal.contains("WebSocket"),
            "{} says {refusal}",
            case.label()
        );
    }
    assert_same("WebSocket endpoints", both_forms(cases));
}
