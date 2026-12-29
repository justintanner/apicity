// Deterministic environment and a capturing `fetch` for the migration probes.
//
// The TypeScript providers are the oracle: every endpoint function is called
// with a `fetch` that records the request it was handed and answers a canned
// response. Time and randomness are pinned so a signed request (S3 SigV4,
// Polymarket's HMAC) is reproducible by the Rust runtime under the same pin.
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { syncBuiltinESMExports } from "node:module";

/** 2026-01-02T03:04:05.678Z, the clock every probe runs under. */
export const FIXED_NOW_MS = Date.UTC(2026, 0, 2, 3, 4, 5, 678);

const require = createRequire(import.meta.url);

let randomState = 0;

/** Restart the pinned randomness, so each probe is reproducible alone. */
export function resetDeterminism() {
  randomState = 0x2545f491;
}

function nextByte() {
  randomState = (Math.imul(randomState, 1664525) + 1013904223) >>> 0;
  return (randomState >>> 24) & 0xff;
}

function fillBytes(view) {
  for (let i = 0; i < view.length; i++) view[i] = nextByte();
  return view;
}

/** A version-4 UUID from sixteen bytes of the pinned stream. */
function nextUuid() {
  const bytes = fillBytes(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Buffer.from(bytes).toString("hex");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
}

/** `Math.random()`: three bytes of the pinned stream. */
function nextFraction() {
  const value = (nextByte() << 16) | (nextByte() << 8) | nextByte();
  return value / 0x1000000;
}

/** What the first `Math.random()` of a probe returned. */
export function firstPinnedFraction() {
  resetDeterminism();
  return nextFraction();
}

/** Pin `Date`, `Math.random` and every source of crypto randomness. */
export function installDeterminism() {
  resetDeterminism();
  const RealDate = Date;
  class FixedDate extends RealDate {
    constructor(...args) {
      if (args.length === 0) super(FIXED_NOW_MS);
      else super(...args);
    }
    static now() {
      return FIXED_NOW_MS;
    }
  }
  globalThis.Date = FixedDate;
  Math.random = nextFraction;

  const nodeCrypto = require("node:crypto");
  nodeCrypto.randomUUID = () => nextUuid();
  nodeCrypto.randomBytes = (size, callback) => {
    const buffer = Buffer.alloc(size);
    fillBytes(buffer);
    if (typeof callback === "function") {
      callback(null, buffer);
      return undefined;
    }
    return buffer;
  };
  nodeCrypto.randomInt = (min, max) => {
    const low = max === undefined ? 0 : min;
    const high = max === undefined ? min : max;
    return low + (nextByte() % Math.max(1, high - low));
  };
  nodeCrypto.randomFillSync = (array) => {
    fillBytes(new Uint8Array(array.buffer, array.byteOffset, array.byteLength));
    return array;
  };
  syncBuiltinESMExports();

  Object.defineProperty(globalThis.crypto, "randomUUID", {
    value: () => nextUuid(),
    configurable: true,
  });
  Object.defineProperty(globalThis.crypto, "getRandomValues", {
    value: (array) => {
      fillBytes(
        new Uint8Array(array.buffer, array.byteOffset, array.byteLength)
      );
      return array;
    },
    configurable: true,
  });
}

export function sha256Hex(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

const INLINE_BYTES_LIMIT = 4096;

export function describeBytes(bytes, extra = {}) {
  const buffer = Buffer.from(bytes);
  const out = { ...extra, size: buffer.length, sha256: sha256Hex(buffer) };
  if (buffer.length <= INLINE_BYTES_LIMIT)
    out.base64 = buffer.toString("base64");
  return out;
}

async function readStream(stream) {
  const chunks = [];
  const reader = stream.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks);
}

/** Describe a `fetch` body without losing what kind of body it was. */
export async function describeBody(body) {
  if (body === undefined || body === null) return { kind: "none" };
  if (typeof body === "string") return { kind: "text", text: body };
  if (body instanceof URLSearchParams) {
    return { kind: "urlencoded", text: body.toString() };
  }
  if (typeof FormData !== "undefined" && body instanceof FormData) {
    const parts = [];
    for (const [name, value] of body.entries()) {
      if (typeof value === "string") {
        parts.push({ name, value });
        continue;
      }
      const bytes = Buffer.from(await value.arrayBuffer());
      parts.push({
        name,
        file: describeBytes(bytes, {
          filename: value.name ?? null,
          type: value.type ?? "",
        }),
      });
    }
    return { kind: "multipart", parts };
  }
  if (typeof Blob !== "undefined" && body instanceof Blob) {
    const bytes = Buffer.from(await body.arrayBuffer());
    return { kind: "bytes", bytes: describeBytes(bytes, { type: body.type }) };
  }
  if (body instanceof ArrayBuffer) {
    return { kind: "bytes", bytes: describeBytes(Buffer.from(body)) };
  }
  if (ArrayBuffer.isView(body)) {
    return {
      kind: "bytes",
      bytes: describeBytes(
        Buffer.from(body.buffer, body.byteOffset, body.byteLength)
      ),
    };
  }
  if (typeof ReadableStream !== "undefined" && body instanceof ReadableStream) {
    return {
      kind: "bytes",
      stream: true,
      bytes: describeBytes(await readStream(body)),
    };
  }
  if (typeof body[Symbol.asyncIterator] === "function") {
    const chunks = [];
    for await (const chunk of body) chunks.push(Buffer.from(chunk));
    return {
      kind: "bytes",
      stream: true,
      bytes: describeBytes(Buffer.concat(chunks)),
    };
  }
  // `fetch` sends anything else as the text it reads as.
  return { kind: "text", text: String(body) };
}

function headerPairs(headers) {
  const pairs = [];
  for (const [name, value] of headers.entries()) pairs.push([name, value]);
  pairs.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  return pairs;
}

/** The names in `headers` as the package spells them; `Headers` does not say. */
function namesIn(headers) {
  if (!headers || headers instanceof Headers) return [];
  return Array.isArray(headers)
    ? headers.map(([name]) => String(name))
    : Object.keys(headers);
}

/** The methods `fetch` spells in capitals, however they are given. */
const SPELLED = new Set(["DELETE", "GET", "HEAD", "OPTIONS", "POST", "PUT"]);

/** The method as `fetch` sends it. */
function methodSent(method) {
  const spelled = String(method).toUpperCase();
  return SPELLED.has(spelled) ? spelled : String(method);
}

async function describeRequest(input, init) {
  const isRequest =
    typeof input === "object" &&
    input !== null &&
    typeof input.url === "string" &&
    typeof input.clone === "function";
  if (isRequest) {
    const headers = new Headers(input.headers);
    if (init?.headers) {
      for (const [name, value] of new Headers(init.headers)) {
        headers.set(name, value);
      }
    }
    let body = init?.body;
    if (body === undefined && input.body) {
      body = Buffer.from(await input.clone().arrayBuffer());
    }
    return {
      method: methodSent(init?.method ?? input.method),
      url: input.url,
      headers: headerPairs(headers),
      body: await describeBody(body),
    };
  }
  return {
    method: methodSent(init?.method ?? "GET"),
    url: String(input),
    headers: headerPairs(new Headers(init?.headers ?? {})),
    body: await describeBody(init?.body),
    ...(init?.redirect === undefined ? {} : { redirect: init.redirect }),
  };
}

/**
 * Raise what `fetch` raises for a request it does not send: a URL with
 * credentials in it, a header value with a line break, a `GET` with a body.
 */
function checkRequest(input, init) {
  const { method, headers, body } = init ?? {};
  const hasBody = body !== undefined && body !== null;
  new Request(input, { method, headers, ...(hasBody ? { body: "" } : {}) });
}

/** What the recording `fetch` raises at its limit. */
export const LIMIT_REACHED = "probe: request limit reached";

/**
 * A `fetch` that records each request and answers through `responder`.
 * `limit` stops a polling loop the canned answer would never end.
 */
export function createCapture() {
  const state = { requests: [], responder: undefined, limit: 8 };
  const names = new Set();
  async function captureFetch(input, init) {
    if (state.requests.length >= state.limit) {
      throw new Error(LIMIT_REACHED);
    }
    for (const name of namesIn(init?.headers)) names.add(name);
    checkRequest(input, init);
    const record = await describeRequest(input, init);
    const index = state.requests.length;
    state.requests.push(record);
    if (init?.signal?.aborted) {
      throw new DOMException("This operation was aborted", "AbortError");
    }
    return state.responder(record, index);
  }
  return {
    fetch: captureFetch,
    begin(responder, limit = 8) {
      state.requests = [];
      state.responder = responder;
      state.limit = limit;
    },
    requests() {
      return state.requests;
    },
    /** The header names of all requests, spelled and ordered as they came. */
    headerNames() {
      return [...names];
    },
  };
}

/**
 * A JSON-safe description of anything an endpoint returned or threw. An
 * object that is also `around` itself is a cycle; one that two fields share
 * is written twice.
 */
export async function describeValue(value, depth = 0, around = []) {
  if (value === undefined) return { $undefined: true };
  if (value === null) return null;
  const type = typeof value;
  if (type === "string" || type === "boolean") return value;
  if (type === "number")
    return Number.isFinite(value) ? value : { $number: String(value) };
  if (type === "bigint") return { $bigint: value.toString() };
  if (type === "function") return { $fn: true };
  if (type === "symbol") return { $symbol: String(value) };
  // `as` names the JavaScript type the caller received, so generated
  // bindings can hand back the same one.
  if (value instanceof ArrayBuffer) {
    return { $bytes: describeBytes(Buffer.from(value), { as: "ArrayBuffer" }) };
  }
  if (ArrayBuffer.isView(value)) {
    return {
      $bytes: describeBytes(
        Buffer.from(value.buffer, value.byteOffset, value.byteLength),
        { as: value.constructor?.name ?? "Uint8Array" }
      ),
    };
  }
  if (typeof Blob !== "undefined" && value instanceof Blob) {
    const bytes = Buffer.from(await value.arrayBuffer());
    const extra = { type: value.type };
    if (typeof value.name === "string") extra.filename = value.name;
    return { $blob: describeBytes(bytes, extra) };
  }
  if (typeof Response !== "undefined" && value instanceof Response) {
    const bytes = Buffer.from(await value.arrayBuffer());
    return { $response: describeBytes(bytes, { status: value.status }) };
  }
  if (
    typeof ReadableStream !== "undefined" &&
    value instanceof ReadableStream
  ) {
    try {
      return { $stream: describeBytes(await readStream(value)) };
    } catch (error) {
      return { $stream: { error: String(error?.message ?? error) } };
    }
  }
  if (typeof Headers !== "undefined" && value instanceof Headers) {
    return { $headers: headerPairs(value) };
  }
  if (value instanceof Error) return { $error: describeError(value) };
  if (value instanceof Date) return { $date: value.toISOString() };
  if (around.includes(value)) return { $cycle: true };
  if (depth > 24) return { $deep: true };
  const within = [...around, value];
  if (typeof value[Symbol.asyncIterator] === "function") {
    const chunks = [];
    try {
      for await (const chunk of value) {
        chunks.push(await describeValue(chunk, depth + 1, within));
        if (chunks.length >= 64) break;
      }
      return { $asyncIterable: chunks };
    } catch (error) {
      return { $asyncIterable: chunks, $error: describeError(error) };
    }
  }
  if (Array.isArray(value)) {
    const out = [];
    for (const item of value)
      out.push(await describeValue(item, depth + 1, within));
    return out;
  }
  const out = {};
  for (const [key, item] of Object.entries(value)) {
    out[key] = await describeValue(item, depth + 1, within);
  }
  return out;
}

/** The answer to request `index` of a call: its own, or the last there is. */
export function answerAt(responder, index) {
  const answers = responder.script;
  if (answers === undefined) return responder;
  return answers[Math.min(index, answers.length - 1)];
}

/** The statuses whose answers have no body at all, not even an empty one. */
const NULL_BODY_STATUSES = new Set([204, 205, 304]);

/**
 * The bytes or text of an answer. One without either has an empty body, which
 * can be read once like any other: `json()` fails on it, and `text()` then
 * finds it used. Only a null body can be read again.
 */
function bodyOf(responder) {
  if (NULL_BODY_STATUSES.has(responder.status)) return null;
  if (responder.base64 !== undefined) {
    return Buffer.from(responder.base64, "base64");
  }
  return responder.text ?? new Uint8Array(0);
}

export function makeResponse(responder) {
  return new Response(bodyOf(responder), {
    status: responder.status,
    statusText: responder.statusText ?? "",
    headers: responder.headers,
  });
}

/**
 * What a call came to, given what `describeValue` says of its result. A
 * generator function raises on its first read, not at the call: a stream that
 * failed before its first item failed as a call.
 */
export function outcomeOf(value) {
  const failed = value?.$asyncIterable?.length === 0 ? value.$error : undefined;
  if (failed === undefined) return { ok: true, value };
  return { ok: false, error: failed, onRead: true };
}

/** What `describeError` tells apart from an error's other properties. */
const TOLD_APART = new Set(["name", "message", "stack", "cause", "body"]);

function jsonCopy(value) {
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return String(value);
  }
}

/** How a package marks an error after which nobody is to call again. */
const NO_RETRY = Symbol.for("apicity.noRetry");

/**
 * Everything an error carries: the properties the `<Provider>Error` classes
 * share, then the ones only some have (`request_id`, `error_summary`);
 * `noRetry` when it is marked so, and `bodyIsError` when its body is an error
 * itself, which JSON does not show.
 */
export function describeError(error) {
  if (error === null || typeof error !== "object") {
    return { name: "non-error", message: String(error) };
  }
  const out = {
    name: String(error.name ?? "Error"),
    message: String(error.message ?? ""),
  };
  const own = Object.keys(error).filter((key) => !TOLD_APART.has(key));
  for (const key of new Set(["status", "code", ...own])) {
    const value = error[key];
    if (value === undefined || typeof value === "function") continue;
    out[key] = jsonCopy(value);
  }
  if (error.body !== undefined) out.body = jsonCopy(error.body);
  if (error.body instanceof Error) out.bodyIsError = true;
  if (error[NO_RETRY] === true) out.noRetry = true;
  return out;
}
