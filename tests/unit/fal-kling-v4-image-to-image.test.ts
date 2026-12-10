import { describe, expect, it } from "vitest";
import { type FalKlingV4ImageToImageRequest } from "@apicity/fal";
import { computeEstimate } from "../../packages/provider/cost/src/compute";
// Pinned against the live queue OpenAPI read on 2026-11-20
// (sha256 15c4978af1d2649f0bd7a10ea685c2bab1223116df919226194a23eb29708990).
const endpoint = "kling/v4/image-to-image";
const image = "https://example.com/cat.jpg";
const recorded = {
  prompt: "Add a small red bow tie to the cat in @Image1.",
  image_urls: [image],
} satisfies FalKlingV4ImageToImageRequest;

const element = {
  frontal_image_url: "https://example.com/front.jpg",
  reference_image_urls: ["https://example.com/side.jpg"],
};

describe("Kling Image 4.0 image-to-image contract", () => {
  function quote(payload: Record<string, unknown> = {}, outputImages?: number) {
    return computeEstimate({
      provider: "fal",
      endpoint,
      payload: { ...recorded, ...payload },
      costHints: { outputImages },
    });
  }

  it("prices ten references and refuses missing or out-of-range counts", () => {
    expect(
      quote({
        image_urls: Array(3).fill(image),
        elements: Array(7).fill(element),
      }).usd
    ).toBeCloseTo(0.093);
    for (const payload of [
      { image_urls: [] },
      { image_urls: undefined },
      { image_urls: Array(11).fill(image) },
      { elements: Array(8).fill(element) },
      { image_urls: Array(4).fill(image), elements: Array(7).fill(element) },
    ]) {
      expect(quote(payload)).toMatchObject({
        usd: 0,
        warnings: [expect.stringContaining("references")],
      });
    }
  });
});
