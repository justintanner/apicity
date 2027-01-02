//! Tier 3, differential: every endpoint both CLIs know, called with every
//! parameter given, with text that needs escaping, with no request at all,
//! with `null` for one and without a key; and answered with failures, with
//! streams and with answers that break off. The server is a real local one.

#![cfg(unix)]

use crate::common;
use common::calls::to_server;
use common::oracle::Oracle;
use common::server::Answer;
use common::sweep::Swept;
use common::vectors::{
    broken_answers, calls_from, calls_from_each, calls_named, can_stream, command_line,
    command_with_key, explained_answers, one_of_each_reader, ordinary_answer, stream_answers,
    unwelcome_answers, with_credentials, with_ids_that_escape, with_null_request, with_stream,
    without_method, without_request, Vector, LOOKS_TWO_THINGS_UP,
};
use common::{both_forms, case, run, Case, Cli};

static ORACLE: Oracle = Oracle::new(module_path!());

#[test]
fn every_endpoint_with_every_parameter_does_the_same() {
    ORACLE.assert_same_sweep("every parameter", calls_named("full", &[ordinary_answer()]));
}

/// A path with several methods has to be told which, and so has one that only
/// deletes when its name does not say so. The other sweeps name every method.
#[test]
fn every_endpoint_without_its_method_named_does_the_same() {
    let unnamed = |vector: &Vector| without_method(command_with_key(vector));
    ORACLE.assert_same_sweep(
        "no method",
        calls_from("full", &[ordinary_answer()], unnamed),
    );
}

#[test]
fn every_endpoint_escapes_its_parameters_the_same() {
    ORACLE.assert_same_sweep_except(
        "escaping",
        calls_named("enc", &[ordinary_answer()]),
        &[LOOKS_TWO_THINGS_UP],
    );
}

/// An id with a slash, a question mark or a number sign in it, or one that is
/// a step in a path, could make a call reach another endpoint.
#[test]
fn every_endpoint_keeps_each_id_in_its_place_the_same() {
    let commands = |vector: &Vector| {
        let calls = with_ids_that_escape(vector);
        calls.iter().map(command_with_key).collect()
    };
    ORACLE.assert_same_sweep(
        "ids in addresses",
        calls_from_each("full", &[ordinary_answer()], commands),
    );
}

#[test]
fn every_endpoint_reports_an_unwelcome_answer_the_same() {
    ORACLE.assert_same_sweep_except(
        "unwelcome answers",
        calls_named("min", &unwelcome_answers()),
        &[LOOKS_TWO_THINGS_UP],
    );
}

/// The choice of endpoints depends only on the command. Vary the answer
/// after selecting them, in the same answer-then-endpoint order.
fn with_each_answer(calls: &[Swept], answers: Vec<Answer>) -> Vec<Swept> {
    answers
        .into_iter()
        .flat_map(|answer| {
            calls.iter().map(move |call| Swept {
                answer: answer.clone(),
                ..call.clone()
            })
        })
        .collect()
}

/// Each provider names the reason of a failure in a field of its own.
#[test]
fn every_field_that_explains_a_failure_is_read_the_same() {
    let calls = one_of_each_reader(calls_named("min", &[ordinary_answer()]));
    ORACLE.assert_same_sweep_except(
        "explained failures",
        with_each_answer(&calls, explained_answers()),
        &[LOOKS_TWO_THINGS_UP],
    );
}

#[test]
fn every_endpoint_copes_with_a_broken_answer_the_same() {
    ORACLE.assert_same_sweep_except(
        "broken answers",
        calls_named("min", &broken_answers()),
        &[LOOKS_TWO_THINGS_UP],
    );
}

/// Which S3 calls need the body differs from one to the next.
#[test]
fn every_s3_call_copes_with_a_broken_result_the_same() {
    let mut calls = calls_named("min", &broken_answers()[1..2]);
    calls.retain(|call| matches!(call.case.args[0].as_str(), "s3" | "b2"));
    ORACLE.assert_same_sweep("broken S3 results", calls);
}

#[test]
fn every_stream_ends_the_same() {
    let asking = |vector: &Vector| command_with_key(&with_stream(vector));
    let mut calls = calls_from("min", &[ordinary_answer()], asking);
    calls.retain(can_stream);
    ORACLE.assert_same_sweep("streams", with_each_answer(&calls, stream_answers()));
}

#[test]
fn every_endpoint_without_a_request_does_the_same() {
    let bare = |vector: &Vector| command_with_key(&without_request(vector));
    ORACLE.assert_same_sweep("no request", calls_from("full", &[ordinary_answer()], bare));
}

#[test]
fn every_endpoint_with_a_null_request_does_the_same() {
    let null = |vector: &Vector| command_with_key(&with_null_request(vector));
    ORACLE.assert_same_sweep(
        "null request",
        calls_from("full", &[ordinary_answer()], null),
    );
}

#[test]
fn every_endpoint_without_a_key_does_the_same() {
    ORACLE.assert_same_sweep(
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
    ORACLE.assert_same("WebSocket endpoints", both_forms(cases));
}
