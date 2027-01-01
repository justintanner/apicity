// Carry over how each package makes an error of an answer, and the small
// functions it exports beside its client (lib/helpers.mjs).
//
// `error-makers.mjs` has the makers. This script gives every endpoint the
// first one that explains all the answers `extract.mjs` and `fields.mjs`
// recorded for it, and writes the makers as data (lib/library.mjs) to
// `rust/spec/raw/failures/<provider>.json` for `infer.mjs`:
//
//   { code: { functions, values },
//     helpers: [{ name, module, parameters, returns, call }],
//     endpoints: [{ method, dotPath, failure, result, event, odd }] }
//
// `call`, `failure`, `result` and `event` are places in `code.functions`.
// `odd` says which answers no maker explains.
//
// Run after `fields.mjs`:  node rust/migrate/failures.mjs [provider ...]

// First: it empties the environment some packages look into.
import {
  asksOnce,
  forEachProvider,
  loadReadings,
  loadResponders,
} from "./lib/again.mjs";

import { ERROR_MAKERS } from "./error-makers.mjs";
import { jsonOrUndefined, responderText, sameJson } from "./lib/answers.mjs";
import { describeError } from "./lib/capture.mjs";
import { NotInReach, variablesOf, visibleFrom } from "./lib/closures.mjs";
import { helpersOf } from "./lib/helpers.mjs";
import { Library } from "./lib/library.mjs";
import { nodeAt, PROVIDERS } from "./lib/providers.mjs";
import { valueFrom } from "./lib/requests.mjs";

/** The endpoint's own function: a pay gate has it as its `fn`. */
function ownFunction(fn) {
  const variables = variablesOf(fn);
  return variables.has("dispatchWithPaidGate") ? variables.get("fn")() : fn;
}

// ---------------------------------------------------------------------------
// The recorded answers
// ---------------------------------------------------------------------------

/** `text`, which came with `head`, as the makers get an answer. */
function answerOf(head, text, input) {
  const body = jsonOrUndefined(text);
  return {
    status: head.status,
    statusText: head.statusText ?? "",
    type: head.headers?.["content-type"] ?? "",
    text,
    isJson: body !== undefined,
    body,
    input: {
      positional: input.positional ?? {},
      body: valueFrom(input.body),
    },
  };
}

/** The data of each event in a canned stream. */
const eventsIn = (text) =>
  [...text.matchAll(/^data: (.*)$/gm)].map(([, data]) => data);

const isObject = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/**
 * What a call ended with, and the answers a maker may have to say it of: of
 * a success it gets only what is JSON. Where that is no object, the error
 * may be about that and no maker's.
 */
function rowOf({ name, responder, input, outcome }) {
  const text = responderText(responder);
  const way = wayOf(responder, outcome);
  const texts = way === "event" ? eventsIn(text) : [text];
  const answers = texts.map((each) => answerOf(responder, each, input));
  const isFailure = way === "failure";
  return {
    name,
    way,
    answers: answers.filter(({ isJson }) => isFailure || isJson),
    error: outcome.ok ? outcome.value?.$error : outcome.error,
    isUnreadable: !isFailure && !answers.every(({ body }) => isObject(body)),
  };
}

function wayOf({ status }, { value, onRead }) {
  if (status < 200 || status >= 300) return "failure";
  const isStream = value?.$asyncIterable !== undefined || onRead;
  return isStream ? "event" : "result";
}

/** The answers with the caller's key in them, which some packages take out. */
const hasKey = ({ name }) => name.startsWith("echo@");

/** Whether one answer explains what the call ended with. */
const isSingle = (probe) =>
  probe.outcome && probe.responder?.script === undefined && asksOnce(probe);

/**
 * Every answer one request of the endpoint got. A few functions take an
 * answer that is no 2xx for a result: nothing makes an error of that.
 */
function rowsOf(endpoint, readings, responders, apart = []) {
  const isApart = ({ name }) => apart.some((each) => name.endsWith(each));
  const probes = endpoint.probes
    .filter((probe) => isSingle(probe) && !hasKey(probe) && !isApart(probe))
    .map((probe) => ({
      ...probe,
      responder: probe.responder ?? responders[probe.response],
    }));
  return [...probes, ...readings]
    .map(rowOf)
    .filter(({ way, error }) => way !== "failure" || error !== undefined);
}

// ---------------------------------------------------------------------------
// The maker of each endpoint
// ---------------------------------------------------------------------------

/** What `make` says of the first answer it finds fault with. */
function madeOf(make, { answers }) {
  for (const answer of answers) {
    const error = make(answer);
    if (error !== undefined) return describeError(error);
  }
  return undefined;
}

/** The rows that `make` words as they ended, and those it does not. */
function tried(make, rows) {
  const right = [];
  const wrong = [];
  for (const row of rows) {
    const error = madeOf(make, row);
    if (error === undefined && (!row.error || row.isUnreadable)) continue;
    const isRight = error !== undefined && sameJson(error, row.error ?? null);
    (isRight ? right : wrong).push(row);
  }
  return { right, wrong };
}

/** A maker for what `seen` has, or `undefined` when it lacks a name. */
function madeFor(factory, seen) {
  try {
    return factory(seen);
  } catch (error) {
    if (error instanceof NotInReach) return undefined;
    throw error;
  }
}

/**
 * The makers nothing speaks against, and what the others get wrong. The
 * first of them is the endpoint's; more than one means that no recorded
 * answer tells them apart.
 */
function choose(factories, seen, rows) {
  const candidates = factories
    .map((factory) => madeFor(factory, seen))
    .filter((make) => make !== undefined)
    .map((make) => ({ make, ...tried(make, rows) }));
  const fits = candidates.filter(
    ({ right, wrong }) => right.length > 0 && wrong.length === 0
  );
  if (fits.length > 0) return { makes: fits.map(({ make }) => make) };
  const least = candidates
    .map(({ wrong }) => wrong)
    .sort((a, b) => a.length - b.length)[0];
  return { makes: [], wrong: least ?? rows };
}

const WAYS = ["failure", "result", "event"];

/** The makers of one endpoint, filed in `library`. */
function makersOf(endpoint, context) {
  const { client, name, library, readings, responders } = context;
  const label = `${endpoint.method} ${endpoint.dotPath}`;
  const seen = visibleFrom(ownFunction(nodeAt(client, endpoint.accessPath)));
  const { apart } = ERROR_MAKERS[name];
  const rows = rowsOf(endpoint, readings(endpoint), responders, apart);
  const said = { method: endpoint.method, dotPath: endpoint.dotPath, odd: [] };
  for (const way of WAYS) {
    const told = rows.filter((row) => row.way === way);
    const isRaised = (row) => row.error !== undefined && !row.isUnreadable;
    if (!told.some(isRaised)) continue;
    const factories = ERROR_MAKERS[name][way] ?? [];
    const { makes, wrong } = choose(factories, seen, told);
    const places = makes.map((make) => library.function(make, label));
    if (places.length > 0) said[way] = places;
    said.odd.push(...(wrong ?? []).map((row) => row.name));
  }
  return said;
}

/**
 * Give the endpoint the first of the makers that fit, and say where another
 * one that is not the same fits as well.
 */
function settle(endpoint, name, placeOf) {
  const { method, dotPath } = endpoint;
  for (const way of WAYS.filter((each) => endpoint[each] !== undefined)) {
    const places = endpoint[way].map(placeOf);
    [endpoint[way]] = places;
    if (new Set(places).size === 1) continue;
    console.warn(
      `${name} ${method} ${dotPath}: no answer tells its makers of a ${way} apart`
    );
  }
}

async function main() {
  const responders = loadResponders();
  await forEachProvider("failures", process.argv.slice(2), async (probed) => {
    const { name, factory, options, endpoints } = probed;
    const library = new Library();
    const client = factory({ ...options, fetch: () => undefined });
    const readings = loadReadings(name);
    const context = { client, name, library, readings, responders };
    const hasMakers = ERROR_MAKERS[name] !== undefined;
    const told = (hasMakers ? endpoints : []).map((endpoint) =>
      makersOf(endpoint, context)
    );
    const helpers = await helpersOf(name, PROVIDERS[name], library);
    const { functions, values, placeOf } = library.compact();
    for (const one of told) settle(one, name, placeOf);
    const placed = helpers.map(({ call, ...helper }) =>
      call === undefined ? helper : { ...helper, call: placeOf(call) }
    );
    return { code: { functions, values }, helpers: placed, endpoints: told };
  });
}

await main();
