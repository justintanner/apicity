import { describe, expect, it, vi } from "vitest";
import { createKie } from "@apicity/kie";
import {
  BytedanceSeedAudio15OutputFormatSchema,
  BytedanceSeedAudio15TextToAudioInputSchema,
  BytedanceSeedAudio15TextToAudioRequestSchema,
  BytedanceSeedAudio15TextToAudioTaskResultJsonSchema,
  CreateTaskRequestSchema,
  type BytedanceSeedAudio15TextToAudioRequest,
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
import evidence from "../../fixtures/kie-pricing-evidence/bytedance-seed-audio-1-5-text-to-audio-2026-12-28.json";

// Contract: https://docs.kie.ai/market/bytedance/seed-audio-1-5-text-to-audio.md
// (read 2026-12-28; matches live
// GET /api/v1/models/bytedance/seed-audio-1-5-text-to-audio/schema).
const MODEL = "bytedance/seed-audio-1-5-text-to-audio" as const;
const PROMPT = 'A narrator says: "Hello."';
const VOICE_URL = (n: number) => `https://example.com/voice-${n}.mp3`;
const IMAGE_URL = "https://example.com/scene.png";

const parse = (input: Record<string, unknown>) =>
  BytedanceSeedAudio15TextToAudioRequestSchema.safeParse({
    model: MODEL,
    input,
  });

function mockProvider(fetch: typeof globalThis.fetch) {
  return createKie({
    apiKey: "test-key",
    baseURL: "https://api.kie.ai",
    fetch,
    paygate: { secret: TEST_PAYGATE_SECRET },
  });
}

describe("Seed Audio 1.5 Text to Audio (bytedance/seed-audio-1-5-text-to-audio)", () => {
  it("is the createTask guard and exposes modelInputSchemas without a duration field", () => {
    expect(CREATE_TASK_GUARDS[MODEL]).toBe(
      BytedanceSeedAudio15TextToAudioRequestSchema
    );

    const descriptor = modelInputSchemas[MODEL];
    expect(descriptor.type).toBe("audio");
    expect(Object.keys(descriptor.fields)).toEqual([
      "prompt",
      "reference_audio_urls",
      "reference_image_url",
      "output_format",
    ]);
    expect(descriptor.fields.prompt).toMatchObject({
      type: "string",
      required: true,
      minLength: 1,
      maxLength: 10000,
    });
    expect(descriptor.fields.reference_audio_urls).toMatchObject({
      type: "array",
      maxItems: 6,
    });
    expect(descriptor.fields.reference_image_url).toMatchObject({
      type: "string",
    });
    expect(descriptor.fields.output_format).toMatchObject({
      type: "string",
      enum: ["mp3", "wav"],
      default: "mp3",
    });
    expect(BytedanceSeedAudio15OutputFormatSchema.options).toEqual([
      "mp3",
      "wav",
    ]);
  });

  it("requires prompt and defaults output_format to mp3", () => {
    expect(parse({}).success).toBe(false);

    const parsed = CreateTaskRequestSchema.parse({
      model: MODEL,
      input: { prompt: PROMPT },
    });
    expect(parsed.input).toEqual({
      prompt: PROMPT,
      output_format: "mp3",
    });
  });

  it.each([
    ["speaker cue with straight double quotes", 'A narrator says: "Hello."'],
    ["bare straight double quotes", '"Hello."'],
    ["curly double quotes", "A narrator says: \u201cHello.\u201d"],
    ["CJK corner quotes", "旁白说：「你好。」"],
    ["CJK double corner quotes", "旁白说：『你好。』"],
    ["guillemets", "Un narrateur dit : \u00abBonjour.\u00bb"],
    [
      "multi-line timeline script with quoted dialogue",
      '00:00-00:03 Woman (soft): "What are you doing here?"\n00:04-00:06 Man: "Waiting for you."',
    ],
  ])("accepts quoted speech prompt: %s", (_label, prompt) => {
    expect(parse({ prompt }).success).toBe(true);
  });

  it.each([
    ["empty prompt", ""],
    ["music-only prompt without quotes", "A soft, slow solo piano melody."],
    [
      "sound-effects-only prompt without quotes",
      "Steady rain against a window and three light knocks on a wooden door.",
    ],
    [
      "apostrophes without quoted speech",
      "Woman's footsteps on a wooden floor and man's quiet sigh.",
    ],
    ["empty straight double quotes", 'A narrator says: ""'],
    ["whitespace-only double quotes", 'A narrator says: "   \t\n "'],
    ["unclosed quote", 'A narrator says: "Hello.'],
    ["empty curly quotes", "A narrator says: \u201c\u201d"],
    ["over 10,000 characters", `"${"a".repeat(10000)}"`],
  ])("rejects prompt without valid quoted speech: %s", (_label, prompt) => {
    const result = parse({ prompt });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.path).toEqual(["input", "prompt"]);
    }
  });

  it("accepts 1 to 6 reference_audio_urls, reference_image_url, wav/mp3 and callBackUrl", () => {
    expect(
      BytedanceSeedAudio15TextToAudioRequestSchema.safeParse({
        model: MODEL,
        callBackUrl: "https://your-domain.com/api/callback",
        input: {
          prompt: PROMPT,
          reference_audio_urls: [VOICE_URL(1)],
          output_format: "wav",
        },
      }).success
    ).toBe(true);

    expect(
      parse({
        prompt: PROMPT,
        reference_audio_urls: [1, 2, 3, 4, 5, 6].map(VOICE_URL),
      }).success
    ).toBe(true);

    expect(
      parse({
        prompt: PROMPT,
        reference_image_url: IMAGE_URL,
        output_format: "mp3",
      }).success
    ).toBe(true);
  });

  it("rejects combining reference_audio_urls and reference_image_url", () => {
    const inputResult = BytedanceSeedAudio15TextToAudioInputSchema.safeParse({
      prompt: PROMPT,
      reference_audio_urls: [VOICE_URL(1)],
      reference_image_url: IMAGE_URL,
    });
    expect(inputResult.success).toBe(false);

    const requestResult = parse({
      prompt: PROMPT,
      reference_audio_urls: [VOICE_URL(1)],
      reference_image_url: IMAGE_URL,
    });
    expect(requestResult.success).toBe(false);
    if (!requestResult.success) {
      expect(requestResult.error.issues[0]?.path).toEqual([
        "input",
        "reference_image_url",
      ]);
      expect(requestResult.error.issues[0]?.message).toContain(
        "cannot combine reference_audio_urls with reference_image_url"
      );
    }
  });

  it.each([
    [
      "empty reference_audio_urls",
      { prompt: PROMPT, reference_audio_urls: [] },
    ],
    [
      "seven reference_audio_urls (exceeds max 6)",
      {
        prompt: PROMPT,
        reference_audio_urls: [1, 2, 3, 4, 5, 6, 7].map(VOICE_URL),
      },
    ],
    [
      "non-http(s) reference_audio_urls item",
      { prompt: PROMPT, reference_audio_urls: ["ftp://example.com/voice.mp3"] },
    ],
    [
      "data URI reference_audio_urls item",
      { prompt: PROMPT, reference_audio_urls: ["data:audio/mp3;base64,SUQz"] },
    ],
    [
      "bare filename reference_audio_urls item",
      { prompt: PROMPT, reference_audio_urls: ["voice.mp3"] },
    ],
    ["empty reference_image_url", { prompt: PROMPT, reference_image_url: "" }],
    [
      "non-http(s) reference_image_url",
      { prompt: PROMPT, reference_image_url: "file:///tmp/scene.png" },
    ],
    ["unsupported output_format ogg", { prompt: PROMPT, output_format: "ogg" }],
    ["uppercase output_format MP3", { prompt: PROMPT, output_format: "MP3" }],
    ["empty output_format", { prompt: PROMPT, output_format: "" }],
  ])("rejects invalid option: %s", (_label, input) => {
    expect(parse(input).success).toBe(false);
  });

  it.each([
    [
      "video_url populated",
      { prompt: PROMPT, video_url: "https://example.com/clip.mp4" },
    ],
    ["video_url empty string", { prompt: PROMPT, video_url: "" }],
    ["video_url undefined", { prompt: PROMPT, video_url: undefined }],
    [
      "audio_url populated",
      { prompt: PROMPT, audio_url: "https://example.com/clip.mp3" },
    ],
    ["audio_url empty string", { prompt: PROMPT, audio_url: "" }],
    ["target_language populated", { prompt: PROMPT, target_language: "en" }],
    ["target_language empty string", { prompt: PROMPT, target_language: "" }],
    ["undocumented duration field", { prompt: PROMPT, duration: 2 }],
  ])("rejects sibling-only or undocumented field: %s", (_label, input) => {
    const result = parse(input);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.code).toBe("unrecognized_keys");
    }
  });

  it("rejects a non-URL callBackUrl", () => {
    expect(
      BytedanceSeedAudio15TextToAudioRequestSchema.safeParse({
        model: MODEL,
        callBackUrl: "not-a-url",
        input: { prompt: PROMPT },
      }).success
    ).toBe(false);
  });

  it.each([
    [
      "unquoted prompt",
      { model: MODEL, input: { prompt: "Soft rain and piano." } },
      "prompt",
    ],
    [
      "mutually exclusive references",
      {
        model: MODEL,
        input: {
          prompt: PROMPT,
          reference_audio_urls: [VOICE_URL(1)],
          reference_image_url: IMAGE_URL,
        },
      },
      "reference_image_url",
    ],
    [
      "sibling-only video_url even when empty",
      { model: MODEL, input: { prompt: PROMPT, video_url: "" } },
      "video_url",
    ],
  ])(
    "blocks %s in createTask guard before any fetch",
    async (_label, req, needle) => {
      const mockFetch = vi.fn();
      const request = req as unknown as BytedanceSeedAudio15TextToAudioRequest;

      await expect(
        mockProvider(mockFetch).post.api.v1.jobs.createTask(
          request,
          mintKieCreateTaskOtp(request)
        )
      ).rejects.toMatchObject({
        name: "KieError",
        status: 400,
        message: expect.stringContaining(needle),
      });
      expect(mockFetch).not.toHaveBeenCalled();
    }
  );

  it("sends a typed createTask request cleanly without injecting defaults", async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          code: 200,
          msg: "success",
          data: { taskId: "task_seed_audio_1" },
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    );
    const request: BytedanceSeedAudio15TextToAudioRequest = {
      model: MODEL,
      input: { prompt: PROMPT },
    };

    const res = await mockProvider(mockFetch).post.api.v1.jobs.createTask(
      request,
      mintKieCreateTaskOtp(request)
    );
    expect(res.data?.taskId).toBe("task_seed_audio_1");
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.kie.ai/api/v1/jobs/createTask");
    expect(JSON.parse(String(init.body))).toEqual(request);
  });

  it("validates resultJson resultUrls", () => {
    const sample = {
      resultUrls: [
        "https://tempfile.aiquickdraw.com/seed-audio/1798483314506-ywvy0lh7d4c.mp3",
      ],
    };
    expect(
      BytedanceSeedAudio15TextToAudioTaskResultJsonSchema.parse(sample)
    ).toEqual(sample);
    expect(
      BytedanceSeedAudio15TextToAudioTaskResultJsonSchema.safeParse({
        resultUrls: [],
      }).success
    ).toBe(false);
    expect(
      BytedanceSeedAudio15TextToAudioTaskResultJsonSchema.safeParse({
        resultUrls: ["not-a-url"],
      }).success
    ).toBe(false);
    expect(
      BytedanceSeedAudio15TextToAudioTaskResultJsonSchema.safeParse({}).success
    ).toBe(false);
  });
});

describe("Seed Audio 1.5 Text to Audio pricing and actuals", () => {
  const estimate = (input: Record<string, unknown>, durationSeconds?: number) =>
    computeEstimate({
      provider: "kie",
      payload: { model: MODEL, input },
      ...(durationSeconds === undefined
        ? {}
        : { costHints: { durationSeconds } }),
    });

  it("prices 0.45 credits ($0.00225) per output second including fractional durations", () => {
    const twoSec = estimate({ prompt: PROMPT }, 2);
    expect(twoSec.warnings).toEqual([]);
    expect(twoSec.usd).toBeCloseTo(0.0045, 9);
    expect(twoSec.breakdown.perUnitUsd).toBe(0.00225);
    expect(classifyEstimate(twoSec)).toBe("cheap");

    const oneMinute = estimate({ prompt: PROMPT }, 60);
    expect(oneMinute.warnings).toEqual([]);
    expect(oneMinute.usd).toBeCloseTo(0.135, 9);

    const recorded = estimate({ prompt: PROMPT }, 0.49);
    expect(recorded.warnings).toEqual([]);
    expect(recorded.usd).toBeCloseTo(0.49 * 0.00225, 9);
    expect(recorded.usd).toBeCloseTo(
      evidence.recorded_bill.creditsConsumed * 0.005,
      5
    );
  });

  it("keeps the same rate regardless of output_format or optional references", () => {
    const base = estimate({ prompt: PROMPT }, 5).usd;
    expect(base).toBeCloseTo(0.01125, 9);
    expect(estimate({ prompt: PROMPT, output_format: "wav" }, 5).usd).toBe(
      base
    );
    expect(
      estimate({ prompt: PROMPT, reference_audio_urls: [VOICE_URL(1)] }, 5).usd
    ).toBe(base);
    expect(
      estimate({ prompt: PROMPT, reference_image_url: IMAGE_URL }, 5).usd
    ).toBe(base);
  });

  it("fails closed into prohibitive when costHints.durationSeconds is absent or non-positive", () => {
    // Does not invent a fixed duration or infer one from prompt length.
    for (const durationSeconds of [undefined, 0, -2, Number.NaN]) {
      const est = estimate(
        { prompt: `A narrator says: "${"Hello. ".repeat(200)}"` },
        durationSeconds
      );
      expect(est.warnings.length).toBeGreaterThan(0);
      expect(classifyEstimate(est)).toBe("prohibitive");
    }
  });

  it("matches the archived 2026-12-28 feed row and exposes slug/display", () => {
    expect(evidence.feed.rows).toHaveLength(1);
    const [row] = evidence.feed.rows;
    expect(row.creditUnit).toBe("per second");
    expect(estimate({ prompt: PROMPT }, 1).usd).toBeCloseTo(
      Number(row.usdPrice),
      9
    );
    expect(estimate({ prompt: PROMPT }, 1).usd).toBeCloseTo(
      Number(row.creditPrice) * 0.005,
      9
    );
    expect(MODEL_SLUGS.kie[MODEL]).toBe("seedaudio1p5tta");
    expect(MODEL_DISPLAY.kie[MODEL]).toBe("Seed Audio 1.5 Text to Audio");
  });

  it("extracts creditsConsumed from recordInfo", () => {
    const actual = extractActual({
      provider: "kie",
      method: "GET",
      url: "https://api.kie.ai/api/v1/jobs/recordInfo?taskId=5e3b653e8e7291c100ea4823b6035ecd",
      status: 200,
      requestBody: null,
      responseHeaders: {},
      responseBody: {
        code: 200,
        msg: "success",
        data: {
          taskId: "5e3b653e8e7291c100ea4823b6035ecd",
          model: MODEL,
          state: "success",
          resultJson: JSON.stringify({
            resultUrls: [
              "https://tempfile.aiquickdraw.com/seed-audio/1798483314506-ywvy0lh7d4c.mp3",
            ],
          }),
          creditsConsumed: 0.22,
        },
      },
    });
    expect(actual.settled).toBe(true);
    expect(actual.basis).toBe("stated");
    expect(actual.usage.credits).toBe(0.22);
    expect(actual.statedUsd).toBeCloseTo(0.0011, 9);
    expect(actual.evidence).toContain("data.creditsConsumed");
  });
});
