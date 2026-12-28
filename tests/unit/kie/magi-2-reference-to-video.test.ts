import { describe, expect, it } from "vitest";
import { computeEstimate, PRICING } from "@apicity/cost";
import {
  CreateTaskRequestSchema,
  KieMediaModelSchema,
  Magi2ReferenceToVideoRequestSchema,
} from "@apicity/kie/zod";
import { CREATE_TASK_GUARDS } from "../../../packages/provider/kie/src/kie";
import { modelInputSchemas } from "../../../packages/provider/kie/src/model-schemas";

// Contract: https://docs.kie.ai/market/magi-2/reference-to-video (read
// 2026-12-28; the free GET /api/v1/models/magi-2/reference-to-video/schema
// matches).
const model = "magi-2/reference-to-video" as const;
const schema = Magi2ReferenceToVideoRequestSchema;
const urls = (count: number, extension: string) =>
  Array.from(
    { length: count },
    (_, i) => `https://example.com/${i}.${extension}`
  );
const base = {
  prompt: "The man in the first reference image waves.",
  reference_image_urls: urls(1, "jpg"),
};

const accepts = (input: Record<string, unknown>) =>
  schema.safeParse({ model, input }).success;
const estimate = (input: Record<string, unknown>) =>
  computeEstimate({ provider: "kie", payload: { model, input } });

describe("MAGI-2 reference-to-video schema", () => {
  it("is the createTask guard for its model id", () => {
    expect(CREATE_TASK_GUARDS[model]).toBe(schema);
  });

  it("lists its id and no unlisted sibling", () => {
    expect(KieMediaModelSchema.safeParse(model).success).toBe(true);
    for (const id of [
      "magi-2/reference-to-video-bogus",
      "magi-3/reference-to-video",
      "magi-2/reference",
    ])
      expect(KieMediaModelSchema.safeParse(id).success).toBe(false);
  });

  it("fills in KIE's documented defaults and leaves the rest out", () => {
    expect(CreateTaskRequestSchema.parse({ model, input: base }).input).toEqual(
      {
        ...base,
        duration: 5,
        aspect_ratio: "16:9",
        resolution: "1080p",
        generate_audio: true,
      }
    );
  });

  it("accepts every documented field together, at its limits", () => {
    expect(
      schema.safeParse({
        model,
        callBackUrl: "https://example.com/callback",
        input: {
          prompt: "a".repeat(15000),
          reference_image_urls: urls(10, "webp"),
          reference_video_urls: urls(5, "mp4"),
          reference_audio_urls: urls(5, "wav"),
          duration: 30,
          aspect_ratio: "9:16",
          resolution: "1080p",
          generate_audio: false,
          seed: 2147483647,
        },
      }).success
    ).toBe(true);
  });

  it.each([
    ["one image", { reference_image_urls: urls(1, "png") }],
    ["one video", { reference_video_urls: urls(1, "mov") }],
    ["one audio clip", { reference_audio_urls: urls(1, "mp3") }],
    [
      "a video beside empty lists",
      {
        reference_image_urls: [],
        reference_video_urls: urls(1, "mp4"),
        reference_audio_urls: [],
      },
    ],
  ])("takes %s as the only reference", (_name, references) => {
    expect(accepts({ prompt: base.prompt, ...references })).toBe(true);
  });

  it.each([
    ["no reference field", {}],
    [
      "only empty lists",
      {
        reference_image_urls: [],
        reference_video_urls: [],
        reference_audio_urls: [],
      },
    ],
  ])("refuses %s", (_name, references) => {
    const result = schema.safeParse({
      model,
      input: { prompt: base.prompt, ...references },
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues).toEqual([
      expect.objectContaining({
        path: ["input", "reference_image_urls"],
        message: expect.stringContaining("at least one"),
      }),
    ]);
  });

  it.each([
    ["prompt", undefined, false],
    ["prompt", "", false],
    ["prompt", "a", true],
    ["prompt", "a".repeat(15001), false],
    ["reference_image_urls", urls(11, "jpg"), false],
    ["reference_image_urls", ["first.jpg"], false],
    ["reference_image_urls", ["data:image/png;base64,AAAA"], false],
    ["reference_image_urls", "https://example.com/a.jpg", false],
    ["reference_video_urls", urls(6, "mp4"), false],
    ["reference_video_urls", ["ftp://example.com/a.mp4"], false],
    ["reference_audio_urls", urls(6, "wav"), false],
    ["duration", 4, true],
    ["duration", 3, false],
    ["duration", 31, false],
    ["duration", 4.5, false],
    ["duration", "4", false],
    ["aspect_ratio", "21:9", true],
    ["aspect_ratio", "4:5", false],
    ["aspect_ratio", "auto", false],
    ["resolution", "720p", false],
    ["generate_audio", "true", false],
    ["seed", 0, true],
    ["seed", -1, false],
    ["seed", 2147483648, false],
  ])("checks %s (case %#)", (field, value, ok) => {
    expect(accepts({ ...base, [field]: value })).toBe(ok);
  });

  it("describes the same fields in modelInputSchemas", () => {
    const { type, fields } = modelInputSchemas[model];
    expect(type).toBe("video");
    expect(Object.keys(fields).sort()).toEqual(
      Object.keys(schema.shape.input.shape).sort()
    );
    expect(Object.keys(fields).filter((name) => fields[name].required)).toEqual(
      ["prompt"]
    );
    expect(fields.prompt).toMatchObject({ minLength: 1, maxLength: 15000 });
    expect(fields.reference_image_urls).toMatchObject({ maxItems: 10 });
    expect(fields.reference_video_urls).toMatchObject({ maxItems: 5 });
    expect(fields.reference_audio_urls).toMatchObject({ maxItems: 5 });
    expect(fields.aspect_ratio).toMatchObject({
      enum: ["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"],
      default: "16:9",
    });
    expect(fields.duration).toBe(
      modelInputSchemas["magi-2/image-to-video"].fields.duration
    );
  });
});

describe("MAGI-2 reference-to-video pricing", () => {
  it("cites the feed anchor", () => {
    expect(PRICING.kie[model].source).toEqual({
      url: "https://kie.ai/magi-2?model=magi-2%2Freference-to-video",
      asOf: "2026-12-27",
    });
  });

  it.each([
    ["the recorded 4 s clip", { duration: 4 }, 0.352],
    ["the default 5 s when duration is omitted", {}, 0.44],
    ["the longest clip", { duration: 30, resolution: "1080p" }, 2.64],
  ])("prices %s", (_name, input, usd) => {
    const result = estimate({ ...base, ...input });
    expect(result.usd).toBeCloseTo(usd, 12);
    expect(result.warnings).toEqual([]);
  });

  it("adds nothing for references or sound", () => {
    const usd = estimate({ ...base, duration: 4 }).usd;
    for (const extra of [
      { generate_audio: false },
      { reference_image_urls: urls(10, "jpg") },
      { reference_video_urls: urls(5, "mp4") },
      { reference_audio_urls: urls(5, "wav") },
    ]) {
      const result = estimate({ ...base, duration: 4, ...extra });
      expect(result.usd).toBe(usd);
      expect(result.warnings).toEqual([]);
    }
  });

  it("fails closed on a null duration or an unpriced resolution", () => {
    for (const input of [{ duration: null }, { resolution: "4k" }]) {
      const result = estimate({ ...base, ...input });
      expect(result.usd).toBe(0);
      expect(result.warnings).toHaveLength(1);
    }
  });
});
