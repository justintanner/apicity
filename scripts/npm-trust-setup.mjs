#!/usr/bin/env node

/**
 * Configure npm trusted publishing in bulk for `@apicity/*` packages with
 * field-by-field read-back verification (npm plan ac-ekwifd, section B step 3;
 * ac-m4zesi).
 *
 * Operator-only script: run on your own computer in your own `npm login`
 * session with WebAuthn 2FA, on a day with a release that night (a newly
 * created trusted publisher expires unless a release publishes through it
 * within 48 hours). Runs with plain `node` (>= 20) from a fresh clone without
 * `pnpm install` or `node_modules`.
 *
 * Usage:
 *   node scripts/npm-trust-setup.mjs                         dry run, all workspace packages
 *   node scripts/npm-trust-setup.mjs @apicity/openai ...     dry run, named packages only
 *   node scripts/npm-trust-setup.mjs --apply                 configure all workspace packages
 *   node scripts/npm-trust-setup.mjs --apply --environment-checked
 *   node scripts/npm-trust-setup.mjs --apply --replace       also replace differing publishers
 *   node scripts/npm-trust-setup.mjs --apply --renew         revoke & recreate matching publishers
 *
 * Flags:
 *   --apply                Execute write commands. Without this flag, runs as a
 *                          dry run that changes nothing and prints every
 *                          command it would run.
 *   --environment-checked  Required with --apply only when `gh` is not installed
 *                          or not signed in, confirming you verified in GitHub
 *                          Settings -> Environments that `npm-publish` exists
 *                          with Selected branches = `stable` only. Cannot
 *                          override a live negative check from `gh`.
 *   --replace              With --apply, revoke differing existing trusted
 *                          publishers (`npm trust revoke <name> --id=<id>`)
 *                          before creating the expected GitHub publisher.
 *                          Without --replace, existing differing publishers are
 *                          never replaced or deleted (reported as `differs`).
 *   --renew                With --apply, revoke a matching stored publisher by
 *                          its id and create it again (for an expired
 *                          publisher after 48 hours without a release; reported
 *                          as `renewed`). Without --renew, matching publishers
 *                          are left untouched (`already set`).
 *   -h, --help             Print this usage summary and exit 0.
 *
 * Exit codes:
 *    0  ok — dry run printed, or (with --apply) every package's trusted
 *       publisher is `set`, `renewed`, or `already set` after read-back
 *    1  verification or operation failure — at least one package is `not on npm`,
 *       `differs`, `failed`, or `unreadable`
 *    2  precondition failure — npm unavailable, `npm whoami` failed, GitHub
 *       environment `npm-publish` missing/wrong/unchecked, or workspace
 *       manifests unreadable
 *   64  usage error — unknown flag, invalid/duplicate package name, or empty
 *       package list
 */

import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

import {
  OPERATOR_EXIT,
  createDefaultRunner,
  createDefaultSink,
  runTrustSetup,
} from "./lib/npm-trust.mjs";

const USAGE = `Usage: node scripts/npm-trust-setup.mjs [--apply] [--environment-checked] [--replace] [--renew] [@apicity/<name> ...]

Default is a DRY RUN that changes nothing and prints every command it would run.
Existing differing publishers are never replaced or deleted unless --replace is passed with --apply.
Matching publishers are never revoked and recreated unless --renew is passed with --apply.

Exit codes:
   0  ok (dry run printed, or every package is set, renewed, or already set after read-back)
   1  verification or operation failure (not on npm, differs, failed, or unreadable)
   2  precondition failure (npm missing, npm whoami failed, or GitHub environment npm-publish check failed)
  64  usage error (bad flags or invalid package name)`;

const REPO_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  ".."
);

async function main() {
  const result = await runTrustSetup({
    argv: process.argv.slice(2),
    repoRoot: REPO_ROOT,
    run: createDefaultRunner(),
    sleep,
    interactiveTty: Boolean(process.stdin.isTTY && process.stdout.isTTY),
    // Each line prints the moment it is logged (errors to stderr), so the
    // operator sees the sign-in, the environment verdict, and per-package
    // progress between npm's own prompts.
    sink: createDefaultSink(),
  });

  if (result.help) {
    console.log(USAGE);
    process.exit(OPERATOR_EXIT.OK);
  }

  process.exit(result.exitCode);
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  await main();
}
