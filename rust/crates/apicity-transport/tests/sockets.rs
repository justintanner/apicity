//! WebSocket sessions beyond what a scenario can hold (those are replayed by
//! `apicity-test sessions`): encryption, a server that takes nothing, and
//! several threads on one connection.

use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::{mpsc, Arc};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant};

use apicity_core::session::{kind_of, Kind};
use apicity_core::Error;
use apicity_transport::{Connection, Quiet, Transport};
use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use rcgen::{BasicConstraints, CertificateParams, CertifiedIssuer, IsCa, KeyPair};
use serde_json::{json, Value};
use sha1::{Digest, Sha1};
use tungstenite::protocol::{Role, WebSocket};
use tungstenite::Message;
use ureq::rustls::crypto::ring;
use ureq::rustls::pki_types::{PrivateKeyDer, PrivatePkcs8KeyDer};
use ureq::rustls::{ClientConfig, RootCertStore, ServerConfig, ServerConnection, StreamOwned};

/// Longer than anything here takes, even on a busy machine.
const PATIENCE: Duration = Duration::from_secs(20);

/// Keep the deadline outside the threads being joined. Even unwinding a
/// thread scope would otherwise wait forever for a stuck receiver.
fn within_patience(test: fn()) {
    let (done, finished) = mpsc::channel();
    let worker = thread::spawn(move || {
        test();
        let _ = done.send(());
    });
    if let Err(mpsc::RecvTimeoutError::Timeout) = finished.recv_timeout(PATIENCE) {
        panic!("socket test did not finish within {PATIENCE:?}");
    }
    if let Err(panic) = worker.join() {
        std::panic::resume_unwind(panic);
    }
}

fn live() -> &'static Kind {
    kind_of("openai-live").expect("OpenAI has live sessions")
}

/// Read the handshake and accept it.
fn accept<S: Read + Write>(mut socket: S) -> WebSocket<S> {
    let mut head = Vec::new();
    let mut byte = [0];
    while !head.ends_with(b"\r\n\r\n") {
        assert_eq!(socket.read(&mut byte).expect("a handshake"), 1);
        head.push(byte[0]);
    }
    let head = String::from_utf8(head).expect("ASCII");
    let key = head
        .lines()
        .find_map(|line| line.strip_prefix("Sec-WebSocket-Key: "));
    let proof = Sha1::new()
        .chain_update(key.expect("a key"))
        .chain_update("258EAFA5-E914-47DA-95CA-C5AB0DC85B11")
        .finalize();
    let answer = format!(
        "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\n\
         Connection: Upgrade\r\nSec-WebSocket-Accept: {}\r\n\r\n",
        BASE64.encode(proof)
    );
    socket.write_all(answer.as_bytes()).expect("a listener");
    WebSocket::from_raw_socket(socket, Role::Server, None)
}

/// Serve one client on its own thread; answers the port too.
fn serve<T: Send + 'static>(
    work: impl FnOnce(TcpStream) -> T + Send + 'static,
) -> (u16, JoinHandle<T>) {
    let listener = TcpListener::bind("127.0.0.1:0").expect("a free port");
    let port = listener.local_addr().expect("an address").port();
    let served = thread::spawn(move || {
        let (socket, _) = listener.accept().expect("a client");
        work(socket)
    });
    (port, served)
}

fn connect(port: u16) -> Connection {
    let options = json!({ "apiKey": "key-1", "baseURL": format!("ws://127.0.0.1:{port}") });
    let opened = Transport::new().connect(live(), &options);
    opened.unwrap_or_else(|error| panic!("{error:?}"))
}

fn event(filler: usize) -> Value {
    json!({ "type": "filler", "text": "é".repeat(filler / 2) })
}

/// Send back every event until the client is gone; answers how many.
fn echo<S: Read + Write>(mut socket: WebSocket<S>) -> usize {
    let mut echoed = 0;
    while let Ok(message) = socket.read() {
        if message.is_text() {
            socket.send(message).expect("a client");
            echoed += 1;
        }
    }
    echoed
}

/// An authority nobody knows, and a certificate for this machine it signed.
fn certificates() -> (RootCertStore, ServerConfig) {
    let mut authority = CertificateParams::new(Vec::new()).expect("no names");
    authority.is_ca = IsCa::Ca(BasicConstraints::Unconstrained);
    let authority = CertifiedIssuer::self_signed(authority, KeyPair::generate().expect("a key"));
    let authority = authority.expect("a certificate");
    let key = KeyPair::generate().expect("a key");
    let server = CertificateParams::new(vec!["localhost".to_string()]).expect("a name");
    let server = server.signed_by(&key, &authority).expect("a certificate");
    let mut trusted = RootCertStore::empty();
    trusted
        .add(authority.der().clone())
        .expect("a certificate of an authority");
    #[allow(deprecated)] // As in the transport itself.
    let provider = ring::default_provider();
    let config = ServerConfig::builder_with_provider(provider.into())
        .with_safe_default_protocol_versions()
        .expect("versions ring speaks")
        .with_no_client_auth()
        .with_single_cert(
            vec![server.der().clone()],
            PrivateKeyDer::Pkcs8(PrivatePkcs8KeyDer::from(key.serialize_der())),
        );
    (trusted, config.expect("a key that fits"))
}

/// A server that speaks TLS and sends back every event.
fn serve_encrypted(config: ServerConfig) -> (u16, JoinHandle<usize>) {
    serve(move |socket| {
        let tls = ServerConnection::new(Arc::new(config)).expect("a configuration");
        let mut stream = StreamOwned::new(tls, socket);
        if stream.conn.complete_io(&mut stream.sock).is_err() {
            return 0;
        }
        echo(accept(stream))
    })
}

fn trusting(roots: RootCertStore) -> Transport {
    #[allow(deprecated)] // As in the transport itself.
    let provider = ring::default_provider();
    let config = ClientConfig::builder_with_provider(provider.into())
        .with_safe_default_protocol_versions()
        .expect("versions ring speaks")
        .with_root_certificates(roots)
        .with_no_client_auth();
    Transport::with_tls(Arc::new(config))
}

fn next(connection: &Connection) -> Value {
    let heard = connection.receive_within(PATIENCE);
    let heard = heard.expect("the server says something in time");
    heard.expect("an open connection").expect("an event")
}

#[test]
fn an_encrypted_session_carries_events_of_every_size_both_ways() {
    within_patience(exchange_encrypted_events);
}

fn exchange_encrypted_events() {
    let (trusted, config) = certificates();
    let (port, served) = serve_encrypted(config);
    let options = json!({ "apiKey": "key-1", "baseURL": format!("https://localhost:{port}") });
    let connection = trusting(trusted)
        .connect(live(), &options)
        .unwrap_or_else(|error| panic!("{error:?}"));
    let sizes = [0, 10, 16_300, 16_400, 70_000, 3_000_000, 1];
    thread::scope(|scope| {
        // Without somebody who listens meanwhile, both sides would stop.
        scope.spawn(|| {
            for size in sizes {
                connection.send(&event(size)).expect("an open connection");
            }
        });
        for size in sizes {
            assert_eq!(next(&connection), event(size), "{size} bytes");
        }
    });
    connection.close();
    assert_eq!(served.join().expect("no panic"), sizes.len());
}

#[test]
fn a_certificate_nobody_vouches_for_is_a_connection_that_failed() {
    within_patience(reject_an_untrusted_certificate);
}

fn reject_an_untrusted_certificate() {
    let (_, config) = certificates();
    let (port, served) = serve_encrypted(config);
    let options = json!({ "apiKey": "key-1", "baseURL": format!("https://localhost:{port}") });
    let refused = Transport::new().connect(live(), &options).err();
    let refused = refused.expect("a stranger is not trusted");
    assert_eq!(refused.message, "Live connection failed");
    assert_eq!(refused.status, Some(502));
    assert_eq!(served.join().expect("no panic"), 0);
}

#[test]
fn a_server_that_takes_nothing_holds_nobody_up() {
    within_patience(fill_the_backlog);
}

fn fill_the_backlog() {
    let (free, freed) = mpsc::channel::<()>();
    let (port, served) = serve(move |socket| {
        let socket = accept(socket);
        let _ = freed.recv_timeout(PATIENCE);
        drop(socket);
    });
    let connection = connect(port);
    // A live session lets eight mebibytes wait, besides what the network
    // itself takes in.
    let filler = event(1 << 20);
    let started = Instant::now();
    let refused: Option<Error> = (0..200).find_map(|_| connection.send(&filler).err());
    let refused = refused.expect("a limit to what may wait");
    assert_eq!(refused.message, "Live connection is backlogged");
    assert_eq!(refused.status, Some(503));
    let waited = Instant::now();
    connection.close();
    drop(connection);
    assert!(
        waited.elapsed() < Duration::from_secs(1),
        "hanging up waits"
    );
    assert!(started.elapsed() < PATIENCE, "sending waits");
    free.send(()).expect("the server still stands");
    served.join().expect("no panic");
}

#[test]
fn several_threads_can_send_while_another_listens() {
    within_patience(send_concurrently);
}

fn send_concurrently() {
    const SENDERS: usize = 8;
    const EVENTS: usize = 200;
    let (port, served) = serve(|socket| echo(accept(socket)));
    let connection = connect(port);
    let mut last = [None; SENDERS];
    thread::scope(|scope| {
        for sender in 0..SENDERS {
            let connection = &connection;
            scope.spawn(move || {
                for number in 0..EVENTS {
                    let event = json!({ "type": "count", "sender": sender, "number": number });
                    connection.send(&event).expect("an open connection");
                }
            });
        }
        for _ in 0..SENDERS * EVENTS {
            let event = next(&connection);
            let field = |name: &str| event[name].as_u64().expect("a number") as usize;
            let (sender, number) = (field("sender"), field("number"));
            assert_eq!(number, last[sender].map_or(0, |last: usize| last + 1));
            last[sender] = Some(number);
        }
    });
    drop(connection);
    assert_eq!(served.join().expect("no panic"), SENDERS * EVENTS);
}

#[test]
fn hanging_up_ends_the_wait_of_another_thread() {
    within_patience(close_while_listening);
}

fn close_while_listening() {
    let (release, released) = mpsc::channel();
    let (port, served) = serve(move |socket| {
        // Keep the peer's write half open even after it sees EOF. Only
        // the local close can wake the listener.
        let echoed = echo(accept(&socket));
        released
            .recv_timeout(PATIENCE)
            .expect("the receiver woke up");
        echoed
    });
    let connection = connect(port);
    // Silence longer than the Windows reader's 250 ms poll is still silence.
    let early = connection.receive_within(Duration::from_millis(350));
    assert!(matches!(early, Err(Quiet)), "{early:?}");
    let (signal, progress) = mpsc::channel();
    thread::scope(|scope| {
        let listener = scope.spawn(|| {
            signal.send(()).expect("a caller");
            let heard = connection.receive();
            signal.send(()).expect("a caller");
            heard
        });
        progress.recv().expect("a listener");
        assert_eq!(
            progress.recv_timeout(Duration::from_millis(50)),
            Err(mpsc::RecvTimeoutError::Timeout),
            "receive returned before close"
        );
        connection.close();
        assert!(listener.join().expect("no panic").is_none());
    });
    assert_eq!(connection.closed().map(|closed| closed.code), Some(1006));
    assert!(matches!(
        connection.receive_within(Duration::ZERO),
        Ok(None)
    ));
    let refused = connection.send(&json!({ "type": "late" }));
    assert_eq!(
        refused.expect_err("nobody is there").message,
        "Live connection is closed"
    );
    release.send(()).expect("the peer is still open");
    assert_eq!(served.join().expect("no panic"), 0);
}

#[test]
fn the_loop_over_a_connection_ends_with_it() {
    within_patience(collect_until_close);
}

fn collect_until_close() {
    let (port, served) = serve(|socket| {
        let mut socket = accept(socket);
        for number in 0..3 {
            let text = json!({ "type": "count", "number": number }).to_string();
            socket.send(Message::Text(text.into())).expect("a client");
        }
        socket.close(None).expect("a client");
        // The client's own goodbye, and the end.
        while socket.read().is_ok() {}
    });
    let connection = connect(port);
    let heard: Vec<_> = (&connection).into_iter().collect();
    let (events, errors): (Vec<_>, Vec<_>) = heard.into_iter().partition(Result::is_ok);
    assert_eq!(events.len(), 3);
    // A goodbye without a code is not how a live session ends.
    let messages = errors
        .into_iter()
        .filter_map(Result::err)
        .map(|error| error.message);
    let messages: Vec<String> = messages.collect();
    assert_eq!(messages, ["Live session closed with code 1005"]);
    connection.close();
    assert_eq!(connection.closed().map(|closed| closed.code), Some(1005));
    served.join().expect("no panic");
}
