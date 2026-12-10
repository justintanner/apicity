import { describe, expect, it } from "vitest";
import { FalGeminiOmniFlashV1p2EditRequestSchema as schema } from "@apicity/fal/zod";
import { fal as falPricing } from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

// Pinned against the live queue OpenAPI read on 2026-11-11 (sha256
// c9219206492f5ab5117bddbf35355c4fde4649978b382a876569f72b50be8bda, equal to
// the 2026-11-11 survey copy): `prompt` and `video_url` are required, the
// prompt stops at 20,000 characters with no minimum, and `resolution` is one
// of the documented lower-case values.
const endpoint = "google/gemini-omni-flash/v1.2/edit";
const input = {
  prompt: "Make this video anime. Keep everything else the same.",
  video_url: "https://example.com/source.mp4",
};

describe("Google Gemini Omni Flash 1.2 edit contract", () => {
  it("requires the prompt and the video and applies the documented default", () => {
    expect(schema.parse(input)).toStrictEqual({
      ...input,
      resolution: "720p",
    });
    expect(schema.safeParse({}).success).toBe(false);
    expect(schema.safeParse({ prompt: input.prompt }).success).toBe(false);
    expect(schema.safeParse({ video_url: input.video_url }).success).toBe(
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

  it.each(["https://example.com/clip.mp4", "data:video/mp4;base64,AAAA"])(
    "accepts video URL %s",
    (video_url) =>
      expect(schema.safeParse({ ...input, video_url }).success).toBe(true)
  );

  it.each([123, null, ["https://example.com/clip.mp4"]])(
    "rejects video URL %s",
    (video_url) =>
      expect(schema.safeParse({ ...input, video_url }).success).toBe(false)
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

  it("strips a duration and an aspect ratio, which this endpoint does not document", () => {
    const parsed = schema.parse({
      ...input,
      duration: 1,
      aspect_ratio: "9:16",
    });
    expect(parsed).not.toHaveProperty("duration");
    expect(parsed).not.toHaveProperty("aspect_ratio");
  });

  it("describes every documented field in order, without billing claims", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "video_url",
      "resolution",
    ]);
    expect(schema.shape.prompt.description).toBe(
      "A simple instruction describing the edit."
    );
    expect(schema.shape.video_url.description).toBe(
      "URL of the video to edit. Must be at most 15 seconds long."
    );
    expect(schema.shape.resolution.description).toBe(
      "The resolution of the edited video."
    );
    for (const [key, field] of Object.entries(schema.shape)) {
      expect(field.description ?? "", key).not.toMatch(/bill|price|\$|USD/i);
    }
  });

  it("carries no local rate or slug, only a display name", () => {
    expect(falPricing[endpoint]).toBeUndefined();
    expect(
      (MODEL_SLUGS.fal as Record<string, string>)[endpoint]
    ).toBeUndefined();
    expect((MODEL_DISPLAY.fal as Record<string, string>)[endpoint]).toBe(
      "Gemini Omni 1.2 Flash Edit"
    );
  });
});
