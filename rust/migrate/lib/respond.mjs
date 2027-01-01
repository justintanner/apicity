// Learn how each endpoint reads its answer from what the TypeScript function
// returned or threw for every canned answer (see RESPONDERS in extract.mjs).
//
// The result is a `response` rule per endpoint and a list of error profiles
// per provider, read by `response.rs` and `faults.rs` of `apicity-core`. What
// a package makes of an answer that is no success is code of its own, which
// `failures.mjs` carries over; a profile only names it, and words a success
// that cannot be read. Nothing here is trusted: the Rust test runner replays
// every answer and compares.
import {
  errorFields,
  responderBytes,
  responderText,
  sameJson,
  sha256Hex,
} from "./answers.mjs";

/** What V8 says when `JSON.parse` meets this text. */
function parseMessage(text) {
  try {
    JSON.parse(text);
    return undefined;
  } catch (error) {
    return error.message;
  }
}

function bodyMode(error, responder) {
  if (!("body" in error)) return "absent";
  if (error.body === null) return "null";
  const text = responderText(responder);
  if (typeof error.body === "string" && error.body === text) return "text";
  try {
    if (sameJson(error.body, JSON.parse(text))) return "json";
  } catch {
    // Not JSON: fall through.
  }
  return undefined;
}

/**
 * One error as a record: the message as a template, the status when it is
 * not the answer's own, what `body` holds and the properties only some errors
 * have. `places` has what goes into the template, by the text it stands for.
 */
function recordOf({ error }, responder, places) {
  const message = places
    .filter(([told]) => told !== undefined && told !== "")
    .reduce(
      (text, [told, place]) => text.replaceAll(told, () => place),
      error.message
    )
    .replaceAll(new RegExp(`\\b${responder.status}\\b`, "g"), "{status}");
  const record = { message };
  if (error.status === undefined) record.bare = true;
  else if (error.status !== responder.status) record.status = error.status;
  const mode = bodyMode(error, responder);
  if (mode !== undefined && mode !== "absent") record.body = mode;
  const set = errorFields(error).map((name) => [name, error[name]]);
  if (set.length > 0) record.set = Object.fromEntries(set);
  return record;
}

function probeNamed(endpoint, name) {
  return (endpoint.probes ?? []).find((probe) => probe.name === name);
}

function bestNameOf(endpoint) {
  const marker = (endpoint.probes ?? []).find((probe) =>
    probe.name.endsWith(":text")
  );
  return marker ? marker.name.slice(0, -":text".length) : undefined;
}

function isSingle(probe) {
  return probe !== undefined && (probe.requests?.length ?? 0) === 1;
}

function okMode(outcome, responder) {
  if (!outcome?.ok) return undefined;
  const value = outcome.value;
  const text = responderText(responder);
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = undefined;
  }
  if (parsed !== undefined && sameJson(value, parsed)) return { ok: "json" };
  if (parsed !== undefined && parsed !== null && typeof parsed === "object") {
    for (const key of Object.keys(parsed)) {
      if (sameJson(value, parsed[key])) return { ok: "json", unwrap: [key] };
    }
  }
  if (typeof value === "string" && value === text) return { ok: "text" };
  if (typeof value === "string" && value !== "" && value === text.trim()) {
    return { ok: "text", trim: true };
  }
  if (value !== null && typeof value === "object") {
    if (value.$undefined === true) return { ok: "void" };
    if (value.$response) return { ok: "bytes", as: "Response" };
    const bytes = value.$bytes ?? value.$blob ?? value.$stream;
    if (bytes && bytes.sha256 === sha256Hex(responderBytes(responder))) {
      return { ok: "bytes", as: bytes.as ?? (value.$blob ? "Blob" : "Stream") };
    }
    if (Array.isArray(value.$asyncIterable)) return { ok: "sse" };
  }
  return undefined;
}

/** How the items of the canned event stream came out, or `undefined`. */
function streamSpecOf(outcome, base) {
  const items = outcome?.value?.$asyncIterable;
  if (!outcome?.ok || !Array.isArray(items) || outcome.value.$error) {
    return undefined;
  }
  const json = [
    { probe: "sse", n: 1 },
    { probe: "sse", n: 2 },
  ];
  const raw = ['{"probe":"sse","n":1}', '{"probe":"sse","n":2}'];
  if (sameJson(items, json)) return { ...base, data: "json", done: "[DONE]" };
  if (sameJson(items, [...json, "[DONE]"])) {
    return { ...base, data: "json", done: "[DONE]", keepDone: true };
  }
  if (sameJson(items, raw)) return { ...base, data: "raw", done: "[DONE]" };
  if (sameJson(items, [...raw, "[DONE]"])) return { ...base, data: "raw" };
  if (items.length === 3 && sameJson(items.slice(0, 2), json)) {
    return { ...base, data: "json", done: "[DONE]", doneItem: items[2] };
  }
  return undefined;
}

/** The event that ends the stream unread: `message_stop` for some. */
function stopOf(items) {
  if (!Array.isArray(items) || items.length !== 3) return {};
  return { stopEvent: "message_stop" };
}

/** Whether `items` has something like `wanted` in it. */
const holds = (items, wanted) =>
  (items ?? []).some((item) => sameJson(item, wanted));

/**
 * How an endpoint reads a stream that is not as plain as the usual one:
 * `SSE_VARIANTS` of `extract.mjs` has what the events are.
 */
function streamTraits(endpoint, probe) {
  const readOf = (variant) =>
    probeNamed(endpoint, `${probe.name}+${variant}`)?.outcome?.value;
  const itemsOf = (variant) => readOf(variant)?.$asyncIterable;
  const odd = itemsOf("odd");
  return {
    ...stopOf(itemsOf("named")),
    ...(holds(itemsOf("framed"), { n: 1 }) ? { lines: true } : {}),
    ...(readOf("odd")?.$error?.name === "SyntaxError" ? { strict: true } : {}),
    ...(holds(odd, { type: "raw", data: "not json" }) ? { wraps: true } : {}),
    ...(holds(odd, { n: 2 }) && !holds(odd, 5) ? { objects: true } : {}),
    ...(holds(itemsOf("after"), { n: 2 }) ? { goesOn: true } : {}),
  };
}

/** The name of the value an endpoint gives for an answer without content. */
function nothingOf(outcome) {
  if (!outcome?.ok) return undefined;
  const { value } = outcome;
  if (value === null) return "null";
  if (value === "") return "string";
  if (value?.$undefined === true) return "undefined";
  if (sameJson(value, {})) return "object";
  return sameJson(value, []) ? "array" : undefined;
}

/**
 * What an endpoint that reads JSON makes of no text at all: `empty` for any
 * answer without one, `noContent` where only the status 204 says so.
 */
function emptyRule(noContent, okEmpty) {
  const value = nothingOf(noContent);
  if (value === undefined) return {};
  return okEmpty?.ok === false ? { noContent: value } : { empty: value };
}

/** Whether anything truthy asks for the stream, and not `true` alone. */
function truthyRule(endpoint) {
  const asks = (endpoint.probes ?? []).some(({ called, outcome }) => {
    const { stream } = called?.body ?? {};
    return stream && stream !== true && outcome?.value?.$asyncIterable;
  });
  return asks ? { truthy: true } : {};
}

/** The answers a success should not be, and the rule that words each. */
const UNREADABLE = {
  invalid: ["text"],
  // An answer with status 204 may be a result where another empty one is not.
  invalidEmpty: ["okEmpty", "empty"],
  notObject: ["array"],
};

/** The error profile of one endpoint: its class and what `failure` names. */
function profileOf(endpoint, bestName, responders, failure) {
  const failed = (suffix) => {
    const probe = probeNamed(endpoint, `${bestName}:${suffix}`);
    return probe?.outcome?.ok === false ? probe.outcome : undefined;
  };
  const refused = failed("err400");
  if (refused === undefined) return undefined;
  const { name } = refused.error;
  const profile = { name, ...(failure !== undefined && { failure }) };
  for (const [rule, suffixes] of Object.entries(UNREADABLE)) {
    const suffix = suffixes.find((each) => failed(each) !== undefined);
    if (suffix === undefined) continue;
    const responder = responders[suffix];
    const text = responderText(responder);
    const outcome = failed(suffix);
    const record = recordOf(outcome, responder, [
      [parseMessage(text), "{parse}"],
      [text, "{text}"],
    ]);
    if (outcome.error.name !== name) record.name = outcome.error.name;
    profile[rule] = record;
  }
  return profile;
}

/** `response` with the errors this endpoint raises: see `inferResponse`. */
function withErrors(response, endpoint, bestName, responders, makers) {
  const { failure, result, event } = makers;
  if (result !== undefined) response.fails = result;
  if (event !== undefined && response.stream) response.stream.fails = event;
  const profile = profileOf(endpoint, bestName, responders, failure);
  return { response, profile };
}

/**
 * The `response` rule and error profile of one endpoint, or a reason there
 * is none. `makers` has the places of the functions that make its errors, and
 * `told` is the rule `hints.mjs` has for an answer no canned one explains;
 * only the errors are learned then.
 */
export function inferResponse(endpoint, responders, makers, told) {
  const bestName = bestNameOf(endpoint);
  if (bestName === undefined) return { reason: "no probe landed" };
  const best = probeNamed(endpoint, bestName);
  if (!isSingle(best)) return { reason: "not one request per call" };
  if (told !== undefined) {
    return withErrors({ ...told }, endpoint, bestName, responders, makers);
  }

  // The richest answer first: a probe whose input the endpoint accepted.
  const asksStream = (probe) => probe.input?.body?.stream === true;
  const primaries = [
    bestName,
    "min",
    "example",
    "full",
    "min@file",
    "full@file",
  ]
    .map((name) => probeNamed(endpoint, name))
    .filter((probe) => isSingle(probe) && probe.outcome?.ok);
  primaries.sort((a, b) => Number(asksStream(a)) - Number(asksStream(b)));
  const mode = primaries
    .map((probe) => okMode(probe.outcome, responders.json))
    .find((found) => found !== undefined);
  if (mode === undefined) return { reason: "result is not the answer" };

  const response = { ...mode };
  const on = (suffix) => probeNamed(endpoint, `${bestName}:${suffix}`)?.outcome;
  if (mode.ok === "json") {
    const list = on("array");
    const items = JSON.parse(responderText(responders.array));
    if (list?.ok === false) response.object = true;
    else if (mode.unwrap && list?.ok && sameJson(list.value, items)) {
      response.unwrapFallback = true;
    }
    const text = on("text");
    if (text?.ok && text.value === responderText(responders.text)) {
      response.invalid = "text";
    }
    Object.assign(response, emptyRule(on("empty"), on("okEmpty")));
  }
  if (mode.ok === "void" && on("text")?.ok === false) response.parse = true;
  if (mode.ok === "text") {
    const sse = on("sse");
    const body = responderText(responders.sse);
    if (sse?.ok && sse.value === body.trim() && sse.value !== body) {
      response.trim = true;
    }
  }
  // Three ways an endpoint streams: always, when the request asks for it,
  // or whenever the server answers with an event stream.
  const sseProbes = (endpoint.probes ?? []).filter((probe) =>
    probe.name.endsWith(":sse")
  );
  const plain = sseProbes.find((probe) => !asksStream(probe));
  const asked = sseProbes.find((probe) => asksStream(probe));
  const streamOf = (probe, base) => {
    const spec = streamSpecOf(probe?.outcome, base);
    return spec && { ...spec, ...streamTraits(endpoint, probe) };
  };
  if (mode.ok === "sse") {
    const spec = streamOf(plain ?? asked, {});
    if (spec === undefined) return { reason: "stream items not understood" };
    response.stream = spec;
  } else {
    const spec =
      streamOf(plain, { sniff: true }) ??
      streamOf(asked, { when: ["stream"], ...truthyRule(endpoint) });
    if (spec !== undefined) response.stream = spec;
  }
  return withErrors(response, endpoint, bestName, responders, makers);
}
