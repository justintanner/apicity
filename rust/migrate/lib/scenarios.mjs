// What is played against the WebSocket sessions of the packages.
//
// A scenario is `{id, options, answer, steps}`: what the session is opened
// with, what the server says to the handshake, and what either side does then.
import { Buffer } from "node:buffer";

/**
 * The sessions: the package's function, the callback that hears its events,
 * options it is content with, and an event of its server.
 */
export const SESSIONS = {
  "openai-realtime": {
    provider: "openai",
    connect: "connectOpenAiRealtime",
    listener: "onEvent",
    options: { apiKey: "key-1", model: "gpt realtime", baseURL: "ws://$PLACE" },
    event: { type: "session.created", session: { id: "sess_1" } },
  },
  "openai-live": {
    provider: "openai",
    connect: "connectOpenAiLive",
    listener: "onEvent",
    options: { apiKey: "key-1", baseURL: "http://$PLACE/v1" },
    event: { type: "session.created", session: { id: "sess_1" } },
  },
  "xai-realtime": {
    provider: "xai",
    connect: "connectXaiRealtime",
    listener: "onEvent",
    options: { apiKey: "key-1", callId: "call/1", baseURL: "ws://$PLACE/rt" },
    event: { type: "conversation.created", conversation: { id: "c1" } },
  },
  "xai-stt": {
    provider: "xai",
    connect: "connectXaiStt",
    listener: "onEvent",
    options: {
      apiKey: "key-1",
      baseURL: "http://$PLACE/v1",
      params: { model: "stt-1", keyterm: ["a b", "c"], sample_rate: 16000 },
    },
    event: { type: "transcript.partial", text: "hallo", is_final: false },
    audio: true,
  },
  "alibaba-inference": {
    provider: "alibaba",
    connect: "connectAlibabaInference",
    listener: "onEvent",
    options: { apiKey: "key-1", baseURL: "http://$PLACE/api/v1" },
    event: { header: { event: "task-started", task_id: "t1" }, payload: {} },
    audio: true,
  },
  "alibaba-realtime": {
    provider: "alibaba",
    connect: "connectAlibabaRealtime",
    listener: "onEvent",
    options: {
      apiKey: "key-1",
      baseURL: "http://$PLACE/api/v1",
      params: { model: "qwen-omni" },
    },
    event: { type: "session.created", session: { id: "sess_1" } },
    audio: true,
  },
  "alibaba-live": {
    provider: "alibaba",
    connect: "connectAlibabaLive",
    listener: "onEvent",
    options: {
      apiKey: "key-1",
      baseURL: "http://$PLACE/api/v1",
      params: { model: "qwen-audio-4-live" },
    },
    event: { type: "session.created", session: { id: "sess_1" } },
    audio: true,
  },
  "google-bidi": {
    provider: "google",
    connect: "connectGoogleBidiGenerateContent",
    listener: "onEvent",
    options: { apiKey: "key-1", location: "us", baseURL: "http://$PLACE" },
    event: { setupComplete: {} },
  },
  "elevenlabs-stt": {
    provider: "elevenlabs",
    connect: "connectElevenLabsSpeechToTextRealtime",
    listener: "onMessage",
    options: {
      apiKey: "key-1",
      baseURL: "http://$PLACE/v1",
      params: { model_id: "scribe_v2", audio_format: "pcm_24000" },
    },
    event: { message_type: "session_started", session_id: "s1" },
    audio: true,
    commits: true,
  },
  "elevenlabs-convai": {
    provider: "elevenlabs",
    connect: "connectElevenLabsRealtime",
    listener: "onEvent",
    options: { clientSecret: "secret-1", baseURL: "http://$PLACE/v1" },
    event: { type: "session.created", session: { id: "sess_1" } },
    audio: true,
  },
  "fal-transcribe": {
    provider: "fal",
    connect: "connectFalMaiTranscribe2StreamingRealtime",
    listener: "onEvent",
    options: { apiKey: "key-1", baseURL: "http://$PLACE" },
    event: { type: "transcript", text: "hallo", words: [{ start: 0.5 }] },
    audio: true,
    commits: true,
    packs: true,
  },
};

/**
 * The feeds: functions of a client whose connection is looped over. The
 * options are the function's own and the client's `apiKey` and `baseURL`.
 */
export const FEEDS = {
  "fireworks-transcription": {
    provider: "fireworks",
    options: { apiKey: "key/1 +", baseURL: "ws://$PLACE" },
    event: { segments: [{ id: "0", text: "hallo" }] },
  },
  "xai-feed": {
    provider: "xai",
    options: { apiKey: "key-1", baseURL: "http://$PLACE/v1" },
    event: { type: "session.created", session: { id: "sess_1" } },
  },
};

const OPEN = { accept: [] };
const bytes = (...values) => Buffer.from(values).toString("base64");
const said = (text) => ({ server: "send", text });
const inBytes = (text) => ({
  server: "send",
  base64: Buffer.from(text).toString("base64"),
});

/** Texts a server might say: right for some session, wrong for the others. */
const TEXTS = [
  "",
  " ",
  "not json",
  "{",
  "[]",
  '[{"type":"a"}]',
  "1",
  "null",
  "true",
  '"x"',
  "{}",
  ' {"type" : "a"}\n',
  '{"type":""}',
  '{"type":1}',
  '{"type":null}',
  '{"type":["a"]}',
  '{"type":"a","type":"b"}',
  '{"type":"a","n":12345678901234567890,"m":1e400,"z":-0,"f":0.1}',
  '{"type":"\\ud83d\\ude00","\u00e9":"\u2028"}',
  '{"type":"error","error":{"message":"no","code":"bad"}}',
  '{"type":"session.closed","usage":{"n":1}}',
  '{"header":{}}',
  '{"header":null}',
  '{"header":"event"}',
  '{"header":{"event":1}}',
  '{"header":{"event":""}}',
  '{"header":{"event":"task-failed","error_code":"X","error_message":"no"}}',
  '{"message_type":1}',
  '{"message_type":""}',
  '{"message_type":"input_error","error":"bad audio"}',
  '{"message_type":"auth_error","error":""}',
  '{"message_type":"quota_exceeded","error":{"a":1}}',
  '{"code":"InvalidApiKey","message":"no such key"}',
  '{"code":"InvalidApiKey","message":"no such key","request_id":"r1"}',
  '{"code":"AccessDenied.Unpurchased","message":"buy it"}',
  '{"code":"Throttling.RateQuota","message":"slow down"}',
  '{"code":"InvalidParameter","message":"wrong"}',
  '{"code":"InternalError","message":""}',
  '{"code":"","message":"nothing"}',
  '{"code":1,"message":"x"}',
  '{"code":"a"}',
  '{"type":"x-fal-message","action":"accepted"}',
  '{"type":"x-fal-error","error":"BOOM","reason":"it broke"}',
  '{"type":"x-fal-error","error":"BOOM"}',
  '{"type":"x-fal-error","error":"","reason":""}',
  '{"type":"x-fal-error","reason":1}',
  '{"status":"error","error":"Invalid key"}',
  '{"status":"error","error":"it broke","type":"a"}',
  '{"status":"error","error":1}',
  '{"status":"ok","error":"x"}',
];

/** How a server can leave. */
const GOODBYES = [
  { server: "close" },
  { server: "close", code: 1000 },
  { server: "close", code: 1000, reason: "bye" },
  { server: "close", code: 1001, reason: "" },
  { server: "close", code: 1008, reason: "Unauthorized request" },
  { server: "close", code: 1008 },
  { server: "close", code: 1011, reason: "caf\u00e9: jwt expired" },
  { server: "close", code: 3000 },
  { server: "close", code: 4001, reason: "no such credential" },
  { server: "close", code: 4001 },
  { server: "close", code: 4999, reason: "Invalid key" },
  { server: "drop" },
  { server: "reset" },
];

/** What some servers say before they leave. */
const LAST_WORDS = [
  '{"message_type":"auth_error","error":"wrong key"}',
  '{"message_type":"commit_throttled","error":""}',
  '{"status":"error","error":"Invalid credential"}',
  '{"status":"error","error":"it broke"}',
  '{"type":"session.closed"}',
  '{"code":"InvalidApiKey","message":"no such key"}',
];

/** Bytes that break the protocol, and some that only look like it. */
const RAW = {
  "a ping is answered": bytes(0x89, 2, 0x68, 0x69),
  "a pong is nothing": bytes(0x8a, 0),
  "a text that is no UTF-8": bytes(0x81, 2, 0xc3, 0x28),
  "a reserved bit": bytes(0xc1, 0),
  "a reserved kind": bytes(0x83, 0),
  "a reserved kind of control": bytes(0x8b, 0),
  "a masked frame": bytes(0x81, 0x80, 1, 2, 3, 4),
  "a continuation of nothing": bytes(0x80, 0),
  "a ping in pieces": bytes(0x09, 0),
  "a ping that is too long": bytes(0x89, 126, 0, 126, ...Array(126).fill(1)),
  "a message of more than a mebibyte": bytes(
    0x81,
    127,
    0,
    0,
    0,
    0,
    0,
    16,
    0,
    1
  ),
  "a message of more than eight": bytes(0x81, 127, 0, 0, 0, 0, 0, 128, 0, 1),
  "a new message inside another": bytes(0x01, 1, 0x7b, 0x81, 1, 0x7d),
  "a goodbye of one byte": bytes(0x88, 1, 3),
};

/** The bytes of a text frame in pieces, with a ping between them. */
function inPieces(text) {
  const all = Buffer.from(text);
  const half = all.length >> 1;
  return Buffer.concat([
    Buffer.from([0x01, half]),
    all.subarray(0, half),
    Buffer.from([0x89, 1, 0x70]),
    Buffer.from([0x80, all.length - half]),
    all.subarray(half),
  ]).toString("base64");
}

function http(status, headers, body, then = "end") {
  const lines = headers.map((header) => `${header}\r\n`).join("");
  return { says: `HTTP/1.1 ${status}\r\n${lines}\r\n${body}`, then };
}

/** An answer whose headers say how long its body is. */
function whole(status, body, headers = []) {
  const length = `Content-Length: ${Buffer.byteLength(body)}`;
  return http(status, [...headers, length], body);
}

const ERROR_BODY = '{"error":{"message":"Wrong key","code":"invalid_key"}}';
const LONGEST = 32_000;

/** What a server may answer the handshake with instead of a socket. */
const REFUSALS = {
  "a JSON body": whole("401 Unauthorized", ERROR_BODY),
  "a flat JSON body": whole(
    "403 Forbidden",
    '{"code":"Denied","message":"Not yours","request_id":"r"}'
  ),
  "a code that is a number": whole(
    "400 Bad Request",
    '{"error":{"message":1,"code":2},"message":3,"code":4}'
  ),
  "a text": whole("429 Too Many Requests", "  slow down\n"),
  "a JSON text": whole("500 Oops", '"broken"'),
  "a JSON null": whole("502 Bad Gateway", "null"),
  "white space": whole("503 Busy", " \n "),
  "no body": whole("404 Not Found", ""),
  "no reason": whole("418", "tea"),
  "a success": whole("200 OK", "{}"),
  "no content": http("204 No Content", [], ""),
  "a redirect": whole("302 Found", "", ["Location: ws://127.0.0.1:1/"]),
  chunks: http(
    "401 Unauthorized",
    ["Transfer-Encoding: chunked"],
    '5\r\n{"err\r\n17;a=b\r\nor":{"message":"no way"\r\n2\r\n}}\r\n0\r\n\r\n'
  ),
  "chunks of a wrong length": http(
    "401 Unauthorized",
    ["Transfer-Encoding: chunked"],
    '5\r\n{"err\r\n16\r\nor":{"message":"no way"\r\n2\r\n}}\r\n0\r\n\r\n'
  ),
  "chunks without a length": http(
    "401 Unauthorized",
    ["Transfer-Encoding: chunked"],
    'x\r\n{"error":"no"}\r\n0\r\n\r\n'
  ),
  "a reset in the body": http(
    "401 Unauthorized",
    ["Content-Length: 500"],
    ERROR_BODY,
    "reset"
  ),
  "chunks that break off": http(
    "401 Unauthorized",
    ["Transfer-Encoding: chunked"],
    '5\r\n{"err\r\n16\r\nor'
  ),
  "a length that is no number": http(
    "401 Unauthorized",
    ["Content-Length: many"],
    ERROR_BODY
  ),
  "two lengths": whole("401 Unauthorized", ERROR_BODY, ["Content-Length: 3"]),
  "the same length twice": whole("401 Unauthorized", "abc", [
    "Content-Length: 3",
  ]),
  "a length and chunks": whole("401 Unauthorized", "3\r\nabc\r\n0\r\n\r\n", [
    "Transfer-Encoding: chunked",
  ]),
  "a coding nobody undoes": http(
    "401 Unauthorized",
    ["Transfer-Encoding: gzip"],
    ERROR_BODY
  ),
  "chunks of another coding": http(
    "401 Unauthorized",
    ["Transfer-Encoding: gzip, chunked"],
    "3\r\nabc\r\n0\r\n\r\n"
  ),
  "a body where none can be": whole("304 Not Modified", ERROR_BODY),
  "a body until the end": http(
    "401 Unauthorized",
    ["Connection: close"],
    ERROR_BODY
  ),
  "a body that breaks off": http(
    "401 Unauthorized",
    ["Content-Length: 500"],
    ERROR_BODY
  ),
  "letters outside ASCII": whole(
    "400 Bad",
    '{"error":{"message":"n\u00e3o \u{1f600}"}}'
  ),
  "the longest body": whole("400 Bad", "x".repeat(LONGEST)),
  "a body that is too long": whole("400 Bad", "x".repeat(LONGEST + 1)),
  "an interim answer first": {
    says:
      "HTTP/1.1 103 Early Hints\r\nLink: </a>\r\n\r\n" +
      whole("401 Unauthorized", ERROR_BODY).says,
    then: "end",
  },
  "a number of its own": whole("401 Unauthorized", ERROR_BODY, [
    "x-fal-request-id: req-7",
  ]),
};

const upgraded = (...headers) =>
  http("101 Switching Protocols", ["Connection: Upgrade", ...headers], "");

/** Handshakes that come to nothing. */
const BROKEN = {
  "nobody is there": undefined,
  "the server hangs up": { then: "end" },
  "the server resets the connection": { then: "reset" },
  "the server says no HTTP": { says: "hello\r\n\r\n", then: "end" },
  "the head breaks off": { says: "HTTP/1.1 401 Unauth", then: "end" },
  "the upgrade is to something else": upgraded("Upgrade: h2c"),
  "the upgrade is to nothing": upgraded(),
  "the connection is not upgraded": http(
    "101 Switching Protocols",
    ["Upgrade: websocket"],
    ""
  ),
  "the proof is wrong": upgraded(
    "Upgrade: websocket",
    "Sec-WebSocket-Accept: AAAAAAAAAAAAAAAAAAAAAAAAAAA=",
    "x-fal-request-id: req-8"
  ),
  "a protocol nobody asked for": {
    accept: [["Sec-WebSocket-Protocol", "chat"]],
  },
  "an extension nobody asked for": {
    accept: [["Sec-WebSocket-Extensions", "x-made-up"]],
  },
};

/** Handshakes that take too long, for a caller who waits 150 ms. */
const SLOW = {
  "the server is silent": {},
  "the head does not end": { says: "HTTP/1.1 401 Unauthorized\r\n" },
  "the body does not end": {
    says: 'HTTP/1.1 401 Unauthorized\r\nContent-Length: 99\r\n\r\n{"error":',
  },
  "the chunks do not end": {
    says:
      "HTTP/1.1 401 Unauthorized\r\nTransfer-Encoding: chunked\r\n\r\n" +
      "3\r\nabc\r\n",
  },
};

/** Places a caller can name, and what is wrong with some. */
const PLACES = [
  "http://$PLACE",
  "http://$PLACE/",
  "http://$PLACE/v1",
  "http://$PLACE/v1/",
  "http://$PLACE/proxy/v1//?a=1#b",
  "ws://$PLACE",
  "ws://$PLACE/",
  "ws://$PLACE/own/place?a=b%20c",
  "ws://$PLACE/v1/stt",
  "nowhere",
  "ftp://$PLACE/",
  "",
  null,
];

/** Events a caller may send. */
const EVENTS = [
  { type: "response.create" },
  {
    type: "a",
    text: 'caf\u00e9 \u{1f600} \u2028 \u0000 "\\/',
    n: [1, 1.5, 1e21, 1e-7],
  },
  { b: null, a: { c: [], d: {} }, 1: true, 0: false },
  [],
  "a text",
  1,
  null,
];

/** Events that only a packed session can send, with their bytes. */
const PACKED = [
  { type: "a", audio: { $bytes: { base64: bytes(0, 1, 255) } } },
  {
    type: "a",
    n: [0, 127, 128, 255, 256, 65535, 65536, 4294967295, 4294967296],
  },
  {
    type: "a",
    n: [-1, -32, -33, -128, -129, -32768, -32769, -2147483649, 0.5],
  },
  { type: "x".repeat(40), list: Array(20).fill(1), text: "y".repeat(300) },
];

const pcm = { client: "audio", base64: bytes(1, 0, 2, 0, 255) };

/** What only the ElevenLabs transcription takes with its audio. */
const AUDIO_OPTIONS = [
  { commit: true },
  { sample_rate: 8000, previous_text: "before" },
  { commit: false, sample_rate: null, previous_text: "" },
  {},
];

function named(kind, name, scenario) {
  const { options } = SESSIONS[kind] ?? FEEDS[kind];
  return { id: `${kind}: ${name}`, session: kind, options, ...scenario };
}

const short = (text) => JSON.stringify(text).slice(0, 60);

/** Every text in a text frame and in a binary one, then a good event. */
function readings(kind) {
  const good = said(JSON.stringify(SESSIONS[kind].event));
  const leave = { server: "close", code: 1000 };
  const steps = (first) => ({ answer: OPEN, steps: [first, good, leave] });
  return TEXTS.flatMap((text) => [
    named(kind, `the server says ${short(text)}`, steps(said(text))),
    named(
      kind,
      `the server says it in bytes ${short(text)}`,
      steps(inBytes(text))
    ),
  ]);
}

function endings(kind) {
  const good = said(JSON.stringify(SESSIONS[kind].event));
  const after = { client: "send", event: { type: "late" } };
  const ways = GOODBYES.map((goodbye) => [
    `${goodbye.server} ${goodbye.code ?? ""} ${goodbye.reason ?? ""}`,
    goodbye,
  ]);
  return ways.flatMap(([name, goodbye]) => [
    named(kind, `the server leaves: ${name}`, {
      answer: OPEN,
      steps: [good, goodbye, after],
    }),
    named(kind, `the server leaves at once: ${name}`, {
      answer: OPEN,
      steps: [goodbye],
    }),
    ...LAST_WORDS.map((words) =>
      named(kind, `the server leaves: ${name} after ${short(words)}`, {
        answer: OPEN,
        steps: [said(words), goodbye],
      })
    ),
  ]);
}

function rawFrames(kind) {
  const text = JSON.stringify(SESSIONS[kind].event);
  const good = said(text);
  const raw = Object.entries(RAW).map(([name, base64]) =>
    named(kind, name, {
      answer: OPEN,
      steps: [{ server: "raw", base64 }, good],
    })
  );
  const pieces = { server: "raw", base64: inPieces(text) };
  return [
    ...raw,
    named(kind, "an event in pieces", { answer: OPEN, steps: [pieces, good] }),
  ];
}

function handshakes(kind) {
  const { options } = SESSIONS[kind];
  const answered = { ...REFUSALS, ...BROKEN };
  const each = Object.entries(answered).map(([name, answer]) =>
    named(kind, name, { answer })
  );
  const slow = Object.entries(SLOW).map(([name, answer]) =>
    named(kind, name, { answer, options: { ...options, timeout: 150 } })
  );
  const headers = [
    ["x-fal-request-id", "req-9"],
    ["Set-Cookie", "a=b"],
  ];
  const noted = named(kind, "the answer has a number of its own", {
    answer: { accept: headers },
    steps: [said("not json")],
  });
  return [...each, ...slow, noted];
}

/** Two functions take `null` for the provider's own address: not here. */
const FALLS_BACK = new Set(["openai-realtime", "xai-realtime"]);

function places(kind) {
  const { options } = SESSIONS[kind];
  const taken = PLACES.filter(
    (place) => place !== null || !FALLS_BACK.has(kind)
  );
  return taken.map((baseURL) =>
    named(kind, `the base URL is ${short(baseURL)}`, {
      answer: OPEN,
      options: { ...options, baseURL },
    })
  );
}

/** An object without some of its members. */
export const without = (object, ...names) =>
  Object.fromEntries(
    Object.entries(object).filter(([name]) => !names.includes(name))
  );

/** Options that something is wrong with, or that say more than they must. */
function opened(kind) {
  const { options } = SESSIONS[kind];
  const changes = Object.keys(options)
    .filter((name) => name !== "baseURL")
    .flatMap((name) => [
      [`no ${name}`, without(options, name)],
      [`${name} is null`, { ...options, [name]: null }],
      [`${name} is empty`, { ...options, [name]: "" }],
    ]);
  const headers = {
    "X-Tag": "a, b",
    authorization: "Bearer other",
    Host: "elsewhere",
    n: 1,
  };
  const more = [
    ["headers of the caller", { ...options, headers }],
    ["a header no request can carry", { ...options, headers: { a: "b\nc" } }],
    ["a header without a name", { ...options, headers: { "a b": "c" } }],
    ["no timer", { ...options, timeout: 0 }],
    ["a timer of null", { ...options, timeout: null }],
    ["a timer below zero", { ...options, timeout: -5 }],
    ["a timer that is a text", { ...options, timeout: "10" }],
    ["a timer that is a longer text", { ...options, timeout: "x".repeat(40) }],
    ["a timer that is a text in quotes", { ...options, timeout: "it's" }],
    ["a timer that is a list", { ...options, timeout: [10] }],
    ["a timer that is true", { ...options, timeout: true }],
    ["a timer of a fraction", { ...options, timeout: 900.5 }],
    ["a timer that is too long", { ...options, timeout: 1e15 }],
  ];
  if (options.model !== undefined) {
    more.push(["a call and a model", { ...options, callId: "call_1" }]);
  }
  if (kind === "alibaba-live") {
    more.push(["no baseURL", without(options, "baseURL")]);
    for (const host of [
      "https://dashscope.aliyuncs.com/compatible-mode/v1",
      "https://dashscope-intl.aliyuncs.com/api/v1",
      "https://dashscope-us.aliyuncs.com",
      "wss://dashscope.aliyuncs.com/api-ws/v1/live",
      "https://DASHSCOPE.aliyuncs.com.",
    ]) {
      more.push([`shared host ${host}`, { ...options, baseURL: host }]);
    }
  }
  if (kind === "google-bidi") {
    more.push(["a token", { ...options, oauthToken: "token-1" }]);
    more.push(["an empty token", { ...options, oauthToken: "" }]);
    for (const location of ["global", "eu", "us-central1", "US", "a.b"]) {
      more.push([`the location ${location}`, { ...options, location }]);
    }
  }
  return [...changes, ...more].map(([name, given]) =>
    named(kind, name, { answer: OPEN, options: given })
  );
}

function sendings(kind) {
  const { event, audio, commits, packs } = SESSIONS[kind];
  const good = said(JSON.stringify(event));
  const events = [...EVENTS, ...(packs ? PACKED : [])];
  const late = [
    { client: "close" },
    good,
    { client: "send", event: { type: "late" } },
    ...(audio ? [pcm] : []),
    ...(commits ? [{ client: "commit" }] : []),
    { client: "close" },
  ];
  const spoken = [
    ...(audio ? [pcm, { client: "audio", base64: "" }] : []),
    ...(commits ? [{ client: "commit" }] : []),
    good,
  ];
  const steps = {
    "the caller sends events": events.map((sent) => ({
      client: "send",
      event: sent,
    })),
    "the caller hangs up": late,
    "the caller speaks": spoken,
    "both talk": [good, { client: "send", event }, good, good],
  };
  if (kind === "elevenlabs-stt") {
    steps["the caller speaks with options"] = AUDIO_OPTIONS.map((options) => ({
      ...pcm,
      options,
    }));
  }
  return Object.entries(steps).map(([name, taken]) =>
    named(kind, name, { answer: OPEN, steps: taken })
  );
}

/** Rates that the format of the audio says, or does not. */
function rates() {
  const formats = [
    "pcm_16000",
    "ulaw_8000",
    "pcm",
    "pcm_",
    "a_1_2",
    "a_x",
    5,
    null,
  ];
  const { options } = SESSIONS["elevenlabs-stt"];
  return formats.map((format) => {
    const params = { ...options.params, audio_format: format };
    return named("elevenlabs-stt", `audio in the format ${short(format)}`, {
      answer: OPEN,
      options: { ...options, params },
      steps: [pcm, { client: "commit" }],
    });
  });
}

/** Packed frames of fal's server. `pack` writes MessagePack. */
function packed(pack) {
  const frames = {
    "a transcript": pack(SESSIONS["fal-transcribe"].event),
    "bytes inside": pack({ type: "audio", data: new Uint8Array([1, 2, 255]) }),
    "a note": pack({ type: "x-fal-message", action: "ok" }),
    "a failure": pack({ type: "x-fal-error", reason: "it broke" }),
    "a refusal": pack({ status: "error", error: "Invalid key" }),
    "a list": pack([1, 2]),
    numbers: pack({ type: "n", n: [0, -1, 1.5, 70000, -70000, 2 ** 40] }),
    nothing: Buffer.alloc(0),
    "half of it": Buffer.from(pack({ type: "abc", n: 1 })).subarray(0, 6),
    "more than it": Buffer.concat([pack({ type: "a" }), Buffer.from([1])]),
    "a key that is a number": Buffer.from([0x81, 0x01, 0xa1, 0x61]),
    "a single number": Buffer.from([0x05]),
    "a time": Buffer.from([
      0x82, 0xa4, 0x74, 0x79, 0x70, 0x65, 0xa1, 0x61, 0xa1, 0x74, 0xd6, 0xff, 0,
      0, 0, 1,
    ]),
  };
  const good = {
    server: "send",
    base64: frames["a transcript"].toString("base64"),
  };
  return Object.entries(frames).map(([name, frame]) =>
    named("fal-transcribe", `${name}, packed`, {
      answer: OPEN,
      steps: [
        { server: "send", base64: Buffer.from(frame).toString("base64") },
        good,
        { server: "close", code: 1008, reason: "" },
      ],
    })
  );
}

/** Texts that a feed takes in: a text that is no JSON ends Node itself. */
const JSON_TEXTS = TEXTS.filter((text) => {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
});

/** What the options of a feed can say. */
const FEED_OPTIONS = {
  "fireworks-transcription": {
    "all there is": {
      language: "en",
      prompt: "a b&c=d",
      temperature: 0,
      response_format: "verbose_json",
      timestamp_granularities: ["word", "segment"],
    },
    "nothing of note": {
      language: "",
      prompt: null,
      temperature: 0.5,
      timestamp_granularities: [],
    },
    "a place with a path": { baseURL: "ws://$PLACE/proxy" },
  },
  "xai-feed": {
    "a token": { token: "token-1" },
    "a model": { model: "grok voice/1" },
    "a model and a token": { model: "grok-voice", token: "token-1" },
    "a model and a token of two lines": { model: "a", token: "one\ntwo" },
    "a model and a line break after the token": { model: "a", token: "one\n" },
    "an empty model": { model: "", token: null },
    "a place without a path": { baseURL: "http://$PLACE" },
  },
};

/** What the caller of a feed does. */
const FEED_DEEDS = {
  "fireworks-transcription": [
    pcm,
    { client: "clear", id: "reset-1" },
    { client: "clear" },
    { client: "trace", id: "trace-1" },
    { client: "finish" },
    pcm,
  ],
  "xai-feed": [
    ...EVENTS.map((event) => ({ client: "send", event })),
    { client: "close" },
  ],
};

/** All scenarios of one feed. */
export function feedScenariosOf(kind) {
  const { options, event } = FEEDS[kind];
  const good = said(JSON.stringify(event));
  // Fireworks' passes over what is no JSON, and leaves hanging up to the
  // server.
  const isFireworks = kind === "fireworks-transcription";
  const texts = isFireworks ? TEXTS : JSON_TEXTS;
  const end = isFireworks ? [{ server: "close", code: 1000 }] : [];
  // Node itself ends when nobody asked for a protocol and one is named.
  const broken = isFireworks
    ? without(BROKEN, "a protocol nobody asked for")
    : BROKEN;
  const each = (entries, build) =>
    Object.entries(entries).map(([name, value]) =>
      named(kind, name, build(value))
    );
  return [
    ...each(FEED_OPTIONS[kind], (more) => ({
      answer: OPEN,
      options: { ...options, ...more },
      steps: [good, ...end],
    })),
    ...texts.map((text) =>
      named(kind, `the server says ${short(text)}`, {
        answer: OPEN,
        steps: [said(text), good, ...end],
      })
    ),
    ...GOODBYES.map((goodbye) =>
      named(kind, `the server leaves: ${JSON.stringify(goodbye)}`, {
        answer: OPEN,
        steps: [good, goodbye],
      })
    ),
    named(kind, "the caller speaks", {
      answer: OPEN,
      steps: [...FEED_DEEDS[kind], good, ...end],
    }),
    named(kind, "the server names no protocol", {
      answer: { ...OPEN, mute: true },
      steps: [good, ...end],
    }),
    ...each({ "a refusal": REFUSALS["a JSON body"], ...broken }, (answer) => ({
      answer,
    })),
  ];
}

/** All scenarios of one kind of session. */
export function scenariosOf(kind, pack) {
  return [
    ...places(kind),
    ...opened(kind),
    ...handshakes(kind),
    ...readings(kind),
    ...rawFrames(kind),
    ...endings(kind),
    ...sendings(kind),
    ...(kind === "elevenlabs-stt" ? rates() : []),
    ...(kind === "fal-transcribe" ? packed(pack) : []),
  ];
}
