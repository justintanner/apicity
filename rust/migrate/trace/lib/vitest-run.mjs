// Starts vitest on the suite with the trace config and waits for it.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

import { REPO, TRACE_DIR } from "./paths.mjs";

const VITEST_BIN = path.join(REPO, "node_modules/vitest/vitest.mjs");
const TRACE_CONFIG = path.join(TRACE_DIR, "vitest.config.mjs");

/**
 * Run the test files matching `filters`. Vitest's own output goes to
 * `logFile` and its JSON report to `reportFile`. Resolves with the exit code:
 * 0 when every test passed.
 */
export function runVitest({ env, filters, reportFile, logFile, maxWorkers }) {
  const args = [
    VITEST_BIN,
    "run",
    "--config",
    TRACE_CONFIG,
    "--reporter=dot",
    "--reporter=json",
    `--outputFile.json=${reportFile}`,
    ...(maxWorkers ? [`--maxWorkers=${maxWorkers}`] : []),
    ...filters,
  ];
  const log = fs.openSync(logFile, "w");
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, {
      cwd: REPO,
      env,
      stdio: ["ignore", log, log],
    });
    child.on("error", reject);
    child.on("close", (code, signal) => {
      fs.closeSync(log);
      resolve({ code, signal });
    });
  });
}
