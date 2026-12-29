import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  integrationDir,
  hasEndpointDocsRows,
  cliDir,
  providerRoot,
  repoRoot,
  resolveProviderScope,
} from "../../scripts/lib/provider-scope.mjs";

const functionalDir = path.join("tests", "functional");
const unitDir = path.join("tests", "unit");

const originalCwd = process.cwd();
const originalProviderPath = process.env.APICITY_PROVIDER_PATH;
const originalInitCwd = process.env.INIT_CWD;

function restoreEnv(
  name: "APICITY_PROVIDER_PATH" | "INIT_CWD",
  value?: string
) {
  if (value === undefined) {
    delete process.env[name];
  } else {
    process.env[name] = value;
  }
}

describe("resolveProviderScope", () => {
  beforeEach(() => {
    delete process.env.APICITY_PROVIDER_PATH;
    delete process.env.INIT_CWD;
    process.chdir(repoRoot);
  });

  afterEach(() => {
    process.chdir(originalCwd);
    restoreEnv("APICITY_PROVIDER_PATH", originalProviderPath);
    restoreEnv("INIT_CWD", originalInitCwd);
  });

  it("resolves the endpoint-less CLI workspace package", () => {
    const byName = resolveProviderScope("cli");
    const byPath = resolveProviderScope("packages/cli/src/main.ts");

    for (const scope of [byName, byPath]) {
      expect(scope).toMatchObject({
        provider: "cli",
        packageDir: cliDir,
      });
      // `cli` selects its own `cli-*` family and nothing else.
      expect(scope.tests).toContain(`${unitDir}/cli-schema.test.ts`);
      expect(scope.tests).toContain(`${unitDir}/cli-registry.test.ts`);
      expect(scope.tests).toContain(`${unitDir}/cli-dispatch.test.ts`);
      expect(
        scope.tests.filter((p) => path.basename(p).startsWith("mcp-"))
      ).toEqual([]);
    }
  });

  it("distinguishes endpoint-less packages without admitting typos", () => {
    expect(hasEndpointDocsRows("openai")).toBe(true);
    expect(hasEndpointDocsRows("b2")).toBe(true);
    expect(hasEndpointDocsRows("cost")).toBe(false);
    expect(hasEndpointDocsRows("cli")).toBe(false);
  });

  it("resolves integration test paths by longest provider prefix", () => {
    expect(
      resolveProviderScope("tests/integration/xai-chat.test.ts")
    ).toMatchObject({
      provider: "xai",
      packageDir: "packages/provider/xai",
      source: "argument",
      input: "tests/integration/xai-chat.test.ts",
    });

    expect(
      resolveProviderScope("tests/integration/x-media-upload-status.test.ts")
    ).toMatchObject({
      provider: "x",
      packageDir: "packages/provider/x",
      source: "argument",
      input: "tests/integration/x-media-upload-status.test.ts",
      tests: [
        `${integrationDir}/x-media-upload-append.test.ts`,
        `${integrationDir}/x-media-upload-finalize.test.ts`,
        `${integrationDir}/x-media-upload-initialize.test.ts`,
        `${integrationDir}/x-media-upload-status.test.ts`,
        `${integrationDir}/x-post-video.test.ts`,
        `${integrationDir}/x-tweets.test.ts`,
        `${integrationDir}/x-users-me.test.ts`,
        "tests/functional/x-post-lookup.test.ts",
        `${unitDir}/x-oauth.test.ts`,
        `${unitDir}/x-zod.test.ts`,
      ],
    });
  });

  it("falls back to APICITY_PROVIDER_PATH before INIT_CWD", () => {
    process.env.APICITY_PROVIDER_PATH =
      "packages/provider/telegram/src/telegram.ts";
    process.env.INIT_CWD = path.join(providerRoot, "youtube");

    expect(resolveProviderScope()).toMatchObject({
      provider: "telegram",
      packageDir: "packages/provider/telegram",
      source: "APICITY_PROVIDER_PATH",
      input: "packages/provider/telegram/src/telegram.ts",
      tests: [
        `${integrationDir}/telegram-chat-admin-shapes.test.ts`,
        `${integrationDir}/telegram-send-all-types.test.ts`,
        `${functionalDir}/telegram-requests.test.ts`,
        `${functionalDir}/telegram-send-methods.test.ts`,
        `${unitDir}/telegram-endpoints.test.ts`,
        `${unitDir}/telegram-zod.test.ts`,
      ],
    });
  });

  it("falls back to the current working directory", () => {
    const cwd = path.join(providerRoot, "xai");

    process.chdir(cwd);

    expect(resolveProviderScope()).toMatchObject({
      provider: "xai",
      packageDir: "packages/provider/xai",
      source: "current working directory",
      input: cwd,
    });
  });

  it("throws a useful error for unknown provider scopes", () => {
    let message = "";

    try {
      resolveProviderScope("packages/provider/not-a-provider/src/index.ts");
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }

    expect(message).toContain("Could not resolve a provider scope.");
    expect(message).toContain(
      "Pass a provider name or a path under packages/provider/<provider>."
    );
    expect(message).toContain(
      "Integration test paths like tests/integration/openai-chat.test.ts work too."
    );
    expect(message).toContain("pnpm run test:provider -- openai");
    expect(message).toContain("Known providers:");
    expect(message).toContain("openai");
  });
});
