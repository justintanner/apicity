import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  findMatchingRow,
  matchHarEntrySpanning,
  matchHarEntryStrict,
} from "../../scripts/lib/match-har-to-endpoint.mjs";

interface HarEntry {
  request: {
    method: string;
    url: string;
  };
}

interface EndpointRow {
  provider: string;
  dotPath: string;
  method: string;
  fullUrl: string;
  docsUrl: string;
}

function harEntry(url: string, method = "GET"): HarEntry {
  return {
    request: {
      method,
      url,
    },
  };
}

const catalog: EndpointRow[] = readFileSync("scripts/endpoint-docs.tsv", "utf8")
  .trim()
  .split("\n")
  .slice(1)
  .map((line) => {
    const [provider, dotPath, method, fullUrl, docsUrl] = line.split("\t");
    return { provider, dotPath, method, fullUrl, docsUrl };
  });

function catalogRow(provider: string, method: string, dotPath: string) {
  const row = catalog.find(
    (r) =>
      r.provider === provider && r.method === method && r.dotPath === dotPath
  );
  if (!row) throw new Error(`no catalog row ${provider} ${method} ${dotPath}`);
  return row;
}

describe("fal queue endpoint ids", () => {
  // fal endpoint ids are owner/model[/variant], and the queue rows put them in
  // the URL unencoded, so one `[^/]+` segment cannot match them (ac-bynay5).
  const base = "https://queue.fal.run/fal-ai/flux/dev";
  const request = "01a15e15-e01b-7052-af20-d94990a75498";

  it.each([
    ["POST", base, "v1.queue.submit"],
    [
      "POST",
      `${base}?fal_webhook=https%3A%2F%2Fexample.com`,
      "v1.queue.submit",
    ],
    ["GET", `${base}/requests/${request}/status`, "v1.queue.status"],
    ["GET", `${base}/requests/${request}`, "v1.queue.result"],
  ])("matches %s %s to fal %s", (method, url, dotPath) => {
    const entry = harEntry(url, method);
    const row = catalogRow("fal", method, dotPath);

    expect(matchHarEntryStrict(entry, row)).toBe(false);
    expect(matchHarEntrySpanning(entry, row)).toBe(true);
    expect(findMatchingRow(entry, [row], { provider: "fal" })).toBe(row);
    expect(findMatchingRow(entry, catalog, { provider: "fal" })).toBe(row);
    expect(findMatchingRow(entry, catalog)).toBe(row);
  });
});
