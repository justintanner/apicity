import { describe, expect, it } from "vitest";
import { type FalHeygenHeygenVoiceTurboRequest } from "@apicity/fal";
import { FalHeygenHeygenVoiceTurboRequestSchema as schema } from "@apicity/fal/zod";
import {
  fal as falPricing,
  FAL_DYNAMIC_PRICING_ENDPOINTS,
} from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

// Pinned against the live queue OpenAPI read on 2026-10-23
// (sha256 e415617de686d811142876f673690a0da2fe1d981d7ce4ffc10caccde88e7ac5),
// whose input is JSON-identical to heygen/heygen-voice's.
const endpoint = "heygen/heygen-voice/turbo";
const recorded = {
  text: "A red panda waves once, then holds still.",
} satisfies FalHeygenHeygenVoiceTurboRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

describe("HeyGen Voice Turbo contract", () => {
  it("restates the field rules the turbo validator confirmed in free 422 probes", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "text",
      "voice",
      "reference_audio_url",
      "language",
      "expressiveness_boost",
      "enable_safety_checker",
    ]);
    expect(schema.safeParse({}).success).toBe(false);
    expect(accepts({ sync_mode: true })).toBe(false);
    expect(accepts({ text: "" })).toBe(false);
    expect(accepts({ text: "   " })).toBe(true);
    expect(accepts({ text: "x".repeat(5001) })).toBe(false);
    expect(accepts({ voice: "NotAVoice" })).toBe(false);
    expect(accepts({ language: "xx" })).toBe(false);
    expect(accepts({ language: null })).toBe(true);
    expect(accepts({ expressiveness_boost: 1.5 })).toBe(false);
    expect(accepts({ expressiveness_boost: -0.1 })).toBe(false);
    expect(accepts({ reference_audio_url: "not a url" })).toBe(true);
  });

  it("is statically priced, with a slug and a display name", () => {
    expect(FAL_DYNAMIC_PRICING_ENDPOINTS).not.toContain(endpoint);
    expect(falPricing[endpoint]?.source).toEqual({
      url: "https://fal.ai/models/heygen/heygen-voice/turbo",
      asOf: "2026-10-23",
    });
    expect((MODEL_SLUGS.fal as Record<string, string>)[endpoint]).toBe(
      "heygenvoicet"
    );
    expect((MODEL_DISPLAY.fal as Record<string, string>)[endpoint]).toBe(
      "HeyGen Voice Turbo"
    );
  });
});
