import { execFileSync, spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { afterEach, describe, expect, it } from "vitest";

import {
  main,
  parseTrackedPaths,
  scanRepository,
} from "../../scripts/check-file-url-entry-guards.mjs";

const repositoryRoot = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../.."
);
const guardScriptPath = join(
  repositoryRoot,
  "scripts/check-file-url-entry-guards.mjs"
);
const temporaryDirectories: string[] = [];

const rawPrefix = [["fi", "le"].join(""), ":", "/", "/"].join("");
const interpolationOpen = ["$", "{"].join("");
const argvExpression = ["process", ".", "argv", "[", "1", "]"].join("");
const safeDirectComparison =
  "process.argv[1] === fileURLToPath(import.meta.url)";
const safeInverseComparison =
  "import.meta.url === pathToFileURL(process.argv[1]).href";

interface OutputCapture {
  stream: {
    write(value: string | Uint8Array): boolean;
  };
  text(): string;
}

interface RootPackage {
  scripts: Record<string, string>;
}

function captureOutput(): OutputCapture {
  const chunks: string[] = [];
  return {
    stream: {
      write(value) {
        chunks.push(String(value));
        return true;
      },
    },
    text() {
      return chunks.join("");
    },
  };
}

function templateConstruction(expression = argvExpression): string {
  return ["`", rawPrefix, interpolationOpen, expression, "}", "`"].join("");
}

function concatenationConstruction(
  quote: "'" | '"',
  beforeOperator = " ",
  afterOperator = " "
): string {
  return [
    quote,
    rawPrefix,
    quote,
    beforeOperator,
    "+",
    afterOperator,
    argvExpression,
  ].join("");
}

function makeRepository(prefix = "apicity-file-url-entry-guard-"): string {
  // Resolve the temp root through realpath. On macOS `os.tmpdir()` is
  // `/var/folders/...`, and `/var` is a symlink to `/private/var`, so a script
  // spawned with an unresolved path sees `process.argv[1]` under `/var` while
  // `fileURLToPath(import.meta.url)` reports Node's resolved `/private/var`
  // path. The guard's own direct-entry check compares those two for equality,
  // so it silently never runs and the child exits 0 with no output — the
  // spawning cases then assert against an empty stdout for a reason that has
  // nothing to do with what they are testing.
  const root = realpathSync(mkdtempSync(join(tmpdir(), prefix)));
  temporaryDirectories.push(root);
  execFileSync("git", ["init", "-q"], { cwd: root, stdio: "pipe" });
  return root;
}

function writeFixture(root: string, filePath: string, source: string): void {
  const absolutePath = join(root, filePath);
  mkdirSync(dirname(absolutePath), { recursive: true });
  writeFileSync(absolutePath, source, "utf8");
}

function track(root: string, filePaths: string[]): void {
  execFileSync("git", ["add", "--", ...filePaths], {
    cwd: root,
    stdio: "pipe",
  });
}

function runMain(options: NonNullable<Parameters<typeof main>[0]> = {}): {
  status: number;
  stdout: string;
  stderr: string;
} {
  const stdout = captureOutput();
  const stderr = captureOutput();
  const status = main({
    argv: [],
    root: repositoryRoot,
    ...options,
    stdout: stdout.stream as typeof process.stdout,
    stderr: stderr.stream as typeof process.stderr,
  });
  return { status, stdout: stdout.text(), stderr: stderr.text() };
}

function runPackageGuard(root: string) {
  return spawnSync(
    "pnpm",
    ["run", "lint:file-url-entry-guards", "--", "--root", root],
    {
      cwd: repositoryRoot,
      encoding: "utf8",
      env: { ...process.env, NO_COLOR: "1" },
    }
  );
}

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe("tracked candidate discovery", () => {
  it("sorts, deduplicates, filters, and rejects unsafe source paths", () => {
    const output = Buffer.from(
      ["z.ts", "a.mjs", "a.mjs", "notes.md", "upper.JS", "middle.js", ""].join(
        "\0"
      )
    );
    expect(parseTrackedPaths(output)).toEqual(["a.mjs", "middle.js", "z.ts"]);
    expect(() => parseTrackedPaths("../escape.ts\0")).toThrow(
      "unsafe tracked path"
    );
  });
});

describe("direct-construction matching", () => {
  it("reports every finding with exact, deterministic locations", () => {
    const root = makeRepository();
    const template = templateConstruction();
    const singleQuoted = concatenationConstruction("'");
    const doubleQuoted = concatenationConstruction('"');

    writeFixture(root, "z.ts", `${template}\n      ${singleQuoted}\n`);
    writeFixture(root, "middle.js", `    ${doubleQuoted}\n`);
    writeFixture(root, "a.mjs", `// fixture\n  ${template}\n${singleQuoted}\n`);
    track(root, ["z.ts", "middle.js", "a.mjs"]);

    const result = scanRepository(root);
    expect(result.candidates).toEqual(["a.mjs", "middle.js", "z.ts"]);
    expect(
      result.findings.map(({ filePath, line, column, kind }) => ({
        filePath,
        line,
        column,
        kind,
      }))
    ).toEqual([
      {
        filePath: "a.mjs",
        line: 2,
        column: 3,
        kind: "template-interpolation",
      },
      {
        filePath: "a.mjs",
        line: 3,
        column: 1,
        kind: "quoted-prefix-concatenation",
      },
      {
        filePath: "middle.js",
        line: 1,
        column: 5,
        kind: "quoted-prefix-concatenation",
      },
      {
        filePath: "z.ts",
        line: 1,
        column: 1,
        kind: "template-interpolation",
      },
      {
        filePath: "z.ts",
        line: 2,
        column: 7,
        kind: "quoted-prefix-concatenation",
      },
    ]);
  });
});

describe("main", () => {
  it("returns a clean status and writes only the explicit stdout verdict", () => {
    const root = makeRepository();
    writeFixture(root, "clean.ts", `${safeDirectComparison};\n`);
    track(root, ["clean.ts"]);

    const result = runMain({ argv: ["--root", root] });
    expect(result).toEqual({
      status: 0,
      stdout:
        "✓ check-file-url-entry-guards: completed scan of 1 tracked " +
        "candidate(s); 0 violations.\n",
      stderr: "",
    });
  });

  it("returns failure and writes every ordered diagnostic to stderr", () => {
    const root = makeRepository();
    writeFixture(
      root,
      "b.ts",
      `  ${templateConstruction()}\n${concatenationConstruction("'")}\n`
    );
    writeFixture(root, "a.mjs", `${concatenationConstruction('"')}\n`);
    track(root, ["b.ts", "a.mjs"]);

    const result = runMain({ argv: ["--root", root] });
    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain(
      "3 violation(s) in 2 file(s) among 2 tracked candidate(s)"
    );
    expect(result.stderr).toContain(safeDirectComparison);
    expect(result.stderr).toContain(safeInverseComparison);
    expect(result.stderr).toContain("a.mjs:1:1 [quoted-prefix-concatenation]");
    expect(result.stderr).toContain("b.ts:1:3 [template-interpolation]");
    expect(result.stderr).toContain("b.ts:2:1 [quoted-prefix-concatenation]");
    expect(result.stderr.indexOf("a.mjs:1:1")).toBeLessThan(
      result.stderr.indexOf("b.ts:1:3")
    );
    expect(result.stderr.indexOf("b.ts:1:3")).toBeLessThan(
      result.stderr.indexOf("b.ts:2:1")
    );
  });

  it.each([
    { argv: ["--unknown"], message: "Unknown argument: --unknown" },
    { argv: ["--root"], message: "--root requires a path" },
    {
      argv: ["--root", ".", "--root", ".."],
      message: "--root may be specified only once",
    },
  ])("fails closed for malformed arguments: $message", ({ argv, message }) => {
    const result = runMain({
      argv,
      runGit() {
        throw new Error("Git must not run for malformed arguments");
      },
    });
    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain(`argument error: ${message}`);
    expect(result.stderr).not.toContain("Git must not run");
  });
});

describe("executable and repository integration", () => {
  it("executes directly from an absolute path containing a space", () => {
    const root = makeRepository("apicity file-url-entry-guard ");
    const copiedScript = join(root, "scripts/check-file-url-entry-guards.mjs");
    mkdirSync(dirname(copiedScript), { recursive: true });
    copyFileSync(guardScriptPath, copiedScript);
    writeFixture(root, "clean.ts", `${safeInverseComparison};\n`);
    track(root, ["scripts/check-file-url-entry-guards.mjs", "clean.ts"]);

    expect(root).toContain(" ");
    const result = spawnSync(process.execPath, [copiedScript], {
      cwd: root,
      encoding: "utf8",
    });
    expect(result.error).toBeUndefined();
    expect(result.status, result.stderr).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout).toContain(
      "completed scan of 2 tracked candidate(s); 0 violations"
    );
  });

  it("pins the package wiring exactly once and in sequence", () => {
    const packageJson = JSON.parse(
      readFileSync(join(repositoryRoot, "package.json"), "utf8")
    ) as RootPackage;
    expect(packageJson.scripts["lint:file-url-entry-guards"]).toBe(
      "node scripts/check-file-url-entry-guards.mjs"
    );

    const repositoryCommands = packageJson.scripts["lint:repo"]
      .split("&&")
      .map((command) => command.trim());
    const dedicatedCommand = "pnpm run lint:file-url-entry-guards";
    expect(
      repositoryCommands.filter((command) => command === dedicatedCommand)
    ).toEqual([dedicatedCommand]);
    const guardIndex = repositoryCommands.indexOf(dedicatedCommand);
    expect(repositoryCommands[guardIndex - 1]).toBe("pnpm run lint:timers");
    expect(repositoryCommands[guardIndex + 1]).toBe("pnpm run lint:ignores");
  });

  it("propagates clean and failing results through the package command", () => {
    const cleanRoot = makeRepository();
    writeFixture(cleanRoot, "clean.js", `${safeDirectComparison};\n`);
    track(cleanRoot, ["clean.js"]);

    const failingRoot = makeRepository();
    writeFixture(
      failingRoot,
      "seeded.mjs",
      `${templateConstruction()}\n${concatenationConstruction("'")}\n`
    );
    track(failingRoot, ["seeded.mjs"]);

    const clean = runPackageGuard(cleanRoot);
    expect(clean.error).toBeUndefined();
    expect(clean.status, clean.stderr).toBe(0);
    expect(clean.stderr).toBe("");
    expect(clean.stdout).toContain(
      "completed scan of 1 tracked candidate(s); 0 violations"
    );

    const failing = runPackageGuard(failingRoot);
    expect(failing.error).toBeUndefined();
    expect(failing.status).toBe(1);
    expect(failing.stderr).toContain(
      "2 violation(s) in 1 file(s) among 1 tracked candidate(s)"
    );
    expect(failing.stderr).toContain("seeded.mjs:1:1");
    expect(failing.stderr).toContain("seeded.mjs:2:1");
  });
});
