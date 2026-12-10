import { describe, expect, it, beforeEach, afterEach } from "vitest";
import { execSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getChangedRecordingsByCommit } from "../har-data";

// Run a git command in the temp repo with stdio suppressed. git writes hints
// ("hint: Using 'master' as the name…") and status lines ("Switched to a new
// branch 'feature'") to stderr/stdout; with inherited stdio those leak into
// the vitest report and pollute every run (three times — once per test).
function git(args: string): void {
  execSync(`git ${args}`, { stdio: "ignore" });
}

describe("getChangedRecordingsByCommit", () => {
  let originalCwd: string;
  let tempDir: string;

  beforeEach(() => {
    originalCwd = process.cwd();
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "apicity-harness-"));
    process.chdir(tempDir);

    // Initialize git repo. init.defaultBranch=main creates the base branch
    // directly so no rename (and its chatter) is needed.
    git("-c init.defaultBranch=main init");
    git("config user.email 'test@example.com'");
    git("config user.name 'Test User'");

    // Create base directory structure and base commit on main
    const baseFile = path.join("tests", "recordings", "base.txt");
    fs.mkdirSync(path.dirname(baseFile), { recursive: true });
    fs.writeFileSync(baseFile, "base", "utf-8");
    git("add .");
    git("commit -m 'base commit'");

    // Create feature branch
    git("checkout -b feature");
  });

  afterEach(() => {
    process.chdir(originalCwd);
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {
      // ignore cleanup errors
    }
  });

  it("returns empty map when no commits on branch", () => {
    // No commits on feature branch beyond main
    const changeset = getChangedRecordingsByCommit("main");
    expect(changeset.size).toBe(0);
  });

  it("returns empty arrays for commits that do not touch recordings", () => {
    // Commit that touches a non-recording file
    fs.writeFileSync("README.md", "# Hello", "utf-8");
    git("add .");
    git("commit -m 'Update readme'");

    const changeset = getChangedRecordingsByCommit("main");
    expect(changeset.size).toBe(1);

    const shas = Array.from(changeset.keys());
    expect(changeset.get(shas[0])!.length).toBe(0);
  });
});
