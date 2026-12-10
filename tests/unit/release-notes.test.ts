import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  classifyCommit,
  renderLine,
  renderNotes,
} from "../../scripts/lib/release-notes.mjs";
import {
  commandMaxBuffer,
  parseArgs,
  shippedInPreviousRelease,
} from "../../scripts/release-notes.mjs";
import { repoRoot } from "../../scripts/lib/provider-scope.mjs";
import fixture from "../fixtures/release-notes/v0.8.4.json";

function renderFixture(beadMode: "off" | "enrich") {
  return renderNotes({
    version: fixture.version,
    commits: fixture.commits,
    beads: fixture.beads,
    packages: fixture.packages,
    beadMode,
    range: fixture.range,
  });
}

describe("release-notes rendering (pinned v0.8.4 window)", () => {
  it("preserves angle placeholders and already formatted code", () => {
    expect(
      renderLine(
        "fix: resolve <Schema>.options and apicity <provider> <dotPath>"
      )
    ).toBe(
      "resolve &lt;Schema&gt;.options and apicity &lt;provider&gt; &lt;dotPath&gt;"
    );
    expect(renderLine("docs: use `<Schema>`")).toBe("use `<Schema>`");
  });

  it("AC-4/REQ-007 — enrichment is reachable and adds the non-gc bead", () => {
    const off = renderFixture("off");
    const enriched = renderFixture("enrich");

    // `humanize()` strips the `W1:` prefix the same way it strips `feat(kie):`,
    // so the work-breakdown bead lands as a plain sentence.
    const addition =
      "add scripts/lib/fast-gate-steps.mjs shared step definition";

    expect(off.updatedItems).not.toContain(addition);
    expect(enriched.updatedItems).toContain(addition);
    expect(enriched.updatedItems).toHaveLength(off.updatedItems.length + 1);
    expect(enriched.newItems).toEqual(off.newItems);
    expect(enriched.markdown).not.toBe(off.markdown);
  });

  it("AC-6/REQ-012 — a release-commit-only range yields no markdown", () => {
    const notes = renderNotes({
      version: fixture.version,
      commits: [fixture.commits[0]],
      packages: fixture.packages,
      range: fixture.range,
    });

    expect(fixture.commits[0].subject).toContain("chore(release):");
    expect(notes.markdown).toBe("");
    expect(notes.diagnostics.length).toBeGreaterThan(0);
    expect(notes.diagnostics[0]).toContain(fixture.range);
  });
});

describe("release-notes CLI exit contract", () => {
  // AC-6 at the CLI level. No real tag range in this repository is
  // release-commit-only (v0.8.0..v0.8.1 is 61 commits/2 release, v0.8.1..v0.8.2
  // 15/1, v0.8.2..v0.8.3 41/2, v0.8.3..v0.8.4 5/1), and pointing the CLI at a
  // missing tag proves "missing tag aborts", not REQ-012. A throwaway
  // repository is the only construct that reaches a genuinely
  // release-commit-only range.
  let tempRepo = "";

  const gitEnv = {
    ...process.env,
    GIT_AUTHOR_DATE: "2026-01-01T00:00:00+0000",
    GIT_COMMITTER_DATE: "2026-01-01T00:00:00+0000",
  };

  // Identity and signing come from flags, not global git config, so the test
  // is deterministic on any machine.
  const gitConfig = [
    "-c",
    "init.defaultBranch=main",
    "-c",
    "user.email=release-notes@apicity.invalid",
    "-c",
    "user.name=Release Notes Test",
    "-c",
    "commit.gpgsign=false",
    "-c",
    "tag.gpgsign=false",
  ];

  function git(args: string[]): void {
    const result = spawnSync("git", [...gitConfig, ...args], {
      cwd: tempRepo,
      env: gitEnv,
      encoding: "utf8",
    });
    if (result.status !== 0) {
      throw new Error(`git ${args.join(" ")} failed: ${result.stderr}`);
    }
  }

  function commit(text: string, message: string): void {
    fs.writeFileSync(path.join(tempRepo, "README.md"), `${text}\n`);
    git(["add", "README.md"]);
    git(["commit", "-m", message]);
  }

  beforeAll(() => {
    tempRepo = fs.mkdtempSync(path.join(os.tmpdir(), "apicity-release-notes-"));
    git(["init", "--quiet"]);
    commit("seed", "chore: seed the throwaway repository");
    git(["tag", "-a", "v9.9.8", "-m", "v9.9.8"]);
    commit("release", "chore(release): @apicity/* → 9.9.9");
    git(["tag", "-a", "v9.9.9", "-m", "v9.9.9"]);
  });

  afterAll(() => {
    if (tempRepo) fs.rmSync(tempRepo, { recursive: true, force: true });
  });

  it("AC-6/REQ-012 — exits 1 with a diagnostic and no stdout", () => {
    const result = spawnSync(
      process.execPath,
      [
        path.join(repoRoot, "scripts", "release-notes.mjs"),
        "--version",
        "9.9.9",
      ],
      { cwd: tempRepo, env: gitEnv, encoding: "utf8" }
    );

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("no publishable commits in v9.9.8..v9.9.9");
  });
});

describe("release-notes bead predicates", () => {
  // Re-homed from tests/unit/release-notes-formula.test.ts, which asserted
  // these only indirectly through rendered output and whose heredoc half the
  // next bead retires. `expect(notes).toContain("Shipped endpoint")` is
  // deliberately not re-homed: it pins a bead-derived title reaching the
  // output, which is exactly what REQ-001 inverts.

  it("pins every release-notes subprocess to the 64 MiB buffer", () => {
    // `run()` and `runChecked()` are module-private, so the pin is asserted
    // through the exported `commandMaxBuffer` seam plus the source-level
    // pairing that every `execFileSync` call uses it. A third call site added
    // without the pin, or a changed constant, fails here.
    expect(commandMaxBuffer).toBe(64 * 1024 * 1024);

    const source = fs.readFileSync(
      path.join(repoRoot, "scripts", "release-notes.mjs"),
      "utf8"
    );
    const callSites = source.match(/execFileSync\(/g) ?? [];
    const pinned = source.match(/maxBuffer: commandMaxBuffer/g) ?? [];

    expect(callSites.length).toBeGreaterThan(0);
    expect(pinned).toHaveLength(callSites.length);
  });

  it("shippedInPreviousRelease excludes work already released", () => {
    const issue = {
      id: "ac-prev",
      title: "Already shipped in previous release",
      description: "This shipped in v0.4.1 already.",
      close_reason: "Merged to main at def456",
    };

    expect(shippedInPreviousRelease(issue, "v0.4.1")).toBe(true);
    expect(shippedInPreviousRelease(issue, "v0.4.0")).toBe(false);
    expect(shippedInPreviousRelease(issue, "")).toBe(false);
  });
});

describe("release-notes commit predicates", () => {
  it("classifies unprefixed subjects by leading verb (TS-4 over REQ-005)", () => {
    // REQ-005's literal text says every *unprefixed* subject is `Updated`;
    // `classifyCommit()` keeps a leading-verb heuristic instead. TS-4 requires
    // preserving this function's behavior, so TS-4 governs and the requirement
    // row now records that. Pinned in both directions so the disagreement
    // cannot be resolved silently by a future edit to either side.
    expect(classifyCommit({ subject: "add a release-notes fixture" })).toBe(
      "new"
    );
    expect(classifyCommit({ subject: "introduce the pure renderer" })).toBe(
      "new"
    );
    expect(classifyCommit({ subject: "tighten the release regex" })).toBe(
      "updated"
    );
    expect(
      classifyCommit({ subject: "release notes are commit-primary" })
    ).toBe("updated");
  });

  it("REQ-003/OQ-3 — strips flat and dotted bead-id suffixes", () => {
    expect(renderLine("feat(kie): x (ac-8j6lex)")).toBe("kie: x");
    // OQ-3 resolved the `ac-` grammar to include dotted molecule ids. No
    // fixture commit carries one, so the assumption was unpinned.
    expect(renderLine("feat(kie): x (ac-h7kvm.23.3)")).toBe("kie: x");
    // The strict grammar is the point: ordinary parenthesised text survives.
    expect(renderLine("feat(kie): x (see the migration guide)")).toBe(
      "kie: x (see the migration guide)"
    );
  });
});

describe("release-notes CLI argument parsing", () => {
  it("accepts inline `--flag=value` forms and strips a leading v", () => {
    expect(parseArgs(["--version=v0.8.4", "--beads=enrich"])).toEqual({
      version: "0.8.4",
      releaseBead: "",
      beadMode: "enrich",
      help: false,
    });
    expect(
      parseArgs(["--version", "0.8.4", "--release-bead", "ac-rel"])
    ).toEqual({
      version: "0.8.4",
      releaseBead: "ac-rel",
      beadMode: "off",
      help: false,
    });
  });

  it("rejects an unknown argument", () => {
    expect(() => parseArgs(["--version", "0.8.4", "--bogus"])).toThrow(
      'unknown argument "--bogus"'
    );
  });

  it("rejects a --beads value that is neither off nor enrich", () => {
    expect(() => parseArgs(["--version", "0.8.4", "--beads=bogus"])).toThrow(
      '--beads must be "off" or "enrich"'
    );
  });

  it("rejects a flag whose value is missing", () => {
    expect(() => parseArgs(["--version"])).toThrow(
      "--version requires a value"
    );
    expect(() => parseArgs(["--version="])).toThrow(
      "--version requires a value"
    );
    expect(() => parseArgs(["--version", "--beads=off"])).toThrow(
      "--version requires a value"
    );
  });

  it("requires --version unless --help was passed", () => {
    expect(() => parseArgs([])).toThrow("--version is required");
    expect(parseArgs(["--help"]).help).toBe(true);
    expect(parseArgs(["-h"]).help).toBe(true);
  });
});
