import { describe, expect, it } from "vitest";
import { FalMinimaxH3MaxImageToVideoRequestSchema as schema } from "@apicity/fal/zod";
import {
  fal as falPricing,
  FAL_DYNAMIC_PRICING_ENDPOINTS,
} from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

// Pinned against the live queue OpenAPI read on 2026-10-07 (sha256
// e02d77ea9944e008a286b333e6ca48df2e6b83a1c4b1d6de70cfe78b6a07967a) and the
// two unbilled 422 probes of the same day, which showed that upstream requires
// `prompt` alone and closes `prompt_expansion_mode` to four values.
const endpoint = "minimax/h3-max/image-to-video";
const input = { prompt: "The camera slowly pulls back." };

describe("MiniMax H3 Max image-to-video contract", () => {
  it("requires only the prompt and applies the documented defaults", () => {
    expect(schema.parse(input)).toStrictEqual({
      ...input,
      duration: 5,
      resolution: "768P",
      enable_safety_checker: true,
      sync_mode: false,
      prompt_expansion_mode: "balanced",
    });
    expect(schema.safeParse({}).success).toBe(false);
    expect(
      schema.safeParse({ image_url: "https://example.com/a.jpg" }).success
    ).toBe(false);
  });

  it("caps the prompt between 1 and 50,000 characters", () => {
    expect(schema.safeParse({ prompt: "" }).success).toBe(false);
    expect(schema.safeParse({ prompt: "p".repeat(50000) }).success).toBe(true);
    expect(schema.safeParse({ prompt: "p".repeat(50001) }).success).toBe(false);
  });

  it.each([0.92, 1, 5.5, 15])("accepts duration %s", (duration) =>
    expect(schema.safeParse({ ...input, duration }).success).toBe(true)
  );

  it.each([0, 0.91, 15.1, "5"])("rejects duration %s", (duration) =>
    expect(schema.safeParse({ ...input, duration }).success).toBe(false)
  );

  it.each(["480P", "768P", "1080P"])("accepts resolution %s", (resolution) =>
    expect(schema.safeParse({ ...input, resolution }).success).toBe(true)
  );

  it.each(["2K", "4K", "720P", "480p"])("rejects resolution %s", (resolution) =>
    expect(schema.safeParse({ ...input, resolution }).success).toBe(false)
  );

  it("takes the four expansion modes upstream's validator accepts", () => {
    for (const mode of ["disabled", "fast", "balanced", "quality"]) {
      expect(
        schema.safeParse({ ...input, prompt_expansion_mode: mode }).success,
        mode
      ).toBe(true);
    }
    for (const mode of ["bogus", "", null]) {
      expect(
        schema.safeParse({ ...input, prompt_expansion_mode: mode }).success,
        String(mode)
      ).toBe(false);
    }
  });

  it.each([null, 0, 42])("accepts seed %s", (seed) =>
    expect(schema.safeParse({ ...input, seed }).success).toBe(true)
  );

  it("rejects a fractional seed", () =>
    expect(schema.safeParse({ ...input, seed: 1.5 }).success).toBe(false));

  it("accepts either keyframe alone, both, or null", () => {
    for (const frames of [
      { image_url: "https://example.com/a.jpg" },
      { end_image_url: "https://example.com/b.jpg" },
      {
        image_url: "https://example.com/a.jpg",
        end_image_url: "https://example.com/b.jpg",
      },
      { image_url: null, end_image_url: null },
    ]) {
      expect(schema.safeParse({ ...input, ...frames }).success).toBe(true);
    }
  });

  it("needs a non-blank target audio URL when one is given", () => {
    for (const target_audio_url of [
      "https://example.com/a.wav",
      "data:audio/wav;base64,AAAA",
      null,
    ]) {
      expect(
        schema.safeParse({ ...input, target_audio_url }).success,
        String(target_audio_url)
      ).toBe(true);
    }
    for (const target_audio_url of ["", "   "]) {
      expect(
        schema.safeParse({ ...input, target_audio_url }).success,
        JSON.stringify(target_audio_url)
      ).toBe(false);
    }
  });

  it.each(["enable_safety_checker", "sync_mode"])(
    "takes a boolean %s only",
    (key) => {
      expect(schema.safeParse({ ...input, [key]: false }).success).toBe(true);
      expect(schema.safeParse({ ...input, [key]: "false" }).success).toBe(
        false
      );
    }
  );

  it("strips an unknown key, as the h3Max extend-video sibling does", () =>
    expect(schema.parse({ ...input, legacy: true })).not.toHaveProperty(
      "legacy"
    ));

  it("describes every documented field without billing claims", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "duration",
      "resolution",
      "seed",
      "enable_safety_checker",
      "sync_mode",
      "prompt_expansion_mode",
      "target_audio_url",
      "image_url",
      "end_image_url",
    ]);
    for (const [key, field] of Object.entries(schema.shape)) {
      expect(field.description, key).toBeTruthy();
      expect(field.description ?? "", key).not.toMatch(/bill|price|\$|USD/i);
    }
  });

  it("is statically priced, with a slug and a display name", () => {
    expect(FAL_DYNAMIC_PRICING_ENDPOINTS).not.toContain(endpoint);
    expect(falPricing[endpoint]?.source).toEqual({
      url: "https://fal.ai/models/minimax/h3-max/image-to-video",
      asOf: "2026-11-16",
    });
    expect((MODEL_SLUGS.fal as Record<string, string>)[endpoint]).toBe(
      "h3mi2v"
    );
    expect((MODEL_DISPLAY.fal as Record<string, string>)[endpoint]).toBe(
      "H3 Max Image To Video"
    );
  });
});
