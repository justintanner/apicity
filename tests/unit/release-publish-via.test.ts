import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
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

// Each mock logs its call, so a test can prove what did NOT run.
const mocks = `
log() { printf '%s\\n' "$*" >> "$CALLS"; }
git() {
  log "git $*"
  case "$*" in
    show\\ *) printf '%s' "$MOCK_RELEASE_YML"; return "\${MOCK_SHOW_RC:-0}" ;;
    "rev-parse stable") echo "$MOCK_STABLE" ;;
    "rev-parse origin/stable") echo "$MOCK_ORIGIN_STABLE" ;;
    "rev-parse HEAD") echo "$MOCK_STABLE" ;;
    "rev-parse --abbrev-ref HEAD") echo "\${MOCK_BRANCH:-stable}" ;;
    "status --porcelain") printf '%s' "$MOCK_STATUS" ;;
    "fetch origin stable") return 0 ;;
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
    "run list") echo "\${MOCK_BUSY:-0}" ;;
    "workflow run") echo "https://github.com/justintanner/apicity/actions/runs/4242" ;;
    "run watch") return 0 ;;
    "run view") printf '%s' "$MOCK_VIEW" ;;
    *) echo "unexpected: gh $*" >&2; return 99 ;;
  esac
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
timeout() { shift; "$@"; }
sleep() { SECONDS=$((SECONDS + $1)); }
`;

interface Run {
  status: number | null;
  stdout: string;
  stderr: string;
  calls: string[];
}

let runs = 0;

function run(
  block: string,
  {
    publishVia = "workflow",
    releaseYmlSha256 = RELEASE_YML_SHA256,
    version = CLI_VERSION,
    env = {},
  }: {
    publishVia?: string;
    releaseYmlSha256?: string;
    version?: string;
    env?: Record<string, string>;
  } = {}
): Run {
  runs += 1;
  const calls = join(scratch, `calls-${runs}`);
  const script = block
    .replaceAll("/tmp/apicity-release-", `${scratch}/apicity-release-`)
    .replaceAll("{{publish_via}}", publishVia)
    .replaceAll("{{release_yml_sha256}}", releaseYmlSha256)
    .replaceAll("{{version}}", version);
  const result = spawnSync("bash", ["-c", `${mocks}\n${script}`], {
    encoding: "utf8",
    env: {
      ...process.env,
      CALLS: calls,
      MOCK_RELEASE_YML: RELEASE_YML,
      MOCK_STABLE: RELEASE_SHA,
      MOCK_ORIGIN_STABLE: RELEASE_SHA,
      MOCK_STATUS: "",
      MOCK_ENV: ENV_OK,
      MOCK_POLICIES: POLICIES_OK,
      MOCK_PREV_TAG: "v0.0.1",
      MOCK_VERSION: version,
      MOCK_LATEST: version,
      MOCK_MISSING: "",
      ...env,
    },
  });
  let logged = "";
  try {
    logged = readFileSync(calls, "utf8");
  } catch {
    // Nothing was called.
  }
  return {
    status: result.status,
    stdout: result.stdout,
    stderr: result.stderr,
    calls: logged.split("\n").filter(Boolean),
  };
}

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
    expect(workflowRegions).toHaveLength(4);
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
      "Wait until every version the run uploaded is visible, at most 30 minutes",
      "Then dispatch `publish` once more",
      "is not uploaded again: a second upload fails with E409",
      "The version takes the staged path (plan section F)",
      "the old token still exists (`pnpm run check:npm-auth` exits 0), the box publishes the rest with today's token block",
      "mail the mayor",
      "What the failed run uploaded is decided by the registry",
      "Never decide it from the run's result table alone",
    ]) {
      expect(text, rule).toContain(rule);
    }
  });

  it("guards every workflow block, so the token path cannot run one", () => {
    const blocks = all
      .split("```bash\n")
      .slice(1)
      .map((block) => block.split("\n```")[0]!);
    expect(blocks).toHaveLength(8);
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
    const result = run(w(3), { env: { MOCK_DIFF_RC: "1" } });
    expect(result.status).toBe(0);
    expect(result.calls).toContain(
      `gh workflow run release.yml --repo justintanner/apicity --ref stable -f mode=dry-run -f expect_sha=${RELEASE_SHA} -f expect_version=${CLI_VERSION}`
    );
    expect(
      readFileSync(join(scratch, `apicity-release-v${CLI_VERSION}.run`), "utf8")
    ).toBe(`dry-run 4242 ${RELEASE_SHA}\n`);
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
      run(w(5));
      const result = run(w(4), {
        env: {
          MOCK_VIEW: JSON.stringify({
            status,
            conclusion,
            headSha: RELEASE_SHA,
            headBranch: "stable",
            event: "workflow_dispatch",
          }),
        },
      });
      expect(result.status).toBe(exitCode);
      expect(result.stdout).toContain(line);
      expect(result.calls).toContain(
        "gh run watch 4242 --repo justintanner/apicity --interval 30"
      );
    }
  );

  it("W4 refuses a run of another commit", () => {
    run(w(5));
    const result = run(w(4), {
      env: {
        MOCK_VIEW: JSON.stringify({
          status: "completed",
          conclusion: "success",
          headSha: "3".repeat(40),
          headBranch: "stable",
          event: "workflow_dispatch",
        }),
      },
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("is not a dispatch of");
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
