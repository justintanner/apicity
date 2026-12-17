/**
 * Operator npm trusted publishing scripts (npm plan ac-ekwifd, sections B, C,
 * H, and J; no-token variant; ac-m4zesi):
 *
 * - `scripts/npm-trust-setup.mjs` (bulk trusted-publisher setup + read-back)
 * - `scripts/npm-new-package.mjs` (brand-new package placeholder + trust setup)
 * - `scripts/lib/npm-trust.mjs` (shared pure logic)
 *
 * Every test uses a stubbed command runner and stubbed sleep: nothing ever
 * touches npmjs.com, gh, or the network, and nothing ever sleeps.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { repoRoot } from "../../scripts/lib/provider-scope.mjs";
import { readPublishablePackages } from "../../scripts/lib/release-npm.mjs";
import {
  EXPECTED_PERMISSIONS,
  GITHUB_ENVIRONMENT,
  OPERATOR_EXIT,
  PINNED_NPM_SPEC,
  REPO,
  REPO_URL,
  ROW_RESULT,
  TRUST_PAUSE_MS,
  WORKFLOW_FILE,
  compareTrustConfigs,
  parseTrustListJson,
  runNewPackage,
  runTrustSetup,
  validateGitHubEnvironmentPolicy,
} from "../../scripts/lib/npm-trust.mjs";

interface CallRecord {
  command: string;
  args: string[];
  options?: { cwd?: string; interactive?: boolean };
}

interface CommandResult {
  ok: boolean;
  code?: number | string;
  stdout?: string;
  stderr?: string;
  notFound?: boolean;
}

const VALID_ENV_JSON = JSON.stringify({
  name: GITHUB_ENVIRONMENT,
  deployment_branch_policy: {
    protected_branches: false,
    custom_branch_policies: true,
  },
});

const VALID_POLICIES_JSON = JSON.stringify({
  total_count: 1,
  branch_policies: [{ id: 1, name: "stable", type: "branch" }],
});

function githubTrustJson(
  overrides: Partial<{
    id: string;
    type: string;
    repository: string;
    file: string;
    environment: string | undefined;
    permissions: string[];
  }> = {}
): string {
  const obj: Record<string, unknown> = {
    id: overrides.id ?? "11111111-2222-3333-4444-555555555555",
    type: overrides.type ?? "github",
    file: overrides.file ?? WORKFLOW_FILE,
    repository: overrides.repository ?? REPO,
    permissions: overrides.permissions ?? [...EXPECTED_PERMISSIONS],
  };

  if ("environment" in overrides) {
    if (overrides.environment !== undefined) {
      obj.environment = overrides.environment;
    }
  } else {
    obj.environment = GITHUB_ENVIRONMENT;
  }

  // Matches npm@11.21.3 / npm@12.2.3 `displayResponseBody` output with leading/trailing newlines.
  return `\n${JSON.stringify(obj, null, 2)}\n\n`;
}

function isWriteCall(call: CallRecord): boolean {
  const sub = npmSubcommand(call.command, call.args);
  if (sub) {
    if (sub[0] === "trust") {
      return sub[1] !== "list";
    }
    return [
      "publish",
      "deprecate",
      "unpublish",
      "dist-tag",
      "login",
      "logout",
      "token",
      "access",
    ].includes(sub[0] ?? "");
  }
  if (call.command === "gh") {
    return call.args.some((arg) =>
      ["-X", "--method", "POST", "PUT", "PATCH", "DELETE"].includes(arg)
    );
  }
  return false;
}

/** Strip leading `npx --yes npm@11.21.3` or `npm` so stub handlers match the npm subcommand. */
function npmSubcommand(command: string, args: string[]): string[] | null {
  if (command === "npm") {
    return args;
  }
  if (command === "npx" && args[0] === "--yes" && args[1] === PINNED_NPM_SPEC) {
    return args.slice(2);
  }
  return null;
}

interface StubConfig {
  npmVersion?: string;
  whoami?: CommandResult;
  ghAuth?: CommandResult;
  ghEnv?: CommandResult;
  ghPolicies?: CommandResult;
  packagesOnNpm?: Set<string>;
  viewHandler?: (name: string, attempt: number) => CommandResult;
  trustListBefore?: Record<string, CommandResult>;
  trustListAfter?: Record<string, CommandResult>;
  trustListHandler?: (name: string, callIndex: number) => CommandResult;
  trustCreateHandler?: (name: string) => CommandResult;
  trustRevokeHandler?: (name: string, idFlag: string) => CommandResult;
  publishHandler?: (cwd: string | undefined) => CommandResult;
}

function makeStubRunner(config: StubConfig = {}) {
  const calls: CallRecord[] = [];
  const pauses: number[] = [];
  const trustListCounts = new Map<string, number>();
  const viewCounts = new Map<string, number>();
  const created = new Set<string>();
  const packagesOnNpm = new Set(config.packagesOnNpm ?? []);

  const run = async (
    command: string,
    args: string[],
    options?: { cwd?: string; interactive?: boolean }
  ): Promise<CommandResult> => {
    calls.push({ command, args: [...args], options });

    if (command === "npm" && args.length === 1 && args[0] === "--version") {
      return {
        ok: true,
        code: 0,
        stdout: `${config.npmVersion ?? "11.21.3"}\n`,
      };
    }

    if (command === "gh") {
      if (args[0] === "auth" && args[1] === "status") {
        return config.ghAuth ?? { ok: true, code: 0, stdout: "Logged in\n" };
      }
      if (
        args[0] === "api" &&
        args[1] === `repos/${REPO}/environments/${GITHUB_ENVIRONMENT}`
      ) {
        return config.ghEnv ?? { ok: true, code: 0, stdout: VALID_ENV_JSON };
      }
      if (
        args[0] === "api" &&
        args[1] ===
          `repos/${REPO}/environments/${GITHUB_ENVIRONMENT}/deployment-branch-policies`
      ) {
        return (
          config.ghPolicies ?? {
            ok: true,
            code: 0,
            stdout: VALID_POLICIES_JSON,
          }
        );
      }
      return {
        ok: false,
        code: 1,
        stderr: `unexpected gh call: ${args.join(" ")}`,
      };
    }

    const sub = npmSubcommand(command, args);
    if (!sub) {
      return { ok: false, code: 1, stderr: `unexpected command: ${command}` };
    }

    if (sub[0] === "whoami") {
      return config.whoami ?? { ok: true, code: 0, stdout: "justintanner\n" };
    }

    if (sub[0] === "view" && sub[2] === "version") {
      const pkg = sub[1]!;
      const count = (viewCounts.get(pkg) ?? 0) + 1;
      viewCounts.set(pkg, count);
      if (config.viewHandler) {
        return config.viewHandler(pkg, count);
      }
      if (packagesOnNpm.has(pkg)) {
        return { ok: true, code: 0, stdout: "0.33.6\n" };
      }
      return {
        ok: false,
        code: 1,
        stderr: `npm error code E404\nnpm error 404 Not Found - GET https://registry.npmjs.org/${pkg}`,
      };
    }

    if (sub[0] === "publish") {
      if (config.publishHandler) {
        return config.publishHandler(options?.cwd);
      }
      return { ok: true, code: 0, stdout: "+ @apicity/example@0.0.0\n" };
    }

    if (sub[0] === "trust" && sub[1] === "list") {
      const pkg = sub[2]!;
      if (sub[3] !== "--json") {
        return { ok: true, code: 0, stdout: "" };
      }
      const count = (trustListCounts.get(pkg) ?? 0) + 1;
      trustListCounts.set(pkg, count);
      if (config.trustListHandler) {
        return config.trustListHandler(pkg, count);
      }
      if (count === 1 && config.trustListBefore?.[pkg]) {
        return config.trustListBefore[pkg]!;
      }
      if (count > 1 && config.trustListAfter?.[pkg]) {
        return config.trustListAfter[pkg]!;
      }
      if (created.has(pkg)) {
        return { ok: true, code: 0, stdout: githubTrustJson() };
      }
      // npm@11.21.3 emits empty stdout when no trusted publisher is configured.
      return { ok: true, code: 0, stdout: "" };
    }

    if (sub[0] === "trust" && sub[1] === "github") {
      const pkg = sub[2]!;
      const res = config.trustCreateHandler
        ? config.trustCreateHandler(pkg)
        : { ok: true, code: 0, stdout: "" };
      if (res.ok) {
        created.add(pkg);
      }
      return res;
    }

    if (sub[0] === "trust" && sub[1] === "revoke") {
      const pkg = sub[2]!;
      const idFlag = sub[3] ?? "";
      if (config.trustRevokeHandler) {
        return config.trustRevokeHandler(pkg, idFlag);
      }
      return { ok: true, code: 0, stdout: "" };
    }

    return {
      ok: false,
      code: 1,
      stderr: `unexpected npm call: ${sub.join(" ")}`,
    };
  };

  const sleep = async (ms: number) => {
    pauses.push(ms);
  };

  return { run, sleep, calls, pauses };
}

describe("dry-run safety (no write commands without --apply)", () => {
  it("bulk dry run prints every command and sends zero write commands to the runner", async () => {
    const stub = makeStubRunner({ npmVersion: "11.21.3" });
    const result = await runTrustSetup({
      argv: ["@apicity/openai", "@apicity/cli"],
      repoRoot,
      run: stub.run,
      sleep: stub.sleep,
    });

    expect(result.exitCode).toBe(OPERATOR_EXIT.OK);
    expect(result.dryRun).toBe(true);
    expect(stub.calls.filter(isWriteCall)).toEqual([]);
    expect(stub.calls).toEqual([
      { command: "npm", args: ["--version"], options: undefined },
    ]);
    expect(stub.pauses).toEqual([]);

    const out = result.lines.join("\n");
    expect(out).toContain("DRY RUN");
    expect(out).toContain("npm whoami");
    expect(out).toContain(
      `gh api repos/${REPO}/environments/${GITHUB_ENVIRONMENT}`
    );
    expect(out).toContain(
      `npm trust github @apicity/openai --repo ${REPO} --file ${WORKFLOW_FILE} --env ${GITHUB_ENVIRONMENT} --allow-publish --allow-stage-publish --yes`
    );
    expect(out).toContain(
      `npm trust github @apicity/cli --repo ${REPO} --file ${WORKFLOW_FILE} --env ${GITHUB_ENVIRONMENT} --allow-publish --allow-stage-publish --yes`
    );
    expect(out).toContain("npm trust list @apicity/openai --json");
    expect(out).toContain("npm trust list @apicity/cli --json");
  });

  it("bulk dry run with --replace still sends zero write commands to the runner", async () => {
    const stub = makeStubRunner({ npmVersion: "11.21.3" });
    const result = await runTrustSetup({
      argv: ["--replace", "@apicity/openai"],
      repoRoot,
      run: stub.run,
      sleep: stub.sleep,
    });

    expect(result.exitCode).toBe(OPERATOR_EXIT.OK);
    expect(stub.calls.filter(isWriteCall)).toEqual([]);
    expect(result.lines.join("\n")).toContain(
      "npm trust revoke @apicity/openai --id=<id>"
    );
  });

  it("new-package dry run prints every command and sends zero write commands to the runner", async () => {
    const stub = makeStubRunner({ npmVersion: "11.21.3" });
    const result = await runNewPackage({
      argv: ["@apicity/brand-new"],
      repoRoot,
      run: stub.run,
      sleep: stub.sleep,
    });

    expect(result.exitCode).toBe(OPERATOR_EXIT.OK);
    expect(result.dryRun).toBe(true);
    expect(stub.calls.filter(isWriteCall)).toEqual([]);
    expect(stub.calls).toEqual([
      { command: "npm", args: ["--version"], options: undefined },
    ]);
    expect(stub.pauses).toEqual([]);

    const out = result.lines.join("\n");
    expect(out).toContain("DRY RUN");
    expect(out).toContain("npm publish --access public");
    expect(out).toContain("npm view @apicity/brand-new version");
    expect(out).toContain(
      `npm trust github @apicity/brand-new --repo ${REPO} --file ${WORKFLOW_FILE} --env ${GITHUB_ENVIRONMENT} --allow-publish --allow-stage-publish --yes`
    );
    expect(out).toContain("npm trust list @apicity/brand-new --json");
  });

  it("new-package dry run with --replace still sends zero write commands to the runner", async () => {
    const stub = makeStubRunner({ npmVersion: "11.21.3" });
    const result = await runNewPackage({
      argv: ["--replace", "@apicity/brand-new"],
      repoRoot,
      run: stub.run,
      sleep: stub.sleep,
    });

    expect(result.exitCode).toBe(OPERATOR_EXIT.OK);
    expect(stub.calls.filter(isWriteCall)).toEqual([]);
    expect(result.lines.join("\n")).toContain(
      "npm trust revoke @apicity/brand-new --id=<id>"
    );
  });
});

describe("npm-trust-setup bulk workflow", () => {
  it("sends exact documented npm trust github command once per package in order with 2s pause between calls", async () => {
    const names = ["@apicity/agnes", "@apicity/cli", "@apicity/openai"];
    const stub = makeStubRunner({
      npmVersion: "11.21.3",
      packagesOnNpm: new Set(names),
    });

    const result = await runTrustSetup({
      argv: ["--apply", ...names],
      repoRoot,
      run: stub.run,
      sleep: stub.sleep,
    });

    expect(result.exitCode).toBe(OPERATOR_EXIT.OK);
    expect(result.rows).toEqual(
      names.map((name) => ({ name, result: ROW_RESULT.SET, detail: "" }))
    );

    const trustCreates = stub.calls.filter(
      (c) =>
        c.command === "npm" && c.args[0] === "trust" && c.args[1] === "github"
    );
    expect(trustCreates).toEqual(
      names.map((name) => ({
        command: "npm",
        args: [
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
        ],
        options: { interactive: true },
      }))
    );

    expect(stub.pauses).toEqual([
      TRUST_PAUSE_MS,
      TRUST_PAUSE_MS,
      TRUST_PAUSE_MS,
    ]);

    // Verify read-back happened after the write loop (last 3 calls are trust list in order).
    const lastThree = stub.calls.slice(-3);
    expect(lastThree).toEqual(
      names.map((name) => ({
        command: "npm",
        args: ["trust", "list", name, "--json"],
        options: undefined,
      }))
    );

    const out = result.lines.join("\n");
    expect(out).toContain("48 hours");
    expect(out).toContain("reply done to the mayor");
  });

  it("discovers every publishable workspace package including @apicity/cli when no package args are given", async () => {
    const workspaceNames = readPublishablePackages(repoRoot).map(
      (pkg) => pkg.name
    );
    expect(workspaceNames).toContain("@apicity/cli");
    expect(workspaceNames.length).toBeGreaterThan(30);

    const stub = makeStubRunner({ npmVersion: "11.21.3" });
    const result = await runTrustSetup({
      argv: [],
      repoRoot,
      run: stub.run,
      sleep: stub.sleep,
    });

    expect(result.exitCode).toBe(OPERATOR_EXIT.OK);
    const out = result.lines.join("\n");
    for (const name of workspaceNames) {
      expect(out).toContain(`npm trust github ${name} --repo ${REPO}`);
    }
  });

  it("read-back differing in repository gives 'differs' and non-zero exit", async () => {
    const stub = makeStubRunner({
      packagesOnNpm: new Set(["@apicity/openai"]),
      trustListAfter: {
        "@apicity/openai": {
          ok: true,
          stdout: githubTrustJson({ repository: "someone-else/apicity" }),
        },
      },
    });

    const result = await runTrustSetup({
      argv: ["--apply", "@apicity/openai"],
      repoRoot,
      run: stub.run,
      sleep: stub.sleep,
    });

    expect(result.exitCode).toBe(OPERATOR_EXIT.FAILED);
    expect(result.rows[0]?.result).toBe(ROW_RESULT.DIFFERS);
    expect(result.rows[0]?.detail).toContain("repository");
  });

  it("read-back differing in workflow file gives 'differs' and non-zero exit", async () => {
    const stub = makeStubRunner({
      packagesOnNpm: new Set(["@apicity/openai"]),
      trustListAfter: {
        "@apicity/openai": {
          ok: true,
          stdout: githubTrustJson({ file: "ci.yml" }),
        },
      },
    });

    const result = await runTrustSetup({
      argv: ["--apply", "@apicity/openai"],
      repoRoot,
      run: stub.run,
      sleep: stub.sleep,
    });

    expect(result.exitCode).toBe(OPERATOR_EXIT.FAILED);
    expect(result.rows[0]?.result).toBe(ROW_RESULT.DIFFERS);
    expect(result.rows[0]?.detail).toContain("file");
  });

  it("read-back differing in environment gives 'differs' and non-zero exit", async () => {
    for (const badEnv of ["production", undefined] as const) {
      const stub = makeStubRunner({
        packagesOnNpm: new Set(["@apicity/openai"]),
        trustListAfter: {
          "@apicity/openai": {
            ok: true,
            stdout: githubTrustJson({ environment: badEnv }),
          },
        },
      });

      const result = await runTrustSetup({
        argv: ["--apply", "@apicity/openai"],
        repoRoot,
        run: stub.run,
        sleep: stub.sleep,
      });

      expect(result.exitCode).toBe(OPERATOR_EXIT.FAILED);
      expect(result.rows[0]?.result).toBe(ROW_RESULT.DIFFERS);
      expect(result.rows[0]?.detail).toContain("environment");
    }
  });

  it("read-back missing allow-publish (createPackage) permission gives 'differs' and non-zero exit", async () => {
    const stub = makeStubRunner({
      packagesOnNpm: new Set(["@apicity/openai"]),
      trustListAfter: {
        "@apicity/openai": {
          ok: true,
          stdout: githubTrustJson({ permissions: ["createStagedPackage"] }),
        },
      },
    });

    const result = await runTrustSetup({
      argv: ["--apply", "@apicity/openai"],
      repoRoot,
      run: stub.run,
      sleep: stub.sleep,
    });

    expect(result.exitCode).toBe(OPERATOR_EXIT.FAILED);
    expect(result.rows[0]?.result).toBe(ROW_RESULT.DIFFERS);
    expect(result.rows[0]?.detail).toContain("permissions");
  });

  it("read-back missing allow-stage-publish (createStagedPackage) permission gives 'differs' and non-zero exit", async () => {
    const stub = makeStubRunner({
      packagesOnNpm: new Set(["@apicity/openai"]),
      trustListAfter: {
        "@apicity/openai": {
          ok: true,
          stdout: githubTrustJson({ permissions: ["createPackage"] }),
        },
      },
    });

    const result = await runTrustSetup({
      argv: ["--apply", "@apicity/openai"],
      repoRoot,
      run: stub.run,
      sleep: stub.sleep,
    });

    expect(result.exitCode).toBe(OPERATOR_EXIT.FAILED);
    expect(result.rows[0]?.result).toBe(ROW_RESULT.DIFFERS);
    expect(result.rows[0]?.detail).toContain("permissions");
  });

  it("read-back with extra unexpected permission (manageDistTags) gives 'differs' and non-zero exit", async () => {
    const stub = makeStubRunner({
      packagesOnNpm: new Set(["@apicity/openai"]),
      trustListAfter: {
        "@apicity/openai": {
          ok: true,
          stdout: githubTrustJson({
            permissions: [
              "createPackage",
              "createStagedPackage",
              "manageDistTags",
            ],
          }),
        },
      },
    });

    const result = await runTrustSetup({
      argv: ["--apply", "@apicity/openai"],
      repoRoot,
      run: stub.run,
      sleep: stub.sleep,
    });

    expect(result.exitCode).toBe(OPERATOR_EXIT.FAILED);
    expect(result.rows[0]?.result).toBe(ROW_RESULT.DIFFERS);
    expect(result.rows[0]?.detail).toContain("permissions");
  });

  it("read-back with unreadable output fails closed with 'unreadable' and non-zero exit", async () => {
    const badOutputs = [
      "not json at all",
      "{ truncated",
      "null",
      "42",
      JSON.stringify({ id: "1", type: "github", repository: REPO }), // missing file & permissions
      JSON.stringify({
        // raw registry OpenAPI shape (nested claims) instead of npm CLI flattened shape
        id: "1",
        type: "github",
        claims: {
          repository: REPO,
          workflow_ref: { file: WORKFLOW_FILE },
          environment: GITHUB_ENVIRONMENT,
        },
        permissions: [...EXPECTED_PERMISSIONS],
      }),
      `${githubTrustJson()} trailing-garbage`,
      JSON.stringify({
        id: "1",
        type: "unknown-provider",
        permissions: [...EXPECTED_PERMISSIONS],
      }),
    ];

    for (const badOutput of badOutputs) {
      const stub = makeStubRunner({
        packagesOnNpm: new Set(["@apicity/openai"]),
        trustListAfter: {
          "@apicity/openai": { ok: true, stdout: badOutput },
        },
      });

      const result = await runTrustSetup({
        argv: ["--apply", "@apicity/openai"],
        repoRoot,
        run: stub.run,
        sleep: stub.sleep,
      });

      expect(result.exitCode).toBe(OPERATOR_EXIT.FAILED);
      expect(result.rows[0]?.result).toBe(ROW_RESULT.UNREADABLE);
    }
  });

  it("package not on npm gets 'not on npm', zero trust calls, and non-zero exit", async () => {
    const stub = makeStubRunner({
      packagesOnNpm: new Set(["@apicity/openai"]),
    });

    const result = await runTrustSetup({
      argv: ["--apply", "@apicity/openai", "@apicity/missing-pkg"],
      repoRoot,
      run: stub.run,
      sleep: stub.sleep,
    });

    expect(result.exitCode).toBe(OPERATOR_EXIT.FAILED);
    expect(result.rows).toEqual([
      { name: "@apicity/openai", result: ROW_RESULT.SET, detail: "" },
      {
        name: "@apicity/missing-pkg",
        result: ROW_RESULT.NOT_ON_NPM,
        detail: "package is not on npm",
      },
    ]);

    const missingTrustCalls = stub.calls.filter(
      (c) => c.args.includes("@apicity/missing-pkg") && c.args.includes("trust")
    );
    expect(missingTrustCalls).toEqual([]);
  });

  it("npm older than 11.15.0 switches every npm call to npx --yes npm@11.21.3 and announces it", async () => {
    for (const oldVersion of ["10.9.9", "11.14.9", "11.15.0-rc.1"]) {
      const stub = makeStubRunner({
        npmVersion: oldVersion,
        packagesOnNpm: new Set(["@apicity/openai"]),
      });

      const result = await runTrustSetup({
        argv: ["--apply", "@apicity/openai"],
        repoRoot,
        run: stub.run,
        sleep: stub.sleep,
      });

      expect(result.exitCode).toBe(OPERATOR_EXIT.OK);
      expect(result.lines.join("\n")).toContain(`npx --yes ${PINNED_NPM_SPEC}`);

      const postVersionCalls = stub.calls
        .slice(1)
        .filter((c) => c.command !== "gh");
      expect(postVersionCalls.length).toBeGreaterThan(0);
      for (const call of postVersionCalls) {
        expect(call.command).toBe("npx");
        expect(call.args.slice(0, 2)).toEqual(["--yes", PINNED_NPM_SPEC]);
      }
    }
  });

  it("npm whoami failing stops before the first write with 'run npm login first'", async () => {
    const stub = makeStubRunner({
      whoami: { ok: false, code: 1, stderr: "npm error code ENEEDAUTH" },
      packagesOnNpm: new Set(["@apicity/openai"]),
    });

    const result = await runTrustSetup({
      argv: ["--apply", "@apicity/openai"],
      repoRoot,
      run: stub.run,
      sleep: stub.sleep,
    });

    expect(result.exitCode).toBe(OPERATOR_EXIT.PRECONDITION);
    expect(result.lines.join("\n")).toContain("run npm login first");
    expect(stub.calls.filter(isWriteCall)).toEqual([]);
  });

  it("matching stored configuration reports 'already set' with no write and exits 0", async () => {
    const stub = makeStubRunner({
      packagesOnNpm: new Set(["@apicity/openai"]),
      trustListBefore: {
        "@apicity/openai": { ok: true, stdout: githubTrustJson() },
      },
      trustListAfter: {
        "@apicity/openai": { ok: true, stdout: githubTrustJson() },
      },
    });

    const result = await runTrustSetup({
      argv: ["--apply", "@apicity/openai"],
      repoRoot,
      run: stub.run,
      sleep: stub.sleep,
    });

    expect(result.exitCode).toBe(OPERATOR_EXIT.OK);
    expect(result.rows).toEqual([
      { name: "@apicity/openai", result: ROW_RESULT.ALREADY_SET, detail: "" },
    ]);
    expect(stub.calls.filter(isWriteCall)).toEqual([]);
    expect(stub.pauses).toEqual([]);
    expect(result.lines.join("\n")).not.toContain("reply done to the mayor");
  });

  it("different stored configuration is never overwritten or revoked without --replace", async () => {
    const differingJson = githubTrustJson({ file: "other.yml" });
    const stub = makeStubRunner({
      packagesOnNpm: new Set(["@apicity/openai"]),
      trustListBefore: {
        "@apicity/openai": { ok: true, stdout: differingJson },
      },
      trustListAfter: {
        "@apicity/openai": { ok: true, stdout: differingJson },
      },
    });

    const result = await runTrustSetup({
      argv: ["--apply", "@apicity/openai"],
      repoRoot,
      run: stub.run,
      sleep: stub.sleep,
    });

    expect(result.exitCode).toBe(OPERATOR_EXIT.FAILED);
    expect(result.rows[0]?.result).toBe(ROW_RESULT.DIFFERS);
    expect(stub.calls.filter(isWriteCall)).toEqual([]);
  });

  it("different stored configuration with multiple concatenated JSON objects is detected as 'differs' and not overwritten", async () => {
    const twoConfigs = `${githubTrustJson({ id: "id-1" })}\n${githubTrustJson({
      id: "id-2",
      file: "other.yml",
    })}`;
    const stub = makeStubRunner({
      packagesOnNpm: new Set(["@apicity/openai"]),
      trustListBefore: {
        "@apicity/openai": { ok: true, stdout: twoConfigs },
      },
      trustListAfter: {
        "@apicity/openai": { ok: true, stdout: twoConfigs },
      },
    });

    const result = await runTrustSetup({
      argv: ["--apply", "@apicity/openai"],
      repoRoot,
      run: stub.run,
      sleep: stub.sleep,
    });

    expect(result.exitCode).toBe(OPERATOR_EXIT.FAILED);
    expect(result.rows[0]?.result).toBe(ROW_RESULT.DIFFERS);
    expect(result.rows[0]?.detail).toContain("found 2");
    expect(stub.calls.filter(isWriteCall)).toEqual([]);
  });

  it("explicit --replace with --apply revokes differing publisher and creates the expected one", async () => {
    const stub = makeStubRunner({
      packagesOnNpm: new Set(["@apicity/openai"]),
      trustListBefore: {
        "@apicity/openai": {
          ok: true,
          stdout: githubTrustJson({ id: "old-id-123", file: "wrong.yml" }),
        },
      },
    });

    const result = await runTrustSetup({
      argv: ["--apply", "--replace", "@apicity/openai"],
      repoRoot,
      run: stub.run,
      sleep: stub.sleep,
    });

    expect(result.exitCode).toBe(OPERATOR_EXIT.OK);
    expect(result.rows).toEqual([
      { name: "@apicity/openai", result: ROW_RESULT.SET, detail: "" },
    ]);
    expect(
      stub.calls.some(
        (c) =>
          c.command === "npm" &&
          c.args.join(" ") === "trust revoke @apicity/openai --id=old-id-123"
      )
    ).toBe(true);
  });

  it("missing GitHub environment refuses --apply before any write (even with --environment-checked)", async () => {
    const stub = makeStubRunner({
      ghEnv: { ok: false, code: 1, stderr: "gh: Not Found (HTTP 404)" },
      packagesOnNpm: new Set(["@apicity/openai"]),
    });

    const result = await runTrustSetup({
      argv: ["--apply", "--environment-checked", "@apicity/openai"],
      repoRoot,
      run: stub.run,
      sleep: stub.sleep,
    });

    expect(result.exitCode).toBe(OPERATOR_EXIT.PRECONDITION);
    expect(result.lines.join("\n")).toContain("missing or unreadable");
    expect(stub.calls.filter(isWriteCall)).toEqual([]);
  });

  it("wrong GitHub environment branch policy refuses --apply before any write", async () => {
    const badPolicyCases: Array<{
      label: string;
      envJson: string;
      policiesJson: string;
    }> = [
      {
        label: "protected_branches true",
        envJson: JSON.stringify({
          deployment_branch_policy: {
            protected_branches: true,
            custom_branch_policies: false,
          },
        }),
        policiesJson: VALID_POLICIES_JSON,
      },
      {
        label: "null deployment_branch_policy (all branches)",
        envJson: JSON.stringify({ deployment_branch_policy: null }),
        policiesJson: VALID_POLICIES_JSON,
      },
      {
        label: "main instead of stable",
        envJson: VALID_ENV_JSON,
        policiesJson: JSON.stringify({
          total_count: 1,
          branch_policies: [{ id: 1, name: "main", type: "branch" }],
        }),
      },
      {
        label: "stable plus main",
        envJson: VALID_ENV_JSON,
        policiesJson: JSON.stringify({
          total_count: 2,
          branch_policies: [
            { id: 1, name: "stable", type: "branch" },
            { id: 2, name: "main", type: "branch" },
          ],
        }),
      },
      {
        label: "tag named stable instead of branch",
        envJson: VALID_ENV_JSON,
        policiesJson: JSON.stringify({
          total_count: 1,
          branch_policies: [{ id: 1, name: "stable", type: "tag" }],
        }),
      },
      {
        label: "total_count > 1 (paginated extra rule)",
        envJson: VALID_ENV_JSON,
        policiesJson: JSON.stringify({
          total_count: 2,
          branch_policies: [{ id: 1, name: "stable", type: "branch" }],
        }),
      },
    ];

    for (const testCase of badPolicyCases) {
      const stub = makeStubRunner({
        ghEnv: { ok: true, stdout: testCase.envJson },
        ghPolicies: { ok: true, stdout: testCase.policiesJson },
        packagesOnNpm: new Set(["@apicity/openai"]),
      });

      const result = await runTrustSetup({
        argv: ["--apply", "@apicity/openai"],
        repoRoot,
        run: stub.run,
        sleep: stub.sleep,
      });

      expect(result.exitCode, testCase.label).toBe(OPERATOR_EXIT.PRECONDITION);
      expect(stub.calls.filter(isWriteCall), testCase.label).toEqual([]);
    }
  });

  it("gh unavailable refuses --apply without --environment-checked and prints checklist, but allows --environment-checked", async () => {
    const stubRefused = makeStubRunner({
      ghAuth: {
        ok: false,
        code: "ENOENT",
        notFound: true,
        stderr: "gh not found",
      },
      packagesOnNpm: new Set(["@apicity/openai"]),
    });

    const refused = await runTrustSetup({
      argv: ["--apply", "@apicity/openai"],
      repoRoot,
      run: stubRefused.run,
      sleep: stubRefused.sleep,
    });

    expect(refused.exitCode).toBe(OPERATOR_EXIT.PRECONDITION);
    const refusedOut = refused.lines.join("\n");
    expect(refusedOut).toContain("settings/environments");
    expect(refusedOut).toContain("Selected branches and tags");
    expect(refusedOut).toContain("stable");
    expect(refusedOut).toContain("--environment-checked");
    expect(stubRefused.calls.filter(isWriteCall)).toEqual([]);

    const stubAllowed = makeStubRunner({
      ghAuth: {
        ok: false,
        code: "ENOENT",
        notFound: true,
        stderr: "gh not found",
      },
      packagesOnNpm: new Set(["@apicity/openai"]),
    });

    const allowed = await runTrustSetup({
      argv: ["--apply", "--environment-checked", "@apicity/openai"],
      repoRoot,
      run: stubAllowed.run,
      sleep: stubAllowed.sleep,
    });

    expect(allowed.exitCode).toBe(OPERATOR_EXIT.OK);
    expect(allowed.rows).toEqual([
      { name: "@apicity/openai", result: ROW_RESULT.SET, detail: "" },
    ]);
  });

  it("retries npm trust list interactively once on EOTP when a TTY is available", async () => {
    let listAttempts = 0;
    const stub = makeStubRunner({
      packagesOnNpm: new Set(["@apicity/openai"]),
      trustListHandler: (_pkg, callIndex) => {
        listAttempts += 1;
        if (callIndex === 1) {
          return {
            ok: false,
            code: 1,
            stderr:
              "npm error code EOTP\nnpm error This operation requires a one-time password.",
          };
        }
        if (callIndex === 2) {
          return { ok: true, code: 0, stdout: "" };
        }
        return { ok: true, code: 0, stdout: githubTrustJson() };
      },
    });

    const result = await runTrustSetup({
      argv: ["--apply", "@apicity/openai"],
      repoRoot,
      run: stub.run,
      sleep: stub.sleep,
      interactiveTty: true,
    });

    expect(result.exitCode).toBe(OPERATOR_EXIT.OK);
    expect(listAttempts).toBe(3);
    expect(
      stub.calls.some(
        (c) =>
          c.command === "npm" &&
          c.args.join(" ") === "trust list @apicity/openai" &&
          c.options?.interactive === true
      )
    ).toBe(true);
  });
});

describe("npm-new-package workflow (no-token variant)", () => {
  it("refuses bad package names and missing or extra arguments with exit 64", async () => {
    const badArgvs = [
      [],
      ["@apicity/a", "@apicity/b"],
      ["openai"],
      ["@other/openai"],
      ["@apicity/OpenAI"],
      ["@apicity/foo_bar"],
      ["@apicity/foo.bar"],
      ["@apicity/foo/bar"],
      ["@apicity/-foo"],
      ["@apicity/"],
      ["--unknown", "@apicity/foo"],
    ];

    for (const argv of badArgvs) {
      const stub = makeStubRunner();
      const result = await runNewPackage({
        argv,
        repoRoot,
        run: stub.run,
        sleep: stub.sleep,
      });

      expect(result.exitCode, JSON.stringify(argv)).toBe(OPERATOR_EXIT.USAGE);
      expect(stub.calls).toEqual([]);
    }
  });

  it("skips npm publish when package is already on npm and configures trusted publisher", async () => {
    const stub = makeStubRunner({
      packagesOnNpm: new Set(["@apicity/already-there"]),
    });

    const result = await runNewPackage({
      argv: ["--apply", "@apicity/already-there"],
      repoRoot,
      run: stub.run,
      sleep: stub.sleep,
    });

    expect(result.exitCode).toBe(OPERATOR_EXIT.OK);
    expect(result.rows).toEqual([
      { name: "@apicity/already-there", result: ROW_RESULT.SET, detail: "" },
    ]);
    expect(stub.calls.some((c) => c.args.includes("publish"))).toBe(false);
    expect(
      stub.calls.some(
        (c) =>
          c.command === "npm" &&
          c.args.join(" ") ===
            `trust github @apicity/already-there --repo ${REPO} --file ${WORKFLOW_FILE} --env ${GITHUB_ENVIRONMENT} --allow-publish --allow-stage-publish --yes`
      )
    ).toBe(true);
    expect(result.lines.join("\n")).toContain("skipping placeholder publish");
  });

  it("builds exact 3-file placeholder with minimal manifest, publishes, waits for npm view, configures trust, reads back, and cleans up", async () => {
    let capturedCwd: string | undefined;
    let capturedFiles: string[] = [];
    let capturedManifest: Record<string, unknown> = {};
    let capturedReadme = "";
    let capturedLicense = "";
    let published = false;
    let postPublishViews = 0;

    const stub = makeStubRunner({
      npmVersion: "11.21.3",
      viewHandler: (_pkg, _attempt) => {
        if (!published) {
          return { ok: false, code: 1, stderr: "npm error code E404" };
        }
        postPublishViews += 1;
        // Simulate brief registry propagation delay: first 2 polls 404, 3rd answers 0.0.0.
        if (postPublishViews < 3) {
          return { ok: false, code: 1, stderr: "npm error code E404" };
        }
        return { ok: true, code: 0, stdout: "0.0.0\n" };
      },
      publishHandler: (cwd) => {
        capturedCwd = cwd;
        expect(cwd).toBeTruthy();
        capturedFiles = readdirSync(cwd!).sort();
        capturedManifest = JSON.parse(
          readFileSync(path.join(cwd!, "package.json"), "utf8")
        );
        capturedReadme = readFileSync(path.join(cwd!, "README.md"), "utf8");
        capturedLicense = readFileSync(path.join(cwd!, "LICENSE"), "utf8");
        published = true;
        return { ok: true, code: 0, stdout: "+ @apicity/brand-new@0.0.0\n" };
      },
    });

    const result = await runNewPackage({
      argv: ["--apply", "@apicity/brand-new"],
      repoRoot,
      run: stub.run,
      sleep: stub.sleep,
      visibilityPollMs: 5_000,
      visibilityMaxAttempts: 5,
    });

    expect(result.exitCode).toBe(OPERATOR_EXIT.OK);
    expect(result.rows).toEqual([
      { name: "@apicity/brand-new", result: ROW_RESULT.SET, detail: "" },
    ]);

    // Placeholder directory held exactly package.json, README.md, LICENSE and was cleaned up.
    expect(capturedFiles).toEqual(["LICENSE", "README.md", "package.json"]);
    expect(existsSync(capturedCwd!)).toBe(false);
    expect(capturedLicense).toBe(
      readFileSync(path.join(repoRoot, "LICENSE"), "utf8")
    );

    // README has exactly two lines explaining placeholder + next release.
    const readmeLines = capturedReadme.trim().split("\n");
    expect(readmeLines).toHaveLength(2);
    expect(capturedReadme.toLowerCase()).toContain("placeholder");
    expect(capturedReadme.toLowerCase()).toContain("next release");

    // Manifest invariants: exact fields, no scripts, dependencies, bin, or main.
    expect(capturedManifest).toEqual({
      name: "@apicity/brand-new",
      version: "0.0.0",
      description:
        "Placeholder package for @apicity/brand-new to initialize npm trusted publishing.",
      license: "MIT",
      repository: {
        type: "git",
        url: REPO_URL,
      },
      publishConfig: {
        access: "public",
      },
    });
    expect("scripts" in capturedManifest).toBe(false);
    expect("dependencies" in capturedManifest).toBe(false);
    expect("devDependencies" in capturedManifest).toBe(false);
    expect("bin" in capturedManifest).toBe(false);
    expect("main" in capturedManifest).toBe(false);

    // Documented publish and trust commands were issued.
    const publishCall = stub.calls.find(
      (c) => c.command === "npm" && c.args[0] === "publish"
    );
    expect(publishCall).toEqual({
      command: "npm",
      args: ["publish", "--access", "public"],
      options: { cwd: capturedCwd, interactive: true },
    });

    const trustCall = stub.calls.find(
      (c) =>
        c.command === "npm" && c.args[0] === "trust" && c.args[1] === "github"
    );
    expect(trustCall).toEqual({
      command: "npm",
      args: [
        "trust",
        "github",
        "@apicity/brand-new",
        "--repo",
        REPO,
        "--file",
        WORKFLOW_FILE,
        "--env",
        GITHUB_ENVIRONMENT,
        "--allow-publish",
        "--allow-stage-publish",
        "--yes",
      ],
      options: { interactive: true },
    });

    // Waited between visibility polls (2 polls * 5000ms) + 2000ms after trust github.
    expect(stub.pauses).toEqual([5_000, 5_000, TRUST_PAUSE_MS]);

    // Closing lines name 48-hour rule and that the provider PR can merge now.
    const out = result.lines.join("\n");
    expect(out).toContain("48 hours");
    expect(out).toContain("pull request can merge now");
  });

  it("new-package switches publish and trust calls to npx --yes npm@11.21.3 when installed npm is older than 11.15.0", async () => {
    let published = false;
    const stub = makeStubRunner({
      npmVersion: "10.9.9",
      viewHandler: () =>
        published
          ? { ok: true, code: 0, stdout: "0.0.0\n" }
          : { ok: false, code: 1, stderr: "npm error code E404" },
      publishHandler: () => {
        published = true;
        return { ok: true, code: 0, stdout: "" };
      },
    });

    const result = await runNewPackage({
      argv: ["--apply", "@apicity/brand-new"],
      repoRoot,
      run: stub.run,
      sleep: stub.sleep,
    });

    expect(result.exitCode).toBe(OPERATOR_EXIT.OK);
    expect(
      stub.calls.some(
        (c) =>
          c.command === "npx" &&
          c.args.join(" ") ===
            `--yes ${PINNED_NPM_SPEC} publish --access public`
      )
    ).toBe(true);
    expect(
      stub.calls.some(
        (c) =>
          c.command === "npx" &&
          c.args.join(" ") ===
            `--yes ${PINNED_NPM_SPEC} trust github @apicity/brand-new --repo ${REPO} --file ${WORKFLOW_FILE} --env ${GITHUB_ENVIRONMENT} --allow-publish --allow-stage-publish --yes`
      )
    ).toBe(true);
  });

  it("new-package applies the same read-back mismatch and unreadable rules as the bulk script", async () => {
    const mismatchStub = makeStubRunner({
      packagesOnNpm: new Set(["@apicity/brand-new"]),
      trustListAfter: {
        "@apicity/brand-new": {
          ok: true,
          stdout: githubTrustJson({ environment: "wrong-env" }),
        },
      },
    });

    const mismatch = await runNewPackage({
      argv: ["--apply", "@apicity/brand-new"],
      repoRoot,
      run: mismatchStub.run,
      sleep: mismatchStub.sleep,
    });

    expect(mismatch.exitCode).toBe(OPERATOR_EXIT.FAILED);
    expect(mismatch.rows[0]?.result).toBe(ROW_RESULT.DIFFERS);

    const unreadableStub = makeStubRunner({
      packagesOnNpm: new Set(["@apicity/brand-new"]),
      trustListAfter: {
        "@apicity/brand-new": { ok: true, stdout: "corrupt-output" },
      },
    });

    const unreadable = await runNewPackage({
      argv: ["--apply", "@apicity/brand-new"],
      repoRoot,
      run: unreadableStub.run,
      sleep: unreadableStub.sleep,
    });

    expect(unreadable.exitCode).toBe(OPERATOR_EXIT.FAILED);
    expect(unreadable.rows[0]?.result).toBe(ROW_RESULT.UNREADABLE);
  });

  it("new-package refuses --apply before publishing if npm whoami or GitHub environment fails", async () => {
    const noLogin = makeStubRunner({
      whoami: { ok: false, code: 1, stderr: "ENEEDAUTH" },
    });
    const loginRes = await runNewPackage({
      argv: ["--apply", "@apicity/brand-new"],
      repoRoot,
      run: noLogin.run,
      sleep: noLogin.sleep,
    });
    expect(loginRes.exitCode).toBe(OPERATOR_EXIT.PRECONDITION);
    expect(noLogin.calls.filter(isWriteCall)).toEqual([]);

    const badEnv = makeStubRunner({
      ghEnv: { ok: false, code: 1, stderr: "404 Not Found" },
    });
    const envRes = await runNewPackage({
      argv: ["--apply", "@apicity/brand-new"],
      repoRoot,
      run: badEnv.run,
      sleep: badEnv.sleep,
    });
    expect(envRes.exitCode).toBe(OPERATOR_EXIT.PRECONDITION);
    expect(badEnv.calls.filter(isWriteCall)).toEqual([]);
  });
});

describe("parseTrustListJson, compareTrustConfigs, and validateGitHubEnvironmentPolicy", () => {
  it("parses empty stdout, JSON arrays, single objects, and concatenated objects cleanly", () => {
    expect(parseTrustListJson("")).toEqual({ ok: true, configs: [] });
    expect(parseTrustListJson("   \n")).toEqual({ ok: true, configs: [] });
    expect(parseTrustListJson("[]")).toEqual({ ok: true, configs: [] });

    const single = parseTrustListJson(githubTrustJson());
    expect(single.ok).toBe(true);
    expect(single.configs).toHaveLength(1);
    expect(compareTrustConfigs(single.configs!)).toEqual({
      status: "match",
      detail: "",
    });

    const multi = parseTrustListJson(
      `${githubTrustJson({ id: "a" })}\n${githubTrustJson({ id: "b", file: "other.yml" })}`
    );
    expect(multi.ok).toBe(true);
    expect(multi.configs).toHaveLength(2);
    expect(compareTrustConfigs(multi.configs!).status).toBe("differs");

    const gitlab = parseTrustListJson(
      JSON.stringify([
        {
          id: "gl-1",
          type: "gitlab",
          project: "group/pkg",
          file: ".gitlab-ci.yml",
          permissions: ["createPackage"],
        },
      ])
    );
    expect(gitlab.ok).toBe(true);
    expect(compareTrustConfigs(gitlab.configs!).status).toBe("differs");
  });

  it("accepts missing policy.type as branch (matching GitHub API and release formula jq)", () => {
    const res = validateGitHubEnvironmentPolicy(
      VALID_ENV_JSON,
      JSON.stringify({ total_count: 1, branch_policies: [{ name: "stable" }] })
    );
    expect(res).toEqual({ ok: true, reason: "ok" });
  });
});

describe("script headers, RELEASE.md exit codes, and zero-node_modules portability", () => {
  it("lists exit codes 0, 1, 2, 64 and --replace in both script headers and repeats them in RELEASE.md", () => {
    const setupHeader = readFileSync(
      path.join(repoRoot, "scripts/npm-trust-setup.mjs"),
      "utf8"
    )
      .split("\n")
      .slice(0, 60)
      .join("\n");
    const newPkgHeader = readFileSync(
      path.join(repoRoot, "scripts/npm-new-package.mjs"),
      "utf8"
    )
      .split("\n")
      .slice(0, 65)
      .join("\n");
    const releaseDoc = readFileSync(path.join(repoRoot, "RELEASE.md"), "utf8");

    for (const [label, text] of [
      ["scripts/npm-trust-setup.mjs", setupHeader],
      ["scripts/npm-new-package.mjs", newPkgHeader],
    ] as const) {
      expect(text, label).toContain("Exit codes:");
      expect(text, label).toContain("--replace");
      for (const code of ["0", "1", "2", "64"]) {
        expect(text, `${label} exit ${code}`).toMatch(
          new RegExp(`\\b${code}\\b`)
        );
      }
    }

    expect(releaseDoc).toContain("## Publishing credentials");
    expect(releaseDoc).toContain("### Rotating the npm publish token");
    expect(releaseDoc).toContain("scripts/npm-trust-setup.mjs");
    expect(releaseDoc).toContain("scripts/npm-new-package.mjs");
    expect(releaseDoc).toContain("--replace");
    expect(releaseDoc).toContain("48 hours");
    expect(releaseDoc).toContain("npm deprecate");

    const pubCredsSection = releaseDoc
      .split("## Publishing credentials")[1]!
      .split("\n## ")[0]!;
    for (const code of ["| `0`", "| `1`", "| `2`", "| `64`"]) {
      expect(pubCredsSection, `RELEASE.md exit ${code}`).toContain(code);
    }
  });

  it("imports only node: built-ins and relative scripts/ modules across the transitive graph (no node_modules needed)", () => {
    const visited = new Set<string>();
    const queue = [
      path.join(repoRoot, "scripts/npm-trust-setup.mjs"),
      path.join(repoRoot, "scripts/npm-new-package.mjs"),
    ];

    while (queue.length > 0) {
      const file = queue.pop()!;
      if (visited.has(file)) continue;
      visited.add(file);

      const source = readFileSync(file, "utf8");
      const importPattern = /\bfrom\s+["']([^"']+)["']/g;
      for (const match of source.matchAll(importPattern)) {
        const specifier = match[1]!;
        if (specifier.startsWith("node:")) {
          continue;
        }
        expect(
          specifier.startsWith("./") || specifier.startsWith("../"),
          `${path.relative(repoRoot, file)} imports non-builtin ${specifier}`
        ).toBe(true);
        const resolved = path.resolve(path.dirname(file), specifier);
        expect(existsSync(resolved), `resolved ${resolved}`).toBe(true);
        queue.push(resolved);
      }
    }

    expect(visited.size).toBeGreaterThanOrEqual(3);
  });
});
