import { describe, expect, it } from "vitest";
import { type FalSeedance2p0MiniTextToVideoRequest } from "@apicity/fal";
import { FalSeedance2p0MiniTextToVideoRequestSchema as schema } from "@apicity/fal/zod";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

// Pinned against the live queue OpenAPI read on 2026-11-11
// (sha256 a88349ae5b6c167f4aa46028dbd0b01f10158aebcefda6c7d67aab31198a1358).
const endpoint = "bytedance/seedance-2.0/mini/text-to-video";
const recorded = {
  prompt: "A red panda waves once, then holds still.",
  resolution: "480p",
  duration: "4",
  aspect_ratio: "1:1",
  generate_audio: false,
} satisfies FalSeedance2p0MiniTextToVideoRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

describe("Seedance 2.0 Mini text-to-video contract", () => {
  it("describes the documented fields in order, without bitrate_mode", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "resolution",
      "duration",
      "aspect_ratio",
      "generate_audio",
      "codec",
      "end_user_id",
    ]);
    expect(schema.shape.prompt.description).toBe(
      "The text prompt used to generate the video"
    );
    expect(schema.shape.resolution.description).toBe(
      "Video resolution - 480p for faster generation, 720p for balance."
    );
    expect(schema.shape.codec.description).toBe(
      "'auto' retains default video codec behaviour; 'H264' uses H.264; 'H265' uses H.265."
    );
    for (const [key, field] of Object.entries(schema.shape)) {
      expect(field.description, key).toBeTruthy();
    }
  });

  it("requires the prompt and applies the documented defaults", () => {
    const minimal = { prompt: recorded.prompt };
    expect(schema.parse(minimal)).toStrictEqual({
      ...minimal,
      resolution: "720p",
      duration: "auto",
      aspect_ratio: "auto",
      generate_audio: true,
      codec: "auto",
    });
    expect(schema.safeParse({}).success).toBe(false);
  });

  it("accepts an end user id, or null", () => {
    expect(accepts({ end_user_id: "user-1" })).toBe(true);
    expect(accepts({ end_user_id: null })).toBe(true);
  });

  it.each(["480p", "720p"])("accepts resolution %s", (resolution) =>
    expect(accepts({ resolution })).toBe(true)
  );

  it.each(["1080p", "4k", "480P", ""])("rejects resolution %s", (resolution) =>
    expect(accepts({ resolution })).toBe(false)
  );

  it("accepts auto or 4 to 15 whole seconds, as strings", () => {
    expect(accepts({ duration: "auto" })).toBe(true);
    for (let s = 4; s <= 15; s += 1) {
      expect(accepts({ duration: String(s) }), String(s)).toBe(true);
    }
    expect(accepts({ duration: "3" })).toBe(false);
    expect(accepts({ duration: "16" })).toBe(false);
    expect(accepts({ duration: 4 })).toBe(false);
  });

  it.each(["auto", "21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])(
    "accepts aspect ratio %s",
    (aspect_ratio) => expect(accepts({ aspect_ratio })).toBe(true)
  );

  it("rejects an undocumented aspect ratio, codec or bitrate mode value", () => {
    expect(accepts({ aspect_ratio: "2:1" })).toBe(false);
    expect(accepts({ codec: "VP9" })).toBe(false);
    expect("bitrate_mode" in schema.shape).toBe(false);
  });

  it("shares the Seedance 2 Mini slug and name", () => {
    expect((MODEL_SLUGS.fal as Record<string, string>)[endpoint]).toBe("sd2m");
    expect((MODEL_DISPLAY.fal as Record<string, string>)[endpoint]).toBe(
      "Seedance 2 Mini"
    );
  });
});
