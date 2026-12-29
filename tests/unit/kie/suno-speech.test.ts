import { describe, expect, it, vi } from "vitest";
import { createKie } from "@apicity/kie";
import {
  CreateTaskRequestSchema,
  SunoSpeechInputSchema,
  SunoSpeechModelSchema,
  SunoSpeechRequestSchema,
  SunoSpeechTaskResultJsonSchema,
  SunoSpeechVocalGenderSchema,
  type SunoSpeechRequest,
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
import evidence from "../../fixtures/kie-pricing-evidence/suno-speech-2026-12-28.json";

// Contract: https://docs.kie.ai/suno-api/generate-speech.md and
// GET /api/v1/models/ai-music-api/speech/schema (read 2026-12-28).
const MODEL = "ai-music-api/speech" as const;
const VERSIONS = ["V6_MINI", "V6", "V6_WILD", "V6_1", "V6_1_WILD"] as const;

const simple = (input: Record<string, unknown> = {}) => ({
  model: MODEL,
  input: {
    customMode: false,
    prompt: "A short morning news intro about sunny weather",
    ...input,
  },
});

const advanced = (input: Record<string, unknown> = {}) => ({
  model: MODEL,
  input: {
    customMode: true,
    script: "Hello.",
    ...input,
  },
});

const messages = (value: unknown) => {
  const result = SunoSpeechRequestSchema.safeParse(value);
  return result.success
    ? []
    : result.error.issues.map((issue) => issue.message);
};

function mockProvider(fetch: typeof globalThis.fetch) {
  return createKie({
    apiKey: "test-key",
    baseURL: "https://api.kie.ai",
    fetch,
    paygate: { secret: TEST_PAYGATE_SECRET },
  });
}

describe("Suno Speech on createTask (ai-music-api/speech)", () => {
  it("guards the id on createTask and exposes modelInputSchemas", () => {
    expect(CREATE_TASK_GUARDS[MODEL]).toBe(SunoSpeechRequestSchema);

    const descriptor = modelInputSchemas[MODEL];
    expect(descriptor.type).toBe("audio");
    expect(Object.keys(descriptor.fields)).toEqual([
      "customMode",
      "model",
      "prompt",
      "script",
      "tone",
      "variety",
      "vocalGender",
      "backgroundMusic",
    ]);
    expect(descriptor.fields.customMode).toMatchObject({
      type: "boolean",
      required: true,
    });
    expect(descriptor.fields.model).toMatchObject({
      type: "string",
      enum: VERSIONS,
      default: "V6_MINI",
    });
    expect(descriptor.fields.prompt).toMatchObject({
      type: "string",
      minLength: 1,
      maxLength: 3000,
    });
    expect(descriptor.fields.script).toMatchObject({
      type: "string",
      minLength: 1,
      maxLength: 5000,
    });
    expect(descriptor.fields.tone).toMatchObject({
      type: "string",
      maxLength: 1000,
    });
    expect(descriptor.fields.variety).toMatchObject({
      type: "integer",
      minimum: 0,
      maximum: 4,
    });
    expect(descriptor.fields.vocalGender).toMatchObject({
      type: "string",
      enum: ["f", "m"],
    });
    expect(descriptor.fields.backgroundMusic).toMatchObject({
      type: "boolean",
    });
    expect(SunoSpeechModelSchema.options).toEqual(VERSIONS);
    expect(SunoSpeechVocalGenderSchema.options).toEqual(["f", "m", "F", "M"]);
  });

  it("accepts minimal Simple and Advanced requests without injecting defaults", () => {
    const simpleReq = simple();
    expect(messages(simpleReq)).toEqual([]);
    expect(CreateTaskRequestSchema.parse(simpleReq)).toEqual(simpleReq);

    const advancedReq = advanced();
    expect(messages(advancedReq)).toEqual([]);
    expect(CreateTaskRequestSchema.parse(advancedReq)).toEqual(advancedReq);
  });

  it("accepts a full Advanced request with all documented optional fields", () => {
    const req: SunoSpeechRequest = {
      model: MODEL,
      callBackUrl: "https://example.com/callback",
      input: {
        customMode: true,
        model: "V6_1_WILD",
        script: "Line one.\nLine two.",
        tone: "Warm, calm female narrator, slightly smiling",
        variety: 1,
        vocalGender: "f",
        backgroundMusic: true,
      },
    };
    expect(messages(req)).toEqual([]);
    expect(CreateTaskRequestSchema.parse(req)).toEqual(req);
  });

  it.each([...VERSIONS, "V7", "V6_PRO", "V6_2"])(
    "accepts nested input.model version %s in both modes",
    (version) => {
      expect(messages(simple({ model: version }))).toEqual([]);
      expect(messages(advanced({ model: version }))).toEqual([]);
    }
  );

  it.each(["v6", "v6_mini", "V6-MINI", "V6_mini", "V6.1", "chirp-hawk", ""])(
    "rejects invalid nested input.model version %j",
    (version) => {
      expect(
        SunoSpeechRequestSchema.safeParse(simple({ model: version })).success
      ).toBe(false);
      expect(
        SunoSpeechRequestSchema.safeParse(advanced({ model: version })).success
      ).toBe(false);
    }
  );

  it("requires customMode to be a boolean", () => {
    expect(
      SunoSpeechRequestSchema.safeParse({
        model: MODEL,
        input: { prompt: "Hello." },
      }).success
    ).toBe(false);
    expect(
      SunoSpeechRequestSchema.safeParse({
        model: MODEL,
        input: { customMode: "true", script: "Hello." },
      }).success
    ).toBe(false);
  });

  it("enforces Simple mode prompt presence and trimmed 1-3000 length", () => {
    expect(messages(simple({ prompt: undefined }))).toEqual([
      "prompt is required when customMode is false (1-3000 characters after trimming)",
    ]);
    expect(messages(simple({ prompt: "" }))).toEqual([
      "prompt is required when customMode is false (1-3000 characters after trimming)",
    ]);
    expect(messages(simple({ prompt: "   \n\t  " }))).toEqual([
      "prompt is required when customMode is false (1-3000 characters after trimming)",
    ]);
    expect(messages(simple({ prompt: `  ${"p".repeat(3000)}  ` }))).toEqual([]);
    expect(messages(simple({ prompt: "p".repeat(3001) }))).toEqual([
      "prompt must be at most 3000 characters after trimming",
    ]);
  });

  it.each([
    ["script", "Hello."],
    ["tone", "Warm narrator"],
    ["variety", 1],
    ["vocalGender", "f"],
    ["backgroundMusic", false],
  ] as const)("rejects Advanced-only %s in Simple mode", (field, value) => {
    expect(messages(simple({ [field]: value }))).toEqual([
      `${field} is only supported when customMode is true`,
    ]);
  });

  it("enforces Advanced mode script presence and trimmed 1-5000 length", () => {
    expect(messages(advanced({ script: undefined }))).toEqual([
      "script is required when customMode is true (1-5000 characters after trimming)",
    ]);
    expect(messages(advanced({ script: "" }))).toEqual([
      "script is required when customMode is true (1-5000 characters after trimming)",
    ]);
    expect(messages(advanced({ script: "  \n  " }))).toEqual([
      "script is required when customMode is true (1-5000 characters after trimming)",
    ]);
    expect(messages(advanced({ script: `  ${"s".repeat(5000)}  ` }))).toEqual(
      []
    );
    expect(messages(advanced({ script: "s".repeat(5001) }))).toEqual([
      "script must be at most 5000 characters after trimming",
    ]);
  });

  it("rejects prompt in Advanced mode", () => {
    expect(
      messages(advanced({ prompt: "A short morning news intro" }))
    ).toEqual(["prompt is only supported when customMode is false"]);
  });

  it("enforces trimmed 0-1000 length for optional tone in Advanced mode", () => {
    expect(messages(advanced({ tone: "" }))).toEqual([]);
    expect(messages(advanced({ tone: "   " }))).toEqual([]);
    expect(messages(advanced({ tone: `  ${"t".repeat(1000)}  ` }))).toEqual([]);
    expect(messages(advanced({ tone: "t".repeat(1001) }))).toEqual([
      "tone must be at most 1000 characters after trimming",
    ]);
  });

  it("enforces integer variety 0-4 in Advanced mode", () => {
    for (const v of [0, 1, 2, 3, 4]) {
      expect(messages(advanced({ variety: v }))).toEqual([]);
    }
    expect(messages(advanced({ variety: -1 }))).toEqual([
      "variety must be between 0 and 4",
    ]);
    expect(messages(advanced({ variety: 5 }))).toEqual([
      "variety must be between 0 and 4",
    ]);
    expect(
      SunoSpeechRequestSchema.safeParse(advanced({ variety: 1.5 })).success
    ).toBe(false);
    expect(
      SunoSpeechRequestSchema.safeParse(advanced({ variety: "1" })).success
    ).toBe(false);
  });

  it("accepts case-insensitive f/m vocalGender and rejects full words", () => {
    for (const gender of ["f", "m", "F", "M"]) {
      expect(messages(advanced({ vocalGender: gender }))).toEqual([]);
    }
    for (const bad of ["female", "male", "Female", "Male", "x", ""]) {
      expect(
        SunoSpeechRequestSchema.safeParse(advanced({ vocalGender: bad }))
          .success
      ).toBe(false);
    }
  });

  it("rejects snake_case music fields and Max Mode on strict input", () => {
    for (const [field, value] of [
      ["custom_mode", true],
      ["max_mode", true],
      ["instrumental", true],
      ["vocal_gender", "f"],
      ["style", "ambient piano"],
      ["lyrics", "la"],
      ["title", "Test"],
      ["duration", 10],
    ] as const) {
      expect(
        SunoSpeechInputSchema.safeParse({
          customMode: true,
          script: "Hello.",
          [field]: value,
        }).success
      ).toBe(false);
    }
  });

  it("sends the exact camelCase request through createTask and blocks invalid calls before transport", async () => {
    const fetchMock = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          code: 200,
          msg: "success",
          data: { taskId: "speech-task-1" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });
    const provider = mockProvider(fetchMock as unknown as typeof fetch);

    const badReq = simple({ variety: 2 }) as unknown as SunoSpeechRequest;
    await expect(
      provider.post.api.v1.jobs.createTask(badReq, mintKieCreateTaskOtp(badReq))
    ).rejects.toThrow(/variety is only supported when customMode is true/);
    expect(fetchMock).not.toHaveBeenCalled();

    const goodReq: SunoSpeechRequest = {
      model: MODEL,
      input: {
        customMode: true,
        script: "Hello.",
      },
    };
    const res = await provider.post.api.v1.jobs.createTask(
      goodReq,
      mintKieCreateTaskOtp(goodReq)
    );
    expect(res.code).toBe(200);
    expect(res.data?.taskId).toBe("speech-task-1");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(JSON.parse(String(init.body))).toEqual(goodReq);
  });
});

describe("Suno Speech pricing and actuals", () => {
  it.each(VERSIONS)(
    "prices %s at a flat 12 credits ($0.06) in both modes with no Max Mode multiplier",
    (version) => {
      for (const payload of [
        simple({ model: version }),
        advanced({ model: version, backgroundMusic: true, variety: 4 }),
        // Even if a stray music max_mode field were present, speech never
        // inherits the music $0.12 Max Mode multiplier.
        advanced({ model: version, max_mode: true }),
      ]) {
        const estimate = computeEstimate({ provider: "kie", payload });
        expect(estimate.warnings).toEqual([]);
        expect(estimate.usd).toBeCloseTo(0.06, 12);
        expect(estimate.rateAsOf).toBe("2026-12-28");
        expect(classifyEstimate(estimate)).toBe("expensive");
      }
    }
  );

  it("matches the archived 2026-12-28 feed row and exposes slug/display", () => {
    expect(evidence.feed.rows).toHaveLength(1);
    const [row] = evidence.feed.rows;
    expect(row.modelDescription).toBe("Suno, Generate Speech");
    expect(row.creditUnit).toBe("per request");
    const est = computeEstimate({ provider: "kie", payload: advanced() });
    expect(est.usd).toBeCloseTo(Number(row.usdPrice), 12);
    expect(est.usd).toBeCloseTo(Number(row.creditPrice) * 0.005, 12);
    expect(MODEL_SLUGS.kie[MODEL]).toBe("suno");
    expect(MODEL_DISPLAY.kie[MODEL]).toBe("Suno Speech");
  });

  it("extracts creditsConsumed from recordInfo", () => {
    const actual = extractActual({
      provider: "kie",
      method: "GET",
      url: "https://api.kie.ai/api/v1/jobs/recordInfo?taskId=suno-speech-test",
      status: 200,
      requestBody: null,
      responseHeaders: {},
      responseBody: {
        code: 200,
        msg: "success",
        data: {
          taskId: "suno-speech-test",
          model: MODEL,
          state: "success",
          creditsConsumed: 12,
        },
      },
    });
    expect(actual.settled).toBe(true);
    expect(actual.basis).toBe("stated");
    expect(actual.usage.credits).toBe(12);
    expect(actual.statedUsd).toBeCloseTo(0.06, 12);
    expect(actual.evidence).toContain("data.creditsConsumed");
  });

  it("reconciles the archived recorded bill against computeEstimate and parses resultJson tracks", () => {
    const est = computeEstimate({
      provider: "kie",
      payload: evidence.recorded_bill.request,
    });
    expect(est.warnings).toEqual([]);
    expect(est.usd).toBeCloseTo(evidence.recorded_bill.usd, 12);
    expect(evidence.recorded_bill.creditsConsumed).toBe(
      evidence.recorded_bill.walletDelta
    );
    expect(
      evidence.recorded_bill.walletBefore - evidence.recorded_bill.walletAfter
    ).toBeCloseTo(evidence.recorded_bill.creditsConsumed, 6);

    const parsed = SunoSpeechTaskResultJsonSchema.parse({
      code: 200,
      msg: "success",
      task_id: evidence.recorded_bill.taskId,
      data: evidence.recorded_bill.tracks.map((track) => ({
        id: track.id,
        audio_url: `https://tempfile.aiquickdraw.com/r/${track.id}.mp3`,
        duration: track.durationSeconds,
      })),
    });
    expect(parsed.data).toHaveLength(2);
    expect(
      SunoSpeechTaskResultJsonSchema.safeParse({ code: 200, data: [] }).success
    ).toBe(false);
  });
});
