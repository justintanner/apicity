import { describe, expect, it } from "vitest";
import { type FalGeminiOmniFlashV1p2ExtendRequest } from "@apicity/fal";
import { FalGeminiOmniFlashV1p2ExtendRequestSchema as schema } from "@apicity/fal/zod";
import { fal as falPricing } from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

// Pinned against the live queue OpenAPI read on 2026-11-11 (sha256
// af1581b1a8499a3245d80ae7cfb050e4821ee4e9cfae0dc2bc540f0a5cc4b054, equal to
// the 2026-11-11 survey copy): `prompt` and `video_url` are required, and the
// continuation runs a whole number of seconds from 3 to 10.
const endpoint = "google/gemini-omni-flash/v1.2/extend";
const recorded = {
  prompt: "Continue the scene for a moment.",
  video_url:
    "https://storage.googleapis.com/falserverless/model_tests/video_models/mmaudio_input.mp4",
  resolution: "360p",
  duration: 3,
} satisfies FalGeminiOmniFlashV1p2ExtendRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

describe("Google Gemini Omni Flash 1.2 extend contract", () => {
  it("requires the prompt and the source video and applies the documented defaults", () => {
    const minimal = { prompt: recorded.prompt, video_url: recorded.video_url };
    expect(schema.parse(minimal)).toStrictEqual({
      ...minimal,
      resolution: "720p",
      duration: 8,
    });
    expect(schema.safeParse({ prompt: recorded.prompt }).success).toBe(false);
    expect(schema.safeParse({ video_url: recorded.video_url }).success).toBe(
      false
    );
  });

  it("describes the documented fields in order, with no aspect ratio", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "video_url",
      "resolution",
      "duration",
    ]);
    expect(schema.shape.video_url.description).toBe(
      "URL of the video to extend. Any length is accepted; the model conditions on the last 10 seconds and appends the continuation."
    );
    expect(schema.shape.duration.description).toBe(
      "The duration of the continuation, in seconds."
    );
  });

  it("caps the prompt at 20,000 characters, with no documented minimum", () => {
    expect(accepts({ prompt: "" })).toBe(true);
    expect(accepts({ prompt: "p".repeat(20000) })).toBe(true);
    expect(accepts({ prompt: "p".repeat(20001) })).toBe(false);
  });

  it("takes a continuation of whole seconds from 3 to 10", () => {
    expect(accepts({ duration: 3 })).toBe(true);
    expect(accepts({ duration: 10 })).toBe(true);
    expect(accepts({ duration: 2 })).toBe(false);
    expect(accepts({ duration: 11 })).toBe(false);
    expect(accepts({ duration: 4.5 })).toBe(false);
    expect(accepts({ duration: "3" })).toBe(false);
  });

  it.each(["360p", "720p", "1080p", "4k"])("accepts resolution %s", (r) =>
    expect(accepts({ resolution: r })).toBe(true)
  );

  it("closes resolution to the documented values", () => {
    expect(accepts({ resolution: "4K" })).toBe(false);
    expect(accepts({ resolution: "480p" })).toBe(false);
  });

  it("carries no local rate or slug, only a display name", () => {
    expect(falPricing[endpoint]).toBeUndefined();
    expect(
      (MODEL_SLUGS.fal as Record<string, string>)[endpoint]
    ).toBeUndefined();
    expect((MODEL_DISPLAY.fal as Record<string, string>)[endpoint]).toBe(
      "Gemini Omni 1.2 Flash Extend"
    );
  });
});
