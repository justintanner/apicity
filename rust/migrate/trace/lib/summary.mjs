// The numbers of a run: how many calls were traced, how many map to a
// catalog endpoint, how many inputs were recovered, how the recorded
// exchanges were used. Everything is counted from the trace lines, so the
// summary says what the trace files hold.
import { compareText } from "./collect.mjs";
import { isMarkerKey } from "./decode.mjs";
import { KIND } from "./endpoints.mjs";

function bump(map, key, by = 1) {
  map.set(key, (map.get(key) ?? 0) + by);
}

/** A count map as a list, largest count first, then by name. */
function ranked(map, keyName) {
  return [...map]
    .sort((a, b) => b[1] - a[1] || compareText(a[0], b[0]))
    .map(([key, count]) => ({ [keyName]: key, count }));
}

/** A count map as an object with sorted keys. */
function sortedObject(map) {
  const out = {};
  for (const key of [...map.keys()].sort(compareText)) out[key] = map.get(key);
  return out;
}

function outcomeKind(outcome) {
  if (outcome.pending) return "pending";
  return outcome.ok ? "ok" : "error";
}

/** How a call's input came out. */
function inputKind(line, kind) {
  if (line.input === null) return "none";
  if (kind === KIND.variant) return "variant";
  if (kind === KIND.legacy) return "legacy";
  return line.inputNote === null ? "exact" : "noted";
}

/** The markers that describe bytes, which can be carried in four ways. */
const BYTE_MARKERS = new Set(["$blob", "$bytes", "$text"]);

/** Where the bytes of a `$blob`, `$bytes` or `$text` can be read from. */
function carrier(described) {
  if (described.path !== undefined) return "path";
  if (described.zeros !== undefined) return "zeros";
  if (described.base64 !== undefined) return "base64";
  return "digest only";
}

/** The marker an object is, or undefined for plain JSON. */
function markerName(node) {
  const keys = Object.keys(node);
  if (keys.length === 0 || !keys.every(isMarkerKey)) return undefined;
  const [key] = keys;
  return BYTE_MARKERS.has(key) ? `${key} (${carrier(node[key])})` : key;
}

/** Count every marker inside `value` into `counts`. */
function countMarkers(value, counts) {
  if (value === null || typeof value !== "object") return;
  if (!Array.isArray(value)) {
    const name = markerName(value);
    if (name !== undefined) bump(counts, name);
  }
  for (const item of Object.values(value)) countMarkers(item, counts);
}

/** Counts over the trace lines of the endpoint calls. */
function callCounts(calls) {
  const counts = {
    byProvider: new Map(),
    byKind: new Map(),
    unmapped: new Map(),
    inputs: new Map(),
    inputNotes: new Map(),
    outcomes: new Map(),
    streams: new Map(),
    exchangesPerCall: new Map(),
    volatile: new Map(),
    argumentMarkers: new Map(),
    outcomeMarkers: new Map(),
    nested: 0,
    outsideTests: 0,
    pinned: 0,
    answers: 0,
  };
  for (const { line, kind } of calls) {
    bump(counts.byProvider, line.provider);
    bump(counts.byKind, kind);
    if (line.endpoint === null) {
      bump(counts.unmapped, `${line.provider} ${line.accessPath} (${kind})`);
    }
    bump(counts.inputs, inputKind(line, kind));
    if (line.inputNote !== null) {
      bump(counts.inputNotes, `${inputKind(line, kind)}: ${line.inputNote}`);
    }
    bump(counts.outcomes, outcomeKind(line.outcome));
    if (line.outcome.stream) bump(counts.streams, line.outcome.stream);
    const used = line.exchanges.length;
    bump(counts.exchangesPerCall, used > 1 ? "more than one" : String(used));
    if (line.parent !== null) counts.nested++;
    if (line.test.name === null) counts.outsideTests++;
    if (line.pinned !== undefined) counts.pinned++;
    if (line.outcome.value?.$responder === true) counts.answers++;
    for (const { kind: what } of line.volatile ?? []) {
      bump(counts.volatile, what);
    }
    countMarkers(line.args, counts.argumentMarkers);
    countMarkers(line.outcome, counts.outcomeMarkers);
  }
  return counts;
}

/** The markers in the options of every client a call was made on. */
function clientMarkers(files) {
  const counts = new Map();
  for (const file of files) {
    for (const client of file.clients.values()) {
      countMarkers(client.args, counts);
    }
  }
  return counts;
}

/** How many provider instances the tests built, by factory. */
function clientCounts(files) {
  const counts = new Map();
  for (const file of files) {
    for (const client of file.clients.values()) bump(counts, client.factory);
  }
  return counts;
}

/** One key per exchange, however many nested calls list it. */
function exchangeKey(line, exchange) {
  return `${line.test.file}\0${line.test.name}\0${exchange.n}`;
}

/** Counts over the exchanges: attributed ones once each, and the rest. */
function exchangeCounts(calls, unattributed) {
  const attributed = new Set();
  const usedByCalls = new Set();
  let unanswered = 0;
  for (const { line } of calls) {
    for (const exchange of line.exchanges) {
      const key = exchangeKey(line, exchange);
      if (attributed.has(key)) continue;
      attributed.add(key);
      if (exchange.id === null || exchange.status === null) unanswered++;
      else usedByCalls.add(exchange.recording);
    }
  }
  const usedOutsideCalls = new Set();
  for (const exchange of unattributed) {
    if (exchange.id !== null) usedOutsideCalls.add(exchange.recording);
  }
  return {
    attributed: attributed.size,
    unattributed: unattributed.length,
    unanswered,
    usedByCalls,
    usedOutsideCalls,
  };
}

/** Test names that occur more than once in one file. */
function repeatedTestNames(report) {
  const repeated = [];
  for (const [name, statuses] of report.tests) {
    if (statuses.length > 1) repeated.push({ name, times: statuses.length });
  }
  return repeated.sort((a, b) => compareText(a.name, b.name));
}

/** Which recordings no call used, and whether anything else did. */
function recordingUse(recordings, exchanges) {
  const unused = [];
  for (const recording of recordings) {
    if (exchanges.usedByCalls.has(recording)) continue;
    unused.push({
      recording,
      usedOutsideCalls: exchanges.usedOutsideCalls.has(recording),
    });
  }
  return unused;
}

/** Calls made through an access path two catalog rows share. */
function collisionUse(collisions, calls) {
  return collisions.map((collision) => ({
    ...collision,
    calls: calls.filter(
      ({ line }) =>
        line.provider === collision.provider &&
        line.accessPath === collision.accessPath
    ).length,
  }));
}

/**
 * The summary object written to summary.json. `traces` is what `buildTraces`
 * returned, `files` what the workers saw, `report` the vitest report of the
 * traced run, and `recordings` every recording directory.
 */
export function summarize({ traces, files, report, recordings }) {
  const { calls, unattributed, collisions, recorded } = traces;
  const counts = callCounts(calls);
  const exchanges = exchangeCounts(calls, unattributed);
  const unused = recordingUse(recordings, exchanges);
  const filesWithCalls = new Set(calls.map(({ line }) => line.test.file));
  const mapped =
    (counts.byKind.get(KIND.endpoint) ?? 0) +
    (counts.byKind.get(KIND.alias) ?? 0);
  return {
    testFiles: {
      run: files.length,
      withCalls: filesWithCalls.size,
      withoutCalls: files.length - filesWithCalls.size,
      results: sortedCounts(report.files),
    },
    tests: {
      results: sortedCounts(report.tests),
      repeatedNames: repeatedTestNames(report),
    },
    calls: {
      total: calls.length,
      nested: counts.nested,
      outsideTests: counts.outsideTests,
      withPinnedClockOrRandom: counts.pinned,
      byProvider: sortedObject(counts.byProvider),
      outcomes: sortedObject(counts.outcomes),
      returnedTheRecordedAnswer: counts.answers,
      runDependentValuesReplaced: sortedObject(counts.volatile),
      streams: sortedObject(counts.streams),
    },
    clients: {
      total: files.reduce((sum, file) => sum + file.clients.size, 0),
      byFactory: sortedObject(clientCounts(files)),
    },
    markers: {
      clientOptions: sortedObject(clientMarkers(files)),
      arguments: sortedObject(counts.argumentMarkers),
      outcomes: sortedObject(counts.outcomeMarkers),
    },
    endpoints: {
      mapped,
      unmapped: calls.length - mapped,
      byKind: sortedObject(counts.byKind),
      unmappedAccessPaths: ranked(counts.unmapped, "function"),
      collisions: collisionUse(collisions, calls),
    },
    inputs: {
      recoveredExactly: counts.inputs.get("exact") ?? 0,
      recoveredWithNote: counts.inputs.get("noted") ?? 0,
      recoveredAgainstVariantOf: counts.inputs.get("variant") ?? 0,
      recoveredAgainstLegacyOf: counts.inputs.get("legacy") ?? 0,
      notRecovered: counts.inputs.get("none") ?? 0,
      notes: ranked(counts.inputNotes, "note"),
    },
    exchanges: {
      attributed: exchanges.attributed,
      unattributed: exchanges.unattributed,
      attributedWithoutAnswer: exchanges.unanswered,
      callsWithNone: counts.exchangesPerCall.get("0") ?? 0,
      callsWithOne: counts.exchangesPerCall.get("1") ?? 0,
      callsWithMoreThanOne: counts.exchangesPerCall.get("more than one") ?? 0,
      checkedAgainstRecordings: recorded,
    },
    recordings: {
      total: recordings.length,
      usedByCalls: recordings.length - unused.length,
      notUsedByCalls: unused.length,
      unused,
    },
  };
}

/** Status counts of a report map, with sorted keys. */
function sortedCounts(map) {
  const counts = new Map();
  for (const value of map.values()) {
    for (const status of Array.isArray(value) ? value : [value]) {
      bump(counts, status);
    }
  }
  return sortedObject(counts);
}
