import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  classifyEndpoint,
  estimateEndpoint,
  extractActual,
} from "@apicity/cost";
import { entryToProviderExchange, type HarEntry } from "@apicity/har";

const RECORDING =
  "tests/recordings/firecrawl_121668940/scrape-hirebase-jobs-search_939654269/recording.har";

function recordedEntry(): HarEntry {
  const har = JSON.parse(readFileSync(RECORDING, "utf8")) as {
    log: { entries: HarEntry[] };
  };
  return har.log.entries[0]!;
}

describe("firecrawl billing", () => {
  it("meters a scrape in credits and reads credit usage for free", () => {
    const scrape = estimateEndpoint({
      provider: "firecrawl",
      method: "POST",
      dotPath: "v2.scrape",
      payload: JSON.parse(recordedEntry().request.postData!.text!) as Record<
        string,
        unknown
      >,
    });
    // Credits have no single USD value, so no USD estimate is quoted.
    expect(scrape).toMatchObject({
      status: "unavailable",
      usd: 0,
      billing: { kind: "metered", unit: "credits" },
    });
    expect(scrape.billing.reason).toContain(
      "jobs/search 2 per job returned (at most limit"
    );
    expect(classifyEndpoint("firecrawl", "POST", "v2.scrape")).toBe(
      "expensive"
    );

    const credit = estimateEndpoint({
      provider: "firecrawl",
      method: "GET",
      dotPath: "v2.team.creditUsage",
    });
    expect(credit).toMatchObject({
      status: "zero",
      usd: 0,
      billing: { kind: "free" },
    });
    expect(classifyEndpoint("firecrawl", "GET", "v2.team.creditUsage")).toBe(
      "cheap"
    );
  });

  it("reads the recorded charge as credits, not as a stated USD charge", () => {
    const actual = extractActual(
      entryToProviderExchange(recordedEntry(), { provider: "firecrawl" })
    );
    expect(actual.usage.credits).toBe(2);
    expect(actual.evidence).toEqual(["data.creditsCost"]);
    expect(actual.statedUsd).toBeNull();
    expect(actual.basis).toBe("usage-only");
    expect(actual.warnings.join(" ")).toContain(
      "USD value depends on the plan"
    );
  });
});
