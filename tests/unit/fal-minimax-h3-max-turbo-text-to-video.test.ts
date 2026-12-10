import { describe, expect, it } from "vitest";
import { FalMinimaxH3MaxTurboTextToVideoRequestSchema as schema } from "@apicity/fal/zod";
import {
  fal as falPricing,
  FAL_DYNAMIC_PRICING_ENDPOINTS,
} from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

// Pinned against the live queue OpenAPI read on 2026-10-08 (sha256
// 9b7bf7b9426d9a694a03a9f4b3e3d8bd01971d2c65c30ddf479d095feb95692c) and the
// three unbilled 422 probes of the same day, which showed that upstream
// requires `prompt` alone, closes `prompt_expansion_mode` and `aspect_ratio`,
// and bounds `duration` from 0.92 to 15 seconds.
const endpoint = "minimax/h3-max-turbo/text-to-video";
const input = { prompt: "A white kitten chases a butterfly." };

describe("MiniMax H3 Max Turbo text-to-video contract", () => {
  it("requires only the prompt and applies the documented defaults", () => {
    expect(schema.parse(input)).toStrictEqual({
      ...input,
      duration: 5,
      resolution: "768P",
      enable_safety_checker: true,
      sync_mode: false,
      prompt_expansion_mode: "balanced",
      aspect_ratio: "16:9",
    });
    expect(schema.safeParse({}).success).toBe(false);
    expect(schema.safeParse({ aspect_ratio: "1:1" }).success).toBe(false);
  });

  it("caps the prompt between 1 and 50,000 characters", () => {
    expect(schema.safeParse({ prompt: "" }).success).toBe(false);
    expect(schema.safeParse({ prompt: "p".repeat(50000) }).success).toBe(true);
    expect(schema.safeParse({ prompt: "p".repeat(50001) }).success).toBe(false);
  });

  it.each([0.92, 1, 5.5, 15])("accepts duration %s", (duration) =>
    expect(schema.safeParse({ ...input, duration }).success).toBe(true)
  );

  it.each([0, 0.91, 15.01, "5"])("rejects duration %s", (duration) =>
    expect(schema.safeParse({ ...input, duration }).success).toBe(false)
  );

  it.each(["480P", "768P", "1080P"])("accepts resolution %s", (resolution) =>
    expect(schema.safeParse({ ...input, resolution }).success).toBe(true)
  );

  it.each(["2K", "4K", "720P", "480p"])("rejects resolution %s", (resolution) =>
    expect(schema.safeParse({ ...input, resolution }).success).toBe(false)
  );

  it.each(["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])(
    "accepts aspect ratio %s",
    (aspect_ratio) =>
      expect(schema.safeParse({ ...input, aspect_ratio }).success).toBe(true)
  );

  it.each(["2:1", "16:10", "auto", "", null])(
    "rejects aspect ratio %s",
    (aspect_ratio) =>
      expect(schema.safeParse({ ...input, aspect_ratio }).success).toBe(false)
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

  it("strips the image-to-video sibling's keyframes, which it does not document", () => {
    const parsed = schema.parse({
      ...input,
      image_url: "https://example.com/first.jpg",
      end_image_url: "https://example.com/last.jpg",
    });
    expect(parsed).not.toHaveProperty("image_url");
    expect(parsed).not.toHaveProperty("end_image_url");
  });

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
      "aspect_ratio",
    ]);
    for (const [key, field] of Object.entries(schema.shape)) {
      expect(field.description, key).toBeTruthy();
      expect(field.description ?? "", key).not.toMatch(/bill|price|\$|USD/i);
    }
  });

  it("is statically priced, with a slug and a display name", () => {
    expect(FAL_DYNAMIC_PRICING_ENDPOINTS).not.toContain(endpoint);
    expect(falPricing[endpoint]?.source).toEqual({
      url: "https://fal.ai/models/minimax/h3-max-turbo/text-to-video",
      asOf: "2026-11-16",
    });
    expect((MODEL_SLUGS.fal as Record<string, string>)[endpoint]).toBe(
      "h3mtt2v"
    );
    expect((MODEL_DISPLAY.fal as Record<string, string>)[endpoint]).toBe(
      "H3 Max Turbo Text To Video"
    );
  });
});
