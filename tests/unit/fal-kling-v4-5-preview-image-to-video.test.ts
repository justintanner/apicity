import { describe, expect, expectTypeOf, it } from "vitest";
import { z } from "zod";
import {
  createFal,
  type FalKlingV4p5PreviewImageToVideoParsedRequest,
  type FalKlingV4p5PreviewImageToVideoRequest,
  type FalKlingV4p5PreviewImageToVideoRequestInput,
} from "@apicity/fal";
import {
  FalKlingV4p5PreviewImageToVideoRequestSchema as schema,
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

// Pinned against the live queue OpenAPI read on 2026-12-25
// (sha256 ebda9f54a53f115c8d6a584f8abf0eaabaee3433d9801462c8dc96679b1a1324, ac-9i8n1y).
const endpoint = "kling/v4.5-preview/image-to-video";
const image = "https://example.com/start.jpg";
const recorded = {
  prompt: "The cat in @image_1 blinks and slowly turns its head.",
  start_image_url:
    "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg",
  duration: 3,
  resolution: "480p",
} satisfies FalKlingV4p5PreviewImageToVideoRequest;

describe("Kling 4.5 Preview image-to-video contract", () => {
  it("mounts the leaf beside referenceToVideo and textToVideo", () => {
    const provider = createFal({ apiKey: "test-key" });
    const { v4p5Preview } = provider.run.kling;
    expect(Object.keys(v4p5Preview)).toEqual(
      expect.arrayContaining([
        "imageToVideo",
        "referenceToVideo",
        "textToVideo",
      ])
    );
    expect(v4p5Preview.imageToVideo).toBe(
      provider.post.run.kling.v4p5Preview.imageToVideo
    );
    expect(v4p5Preview.imageToVideo.schema).toBe(schema);
    expect(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]).toBe(schema);
    expectTypeOf<FalKlingV4p5PreviewImageToVideoRequest>().toEqualTypeOf<
      z.input<typeof schema>
    >();
    expectTypeOf<FalKlingV4p5PreviewImageToVideoRequestInput>().toEqualTypeOf<FalKlingV4p5PreviewImageToVideoRequest>();
    expectTypeOf<FalKlingV4p5PreviewImageToVideoParsedRequest>().toEqualTypeOf<
      z.output<typeof schema>
    >();
  });

  it("describes the documented fields in order with their defaults", () => {
    // No aspect_ratio: the output follows the start image, else the end image.
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "start_image_url",
      "end_image_url",
      "duration",
      "resolution",
      "enable_safety_checker",
    ]);
    expect(schema.parse({ start_image_url: image })).toEqual({
      start_image_url: image,
      duration: 10,
      resolution: "1080p",
      enable_safety_checker: true,
    });
  });

  it("enforces the field rules confirmed in free 422 probes", () => {
    const accepts = (body: Record<string, unknown>) =>
      schema.safeParse({ ...recorded, ...body }).success;

    for (const body of [
      { prompt: "" },
      { prompt: null },
      { prompt: undefined },
      { prompt: "a".repeat(52000) },
      { start_image_url: "http://example.com/start.jpg" },
      { start_image_url: "data:image/jpeg;base64,AAAA" },
      { end_image_url: null },
      { end_image_url: image },
      { duration: 3 },
      { duration: 45 },
      { duration: null },
      { resolution: "480p" },
      { resolution: "1080p" },
      { enable_safety_checker: false },
    ]) {
      expect(accepts(body), JSON.stringify(body).slice(0, 80)).toBe(true);
    }

    for (const body of [
      { prompt: "a".repeat(52001) },
      { start_image_url: "not-a-url" },
      { start_image_url: "" },
      { end_image_url: "not-a-url" },
      { duration: 2 },
      { duration: 46 },
      { duration: 3.5 },
      { resolution: "720p" },
      { resolution: "4k" },
      { enable_safety_checker: "maybe" },
    ]) {
      expect(accepts(body), JSON.stringify(body).slice(0, 80)).toBe(false);
    }
  });

  it("restates the documented rule that an end image needs a prompt", () => {
    for (const prompt of [undefined, null]) {
      const result = schema.safeParse({
        prompt,
        start_image_url: image,
        end_image_url: image,
      });
      expect(result.success).toBe(false);
      expect(result.error?.issues).toMatchObject([
        { path: ["prompt"], message: expect.stringContaining(endpoint) },
      ]);
    }
    // An end image alone is a documented mode ("a start frame, an end frame or
    // both").
    expect(
      schema.safeParse({ prompt: recorded.prompt, end_image_url: image })
        .success
    ).toBe(true);
  });
});

describe("Kling 4.5 Preview image-to-video pricing", () => {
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

    // The card's own examples: 5 s is $0.33 in Draft Mode, $1.23 at 1080p.
    expect(estimate({ ...recorded, duration: 5 }).usd).toBeCloseTo(0.33, 10);
    expect(
      estimate({ ...recorded, resolution: "1080p", duration: 5 }).usd
    ).toBeCloseTo(1.23, 10);

    // Defaults: 1080p at 10 s = $2.46.
    const defaults = estimate({ start_image_url: image });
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
      `fal '${endpoint}': duration null`
    );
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
    for (const resolution of ["720p", null]) {
      const bad = estimate({ ...recorded, resolution });
      expect(bad.usd).toBe(0);
      expect(bad.warnings.length).toBeGreaterThan(0);
    }
    for (const duration of [2, 46, 3.5]) {
      const bad = estimate({ ...recorded, duration });
      expect(bad.usd).toBe(0);
      expect(bad.warnings.join(" ")).toContain("3 to 45");
    }
  });

  it("is statically priced with the card source, slug, and display name", () => {
    expect(FAL_DYNAMIC_PRICING_ENDPOINTS).not.toContain(endpoint);
    expect(falPricing[endpoint]?.source).toEqual({
      url: `https://fal.ai/models/${endpoint}`,
      asOf: "2026-12-25",
    });
    expect(MODEL_SLUGS.fal[endpoint]).toBe("kling4p5");
    expect(MODEL_DISPLAY.fal[endpoint]).toBe("Kling 4.5 Preview");
  });
});
