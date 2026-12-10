import { describe, expect, it } from "vitest";

import {
  PACK_CONTENT_PATHS,
  PACK_FRESHNESS_VERDICT,
  PACK_IMPORT_NAME,
  classifyPackFreshness,
  installedComparisonPath,
  selectImport,
} from "../../scripts/lib/check-pack-freshness.mjs";

// The real defect, measured on the live city at 2026-08-31T02:54Z before the
// pack was refreshed. Using the observed values rather than invented ones is
// what makes this file a regression test for `ac-1yyttm` instead of a
// restatement of the implementation.
const STALE_PIN_COMMIT = "097086927d31bb723323492f61011ac7dbc7ccc0";
const MAIN_COMMIT = "bd29eb3830f4da727f5d1184092192d5dec29142";
const CHANGED_PACK_PATH = ".beads/formulas/mol-apicity-release.formula.toml";

const entryPinnedAt = (commit: string): Record<string, unknown> => ({
  name: PACK_IMPORT_NAME,
  source: "file:///gc/apicity",
  constraint: `sha:${commit}`,
  kind: "remote",
  pin: { version: `sha:${commit}`, commit, fetched: "2026-08-21T02:02:47Z" },
});

const STALE_ENTRY = entryPinnedAt(STALE_PIN_COMMIT);
const FRESH_ENTRY = entryPinnedAt(MAIN_COMMIT);

const classify = (overrides: Record<string, unknown>) =>
  classifyPackFreshness({
    gcAvailable: true,
    entry: STALE_ENTRY,
    headCommit: MAIN_COMMIT,
    changedPaths: [CHANGED_PACK_PATH],
    pinReachable: true,
    ...overrides,
  });

// `selectImport` returns `Record<string, unknown> | null`, so narrow once here
// rather than asserting non-null at each property access below.
const selectOrThrow = (
  statusJson: unknown,
  name: string
): Record<string, unknown> => {
  const entry = selectImport(statusJson, name);

  if (entry === null) {
    throw new Error(`selectImport found no entry named ${name}`);
  }

  return entry as Record<string, unknown>;
};

describe("PACK_IMPORT_NAME", () => {
  // Three spellings of this pack are live at once and only this one appears in
  // `gc import status`; the bare `apicity-release` yields a permanent
  // `import-missing` against a perfectly healthy city.
  it("is the spelling gc import status actually reports", () => {
    expect(PACK_IMPORT_NAME).toBe("pack:apicity-release");
  });
});

describe("PACK_CONTENT_PATHS", () => {
  // Narrowing this set silently turns `stale-content` into `stale-pin`, which
  // still exits 1 but tells the operator the served content is unchanged when
  // it is not. Pin the whole set, not just its length.
  it("watches every repository path that changes what the pack serves", () => {
    expect([...PACK_CONTENT_PATHS]).toEqual([
      "pack.toml",
      ".beads/formulas/",
      ".beads/hooks/",
      "formulas/",
    ]);
  });

  it("is frozen, so a caller cannot widen or narrow it at runtime", () => {
    expect(Object.isFrozen(PACK_CONTENT_PATHS)).toBe(true);
  });
});

describe("selectImport", () => {
  it("finds the entry in a bare array", () => {
    expect(selectOrThrow([STALE_ENTRY], PACK_IMPORT_NAME).name).toBe(
      PACK_IMPORT_NAME
    );
  });

  it("returns null rather than guessing when the name is absent", () => {
    expect(
      selectImport({ imports: [STALE_ENTRY] }, "apicity-release")
    ).toBeNull();
    expect(selectImport({ imports: [] }, PACK_IMPORT_NAME)).toBeNull();
    expect(selectImport(null, PACK_IMPORT_NAME)).toBeNull();
    expect(selectImport({}, PACK_IMPORT_NAME)).toBeNull();
  });
});

describe("classifyPackFreshness", () => {
  const CASES: Array<[string, Record<string, unknown>, string, number]> = [
    [
      "the live stale city ac-1yyttm reported",
      {},
      PACK_FRESHNESS_VERDICT.STALE_CONTENT,
      1,
    ],
    [
      "a pin equal to main",
      { entry: FRESH_ENTRY },
      PACK_FRESHNESS_VERDICT.FRESH,
      0,
    ],
    [
      "a pin behind main with no watched path changed",
      { changedPaths: [] },
      PACK_FRESHNESS_VERDICT.STALE_PIN,
      1,
    ],
    [
      "no matching import entry",
      { entry: null },
      PACK_FRESHNESS_VERDICT.IMPORT_MISSING,
      1,
    ],
    [
      "an entry carrying no resolved pin commit",
      { entry: { name: PACK_IMPORT_NAME, constraint: "sha:whatever" } },
      PACK_FRESHNESS_VERDICT.IMPORT_MISSING,
      1,
    ],
    [
      "a pin this checkout cannot resolve",
      { pinReachable: false },
      PACK_FRESHNESS_VERDICT.PIN_UNREACHABLE,
      1,
    ],
    // Both fall-through stale branches used to be reachable with no head, and
    // both interpolated the missing commit straight into their repair line.
    [
      "an unresolvable main with watched content changed",
      { headCommit: null },
      PACK_FRESHNESS_VERDICT.HEAD_UNKNOWN,
      1,
    ],
    [
      "an unresolvable main with no watched path changed",
      { headCommit: null, changedPaths: [] },
      PACK_FRESHNESS_VERDICT.HEAD_UNKNOWN,
      1,
    ],
    [
      "gc absent from PATH",
      { gcAvailable: false },
      PACK_FRESHNESS_VERDICT.SKIPPED,
      0,
    ],
  ];

  for (const [label, overrides, verdict, exitCode] of CASES) {
    it(`reports ${verdict} (exit ${exitCode}) for ${label}`, () => {
      const result = classify(overrides);

      expect(result.verdict).toBe(verdict);
      expect(result.exitCode).toBe(exitCode);
    });
  }
});

describe("installedComparisonPath", () => {
  it("re-anchors a city cache path onto its repository-relative path", () => {
    expect(
      installedComparisonPath(
        `/root/.gc/cache/repos/c5dea1ea/${CHANGED_PACK_PATH}`
      )
    ).toBe(CHANGED_PACK_PATH);
  });

  it("returns null for a path under no watched entry", () => {
    expect(
      installedComparisonPath("/root/.gc/cache/repos/c5dea1ea/README.md")
    ).toBeNull();
    expect(installedComparisonPath("")).toBeNull();
  });
});
