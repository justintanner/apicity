import { describe, expect, expectTypeOf, it } from "vitest";
import { z } from "zod";
import {
  createFal,
  type FalKlingV4p5PreviewReferenceToVideoParsedRequest,
  type FalKlingV4p5PreviewReferenceToVideoRequest,
  type FalKlingV4p5PreviewReferenceToVideoRequestInput,
} from "@apicity/fal";
import {
  FalKlingV4p5PreviewReferenceToVideoRequestSchema as schema,
  FAL_ENDPOINT_REQUEST_SCHEMAS,
} from "@apicity/fal/zod";
import { computeEstimate } from "../../packages/provider/cost/src/compute";
import {
  fal as falPricing,
  FAL_DYNAMIC_PRICING_ENDPOINTS,
} from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";
import type { CostHints } from "../../packages/provider/cost/src/types";

// Pinned against the live queue OpenAPI read on 2026-12-23
// (sha256 f0f6659f85bb40668a57ab1b639ece67e28270502c9e0362cbd3e9878cf98f8d, ac-t11wnc).
const endpoint = "kling/v4.5-preview/reference-to-video";
const recorded = {
  prompt: "The cat in @Image1 blinks slowly and tilts its head.",
  image_urls: [
    "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg",
  ],
  duration: 3,
  resolution: "480p",
} satisfies FalKlingV4p5PreviewReferenceToVideoRequest;

describe("Kling 4.5 Preview reference-to-video contract", () => {
  it("mounts the leaf under kling.v4p5Preview beside kling.v4", () => {
    const provider = createFal({ apiKey: "test-key" });
    const { kling } = provider.run;
    expect(Object.keys(kling).sort()).toEqual(["v4", "v4p5Preview"]);
    expect(Object.keys(kling.v4p5Preview)).toContain("referenceToVideo");
    expect(kling.v4p5Preview.referenceToVideo).toBe(
      provider.post.run.kling.v4p5Preview.referenceToVideo
    );
    expect(kling.v4p5Preview.referenceToVideo.schema).toBe(schema);
    expect(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]).toBe(schema);
    expectTypeOf<FalKlingV4p5PreviewReferenceToVideoRequest>().toEqualTypeOf<
      z.input<typeof schema>
    >();
    expectTypeOf<FalKlingV4p5PreviewReferenceToVideoRequestInput>().toEqualTypeOf<FalKlingV4p5PreviewReferenceToVideoRequest>();
    expectTypeOf<FalKlingV4p5PreviewReferenceToVideoParsedRequest>().toEqualTypeOf<
      z.output<typeof schema>
    >();
  });

  it("describes the documented fields in order with their defaults", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "image_urls",
      "duration",
      "resolution",
      "aspect_ratio",
      "enable_safety_checker",
    ]);
    expect(schema.safeParse({}).success).toBe(false);
    expect(schema.safeParse({ prompt: "x" }).success).toBe(false);
    expect(schema.safeParse({ image_urls: recorded.image_urls }).success).toBe(
      false
    );
    expect(
      schema.parse({
        prompt: recorded.prompt,
        image_urls: recorded.image_urls,
      })
    ).toEqual({
      prompt: recorded.prompt,
      image_urls: recorded.image_urls,
      duration: 10,
      resolution: "1080p",
      aspect_ratio: "auto",
      enable_safety_checker: true,
    });
  });

  it("enforces the field rules confirmed in free 422 probes", () => {
    const accepts = (body: Record<string, unknown>) =>
      schema.safeParse({ ...recorded, ...body }).success;

    for (const body of [
      { duration: 3 },
      { duration: 45 },
      { duration: null },
      { resolution: "480p" },
      { resolution: "1080p" },
      { aspect_ratio: "auto" },
      { aspect_ratio: "16:9" },
      { aspect_ratio: "9:16" },
      { aspect_ratio: "1:1" },
      { aspect_ratio: "4:3" },
      { aspect_ratio: "3:4" },
      { aspect_ratio: "21:9" },
      { enable_safety_checker: false },
      { image_urls: ["data:image/jpeg;base64,AA=="] },
      {
        image_urls: Array.from(
          { length: 9 },
          (_, i) => `https://example.com/ref-${i}.png`
        ),
      },
      { prompt: "a".repeat(52000) },
    ]) {
      expect(accepts(body), JSON.stringify(body)).toBe(true);
    }

    for (const body of [
      { prompt: "" },
      { prompt: "a".repeat(52001) },
      { prompt: null },
      { image_urls: [] },
      { image_urls: null },
      { image_urls: ["not-a-url"] },
      {
        image_urls: Array.from(
          { length: 10 },
          (_, i) => `https://example.com/ref-${i}.png`
        ),
      },
      { duration: 2 },
      { duration: 46 },
      { duration: 3.5 },
      { resolution: "720p" },
      { resolution: "4k" },
      { aspect_ratio: "2:3" },
      { enable_safety_checker: "true" },
    ]) {
      expect(accepts(body), JSON.stringify(body)).toBe(false);
    }
  });
});

describe("Kling 4.5 Preview reference-to-video pricing", () => {
  const estimate = (payload: Record<string, unknown>, costHints?: CostHints) =>
    computeEstimate({
      provider: "fal",
      endpoint,
      payload,
      ...(costHints ? { costHints } : {}),
    });

  it("prices output seconds at $0.066/s (480p Draft Mode) and $0.246/s (1080p)", () => {
    const draft = estimate(recorded);
    expect(draft.warnings).toEqual([]);
    expect(draft.usd).toBeCloseTo(0.198, 10);
    expect(draft.breakdown).toEqual({
      units: 3,
      unit: "seconds",
      perUnitUsd: 0.066,
    });

    const fiveSecDraft = estimate({ ...recorded, duration: 5 });
    expect(fiveSecDraft.warnings).toEqual([]);
    expect(fiveSecDraft.usd).toBeCloseTo(0.33, 10);

    const fiveSecHd = estimate({
      ...recorded,
      resolution: "1080p",
      duration: 5,
    });
    expect(fiveSecHd.warnings).toEqual([]);
    expect(fiveSecHd.usd).toBeCloseTo(1.23, 10);

    // Defaults: 1080p at 10 s = $2.46.
    const defaults = estimate({
      prompt: recorded.prompt,
      image_urls: recorded.image_urls,
    });
    expect(defaults.warnings).toEqual([]);
    expect(defaults.usd).toBeCloseTo(2.46, 10);
    expect(defaults.breakdown).toEqual({
      units: 10,
      unit: "seconds",
      perUnitUsd: 0.246,
    });
  });

  it("requires costHints.durationSeconds when duration is null", () => {
    const missingHint = estimate({ ...recorded, duration: null });
    expect(missingHint.usd).toBe(0);
    expect(missingHint.warnings.join(" ")).toContain(
      "costHints.durationSeconds"
    );

    const withHint = estimate(
      { ...recorded, duration: null, resolution: "1080p" },
      { durationSeconds: 30 }
    );
    expect(withHint.warnings).toEqual([]);
    expect(withHint.usd).toBeCloseTo(7.38, 10);
  });

  it("fails closed on invalid resolution or out-of-range duration", () => {
    const badRes = estimate({ ...recorded, resolution: "720p" });
    expect(badRes.usd).toBe(0);
    expect(badRes.warnings.length).toBeGreaterThan(0);

    const nullRes = estimate({ ...recorded, resolution: null });
    expect(nullRes.usd).toBe(0);
    expect(nullRes.warnings.length).toBeGreaterThan(0);

    for (const duration of [2, 46, 3.5]) {
      const badDur = estimate({ ...recorded, duration });
      expect(badDur.usd).toBe(0);
      expect(badDur.warnings.join(" ")).toContain("3 to 45");
    }
  });

  it("is statically priced with the card source, slug, and display name", () => {
    expect(FAL_DYNAMIC_PRICING_ENDPOINTS).not.toContain(endpoint);
    expect(falPricing[endpoint]?.source).toEqual({
      url: `https://fal.ai/models/${endpoint}`,
      asOf: "2026-12-23",
    });
    expect(MODEL_SLUGS.fal[endpoint]).toBe("kling4p5");
    expect(MODEL_DISPLAY.fal[endpoint]).toBe("Kling 4.5 Preview");
  });
});
