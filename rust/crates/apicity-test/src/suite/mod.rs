//! Replay Vitest's ordered calls into the three native modules. A Vitest file
//! owns its own module instances. The native handle tables for providers,
//! calls, streams, sessions and HAR bodies are all thread-local.

mod abi;
mod media;

use std::collections::HashMap;
use std::fs;
use std::io::{BufRead, BufReader};
use std::path::Path;
use std::thread;

use flate2::read::GzDecoder;
use serde::Deserialize;

use crate::{recordings, Tally};
use abi::Call;

#[derive(Deserialize)]
struct File {
    file: String,
    area: String,
    tests: Vec<Test>,
    runs: Vec<(Option<usize>, Vec<String>)>,
}

#[derive(Deserialize)]
struct Test {
    name: String,
    result: ResultKind,
    calls: usize,
}

#[derive(Deserialize)]
#[serde(rename_all = "kebab-case")]
enum ResultKind {
    Replayed,
    Failed,
    StrictOnly,
    Skipped,
    NoCall,
    Uncaptured,
}

// Keep the dictionary compact. Expanding every media reference up front
// would retain hundreds of megabytes for files we are no longer running.
struct Calls {
    by_id: HashMap<String, Call>,
    media: media::Media,
}

fn lines(path: &Path, mut visit: impl FnMut(&str) -> Result<(), String>) -> Result<(), String> {
    let source = fs::File::open(path).map_err(|e| format!("{}: {e}", path.display()))?;
    for (number, line) in BufReader::new(GzDecoder::new(source)).lines().enumerate() {
        line.map_err(|e| e.to_string())
            .and_then(|line| visit(&line))
            .map_err(|e| format!("{}:{}: {e}", path.display(), number + 1))?;
    }
    Ok(())
}

fn dictionary(root: &Path, dir: &Path) -> Result<Calls, String> {
    let media = media::Media::load(dir, &recordings::repo_of(root))?;
    let mut calls = HashMap::new();
    for entry in fs::read_dir(dir).map_err(|e| e.to_string())? {
        let path = entry.map_err(|e| e.to_string())?.path();
        let name = path.file_name().unwrap().to_string_lossy();
        if !name.ends_with(".jsonl.gz")
            || matches!(name.as_ref(), "index.jsonl.gz" | "media.jsonl.gz")
        {
            continue;
        }
        lines(&path, |line| {
            let call: Call = serde_json::from_str(line).map_err(|e| e.to_string())?;
            if calls.insert(call.id.clone(), call).is_some() {
                return Err("duplicate call".into());
            }
            Ok(())
        })?;
    }
    Ok(Calls {
        by_id: calls,
        media,
    })
}

impl File {
    // Match actual calls, including setup in files named for another area.
    // Always replay a matching file from the beginning to preserve handles.
    fn uses(&self, calls: &Calls, modules: &[String]) -> bool {
        modules.is_empty()
            || self.runs.iter().any(|(_, ids)| {
                ids.iter().any(|id| {
                    // Replay missing ids so a corrupt capture still fails.
                    calls
                        .by_id
                        .get(id)
                        .is_none_or(|call| modules.contains(&call.module))
                })
            })
    }

    fn replay(&self, calls: &Calls) -> Tally {
        let mut tally = Tally::default();
        let mut counts = vec![0; self.tests.len()];
        let mut failures = HashMap::new();
        for (index, ids) in &self.runs {
            let name = match *index {
                Some(i) => match self.tests.get(i) {
                    Some(test) if matches!(test.result, ResultKind::Replayed) => {
                        counts[i] += ids.len();
                        &test.name
                    }
                    _ => {
                        tally.fail(format!("{}: invalid replay for test {i}", self.file));
                        continue;
                    }
                },
                None => "(file setup)",
            };
            for id in ids {
                let result = match calls.by_id.get(id) {
                    Some(call) => call
                        .replay(&calls.media)
                        .map_err(|e| format!("{}.{}: {e}", call.module, call.name)),
                    None => Err(format!("missing call {id}")),
                };
                if let Err(message) = result {
                    failures
                        .entry(*index)
                        .or_insert_with(|| format!("{} > {name}: {message}", self.file));
                }
            }
        }
        if let Some(message) = failures.remove(&None) {
            tally.fail(message);
        }
        for (i, test) in self.tests.iter().enumerate() {
            match test.result {
                ResultKind::Replayed => {
                    if let Some(message) = failures.remove(&Some(i)) {
                        tally.fail(message);
                    } else if counts[i] == 0 || counts[i] != test.calls {
                        tally.fail(format!(
                            "{} > {}: expected {} calls, got {}",
                            self.file, test.name, test.calls, counts[i]
                        ));
                    } else {
                        tally.pass();
                    }
                }
                ResultKind::Failed => tally.skip("failed on the bindings"),
                ResultKind::StrictOnly => tally.skip("needs a TypeScript export"),
                ResultKind::Skipped => tally.skip("skipped by Vitest"),
                ResultKind::NoCall => tally.skip("no module call"),
                ResultKind::Uncaptured => tally.skip("command line"),
            }
        }
        tally
    }
}

pub fn run(
    root: &Path,
    providers: &[String],
    modules: &[String],
) -> Result<(Tally, usize), String> {
    let dir = root.join("spec/suite");
    let calls = dictionary(root, &dir)?;
    let mut files = Vec::new();
    lines(&dir.join("index.jsonl.gz"), |line| {
        let file: File = serde_json::from_str(line).map_err(|e| e.to_string())?;
        if (providers.is_empty() || providers.contains(&file.area)) && file.uses(&calls, modules) {
            files.push(file);
        }
        Ok(())
    })?;
    let tally = replay(&mut files, &calls)?;
    if files.is_empty() || (providers.is_empty() && tally.passed + tally.failed == 0) {
        return Err("empty capture".into());
    }
    Ok((tally, files.len()))
}

fn replay(files: &mut [File], calls: &Calls) -> Result<Tally, String> {
    // Start the large files together. Each thread handles exactly one file
    // and exits with its handles. Merge in a deterministic order.
    files.sort_by_cached_key(|f| {
        std::cmp::Reverse(f.runs.iter().map(|(_, ids)| ids.len()).sum::<usize>())
    });
    let mut tally = Tally::default();
    let width = thread::available_parallelism().map_or(1, |n| n.get().min(3));
    for batch in files.chunks(width) {
        thread::scope(|scope| {
            let jobs: Vec<_> = batch
                .iter()
                .map(|file| scope.spawn(|| file.replay(calls)))
                .collect();
            for (file, job) in batch.iter().zip(jobs) {
                tally.merge(
                    job.join()
                        .map_err(|_| format!("{}: replay panicked", file.file))?,
                );
            }
            Ok::<_, String>(())
        })?;
    }
    Ok(tally)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn case() -> File {
        serde_json::from_value(json!({
            "file":"tests/unit/example.test.ts", "area":"cost",
            "tests":[
                {"name":"same title","result":"replayed","calls":2},
                {"name":"same title","result":"failed","calls":1}
            ],
            "runs":[[0,["a","a"]]]
        }))
        .unwrap()
    }

    fn calls(answer: &str) -> Calls {
        let call = serde_json::from_value(json!({
            "id":"a", "module":"cost","name":"call","lead":[],
            "blocks":["parseTtl",r#"{"ttl":"30s"}"#],"answer":answer
        }))
        .unwrap();
        Calls {
            by_id: HashMap::from([("a".to_string(), call)]),
            media: media::Media::default(),
        }
    }

    #[test]
    fn compares_answer_bytes_and_counts_even_repeated_calls() {
        let mut file = case();
        let correct = calls(r#"{"value":30}"#);
        let tally = file.replay(&correct);
        assert_eq!((tally.passed, tally.failed, tally.skipped), (1, 0, 1));
        let changed = file.replay(&calls(r#"{"value": 30}"#));
        assert_eq!(changed.failed, 1);
        assert!(
            changed.failures[0].contains("example.test.ts > same title: cost.call: answer differs")
        );
        let mut missing = calls("");
        missing.by_id.clear();
        assert_eq!(file.replay(&missing).failed, 1);
        file.runs[0].1.pop();
        assert_eq!(file.replay(&correct).failed, 1);
    }

    #[test]
    fn selects_whole_files_by_module_including_setup_calls() {
        let mut file = case();
        file.area = "shared".into();
        let calls = calls("");
        assert!(file.uses(&calls, &[]));
        assert!(file.uses(&calls, &["cost".into()]));
        assert!(!file.uses(&calls, &["har".into()]));
        file.runs[0].0 = None;
        assert!(file.uses(&calls, &["har".into(), "cost".into()]));
        file.runs[0].1.push("missing".into());
        assert!(file.uses(&calls, &["har".into()]));
    }

    #[test]
    fn never_replays_a_failed_test_with_the_same_title() {
        let mut file = case();
        file.runs.push((Some(1), vec!["a".into()]));
        let result = file.replay(&calls(r#"{"value":30}"#));
        assert_eq!((result.passed, result.failed, result.skipped), (1, 1, 1));
        assert!(result.failures[0].contains("invalid replay for test 1"));
    }

    #[test]
    fn handles_advance_within_a_file_and_start_again_in_the_next() {
        let mut calls = calls("");
        for (id, handle) in [("a", 1), ("b", 2)] {
            let open = serde_json::from_value(json!({
                "id":id, "module":"har", "name":"call", "lead":[],
                "blocks":["openBody",{"base64":"e30="}],
                "answer":json!({"value":handle}).to_string()
            }))
            .unwrap();
            calls.by_id.insert(id.into(), open);
        }
        let mut files = [case(), case(), case(), case()];
        for file in &mut files {
            file.runs[0].1[1] = "b".into();
        }
        let result = replay(&mut files, &calls).unwrap();
        assert_eq!((result.passed, result.failed), (4, 0));
    }
}
