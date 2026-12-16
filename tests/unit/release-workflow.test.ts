/**
 * Pins `.github/workflows/release.yml`, the trusted-publishing release
 * workflow (npm plan ac-ekwifd, sections A and I; ac-0hjvkl).
 *
 * The workflow can publish every @apicity package, so the properties that
 * keep it safe are checked here rather than trusted to review: it runs only
 * when dispatched, only on stable, only in the environment npm-publish, with
 * no permission beyond `contents: read` and `id-token: write`, with every
 * action pinned by commit SHA, with no secret, with inputs reaching scripts
 * only through env, and with @apicity/cli published only after npm shows
 * every provider.
 *
 * `violations()` audits a workflow text and lists every broken rule. The
 * first test runs it on the committed file. The mutation table then edits
 * the committed text one way at a time and proves each rule fails when it
 * should, so a weakened check cannot pass silently.
 *
 * The file is parsed with a small YAML-subset parser (block mappings, block
 * sequences, quoted and plain scalars, `|` block scalars). It throws on
 * anything else, so a rewrite into syntax it does not know fails here
 * instead of slipping past the audit. The repository has no YAML library.
 */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { repoRoot } from "../../scripts/lib/provider-scope.mjs";

const WORKFLOW_PATH = path.join(repoRoot, ".github/workflows/release.yml");
const workflow = readFileSync(WORKFLOW_PATH, "utf8");

type YamlValue = string | YamlValue[] | YamlMap;
interface YamlMap {
  [key: string]: YamlValue;
}

interface Line {
  indent: number;
  text: string;
  number: number;
  block?: string;
}

function stripComment(line: string): string {
  let quote: string | null = null;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];

    if (quote !== null) {
      if (char === quote) quote = null;
      continue;
    }

    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }

    if (char === "#" && (index === 0 || /\s/.test(line[index - 1]))) {
      return line.slice(0, index);
    }
  }

  return line;
}

function tokenize(source: string): Line[] {
  const raw = source.split("\n");
  const lines: Line[] = [];

  for (let index = 0; index < raw.length; index += 1) {
    const leading = /^\s*/.exec(raw[index])?.[0] ?? "";

    if (leading.includes("\t")) {
      throw new Error(`line ${index + 1}: tab in indentation`);
    }

    const stripped = stripComment(raw[index]).trimEnd();

    if (stripped.trim() === "") continue;
    if (stripped.trim() === "---" || stripped.trim() === "...") {
      throw new Error(`line ${index + 1}: multi-document YAML`);
    }

    const indent = stripped.length - stripped.trimStart().length;
    let text = stripped.trimStart();
    const header = /(?:^-|:)\s+([|>])([-+]?)$/.exec(text);
    const line: Line = { indent, text, number: index + 1 };

    if (header) {
      if (header[1] === ">") {
        throw new Error(`line ${index + 1}: folded scalars are not supported`);
      }

      const keyIndent = indent + (text.startsWith("- ") ? 2 : 0);
      const body: string[] = [];
      let next = index + 1;

      while (next < raw.length) {
        const candidate = raw[next];
        const candidateIndent = candidate.length - candidate.trimStart().length;

        if (candidate.trim() !== "" && candidateIndent <= keyIndent) break;
        body.push(candidate);
        next += 1;
      }

      while (body.length > 0 && body[body.length - 1].trim() === "") {
        body.pop();
      }

      const firstContent = body.find((entry) => entry.trim() !== "");
      const blockIndent = firstContent
        ? firstContent.length - firstContent.trimStart().length
        : keyIndent + 2;
      const content = body
        .map((entry) => (entry.trim() === "" ? "" : entry.slice(blockIndent)))
        .join("\n");

      line.block = header[2] === "-" ? content : `${content}\n`;
      // Keep the key (or the dash) and drop the `|` indicator.
      text = text.slice(0, header.index + 1);
      line.text = text;
      index = next - 1;
    }

    lines.push(line);
  }

  return lines;
}

function scalar(text: string, line: Line): string {
  if (text.startsWith('"')) {
    if (!text.endsWith('"') || text.length < 2) {
      throw new Error(`line ${line.number}: unterminated double quote`);
    }
    return JSON.parse(text) as string;
  }

  if (text.startsWith("'")) {
    if (!text.endsWith("'") || text.length < 2) {
      throw new Error(`line ${line.number}: unterminated single quote`);
    }
    return text.slice(1, -1).replace(/''/g, "'");
  }

  if (/^[[{&*!|>%@`]/.test(text)) {
    throw new Error(`line ${line.number}: unsupported scalar ${text}`);
  }

  return text;
}

function parseYaml(source: string): YamlValue {
  const lines = tokenize(source);
  let pos = 0;

  const isItem = (line: Line): boolean =>
    line.text === "-" || line.text.startsWith("- ");

  function parseNode(): YamlValue {
    const line = lines[pos];
    return isItem(line) ? parseSequence(line.indent) : parseMap(line.indent);
  }

  function parseMap(indent: number): YamlMap {
    const map: YamlMap = {};

    while (
      pos < lines.length &&
      lines[pos].indent === indent &&
      !isItem(lines[pos])
    ) {
      const line = lines[pos];
      pos += 1;
      const colon = line.text.search(/:(\s|$)/);

      if (colon <= 0) {
        throw new Error(`line ${line.number}: not a key: ${line.text}`);
      }

      const key = scalar(line.text.slice(0, colon), line);
      const rest = line.text.slice(colon + 1).trim();

      if (Object.hasOwn(map, key)) {
        throw new Error(`line ${line.number}: duplicate key ${key}`);
      }

      if (line.block !== undefined) {
        map[key] = line.block;
      } else if (rest !== "") {
        map[key] = scalar(rest, line);
      } else if (
        pos < lines.length &&
        (lines[pos].indent > indent ||
          (lines[pos].indent === indent && isItem(lines[pos])))
      ) {
        map[key] = parseNode();
      } else {
        map[key] = "";
      }
    }

    if (pos < lines.length && lines[pos].indent > indent) {
      throw new Error(`line ${lines[pos].number}: unexpected indentation`);
    }

    return map;
  }

  function parseSequence(indent: number): YamlValue[] {
    const sequence: YamlValue[] = [];

    while (
      pos < lines.length &&
      lines[pos].indent === indent &&
      isItem(lines[pos])
    ) {
      const line = lines[pos];
      const rest = line.text === "-" ? "" : line.text.slice(2);

      if (rest === "" && line.block === undefined) {
        throw new Error(`line ${line.number}: empty sequence item`);
      }

      if (/:(\s|$)/.test(rest) && !/^["']/.test(rest)) {
        lines[pos] = { ...line, indent: indent + 2, text: rest };
        sequence.push(parseMap(indent + 2));
      } else {
        pos += 1;
        sequence.push(line.block ?? scalar(rest, line));
      }
    }

    return sequence;
  }

  const root = parseNode();

  if (pos !== lines.length) {
    throw new Error(`line ${lines[pos].number}: trailing content`);
  }

  return root;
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

const GUARD_REFS_REFUSED = [
  "refs/heads/main",
  "refs/heads/stable-next",
  "refs/heads/work/stable",
  "refs/tags/stable",
  "refs/pull/1/merge",
  "",
];

/** Run the guard step's script with bash and report its exit code. */
function guardExit(script: string, ref: string): number | null {
  const result = spawnSync("bash", ["-e", "-c", script], {
    env: { PATH: process.env.PATH ?? "", REF: ref },
    encoding: "utf8",
  });
  return result.status;
}

const PINNED_USES = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+@[0-9a-f]{40}$/;

const PROVIDERS_PUBLISH =
  'pnpm -r --filter "@apicity/*" --filter "!@apicity/cli" publish --tag latest --no-git-checks';
const CLI_PUBLISH =
  'pnpm -r --filter "@apicity/cli" publish --tag latest --no-git-checks';
const DRY_RUN_PUBLISH =
  'pnpm -r --filter "@apicity/*" publish --dry-run --tag latest --no-git-checks';
const PUBLISH_ONLY = "inputs.mode == 'publish'";

/**
 * Every rule the release workflow must keep, as a list of broken ones.
 * An empty list means the text passes.
 */
function violations(source: string): string[] {
  const found: string[] = [];
  let parsed: YamlValue;

  try {
    parsed = parseYaml(source);
  } catch (error) {
    return [`parse: ${(error as Error).message}`];
  }

  const root = asMap(parsed);

  // Trigger: dispatched by hand only.
  const triggers = asMap(root.on);
  const triggerNames = Object.keys(triggers);
  if (
    triggerNames.length !== 1 ||
    triggerNames[0] !== "workflow_dispatch" ||
    !isMap(root.on)
  ) {
    found.push(
      `trigger: on must be workflow_dispatch alone, got ${JSON.stringify(triggerNames)}`
    );
  }
  const inputs = asMap(asMap(triggers.workflow_dispatch).inputs);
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
    asText(mode.type) !== "choice" ||
    JSON.stringify(mode.options) !==
      JSON.stringify(["preflight", "dry-run", "publish"])
  ) {
    found.push("inputs: mode must be a choice of preflight, dry-run, publish");
  }

  // Workflow-level keys.
  if (Object.hasOwn(root, "permissions")) {
    found.push(
      "permissions: no workflow-level permissions; the job sets its own"
    );
  }
  const concurrency = asMap(root.concurrency);
  if (
    asText(concurrency.group) !== "release-npm" ||
    asText(concurrency["cancel-in-progress"]) !== "false"
  ) {
    found.push("concurrency: group release-npm without cancel-in-progress");
  }
  if (Object.hasOwn(root, "env") || Object.hasOwn(root, "defaults")) {
    found.push("workflow: no workflow-level env or defaults");
  }

  // One job, in the protected environment, with two permissions.
  const jobs = asMap(root.jobs);
  const jobNames = Object.keys(jobs);
  if (jobNames.length !== 1) {
    found.push(`jobs: exactly one job, got ${jobNames.length}`);
  }
  const job = asMap(jobs[jobNames[0]]);
  if (Object.hasOwn(job, "uses")) {
    found.push("jobs: the publish job must not be a reusable workflow");
  }
  if (asText(job["runs-on"]) !== "ubuntu-24.04") {
    found.push("job: runs-on must be ubuntu-24.04");
  }
  if (asText(job.environment) !== "npm-publish") {
    found.push(
      `environment: must be npm-publish, got ${JSON.stringify(job.environment ?? null)}`
    );
  }
  if (
    JSON.stringify(job.permissions) !==
    JSON.stringify({ contents: "read", "id-token": "write" })
  ) {
    found.push(
      `permissions: must be exactly contents: read and id-token: write, got ${JSON.stringify(job.permissions ?? null)}`
    );
  }
  if (Object.hasOwn(job, "if") || Object.hasOwn(job, "continue-on-error")) {
    found.push("job: no job-level if or continue-on-error");
  }
  if (
    JSON.stringify(job.env) !==
    JSON.stringify({
      MODE: "${{ inputs.mode }}",
      EXPECT_SHA: "${{ inputs.expect_sha }}",
      EXPECT_VERSION: "${{ inputs.expect_version }}",
      PACKAGES: "${{ inputs.packages }}",
    })
  ) {
    found.push("env: the job env must map the four inputs and nothing else");
  }

  const steps = asList(job.steps).map(asMap);
  const named = (name: string): number =>
    steps.findIndex((step) => asText(step.name) === name);
  const running = (command: string): number =>
    steps.findIndex((step) => asText(step.run).trim() === command);

  // Branch guard: the first step, unconditional, refusing every other ref.
  const guard = steps[0] ?? {};
  const guardScript = asText(guard.run);
  if (
    asText(guard.name) !== "Refuse any ref but stable" ||
    asText(asMap(guard.env).REF) !== "${{ github.ref }}" ||
    Object.hasOwn(guard, "if") ||
    guardScript === ""
  ) {
    found.push(
      "branch guard: the first step must check github.ref through env REF, unconditionally"
    );
  } else {
    if (guardExit(guardScript, "refs/heads/stable") !== 0) {
      found.push("branch guard: refs/heads/stable must pass");
    }
    for (const ref of GUARD_REFS_REFUSED) {
      if (guardExit(guardScript, ref) === 0) {
        found.push(`branch guard: ${JSON.stringify(ref)} must be refused`);
      }
    }
  }

  for (const step of steps) {
    const name = asText(step.name) || "(unnamed step)";
    const uses = asText(step.uses);
    const run = asText(step.run);
    const withMap = asMap(step.with);

    if (Object.hasOwn(step, "continue-on-error")) {
      found.push(`${name}: no continue-on-error`);
    }
    if (uses && !PINNED_USES.test(uses)) {
      found.push(`${name}: action not pinned by commit SHA: ${uses}`);
    }
    if (run.includes("${{")) {
      found.push(`${name}: an expression inside run; pass it through env`);
    }
    if (Object.hasOwn(step, "shell")) {
      found.push(`${name}: no custom shell`);
    }
    for (const key of ["registry-url", "token", "cache", "always-auth"]) {
      if (
        Object.hasOwn(withMap, key) &&
        !(key === "cache" && asText(withMap[key]) === "false")
      ) {
        found.push(`${name}: with.${key} is not allowed`);
      }
    }
    if (uses.startsWith("actions/setup-node@")) {
      if (asText(withMap["node-version"]) !== "24") {
        found.push(`${name}: node-version must be 24`);
      }
      if (asText(withMap["package-manager-cache"]) !== "false") {
        found.push(`${name}: package-manager-cache must be false`);
      }
    }
    if (uses.startsWith("actions/checkout@")) {
      if (asText(withMap["persist-credentials"]) !== "false") {
        found.push(`${name}: persist-credentials must be false`);
      }
    }
    if (
      uses.startsWith("pnpm/action-setup@") &&
      Object.hasOwn(withMap, "version")
    ) {
      found.push(
        `${name}: pnpm comes from packageManager, not a version input`
      );
    }
    if (uses.startsWith("actions/cache")) {
      found.push(`${name}: no dependency cache`);
    }

    // A real upload runs only in publish mode; dry runs say so.
    if (/\bpublish\b/.test(run) && /^pnpm /.test(run.trim())) {
      const dryRun = run.includes("--dry-run");
      if (!dryRun && asText(step.if) !== PUBLISH_ONLY) {
        found.push(`${name}: a publish must run only when ${PUBLISH_ONLY}`);
      }
    }
  }

  // No secret and no token path of any kind.
  for (const pattern of [
    /secrets\s*[.[]/,
    /NODE_AUTH_TOKEN/,
    /NPM_TOKEN/,
    /_authToken/,
    /registry-url/,
    /github\.token/,
    /GITHUB_TOKEN/,
  ]) {
    if (pattern.test(source)) {
      found.push(`secret: the workflow names ${pattern.source}`);
    }
  }

  // Order: checks before anything public, providers before the CLI.
  const order: Array<[string, number]> = [
    ["guard", 0],
    [
      "setup node",
      steps.findIndex((step) =>
        asText(step.uses).startsWith("actions/setup-node@")
      ),
    ],
    ["npm version", running("node scripts/release-npm.mjs npm-version")],
    ["inputs", running("node scripts/release-npm.mjs inputs")],
    ["assert release", running("node scripts/release-npm.mjs assert-release")],
    ["trust", running("node scripts/release-npm.mjs trust")],
    ["install", running("pnpm install --frozen-lockfile")],
    ["build", running("pnpm run build")],
    ["publish providers", running(PROVIDERS_PUBLISH)],
    [
      "wait providers",
      running("node scripts/release-npm.mjs wait --exclude @apicity/cli"),
    ],
    ["publish cli", running(CLI_PUBLISH)],
    [
      "wait cli",
      running("node scripts/release-npm.mjs wait --only @apicity/cli"),
    ],
    ["result", running("node scripts/release-npm.mjs result")],
  ];
  for (const [label, index] of order) {
    if (index < 0) found.push(`order: no ${label} step`);
  }
  for (let index = 1; index < order.length; index += 1) {
    const [label, at] = order[index];
    const [before, beforeAt] = order[index - 1];
    if (at >= 0 && beforeAt >= 0 && at <= beforeAt) {
      found.push(`order: ${label} must come after ${before}`);
    }
  }

  const conditions: Array<[string, number, string | undefined]> = [
    [
      "npm version",
      running("node scripts/release-npm.mjs npm-version"),
      undefined,
    ],
    ["inputs", running("node scripts/release-npm.mjs inputs"), undefined],
    [
      "assert release",
      running("node scripts/release-npm.mjs assert-release"),
      "inputs.mode != 'preflight'",
    ],
    ["trust", running("node scripts/release-npm.mjs trust"), undefined],
    ["publish providers", running(PROVIDERS_PUBLISH), PUBLISH_ONLY],
    [
      "wait providers",
      running("node scripts/release-npm.mjs wait --exclude @apicity/cli"),
      PUBLISH_ONLY,
    ],
    ["publish cli", running(CLI_PUBLISH), PUBLISH_ONLY],
    ["dry run", running(DRY_RUN_PUBLISH), "inputs.mode == 'dry-run'"],
  ];
  for (const [label, index, condition] of conditions) {
    if (index < 0) {
      found.push(`condition: no ${label} step`);
      continue;
    }
    const actual = steps[index].if;
    if (condition === undefined ? actual !== undefined : actual !== condition) {
      found.push(
        `condition: ${label} must run ${condition ? `if ${condition}` : "unconditionally"}, got ${JSON.stringify(actual ?? null)}`
      );
    }
  }
  const dryRun = steps[running(DRY_RUN_PUBLISH)];
  if (dryRun && asText(asMap(dryRun.env).npm_config_loglevel) !== "verbose") {
    found.push("dry run: npm must log at verbose level");
  }
  if (
    named("Check trusted publishers") < 0 ||
    asText(steps[named("Check trusted publishers")].id) !== "trust"
  ) {
    found.push("trust: the step must have id trust");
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

describe("release.yml", () => {
  it("passes every rule", () => {
    expect(violations(workflow)).toEqual([]);
  });

  it("parses into the expected shape", () => {
    const root = asMap(parseYaml(workflow));
    const job = asMap(asMap(root.jobs).release);

    expect(root.name).toBe("Release");
    expect(Object.keys(asMap(root.on))).toEqual(["workflow_dispatch"]);
    expect(job.environment).toBe("npm-publish");
    expect(job.permissions).toEqual({ contents: "read", "id-token": "write" });
    expect(asList(job.steps).length).toBeGreaterThan(10);
    expect(asText(asMap(asList(job.steps)[0]).run)).toContain(
      '[ "$REF" != "refs/heads/stable" ]'
    );
  });

  const MUTATIONS: Array<[string, () => string, string]> = [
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
      "a dependency cache",
      () =>
        mutate(
          workflow,
          "          package-manager-cache: false\n",
          "          package-manager-cache: false\n          cache: pnpm\n"
        ),
      "with.cache",
    ],
    [
      "Node 22",
      () =>
        mutate(
          workflow,
          "          node-version: 24\n",
          "          node-version: 22\n"
        ),
      "node-version must be 24",
    ],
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
      "the CLI published with the providers",
      () => mutate(workflow, ' --filter "!@apicity/cli" publish', " publish"),
      "no publish providers step",
    ],
    [
      "the CLI before the provider wait",
      () => {
        const wait =
          "      - name: Wait until npm shows every provider\n        if: inputs.mode == 'publish'\n        run: node scripts/release-npm.mjs wait --exclude @apicity/cli\n\n";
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
          "      - name: Publish @apicity/cli\n        if: inputs.mode == 'publish'\n",
          "      - name: Publish @apicity/cli\n        if: ${{ always() && inputs.mode == 'publish' }}\n"
        ),
      "publish cli must run if",
    ],
    [
      "a real publish in dry-run mode",
      () =>
        mutate(
          workflow,
          "publish --dry-run --tag latest",
          "publish --tag latest"
        ),
      "a publish must run only when",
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
      "a step that may fail quietly",
      () =>
        mutate(
          workflow,
          "        id: trust\n",
          "        id: trust\n        continue-on-error: true\n"
        ),
      "no continue-on-error",
    ],
    [
      "credentials left in the checkout",
      () => mutate(workflow, "          persist-credentials: false\n", ""),
      "persist-credentials",
    ],
  ];

  for (const [label, edit, expected] of MUTATIONS) {
    it(`fails on ${label}`, () => {
      const found = violations(edit());
      expect(found.join("\n")).toContain(expected);
    });
  }

  it("refuses YAML it cannot audit", () => {
    expect(
      violations(
        mutate(
          workflow,
          "concurrency:\n  group: release-npm\n  cancel-in-progress: false\n",
          "concurrency: { group: release-npm }\n"
        )
      )[0]
    ).toMatch(/^parse:/);
    expect(() => parseYaml("a: >\n  folded\n")).toThrow("folded");
    expect(() => parseYaml("a: 1\na: 2\n")).toThrow("duplicate");
    expect(() => parseYaml("a:\n\tb: 1\n")).toThrow("tab");
  });

  it("parses the subset it claims", () => {
    expect(
      parseYaml(
        [
          "a: plain # comment",
          'b: "quoted: # not a comment"',
          "c: 'it''s'",
          "d:",
          "  - one",
          "  - key: value",
          "    other: x",
          "e: |",
          "  line one",
          "    indented",
          "",
          "  line three",
          "f: |-",
          "  kept",
          "g:",
        ].join("\n")
      )
    ).toEqual({
      a: "plain",
      b: "quoted: # not a comment",
      c: "it's",
      d: ["one", { key: "value", other: "x" }],
      e: "line one\n  indented\n\nline three\n",
      f: "kept",
      g: "",
    });
  });
});
