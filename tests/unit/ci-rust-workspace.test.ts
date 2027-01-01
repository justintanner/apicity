import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import yaml from "js-yaml";
import { describe, expect, it } from "vitest";
import { gzipText } from "../../rust/migrate/lib/gzip.mjs";
import { repoRoot } from "../../scripts/lib/provider-scope.mjs";

interface Step {
  id?: string;
  run?: string;
  uses?: string;
  if?: string;
  "continue-on-error"?: boolean;
}

interface Job {
  "runs-on": string;
  if?: string;
  needs?: string | string[];
  "continue-on-error"?: boolean;
  steps: Step[];
}

interface Workflow {
  name: string;
  on: Record<string, unknown>;
  jobs: Record<string, Job>;
}

function workflow(file: string): Workflow {
  const contents = readFileSync(
    path.join(repoRoot, ".github/workflows", file),
    "utf8"
  );
  return yaml.load(contents, { schema: yaml.CORE_SCHEMA }) as Workflow;
}

const ci = workflow("ci.yml");
const workspace = workflow("rust.yml");
const { rust } = workspace.jobs;
const commands = rust.steps.flatMap((step) => step.run ?? []);
const oracle = rust.steps.find((step) => step.id === "oracle");
const drift = "node rust/migrate/all.mjs --check";

describe("Rust workspace CI", () => {
  it("keeps CI on every branch and independent of the Rust jobs", () => {
    expect(ci.name).toBe("CI");
    expect(ci.on).toEqual({
      push: { branches: "**" },
      pull_request: { branches: "**" },
    });
    expect(ci.jobs.test.needs).toBeUndefined();
    expect(ci.jobs["endpoint-telegram"].needs).toBe("test");
    expect(ci.jobs).not.toHaveProperty("rust");
    expect(ci.jobs).not.toHaveProperty("rust-windows");
  });

  it("runs both jobs for Rust or workflow changes and any manual dispatch", () => {
    const paths = ["rust/**", ".github/workflows/rust.yml"];
    expect(workspace.name).toBe("Rust");
    expect(workspace.on).toEqual({
      push: { branches: "**", paths },
      pull_request: { paths },
      workflow_dispatch: null,
    });
    expect(Object.keys(workspace.jobs).sort()).toEqual([
      "rust",
      "rust-windows",
    ]);
    for (const job of Object.values(workspace.jobs)) {
      expect(job.needs).toBeUndefined();
      expect(job.if).toBeUndefined();
      expect(job["continue-on-error"]).toBeUndefined();
      const checkout = job.steps.findIndex((step) =>
        step.uses?.startsWith("actions/checkout@")
      );
      expect(job.steps[checkout]).toMatchObject({
        with: { "fetch-depth": 0, "persist-credentials": false },
      });
      expect(job.steps[checkout + 1]).toBe(oracle);
      expect(job.steps[checkout + 2].uses).toMatch(/^pnpm\/action-setup@/);
      for (const step of job.steps) {
        if (step.run === drift) {
          expect(step.if).toBe("steps.oracle.outputs.follow == 'true'");
        } else {
          expect(step.if).toBeUndefined();
        }
        expect(step["continue-on-error"]).toBeUndefined();
      }
    }
    expect(oracle).toMatchObject({ shell: "bash", run: expect.any(String) });
    expect(commands).toContain(drift);
  });

  it("uses the last follow for hand-written Rust and HEAD for a whole follow PR", ({
    onTestFinished,
  }) => {
    const cwd = mkdtempSync(path.join(tmpdir(), "rust-oracle-"));
    onTestFinished(() => rmSync(cwd, { recursive: true, force: true }));
    const git = (...args: string[]) =>
      execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
    const write = (file: string, value: string) => {
      mkdirSync(path.dirname(path.join(cwd, file)), { recursive: true });
      writeFileSync(path.join(cwd, file), value);
    };
    const commit = (message: string) => {
      git("add", ".");
      git("commit", "-qm", message);
    };
    const select = (event: string, branch: string) => {
      const output = path.join(cwd, ".git", "output");
      writeFileSync(output, "");
      execFileSync("bash", ["-eo", "pipefail"], {
        cwd,
        input: oracle?.run,
        env: {
          ...process.env,
          GITHUB_EVENT_NAME: event,
          GITHUB_REF: `refs/heads/${branch}`,
          GITHUB_OUTPUT: output,
          PUSH_BEFORE: git("rev-parse", "HEAD^"),
        },
      });
      return readFileSync(output, "utf8").trim();
    };

    git("init", "-q", "-b", "main");
    git("config", "user.name", "CI");
    git("config", "user.email", "ci@example.com");
    git("config", "commit.gpgsign", "false");
    write("rust/spec/catalog", "old");
    write("packages/cli.ts", "old");
    write("tests/recording.har", "old");
    commit("follow");
    write("packages/cli.ts", "new");
    write("tests/recording.har", "new");
    commit("TypeScript moved");
    git("update-ref", "refs/remotes/origin/main", "HEAD");
    write("rust/crates/lib.rs", "current");
    commit("hand-written Rust");
    for (const [event, branch] of [
      ["push", "topic"],
      ["push", "main"],
      ["pull_request", "topic"],
    ]) {
      expect(select(event, branch)).toBe("follow=false");
      expect(git("diff", "--name-only")).toBe(
        "packages/cli.ts\ntests/recording.har"
      );
      expect(readFileSync(path.join(cwd, "packages/cli.ts"), "utf8")).toBe(
        "old"
      );
      expect(readFileSync(path.join(cwd, "tests/recording.har"), "utf8")).toBe(
        "old"
      );
      git("restore", ".");
    }

    for (const dir of ["spec", "bindings", "migrate"]) {
      git("switch", "-qc", dir, "origin/main");
      write(`rust/${dir}/catalog`, "new");
      commit(dir);
      write("rust/crates/lib.rs", "fixup");
      commit("fixup");
      expect(select("push", dir)).toBe("follow=true");
      git("switch", "-q", "--detach", "origin/main");
      git("merge", "-q", "--no-ff", "--no-edit", dir);
      expect(select("pull_request", dir)).toBe("follow=true");
      expect(git("diff", "--name-only")).toBe("");
    }
  });

  it("builds the TypeScript oracle before checking the spec and bindings", () => {
    expect(rust["runs-on"]).toMatch(/^ubuntu-/);
    for (const step of rust.steps) {
      if (step.run) execFileSync("bash", ["-n"], { input: step.run });
    }
    const script = commands.join("\n");
    let offset = 0;
    for (const command of [
      "pnpm run build",
      drift,
      "cargo build",
      "node rust/migrate/wasm.mjs",
      "apicity-codegen --out",
      "apicity-codegen --check",
      "for suite in vectors answers cost har members sessions; do",
    ]) {
      const position = script.indexOf(command, offset);
      expect(position, command).toBeGreaterThanOrEqual(offset);
      offset = position + command.length;
    }
  });

  it("runs the workspace tests offline inside the loopback namespace", () => {
    const tests = commands.filter((step) => step.includes("cargo test"));
    expect(tests).toHaveLength(1);
    expect(tests[0]).toMatch(
      /unshare --net[\s\S]*ip link set lo up[\s\S]*cargo test .*--workspace .*--offline/
    );
    expect(tests[0]).toContain("apicity-test all");
  });

  it("builds and tests the Rust workspace on Windows", () => {
    const windows = workspace.jobs["rust-windows"];
    expect(windows).toBeDefined();
    expect(windows["runs-on"]).toMatch(/^windows-/);
    const script = windows.steps.flatMap((step) => step.run ?? []).join("\n");
    let offset = 0;
    for (const command of [
      "core.autocrlf false",
      'pnpm -r --filter "./packages/**" run build',
      "cargo build",
      "cargo test",
      "apicity-test.exe all",
    ]) {
      const position = script.indexOf(command, offset);
      expect(position, command).toBeGreaterThanOrEqual(offset);
      offset = position + command.length;
    }
  });

  it("can reproduce the committed compressed vectors byte for byte", () => {
    for (const file of [
      "vectors/xai.jsonl.gz",
      "schema-vectors/xai.jsonl.gz",
      "schema-documents.jsonl.gz",
    ]) {
      const bytes = readFileSync(path.join(repoRoot, "rust/spec", file));
      expect(bytes[9]).toBe(255);
      expect(
        gzipText(gunzipSync(bytes).toString("utf8")).equals(bytes),
        file
      ).toBe(true);
    }
  });
});
