import { describe, expect, it } from "vitest";
import { FalLightricksLtx2p5TextToVideoFastRequestSchema as schema } from "@apicity/fal/zod";
import { computeEstimate } from "../../packages/provider/cost/src/compute";
import {
  fal as falPricing,
  FAL_DYNAMIC_PRICING_ENDPOINTS,
} from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

// Pinned against the live queue OpenAPI read on 2026-10-08 (sha256
// e28b04b1ed0b6c5db949484bb010eb2a010b8c795d72a2ab9e8a41fe946fa412, equal to
// the 2026-10-05 capture) and the sixteen unbilled 422 probes of the same day,
// which showed that upstream requires only `prompt`, bounds it at 1 to 5,000
// characters, and closes `duration`, `resolution`, `aspect_ratio`, `fps` and
// `camera_motion` to the documented values.
const endpoint = "lightricks/ltx-2.5/text-to-video/fast";
const input = {
  prompt:
    "Through-the-veil shot of a bride's face during an Indian wedding ceremony, camera positioned behind the sheer red dupatta fabric, the embroidered pattern creating a textured overlay on her face, her eyes lined with kohl looking down at henna-covered hands, marigold garlands in soft background bokeh, 85mm f/1.2 focused through the fabric layer, warm tungsten and candlelight, Mira Nair Monsoon Wedding intimacy",
};
const recorded = {
  ...input,
  duration: 6 as const,
  resolution: "720p" as const,
};

describe("Lightricks LTX-2.5 text-to-video fast contract", () => {
  it("requires the prompt alone and applies the documented defaults", () => {
    expect(schema.parse(input)).toStrictEqual({
      ...input,
      duration: "auto",
      resolution: "1080p",
      aspect_ratio: "16:9",
      fps: 25,
      generate_audio: true,
    });
    expect(schema.parse(recorded)).toStrictEqual({
      ...recorded,
      aspect_ratio: "16:9",
      fps: 25,
      generate_audio: true,
    });
    expect(schema.safeParse({}).success).toBe(false);
    expect(schema.safeParse({ duration: 6, resolution: "720p" }).success).toBe(
      false
    );
  });

  it("bounds the prompt at 1 to 5,000 characters", () => {
    expect(schema.safeParse({ prompt: "" }).success).toBe(false);
    expect(schema.safeParse({ prompt: "   " }).success).toBe(true);
    expect(schema.safeParse({ prompt: "p".repeat(5000) }).success).toBe(true);
    expect(schema.safeParse({ prompt: "p".repeat(5001) }).success).toBe(false);
  });

  it("rejects a prompt that is not a string, as upstream does", () => {
    expect(schema.safeParse({ prompt: 123 }).success).toBe(false);
  });

  it.each([6, 8, 10, 12, 14, 16, 18, 20, "auto"])(
    "accepts duration %s",
    (duration) =>
      expect(schema.safeParse({ ...input, duration }).success).toBe(true)
  );

  it.each([5, 7, 22, 8.5, "Auto", null])("rejects duration %s", (duration) =>
    expect(schema.safeParse({ ...input, duration }).success).toBe(false)
  );

  it.each(["720p", "1080p", "1440p", "2160p"])(
    "accepts resolution %s",
    (resolution) =>
      expect(schema.safeParse({ ...input, resolution }).success).toBe(true)
  );

  it.each(["720P", "4K", "4k", "480p", "auto", "", null])(
    "rejects resolution %s",
    (resolution) =>
      expect(schema.safeParse({ ...input, resolution }).success).toBe(false)
  );

  it.each(["16:9", "9:16"])("accepts aspect ratio %s", (aspect_ratio) =>
    expect(schema.safeParse({ ...input, aspect_ratio }).success).toBe(true)
  );

  it.each(["1:1", "auto", "", null])(
    "rejects aspect ratio %s",
    (aspect_ratio) =>
      expect(schema.safeParse({ ...input, aspect_ratio }).success).toBe(false)
  );

  it.each([24, 25, 48, 50])("accepts fps %i", (fps) =>
    expect(schema.safeParse({ ...input, fps }).success).toBe(true)
  );

  it.each([30, "25", null])("rejects fps %s", (fps) =>
    expect(schema.safeParse({ ...input, fps }).success).toBe(false)
  );

  it.each([true, false])("accepts generate_audio %s", (generate_audio) =>
    expect(schema.safeParse({ ...input, generate_audio }).success).toBe(true)
  );

  it.each(["maybe", null])("rejects generate_audio %s", (generate_audio) =>
    expect(schema.safeParse({ ...input, generate_audio }).success).toBe(false)
  );

  it.each([
    "dolly_in",
    "dolly_out",
    "dolly_left",
    "dolly_right",
    "jib_up",
    "jib_down",
    "static",
    "focus_shift",
    null,
  ])("accepts camera motion %s", (camera_motion) =>
    expect(schema.safeParse({ ...input, camera_motion }).success).toBe(true)
  );

  it.each(["zoom_in", "Dolly_In", ""])(
    "rejects camera motion %s",
    (camera_motion) =>
      expect(schema.safeParse({ ...input, camera_motion }).success).toBe(false)
  );

  it("strips an unknown field, as upstream ignores one", () => {
    const parsed = schema.parse({ ...input, bogus_field: 1 });
    expect(parsed).not.toHaveProperty("bogus_field");
  });

  it("describes every documented field in order, without billing claims", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "duration",
      "resolution",
      "aspect_ratio",
      "fps",
      "generate_audio",
      "camera_motion",
    ]);
    for (const [key, field] of Object.entries(schema.shape)) {
      expect(field.description, key).toBeTruthy();
      expect(field.description ?? "", key).not.toMatch(/bill|price|\$|USD/i);
    }
  });

  // The duration defaults to "auto", which lets the model choose the length,
  // so an omitted or "auto" duration prices only through the cost-only hint.
  it.each([
    ["an omitted", input],
    ["an auto", { ...input, duration: "auto" as const }],
  ])("prices %s duration only through a length hint", (_label, payload) => {
    const unhinted = computeEstimate({ provider: "fal", endpoint, payload });
    expect(unhinted.usd).toBe(0);
    expect(unhinted.warnings.join(" ")).toMatch(/could not derive units/);
    expect(unhinted.warnings.join(" ")).toContain("costHints.durationSeconds");
    const hinted = computeEstimate({
      provider: "fal",
      endpoint,
      payload,
      costHints: { durationSeconds: 10 },
    });
    expect(hinted.usd).toBeCloseTo(1.3);
    expect(hinted.warnings).toEqual([]);
  });

  it("is statically priced, with a slug and a display name", () => {
    expect(FAL_DYNAMIC_PRICING_ENDPOINTS).not.toContain(endpoint);
    expect(falPricing[endpoint]?.source).toEqual({
      url: "https://fal.ai/models/lightricks/ltx-2.5/text-to-video/fast",
      asOf: "2026-10-08",
    });
    expect((MODEL_SLUGS.fal as Record<string, string>)[endpoint]).toBe(
      "ltx2p5f"
    );
    expect((MODEL_DISPLAY.fal as Record<string, string>)[endpoint]).toBe(
      "LTX 2.5 Fast"
    );
  });
});
