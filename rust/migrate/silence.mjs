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

import { installDeterminism } from "./lib/capture.mjs";
import {
  answeringAt,
  installStillTimers,
  isStopping,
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

/** Whether an answer of the probe has no body to break off. */
function isBodiless(probe, responders) {
  const responder = probe.responder ?? responders[probe.response];
  const answers = responder.script ?? [responder];
  return answers.some(({ status }) => BODILESS.has(status));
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

/** The fewest fields first: a short input says as much as a long one. */
function shortest(probes) {
  const size = (probe) => JSON.stringify(probe.input ?? null).length;
  return [...probes].sort((a, b) => size(a) - size(b))[0];
}

/** The calls worth silencing: the one with most requests, and a stream. */
function callsOf(endpoint, responders) {
  const usual = usualProbes(endpoint, responders);
  const plain = usual.filter((probe) => !isStream(probe));
  const most = Math.max(0, ...plain.map(sentCount));
  const longest = shortest(plain.filter((probe) => sentCount(probe) === most));
  return { plain: longest, stream: shortest(usual.filter(isStream)) };
}

/** A caller that gives up, its signal in either place it may go. */
async function stoppedCall(callWith, how) {
  const first = await silenced({ run: callWith(true), ...how });
  const isRight =
    first.outcome.stuck === undefined && first.outcome.error !== undefined;
  return isRight ? first : silenced({ run: callWith(false), ...how });
}

/** What the call ends with for each way request `step` can go unanswered. */
async function silenceAt(context, endpoint, probe, step) {
  const { timers, responders } = context;
  const responder = probe.responder ?? responders[probe.response];
  const callWith = callerOf(context, endpoint, probe, {});
  const isStoppable = endpoint.gate !== "sdk";
  const said = {};
  for (const [name, { kind, answer }] of Object.entries(SILENCES)) {
    // `lost` and `cut` come first: they say what else there is to ask.
    if (kind === "withheld" && !said.cut.timesBody) continue;
    if (isStopping(kind) && !isStoppable) continue;
    const answers = answeringAt(responder, step, answer);
    const how = { kind, step, responder: answers, timers };
    said[name] = isStopping(kind)
      ? await stoppedCall(callWith, how)
      : await silenced({ run: callWith(false), ...how });
  }
  const patient = callerOf(context, endpoint, probe, { timeout: ODD_TIMEOUT });
  const odd = await silenced({
    run: patient(false),
    kind: "lost",
    step,
    responder,
    timers,
  });
  // The timer of a request sent alongside this one is not this one's.
  const own = ({ timers, isAlongside }) =>
    isAlongside ? timers.slice(-1) : timers;
  return {
    url: said.lost.url,
    timers: own(said.lost),
    oddTimers: own(odd),
    timesBody: said.cut.timesBody,
    ...Object.fromEntries(
      Object.entries(said).map(([name, { outcome }]) => [name, outcome])
    ),
  };
}

async function silenceOf(context, endpoint) {
  const { plain, stream } = callsOf(endpoint, context.responders);
  const steps = [];
  for (let step = 0; plain && step < sentCount(plain); step += 1) {
    steps.push(await silenceAt(context, endpoint, plain, step));
  }
  return {
    method: endpoint.method,
    dotPath: endpoint.dotPath,
    probe: plain?.name,
    steps,
    stream: stream && {
      probe: stream.name,
      ...(await silenceAt(context, endpoint, stream, 0)),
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
