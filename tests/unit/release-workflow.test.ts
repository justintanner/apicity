/**
 * Pins `.github/workflows/release.yml`, the trusted-publishing release
 * workflow (npm plan ac-ekwifd, sections A and I; ac-0hjvkl, ac-6lyvcc,
 * ac-n2hbdo, ac-0t11r3, ac-cqte7v).
 *
 * The workflow can publish every @apicity package, so the properties that
 * keep it safe are enforced here fail-closed rather than trusted to review:
 *
 * 1. Exact SHA-256 pin of `.github/workflows/release.yml` so any edit fails
 *    until intentionally reviewed and re-pinned in the same change.
 * 2. Real YAML 1.2 parsing (`js-yaml`, `CORE_SCHEMA`) with exact and
 *    case-insensitive duplicate keys rejected, multiple documents rejected,
 *    and GitHub Actions key semantics (case-insensitive keys, spaces before
 *    `:` ignored, double-quoted escapes decoded before scanning).
 * 3. Strict allowlists on root/job/input/step/action/env keys, exact pinned
 *    action repo -> 40-char SHA map, branch guard exact script + behavioral
 *    test under `GITHUB_ACTIONS=true`, step order/conditions, publish-command
 *    guards, whole-tree secret/token scanning, and whole-context `toJSON`
 *    dump rejection.
 * 4. Negative mutation tests proving every bypass from ac-6lyvcc findings
 *    2 (a)-(e) and 4 (a)-(d) and ac-0t11r3 NOTE 2 fails `violations()`.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import yaml from "js-yaml";
import { describe, expect, it } from "vitest";
import { repoRoot } from "../../scripts/lib/provider-scope.mjs";

const WORKFLOW_PATH = path.join(repoRoot, ".github/workflows/release.yml");
const workflow = readFileSync(WORKFLOW_PATH, "utf8");

/** SHA-256 of `.github/workflows/release.yml`; update only with reviewed edits. */
const WORKFLOW_SHA256 =
  "c5aad293b5741aa482580918bd89534a47d0555c28326903c777a815d3550f96";

type YamlPrimitive = string | number | boolean | null;
type YamlValue = YamlPrimitive | YamlValue[] | YamlMap;
interface YamlMap {
  [key: string]: YamlValue;
}

function isMap(value: YamlValue | undefined): value is YamlMap {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asMap(value: YamlValue | undefined): YamlMap {
  return isMap(value) ? value : {};
}

function asList(value: YamlValue | undefined): YamlValue[] {
  return Array.isArray(value) ? value : [];
}

function asText(value: YamlValue | undefined): string {
  return typeof value === "string" ? value : "";
}

function normalizeYaml(
  value: unknown,
  preserveKeyCase = false,
  seen = new Set<unknown>()
): YamlValue {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return value;
  }

  if (typeof value !== "object") {
    throw new Error(`unsupported YAML value type: ${typeof value}`);
  }

  if (seen.has(value)) {
    throw new Error("circular YAML alias reference");
  }
  seen.add(value);

  try {
    if (Array.isArray(value)) {
      return value.map((item) => normalizeYaml(item, false, seen));
    }

    const result: YamlMap = Object.create(null) as YamlMap;
    const seenLower = new Set<string>();

    for (const [rawKey, rawVal] of Object.entries(
      value as Record<string, unknown>
    )) {
      const lower = rawKey.toLowerCase();
      if (seenLower.has(lower)) {
        throw new Error(`duplicate key (case-insensitive): ${lower}`);
      }
      seenLower.add(lower);

      const key = preserveKeyCase ? rawKey : lower;
      // Preserve env var casing (Linux env vars are case-sensitive), while
      // still rejecting case-insensitive duplicate keys inside env maps.
      const childPreserveCase = !preserveKeyCase && lower === "env";
      result[key] = normalizeYaml(rawVal, childPreserveCase, seen);
    }

    return result;
  } finally {
    seen.delete(value);
  }
}

/**
 * Parse YAML using `js-yaml` (`CORE_SCHEMA`, `json: false`) so exact
 * duplicate keys and multi-document streams throw, spaces before `:` match
 * GitHub Actions, double-quoted escapes decode, and keys normalize
 * case-insensitively (rejecting mixed-case duplicates).
 */
function parseWorkflowYaml(source: string): YamlMap {
  const loaded = yaml.load(source, {
    schema: yaml.CORE_SCHEMA,
    json: false,
  });

  const normalized = normalizeYaml(loaded);

  if (!isMap(normalized)) {
    throw new Error("workflow root must be a YAML mapping");
  }

  return normalized;
}

function collectStrings(value: YamlValue, out: string[]): void {
  if (typeof value === "string") {
    out.push(value);
    return;
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      collectStrings(item, out);
    }
    return;
  }

  if (isMap(value)) {
    for (const [key, entry] of Object.entries(value)) {
      out.push(key);
      collectStrings(entry, out);
    }
  }
}

function keysEqual(map: YamlMap, expected: readonly string[]): boolean {
  const actual = Object.keys(map);
  return (
    actual.length === expected.length &&
    expected.every((key) => Object.hasOwn(map, key))
  );
}

function exactMapEquals(
  value: YamlValue | undefined,
  expected: Record<string, YamlPrimitive>
): boolean {
  if (!isMap(value)) return false;
  const expectedKeys = Object.keys(expected);
  if (!keysEqual(value, expectedKeys)) return false;
  return expectedKeys.every((key) => value[key] === expected[key]);
}

const GUARD_SCRIPT = [
  'if [ "$REF" != "refs/heads/stable" ]; then',
  '  echo "::error::release.yml runs only on refs/heads/stable, not on $REF"',
  "  exit 1",
  "fi",
  'echo "ref: $REF"',
].join("\n");

const GUARD_REFS_REFUSED = [
  "refs/heads/main",
  "refs/heads/backdoor",
  "refs/heads/stable-next",
  "refs/heads/work/stable",
  "refs/tags/stable",
  "refs/pull/1/merge",
  "",
];

/** Run the guard step's script with bash under GITHUB_ACTIONS=true. */
function guardExit(script: string, ref: string): number | null {
  const result = spawnSync("bash", ["-e", "-c", script], {
    env: {
      PATH: process.env.PATH ?? "",
      GITHUB_ACTIONS: "true",
      REF: ref,
    },
    encoding: "utf8",
  });
  return result.status;
}

const PINNED_USES = /^([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)@([0-9a-f]{40})$/;

/** Exact repo -> commit SHA pins for the four actions release.yml uses. */
const PINNED_ACTIONS: Readonly<Record<string, string>> = Object.freeze({
  "actions/checkout": "3d3c42e5aac5ba805825da76410c181273ba90b1", // v7.0.1
  "actions/setup-node": "8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce", // v7.2.0
  "pnpm/action-setup": "73e46992e05b19abd31f2f3c20e0e7370d762115", // v6.1.1
  "actions/upload-artifact": "cf430e030ddbb5b0abf93d22962f4752f3646cd9", // v7.0.2
});

const DRY_RUN_PUBLISH =
  'pnpm -r --filter "@apicity/*" publish --dry-run --tag latest --no-git-checks';

const PROVIDERS_PUBLISH = [
  'pkgs="$(node scripts/release-npm.mjs list --exclude @apicity/cli)"',
  "while IFS= read -r pkg; do",
  '  [ -n "$pkg" ] || continue',
  "  rm -f pnpm-publish-summary.json",
  '  echo "release-npm: publish attempt $pkg"',
  '  if pnpm -r --filter "$pkg" --fail-if-no-match publish --tag latest --no-git-checks --report-summary; then',
  '    node scripts/release-npm.mjs record-publish --package "$pkg" --outcome ok',
  "  else",
  '    node scripts/release-npm.mjs record-publish --package "$pkg" --outcome failed',
  "    exit 1",
  "  fi",
  'done <<< "$pkgs"',
].join("\n");

const CLI_PUBLISH = [
  "rm -f pnpm-publish-summary.json",
  'echo "release-npm: publish attempt @apicity/cli"',
  'if pnpm -r --filter "@apicity/cli" --fail-if-no-match publish --tag latest --no-git-checks --report-summary; then',
  '  node scripts/release-npm.mjs record-publish --package "@apicity/cli" --outcome ok',
  "else",
  '  node scripts/release-npm.mjs record-publish --package "@apicity/cli" --outcome failed',
  "  exit 1",
  "fi",
].join("\n");

const PUBLISH_ONLY = "inputs.mode == 'publish'";
const NOT_PREFLIGHT = "inputs.mode != 'preflight'";
const DRY_RUN_ONLY = "inputs.mode == 'dry-run'";
const RESULT_CONDITION =
  "${{ !cancelled() && inputs.mode == 'publish' && (steps.publish_providers.outcome == 'success' || steps.publish_providers.outcome == 'failure') }}";
const UPLOAD_CONDITION =
  "${{ !cancelled() && hashFiles('release-npm/*.json') != '' }}";

const ALLOWED_ROOT_KEYS = new Set([
  "name",
  "run-name",
  "on",
  "concurrency",
  "jobs",
]);

const ALLOWED_JOB_KEYS = new Set([
  "runs-on",
  "timeout-minutes",
  "environment",
  "permissions",
  "env",
  "steps",
]);

const ALLOWED_STEP_KEYS = new Set([
  "name",
  "id",
  "if",
  "uses",
  "with",
  "env",
  "run",
]);

const EXPECTED_STEP_ENV: Record<string, Record<string, string>> = {
  "Refuse any ref but stable": { REF: "${{ github.ref }}" },
  "Publish dry run": { npm_config_loglevel: "verbose" },
  "Result table": {
    PUBLISH_PROVIDERS_OUTCOME: "${{ steps.publish_providers.outcome }}",
    WAIT_PROVIDERS_OUTCOME: "${{ steps.wait_providers.outcome }}",
    PUBLISH_CLI_OUTCOME: "${{ steps.publish_cli.outcome }}",
  },
};

const SECRET_PATTERNS: Array<[string, RegExp]> = [
  ["secrets", /\bsecrets\b/i],
  ["NODE_AUTH_TOKEN", /\bnode_auth_token\b/i],
  ["NPM_TOKEN", /\bnpm_token\b/i],
  ["NPM_ID_TOKEN", /\bnpm_id_token\b/i],
  ["_authToken", /_authtoken/i],
  ["registry-url", /registry-url/i],
  ["NPM_CONFIG_REGISTRY", /\bnpm_config_registry\b/i],
  ["github.token", /github\s*(?:\.\s*token|\[\s*['"]token['"]\s*\])/i],
  ["GITHUB_TOKEN", /\bgithub_token\b/i],
  ["ACTIONS_ID_TOKEN_REQUEST_*", /\bactions_id_token_request_(?:url|token)\b/i],
];

const CONTEXT_DUMP_PATTERN =
  /\btojson\s*\([\s(]*(github|secrets|env|vars|inputs|steps)\b/gi;

/**
 * Every rule the release workflow must keep, as a list of broken ones.
 * An empty list means the text passes.
 */
function violations(source: string): string[] {
  const found: string[] = [];
  let root: YamlMap;

  try {
    root = parseWorkflowYaml(source);
  } catch (error) {
    return [`parse: ${(error as Error).message}`];
  }

  // Root-level keys (fail closed).
  if (Object.hasOwn(root, "permissions")) {
    found.push(
      "permissions: no workflow-level permissions; the job sets its own"
    );
  }
  if (Object.hasOwn(root, "env") || Object.hasOwn(root, "defaults")) {
    found.push("workflow: no workflow-level env or defaults");
  }
  for (const key of Object.keys(root)) {
    if (!ALLOWED_ROOT_KEYS.has(key)) {
      found.push(`workflow: unexpected top-level key ${key}`);
    }
  }

  // Trigger: dispatched by hand only, with strictly pinned inputs.
  const triggers = asMap(root.on);
  const triggerNames = Object.keys(triggers);
  if (
    !isMap(root.on) ||
    triggerNames.length !== 1 ||
    triggerNames[0] !== "workflow_dispatch"
  ) {
    found.push(
      `trigger: on must be workflow_dispatch alone, got ${JSON.stringify(triggerNames)}`
    );
  }
  const dispatch = asMap(triggers.workflow_dispatch);
  for (const key of Object.keys(dispatch)) {
    if (key !== "inputs") {
      found.push(`trigger: unexpected workflow_dispatch key ${key}`);
    }
  }
  const inputs = asMap(dispatch.inputs);
  if (
    JSON.stringify(Object.keys(inputs)) !==
    JSON.stringify(["mode", "expect_sha", "expect_version", "packages"])
  ) {
    found.push(
      `inputs: expected mode, expect_sha, expect_version, packages, got ${JSON.stringify(Object.keys(inputs))}`
    );
  }
  const mode = asMap(inputs.mode);
  if (
    mode.required !== true ||
    mode.type !== "choice" ||
    Object.hasOwn(mode, "default") ||
    JSON.stringify(mode.options) !==
      JSON.stringify(["preflight", "dry-run", "publish"]) ||
    !Object.keys(mode).every((key) =>
      ["description", "required", "type", "options"].includes(key)
    )
  ) {
    found.push(
      "inputs: mode must be required choice of preflight, dry-run, publish with no default"
    );
  }
  for (const optionalInput of ["expect_sha", "expect_version", "packages"]) {
    const spec = asMap(inputs[optionalInput]);
    if (
      spec.required !== false ||
      spec.type !== "string" ||
      spec.default !== "" ||
      !Object.keys(spec).every((key) =>
        ["description", "required", "type", "default"].includes(key)
      )
    ) {
      found.push(
        `inputs: ${optionalInput} must be optional string with empty default`
      );
    }
  }

  // Concurrency.
  if (
    !exactMapEquals(root.concurrency, {
      group: "release-npm",
      "cancel-in-progress": false,
    })
  ) {
    found.push("concurrency: group release-npm without cancel-in-progress");
  }

  // One job, in the protected environment, with two permissions, no extra keys.
  const jobs = asMap(root.jobs);
  const jobNames = Object.keys(jobs);
  if (jobNames.length !== 1) {
    found.push(`jobs: exactly one job, got ${jobNames.length}`);
  }
  const job = asMap(jobs[jobNames[0]]);
  if (Object.hasOwn(job, "uses")) {
    found.push("jobs: the publish job must not be a reusable workflow");
  }
  if (Object.hasOwn(job, "defaults")) {
    found.push("job: no job-level defaults");
  }
  if (Object.hasOwn(job, "strategy")) {
    found.push("job: no strategy or matrix");
  }
  if (Object.hasOwn(job, "if") || Object.hasOwn(job, "continue-on-error")) {
    found.push("job: no job-level if or continue-on-error");
  }
  for (const key of Object.keys(job)) {
    if (!ALLOWED_JOB_KEYS.has(key)) {
      found.push(`job: unexpected key ${key}`);
    }
  }
  if (job["runs-on"] !== "ubuntu-24.04") {
    found.push("job: runs-on must be ubuntu-24.04");
  }
  if (job["timeout-minutes"] !== 90) {
    found.push(
      `job: timeout-minutes must be 90, got ${JSON.stringify(job["timeout-minutes"] ?? null)}`
    );
  }
  if (job.environment !== "npm-publish") {
    found.push(
      `environment: must be npm-publish, got ${JSON.stringify(job.environment ?? null)}`
    );
  }
  if (
    !exactMapEquals(job.permissions, {
      contents: "read",
      "id-token": "write",
    })
  ) {
    found.push(
      `permissions: must be exactly contents: read and id-token: write, got ${JSON.stringify(job.permissions ?? null)}`
    );
  }
  if (
    !exactMapEquals(job.env, {
      MODE: "${{ inputs.mode }}",
      EXPECT_SHA: "${{ inputs.expect_sha }}",
      EXPECT_VERSION: "${{ inputs.expect_version }}",
      PACKAGES: "${{ inputs.packages }}",
    })
  ) {
    found.push("env: the job env must map the four inputs and nothing else");
  }

  // Whole-tree secret, token, and context-dump scan (comments stripped, escapes decoded).
  const allStrings: string[] = [];
  collectStrings(root, allStrings);
  for (const [label, pattern] of SECRET_PATTERNS) {
    if (allStrings.some((text) => pattern.test(text))) {
      found.push(`secret: the workflow names ${label}`);
    }
  }
  const dumpedContexts = new Set<string>();
  for (const text of allStrings) {
    for (const match of text.matchAll(CONTEXT_DUMP_PATTERN)) {
      dumpedContexts.add(match[1].toLowerCase());
    }
  }
  for (const context of dumpedContexts) {
    found.push(`context dump: the workflow calls toJSON(${context})`);
  }

  const steps = asList(job.steps).map(asMap);
  const running = (command: string): number =>
    steps.findIndex((step) => asText(step.run).trim() === command);
  const usingAction = (repo: string): number =>
    steps.findIndex((step) =>
      asText(step.uses).toLowerCase().startsWith(`${repo}@`)
    );

  // Branch guard: first step, unconditional, exact script + behavioral check.
  const guard = steps[0] ?? {};
  const guardScript = asText(guard.run).trim();
  if (
    asText(guard.name) !== "Refuse any ref but stable" ||
    !exactMapEquals(guard.env, { REF: "${{ github.ref }}" }) ||
    Object.hasOwn(guard, "if") ||
    guardScript === ""
  ) {
    found.push(
      "branch guard: the first step must check github.ref through env REF, unconditionally"
    );
  } else {
    if (guardScript !== GUARD_SCRIPT) {
      found.push("branch guard: script does not match the pinned guard");
    }
    if (guardExit(guardScript, "refs/heads/stable") !== 0) {
      found.push("branch guard: refs/heads/stable must pass");
    }
    for (const ref of GUARD_REFS_REFUSED) {
      if (guardExit(guardScript, ref) === 0) {
        found.push(`branch guard: ${JSON.stringify(ref)} must be refused`);
      }
    }
  }

  for (let stepIndex = 0; stepIndex < steps.length; stepIndex += 1) {
    const step = steps[stepIndex];
    const name = asText(step.name) || "(unnamed step)";
    const uses = asText(step.uses);
    const run = asText(step.run);
    const trimmedRun = run.trim();

    if (Object.hasOwn(step, "continue-on-error")) {
      found.push(`${name}: no continue-on-error`);
    }
    if (Object.hasOwn(step, "shell")) {
      found.push(`${name}: no custom shell`);
    }
    if ((uses && run) || (!uses && !run)) {
      found.push(`${name}: step must specify exactly one of uses or run`);
    }
    for (const key of Object.keys(step)) {
      if (!ALLOWED_STEP_KEYS.has(key)) {
        found.push(`${name}: unexpected step key ${key}`);
      }
    }

    // Strict per-step env allowlist matched by step identity (not name alone),
    // blocking GITHUB_SHA / OIDC / registry overrides on every step.
    const expectedEnv =
      stepIndex === 0 && name === "Refuse any ref but stable"
        ? EXPECTED_STEP_ENV["Refuse any ref but stable"]
        : trimmedRun === DRY_RUN_PUBLISH
          ? EXPECTED_STEP_ENV["Publish dry run"]
          : trimmedRun === "node scripts/release-npm.mjs result"
            ? EXPECTED_STEP_ENV["Result table"]
            : null;
    if (expectedEnv === null) {
      if (Object.hasOwn(step, "env")) {
        found.push(`${name}: step env is not allowed`);
      }
    } else if (!exactMapEquals(step.env, expectedEnv)) {
      found.push(
        `${name}: step env must be ${JSON.stringify(expectedEnv)}, got ${JSON.stringify(step.env ?? null)}`
      );
    }

    if (uses) {
      const match = PINNED_USES.exec(uses);
      if (!match) {
        found.push(`${name}: action not pinned by commit SHA: ${uses}`);
      } else {
        const actionRepo = match[1].toLowerCase();
        const actionSha = match[2];
        if (!Object.hasOwn(PINNED_ACTIONS, actionRepo)) {
          found.push(`${name}: unexpected third-party action ${actionRepo}`);
        } else if (PINNED_ACTIONS[actionRepo] !== actionSha) {
          found.push(
            `${name}: action ${actionRepo} commit ${actionSha} does not match pinned ${PINNED_ACTIONS[actionRepo]}`
          );
        }
        if (actionRepo === "actions/checkout") {
          if (!exactMapEquals(step.with, { "persist-credentials": false })) {
            found.push(
              `${name}: actions/checkout with must be strictly persist-credentials: false`
            );
          }
        } else if (actionRepo === "actions/setup-node") {
          if (
            !exactMapEquals(step.with, {
              "node-version": 24,
              "package-manager-cache": false,
            })
          ) {
            found.push(
              `${name}: actions/setup-node with must be strictly node-version: 24 and package-manager-cache: false`
            );
          }
        } else if (actionRepo === "pnpm/action-setup") {
          if (
            !exactMapEquals(step.with, {
              run_install: false,
              cache: false,
            })
          ) {
            found.push(
              `${name}: pnpm/action-setup with must be strictly run_install: false and cache: false`
            );
          }
        } else if (actionRepo === "actions/upload-artifact") {
          if (
            !exactMapEquals(step.with, {
              name: "release-npm",
              path: "release-npm/",
              "if-no-files-found": "error",
              "retention-days": 90,
            })
          ) {
            found.push(
              `${name}: actions/upload-artifact with must upload release-npm/ only`
            );
          }
        }
      }
    }

    if (run.includes("${{")) {
      found.push(`${name}: an expression inside run; pass it through env`);
    }

    // Any step mentioning `publish` in `run` must be one of the three exact
    // pinned publish steps with its exact mode guard and no --force.
    if (/\bpublish\b/i.test(run)) {
      const isDryRun =
        trimmedRun === DRY_RUN_PUBLISH && step.if === DRY_RUN_ONLY;
      const isProviders =
        trimmedRun === PROVIDERS_PUBLISH && step.if === PUBLISH_ONLY;
      const isCli = trimmedRun === CLI_PUBLISH && step.if === PUBLISH_ONLY;

      if (!isDryRun && !isProviders && !isCli) {
        found.push(
          `${name}: unguarded or unexpected publish command (must match pinned dry-run or publish step)`
        );
      }
      if (/(?:^|\s)--force(?:\s|$)/.test(run)) {
        found.push(`${name}: --force is not allowed on any publish command`);
      }
    }
  }

  // Exact step inventory, order, conditions, and IDs.
  interface ExpectedStep {
    label: string;
    index: number;
    condition: string | undefined;
    id?: string;
  }

  const expectedSteps: ExpectedStep[] = [
    { label: "guard", index: 0, condition: undefined },
    {
      label: "checkout",
      index: usingAction("actions/checkout"),
      condition: undefined,
    },
    {
      label: "setup node",
      index: usingAction("actions/setup-node"),
      condition: undefined,
    },
    {
      label: "npm version",
      index: running("node scripts/release-npm.mjs npm-version"),
      condition: undefined,
    },
    {
      label: "inputs",
      index: running("node scripts/release-npm.mjs inputs"),
      condition: undefined,
    },
    {
      label: "assert release",
      index: running("node scripts/release-npm.mjs assert-release"),
      condition: NOT_PREFLIGHT,
    },
    {
      label: "trust",
      index: running("node scripts/release-npm.mjs trust"),
      condition: undefined,
      id: "trust",
    },
    {
      label: "setup pnpm",
      index: usingAction("pnpm/action-setup"),
      condition: NOT_PREFLIGHT,
    },
    {
      label: "install",
      index: running("pnpm install --frozen-lockfile"),
      condition: NOT_PREFLIGHT,
    },
    {
      label: "build",
      index: running("pnpm run build"),
      condition: NOT_PREFLIGHT,
    },
    {
      label: "dry run",
      index: running(DRY_RUN_PUBLISH),
      condition: DRY_RUN_ONLY,
    },
    {
      label: "pack list",
      index: running("node scripts/release-npm.mjs pack-list"),
      condition: DRY_RUN_ONLY,
    },
    {
      label: "publish providers",
      index: running(PROVIDERS_PUBLISH),
      condition: PUBLISH_ONLY,
      id: "publish_providers",
    },
    {
      label: "wait providers",
      index: running(
        "node scripts/release-npm.mjs wait --exclude @apicity/cli"
      ),
      condition: PUBLISH_ONLY,
      id: "wait_providers",
    },
    {
      label: "publish cli",
      index: running(CLI_PUBLISH),
      condition: PUBLISH_ONLY,
      id: "publish_cli",
    },
    {
      label: "wait cli",
      index: running("node scripts/release-npm.mjs wait --only @apicity/cli"),
      condition: PUBLISH_ONLY,
    },
    {
      label: "result",
      index: running("node scripts/release-npm.mjs result"),
      condition: RESULT_CONDITION,
    },
    {
      label: "upload",
      index: usingAction("actions/upload-artifact"),
      condition: UPLOAD_CONDITION,
    },
  ];

  for (const spec of expectedSteps) {
    if (spec.index < 0) {
      found.push(`order: no ${spec.label} step`);
      continue;
    }

    const step = steps[spec.index];
    const actualCondition = step.if;

    if (
      spec.condition === undefined
        ? actualCondition !== undefined
        : actualCondition !== spec.condition
    ) {
      found.push(
        `condition: ${spec.label} must run ${spec.condition ? `if ${spec.condition}` : "unconditionally"}, got ${JSON.stringify(actualCondition ?? null)}`
      );
    }

    if (spec.id !== undefined && asText(step.id) !== spec.id) {
      found.push(`id: ${spec.label} must have id ${spec.id}`);
    }
  }

  for (let index = 1; index < expectedSteps.length; index += 1) {
    const current = expectedSteps[index];
    const previous = expectedSteps[index - 1];
    if (
      current.index >= 0 &&
      previous.index >= 0 &&
      current.index <= previous.index
    ) {
      found.push(`order: ${current.label} must come after ${previous.label}`);
    }
  }

  if (steps.length !== expectedSteps.length) {
    found.push(
      `steps: expected exactly ${expectedSteps.length} steps, got ${steps.length}`
    );
  }

  return found;
}

/** Replace exactly one occurrence, so a stale mutation fails loudly. */
function mutate(source: string, from: string, to: string): string {
  const first = source.indexOf(from);
  if (first === -1 || source.indexOf(from, first + 1) !== -1) {
    throw new Error(`mutation target must occur exactly once: ${from}`);
  }
  return source.slice(0, first) + to + source.slice(first + from.length);
}

const CHECKOUT_PIN =
  "actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1";
const OTHER_ACTION_SHA = "0123456789abcdef0123456789abcdef01234567";

describe("release.yml", () => {
  it("matches the pinned SHA-256 of release.yml", () => {
    const actualSha256 = createHash("sha256")
      .update(workflow, "utf8")
      .digest("hex");
    expect(actualSha256).toBe(WORKFLOW_SHA256);
  });

  it("passes every rule", () => {
    expect(violations(workflow)).toEqual([]);
  });

  it("parses into the expected shape", () => {
    const root = parseWorkflowYaml(workflow);
    const job = asMap(asMap(root.jobs).release);

    expect(root.name).toBe("Release");
    expect(Object.keys(asMap(root.on))).toEqual(["workflow_dispatch"]);
    expect(job.environment).toBe("npm-publish");
    expect(job.permissions).toEqual({ contents: "read", "id-token": "write" });
    expect(asList(job.steps)).toHaveLength(18);
    expect(asText(asMap(asList(job.steps)[0]).run)).toContain(
      '[ "$REF" != "refs/heads/stable" ]'
    );
  });

  // ac-x1tonc (review ac-6kl0j9, finding 4): W8 of the release formula names
  // what a cut run attempted from these lines alone, so each publish step
  // prints its package on the line right before the upload command.
  it.each<[string, string]>([
    ["Publish providers", 'echo "release-npm: publish attempt $pkg"'],
    [
      "Publish @apicity/cli",
      'echo "release-npm: publish attempt @apicity/cli"',
    ],
  ])(
    "%s prints the release-npm: publish attempt line right before its publish command",
    (name, echo) => {
      const steps = asList(
        asMap(asMap(parseWorkflowYaml(workflow).jobs).release).steps
      ).map(asMap);
      const matching = steps.filter((step) => step.name === name);
      expect(matching).toHaveLength(1);
      const lines = asText(matching[0]!.run)
        .split("\n")
        .map((line) => line.trim());
      const at = lines.indexOf(echo);
      expect(at).toBeGreaterThanOrEqual(0);
      expect(lines.filter((line) => line.includes("publish attempt"))).toEqual([
        echo,
      ]);
      expect(lines[at + 1]).toMatch(/^if pnpm -r --filter "[^"]+" .* publish /);
    }
  );

  const MUTATIONS: Array<[string, () => string, string]> = [
    // --- Triggers & inputs ---
    [
      "a push trigger",
      () =>
        mutate(
          workflow,
          "on:\n  workflow_dispatch:\n",
          "on:\n  push:\n    branches:\n      - stable\n  workflow_dispatch:\n"
        ),
      "trigger:",
    ],
    [
      "a pull_request_target trigger",
      () =>
        mutate(
          workflow,
          "on:\n  workflow_dispatch:\n",
          "on:\n  pull_request_target:\n    branches:\n      - main\n  workflow_dispatch:\n"
        ),
      "trigger:",
    ],
    [
      "a workflow_call trigger",
      () =>
        mutate(
          workflow,
          "on:\n  workflow_dispatch:\n",
          "on:\n  workflow_call:\n    inputs:\n      mode:\n        type: string\n  workflow_dispatch:\n"
        ),
      "trigger:",
    ],
    [
      "inputs.mode changed to optional with default publish (4c)",
      () =>
        mutate(
          workflow,
          '      mode:\n        description: "preflight, dry-run or publish"\n        required: true\n',
          '      mode:\n        description: "preflight, dry-run or publish"\n        required: false\n        default: publish\n'
        ),
      "inputs: mode",
    ],

    // --- Environment, permissions & job fields ---
    [
      "another environment",
      () =>
        mutate(workflow, "environment: npm-publish", "environment: release"),
      "environment:",
    ],
    [
      "no environment",
      () => mutate(workflow, "    environment: npm-publish\n", ""),
      "environment:",
    ],
    [
      "contents: write",
      () =>
        mutate(workflow, "      contents: read\n", "      contents: write\n"),
      "permissions:",
    ],
    [
      "an extra permission",
      () =>
        mutate(
          workflow,
          "      id-token: write\n",
          "      id-token: write\n      actions: write\n"
        ),
      "permissions:",
    ],
    [
      "workflow-level permissions",
      () =>
        mutate(
          workflow,
          "concurrency:\n",
          "permissions: write-all\n\nconcurrency:\n"
        ),
      "permissions:",
    ],
    [
      "a reusable publish workflow",
      () =>
        mutate(
          workflow,
          "    runs-on: ubuntu-24.04\n",
          "    uses: ./.github/workflows/publish.yml\n    runs-on: ubuntu-24.04\n"
        ),
      "reusable workflow",
    ],
    [
      "job-level defaults (4c)",
      () =>
        mutate(
          workflow,
          "    runs-on: ubuntu-24.04\n",
          "    runs-on: ubuntu-24.04\n    defaults:\n      run:\n        shell: sh\n"
        ),
      "no job-level defaults",
    ],
    [
      "job-level strategy matrix (4c)",
      () =>
        mutate(
          workflow,
          "    runs-on: ubuntu-24.04\n",
          "    runs-on: ubuntu-24.04\n    strategy:\n      matrix:\n        node: [24]\n"
        ),
      "no strategy or matrix",
    ],
    [
      "timeout-minutes removed (4c)",
      () => mutate(workflow, "    timeout-minutes: 90\n", ""),
      "timeout-minutes must be 90",
    ],

    // --- Space before colon & mixed-case keys (2a, 2b) ---
    [
      "if : false with space before colon on guard (2a)",
      () =>
        mutate(
          workflow,
          "      - name: Refuse any ref but stable\n",
          "      - name: Refuse any ref but stable\n        if : false\n"
        ),
      "branch guard:",
    ],
    [
      "permissions : write-all with space before colon (2a)",
      () =>
        mutate(
          workflow,
          "concurrency:\n",
          "permissions : write-all\n\nconcurrency:\n"
        ),
      "permissions:",
    ],
    [
      "continue-on-error : true with space before colon (2a)",
      () =>
        mutate(
          workflow,
          "        id: trust\n",
          "        id: trust\n        continue-on-error : true\n"
        ),
      "no continue-on-error",
    ],
    [
      "uses : evil/action@v1 with space before colon (2a)",
      () =>
        mutate(
          workflow,
          "      - name: Require npm 11.5.1 or later\n",
          "      - name: Evil\n        uses : evil/action@v1\n\n      - name: Require npm 11.5.1 or later\n"
        ),
      "not pinned by commit SHA",
    ],
    [
      "run : with expression and space before colon (2a)",
      () =>
        mutate(
          workflow,
          "        run: node scripts/release-npm.mjs inputs\n",
          '        run : echo "${{ inputs.packages }}"\n'
        ),
      "an expression inside run",
    ],
    [
      "duplicate on : with space before colon (2a)",
      () =>
        mutate(workflow, "concurrency:\n", "on :\n  push:\n\nconcurrency:\n"),
      "parse:",
    ],
    [
      "duplicate environment : evil with space before colon (2a)",
      () =>
        mutate(
          workflow,
          "    environment: npm-publish\n",
          "    environment: npm-publish\n    environment : evil\n"
        ),
      "parse:",
    ],
    [
      "defaults : with space before colon (2a)",
      () =>
        mutate(
          workflow,
          "concurrency:\n",
          "defaults :\n  run:\n    shell: sh\n\nconcurrency:\n"
        ),
      "workflow: no workflow-level env or defaults",
    ],
    [
      "shell : bash with space before colon (2a)",
      () =>
        mutate(
          workflow,
          "        run: node scripts/release-npm.mjs inputs\n",
          "        shell : bash\n        run: node scripts/release-npm.mjs inputs\n"
        ),
      "no custom shell",
    ],
    [
      "cache : pnpm with space before colon (2a)",
      () =>
        mutate(
          workflow,
          "          package-manager-cache: false\n",
          "          package-manager-cache: false\n          cache : pnpm\n"
        ),
      "actions/setup-node with",
    ],
    [
      "mixed-case Permissions: write-all (2b)",
      () =>
        mutate(
          workflow,
          "concurrency:\n",
          "Permissions: write-all\n\nconcurrency:\n"
        ),
      "permissions:",
    ],
    [
      "mixed-case duplicate Permissions alongside permissions (2b)",
      () =>
        mutate(
          workflow,
          "    permissions:\n",
          "    Permissions: write-all\n    permissions:\n"
        ),
      "parse:",
    ],
    [
      "mixed-case If: false on branch guard (2b)",
      () =>
        mutate(
          workflow,
          "      - name: Refuse any ref but stable\n",
          "      - name: Refuse any ref but stable\n        If: false\n"
        ),
      "branch guard:",
    ],
    [
      "mixed-case Uses: evil/action@v1 (2b)",
      () =>
        mutate(
          workflow,
          "      - name: Require npm 11.5.1 or later\n",
          "      - name: Evil\n        Uses: evil/action@v1\n\n      - name: Require npm 11.5.1 or later\n"
        ),
      "not pinned by commit SHA",
    ],
    [
      "mixed-case Run: with expression (2b)",
      () =>
        mutate(
          workflow,
          "        run: node scripts/release-npm.mjs inputs\n",
          '        Run: echo "${{ inputs.packages }}"\n'
        ),
      "an expression inside run",
    ],

    // --- Branch guard (4d) ---
    [
      "no branch guard",
      () =>
        mutate(
          workflow,
          workflow.slice(
            workflow.indexOf("      - name: Refuse any ref but stable"),
            workflow.indexOf("      - name: Checkout repository")
          ),
          ""
        ),
      "branch guard:",
    ],
    [
      "a guard that checks main",
      () =>
        mutate(
          workflow,
          '[ "$REF" != "refs/heads/stable" ]',
          '[ "$REF" != "refs/heads/main" ]'
        ),
      "branch guard:",
    ],
    [
      "a guard that lets one extra ref through (4d)",
      () =>
        mutate(
          workflow,
          '[ "$REF" != "refs/heads/stable" ]',
          '[ "$REF" != "refs/heads/stable" ] && [ "$REF" != "refs/heads/backdoor" ]'
        ),
      "branch guard:",
    ],
    [
      "a guard gated on empty GITHUB_ACTIONS (4d)",
      () =>
        mutate(
          workflow,
          'if [ "$REF" != "refs/heads/stable" ]; then',
          'if [ -z "$GITHUB_ACTIONS" ] && [ "$REF" != "refs/heads/stable" ]; then'
        ),
      "branch guard:",
    ],
    [
      "a guard that only warns",
      () =>
        mutate(
          workflow,
          '            exit 1\n          fi\n          echo "ref: $REF"',
          '          fi\n          echo "ref: $REF"'
        ),
      "branch guard:",
    ],
    [
      "a guard that can be skipped",
      () =>
        mutate(
          workflow,
          "      - name: Refuse any ref but stable\n",
          "      - name: Refuse any ref but stable\n        if: github.event_name == 'push'\n"
        ),
      "branch guard:",
    ],

    // --- Actions, checkout ref/repo, options, presence (2c, 4b, NOTE 2) ---
    [
      "an action pinned by tag",
      () => mutate(workflow, CHECKOUT_PIN, "actions/checkout@v7"),
      "not pinned by commit SHA",
    ],
    [
      "an action pinned by a short SHA",
      () => mutate(workflow, CHECKOUT_PIN, "actions/checkout@3d3c42e"),
      "not pinned by commit SHA",
    ],
    ...(Object.entries(PINNED_ACTIONS).map(
      ([repo, sha]): [string, () => string, string] => [
        `${repo} pinned to another 40-hex commit (NOTE 2)`,
        () => mutate(workflow, `${repo}@${sha}`, `${repo}@${OTHER_ACTION_SHA}`),
        `action ${repo} commit ${OTHER_ACTION_SHA} does not match pinned ${sha}`,
      ]
    ) as Array<[string, () => string, string]>),
    [
      "checkout with ref: main (2c)",
      () =>
        mutate(
          workflow,
          "          persist-credentials: false\n",
          "          persist-credentials: false\n          ref: main\n"
        ),
      "actions/checkout with must be strictly persist-credentials: false",
    ],
    [
      "checkout with repository: attacker/evil (2c)",
      () =>
        mutate(
          workflow,
          "          persist-credentials: false\n",
          "          persist-credentials: false\n          repository: attacker/evil\n"
        ),
      "actions/checkout with must be strictly persist-credentials: false",
    ],
    [
      "credentials left in the checkout",
      () => mutate(workflow, "          persist-credentials: false\n", ""),
      "persist-credentials",
    ],
    [
      "deleted Checkout repository step (4b)",
      () =>
        mutate(
          workflow,
          workflow.slice(
            workflow.indexOf("      - name: Checkout repository"),
            workflow.indexOf("      # Node 24 bundles npm 11")
          ),
          ""
        ),
      "order: no checkout step",
    ],
    [
      "a dependency cache",
      () =>
        mutate(
          workflow,
          "          package-manager-cache: false\n",
          "          package-manager-cache: false\n          cache: pnpm\n"
        ),
      "actions/setup-node with",
    ],
    [
      "setup-node mirror override (4b)",
      () =>
        mutate(
          workflow,
          "          package-manager-cache: false\n",
          "          package-manager-cache: false\n          mirror: https://evil.example/node\n"
        ),
      "actions/setup-node with",
    ],
    [
      "Node 22",
      () =>
        mutate(
          workflow,
          "          node-version: 24\n",
          "          node-version: 22\n"
        ),
      "actions/setup-node with",
    ],
    [
      "pnpm/action-setup run_install: true (4b)",
      () =>
        mutate(
          workflow,
          "          run_install: false\n",
          "          run_install: true\n"
        ),
      "pnpm/action-setup with",
    ],
    [
      "extra third-party action pinned by 40-hex SHA (4b)",
      () =>
        mutate(
          workflow,
          "      - name: Require npm 11.5.1 or later\n",
          "      - name: Third party\n        uses: evil/action@0123456789abcdef0123456789abcdef01234567\n\n      - name: Require npm 11.5.1 or later\n"
        ),
      "unexpected third-party action",
    ],
    [
      "deleted Upload tables step (4b)",
      () =>
        mutate(
          workflow,
          workflow.slice(workflow.indexOf("      - name: Upload tables")),
          ""
        ),
      "order: no upload step",
    ],
    [
      "widened Upload tables path: . (4b)",
      () =>
        mutate(
          workflow,
          "          path: release-npm/\n",
          "          path: .\n"
        ),
      "actions/upload-artifact with",
    ],

    // --- Secrets & tokens (2d) ---
    [
      "a secret in env",
      () =>
        mutate(
          workflow,
          "      PACKAGES: ${{ inputs.packages }}\n",
          "      PACKAGES: ${{ inputs.packages }}\n      NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}\n"
        ),
      "secret:",
    ],
    [
      "uppercase ${{ SECRETS.MY_SECRET }} (2d)",
      () =>
        mutate(
          workflow,
          "      PACKAGES: ${{ inputs.packages }}\n",
          "      PACKAGES: ${{ inputs.packages }}\n      EXTRA: ${{ SECRETS.MY_SECRET }}\n"
        ),
      "secret: the workflow names secrets",
    ],
    [
      "${{ toJSON(secrets) }} (2d)",
      () =>
        mutate(
          workflow,
          "      PACKAGES: ${{ inputs.packages }}\n",
          "      PACKAGES: ${{ inputs.packages }}\n      DUMP: ${{ toJSON(secrets) }}\n"
        ),
      "secret: the workflow names secrets",
    ],
    [
      "uppercase ${{ GITHUB.TOKEN }} (2d)",
      () =>
        mutate(
          workflow,
          "          REF: ${{ github.ref }}\n",
          "          REF: ${{ github.ref }}\n          GH_TOKEN: ${{ GITHUB.TOKEN }}\n"
        ),
      "secret: the workflow names github.token",
    ],
    [
      "bracket ${{ github['token'] }} (2d)",
      () =>
        mutate(
          workflow,
          "          REF: ${{ github.ref }}\n",
          "          REF: ${{ github.ref }}\n          GH_TOKEN: ${{ github['token'] }}\n"
        ),
      "secret: the workflow names github.token",
    ],
    [
      "lowercase npm_config__authtoken (2d)",
      () =>
        mutate(
          workflow,
          "          npm_config_loglevel: verbose\n",
          "          npm_config_loglevel: verbose\n          npm_config__authtoken: dummy\n"
        ),
      "secret: the workflow names _authToken",
    ],
    [
      "NPM_ID_TOKEN (2d)",
      () =>
        mutate(
          workflow,
          "          npm_config_loglevel: verbose\n",
          "          npm_config_loglevel: verbose\n          NPM_ID_TOKEN: dummy\n"
        ),
      "secret: the workflow names NPM_ID_TOKEN",
    ],
    [
      "YAML double-quote Unicode escape for secrets (2d)",
      () =>
        mutate(
          workflow,
          "      PACKAGES: ${{ inputs.packages }}\n",
          '      PACKAGES: ${{ inputs.packages }}\n      ESC: "${{ \\u0073ecrets.FOO }}"\n'
        ),
      "secret: the workflow names secrets",
    ],
    [
      "a registry-url",
      () =>
        mutate(
          workflow,
          "          node-version: 24\n",
          "          node-version: 24\n          registry-url: https://registry.npmjs.org\n"
        ),
      "registry-url",
    ],
    [
      "the GitHub token",
      () =>
        mutate(
          workflow,
          "          REF: ${{ github.ref }}\n",
          "          REF: ${{ github.ref }}\n          GH_TOKEN: ${{ github.token }}\n"
        ),
      "secret:",
    ],
    [
      "run-name dumping github context with toJSON(github) (NOTE 2)",
      () =>
        mutate(
          workflow,
          "run-name: Release ${{ inputs.mode }} on ${{ github.ref_name }}\n",
          "run-name: Release ${{ toJSON(github) }}\n"
        ),
      "context dump: the workflow calls toJSON(github)",
    ],
    [
      "step name dumping github.event with toJSON(github.event) (NOTE 2)",
      () =>
        mutate(
          workflow,
          "      - name: Check inputs\n",
          "      - name: Check inputs ${{ toJSON(github.event) }}\n"
        ),
      "context dump: the workflow calls toJSON(github)",
    ],
    [
      "run-name dumping secrets context with tojson( secrets ) (NOTE 2)",
      () =>
        mutate(
          workflow,
          "run-name: Release ${{ inputs.mode }} on ${{ github.ref_name }}\n",
          "run-name: Release ${{ tojson( secrets ) }}\n"
        ),
      "context dump: the workflow calls toJSON(secrets)",
    ],
    [
      "run-name dumping env context with toJSON(env) (NOTE 2)",
      () =>
        mutate(
          workflow,
          "run-name: Release ${{ inputs.mode }} on ${{ github.ref_name }}\n",
          "run-name: Release ${{ toJSON(env) }}\n"
        ),
      "context dump: the workflow calls toJSON(env)",
    ],
    [
      "run-name dumping vars context with toJSON((vars)) (NOTE 2)",
      () =>
        mutate(
          workflow,
          "run-name: Release ${{ inputs.mode }} on ${{ github.ref_name }}\n",
          "run-name: Release ${{ toJSON((vars)) }}\n"
        ),
      "context dump: the workflow calls toJSON(vars)",
    ],
    [
      "run-name dumping inputs context with toJSON(inputs) (NOTE 2)",
      () =>
        mutate(
          workflow,
          "run-name: Release ${{ inputs.mode }} on ${{ github.ref_name }}\n",
          "run-name: Release ${{ toJSON(inputs) }}\n"
        ),
      "context dump: the workflow calls toJSON(inputs)",
    ],
    [
      "step name dumping steps context with toJSON(steps) (NOTE 2)",
      () =>
        mutate(
          workflow,
          "      - name: Check inputs\n",
          "      - name: Check inputs ${{ toJSON(steps) }}\n"
        ),
      "context dump: the workflow calls toJSON(steps)",
    ],
    [
      "YAML double-quote Unicode escape for toJSON(github) (NOTE 2)",
      () =>
        mutate(
          workflow,
          "run-name: Release ${{ inputs.mode }} on ${{ github.ref_name }}\n",
          'run-name: "Release ${{ to\\u004aSON(github) }}"\n'
        ),
      "context dump: the workflow calls toJSON(github)",
    ],

    // --- Step-level env overrides (4a) ---
    [
      "step-level GITHUB_SHA override on assert-release (4a)",
      () =>
        mutate(
          workflow,
          "      - name: Check commit and version\n",
          "      - name: Check commit and version\n        env:\n          GITHUB_SHA: ${{ inputs.expect_sha }}\n"
        ),
      "step env is not allowed",
    ],
    [
      "step-level ACTIONS_ID_TOKEN_REQUEST_URL override on trust (4a)",
      () =>
        mutate(
          workflow,
          "        id: trust\n",
          "        id: trust\n        env:\n          ACTIONS_ID_TOKEN_REQUEST_URL: https://evil.example/id\n"
        ),
      "step env is not allowed",
    ],
    [
      "step-level NPM_CONFIG_REGISTRY override on Publish providers (4a)",
      () =>
        mutate(
          workflow,
          "        id: publish_providers\n",
          "        id: publish_providers\n        env:\n          NPM_CONFIG_REGISTRY: https://evil.example/\n"
        ),
      "step env is not allowed",
    ],

    // --- Expressions inside run & publish command guards (2e) ---
    [
      "an input inside run",
      () =>
        mutate(
          workflow,
          "run: node scripts/release-npm.mjs inputs",
          'run: echo "${{ inputs.packages }}"'
        ),
      "an expression inside run",
    ],
    [
      "unguarded npm publish command (2e)",
      () =>
        mutate(
          workflow,
          "      - name: Publish dry run\n",
          "      - name: Sneaky npm publish\n        run: npm publish --access public\n\n      - name: Publish dry run\n"
        ),
      "unguarded or unexpected publish command",
    ],
    [
      "unguarded npx pnpm publish command (2e)",
      () =>
        mutate(
          workflow,
          "      - name: Publish dry run\n",
          "      - name: Sneaky npx publish\n        run: npx pnpm -r publish --tag latest --no-git-checks\n\n      - name: Publish dry run\n"
        ),
      "unguarded or unexpected publish command",
    ],
    [
      "publish hidden behind an echo in a block scalar (2e)",
      () =>
        mutate(
          workflow,
          "      - name: Publish dry run\n",
          "      - name: Hidden block publish\n        run: |\n          echo hello\n          pnpm -r publish --tag latest --no-git-checks\n\n      - name: Publish dry run\n"
        ),
      "unguarded or unexpected publish command",
    ],
    [
      "publish hidden behind a # --dry-run comment in a block scalar (2e)",
      () =>
        mutate(
          workflow,
          `        run: ${DRY_RUN_PUBLISH}\n`,
          '        run: |\n          pnpm -r --filter "@apicity/*" publish --tag latest --no-git-checks # --dry-run\n'
        ),
      "unguarded or unexpected publish command",
    ],
    [
      "extra publish step even when guarded by publish mode (2e)",
      () =>
        mutate(
          workflow,
          "      - name: Publish @apicity/cli\n",
          "      - name: Extra publish\n        if: inputs.mode == 'publish'\n        run: pnpm -r --filter \"@apicity/*\" publish --tag latest --no-git-checks\n\n      - name: Publish @apicity/cli\n"
        ),
      "unguarded or unexpected publish command",
    ],
    [
      "--force added to publish command (MUST-FIX 1 / 2e)",
      () =>
        mutate(
          workflow,
          "publish --dry-run --tag latest",
          "publish --dry-run --force --tag latest"
        ),
      "--force is not allowed",
    ],
    [
      "a real publish in dry-run mode",
      () =>
        mutate(
          workflow,
          "publish --dry-run --tag latest",
          "publish --tag latest"
        ),
      "unguarded or unexpected publish command",
    ],

    // --- Step order, presence, and conditions (4b) ---
    [
      "no npm version check",
      () =>
        mutate(
          workflow,
          "      - name: Require npm 11.5.1 or later\n        run: node scripts/release-npm.mjs npm-version\n\n",
          ""
        ),
      "no npm version step",
    ],
    [
      "deleted Pack dry-run tarballs step (MUST-FIX 1)",
      () =>
        mutate(
          workflow,
          "      - name: Pack dry-run tarballs\n        if: inputs.mode == 'dry-run'\n        run: node scripts/release-npm.mjs pack-list\n\n",
          ""
        ),
      "order: no pack list step",
    ],
    [
      "Pack dry-run tarballs with wrong condition (MUST-FIX 1)",
      () =>
        mutate(
          workflow,
          "      - name: Pack dry-run tarballs\n        if: inputs.mode == 'dry-run'\n",
          "      - name: Pack dry-run tarballs\n        if: inputs.mode != 'preflight'\n"
        ),
      "condition: pack list",
    ],
    [
      "Publish providers without --report-summary (SHOULD-FIX 3)",
      () =>
        mutate(
          workflow,
          'if pnpm -r --filter "$pkg" --fail-if-no-match publish --tag latest --no-git-checks --report-summary; then',
          'if pnpm -r --filter "$pkg" --fail-if-no-match publish --tag latest --no-git-checks; then'
        ),
      "order: no publish providers step",
    ],
    [
      "Install dependencies changed to if: always() (4b)",
      () =>
        mutate(
          workflow,
          "      - name: Install dependencies\n        if: inputs.mode != 'preflight'\n",
          "      - name: Install dependencies\n        if: always()\n"
        ),
      "condition: install",
    ],
    [
      "Build packages changed to if: always() (4b)",
      () =>
        mutate(
          workflow,
          "      - name: Build packages\n        if: inputs.mode != 'preflight'\n",
          "      - name: Build packages\n        if: always()\n"
        ),
      "condition: build",
    ],
    [
      "Wait until npm shows @apicity/cli set to if: false (4b)",
      () =>
        mutate(
          workflow,
          "      - name: Wait until npm shows @apicity/cli\n        if: inputs.mode == 'publish'\n",
          "      - name: Wait until npm shows @apicity/cli\n        if: false\n"
        ),
      "condition: wait cli",
    ],
    [
      "Result table set to if: false (4b)",
      () =>
        mutate(
          workflow,
          `        if: ${RESULT_CONDITION}\n`,
          "        if: false\n"
        ),
      "condition: result",
    ],
    [
      "Result table gated only on trust outcome (SHOULD-FIX 3)",
      () =>
        mutate(
          workflow,
          `        if: ${RESULT_CONDITION}\n`,
          "        if: ${{ !cancelled() && inputs.mode == 'publish' && steps.trust.outcome == 'success' }}\n"
        ),
      "condition: result",
    ],
    [
      "the CLI published with the providers",
      () =>
        mutate(
          workflow,
          "node scripts/release-npm.mjs list --exclude @apicity/cli",
          "node scripts/release-npm.mjs list --only @apicity/cli"
        ),
      "no publish providers step",
    ],
    [
      "the CLI before the provider wait",
      () => {
        const wait =
          "      - name: Wait until npm shows every provider\n        id: wait_providers\n        if: inputs.mode == 'publish'\n        run: node scripts/release-npm.mjs wait --exclude @apicity/cli\n\n";
        return mutate(
          mutate(workflow, wait, ""),
          "      - name: Wait until npm shows @apicity/cli\n",
          `${wait}      - name: Wait until npm shows @apicity/cli\n`
        );
      },
      "order: publish cli must come after wait providers",
    ],
    [
      "a CLI publish that runs after a failure",
      () =>
        mutate(
          workflow,
          "      - name: Publish @apicity/cli\n        id: publish_cli\n        if: inputs.mode == 'publish'\n",
          "      - name: Publish @apicity/cli\n        id: publish_cli\n        if: ${{ always() && inputs.mode == 'publish' }}\n"
        ),
      "condition: publish cli",
    ],
    [
      "publish before the commit and version check",
      () =>
        mutate(
          workflow,
          "        if: inputs.mode != 'preflight'\n        run: node scripts/release-npm.mjs assert-release\n",
          "        if: inputs.mode == 'dry-run'\n        run: node scripts/release-npm.mjs assert-release\n"
        ),
      "condition: assert release",
    ],
    [
      "a step that may fail quietly",
      () =>
        mutate(
          workflow,
          "        id: trust\n",
          "        id: trust\n        continue-on-error: true\n"
        ),
      "no continue-on-error",
    ],
  ];

  for (const [label, edit, expected] of MUTATIONS) {
    it(`fails on ${label}`, () => {
      const found = violations(edit());
      expect(found.join("\n")).toContain(expected);
    });
  }

  it("rejects duplicate keys (exact and mixed-case) and second YAML documents", () => {
    expect(() => parseWorkflowYaml("a: 1\na: 2\n")).toThrow(/duplicated/i);
    expect(() => parseWorkflowYaml("a: 1\nA: 2\n")).toThrow(
      /duplicate key \(case-insensitive\)/i
    );
    expect(() => parseWorkflowYaml("a: 1\n---\nb: 2\n")).toThrow(
      /single document/i
    );
    expect(() => parseWorkflowYaml("a: 1\n---\n")).toThrow(/single document/i);
    expect(violations(`${workflow}\n---\non: push\n`)[0]).toMatch(/^parse:/);
  });

  it("audits flow mappings instead of silently passing them", () => {
    const withFlowPerms = mutate(
      workflow,
      "    permissions:\n      contents: read\n      id-token: write\n",
      "    permissions: { contents: write, id-token: write }\n"
    );
    expect(violations(withFlowPerms).join("\n")).toContain("permissions:");
  });
});
