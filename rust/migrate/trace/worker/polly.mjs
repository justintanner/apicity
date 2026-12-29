// Which recorded exchanges each endpoint call used.
//
// tests/harness.ts creates one Polly instance per `setupPolly`. This module
// hears of each through `Polly.on("create")` and listens on every request the
// instance handles, without touching the harness:
//
//   - `request` fires first, in the async context of the code that called
//     `fetch`. That context names the endpoint call in progress, so this is
//     where an exchange gets its owner. It is also the last point at which a
//     request can still be refused before Polly acts on it.
//   - `response` fires when Polly has answered. Only now does the request
//     have its `id` and `order`: the pair Polly matched in the recording, the
//     `_id` and `_order` of an entry of its `recording.har`.
//   - `error` and `abort` close a request that got no answer.
import { Polly } from "@pollyjs/core";

import { refuse, requireReplayMode } from "./guards.mjs";
import { safely } from "./safely.mjs";
import { openExchange, touchExchange } from "./state.mjs";

/**
 * A request to the exchange opened for it. Polly hands every listener a new
 * Proxy around the request, so the request itself cannot be the key. Its
 * `requestArguments` can: the fetch adapter makes one object per `fetch`
 * call, and every Proxy returns that same object.
 */
const exchangeOf = new WeakMap();

function exchangeKey(req) {
  const key = req.requestArguments;
  return key !== null && typeof key === "object" ? key : undefined;
}

function rememberExchange(req, handle) {
  const key = exchangeKey(req);
  if (key) exchangeOf.set(key, handle);
}

function exchangeFor(req) {
  const key = exchangeKey(req);
  return key ? exchangeOf.get(key) : undefined;
}

/**
 * Why Polly would send this request to the network, or undefined when it can
 * only answer from a recording or fail.
 */
function networkReason(polly, req) {
  if (polly.mode !== "replay") return `Polly is in ${polly.mode} mode`;
  const config = req.config ?? {};
  if (config.recordIfMissing !== false) return "recordIfMissing is on";
  if (req.shouldPassthrough) return "a route passes the request through";
  if (config.expiresIn && config.expiryStrategy === "record") {
    return "an expired recording would be recorded again";
  }
  return undefined;
}

/** Open the exchange of a request Polly is about to handle. */
function openRequest(req) {
  const handle = openExchange({
    recording: req.recordingId,
    recordingName: req.recordingName,
    id: null,
    order: null,
    method: req.method,
    url: req.url,
    status: null,
  });
  rememberExchange(req, handle);
  return handle;
}

/** Mark the exchange of a refused request, when there is one. */
function markRefused(handle, reason) {
  if (!handle) return;
  handle.exchange.refused = reason;
  touchExchange(handle);
}

/**
 * The only listener that may throw: a request that would reach the network
 * is refused here, before Polly looks for a recording or sends anything.
 */
function onRequest(polly, req) {
  const handle = safely("open an exchange", () => openRequest(req));
  const reason = networkReason(polly, req);
  if (reason === undefined) return;
  safely("mark a refused exchange", () => markRefused(handle, reason));
  throw refuse("polly", `${req.method} ${req.recordingId}: ${reason}`, {
    recording: req.recordingId,
  });
}

/** The identity Polly gave the request, which is null until it has one. */
function identify(exchange, req) {
  exchange.recording = req.recordingId;
  exchange.recordingName = req.recordingName;
  exchange.id = req.id ?? null;
  exchange.order = req.order ?? null;
}

function recordResponse(req, response) {
  const handle = exchangeFor(req);
  if (!handle) return;
  identify(handle.exchange, req);
  handle.exchange.status = response.statusCode;
  // "replay" is the only action a traced run takes; say so when it is not.
  if (req.action !== "replay") handle.exchange.action = req.action ?? null;
  touchExchange(handle);
}

/** The first line of Polly's message; the rest repeats the whole request. */
function firstLine(error) {
  return String(error?.message ?? error).split("\n")[0];
}

function recordError(req, error) {
  const handle = exchangeFor(req);
  if (!handle) return;
  identify(handle.exchange, req);
  handle.exchange.error = firstLine(error);
  touchExchange(handle);
}

function recordAbort(req) {
  const handle = exchangeFor(req);
  if (!handle) return;
  identify(handle.exchange, req);
  handle.exchange.aborted = true;
  touchExchange(handle);
}

/** Listen on every Polly instance created from now on. */
export function watchPolly() {
  Polly.on("create", (polly) => {
    requireReplayMode();
    polly.server
      .any()
      .on("request", (req) => onRequest(polly, req))
      .on("response", (req, response) =>
        safely("record a response", () => recordResponse(req, response))
      )
      .on("error", (req, error) =>
        safely("record a replay error", () => recordError(req, error))
      )
      .on("abort", (req) => safely("record an abort", () => recordAbort(req)));
  });
}
