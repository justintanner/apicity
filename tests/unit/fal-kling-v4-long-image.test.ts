import { describe, expect, it } from "vitest";
import { FalKlingV4LongImageRequestSchema as schema } from "@apicity/fal/zod";
import { computeEstimate } from "../../packages/provider/cost/src/compute";

const endpoint = "kling/v4/long-image";
const prompt = "Design a product detail page.";
const image = "https://example.com/product.jpg";
const ecommerce = { prompt, skill: "ecommerce", image_urls: [image] };

function estimate(payload: Record<string, unknown>) {
  return computeEstimate({ provider: "fal", endpoint, payload });
}

describe("fal Kling 4.0 long image", () => {
  it("validates the references for each skill and the published prompt limits", () => {
    expect(
      schema.safeParse({ ...ecommerce, image_urls: Array(3).fill(image) })
        .success
    ).toBe(true);
    expect(
      schema.safeParse({
        prompt: "x".repeat(166000),
        style_image_url: image,
        subject_image_url: image,
        length: "short",
        image_urls: null,
      }).success
    ).toBe(true);
    for (const body of [
      { prompt: "" },
      { prompt: "x".repeat(166001) },
      { prompt, skill: "other" },
      { prompt, length: "extra-long" },
      { prompt, resolution: "4K" },
      { prompt, image_urls: [image] },
      { prompt, style_image_url: "invalid" },
      { ...ecommerce, image_urls: undefined },
      { ...ecommerce, image_urls: [] },
      { ...ecommerce, image_urls: Array(4).fill(image) },
      { ...ecommerce, style_image_url: image },
      { ...ecommerce, subject_image_url: image },
    ]) {
      expect(schema.safeParse(body).success).toBe(false);
    }
  });

  it("prices default lengths and counts only the references for the chosen skill", () => {
    expect(estimate(ecommerce).usd).toBeCloseTo(0.473);
    expect(estimate({ prompt, length: "long" }).usd).toBe(0.549);
    expect(
      estimate({
        prompt,
        resolution: "2K",
        style_image_url: image,
        subject_image_url: image,
      }).usd
    ).toBeCloseTo(0.602);
    expect(
      estimate({ prompt, style_image_url: null, subject_image_url: image }).usd
    ).toBeCloseTo(0.552);
    for (const body of [
      { prompt, skill: "ecommerce" },
      { prompt, image_urls: [image] },
      { ...ecommerce, resolution: "8K" },
    ]) {
      expect(estimate(body)).toMatchObject({
        usd: 0,
        warnings: [expect.any(String)],
      });
    }
  });
});
