import { describe, expect, it } from "vitest";
import { createFal } from "@apicity/fal";
import {
  FAL_ENDPOINT_REQUEST_SCHEMAS,
  FalKlingV4LongImageRequestSchema as schema,
} from "@apicity/fal/zod";
import { computeEstimate } from "../../packages/provider/cost/src/compute";

const endpoint = "kling/v4/long-image";
const prompt = "Design a product detail page.";
const image = "https://example.com/product.jpg";
const ecommerce = { prompt, skill: "ecommerce", image_urls: [image] };

function estimate(payload: Record<string, unknown>) {
  return computeEstimate({ provider: "fal", endpoint, payload });
}

describe("fal Kling 4.0 long image", () => {
  it("uses the same schema for run, POST and queue submissions", () => {
    const fal = createFal({ apiKey: "test-key" });
    expect(fal.post.run.kling.v4.longImage).toBe(fal.run.kling.v4.longImage);
    expect(fal.run.kling.v4.longImage.schema).toBe(schema);
    expect(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]).toBe(schema);
    expect(schema.parse({ prompt })).toEqual({
      prompt,
      skill: "webpage",
      length: "medium",
      resolution: "1K",
      sync_mode: false,
    });
  });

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

  it.each([
    ["short", 0.235, 0.282],
    ["medium", 0.47, 0.549],
    ["long", 0.784, 0.862],
  ] as const)(
    "prices %s ecommerce pages at both resolutions",
    (length, oneK, twoK) => {
      expect(estimate({ ...ecommerce, length })).toMatchObject({
        usd: oneK + 0.003,
        breakdown: {
          units: 1,
          unit: "images",
          perUnitUsd: oneK,
          extraUsd: 0.003,
        },
        warnings: [],
      });
      expect(
        estimate({
          ...ecommerce,
          length,
          resolution: "2K",
          image_urls: [image, image, image],
        }).usd
      ).toBeCloseTo(twoK + 0.009);
    }
  );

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
