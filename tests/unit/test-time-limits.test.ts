import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  findUnscaledLimits,
  scanSource,
  TIME_LIMIT_THRESHOLD_MS,
  unscaledSites,
} from "../../scripts/lib/test-time-limits.mjs";
import { scaleTimeout } from "../time-scale";

// Every wall-clock limit the replay suite sets on itself goes through
// scaleTimeout() from tests/time-scale.ts, so APICITY_TEST_TIME_SCALE can widen
// all of them on a loaded machine. The 0.32.4 release gates failed on the city
// box five times on fixed limits (a 25 s child, three 120 s tests and Vitest's
// default 10 s hook) while every assertion held (ac-uqr6dv). This guard keeps
// the next fixed limit from slipping in: a test, hook, child-process, polling
// or config limit above TIME_LIMIT_THRESHOLD_MS that does not go through the
// helper fails here. The scanner and its rules live in
// scripts/lib/test-time-limits.mjs.

const repoRoot = path.resolve(__dirname, "../..");

interface AllowlistEntry {
  file: string;
  kind: "test" | "hook" | "child-process" | "poll" | "config";
  // The limit expression as the scanner prints it, whitespace collapsed.
  text: string;
  reason: string;
}

// A fixed limit that must NOT scale, with the reason. Empty today: provider
// timeouts under test are not limit sites at all, and the limits at or below
// the threshold (the 10 ms describe options of two kie bakeoff files) are
// under it. An entry that stops matching a live site fails the stale check.
const ALLOWLIST: readonly AllowlistEntry[] = [];

interface Site {
  kind: string;
  line: number;
  text: string;
  value: number | null;
  scaled: boolean;
}

function sitesOf(relativePath: string): Site[] {
  const text = readFileSync(path.join(repoRoot, relativePath), "utf8");
  return scanSource(relativePath, text) as Site[];
}

function isAllowed(
  file: string,
  site: { kind: string; text: string },
  allowlist: readonly AllowlistEntry[]
): boolean {
  return allowlist.some(
    (entry) =>
      entry.file === file &&
      entry.kind === site.kind &&
      entry.text === site.text
  );
}

describe("fixed wall-clock limits under tests/", () => {
  const unscaled = findUnscaledLimits(repoRoot) as Array<
    Site & { file: string }
  >;

  it("routes every test, hook, child and polling limit through scaleTimeout", () => {
    const offenders = unscaled
      .filter((site) => !isAllowed(site.file, site, ALLOWLIST))
      .map(
        (site) =>
          `${site.file}:${site.line} ${site.kind} limit ${site.text} ` +
          `(${site.value} ms): wrap it as scaleTimeout(${site.text}) from ` +
          `tests/time-scale.ts, or allowlist it here with a reason`
      );
    expect(offenders).toEqual([]);
  });

  it("names a reason for every allowlist entry and drops stale ones", () => {
    for (const entry of ALLOWLIST) {
      expect(entry.reason.trim(), `${entry.file} ${entry.text}`).not.toBe("");
      expect(
        unscaled.some(
          (site) =>
            site.file === entry.file &&
            site.kind === entry.kind &&
            site.text === entry.text
        ),
        `allowlist entry ${entry.file} ${entry.text} matches no unscaled ` +
          "limit; remove it"
      ).toBe(true);
    }
  });

  // The five files whose fixed limits failed the 0.32.4 release gates, and
  // the config they inherit from. Each limit is its value before ac-uqr6dv;
  // through scaleTimeout it is unchanged at the default scale and three
  // times larger at APICITY_TEST_TIME_SCALE=3. kie-pricing-reconciliation's
  // beforeAll sets no limit of its own: it runs under the config hookTimeout.
  const RELEASE_GATE_LIMITS: Record<string, Array<[string, number]>> = {
    "tests/vitest.integration.ts": [
      ["config", 30000],
      ["config", 10000],
    ],
    "tests/unit/har-promote.test.ts": [
      ["hook", 30000],
      ["test", 120000],
      ["test", 120000],
      ["test", 120000],
      ["test", 120000],
    ],
    "tests/unit/cli-har-report-smoke.test.ts": [["test", 120000]],
    "tests/unit/zod-compatibility.test.ts": [
      ["hook", 120000],
      ["test", 90000],
    ],
    "tests/unit/kie-feed-drift.test.ts": [
      ["child-process", 25000],
      ["test", 30000],
      ["test", 30000],
      ["test", 30000],
      ["test", 30000],
    ],
    "tests/unit/kie-pricing-reconciliation.test.ts": [],
  };

  it.each(Object.entries(RELEASE_GATE_LIMITS))(
    "keeps %s's limits at today's values and scales them",
    (file, expected) => {
      const sites = sitesOf(file).filter((site) => site.value !== null);
      expect(sites.map((site) => [site.kind, site.value])).toEqual(expected);
      for (const site of sites) {
        expect(site.scaled, `${file}:${site.line} ${site.text}`).toBe(true);
        const base = site.value as number;
        expect(scaleTimeout(base, 1)).toBe(base);
        expect(scaleTimeout(base, 3)).toBe(base * 3);
      }
    }
  );

  it("scales zod-compatibility's runAndReport child limits at the call", () => {
    const source = readFileSync(
      path.join(repoRoot, "tests/unit/zod-compatibility.test.ts"),
      "utf8"
    );
    // runAndReport passes its third argument to execFileSync as `timeout`, a
    // wrapper the scanner cannot see through, so the calls are pinned here.
    expect(
      source.match(/\],\s*scaleTimeout\((120000|90000)\)\s*\);/g)
    ).toHaveLength(2);
  });
});

describe("the limit scanner", () => {
  const scan = (source: string) =>
    unscaledSites(scanSource("example.test.ts", source)).map(
      (site: Site) => `${site.kind} ${site.text}`
    );

  it("reports bare test, hook, child and polling limits", () => {
    expect(
      scan(`
        it("a", async () => {}, 120000);
        it("b", { timeout: 60_000 }, async () => {});
        it.each([1, 2])("c %s", async () => {}, 30_000);
        it.skipIf(true)("d", () => {}, 45000);
        describe("e", () => {}, 20000);
        beforeAll(async () => {}, 120_000);
        afterEach(() => {}, { timeout: 5000 });
        execFileSync("node", [], { timeout: 25_000 });
        promisify(execFile)("node", [], { timeout: 25_000 });
        spawnSync("git", ["status"], { cwd: ".", timeout: 110_000 });
        await expect.poll(() => 1, { timeout: 10_000 }).toBe(1);
        await vi.waitFor(() => {}, 15000);
        export default { test: { testTimeout: 30000, hookTimeout: 10000 } };
      `)
    ).toEqual([
      "test 120000",
      "test 60_000",
      "test 30_000",
      "test 45000",
      "test 20000",
      "hook 120_000",
      "hook 5000",
      "child-process 25_000",
      "child-process 25_000",
      "child-process 110_000",
      "poll 10_000",
      "poll 15000",
      "config 30000",
      "config 10000",
    ]);
  });

  it("follows a same-file const to its value", () => {
    expect(
      scan(`
        const LIMIT = 2 * 60_000;
        const WINDOW = LIMIT + 5_000;
        it("a", async () => {}, WINDOW);
      `)
    ).toEqual(["test WINDOW"]);
  });

  it("accepts limits that go through scaleTimeout, directly or by const", () => {
    expect(
      scan(`
        const CHILD_TIMEOUT_MS = scaleTimeout(120_000);
        it("a", async () => {}, scaleTimeout(120000));
        it("b", async () => {}, CHILD_TIMEOUT_MS);
        beforeAll(async () => {}, scaleTimeout(30000));
        execFileSync("node", [], { timeout: CHILD_TIMEOUT_MS });
        export default { test: { testTimeout: scaleTimeout(30000) } };
      `)
    ).toEqual([]);
  });

  it("ignores provider timeouts, small limits and unknowable values", () => {
    expect(
      scan(`
        const provider = createFal({ apiKey, timeout: 900000 });
        kieRequest(url, { method: "GET", timeout: 30000 });
        new Promise((resolve) => setTimeout(resolve, 10000));
        describe("bakeoff", () => {}, 10);
        it("a", async () => {}, ${TIME_LIMIT_THRESHOLD_MS});
        it("b", async () => {}, IMPORTED_TIMEOUT_MS);
        function run(timeout: number) {
          return execFileSync("node", [], { timeout });
        }
      `)
    ).toEqual([]);
  });

  it("matches the allowlist on file, kind and expression text", () => {
    const allowlist: AllowlistEntry[] = [
      {
        file: "tests/unit/example.test.ts",
        kind: "test",
        text: "120000",
        reason: "example",
      },
    ];
    expect(
      isAllowed(
        "tests/unit/example.test.ts",
        { kind: "test", text: "120000" },
        allowlist
      )
    ).toBe(true);
    expect(
      isAllowed(
        "tests/unit/example.test.ts",
        { kind: "hook", text: "120000" },
        allowlist
      )
    ).toBe(false);
    expect(
      isAllowed(
        "tests/unit/other.test.ts",
        { kind: "test", text: "120000" },
        allowlist
      )
    ).toBe(false);
  });
});
