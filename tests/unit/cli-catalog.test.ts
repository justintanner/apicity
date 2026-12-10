import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  loadCatalog,
  findEntries,
  selectEntry,
} from "../../packages/cli/src/catalog";
import {
  isProviderConfigured,
  providerEnvVars,
  providerNames,
} from "../../packages/cli/src/credentials";
import { CliError } from "../../packages/cli/src/errors";
import {
  PROVIDERS,
  instantiateProvider,
} from "../../packages/cli/src/providers";

// AC-02: `apicity commands` must report every endpoint in the tsv, for every
// provider, whether or not a credential is present. Counts are derived from
// the tsv at test time (plan D-14) so adding an endpoint does not break this.

interface TsvRow {
  provider: string;
  dotPath: string;
  method: string;
}

function tsvRows(): TsvRow[] {
  return readFileSync("scripts/endpoint-docs.tsv", "utf8")
    .trim()
    .split("\n")
    .slice(1)
    .map((line) => {
      const [provider, dotPath, method] = line.split("\t");
      return { provider, dotPath, method };
    });
}

/** Every env var any provider reads, so a fixture can clear the whole surface. */
function allProviderEnvVars(): string[] {
  const names = new Set<string>(["POLYMARKET_SIGNATURE_TYPE"]);
  for (const provider of providerNames()) {
    for (const envVar of providerEnvVars(provider)) names.add(envVar);
  }
  return [...names];
}

// A sandbox home (ac-w7vzap F-10): with none, `loadCatalog` would read the real
// `~/.config/apicity/.env`, and a host whose file holds a vault and a token
// would report every provider configured.
const EMPTY_ENV: NodeJS.ProcessEnv = {
  HOME: mkdtempSync(join(tmpdir(), "apicity-catalog-home-")),
};

function fullEnv(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const name of allProviderEnvVars()) env[name] = `dummy-${name}`;
  // Polymarket validates this one against a fixed vocabulary on construction.
  env.POLYMARKET_SIGNATURE_TYPE = "0";
  return env;
}

/** s3 set only halfway: the factory needs both vars and answers null with one. */
function partialEnv(): NodeJS.ProcessEnv {
  return { OPENAI_API_KEY: "dummy-openai", S3_ACCESS_KEY_ID: "dummy-s3-id" };
}

const savedEnv = new Map<string, string | undefined>();

function applyEnv(fixture: NodeJS.ProcessEnv): void {
  for (const name of allProviderEnvVars()) {
    if (!savedEnv.has(name)) savedEnv.set(name, process.env[name]);
    const value = fixture[name];
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
}

afterEach(() => {
  for (const [name, value] of savedEnv) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  savedEnv.clear();
});

describe("apicity catalog", () => {
  it("reports both parameter kinds, and neither for a credential", async () => {
    const catalog = await loadCatalog({ env: fullEnv() });
    const find = (provider: string, dotPath: string, method: string) =>
      catalog.find(
        (entry) =>
          entry.provider === provider &&
          entry.dotPath === dotPath &&
          entry.method === method
      );

    expect(find("kie", "api.v1.generate.recordInfo", "GET")).toMatchObject({
      pathParams: ["taskId"],
      requestParams: [],
    });
    expect(find("s3", "buckets.create", "PUT")).toMatchObject({
      pathParams: [],
      requestParams: ["bucket"],
    });
    // telegram's {token} is the bot key: it belongs in neither list.
    expect(find("telegram", "sendMessage", "POST")).toMatchObject({
      pathParams: [],
      requestParams: [],
    });
  });

  it("shows a kind it has never heard of as paid", async () => {
    const { isBilledKind } = await import("../../packages/cli/src/catalog");

    expect(isBilledKind("free")).toBe(false);
    expect(isBilledKind("followup")).toBe(false);
    expect(isBilledKind("subscription")).toBe(false);
    expect(isBilledKind("metered")).toBe(true);
    expect(isBilledKind("accrual")).toBe(true);
    expect(isBilledKind("unpriced")).toBe(true);
    expect(isBilledKind("a-kind-added-later")).toBe(true);
  });
});

describe("endpoint selection", () => {
  it("reports an unknown endpoint as not_found", async () => {
    const catalog = await loadCatalog({ env: EMPTY_ENV });

    try {
      selectEntry(findEntries(catalog, "openai", "v1.nope"));
      expect.unreachable("expected a not_found error");
    } catch (err) {
      expect(err).toBeInstanceOf(CliError);
      expect((err as CliError).code).toBe("not_found");
      expect((err as CliError).exit).toBe(2);
    }
  });

  it("no (provider, dotPath, method) triple repeats, so --method always resolves", () => {
    const seen = new Set<string>();
    const duplicates: string[] = [];
    for (const row of tsvRows()) {
      const key = `${row.provider}\t${row.dotPath}\t${row.method}`;
      if (seen.has(key)) duplicates.push(key);
      seen.add(key);
    }

    expect(duplicates).toEqual([]);
  });
});

// `isProviderConfigured` exists so discovery never loads a provider package.
// It is only useful if it agrees with the factory it stands in for.
describe("isProviderConfigured mirrors instantiateProvider", () => {
  const fixtures: Array<[string, () => NodeJS.ProcessEnv]> = [
    ["nothing configured", () => EMPTY_ENV],
    ["everything configured", fullEnv],
    ["partially configured", partialEnv],
  ];

  for (const [label, build] of fixtures) {
    it(`agrees for every provider when ${label}`, async () => {
      const env = build();
      applyEnv(env);

      const disagreements: string[] = [];
      for (const [name, spec] of Object.entries(PROVIDERS)) {
        const predicted = isProviderConfigured(name, env);
        const instance = await instantiateProvider(name, spec);
        const actual = instance !== null;
        if (predicted !== actual) {
          disagreements.push(`${name}: predicted ${predicted}, got ${actual}`);
        }
      }

      expect(disagreements).toEqual([]);
    });
  }
});
