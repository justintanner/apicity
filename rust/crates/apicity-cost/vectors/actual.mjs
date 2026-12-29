// Vectors for reading what a provider charged: `extractActual` and
// `mergeActuals`.
//
//   actual-recordings  every recorded answer (tests/recordings, read only):
//                      the actual of each exchange, the merged actual of
//                      each call, and the estimate of each recorded request
//   actual-changed     recorded answers with a few fields changed, removed
//                      or replaced
//   actual-corners     exchanges written for one rule each, and merges of
//                      parts that no recording has
//   actual-rows        one made-up answer for every row of the pricing tables
//
// A recorded body can hold megabytes of media. Its long texts are cut before
// they are written, and only where the TypeScript gives the same answer for
// the cut exchange as for the whole one. The Rust side replays the vectors in
// tests/actual_vectors.rs.
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import {
  REPO,
  encode,
  load,
  loadPackageFile,
  randomSource,
  vector,
  writeVectors,
} from "./lib.mjs";
import {
  CORNER_EXCHANGES,
  CORNER_MERGES,
  CORNER_PARTS,
} from "./actual-corners.mjs";
import { rowExchanges } from "./actual-rows.mjs";

const { extractActual, mergeActuals } = await load("actual");
const { estimateEndpoint } = await load("estimate-endpoint");
const { loadCorpus, requestBody } = await loadPackageFile(
  "cli/dist/src/har-report-load.js"
);
const { loadTsv } = await loadPackageFile("cli/dist/src/registry.js");
const { entryToProviderExchange } = await loadPackageFile(
  "provider/har/dist/src/index.js"
);

// ---------------------------------------------------------------------------
// Reading the recordings.

const RECORDINGS = "tests/recordings";

// Texts longer than this are cut, and a list keeps this many of its items at
// each end.
const TEXT_LIMIT = 60;
const LIST_LIMIT = 6;

const shortened = (text) =>
  text.length > TEXT_LIMIT ? text.slice(0, TEXT_LIMIT) : text;

function trimmedList(list) {
  if (list.length <= 2 * LIST_LIMIT) return list.map(trimmed);
  return [...list.slice(0, LIST_LIMIT), ...list.slice(-LIST_LIMIT)].map(
    trimmed
  );
}

function trimmed(value) {
  if (typeof value === "string") return shortened(value);
  if (Array.isArray(value)) return trimmedList(value);
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, trimmed(item)])
  );
}

const sameJson = (left, right) =>
  JSON.stringify(encode(left)) === JSON.stringify(encode(right));

/** The first of several forms of an input that gives the same result as the
 * whole one, the smallest first. */
function smallest(whole, forms, run) {
  const wanted = run(whole);
  return forms.find((form) => sameJson(run(form), wanted)) ?? whole;
}

// The headers a reader looks at. No other one changes a result.
const BILLING_HEADERS = [
  "x-fal-billable-units",
  "character-cost",
  "fiat-cost-before-overages",
  "fireworks-prompt-tokens",
  "fireworks-cached-prompt-tokens",
];

function billingHeaders(headers) {
  return Object.fromEntries(
    Object.entries(headers).filter(
      ([name]) => BILLING_HEADERS.includes(name) || name === "content-type"
    )
  );
}

function trimmedExchange(exchange) {
  const lean = {
    ...exchange,
    url: exchange.url.split("?")[0],
    responseHeaders: billingHeaders(exchange.responseHeaders),
  };
  const cutAnswer = { ...lean, responseBody: trimmed(lean.responseBody) };
  const cutBoth = { ...cutAnswer, requestBody: trimmed(lean.requestBody) };
  return smallest(exchange, [cutBoth, cutAnswer, lean], extractActual);
}

/** The recorded exchanges of every endpoint, in file order: the endpoint's
 * row, the entry, and the exchange the reader takes. */
async function recordedExchanges() {
  const rows = await loadTsv();
  const previous = process.cwd();
  process.chdir(REPO);
  try {
    const { calls } = await loadCorpus([RECORDINGS], rows);
    return calls.map(({ row, file, primary }) => {
      const [{ entry, index }] = primary;
      const { provider, method, dotPath } = row;
      return {
        id: `${file.split("/").slice(2, -1).join("/")}#${index}`,
        file,
        row: { provider, method, dotPath },
        entry,
        exchange: entryToProviderExchange(entry, { provider, dotPath }),
      };
    });
  } finally {
    process.chdir(previous);
  }
}

function recordingFiles() {
  return readdirSync(path.join(REPO, RECORDINGS), { recursive: true })
    .filter((name) => path.basename(name) === "recording.har")
    .sort();
}

function entriesOf(name) {
  const file = path.join(REPO, RECORDINGS, name);
  return JSON.parse(readFileSync(file, "utf8")).log.entries;
}

/** The recorded exchanges that belong to no endpoint, such as an upload to a
 * storage link. Their provider is read from the address. */
function otherExchanges(recorded) {
  const known = new Set(recorded.map(({ id }) => id));
  return recordingFiles().flatMap((name) =>
    entriesOf(name)
      .map((entry, index) => ({ id: `${path.dirname(name)}#${index}`, entry }))
      .filter(({ id }) => !known.has(id))
      .map(({ id, entry }) => ({
        id,
        exchange: entryToProviderExchange(entry),
      }))
  );
}

// ---------------------------------------------------------------------------
// The recorded answers.

/** Vectors without repeats: two polls that say the same thing are one. */
function distinct(lines) {
  const seen = new Set();
  return lines.filter((line) => {
    const text = JSON.stringify({ ...JSON.parse(line), id: null });
    if (seen.has(text)) return false;
    seen.add(text);
    return true;
  });
}

function exchangeVector(id, exchange) {
  return vector(id, "extractActual", exchange, () => extractActual(exchange));
}

/** The recorded exchanges of one file and provider, one list a call: a
 * submit and what follows it, up to the next submit. */
function recordedCalls(recorded) {
  const calls = [];
  for (const one of recorded) {
    const call = calls.at(-1);
    const follows =
      call !== undefined &&
      call[0].file === one.file &&
      call[0].row.provider === one.row.provider &&
      one.exchange.method === "GET";
    if (follows) call.push(one);
    else calls.push([one]);
  }
  return calls;
}

/** A call's parts, without a poll that repeats the one before it. */
function partsOf(call) {
  const parts = call.map(({ exchange }) => extractActual(exchange));
  return parts.filter(
    (part, index) => index === 0 || !sameJson(part, parts[index - 1])
  );
}

function mergeVector(id, parts) {
  return vector(id, "mergeActuals", { parts }, () => mergeActuals(parts));
}

const GOOGLE_MODEL = /\/models\/([^/:]+):/;

/** The request `har cost` prices a recorded call by. */
function recordedRequest({ row, entry }) {
  const payload = requestBody(entry);
  if (payload === null) return undefined;
  const { url } = entry.request;
  const endpoint =
    row.provider === "google" ? GOOGLE_MODEL.exec(url)?.[1] : undefined;
  return {
    ...row,
    payload,
    baseURL: url.split("?")[0],
    ...(endpoint !== undefined ? { endpoint } : {}),
  };
}

function requestVectors(recorded) {
  return recorded.flatMap((one) => {
    const request = recordedRequest(one);
    if (request === undefined) return [];
    const cut = { ...request, payload: trimmed(request.payload) };
    const input = smallest(request, [cut], estimateEndpoint);
    return [
      vector(`request|${one.id}`, "estimateEndpoint", input, () =>
        estimateEndpoint(input)
      ),
    ];
  });
}

function recordingVectors(recorded) {
  return distinct([
    ...[...recorded, ...otherExchanges(recorded)].map(({ id, exchange }) =>
      exchangeVector(`answer|${id}`, trimmedExchange(exchange))
    ),
    ...recordedCalls(recorded).flatMap((call) => {
      const parts = partsOf(call);
      return parts.length > 1 ? [mergeVector(`call|${call[0].id}`, parts)] : [];
    }),
    ...requestVectors(recorded),
  ]);
}

// ---------------------------------------------------------------------------
// Changed answers.

const NEW_VALUES = [
  undefined,
  undefined,
  null,
  0,
  1,
  -1,
  1.5,
  12345,
  1e21,
  2 ** 53,
  "",
  "5",
  "us",
  "fast",
  "standard",
  "priority",
  "default",
  "pending",
  "PENDING",
  "RUNNING",
  "queued",
  "in_progress",
  "generating",
  "Waiting",
  "constructor",
  true,
  false,
  [],
  {},
  [{ type: "web_search_call" }],
  { web_search_requests: 1 },
];

const NEW_STATUSES = [200, 200, 200, 201, 0, 400, 404, 409, 429, 500];

/** Every place in a value that can be changed, as the object and the key. */
function placesIn(value, places = []) {
  if (value === null || typeof value !== "object") return places;
  for (const key of Object.keys(value)) {
    places.push([value, key]);
    placesIn(value[key], places);
  }
  return places;
}

function changePlace(pick, places) {
  if (places.length === 0) return;
  const [owner, key] = pick(places);
  const value = structuredClone(pick(NEW_VALUES));
  if (value !== undefined) owner[key] = value;
  else if (!Array.isArray(owner)) delete owner[key];
}

/** A copy of a recorded exchange with one to three changes. */
function changedExchange({ random, pick }, exchange) {
  const next = structuredClone(exchange);
  const changes = 1 + Math.floor(random() * 3);
  for (let change = 0; change < changes; change += 1) {
    const inAnswer = random() < 0.75;
    const part = inAnswer ? next.responseBody : next.requestBody;
    changePlace(pick, placesIn(part));
  }
  if (random() < 0.15) next.status = pick(NEW_STATUSES);
  if (random() < 0.05) next.responseBody = pick([null, [], {}, "text", 5]);
  if (random() < 0.05) next.requestBody = pick([null, {}]);
  if (random() < 0.05) next.method = pick(["GET", "POST", "DELETE"]);
  for (const flag of ["bodyTruncated", "responseCut", "streamIncomplete"]) {
    if (random() < 0.06) next[flag] = random() < 0.9;
  }
  return next;
}

// The rate tables are plain objects, so a request for the resolution
// "constructor" finds the function every object inherits where a rate should
// be. No vector can carry that figure.
function hasFunctionForRate(exchange) {
  return typeof extractActual(exchange).unitRate?.usd === "function";
}

/** Distinct trimmed exchanges, so many for each provider: a provider with
 * thousands of polls gets no more changes than one with a dozen answers. */
function exchangesByProvider(recorded) {
  const groups = new Map();
  const seen = new Set();
  for (const { exchange } of recorded) {
    const { usage } = extractActual(exchange);
    const shape = [
      exchange.provider,
      exchange.dotPath,
      exchange.method,
      Object.keys(usage).join(),
      Object.keys(exchange.responseBody ?? {})
        .slice(0, 12)
        .join(),
    ].join("|");
    if (seen.has(shape)) continue;
    seen.add(shape);
    const group = groups.get(exchange.provider) ?? [];
    group.push(trimmedExchange(exchange));
    groups.set(exchange.provider, group);
  }
  return groups;
}

// Providers whose answers carry something to read get more of the changes.
const CHANGES_WITH_READER = 500;
const CHANGES_WITHOUT = 20;

const READ_PROVIDERS = new Set([
  "alibaba",
  "anthropic",
  "elevenlabs",
  "fal",
  "fireworks",
  "google",
  "kie",
  "machgen",
  "openai",
  "wavespeed",
  "xai",
]);

function changedVectors(recorded) {
  const random = randomSource(7);
  const pick = (list) => list[Math.floor(random() * list.length)];
  const lines = [];
  for (const [provider, exchanges] of exchangesByProvider(recorded)) {
    const count = READ_PROVIDERS.has(provider)
      ? CHANGES_WITH_READER
      : CHANGES_WITHOUT;
    for (let index = 0; index < count; index += 1) {
      const exchange = changedExchange({ random, pick }, pick(exchanges));
      if (hasFunctionForRate(exchange)) continue;
      lines.push(exchangeVector(`changed|${provider}|${index}`, exchange));
    }
  }
  return distinct(lines);
}

/** Merges of parts taken at random, from one provider at a time. */
function mixedMerges(recorded) {
  const random = randomSource(11);
  const pick = (list) => list[Math.floor(random() * list.length)];
  const groups = [...exchangesByProvider(recorded).values()].map((exchanges) =>
    exchanges.map(extractActual)
  );
  const priced = groups.filter((group) =>
    group.some((part) => part.basis !== "none")
  );
  return Array.from({ length: 1500 }, (_, index) => {
    const group = pick(priced);
    const length = 1 + Math.floor(random() * 4);
    const parts = Array.from({ length }, () => pick(group));
    return mergeVector(`mixed|${index}`, parts);
  });
}

// ---------------------------------------------------------------------------
// Corners.

function cornerVectors() {
  return [
    ...CORNER_EXCHANGES.map((exchange, index) =>
      exchangeVector(`corner|${exchange.provider}|${index}`, exchange)
    ),
    ...CORNER_MERGES.map((exchanges, index) =>
      mergeVector(`merge|${index}`, exchanges.map(extractActual))
    ),
    ...CORNER_PARTS.map((parts, index) => mergeVector(`parts|${index}`, parts)),
  ];
}

export async function generate() {
  const recorded = await recordedExchanges();
  writeVectors("actual-recordings", recordingVectors(recorded));
  writeVectors("actual-changed", [
    ...changedVectors(recorded),
    ...distinct(mixedMerges(recorded)),
  ]);
  writeVectors("actual-corners", cornerVectors());
  writeVectors(
    "actual-rows",
    rowExchanges().map(([id, exchange]) => exchangeVector(id, exchange))
  );
}
