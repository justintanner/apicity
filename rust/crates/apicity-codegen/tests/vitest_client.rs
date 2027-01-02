//! Tests of the packages that take a whole client, over the generated ones:
//! `uploadToAnyHost` (`tests/unit/free-media-upload-helpers.test.ts`), the
//! streams without a body (`tests/functional/sse.test.ts` and
//! `tests/unit/alibaba-sse.test.ts`) and the wallet of a balance request
//! (`tests/unit/polymarket-clob-balance-allowance.test.ts`).

#[path = "../../../bindings/rust/apicity/tests/server/mod.rs"]
mod server;

use std::io;
use std::net::SocketAddr;
use std::sync::Arc;

use apicity::alibaba::Alibaba;
use apicity::anthropic::Anthropic;
use apicity::free_media_upload::{FreeMediaUpload, Host};
use apicity::kimicoding::KimiCoding;
use apicity::polymarket::Polymarket;
use apicity::{File, Output};
use apicity_transport::{agent_builder, Transport};
use serde_json::{json, Value};
use server::{json_answer, serve, text_answer, Canned, Server};
use ureq::{ReadWrite, TlsConnector};

/// The servers speak no TLS, so a connection is handed on as it is.
struct NoTls;

impl TlsConnector for NoTls {
    fn connect(&self, _: &str, io: Box<dyn ReadWrite>) -> Result<Box<dyn ReadWrite>, ureq::Error> {
        Ok(io)
    }
}

/// A server in the place of each host that is named, and a client that
/// reaches them alone.
fn hosts<const N: usize>(answers: [(&str, Canned); N]) -> (FreeMediaUpload, [Server; N]) {
    let names = answers.each_ref().map(|(name, _)| format!("{name}:443"));
    let servers = answers.map(|(_, answer)| serve(answer));
    let addresses: Vec<SocketAddr> = servers
        .iter()
        .map(|server| server.base.trim_start_matches("http://"))
        .map(|address| address.parse().expect("an address"))
        .collect();
    let find = move |asked: &str| match names.iter().position(|name| name == asked) {
        Some(at) => Ok(vec![addresses[at]]),
        None => Err(io::Error::other(format!("no server stands for {asked}"))),
    };
    let agent = agent_builder()
        .resolver(find)
        .tls_connector(Arc::new(NoTls))
        .build();
    let mut free = FreeMediaUpload::new();
    free.client().set_transport(Transport::with_agent(agent));
    (free, servers)
}

fn a_file() -> File {
    File::from_bytes("test.txt", b"hello".to_vec()).with_content_type("text/plain")
}

const LITTERBOX: &str = "litterbox.catbox.moe";
const UGUU: &str = "uguu.se";
const TFLINK: &str = "tmpfile.link";

#[test]
fn every_host_that_fails_is_named_in_the_error() {
    let (free, servers) = hosts([
        (LITTERBOX, text_answer(503, "no")),
        (UGUU, text_answer(500, "no")),
        (TFLINK, text_answer(504, "no")),
    ]);
    let all = [Host::Litterbox, Host::Uguu, Host::Tflink];
    let error = free
        .upload_to_any_host(&a_file(), &all, None)
        .expect_err("three refusals");
    assert_eq!(error.name.as_deref(), Some("FreeMediaUploadError"));
    assert_eq!(error.status, Some(500));
    for reason in [
        "litterbox: Free API error: 503",
        "uguu: Free API error: 500",
        "tflink: Free API error: 504",
    ] {
        assert!(error.message.contains(reason), "{}", error.message);
    }
    assert!(servers.iter().all(|server| server.seen().len() == 1));
}

/// The hosts are tried in an order of chance, so this is done until uguu has
/// been the first one, which is half of the time.
#[test]
fn an_answer_of_uguu_without_a_file_gives_way_to_the_next_host() {
    let url = "https://litter.catbox.moe/abc.txt";
    let empty = json!({"success": true, "files": []});
    let (free, [uguu, litterbox]) = hosts([
        (UGUU, json_answer(200, empty.clone())),
        (LITTERBOX, text_answer(200, url)),
    ]);
    let both = [Host::Uguu, Host::Litterbox];
    let tries = (1..=64).find(|_| {
        let stored = free.upload_to_any_host(&a_file(), &both, None);
        assert_eq!(stored.expect("a URL"), url);
        !uguu.seen().is_empty()
    });
    assert_eq!(Some(litterbox.seen().len()), tries);

    // By itself the same answer is a failure.
    let (free, _servers) = hosts([(UGUU, json_answer(200, empty))]);
    let error = free
        .upload_to_any_host(&a_file(), &[Host::Uguu], None)
        .expect_err("no URL");
    assert_eq!(
        error.message,
        "All upload hosts failed — uguu: uguu upload returned no URL"
    );
}

#[test]
fn a_list_without_a_host_is_refused() {
    let (free, [server]) = hosts([(UGUU, text_answer(200, "never asked"))]);
    let error = free
        .upload_to_any_host(&a_file(), &[], None)
        .expect_err("no host");
    assert_eq!(error.name.as_deref(), Some("FreeMediaUploadError"));
    assert_eq!(error.status, Some(400));
    assert!(server.seen().is_empty());
}

/// The items a stream of each of the three packages gives for this body.
fn streamed(body: &str) -> [(Vec<Value>, usize); 3] {
    let request = json!({"model": "m", "max_tokens": 1, "messages": []});
    let server = || {
        serve(Canned {
            status: 200,
            content_type: "text/event-stream",
            body: body.as_bytes().to_vec(),
        })
    };
    let result = |server: Server, mut items: Vec<Value>, output: apicity::Result<Output>| {
        if let Output::Events(rest) = output.expect("a stream") {
            items.extend(rest);
        }
        (items, server.seen().len())
    };

    let kimi = {
        let (server, mut items) = (server(), Vec::new());
        let mut client = KimiCoding::new("test-key");
        client.client().set_base_url(format!("{}/", server.base));
        let messages = client.post().stream().coding().v1();
        let output = messages.messages_streaming(request.clone(), |item| items.push(item.clone()));
        result(server, items, output)
    };
    let anthropic = {
        let (server, mut items) = (server(), Vec::new());
        let mut client = Anthropic::new("test-key");
        client.client().set_base_url(server.base.as_str());
        let messages = client.post().stream().v1();
        let output = messages.messages_streaming(request.clone(), |item| items.push(item.clone()));
        result(server, items, output)
    };
    let alibaba = {
        let (server, mut items) = (server(), Vec::new());
        let mut client = Alibaba::new("test-key");
        client.client().set_base_url(server.base.as_str());
        let chat = client.post().stream().compatible_mode().v1().chat();
        let output = chat.completions_streaming(request, |item| items.push(item.clone()));
        result(server, items, output)
    };
    [kimi, anthropic, alibaba]
}

#[test]
fn a_stream_without_a_body_has_no_events() {
    assert_eq!(streamed(""), [const { (Vec::new(), 1) }; 3]);
    // The same calls, given an event.
    for (items, calls) in streamed("data: {\"type\":\"ping\"}\n\n") {
        assert_eq!((items.len(), calls), (1, 1), "{items:?}");
        assert!(items[0].to_string().contains("ping"), "{items:?}");
    }
}

/// The `signature_type` in the address of the only request `call` makes, with
/// this one configured.
fn signature_type(
    configured: Option<u8>,
    call: impl FnOnce(&Polymarket) -> apicity::Result<Value>,
) -> Option<String> {
    let server = serve(json_answer(200, json!({"balance": "0", "allowances": {}})));
    let mut polymarket = Polymarket::new();
    let client = polymarket.client();
    for (name, value) in [
        ("clobBaseURL", server.base.as_str()),
        ("clobAddress", "0x1Fc3329De0e4d2037169c5b06dc299a3519e8977"),
        (
            "clobFunderAddress",
            "0x83b4eb6daa1da188d8cC046a4EA01b2BE56Aca10",
        ),
        ("clobApiKey", "key"),
        ("clobApiSecret", "c2VjcmV0"),
        ("clobApiPassphrase", "pass"),
    ] {
        client.set_option(name, json!(value));
    }
    if let Some(configured) = configured {
        client.set_option("clobSignatureType", json!(configured));
    }
    call(&polymarket).expect("a balance");
    assert_eq!(server.seen().len(), 1);
    let target = server.first().target;
    let (path, query) = target.split_once('?').expect("a query");
    assert!(path.starts_with("/balance-allowance"), "{target}");
    assert!(query.contains("asset_type=COLLATERAL"), "{target}");
    query
        .split('&')
        .find_map(|pair| pair.strip_prefix("signature_type="))
        .map(String::from)
}

#[test]
fn a_balance_is_that_of_the_configured_wallet() {
    let asset = || json!({"asset_type": "COLLATERAL"});
    let read = |of: &Polymarket| of.get().clob().balance_allowance().call(asset());
    assert_eq!(signature_type(Some(3), read).as_deref(), Some("3"));
    assert_eq!(signature_type(None, read), None);
    let other = json!({"asset_type": "COLLATERAL", "signature_type": 1});
    let named = signature_type(Some(3), |of| {
        of.get().clob().balance_allowance().call(other)
    });
    assert_eq!(named.as_deref(), Some("1"));
    let updated = signature_type(Some(3), |of| {
        of.get().clob().balance_allowance().update(asset())
    });
    assert_eq!(updated.as_deref(), Some("3"));
    let put = signature_type(Some(3), |of| of.put().clob().balance_allowance(asset()));
    assert_eq!(put.as_deref(), Some("3"));
}
