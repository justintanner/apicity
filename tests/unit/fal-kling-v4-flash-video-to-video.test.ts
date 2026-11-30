import { describe, expect, it } from "vitest";
import { createFal } from "@apicity/fal";
import {
  FAL_ENDPOINT_REQUEST_SCHEMAS,
  FalKlingV4FlashVideoToVideoRequestSchema as schema,
} from "@apicity/fal/zod";
import { computeEstimate } from "../../packages/provider/cost/src/compute";
import type { CostHints } from "../../packages/provider/cost/src/types";

const endpoint = "kling/v4/flash/video-to-video";
const source = "https://example.com/cat.mp4";
const edit = { prompt: "Add falling snow in @Video1.", video_url: source };
const accepts = (fields: Record<string, unknown>) =>
  schema.safeParse({ ...edit, ...fields }).success;
const quote = (fields: Record<string, unknown>, costHints: CostHints) =>
  computeEstimate({
    provider: "fal",
    endpoint,
    payload: { ...edit, ...fields },
    costHints,
  });

describe("Kling 4.0 Flash video editing", () => {
  it("exposes a videoToVideo leaf with the edit inputs and defaults", () => {
    const fal = createFal({ apiKey: "test" });
    expect(fal.run.kling.v4.flash.videoToVideo).toBe(
      fal.post.run.kling.v4.flash.videoToVideo
    );
    expect(fal.run.kling.v4.flash.videoToVideo.schema).toBe(schema);
    expect(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]).toBe(schema);
    expect(Object.keys(schema.shape)).toEqual([
      "prompt",
      "video_url",
      "image_urls",
      "video_urls",
      "elements",
      "keep_audio",
      "duration",
      "resolution",
    ]);
    expect(schema.parse(edit)).toEqual({
      ...edit,
      keep_audio: false,
      resolution: "720p",
    });
    expect(schema.safeParse({ video_url: source }).success).toBe(false);
    expect(schema.safeParse({ prompt: "edit" }).success).toBe(false);
    for (const duration of [null, 3, 20])
      expect(accepts({ duration })).toBe(true);
    for (const duration of [2, 3.5, 21])
      expect(accepts({ duration })).toBe(false);
    expect(accepts({ resolution: "1080p" })).toBe(false);
    expect(accepts({ prompt: "p".repeat(26001) })).toBe(false);
  });

  it("allows four companion video URLs and three video elements", () => {
    expect(
      accepts({
        video_urls: Array(4).fill(source),
        elements: Array(3).fill({ video_url: source }),
        keep_audio: true,
      })
    ).toBe(true);
    expect(accepts({ video_urls: Array(5).fill(source) })).toBe(false);
    expect(accepts({ elements: Array(4).fill({ video_url: source }) })).toBe(
      false
    );
    expect(
      accepts({ image_urls: Array(11).fill("https://example.com/a.jpg") })
    ).toBe(false);
  });

  it("uses the source length as the default output, and bills at least twice the output", () => {
    const minimal = quote({}, { inputDurationSeconds: 3 });
    expect(minimal.usd).toBeCloseTo(0.378, 10);
    expect(minimal.breakdown).toMatchObject({ units: 6, unit: "seconds" });
    expect(minimal.warnings).toEqual([]);
    expect(quote({ duration: 3 }, { inputDurationSeconds: 8 }).usd).toBeCloseTo(
      0.693,
      10
    );
    expect(
      quote({ duration: 10 }, { inputDurationSeconds: 3 }).usd
    ).toBeCloseTo(1.26, 10);
    expect(quote({ duration: 3 }, {}).warnings.join(" ")).toContain(
      "costHints.inputDurationSeconds"
    );
    expect(quote({ duration: 3 }, { inputDurationSeconds: 21 }).usd).toBe(0);
  });

  it("distinguishes combined input length from the source length when companion clips are present", () => {
    for (const refs of [
      { video_urls: [source] },
      { elements: [{ video_url: source }] },
    ]) {
      const hints = { inputDurationSeconds: 10 };
      const missing = quote({ ...refs, duration: null }, hints);
      expect(missing.usd).toBe(0);
      expect(missing.warnings.join(" ")).toContain("costHints.durationSeconds");
      expect(quote(refs, { ...hints, durationSeconds: 3 }).usd).toBeCloseTo(
        0.819,
        10
      );
      expect(quote({ ...refs, duration: 4 }, hints).usd).toBeCloseTo(0.882, 10);
    }
  });
});
