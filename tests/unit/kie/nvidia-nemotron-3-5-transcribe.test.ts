import { describe, expect, it, vi } from "vitest";
import { createKie } from "@apicity/kie";
import {
  CreateTaskRequestSchema,
  NvidiaNemotron35TranscribeInputSchema,
  NvidiaNemotron35TranscribeRequestSchema,
  NvidiaNemotron35TranscribeTargetLanguageSchema,
  NvidiaNemotron35TranscribeTaskResultJsonSchema,
  type NvidiaNemotron35TranscribeRequest,
} from "@apicity/kie/zod";
import { CREATE_TASK_GUARDS } from "../../../packages/provider/kie/src/kie";
import { modelInputSchemas } from "../../../packages/provider/kie/src/model-schemas";
import { computeEstimate } from "../../../packages/provider/cost/src/compute";
import { classifyEstimate } from "../../../packages/provider/cost/src/cost-tier";
import { extractActual } from "../../../packages/provider/cost/src/actual";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../../packages/provider/cost/src/slugs";
import { TEST_PAYGATE_SECRET, mintKieCreateTaskOtp } from "../../harness";
import evidence from "../../fixtures/kie-pricing-evidence/nvidia-nemotron-3-5-transcribe-2026-12-28.json";

// Contract: https://docs.kie.ai/market/nvidia/nemotron-3-5-transcribe.md
// (read 2026-12-28; matches live GET /api/v1/models/nvidia/nemotron-3-5-transcribe/schema).
const MODEL = "nvidia/nemotron-3-5-transcribe" as const;
const AUDIO = "https://example.com/meeting.mp3";

const EXPECTED_TARGET_LANGUAGES = [
  "en",
  "zh",
  "ja",
  "ko",
  "fr",
  "de",
  "es",
  "pt",
  "it",
  "ru",
  "nl",
  "pl",
  "cs",
  "sk",
  "hi",
  "bg",
  "hr",
  "da",
  "et",
  "fi",
  "hu",
  "lv",
  "lt",
  "ro",
  "sl",
  "sv",
  "th",
  "uk",
  "ar",
  "el",
  "he",
  "mt",
] as const;

const parse = (input: Record<string, unknown>) =>
  NvidiaNemotron35TranscribeRequestSchema.safeParse({ model: MODEL, input });

function mockProvider(fetch: typeof globalThis.fetch) {
  return createKie({
    apiKey: "test-key",
    baseURL: "https://api.kie.ai",
    fetch,
    paygate: { secret: TEST_PAYGATE_SECRET },
  });
}

describe("Nemotron 3.5 Transcribe (nvidia/nemotron-3-5-transcribe)", () => {
  it("is the createTask guard and exposes modelInputSchemas", () => {
    expect(CREATE_TASK_GUARDS[MODEL]).toBe(
      NvidiaNemotron35TranscribeRequestSchema
    );

    const descriptor = modelInputSchemas[MODEL];
    expect(descriptor.type).toBe("audio");
    expect(descriptor.fields.audio_url?.required).toBe(true);
    expect(descriptor.fields.timestamps).toMatchObject({
      type: "boolean",
      default: false,
    });
    expect(descriptor.fields.target_language).toMatchObject({
      type: "string",
      enum: [...EXPECTED_TARGET_LANGUAGES],
    });
    expect(NvidiaNemotron35TranscribeTargetLanguageSchema.options).toEqual([
      ...EXPECTED_TARGET_LANGUAGES,
    ]);
  });

  it("requires audio_url and defaults timestamps to false", () => {
    expect(parse({}).success).toBe(false);

    const parsed = CreateTaskRequestSchema.parse({
      model: MODEL,
      input: { audio_url: AUDIO },
    });
    expect(parsed.input).toEqual({
      audio_url: AUDIO,
      timestamps: false,
    });
  });

  it("accepts timestamps, callBackUrl, and all 32 target_language codes", () => {
    expect(
      NvidiaNemotron35TranscribeRequestSchema.safeParse({
        model: MODEL,
        callBackUrl: "https://your-domain.com/api/callback",
        input: { audio_url: AUDIO, timestamps: true },
      }).success
    ).toBe(true);

    for (const code of EXPECTED_TARGET_LANGUAGES) {
      expect(
        parse({ audio_url: AUDIO, target_language: code }).success,
        `target_language=${code} with timestamps omitted`
      ).toBe(true);
      expect(
        parse({
          audio_url: AUDIO,
          timestamps: false,
          target_language: code,
        }).success,
        `target_language=${code} with timestamps=false`
      ).toBe(true);
    }
  });

  it("rejects timestamps: true combined with target_language", () => {
    const inputResult = NvidiaNemotron35TranscribeInputSchema.safeParse({
      audio_url: AUDIO,
      timestamps: true,
      target_language: "en",
    });
    expect(inputResult.success).toBe(false);

    const requestResult = parse({
      audio_url: AUDIO,
      timestamps: true,
      target_language: "fr",
    });
    expect(requestResult.success).toBe(false);
    if (!requestResult.success) {
      expect(requestResult.error.issues[0]?.path).toEqual([
        "input",
        "target_language",
      ]);
      expect(requestResult.error.issues[0]?.message).toContain(
        "cannot combine timestamps: true with target_language"
      );
    }
  });

  it.each([
    ["a bare filename audio_url", { audio_url: "meeting.mp3" }],
    ["a non-http(s) audio_url", { audio_url: "ftp://example.com/meeting.mp3" }],
    ["a data URI audio_url", { audio_url: "data:audio/mp3;base64,SUQz" }],
    ["a string timestamps flag", { audio_url: AUDIO, timestamps: "true" }],
    ["an unknown target_language", { audio_url: AUDIO, target_language: "xx" }],
    [
      "an uppercase target_language",
      { audio_url: AUDIO, target_language: "EN" },
    ],
    [
      "a transcription-only language not in the 32 translation targets",
      { audio_url: AUDIO, target_language: "vi" },
    ],
    [
      "an empty string target_language",
      { audio_url: AUDIO, target_language: "" },
    ],
  ])("rejects %s", (_label, input) => {
    expect(parse(input).success).toBe(false);
  });

  it("rejects a non-URL callBackUrl", () => {
    expect(
      NvidiaNemotron35TranscribeRequestSchema.safeParse({
        model: MODEL,
        callBackUrl: "not-a-url",
        input: { audio_url: AUDIO },
      }).success
    ).toBe(false);
  });

  it("rejects timestamps: true + target_language before any fetch", async () => {
    const mockFetch = vi.fn();
    const request: NvidiaNemotron35TranscribeRequest = {
      model: MODEL,
      input: {
        audio_url: AUDIO,
        timestamps: true,
        target_language: "en",
      },
    };

    await expect(
      mockProvider(mockFetch).post.api.v1.jobs.createTask(
        request,
        mintKieCreateTaskOtp(request)
      )
    ).rejects.toMatchObject({
      name: "KieError",
      status: 400,
      message: expect.stringContaining("target_language"),
    });
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("sends a typed createTask request cleanly", async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          code: 200,
          msg: "success",
          data: { taskId: "task_nemotron_1" },
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    );
    const request: NvidiaNemotron35TranscribeRequest = {
      model: MODEL,
      input: { audio_url: AUDIO },
    };

    const res = await mockProvider(mockFetch).post.api.v1.jobs.createTask(
      request,
      mintKieCreateTaskOtp(request)
    );
    expect(res.data?.taskId).toBe("task_nemotron_1");
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.kie.ai/api/v1/jobs/createTask");
    expect(JSON.parse(String(init.body))).toEqual(request);
  });

  it("validates resultJson resultObject without requiring resultUrls", () => {
    const sample = {
      resultObject: {
        text: "Thanks for joining, everyone.",
        duration: 12.64,
        url: "https://tempfile.aiquickdraw.com/example/transcript-result.json",
        expires_at: "2026-11-19T12:30:23Z",
      },
    };
    expect(
      NvidiaNemotron35TranscribeTaskResultJsonSchema.parse(sample)
    ).toEqual(sample);
    expect(
      NvidiaNemotron35TranscribeTaskResultJsonSchema.safeParse({
        resultObject: { ...sample.resultObject, text: "", duration: 0 },
      }).success
    ).toBe(true);
    expect(
      NvidiaNemotron35TranscribeTaskResultJsonSchema.safeParse({
        resultObject: { ...sample.resultObject, duration: -1 },
      }).success
    ).toBe(false);
    expect(
      NvidiaNemotron35TranscribeTaskResultJsonSchema.safeParse({
        resultObject: { ...sample.resultObject, url: "not-a-url" },
      }).success
    ).toBe(false);
    expect(
      NvidiaNemotron35TranscribeTaskResultJsonSchema.safeParse({}).success
    ).toBe(false);
  });
});

describe("Nemotron 3.5 Transcribe pricing and actuals", () => {
  const estimate = (input: Record<string, unknown>, durationSeconds?: number) =>
    computeEstimate({
      provider: "kie",
      payload: { model: MODEL, input },
      ...(durationSeconds === undefined
        ? {}
        : { costHints: { durationSeconds } }),
    });

  it("converts 0.3 credits ($0.0015) per minute to $0.000025 per second including fractional durations", () => {
    const oneMinute = estimate({ audio_url: AUDIO }, 60);
    expect(oneMinute.warnings).toEqual([]);
    expect(oneMinute.usd).toBeCloseTo(0.0015, 9);
    expect(oneMinute.breakdown.perUnitUsd).toBe(0.000025);
    expect(classifyEstimate(oneMinute)).toBe("cheap");

    const fractional = estimate({ audio_url: AUDIO }, 5.952);
    expect(fractional.warnings).toEqual([]);
    expect(fractional.usd).toBeCloseTo(5.952 * 0.000025, 10);
    expect(fractional.usd).toBeCloseTo(0.0001488, 10);
    expect(classifyEstimate(fractional)).toBe("cheap");
  });

  it("includes timestamps and target_language at no extra cost", () => {
    const base = estimate({ audio_url: AUDIO }, 12.64).usd;
    expect(estimate({ audio_url: AUDIO, timestamps: true }, 12.64).usd).toBe(
      base
    );
    expect(
      estimate({ audio_url: AUDIO, target_language: "ja" }, 12.64).usd
    ).toBe(base);
  });

  it("fails closed into prohibitive when costHints.durationSeconds is absent or non-positive", () => {
    for (const durationSeconds of [undefined, 0, -5, Number.NaN]) {
      const est = estimate({ audio_url: AUDIO }, durationSeconds);
      expect(est.warnings.length).toBeGreaterThan(0);
      expect(classifyEstimate(est)).toBe("prohibitive");
    }
  });

  it("matches the archived 2026-12-28 feed row at 60 s and exposes slug/display", () => {
    expect(evidence.feed.rows).toHaveLength(1);
    const [row] = evidence.feed.rows;
    expect(row.creditUnit).toBe("per minute");
    expect(estimate({ audio_url: AUDIO }, 60).usd).toBeCloseTo(
      Number(row.usdPrice),
      9
    );
    expect(estimate({ audio_url: AUDIO }, 60).usd).toBeCloseTo(
      Number(row.creditPrice) * 0.005,
      9
    );
    expect(MODEL_SLUGS.kie[MODEL]).toBe("nemotron3p5transcribe");
    expect(MODEL_DISPLAY.kie[MODEL]).toBe("Nemotron 3.5 Transcribe");
  });

  it("extracts fractional resultObject.duration and creditsConsumed from recordInfo", () => {
    const actual = extractActual({
      provider: "kie",
      method: "GET",
      url: "https://api.kie.ai/api/v1/jobs/recordInfo?taskId=task_nemotron_1",
      status: 200,
      requestBody: null,
      responseHeaders: {},
      responseBody: {
        code: 200,
        msg: "success",
        data: {
          taskId: "task_nemotron_1",
          model: MODEL,
          state: "success",
          resultJson: JSON.stringify({
            resultObject: {
              text: "Welcome to the meeting.",
              duration: 5.952,
              url: "https://tempfile.aiquickdraw.com/example/transcript-result.json",
              expires_at: "2027-01-11T00:00:00Z",
            },
          }),
          creditsConsumed: 0.03,
        },
      },
    });
    expect(actual.settled).toBe(true);
    expect(actual.basis).toBe("stated");
    expect(actual.usage.credits).toBe(0.03);
    expect(actual.usage.seconds).toBe(5.952);
    expect(actual.statedUsd).toBeCloseTo(0.00015, 9);
    expect(actual.evidence).toContain("data.creditsConsumed");
    expect(actual.evidence).toContain("data.resultJson.resultObject.duration");

    const actualFromResponse = extractActual({
      provider: "kie",
      method: "GET",
      url: "https://api.kie.ai/api/v1/jobs/recordInfo?taskId=2d1ba231f0e16c9d824daffa5c9ea326",
      status: 200,
      requestBody: null,
      responseHeaders: {},
      responseBody: {
        code: 200,
        msg: "success",
        data: {
          taskId: "2d1ba231f0e16c9d824daffa5c9ea326",
          model: MODEL,
          state: "success",
          creditsConsumed: 0.03,
          response: {
            resultObject: {
              text: "Hello, welcome to the meeting.",
              duration: 5.95,
              url: "https://tempfile.aiquickdraw.com/js/y1/68324554f1a2c2cc2ce84b12.json",
              expires_at: "2027-01-11T17:21:23Z",
            },
          },
        },
      },
    });
    expect(actualFromResponse.usage.seconds).toBe(5.95);
    expect(actualFromResponse.evidence).toContain(
      "data.response.resultObject.duration"
    );
  });
});
