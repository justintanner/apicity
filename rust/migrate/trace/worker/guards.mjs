// What keeps a traced run offline and the recordings as they are.
//
// The suite replays: Polly answers every `fetch` from tests/recordings. These
// guards are for the day something goes wrong: a mode other than replay, a
// route that passes a request through, a provider that kept the real `fetch`.
// Each guard refuses the action and writes a line to <work>/violations.jsonl,
// which makes the runner fail without writing a trace.
//
//   1. `requireReplayMode`: POLLY_MODE must be "replay", checked when the
//      worker starts, when a Polly instance is created and at each request.
//   2. `guardFetch`: the global `fetch` only reaches this machine. Polly
//      keeps whatever `fetch` it finds as "the real one", so a request it
//      passes through or records lands here.
//   3. `guardSockets`: no socket connects anywhere but this machine, whoever
//      opens it (`http`, `ws`, undici).
//   4. `lockRecordings`: Polly's file persister cannot save or delete.
import fs from "node:fs";
import net from "node:net";
import path from "node:path";

import FSPersister from "@pollyjs/persister-fs";

import { workDirectory } from "./sink.mjs";
import { currentFile, currentTestName } from "./state.mjs";

// Kept from load time: a test that stubs `fs` must not silence a violation.
const appendFileSync = fs.appendFileSync;

const GUARDED = Symbol.for("apicity.trace.guarded");

/** The error a refused action fails with. */
export class TraceGuardError extends Error {
  constructor(message) {
    super(`trace guard: ${message}`);
    this.name = "TraceGuardError";
  }
}

/** Write one violation where the runner will find it. */
export function reportViolation(kind, detail) {
  const line = {
    kind,
    file: currentFile() ?? null,
    test: currentTestName(),
    ...detail,
  };
  const file = path.join(workDirectory(), "violations.jsonl");
  appendFileSync(file, `${JSON.stringify(line)}\n`);
}

/** Refuse: report the violation and return the error to throw. */
export function refuse(kind, message, detail = {}) {
  reportViolation(kind, { message, ...detail });
  return new TraceGuardError(message);
}

/** Throw unless the suite is replaying. */
export function requireReplayMode() {
  const mode = process.env.POLLY_MODE;
  if (mode === "replay") return;
  throw refuse(
    "mode",
    `POLLY_MODE is ${JSON.stringify(mode)}; the tracer only replays`
  );
}

/** `localhost`, 127.0.0.0/8, ::1 and the unspecified addresses. */
export function isLoopbackHost(host) {
  const name = String(host)
    .toLowerCase()
    .replace(/^\[(.*)\]$/, "$1");
  if (name === "localhost" || name.endsWith(".localhost")) return true;
  if (/^127(\.\d{1,3}){3}$/.test(name)) return true;
  if (/^(::ffff:)?127(\.\d{1,3}){3}$/.test(name)) return true;
  return name === "::1" || name === "0.0.0.0" || name === "::";
}

/** The URL a `fetch` call names, as text. */
function fetchUrl(input) {
  if (typeof input === "string") return input;
  if (input !== null && typeof input === "object") {
    if (typeof input.href === "string") return input.href;
    if (typeof input.url === "string") return input.url;
  }
  return String(input);
}

/** The URL without its query, which may carry a key. */
function withoutQuery(url) {
  return `${url.protocol}//${url.host}${url.pathname}`;
}

/**
 * Why a `fetch` of this URL is refused, or undefined when it stays on this
 * machine: a loopback server, or a `data:` or `blob:` URL. A URL that does
 * not parse is left to the real `fetch`, which rejects it without a request.
 */
function fetchRefusal(text) {
  let url;
  try {
    url = new URL(text);
  } catch {
    return undefined;
  }
  if (url.protocol === "data:" || url.protocol === "blob:") return undefined;
  if (isLoopbackHost(url.hostname)) return undefined;
  return withoutQuery(url);
}

/** Replace the global `fetch` with one that only reaches this machine. */
export function guardFetch() {
  const realFetch = globalThis.fetch;
  if (typeof realFetch !== "function" || realFetch[GUARDED]) return;
  function fetch(input) {
    const refused = fetchRefusal(fetchUrl(input));
    if (refused === undefined) return Reflect.apply(realFetch, this, arguments);
    const error = refuse(
      "fetch",
      `a request to ${refused} would have reached the network`,
      { url: refused }
    );
    return Promise.reject(error);
  }
  Object.defineProperty(fetch, GUARDED, { value: true });
  globalThis.fetch = fetch;
}

/** The options of a `socket.connect` call, however it was spelled. */
function connectOptions(args) {
  const first = args[0];
  // `net.connect` hands over `[options, callback]`, already normalized.
  if (Array.isArray(first)) return first[0] ?? {};
  if (first !== null && typeof first === "object") return first;
  if (typeof first === "string" && !/^\d+$/.test(first)) return { path: first };
  return { port: first, host: typeof args[1] === "string" ? args[1] : null };
}

/** A pipe, or a host on this machine (no host means localhost). */
function staysLocal(options) {
  if (typeof options.path === "string") return true;
  return isLoopbackHost(options.host ?? "localhost");
}

/** Let sockets connect to this machine only. */
export function guardSockets() {
  const realConnect = net.Socket.prototype.connect;
  if (realConnect[GUARDED]) return;
  function connect(...args) {
    const options = connectOptions(args);
    if (staysLocal(options)) return Reflect.apply(realConnect, this, args);
    const target = `${options.host}:${options.port}`;
    const error = refuse(
      "socket",
      `a connection to ${target} would have reached the network`,
      { target }
    );
    process.nextTick(() => this.destroy(error));
    return this;
  }
  Object.defineProperty(connect, GUARDED, { value: true });
  net.Socket.prototype.connect = connect;
}

/** Make Polly's file persister unable to write or delete a recording. */
export function lockRecordings() {
  const proto = FSPersister.prototype;
  if (proto.onSaveRecording[GUARDED]) return;
  function onSaveRecording(recordingId) {
    throw refuse("save", `Polly tried to save recording ${recordingId}`, {
      recording: recordingId,
    });
  }
  function onDeleteRecording(recordingId) {
    throw refuse("delete", `Polly tried to delete recording ${recordingId}`, {
      recording: recordingId,
    });
  }
  Object.defineProperty(onSaveRecording, GUARDED, { value: true });
  proto.onSaveRecording = onSaveRecording;
  proto.onDeleteRecording = onDeleteRecording;
}
