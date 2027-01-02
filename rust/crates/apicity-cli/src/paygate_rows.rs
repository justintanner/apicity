//! The pay gate asked about every row of the catalog, as the vitest files
//! `cli-paygate-coverage` and `cli-paygate-grant` ask it: with a sample id for
//! each path parameter, an empty body, and one folder of grants for them all.
//!
//! The differential sweeps in `tests/cli/vitest_har.rs` run the program. They
//! cannot reach two facts shown here. A WebSocket row is refused before the
//! gate is asked. And some calls end in an argument error after they were
//! approved, so that no request says the gate let them through once.

#[path = "../tests/common/tokens.rs"]
#[allow(dead_code)]
mod tokens;

use std::collections::BTreeSet;
use std::fs;
use std::path::PathBuf;

use apicity_core::paygate::{canonical_hash, GateKey, PayGateError, ReplayStore};
use apicity_core::EndpointSpec;
use apicity_paygate::ledger_directory;
use indexmap::IndexMap;
use serde_json::{json, Value};
use tokens::SECRET;

use crate::catalog::all_endpoints;
use crate::clock::now_ms;
use crate::invoke::runtime_input;
use crate::paygate::{gate_request, pass_gate, GatedCall, GRANT_USES_FILE};
use crate::paygate_ledger::{PaygateLedgerOptions, PaygateLedgerStore};
use crate::session::Env;

/// A folder of this test's own. It is gone afterwards.
struct Folder(PathBuf);

impl Folder {
    fn new(name: &str) -> Self {
        let own = format!("apicity-gate-rows-{}-{name}", std::process::id());
        let path = std::env::temp_dir().join(own);
        fs::create_dir(&path).expect("a folder nobody has");
        Self(path)
    }

    fn at(&self, name: &str) -> String {
        self.0.join(name).to_string_lossy().into_owned()
    }

    fn write(&self, name: &str, text: &str) {
        let path = self.0.join(name);
        fs::create_dir_all(path.parent().expect("it is in the folder")).expect("its folder");
        fs::write(path, text).expect("the file");
    }

    fn holds(&self, name: &str) -> bool {
        self.0.join(name).exists()
    }
}

impl Drop for Folder {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

fn rows(gate: &str) -> Vec<&'static EndpointSpec> {
    let mut rows = all_endpoints();
    rows.retain(|row| row.gate == gate);
    assert!(!rows.is_empty(), "no row has the gate {gate}");
    rows
}

/// The providers of some rows, each once.
fn providers(rows: &[&'static EndpointSpec]) -> BTreeSet<&'static str> {
    rows.iter().map(|row| row.provider.as_str()).collect()
}

fn name(row: &EndpointSpec) -> String {
    format!("{} {} {}", row.provider, row.method, row.dot_path)
}

/// What a password for the row is bound to.
fn request(row: &EndpointSpec) -> Value {
    let sample = |param: &String| (param.clone(), format!("sample-{param}"));
    let positional: IndexMap<String, String> = row.path_params.iter().map(sample).collect();
    gate_request(row, &positional, Some(&json!({})))
}

/// What a host knows and what the caller brings.
#[derive(Default)]
struct Ask<'a> {
    otp: Option<&'a str>,
    secret: Option<&'a str>,
    grants: Option<&'a str>,
    ledger: Option<&'a str>,
}

/// Ask the gate about one row and, where it says yes, send the call: count
/// it. `endpoint.rs` does the same, from one place, which
/// `the_program_makes_no_approval_and_sends_from_one_place` checks.
fn ask(row: &EndpointSpec, ask: &Ask, sent: &mut usize) -> Result<(), PayGateError> {
    let request = request(row);
    let mut ledger = ask.ledger.map(|folder| {
        PaygateLedgerStore::new(PaygateLedgerOptions {
            ledger_dir: folder.to_string(),
            provider: row.provider.clone(),
            method: row.method.clone(),
            dot_path: row.dot_path.clone(),
            token_exp_seconds: None,
            now_ms: now_ms(),
        })
    });
    pass_gate(GatedCall {
        endpoint: row,
        request: &request,
        otp: ask.otp,
        secret: ask.secret,
        grant_dir: ask.grants,
        request_hash: None,
        cwd: "/tmp/lane-a",
        replay_store: ledger.as_mut().map(|store| store as &mut dyn ReplayStore),
        now_ms: now_ms(),
    })?;
    *sent += 1;
    Ok(())
}

/// Every one of `rows` is refused with `code`, and nothing is sent.
fn all_refused(rows: &[&'static EndpointSpec], asked: &Ask, code: &str) {
    for row in rows {
        let mut sent = 0;
        let refused = ask(row, asked, &mut sent).expect_err(&name(row));
        assert_eq!((refused.code.as_str(), sent), (code, 0), "{}", name(row));
        assert_eq!(refused.provider, row.provider);
    }
}

/// Every one of `rows` is let through, and sent once.
fn all_sent_once(rows: &[&'static EndpointSpec], asked: &Ask) {
    for row in rows {
        let mut sent = 0;
        assert_eq!(ask(row, asked, &mut sent), Ok(()), "{}", name(row));
        assert_eq!(sent, 1, "{}", name(row));
    }
}

fn a_grant(provider: &str) -> String {
    tokens::grant(&tokens::grant_payload(provider, tokens::now_seconds()))
}

/// The kinds of gate against the two tables they come from, which the cost
/// library holds on its own; and the WebSocket rows are among those asked.
#[test]
fn every_row_has_the_gate_its_bill_asks_for() {
    let listed = apicity_cost::paid_endpoints();
    let of_registry: BTreeSet<&str> = listed.iter().map(|paid| &*paid.key.provider).collect();
    assert_eq!(of_registry, BTreeSet::from(["kie", "xai"]));
    assert_eq!(providers(&rows("sdk")), of_registry);
    assert_eq!(rows("sdk").len(), listed.len());
    for row in all_endpoints() {
        let of_row = (&*row.provider, &*row.method, &*row.dot_path);
        let in_registry = apicity_cost::lookup_paid_endpoint(of_row.0, of_row.1, of_row.2);
        let billing = apicity_cost::endpoint_billing(of_row.0, of_row.1, of_row.2);
        let billing = serde_json::to_value(billing.kind).expect("a kind is a word");
        let costs_nothing = ["free", "followup", "subscription"];
        let billed = !costs_nothing.iter().any(|kind| billing == *kind);
        let gate = match (in_registry.is_some(), billed) {
            (true, _) => "sdk",
            (false, true) => "cli",
            (false, false) => "none",
        };
        let paid = gate != "none";
        assert_eq!(json!(row.billing), billing, "{}", name(row));
        let is = (row.paid, row.gated, &*row.gate);
        assert_eq!(is, (paid, paid, gate), "{}", name(row));
    }
    let sessions = rows("cli").iter().filter(|row| row.method == "WS").count();
    assert!(sessions > 0, "a session costs money too");
}

#[test]
fn every_gated_row_is_refused_without_an_approval() {
    let gated = rows("cli");
    let folder = Folder::new("refused");
    let ledger = folder.at("ledger");
    let armed = Ask {
        secret: Some(SECRET),
        ledger: Some(&ledger),
        ..Ask::default()
    };
    all_refused(&gated, &armed, "otp-missing");
    let not_armed = Ask {
        otp: Some("not-a-token"),
        ledger: Some(&ledger),
        ..Ask::default()
    };
    all_refused(&gated, &not_armed, "paygate-not-configured");
    assert!(!folder.holds("ledger"), "a refusal spends nothing");
}

/// A password opens its row once; the second time nothing is sent. Each
/// provider has a ledger: a call reads through all of it.
#[test]
fn every_gated_row_opens_once_with_its_password() {
    let folder = Folder::new("passwords");
    for (number, row) in rows("cli").iter().enumerate() {
        let ledger = folder.at(&row.provider);
        let mut payload = tokens::otp_payload(&row.provider, &row.method, &row.dot_path, "");
        payload["requestHash"] = json!(canonical_hash(&request(row)));
        payload["jti"] = json!(format!("password {number}"));
        let password = tokens::otp(&payload);
        let asked = Ask {
            otp: Some(&password),
            secret: Some(SECRET),
            ledger: Some(&ledger),
            ..Ask::default()
        };
        let mut sent = 0;
        assert_eq!(ask(row, &asked, &mut sent), Ok(()), "{}", name(row));
        assert_eq!(sent, 1, "{}", name(row));
        let again = ask(row, &asked, &mut sent).expect_err(&name(row));
        assert_eq!((again.code.as_str(), sent), ("otp-replayed", 1));
        let spent = tokens::marker_name(&format!("password {number}"));
        let spent = format!("{}/{spent}", row.provider);
        assert!(folder.holds(&spent), "{}", name(row));
    }
}

/// A password may carry any id. Its marker is a file of the ledger all the
/// same, and the ledger is the folder that the host names.
#[test]
fn an_id_with_steps_in_it_stays_in_the_ledger_that_was_named() {
    let named = Env::from_pairs([("APICITY_PAYGATE_LEDGER_DIR", "/tmp/custom-ledger")]);
    assert_eq!(ledger_directory(&named, "/home/me"), "/tmp/custom-ledger");

    let (_, row) = apicity_spec::endpoint("openai", "POST", "v1.embeddings").expect("a row");
    let folder = Folder::new("odd-id");
    let odd = "../../../outside/escape\\win";
    let mut ledger = PaygateLedgerStore::new(PaygateLedgerOptions {
        ledger_dir: folder.at("ledger"),
        provider: row.provider.clone(),
        method: row.method.clone(),
        dot_path: row.dot_path.clone(),
        token_exp_seconds: Some((tokens::now_seconds() + 60).into()),
        now_ms: now_ms(),
    });
    assert_eq!(ledger.add(odd), Ok(()));
    let files = fs::read_dir(folder.at("ledger")).expect("the ledger");
    let files: Vec<_> = files
        .map(|file| file.expect("a file").file_name())
        .collect();
    assert_eq!(files, [tokens::marker_name(odd).as_str()]);
    let around = fs::read_dir(&folder.0).expect("the folder").count();
    assert_eq!(around, 1, "nothing is beside the ledger");

    let hash = canonical_hash(&json!({"ok": true}));
    assert_eq!(hash, tokens::request_hash(r#"{"ok":true}"#));
    assert!(hash.starts_with("sha256:"), "{hash}");
}

/// One folder holds a grant for each provider, and every row writes its use
/// to the one file there.
#[test]
fn every_gated_row_opens_with_its_providers_grant_and_is_put_on_record() {
    let folder = Folder::new("grants");
    let gated = rows("cli");
    let grants: Vec<String> = providers(&gated).into_iter().map(a_grant).collect();
    for (provider, grant) in providers(&gated).into_iter().zip(&grants) {
        folder.write(&format!("{provider}.grant"), &format!("{grant}\n"));
    }
    let asked = Ask {
        secret: Some(SECRET),
        grants: Some(&folder.at("")),
        ledger: Some(&folder.at("ledger")),
        ..Ask::default()
    };
    all_sent_once(&gated, &asked);
    let uses = fs::read_to_string(folder.at(GRANT_USES_FILE)).expect("the record");
    assert_eq!(uses.lines().count(), gated.len());
    for (line, row) in uses.lines().zip(&gated) {
        let used: IndexMap<String, String> = serde_json::from_str(line).expect("JSON");
        let mut keys: Vec<&str> = used.keys().map(String::as_str).collect();
        keys.sort_unstable();
        let every = "cwd dotPath expires grant method provider requestHash ts";
        assert_eq!(keys.join(" "), every);
        let of_row = [&row.provider, &row.method, &row.dot_path].map(String::as_str);
        let of_use = ["provider", "method", "dotPath"].map(|key| used[key].as_str());
        assert_eq!(of_use, of_row);
        assert_eq!(used["requestHash"], canonical_hash(&request(row)));
        assert_eq!(used["cwd"], "/tmp/lane-a");
        assert!(grants.iter().all(|grant| !line.contains(grant)), "{line}");
    }
    assert!(!folder.holds("ledger"), "a grant is not spent");
}

/// A grant for somebody else: under its own name it is no grant for the row,
/// and under the name of the row's provider it is refused for what it says.
#[test]
fn no_gated_row_opens_with_the_grant_of_another_provider() {
    let folder = Folder::new("strangers");
    let gated = rows("cli");
    let stranger = a_grant("other-provider");
    folder.write("own-name/other-provider.grant", &stranger);
    for provider in providers(&gated) {
        folder.write(&format!("borrowed-name/{provider}.grant"), &stranger);
    }
    for (grants, code) in [
        ("own-name", "otp-missing"),
        ("borrowed-name", "grant-mismatched-provider"),
    ] {
        let asked = Ask {
            secret: Some(SECRET),
            grants: Some(&folder.at(grants)),
            ledger: Some(&folder.at("ledger")),
            ..Ask::default()
        };
        all_refused(&gated, &asked, code);
        assert!(!folder.holds(&format!("{grants}/{GRANT_USES_FILE}")));
    }
    assert!(!folder.holds("ledger"), "a refusal spends nothing");
}

/// A row that does not bill is sent whatever the host knows, and where no
/// secret is known every row is. Neither reads a grant: a good one is not put
/// on record, and a spoilt one stops nothing.
#[test]
fn every_other_row_is_sent_and_uses_no_grant() {
    let folder = Folder::new("free");
    for provider in providers(&all_endpoints()) {
        folder.write(&format!("good/{provider}.grant"), &a_grant(provider));
        folder.write(&format!("spoilt/{provider}.grant"), "garbage");
    }
    let (good, spoilt, ledger) = (folder.at("good"), folder.at("spoilt"), folder.at("ledger"));
    let free = rows("none");
    for grants in [None, Some(good.as_str()), Some(spoilt.as_str())] {
        let armed = Ask {
            secret: Some(SECRET),
            grants,
            ledger: Some(&ledger),
            ..Ask::default()
        };
        all_sent_once(&free, &armed);
        let not_armed = Ask {
            secret: None,
            ..armed
        };
        all_sent_once(&all_endpoints(), &not_armed);
    }
    for folder_of_grants in ["good", "spoilt"] {
        let uses = format!("{folder_of_grants}/{GRANT_USES_FILE}");
        assert!(!folder.holds(&uses), "{uses}");
    }
    assert!(!folder.holds("ledger"), "nothing was spent");
}

/// The JavaScript functions take a request and a second argument, which is
/// the password in a provider package that has the gate and an abort signal
/// elsewhere. Here the gate is asked first: what the call gets is the ids of
/// its path and its body, and there is no place for anything else.
#[test]
fn a_call_gets_its_body_alone_and_the_gate_gets_the_password() {
    let task = json!({"model": "veo3_lite", "prompt": "a cat", "aspectRatio": "16:9"});
    let embeddings = json!({"model": "text-embedding-3-small", "input": "hello"});
    let image = json!({"model": "gemini-nano-banana-2.1", "input": "A red boat"});
    for (provider, dot_path, gate, body) in [
        ("kie", "api.v1.jobs.createTask", "sdk", task),
        ("openai", "v1.embeddings", "cli", embeddings),
        ("nunchux", "v1.google.v1beta.interactions", "cli", image),
    ] {
        let (_, row) = apicity_spec::endpoint(provider, "POST", dot_path).expect("a row");
        let kind = (row.paid, row.gated, &*row.gate, &*row.billing);
        assert_eq!(kind, (true, true, gate, "metered"), "{}", name(row));

        let apicity_core::Input {
            positional,
            body: given,
        } = runtime_input(row, &IndexMap::new(), Some(body.clone()));
        assert!(positional.is_empty());
        assert_eq!(given, Some(body));

        for (otp, code) in [(Some("otp-value"), "otp-malformed"), (None, "otp-missing")] {
            let asked = Ask {
                otp,
                secret: Some(SECRET),
                ..Ask::default()
            };
            all_refused(&[row], &asked, code);
        }
        let key = GateKey::of(row);
        assert_eq!((key.provider, key.dot_path), (provider, dot_path));
    }
}
