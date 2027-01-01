import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import yaml from "js-yaml";
import { describe, expect, it } from "vitest";
import { gzipText } from "../../rust/migrate/lib/gzip.mjs";
import { repoRoot } from "../../scripts/lib/provider-scope.mjs";

interface Job {
  "runs-on": string;
  if?: string;
  needs?: string | string[];
  "continue-on-error"?: boolean;
  steps: { run?: string; if?: string; "continue-on-error"?: boolean }[];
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
      for (const step of job.steps) {
        expect(step.if).toBeUndefined();
        expect(step["continue-on-error"]).toBeUndefined();
      }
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
      "node rust/migrate/all.mjs --check",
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
