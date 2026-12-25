import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { loadCatalog } from "../../packages/cli/src/catalog";
import {
  describeEndpoint,
  instantiateForIntrospection,
} from "../../packages/cli/src/discovery";
import { callEndpoint } from "../../packages/cli/src/invoke";
import {
  loadTsv,
  ownsMethodLeaf,
  resolveEndpoint,
  resolveEndpointFn,
  type EndpointFn,
} from "../../packages/cli/src/registry";
import {
  PAID_ENDPOINTS,
  isPaidEndpoint,
} from "../../packages/provider/cost/src/paid-endpoints";
import { createKie } from "../../packages/provider/kie/src/index";
import { createXai } from "../../packages/provider/xai/src/index";
import { scrubHar, type Har } from "@apicity/har";
import {
  planCalls,
  validateBodies,
  validateCapture,
} from "../../scripts/lib/har-promote-plan.mjs";

// Every catalog row must reach a function through the CLI's own resolver, so
// `apicity describe` has a schema and `apicity <provider> <dotPath>` can call
// it (ac-chttrw: 31 rows failed before sending). An exception needs a reasoned
// entry here and shows up in review.
const UNRESOLVED_ALLOWLIST = new Map<string, string>();

// Body-less POST, PUT, and PATCH endpoints that take only URL path parameters
// and/or AbortSignal (no request payload to validate). Every other POST, PUT,
// or PATCH catalog row MUST expose a runtime Zod `.schema`.
const BODYLESS_WRITE_ENDPOINTS = new Set([
  "anthropic POST v1.messages.batches.cancel",
  "dropbox POST users.getCurrentAccount",
  "elevenlabs POST v1.convai.agents.branches.rebase",
  "elevenlabs POST v1.convai.batchCalling.cancel",
  "elevenlabs POST v1.convai.batchCalling.retry",
  "elevenlabs POST v1.convai.conversations.analysis",
  "elevenlabs POST v1.convai.knowledgeBase.refresh",
  "elevenlabs POST v1.productions.orders.submit",
  "elevenlabs POST v1.singleUseToken",
  "elevenlabs POST v1.studio.projects.chapters.convert",
  "elevenlabs POST v1.studio.projects.convert",
  "elevenlabs POST v1.studio.projects.snapshots.archive",
  "elevenlabs POST v1.voices.pvc.samples.separateSpeakers",
  "fireworks POST inference.v1.accounts.deployments.undelete",
  "fireworks POST inference.v1.accounts.dpoJobs.resume",
  "fireworks POST inference.v1.accounts.evaluators.validateUpload",
  "fireworks POST inference.v1.accounts.reinforcementFineTuningJobs.resume",
  "fireworks POST inference.v1.accounts.rlorTrainerJobs.resume",
  "machgen POST api.v0.adapters.commit",
  "openai POST v1.batches.cancel",
  "openai POST v1.fineTuning.jobs.cancel",
  "openai POST v1.fineTuning.jobs.pause",
  "openai POST v1.fineTuning.jobs.resume",
  "openai POST v1.responses.cancel",
  "polymarket POST clob.auth.builderApiKey",
  "polymarket POST clob.heartbeats",
  "x POST v2.media.upload.finalize",
  "xai PATCH managementApi.v1.collections.documents",
  "xai POST v1.batches.cancel",
  "xai POST v1.files.publicUrl.revoke",
]);

const WRITE_METHODS = new Set(["POST", "PUT", "PATCH"]);

// The kie Suno tree is mounted at kie.suno, but its URLs (and so its dot paths)
// do not name it. These are the rows only the sub-provider fallback reaches.
const SUNO_ROOT_ROWS = [
  "GET api.v1.generate.recordInfo",
  "GET api.v1.lyrics.recordInfo",
  "GET api.v1.midi.recordInfo",
  "GET api.v1.mp4.recordInfo",
  "GET api.v1.vocalRemoval.recordInfo",
  "GET api.v1.voice.recordInfo",
  "GET api.v1.voice.validateInfo",
  "GET api.v1.wav.recordInfo",
  "POST api.v1.generate",
  "POST api.v1.generate.addInstrumental",
  "POST api.v1.generate.addVocals",
  "POST api.v1.generate.extend",
  "POST api.v1.generate.generatePersona",
  "POST api.v1.generate.getTimestampedLyrics",
  "POST api.v1.generate.mashup",
  "POST api.v1.generate.replaceSection",
  "POST api.v1.generate.sounds",
  "POST api.v1.generate.uploadCover",
  "POST api.v1.generate.uploadExtend",
  "POST api.v1.lyrics",
  "POST api.v1.midi.generate",
  "POST api.v1.mp4.generate",
  "POST api.v1.style.generate",
  "POST api.v1.vocalRemoval.generate",
  "POST api.v1.voice.checkVoice",
  "POST api.v1.voice.generate",
  "POST api.v1.voice.regenerate",
  "POST api.v1.voice.validate",
  "POST api.v1.wav.generate",
];

const instances = new Map<string, Promise<unknown>>();
function instance(provider: string): Promise<unknown> {
  if (!instances.has(provider))
    instances.set(provider, instantiateForIntrospection(provider));
  return instances.get(provider)!;
}

describe("catalog resolution", () => {
  it("resolves every endpoint-docs.tsv row, or names the reason", async () => {
    const unresolved: string[] = [];
    const viaSubProvider: string[] = [];
    // One function per upstream endpoint: two rows that differ in method or
    // URL and reach the same function mean one of them calls the wrong one
    // (ac-za4kjn: the rag-index overview row resolved to the document `get`).
    const endpointsByFn = new Map<EndpointFn, Set<string>>();
    const rows = await loadTsv();
    for (const row of rows) {
      const key = `${row.provider} ${row.method} ${row.dotPath}`;
      const result = resolveEndpoint(
        (await instance(row.provider)) as Record<string, unknown>,
        row.method,
        row.dotPath,
        { skipMethodLeaf: ownsMethodLeaf(rows, row) }
      );
      if (result.fn === null) {
        if (!UNRESOLVED_ALLOWLIST.has(key))
          unresolved.push(`${key} (${result.reason})`);
        continue;
      }
      const endpoint = `${row.provider} ${row.method} ${row.fullUrl
        .replace("{query}", "")
        .replace(/\/$/, "")}`;
      if (!endpointsByFn.has(result.fn))
        endpointsByFn.set(result.fn, new Set());
      endpointsByFn.get(result.fn)!.add(endpoint);
      if (result.via === "sub-provider")
        viaSubProvider.push(
          `${row.provider} ${result.root} ${row.method} ${row.dotPath}`
        );
    }
    expect(unresolved).toEqual([]);
    expect(
      [...endpointsByFn.values()]
        .filter((endpoints) => endpoints.size > 1)
        .map((endpoints) => [...endpoints].sort())
    ).toEqual([]);
    expect(viaSubProvider.sort()).toEqual(
      SUNO_ROOT_ROWS.map((row) => `kie suno ${row}`).sort()
    );
  }, 60_000);

  it("exposes a runtime .schema on every POST, PUT, and PATCH row except the body-less set", async () => {
    const seenWriteRows = new Set<string>();
    const missingSchema: string[] = [];
    const invalidSchema: string[] = [];
    const staleExemptions: string[] = [];

    const rows = await loadTsv();
    for (const row of rows) {
      if (!WRITE_METHODS.has(row.method)) continue;
      const key = `${row.provider} ${row.method} ${row.dotPath}`;
      seenWriteRows.add(key);

      const fn = resolveEndpointFn(
        (await instance(row.provider)) as Record<string, unknown>,
        row.method,
        row.dotPath,
        { skipMethodLeaf: ownsMethodLeaf(rows, row) }
      ) as EndpointFn | null;
      expect(fn, key).toBeTypeOf("function");

      const schema = fn?.schema as
        | { safeParse?: (input: unknown) => unknown }
        | undefined;
      if (schema === undefined) {
        if (!BODYLESS_WRITE_ENDPOINTS.has(key)) missingSchema.push(key);
        continue;
      }
      if (typeof schema.safeParse !== "function") {
        invalidSchema.push(key);
      }
      if (BODYLESS_WRITE_ENDPOINTS.has(key)) {
        staleExemptions.push(key);
      }
    }

    const unknownExemptions = [...BODYLESS_WRITE_ENDPOINTS].filter(
      (key) => !seenWriteRows.has(key)
    );

    expect(missingSchema).toEqual([]);
    expect(invalidSchema).toEqual([]);
    expect(staleExemptions).toEqual([]);
    expect(unknownExemptions).toEqual([]);
  }, 60_000);

  it("shows a JSON Schema in apicity describe for all six newly-schematized write endpoints", async () => {
    const cases: Array<{
      provider: string;
      method: string;
      dotPath: string;
      expectedProperties: string[];
      expectedRequired?: string[];
    }> = [
      {
        provider: "xai",
        method: "POST",
        dotPath: "v1.batches.requests",
        expectedProperties: ["batch_requests"],
        expectedRequired: ["batch_requests"],
      },
      {
        provider: "xai",
        method: "POST",
        dotPath: "managementApi.v1.collections.documents",
        expectedProperties: ["team_id", "fields"],
      },
      {
        provider: "xai",
        method: "POST",
        dotPath: "v1.files",
        expectedProperties: ["file", "filename", "purpose"],
        expectedRequired: ["file", "filename"],
      },
      {
        provider: "fireworks",
        method: "POST",
        dotPath: "inference.v1.accounts.supervisedFineTuningJobs.resume",
        expectedProperties: ["accountId", "jobId"],
        expectedRequired: ["accountId", "jobId"],
      },
      {
        provider: "polymarket",
        method: "PUT",
        dotPath: "clob.balanceAllowance",
        expectedProperties: ["asset_type", "token_id", "signature_type"],
        expectedRequired: ["asset_type"],
      },
      {
        provider: "polymarket",
        method: "POST",
        dotPath: "clob.auth.apiKey",
        expectedProperties: ["address", "signature", "timestamp", "nonce"],
        expectedRequired: ["address", "signature", "timestamp"],
      },
    ];

    for (const c of cases) {
      const description = await describeEndpoint(c.provider, c.dotPath, {
        method: c.method,
        loadProvider: (name) =>
          instance(name) as ReturnType<typeof instantiateForIntrospection>,
      });
      expect(
        description.schema,
        `${c.provider} ${c.method} ${c.dotPath}`
      ).toMatchObject({ type: "object" });
      const properties = (description.schema as Record<string, unknown>)
        .properties as Record<string, unknown>;
      for (const prop of c.expectedProperties) {
        expect(
          properties,
          `${c.provider} ${c.method} ${c.dotPath} property ${prop}`
        ).toHaveProperty(prop);
      }
      if (c.expectedRequired) {
        expect(
          (description.schema as Record<string, unknown>).required
        ).toEqual(c.expectedRequired);
      }
    }
  });

  it("refuses two sub-providers that serve one path, in either key order", () => {
    const first = Object.assign(async () => "a", {});
    const second = Object.assign(async () => "b", {});
    const trees = [
      {
        a: { post: { api: { x: first } } },
        b: { post: { api: { x: second } } },
      },
      {
        b: { post: { api: { x: second } } },
        a: { post: { api: { x: first } } },
      },
    ];
    for (const tree of trees) {
      expect(resolveEndpoint(tree, "POST", "api.x")).toEqual({
        fn: null,
        reason: "ambiguous",
        roots: ["a", "b"],
      });
      expect(resolveEndpointFn(tree, "POST", "api.x")).toBeNull();
    }
  });

  it("sorts every ambiguous root even when two roots alias a function", () => {
    const shared = async () => "shared";
    const other = async () => "other";
    const tree = {
      c: { post: { api: { x: shared } } },
      b: { post: { api: { x: other } } },
      a: { post: { api: { x: shared } } },
    };
    expect(resolveEndpoint(tree, "POST", "api.x")).toEqual({
      fn: null,
      reason: "ambiguous",
      roots: ["a", "b", "c"],
    });
  });

  it("plans a Suno promotion with the same nested accessor", async () => {
    let dir = join(import.meta.dirname, "../recordings");
    for (const prefix of ["kie_", "suno_", "generate-submit_"]) {
      dir = join(
        dir,
        readdirSync(dir).find((name) => name.startsWith(prefix))!
      );
    }
    const recording = JSON.parse(
      readFileSync(join(dir, "recording.har"), "utf8")
    ) as Har;
    const input = JSON.parse(recording.log.entries[0].request.postData!.text!);
    recording.log._apicity = {
      provider: "kie",
      endpoint: "api.v1.generate",
      input,
      outcome: "ok",
      callId: "suno-resolver-regression",
      apicityVersion: "test",
      runtime: "test",
      startedAt: recording.log.entries[0].startedDateTime,
      durationMs: 0,
    };
    const context = validateCapture(scrubHar(recording));
    validateBodies(context);
    const calls = await planCalls(context);
    expect(calls).toHaveLength(1);
    expect(`provider${calls[0].accessor}`).toBe(
      "provider.suno.post.api.v1.generate"
    );
    expect(calls[0].entries).toEqual([0]);
    expect(calls[0].paid).toBe(true);
  });

  it("accepts one function mounted under two keys", () => {
    const shared = Object.assign(async () => "s", {});
    const tree = {
      a: { post: { api: { x: shared } } },
      b: { post: { api: { x: shared } } },
    };
    const result = resolveEndpoint(tree, "POST", "api.x");
    expect(result.fn).toBe(shared);
  });

  it("never consults a sub-provider when a path strategy resolves", () => {
    const direct = Object.assign(async () => "d", {});
    const other = Object.assign(async () => "o", {});
    const tree = {
      post: { api: { x: direct } },
      a: { post: { api: { x: other } } },
    };
    expect(resolveEndpoint(tree, "POST", "api.x")).toEqual({
      fn: direct,
      via: "path",
    });
  });

  it("keeps method-leaf, callable-namespace and stream-leaf shapes", async () => {
    const del = Object.assign(async () => "del", {});
    const child = Object.assign(async () => "child", {});
    const parent = Object.assign(async () => "parent", { child });
    const tree = {
      delete: { api: { panels: { delete: del } } },
      post: { api: { generate: parent } },
    };
    expect(resolveEndpointFn(tree, "DELETE", "api.panels")).toBe(del);
    expect(resolveEndpointFn(tree, "POST", "api.generate")).toBe(parent);
    expect(resolveEndpointFn(tree, "POST", "api.generate.child")).toBe(child);
    const fal = (await instance("fal")) as Record<string, unknown>;
    const logs = resolveEndpointFn(fal, "POST", "v1.serverless.logs.stream");
    expect(typeof logs).toBe("function");
    expect((logs as EndpointFn).schema).toBeDefined();
  });

  it("names an ambiguous row when the CLI is asked to call it", async () => {
    const tree = {
      a: { post: { api: { x: async () => "a" } } },
      b: { post: { api: { x: async () => "b" } } },
    };
    await expect(
      callEndpoint(
        tree,
        {
          provider: "fake",
          dotPath: "api.x",
          method: "POST",
          fullUrl: "",
          docsUrl: "",
          pathParams: [],
          requestParams: [],
          paid: false,
          gated: false,
          gate: "none",
          billing: "free",
          configured: true,
        },
        []
      )
    ).rejects.toMatchObject({
      message: expect.stringContaining("resolves under a, b"),
    });
  });
});

describe("paid-gate invariants through the resolver (no network)", () => {
  function gated() {
    const calls: string[] = [];
    const fetch = (async (input: unknown) => {
      calls.push(String(input instanceof Request ? input.url : input));
      throw new Error("no network in this test");
    }) as unknown as typeof globalThis.fetch;
    const paygate = { secret: "catalog-resolution-test" };
    return {
      calls,
      kie: createKie({ apiKey: "k", fetch, paygate }) as unknown as Record<
        string,
        unknown
      >,
      xai: createXai({ apiKey: "k", fetch, paygate }) as unknown as Record<
        string,
        unknown
      >,
    };
  }

  it("refuses every paid endpoint without an OTP before any request", async () => {
    const env = gated();
    for (const { key } of PAID_ENDPOINTS) {
      const tree = key.provider === "kie" ? env.kie : env.xai;
      const fn = resolveEndpointFn(tree, key.method, key.dotPath);
      expect(fn, `${key.provider} ${key.method} ${key.dotPath}`).toBeTypeOf(
        "function"
      );
      await expect(
        (fn as EndpointFn)({}, undefined) as Promise<unknown>,
        `${key.provider} ${key.method} ${key.dotPath}`
      ).rejects.toMatchObject({ name: "PayGateError", code: "otp-missing" });
    }
    expect(env.calls).toEqual([]);
  });

  it("lets every unlisted Suno row reach the transport with the gate armed", async () => {
    const env = gated();
    for (const row of SUNO_ROOT_ROWS) {
      const [method, dotPath] = row.split(" ");
      if (isPaidEndpoint("kie", method, dotPath)) continue;
      const fn = resolveEndpointFn(env.kie, method, dotPath) as EndpointFn;
      const before = env.calls.length;
      const error = await Promise.resolve()
        .then(() => fn(method === "GET" ? "task-1" : { prompt: "p" }))
        .then(
          () => null,
          (e: unknown) => e as { name?: string }
        );
      expect(error?.name, row).not.toBe("PayGateError");
      expect(env.calls.length, row).toBe(before + 1);
    }
  });

  it("marks exactly the registry rows sdk-gated and every paid row gated in the CLI catalog", async () => {
    const homeDir = mkdtempSync(join(tmpdir(), "apicity-resolution-home-"));
    const catalog = await loadCatalog({ env: { HOME: homeDir } }).finally(() =>
      rmSync(homeDir, { recursive: true, force: true })
    );
    const mismatched = catalog.filter(
      (entry) =>
        (entry.gate === "sdk") !==
        isPaidEndpoint(entry.provider, entry.method, entry.dotPath)
    );
    expect(mismatched).toEqual([]);
    // A gated row is always shown as paid, and vice versa.
    expect(catalog.filter((entry) => entry.gated !== entry.paid)).toEqual([]);
    const sdkGatedRows = catalog
      .filter((entry) => entry.gate === "sdk")
      .map((e) => `${e.provider} ${e.method} ${e.dotPath}`);
    expect(sdkGatedRows.sort()).toEqual(
      PAID_ENDPOINTS.map(
        ({ key }) => `${key.provider} ${key.method} ${key.dotPath}`
      ).sort()
    );
  });
});
