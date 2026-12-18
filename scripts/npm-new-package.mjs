#!/usr/bin/env node

/**
 * Bootstrap a brand-new `@apicity/*` package on npm (no-token variant): publish
 * a minimal `0.0.0` placeholder from the operator's own `npm login` session and
 * configure its GitHub Actions trusted publisher with read-back verification
 * (npm plan ac-ekwifd, section C no-token alternative; ac-m4zesi).
 *
 * Operator-only script: run on your own computer in your own `npm login`
 * session with WebAuthn 2FA. If the package already exists on npm, publishing
 * is skipped and the script proceeds directly to the trusted-publisher step so
 * re-running after a partial first run is safe. The placeholder is published
 * only on a positive not-found answer (`E404` naming the package); any other
 * failure of `npm view` (a timeout, another error code, an empty answer) stops
 * the run with exit 1 before anything is published. Runs with plain `node`
 * (>= 20) from a fresh clone without `pnpm install` or `node_modules`.
 *
 * Usage:
 *   node scripts/npm-new-package.mjs @apicity/<name>                  dry run
 *   node scripts/npm-new-package.mjs --apply @apicity/<name>          publish + trust
 *   node scripts/npm-new-package.mjs --apply --environment-checked @apicity/<name>
 *   node scripts/npm-new-package.mjs --apply --replace @apicity/<name>
 *   node scripts/npm-new-package.mjs --apply --renew @apicity/<name>
 *
 * Flags:
 *   --apply                Execute write commands (placeholder publish if absent
 *                          and trusted-publisher setup). Without this flag,
 *                          runs as a dry run that changes nothing and prints
 *                          every command it would run.
 *   --environment-checked  Required with --apply only when `gh` is not installed
 *                          or not signed in, confirming you verified in GitHub
 *                          Settings -> Environments that `npm-publish` exists
 *                          with Selected branches = `stable` only. Cannot
 *                          override a live negative check from `gh`.
 *   --replace              With --apply, revoke a differing existing trusted
 *                          publisher (`npm trust revoke <name> --id=<id>`)
 *                          before creating the expected GitHub publisher.
 *                          Without --replace, an existing differing publisher
 *                          is never replaced or deleted (reported as `differs`).
 *   --renew                With --apply, revoke a matching stored publisher by
 *                          its id and create it again (for an expired
 *                          publisher after 48 hours without a release; reported
 *                          as `renewed`). Without --renew, matching publishers
 *                          are left untouched (`already set`).
 *   -h, --help             Print this usage summary and exit 0.
 *
 * Exit codes:
 *    0  ok — dry run printed, or (with --apply) the package is on npm and its
 *       trusted publisher is `set`, `renewed`, or `already set` after read-back
 *    1  verification or operation failure — registry check (`npm view`) failed
 *       with anything but a not-found answer, placeholder publish failed,
 *       package did not appear on npm, or trusted-publisher read-back is
 *       `differs`, `failed`, or `unreadable`
 *    2  precondition failure — npm unavailable, `npm whoami` failed, GitHub
 *       environment `npm-publish` missing/wrong/unchecked, or repository
 *       `LICENSE` / `package.json` license missing
 *   64  usage error — unknown flag, missing/extra arguments, or package name
 *       not matching `@apicity/<lowercase-kebab>`
 */

import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

import {
  OPERATOR_EXIT,
  createDefaultRunner,
  createDefaultSink,
  runNewPackage,
} from "./lib/npm-trust.mjs";

const USAGE = `Usage: node scripts/npm-new-package.mjs [--apply] [--environment-checked] [--replace] [--renew] @apicity/<name>

Default is a DRY RUN that changes nothing and prints every command it would run.
Existing differing publishers are never replaced or deleted unless --replace is passed with --apply.
Matching publishers are never revoked and recreated unless --renew is passed with --apply.

Exit codes:
   0  ok (dry run printed, or package is on npm and trusted publisher is set, renewed, or already set)
   1  verification or operation failure (registry check failed, publish failed, visibility timeout, differs, failed, or unreadable)
   2  precondition failure (npm missing, npm whoami failed, GitHub environment npm-publish check failed, or LICENSE missing)
  64  usage error (bad flags or invalid package name)`;

const REPO_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  ".."
);

async function main() {
  const result = await runNewPackage({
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
