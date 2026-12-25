import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { endpointBilling, isPaidEndpoint } from "@apicity/cost";

import {
  loadCatalog,
  findEntries,
  selectEntry,
  type CatalogEntry,
} from "../../packages/cli/src/catalog";
import {
  isProviderConfigured,
  providerEnvVars,
  providerNames,
} from "../../packages/cli/src/credentials";
import { describeEndpoint } from "../../packages/cli/src/discovery";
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
  fullUrl: string;
  docsUrl: string;
}

function tsvRows(): TsvRow[] {
  return readFileSync("scripts/endpoint-docs.tsv", "utf8")
    .trim()
    .split("\n")
    .slice(1)
    .map((line) => {
      const [provider, dotPath, method, fullUrl = "", docsUrl = ""] =
        line.split("\t");
      return { provider, dotPath, method, fullUrl, docsUrl };
    });
}

function tsvCountsByProvider(): Map<string, number> {
  const counts = new Map<string, number>();
  for (const row of tsvRows()) {
    counts.set(row.provider, (counts.get(row.provider) ?? 0) + 1);
  }
  return counts;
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
  it("reports every tsv row, per provider and in total", async () => {
    const catalog = await loadCatalog({ env: fullEnv() });
    const expected = tsvCountsByProvider();

    expect(catalog).toHaveLength(tsvRows().length);
    expect(expected.size).toBe(providerNames().length);

    for (const [provider, count] of expected) {
      const entries = catalog.filter((entry) => entry.provider === provider);
      expect(entries.length, provider).toBe(count);
    }
  });

  // The whole point of reading a generated table rather than the provider
  // objects: discovery must not depend on what the caller has configured.
  it("reports the same endpoints with nothing configured", async () => {
    const configured = await loadCatalog({ env: fullEnv() });
    const bare = await loadCatalog({ env: EMPTY_ENV });

    expect(
      bare.map(
        (entry) => `${entry.provider}\t${entry.method}\t${entry.dotPath}`
      )
    ).toEqual(
      configured.map(
        (entry) => `${entry.provider}\t${entry.method}\t${entry.dotPath}`
      )
    );
    expect(bare.some((entry) => entry.configured)).toBe(true);
    expect(bare.some((entry) => !entry.configured)).toBe(true);
  });

  it("preserves tsv order", async () => {
    const catalog = await loadCatalog({ env: EMPTY_ENV });
    const rows = tsvRows();

    expect(catalog.map((entry) => entry.dotPath)).toEqual(
      rows.map((row) => row.dotPath)
    );
  });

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

  it("exposes no internal overload names in fullUrl or pathParams and shows create URL for chat completions", async () => {
    const catalog = await loadCatalog({ env: EMPTY_ENV });
    const internalRe = /Or[A-Z]/;

    const bad = catalog
      .filter(
        (entry) =>
          internalRe.test(entry.fullUrl) ||
          entry.pathParams.some((param) => internalRe.test(param))
      )
      .map((entry) => `${entry.provider} ${entry.method} ${entry.dotPath}`);

    expect(bad).toEqual([]);

    const chatPost = catalog.find(
      (entry) =>
        entry.provider === "openai" &&
        entry.method === "POST" &&
        entry.dotPath === "v1.chat.completions"
    );
    expect(chatPost).toMatchObject({
      fullUrl: "https://api.openai.com/v1/chat/completions",
      pathParams: ["id"],
    });
  });

  it("marks paid endpoints", async () => {
    const catalog = await loadCatalog({ env: fullEnv() });
    const paid = catalog.filter((entry) => entry.paid);

    expect(paid.length).toBeGreaterThan(0);
    expect(
      catalog.find(
        (entry) =>
          entry.provider === "kie" && entry.dotPath === "api.v1.jobs.createTask"
      )?.paid
    ).toBe(true);
  });

  // ac-e65yyk + ac-cbun15: `paid` is disclosure and comes from the reviewed
  // billing record (plus the registry); on an armed host every paid row is
  // `gated`; `gate` says whether the provider package ("sdk") or the CLI
  // ("cli") enforces it, or "none". Derived per row, so a new endpoint is
  // covered the moment its tsv row and billing record land.
  it("derives billing, paid, gated and gate for every row", async () => {
    const catalog = await loadCatalog({ env: fullEnv() });
    const unbilled = new Set(["free", "followup", "subscription"]);
    const wrong: string[] = [];

    for (const entry of catalog) {
      const { provider, method, dotPath } = entry;
      const billing = endpointBilling(provider, method, dotPath).kind;
      const inRegistry = isPaidEndpoint(provider, method, dotPath);
      const paid = inRegistry || !unbilled.has(billing);
      const gated = paid;
      const gate = inRegistry ? "sdk" : paid ? "cli" : "none";
      if (
        entry.billing !== billing ||
        entry.paid !== paid ||
        entry.gated !== gated ||
        entry.gate !== gate
      ) {
        wrong.push(`${provider} ${method} ${dotPath}`);
      }
    }

    expect(wrong).toEqual([]);
  });

  it.each([
    // sdk-gated and billed: the pay-gate registry
    ["kie", "POST", "api.v1.jobs.createTask", true, true, "sdk", "metered"],
    // sdk-gated, documented free (ruling ac-qky8c5): still shown as paid
    ["kie", "POST", "api.v1.voice.generate", true, true, "sdk", "free"],
    // billed outside the registry: cli-gated
    ["openai", "POST", "v1.embeddings", true, true, "cli", "metered"],
    ["fal", "POST", "veo3p1.textToVideo", true, true, "cli", "metered"],
    ["s3", "PUT", "objects.put", true, true, "cli", "metered"],
    [
      "fireworks",
      "POST",
      "inference.v1.accounts.deployments.create",
      true,
      true,
      "cli",
      "accrual",
    ],
    ["telegram", "POST", "sendGift", true, true, "cli", "unpriced"],
    // the first billed Nunchux submit (N04), metered per image
    [
      "nunchux",
      "POST",
      "v1.google.v1beta.interactions",
      true,
      true,
      "cli",
      "metered",
    ],
    // no charge at the call
    ["kie", "GET", "api.v1.jobs.recordInfo", false, false, "none", "followup"],
    [
      "kimicoding",
      "POST",
      "coding.v1.messages",
      false,
      false,
      "none",
      "subscription",
    ],
    ["nunchux", "GET", "v1.credits", false, false, "none", "free"],
    ["nunchux", "GET", "v1.alibaba.tasks", false, false, "none", "free"],
    [
      "nunchux",
      "GET",
      "v1.bytedance.contents.generations.tasks.retrieve",
      false,
      false,
      "none",
      "free",
    ],
  ] as const)(
    "%s %s %s reads paid=%s gated=%s gate=%s billing=%s",
    async (provider, method, dotPath, paid, gated, gate, billing) => {
      const catalog = await loadCatalog({ env: fullEnv() });
      const entry = catalog.find(
        (e) =>
          e.provider === provider &&
          e.method === method &&
          e.dotPath === dotPath
      );

      expect(entry).toMatchObject({ paid, gated, gate, billing });
    }
  );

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
  it("finds every method at one dotPath", async () => {
    const catalog = await loadCatalog({ env: EMPTY_ENV });
    const entries = findEntries(catalog, "openai", "v1.chat.completions");

    expect(entries.length).toBeGreaterThan(1);
    expect(selectEntry(entries, "post").method).toBe("POST");
  });

  it("is ambiguous, not arbitrary, when a dotPath carries several methods", async () => {
    const catalog = await loadCatalog({ env: EMPTY_ENV });
    const entries = findEntries(catalog, "openai", "v1.chat.completions");

    try {
      selectEntry(entries);
      expect.unreachable("expected an ambiguous error");
    } catch (err) {
      expect(err).toBeInstanceOf(CliError);
      expect((err as CliError).code).toBe("ambiguous");
      expect((err as CliError).exit).toBe(8);
    }
  });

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

  // RR-3 (ac-yrwwpi): a `--method` the dotPath does not answer is `not_found`
  // (exit 2), and the README's "Raised when" table says so. `v1.models`
  // answers no POST, so it is the absent-method case; `v1.chat.completions`
  // answers DELETE, GET and POST and must not be used as one.
  it("reports a method the dotPath does not answer as not_found", async () => {
    const catalog = await loadCatalog({ env: EMPTY_ENV });
    const entries = findEntries(catalog, "openai", "v1.models");
    expect(entries.length).toBeGreaterThan(0);
    expect(entries.map((entry) => entry.method)).not.toContain("POST");

    try {
      selectEntry(entries, "POST");
      expect.unreachable("expected a not_found error");
    } catch (err) {
      expect(err).toBeInstanceOf(CliError);
      expect((err as CliError).code).toBe("not_found");
      expect((err as CliError).exit).toBe(2);
      expect((err as CliError).message).toBe(
        "no POST endpoint at openai v1.models"
      );
      expect((err as CliError).hint).toContain("available: ");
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

  it("never ships ? or an invalid method or URL in endpoint-docs.tsv", () => {
    const validHttpMethods = new Set([
      "GET",
      "POST",
      "PUT",
      "DELETE",
      "PATCH",
      "HEAD",
    ]);
    const invalid: string[] = [];

    for (const row of tsvRows()) {
      const key = `${row.provider} ${row.dotPath}`;
      if (row.method === "WS") {
        if (!/^wss:\/\/\S+$/.test(row.fullUrl)) {
          invalid.push(`${key}: WS row has invalid URL ${row.fullUrl}`);
        }
        continue;
      }
      if (!validHttpMethods.has(row.method)) {
        invalid.push(`${key}: invalid method ${JSON.stringify(row.method)}`);
      }
      if (!/^https?:\/\/\S+$/.test(row.fullUrl)) {
        invalid.push(`${key}: invalid URL ${JSON.stringify(row.fullUrl)}`);
      }
    }

    expect(invalid).toEqual([]);
  });

  it("exposes youtube videoMetadata as GET with the oEmbed URL and youtube transcripts docs", async () => {
    const catalog = await loadCatalog({ env: EMPTY_ENV });
    const entry = selectEntry(
      findEntries(catalog, "youtube", "videoMetadata"),
      "GET"
    );
    expect(entry).toMatchObject({
      provider: "youtube",
      dotPath: "videoMetadata",
      method: "GET",
      fullUrl:
        "https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v={videoId}&format=json",
      docsUrl: "https://developers.google.com/youtube/player_parameters",
      pathParams: [],
      requestParams: ["videoId"],
    });

    const described = await describeEndpoint("youtube", "videoMetadata", {
      method: "GET",
      env: EMPTY_ENV,
    });
    expect(described.method).toBe("GET");
    expect(described.fullUrl).toBe(
      "https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v={videoId}&format=json"
    );

    const transcripts = selectEntry(
      findEntries(catalog, "youtube", "transcripts"),
      "GET"
    );
    expect(transcripts.docsUrl).toBe(
      "https://github.com/jdepoix/youtube-transcript-api"
    );
  });

  it("selects WS only when alone or asked for explicitly, without making POST+WS ambiguous", () => {
    const entry = (method: string, fullUrl: string): CatalogEntry => ({
      provider: "xai",
      dotPath: "v1.stt",
      method,
      fullUrl,
      docsUrl: "https://docs.x.ai/stt",
      pathParams: [],
      requestParams: [],
      paid: true,
      gated: true,
      gate: "cli",
      billing: "metered",
      configured: false,
    });
    const post = entry("POST", "https://api.x.ai/v1/stt");
    const get = entry("GET", "https://api.x.ai/v1/stt");
    const ws = entry("WS", "wss://api.x.ai/v1/stt");

    // POST + WS without --method picks POST regardless of order
    expect(selectEntry([post, ws])).toBe(post);
    expect(selectEntry([ws, post])).toBe(post);

    // WS alone without --method picks WS
    expect(selectEntry([ws])).toBe(ws);

    // Explicit --method WS selects the socket row even beside POST
    expect(selectEntry([post, ws], "WS")).toBe(ws);
    expect(selectEntry([post, ws], "ws")).toBe(ws);
    expect(selectEntry([ws], "WS")).toBe(ws);

    // Two HTTP methods stay ambiguous (with or without WS alongside)
    for (const group of [
      [get, post],
      [get, post, ws],
    ]) {
      try {
        selectEntry(group);
        expect.unreachable("expected an ambiguous error");
      } catch (err) {
        expect(err).toBeInstanceOf(CliError);
        expect((err as CliError).code).toBe("ambiguous");
        expect((err as CliError).exit).toBe(8);
      }
    }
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
