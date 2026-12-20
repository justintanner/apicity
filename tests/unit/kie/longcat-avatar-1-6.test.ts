import { describe, expect, it, vi } from "vitest";
import { createKie } from "@apicity/kie";
import {
  CreateTaskRequestSchema,
  LongcatAvatar16RequestSchema,
  LongcatAvatar16TaskResultJsonSchema,
  type LongcatAvatar16Request,
} from "@apicity/kie/zod";
import { CREATE_TASK_GUARDS } from "../../../packages/provider/kie/src/kie";
import { modelInputSchemas } from "../../../packages/provider/kie/src/model-schemas";
import { computeEstimate } from "../../../packages/provider/cost/src/compute";
import { classifyEstimate } from "../../../packages/provider/cost/src/cost-tier";
import { TEST_PAYGATE_SECRET, mintKieCreateTaskOtp } from "../../harness";
import evidence from "../../fixtures/kie-pricing-evidence/longcat-avatar-1-6-2026-12-20.json";

// Contract: https://docs.kie.ai/market/longcat/avatar-1-6.md (read 2026-12-20;
// matches live GET /api/v1/models/longcat/avatar-1-6/schema).
const MODEL = "longcat/avatar-1-6" as const;
const IMAGE = "https://example.com/portrait.jpg";
const AUDIO = "https://example.com/speech.wav";

const DOCS_EXAMPLE_INPUT = {
  image_url:
    "https://static.aiquickdraw.com/tools/example/1796631642253_pp0GxvLx.jpg",
  audio_url:
    "https://static.aiquickdraw.com/tools/example/1796631650110_4atCpS80.wav",
  prompt:
    "She speaks warmly to the camera with natural head movement and a gentle smile. Static medium close-up.",
  resolution: "720p" as const,
};

const parse = (input: Record<string, unknown>) =>
  LongcatAvatar16RequestSchema.safeParse({ model: MODEL, input });

const without = (input: Record<string, unknown>, field: string) =>
  Object.fromEntries(Object.entries(input).filter(([key]) => key !== field));

function mockProvider(fetch: typeof globalThis.fetch) {
  return createKie({
    apiKey: "test-key",
    baseURL: "https://api.kie.ai",
    fetch,
    paygate: { secret: TEST_PAYGATE_SECRET },
  });
}

describe("LongCat Avatar 1.6 (longcat/avatar-1-6)", () => {
  it("is the createTask guard and exposes modelInputSchemas", () => {
    expect(CREATE_TASK_GUARDS[MODEL]).toBe(LongcatAvatar16RequestSchema);

    const descriptor = modelInputSchemas[MODEL];
    expect(descriptor.type).toBe("video");
    expect(descriptor.fields.image_url?.required).toBe(true);
    expect(descriptor.fields.audio_url?.required).toBe(true);
    expect(descriptor.fields.prompt?.maxLength).toBe(2000);
    expect(descriptor.fields.resolution).toMatchObject({
      type: "string",
      enum: ["480p", "720p"],
      default: "720p",
    });
    expect(descriptor.fields.seed).toMatchObject({
      type: "integer",
      minimum: 0,
      maximum: 2147483647,
    });
    expect(descriptor.fields.nsfw_checker?.type).toBe("boolean");
  });

  it("requires image_url and audio_url, and defaults resolution to 720p", () => {
    for (const field of ["image_url", "audio_url"]) {
      expect(parse(without(DOCS_EXAMPLE_INPUT, field)).success, field).toBe(
        false
      );
    }

    const parsed = CreateTaskRequestSchema.parse({
      model: MODEL,
      input: { image_url: IMAGE, audio_url: AUDIO },
    });
    expect(parsed.input).toEqual({
      image_url: IMAGE,
      audio_url: AUDIO,
      resolution: "720p",
    });
  });

  it("accepts the documented example request and optional fields", () => {
    expect(
      LongcatAvatar16RequestSchema.safeParse({
        model: MODEL,
        callBackUrl: "https://your-domain.com/api/callback",
        input: DOCS_EXAMPLE_INPUT,
      }).success
    ).toBe(true);

    expect(
      parse({
        image_url: IMAGE,
        audio_url: AUDIO,
        prompt: "x".repeat(2000),
        resolution: "480p",
        seed: 0,
        nsfw_checker: false,
      }).success
    ).toBe(true);

    expect(
      parse({
        image_url: IMAGE,
        audio_url: AUDIO,
        seed: 2147483647,
        nsfw_checker: true,
      }).success
    ).toBe(true);
  });

  it.each([
    ["a bare image filename", { image_url: "portrait.jpg" }],
    ["a bare audio filename", { audio_url: "speech.wav" }],
    ["a prompt over 2,000 characters", { prompt: "x".repeat(2001) }],
    ["uppercase 720P resolution", { resolution: "720P" }],
    ["unsupported 1080p resolution", { resolution: "1080p" }],
    ["negative seed", { seed: -1 }],
    ["seed above 2147483647", { seed: 2147483648 }],
    ["non-integer seed", { seed: 1.5 }],
    ["string seed", { seed: "42" }],
    ["string nsfw_checker", { nsfw_checker: "true" }],
  ])("rejects %s", (_label, patch) => {
    expect(parse({ ...DOCS_EXAMPLE_INPUT, ...patch }).success).toBe(false);
  });

  it("rejects a non-URL callBackUrl", () => {
    expect(
      LongcatAvatar16RequestSchema.safeParse({
        model: MODEL,
        callBackUrl: "not-a-url",
        input: DOCS_EXAMPLE_INPUT,
      }).success
    ).toBe(false);
  });

  it("rejects an OmniHuman 2.0 shaped request before any fetch", async () => {
    const mockFetch = vi.fn();
    const request = {
      model: MODEL,
      input: { image_urls: [IMAGE], audio_url: AUDIO },
    } as unknown as LongcatAvatar16Request;

    await expect(
      mockProvider(mockFetch).post.api.v1.jobs.createTask(
        request,
        mintKieCreateTaskOtp(request)
      )
    ).rejects.toMatchObject({
      name: "KieError",
      status: 400,
      message: expect.stringContaining("input.image_url"),
    });
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("validates the task result JSON", () => {
    const clip =
      "https://static.aiquickdraw.com/tools/example/1796632264795_kzrlDcE0.mp4";
    expect(
      LongcatAvatar16TaskResultJsonSchema.parse({ resultUrls: [clip] })
    ).toEqual({ resultUrls: [clip] });
    expect(LongcatAvatar16TaskResultJsonSchema.safeParse({}).success).toBe(
      false
    );
    expect(
      LongcatAvatar16TaskResultJsonSchema.safeParse({ resultUrls: [] }).success
    ).toBe(false);
  });
});

describe("LongCat Avatar 1.6 pricing", () => {
  const estimate = (input: Record<string, unknown>, durationSeconds?: number) =>
    computeEstimate({
      provider: "kie",
      payload: { model: MODEL, input },
      ...(durationSeconds === undefined
        ? {}
        : { costHints: { durationSeconds } }),
    });

  it("prices 480p at $0.03/s and 720p (default) at $0.06/s via costHints", () => {
    const est480 = estimate(
      { image_url: IMAGE, audio_url: AUDIO, resolution: "480p" },
      1
    );
    expect(est480.usd).toBeCloseTo(0.03, 6);
    expect(est480.breakdown.perUnitUsd).toBe(0.03);
    expect(classifyEstimate(est480)).toBe("expensive");

    const est720Default = estimate({ image_url: IMAGE, audio_url: AUDIO }, 10);
    expect(est720Default.usd).toBeCloseTo(0.6, 6);
    expect(est720Default.breakdown.perUnitUsd).toBe(0.06);
    expect(classifyEstimate(est720Default)).toBe("expensive");

    const est720Explicit = estimate(
      { image_url: IMAGE, audio_url: AUDIO, resolution: "720p" },
      2.5
    );
    expect(est720Explicit.usd).toBeCloseTo(0.15, 6);
    expect(est720Explicit.breakdown.perUnitUsd).toBe(0.06);
  });

  it("fails closed into prohibitive when costHints.durationSeconds is absent", () => {
    const est = estimate({
      image_url: IMAGE,
      audio_url: AUDIO,
      resolution: "480p",
    });
    expect(est.warnings.length).toBeGreaterThan(0);
    expect(classifyEstimate(est)).toBe("prohibitive");
  });

  it("does not price seed or nsfw_checker", () => {
    expect(
      estimate(
        {
          image_url: IMAGE,
          audio_url: AUDIO,
          resolution: "480p",
          seed: 42,
          nsfw_checker: false,
        },
        5
      ).usd
    ).toBe(
      estimate({ image_url: IMAGE, audio_url: AUDIO, resolution: "480p" }, 5)
        .usd
    );
  });

  it("matches the archived 2026-12-20 feed rows", () => {
    expect(evidence.feed.rows).toHaveLength(2);
    const byRes = Object.fromEntries(
      evidence.feed.rows.map((row) => [
        row.modelDescription.includes("480p") ? "480p" : "720p",
        Number(row.usdPrice),
      ])
    );
    expect(
      estimate({ image_url: IMAGE, audio_url: AUDIO, resolution: "480p" }, 1)
        .usd
    ).toBeCloseTo(byRes["480p"], 6);
    expect(
      estimate({ image_url: IMAGE, audio_url: AUDIO, resolution: "720p" }, 1)
        .usd
    ).toBeCloseTo(byRes["720p"], 6);
  });
});
