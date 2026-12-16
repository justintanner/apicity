import { describe, expect, it } from "vitest";
import {
  CreateTaskRequestSchema,
  PixverseV7ReferenceToVideoRequestSchema,
} from "@apicity/kie/zod";
import { CREATE_TASK_GUARDS } from "../../../packages/provider/kie/src/kie";
import { modelInputSchemas } from "../../../packages/provider/kie/src/model-schemas";
import { computeEstimate } from "../../../packages/provider/cost/src/compute";
import type { CostHints } from "../../../packages/provider/cost/src/types";

// Contract: https://docs.kie.ai/market/pixverse/v7-reference-to-video
// (read 2026-12-16; the free
// GET /api/v1/models/pixverse-v7/reference-to-video/schema matches).
const model = "pixverse-v7/reference-to-video" as const;
const schema = PixverseV7ReferenceToVideoRequestSchema;
const prompt = "@hero walks through the market.";
const image_references = [
  { image_url: "https://example.com/hero.png", ref_name: "hero" },
];
const video_references = [
  { video_url: "https://example.com/move.mp4", ref_name: "move" },
];
const audio_references = [
  { audio_url: "https://example.com/drums.mp3", ref_name: "drums" },
];

const parse = (input: Record<string, unknown>) =>
  schema.safeParse({ model, input });

const estimate = (input: Record<string, unknown>, costHints?: CostHints) =>
  computeEstimate({ provider: "kie", payload: { model, input }, costHints });

describe("PixVerse V7 reference-to-video", () => {
  it("is the createTask guard for its model id", () => {
    expect(CREATE_TASK_GUARDS[model]).toBe(schema);
  });

  it("requires a prompt and an image or video reference", () => {
    expect(parse({}).success).toBe(false);
    expect(parse({ image_references }).success).toBe(false);
    expect(parse({ prompt: "", image_references }).success).toBe(false);
    const bare = parse({ prompt });
    expect(bare.success).toBe(false);
    expect(bare.error?.issues[0]?.message).toMatch(
      /at least one image_references or video_references entry/
    );
    expect(parse({ prompt, image_references: [] }).success).toBe(false);
    expect(parse({ prompt, image_references }).success).toBe(true);
    expect(parse({ prompt, video_references }).success).toBe(true);
  });

  it("refuses audio references without an image or video reference", () => {
    expect(parse({ prompt, audio_references }).success).toBe(false);
    expect(parse({ prompt, image_references, audio_references }).success).toBe(
      true
    );
  });

  it("applies the documented defaults", () => {
    expect(
      CreateTaskRequestSchema.parse({
        model,
        input: { prompt, image_references },
      }).input
    ).toEqual({
      prompt,
      image_references,
      aspect_ratio: "16:9",
      duration: 10,
      quality: "1080p",
      generate_audio_switch: true,
    });
  });

  it("accepts both documented example requests", () => {
    expect(
      schema.safeParse({
        model,
        callBackUrl: "https://your-domain.com/api/callback",
        input: {
          prompt:
            "@hero walks through the market following the camera move of @move , stepping on the beat of @drums .",
          image_references,
          video_references,
          audio_references,
          aspect_ratio: "16:9",
          duration: 10,
          quality: "1080p",
          generate_audio_switch: true,
        },
      }).success
    ).toBe(true);
    expect(
      schema.safeParse({
        model,
        callBackUrl: "https://your-domain.com/api/callback",
        input: {
          prompt:
            "@Image1 and @Image2 meet in a rainy neon street and share an umbrella, the camera circling slowly around them.",
          image_references: [
            {
              image_url: "https://example.com/character-a.png",
              ref_name: "Image1",
            },
            {
              image_url: "https://example.com/character-b.png",
              ref_name: "Image2",
            },
          ],
          aspect_ratio: "9:16",
          duration: 10,
          quality: "1080p",
          generate_audio_switch: true,
        },
      }).success
    ).toBe(true);
  });

  it("caps each reference list at its documented count", () => {
    const images = (n: number) =>
      Array.from({ length: n }, (_, i) => ({
        image_url: `https://example.com/${i}.png`,
      }));
    expect(parse({ prompt, image_references: images(30) }).success).toBe(true);
    expect(parse({ prompt, image_references: images(31) }).success).toBe(false);
    const videos = (n: number) =>
      Array.from({ length: n }, (_, i) => ({
        video_url: `https://example.com/${i}.mp4`,
      }));
    expect(parse({ prompt, video_references: videos(5) }).success).toBe(true);
    expect(parse({ prompt, video_references: videos(6) }).success).toBe(false);
    const audio = (n: number) =>
      Array.from({ length: n }, (_, i) => ({
        audio_url: `https://example.com/${i}.mp3`,
      }));
    expect(
      parse({ prompt, image_references, audio_references: audio(5) }).success
    ).toBe(true);
    expect(
      parse({ prompt, image_references, audio_references: audio(6) }).success
    ).toBe(false);
  });

  it("requires a URL in every reference and leaves ref_name optional", () => {
    expect(
      parse({ prompt, image_references: [{ ref_name: "hero" }] }).success
    ).toBe(false);
    expect(
      parse({ prompt, image_references: [{ image_url: "not a url" }] }).success
    ).toBe(false);
    expect(
      parse({
        prompt,
        image_references: [{ image_url: "https://example.com/a.png" }],
      }).success
    ).toBe(true);
  });

  it("refuses a ref_name used twice across the reference lists", () => {
    const result = parse({
      prompt,
      image_references,
      video_references: [
        { video_url: "https://example.com/move.mp4", ref_name: "hero" },
      ],
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual([
      "input",
      "video_references",
      0,
      "ref_name",
    ]);
    expect(result.error?.issues[0]?.message).toMatch(
      /unique ref_name values across all references \(duplicate: hero\)/
    );
    expect(
      parse({
        prompt,
        image_references: [
          { image_url: "https://example.com/a.png" },
          { image_url: "https://example.com/b.png" },
        ],
      }).success
    ).toBe(true);
  });

  it("bounds the prompt at 20,000 characters", () => {
    expect(parse({ prompt: "x".repeat(20000), image_references }).success).toBe(
      true
    );
    expect(parse({ prompt: "x".repeat(20001), image_references }).success).toBe(
      false
    );
  });

  it.each(["auto", "16:9", "4:3", "3:2", "21:9", "1:1", "9:16", "3:4", "2:3"])(
    "accepts aspect ratio %s",
    (aspect_ratio) => {
      expect(parse({ prompt, image_references, aspect_ratio }).success).toBe(
        true
      );
    }
  );

  it.each(["16:10", "AUTO"])("rejects aspect ratio %s", (aspect_ratio) => {
    expect(parse({ prompt, image_references, aspect_ratio }).success).toBe(
      false
    );
  });

  it.each(["480p", "720p", "1080p", "2k"])("accepts quality %s", (quality) => {
    expect(parse({ prompt, image_references, quality }).success).toBe(true);
  });

  it.each(["360p", "540p", "2K", "4k"])("rejects quality %s", (quality) => {
    expect(parse({ prompt, image_references, quality }).success).toBe(false);
  });

  it.each([3, 60])("accepts a %d s duration", (duration) => {
    expect(parse({ prompt, image_references, duration }).success).toBe(true);
  });

  it.each([2, 61, 5.5, "10"])("rejects duration %j", (duration) => {
    expect(parse({ prompt, image_references, duration }).success).toBe(false);
  });

  it("describes the same fields in modelInputSchemas", () => {
    const fields = modelInputSchemas[model].fields;
    expect(Object.keys(fields)).toEqual([
      "prompt",
      "image_references",
      "video_references",
      "audio_references",
      "aspect_ratio",
      "duration",
      "quality",
      "generate_audio_switch",
    ]);
    expect(fields.prompt).toMatchObject({
      required: true,
      minLength: 1,
      maxLength: 20000,
    });
    expect(fields.image_references).toMatchObject({ maxItems: 30 });
    expect(fields.video_references).toMatchObject({ maxItems: 5 });
    expect(fields.audio_references).toMatchObject({ maxItems: 5 });
    for (const name of [
      "image_references",
      "video_references",
      "audio_references",
    ]) {
      expect(fields[name].required, name).toBeUndefined();
    }
    expect(fields.aspect_ratio).toMatchObject({
      enum: ["auto", "16:9", "4:3", "3:2", "21:9", "1:1", "9:16", "3:4", "2:3"],
      default: "16:9",
    });
    expect(fields.duration).toMatchObject({
      minimum: 3,
      maximum: 60,
      default: 10,
    });
    expect(fields.quality).toMatchObject({
      enum: ["480p", "720p", "1080p", "2k"],
      default: "1080p",
    });
    expect(fields.generate_audio_switch).toMatchObject({ default: true });
  });

  it("prices the recorded 3 s 480p clip from one image at 21.6 credits ($0.108)", () => {
    const result = estimate({
      prompt,
      image_references,
      quality: "480p",
      duration: 3,
    });
    expect(result.usd).toBeCloseTo(0.108, 12);
    expect(result.breakdown?.units).toBe(3);
    expect(result.warnings).toEqual([]);
    expect(result.rateAsOf).toBe("2026-12-16");
  });

  it("prices an omitted quality and duration at the documented 1080p and 10 s", () => {
    const result = estimate({ prompt, image_references });
    expect(result.usd).toBeCloseTo(1.42, 12);
    expect(result.breakdown?.units).toBe(10);
    expect(result.warnings).toEqual([]);
  });

  it.each([
    ["480p", 0.036],
    ["720p", 0.071],
    ["1080p", 0.142],
    ["2k", 0.267],
  ])("prices one second at %s at %d USD", (quality, perSecond) => {
    const result = estimate({
      prompt,
      image_references,
      quality,
      duration: 60,
    });
    expect(result.usd).toBeCloseTo(perSecond * 60, 12);
    expect(result.warnings).toEqual([]);
  });

  it("charges nothing for reference images, reference audio or generated audio", () => {
    const loaded = estimate({
      prompt,
      image_references: [
        ...image_references,
        { image_url: "https://example.com/b.png" },
      ],
      audio_references,
      quality: "720p",
      duration: 5,
      generate_audio_switch: true,
    });
    const bare = estimate({
      prompt,
      image_references,
      quality: "720p",
      duration: 5,
      generate_audio_switch: false,
    });
    expect(loaded.usd).toBeCloseTo(0.355, 12);
    expect(bare.usd).toBe(loaded.usd);
  });

  it("adds the declared reference video length, rounded up once", () => {
    // Two clips of 4.2 s and 3.1 s: 7.3 s, rounded up once to 8 s, on top
    // of a 5 s output.
    const result = estimate(
      {
        prompt,
        video_references: [
          ...video_references,
          { video_url: "https://example.com/b.mp4" },
        ],
        quality: "720p",
        duration: 5,
      },
      { inputDurationSeconds: 7.3 }
    );
    expect(result.breakdown?.units).toBe(13);
    expect(result.usd).toBeCloseTo(13 * 0.071, 12);
    expect(result.warnings).toEqual([]);
  });

  it("caps the billed seconds at 90", () => {
    const result = estimate(
      { prompt, video_references, quality: "480p", duration: 60 },
      { inputDurationSeconds: 30 }
    );
    expect(result.breakdown?.units).toBe(90);
    expect(result.usd).toBeCloseTo(90 * 0.036, 12);
  });

  it("ignores a declared input length when no reference video is sent", () => {
    const result = estimate(
      { prompt, image_references, quality: "480p", duration: 3 },
      { inputDurationSeconds: 10 }
    );
    expect(result.breakdown?.units).toBe(3);
    expect(result.usd).toBeCloseTo(0.108, 12);
  });

  it("fails closed on reference videos without a declared length", () => {
    const result = estimate({
      prompt,
      video_references,
      quality: "480p",
      duration: 3,
    });
    expect(result.usd).toBe(0);
    expect(result.warnings).toContainEqual(
      expect.stringMatching(/costHints\.inputDurationSeconds/)
    );
  });

  it("fails closed on a video_references value that is not an array", () => {
    const result = estimate(
      {
        prompt,
        video_references: "https://example.com/move.mp4",
        quality: "480p",
        duration: 3,
      },
      { inputDurationSeconds: 5 }
    );
    expect(result.usd).toBe(0);
    expect(result.warnings).toContainEqual(
      expect.stringMatching(/video_references is not an array/)
    );
  });

  it("fails closed on a null duration", () => {
    const result = estimate({
      prompt,
      image_references,
      quality: "480p",
      duration: null,
    });
    expect(result.usd).toBe(0);
    expect(result.warnings).not.toEqual([]);
  });
});
