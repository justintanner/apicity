import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

// npm plan ac-ekwifd, P3 (ac-4jx22t): the release formula's second publish
// path. `publish_via` picks it at the pour; the default, `token`, must stay
// today's step. The formula is one executable step, so both paths live in one
// text: parts that only one path runs sit between marker lines, and the token
// path is what remains once the workflow parts and the markers are taken out.

const formula = readFileSync(
  ".beads/formulas/mol-apicity-release.formula.toml",
  "utf8"
);
const step = formula
  .split("\n[[steps]]\n")[1]!
  .split("description = '''\n")[1]!
  .split("'''")[0]!;

/**
 * SHA-256 of the release step's text as `main` held it before the workflow
 * path existed (origin/main 083b3ff25). The token view below must still hash
 * to it. Re-pin only with a reviewed change to the token path itself.
 */
const TOKEN_PATH_STEP_SHA256 =
  "70571bf743fa6d2cfce38ee98c8797cb373bb2416e86befea869d8d0b3c65dc1";

const WORKFLOW_START =
  '==> WORKFLOW PATH ONLY (publish_via = workflow; this release: {{publish_via}}). On the token path, skip to "<== END WORKFLOW PATH".';
const WORKFLOW_END = "<== END WORKFLOW PATH";
const TOKEN_START =
  '==> TOKEN PATH ONLY (publish_via = token; this release: {{publish_via}}). On the workflow path, skip to "<== END TOKEN PATH".';
const TOKEN_END = "<== END TOKEN PATH";

function tokenView(text: string): string {
  return text
    .replace(
      /==> WORKFLOW PATH ONLY[^\n]*\n[\s\S]*?\n<== END WORKFLOW PATH\n\n/g,
      ""
    )
    .replace(/==> TOKEN PATH ONLY[^\n]*\n\n/g, "")
    .replace(/<== END TOKEN PATH\n\n/g, "");
}

function regions(start: string, end: string): string[] {
  return step
    .split(`${start}\n`)
    .slice(1)
    .map((rest) => rest.split(`\n${end}\n`)[0]!);
}

const workflowRegions = regions(WORKFLOW_START, WORKFLOW_END);
const tokenRegions = regions(TOKEN_START, TOKEN_END);

function subStep(n: number): string {
  return step.split(`# Sub-step ${n}:`)[1]!.split(`# Sub-step ${n + 1}:`)[0]!;
}

function workflowRegionOf(n: number): string {
  const found = workflowRegions.filter((region) => subStep(n).includes(region));
  if (found.length !== 1) {
    throw new Error(
      `sub-step ${n} has ${found.length} workflow parts, expected 1`
    );
  }
  return found[0]!;
}

function bashBlock(text: string, after: string): string {
  return text.split(after)[1]!.split("```bash\n")[1]!.split("\n```")[0]!;
}

function varBlock(name: string): string {
  return formula.split(`[vars.${name}]\n`)[1]!.split(/\n\n|\n\[/)[0]!;
}

const sha256 = (text: string) =>
  createHash("sha256").update(text).digest("hex");

// --- Running the formula's own blocks with every outside command mocked ---

const scratch = mkdtempSync(join(tmpdir(), "release-publish-via-"));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

const RELEASE_YML = "name: Release\n# mocked release.yml\n";
const RELEASE_YML_SHA256 = sha256(RELEASE_YML);
const RELEASE_SHA = "1".repeat(40);
const CLI_VERSION = (
  JSON.parse(readFileSync("packages/cli/package.json", "utf8")) as {
    version: string;
  }
).version;

const ENV_OK = JSON.stringify({
  name: "npm-publish",
  deployment_branch_policy: {
    protected_branches: false,
    custom_branch_policies: true,
  },
});
const POLICIES_OK = JSON.stringify({
  total_count: 1,
  branch_policies: [{ id: 1, name: "stable", type: "branch" }],
});

// A stand-in for the npm token: no real one is ever read.
const FAKE_TOKEN = "npm_FAKEtokenFORtestsONLY0000000000000000";
const DISPATCHED_AT = "2026-12-17T20:00:00Z";

// Each mock logs its call, so a test can prove what did NOT run.
const mocks = `
log() { printf '%s\\n' "$*" >> "$CALLS"; }
git() {
  log "git $*"
  case "$*" in
    "show origin/stable:packages/cli/package.json")
      printf '%s' "$MOCK_STABLE_CLI"; return "\${MOCK_STABLE_CLI_RC:-0}" ;;
    show\\ *) printf '%s' "$MOCK_RELEASE_YML"; return "\${MOCK_SHOW_RC:-0}" ;;
    "rev-parse stable") echo "$MOCK_STABLE" ;;
    "rev-parse origin/stable") echo "$MOCK_ORIGIN_STABLE" ;;
    "rev-parse origin/main") echo "$MOCK_ORIGIN_MAIN" ;;
    "rev-parse HEAD") echo "$MOCK_HEAD" ;;
    "rev-parse --abbrev-ref HEAD") echo "\${MOCK_BRANCH:-stable}" ;;
    "status --porcelain") printf '%s' "$MOCK_STATUS" ;;
    "fetch origin stable") return 0 ;;
    "checkout main") return "\${MOCK_CHECKOUT_RC:-0}" ;;
    "pull --ff-only origin main") return "\${MOCK_PULL_RC:-0}" ;;
    ls-remote\\ *) printf '%s' "$MOCK_TAG"; return "\${MOCK_LS_REMOTE_RC:-0}" ;;
    merge-base\\ *) return "\${MOCK_ANCESTOR_RC:-0}" ;;
    describe\\ *) [ -n "$MOCK_PREV_TAG" ] && echo "$MOCK_PREV_TAG" || return 128 ;;
    diff\\ *) return "\${MOCK_DIFF_RC:-0}" ;;
    *) echo "unexpected: git $*" >&2; return 99 ;;
  esac
}
gh() {
  log "gh $*"
  case "$1 $2" in
    "api repos/justintanner/apicity/environments/npm-publish")
      [ -n "$MOCK_ENV" ] || { echo '{"message":"Not Found"}'; return 1; }
      printf '%s' "$MOCK_ENV" ;;
    "api repos/justintanner/apicity/environments/npm-publish/deployment-branch-policies")
      printf '%s' "$MOCK_POLICIES" ;;
    "run list")
      case "$*" in
        *--commit*) printf '%s' "\${MOCK_RUNS:-[]}"; return "\${MOCK_RUNS_RC:-0}" ;;
        *) echo "\${MOCK_BUSY:-0}" ;;
      esac ;;
    "workflow run")
      [ "\${MOCK_DISPATCH_RC:-0}" = 0 ] || { echo "HTTP 502: Bad Gateway"; return "$MOCK_DISPATCH_RC"; }
      echo "\${MOCK_DISPATCH_OUT-https://github.com/justintanner/apicity/actions/runs/4242}" ;;
    "run watch") return "\${MOCK_WATCH_RC:-0}" ;;
    "run view")
      case "$*" in *--log*) printf '%s' "$MOCK_LOG"; return "\${MOCK_LOG_RC:-0}" ;; esac
      tries=$(command grep -c '^gh run view' "$CALLS")
      [ "$tries" -gt "\${MOCK_VIEW_FAILS:-0}" ] || { echo "HTTP 502: Bad Gateway" >&2; return 1; }
      printf '%s' "$MOCK_VIEW" ;;
    *) echo "unexpected: gh $*" >&2; return 99 ;;
  esac
}
bd() {
  log "bd $*"
  case "$1" in
    list) printf '%s' "\${MOCK_BD_LIST:-[]}" ;;
    update) [ "\${MOCK_BD_RC:-0}" = 0 ] || return "$MOCK_BD_RC"; printf '%s\\n' "$4" >> "$BD_NOTES" ;;
    show) jq -n --rawfile notes "$BD_NOTES" '[{id: "ac-rel1", notes: $notes}]' 2> /dev/null || echo '[{"id": "ac-rel1"}]' ;;
    *) echo "unexpected: bd $*" >&2; return 99 ;;
  esac
}
op() { log "op $*"; [ -z "$MOCK_OP_FAIL" ] || return 1; echo "$MOCK_TOKEN"; }
npx() {
  log "npx $*"
  printf '%s\\n' "$NPM_CONFIG_USERCONFIG" >> "$CALLS.userconfig"
  command grep -qx "//registry.npmjs.org/:_authToken=$MOCK_TOKEN" "$NPM_CONFIG_USERCONFIG" || { echo "no token in the user config" >&2; return 7; }
  [ "\${MOCK_NPX_RC:-0}" = 0 ] || return "$MOCK_NPX_RC"
  printf '%s' "\${MOCK_STAGE_LIST:-[]}"
}
pnpm() { log "pnpm $*"; return "\${MOCK_PNPM_RC:-0}"; }
npm() {
  log "npm $*"
  case "$*" in
    *dist-tags.latest*) echo "$MOCK_LATEST" ;;
    *) for missing in $MOCK_MISSING; do
         case "$1 $2" in "view $missing@"*) return 1 ;; esac
       done
       echo "$MOCK_VERSION" ;;
  esac
}
date() { echo "$DISPATCHED_AT"; }
timeout() { shift; "$@"; }
sleep() { log "sleep $1"; SECONDS=$((SECONDS + $1)); }
`;

interface Run {
  status: number | null;
  stdout: string;
  stderr: string;
  calls: string[];
  /** Every npm user config file a mocked npx was handed. */
  userconfigs: string[];
}

let runs = 0;

/** The scratch directory of one scenario: its run record and bead notes. */
const stateDir = (state: string) => join(scratch, state);
const recordOf = (state: string) =>
  join(stateDir(state), `apicity-release-v${CLI_VERSION}.run`);
const notesOf = (state: string) => join(stateDir(state), "bd-notes");

function readOr(path: string, fallback = ""): string {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return fallback;
  }
}

function run(
  block: string,
  {
    publishVia = "workflow",
    releaseYmlSha256 = RELEASE_YML_SHA256,
    version = CLI_VERSION,
    releaseBead = "ac-rel1",
    state,
    env = {},
  }: {
    publishVia?: string;
    releaseYmlSha256?: string;
    version?: string;
    releaseBead?: string;
    /** Share the run record and bead notes with other runs of this name. */
    state?: string;
    env?: Record<string, string>;
  } = {}
): Run {
  runs += 1;
  const dir = stateDir(state ?? `run-${runs}`);
  mkdirSync(dir, { recursive: true });
  const calls = join(scratch, `calls-${runs}`);
  const script = block
    .replaceAll("/tmp/apicity-release-", `${dir}/apicity-release-`)
    .replaceAll("{{publish_via}}", publishVia)
    .replaceAll("{{release_yml_sha256}}", releaseYmlSha256)
    .replaceAll("{{release_bead}}", releaseBead)
    .replaceAll("{{version}}", version);
  const result = spawnSync("bash", ["-c", `${mocks}\n${script}`], {
    encoding: "utf8",
    env: {
      ...process.env,
      CALLS: calls,
      BD_NOTES: join(dir, "bd-notes"),
      DISPATCHED_AT,
      MOCK_RELEASE_YML: RELEASE_YML,
      MOCK_STABLE: RELEASE_SHA,
      MOCK_ORIGIN_STABLE: RELEASE_SHA,
      MOCK_HEAD: RELEASE_SHA,
      MOCK_ORIGIN_MAIN: RELEASE_SHA,
      MOCK_STABLE_CLI: JSON.stringify({ version }),
      MOCK_TAG: "",
      MOCK_STATUS: "",
      MOCK_ENV: ENV_OK,
      MOCK_POLICIES: POLICIES_OK,
      MOCK_PREV_TAG: "v0.0.1",
      MOCK_VERSION: version,
      MOCK_LATEST: version,
      MOCK_MISSING: "",
      MOCK_TOKEN: FAKE_TOKEN,
      ...env,
    },
  });
  return {
    status: result.status,
    stdout: result.stdout,
    stderr: result.stderr,
    calls: readOr(calls).split("\n").filter(Boolean),
    userconfigs: readOr(`${calls}.userconfig`).split("\n").filter(Boolean),
  };
}

/** A `gh run view --json` answer for the run W4 watches. */
function view(fields: Record<string, unknown> = {}): string {
  return JSON.stringify({
    status: "completed",
    conclusion: "success",
    headSha: RELEASE_SHA,
    headBranch: "stable",
    event: "workflow_dispatch",
    workflowName: "Release",
    displayTitle: "Release publish on stable",
    updatedAt: DISPATCHED_AT,
    url: "https://github.com/justintanner/apicity/actions/runs/4242",
    ...fields,
  });
}

/** GitHub's createdAt for a run created `minutes` ago (no milliseconds). */
const createdAgo = (minutes: number) =>
  new Date(Date.now() - minutes * 60_000)
    .toISOString()
    .replace(/\.\d{3}Z$/, "Z");

/** A `gh run list --commit --json` answer. */
function runList(
  ...entries: Array<{
    id: number;
    mode: "dry-run" | "publish";
    status?: string;
    minutesAgo?: number;
  }>
): string {
  return JSON.stringify(
    entries.map(({ id, mode, status = "completed", minutesAgo = 60 }) => ({
      databaseId: id,
      status,
      displayTitle: `Release ${mode} on stable`,
      createdAt: createdAgo(minutesAgo),
    }))
  );
}

/** Seed a scenario's run record (and, optionally, its bead notes). */
function seed(state: string, record: string[], notes?: string[]): void {
  mkdirSync(stateDir(state), { recursive: true });
  if (record.length > 0) {
    writeFileSync(recordOf(state), record.map((line) => `${line}\n`).join(""));
  }
  if (notes) {
    writeFileSync(notesOf(state), notes.map((line) => `${line}\n`).join(""));
  }
}

const recordLine = (mode: string, id = 4242, sha = RELEASE_SHA) =>
  `${mode} ${id} ${sha} ${DISPATCHED_AT}`;

describe("release formula variables", () => {
  it("adds publish_via with token as the default and two allowed values", () => {
    const block = varBlock("publish_via");
    expect(block).toMatch(/^default = "token"$/m);
    expect(block).toMatch(/^enum = \["token", "workflow"\]$/m);
    expect(block).not.toMatch(/^required/m);
  });

  it("adds release_yml_sha256, empty by default, a sha256 or nothing", () => {
    const block = varBlock("release_yml_sha256");
    expect(block).toMatch(/^default = ""$/m);
    const pattern = block.match(/^pattern = "(.+)"$/m)?.[1];
    expect(pattern).toBe("^([0-9a-f]{64})?$");
    const re = new RegExp(pattern!);
    expect(re.test("")).toBe(true);
    expect(re.test("a".repeat(64))).toBe(true);
    expect(re.test("A".repeat(64))).toBe(false);
    expect(re.test("a".repeat(63))).toBe(false);
    expect(re.test(`${"a".repeat(64)}"; rm -rf /`)).toBe(false);
  });

  it("names both variables in the header", () => {
    const header = formula.split('"""')[1]!;
    expect(header).toMatch(/^\| publish_via +\| mayor +\| token /m);
    expect(header).toMatch(/^\| release_yml_sha256 \| mayor +\| empty /m);
  });
});

describe("token path (publish_via = token)", () => {
  it("is today's step once the workflow parts and markers are taken out", () => {
    // A failure here means the token path changed. Diff the token view
    // against `git show 083b3ff25:.beads/formulas/mol-apicity-release.formula.toml`.
    expect(sha256(tokenView(step))).toBe(TOKEN_PATH_STEP_SHA256);
  });

  it("uses well-formed, unnested markers", () => {
    const markers = step.split("\n").filter((line) => /^(==>|<==) /.test(line));
    const expected = [WORKFLOW_START, WORKFLOW_END, TOKEN_START, TOKEN_END];
    let open = "";
    for (const line of markers) {
      expect(expected).toContain(line);
      if (line.startsWith("==>")) {
        expect(open, `nested marker: ${line}`).toBe("");
        open = line;
      } else {
        expect(open, `unmatched marker: ${line}`).not.toBe("");
        expect(line).toBe(open === WORKFLOW_START ? WORKFLOW_END : TOKEN_END);
        open = "";
      }
    }
    expect(open).toBe("");
    // The header, sub-steps 1, 6 and 7, and sub-step 8's note on a main that
    // has moved (ac-ln04s8).
    expect(workflowRegions).toHaveLength(5);
    expect(tokenRegions).toHaveLength(3);
  });

  it("keeps check:npm-auth, the token publish and the stable push in token parts", () => {
    const [credential, publish, push] = tokenRegions;
    expect(subStep(1)).toContain(credential);
    expect(credential).toContain("pnpm run check:npm-auth");
    expect(subStep(6)).toContain(publish);
    expect(publish).toContain(
      'NPM_CONFIG_USERCONFIG="$tmp_npmrc" pnpm -r --filter "@apicity/*" publish --tag latest --no-git-checks'
    );
    expect(subStep(7)).toContain(push);
    expect(push).toContain(
      "git push git@github.com:justintanner/apicity.git stable"
    );
  });
});

describe("workflow path (publish_via = workflow)", () => {
  const load = workflowRegionOf(1);
  const publish = workflowRegionOf(6);
  const tag = workflowRegionOf(7);
  const all = workflowRegions.join("\n");

  it("checks release.yml's hash, then the environment, then the publishers, before any gate", () => {
    const block = bashBlock(load, "No npm token is checked");
    const hash = block.indexOf(
      'git show "origin/main:.github/workflows/release.yml"'
    );
    const environment = block.indexOf(
      "gh api repos/justintanner/apicity/environments/npm-publish"
    );
    const trust = block.indexOf("pnpm run check:npm-trust");
    expect(hash).toBeGreaterThan(-1);
    expect(environment).toBeGreaterThan(hash);
    expect(trust).toBeGreaterThan(environment);
    // Sub-step 1 runs before sub-step 2's gates (ci:local, test:run, CI).
    expect(step.indexOf(load)).toBeLessThan(step.indexOf("# Sub-step 2:"));
  });

  it("checks release.yml at the release commit, then pushes stable, then dispatches", () => {
    const recheck = publish.indexOf(
      'git show "$release_sha:.github/workflows/release.yml"'
    );
    const push = publish.indexOf(
      "git push git@github.com:justintanner/apicity.git stable"
    );
    const dryRun = publish.indexOf("-f mode=dry-run");
    const release = publish.indexOf("-f mode=publish");
    const registry = publish.indexOf('npm view "$name@{{version}}" version');
    expect(recheck).toBeGreaterThan(-1);
    expect(push).toBeGreaterThan(recheck);
    expect(dryRun).toBeGreaterThan(push);
    expect(release).toBeGreaterThan(dryRun);
    expect(registry).toBeGreaterThan(release);
    // No workflow part dispatches release.yml before stable is pushed.
    const firstDispatch = publish.indexOf("gh workflow run release.yml");
    expect(firstDispatch).toBeGreaterThan(push);
    expect(load).not.toContain("gh workflow run");
  });

  it("pushes stable once, in sub-step 6, and only the tag in sub-step 7", () => {
    expect(all.split("apicity.git stable")).toHaveLength(2);
    expect(publish).toContain("apicity.git stable");
    expect(tag).toContain("git push origin v{{version}}");
    expect(tag).not.toMatch(/git push [^\n]*stable/);
  });

  it("never resets stable, rewrites history or bumps the version", () => {
    for (const forbidden of [
      /git reset/,
      /--force/,
      /push -f\b/,
      /\+stable/,
      /--amend/,
      /npm version/,
      /\.version = /,
      /git commit/,
      /git rebase/,
      /publish --tag/,
      /npm (deprecate|unpublish)/,
    ]) {
      expect(all, String(forbidden)).not.toMatch(forbidden);
    }
  });

  it("states the failure rules of plan section A", () => {
    const text = publish.replace(/\s+/g, " ");
    for (const rule of [
      "this release only goes forward, by a second dispatch of the same commit",
      "Never a new version number, never a reset or force-push of `stable`",
      "Wait until every version the run attempted is visible, at most 30 minutes",
      "Then dispatch `publish` once more",
      "is not uploaded again: a second upload fails with E409",
      "The version takes the staged path (plan section F)",
      "if the old token still exists (`pnpm run check:npm-auth` exits 0), the box publishes the rest with today's token block",
      "mail the mayor",
    ]) {
      expect(text, rule).toContain(rule);
    }
  });

  it("guards every workflow block, so the token path cannot run one", () => {
    const blocks = all
      .split("```bash\n")
      .slice(1)
      .map((block) => block.split("\n```")[0]!);
    // Sub-step 1, W1 to W7 in sub-step 6, sub-step 7, and the header's
    // resume check.
    expect(blocks).toHaveLength(10);
    for (const block of blocks) {
      expect(block.split("\n")[0]).toBe(
        '[ "{{publish_via}}" = "workflow" ] || { echo "STOP: this block belongs to the workflow path; publish_via is {{publish_via}}." >&2; exit 1; }'
      );
      const result = run(block, { publishVia: "token" });
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("publish_via is token");
      expect(result.calls).toEqual([]);
    }
  });
});

describe("sub-step 1 workflow checks", () => {
  const block = bashBlock(workflowRegionOf(1), "No npm token is checked");

  it.each<[string, string]>([
    ["empty", ""],
    ["different", "b".repeat(64)],
  ])(
    "stops on a %s release_yml_sha256 before gh or pnpm, printing the computed hash",
    (_label, value) => {
      const result = run(block, { releaseYmlSha256: value });
      expect(result.status).toBe(1);
      expect(result.stdout).toContain(
        `STOP: release.yml at origin/main has sha256 ${RELEASE_YML_SHA256}`
      );
      expect(result.calls).toEqual([
        "git show origin/main:.github/workflows/release.yml",
      ]);
    }
  );

  it("stops when release.yml is missing at origin/main", () => {
    const result = run(block, { env: { MOCK_SHOW_RC: "128" } });
    expect(result.status).toBe(1);
    expect(result.stdout).toContain("has sha256 missing");
    expect(result.calls.some((call) => /^(gh|pnpm) /.test(call))).toBe(false);
  });

  it.each<[string, Record<string, string>]>([
    ["is missing", { MOCK_ENV: "" }],
    [
      "lets every branch deploy",
      {
        MOCK_ENV: JSON.stringify({
          name: "npm-publish",
          deployment_branch_policy: null,
        }),
      },
    ],
    [
      "uses protected branches",
      {
        MOCK_ENV: JSON.stringify({
          deployment_branch_policy: {
            protected_branches: true,
            custom_branch_policies: false,
          },
        }),
      },
    ],
    [
      "lists another branch too",
      {
        MOCK_POLICIES: JSON.stringify({
          total_count: 2,
          branch_policies: [
            { name: "stable", type: "branch" },
            { name: "main", type: "branch" },
          ],
        }),
      },
    ],
    [
      "lists a tag named stable",
      {
        MOCK_POLICIES: JSON.stringify({
          total_count: 1,
          branch_policies: [{ name: "stable", type: "tag" }],
        }),
      },
    ],
    [
      "lists a pattern",
      {
        MOCK_POLICIES: JSON.stringify({
          total_count: 1,
          branch_policies: [{ name: "stable*", type: "branch" }],
        }),
      },
    ],
    ["answers garbage", { MOCK_POLICIES: "<html>" }],
  ])("stops before check:npm-trust when npm-publish %s", (_label, env) => {
    const result = run(block, { env });
    expect(result.status).toBe(1);
    expect(result.stdout).toContain("STOP: ");
    expect(result.stdout).toContain("npm-publish");
    expect(result.calls.some((call) => call.startsWith("pnpm "))).toBe(false);
  });

  it.each([0, 1, 2, 3])(
    "runs check:npm-trust last and passes its exit %i through",
    (rc) => {
      const result = run(block, { env: { MOCK_PNPM_RC: String(rc) } });
      expect(result.status).toBe(rc);
      expect(result.calls.at(-1)).toBe(
        "pnpm run check:npm-trust -- --timeout-minutes 9"
      );
      expect(result.stdout).toContain(
        "environment npm-publish deploys from stable only"
      );
    }
  );
});

describe("sub-step 6 workflow blocks", () => {
  const region = workflowRegionOf(6);
  const w = (n: number) => bashBlock(region, `**W${n}.`);

  it("W1 stops on a release.yml hash mismatch at the release commit, before fetching", () => {
    const result = run(w(1), { releaseYmlSha256: "c".repeat(64) });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(
      `release.yml at ${RELEASE_SHA} has sha256 ${RELEASE_YML_SHA256}`
    );
    expect(result.stderr).toContain("Nothing was pushed or dispatched.");
    expect(result.calls).not.toContain("git fetch origin stable");
  });

  it("W1 passes a matching release commit", () => {
    const result = run(w(1));
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
    expect(result.calls).toContain(
      `git show ${RELEASE_SHA}:.github/workflows/release.yml`
    );
  });

  it("W3 skips the dry run when release.yml is unchanged since the last tag", () => {
    const result = run(w(3));
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("no dry run");
    expect(result.calls.some((call) => call.startsWith("gh "))).toBe(false);
  });

  it("W3 dispatches a dry run of the release commit when release.yml changed", () => {
    const result = run(w(3), { state: "w3-dry", env: { MOCK_DIFF_RC: "1" } });
    expect(result.status).toBe(0);
    expect(result.calls).toContain(
      `gh workflow run release.yml --repo justintanner/apicity --ref stable -f mode=dry-run -f expect_sha=${RELEASE_SHA} -f expect_version=${CLI_VERSION}`
    );
    expect(readFileSync(recordOf("w3-dry"), "utf8")).toBe(
      `${recordLine("dry-run")}\n`
    );
  });

  it("W3 and W5 never dispatch while another release.yml run is open", () => {
    for (const block of [w(3), w(5)]) {
      const result = run(block, { env: { MOCK_DIFF_RC: "1", MOCK_BUSY: "1" } });
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("WAIT: 1 release.yml run(s)");
      expect(result.calls.some((call) => call.includes("workflow run"))).toBe(
        false
      );
    }
  });

  it("W5 refuses to dispatch before stable is pushed", () => {
    const result = run(w(5), { env: { MOCK_ORIGIN_STABLE: "2".repeat(40) } });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("run W2 first");
    expect(result.calls.some((call) => call.startsWith("gh "))).toBe(false);
  });

  it("W5 dispatches publish with the release SHA and version", () => {
    const result = run(w(5));
    expect(result.status).toBe(0);
    expect(result.calls).toContain(
      `gh workflow run release.yml --repo justintanner/apicity --ref stable -f mode=publish -f expect_sha=${RELEASE_SHA} -f expect_version=${CLI_VERSION}`
    );
  });

  it.each<[string, string, number, string]>([
    ["in_progress", "", 2, "RUNNING: publish run 4242 is in_progress"],
    ["completed", "success", 0, "RESULT: publish run 4242: success"],
    ["completed", "failure", 1, "RESULT: publish run 4242: failure"],
    ["completed", "cancelled", 1, "RESULT: publish run 4242: cancelled"],
  ])(
    "W4 reads status %s / %s as exit %i",
    (status, conclusion, exitCode, line) => {
      const state = `w4-${status}-${conclusion}`;
      run(w(5), { state });
      const result = run(w(4), {
        state,
        env: { EXPECT: "publish", MOCK_VIEW: view({ status, conclusion }) },
      });
      expect(result.status).toBe(exitCode);
      expect(result.stdout).toContain(line);
      expect(result.calls).toContain(
        "gh run watch 4242 --repo justintanner/apicity --interval 30"
      );
    }
  );

  it("W4 refuses a run of another commit, as a STOP and not a failed run", () => {
    seed("w4-other-commit", [recordLine("publish")]);
    const result = run(w(4), {
      state: "w4-other-commit",
      env: { EXPECT: "publish", MOCK_VIEW: view({ headSha: "3".repeat(40) }) },
    });
    expect(result.status).toBe(3);
    expect(result.stderr).toContain(
      `STOP: run 4242 is not the Release workflow's publish dispatch of ${RELEASE_SHA} on stable.`
    );
  });

  it("W6 asks npm for every package at the version", () => {
    const result = run(w(6));
    expect(result.status).toBe(0);
    const views = result.calls.filter((call) =>
      call.endsWith(" version --prefer-online")
    );
    expect(views).toContain(
      `npm view @apicity/cli@${CLI_VERSION} version --prefer-online`
    );
    expect(views).toContain(
      `npm view @apicity/openai@${CLI_VERSION} version --prefer-online`
    );
    expect(result.stdout).toMatch(
      new RegExp(
        `npm shows (\\d+) of \\1 packages at ${CLI_VERSION.replaceAll(".", "\\.")}\\.`
      )
    );
  });

  it("W6 names a package npm does not show, after its bounded wait", () => {
    const result = run(w(6), { env: { MOCK_MISSING: "@apicity/quo" } });
    expect(result.status).toBe(1);
    expect(result.stdout).toContain(
      `NOT VISIBLE at ${CLI_VERSION}: @apicity/quo`
    );
    const quoViews = result.calls.filter((call) =>
      call.startsWith(`npm view @apicity/quo@`)
    );
    // 420 s of 30 s pauses: the first pass plus 14 re-checks of what is missing.
    expect(quoViews).toHaveLength(15);
  });

  it("W6 fails when latest is not the version", () => {
    const result = run(w(6), { env: { MOCK_LATEST: "0.0.1" } });
    expect(result.status).toBe(1);
    expect(result.stdout).toContain(
      "NOT LATEST: @apicity/openai latest is 0.0.1"
    );
  });
});

// --- Review ac-hzynyd: the mayor's rulings, carried out by ac-ln04s8 ---
// Every describe below names its ruling, and each has a test that fails on the
// text of da363d3f1, the formula the review read.

const releaseYml = readFileSync(".github/workflows/release.yml", "utf8");

/** Failure rule `n` of sub-step 6's workflow part, whitespace collapsed. */
function failureRule(n: number, raw = false): string {
  const rules = workflowRegionOf(6)
    .split("**When the `publish` run fails**")[1]!
    .split("**When the dry run fails**")[0]!;
  const start = rules.indexOf(`\n${n}. `);
  if (start < 0) throw new Error(`no failure rule ${n}`);
  const end = rules.indexOf(`\n${n + 1}. `);
  const text = rules.slice(start, end < 0 ? undefined : end);
  return raw ? text : text.replace(/\s+/g, " ");
}

const wBlock = (n: number) => bashBlock(workflowRegionOf(6), `**W${n}.`);
const dispatches = (result: Run) =>
  result.calls.filter((call) => call.startsWith("gh workflow run"));
const commitRunList = `gh run list --repo justintanner/apicity --workflow release.yml --commit ${RELEASE_SHA} --limit 100 --json databaseId,status,displayTitle,createdAt`;

describe("ruling 1: check:npm-trust runs on main, clean, at origin/main", () => {
  const block = bashBlock(workflowRegionOf(1), "No npm token is checked");

  it("checks out main, pulls it and compares HEAD with origin/main before check:npm-trust", () => {
    const result = run(block);
    expect(result.status).toBe(0);
    const at = (call: string) => result.calls.indexOf(call);
    expect(at("git checkout main")).toBeGreaterThan(-1);
    expect(at("git pull --ff-only origin main")).toBeGreaterThan(
      at("git checkout main")
    );
    expect(at("git status --porcelain")).toBeGreaterThan(
      at("git pull --ff-only origin main")
    );
    expect(at("git rev-parse HEAD")).toBeGreaterThan(
      at("git status --porcelain")
    );
    expect(at("git rev-parse origin/main")).toBeGreaterThan(
      at("git status --porcelain")
    );
    expect(
      at("pnpm run check:npm-trust -- --timeout-minutes 9")
    ).toBeGreaterThan(at("git rev-parse origin/main"));
  });

  it.each<[string, Record<string, string>, string]>([
    [
      "main cannot be checked out",
      { MOCK_CHECKOUT_RC: "1" },
      "STOP: could not check out main.",
    ],
    [
      "main does not fast-forward",
      { MOCK_PULL_RC: "1" },
      "STOP: main does not fast-forward to origin/main.",
    ],
    [
      "the working tree is not clean",
      { MOCK_STATUS: " M RELEASE.md\n" },
      "STOP: the working tree is not clean on main.",
    ],
    [
      "HEAD is not origin/main",
      { MOCK_ORIGIN_MAIN: "4".repeat(40) },
      `STOP: HEAD is ${RELEASE_SHA}, not origin/main ${"4".repeat(40)}`,
    ],
  ])("stops before check:npm-trust when %s", (_label, env, line) => {
    const result = run(block, { env });
    expect(result.status).toBe(1);
    expect(result.stdout).toContain(line);
    expect(result.calls.some((call) => call.startsWith("pnpm "))).toBe(false);
  });
});

describe("ruling 2: rule 5 starts only after rules 1 to 4 have run on the second run", () => {
  it("waits on the second run and sends its invisible versions down the staged path before the token", () => {
    const rule5 = failureRule(5);
    for (const phrase of [
      "If the second run fails too, rules 1 to 4 apply to it first, except that rule 3 sends no third dispatch",
      "read what it attempted, wait up to 30 minutes after it ended until those versions are visible, and send any that stays invisible down the staged path (rule 4: STOP before the tag, mail the mayor)",
      "Only when every version the second run attempted is visible and packages are still missing does the token come in",
    ]) {
      expect(rule5, phrase).toContain(phrase);
    }
    expect(rule5.indexOf("down the staged path")).toBeLessThan(
      rule5.indexOf("today's token block")
    );
  });

  it("runs token item 3 once and reads an E409 as the staged path, not a retry", () => {
    const rule5 = failureRule(5);
    expect(rule5).toContain("Item 3 runs once.");
    expect(rule5).toContain(
      "The token block's note that it is safe to retry the whole filter does not hold here: an E409 from item 3 is the staged path (rule 4), not a retry."
    );
    // The token block keeps its own note: only the workflow part qualifies it.
    expect(tokenRegions[1]!.replace(/\s+/g, " ")).toContain(
      "so it's safe to retry the whole filter"
    );
  });
});

describe("ruling 3: with no result table, rule 1 reads the publish steps' logs", () => {
  const command = failureRule(1, true).match(
    /`(gh run view <run id> [^`]+)`/
  )?.[1];

  it("names every package the publish steps attempted at the version", () => {
    expect(command).toBeDefined();
    const v = CLI_VERSION;
    const log = [
      `publish\tPublish providers\t2026-12-17T20:01:00.1Z npm notice package: @apicity/agnes@${v}`,
      `publish\tPublish providers\t2026-12-17T20:01:05.1Z + @apicity/agnes@${v}`,
      `publish\tPublish providers\t2026-12-17T20:01:09.1Z npm notice package: @apicity/alibaba@${v}`,
      `publish\tPublish providers\t2026-12-17T20:01:09.2Z resolved @apicity/old@0.0.1`,
      `publish\tPack dry-run tarballs\t2026-12-17T20:00:09.1Z @apicity/zaicoding@${v}`,
      `publish\tPublish @apicity/cli\t2026-12-17T20:09:00.1Z npm notice package: @apicity/cli@${v}`,
    ].join("\n");
    const result = run(command!.replaceAll("<run id>", "4242"), {
      env: { MOCK_LOG: log },
    });
    expect(result.status).toBe(0);
    expect(result.stdout.split("\n").filter(Boolean)).toEqual([
      `@apicity/agnes@${v}`,
      `@apicity/alibaba@${v}`,
      `@apicity/cli@${v}`,
    ]);
    expect(result.calls).toEqual([
      "gh run view 4242 --repo justintanner/apicity --log",
    ]);
  });

  it("reads the two steps release.yml names", () => {
    expect(releaseYml).toMatch(/^ {6}- name: Publish providers$/m);
    expect(releaseYml).toMatch(/^ {6}- name: Publish @apicity\/cli$/m);
    expect(command).toContain(
      `'$2 == "Publish providers" || $2 == "Publish @apicity/cli"'`
    );
  });

  it("counts every attempted package as uploaded, and stops with no table and no log", () => {
    const rule1 = failureRule(1);
    expect(rule1).toContain(
      "Every package whose publish was attempted (named at `{{version}}` there) counts as uploaded and falls under rules 3 and 4."
    );
    expect(rule1).toContain(
      "With no table and no readable log (`gh run view --log` fails), STOP before any second dispatch and mail the mayor one line with the run id, W6's output (`ONCE=1`)"
    );
  });
});

describe("ruling 4: W4 checks the recorded mode against the run", () => {
  it("asks GitHub for the workflow name and the run title", () => {
    seed("r4-fields", [recordLine("publish")]);
    const result = run(wBlock(4), {
      state: "r4-fields",
      env: { EXPECT: "publish", MOCK_VIEW: view() },
    });
    expect(result.status).toBe(0);
    expect(result.calls).toContain(
      "gh run view 4242 --repo justintanner/apicity --json status,conclusion,headSha,headBranch,event,workflowName,displayTitle,updatedAt,url"
    );
  });

  it("expects the title release.yml's run-name gives a run", () => {
    expect(releaseYml).toMatch(
      /^run-name: Release \$\{\{ inputs\.mode \}\} on \$\{\{ github\.ref_name \}\}$/m
    );
    expect(releaseYml).toMatch(/^name: Release$/m);
    expect(wBlock(4)).toContain('--arg title "Release $mode on stable"');
  });

  it.each<[string, Record<string, unknown>]>([
    ["another workflow", { workflowName: "CI" }],
    ["the other mode", { displayTitle: "Release dry-run on stable" }],
    [
      "another branch",
      { headBranch: "main", displayTitle: "Release publish on main" },
    ],
  ])("stops, as a STOP, on a run of %s", (_label, fields) => {
    seed(`r4-${String(_label).replaceAll(" ", "-")}`, [recordLine("publish")]);
    const result = run(wBlock(4), {
      state: `r4-${String(_label).replaceAll(" ", "-")}`,
      env: { EXPECT: "publish", MOCK_VIEW: view(fields) },
    });
    expect(result.status).toBe(3);
    expect(result.stderr).toContain(
      "is not the Release workflow's publish dispatch"
    );
  });

  it("stops on a record of the wrong mode before it asks GitHub", () => {
    seed("r4-wrong-mode", [recordLine("dry-run")]);
    const result = run(wBlock(4), {
      state: "r4-wrong-mode",
      env: {
        EXPECT: "publish",
        MOCK_VIEW: view({ displayTitle: "Release dry-run on stable" }),
      },
    });
    expect(result.status).toBe(3);
    expect(result.stderr).toContain(
      "STOP: the newest recorded run is dry-run run 4242"
    );
    expect(result.stderr).toContain("not a publish run");
    expect(result.calls.some((call) => call.startsWith("gh "))).toBe(false);
  });

  it("stops without EXPECT", () => {
    seed("r4-no-expect", [recordLine("publish")]);
    const result = run(wBlock(4), {
      state: "r4-no-expect",
      env: { MOCK_VIEW: view() },
    });
    expect(result.status).toBe(3);
    expect(result.stderr).toContain(
      "STOP: set EXPECT=dry-run or EXPECT=publish"
    );
    expect(result.calls.some((call) => call.startsWith("gh "))).toBe(false);
  });

  it("stops when the recorded commit is not origin/stable after a fetch", () => {
    seed("r4-other-sha", [recordLine("publish", 4242, "5".repeat(40))]);
    const result = run(wBlock(4), {
      state: "r4-other-sha",
      env: { EXPECT: "publish", MOCK_VIEW: view({ headSha: "5".repeat(40) }) },
    });
    expect(result.status).toBe(3);
    expect(result.stderr).toContain(
      `STOP: run 4242 was recorded for ${"5".repeat(40)}, but stable is pushed at ${RELEASE_SHA}.`
    );
    expect(result.calls[0]).toBe("git fetch origin stable");
    expect(result.calls.some((call) => call.startsWith("gh "))).toBe(false);
  });

  it("says which mode the lane expects, and that a wrong one is a STOP", () => {
    const text = workflowRegionOf(6).replace(/\s+/g, " ");
    expect(text).toContain(
      "Set `EXPECT` to the mode of the run you wait for: `EXPECT=dry-run` after W3 dispatched, `EXPECT=publish` after W5"
    );
    expect(text).toContain(
      "A record of the wrong mode is a STOP, never a success."
    );
  });
});

describe("ruling 5: run records and dispatches", () => {
  it("(a) appends one line per dispatch to the record and the bead notes, never overwriting", () => {
    const state = "r5-append";
    expect(run(wBlock(3), { state, env: { MOCK_DIFF_RC: "1" } }).status).toBe(
      0
    );
    const second = run(wBlock(5), {
      state,
      env: {
        MOCK_RUNS: runList({ id: 4242, mode: "dry-run" }),
        MOCK_DISPATCH_OUT:
          "https://github.com/justintanner/apicity/actions/runs/4243",
      },
    });
    expect(second.status).toBe(0);
    expect(readFileSync(recordOf(state), "utf8")).toBe(
      `${recordLine("dry-run")}\n${recordLine("publish", 4243)}\n`
    );
    expect(readFileSync(notesOf(state), "utf8")).toBe(
      `release.yml dispatch: ${recordLine("dry-run")}\nrelease.yml dispatch: ${recordLine("publish", 4243)}\n`
    );
    expect(second.calls).toContain(
      `bd update ac-rel1 --append-notes release.yml dispatch: ${recordLine("publish", 4243)}`
    );
  });

  it("(a) finds the release bead by title when release_bead is blank", () => {
    const result = run(wBlock(5), {
      releaseBead: "",
      env: { MOCK_BD_LIST: JSON.stringify([{ id: "ac-rel9" }]) },
    });
    expect(result.status).toBe(0);
    expect(result.calls).toContain(
      `bd list --title-contains Release Apicity v${CLI_VERSION} --limit 0 --json`
    );
    expect(result.calls).toContain(
      `bd update ac-rel9 --append-notes release.yml dispatch: ${recordLine("publish")}`
    );
  });

  it("(a) warns, and still reports the dispatch, when the bead does not take the line", () => {
    const result = run(wBlock(5), {
      state: "r5-bd-fails",
      env: { MOCK_BD_RC: "1" },
    });
    expect(result.status).toBe(0);
    expect(result.stderr).toContain(
      `WARNING: the release bead ac-rel1 did not take the record line; append it by hand: release.yml dispatch: ${recordLine("publish")}`
    );
    expect(readFileSync(recordOf("r5-bd-fails"), "utf8")).toBe(
      `${recordLine("publish")}\n`
    );
  });

  it("(a) W4 rebuilds a lost record from the bead notes and watches the newest line", () => {
    const state = "r5-rebuild";
    seed(
      state,
      [],
      [
        `release.yml dispatch: ${recordLine("dry-run", 4000)}`,
        "an unrelated note",
        `release.yml dispatch: ${recordLine("publish", 4243)}`,
      ]
    );
    const result = run(wBlock(4), {
      state,
      env: { EXPECT: "publish", MOCK_VIEW: view() },
    });
    expect(result.status).toBe(0);
    expect(result.calls).toContain("bd show ac-rel1 --json");
    expect(result.calls).toContain(
      "gh run watch 4243 --repo justintanner/apicity --interval 30"
    );
    expect(readFileSync(recordOf(state), "utf8")).toBe(
      `${recordLine("dry-run", 4000)}\n${recordLine("publish", 4243)}\n`
    );
  });

  it.each<[string, number, "dry-run" | "publish", Record<string, string>]>([
    ["W3", 3, "dry-run", { MOCK_DIFF_RC: "1" }],
    ["W5", 5, "publish", { AGAIN: "1" }],
  ])(
    "(b) %s lists the runs of the release commit and waits on an open one of its mode",
    (_name, n, mode, env) => {
      const result = run(wBlock(n), {
        env: {
          ...env,
          MOCK_RUNS: runList({
            id: 4100,
            mode,
            status: "in_progress",
            minutesAgo: 30,
          }),
        },
      });
      expect(result.status).toBe(1);
      expect(result.calls).toContain(commitRunList);
      expect(result.stderr).toContain(
        `WAIT: ${mode} run(s) 4100 of ${RELEASE_SHA} are open or less than 10 minutes old`
      );
      expect(dispatches(result)).toEqual([]);
    }
  );

  it.each<[string, number, "dry-run" | "publish", Record<string, string>]>([
    ["W3", 3, "dry-run", { MOCK_DIFF_RC: "1" }],
    ["W5", 5, "publish", { AGAIN: "1" }],
  ])(
    "(b) %s waits on a finished run of its mode created less than 10 minutes ago",
    (_name, n, mode, env) => {
      const result = run(wBlock(n), {
        env: { ...env, MOCK_RUNS: runList({ id: 4101, mode, minutesAgo: 4 }) },
      });
      expect(result.status).toBe(1);
      expect(result.stderr).toContain(`WAIT: ${mode} run(s) 4101`);
      expect(dispatches(result)).toEqual([]);
    }
  );

  it("(b) W5 is not held by a recent run of the other mode", () => {
    const result = run(wBlock(5), {
      env: { MOCK_RUNS: runList({ id: 4102, mode: "dry-run", minutesAgo: 2 }) },
    });
    expect(result.status).toBe(0);
    expect(dispatches(result)).toHaveLength(1);
  });

  it("(b) after DISPATCH FAILED the next try lists the runs first and finds the run GitHub started", () => {
    const state = "r5-dispatch-failed";
    const failed = run(wBlock(5), {
      state,
      env: { MOCK_DISPATCH_RC: "1" },
    });
    expect(failed.status).toBe(1);
    expect(failed.stderr).toContain(
      `DISPATCH FAILED: GitHub may have started a run anyway. Wait one minute, then run this block again: it lists the runs of ${RELEASE_SHA} before it dispatches.`
    );
    expect(existsSync(recordOf(state))).toBe(false);
    const retry = run(wBlock(5), {
      state,
      env: {
        MOCK_RUNS: runList({
          id: 4300,
          mode: "publish",
          status: "queued",
          minutesAgo: 1,
        }),
      },
    });
    expect(retry.status).toBe(1);
    expect(retry.calls.indexOf(commitRunList)).toBeGreaterThan(-1);
    expect(retry.stderr).toContain("WAIT: publish run(s) 4300");
    expect(dispatches(retry)).toEqual([]);
  });

  it("(c) W5 sends a further publish only with AGAIN equal to the publish runs GitHub holds", () => {
    const one = runList({ id: 4242, mode: "publish", minutesAgo: 45 });
    const refused = run(wBlock(5), { env: { MOCK_RUNS: one } });
    expect(refused.status).toBe(1);
    expect(refused.stderr).toContain(
      `STOP: GitHub holds 1 publish run(s) of ${RELEASE_SHA} (4242) and AGAIN is unset.`
    );
    expect(dispatches(refused)).toEqual([]);
    const wrong = run(wBlock(5), { env: { MOCK_RUNS: one, AGAIN: "2" } });
    expect(wrong.status).toBe(1);
    expect(dispatches(wrong)).toEqual([]);
    const again = run(wBlock(5), { env: { MOCK_RUNS: one, AGAIN: "1" } });
    expect(again.status).toBe(0);
    expect(dispatches(again)).toHaveLength(1);
  });

  it("(c) running W5 twice by mistake dispatches once", () => {
    const state = "r5-twice";
    expect(dispatches(run(wBlock(5), { state }))).toHaveLength(1);
    // GitHub now holds that run; even past the 10-minute window, the same
    // block refuses without AGAIN.
    const second = run(wBlock(5), {
      state,
      env: {
        MOCK_RUNS: runList({ id: 4242, mode: "publish", minutesAgo: 11 }),
      },
    });
    expect(second.status).toBe(1);
    expect(dispatches(second)).toEqual([]);
    expect(readFileSync(recordOf(state), "utf8")).toBe(
      `${recordLine("publish")}\n`
    );
  });

  it("(c) lets only W1, W4 and W6 be run again on their own", () => {
    const text = workflowRegionOf(6).replace(/\s+/g, " ");
    expect(text).toContain(
      "W1, W4 and W6 only read and check, so each can be run again on its own."
    );
    expect(text).not.toContain("any block can be run again on its own");
  });

  it("(d) W6 reads the package list only at the release commit", () => {
    const result = run(wBlock(6), { env: { MOCK_HEAD: "6".repeat(40) } });
    expect(result.status).toBe(3);
    expect(result.stderr).toContain(
      `STOP: HEAD is ${"6".repeat(40)}, not the release commit ${RELEASE_SHA} at origin/stable`
    );
    expect(result.calls.some((call) => call.startsWith("npm "))).toBe(false);
  });
});

describe("ruling 6: robust blocks and the waiting state", () => {
  it("W4 survives set -e when gh run watch fails or times out", () => {
    seed("r6-watch", [recordLine("publish")]);
    const result = run(`set -e\n${wBlock(4)}`, {
      state: "r6-watch",
      env: { EXPECT: "publish", MOCK_WATCH_RC: "124", MOCK_VIEW: view() },
    });
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("RESULT: publish run 4242: success");
  });

  it("W6 survives set -e when every package is visible", () => {
    const result = run(`set -e\n${wBlock(6)}`);
    expect(result.status).toBe(0);
    expect(result.stdout).toMatch(/npm shows (\d+) of \1 packages/);
  });

  it("W4 stops on a run the environment holds (status waiting) without looping", () => {
    seed("r6-waiting", [recordLine("publish")]);
    const result = run(wBlock(4), {
      state: "r6-waiting",
      env: {
        EXPECT: "publish",
        MOCK_VIEW: view({ status: "waiting", conclusion: "" }),
      },
    });
    expect(result.status).toBe(3);
    expect(result.stderr).toContain(
      "STOP: publish run 4242 is waiting: the environment npm-publish holds it"
    );
    expect(
      result.calls.filter((call) => call.startsWith("gh run view"))
    ).toHaveLength(1);
  });

  it("W4 reads a run three times, 30 seconds apart, then stops", () => {
    seed("r6-unreadable", [recordLine("publish")]);
    const result = run(wBlock(4), {
      state: "r6-unreadable",
      env: { EXPECT: "publish", MOCK_VIEW_FAILS: "3", MOCK_VIEW: view() },
    });
    expect(result.status).toBe(3);
    expect(result.stderr).toContain(
      "STOP: run 4242 could not be read, three tries 30 seconds apart."
    );
    expect(
      result.calls.filter((call) => call.startsWith("gh run view"))
    ).toHaveLength(3);
    expect(result.calls.filter((call) => call === "sleep 30")).toHaveLength(2);
  });

  it("W4 takes a run that answers on the third try", () => {
    seed("r6-third", [recordLine("publish")]);
    const result = run(wBlock(4), {
      state: "r6-third",
      env: { EXPECT: "publish", MOCK_VIEW_FAILS: "2", MOCK_VIEW: view() },
    });
    expect(result.status).toBe(0);
  });
});

describe("ruling 7: W6 after a successful publish run is bounded", () => {
  it("runs W6 at most four times, then stops before the tag and mails the run id and the missing lines", () => {
    const text = workflowRegionOf(6).replace(/\s+/g, " ");
    expect(text).toContain(
      "run W6 again, at most four times in all after that run (about 30 minutes)"
    );
    expect(text).toContain(
      "If the fourth still shows a `NOT VISIBLE` or `NOT LATEST` line, STOP before the tag (sub-step 7) and mail the mayor one line: the version, the run id, W6's `NOT VISIBLE` and `NOT LATEST` lines, and that `stable` is pushed at `<sha>`."
    );
  });
});

describe("ruling 8: attempted versus visible, and npm's staged list", () => {
  it("rule 2 says the table and logs show what a run attempted, and npm view what is visible", () => {
    const rule2 = failureRule(2);
    for (const phrase of [
      "The result table and the step logs say what a run ATTEMPTED; `npm view` (W6, `ONCE=1` for one check) says what is VISIBLE.",
      "Attempted and not visible means wait (rule 3), then the staged path (rule 4).",
      "The table alone never proves an upload: pnpm can label an npm that a signal killed as uploaded.",
    ]) {
      expect(rule2, phrase).toContain(phrase);
    }
  });

  it("W7 reads each package's staged status with the token only in a temporary user config", () => {
    const v = CLI_VERSION;
    const result = run(wBlock(7), {
      env: {
        PACKAGES: "@apicity/quo @apicity/fal @apicity/x",
        MOCK_STAGE_LIST: JSON.stringify([
          { packageName: "@apicity/quo", version: v, status: "staged" },
          { packageName: "@apicity/quo", version: "0.0.1", status: "staged" },
          { packageName: "@apicity/fal", version: v, status: "validating" },
          { packageName: "@apicity/x", version: "0.0.1", status: "validating" },
        ]),
      },
    });
    expect(result.status).toBe(0);
    expect(result.stdout).toContain(`STAGED LIST: @apicity/quo@${v} staged`);
    expect(result.stdout).toContain(
      `STAGED LIST: @apicity/fal@${v} validating`
    );
    expect(result.stdout).toContain(`STAGED LIST: @apicity/x@${v} absent`);
    expect(result.calls).toContain(
      "npx --yes npm@11.21.3 stage list @apicity/quo --json"
    );
    const at = (call: string) => result.calls.indexOf(call);
    expect(at("pnpm run check:npm-auth")).toBeGreaterThan(-1);
    expect(at("op read op://apicity/NPM_TOKEN/password")).toBeGreaterThan(
      at("pnpm run check:npm-auth")
    );
    for (const text of [result.stdout, result.stderr, ...result.calls]) {
      expect(text).not.toContain(FAKE_TOKEN);
    }
    // The mocked npx found the token in the user config it was handed; the
    // block removed that file when it exited.
    expect(result.userconfigs).toHaveLength(3);
    for (const path of result.userconfigs) {
      expect(existsSync(path)).toBe(false);
    }
  });

  it("W7 leaves the read out when check:npm-auth fails", () => {
    const result = run(wBlock(7), {
      env: { PACKAGES: "@apicity/quo", MOCK_PNPM_RC: "1" },
    });
    expect(result.status).toBe(3);
    expect(result.stdout).toContain("NO TOKEN: check:npm-auth fails");
    expect(result.calls.some((call) => /^(op|npx) /.test(call))).toBe(false);
  });

  it("W7 reports a list it cannot read as unreadable", () => {
    const result = run(wBlock(7), {
      env: { PACKAGES: "@apicity/quo", MOCK_NPX_RC: "1" },
    });
    expect(result.stdout).toContain(
      `STAGED LIST: @apicity/quo@${CLI_VERSION} unreadable`
    );
  });

  it("W7 needs PACKAGES", () => {
    const result = run(wBlock(7));
    expect(result.status).toBe(3);
    expect(result.stderr).toContain("STOP: set PACKAGES on the line above W7");
    expect(result.calls.some((call) => call.startsWith("pnpm "))).toBe(false);
  });

  it("rule 4 sends each staged status its way", () => {
    const rule4 = failureRule(4);
    for (const phrase of [
      "While the npm token still exists on the box (`pnpm run check:npm-auth` exits 0), read the staged list for each such package with W7",
      "`absent` means nothing was uploaded, so rule 3 may dispatch for it; `validating` means keep waiting.",
      "Without the token, and for `staged` or `unreadable`, do not dispatch.",
    ]) {
      expect(rule4, phrase).toContain(phrase);
    }
  });
});

describe("ruling 9: parked releases", () => {
  const header = workflowRegions.find((region) =>
    region.includes("**Resuming a parked release.**")
  );
  const resume = () => bashBlock(header!, "**Resuming a parked release.**");

  it("(a) checks for a parked release in the header, before sub-step 0", () => {
    expect(header).toBeDefined();
    expect(step.indexOf(header!)).toBeLessThan(step.indexOf("# Sub-step 0:"));
    const text = header!.replace(/\s+/g, " ");
    expect(text).toContain(
      "`RESUME`: sub-steps 2 to 5 are done, so do not run them again"
    );
    expect(text).toContain("go on in sub-step 6 from the recorded runs");
  });

  it("(a) resumes when origin/stable holds this version and the tag does not exist", () => {
    const result = run(resume());
    expect(result.status).toBe(0);
    expect(result.stdout).toContain(
      `RESUME: stable is pushed at ${RELEASE_SHA} with ${CLI_VERSION}, and v${CLI_VERSION} is not tagged. Sub-steps 2 to 5 are done.`
    );
    expect(result.calls).toContain(
      "git show origin/stable:packages/cli/package.json"
    );
    expect(result.calls).toContain(
      `git ls-remote --tags origin refs/tags/v${CLI_VERSION}`
    );
  });

  it("(a) starts a new release when origin/stable holds another version", () => {
    const result = run(resume(), {
      env: { MOCK_STABLE_CLI: JSON.stringify({ version: "0.0.1" }) },
    });
    expect(result.status).toBe(0);
    expect(result.stdout).toContain(
      "NEW RELEASE: packages/cli at origin/stable is 0.0.1"
    );
    expect(result.calls.some((call) => call.startsWith("git ls-remote"))).toBe(
      false
    );
  });

  it("(a) stops when this version is already tagged", () => {
    const result = run(resume(), {
      env: { MOCK_TAG: `abc123\trefs/tags/v${CLI_VERSION}\n` },
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(
      `STOP: v${CLI_VERSION} is already tagged on origin. stable is pushed at ${RELEASE_SHA}.`
    );
  });

  it("(b) names the pushed stable in every STOP after W2", () => {
    const blocks = [
      ...[3, 4, 5, 6, 7].map(wBlock),
      bashBlock(workflowRegionOf(7), "`stable` went out"),
      resume(),
    ];
    const stops = blocks.flatMap((block) =>
      block
        .split("\n")
        .filter((line) => line.includes("STOP: "))
        .filter((line) => !line.includes("this block belongs to"))
    );
    expect(stops.length).toBeGreaterThan(20);
    for (const line of stops) {
      expect(line, line).toContain("stable is pushed at");
    }
    expect(workflowRegionOf(6).replace(/\s+/g, " ")).toContain(
      "From W2 on, every STOP mails the mayor one line that says `stable is pushed at <sha>`."
    );
  });

  it("(c) sub-step 8 says how main takes a parked release", () => {
    const text = workflowRegionOf(8).replace(/\s+/g, " ");
    expect(text).toContain(
      "When `main` has moved, the mayor's decision is a true merge commit of `stable` into `main`"
    );
    expect(text).toContain(
      "Never a cherry-pick, never a reset or rebase of `stable`."
    );
  });
});

describe("ruling 11: when W3 sends a dry run, and W6's single check", () => {
  it("W3 diffs release.yml and both release-npm scripts since the previous release tag, found without --tags", () => {
    const result = run(wBlock(3));
    expect(result.status).toBe(0);
    expect(result.calls).toContain(
      `git describe --abbrev=0 --match v[0-9]* ${RELEASE_SHA}^`
    );
    expect(result.calls).toContain(
      `git diff --quiet v0.0.1 ${RELEASE_SHA} -- .github/workflows/release.yml scripts/release-npm.mjs scripts/lib/release-npm.mjs`
    );
    expect(
      result.calls.some(
        (call) => call.startsWith("git describe") && call.includes("--tags")
      )
    ).toBe(false);
  });

  it("W3 diffs the files the publish run executes", () => {
    expect(releaseYml).toContain("node scripts/release-npm.mjs");
    expect(readFileSync("scripts/release-npm.mjs", "utf8")).toContain(
      'from "./lib/release-npm.mjs"'
    );
  });

  it("W3 sends a dry run when no previous release tag is found", () => {
    const result = run(wBlock(3), { env: { MOCK_PREV_TAG: "" } });
    expect(result.status).toBe(0);
    expect(dispatches(result)).toHaveLength(1);
    expect(dispatches(result)[0]).toContain("-f mode=dry-run");
  });

  it("W6 checks once, without its poll, under ONCE=1", () => {
    const result = run(wBlock(6), {
      env: { ONCE: "1", MOCK_MISSING: "@apicity/quo" },
    });
    expect(result.status).toBe(1);
    expect(result.stdout).toContain(
      `NOT VISIBLE at ${CLI_VERSION}: @apicity/quo`
    );
    expect(
      result.calls.filter((call) => call.startsWith("npm view @apicity/quo@"))
    ).toHaveLength(1);
    expect(result.calls.some((call) => call.startsWith("sleep "))).toBe(false);
  });

  it("the failure rules use the single check", () => {
    expect(failureRule(1)).toContain("W6's output (`ONCE=1`)");
    expect(failureRule(2)).toContain("(W6, `ONCE=1` for one check)");
  });
});
