/**
 * Shared logic for the operator-run npm trusted publishing scripts
 * (npm plan ac-ekwifd, sections B, C, H, and J; no-token variant; ac-m4zesi):
 *
 * - `scripts/npm-trust-setup.mjs`: bulk trusted-publisher setup with read-back.
 * - `scripts/npm-new-package.mjs`: placeholder publish + trusted-publisher
 *   setup for a brand-new `@apicity/*` package from the operator's own
 *   `npm login` session.
 *
 * Pure Node built-ins only (plus `scripts/lib/release-npm.mjs` and
 * `scripts/lib/check-npm-trust.mjs`, which themselves use only Node built-ins),
 * so both scripts run with plain `node` (>= 20) from a fresh clone with
 * nothing installed.
 *
 * Command execution (`run`), sleeping (`sleep`), and the output sink (`sink`)
 * are injected so unit tests never call npm, gh, or the network, never sleep,
 * and can see each line at the moment it is logged. Every logged line goes to
 * the sink at once (stdout, or stderr for an error) and is also returned in
 * `result.lines`.
 *
 * Output shape of `npm trust list <pkg> --json` (verified directly against
 * npm@11.21.3 and npm@12.2.3 source in `lib/commands/trust/list.js`,
 * `lib/commands/trust/github.js`, and `lib/trust-cmd.js`):
 * - 0 configs: empty stdout (dialogue is suppressed under `--json`).
 * - 1 config: a single flat JSON object `{ id?, type, file, repository,
 *   environment?, permissions }` (NOT wrapped in an array, and flattened via
 *   `bodyToOptions` rather than the raw registry API `claims` object).
 * - 2+ configs: multiple concatenated pretty-printed JSON objects separated by
 *   blank lines (NOT a JSON array).
 * - A JSON array `[]` / `[...]` is also accepted in case a future npm release
 *   wraps the output in an array.
 * - Anything else fails closed as unreadable.
 */

import { execFile, spawn } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { PACKAGE_NAME_PATTERN } from "./check-npm-trust.mjs";
import { npmVersionOk, readPublishablePackages } from "./release-npm.mjs";

export const REPO = "justintanner/apicity";
export const REPO_URL = "git+https://github.com/justintanner/apicity.git";
export const WORKFLOW_FILE = "release.yml";
export const GITHUB_ENVIRONMENT = "npm-publish";
export const EXPECTED_DEPLOYMENT_BRANCH = "stable";
export const MIN_NPM_TRUST_VERSION = "11.15.0";
export const PINNED_NPM_SPEC = "npm@11.21.3";
export const TRUST_PAUSE_MS = 2_000;
export const PLACEHOLDER_VERSION = "0.0.0";
export const VISIBILITY_WAIT_MINUTES = 30;
export const VISIBILITY_POLL_MS = 10_000;
export const VISIBILITY_MAX_ATTEMPTS =
  (VISIBILITY_WAIT_MINUTES * 60_000) / VISIBILITY_POLL_MS + 1;
export const VISIBILITY_PROGRESS_INTERVAL_MS = 60_000;
const MAX_CAPTURED_STDERR = 1024 * 1024;

export const EXPECTED_PERMISSIONS = Object.freeze([
  "createPackage",
  "createStagedPackage",
]);

export const EXPECTED_TRUST_CONFIG = Object.freeze({
  type: "github",
  repository: REPO,
  file: WORKFLOW_FILE,
  environment: GITHUB_ENVIRONMENT,
  permissions: EXPECTED_PERMISSIONS,
});

export const OPERATOR_EXIT = Object.freeze({
  OK: 0,
  FAILED: 1,
  PRECONDITION: 2,
  USAGE: 64,
});

export const ROW_RESULT = Object.freeze({
  SET: "set",
  RENEWED: "renewed",
  ALREADY_SET: "already set",
  DIFFERS: "differs",
  NOT_ON_NPM: "not on npm",
  FAILED: "failed",
  UNREADABLE: "unreadable",
});

export const FORTY_EIGHT_HOUR_NOTICE =
  "A newly created trusted publisher expires unless a release publishes through it within 48 hours (2 days).";

export const TWO_FACTOR_SKIP_NOTICE =
  'At its first two-factor prompt in this run, tick "Skip two-factor authentication for the next 5 minutes" so the following npm commands run without another prompt. If the run outlasts the 5 minutes, npm asks again.';

/** Default child-process runner for the operator CLI entrypoints. */
export function createDefaultRunner() {
  return function runCommand(command, args, options = {}) {
    if (options.interactive) {
      return new Promise((resolve) => {
        // Keep stdin and stdout inherited as TTYs so npm's `otplease`
        // (`lib/utils/auth.js:10`) and `openUrlPrompt`
        // (`lib/utils/open-url.js:62`) still open WebAuthn / OTP prompts, while
        // teeing stderr to the operator's terminal and capturing it so the
        // script can inspect real `npm error` lines (all npm log/error output
        // goes to stderr via `lib/utils/display.js:441`).
        const child = spawn(command, args, {
          cwd: options.cwd,
          stdio: ["inherit", "inherit", "pipe"],
        });
        let stderr = "";

        if (child.stderr) {
          child.stderr.setEncoding("utf8");
          child.stderr.on("data", (chunk) => {
            process.stderr.write(chunk);
            if (stderr.length < MAX_CAPTURED_STDERR) {
              stderr += chunk.slice(0, MAX_CAPTURED_STDERR - stderr.length);
            }
          });
          child.stderr.on("error", () => {});
        }

        child.on("error", (error) => {
          resolve({
            ok: false,
            code: error.code ?? 1,
            stdout: "",
            stderr: stderr || error.message,
            notFound: error.code === "ENOENT",
          });
        });

        child.on("close", (code, signal) => {
          resolve({
            ok: code === 0,
            code: code ?? 1,
            signal: signal ?? null,
            stdout: "",
            stderr,
            notFound: false,
          });
        });
      });
    }

    return new Promise((resolve) => {
      execFile(
        command,
        args,
        {
          cwd: options.cwd,
          timeout: 180_000,
          maxBuffer: 16 * 1024 * 1024,
        },
        (error, stdout, stderr) => {
          if (error) {
            // A run killed at the 180 s limit has `error.code === null`,
            // `error.signal === "SIGTERM"`, and often empty stderr.
            resolve({
              ok: false,
              code: error.code ?? 1,
              signal: error.signal ?? null,
              stdout: String(stdout ?? ""),
              stderr: String(stderr ?? error.message ?? ""),
              notFound: error.code === "ENOENT",
            });
            return;
          }

          resolve({
            ok: true,
            code: 0,
            stdout: String(stdout ?? ""),
            stderr: String(stderr ?? ""),
            notFound: false,
          });
        }
      );
    });
  };
}

/**
 * Default output sink for the operator CLI entrypoints: writes each line the
 * moment it is logged, to stderr for an error line and to stdout otherwise.
 */
export function createDefaultSink() {
  return function writeLine(line, stream) {
    (stream === "stderr" ? process.stderr : process.stdout).write(`${line}\n`);
  };
}

/**
 * The sink when none is injected: lines are only returned in `result.lines`.
 *
 * @type {(line: string, stream: "stdout" | "stderr") => void}
 */
const discardLine = () => {};

/**
 * Collect logged lines for the result and hand each one to the sink at once.
 * `log` is for progress and information (stdout); `logError` is for a line
 * that reports a failure (stderr).
 */
function createLogger(sink) {
  const lines = [];
  const emit = (stream) => (line) => {
    lines.push(line);
    sink(line, stream);
  };
  return { lines, log: emit("stdout"), logError: emit("stderr") };
}

function quote(value) {
  return JSON.stringify(String(value).slice(0, 120));
}

const ESC = "\u001b";

function stripAnsi(text) {
  const raw = String(text ?? "");
  if (!raw.includes(ESC)) {
    return raw;
  }

  let out = "";
  for (let i = 0; i < raw.length; i += 1) {
    if (raw[i] === ESC && raw[i + 1] === "[") {
      i += 2;
      while (i < raw.length && !/[A-Za-z]/.test(raw[i])) {
        i += 1;
      }
      continue;
    }
    out += raw[i];
  }
  return out;
}

function firstLine(text) {
  return stripAnsi(text).trim().split(/\r?\n/)[0]?.trim().slice(0, 200);
}

/**
 * The first `npm error` line of a failed npm run (npm 11 prefixes its error
 * lines with it; notices and warnings can come first), else the first line of
 * stderr or stdout, else a description of how the run ended.
 */
function failureDetail(result, what) {
  const stderr = stripAnsi(result?.stderr ?? "");
  const errorLine = stderr
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => /^npm (error|ERR!)\s/.test(line));

  if (errorLine) {
    return errorLine.slice(0, 200);
  }

  const any = firstLine(stderr) || firstLine(result?.stdout);

  if (any) {
    return any;
  }

  if (result?.signal) {
    return `${what} was stopped by ${result.signal} with no output (a run past the 180 s limit ends this way)`;
  }

  return `${what} failed with exit code ${result?.code ?? "unknown"} and no output`;
}

function formatWaitDuration(ms) {
  if (ms >= 60_000 && ms % 60_000 === 0) {
    return `${ms / 60_000} min`;
  }
  if (ms >= 60_000) {
    const minutes = Math.floor(ms / 60_000);
    const seconds = Math.round((ms % 60_000) / 1000);
    return seconds > 0 ? `${minutes} min ${seconds} s` : `${minutes} min`;
  }
  return `${Math.max(1, Math.round(ms / 1000))} s`;
}

/** Validate a single `@apicity/<lowercase-kebab>` package name. */
export function isValidPackageName(name) {
  return typeof name === "string" && PACKAGE_NAME_PATTERN.test(name);
}

/** Format a command + args array for dry-run display. */
export function formatCommand(command, args) {
  return [command, ...args]
    .map((part) => (/[\s"'$`\\]/.test(part) ? JSON.stringify(part) : part))
    .join(" ");
}

/** Build the command + args for an npm call, using npx when installed npm is too old. */
export function npmCall(npmTool, args) {
  return {
    command: npmTool.command,
    args: [...npmTool.prefix, ...args],
  };
}

/** Exact arguments for `npm trust github` (plan section B step 3, npm@11.21.3 CLI). */
export function buildTrustGithubArgs(name) {
  return [
    "trust",
    "github",
    name,
    "--repo",
    REPO,
    "--file",
    WORKFLOW_FILE,
    "--env",
    GITHUB_ENVIRONMENT,
    "--allow-publish",
    "--allow-stage-publish",
    "--yes",
  ];
}

/** Exact arguments for `npm trust list --json`. */
export function buildTrustListArgs(name) {
  return ["trust", "list", name, "--json"];
}

/**
 * Exact arguments for `npm trust revoke` (used only with explicit `--replace`
 * or `--renew`).
 */
export function buildTrustRevokeArgs(name, id) {
  return ["trust", "revoke", name, `--id=${id}`];
}

/** Exact arguments for `npm publish --access public`. */
export function buildPublishArgs() {
  return ["publish", "--access", "public"];
}

/**
 * Determine how to invoke npm. If installed npm is >= 11.15.0, invoke `npm`
 * directly; otherwise switch every npm call to `npx --yes npm@11.21.3`.
 */
export async function resolveNpmTool(run) {
  const result = await run("npm", ["--version"]);

  if (!result?.ok) {
    return {
      ok: false,
      error:
        "Could not run `npm --version`: install Node.js with npm 11.15.0 or later and retry.",
    };
  }

  const version = String(result.stdout ?? "").trim();

  if (!/^v?\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(version)) {
    return {
      ok: false,
      error: `Could not parse \`npm --version\` output (${quote(version)}): install npm ${MIN_NPM_TRUST_VERSION} or later and retry.`,
    };
  }

  if (npmVersionOk(version, MIN_NPM_TRUST_VERSION)) {
    return {
      ok: true,
      tool: {
        command: "npm",
        prefix: [],
        version,
        viaNpx: false,
      },
      notice: null,
    };
  }

  return {
    ok: true,
    tool: {
      command: "npx",
      prefix: ["--yes", PINNED_NPM_SPEC],
      version,
      viaNpx: true,
    },
    notice: `Installed npm is ${version} (< ${MIN_NPM_TRUST_VERSION}); running every npm call through \`npx --yes ${PINNED_NPM_SPEC}\`.`,
  };
}

/**
 * Validate the GitHub environment `npm-publish` deployment branch policy.
 *
 * Implements the exact rule from `.beads/formulas/mol-apicity-release.formula.toml`
 * (sub-step 1, workflow path):
 * - `env.deployment_branch_policy.protected_branches === false`
 * - `env.deployment_branch_policy.custom_branch_policies === true`
 * - `policies.total_count === 1`
 * - `policies.branch_policies` has exactly one rule: `branch stable`
 *   (where missing `type` defaults to `"branch"` per GitHub API).
 */
export function validateGitHubEnvironmentPolicy(envText, policiesText) {
  let env;
  let policies;

  try {
    env = JSON.parse(String(envText ?? ""));
    policies = JSON.parse(String(policiesText ?? ""));
  } catch {
    return { ok: false, reason: "unreadable deployment branch policy" };
  }

  if (
    env === null ||
    typeof env !== "object" ||
    Array.isArray(env) ||
    policies === null ||
    typeof policies !== "object" ||
    Array.isArray(policies)
  ) {
    return { ok: false, reason: "unreadable deployment branch policy" };
  }

  const dbp = env.deployment_branch_policy;

  if (
    dbp === null ||
    typeof dbp !== "object" ||
    Array.isArray(dbp) ||
    dbp.protected_branches !== false ||
    dbp.custom_branch_policies !== true
  ) {
    return {
      ok: false,
      reason: "deployment branches are not limited to selected branches",
    };
  }

  if (
    typeof policies.total_count !== "number" ||
    !Number.isInteger(policies.total_count) ||
    !Array.isArray(policies.branch_policies)
  ) {
    return { ok: false, reason: "unreadable deployment branch policy" };
  }

  const rules = [];

  for (const policy of policies.branch_policies) {
    if (
      policy === null ||
      typeof policy !== "object" ||
      Array.isArray(policy) ||
      typeof policy.name !== "string" ||
      policy.name.length === 0 ||
      (policy.type !== undefined &&
        policy.type !== null &&
        typeof policy.type !== "string")
    ) {
      return { ok: false, reason: "unreadable deployment branch policy" };
    }

    rules.push(`${policy.type || "branch"} ${policy.name}`);
  }

  if (
    policies.total_count !== 1 ||
    rules.length !== 1 ||
    rules[0] !== `branch ${EXPECTED_DEPLOYMENT_BRANCH}`
  ) {
    return {
      ok: false,
      reason: `deployment branch policy lists [${rules.join(", ")}], not the branch ${EXPECTED_DEPLOYMENT_BRANCH} alone`,
    };
  }

  return { ok: true, reason: "ok" };
}

export function manualEnvironmentChecklist() {
  return [
    `Confirm in https://github.com/${REPO}/settings/environments that:`,
    `  1. Environment "${GITHUB_ENVIRONMENT}" exists.`,
    `  2. Under "Deployment branches and tags", "Selected branches and tags" is chosen.`,
    `  3. The branch "${EXPECTED_DEPLOYMENT_BRANCH}" is the ONLY deployment branch rule.`,
  ];
}

/**
 * Verify the GitHub environment `npm-publish` before any `--apply` write.
 *
 * - If `gh` is installed and signed in, read the environment and its
 *   deployment-branch-policies and refuse `--apply` unless `npm-publish`
 *   exists with `stable` as its ONLY deployment branch (`--environment-checked`
 *   never overrides a live negative result from `gh`).
 * - If `gh` is unavailable or not signed in, refuse `--apply` unless
 *   `--environment-checked` is explicitly passed, printing what must have been
 *   verified in Settings -> Environments.
 */
export async function checkGitHubEnvironment(run, { environmentChecked }) {
  const auth = await run("gh", ["auth", "status"]);

  if (!auth?.ok) {
    if (!environmentChecked) {
      return {
        ok: false,
        lines: [
          `Refusing --apply: gh CLI is not installed or not signed in, so GitHub environment "${GITHUB_ENVIRONMENT}" could not be verified automatically.`,
          ...manualEnvironmentChecklist(),
          "Then re-run with --environment-checked (or run `gh auth login`).",
        ],
      };
    }

    return {
      ok: true,
      lines: [
        `gh CLI unavailable; proceeding with --environment-checked (operator confirmed ${REPO} environment "${GITHUB_ENVIRONMENT}" allows branch "${EXPECTED_DEPLOYMENT_BRANCH}" only).`,
      ],
    };
  }

  const envRes = await run("gh", [
    "api",
    `repos/${REPO}/environments/${GITHUB_ENVIRONMENT}`,
  ]);
  const policiesRes = envRes?.ok
    ? await run("gh", [
        "api",
        `repos/${REPO}/environments/${GITHUB_ENVIRONMENT}/deployment-branch-policies`,
      ])
    : null;

  if (!envRes?.ok || !policiesRes?.ok) {
    return {
      ok: false,
      lines: [
        `Refusing --apply: GitHub environment "${GITHUB_ENVIRONMENT}" is missing or unreadable in ${REPO}.`,
        ...manualEnvironmentChecklist(),
      ],
    };
  }

  const verdict = validateGitHubEnvironmentPolicy(
    envRes.stdout,
    policiesRes.stdout
  );

  if (!verdict.ok) {
    return {
      ok: false,
      lines: [
        `Refusing --apply: GitHub environment "${GITHUB_ENVIRONMENT}" in ${REPO}: ${verdict.reason}.`,
        ...manualEnvironmentChecklist(),
      ],
    };
  }

  return {
    ok: true,
    lines: [
      `GitHub environment "${GITHUB_ENVIRONMENT}" in ${REPO} verified: deploys from branch "${EXPECTED_DEPLOYMENT_BRANCH}" only.`,
    ],
  };
}

/**
 * Parse one or more concatenated top-level JSON objects separated by
 * whitespace (the format `npm@11.21.3` and `npm@12.2.3` `npm trust list --json`
 * emit when a package has 1 or more trusted publishers). Returns null on any
 * syntax or trailing-character error.
 */
function parseJsonObjectStream(text) {
  const objects = [];
  let index = 0;
  const length = text.length;

  while (index < length) {
    while (index < length && /\s/.test(text[index])) {
      index += 1;
    }

    if (index >= length) {
      break;
    }

    if (text[index] !== "{") {
      return null;
    }

    const start = index;
    let depth = 0;
    let inString = false;
    let escaped = false;

    for (; index < length; index += 1) {
      const ch = text[index];

      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (ch === "\\") {
          escaped = true;
        } else if (ch === '"') {
          inString = false;
        }
        continue;
      }

      if (ch === '"') {
        inString = true;
      } else if (ch === "{") {
        depth += 1;
      } else if (ch === "}") {
        depth -= 1;
        if (depth === 0) {
          index += 1;
          break;
        }
      }
    }

    if (depth !== 0 || inString) {
      return null;
    }

    let parsed;

    try {
      parsed = JSON.parse(text.slice(start, index));
    } catch {
      return null;
    }

    objects.push(parsed);
  }

  return objects.length > 0 ? objects : null;
}

/** Strictly validate one decoded `npm trust list --json` object; fail closed on anything unknown. */
function validateTrustEntry(entry) {
  if (entry === null || typeof entry !== "object" || Array.isArray(entry)) {
    return { ok: false, reason: "trust entry is not an object" };
  }

  if (typeof entry.type !== "string" || entry.type.length === 0) {
    return { ok: false, reason: "trust entry is missing string field `type`" };
  }

  if (
    entry.id !== undefined &&
    (typeof entry.id !== "string" || entry.id.length === 0)
  ) {
    return { ok: false, reason: "trust entry field `id` must be a string" };
  }

  if (
    !Array.isArray(entry.permissions) ||
    !entry.permissions.every((p) => typeof p === "string" && p.length > 0)
  ) {
    return {
      ok: false,
      reason: "trust entry is missing string-array field `permissions`",
    };
  }

  if (entry.type === "github") {
    if (
      typeof entry.repository !== "string" ||
      entry.repository.length === 0 ||
      typeof entry.file !== "string" ||
      entry.file.length === 0 ||
      (entry.environment !== undefined && typeof entry.environment !== "string")
    ) {
      return {
        ok: false,
        reason:
          "github trust entry is missing valid `repository`, `file`, or `environment` fields",
      };
    }

    return { ok: true };
  }

  if (entry.type === "gitlab") {
    if (
      typeof entry.project !== "string" ||
      entry.project.length === 0 ||
      typeof entry.file !== "string" ||
      entry.file.length === 0 ||
      (entry.environment !== undefined && typeof entry.environment !== "string")
    ) {
      return {
        ok: false,
        reason:
          "gitlab trust entry is missing valid `project`, `file`, or `environment` fields",
      };
    }

    return { ok: true };
  }

  if (entry.type === "circleci") {
    if (
      typeof entry.orgId !== "string" ||
      entry.orgId.length === 0 ||
      typeof entry.projectId !== "string" ||
      entry.projectId.length === 0 ||
      typeof entry.pipelineDefinitionId !== "string" ||
      entry.pipelineDefinitionId.length === 0 ||
      typeof entry.vcsOrigin !== "string" ||
      entry.vcsOrigin.length === 0
    ) {
      return {
        ok: false,
        reason: "circleci trust entry is missing required fields",
      };
    }

    return { ok: true };
  }

  return {
    ok: false,
    reason: `unrecognized trust publisher type ${quote(entry.type)}`,
  };
}

/**
 * Parse stdout from `npm trust list <name> --json`.
 *
 * Fail closed: anything that does not match the documented `npm@11.21.3` /
 * `npm@12.2.3` JSON output shape returns `{ ok: false, reason }`, never an
 * empty list or a match.
 */
export function parseTrustListJson(stdout) {
  if (typeof stdout !== "string") {
    return { ok: false, reason: "npm trust list produced non-string stdout" };
  }

  const trimmed = stdout.trim();

  if (trimmed === "") {
    return { ok: true, configs: [] };
  }

  let items = null;

  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        items = parsed;
      }
    } catch {
      return {
        ok: false,
        reason: "invalid JSON array from `npm trust list --json`",
      };
    }
  } else if (trimmed.startsWith("{")) {
    items = parseJsonObjectStream(trimmed);
  }

  if (items === null) {
    return {
      ok: false,
      reason: "unreadable output from `npm trust list --json`",
    };
  }

  for (const item of items) {
    const check = validateTrustEntry(item);
    if (!check.ok) {
      return { ok: false, reason: check.reason };
    }
  }

  return { ok: true, configs: items };
}

/**
 * Compare parsed `npm trust list --json` configurations field-by-field against
 * `EXPECTED_TRUST_CONFIG` (type, repository, workflow file, environment, and
 * exact permission set).
 */
export function compareTrustConfigs(configs, expected = EXPECTED_TRUST_CONFIG) {
  if (!Array.isArray(configs)) {
    return { status: "unreadable", detail: "configs is not an array" };
  }

  if (configs.length === 0) {
    return { status: "empty", detail: "" };
  }

  if (configs.length > 1) {
    return {
      status: "differs",
      detail: `expected 1 trusted publisher, found ${configs.length}`,
    };
  }

  const actual = configs[0];
  const mismatches = [];

  if (actual.type !== expected.type) {
    mismatches.push(
      `type is ${quote(actual.type)}, expected ${quote(expected.type)}`
    );
  } else {
    if (actual.repository !== expected.repository) {
      mismatches.push(
        `repository is ${quote(actual.repository)}, expected ${quote(expected.repository)}`
      );
    }

    if (actual.file !== expected.file) {
      mismatches.push(
        `file is ${quote(actual.file)}, expected ${quote(expected.file)}`
      );
    }

    if (actual.environment !== expected.environment) {
      mismatches.push(
        actual.environment === undefined
          ? `environment is unset, expected ${quote(expected.environment)}`
          : `environment is ${quote(actual.environment)}, expected ${quote(expected.environment)}`
      );
    }

    const actualSet = new Set(actual.permissions);
    const missing = expected.permissions.filter((p) => !actualSet.has(p));
    const extra = [...actualSet].filter(
      (p) => !expected.permissions.includes(p)
    );

    if (
      missing.length > 0 ||
      extra.length > 0 ||
      actual.permissions.length !== actualSet.size
    ) {
      mismatches.push(
        `permissions are [${actual.permissions.join(", ")}], expected [${expected.permissions.join(", ")}]`
      );
    }
  }

  if (mismatches.length === 0) {
    return { status: "match", detail: "" };
  }

  return { status: "differs", detail: mismatches.join("; ") };
}

function isEotpFailure(result) {
  const combined = `${result?.stderr ?? ""}\n${result?.stdout ?? ""}`;
  return /\bEOTP\b|one-time pass|two-factor/i.test(combined);
}

/** True when `line` names `name` itself (raw or URL-escaped), not a longer name. */
function lineNamesPackage(line, name) {
  const lower = line.toLowerCase();

  for (const form of [name, name.replaceAll("/", "%2f")]) {
    let from = 0;

    for (;;) {
      const at = lower.indexOf(form, from);

      if (at === -1) {
        break;
      }

      if (!/[a-z0-9._-]/.test(lower[at + form.length] ?? "")) {
        return true;
      }

      from = at + 1;
    }
  }

  return false;
}

/**
 * A positive not-found answer of the registry for `name`, in the shape
 * npm@11.21.3 prints for `npm view <name> version` (exit 1, from
 * `lib/utils/error-message.js`):
 *
 *   npm error code E404
 *   npm error 404 Not Found - GET https://registry.npmjs.org/@apicity%2f<x> - Not found
 *   npm error 404  The requested resource '@apicity/<x>@*' could not be found or you do not have permission to access it.
 *
 * Both the code `E404` and a 404 line that names this package are required:
 * an E404 for anything else (for example `npx` failing to fetch
 * `npm@11.21.3`) is not an answer about this package.
 */
export function isPackageNotFound(result, name) {
  if (result?.ok) {
    return false;
  }

  const text = `${result?.stderr ?? ""}\n${result?.stdout ?? ""}`;

  if (!/\bE404\b/.test(text)) {
    return false;
  }

  return text
    .split(/\r?\n/)
    .some((line) => /\b404\b/.test(line) && lineNamesPackage(line, name));
}

/**
 * True when `npm publish` was refused specifically because `name@version` was
 * already uploaded — either already visible on npm or still being processed by
 * npm's background pipeline.
 *
 * Verified against npm@11.21.3 source and registry.npmjs.org answers:
 * - Already visible, client-side check (`lib/commands/publish.js:181-183`, no
 *   error code; formatted by `lib/utils/error-message.js:346-347,427`):
 *     `npm error You cannot publish over the previously published versions: 0.0.0.`
 * - Already visible, registry HTTP 403 on `PUT /<escapedName>`
 *   (`libnpmpublish/lib/publish.js:54-59`, `npm-registry-fetch/lib/errors.js:29,41-47`,
 *   `lib/utils/error-message.js:294-299`):
 *     `npm error code E403`
 *     `npm error 403 403 Forbidden - PUT https://registry.npmjs.org/@apicity%2f<x> - You cannot publish over the previously published versions: 0.0.0.`
 *   (Unrelated `E403` errors such as missing permission, unverified email, 2FA
 *   required, or `E_STAGE_REQUIRED` MUST NOT match.)
 * - Still processing or staged, registry HTTP 409 on `PUT /<escapedName>`
 *   (`libnpmpublish/lib/publish.js:54-59`, `npm-registry-fetch/lib/errors.js:29,41-47`,
 *   `lib/utils/error-message.js:346-347`):
 *     `npm error code E409`
 *     `npm error 409 Conflict - PUT https://registry.npmjs.org/@apicity%2f<x> - Cannot publish over previously staged version`
 * - Legacy `EPUBLISHCONFLICT` (`lib/utils/error-message.js:199-205`):
 *     `npm error code EPUBLISHCONFLICT`
 *     `npm error publish fail Cannot publish over existing version.`
 */
export function isPublishAlreadyUploaded(
  result,
  name,
  version = PLACEHOLDER_VERSION
) {
  if (result?.ok) {
    return false;
  }

  const text = stripAnsi(`${result?.stderr ?? ""}\n${result?.stdout ?? ""}`);
  const lines = text.split(/\r?\n/);

  for (const line of lines) {
    const match =
      /\byou cannot publish over the previously published versions:\s*([^\r\n]+)/i.exec(
        line
      );
    if (match) {
      const versions = match[1]
        .split(/[,\s]+/)
        .map((part) => part.replace(/\.+$/, "").trim())
        .filter(Boolean);
      if (
        versions.includes(version) &&
        (!/\bPUT\b/.test(line) || lineNamesPackage(line, name))
      ) {
        return true;
      }
    }
  }

  if (/\bE403\b/.test(text)) {
    const hasPublishedConflict = lines.some(
      (line) =>
        /\b403\b/.test(line) &&
        /\bPUT\b/.test(line) &&
        lineNamesPackage(line, name) &&
        /\bcannot publish over (?:the )?previously published version\b/i.test(
          line
        )
    );
    if (hasPublishedConflict) {
      return true;
    }
  }

  if (/\bE409\b/.test(text)) {
    const hasConflictLine = lines.some(
      (line) =>
        /\b409\b/.test(line) &&
        /\bPUT\b/.test(line) &&
        lineNamesPackage(line, name) &&
        /\bcannot publish over\b/i.test(line)
    );
    if (hasConflictLine) {
      return true;
    }
  }

  if (
    /\bEPUBLISHCONFLICT\b/.test(text) &&
    /\bCannot publish over existing version\b/i.test(text)
  ) {
    return true;
  }

  return false;
}

/**
 * Check whether a package exists on npm via `npm view <name> version`.
 *
 * - `present`: exit 0 with a version.
 * - `missing`: ONLY a positive not-found answer (see `isPackageNotFound`).
 * - `error`: everything else, fail closed: any other error code, empty
 *   stderr, a run killed at the time limit, npm not found, or exit 0 with an
 *   empty answer. A caller never publishes on `error`.
 */
export async function checkPackageOnNpm(run, npmTool, name) {
  const call = npmCall(npmTool, ["view", name, "version"]);
  const result = await run(call.command, call.args);
  const what = `\`${formatCommand(call.command, call.args)}\``;

  if (result?.ok) {
    const version = String(result.stdout ?? "").trim();
    if (version !== "") {
      return { status: "present", version };
    }
    return {
      status: "error",
      detail: `${what} exited 0 with an empty answer`,
    };
  }

  if (isPackageNotFound(result, name)) {
    return { status: "missing", detail: failureDetail(result, what) };
  }

  return { status: "error", detail: failureDetail(result, what) };
}

/**
 * Run `npm trust list <name> --json`.
 *
 * In `npm@11.21.3/lib/utils/auth.js`, `otplease` only opens the browser for
 * WebAuthn 2FA when both stdin and stdout are a TTY. Because `--json` captures
 * stdout on a pipe, an `EOTP` failure when a TTY is available runs one
 * interactive `npm trust list <name>` (so the operator can complete 2FA and
 * tick the 5-minute skip box) and retries `--json` once.
 */
async function readTrustList(
  run,
  npmTool,
  name,
  { interactiveTty = false, log = () => {} } = {}
) {
  const jsonCall = npmCall(npmTool, buildTrustListArgs(name));
  let result = await run(jsonCall.command, jsonCall.args);

  if (!result?.ok && interactiveTty && isEotpFailure(result)) {
    log(
      `npm requested 2FA to read trusted publishers for ${name}; opening interactive prompt (tick "Skip two-factor authentication for the next 5 minutes").`
    );
    const ttyCall = npmCall(npmTool, ["trust", "list", name]);
    const ttyResult = await run(ttyCall.command, ttyCall.args, {
      interactive: true,
    });

    if (ttyResult?.ok) {
      result = await run(jsonCall.command, jsonCall.args);
    }
  }

  if (!result?.ok) {
    return {
      ok: false,
      kind: "failed",
      detail: failureDetail(result, `npm trust list ${name}`),
    };
  }

  const parsed = parseTrustListJson(result.stdout);

  if (!parsed.ok) {
    return {
      ok: false,
      kind: "unreadable",
      detail: parsed.reason,
    };
  }

  return { ok: true, configs: parsed.configs };
}

/** Render a fixed-width table of `{ name, result, detail }` rows. */
export function renderResultTable(rows) {
  const nameWidth = Math.max(7, ...rows.map((row) => row.name.length));
  const resultWidth = Math.max(
    11,
    ...rows.map((row) => String(row.result).length)
  );
  const lines = [
    `${"package".padEnd(nameWidth)}  ${"result".padEnd(resultWidth)}  detail`,
  ];

  for (const row of rows) {
    lines.push(
      `${row.name.padEnd(nameWidth)}  ${String(row.result).padEnd(resultWidth)}  ${row.detail ?? ""}`.trimEnd()
    );
  }

  return lines;
}

/**
 * Configure and read back trusted publishers for a list of packages that are
 * assumed to be checked (bulk mode) or already known present (new-package mode).
 */
async function configureAndVerifyPackages({
  names,
  npmTool,
  run,
  sleep,
  replace,
  renew = false,
  skipRegistryCheck,
  interactiveTty,
  log,
}) {
  const states = new Map();
  const step = (index, name, text) =>
    log(`[${index + 1}/${names.length}] ${name}: ${text}`);

  for (const [index, name] of names.entries()) {
    if (!skipRegistryCheck) {
      step(index, name, "checking the registry (npm view)");
      const reg = await checkPackageOnNpm(run, npmTool, name);

      if (reg.status === "missing") {
        states.set(name, {
          phase: "done",
          result: ROW_RESULT.NOT_ON_NPM,
          detail: "package is not on npm",
        });
        continue;
      }

      if (reg.status === "error") {
        states.set(name, {
          phase: "done",
          result: ROW_RESULT.FAILED,
          detail: reg.detail,
        });
        continue;
      }
    }

    step(index, name, "reading its trusted publishers (npm trust list)");
    const before = await readTrustList(run, npmTool, name, {
      interactiveTty,
      log,
    });

    if (!before.ok) {
      states.set(name, {
        phase: "done",
        result:
          before.kind === "unreadable"
            ? ROW_RESULT.UNREADABLE
            : ROW_RESULT.FAILED,
        detail: before.detail,
      });
      continue;
    }

    const comparison = compareTrustConfigs(before.configs);
    let renewing = false;

    if (comparison.status === "match") {
      if (!renew) {
        states.set(name, {
          phase: "verify-existing",
          result: ROW_RESULT.ALREADY_SET,
          detail: "",
        });
        continue;
      }

      if (before.configs.some((cfg) => typeof cfg.id !== "string" || !cfg.id)) {
        states.set(name, {
          phase: "done",
          result: ROW_RESULT.UNREADABLE,
          detail: "stored publisher lacks `id`; cannot revoke with --renew",
        });
        continue;
      }

      let revokeFailed = null;

      for (const cfg of before.configs) {
        step(
          index,
          name,
          `revoking the stored publisher ${cfg.id} to renew it (npm trust revoke)`
        );
        const revokeCall = npmCall(npmTool, buildTrustRevokeArgs(name, cfg.id));
        const revokeRes = await run(revokeCall.command, revokeCall.args, {
          interactive: true,
        });
        await sleep(TRUST_PAUSE_MS);

        if (!revokeRes?.ok) {
          revokeFailed = failureDetail(
            revokeRes,
            `npm trust revoke ${name} --id=${cfg.id}`
          );
          break;
        }
      }

      if (revokeFailed !== null) {
        states.set(name, {
          phase: "done",
          result: ROW_RESULT.FAILED,
          detail: revokeFailed,
        });
        continue;
      }

      renewing = true;
    }

    if (comparison.status === "differs") {
      if (!replace) {
        states.set(name, {
          phase: "verify-differs",
          result: ROW_RESULT.DIFFERS,
          detail: comparison.detail,
        });
        continue;
      }

      if (before.configs.some((cfg) => typeof cfg.id !== "string" || !cfg.id)) {
        states.set(name, {
          phase: "done",
          result: ROW_RESULT.UNREADABLE,
          detail: "stored publisher lacks `id`; cannot revoke with --replace",
        });
        continue;
      }

      let revokeFailed = null;

      for (const cfg of before.configs) {
        step(
          index,
          name,
          `revoking the stored publisher ${cfg.id} (npm trust revoke)`
        );
        const revokeCall = npmCall(npmTool, buildTrustRevokeArgs(name, cfg.id));
        const revokeRes = await run(revokeCall.command, revokeCall.args, {
          interactive: true,
        });
        await sleep(TRUST_PAUSE_MS);

        if (!revokeRes?.ok) {
          revokeFailed = failureDetail(
            revokeRes,
            `npm trust revoke ${name} --id=${cfg.id}`
          );
          break;
        }
      }

      if (revokeFailed !== null) {
        states.set(name, {
          phase: "done",
          result: ROW_RESULT.FAILED,
          detail: revokeFailed,
        });
        continue;
      }
    }

    step(index, name, "creating the trusted publisher (npm trust github)");
    const createCall = npmCall(npmTool, buildTrustGithubArgs(name));
    const createRes = await run(createCall.command, createCall.args, {
      interactive: true,
    });
    await sleep(TRUST_PAUSE_MS);

    if (!createRes?.ok) {
      states.set(name, {
        phase: "done",
        result: ROW_RESULT.FAILED,
        detail: failureDetail(createRes, `npm trust github ${name}`),
      });
      continue;
    }

    states.set(name, {
      phase: renewing ? "verify-renewed" : "verify-created",
      result: renewing ? ROW_RESULT.RENEWED : ROW_RESULT.SET,
      detail: "",
    });
  }

  // Read-back pass after the loop: verify every package on npm field-by-field.
  const rows = [];

  for (const [index, name] of names.entries()) {
    const state = states.get(name);

    if (state.phase === "done") {
      rows.push({ name, result: state.result, detail: state.detail });
      continue;
    }

    step(index, name, "reading back its trusted publisher (npm trust list)");
    const after = await readTrustList(run, npmTool, name, {
      interactiveTty,
      log,
    });

    if (!after.ok) {
      rows.push({
        name,
        result:
          after.kind === "unreadable"
            ? ROW_RESULT.UNREADABLE
            : ROW_RESULT.FAILED,
        detail: after.detail,
      });
      continue;
    }

    const checked = compareTrustConfigs(after.configs);

    if (checked.status === "match") {
      rows.push({
        name,
        result:
          state.phase === "verify-renewed"
            ? ROW_RESULT.RENEWED
            : state.phase === "verify-created"
              ? ROW_RESULT.SET
              : ROW_RESULT.ALREADY_SET,
        detail: "",
      });
    } else if (checked.status === "differs") {
      rows.push({
        name,
        result: ROW_RESULT.DIFFERS,
        detail: checked.detail,
      });
    } else {
      rows.push({
        name,
        result: ROW_RESULT.FAILED,
        detail: "read-back found no trusted publisher",
      });
    }
  }

  return rows;
}

/** Parse CLI arguments for `scripts/npm-trust-setup.mjs`. */
export function parseTrustSetupArgs(argv) {
  let apply = false;
  let environmentChecked = false;
  let replace = false;
  let renew = false;
  const names = [];

  for (const arg of argv) {
    if (arg === "--help" || arg === "-h") {
      return { help: true };
    }
    if (arg === "--apply") {
      apply = true;
      continue;
    }
    if (arg === "--environment-checked") {
      environmentChecked = true;
      continue;
    }
    if (arg === "--replace") {
      replace = true;
      continue;
    }
    if (arg === "--renew") {
      renew = true;
      continue;
    }
    if (arg.startsWith("-")) {
      return { error: `unknown option ${quote(arg)}` };
    }
    if (!isValidPackageName(arg)) {
      return {
        error: `invalid package name ${quote(arg)}: expected @apicity/<lowercase-kebab>`,
      };
    }
    if (names.includes(arg)) {
      return { error: `duplicate package name ${arg}` };
    }
    names.push(arg);
  }

  return { apply, environmentChecked, replace, renew, names };
}

/** Parse CLI arguments for `scripts/npm-new-package.mjs`. */
export function parseNewPackageArgs(argv) {
  let apply = false;
  let environmentChecked = false;
  let replace = false;
  let renew = false;
  const names = [];

  for (const arg of argv) {
    if (arg === "--help" || arg === "-h") {
      return { help: true };
    }
    if (arg === "--apply") {
      apply = true;
      continue;
    }
    if (arg === "--environment-checked") {
      environmentChecked = true;
      continue;
    }
    if (arg === "--replace") {
      replace = true;
      continue;
    }
    if (arg === "--renew") {
      renew = true;
      continue;
    }
    if (arg.startsWith("-")) {
      return { error: `unknown option ${quote(arg)}` };
    }
    names.push(arg);
  }

  if (names.length !== 1) {
    return {
      error:
        "usage: node scripts/npm-new-package.mjs [--apply] [--environment-checked] [--replace] [--renew] @apicity/<name>",
    };
  }

  if (!isValidPackageName(names[0])) {
    return {
      error: `invalid package name ${quote(names[0])}: expected @apicity/<lowercase-kebab>`,
    };
  }

  return { apply, environmentChecked, replace, renew, name: names[0] };
}

/** Read the repository SPDX license from root `package.json`. */
export function readRepoLicense(root) {
  const manifestPath = join(root, "package.json");
  if (!existsSync(manifestPath)) {
    return null;
  }
  try {
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
    return typeof manifest.license === "string" && manifest.license.trim()
      ? manifest.license.trim()
      : null;
  } catch {
    return null;
  }
}

/**
 * Build the placeholder `package.json` manifest and `README.md` contents for a
 * brand-new `@apicity/*` package (plan section C, no-token variant).
 *
 * Manifest invariants: version `0.0.0`, placeholder description, repo license,
 * `repository.url = git+https://github.com/justintanner/apicity.git`,
 * `publishConfig.access = "public"`, and NO `scripts`, `dependencies`, `bin`,
 * or `main`.
 */
export function buildPlaceholderSpec(name, license) {
  if (!isValidPackageName(name)) {
    throw new Error(`invalid package name: ${quote(name)}`);
  }

  const manifest = {
    name,
    version: "0.0.0",
    description: `Placeholder package for ${name} to initialize npm trusted publishing.`,
    license,
    repository: {
      type: "git",
      url: REPO_URL,
    },
    publishConfig: {
      access: "public",
    },
  };

  const readme =
    `This package is a placeholder published to initialize npm trusted publishing for \`${name}\`.\n` +
    "The first real version follows with the next release.\n";

  return { manifest, readme };
}

/**
 * Populate a fresh temporary directory containing ONLY `package.json`,
 * `README.md`, and `LICENSE` (copied from `repoRoot/LICENSE`).
 */
export function createPlaceholderDirectory({ name, repoRoot, license }) {
  const licensePath = join(repoRoot, "LICENSE");

  if (!existsSync(licensePath)) {
    throw new Error(`repository LICENSE file not found at ${licensePath}`);
  }

  const { manifest, readme } = buildPlaceholderSpec(name, license);
  const dir = mkdtempSync(join(tmpdir(), "apicity-new-pkg-"));

  try {
    writeFileSync(
      join(dir, "package.json"),
      `${JSON.stringify(manifest, null, 2)}\n`
    );
    writeFileSync(join(dir, "README.md"), readme);
    copyFileSync(licensePath, join(dir, "LICENSE"));
    return dir;
  } catch (error) {
    rmSync(dir, { recursive: true, force: true });
    throw error;
  }
}

/**
 * Execute `scripts/npm-trust-setup.mjs` (bulk trusted-publisher setup).
 */
export async function runTrustSetup({
  argv,
  repoRoot,
  run,
  sleep,
  interactiveTty = false,
  sink = discardLine,
}) {
  const { lines, log, logError } = createLogger(sink);

  const parsed = parseTrustSetupArgs(argv);

  if (parsed.help) {
    return { exitCode: OPERATOR_EXIT.OK, help: true, lines, rows: [] };
  }

  if (parsed.error) {
    logError(`Error: ${parsed.error}`);
    return { exitCode: OPERATOR_EXIT.USAGE, lines, rows: [] };
  }

  let names = parsed.names;

  if (names.length === 0) {
    try {
      names = readPublishablePackages(repoRoot).map((pkg) => pkg.name);
    } catch (error) {
      logError(
        `Error: could not read workspace packages from ${repoRoot}: ${error instanceof Error ? error.message : String(error)}`
      );
      return { exitCode: OPERATOR_EXIT.PRECONDITION, lines, rows: [] };
    }
  }

  if (names.length === 0) {
    logError("Error: no publishable @apicity packages found.");
    return { exitCode: OPERATOR_EXIT.USAGE, lines, rows: [] };
  }

  const npmCheck = await resolveNpmTool(run);

  if (!npmCheck.ok) {
    logError(npmCheck.error);
    return { exitCode: OPERATOR_EXIT.PRECONDITION, lines, rows: [] };
  }

  const npmTool = npmCheck.tool;

  if (npmCheck.notice) {
    log(npmCheck.notice);
  }

  if (!parsed.apply) {
    log(
      "DRY RUN — no changes will be made. Pass --apply to configure trusted publishers."
    );
    log(`Packages (${names.length}): ${names.join(", ")}`);
    log("");
    log("Pre-checks that --apply would run:");
    const whoami = npmCall(npmTool, ["whoami"]);
    log(`  ${formatCommand(whoami.command, whoami.args)}`);
    log("  gh auth status");
    log(`  gh api repos/${REPO}/environments/${GITHUB_ENVIRONMENT}`);
    log(
      `  gh api repos/${REPO}/environments/${GITHUB_ENVIRONMENT}/deployment-branch-policies`
    );
    log("");
    log("Per-package commands that --apply would run:");

    for (const name of names) {
      const view = npmCall(npmTool, ["view", name, "version"]);
      const list = npmCall(npmTool, buildTrustListArgs(name));
      const create = npmCall(npmTool, buildTrustGithubArgs(name));
      log(`  ${formatCommand(view.command, view.args)}`);
      log(`  ${formatCommand(list.command, list.args)}`);
      if (parsed.replace && parsed.renew) {
        const revoke = npmCall(npmTool, buildTrustRevokeArgs(name, "<id>"));
        log(
          `  # if existing publisher exists (--replace/--renew): ${formatCommand(revoke.command, revoke.args)}`
        );
      } else if (parsed.replace) {
        const revoke = npmCall(npmTool, buildTrustRevokeArgs(name, "<id>"));
        log(
          `  # if differing publisher exists: ${formatCommand(revoke.command, revoke.args)}`
        );
      } else if (parsed.renew) {
        const revoke = npmCall(npmTool, buildTrustRevokeArgs(name, "<id>"));
        log(
          `  # if matching publisher exists (--renew): ${formatCommand(revoke.command, revoke.args)}`
        );
      }
      log(`  ${formatCommand(create.command, create.args)}`);
    }

    log("");
    log("Read-back commands after the loop:");

    for (const name of names) {
      const list = npmCall(npmTool, buildTrustListArgs(name));
      log(`  ${formatCommand(list.command, list.args)}`);
    }

    return { exitCode: OPERATOR_EXIT.OK, dryRun: true, lines, rows: [] };
  }

  // --apply preconditions (before any write)
  const whoamiCall = npmCall(npmTool, ["whoami"]);
  const whoamiRes = await run(whoamiCall.command, whoamiCall.args);

  if (!whoamiRes?.ok || String(whoamiRes.stdout ?? "").trim() === "") {
    logError("npm whoami failed: run npm login first.");
    return { exitCode: OPERATOR_EXIT.PRECONDITION, lines, rows: [] };
  }

  log(`Signed in to npm as ${String(whoamiRes.stdout).trim()}.`);

  const envCheck = await checkGitHubEnvironment(run, {
    environmentChecked: parsed.environmentChecked,
  });

  for (const line of envCheck.lines) {
    (envCheck.ok ? log : logError)(line);
  }

  if (!envCheck.ok) {
    return { exitCode: OPERATOR_EXIT.PRECONDITION, lines, rows: [] };
  }

  log(TWO_FACTOR_SKIP_NOTICE);
  log(`Configuring ${names.length} package(s); the result table follows.`);

  const rows = await configureAndVerifyPackages({
    names,
    npmTool,
    run,
    sleep,
    replace: parsed.replace,
    renew: parsed.renew,
    skipRegistryCheck: false,
    interactiveTty,
    log,
  });

  const allOk =
    rows.length > 0 &&
    rows.every(
      (row) =>
        row.result === ROW_RESULT.SET ||
        row.result === ROW_RESULT.RENEWED ||
        row.result === ROW_RESULT.ALREADY_SET
    );
  const anyCreatedOrRenewed = rows.some(
    (row) => row.result === ROW_RESULT.SET || row.result === ROW_RESULT.RENEWED
  );
  // The closing block goes to stderr when the run fails, as before.
  const summary = allOk ? log : logError;

  summary("");

  for (const tableLine of renderResultTable(rows)) {
    summary(tableLine);
  }

  if (anyCreatedOrRenewed) {
    summary("");
    summary(FORTY_EIGHT_HOUR_NOTICE);
    // RELEASE.md: reply done only once --apply exits 0.
    summary(
      allOk
        ? "reply done to the mayor"
        : "Do not reply done yet: re-run --apply until every row is `set`, `renewed`, or `already set` and the run exits 0."
    );
  }

  return {
    exitCode: allOk ? OPERATOR_EXIT.OK : OPERATOR_EXIT.FAILED,
    dryRun: false,
    lines,
    rows,
  };
}

/**
 * Execute `scripts/npm-new-package.mjs` (placeholder publish + trusted
 * publisher setup for one new `@apicity/*` package, no-token variant).
 */
export async function runNewPackage({
  argv,
  repoRoot,
  run,
  sleep,
  interactiveTty = false,
  visibilityPollMs = VISIBILITY_POLL_MS,
  visibilityMaxAttempts = VISIBILITY_MAX_ATTEMPTS,
  visibilityProgressIntervalMs = VISIBILITY_PROGRESS_INTERVAL_MS,
  sink = discardLine,
}) {
  const { lines, log, logError } = createLogger(sink);

  const parsed = parseNewPackageArgs(argv);

  if (parsed.help) {
    return { exitCode: OPERATOR_EXIT.OK, help: true, lines, rows: [] };
  }

  if (parsed.error) {
    logError(`Error: ${parsed.error}`);
    return { exitCode: OPERATOR_EXIT.USAGE, lines, rows: [] };
  }

  const { name } = parsed;
  const npmCheck = await resolveNpmTool(run);

  if (!npmCheck.ok) {
    logError(npmCheck.error);
    return { exitCode: OPERATOR_EXIT.PRECONDITION, lines, rows: [] };
  }

  const npmTool = npmCheck.tool;

  if (npmCheck.notice) {
    log(npmCheck.notice);
  }

  const license = readRepoLicense(repoRoot);

  if (!license || !existsSync(join(repoRoot, "LICENSE"))) {
    logError(
      `Repository license or LICENSE file is missing in ${repoRoot}; run from the repository root.`
    );
    return { exitCode: OPERATOR_EXIT.PRECONDITION, lines, rows: [] };
  }

  if (!parsed.apply) {
    const whoami = npmCall(npmTool, ["whoami"]);
    const view = npmCall(npmTool, ["view", name, "version"]);
    const publish = npmCall(npmTool, buildPublishArgs());
    const list = npmCall(npmTool, buildTrustListArgs(name));
    const create = npmCall(npmTool, buildTrustGithubArgs(name));

    log(
      "DRY RUN — no changes will be made. Pass --apply to publish the placeholder and configure trusted publishing."
    );
    log(`Package: ${name}`);
    log("");
    log("Pre-checks that --apply would run:");
    log(`  ${formatCommand(whoami.command, whoami.args)}`);
    log("  gh auth status");
    log(`  gh api repos/${REPO}/environments/${GITHUB_ENVIRONMENT}`);
    log(
      `  gh api repos/${REPO}/environments/${GITHUB_ENVIRONMENT}/deployment-branch-policies`
    );
    log("");
    log("Placeholder publish (skipped if already on npm):");
    log(`  ${formatCommand(view.command, view.args)}`);
    log(
      "  # create temporary directory with package.json (version 0.0.0), README.md, and LICENSE"
    );
    log(`  ${formatCommand(publish.command, publish.args)}`);
    log(`  # wait until: ${formatCommand(view.command, view.args)}`);
    log("");
    log("Trusted publisher setup and read-back:");
    log(`  ${formatCommand(list.command, list.args)}`);
    if (parsed.replace && parsed.renew) {
      const revoke = npmCall(npmTool, buildTrustRevokeArgs(name, "<id>"));
      log(
        `  # if existing publisher exists (--replace/--renew): ${formatCommand(revoke.command, revoke.args)}`
      );
    } else if (parsed.replace) {
      const revoke = npmCall(npmTool, buildTrustRevokeArgs(name, "<id>"));
      log(
        `  # if differing publisher exists: ${formatCommand(revoke.command, revoke.args)}`
      );
    } else if (parsed.renew) {
      const revoke = npmCall(npmTool, buildTrustRevokeArgs(name, "<id>"));
      log(
        `  # if matching publisher exists (--renew): ${formatCommand(revoke.command, revoke.args)}`
      );
    }
    log(`  ${formatCommand(create.command, create.args)}`);
    log(`  ${formatCommand(list.command, list.args)}`);

    return { exitCode: OPERATOR_EXIT.OK, dryRun: true, lines, rows: [] };
  }

  // --apply preconditions (before any write)
  const whoamiCall = npmCall(npmTool, ["whoami"]);
  const whoamiRes = await run(whoamiCall.command, whoamiCall.args);

  if (!whoamiRes?.ok || String(whoamiRes.stdout ?? "").trim() === "") {
    logError("npm whoami failed: run npm login first.");
    return { exitCode: OPERATOR_EXIT.PRECONDITION, lines, rows: [] };
  }

  log(`Signed in to npm as ${String(whoamiRes.stdout).trim()}.`);

  const envCheck = await checkGitHubEnvironment(run, {
    environmentChecked: parsed.environmentChecked,
  });

  for (const line of envCheck.lines) {
    (envCheck.ok ? log : logError)(line);
  }

  if (!envCheck.ok) {
    return { exitCode: OPERATOR_EXIT.PRECONDITION, lines, rows: [] };
  }

  log(TWO_FACTOR_SKIP_NOTICE);
  log(`Checking the registry for ${name} (npm view).`);
  const existing = await checkPackageOnNpm(run, npmTool, name);

  if (existing.status === "error") {
    // Fail closed: only a positive not-found answer leads to a publish.
    logError(
      `Could not check ${name} on npm: ${existing.detail}. Nothing was published.`
    );
    return { exitCode: OPERATOR_EXIT.FAILED, lines, rows: [] };
  }

  if (existing.status === "present") {
    log(
      `${name} is already on npm (version ${existing.version}); skipping placeholder publish.`
    );
  } else {
    let tempDir;

    try {
      tempDir = createPlaceholderDirectory({ name, repoRoot, license });
    } catch (error) {
      logError(
        `Could not build placeholder directory: ${error instanceof Error ? error.message : String(error)}`
      );
      return { exitCode: OPERATOR_EXIT.PRECONDITION, lines, rows: [] };
    }

    let publishRes;
    const cleanupTempDir = () => {
      rmSync(tempDir, { recursive: true, force: true });
    };
    const onSignal = () => {
      cleanupTempDir();
      process.exit(130);
    };
    process.once("SIGINT", onSignal);
    process.once("SIGTERM", onSignal);

    log(
      `${name} is not on npm; publishing the 0.0.0 placeholder from a temporary directory (npm publish --access public).`
    );

    try {
      const publishCall = npmCall(npmTool, buildPublishArgs());
      publishRes = await run(publishCall.command, publishCall.args, {
        cwd: tempDir,
        interactive: true,
      });
    } finally {
      process.removeListener("SIGINT", onSignal);
      process.removeListener("SIGTERM", onSignal);
      cleanupTempDir();
    }

    if (!publishRes?.ok) {
      const publishDetail = failureDetail(publishRes, "npm publish");

      if (isPublishAlreadyUploaded(publishRes, name, PLACEHOLDER_VERSION)) {
        log(
          `${name}@${PLACEHOLDER_VERSION} was already uploaded (${publishDetail}); treating as already uploaded and waiting for npm to finish processing it.`
        );
      } else {
        logError(`Placeholder publish failed for ${name}: ${publishDetail}`);
        return { exitCode: OPERATOR_EXIT.FAILED, lines, rows: [] };
      }
    }

    // Wait until `npm view <name> version` answers with a version; keep
    // polling on both `missing` and `error` answers (up to 30 min by default).
    let visible = false;
    let lastDetail = "";
    const totalWaitMs =
      Math.max(0, visibilityMaxAttempts - 1) * visibilityPollMs;
    const waitLabel = formatWaitDuration(totalWaitMs);
    let waitedMs = 0;
    let nextProgressMs = visibilityProgressIntervalMs;

    log(
      `Waiting for ${name} to show on npm (the upload was accepted and npm is still processing it; polling \`npm view\` every ${visibilityPollMs / 1000} s for up to ${waitLabel}).`
    );

    for (let attempt = 1; attempt <= visibilityMaxAttempts; attempt += 1) {
      const check = await checkPackageOnNpm(run, npmTool, name);
      if (check.status === "present") {
        visible = true;
        log(`${name}@${check.version} is visible on npm.`);
        break;
      }
      lastDetail = check.detail;
      if (attempt < visibilityMaxAttempts) {
        if (visibilityProgressIntervalMs > 0 && waitedMs >= nextProgressMs) {
          log(
            `Still waiting for ${name} (${formatWaitDuration(waitedMs)} of up to ${waitLabel}): the upload was accepted and npm is still processing it.`
          );
          while (nextProgressMs <= waitedMs) {
            nextProgressMs += visibilityProgressIntervalMs;
          }
        }
        await sleep(visibilityPollMs);
        waitedMs += visibilityPollMs;
      }
    }

    if (!visible) {
      logError(
        `Timed out waiting for ${name} to appear via \`npm view ${name} version\` after ${waitLabel}${lastDetail ? ` (last answer: ${lastDetail})` : ""}. Wait, run \`npm view ${name} version\` later (or \`npm stage list ${name}\` to check whether it is staged for approval), then re-run this script with --apply — it will skip the publish.`
      );
      return { exitCode: OPERATOR_EXIT.FAILED, lines, rows: [] };
    }
  }

  const rows = await configureAndVerifyPackages({
    names: [name],
    npmTool,
    run,
    sleep,
    replace: parsed.replace,
    renew: parsed.renew,
    skipRegistryCheck: true,
    interactiveTty,
    log,
  });

  const row = rows[0];
  const ok =
    row?.result === ROW_RESULT.SET ||
    row?.result === ROW_RESULT.RENEWED ||
    row?.result === ROW_RESULT.ALREADY_SET;

  (ok ? log : logError)("");

  for (const tableLine of renderResultTable(rows)) {
    (ok ? log : logError)(tableLine);
  }

  if (ok) {
    log("");
    if (row.result === ROW_RESULT.SET || row.result === ROW_RESULT.RENEWED) {
      log(FORTY_EIGHT_HOUR_NOTICE);
    }
    log(
      "The provider's pull request can merge now so that the night's release publishes the real version."
    );
  }

  return {
    exitCode: ok ? OPERATOR_EXIT.OK : OPERATOR_EXIT.FAILED,
    dryRun: false,
    lines,
    rows,
  };
}
