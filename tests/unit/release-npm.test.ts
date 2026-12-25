/**
 * The checks `.github/workflows/release.yml` runs around its publish
 * commands: `scripts/release-npm.mjs` and `scripts/lib/release-npm.mjs`
 * (npm plan ac-ekwifd, section A; ac-0hjvkl).
 *
 * The pure helpers are tested directly. The script's subcommands run as
 * child processes against a temporary workspace with `fetch` replaced by a
 * stub (`--import`), so nothing reaches GitHub or npm. The stubbed exchange
 * hands back token-shaped strings, and no output may contain them.
 */
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import prettier from "prettier";
import { afterEach, describe, expect, it } from "vitest";

import { repoRoot } from "../../scripts/lib/provider-scope.mjs";
import {
  classifyTrustRun,
  parseTrustTable,
} from "../../scripts/lib/check-npm-trust.mjs";
import {
  CLI_PACKAGE,
  PNPM_PUBLISH_SUMMARY_FILE,
  RESULT_STATUS,
  assertRelease,
  emptyPublishReport,
  escapePackageName,
  exchangeUrl,
  formatResultCounts,
  idTokenRequestUrl,
  mergePublishRecord,
  normalizeTarballEntries,
  npmVersionOk,
  packumentUrl,
  parsePnpmPublishSummary,
  parsePublishReport,
  readPublishablePackages,
  redact,
  renderMarkdownTable,
  renderTarballsMarkdown,
  renderTarballsSummaryMarkdown,
  resultHasIncompleteRows,
  selectWaitPackages,
  summarizeResult,
  validateInputs,
  versionUrl,
} from "../../scripts/lib/release-npm.mjs";

const PACKAGE_MANAGER = (
  JSON.parse(readFileSync(path.join(repoRoot, "package.json"), "utf8")) as {
    packageManager: string;
  }
).packageManager;
const SHA = "0123456789abcdef0123456789abcdef01234567";
const OTHER_SHA = "fedcba9876543210fedcba9876543210fedcba98";

describe("validateInputs", () => {
  const valid = (overrides: Record<string, string>) =>
    validateInputs({
      mode: "preflight",
      expectSha: "",
      expectVersion: "",
      packages: "",
      ...overrides,
    });

  it("accepts each mode with its own inputs", () => {
    expect(valid({})).toEqual({ ok: true, errors: [], names: [] });
    expect(valid({ packages: "@apicity/fal @apicity/kie" }).names).toEqual([
      "@apicity/fal",
      "@apicity/kie",
    ]);
    expect(valid({ mode: "dry-run" }).ok).toBe(true);
    expect(valid({ mode: "dry-run", expectSha: SHA }).ok).toBe(true);
    expect(
      valid({ mode: "publish", expectSha: SHA, expectVersion: "0.33.6" }).ok
    ).toBe(true);
  });

  it("refuses an unknown mode", () => {
    expect(valid({ mode: "release" }).errors[0]).toContain("mode must be");
    expect(valid({ mode: "" }).ok).toBe(false);
  });

  it("requires both expectations for publish", () => {
    expect(valid({ mode: "publish" }).errors).toContain(
      "publish needs both expect_sha and expect_version"
    );
    expect(valid({ mode: "publish", expectSha: SHA }).ok).toBe(false);
    expect(valid({ mode: "publish", expectVersion: "0.33.6" }).ok).toBe(false);
  });

  it("checks the SHA and version patterns strictly", () => {
    for (const expectSha of [
      SHA.slice(0, 7),
      SHA.toUpperCase(),
      `${SHA}0`,
      `${SHA.slice(0, 39)}g`,
      `${SHA.slice(0, 39)} `,
    ]) {
      expect(
        valid({ mode: "publish", expectSha, expectVersion: "0.33.6" }).ok
      ).toBe(false);
    }
    for (const expectVersion of [
      "v0.33.6",
      "0.33",
      "0.33.6-rc.1",
      "00.33.6",
      "0.33.6\n",
      "0.33.6; echo",
    ]) {
      expect(valid({ mode: "publish", expectSha: SHA, expectVersion }).ok).toBe(
        false
      );
    }
  });

  it("keeps each input to its own mode", () => {
    expect(valid({ expectSha: SHA }).ok).toBe(false);
    expect(
      valid({
        mode: "publish",
        expectSha: SHA,
        expectVersion: "0.33.6",
        packages: "@apicity/fal",
      }).ok
    ).toBe(false);
    expect(valid({ packages: "@apicity/fal left-pad" }).ok).toBe(false);
  });

  it("quotes a rejected value on one line", () => {
    const [error] = valid({ mode: "x\n::add-mask::y" }).errors;
    expect(error).not.toContain("\n");
    expect(error).toContain("\\n");
  });
});

describe("npmVersionOk", () => {
  it("accepts npm 11.5.1 and later", () => {
    for (const version of [
      "11.5.1",
      "11.21.3",
      "12.2.3",
      "v11.6.0",
      "11.5.1\n",
    ]) {
      expect(npmVersionOk(version)).toBe(true);
    }
  });

  it("refuses older, prerelease-of-minimum and unreadable versions", () => {
    for (const version of [
      "11.5.0",
      "10.9.9",
      "11.4.99",
      "11.5.1-pre.0",
      "",
      "eleven",
    ]) {
      expect(npmVersionOk(version)).toBe(false);
    }
  });
});

describe("assertRelease (publish refuses a wrong SHA, HEAD or version)", () => {
  const packages = [
    { name: "@apicity/cli", version: "0.33.6" },
    { name: "@apicity/fal", version: "0.33.6" },
  ];

  it("passes when github.sha, checkout HEAD and every version match", () => {
    expect(
      assertRelease({
        githubSha: SHA,
        headSha: SHA,
        expectSha: SHA,
        expectVersion: "0.33.6",
        packages,
      })
    ).toEqual({ ok: true, lines: [] });
  });

  it("refuses a different github.sha", () => {
    const result = assertRelease({
      githubSha: OTHER_SHA,
      headSha: SHA,
      expectSha: SHA,
      expectVersion: "0.33.6",
      packages,
    });
    expect(result.ok).toBe(false);
    expect(result.lines[0]).toContain(`not the expected ${SHA}`);
  });

  it("refuses a checkout HEAD that differs from expect_sha even when github.sha matches", () => {
    const result = assertRelease({
      githubSha: SHA,
      headSha: OTHER_SHA,
      expectSha: SHA,
      expectVersion: "0.33.6",
      packages,
    });
    expect(result.ok).toBe(false);
    expect(result.lines).toEqual([
      `checkout HEAD is "${OTHER_SHA}", not the expected ${SHA}`,
    ]);
  });

  it("refuses a manifest at another version, by name", () => {
    const result = assertRelease({
      githubSha: SHA,
      headSha: SHA,
      expectSha: SHA,
      expectVersion: "0.33.6",
      packages: [...packages, { name: "@apicity/kie", version: "0.33.5" }],
    });
    expect(result.ok).toBe(false);
    expect(result.lines).toEqual([
      '@apicity/kie is at "0.33.5", not the expected 0.33.6',
    ]);
  });

  it("refuses a checkout with no public package", () => {
    expect(
      assertRelease({
        githubSha: SHA,
        headSha: SHA,
        expectSha: SHA,
        expectVersion: "0.33.6",
        packages: [],
      }).ok
    ).toBe(false);
  });
});

describe("registry URLs", () => {
  it("escapes the scope the way npm does", () => {
    expect(escapePackageName("@apicity/cli")).toBe("@apicity%2fcli");
    expect(packumentUrl("@apicity/cli")).toBe(
      "https://registry.npmjs.org/@apicity%2fcli"
    );
    expect(versionUrl("@apicity/cli", "0.33.6")).toBe(
      "https://registry.npmjs.org/@apicity%2fcli/0.33.6"
    );
    expect(exchangeUrl("@apicity/cli")).toBe(
      "https://registry.npmjs.org/-/npm/v1/oidc/token/exchange/package/@apicity%2fcli"
    );
  });

  it("refuses names and versions that are not checked first", () => {
    expect(() => packumentUrl("../evil")).toThrow("not an @apicity");
    expect(() => versionUrl("@apicity/cli", "latest")).toThrow("three-part");
  });

  it("adds npm's audience to GitHub's ID-token request URL", () => {
    expect(
      idTokenRequestUrl("https://token.actions.example/id?api-version=2.0")
    ).toBe(
      "https://token.actions.example/id?api-version=2.0&audience=npm%3Aregistry.npmjs.org"
    );
  });
});

describe("redact", () => {
  it("removes token-shaped text and caps the length", () => {
    expect(
      redact("bad eyJhbGciOi.payload-part.signature and npm_AbC123 here")
    ).toBe("bad [redacted] and [redacted] here");
    expect(redact("x".repeat(500))).toHaveLength(160);
    expect(redact(undefined)).toBe("");
  });
});

describe("selectWaitPackages", () => {
  const all = [
    { name: "@apicity/cli", version: "1.0.0" },
    { name: "@apicity/fal", version: "1.0.0" },
    { name: "@apicity/kie", version: "1.0.0" },
  ];

  it("waits for the providers, then for the CLI alone", () => {
    expect(
      selectWaitPackages(all, ["--exclude", CLI_PACKAGE]).map((pkg) => pkg.name)
    ).toEqual(["@apicity/fal", "@apicity/kie"]);
    expect(
      selectWaitPackages(all, ["--only", CLI_PACKAGE]).map((pkg) => pkg.name)
    ).toEqual(["@apicity/cli"]);
  });

  it("refuses anything else", () => {
    expect(() => selectWaitPackages(all, [])).toThrow("wait takes");
    expect(() => selectWaitPackages(all, ["--only", "@apicity/x"])).toThrow(
      "not a public package"
    );
  });
});

describe("tarball normalization and formatting", () => {
  it("strips package/ prefix, drops directory entries and sorts deterministically", () => {
    expect(
      normalizeTarballEntries(
        "package/\npackage/dist/index.js\n./package/package.json\npackage/README.md\npackage/dist/\n"
      )
    ).toEqual(["README.md", "dist/index.js", "package.json"]);
  });

  it("renders summary and full tarball markdown", () => {
    const pkgs = [
      {
        name: "@apicity/aaa",
        version: "1.2.3",
        fileCount: 2,
        bytes: 512,
        files: ["dist/index.js", "package.json"],
      },
    ];
    expect(
      renderTarballsSummaryMarkdown({ nodeVersion: "v24.0.0", packages: pkgs })
    ).toContain("| @apicity/aaa | 1.2.3 | 2 | 512 |");
    const full = renderTarballsMarkdown({
      nodeVersion: "v24.0.0",
      sha: SHA,
      packages: pkgs,
    });
    expect(full).toContain("#### @apicity/aaa@1.2.3 (2 files, 512 bytes)");
    expect(full).toContain("- `dist/index.js`");
  });
});

describe("pnpm publish summary and report helpers", () => {
  it("parses valid pnpm-publish-summary.json and rejects malformed ones", () => {
    expect(
      parsePnpmPublishSummary(
        JSON.stringify({
          publishedPackages: [{ name: "@apicity/fal", version: "0.33.6" }],
        })
      )
    ).toEqual({
      publishedPackages: [{ name: "@apicity/fal", version: "0.33.6" }],
    });
    expect(parsePnpmPublishSummary("not json")).toBeNull();
    expect(parsePnpmPublishSummary(JSON.stringify({}))).toBeNull();
    expect(
      parsePnpmPublishSummary(
        JSON.stringify({
          publishedPackages: [{ name: "left-pad", version: "0.33.6" }],
        })
      )
    ).toBeNull();
    expect(
      parsePnpmPublishSummary(
        JSON.stringify({
          publishedPackages: [{ name: "@apicity/fal", version: "bad" }],
        })
      )
    ).toBeNull();
  });

  it("merges uploaded, already-published and failed records cleanly", () => {
    const step1 = mergePublishRecord(emptyPublishReport(), {
      packageName: "@apicity/aaa",
      outcome: "ok",
      summary: { publishedPackages: [] },
      expectVersion: "1.2.3",
    });
    expect(step1.ok).toBe(true);
    if (!step1.ok) throw new Error("expected ok");

    const step2 = mergePublishRecord(step1.report, {
      packageName: "@apicity/bbb",
      outcome: "ok",
      summary: {
        publishedPackages: [{ name: "@apicity/bbb", version: "1.2.3" }],
      },
      expectVersion: "1.2.3",
    });
    expect(step2.ok).toBe(true);
    if (!step2.ok) throw new Error("expected ok");

    const step3 = mergePublishRecord(step2.report, {
      packageName: "@apicity/ccc",
      outcome: "failed",
      summary: null,
      expectVersion: "1.2.3",
    });
    expect(step3.ok).toBe(true);
    if (!step3.ok) throw new Error("expected ok");

    expect(step3.report).toEqual({
      schema: 1,
      uploaded: ["@apicity/bbb"],
      alreadyPublished: ["@apicity/aaa"],
      failed: ["@apicity/ccc"],
    });
    expect(parsePublishReport(JSON.stringify(step3.report))).toEqual(
      step3.report
    );
  });

  it("refuses a successful outcome without pnpm's report summary", () => {
    const bad = mergePublishRecord(emptyPublishReport(), {
      packageName: "@apicity/bbb",
      outcome: "ok",
      summary: null,
      expectVersion: "1.2.3",
    });
    expect(bad.ok).toBe(false);
  });
});

describe("summarizeResult", () => {
  it("separates published, skipped, uploaded-not-visible, upload-failed, not-attempted and skipped-cli", () => {
    const rows = summarizeResult({
      snapshot: [
        { name: "@apicity/already", hasVersion: true },
        { name: "@apicity/visible", hasVersion: false },
        { name: "@apicity/scanning", hasVersion: false },
        { name: "@apicity/errored", hasVersion: false },
        { name: "@apicity/later", hasVersion: false },
        { name: "@apicity/cli", hasVersion: false },
      ],
      visible: new Set(["@apicity/visible"]),
      uploaded: new Set(["@apicity/visible", "@apicity/scanning"]),
      failed: new Set(["@apicity/errored"]),
      publishStarted: true,
      cliSkipped: true,
    });

    expect(rows).toEqual([
      {
        name: "@apicity/already",
        status: RESULT_STATUS.SKIPPED,
        detail: "already on npm",
      },
      {
        name: "@apicity/visible",
        status: RESULT_STATUS.PUBLISHED,
        detail: "",
      },
      {
        name: "@apicity/scanning",
        status: RESULT_STATUS.UPLOADED_NOT_VISIBLE,
        detail: "uploaded; not yet visible on npm (still scanning or held)",
      },
      {
        name: "@apicity/errored",
        status: RESULT_STATUS.UPLOAD_FAILED,
        detail: "upload failed",
      },
      {
        name: "@apicity/later",
        status: RESULT_STATUS.NOT_ATTEMPTED,
        detail: "never attempted",
      },
      {
        name: "@apicity/cli",
        status: RESULT_STATUS.SKIPPED_CLI,
        detail: "skipped on purpose: providers did not complete",
      },
    ]);
    expect(resultHasIncompleteRows(rows)).toBe(true);
    expect(formatResultCounts(rows)).toBe(
      "1 published, 1 skipped, 1 uploaded-not-visible, 1 upload-failed, 1 not-attempted, 1 skipped-cli"
    );
  });

  it("marks un-published packages not-attempted when publish did not start", () => {
    const rows = summarizeResult({
      snapshot: [
        { name: "@apicity/aaa", hasVersion: true },
        { name: "@apicity/bbb", hasVersion: false },
        { name: "@apicity/cli", hasVersion: false },
      ],
      visible: new Set(),
      publishStarted: false,
      cliSkipped: false,
    });
    expect(rows).toEqual([
      { name: "@apicity/aaa", status: "skipped", detail: "already on npm" },
      {
        name: "@apicity/bbb",
        status: "not-attempted",
        detail: "never attempted: publish did not start",
      },
      {
        name: "@apicity/cli",
        status: "not-attempted",
        detail: "never attempted: publish did not start",
      },
    ]);
  });
});

describe("renderMarkdownTable", () => {
  it("escapes pipes in cells", () => {
    expect(renderMarkdownTable(["a", "b"], [["x|y", 1]])).toBe(
      "| a | b |\n| --- | --- |\n| x\\|y | 1 |"
    );
  });

  it("escapes backslashes first and keeps a cell on one line", () => {
    // A trailing backslash would otherwise escape the pipe that ends the cell.
    expect(renderMarkdownTable(["a"], [["x\\|y\\"]])).toBe(
      "| a |\n| --- |\n| x\\\\\\|y\\\\ |"
    );
    expect(renderMarkdownTable(["a"], [["one\ntwo\r\nthree"]])).toBe(
      "| a |\n| --- |\n| one two three |"
    );
  });
});

describe("readPublishablePackages", () => {
  it("matches what pnpm's @apicity/* filter publishes", () => {
    const fromWorkspace: string[] = [];

    for (const glob of ["packages", "packages/provider", "examples"]) {
      for (const entry of readdirSync(path.join(repoRoot, glob), {
        withFileTypes: true,
      })) {
        const manifestPath = path.join(
          repoRoot,
          glob,
          entry.name,
          "package.json"
        );
        if (!entry.isDirectory()) continue;
        let manifest: { name?: string; private?: boolean };
        try {
          manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
        } catch {
          continue;
        }
        if (
          manifest.name?.startsWith("@apicity/") &&
          manifest.private !== true
        ) {
          fromWorkspace.push(manifest.name);
        }
      }
    }

    const names = readPublishablePackages(repoRoot).map((pkg) => pkg.name);

    expect(names).toContain(CLI_PACKAGE);
    expect(names).toEqual(
      [...fromWorkspace].sort((a, b) => a.localeCompare(b))
    );
  });
});

// --- The script, run as a child process with fetch stubbed. ---------------

const ID_TOKEN = "eyJhbGciOi.stubbed-id.token";
const REQUEST_TOKEN = "request-secret-value";
const NPM_TOKEN_VALUE = "npm_StubbedSecretToken123";
const LEAKY_MESSAGE_TOKEN = "npm_LeakyToken999";
const TOKEN_URL = "https://token.actions.example/idtoken?api-version=2.0";
const REGISTRY = "https://registry.npmjs.org/";

interface Route {
  method?: string;
  url: string;
  status: number;
  body?: unknown;
}

const STUB_SOURCE = `
import { appendFileSync } from "node:fs";
const routes = JSON.parse(process.env.STUB_ROUTES);
globalThis.fetch = async (input, init = {}) => {
  const url = String(input);
  const method = init.method ?? "GET";
  appendFileSync(process.env.STUB_LOG, JSON.stringify({
    url, method, authorization: init.headers?.Authorization ?? null,
  }) + "\\n");
  const route = routes.find((r) => r.url === url && (r.method ?? "GET") === method);
  if (!route) return new Response("{}", { status: 599 });
  return new Response(JSON.stringify(route.body ?? {}), {
    status: route.status,
    headers: { "content-type": "application/json" },
  });
};
`;

const temps: string[] = [];

afterEach(() => {
  for (const dir of temps.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function workspace(
  packages: Array<{
    dir: string;
    name: string;
    version: string;
    files?: Record<string, string>;
    scripts?: Record<string, string>;
  }>
) {
  const root = mkdtempSync(path.join(tmpdir(), "apicity-release-npm-"));
  temps.push(root);
  mkdirSync(path.join(root, "packages", "provider"), { recursive: true });
  for (const pkg of packages) {
    mkdirSync(path.join(root, pkg.dir), { recursive: true });
    writeFileSync(
      path.join(root, pkg.dir, "package.json"),
      JSON.stringify({
        name: pkg.name,
        version: pkg.version,
        ...(pkg.scripts ? { scripts: pkg.scripts } : {}),
      })
    );
    for (const [relPath, content] of Object.entries(pkg.files ?? {})) {
      const full = path.join(root, pkg.dir, relPath);
      mkdirSync(path.dirname(full), { recursive: true });
      writeFileSync(full, content);
    }
  }
  // Corepack looks upwards for a packageManager; without one it runs its cached
  // default pnpm, which may not start under this Node.
  writeFileSync(
    path.join(root, "package.json"),
    JSON.stringify({ private: true, packageManager: PACKAGE_MANAGER })
  );
  writeFileSync(path.join(root, "stub-fetch.mjs"), STUB_SOURCE);
  return root;
}

function initGitCommit(root: string): string {
  const gitEnv = {
    PATH: process.env.PATH ?? "",
    GIT_AUTHOR_NAME: "test",
    GIT_AUTHOR_EMAIL: "test@example.com",
    GIT_COMMITTER_NAME: "test",
    GIT_COMMITTER_EMAIL: "test@example.com",
  };
  const runGit = (args: string[]) => {
    const res = spawnSync("git", args, {
      cwd: root,
      encoding: "utf8",
      env: gitEnv,
    });
    if (res.status !== 0) {
      throw new Error(`git ${args.join(" ")} failed: ${res.stderr}`);
    }
    return res.stdout.trim();
  };
  runGit(["init", "-q"]);
  runGit(["add", "."]);
  runGit(["commit", "-q", "-m", "init"]);
  return runGit(["rev-parse", "HEAD"]);
}

function runScript(
  root: string,
  args: string[],
  env: Record<string, string>,
  routes: Route[] = []
) {
  const log = path.join(root, "fetch.log");
  writeFileSync(log, "");
  const summaryFile = path.join(root, "summary.md");
  const result = spawnSync(
    process.execPath,
    [
      "--import",
      path.join(root, "stub-fetch.mjs"),
      path.join(repoRoot, "scripts/release-npm.mjs"),
      ...args,
    ],
    {
      encoding: "utf8",
      env: {
        PATH: process.env.PATH ?? "",
        GITHUB_WORKSPACE: root,
        GITHUB_STEP_SUMMARY: summaryFile,
        GITHUB_REF: "refs/heads/stable",
        GITHUB_SHA: SHA,
        STUB_ROUTES: JSON.stringify(routes),
        STUB_LOG: log,
        ...env,
      },
    }
  );
  const calls = readFileSync(log, "utf8")
    .split("\n")
    .filter(Boolean)
    .map(
      (line) =>
        JSON.parse(line) as {
          url: string;
          method: string;
          authorization: string | null;
        }
    );
  let summary = "";
  try {
    summary = readFileSync(summaryFile, "utf8");
  } catch {
    // No step summary was written.
  }
  return {
    status: result.status,
    stdout: `${result.stdout}${result.stderr}`,
    calls,
    summary,
  };
}

function runLocalScript(
  root: string,
  args: string[],
  env: Record<string, string> = {}
) {
  const result = spawnSync(
    process.execPath,
    [path.join(repoRoot, "scripts/release-npm.mjs"), ...args],
    {
      cwd: root,
      encoding: "utf8",
      env: {
        PATH: process.env.PATH ?? "",
        ...(process.env.HOME ? { HOME: process.env.HOME } : {}),
        ...(process.env.COREPACK_HOME
          ? { COREPACK_HOME: process.env.COREPACK_HOME }
          : {}),
        ...env,
      },
    }
  );
  return {
    status: result.status,
    stdout: `${result.stdout}${result.stderr}`,
  };
}

const FAKE_PACKAGES = [
  { dir: "packages/cli", name: "@apicity/cli", version: "1.2.3" },
  { dir: "packages/provider/aaa", name: "@apicity/aaa", version: "1.2.3" },
  { dir: "packages/provider/bbb", name: "@apicity/bbb", version: "1.2.3" },
];

const ID_TOKEN_ROUTE: Route = {
  url: `${TOKEN_URL}&audience=npm%3Aregistry.npmjs.org`,
  status: 200,
  body: { value: ID_TOKEN },
};

const OIDC_ENV = {
  ACTIONS_ID_TOKEN_REQUEST_URL: TOKEN_URL,
  ACTIONS_ID_TOKEN_REQUEST_TOKEN: REQUEST_TOKEN,
};

function exchangeRoute(name: string, status: number, body: unknown): Route {
  return {
    method: "POST",
    url: `${REGISTRY}-/npm/v1/oidc/token/exchange/package/${name.replaceAll("/", "%2f")}`,
    status,
    body,
  };
}

function documentRoute(
  name: string,
  status: number,
  versions: string[] = []
): Route {
  return {
    url: `${REGISTRY}${name.replaceAll("/", "%2f")}`,
    status,
    body:
      status === 200
        ? { name, versions: Object.fromEntries(versions.map((v) => [v, {}])) }
        : { error: "Not found" },
  };
}

function expectNoSecrets(...texts: string[]) {
  for (const text of texts) {
    for (const secret of [
      ID_TOKEN,
      REQUEST_TOKEN,
      NPM_TOKEN_VALUE,
      LEAKY_MESSAGE_TOKEN,
      "eyJhbGciOi",
    ]) {
      expect(text).not.toContain(secret);
    }
  }
}

describe("release-npm.mjs trust", () => {
  it("writes one table, fails on any miss and prints no token", () => {
    const root = workspace(FAKE_PACKAGES);
    const run = runScript(
      root,
      ["trust"],
      {
        ...OIDC_ENV,
        MODE: "preflight",
        PACKAGES: "@apicity/aaa @apicity/bbb @apicity/ccc",
      },
      [
        ID_TOKEN_ROUTE,
        documentRoute("@apicity/aaa", 200),
        documentRoute("@apicity/bbb", 200),
        documentRoute("@apicity/ccc", 404),
        exchangeRoute("@apicity/aaa", 201, {
          token_type: "oidc",
          token: NPM_TOKEN_VALUE,
        }),
        exchangeRoute("@apicity/bbb", 401, {
          message: `OIDC token exchange error - unauthorized ${LEAKY_MESSAGE_TOKEN}`,
        }),
      ]
    );
    const tableText = readFileSync(
      path.join(root, "release-npm", "trust.json"),
      "utf8"
    );
    const written = JSON.parse(tableText);

    expect(run.status).toBe(1);
    expect(written).toMatchObject({
      schema: 1,
      mode: "preflight",
      ref: "refs/heads/stable",
      sha: SHA,
    });
    expect(written.rows).toEqual([
      {
        name: "@apicity/aaa",
        registry: 200,
        exchange: 201,
        hasVersion: null,
        detail: "",
        verdict: "ok",
      },
      {
        name: "@apicity/bbb",
        registry: 200,
        exchange: 401,
        hasVersion: null,
        detail: "OIDC token exchange error - unauthorized [redacted]",
        verdict: "no-publisher",
      },
      {
        name: "@apicity/ccc",
        registry: 404,
        exchange: null,
        hasVersion: null,
        detail: "",
        verdict: "not-on-npm",
      },
    ]);
    expect(run.stdout).toContain("::error::@apicity/bbb: no-publisher");
    expect(run.summary).toContain("| @apicity/ccc | 404 | - | not-on-npm |");
    expectNoSecrets(run.stdout, tableText, run.summary);

    // GitHub's token is asked for npm's audience with the request token; the
    // exchange carries the ID token; a package npm lacks is not exchanged.
    const tokenCalls = run.calls.filter((call) =>
      call.url.startsWith("https://token.actions.example/")
    );
    expect(tokenCalls.every((call) => call.url === ID_TOKEN_ROUTE.url)).toBe(
      true
    );
    expect(
      tokenCalls.every(
        (call) => call.authorization === `Bearer ${REQUEST_TOKEN}`
      )
    ).toBe(true);
    const exchanges = run.calls.filter((call) => call.method === "POST");
    expect(exchanges.map((call) => call.url)).toEqual([
      exchangeRoute("@apicity/aaa", 0, {}).url,
      exchangeRoute("@apicity/bbb", 0, {}).url,
    ]);
    expect(
      exchanges.every((call) => call.authorization === `Bearer ${ID_TOKEN}`)
    ).toBe(true);

    // check:npm-trust reads this very table and exits 1.
    const names = ["@apicity/aaa", "@apicity/bbb", "@apicity/ccc"];
    expect(
      classifyTrustRun({
        requested: names,
        dispatch: {
          ok: true,
          runId: "1",
          url: "https://github.com/o/r/actions/runs/1",
        },
        run: { status: "completed", conclusion: "failure" },
        table: parseTrustTable(tableText),
      }).exitCode
    ).toBe(1);
  });

  it("covers every public package by default and passes when all answer 201", () => {
    const root = workspace(FAKE_PACKAGES);
    const run = runScript(
      root,
      ["trust"],
      {
        ...OIDC_ENV,
        MODE: "publish",
        EXPECT_SHA: SHA,
        EXPECT_VERSION: "1.2.3",
      },
      [
        ID_TOKEN_ROUTE,
        documentRoute("@apicity/aaa", 200, ["1.2.2", "1.2.3"]),
        documentRoute("@apicity/bbb", 200, ["1.2.2"]),
        documentRoute("@apicity/cli", 200, ["1.2.2"]),
        exchangeRoute("@apicity/aaa", 201, { token: NPM_TOKEN_VALUE }),
        exchangeRoute("@apicity/bbb", 201, { token: NPM_TOKEN_VALUE }),
        exchangeRoute("@apicity/cli", 201, { token: NPM_TOKEN_VALUE }),
      ]
    );
    const tableText = readFileSync(
      path.join(root, "release-npm", "trust.json"),
      "utf8"
    );
    const rows = JSON.parse(tableText).rows as Array<{
      name: string;
      verdict: string;
      hasVersion: boolean;
    }>;

    expect(run.status).toBe(0);
    expect(rows.map((row) => [row.name, row.verdict, row.hasVersion])).toEqual([
      ["@apicity/aaa", "ok", true],
      ["@apicity/bbb", "ok", false],
      ["@apicity/cli", "ok", false],
    ]);
    expect(run.stdout).toContain("3 of 3 packages ok.");
    expectNoSecrets(run.stdout, tableText, run.summary);
  });

  it("reports an exchange without GitHub's ID-token variables as unproven", () => {
    const root = workspace(FAKE_PACKAGES);
    const run = runScript(
      root,
      ["trust"],
      { MODE: "preflight", PACKAGES: "@apicity/aaa" },
      [documentRoute("@apicity/aaa", 200)]
    );
    const rows = JSON.parse(
      readFileSync(path.join(root, "release-npm", "trust.json"), "utf8")
    ).rows;

    expect(run.status).toBe(1);
    expect(rows[0]).toMatchObject({ exchange: null, verdict: "unreachable" });
    expect(run.calls.some((call) => call.method === "POST")).toBe(false);
  });

  it("refuses bad inputs before any request", () => {
    const root = workspace(FAKE_PACKAGES);
    const run = runScript(root, ["trust"], {
      ...OIDC_ENV,
      MODE: "preflight",
      PACKAGES: "left-pad",
    });

    expect(run.status).toBe(1);
    expect(run.calls).toEqual([]);
  });
});

describe("release-npm.mjs assert-release", () => {
  it("passes when github.sha, git rev-parse HEAD and every version match", () => {
    const root = workspace(FAKE_PACKAGES);
    const head = initGitCommit(root);
    const run = runScript(root, ["assert-release"], {
      MODE: "publish",
      GITHUB_SHA: head,
      EXPECT_SHA: head,
      EXPECT_VERSION: "1.2.3",
    });
    expect(run.status).toBe(0);
    expect(run.stdout).toContain(`github.sha and checkout HEAD are ${head}`);
    expect(run.stdout).toContain("every public manifest is at 1.2.3");
  });

  it("refuses a wrong GITHUB_SHA", () => {
    const root = workspace(FAKE_PACKAGES);
    const head = initGitCommit(root);
    const run = runScript(root, ["assert-release"], {
      MODE: "publish",
      GITHUB_SHA: OTHER_SHA,
      EXPECT_SHA: head,
      EXPECT_VERSION: "1.2.3",
    });
    expect(run.status).toBe(1);
    expect(run.stdout).toContain(
      `::error::github.sha is "${OTHER_SHA}", not the expected ${head}`
    );
  });

  it("refuses when git rev-parse HEAD differs from expect_sha even if GITHUB_SHA matches", () => {
    const root = workspace(FAKE_PACKAGES);
    const head = initGitCommit(root);
    const fakeExpected = head === SHA ? OTHER_SHA : SHA;
    const run = runScript(root, ["assert-release"], {
      MODE: "publish",
      GITHUB_SHA: fakeExpected,
      EXPECT_SHA: fakeExpected,
      EXPECT_VERSION: "1.2.3",
    });
    expect(run.status).toBe(1);
    expect(run.stdout).toContain(
      `::error::checkout HEAD is "${head}", not the expected ${fakeExpected}`
    );
  });

  it("fails closed when the workspace is not a git checkout", () => {
    const root = workspace(FAKE_PACKAGES);
    const run = runScript(root, ["assert-release"], {
      MODE: "publish",
      GITHUB_SHA: SHA,
      EXPECT_SHA: SHA,
      EXPECT_VERSION: "1.2.3",
    });
    expect(run.status).toBe(1);
    expect(run.stdout).toContain(
      `::error::checkout HEAD is "", not the expected ${SHA}`
    );
  });

  it("refuses a wrong version", () => {
    const root = workspace(FAKE_PACKAGES);
    const head = initGitCommit(root);
    const run = runScript(root, ["assert-release"], {
      MODE: "publish",
      GITHUB_SHA: head,
      EXPECT_SHA: head,
      EXPECT_VERSION: "1.2.4",
    });
    expect(run.status).toBe(1);
    expect(run.stdout).toContain(
      '::error::@apicity/cli is at "1.2.3", not the expected 1.2.4'
    );
  });

  it("refuses a manifest left behind", () => {
    const root = workspace([
      ...FAKE_PACKAGES,
      {
        dir: "packages/provider/ccc",
        name: "@apicity/ccc",
        version: "1.2.2",
      },
    ]);
    const head = initGitCommit(root);
    const run = runScript(root, ["assert-release"], {
      MODE: "publish",
      GITHUB_SHA: head,
      EXPECT_SHA: head,
      EXPECT_VERSION: "1.2.3",
    });
    expect(run.status).toBe(1);
    expect(run.stdout).toContain("@apicity/ccc is at");
  });

  it("refuses publish without both expectations", () => {
    const run = runScript(workspace(FAKE_PACKAGES), ["assert-release"], {
      MODE: "publish",
      EXPECT_VERSION: "1.2.3",
    });
    expect(run.status).toBe(1);
    expect(run.stdout).toContain(
      "publish needs both expect_sha and expect_version"
    );
  });

  it("checks nothing in a dry-run without expectations", () => {
    const run = runScript(workspace(FAKE_PACKAGES), ["assert-release"], {
      MODE: "dry-run",
    });
    expect(run.status).toBe(0);
    expect(run.stdout).toContain("nothing to check");
  });
});

describe("release-npm.mjs pack-list", () => {
  const PACKABLE_PACKAGES: Array<{
    dir: string;
    name: string;
    version: string;
    files: Record<string, string>;
  }> = [
    {
      dir: "packages/cli",
      name: "@apicity/cli",
      version: "1.2.3",
      files: { "index.js": "export const cli = true;\n" },
    },
    {
      dir: "packages/provider/aaa",
      name: "@apicity/aaa",
      version: "1.2.3",
      files: { "dist/index.js": "export const aaa = 1;\n" },
    },
    {
      dir: "packages/provider/bbb",
      name: "@apicity/bbb",
      version: "1.2.3",
      files: { "README.md": "# bbb\n", "dist/index.js": "export {};\n" },
    },
  ];

  it("packs every public package in dry-run mode without network or OIDC", () => {
    const root = workspace(PACKABLE_PACKAGES);
    const run = runScript(root, ["pack-list"], { MODE: "dry-run" });

    expect(run.status).toBe(0);
    expect(run.calls).toEqual([]);

    const tarballsJson = JSON.parse(
      readFileSync(path.join(root, "release-npm", "tarballs.json"), "utf8")
    ) as {
      schema: number;
      sha: string;
      node: string;
      packageCount: number;
      packages: Array<{
        name: string;
        version: string;
        fileCount: number;
        bytes: number;
        files: string[];
      }>;
    };
    expect(tarballsJson.schema).toBe(1);
    expect(tarballsJson.sha).toBe(SHA);
    expect(tarballsJson.packageCount).toBe(3);
    expect(tarballsJson.packages.map((pkg) => pkg.name)).toEqual([
      "@apicity/aaa",
      "@apicity/bbb",
      "@apicity/cli",
    ]);
    for (const pkg of tarballsJson.packages) {
      expect(pkg.bytes).toBeGreaterThan(0);
      expect(pkg.fileCount).toBe(pkg.files.length);
      expect(pkg.files).toContain("package.json");
    }
    expect(
      tarballsJson.packages.find((pkg) => pkg.name === "@apicity/bbb")?.files
    ).toEqual(["README.md", "dist/index.js", "package.json"]);

    const tarballsMd = readFileSync(
      path.join(root, "release-npm", "tarballs.md"),
      "utf8"
    );
    expect(tarballsMd).toContain("#### @apicity/bbb@1.2.3");
    expect(tarballsMd).toContain("- `dist/index.js`");
    expect(run.summary).toContain("### Dry-run tarballs (3 packages,");
  });

  it("also runs locally with no MODE set and supports --out-dir", () => {
    const root = workspace(PACKABLE_PACKAGES);
    const customOut = path.join(root, "box-tarballs");
    const run = runScript(root, ["pack-list", "--out-dir", customOut], {});

    expect(run.status).toBe(0);
    expect(run.calls).toEqual([]);
    const parsed = JSON.parse(
      readFileSync(path.join(customOut, "tarballs.json"), "utf8")
    ) as { packageCount: number };
    expect(parsed.packageCount).toBe(3);
  });

  it("writes into a new temporary directory and prints its path when GITHUB_WORKSPACE and --out-dir are unset", () => {
    const root = workspace(PACKABLE_PACKAGES);
    const isolatedTmp = mkdtempSync(
      path.join(tmpdir(), "apicity-pack-list-test-tmp-")
    );
    temps.push(isolatedTmp);

    const run = runLocalScript(root, ["pack-list"], { TMPDIR: isolatedTmp });

    expect(run.status).toBe(0);
    expect(existsSync(path.join(root, "release-npm"))).toBe(false);

    const entries = readdirSync(isolatedTmp).filter((name) =>
      name.startsWith("apicity-pack-list-")
    );
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatch(/^apicity-pack-list-out-/);

    const outDir = path.join(isolatedTmp, entries[0]);
    expect(run.stdout).toContain(outDir);

    const parsed = JSON.parse(
      readFileSync(path.join(outDir, "tarballs.json"), "utf8")
    ) as { packageCount: number; packages: Array<{ name: string }> };
    expect(parsed.packageCount).toBe(3);
    expect(parsed.packages.map((pkg) => pkg.name)).toEqual([
      "@apicity/aaa",
      "@apicity/bbb",
      "@apicity/cli",
    ]);
    expect(readFileSync(path.join(outDir, "tarballs.md"), "utf8")).toContain(
      "#### @apicity/bbb@1.2.3"
    );
  });

  it("removes the temporary pack directory when a pack fails", () => {
    const root = workspace([
      PACKABLE_PACKAGES[0],
      PACKABLE_PACKAGES[1],
      {
        ...PACKABLE_PACKAGES[2],
        scripts: { prepack: 'node -e "process.exit(1)"' },
      },
    ]);
    const isolatedTmp = mkdtempSync(
      path.join(tmpdir(), "apicity-pack-list-fail-tmp-")
    );
    temps.push(isolatedTmp);

    const run = runLocalScript(root, ["pack-list"], { TMPDIR: isolatedTmp });

    expect(run.status).toBe(1);
    expect(run.stdout).toContain("::error::");
    expect(
      readdirSync(isolatedTmp).filter((name) =>
        name.startsWith("apicity-pack-list-")
      )
    ).toEqual([]);
    expect(existsSync(path.join(root, "release-npm"))).toBe(false);
  });

  it("ignores release-npm/ and pnpm-publish-summary.json in .gitignore and .prettierignore", async () => {
    const ignoredPaths = [
      "release-npm/tarballs.json",
      "release-npm/tarballs.md",
      "pnpm-publish-summary.json",
    ];
    const gitRes = spawnSync(
      "git",
      ["check-ignore", "--no-index", ...ignoredPaths],
      {
        cwd: repoRoot,
        encoding: "utf8",
      }
    );
    expect(gitRes.status).toBe(0);
    expect(gitRes.stdout.trim().split("\n")).toEqual(ignoredPaths);

    const ignorePath = path.join(repoRoot, ".prettierignore");
    for (const relPath of ignoredPaths) {
      const info = await prettier.getFileInfo(path.join(repoRoot, relPath), {
        ignorePath,
      });
      expect(info.ignored).toBe(true);
    }
  });

  it("refuses publish mode and unknown flags", () => {
    const root = workspace(PACKABLE_PACKAGES);
    expect(
      runScript(root, ["pack-list"], {
        MODE: "publish",
        EXPECT_SHA: SHA,
        EXPECT_VERSION: "1.2.3",
      }).status
    ).toBe(1);
    expect(runScript(root, ["pack-list", "--bogus"], {}).status).toBe(64);
  });
});

describe("release-npm.mjs wait and result", () => {
  const env = { MODE: "publish", EXPECT_SHA: SHA, EXPECT_VERSION: "1.2.3" };
  const visible = (name: string): Route => ({
    url: `${REGISTRY}${name.replaceAll("/", "%2f")}/1.2.3`,
    status: 200,
    body: { name, version: "1.2.3" },
  });

  it("waits for the providers without the CLI, then for the CLI alone", () => {
    const providers = runScript(
      workspace(FAKE_PACKAGES),
      ["wait", "--exclude", "@apicity/cli"],
      env,
      [visible("@apicity/aaa"), visible("@apicity/bbb")]
    );
    expect(providers.status).toBe(0);
    expect(providers.calls.map((call) => call.url)).toEqual([
      `${REGISTRY}@apicity%2faaa/1.2.3`,
      `${REGISTRY}@apicity%2fbbb/1.2.3`,
    ]);

    const cli = runScript(
      workspace(FAKE_PACKAGES),
      ["wait", "--only", "@apicity/cli"],
      env,
      [visible("@apicity/cli")]
    );
    expect(cli.status).toBe(0);
    expect(cli.calls.map((call) => call.url)).toEqual([
      `${REGISTRY}@apicity%2fcli/1.2.3`,
    ]);
  });

  it("refuses a wait it was not built for", () => {
    const run = runScript(
      workspace(FAKE_PACKAGES),
      ["wait", "--only", "@apicity/zzz"],
      env
    );
    expect(run.status).toBe(1);
    expect(run.calls).toEqual([]);
  });

  it("lists provider packages in sorted order for per-package publish", () => {
    const run = runScript(
      workspace(FAKE_PACKAGES),
      ["list", "--exclude", "@apicity/cli"],
      env
    );
    expect(run.status).toBe(0);
    expect(run.stdout.trim().split("\n")).toEqual([
      "@apicity/aaa",
      "@apicity/bbb",
    ]);
  });

  it("writes the result table from pnpm --report-summary on full publish", () => {
    const root = workspace(FAKE_PACKAGES);
    mkdirSync(path.join(root, "release-npm"));
    writeFileSync(
      path.join(root, "release-npm", "trust.json"),
      JSON.stringify({
        schema: 1,
        rows: [
          {
            name: "@apicity/aaa",
            registry: 200,
            exchange: 201,
            hasVersion: true,
          },
          {
            name: "@apicity/bbb",
            registry: 200,
            exchange: 201,
            hasVersion: false,
          },
          {
            name: "@apicity/cli",
            registry: 200,
            exchange: 201,
            hasVersion: false,
          },
        ],
      })
    );

    // Simulate pnpm --report-summary output recorded after each package.
    writeFileSync(
      path.join(root, PNPM_PUBLISH_SUMMARY_FILE),
      JSON.stringify({ publishedPackages: [] })
    );
    expect(
      runScript(
        root,
        ["record-publish", "--package", "@apicity/aaa", "--outcome", "ok"],
        env
      ).status
    ).toBe(0);

    writeFileSync(
      path.join(root, PNPM_PUBLISH_SUMMARY_FILE),
      JSON.stringify({
        publishedPackages: [{ name: "@apicity/bbb", version: "1.2.3" }],
      })
    );
    expect(
      runScript(
        root,
        ["record-publish", "--package", "@apicity/bbb", "--outcome", "ok"],
        env
      ).status
    ).toBe(0);

    writeFileSync(
      path.join(root, PNPM_PUBLISH_SUMMARY_FILE),
      JSON.stringify({
        publishedPackages: [{ name: "@apicity/cli", version: "1.2.3" }],
      })
    );
    expect(
      runScript(
        root,
        ["record-publish", "--package", "@apicity/cli", "--outcome", "ok"],
        env
      ).status
    ).toBe(0);

    const run = runScript(
      root,
      ["result"],
      {
        ...env,
        PUBLISH_PROVIDERS_OUTCOME: "success",
        WAIT_PROVIDERS_OUTCOME: "success",
        PUBLISH_CLI_OUTCOME: "success",
      },
      [visible("@apicity/bbb"), visible("@apicity/cli")]
    );
    const written = JSON.parse(
      readFileSync(path.join(root, "release-npm", "result.json"), "utf8")
    );

    expect(run.status).toBe(0);
    expect(written).toEqual({
      schema: 1,
      sha: SHA,
      version: "1.2.3",
      publishStarted: true,
      rows: [
        { name: "@apicity/aaa", status: "skipped", detail: "already on npm" },
        { name: "@apicity/bbb", status: "published", detail: "" },
        { name: "@apicity/cli", status: "published", detail: "" },
      ],
    });
    expect(run.stdout).toContain(
      "2 published, 1 skipped, 0 uploaded-not-visible, 0 upload-failed, 0 not-attempted, 0 skipped-cli"
    );
    expect(
      readFileSync(path.join(root, "release-npm", "result.md"), "utf8")
    ).toContain("| @apicity/aaa | skipped | already on npm |");
    // The skipped package is not asked about again.
    expect(run.calls.map((call) => call.url)).not.toContain(
      `${REGISTRY}@apicity%2faaa/1.2.3`
    );
  });

  it("tells the truth after a partial failure: visible, scanning, failed, not-attempted, and skipped CLI", () => {
    const partialPackages = [
      { dir: "packages/cli", name: "@apicity/cli", version: "1.2.3" },
      { dir: "packages/provider/aaa", name: "@apicity/aaa", version: "1.2.3" },
      { dir: "packages/provider/bbb", name: "@apicity/bbb", version: "1.2.3" },
      { dir: "packages/provider/ccc", name: "@apicity/ccc", version: "1.2.3" },
      { dir: "packages/provider/ddd", name: "@apicity/ddd", version: "1.2.3" },
      { dir: "packages/provider/eee", name: "@apicity/eee", version: "1.2.3" },
    ];
    const root = workspace(partialPackages);
    mkdirSync(path.join(root, "release-npm"));
    writeFileSync(
      path.join(root, "release-npm", "trust.json"),
      JSON.stringify({
        schema: 1,
        rows: [
          {
            name: "@apicity/aaa",
            registry: 200,
            exchange: 201,
            hasVersion: true,
          },
          {
            name: "@apicity/bbb",
            registry: 200,
            exchange: 201,
            hasVersion: false,
          },
          {
            name: "@apicity/ccc",
            registry: 200,
            exchange: 201,
            hasVersion: false,
          },
          {
            name: "@apicity/ddd",
            registry: 200,
            exchange: 201,
            hasVersion: false,
          },
          {
            name: "@apicity/eee",
            registry: 200,
            exchange: 201,
            hasVersion: false,
          },
          {
            name: "@apicity/cli",
            registry: 200,
            exchange: 201,
            hasVersion: false,
          },
        ],
      })
    );

    // aaa already on npm; bbb uploaded & visible; ccc uploaded & still scanning;
    // ddd failed upload (no summary); eee never attempted; cli skipped on purpose.
    writeFileSync(
      path.join(root, PNPM_PUBLISH_SUMMARY_FILE),
      JSON.stringify({ publishedPackages: [] })
    );
    expect(
      runScript(
        root,
        ["record-publish", "--package", "@apicity/aaa", "--outcome", "ok"],
        env
      ).status
    ).toBe(0);

    writeFileSync(
      path.join(root, PNPM_PUBLISH_SUMMARY_FILE),
      JSON.stringify({
        publishedPackages: [{ name: "@apicity/bbb", version: "1.2.3" }],
      })
    );
    expect(
      runScript(
        root,
        ["record-publish", "--package", "@apicity/bbb", "--outcome", "ok"],
        env
      ).status
    ).toBe(0);

    writeFileSync(
      path.join(root, PNPM_PUBLISH_SUMMARY_FILE),
      JSON.stringify({
        publishedPackages: [{ name: "@apicity/ccc", version: "1.2.3" }],
      })
    );
    expect(
      runScript(
        root,
        ["record-publish", "--package", "@apicity/ccc", "--outcome", "ok"],
        env
      ).status
    ).toBe(0);

    expect(
      runScript(
        root,
        ["record-publish", "--package", "@apicity/ddd", "--outcome", "failed"],
        env
      ).status
    ).toBe(0);

    const run = runScript(
      root,
      ["result"],
      {
        ...env,
        PUBLISH_PROVIDERS_OUTCOME: "failure",
        WAIT_PROVIDERS_OUTCOME: "skipped",
        PUBLISH_CLI_OUTCOME: "skipped",
      },
      [
        visible("@apicity/bbb"),
        { url: `${REGISTRY}@apicity%2fccc/1.2.3`, status: 404, body: {} },
      ]
    );
    const written = JSON.parse(
      readFileSync(path.join(root, "release-npm", "result.json"), "utf8")
    );

    expect(run.status).toBe(1);
    expect(written.rows).toEqual([
      { name: "@apicity/aaa", status: "skipped", detail: "already on npm" },
      { name: "@apicity/bbb", status: "published", detail: "" },
      {
        name: "@apicity/ccc",
        status: "uploaded-not-visible",
        detail: "uploaded; not yet visible on npm (still scanning or held)",
      },
      {
        name: "@apicity/ddd",
        status: "upload-failed",
        detail: "upload failed",
      },
      {
        name: "@apicity/eee",
        status: "not-attempted",
        detail: "never attempted",
      },
      {
        name: "@apicity/cli",
        status: "skipped-cli",
        detail: "skipped on purpose: providers did not complete",
      },
    ]);
    // Only uploaded packages (bbb, ccc) are checked on the registry.
    expect(run.calls.map((call) => call.url)).toEqual([
      `${REGISTRY}@apicity%2fbbb/1.2.3`,
      `${REGISTRY}@apicity%2fccc/1.2.3`,
    ]);
  });

  it("does not poll the registry when no publish step started", () => {
    const root = workspace(FAKE_PACKAGES);
    mkdirSync(path.join(root, "release-npm"));
    writeFileSync(
      path.join(root, "release-npm", "trust.json"),
      JSON.stringify({
        schema: 1,
        rows: [
          {
            name: "@apicity/aaa",
            registry: 200,
            exchange: 201,
            hasVersion: true,
          },
          {
            name: "@apicity/bbb",
            registry: 200,
            exchange: 201,
            hasVersion: false,
          },
          {
            name: "@apicity/cli",
            registry: 200,
            exchange: 201,
            hasVersion: false,
          },
        ],
      })
    );

    const run = runScript(root, ["result"], {
      ...env,
      PUBLISH_PROVIDERS_OUTCOME: "skipped",
      WAIT_PROVIDERS_OUTCOME: "skipped",
      PUBLISH_CLI_OUTCOME: "skipped",
    });
    const written = JSON.parse(
      readFileSync(path.join(root, "release-npm", "result.json"), "utf8")
    );

    expect(run.status).toBe(1);
    expect(run.calls).toEqual([]);
    expect(written.publishStarted).toBe(false);
    expect(written.rows).toEqual([
      { name: "@apicity/aaa", status: "skipped", detail: "already on npm" },
      {
        name: "@apicity/bbb",
        status: "not-attempted",
        detail: "never attempted: publish did not start",
      },
      {
        name: "@apicity/cli",
        status: "not-attempted",
        detail: "never attempted: publish did not start",
      },
    ]);
  });
});

describe("release-npm.mjs usage", () => {
  it("names its subcommands and exits 64 on an unknown one", () => {
    const run = runScript(workspace(FAKE_PACKAGES), ["publish"], {});
    expect(run.status).toBe(64);
    expect(run.stdout).toContain(
      "npm-version | inputs | assert-release | trust | pack-list | list | record-publish | wait | result"
    );
  });

  it("checks inputs on their own", () => {
    expect(
      runScript(workspace(FAKE_PACKAGES), ["inputs"], { MODE: "preflight" })
        .status
    ).toBe(0);
    expect(
      runScript(workspace(FAKE_PACKAGES), ["inputs"], { MODE: "everything" })
        .status
    ).toBe(1);
  });
});
