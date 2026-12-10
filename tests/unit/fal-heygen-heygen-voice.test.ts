import { describe, expect, it } from "vitest";
import { z } from "zod";
import { type FalHeygenHeygenVoiceRequest } from "@apicity/fal";
import { FalHeygenHeygenVoiceRequestSchema as schema } from "@apicity/fal/zod";
import {
  fal as falPricing,
  FAL_DYNAMIC_PRICING_ENDPOINTS,
} from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

// Pinned against the live queue OpenAPI read on 2026-10-23
// (sha256 38699e695604901e3a29ce970df53431f02b98fd6a315712c32be4a26776d00b).
const endpoint = "heygen/heygen-voice";
const recorded = {
  text: "A red panda waves once, then holds still.",
} satisfies FalHeygenHeygenVoiceRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

describe("HeyGen Voice contract", () => {
  it("describes the documented fields in order with their defaults", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "text",
      "voice",
      "reference_audio_url",
      "language",
      "expressiveness_boost",
      "enable_safety_checker",
    ]);
    expect(schema.parse(recorded)).toEqual({
      ...recorded,
      voice: "Jonah",
      expressiveness_boost: 1,
      enable_safety_checker: true,
    });
    expect(schema.shape.reference_audio_url.description).toBe(
      "Recording of a single speaker to clone instead of using a public voice. Only the first 3 minutes are used."
    );
  });

  it("refuses fields the closed upstream input does not declare", () => {
    expect(accepts({ sync_mode: true })).toBe(false);
  });

  it("requires text and bounds it to 1-5000 characters", () => {
    expect(schema.safeParse({}).success).toBe(false);
    expect(accepts({ text: "" })).toBe(false);
    // A blank text passed fal's validator in a free 422 probe.
    expect(accepts({ text: "   " })).toBe(true);
    expect(accepts({ text: "x".repeat(5000) })).toBe(true);
    expect(accepts({ text: "x".repeat(5001) })).toBe(false);
  });

  it("closes voice to the 24 public voices", () => {
    expect(z.toJSONSchema(schema.shape.voice).enum).toEqual([
      "Jonah",
      "Nadine",
      "Tabitha",
      "Soren",
      "Elowen",
      "Vincent",
      "Jocelyn",
      "Marielle",
      "Corinne",
      "Lucian",
      "Kieran",
      "Hugh",
      "Noelle",
      "Bram",
      "Ewan",
      "Iona",
      "Cecily",
      "Simon",
      "Weston",
      "Felicity",
      "Gareth",
      "Rory",
      "Meredith",
      "Sabrina",
    ]);
    expect(accepts({ voice: "Sabrina" })).toBe(true);
    expect(accepts({ voice: "NotAVoice" })).toBe(false);
  });

  it("takes a nullable language from the documented set", () => {
    expect(accepts({ language: "en" })).toBe(true);
    expect(accepts({ language: "zh" })).toBe(true);
    expect(accepts({ language: null })).toBe(true);
    expect(accepts({ language: "xx" })).toBe(false);
    expect(accepts({ language: "EN" })).toBe(false);
  });

  it("bounds expressiveness_boost to 0-1 and leaves the reference audio open", () => {
    expect(accepts({ expressiveness_boost: 0 })).toBe(true);
    expect(accepts({ expressiveness_boost: 1 })).toBe(true);
    expect(accepts({ expressiveness_boost: -0.1 })).toBe(false);
    expect(accepts({ expressiveness_boost: 1.5 })).toBe(false);
    // fal's validator accepted a non-URL string in a free 422 probe.
    expect(accepts({ reference_audio_url: "not a url" })).toBe(true);
    expect(accepts({ reference_audio_url: null })).toBe(true);
  });

  it("is statically priced, with a slug and a display name", () => {
    expect(FAL_DYNAMIC_PRICING_ENDPOINTS).not.toContain(endpoint);
    expect(falPricing[endpoint]?.source).toEqual({
      url: "https://fal.ai/models/heygen/heygen-voice",
      asOf: "2026-10-23",
    });
    expect((MODEL_SLUGS.fal as Record<string, string>)[endpoint]).toBe(
      "heygenvoice"
    );
    expect((MODEL_DISPLAY.fal as Record<string, string>)[endpoint]).toBe(
      "HeyGen Voice"
    );
  });
});
