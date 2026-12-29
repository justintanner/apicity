//! Replay the calls of the small functions the packages export beside their
//! clients (`rust/migrate/helper-vectors.mjs`).

use std::fs;
use std::path::Path;

use apicity_core::{helpers, Catalog, Error, Output};
use serde_json::Value;

use crate::outcome::diff_outcome;
use crate::Tally;

/// What the core gives for one line, as the result of a call.
fn replay(catalog: &Catalog, line: &Value) -> Result<Output, Error> {
    let text = |key: &str| line.get(key).and_then(Value::as_str).unwrap_or_default();
    let provider = catalog.provider(text("provider"));
    let provider =
        provider.ok_or_else(|| Error::usage(format!("no provider {}", text("provider"))))?;
    let args = line
        .get("args")
        .and_then(Value::as_array)
        .map(Vec::as_slice);
    let answer = helpers::call(provider, text("name"), args.unwrap_or_default())?;
    Ok(answer.map_or(Output::Empty, Output::Json))
}

/// Replay every line of `spec/helper-vectors.jsonl` for `providers`, or for
/// all of them when none is named.
pub fn run(catalog: &Catalog, dir: &Path, providers: &[String]) -> Tally {
    let mut tally = Tally::default();
    let text = fs::read_to_string(dir.join("helper-vectors.jsonl")).unwrap_or_default();
    for line in text.lines() {
        let line: Value = serde_json::from_str(line).unwrap_or_default();
        let provider = line["provider"].as_str().unwrap_or_default();
        if !providers.is_empty() && !providers.iter().any(|wanted| wanted == provider) {
            continue;
        }
        match diff_outcome(&line["outcome"], &Value::Null, &replay(catalog, &line)) {
            None => tally.pass(),
            Some(difference) => {
                let (name, args) = (&line["name"], &line["args"]);
                tally.fail(format!("{provider} {name} {args}: {difference}"));
            }
        }
    }
    tally
}
