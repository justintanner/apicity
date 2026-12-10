import { describe, it, expect } from "vitest";
import {
  Kling40DynamicRangeSchema as RootKling40DynamicRangeSchema,
  type Kling40DynamicRange,
} from "@apicity/kie";
import {
  Kling40DynamicRangeSchema,
  Kling40KeyframeToVideoRequestSchema,
  Kling40ReferenceToVideoRequestSchema,
  Kling40TaskResultJsonSchema,
} from "../../packages/provider/kie/src/zod";
import { computeEstimate } from "../../packages/provider/cost/src/compute";

const REFERENCE = "kling-4.0/reference-to-video";
const KEYFRAME = "kling-4.0/keyframe-to-video";
const url = (name: string) => `https://example.com/${name}`;
const images = (count: number) =>
  Array.from({ length: count }, (_, index) => url(`image-${index}.png`));
const videos = (count: number) =>
  Array.from({ length: count }, (_, index) => url(`video-${index}.mp4`));

const reference = (input: Record<string, unknown>) =>
  Kling40ReferenceToVideoRequestSchema.safeParse({
    model: REFERENCE,
    input: { prompt: "A cat waves", ...input },
  });
const keyframe = (input: Record<string, unknown>) =>
  Kling40KeyframeToVideoRequestSchema.safeParse({
    model: KEYFRAME,
    input: { prompt: "A cat waves", ...input },
  });
const messages = (result: { error?: { issues: { message: string }[] } }) =>
  result.error?.issues.map((issue) => issue.message) ?? [];

describe("Kling 4.0 createTask models", () => {
  it.each([
    { duration: 2 },
    { duration: 31 },
    { duration: 5.5 },
    { duration: "5" },
    { resolution: "480p" },
    { aspect_ratio: "3:2" },
    { dynamic_range: "wide" },
    { dynamic_range: "hdr" },
    { resolution: "720p", dynamic_range: "hdr" },
    { prompt: "" },
    { prompt: "x".repeat(8001) },
  ])("rejects shared input %#", (input) => {
    expect(reference(input).success).toBe(false);
    expect(keyframe(input).success).toBe(false);
  });

  it("exports Kling40DynamicRangeSchema identically from root and zod subpath", () => {
    expect(RootKling40DynamicRangeSchema).toBe(Kling40DynamicRangeSchema);
    const range: Kling40DynamicRange = "hdr";
    expect(Kling40DynamicRangeSchema.parse(range)).toBe("hdr");
  });

  it.each([
    { image_urls: images(11) },
    { video_urls: videos(6) },
    { image_urls: ["ftp://example.com/cat.png"] },
    { video_urls: ["data:video/mp4;base64,AAAA"] },
    { keep_original_sound: "false" },
    { elements: Array(8).fill({ name: "Cat", image_urls: images(2) }) },
    {
      voices: ["A", "B", "C", "D"].map((name) => ({
        name,
        audio_url: url("voice.mp3"),
      })),
    },
    { voices: [{ name: "Narrator" }] },
  ])("rejects reference-to-video materials %#", (input) => {
    expect(reference(input).success).toBe(false);
  });

  it.each([
    [{ name: "Cat" }, "either 2-4 image_urls or one video_url"],
    [
      { name: "Cat", image_urls: images(2), video_url: url("cat.mp4") },
      "either 2-4 image_urls or one video_url",
    ],
    [
      { name: "Cat", video_url: url("cat.mp4"), tag: "animal" },
      "always a character subject",
    ],
    [
      {
        name: "Cat",
        image_urls: images(2),
        tag: "prop",
        voice_url: url("cat.mp3"),
      },
      "voice_url binds only to a character subject",
    ],
  ])("rejects element %#", (element, message) => {
    const result = reference({ elements: [element] });
    expect(result.success).toBe(false);
    expect(messages(result).join(" ")).toContain(message);
  });

  it.each([
    { name: "Cat", image_urls: images(1) },
    { name: "Cat", image_urls: images(5) },
    { name: "Cat", image_urls: images(2), description: "x".repeat(101) },
    { name: "Cat", image_urls: images(2), tag: "robot" },
    { name: "two words", image_urls: images(2) },
    { name: "x".repeat(21), image_urls: images(2) },
    { name: "", image_urls: images(2) },
  ])("rejects element field %#", (element) => {
    expect(reference({ elements: [element] }).success).toBe(false);
  });

  it.each([
    "image_1",
    "Video_2",
    "keyframe_3",
    "object_10",
    "AUDIO_9",
    "first_frame",
    "Last_Frame",
  ])("rejects the reserved name %s", (name) => {
    const result = reference({
      voices: [{ name, audio_url: url("voice.mp3") }],
    });
    expect(result.success).toBe(false);
    expect(messages(result)).toEqual([`${name} is a reserved material name`]);
  });

  it("rejects a name repeated across elements and voices, ignoring case", () => {
    const result = reference({
      elements: [{ name: "Hero", image_urls: images(2) }],
      voices: [{ name: "hero", audio_url: url("hero.mp3") }],
    });
    expect(result.success).toBe(false);
    expect(messages(result)).toEqual([
      "hero repeats a name in elements or voices (case-insensitive)",
    ]);
  });

  it("caps video subjects, videos and the material total", () => {
    const videoElements = (count: number) =>
      Array.from({ length: count }, (_, index) => ({
        name: `Actor${index}`,
        video_url: url(`actor-${index}.mp4`),
      }));
    expect(reference({ elements: videoElements(3) }).success).toBe(true);
    expect(messages(reference({ elements: videoElements(4) }))).toContain(
      "At most 3 elements can be video subjects"
    );
    expect(
      reference({ elements: videoElements(2), video_urls: videos(3) }).success
    ).toBe(true);
    expect(
      messages(reference({ elements: videoElements(3), video_urls: videos(3) }))
    ).toEqual(["video_urls and video elements together cannot exceed 5"]);

    const fifteen = {
      image_urls: images(10),
      video_urls: videos(4),
      voices: [{ name: "Voice", audio_url: url("voice.mp3") }],
    };
    expect(reference(fifteen).success).toBe(true);
    expect(messages(reference({ ...fifteen, video_urls: videos(5) }))).toEqual([
      "image_urls, video_urls, elements and voices together cannot exceed 15",
    ]);
  });

  it.each([
    [3, 4],
    [4, 5],
    [5, 6],
    [8, 9],
    [9, 10],
    [30, 10],
  ])("allows %i s keyframe videos at most %i frames", (duration, frames) => {
    const withFrames = (count: number) =>
      keyframe({
        duration,
        first_frame_url: url("first.png"),
        keyframe_urls: images(Math.min(count - 2, 8)),
        last_frame_url: url("last.png"),
      });
    expect(withFrames(frames).success).toBe(true);
    if (frames < 10) {
      expect(messages(withFrames(frames + 1))).toEqual([
        `duration ${duration}s allows at most ${frames} frames (first + keyframes + last), got ${frames + 1}`,
      ]);
    }
  });

  it.each([
    { keyframe_urls: images(9), duration: 30 },
    { first_frame_url: "ftp://example.com/first.png" },
    { last_frame_url: "" },
    { keyframe_urls: ["first.png"] },
  ])("rejects keyframe input %#", (input) => {
    expect(keyframe(input).success).toBe(false);
  });

  it("validates the task result JSON", () => {
    expect(
      Kling40TaskResultJsonSchema.parse({
        resultUrls: ["https://tempfile.aiquickdraw.com/k/clip.mp4"],
      })
    ).toEqual({ resultUrls: ["https://tempfile.aiquickdraw.com/k/clip.mp4"] });
    expect(Kling40TaskResultJsonSchema.safeParse({}).success).toBe(false);
    expect(
      Kling40TaskResultJsonSchema.safeParse({ resultUrls: [] }).success
    ).toBe(false);
  });
});

describe("Kling 4.0 pricing", () => {
  const estimate = (
    model: string,
    input: Record<string, unknown>,
    inputDurationSeconds?: number
  ) =>
    computeEstimate({
      provider: "kie",
      payload: { model, input },
      ...(inputDurationSeconds === undefined
        ? {}
        : { costHints: { inputDurationSeconds } }),
    });

  it.each([REFERENCE, KEYFRAME])(
    "%s bills output seconds by resolution, default 5 s at 720p",
    (model) => {
      expect(estimate(model, {}).usd).toBeCloseTo(5 * 0.1425, 10);
      expect(estimate(model, { duration: 3 }).usd).toBeCloseTo(0.4275, 10);
      // The docs callback examples: 285 and 425 credits at $0.005.
      expect(
        estimate(model, { duration: 10, resolution: "720p" }).usd
      ).toBeCloseTo(1.425, 10);
      expect(
        estimate(model, { duration: 10, resolution: "1080p" }).usd
      ).toBeCloseTo(2.125, 10);
      expect(
        estimate(model, { duration: 10, resolution: "4k" }).usd
      ).toBeCloseTo(4.95, 10);
      const hdr1080 = estimate(model, {
        duration: 5,
        resolution: "1080p",
        dynamic_range: "hdr",
      });
      expect(hdr1080.usd).toBeCloseTo(5 * 0.2125 + 5 * 0.0425, 10);
      expect(hdr1080.breakdown.extraUsd).toBeCloseTo(5 * 0.0425, 10);
      expect(hdr1080.warnings).toEqual([]);
      const hdr4k = estimate(model, {
        duration: 4,
        resolution: "4k",
        dynamic_range: "hdr",
      });
      expect(hdr4k.usd).toBeCloseTo(4 * 0.495 + 4 * 0.07, 10);
      expect(hdr4k.breakdown.extraUsd).toBeCloseTo(4 * 0.07, 10);
      expect(hdr4k.warnings).toEqual([]);
      const sdr = estimate(model, {
        duration: 4,
        resolution: "4k",
        dynamic_range: "sdr",
      });
      expect(sdr.usd).toBeCloseTo(4 * 0.495, 10);
      expect(sdr.breakdown.extraUsd).toBeUndefined();
      const hdr720Default = estimate(model, { dynamic_range: "hdr" });
      expect(hdr720Default.usd).toBe(0);
      expect(hdr720Default.warnings.join(" ")).toContain("1080p and 4k");
      const hdr720Explicit = estimate(model, {
        resolution: "720p",
        dynamic_range: "hdr",
      });
      expect(hdr720Explicit.usd).toBe(0);
      expect(hdr720Explicit.warnings.join(" ")).toContain("1080p and 4k");
      const badRange = estimate(model, {
        resolution: "1080p",
        dynamic_range: "wide",
      });
      expect(badRange.usd).toBe(0);
      expect(badRange.warnings.join(" ")).toContain(
        "unsupported dynamic_range"
      );
      const malformed = estimate(model, { duration: null });
      expect(malformed.usd).toBe(0);
      expect(malformed.warnings.join(" ")).toContain("could not derive units");
    }
  );

  it("fails closed on video input without a declared input length", () => {
    const result = estimate(REFERENCE, {
      duration: 5,
      video_urls: videos(1),
    });
    expect(result.usd).toBe(0);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toContain("costHints.inputDurationSeconds");
    for (const input of [{ video_urls: url("clip.mp4") }, { elements: {} }]) {
      const malformed = estimate(REFERENCE, input, 5);
      expect(malformed.usd).toBe(0);
      expect(malformed.warnings.join(" ")).toContain("not an array");
    }
  });
});
