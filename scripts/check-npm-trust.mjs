#!/usr/bin/env node

/**
 * Prove that every package has a working npm trusted publisher, without
 * publishing anything (npm plan ac-ekwifd, section J; ac-0hjvkl).
 *
 *   pnpm run check:npm-trust                    every public package here
 *   pnpm run check:npm-trust -- @apicity/x ...  only these names
 *   pnpm run check:npm-trust -- --timeout-minutes 30
 *
 * It dispatches `.github/workflows/release.yml` in `preflight` mode on
 * `stable`, waits for the run, downloads the run's table and prints it.
 *
 *   0  every package is on npm and its token exchange answered 201
 *   1  a package npm has has no working trusted publisher
 *   2  GitHub or the registry could not be reached (nothing proven)
 *   3  a package is not on npm yet
 *  64  bad arguments
 *
 * This starts a real workflow run, so it is not part of ci:local,
 * dev:preflight, ci.yml or the release formula. It needs `gh` with
 * permission to dispatch workflows in this repository. It handles no npm
 * token: the run's own OIDC exchange is the proof.
 *
 * All I/O lives here; `scripts/lib/check-npm-trust.mjs` decides every
 * verdict.
 */

import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { promisify } from "node:util";

import {
  RELEASE_REF,
  RELEASE_WORKFLOW,
  TRUST_ARTIFACT,
  TRUST_EXIT,
  TRUST_TABLE_FILE,
  classifyTrustRun,
  parseCheckArgs,
  parseRunUrl,
  parseTrustTable,
  renderTrustMessage,
} from "./lib/check-npm-trust.mjs";
import { readPublishablePackages } from "./lib/release-npm.mjs";

const execFileAsync = promisify(execFile);

const GH_TIMEOUT_MS = 60_000;
const POLL_MS = 10_000;

async function gh(args) {
  try {
    const { stdout, stderr } = await execFileAsync("gh", args, {
      timeout: GH_TIMEOUT_MS,
      maxBuffer: 16 * 1024 * 1024,
    });
    return { ok: true, stdout, stderr };
  } catch (error) {
    return {
      ok: false,
      reason:
        String(error?.stderr ?? "")
          .trim()
          .split("\n")[0]
          .slice(0, 200) || `gh exited ${error?.code ?? "with an error"}`,
    };
  }
}

async function dispatch(names) {
  const result = await gh([
    "workflow",
    "run",
    RELEASE_WORKFLOW,
    "--ref",
    RELEASE_REF,
    "-f",
    "mode=preflight",
    "-f",
    `packages=${names.join(" ")}`,
  ]);

  if (!result.ok) {
    return { ok: false, reason: result.reason };
  }

  const run = parseRunUrl(`${result.stdout}\n${result.stderr}`);

  return run
    ? { ok: true, ...run }
    : { ok: false, reason: "gh did not print the created run's URL" };
}

async function waitForRun(runId, deadline) {
  let last = null;

  while (Date.now() < deadline) {
    const result = await gh([
      "run",
      "view",
      runId,
      "--json",
      "status,conclusion",
    ]);

    if (result.ok) {
      try {
        last = JSON.parse(result.stdout);
      } catch {
        // An unreadable answer is retried like a missing one.
      }

      if (last?.status === "completed") {
        return last;
      }
    }

    await sleep(POLL_MS);
  }

  return last ? { ...last, timedOut: true } : null;
}

async function downloadTable(runId) {
  const dir = mkdtempSync(join(tmpdir(), "apicity-npm-trust-"));

  try {
    const result = await gh([
      "run",
      "download",
      runId,
      "--name",
      TRUST_ARTIFACT,
      "--dir",
      dir,
    ]);

    if (!result.ok) {
      return null;
    }

    return parseTrustTable(readFileSync(join(dir, TRUST_TABLE_FILE), "utf8"));
  } catch {
    return null;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

async function main() {
  const args = parseCheckArgs(process.argv.slice(2));

  if (args.help) {
    console.log(
      "usage: pnpm run check:npm-trust [-- [--timeout-minutes <n>] [@apicity/<name> ...]]"
    );
    process.exit(0);
  }

  if (args.error) {
    console.error(`check:npm-trust: ${args.error}`);
    process.exit(TRUST_EXIT.USAGE);
  }

  const requested =
    args.names.length > 0
      ? args.names
      : readPublishablePackages(process.cwd()).map((pkg) => pkg.name);
  const deadline = Date.now() + args.timeoutMinutes * 60_000;

  const dispatched = await dispatch(requested);
  const run = dispatched.ok
    ? await waitForRun(dispatched.runId, deadline)
    : null;
  const table =
    run?.status === "completed" ? await downloadTable(dispatched.runId) : null;

  const result = classifyTrustRun({
    requested,
    dispatch: dispatched,
    run,
    table,
  });

  console.log(renderTrustMessage(result));
  process.exit(result.exitCode);
}

main().catch((error) => {
  console.error(
    `check:npm-trust failed unexpectedly (${error?.code ?? error?.name ?? "unknown"})`
  );
  process.exit(TRUST_EXIT.UNREACHABLE);
});
