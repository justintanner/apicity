import { describe, expect, it } from "vitest";
import {
  HappyWanAspectRatioSchema,
  HappyWanOutputFormatSchema,
  HappyWanReferenceTaskTypeSchema,
  HappyWanResolutionSchema,
  HappyWanVideoPrimeAspectRatioSchema,
  HappyWanVideoPrimeDynamicRangeSchema,
  HappyWanVideoPrimeRequestSchema,
  HappyWanVideoPrimeResolutionSchema,
  HappyWanVideoRequestSchema,
  KIE_MEDIA_MODELS,
  KieMediaModelSchema,
  MediaGenerationRequestSchema,
} from "../../packages/provider/kie/src/zod";
import {
  CREATE_TASK_GUARDS,
  createKie,
} from "../../packages/provider/kie/src/kie";
import { modelInputSchemas } from "../../packages/provider/kie/src/model-schemas";

// HappyWan Video (https://docs.kie.ai/market/happywan/video, read 2026-12-08)
// and Video Prime (https://docs.kie.ai/market/happywan/video-prime, re-read
// 2026-12-18 for ac-09hrg1). Both share the base inputs and rules; Prime alone
// adds resolution 4K (mp4 only), dynamic_range sdr|hdr (hdr at 4K only), and
// aspect_ratio UHD|DCI (at 4K only, not with first/last frames).
const MODELS = [
  { model: "happywan/video", schema: HappyWanVideoRequestSchema },
  { model: "happywan/video-prime", schema: HappyWanVideoPrimeRequestSchema },
] as const;

const clip = ["https://example.com/a.mp4"];
const image = "https://example.com/a.png";
const audio = ["https://example.com/a.mp3"];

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
      ...(model === "happywan/video-prime" ? { dynamic_range: "sdr" } : {}),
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
      { reference_audio_urls: audio },
    ]) {
      expect(parse(input).success).toBe(true);
    }
  });

  it.each(HappyWanResolutionSchema.options)("accepts resolution %s", (r) => {
    expect(parse({ prompt: "x", resolution: r }).success).toBe(true);
  });

  it.each(["480p", "4k", "240P"])("rejects resolution %s", (r) => {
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
      { reference_audio_urls: audio },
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

  it("accepts output_format mov at 480P, 720P and 1080P", () => {
    for (const resolution of HappyWanResolutionSchema.options) {
      expect(
        parse({ prompt: "x", resolution, output_format: "mov" }).success
      ).toBe(true);
    }
  });
});

describe("happywan/video stays without the 4K tier", () => {
  const parse = (input: Record<string, unknown>) =>
    HappyWanVideoRequestSchema.safeParse({ model: "happywan/video", input });

  it("rejects 4K resolution and UHD/DCI aspect ratios", () => {
    expect(parse({ prompt: "x", resolution: "4K" }).success).toBe(false);
    expect(parse({ prompt: "x", aspect_ratio: "UHD" }).success).toBe(false);
    expect(parse({ prompt: "x", aspect_ratio: "DCI" }).success).toBe(false);
  });

  it("describes its input fields without 4K, dynamic_range, UHD or DCI", () => {
    const fields = modelInputSchemas["happywan/video"].fields;
    expect(Object.keys(fields)).toEqual(
      Object.keys(HappyWanVideoRequestSchema.shape.input.shape)
    );
    expect(fields.resolution.enum).toEqual(HappyWanResolutionSchema.options);
    expect(fields.aspect_ratio.enum).toEqual(HappyWanAspectRatioSchema.options);
    expect("dynamic_range" in fields).toBe(false);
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

describe("happywan/video-prime 4K tier", () => {
  const model = "happywan/video-prime";
  const parse = (input: Record<string, unknown>) =>
    HappyWanVideoPrimeRequestSchema.safeParse({ model, input });

  it("accepts 4K SDR, 4K HDR, UHD and DCI combinations documented for Prime", () => {
    for (const input of [
      { prompt: "x", resolution: "4K", duration: 2 },
      {
        prompt: "x",
        resolution: "4K",
        dynamic_range: "sdr",
        output_format: "mp4",
        duration: 2,
      },
      {
        prompt: "x",
        resolution: "4K",
        dynamic_range: "hdr",
        aspect_ratio: "UHD",
        duration: 5,
        audio: true,
        output_format: "mp4",
      },
      {
        prompt: "x",
        resolution: "4K",
        dynamic_range: "hdr",
        aspect_ratio: "DCI",
        duration: 2,
      },
      {
        prompt: "x",
        resolution: "4K",
        aspect_ratio: "UHD",
        reference_image_urls: [image],
        reference_video_urls: clip,
        reference_audio_urls: audio,
      },
      {
        prompt: "x",
        resolution: "4K",
        first_frame_url: image,
        last_frame_url: image,
        aspect_ratio: "16:9",
      },
      {
        prompt: "x",
        resolution: "4K",
        dynamic_range: "hdr",
        first_frame_url: image,
        aspect_ratio: "adaptive",
      },
      {
        prompt: "x",
        resolution: "4K",
        reference_task_type: "edit",
        reference_video_urls: clip,
        aspect_ratio: "adaptive",
        duration: -1,
      },
      {
        prompt: "x",
        resolution: "4K",
        dynamic_range: "hdr",
        reference_task_type: "extend",
        reference_video_urls: clip,
        aspect_ratio: "adaptive",
        duration: 5,
      },
      { prompt: "x", resolution: "480P", dynamic_range: "sdr" },
      { prompt: "x", resolution: "720P", dynamic_range: "sdr" },
      { prompt: "x", resolution: "1080P", dynamic_range: "sdr" },
    ]) {
      expect(parse(input).success).toBe(true);
    }

    expect(
      MediaGenerationRequestSchema.safeParse({
        model,
        input: {
          prompt: "x",
          resolution: "4K",
          dynamic_range: "hdr",
          aspect_ratio: "UHD",
          duration: 2,
          output_format: "mp4",
        },
      }).success
    ).toBe(true);
  });

  it.each([undefined, "480P", "720P", "1080P"] as const)(
    "refuses dynamic_range hdr below 4K (resolution %s)",
    (resolution) => {
      const result = parse({
        prompt: "x",
        ...(resolution ? { resolution } : {}),
        dynamic_range: "hdr",
      });
      expect(result.success).toBe(false);
      expect(result.error?.issues).toEqual([
        expect.objectContaining({
          path: ["input", "dynamic_range"],
          message:
            'happywan/video-prime dynamic_range "hdr" is only supported when resolution is "4K"',
        }),
      ]);
    }
  );

  it("rejects off-enum dynamic_range values", () => {
    for (const dynamic_range of ["HDR", "SDR", "dolby", ""]) {
      expect(
        parse({ prompt: "x", resolution: "4K", dynamic_range }).success
      ).toBe(false);
    }
  });

  it.each(["UHD", "DCI"] as const)(
    "refuses aspect_ratio %s below 4K",
    (aspect_ratio) => {
      for (const resolution of [undefined, "480P", "720P", "1080P"] as const) {
        const result = parse({
          prompt: "x",
          ...(resolution ? { resolution } : {}),
          aspect_ratio,
        });
        expect(result.success).toBe(false);
        expect(result.error?.issues).toEqual([
          expect.objectContaining({
            path: ["input", "aspect_ratio"],
            message: `happywan/video-prime aspect_ratio "${aspect_ratio}" is only supported when resolution is "4K"`,
          }),
        ]);
      }
    }
  );

  it.each(["UHD", "DCI"] as const)(
    "refuses aspect_ratio %s with first_frame_url or last_frame_url",
    (aspect_ratio) => {
      for (const frames of [
        { first_frame_url: image },
        { last_frame_url: image },
        { first_frame_url: image, last_frame_url: image },
      ]) {
        const result = parse({
          prompt: "x",
          resolution: "4K",
          aspect_ratio,
          ...frames,
        });
        expect(result.success).toBe(false);
        expect(result.error?.issues).toEqual([
          expect.objectContaining({
            path: ["input", "aspect_ratio"],
            message: `happywan/video-prime aspect_ratio "${aspect_ratio}" is not supported with first_frame_url or last_frame_url`,
          }),
        ]);
      }
    }
  );

  it("refuses output_format mov with 4K", () => {
    for (const dynamic_range of [undefined, "sdr", "hdr"] as const) {
      const result = parse({
        prompt: "x",
        resolution: "4K",
        ...(dynamic_range ? { dynamic_range } : {}),
        output_format: "mov",
      });
      expect(result.success).toBe(false);
      expect(result.error?.issues).toEqual([
        expect.objectContaining({
          path: ["input", "output_format"],
          message:
            'happywan/video-prime resolution "4K" supports only output_format "mp4"',
        }),
      ]);
    }
  });

  it("refuses invalid 4K combinations in createTask before any request leaves", async () => {
    let called = 0;
    const kie = createKie({
      apiKey: "test-key",
      fetch: async () => {
        called += 1;
        return new Response("{}", { status: 200 });
      },
    });
    const invalidCases = [
      {
        input: {
          prompt: "x",
          resolution: "1080P" as const,
          dynamic_range: "hdr" as const,
        },
        pattern:
          /dynamic_range "hdr" is only supported when resolution is "4K"/,
      },
      {
        input: {
          prompt: "x",
          resolution: "1080P" as const,
          aspect_ratio: "UHD" as const,
        },
        pattern: /aspect_ratio "UHD" is only supported when resolution is "4K"/,
      },
      {
        input: {
          prompt: "x",
          resolution: "4K" as const,
          aspect_ratio: "DCI" as const,
          first_frame_url: image,
        },
        pattern:
          /aspect_ratio "DCI" is not supported with first_frame_url or last_frame_url/,
      },
      {
        input: {
          prompt: "x",
          resolution: "4K" as const,
          output_format: "mov" as const,
        },
        pattern: /resolution "4K" supports only output_format "mp4"/,
      },
    ];
    for (const { input, pattern } of invalidCases) {
      await expect(
        kie.post.api.v1.jobs.createTask({ model, input })
      ).rejects.toThrow(pattern);
    }
    expect(called).toBe(0);
  });

  it("describes every Prime input field with the widened zod vocabulary", () => {
    const fields = modelInputSchemas[model].fields;
    expect(Object.keys(fields)).toEqual(
      Object.keys(HappyWanVideoPrimeRequestSchema.shape.input.shape)
    );
    expect(fields.resolution.enum).toEqual(
      HappyWanVideoPrimeResolutionSchema.options
    );
    expect(fields.dynamic_range).toMatchObject({
      type: "string",
      enum: HappyWanVideoPrimeDynamicRangeSchema.options,
      default: "sdr",
    });
    expect(fields.aspect_ratio.enum).toEqual(
      HappyWanVideoPrimeAspectRatioSchema.options
    );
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
