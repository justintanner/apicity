// Vitest custom coverage provider module for `pnpm run coverage:overlap`.
//
// Worker side: one inspector session per worker process, kept on globalThis
// because Vitest imports this module through its module runner and resets
// the runner's modules between test files. V8 precise coverage resets its
// counters on every take, so the setup file (setup.mjs) takes a dump before
// each test and after it: the after-dump is that test's coverage (its own
// hooks included), everything else (import time, beforeAll/afterAll, the
// gaps between tests) is the file's own coverage. Each dump is reduced on the
// spot to the painted segments that ast-v8-to-istanbul would read, keeping
// only scripts under packages/*/src and scripts/, and written once per test
// file when Vitest takes its end-of-file coverage.
//
// Main side: overlap-provider.mjs turns those segments into istanbul units.
import inspector from "node:inspector/promises";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { segmentsOf } from "./segments.mjs";

const KEY = Symbol.for("apicity.coverage-overlap");
const root = process.env.COVERAGE_OVERLAP_ROOT ?? process.cwd();
const recordsDir = process.env.COVERAGE_OVERLAP_RECORDS;

const state = (globalThis[KEY] ??= {
  session: null,
  enabled: false,
  marks: [],
});

function inScope(url) {
  if (!url.startsWith("file://") || url.includes("/node_modules/")) {
    return false;
  }
  let file;
  try {
    file = fileURLToPath(url.split("?")[0]);
  } catch {
    return false;
  }
  const rel = path.relative(root, file).split(path.sep).join("/");
  if (rel.startsWith("../")) return false;
  if (rel.startsWith("scripts/lib/coverage-overlap/")) return false;
  return /^packages\/.+\/src\//.test(rel) || rel.startsWith("scripts/");
}

async function take() {
  const { result } = await state.session.post("Profiler.takePreciseCoverage");
  return result;
}

function fullName(task) {
  const names = [];
  for (let t = task; t && t.type !== "file" && t.name; t = t.suite) {
    names.unshift(t.name);
  }
  return names.join(" > ");
}

state.mark = async (kind, task) => {
  if (!state.session) return;
  const segments = segmentsOf(await take(), inScope);
  state.marks.push({ kind, id: task.id, name: fullName(task), segments });
};

export default {
  async startCoverage({ isolate }) {
    if (isolate === false && state.enabled) return;
    if (!state.session) {
      state.session = new inspector.Session();
      state.session.connect();
    }
    state.enabled = true;
    await state.session.post("Profiler.enable");
    await state.session.post("Profiler.startPreciseCoverage", {
      callCount: true,
      detailed: true,
    });
  },

  async takeCoverage(options) {
    const segments = segmentsOf(await take(), inScope);
    const worker = globalThis.__vitest_worker__;
    const file = worker?.filepath;
    const marks = state.marks;
    state.marks = [];
    marks.push({ kind: "after", id: null, name: null, segments });
    // After a counter reset V8 reports only the scripts that ran since, so
    // the wrapper offsets are looked up for every script any window saw.
    const startOffsets = {};
    for (const mark of marks) {
      for (const url of Object.keys(mark.segments)) {
        if (url in startOffsets) continue;
        const info = options?.moduleExecutionInfo?.get(
          path.normalize(fileURLToPath(url.split("?")[0]))
        );
        startOffsets[url] = info?.startOffset || 0;
      }
    }
    if (recordsDir && file) {
      const rel = path.relative(root, file).split(path.sep).join("/");
      const name = createHash("sha1").update(rel).digest("hex");
      fs.mkdirSync(recordsDir, { recursive: true });
      fs.writeFileSync(
        path.join(recordsDir, `${name}.json`),
        JSON.stringify({
          file: rel,
          environment:
            worker?.environment?.viteEnvironment ??
            worker?.environment?.name ??
            "ssr",
          startOffsets,
          marks,
        })
      );
    }
    // The stock per-file dump is not needed: the records above replace it.
    return { result: [] };
  },

  async stopCoverage({ isolate }) {
    if (isolate === false || !state.session) return;
    await state.session.post("Profiler.stopPreciseCoverage");
    await state.session.post("Profiler.disable");
    state.session.disconnect();
    state.session = null;
    state.enabled = false;
  },

  async getProvider() {
    const { OverlapCoverageProvider } = await import("./overlap-provider.mjs");
    return new OverlapCoverageProvider();
  },
};
