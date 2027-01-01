// Calls whose requests get no answer: `fetch` fails, never returns, or its
// answer breaks off half way, or the caller gives up waiting.
//
// Time stands still while such a call runs. Its timers are only noted, and
// they run out when nothing else can happen any more.
import {
  answerAt,
  describeError,
  describeValue,
  makeResponse,
} from "./capture.mjs";

/** What `fetch` says when a connection fails, and when one breaks. */
export const LOST = "zz fetch failed";
export const BROKEN = "zz terminated";
/** What a caller gives as the reason to end a call, when it gives one. */
export const REASON = "zz the caller is done";
/** The status line of the error answer that breaks off. */
export const FAILED = { status: 503, statusText: "zz Not Now" };
/** What an error of a package's own class is made with. */
const OWN = ["zz own", 418, { zz: "zz_own" }, "zz_code"];

/** An error of a package's own class, as its caller's `fetch` may raise one. */
export const ownError = (Class) => new Class(...OWN);

const failure = () => ({
  ...FAILED,
  headers: { "content-type": "application/json" },
  text: JSON.stringify({ error: { message: "zz failure" } }),
});
const bare = (answer) => ({ ...answer, headers: {} });

/**
 * Each way a request can go unanswered: the `kind` of silence, and what
 * stands in the place of its usual answer. With `hasSignal` the caller could
 * end the call and does not; `reason` is what one gives who does.
 */
export const SILENCES = {
  lost: { kind: "lost" },
  own: { kind: "own" },
  late: { kind: "late" },
  beside: { kind: "late", hasSignal: true },
  told: { kind: "stopped", reason: REASON },
  cut: { kind: "cut" },
  withheld: { kind: "withheld" },
  failedLate: { kind: "withheld", answer: failure },
  stopped: { kind: "stopped" },
  quit: { kind: "quit" },
  failedQuit: { kind: "quit", answer: failure },
  failedCut: { kind: "cut", answer: failure },
  bareCut: { kind: "cut", answer: bare },
};

/** Whether the caller ends the call. */
const isStopping = (kind) => kind === "stopped" || kind === "quit";

/** Whether the caller must have a signal for this. */
export const needsSignal = ({ kind, hasSignal }) =>
  hasSignal === true || isStopping(kind);

/**
 * Where a function may take its caller's signal: behind all it declares,
 * behind the last argument it is given, or behind all it declares in an
 * object, `{ signal }`.
 */
export const SIGNAL_PLACES = ["declared", "last", "option"];

/** `args` with the caller's signal in one of these places. */
export function withSignal(args, shape, signal, place) {
  if (signal === undefined) return args;
  const declared = (shape?.arguments ?? []).map(({ index }) => index);
  const usual =
    (shape?.positional ?? []).length + (shape?.body === "none" ? 0 : 1);
  const at = declared.length > 0 ? 1 + Math.max(...declared) : usual;
  const out = [...args];
  while (place !== "last" && out.length < at) out.push(undefined);
  return [...out, place === "option" ? { signal } : signal];
}

/** The answers of `responder`, with that to request `step` put in place. */
export function answeringAt(responder, step, answer = (usual) => usual) {
  const usual = Array.from({ length: step + 2 }, (_, index) =>
    answerAt(responder, index)
  );
  return { script: usual.with(step, answer(usual[step])) };
}

/**
 * How long a call may do nothing before it counts as stuck: both this long
 * and this many turns of the event loop, for a machine with much to do. Once
 * its timers have run out or its caller gave up, it has little left to do.
 */
const PATIENCE = { ms: 150, turns: 3000 };
const LAST_PATIENCE = { ms: 20, turns: 400 };
/** Turns of the event loop a call gets before its timers run out. */
const QUIET_TURNS = 12;

const turn = () => new Promise((resolve) => setImmediate(resolve));

/** Replace the global timers by ones that fire when told to. */
export function installStillTimers() {
  const pending = new Map();
  let last = 0;
  let first = 1;
  globalThis.setTimeout = (fn, delay, ...args) => {
    last += 1;
    const handle = { ref: () => handle, unref: () => handle };
    pending.set(handle, { id: last, delay, fire: () => fn(...args) });
    return handle;
  };
  // Not by its number: a client also clears the timer of a stream that was
  // collected, and that one can be of an earlier installation.
  globalThis.clearTimeout = (handle) => pending.delete(handle);
  return {
    running: () =>
      [...pending.values()].map(({ id, delay }) => ({ id: id - first, delay })),
    reset() {
      pending.clear();
      first = last + 1;
    },
    expire() {
      const due = [...pending.values()];
      pending.clear();
      for (const timer of due) timer.fire();
    },
  };
}

/** What `fetch` does with a request nobody answers: wait for its signal. */
function untilAborted(signal) {
  return new Promise((_, reject) => {
    if (signal === undefined || signal === null) return;
    const stop = () => reject(signal.reason);
    if (signal.aborted) stop();
    else signal.addEventListener("abort", stop, { once: true });
  });
}

/** The answer with a body that never comes; `onRead` as for `brokenOff`. */
function withheld(response, signal, onRead) {
  if (response.body === null) return response;
  const pull = () => {
    onRead();
    return untilAborted(signal);
  };
  const body = new ReadableStream({ pull }, { highWaterMark: 0 });
  return new Response(body, response);
}

/**
 * The answer, its body broken off half way; one without a body as it is.
 * `onRead` is told when somebody starts to read it.
 */
async function brokenOff(response, onRead) {
  if (response.body === null) return response;
  const bytes = new Uint8Array(await response.arrayBuffer());
  const half = bytes.slice(0, bytes.length >> 1);
  let reads = 0;
  const body = new ReadableStream(
    {
      pull(controller) {
        reads += 1;
        if (reads === 1) onRead();
        if (reads === 1 && half.length > 0) controller.enqueue(half);
        else controller.error(new TypeError(BROKEN));
      },
    },
    { highWaterMark: 0 }
  );
  return new Response(body, response);
}

/**
 * Make the call `run(fetch, signal)` with request `step` silent in the way
 * `kind` names and those before it answered from `responder`: `lost`, `late`,
 * `stopped`, `cut`, where the answer breaks off half way, `withheld`, where
 * its body never comes, or `quit`, where the caller gives up on that body,
 * for `reason` if there is one. With `hasSignal` the caller could give up on
 * any other silence as well, and does not.
 * Returns what the call ended with, the timers that ran while the request was
 * out, whether one ran while its body was read, and whether the request went
 * out alongside an earlier one. Of kind `own` is a lost request too: `fetch`
 * raises the error `own` for it.
 */
export async function silenced({
  run,
  kind,
  step,
  responder,
  timers,
  reason,
  own,
  hasSignal = isStopping(kind),
}) {
  const seen = {
    url: undefined,
    timers: [],
    timesBody: false,
    isAlongside: false,
  };
  const caller = new AbortController();
  const isQuitting = isStopping(kind);
  let isWaiting = false;
  let asked = 0;
  let answered = 0;
  async function fetch(url, init) {
    const index = asked;
    asked += 1;
    if (index < step) {
      await turn();
      answered += 1;
      return makeResponse(answerAt(responder, index));
    }
    if (index > step) {
      // Nor does the real one send a request for a caller who gave up.
      if (init?.signal?.aborted) throw init.signal.reason;
      return makeResponse(answerAt(responder, index));
    }
    seen.url = String(url);
    seen.timers = timers.running();
    seen.isAlongside = answered < index;
    const timer = seen.timers.at(-1)?.id;
    if (kind === "lost") throw new TypeError(LOST);
    if (kind === "own") throw own;
    if (kind === "late" || kind === "stopped") {
      isWaiting = true;
      return untilAborted(init?.signal);
    }
    const answer = makeResponse(answerAt(responder, index));
    if (kind === "withheld" || kind === "quit") {
      return withheld(answer, init?.signal, () => (isWaiting = true));
    }
    return brokenOff(answer, () => {
      seen.timesBody = timers.running().some(({ id }) => id === timer);
    });
  }

  timers.reset();
  let outcome;
  const signal = hasSignal ? caller.signal : undefined;
  (async () => describeValue(await run(fetch, signal)))().then(
    (value) => (outcome = { ok: true, value }),
    (error) => (outcome = { ok: false, error: describeError(error) })
  );
  let patience = PATIENCE;
  let start = { ms: performance.now(), turns: 0 };
  const isStuck = (turns) =>
    turns - start.turns > patience.turns &&
    performance.now() - start.ms > patience.ms;
  for (let turns = 0; outcome === undefined && !isStuck(turns); turns += 1) {
    await turn();
    const isQuiet = turns % QUIET_TURNS === QUIET_TURNS - 1;
    const isEnding = isWaiting && (isQuitting || isQuiet);
    if (isQuitting && isWaiting) caller.abort(reason && new Error(reason));
    else if (isQuiet) timers.expire();
    if (isEnding && patience === PATIENCE) {
      patience = LAST_PATIENCE;
      start = { ms: performance.now(), turns };
    }
  }
  timers.reset();
  return { ...seen, outcome: outcome ?? { stuck: true } };
}
