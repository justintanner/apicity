import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

interface ChildProcessError {
  message?: string;
  stdout?: Buffer;
  stderr?: Buffer;
}

const BUILT_DECLARATION_PROVIDERS = [
  {
    packageName: "@apicity/kie",
    declarationPath: "packages/provider/kie/dist/src/index.d.ts",
  },
  {
    packageName: "@apicity/openai",
    declarationPath: "packages/provider/openai/dist/src/index.d.ts",
  },
  {
    packageName: "@apicity/xai",
    declarationPath: "packages/provider/xai/dist/src/index.d.ts",
  },
];

describe("Zod runtime compatibility", () => {
  beforeAll(() => {
    const missingProviders = BUILT_DECLARATION_PROVIDERS.filter(
      ({ declarationPath }) => !existsSync(resolve(declarationPath))
    );

    if (missingProviders.length === 0) {
      return;
    }

    runAndReport(
      pnpmCommand(),
      [
        ...missingProviders.flatMap(({ packageName }) => [
          "--filter",
          packageName,
        ]),
        "run",
        "build",
      ],
      120000
    );
  }, 120000);

  it("validates built provider schemas through the unified Zod 4 runtime", async () => {
    // dist/ exists only after the beforeAll build, so the static tests/
    // typecheck gate (which runs on fresh worktrees) must not resolve these
    // specifiers; import through a variable and type the result from source.
    const importBuilt = <T>(distPath: string): Promise<T> =>
      import(distPath) as Promise<T>;
    const [{ createKie }, { createOpenAi }, { createXai }] = await Promise.all([
      importBuilt<typeof import("@apicity/kie")>(
        "../../packages/provider/kie/dist/src/index.js"
      ),
      importBuilt<typeof import("@apicity/openai")>(
        "../../packages/provider/openai/dist/src/index.js"
      ),
      importBuilt<typeof import("@apicity/xai")>(
        "../../packages/provider/xai/dist/src/index.js"
      ),
    ]);

    const openai = createOpenAi({ apiKey: "sk-test" });
    expect(
      openai.post.v1.chat.completions.schema.safeParse({
        messages: [{ role: "user", content: "Hello" }],
      }).success
    ).toBe(true);

    const kie = createKie({ apiKey: "kie-test" });
    expect(
      kie.post.api.v1.jobs.createTask.schema.safeParse({
        model: "gpt-image-2-text-to-image",
        input: {
          prompt: "A serene mountain lake at sunrise.",
          aspect_ratio: "1:1",
          resolution: "2K",
        },
      }).success
    ).toBe(true);

    const xai = createXai({ apiKey: "xai-test" });
    expect(
      xai.post.v1.chat.completions.schema.safeParse({
        model: "grok-3",
        messages: [{ role: "user", content: "Hello" }],
      }).success
    ).toBe(true);
  });

  it("compiles built declaration schema surfaces for consumers", () => {
    runAndReport(
      process.execPath,
      [
        resolve("node_modules/typescript/bin/tsc"),
        "--noEmit",
        "--target",
        "ES2022",
        "--module",
        "ESNext",
        "--moduleResolution",
        "Node",
        "--lib",
        "ES2022,DOM",
        "--strict",
        "--skipLibCheck",
        "false",
        "--esModuleInterop",
        "tests/fixtures/zod-compat-consumer.ts",
      ],
      90000
    );
  }, 90000);
});

function pnpmCommand(): string {
  return process.platform === "win32" ? "pnpm.cmd" : "pnpm";
}

function runAndReport(command: string, args: string[], timeout: number): void {
  try {
    execFileSync(command, args, {
      cwd: resolve("."),
      stdio: "pipe",
      timeout,
    });
  } catch (error) {
    const child = error as ChildProcessError;
    throw new Error(
      [child.message, child.stdout?.toString(), child.stderr?.toString()]
        .filter(Boolean)
        .join("\n")
    );
  }
}
