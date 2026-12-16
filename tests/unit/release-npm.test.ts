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
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { repoRoot } from "../../scripts/lib/provider-scope.mjs";
import {
  classifyTrustRun,
  parseTrustTable,
} from "../../scripts/lib/check-npm-trust.mjs";
import {
  CLI_PACKAGE,
  assertRelease,
  escapePackageName,
  exchangeUrl,
  idTokenRequestUrl,
  npmVersionOk,
  packumentUrl,
  readPublishablePackages,
  redact,
  renderMarkdownTable,
  selectWaitPackages,
  summarizeResult,
  validateInputs,
  versionUrl,
} from "../../scripts/lib/release-npm.mjs";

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

describe("assertRelease (publish refuses a wrong SHA or version)", () => {
  const packages = [
    { name: "@apicity/cli", version: "0.33.6" },
    { name: "@apicity/fal", version: "0.33.6" },
  ];

  it("passes when the commit and every version match", () => {
    expect(
      assertRelease({
        githubSha: SHA,
        expectSha: SHA,
        expectVersion: "0.33.6",
        packages,
      })
    ).toEqual({ ok: true, lines: [] });
  });

  it("refuses a different commit", () => {
    const result = assertRelease({
      githubSha: OTHER_SHA,
      expectSha: SHA,
      expectVersion: "0.33.6",
      packages,
    });
    expect(result.ok).toBe(false);
    expect(result.lines[0]).toContain(`not the expected ${SHA}`);
  });

  it("refuses a manifest at another version, by name", () => {
    const result = assertRelease({
      githubSha: SHA,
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

describe("summarizeResult", () => {
  it("sorts every package into published, skipped or failed", () => {
    expect(
      summarizeResult({
        snapshot: [
          { name: "@apicity/cli", hasVersion: false },
          { name: "@apicity/fal", hasVersion: true },
          { name: "@apicity/kie", hasVersion: false },
          { name: "@apicity/x", hasVersion: null },
        ],
        visible: new Set(["@apicity/cli", "@apicity/fal"]),
      })
    ).toEqual([
      { name: "@apicity/cli", status: "published", detail: "" },
      { name: "@apicity/fal", status: "skipped", detail: "already on npm" },
      {
        name: "@apicity/kie",
        status: "failed",
        detail: "not visible on npm at this version",
      },
      {
        name: "@apicity/x",
        status: "failed",
        detail: "not visible on npm at this version",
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
  packages: Array<{ dir: string; name: string; version: string }>
) {
  const root = mkdtempSync(path.join(tmpdir(), "apicity-release-npm-"));
  temps.push(root);
  mkdirSync(path.join(root, "packages", "provider"), { recursive: true });
  for (const pkg of packages) {
    mkdirSync(path.join(root, pkg.dir), { recursive: true });
    writeFileSync(
      path.join(root, pkg.dir, "package.json"),
      JSON.stringify({ name: pkg.name, version: pkg.version })
    );
  }
  writeFileSync(path.join(root, "stub-fetch.mjs"), STUB_SOURCE);
  return root;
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
  const env = { MODE: "publish", EXPECT_SHA: SHA, EXPECT_VERSION: "1.2.3" };

  it("passes on the expected commit and version", () => {
    const run = runScript(workspace(FAKE_PACKAGES), ["assert-release"], env);
    expect(run.status).toBe(0);
    expect(run.stdout).toContain("every public manifest is at 1.2.3");
  });

  it("refuses a wrong SHA", () => {
    const run = runScript(workspace(FAKE_PACKAGES), ["assert-release"], {
      ...env,
      GITHUB_SHA: OTHER_SHA,
    });
    expect(run.status).toBe(1);
    expect(run.stdout).toContain(
      `::error::github.sha is "${OTHER_SHA}", not the expected ${SHA}`
    );
  });

  it("refuses a wrong version", () => {
    const run = runScript(workspace(FAKE_PACKAGES), ["assert-release"], {
      ...env,
      EXPECT_VERSION: "1.2.4",
    });
    expect(run.status).toBe(1);
    expect(run.stdout).toContain(
      '::error::@apicity/cli is at "1.2.3", not the expected 1.2.4'
    );
  });

  it("refuses a manifest left behind", () => {
    const run = runScript(
      workspace([
        ...FAKE_PACKAGES,
        {
          dir: "packages/provider/ccc",
          name: "@apicity/ccc",
          version: "1.2.2",
        },
      ]),
      ["assert-release"],
      env
    );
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

  it("writes the result table and uploads nothing secret", () => {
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
    const run = runScript(root, ["result"], env, [
      visible("@apicity/bbb"),
      visible("@apicity/cli"),
    ]);
    const written = JSON.parse(
      readFileSync(path.join(root, "release-npm", "result.json"), "utf8")
    );

    expect(run.status).toBe(0);
    expect(written).toEqual({
      schema: 1,
      sha: SHA,
      version: "1.2.3",
      rows: [
        { name: "@apicity/aaa", status: "skipped", detail: "already on npm" },
        { name: "@apicity/bbb", status: "published", detail: "" },
        { name: "@apicity/cli", status: "published", detail: "" },
      ],
    });
    expect(run.stdout).toContain("2 published, 1 skipped, 0 failed");
    expect(
      readFileSync(path.join(root, "release-npm", "result.md"), "utf8")
    ).toContain("| @apicity/aaa | skipped | already on npm |");
    // The skipped package is not asked about again.
    expect(run.calls.map((call) => call.url)).not.toContain(
      `${REGISTRY}@apicity%2faaa/1.2.3`
    );
  });
});

describe("release-npm.mjs usage", () => {
  it("names its subcommands and exits 64 on an unknown one", () => {
    const run = runScript(workspace(FAKE_PACKAGES), ["publish"], {});
    expect(run.status).toBe(64);
    expect(run.stdout).toContain(
      "npm-version | inputs | assert-release | trust | wait | result"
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
