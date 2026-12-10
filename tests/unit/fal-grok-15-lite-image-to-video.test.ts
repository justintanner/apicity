import { describe, expect, it } from "vitest";
import { FalXaiGrokImagineVideoV1p5LiteImageToVideoRequestSchema as schema } from "@apicity/fal/zod";
import { computeEstimate } from "../../packages/provider/cost/src/compute";
const endpoint = "xai/grok-imagine-video/v1.5/lite/image-to-video";
describe("Grok 1.5 Lite image-to-video", () => {
  it("uses six seconds and 720p by default", () =>
    expect(
      schema.parse({
        prompt: "Panda",
        image_url: "https://example.com/image.png",
      })
    ).toEqual({
      prompt: "Panda",
      image_url: "https://example.com/image.png",
      duration: 6,
      resolution: "720p",
    }));
  it("requires an image and omits the text-only aspect ratio", () => {
    expect(schema.safeParse({ prompt: "Panda" }).success).toBe(false);
    expect(Object.keys(schema.shape)).not.toContain("aspect_ratio");
  });
  it("charges the image once for a one-second clip", () => {
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: {
          image_url: "https://example.com/image.png",
          prompt: "Panda",
          duration: 1,
          resolution: "480p",
        },
      }).usd
    ).toBeCloseTo(0.03);
  });
  it.each([1, 15])("accepts duration %s", (duration) =>
    expect(
      schema.safeParse({
        prompt: "Panda",
        image_url: "https://example.com/image.png",
        duration,
      }).success
    ).toBe(true)
  );
  it.each([0, 16, 1.5, "6"])("rejects duration %s", (duration) =>
    expect(
      schema.safeParse({
        prompt: "Panda",
        image_url: "https://example.com/image.png",
        duration,
      }).success
    ).toBe(false)
  );
  it("enforces the 4096-character prompt maximum", () => {
    expect(
      schema.safeParse({
        image_url: "https://example.com/image.png",
        prompt: "p".repeat(4096),
      }).success
    ).toBe(true);
    expect(
      schema.safeParse({
        image_url: "https://example.com/image.png",
        prompt: "p".repeat(4097),
      }).success
    ).toBe(false);
  });
  it("estimates the default duration and resolution", () =>
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: {
          prompt: "Panda",
          image_url: "https://example.com/image.png",
        },
      }).usd
    ).toBeCloseTo(0.19));
});
