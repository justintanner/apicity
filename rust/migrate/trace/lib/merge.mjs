// Turns what the workers recorded into trace lines: one per endpoint call,
// with its catalog endpoint, the input that reproduces its arguments, the
// options its provider was built with, its outcome and its exchanges.
import path from "node:path";

import { createCompactor } from "./compact.mjs";
import { KIND, createEndpointResolver } from "./endpoints.mjs";
import { answerJson, createRecordingReader } from "./har.mjs";
import { recoverInput } from "./invert.mjs";
import { CLI_DIST } from "./paths.mjs";
import { createNormalizer, findOtps } from "./volatile.mjs";

/**
 * The built TypeScript CLI's catalog and `bindArguments`, loaded the way
 * rust/migrate/extract.mjs loads them. HOME points nowhere, so no
 * credential file is read.
 */
export async function loadBinder() {
  const { loadCatalog, callShapeFor } = await import(
    path.join(CLI_DIST, "catalog.js")
  );
  const { bindArguments } = await import(path.join(CLI_DIST, "invoke.js"));
  const catalog = await loadCatalog({
    env: { HOME: "/nonexistent-apicity-migrate" },
  });
  const entries = new Map();
  for (const entry of catalog) {
    entries.set(`${entry.provider} ${entry.method} ${entry.dotPath}`, entry);
  }
  return { entries, callShapeFor, bindArguments };
}

/** What `recoverInput` needs to know about a catalog endpoint. */
function bindingFor(binder, provider, endpoint) {
  const key = `${provider} ${endpoint.method} ${endpoint.dotPath}`;
  const entry = binder.entries.get(key);
  if (!entry) return undefined;
  return {
    entry,
    shape: binder.callShapeFor(entry),
    bindArguments: binder.bindArguments,
  };
}

const NOTE = {
  helper: "the function is not a catalog endpoint",
  unknown: "the function is not in the provider spec",
  noEntry: "the built CLI's catalog has no row for this endpoint",
  variant: "recovered against the endpoint named in variantOf",
  legacy: "recovered against the endpoint named in legacyOf",
};

/** The note of an input recovered against another endpoint's row. */
function borrowedNote(resolution, note) {
  const borrowed = resolution.variantOf ? NOTE.variant : NOTE.legacy;
  return note ? `${borrowed}; ${note}` : borrowed;
}

/**
 * The input of a call. A catalog endpoint is inverted against its own row.
 * A stream variant or an older spelling has no row, so it is inverted
 * against the endpoint its hint names, and the note says so.
 */
function inputOf(binder, call, resolution) {
  const target =
    resolution.endpoint ?? resolution.variantOf ?? resolution.legacyOf;
  if (!target) {
    const note = resolution.kind === KIND.helper ? NOTE.helper : NOTE.unknown;
    return { input: null, note };
  }
  const binding = bindingFor(binder, call.provider, target);
  if (!binding) return { input: null, note: NOTE.noEntry };
  const recovered = recoverInput(binding, call.args);
  if (resolution.endpoint || !recovered.input) return recovered;
  return {
    input: recovered.input,
    note: borrowedNote(resolution, recovered.note),
  };
}

/** An exchange as a trace line lists it. */
function exchangeEntry(exchange, seq) {
  const entry = {
    recording: exchange.recording,
    recordingName: exchange.recordingName ?? null,
    id: exchange.id,
    order: exchange.order,
    method: exchange.method,
    url: exchange.url,
    status: exchange.status,
    n: exchange.n,
  };
  // Made by a call nested in this one: `via` is that call's `seq`.
  if (exchange.call !== seq) entry.via = exchange.call;
  for (const key of ["action", "error", "aborted", "refused"]) {
    if (exchange[key] !== undefined) entry[key] = exchange[key];
  }
  return entry;
}

function clientEntry(file, call) {
  const client = file.clients.get(call.client);
  if (!client) return null;
  return { index: client.index, factory: client.factory, args: client.args };
}

/**
 * The outcome as the golden vectors write one. A call that used one
 * exchange and returned that exchange's JSON answer unchanged is written
 * `{ ok: true, value: { $responder: true } }`: the answer is in the
 * recording, and `diff_outcome` in the Rust tests already reads this form.
 */
function outcomeEntry(call, entryFor) {
  const { outcome, exchanges } = call;
  if (outcome.ok !== true || exchanges.length !== 1) return outcome;
  const entry = entryFor(exchanges[0]);
  if (!entry) return outcome;
  const answer = answerJson(entry);
  if (answer === undefined || JSON.stringify(outcome.value) !== answer) {
    return outcome;
  }
  return { ...outcome, value: { $responder: true } };
}

/** One trace line. The key order is the order of the file. */
function traceLine(context, file, call, resolution, recovered) {
  const { compact, entryFor } = context;
  const line = {
    test: { file: file.file, name: call.test },
    seq: call.seq,
    parent: call.parent,
    fileSeq: call.fileSeq,
    provider: call.provider,
    accessPath: call.accessPath,
    endpoint: resolution.endpoint,
  };
  if (resolution.variantOf) line.variantOf = resolution.variantOf;
  if (resolution.legacyOf) line.legacyOf = resolution.legacyOf;
  line.client = clientEntry(file, call);
  line.args = compact(call.args);
  line.input = compact(recovered.input);
  line.inputNote = recovered.note;
  if (call.pinned !== undefined) line.pinned = call.pinned;
  line.outcome = outcomeEntry(call, entryFor);
  line.exchanges = call.exchanges.map((exchange) =>
    exchangeEntry(exchange, call.seq)
  );
  return line;
}

/** The parts of a line a test fills with run-dependent values. */
const STABILIZED_KEYS = ["client", "args", "input", "outcome"];

/** The pay-gate secrets a client was built with: `paygate.secret`. */
function paygateSecrets(client) {
  return (client?.args ?? [])
    .map((options) => options?.paygate?.secret)
    .filter((secret) => typeof secret === "string");
}

/**
 * The line with every run-dependent value replaced (lib/volatile.mjs), and
 * `volatile` listing where, when there was one.
 */
function stabilize(line, otps, window) {
  const found = [];
  const secrets = paygateSecrets(line.client);
  const normalize = createNormalizer({ otps, secrets, window, found });
  const out = { ...line };
  for (const key of STABILIZED_KEYS) out[key] = normalize(line[key], key);
  if (found.length > 0) out.volatile = found;
  return out;
}

/** An exchange made outside every endpoint call. */
function unattributedLine(file, exchange) {
  const entry = exchangeEntry({ ...exchange, call: null }, null);
  return { test: { file: file.file, name: exchange.test }, ...entry };
}

/**
 * Whether the recording holds the entry an exchange names, with the same
 * method and status: "found", "differs", "missing", or "unanswered" for an
 * exchange Polly never matched.
 */
function checkExchange(exchange, entryFor) {
  if (exchange.id === null || exchange.status === null) return "unanswered";
  const entry = entryFor(exchange);
  if (!entry) return "missing";
  const same =
    entry.request?.method === exchange.method &&
    entry.response?.status === exchange.status;
  return same ? "found" : "differs";
}

/**
 * Build every trace line. Returns `calls`, in output order, each as
 * `{ line, kind }` (`kind` says how the function relates to the catalog),
 * the `unattributed` exchange lines, the spec's `collisions`, and
 * `recorded`: for every exchange, whether its recording holds it.
 */
export function buildTraces({ files, specs, binder, fixtures }) {
  const resolver = createEndpointResolver(specs);
  const entryFor = createRecordingReader();
  const context = { compact: createCompactor(fixtures), entryFor };
  const calls = [];
  const unattributed = [];
  const recorded = { found: 0, differs: 0, missing: 0, unanswered: 0 };
  for (const file of files) {
    const otps = findOtps(file.calls.map((call) => call.args));
    for (const call of file.calls) {
      const resolution = resolver.resolve(
        call.provider,
        call.accessPath,
        call.paths ?? []
      );
      const recovered = inputOf(binder, call, resolution);
      const line = traceLine(context, file, call, resolution, recovered);
      calls.push({
        line: stabilize(line, otps, file.window),
        kind: resolution.kind,
      });
      for (const exchange of call.exchanges) {
        // An exchange is listed by every call it is nested in: count it once.
        if (exchange.call === call.seq) {
          recorded[checkExchange(exchange, entryFor)]++;
        }
      }
    }
    for (const exchange of file.loose) {
      unattributed.push(unattributedLine(file, exchange));
      recorded[checkExchange(exchange, entryFor)]++;
    }
  }
  return { calls, unattributed, collisions: resolver.collisions, recorded };
}
