import { describe, expect, it } from "vitest";
import { type FalKlingV4TextToVideoRequest } from "@apicity/fal";
import { FalKlingV4TextToVideoRequestSchema as schema } from "@apicity/fal/zod";
import {
  fal as falPricing,
  FAL_DYNAMIC_PRICING_ENDPOINTS,
} from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

// Pinned against the live queue OpenAPI read on 2026-10-23
// (sha256 ea74eb8549123787065241f081373a6d1da0272b1cb1a0206ae5be42d70f5e40).
const endpoint = "kling/v4/text-to-video";
const recorded = {
  prompt: "A red panda waves once, then holds still.",
  duration: 3,
  resolution: "720p",
} satisfies FalKlingV4TextToVideoRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

describe("Kling 4 text-to-video contract", () => {
  it("describes the documented fields in order with their defaults", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "multi_prompt",
      "duration",
      "hdr",
      "resolution",
      "aspect_ratio",
    ]);
    expect(schema.parse({ prompt: "x" })).toEqual({
      prompt: "x",
      duration: 5,
      resolution: "1080p",
      aspect_ratio: "16:9",
    });
    expect(
      schema.parse({ multi_prompt: [{ prompt: "a" }] }).multi_prompt
    ).toEqual([{ prompt: "a", duration: 5 }]);
  });

  it("restates the field rules fal's validator confirmed in free 422 probes", () => {
    expect(accepts({ duration: 2 })).toBe(false);
    expect(accepts({ duration: 30 })).toBe(true);
    expect(accepts({ duration: 31 })).toBe(false);
    expect(accepts({ aspect_ratio: "21:9" })).toBe(true);
    // Refused in the 2026-10-23 probes; the queue OpenAPI re-read on
    // 2026-11-27 lists 4:3 and 3:4.
    expect(accepts({ aspect_ratio: "4:3" })).toBe(true);
    expect(accepts({ aspect_ratio: "3:4" })).toBe(true);
    expect(accepts({ aspect_ratio: "2:3" })).toBe(false);
    expect(accepts({ resolution: "480p" })).toBe(false);
    expect(accepts({ multi_prompt: [] })).toBe(false);
    expect(accepts({ multi_prompt: [{ prompt: "" }] })).toBe(false);
    expect(accepts({ multi_prompt: [{ prompt: "x".repeat(513) }] })).toBe(
      false
    );
    expect(accepts({ multi_prompt: [{ prompt: "a", duration: 0 }] })).toBe(
      false
    );
    expect(accepts({ multi_prompt: [{ prompt: "a", duration: 31 }] })).toBe(
      false
    );
    expect(
      accepts({ multi_prompt: [{ prompt: "a", duration: 1, foo: 1 }] })
    ).toBe(true);
    expect(accepts({ prompt: "x".repeat(26001) })).toBe(false);
    expect(accepts({ prompt: "   " })).toBe(true);
    expect(accepts({ prompt: null, multi_prompt: null })).toBe(true);
    expect(accepts({ foo: 1 })).toBe(true);
  });

  it("is statically priced, with a slug and a display name", () => {
    expect(FAL_DYNAMIC_PRICING_ENDPOINTS).not.toContain(endpoint);
    expect(falPricing[endpoint]?.source).toEqual({
      url: "https://fal.ai/models/kling/v4/text-to-video",
      asOf: "2026-11-27",
    });
    expect((MODEL_SLUGS.fal as Record<string, string>)[endpoint]).toBe(
      "kling4"
    );
    expect((MODEL_DISPLAY.fal as Record<string, string>)[endpoint]).toBe(
      "Kling 4"
    );
  });
});
