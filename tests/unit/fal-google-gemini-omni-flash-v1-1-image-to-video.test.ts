import { describe, expect, it } from "vitest";
import { FalGeminiOmniFlashV1p1ImageToVideoRequestSchema as schema } from "@apicity/fal/zod";
import { fal as falPricing } from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

// Pinned against the live queue OpenAPI read on 2026-10-08 (sha256
// e79c3b8583b43fc832171af11a5001109f4d897fd3ca211055b565b640f74d4e, equal to
// the 2026-10-05 capture) and the eleven unbilled 422 probes of the same day,
// which showed that upstream requires `prompt` and `image_url`, bounds the
// prompt at 20,000 characters, takes `end_image_url` as a string or null,
// takes `duration` as an integer from 3 to 10, and closes `aspect_ratio` and
// `resolution` to the documented values.
const endpoint = "google/gemini-omni-flash/v1.1/image-to-video";
const input = {
  prompt: "The dog turns its head and wags its tail in warm sunlight.",
  image_url:
    "https://storage.googleapis.com/falserverless/example_inputs/dog.png",
};
const recorded = {
  ...input,
  resolution: "360p" as const,
  duration: 3,
};

describe("Google Gemini Omni Flash 1.1 image-to-video contract", () => {
  it("requires the prompt and the first image and applies the documented defaults", () => {
    expect(schema.parse(input)).toStrictEqual({
      ...input,
      aspect_ratio: "16:9",
      resolution: "720p",
      duration: 8,
    });
    expect(schema.parse(recorded)).toStrictEqual({
      ...recorded,
      aspect_ratio: "16:9",
    });
    expect(schema.safeParse({}).success).toBe(false);
    expect(schema.safeParse({ prompt: input.prompt }).success).toBe(false);
    expect(schema.safeParse({ image_url: input.image_url }).success).toBe(
      false
    );
  });

  it("caps the prompt at 20,000 characters, with no documented minimum", () => {
    expect(schema.safeParse({ ...input, prompt: "" }).success).toBe(true);
    expect(
      schema.safeParse({ ...input, prompt: "p".repeat(20000) }).success
    ).toBe(true);
    expect(
      schema.safeParse({ ...input, prompt: "p".repeat(20001) }).success
    ).toBe(false);
  });

  it.each(["https://example.com/first.png", "not-a-url", ""])(
    "accepts the first-frame string %j, as upstream checks no URL",
    (image_url) =>
      expect(schema.safeParse({ ...input, image_url }).success).toBe(true)
  );

  it.each([
    ["a number", 123],
    ["null", null],
    ["a list", ["https://example.com/first.png"]],
  ])("rejects image_url given %s", (_label, image_url) =>
    expect(schema.safeParse({ ...input, image_url }).success).toBe(false)
  );

  it.each([
    ["a URL", "https://example.com/last.png"],
    ["null", null],
  ])("accepts an end frame given %s", (_label, end_image_url) =>
    expect(schema.parse({ ...input, end_image_url }).end_image_url).toBe(
      end_image_url
    )
  );

  it.each([
    ["a number", 123],
    ["a list", ["https://example.com/last.png"]],
  ])("rejects end_image_url given %s", (_label, end_image_url) =>
    expect(schema.safeParse({ ...input, end_image_url }).success).toBe(false)
  );

  it.each(["16:9", "9:16"])("accepts aspect ratio %s", (aspect_ratio) =>
    expect(schema.safeParse({ ...input, aspect_ratio }).success).toBe(true)
  );

  it.each(["1:1", "4:3", "auto", ""])(
    "rejects aspect ratio %s",
    (aspect_ratio) =>
      expect(schema.safeParse({ ...input, aspect_ratio }).success).toBe(false)
  );

  it.each(["360p", "720p", "1080p", "4k"])(
    "accepts resolution %s",
    (resolution) =>
      expect(schema.safeParse({ ...input, resolution }).success).toBe(true)
  );

  it.each(["360P", "480p", "1080P", "4K", "auto", ""])(
    "rejects resolution %s",
    (resolution) =>
      expect(schema.safeParse({ ...input, resolution }).success).toBe(false)
  );

  it.each([3, 10])("accepts duration %i", (duration) =>
    expect(schema.safeParse({ ...input, duration }).success).toBe(true)
  );

  it.each([2, 11, 4.5])("rejects duration %s", (duration) =>
    expect(schema.safeParse({ ...input, duration }).success).toBe(false)
  );

  it("strips an unknown field, as upstream ignores one", () => {
    const parsed = schema.parse({ ...input, bogus_field: 1 });
    expect(parsed).not.toHaveProperty("bogus_field");
  });

  it("describes every documented field in order, without billing claims", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "image_url",
      "end_image_url",
      "aspect_ratio",
      "resolution",
      "duration",
    ]);
    for (const [key, field] of Object.entries(schema.shape)) {
      expect(field.description, key).toBeTruthy();
      expect(field.description ?? "", key).not.toMatch(/bill|price|\$|USD/i);
    }
  });

  it("carries no local rate or slug, only a display name", () => {
    expect(falPricing[endpoint]).toBeUndefined();
    expect(
      (MODEL_SLUGS.fal as Record<string, string>)[endpoint]
    ).toBeUndefined();
    expect((MODEL_DISPLAY.fal as Record<string, string>)[endpoint]).toBe(
      "Gemini Omni 1.1 Flash"
    );
  });
});
