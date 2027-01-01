//! Replay the three committed Qwen Audio 4 Live transcripts against local
//! servers over real sockets via `apicity-transport`.

use std::fs;
use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::thread::{self, JoinHandle};
use std::time::Duration;

use apicity_core::session::{kind_of, Kind};
use apicity_transport::Transport;
use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use serde_json::{json, Value};
use sha1::{Digest, Sha1};
use tungstenite::protocol::{Role, WebSocket};
use tungstenite::Message;

const PATIENCE: Duration = Duration::from_secs(20);
const MODEL: &str = "qwen-audio-4-live";
const PLACEHOLDER_HOST: &str = "llm-xxxxxxxxxxxxxxxx.cn-beijing.maas.aliyuncs.com";

fn live() -> &'static Kind {
    kind_of("alibaba-live").expect("Alibaba has live sessions")
}

fn fixtures_dir() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../tests/fixtures")
}

fn load_transcript(name: &str) -> Value {
    let text = fs::read_to_string(fixtures_dir().join(name)).expect("a transcript fixture");
    serde_json::from_str(&text).expect("valid transcript JSON")
}

/// The PCM samples of a canonical 16-bit WAV file (its `data` chunk).
fn wav_pcm(wav: &[u8]) -> &[u8] {
    let mut offset = 12;
    while offset + 8 <= wav.len() {
        let id = &wav[offset..offset + 4];
        let size =
            u32::from_le_bytes(wav[offset + 4..offset + 8].try_into().expect("u32")) as usize;
        if id == b"data" {
            return &wav[offset + 8..offset + 8 + size];
        }
        offset += 8 + size + (size % 2);
    }
    panic!("WAV file has no data chunk");
}

fn read_head(socket: &mut TcpStream) -> String {
    let mut head = Vec::new();
    let mut byte = [0];
    while !head.ends_with(b"\r\n\r\n") {
        assert_eq!(socket.read(&mut byte).expect("a handshake"), 1);
        head.push(byte[0]);
    }
    String::from_utf8(head).expect("ASCII")
}

fn accept(mut socket: TcpStream) -> (String, Vec<(String, String)>, WebSocket<TcpStream>) {
    let head = read_head(&mut socket);
    let mut lines = head.lines();
    let target = lines
        .next()
        .and_then(|line| line.split(' ').nth(1))
        .expect("a request line")
        .to_string();
    let headers: Vec<(String, String)> = lines
        .filter_map(|line| line.split_once(": "))
        .map(|(k, v)| (k.to_ascii_lowercase(), v.to_string()))
        .collect();
    let key = headers
        .iter()
        .find(|(k, _)| k == "sec-websocket-key")
        .map(|(_, v)| v.as_str())
        .expect("Sec-WebSocket-Key");
    let proof = Sha1::new()
        .chain_update(key)
        .chain_update("258EAFA5-E914-47DA-95CA-C5AB0DC85B11")
        .finalize();
    let answer = format!(
        "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\n\
         Connection: Upgrade\r\nSec-WebSocket-Accept: {}\r\n\r\n",
        BASE64.encode(proof)
    );
    socket.write_all(answer.as_bytes()).expect("a listener");
    (
        target,
        headers,
        WebSocket::from_raw_socket(socket, Role::Server, None),
    )
}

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

fn is_client_entry(entry: &Value) -> bool {
    entry.get("send").is_some() || entry.get("sendAudio").is_some()
}

fn flush_server(socket: &mut WebSocket<TcpStream>, timeline: &[Value], cursor: &mut usize) -> bool {
    while *cursor < timeline.len() && !is_client_entry(&timeline[*cursor]) {
        let entry = &timeline[*cursor];
        *cursor += 1;
        if let Some(receive) = entry.get("receive") {
            socket
                .send(Message::Text(receive.to_string().into()))
                .expect("send server event");
        }
        if let Some(body) = entry.pointer("/error/body") {
            if body.get("code").is_some() {
                socket
                    .send(Message::Text(body.to_string().into()))
                    .expect("send DashScope refusal frame");
            }
        }
        if let Some(close) = entry.get("close") {
            if close["by"] == "server" {
                if close["code"] == 1006 {
                    return true;
                }
                let code = close["code"].as_u64().expect("close code") as u16;
                let reason = close["reason"].as_str().unwrap_or_default();
                let frame = tungstenite::protocol::CloseFrame {
                    code: code.into(),
                    reason: reason.to_string().into(),
                };
                let _ = socket.close(Some(frame));
                return true;
            }
        }
    }
    false
}

#[test]
fn replays_captured_alpha_session_transcript() {
    let fixture = load_transcript("alibaba-live-qwen-audio-4-live.transcript.json");
    assert_eq!(fixture["model"], MODEL);
    assert_eq!(
        fixture["source"],
        format!("wss://{PLACEHOLDER_HOST}/api-ws/v1/live")
    );
    let wav = fs::read(fixtures_dir().join("dialog-16k-mono.wav")).expect("dialog WAV");
    let speech = wav_pcm(&wav);
    assert_eq!(speech.len() as u64, fixture["audio"]["bytes"]);
    let chunk_bytes = fixture["audio"]["chunkBytes"].as_u64().expect("chunkBytes") as usize;
    let speech_chunks: Vec<&[u8]> = speech.chunks(chunk_bytes).collect();

    let timeline = fixture["timeline"].as_array().expect("timeline").clone();
    let server_timeline = timeline.clone();
    let (port, served) = serve(move |stream| {
        let (target, headers, mut socket) = accept(stream);
        assert_eq!(target, format!("/api-ws/v1/live?model={MODEL}"));
        assert!(headers
            .iter()
            .any(|(k, v)| k == "authorization" && v == "Bearer sk-fixture"));

        let mut received = Vec::new();
        let mut cursor = 0;
        let mut audio_left = 0usize;
        if flush_server(&mut socket, &server_timeline, &mut cursor) {
            return received;
        }
        while let Ok(message) = socket.read() {
            let Message::Text(text) = message else {
                if message.is_close() {
                    break;
                }
                continue;
            };
            let event: Value = serde_json::from_str(&text).expect("client JSON");
            let is_audio = event["type"] == "session.input_audio.append";
            received.push(event);
            if is_audio {
                if audio_left == 0 {
                    audio_left = server_timeline[cursor]["sendAudio"]["chunks"]
                        .as_u64()
                        .expect("sendAudio.chunks") as usize;
                    cursor += 1;
                }
                audio_left -= 1;
                if audio_left == 0 && flush_server(&mut socket, &server_timeline, &mut cursor) {
                    break;
                }
            } else {
                cursor += 1;
                if flush_server(&mut socket, &server_timeline, &mut cursor) {
                    break;
                }
            }
        }
        received
    });

    let options = json!({
        "apiKey": "sk-fixture",
        "baseURL": format!("http://127.0.0.1:{port}/compatible-mode/v1"),
        "params": { "model": MODEL },
    });
    let connection = Transport::new()
        .connect(live(), &options)
        .expect("live session opens");

    let silence = vec![0u8; chunk_bytes];
    let mut sent_by_client = Vec::new();
    let mut received_events = Vec::new();
    let mut chunk_index = 0usize;

    for entry in &timeline {
        if let Some(expected) = entry.get("receive") {
            let event = connection
                .receive_within(PATIENCE)
                .expect("server event in time")
                .expect("socket still open")
                .expect("no session error");
            assert_eq!(&event, expected);
            received_events.push(event);
        } else if let Some(send) = entry.get("send") {
            connection.send(send).expect("send client event");
            sent_by_client.push(send.clone());
        } else if let Some(send_audio) = entry.get("sendAudio") {
            let count = send_audio["chunks"].as_u64().expect("chunks") as usize;
            for _ in 0..count {
                let chunk = speech_chunks
                    .get(chunk_index)
                    .copied()
                    .unwrap_or(silence.as_slice());
                chunk_index += 1;
                connection.send_audio(chunk).expect("send audio chunk");
                sent_by_client.push(json!({
                    "type": "session.input_audio.append",
                    "audio": BASE64.encode(chunk),
                }));
            }
        }
    }

    connection.close();
    assert!(connection
        .receive_within(PATIENCE)
        .expect("close in time")
        .is_none());

    let received_by_server = served.join().expect("server thread");
    assert_eq!(received_by_server, sent_by_client);

    assert_eq!(received_events[0]["type"], "session.created");
    assert_eq!(received_events[0]["session"]["model"], MODEL);
    let updated = received_events
        .iter()
        .find(|event| event["type"] == "session.updated")
        .expect("session.updated");
    assert_eq!(updated["session"]["model"], "alpha");
    assert_eq!(updated["session"]["delegation"]["type"], "none");

    let concat_deltas = |kind: &str| -> String {
        received_events
            .iter()
            .filter(|event| event["type"] == kind)
            .filter_map(|event| event["delta"].as_str())
            .collect()
    };
    assert!(concat_deltas("session.input_transcript.delta").contains("welcome to the meeting"));
    assert!(concat_deltas("session.output_transcript.delta").contains("timeline and deliverables"));
    let output_audio_count = received_events
        .iter()
        .filter(|event| event["type"] == "session.output_audio.delta")
        .count();
    assert_eq!(output_audio_count as u64, fixture["outputAudio"]["events"]);

    let closed = received_events.last().expect("final event");
    assert_eq!(closed["type"], "session.closed");
    assert_eq!(closed["client_event_id"], "evt_close");
    assert_eq!(closed["reason"], "close_requested");
    assert_eq!(
        closed["usage"],
        json!({ "seconds": 12.023, "active_seconds": 12.023, "paused_seconds": 0 })
    );
}

#[test]
fn replays_captured_unknown_model_transcript() {
    let fixture = load_transcript("alibaba-live-unknown-model.transcript.json");
    let timeline = fixture["timeline"].as_array().expect("timeline").clone();
    let recorded_body = timeline[0]["error"]["body"].clone();
    let server_timeline = timeline.clone();

    let (port, served) = serve(move |stream| {
        let (_, _, mut socket) = accept(stream);
        let mut cursor = 0;
        assert!(flush_server(&mut socket, &server_timeline, &mut cursor));
        // Drop the socket without a close frame (1006).
        drop(socket);
    });

    let options = json!({
        "apiKey": "sk-fixture",
        "baseURL": format!("ws://127.0.0.1:{port}"),
        "params": { "model": fixture["model"] },
    });
    let connection = Transport::new()
        .connect(live(), &options)
        .expect("upgrade succeeds before DashScope refusal frame");

    let error = connection
        .receive_within(PATIENCE)
        .expect("refusal in time")
        .expect("one item before close")
        .expect_err("DashScope refusal becomes an AlibabaError");
    assert_eq!(error.name.as_deref(), Some("AlibabaError"));
    assert_eq!(error.status, Some(400));
    assert_eq!(error.code, Some(Value::from("InvalidParameter")));
    assert_eq!(error.message, "Model not exist.");
    assert_eq!(error.body, Some(recorded_body));

    assert!(connection
        .receive_within(PATIENCE)
        .expect("drop in time")
        .is_none());
    assert_eq!(connection.closed().map(|closed| closed.code), Some(1006));
    served.join().expect("server thread");
}

#[test]
fn replays_captured_auth_error_transcript() {
    let fixture = load_transcript("alibaba-live-auth-error.transcript.json");
    let handshake = &fixture["handshake"];
    let status = handshake["status"].as_u64().expect("HTTP status") as u16;
    let body = handshake["body"].to_string();
    let server_body = body.clone();

    let (port, served) = serve(move |mut stream| {
        let _ = read_head(&mut stream);
        let response = format!(
            "HTTP/1.1 {status} Unauthorized\r\nContent-Type: application/json\r\n\
             Content-Length: {}\r\nConnection: close\r\n\r\n{server_body}",
            server_body.len()
        );
        stream.write_all(response.as_bytes()).expect("write 401");
    });

    let options = json!({
        "apiKey": "sk-invalid-live-probe",
        "baseURL": format!("http://127.0.0.1:{port}/compatible-mode/v1"),
        "params": { "model": MODEL },
    });
    let error = Transport::new()
        .connect(live(), &options)
        .err()
        .expect("401 handshake is refused");
    assert_eq!(error.name.as_deref(), Some("AlibabaError"));
    assert_eq!(error.status, Some(401));
    assert_eq!(error.code, Some(Value::from("InvalidApiKey")));
    assert_eq!(
        error.message,
        handshake["message"].as_str().expect("message")
    );
    assert_eq!(error.body, Some(handshake["body"].clone()));
    served.join().expect("server thread");
}

#[test]
fn validates_workspace_urls_and_treats_drop_after_session_closed_as_clean() {
    for region in ["cn-beijing", "ap-southeast-1"] {
        let host = format!("llm-xxxxxxxxxxxxxxxx.{region}.maas.aliyuncs.com");
        let expected = format!("wss://{host}/api-ws/v1/live?model={MODEL}");
        for base in [
            format!("https://{host}"),
            format!("https://{host}/compatible-mode/v1"),
            format!("wss://{host}"),
        ] {
            let url = live()
                .target(&json!({ "params": { "model": MODEL }, "baseURL": base }))
                .expect("workspace host accepted");
            assert_eq!(url, expected);
        }
    }

    assert_eq!(
        live()
            .target(&json!({
                "params": { "model": MODEL },
                "baseURL": "ws://127.0.0.1:9/custom?model=old&trace=1",
            }))
            .expect("custom ws URL"),
        format!("ws://127.0.0.1:9/custom?model={MODEL}&trace=1")
    );

    for bad_host in [
        "https://dashscope.aliyuncs.com/compatible-mode/v1",
        "https://dashscope-intl.aliyuncs.com/api/v1",
        "https://dashscope-us.aliyuncs.com",
        "wss://dashscope.aliyuncs.com/api-ws/v1/live",
        "https://DASHSCOPE.aliyuncs.com.",
    ] {
        let err = live()
            .target(&json!({ "params": { "model": MODEL }, "baseURL": bad_host }))
            .expect_err("shared DashScope host refused");
        assert_eq!(err.status, Some(400));
        assert!(err
            .message
            .contains("https://{WorkspaceId}.cn-beijing.maas.aliyuncs.com"));
    }

    let missing_base = live()
        .target(&json!({ "params": { "model": MODEL } }))
        .expect_err("missing baseURL refused");
    assert_eq!(missing_base.status, Some(400));

    let (port, served) = serve(|stream| {
        let (_, _, mut socket) = accept(stream);
        let closed = json!({
            "type": "session.closed",
            "usage": { "seconds": 3, "active_seconds": 3, "paused_seconds": 0 },
        });
        socket
            .send(Message::Text(closed.to_string().into()))
            .expect("send session.closed");
        thread::sleep(Duration::from_millis(20));
        drop(socket);
    });
    let connection = Transport::new()
        .connect(
            live(),
            &json!({
                "apiKey": "sk-fixture",
                "baseURL": format!("ws://127.0.0.1:{port}"),
                "params": { "model": MODEL },
            }),
        )
        .expect("opens");
    let event = connection
        .receive_within(PATIENCE)
        .expect("in time")
        .expect("session.closed")
        .expect("clean event");
    assert_eq!(event["type"], "session.closed");
    assert!(connection
        .receive_within(PATIENCE)
        .expect("drop in time")
        .is_none());
    served.join().expect("server thread");
}
