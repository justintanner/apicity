import { describe, expect, it } from "vitest";
import { createFal } from "@apicity/fal";
import {
  FAL_ENDPOINT_REQUEST_SCHEMAS,
  FalKlingV4FlashReferenceToVideoRequestSchema as schema,
} from "@apicity/fal/zod";
import { computeEstimate } from "../../packages/provider/cost/src/compute";

const endpoint = "kling/v4/flash/reference-to-video";
const image = "https://example.com/cat.jpg";
const video = "https://example.com/cat.mp4";
const prompt = "Animate @Image1";
const accepts = (fields: Record<string, unknown>) =>
  schema.safeParse({ prompt, ...fields }).success;

describe("Kling 4.0 Flash reference-to-video", () => {
  it("exposes the schema and documented defaults", () => {
    const fal = createFal({ apiKey: "test" });
    expect(fal.run.kling.v4.flash.referenceToVideo).toBe(
      fal.post.run.kling.v4.flash.referenceToVideo
    );
    expect(fal.run.kling.v4.flash.referenceToVideo.schema).toBe(schema);
    expect(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]).toBe(schema);
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "duration",
      "start_image_url",
      "image_urls",
      "video_urls",
      "elements",
      "keep_audio",
      "resolution",
      "aspect_ratio",
    ]);
    expect(schema.parse({ prompt })).toEqual({
      prompt,
      duration: 5,
      keep_audio: false,
      resolution: "720p",
      aspect_ratio: "16:9",
    });
    expect(schema.safeParse({}).success).toBe(false);
    expect(accepts({ prompt: "x".repeat(26001) })).toBe(false);
    for (const aspect_ratio of [
      "auto",
      "16:9",
      "9:16",
      "1:1",
      "4:3",
      "3:4",
      "21:9",
    ])
      expect(accepts({ aspect_ratio })).toBe(true);
    expect(accepts({ aspect_ratio: "2:1" })).toBe(false);
    expect(accepts({ duration: 20 })).toBe(true);
    for (const duration of [2, 3.5, 21])
      expect(accepts({ duration })).toBe(false);
    expect(accepts({ resolution: "1080p" })).toBe(false);
  });

  it("counts the start frame and enforces the reference and element limits", () => {
    const images = Array<string>(10).fill(image);
    expect(accepts({ image_urls: images })).toBe(true);
    expect(accepts({ image_urls: images, start_image_url: image })).toBe(false);
    expect(
      accepts({ video_urls: Array<string>(5).fill(video), keep_audio: true })
    ).toBe(true);
    expect(accepts({ video_urls: Array<string>(6).fill(video) })).toBe(false);
    const imageElement = {
      frontal_image_url: image,
      reference_image_urls: [image],
    };
    const videoElement = { video_url: video };
    expect(
      accepts({
        elements: [
          imageElement,
          imageElement,
          imageElement,
          imageElement,
          videoElement,
          videoElement,
          videoElement,
        ],
      })
    ).toBe(true);
    expect(accepts({ elements: Array(8).fill(imageElement) })).toBe(false);
    expect(accepts({ elements: Array(4).fill(videoElement) })).toBe(false);
    expect(
      accepts({
        elements: [
          { ...imageElement, reference_image_urls: images.slice(0, 4) },
        ],
      })
    ).toBe(false);
    expect(accepts({ elements: [{ ...imageElement, ...videoElement }] })).toBe(
      false
    );
    expect(
      accepts({ elements: null, video_urls: null, image_urls: null })
    ).toBe(true);
  });

  it("bills image references on output and video references on output plus the longer duration", () => {
    const quote = (
      payload: Record<string, unknown>,
      inputDurationSeconds?: number
    ) =>
      computeEstimate({
        provider: "fal",
        endpoint,
        payload,
        costHints: { inputDurationSeconds },
      });
    expect(quote({ image_urls: [image], duration: 3 }).usd).toBeCloseTo(0.282);
    expect(quote({ image_urls: [image] }).usd).toBeCloseTo(0.47);
    for (const references of [
      { video_urls: [video] },
      { elements: [{ video_url: video }] },
    ]) {
      expect(quote(references, 3).usd).toBeCloseTo(0.63);
      expect(quote(references, 8).usd).toBeCloseTo(0.819);
      const missing = quote(references);
      expect(missing.usd).toBe(0);
      expect(missing.warnings.join(" ")).toContain(
        "costHints.inputDurationSeconds"
      );
    }
  });
});
