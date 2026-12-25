import { describe, expect, expectTypeOf, it } from "vitest";
import { z } from "zod";
import {
  createFal,
  type FalKlingV4p5PreviewTextToVideoParsedRequest,
  type FalKlingV4p5PreviewTextToVideoRequest,
  type FalKlingV4p5PreviewTextToVideoRequestInput,
} from "@apicity/fal";
import {
  FalKlingV4p5PreviewTextToVideoRequestSchema as schema,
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
// (sha256 8d07058e2e07b367d485d403465316dad18914d890f6f948cb3f93597bfa886b, ac-p31ire).
const endpoint = "kling/v4.5-preview/text-to-video";
const recorded = {
  prompt:
    "A lighthouse beam sweeps across a calm sea at dusk, slow aerial push-in.",
  duration: 3,
  resolution: "480p",
  aspect_ratio: "16:9",
} satisfies FalKlingV4p5PreviewTextToVideoRequest;

describe("Kling 4.5 Preview text-to-video contract", () => {
  it("mounts the leaf beside kling.v4p5Preview.referenceToVideo", () => {
    const provider = createFal({ apiKey: "test-key" });
    const { v4p5Preview } = provider.run.kling;
    expect(Object.keys(v4p5Preview)).toEqual(
      expect.arrayContaining(["referenceToVideo", "textToVideo"])
    );
    expect(v4p5Preview.textToVideo).toBe(
      provider.post.run.kling.v4p5Preview.textToVideo
    );
    expect(v4p5Preview.textToVideo.schema).toBe(schema);
    expect(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]).toBe(schema);
    expectTypeOf<FalKlingV4p5PreviewTextToVideoRequest>().toEqualTypeOf<
      z.input<typeof schema>
    >();
    expectTypeOf<FalKlingV4p5PreviewTextToVideoRequestInput>().toEqualTypeOf<FalKlingV4p5PreviewTextToVideoRequest>();
    expectTypeOf<FalKlingV4p5PreviewTextToVideoParsedRequest>().toEqualTypeOf<
      z.output<typeof schema>
    >();
  });

  it("describes the documented fields in order with their defaults", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "duration",
      "resolution",
      "aspect_ratio",
      "enable_safety_checker",
    ]);
    expect(schema.safeParse({}).success).toBe(false);
    // aspect_ratio defaults to 16:9 here, and to auto on reference-to-video.
    expect(schema.parse({ prompt: recorded.prompt })).toEqual({
      prompt: recorded.prompt,
      duration: 10,
      resolution: "1080p",
      aspect_ratio: "16:9",
      enable_safety_checker: true,
    });
  });

  it("enforces the field rules confirmed in free 422 probes", () => {
    const accepts = (body: Record<string, unknown>) =>
      schema.safeParse({ ...recorded, ...body }).success;

    for (const body of [
      // fal sets no minimum prompt length.
      { prompt: "" },
      { prompt: "a".repeat(52000) },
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
    ]) {
      expect(accepts(body), JSON.stringify(body).slice(0, 80)).toBe(true);
    }

    for (const body of [
      { prompt: "a".repeat(52001) },
      { prompt: null },
      { duration: 2 },
      { duration: 46 },
      { duration: 3.5 },
      { resolution: "720p" },
      { resolution: "4k" },
      { aspect_ratio: "2:3" },
      { enable_safety_checker: "maybe" },
    ]) {
      expect(accepts(body), JSON.stringify(body).slice(0, 80)).toBe(false);
    }
  });
});

describe("Kling 4.5 Preview text-to-video pricing", () => {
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
    const defaults = estimate({ prompt: recorded.prompt });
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
