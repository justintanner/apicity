// The suite's own vitest config (tests/vitest.integration.ts) plus the
// tracer: one extra setup file, and each `@apicity/<provider>` import sent to
// a shim that wraps the provider factory. Root, includes, timeouts and every
// other alias are the suite's.
//
// Run it through `node rust/migrate/trace/run.mjs`, which sets the replay
// mode and the work directory this file insists on.
import fs from "node:fs";

import { mergeConfig } from "vitest/config";

import base from "../../../tests/vitest.integration.ts";
import { REPO, WORKER_SETUP, WORK_ENV } from "./lib/paths.mjs";
import { shimAliases, shimPlugin } from "./lib/shim-plugin.mjs";
import { readProviderSpecs, shimTargets } from "./lib/specs.mjs";

/** Replay is the only mode the tracer runs in: refuse to start otherwise. */
function requireReplayMode() {
  const mode = process.env.POLLY_MODE;
  if (mode === "replay") return;
  throw new Error(
    `trace: POLLY_MODE is ${JSON.stringify(mode)}; the tracer only replays. ` +
      "Start it with `node rust/migrate/trace/run.mjs`."
  );
}

/** The workers need somewhere to write: the runner creates it. */
function requireWorkDirectory() {
  const work = process.env[WORK_ENV];
  if (work && fs.existsSync(work)) return;
  throw new Error(
    `trace: ${WORK_ENV} does not name a directory. ` +
      "Start the tracer with `node rust/migrate/trace/run.mjs`."
  );
}

requireReplayMode();
requireWorkDirectory();

const targets = shimTargets(readProviderSpecs());
const realTargets = base.test.alias;

const config = mergeConfig(base, {
  root: REPO,
  plugins: [shimPlugin(targets, realTargets)],
});

// A shim replaces the bare package name only. The key keeps its place in the
// suite's map, so `@apicity/<provider>/zod` still matches its own entry
// first.
config.test.alias = {
  ...realTargets,
  ...shimAliases(targets, realTargets),
};

// The tracer's setup runs first: its guards are in place before the suite's
// own setup file and before any test module is imported.
config.test.setupFiles = [WORKER_SETUP, ...base.test.setupFiles];

export default config;
