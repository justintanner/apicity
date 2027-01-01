// Loaded by every worker before its test file (see ../vitest.config.mjs).
// It puts the guards in place, starts listening to Polly, and tells the
// recorder which test is running.
import { afterAll, afterEach, beforeEach, expect } from "vitest";

import { repoRelative } from "../lib/paths.mjs";
import {
  guardFetch,
  guardSockets,
  lockRecordings,
  requireReplayMode,
} from "./guards.mjs";
import { watchPolly } from "./polly.mjs";
import { openSink } from "./sink.mjs";
import { beginFile, endFile, enterTest, flush, leaveTest } from "./state.mjs";

/** The test file this worker is about to run, relative to the repository. */
function testFile() {
  const absolute = expect.getState().testPath;
  if (typeof absolute !== "string") {
    throw new Error("trace: vitest did not say which test file this is");
  }
  return repoRelative(absolute);
}

/** "suite > nested suite > test", the name vitest reports a test under. */
function testName(task) {
  if (typeof task.fullTestName === "string") return task.fullTestName;
  const names = [];
  for (let node = task; node && node.type !== undefined; node = node.suite) {
    if (node.name && node !== task.file) names.unshift(node.name);
  }
  return names.join(" > ");
}

const file = testFile();
openSink(file);
beginFile(file);
requireReplayMode();
guardFetch();
guardSockets();
lockRecordings();
watchPolly();

// Hooks of a setup file run before the test file's own `beforeEach` hooks
// and after its `afterEach` hooks, so a call made in either belongs to the
// test, and the flush happens when the test's own cleanup is over.
beforeEach(({ task }) => {
  enterTest(testName(task));
});

afterEach(async () => {
  await flush();
  leaveTest();
});

afterAll(async () => {
  await endFile();
});
