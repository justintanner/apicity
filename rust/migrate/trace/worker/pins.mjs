// What a pinned clock and pinned randomness told an endpoint call. A signed
// request (the Polymarket CLOB headers) depends on both, so a test that
// checks one mocks `Date.now` and `Math.random`, and whoever rebuilds the
// request needs the same values. Nothing is recorded for a call made under
// the real clock: wall time would only make the trace differ between runs.
//
// The values are read from the mocks' own record of what they returned
// during the call. The mocks are never called from here: a call the test did
// not make would show in its call counts and could use up a queued value.
// Fake timers are not read either: a fake clock starts at the real time
// unless the test sets it, and nothing says which of the two happened.
import { vi } from "vitest";

function mockResults(candidate) {
  return vi.isMockFunction(candidate) ? candidate.mock.results : undefined;
}

/** Where each mock's list of results stands before the call runs. */
export function openPins() {
  return {
    now: mockResults(Date.now)?.length,
    random: mockResults(Math.random)?.length,
  };
}

/** The numbers a mock returned since `mark`, without repeats in a row. */
function returnedSince(candidate, mark) {
  const results = mockResults(candidate);
  if (results === undefined || mark === undefined) return [];
  const values = [];
  for (const result of results.slice(mark)) {
    if (result.type !== "return" || typeof result.value !== "number") continue;
    if (values[values.length - 1] !== result.value) values.push(result.value);
  }
  return values;
}

/** One value as itself, several as the list of them, none as undefined. */
function oneOrMany(values) {
  if (values.length === 0) return undefined;
  return values.length === 1 ? values[0] : values;
}

/**
 * `{ now, random }` with what the call was told, or undefined when it read
 * neither a pinned clock nor pinned randomness.
 */
export function closePins(marks) {
  const now = oneOrMany(returnedSince(Date.now, marks.now));
  const random = oneOrMany(returnedSince(Math.random, marks.random));
  if (now === undefined && random === undefined) return undefined;
  const pinned = {};
  if (now !== undefined) pinned.now = now;
  if (random !== undefined) pinned.random = random;
  return pinned;
}
