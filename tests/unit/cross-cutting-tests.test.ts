import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  CROSS_CUTTING_COST_SECONDS,
  CROSS_CUTTING_TESTS,
  crossCuttingCostNote,
  listCrossCuttingTests,
} from "../../scripts/lib/cross-cutting-tests.mjs";
import { repoRoot } from "../../scripts/lib/provider-scope.mjs";

// Recording-enumeration suite (walks the whole tests/recordings tree).
const RECORDING_ENUMERATION_TESTS = [
  "tests/integration/upload-recordings.test.ts",
  "tests/integration/multipart-recordings.test.ts",
] as const;

// Surface-inventory suite (compares committed TSVs to the live endpoint map).
const SURFACE_INVENTORY_TESTS = [
  "tests/unit/endpoint-cost-tiers.test.ts",
  "tests/unit/endpoint-billing.test.ts",
] as const;

// Source-pin suite (re-hashes cross-provider files against a frozen manifest).
const SOURCE_PIN_TESTS = [
  "tests/unit/kie-pricing-reconciliation.test.ts",
] as const;

// Registry-parity suite (compares cross-provider registries for key parity).
const REGISTRY_PARITY_TESTS = [
  "tests/unit/cost-slugs.test.ts",
  "tests/unit/cost-pricing.test.ts",
] as const;

// Doc-inventory suite (pins agent-facing prose to the repository itself).
const DOC_INVENTORY_TESTS = [
  "tests/unit/provider-inventory-docs.test.ts",
] as const;

// Credential-wiring suite (recording host must match the test's credential).
const CREDENTIAL_WIRING_TESTS = [
  "tests/unit/recording-credential-hosts.test.ts",
] as const;

// Export-surface suite (declared public types must be re-exported).
const EXPORT_SURFACE_TESTS = [
  "tests/unit/provider-export-surface.test.ts",
] as const;

// Namespace-shape suite (compares namespace shapes across sibling refs).
const NAMESPACE_SHAPE_TESTS = [
  "tests/unit/provider-namespace-shape.test.ts",
] as const;

// Namespace-shape CLI suite (drives the cross-ref command's own surface).
const NAMESPACE_SHAPE_CLI_TESTS = [
  "tests/unit/compare-namespace-shapes-cli.test.ts",
] as const;

// Recording-secrets suite (holds recorded request headers to the harness's
// redaction placeholders).
const RECORDING_SECRET_TESTS = [
  "tests/unit/har-request-secrets.test.ts",
] as const;

// One canonical phrase per category, matched against the `cross-cutting`
// enumeration in scripts/preflight-provider.mjs. This table is the single
// place a category rename has to touch: the docblock is prose, so nothing
// else keeps it in agreement with the taxonomy above (ac-j82r26).
const EXAMPLE_PROVENANCE_TESTS = [
  "tests/unit/examples-from-failed-exchanges.test.ts",
] as const;

const HAR_REPORT_TESTS = ["tests/unit/har-report-golden.test.ts"] as const;

// Recording-accuracy guard (a recorded bill against today's tables).
const RECORDING_ACCURACY_TESTS = [
  "tests/unit/cost-recording-accuracy.test.ts",
] as const;

// Test-time-limit guard (every suite wall-clock limit behind the scale knob).
const TIME_LIMIT_TESTS = ["tests/unit/test-time-limits.test.ts"] as const;

// Captured-failure suites (a provider rejection is caught locally or listed).
const CAPTURED_FAILURE_TESTS = [
  "tests/integration/captured-failures.test.ts",
] as const;

const CATEGORY_DOC_KEYWORDS = [
  {
    name: "HAR_REPORT_TESTS",
    tests: HAR_REPORT_TESTS,
    keyword: "har report golden",
  },
  {
    name: "CAPTURED_FAILURE_TESTS",
    tests: CAPTURED_FAILURE_TESTS,
    keyword: "captured payload failures",
  },
  {
    name: "EXAMPLE_PROVENANCE_TESTS",
    tests: EXAMPLE_PROVENANCE_TESTS,
    keyword: "example provenance",
  },
  {
    name: "RECORDING_ENUMERATION_TESTS",
    tests: RECORDING_ENUMERATION_TESTS,
    keyword: "recording-corpus allowlists",
  },
  {
    name: "SURFACE_INVENTORY_TESTS",
    tests: SURFACE_INVENTORY_TESTS,
    keyword: "endpoint-surface inventory",
  },
  {
    name: "SOURCE_PIN_TESTS",
    tests: SOURCE_PIN_TESTS,
    keyword: "cross-provider source pins",
  },
  {
    name: "REGISTRY_PARITY_TESTS",
    tests: REGISTRY_PARITY_TESTS,
    keyword: "cross-provider registry parity",
  },
  {
    name: "DOC_INVENTORY_TESTS",
    tests: DOC_INVENTORY_TESTS,
    keyword: "documentation inventories",
  },
  {
    name: "CREDENTIAL_WIRING_TESTS",
    tests: CREDENTIAL_WIRING_TESTS,
    keyword: "fal credential wiring",
  },
  {
    name: "EXPORT_SURFACE_TESTS",
    tests: EXPORT_SURFACE_TESTS,
    keyword: "provider export surface",
  },
  {
    name: "NAMESPACE_SHAPE_TESTS",
    tests: NAMESPACE_SHAPE_TESTS,
    keyword: "cross-ref namespace shape",
  },
  {
    name: "NAMESPACE_SHAPE_CLI_TESTS",
    tests: NAMESPACE_SHAPE_CLI_TESTS,
    keyword: "namespace-shape cli",
  },
  {
    name: "RECORDING_SECRET_TESTS",
    tests: RECORDING_SECRET_TESTS,
    keyword: "recorded request secrets",
  },
  {
    name: "RECORDING_ACCURACY_TESTS",
    tests: RECORDING_ACCURACY_TESTS,
    keyword: "recording accuracy",
  },
  {
    name: "TIME_LIMIT_TESTS",
    tests: TIME_LIMIT_TESTS,
    keyword: "test time limits",
  },
] as const;

const CATEGORIZED_TESTS: readonly string[] = CATEGORY_DOC_KEYWORDS.flatMap(
  (category) => [...category.tests]
);

function readRepoFile(relativePath: string): string {
  return fs.readFileSync(path.join(repoRoot, relativePath), "utf8");
}

function readCrossCuttingEnumeration(): string {
  const source = readRepoFile("scripts/preflight-provider.mjs");
  const paragraph =
    source.match(/^ \* Step `cross-cutting` runs[\s\S]*?(?=\n \*\n)/m)?.[0] ??
    "";
  // Strip the ` * ` prefix and collapse the hand-wrapping so a keyword split
  // across two comment lines still matches.
  return paragraph.replace(/^\s*\*\s?/gm, "").replace(/\s+/g, " ");
}

function backtickedTestPaths(prose: string): string[] {
  return [...prose.matchAll(/`(tests\/[^`]+\.test\.ts)`/g)].map(
    (match) => match[1]
  );
}

// The cost sentence names the membership its figure was measured at. Nothing
// pinned that word, so "ten-entry" outlived the eleventh entry added on
// 2026-08-31 (b6713144) until ac-iag7fk re-measured (ac-azt1ev).
const MEMBERSHIP_WORDS = [
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
  "thirteen",
  "fourteen",
  "fifteen",
  "sixteen",
  "seventeen",
  "eighteen",
  "nineteen",
  "twenty",
  "twenty-one",
  "twenty-two",
  "twenty-three",
  "twenty-four",
  "twenty-five",
  "twenty-six",
  "twenty-seven",
  "twenty-eight",
  "twenty-nine",
  "thirty",
];

function membershipPhrase(count: number): string {
  const word = MEMBERSHIP_WORDS[count - 8];
  if (word === undefined) {
    throw new Error(`no membership word for ${count}; extend MEMBERSHIP_WORDS`);
  }
  return `${word}-entry membership`;
}

function expectMembershipPhrase(
  claude: string,
  count = CROSS_CUTTING_TESTS.length
): void {
  const paragraph =
    claude
      .split(/\n\s*\n/)
      .find((entry) => entry.includes("<!-- cross-cutting-cost:start -->"))
      ?.replace(/\s+/g, " ") ?? "";
  const expected = membershipPhrase(count);
  expect(
    paragraph.match(/[\w-]+-entry membership/g),
    `the cost sentence must say "${expected}" exactly once; re-measure ` +
      "the block per the CROSS_CUTTING_COST_SECONDS docblock first"
  ).toEqual([expected]);
}

describe("cross-cutting repo-wide guard tests", () => {
  it("lists every categorized test, per category", () => {
    for (const { name, tests } of CATEGORY_DOC_KEYWORDS) {
      for (const relativePath of tests) {
        expect(CROSS_CUTTING_TESTS, name).toContain(relativePath);
      }
    }
  });

  it("categorizes every listed cross-cutting test", () => {
    const categorized = new Set<string>(CATEGORIZED_TESTS);
    const listed = new Set<string>(CROSS_CUTTING_TESTS);
    expect(
      CATEGORIZED_TESTS.length,
      "a path appears in two category lists"
    ).toBe(categorized.size);
    expect(
      CROSS_CUTTING_TESTS.filter((entry) => !categorized.has(entry)),
      "cross-cutting tests with no category list in this file"
    ).toEqual([]);
    expect(
      CATEGORIZED_TESTS.filter((entry) => !listed.has(entry)),
      "categorized paths absent from CROSS_CUTTING_TESTS"
    ).toEqual([]);
  });

  it("every listed test exists on disk", () => {
    for (const relativePath of listCrossCuttingTests()) {
      expect(
        fs.existsSync(path.join(repoRoot, relativePath)),
        relativePath
      ).toBe(true);
    }
  });

  it("recording-enumeration tests walk the whole recordings tree", () => {
    // Each recording-enumeration entry recursively walks the entire
    // tests/recordings corpus rather than a fixed provider subset.
    for (const relativePath of RECORDING_ENUMERATION_TESTS) {
      const source = readRepoFile(relativePath);
      expect(source, relativePath).toContain("../recordings");
      expect(source, relativePath).toContain("readdirSync");
    }
  });

  it("surface-inventory tests pin a committed endpoint-surface artifact", () => {
    // Inventory tests must reference their TSV so a missing row after
    // an endpoint landing fails the fast gate (ac-t2gfln).
    for (const relativePath of SURFACE_INVENTORY_TESTS) {
      const source = readRepoFile(relativePath);
      expect(source, relativePath).toContain(
        path.basename(relativePath).replace(".test.ts", ".tsv")
      );
    }
  });

  it("source-pin tests assert checksum-mismatch detection", () => {
    for (const relativePath of SOURCE_PIN_TESTS) {
      const source = readRepoFile(relativePath);
      expect(source, relativePath).toContain("source-checksum-mismatch");
    }
  });

  it("registry-parity tests compare two cross-provider registries", () => {
    for (const relativePath of REGISTRY_PARITY_TESTS) {
      const source = readRepoFile(relativePath);
      expect(source, relativePath).toContain("MODEL_SLUGS");
      expect(source, relativePath).toContain("PRICING");
    }
  });

  it("doc-inventory tests derive their inventory from the repository", () => {
    // A doc-inventory guard must read the provider tree rather than restate it,
    // which is the whole point of registering it here (ac-gk1mlr).
    for (const relativePath of DOC_INVENTORY_TESTS) {
      const source = readRepoFile(relativePath);
      expect(source, relativePath).toContain("readProviderNames");
      expect(source, relativePath).toContain("provider-inventory.mjs");
    }
  });

  it("credential-wiring tests pin a host-to-credential mapping", () => {
    for (const relativePath of CREDENTIAL_WIRING_TESTS) {
      const source = readRepoFile(relativePath);
      expect(source, relativePath).toContain("FAL_ADMIN_API_KEY");
      expect(source, relativePath).toContain("api.fal.ai");
    }
  });

  it("export-surface tests check declared namespaces against re-exports", () => {
    // The guard must drive the shared checker rather than restate the rule, so
    // the `*Namespace` contract has exactly one definition (ac-gvqa18).
    for (const relativePath of EXPORT_SURFACE_TESTS) {
      const source = readRepoFile(relativePath);
      expect(source, relativePath).toContain("export-surface.mjs");
      expect(source, relativePath).toContain("Namespace");
    }
  });

  it("namespace-shape tests compare shapes across refs", () => {
    // A single-tree reading of this invariant restates `tsc`: the shapes only
    // disagree between sibling refs, which is why this guard is registered
    // here rather than under a provider scope (ac-j4z1t1).
    for (const relativePath of NAMESPACE_SHAPE_TESTS) {
      const source = readRepoFile(relativePath);
      expect(source, relativePath).toContain("checkNamespaceCollisions");
      expect(source, relativePath).toContain("callable-with-children");
    }
  });

  it("namespace-shape CLI tests drive the command and pin its guards", () => {
    // A category of its own rather than a second slot in NAMESPACE_SHAPE_TESTS:
    // this entry drives the CLI (`main`, `parseArgs`, `resolveBase`), not the
    // detector, so it need not name the detector's collision vocabulary. What
    // it must hold are the two input guards that were false greens found by
    // review rather than by a gate (RF-1, RF-2).
    for (const relativePath of NAMESPACE_SHAPE_CLI_TESTS) {
      const source = readRepoFile(relativePath);
      expect(source, relativePath).toContain("compare-namespace-shapes.mjs");
      expect(source, relativePath).toContain("does not resolve");
    }
  });

  it("recording-secret tests hold the corpus to the harness's own table", () => {
    // The guard must walk the corpus with the shared finder and take the
    // header table from the harness that applies it, so the names and
    // placeholders have exactly one definition (ac-1zmydw).
    for (const relativePath of RECORDING_SECRET_TESTS) {
      const source = readRepoFile(relativePath);
      expect(source, relativePath).toContain("readdirSync");
      expect(source, relativePath).toContain("findUnredactedRequestSecrets");
      expect(source, relativePath).toContain('from "../harness"');
    }
  });

  it("captured-failure suites validate every failure HAR locally", () => {
    for (const relativePath of CAPTURED_FAILURE_TESTS) {
      const source = readRepoFile(relativePath);
      expect(source, relativePath).toContain('path.resolve("tests/failures")');
      expect(source, relativePath).toContain("passthrough.json");
      expect(source, relativePath).toContain("RUNTIME_VALIDATED");
      expect(source, relativePath).toContain("safeParse");
      expect(source, relativePath).toContain('"scrub", "--check"');
    }
  });

  it("har report golden pins real schema output byte-for-byte", () => {
    for (const path of HAR_REPORT_TESTS) {
      const source = readRepoFile(path);
      expect(source).toContain("runHarCommand");
      expect(source).toContain(".golden");
      expect(source).toContain("toBe(actual)");
    }
  });

  it("recording-accuracy guards hold recorded bills to the tables", () => {
    for (const relativePath of RECORDING_ACCURACY_TESTS) {
      const source = readRepoFile(relativePath);
      expect(source, relativePath).toContain("harCostCalls");
      expect(source, relativePath).toContain("ALLOWED");
      expect(source, relativePath).toContain("docs/cost-learning-pass-1.md");
    }
  });

  it("example provenance guards match exact payloads and validate statics", () => {
    for (const relativePath of EXAMPLE_PROVENANCE_TESTS) {
      const source = readRepoFile(relativePath);
      expect(source).toContain("exampleCandidate");
      expect(source).toContain("exchangeSucceeded");
      expect(source).toContain("isDeepStrictEqual");
      expect(source).toContain("safeParse");
    }
  });

  // The measured cost of the block was restated by hand in three files with
  // nothing keeping them in agreement (ac-vsx186). It now lives in one export;
  // these two cases are what keep the remaining prose copy honest.
  it("builds its cost sentence from the single source", () => {
    // One decimal, losslessly: toFixed(1) would round a two-decimal figure.
    expect(Number(CROSS_CUTTING_COST_SECONDS.toFixed(1))).toBe(
      CROSS_CUTTING_COST_SECONDS
    );
    expect(crossCuttingCostNote()).toContain(
      `${CROSS_CUTTING_COST_SECONDS.toFixed(1)}s`
    );
  });

  it("pins the .claude/CLAUDE.md cost figure and member list to this module", () => {
    const claude = readRepoFile(".claude/CLAUDE.md");

    const cost = claude.match(
      /<!-- cross-cutting-cost:start -->([\s\S]*?)<!-- cross-cutting-cost:end -->/
    );
    expect(
      cost,
      ".claude/CLAUDE.md has no cross-cutting-cost region"
    ).not.toBeNull();
    expect(Number(cost?.[1])).toBe(CROSS_CUTTING_COST_SECONDS);

    const region = claude.match(
      /<!-- cross-cutting-tests:start -->([\s\S]*?)<!-- cross-cutting-tests:end -->/
    );
    expect(
      region,
      ".claude/CLAUDE.md has no cross-cutting-tests region"
    ).not.toBeNull();
    const prose = region?.[1] ?? "";
    for (const relativePath of CROSS_CUTTING_TESTS) {
      expect(
        prose,
        `.claude/CLAUDE.md does not name ${relativePath}`
      ).toContain(relativePath);
    }
    // The other direction: prose naming a guard the registry no longer runs.
    const named = backtickedTestPaths(prose);
    expect(
      named.filter((entry) => !CROSS_CUTTING_TESTS.includes(entry))
    ).toEqual([]);
  });

  it("pins the cost sentence's membership word to CROSS_CUTTING_TESTS.length", () => {
    expectMembershipPhrase(readRepoFile(".claude/CLAUDE.md"));
  });

  it("tolerates wrapping the cost paragraph while rejecting changed membership", () => {
    const claude = readRepoFile(".claude/CLAUDE.md");
    const wrapped = claude.replace(/-entry membership/, "-entry\n  membership");
    expectMembershipPhrase(wrapped);
    const count = CROSS_CUTTING_TESTS.length;
    const wrong = wrapped.replace(
      membershipPhrase(count).split(" ")[0],
      membershipPhrase(count - 1).split(" ")[0]
    );
    expect(() => expectMembershipPhrase(wrong)).toThrow(
      membershipPhrase(count)
    );
  });

  it.each([21, 22, 29, 30])(
    "reads compound membership at %i entries",
    (count) => {
      const paragraph = `cost <!-- cross-cutting-cost:start -->1<!-- cross-cutting-cost:end -->s at ${membershipPhrase(count)}`;
      expectMembershipPhrase(paragraph, count);
      expect(() => expectMembershipPhrase(paragraph, count - 1)).toThrow();
    }
  );

  it("rejects a copy of the cost sentence with a perturbed membership word", () => {
    const claude = readRepoFile(".claude/CLAUDE.md");
    const count = CROSS_CUTTING_TESTS.length;
    const perturbed = claude.replace(
      membershipPhrase(count),
      membershipPhrase(count - 1)
    );
    expect(perturbed, "no membership phrase to perturb").not.toBe(claude);
    expect(() => expectMembershipPhrase(perturbed)).toThrow(
      membershipPhrase(count)
    );
  });

  it("names every cross-cutting category in the preflight docblock", () => {
    const prose = readCrossCuttingEnumeration();
    const listed = prose.match(/do not select consistently:([^.]*)\./)?.[1];
    expect(
      listed,
      "preflight docblock has no category enumeration"
    ).toBeDefined();

    const named = (listed ?? "")
      .split(/,|\band\b/)
      .map((entry) => entry.trim().toLowerCase())
      .filter(Boolean);
    for (const { name, keyword } of CATEGORY_DOC_KEYWORDS) {
      expect(named, `preflight docblock does not name ${name}`).toContain(
        keyword
      );
    }
    expect(
      named.filter(
        (entry) => !CATEGORY_DOC_KEYWORDS.some((c) => c.keyword === entry)
      ),
      "enumeration names a category with no keyword-table row"
    ).toEqual([]);

    // The other direction: a backticked guard path the registry no longer
    // runs. A backtick marks block MEMBERSHIP, so a pointer to a module that
    // is not itself a cross-cutting test — the guard file this case lives in,
    // for one — is named without backticks.
    const members = backtickedTestPaths(prose);
    expect(
      members.filter((entry) => !CROSS_CUTTING_TESTS.includes(entry)),
      "backticked test paths in the docblock must be CROSS_CUTTING_TESTS " +
        "members; name non-member modules unbackticked"
    ).toEqual([]);
  });

  it("filters tests already selected by a provider scope", () => {
    const [alreadySelected, ...remaining] = CROSS_CUTTING_TESTS;
    expect(
      listCrossCuttingTests({ alreadySelected: [alreadySelected] })
    ).toEqual(remaining);
  });

  it("never returns an empty selection when a scope covers every entry", () => {
    expect(
      listCrossCuttingTests({ alreadySelected: [...CROSS_CUTTING_TESTS] })
    ).toEqual(CROSS_CUTTING_TESTS);
  });

  it("returns a fresh copy so callers cannot mutate the source list", () => {
    const first = listCrossCuttingTests();
    first.push("tests/integration/should-not-persist.test.ts");
    expect(listCrossCuttingTests()).not.toContain(
      "tests/integration/should-not-persist.test.ts"
    );
  });

  it("keeps provider filters off both cross-cutting test runs", () => {
    const preflightSource = readRepoFile("scripts/preflight-provider.mjs");
    const preflightRun = preflightSource.match(
      /run\("cross-cutting repo-wide guard tests", "pnpm", \[[\s\S]*?\n\]\);/
    )?.[0];

    expect(preflightRun).toBeDefined();
    expect(preflightRun).toContain("...crossCuttingTests");
    expect(preflightRun).not.toContain("...passthrough");
    expect(preflightSource).toMatch(
      /run\(`test:provider \$\{provider\}`[\s\S]*?\.\.\.passthrough/
    );

    const affectedSource = readRepoFile("scripts/test-affected.mjs");
    const affectedRun = affectedSource.match(
      /run\("pnpm", \["run", "test:run", \.\.\.crossCutting[^\n]*\]\);/
    )?.[0];

    expect(affectedRun).toBeDefined();
    expect(affectedRun).not.toContain("...options.passthrough");
    expect(affectedSource).toContain(
      '["run", "test:provider", provider, ...options.passthrough]'
    );
  });
});
