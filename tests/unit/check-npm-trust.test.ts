/**
 * `pnpm run check:npm-trust` (npm plan ac-ekwifd, section J; ac-0hjvkl).
 *
 * The script dispatches release.yml in preflight mode, so it is never run
 * here: these tests feed `classifyTrustRun` stubbed run results and check the
 * four exit codes (0 ok, 1 no working publisher, 2 GitHub or the registry
 * unreachable, 3 not on npm yet) and the argument handling.
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { repoRoot } from "../../scripts/lib/provider-scope.mjs";
import {
  MAX_PACKAGES,
  TRUST_EXIT,
  TRUST_TABLE_MODE,
  TRUST_TABLE_REF,
  TRUST_VERDICT,
  classifyTrustRow,
  classifyTrustRun,
  exitCodeForVerdicts,
  parseCheckArgs,
  parsePackageList,
  parseRunUrl,
  parseTrustTable,
  renderTrustMessage,
  runTrustCheck,
} from "../../scripts/lib/check-npm-trust.mjs";

const RUN_URL =
  "https://github.com/justintanner/apicity/actions/runs/123456789";
const DISPATCHED = { ok: true, runId: "123456789", url: RUN_URL };
const SUCCESS = { status: "completed", conclusion: "success" };
const FAILURE = { status: "completed", conclusion: "failure" };

interface Row {
  name: string;
  registry: number | null;
  exchange: number | null;
  detail?: string;
}

const ok = (name: string): Row => ({ name, registry: 200, exchange: 201 });

function table(rows: Row[], overrides: { mode?: string; ref?: string } = {}) {
  const parsed = parseTrustTable(
    JSON.stringify({
      schema: 1,
      mode: overrides.mode ?? TRUST_TABLE_MODE,
      ref: overrides.ref ?? TRUST_TABLE_REF,
      rows,
    })
  );
  if (parsed === null) throw new Error("table did not parse");
  return parsed;
}

const NAMES = ["@apicity/cli", "@apicity/fal", "@apicity/kie"];

function classify(
  rows: Row[],
  overrides: Record<string, unknown> = {}
): ReturnType<typeof classifyTrustRun> {
  return classifyTrustRun({
    requested: NAMES,
    dispatch: DISPATCHED,
    run: rows.some((row) => row.exchange !== 201) ? FAILURE : SUCCESS,
    table: table(rows),
    ...overrides,
  });
}

describe("classifyTrustRow", () => {
  const CASES: Array<[number | null, number | null, string]> = [
    [200, 201, TRUST_VERDICT.OK],
    [200, 400, TRUST_VERDICT.NO_PUBLISHER],
    [200, 401, TRUST_VERDICT.NO_PUBLISHER],
    [200, 403, TRUST_VERDICT.NO_PUBLISHER],
    [200, 404, TRUST_VERDICT.NO_PUBLISHER],
    [404, null, TRUST_VERDICT.NOT_ON_NPM],
    [404, 201, TRUST_VERDICT.NOT_ON_NPM],
    [200, null, TRUST_VERDICT.UNREACHABLE],
    [200, 500, TRUST_VERDICT.UNREACHABLE],
    [200, 429, TRUST_VERDICT.UNREACHABLE],
    [200, 200, TRUST_VERDICT.UNREACHABLE],
    [null, null, TRUST_VERDICT.UNREACHABLE],
    [503, 201, TRUST_VERDICT.UNREACHABLE],
  ];

  for (const [registry, exchange, verdict] of CASES) {
    it(`registry ${registry}, exchange ${exchange} is ${verdict}`, () => {
      expect(classifyTrustRow({ registry, exchange })).toBe(verdict);
    });
  }
});

describe("exitCodeForVerdicts", () => {
  it("is 0 only when every verdict is ok", () => {
    expect(exitCodeForVerdicts(["ok", "ok"])).toBe(0);
    expect(exitCodeForVerdicts(["ok", "unreachable"])).toBe(2);
  });

  it("proves nothing with no verdicts", () => {
    expect(exitCodeForVerdicts([])).toBe(2);
  });

  it("ranks a missing publisher over a missing package over an outage", () => {
    expect(
      exitCodeForVerdicts(["unreachable", "not-on-npm", "no-publisher"])
    ).toBe(1);
    expect(exitCodeForVerdicts(["unreachable", "not-on-npm", "ok"])).toBe(3);
    expect(exitCodeForVerdicts(["unreachable", "ok"])).toBe(2);
  });
});

describe("classifyTrustRun exit codes", () => {
  it("exits 0 when every package is on npm and its exchange answered 201", () => {
    const result = classify(NAMES.map(ok));

    expect(result.exitCode).toBe(TRUST_EXIT.OK);
    expect(result.exitCode).toBe(0);
    expect(result.verdict).toBe("ok");
    expect(renderTrustMessage(result)).toContain(RUN_URL);
    expect(renderTrustMessage(result)).toContain("3 packages: 3 ok.");
  });

  it("exits 1 when a package on npm has no working publisher", () => {
    const result = classify([
      ok("@apicity/cli"),
      {
        name: "@apicity/fal",
        registry: 200,
        exchange: 401,
        detail: "OIDC token exchange error - unauthorized",
      },
      ok("@apicity/kie"),
    ]);
    const message = renderTrustMessage(result);

    expect(result.exitCode).toBe(TRUST_EXIT.NO_PUBLISHER);
    expect(result.exitCode).toBe(1);
    expect(message).toMatch(/@apicity\/fal\s+200\s+401\s+no-publisher/);
    expect(message).toContain("no-publisher: npm has the package");
  });

  it("exits 2 when the registry did not answer", () => {
    const result = classify([
      ok("@apicity/cli"),
      { name: "@apicity/fal", registry: null, exchange: null },
      ok("@apicity/kie"),
    ]);

    expect(result.exitCode).toBe(TRUST_EXIT.UNREACHABLE);
    expect(result.exitCode).toBe(2);
    expect(renderTrustMessage(result)).toContain("not evidence");
  });

  it("exits 2 when the exchange answered 5xx", () => {
    const result = classify([
      ok("@apicity/cli"),
      { name: "@apicity/fal", registry: 200, exchange: 502 },
      ok("@apicity/kie"),
    ]);

    expect(result.exitCode).toBe(2);
  });

  it("exits 3 when a package is not on npm yet", () => {
    const result = classify([
      ok("@apicity/cli"),
      ok("@apicity/fal"),
      { name: "@apicity/kie", registry: 404, exchange: null },
    ]);

    expect(result.exitCode).toBe(TRUST_EXIT.NOT_ON_NPM);
    expect(result.exitCode).toBe(3);
    expect(renderTrustMessage(result)).toContain("not-on-npm: npm does not");
  });

  it("re-derives verdicts from statuses, not from the run's verdict column", () => {
    const parsed = parseTrustTable(
      JSON.stringify({
        schema: 1,
        mode: TRUST_TABLE_MODE,
        ref: TRUST_TABLE_REF,
        rows: NAMES.map((name) => ({
          name,
          registry: 200,
          exchange: name === "@apicity/fal" ? 401 : 201,
          verdict: "ok",
        })),
      })
    );

    expect(
      classifyTrustRun({
        requested: NAMES,
        dispatch: DISPATCHED,
        run: SUCCESS,
        table: parsed,
      }).exitCode
    ).toBe(1);
  });
});

describe("classifyTrustRun without a usable run", () => {
  it("exits 2 when the dispatch failed", () => {
    const result = classify(NAMES.map(ok), {
      dispatch: { ok: false, reason: "HTTP 403: Resource not accessible" },
      run: null,
      table: null,
    });

    expect(result.exitCode).toBe(2);
    expect(renderTrustMessage(result)).toContain(
      "could not dispatch release.yml"
    );
  });

  it("exits 2 when the run did not complete in time", () => {
    const result = classify(NAMES.map(ok), {
      run: { status: "queued", timedOut: true },
      table: null,
    });

    expect(result.exitCode).toBe(2);
    expect(renderTrustMessage(result)).toContain("did not complete");
  });

  it("exits 2 when the run was never read", () => {
    expect(classify(NAMES.map(ok), { run: null, table: null }).exitCode).toBe(
      2
    );
  });

  it("exits 2 when the run left no table (the branch guard failed, say)", () => {
    const result = classify(NAMES.map(ok), { run: FAILURE, table: null });

    expect(result.exitCode).toBe(2);
    expect(renderTrustMessage(result)).toContain("without a readable");
  });

  it("exits 2 when every row is ok but the run did not succeed", () => {
    const result = classify(NAMES.map(ok), {
      run: { status: "completed", conclusion: "cancelled" },
    });

    expect(result.exitCode).toBe(2);
    expect(renderTrustMessage(result)).toContain("concluded cancelled");
  });

  it("exits 2 when a requested package is missing from the table", () => {
    const result = classify([ok("@apicity/cli"), ok("@apicity/fal")]);

    expect(result.exitCode).toBe(2);
    expect(renderTrustMessage(result)).toContain(
      "missing from the run's table"
    );
  });

  it("never exits 0 when requested is empty", () => {
    const result = classify(NAMES.map(ok), { requested: [] });

    expect(result.exitCode).toBe(TRUST_EXIT.UNREACHABLE);
    expect(result.exitCode).toBe(2);
    expect(renderTrustMessage(result)).toContain("no public @apicity packages");
  });

  it("exits 2 when the table mode is not preflight or ref is not refs/heads/stable", () => {
    const wrongMode = classify(NAMES.map(ok), {
      table: {
        mode: "dry-run",
        ref: TRUST_TABLE_REF,
        rows: NAMES.map((name) => ({
          name,
          registry: 200,
          exchange: 201,
          detail: "",
        })),
      },
    });
    expect(wrongMode.exitCode).toBe(2);
    expect(renderTrustMessage(wrongMode)).toContain("not preflight");

    const wrongRef = classify(NAMES.map(ok), {
      table: {
        mode: TRUST_TABLE_MODE,
        ref: "refs/heads/main",
        rows: NAMES.map((name) => ({
          name,
          registry: 200,
          exchange: 201,
          detail: "",
        })),
      },
    });
    expect(wrongRef.exitCode).toBe(2);
    expect(renderTrustMessage(wrongRef)).toContain("refs/heads/stable");
  });

  it("still reports a definite miss when another row is unproven", () => {
    const result = classify([
      { name: "@apicity/cli", registry: null, exchange: null },
      { name: "@apicity/fal", registry: 200, exchange: 404 },
      ok("@apicity/kie"),
    ]);

    expect(result.exitCode).toBe(1);
  });
});

describe("parseTrustTable", () => {
  it("rejects anything that is not a preflight table on refs/heads/stable", () => {
    expect(parseTrustTable("not json")).toBeNull();
    expect(parseTrustTable("null")).toBeNull();
    expect(
      parseTrustTable(
        JSON.stringify({
          schema: 2,
          mode: TRUST_TABLE_MODE,
          ref: TRUST_TABLE_REF,
          rows: [],
        })
      )
    ).toBeNull();
    expect(
      parseTrustTable(
        JSON.stringify({
          schema: 1,
          mode: TRUST_TABLE_MODE,
          ref: TRUST_TABLE_REF,
        })
      )
    ).toBeNull();
    expect(
      parseTrustTable(
        JSON.stringify({
          schema: 1,
          rows: [{ name: "@apicity/fal", registry: 200, exchange: 201 }],
        })
      )
    ).toBeNull();
    expect(
      parseTrustTable(
        JSON.stringify({
          schema: 1,
          mode: "dry-run",
          ref: TRUST_TABLE_REF,
          rows: [{ name: "@apicity/fal", registry: 200, exchange: 201 }],
        })
      )
    ).toBeNull();
    expect(
      parseTrustTable(
        JSON.stringify({
          schema: 1,
          mode: "publish",
          ref: TRUST_TABLE_REF,
          rows: [{ name: "@apicity/fal", registry: 200, exchange: 201 }],
        })
      )
    ).toBeNull();
    expect(
      parseTrustTable(
        JSON.stringify({
          schema: 1,
          mode: TRUST_TABLE_MODE,
          ref: "refs/heads/main",
          rows: [{ name: "@apicity/fal", registry: 200, exchange: 201 }],
        })
      )
    ).toBeNull();
    expect(
      parseTrustTable(
        JSON.stringify({
          schema: 1,
          mode: TRUST_TABLE_MODE,
          ref: TRUST_TABLE_REF,
          rows: [{ name: "left-pad", registry: 200, exchange: 201 }],
        })
      )
    ).toBeNull();
    expect(
      parseTrustTable(
        JSON.stringify({
          schema: 1,
          mode: TRUST_TABLE_MODE,
          ref: TRUST_TABLE_REF,
          rows: [{ name: "@apicity/fal", registry: "200", exchange: 201 }],
        })
      )
    ).toBeNull();
  });

  it("keeps mode, ref and only the row fields the verdict needs", () => {
    expect(
      parseTrustTable(
        JSON.stringify({
          schema: 1,
          mode: TRUST_TABLE_MODE,
          ref: TRUST_TABLE_REF,
          rows: [
            { name: "@apicity/fal", registry: 200, exchange: 201, extra: "x" },
          ],
        })
      )
    ).toEqual({
      mode: TRUST_TABLE_MODE,
      ref: TRUST_TABLE_REF,
      rows: [
        { name: "@apicity/fal", registry: 200, exchange: 201, detail: "" },
      ],
    });
  });
});

describe("runTrustCheck orchestration", () => {
  it("starts the wait deadline after dispatch returns", async () => {
    let clock = 1_000_000;
    let seenDeadline = -1;

    const result = await runTrustCheck({
      requested: NAMES,
      timeoutMinutes: 1,
      now: () => clock,
      dispatch: async () => {
        // Simulate a slow gh workflow run taking the full 60s timeout.
        clock += 60_000;
        return DISPATCHED;
      },
      waitForRun: async (_runId, deadline) => {
        seenDeadline = deadline;
        expect(clock).toBeLessThan(deadline);
        return SUCCESS;
      },
      downloadTable: async () => table(NAMES.map(ok)),
    });

    expect(seenDeadline).toBe(1_120_000);
    expect(result.exitCode).toBe(0);
  });

  it("refuses an empty package list without calling dispatch", async () => {
    let dispatched = false;
    const result = await runTrustCheck({
      requested: [],
      timeoutMinutes: 10,
      dispatch: async () => {
        dispatched = true;
        return DISPATCHED;
      },
      waitForRun: async () => SUCCESS,
      downloadTable: async () => table(NAMES.map(ok)),
    });

    expect(dispatched).toBe(false);
    expect(result.exitCode).toBe(2);
  });
});

describe("parseRunUrl", () => {
  it("finds the run gh printed", () => {
    expect(
      parseRunUrl(
        `Created workflow_dispatch event for release.yml at stable\n${RUN_URL}\n`
      )
    ).toEqual({ runId: "123456789", url: RUN_URL });
  });

  it("returns null when gh printed no run URL", () => {
    expect(
      parseRunUrl("Created workflow_dispatch event for release.yml at stable")
    ).toBeNull();
  });
});

describe("parsePackageList and parseCheckArgs", () => {
  it("splits names on whitespace", () => {
    expect(parsePackageList(" @apicity/cli\n@apicity/fal  ")).toEqual({
      ok: true,
      names: ["@apicity/cli", "@apicity/fal"],
    });
    expect(parsePackageList("")).toEqual({ ok: true, names: [] });
  });

  it("refuses names outside the scope, odd characters and repeats", () => {
    for (const bad of [
      "left-pad",
      "@other/fal",
      "@apicity/Fal",
      "@apicity/fal;rm",
      "@apicity/$(id)",
      "@apicity/",
    ]) {
      expect(parsePackageList(bad).ok).toBe(false);
    }
    expect(parsePackageList("@apicity/fal @apicity/fal")).toEqual({
      ok: false,
      errors: ["named twice: @apicity/fal"],
    });
  });

  it("caps the list", () => {
    const names = Array.from(
      { length: MAX_PACKAGES + 1 },
      (_, index) => `@apicity/p${index}`
    );
    expect(parsePackageList(names.join(" ")).ok).toBe(false);
  });

  it("parses names and the timeout", () => {
    expect(parseCheckArgs([])).toEqual({ names: [], timeoutMinutes: 20 });
    expect(
      parseCheckArgs([
        "@apicity/fal",
        "--timeout-minutes",
        "30",
        "@apicity/kie",
      ])
    ).toEqual({ names: ["@apicity/fal", "@apicity/kie"], timeoutMinutes: 30 });
    expect(parseCheckArgs(["--timeout-minutes=5"])).toEqual({
      names: [],
      timeoutMinutes: 5,
    });
    expect(parseCheckArgs(["--help"])).toEqual({ help: true });
  });

  it("reports bad arguments for exit 64", () => {
    expect(TRUST_EXIT.USAGE).toBe(64);
    expect(parseCheckArgs(["--timeout-minutes", "0"]).error).toContain(
      "1 to 120"
    );
    expect(parseCheckArgs(["--timeout-minutes"]).error).toContain("1 to 120");
    expect(parseCheckArgs(["--timeout-minutes=10=foo"]).error).toContain(
      "1 to 120"
    );
    expect(parseCheckArgs(["--timeout-minutes="]).error).toContain("1 to 120");
    expect(parseCheckArgs(["--timeout-minutes= 10 "]).error).toContain(
      "1 to 120"
    );
    expect(parseCheckArgs(["--timeout-minutes=1e1"]).error).toContain(
      "1 to 120"
    );
    expect(parseCheckArgs(["--timeout-minutes=010"]).error).toContain(
      "1 to 120"
    );
    expect(parseCheckArgs(["--ref", "main"]).error).toContain("unknown option");
    expect(parseCheckArgs(["left-pad"]).error).toContain("not an @apicity");

    // End-to-end CLI exit code 64 on malformed --timeout-minutes=10=foo (no gh on PATH).
    const cli = spawnSync(
      process.execPath,
      [
        path.join(repoRoot, "scripts/check-npm-trust.mjs"),
        "--timeout-minutes=10=foo",
      ],
      { encoding: "utf8", env: { PATH: "" } }
    );
    expect(cli.status).toBe(64);
    expect(cli.stderr).toContain("--timeout-minutes");
  });
});
