import { describe, expect, it } from "vitest";

import { PROVIDERS } from "../../packages/cli/src/providers";
import {
  loadTsv,
  ownsMethodLeaf,
  resolveEndpoint,
  type EndpointFn,
} from "../../packages/cli/src/registry";

// No error may quote the caller's credential: it ends up in logs and bug
// reports. Node's fetch quotes a header value with a line break inside and an
// address without a scheme, so this gives every endpoint of every provider a
// key read from a two-line file, then a base URL without https://.

type FactoryOptions = Record<string, unknown>;
type Factory = (options: FactoryOptions) => Record<string, unknown>;

const FIRST_LINE = "madeUpSecretAAAA";
const SECOND_LINE = "madeUpSecretBBBB";
const TWO_LINE_KEY = `${FIRST_LINE}\n${SECOND_LINE}\n`;

const S3_OPTIONS: FactoryOptions = {
  accessKeyId: FIRST_LINE,
  secretAccessKey: "secret",
  region: "us-east-1",
};

// Factories that take more than the one credential the CLI's table names. Every
// option listed is given the bad key in turn, with the others left good.
const CREDENTIALS: Record<string, FactoryOptions> = {
  b2: S3_OPTIONS,
  google: { apiKey: FIRST_LINE, oauthToken: FIRST_LINE },
  openf1: { accessToken: FIRST_LINE },
  polymarket: {
    clobApiKey: FIRST_LINE,
    clobApiSecret: Buffer.from("not a real secret").toString("base64"),
    clobApiPassphrase: FIRST_LINE,
    clobAddress: "0x19E7E376E7C213B7E7e7e46cc70A5dD086DAff2A",
  },
  s3: S3_OPTIONS,
};

// Not a credential, or used only to sign.
const KEPT_GOOD = new Set([
  "clobAddress",
  "clobApiSecret",
  "region",
  "secretAccessKey",
]);

function credentialsOf(provider: string): FactoryOptions {
  const { optionKey } = PROVIDERS[provider];
  return CREDENTIALS[provider] ?? { [optionKey || "apiKey"]: FIRST_LINE };
}

async function factoryOf(provider: string): Promise<Factory> {
  const { importPath, factoryName } = PROVIDERS[provider];
  const module = (await import(importPath)) as Record<string, unknown>;
  return module[factoryName] as Factory;
}

// What Node's fetch checks before it opens a connection, and nothing after it.
const checkOnly: typeof fetch = async (input, init) => {
  new Request(input, { ...init, duplex: "half" } as RequestInit);
  return Response.json({});
};

const BODY = {
  accountId: "a",
  bucket: "bucket",
  chat_id: 1,
  file: new Blob(["x"]),
  filename: "a.png",
  id: "x",
  input: {},
  jobId: "j",
  key: "k",
  messages: [],
  model: "m",
  name: "n",
  owner: "o",
  path: "/x",
  prompt: "p",
  query: "q",
  repo: "r",
  request_id: "x",
  text: "t",
  url: "https://example.invalid/x",
};
const ARGUMENTS = [
  [BODY],
  ["x", BODY],
  ["x", "y", BODY],
  ["x", "y", "z", BODY],
  ["x"],
  [],
];

function everythingIn(error: unknown): string {
  const parts = [String(error), JSON.stringify(error)];
  if (error instanceof Error) {
    parts.push(String(error.stack), String(error.cause));
  }
  const body = (error as { body?: unknown } | null)?.body;
  parts.push(String(body), JSON.stringify(body));
  return parts.join("\n");
}

async function quotedBy(call: () => unknown): Promise<string | null> {
  try {
    await call();
    return null;
  } catch (error) {
    const text = everythingIn(error);
    const quotes = text.includes(FIRST_LINE) || text.includes(SECOND_LINE);
    return quotes ? String(error) : null;
  }
}

async function quotesTheKey(fn: EndpointFn): Promise<string | null> {
  for (const args of ARGUMENTS) {
    const quoted = await quotedBy(() => fn(...args));
    if (quoted) return quoted;
  }
  return null;
}

async function quotingEndpoints(
  provider: string,
  options: FactoryOptions
): Promise<string[]> {
  const factory = await factoryOf(provider);
  let client: Record<string, unknown> = {};
  const refused = await quotedBy(() => {
    client = factory({ ...options, fetch: checkOnly, timeout: 1000 });
  });
  const rows = await loadTsv();
  const quoting: string[] = refused ? [`${provider} factory: ${refused}`] : [];
  for (const row of rows) {
    if (row.provider !== provider || row.method === "WS") continue;
    const { fn } = resolveEndpoint(client, row.method, row.dotPath, {
      skipMethodLeaf: ownsMethodLeaf(rows, row),
    });
    const quoted = fn && (await quotesTheKey(fn));
    if (quoted) quoting.push(`${row.method} ${row.dotPath}: ${quoted}`);
  }
  return quoting;
}

describe("errors do not quote the credential", () => {
  const providers = Object.keys(PROVIDERS);

  it.each(providers)("%s, with a key that has two lines", async (provider) => {
    const good = credentialsOf(provider);
    for (const option of Object.keys(good)) {
      if (KEPT_GOOD.has(option)) continue;
      const options = { ...good, [option]: TWO_LINE_KEY };
      expect(await quotingEndpoints(provider, options), option).toEqual([]);
    }
  });

  it.each(providers)("%s, with a base URL that has no scheme", async (name) => {
    const baseURL = name === "telegram" ? "host.invalid/bot{token}" : "host";
    const options = { ...credentialsOf(name), baseURL, baseUrl: baseURL };
    expect(await quotingEndpoints(name, options)).toEqual([]);
  });
});
