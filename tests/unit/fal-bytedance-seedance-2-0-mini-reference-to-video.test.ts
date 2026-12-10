import { describe, expect, it } from "vitest";
import { type FalSeedance2p0MiniReferenceToVideoRequest } from "@apicity/fal";
import { FalSeedance2p0MiniReferenceToVideoRequestSchema as schema } from "@apicity/fal/zod";
import { computeEstimate } from "../../packages/provider/cost/src/compute";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

// Pinned against the live queue OpenAPI read on 2026-11-11
// (sha256 d74c296efb90bd55ae0f1936bdd22be6097d4e91d70b1da66df81a0533da6965).
const endpoint = "bytedance/seedance-2.0/mini/reference-to-video";
// The recording sends tests/fixtures/cat1.jpg as a data URL; a short URL
// stands in for it here, since these checks never reach fal.
const recorded = {
  prompt: "The cat from the reference sits on a windowsill and blinks.",
  image_urls: ["https://example.com/cat1.jpg"],
  resolution: "480p",
  duration: "4",
  aspect_ratio: "1:1",
  generate_audio: false,
} satisfies FalSeedance2p0MiniReferenceToVideoRequest;

const urls = (n: number, kind: string) =>
  Array.from({ length: n }, (_, i) => `https://example.com/${kind}${i}`);

describe("Seedance 2.0 Mini reference-to-video contract", () => {
  it("describes the documented fields in order, without bitrate_mode", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "image_urls",
      "video_urls",
      "audio_urls",
      "resolution",
      "duration",
      "aspect_ratio",
      "generate_audio",
      "codec",
      "end_user_id",
    ]);
    expect(schema.shape.prompt.description).toBe(
      "The text prompt used to generate the video."
    );
    expect(schema.shape.image_urls.description).toContain("@Image1");
    expect(schema.shape.video_urls.description).toContain("@Video1");
    expect(schema.shape.audio_urls.description).toContain("@Audio1");
    for (const [key, field] of Object.entries(schema.shape)) {
      expect(field.description, key).toBeTruthy();
    }
  });

  it("prices a prompt with no references at the same rate", () => {
    const estimate = computeEstimate({
      provider: "fal",
      endpoint,
      payload: { ...recorded, image_urls: [] },
    });
    expect(estimate.usd).toBeCloseTo(0.2716, 10);
  });

  // The card bills video references at $0.0042 per 1000 on input plus output
  // tokens; no call has recorded that, or what audio references do.
  it.each([
    ["a video reference", { video_urls: urls(1, "v") }],
    ["an audio reference", { audio_urls: urls(1, "a") }],
  ])("fails closed on %s", (_label, refs) => {
    const estimate = computeEstimate({
      provider: "fal",
      endpoint,
      payload: { ...recorded, ...refs },
      costHints: { inputDurationSeconds: 5 },
    });
    expect(estimate.usd).toBe(0);
    expect(estimate.warnings[0]).toContain(
      "only a request whose references are images alone is priced"
    );
  });

  it("shares the Seedance 2 Mini slug and name", () => {
    expect((MODEL_SLUGS.fal as Record<string, string>)[endpoint]).toBe("sd2m");
    expect((MODEL_DISPLAY.fal as Record<string, string>)[endpoint]).toBe(
      "Seedance 2 Mini"
    );
  });
});
