import { describe, expect, it } from "vitest";
import { computeEstimate } from "@apicity/cost";
import { createFal } from "@apicity/fal";
import {
  FAL_ENDPOINT_REQUEST_SCHEMAS,
  FalPixverseV7ReferenceToVideoRequestSchema,
} from "@apicity/fal/zod";

const endpoint = "pixverse/v7/reference-to-video";
const fal = createFal({ apiKey: "fal-test-key" });
const schema = fal.run.pixverse.v7.referenceToVideo.schema;
const prompt = "Use @cat as the character reference.";
const image_references = [
  { image_url: "https://example.com/cat.jpg", ref_name: "cat" },
];
const video_references = [
  { video_url: "https://example.com/motion.mp4", ref_name: "motion" },
];
const base = { prompt, image_references };

const estimate = (
  payload: Record<string, unknown>,
  costHints?: { inputDurationSeconds?: number }
) =>
  computeEstimate({
    provider: "fal",
    endpoint,
    payload,
    ...(costHints ? { costHints } : {}),
  });

describe("PixVerse V7 reference-to-video", () => {
  it("uses the registered schema and exposes the model defaults", () => {
    expect(schema).toBe(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]);
    expect(schema).toBe(FalPixverseV7ReferenceToVideoRequestSchema);
    expect(schema.parse(base)).toEqual({
      prompt,
      image_references,
      resolution: "720p",
      aspect_ratio: "auto",
      duration: 5,
      generate_audio_switch: false,
      enable_safety_checker: true,
    });
  });

  it("accepts the card's full example", () => {
    expect(
      schema.safeParse({
        prompt:
          "Use @subject as the character reference, follow the camera movement of @motion, and sync the action to the beat of @sound.",
        resolution: "720p",
        duration: 5,
        aspect_ratio: "auto",
        image_references: [
          { ref_name: "subject", image_url: "https://example.com/a.png" },
        ],
        video_references: [
          { video_url: "https://example.com/b.mp4", ref_name: "motion" },
        ],
        audio_references: [{ audio_url: "", ref_name: "sound" }],
        enable_safety_checker: true,
      }).success
    ).toBe(true);
  });

  it("accepts every list at its maximum and an unnamed reference", () => {
    const images = Array.from({ length: 30 }, (_, i) => ({
      image_url: `https://example.com/${i}.jpg`,
      ref_name: `i${i}`,
    }));
    const videos = Array.from({ length: 5 }, (_, i) => ({
      video_url: `https://example.com/${i}.mp4`,
    }));
    const audios = Array.from({ length: 5 }, (_, i) => ({
      audio_url: `https://example.com/${i}.mp3`,
      ref_name: null,
    }));
    expect(
      schema.safeParse({
        prompt,
        image_references: images,
        video_references: videos,
        audio_references: audios,
        resolution: "2k",
        duration: 60,
        seed: 7,
        generate_audio_switch: true,
      }).success
    ).toBe(true);
  });

  it.each([
    { duration: 2 },
    { duration: 3.5 },
    { duration: 61 },
    { duration: null },
    { seed: 1.5 },
    { resolution: "2K" },
    { resolution: "540p" },
    { aspect_ratio: "2:1" },
    { aspect_ratio: "adaptive" },
    { generate_audio_switch: "maybe" },
    { enable_safety_checker: "maybe" },
    { image_references: [{ ref_name: "cat" }] },
    {
      image_references: Array.from({ length: 31 }, () => image_references[0]),
    },
    { video_references: [{ ref_name: "motion" }] },
    {
      video_references: Array.from({ length: 6 }, () => video_references[0]),
    },
    { audio_references: [{ ref_name: "sound" }] },
    {
      audio_references: Array.from({ length: 6 }, () => ({
        audio_url: "https://example.com/s.mp3",
      })),
    },
  ])("rejects values the OpenAPI rejects", (fields) => {
    expect(schema.safeParse({ ...base, ...fields }).success).toBe(false);
  });

  it("requires a prompt", () => {
    expect(schema.safeParse({ image_references }).success).toBe(false);
  });

  it.each([
    ["480p", 0.10656],
    ["720p", 0.21312],
    ["1080p", 0.42624],
    ["2k", 0.7992],
  ] as const)(
    "prices three seconds at %s with free reference images",
    (resolution, usd) => {
      expect(estimate({ ...base, resolution, duration: 3 }).usd).toBeCloseTo(
        usd,
        6
      );
    }
  );

  it("prices the five-second 720p default with audio included", () => {
    expect(estimate(base).usd).toBeCloseTo(0.3552, 6);
    expect(
      estimate({
        ...base,
        generate_audio_switch: true,
        audio_references: [{ audio_url: "https://example.com/s.mp3" }],
      }).usd
    ).toBeCloseTo(0.3552, 6);
    expect(estimate({ ...base, video_references: [] }).usd).toBeCloseTo(
      0.3552,
      6
    );
  });

  it("prices the card's example: 5 s out with 5 s of reference video at 720p", () => {
    const result = estimate(
      { prompt, video_references, resolution: "720p", duration: 5 },
      { inputDurationSeconds: 5 }
    );
    expect(result.usd).toBeCloseTo(0.7104, 6);
    expect(result.warnings).toEqual([]);
    expect(result.breakdown).toMatchObject({ units: 10 });
  });

  it("rounds the output plus the reference videos up to a whole second", () => {
    const result = estimate(
      { prompt, video_references, resolution: "480p", duration: 3 },
      { inputDurationSeconds: 3.2 }
    );
    expect(result.breakdown).toMatchObject({ units: 7 });
    expect(result.usd).toBeCloseTo(7 * 0.03552, 6);
    expect(
      estimate(
        { prompt, video_references, resolution: "480p", duration: 60 },
        { inputDurationSeconds: 30 }
      ).usd
    ).toBeCloseTo(90 * 0.03552, 6);
  });

  it("fails closed without the reference video length or above 30 s", () => {
    for (const [payload, hints, pattern] of [
      [{ prompt, video_references }, undefined, /inputDurationSeconds/],
      [
        { prompt, video_references },
        { inputDurationSeconds: 30.5 },
        /30 s combined/,
      ],
      [
        { prompt, video_references: video_references[0] },
        { inputDurationSeconds: 5 },
        /not an array/,
      ],
    ] as const) {
      const result = estimate(payload, hints);
      expect(result.usd).toBe(0);
      expect(result.warnings.join(" ")).toMatch(pattern);
    }
  });

  it("fails closed on durations outside 3-60 s and unknown resolutions", () => {
    for (const payload of [
      { duration: 2 },
      { duration: 3.5 },
      { duration: 61 },
      { duration: null },
      { resolution: "4k" },
    ]) {
      const result = estimate({ ...base, ...payload });
      expect(result.usd).toBe(0);
      expect(result.warnings.length).toBeGreaterThan(0);
    }
  });
});
