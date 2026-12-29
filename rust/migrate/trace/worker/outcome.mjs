// Records what an endpoint call returned or threw, without changing what the
// test receives: the test gets the very promise, value or stream the
// endpoint produced.
//
//   - A promise is watched with a second `then`, added before the test's own
//     `await`, so the result is copied before the test continues.
//   - A returned async iterable is not read here. Its `next`, `return` and
//     `throw` are shadowed on the object itself, so each item the test pulls
//     is copied on its way through, and each step runs inside the call's
//     scope: a stream that only fetches when it is first read still has its
//     exchange attributed to the call.
import { snapshot, snapshotError } from "./encode.mjs";
import { closePins } from "./pins.mjs";
import { safely } from "./safely.mjs";
import { callScope, pendingReads, touch } from "./state.mjs";

const observedIterators = new WeakSet();

function resultOptions() {
  return { inline: false, pending: pendingReads() };
}

/** Say for each AbortSignal argument whether it aborted during the call. */
function noteAbortedSignals(record) {
  for (const { signal, node } of record.signals) {
    if (signal.aborted && !node.$signal.aborted) {
      node.$signal.abortedDuringCall = true;
    }
  }
}

/** What can only be known once the call has run: aborts and pins. */
function noteCallEffects(record) {
  noteAbortedSignals(record);
  record.pinned = closePins(record.pins);
}

function setOutcome(record, outcome) {
  noteCallEffects(record);
  record.outcome = outcome;
  touch(record);
}

/** The call threw, or its promise rejected. */
export function recordFailure(record, error) {
  setOutcome(record, { ok: false, error: snapshotError(error) });
}

function isAsyncIterable(value) {
  if (value === null || typeof value !== "object") return false;
  if (typeof ReadableStream === "function" && value instanceof ReadableStream) {
    return false;
  }
  return typeof value[Symbol.asyncIterator] === "function";
}

/** Shadow a method on the object itself, invisible to `Object.keys`. */
function defineHidden(target, key, value) {
  Object.defineProperty(target, key, {
    value,
    writable: true,
    configurable: true,
    enumerable: false,
  });
}

/** One finished step of the stream: an item, the end, or an early exit. */
function recordStep(store, method, step) {
  const { record } = store;
  const outcome = record.outcome;
  if (method === "next" && step && step.done !== true) {
    outcome.value.$asyncIterable.push(snapshot(step.value, resultOptions()));
    outcome.stream = "open";
  } else if (method === "next") {
    outcome.stream = "done";
  } else if (outcome.stream !== "done") {
    outcome.stream = method;
  }
  noteCallEffects(record);
  touch(record);
}

function recordStreamError(store, error) {
  const { record } = store;
  record.outcome.value.$error = snapshotError(error);
  record.outcome.stream = "error";
  noteCallEffects(record);
  touch(record);
}

/** Record a step now, or when its promise settles. */
function watchStep(store, method, result) {
  if (!(result instanceof Promise)) {
    recordStep(store, method, result);
    return;
  }
  result.then(
    (step) =>
      safely("record a stream step", () => recordStep(store, method, step)),
    (error) =>
      safely("record a stream error", () => recordStreamError(store, error))
  );
}

/** Run one iterator method inside the call's scope and watch its result. */
function observedMethod(store, method, real) {
  return function tracedIteratorStep(...args) {
    const result = callScope.run(store, () => Reflect.apply(real, this, args));
    safely("watch a stream step", () => watchStep(store, method, result));
    return result;
  };
}

/** Shadow `next`, `return` and `throw` on an iterator, once. */
function observeIterator(store, iterator) {
  if (iterator === null || typeof iterator !== "object") return iterator;
  if (observedIterators.has(iterator)) return iterator;
  if (!Object.isExtensible(iterator)) {
    store.record.outcome.stream = "unobserved";
    return iterator;
  }
  observedIterators.add(iterator);
  for (const method of ["next", "return", "throw"]) {
    const real = iterator[method];
    if (typeof real !== "function") continue;
    defineHidden(iterator, method, observedMethod(store, method, real));
  }
  return iterator;
}

/**
 * Watch an async iterable the call returned. `stream` says how far the test
 * read it: "unread", "open" (items read, not finished), "done", "return" or
 * "throw" (the test left early), "error" (a step rejected), or "unobserved"
 * when the object could not be watched.
 */
function observeIterable(store, iterable) {
  const { record } = store;
  setOutcome(record, {
    ok: true,
    value: { $asyncIterable: [] },
    stream: "unread",
  });
  if (!Object.isExtensible(iterable)) {
    record.outcome.stream = "unobserved";
    return;
  }
  const makeIterator = iterable[Symbol.asyncIterator];
  defineHidden(iterable, Symbol.asyncIterator, function tracedIterator() {
    const iterator = Reflect.apply(makeIterator, this, arguments);
    return observeIterator(store, iterator);
  });
  // A generator is its own iterator, and a test may call `next` on it
  // directly.
  if (typeof iterable.next === "function") observeIterator(store, iterable);
}

function recordValue(store, value) {
  if (isAsyncIterable(value)) {
    observeIterable(store, value);
    return;
  }
  setOutcome(store.record, {
    ok: true,
    value: snapshot(value, resultOptions()),
  });
}

/**
 * Record the result of a call that returned. A promise is recorded when it
 * settles; until then the record says the outcome is pending.
 */
export function observeResult(store, result) {
  if (!(result instanceof Promise)) {
    recordValue(store, result);
    return;
  }
  result.then(
    (value) => safely("record a result", () => recordValue(store, value)),
    (error) =>
      safely("record a failure", () => recordFailure(store.record, error))
  );
}
