#!/usr/bin/env node
// Migration extractor: the TypeScript implementation is the oracle.
//
// For every row of the endpoint catalog this script asks the built
// TypeScript CLI and provider packages three things and writes the answers to
// rust/spec/raw/<provider>.json:
//
//   1. what `apicity describe` says (call shape, request schema, example,
//      billing, gate) — the catalog the Rust CLI embeds;
//   2. where the endpoint function sits in the provider tree (`accessPath`);
//   3. what request the function builds for a set of probe inputs, and what
//      it returns or throws for a set of canned responses — the golden
//      vectors the Rust runtime is tested against.
//
// Run after `pnpm run build`:  node rust/migrate/extract.mjs [provider ...]
import fs from "node:fs";
import path from "node:path";

import {
  answerAt,
  createCapture,
  describeError,
  describeValue,
  installDeterminism,
  makeResponse,
  resetDeterminism,
  FIXED_NOW_MS,
  outcomeOf,
} from "./lib/capture.mjs";
import {
  clientOptions,
  extraAnswers,
  extraInputs,
  lackingInputs,
  ownInputs,
} from "./extra-probes.mjs";
import { schemaChecks, verdictsOf } from "./lib/checked.mjs";
import {
  declarationsOf,
  functionOf,
  isCredentialOptional,
  isUnsaidDelete,
  loadCatalog,
  loadFactory,
  nodeAt,
  NO_HOME,
  PROBE_KEY,
  probeOptions,
  PROVIDERS,
} from "./lib/providers.mjs";
import { revive, valueFrom } from "./lib/requests.mjs";
import { declaredTypes } from "./lib/types.mjs";
import { unlistedOf } from "./unlisted.mjs";
import {
  newSampleContext,
  sampleFromSchema,
  sentinelString,
} from "./lib/sample.mjs";

const REPO = path.resolve(import.meta.dirname, "../..");
const CLI_DIST = path.join(REPO, "packages/cli/dist/src");
const OUT_DIR = path.join(REPO, "rust/spec/raw");

const { describeEndpoint } = await import(path.join(CLI_DIST, "discovery.js"));
const { bindArguments } = await import(path.join(CLI_DIST, "invoke.js"));
const { zodToJsonSchema } = await import(path.join(CLI_DIST, "schema.js"));

const PROBE_TIMEOUT_MS = 1500;
const BASE_OVERRIDE = "https://base.probe.example/root";

/** A body every envelope-checking provider reads as a success. */
const UNIVERSAL_JSON = {
  ok: true,
  success: true,
  code: 200,
  status: "ok",
  msg: "success",
  message: "success",
  id: "probe-id",
  object: "probe",
  data: {
    probe: "data",
    id: "probe-id",
    taskId: "probe-task",
    task_id: "probe-task",
    url: "https://probe.example/out.png",
  },
  result: { probe: "result", id: "probe-id" },
  results: [{ probe: "results0" }],
  choices: [
    {
      index: 0,
      message: { role: "assistant", content: "probe-content" },
      finish_reason: "stop",
    },
  ],
  usage: {
    prompt_tokens: 1,
    completion_tokens: 2,
    total_tokens: 3,
    input_tokens: 1,
    output_tokens: 2,
  },
};

const SSE_TEXT =
  'data: {"probe":"sse","n":1}\n\n' +
  'data: {"probe":"sse","n":2}\n\n' +
  "data: [DONE]\n\n";

/**
 * What a real event stream has and `SSE_TEXT` does not: named events and a
 * keep-alive comment, Windows line ends, an end without its blank line.
 */
const SSE_VARIANTS = {
  named:
    'event: message_start\ndata: {"probe":"named","n":1}\n\n' +
    ": keep-alive\n\n" +
    'event: ping\ndata: {"type":"ping"}\n\n' +
    'event: message_delta\ndata: {"probe":"named","n":2}\n\n' +
    'event: message_stop\ndata: {"probe":"named","n":3}\n\n',
  crlf: SSE_TEXT.replaceAll("\n", "\r\n"),
  open: 'data: {"probe":"open","n":1}\n\ndata: {"probe":"open","n":2}',
  // Two `data:` lines in one event, spaces around, an event without data.
  framed:
    'event: zz\ndata: {"n":1}\ndata: {"n":2}\n\n' +
    '  data:   {"n":3}  \n\n' +
    "data:\n\n" +
    'id: 7\nretry: 5\ndata:{"n":4}\n\n',
  // Data that is not JSON, and JSON that is no object.
  odd:
    'data: {"n":1}\n\ndata: not json\n\ndata: 5\n\ndata: null\n\n' +
    'data: "text"\n\ndata: true\n\ndata: [1]\n\ndata: {"n":2}\n\n',
  after: 'data: {"n":1}\n\ndata: [DONE]\n\ndata: {"n":2}\n\n',
  nothing: "",
  ...failedStreams({
    failed: { message: "probe-event-error", status_code: 429, code: 503 },
    failedDigits: { message: "probe-event-error", status_code: "429" },
    failedCode: { message: "probe-event-error", code: 503 },
    failedPlain: { message: "probe-event-error" },
    failedText: "probe-event-text",
  }),
};

/** Streams of three events, the second of which reports an error. */
function failedStreams(errors) {
  const stream = (error) =>
    [{ n: 1 }, { error }, { n: 2 }]
      .map((event) => `data: ${JSON.stringify(event)}\n\n`)
      .join("");
  return Object.fromEntries(
    Object.entries(errors).map(([name, error]) => [name, stream(error)])
  );
}

const BINARY_BYTES = Buffer.from(
  Array.from({ length: 64 }, (_, index) => (index * 5 + 3) & 0xff)
);

/** Every field an error body commonly names its message in. */
const ERROR_BODY_RICH = {
  error: {
    message: "probe-error-message",
    type: "probe_error_type",
    code: "probe_error_code",
  },
  message: "probe-top-message",
  msg: "probe-msg",
  detail: "probe-detail",
  description: "probe-description",
  error_description: "probe-error-description",
  reason: "probe-reason",
  errors: [{ message: "probe-errors0-message" }],
  code: 4001,
};

/** The words of a status line, for an answer that is not a result. */
const REASON = "Probe Reason Phrase";

function jsonResponder(status, body) {
  return {
    status,
    ...(status < 400 ? {} : { statusText: REASON }),
    headers: { "content-type": "application/json" },
    text: JSON.stringify(body),
  };
}

/** An answer cut short: it says it is JSON and is not. */
function badJsonResponder(status) {
  return {
    status,
    ...(status < 400 ? {} : { statusText: REASON }),
    headers: { "content-type": "application/json" },
    text: '{"probe": ',
  };
}

/**
 * How a failure looks when its HTTP status says 200, and the least of it
 * that still says so.
 */
const FAILURE_FORMS = {
  okcode: {
    body: { code: 4001, msg: "probe-msg", message: "probe-top-message" },
    bare: { code: 4001 },
  },
  okfalse: {
    body: { success: false, error: "probe-error-string", code: "probe_code" },
    bare: { success: false },
  },
  okerror: {
    body: {
      error: {
        message: "probe-error-message",
        code: 4001,
        type: "probe_error_type",
        status: "PROBE_STATUS",
      },
    },
    bare: { error: {} },
  },
};

/** What marks an answer as a result although it also holds a failure code. */
const PAYLOAD_SIGNS = {
  choices: [],
  candidates: [],
  output: [],
  data: [],
  content: [],
  status: "completed",
  type: "message",
};

/** Answers with the caller's key in them. */
const ECHOES = {
  success: jsonResponder(200, { probe: `zz ${PROBE_KEY} zz` }),
  failure: jsonResponder(400, {
    error: { message: `zz ${PROBE_KEY} zz`, code: "zz_code" },
    message: `zz ${PROBE_KEY} zz`,
  }),
};

/**
 * The canned answers. Each is data — status, headers and a body — so the
 * Rust test runner can replay exactly what the TypeScript function was fed.
 */
export const RESPONDERS = {
  json: jsonResponder(200, UNIVERSAL_JSON),
  sse: {
    status: 200,
    headers: { "content-type": "text/event-stream" },
    text: SSE_TEXT,
  },
  binary: {
    status: 200,
    headers: { "content-type": "application/octet-stream" },
    base64: Buffer.from(BINARY_BYTES).toString("base64"),
  },
  text: {
    status: 200,
    headers: { "content-type": "text/plain" },
    text: "probe plain text",
  },
  empty: { status: 204, headers: {} },
  okEmpty: { status: 200, headers: {} },
  array: jsonResponder(200, [{ probe: "item0" }, { probe: "item1" }]),
  err400: jsonResponder(400, ERROR_BODY_RICH),
  err401: jsonResponder(401, ERROR_BODY_RICH),
  err403: jsonResponder(403, ERROR_BODY_RICH),
  err404message: jsonResponder(404, { message: "probe-only-message" }),
  err429string: jsonResponder(429, { error: "probe-error-string" }),
  err422detailObject: jsonResponder(422, {
    detail: { message: "probe-detail-message", status: "probe-detail-status" },
  }),
  err422detailList: jsonResponder(422, {
    detail: [
      { msg: "probe-detail0-msg", loc: ["body", "field"], type: "probe_type" },
    ],
  }),
  // As FastAPI lists what is wrong with a request.
  err422detailIssues: jsonResponder(422, {
    detail: [
      { msg: "probe-issue0", loc: ["body", "size"], type: "probe_type" },
      { msg: "probe-issue1", loc: ["query", 0, "name"], type: "probe_type" },
      { msg: "probe-issue2", type: "probe_type" },
      "probe-issue3",
    ],
  }),
  // The shapes an error code comes in: text or a number, blank, flat or
  // nested, beside a status name, or inside `data`.
  err409nested: jsonResponder(409, {
    error: {
      message: "probe-error-message",
      code: 4001,
      type: "",
      status: "PROBE_STATUS",
    },
  }),
  err409both: jsonResponder(409, {
    error: {
      message: "probe-error-message",
      code: "probe_error_code",
      status: "PROBE_STATUS",
    },
  }),
  err409number: jsonResponder(409, {
    error: { message: "probe-error-message", code: 4001 },
  }),
  err409blank: jsonResponder(409, {
    error: { message: "probe-error-message", code: "", type: "" },
  }),
  err409flat: jsonResponder(409, {
    code: "probe_code",
    message: "probe-top-message",
    title: "probe-title",
    detail: "probe-detail",
    type: "probe_type",
  }),
  err409flatNumber: jsonResponder(409, {
    code: 4001,
    message: "probe-top-message",
  }),
  err409data: jsonResponder(409, {
    message: "probe-top-message",
    data: { code: "probe_reason" },
  }),
  // Two texts side by side, and bodies that are JSON but no object.
  err409strings: jsonResponder(409, {
    error: "probe-error-string",
    message: "probe-top-message",
  }),
  // Fields that are there and say nothing.
  err409blanks: jsonResponder(409, {
    error: "",
    message: "",
    msg: "",
    detail: "",
    title: "",
    description: "",
  }),
  err409blankNested: jsonResponder(409, {
    error: { message: "", code: 4001 },
    message: "probe-top-message",
  }),
  err400jsonBlank: jsonResponder(400, ""),
  err400jsonText: jsonResponder(400, "probe-json-text"),
  err400jsonNull: jsonResponder(400, null),
  err400list: jsonResponder(400, [
    { error: { message: "probe-error-message", code: 4001 } },
  ]),
  err502badJson: badJsonResponder(502),
  // What a 2xx answer says it is and what it holds, at odds.
  jsonUntyped: {
    status: 200,
    headers: { "content-type": "text/plain" },
    text: JSON.stringify(UNIVERSAL_JSON),
  },
  jsonNoType: {
    status: 200,
    headers: {},
    base64: Buffer.from(JSON.stringify(UNIVERSAL_JSON)).toString("base64"),
  },
  badJson: badJsonResponder(200),
  jsonText: jsonResponder(200, "probe-json-text"),
  jsonNull: jsonResponder(200, null),
  jsonNumber: jsonResponder(200, 7),
  jsonDataNull: jsonResponder(200, { data: null }),
  // Failures some providers answer with HTTP 200.
  okcode: jsonResponder(200, FAILURE_FORMS.okcode.body),
  okfalse: jsonResponder(200, FAILURE_FORMS.okfalse.body),
  okerror: jsonResponder(200, FAILURE_FORMS.okerror.body),
  err500text: {
    status: 500,
    statusText: REASON,
    headers: { "content-type": "text/plain" },
    text: "probe plain failure",
  },
  err503empty: { status: 503, statusText: REASON, headers: {} },
  err304: { status: 304, statusText: REASON, headers: {} },
};

const RECORDINGS_DIR = path.join(REPO, "tests/recordings");

/** How many different recorded error answers each provider is probed with. */
const MAX_RECORDED_ERRORS = 12;

function jsonOrUndefined(text) {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** The keys and value types of a JSON body: two answers alike in both teach the same. */
function jsonShape(value) {
  if (Array.isArray(value))
    return [value.length > 0 ? jsonShape(value[0]) : ""];
  if (!isRecord(value)) return value === null ? "null" : typeof value;
  return Object.fromEntries(
    Object.keys(value)
      .sort()
      .map((key) => [key, jsonShape(value[key])])
  );
}

/** An answer that reports a failure, in its status or in its JSON body. */
function isErrorAnswer(status, body) {
  if (status >= 400) return true;
  if (!isRecord(body)) return false;
  const code = body.code ?? body.status_code;
  return (
    body.success === false ||
    (typeof code === "number" && code !== 0 && code !== 200)
  );
}

function recordingFiles(directory) {
  return fs
    .readdirSync(directory, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile() && entry.name === "recording.har")
    .map((entry) => path.join(entry.parentPath, entry.name))
    .sort();
}

/**
 * The error answers `tests/recordings` holds for a provider, one per status
 * and body shape: what its API really sends, beside the made-up ones.
 */
function recordedErrors(provider) {
  const found = new Map();
  const roots = fs
    .readdirSync(RECORDINGS_DIR)
    // `google-flow_…` holds the recordings of `googleflow`.
    .filter((name) =>
      [name, name.replaceAll("-", "")]
        .map((spelling) => spelling.replace(/_\d+$/, ""))
        .includes(provider)
    )
    .sort();
  for (const file of roots.flatMap((root) =>
    recordingFiles(path.join(RECORDINGS_DIR, root))
  )) {
    for (const { response } of JSON.parse(fs.readFileSync(file, "utf8")).log
      .entries) {
      const text = response.content?.text ?? "";
      if (response.content?.encoding !== undefined || text.length > 4000) {
        continue;
      }
      const body = jsonOrUndefined(text);
      if (!isErrorAnswer(response.status, body)) continue;
      const type = response.headers.find(
        (header) => header.name.toLowerCase() === "content-type"
      );
      const key = JSON.stringify([response.status, jsonShape(body)]);
      if (found.has(key) || found.size >= MAX_RECORDED_ERRORS) continue;
      found.set(key, {
        status: response.status,
        headers: { "content-type": type?.value ?? "application/json" },
        text,
      });
    }
  }
  return [...found.values()];
}

function isPlainContainer(value) {
  if (value === null) return false;
  if (typeof value === "function") return true;
  if (typeof value !== "object") return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

const METADATA_KEYS = new Set(["schema", "example"]);

/** Every function in the provider tree, keyed by identity, with its path. */
function indexTree(root) {
  const paths = new Map();
  const seen = new Set();
  const queue = [[root, []]];
  while (queue.length > 0) {
    const [node, trail] = queue.shift();
    if (seen.has(node)) continue;
    seen.add(node);
    if (typeof node === "function" && trail.length > 0 && !paths.has(node)) {
      paths.set(node, trail.join("."));
    }
    for (const key of Object.keys(node)) {
      if (METADATA_KEYS.has(key)) continue;
      let child;
      try {
        child = node[key];
      } catch {
        continue;
      }
      if (!isPlainContainer(child)) continue;
      queue.push([child, [...trail, key]]);
    }
  }
  return paths;
}

/**
 * Every node of the provider object. A function that also sits at an earlier
 * path names it in `same`: that node is an alias, not another endpoint. So is
 * a namespace that hangs in two places; its members are listed at the first.
 */
function describeTree(root, index) {
  const lines = [];
  const seen = new Map();
  const walk = (node, trail) => {
    if (seen.has(node)) return;
    seen.set(node, trail.join("."));
    for (const key of Object.keys(node)) {
      if (METADATA_KEYS.has(key)) continue;
      let child;
      try {
        child = node[key];
      } catch {
        continue;
      }
      if (!isPlainContainer(child)) continue;
      const here = [...trail, key];
      const childKeys = Object.keys(child).filter(
        (name) => !METADATA_KEYS.has(name) && isPlainContainer(child[name])
      );
      const line = {
        path: here.join("."),
        callable: typeof child === "function",
        children: childKeys.length,
      };
      const first =
        typeof child === "function" ? index.get(child) : seen.get(child);
      if (first !== undefined && first !== line.path) line.same = first;
      lines.push(line);
      walk(child, here);
    }
  };
  walk(root, []);
  return lines;
}

function argumentSample(argument, context) {
  const at = [argument.param];
  switch (argument.type) {
    case "string":
      return sentinelString(at);
    case "number":
      context.counter += 1;
      return 40 + context.counter;
    case "boolean":
      return true;
    case "string[]":
      return [sentinelString([...at, 0]), sentinelString([...at, 1])];
    case "file":
      return new File([Buffer.from("probe file bytes")], "probe.bin", {
        type: "application/octet-stream",
      });
    default:
      return { probe: sentinelString(at) };
  }
}

/**
 * The CLI-level input for one probe: positional values by parameter name and
 * the request body, exactly what `apicity <provider> <dotPath>` would bind.
 */
function buildInput(description, mode, anyAs = "string", unionIndex = 0) {
  const shape = description.callShape;
  const context = newSampleContext(mode === "min" ? "min" : "full", unionIndex);
  context.anyAs = anyAs;
  const positional = {};
  for (const entry of shape?.positional ?? []) {
    if (mode === "min" && entry.optional) continue;
    positional[entry.param] = `pp_${entry.param}`;
  }

  let body;
  if (shape?.arguments && shape.arguments.length > 0) {
    body = {};
    for (const argument of shape.arguments) {
      if (mode === "min" && argument.optional) continue;
      body[argument.param] = argumentSample(argument, context);
    }
    for (const field of shape.fields ?? []) {
      body[field.property] = `pf_${field.property}`;
    }
    if (Object.keys(body).length === 0) body = undefined;
  } else if (shape?.body === "none") {
    body = undefined;
  } else if (description.schema !== undefined) {
    body = sampleFromSchema(description.schema, [], context);
    if (body !== null && typeof body === "object" && !Array.isArray(body)) {
      for (const field of shape?.fields ?? []) {
        if (body[field.property] === undefined) {
          body[field.property] = `pf_${field.property}`;
        }
      }
      if (mode === "full") body.zz_extra = "zz_extra_value";
    }
  } else {
    body = {};
    for (const field of shape?.fields ?? []) {
      body[field.property] = `pf_${field.property}`;
    }
    if (mode === "full") body.zz_extra = "zz_extra_value";
    if (Object.keys(body).length === 0 && mode === "min") body = undefined;
  }
  return { positional, body };
}

function exampleInput(description) {
  const example = description.example;
  if (!example || typeof example !== "object") return undefined;
  const payload = example.payload;
  if (payload === undefined) return undefined;
  const shape = description.callShape;
  const positional = {};
  for (const entry of shape?.positional ?? []) {
    positional[entry.param] = `pp_${entry.param}`;
  }
  if (shape?.body === "none" && !shape.arguments) return undefined;
  return { positional, body: structuredClone(payload) };
}

function timeout(ms) {
  let timer;
  const promise = new Promise((resolve) => {
    timer = setTimeout(() => resolve({ $timeout: true }), ms);
  });
  return { promise, cancel: () => clearTimeout(timer) };
}

async function runProbe(context, description, name, input, responderRef) {
  const { capture, fn, entry } = context;
  const inline = typeof responderRef === "object";
  const responder = inline ? responderRef : RESPONDERS[responderRef];
  const record = inline
    ? { name, response: "inline", responder }
    : { name, response: responderRef };
  let args;
  try {
    args = bindArguments({
      entry,
      shape: description.callShape,
      positional: input.positional,
      body: input.body,
    });
  } catch (error) {
    record.input = await describeValue(input);
    record.bindError = describeError(error);
    return record;
  }
  record.input = await describeValue(input);
  record.args = await describeValue(args);
  // For another run with the same input; not written to the raw file.
  Object.defineProperty(record, "liveInput", {
    value: input,
    enumerable: false,
  });

  resetDeterminism();
  capture.begin((_, index) => makeResponse(answerAt(responder, index)), 6);
  const guard = timeout(PROBE_TIMEOUT_MS);
  try {
    const call = (async () => {
      const value = await fn(...args);
      return { value: await describeValue(value) };
    })();
    const settled = await Promise.race([call, guard.promise]);
    if (settled.$timeout) record.outcome = { timeout: true };
    else record.outcome = outcomeOf(settled.value);
  } catch (error) {
    record.outcome = { ok: false, error: describeError(error) };
  } finally {
    guard.cancel();
  }
  record.requests = capture.requests().map((request) => ({ ...request }));
  return record;
}

function sameJson(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

const ENCODING_TAIL = " q&r=s/t";

// The characters JavaScript's encoders disagree on: `encodeURIComponent`
// keeps `!*'()~`, `URLSearchParams` keeps only `*` of those, `encodeURI`
// also keeps `:@,;$+`, and a provider's own encoder may keep any of them.
// The letter shows the UTF-8 bytes of a character outside ASCII.
const ENCODING_TAIL_WIDE = " :@!*'()~,;$+\u00e9";

// What would end the path, were it not encoded.
const ENCODING_TAIL_URL = "?u=v#w%41";

/** Give every string a tail that shows how a URL part is encoded. */
function withEncodingTail(value, tail, depth = 0) {
  if (typeof value === "string") {
    return /^(zz|pp|pf)_/.test(value) ? `${value}${tail}` : value;
  }
  if (depth > 0 || value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) {
    return value.map((item) => withEncodingTail(item, tail, depth + 1));
  }
  const out = {};
  for (const [key, item] of Object.entries(value)) {
    out[key] = Array.isArray(item)
      ? item.map((part) => withEncodingTail(part, tail, 1))
      : withEncodingTail(item, tail, depth);
  }
  return out;
}

function encodingInput(input, tail) {
  const positional = {};
  for (const [key, value] of Object.entries(input.positional)) {
    positional[key] = `${value}${tail}`;
  }
  return { positional, body: withEncodingTail(input.body, tail) };
}

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** Properties the language or a library asks any object for. */
const NOT_FIELDS = new Set([
  "then",
  "toJSON",
  "constructor",
  "length",
  "nodeType",
  "zz_extra",
]);

/**
 * `body`, noting every property a function asks it for and does not find.
 * A request type is not visible at run time, and an endpoint without a
 * schema (most GET lists) says nothing about its fields; reading them does.
 */
function watchedBody(body, misses) {
  return new Proxy(body, {
    get(target, key, receiver) {
      if (typeof key === "string" && !(key in target)) misses.add(key);
      return Reflect.get(target, key, receiver);
    },
    has(target, key) {
      if (typeof key === "string" && !(key in target)) misses.add(key);
      return Reflect.has(target, key);
    },
  });
}

/**
 * The fields the endpoint function reads, or its types declare, that `input`
 * does not give it.
 */
async function fieldsMissed(context, description, input) {
  const misses = new Set();
  const body = watchedBody(
    { zz_extra: "zz_extra_value", ...input.body },
    misses
  );
  resetDeterminism();
  context.capture.begin(() => makeResponse(RESPONDERS.json), 6);
  const guard = timeout(PROBE_TIMEOUT_MS);
  try {
    const args = bindArguments({
      entry: context.entry,
      shape: description.callShape,
      positional: input.positional,
      body,
    });
    await Promise.race([context.fn(...args), guard.promise]);
  } catch {
    // What it read before it failed is what matters here.
  } finally {
    guard.cancel();
  }
  const declared = Object.keys(context.typedFields ?? {});
  const given = input.body ?? {};
  return [...new Set([...misses, ...declared])].filter(
    (key) => !NOT_FIELDS.has(key) && !(key in given)
  );
}

/**
 * Values to try for a field, the likeliest first: the one its schema makes
 * when there is one, else one of each kind.
 */
function fieldCandidates(key, samples) {
  if (samples[key] !== undefined) return [samples[key]];
  const object = { probeKey: `zz_${key}_probeKey` };
  const values = [`zz_${key}`, [`zz_${key}_0`, `zz_${key}_1`], 3, true];
  // A string would be taken apart into its letters where an object is meant.
  return key === "metadata" ? [object, ...values] : [...values, object];
}

/**
 * Whether a request carries field `key` of `body` the obvious way: the whole
 * body as JSON, one form part, or one query pair, with the field's own name
 * and value.
 */
function isPlainlySent(probe, body, key) {
  const request = probe.requests?.[0];
  if (request?.body?.kind === "text") {
    return request.body.text === JSON.stringify(body);
  }
  if (request?.body?.kind === "multipart") {
    const parts = request.body.parts.filter((part) => part.name === key);
    return (
      parts.length === 1 &&
      (parts[0].file || parts[0].value === String(body[key]))
    );
  }
  const pairs = new URL(request.url).searchParams.getAll(key);
  return pairs.length === 1 && pairs[0] === String(body[key]);
}

/** An empty list or object where there is a full one. */
function emptied(value) {
  if (Array.isArray(value)) return [];
  return isRecord(value) && !value.$blob && !(value instanceof Blob)
    ? {}
    : value;
}

/** A list with a hole and items of other kinds; other values are kept. */
function holed(value) {
  return Array.isArray(value)
    ? [...value, null, { zz_c: 2 }, ["zz_d", 3], false]
    : value;
}

/** One item where a list of them belongs. */
function unlisted(value) {
  return Array.isArray(value) && value.length > 0 ? value[0] : value;
}

const isPlainValue = (value) =>
  ["string", "number", "boolean"].includes(typeof value);

/** What `odd` makes, in place of each list. */
const inPlaceOfList = (odd) => (value) =>
  Array.isArray(value) ? odd() : value;

/** What a function may not expect of a field, by the probe that gives it. */
const ODD_VALUES = {
  nulls: () => null,
  holes: holed,
  objects: (value) => (isPlainValue(value) ? { zz_a: 1 } : value),
  lists: (value) => (isPlainValue(value) ? [value, "zz_2"] : value),
  unlisted,
  listAsText: inPlaceOfList(() => "zz é"),
  listAsNumber: inPlaceOfList(() => 7),
  listAsObject: inPlaceOfList(() => ({ zz_a: 1 })),
};

/** Whether the function stumbles over the request without looking at it. */
function tripsOver(probe) {
  return isRefused(probe) && !isObjection(probe);
}

/** The falsy value like `odd`, by the probe that gives it to a field. */
function falsyLike(odd) {
  if (typeof odd === "string") return ["emptyText", ""];
  return typeof odd === "number" ? ["zero", 0] : undefined;
}

/**
 * The odd values of the probe `name` again, one field at a time. One that a
 * function trips over may still get through when it is falsy: `if (values)`.
 */
async function fieldByField(name, input, run) {
  const probes = [];
  for (const [key, value] of Object.entries(input.body)) {
    const odd = ODD_VALUES[name](value);
    if (odd === value) continue;
    const give = (label, one) =>
      run(`${label}@${key}`, { ...input, body: { ...input.body, [key]: one } });
    const probe = await give(name, odd);
    probes.push(probe);
    const falsy = tripsOver(probe) ? falsyLike(odd) : undefined;
    if (falsy !== undefined) probes.push(await give(...falsy));
  }
  return probes.filter((probe) => landed(probe) || isRefused(probe));
}

/** A falsy value of the same type, or the value itself when it has none. */
function falsyOf(value) {
  if (typeof value === "string") return "";
  if (typeof value === "number") return 0;
  return typeof value === "boolean" ? false : value;
}

/** A field no function knows, for each kind of value JSON has. */
const EVERY_KIND = {
  zz_null: null,
  zz_flag: false,
  zz_object: { zz_a: 1, zz_b: null },
  zz_list: ["zz 1", null, true, 0.5, "", { zz_c: 2 }, ["zz_d", 3]],
  zz_blank: "",
  zz_none: [],
};

/**
 * The same request said differently: its keys in the opposite order, which a
 * function that builds its body key by key does not keep; every plain value
 * falsy, which `if (req.x)` and `req.x !== undefined` treat apart; every list
 * and object empty; every odd value above; and with fields the function does
 * not know. Those that fill the URL path keep their value.
 */
function rewordedInputs(description, input) {
  if (!isRecord(input.body)) return [];
  const entries = Object.entries(input.body);
  const inPath = new Set(
    (description.callShape?.fields ?? []).map((field) => field.property)
  );
  const withBody = (pairs) => ({
    positional: input.positional,
    body: Object.fromEntries(pairs),
  });
  const each = (change) =>
    withBody(
      entries.map(([key, value]) => [
        key,
        inPath.has(key) ? value : change(value),
      ])
    );
  const reworded = [
    ["falsy", each(falsyOf)],
    ["empty", each(emptied)],
    ...Object.entries(ODD_VALUES).map(([name, odd]) => [name, each(odd)]),
    ["kinds", withBody([...entries, ...Object.entries(EVERY_KIND)])],
  ];
  if (entries.length > 1) {
    const reversed = Object.entries(reversedKeys(input.body)).map(
      ([key, value]) =>
        // Another unknown name, so that no binding can know this one.
        key === "zz_extra" ? ["zy_unknown", "zy_unknown_value"] : [key, value]
    );
    reworded.push(["reversed", withBody(reversed)]);
  }
  return reworded;
}

/** The same value with the keys of every object in it the other way round. */
function reversedKeys(value) {
  if (Array.isArray(value)) return value.map(reversedKeys);
  if (!isRecord(value) || value.$blob || value instanceof Blob) return value;
  return Object.fromEntries(
    Object.entries(value)
      .reverse()
      .map(([key, item]) => [key, reversedKeys(item)])
  );
}

/**
 * The request without each of its fields in turn, where that changes more
 * than the field itself: a default the function fills in.
 */
async function dropProbes(context, description, input) {
  const probes = [];
  if (!isRecord(input.body)) return probes;
  const whole = await runProbe(context, description, "whole", input, "json");
  for (const key of Object.keys(input.body)) {
    const body = withoutPath(input.body, [key]);
    const probe = await runProbe(
      context,
      description,
      `drop@${key}`,
      { positional: input.positional, body },
      "json"
    );
    if (isRefused(probe)) probes.push(probe);
    if (landed(probe) && !isPlainlyMissing(probe, body, key, whole)) {
      probes.push(probe);
    }
  }
  return probes;
}

/** The form a request sends and its URL, both without what goes by `key`. */
function formWithout({ url, body }, key) {
  const address = new URL(url);
  address.searchParams.delete(key);
  const parts = body.parts.filter((part) => part.name !== key);
  return JSON.stringify([address.href, parts]);
}

/** Whether a request is just what `body`, which lacks `key`, says. */
function isPlainlyMissing(probe, body, key, whole) {
  const request = probe.requests[0];
  if (request.body.kind === "text") {
    return request.body.text === JSON.stringify(body);
  }
  if (request.body.kind === "multipart") {
    const isSent =
      request.body.parts.some((part) => part.name === key) ||
      new URL(request.url).searchParams.has(key);
    const full = whole.requests?.[0];
    const isAlike =
      full?.body.kind !== "multipart" ||
      formWithout(request, key) === formWithout(full, key);
    return !isSent && isAlike;
  }
  return !new URL(request.url).searchParams.has(key);
}

function firstRequest(probe) {
  return JSON.stringify(probe.requests?.[0] ?? null);
}

/**
 * Probes for the fields an endpoint reads and `input` does not have. Each is
 * given the first value that reaches the request, then `false` in its place
 * (a flag is left out, a value is sent as text); then all of them together.
 * With `oddOnly`, fields that travel under their own name unchanged are left
 * out: the richest probe has shown those already.
 */
async function readProbes(context, description, name, input, options = {}) {
  const { oddOnly = false } = options;
  const samples = { ...context.typedFields, ...options.samples };
  const probes = [];
  const takesBody =
    description.callShape?.body !== "none" &&
    (description.callShape?.arguments ?? []).length === 0;
  if (!takesBody || (input.body !== undefined && !isRecord(input.body))) {
    return { probes };
  }
  const withFields = (fields) => ({
    positional: input.positional,
    body: { ...input.body, ...fields },
  });
  const run = (label, given) =>
    runProbe(context, description, label, given, "json");
  const without = firstRequest(await run(name, input));
  const found = {};
  for (const key of await fieldsMissed(context, description, input)) {
    for (const value of fieldCandidates(key, samples)) {
      const probe = await run(`${name}@${key}`, withFields({ [key]: value }));
      if (!landed(probe) || firstRequest(probe) === without) continue;
      const body = { ...input.body, [key]: value };
      if (oddOnly && isPlainlySent(probe, body, key)) break;
      found[key] = value;
      probes.push(probe);
      if (samples[key] !== undefined && samples[key] !== true) break;
      const off = await run(
        `${name}@${key}:false`,
        withFields({ [key]: false })
      );
      if (landed(off)) probes.push(off);
      break;
    }
  }
  if (Object.keys(found).length === 0) return { probes };
  const all = withFields(found);
  const together = await run(name, all);
  if (!landed(together)) return { probes };
  // With one field, `together` is the same probe twice.
  const rest = Object.keys(found).length === 1 ? probes.slice(1) : probes;
  return { probes: [together, ...rest], input: all };
}

function leafPaths(value, trail = [], out = []) {
  if (value === null || typeof value !== "object") {
    out.push([trail, value]);
    return out;
  }
  for (const [key, item] of Object.entries(value)) {
    leafPaths(item, [...trail, Array.isArray(value) ? Number(key) : key], out);
  }
  return out;
}

/** The body's leaves a message quotes, first quoted first: `[index, path]`. */
function quotedLeaves(body, message) {
  return leafPaths(body)
    .filter(([, leaf]) => typeof leaf === "string" && leaf.length >= 4)
    .map(([at, leaf]) => [message.indexOf(leaf), at])
    .filter(([index]) => index !== -1)
    .sort((a, b) => a[0] - b[0]);
}

/** A deep copy of `value` with the leaf at `at` removed. */
function withoutPath(value, at) {
  const copy = structuredClone(value);
  let node = copy;
  for (const key of at.slice(0, -1)) {
    if (node === null || typeof node !== "object") return copy;
    node = node[key];
  }
  if (node !== null && typeof node === "object") {
    const last = at[at.length - 1];
    if (Array.isArray(node)) node.splice(last, 1);
    else delete node[last];
  }
  return copy;
}

function landed(probe) {
  return (probe.requests?.length ?? 0) > 0;
}

/** What the plain rule for a base URL override would make of `base`'s URL. */
function urlUnder(plain, baseURL) {
  return plain.replace(BASE_OVERRIDE, baseURL.replace(/\/+$/, ""));
}

/** What the probe of an option with a line break in its text begins with. */
const BROKEN = "broken@";

/** The probe of a base URL that has a step up in its path. */
const STEPPED_BASE = "base@up";

/**
 * The same request from clients built with another option. An option that
 * changes nothing here is not kept, nor is a base URL that does what every
 * base URL does: replace the default, less its trailing slashes. Of a text
 * with a line break only the refusal is: no header can hold it. That of a
 * base URL with a step in its path is kept too.
 */
async function clientProbes(context, description, input) {
  const probes = [];
  const telling = [];
  const run = async (client) => {
    const fn = nodeAt(client.instance, description.accessPath ?? "");
    if (typeof fn !== "function") return undefined;
    const changed = { ...context, fn };
    const probe = await runProbe(
      changed,
      description,
      client.name,
      input,
      "json"
    );
    const isBroken = client.name.startsWith(BROKEN);
    const mayRefuse = isBroken || client.name === STEPPED_BASE;
    const isKept =
      (landed(probe) && !isBroken) || (mayRefuse && isRefused(probe));
    return isKept ? { ...probe, options: client.options } : undefined;
  };
  const plain = firstRequest(
    await runProbe(context, description, "plain", input, "json")
  );
  let base;
  for (const client of context.clients) {
    const probe = await run(client);
    if (probe === undefined) continue;
    if (!landed(probe)) {
      probes.push(probe);
      continue;
    }
    const [{ url }] = probe.requests;
    if (client.name === "base") base = url;
    const isUsual = client.name.startsWith("base@")
      ? base !== undefined && url === urlUnder(base, client.value)
      : firstRequest(probe) === plain;
    if (client.name === "base" || !isUsual) probes.push(probe);
    const isTelling = client.name === "base" || /^option@/.test(client.name);
    if (isTelling && firstRequest(probe) !== plain) telling.push(client);
  }
  for (const client of pairedClients(context, telling)) {
    const probe = await run(client);
    if (probe !== undefined) probes.push(probe);
  }
  return probes;
}

/**
 * Clients with two of the options that change the endpoint's request: which
 * of them counts where they are at odds.
 */
function pairedClients({ clientWith }, clients) {
  const pairs = clients.flatMap((one, index) =>
    clients.slice(index + 1).map((other) => [one, other])
  );
  return pairs.map(([one, other]) => {
    const options = { ...one.options, ...other.options };
    const short = ({ name }) => name.replace("option@", "");
    const name = `pair@${short(one)}+${short(other)}`;
    return { name, options, instance: clientWith(options) };
  });
}

/** Whether the function failed by itself, without sending anything. */
function isRefused(probe) {
  return !landed(probe) && probe.outcome?.ok === false;
}

/**
 * What an endpoint does when its client lacks an option, or has an empty
 * text for it: refuse, or send another request than usual. A client that
 * cannot be built says so itself. The `richer` inputs, by name, are tried
 * where `input` goes through: a field of theirs may need what the endpoint
 * does not.
 */
async function lackingProbes(context, description, input, richer) {
  const plain = await runProbe(context, description, "plain", input, "json");
  const probes = [];
  for (const { name, setting, instance, refused } of context.lacking ?? []) {
    if (refused !== undefined) {
      const outcome = { ok: false, error: refused, onBuild: true };
      probes.push({ ...plain, name, ...setting, requests: [], outcome });
      continue;
    }
    const fn = nodeAt(instance, description.accessPath ?? "");
    if (typeof fn !== "function") continue;
    const run = async (label, given) => ({
      ...(await runProbe(
        { ...context, fn },
        description,
        label,
        given,
        "json"
      )),
      ...setting,
    });
    const probe = await run(name, input);
    if (landed(probe) && firstRequest(probe) === firstRequest(plain)) continue;
    probes.push(probe);
    for (const [label, given] of landed(probe) ? richer : []) {
      const other = await run(`${name}:${label}`, given);
      if (label !== "full" || isRefused(other)) probes.push(other);
    }
    // Which of two things missing is noticed first.
    if (!isRefused(probe)) continue;
    for (const [label, body] of absentBodies(input)) {
      const given = { positional: input.positional, body };
      const other = await run(`${name}:${label}`, given);
      if (!other.bindError) probes.push(other);
    }
  }
  return probes;
}

/** The ways to call a function without a request, by name. */
function absentBodies(input) {
  const asNull = ["null", null];
  return input.body === undefined ? [asNull] : [["none", undefined], asNull];
}

/**
 * The same call without its request, or with `null` for it: what goes out
 * then, or the error of a function that reads its request without looking
 * whether there is one.
 */
async function bareProbes(context, description, input) {
  const probes = [];
  for (const [name, body] of absentBodies(input)) {
    const given = { positional: input.positional, body };
    const probe = await runProbe(context, description, name, given, "json");
    if (!probe.bindError) probes.push(probe);
  }
  return probes;
}

const padded = (value) => `  ${value} `;

/** The input with one of its texts, or all of them, as `change` makes it. */
function withTexts(input, change, only) {
  const apply = (fields) =>
    Object.fromEntries(
      Object.entries(fields).map(([key, value]) => [
        key,
        typeof value === "string" && [undefined, key].includes(only)
          ? change(value)
          : value,
      ])
    );
  const { positional, body } = input;
  return {
    positional: apply(positional),
    body: isRecord(body) ? apply(body) : body,
  };
}

/**
 * The same request with spaces around its texts, and one of its own for each
 * text the function sends without them.
 */
async function paddedProbes(context, description, input) {
  const run = (name, given) =>
    runProbe(context, description, name, given, "json");
  const all = await run("padded", withTexts(input, padded));
  if (all.bindError) return [];
  const plain = firstRequest(await run("plain", input));
  const texts = Object.entries({
    ...input.positional,
    ...(isRecord(input.body) ? input.body : {}),
  }).filter(([, value]) => typeof value === "string" && value !== "");
  const probes = [all];
  for (const [key] of texts) {
    const probe = await run(`pad@${key}`, withTexts(input, padded, key));
    if (!landed(probe) || firstRequest(probe) !== plain) continue;
    // A text that is not sent at all makes no difference either way.
    const longer = withTexts(input, (text) => `${text}x`, key);
    const other = await run("longer", longer);
    if (firstRequest(other) !== plain) probes.push(probe);
  }
  return probes;
}

/** A step up in a path, which `fetch` would take before it asks. */
const STEP_UP = "..";

/** Path parameters a package may refuse, and what no URL has as it is. */
const ODD_PARAMETERS = {
  empty: () => "",
  blank: () => " ",
  odd: (value) => `${value}${ENCODING_TAIL}`,
  up: () => STEP_UP,
  still: (value) => `${value}/./x`,
  coded: () => "%2E",
};

/** The same call with an odd value for each path parameter in turn. */
async function parameterProbes(context, description, input) {
  const probes = [];
  for (const [param, value] of Object.entries(input.positional)) {
    for (const [name, change] of Object.entries(ODD_PARAMETERS)) {
      const positional = { ...input.positional, [param]: change(value) };
      const probe = await runProbe(
        context,
        description,
        `path@${param}=${name}`,
        { ...input, positional },
        "json"
      );
      if (!probe.bindError) probes.push(probe);
    }
  }
  return probes;
}

/** The path of the first request a probe sent, as it was written. */
function pathOf(probe) {
  const url = probe.requests?.[0]?.url ?? "";
  return url.replace(/^\w+:\/\/[^/]*/, "").replace(/[?#].*$/s, "");
}

/** The same request with a step up for each text of its body in the path. */
async function steppedProbes(context, description, input) {
  if (!isRecord(input.body)) return [];
  const run = (name, given) =>
    runProbe(context, description, name, given, "json");
  const path = pathOf(await run("plain", input));
  const isInPath = ([, value]) =>
    typeof value === "string" &&
    value !== "" &&
    [value, encodeURIComponent(value)].some((text) => path.includes(text));
  const probes = [];
  for (const [key] of Object.entries(input.body).filter(isInPath)) {
    const body = { ...input.body, [key]: STEP_UP };
    probes.push(await run(`up@${key}`, { ...input, body }));
  }
  return probes;
}

/** Whether a refusal is a package's own, not code of it tripping over. */
function isObjection({ outcome }) {
  const { name, message } = outcome.error;
  return !`${name}: ${message}`.includes("TypeError: ");
}

/**
 * Generated requests for an endpoint with a schema: some it accepts, and for
 * a package that holds a request against it before sending, some it rejects.
 * A package that sends one of those does not look.
 */
async function checkedProbes(context, description, input) {
  const requests = context.check?.requests ?? [];
  const run = async (name, given) => {
    const { positional } = input;
    const request = { positional, body: revive(given) };
    return runProbe(context, description, name, request, "json");
  };
  const all = async (kind, name) => {
    const probes = [];
    const given = requests.flatMap((sorted) => sorted[kind]);
    for (const [index, body] of given.entries()) {
      probes.push(await run(`${name}@${index}`, body));
    }
    return probes.filter((probe) => !probe.bindError);
  };
  const rejected = await all("rejected", "invalid");
  const isChecked = rejected.every(
    (probe) => isRefused(probe) && isObjection(probe)
  );
  return [...(isChecked ? rejected : []), ...(await all("accepted", "valid"))];
}

/** Whether a schema says "or something JSON Schema cannot name" anywhere. */
function allowsFile(schema) {
  if (schema === null || typeof schema !== "object") return false;
  const isUntyped = (option) => Object.keys(option ?? {}).length === 0;
  if (Array.isArray(schema.anyOf) && schema.anyOf.some(isUntyped)) return true;
  return Object.values(schema).some(allowsFile);
}

/**
 * The same request in its other spellings: a file where the schema takes a
 * string or a file, and the second branch of every union.
 */
async function variantProbes(context, description, seen) {
  const wanted = [["alt", "full", "string", 1]];
  if (allowsFile(description.schema)) {
    wanted.push(["blob", "full", "blob", 0], ["blob.min", "min", "blob", 0]);
  }
  const probes = [];
  for (const [name, mode, anyAs, union] of wanted) {
    const input = buildInput(description, mode, anyAs, union);
    const key = JSON.stringify(await describeValue(input));
    if (seen.has(key)) continue;
    seen.add(key);
    const probe = await runProbe(context, description, name, input, "json");
    if (!landed(probe)) continue;
    // JSON has no files: `{}` is what is left of one.
    if (anyAs === "blob" && !carriesFile(probe)) continue;
    probes.push(probe);
  }
  return probes;
}

/** Whether a file of the input is in what was sent, as bytes or as base64. */
function carriesFile(probe) {
  const { body } = probe.requests[0];
  if (body.kind !== "text") return body.kind !== "none";
  const files = JSON.stringify(probe.input).matchAll(/"base64":"([^"]+)"/g);
  return [...files].some(([, base64]) => body.text.includes(base64));
}

async function probeEndpoint(provider, description) {
  const probes = [];
  if (description.method === "WS") return probes;
  const typedFields = provider.types.fieldsAt(description.accessPath ?? "");
  const context = { ...provider, typedFields };
  const { entry } = context;

  const inputs = ownInputs(entry.provider, entry.method, entry.dotPath);
  const addInputs = (anyAs, suffix) => {
    const full = buildInput(description, "full", anyAs);
    inputs.push([`full${suffix}`, full]);
    inputs.push([`min${suffix}`, buildInput(description, "min", anyAs)]);
  };
  addInputs("string", "");
  const example = exampleInput(description);
  if (example) inputs.push(["example", example]);

  let best;
  const seen = new Set();
  const runPrimary = async (name, input) => {
    const key = JSON.stringify(await describeValue(input));
    if (seen.has(key)) return undefined;
    seen.add(key);
    const probe = await runProbe(context, description, name, input, "json");
    probes.push(probe);
    const replaces = name.startsWith("min") && !best?.[0].startsWith("own@");
    if (landed(probe) && (best === undefined || replaces)) {
      best = [name, input];
    }
    return probe;
  };
  for (const [name, input] of inputs) await runPrimary(name, input);

  // An upload endpoint refuses a string where it wants a file: try again
  // with every untyped leaf as a small file.
  if (!probes.some((probe) => probe.name.startsWith("full") && landed(probe))) {
    await runPrimary("full@file", buildInput(description, "full", "file"));
    await runPrimary("min@file", buildInput(description, "min", "file"));
  }
  if (best === undefined) return probes;
  probes.push(...(await variantProbes(context, description, seen)));

  const [bestName, bestInput] = best;
  const fullEntry = inputs.find(([name]) => name === "full");
  const fullLanded =
    fullEntry !== undefined &&
    probes.some((probe) => probe.name === "full" && landed(probe));
  let encodingBase = fullLanded ? fullEntry[1] : bestInput;
  // The fields nothing declares, with every path parameter and again without
  // the optional ones: a list endpoint reads them only when no id was given.
  const read = await readProbes(context, description, "read", encodingBase);
  probes.push(...read.probes);
  const optional = (description.callShape?.positional ?? []).some(
    (entry) => entry.optional
  );
  const bare =
    bestInput !== encodingBase
      ? await readProbes(context, description, "read.min", bestInput, {
          oddOnly: !optional,
          samples: isRecord(fullEntry?.[1].body) ? fullEntry[1].body : {},
        })
      : { probes: [] };
  probes.push(...bare.probes);
  encodingBase =
    read.input ?? (optional ? bare.input : undefined) ?? encodingBase;
  probes.push(...(await dropProbes(context, description, encodingBase)));
  for (const [name, input] of [
    ...rewordedInputs(description, encodingBase),
    ...extraInputs(entry.provider, entry.method, entry.dotPath, bestInput),
  ]) {
    const probe = await runProbe(context, description, name, input, "json");
    if (landed(probe) || isRefused(probe)) probes.push(probe);
    if (tripsOver(probe) && name in ODD_VALUES) {
      const run = (label, one) =>
        runProbe(context, description, label, one, "json");
      const known = new Set(probes.map((one) => one.name));
      const found = await fieldByField(name, encodingBase, run);
      probes.push(...found.filter((one) => !known.has(one.name)));
    }
  }
  const tails = [
    ["enc", ENCODING_TAIL],
    ["enc2", ENCODING_TAIL_WIDE],
    ["enc3", ENCODING_TAIL_URL],
  ];
  // An id that may be left out has its own way into the URL.
  const encoded = [["", encodingBase]];
  if (optional && fullEntry) encoded.push(["@id", fullEntry[1]]);
  for (const [suffix, input] of encoded) {
    for (const [name, tail] of tails) {
      const odd = encodingInput(input, tail);
      probes.push(
        await runProbe(context, description, `${name}${suffix}`, odd, "json")
      );
    }
  }
  probes.push(...(await clientProbes(context, description, bestInput)));
  probes.push(...(await bareProbes(context, description, bestInput)));
  probes.push(...(await parameterProbes(context, description, bestInput)));
  probes.push(...(await steppedProbes(context, description, encodingBase)));
  probes.push(...(await paddedProbes(context, description, encodingBase)));
  probes.push(...(await checkedProbes(context, description, bestInput)));
  const richer = lackingInputs(entry.provider, entry.method, entry.dotPath);
  if (fullLanded && bestName !== "full") richer.push(fullEntry);
  probes.push(
    ...(await lackingProbes(context, description, bestInput, richer))
  );

  for (const responder of Object.keys(RESPONDERS)) {
    if (responder === "json") continue;
    probes.push(
      await runProbe(
        context,
        description,
        `${bestName}:${responder}`,
        bestInput,
        responder
      )
    );
  }
  // A server that repeats the caller's key: some packages take it out.
  for (const [name, responder] of Object.entries(ECHOES)) {
    probes.push(
      await runProbe(context, description, `echo@${name}`, bestInput, responder)
    );
  }
  // Where a failure inside HTTP 200 is raised: what it needs, and what
  // makes the answer a result after all.
  for (const [form, { body, bare }] of Object.entries(FAILURE_FORMS)) {
    const raised = probes.find((probe) => probe.name === `${bestName}:${form}`);
    if (raised?.outcome?.ok !== false) continue;
    const variants = [
      ["bare", bare],
      ...Object.entries(PAYLOAD_SIGNS).map(([key, value]) => [
        key,
        { ...body, [key]: value },
      ]),
    ];
    for (const [variant, answer] of variants) {
      probes.push(
        await runProbe(
          context,
          description,
          `${bestName}:${form}+${variant}`,
          bestInput,
          jsonResponder(200, answer)
        )
      );
    }
  }
  for (const [name, inputName, responder] of extraAnswers(
    entry.provider,
    entry.method,
    entry.dotPath
  )) {
    const isInput = typeof inputName === "object";
    const other = isInput
      ? ["given", inputName]
      : inputs.find(([own]) => own === `own@${inputName}`);
    const [usedName, usedInput] = other ?? [bestName, bestInput];
    probes.push(
      await runProbe(
        context,
        description,
        `${usedName}:answer@${name}`,
        usedInput,
        responder
      )
    );
  }
  for (const [index, responder] of context.recordedErrors.entries()) {
    probes.push(
      await runProbe(
        context,
        description,
        `${bestName}:recorded${index}`,
        bestInput,
        responder
      )
    );
  }
  // Which field an error message is read from, in the order the provider
  // tries them: answer with every candidate, then take the winner away.
  let chainBody = structuredClone(ERROR_BODY_RICH);
  for (let step = 0; step < 24; step++) {
    const probe = await runProbe(
      context,
      description,
      `${bestName}:errchain${step}`,
      bestInput,
      jsonResponder(400, chainBody)
    );
    probes.push(probe);
    const message = probe.outcome?.error?.message;
    if (typeof message !== "string") break;
    // The whole body quoted back: no single field was read.
    if (message.includes(JSON.stringify(chainBody).slice(0, 24))) break;
    const hits = quotedLeaves(chainBody, message);
    if (hits.length > 0) {
      probe.quoted = hits[0][1];
      chainBody = withoutPath(chainBody, hits[0][1]);
      continue;
    }
    // `String(body.error)` on an object reads "[object Object]": the field
    // is used whatever it holds. Take the first object-valued field away.
    const coerced = message.includes("[object Object]")
      ? Object.keys(chainBody).find(
          (key) => chainBody[key] !== null && typeof chainBody[key] === "object"
        )
      : undefined;
    if (coerced !== undefined) {
      probe.coerced = coerced;
      chainBody = withoutPath(chainBody, [coerced]);
      continue;
    }
    // No field was quoted: take the remaining ones away one at a time, so a
    // field whose mere presence changes the error can be told apart.
    const remaining = Object.keys(chainBody);
    if (remaining.length === 0) break;
    probe.dropped = remaining[0];
    chainBody = withoutPath(chainBody, [remaining[0]]);
  }
  // A streaming request against an event stream, when the request can ask
  // for one: `stream: true` flips most chat endpoints to an async iterable.
  const richest = fullEntry?.[1];
  if (
    bestName !== "full" &&
    richest?.body &&
    typeof richest.body === "object" &&
    richest.body.stream === true
  ) {
    probes.push(
      await runProbe(context, description, "full:sse", richest, "sse")
    );
    probes.push(
      ...(await streamProbes(context, description, "full", richest, probes))
    );
  }
  probes.push(
    ...(await streamProbes(context, description, bestName, bestInput, probes))
  );
  return probes;
}

/** The other event streams, for an input whose first one was streamed. */
async function streamProbes(context, description, name, input, probes) {
  const first = probes.find((probe) => probe.name === `${name}:sse`);
  if (!Array.isArray(first?.outcome?.value?.$asyncIterable)) return [];
  const streamed = [];
  for (const [variant, text] of Object.entries(SSE_VARIANTS)) {
    const responder = {
      status: 200,
      headers: { "content-type": "text/event-stream" },
      text,
    };
    streamed.push(
      await runProbe(
        context,
        description,
        `${name}:sse+${variant}`,
        input,
        responder
      )
    );
  }
  return streamed;
}

/** `path` once for each `stream` segment, with that segment removed. */
function withoutOneStream(path) {
  const segments = path.split(".");
  return segments.flatMap((segment, at) =>
    segment === "stream" ? [segments.toSpliced(at, 1).join(".")] : []
  );
}

/** An access path without the HTTP method some providers start it with. */
function withoutMethodRoot(accessPath) {
  return accessPath.replace(/^(get|post|put|patch|delete)\./, "");
}

/**
 * The streaming functions the catalog has no row for, each with the endpoint
 * it streams: `post.stream.v1.messages` beside `post.v1.messages`.
 */
function streamFunctions(instance, index, endpoints) {
  const byAccessPath = new Map(
    endpoints.map((endpoint) => [endpoint.accessPath, endpoint])
  );
  // A sibling may be known by another of its paths, or by its dot path.
  const endpointAt = (at) =>
    byAccessPath.get(index.get(nodeAt(instance, at))) ??
    endpoints.find((endpoint) => endpoint.dotPath === withoutMethodRoot(at));
  const dotPaths = new Set(endpoints.map((endpoint) => endpoint.dotPath));
  return [...index].flatMap(([fn, accessPath]) => {
    const dotPath = withoutMethodRoot(accessPath);
    if (byAccessPath.has(accessPath) || dotPaths.has(dotPath)) return [];
    const sibling = withoutOneStream(accessPath)
      .map(endpointAt)
      .find((endpoint) => endpoint !== undefined);
    return sibling ? [{ fn, accessPath, dotPath, sibling }] : [];
  });
}

/** The other functions the catalog has no row for, as `unlisted.mjs` has them. */
function unlistedFunctions(provider, instance) {
  return unlistedOf(provider).map((described) => {
    const { dotPath, accessPath = dotPath } = described;
    const fn = nodeAt(instance, accessPath);
    const { schema } = fn;
    const sibling = {
      ...described,
      ...(schema !== undefined && { schema: zodToJsonSchema(schema) }),
    };
    return { fn, accessPath, dotPath, sibling };
  });
}

/** Requests that show what a function does that sends nothing. */
function localInputs(description) {
  const full = buildInput(description, "full", "string");
  const min = buildInput(description, "min", "string");
  const withBody = (body) => ({ positional: {}, body });
  const inputs = [
    ["full", full],
    ["min", min],
    ["noRequest", withBody(undefined)],
    ["null", withBody(null)],
    ["enc", encodingInput(full, ENCODING_TAIL)],
    ["enc2", encodingInput(full, ENCODING_TAIL_WIDE)],
    ["enc3", encodingInput(full, ENCODING_TAIL_URL)],
  ];
  for (const [key, value] of Object.entries(full.body)) {
    inputs.push([`drop@${key}`, withBody(withoutPath(full.body, [key]))]);
    const odd = Object.entries({ with: () => value, falsy: falsyOf })
      .concat(Object.entries(ODD_VALUES))
      .map(([name, make]) => [`${name}@${key}`, make(value)]);
    for (const [name, one] of odd) {
      inputs.push([name, withBody({ ...min.body, [key]: one })]);
    }
  }
  return inputs;
}

/** The probes of a function that sends nothing, from every client too. */
async function localProbes(context, description) {
  const { provider, method, dotPath } = context.entry;
  const [full, min] = localInputs(description);
  const own = extraInputs(provider, method, dotPath, min[1]);
  const probes = [];
  for (const [name, input] of [...localInputs(description), ...own]) {
    probes.push(await runProbe(context, description, name, input, "json"));
  }
  for (const { name, instance, options } of context.clients) {
    const fn = nodeAt(instance, description.accessPath);
    const changed = { ...context, fn };
    const probe = await runProbe(changed, description, name, full[1], "json");
    probes.push({ ...probe, options });
  }
  return probes;
}

/** Extract a function without a row as an endpoint of its own. */
async function extractFunction(found, context, checkOf) {
  const { fn, accessPath, dotPath, sibling } = found;
  const record = { ...sibling, dotPath, accessPath };
  for (const key of ["probes", "resolvedVia", "checked", "verdicts"]) {
    delete record[key];
  }
  const entry = { ...sibling, dotPath };
  const check = checkOf(`${entry.method} ${dotPath}`, fn);
  const sendsNothing = sibling.isLocal || sibling.onlyRefuses;
  const probe = sendsNothing ? localProbes : probeEndpoint;
  record.probes = await probe({ ...context, fn, entry, check }, record);
  await addVerdicts(record, check, entry.gate === "sdk");
  // A streaming function may have a URL of its own.
  const sent = record.probes.find((probe) => probe.requests?.length === 1);
  if (sent && record.pathParams.length === 0) {
    record.fullUrl = sent.requests[0].url.split("?")[0];
  }
  return record;
}

/** Whether `fn` sends what `endpoint` sent, given the same input. */
async function sendsTheSame(fn, endpoint, capture) {
  const sent = endpoint.probes?.find(
    (probe) => probe.outcome?.ok && probe.requests?.length === 1
  );
  if (!sent) return false;
  const again = await runProbe(
    { capture, fn, entry: endpoint },
    endpoint,
    sent.name,
    sent.liveInput,
    sent.response
  );
  return sameJson(again.requests, sent.requests);
}

/**
 * Note on the tree which functions are an older spelling of an endpoint:
 * another function object at the endpoint's own dot path, sending the same
 * request for the same input.
 */
async function markTwins(tree, instance, endpoints, capture) {
  const known = new Set(endpoints.map((endpoint) => endpoint.accessPath));
  for (const line of tree) {
    if (!line.callable || line.same !== undefined || known.has(line.path)) {
      continue;
    }
    const twins = endpoints.filter(
      (endpoint) =>
        endpoint.accessPath &&
        endpoint.dotPath === withoutMethodRoot(line.path) &&
        (line.path === endpoint.dotPath ||
          line.path.startsWith(`${endpoint.method.toLowerCase()}.`))
    );
    const fn = nodeAt(instance, line.path);
    for (const twin of twins) {
      if (line.same === undefined && (await sendsTheSame(fn, twin, capture))) {
        line.same = twin.accessPath;
      }
    }
  }
}

/** The names of options that hold a URL. */
const IS_URL = /(baseurl|endpoint)$/i;

/** A value for client option `option` that shows where it goes. */
function optionValue(option, type) {
  if (type === "boolean") return true;
  // sign.ts takes nothing but 32 bytes in hexadecimal digits.
  if (option === "clobBuilderCode") return `0x${"5A".repeat(32)}`;
  if (type === "string[]") return [`zz_opt_${option}_0`, `zz_opt_${option}_1`];
  return IS_URL.test(option)
    ? `https://${option.toLowerCase()}.example/zz`
    : `zz_opt_${option}`;
}

/** A key with characters in it that a URL cannot hold as they are. */
const ODD_KEY = "zz:key/1+2=3&4@5 6%7";

/** The base URLs a client is given, by the names of their probes. */
function baseURLs(templates) {
  const urls = [
    ["base", BASE_OVERRIDE],
    ["base@slash", `${BASE_OVERRIDE}/`],
    ["base@v1", `${BASE_OVERRIDE}/v1`],
    [STEPPED_BASE, `${BASE_OVERRIDE}/a/${STEP_UP}/b`],
  ];
  // telegram.ts: a base URL may have a place for the token as well.
  const name = /\{(token|apiKey)\}/.exec(templates[0])?.[0];
  if (name === undefined) return urls;
  return [...urls, ["base@filled", `${BASE_OVERRIDE}/${name}/${name}`]];
}

/**
 * Clients that differ from the plain one in a single option: the base URL,
 * as `--base-url` sets it and in spellings providers treat apart, the key,
 * then every other option the factory declares.
 */
function otherClients(factory, options, { declared, optionKey, templates }) {
  const baseOption = "baseUrl" in declared ? "baseUrl" : "baseURL";
  const known = new Set([...Object.keys(options), baseOption]);
  const wanted = [
    ...baseURLs(templates).map(([name, url]) => [name, baseOption, url]),
    ...(optionKey in options ? [["key@odd", optionKey, ODD_KEY]] : []),
    ...Object.entries(declared)
      .filter(([option]) => !known.has(option))
      .map(([option, type]) => [
        `option@${option}`,
        option,
        optionValue(option, type),
      ]),
    ...Object.entries(declared)
      .filter(([option, type]) => type === "string" && !IS_URL.test(option))
      .map(([option]) => [`${BROKEN}${option}`, option, "zz:text\nzz:line"]),
  ];
  return wanted.flatMap(([name, option, value]) => {
    const own = { [option]: value };
    try {
      const instance = factory({ ...options, ...own });
      return [{ name, value, options: own, instance }];
    } catch {
      return [];
    }
  });
}

/** A base URL that is no URL. */
const NO_URL = "zz no url";

/** Timeouts a package may refuse when its client is made. */
const ODD_TIMEOUTS = [0, -1, 1.5];

/**
 * Clients built without one of the options the plain client has, or with an
 * empty text for it, one whose base URL is no URL, and those that cannot be
 * built with an odd timeout. `setting` is how a vector says so.
 */
function lackingClients(factory, options, declared) {
  const names = Object.keys(options).filter((option) => option !== "fetch");
  const baseOption = "baseUrl" in declared ? "baseUrl" : "baseURL";
  const build = (name, setting, given) => {
    try {
      return { name, setting, instance: factory(given) };
    } catch (error) {
      return { name, setting, refused: describeError(error) };
    }
  };
  const lacking = names.flatMap((option) => {
    const { [option]: value, ...rest } = options;
    const without = build(`without@${option}`, { without: [option] }, rest);
    if (typeof value !== "string") return [without];
    const blank = { [option]: "" };
    const given = { ...options, ...blank };
    return [without, build(`blank@${option}`, { options: blank }, given)];
  });
  const lost = { [baseOption]: NO_URL };
  const given = { ...options, ...lost };
  const timed = ODD_TIMEOUTS.map((timeout) => {
    const own = { timeout };
    return build(
      `timeout@${timeout}`,
      { options: own },
      { ...options, ...own }
    );
  });
  return [
    ...lacking,
    build(`lost@${baseOption}`, { options: lost }, given),
    ...timed.filter(({ refused }) => refused !== undefined),
  ];
}

/** The probes of an endpoint whose client needs options of its own. */
async function probeWithOptions(shared, record, { factory, options, own }) {
  const instance = factory({ ...options, ...own });
  const clients = otherClients(factory, { ...options, ...own }, shared.house);
  const probes = await probeEndpoint(
    {
      ...shared,
      lacking: lackingClients(
        factory,
        { ...options, ...own },
        shared.types.options
      ).map((client) => ({
        ...client,
        setting: {
          ...client.setting,
          options: { ...own, ...client.setting.options },
        },
      })),
      clients: clients.map((client) => ({
        ...client,
        options: { ...own, ...client.options },
      })),
      clientWith: (more) => factory({ ...options, ...own, ...more }),
      fn: nodeAt(instance, record.accessPath),
    },
    record
  );
  return probes.map((probe) => ({ ...probe, options: probe.options ?? own }));
}

/** Note what the package's schema says about each request, when it asks. */
async function addVerdicts(record, check, isGated) {
  const isChecked = record.probes.some(({ name }) => /^invalid@/.test(name));
  if (!isChecked) return;
  record.checked = check.byModel ? "byModel" : "schema";
  record.verdicts = await verdictsOf(check, record.probes, isGated);
}

/** The client `factory` makes of `options`, or `undefined` if it refuses. */
function clientOf(factory, options) {
  try {
    return factory(options);
  } catch {
    return undefined;
  }
}

/**
 * Whether the package takes its key from the environment when it is given
 * none: the first refusal for want of a key is gone once the variable is set.
 */
async function readsEnvironment({ envVar, optionKey }, factory, shared, calls) {
  const refused = calls.find(({ probes }) =>
    probes.some((probe) => probe.name === `without@${optionKey}`)
  );
  if (!envVar || refused === undefined) return undefined;
  const keyless = { ...shared.options };
  delete keyless[optionKey];
  process.env[envVar] = PROBE_KEY;
  try {
    const client = clientOf(factory, keyless);
    if (client === undefined) return undefined;
    const fn = nodeAt(client, refused.record.accessPath);
    const [{ input }] = refused.probes.filter(landed);
    const given = {
      positional: input.positional,
      body: valueFrom(input.body),
    };
    const probe = await runProbe(
      { ...shared, entry: refused.entry, fn },
      refused.record,
      "environment",
      given,
      "json"
    );
    const sent = JSON.stringify(probe.requests ?? []);
    return landed(probe) && sent.includes(PROBE_KEY) ? true : undefined;
  } finally {
    delete process.env[envVar];
  }
}

async function extractProvider(name, spec, catalog) {
  const rows = catalog.filter((entry) => entry.provider === name);
  const factory = await loadFactory(spec);
  const capture = createCapture();
  const options = { ...probeOptions(name, spec), fetch: capture.fetch };
  const realFetch = globalThis.fetch;
  globalThis.fetch = capture.fetch;

  let instance;
  try {
    instance = factory(options);
  } catch (error) {
    globalThis.fetch = realFetch;
    throw new Error(`${name}: factory threw: ${error?.message ?? error}`);
  }
  const index = indexTree(instance);
  const endpoints = [];
  const loadProvider = async () => instance;
  const types = declaredTypes(declarationsOf(spec), spec.factoryName);
  const house = {
    declared: types.options,
    optionKey: spec.optionKey,
    templates: rows.map(({ fullUrl }) => fullUrl),
  };
  const shared = {
    capture,
    options,
    types,
    house,
    recordedErrors: recordedErrors(name),
    clients: otherClients(factory, options, house),
    clientWith: (more) => factory({ ...options, ...more }),
    lacking: lackingClients(factory, options, types.options),
  };
  const checkOf = await schemaChecks(name, spec);
  const calls = [];
  for (const entry of rows) {
    const description = await describeEndpoint(name, entry.dotPath, {
      method: entry.method,
      env: NO_HOME,
      loadProvider,
    });
    delete description.configured;
    if (isUnsaidDelete(entry)) description.unsaidDelete = true;
    const resolution = functionOf(instance, entry, catalog);
    const record = { ...description };
    if (resolution.fn === null) {
      record.unresolved = resolution.reason;
      endpoints.push(record);
      continue;
    }
    record.accessPath = index.get(resolution.fn) ?? null;
    record.resolvedVia = resolution.via;
    const own = clientOptions(name, entry.method, entry.dotPath);
    const check = checkOf(`${entry.method} ${entry.dotPath}`, resolution.fn);
    const context = { ...shared, entry, check, fn: resolution.fn };
    record.probes = own
      ? await probeWithOptions(context, record, { factory, options, own })
      : await probeEndpoint(context, record);
    await addVerdicts(record, check, entry.gate === "sdk");
    endpoints.push(record);
    calls.push({ record, entry, probes: record.probes });
  }

  const functions = [];
  const unlisted = [
    ...streamFunctions(instance, index, endpoints),
    ...unlistedFunctions(name, instance),
  ];
  for (const found of unlisted) {
    functions.push(await extractFunction(found, shared, checkOf));
  }
  const tree = describeTree(instance, index);
  await markTwins(tree, instance, [...endpoints, ...functions], capture);
  const readsEnv = await readsEnvironment(spec, factory, shared, calls);

  globalThis.fetch = realFetch;
  return {
    provider: name,
    spec: {
      ...spec,
      credentialOptional: isCredentialOptional(name),
    },
    probeOptions: probeOptions(name, spec),
    headerNames: capture.headerNames(),
    readsEnv,
    baseOverride: BASE_OVERRIDE,
    fixedNowMs: FIXED_NOW_MS,
    tree,
    endpoints,
    ...(functions.length > 0 ? { functions } : {}),
  };
}

async function main() {
  const wanted = process.argv.slice(2);
  installDeterminism();
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const catalog = await loadCatalog();
  const names = Object.keys(PROVIDERS).filter(
    (name) => wanted.length === 0 || wanted.includes(name)
  );
  fs.writeFileSync(
    path.join(OUT_DIR, "_responders.json"),
    `${JSON.stringify(RESPONDERS, null, 1)}\n`
  );
  let failed = 0;
  for (const name of names) {
    const started = performance.now();
    try {
      const result = await extractProvider(name, PROVIDERS[name], catalog);
      fs.writeFileSync(
        path.join(OUT_DIR, `${name}.json`),
        `${JSON.stringify(result, null, 1)}\n`
      );
      const probes = result.endpoints.reduce(
        (total, endpoint) => total + (endpoint.probes?.length ?? 0),
        0
      );
      const unresolved = result.endpoints.filter((e) => e.unresolved).length;
      console.error(
        `${name}: ${result.endpoints.length} endpoints, ${probes} probes, ` +
          `${unresolved} unresolved, ${Math.round(performance.now() - started)} ms`
      );
    } catch (error) {
      // Its old file would pass for a new one.
      fs.rmSync(path.join(OUT_DIR, `${name}.json`), { force: true });
      console.error(`${name}: FAILED ${error?.stack ?? error}`);
      failed += 1;
    }
  }
  if (failed > 0) console.error(`${failed} providers FAILED`);
  // Probes leave provider timers behind; the answers are already on disk.
  process.exit(failed > 0 ? 1 : 0);
}

await main();
