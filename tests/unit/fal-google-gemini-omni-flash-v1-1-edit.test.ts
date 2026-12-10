import { describe, expect, it } from "vitest";
import { FalGeminiOmniFlashV1p1EditRequestSchema as schema } from "@apicity/fal/zod";
import { fal as falPricing } from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

// Pinned against the live queue OpenAPI read on 2026-10-08 (sha256
// aa6fcfa124fb288a50ea9fae76153e737f7ec3c73181093be5f53df1e4e6ae49, equal to
// the 2026-10-05 capture) and the seven unbilled 422 probes of the same day,
// which showed that upstream requires `prompt` and `video_url`, bounds the
// prompt at 20,000 characters, closes `resolution` to the documented
// lower-case values, and checks `video_url` only as a string.
const endpoint = "google/gemini-omni-flash/v1.1/edit";
const input = {
  prompt: "Make this video anime. Keep everything else the same.",
  video_url: "https://example.com/source.mp4",
};

describe("Google Gemini Omni Flash 1.1 edit contract", () => {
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

  it("describes every documented field without billing claims", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "video_url",
      "resolution",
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
      "Gemini Omni 1.1 Flash Edit"
    );
  });
});
