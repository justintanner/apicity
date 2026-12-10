import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import cliPackage from "../../packages/cli/package.json";
import {
  buildRegistry,
  extractPathParams,
} from "../../packages/cli/src/registry";
import { PROVIDERS } from "../../packages/cli/src/providers";

function endpointProviders(): string[] {
  const tsv = readFileSync("scripts/endpoint-docs.tsv", "utf8");
  return [
    ...new Set(
      tsv
        .trim()
        .split("\n")
        .slice(1)
        .map((line) => line.split("\t")[0])
    ),
  ].sort();
}

describe("apicity CLI provider registry", () => {
  it("registers every endpoint-doc provider", () => {
    expect(Object.keys(PROVIDERS).sort()).toEqual(endpointProviders());
  });

  it("declares each registered provider package as a dependency", () => {
    const deps = cliPackage.dependencies as Record<string, string>;
    const missing = endpointProviders().filter(
      (provider) => !deps[`@apicity/${provider}`]
    );

    expect(missing).toEqual([]);
  });

  // Regression: `{query}` is a query-string placeholder, not a path segment.
  // Treating it as a path param used to make the call `fn(queryString, body)`
  // instead of `fn(req, signal)`, dropping every filter and crashing on a body
  // (`signal.addEventListener is not a function`). It must never be a path param.
  it("excludes the reserved {query} placeholder from path params", () => {
    expect(
      extractPathParams("https://api.binance.com/api/v3/klines{query}")
    ).toEqual([]);
    expect(
      extractPathParams("https://clob.polymarket.com/balance-allowance{query}")
    ).toEqual([]);
    // Real path params are still extracted.
    expect(
      extractPathParams("https://clob.polymarket.com/data/order/{orderID}")
    ).toEqual(["orderID"]);
  });

  it("resolves all TheSportsDB endpoint rows without credentials", async () => {
    const previous = process.env.THESPORTSDB_API_KEY;
    delete process.env.THESPORTSDB_API_KEY;

    try {
      const endpoints = await buildRegistry({
        enabledProviders: ["thesportsdb"],
      });

      expect(endpoints).toHaveLength(providerEndpointCount("thesportsdb"));
    } finally {
      restoreEnv("THESPORTSDB_API_KEY", previous);
    }
  });

  it("resolves all OpenLigaDB endpoint rows without credentials", async () => {
    const endpoints = await buildRegistry({ enabledProviders: ["openligadb"] });

    expect(endpoints).toHaveLength(providerEndpointCount("openligadb"));
  });
});

function restoreEnv(key: string, value: string | undefined): void {
  if (value === undefined) delete process.env[key];
  else process.env[key] = value;
}

function providerEndpointCount(provider: string): number {
  return endpointProvidersFromRows().filter((name) => name === provider).length;
}

function endpointProvidersFromRows(): string[] {
  const tsv = readFileSync("scripts/endpoint-docs.tsv", "utf8");
  return tsv
    .trim()
    .split("\n")
    .slice(1)
    .map((line) => line.split("\t")[0]);
}
