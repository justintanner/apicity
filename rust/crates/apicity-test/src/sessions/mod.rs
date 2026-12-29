//! Replay the scenarios of the WebSocket sessions: what the TypeScript
//! packages did with a scripted server, over real sockets once more.

mod caller;
mod server;

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Mutex;
use std::thread;

use apicity_core::Error;
use serde_json::{json, Value};

use crate::load::read_lines;
use crate::outcome::{clip, diff_error, first_difference};
use crate::Tally;
use caller::{Heard, Line, Open};
use server::{ScriptedServer, Seen};

/// Stands for the server's address in the options of a scenario.
const PLACE: &str = "$PLACE";

/// How many scenarios run at a time. Most of them wait most of the time.
const AT_ONCE: usize = 32;

/// TypeScript's sockets can also be a Unix socket, which it then offers.
const SCHEMES: [&str; 2] = [
    r#""ws:", "wss:", "http:", "https:", or "ws+unix:""#,
    r#""ws:", "wss:", "http:" or "https:""#,
];

/// The error as Rust words it.
fn in_our_words(wanted: &Value) -> Value {
    let mut wanted = wanted.clone();
    if let Some(Value::String(message)) = wanted.get_mut("message") {
        *message = message.replace(SCHEMES[0], SCHEMES[1]);
    }
    wanted
}

fn placed(options: &Value, port: u16) -> Value {
    let text = options
        .to_string()
        .replace(PLACE, &format!("127.0.0.1:{port}"));
    serde_json::from_str(&text).unwrap_or_default()
}

fn count(step: &Value, name: &str) -> usize {
    step[name].as_u64().unwrap_or_default() as usize
}

/// Why the error, or that there is none, is not what TypeScript raised. It
/// may fail without a word, `null`, where Rust has to give one.
fn diff_raised(wanted: Option<&Value>, raised: Option<&Error>) -> Option<String> {
    match (wanted, raised) {
        (None, None) | (Some(Value::Null), Some(_)) => None,
        (Some(wanted), Some(raised)) => diff_error(&in_our_words(wanted), raised),
        (None, Some(raised)) => Some(format!("raised {}", clip(&raised.message))),
        (Some(wanted), None) => Some(format!("did not raise {}", clip(&wanted.to_string()))),
    }
}

fn diff_heard(wanted: &Value, heard: &[Heard]) -> Option<String> {
    let wanted = wanted.as_array().map(Vec::as_slice).unwrap_or_default();
    if wanted.len() != heard.len() {
        return Some(format!(
            "heard {heard:?} and not {}",
            clip(&json!(wanted).to_string())
        ));
    }
    wanted
        .iter()
        .zip(heard)
        .find_map(|(wanted, heard)| match heard {
            Heard::Event(event) => match wanted.get("event") {
                Some(wanted) => first_difference(wanted, event, "event"),
                None => Some(format!("heard {event} and not {wanted}")),
            },
            Heard::Error(error) => diff_raised(wanted.get("error"), Some(error)),
        })
}

/// What Node's own `WebSocket`, which the feeds use, does otherwise: it
/// repeats the code of a goodbye without its reason, and does not look at the
/// headers xAI's function hands it, so that nobody learns whose key it is.
fn as_node_does(mut known: Value) -> Value {
    if let Some(reason) = known.pointer_mut("/left/reason") {
        *reason = "".into();
    }
    if let Some(headers) = known["headers"].as_object_mut() {
        headers.shift_remove("authorization");
    }
    known
}

fn diff_seen(line: Line, wanted: &Value, seen: &Seen) -> Option<String> {
    let known = json!({
        "path": seen.path,
        "headers": seen.path.as_ref().map(|_| &seen.headers),
        "frames": seen.frames,
        "left": seen.left,
    });
    let known = match line {
        Line::Session(_) => known,
        Line::Feed(_) => as_node_does(known),
    };
    let names = ["path", "headers", "frames", "left"];
    names
        .iter()
        .find_map(|name| first_difference(&wanted[*name], &known[*name], &format!("saw {name}")))
}

/// Take the steps of a scenario and see that each leads to the same.
fn take_steps(
    scenario: &Value,
    open: &Open,
    server: &ScriptedServer,
) -> Result<Vec<Heard>, String> {
    let mut heard = Vec::new();
    for (index, step) in scenario["steps"]
        .as_array()
        .into_iter()
        .flatten()
        .enumerate()
    {
        let raised = match step.get("server") {
            Some(_) => {
                server.act(step);
                None
            }
            None => open.act(step).err(),
        };
        if let Some(difference) = diff_raised(step.get("fails"), raised.as_ref()) {
            return Err(format!("step {index}: {difference}"));
        }
        let is_over = step["over"] == true;
        open.hear(
            &mut heard,
            if is_over {
                usize::MAX
            } else {
                count(step, "heard")
            },
        );
        let has_left = step["left"] == true;
        server.wait(|seen| {
            seen.frames.len() >= count(step, "seen") && (seen.left.is_some() || !has_left)
        });
    }
    Ok(heard)
}

/// How the socket was closed, for a session whose package tells.
fn diff_closed(line: Line, wanted: &Value, open: &Open) -> Option<String> {
    let closed = open.closed();
    let told = closed
        .as_ref()
        .map(|closed| json!([closed.code, closed.reason]));
    match line.tells_close() {
        true => first_difference(wanted, &told.unwrap_or_default(), "closed"),
        false => closed.is_none().then(|| "is not closed".to_string()),
    }
}

/// Refuse a scenario whose socket is not on this machine.
fn stay_here(url: &str) -> Result<(), String> {
    match url
        .split("//")
        .nth(1)
        .is_some_and(|rest| rest.starts_with("127.0.0.1:"))
    {
        true => Ok(()),
        false => Err(format!("would open {url}, which is not on this machine")),
    }
}

fn line_of(scenario: &Value) -> Option<Line> {
    scenario["session"].as_str().and_then(Line::of)
}

/// Play one scenario; the error says what differs.
fn play(scenario: &Value) -> Result<(), String> {
    let line = line_of(scenario).ok_or("no such session")?;
    let server =
        ScriptedServer::start(scenario.get("answer")).map_err(|error| error.to_string())?;
    let options = placed(&scenario["options"], server.port);
    line.target(&options)
        .map_or(Ok(()), |url| stay_here(&url))?;
    let differs = |difference: Option<String>| difference.map_or(Ok(()), Err);
    let open = match line.open(&options) {
        Ok(open) => open,
        Err(error) => {
            differs(diff_raised(scenario.get("fails"), Some(&error)))?;
            let was_open = scenario["saw"].get("left").is_some();
            server.wait(|seen| seen.left.is_some() || !was_open);
            return differs(diff_seen(line, &scenario["saw"], &server.seen()));
        }
    };
    if let Some(wanted) = scenario.get("fails") {
        return Err(format!(
            "opened, and did not raise {}",
            clip(&wanted.to_string())
        ));
    }
    let mut heard = take_steps(scenario, &open, &server)?;
    open.close();
    open.hear(&mut heard, usize::MAX);
    server.wait(|seen| seen.left.is_some());
    differs(diff_heard(&scenario["heard"], &heard))?;
    differs(diff_closed(line, &scenario["closed"], &open))?;
    differs(diff_seen(line, &scenario["saw"], &server.seen()))
}

fn scenarios(dir: &Path, providers: &[String]) -> Result<Vec<Value>, String> {
    let files = std::fs::read_dir(dir).map_err(|error| format!("{}: {error}", dir.display()))?;
    let mut paths: Vec<PathBuf> = files.flatten().map(|file| file.path()).collect();
    paths.sort();
    let is_wanted = |scenario: &Value| {
        let provider = line_of(scenario).map(Line::provider).unwrap_or_default();
        providers.is_empty() || providers.iter().any(|name| name == provider)
    };
    let all = paths.iter().map(|path| read_lines(path));
    let all = all.collect::<Result<Vec<Vec<Value>>, String>>()?;
    Ok(all.into_iter().flatten().filter(is_wanted).collect())
}

/// Play every scenario in `dir`.
pub fn run(dir: &Path, providers: &[String]) -> Tally {
    let scenarios = match scenarios(dir, providers) {
        Ok(scenarios) => scenarios,
        Err(unreadable) => {
            let mut tally = Tally::default();
            tally.fail(unreadable);
            return tally;
        }
    };
    let next = AtomicUsize::new(0);
    let tally = Mutex::new(Tally::default());
    let work = || {
        while let Some(scenario) = scenarios.get(next.fetch_add(1, Ordering::Relaxed)) {
            let played = play(scenario);
            let mut tally = tally.lock().expect("no player panics");
            match played {
                Ok(()) => tally.pass(),
                Err(difference) => {
                    let id = scenario["id"].as_str().unwrap_or_default();
                    tally.fail(format!("{id}: {difference}"));
                }
            }
        }
    };
    thread::scope(|scope| {
        for _ in 0..AT_ONCE {
            scope.spawn(work);
        }
    });
    let mut tally = tally.into_inner().expect("no player panics");
    tally.failures.sort();
    tally
}
