import { z } from "zod";

const NunchuxAlibabaVideoModelAliasSchema = z
  .string()
  .regex(
    /^(wan\d+\.\d+-(t2v|i2v|r2v|video|videoedit)|happyhorse-\d+\.\d+-(t2v|i2v|r2v|video-edit))(-[a-z]+)?$/
  );

const WAN_3P0 = new Set(["wan3.0-video", "wan3.0-video-prime"]);
const WAN_2P7_GENERATION = new Set(["wan2.7-t2v", "wan2.7-i2v", "wan2.7-r2v"]);

export const NunchuxAlibabaVideoSynthesisRequestSchema = z
  .object({
    model: z
      .enum([
        "wan3.0-video",
        "wan3.0-video-prime",
        "wan2.7-t2v",
        "wan2.7-i2v",
        "wan2.7-r2v",
        "wan2.7-videoedit",
        "happyhorse-1.1-t2v",
        "happyhorse-1.1-i2v",
        "happyhorse-1.1-r2v",
        "happyhorse-1.0-t2v",
        "happyhorse-1.0-i2v",
        "happyhorse-1.0-r2v",
        "happyhorse-1.0-video-edit",
      ])
      .or(NunchuxAlibabaVideoModelAliasSchema),
    input: z.object({
      prompt: z
        .string()
        .describe(
          "Name references by kind and position, for example Image 1, Video 1 or Audio 1."
        ),
      media: z
        .array(
          z.object({
            type: z.enum([
              "first_frame",
              "last_frame",
              "driving_audio",
              "reference_image",
              "reference_video",
              "reference_audio",
              "video",
            ]),
            url: z.url().describe("Public URL the provider can fetch."),
          })
        )
        .optional()
        .describe(
          "Omit for text-to-video. A first frame and a reference set cannot be combined. Wan 3.0 and Prime accept up to 10 reference images, reference_video clips with up to 15 billable input seconds (30 seconds maximum including output), and up to 5 reference audio items totaling 15 seconds. Wan 2.7 i2v accepts a first frame, an optional last frame and optional driving audio. Wan 2.7 r2v accepts up to 5 reference images and bills up to 5 input seconds across all reference videos. Wan 2.7 Video Edit takes a 2–10 second source clip. HappyHorse takes one first_frame or 1 to 9 reference images, and no clip or audio."
        ),
    }),
    parameters: z
      .object({
        resolution: z
          .enum(["480P", "720P", "1080P"])
          .optional()
          .describe(
            "Defaults to 1080P, the most expensive tier. 480P is available on Wan 3.0, Wan 3.0 Prime and HappyHorse 1.1."
          ),
        duration: z
          .number()
          .int()
          .min(2)
          .max(30)
          .optional()
          .describe(
            "Output seconds, default 5. Wan 3.0 and Prime accept 2–30 (under 30 with a reference video), Wan 2.7 accepts 2–15 (2–10 for edits), and HappyHorse accepts 3–15."
          ),
        watermark: z
          .boolean()
          .optional()
          .describe(
            "Defaults to false on Wan. HappyHorse defaults to true and marks the lower-right corner unless this is false."
          ),
      })
      .optional(),
  })
  .superRefine(({ model, parameters, input }, ctx) => {
    if (WAN_3P0.has(model)) {
      const media = input.media ?? [];
      const count = (type: string) =>
        media.filter((item) => item.type === type).length;
      if (count("driving_audio") > 0 || count("video") > 0) {
        ctx.addIssue({
          code: "custom",
          path: ["input", "media"],
          message:
            "Wan 3.0 and Prime take no driving_audio or video item; those are Wan 2.7 only.",
        });
      }
      if (count("reference_image") > 10 || count("reference_audio") > 5) {
        ctx.addIssue({
          code: "custom",
          path: ["input", "media"],
          message:
            "Wan 3.0 and Prime accept up to 10 reference images and 5 reference audio items.",
        });
      }
      if (count("reference_video") > 0 && parameters?.duration === 30) {
        ctx.addIssue({
          code: "custom",
          path: ["parameters", "duration"],
          message:
            "Wan 3.0 and Prime cap a reference video plus the output at 30 seconds, so duration 30 leaves no room for the reference.",
        });
      }
      return;
    }
    if (!WAN_2P7_GENERATION.has(model)) return;
    if (parameters?.resolution === "480P") {
      ctx.addIssue({
        code: "custom",
        path: ["parameters", "resolution"],
        message: "Wan 2.7 supports 720P and 1080P.",
      });
    }
    if (parameters?.duration !== undefined && parameters.duration > 15) {
      ctx.addIssue({
        code: "custom",
        path: ["parameters", "duration"],
        message: "Wan 2.7 generation accepts 2 to 15 whole seconds.",
      });
    }
    if (
      model === "wan2.7-r2v" &&
      input.media &&
      input.media.filter((item) => item.type === "reference_image").length > 5
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["input", "media"],
        message: "Wan 2.7 accepts up to five reference images.",
      });
    }
  });
export type NunchuxAlibabaVideoSynthesisRequest = z.input<
  typeof NunchuxAlibabaVideoSynthesisRequestSchema
>;

const NunchuxSeedanceModelAliasSchema = z
  .string()
  .regex(/^(dreamina-)?seedance-\d+-\d+(-[a-z]+)*-\d{6}$/);
const seedanceWebUrl = z
  .httpUrl()
  .describe("A public HTTP or HTTPS URL the provider can fetch.");

// Nunchux checks resolution against its price table before it forwards a
// task. Free empty-content probes on 2026-11-30 answered 400
// unpriced_request "supported: 480p, 720p" for 1080p on these listed ids, and
// forwarded 1080p on dreamina-seedance-2-0-260128 ("supported: 480p, 720p,
// 1080p"). An id that arrives through the alias stays unblocked.
const SEEDANCE_WITHOUT_1080P = new Set<string>([
  "dreamina-seedance-2-5-260628",
  "dreamina-seedance-2-0-fast-260128",
  "dreamina-seedance-2-0-mini-260615",
]);

// The resolutions Nunchux prices per listed /v2 id. Free empty-content probes
// on 2026-12-23 answered 400 unpriced_request "supported: 720p, 1080p, 4k" for
// 480p on Seedance 2.6, and "supported: 720p, 1080p" for 480p and 4k on 2.6
// Flash. An id that arrives through the alias stays unblocked. The price feed
// marks these ids v2_only, so the /v1 schema refuses them.
const SEEDANCE_V2_RESOLUTIONS: Record<string, readonly string[]> = {
  "dreamina-seedance-2-6-261215": ["720p", "1080p", "4k"],
  "dreamina-seedance-2-6-flash-261215": ["720p", "1080p"],
  "dreamina-seedance-2-5-flash-261115": ["480p", "720p"],
};

export const NunchuxBytedanceGenerationTasksRequestSchema = z
  .object({
    model: z
      .enum([
        "dreamina-seedance-2-5-260628",
        "dreamina-seedance-2-0-260128",
        "dreamina-seedance-2-0-fast-260128",
        "dreamina-seedance-2-0-mini-260615",
      ])
      .or(NunchuxSeedanceModelAliasSchema),
    content: z
      .array(
        z.discriminatedUnion("type", [
          z.object({ type: z.literal("text"), text: z.string() }),
          z.object({
            type: z.literal("image_url"),
            role: z
              .enum(["first_frame", "last_frame", "reference_image"])
              .optional(),
            image_url: z.object({ url: seedanceWebUrl }),
          }),
          z.object({
            type: z.literal("video_url"),
            role: z.literal("reference_video"),
            video_url: z.object({ url: seedanceWebUrl }),
          }),
          z.object({
            type: z.literal("audio_url"),
            role: z.literal("reference_audio"),
            audio_url: z.object({
              url: seedanceWebUrl.describe(
                "Public audio clip, up to 30 seconds."
              ),
            }),
          }),
        ])
      )
      .min(1)
      .refine(
        (items) => items[0]?.type === "text",
        "The first content item must be the text prompt."
      )
      .describe(
        "Start with the text prompt. Add a first frame for image-to-video or reference media for reference-to-video. Frame items and reference items cannot be combined."
      ),
    duration: z
      .number()
      .int()
      .min(4)
      .optional()
      .describe("Output length in whole seconds, at least 4."),
    resolution: z
      .enum(["480p", "720p", "1080p"])
      .optional()
      .describe(
        "Defaults to 720p. 1080p is available on Seedance 2.0 (dreamina-seedance-2-0-260128) only, not on 2.5, 2.0 Fast or 2.0 Mini."
      ),
    generate_audio: z
      .boolean()
      .optional()
      .describe(
        "Defaults to true. The provider lists generated audio as a billing dimension."
      ),
  })
  .superRefine((body, ctx) => {
    if (body.resolution === "1080p" && SEEDANCE_WITHOUT_1080P.has(body.model)) {
      ctx.addIssue({
        code: "custom",
        path: ["resolution"],
        message: `${body.model} supports 480p and 720p; 1080p is available on dreamina-seedance-2-0-260128.`,
      });
    }
    if (Object.hasOwn(SEEDANCE_V2_RESOLUTIONS, body.model)) {
      ctx.addIssue({
        code: "custom",
        path: ["model"],
        message: `model '${body.model}' is served on /v2 only: POST /v2/bytedance/contents/generations/tasks`,
      });
    }
  });
export type NunchuxBytedanceGenerationTasksRequest = z.input<
  typeof NunchuxBytedanceGenerationTasksRequestSchema
>;

// Nunchux serves these ids on /v2 only: Flash models, and Seedance 2.6 (/v1
// answers "Unknown ByteDance model"). The alias takes later ids of both kinds.
const NunchuxSeedanceV2ModelAliasSchema = z
  .string()
  .regex(
    /^(dreamina-)?seedance-(\d+-\d+-flash|2-[6-9]|[3-9]-\d+)(-[a-z]+)*-\d{6}$/
  );

export const NunchuxBytedanceV2GenerationTasksRequestSchema = z
  .object({
    model: z
      .enum([
        "dreamina-seedance-2-6-261215",
        "dreamina-seedance-2-6-flash-261215",
        "dreamina-seedance-2-5-flash-261115",
      ])
      .or(NunchuxSeedanceV2ModelAliasSchema),
    content: NunchuxBytedanceGenerationTasksRequestSchema.shape.content.refine(
      (items) => {
        const hasFrame = items.some(
          (item) => item.type === "image_url" && item.role !== "reference_image"
        );
        const hasReference = items.some(
          (item) =>
            item.type === "audio_url" ||
            item.type === "video_url" ||
            (item.type === "image_url" && item.role === "reference_image")
        );
        return !(hasFrame && hasReference);
      },
      "First and last frames cannot be combined with reference media."
    ),
    duration: z
      .number()
      .int()
      .min(4)
      .max(30)
      .optional()
      .describe("Output length in whole seconds, 4 to 30."),
    resolution: z
      .enum(["480p", "720p", "1080p", "4k"])
      .optional()
      .describe(
        "Output resolution. Nunchux defaults to 720p. Seedance 2.6 takes 720p, 1080p and 4k; Seedance 2.6 Flash takes 720p and 1080p; Seedance 2.5 Flash takes 480p and 720p."
      ),
    generate_audio:
      NunchuxBytedanceGenerationTasksRequestSchema.shape.generate_audio,
  })
  .superRefine(({ model, resolution }, ctx) => {
    const allowed = SEEDANCE_V2_RESOLUTIONS[model];
    if (resolution && allowed && !allowed.includes(resolution))
      ctx.addIssue({
        code: "custom",
        path: ["resolution"],
        message: `Resolution '${resolution}' is not available for ${model} (supported: ${allowed.join(", ")}).`,
      });
  });
export type NunchuxBytedanceV2GenerationTasksRequest = z.input<
  typeof NunchuxBytedanceV2GenerationTasksRequestSchema
>;

const NunchuxGeminiImageModelAliasSchema = z
  .string()
  .regex(/^gemini-[a-z0-9.-]+$/);

const NunchuxGoogleInteractionsBodySchema = z.object({
  model: z
    .enum([
      "gemini-3.1-flash-image",
      "gemini-nano-banana-2.1",
      "gemini-3-pro-image",
    ])
    .or(NunchuxGeminiImageModelAliasSchema)
    .describe(
      "Gemini image model. Nunchux lists gemini-3.1-flash-image as the default. gemini-nano-banana-3 is served on /v2 only."
    ),
  input: z
    .array(
      z.discriminatedUnion("type", [
        z.object({ type: z.literal("text"), text: z.string() }),
        z.object({
          type: z.literal("image"),
          data: z.base64().describe("Raw base64 image bytes."),
          mime_type: z.string(),
        }),
      ])
    )
    .min(1)
    .refine(
      (parts) => parts.filter((part) => part.type === "image").length <= 14,
      "At most 14 reference images"
    )
    .describe(
      "Start with the text prompt. Add up to 14 image parts for an edit."
    ),
  response_format: z.object({
    type: z.literal("image"),
    image_size: z
      .enum(["512", "1K", "2K", "4K"])
      .optional()
      .describe(
        "Omitting image_size on Nano Banana 2.1 bills at 4K, the most expensive tier. Only gemini-3.1-flash-image accepts 512."
      ),
    aspect_ratio: z
      .enum([
        "1:1",
        "2:3",
        "3:2",
        "3:4",
        "4:3",
        "4:5",
        "5:4",
        "9:16",
        "16:9",
        "21:9",
        "1:8",
        "8:1",
        "1:4",
        "4:1",
      ])
      .optional()
      .describe(
        "On an edit, omitting the ratio keeps the first input image's shape."
      ),
  }),
});

const NUNCHUX_V2_ONLY_GEMINI_IMAGE_MODEL = "gemini-nano-banana-3";

export const NunchuxGoogleInteractionsRequestSchema =
  NunchuxGoogleInteractionsBodySchema.refine(
    ({ model }) => model !== NUNCHUX_V2_ONLY_GEMINI_IMAGE_MODEL,
    {
      path: ["model"],
      message: `model '${NUNCHUX_V2_ONLY_GEMINI_IMAGE_MODEL}' is served on /v2 only: POST /v2/google/v1beta/interactions`,
    }
  );
export type NunchuxGoogleInteractionsRequest = z.input<
  typeof NunchuxGoogleInteractionsRequestSchema
>;

export const NunchuxGoogleV2InteractionsRequestSchema =
  NunchuxGoogleInteractionsBodySchema.extend({
    model: z
      .enum([
        NUNCHUX_V2_ONLY_GEMINI_IMAGE_MODEL,
        "gemini-3.1-flash-image",
        "gemini-nano-banana-2.1",
        "gemini-3-pro-image",
      ])
      .or(NunchuxGeminiImageModelAliasSchema)
      .describe(
        "Gemini image model. gemini-nano-banana-3 (Nano Banana 3) is served on this route only. The other models answer here as on /v1."
      ),
    response_format:
      NunchuxGoogleInteractionsBodySchema.shape.response_format.extend({
        image_size:
          NunchuxGoogleInteractionsBodySchema.shape.response_format.shape.image_size.describe(
            "Omitting image_size bills at 4K, the most expensive tier, on Nano Banana 3 and 2.1. Only gemini-3.1-flash-image accepts 512. Nunchux offers no 8K for Nano Banana 3."
          ),
      }),
  }).refine(
    ({ model, response_format }) =>
      !(
        model === NUNCHUX_V2_ONLY_GEMINI_IMAGE_MODEL &&
        response_format.image_size === "512"
      ),
    {
      path: ["response_format", "image_size"],
      message:
        "gemini-nano-banana-3 does not accept image_size 512. Use 1K, 2K or 4K.",
    }
  );
export type NunchuxGoogleV2InteractionsRequest = z.input<
  typeof NunchuxGoogleV2InteractionsRequestSchema
>;

const NunchuxMinimaxVideoModelAliasSchema = z
  .string()
  .regex(/^MiniMax-[A-Za-z0-9.-]+$/);
const minimaxMediaUrl = z.object({
  url: z.url().describe("Public URL the provider can fetch."),
});

export const NunchuxMinimaxVideoGenerationRequestSchema = z.object({
  model: z
    .enum(["MiniMax-H3"])
    .or(NunchuxMinimaxVideoModelAliasSchema)
    .describe(
      "MiniMax video model. MiniMax-H3 serves text-to-video, image-to-video and reference-to-video; the content items pick the task."
    ),
  content: z
    .array(
      z.discriminatedUnion("type", [
        z.object({
          type: z.literal("text"),
          text: z
            .string()
            .max(7000)
            .describe("The prompt, up to 7,000 characters."),
        }),
        z.object({
          type: z.literal("image_url"),
          role: z.enum(["first_frame", "last_frame", "reference_image"]),
          image_url: minimaxMediaUrl,
        }),
        z.object({
          type: z.literal("video_url"),
          role: z.literal("reference_video"),
          video_url: minimaxMediaUrl,
        }),
        z.object({
          type: z.literal("audio_url"),
          role: z.literal("reference_audio"),
          audio_url: minimaxMediaUrl,
        }),
      ])
    )
    .describe(
      "Put the text item first. A first_frame (and optional last_frame) image gives image-to-video; reference_image, reference_video and reference_audio items give reference-to-video, and the two role sets never mix in one body. Up to 9 reference images, 3 reference clips (2–15 s each, 15 s in total) and 1 reference track, 12 files in all. Upstream accepts a role on the wrong container and then ignores it, so keep each role on its own container."
    ),
  resolution: z
    .enum(["768P", "2K"])
    .optional()
    .describe(
      "Output tier. 2K costs more per second. The docs state no default."
    ),
  duration: z
    .number()
    .int()
    .min(4)
    .max(15)
    .describe("Clip length in whole seconds, 4–15, billed per second."),
  ratio: z
    .enum(["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])
    .optional()
    .describe(
      "Required on a text-only body, where adaptive is rejected. Omit it when the body carries media: the output then follows the source."
    ),
});
export type NunchuxMinimaxVideoGenerationRequest = z.input<
  typeof NunchuxMinimaxVideoGenerationRequestSchema
>;

// Published ids: gpt-image-2, gpt-image-2.5-sunburst, gpt-image-2.5-flare,
// gpt-image-2.6-sunburst, gpt-image-2.6-flare, plus a -YYYY-MM-DD snapshot.
// Re-read 2026-11-19 from the model list and the GPT Image page.
const NunchuxGptImageModelAliasSchema = z
  .string()
  .regex(
    /^gpt-image-\d+(?:\.\d+)?(?:-(?:sunburst|flare))?(?:-\d{4}-\d{2}-\d{2})?$/
  );

const GPT_IMAGE_MIN_PIXELS = 655_360;
const GPT_IMAGE_MAX_PIXELS = 8_294_400;
const GPT_IMAGE_MAX_EDGE = 3840;
const GPT_IMAGE_MAX_BATCH_PIXELS = 24_000_000;

// complexity reaches OpenAI on every GPT Image model, and OpenAI returns
// 400 invalid_value except on the 2.6 pair (and a dated 2.6 snapshot).
function validateGptImageComplexity(
  body: { model: string; complexity?: string },
  ctx: z.RefinementCtx
) {
  if (
    body.complexity !== undefined &&
    !/^gpt-image-2\.6(?:-(?:sunburst|flare))?(?:-\d{4}-\d{2}-\d{2})?$/.test(
      body.model
    )
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["complexity"],
      message:
        "complexity is valid on GPT Image 2.6 only. GPT Image 2.5 and GPT Image 2 reject it.",
    });
  }
}

// gpt-image-2, including a dated snapshot, has no high quality. auto
// renders at medium, and high returns 400 invalid_request.
function gptImage2CapsQuality(model: string): boolean {
  return /^gpt-image-2(?:-\d{4}-\d{2}-\d{2})?$/.test(model);
}

function validateGptImage2Quality(
  body: { model: string; quality?: string },
  ctx: z.RefinementCtx
) {
  if (body.quality === "high" && gptImage2CapsQuality(body.model)) {
    ctx.addIssue({
      code: "custom",
      path: ["quality"],
      message:
        "gpt-image-2 accepts low, medium or auto. auto renders at medium, and high returns 400.",
    });
  }
}

function gptImageSizeProblem(size: string, n: number): string | undefined {
  if (size === "auto") return undefined;
  const match = /^(\d+)x(\d+)$/.exec(size);
  if (!match) return "size must be auto or WIDTHxHEIGHT";
  const width = Number(match[1]);
  const height = Number(match[2]);
  if (width % 16 !== 0 || height % 16 !== 0) {
    return "size edges must be multiples of 16";
  }
  if (width > GPT_IMAGE_MAX_EDGE || height > GPT_IMAGE_MAX_EDGE) {
    return "size edges must be at most 3840";
  }
  const long = Math.max(width, height);
  const short = Math.min(width, height);
  if (short === 0 || long > short * 3) {
    return "the long edge can be at most three times the short edge";
  }
  const pixels = width * height;
  if (pixels < GPT_IMAGE_MIN_PIXELS || pixels > GPT_IMAGE_MAX_PIXELS) {
    return "size must have between 655360 and 8294400 pixels";
  }
  if (n * pixels > GPT_IMAGE_MAX_BATCH_PIXELS) {
    return "n times the image size must be at most 24000000 pixels";
  }
  return undefined;
}

export const NunchuxOpenAiImagesGenerationsRequestSchema = z
  .object({
    model: z
      .enum([
        "gpt-image-2.6-sunburst",
        "gpt-image-2.6-flare",
        "gpt-image-2.5-sunburst",
        "gpt-image-2.5-flare",
        "gpt-image-2",
      ])
      .or(NunchuxGptImageModelAliasSchema)
      .describe(
        "GPT Image model. Sunburst and Flare are available in versions 2.5 and 2.6, and gpt-image-2 is available too. Only GPT Image 2.6 accepts complexity. gpt-image-2 accepts low, medium or auto; auto renders at medium and high is rejected. Other models top out at high."
      ),
    prompt: z
      .string()
      .min(1)
      .max(32_000)
      .describe("What to generate, up to 32,000 characters."),
    n: z
      .number()
      .int()
      .min(1)
      .max(10)
      .optional()
      .describe(
        "How many images to return. Defaults to 1. Each image is billed."
      ),
    size: z
      .string()
      .optional()
      .describe(
        "auto, or WIDTHxHEIGHT such as 1024x1024. Defaults to auto, which Nunchux holds as 1536x1024. Both edges must be multiples of 16 and at most 3840, the long edge at most three times the short edge, and the image between 655360 and 8294400 pixels."
      ),
    quality: z
      .enum(["low", "medium", "high", "auto"])
      .optional()
      .describe(
        "Defaults to auto. On GPT Image 2.5 and 2.6, auto renders and bills at high. On gpt-image-2, auto renders at medium and high is rejected. OpenAI's xhigh and max are not offered."
      ),
    complexity: z
      .enum(["low", "medium", "high"])
      .optional()
      .describe(
        "How much effort a GPT Image 2.6 model spends planning the image. GPT Image 2.5 and GPT Image 2 reject this field. Leave it out for OpenAI's default. Separate from quality."
      ),
    output_format: z
      .enum(["png", "jpeg", "webp"])
      .optional()
      .describe("Defaults to png. svg and gif are not offered."),
    output_compression: z
      .number()
      .int()
      .min(0)
      .max(100)
      .optional()
      .describe("Compression for jpeg and webp output, 0 to 100."),
    background: z
      .enum(["transparent", "opaque", "auto"])
      .optional()
      .describe(
        "Defaults to auto. A transparent background needs png or webp output."
      ),
    moderation: z
      .enum(["auto", "low"])
      .optional()
      .describe(
        "Defaults to auto. low is available only on accounts Nunchux has approved; any other account gets 400."
      ),
  })
  .strict()
  .superRefine((body, ctx) => {
    const problem = gptImageSizeProblem(body.size ?? "auto", body.n ?? 1);
    if (problem !== undefined) {
      ctx.addIssue({ code: "custom", path: ["size"], message: problem });
    }
    validateGptImageComplexity(body, ctx);
    validateGptImage2Quality(body, ctx);
    if (body.background === "transparent" && body.output_format === "jpeg") {
      ctx.addIssue({
        code: "custom",
        path: ["background"],
        message: "A transparent background needs png or webp output.",
      });
    }
  });
export type NunchuxOpenAiImagesGenerationsRequest = z.input<
  typeof NunchuxOpenAiImagesGenerationsRequestSchema
>;

const gptImageInputUrl = z
  .string()
  .min(1)
  .refine(
    (value) => value.startsWith("https://") || value.startsWith("data:image/"),
    "An input image must be an https URL or a data:image URI."
  );

const gptImageInputImage = z
  .object({
    image_url: gptImageInputUrl.describe(
      "A public https URL or a base64 data:image URI. OpenAI's file_id form is not accepted."
    ),
  })
  .strict();

export const NunchuxOpenAiImagesEditsRequestSchema = z
  .object({
    model: NunchuxOpenAiImagesGenerationsRequestSchema.shape.model,
    prompt: z
      .string()
      .min(1)
      .max(32_000)
      .describe("How to change the input images, up to 32,000 characters."),
    images: z
      .array(gptImageInputImage)
      .min(1)
      .max(16)
      .describe(
        "The input images, 1 to 16. Each image_url is a public https URL or a base64 data:image URI."
      ),
    mask: gptImageInputImage
      .optional()
      .describe(
        "A mask over the first input image. Transparent areas mark where the model may change the image. Send mask or markup, not both."
      ),
    markup: gptImageInputImage
      .optional()
      .describe(
        "A PNG with transparent areas, laid over the first input image, with the same dimensions. Send mask or markup, not both."
      ),
    n: z
      .number()
      .int()
      .min(1)
      .max(10)
      .optional()
      .describe(
        "How many images to return. Defaults to 1. Each image is billed."
      ),
    size: z
      .string()
      .optional()
      .describe(
        "auto, or WIDTHxHEIGHT such as 1024x1024. Defaults to auto, which Nunchux holds as 1536x1024. Both edges must be multiples of 16 and at most 3840, the long edge at most three times the short edge, and the image between 655360 and 8294400 pixels."
      ),
    quality: NunchuxOpenAiImagesGenerationsRequestSchema.shape.quality,
    complexity: NunchuxOpenAiImagesGenerationsRequestSchema.shape.complexity,
    output_format: z
      .enum(["png", "jpeg", "webp"])
      .optional()
      .describe("Defaults to png. svg and gif are not offered."),
    output_compression: z
      .number()
      .int()
      .min(0)
      .max(100)
      .optional()
      .describe("Compression for jpeg and webp output, 0 to 100."),
    background: z
      .enum(["transparent", "opaque", "auto"])
      .optional()
      .describe(
        "Defaults to auto. A transparent background needs png or webp output."
      ),
    moderation: z
      .enum(["auto", "low"])
      .optional()
      .describe(
        "Defaults to auto. low is available only on accounts Nunchux has approved; any other account gets 400."
      ),
  })
  .strict()
  .superRefine((body, ctx) => {
    const problem = gptImageSizeProblem(body.size ?? "auto", body.n ?? 1);
    if (problem !== undefined) {
      ctx.addIssue({ code: "custom", path: ["size"], message: problem });
    }
    validateGptImageComplexity(body, ctx);
    validateGptImage2Quality(body, ctx);
    if (body.background === "transparent" && body.output_format === "jpeg") {
      ctx.addIssue({
        code: "custom",
        path: ["background"],
        message: "A transparent background needs png or webp output.",
      });
    }
    if (body.mask !== undefined && body.markup !== undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["markup"],
        message: "Send mask or markup, not both.",
      });
    }
  });
export type NunchuxOpenAiImagesEditsRequest = z.input<
  typeof NunchuxOpenAiImagesEditsRequestSchema
>;

export const NunchuxVideosGenerationsRequestSchema = z
  .strictObject({
    model: z
      .enum(["nunchux-minimax-h3-fast-fl2va", "nunchux-minimax-h3-fast-ref2va"])
      .or(
        z
          .string()
          .regex(/^nunchux-minimax-h\d+(?:-[a-z0-9]+)*-(?:fl2va|ref2va)$/)
      ),
    prompt: z
      .string()
      .describe(
        "Describe the shot, motion and sound. Refer to inputs by order within their role, such as Image 1, Video 1 or Audio 1."
      ),
    tier: z
      .enum(["radical_speed", "radical_value"])
      .optional()
      .describe("Performance tier. Nunchux defaults to radical_speed."),
    duration: z
      .number()
      .min(4)
      .max(15)
      .optional()
      .describe(
        "Requested seconds, 4 to 15. Nunchux defaults to 5.1667 and bills the requested duration."
      ),
    refs: z
      .array(
        z.object({
          role: z.enum([
            "first_frame",
            "last_frame",
            "reference_image",
            "reference_video",
            "reference_audio",
          ]),
          url: z
            .url({ protocol: /^https$/ })
            .describe(
              "Public HTTPS URL. Images: up to 30 MB. Clips: up to 50 MB, 23.976–60 fps, 2–15 seconds each and at most 15 seconds combined. Both accept sides of 256–5760 pixels and aspect ratios of 0.4–2.5. Audio: up to 15 MB."
            ),
        })
      )
      .optional()
      .describe(
        "Frame models take one first and one last frame, both optional. Reference models require media and accept up to nine images, three clips and three audio tracks."
      ),
    extra: z
      .object({
        short_edge: z
          .union([z.literal(480), z.literal(768)])
          .optional()
          .describe("Short edge in pixels. Nunchux defaults to 768."),
        aspect_ratio: z
          .enum(["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])
          .optional()
          .describe("Nunchux defaults to 16:9."),
      })
      .optional(),
    prompt_expansion: z
      .enum(["off", "fast", "standard", "balanced", "quality"])
      .optional()
      .describe("Prompt rewrite mode. Nunchux defaults to off."),
    seed: z
      .number()
      .int()
      .optional()
      .describe(
        "Nunchux selects a seed when omitted and returns it in the response."
      ),
    content_moderation: z
      .boolean()
      .optional()
      .describe(
        "Nunchux defaults to true. The provider enforces the account's moderation permissions."
      ),
    n: z
      .literal(1)
      .optional()
      .describe("Output clip count. Nunchux supports one and defaults to one."),
    response_format: z
      .enum(["b64_json", "url"])
      .optional()
      .describe(
        "Nunchux defaults to b64_json. A URL is retained for seven days."
      ),
  })
  .superRefine(({ model, refs = [] }, ctx) => {
    const referenceMode = model.endsWith("-ref2va");
    if (referenceMode && refs.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["refs"],
        message: "Reference-to-video requires at least one reference.",
      });
    }
    const limits = {
      first_frame: referenceMode ? 0 : 1,
      last_frame: referenceMode ? 0 : 1,
      reference_image: referenceMode ? 9 : 0,
      reference_video: referenceMode ? 3 : 0,
      reference_audio: referenceMode ? 3 : 0,
    };
    for (const [index, { role }] of refs.entries()) {
      if (--limits[role] < 0) {
        ctx.addIssue({
          code: "custom",
          path: ["refs", index, "role"],
          message: `Too many ${role} inputs for ${model}.`,
        });
      }
    }
  });
export type NunchuxVideosGenerationsRequest = z.input<
  typeof NunchuxVideosGenerationsRequestSchema
>;

const kling4Prompt = z
  .string()
  .min(1)
  .refine(
    (text) => Array.from(text).length <= 26_000,
    "Kling accepts up to 26,000 English characters."
  )
  .describe(
    "Up to 26,000 English or 11,000 other characters. Kling weights mixed-language prompts proportionally."
  );
const kling4Settings = z.strictObject({
  resolution: z
    .enum(["720p", "1080p"])
    .optional()
    .describe("Nunchux defaults to 1080p."),
  duration: z
    .number()
    .int()
    .min(3)
    .max(30)
    .optional()
    .describe("Requested output seconds, default 10."),
});
const kling4Options = z.strictObject({
  callback_url: z
    .httpUrl()
    .optional()
    .describe("Kling sends status updates to this URL."),
  external_task_id: z
    .string()
    .optional()
    .describe("Caller-provided ID returned as external_id by the task lookup."),
});
const kling4ImageUrl = z
  .httpUrl()
  .describe(
    "Public JPG, JPEG or PNG of up to 30 MB. Each side must be at least 300 pixels and the aspect ratio between 2:5 and 5:2."
  );
const kling4InputId = z
  .string()
  .optional()
  .describe("Unique input name for @id references in the prompt.");
const kling4PromptItem = z.strictObject({
  type: z.literal("prompt"),
  text: kling4Prompt,
});
const klingImage4RefId = z
  .string()
  .min(1)
  .describe("Unique reference name for @id in the prompt.");
const klingImage4Contents = z
  .array(
    z.discriminatedUnion("type", [
      z.strictObject({
        type: z.literal("prompt"),
        text: z
          .string()
          .min(1)
          .refine(
            (text) => Array.from(text).length <= 50_000,
            "Prompt exceeds 50,000 characters."
          )
          .describe(
            "Up to 50,000 English characters or 21,000 characters in other languages."
          ),
      }),
      z.strictObject({
        type: z.literal("refer_image"),
        url: z.url({ protocol: /^https$/ }).describe("Public HTTPS image URL."),
        id: klingImage4RefId,
      }),
      z.strictObject({
        type: z.literal("element"),
        element_id: z.string().min(1),
        id: klingImage4RefId,
      }),
    ])
  )
  .min(1)
  .max(11)
  .superRefine((contents, ctx) => {
    const references = contents.filter((item) => item.type !== "prompt");
    if (contents.length - references.length !== 1)
      ctx.addIssue({
        code: "custom",
        message: "Include exactly one prompt and up to ten references.",
      });
    if (new Set(references.map((item) => item.id)).size !== references.length)
      ctx.addIssue({
        code: "custom",
        message: "Reference IDs must be unique.",
      });
  });

const klingImage4Settings = {
  resolution: z.enum(["2k", "4k", "8k"]).optional().describe("Default 2k."),
  aspect_ratio: z
    .enum(["auto", "21:9", "16:9", "3:2", "4:3", "1:1", "3:4", "2:3", "9:16"])
    .optional()
    .describe("Default auto."),
};

export const NunchuxKlingImage4RequestSchema = z.strictObject({
  contents: klingImage4Contents,
  settings: z
    .union([
      z.strictObject({
        ...klingImage4Settings,
        result_type: z.literal("single").optional().describe("Default single."),
        n: z
          .number()
          .int()
          .min(1)
          .max(9)
          .optional()
          .describe("Independent images, default 1."),
      }),
      z.strictObject({
        ...klingImage4Settings,
        result_type: z.literal("series"),
        series_amount: z
          .union([z.number().int().min(2).max(10), z.literal("auto")])
          .optional()
          .describe("Related images, default 4."),
      }),
    ])
    .optional(),
  options: kling4Options.pick({ external_task_id: true }).optional(),
});
export type NunchuxKlingImage4Request = z.input<
  typeof NunchuxKlingImage4RequestSchema
>;

const kling4ImageContents = z
  .array(
    z.discriminatedUnion("type", [
      kling4PromptItem,
      z.strictObject({
        type: z.enum(["first_frame", "middle_frame", "last_frame"]),
        url: kling4ImageUrl,
        id: kling4InputId,
      }),
    ])
  )
  .min(2)
  .max(11)
  .superRefine((contents, ctx) => {
    const frames = contents.filter((item) => item.type !== "prompt");
    if (contents.length - frames.length !== 1) {
      ctx.addIssue({
        code: "custom",
        message: "Include one prompt and one to ten frames.",
      });
    }
    const names = new Set<string>();
    for (const [index, frame] of frames.entries()) {
      if (
        (frame.type === "first_frame" && index !== 0) ||
        (frame.type === "last_frame" && index !== frames.length - 1)
      ) {
        ctx.addIssue({
          code: "custom",
          message:
            "Place the first frame before the middle frames and the last frame after them.",
        });
      }
      if (frame.id !== undefined) {
        if (names.has(frame.id))
          ctx.addIssue({
            code: "custom",
            message: "Frame IDs must be unique.",
          });
        names.add(frame.id);
      }
    }
  });

export const NunchuxKling4ImageToVideoRequestSchema = z.strictObject({
  contents: kling4ImageContents,
  settings: kling4Settings.optional(),
  options: kling4Options.optional(),
});
export type NunchuxKling4ImageToVideoRequest = z.input<
  typeof NunchuxKling4ImageToVideoRequestSchema
>;

const kling4FlashSettings = z.strictObject({
  resolution: z
    .literal("720p")
    .optional()
    .describe("Nunchux defaults to 720p."),
  duration: z
    .number()
    .int()
    .min(3)
    .max(20)
    .optional()
    .describe("Requested output seconds, default 10."),
});
const kling4FlashOptions = kling4Options.pick({ external_task_id: true });

export const NunchuxKling4FlashImageToVideoRequestSchema = z.strictObject({
  contents: z
    .array(
      z.discriminatedUnion("type", [
        kling4PromptItem,
        z.strictObject({
          type: z.literal("first_frame"),
          url: kling4ImageUrl,
          id: kling4InputId,
        }),
      ])
    )
    .length(2)
    .refine(
      (items) => items[0]?.type !== items[1]?.type,
      "Include one prompt and one first frame."
    ),
  settings: kling4FlashSettings.optional(),
  options: kling4FlashOptions.optional(),
});
export type NunchuxKling4FlashImageToVideoRequest = z.input<
  typeof NunchuxKling4FlashImageToVideoRequestSchema
>;

const kling4AspectRatios = [
  "21:9",
  "16:9",
  "9:16",
  "1:1",
  "4:3",
  "3:4",
] as const;
const kling4FixedAspectRatio = z
  .enum(kling4AspectRatios)
  .optional()
  .describe("Nunchux defaults to 16:9.");
const kling4OmniImage = z.strictObject({
  type: z.enum(["first_frame", "middle_frame", "last_frame", "refer_image"]),
  url: kling4ImageUrl,
  id: kling4InputId,
});
const kling4OmniVideo = z.strictObject({
  type: z.enum(["base_video", "feature_video"]),
  url: z
    .httpUrl()
    .describe(
      "Public MP4 or MOV, up to 300 MB, 3–30 seconds, 700–4553 pixels, 24–60 fps."
    ),
  id: kling4InputId,
});
const kling4OmniElement = z.strictObject({
  type: z.literal("element"),
  element_id: z.string().min(1),
  id: kling4InputId,
});
const kling4OmniVoice = z.strictObject({
  type: z.literal("voice"),
  voice_id: z.string().min(1),
  id: kling4InputId,
});
const kling4OmniItem = z.discriminatedUnion("type", [
  kling4PromptItem,
  kling4OmniImage,
  kling4OmniVideo,
  kling4OmniElement,
  kling4OmniVoice,
]);
const kling4OmniSettings = kling4Settings.extend({
  aspect_ratio: z
    .enum(["adaptive", ...kling4AspectRatios])
    .optional()
    .describe("Defaults to adaptive, following the prompt and inputs."),
  audio: z
    .enum(["native", "original"])
    .optional()
    .describe(
      "Defaults to native sound. Original keeps the soundtrack of an input video."
    ),
  duration: kling4Settings.shape.duration.describe(
    "Requested output seconds, default 10. An edit with no duration follows the base video."
  ),
});

function validateKling4OmniInputs(
  {
    contents,
    settings,
  }: {
    contents: z.infer<typeof kling4OmniItem>[];
    settings?: { audio?: "native" | "original" };
  },
  ctx: z.RefinementCtx
) {
  const inputs = contents.filter((item) => item.type !== "prompt");
  if (contents.length - inputs.length !== 1)
    ctx.addIssue({
      code: "custom",
      path: ["contents"],
      message: "Include exactly one prompt.",
    });
  const names = inputs.flatMap((item) =>
    item.id === undefined ? [] : [item.id]
  );
  if (new Set(names).size !== names.length)
    ctx.addIssue({
      code: "custom",
      path: ["contents"],
      message: "Input IDs must be unique.",
    });
  const limits = {
    image: 10,
    feature_video: 5,
    base_video: 1,
    element: 7,
    voice: 3,
  };
  let hasVideo = false;
  for (const { type } of inputs) {
    const group =
      type === "refer_image" ||
      type === "first_frame" ||
      type === "middle_frame" ||
      type === "last_frame"
        ? "image"
        : type;
    if (--limits[group] < 0)
      ctx.addIssue({
        code: "custom",
        path: ["contents"],
        message: `Too many ${group} inputs.`,
      });
    if (type === "feature_video" || type === "base_video") hasVideo = true;
  }
  if (
    settings?.audio === "original" &&
    (!hasVideo || inputs.some((item) => item.type === "voice"))
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["settings", "audio"],
      message:
        "Original audio requires an input video and cannot be combined with a voice.",
    });
  }
}

export const NunchuxKling4OmniVideoRequestSchema = z
  .strictObject({
    contents: z
      .array(kling4OmniItem)
      .min(1)
      .max(16)
      .describe(
        "One prompt and up to 15 inputs. Reference inputs by their @id."
      ),
    settings: kling4OmniSettings.optional(),
    options: kling4Options.optional(),
  })
  .superRefine(validateKling4OmniInputs);
export type NunchuxKling4OmniVideoRequest = z.input<
  typeof NunchuxKling4OmniVideoRequestSchema
>;

const kling4FlashOmniItem = z.discriminatedUnion("type", [
  kling4PromptItem,
  kling4OmniImage.extend({ type: z.enum(["first_frame", "refer_image"]) }),
  kling4OmniVideo.extend({
    url: z
      .httpUrl()
      .describe(
        "Public MP4 or MOV, up to 300 MB, 700–4553 pixels, 24–60 fps. All input video combined must be 3–20 seconds."
      ),
  }),
  kling4OmniElement,
]);

export const NunchuxKling4FlashOmniVideoRequestSchema = z
  .strictObject({
    contents: z
      .array(kling4FlashOmniItem)
      .min(1)
      .max(16)
      .describe(
        "One prompt and up to 15 inputs. Reference inputs by their @id."
      ),
    settings: kling4FlashSettings
      .extend({
        aspect_ratio: kling4FixedAspectRatio,
        audio: kling4OmniSettings.shape.audio,
      })
      .optional(),
    options: kling4FlashOptions.optional(),
  })
  .superRefine(validateKling4OmniInputs)
  .refine(
    ({ contents }) =>
      !contents.some((item) => item.type === "element") ||
      contents.some(
        (item) => item.type === "base_video" || item.type === "feature_video"
      ),
    { path: ["contents"], message: "Flash elements require an input video." }
  );
export type NunchuxKling4FlashOmniVideoRequest = z.input<
  typeof NunchuxKling4FlashOmniVideoRequestSchema
>;

export const NunchuxKling4TextToVideoRequestSchema = z.strictObject({
  prompt: kling4Prompt,
  settings: kling4Settings
    .extend({
      aspect_ratio: kling4FixedAspectRatio,
    })
    .optional(),
  options: kling4Options.optional(),
});
export type NunchuxKling4TextToVideoRequest = z.input<
  typeof NunchuxKling4TextToVideoRequestSchema
>;

export const NunchuxKling4FlashTextToVideoRequestSchema = z.strictObject({
  prompt: kling4Prompt,
  settings: kling4FlashSettings
    .extend({ aspect_ratio: kling4FixedAspectRatio })
    .optional(),
  options: kling4FlashOptions.optional(),
});
export type NunchuxKling4FlashTextToVideoRequest = z.input<
  typeof NunchuxKling4FlashTextToVideoRequestSchema
>;

const seedreamImage = z.union([
  z.url({ protocol: /^https$/ }),
  z.string().regex(/^data:image\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/]+={0,2}$/i),
]);

const seedreamCustomSize = z
  .string()
  .regex(/^[1-9]\d*x[1-9]\d*$/)
  .refine((size) => {
    const [width, height] = size.split("x").map(Number);
    const pixels = width! * height!;
    return (
      pixels >= 921_600 &&
      pixels <= 4_624_220 &&
      width! <= 16 * height! &&
      height! <= 16 * width!
    );
  }, "Use 921,600 to 4,624,220 pixels and an aspect ratio between 1:16 and 16:1.");

export const NunchuxSeedream55RequestSchema = z
  .strictObject({
    model: z.literal("dola-seedream-5-5-261028"),
    prompt: z.string().min(1),
    image: z
      .union([seedreamImage, z.array(seedreamImage).min(1).max(10)])
      .optional()
      .describe(
        "Omit for text-to-image. For an edit, send one to ten public HTTPS URLs or base64 image data URIs."
      ),
    size: z
      .union([z.enum(["1K", "1.5K", "2K"]), seedreamCustomSize])
      .optional()
      .describe(
        "Default 2K. Custom WIDTHxHEIGHT accepts 921,600 to 4,624,220 pixels and aspect ratios from 1:16 to 16:1."
      ),
    output_format: z.enum(["png", "jpeg"]).optional().describe("Default png."),
    background: z
      .enum(["auto", "transparent", "opaque"])
      .optional()
      .describe("Default auto. Use PNG for transparency."),
    watermark: z.boolean().optional().describe("Default true."),
    response_format: z.literal("url").optional().describe("Default url."),
    sequential_image_generation: z.literal("disabled").optional(),
    layer_decomposition: z.literal(false).optional(),
  })
  .refine(
    (body) =>
      body.background !== "transparent" || body.output_format !== "jpeg",
    { message: "Transparent backgrounds require PNG.", path: ["output_format"] }
  );
export type NunchuxSeedream55Request = z.input<
  typeof NunchuxSeedream55RequestSchema
>;
