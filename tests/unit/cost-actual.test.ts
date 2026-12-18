import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  compareCost,
  extractActual,
  mergeActuals,
  type ActualUsage,
  type CostActual,
  type ProviderExchange,
} from "@apicity/cost";
import { entryToProviderExchange, type HarEntry } from "@apicity/har";

// Reads committed recordings as files: no Polly, no network.
const ROOT = path.resolve(__dirname, "../recordings");
const FIELDS = path.resolve(__dirname, "../fixtures/cost-actual-fields.tsv");

function entries(pin: string): HarEntry[] {
  const har = JSON.parse(readFileSync(path.join(ROOT, pin), "utf8"));
  return har.log.entries;
}

function actuals(pin: string, provider: string): CostActual[] {
  return entries(pin).map((entry) =>
    extractActual(entryToProviderExchange(entry, { provider }))
  );
}

function one(pin: string, provider: string): CostActual {
  const [actual] = actuals(pin, provider);
  if (!actual) throw new Error(`no entries in ${pin}`);
  return actual;
}

function inlineExchange(
  overrides: Partial<ProviderExchange> & { provider: string; url: string }
): ProviderExchange {
  return {
    method: "POST",
    status: 200,
    requestBody: null,
    responseHeaders: {},
    responseBody: null,
    ...overrides,
  };
}

// The field map's paths, as the survey wrote them: a list index is "[]", and a
// header is "header:<name>".
function numericFields(value: unknown, prefix = ""): Map<string, number> {
  const out = new Map<string, number>();
  const visit = (node: unknown, at: string) => {
    if (Array.isArray(node)) {
      for (const item of node) visit(item, `${at}[]`);
    } else if (typeof node === "object" && node !== null) {
      for (const [key, child] of Object.entries(node)) {
        visit(child, at ? `${at}.${key}` : key);
      }
    } else if (typeof node === "number") {
      out.set(at, node);
    }
  };
  visit(value, prefix);
  return out;
}

function rawField(exchange: ProviderExchange, field: string) {
  if (field.startsWith("header:")) {
    const raw = exchange.responseHeaders[field.slice("header:".length)];
    return raw === undefined ? undefined : Number(raw);
  }
  const frames = Array.isArray(exchange.responseBody)
    ? exchange.responseBody
    : [exchange.responseBody];
  let found: number | undefined;
  for (const frame of frames) {
    found = numericFields(frame).get(field) ?? found;
  }
  return found;
}

interface FieldRow {
  provider: string;
  dotPathPattern: string;
  field: string;
  actualKey: string;
  recordingPin: string;
}

const STATED_CHECKS: Record<string, (raw: number, actual: CostActual) => void> =
  {
    cost_in_usd_ticks: (raw, actual) =>
      expect(actual.statedUsd).toBeCloseTo(raw / 1e10, 12),
    creditsConsumed: (raw, actual) => {
      expect(actual.usage.credits).toBe(raw);
      expect(actual.statedUsd).toBeCloseTo(raw * 0.005, 10);
    },
    credits_consumed: (raw, actual) => {
      expect(actual.usage.credits).toBe(raw);
      expect(actual.statedUsd).toBeCloseTo(raw * 0.005, 10);
    },
    generation_cost_micros: (raw, actual) =>
      expect(actual.statedListUsd).toBeCloseTo(raw / 1e6, 10),
    net_cost_micros: (raw, actual) =>
      expect(actual.statedUsd).toBeCloseTo(raw / 1e6, 10),
    // Inside a plan's quota it reads 0, which says no overage was billed.
    "fiat-cost-before-overages": (raw, actual) =>
      expect(actual.statedUsd).toBe(raw > 0 ? raw : null),
    cost: (raw, actual) => expect(actual.statedUsd).toBe(raw),
  };

const ALIASES = [
  ["input_tokens", "prompt_tokens"],
  ["output_tokens", "completion_tokens"],
  ["cached_tokens", "cache_read_input_tokens"],
];

const fieldRows: FieldRow[] = readFileSync(FIELDS, "utf8")
  .trim()
  .split("\n")
  .slice(1)
  .map((line) => {
    const [provider, dotPathPattern, field, actualKey, recordingPin] =
      line.split("\t") as [string, string, string, string, string];
    return { provider, dotPathPattern, field, actualKey, recordingPin };
  });

describe("extractActual reads every field in the survey's map", () => {
  it("has rows for every family that reports a field", () => {
    expect(new Set(fieldRows.map((row) => row.provider))).toEqual(
      new Set([
        "alibaba",
        "anthropic",
        "elevenlabs",
        "fal",
        "firecrawl",
        "fireworks",
        "google",
        "kie",
        "kimicoding",
        "machgen",
        "openai",
        "wavespeed",
        "xai",
        "zaicoding",
      ])
    );
  });

  it.each(fieldRows)(
    "$provider $field ($actualKey)",
    ({ provider, field, actualKey, recordingPin }) => {
      const hit = entries(recordingPin)
        .map((entry) => entryToProviderExchange(entry, { provider }))
        .find(
          (exchange) =>
            exchange.status >= 200 &&
            exchange.status < 300 &&
            rawField(exchange, field) !== undefined
        );
      if (!hit) throw new Error(`${field} not found in ${recordingPin}`);
      const raw = rawField(hit, field) as number;
      const actual = extractActual(hit);

      if (actualKey === "none") return;
      if (actualKey === "stated") {
        const leaf = field
          .replace(/^header:/, "")
          .split(".")
          .at(-1) as string;
        const check = STATED_CHECKS[leaf];
        if (!check) throw new Error(`no stated check for ${field}`);
        check(raw, actual);
        expect(actual.evidence).toContain(field);
        return;
      }

      const value = actual.usage[actualKey as keyof ActualUsage];
      // In a stream a later frame's usage replaces an earlier one, and some
      // bodies carry one count under two names (prompt_tokens and input_tokens).
      // Either way the extractor read this count through another path.
      if (!actual.evidence.includes(field)) {
        const leaf = field.split(".").at(-1) as string;
        const names = ALIASES.find((group) => group.includes(leaf)) ?? [leaf];
        expect(
          actual.evidence.some((seen) =>
            names.includes(seen.split(".").at(-1) as string)
          ),
          `${field} or an alias in ${actual.evidence.join(", ")}`
        ).toBe(true);
        expect(value).toBeTypeOf("number");
        return;
      }
      if (actualKey === "inputTokens" && field.endsWith("input_tokens")) {
        // Anthropic-shaped input is the uncached remainder, so the total adds
        // the cache counts. An OpenAI-shaped total already holds them.
        const { cacheReadInputTokens = 0, cacheWriteInputTokens = 0 } =
          actual.usage;
        expect([
          raw,
          raw + cacheReadInputTokens + cacheWriteInputTokens,
        ]).toContain(value);
      } else if (actualKey === "outputTokens") {
        // Google adds thoughts, and total_tokens can hold more than the field.
        expect(value).toBeGreaterThanOrEqual(raw);
      } else {
        expect(value).toBe(raw);
      }
    }
  );
});

describe("extractActual pins", () => {
  it.each([
    ["s3", "https://s3.us-east-1.amazonaws.com/b/k", "one request is the unit"],
    ["x", "https://api.x.com/2/tweets", "one request"],
    ["quo", "https://api.quo.com/v1/messages", "segment"],
    ["telegram", "https://api.telegram.org/bot/getMe", "no billing fields"],
  ])("%s has nothing to read and says so", (provider, url, phrase) => {
    const actual = extractActual(inlineExchange({ provider, url }));
    expect(actual.basis).toBe("none");
    expect(actual.usd).toBeNull();
    expect(actual.warnings.join(" ")).toContain(phrase);
  });

  it("WaveSpeed states nothing and names where the bill is", () => {
    const actual = extractActual(
      inlineExchange({
        provider: "wavespeed",
        url: "https://api.wavespeed.ai/api/v3/predictions/abc/result",
        method: "GET",
        responseBody: {
          data: { status: "completed", timings: { inference: 1200 } },
        },
      })
    );
    expect(actual.basis).toBe("none");
    expect(actual.settled).toBe(true);
    expect(actual.warnings.join(" ")).toContain("billings/search");
  });

  describe("a stream cut short", () => {
    it.each([
      [
        "kie",
        "https://api.kie.ai/gemini/v1/models/x:streamGenerateContent",
        [{ usageMetadata: { promptTokenCount: 4 } }],
      ],
      [
        "google",
        "https://aiplatform.googleapis.com/v1/publishers/google/models/m:generateContent",
        [{ usageMetadata: { promptTokenCount: 4 }, candidates: [{}] }],
      ],
    ])("is unsettled on %s too", (provider, url, responseBody) => {
      const actual = extractActual(
        inlineExchange({ provider, url, responseBody, bodyTruncated: true })
      );
      expect(actual.settled).toBe(false);
    });

    describe("a response cut mid-read", () => {
      const poll = "https://api.kie.ai/api/v1/jobs/recordInfo?taskId=t";
      const cut = {
        provider: "kie",
        url: poll,
        responseBody: null,
        bodyTruncated: true,
        responseCut: true,
      };

      it("keeps a charge its headers stated", () => {
        const actual = extractActual(
          inlineExchange({
            ...cut,
            provider: "elevenlabs",
            url: "https://api.elevenlabs.io/v1/speech-to-text",
            responseHeaders: { "fiat-cost-before-overages": "0.02" },
          })
        );
        expect(actual.statedUsd).toBe(0.02);
        expect(actual.settled).toBe(true);
      });
    });
  });

  describe("a charge the token rate cannot see fails the figure closed", () => {
    it("an OpenAI web search call", () => {
      const actual = actuals(
        "openai_3991279299/responses-web-search_2869815247/recording.har",
        "openai"
      )[0] as CostActual;
      expect(actual.usage.inputTokens).toBe(309);
      expect(actual.derivedUsd).toBeNull();
      expect(actual.basis).toBe("usage-only");
      expect(actual.warnings.join(" ")).toContain("web_search_call");
    });

    const anthropic = (usage: Record<string, unknown>, body = {}) =>
      extractActual(
        inlineExchange({
          provider: "anthropic",
          url: "https://api.anthropic.com/v1/messages",
          requestBody: { model: "claude-sonnet-4-6", ...body },
          responseBody: {
            usage: { input_tokens: 1000, output_tokens: 100, ...usage },
          },
        })
      );

    it.each([
      ["US-only inference", { inference_geo: "us" }, {}, "multiplier"],
      [
        "a web search",
        { server_tool_use: { web_search_requests: 1 } },
        {},
        "server tool",
      ],
      ["fast mode", {}, { speed: "fast" }, "fast mode"],
    ])("Anthropic %s", (_name, usage, body, phrase) => {
      const actual = anthropic(usage, body);
      expect(actual.derivedUsd).toBeNull();
      expect(actual.warnings.join(" ")).toContain(phrase);
    });
  });

  describe("per-unit rows", () => {
    it("keeps Wan usage in seconds without deriving USD for a Token Plan origin", () => {
      const pin = "alibaba_1329897167/wan-3-0-video_2937673442/recording.har";
      const parts = entries(pin).map((entry) => {
        const exchange = entryToProviderExchange(entry, {
          provider: "alibaba",
        });
        const url = new URL(exchange.url);
        url.hostname = "token-plan.ap-southeast-1.maas.aliyuncs.com";
        return extractActual({ ...exchange, url: url.href });
      });
      const merged = mergeActuals(parts);
      expect(merged.usage.seconds).toBe(2);
      expect(merged.derivedUsd).toBeNull();
      expect(merged.basis).toBe("usage-only");
      expect(merged.warnings.join()).toMatch(/plan credits.*Usage/i);
    });
  });
});

describe("settled", () => {
  const kie = actuals(
    "kie_2079838932/bytedance-seedance-2-4k_1424029474/recording.har",
    "kie"
  );

  it("KIE createTask and in-flight polls are not settled", () => {
    expect(kie[0]?.settled).toBe(false);
    // An in-flight poll already states the final bill, but the task is not over.
    expect(kie[1]?.settled).toBe(false);
    expect(kie[1]?.statedUsd).toBe(4.16);
  });

  it("reads the other KIE routes' words and numbers", () => {
    const poll = (url: string, data: Record<string, unknown>) =>
      extractActual(
        inlineExchange({
          provider: "kie",
          method: "GET",
          url: `https://api.kie.ai${url}`,
          responseBody: { code: 200, data },
        })
      ).settled;
    const wav = "/api/v1/wav/record-info";
    expect(poll(wav, { successFlag: "PENDING" })).toBe(false);
    expect(poll(wav, { successFlag: "SUCCESS" })).toBe(true);
    expect(poll(wav, { successFlag: "GENERATE_WAV_FAILED" })).toBe(true);
    const cover = "/api/v1/suno/cover/record-info";
    expect(poll(cover, { successFlag: 2 })).toBe(false);
    expect(poll(cover, { successFlag: 3 })).toBe(true);
    const veo = "/api/v1/veo/record-info";
    expect(poll(veo, { successFlag: 2 })).toBe(true);
    const voice = "/api/v1/voice/record-info";
    expect(poll(voice, { status: "wait_processing" })).toBe(false);
    expect(poll(voice, { status: "processing_validate" })).toBe(false);
    expect(poll(voice, { status: "processing_validate_fail" })).toBe(true);
    expect(poll(voice, { status: "success" })).toBe(true);
    expect(poll(voice, { status: "fail" })).toBe(true);
  });

  it("a 4xx ends the call, and a 429 or 5xx may pass", () => {
    const failed = (status: number, provider: string, url: string) =>
      extractActual(inlineExchange({ provider, url, status }));
    const generate = "https://api.machgen.ai/api/v0/generate";
    const result = "https://queue.fal.run/fal-ai/flux/requests/r";
    expect(failed(400, "machgen", generate).settled).toBe(true);
    expect(failed(422, "fal", result).settled).toBe(true);
    expect(failed(429, "machgen", generate).settled).toBe(false);
    expect(failed(503, "machgen", generate).settled).toBe(false);
    const invalidKey = one(
      "machgen_3663587242/invalid-key_2715742494/recording.har",
      "machgen"
    );
    expect(invalidKey.settled).toBe(true);
    expect(invalidKey.warnings.join(" ")).not.toContain("no final usage");
  });

  it("a MachGen receipt that answers 409 is still pending", () => {
    const running = extractActual(
      inlineExchange({
        provider: "machgen",
        method: "GET",
        url: "https://api.machgen.ai/api/v0/tasks/t",
        responseBody: { status: "RUNNING" },
      })
    );
    const receipt = extractActual(
      inlineExchange({
        provider: "machgen",
        method: "GET",
        status: 409,
        url: "https://api.machgen.ai/api/v0/tasks/t/billing",
        responseBody: { detail: "not finished" },
      })
    );
    expect(receipt.settled).toBe(false);
    expect(mergeActuals([running, receipt]).settled).toBe(false);
  });

  it("a Fireworks job settles when its state is final", () => {
    const job = (state: string) =>
      extractActual(
        inlineExchange({
          provider: "fireworks",
          method: "GET",
          url: "https://api.fireworks.ai/v1/accounts/a/batchInferenceJobs/j",
          responseBody: { state, jobProgress: { inputTokens: 5 } },
        })
      ).settled;
    expect(job("JOB_STATE_RUNNING")).toBe(false);
    expect(job("JOB_STATE_WRITING_RESULTS")).toBe(false);
    expect(job("JOB_STATE_COMPLETED")).toBe(true);
    expect(job("JOB_STATE_FAILED")).toBe(true);
  });
});

describe("mergeActuals", () => {
  it("a fal submit, status and result ends with billableUnits", () => {
    const merged = mergeActuals(
      actuals(
        "fal_2801268556/flux-3-klein-base-trainer-edit_546531/recording.har",
        "fal"
      )
    );
    expect(merged.settled).toBe(true);
    expect(merged.usage.billableUnits).toBe(211);
    expect(merged.model).toBe("blackforestlabs/flux-3/klein/base/trainer/edit");
    expect(merged.warnings).toEqual([
      "x-fal-billable-units is in fal's own unit, so no USD figure is derived",
    ]);
  });

  it.each([
    [
      "kie",
      "kie_2079838932/bytedance-seedance-2-5-draft_83551116/recording.har",
    ],
    [
      "machgen",
      "machgen_3663587242/minimax-h3-upscale_2427716702/recording.har",
    ],
  ])("warns when %s parts look like two calls", (provider, pin) => {
    const merged = mergeActuals(actuals(pin, provider));
    expect(merged.warnings.join(" ")).toContain("more than one call");
  });

  it("sums billing receipts across MachGen multi-task n > 1 task_ids", () => {
    const submit = extractActual(
      inlineExchange({
        provider: "machgen",
        url: "https://api.machgen.ai/api/v0/generate",
        requestBody: {
          model: "GPT-Image-2",
          task_type: "T2I",
          n: 2,
          image_config: { width: 1280, height: 544 },
          optimization_level: "EXPRESS",
        },
        responseBody: { task_id: "t1", task_ids: ["t1", "t2"] },
      })
    );
    const poll1 = extractActual(
      inlineExchange({
        provider: "machgen",
        method: "GET",
        url: "https://api.machgen.ai/api/v0/tasks/t1",
        responseBody: {
          task_id: "t1",
          status: "COMPLETED",
          metadata: { model: "GPT-Image-2" },
        },
      })
    );
    const running2 = extractActual(
      inlineExchange({
        provider: "machgen",
        method: "GET",
        url: "https://api.machgen.ai/api/v0/tasks/t2",
        responseBody: {
          task_id: "t2",
          status: "RUNNING",
          metadata: { model: "GPT-Image-2" },
        },
      })
    );
    const poll2 = extractActual(
      inlineExchange({
        provider: "machgen",
        method: "GET",
        url: "https://api.machgen.ai/api/v0/tasks/t2",
        responseBody: {
          task_id: "t2",
          status: "COMPLETED",
          metadata: { model: "GPT-Image-2" },
        },
      })
    );
    const bill1 = extractActual(
      inlineExchange({
        provider: "machgen",
        method: "GET",
        url: "https://api.machgen.ai/api/v0/tasks/t1/billing",
        responseBody: {
          task_id: "t1",
          generation_cost_micros: 1385,
          generation_credit_micros: 208,
          net_cost_micros: 1177,
        },
      })
    );
    const bill2 = extractActual(
      inlineExchange({
        provider: "machgen",
        method: "GET",
        url: "https://api.machgen.ai/api/v0/tasks/t2/billing",
        responseBody: {
          task_id: "t2",
          generation_cost_micros: 1385,
          generation_credit_micros: 208,
          net_cost_micros: 1177,
        },
      })
    );

    // Unsettled while t2 is still running, even if t1 already has a receipt.
    const pending = mergeActuals([submit, poll1, bill1, running2]);
    expect(pending.settled).toBe(false);
    expect(pending.statedListUsd).toBeNull();
    expect(pending.warnings.join(" ")).not.toContain("more than one call");

    // Fails closed if both tasks completed but only one billing receipt arrived.
    const partialReceipts = mergeActuals([submit, poll1, poll2, bill1]);
    expect(partialReceipts.settled).toBe(true);
    expect(partialReceipts.statedListUsd).toBeNull();
    expect(partialReceipts.warnings.join(" ")).toContain(
      "missing billing receipts"
    );

    // Complete multi-task call sums both receipts cleanly.
    const complete = mergeActuals([
      submit,
      poll1,
      running2,
      poll2,
      bill1,
      bill2,
    ]);
    expect(complete.settled).toBe(true);
    expect(complete.basis).toBe("stated");
    expect(complete.statedListUsd).toBeCloseTo(0.00277, 8);
    expect(complete.statedUsd).toBeCloseTo(0.002354, 8);
    expect(complete.warnings).toEqual([]);
  });

  it("reports nothing to merge", () => {
    const merged = mergeActuals([]);
    expect(merged.basis).toBe("none");
    expect(merged.usd).toBeNull();
  });
});

describe("compareCost", () => {
  const actual = (over: Partial<CostActual>): CostActual => ({
    provider: "kie",
    dotPath: null,
    model: null,
    usage: {},
    evidence: [],
    statedUsd: null,
    statedListUsd: null,
    derivedUsd: null,
    usd: null,
    basis: "stated",
    settled: true,
    rateAsOf: null,
    warnings: [],
    ...over,
  });

  it("reads an estimate whose optional fields are absent", () => {
    const paid = actual({ usd: 0.5 });
    expect(compareCost({ usd: 0.5 }, paid).verdict).toBe("match");
    expect(
      compareCost({ usd: 0, source: "per-unit-table" }, paid).verdict
    ).toBe("under");
    expect(compareCost({ usd: 0, status: "zero" }, actual({})).verdict).toBe(
      "free"
    );
  });
});

describe("package boundaries", () => {
  const sources = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const full = path.join(dir, name);
      return statSync(full).isDirectory()
        ? sources(full)
        : /\.(ts|mjs)$/.test(name)
          ? [full]
          : [];
    });
  const pkgDir = (name: string) =>
    path.resolve(__dirname, `../../packages/provider/${name}`);

  it.each([
    ["cost", "@apicity/har"],
    ["har", "@apicity/cost"],
  ])("%s does not import %s", (name, other) => {
    for (const file of sources(path.join(pkgDir(name), "src"))) {
      const text = readFileSync(file, "utf8");
      expect(
        new RegExp(`from "${other}|import\\("${other}`).test(text),
        file
      ).toBe(false);
    }
    const pkg = JSON.parse(
      readFileSync(path.join(pkgDir(name), "package.json"), "utf8")
    );
    for (const field of [
      "dependencies",
      "peerDependencies",
      "optionalDependencies",
    ]) {
      expect(Object.keys(pkg[field] ?? {})).not.toContain(other);
    }
  });
});
