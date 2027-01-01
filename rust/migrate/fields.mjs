// Which fields of an answer each function asks for, and what it makes of
// them.
//
// The canned answers of `extract.mjs` have the names an error commonly has.
// What a package reads beside those they do not show. This script lets every
// function read an answer that notes what it is asked for, makes answers of
// exactly those fields, and writes what each call ended with to
// `rust/spec/raw/fields/<provider>.json` for `infer.mjs`.
//
// Most functions of a package read their answers alike. The first to read in
// some way is written down with every answer; one that ends the same way with
// each of them only names it.
//
// Run after `extract.mjs`:  node rust/migrate/fields.mjs [provider ...]

// First: it empties the environment some packages look into.
import { callerOf, forEachProvider } from "./lib/again.mjs";

import { requestsLike, sameJson } from "./lib/answers.mjs";
import {
  failuresWith,
  fieldPaths,
  resultsWith,
  streamsWith,
} from "./lib/asked.mjs";
import {
  createCapture,
  describeError,
  describeValue,
  installDeterminism,
  makeResponse,
  outcomeOf,
} from "./lib/capture.mjs";
import { everyLookup, lookups } from "./lib/lookups.mjs";

/** The most requests one call may make. */
const MOST_REQUESTS = 6;
/** How long a call may take that waits between its requests. */
const PATIENCE_MS = 1500;

const jsonAnswer = (status, body) => ({
  status,
  headers: { "content-type": "application/json" },
  text: JSON.stringify(body),
});

const streamAnswer = (body) => ({
  status: 200,
  headers: { "content-type": "text/event-stream" },
  text: `data: ${JSON.stringify(body)}\n\n`.repeat(2),
});

/** What a function can be asked about, and the answers that ask it. */
const WAYS = {
  failure: {
    probe: "plain",
    asking: (body) => jsonAnswer(400, body),
    answers: failuresWith,
  },
  result: {
    probe: "plain",
    asking: (body) => jsonAnswer(200, body),
    answers: resultsWith,
  },
  stream: { probe: "stream", asking: streamAnswer, answers: streamsWith },
};

/** The probe every canned answer was given to, and one that streams. */
function probesOf({ probes }) {
  const marker = probes.find(({ name }) => name.endsWith(":text"));
  const plain = marker?.name.slice(0, -":text".length);
  return {
    plain: probes.find(({ name }) => name === plain),
    stream: probes.find(({ outcome, name }) =>
      name.endsWith(":sse") ? outcome?.value?.$asyncIterable : undefined
    ),
  };
}

function atMost(ms, work) {
  let timer;
  const late = new Promise((resolve) => {
    timer = setTimeout(() => resolve({ timeout: true }), ms);
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

async function ended(run) {
  try {
    return outcomeOf(await describeValue(await run()));
  } catch (error) {
    return { ok: false, error: describeError(error) };
  }
}

/**
 * What a call comes to when every request of it gets `responder`, and how
 * many it sends: which, where they are not the `usual` ones.
 */
async function endOf(capture, { call, usual }, responder) {
  capture.begin(() => makeResponse(responder), MOST_REQUESTS);
  const outcome = await atMost(
    PATIENCE_MS,
    ended(() => call(capture.fetch))
  );
  const sent = capture.requests();
  const count = { outcome, requests: sent.length };
  return sameJson(sent, usual(sent.length)) ? count : { ...count, sent };
}

/** The fields the call asks the answers of one way for. */
async function pathsAsked(capture, { call }, asking) {
  const callWith = (body) => {
    capture.begin(() => makeResponse(asking(body)), MOST_REQUESTS);
    return call(capture.fetch);
  };
  const { fields } = await lookups(() => callWith({ zz_watched: 1 }));
  if (fields.length === 0) return [];
  return fieldPaths(await everyLookup(callWith));
}

/** Every answer made of what the call asks for, and what it comes to. */
async function readingOf(capture, asked, way) {
  const { asking, answers } = WAYS[way];
  const paths = await pathsAsked(capture, asked, asking);
  if (paths.length === 0 && way !== "failure") return undefined;
  const ends = [];
  for (const [name, responder] of answers(paths)) {
    const end = await endOf(capture, asked, responder);
    ends.push({ name: `${way}@${name}`, responder, ...end });
  }
  return { asked: paths.map((path) => path.join(".")), ends };
}

/** The reading by itself, or the name of the function that has the same. */
function toldOnce(known, name, reading) {
  const text = JSON.stringify(reading);
  const like = known.get(text);
  if (like === undefined) known.set(text, name);
  return like === undefined ? reading : { like };
}

async function fieldsOf(context, endpoint) {
  const { capture, known } = context;
  const { method, dotPath } = endpoint;
  const probes = probesOf(endpoint);
  const said = { method, dotPath, ways: {} };
  for (const [way, { probe: which }] of Object.entries(WAYS)) {
    const probe = probes[which];
    if (probe === undefined) continue;
    const call = callerOf(context, endpoint, probe, {})();
    const usual = (count) => requestsLike(endpoint, probe, count);
    const reading = await readingOf(capture, { call, usual }, way);
    if (reading === undefined) continue;
    const told = toldOnce(known, `${method} ${dotPath}`, reading);
    said.ways[way] = { probe: probe.name, ...told };
  }
  return said;
}

/** Timers a hundred times as fast: a poll loop waits between its requests. */
function hurryTimers() {
  const { setTimeout } = globalThis;
  globalThis.setTimeout = (fn, delay, ...args) =>
    setTimeout(fn, delay === PATIENCE_MS ? delay : delay / 100, ...args);
}

async function main() {
  installDeterminism();
  hurryTimers();
  const capture = createCapture();
  await forEachProvider("fields", process.argv.slice(2), async (probed) => {
    const context = { ...probed, capture, known: new Map() };
    const said = [];
    for (const endpoint of probed.endpoints) {
      said.push(await fieldsOf(context, endpoint));
    }
    return said;
  });
}

await main();
