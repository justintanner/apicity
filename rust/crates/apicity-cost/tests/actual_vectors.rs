//! Replays the vectors of `vectors/actual.mjs`: what `extractActual` and
//! `mergeActuals` read out of every recorded answer, out of changed copies of
//! them, out of one answer for each pricing row, and out of exchanges written
//! for one rule each.

mod common;

use common::{by_name, replay};

#[test]
fn every_recorded_answer_reads_as_the_typescript_reads_it() {
    replay("actual-recordings", by_name);
}

#[test]
fn changed_answers_read_as_the_typescript_reads_them() {
    replay("actual-changed", by_name);
}

#[test]
fn an_answer_for_every_pricing_row_matches_the_typescript() {
    replay("actual-rows", by_name);
}

#[test]
fn each_rule_of_the_reader_matches_the_typescript() {
    replay("actual-corners", by_name);
}
