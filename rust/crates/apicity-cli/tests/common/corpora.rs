//! Folders of recordings for the commands that report over them, made by
//! hand to reach every rule of the loader: captures and recordings, files
//! that are no recording, exchanges no endpoint claims.

use std::fs;
use std::os::unix::fs::{symlink, PermissionsExt};
use std::path::Path;

use serde_json::{json, Value};

use super::{line, repo_root, Case};

/// One exchange: `METHOD url`, what was sent, and the answer.
pub fn exchange(target: &str, sent: Option<Value>, status: u16, answer: Value) -> Value {
    let (method, url) = target.split_once(' ').expect("a method and a URL");
    let mut entry = json!({
        "startedDateTime": "2026-12-20T10:00:00.000Z",
        "time": 12.5,
        "request": {"method": method, "url": url, "headers": [], "queryString": []},
        "response": {
            "status": status,
            "statusText": "Said So",
            "headers": [{"name": "Content-Type", "value": "application/json"}],
            "content": {"mimeType": "application/json", "text": answer.to_string()},
        },
    });
    if let Some(sent) = sent {
        entry["request"]["postData"] =
            json!({"mimeType": "application/json", "text": sent.to_string()});
    }
    entry
}

/// An exchange with members replaced or added, by JSON pointer.
pub fn changed(mut entry: Value, changes: &[(&str, Value)]) -> Value {
    for (pointer, value) in changes {
        let (parent, name) = pointer.rsplit_once('/').expect("a pointer");
        let parent = entry.pointer_mut(parent).expect("the parent is there");
        parent[name] = value.clone();
    }
    entry
}

/// An exchange without one of its members.
pub fn without(mut entry: Value, pointer: &str) -> Value {
    let (parent, name) = pointer.rsplit_once('/').expect("a pointer");
    let parent = entry.pointer_mut(parent).and_then(Value::as_object_mut);
    parent.expect("the parent is there").shift_remove(name);
    entry
}

pub fn at_time(entry: Value, time: &str) -> Value {
    changed(entry, &[("/startedDateTime", json!(time))])
}

/// A recording as the test suite writes them.
pub fn recording(name: &str, entries: Vec<Value>) -> String {
    json!({"log": {"_recordingName": name, "version": "1.2", "entries": entries}}).to_string()
}

/// A file as `--capture-har` writes them: `meta` is what it noted.
pub fn capture(meta: Value, entries: Vec<Value>) -> String {
    json!({"log": {"version": "1.2", "_apicity": meta, "entries": entries}}).to_string()
}

const CHAT_URL: &str = "POST https://api.openai.com/v1/chat/completions";

pub fn chat(content: &str) -> Value {
    let sent = json!({"model": "gpt-5.5", "messages": [{"role": "user", "content": content}]});
    let usage = json!({"prompt_tokens": 100, "completion_tokens": 20, "total_tokens": 120});
    exchange(
        CHAT_URL,
        Some(sent),
        200,
        json!({"model": "gpt-5.5-2026-04", "usage": usage}),
    )
}

fn refused(status: u16, message: &str) -> Value {
    let error = json!({"error": {"message": message, "code": "bad", "type": "invalid"}});
    let sent = json!({"model": "gpt-5.5", "temperature": 9, "messages": []});
    exchange(CHAT_URL, Some(sent), status, error)
}

fn chat_meta(outcome: &str) -> Value {
    json!({
        "provider": "openai",
        "endpoint": "v1.chat.completions",
        "method": "POST",
        "callId": "c1",
        "outcome": outcome,
        "input": {"model": "gpt-5.5", "messages": []},
        "startedAt": "2026-12-21T10:00:00.000Z",
    })
}

fn local_entry() -> Value {
    changed(
        without(chat("x"), "/response/content"),
        &[
            (
                "/_apicity",
                json!({"kind": "local", "error": {"message": "refused"}}),
            ),
            ("/response/status", json!(0)),
        ],
    )
}

fn kie_submit(task: &str) -> Value {
    let sent = json!({
        "model": "nano-banana-2",
        "input": {"prompt": "a cat", "resolution": "1K", "aspect_ratio": "1:1"},
    });
    let answer = json!({"code": 200, "msg": "ok", "data": {"taskId": task}});
    exchange(
        "POST https://api.kie.ai/api/v1/jobs/createTask",
        Some(sent),
        200,
        answer,
    )
}

fn kie_poll(task: &str, credits: f64) -> Value {
    let url = format!("GET https://api.kie.ai/api/v1/jobs/recordInfo?taskId={task}");
    let data = json!({"taskId": task, "state": "success", "creditsConsumed": credits});
    exchange(&url, None, 200, json!({"code": 200, "data": data}))
}

fn files(named: &[(&str, String)]) -> Vec<(String, String)> {
    named
        .iter()
        .map(|(path, text)| (format!("work/c/{path}"), text.clone()))
        .collect()
}

fn captures() -> Vec<(String, String)> {
    let with = |changes: &[(&str, Value)]| changed(chat_meta("ok"), changes);
    let mut unknown_outcome = chat_meta("sideways");
    unknown_outcome["startedAt"] = Value::Null;
    let other_host = changed(
        chat("elsewhere"),
        &[("/request/url", json!("http://127.0.0.1:9/chat"))],
    );
    let upload = exchange(
        "PUT https://bucket.example/upload/1?sig=1",
        None,
        200,
        json!({}),
    );
    files(&[
        ("ok.har", capture(chat_meta("ok"), vec![upload, chat("b")])),
        (
            "failed.har",
            capture(
                chat_meta("provider_error"),
                vec![refused(400, "temperature 9")],
            ),
        ),
        (
            "retry.har",
            capture(unknown_outcome, vec![refused(500, "later"), chat("then")]),
        ),
        ("sole.har", capture(chat_meta("ok"), vec![other_host])),
        (
            "local.har",
            capture(chat_meta("local_error"), vec![local_entry()]),
        ),
        ("nothing.har", capture(chat_meta("provider_error"), vec![])),
        (
            "files.har",
            capture(
                changed(
                    chat_meta("local_error"),
                    &[("/endpoint", json!("v1.files"))],
                ),
                vec![local_entry()],
            ),
        ),
        (
            "ambiguous.har",
            capture(
                without(with(&[("/endpoint", json!("v1.files"))]), "/method"),
                vec![chat("not a file")],
            ),
        ),
        (
            "gone.har",
            capture(with(&[("/endpoint", json!("v9.gone"))]), vec![chat("gone")]),
        ),
        (
            "alien.har",
            capture(with(&[("/provider", json!("alien"))]), vec![chat("alien")]),
        ),
        (
            "half.har",
            capture(json!({"provider": "openai"}), vec![chat("half")]),
        ),
        (
            "quoted.har",
            capture(
                with(&[
                    (
                        "/estimate",
                        json!({"usd": 0.001, "source": "tokens", "warnings": []}),
                    ),
                    ("/context", json!({"model": "from-context", "argv": []})),
                ]),
                vec![chat("quoted")],
            ),
        ),
        (
            "closed.har",
            capture(
                with(&[(
                    "/estimate",
                    json!({"usd": 0, "source": "none", "warnings": ["no rate"]}),
                )]),
                vec![chat("closed")],
            ),
        ),
        (
            "worded.har",
            capture(
                with(&[("/estimate", json!({"usd": "free"}))]),
                vec![chat("worded")],
            ),
        ),
        (
            "context.har",
            capture(
                with(&[("/context", json!({"model": "from-context"}))]),
                vec![without(chat("x"), "/request/postData")],
            ),
        ),
    ])
}

fn recordings() -> Vec<(String, String)> {
    let answered =
        |entry: Value, text: &str| changed(entry, &[("/response/content/text", json!(text))]);
    let elsewhere = exchange(
        "GET https://example.com/v1/things/12345?a=1",
        None,
        200,
        json!({}),
    );
    files(&[
        (
            "a.har",
            recording("openai/chat", vec![chat("a"), refused(429, "slow down")]),
        ),
        ("b.har", recording("google-flow/x", vec![elsewhere.clone()])),
        (
            "kie_123/c.har",
            recording("x", vec![kie_submit("task-1234567"), elsewhere.clone()]),
        ),
        ("kie_x/d.har", recording("x", vec![elsewhere])),
        (
            "entries.har",
            recording(
                "openai",
                vec![
                    json!(null),
                    json!({}),
                    json!({"request": {"method": "GET", "url": "x"}, "response": {}}),
                    without(chat("no method"), "/request/method"),
                    chat("whole"),
                    local_entry(),
                ],
            ),
        ),
        (
            "times.har",
            recording(
                "openai",
                vec![
                    without(chat("no time"), "/startedDateTime"),
                    at_time(chat("old"), "2020-01-01"),
                    at_time(chat("offset"), "2026-12-22T01:00:00+07:00"),
                    at_time(chat("nonsense"), "yesterday"),
                ],
            ),
        ),
        (
            "failures.har",
            recording(
                "kie",
                vec![
                    exchange(
                        "POST https://api.kie.ai/api/v1/jobs/createTask",
                        Some(json!({"model": "x", "input": {}})),
                        200,
                        json!({"code": 422, "msg": "model x is not supported"}),
                    ),
                    exchange(
                        "GET https://api.x.ai/v1/models",
                        None,
                        200,
                        json!({"error": "no"}),
                    ),
                    changed(chat("no answer"), &[("/response/status", json!(0))]),
                    answered(chat("cut"), "{\"cut"),
                ],
            ),
        ),
        (
            "fal.har",
            recording(
                "fal",
                vec![
                    exchange(
                        "POST https://queue.fal.run/fal-ai/flux/dev",
                        Some(json!({"prompt": "x"})),
                        200,
                        json!({"request_id": "r"}),
                    ),
                    exchange("GET https://fal.run/fal-ai/flux/dev", None, 200, json!({})),
                ],
            ),
        ),
    ])
}

/// Tasks whose polls come later, interleaved or alone.
fn polls() -> Vec<(String, String)> {
    let nameless = exchange(
        "GET https://api.kie.ai/api/v1/jobs/recordInfo",
        None,
        200,
        json!({}),
    );
    let (one, two) = ("task-one-12345", "task-two-12345");
    files(&[
        (
            "interleaved.har",
            recording(
                "kie",
                vec![
                    kie_submit(one),
                    kie_submit(two),
                    kie_poll(one, 8.0),
                    kie_poll(two, 9.0),
                ],
            ),
        ),
        (
            "alone.har",
            recording("kie", vec![kie_poll("task-none-99999", 8.0)]),
        ),
        (
            "nameless.har",
            recording("kie", vec![kie_submit(one), nameless.clone(), nameless]),
        ),
        (
            "untimed.har",
            capture(
                json!({"provider": "kie", "endpoint": "api.v1.jobs.createTask", "outcome": "ok"}),
                vec![
                    at_time(kie_submit(one), "2026-12-20T12:00:00.000Z"),
                    without(kie_poll(one, 8.0), "/startedDateTime"),
                    at_time(kie_poll(one, 1.0), "2026-12-20T11:00:00.000Z"),
                ],
            ),
        ),
    ])
}

fn not_recordings() -> Vec<(String, String)> {
    files(&[
        ("broken.har", "{\"log\"".to_string()),
        ("empty.har", String::new()),
        (
            "marked.har",
            "\u{FEFF}{\"log\":{\"entries\":[]}}".to_string(),
        ),
        ("null.har", "null".to_string()),
        ("list.har", "[]".to_string()),
        ("log.har", "{\"log\":[]}".to_string()),
        ("object.har", "{\"log\":{\"entries\":{}}}".to_string()),
        ("notes.txt", recording("openai", vec![chat("not a .har")])),
        (".hidden.har", recording("openai", vec![chat("hidden")])),
        (
            "node_modules/x.har",
            recording("openai", vec![chat("a module")]),
        ),
        ("bare.har", "{\"log\":{\"entries\":[]}}".to_string()),
    ])
}

/// Links, a file nobody may read, a directory nobody may enter, a name with
/// a backslash.
fn arrange_awkward(root: &Path) {
    let folder = root.join("work/c");
    let link = |target: &str, name: &str| symlink(target, folder.join(name)).expect("a link");
    fs::create_dir_all(folder.join("inner")).expect("can be made");
    fs::write(
        folder.join("inner/deep.har"),
        recording("openai", vec![chat("deep")]),
    )
    .expect("can be written");
    link("plain.har", "linked.har");
    link("inner", "linked-folder");
    link("nowhere.har", "dangling.har");
    fs::write(folder.join("back\\slash.har"), "{}").expect("can be written");
    let lock = |name: &str, mode: u32| {
        fs::set_permissions(folder.join(name), fs::Permissions::from_mode(mode)).expect("a mode");
    };
    fs::write(folder.join("locked.har"), "{}").expect("can be written");
    fs::create_dir(folder.join("locked")).expect("can be made");
    lock("locked.har", 0o000);
    lock("locked", 0o000);
}

/// The corpora by name, each a folder `c` in the working directory.
pub fn corpora() -> Vec<(&'static str, Vec<(String, String)>)> {
    vec![
        ("captures", captures()),
        ("recordings", recordings()),
        ("polls", polls()),
        ("not recordings", not_recordings()),
    ]
}

pub fn with_files(case: Case, files: &[(String, String)]) -> Case {
    files
        .iter()
        .fold(case, |case, (path, text)| case.file(path, text))
}

/// `command` over every corpus, with each set of flags.
pub fn over_corpora(command: &str, flags: &[&str]) -> Vec<Case> {
    corpora()
        .iter()
        .flat_map(|(_, files)| {
            flags
                .iter()
                .map(move |flags| with_files(line(&format!("{command} c {flags}")), files))
        })
        .collect()
}

/// `command` over one folder with awkward files in it, named in many ways.
pub fn over_awkward_files(command: &str) -> Vec<Case> {
    let plain = [(
        "work/c/plain.har".to_string(),
        recording("openai", vec![chat("plain")]),
    )];
    [
        "c",
        "c/",
        "c c",
        "c/plain.har c/linked.har",
        "c/linked.har",
        "c/linked-folder",
        "c/linked-folder/deep.har",
        "c/dangling.har",
        "c/locked.har",
        "c/locked",
        "c/plain.har/x",
        "c/nowhere",
        "nowhere c",
        "c/inner c/plain.har ./c/inner/deep.har",
    ]
    .iter()
    .map(|paths| with_files(line(&format!("{command} {paths}")), &plain).arrange(arrange_awkward))
    .collect()
}

/// The folders of recordings the TypeScript package tests itself with.
pub fn fixture_folders() -> Vec<String> {
    [
        "fixtures/har-cost/corpus",
        "fixtures/har-report/corpus",
        "fixtures/har-report/fal-queue",
        "failures",
    ]
    .iter()
    .map(|folder| {
        repo_root()
            .join("tests")
            .join(folder)
            .to_string_lossy()
            .into_owned()
    })
    .collect()
}
