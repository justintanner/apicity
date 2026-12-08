import { describe, expect, it } from "vitest";
import {
  HappyWanAspectRatioSchema,
  HappyWanOutputFormatSchema,
  HappyWanReferenceTaskTypeSchema,
  HappyWanResolutionSchema,
  HappyWanVideoPrimeRequestSchema,
  HappyWanVideoRequestSchema,
  KIE_MEDIA_MODELS,
  KieMediaModelSchema,
  MediaGenerationRequestSchema,
} from "../../packages/provider/kie/src/zod";
import { CREATE_TASK_GUARDS } from "../../packages/provider/kie/src/kie";
import { modelInputSchemas } from "../../packages/provider/kie/src/model-schemas";

// HappyWan Video and Video Prime, from https://docs.kie.ai/market/happywan/video
// and .../video-prime as read on 2026-12-08 (ac-6l0ej0). The two pages publish
// the same inputs, so every rule runs against both models.
const MODELS = [
  { model: "happywan/video", schema: HappyWanVideoRequestSchema },
  { model: "happywan/video-prime", schema: HappyWanVideoPrimeRequestSchema },
] as const;

const clip = ["https://example.com/a.mp4"];
const image = "https://example.com/a.png";

describe.each(MODELS)("$model request schema", ({ model, schema }) => {
  const parse = (input: Record<string, unknown>) =>
    schema.safeParse({ model, input });
  const messages = (input: Record<string, unknown>) => {
    const result = parse(input);
    return result.success ? [] : result.error.issues.map((i) => i.message);
  };

  it("applies the documented defaults", () => {
    expect(schema.parse({ model, input: { prompt: "x" } }).input).toEqual({
      prompt: "x",
      reference_task_type: "auto",
      resolution: "1080P",
      aspect_ratio: "adaptive",
      duration: -1,
      audio: true,
      output_format: "mp4",
      return_last_frame: false,
      nsfw_checker: false,
    });
  });

  it("is registered, guarded and in the createTask union", () => {
    expect(KIE_MEDIA_MODELS).toContain(model);
    expect(KieMediaModelSchema.safeParse(model).success).toBe(true);
    expect(CREATE_TASK_GUARDS[model]).toBe(schema);
    expect(
      MediaGenerationRequestSchema.safeParse({
        model,
        input: { prompt: "x", resolution: "480P", duration: 2 },
      }).success
    ).toBe(true);
  });

  it("caps the prompt at 20,000 characters", () => {
    expect(parse({ prompt: "x".repeat(20000) }).success).toBe(true);
    expect(parse({ prompt: "x".repeat(20001) }).success).toBe(false);
  });

  it("needs a prompt or at least one media input", () => {
    expect(messages({})).toEqual([
      `${model} requires a prompt or at least one image, video or audio input`,
    ]);
    expect(messages({ prompt: "" })).toHaveLength(1);
    for (const input of [
      { first_frame_url: image },
      { last_frame_url: image },
      { reference_image_urls: [image] },
      { reference_video_urls: clip },
      { reference_audio_urls: ["https://example.com/a.mp3"] },
    ]) {
      expect(parse(input).success).toBe(true);
    }
  });

  it.each(HappyWanResolutionSchema.options)("accepts resolution %s", (r) => {
    expect(parse({ prompt: "x", resolution: r }).success).toBe(true);
  });

  it.each(["480p", "4K", "240P"])("rejects resolution %s", (r) => {
    expect(parse({ prompt: "x", resolution: r }).success).toBe(false);
  });

  it.each(HappyWanAspectRatioSchema.options)("accepts aspect_ratio %s", (a) => {
    expect(parse({ prompt: "x", aspect_ratio: a }).success).toBe(true);
  });

  it("takes -1 or a whole number of seconds from 2 to 45", () => {
    for (const duration of [-1, 2, 10, 45]) {
      expect(parse({ prompt: "x", duration }).success).toBe(true);
    }
    for (const duration of [0, 1, -2, 46, 2.5, "5"]) {
      expect(parse({ prompt: "x", duration }).success).toBe(false);
    }
  });

  it("caps the reference lists at 50 images, 10 videos and 10 audio clips", () => {
    const urls = (n: number) => Array.from({ length: n }, () => image);
    expect(parse({ reference_image_urls: urls(50) }).success).toBe(true);
    expect(parse({ reference_image_urls: urls(51) }).success).toBe(false);
    expect(parse({ reference_video_urls: urls(10) }).success).toBe(true);
    expect(parse({ reference_video_urls: urls(11) }).success).toBe(false);
    expect(parse({ reference_audio_urls: urls(10) }).success).toBe(true);
    expect(parse({ reference_audio_urls: urls(11) }).success).toBe(false);
  });

  it("keeps the frame inputs apart from the reference lists", () => {
    expect(
      parse({ prompt: "x", first_frame_url: image, last_frame_url: image })
        .success
    ).toBe(true);
    for (const reference of [
      { reference_image_urls: [image] },
      { reference_video_urls: clip },
      { reference_audio_urls: ["https://example.com/a.mp3"] },
    ]) {
      for (const frame of [
        { first_frame_url: image },
        { last_frame_url: image },
      ]) {
        const result = parse({ prompt: "x", ...frame, ...reference });
        expect(result.success).toBe(false);
        expect(result.error?.issues[0]?.path).toEqual([
          "input",
          "first_frame_url",
        ]);
      }
    }
  });

  it.each(["edit", "extend"])(
    "requires reference_video_urls and adaptive for %s",
    (task) => {
      const duration = task === "edit" ? -1 : 10;
      expect(
        parse({
          prompt: "x",
          reference_task_type: task,
          reference_video_urls: clip,
          duration,
        }).success
      ).toBe(true);
      expect(
        messages({ prompt: "x", reference_task_type: task, duration })
      ).toEqual([
        `${model} reference_task_type "${task}" requires reference_video_urls`,
      ]);
      expect(
        messages({
          prompt: "x",
          reference_task_type: task,
          reference_video_urls: clip,
          aspect_ratio: "16:9",
          duration,
        })
      ).toEqual([
        `${model} reference_task_type "${task}" supports only aspect_ratio "adaptive"`,
      ]);
    }
  );

  it("keeps edit at the model-picked length", () => {
    expect(
      messages({
        prompt: "x",
        reference_task_type: "edit",
        reference_video_urls: clip,
        duration: 5,
      })
    ).toEqual([
      `${model} reference_task_type "edit" supports only duration -1`,
    ]);
    expect(
      parse({
        prompt: "x",
        reference_task_type: "reference",
        reference_video_urls: clip,
        aspect_ratio: "9:16",
        duration: 8,
      }).success
    ).toBe(true);
  });

  it("describes every input field with the zod vocabulary", () => {
    const fields = modelInputSchemas[model].fields;
    expect(Object.keys(fields)).toEqual(
      Object.keys(HappyWanVideoRequestSchema.shape.input.shape)
    );
    expect(fields.resolution.enum).toEqual(HappyWanResolutionSchema.options);
    expect(fields.aspect_ratio.enum).toEqual(HappyWanAspectRatioSchema.options);
    expect(fields.reference_task_type.enum).toEqual(
      HappyWanReferenceTaskTypeSchema.options
    );
    expect(fields.output_format.enum).toEqual(
      HappyWanOutputFormatSchema.options
    );
    expect(fields.duration).toMatchObject({
      type: "integer",
      minimum: -1,
      maximum: 45,
      default: -1,
    });
  });
});
