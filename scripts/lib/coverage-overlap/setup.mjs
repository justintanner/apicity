// Setup file added by vitest.config.mjs: marks each test's coverage window.
// A dump taken before the test closes the file-level window (import time,
// beforeAll hooks, the previous test's leftovers); the dump after it is the
// test's own (its beforeEach/afterEach hooks included: this file's hooks
// run first before and last after, Vitest's default "stack" order).
import { afterEach, beforeEach } from "vitest";

const KEY = Symbol.for("apicity.coverage-overlap");

beforeEach(async (context) => {
  await globalThis[KEY]?.mark?.("between", context.task);
});

afterEach(async (context) => {
  await globalThis[KEY]?.mark?.("test", context.task);
});
