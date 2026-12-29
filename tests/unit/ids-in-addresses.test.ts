import { describe, expect, it } from "vitest";

import {
  CALL_SHAPES,
  type CallShape,
} from "../../packages/cli/src/call-shapes";
import { PROVIDERS } from "../../packages/cli/src/providers";
import {
  loadTsv,
  type EndpointFn,
  type EndpointTsvRow,
} from "../../packages/cli/src/registry";
import { createFal } from "../../packages/provider/fal/src/index";
import { createPolymarket } from "../../packages/provider/polymarket/src/index";
import { createXai } from "../../packages/provider/xai/src/index";

// An id must stay in its own place in an address. When it is put there as it
// is, a slash, a question mark or a number sign in it makes the call reach
// another endpoint; a `.` or `..` segment is left untouched by
// encodeURIComponent and resolved by fetch as a step in the path. So this
// calls every function that takes an id with `a/b?c#d` and reads it back from
// the address, then calls every function that puts an id in the path with `.`,
// `..` (and `a/./b`, `a/../b` for path-like values) and requires nothing to be
// sent. An endpoint can have several: `fal.v1.queue.submit` and
// `fal.post.v1.queue.submit` build their addresses on their own.

type Options = Record<string, unknown>;
type Factory = (options: Options) => Record<string, unknown>;

const ID = "a/b?c#d";
const LAST_PART = "b?c#d";

// Values with slashes of their own. Their parts are escaped one by one.
const PATHS: Record<string, string[]> = {
  b2: ["key"],
  fal: ["endpoint_id", "file", "target_path"],
  kie: ["model"],
  s3: ["key"],
  simplefunctions: ["path"],
};

// These check the id and send nothing when it is wrong.
const REFUSE_THE_ID: Record<string, string[]> = {
  google: [
    "POST v1.projects.locations.publishers.google.models.fetchPredictOperation",
    "POST v1.projects.locations.publishers.google.models.generateContent",
    "POST v1.projects.locations.publishers.google.models.predictLongRunning",
  ],
  s3: [
    "GET buckets.createSession",
    "POST objectLambda.writeGetObjectResponse",
    "PUT objects.rename",
  ],
  youtube: ["GET transcripts", "GET videoMetadata"],
};

const S3_OPTIONS: Options = {
  accessKeyId: "made-up",
  secretAccessKey: "made-up",
  region: "us-east-1",
};
const OPTIONS: Record<string, Options> = {
  b2: S3_OPTIONS,
  polymarket: {
    clobApiKey: "made-up",
    clobApiSecret: Buffer.from("not a real secret").toString("base64"),
    clobApiPassphrase: "made-up",
    clobAddress: "0x19E7E376E7C213B7E7e7e46cc70A5dD086DAff2A",
  },
  s3: S3_OPTIONS,
};

const BRANCH = { database: { name: "n", owner: "o" }, name: "b" };
const BODY: Record<string, unknown> = {
  contents: [{ role: "user", parts: [{ text: "x" }] }],
  agent: "x",
  file: new Blob(["x"]),
  // One endpoint takes files as they are, another with a path to each.
  files: [Object.assign(new Blob(["x"]), { data: new Blob(["x"]), path: "x" })],
  from_branch: BRANCH,
  input: "x",
  mode: "GOVERNANCE",
  objectAttributes: [],
  objects: [],
  parts: [],
  payer: "Requester",
  retainUntilDate: "2030-01-01T00:00:00Z",
  sourceBucket: "bucket",
  sourceKey: "key",
  status: "ON",
  tagSet: [],
  to_branch: BRANCH,
};

interface Call {
  /** The names of the ids it is given. */
  names: string[];
  /** The arguments to try in turn, until one of them sends a request. */
  attempts: unknown[][];
}

function callWith(
  shape: CallShape,
  ids: CallShape["positional"],
  value = ID
): Call {
  const values: unknown[] = ids.map(() => value);
  const fields = shape.fields.map(({ property }) => property);
  const body = {
    ...BODY,
    ...Object.fromEntries(fields.map((f) => [f, value])),
  };
  for (const { index, param, type } of shape.arguments ?? []) {
    values[index] = BODY[param] ?? (type === "string[]" ? ["x"] : "x");
  }
  return {
    names: [...ids.map(({ param }) => param), ...fields],
    attempts: shape.arguments ? [values] : [[...values, body], values],
  };
}

// With all of its ids, and without the optional ones: a list and one of its
// items can be the same function.
function callsOf(shape: CallShape, value = ID): Call[] {
  const required = shape.positional.filter(({ optional }) => !optional);
  const calls = [callWith(shape, shape.positional, value)];
  if (required.length < shape.positional.length) {
    calls.push(callWith(shape, required, value));
  }
  return calls.filter(({ names }) => names.length > 0);
}

// S3 and B2 allow a single dot in a key and drop it (s3-request-address.test.ts).
function dotProbes(provider: string, names: string[]): string[] {
  const hasPath = names.some((name) => PATHS[provider]?.includes(name));
  const probes = [".", ".."];
  if (hasPath) {
    probes.push("a/../b");
    if (provider !== "s3" && provider !== "b2") probes.push("a/./b");
  }
  return probes;
}

function hasPathSegmentId(address: string): boolean {
  const segments = new URL(address).pathname.split("/").map(decodeURIComponent);
  return segments.some((part) => part === ID || part === LAST_PART);
}

function partsOf(address: string): string[] {
  const { pathname, searchParams } = new URL(address);
  return [
    ...pathname.split("/").map(decodeURIComponent),
    ...searchParams.values(),
  ];
}

function isInPlace(address: string, provider: string, names: string[]) {
  const parts = partsOf(address);
  const paths = names.filter((name) => PATHS[provider]?.includes(name));
  const whole = parts.filter((part) => part.includes(ID));
  const last = parts.filter((part) => part.includes(LAST_PART));
  return (
    whole.length >= names.length - paths.length && last.length >= names.length
  );
}

interface Sent {
  method: string;
  address: string;
}

type NamedFunction = [name: string, fn: EndpointFn];

function isNamespace(value: unknown): value is Record<string, unknown> {
  const isTree = typeof value === "object" || typeof value === "function";
  return isTree && value !== null && !("safeParse" in value);
}

function functionsIn(
  node: unknown,
  path: string[] = [],
  parents: unknown[] = []
): NamedFunction[] {
  // Some Fireworks functions hold themselves as `post`.
  if (!isNamespace(node) || parents.includes(node)) return [];
  const own: NamedFunction[] =
    typeof node === "function" ? [[path.join("."), node as EndpointFn]] : [];
  const nested = Object.entries(node).flatMap(([key, value]) =>
    functionsIn(value, [...path, key], [...parents, node])
  );
  return [...own, ...nested];
}

const VERBS = new Set(["delete", "get", "head", "patch", "post", "put"]);

// The endpoints a function can be: `post.v1.files`, `v1.files.post` and
// `v1.files` are all at `v1.files`.
function rowsAt(name: string, rows: EndpointTsvRow[]): EndpointTsvRow[] {
  const path = name.split(".");
  const isVerbLast = VERBS.has(path[path.length - 1]);
  const paths = isVerbLast ? [path, path.slice(0, -1)] : [path];
  const dotPaths = paths.flatMap((parts) =>
    [0, 1, 2].map((start) => parts.slice(start).join("."))
  );
  for (const dotPath of dotPaths) {
    const found = rows.filter((row) => row.dotPath === dotPath);
    if (found.length > 0) return found;
  }
  return [];
}

async function firstSent(
  fn: EndpointFn,
  { attempts }: Call,
  sent: Sent[]
): Promise<Sent | undefined> {
  for (const args of attempts) {
    sent.length = 0;
    await Promise.resolve()
      .then(() => fn(...args))
      .catch(() => undefined);
    if (sent.length > 0) return sent[0];
  }
  return undefined;
}

interface Result extends Sent {
  name: string;
  inPlace: boolean;
}

interface Summary {
  /** The functions that lose an id, with the request they send. */
  outOfPlace: string[];
  /** The endpoints that no function sends a request to. */
  silent: string[];
  /** Path-id calls that still sent a request for a `.` or `..` segment. */
  dotSent: string[];
}

// A list, and the DELETE of one of its items, are both at `v1.files`. So the
// results of an endpoint are those with its own method, if there are any.
function summarize(results: Map<string, Result[]>, dotSent: string[]): Summary {
  const all = [...results].map(([endpoint, found]) => {
    const own = found.filter(({ method }) => endpoint.startsWith(`${method} `));
    return { endpoint, found: own.length > 0 ? own : found };
  });
  const lost = all.flatMap(({ found }) => found.filter((one) => !one.inPlace));
  const silent = all.filter(({ found }) => found.length === 0);
  return {
    outOfPlace: lost.map((one) => `${one.name}: ${one.method} ${one.address}`),
    silent: silent.map(({ endpoint }) => endpoint).sort(),
    dotSent,
  };
}

async function checkProvider(provider: string): Promise<Summary> {
  const { importPath, factoryName, optionKey } = PROVIDERS[provider];
  const module = (await import(importPath)) as Record<string, unknown>;
  const sent: Sent[] = [];
  const client = (module[factoryName] as Factory)({
    ...(OPTIONS[provider] ?? { [optionKey || "apiKey"]: "made-up" }),
    fetch: async (input: string | URL, init?: RequestInit) => {
      sent.push({ method: init?.method ?? "GET", address: String(input) });
      return Response.json({});
    },
    timeout: 1000,
  });
  const rows = (await loadTsv()).filter((row) => row.provider === provider);
  const dotSent: string[] = [];

  async function resultsOf(
    [name, fn]: NamedFunction,
    shape: CallShape
  ): Promise<Result[]> {
    const calls = callsOf(shape);
    const results: Result[] = [];
    for (let i = 0; i < calls.length; i += 1) {
      const call = calls[i];
      const first = await firstSent(fn, call, sent);
      if (!first) continue;
      const inPlace = isInPlace(first.address, provider, call.names);
      results.push({ ...first, name, inPlace });
      if (!hasPathSegmentId(first.address)) continue;
      for (const probe of dotProbes(provider, call.names)) {
        const dotCall = callsOf(shape, probe)[i];
        const leaked = await firstSent(fn, dotCall, sent);
        if (leaked) {
          dotSent.push(`${name}(${probe}): ${leaked.method} ${leaked.address}`);
        }
      }
    }
    return results;
  }

  const results = new Map<string, Result[]>();
  for (const named of functionsIn(client)) {
    for (const { method, dotPath } of rowsAt(named[0], rows)) {
      const shape = CALL_SHAPES[`${provider}\t${method}\t${dotPath}`];
      const calls = shape && method !== "WS" ? callsOf(shape) : [];
      if (calls.length === 0) continue;
      const endpoint = `${method} ${dotPath}`;
      const known = results.get(endpoint) ?? [];
      results.set(endpoint, [...known, ...(await resultsOf(named, shape))]);
    }
  }
  return summarize(results, dotSent);
}

describe("an id in an address", () => {
  it.each(Object.keys(PROVIDERS))("stays in its place: %s", async (name) => {
    expect(await checkProvider(name)).toEqual({
      outOfPlace: [],
      silent: REFUSE_THE_ID[name] ?? [],
      dotSent: [],
    });
  });

  // The catalog does not name this directory, because it is optional.
  it("stays in its place: a directory in fal's serverless files", async () => {
    const addresses: string[] = [];
    const fal = createFal({
      apiKey: "made-up",
      fetch: async (input) => {
        addresses.push(String(input));
        return Response.json([]);
      },
    });

    await fal.v1.serverless.files.list({ dir: "a/b?c#d" });
    await fal.get.v1.serverless.files.list({ dir: "a/b?c#d" });

    const address = "https://api.fal.ai/v1/serverless/files/list/a/b%3Fc%23d";
    expect(addresses).toEqual([address, address]);

    for (const dir of [".", "..", "a/./b", "a/../b"]) {
      await expect(fal.v1.serverless.files.list({ dir })).rejects.toThrow();
      await expect(fal.get.v1.serverless.files.list({ dir })).rejects.toThrow();
    }
    expect(addresses).toEqual([address, address]);
  });

  it("refuses a .. document id on xAI collection delete before sending", async () => {
    const sent: string[] = [];
    const xai = createXai({
      apiKey: "made-up",
      managementApiKey: "made-up",
      fetch: async (input) => {
        sent.push(String(input));
        return Response.json({});
      },
    });

    await expect(
      xai.delete.managementApi.v1.collections.documents("col-1", "..")
    ).rejects.toThrow('"." or ".."');
    await expect(
      xai.delete.managementApi.v1.collections.documents("col-1", ".")
    ).rejects.toThrow('"." or ".."');
    expect(sent).toEqual([]);
  });

  it("refuses a .. order id on Polymarket before signing or sending", async () => {
    const signed: string[] = [];
    const sent: string[] = [];
    const polymarket = createPolymarket({
      clobL2HeaderSigner: async ({ requestPath }) => {
        signed.push(requestPath);
        return {
          address: "0x19E7E376E7C213B7E7e7e46cc70A5dD086DAff2A",
          signature: "sig",
          timestamp: "1",
          apiKey: "k",
          passphrase: "p",
        };
      },
      fetch: async (input) => {
        sent.push(String(input));
        return Response.json({});
      },
    });

    await expect(polymarket.get.clob.data.order("..")).rejects.toThrow(
      '"." or ".."'
    );
    expect(signed).toEqual([]);
    expect(sent).toEqual([]);
  });
});
