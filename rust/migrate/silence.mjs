// What a package makes of a request that gets no answer, and how long it
// waits for one.
//
// `extract.mjs` answers every request. This script makes the same calls with
// requests that are lost, that run out of time, whose answers break off half
// way, or whose caller gives up, and writes what each call ends with to
// `rust/spec/raw/silence/<provider>.json` for `infer.mjs`.
//
// Run after `extract.mjs`:  node rust/migrate/silence.mjs [provider ...]
// First: it empties the environment some packages look into.
import { callerOf, forEachProvider, loadResponders } from "./lib/again.mjs";

import { describeError, installDeterminism } from "./lib/capture.mjs";
import {
  answeringAt,
  installStillTimers,
  needsSignal,
  ownError,
  SIGNAL_PLACES,
  silenced,
  SILENCES,
} from "./lib/silence.mjs";

/** A timeout no package has as its own. */
const ODD_TIMEOUT = 1234;

function isStream(probe) {
  return Array.isArray(probe.outcome?.value?.$asyncIterable);
}

function sentCount(probe) {
  return probe.requests?.length ?? 0;
}

const BODILESS = new Set([204, 205, 304]);

function answersOf(probe, responders) {
  const responder = probe.responder ?? responders[probe.response];
  return responder.script ?? [responder];
}

/** Whether an answer of the probe has no body to break off. */
function isBodiless(probe, responders) {
  return answersOf(probe, responders).some(({ status }) =>
    BODILESS.has(status)
  );
}

/** Whether every answer of the probe is a good one. */
function isSound(probe, responders) {
  return answersOf(probe, responders).every(({ status }) => status < 400);
}

/** Probes whose call went the usual way: every request sent and answered. */
function usualProbes({ probes }, responders) {
  return probes.filter(
    (probe) =>
      sentCount(probe) > 0 &&
      probe.outcome?.ok === true &&
      probe.setting === undefined &&
      !isBodiless(probe, responders) &&
      !/^(without|blank|option|base)@?/.test(probe.name)
  );
}

const sizeOf = (probe) => JSON.stringify(probe.input ?? null).length;

/** The fewest fields first: a short input says as much as a long one. */
function shortest(probes) {
  return probes.toSorted((a, b) => sizeOf(a) - sizeOf(b))[0];
}

/**
 * The calls worth silencing: the one with most requests, and a stream. A bad
 * answer among them would show in what the call ends with, so it is only
 * taken when the package asks more than once for no other reason.
 */
function callsOf(endpoint, responders) {
  const usual = usualProbes(endpoint, responders);
  const plain = usual.filter((probe) => !isStream(probe));
  const sound = plain.filter((probe) => isSound(probe, responders));
  const asked = sound.some((probe) => sentCount(probe) > 1) ? sound : plain;
  const most = Math.max(0, ...asked.map(sentCount));
  const longest = asked.filter((probe) => sentCount(probe) === most);
  return {
    plain: shortest(longest),
    fullest: longest.toSorted((a, b) => sizeOf(b) - sizeOf(a))[0],
    stream: shortest(usual.filter(isStream)),
  };
}

const isEnded = ({ outcome }) =>
  outcome.stuck === undefined && outcome.error !== undefined;

/**
 * Where the endpoint takes its caller's signal: the first place where one
 * ends the call. `undefined` when it takes none.
 */
async function signalPlaceOf(context, endpoint, probe) {
  if (endpoint.gate === "sdk") return undefined;
  const { timers, responders } = context;
  const usual = probe.responder ?? responders[probe.response];
  const responder = answeringAt(usual, 0);
  const callWith = callerOf(context, endpoint, probe, {});
  const how = { kind: "stopped", step: 0, responder, timers };
  for (const place of SIGNAL_PLACES) {
    if (isEnded(await silenced({ run: callWith(place), ...how }))) return place;
  }
  return undefined;
}

/** The class of the error a call ended with, or its package's first. */
function classOf({ errorClasses }, { error }) {
  const isNamed = ({ name }) => name === error?.name;
  return errorClasses.find(isNamed) ?? errorClasses[0];
}

/** The timer of a request sent alongside this one is not this one's. */
const ownTimers = ({ timers, isAlongside }) =>
  isAlongside ? timers.slice(-1) : timers;

/**
 * What the call ends with for each of the silences in `names` of request
 * `step`, those left out that say nothing here, and the timer meanwhile.
 */
async function silenceAt(context, endpoint, probe, names, { step, place }) {
  const { timers, responders } = context;
  const usual = probe.responder ?? responders[probe.response];
  const run = callerOf(context, endpoint, probe, probe.own ?? {})(place);
  const said = {};
  let raised;
  for (const name of names) {
    const { answer, ...way } = SILENCES[name];
    // `lost` and `cut` come first: they say what else there is to ask.
    if (way.kind === "withheld" && !said.cut.timesBody) continue;
    if (name === "beside" && said.lost.timers.length === 0) continue;
    if (needsSignal(way) && place === undefined) continue;
    const responder = answeringAt(usual, step, answer);
    const own =
      name === "own"
        ? ownError(classOf(context, said.lost.outcome))
        : undefined;
    // As it came: the package may mark it.
    if (own !== undefined) raised = describeError(own);
    said[name] = await silenced({ run, step, responder, timers, own, ...way });
  }
  return {
    url: said.lost.url,
    raised,
    timers: ownTimers(said.lost),
    timesBody: said.cut?.timesBody,
    ...Object.fromEntries(
      Object.entries(said).map(([name, { outcome }]) => [name, outcome])
    ),
  };
}

/** All there is to say of request `step`, with other timeouts as well. */
async function silencesAt(context, endpoint, probe, how) {
  const names = Object.keys(SILENCES);
  const said = await silenceAt(context, endpoint, probe, names, how);
  const timed = [];
  for (const timeout of [ODD_TIMEOUT, 0]) {
    const other = { ...probe, own: { timeout } };
    const timers = ["lost", "beside"];
    const seen = await silenceAt(context, endpoint, other, timers, how);
    timed.push({ options: { timeout }, ...seen });
  }
  return { ...said, timed };
}

/** What the first request says of `names` when `probe` is made with `body`. */
async function saidWith(context, endpoint, probe, { body, place, names }) {
  const input = { ...probe.input, body };
  const other = { ...probe, input };
  const how = { step: 0, place };
  return { input, ...(await silenceAt(context, endpoint, other, names, how)) };
}

/**
 * The fields of a request that change how long the package waits: each with
 * the `input` that has it and the timers of that call.
 */
async function heldBy(context, endpoint, { plain, fullest }, place) {
  const say = (probe, body, names = ["lost"]) =>
    saidWith(context, endpoint, probe, { body, place, names });
  const usual = await say(plain, plain.input.body);
  const { body } = fullest.input;
  const isUsual = ({ timers }) => timers[0]?.delay === usual.timers[0]?.delay;
  if (isUsual(await say(fullest, body))) return [];
  const held = [];
  for (const [field, value] of Object.entries(body ?? {})) {
    const other = { ...plain.input.body, [field]: value };
    if (isUsual(await say(plain, other))) continue;
    const seen = await say(plain, other, ["lost", "beside"]);
    held.push({ field, value, ...seen });
  }
  if (held.length === 0) {
    throw new Error(`${endpoint.dotPath}: what does its timer depend on?`);
  }
  return held;
}

async function silenceOf(context, endpoint) {
  const calls = callsOf(endpoint, context.responders);
  const { plain, stream } = calls;
  const first = plain ?? stream;
  const place = first && (await signalPlaceOf(context, endpoint, first));
  const steps = [];
  for (let step = 0; plain && step < sentCount(plain); step += 1) {
    steps.push(await silencesAt(context, endpoint, plain, { step, place }));
  }
  return {
    method: endpoint.method,
    dotPath: endpoint.dotPath,
    signal: place,
    probe: plain?.name,
    steps,
    held: plain ? await heldBy(context, endpoint, calls, place) : [],
    stream: stream && {
      probe: stream.name,
      ...(await silencesAt(context, endpoint, stream, { step: 0, place })),
    },
  };
}

async function main() {
  installDeterminism();
  const timers = installStillTimers();
  const responders = loadResponders();
  await forEachProvider("silence", process.argv.slice(2), async (probed) => {
    const context = { ...probed, timers, responders };
    const said = [];
    for (const endpoint of probed.endpoints) {
      said.push(await silenceOf(context, endpoint));
    }
    return said;
  });
}

await main();
