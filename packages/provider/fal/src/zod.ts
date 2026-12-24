import { z } from "zod";

// ---------------------------------------------------------------------------
// Pricing estimate
// ---------------------------------------------------------------------------

export const FalPricingEstimateRequestSchema = z.object({
  estimate_type: z.enum(["historical_api_price", "unit_price"]),
  endpoints: z.record(z.string(), z.unknown()),
});

// ---------------------------------------------------------------------------
// Queue submit
// ---------------------------------------------------------------------------

export const FalQueueSubmitRequestSchema = z.object({
  endpoint_id: z.string(),
  input: z.record(z.string(), z.unknown()),
  webhook: z.string().optional(),
  priority: z.enum(["normal", "low"]).optional(),
  timeout: z.number().optional(),
  no_retry: z.boolean().optional(),
  runner_hint: z.string().optional(),
  store_io: z.string().optional(),
  object_lifecycle_preference: z.string().optional(),
});

// ---------------------------------------------------------------------------
// Logs stream
// ---------------------------------------------------------------------------

export const FalLogsStreamRequestSchema = z.object({
  start: z.string().optional(),
  end: z.string().optional(),
  app_id: z.array(z.string()).optional(),
  revision: z.string().optional(),
  run_source: z
    .enum(["grpc-run", "grpc-register", "gateway", "cron"])
    .optional(),
  traceback: z.boolean().optional(),
  search: z.string().optional(),
  level: z.string().optional(),
  job_id: z.string().optional(),
  request_id: z.string().optional(),
});

// ---------------------------------------------------------------------------
// Files upload URL
// ---------------------------------------------------------------------------

export const FalFilesUploadUrlRequestSchema = z.object({
  file: z.string(),
  url: z.string(),
});

// ---------------------------------------------------------------------------
// Files upload local
// ---------------------------------------------------------------------------

const blobSchema = z.instanceof(Blob);

export const FalFilesUploadLocalRequestSchema = z.object({
  target_path: z.string(),
  file: blobSchema,
  filename: z.string().optional(),
  unzip: z.boolean().optional(),
});

// ---------------------------------------------------------------------------
// Delete payloads
// ---------------------------------------------------------------------------

export const FalDeletePayloadsRequestSchema = z.object({
  request_id: z.string(),
  idempotency_key: z.string().optional(),
});

// ---------------------------------------------------------------------------
// Bytedance Seedance 2.0 / 2.5 shared encoding options
// ---------------------------------------------------------------------------

const SeedanceBitrateModeSchema = z
  .enum(["standard", "high"])
  .describe(
    "Output bitrate mode. 'high' requests a higher-quality, larger-file encode from the model; 'standard' uses the default bitrate."
  );

const SeedanceCodecSchema = z
  .enum(["auto", "H264", "H265"])
  .describe(
    "'auto' retains default video codec behaviour; 'H264' uses H.264; 'H265' uses H.265."
  );

// ---------------------------------------------------------------------------
// Bytedance Seedance 2.0 image-to-video
// ---------------------------------------------------------------------------

export const FalSeedance2p0ImageToVideoRequestSchema = z.object({
  prompt: z.string(),
  image_url: z.string(),
  end_image_url: z.string().nullable().optional(),
  resolution: z.enum(["480p", "720p", "1080p", "4k"]).optional(),
  duration: z
    .enum([
      "auto",
      "4",
      "5",
      "6",
      "7",
      "8",
      "9",
      "10",
      "11",
      "12",
      "13",
      "14",
      "15",
    ])
    .optional(),
  aspect_ratio: z
    .enum(["auto", "21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])
    .optional(),
  generate_audio: z.boolean().optional(),
  bitrate_mode: SeedanceBitrateModeSchema.optional(),
  codec: SeedanceCodecSchema.optional(),
  end_user_id: z.string().nullable().optional(),
});

// ---------------------------------------------------------------------------
// Bytedance Seedance 2.0 text-to-video
// ---------------------------------------------------------------------------

export const FalSeedance2p0TextToVideoRequestSchema = z.object({
  prompt: z.string(),
  resolution: z.enum(["480p", "720p", "1080p", "4k"]).optional(),
  duration: z
    .enum([
      "auto",
      "4",
      "5",
      "6",
      "7",
      "8",
      "9",
      "10",
      "11",
      "12",
      "13",
      "14",
      "15",
    ])
    .optional(),
  aspect_ratio: z
    .enum(["auto", "21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])
    .optional(),
  generate_audio: z.boolean().optional(),
  bitrate_mode: SeedanceBitrateModeSchema.optional(),
  codec: SeedanceCodecSchema.optional(),
  end_user_id: z.string().nullable().optional(),
});

// ---------------------------------------------------------------------------
// Bytedance Seedance 2.0 Fast image-to-video
// ---------------------------------------------------------------------------

export const FalSeedance2p0FastImageToVideoRequestSchema = z.object({
  prompt: z.string(),
  image_url: z.string(),
  end_image_url: z.string().nullable().optional(),
  resolution: z.enum(["480p", "720p"]).optional(),
  duration: z
    .enum([
      "auto",
      "4",
      "5",
      "6",
      "7",
      "8",
      "9",
      "10",
      "11",
      "12",
      "13",
      "14",
      "15",
    ])
    .optional(),
  aspect_ratio: z
    .enum(["auto", "21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])
    .optional(),
  generate_audio: z.boolean().optional(),
  bitrate_mode: SeedanceBitrateModeSchema.optional(),
  codec: SeedanceCodecSchema.optional(),
  end_user_id: z.string().nullable().optional(),
});

// ---------------------------------------------------------------------------
// Bytedance Seedance 2.0 Fast text-to-video
// ---------------------------------------------------------------------------

export const FalSeedance2p0FastTextToVideoRequestSchema = z.object({
  prompt: z.string(),
  resolution: z.enum(["480p", "720p"]).optional(),
  duration: z
    .enum([
      "auto",
      "4",
      "5",
      "6",
      "7",
      "8",
      "9",
      "10",
      "11",
      "12",
      "13",
      "14",
      "15",
    ])
    .optional(),
  aspect_ratio: z
    .enum(["auto", "21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])
    .optional(),
  generate_audio: z.boolean().optional(),
  bitrate_mode: SeedanceBitrateModeSchema.optional(),
  codec: SeedanceCodecSchema.optional(),
  end_user_id: z.string().nullable().optional(),
});

// ---------------------------------------------------------------------------
// Bytedance Seedance 2.0 Mini image-to-video
// ---------------------------------------------------------------------------

// Pinned to the live queue OpenAPI read on 2026-11-11
// (sha256 53f5a77a6aa221f36913231b20e96d01fa1358bea2e9101bb6bf7b0993d189e7). Field order follows x-fal-order-properties.
// The request is 2.0 Fast image-to-video's without bitrate_mode.
// Docs: https://fal.ai/models/bytedance/seedance-2.0/mini/image-to-video/api
export const FalSeedance2p0MiniImageToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .describe(
      "The text prompt describing the desired motion and action for the video."
    ),
  image_url: z
    .string()
    .describe(
      "The URL of the starting frame image to animate. Supported formats: JPEG, PNG, WebP, BMP, TIFF, GIF, HEIC, HEIF. Max 30 MB."
    ),
  end_image_url: z
    .string()
    .nullable()
    .optional()
    .describe(
      "The URL of the image to use as the last frame of the video. When provided, the generated video will transition from the starting image to this ending image. Supported formats: JPEG, PNG, WebP, BMP, TIFF, GIF, HEIC, HEIF. Max 30 MB."
    ),
  resolution: z
    .enum(["480p", "720p"])
    .default("720p")
    .describe(
      "Video resolution - 480p for faster generation, 720p for balance."
    ),
  duration: z
    .enum([
      "auto",
      "4",
      "5",
      "6",
      "7",
      "8",
      "9",
      "10",
      "11",
      "12",
      "13",
      "14",
      "15",
    ])
    .default("auto")
    .describe(
      "Duration of the video in seconds. Supports 4 to 15 seconds, or auto to let the model decide based on the prompt."
    ),
  aspect_ratio: z
    .enum(["auto", "21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])
    .default("auto")
    .describe(
      "The aspect ratio of the generated video. Use 16:9 for landscape, 9:16 for portrait/vertical, 1:1 for square, 21:9 for ultrawide cinematic, or auto to infer from the input image."
    ),
  generate_audio: z
    .boolean()
    .default(true)
    .describe(
      "Whether to generate synchronized audio for the video, including sound effects, ambient sounds, and lip-synced speech. The cost of video generation is the same regardless of whether audio is generated or not."
    ),
  codec: z
    .enum(["auto", "H264", "H265"])
    .default("auto")
    .describe(
      "'auto' retains default video codec behaviour; 'H264' uses H.264; 'H265' uses H.265."
    ),
  end_user_id: z
    .string()
    .nullable()
    .optional()
    .describe("The unique user ID of the end user."),
});
export type FalSeedance2p0MiniImageToVideoRequest = z.input<
  typeof FalSeedance2p0MiniImageToVideoRequestSchema
>;
export type FalSeedance2p0MiniImageToVideoRequestInput =
  FalSeedance2p0MiniImageToVideoRequest;
export type FalSeedance2p0MiniImageToVideoParsedRequest = z.output<
  typeof FalSeedance2p0MiniImageToVideoRequestSchema
>;

// ---------------------------------------------------------------------------
// Bytedance Seedance 2.0 Mini text-to-video
// ---------------------------------------------------------------------------

// Pinned to the live queue OpenAPI read on 2026-11-11
// (sha256 a88349ae5b6c167f4aa46028dbd0b01f10158aebcefda6c7d67aab31198a1358). Field order follows x-fal-order-properties.
// The request is 2.0 Fast text-to-video's without bitrate_mode.
// Docs: https://fal.ai/models/bytedance/seedance-2.0/mini/text-to-video/api
export const FalSeedance2p0MiniTextToVideoRequestSchema = z.object({
  prompt: z.string().describe("The text prompt used to generate the video"),
  resolution: z
    .enum(["480p", "720p"])
    .default("720p")
    .describe(
      "Video resolution - 480p for faster generation, 720p for balance."
    ),
  duration: z
    .enum([
      "auto",
      "4",
      "5",
      "6",
      "7",
      "8",
      "9",
      "10",
      "11",
      "12",
      "13",
      "14",
      "15",
    ])
    .default("auto")
    .describe(
      "Duration of the video in seconds. Supports 4 to 15 seconds, or auto to let the model decide based on the prompt."
    ),
  aspect_ratio: z
    .enum(["auto", "21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])
    .default("auto")
    .describe(
      "The aspect ratio of the generated video. Use 16:9 for landscape, 9:16 for portrait/vertical, 1:1 for square, 21:9 for ultrawide cinematic, or auto to let the model decide."
    ),
  generate_audio: z
    .boolean()
    .default(true)
    .describe(
      "Whether to generate synchronized audio for the video, including sound effects, ambient sounds, and lip-synced speech. The cost of video generation is the same regardless of whether audio is generated or not."
    ),
  codec: z
    .enum(["auto", "H264", "H265"])
    .default("auto")
    .describe(
      "'auto' retains default video codec behaviour; 'H264' uses H.264; 'H265' uses H.265."
    ),
  end_user_id: z
    .string()
    .nullable()
    .optional()
    .describe("The unique user ID of the end user."),
});
export type FalSeedance2p0MiniTextToVideoRequest = z.input<
  typeof FalSeedance2p0MiniTextToVideoRequestSchema
>;
export type FalSeedance2p0MiniTextToVideoRequestInput =
  FalSeedance2p0MiniTextToVideoRequest;
export type FalSeedance2p0MiniTextToVideoParsedRequest = z.output<
  typeof FalSeedance2p0MiniTextToVideoRequestSchema
>;

// ---------------------------------------------------------------------------
// Bytedance Seedance 2.0 reference-to-video
// ---------------------------------------------------------------------------

const Seedance2p0ReferenceDurationSchema = z.enum([
  "auto",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "10",
  "11",
  "12",
  "13",
  "14",
  "15",
]);

const Seedance2p0ReferenceAspectRatioSchema = z.enum([
  "auto",
  "21:9",
  "16:9",
  "4:3",
  "1:1",
  "3:4",
  "9:16",
]);

// The 2.0 reference-to-video field descriptions document two cross-field
// rules: at most 12 files across all modalities, and audio only beside at
// least one image or video. Both schemas restate them, as the US twin does.
interface SeedanceReferenceMedia {
  image_urls?: string[];
  video_urls?: string[];
  audio_urls?: string[];
}

const seedanceReferenceFileCount = (v: SeedanceReferenceMedia) =>
  (v.image_urls?.length ?? 0) +
  (v.video_urls?.length ?? 0) +
  (v.audio_urls?.length ?? 0);

const seedanceAudioHasVisual = (v: SeedanceReferenceMedia) =>
  (v.audio_urls?.length ?? 0) === 0 ||
  (v.image_urls?.length ?? 0) + (v.video_urls?.length ?? 0) > 0;

export const FalSeedance2p0ReferenceToVideoRequestSchema = z
  .object({
    prompt: z.string(),
    image_urls: z.array(z.string()).max(9).optional(),
    video_urls: z.array(z.string()).max(3).optional(),
    audio_urls: z.array(z.string()).max(3).optional(),
    resolution: z.enum(["480p", "720p", "1080p", "4k"]).optional(),
    duration: Seedance2p0ReferenceDurationSchema.optional(),
    aspect_ratio: Seedance2p0ReferenceAspectRatioSchema.optional(),
    generate_audio: z.boolean().optional(),
    bitrate_mode: SeedanceBitrateModeSchema.optional(),
    codec: SeedanceCodecSchema.optional(),
    end_user_id: z.string().nullable().optional(),
  })
  .refine((v) => seedanceReferenceFileCount(v) <= 12, {
    message: "Total files across all modalities must not exceed 12",
  })
  .refine(seedanceAudioHasVisual, {
    message: "Audio references require at least one image or video",
    path: ["audio_urls"],
  });

// ---------------------------------------------------------------------------
// Bytedance Seedance 2.0 Fast reference-to-video
// ---------------------------------------------------------------------------

export const FalSeedance2p0FastReferenceToVideoRequestSchema = z
  .object({
    prompt: z.string(),
    image_urls: z.array(z.string()).max(9).optional(),
    video_urls: z.array(z.string()).max(3).optional(),
    audio_urls: z.array(z.string()).max(3).optional(),
    resolution: z.enum(["480p", "720p"]).optional(),
    duration: Seedance2p0ReferenceDurationSchema.optional(),
    aspect_ratio: Seedance2p0ReferenceAspectRatioSchema.optional(),
    generate_audio: z.boolean().optional(),
    bitrate_mode: SeedanceBitrateModeSchema.optional(),
    codec: SeedanceCodecSchema.optional(),
    end_user_id: z.string().nullable().optional(),
  })
  .refine((v) => seedanceReferenceFileCount(v) <= 12, {
    message: "Total files across all modalities must not exceed 12",
  })
  .refine(seedanceAudioHasVisual, {
    message: "Audio references require at least one image or video",
    path: ["audio_urls"],
  });

// ---------------------------------------------------------------------------
// Bytedance Seedance 2.0 Mini reference-to-video
// ---------------------------------------------------------------------------

// Pinned to the live queue OpenAPI read on 2026-11-11
// (sha256 d74c296efb90bd55ae0f1936bdd22be6097d4e91d70b1da66df81a0533da6965). Field order follows x-fal-order-properties.
// The request is 2.0 Fast reference-to-video's without bitrate_mode, with the
// same two cross-field rules its descriptions document.
// Docs: https://fal.ai/models/bytedance/seedance-2.0/mini/reference-to-video/api
export const FalSeedance2p0MiniReferenceToVideoRequestSchema = z
  .object({
    prompt: z.string().describe("The text prompt used to generate the video."),
    image_urls: z
      .array(z.string())
      .max(9)
      .optional()
      .describe(
        "Reference images to guide video generation. Refer to them in the prompt as @Image1, @Image2, etc. Supported formats: JPEG, PNG, WebP, BMP, TIFF, GIF, HEIC, HEIF. Max 30 MB per image. Up to 9 images. Total files across all modalities must not exceed 12."
      ),
    video_urls: z
      .array(z.string())
      .max(3)
      .optional()
      .describe(
        "Reference videos to guide video generation. Refer to them in the prompt as @Video1, @Video2, etc. Supported formats: MP4, MOV. Up to 3 videos, combined duration must be between 2 and 15 seconds, total size under 50 MB. Each video must be between ~480p (640x640) and ~720p (834x1112) in resolution."
      ),
    audio_urls: z
      .array(z.string())
      .max(3)
      .optional()
      .describe(
        "Reference audio to guide video generation. Refer to them in the prompt as @Audio1, @Audio2, etc. Supported formats: MP3, WAV. Up to 3 files, combined duration must not exceed 15 seconds. Max 15 MB per file. At least one reference image or video is required."
      ),
    resolution: z
      .enum(["480p", "720p"])
      .default("720p")
      .describe(
        "Video resolution - 480p for faster generation, 720p for balance."
      ),
    duration: Seedance2p0ReferenceDurationSchema.default("auto").describe(
      "Duration of the video in seconds. Supports 4 to 15 seconds, or auto to let the model decide based on the prompt."
    ),
    aspect_ratio: Seedance2p0ReferenceAspectRatioSchema.default(
      "auto"
    ).describe(
      "The aspect ratio of the generated video. Use 16:9 for landscape, 9:16 for portrait/vertical, 1:1 for square, 21:9 for ultrawide cinematic, or auto to let the model decide."
    ),
    generate_audio: z
      .boolean()
      .default(true)
      .describe(
        "Whether to generate synchronized audio for the video, including sound effects, ambient sounds, and lip-synced speech. The cost of video generation is the same regardless of whether audio is generated or not."
      ),
    codec: z
      .enum(["auto", "H264", "H265"])
      .default("auto")
      .describe(
        "'auto' retains default video codec behaviour; 'H264' uses H.264; 'H265' uses H.265."
      ),
    end_user_id: z
      .string()
      .nullable()
      .optional()
      .describe("The unique user ID of the end user."),
  })
  .refine((v) => seedanceReferenceFileCount(v) <= 12, {
    message: "Total files across all modalities must not exceed 12",
  })
  .refine(seedanceAudioHasVisual, {
    message: "Audio references require at least one image or video",
    path: ["audio_urls"],
  });
export type FalSeedance2p0MiniReferenceToVideoRequest = z.input<
  typeof FalSeedance2p0MiniReferenceToVideoRequestSchema
>;
export type FalSeedance2p0MiniReferenceToVideoRequestInput =
  FalSeedance2p0MiniReferenceToVideoRequest;
export type FalSeedance2p0MiniReferenceToVideoParsedRequest = z.output<
  typeof FalSeedance2p0MiniReferenceToVideoRequestSchema
>;

// ---------------------------------------------------------------------------
// Bytedance Seedance 2.5 shared vocabularies
// ---------------------------------------------------------------------------

const Seedance2p5ResolutionSchema = z.enum(["480p", "720p", "1080p", "4k"]);

const Seedance2p5DurationSchema = z.enum([
  "auto",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "10",
  "11",
  "12",
  "13",
  "14",
  "15",
  "16",
  "17",
  "18",
  "19",
  "20",
  "21",
  "22",
  "23",
  "24",
  "25",
  "26",
  "27",
  "28",
  "29",
  "30",
]);

const Seedance2p5AspectRatioSchema = z.enum([
  "auto",
  "21:9",
  "16:9",
  "4:3",
  "1:1",
  "3:4",
  "9:16",
]);

// ---------------------------------------------------------------------------
// Bytedance Seedance 2.5 text-to-video
// ---------------------------------------------------------------------------

export const FalSeedance2p5TextToVideoRequestSchema = z.object({
  prompt: z.string(),
  resolution: Seedance2p5ResolutionSchema.optional(),
  draft: z
    .boolean()
    .describe(
      "Generate a draft preview at 480p, overriding resolution. Returns a draft_id for completing the draft at 1080p or 4k within 14 days."
    )
    .optional(),
  duration: Seedance2p5DurationSchema.optional(),
  aspect_ratio: Seedance2p5AspectRatioSchema.optional(),
  generate_audio: z.boolean().optional(),
  bitrate_mode: SeedanceBitrateModeSchema.optional(),
  codec: SeedanceCodecSchema.optional(),
  end_user_id: z.string().nullable().optional(),
});

// ---------------------------------------------------------------------------
// Bytedance Seedance 2.5 image-to-video
// ---------------------------------------------------------------------------

export const FalSeedance2p5ImageToVideoRequestSchema =
  FalSeedance2p5TextToVideoRequestSchema.extend({
    prompt: z.string().nullable().optional(),
    image_url: z.string(),
    end_image_url: z.string().nullable().optional(),
    // The live Input declares aspect_ratio const "auto" ("Always "auto" for
    // image-to-video"): the output follows the input image's aspect.
    aspect_ratio: z.literal("auto").optional(),
  });

// ---------------------------------------------------------------------------
// Bytedance Seedance 2.5 reference-to-video
// ---------------------------------------------------------------------------

// The per-modality caps are documented in the field descriptions; together
// they also bound the documented 50-file total.
export const FalSeedance2p5ReferenceToVideoRequestSchema =
  FalSeedance2p5TextToVideoRequestSchema.extend({
    prompt: z.string().nullable().optional(),
    task: z
      .enum(["auto", "reference", "editing", "extension"])
      .describe(
        "The type of video generation task. Reference uses the supplied media as guidance. Editing modifies a reference video and automatically coerces aspect_ratio and duration to auto. Extension continues a reference video and automatically coerces aspect_ratio to auto. Auto leaves the task type unset so the model decides it from the prompt and references."
      )
      .optional(),
    image_urls: z.array(z.string()).max(30).optional(),
    video_urls: z.array(z.string()).max(10).optional(),
    audio_urls: z.array(z.string()).max(10).optional(),
    seed: z.number().int().nullable().optional(),
  });

// ---------------------------------------------------------------------------
// Lightricks LTX-2.5 image-to-video (pro tier)
// ---------------------------------------------------------------------------

export const FalLtx2p5ImageToVideoProRequestSchema = z.object({
  image_url: z.string(),
  // When set, upstream generates a transition between the start and end
  // frames instead of animating the start frame alone.
  end_image_url: z.string().nullable().optional(),
  prompt: z.string().min(1).max(5000),
  // Output length in seconds, or "auto" to let the model choose. A fixed
  // vocabulary, not a model registry, so it stays a closed union.
  duration: z
    .union([z.literal(6), z.literal(8), z.literal(10), z.literal("auto")])
    .optional(),
  resolution: z.enum(["720p", "1080p"]).optional(),
  // "auto" derives the ratio from the start image.
  aspect_ratio: z.enum(["auto", "16:9", "9:16"]).optional(),
  fps: z.union([z.literal(24), z.literal(25), z.literal(50)]).optional(),
  generate_audio: z.boolean().optional(),
  camera_motion: z
    .enum([
      "dolly_in",
      "dolly_out",
      "dolly_left",
      "dolly_right",
      "jib_up",
      "jib_down",
      "static",
      "focus_shift",
    ])
    .nullable()
    .optional(),
});

// ---------------------------------------------------------------------------
// Lightricks LTX-2.5 image-to-video (fast tier)
// ---------------------------------------------------------------------------

export const FalLtx2p5ImageToVideoFastRequestSchema = z.object({
  image_url: z.string(),
  // When set, upstream generates a transition between the start and end
  // frames instead of animating the start frame alone.
  end_image_url: z.string().nullable().optional(),
  prompt: z.string().min(1).max(5000),
  // Output length in seconds, or "auto" to let the model choose. The fast
  // tier reaches 20s, twice the pro tier's ceiling. A fixed vocabulary, not a
  // model registry, so it stays a closed union.
  duration: z
    .union([
      z.literal(6),
      z.literal(8),
      z.literal(10),
      z.literal(12),
      z.literal(14),
      z.literal(16),
      z.literal(18),
      z.literal(20),
      z.literal("auto"),
    ])
    .optional(),
  // Upstream couples length to resolution and frame rate: 24/25 fps reaches
  // 20s at 720p/1080p, 48/50 fps and the 1440p/2160p tiers cap at 10s. That
  // is a cross-field rule upstream enforces, not a shape this schema encodes.
  resolution: z.enum(["720p", "1080p", "1440p", "2160p"]).optional(),
  // "auto" derives the ratio from the start image.
  aspect_ratio: z.enum(["auto", "16:9", "9:16"]).optional(),
  fps: z
    .union([z.literal(24), z.literal(25), z.literal(48), z.literal(50)])
    .optional(),
  generate_audio: z.boolean().optional(),
  camera_motion: z
    .enum([
      "dolly_in",
      "dolly_out",
      "dolly_left",
      "dolly_right",
      "jib_up",
      "jib_down",
      "static",
      "focus_shift",
    ])
    .nullable()
    .optional(),
});

// ---------------------------------------------------------------------------
// Nano Banana 2 text-to-image
// ---------------------------------------------------------------------------

export const FalNanoBanana2TextToImageRequestSchema = z.object({
  prompt: z.string(),
  num_images: z.number().int().min(1).max(4).optional(),
  seed: z.number().int().optional(),
  aspect_ratio: z
    .enum([
      "auto",
      "21:9",
      "16:9",
      "3:2",
      "4:3",
      "5:4",
      "1:1",
      "4:5",
      "3:4",
      "2:3",
      "9:16",
      "4:1",
      "1:4",
      "8:1",
      "1:8",
    ])
    .optional(),
  output_format: z.enum(["jpeg", "png", "webp"]).optional(),
  safety_tolerance: z.enum(["1", "2", "3", "4", "5", "6"]).optional(),
  sync_mode: z.boolean().optional(),
  resolution: z.enum(["0.5K", "1K", "2K", "4K"]).optional(),
  limit_generations: z.boolean().optional(),
  enable_web_search: z.boolean().optional(),
  thinking_level: z.enum(["minimal", "high"]).optional(),
});

// ---------------------------------------------------------------------------
// Nano Banana 2 edit
// ---------------------------------------------------------------------------

export const FalNanoBanana2EditRequestSchema = z.object({
  prompt: z.string(),
  // Fal documents no `image_urls` cap (no `maxItems`); leave it unbounded.
  // The consumer-reported 14 and an earlier `.max(9)` are uncited.
  // Docs: https://fal.ai/models/fal-ai/nano-banana-2/edit
  image_urls: z.array(z.string()),
  num_images: z.number().int().min(1).max(4).optional(),
  seed: z.number().int().optional(),
  aspect_ratio: z
    .enum([
      "auto",
      "21:9",
      "16:9",
      "3:2",
      "4:3",
      "5:4",
      "1:1",
      "4:5",
      "3:4",
      "2:3",
      "9:16",
      "4:1",
      "1:4",
      "8:1",
      "1:8",
    ])
    .optional(),
  output_format: z.enum(["jpeg", "png", "webp"]).optional(),
  safety_tolerance: z.enum(["1", "2", "3", "4", "5", "6"]).optional(),
  sync_mode: z.boolean().optional(),
  resolution: z.enum(["0.5K", "1K", "2K", "4K"]).optional(),
  limit_generations: z.boolean().optional(),
  enable_web_search: z.boolean().optional(),
  thinking_level: z.enum(["minimal", "high"]).optional(),
});

const FalNanoBanana2LiteAspectRatioSchema = z.enum([
  "auto",
  "21:9",
  "16:9",
  "3:2",
  "4:3",
  "5:4",
  "1:1",
  "4:5",
  "3:4",
  "2:3",
  "9:16",
  "4:1",
  "1:4",
  "8:1",
  "1:8",
]);

const FalNanoBanana2LiteOutputFormatSchema = z.enum(["jpeg", "png", "webp"]);

const FalNanoBanana2LiteSafetyToleranceSchema = z.enum([
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
]);

const FalNanoBanana2LiteThinkingLevelSchema = z.enum(["minimal", "high"]);

// ---------------------------------------------------------------------------
// Nano Banana 2 Lite text-to-image
// ---------------------------------------------------------------------------

export const FalNanoBanana2LiteTextToImageRequestSchema = z.object({
  prompt: z.string(),
  num_images: z.number().int().min(1).max(4).optional(),
  seed: z.number().int().optional(),
  aspect_ratio: FalNanoBanana2LiteAspectRatioSchema.optional(),
  output_format: FalNanoBanana2LiteOutputFormatSchema.optional(),
  safety_tolerance: FalNanoBanana2LiteSafetyToleranceSchema.optional(),
  sync_mode: z.boolean().optional(),
  system_prompt: z.string().optional(),
  limit_generations: z.boolean().optional(),
  thinking_level: FalNanoBanana2LiteThinkingLevelSchema.optional(),
});

// ---------------------------------------------------------------------------
// Nano Banana 2 Lite edit
// ---------------------------------------------------------------------------

export const FalNanoBanana2LiteEditRequestSchema =
  FalNanoBanana2LiteTextToImageRequestSchema.extend({
    image_urls: z.array(z.string()).optional(),
  });

// ---------------------------------------------------------------------------
// Google Virtual Try-On
// ---------------------------------------------------------------------------

export const FalVirtualTryOnRequestSchema = z.object({
  person_image_url: z.string(),
  product_image_url: z.string(),
  // Upstream documents 1..4 inclusive, defaulting to 1 when omitted.
  num_images: z.number().int().min(1).max(4).optional(),
});

// ---------------------------------------------------------------------------
// Topaz Precision Image Upscale (Gigapixel)
// ---------------------------------------------------------------------------

// Topaz versions its Gigapixel precision models on its own cadence — the
// endpoint's own prose still lists five while the schema enum already carries
// six ("High Fidelity V3" landed without the prose catching up) — so the enum
// is unioned with a family alias rather than closed or opened to bare
// `z.string()`. The alias matches Topaz's actual id grammar: title-cased words
// with an optional trailing `V<n>` revision, e.g. "High Fidelity V4".
const FalTopazPrecisionModelAliasSchema = z
  .string()
  .regex(
    /^[A-Z][A-Za-z]*(?: [A-Z][A-Za-z]*)*(?: V\d+)?$/,
    'Expected a listed model or a Topaz precision alias (e.g. "High Fidelity V4")'
  );

export const FalTopazUpscaleImagePrecisionRequestSchema = z.object({
  image_url: z.string().min(1),
  model: z
    .enum([
      "Standard V2",
      "High Fidelity V3",
      "High Fidelity V2",
      "Low Resolution V2",
      "CGI",
      "Text Refine",
    ])
    .or(FalTopazPrecisionModelAliasSchema)
    .optional(),
  // Upstream documents 1..4 inclusive, defaulting to 2 when omitted.
  upscale_factor: z.number().min(1).max(4).optional(),
  crop_to_fill: z.boolean().optional(),
  output_format: z.enum(["jpeg", "png"]).optional(),
  subject_detection: z.enum(["All", "Foreground", "Background"]).optional(),
  face_enhancement: z.boolean().optional(),
  face_enhancement_creativity: z.number().min(0).max(1).optional(),
  face_enhancement_strength: z.number().min(0).max(1).optional(),
  // Upstream types these four as `number | null` with a model-dependent
  // default, so null is an accepted way to ask for the model's own default.
  sharpen: z.number().min(0).max(1).nullable().optional(),
  denoise: z.number().min(0).max(1).nullable().optional(),
  fix_compression: z.number().min(0).max(1).nullable().optional(),
  // Text Refine only; upstream's floor is 0.01, not 0.
  strength: z.number().min(0.01).max(1).nullable().optional(),
});
// Topaz Precision Video Upscale
// ---------------------------------------------------------------------------

// Topaz ships new precision engines and new revisions of existing ones on its
// own cadence — the endpoint's own prose names seven families while the schema
// enum already carries twenty-one concrete ids, and "Proteus Natural" appears
// in neither the prose list nor the older Gigapixel image family — so the enum
// is unioned with a family alias rather than closed or opened to a bare
// `z.string()`. The alias matches Topaz's actual id grammar: title-cased words,
// a literal `&`, and an optional trailing revision number ("Gaia 2",
// "Proteus V3").
const FalTopazPrecisionVideoModelAliasSchema = z
  .string()
  .regex(
    /^[A-Z][A-Za-z]*(?: (?:[A-Z][A-Za-z]*|&))*(?: (?:V\d+|\d+))?$/,
    'Expected a listed model or a Topaz precision alias (e.g. "Proteus V3")'
  );

export const FalTopazUpscaleVideoPrecisionRequestSchema = z.object({
  video_url: z.string(),
  model: z
    .enum([
      "Proteus",
      "Proteus Natural",
      "Iris",
      "Iris Low Quality",
      "Dione DV",
      "Dione TV",
      "Dione Robust",
      "Dione Dehalo",
      "Dione Robust Dehalo",
      "Artemis High Quality",
      "Artemis Medium Quality",
      "Artemis Low Quality",
      "Artemis Strong Halo",
      "Artemis Medium Halo",
      "Artemis Aliasing & Moire",
      "Gaia HQ",
      "Gaia CG",
      "Gaia 2",
      "Rhea",
      "Theia Fine Tune Detail",
      "Theia Fine Tune Fidelity",
    ])
    .or(FalTopazPrecisionVideoModelAliasSchema)
    .optional(),
  // Upstream documents 1..4 inclusive, defaulting to 2 when omitted.
  upscale_factor: z.number().min(1).max(4).optional(),
  // Apollo frame interpolation runs only when this differs from the source FPS.
  target_fps: z.number().int().min(16).max(60).nullable().optional(),
  // Upstream types these enhancement levels as `number | null` with a
  // model-dependent default, so null is an accepted way to ask for the model's
  // own default.
  compression: z.number().min(0).max(1).nullable().optional(),
  noise: z.number().min(0).max(1).nullable().optional(),
  halo: z.number().min(0).max(1).nullable().optional(),
  // Film grain is a 0..0.1 band in 0.01 steps, not the 0..1 of the levels above.
  grain: z.number().min(0).max(0.1).multipleOf(0.01).nullable().optional(),
  recover_detail: z.number().min(0).max(1).nullable().optional(),
  // Output codec toggle; upstream defaults to H265. The field name is
  // upstream's own casing.
  H264_output: z.boolean().optional(),
});
// Meshy-7 image-to-3D
// ---------------------------------------------------------------------------

export const FalMeshyV7ImageTo3dRequestSchema = z.object({
  image_url: z.string(),
  // Mesh generation mode, not a model registry. Upstream's OpenAPI document
  // advertises a third value, "lowpoly", but the endpoint rejects it live:
  // POST /meshy/v7/image-to-3d returns 422 `model_type: lowpoly is not
  // supported for meshy-7` (2026-08-28), so the published enum is wider than
  // the endpoint and only these two are accepted. "smart-topology" routes to
  // Meshy-T2, which caps target_polycount at 15,000 and cannot be combined
  // with ultra_mode.
  model_type: z.enum(["standard", "smart-topology"]).optional(),
  topology: z.enum(["quad", "triangle"]).optional(),
  target_polycount: z.number().int().min(100).max(300000).optional(),
  symmetry_mode: z.enum(["off", "auto", "on"]).optional(),
  should_remesh: z.boolean().optional(),
  should_texture: z.boolean().optional(),
  enable_pbr: z.boolean().optional(),
  // Upstream deprecates is_a_t_pose in favour of pose_mode; the empty string
  // is upstream's own "no specific pose" default.
  is_a_t_pose: z.boolean().optional(),
  pose_mode: z.enum(["a-pose", "t-pose", ""]).optional(),
  // Upstream documents a maximum of 800 characters (re-read 2026-11-27).
  texture_prompt: z.string().max(800).optional(),
  texture_image_url: z.string().optional(),
  enable_rigging: z.boolean().optional(),
  rigging_height_meters: z.number().positive().optional(),
  enable_animation: z.boolean().optional(),
  // Meshy animation preset id. Upstream documents 0..696 inclusive (0 is
  // "Idle") and rejects anything outside that window with a 422.
  animation_action_id: z.number().int().min(0).max(696).optional(),
  enable_safety_checker: z.boolean().optional(),
  ultra_mode: z.boolean().optional(),
});
// Google Gemini Omni Flash (text-to-video with synchronized audio)
// ---------------------------------------------------------------------------

export const FalGeminiOmniFlashRequestSchema = z.object({
  // Upstream caps the prompt at 20,000 characters.
  prompt: z.string().max(20_000),
  // Upstream documents "16:9" and "9:16", defaulting to "16:9" when omitted.
  aspect_ratio: z.enum(["16:9", "9:16"]).optional(),
  // Upstream documents 3..10 inclusive seconds, defaulting to 8 when omitted.
  duration: z.number().int().min(3).max(10).optional(),
});
// Google Gemini Omni Flash edit (video-to-video)
// ---------------------------------------------------------------------------

export const FalGeminiOmniFlashEditRequestSchema = z.object({
  // Upstream caps the prompt at 20,000 characters. Simple instructions work
  // best; voice editing is not supported.
  prompt: z.string().max(20_000),
  // URL of the source video to edit. Required alongside the prompt.
  video_url: z.string(),
});
// Google Gemini Omni Flash image-to-video
// ---------------------------------------------------------------------------

export const FalGeminiOmniFlashImageToVideoRequestSchema = z.object({
  // Upstream caps the prompt at 20,000 characters. Describes how the still
  // image should be animated.
  prompt: z.string().max(20_000),
  // URL of the input image to animate. Required alongside the prompt.
  image_url: z.string(),
  // Upstream default "16:9"; the vocabulary is fixed, so this stays closed.
  aspect_ratio: z.enum(["16:9", "9:16"]).optional(),
  // Seconds of generated video. Upstream default 8, bounded 3..10.
  duration: z.number().int().min(3).max(10).optional(),
});
// Google Gemini Omni Flash reference-to-video
// ---------------------------------------------------------------------------

export const FalGeminiOmniFlashReferenceToVideoRequestSchema = z.object({
  // Upstream caps the prompt at 20,000 characters. Reference images can be
  // bound to roles inline with `<IMAGE_REF_0>`-style tags, 0-based.
  prompt: z.string().max(20_000),
  // Reference images to incorporate into the video. Upstream requires at
  // least one and accepts at most ten.
  image_urls: z.array(z.string()).min(1).max(10),
  // Upstream default "16:9"; the vocabulary is fixed, so this stays closed.
  aspect_ratio: z.enum(["16:9", "9:16"]).optional(),
  // Seconds of generated video. Upstream default 8, bounded 3..10.
  duration: z.number().int().min(3).max(10).optional(),
});

// ---------------------------------------------------------------------------
// Nano Banana text-to-image
// ---------------------------------------------------------------------------

export const FalNanoBananaTextToImageRequestSchema = z.object({
  prompt: z.string().min(3).max(50000),
  num_images: z.number().int().min(1).max(4).optional(),
  aspect_ratio: z
    .enum([
      "21:9",
      "16:9",
      "3:2",
      "4:3",
      "5:4",
      "1:1",
      "4:5",
      "3:4",
      "2:3",
      "9:16",
    ])
    .optional(),
  output_format: z.enum(["jpeg", "png", "webp"]).optional(),
  safety_tolerance: z.enum(["1", "2", "3", "4", "5", "6"]).optional(),
  seed: z.number().int().optional(),
  sync_mode: z.boolean().optional(),
  limit_generations: z.boolean().optional(),
});

// ---------------------------------------------------------------------------
// Nano Banana edit
// ---------------------------------------------------------------------------

export const FalNanoBananaEditRequestSchema = z.object({
  prompt: z.string().min(3).max(50000),
  image_urls: z.array(z.string()),
  num_images: z.number().int().min(1).max(4).optional(),
  aspect_ratio: z
    .enum([
      "auto",
      "21:9",
      "16:9",
      "3:2",
      "4:3",
      "5:4",
      "1:1",
      "4:5",
      "3:4",
      "2:3",
      "9:16",
    ])
    .optional(),
  output_format: z.enum(["jpeg", "png", "webp"]).optional(),
  safety_tolerance: z.enum(["1", "2", "3", "4", "5", "6"]).optional(),
  seed: z.number().int().optional(),
  sync_mode: z.boolean().optional(),
  limit_generations: z.boolean().optional(),
});

// ---------------------------------------------------------------------------
// GPT Image 1.5 text-to-image
// ---------------------------------------------------------------------------

export const FalGptImage1p5RequestSchema = z.object({
  prompt: z.string().min(2).max(32000),
  image_size: z.enum(["1024x1024", "1536x1024", "1024x1536"]).optional(),
  num_images: z.number().int().min(1).max(4).optional(),
  background: z.enum(["auto", "transparent", "opaque"]).optional(),
  output_format: z.enum(["jpeg", "png", "webp"]).optional(),
  quality: z.enum(["low", "medium", "high"]).optional(),
  sync_mode: z.boolean().optional(),
});

// ---------------------------------------------------------------------------
// GPT Image 1.5 edit
// ---------------------------------------------------------------------------

export const FalGptImage1p5EditRequestSchema = z.object({
  prompt: z.string().min(2).max(32000),
  image_urls: z.array(z.string()),
  image_size: z
    .enum(["auto", "1024x1024", "1536x1024", "1024x1536"])
    .optional(),
  background: z.enum(["auto", "transparent", "opaque"]).optional(),
  quality: z.enum(["low", "medium", "high"]).optional(),
  num_images: z.number().int().min(1).max(4).optional(),
  input_fidelity: z.enum(["low", "high"]).optional(),
  output_format: z.enum(["jpeg", "png", "webp"]).optional(),
  sync_mode: z.boolean().optional(),
  mask_image_url: z.string().optional(),
});

// ---------------------------------------------------------------------------
// Qwen Image text-to-image
// ---------------------------------------------------------------------------

export const FalQwenImageRequestSchema = z.object({
  prompt: z.string(),
  image_size: z
    .union([
      z.enum([
        "square_hd",
        "square",
        "portrait_4_3",
        "portrait_16_9",
        "landscape_4_3",
        "landscape_16_9",
      ]),
      z.object({ width: z.number(), height: z.number() }),
    ])
    .optional(),
  num_inference_steps: z.number().int().min(2).max(250).optional(),
  seed: z.number().int().optional(),
  guidance_scale: z.number().min(0).max(20).optional(),
  num_images: z.number().int().min(1).max(4).optional(),
  output_format: z.enum(["jpeg", "png"]).optional(),
  negative_prompt: z.string().optional(),
  acceleration: z.enum(["none", "regular", "high"]).optional(),
  sync_mode: z.boolean().optional(),
  enable_safety_checker: z.boolean().optional(),
  use_turbo: z.boolean().optional(),
});

// ---------------------------------------------------------------------------
// Qwen Image edit
// ---------------------------------------------------------------------------

export const FalQwenImageEditRequestSchema = z.object({
  prompt: z.string(),
  image_url: z.string(),
  num_images: z.number().int().min(1).max(4).optional(),
  num_inference_steps: z.number().int().min(2).max(50).optional(),
  guidance_scale: z.number().min(0).max(20).optional(),
  seed: z.number().int().optional(),
  negative_prompt: z.string().optional(),
  image_size: z
    .union([
      z.enum([
        "square_hd",
        "square",
        "portrait_4_3",
        "portrait_16_9",
        "landscape_4_3",
        "landscape_16_9",
      ]),
      z.object({ width: z.number(), height: z.number() }),
    ])
    .optional(),
  output_format: z.enum(["jpeg", "png"]).optional(),
  enable_safety_checker: z.boolean().optional(),
  acceleration: z.enum(["none", "regular", "high"]).optional(),
  sync_mode: z.boolean().optional(),
});

// ---------------------------------------------------------------------------
// Nano Banana Pro text-to-image
// ---------------------------------------------------------------------------

export const FalNanoBananaProTextToImageRequestSchema = z.object({
  prompt: z.string(),
  num_images: z.number().int().min(1).max(4).optional(),
  seed: z.number().int().optional(),
  aspect_ratio: z
    .enum([
      "auto",
      "21:9",
      "16:9",
      "3:2",
      "4:3",
      "5:4",
      "1:1",
      "4:5",
      "3:4",
      "2:3",
      "9:16",
      "4:1",
      "1:4",
      "8:1",
      "1:8",
    ])
    .optional(),
  output_format: z.enum(["jpeg", "png", "webp"]).optional(),
  safety_tolerance: z.enum(["1", "2", "3", "4", "5", "6"]).optional(),
  sync_mode: z.boolean().optional(),
  resolution: z.enum(["1K", "2K", "4K"]).optional(),
  limit_generations: z.boolean().optional(),
  enable_web_search: z.boolean().optional(),
});

// ---------------------------------------------------------------------------
// Nano Banana Pro edit
// ---------------------------------------------------------------------------

export const FalNanoBananaProEditRequestSchema = z.object({
  prompt: z.string(),
  // Fal documents no `image_urls` cap (no `maxItems`); leave it unbounded.
  // The consumer-reported 14 and an earlier `.max(9)` are uncited.
  // Docs: https://fal.ai/models/fal-ai/nano-banana-pro/edit
  image_urls: z.array(z.string()),
  num_images: z.number().int().min(1).max(4).optional(),
  seed: z.number().int().optional(),
  aspect_ratio: z
    .enum([
      "auto",
      "21:9",
      "16:9",
      "3:2",
      "4:3",
      "5:4",
      "1:1",
      "4:5",
      "3:4",
      "2:3",
      "9:16",
      "4:1",
      "1:4",
      "8:1",
      "1:8",
    ])
    .optional(),
  output_format: z.enum(["jpeg", "png", "webp"]).optional(),
  safety_tolerance: z.enum(["1", "2", "3", "4", "5", "6"]).optional(),
  sync_mode: z.boolean().optional(),
  resolution: z.enum(["1K", "2K", "4K"]).optional(),
  limit_generations: z.boolean().optional(),
  enable_web_search: z.boolean().optional(),
});

// ---------------------------------------------------------------------------
// Bytedance Seedream v5 Lite (shared image_size)
// ---------------------------------------------------------------------------

// Fal documents `auto_4K` as an `image_size` preset (not a standalone boolean)
// on both Seedream 5 Lite surfaces.
// Docs: https://fal.ai/models/fal-ai/bytedance/seedream/v5/lite/edit
const FalSeedreamV5LiteImageSizeSchema = z.union([
  z.enum([
    "square_hd",
    "square",
    "portrait_4_3",
    "portrait_16_9",
    "landscape_4_3",
    "landscape_16_9",
    "auto_2K",
    "auto_3K",
    "auto_4K",
  ]),
  z.object({ width: z.number(), height: z.number() }),
]);

// ---------------------------------------------------------------------------
// Bytedance Seedream v5 Lite edit
// ---------------------------------------------------------------------------

export const FalSeedreamV5LiteEditRequestSchema = z.object({
  prompt: z.string(),
  image_urls: z.array(z.string()).min(1).max(10),
  // `auto_4K` is an `image_size` preset, not a boolean; see
  // FalSeedreamV5LiteImageSizeSchema above. `return_byteplus_urls` is
  // documented only on the text-to-image surface, so it is absent here.
  // Docs: https://fal.ai/models/fal-ai/bytedance/seedream/v5/lite/edit
  image_size: FalSeedreamV5LiteImageSizeSchema.optional(),
  // Fal documents `num_images` as an integer in [1, 6] and `max_images`
  // (images per generation in sequential mode) as an integer in [1, 15]
  // (queue OpenAPI re-read 2026-11-27). Above 1, `max_images` turns
  // sequential generation on, and input references plus outputs per
  // generation cannot exceed 15.
  // Docs: https://fal.ai/models/fal-ai/bytedance/seedream/v5/lite/edit
  num_images: z.number().int().min(1).max(6).optional(),
  max_images: z.number().int().min(1).max(15).optional(),
  sync_mode: z.boolean().optional(),
  enable_safety_checker: z.boolean().optional(),
});

// ---------------------------------------------------------------------------
// Bytedance Seedream v5 Lite text-to-image
// ---------------------------------------------------------------------------

export const FalSeedreamV5LiteTextToImageRequestSchema = z.object({
  prompt: z.string(),
  // `auto_4K` is an `image_size` preset, not a standalone boolean; see
  // FalSeedreamV5LiteImageSizeSchema above.
  // Docs: https://fal.ai/models/fal-ai/bytedance/seedream/v5/lite/text-to-image
  image_size: FalSeedreamV5LiteImageSizeSchema.optional(),
  // Fal documents `return_byteplus_urls` (boolean, default false), on the
  // text-to-image surface only.
  // Docs: https://fal.ai/models/fal-ai/bytedance/seedream/v5/lite/text-to-image
  return_byteplus_urls: z.boolean().optional(),
  // Fal documents `num_images` as an integer in [1, 6] and `max_images`
  // (images per generation in sequential mode) as an integer in [1, 15]
  // (queue OpenAPI re-read 2026-11-27). Above 1, `max_images` turns
  // sequential generation on, and input references plus outputs per
  // generation cannot exceed 15.
  // Docs: https://fal.ai/models/fal-ai/bytedance/seedream/v5/lite/text-to-image
  num_images: z.number().int().min(1).max(6).optional(),
  max_images: z.number().int().min(1).max(15).optional(),
  sync_mode: z.boolean().optional(),
  enable_safety_checker: z.boolean().optional(),
});

// ---------------------------------------------------------------------------
// Bytedance Seedream v5 Pro layerize
// ---------------------------------------------------------------------------

// Decomposes one image into a base image plus independently editable layers.
// `image_url` is the only required field; everything else is optional with an
// upstream default. Docs:
// https://fal.ai/models/bytedance/seedream/v5/pro/layerize/api
export const FalSeedreamV5ProLayerizeRequestSchema = z.object({
  // Upstream constrains the source image to 512x512..6000x6000 total pixels,
  // an aspect ratio within [1/16, 16], and 30 MB. Those are upstream capacity
  // rules over the fetched bytes, not request shape, so they are not encoded.
  image_url: z.string(),
  // Optional instructions naming which elements to separate; the default empty
  // string lets the model pick the major elements. Normalized
  // `<bbox>left top right bottom</bbox>` tags target precise coordinates.
  prompt: z.string().optional(),
  // Resolution tier for the base image and every layer. A fixed vocabulary
  // rather than a model registry, so it stays a closed enum.
  image_size: z.enum(["auto", "auto_1K", "auto_1.5K", "auto_2K"]).optional(),
  // Prompt optimization mode: `standard` favours image quality, `fast` cuts
  // generation time. Also a closed vocabulary.
  enhance_prompt_mode: z.enum(["standard", "fast"]).optional(),
  sync_mode: z.boolean().optional(),
  // Upstream notes that disabling the safety checker requires account
  // authorization; unauthorized requests are checked regardless.
  enable_safety_checker: z.boolean().optional(),
});
// Bytedance Seedream v5 Pro text-to-image
// Bytedance Seedream v5 Pro (shared image_size)
// ---------------------------------------------------------------------------

// The Pro surface offers `auto_1K`/`auto_1.5K`/`auto_2K` where the Lite
// surface offers `auto_2K`/`auto_3K`/`auto_4K`, so it carries its own union
// rather than reusing FalSeedreamV5LiteImageSizeSchema. Both Pro ids list
// `auto_1.5K` (queue OpenAPI re-read 2026-11-27).
// Docs: https://fal.ai/models/bytedance/seedream/v5/pro/text-to-image/api
// Docs: https://fal.ai/models/bytedance/seedream/v5/pro/edit/api
const FalSeedreamV5ProImageSizeSchema = z.union([
  z.enum([
    "square_hd",
    "square",
    "portrait_4_3",
    "portrait_16_9",
    "landscape_4_3",
    "landscape_16_9",
    "auto_1K",
    "auto_1.5K",
    "auto_2K",
  ]),
  z.object({ width: z.number(), height: z.number() }),
]);

export const FalSeedreamV5ProTextToImageRequestSchema = z.object({
  prompt: z.string(),
  // Upstream constrains the generated image to a total area between
  // 1024x1024 and 2048x2048 pixels and an aspect ratio within [1/16, 16].
  // Those are upstream capacity rules over the produced image, not request
  // shape, so they are not encoded here. Defaults to `auto_2K`.
  image_size: FalSeedreamV5ProImageSizeSchema.optional(),
  // Fal documents `num_images` as an integer in [1, 6] — separate model
  // generations run with the prompt. Unlike the Lite surface, Pro has no
  // `max_images` companion field.
  num_images: z.number().int().min(1).max(6).optional(),
  // File format of the generated image. A fixed vocabulary rather than a
  // model registry, so it stays a closed enum.
  output_format: z.enum(["jpeg", "png"]).optional(),
  sync_mode: z.boolean().optional(),
  // Upstream notes that disabling the safety checker requires account
  // authorization; unauthorized requests are checked regardless.
  enable_safety_checker: z.boolean().optional(),
});
// ---------------------------------------------------------------------------
// Bytedance Seedream v5 Pro edit
// ---------------------------------------------------------------------------

export const FalSeedreamV5ProEditRequestSchema = z.object({
  prompt: z.string(),
  // Fal documents the reference-image list as "up to 10 images ... if more are
  // sent, only the last 10 are used". Upstream truncates rather than rejecting,
  // so the cap is not encoded; the list is required and must be non-empty.
  // Docs: https://fal.ai/models/bytedance/seedream/v5/pro/edit/api
  image_urls: z.array(z.string()).min(1),
  // Upstream constrains the generated image to a total area between
  // 1024x1024 and 2048x2048 pixels and an aspect ratio within [1/16, 16].
  // Those are upstream capacity rules over the produced image, not request
  // shape, so they are not encoded here. Defaults to `auto_2K`.
  image_size: FalSeedreamV5ProImageSizeSchema.optional(),
  // Fal documents `num_images` as an integer in [1, 6] — separate model
  // generations run with the prompt. Unlike the Lite surface, Pro has no
  // `max_images` companion field.
  num_images: z.number().int().min(1).max(6).optional(),
  // File format of the generated image. A fixed vocabulary rather than a
  // model registry, so it stays a closed enum.
  output_format: z.enum(["jpeg", "png"]).optional(),
  sync_mode: z.boolean().optional(),
  // Upstream notes that disabling the safety checker requires account
  // authorization; unauthorized requests are checked regardless.
  enable_safety_checker: z.boolean().optional(),
});

// ---------------------------------------------------------------------------
// Bytedance Seedream 5.5 edit
// ---------------------------------------------------------------------------

// Queue OpenAPI re-read 2026-11-20
// (sha256 717a8bfaa7293167665dcaeb6bc9d35ab4b16793fc45402fa7626c6dfc19e3c6).
// The route was not probed: a rejected body can still be billed.
// Docs: https://fal.ai/models/bytedance/seedream/v5.5/edit/api
const FalSeedreamV55ImageSizeSchema = z.union([
  z.enum([
    "square_hd",
    "square",
    "portrait_4_3",
    "portrait_16_9",
    "landscape_4_3",
    "landscape_16_9",
    "auto_1K",
    "auto_1.5K",
    "auto_2K",
  ]),
  z.object({
    width: z
      .number()
      .int()
      .min(1)
      .max(14142)
      .describe("The width of the generated image."),
    height: z
      .number()
      .int()
      .min(1)
      .max(14142)
      .describe("The height of the generated image."),
  }),
]);

export const FalSeedreamV55EditRequestSchema = z.object({
  prompt: z.string().describe("The text prompt used to edit the image."),
  image_size: FalSeedreamV55ImageSizeSchema.default("auto_2K").describe(
    "The size of the generated image. Total pixels must be between 921600 and 4624220, with aspect ratio between 1/16 and 16."
  ),
  num_images: z
    .number()
    .int()
    .min(1)
    .max(6)
    .default(1)
    .describe("Number of separate model generations to run with the prompt."),
  output_format: z
    .enum(["jpeg", "png"])
    .default("png")
    .describe("The file format of the generated image."),
  watermark: z
    .boolean()
    .default(false)
    .describe("Whether to add the provider's visible watermark."),
  sync_mode: z
    .boolean()
    .default(false)
    .describe(
      "If `True`, the media will be returned as a data URI and the output data won't be available in the request history."
    ),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe(
      "If set to true, the safety checker will be enabled. Disabling it requires account authorization; unauthorized requests are always checked."
    ),
  background: z
    .enum(["auto", "opaque", "transparent"])
    .default("auto")
    .describe(
      "`auto` lets the model choose from the prompt and output format. `transparent` returns an RGBA image and requires `output_format=png`."
    ),
  // Upstream keeps at most the last 10 images and does not reject a longer
  // list, so the cap is not encoded. The list is required and non-empty.
  image_urls: z
    .array(z.string())
    .min(1)
    .describe(
      "List of URLs of input reference images. Up to 10 images are supported; if more are sent, only the last 10 are used."
    ),
});

// Docs: https://fal.ai/models/bytedance/seedream/v5.5/layerize/api
export const FalSeedreamV55LayerizeRequestSchema = z.object({
  image_url: z
    .string()
    .describe(
      "Source image URL. The source must have 512×512 to 6000×6000 total pixels, an aspect ratio between 1/16 and 16, and be at most 30 MB."
    ),
  prompt: z
    .string()
    .default("")
    .describe("Elements to separate. An empty prompt lets the model choose."),
  image_size: z
    .enum(["auto", "auto_1K", "auto_1.5K", "auto_2K"])
    .default("auto")
    .describe(
      "Resolution of the base image and its layers. Auto adapts to the source."
    ),
  max_images: z
    .number()
    .int()
    .min(2)
    .max(100)
    .default(30)
    .describe(
      "Maximum output count including the base image. Above 30, output is always returned as URLs."
    ),
  output_format: z
    .enum(["jpeg", "png"])
    .default("png")
    .describe("Format of the base image. Separated layers use PNG."),
  enable_text_recognition: z
    .boolean()
    .default(false)
    .describe("Return formatted OCR for text layers."),
  sync_mode: FalSeedreamV55EditRequestSchema.shape.sync_mode,
  watermark: FalSeedreamV55EditRequestSchema.shape.watermark,
  enable_safety_checker:
    FalSeedreamV55EditRequestSchema.shape.enable_safety_checker,
});

// Docs: https://fal.ai/models/bytedance/seedream/v5.5/text-to-image/api
const [seedreamV55Presets, seedreamV55Dimensions] =
  FalSeedreamV55ImageSizeSchema.options;
const seedreamV55TextToImageSize = z.union([
  seedreamV55Presets,
  z
    .object({
      width: seedreamV55Dimensions.shape.width.default(512),
      height: seedreamV55Dimensions.shape.height.default(512),
    })
    .refine(({ width, height }) => {
      const area = width * height;
      return (
        area >= 921600 &&
        area <= 8294400 &&
        width <= 16 * height &&
        height <= 16 * width
      );
    }, "Custom sizes require 921600 to 8294400 pixels and an aspect ratio between 1/16 and 16."),
]);

export const FalSeedreamV55TextToImageRequestSchema =
  FalSeedreamV55EditRequestSchema.omit({ image_urls: true })
    .extend({
      prompt: z
        .string()
        .describe("The text prompt used to generate the image."),
      image_size: seedreamV55TextToImageSize
        .default("auto_2K")
        .describe(
          "The size of the generated image. Total pixels must be between 921600 and 8294400, with aspect ratio between 1/16 and 16."
        ),
    })
    .refine(
      (p) => p.background !== "transparent" || p.output_format === "png",
      {
        path: ["output_format"],
        message: "Transparent backgrounds require PNG output.",
      }
    );

// ---------------------------------------------------------------------------
// Bytedance Seed Speech TTS v2
// ---------------------------------------------------------------------------

const FalSeedSpeechTtsV2VoiceSchema = z.enum([
  "vivi_mixed_en_zh_ja_es_id",
  "mindy_en_es_id_pt_zh",
  "stokie_en",
  "dacey_en",
  "tim_en",
  "kian_en_zh",
  "cedric_en_zh",
  "sophie_en_zh",
  "jean_en_zh",
  "magnus_en_zh",
  "mabel_en_zh",
  "nadia_en_zh",
  "opal_en_zh",
  "pearl_en_zh",
  "quentin_en_zh",
  "vienna_mixed_en_zh",
  "alina_mixed_en_zh",
  "corinne_mixed_en_zh",
  "esther_mixed_en_zh",
  "freya_mixed_en_zh",
  "gigi_mixed_en_zh",
  "holly_mixed_en_zh",
  "lyla_mixed_en_zh",
  "daisy_mixed_en_zh",
  "tracy_es_zh",
  "jess_ja_es_id_pt_en_zh",
  "pinky_es_ko_mixed_en_zh",
  "sweety_ja_es",
  "sandy_es_mixed_en_zh",
  "sven_de",
  "minimi_ja",
  "usseau_fr",
  "felipe_es",
  "han_id",
  "martins_pt",
  "enzo_it",
  "shane_ko",
  "bonnie_zh",
  "felix_zh",
  "celeste_zh",
  "monkey_king_zh",
]);

const FalSeedSpeechTtsV2LanguageSchema = z.enum([
  "zh",
  "en",
  "ja",
  "es-mx",
  "id",
  "pt-br",
  "ko",
  "it",
  "de",
  "fr",
]);

export const FalSeedSpeechTtsV2RequestSchema = z.object({
  text: z.string().max(5000),
  voice: FalSeedSpeechTtsV2VoiceSchema.optional(),
  output_format: z.enum(["mp3", "opus"]).optional(),
  sample_rate: z
    .union([
      z.literal(8000),
      z.literal(16000),
      z.literal(22050),
      z.literal(24000),
      z.literal(32000),
      z.literal(44100),
      z.literal(48000),
    ])
    .optional(),
  speed: z.number().min(0.5).max(2).optional(),
  volume: z.number().min(0.5).max(2).optional(),
  pitch: z.number().int().min(-12).max(12).optional(),
  language: FalSeedSpeechTtsV2LanguageSchema.nullable().optional(),
  voice_instruction: z.string().nullable().optional(),
});

// ---------------------------------------------------------------------------
// MiniMax Music 3
// ---------------------------------------------------------------------------

// Bounds are upstream's own, read on 2026-08-28 from
// https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=minimax/music-3.
// `prompt` and `lyrics` are the only required fields; the rest are closed
// numeric ranges. No field names a model, so the open-enum rule does not apply.
export const FalMinimaxMusic3RequestSchema = z.object({
  prompt: z.string(),
  lyrics: z.string(),
  // Upper bound on the generated audio length in seconds. The model may stop
  // earlier and reports the length it actually produced in the response.
  duration: z.number().min(1).max(300).optional(),
  seed: z.number().int().nullable().optional(),
  // Flow-matching Euler steps per 8-second denoising chunk.
  num_inference_steps: z.number().int().min(1).max(100).optional(),
  guidance_scale: z.number().min(0).max(20).optional(),
});

// ---------------------------------------------------------------------------
// Alibaba Qwen Image 3 text-to-image
// ---------------------------------------------------------------------------

// Fal publishes a total-pixel range of 512x512 through 2048x2048 and a
// per-dimension maximum of 14142. It publishes no per-dimension minimum, so a
// [512, 2048] rule would reject the docs page's own { width: 1280, height: 720 }
// example.
// Docs: https://fal.ai/models/alibaba/qwen-image-3/text-to-image/api
const FalAlibabaQwenImage3ImageSizeSchema = z.union([
  z.enum([
    "square_hd",
    "square",
    "portrait_4_3",
    "portrait_16_9",
    "landscape_4_3",
    "landscape_16_9",
  ]),
  z
    .object({
      width: z.number().int().positive().max(14142),
      height: z.number().int().positive().max(14142),
    })
    .refine(
      (value) =>
        value.width * value.height >= 512 * 512 &&
        value.width * value.height <= 2048 * 2048,
      {
        message:
          "alibaba/qwen-image-3/text-to-image image_size total pixels must be between 512x512 and 2048x2048",
        path: ["width"],
      }
    ),
]);

export const FalAlibabaQwenImage3TextToImageRequestSchema = z.object({
  // Supports Chinese and English; max 5000 characters.
  prompt: z.string().min(1).max(5000),
  // Upstream default "".
  negative_prompt: z.string().max(500).optional(),
  // Upstream default square_hd.
  image_size: FalAlibabaQwenImage3ImageSizeSchema.optional(),
  // Upstream default true.
  enable_prompt_expansion: z.boolean().optional(),
  seed: z.number().int().min(0).max(2147483647).optional(),
  // Upstream default true. Disabling requires account authorization;
  // unauthorized requests are checked anyway.
  enable_safety_checker: z.boolean().optional(),
  sync_mode: z.boolean().optional(),
  // Upstream default 1; published range 1-6.
  num_images: z.number().int().min(1).max(6).optional(),
  // Upstream default "png".
  output_format: z.enum(["jpeg", "png", "webp"]).optional(),
});

// ---------------------------------------------------------------------------
// Alibaba Qwen Image 3 edit
// ---------------------------------------------------------------------------

// Same image_size vocabulary and total-pixel rule as text-to-image; only the
// error message names this endpoint.
// Docs: https://fal.ai/models/alibaba/qwen-image-3/edit/api
const FalAlibabaQwenImage3EditImageSizeSchema = z.union([
  z.enum([
    "square_hd",
    "square",
    "portrait_4_3",
    "portrait_16_9",
    "landscape_4_3",
    "landscape_16_9",
  ]),
  z
    .object({
      width: z.number().int().positive().max(14142),
      height: z.number().int().positive().max(14142),
    })
    .refine(
      (value) =>
        value.width * value.height >= 512 * 512 &&
        value.width * value.height <= 2048 * 2048,
      {
        message:
          "alibaba/qwen-image-3/edit image_size total pixels must be between 512x512 and 2048x2048",
        path: ["width"],
      }
    ),
]);

export const FalAlibabaQwenImage3EditRequestSchema = z.object({
  // Supports Chinese and English; max 5000 characters. Reference the inputs
  // positionally as "image 1", "image 2", "image 3".
  prompt: z.string().min(1).max(5000),
  // 1-3 reference images, 384-2048px per dimension, 10MB each, JPEG/PNG
  // (no alpha)/WEBP. Order is meaningful.
  image_urls: z.array(z.string()).min(1).max(3),
  // Upstream default "".
  negative_prompt: z.string().max(500).nullable().optional(),
  // Upstream default square_hd.
  image_size: FalAlibabaQwenImage3EditImageSizeSchema.nullable().optional(),
  // Upstream default true.
  enable_prompt_expansion: z.boolean().optional(),
  seed: z.number().int().nullable().optional(),
  // Upstream default true. Disabling requires account authorization;
  // unauthorized requests are checked anyway.
  enable_safety_checker: z.boolean().optional(),
  sync_mode: z.boolean().optional(),
  // Upstream default 1; published range 1-6.
  num_images: z.number().int().min(1).max(6).optional(),
  // Upstream default "png".
  output_format: z.enum(["jpeg", "png", "webp"]).optional(),
});

// ---------------------------------------------------------------------------
// Alibaba Wan 3.0 shared vocabularies
// ---------------------------------------------------------------------------

// The base `alibaba/wan-3.0/*` and premium `alibaba/wan-3.0-prime/*` families
// publish byte-identical request schemas per operation. Their cards differ:
// base is $0.05/$0.10/$0.20 and prime is $0.068/$0.14/$0.28 per output
// second at 480p/720p/1080p (read 2026-10-29). Each operation therefore
// defines one schema that both endpoint ids reuse, the same way
// `fal-ai/wan/v2.7/pro/*` reuses its non-pro schemas.
// Docs: https://fal.ai/models/alibaba/wan-3.0/text-to-video/api

const FalWan3p0PromptSchema = z.string().max(20_000);
const FalWan3p0ResolutionSchema = z.enum(["480p", "720p", "1080p"]);

const FalWan3p0AspectRatioSchema = z.enum([
  "adaptive",
  "16:9",
  "4:3",
  "1:1",
  "3:4",
  "9:16",
]);

// Upstream default 5, published range 2-30. An explicit null selects "smart
// duration", where the model picks the length from the prompt and reference
// media, so null is a meaningful value rather than an omission.
const FalWan3p0DurationSchema = z
  .number()
  .int()
  .min(2)
  .max(30)
  .nullable()
  .optional();

const FalWan3p0SeedSchema = z
  .number()
  .int()
  .min(0)
  .max(2147483647)
  .nullable()
  .optional();

// Shared across all three Wan 3.0 operations. Upstream defaults: resolution
// 1080p, aspect_ratio adaptive, audio true, enable_prompt_expansion true,
// enable_thinking false, enable_safety_checker true.
const falWan3p0CommonFields = {
  resolution: FalWan3p0ResolutionSchema.optional(),
  aspect_ratio: FalWan3p0AspectRatioSchema.optional(),
  duration: FalWan3p0DurationSchema,
  audio: z.boolean().optional(),
  enable_prompt_expansion: z.boolean().optional(),
  enable_thinking: z.boolean().optional(),
  seed: FalWan3p0SeedSchema,
  // Disabling requires account authorization; unauthorized requests are
  // checked anyway.
  enable_safety_checker: z.boolean().optional(),
};

// ---------------------------------------------------------------------------
// Alibaba Wan 3.0 text-to-video
// ---------------------------------------------------------------------------

export const FalWan3p0TextToVideoRequestSchema = z.object({
  prompt: FalWan3p0PromptSchema.min(1),
  ...falWan3p0CommonFields,
});

// ---------------------------------------------------------------------------
// Alibaba Wan 3.0 image-to-video
// ---------------------------------------------------------------------------

export const FalWan3p0ImageToVideoRequestSchema = z.object({
  // Optional here — the start frame alone is a complete request.
  prompt: FalWan3p0PromptSchema.nullable().optional(),
  start_image_url: z.string().url(),
  end_image_url: z.string().url().nullable().optional(),
  ...falWan3p0CommonFields,
});

// ---------------------------------------------------------------------------
// Alibaba Wan 3.0 reference-to-video
// ---------------------------------------------------------------------------

// Upstream marks every field optional, but a reference-to-video call with no
// reference media and no prompt has nothing to work from. Requiring at least
// one grounding input mirrors the `wan/v2.7/reference-to-video` refinement.
export const FalWan3p0ReferenceToVideoRequestSchema = z
  .object({
    prompt: FalWan3p0PromptSchema.nullable().optional(),
    reference_image_urls: z.array(z.string().url()).max(10).optional(),
    // Up to 5 clips totaling at most 15 seconds, each at least 16 fps.
    reference_video_urls: z.array(z.string().url()).max(5).optional(),
    // Up to 5 clips totaling at most 15 seconds.
    reference_audio_urls: z.array(z.string().url()).max(5).optional(),
    // Both require enable_thinking=true upstream; web_url must not need login.
    file_url: z.string().url().nullable().optional(),
    web_url: z.string().url().nullable().optional(),
    ...falWan3p0CommonFields,
  })
  .refine(
    (v) =>
      (v.reference_image_urls && v.reference_image_urls.length > 0) ||
      (v.reference_video_urls && v.reference_video_urls.length > 0) ||
      (v.reference_audio_urls && v.reference_audio_urls.length > 0) ||
      Boolean(v.file_url) ||
      Boolean(v.web_url) ||
      Boolean(v.prompt),
    {
      message:
        "alibaba/wan-3.0/reference-to-video requires at least one of reference_image_urls, reference_video_urls, reference_audio_urls, file_url, web_url, or prompt",
      path: ["reference_image_urls"],
    }
  );

// ---------------------------------------------------------------------------
// MiniMax Hailuo 03 (H3) text-to-video
// ---------------------------------------------------------------------------

// `prompt` is the only required field; every other field carries an upstream
// default (duration 5, resolution 2K, aspect_ratio 16:9,
// prompt_expansion_mode balanced, enable_safety_checker true, sync_mode
// false). No field names a model, so there is no open model-alias union here:
// the three vocabularies below are fixed upstream enums and stay closed.
// Docs: https://fal.ai/models/minimax/h3/text-to-video/api
export const FalMinimaxH3TextToVideoRequestSchema = z.object({
  prompt: z.string().min(1).max(50000),
  // Output length in seconds; upstream publishes the range 5-15.
  duration: z.number().int().min(5).max(15).optional(),
  // 480P and 768P are native generation modes; 2K and 4K upscale a 768P base
  // result. A fixed tier vocabulary, not a model registry.
  resolution: z.enum(["480P", "768P", "2K", "4K"]).optional(),
  aspect_ratio: z
    .enum(["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])
    .optional(),
  // How much effort to spend rewriting the prompt before generation:
  // `disabled` skips expansion, `fast` returns in about a second, `quality`
  // spends up to ~30s, `balanced` picks per request. Upstream types it as
  // nullable, so an explicit null is accepted alongside omission.
  prompt_expansion_mode: z
    .enum(["disabled", "fast", "balanced", "quality"])
    .nullable()
    .optional(),
  seed: z.number().int().nullable().optional(),
  enable_safety_checker: z.boolean().optional(),
  // Returns the video as base64 instead of a CDN URL.
  sync_mode: z.boolean().optional(),
});

// MiniMax H3 text-to-video LoRA. Queue OpenAPI and llms.txt read 2026-10-29.
// `prompt` and `loras` are required. Price is per second by resolution:
// $0.0625 at 480P, $0.075 at 768P, $0.1625 at 2K (the default), $0.20 at
// 4K. Duration is 5–15 seconds and defaults to 5. This leaf promotes the
// existing textToVideo callable. No field names a model. Resolution,
// aspect ratio, and prompt expansion are fixed vocabularies.
// Docs: https://fal.ai/models/minimax/h3/text-to-video/lora/api
const FalMinimaxH3LoraWeightSchema = z.object({
  path: z
    .string()
    .min(1)
    .describe("URL or HuggingFace repo id (owner/repo) of the LoRA weights."),
  weight_name: z
    .string()
    .nullable()
    .optional()
    .describe(
      "LoRA filename inside a HuggingFace repo that holds more than one."
    ),
  scale: z
    .number()
    .min(0)
    .max(4)
    .default(1)
    .describe("Strength of the LoRA, from 0 to 4."),
});

export const FalMinimaxH3TextToVideoLoraRequestSchema = z.object({
  prompt: z.string().min(1).max(50000),
  duration: z
    .number()
    .int()
    .min(5)
    .max(15)
    .default(5)
    .describe("Output length in seconds. Billed per second by resolution."),
  resolution: z
    .enum(["480P", "768P", "2K", "4K"])
    .default("2K")
    .describe("480P and 768P are native. 2K and 4K upscale a 768P base."),
  seed: z.number().int().nullable().optional(),
  enable_safety_checker: z.boolean().default(true),
  sync_mode: z
    .boolean()
    .default(false)
    .describe("Return the video as base64 instead of a CDN URL."),
  prompt_expansion_mode: z
    .enum(["disabled", "fast", "balanced", "quality"])
    .nullable()
    .default("balanced"),
  target_audio_url: z
    .string()
    .min(1)
    .nullable()
    .optional()
    .describe(
      "Optional audio clip, at least 2 seconds, that replaces the soundtrack."
    ),
  aspect_ratio: z
    .enum(["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])
    .default("16:9"),
  loras: z
    .array(FalMinimaxH3LoraWeightSchema)
    .min(1)
    .max(3)
    .describe("LoRA adapters applied to the transformer."),
});

// ---------------------------------------------------------------------------
// MiniMax Hailuo 03 (H3) image-to-video
// ---------------------------------------------------------------------------

// `prompt` is the only required field; every other field carries an upstream
// default (duration 5, resolution 2K, prompt_expansion_mode balanced,
// enable_safety_checker true, sync_mode false). Unlike the text-to-video
// sibling there is no `aspect_ratio` — upstream derives the output ratio from
// `image_url` instead. No field names a model, so there is no open
// model-alias union here: the two vocabularies below are fixed upstream enums
// and stay closed.
//
// `image_url` is genuinely OPTIONAL upstream, not merely nullable: the
// published contract states that omitting it makes the request behave as
// text-to-video at 16:9. That is documented upstream behaviour rather than a
// nonsense request, so it is mirrored faithfully instead of being refined
// away.
// Docs: https://fal.ai/models/minimax/h3/image-to-video/api
export const FalMinimaxH3ImageToVideoRequestSchema = z.object({
  prompt: z.string().min(1).max(50000),
  // First frame of the generated video; the output aspect ratio follows it.
  image_url: z.string().url().nullable().optional(),
  // Last frame, for first-to-last keyframe generation.
  end_image_url: z.string().url().nullable().optional(),
  // Output length in seconds; upstream publishes the range 5-15.
  duration: z.number().int().min(5).max(15).optional(),
  // 480P and 768P are native generation modes; 2K and 4K upscale a 768P base
  // result. A fixed tier vocabulary, not a model registry.
  resolution: z.enum(["480P", "768P", "2K", "4K"]).optional(),
  // How much effort to spend rewriting the prompt before generation:
  // `disabled` skips expansion, `fast` returns in about a second, `quality`
  // spends up to ~30s, `balanced` picks per request. Upstream types it as
  // nullable, so an explicit null is accepted alongside omission.
  prompt_expansion_mode: z
    .enum(["disabled", "fast", "balanced", "quality"])
    .nullable()
    .optional(),
  seed: z.number().int().nullable().optional(),
  enable_safety_checker: z.boolean().optional(),
  // Returns the video as base64 instead of a CDN URL.
  sync_mode: z.boolean().optional(),
});

// MiniMax H3 image-to-video LoRA. Queue OpenAPI and llms.txt read 2026-10-29.
// `prompt` and `loras` are required. `image_url` is optional: omitting both
// frames makes the request behave as text-to-video at 16:9. Price matches
// the text-to-video LoRA card: $0.0625/s at 480P, $0.075/s at 768P,
// $0.1625/s at 2K (the default), $0.20/s at 4K. Duration defaults to 5.
// This leaf promotes the existing imageToVideo callable. No field names a
// model. Resolution and prompt expansion are fixed vocabularies.
// Docs: https://fal.ai/models/minimax/h3/image-to-video/lora/api
export const FalMinimaxH3ImageToVideoLoraRequestSchema = z.object({
  prompt: z.string().min(1).max(50000),
  duration: z
    .number()
    .int()
    .min(5)
    .max(15)
    .default(5)
    .describe("Output length in seconds. Billed per second by resolution."),
  resolution: z
    .enum(["480P", "768P", "2K", "4K"])
    .default("2K")
    .describe("480P and 768P are native. 2K and 4K upscale a 768P base."),
  seed: z.number().int().nullable().optional(),
  enable_safety_checker: z.boolean().default(true),
  sync_mode: z
    .boolean()
    .default(false)
    .describe("Return the video as base64 instead of a CDN URL."),
  prompt_expansion_mode: z
    .enum(["disabled", "fast", "balanced", "quality"])
    .nullable()
    .default("balanced"),
  target_audio_url: z
    .string()
    .min(1)
    .nullable()
    .optional()
    .describe(
      "Optional audio clip, at least 2 seconds, that replaces the soundtrack."
    ),
  image_url: z
    .string()
    .min(1)
    .nullable()
    .optional()
    .describe(
      "First frame. An HTTP(S) URL or a data URI. The output canvas follows it."
    ),
  end_image_url: z
    .string()
    .min(1)
    .nullable()
    .optional()
    .describe("Optional last frame. It may be provided alone."),
  loras: z
    .array(FalMinimaxH3LoraWeightSchema)
    .min(1)
    .max(3)
    .describe("LoRA adapters applied to the transformer."),
});

// MiniMax H3 reference-to-video LoRA. Queue OpenAPI read 2026-10-30.
// References may be supplied individually or together, with a combined cap
// of 12 files. The LoRA leaf permits audio-only references. No model fields.
// Docs: https://fal.ai/models/minimax/h3/reference-to-video/lora/api
export const FalMinimaxH3ReferenceToVideoLoraRequestSchema = z
  .object({
    prompt: z.string().min(1).max(50000),
    duration: z
      .number()
      .int()
      .min(5)
      .max(15)
      .default(5)
      .describe("Output length in seconds. Billed per second by resolution."),
    resolution: z
      .enum(["480P", "768P", "2K", "4K"])
      .default("2K")
      .describe("480P and 768P are native. 2K and 4K upscale a 768P base."),
    seed: z.number().int().nullable().optional(),
    enable_safety_checker: z.boolean().default(true),
    sync_mode: z
      .boolean()
      .default(false)
      .describe("Return the video as base64 instead of a CDN URL."),
    prompt_expansion_mode: z
      .enum(["disabled", "fast", "balanced", "quality"])
      .nullable()
      .default("balanced"),
    aspect_ratio: z
      .enum(["adaptive", "21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])
      .default("adaptive"),
    reference_image_urls: z.array(z.string().min(1)).max(9).optional(),
    reference_video_urls: z.array(z.string().min(1)).max(3).optional(),
    reference_audio_urls: z.array(z.string().min(1)).max(3).optional(),
    loras: z
      .array(FalMinimaxH3LoraWeightSchema)
      .min(1)
      .max(3)
      .describe("LoRA adapters applied to the transformer."),
  })
  .refine(
    (v) =>
      (v.reference_image_urls?.length ?? 0) +
        (v.reference_video_urls?.length ?? 0) +
        (v.reference_audio_urls?.length ?? 0) <=
      12,
    {
      message: "MiniMax H3 accepts at most 12 reference files in total",
      path: ["reference_image_urls"],
    }
  );

// MiniMax Hailuo 03 (H3) reference-to-video
// ---------------------------------------------------------------------------

// `prompt` is the only required field, and here it also binds the reference
// assets together: upstream documents citing them positionally from the
// prompt text as "Image 1", "Video 1", "Audio 1", and so on. Every other
// field carries an upstream default (duration 5, aspect_ratio adaptive,
// resolution 2K, prompt_expansion_mode balanced, enable_safety_checker true,
// sync_mode false). No field names a model, so no open model-alias union
// applies - the three vocabularies below are fixed upstream enums and stay
// closed.
//
// Upstream marks the reference lists optional, so a prompt-only request is
// valid and is mirrored rather than refined away. Two published rules are
// encoded below: audio may not be the only reference modality, and the three
// lists together may not exceed 12 files. The per-list caps (9/3/3) sum to
// 15, so that combined cap is a real constraint rather than a restatement.
// Docs: https://fal.ai/models/minimax/h3/reference-to-video/api
export const FalMinimaxH3ReferenceToVideoRequestSchema = z
  .object({
    prompt: z.string().min(1).max(50000),
    // Subject/style references, cited in the prompt as "Image 1", "Image 2".
    reference_image_urls: z.array(z.string().url()).max(9).optional(),
    // Motion references: 2-15s each, at most 15s combined.
    reference_video_urls: z.array(z.string().url()).max(3).optional(),
    // Audio references: 2-15s each, at most 15s combined.
    reference_audio_urls: z.array(z.string().url()).max(3).optional(),
    // Output length in seconds; upstream publishes the range 5-15.
    duration: z.number().int().min(5).max(15).optional(),
    // `adaptive` derives the output ratio from the reference assets.
    aspect_ratio: z
      .enum(["adaptive", "21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])
      .optional(),
    // 480P and 768P are native generation modes; 2K and 4K upscale a 768P
    // base result. A fixed tier vocabulary, not a model registry.
    resolution: z.enum(["480P", "768P", "2K", "4K"]).optional(),
    // How much effort to spend rewriting the prompt before generation:
    // `disabled` skips expansion, `fast` returns in about a second, `quality`
    // spends up to ~30s, `balanced` picks per request. Upstream types it as
    // nullable, so an explicit null is accepted alongside omission.
    prompt_expansion_mode: z
      .enum(["disabled", "fast", "balanced", "quality"])
      .nullable()
      .optional(),
    seed: z.number().int().nullable().optional(),
    enable_safety_checker: z.boolean().optional(),
    // Returns the video as base64 instead of a CDN URL.
    sync_mode: z.boolean().optional(),
  })
  .refine(
    (v) =>
      !v.reference_audio_urls?.length ||
      Boolean(v.reference_image_urls?.length) ||
      Boolean(v.reference_video_urls?.length),
    {
      message:
        "minimax/h3/reference-to-video cannot take reference_audio_urls as its only reference modality; pass at least one reference image or video with it",
      path: ["reference_audio_urls"],
    }
  )
  .refine(
    (v) =>
      (v.reference_image_urls?.length ?? 0) +
        (v.reference_video_urls?.length ?? 0) +
        (v.reference_audio_urls?.length ?? 0) <=
      12,
    {
      message:
        "minimax/h3/reference-to-video accepts at most 12 reference files across reference_image_urls, reference_video_urls, and reference_audio_urls",
      path: ["reference_image_urls"],
    }
  );

// MiniMax H3 text-to-video LoRA trainer. Queue OpenAPI read 2026-10-29.
// `training_data_url` is the only required field. Price is $0.005 per
// `number_of_steps` (range 1–15000, default 2000). No field names a model.
// Rank, frame count, resolution, and aspect ratio are fixed vocabularies.
// Docs: https://fal.ai/models/minimax/h3/t2v/trainer/api
export const FalMinimaxH3T2vTrainerRequestSchema = z.object({
  training_data_url: z
    .string()
    .min(1)
    .describe(
      "URL or data URI of a zip containing only video clips (.mp4, .mov, .avi, .mkv), plus optional same-basename caption text files. Image datasets are rejected."
    ),
  rank: z
    .union([
      z.literal(8),
      z.literal(16),
      z.literal(32),
      z.literal(64),
      z.literal(128),
    ])
    .default(32)
    .describe(
      "LoRA rank. Higher values increase capacity and use more memory."
    ),
  number_of_steps: z
    .number()
    .int()
    .min(1)
    .max(15000)
    .default(2000)
    .describe("Training steps. Billed at $0.005 per step."),
  learning_rate: z
    .number()
    .min(0.000001)
    .max(1)
    .default(0.0002)
    .describe("Learning rate. Higher values train faster and can overfit."),
  number_of_frames: z
    .union([
      z.literal(22),
      z.literal(39),
      z.literal(56),
      z.literal(73),
      z.literal(90),
      z.literal(107),
      z.literal(124),
    ])
    .default(73)
    .describe(
      "Frames per training sample. Each value satisfies frames % 17 == 5."
    ),
  frame_rate: z
    .number()
    .int()
    .min(8)
    .max(60)
    .default(24)
    .describe("Target frames per second."),
  resolution: z
    .enum(["low", "medium", "high"])
    .default("medium")
    .describe(
      "Training resolution. Higher values use more memory. Not a pixel tier."
    ),
  aspect_ratio: z
    .enum(["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])
    .default("16:9")
    .describe("Training aspect ratio."),
  trigger_phrase: z
    .string()
    .default("")
    .describe("Phrase prepended to captions during training."),
  first_frame_conditioning_p: z
    .number()
    .min(0)
    .max(0)
    .default(0)
    .describe(
      "Fixed at 0. This endpoint trains text-to-video-audio with no keyframe conditioning."
    ),
  auto_scale_input: z
    .boolean()
    .default(false)
    .describe("Scale videos to the target frame count and fps."),
  split_input_into_scenes: z
    .boolean()
    .default(true)
    .describe("Split videos longer than the duration threshold into scenes."),
  split_input_duration_threshold: z
    .number()
    .min(1)
    .max(60)
    .default(30)
    .describe(
      "Duration threshold in seconds above which a video is split into scenes."
    ),
  debug_dataset: z
    .boolean()
    .default(false)
    .describe(
      "Return a downloadable archive of the preprocessed training data."
    ),
  strict_dataset: z
    .boolean()
    .default(false)
    .describe(
      "Reject blank captions, missing sidecar keyframes, and videos without a readable audio track."
    ),
});
export type FalMinimaxH3T2vTrainerRequest = z.input<
  typeof FalMinimaxH3T2vTrainerRequestSchema
>;
export type FalMinimaxH3T2vTrainerRequestInput = FalMinimaxH3T2vTrainerRequest;
export type FalMinimaxH3T2vTrainerParsedRequest = z.output<
  typeof FalMinimaxH3T2vTrainerRequestSchema
>;

// MiniMax H3 image-to-video LoRA trainer. Queue OpenAPI read 2026-10-29.
// `training_data_url` is the only required field. Price is $0.01 per
// `number_of_steps` (range 1–15000, default 2000). No field names a model.
// Rank, frame count, resolution, and aspect ratio are fixed vocabularies.
// Docs: https://fal.ai/models/minimax/h3/i2v/trainer/api
export const FalMinimaxH3I2vTrainerRequestSchema = z.object({
  training_data_url: z
    .string()
    .min(1)
    .describe(
      "URL or data URI of a zip containing only video clips (.mp4, .mov, .avi, .mkv), plus optional same-basename caption text files. Image datasets are rejected."
    ),
  rank: z
    .union([
      z.literal(8),
      z.literal(16),
      z.literal(32),
      z.literal(64),
      z.literal(128),
    ])
    .default(32)
    .describe(
      "LoRA rank. Higher values increase capacity and use more memory."
    ),
  number_of_steps: z
    .number()
    .int()
    .min(1)
    .max(15000)
    .default(2000)
    .describe("Training steps. Billed at $0.01 per step."),
  learning_rate: z
    .number()
    .min(0.000001)
    .max(1)
    .default(0.0002)
    .describe("Learning rate. Higher values train faster and can overfit."),
  number_of_frames: z
    .union([
      z.literal(22),
      z.literal(39),
      z.literal(56),
      z.literal(73),
      z.literal(90),
      z.literal(107),
      z.literal(124),
    ])
    .default(73)
    .describe(
      "Frames per training sample. Each value satisfies frames % 17 == 5."
    ),
  frame_rate: z
    .number()
    .int()
    .min(8)
    .max(60)
    .default(24)
    .describe("Target frames per second."),
  resolution: z
    .enum(["low", "medium", "high"])
    .default("medium")
    .describe(
      "Training resolution. Higher values use more memory. Not a pixel tier."
    ),
  aspect_ratio: z
    .enum(["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])
    .default("16:9")
    .describe("Training aspect ratio."),
  trigger_phrase: z
    .string()
    .default("")
    .describe("Phrase prepended to captions during training."),
  first_frame_conditioning_p: z
    .number()
    .min(0)
    .max(1)
    .default(0.5)
    .describe(
      "Probability of conditioning on the first frame. Higher values favor image-to-video."
    ),
  auto_scale_input: z
    .boolean()
    .default(false)
    .describe("Scale videos to the target frame count and fps."),
  split_input_into_scenes: z
    .boolean()
    .default(true)
    .describe("Split videos longer than the duration threshold into scenes."),
  split_input_duration_threshold: z
    .number()
    .min(1)
    .max(60)
    .default(30)
    .describe(
      "Duration threshold in seconds above which a video is split into scenes."
    ),
  debug_dataset: z
    .boolean()
    .default(false)
    .describe(
      "Return a downloadable archive of the preprocessed training data."
    ),
  strict_dataset: z
    .boolean()
    .default(false)
    .describe(
      "Reject blank captions, missing sidecar keyframes, and videos without a readable audio track."
    ),
});
export type FalMinimaxH3I2vTrainerRequest = z.input<
  typeof FalMinimaxH3I2vTrainerRequestSchema
>;
export type FalMinimaxH3I2vTrainerRequestInput = FalMinimaxH3I2vTrainerRequest;
export type FalMinimaxH3I2vTrainerParsedRequest = z.output<
  typeof FalMinimaxH3I2vTrainerRequestSchema
>;

// MiniMax H3 first-last-frame LoRA trainer. Queue OpenAPI read 2026-10-29.
// `training_data_url` is the only required field. Price is $0.01 per
// `number_of_steps` (range 1–15000, default 2000). Sidecar keyframes are
// optional. No field names a model. Rank, frame count, resolution, and
// aspect ratio are fixed vocabularies.
// Docs: https://fal.ai/models/minimax/h3/flf2v/trainer/api
export const FalMinimaxH3Flf2vTrainerRequestSchema = z.object({
  training_data_url: z
    .string()
    .min(1)
    .describe(
      "URL or data URI of a zip containing only video clips (.mp4, .mov, .avi, .mkv), plus optional same-basename caption text files. Image datasets are rejected. Optional sidecar <stem>.first_frame.png and <stem>.last_frame.png images are used as keyframes when present."
    ),
  rank: z
    .union([
      z.literal(8),
      z.literal(16),
      z.literal(32),
      z.literal(64),
      z.literal(128),
    ])
    .default(32)
    .describe(
      "LoRA rank. Higher values increase capacity and use more memory."
    ),
  number_of_steps: z
    .number()
    .int()
    .min(1)
    .max(15000)
    .default(2000)
    .describe("Training steps. Billed at $0.01 per step."),
  learning_rate: z
    .number()
    .min(0.000001)
    .max(1)
    .default(0.0002)
    .describe("Learning rate. Higher values train faster and can overfit."),
  number_of_frames: z
    .union([
      z.literal(22),
      z.literal(39),
      z.literal(56),
      z.literal(73),
      z.literal(90),
      z.literal(107),
      z.literal(124),
    ])
    .default(73)
    .describe(
      "Frames per training sample. Each value satisfies frames % 17 == 5."
    ),
  frame_rate: z
    .number()
    .int()
    .min(8)
    .max(60)
    .default(24)
    .describe("Target frames per second."),
  resolution: z
    .enum(["low", "medium", "high"])
    .default("medium")
    .describe(
      "Training resolution. Higher values use more memory. Not a pixel tier."
    ),
  aspect_ratio: z
    .enum(["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])
    .default("16:9")
    .describe("Training aspect ratio."),
  trigger_phrase: z
    .string()
    .default("")
    .describe("Phrase prepended to captions during training."),
  first_frame_conditioning_p: z
    .number()
    .min(0)
    .max(1)
    .default(0.2)
    .describe("Probability of conditioning on the first frame only."),
  auto_scale_input: z
    .boolean()
    .default(false)
    .describe("Scale videos to the target frame count and fps."),
  split_input_into_scenes: z
    .boolean()
    .default(true)
    .describe("Split videos longer than the duration threshold into scenes."),
  split_input_duration_threshold: z
    .number()
    .min(1)
    .max(60)
    .default(30)
    .describe(
      "Duration threshold in seconds above which a video is split into scenes."
    ),
  debug_dataset: z
    .boolean()
    .default(false)
    .describe(
      "Return a downloadable archive of the preprocessed training data."
    ),
  strict_dataset: z
    .boolean()
    .default(false)
    .describe(
      "Reject blank captions, missing sidecar keyframes, and videos without a readable audio track."
    ),
  last_frame_conditioning_p: z
    .number()
    .min(0)
    .max(1)
    .default(0.2)
    .describe("Probability of conditioning on the last frame only."),
  first_last_frame_conditioning_p: z
    .number()
    .min(0)
    .max(1)
    .default(0.4)
    .describe(
      "Probability of conditioning on both the first and last frames. The rest trains unconditioned text-to-video-audio."
    ),
});
export type FalMinimaxH3Flf2vTrainerRequest = z.input<
  typeof FalMinimaxH3Flf2vTrainerRequestSchema
>;
export type FalMinimaxH3Flf2vTrainerRequestInput =
  FalMinimaxH3Flf2vTrainerRequest;
export type FalMinimaxH3Flf2vTrainerParsedRequest = z.output<
  typeof FalMinimaxH3Flf2vTrainerRequestSchema
>;

// MiniMax H3 reference-to-video-audio LoRA trainer. Queue OpenAPI
// read 2026-10-29. `training_data_url` is the only required field.
// Price is $0.015 per `number_of_steps` (range 1–15000, default 2000).
// Reference sidecars are optional. No field names a model. Rank, frame
// count, resolution, and aspect ratio are fixed vocabularies.
// Docs: https://fal.ai/models/minimax/h3/ref2va/trainer/api
export const FalMinimaxH3Ref2vaTrainerRequestSchema = z.object({
  training_data_url: z
    .string()
    .min(1)
    .describe(
      "URL or data URI of a zip containing only video clips (.mp4, .mov, .avi, .mkv), plus optional same-basename caption text files and ordered reference sidecars. Image datasets are rejected."
    ),
  rank: z
    .union([
      z.literal(8),
      z.literal(16),
      z.literal(32),
      z.literal(64),
      z.literal(128),
    ])
    .default(32)
    .describe(
      "LoRA rank. Higher values increase capacity and use more memory."
    ),
  number_of_steps: z
    .number()
    .int()
    .min(1)
    .max(15000)
    .default(2000)
    .describe("Training steps. Billed at $0.015 per step."),
  learning_rate: z
    .number()
    .min(0.000001)
    .max(1)
    .default(0.0002)
    .describe("Learning rate. Higher values train faster and can overfit."),
  number_of_frames: z
    .union([
      z.literal(22),
      z.literal(39),
      z.literal(56),
      z.literal(73),
      z.literal(90),
      z.literal(107),
      z.literal(124),
    ])
    .default(73)
    .describe(
      "Frames per training sample. Each value satisfies frames % 17 == 5."
    ),
  frame_rate: z
    .number()
    .int()
    .min(8)
    .max(60)
    .default(24)
    .describe("Target frames per second."),
  resolution: z
    .enum(["low", "medium", "high"])
    .default("medium")
    .describe(
      "Training resolution. Higher values use more memory. Not a pixel tier."
    ),
  aspect_ratio: z
    .enum(["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])
    .default("16:9")
    .describe("Training aspect ratio."),
  trigger_phrase: z
    .string()
    .default("")
    .describe("Phrase prepended to captions during training."),
  reference_conditioning_p: z
    .number()
    .min(0)
    .max(1)
    .default(0.9)
    .describe(
      "Probability of conditioning on the reference images. The rest trains unconditioned text-to-video-audio."
    ),
  resume_from_lora_url: z
    .string()
    .min(1)
    .nullable()
    .optional()
    .describe(
      "URL of a LoRA from this trainer to warm-start. Training continues for number_of_steps more steps."
    ),
  auto_scale_input: z
    .boolean()
    .default(false)
    .describe("Scale videos to the target frame count and fps."),
  split_input_into_scenes: z
    .boolean()
    .default(true)
    .describe(
      "Split videos longer than the duration threshold into scenes. Reference sidecars are dropped for split clips."
    ),
  split_input_duration_threshold: z
    .number()
    .min(1)
    .max(60)
    .default(30)
    .describe(
      "Duration threshold in seconds above which a video is split into scenes."
    ),
  debug_dataset: z
    .boolean()
    .default(false)
    .describe(
      "Return a downloadable archive of the preprocessed training data."
    ),
  strict_dataset: z
    .boolean()
    .default(false)
    .describe(
      "Reject blank captions, missing reference sidecars, and videos without a readable audio track."
    ),
});
export type FalMinimaxH3Ref2vaTrainerRequest = z.input<
  typeof FalMinimaxH3Ref2vaTrainerRequestSchema
>;
export type FalMinimaxH3Ref2vaTrainerRequestInput =
  FalMinimaxH3Ref2vaTrainerRequest;
export type FalMinimaxH3Ref2vaTrainerParsedRequest = z.output<
  typeof FalMinimaxH3Ref2vaTrainerRequestSchema
>;

// ---------------------------------------------------------------------------
// Wan v2.7 text-to-image
// ---------------------------------------------------------------------------

const FalWanV2p7ImageSizeSchema = z.union([
  z.enum([
    "square_hd",
    "square",
    "portrait_4_3",
    "portrait_16_9",
    "landscape_4_3",
    "landscape_16_9",
  ]),
  z.object({
    width: z.number().int().positive(),
    height: z.number().int().positive(),
  }),
]);

const FalWanV2p7AspectRatioSchema = z.enum([
  "16:9",
  "9:16",
  "1:1",
  "4:3",
  "3:4",
]);
const FalWanV2p7ResolutionSchema = z.enum(["720p", "1080p"]);
const FalWanV2p7AudioSettingSchema = z.enum(["auto", "origin"]);

export const FalWanV2p7TextToImageRequestSchema = z.object({
  // The queue OpenAPI caps the prompt at 2000 characters on the base and pro
  // ids, both served by this schema (re-read 2026-11-27).
  prompt: z.string().min(1).max(2000),
  negative_prompt: z.string().max(500).optional(),
  image_size: FalWanV2p7ImageSizeSchema.optional(),
  max_images: z.number().int().min(1).max(5).optional(),
  seed: z.number().int().min(0).max(2147483647).optional(),
  enable_safety_checker: z.boolean().optional(),
});

// ---------------------------------------------------------------------------
// Wan v2.7 edit (image-to-image)
// ---------------------------------------------------------------------------

export const FalWanV2p7EditRequestSchema = z.object({
  // The queue OpenAPI caps the prompt at 2000 characters on the base and pro
  // ids, both served by this schema (re-read 2026-11-27).
  prompt: z.string().min(1).max(2000),
  image_urls: z.array(z.string().url()).min(1).max(4),
  negative_prompt: z.string().max(500).optional(),
  image_size: FalWanV2p7ImageSizeSchema.optional(),
  num_images: z.number().int().min(1).max(4).optional(),
  enable_prompt_expansion: z.boolean().optional(),
  seed: z.number().int().min(0).max(2147483647).optional(),
  enable_safety_checker: z.boolean().optional(),
});

// ---------------------------------------------------------------------------
// Hunyuan Image v3 Instruct Edit (image-to-image)
// ---------------------------------------------------------------------------

const FalHunyuanImageV3ImageSizeSchema = z.union([
  z.enum([
    "square_hd",
    "square",
    "portrait_4_3",
    "portrait_16_9",
    "landscape_4_3",
    "landscape_16_9",
    "auto",
  ]),
  z.object({
    width: z.number().int().positive(),
    height: z.number().int().positive(),
  }),
]);

export const FalHunyuanImageV3InstructEditRequestSchema = z.object({
  prompt: z.string(),
  image_urls: z.array(z.string().url()).min(1).max(3),
  image_size: FalHunyuanImageV3ImageSizeSchema.optional(),
  num_images: z.number().int().min(1).max(4).optional(),
  guidance_scale: z.number().min(1).max(20).optional(),
  seed: z.number().int().optional(),
  enable_safety_checker: z.boolean().optional(),
  sync_mode: z.boolean().optional(),
  output_format: z.enum(["jpeg", "png"]).optional(),
});

// ---------------------------------------------------------------------------
// Wan v2.7 text-to-video
// ---------------------------------------------------------------------------

export const FalWanV2p7TextToVideoRequestSchema = z.object({
  prompt: z.string().min(1).max(5000),
  audio_url: z.string().url().optional(),
  aspect_ratio: FalWanV2p7AspectRatioSchema.optional(),
  resolution: FalWanV2p7ResolutionSchema.optional(),
  duration: z.number().int().min(2).max(15).optional(),
  negative_prompt: z.string().max(500).optional(),
  enable_prompt_expansion: z.boolean().optional(),
  seed: z.number().int().min(0).max(2147483647).optional(),
  enable_safety_checker: z.boolean().optional(),
});

// ---------------------------------------------------------------------------
// Wan v2.7 image-to-video
// ---------------------------------------------------------------------------

export const FalWanV2p7ImageToVideoRequestSchema = z.object({
  prompt: z.string().min(1).max(5000),
  image_url: z.string().url(),
  end_image_url: z.string().url().optional(),
  video_url: z.string().url().optional(),
  audio_url: z.string().url().optional(),
  resolution: FalWanV2p7ResolutionSchema.optional(),
  duration: z.number().int().min(2).max(15).optional(),
  negative_prompt: z.string().max(500).optional(),
  enable_prompt_expansion: z.boolean().optional(),
  seed: z.number().int().min(0).max(2147483647).optional(),
  enable_safety_checker: z.boolean().optional(),
});

// ---------------------------------------------------------------------------
// Wan v2.7 reference-to-video
// ---------------------------------------------------------------------------

export const FalWanV2p7ReferenceToVideoRequestSchema = z
  .object({
    prompt: z.string().min(1).max(5000),
    reference_image_urls: z.array(z.string().url()).max(4).optional(),
    reference_video_urls: z.array(z.string().url()).max(4).optional(),
    negative_prompt: z.string().max(500).optional(),
    aspect_ratio: FalWanV2p7AspectRatioSchema.optional(),
    resolution: FalWanV2p7ResolutionSchema.optional(),
    duration: z.number().int().min(2).max(10).optional(),
    multi_shots: z.boolean().optional(),
    seed: z.number().int().min(0).max(2147483647).optional(),
    enable_safety_checker: z.boolean().optional(),
  })
  .refine(
    (v) =>
      (v.reference_image_urls && v.reference_image_urls.length > 0) ||
      (v.reference_video_urls && v.reference_video_urls.length > 0),
    {
      message:
        "wan/v2.7/reference-to-video requires at least one of reference_image_urls or reference_video_urls",
      path: ["reference_image_urls"],
    }
  );

// ---------------------------------------------------------------------------
// Wan v2.7 edit-video
// ---------------------------------------------------------------------------

export const FalWanV2p7EditVideoRequestSchema = z.object({
  prompt: z.string().min(1).max(5000),
  video_url: z.string().url(),
  reference_image_url: z.string().url().optional(),
  resolution: FalWanV2p7ResolutionSchema.optional(),
  aspect_ratio: FalWanV2p7AspectRatioSchema.optional(),
  duration: z.number().int().min(0).max(10).optional(),
  audio_setting: FalWanV2p7AudioSettingSchema.optional(),
  negative_prompt: z.string().max(500).optional(),
  seed: z.number().int().min(0).max(2147483647).optional(),
  enable_safety_checker: z.boolean().optional(),
});

// ---------------------------------------------------------------------------
// xAI Grok Imagine Image
// ---------------------------------------------------------------------------

export const FalXaiGrokImagineImageRequestSchema = z.object({
  prompt: z.string(),
  num_images: z.number().int().min(1).max(4).optional(),
  // Upstream default "1:1"; `auto` lets the provider choose (queue OpenAPI
  // re-read 2026-11-27).
  aspect_ratio: z
    .enum([
      "auto",
      "2:1",
      "20:9",
      "19.5:9",
      "16:9",
      "4:3",
      "3:2",
      "1:1",
      "2:3",
      "3:4",
      "9:16",
      "9:19.5",
      "9:20",
      "1:2",
    ])
    .optional(),
  resolution: z.enum(["1k", "2k"]).optional(),
  output_format: z.enum(["jpeg", "png", "webp"]).optional(),
  sync_mode: z.boolean().optional(),
});

// ---------------------------------------------------------------------------
// xAI Grok Imagine Image v2.0 text-to-image
// ---------------------------------------------------------------------------

// Shared by v2.0 text-to-image and edit; both queue OpenAPI documents list
// 21:9 and 5:2 as well as `auto` (re-read 2026-11-27).
const FAL_XAI_GROK_IMAGINE_IMAGE_V2P0_ASPECT_RATIOS = [
  "2:1",
  "20:9",
  "19.5:9",
  "16:9",
  "4:3",
  "3:2",
  "1:1",
  "2:3",
  "3:4",
  "9:16",
  "9:19.5",
  "9:20",
  "1:2",
  "21:9",
  "5:2",
] as const;

export const FalXaiGrokImagineImageV2p0TextToImageRequestSchema = z.object({
  prompt: z.string().min(1),
  // Upstream default 1; the queue OpenAPI caps it at 10 (re-read 2026-11-27).
  num_images: z.number().int().min(1).max(10).optional(),
  // Upstream default "1:1"; `auto` lets the provider choose.
  aspect_ratio: z
    .enum(["auto", ...FAL_XAI_GROK_IMAGINE_IMAGE_V2P0_ASPECT_RATIOS])
    .optional(),
  // Upstream default "1k".
  resolution: z.enum(["1k", "2k"]).optional(),
  // Upstream default "medium". `auto` lets xAI choose; upstream says it
  // currently uses `low` for generation.
  quality: z.enum(["low", "medium", "auto"]).optional(),
  // Upstream default "jpeg".
  output_format: z.enum(["jpeg", "png", "webp"]).optional(),
  sync_mode: z.boolean().optional(),
});

// ---------------------------------------------------------------------------
// xAI Grok Imagine Image v2.0 edit
// ---------------------------------------------------------------------------

export const FalXaiGrokImagineImageV2p0EditRequestSchema = z.object({
  prompt: z.string().min(1),
  // Upstream default 1; the queue OpenAPI caps it at 10 (re-read 2026-11-27).
  num_images: z.number().int().min(1).max(10).optional(),
  // Upstream default "auto".
  aspect_ratio: z
    .enum(["auto", ...FAL_XAI_GROK_IMAGINE_IMAGE_V2P0_ASPECT_RATIOS])
    .optional(),
  // Upstream default "1k".
  resolution: z.enum(["1k", "2k"]).optional(),
  // Upstream default "medium". `auto` lets xAI choose; upstream says it
  // currently uses `medium` for editing.
  quality: z.enum(["low", "medium", "auto"]).optional(),
  // Upstream default "jpeg".
  output_format: z.enum(["jpeg", "png", "webp"]).optional(),
  sync_mode: z.boolean().optional(),
  image_urls: z.array(z.string()).min(1).max(3),
});

// ---------------------------------------------------------------------------
// xAI Grok Imagine Image edit
// ---------------------------------------------------------------------------

export const FalXaiGrokImagineImageEditRequestSchema = z.object({
  prompt: z.string(),
  num_images: z.number().int().min(1).max(4).optional(),
  resolution: z.enum(["1k", "2k"]).optional(),
  output_format: z.enum(["jpeg", "png", "webp"]).optional(),
  sync_mode: z.boolean().optional(),
  image_urls: z.array(z.string()).max(3).optional(),
});

// ---------------------------------------------------------------------------
// Kling Video v3 Pro image-to-video
// ---------------------------------------------------------------------------

export const FalKlingVideoV3ProImageToVideoRequestSchema = z.object({
  start_image_url: z.string(),
  prompt: z.string().max(2500).optional(),
  multi_prompt: z
    .array(
      z.object({
        prompt: z.string(),
        duration: z.string().optional(),
      })
    )
    .optional(),
  end_image_url: z.string().optional(),
  duration: z.string().optional(),
  generate_audio: z.boolean().optional(),
  // `intelligent` lets the model determine the shot structure (queue OpenAPI
  // re-read 2026-11-27).
  shot_type: z.enum(["customize", "intelligent"]).optional(),
  negative_prompt: z.string().max(2500).optional(),
  cfg_scale: z.number().min(0).max(1).optional(),
  elements: z
    .array(
      z.object({
        frontal_image_url: z.string().optional(),
        reference_image_urls: z.array(z.string()).optional(),
        video_url: z.string().optional(),
        voice_id: z.string().optional(),
      })
    )
    .optional(),
});

// ---------------------------------------------------------------------------
// Storage upload (CDN) — initiate single PUT and multipart
// ---------------------------------------------------------------------------

const FalStorageLifecycleSchema = z.object({
  expiration_duration_seconds: z.number().int().positive(),
  allow_io_storage: z.boolean().optional(),
});

export const FalStorageUploadInitiateRequestSchema = z.object({
  file_name: z.string(),
  content_type: z.string(),
  storage_type: z.literal("fal-cdn-v3").optional(),
  lifecycle: FalStorageLifecycleSchema.optional(),
});

export const FalStorageUploadInitiateMultipartRequestSchema = z.object({
  file_name: z.string(),
  content_type: z.string(),
  storage_type: z.literal("fal-cdn-v3").optional(),
  lifecycle: FalStorageLifecycleSchema.optional(),
});

export const FalStorageUploadCompleteMultipartRequestSchema = z.object({
  upload_url: z.string(),
  parts: z
    .array(
      z.object({
        partNumber: z.number().int().positive(),
        etag: z.string(),
      })
    )
    .min(1),
});

// ---------------------------------------------------------------------------
// Kling Video v3 Pro text-to-video
// ---------------------------------------------------------------------------

export const FalKlingVideoV3ProTextToVideoRequestSchema = z.object({
  prompt: z.string().max(2500).optional(),
  multi_prompt: z
    .array(
      z.object({
        prompt: z.string(),
        duration: z.string().optional(),
      })
    )
    .optional(),
  duration: z.string().optional(),
  generate_audio: z.boolean().optional(),
  shot_type: z.enum(["customize", "intelligent"]).optional(),
  aspect_ratio: z.enum(["16:9", "9:16", "1:1"]).optional(),
  negative_prompt: z.string().max(2500).optional(),
  cfg_scale: z.number().min(0).max(2).optional(),
});

// ---------------------------------------------------------------------------
// Kling Video v3 Standard image-to-video
// ---------------------------------------------------------------------------

export const FalKlingVideoV3StandardImageToVideoRequestSchema = z.object({
  start_image_url: z.string(),
  prompt: z.string().max(2500).optional(),
  multi_prompt: z
    .array(
      z.object({
        prompt: z.string(),
        duration: z.string().optional(),
      })
    )
    .optional(),
  end_image_url: z.string().optional(),
  duration: z.string().optional(),
  generate_audio: z.boolean().optional(),
  shot_type: z.enum(["customize", "intelligent"]).optional(),
  negative_prompt: z.string().max(2500).optional(),
  cfg_scale: z.number().min(0).max(2).optional(),
  elements: z
    .array(
      z.object({
        frontal_image_url: z.string().optional(),
        reference_image_urls: z.array(z.string()).optional(),
        video_url: z.string().optional(),
        voice_id: z.string().optional(),
      })
    )
    .optional(),
});

// ---------------------------------------------------------------------------
// Kling Video v3 Standard text-to-video
// ---------------------------------------------------------------------------

export const FalKlingVideoV3StandardTextToVideoRequestSchema = z.object({
  prompt: z.string().max(2500).optional(),
  multi_prompt: z
    .array(
      z.object({
        prompt: z.string(),
        duration: z.string().optional(),
      })
    )
    .optional(),
  duration: z.string().optional(),
  generate_audio: z.boolean().optional(),
  shot_type: z.enum(["customize", "intelligent"]).optional(),
  aspect_ratio: z.enum(["16:9", "9:16", "1:1"]).optional(),
  negative_prompt: z.string().max(2500).optional(),
  cfg_scale: z.number().min(0).max(2).optional(),
});

// ---------------------------------------------------------------------------
// Veo 3.1 text-to-video
// ---------------------------------------------------------------------------

export const FalVeo3p1TextToVideoRequestSchema = z.object({
  prompt: z.string().max(20000),
  aspect_ratio: z.enum(["16:9", "9:16"]).optional(),
  duration: z.enum(["4s", "6s", "8s"]).optional(),
  resolution: z.enum(["720p", "1080p", "4k"]).optional(),
  generate_audio: z.boolean().optional(),
  negative_prompt: z.string().optional(),
  seed: z.number().int().optional(),
  auto_fix: z.boolean().optional(),
  safety_tolerance: z.enum(["1", "2", "3", "4", "5", "6"]).optional(),
});

// ---------------------------------------------------------------------------
// Veo 3.1 image-to-video
// ---------------------------------------------------------------------------

export const FalVeo3p1ImageToVideoRequestSchema = z.object({
  prompt: z.string().max(20000),
  image_url: z.string(),
  aspect_ratio: z.enum(["auto", "16:9", "9:16"]).optional(),
  duration: z.enum(["4s", "6s", "8s"]).optional(),
  resolution: z.enum(["720p", "1080p", "4k"]).optional(),
  generate_audio: z.boolean().optional(),
  negative_prompt: z.string().optional(),
  seed: z.number().int().optional(),
  auto_fix: z.boolean().optional(),
  safety_tolerance: z.enum(["1", "2", "3", "4", "5", "6"]).optional(),
});

// ---------------------------------------------------------------------------
// xAI Grok Imagine Video image-to-video
// ---------------------------------------------------------------------------

export const FalXaiGrokImagineVideoImageToVideoRequestSchema = z.object({
  prompt: z.string().max(4096),
  image_url: z.string(),
  duration: z.number().int().min(1).max(15).optional(),
  aspect_ratio: z
    .enum(["auto", "16:9", "4:3", "3:2", "1:1", "2:3", "3:4", "9:16"])
    .optional(),
  resolution: z.enum(["480p", "720p"]).optional(),
});

// ---------------------------------------------------------------------------
// xAI Grok Imagine Video reference-to-video
// ---------------------------------------------------------------------------

export const FalXaiGrokImagineVideoReferenceToVideoRequestSchema = z.object({
  prompt: z.string(),
  reference_image_urls: z.array(z.string()).max(7),
  duration: z.number().int().min(1).max(10).optional(),
  aspect_ratio: z
    .enum(["16:9", "4:3", "3:2", "1:1", "2:3", "3:4", "9:16"])
    .optional(),
  resolution: z.enum(["480p", "720p"]).optional(),
});

// ---------------------------------------------------------------------------
// xAI Grok Imagine Video 1.5 reference-to-video
// ---------------------------------------------------------------------------

// A distinct endpoint from the unversioned sibling above, not a re-skin. The
// v1.5 contract read 2026-08-28 raises the `duration` ceiling to 15s (the
// unversioned path stops at 10), requires at least one reference image, bounds
// `prompt` at 4096 characters, and tags references as `<IMAGE_0>`/`<IMAGE_1>`
// where the unversioned sibling's examples use `@Image1`. Field order mirrors
// upstream `x-fal-order-properties`.
export const FalXaiGrokImagineVideoV1p5ReferenceToVideoRequestSchema = z.object(
  {
    prompt: z
      .string()
      .max(4096)
      .describe(
        "Text prompt describing the video. Tag references as <IMAGE_0>, <IMAGE_1>, etc."
      ),
    reference_image_urls: z
      .array(z.string())
      .min(1)
      .max(7)
      .describe(
        "One to seven reference image URLs guiding the video as style and content references."
      ),
    duration: z.number().int().min(1).max(15).optional(),
    resolution: z.enum(["480p", "720p"]).optional(),
    aspect_ratio: z
      .enum(["16:9", "4:3", "3:2", "1:1", "2:3", "3:4", "9:16", "21:9", "5:2"])
      .optional(),
  }
);

// ---------------------------------------------------------------------------
// xAI Grok Imagine Video extend-video
// ---------------------------------------------------------------------------

// Upstream server-side invariant: source video length + `duration` must be
// <= 15 seconds total, else it 422s with `video_duration_too_long`. Source
// length isn't a request parameter, so this can't be validated client-side;
// it's captured in `.describe()` below.
export const FalXaiGrokImagineVideoExtendVideoRequestSchema = z.object({
  prompt: z.string(),
  video_url: z
    .string()
    .describe(
      "Source video URL. MP4 (H.264/H.265/AV1), 2-15s. Source length + `duration` must not exceed 15s total."
    ),
  duration: z
    .number()
    .int()
    .min(2)
    .max(10)
    .optional()
    .describe(
      "Extension length in seconds (2-10, default 6). Source video length + this value must not exceed 15s total (server-enforced)."
    ),
});

// ---------------------------------------------------------------------------
// xAI Grok Imagine Video edit-video
// ---------------------------------------------------------------------------

export const FalXaiGrokImagineVideoEditVideoRequestSchema = z.object({
  prompt: z.string(),
  video_url: z.string(),
  resolution: z.enum(["auto", "480p", "720p"]).optional(),
});

// ---------------------------------------------------------------------------
// ElevenLabs Speech to Text Scribe V2
// ---------------------------------------------------------------------------

export const FalElevenlabsSpeechToTextScribeV2RequestSchema = z.object({
  audio_url: z.string(),
  language_code: z.string().optional(),
  tag_audio_events: z.boolean().optional(),
  diarize: z.boolean().optional(),
  keyterms: z.array(z.string()).optional(),
});

// ---------------------------------------------------------------------------
// Options
// ---------------------------------------------------------------------------

export const FalOptionsSchema = z.object({
  apiKey: z.string().min(1),
  baseURL: z.string().url().optional(),
  queueBaseURL: z.string().url().optional(),
  runBaseURL: z.string().url().optional(),
  restBaseURL: z.string().url().optional(),
  timeout: z.number().int().positive().optional(),
  fetch: z
    .custom<
      (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>
    >()
    .optional(),
});

// ---------------------------------------------------------------------------
// Inferred types (source of truth — replaces hand-written interfaces)
// ---------------------------------------------------------------------------

export type FalEstimateRequest = z.input<
  typeof FalPricingEstimateRequestSchema
>;
export type FalEstimateRequestInput = FalEstimateRequest;
export type FalEstimateParsedRequest = z.output<
  typeof FalPricingEstimateRequestSchema
>;
export type FalQueueSubmitParams = z.infer<typeof FalQueueSubmitRequestSchema>;
export type FalLogsStreamParams = z.infer<typeof FalLogsStreamRequestSchema>;
export type FalFilesUploadUrlParams = z.infer<
  typeof FalFilesUploadUrlRequestSchema
>;
export type FalFilesUploadLocalParams = z.infer<
  typeof FalFilesUploadLocalRequestSchema
>;
export type FalDeletePayloadsParams = z.infer<
  typeof FalDeletePayloadsRequestSchema
>;
export type FalSeedance2p0ImageToVideoParams = z.infer<
  typeof FalSeedance2p0ImageToVideoRequestSchema
>;
export type FalSeedance2p0ImageToVideoRequest = z.input<
  typeof FalSeedance2p0ImageToVideoRequestSchema
>;
export type FalSeedance2p0ImageToVideoRequestInput =
  FalSeedance2p0ImageToVideoRequest;
export type FalSeedance2p0ImageToVideoParsedRequest = z.output<
  typeof FalSeedance2p0ImageToVideoRequestSchema
>;
export type FalSeedance2p0TextToVideoParams = z.infer<
  typeof FalSeedance2p0TextToVideoRequestSchema
>;
export type FalSeedance2p0TextToVideoRequest = z.input<
  typeof FalSeedance2p0TextToVideoRequestSchema
>;
export type FalSeedance2p0TextToVideoRequestInput =
  FalSeedance2p0TextToVideoRequest;
export type FalSeedance2p0TextToVideoParsedRequest = z.output<
  typeof FalSeedance2p0TextToVideoRequestSchema
>;
export type FalSeedance2p0FastImageToVideoParams = z.infer<
  typeof FalSeedance2p0FastImageToVideoRequestSchema
>;
export type FalSeedance2p0FastImageToVideoRequest = z.input<
  typeof FalSeedance2p0FastImageToVideoRequestSchema
>;
export type FalSeedance2p0FastImageToVideoRequestInput =
  FalSeedance2p0FastImageToVideoRequest;
export type FalSeedance2p0FastImageToVideoParsedRequest = z.output<
  typeof FalSeedance2p0FastImageToVideoRequestSchema
>;
export type FalSeedance2p0FastTextToVideoParams = z.infer<
  typeof FalSeedance2p0FastTextToVideoRequestSchema
>;
export type FalSeedance2p0FastTextToVideoRequest = z.input<
  typeof FalSeedance2p0FastTextToVideoRequestSchema
>;
export type FalSeedance2p0FastTextToVideoRequestInput =
  FalSeedance2p0FastTextToVideoRequest;
export type FalSeedance2p0FastTextToVideoParsedRequest = z.output<
  typeof FalSeedance2p0FastTextToVideoRequestSchema
>;
export type FalSeedance2p0ReferenceToVideoParams = z.infer<
  typeof FalSeedance2p0ReferenceToVideoRequestSchema
>;
export type FalSeedance2p0ReferenceToVideoRequest = z.input<
  typeof FalSeedance2p0ReferenceToVideoRequestSchema
>;
export type FalSeedance2p0ReferenceToVideoRequestInput =
  FalSeedance2p0ReferenceToVideoRequest;
export type FalSeedance2p0ReferenceToVideoParsedRequest = z.output<
  typeof FalSeedance2p0ReferenceToVideoRequestSchema
>;
export type FalSeedance2p0FastReferenceToVideoParams = z.infer<
  typeof FalSeedance2p0FastReferenceToVideoRequestSchema
>;
export type FalSeedance2p0FastReferenceToVideoRequest = z.input<
  typeof FalSeedance2p0FastReferenceToVideoRequestSchema
>;
export type FalSeedance2p0FastReferenceToVideoRequestInput =
  FalSeedance2p0FastReferenceToVideoRequest;
export type FalSeedance2p0FastReferenceToVideoParsedRequest = z.output<
  typeof FalSeedance2p0FastReferenceToVideoRequestSchema
>;
export type FalSeedance2p5TextToVideoParams = z.infer<
  typeof FalSeedance2p5TextToVideoRequestSchema
>;
export type FalSeedance2p5TextToVideoRequest = z.input<
  typeof FalSeedance2p5TextToVideoRequestSchema
>;
export type FalSeedance2p5TextToVideoRequestInput =
  FalSeedance2p5TextToVideoRequest;
export type FalSeedance2p5TextToVideoParsedRequest = z.output<
  typeof FalSeedance2p5TextToVideoRequestSchema
>;
export type FalSeedance2p5ImageToVideoParams = z.infer<
  typeof FalSeedance2p5ImageToVideoRequestSchema
>;
export type FalSeedance2p5ImageToVideoRequest = z.input<
  typeof FalSeedance2p5ImageToVideoRequestSchema
>;
export type FalSeedance2p5ImageToVideoRequestInput =
  FalSeedance2p5ImageToVideoRequest;
export type FalSeedance2p5ImageToVideoParsedRequest = z.output<
  typeof FalSeedance2p5ImageToVideoRequestSchema
>;
export type FalSeedance2p5ReferenceToVideoParams = z.infer<
  typeof FalSeedance2p5ReferenceToVideoRequestSchema
>;
export type FalSeedance2p5ReferenceToVideoRequest = z.input<
  typeof FalSeedance2p5ReferenceToVideoRequestSchema
>;
export type FalSeedance2p5ReferenceToVideoRequestInput =
  FalSeedance2p5ReferenceToVideoRequest;
export type FalSeedance2p5ReferenceToVideoParsedRequest = z.output<
  typeof FalSeedance2p5ReferenceToVideoRequestSchema
>;
export type FalLtx2p5ImageToVideoProParams = z.infer<
  typeof FalLtx2p5ImageToVideoProRequestSchema
>;
export type FalLtx2p5ImageToVideoProRequest = z.input<
  typeof FalLtx2p5ImageToVideoProRequestSchema
>;
export type FalLtx2p5ImageToVideoProRequestInput =
  FalLtx2p5ImageToVideoProRequest;
export type FalLtx2p5ImageToVideoProParsedRequest = z.output<
  typeof FalLtx2p5ImageToVideoProRequestSchema
>;
export type FalLtx2p5ImageToVideoFastParams = z.infer<
  typeof FalLtx2p5ImageToVideoFastRequestSchema
>;
export type FalLtx2p5ImageToVideoFastRequest = z.input<
  typeof FalLtx2p5ImageToVideoFastRequestSchema
>;
export type FalLtx2p5ImageToVideoFastRequestInput =
  FalLtx2p5ImageToVideoFastRequest;
export type FalLtx2p5ImageToVideoFastParsedRequest = z.output<
  typeof FalLtx2p5ImageToVideoFastRequestSchema
>;
export type FalNanoBananaProTextToImageParams = z.infer<
  typeof FalNanoBananaProTextToImageRequestSchema
>;
export type FalNanoBananaProTextToImageRequest = z.input<
  typeof FalNanoBananaProTextToImageRequestSchema
>;
export type FalNanoBananaProTextToImageRequestInput =
  FalNanoBananaProTextToImageRequest;
export type FalNanoBananaProTextToImageParsedRequest = z.output<
  typeof FalNanoBananaProTextToImageRequestSchema
>;
export type FalNanoBananaProEditParams = z.infer<
  typeof FalNanoBananaProEditRequestSchema
>;
export type FalNanoBananaProEditRequest = z.input<
  typeof FalNanoBananaProEditRequestSchema
>;
export type FalNanoBananaProEditRequestInput = FalNanoBananaProEditRequest;
export type FalNanoBananaProEditParsedRequest = z.output<
  typeof FalNanoBananaProEditRequestSchema
>;
export type FalNanoBanana2TextToImageParams = z.infer<
  typeof FalNanoBanana2TextToImageRequestSchema
>;
export type FalNanoBanana2TextToImageRequest = z.input<
  typeof FalNanoBanana2TextToImageRequestSchema
>;
export type FalNanoBanana2TextToImageRequestInput =
  FalNanoBanana2TextToImageRequest;
export type FalNanoBanana2TextToImageParsedRequest = z.output<
  typeof FalNanoBanana2TextToImageRequestSchema
>;
export type FalNanoBanana2EditParams = z.infer<
  typeof FalNanoBanana2EditRequestSchema
>;
export type FalNanoBanana2EditRequest = z.input<
  typeof FalNanoBanana2EditRequestSchema
>;
export type FalNanoBanana2EditRequestInput = FalNanoBanana2EditRequest;
export type FalNanoBanana2EditParsedRequest = z.output<
  typeof FalNanoBanana2EditRequestSchema
>;
export type FalNanoBanana2LiteTextToImageParams = z.infer<
  typeof FalNanoBanana2LiteTextToImageRequestSchema
>;
export type FalNanoBanana2LiteTextToImageRequest = z.input<
  typeof FalNanoBanana2LiteTextToImageRequestSchema
>;
export type FalNanoBanana2LiteTextToImageRequestInput =
  FalNanoBanana2LiteTextToImageRequest;
export type FalNanoBanana2LiteTextToImageParsedRequest = z.output<
  typeof FalNanoBanana2LiteTextToImageRequestSchema
>;
export type FalNanoBanana2LiteEditParams = z.infer<
  typeof FalNanoBanana2LiteEditRequestSchema
>;
export type FalNanoBanana2LiteEditRequest = z.input<
  typeof FalNanoBanana2LiteEditRequestSchema
>;
export type FalNanoBanana2LiteEditRequestInput = FalNanoBanana2LiteEditRequest;
export type FalNanoBanana2LiteEditParsedRequest = z.output<
  typeof FalNanoBanana2LiteEditRequestSchema
>;

export type FalVirtualTryOnParams = z.infer<
  typeof FalVirtualTryOnRequestSchema
>;
export type FalVirtualTryOnRequest = z.input<
  typeof FalVirtualTryOnRequestSchema
>;
export type FalVirtualTryOnRequestInput = FalVirtualTryOnRequest;
export type FalVirtualTryOnParsedRequest = z.output<
  typeof FalVirtualTryOnRequestSchema
>;

export type FalTopazUpscaleImagePrecisionParams = z.infer<
  typeof FalTopazUpscaleImagePrecisionRequestSchema
>;
export type FalTopazUpscaleImagePrecisionRequest = z.input<
  typeof FalTopazUpscaleImagePrecisionRequestSchema
>;
export type FalTopazUpscaleImagePrecisionRequestInput =
  FalTopazUpscaleImagePrecisionRequest;
export type FalTopazUpscaleImagePrecisionParsedRequest = z.output<
  typeof FalTopazUpscaleImagePrecisionRequestSchema
>;
export type FalTopazUpscaleVideoPrecisionParams = z.infer<
  typeof FalTopazUpscaleVideoPrecisionRequestSchema
>;
export type FalTopazUpscaleVideoPrecisionRequest = z.input<
  typeof FalTopazUpscaleVideoPrecisionRequestSchema
>;
export type FalTopazUpscaleVideoPrecisionRequestInput =
  FalTopazUpscaleVideoPrecisionRequest;
export type FalTopazUpscaleVideoPrecisionParsedRequest = z.output<
  typeof FalTopazUpscaleVideoPrecisionRequestSchema
>;
export type FalMeshyV7ImageTo3dParams = z.infer<
  typeof FalMeshyV7ImageTo3dRequestSchema
>;
export type FalMeshyV7ImageTo3dRequest = z.input<
  typeof FalMeshyV7ImageTo3dRequestSchema
>;
export type FalMeshyV7ImageTo3dRequestInput = FalMeshyV7ImageTo3dRequest;
export type FalMeshyV7ImageTo3dParsedRequest = z.output<
  typeof FalMeshyV7ImageTo3dRequestSchema
>;
export type FalGeminiOmniFlashParams = z.infer<
  typeof FalGeminiOmniFlashRequestSchema
>;
export type FalGeminiOmniFlashRequest = z.input<
  typeof FalGeminiOmniFlashRequestSchema
>;
export type FalGeminiOmniFlashRequestInput = FalGeminiOmniFlashRequest;
export type FalGeminiOmniFlashParsedRequest = z.output<
  typeof FalGeminiOmniFlashRequestSchema
>;
export type FalGeminiOmniFlashEditParams = z.infer<
  typeof FalGeminiOmniFlashEditRequestSchema
>;
export type FalGeminiOmniFlashEditRequest = z.input<
  typeof FalGeminiOmniFlashEditRequestSchema
>;
export type FalGeminiOmniFlashEditRequestInput = FalGeminiOmniFlashEditRequest;
export type FalGeminiOmniFlashEditParsedRequest = z.output<
  typeof FalGeminiOmniFlashEditRequestSchema
>;
export type FalGeminiOmniFlashImageToVideoParams = z.infer<
  typeof FalGeminiOmniFlashImageToVideoRequestSchema
>;
export type FalGeminiOmniFlashImageToVideoRequest = z.input<
  typeof FalGeminiOmniFlashImageToVideoRequestSchema
>;
export type FalGeminiOmniFlashImageToVideoRequestInput =
  FalGeminiOmniFlashImageToVideoRequest;
export type FalGeminiOmniFlashImageToVideoParsedRequest = z.output<
  typeof FalGeminiOmniFlashImageToVideoRequestSchema
>;
export type FalGeminiOmniFlashReferenceToVideoParams = z.infer<
  typeof FalGeminiOmniFlashReferenceToVideoRequestSchema
>;
export type FalGeminiOmniFlashReferenceToVideoRequest = z.input<
  typeof FalGeminiOmniFlashReferenceToVideoRequestSchema
>;
export type FalGeminiOmniFlashReferenceToVideoRequestInput =
  FalGeminiOmniFlashReferenceToVideoRequest;
export type FalGeminiOmniFlashReferenceToVideoParsedRequest = z.output<
  typeof FalGeminiOmniFlashReferenceToVideoRequestSchema
>;
export type FalSeedreamV5LiteEditParams = z.infer<
  typeof FalSeedreamV5LiteEditRequestSchema
>;
export type FalSeedreamV5LiteEditRequest = z.input<
  typeof FalSeedreamV5LiteEditRequestSchema
>;
export type FalSeedreamV5LiteEditRequestInput = FalSeedreamV5LiteEditRequest;
export type FalSeedreamV5LiteEditParsedRequest = z.output<
  typeof FalSeedreamV5LiteEditRequestSchema
>;
export type FalSeedreamV5LiteTextToImageParams = z.infer<
  typeof FalSeedreamV5LiteTextToImageRequestSchema
>;
export type FalSeedreamV5LiteTextToImageRequest = z.input<
  typeof FalSeedreamV5LiteTextToImageRequestSchema
>;
export type FalSeedreamV5LiteTextToImageRequestInput =
  FalSeedreamV5LiteTextToImageRequest;
export type FalSeedreamV5LiteTextToImageParsedRequest = z.output<
  typeof FalSeedreamV5LiteTextToImageRequestSchema
>;
export type FalSeedreamV5ProLayerizeParams = z.infer<
  typeof FalSeedreamV5ProLayerizeRequestSchema
>;
export type FalSeedreamV5ProLayerizeRequest = z.input<
  typeof FalSeedreamV5ProLayerizeRequestSchema
>;
export type FalSeedreamV5ProLayerizeRequestInput =
  FalSeedreamV5ProLayerizeRequest;
export type FalSeedreamV5ProLayerizeParsedRequest = z.output<
  typeof FalSeedreamV5ProLayerizeRequestSchema
>;
export type FalSeedreamV5ProTextToImageParams = z.infer<
  typeof FalSeedreamV5ProTextToImageRequestSchema
>;
export type FalSeedreamV5ProTextToImageRequest = z.input<
  typeof FalSeedreamV5ProTextToImageRequestSchema
>;
export type FalSeedreamV5ProTextToImageRequestInput =
  FalSeedreamV5ProTextToImageRequest;
export type FalSeedreamV5ProTextToImageParsedRequest = z.output<
  typeof FalSeedreamV5ProTextToImageRequestSchema
>;
export type FalSeedreamV5ProEditParams = z.infer<
  typeof FalSeedreamV5ProEditRequestSchema
>;
export type FalSeedreamV5ProEditRequest = z.input<
  typeof FalSeedreamV5ProEditRequestSchema
>;
export type FalSeedreamV5ProEditRequestInput = FalSeedreamV5ProEditRequest;
export type FalSeedreamV5ProEditParsedRequest = z.output<
  typeof FalSeedreamV5ProEditRequestSchema
>;
export type FalSeedreamV55EditParams = z.infer<
  typeof FalSeedreamV55EditRequestSchema
>;
export type FalSeedreamV55EditRequest = z.input<
  typeof FalSeedreamV55EditRequestSchema
>;
export type FalSeedreamV55EditRequestInput = FalSeedreamV55EditRequest;
export type FalSeedreamV55EditParsedRequest = z.output<
  typeof FalSeedreamV55EditRequestSchema
>;
export type FalSeedreamV55LayerizeParams = z.infer<
  typeof FalSeedreamV55LayerizeRequestSchema
>;
export type FalSeedreamV55LayerizeRequest = z.input<
  typeof FalSeedreamV55LayerizeRequestSchema
>;
export type FalSeedreamV55LayerizeRequestInput = FalSeedreamV55LayerizeRequest;
export type FalSeedreamV55LayerizeParsedRequest = z.output<
  typeof FalSeedreamV55LayerizeRequestSchema
>;
export type FalSeedreamV55TextToImageParams = z.infer<
  typeof FalSeedreamV55TextToImageRequestSchema
>;
export type FalSeedreamV55TextToImageRequest = z.input<
  typeof FalSeedreamV55TextToImageRequestSchema
>;
export type FalSeedreamV55TextToImageRequestInput =
  FalSeedreamV55TextToImageRequest;
export type FalSeedreamV55TextToImageParsedRequest = z.output<
  typeof FalSeedreamV55TextToImageRequestSchema
>;
export type FalSeedSpeechTtsV2Params = z.infer<
  typeof FalSeedSpeechTtsV2RequestSchema
>;
export type FalSeedSpeechTtsV2Request = z.input<
  typeof FalSeedSpeechTtsV2RequestSchema
>;
export type FalSeedSpeechTtsV2RequestInput = FalSeedSpeechTtsV2Request;
export type FalSeedSpeechTtsV2ParsedRequest = z.output<
  typeof FalSeedSpeechTtsV2RequestSchema
>;
export type FalMinimaxMusic3Params = z.infer<
  typeof FalMinimaxMusic3RequestSchema
>;
export type FalMinimaxMusic3Request = z.input<
  typeof FalMinimaxMusic3RequestSchema
>;
export type FalMinimaxMusic3RequestInput = FalMinimaxMusic3Request;
export type FalMinimaxMusic3ParsedRequest = z.output<
  typeof FalMinimaxMusic3RequestSchema
>;
export type FalElevenlabsSpeechToTextScribeV2Params = z.infer<
  typeof FalElevenlabsSpeechToTextScribeV2RequestSchema
>;
export type FalElevenlabsSpeechToTextScribeV2Request = z.input<
  typeof FalElevenlabsSpeechToTextScribeV2RequestSchema
>;
export type FalElevenlabsSpeechToTextScribeV2RequestInput =
  FalElevenlabsSpeechToTextScribeV2Request;
export type FalElevenlabsSpeechToTextScribeV2ParsedRequest = z.output<
  typeof FalElevenlabsSpeechToTextScribeV2RequestSchema
>;
export type FalAlibabaQwenImage3TextToImageParams = z.infer<
  typeof FalAlibabaQwenImage3TextToImageRequestSchema
>;
export type FalAlibabaQwenImage3TextToImageRequest = z.input<
  typeof FalAlibabaQwenImage3TextToImageRequestSchema
>;
export type FalAlibabaQwenImage3TextToImageRequestInput =
  FalAlibabaQwenImage3TextToImageRequest;
export type FalAlibabaQwenImage3TextToImageParsedRequest = z.output<
  typeof FalAlibabaQwenImage3TextToImageRequestSchema
>;
export type FalAlibabaQwenImage3EditParams = z.infer<
  typeof FalAlibabaQwenImage3EditRequestSchema
>;
export type FalAlibabaQwenImage3EditRequest = z.input<
  typeof FalAlibabaQwenImage3EditRequestSchema
>;
export type FalAlibabaQwenImage3EditRequestInput =
  FalAlibabaQwenImage3EditRequest;
export type FalAlibabaQwenImage3EditParsedRequest = z.output<
  typeof FalAlibabaQwenImage3EditRequestSchema
>;
export type FalWan3p0TextToVideoParams = z.infer<
  typeof FalWan3p0TextToVideoRequestSchema
>;
export type FalWan3p0TextToVideoRequest = z.input<
  typeof FalWan3p0TextToVideoRequestSchema
>;
export type FalWan3p0TextToVideoRequestInput = FalWan3p0TextToVideoRequest;
export type FalWan3p0TextToVideoParsedRequest = z.output<
  typeof FalWan3p0TextToVideoRequestSchema
>;
export type FalWan3p0ImageToVideoParams = z.infer<
  typeof FalWan3p0ImageToVideoRequestSchema
>;
export type FalWan3p0ImageToVideoRequest = z.input<
  typeof FalWan3p0ImageToVideoRequestSchema
>;
export type FalWan3p0ImageToVideoRequestInput = FalWan3p0ImageToVideoRequest;
export type FalWan3p0ImageToVideoParsedRequest = z.output<
  typeof FalWan3p0ImageToVideoRequestSchema
>;
export type FalWan3p0ReferenceToVideoParams = z.infer<
  typeof FalWan3p0ReferenceToVideoRequestSchema
>;
export type FalWan3p0ReferenceToVideoRequest = z.input<
  typeof FalWan3p0ReferenceToVideoRequestSchema
>;
export type FalWan3p0ReferenceToVideoRequestInput =
  FalWan3p0ReferenceToVideoRequest;
export type FalWan3p0ReferenceToVideoParsedRequest = z.output<
  typeof FalWan3p0ReferenceToVideoRequestSchema
>;
export type FalMinimaxH3TextToVideoParams = z.infer<
  typeof FalMinimaxH3TextToVideoRequestSchema
>;
export type FalMinimaxH3TextToVideoRequest = z.input<
  typeof FalMinimaxH3TextToVideoRequestSchema
>;
export type FalMinimaxH3TextToVideoRequestInput =
  FalMinimaxH3TextToVideoRequest;
export type FalMinimaxH3TextToVideoParsedRequest = z.output<
  typeof FalMinimaxH3TextToVideoRequestSchema
>;
export type FalMinimaxH3TextToVideoLoraParams = z.infer<
  typeof FalMinimaxH3TextToVideoLoraRequestSchema
>;
export type FalMinimaxH3TextToVideoLoraRequest = z.input<
  typeof FalMinimaxH3TextToVideoLoraRequestSchema
>;
export type FalMinimaxH3TextToVideoLoraRequestInput =
  FalMinimaxH3TextToVideoLoraRequest;
export type FalMinimaxH3TextToVideoLoraParsedRequest = z.output<
  typeof FalMinimaxH3TextToVideoLoraRequestSchema
>;
export type FalMinimaxH3ImageToVideoParams = z.infer<
  typeof FalMinimaxH3ImageToVideoRequestSchema
>;
export type FalMinimaxH3ImageToVideoRequest = z.input<
  typeof FalMinimaxH3ImageToVideoRequestSchema
>;
export type FalMinimaxH3ImageToVideoRequestInput =
  FalMinimaxH3ImageToVideoRequest;
export type FalMinimaxH3ImageToVideoParsedRequest = z.output<
  typeof FalMinimaxH3ImageToVideoRequestSchema
>;
export type FalMinimaxH3ImageToVideoLoraParams = z.infer<
  typeof FalMinimaxH3ImageToVideoLoraRequestSchema
>;
export type FalMinimaxH3ImageToVideoLoraRequest = z.input<
  typeof FalMinimaxH3ImageToVideoLoraRequestSchema
>;
export type FalMinimaxH3ImageToVideoLoraRequestInput =
  FalMinimaxH3ImageToVideoLoraRequest;
export type FalMinimaxH3ImageToVideoLoraParsedRequest = z.output<
  typeof FalMinimaxH3ImageToVideoLoraRequestSchema
>;
export type FalMinimaxH3ReferenceToVideoLoraParams = z.infer<
  typeof FalMinimaxH3ReferenceToVideoLoraRequestSchema
>;
export type FalMinimaxH3ReferenceToVideoLoraRequest = z.input<
  typeof FalMinimaxH3ReferenceToVideoLoraRequestSchema
>;
export type FalMinimaxH3ReferenceToVideoLoraRequestInput =
  FalMinimaxH3ReferenceToVideoLoraRequest;
export type FalMinimaxH3ReferenceToVideoLoraParsedRequest = z.output<
  typeof FalMinimaxH3ReferenceToVideoLoraRequestSchema
>;
export type FalMinimaxH3ReferenceToVideoParams = z.infer<
  typeof FalMinimaxH3ReferenceToVideoRequestSchema
>;
export type FalMinimaxH3ReferenceToVideoRequest = z.input<
  typeof FalMinimaxH3ReferenceToVideoRequestSchema
>;
export type FalMinimaxH3ReferenceToVideoRequestInput =
  FalMinimaxH3ReferenceToVideoRequest;
export type FalMinimaxH3ReferenceToVideoParsedRequest = z.output<
  typeof FalMinimaxH3ReferenceToVideoRequestSchema
>;
export type FalWanV2p7TextToImageParams = z.infer<
  typeof FalWanV2p7TextToImageRequestSchema
>;
export type FalWanV2p7TextToImageRequest = z.input<
  typeof FalWanV2p7TextToImageRequestSchema
>;
export type FalWanV2p7TextToImageRequestInput = FalWanV2p7TextToImageRequest;
export type FalWanV2p7TextToImageParsedRequest = z.output<
  typeof FalWanV2p7TextToImageRequestSchema
>;
export type FalWanV2p7EditParams = z.infer<typeof FalWanV2p7EditRequestSchema>;
export type FalWanV2p7EditRequest = z.input<typeof FalWanV2p7EditRequestSchema>;
export type FalWanV2p7EditRequestInput = FalWanV2p7EditRequest;
export type FalWanV2p7EditParsedRequest = z.output<
  typeof FalWanV2p7EditRequestSchema
>;
export type FalWanV2p7TextToVideoParams = z.infer<
  typeof FalWanV2p7TextToVideoRequestSchema
>;
export type FalWanV2p7TextToVideoRequest = z.input<
  typeof FalWanV2p7TextToVideoRequestSchema
>;
export type FalWanV2p7TextToVideoRequestInput = FalWanV2p7TextToVideoRequest;
export type FalWanV2p7TextToVideoParsedRequest = z.output<
  typeof FalWanV2p7TextToVideoRequestSchema
>;
export type FalWanV2p7ImageToVideoParams = z.infer<
  typeof FalWanV2p7ImageToVideoRequestSchema
>;
export type FalWanV2p7ImageToVideoRequest = z.input<
  typeof FalWanV2p7ImageToVideoRequestSchema
>;
export type FalWanV2p7ImageToVideoRequestInput = FalWanV2p7ImageToVideoRequest;
export type FalWanV2p7ImageToVideoParsedRequest = z.output<
  typeof FalWanV2p7ImageToVideoRequestSchema
>;
export type FalWanV2p7ReferenceToVideoParams = z.infer<
  typeof FalWanV2p7ReferenceToVideoRequestSchema
>;
export type FalWanV2p7ReferenceToVideoRequest = z.input<
  typeof FalWanV2p7ReferenceToVideoRequestSchema
>;
export type FalWanV2p7ReferenceToVideoRequestInput =
  FalWanV2p7ReferenceToVideoRequest;
export type FalWanV2p7ReferenceToVideoParsedRequest = z.output<
  typeof FalWanV2p7ReferenceToVideoRequestSchema
>;
export type FalWanV2p7EditVideoParams = z.infer<
  typeof FalWanV2p7EditVideoRequestSchema
>;
export type FalWanV2p7EditVideoRequest = z.input<
  typeof FalWanV2p7EditVideoRequestSchema
>;
export type FalWanV2p7EditVideoRequestInput = FalWanV2p7EditVideoRequest;
export type FalWanV2p7EditVideoParsedRequest = z.output<
  typeof FalWanV2p7EditVideoRequestSchema
>;
export type FalXaiGrokImagineImageParams = z.infer<
  typeof FalXaiGrokImagineImageRequestSchema
>;
export type FalXaiGrokImagineImageRequest = z.input<
  typeof FalXaiGrokImagineImageRequestSchema
>;
export type FalXaiGrokImagineImageRequestInput = FalXaiGrokImagineImageRequest;
export type FalXaiGrokImagineImageParsedRequest = z.output<
  typeof FalXaiGrokImagineImageRequestSchema
>;
export type FalXaiGrokImagineImageV2p0TextToImageParams = z.infer<
  typeof FalXaiGrokImagineImageV2p0TextToImageRequestSchema
>;
export type FalXaiGrokImagineImageV2p0TextToImageRequest = z.input<
  typeof FalXaiGrokImagineImageV2p0TextToImageRequestSchema
>;
export type FalXaiGrokImagineImageV2p0TextToImageRequestInput =
  FalXaiGrokImagineImageV2p0TextToImageRequest;
export type FalXaiGrokImagineImageV2p0TextToImageParsedRequest = z.output<
  typeof FalXaiGrokImagineImageV2p0TextToImageRequestSchema
>;
export type FalXaiGrokImagineImageV2p0EditParams = z.infer<
  typeof FalXaiGrokImagineImageV2p0EditRequestSchema
>;
export type FalXaiGrokImagineImageV2p0EditRequest = z.input<
  typeof FalXaiGrokImagineImageV2p0EditRequestSchema
>;
export type FalXaiGrokImagineImageV2p0EditRequestInput =
  FalXaiGrokImagineImageV2p0EditRequest;
export type FalXaiGrokImagineImageV2p0EditParsedRequest = z.output<
  typeof FalXaiGrokImagineImageV2p0EditRequestSchema
>;
export type FalXaiGrokImagineImageEditParams = z.infer<
  typeof FalXaiGrokImagineImageEditRequestSchema
>;
export type FalXaiGrokImagineImageEditRequest = z.input<
  typeof FalXaiGrokImagineImageEditRequestSchema
>;
export type FalXaiGrokImagineImageEditRequestInput =
  FalXaiGrokImagineImageEditRequest;
export type FalXaiGrokImagineImageEditParsedRequest = z.output<
  typeof FalXaiGrokImagineImageEditRequestSchema
>;
export type FalQwenImageParams = z.infer<typeof FalQwenImageRequestSchema>;
export type FalQwenImageRequest = z.input<typeof FalQwenImageRequestSchema>;
export type FalQwenImageRequestInput = FalQwenImageRequest;
export type FalQwenImageParsedRequest = z.output<
  typeof FalQwenImageRequestSchema
>;
export type FalQwenImageEditParams = z.infer<
  typeof FalQwenImageEditRequestSchema
>;
export type FalQwenImageEditRequest = z.input<
  typeof FalQwenImageEditRequestSchema
>;
export type FalQwenImageEditRequestInput = FalQwenImageEditRequest;
export type FalQwenImageEditParsedRequest = z.output<
  typeof FalQwenImageEditRequestSchema
>;
export type FalGptImage1p5Params = z.infer<typeof FalGptImage1p5RequestSchema>;
export type FalGptImage1p5Request = z.input<typeof FalGptImage1p5RequestSchema>;
export type FalGptImage1p5RequestInput = FalGptImage1p5Request;
export type FalGptImage1p5ParsedRequest = z.output<
  typeof FalGptImage1p5RequestSchema
>;
export type FalGptImage1p5EditParams = z.infer<
  typeof FalGptImage1p5EditRequestSchema
>;
export type FalGptImage1p5EditRequest = z.input<
  typeof FalGptImage1p5EditRequestSchema
>;
export type FalGptImage1p5EditRequestInput = FalGptImage1p5EditRequest;
export type FalGptImage1p5EditParsedRequest = z.output<
  typeof FalGptImage1p5EditRequestSchema
>;
export type FalNanoBananaTextToImageParams = z.infer<
  typeof FalNanoBananaTextToImageRequestSchema
>;
export type FalNanoBananaTextToImageRequest = z.input<
  typeof FalNanoBananaTextToImageRequestSchema
>;
export type FalNanoBananaTextToImageRequestInput =
  FalNanoBananaTextToImageRequest;
export type FalNanoBananaTextToImageParsedRequest = z.output<
  typeof FalNanoBananaTextToImageRequestSchema
>;
export type FalNanoBananaEditParams = z.infer<
  typeof FalNanoBananaEditRequestSchema
>;
export type FalNanoBananaEditRequest = z.input<
  typeof FalNanoBananaEditRequestSchema
>;
export type FalNanoBananaEditRequestInput = FalNanoBananaEditRequest;
export type FalNanoBananaEditParsedRequest = z.output<
  typeof FalNanoBananaEditRequestSchema
>;
export type FalXaiGrokImagineVideoImageToVideoParams = z.infer<
  typeof FalXaiGrokImagineVideoImageToVideoRequestSchema
>;
export type FalXaiGrokImagineVideoImageToVideoRequest = z.input<
  typeof FalXaiGrokImagineVideoImageToVideoRequestSchema
>;
export type FalXaiGrokImagineVideoImageToVideoRequestInput =
  FalXaiGrokImagineVideoImageToVideoRequest;
export type FalXaiGrokImagineVideoImageToVideoParsedRequest = z.output<
  typeof FalXaiGrokImagineVideoImageToVideoRequestSchema
>;
export type FalXaiGrokImagineVideoReferenceToVideoParams = z.infer<
  typeof FalXaiGrokImagineVideoReferenceToVideoRequestSchema
>;
export type FalXaiGrokImagineVideoReferenceToVideoRequest = z.input<
  typeof FalXaiGrokImagineVideoReferenceToVideoRequestSchema
>;
export type FalXaiGrokImagineVideoReferenceToVideoRequestInput =
  FalXaiGrokImagineVideoReferenceToVideoRequest;
export type FalXaiGrokImagineVideoV1p5ReferenceToVideoParams = z.infer<
  typeof FalXaiGrokImagineVideoV1p5ReferenceToVideoRequestSchema
>;
export type FalXaiGrokImagineVideoV1p5ReferenceToVideoRequest = z.input<
  typeof FalXaiGrokImagineVideoV1p5ReferenceToVideoRequestSchema
>;
export type FalXaiGrokImagineVideoV1p5ReferenceToVideoRequestInput =
  FalXaiGrokImagineVideoV1p5ReferenceToVideoRequest;
export type FalXaiGrokImagineVideoV1p5ReferenceToVideoParsedRequest = z.output<
  typeof FalXaiGrokImagineVideoV1p5ReferenceToVideoRequestSchema
>;
export type FalXaiGrokImagineVideoReferenceToVideoParsedRequest = z.output<
  typeof FalXaiGrokImagineVideoReferenceToVideoRequestSchema
>;
export type FalXaiGrokImagineVideoExtendVideoParams = z.infer<
  typeof FalXaiGrokImagineVideoExtendVideoRequestSchema
>;
export type FalXaiGrokImagineVideoExtendVideoRequest = z.input<
  typeof FalXaiGrokImagineVideoExtendVideoRequestSchema
>;
export type FalXaiGrokImagineVideoExtendVideoRequestInput =
  FalXaiGrokImagineVideoExtendVideoRequest;
export type FalXaiGrokImagineVideoExtendVideoParsedRequest = z.output<
  typeof FalXaiGrokImagineVideoExtendVideoRequestSchema
>;
export type FalXaiGrokImagineVideoEditVideoParams = z.infer<
  typeof FalXaiGrokImagineVideoEditVideoRequestSchema
>;
export type FalXaiGrokImagineVideoEditVideoRequest = z.input<
  typeof FalXaiGrokImagineVideoEditVideoRequestSchema
>;
export type FalXaiGrokImagineVideoEditVideoRequestInput =
  FalXaiGrokImagineVideoEditVideoRequest;
export type FalXaiGrokImagineVideoEditVideoParsedRequest = z.output<
  typeof FalXaiGrokImagineVideoEditVideoRequestSchema
>;
export type FalVeo3p1TextToVideoParams = z.infer<
  typeof FalVeo3p1TextToVideoRequestSchema
>;
export type FalVeo3p1TextToVideoRequest = z.input<
  typeof FalVeo3p1TextToVideoRequestSchema
>;
export type FalVeo3p1TextToVideoRequestInput = FalVeo3p1TextToVideoRequest;
export type FalVeo3p1TextToVideoParsedRequest = z.output<
  typeof FalVeo3p1TextToVideoRequestSchema
>;
export type FalVeo3p1ImageToVideoParams = z.infer<
  typeof FalVeo3p1ImageToVideoRequestSchema
>;
export type FalVeo3p1ImageToVideoRequest = z.input<
  typeof FalVeo3p1ImageToVideoRequestSchema
>;
export type FalVeo3p1ImageToVideoRequestInput = FalVeo3p1ImageToVideoRequest;
export type FalVeo3p1ImageToVideoParsedRequest = z.output<
  typeof FalVeo3p1ImageToVideoRequestSchema
>;
export type FalStorageUploadInitiateParams = z.infer<
  typeof FalStorageUploadInitiateRequestSchema
>;
export type FalStorageUploadInitiateMultipartParams = z.infer<
  typeof FalStorageUploadInitiateMultipartRequestSchema
>;
export type FalStorageUploadCompleteMultipartParams = z.infer<
  typeof FalStorageUploadCompleteMultipartRequestSchema
>;
export type FalKlingVideoV3ProImageToVideoParams = z.infer<
  typeof FalKlingVideoV3ProImageToVideoRequestSchema
>;
export type FalKlingVideoV3ProImageToVideoRequest = z.input<
  typeof FalKlingVideoV3ProImageToVideoRequestSchema
>;
export type FalKlingVideoV3ProImageToVideoRequestInput =
  FalKlingVideoV3ProImageToVideoRequest;
export type FalKlingVideoV3ProImageToVideoParsedRequest = z.output<
  typeof FalKlingVideoV3ProImageToVideoRequestSchema
>;
export type FalKlingVideoV3ProTextToVideoParams = z.infer<
  typeof FalKlingVideoV3ProTextToVideoRequestSchema
>;
export type FalKlingVideoV3ProTextToVideoRequest = z.input<
  typeof FalKlingVideoV3ProTextToVideoRequestSchema
>;
export type FalKlingVideoV3ProTextToVideoRequestInput =
  FalKlingVideoV3ProTextToVideoRequest;
export type FalKlingVideoV3ProTextToVideoParsedRequest = z.output<
  typeof FalKlingVideoV3ProTextToVideoRequestSchema
>;
export type FalKlingVideoV3StandardImageToVideoParams = z.infer<
  typeof FalKlingVideoV3StandardImageToVideoRequestSchema
>;
export type FalKlingVideoV3StandardImageToVideoRequest = z.input<
  typeof FalKlingVideoV3StandardImageToVideoRequestSchema
>;
export type FalKlingVideoV3StandardImageToVideoRequestInput =
  FalKlingVideoV3StandardImageToVideoRequest;
export type FalKlingVideoV3StandardImageToVideoParsedRequest = z.output<
  typeof FalKlingVideoV3StandardImageToVideoRequestSchema
>;
export type FalKlingVideoV3StandardTextToVideoParams = z.infer<
  typeof FalKlingVideoV3StandardTextToVideoRequestSchema
>;
export type FalKlingVideoV3StandardTextToVideoRequest = z.input<
  typeof FalKlingVideoV3StandardTextToVideoRequestSchema
>;
export type FalKlingVideoV3StandardTextToVideoRequestInput =
  FalKlingVideoV3StandardTextToVideoRequest;
export type FalKlingVideoV3StandardTextToVideoParsedRequest = z.output<
  typeof FalKlingVideoV3StandardTextToVideoRequestSchema
>;
export type FalHunyuanImageV3InstructEditParams = z.infer<
  typeof FalHunyuanImageV3InstructEditRequestSchema
>;
export type FalHunyuanImageV3InstructEditRequest = z.input<
  typeof FalHunyuanImageV3InstructEditRequestSchema
>;
export type FalHunyuanImageV3InstructEditRequestInput =
  FalHunyuanImageV3InstructEditRequest;
export type FalHunyuanImageV3InstructEditParsedRequest = z.output<
  typeof FalHunyuanImageV3InstructEditRequestSchema
>;

// ---------------------------------------------------------------------------
// Kling Video o3 4k image-to-video
// ---------------------------------------------------------------------------

export const FalKlingVideoO3p4kImageToVideoRequestSchema = z.object({
  prompt: z.string().optional(),
  image_url: z.string(),
  end_image_url: z.string().optional(),
  duration: z
    .enum([
      "3",
      "4",
      "5",
      "6",
      "7",
      "8",
      "9",
      "10",
      "11",
      "12",
      "13",
      "14",
      "15",
    ])
    .optional(),
  generate_audio: z.boolean().optional(),
  multi_prompt: z
    .array(
      z.object({
        prompt: z.string(),
        duration: z.string().optional(),
      })
    )
    .optional(),
  shot_type: z.string().optional(),
});

export type FalKlingVideoO3p4kImageToVideoParams = z.infer<
  typeof FalKlingVideoO3p4kImageToVideoRequestSchema
>;
export type FalKlingVideoO3p4kImageToVideoRequest = z.input<
  typeof FalKlingVideoO3p4kImageToVideoRequestSchema
>;
export type FalKlingVideoO3p4kImageToVideoRequestInput =
  FalKlingVideoO3p4kImageToVideoRequest;
export type FalKlingVideoO3p4kImageToVideoParsedRequest = z.output<
  typeof FalKlingVideoO3p4kImageToVideoRequestSchema
>;

// ---------------------------------------------------------------------------
// Kling Video o3 4k reference-to-video
// ---------------------------------------------------------------------------

export const FalKlingVideoO3p4kReferenceToVideoRequestSchema = z.object({
  prompt: z.string().optional(),
  multi_prompt: z
    .array(
      z.object({
        prompt: z.string(),
        duration: z.string().optional(),
      })
    )
    .optional(),
  start_image_url: z.string().optional(),
  end_image_url: z.string().optional(),
  image_urls: z.array(z.string()).optional(),
  elements: z
    .array(
      z.object({
        frontal_image_url: z.string().optional(),
        reference_image_urls: z.array(z.string()).optional(),
        video_url: z.string().optional(),
        voice_id: z.string().optional(),
      })
    )
    .optional(),
  generate_audio: z.boolean().optional(),
  duration: z
    .enum([
      "3",
      "4",
      "5",
      "6",
      "7",
      "8",
      "9",
      "10",
      "11",
      "12",
      "13",
      "14",
      "15",
    ])
    .optional(),
  shot_type: z.string().optional(),
  aspect_ratio: z.enum(["16:9", "9:16", "1:1"]).optional(),
});

export type FalKlingVideoO3p4kReferenceToVideoParams = z.infer<
  typeof FalKlingVideoO3p4kReferenceToVideoRequestSchema
>;
export type FalKlingVideoO3p4kReferenceToVideoRequest = z.input<
  typeof FalKlingVideoO3p4kReferenceToVideoRequestSchema
>;
export type FalKlingVideoO3p4kReferenceToVideoRequestInput =
  FalKlingVideoO3p4kReferenceToVideoRequest;
export type FalKlingVideoO3p4kReferenceToVideoParsedRequest = z.output<
  typeof FalKlingVideoO3p4kReferenceToVideoRequestSchema
>;

// ---------------------------------------------------------------------------
// Kling Video o3 4k text-to-video
// ---------------------------------------------------------------------------

export const FalKlingVideoO3p4kTextToVideoRequestSchema = z.object({
  prompt: z.string().optional(),
  duration: z
    .enum([
      "3",
      "4",
      "5",
      "6",
      "7",
      "8",
      "9",
      "10",
      "11",
      "12",
      "13",
      "14",
      "15",
    ])
    .optional(),
  aspect_ratio: z.enum(["16:9", "9:16", "1:1"]).optional(),
  generate_audio: z.boolean().optional(),
  multi_prompt: z
    .array(
      z.object({
        prompt: z.string(),
        duration: z.string().optional(),
      })
    )
    .optional(),
  shot_type: z.string().optional(),
});

export type FalKlingVideoO3p4kTextToVideoParams = z.infer<
  typeof FalKlingVideoO3p4kTextToVideoRequestSchema
>;
export type FalKlingVideoO3p4kTextToVideoRequest = z.input<
  typeof FalKlingVideoO3p4kTextToVideoRequestSchema
>;
export type FalKlingVideoO3p4kTextToVideoRequestInput =
  FalKlingVideoO3p4kTextToVideoRequest;
export type FalKlingVideoO3p4kTextToVideoParsedRequest = z.output<
  typeof FalKlingVideoO3p4kTextToVideoRequestSchema
>;

// ---------------------------------------------------------------------------
// FLUX 3 (Black Forest Labs)
// ---------------------------------------------------------------------------

const Flux3AspectRatioSchema = z.enum([
  "auto",
  "21:9",
  "2:1",
  "16:9",
  "4:3",
  "1:1",
  "3:4",
  "9:16",
]);

// 1440p is the card's 2K tier and 2160p its 4K tier. Text-to-video and
// image-to-video publish prices for both; the other video operations accept
// the same enum and price only 720p and 1080p.
const Flux3ResolutionSchema = z.enum(["720p", "1080p", "1440p", "2160p"]);

const Flux3DurationSchema = z.union([
  z.literal("auto"),
  z.number().int().min(5).max(20),
]);

const Flux3NumericDurationSchema = z.number().int().min(5).max(20);

const Flux3VideoRequestBaseSchema = z.object({
  prompt: z.string(),
  aspect_ratio: Flux3AspectRatioSchema.optional(),
  duration: Flux3DurationSchema.optional(),
  generate_audio: z.boolean().optional(),
  resolution: Flux3ResolutionSchema.optional(),
  safety_tolerance: z.number().int().min(0).max(4).optional(),
});

export const FalFlux3TextToVideoRequestSchema = Flux3VideoRequestBaseSchema;

export type FalFlux3TextToVideoParams = z.infer<
  typeof FalFlux3TextToVideoRequestSchema
>;
export type FalFlux3TextToVideoRequest = z.input<
  typeof FalFlux3TextToVideoRequestSchema
>;
export type FalFlux3TextToVideoRequestInput = FalFlux3TextToVideoRequest;
export type FalFlux3TextToVideoParsedRequest = z.output<
  typeof FalFlux3TextToVideoRequestSchema
>;

// FLUX 3 draft enhancement. Queue OpenAPI read 2026-10-30.
// Docs: https://fal.ai/models/blackforestlabs/flux-3/draft-enhance/api
export const FalFlux3DraftEnhanceRequestSchema = z.object({
  draft_cache_url: z
    .string()
    .describe(
      "URL or data URI of the encrypted draft cache bundle to enhance."
    ),
  safety_tolerance: z.number().int().min(0).max(4).default(2),
});
export type FalFlux3DraftEnhanceRequest = z.input<
  typeof FalFlux3DraftEnhanceRequestSchema
>;
export type FalFlux3DraftEnhanceRequestInput = FalFlux3DraftEnhanceRequest;
export type FalFlux3DraftEnhanceParsedRequest = z.output<
  typeof FalFlux3DraftEnhanceRequestSchema
>;

// FLUX 3 draft text-to-video. Queue OpenAPI read 2026-10-30.
// Drafts are 720p; duration defaults to auto, so paid calls should pin it.
// Docs: https://fal.ai/models/blackforestlabs/flux-3/text-to-video/draft/api
export const FalFlux3TextToVideoDraftRequestSchema = z.object({
  prompt: z.string(),
  aspect_ratio: Flux3AspectRatioSchema.default("auto"),
  duration: Flux3DurationSchema.default("auto"),
  generate_audio: z.boolean().default(true),
  safety_tolerance: z.number().int().min(0).max(4).default(2),
});

export type FalFlux3TextToVideoDraftRequest = z.input<
  typeof FalFlux3TextToVideoDraftRequestSchema
>;
export type FalFlux3TextToVideoDraftRequestInput =
  FalFlux3TextToVideoDraftRequest;
export type FalFlux3TextToVideoDraftParsedRequest = z.output<
  typeof FalFlux3TextToVideoDraftRequestSchema
>;

// FLUX 3 draft image-to-video. Queue OpenAPI read 2026-10-30.
// Docs: https://fal.ai/models/blackforestlabs/flux-3/image-to-video/draft/api
export const FalFlux3ImageToVideoDraftRequestSchema =
  FalFlux3TextToVideoDraftRequestSchema.extend({
    image_url: z
      .string()
      .describe("URL or data URI of the opening keyframe image."),
  });

export type FalFlux3ImageToVideoDraftRequest = z.input<
  typeof FalFlux3ImageToVideoDraftRequestSchema
>;
export type FalFlux3ImageToVideoDraftRequestInput =
  FalFlux3ImageToVideoDraftRequest;
export type FalFlux3ImageToVideoDraftParsedRequest = z.output<
  typeof FalFlux3ImageToVideoDraftRequestSchema
>;

// FLUX 3 draft extend-video. Queue OpenAPI read 2026-10-30.
// Docs: https://fal.ai/models/blackforestlabs/flux-3/extend-video/draft/api
export const FalFlux3ExtendVideoDraftRequestSchema =
  FalFlux3TextToVideoDraftRequestSchema.extend({
    video_url: z
      .string()
      .describe("URL or data URI of the source MP4, at most 50 MiB."),
  });

export type FalFlux3ExtendVideoDraftRequest = z.input<
  typeof FalFlux3ExtendVideoDraftRequestSchema
>;
export type FalFlux3ExtendVideoDraftRequestInput =
  FalFlux3ExtendVideoDraftRequest;
export type FalFlux3ExtendVideoDraftParsedRequest = z.output<
  typeof FalFlux3ExtendVideoDraftRequestSchema
>;

// FLUX 3 draft first-last-frame-to-video. Queue OpenAPI read 2026-10-30.
// Docs: https://fal.ai/models/blackforestlabs/flux-3/first-last-frame-to-video/draft/api
export const FalFlux3FirstLastFrameToVideoDraftRequestSchema =
  FalFlux3TextToVideoDraftRequestSchema.extend({
    duration: Flux3NumericDurationSchema.default(5),
    end_image_url: z
      .string()
      .describe("URL or data URI of the final keyframe image."),
    start_image_url: z
      .string()
      .describe("URL or data URI of the opening keyframe image."),
  });

export type FalFlux3FirstLastFrameToVideoDraftRequest = z.input<
  typeof FalFlux3FirstLastFrameToVideoDraftRequestSchema
>;
export type FalFlux3FirstLastFrameToVideoDraftRequestInput =
  FalFlux3FirstLastFrameToVideoDraftRequest;
export type FalFlux3FirstLastFrameToVideoDraftParsedRequest = z.output<
  typeof FalFlux3FirstLastFrameToVideoDraftRequestSchema
>;

export const FalFlux3ImageToVideoRequestSchema =
  Flux3VideoRequestBaseSchema.extend({
    image_url: z.string(),
  });

export type FalFlux3ImageToVideoParams = z.infer<
  typeof FalFlux3ImageToVideoRequestSchema
>;
export type FalFlux3ImageToVideoRequest = z.input<
  typeof FalFlux3ImageToVideoRequestSchema
>;
export type FalFlux3ImageToVideoRequestInput = FalFlux3ImageToVideoRequest;
export type FalFlux3ImageToVideoParsedRequest = z.output<
  typeof FalFlux3ImageToVideoRequestSchema
>;

export const FalFlux3FirstLastFrameToVideoRequestSchema =
  Flux3VideoRequestBaseSchema.extend({
    duration: Flux3NumericDurationSchema.optional(),
    start_image_url: z.string(),
    end_image_url: z.string(),
  });

export type FalFlux3FirstLastFrameToVideoParams = z.infer<
  typeof FalFlux3FirstLastFrameToVideoRequestSchema
>;
export type FalFlux3FirstLastFrameToVideoRequest = z.input<
  typeof FalFlux3FirstLastFrameToVideoRequestSchema
>;
export type FalFlux3FirstLastFrameToVideoRequestInput =
  FalFlux3FirstLastFrameToVideoRequest;
export type FalFlux3FirstLastFrameToVideoParsedRequest = z.output<
  typeof FalFlux3FirstLastFrameToVideoRequestSchema
>;

export const FalFlux3KeyframeSchema = z.object({
  image_url: z.string(),
  frame_index: z.number().int().min(0),
});

const Flux3KeyframesSchema = z.array(FalFlux3KeyframeSchema).min(1).max(10);

// FLUX 3 draft keyframes-to-video. Queue OpenAPI read 2026-10-30.
// Docs: https://fal.ai/models/blackforestlabs/flux-3/keyframes-to-video/draft/api
export const FalFlux3KeyframesToVideoDraftRequestSchema =
  FalFlux3TextToVideoDraftRequestSchema.extend({
    duration: Flux3NumericDurationSchema.default(5),
    keyframes: Flux3KeyframesSchema,
  }).superRefine((request, ctx) => {
    const seen = new Set<number>();
    request.keyframes.forEach((keyframe, index) => {
      if (seen.has(keyframe.frame_index)) {
        ctx.addIssue({
          code: "custom",
          path: ["keyframes", index, "frame_index"],
          message: "Keyframe positions must be unique.",
        });
      }
      seen.add(keyframe.frame_index);
      if (keyframe.frame_index > request.duration * 24) {
        ctx.addIssue({
          code: "custom",
          path: ["keyframes", index, "frame_index"],
          message: "Keyframe position must not exceed duration * 24.",
        });
      }
    });
  });

export type FalFlux3KeyframesToVideoDraftRequest = z.input<
  typeof FalFlux3KeyframesToVideoDraftRequestSchema
>;
export type FalFlux3KeyframesToVideoDraftRequestInput =
  FalFlux3KeyframesToVideoDraftRequest;
export type FalFlux3KeyframesToVideoDraftParsedRequest = z.output<
  typeof FalFlux3KeyframesToVideoDraftRequestSchema
>;

export const FalFlux3KeyframesToVideoRequestSchema =
  Flux3VideoRequestBaseSchema.extend({
    duration: Flux3NumericDurationSchema.optional(),
    keyframes: Flux3KeyframesSchema,
  });

export type FalFlux3KeyframesToVideoParams = z.infer<
  typeof FalFlux3KeyframesToVideoRequestSchema
>;
export type FalFlux3KeyframesToVideoRequest = z.input<
  typeof FalFlux3KeyframesToVideoRequestSchema
>;
export type FalFlux3KeyframesToVideoRequestInput =
  FalFlux3KeyframesToVideoRequest;
export type FalFlux3KeyframesToVideoParsedRequest = z.output<
  typeof FalFlux3KeyframesToVideoRequestSchema
>;

export const FalFlux3ExtendVideoRequestSchema =
  Flux3VideoRequestBaseSchema.extend({
    video_url: z.string(),
  });

export type FalFlux3ExtendVideoParams = z.infer<
  typeof FalFlux3ExtendVideoRequestSchema
>;
export type FalFlux3ExtendVideoRequest = z.input<
  typeof FalFlux3ExtendVideoRequestSchema
>;
export type FalFlux3ExtendVideoRequestInput = FalFlux3ExtendVideoRequest;
export type FalFlux3ExtendVideoParsedRequest = z.output<
  typeof FalFlux3ExtendVideoRequestSchema
>;

// ---------------------------------------------------------------------------
// FLUX 3 Max (Black Forest Labs, post-trained by fal)
// Pinned to the live queue OpenAPI read on 2026-10-21. Duration is an
// integer second from 5 to 20 (default 5); "auto" is not accepted.
// reasoning_level and seed are Max-only. safety_tolerance is absent.
// ---------------------------------------------------------------------------

const Flux3MaxAspectRatioSchema = z.enum([
  "auto",
  "21:9",
  "2:1",
  "16:9",
  "4:3",
  "1:1",
  "3:4",
  "9:16",
]);

// The live OpenAPI, re-read 2026-11-25, adds "2K" (1440p) and "4K" (2160p),
// upscaled from the 720p generation. Unlike FLUX 3 ("1440p" / "2160p"), Max
// spells them "2K" and "4K"; the enum is case-sensitive.
const Flux3MaxResolutionSchema = z.enum(["720p", "1080p", "2K", "4K"]);

const Flux3MaxDurationSchema = z.number().int().min(5).max(20);

const Flux3MaxReasoningLevelSchema = z.enum(["low", "high"]);

const Flux3MaxVideoRequestBaseSchema = z.object({
  prompt: z.string().min(1),
  aspect_ratio: Flux3MaxAspectRatioSchema.optional(),
  duration: Flux3MaxDurationSchema.optional(),
  generate_audio: z.boolean().optional(),
  resolution: Flux3MaxResolutionSchema.optional(),
  reasoning_level: Flux3MaxReasoningLevelSchema.optional(),
  seed: z.number().int().nullable().optional(),
});

export const FalFlux3MaxTextToVideoRequestSchema =
  Flux3MaxVideoRequestBaseSchema;

export type FalFlux3MaxAspectRatio = z.infer<typeof Flux3MaxAspectRatioSchema>;
export type FalFlux3MaxResolution = z.infer<typeof Flux3MaxResolutionSchema>;
export type FalFlux3MaxDuration = z.infer<typeof Flux3MaxDurationSchema>;
export type FalFlux3MaxReasoningLevel = z.infer<
  typeof Flux3MaxReasoningLevelSchema
>;

export type FalFlux3MaxTextToVideoParams = z.infer<
  typeof FalFlux3MaxTextToVideoRequestSchema
>;
export type FalFlux3MaxTextToVideoRequest = z.input<
  typeof FalFlux3MaxTextToVideoRequestSchema
>;
export type FalFlux3MaxTextToVideoRequestInput = FalFlux3MaxTextToVideoRequest;
export type FalFlux3MaxTextToVideoParsedRequest = z.output<
  typeof FalFlux3MaxTextToVideoRequestSchema
>;

export const FalFlux3MaxImageToVideoRequestSchema =
  Flux3MaxVideoRequestBaseSchema.extend({
    image_url: z.string(),
    end_image_url: z.string().nullable().optional(),
  });

export type FalFlux3MaxImageToVideoParams = z.infer<
  typeof FalFlux3MaxImageToVideoRequestSchema
>;
export type FalFlux3MaxImageToVideoRequest = z.input<
  typeof FalFlux3MaxImageToVideoRequestSchema
>;
export type FalFlux3MaxImageToVideoRequestInput =
  FalFlux3MaxImageToVideoRequest;
export type FalFlux3MaxImageToVideoParsedRequest = z.output<
  typeof FalFlux3MaxImageToVideoRequestSchema
>;

export const FalFlux3MaxKeyframeSchema = z.object({
  image_url: z.string(),
  frame_index: z.number().int().min(0),
});

export type FalFlux3MaxKeyframe = z.infer<typeof FalFlux3MaxKeyframeSchema>;

export const FalFlux3MaxKeyframesToVideoRequestSchema =
  Flux3MaxVideoRequestBaseSchema.extend({
    keyframes: z.array(FalFlux3MaxKeyframeSchema).min(1).max(10),
  });

export type FalFlux3MaxKeyframesToVideoParams = z.infer<
  typeof FalFlux3MaxKeyframesToVideoRequestSchema
>;
export type FalFlux3MaxKeyframesToVideoRequest = z.input<
  typeof FalFlux3MaxKeyframesToVideoRequestSchema
>;
export type FalFlux3MaxKeyframesToVideoRequestInput =
  FalFlux3MaxKeyframesToVideoRequest;
export type FalFlux3MaxKeyframesToVideoParsedRequest = z.output<
  typeof FalFlux3MaxKeyframesToVideoRequestSchema
>;

export const FalFluxVideoUpscaleRequestSchema = z.object({
  video_url: z.string(),
  upscale_factor: z.number().min(1.5).max(3).optional(),
  creativity: z.union([z.literal(0), z.literal(1)]).optional(),
  prompt: z.string().nullable().optional(),
  safety_tolerance: z.number().int().min(0).max(4).optional(),
});

export type FalFluxVideoUpscaleParams = z.infer<
  typeof FalFluxVideoUpscaleRequestSchema
>;
export type FalFluxVideoUpscaleRequest = z.input<
  typeof FalFluxVideoUpscaleRequestSchema
>;
export type FalFluxVideoUpscaleRequestInput = FalFluxVideoUpscaleRequest;
export type FalFluxVideoUpscaleParsedRequest = z.output<
  typeof FalFluxVideoUpscaleRequestSchema
>;
export type FalOptions = z.infer<typeof FalOptionsSchema>;

// ---------------------------------------------------------------------------
// Endpoint registry — every jsonBody endpoint path (as sent to queue.submit
// as endpoint_id, i.e. without the leading slash) mapped to its request schema
// ---------------------------------------------------------------------------

// Docs: https://fal.ai/models/minimax/h3-max-turbo/extend-video/api
export const FalMinimaxH3MaxTurboExtendVideoRequestSchema = z.object({
  video_url: z
    .string()
    .min(1)
    .describe(
      "Source video URL: 1.625–60 seconds, up to 50 MB, aspect ratio 0.4–2.5"
    ),
  prompt: z.string().min(1).max(50000),
  aspect_ratio: z
    .enum(["auto", "21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])
    .default("auto"),
  enable_prompt_expansion: z.boolean().default(true),
  resolution: z.enum(["480P", "768P", "1080P", "2K"]).default("768P"),
  enable_safety_checker: z.boolean().default(true),
  duration: z
    .number()
    .min(0.71)
    .max(15)
    .default(5)
    .describe(
      "Seconds of new footage; billed independently of source duration"
    ),
  seed: z.number().int().nullable().optional(),
  output: z.enum(["extended", "continuation"]).default("extended"),
  reference_audio_urls: z
    .array(z.string())
    .max(3)
    .optional()
    .describe(
      "Audio references: each 2–15 seconds, at most 15 seconds combined"
    ),
});
export type FalMinimaxH3MaxTurboExtendVideoRequest = z.input<
  typeof FalMinimaxH3MaxTurboExtendVideoRequestSchema
>;
export type FalMinimaxH3MaxTurboExtendVideoRequestInput =
  FalMinimaxH3MaxTurboExtendVideoRequest;
export type FalMinimaxH3MaxTurboExtendVideoParsedRequest = z.output<
  typeof FalMinimaxH3MaxTurboExtendVideoRequestSchema
>;

// Docs: https://fal.ai/models/xai/grok-imagine-video/v1.5/lite/text-to-video/api
export const FalXaiGrokImagineVideoV1p5LiteTextToVideoRequestSchema = z.object({
  prompt: z.string().max(4096),
  duration: z.number().int().min(1).max(15).default(6),
  resolution: z.enum(["480p", "720p", "1080p"]).default("720p"),
  aspect_ratio: z
    .enum(["16:9", "4:3", "3:2", "1:1", "2:3", "3:4", "9:16", "21:9", "5:2"])
    .default("16:9"),
});
export type FalXaiGrokImagineVideoV1p5LiteTextToVideoRequest = z.input<
  typeof FalXaiGrokImagineVideoV1p5LiteTextToVideoRequestSchema
>;
export type FalXaiGrokImagineVideoV1p5LiteTextToVideoRequestInput =
  FalXaiGrokImagineVideoV1p5LiteTextToVideoRequest;
export type FalXaiGrokImagineVideoV1p5LiteTextToVideoParsedRequest = z.output<
  typeof FalXaiGrokImagineVideoV1p5LiteTextToVideoRequestSchema
>;

// Docs: https://fal.ai/models/minimax/h3-max/recast/api
export const FalMinimaxH3MaxRecastRequestSchema = z
  .object({
    video_url: z
      .string()
      .describe(
        "Source video: 5–30 seconds, no individual shot longer than 15 seconds"
      ),
    reference_image_urls: z
      .array(z.string())
      .min(1)
      .max(4)
      .describe(
        "One reference photo per new person, replacing main people left to right by default"
      ),
    resolution: z.enum(["768P", "1080P"]).default("1080P"),
    prompt: z.string().max(2000).nullable().optional(),
    seed: z.number().int().min(0).nullable().optional(),
  })
  .strict();
export type FalMinimaxH3MaxRecastRequest = z.input<
  typeof FalMinimaxH3MaxRecastRequestSchema
>;
export type FalMinimaxH3MaxRecastRequestInput = FalMinimaxH3MaxRecastRequest;
export type FalMinimaxH3MaxRecastParsedRequest = z.output<
  typeof FalMinimaxH3MaxRecastRequestSchema
>;

// Docs: https://fal.ai/models/blackforestlabs/flux-3/edit-image/api
export const FalFlux3EditImageRequestSchema = z.object({
  prompt: z.string(),
  image_urls: z
    .array(z.string())
    .min(1)
    .max(10)
    .describe(
      "Reference URLs or data URIs: at least 256 pixels per dimension and at most 4 MP; first image controls auto aspect ratio"
    ),
  aspect_ratio: z
    .enum([
      "auto",
      "21:9",
      "2:1",
      "16:9",
      "3:2",
      "7:5",
      "4:3",
      "5:4",
      "1:1",
      "4:5",
      "3:4",
      "5:7",
      "2:3",
      "9:16",
      "1:2",
    ])
    .default("auto"),
  resolution: z
    .enum(["512sq", "768sq", "1k", "1.5k", "2k", "4k"])
    .default("1k"),
  enable_prompt_expansion: z.boolean().default(false),
  safety_tolerance: z.number().int().min(0).max(4).default(2),
  output_format: z.enum(["jpeg", "png"]).default("jpeg"),
  sync_mode: z.boolean().default(false),
  version: z.literal("latest").default("latest"),
});
export type FalFlux3EditImageRequest = z.input<
  typeof FalFlux3EditImageRequestSchema
>;
export type FalFlux3EditImageRequestInput = FalFlux3EditImageRequest;
export type FalFlux3EditImageParsedRequest = z.output<
  typeof FalFlux3EditImageRequestSchema
>;

// Docs: https://fal.ai/models/blackforestlabs/flux-3/text-to-image/api
export const FalFlux3TextToImageRequestSchema =
  FalFlux3EditImageRequestSchema.omit({ image_urls: true });
export type FalFlux3TextToImageRequest = z.input<
  typeof FalFlux3TextToImageRequestSchema
>;
export type FalFlux3TextToImageRequestInput = FalFlux3TextToImageRequest;
export type FalFlux3TextToImageParsedRequest = z.output<
  typeof FalFlux3TextToImageRequestSchema
>;

// ---------------------------------------------------------------------------
// Black Forest Labs FLUX 3.1 Image (Quality) text-to-image
// ---------------------------------------------------------------------------

// Queue OpenAPI read 2026-12-03
// (sha256 8525af48a4a3c31f582e64f8fbf11fd8ca9f8afbd04cf75dbdc8f3bd8c27f0d2).
// Docs: https://fal.ai/models/blackforestlabs/flux-3.1/text-to-image/api
export const FalFlux3p1BoxSchema = z.object({
  x_min: z
    .number()
    .min(0)
    .max(1)
    .describe("Left edge as a fraction of the image width (0-1)."),
  y_min: z
    .number()
    .min(0)
    .max(1)
    .describe("Top edge as a fraction of the image height (0-1)."),
  x_max: z
    .number()
    .min(0)
    .max(1)
    .describe("Right edge as a fraction of the image width (0-1)."),
  y_max: z
    .number()
    .min(0)
    .max(1)
    .describe("Bottom edge as a fraction of the image height (0-1)."),
});
export type FalFlux3p1Box = z.input<typeof FalFlux3p1BoxSchema>;

export const FalFlux3p1BoundingBoxSchema = z.object({
  label: z
    .string()
    .max(64)
    .regex(/^[A-Za-z][A-Za-z0-9_]*$/)
    .nullable()
    .optional()
    .describe(
      "Short name for the object in this box, e.g. `fox`. Write `<fox>` in the prompt to tie the box to those words; a box the prompt doesn't name is added to the scene. Defaults to `obj_<n>`."
    ),
  description: z
    .string()
    .max(500)
    .describe("What to draw in this box: the object and its look."),
  box: FalFlux3p1BoxSchema.describe(
    "Where the object goes in the output image."
  ),
});
export type FalFlux3p1BoundingBox = z.input<typeof FalFlux3p1BoundingBoxSchema>;

export const FalFlux3p1TextToImageRequestSchema = z.object({
  prompt: z.string().describe("The prompt to generate an image from."),
  bounding_boxes: z
    .array(FalFlux3p1BoundingBoxSchema)
    .max(32)
    .nullable()
    .optional()
    .describe(
      "Optional layout: draw each described object inside its box. Box edges are fractions of the image size, with (0, 0) at the top-left. Name boxes in the prompt by label, e.g. `A red fox <fox> sits under a red umbrella <umbrella>`."
    ),
  aspect_ratio: z
    .enum([
      "auto",
      "21:9",
      "2:1",
      "16:9",
      "3:2",
      "7:5",
      "4:3",
      "5:4",
      "1:1",
      "4:5",
      "3:4",
      "5:7",
      "2:3",
      "9:16",
      "1:2",
    ])
    .default("auto")
    .describe(
      "Output aspect ratio. Auto uses the first reference image when editing."
    ),
  resolution: z
    .enum(["1k", "2k", "4k"])
    .default("1k")
    .describe("Output resolution tier."),
  enable_prompt_expansion: z
    .boolean()
    .default(false)
    .describe(
      "Expand the prompt while preserving its intent and reference roles."
    ),
  safety_tolerance: z
    .number()
    .int()
    .min(0)
    .max(4)
    .default(2)
    .describe("Safety tolerance, from 0 (strictest) to 4."),
  output_format: z
    .enum(["jpeg", "png"])
    .default("jpeg")
    .describe("The format of the generated image."),
  sync_mode: z
    .boolean()
    .default(false)
    .describe(
      "Return the image as a data URI instead of storing it in request history."
    ),
  version: z.literal("latest").default("latest").describe("The model version."),
});
export type FalFlux3p1TextToImageParams = z.infer<
  typeof FalFlux3p1TextToImageRequestSchema
>;
export type FalFlux3p1TextToImageRequest = z.input<
  typeof FalFlux3p1TextToImageRequestSchema
>;
export type FalFlux3p1TextToImageRequestInput = FalFlux3p1TextToImageRequest;
export type FalFlux3p1TextToImageParsedRequest = z.output<
  typeof FalFlux3p1TextToImageRequestSchema
>;

// The Fast and Quality text-to-image OpenAPI contracts share the same fields.
export const FalFlux3p1FastTextToImageRequestSchema =
  FalFlux3p1TextToImageRequestSchema;
export type FalFlux3p1FastTextToImageParams = z.infer<
  typeof FalFlux3p1FastTextToImageRequestSchema
>;
export type FalFlux3p1FastTextToImageRequest = z.input<
  typeof FalFlux3p1FastTextToImageRequestSchema
>;
export type FalFlux3p1FastTextToImageRequestInput =
  FalFlux3p1FastTextToImageRequest;
export type FalFlux3p1FastTextToImageParsedRequest = z.output<
  typeof FalFlux3p1FastTextToImageRequestSchema
>;

// ---------------------------------------------------------------------------
// Black Forest Labs FLUX 3.1 Video (Quality) text-to-video
// ---------------------------------------------------------------------------

// FLUX 3.1 Video adds 9:21 to the FLUX 3 aspect ratios.
const Flux3p1VideoAspectRatioSchema = z.enum([
  "auto",
  "21:9",
  "2:1",
  "16:9",
  "4:3",
  "1:1",
  "3:4",
  "9:16",
  "9:21",
]);

// Queue OpenAPI read 2026-12-16
// (sha256 7e250d8006d57309c6e57ab3896a3755fce956d36af1b7d88ce3bd157bf0ae90).
// Free 422 probes the same day showed one rule the OpenAPI omits: an empty
// or whitespace-only prompt is refused ("Prompt cannot be empty or contain
// only whitespace"), which the `\S` pattern restates. They also confirmed
// that fal enforces the aspect ratio, resolution and duration enums, a
// whole-number safety_tolerance from 0 to 4, and ignores unknown keys such
// as generate_audio: the output always has sound.
// Docs: https://fal.ai/models/blackforestlabs/flux-3.1/text-to-video/api
export const FalFlux3p1TextToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .regex(/\S/, "Prompt cannot be empty or contain only whitespace")
    .describe(
      "The text prompt describing the video to generate (subjects, action, camera, and sound)."
    ),
  aspect_ratio: Flux3p1VideoAspectRatioSchema.default("auto").describe(
    "Aspect ratio of the generated video. `auto` chooses based on the prompt and inputs."
  ),
  resolution: Flux3ResolutionSchema.default("720p").describe(
    "Resolution of the generated video. `1080p`, `1440p`, and `2160p` (4K) are generated at 720p and finished by the video upscaler."
  ),
  duration: Flux3DurationSchema.default("auto").describe(
    "Duration of the generated video in whole seconds (5 to 20), or `auto` to let the model pick."
  ),
  safety_tolerance: z
    .number()
    .int()
    .min(0)
    .max(4)
    .default(2)
    .describe(
      "The safety tolerance level for the generated video. 0 is the strictest and 4 is the most permissive."
    ),
});
export type FalFlux3p1TextToVideoRequest = z.input<
  typeof FalFlux3p1TextToVideoRequestSchema
>;
export type FalFlux3p1TextToVideoRequestInput = FalFlux3p1TextToVideoRequest;
export type FalFlux3p1TextToVideoParsedRequest = z.output<
  typeof FalFlux3p1TextToVideoRequestSchema
>;

// ---------------------------------------------------------------------------
// Black Forest Labs FLUX 3.1 Video Fast text-to-video
// ---------------------------------------------------------------------------

// Queue OpenAPI read 2026-12-16
// (sha256 9ebc19689371167fe9f292a8541cedf277ef074b8e280a25c0604ce83497df23):
// the same fields, defaults and enums as the Quality text-to-video input.
// Free 422 probes the same day matched Quality's: an empty or whitespace-only
// prompt is refused, the enums and a whole-number safety_tolerance from 0 to 4
// are enforced, and unknown keys such as generate_audio are ignored.
// Docs: https://fal.ai/models/blackforestlabs/flux-3.1/fast/text-to-video/api
export const FalFlux3p1FastTextToVideoRequestSchema =
  FalFlux3p1TextToVideoRequestSchema;
export type FalFlux3p1FastTextToVideoRequest = z.input<
  typeof FalFlux3p1FastTextToVideoRequestSchema
>;
export type FalFlux3p1FastTextToVideoRequestInput =
  FalFlux3p1FastTextToVideoRequest;
export type FalFlux3p1FastTextToVideoParsedRequest = z.output<
  typeof FalFlux3p1FastTextToVideoRequestSchema
>;

// ---------------------------------------------------------------------------
// Black Forest Labs FLUX 3.1 Video (Quality) image-to-video
// ---------------------------------------------------------------------------

// Queue OpenAPI read 2026-12-16
// (sha256 27253425b961ec0535c564256416a66c8ae2b476542014fb4ee0cb7e259f8036):
// the text-to-video input plus a required image_url, in the OpenAPI's field
// order. Free 422 probes the same day showed the same blank-prompt rule as
// text-to-video. fal checks only that image_url is a string: empty,
// whitespace and non-URL values pass its validator, so the schema does not
// restrict it further.
// Docs: https://fal.ai/models/blackforestlabs/flux-3.1/image-to-video/api
export const FalFlux3p1ImageToVideoRequestSchema = z.object({
  prompt: FalFlux3p1TextToVideoRequestSchema.shape.prompt,
  image_url: z
    .string()
    .describe(
      "URL or data URI of the opening frame image (PNG, JPEG, or WebP, up to 20 MB)."
    ),
  aspect_ratio: FalFlux3p1TextToVideoRequestSchema.shape.aspect_ratio,
  resolution: FalFlux3p1TextToVideoRequestSchema.shape.resolution,
  duration: FalFlux3p1TextToVideoRequestSchema.shape.duration,
  safety_tolerance: FalFlux3p1TextToVideoRequestSchema.shape.safety_tolerance,
});
export type FalFlux3p1ImageToVideoRequest = z.input<
  typeof FalFlux3p1ImageToVideoRequestSchema
>;
export type FalFlux3p1ImageToVideoRequestInput = FalFlux3p1ImageToVideoRequest;
export type FalFlux3p1ImageToVideoParsedRequest = z.output<
  typeof FalFlux3p1ImageToVideoRequestSchema
>;

// ---------------------------------------------------------------------------
// Black Forest Labs FLUX 3.1 Video Fast image-to-video
// ---------------------------------------------------------------------------

// Queue OpenAPI read 2026-12-16
// (sha256 67dd178804245901cac18e07120c6c627316ac8b79cbd476b76e314b11325366):
// the same fields, defaults and enums as the Quality image-to-video input.
// Free 422 probes the same day matched Quality's: an empty or whitespace-only
// prompt is refused, image_url is checked only as a string (empty, whitespace
// and non-URL values pass validation), the enums and a whole-number
// safety_tolerance from 0 to 4 are enforced, and unknown keys such as
// generate_audio are ignored.
// Docs: https://fal.ai/models/blackforestlabs/flux-3.1/fast/image-to-video/api
export const FalFlux3p1FastImageToVideoRequestSchema =
  FalFlux3p1ImageToVideoRequestSchema;
export type FalFlux3p1FastImageToVideoRequest = z.input<
  typeof FalFlux3p1FastImageToVideoRequestSchema
>;
export type FalFlux3p1FastImageToVideoRequestInput =
  FalFlux3p1FastImageToVideoRequest;
export type FalFlux3p1FastImageToVideoParsedRequest = z.output<
  typeof FalFlux3p1FastImageToVideoRequestSchema
>;

// ---------------------------------------------------------------------------
// Black Forest Labs FLUX 3.1 Video (Quality) reference-to-video
// ---------------------------------------------------------------------------

// Queue OpenAPI read 2026-12-16
// (sha256 a5dcc48163c5233128e9e594a9a82870c3a7925e1d476ffe8f1ae595e485fb34):
// the text-to-video input plus three optional reference lists of up to 8 URLs
// each, in the OpenAPI's field order. Free 422 probes the same day showed the
// same blank-prompt rule as text-to-video and that fal's validator enforces
// each list's 8-item cap and string items, but not the card's rule that the
// references together number 1 to 8: no references, and 9 or 24 across the
// three lists, drew no field error beside the guard's. The OpenAPI marks every
// list optional, so that rule stays prose.
// Docs: https://fal.ai/models/blackforestlabs/flux-3.1/reference-to-video/api
export const FalFlux3p1ReferenceToVideoRequestSchema = z.object({
  prompt: FalFlux3p1TextToVideoRequestSchema.shape.prompt.describe(
    "The text prompt describing the video to generate or how to edit the reference clip. Refer to references by type and 1-based order (`image 1`, `video 1`, `audio 1`)."
  ),
  image_urls: z
    .array(z.string())
    .max(8)
    .optional()
    .describe(
      "Reference images (up to 20 MB each), called `image 1`, `image 2`, and so on. Images, videos, and audio together must number 1 to 8."
    ),
  video_urls: z
    .array(z.string())
    .max(8)
    .optional()
    .describe(
      "Reference MP4 clips (up to 50 MB each; the first 20 seconds are used), called `video 1`, `video 2`, and so on: a clip to edit or to drive motion. Images, videos, and audio together must number 1 to 8."
    ),
  audio_urls: z
    .array(z.string())
    .max(8)
    .optional()
    .describe(
      "Reference audio clips (WAV, MP3, M4A, FLAC, or OGG; up to 20 MB and 60 seconds each; the first 20 seconds are used), called `audio 1`, `audio 2`, and so on. Images, videos, and audio together must number 1 to 8."
    ),
  aspect_ratio: FalFlux3p1TextToVideoRequestSchema.shape.aspect_ratio,
  resolution: FalFlux3p1TextToVideoRequestSchema.shape.resolution,
  duration: FalFlux3p1TextToVideoRequestSchema.shape.duration,
  safety_tolerance: FalFlux3p1TextToVideoRequestSchema.shape.safety_tolerance,
});
export type FalFlux3p1ReferenceToVideoRequest = z.input<
  typeof FalFlux3p1ReferenceToVideoRequestSchema
>;
export type FalFlux3p1ReferenceToVideoRequestInput =
  FalFlux3p1ReferenceToVideoRequest;
export type FalFlux3p1ReferenceToVideoParsedRequest = z.output<
  typeof FalFlux3p1ReferenceToVideoRequestSchema
>;

// ---------------------------------------------------------------------------
// Black Forest Labs FLUX 3.1 Video Fast reference-to-video
// ---------------------------------------------------------------------------

// Queue OpenAPI read 2026-12-16
// (sha256 5165c7c11056591ba787e00b59591455090f6d1081edcdf19d8d176d0bccb802):
// the same fields, defaults, field order and enums as the Quality
// reference-to-video input. Free 422 probes the same day matched Quality's:
// an empty or whitespace-only prompt is refused, each reference list
// (image_urls, video_urls, audio_urls) enforces its 8-item cap and string
// items while cross-list totals (0, 9, or 24) draw no field error beside the
// guard's, the enums and integer safety_tolerance 0..4 are enforced, and
// unknown keys are ignored.
// Docs: https://fal.ai/models/blackforestlabs/flux-3.1/fast/reference-to-video/api
export const FalFlux3p1FastReferenceToVideoRequestSchema =
  FalFlux3p1ReferenceToVideoRequestSchema;
export type FalFlux3p1FastReferenceToVideoRequest = z.input<
  typeof FalFlux3p1FastReferenceToVideoRequestSchema
>;
export type FalFlux3p1FastReferenceToVideoRequestInput =
  FalFlux3p1FastReferenceToVideoRequest;
export type FalFlux3p1FastReferenceToVideoParsedRequest = z.output<
  typeof FalFlux3p1FastReferenceToVideoRequestSchema
>;

// ---------------------------------------------------------------------------
// Black Forest Labs FLUX 3.1 Image (Quality) edit-image
// ---------------------------------------------------------------------------

// Queue OpenAPI read 2026-12-04
// (sha256 f3cd126e9c78a80456dc2bcab506abc03c35f42f7dc188a9d1f5d76c29a2342b).
// Docs: https://fal.ai/models/blackforestlabs/flux-3.1/edit-image/api
export const FalFlux3p1EditBoundingBoxSchema = z.object({
  label: z
    .string()
    .max(64)
    .regex(/^[A-Za-z][A-Za-z0-9_]*$/)
    .nullable()
    .optional()
    .describe(
      "Short name for the object in this box, e.g. `dragon`. Write `<dragon>` in the prompt to tie the box to those words; a box the prompt doesn't name is added to the scene. Defaults to `obj_<n>`."
    ),
  description: z
    .string()
    .max(500)
    .describe("What to draw in this box: the object and its look."),
  box: FalFlux3p1BoxSchema.nullable()
    .optional()
    .describe(
      "Where the object goes in the output image, as on text-to-image. Use instead of `source_box`/`target_box`."
    ),
  source_image_index: z
    .number()
    .int()
    .min(0)
    .nullable()
    .optional()
    .describe(
      "0-based index into `image_urls` of the reference the object comes from. Leave unset for a new object."
    ),
  source_box: FalFlux3p1BoxSchema.nullable()
    .optional()
    .describe(
      "Where the object is in the reference image. Requires `source_image_index`."
    ),
  target_box: FalFlux3p1BoxSchema.nullable()
    .optional()
    .describe(
      "Where the object goes in the output image. Leave unset to remove a referenced object; set both boxes to move or resize it."
    ),
});
export type FalFlux3p1EditBoundingBox = z.input<
  typeof FalFlux3p1EditBoundingBoxSchema
>;

export const FalFlux3p1EditImageRequestSchema = z.object({
  prompt: z.string().describe("The prompt to generate an image from."),
  image_urls: z
    .array(z.string())
    .min(1)
    .max(10)
    .describe(
      "Reference image URLs or data URIs, in image 1 through image 10 order. Each must be at least 256 pixels per dimension. Oversized images are automatically downscaled to at most 4 megapixels while preserving aspect ratio. The first controls auto aspect ratio."
    ),
  bounding_boxes: z
    .array(FalFlux3p1EditBoundingBoxSchema)
    .max(32)
    .nullable()
    .optional()
    .describe(
      "Optional layout, with (0, 0) at the top-left of each image: keep, move, resize or remove objects from the references, or place new ones. Name boxes in the prompt by label, e.g. `<dragon>`."
    ),
  aspect_ratio: z
    .enum([
      "auto",
      "21:9",
      "2:1",
      "16:9",
      "3:2",
      "7:5",
      "4:3",
      "5:4",
      "1:1",
      "4:5",
      "3:4",
      "5:7",
      "2:3",
      "9:16",
      "1:2",
    ])
    .default("auto")
    .describe(
      "Output aspect ratio. Auto uses the first reference image when editing."
    ),
  resolution: z
    .enum(["1k", "2k", "4k"])
    .default("1k")
    .describe("Output resolution tier."),
  enable_prompt_expansion: z
    .boolean()
    .default(false)
    .describe(
      "Expand the prompt while preserving its intent and reference roles."
    ),
  safety_tolerance: z
    .number()
    .int()
    .min(0)
    .max(4)
    .default(2)
    .describe("Safety tolerance, from 0 (strictest) to 4."),
  output_format: z
    .enum(["jpeg", "png"])
    .default("jpeg")
    .describe("The format of the generated image."),
  sync_mode: z
    .boolean()
    .default(false)
    .describe(
      "Return the image as a data URI instead of storing it in request history."
    ),
  version: z.literal("latest").default("latest").describe("The model version."),
});
export type FalFlux3p1EditImageParams = z.infer<
  typeof FalFlux3p1EditImageRequestSchema
>;
export type FalFlux3p1EditImageRequest = z.input<
  typeof FalFlux3p1EditImageRequestSchema
>;
export type FalFlux3p1EditImageRequestInput = FalFlux3p1EditImageRequest;
export type FalFlux3p1EditImageParsedRequest = z.output<
  typeof FalFlux3p1EditImageRequestSchema
>;

// The Fast and Quality edit-image OpenAPI contracts share the same fields.
// Queue OpenAPI read 2026-12-04
// (sha256 890c21e098619b3e6312b746f1ce8dc59aa81f2e8decae87161000f945c1af84).
// Docs: https://fal.ai/models/blackforestlabs/flux-3.1/fast/edit-image/api
export const FalFlux3p1FastEditImageRequestSchema =
  FalFlux3p1EditImageRequestSchema;
export type FalFlux3p1FastEditImageParams = z.infer<
  typeof FalFlux3p1FastEditImageRequestSchema
>;
export type FalFlux3p1FastEditImageRequest = z.input<
  typeof FalFlux3p1FastEditImageRequestSchema
>;
export type FalFlux3p1FastEditImageRequestInput =
  FalFlux3p1FastEditImageRequest;
export type FalFlux3p1FastEditImageParsedRequest = z.output<
  typeof FalFlux3p1FastEditImageRequestSchema
>;

// FLUX 3 Klein (blackforestlabs/flux-3/klein/*): the shapes its LoRA endpoints
// and base trainers share, from each endpoint's queue OpenAPI on 2026-10-28.
// The distilled and base text-to-image LoRA endpoints take one input, as do
// the distilled and base edit LoRA endpoints; the two base trainers differ
// only in the layout of the zip that images_data_url points at.
// Docs: https://fal.ai/models/blackforestlabs/flux-3/klein/base/trainer/api
export const FalFlux3KleinLoraSchema = z.object({
  path: z
    .string()
    .describe(
      "URL to a FLUX 3 Klein LoRA (.safetensors), such as a Klein base trainer lora_file"
    ),
  scale: z.number().min(0).max(4).default(1),
});
export type FalFlux3KleinLora = z.input<typeof FalFlux3KleinLoraSchema>;

// Box edges are fractions of the image size, with (0, 0) at the top-left.
export const FalFlux3KleinBoxSchema = z.object({
  x_min: z.number().min(0).max(1),
  y_min: z.number().min(0).max(1),
  x_max: z.number().min(0).max(1),
  y_max: z.number().min(0).max(1),
});

const Flux3KleinBoxLabelSchema = z
  .string()
  .max(64)
  .regex(/^[A-Za-z][A-Za-z0-9_]*$/)
  .nullable()
  .optional();

export const FalFlux3KleinBoundingBoxSchema = z.object({
  label: Flux3KleinBoxLabelSchema,
  description: z.string().max(500),
  box: FalFlux3KleinBoxSchema,
});

export const FalFlux3KleinEditBoundingBoxSchema = z.object({
  label: Flux3KleinBoxLabelSchema,
  description: z.string().max(500),
  box: FalFlux3KleinBoxSchema.nullable().optional(),
  source_image_index: z.number().int().min(0).nullable().optional(),
  source_box: FalFlux3KleinBoxSchema.nullable().optional(),
  target_box: FalFlux3KleinBoxSchema.nullable().optional(),
});

// x-fal: each side 256 to 4096 pixels, a multiple of 16.
const Flux3KleinSideSchema = z.number().int().min(256).max(4096).multipleOf(16);

export const FalFlux3KleinImageSizeSchema = z.union([
  z.enum([
    "square_hd",
    "square",
    "portrait_4_3",
    "portrait_16_9",
    "landscape_4_3",
    "landscape_16_9",
  ]),
  z.object({ width: Flux3KleinSideSchema, height: Flux3KleinSideSchema }),
]);

// Docs: https://fal.ai/models/blackforestlabs/flux-3/klein/text-to-image/lora/api
export const FalFlux3KleinTextToImageLoraRequestSchema = z.object({
  loras: z.array(FalFlux3KleinLoraSchema).max(3).default([]),
  prompt: z.string(),
  enable_prompt_expansion: z.boolean().default(true),
  seed: z.number().int().nullable().optional(),
  num_images: z.number().int().min(1).max(4).default(1),
  enable_safety_checker: z.boolean().default(true),
  output_format: z.enum(["jpeg", "png", "webp"]).default("png"),
  sync_mode: z.boolean().default(false),
  image_size: FalFlux3KleinImageSizeSchema.default("square_hd"),
  bounding_boxes: z
    .array(FalFlux3KleinBoundingBoxSchema)
    .max(32)
    .nullable()
    .optional(),
});
export type FalFlux3KleinTextToImageLoraRequest = z.input<
  typeof FalFlux3KleinTextToImageLoraRequestSchema
>;
export type FalFlux3KleinTextToImageLoraRequestInput =
  FalFlux3KleinTextToImageLoraRequest;
export type FalFlux3KleinTextToImageLoraParsedRequest = z.output<
  typeof FalFlux3KleinTextToImageLoraRequestSchema
>;

// Docs: https://fal.ai/models/blackforestlabs/flux-3/klein/text-to-image/api
// Its queue OpenAPI Input on 2026-10-28 is the LoRA endpoint's without loras.
export const FalFlux3KleinTextToImageRequestSchema =
  FalFlux3KleinTextToImageLoraRequestSchema.omit({ loras: true });
export type FalFlux3KleinTextToImageRequest = z.input<
  typeof FalFlux3KleinTextToImageRequestSchema
>;
export type FalFlux3KleinTextToImageRequestInput =
  FalFlux3KleinTextToImageRequest;
export type FalFlux3KleinTextToImageParsedRequest = z.output<
  typeof FalFlux3KleinTextToImageRequestSchema
>;

// Docs: https://fal.ai/models/blackforestlabs/flux-3/klein/edit-image/lora/api
export const FalFlux3KleinEditImageLoraRequestSchema =
  FalFlux3KleinTextToImageLoraRequestSchema.extend({
    prompt: z
      .string()
      .describe(
        "A complete caption of the target image with the edit folded in; refer to the references by order"
      ),
    image_urls: z.array(z.string()).min(1).max(10),
    image_size: FalFlux3KleinImageSizeSchema.nullable()
      .optional()
      .describe(
        "Omit to use one reference's own size (at most 4 MP) or the first of several (at most 1 MP)"
      ),
    bounding_boxes: z
      .array(FalFlux3KleinEditBoundingBoxSchema)
      .max(32)
      .nullable()
      .optional(),
  });
export type FalFlux3KleinEditImageLoraRequest = z.input<
  typeof FalFlux3KleinEditImageLoraRequestSchema
>;
export type FalFlux3KleinEditImageLoraRequestInput =
  FalFlux3KleinEditImageLoraRequest;
export type FalFlux3KleinEditImageLoraParsedRequest = z.output<
  typeof FalFlux3KleinEditImageLoraRequestSchema
>;

// Docs: https://fal.ai/models/blackforestlabs/flux-3/klein/edit-image/api
// Its queue OpenAPI Input on 2026-10-28 is the LoRA endpoint's without loras.
export const FalFlux3KleinEditImageRequestSchema =
  FalFlux3KleinEditImageLoraRequestSchema.omit({ loras: true });
export type FalFlux3KleinEditImageRequest = z.input<
  typeof FalFlux3KleinEditImageRequestSchema
>;
export type FalFlux3KleinEditImageRequestInput = FalFlux3KleinEditImageRequest;
export type FalFlux3KleinEditImageParsedRequest = z.output<
  typeof FalFlux3KleinEditImageRequestSchema
>;

// Docs: https://fal.ai/models/blackforestlabs/flux-3/klein/base/trainer/api
export const FalFlux3KleinTrainerRequestSchema = z.object({
  images_data_url: z
    .string()
    .describe(
      "URL to a .zip. base/trainer: images ROOT.png/jpg/jpeg/webp, each with an optional ROOT.txt caption. base/trainer/edit: pairs ROOT_start.EXT (up to 10 as ROOT_start2.EXT ...) and ROOT_end.EXT, with an optional ROOT.txt instruction"
    ),
  trigger_phrase: z
    .string()
    .default("")
    .describe("Caption for every image or pair that ships no .txt file"),
  steps: z.number().int().min(100).max(10000).default(1000),
  learning_rate: z.number().min(0.000001).max(0.01).default(0.0001),
  resolution: z
    .union([z.literal(512), z.literal(768), z.literal(1024)])
    .default(1024),
});
export type FalFlux3KleinTrainerRequest = z.input<
  typeof FalFlux3KleinTrainerRequestSchema
>;
export type FalFlux3KleinTrainerRequestInput = FalFlux3KleinTrainerRequest;
export type FalFlux3KleinTrainerParsedRequest = z.output<
  typeof FalFlux3KleinTrainerRequestSchema
>;

// Docs: https://fal.ai/models/xai/grok-imagine-video/v1.5/lite/image-to-video/api
export const FalXaiGrokImagineVideoV1p5LiteImageToVideoRequestSchema =
  FalXaiGrokImagineVideoV1p5LiteTextToVideoRequestSchema.omit({
    aspect_ratio: true,
  }).extend({ image_url: z.string() });
export type FalXaiGrokImagineVideoV1p5LiteImageToVideoRequest = z.input<
  typeof FalXaiGrokImagineVideoV1p5LiteImageToVideoRequestSchema
>;
export type FalXaiGrokImagineVideoV1p5LiteImageToVideoRequestInput =
  FalXaiGrokImagineVideoV1p5LiteImageToVideoRequest;
export type FalXaiGrokImagineVideoV1p5LiteImageToVideoParsedRequest = z.output<
  typeof FalXaiGrokImagineVideoV1p5LiteImageToVideoRequestSchema
>;

// Docs: https://fal.ai/models/ideogram/v4.5/edit/api
export const FalIdeogramV4p5EditRequestSchema = z
  .object({
    prompt: z.string().min(1).max(10000),
    image_url: z.string(),
    reference_image_urls: z
      .array(z.string())
      .max(4)
      .optional()
      .describe("Up to four references, or three when a mask is provided."),
    mask_url: z
      .string()
      .nullable()
      .optional()
      .describe(
        "Mask matching source dimensions: black edits, white preserves. Both regions must be present."
      ),
    edit_precision: z.enum(["regular", "high"]).default("regular"),
    quality: z.enum(["very_low", "low", "medium", "high"]).default("medium"),
    image_size: z
      .union([
        z.enum([
          "auto",
          "square",
          "square_hd",
          "portrait_4_3",
          "landscape_4_3",
          "portrait_16_9",
          "landscape_16_9",
          "provider_auto",
        ]),
        z
          .object({
            width: z
              .number()
              .int()
              .min(256)
              .max(14142)
              .multipleOf(32)
              .default(512),
            height: z
              .number()
              .int()
              .min(256)
              .max(14142)
              .multipleOf(32)
              .default(512),
          })
          .refine(
            (size) =>
              size.width * size.height <= 4194304 &&
              Math.max(size.width, size.height) /
                Math.min(size.width, size.height) <=
                6,
            {
              message:
                "Custom sizes must have area <=4194304 and aspect ratio <=6:1",
            }
          ),
      ])
      .default("auto")
      .describe(
        "auto preserves source geometry, downscaled by the provider if needed. provider_auto lets Ideogram pick a supported size of about 2K from the sources and prompt. Only unmasked regular edits accept non-auto sizes. Custom dimensions must be multiples of 32, at least 256, with area <=4194304 and aspect ratio <=6:1."
      ),
    num_images: z.number().int().min(1).max(8).default(1),
    seed: z.number().int().nullable().optional(),
    sync_mode: z.boolean().default(false),
  })
  .strict()
  .superRefine((p, ctx) => {
    if (p.mask_url != null && (p.reference_image_urls?.length ?? 0) > 3) {
      ctx.addIssue({
        code: "custom",
        path: ["reference_image_urls"],
        message: "Masked edits allow at most three reference images",
      });
    }
    if (
      (p.mask_url != null || p.edit_precision === "high") &&
      p.image_size !== "auto"
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["image_size"],
        message: "Masked and high-precision edits require image_size auto",
      });
    }
  });
export type FalIdeogramV4p5EditRequest = z.input<
  typeof FalIdeogramV4p5EditRequestSchema
>;
export type FalIdeogramV4p5EditRequestInput = FalIdeogramV4p5EditRequest;
export type FalIdeogramV4p5EditParsedRequest = z.output<
  typeof FalIdeogramV4p5EditRequestSchema
>;

// Docs: https://fal.ai/models/ideogram/v4.5/api
export const FalIdeogramV4p5RequestSchema = z
  .object({
    prompt: z
      .string()
      .min(1)
      .max(10000)
      .describe("The generation or editing prompt."),
    image_size: z
      .union([
        z.object({
          width: z.number().int().gt(0).max(14142).default(512),
          height: z.number().int().gt(0).max(14142).default(512),
        }),
        z.enum([
          "auto",
          "square_hd",
          "square",
          "portrait_4_3",
          "portrait_16_9",
          "landscape_4_3",
          "landscape_16_9",
        ]),
      ])
      .refine(
        (size) =>
          typeof size === "string" ||
          new Set([
            "1024x1024",
            "1152x864",
            "864x1152",
            "1280x720",
            "720x1280",
            "1024x1024",
            "1024x3072",
            "1120x896",
            "1152x2944",
            "1152x864",
            "1248x3328",
            "1248x832",
            "1280x3072",
            "1280x720",
            "1280x800",
            "1296x3168",
            "1440x2560",
            "1440x2880",
            "1440x720",
            "1600x2560",
            "1664x2496",
            "1728x2304",
            "1792x2240",
            "2048x2048",
            "2240x1792",
            "2304x1728",
            "2496x1664",
            "2560x1440",
            "2560x1600",
            "2880x1440",
            "2944x1152",
            "3072x1024",
            "3072x1280",
            "3168x1296",
            "3328x1248",
            "720x1280",
            "720x1440",
            "800x1280",
            "832x1248",
            "864x1152",
            "896x1120",
          ]).has(`${size.width}x${size.height}`),
        { message: "Explicit dimensions must be one of the documented sizes" }
      )
      .default("square_hd")
      .describe(
        "Output size. auto lets the model pick a size of about 2K from the prompt. square is promoted to square_hd (1024x1024). 4:3 presets use 1152x864 or 864x1152; 16:9 presets use 1280x720 or 720x1280. Explicit dimensions must match a supported size: 1024x1024, 1024x3072, 1120x896, 1152x2944, 1152x864, 1248x3328, 1248x832, 1280x3072, 1280x720, 1280x800, 1296x3168, 1440x2560, 1440x2880, 1440x720, 1600x2560, 1664x2496, 1728x2304, 1792x2240, 2048x2048, 2240x1792, 2304x1728, 2496x1664, 2560x1440, 2560x1600, 2880x1440, 2944x1152, 3072x1024, 3072x1280, 3168x1296, 3328x1248, 720x1280, 720x1440, 800x1280, 832x1248, 864x1152, 896x1120"
      ),
    quality: z
      .enum(["low", "medium", "high"])
      .default("medium")
      .describe("Text-to-image quality."),
    enable_prompt_expansion: z
      .boolean()
      .default(true)
      .describe("Enable partner prompt expansion."),
    num_images: z
      .number()
      .int()
      .min(1)
      .max(8)
      .default(1)
      .describe("Number of images to generate."),
    seed: z
      .number()
      .int()
      .nullable()
      .optional()
      .describe("Random seed. Omit to choose automatically."),
    sync_mode: z
      .boolean()
      .default(false)
      .describe("Return image data directly in the response."),
  })
  .strict();
export type FalIdeogramV4p5Request = z.input<
  typeof FalIdeogramV4p5RequestSchema
>;
export type FalIdeogramV4p5RequestInput = FalIdeogramV4p5Request;
export type FalIdeogramV4p5ParsedRequest = z.output<
  typeof FalIdeogramV4p5RequestSchema
>;

// Docs: https://fal.ai/models/minimax/h3-max/insert-video/api
export const FalMinimaxH3MaxInsertVideoRequestSchema = z
  .object({
    video_url: z.string().min(1),
    prompt: z.string().min(1).max(50000).nullable().optional(),
    reference_image_urls: z.array(z.string()).max(9).optional(),
    reference_video_urls: z.array(z.string()).max(3).optional(),
    start_time: z.number().min(1.625).max(60),
    resume_time: z.number().gt(1.625).max(60),
    duration: z.number().min(5).max(13).default(5),
    resolution: z.enum(["480p", "768p"]).default("768p"),
    seed: z.number().int().min(0).max(2147483647).nullable().optional(),
    enable_prompt_expansion: z.boolean().default(true),
    color_match: z.boolean().default(true),
  })
  .strict();
export type FalMinimaxH3MaxInsertVideoRequest = z.input<
  typeof FalMinimaxH3MaxInsertVideoRequestSchema
>;
export type FalMinimaxH3MaxInsertVideoRequestInput =
  FalMinimaxH3MaxInsertVideoRequest;
export type FalMinimaxH3MaxInsertVideoParsedRequest = z.output<
  typeof FalMinimaxH3MaxInsertVideoRequestSchema
>;

// enable_safety_checker re-read from the live queue OpenAPI on 2026-12-11
// (sha256 90a2d1bbdda29dd29928ca6dac1288be5f270d0347ec477fbc9b93e4d379e5bf).
// Docs: https://fal.ai/models/elevenlabs/tts/eleven-v4-turbo/api
export const FalElevenlabsTtsElevenV4TurboRequestSchema = z.object({
  text: z
    .string()
    .min(1)
    .max(5000)
    .describe(
      "The text to convert to speech. Supports audio tags such as [whispering] and IPA pronunciation enclosed in forward slashes."
    ),
  voice: z
    .string()
    .default("Rachel")
    .describe("The voice to use for speech generation"),
  stability: z
    .number()
    .min(0)
    .max(1)
    .default(0.5)
    .describe(
      "Voice stability. Lower values allow more expressive delivery; higher values make delivery more consistent."
    ),
  similarity_boost: z
    .number()
    .min(0)
    .max(1)
    .default(0.75)
    .describe(
      "How closely the output follows the reference voice. Higher values increase similarity but may reduce naturalness."
    ),
  seed: z
    .number()
    .int()
    .min(0)
    .max(4294967295)
    .nullable()
    .optional()
    .describe(
      "Seed for best-effort reproducibility. Identical output is not guaranteed."
    ),
  language_code: z
    .string()
    .nullable()
    .optional()
    .describe(
      "Language code (ISO 639-1) for speech generation and text normalization."
    ),
  output_format: z
    .enum([
      "mp3_22050_32",
      "mp3_44100_32",
      "mp3_44100_64",
      "mp3_44100_96",
      "mp3_44100_128",
      "mp3_44100_192",
      "pcm_8000",
      "pcm_16000",
      "pcm_22050",
      "pcm_24000",
      "pcm_44100",
      "pcm_48000",
      "ulaw_8000",
      "alaw_8000",
      "opus_48000_32",
      "opus_48000_64",
      "opus_48000_96",
      "opus_48000_128",
      "opus_48000_192",
    ])
    .default("mp3_44100_128")
    .describe(
      "Output format of the generated audio. Formatted as codec_sample_rate_bitrate."
    ),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe(
      "Check input content for safety. Disabling requires account authorization."
    ),
  apply_text_normalization: z
    .enum(["auto", "on", "off"])
    .default("auto")
    .describe(
      "Whether to normalize text such as numbers and dates before generation."
    ),
  timestamps: z
    .boolean()
    .default(false)
    .describe(
      "Whether to return character-level timing information with the generated audio."
    ),
});
export type FalElevenlabsTtsElevenV4TurboRequest = z.input<
  typeof FalElevenlabsTtsElevenV4TurboRequestSchema
>;
export type FalElevenlabsTtsElevenV4TurboRequestInput =
  FalElevenlabsTtsElevenV4TurboRequest;
export type FalElevenlabsTtsElevenV4TurboParsedRequest = z.output<
  typeof FalElevenlabsTtsElevenV4TurboRequestSchema
>;

// enable_safety_checker re-read from the live queue OpenAPI on 2026-12-11
// (sha256 9f2c7653cee5a1b9b7a0a94b397ede4fe6e7b9ed0975640fd52351e92da8b180).
// Docs: https://fal.ai/models/elevenlabs/tts/eleven-v4/api
export const FalElevenlabsTtsElevenV4RequestSchema = z.object({
  text: z
    .string()
    .min(1)
    .max(5000)
    .describe(
      "The text to convert to speech. Supports audio tags such as [whispering] and IPA pronunciation enclosed in forward slashes."
    ),
  voice: z
    .string()
    .default("Rachel")
    .describe("The voice to use for speech generation"),
  stability: z
    .number()
    .min(0)
    .max(1)
    .default(0.5)
    .describe(
      "Voice stability. Lower values allow more expressive delivery; higher values make delivery more consistent."
    ),
  similarity_boost: z
    .number()
    .min(0)
    .max(1)
    .default(0.75)
    .describe(
      "How closely the output follows the reference voice. Higher values increase similarity but may reduce naturalness."
    ),
  seed: z
    .number()
    .int()
    .min(0)
    .max(4294967295)
    .nullable()
    .optional()
    .describe(
      "Seed for best-effort reproducibility. Identical output is not guaranteed."
    ),
  language_code: z
    .string()
    .nullable()
    .optional()
    .describe(
      "Language code (ISO 639-1) for speech generation and text normalization."
    ),
  output_format: z
    .enum([
      "mp3_22050_32",
      "mp3_44100_32",
      "mp3_44100_64",
      "mp3_44100_96",
      "mp3_44100_128",
      "mp3_44100_192",
      "pcm_8000",
      "pcm_16000",
      "pcm_22050",
      "pcm_24000",
      "pcm_44100",
      "pcm_48000",
      "ulaw_8000",
      "alaw_8000",
      "opus_48000_32",
      "opus_48000_64",
      "opus_48000_96",
      "opus_48000_128",
      "opus_48000_192",
    ])
    .default("mp3_44100_128")
    .describe(
      "Output format of the generated audio. Formatted as codec_sample_rate_bitrate."
    ),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe(
      "Check input content for safety. Disabling requires account authorization."
    ),
  apply_text_normalization: z
    .enum(["auto", "on", "off"])
    .default("auto")
    .describe(
      "Whether to normalize text such as numbers and dates before generation."
    ),
  timestamps: z
    .boolean()
    .default(false)
    .describe(
      "Whether to return character-level timing information with the generated audio."
    ),
});
export type FalElevenlabsTtsElevenV4Request = z.input<
  typeof FalElevenlabsTtsElevenV4RequestSchema
>;
export type FalElevenlabsTtsElevenV4RequestInput =
  FalElevenlabsTtsElevenV4Request;
export type FalElevenlabsTtsElevenV4ParsedRequest = z.output<
  typeof FalElevenlabsTtsElevenV4RequestSchema
>;

// enable_safety_checker re-read from the live queue OpenAPI on 2026-12-11
// (sha256 e469219bb70fb3272a2af863cafbafddef9a9d6f803f3202b63d9928b612f385).
// Docs: https://fal.ai/models/google/gemini-3.8-flash-tts/api
export const FalGoogleGemini3p8FlashTtsRequestSchema = z
  .object({
    prompt: z
      .string()
      .nullable()
      .optional()
      .describe(
        "Verbatim text for single-speaker speech. Put delivery directions in style_instructions; inline vocal events may use <laugh> or <sigh>. For dialogue, omit prompt and provide speakers and turns instead. The provider limits the complete input to 8,192 tokens."
      ),
    style_instructions: z
      .string()
      .nullable()
      .optional()
      .describe(
        "Delivery style, separate from the spoken transcript. Applies to all turns unless overridden."
      ),
    voice: z
      .enum([
        "Achernar",
        "Achird",
        "Algenib",
        "Algieba",
        "Alnilam",
        "Aoede",
        "Autonoe",
        "Callirrhoe",
        "Charon",
        "Despina",
        "Enceladus",
        "Erinome",
        "Fenrir",
        "Gacrux",
        "Iapetus",
        "Kore",
        "Laomedeia",
        "Leda",
        "Orus",
        "Pulcherrima",
        "Puck",
        "Rasalgethi",
        "Sadachbia",
        "Sadaltager",
        "Schedar",
        "Sulafat",
        "Umbriel",
        "Vindemiatrix",
        "Zephyr",
        "Zubenelgenubi",
      ])
      .default("Kore")
      .describe("Prebuilt voice for single-speaker speech."),
    speakers: z
      .array(
        z
          .object({
            speaker_id: z.string().min(1),
            voice: z.enum([
              "Achernar",
              "Achird",
              "Algenib",
              "Algieba",
              "Alnilam",
              "Aoede",
              "Autonoe",
              "Callirrhoe",
              "Charon",
              "Despina",
              "Enceladus",
              "Erinome",
              "Fenrir",
              "Gacrux",
              "Iapetus",
              "Kore",
              "Laomedeia",
              "Leda",
              "Orus",
              "Pulcherrima",
              "Puck",
              "Rasalgethi",
              "Sadachbia",
              "Sadaltager",
              "Schedar",
              "Sulafat",
              "Umbriel",
              "Vindemiatrix",
              "Zephyr",
              "Zubenelgenubi",
            ]),
          })
          .strict()
      )
      .min(2)
      .max(2)
      .nullable()
      .optional()
      .describe(
        "Exactly two distinct speaker aliases and their prebuilt voices for dialogue."
      ),
    turns: z
      .array(
        z
          .object({
            speaker_id: z.string().min(1),
            text: z.string().min(1),
            style_instructions: z.string().nullable().optional(),
          })
          .strict()
      )
      .min(1)
      .nullable()
      .optional()
      .describe(
        "Ordered dialogue turns, each identifying a configured speaker."
      ),
    enable_safety_checker: z
      .boolean()
      .default(true)
      .describe(
        "Authorized callers may set false to request relaxed screening."
      ),
  })
  .strict();
export type FalGoogleGemini3p8FlashTtsRequest = z.input<
  typeof FalGoogleGemini3p8FlashTtsRequestSchema
>;
export type FalGoogleGemini3p8FlashTtsRequestInput =
  FalGoogleGemini3p8FlashTtsRequest;
export type FalGoogleGemini3p8FlashTtsParsedRequest = z.output<
  typeof FalGoogleGemini3p8FlashTtsRequestSchema
>;

// enable_safety_checker re-read from the live queue OpenAPI on 2026-12-11
// (sha256 0c0d9fd7653d6a2a20bda38ea2ef6917cae0783cc1ffa074aa5372690f83c165).
// Docs: https://fal.ai/models/google/gemini-3.8-flash-lite-tts/api
export const FalGoogleGemini3p8FlashLiteTtsRequestSchema = z
  .object({
    prompt: z
      .string()
      .nullable()
      .optional()
      .describe(
        "Verbatim text for single-speaker speech. Put delivery directions in style_instructions; inline vocal events may use <laugh> or <sigh>. For dialogue, omit prompt and provide speakers and turns instead. The provider limits the complete input to 8,192 tokens."
      ),
    style_instructions: z
      .string()
      .nullable()
      .optional()
      .describe(
        "Delivery style, separate from the spoken transcript. Applies to all turns unless overridden."
      ),
    voice: z
      .enum([
        "Achernar",
        "Achird",
        "Algenib",
        "Algieba",
        "Alnilam",
        "Aoede",
        "Autonoe",
        "Callirrhoe",
        "Charon",
        "Despina",
        "Enceladus",
        "Erinome",
        "Fenrir",
        "Gacrux",
        "Iapetus",
        "Kore",
        "Laomedeia",
        "Leda",
        "Orus",
        "Pulcherrima",
        "Puck",
        "Rasalgethi",
        "Sadachbia",
        "Sadaltager",
        "Schedar",
        "Sulafat",
        "Umbriel",
        "Vindemiatrix",
        "Zephyr",
        "Zubenelgenubi",
      ])
      .default("Kore")
      .describe("Prebuilt voice for single-speaker speech."),
    speakers: z
      .array(
        z
          .object({
            speaker_id: z.string().min(1),
            voice: z.enum([
              "Achernar",
              "Achird",
              "Algenib",
              "Algieba",
              "Alnilam",
              "Aoede",
              "Autonoe",
              "Callirrhoe",
              "Charon",
              "Despina",
              "Enceladus",
              "Erinome",
              "Fenrir",
              "Gacrux",
              "Iapetus",
              "Kore",
              "Laomedeia",
              "Leda",
              "Orus",
              "Pulcherrima",
              "Puck",
              "Rasalgethi",
              "Sadachbia",
              "Sadaltager",
              "Schedar",
              "Sulafat",
              "Umbriel",
              "Vindemiatrix",
              "Zephyr",
              "Zubenelgenubi",
            ]),
          })
          .strict()
      )
      .min(2)
      .max(2)
      .nullable()
      .optional()
      .describe(
        "Exactly two distinct speaker aliases and their prebuilt voices for dialogue."
      ),
    turns: z
      .array(
        z
          .object({
            speaker_id: z.string().min(1),
            text: z.string().min(1),
            style_instructions: z.string().nullable().optional(),
          })
          .strict()
      )
      .min(1)
      .nullable()
      .optional()
      .describe(
        "Ordered dialogue turns, each identifying a configured speaker."
      ),
    enable_safety_checker: z
      .boolean()
      .default(true)
      .describe(
        "Authorized callers may set false to request relaxed screening."
      ),
  })
  .strict();
export type FalGoogleGemini3p8FlashLiteTtsRequest = z.input<
  typeof FalGoogleGemini3p8FlashLiteTtsRequestSchema
>;
export type FalGoogleGemini3p8FlashLiteTtsRequestInput =
  FalGoogleGemini3p8FlashLiteTtsRequest;
export type FalGoogleGemini3p8FlashLiteTtsParsedRequest = z.output<
  typeof FalGoogleGemini3p8FlashLiteTtsRequestSchema
>;

// Docs: https://fal.ai/models/bytedance/seedream/v5/flash/layerize/api
export const FalBytedanceSeedreamV5FlashLayerizeRequestSchema = z.object({
  prompt: z
    .string()
    .default("")
    .describe(
      "Optional instructions describing which elements to separate. When empty, the model automatically separates the major elements. Normalized `<bbox>left top right bottom</bbox>` tags may be used for precise coordinate targeting."
    ),
  image_url: z
    .string()
    .describe(
      "URL of the image to decompose into a base image and independently editable layers. The image must contain between 512x512 and 6000x6000 total pixels, have an aspect ratio between 1/16 and 16, and be no larger than 30 MB."
    ),
  image_size: z
    .enum(["auto", "auto_1K", "auto_1.5K", "auto_2K"])
    .default("auto")
    .describe(
      "Resolution tier for the output base image and layers. `auto` adapts to the input image while preserving each element's aspect ratio."
    ),
  sync_mode: z
    .boolean()
    .default(false)
    .describe(
      "If `True`, the media will be returned as a data URI and the output data won't be available in the request history."
    ),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe(
      "If set to true, the safety checker will be enabled. Disabling it requires account authorization; unauthorized requests are always checked."
    ),
});
export type FalBytedanceSeedreamV5FlashLayerizeRequest = z.input<
  typeof FalBytedanceSeedreamV5FlashLayerizeRequestSchema
>;
export type FalBytedanceSeedreamV5FlashLayerizeRequestInput =
  FalBytedanceSeedreamV5FlashLayerizeRequest;
export type FalBytedanceSeedreamV5FlashLayerizeParsedRequest = z.output<
  typeof FalBytedanceSeedreamV5FlashLayerizeRequestSchema
>;

// Docs: https://fal.ai/models/bytedance/seedream/v5/flash/edit/api
export const FalBytedanceSeedreamV5FlashEditRequestSchema = z.object({
  prompt: z.string().describe("The text prompt used to edit the image."),
  image_size: z
    .union([
      z.object({
        width: z.number().int().gt(0).max(14142).default(512),
        height: z.number().int().gt(0).max(14142).default(512),
      }),
      z.enum([
        "square_hd",
        "square",
        "portrait_4_3",
        "portrait_16_9",
        "landscape_4_3",
        "landscape_16_9",
        "auto_1K",
        "auto_1.5K",
        "auto_2K",
      ]),
    ])
    .default("auto_2K")
    .describe(
      "The size of the generated image. Total pixels must be between 1024x1024 and 2048x2048, with aspect ratio between 1/16 and 16."
    ),
  num_images: z
    .number()
    .int()
    .min(1)
    .max(6)
    .default(1)
    .describe("Number of separate model generations to run with the prompt."),
  output_format: z
    .enum(["jpeg", "png"])
    .default("jpeg")
    .describe("The file format of the generated image."),
  sync_mode: z
    .boolean()
    .default(false)
    .describe(
      "If `True`, the media will be returned as a data URI and the output data won't be available in the request history."
    ),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe(
      "If set to true, the safety checker will be enabled. Disabling it requires account authorization; unauthorized requests are always checked."
    ),
  image_urls: z
    .array(z.string())
    .describe(
      "List of URLs of input reference images. Up to 10 images are supported; if more are sent, only the last 10 are used."
    ),
});
export type FalBytedanceSeedreamV5FlashEditRequest = z.input<
  typeof FalBytedanceSeedreamV5FlashEditRequestSchema
>;
export type FalBytedanceSeedreamV5FlashEditRequestInput =
  FalBytedanceSeedreamV5FlashEditRequest;
export type FalBytedanceSeedreamV5FlashEditParsedRequest = z.output<
  typeof FalBytedanceSeedreamV5FlashEditRequestSchema
>;

// Docs: https://fal.ai/models/bytedance/seedream/v5/flash/text-to-image/api
export const FalBytedanceSeedreamV5FlashTextToImageRequestSchema = z.object({
  prompt: z.string().describe("The text prompt used to generate the image."),
  image_size: z
    .union([
      z.object({
        width: z.number().int().gt(0).max(14142).default(512),
        height: z.number().int().gt(0).max(14142).default(512),
      }),
      z.enum([
        "square_hd",
        "square",
        "portrait_4_3",
        "portrait_16_9",
        "landscape_4_3",
        "landscape_16_9",
        "auto_1K",
        "auto_1.5K",
        "auto_2K",
      ]),
    ])
    .default("auto_2K")
    .describe(
      "The size of the generated image. Total pixels must be between 1024x1024 and 2048x2048, with aspect ratio between 1/16 and 16."
    ),
  num_images: z
    .number()
    .int()
    .min(1)
    .max(6)
    .default(1)
    .describe("Number of separate model generations to run with the prompt."),
  output_format: z
    .enum(["jpeg", "png"])
    .default("jpeg")
    .describe("The file format of the generated image."),
  sync_mode: z
    .boolean()
    .default(false)
    .describe(
      "If `True`, the media will be returned as a data URI and the output data won't be available in the request history."
    ),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe(
      "If set to true, the safety checker will be enabled. Disabling it requires account authorization; unauthorized requests are always checked."
    ),
});
export type FalBytedanceSeedreamV5FlashTextToImageRequest = z.input<
  typeof FalBytedanceSeedreamV5FlashTextToImageRequestSchema
>;
export type FalBytedanceSeedreamV5FlashTextToImageRequestInput =
  FalBytedanceSeedreamV5FlashTextToImageRequest;
export type FalBytedanceSeedreamV5FlashTextToImageParsedRequest = z.output<
  typeof FalBytedanceSeedreamV5FlashTextToImageRequestSchema
>;

// Docs: https://fal.ai/models/tripo3d/p2/text-to-3d/api
export const FalTripo3dP2TextTo3dRequestSchema = z
  .object({
    prompt: z
      .string()
      .min(1)
      .max(1024)
      .describe(
        "Text description of the 3D object to generate. Maximum 1024 characters."
      ),
    negative_prompt: z
      .string()
      .max(255)
      .nullable()
      .optional()
      .describe("Text describing features to avoid in the generated model."),
    image_seed: z
      .number()
      .int()
      .nullable()
      .optional()
      .describe("Seed for the internal text-to-image step."),
    model_seed: z
      .number()
      .int()
      .nullable()
      .optional()
      .describe("Seed for geometry generation reproducibility."),
    face_limit: z
      .number()
      .int()
      .min(48)
      .max(50000)
      .nullable()
      .optional()
      .describe(
        "Maximum number of faces for the generated mesh. Quad meshes support up to 25,000 faces."
      ),
    texture: z
      .boolean()
      .default(true)
      .describe("Whether to generate textures for the model."),
    pbr: z
      .boolean()
      .default(true)
      .describe(
        "Whether to generate PBR material maps. Enabling PBR also enables textures."
      ),
    texture_seed: z
      .number()
      .int()
      .nullable()
      .optional()
      .describe("Seed for texture generation reproducibility."),
    texture_quality: z
      .enum(["fast", "standard", "detailed", "extreme"])
      .default("standard")
      .describe("Texture quality level."),
    texture_version: z
      .enum(["v3.5-20260815", "v3.0-20250812", "v2.5-20250123"])
      .nullable()
      .optional()
      .describe(
        "Texture model version. The fast quality requires v3.5-20260815."
      ),
    delight: z
      .boolean()
      .default(true)
      .describe(
        "Remove baked-in lighting before texturing with v3.5-20260815."
      ),
    auto_size: z
      .boolean()
      .default(false)
      .describe("Auto-scale the model to real-world dimensions in meters."),
    export_uv: z
      .boolean()
      .default(true)
      .describe("Whether to generate UV coordinates for the model."),
    export_orientation: z
      .enum(["+x", "-x", "-y", "+y"])
      .nullable()
      .optional()
      .describe("Optional forward axis for the exported model."),
    quad: z
      .boolean()
      .default(false)
      .describe("Generate quad mesh topology instead of triangles."),
  })
  .describe("Input for Text to 3D generation using the P2 model.");
export type FalTripo3dP2TextTo3dRequest = z.input<
  typeof FalTripo3dP2TextTo3dRequestSchema
>;
export type FalTripo3dP2TextTo3dRequestInput = FalTripo3dP2TextTo3dRequest;
export type FalTripo3dP2TextTo3dParsedRequest = z.output<
  typeof FalTripo3dP2TextTo3dRequestSchema
>;

// Docs: https://fal.ai/models/tripo3d/p2/image-to-3d/api
export const FalTripo3dP2ImageTo3dRequestSchema = z
  .object({
    image_url: z
      .string()
      .describe("URL of the input image for 3D model creation."),
    face_limit: z
      .number()
      .int()
      .min(48)
      .max(50000)
      .nullable()
      .optional()
      .describe(
        "Maximum number of faces for the generated mesh. Quad meshes support up to 25,000 faces."
      ),
    texture: z
      .boolean()
      .default(true)
      .describe("Whether to generate textures for the model."),
    pbr: z
      .boolean()
      .default(true)
      .describe(
        "Whether to generate PBR material maps. Enabling PBR also enables textures."
      ),
    model_seed: z
      .number()
      .int()
      .nullable()
      .optional()
      .describe("Seed for geometry generation reproducibility."),
    texture_seed: z
      .number()
      .int()
      .nullable()
      .optional()
      .describe("Seed for texture generation reproducibility."),
    texture_quality: z
      .enum(["fast", "standard", "detailed", "extreme"])
      .default("standard")
      .describe("Texture quality level."),
    texture_version: z
      .enum(["v3.5-20260815", "v3.0-20250812", "v2.5-20250123"])
      .nullable()
      .optional()
      .describe(
        "Texture model version. The fast quality requires v3.5-20260815."
      ),
    delight: z
      .boolean()
      .default(true)
      .describe(
        "Remove baked-in lighting before texturing with v3.5-20260815."
      ),
    auto_size: z
      .boolean()
      .default(false)
      .describe("Auto-scale the model to real-world dimensions in meters."),
    export_uv: z
      .boolean()
      .default(true)
      .describe("Whether to generate UV coordinates for the model."),
    export_orientation: z
      .enum(["+x", "-x", "-y", "+y"])
      .nullable()
      .optional()
      .describe("Optional forward axis for the exported model."),
    quad: z
      .boolean()
      .default(false)
      .describe("Generate quad mesh topology instead of triangles."),
  })
  .describe("Input for Image to 3D generation using the P2 model.");
export type FalTripo3dP2ImageTo3dRequest = z.input<
  typeof FalTripo3dP2ImageTo3dRequestSchema
>;
export type FalTripo3dP2ImageTo3dRequestInput = FalTripo3dP2ImageTo3dRequest;
export type FalTripo3dP2ImageTo3dParsedRequest = z.output<
  typeof FalTripo3dP2ImageTo3dRequestSchema
>;

// Docs: https://fal.ai/models/recraft/v4.1/flash/text-to-image/api
export const FalRecraftV4p1FlashTextToImageRequestSchema = z.object({
  prompt: z.string().min(1).max(10000),
  image_size: z
    .union([
      z.object({
        width: z.number().int().gt(0).max(14142).default(512),
        height: z.number().int().gt(0).max(14142).default(512),
      }),
      z.enum([
        "square_hd",
        "square",
        "portrait_4_3",
        "portrait_16_9",
        "landscape_4_3",
        "landscape_16_9",
      ]),
    ])
    .default("square_hd"),
  colors: z
    .array(
      z.object({
        r: z.number().int().min(0).max(255).default(0),
        g: z.number().int().min(0).max(255).default(0),
        b: z.number().int().min(0).max(255).default(0),
      })
    )
    .default([])
    .describe("An array of preferable colors"),
  background_color: z
    .unknown()
    .nullable()
    .optional()
    .describe("The preferable background color of the generated images."),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe(
      "If set to true, the safety checker will be enabled. Disabling it requires account authorization; unauthorized requests are always checked."
    ),
});
export type FalRecraftV4p1FlashTextToImageRequest = z.input<
  typeof FalRecraftV4p1FlashTextToImageRequestSchema
>;
export type FalRecraftV4p1FlashTextToImageRequestInput =
  FalRecraftV4p1FlashTextToImageRequest;
export type FalRecraftV4p1FlashTextToImageParsedRequest = z.output<
  typeof FalRecraftV4p1FlashTextToImageRequestSchema
>;

// Docs: https://fal.ai/models/meshy/v7.1/text-to-3d/api
export const FalMeshyV7p1TextTo3dRequestSchema = z
  .object({
    prompt: z
      .string()
      .max(600)
      .describe(
        "Describe what kind of object the 3D model is. Maximum 600 characters."
      ),
    mode: z
      .enum(["preview", "full"])
      .default("full")
      .describe(
        "Generation mode. 'preview' returns untextured geometry only, 'full' returns textured model (preview + refine)."
      ),
    seed: z
      .number()
      .int()
      .nullable()
      .optional()
      .describe(
        "Seed for reproducible results. Same prompt and seed usually generate the same result."
      ),
    model_type: z
      .enum(["standard", "lowpoly", "smart-topology"])
      .default("standard")
      .describe(
        "Type of 3D mesh generation. 'standard' produces a regular high-detail mesh; 'lowpoly' produces a low-poly mesh optimized for cleaner polygons; 'smart-topology' uses Meshy-T2 for clean, natively separated parts on the geometry (preview) step. When set to 'lowpoly', the remesh controls (topology, target_polycount, should_remesh) are ignored by Meshy."
      ),
    topology: z
      .enum(["quad", "triangle"])
      .default("triangle")
      .describe(
        "Specify the topology of the generated model. Quad for smooth surfaces, Triangle for detailed geometry."
      ),
    target_polycount: z
      .number()
      .int()
      .min(100)
      .max(300000)
      .default(30000)
      .describe(
        "Target number of polygons in the generated model. When model_type is 'smart-topology' and this is left unset, Meshy's lower smart-topology default (4,000) is used instead; smart topology accepts at most 15,000."
      ),
    should_remesh: z
      .boolean()
      .default(true)
      .describe(
        "Whether to enable the remesh phase. When false, returns unprocessed triangular mesh."
      ),
    symmetry_mode: z
      .enum(["off", "auto", "on"])
      .default("auto")
      .describe("Controls symmetry behavior during model generation."),
    enable_pbr: z
      .boolean()
      .default(false)
      .describe(
        "Generate PBR Maps (metallic, roughness, normal) in addition to base color."
      ),
    is_a_t_pose: z
      .boolean()
      .default(false)
      .describe(
        "Deprecated: use pose_mode instead. When true, generates a T-pose model."
      ),
    pose_mode: z
      .enum(["a-pose", "t-pose", ""])
      .default("")
      .describe(
        "Pose mode for the generated model. 'a-pose' generates an A-pose, 't-pose' generates a T-pose, empty string for no specific pose."
      ),
    enable_prompt_expansion: z
      .boolean()
      .default(false)
      .describe(
        "Whether to enable prompt expansion. This will use a large language model to expand the prompt with additional details while maintaining the original meaning."
      ),
    texture_prompt: z
      .string()
      .max(800)
      .nullable()
      .optional()
      .describe(
        "Additional text prompt to guide the texturing process (only used in 'full' mode). Maximum 800 characters."
      ),
    texture_image_url: z
      .string()
      .nullable()
      .optional()
      .describe(
        "2D image to guide the texturing process (only used in 'full' mode)"
      ),
    enable_rigging: z
      .boolean()
      .default(false)
      .describe(
        "Automatically rig the generated model as a humanoid character. Includes basic walking and running animations. Best results with humanoid characters that have clearly defined limbs."
      ),
    rigging_height_meters: z
      .number()
      .gt(0)
      .default(1.7)
      .describe(
        "Approximate height of the character in meters. Only used when enable_rigging is true."
      ),
    enable_animation: z
      .boolean()
      .default(false)
      .describe(
        "Apply an animation preset to the rigged model. Requires enable_rigging to be true."
      ),
    animation_action_id: z
      .number()
      .int()
      .default(92)
      .describe(
        'Animation preset ID from Meshy\'s library. Only used when enable_animation is true; in that case it must be in [0, 696] (``0`` is the "Idle" preset) and is otherwise rejected with a 422. See https://docs.meshy.ai/en/api/animation-library for available action IDs.'
      ),
    enable_safety_checker: z
      .boolean()
      .default(true)
      .describe(
        "If set to true, input data will be checked for safety before processing."
      ),
    geometry_resolution: z
      .enum(["standard", "2k", "4k"])
      .nullable()
      .optional()
      .describe("Geometry resolution. 4k is only available with Meshy-7.1."),
    ultra_mode: z
      .boolean()
      .default(false)
      .describe(
        "Deprecated: use geometry_resolution='2k'. If both fields are provided, geometry_resolution takes precedence."
      ),
  })
  .describe("Input for Meshy-7.1 Text to 3D generation.");
export type FalMeshyV7p1TextTo3dRequest = z.input<
  typeof FalMeshyV7p1TextTo3dRequestSchema
>;
export type FalMeshyV7p1TextTo3dRequestInput = FalMeshyV7p1TextTo3dRequest;
export type FalMeshyV7p1TextTo3dParsedRequest = z.output<
  typeof FalMeshyV7p1TextTo3dRequestSchema
>;

// Docs: https://fal.ai/models/meshy/v7.1/image-to-3d/api
export const FalMeshyV7p1ImageTo3dRequestSchema = z
  .object({
    image_url: z
      .string()
      .describe(
        "Image URL or base64 data URI for 3D model creation. Supports .jpg, .jpeg, and .png formats. Also supports AVIF and HEIF formats which will be automatically converted."
      ),
    model_type: z
      .enum(["standard", "lowpoly", "smart-topology"])
      .default("standard")
      .describe(
        "Type of 3D mesh generation. 'standard' produces a regular high-detail mesh; 'lowpoly' produces a low-poly mesh optimized for cleaner polygons; 'smart-topology' uses Meshy-T2 for clean, natively separated parts. When set to 'lowpoly', the remesh controls (topology, target_polycount, should_remesh) are ignored by Meshy."
      ),
    topology: z
      .enum(["quad", "triangle"])
      .default("triangle")
      .describe(
        "Specify the topology of the generated model. Quad for smooth surfaces, Triangle for detailed geometry."
      ),
    target_polycount: z
      .number()
      .int()
      .min(100)
      .max(300000)
      .default(30000)
      .describe(
        "Target number of polygons in the generated model. When model_type is 'smart-topology' and this is left unset, Meshy's lower smart-topology default (4,000) is used instead; smart topology accepts at most 15,000."
      ),
    symmetry_mode: z
      .enum(["off", "auto", "on"])
      .default("auto")
      .describe(
        "Controls symmetry behavior during model generation. Off disables symmetry, Auto determines it automatically, On enforces symmetry."
      ),
    should_remesh: z
      .boolean()
      .default(true)
      .describe("Whether to enable the remesh phase"),
    should_texture: z
      .boolean()
      .default(true)
      .describe("Whether to generate textures"),
    enable_pbr: z
      .boolean()
      .default(false)
      .describe(
        "Generate PBR Maps (metallic, roughness, normal) in addition to base color"
      ),
    is_a_t_pose: z
      .boolean()
      .default(false)
      .describe(
        "Deprecated: use pose_mode instead. When true, generates a T-pose model."
      ),
    pose_mode: z
      .enum(["a-pose", "t-pose", ""])
      .default("")
      .describe(
        "Pose mode for the generated model. 'a-pose' generates an A-pose, 't-pose' generates a T-pose, empty string for no specific pose."
      ),
    texture_prompt: z
      .string()
      .max(800)
      .nullable()
      .optional()
      .describe(
        "Text prompt to guide the texturing process. Maximum 800 characters."
      ),
    texture_image_url: z
      .string()
      .nullable()
      .optional()
      .describe("2D image to guide the texturing process"),
    enable_rigging: z
      .boolean()
      .default(false)
      .describe(
        "Automatically rig the generated model as a humanoid character. Includes basic walking and running animations. Best results with humanoid characters that have clearly defined limbs."
      ),
    rigging_height_meters: z
      .number()
      .gt(0)
      .default(1.7)
      .describe(
        "Approximate height of the character in meters. Only used when enable_rigging is true."
      ),
    enable_animation: z
      .boolean()
      .default(false)
      .describe(
        "Apply an animation preset to the rigged model. Requires enable_rigging to be true."
      ),
    animation_action_id: z
      .number()
      .int()
      .default(92)
      .describe(
        'Animation preset ID from Meshy\'s library. Only used when enable_animation is true; in that case it must be in [0, 696] (``0`` is the "Idle" preset) and is otherwise rejected with a 422. See https://docs.meshy.ai/en/api/animation-library for available action IDs.'
      ),
    enable_safety_checker: z
      .boolean()
      .default(true)
      .describe(
        "If set to true, input data will be checked for safety before processing."
      ),
    geometry_resolution: z
      .enum(["standard", "2k", "4k"])
      .nullable()
      .optional()
      .describe("Geometry resolution. 4k is only available with Meshy-7.1."),
    ultra_mode: z
      .boolean()
      .default(false)
      .describe(
        "Deprecated: use geometry_resolution='2k'. If both fields are provided, geometry_resolution takes precedence."
      ),
  })
  .describe("Input for Meshy-7.1 Image to 3D conversion.");
export type FalMeshyV7p1ImageTo3dRequest = z.input<
  typeof FalMeshyV7p1ImageTo3dRequestSchema
>;
export type FalMeshyV7p1ImageTo3dRequestInput = FalMeshyV7p1ImageTo3dRequest;
export type FalMeshyV7p1ImageTo3dParsedRequest = z.output<
  typeof FalMeshyV7p1ImageTo3dRequestSchema
>;

// Docs: https://fal.ai/models/meshy/v7.1/multi-image-to-3d/api
export const FalMeshyV7p1MultiImageTo3dRequestSchema = z
  .object({
    image_urls: z
      .array(z.string())
      .describe(
        "1 to 4 images for 3D model creation. All images should depict the same object from different angles. Supports .jpg, .jpeg, .png formats, and AVIF/HEIF which will be automatically converted. If more than 4 images are provided, only the first 4 will be used."
      ),
    topology: z
      .enum(["quad", "triangle"])
      .default("triangle")
      .describe(
        "Specify the topology of the generated model. Quad for smooth surfaces, Triangle for detailed geometry."
      ),
    target_polycount: z
      .number()
      .int()
      .min(100)
      .max(300000)
      .default(30000)
      .describe("Target number of polygons in the generated model"),
    symmetry_mode: z
      .enum(["off", "auto", "on"])
      .default("auto")
      .describe("Controls symmetry behavior during model generation."),
    should_remesh: z
      .boolean()
      .default(true)
      .describe(
        "Whether to enable the remesh phase. When false, returns triangular mesh ignoring topology and target_polycount."
      ),
    should_texture: z
      .boolean()
      .default(true)
      .describe("Whether to generate textures."),
    enable_pbr: z
      .boolean()
      .default(false)
      .describe(
        "Generate PBR Maps (metallic, roughness, normal) in addition to base color. Requires should_texture to be true."
      ),
    is_a_t_pose: z
      .boolean()
      .default(false)
      .describe(
        "Deprecated: use pose_mode instead. When true, generates a T-pose model."
      ),
    pose_mode: z
      .enum(["a-pose", "t-pose", ""])
      .default("")
      .describe(
        "Pose mode for the generated model. 'a-pose' generates an A-pose, 't-pose' generates a T-pose, empty string for no specific pose."
      ),
    texture_prompt: z
      .string()
      .max(800)
      .nullable()
      .optional()
      .describe(
        "Text prompt to guide the texturing process. Maximum 800 characters. Requires should_texture to be true."
      ),
    texture_image_url: z
      .string()
      .nullable()
      .optional()
      .describe(
        "2D image to guide the texturing process. Requires should_texture to be true."
      ),
    enable_rigging: z
      .boolean()
      .default(false)
      .describe(
        "Automatically rig the generated model as a humanoid character. Includes basic walking and running animations. Best results with humanoid characters that have clearly defined limbs."
      ),
    rigging_height_meters: z
      .number()
      .gt(0)
      .default(1.7)
      .describe(
        "Approximate height of the character in meters. Only used when enable_rigging is true."
      ),
    enable_animation: z
      .boolean()
      .default(false)
      .describe(
        "Apply an animation preset to the rigged model. Requires enable_rigging to be true."
      ),
    animation_action_id: z
      .number()
      .int()
      .default(92)
      .describe(
        'Animation preset ID from Meshy\'s library. Only used when enable_animation is true; in that case it must be in [0, 696] (``0`` is the "Idle" preset) and is otherwise rejected with a 422. See https://docs.meshy.ai/en/api/animation-library for available action IDs.'
      ),
    enable_safety_checker: z
      .boolean()
      .default(true)
      .describe(
        "If set to true, input data will be checked for safety before processing."
      ),
    geometry_resolution: z
      .enum(["standard", "2k"])
      .nullable()
      .optional()
      .describe(
        "Geometry resolution. Multi-image generation does not support 4k."
      ),
  })
  .describe("Input for Meshy-7 and 7.1 Multi-Image to 3D conversion.");
export type FalMeshyV7p1MultiImageTo3dRequest = z.input<
  typeof FalMeshyV7p1MultiImageTo3dRequestSchema
>;
export type FalMeshyV7p1MultiImageTo3dRequestInput =
  FalMeshyV7p1MultiImageTo3dRequest;
export type FalMeshyV7p1MultiImageTo3dParsedRequest = z.output<
  typeof FalMeshyV7p1MultiImageTo3dRequestSchema
>;

// enable_safety_checker re-read from the live queue OpenAPI on 2026-12-11
// (sha256 44afcd659aeae75d88efb84b649fb44bb6df88d0774a388059d8573ee00cf6c0).
// Docs: https://fal.ai/models/google/lyria-3.5/api
export const FalGoogleLyria3p5RequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(5000)
    .describe(
      "The text prompt describing the music you want to generate. Include genre, mood, instrumentation, tempo, vocals, and structure for best results. Lyria 3.5 supports full-length songs up to a few minutes — use timestamps or duration hints in your prompt to control song length, e.g. 'a 2-minute track' or section markers like '[0:00-0:30] Intro: ...' / '[0:30-1:00] Verse: ...'. Supports English, German, Spanish, French, Hindi, Japanese, Korean, and Portuguese."
    ),
  negative_prompt: z
    .string()
    .default("")
    .describe("Negative prompting is not supported by Lyria 3.5."),
  image_url: z
    .string()
    .nullable()
    .optional()
    .describe(
      "Optional image URL to use as visual inspiration for music generation. The model will create music that matches the mood and theme of the image."
    ),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe("Authorized callers may set false to request relaxed screening."),
});
export type FalGoogleLyria3p5Request = z.input<
  typeof FalGoogleLyria3p5RequestSchema
>;
export type FalGoogleLyria3p5RequestInput = FalGoogleLyria3p5Request;
export type FalGoogleLyria3p5ParsedRequest = z.output<
  typeof FalGoogleLyria3p5RequestSchema
>;

// Docs: https://fal.ai/models/bria/fibo-edit-1.5/virtual-try-on/api
export const FalBriaFiboEdit1p5VirtualTryOnRequestSchema = z.object({
  person_image_url: z
    .string()
    .describe("Photo of the person who will wear the garments."),
  garment_image_urls: z
    .array(z.string())
    .min(1)
    .max(3)
    .describe("1-3 garment or accessory images to put on the person."),
  instruction: z
    .string()
    .nullable()
    .optional()
    .describe("Extra direction, appended after the built-in instruction."),
  aspect_ratio: z
    .enum(["1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9"])
    .nullable()
    .optional()
    .describe(
      "Output aspect ratio. Left unset, the output keeps the ratio of the person image."
    ),
  seed: z
    .number()
    .int()
    .default(5555)
    .describe("Random seed for reproducibility."),
  sync_mode: z
    .boolean()
    .default(false)
    .describe(
      "If true, returns the image directly in the response (increases latency)."
    ),
});
export type FalBriaFiboEdit1p5VirtualTryOnRequest = z.input<
  typeof FalBriaFiboEdit1p5VirtualTryOnRequestSchema
>;
export type FalBriaFiboEdit1p5VirtualTryOnRequestInput =
  FalBriaFiboEdit1p5VirtualTryOnRequest;
export type FalBriaFiboEdit1p5VirtualTryOnParsedRequest = z.output<
  typeof FalBriaFiboEdit1p5VirtualTryOnRequestSchema
>;

// Docs: https://fal.ai/models/bria/fibo-edit-1.5/product-holding/api
export const FalBriaFiboEdit1p5ProductHoldingRequestSchema = z.object({
  person_image_url: z
    .string()
    .describe("Photo of the person who will hold the product."),
  product_image_urls: z
    .array(z.string())
    .min(1)
    .max(3)
    .describe(
      "1-3 product images: packaging, a second angle, or a companion item."
    ),
  instruction: z
    .string()
    .nullable()
    .optional()
    .describe("Extra direction, appended after the built-in instruction."),
  aspect_ratio: z
    .enum(["1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9"])
    .nullable()
    .optional()
    .describe(
      "Output aspect ratio. Left unset, the output keeps the ratio of the person image."
    ),
  seed: z
    .number()
    .int()
    .default(5555)
    .describe("Random seed for reproducibility."),
  sync_mode: z
    .boolean()
    .default(false)
    .describe(
      "If true, returns the image directly in the response (increases latency)."
    ),
});
export type FalBriaFiboEdit1p5ProductHoldingRequest = z.input<
  typeof FalBriaFiboEdit1p5ProductHoldingRequestSchema
>;
export type FalBriaFiboEdit1p5ProductHoldingRequestInput =
  FalBriaFiboEdit1p5ProductHoldingRequest;
export type FalBriaFiboEdit1p5ProductHoldingParsedRequest = z.output<
  typeof FalBriaFiboEdit1p5ProductHoldingRequestSchema
>;

// Docs: https://fal.ai/models/minimax/h3-max/extend-video/api
export const FalMinimaxH3MaxExtendVideoRequestSchema = z.object({
  video_url: z
    .string()
    .min(1)
    .describe(
      "Source video URL: 1.625–60 seconds, up to 50 MB, aspect ratio 0.4–2.5"
    ),
  prompt: z.string().min(1).max(50000),
  aspect_ratio: z
    .enum(["auto", "21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])
    .default("auto"),
  enable_prompt_expansion: z.boolean().default(true),
  resolution: z.enum(["480P", "768P", "1080P", "2K"]).default("768P"),
  enable_safety_checker: z.boolean().default(true),
  duration: z
    .number()
    .min(0.71)
    .max(15)
    .default(5)
    .describe(
      "Seconds of new footage to add; the continuation clip also includes the source's last 1.625 seconds and may run longer because of frame rounding"
    ),
  seed: z.number().int().nullable().optional(),
  output: z
    .enum(["extended", "continuation"])
    .default("extended")
    .describe(
      "'extended' returns the source and the new footage as one video; 'continuation' returns a clip that starts with a 1.625-second repeat of the source's ending, then the new footage"
    ),
  reference_audio_urls: z
    .array(z.string())
    .max(3)
    .optional()
    .describe(
      "Audio references: each 2–15 seconds, at most 15 seconds combined; they guide the newly generated audio instead of the source soundtrack"
    ),
});
export type FalMinimaxH3MaxExtendVideoRequest = z.input<
  typeof FalMinimaxH3MaxExtendVideoRequestSchema
>;
export type FalMinimaxH3MaxExtendVideoRequestInput =
  FalMinimaxH3MaxExtendVideoRequest;
export type FalMinimaxH3MaxExtendVideoParsedRequest = z.output<
  typeof FalMinimaxH3MaxExtendVideoRequestSchema
>;

// The live OpenAPI lists `prompt_expansion_mode` as required while also giving
// it a default, and types it as a plain string with three examples. Upstream's
// validator settles both: a `{}` body is refused for `prompt` alone, and an
// unknown mode is refused with "Input should be 'disabled', 'fast', 'balanced'
// or 'quality'" (two unbilled 422 probes, 2026-10-07). So the field defaults to
// `balanced` and takes the four values the validator accepts, the vocabulary
// the minimax/h3 siblings already enumerate. Both images are optional: with
// neither, upstream handles the request as text-to-video.
// Docs: https://fal.ai/models/minimax/h3-max/image-to-video/api
export const FalMinimaxH3MaxImageToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(50000)
    .describe("Text prompt for video generation"),
  duration: z
    .number()
    .min(0.92)
    .max(15)
    .default(5)
    .describe(
      "Video length in seconds. The output can run up to about 0.7 s longer than requested. Use at least 2 s with target_audio_url."
    ),
  resolution: z
    .enum(["480P", "768P", "1080P"])
    .default("768P")
    .describe(
      "The native generation resolution, or 1080P latent refinement from a native 768P source."
    ),
  seed: z
    .number()
    .int()
    .nullable()
    .optional()
    .describe("Random seed. A random seed is selected when omitted."),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe("If set to true, the safety checker will be enabled."),
  sync_mode: z
    .boolean()
    .default(false)
    .describe("Return the generated video as base64 instead of a CDN URL."),
  prompt_expansion_mode: z
    .enum(["disabled", "fast", "balanced", "quality"])
    .default("balanced")
    .describe(
      "How much effort to spend rewriting the prompt before generation. 'disabled' skips prompt expansion. 'balanced' returns in about a second. 'quality' spends up to ~30s on a richer prompt."
    ),
  target_audio_url: z
    .string()
    .min(1)
    .regex(/\S/)
    .nullable()
    .optional()
    .describe(
      "Optional URL of an audio clip at least 2 seconds long (maximum 15 MB) to pin to the generated soundtrack. Longer clips are trimmed to the generated video's length, keeping the beginning. The original audio replaces the output soundtrack, padded with silence if shorter than the video, without changing playback speed. Exceptionally high sample rates may be resampled to 96 kHz. Accepts an HTTP(S) URL or a base64 data URI."
    ),
  image_url: z
    .string()
    .nullable()
    .optional()
    .describe(
      "Optional URL of the image to use as the first frame. When provided, the output canvas follows this image. If only end_image_url is provided, the canvas follows that last frame instead. If both images are omitted, the request is handled as text-to-video (16:9 by default)."
    ),
  end_image_url: z
    .string()
    .nullable()
    .optional()
    .describe(
      "Optional URL of the image to use as the last frame. It may be provided alone for end-only keyframe generation; in that case the output canvas follows this image."
    ),
});
export type FalMinimaxH3MaxImageToVideoRequest = z.input<
  typeof FalMinimaxH3MaxImageToVideoRequestSchema
>;
export type FalMinimaxH3MaxImageToVideoRequestInput =
  FalMinimaxH3MaxImageToVideoRequest;
export type FalMinimaxH3MaxImageToVideoParsedRequest = z.output<
  typeof FalMinimaxH3MaxImageToVideoRequestSchema
>;

// The live OpenAPI lists `prompt_expansion_mode` as required while also giving
// it a default, and types it as a plain string with three examples. Upstream's
// validator settles both, as it does for the image-to-video sibling: a `{}`
// body is refused for `prompt` alone, and an unknown mode is refused with
// "Input should be 'disabled', 'fast', 'balanced' or 'quality'" (two unbilled
// 422 probes, 2026-10-07). So the field defaults to `balanced` and takes the
// four values the validator accepts. The same probe showed that upstream
// closes `aspect_ratio` to the six documented ratios.
// Docs: https://fal.ai/models/minimax/h3-max/text-to-video/api
export const FalMinimaxH3MaxTextToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(50000)
    .describe("Text prompt for video generation"),
  duration: z
    .number()
    .min(0.92)
    .max(15)
    .default(5)
    .describe(
      "Video length in seconds. The output can run up to about 0.7 s longer than requested. Use at least 2 s with target_audio_url."
    ),
  resolution: z
    .enum(["480P", "768P", "1080P"])
    .default("768P")
    .describe(
      "The native generation resolution, or 1080P latent refinement from a native 768P source."
    ),
  seed: z
    .number()
    .int()
    .nullable()
    .optional()
    .describe("Random seed. A random seed is selected when omitted."),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe("If set to true, the safety checker will be enabled."),
  sync_mode: z
    .boolean()
    .default(false)
    .describe("Return the generated video as base64 instead of a CDN URL."),
  prompt_expansion_mode: z
    .enum(["disabled", "fast", "balanced", "quality"])
    .default("balanced")
    .describe(
      "How much effort to spend rewriting the prompt before generation. 'disabled' skips prompt expansion. 'balanced' returns in about a second. 'quality' spends up to ~30s on a richer prompt."
    ),
  target_audio_url: z
    .string()
    .min(1)
    .regex(/\S/)
    .nullable()
    .optional()
    .describe(
      "Optional URL of an audio clip at least 2 seconds long (maximum 15 MB) to pin to the generated soundtrack. Longer clips are trimmed to the generated video's length, keeping the beginning. The original audio replaces the output soundtrack, padded with silence if shorter than the video, without changing playback speed. Exceptionally high sample rates may be resampled to 96 kHz. Accepts an HTTP(S) URL or a base64 data URI."
    ),
  aspect_ratio: z
    .enum(["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])
    .default("16:9")
    .describe("The aspect ratio of the generated video."),
});
export type FalMinimaxH3MaxTextToVideoRequest = z.input<
  typeof FalMinimaxH3MaxTextToVideoRequestSchema
>;
export type FalMinimaxH3MaxTextToVideoRequestInput =
  FalMinimaxH3MaxTextToVideoRequest;
export type FalMinimaxH3MaxTextToVideoParsedRequest = z.output<
  typeof FalMinimaxH3MaxTextToVideoRequestSchema
>;

// The live OpenAPI lists `prompt_expansion_mode` as required while also giving
// it a default, and types it as a plain string with three examples. Upstream's
// validator settles both, as it does for the image-to-video and text-to-video
// siblings: a body without the field draws no `missing` error (only
// `image_url` is required), and an unknown mode is refused with "Input should
// be 'disabled', 'fast', 'balanced' or 'quality'". The same unbilled 422 probes
// (2026-10-07) showed the two trajectory rules the refinements restate:
// keyframe times must be strictly increasing, and the summed azimuth change
// between consecutive keyframes may not exceed 32 turns (11,520 degrees).
// Docs: https://fal.ai/models/minimax/h3-max/camera-controls/api
export const FalMinimaxH3MaxCameraControlsRequestSchema = z.object({
  prompt: z
    .string()
    .max(50000)
    .default(
      "The same elements in the reference are rigid. Preserve every element exactly. The entire scene is frozen. Only the camera moves. no scene motion only camera motion"
    )
    .describe(
      "Text prompt for video generation. When omitted or blank, defaults to preserving the frozen reference scene while only the camera moves."
    ),
  duration: z
    .number()
    .min(0.92)
    .max(15)
    .default(5)
    .describe(
      "Video length in seconds. The output can run up to about 0.7 s longer than requested."
    ),
  resolution: z
    .enum(["480P", "768P", "1080P"])
    .default("480P")
    .describe(
      "The native generation resolution, or 1080P latent refinement from a native 768P source."
    ),
  seed: z
    .number()
    .int()
    .nullable()
    .optional()
    .describe("Random seed. A random seed is selected when omitted."),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe("If set to true, the safety checker will be enabled."),
  sync_mode: z
    .boolean()
    .default(false)
    .describe("Return the generated video as base64 instead of a CDN URL."),
  prompt_expansion_mode: z
    .enum(["disabled", "fast", "balanced", "quality"])
    .default("balanced")
    .describe(
      "How much effort to spend rewriting the prompt before generation. 'disabled' skips prompt expansion. 'balanced' returns in about a second. 'quality' spends up to ~30s on a richer prompt."
    ),
  image_url: z
    .string()
    .min(1)
    .describe("URL of the image to use as the first frame."),
  camera_trajectory: z
    .array(
      z
        .object({
          time: z
            .number()
            .min(0)
            .max(1)
            .describe(
              "Normalized video time, from 0 at the start to 1 at the end."
            ),
          azimuth: z
            .number()
            .describe(
              "Horizontal camera angle around the subject, in degrees."
            ),
          elevation: z
            .number()
            .min(-90)
            .max(90)
            .describe("Vertical camera angle around the subject, in degrees."),
          distance: z
            .number()
            .positive()
            .describe(
              "Camera distance from the subject in normalized scene units."
            ),
        })
        .describe(
          "One camera pose at a normalized point in the generated clip."
        )
    )
    .min(2)
    .max(12)
    .refine(
      (keyframes) =>
        keyframes.every((k, i) => i === 0 || k.time > keyframes[i - 1].time),
      { message: "Camera keyframe times must be strictly increasing" }
    )
    .refine(
      (keyframes) =>
        keyframes.reduce(
          (travel, k, i) =>
            i === 0
              ? 0
              : travel + Math.abs(k.azimuth - keyframes[i - 1].azimuth),
          0
        ) <=
        32 * 360,
      {
        message:
          "Camera trajectory supports at most 32 turns of total azimuth travel",
      }
    )
    .optional()
    .describe(
      "Ordered camera keyframes. The first pose is held before its time and the final pose is held for the remainder of the video. Signed full turns are preserved, with at most 32 turns of total azimuth travel."
    ),
});
export type FalMinimaxH3MaxCameraControlsRequest = z.input<
  typeof FalMinimaxH3MaxCameraControlsRequestSchema
>;
export type FalMinimaxH3MaxCameraControlsRequestInput =
  FalMinimaxH3MaxCameraControlsRequest;
export type FalMinimaxH3MaxCameraControlsParsedRequest = z.output<
  typeof FalMinimaxH3MaxCameraControlsRequestSchema
>;

// The live OpenAPI lists `prompt_expansion_mode` as required while also giving
// it a default, and types it as a plain string with three examples. Upstream's
// validator settles both, as it does for the other minimax/h3-max leaves: a
// body without the field draws no `missing` error (only `prompt` is
// required), and an unknown mode is refused with "Input should be 'disabled',
// 'fast', 'balanced' or 'quality'". The same unbilled 422 probes (2026-10-07)
// showed one field rule the OpenAPI omits: a prompt of only whitespace is
// refused, which the `\S` pattern restates. The three refinements restate
// rules the field descriptions publish: at most 12 reference files in all, a
// middle image only between start and end images at a native resolution, and
// a middle frame time only with a middle image. The probes cannot reach those,
// since a body that fails field validation is never checked against them.
// Unlike minimax/h3/reference-to-video, audio may be the only reference
// modality ("Images, videos, and audio can be provided individually or
// together").
// Docs: https://fal.ai/models/minimax/h3-max/reference-to-video/api
export const FalMinimaxH3MaxReferenceToVideoRequestSchema = z
  .object({
    prompt: z
      .string()
      .min(1)
      .max(50000)
      .regex(/\S/, "Prompt cannot be empty or contain only whitespace")
      .describe(
        "Text prompt for video generation. Refer to reference assets by their modality and order in the reference lists: Image 1, Image 2, Video 1, Audio 1, and so on."
      ),
    reference_image_urls: z
      .array(z.string())
      .max(9)
      .optional()
      .describe(
        "URLs of subject/style reference images, referenced in the prompt as Image 1, Image 2, and so on. Reference images, videos, and audio clips must add up to at most 12 files."
      ),
    reference_video_urls: z
      .array(z.string())
      .max(3)
      .optional()
      .describe(
        "URLs of motion/reference video clips (2-15 seconds each, combined duration at most 15 seconds), referenced in the prompt as Video 1, Video 2, and so on. Reference images, videos, and audio clips must add up to at most 12 files."
      ),
    reference_audio_urls: z
      .array(z.string())
      .max(3)
      .optional()
      .describe(
        "URLs of reference audio clips (2-15 seconds each, combined duration at most 15 seconds), referenced in the prompt as Audio 1, Audio 2, and so on. Images, videos, and audio can be provided individually or together. Reference images, videos, and audio clips must add up to at most 12 files."
      ),
    image_url: z
      .string()
      .min(1)
      .nullable()
      .optional()
      .describe(
        "Optional URL of the image to use as the first frame. The video opens exactly on this image while the references keep the subjects consistent; the output canvas follows this image."
      ),
    middle_image_url: z
      .string()
      .min(1)
      .nullable()
      .optional()
      .describe(
        "Optional image to guide the video at middle_frame_time. Requires start and end images and native 480P or 768P resolution."
      ),
    middle_frame_time: z
      .number()
      .gt(0)
      .lt(15)
      .nullable()
      .optional()
      .describe(
        "Target time for the middle image, in seconds from the start. Rounded to the nearest frame at 24 fps; it must fall strictly between the first and last frames of the requested duration. Requires middle_image_url."
      ),
    end_image_url: z
      .string()
      .min(1)
      .nullable()
      .optional()
      .describe(
        "Optional URL of the image to use as the last frame. The video ends exactly on this image."
      ),
    duration: z
      .number()
      .min(0.92)
      .max(15)
      .default(5)
      .describe(
        "Video length in seconds. The output can run up to about 0.7 s longer than requested."
      ),
    resolution: z
      .enum(["480P", "768P", "1080P"])
      .default("768P")
      .describe(
        "The native generation resolution, or 1080P latent refinement from a native 768P source."
      ),
    seed: z
      .number()
      .int()
      .nullable()
      .optional()
      .describe("Random seed. A random seed is selected when omitted."),
    enable_safety_checker: z
      .boolean()
      .default(true)
      .describe("If set to true, the safety checker will be enabled."),
    sync_mode: z
      .boolean()
      .default(false)
      .describe("Return the generated video as base64 instead of a CDN URL."),
    prompt_expansion_mode: z
      .enum(["disabled", "fast", "balanced", "quality"])
      .default("balanced")
      .describe(
        "How much effort to spend rewriting the prompt before generation. 'disabled' skips prompt expansion. 'balanced' returns in about a second. 'quality' spends up to ~30s on a richer prompt."
      ),
    aspect_ratio: z
      .enum(["adaptive", "21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])
      .default("adaptive")
      .describe("The aspect ratio of the generated video."),
  })
  .refine(
    (v) =>
      (v.reference_image_urls?.length ?? 0) +
        (v.reference_video_urls?.length ?? 0) +
        (v.reference_audio_urls?.length ?? 0) <=
      12,
    {
      message:
        "minimax/h3-max/reference-to-video accepts at most 12 reference files across reference_image_urls, reference_video_urls, and reference_audio_urls",
      path: ["reference_image_urls"],
    }
  )
  .refine(
    (v) =>
      v.middle_image_url == null ||
      (v.image_url != null &&
        v.end_image_url != null &&
        v.resolution !== "1080P"),
    {
      message:
        "middle_image_url requires image_url, end_image_url, and a native 480P or 768P resolution",
      path: ["middle_image_url"],
    }
  )
  .refine((v) => v.middle_frame_time == null || v.middle_image_url != null, {
    message: "middle_frame_time requires middle_image_url",
    path: ["middle_frame_time"],
  });
export type FalMinimaxH3MaxReferenceToVideoRequest = z.input<
  typeof FalMinimaxH3MaxReferenceToVideoRequestSchema
>;
export type FalMinimaxH3MaxReferenceToVideoRequestInput =
  FalMinimaxH3MaxReferenceToVideoRequest;
export type FalMinimaxH3MaxReferenceToVideoParsedRequest = z.output<
  typeof FalMinimaxH3MaxReferenceToVideoRequestSchema
>;

// H3 Max Turbo reference-to-video takes H3 Max reference-to-video's fields
// without the first, middle and last frames, plus an ordered
// `reference_conditions` list (queue OpenAPI read 2026-10-31). Unbilled 422
// probes the same day showed the same validator as H3 Max: only `prompt` is
// required, a whitespace-only prompt is refused, `prompt_expansion_mode`
// takes four modes, and each condition needs an image, video or audio type
// and a non-empty URL. A non-null `image_url` is refused, so the frame fields
// are left out. The two refinements restate published rules: at most 12
// reference files, and the ordered list in place of the per-type lists.
// Docs: https://fal.ai/models/minimax/h3-max-turbo/reference-to-video/api
const FalMinimaxH3MaxTurboReferenceConditionSchema = z.object({
  type: z
    .enum(["image", "video", "audio"])
    .describe("Reference modality. Cross-modality list order is semantic."),
  url: z.string().min(1).describe("URL of the reference media."),
});
export const FalMinimaxH3MaxTurboReferenceToVideoRequestSchema = z
  .object({
    prompt: z
      .string()
      .min(1)
      .max(50000)
      .regex(/\S/, "Prompt cannot be empty or contain only whitespace")
      .describe(
        "Text prompt for video generation. Refer to reference assets by their modality and order in the reference lists: Image 1, Image 2, Video 1, Audio 1, and so on."
      ),
    reference_image_urls: z
      .array(z.string())
      .max(9)
      .optional()
      .describe(
        "URLs of subject/style reference images, referenced in the prompt as Image 1, Image 2, and so on. Reference images, videos, and audio clips must add up to at most 12 files."
      ),
    reference_video_urls: z
      .array(z.string())
      .max(3)
      .optional()
      .describe(
        "URLs of motion/reference video clips (2-15 seconds each, combined duration at most 15 seconds), referenced in the prompt as Video 1, Video 2, and so on. Reference images, videos, and audio clips must add up to at most 12 files."
      ),
    reference_audio_urls: z
      .array(z.string())
      .max(3)
      .optional()
      .describe(
        "URLs of reference audio clips (2-15 seconds each, combined duration at most 15 seconds), referenced in the prompt as Audio 1, Audio 2, and so on. Images, videos, and audio can be provided individually or together. Reference images, videos, and audio clips must add up to at most 12 files."
      ),
    duration: z
      .number()
      .min(0.92)
      .max(15)
      .default(5)
      .describe(
        "Video length in seconds. The output can run up to about 0.7 s longer than requested."
      ),
    resolution: z
      .enum(["480P", "768P", "1080P"])
      .default("768P")
      .describe(
        "The native generation resolution, or 1080P latent refinement from a native 768P source."
      ),
    seed: z
      .number()
      .int()
      .nullable()
      .optional()
      .describe("Random seed. A random seed is selected when omitted."),
    enable_safety_checker: z
      .boolean()
      .default(true)
      .describe("If set to true, the safety checker will be enabled."),
    sync_mode: z
      .boolean()
      .default(false)
      .describe("Return the generated video as base64 instead of a CDN URL."),
    prompt_expansion_mode: z
      .enum(["disabled", "fast", "balanced", "quality"])
      .default("balanced")
      .describe(
        "How much effort to spend rewriting the prompt before generation. 'disabled' skips prompt expansion. 'balanced' returns in about a second. 'quality' spends up to ~30s on a richer prompt."
      ),
    aspect_ratio: z
      .enum(["adaptive", "21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])
      .default("adaptive")
      .describe("The aspect ratio of the generated video."),
    reference_conditions: z
      .array(FalMinimaxH3MaxTurboReferenceConditionSchema)
      .max(12)
      .optional()
      .describe(
        "Ordered reference list; cross-modality order is semantic and is preserved end-to-end. Do not combine with reference_*_urls."
      ),
  })
  .refine(
    (v) =>
      (v.reference_image_urls?.length ?? 0) +
        (v.reference_video_urls?.length ?? 0) +
        (v.reference_audio_urls?.length ?? 0) <=
      12,
    {
      message:
        "minimax/h3-max-turbo/reference-to-video accepts at most 12 reference files across reference_image_urls, reference_video_urls, and reference_audio_urls",
      path: ["reference_image_urls"],
    }
  )
  .refine(
    (v) =>
      (v.reference_conditions?.length ?? 0) === 0 ||
      (v.reference_image_urls?.length ?? 0) +
        (v.reference_video_urls?.length ?? 0) +
        (v.reference_audio_urls?.length ?? 0) ===
        0,
    {
      message:
        "reference_conditions replaces reference_image_urls, reference_video_urls, and reference_audio_urls; do not combine them",
      path: ["reference_conditions"],
    }
  );
export type FalMinimaxH3MaxTurboReferenceToVideoRequest = z.input<
  typeof FalMinimaxH3MaxTurboReferenceToVideoRequestSchema
>;
export type FalMinimaxH3MaxTurboReferenceToVideoRequestInput =
  FalMinimaxH3MaxTurboReferenceToVideoRequest;
export type FalMinimaxH3MaxTurboReferenceToVideoParsedRequest = z.output<
  typeof FalMinimaxH3MaxTurboReferenceToVideoRequestSchema
>;

// Upstream refuses every media URL here, `video_url` and each
// `reference_image_urls` entry, unless it is "an HTTPS URL without
// credentials or fragments" (unbilled 422 probes, 2026-10-07): an `http:`
// URL, a `user:pass@` authority and a `#fragment` were each refused, and an
// upper-case `HTTPS:` scheme was accepted. The pattern restates that rule. It
// spells the scheme's case out rather than using the `i` flag, which JSON
// Schema's `pattern` drops.
const FalMinimaxH3MaxThreeDToVideoMediaUrlSchema = z
  .string()
  .regex(
    /^[Hh][Tt][Tt][Pp][Ss]:\/\/[^\s/?#@]+(?:[/?][^\s#]*)?$/,
    "Media must be an HTTPS URL without credentials or fragments"
  );

// The live OpenAPI closes the input (`additionalProperties: false`), and the
// same probes confirmed it ("Extra inputs are not permitted"), so the schema
// is strict like its minimax/h3-max/recast sibling. They also showed that
// `video_url` is the only required field, that
// `max_generated_reference_images` takes integers only (a string, a fraction
// and a boolean were refused), and that an empty or blank Scene Intent is
// accepted. The output duration is not a request field: it follows the
// source video.
// Docs: https://fal.ai/models/minimax/h3-max/3d-to-video/api
export const FalMinimaxH3MaxThreeDToVideoRequestSchema = z
  .object({
    video_url: FalMinimaxH3MaxThreeDToVideoMediaUrlSchema.describe(
      "Blender video, up to 15 seconds and 32 shots, at a public HTTPS URL."
    ),
    prompt: z
      .string()
      .max(2000)
      .nullable()
      .optional()
      .describe(
        "Optional clarification of what your proxies represent or how they move, for example: 'The moving block represents a running person.' Camera, trajectories, timing and object count remain defined by the video."
      ),
    reference_image_urls: z
      .array(FalMinimaxH3MaxThreeDToVideoMediaUrlSchema)
      .max(8)
      .optional()
      .describe(
        "Optional environment, subject, interior or detail references. When supplied, uses these images directly without visual planning or generating new images; Scene Intent is optional. Without references, automatically creates appearance references within your new-image limit. Camera and movement always come from the video."
      ),
    max_generated_reference_images: z
      .number()
      .int()
      .min(1)
      .max(8)
      .default(2)
      .describe(
        "Maximum NEW images to generate when no reference images are supplied. Ignored when reference images are supplied. Uses fewer when enough views are covered. Uncovered shots stay in the video."
      ),
    resolution: z
      .enum(["480P", "768P", "1080P"])
      .default("768P")
      .describe(
        "Output quality. Duration is taken automatically from the video."
      ),
  })
  .strict();
export type FalMinimaxH3MaxThreeDToVideoRequest = z.input<
  typeof FalMinimaxH3MaxThreeDToVideoRequestSchema
>;
export type FalMinimaxH3MaxThreeDToVideoRequestInput =
  FalMinimaxH3MaxThreeDToVideoRequest;
export type FalMinimaxH3MaxThreeDToVideoParsedRequest = z.output<
  typeof FalMinimaxH3MaxThreeDToVideoRequestSchema
>;

// Upstream requires only `image_url` and `audio_url` and closes `resolution`
// to the four documented values (unbilled 422 probes, 2026-10-08). The same
// probes showed that `seed` takes integers from 0 to 2147483647 only, that an
// unknown field is accepted, so the schema is not strict, and that neither
// media URL is checked for its form before generation. The output length is
// not a request field: it follows the supplied audio.
// Docs: https://fal.ai/models/minimax/h3-max/lip-sync/image-to-video/api
export const FalMinimaxH3MaxLipSyncImageToVideoRequestSchema = z.object({
  image_url: z
    .string()
    .describe(
      "Image to animate. The aspect ratio must be between 0.4 and 2.5."
    ),
  audio_url: z
    .string()
    .describe(
      "Audio to synchronize the mouth movements to, at least 5 seconds long. Supports up to 15 minutes. The output video matches the supplied audio duration."
    ),
  resolution: z
    .enum(["480P", "768P", "1080P", "2K"])
    .default("768P")
    .describe(
      "Output resolution. Uses the supported aspect ratio nearest the image."
    ),
  enable_transcription: z
    .boolean()
    .default(false)
    .describe(
      "Transcribe the supplied audio to guide lip synchronization. When disabled, synchronize to the audio without a transcript."
    ),
  seed: z
    .number()
    .int()
    .min(0)
    .max(2147483647)
    .nullable()
    .optional()
    .describe("Random seed; selected randomly if omitted."),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe("Enable content safety checks."),
});
export type FalMinimaxH3MaxLipSyncImageToVideoRequest = z.input<
  typeof FalMinimaxH3MaxLipSyncImageToVideoRequestSchema
>;
export type FalMinimaxH3MaxLipSyncImageToVideoRequestInput =
  FalMinimaxH3MaxLipSyncImageToVideoRequest;
export type FalMinimaxH3MaxLipSyncImageToVideoParsedRequest = z.output<
  typeof FalMinimaxH3MaxLipSyncImageToVideoRequestSchema
>;

// The live OpenAPI documents the same input as minimax/h3-max/image-to-video,
// field for field: it lists `prompt_expansion_mode` as required while giving
// it a default, and types it as a plain string with three examples. Upstream's
// validator settles both here too: a `{}` body is refused for `prompt` alone,
// and an unknown mode is refused with "Input should be 'disabled', 'fast',
// 'balanced' or 'quality'" (three unbilled 422 probes, 2026-10-08). So the
// field defaults to `balanced` and takes the four values the validator
// accepts. Both images are optional: with neither, upstream handles the
// request as text-to-video.
// Docs: https://fal.ai/models/minimax/h3-max-turbo/image-to-video/api
export const FalMinimaxH3MaxTurboImageToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(50000)
    .describe("Text prompt for video generation"),
  duration: z
    .number()
    .min(0.92)
    .max(15)
    .default(5)
    .describe(
      "Video length in seconds. The output can run up to about 0.7 s longer than requested. Use at least 2 s with target_audio_url."
    ),
  resolution: z
    .enum(["480P", "768P", "1080P"])
    .default("768P")
    .describe(
      "The native generation resolution, or 1080P latent refinement from a native 768P source."
    ),
  seed: z
    .number()
    .int()
    .nullable()
    .optional()
    .describe("Random seed. A random seed is selected when omitted."),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe("If set to true, the safety checker will be enabled."),
  sync_mode: z
    .boolean()
    .default(false)
    .describe("Return the generated video as base64 instead of a CDN URL."),
  prompt_expansion_mode: z
    .enum(["disabled", "fast", "balanced", "quality"])
    .default("balanced")
    .describe(
      "How much effort to spend rewriting the prompt before generation. 'disabled' skips prompt expansion. 'balanced' returns in about a second. 'quality' spends up to ~30s on a richer prompt."
    ),
  target_audio_url: z
    .string()
    .min(1)
    .regex(/\S/)
    .nullable()
    .optional()
    .describe(
      "Optional URL of an audio clip at least 2 seconds long (maximum 15 MB) to pin to the generated soundtrack. Longer clips are trimmed to the generated video's length, keeping the beginning. The original audio replaces the output soundtrack, padded with silence if shorter than the video, without changing playback speed. Exceptionally high sample rates may be resampled to 96 kHz. Accepts an HTTP(S) URL or a base64 data URI."
    ),
  image_url: z
    .string()
    .nullable()
    .optional()
    .describe(
      "Optional URL of the image to use as the first frame. When provided, the output canvas follows this image. If only end_image_url is provided, the canvas follows that last frame instead. If both images are omitted, the request is handled as text-to-video (16:9 by default)."
    ),
  end_image_url: z
    .string()
    .nullable()
    .optional()
    .describe(
      "Optional URL of the image to use as the last frame. It may be provided alone for end-only keyframe generation; in that case the output canvas follows this image."
    ),
});
export type FalMinimaxH3MaxTurboImageToVideoRequest = z.input<
  typeof FalMinimaxH3MaxTurboImageToVideoRequestSchema
>;
export type FalMinimaxH3MaxTurboImageToVideoRequestInput =
  FalMinimaxH3MaxTurboImageToVideoRequest;
export type FalMinimaxH3MaxTurboImageToVideoParsedRequest = z.output<
  typeof FalMinimaxH3MaxTurboImageToVideoRequestSchema
>;

// The live OpenAPI documents the same input as minimax/h3-max/text-to-video,
// field for field: it lists `prompt_expansion_mode` as required while giving
// it a default, and types it as a plain string with three examples. Upstream's
// validator settles both here too: a `{}` body is refused for `prompt` alone,
// and an unknown mode is refused with "Input should be 'disabled', 'fast',
// 'balanced' or 'quality'" (three unbilled 422 probes, 2026-10-08). So the
// field defaults to `balanced` and takes the four values the validator
// accepts. The same probes showed that upstream closes `aspect_ratio` to the
// six documented ratios.
// Docs: https://fal.ai/models/minimax/h3-max-turbo/text-to-video/api
export const FalMinimaxH3MaxTurboTextToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(50000)
    .describe("Text prompt for video generation"),
  duration: z
    .number()
    .min(0.92)
    .max(15)
    .default(5)
    .describe(
      "Video length in seconds. The output can run up to about 0.7 s longer than requested. Use at least 2 s with target_audio_url."
    ),
  resolution: z
    .enum(["480P", "768P", "1080P"])
    .default("768P")
    .describe(
      "The native generation resolution, or 1080P latent refinement from a native 768P source."
    ),
  seed: z
    .number()
    .int()
    .nullable()
    .optional()
    .describe("Random seed. A random seed is selected when omitted."),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe("If set to true, the safety checker will be enabled."),
  sync_mode: z
    .boolean()
    .default(false)
    .describe("Return the generated video as base64 instead of a CDN URL."),
  prompt_expansion_mode: z
    .enum(["disabled", "fast", "balanced", "quality"])
    .default("balanced")
    .describe(
      "How much effort to spend rewriting the prompt before generation. 'disabled' skips prompt expansion. 'balanced' returns in about a second. 'quality' spends up to ~30s on a richer prompt."
    ),
  target_audio_url: z
    .string()
    .min(1)
    .regex(/\S/)
    .nullable()
    .optional()
    .describe(
      "Optional URL of an audio clip at least 2 seconds long (maximum 15 MB) to pin to the generated soundtrack. Longer clips are trimmed to the generated video's length, keeping the beginning. The original audio replaces the output soundtrack, padded with silence if shorter than the video, without changing playback speed. Exceptionally high sample rates may be resampled to 96 kHz. Accepts an HTTP(S) URL or a base64 data URI."
    ),
  aspect_ratio: z
    .enum(["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])
    .default("16:9")
    .describe("The aspect ratio of the generated video."),
});
export type FalMinimaxH3MaxTurboTextToVideoRequest = z.input<
  typeof FalMinimaxH3MaxTurboTextToVideoRequestSchema
>;
export type FalMinimaxH3MaxTurboTextToVideoRequestInput =
  FalMinimaxH3MaxTurboTextToVideoRequest;
export type FalMinimaxH3MaxTurboTextToVideoParsedRequest = z.output<
  typeof FalMinimaxH3MaxTurboTextToVideoRequestSchema
>;

// The live OpenAPI requires `prompt` alone, and five unbilled 422 probes
// (2026-10-08) found upstream's validator to match it: `duration` is an
// integer from 1 to 15, `resolution` and `aspect_ratio` are closed to the
// documented values, and `prompt` stops at 4096 characters with no minimum.
// An unknown field drew no error, so the object is not strict.
// Docs: https://fal.ai/models/xai/grok-imagine-video/v1.5/text-to-video/api
export const FalXaiGrokImagineVideoV1p5TextToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .max(4096)
    .describe("Text description of the desired video."),
  duration: z
    .number()
    .int()
    .min(1)
    .max(15)
    .default(6)
    .describe("Video duration in seconds."),
  resolution: z
    .enum(["480p", "720p", "1080p"])
    .default("720p")
    .describe("Resolution of the output video."),
  aspect_ratio: z
    .enum(["16:9", "4:3", "3:2", "1:1", "2:3", "3:4", "9:16", "21:9", "5:2"])
    .default("16:9")
    .describe("Aspect ratio of the generated video."),
});
export type FalXaiGrokImagineVideoV1p5TextToVideoRequest = z.input<
  typeof FalXaiGrokImagineVideoV1p5TextToVideoRequestSchema
>;
export type FalXaiGrokImagineVideoV1p5TextToVideoRequestInput =
  FalXaiGrokImagineVideoV1p5TextToVideoRequest;
export type FalXaiGrokImagineVideoV1p5TextToVideoParsedRequest = z.output<
  typeof FalXaiGrokImagineVideoV1p5TextToVideoRequestSchema
>;

// The live OpenAPI requires `prompt` and `image_url`, and six unbilled 422
// probes (2026-10-08) found upstream's validator to match it: `duration` is an
// integer from 1 to 15, `resolution` is closed to the documented values,
// `prompt` stops at 4096 characters with no minimum, and `image_url` must be
// a string, though not one checked as a URL. The endpoint documents no
// `aspect_ratio`, and the validator ignored one, as it ignored an unknown
// field, so the object is not strict.
// Docs: https://fal.ai/models/xai/grok-imagine-video/v1.5/image-to-video/api
export const FalXaiGrokImagineVideoV1p5ImageToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .max(4096)
    .describe("Text description of desired changes or motion in the video."),
  duration: z
    .number()
    .int()
    .min(1)
    .max(15)
    .default(6)
    .describe("Video duration in seconds."),
  resolution: z
    .enum(["480p", "720p", "1080p"])
    .default("720p")
    .describe("Resolution of the output video."),
  image_url: z
    .string()
    .describe("URL of the input image for video generation."),
});
export type FalXaiGrokImagineVideoV1p5ImageToVideoRequest = z.input<
  typeof FalXaiGrokImagineVideoV1p5ImageToVideoRequestSchema
>;
export type FalXaiGrokImagineVideoV1p5ImageToVideoRequestInput =
  FalXaiGrokImagineVideoV1p5ImageToVideoRequest;
export type FalXaiGrokImagineVideoV1p5ImageToVideoParsedRequest = z.output<
  typeof FalXaiGrokImagineVideoV1p5ImageToVideoRequestSchema
>;

// The live OpenAPI requires `prompt` and `video_url`, and seven unbilled 422
// probes (2026-10-08) found upstream's validator to match it: `resolution` is
// closed to the documented lower-case values (`360P` and `4K` are refused),
// `prompt` stops at 20,000 characters with no minimum, and `video_url` must be
// a string, though not one checked as a URL. The endpoint documents no
// duration or aspect ratio, and the validator ignored both, as it ignored an
// unknown field, so the object is not strict.
// Docs: https://fal.ai/models/google/gemini-omni-flash/v1.1/edit/api
export const FalGeminiOmniFlashV1p1EditRequestSchema = z.object({
  prompt: z
    .string()
    .max(20_000)
    .describe("A simple instruction describing the edit."),
  video_url: z.string().describe("URL of the video to edit."),
  resolution: z
    .enum(["360p", "720p", "1080p", "4k"])
    .default("720p")
    .describe("The resolution of the edited video."),
});
export type FalGeminiOmniFlashV1p1EditRequest = z.input<
  typeof FalGeminiOmniFlashV1p1EditRequestSchema
>;
export type FalGeminiOmniFlashV1p1EditRequestInput =
  FalGeminiOmniFlashV1p1EditRequest;
export type FalGeminiOmniFlashV1p1EditParsedRequest = z.output<
  typeof FalGeminiOmniFlashV1p1EditRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-11-11
// (sha256 c9219206492f5ab5117bddbf35355c4fde4649978b382a876569f72b50be8bda). Field order follows x-fal-order-properties.
// It requires `prompt` and `video_url`, as v1.1 edit does; `prompt` has no
// minimum, and the source video may run at most 15 seconds.
// Docs: https://fal.ai/models/google/gemini-omni-flash/v1.2/edit/api
export const FalGeminiOmniFlashV1p2EditRequestSchema = z.object({
  prompt: z
    .string()
    .max(20_000)
    .describe("A simple instruction describing the edit."),
  video_url: z
    .string()
    .describe("URL of the video to edit. Must be at most 15 seconds long."),
  resolution: z
    .enum(["360p", "720p", "1080p", "4k"])
    .default("720p")
    .describe("The resolution of the edited video."),
});
export type FalGeminiOmniFlashV1p2EditRequest = z.input<
  typeof FalGeminiOmniFlashV1p2EditRequestSchema
>;
export type FalGeminiOmniFlashV1p2EditRequestInput =
  FalGeminiOmniFlashV1p2EditRequest;
export type FalGeminiOmniFlashV1p2EditParsedRequest = z.output<
  typeof FalGeminiOmniFlashV1p2EditRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-11-11
// (sha256 804f837794efcde3514911f4b6089a42c04003b194f2077262b28da6d1175570). Field order follows x-fal-order-properties.
// Only `prompt` is required. Against v1.1 the output runs up to 15 seconds,
// and each reference video may run 15 seconds too.
// Docs: https://fal.ai/models/google/gemini-omni-flash/v1.2/reference-to-video/api
export const FalGeminiOmniFlashV1p2ReferenceToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .max(20_000)
    .describe(
      "The text prompt describing the video. Reference media is sent in list order before the prompt."
    ),
  image_urls: z
    .array(z.string())
    .max(10)
    .optional()
    .describe("URLs of up to ten reference images to incorporate."),
  reference_video_urls: z
    .array(z.string())
    .max(3)
    .optional()
    .describe(
      "URLs of up to three reference videos. Each video must be at most 15 seconds long."
    ),
  aspect_ratio: z
    .enum(["16:9", "9:16"])
    .default("16:9")
    .describe("The aspect ratio of the generated video."),
  resolution: z
    .enum(["360p", "720p", "1080p", "4k"])
    .default("720p")
    .describe("The resolution of the generated video."),
  duration: z
    .number()
    .int()
    .min(3)
    .max(15)
    .default(8)
    .describe("The duration of the generated video, in seconds."),
});
export type FalGeminiOmniFlashV1p2ReferenceToVideoRequest = z.input<
  typeof FalGeminiOmniFlashV1p2ReferenceToVideoRequestSchema
>;
export type FalGeminiOmniFlashV1p2ReferenceToVideoRequestInput =
  FalGeminiOmniFlashV1p2ReferenceToVideoRequest;
export type FalGeminiOmniFlashV1p2ReferenceToVideoParsedRequest = z.output<
  typeof FalGeminiOmniFlashV1p2ReferenceToVideoRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-11-11
// (sha256 70ab26589e1d0941277201af135bf4e80b1e63548444258e4997ebcf465d7505). Field order follows x-fal-order-properties.
// Only `prompt` is required. Against v1.1 the output runs up to 15 seconds.
// Docs: https://fal.ai/models/google/gemini-omni-flash/v1.2/text-to-video/api
export const FalGeminiOmniFlashV1p2TextToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .max(20_000)
    .describe("The text prompt describing the video you want to generate."),
  aspect_ratio: z
    .enum(["16:9", "9:16"])
    .default("16:9")
    .describe("The aspect ratio of the generated video."),
  resolution: z
    .enum(["360p", "720p", "1080p", "4k"])
    .default("720p")
    .describe("The resolution of the generated video."),
  duration: z
    .number()
    .int()
    .min(3)
    .max(15)
    .default(8)
    .describe("The duration of the generated video, in seconds."),
});
export type FalGeminiOmniFlashV1p2TextToVideoRequest = z.input<
  typeof FalGeminiOmniFlashV1p2TextToVideoRequestSchema
>;
export type FalGeminiOmniFlashV1p2TextToVideoRequestInput =
  FalGeminiOmniFlashV1p2TextToVideoRequest;
export type FalGeminiOmniFlashV1p2TextToVideoParsedRequest = z.output<
  typeof FalGeminiOmniFlashV1p2TextToVideoRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-11-11
// (sha256 333c44ce2e20f0122928184dba7d73deb14b318b2d8e016fe1b8ef04341e0827). Field order follows x-fal-order-properties.
// `prompt` and `image_url` are required. Against v1.1 the output runs up to
// 15 seconds, and the descriptions add a 10-second cap when an end image is
// provided. Five unbilled 422 pairing probes (2026-11-11) drew a `duration`
// error for 16 seconds but none for 15 or 11 seconds with `end_image_url`
// set, so upstream does not check that cap at field level. It stays in the
// descriptions only; no refinement restates it.
// Docs: https://fal.ai/models/google/gemini-omni-flash/v1.2/image-to-video/api
export const FalGeminiOmniFlashV1p2ImageToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .max(20_000)
    .describe(
      "The text prompt describing how the first image should be animated or interpolated into the optional end image."
    ),
  image_url: z.string().describe("URL of the first frame to animate."),
  end_image_url: z
    .string()
    .nullable()
    .optional()
    .describe(
      "Optional URL of the end frame. When provided, the model interpolates between the two images in their listed order and the duration is capped at 10 seconds."
    ),
  aspect_ratio: z
    .enum(["16:9", "9:16"])
    .default("16:9")
    .describe("The aspect ratio of the generated video."),
  resolution: z
    .enum(["360p", "720p", "1080p", "4k"])
    .default("720p")
    .describe("The resolution of the generated video."),
  duration: z
    .number()
    .int()
    .min(3)
    .max(15)
    .default(8)
    .describe(
      "The duration of the generated video, in seconds. At most 10 seconds when an end image is provided."
    ),
});
export type FalGeminiOmniFlashV1p2ImageToVideoRequest = z.input<
  typeof FalGeminiOmniFlashV1p2ImageToVideoRequestSchema
>;
export type FalGeminiOmniFlashV1p2ImageToVideoRequestInput =
  FalGeminiOmniFlashV1p2ImageToVideoRequest;
export type FalGeminiOmniFlashV1p2ImageToVideoParsedRequest = z.output<
  typeof FalGeminiOmniFlashV1p2ImageToVideoRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-11-11
// (sha256 af1581b1a8499a3245d80ae7cfb050e4821ee4e9cfae0dc2bc540f0a5cc4b054). Field order follows x-fal-order-properties.
// `prompt` and `video_url` are required. `duration` counts only the new
// continuation, from 3 to 10 seconds; there is no aspect ratio field.
// Docs: https://fal.ai/models/google/gemini-omni-flash/v1.2/extend/api
export const FalGeminiOmniFlashV1p2ExtendRequestSchema = z.object({
  prompt: z
    .string()
    .max(20_000)
    .describe("The text prompt describing how the video should continue."),
  video_url: z
    .string()
    .describe(
      "URL of the video to extend. Any length is accepted; the model conditions on the last 10 seconds and appends the continuation."
    ),
  resolution: z
    .enum(["360p", "720p", "1080p", "4k"])
    .default("720p")
    .describe("The resolution of the extended video."),
  duration: z
    .number()
    .int()
    .min(3)
    .max(10)
    .default(8)
    .describe("The duration of the continuation, in seconds."),
});
export type FalGeminiOmniFlashV1p2ExtendRequest = z.input<
  typeof FalGeminiOmniFlashV1p2ExtendRequestSchema
>;
export type FalGeminiOmniFlashV1p2ExtendRequestInput =
  FalGeminiOmniFlashV1p2ExtendRequest;
export type FalGeminiOmniFlashV1p2ExtendParsedRequest = z.output<
  typeof FalGeminiOmniFlashV1p2ExtendRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-11-11
// (sha256 51d3827b0f3ae4c125616ce0044add99adf771b6cfa129c8d585e5cb2d00131e). Field order follows x-fal-order-properties.
// Only `video_url` is required. The card's overview mentions an optional text
// instruction, but the OpenAPI publishes no prompt field, so none is declared.
// The target must exceed the source's resolution and the source may run at
// most 15 seconds; the request carries the source only as a URL, so both
// rules stay in the descriptions.
// Docs: https://fal.ai/models/google/gemini-omni-flash/v1.2/upscale/api
export const FalGeminiOmniFlashV1p2UpscaleRequestSchema = z.object({
  video_url: z
    .string()
    .describe("URL of the video to upscale. Must be at most 15 seconds long."),
  resolution: z
    .enum(["720p", "1080p", "4k"])
    .default("1080p")
    .describe(
      "The target resolution of the upscaled video. Must be higher than the source video's resolution."
    ),
});
export type FalGeminiOmniFlashV1p2UpscaleRequest = z.input<
  typeof FalGeminiOmniFlashV1p2UpscaleRequestSchema
>;
export type FalGeminiOmniFlashV1p2UpscaleRequestInput =
  FalGeminiOmniFlashV1p2UpscaleRequest;
export type FalGeminiOmniFlashV1p2UpscaleParsedRequest = z.output<
  typeof FalGeminiOmniFlashV1p2UpscaleRequestSchema
>;

// The live OpenAPI requires only `prompt`, and ten unbilled 422 probes
// (2026-10-08) found upstream's validator to match it: `image_urls` holds at
// most ten strings and `reference_video_urls` at most three, with no minimum
// and no URL check on either; `duration` is an integer from 3 to 10 (4.5 is
// refused); `aspect_ratio` and `resolution` are closed to the documented
// values (`1:1`, `360P` and `4K` are refused); and `prompt` stops at 20,000
// characters with no minimum. The validator ignored an unknown field, so the
// object is not strict.
// Docs: https://fal.ai/models/google/gemini-omni-flash/v1.1/reference-to-video/api
export const FalGeminiOmniFlashV1p1ReferenceToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .max(20_000)
    .describe(
      "The text prompt describing the video. Reference media is sent in list order before the prompt."
    ),
  image_urls: z
    .array(z.string())
    .max(10)
    .optional()
    .describe("URLs of reference images to incorporate into the video."),
  reference_video_urls: z
    .array(z.string())
    .max(3)
    .optional()
    .describe(
      "URLs of up to three reference videos. Each video must be at most three seconds long."
    ),
  aspect_ratio: z
    .enum(["16:9", "9:16"])
    .default("16:9")
    .describe("The aspect ratio of the generated video."),
  resolution: z
    .enum(["360p", "720p", "1080p", "4k"])
    .default("720p")
    .describe("The resolution of the generated video."),
  duration: z
    .number()
    .int()
    .min(3)
    .max(10)
    .default(8)
    .describe("The duration of the generated video, in seconds."),
});
export type FalGeminiOmniFlashV1p1ReferenceToVideoRequest = z.input<
  typeof FalGeminiOmniFlashV1p1ReferenceToVideoRequestSchema
>;
export type FalGeminiOmniFlashV1p1ReferenceToVideoRequestInput =
  FalGeminiOmniFlashV1p1ReferenceToVideoRequest;
export type FalGeminiOmniFlashV1p1ReferenceToVideoParsedRequest = z.output<
  typeof FalGeminiOmniFlashV1p1ReferenceToVideoRequestSchema
>;

// The live OpenAPI requires `prompt` and `image_url`, and eleven unbilled 422
// probes (2026-10-08) found upstream's validator to match it: `image_url` must
// be a string and `end_image_url` a string or null, with no URL check on
// either; `duration` is an integer from 3 to 10 (4.5 is refused);
// `aspect_ratio` and `resolution` are closed to the documented values (`1:1`,
// `360P` and `4K` are refused); and `prompt` stops at 20,000 characters with
// no minimum. The validator ignored an unknown field, so the object is not
// strict.
// Docs: https://fal.ai/models/google/gemini-omni-flash/v1.1/image-to-video/api
export const FalGeminiOmniFlashV1p1ImageToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .max(20_000)
    .describe(
      "The text prompt describing how the first image should be animated or interpolated into the optional end image."
    ),
  image_url: z.string().describe("URL of the first frame to animate."),
  end_image_url: z
    .string()
    .nullable()
    .optional()
    .describe(
      "Optional URL of the end frame. When provided, the model interpolates between the two images in their listed order."
    ),
  aspect_ratio: z
    .enum(["16:9", "9:16"])
    .default("16:9")
    .describe("The aspect ratio of the generated video."),
  resolution: z
    .enum(["360p", "720p", "1080p", "4k"])
    .default("720p")
    .describe("The resolution of the generated video."),
  duration: z
    .number()
    .int()
    .min(3)
    .max(10)
    .default(8)
    .describe("The duration of the generated video, in seconds."),
});
export type FalGeminiOmniFlashV1p1ImageToVideoRequest = z.input<
  typeof FalGeminiOmniFlashV1p1ImageToVideoRequestSchema
>;
export type FalGeminiOmniFlashV1p1ImageToVideoRequestInput =
  FalGeminiOmniFlashV1p1ImageToVideoRequest;
export type FalGeminiOmniFlashV1p1ImageToVideoParsedRequest = z.output<
  typeof FalGeminiOmniFlashV1p1ImageToVideoRequestSchema
>;

// The live OpenAPI requires only `prompt`, and twelve unbilled 422 probes
// (2026-10-08) found upstream's validator to match it: `prompt` must be a
// string of at most 20,000 characters, with no minimum; `duration` is an
// integer from 3 to 10 (4.5 and null are refused); and `aspect_ratio` and
// `resolution` are closed to the documented values (`1:1`, null, `360P` and
// `4K` are refused). The validator ignored an unknown field, so the object is
// not strict.
// Docs: https://fal.ai/models/google/gemini-omni-flash/v1.1/text-to-video/api
export const FalGeminiOmniFlashV1p1TextToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .max(20_000)
    .describe("The text prompt describing the video you want to generate."),
  aspect_ratio: z
    .enum(["16:9", "9:16"])
    .default("16:9")
    .describe("The aspect ratio of the generated video."),
  resolution: z
    .enum(["360p", "720p", "1080p", "4k"])
    .default("720p")
    .describe("The resolution of the generated video."),
  duration: z
    .number()
    .int()
    .min(3)
    .max(10)
    .default(8)
    .describe("The duration of the generated video, in seconds."),
});
export type FalGeminiOmniFlashV1p1TextToVideoRequest = z.input<
  typeof FalGeminiOmniFlashV1p1TextToVideoRequestSchema
>;
export type FalGeminiOmniFlashV1p1TextToVideoRequestInput =
  FalGeminiOmniFlashV1p1TextToVideoRequest;
export type FalGeminiOmniFlashV1p1TextToVideoParsedRequest = z.output<
  typeof FalGeminiOmniFlashV1p1TextToVideoRequestSchema
>;

// The live OpenAPI requires only `prompt`, and sixteen unbilled 422 probes
// (2026-10-08) found upstream's validator to match it: `prompt` is a string of
// 1 to 5,000 characters; `duration`, `resolution`, `aspect_ratio` and `fps`
// are closed to the documented values (null is refused for each);
// `camera_motion` is the documented set or null. The validator ignored an
// unknown field, so the object is not strict. As on the image-to-video/fast
// sibling, the documented coupling of duration to resolution and frame rate
// is a cross-field rule upstream enforces; the duration's description states
// it, and this schema does not encode it.
// Docs: https://fal.ai/models/lightricks/ltx-2.5/text-to-video/fast/api
export const FalLightricksLtx2p5TextToVideoFastRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(5000)
    .describe("The prompt to use for the generated video"),
  // A fixed vocabulary, not a model registry, so it stays a closed union.
  duration: z
    .union([
      z.literal(6),
      z.literal(8),
      z.literal(10),
      z.literal(12),
      z.literal(14),
      z.literal(16),
      z.literal(18),
      z.literal(20),
      z.literal("auto"),
    ])
    .default("auto")
    .describe(
      "The duration of the generated video in seconds. At 720p and 1080p, 24 or 25 FPS supports up to 20 seconds, while 48 or 50 FPS supports up to 10 seconds. At 1440p and 2160p, all frame rates support up to 10 seconds. Set to 'auto' to let the model choose the duration automatically."
    ),
  resolution: z
    .enum(["720p", "1080p", "1440p", "2160p"])
    .default("1080p")
    .describe("The resolution of the generated video."),
  aspect_ratio: z
    .enum(["16:9", "9:16"])
    .default("16:9")
    .describe("The aspect ratio of the generated video"),
  fps: z
    .union([z.literal(24), z.literal(25), z.literal(48), z.literal(50)])
    .default(25)
    .describe("The frames per second of the generated video."),
  generate_audio: z
    .boolean()
    .default(true)
    .describe("Whether to generate audio for the generated video"),
  camera_motion: z
    .enum([
      "dolly_in",
      "dolly_out",
      "dolly_left",
      "dolly_right",
      "jib_up",
      "jib_down",
      "static",
      "focus_shift",
    ])
    .nullable()
    .optional()
    .describe("Optional camera motion applied to the generated video."),
});
export type FalLightricksLtx2p5TextToVideoFastRequest = z.input<
  typeof FalLightricksLtx2p5TextToVideoFastRequestSchema
>;
export type FalLightricksLtx2p5TextToVideoFastRequestInput =
  FalLightricksLtx2p5TextToVideoFastRequest;
export type FalLightricksLtx2p5TextToVideoFastParsedRequest = z.output<
  typeof FalLightricksLtx2p5TextToVideoFastRequestSchema
>;

// The live OpenAPI requires only `prompt`, and eighteen unbilled 422 probes
// (2026-10-08) found upstream's validator to match it: `prompt` is a string of
// 1 to 5,000 characters; `duration`, `resolution`, `aspect_ratio` and `fps`
// are closed to the documented values (null is refused for each), which omit
// the fast tier's 12 to 20 seconds, 1440p, 2160p and 48 FPS; `camera_motion`
// is the documented set or null. The validator ignored an unknown field, so
// the object is not strict.
// Docs: https://fal.ai/models/lightricks/ltx-2.5/text-to-video/pro/api
export const FalLightricksLtx2p5TextToVideoProRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(5000)
    .describe("The prompt to use for the generated video"),
  // A fixed vocabulary, not a model registry, so it stays a closed union.
  duration: z
    .union([z.literal(6), z.literal(8), z.literal(10), z.literal("auto")])
    .default("auto")
    .describe(
      "The duration of the generated video in seconds, up to 10 seconds. Set to 'auto' to let the model choose the duration automatically."
    ),
  resolution: z
    .enum(["720p", "1080p"])
    .default("1080p")
    .describe("The resolution of the generated video."),
  aspect_ratio: z
    .enum(["16:9", "9:16"])
    .default("16:9")
    .describe("The aspect ratio of the generated video"),
  fps: z
    .union([z.literal(24), z.literal(25), z.literal(50)])
    .default(25)
    .describe("The frames per second of the generated video."),
  generate_audio: z
    .boolean()
    .default(true)
    .describe("Whether to generate audio for the generated video"),
  camera_motion: z
    .enum([
      "dolly_in",
      "dolly_out",
      "dolly_left",
      "dolly_right",
      "jib_up",
      "jib_down",
      "static",
      "focus_shift",
    ])
    .nullable()
    .optional()
    .describe("Optional camera motion applied to the generated video."),
});
export type FalLightricksLtx2p5TextToVideoProRequest = z.input<
  typeof FalLightricksLtx2p5TextToVideoProRequestSchema
>;
export type FalLightricksLtx2p5TextToVideoProRequestInput =
  FalLightricksLtx2p5TextToVideoProRequest;
export type FalLightricksLtx2p5TextToVideoProParsedRequest = z.output<
  typeof FalLightricksLtx2p5TextToVideoProRequestSchema
>;

// The live OpenAPI requires only `audio_url`, and seventeen unbilled 422
// probes (2026-10-08) found upstream's validator to match it: `audio_url` is
// a string (null is refused); `image_url` is a string or null; `prompt` is a
// string of 1 to 5,000 characters or null; `guidance_scale` is a number from
// 1 to 50 or null; `aspect_ratio` is closed to the documented values (null is
// refused). The validator ignored an unknown field, so the object is not
// strict, and it checked neither media URL's form. The refinement restates
// the rule both media descriptions publish: without an image, a prompt is
// required. The probes cannot reach it, since a body that fails field
// validation is never checked against it. The audio's length limit (2 to 10
// seconds on the pro tier) is a property of the file, not of the request, so
// the description states it and this schema does not encode it.
// Docs: https://fal.ai/models/lightricks/ltx-2.5/audio-to-video/pro/api
export const FalLightricksLtx2p5AudioToVideoProRequestSchema = z
  .object({
    audio_url: z
      .string()
      .describe(
        "URL of the audio file to generate a video from. Duration must be between 2 and 20 seconds; pro models support a maximum of 10 seconds. Must be publicly accessible or base64 data URI."
      ),
    image_url: z
      .string()
      .nullable()
      .optional()
      .describe(
        "URL of an image to use as the first frame of the video. If not provided, prompt is required."
      ),
    prompt: z
      .string()
      .min(1)
      .max(5000)
      .nullable()
      .optional()
      .describe(
        "Text description of how the video should be generated. Required if image_url is not provided. When image_url is provided, this describes how the image should be animated."
      ),
    guidance_scale: z
      .number()
      .min(1)
      .max(50)
      .nullable()
      .optional()
      .describe(
        "Guidance scale for video generation. Higher values make the output more closely follow the prompt. Defaults to 5 for text-to-video, or 9 when providing an image."
      ),
    aspect_ratio: z
      .enum(["auto", "16:9", "9:16"])
      .default("auto")
      .describe(
        "The aspect ratio of the generated video. If 'auto', the aspect ratio will be determined automatically based on the input image, or defaults to 16:9 if no image is provided."
      ),
  })
  .refine((v) => v.image_url != null || v.prompt != null, {
    message:
      "lightricks/ltx-2.5/audio-to-video/pro requires prompt when image_url is not provided",
    path: ["prompt"],
  });
export type FalLightricksLtx2p5AudioToVideoProRequest = z.input<
  typeof FalLightricksLtx2p5AudioToVideoProRequestSchema
>;
export type FalLightricksLtx2p5AudioToVideoProRequestInput =
  FalLightricksLtx2p5AudioToVideoProRequest;
export type FalLightricksLtx2p5AudioToVideoProParsedRequest = z.output<
  typeof FalLightricksLtx2p5AudioToVideoProRequestSchema
>;

// The live OpenAPI requires only `audio_url`, and seventeen unbilled 422
// probes (2026-10-08) found upstream's validator to match it, answering as it
// does for the pro tier: `audio_url` is a string (null is refused);
// `image_url` is a string or null; `prompt` is a string of 1 to 5,000
// characters or null; `guidance_scale` is a number from 1 to 50 or null;
// `aspect_ratio` is closed to the documented values (null is refused). The
// validator ignored an unknown field, so the object is not strict, and it
// checked neither media URL's form. The refinement restates the rule both
// media descriptions publish: without an image, a prompt is required. The
// probes cannot reach it, since a body that fails field validation is never
// checked against it. The audio's length limit (2 to 20 seconds on the fast
// tier) is a property of the file, not of the request, so the description
// states it and this schema does not encode it.
// Docs: https://fal.ai/models/lightricks/ltx-2.5/audio-to-video/fast/api
export const FalLightricksLtx2p5AudioToVideoFastRequestSchema = z
  .object({
    audio_url: z
      .string()
      .describe(
        "URL of the audio file to generate a video from. Duration must be between 2 and 20 seconds; pro models support a maximum of 10 seconds. Must be publicly accessible or base64 data URI."
      ),
    image_url: z
      .string()
      .nullable()
      .optional()
      .describe(
        "URL of an image to use as the first frame of the video. If not provided, prompt is required."
      ),
    prompt: z
      .string()
      .min(1)
      .max(5000)
      .nullable()
      .optional()
      .describe(
        "Text description of how the video should be generated. Required if image_url is not provided. When image_url is provided, this describes how the image should be animated."
      ),
    guidance_scale: z
      .number()
      .min(1)
      .max(50)
      .nullable()
      .optional()
      .describe(
        "Guidance scale for video generation. Higher values make the output more closely follow the prompt. Defaults to 5 for text-to-video, or 9 when providing an image."
      ),
    aspect_ratio: z
      .enum(["auto", "16:9", "9:16"])
      .default("auto")
      .describe(
        "The aspect ratio of the generated video. If 'auto', the aspect ratio will be determined automatically based on the input image, or defaults to 16:9 if no image is provided."
      ),
  })
  .refine((v) => v.image_url != null || v.prompt != null, {
    message:
      "lightricks/ltx-2.5/audio-to-video/fast requires prompt when image_url is not provided",
    path: ["prompt"],
  });
export type FalLightricksLtx2p5AudioToVideoFastRequest = z.input<
  typeof FalLightricksLtx2p5AudioToVideoFastRequestSchema
>;
export type FalLightricksLtx2p5AudioToVideoFastRequestInput =
  FalLightricksLtx2p5AudioToVideoFastRequest;
export type FalLightricksLtx2p5AudioToVideoFastParsedRequest = z.output<
  typeof FalLightricksLtx2p5AudioToVideoFastRequestSchema
>;

const FalKlingVideoV3TurboStandardTextToVideoKlingV3MultiPromptElementSchema =
  z.object({
    prompt: z.string().describe("The prompt for this shot."),
    duration: z
      .enum([
        "1",
        "2",
        "3",
        "4",
        "5",
        "6",
        "7",
        "8",
        "9",
        "10",
        "11",
        "12",
        "13",
        "14",
        "15",
      ])
      .default("5")
      .describe("The duration of this shot in seconds"),
  });

// Pinned to the live queue OpenAPI read on 2026-10-08
// (sha256 bfc28f267f80d27856a8d98a21988eefe395216750e988e53d9fe649ee4fc7fd). Field order follows x-fal-order-properties.
// Docs: https://fal.ai/models/fal-ai/kling-video/v3/turbo/standard/text-to-video/api
export const FalKlingVideoV3TurboStandardTextToVideoRequestSchema = z
  .object({
    prompt: z
      .string()
      .max(3072)
      .nullable()
      .optional()
      .describe(
        "Text prompt to generate the video with. For best results keep the prompt under 2500 characters. Mutually exclusive with `multi_prompt`."
      ),
    multi_prompt: z
      .array(
        FalKlingVideoV3TurboStandardTextToVideoKlingV3MultiPromptElementSchema
      )
      .nullable()
      .optional()
      .describe(
        "Multi-shot storyboard (1-6 shots). Each shot has its own prompt and duration; the total duration must not exceed 15s. Mutually exclusive with `prompt`."
      ),
    aspect_ratio: z
      .enum(["16:9", "9:16", "1:1"])
      .default("16:9")
      .describe("The aspect ratio (width:height) of the generated video."),
    duration: z
      .enum([
        "3",
        "4",
        "5",
        "6",
        "7",
        "8",
        "9",
        "10",
        "11",
        "12",
        "13",
        "14",
        "15",
      ])
      .default("5")
      .describe("Video length in seconds."),
  })
  .refine((v) => !(v.multi_prompt != null && v.prompt != null), {
    message:
      "fal-ai/kling-video/v3/turbo/standard/text-to-video multi_prompt and prompt are mutually exclusive",
    path: ["prompt"],
  });
export type FalKlingVideoV3TurboStandardTextToVideoRequest = z.input<
  typeof FalKlingVideoV3TurboStandardTextToVideoRequestSchema
>;
export type FalKlingVideoV3TurboStandardTextToVideoRequestInput =
  FalKlingVideoV3TurboStandardTextToVideoRequest;
export type FalKlingVideoV3TurboStandardTextToVideoParsedRequest = z.output<
  typeof FalKlingVideoV3TurboStandardTextToVideoRequestSchema
>;

const FalKlingVideoV3TurboStandardImageToVideoKlingV3MultiPromptElementSchema =
  z.object({
    prompt: z.string().describe("The prompt for this shot."),
    duration: z
      .enum([
        "1",
        "2",
        "3",
        "4",
        "5",
        "6",
        "7",
        "8",
        "9",
        "10",
        "11",
        "12",
        "13",
        "14",
        "15",
      ])
      .default("5")
      .describe("The duration of this shot in seconds"),
  });

// Pinned to the live queue OpenAPI read on 2026-10-08
// (sha256 241098dfefdebefe28a34cd7ef2b0b3cdd08572deb0a7f4587ff94e2288bc59e). Field order follows x-fal-order-properties.
// Docs: https://fal.ai/models/fal-ai/kling-video/v3/turbo/standard/image-to-video/api
export const FalKlingVideoV3TurboStandardImageToVideoRequestSchema = z
  .object({
    prompt: z
      .string()
      .max(3072)
      .nullable()
      .optional()
      .describe(
        "Optional text prompt. For best results keep the prompt under 2500 characters. Mutually exclusive with `multi_prompt`."
      ),
    multi_prompt: z
      .array(
        FalKlingVideoV3TurboStandardImageToVideoKlingV3MultiPromptElementSchema
      )
      .nullable()
      .optional()
      .describe(
        "Multi-shot storyboard (1-6 shots). Each shot has its own prompt and duration; the total duration must not exceed 15s. Mutually exclusive with `prompt`."
      ),
    image_url: z
      .string()
      .describe(
        "First-frame reference image. Formats: .jpg/.jpeg/.png; max 50MB; min 300px per side; aspect ratio within 1:2.5 to 2.5:1."
      ),
    duration: z
      .enum([
        "3",
        "4",
        "5",
        "6",
        "7",
        "8",
        "9",
        "10",
        "11",
        "12",
        "13",
        "14",
        "15",
      ])
      .default("5")
      .describe("Video length in seconds."),
  })
  .refine((v) => !(v.multi_prompt != null && v.prompt != null), {
    message:
      "fal-ai/kling-video/v3/turbo/standard/image-to-video multi_prompt and prompt are mutually exclusive",
    path: ["prompt"],
  });
export type FalKlingVideoV3TurboStandardImageToVideoRequest = z.input<
  typeof FalKlingVideoV3TurboStandardImageToVideoRequestSchema
>;
export type FalKlingVideoV3TurboStandardImageToVideoRequestInput =
  FalKlingVideoV3TurboStandardImageToVideoRequest;
export type FalKlingVideoV3TurboStandardImageToVideoParsedRequest = z.output<
  typeof FalKlingVideoV3TurboStandardImageToVideoRequestSchema
>;

const FalKlingVideoV3TurboProTextToVideoKlingV3MultiPromptElementSchema =
  z.object({
    prompt: z.string().describe("The prompt for this shot."),
    duration: z
      .enum([
        "1",
        "2",
        "3",
        "4",
        "5",
        "6",
        "7",
        "8",
        "9",
        "10",
        "11",
        "12",
        "13",
        "14",
        "15",
      ])
      .default("5")
      .describe("The duration of this shot in seconds"),
  });

// Pinned to the live queue OpenAPI read on 2026-10-08
// (sha256 cba18c45da7f9c3cb4e6e5799d9d831b6eb2527448b562ba6bf48760b2eb4723). Field order follows x-fal-order-properties.
// Docs: https://fal.ai/models/fal-ai/kling-video/v3/turbo/pro/text-to-video/api
export const FalKlingVideoV3TurboProTextToVideoRequestSchema = z
  .object({
    prompt: z
      .string()
      .max(3072)
      .nullable()
      .optional()
      .describe(
        "Text prompt to generate the video with. For best results keep the prompt under 2500 characters. Mutually exclusive with `multi_prompt`."
      ),
    multi_prompt: z
      .array(FalKlingVideoV3TurboProTextToVideoKlingV3MultiPromptElementSchema)
      .nullable()
      .optional()
      .describe(
        "Multi-shot storyboard (1-6 shots). Each shot has its own prompt and duration; the total duration must not exceed 15s. Mutually exclusive with `prompt`."
      ),
    aspect_ratio: z
      .enum(["16:9", "9:16", "1:1"])
      .default("16:9")
      .describe("The aspect ratio (width:height) of the generated video."),
    duration: z
      .enum([
        "3",
        "4",
        "5",
        "6",
        "7",
        "8",
        "9",
        "10",
        "11",
        "12",
        "13",
        "14",
        "15",
      ])
      .default("5")
      .describe("Video length in seconds."),
  })
  .refine((v) => !(v.multi_prompt != null && v.prompt != null), {
    message:
      "fal-ai/kling-video/v3/turbo/pro/text-to-video multi_prompt and prompt are mutually exclusive",
    path: ["prompt"],
  });
export type FalKlingVideoV3TurboProTextToVideoRequest = z.input<
  typeof FalKlingVideoV3TurboProTextToVideoRequestSchema
>;
export type FalKlingVideoV3TurboProTextToVideoRequestInput =
  FalKlingVideoV3TurboProTextToVideoRequest;
export type FalKlingVideoV3TurboProTextToVideoParsedRequest = z.output<
  typeof FalKlingVideoV3TurboProTextToVideoRequestSchema
>;

const FalKlingVideoV3TurboProImageToVideoKlingV3MultiPromptElementSchema =
  z.object({
    prompt: z.string().describe("The prompt for this shot."),
    duration: z
      .enum([
        "1",
        "2",
        "3",
        "4",
        "5",
        "6",
        "7",
        "8",
        "9",
        "10",
        "11",
        "12",
        "13",
        "14",
        "15",
      ])
      .default("5")
      .describe("The duration of this shot in seconds"),
  });

// Pinned to the live queue OpenAPI read on 2026-10-08
// (sha256 43cab73a0ae9037b68d3efe4bcb85a8425ea6f35418b11574b891f16bbbe7c87). Field order follows x-fal-order-properties.
// Docs: https://fal.ai/models/fal-ai/kling-video/v3/turbo/pro/image-to-video/api
export const FalKlingVideoV3TurboProImageToVideoRequestSchema = z
  .object({
    prompt: z
      .string()
      .max(3072)
      .nullable()
      .optional()
      .describe(
        "Optional text prompt. For best results keep the prompt under 2500 characters. Mutually exclusive with `multi_prompt`."
      ),
    multi_prompt: z
      .array(FalKlingVideoV3TurboProImageToVideoKlingV3MultiPromptElementSchema)
      .nullable()
      .optional()
      .describe(
        "Multi-shot storyboard (1-6 shots). Each shot has its own prompt and duration; the total duration must not exceed 15s. Mutually exclusive with `prompt`."
      ),
    image_url: z
      .string()
      .describe(
        "First-frame reference image. Formats: .jpg/.jpeg/.png; max 50MB; min 300px per side; aspect ratio within 1:2.5 to 2.5:1."
      ),
    duration: z
      .enum([
        "3",
        "4",
        "5",
        "6",
        "7",
        "8",
        "9",
        "10",
        "11",
        "12",
        "13",
        "14",
        "15",
      ])
      .default("5")
      .describe("Video length in seconds."),
  })
  .refine((v) => !(v.multi_prompt != null && v.prompt != null), {
    message:
      "fal-ai/kling-video/v3/turbo/pro/image-to-video multi_prompt and prompt are mutually exclusive",
    path: ["prompt"],
  });
export type FalKlingVideoV3TurboProImageToVideoRequest = z.input<
  typeof FalKlingVideoV3TurboProImageToVideoRequestSchema
>;
export type FalKlingVideoV3TurboProImageToVideoRequestInput =
  FalKlingVideoV3TurboProImageToVideoRequest;
export type FalKlingVideoV3TurboProImageToVideoParsedRequest = z.output<
  typeof FalKlingVideoV3TurboProImageToVideoRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-10-08
// (sha256 2d79f33cef2f2a6c196f66a3cb6bf720f86ede40075e79e06c45e10323b42dc1). Field order follows x-fal-order-properties.
// Docs: https://fal.ai/models/alibaba/qwen-audio-3-tts/api
export const FalAlibabaQwenAudio3TtsRequestSchema = z.object({
  text: z.string().min(1).max(2000).describe("The text to convert to speech."),
  voice: z
    .enum([
      "Cherry",
      "Serena",
      "Ethan",
      "Chelsie",
      "Momo",
      "Vivian",
      "Moon",
      "Maia",
      "Kai",
      "Nofish",
      "Bella",
      "Jennifer",
      "Ryan",
      "Katerina",
      "Aiden",
      "Mia",
      "Mochi",
      "Bellona",
      "Vincent",
      "Bunny",
      "Neil",
      "Elias",
      "Arthur",
      "Nini",
      "Seren",
      "Pip",
      "Stella",
      "Bodega",
      "Sonrisa",
      "Alek",
      "Dolce",
      "Sohee",
      "Lenn",
      "Emilien",
      "Andre",
      "Jada",
      "Dylan",
      "Li",
      "Marcus",
      "Roy",
      "Peter",
      "Sunny",
      "Eric",
      "Rocky",
      "Kiki",
    ])
    .default("Cherry")
    .describe(
      "The voice used for speech synthesis. See the [Qwen-TTS voice list](https://www.alibabacloud.com/help/en/model-studio/qwen-tts-voice-list) for each voice's language and dialect coverage."
    ),
  language: z
    .enum([
      "Auto",
      "Chinese",
      "English",
      "Spanish",
      "Russian",
      "Italian",
      "French",
      "Korean",
      "Japanese",
      "German",
      "Portuguese",
    ])
    .default("Auto")
    .describe(
      "Language of the input text. `Auto` lets the model detect it; setting it explicitly improves pronunciation and intonation."
    ),
});
export type FalAlibabaQwenAudio3TtsRequest = z.input<
  typeof FalAlibabaQwenAudio3TtsRequestSchema
>;
export type FalAlibabaQwenAudio3TtsRequestInput =
  FalAlibabaQwenAudio3TtsRequest;
export type FalAlibabaQwenAudio3TtsParsedRequest = z.output<
  typeof FalAlibabaQwenAudio3TtsRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-10-08
// (sha256 10e9ea49b4e3c7d3298ecdd9e8eda5fb332c5122e4f699b51592c839ae2c674e). Field order follows x-fal-order-properties.
// Docs: https://fal.ai/models/alibaba/happy-horse/v1.1/reference-to-video/api
export const FalAlibabaHappyHorseV1p1ReferenceToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .describe(
      "Text prompt describing the desired video. Reference subjects from your images using ``character1``, ``character2``, ... up to ``character9`` (the order matches the order of ``image_urls``). Max 2500 characters."
    ),
  image_urls: z
    .array(z.string())
    .describe(
      "Reference images for subject consistency (1-9 images). Formats: JPEG, JPG, PNG, WEBP. Shortest side must be at least 400 px (720P or higher recommended). Max 20 MB each."
    ),
  aspect_ratio: z
    .enum(["16:9", "9:16", "1:1", "4:3", "3:4", "21:9", "9:21", "5:4", "4:5"])
    .default("16:9")
    .describe("Aspect ratio of the generated video."),
  resolution: z
    .enum(["720p", "1080p"])
    .default("1080p")
    .describe("Output video resolution tier."),
  duration: z
    .union([
      z.literal(3),
      z.literal(4),
      z.literal(5),
      z.literal(6),
      z.literal(7),
      z.literal(8),
      z.literal(9),
      z.literal(10),
      z.literal(11),
      z.literal(12),
      z.literal(13),
      z.literal(14),
      z.literal(15),
    ])
    .default(5)
    .describe("Output video duration in seconds (3-15)."),
  seed: z
    .number()
    .int()
    .nullable()
    .optional()
    .describe("Random seed for reproducibility (0-2147483647)."),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe(
      "Enable content moderation for input and output. Disabling it requires account authorization; unauthorized requests are always checked."
    ),
});
export type FalAlibabaHappyHorseV1p1ReferenceToVideoRequest = z.input<
  typeof FalAlibabaHappyHorseV1p1ReferenceToVideoRequestSchema
>;
export type FalAlibabaHappyHorseV1p1ReferenceToVideoRequestInput =
  FalAlibabaHappyHorseV1p1ReferenceToVideoRequest;
export type FalAlibabaHappyHorseV1p1ReferenceToVideoParsedRequest = z.output<
  typeof FalAlibabaHappyHorseV1p1ReferenceToVideoRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-10-08
// (sha256 19e08067c44b97e67233cabf1e0ccfc17ef3efb25c01fcf4d0e4f3754501de68). Field order follows x-fal-order-properties.
// Docs: https://fal.ai/models/alibaba/happy-horse/v1.1/image-to-video/api
export const FalAlibabaHappyHorseV1p1ImageToVideoRequestSchema = z.object({
  image_url: z
    .string()
    .describe(
      "URL of the first frame image. Formats: JPEG, JPG, PNG, BMP, WEBP. Dimensions must be at least 300px. Aspect ratio must be between 1:2.5 and 2.5:1. Max 20 MB."
    ),
  prompt: z
    .string()
    .nullable()
    .optional()
    .describe(
      "Optional text prompt guiding the animation. Max 2500 characters."
    ),
  resolution: z
    .enum(["720p", "1080p"])
    .default("1080p")
    .describe("Output video resolution tier."),
  duration: z
    .union([
      z.literal(3),
      z.literal(4),
      z.literal(5),
      z.literal(6),
      z.literal(7),
      z.literal(8),
      z.literal(9),
      z.literal(10),
      z.literal(11),
      z.literal(12),
      z.literal(13),
      z.literal(14),
      z.literal(15),
    ])
    .default(5)
    .describe("Output video duration in seconds (3-15)."),
  seed: z
    .number()
    .int()
    .nullable()
    .optional()
    .describe("Random seed for reproducibility (0-2147483647)."),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe(
      "Enable content moderation for input and output. Disabling it requires account authorization; unauthorized requests are always checked."
    ),
});
export type FalAlibabaHappyHorseV1p1ImageToVideoRequest = z.input<
  typeof FalAlibabaHappyHorseV1p1ImageToVideoRequestSchema
>;
export type FalAlibabaHappyHorseV1p1ImageToVideoRequestInput =
  FalAlibabaHappyHorseV1p1ImageToVideoRequest;
export type FalAlibabaHappyHorseV1p1ImageToVideoParsedRequest = z.output<
  typeof FalAlibabaHappyHorseV1p1ImageToVideoRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-10-08
// (sha256 6ef799aab74dd454c97802c98b8e8151130e7b09ad878eb7457bc5a091688955). Field order follows x-fal-order-properties.
// Docs: https://fal.ai/models/alibaba/happy-horse/v1.1/text-to-video/api
export const FalAlibabaHappyHorseV1p1TextToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .describe("Text prompt describing the desired video. Max 2500 characters."),
  aspect_ratio: z
    .enum(["16:9", "9:16", "1:1", "4:3", "3:4", "21:9", "9:21", "5:4", "4:5"])
    .default("16:9")
    .describe("Aspect ratio of the generated video."),
  resolution: z
    .enum(["720p", "1080p"])
    .default("1080p")
    .describe("Output video resolution tier."),
  duration: z
    .union([
      z.literal(3),
      z.literal(4),
      z.literal(5),
      z.literal(6),
      z.literal(7),
      z.literal(8),
      z.literal(9),
      z.literal(10),
      z.literal(11),
      z.literal(12),
      z.literal(13),
      z.literal(14),
      z.literal(15),
    ])
    .default(5)
    .describe("Output video duration in seconds (3-15)."),
  seed: z
    .number()
    .int()
    .nullable()
    .optional()
    .describe("Random seed for reproducibility (0-2147483647)."),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe(
      "Enable content moderation for input and output. Disabling it requires account authorization; unauthorized requests are always checked."
    ),
});
export type FalAlibabaHappyHorseV1p1TextToVideoRequest = z.input<
  typeof FalAlibabaHappyHorseV1p1TextToVideoRequestSchema
>;
export type FalAlibabaHappyHorseV1p1TextToVideoRequestInput =
  FalAlibabaHappyHorseV1p1TextToVideoRequest;
export type FalAlibabaHappyHorseV1p1TextToVideoParsedRequest = z.output<
  typeof FalAlibabaHappyHorseV1p1TextToVideoRequestSchema
>;

// A HappyHorse 1.0 media URL. Unbilled 422 probes on 2026-10-31 refused ""
// and ftp:// and an upper-case HTTPS:// scheme, and accepted http://,
// https:// and a data URI, with the message restated here.
const happyHorseMediaUrl = z
  .string()
  .regex(
    /^(https?:\/\/|data:)/,
    "Input must be a valid HTTPS URL or a Data URI"
  );

// Pinned to the live queue OpenAPI read on 2026-10-31
// (sha256 09b7bf1c49675e4031b99e43fd365628d7deab19aa0bc8432e6374b1d5d91b12). Field order follows x-fal-order-properties.
// The same day's unbilled 422 probes also showed the URL rule above and a
// cap of 5 reference images. A prompt over 2,500 characters and a seed
// outside 0-2147483647 drew no field error, so those stay in the
// descriptions.
// Docs: https://fal.ai/models/alibaba/happy-horse/video-edit/api
export const FalAlibabaHappyHorseVideoEditRequestSchema = z.object({
  video_url: happyHorseMediaUrl.describe(
    "URL of the source video to edit. Formats: MP4, MOV (H.264 recommended). Duration: 3-60 s. Longer side ≤ 2160 px, shorter side ≥ 320 px. Aspect ratio between 1:2.5 and 2.5:1. Frame rate > 8 fps. Max 100 MB. The output video preserves the source aspect ratio. Output duration matches the input video, capped at 15 s (longer inputs are truncated to the first 15 s)."
  ),
  prompt: z
    .string()
    .min(1)
    .describe(
      "Text prompt describing the desired edit. Reference any supplied reference images using @Image1, @Image2, ... up to @Image5. Max 2500 characters."
    ),
  reference_image_urls: z
    .array(happyHorseMediaUrl)
    .max(5, "Maximum 5 reference images allowed")
    .nullable()
    .optional()
    .describe(
      "Optional reference images used to guide the edit (up to 5). Formats: JPEG, JPG, PNG, WEBP. Dimensions must be at least 300px. Aspect ratio between 1:2.5 and 2.5:1. Max 10 MB each."
    ),
  resolution: z
    .enum(["720p", "1080p"])
    .default("1080p")
    .describe("Output video resolution tier."),
  audio_setting: z
    .enum(["auto", "origin"])
    .default("auto")
    .describe(
      "Audio handling. 'auto': model decides whether to regenerate audio. 'origin': preserve the original audio from the input video."
    ),
  seed: z
    .number()
    .int()
    .nullable()
    .optional()
    .describe("Random seed for reproducibility (0-2147483647)."),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe(
      "Enable content moderation for input and output. Disabling it requires account authorization; unauthorized requests are always checked."
    ),
});
export type FalAlibabaHappyHorseVideoEditRequest = z.input<
  typeof FalAlibabaHappyHorseVideoEditRequestSchema
>;
export type FalAlibabaHappyHorseVideoEditRequestInput =
  FalAlibabaHappyHorseVideoEditRequest;
export type FalAlibabaHappyHorseVideoEditParsedRequest = z.output<
  typeof FalAlibabaHappyHorseVideoEditRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-10-31
// (sha256 3434de690251ddc092f4458c56b1f094d166399bdb4d1a75e8a187ecdcbb7f35). Field order follows x-fal-order-properties.
// It matches v1.1 text-to-video except for the five aspect ratios.
// Docs: https://fal.ai/models/alibaba/happy-horse/text-to-video/api
export const FalAlibabaHappyHorseTextToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .describe("Text prompt describing the desired video. Max 2500 characters."),
  aspect_ratio: z
    .enum(["16:9", "9:16", "1:1", "4:3", "3:4"])
    .default("16:9")
    .describe("Aspect ratio of the generated video."),
  resolution: z
    .enum(["720p", "1080p"])
    .default("1080p")
    .describe("Output video resolution tier."),
  duration: z
    .union([
      z.literal(3),
      z.literal(4),
      z.literal(5),
      z.literal(6),
      z.literal(7),
      z.literal(8),
      z.literal(9),
      z.literal(10),
      z.literal(11),
      z.literal(12),
      z.literal(13),
      z.literal(14),
      z.literal(15),
    ])
    .default(5)
    .describe("Output video duration in seconds (3-15)."),
  seed: z
    .number()
    .int()
    .nullable()
    .optional()
    .describe("Random seed for reproducibility (0-2147483647)."),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe(
      "Enable content moderation for input and output. Disabling it requires account authorization; unauthorized requests are always checked."
    ),
});
export type FalAlibabaHappyHorseTextToVideoRequest = z.input<
  typeof FalAlibabaHappyHorseTextToVideoRequestSchema
>;
export type FalAlibabaHappyHorseTextToVideoRequestInput =
  FalAlibabaHappyHorseTextToVideoRequest;
export type FalAlibabaHappyHorseTextToVideoParsedRequest = z.output<
  typeof FalAlibabaHappyHorseTextToVideoRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-10-31
// (sha256 93960e9d97e21a4681e2671bca46adb9f6c79a1fa10296f0762b44264e2f8d7a). Field order follows x-fal-order-properties.
// It matches v1.1 image-to-video except for a 10 MB image cap. Unbilled 422
// probes the same day showed the HappyHorse 1.0 URL rule on image_url.
// Docs: https://fal.ai/models/alibaba/happy-horse/image-to-video/api
export const FalAlibabaHappyHorseImageToVideoRequestSchema = z.object({
  image_url: happyHorseMediaUrl.describe(
    "URL of the first frame image. Formats: JPEG, JPG, PNG, BMP, WEBP. Dimensions must be at least 300px. Aspect ratio must be between 1:2.5 and 2.5:1. Max 10 MB."
  ),
  prompt: z
    .string()
    .nullable()
    .optional()
    .describe(
      "Optional text prompt guiding the animation. Max 2500 characters."
    ),
  resolution: z
    .enum(["720p", "1080p"])
    .default("1080p")
    .describe("Output video resolution tier."),
  duration: z
    .union([
      z.literal(3),
      z.literal(4),
      z.literal(5),
      z.literal(6),
      z.literal(7),
      z.literal(8),
      z.literal(9),
      z.literal(10),
      z.literal(11),
      z.literal(12),
      z.literal(13),
      z.literal(14),
      z.literal(15),
    ])
    .default(5)
    .describe("Output video duration in seconds (3-15)."),
  seed: z
    .number()
    .int()
    .nullable()
    .optional()
    .describe("Random seed for reproducibility (0-2147483647)."),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe(
      "Enable content moderation for input and output. Disabling it requires account authorization; unauthorized requests are always checked."
    ),
});
export type FalAlibabaHappyHorseImageToVideoRequest = z.input<
  typeof FalAlibabaHappyHorseImageToVideoRequestSchema
>;
export type FalAlibabaHappyHorseImageToVideoRequestInput =
  FalAlibabaHappyHorseImageToVideoRequest;
export type FalAlibabaHappyHorseImageToVideoParsedRequest = z.output<
  typeof FalAlibabaHappyHorseImageToVideoRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-10-31
// (sha256 273b084e9ee70e333a94d35a0abf6e212eb2fc7a96ccb9200ff64f5793b3610a). Field order follows x-fal-order-properties.
// It matches v1.1 reference-to-video except for the five aspect ratios and a
// 10 MB image cap. Unbilled 422 probes the same day showed the HappyHorse
// 1.0 URL rule on each image and the 1-9 image count, restated here.
// Docs: https://fal.ai/models/alibaba/happy-horse/reference-to-video/api
export const FalAlibabaHappyHorseReferenceToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .describe(
      "Text prompt describing the desired video. Reference subjects from your images using ``character1``, ``character2``, ... up to ``character9`` (the order matches the order of ``image_urls``). Max 2500 characters."
    ),
  image_urls: z
    .array(happyHorseMediaUrl)
    .min(1, "At least 1 reference image is required")
    .max(9, "Maximum 9 reference images allowed")
    .describe(
      "Reference images for subject consistency (1-9 images). Formats: JPEG, JPG, PNG, WEBP. Shortest side must be at least 400 px (720P or higher recommended). Max 10 MB each."
    ),
  aspect_ratio: z
    .enum(["16:9", "9:16", "1:1", "4:3", "3:4"])
    .default("16:9")
    .describe("Aspect ratio of the generated video."),
  resolution: z
    .enum(["720p", "1080p"])
    .default("1080p")
    .describe("Output video resolution tier."),
  duration: z
    .union([
      z.literal(3),
      z.literal(4),
      z.literal(5),
      z.literal(6),
      z.literal(7),
      z.literal(8),
      z.literal(9),
      z.literal(10),
      z.literal(11),
      z.literal(12),
      z.literal(13),
      z.literal(14),
      z.literal(15),
    ])
    .default(5)
    .describe("Output video duration in seconds (3-15)."),
  seed: z
    .number()
    .int()
    .nullable()
    .optional()
    .describe("Random seed for reproducibility (0-2147483647)."),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe(
      "Enable content moderation for input and output. Disabling it requires account authorization; unauthorized requests are always checked."
    ),
});
export type FalAlibabaHappyHorseReferenceToVideoRequest = z.input<
  typeof FalAlibabaHappyHorseReferenceToVideoRequestSchema
>;
export type FalAlibabaHappyHorseReferenceToVideoRequestInput =
  FalAlibabaHappyHorseReferenceToVideoRequest;
export type FalAlibabaHappyHorseReferenceToVideoParsedRequest = z.output<
  typeof FalAlibabaHappyHorseReferenceToVideoRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-10-08
// (sha256 15115befba2212917f30e6792e1216e68c97023871654b7ac26f337d6fbe2752). Field order follows x-fal-order-properties.
// Docs: https://fal.ai/models/blackforestlabs/flux-3/edit-video/api
export const FalBlackforestlabsFlux3EditVideoRequestSchema = z.object({
  prompt: z
    .string()
    .max(4096)
    .describe(
      "The text prompt describing how to change the input video. The clip is re-rendered preserving motion, timing, and framing."
    ),
  safety_tolerance: z
    .number()
    .int()
    .min(0)
    .max(4)
    .default(2)
    .describe(
      "The safety tolerance level for the generated video. 0 is the strictest and 4 is the most permissive."
    ),
  video_url: z
    .string()
    .describe("URL of the input video. MP4, under 50 MB and under 15 seconds."),
});
export type FalBlackforestlabsFlux3EditVideoRequest = z.input<
  typeof FalBlackforestlabsFlux3EditVideoRequestSchema
>;
export type FalBlackforestlabsFlux3EditVideoRequestInput =
  FalBlackforestlabsFlux3EditVideoRequest;
export type FalBlackforestlabsFlux3EditVideoParsedRequest = z.output<
  typeof FalBlackforestlabsFlux3EditVideoRequestSchema
>;

const FalBriaFiboEdit1p5EditPromptObjectSchema = z.object({
  description: z
    .string()
    .nullable()
    .optional()
    .describe("A description of the object to be generated."),
  location: z
    .string()
    .nullable()
    .optional()
    .describe("The location of the object in the image."),
  relationship: z
    .string()
    .describe("The relationship of the object to other objects in the image."),
  relative_size: z
    .string()
    .nullable()
    .optional()
    .describe("The relative size of the object in the image."),
  shape_and_color: z
    .string()
    .nullable()
    .optional()
    .describe("The shape and color of the object."),
  texture: z
    .string()
    .nullable()
    .optional()
    .describe("The texture of the object."),
  appearance_details: z
    .string()
    .nullable()
    .optional()
    .describe("The appearance details of the object."),
  number_of_objects: z
    .number()
    .int()
    .nullable()
    .optional()
    .describe("The number of objects in the image."),
  pose: z
    .string()
    .nullable()
    .optional()
    .describe("The pose of the object in the image."),
  expression: z
    .string()
    .nullable()
    .optional()
    .describe("The expression of the object in the image."),
  clothing: z
    .string()
    .nullable()
    .optional()
    .describe("The clothing of the object in the image."),
  action: z
    .string()
    .nullable()
    .optional()
    .describe("The action of the object in the image."),
  gender: z
    .string()
    .nullable()
    .optional()
    .describe("The gender of the object in the image."),
  skin_tone_and_texture: z
    .string()
    .nullable()
    .optional()
    .describe("The skin tone and texture of the object in the image."),
  orientation: z
    .string()
    .nullable()
    .optional()
    .describe("The orientation of the object in the image."),
});

const FalBriaFiboEdit1p5EditLightingSchema = z.object({
  conditions: z
    .string()
    .nullable()
    .optional()
    .describe("The conditions of the lighting in the image to be generated."),
  direction: z
    .string()
    .nullable()
    .optional()
    .describe("The direction of the lighting in the image to be generated."),
  shadows: z
    .string()
    .nullable()
    .optional()
    .describe("The shadows in the image to be generated."),
});

const FalBriaFiboEdit1p5EditAestheticsSchema = z.object({
  composition: z
    .string()
    .nullable()
    .optional()
    .describe("The composition of the image to be generated."),
  color_scheme: z
    .string()
    .nullable()
    .optional()
    .describe("The color scheme of the image to be generated."),
  mood_atmosphere: z
    .string()
    .nullable()
    .optional()
    .describe("The mood and atmosphere of the image to be generated."),
  aesthetic_score: z
    .string()
    .nullable()
    .optional()
    .describe("The aesthetic score of the image to be generated."),
  preference_score: z
    .string()
    .nullable()
    .optional()
    .describe("The preference score of the image to be generated."),
});

const FalBriaFiboEdit1p5EditPhotographicCharacteristicsSchema = z.object({
  depth_of_field: z
    .string()
    .nullable()
    .optional()
    .describe("The depth of field in the image to be generated."),
  focus: z
    .string()
    .nullable()
    .optional()
    .describe("The focus in the image to be generated."),
  camera_angle: z
    .string()
    .nullable()
    .optional()
    .describe("The angle of the camera in the image to be generated."),
  lens_focal_length: z
    .string()
    .nullable()
    .optional()
    .describe("The focal length of the lens in the image to be generated."),
});

const FalBriaFiboEdit1p5EditStructuredInstructionSchema = z.object({
  short_description: z
    .string()
    .nullable()
    .optional()
    .describe("A short description of the image to be generated."),
  objects: z
    .array(FalBriaFiboEdit1p5EditPromptObjectSchema)
    .nullable()
    .default([])
    .describe(
      "A list of objects in the image to be generated, along with their attributes and relationships to other objects in the image."
    ),
  background_setting: z
    .string()
    .nullable()
    .optional()
    .describe("The background setting of the image to be generated."),
  lighting: FalBriaFiboEdit1p5EditLightingSchema.nullable()
    .optional()
    .describe("The lighting of the image to be generated."),
  aesthetics: FalBriaFiboEdit1p5EditAestheticsSchema.nullable()
    .optional()
    .describe("The aesthetics of the image to be generated."),
  photographic_characteristics:
    FalBriaFiboEdit1p5EditPhotographicCharacteristicsSchema.nullable()
      .optional()
      .describe(
        "The photographic characteristics of the image to be generated."
      ),
  style_medium: z
    .string()
    .nullable()
    .optional()
    .describe("The style medium of the image to be generated."),
  text_render: z
    .array(z.unknown())
    .nullable()
    .default([])
    .describe("A list of text to be rendered in the image."),
  context: z
    .string()
    .nullable()
    .optional()
    .describe("The context of the image to be generated."),
  artistic_style: z
    .string()
    .nullable()
    .optional()
    .describe("The artistic style of the image to be generated."),
  edit_instruction: z
    .string()
    .nullable()
    .optional()
    .describe("The edit instruction for the image."),
});

// Pinned to the live queue OpenAPI read on 2026-10-08
// (sha256 8f2dd05d32cfe817ded5a34248afc7fe915074995a3b25eb547546d09c45319a). Field order follows x-fal-order-properties.
// Docs: https://fal.ai/models/bria/fibo-edit-1.5/edit/api
export const FalBriaFiboEdit1p5EditRequestSchema = z.object({
  image_urls: z
    .array(z.string())
    .nullable()
    .optional()
    .describe(
      "1-4 reference images (files or URLs). Order is significant: the instruction is resolved against the images in the order they are sent."
    ),
  instruction: z
    .string()
    .nullable()
    .optional()
    .describe("Instruction for image editing."),
  aspect_ratio: z
    .enum(["1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9"])
    .nullable()
    .optional()
    .describe(
      "Output aspect ratio. Left unset, the output keeps the ratio of the first reference image. A chosen ratio applies only with two or more reference images; with a single reference the output keeps that image's ratio either way."
    ),
  seed: z
    .number()
    .int()
    .default(5555)
    .describe("Random seed for reproducibility."),
  mask_url: z
    .string()
    .nullable()
    .optional()
    .describe(
      "Mask (file or URL) marking the region to regenerate: white where the model should edit, black elsewhere. Single-reference requests only, and it must be the same size as that image. A masked edit comes back at the reference's own resolution."
    ),
  sync_mode: z
    .boolean()
    .default(false)
    .describe(
      "If true, returns the image directly in the response (increases latency)."
    ),
  structured_instruction:
    FalBriaFiboEdit1p5EditStructuredInstructionSchema.nullable()
      .optional()
      .describe(
        "A pre-built structured prompt, used verbatim instead of having VGL build one when no instruction is sent. Accepts what a previous edit returned."
      ),
});
export type FalBriaFiboEdit1p5EditRequest = z.input<
  typeof FalBriaFiboEdit1p5EditRequestSchema
>;
export type FalBriaFiboEdit1p5EditRequestInput = FalBriaFiboEdit1p5EditRequest;
export type FalBriaFiboEdit1p5EditParsedRequest = z.output<
  typeof FalBriaFiboEdit1p5EditRequestSchema
>;

const FalBriaFiboGen1p5TextToImagePromptObjectSchema = z.object({
  description: z
    .string()
    .nullable()
    .optional()
    .describe("A description of the object to be generated."),
  location: z
    .string()
    .nullable()
    .optional()
    .describe("The location of the object in the image."),
  relationship: z
    .string()
    .describe("The relationship of the object to other objects in the image."),
  relative_size: z
    .string()
    .nullable()
    .optional()
    .describe("The relative size of the object in the image."),
  shape_and_color: z
    .string()
    .nullable()
    .optional()
    .describe("The shape and color of the object."),
  texture: z
    .string()
    .nullable()
    .optional()
    .describe("The texture of the object."),
  appearance_details: z
    .string()
    .nullable()
    .optional()
    .describe("The appearance details of the object."),
  number_of_objects: z
    .number()
    .int()
    .nullable()
    .optional()
    .describe("The number of objects in the image."),
  pose: z
    .string()
    .nullable()
    .optional()
    .describe("The pose of the object in the image."),
  expression: z
    .string()
    .nullable()
    .optional()
    .describe("The expression of the object in the image."),
  clothing: z
    .string()
    .nullable()
    .optional()
    .describe("The clothing of the object in the image."),
  action: z
    .string()
    .nullable()
    .optional()
    .describe("The action of the object in the image."),
  gender: z
    .string()
    .nullable()
    .optional()
    .describe("The gender of the object in the image."),
  skin_tone_and_texture: z
    .string()
    .nullable()
    .optional()
    .describe("The skin tone and texture of the object in the image."),
  orientation: z
    .string()
    .nullable()
    .optional()
    .describe("The orientation of the object in the image."),
});

const FalBriaFiboGen1p5TextToImageLightingSchema = z.object({
  conditions: z
    .string()
    .nullable()
    .optional()
    .describe("The conditions of the lighting in the image to be generated."),
  direction: z
    .string()
    .nullable()
    .optional()
    .describe("The direction of the lighting in the image to be generated."),
  shadows: z
    .string()
    .nullable()
    .optional()
    .describe("The shadows in the image to be generated."),
});

const FalBriaFiboGen1p5TextToImageAestheticsSchema = z.object({
  composition: z
    .string()
    .nullable()
    .optional()
    .describe("The composition of the image to be generated."),
  color_scheme: z
    .string()
    .nullable()
    .optional()
    .describe("The color scheme of the image to be generated."),
  mood_atmosphere: z
    .string()
    .nullable()
    .optional()
    .describe("The mood and atmosphere of the image to be generated."),
  aesthetic_score: z
    .string()
    .nullable()
    .optional()
    .describe("The aesthetic score of the image to be generated."),
  preference_score: z
    .string()
    .nullable()
    .optional()
    .describe("The preference score of the image to be generated."),
});

const FalBriaFiboGen1p5TextToImagePhotographicCharacteristicsSchema = z.object({
  depth_of_field: z
    .string()
    .nullable()
    .optional()
    .describe("The depth of field in the image to be generated."),
  focus: z
    .string()
    .nullable()
    .optional()
    .describe("The focus in the image to be generated."),
  camera_angle: z
    .string()
    .nullable()
    .optional()
    .describe("The angle of the camera in the image to be generated."),
  lens_focal_length: z
    .string()
    .nullable()
    .optional()
    .describe("The focal length of the lens in the image to be generated."),
});

const FalBriaFiboGen1p5TextToImageStructuredPromptSchema = z.object({
  short_description: z
    .string()
    .nullable()
    .optional()
    .describe("A short description of the image to be generated."),
  objects: z
    .array(FalBriaFiboGen1p5TextToImagePromptObjectSchema)
    .nullable()
    .default([])
    .describe(
      "A list of objects in the image to be generated, along with their attributes and relationships to other objects in the image."
    ),
  background_setting: z
    .string()
    .nullable()
    .optional()
    .describe("The background setting of the image to be generated."),
  lighting: FalBriaFiboGen1p5TextToImageLightingSchema.nullable()
    .optional()
    .describe("The lighting of the image to be generated."),
  aesthetics: FalBriaFiboGen1p5TextToImageAestheticsSchema.nullable()
    .optional()
    .describe("The aesthetics of the image to be generated."),
  photographic_characteristics:
    FalBriaFiboGen1p5TextToImagePhotographicCharacteristicsSchema.nullable()
      .optional()
      .describe(
        "The photographic characteristics of the image to be generated."
      ),
  style_medium: z
    .string()
    .nullable()
    .optional()
    .describe("The style medium of the image to be generated."),
  text_render: z
    .array(z.unknown())
    .nullable()
    .default([])
    .describe("A list of text to be rendered in the image."),
  context: z
    .string()
    .nullable()
    .optional()
    .describe("The context of the image to be generated."),
  artistic_style: z
    .string()
    .nullable()
    .optional()
    .describe("The artistic style of the image to be generated."),
});

// Pinned to the live queue OpenAPI read on 2026-10-08
// (sha256 d09a549c7740da5690caa8b876dd119bcd8b590d8adb4fb6f0caa896b52d3778). Field order follows x-fal-order-properties.
// Docs: https://fal.ai/models/bria/fibo-gen-1.5/text-to-image/api
export const FalBriaFiboGen1p5TextToImageRequestSchema = z.object({
  prompt: z
    .string()
    .nullable()
    .optional()
    .describe("Prompt for image generation."),
  structured_prompt:
    FalBriaFiboGen1p5TextToImageStructuredPromptSchema.nullable()
      .optional()
      .describe("The structured prompt to generate an image from."),
  seed: z
    .number()
    .int()
    .default(5555)
    .describe("Random seed for reproducibility."),
  aspect_ratio: z
    .enum(["1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9"])
    .default("1:1")
    .describe(
      "Aspect ratio. Options: 1:1, 2:3, 3:2, 3:4, 4:3, 4:5, 5:4, 9:16, 16:9"
    ),
  resolution: z
    .enum(["1MP", "4MP"])
    .default("1MP")
    .describe("Output image resolution"),
  sync_mode: z
    .boolean()
    .default(false)
    .describe(
      "If true, returns the image directly in the response (increases latency)."
    ),
});
export type FalBriaFiboGen1p5TextToImageRequest = z.input<
  typeof FalBriaFiboGen1p5TextToImageRequestSchema
>;
export type FalBriaFiboGen1p5TextToImageRequestInput =
  FalBriaFiboGen1p5TextToImageRequest;
export type FalBriaFiboGen1p5TextToImageParsedRequest = z.output<
  typeof FalBriaFiboGen1p5TextToImageRequestSchema
>;

const FalElevenlabsMusicV2p5MusicAudioReferenceSchema = z
  .object({
    audio_url: z
      .string()
      .describe("URL of the audio clip to use as the style reference."),
    start_ms: z
      .number()
      .int()
      .min(0)
      .default(0)
      .describe(
        "Offset into the clip where the referenced window starts, in milliseconds."
      ),
    end_ms: z
      .number()
      .int()
      .gt(0)
      .nullable()
      .optional()
      .describe(
        "Offset into the clip where the referenced window ends, in milliseconds. Defaults to 30000ms after start_ms, or the end of the clip if it is shorter. The window must be at most 30000ms long."
      ),
    strength: z
      .enum(["low", "medium", "high", "xhigh"])
      .nullable()
      .optional()
      .describe(
        "How strongly the model follows the reference. Low lets it deviate and be more creative, high keeps it close to the reference."
      ),
  })
  .describe(
    "An audio clip whose style conditions a ``music_v2`` / ``music_v2.5`` chunk.\n\nElevenLabs conditions on a *song id*, which only exists after the clip has\nbeen uploaded to them, so the app uploads on the caller's behalf and caches\nthe resulting id (see ``ElevenLabsTTS._resolve_audio_reference``)."
  );

const FalElevenlabsMusicV2p5MusicGenerationChunkSchema = z
  .object({
    text: z
      .string()
      .describe(
        "The text to generate for this chunk. Can start with an optional section name in square brackets, e.g. [Verse 1], followed by lyric lines, plus inline directions in curly braces, e.g. {scratching}. Section names must be between 1 and 100 characters. At most 30 lines are allowed, each at most 200 characters."
      ),
    duration_ms: z
      .number()
      .int()
      .min(3000)
      .max(120000)
      .describe(
        "The duration of the chunk in milliseconds. Must be between 3000ms and 120000ms."
      ),
    positive_styles: z
      .array(z.string())
      .describe(
        "The styles and musical directions that should be present in this chunk. Use English for best results. The styles of the first chunk matter most as they set the overall tone and genre; later chunks can add nuance, progression or change direction."
      ),
    negative_styles: z
      .array(z.string())
      .nullable()
      .optional()
      .describe(
        "The styles and musical directions that should not be present in this chunk. Leaving this empty is a good default; only set it to explicitly avoid a particular style or direction."
      ),
    context_adherence: z
      .enum(["low", "medium", "high"])
      .nullable()
      .optional()
      .describe(
        "How closely this chunk follows the context of its surrounding chunks. Low adherence lets the model deviate and be more creative, high adherence keeps it consistent with the surrounding context."
      ),
    audio_reference: FalElevenlabsMusicV2p5MusicAudioReferenceSchema.nullable()
      .optional()
      .describe(
        "An audio clip whose style conditions this chunk. The reference on the first chunk matters most: it influences every later chunk, so condition from the first chunk to style the whole song."
      ),
  })
  .describe(
    "One generation chunk of a ``music_v2`` / ``music_v2.5`` composition plan.\n\nThe v2 models replaced v1's ``sections`` (``MusicPrompt``) with ``chunks``\n(``CompositionPlan``); the two shapes are not interchangeable -- sending a\nv1 section plan to a v2 model (or vice versa) is rejected by ElevenLabs."
  );

const FalElevenlabsMusicV2p5MusicV2CompositionPlanSchema = z.object({
  chunks: z
    .array(FalElevenlabsMusicV2p5MusicGenerationChunkSchema)
    .min(1)
    .max(30)
    .describe(
      "The chunks that make up the generation, in order. At most 30 chunks, totalling between 3000ms and 600000ms."
    ),
});

// Pinned to the live queue OpenAPI read on 2026-10-08
// (sha256 ba750092e132d055203a8475ce3aaddeee1683cc9ec0153368a476a9319a7ee3). Field order follows x-fal-order-properties.
// enable_safety_checker re-read on 2026-12-11
// (sha256 cefcb146201c013de7770adb10c2e89c4de3fee004a38a7dfa3138047b17d303).
// Docs: https://fal.ai/models/elevenlabs/music/v2.5/api
export const FalElevenlabsMusicV2p5RequestSchema = z.object({
  prompt: z
    .string()
    .max(4100)
    .nullable()
    .optional()
    .describe("The text prompt describing the music to generate"),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe(
      "Check input content for safety. Disabling requires account authorization."
    ),
  composition_plan:
    FalElevenlabsMusicV2p5MusicV2CompositionPlanSchema.nullable()
      .optional()
      .describe("The chunk-based composition plan for the music"),
  music_length_ms: z
    .number()
    .int()
    .min(3000)
    .max(600000)
    .nullable()
    .optional()
    .describe(
      "The length of the song to generate in milliseconds. Used only in conjunction with prompt. Must be between 3000ms and 600000ms. Optional - if not provided, the model will choose a length based on the prompt."
    ),
  force_instrumental: z
    .boolean()
    .default(false)
    .describe(
      "If true, guarantees that the generated song will be instrumental. If false, the song may or may not be instrumental depending on the prompt. Can only be used with prompt."
    ),
  seed: z
    .number()
    .int()
    .nullable()
    .optional()
    .describe(
      "Random seed to initialize the music generation process. Can only be used with composition_plan. The same seed with the same parameters gives more consistent results, but exact reproducibility is not guaranteed."
    ),
  output_format: z
    .enum([
      "mp3_22050_32",
      "mp3_24000_48",
      "mp3_44100_32",
      "mp3_44100_64",
      "mp3_44100_96",
      "mp3_44100_128",
      "mp3_44100_192",
      "mp3_48000_128",
      "mp3_48000_192",
      "mp3_48000_240",
      "mp3_48000_320",
      "pcm_8000",
      "pcm_16000",
      "pcm_22050",
      "pcm_24000",
      "pcm_32000",
      "pcm_44100",
      "pcm_48000",
      "ulaw_8000",
      "alaw_8000",
      "opus_48000_32",
      "opus_48000_64",
      "opus_48000_96",
      "opus_48000_128",
      "opus_48000_192",
    ])
    .default("mp3_48000_192")
    .describe(
      "Output format of the generated audio. Formatted as codec_sample_rate_bitrate. So an mp3 with 22.05kHz sample rate at 32kbs is represented as mp3_22050_32. Note that the μ-law format (sometimes written mu-law, often approximated as u-law) is commonly used for Twilio audio inputs."
    ),
});
export type FalElevenlabsMusicV2p5Request = z.input<
  typeof FalElevenlabsMusicV2p5RequestSchema
>;
export type FalElevenlabsMusicV2p5RequestInput = FalElevenlabsMusicV2p5Request;
export type FalElevenlabsMusicV2p5ParsedRequest = z.output<
  typeof FalElevenlabsMusicV2p5RequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-10-08
// (sha256 88ebef33a2cb749a93a9d9e6fe885de49e69ef1f06f011e74da5133db82c8aa1). Field order follows x-fal-order-properties.
// Docs: https://fal.ai/models/meta/muse-image/text-to-image/api
export const FalMetaMuseImageTextToImageRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .describe("The text prompt used to generate or edit the image."),
  aspect_ratio: z
    .string()
    .regex(/^[1-9][0-9]{0,4}:[1-9][0-9]{0,4}$/)
    .nullable()
    .optional()
    .describe(
      'Any custom output aspect ratio as "width:height", for example "16:9", "5:4", or "1920:1200". Common presets are "21:9", "16:9", "4:3", "3:2", "1:1", "2:3", "3:4", "9:16", "9:21". The ratio must be between 1:16 and 16:1, the range Muse supports. Only the ratio is used: Muse renders it at its own fixed resolution of roughly 2.5 megapixels, so "1920:1200" and "960:600" both return the same 1920x1200 image. If omitted, Muse chooses the output dimensions automatically.'
    ),
  num_images: z
    .number()
    .int()
    .min(1)
    .max(10)
    .default(1)
    .describe("The number of images to generate."),
  output_format: z
    .enum(["jpeg", "png", "webp"])
    .default("webp")
    .describe("The format of the generated image."),
  sync_mode: z
    .boolean()
    .default(false)
    .describe(
      "If `True`, the image is returned as a data URI and is not persisted in the request history."
    ),
});
export type FalMetaMuseImageTextToImageRequest = z.input<
  typeof FalMetaMuseImageTextToImageRequestSchema
>;
export type FalMetaMuseImageTextToImageRequestInput =
  FalMetaMuseImageTextToImageRequest;
export type FalMetaMuseImageTextToImageParsedRequest = z.output<
  typeof FalMetaMuseImageTextToImageRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-10-08
// (sha256 17c4f7963251d25af485098d771d5a8c9f3f6942db30fd42d05dfeddb3412422). Field order follows x-fal-order-properties.
// Docs: https://fal.ai/models/meta/muse-image/edit/api
export const FalMetaMuseImageEditRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .describe("The text prompt used to generate or edit the image."),
  image_urls: z
    .array(z.string())
    .min(1)
    .max(10)
    .describe(
      "Reference images used for the edit. Provide between 1 and 10 HTTP(S) or data URLs."
    ),
  aspect_ratio: z
    .string()
    .regex(/^[1-9][0-9]{0,4}:[1-9][0-9]{0,4}$/)
    .nullable()
    .optional()
    .describe(
      'Any custom output aspect ratio as "width:height", for example "16:9", "5:4", or "1920:1200". Common presets are "21:9", "16:9", "4:3", "3:2", "1:1", "2:3", "3:4", "9:16", "9:21". The ratio must be between 1:16 and 16:1, the range Muse supports. Only the ratio is used: Muse renders it at its own fixed resolution of roughly 2.5 megapixels, so "1920:1200" and "960:600" both return the same 1920x1200 image. If omitted, Muse chooses the output dimensions automatically.'
    ),
  num_images: z
    .number()
    .int()
    .min(1)
    .max(10)
    .default(1)
    .describe("The number of edited images to generate."),
  output_format: z
    .enum(["jpeg", "png", "webp"])
    .default("webp")
    .describe("The format of the generated image."),
  sync_mode: z
    .boolean()
    .default(false)
    .describe(
      "If `True`, the image is returned as a data URI and is not persisted in the request history."
    ),
});
export type FalMetaMuseImageEditRequest = z.input<
  typeof FalMetaMuseImageEditRequestSchema
>;
export type FalMetaMuseImageEditRequestInput = FalMetaMuseImageEditRequest;
export type FalMetaMuseImageEditParsedRequest = z.output<
  typeof FalMetaMuseImageEditRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-12-19
// (sha256 a280d2d2eeef636f3e874104d89176d74589d8ac3eefad6613c43c5bc771ce55),
// which raised prompt maxLength from 10000 to 32000. Field order follows
// x-fal-order-properties.
// Docs: https://fal.ai/models/meta/muse-video-2/video-to-video/api
export const FalMetaMuseVideo2VideoToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(32000)
    .describe(
      "What to change in @Video1: restyle it, add, remove or replace an object or character, add effects, or change the camera or motion. Whole-clip changes (time of day, weather, outfits) work best. Refer to inputs as @Image1, @Image2, ... (reference_image_urls), @Video1, ... (video_urls) and @Audio1, ... (reference_audio_urls), in the order you send them. Put dialogue in quotes with the speaker."
    ),
  duration: z
    .number()
    .int()
    .min(4)
    .max(30)
    .default(5)
    .describe(
      "Output video duration in seconds. Each generated second bills, beside every second of input video processed."
    ),
  resolution: z
    .enum(["720p"])
    .default("720p")
    .describe("Resolution of the generated video."),
  reference_image_urls: z
    .array(z.string())
    .max(20)
    .optional()
    .describe(
      "Up to 20 reference images (characters, products, places, first frames), named @Image1, @Image2, ... in the prompt."
    ),
  reference_audio_urls: z
    .array(z.string())
    .max(5)
    .optional()
    .describe(
      "Up to 5 voice or music clips, named @Audio1, @Audio2, ... in the prompt. Converted to WAV; only the first 30 seconds of each are used."
    ),
  video_urls: z
    .array(z.string())
    .min(1)
    .max(5)
    .describe(
      "Up to 5 videos to edit or reference, named @Video1, @Video2, ... in the prompt. Each must be at least 4 seconds and all together at most 30 seconds; every input second processed bills. They are converted to the output size at 24 fps."
    ),
  aspect_ratio: z
    .enum(["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"])
    .nullable()
    .optional()
    .describe(
      "Aspect ratio of the generated video. If omitted, the supported ratio closest to the first video is used."
    ),
});
export type FalMetaMuseVideo2VideoToVideoRequest = z.input<
  typeof FalMetaMuseVideo2VideoToVideoRequestSchema
>;
export type FalMetaMuseVideo2VideoToVideoRequestInput =
  FalMetaMuseVideo2VideoToVideoRequest;
export type FalMetaMuseVideo2VideoToVideoParsedRequest = z.output<
  typeof FalMetaMuseVideo2VideoToVideoRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-12-19
// (sha256 7b1e5aef71afda21474867888cf79a3dbe48c959c1faa6c85963ac00c6826471),
// which raised prompt maxLength from 10000 to 32000. Field order follows
// x-fal-order-properties.
// Docs: https://fal.ai/models/meta/muse-video-2/continue-video/api
export const FalMetaMuseVideo2ContinueVideoRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(32000)
    .describe(
      'Only what happens next; the new clip picks up from the last frame of the video. Say "Hard cut to" and a new place for a clean break. Refer to inputs as @Image1, @Image2, ... (reference_image_urls), @Video1, ... (video_urls) and @Audio1, ... (reference_audio_urls), in the order you send them. Put dialogue in quotes with the speaker.'
    ),
  duration: z
    .number()
    .int()
    .min(4)
    .max(30)
    .default(5)
    .describe(
      "Duration of the new clip in seconds. Each generated second bills, beside every second of input video processed."
    ),
  resolution: z
    .enum(["720p"])
    .default("720p")
    .describe("Resolution of the generated video."),
  reference_image_urls: z
    .array(z.string())
    .max(20)
    .optional()
    .describe(
      "Up to 20 reference images (characters, products, places, first frames), named @Image1, @Image2, ... in the prompt."
    ),
  reference_audio_urls: z
    .array(z.string())
    .max(5)
    .optional()
    .describe(
      "Up to 5 voice or music clips, named @Audio1, @Audio2, ... in the prompt. Converted to WAV; only the first 30 seconds of each are used."
    ),
  video_url: z
    .string()
    .describe(
      "The clip to continue, at least 4 seconds long. Only its last 30 seconds are sent, and every input second processed bills. The output contains only the new clip."
    ),
  aspect_ratio: z
    .enum(["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"])
    .nullable()
    .optional()
    .describe(
      "Aspect ratio of the generated video. If omitted, the supported ratio closest to the input video is used."
    ),
});
export type FalMetaMuseVideo2ContinueVideoRequest = z.input<
  typeof FalMetaMuseVideo2ContinueVideoRequestSchema
>;
export type FalMetaMuseVideo2ContinueVideoRequestInput =
  FalMetaMuseVideo2ContinueVideoRequest;
export type FalMetaMuseVideo2ContinueVideoParsedRequest = z.output<
  typeof FalMetaMuseVideo2ContinueVideoRequestSchema
>;

// ---------------------------------------------------------------------------
// Meta Muse Video 2 text-to-video
// ---------------------------------------------------------------------------

const MuseVideo2AspectRatioSchema = z.enum([
  "16:9",
  "9:16",
  "1:1",
  "4:3",
  "3:4",
  "21:9",
]);

// Pinned to the live queue OpenAPI read on 2026-12-19
// (sha256 1715ffba7cd521be3c1969df22e99cbf294d63a64b701e5a57f28c9cea902263),
// which raised prompt maxLength from 10000 to 32000. Field order follows
// x-fal-order-properties. Five free 422 probes on 2026-12-17 confirmed
// prompt minLength 1, integer duration 4-30, resolution "720p", and the six
// aspect_ratio values.
// Docs: https://fal.ai/models/meta/muse-video-2/text-to-video/api
export const FalMetaMuseVideo2TextToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(32000)
    .describe("Text prompt describing the video to generate."),
  duration: z
    .number()
    .int()
    .min(4)
    .max(30)
    .default(5)
    .describe("Video duration in seconds."),
  resolution: z
    .enum(["720p"])
    .default("720p")
    .describe("Resolution of the generated video."),
  aspect_ratio: MuseVideo2AspectRatioSchema.default("16:9").describe(
    "Aspect ratio of the generated video."
  ),
});
export type FalMetaMuseVideo2TextToVideoRequest = z.input<
  typeof FalMetaMuseVideo2TextToVideoRequestSchema
>;
export type FalMetaMuseVideo2TextToVideoRequestInput =
  FalMetaMuseVideo2TextToVideoRequest;
export type FalMetaMuseVideo2TextToVideoParsedRequest = z.output<
  typeof FalMetaMuseVideo2TextToVideoRequestSchema
>;

// ---------------------------------------------------------------------------
// Meta Muse Video 2 image-to-video
// ---------------------------------------------------------------------------

// Pinned to the live queue OpenAPI read on 2026-12-19
// (sha256 abf4c7f2f00a47851f250de006092f7d367e01d083aa86eb79df3ba25e47f941),
// which raised prompt maxLength from 9964 to 31964. Field order follows
// x-fal-order-properties. Four free 422 probes on 2026-12-17 confirmed
// prompt minLength 1, required image_url, integer duration 4-30, resolution
// "720p", and the six nullable aspect_ratio values.
// Docs: https://fal.ai/models/meta/muse-video-2/image-to-video/api
export const FalMetaMuseVideo2ImageToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(31964)
    .describe("Text prompt describing the motion."),
  duration: z
    .number()
    .int()
    .min(4)
    .max(30)
    .default(5)
    .describe("Video duration in seconds."),
  resolution: z
    .enum(["720p"])
    .default("720p")
    .describe("Resolution of the generated video."),
  image_url: z.string().describe("Image used as the first frame of the video."),
  aspect_ratio: MuseVideo2AspectRatioSchema.nullable()
    .optional()
    .describe(
      "Aspect ratio of the generated video. If omitted, the supported ratio closest to the input image is used."
    ),
});
export type FalMetaMuseVideo2ImageToVideoRequest = z.input<
  typeof FalMetaMuseVideo2ImageToVideoRequestSchema
>;
export type FalMetaMuseVideo2ImageToVideoRequestInput =
  FalMetaMuseVideo2ImageToVideoRequest;
export type FalMetaMuseVideo2ImageToVideoParsedRequest = z.output<
  typeof FalMetaMuseVideo2ImageToVideoRequestSchema
>;

// ---------------------------------------------------------------------------
// Meta Muse Video 2 reference-to-video
// ---------------------------------------------------------------------------

// Pinned to the live queue OpenAPI read on 2026-12-19
// (sha256 208f1ab0290903c0ad9e744820e8ce0f6dbe6b98508366e40f242cfb38eff7b9),
// which raised prompt maxLength from 10000 to 32000. Field order follows
// x-fal-order-properties. Four free 422 probes on 2026-12-17 confirmed
// required prompt (minLength 1), integer duration 4-30, resolution "720p",
// optional non-nullable reference_image_urls (max 20) and
// reference_audio_urls (max 5), and non-nullable aspect_ratio across the six
// documented values.
// Docs: https://fal.ai/models/meta/muse-video-2/reference-to-video/api
export const FalMetaMuseVideo2ReferenceToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(32000)
    .describe(
      "What happens in the clip. Refer to inputs as @Image1, @Image2, ... (reference_image_urls), @Video1, ... (video_urls) and @Audio1, ... (reference_audio_urls), in the order you send them. Put dialogue in quotes with the speaker."
    ),
  duration: z
    .number()
    .int()
    .min(4)
    .max(30)
    .default(5)
    .describe("Video duration in seconds."),
  resolution: z
    .enum(["720p"])
    .default("720p")
    .describe("Resolution of the generated video."),
  reference_image_urls: z
    .array(z.string())
    .max(20)
    .optional()
    .describe(
      "Up to 20 reference images (characters, products, places, first frames), named @Image1, @Image2, ... in the prompt."
    ),
  reference_audio_urls: z
    .array(z.string())
    .max(5)
    .optional()
    .describe(
      "Up to 5 voice or music clips, named @Audio1, @Audio2, ... in the prompt. Converted to WAV; only the first 30 seconds of each are used."
    ),
  aspect_ratio: MuseVideo2AspectRatioSchema.default("16:9").describe(
    "Aspect ratio of the generated video."
  ),
});
export type FalMetaMuseVideo2ReferenceToVideoRequest = z.input<
  typeof FalMetaMuseVideo2ReferenceToVideoRequestSchema
>;
export type FalMetaMuseVideo2ReferenceToVideoRequestInput =
  FalMetaMuseVideo2ReferenceToVideoRequest;
export type FalMetaMuseVideo2ReferenceToVideoParsedRequest = z.output<
  typeof FalMetaMuseVideo2ReferenceToVideoRequestSchema
>;

const FalKreaV3EditImageSizeSchema = z.object({
  width: z
    .number()
    .int()
    .gt(0)
    .max(14142)
    .default(512)
    .describe("The width of the generated image."),
  height: z
    .number()
    .int()
    .gt(0)
    .max(14142)
    .default(512)
    .describe("The height of the generated image."),
});

const FalKreaV3EditRegionSchema = z.object({
  image_idx: z
    .number()
    .int()
    .min(0)
    .describe("Zero-based index into image_urls."),
  x: z
    .number()
    .min(0)
    .lt(1)
    .describe("Left edge as a fraction of image width."),
  y: z
    .number()
    .min(0)
    .lt(1)
    .describe("Top edge as a fraction of image height."),
  width: z
    .number()
    .gt(0)
    .max(1)
    .describe("Width as a fraction of image width."),
  height: z
    .number()
    .gt(0)
    .max(1)
    .describe("Height as a fraction of image height."),
  label: z
    .string()
    .min(1)
    .max(64)
    .regex(/^[^\s@]+$/)
    .nullable()
    .optional()
    .describe(
      "Refer to this region as @label. Defaults to its one-based position."
    ),
  note: z
    .string()
    .max(5000)
    .default("")
    .describe("Edit instruction for this region; may reference other @labels."),
});

// Pinned to the live queue OpenAPI read on 2026-10-29
// (sha256 5fc40fc471b2be4960ee54eed8fd5993545f9d41096dbe9d83ef61518a74e913)
// and re-read on 2026-12-18 (card pricingInfoOverride + llms.txt; `model` and
// `low` are retained for backwards compatibility — the live runtime still
// accepts `low`). Field order follows x-fal-order-properties.
// Docs: https://fal.ai/models/krea/v3/edit/api
export const FalKreaV3EditRequestSchema = z.object({
  prompt: z
    .string()
    .max(5000)
    .default("")
    .describe(
      "Edit instruction. Refer to images as <image-1>, <image-2>, ... and regions as @label. May be omitted when a region has a note."
    ),
  image_urls: z
    .array(z.string())
    .min(1)
    .max(8)
    .describe(
      "Reference images to edit or combine (1-8). Order sets the <image-N> tags."
    ),
  regions: z
    .array(FalKreaV3EditRegionSchema)
    .max(24)
    .optional()
    .describe(
      "Bounding boxes on reference images, with optional labels and editing notes. Requires high or ultra reasoning."
    ),
  regional_edit: z
    .boolean()
    .nullable()
    .optional()
    .describe(
      "With high or ultra reasoning, true preserves pixels outside the edit regions on the chosen canvas; false disables automatic region cropping and preservation. Omit to retain automatic preservation. With image_size=auto, keeps the canvas dimensions; an explicit image_size preserves the resized input. Billing uses the generated render dimensions. Use PNG for lossless output."
    ),
  model: z
    .enum(["berry", "jam"])
    .default("berry")
    .describe("Model variant: berry favors quality, jam favors speed."),
  image_size: z
    .union([
      FalKreaV3EditImageSizeSchema,
      z.enum([
        "square_hd",
        "square",
        "portrait_4_3",
        "portrait_16_9",
        "landscape_4_3",
        "landscape_16_9",
        "auto",
      ]),
    ])
    .default("auto")
    .describe(
      "Output size, rounded up to multiples of 16, at most 4,220,160 total pixels (1680×2512). auto lets the prompt expander pick the aspect ratio at about 2048×2048."
    ),
  reasoning_level: z
    .enum(["low", "medium", "high", "ultra"])
    .default("medium")
    .describe(
      "How much effort the prompt expander spends reasoning about the given editing task. Higher reasoning effort means slower generation time. medium is Krea's fast mode, high is Krea's high mode, and ultra is Krea's ultra mode (low is retained for backwards compatibility). Output costs $0.03 at 1K and $0.06 above 1K, plus $0.02 at 1K and $0.07 above 1K per reference image. high adds $0.02. ultra adds $0.20, always bills the output at $0.06, and charges $0.07 for each of the first four reference images and $0.02 for each reference past four, at any size."
    ),
  negative_prompt: z
    .string()
    .max(1024)
    .default("")
    .describe("What to keep out of the image. Used by berry only."),
  seed: z
    .number()
    .int()
    .nullable()
    .optional()
    .describe(
      "Latent noise seed. Use a new seed when editing a previous output again."
    ),
  output_format: z
    .enum(["png", "jpeg"])
    .default("png")
    .describe("Output image format."),
  sync_mode: z
    .boolean()
    .default(false)
    .describe(
      "Return images as data URIs instead of saving them in request history."
    ),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe(
      "Check output images for unsafe content. Disabling requires account authorization."
    ),
});
export type FalKreaV3EditRequest = z.input<typeof FalKreaV3EditRequestSchema>;
export type FalKreaV3EditRequestInput = FalKreaV3EditRequest;
export type FalKreaV3EditParsedRequest = z.output<
  typeof FalKreaV3EditRequestSchema
>;

const FalKreaV3TextToImageImageSizeSchema = z.object({
  width: z
    .number()
    .int()
    .gt(0)
    .max(14142)
    .default(512)
    .describe("The width of the generated image."),
  height: z
    .number()
    .int()
    .gt(0)
    .max(14142)
    .default(512)
    .describe("The height of the generated image."),
});

// Pinned to the live queue OpenAPI read on 2026-10-29
// (sha256 347a03eddc1f1385a22e32ea9d6f6217e970da6890d8a630978fbb19cc24ff42)
// and widened on 2026-12-18 to include `high` after the per-image card
// published its +$0.02 rate (confirmed live; `model` and `low` are retained
// for backwards compatibility — the live runtime still accepts `low`).
// Field order follows x-fal-order-properties. Leaf under krea.v3; the edit
// child owns the scaffold.
// Docs: https://fal.ai/models/krea/v3/text-to-image/api
export const FalKreaV3TextToImageRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(5000)
    .describe("Description of the image to generate."),
  model: z
    .enum(["berry", "jam"])
    .default("berry")
    .describe("Model variant: berry favors quality, jam favors speed."),
  image_size: z
    .union([
      FalKreaV3TextToImageImageSizeSchema,
      z.enum([
        "square_hd",
        "square",
        "portrait_4_3",
        "portrait_16_9",
        "landscape_4_3",
        "landscape_16_9",
        "auto",
      ]),
    ])
    .default("auto")
    .describe(
      "Output size, rounded up to multiples of 16, at most 4,220,160 total pixels (1680×2512). auto lets the prompt expander pick the aspect ratio at about 2048×2048."
    ),
  reasoning_level: z
    .enum(["low", "medium", "high"])
    .default("medium")
    .describe(
      "How much effort the prompt expander spends reasoning about the given prompt. Higher reasoning effort means slower generation time. medium is Krea's fast mode and high is Krea's high mode (low is retained for backwards compatibility). Output costs $0.03 at 1K and $0.06 above 1K per image; high adds $0.02 per image."
    ),
  negative_prompt: z
    .string()
    .max(1024)
    .default("")
    .describe("What to keep out of the image. Used by berry only."),
  seed: z
    .number()
    .int()
    .nullable()
    .optional()
    .describe(
      "Latent noise seed. Use a new seed when editing a previous output again."
    ),
  output_format: z
    .enum(["png", "jpeg"])
    .default("png")
    .describe("Output image format."),
  sync_mode: z
    .boolean()
    .default(false)
    .describe(
      "Return images as data URIs instead of saving them in request history."
    ),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe(
      "Check output images for unsafe content. Disabling requires account authorization."
    ),
});
export type FalKreaV3TextToImageRequest = z.input<
  typeof FalKreaV3TextToImageRequestSchema
>;
export type FalKreaV3TextToImageRequestInput = FalKreaV3TextToImageRequest;
export type FalKreaV3TextToImageParsedRequest = z.output<
  typeof FalKreaV3TextToImageRequestSchema
>;

// GPT Image 2 concrete size limits, queue OpenAPI/docs read 2026-10-30.
const FalOpenaiGptImage2ImageSizeSchema = z
  .object({
    width: z.number().int().positive().multipleOf(16).max(3840).default(512),
    height: z.number().int().positive().multipleOf(16).max(3840).default(512),
  })
  .superRefine(({ width, height }, ctx) => {
    const pixels = width * height;
    if (pixels < 655360 || pixels > 8294400)
      ctx.addIssue({
        code: "custom",
        message: "Image area must be between 655360 and 8294400 pixels.",
      });
    if (Math.max(width, height) / Math.min(width, height) > 3)
      ctx.addIssue({
        code: "custom",
        message: "Aspect ratio must not exceed 3:1.",
      });
  });

// Docs: https://fal.ai/models/openai/gpt-image-2/api
export const FalOpenaiGptImage2RequestSchema = z.object({
  prompt: z.string().min(1).max(32000),
  image_size: z
    .union([
      FalOpenaiGptImage2ImageSizeSchema,
      z.enum([
        "square_hd",
        "square",
        "portrait_4_3",
        "portrait_16_9",
        "landscape_4_3",
        "landscape_16_9",
        "auto",
      ]),
    ])
    .default("landscape_4_3"),
  background: z.enum(["auto", "transparent", "opaque"]).default("auto"),
  quality: z.enum(["auto", "low", "medium", "high"]).default("high"),
  num_images: z.number().int().min(1).max(10).default(1),
  output_format: z.enum(["jpeg", "png", "webp"]).default("png"),
  output_compression: z.number().int().min(0).max(100).nullable().optional(),
  sync_mode: z.boolean().default(false),
  enable_safety_checker: z.boolean().default(true),
});
export type FalOpenaiGptImage2Request = z.input<
  typeof FalOpenaiGptImage2RequestSchema
>;
export type FalOpenaiGptImage2RequestInput = FalOpenaiGptImage2Request;
export type FalOpenaiGptImage2ParsedRequest = z.output<
  typeof FalOpenaiGptImage2RequestSchema
>;

// GPT Image 2 edit, queue OpenAPI read 2026-10-30.
// Docs: https://fal.ai/models/openai/gpt-image-2/edit/api
export const FalOpenaiGptImage2EditRequestSchema =
  FalOpenaiGptImage2RequestSchema.extend({
    image_urls: z
      .array(z.string())
      .max(16)
      .describe("Reference image URLs or data URIs; at most 16 images."),
    image_size: FalOpenaiGptImage2RequestSchema.shape.image_size
      .unwrap()
      .default("auto"),
    mask_url: z
      .string()
      .nullable()
      .optional()
      .describe(
        "Mask URL: white regions are edited and black regions are kept."
      ),
  });
export type FalOpenaiGptImage2EditRequest = z.input<
  typeof FalOpenaiGptImage2EditRequestSchema
>;
export type FalOpenaiGptImage2EditRequestInput = FalOpenaiGptImage2EditRequest;
export type FalOpenaiGptImage2EditParsedRequest = z.output<
  typeof FalOpenaiGptImage2EditRequestSchema
>;

const FalOpenaiGptImage2p5SunburstEditImageSizeSchema = z.object({
  width: z
    .number()
    .int()
    .gt(0)
    .max(14142)
    .default(512)
    .describe("The width of the generated image."),
  height: z
    .number()
    .int()
    .gt(0)
    .max(14142)
    .default(512)
    .describe("The height of the generated image."),
});

// Pinned to the live queue OpenAPI read on 2026-10-08
// (sha256 987694eed0568f0c3eec54e80fce719467bafcb34a4fb5c414ba41d13bfe923b). Field order follows x-fal-order-properties.
// Docs: https://fal.ai/models/openai/gpt-image-2.5/sunburst/edit/api
export const FalOpenaiGptImage2p5SunburstEditRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(32000)
    .describe("The prompt for image generation"),
  image_urls: z
    .array(z.string())
    .max(16)
    .describe(
      "The URLs of the images to use as a reference for the generation. A maximum of 16 images are allowed."
    ),
  mask_url: z
    .string()
    .nullable()
    .optional()
    .describe(
      "The URL of the mask image to use for the generation. This indicates what part of the image to edit."
    ),
  image_size: z
    .union([
      FalOpenaiGptImage2p5SunburstEditImageSizeSchema,
      z.enum([
        "square_hd",
        "square",
        "portrait_4_3",
        "portrait_16_9",
        "landscape_4_3",
        "landscape_16_9",
        "auto",
      ]),
    ])
    .default("auto")
    .describe(
      "The size of the generated image. Use 'auto' to infer from input images."
    ),
  background: z
    .enum(["auto", "transparent", "opaque"])
    .default("auto")
    .describe("Background for the generated image"),
  quality: z
    .enum(["auto", "low", "medium", "high", "xhigh", "max"])
    .default("high")
    .describe(
      "Quality for the generated image. Higher settings increase detail, latency, and token usage. Use 'auto' to let the model choose."
    ),
  num_images: z
    .number()
    .int()
    .min(1)
    .max(10)
    .default(1)
    .describe("Number of images to generate"),
  output_format: z
    .enum(["jpeg", "png", "webp"])
    .default("png")
    .describe("Output format for the images"),
  output_compression: z
    .number()
    .int()
    .min(0)
    .max(100)
    .nullable()
    .optional()
    .describe(
      "Compression level from 0 to 100. Only supported when output_format is 'jpeg' or 'webp'."
    ),
  sync_mode: z
    .boolean()
    .default(false)
    .describe(
      "If `True`, the media will be returned as a data URI and the output data won't be available in the request history."
    ),
});
export type FalOpenaiGptImage2p5SunburstEditRequest = z.input<
  typeof FalOpenaiGptImage2p5SunburstEditRequestSchema
>;
export type FalOpenaiGptImage2p5SunburstEditRequestInput =
  FalOpenaiGptImage2p5SunburstEditRequest;
export type FalOpenaiGptImage2p5SunburstEditParsedRequest = z.output<
  typeof FalOpenaiGptImage2p5SunburstEditRequestSchema
>;

const FalOpenaiGptImage2p5SunburstTextToImageImageSizeSchema = z.object({
  width: z
    .number()
    .int()
    .gt(0)
    .max(14142)
    .default(512)
    .describe("The width of the generated image."),
  height: z
    .number()
    .int()
    .gt(0)
    .max(14142)
    .default(512)
    .describe("The height of the generated image."),
});

// Pinned to the live queue OpenAPI read on 2026-10-08
// (sha256 5721d6ddae78788031890764b6f1fc75136c39ab7b6c906c277e3e7d6e5d40cc). Field order follows x-fal-order-properties.
// Docs: https://fal.ai/models/openai/gpt-image-2.5/sunburst/text-to-image/api
export const FalOpenaiGptImage2p5SunburstTextToImageRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(32000)
    .describe("The prompt for image generation"),
  image_size: z
    .union([
      FalOpenaiGptImage2p5SunburstTextToImageImageSizeSchema,
      z.enum([
        "square_hd",
        "square",
        "portrait_4_3",
        "portrait_16_9",
        "landscape_4_3",
        "landscape_16_9",
        "auto",
      ]),
    ])
    .default("landscape_4_3")
    .describe(
      "The size of the generated image. Supports preset names, explicit {width, height}, or 'auto' to let the model pick the best size. Concrete sizes must have both dimensions as multiples of 16, max edge 3840px, aspect ratio <= 3:1, total pixels between 655,360 and 8,294,400."
    ),
  background: z
    .enum(["auto", "transparent", "opaque"])
    .default("auto")
    .describe("Background for the generated image"),
  quality: z
    .enum(["auto", "low", "medium", "high", "xhigh", "max"])
    .default("high")
    .describe(
      "Quality for the generated image. Higher settings increase detail, latency, and token usage. Use 'auto' to let the model choose."
    ),
  num_images: z
    .number()
    .int()
    .min(1)
    .max(10)
    .default(1)
    .describe("Number of images to generate"),
  output_format: z
    .enum(["jpeg", "png", "webp"])
    .default("png")
    .describe("Output format for the images"),
  output_compression: z
    .number()
    .int()
    .min(0)
    .max(100)
    .nullable()
    .optional()
    .describe(
      "Compression level from 0 to 100. Only supported when output_format is 'jpeg' or 'webp'."
    ),
  sync_mode: z
    .boolean()
    .default(false)
    .describe(
      "If `True`, the media will be returned as a data URI and the output data won't be available in the request history."
    ),
});
export type FalOpenaiGptImage2p5SunburstTextToImageRequest = z.input<
  typeof FalOpenaiGptImage2p5SunburstTextToImageRequestSchema
>;
export type FalOpenaiGptImage2p5SunburstTextToImageRequestInput =
  FalOpenaiGptImage2p5SunburstTextToImageRequest;
export type FalOpenaiGptImage2p5SunburstTextToImageParsedRequest = z.output<
  typeof FalOpenaiGptImage2p5SunburstTextToImageRequestSchema
>;

const FalOpenaiGptImage2p6SunburstTextToImageImageSizeSchema = z.object({
  width: z
    .number()
    .int()
    .gt(0)
    .max(14142)
    .default(512)
    .describe("The width of the generated image."),
  height: z
    .number()
    .int()
    .gt(0)
    .max(14142)
    .default(512)
    .describe("The height of the generated image."),
});

// GPT Image 2.6 converts its reference image to SVG with an OpenAI GPT model;
// unlisted ids keep the gpt-<version>[-<name>] grammar.
const FalOpenaiGptImage2p6SvgModelAliasSchema = z
  .string()
  .regex(/^gpt-\d+(?:\.\d+)*(?:-[a-z]+)*$/);

// Pinned to the live queue OpenAPI read on 2026-11-11
// (sha256 49e4f40b7df72c0cd75778ece7574516b7735106fec5b4070035de719af0e5a8). Field order follows x-fal-order-properties.
// Docs: https://fal.ai/models/openai/gpt-image-2.6/sunburst/text-to-image/api
export const FalOpenaiGptImage2p6SunburstTextToImageRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(32000)
    .describe("The prompt for image generation"),
  image_size: z
    .union([
      FalOpenaiGptImage2p6SunburstTextToImageImageSizeSchema,
      z.enum([
        "square_hd",
        "square",
        "portrait_4_3",
        "portrait_16_9",
        "landscape_4_3",
        "landscape_16_9",
        "auto",
      ]),
    ])
    .default("landscape_4_3")
    .describe(
      "The size of the generated image. Supports preset names, explicit {width, height}, or 'auto' to let the model pick the best size. Concrete sizes must have both dimensions as multiples of 16, max edge 3840px, aspect ratio <= 3:1, total pixels between 655,360 and 8,294,400."
    ),
  background: z
    .enum(["auto", "transparent", "opaque"])
    .default("auto")
    .describe("Background for the generated image"),
  quality: z
    .enum(["auto", "low", "medium", "high", "xhigh", "max"])
    .default("high")
    .describe(
      "Rendering quality for the generated image. For SVG output it controls the reference image used to create the vector."
    ),
  reasoning_effort: z
    .enum(["low", "medium", "high"])
    .default("high")
    .describe(
      "How much the model plans before rendering, independently of quality (OpenAI `complexity`). Higher levels can help with dense text and complex layouts but add latency."
    ),
  num_images: z
    .number()
    .int()
    .min(1)
    .max(10)
    .default(1)
    .describe(
      "Number of images to generate. Must be 1 for SVG output. For GIF output, all frames of all outputs share the request's pixel budget."
    ),
  output_format: z
    .enum(["jpeg", "png", "webp", "gif", "svg"])
    .default("png")
    .describe(
      "Output format for the images. 'gif' returns an animation and 'svg' a vector image."
    ),
  output_compression: z
    .number()
    .int()
    .min(0)
    .max(100)
    .nullable()
    .optional()
    .describe(
      "Compression level from 0 to 100. Only supported when output_format is 'jpeg' or 'webp'."
    ),
  frame_count: z
    .number()
    .int()
    .min(2)
    .max(16)
    .default(9)
    .describe(
      "GIF only: number of frames. image_size applies to each frame; reduce size or count if the request exceeds the pixel budget."
    ),
  frame_duration_ms: z
    .number()
    .int()
    .min(20)
    .max(2000)
    .default(200)
    .describe("GIF only: milliseconds per frame, rounded to 10 ms."),
  svg_model: z
    .enum([
      "gpt-6-astra",
      "gpt-5.5",
      "gpt-5.4",
      "gpt-5.6-terra",
      "gpt-6-luna",
      "gpt-6-sol",
    ])
    .or(FalOpenaiGptImage2p6SvgModelAliasSchema)
    .default("gpt-6-astra")
    .describe(
      "SVG only: the model that converts the generated reference image into vector paths. Larger models produce more accurate shapes."
    ),
  sync_mode: z
    .boolean()
    .default(false)
    .describe(
      "If `True`, the media will be returned as a data URI and the output data won't be available in the request history."
    ),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe("Authorized callers may set false to request relaxed screening."),
});
export type FalOpenaiGptImage2p6SunburstTextToImageRequest = z.input<
  typeof FalOpenaiGptImage2p6SunburstTextToImageRequestSchema
>;
export type FalOpenaiGptImage2p6SunburstTextToImageRequestInput =
  FalOpenaiGptImage2p6SunburstTextToImageRequest;
export type FalOpenaiGptImage2p6SunburstTextToImageParsedRequest = z.output<
  typeof FalOpenaiGptImage2p6SunburstTextToImageRequestSchema
>;

const FalOpenaiGptImage2p6SunburstEditImageSizeSchema = z.object({
  width: z
    .number()
    .int()
    .gt(0)
    .max(14142)
    .default(512)
    .describe("The width of the generated image."),
  height: z
    .number()
    .int()
    .gt(0)
    .max(14142)
    .default(512)
    .describe("The height of the generated image."),
});

// Pinned to the live queue OpenAPI read on 2026-11-11
// (sha256 ccc9a7eda628e6472b96bf68e444e31741395974914b0ddc5e8b6190f6cbd0dc). Field order follows x-fal-order-properties.
// Docs: https://fal.ai/models/openai/gpt-image-2.6/sunburst/edit/api
export const FalOpenaiGptImage2p6SunburstEditRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(32000)
    .describe("The prompt for image generation"),
  image_urls: z
    .array(z.string())
    .max(16)
    .describe(
      "The URLs of the images to use as a reference for the generation. A maximum of 16 images are allowed."
    ),
  mask_url: z
    .string()
    .nullable()
    .optional()
    .describe(
      "Mask image URL. White marks regions to edit and black marks regions to keep."
    ),
  markup_image_url: z
    .string()
    .nullable()
    .optional()
    .describe(
      "Transparent PNG containing only annotations (circles, arrows, notes) that guide the edit of the first image. Must match the first image's dimensions. Cannot be combined with mask_url. Reference images are sent unmodified when set."
    ),
  image_size: z
    .union([
      FalOpenaiGptImage2p6SunburstEditImageSizeSchema,
      z.enum([
        "square_hd",
        "square",
        "portrait_4_3",
        "portrait_16_9",
        "landscape_4_3",
        "landscape_16_9",
        "auto",
      ]),
    ])
    .default("auto")
    .describe(
      "The size of the generated image. Use 'auto' to infer from input images."
    ),
  background: z
    .enum(["auto", "transparent", "opaque"])
    .default("auto")
    .describe("Background for the generated image"),
  quality: z
    .enum(["auto", "low", "medium", "high", "xhigh", "max"])
    .default("high")
    .describe(
      "Rendering quality for the generated image. For SVG output it controls the reference image used to create the vector."
    ),
  reasoning_effort: z
    .enum(["low", "medium", "high"])
    .default("high")
    .describe(
      "How much the model plans before rendering, independently of quality (OpenAI `complexity`). Higher levels can help with dense text and complex layouts but add latency."
    ),
  num_images: z
    .number()
    .int()
    .min(1)
    .max(10)
    .default(1)
    .describe(
      "Number of images to generate. Must be 1 for SVG output. For GIF output, all frames of all outputs share the request's pixel budget."
    ),
  output_format: z
    .enum(["jpeg", "png", "webp", "gif"])
    .default("png")
    .describe("Output format for the images. 'gif' returns an animation."),
  output_compression: z
    .number()
    .int()
    .min(0)
    .max(100)
    .nullable()
    .optional()
    .describe(
      "Compression level from 0 to 100. Only supported when output_format is 'jpeg' or 'webp'."
    ),
  frame_count: z
    .number()
    .int()
    .min(2)
    .max(16)
    .default(9)
    .describe(
      "GIF only: number of frames. image_size applies to each frame; reduce size or count if the request exceeds the pixel budget."
    ),
  frame_duration_ms: z
    .number()
    .int()
    .min(20)
    .max(2000)
    .default(200)
    .describe("GIF only: milliseconds per frame, rounded to 10 ms."),
  sync_mode: z
    .boolean()
    .default(false)
    .describe(
      "If `True`, the media will be returned as a data URI and the output data won't be available in the request history."
    ),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe("Authorized callers may set false to request relaxed screening."),
});
export type FalOpenaiGptImage2p6SunburstEditRequest = z.input<
  typeof FalOpenaiGptImage2p6SunburstEditRequestSchema
>;
export type FalOpenaiGptImage2p6SunburstEditRequestInput =
  FalOpenaiGptImage2p6SunburstEditRequest;
export type FalOpenaiGptImage2p6SunburstEditParsedRequest = z.output<
  typeof FalOpenaiGptImage2p6SunburstEditRequestSchema
>;

const FalOpenaiGptImage2p6FlareEditImageSizeSchema = z.object({
  width: z
    .number()
    .int()
    .gt(0)
    .max(14142)
    .default(512)
    .describe("The width of the generated image."),
  height: z
    .number()
    .int()
    .gt(0)
    .max(14142)
    .default(512)
    .describe("The height of the generated image."),
});

// Pinned to the live queue OpenAPI read on 2026-11-11
// (sha256 1620a82cfa986ed100e7ab80467fae9a56f370a7872a5311abd620a5b263dba2). Field order follows x-fal-order-properties.
// Docs: https://fal.ai/models/openai/gpt-image-2.6/flare/edit/api
export const FalOpenaiGptImage2p6FlareEditRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(32000)
    .describe("The prompt for image generation"),
  image_urls: z
    .array(z.string())
    .max(16)
    .describe(
      "The URLs of the images to use as a reference for the generation. A maximum of 16 images are allowed."
    ),
  mask_url: z
    .string()
    .nullable()
    .optional()
    .describe(
      "Mask image URL. White marks regions to edit and black marks regions to keep."
    ),
  markup_image_url: z
    .string()
    .nullable()
    .optional()
    .describe(
      "Transparent PNG containing only annotations (circles, arrows, notes) that guide the edit of the first image. Must match the first image's dimensions. Cannot be combined with mask_url. Reference images are sent unmodified when set."
    ),
  image_size: z
    .union([
      FalOpenaiGptImage2p6FlareEditImageSizeSchema,
      z.enum([
        "square_hd",
        "square",
        "portrait_4_3",
        "portrait_16_9",
        "landscape_4_3",
        "landscape_16_9",
        "auto",
      ]),
    ])
    .default("auto")
    .describe(
      "The size of the generated image. Use 'auto' to infer from input images."
    ),
  background: z
    .enum(["auto", "transparent", "opaque"])
    .default("auto")
    .describe("Background for the generated image"),
  quality: z
    .enum(["auto", "low", "medium", "high", "xhigh", "max"])
    .default("high")
    .describe(
      "Rendering quality for the generated image. For SVG output it controls the reference image used to create the vector."
    ),
  reasoning_effort: z
    .enum(["low", "medium", "high"])
    .default("high")
    .describe(
      "How much the model plans before rendering, independently of quality (OpenAI `complexity`). Higher levels can help with dense text and complex layouts but add latency."
    ),
  num_images: z
    .number()
    .int()
    .min(1)
    .max(10)
    .default(1)
    .describe(
      "Number of images to generate. Must be 1 for SVG output. For GIF output, all frames of all outputs share the request's pixel budget."
    ),
  output_format: z
    .enum(["jpeg", "png", "webp", "gif"])
    .default("png")
    .describe("Output format for the images. 'gif' returns an animation."),
  output_compression: z
    .number()
    .int()
    .min(0)
    .max(100)
    .nullable()
    .optional()
    .describe(
      "Compression level from 0 to 100. Only supported when output_format is 'jpeg' or 'webp'."
    ),
  frame_count: z
    .number()
    .int()
    .min(2)
    .max(16)
    .default(9)
    .describe(
      "GIF only: number of frames. image_size applies to each frame; reduce size or count if the request exceeds the pixel budget."
    ),
  frame_duration_ms: z
    .number()
    .int()
    .min(20)
    .max(2000)
    .default(200)
    .describe("GIF only: milliseconds per frame, rounded to 10 ms."),
  sync_mode: z
    .boolean()
    .default(false)
    .describe(
      "If `True`, the media will be returned as a data URI and the output data won't be available in the request history."
    ),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe("Authorized callers may set false to request relaxed screening."),
});
export type FalOpenaiGptImage2p6FlareEditRequest = z.input<
  typeof FalOpenaiGptImage2p6FlareEditRequestSchema
>;
export type FalOpenaiGptImage2p6FlareEditRequestInput =
  FalOpenaiGptImage2p6FlareEditRequest;
export type FalOpenaiGptImage2p6FlareEditParsedRequest = z.output<
  typeof FalOpenaiGptImage2p6FlareEditRequestSchema
>;

const FalOpenaiGptImage2p6FlareTextToImageImageSizeSchema = z.object({
  width: z
    .number()
    .int()
    .gt(0)
    .max(14142)
    .default(512)
    .describe("The width of the generated image."),
  height: z
    .number()
    .int()
    .gt(0)
    .max(14142)
    .default(512)
    .describe("The height of the generated image."),
});

// Pinned to the live queue OpenAPI read on 2026-11-11
// (sha256 7ac322e36a1a1436dd6505924977f3c9369c913b8a18bc292d95bc0cc04e2c49). Field order follows x-fal-order-properties.
// Docs: https://fal.ai/models/openai/gpt-image-2.6/flare/text-to-image/api
export const FalOpenaiGptImage2p6FlareTextToImageRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(32000)
    .describe("The prompt for image generation"),
  image_size: z
    .union([
      FalOpenaiGptImage2p6FlareTextToImageImageSizeSchema,
      z.enum([
        "square_hd",
        "square",
        "portrait_4_3",
        "portrait_16_9",
        "landscape_4_3",
        "landscape_16_9",
        "auto",
      ]),
    ])
    .default("landscape_4_3")
    .describe(
      "The size of the generated image. Supports preset names, explicit {width, height}, or 'auto' to let the model pick the best size. Concrete sizes must have both dimensions as multiples of 16, max edge 3840px, aspect ratio <= 3:1, total pixels between 655,360 and 8,294,400."
    ),
  background: z
    .enum(["auto", "transparent", "opaque"])
    .default("auto")
    .describe("Background for the generated image"),
  quality: z
    .enum(["auto", "low", "medium", "high", "xhigh", "max"])
    .default("high")
    .describe(
      "Rendering quality for the generated image. For SVG output it controls the reference image used to create the vector."
    ),
  reasoning_effort: z
    .enum(["low", "medium", "high"])
    .default("high")
    .describe(
      "How much the model plans before rendering, independently of quality (OpenAI `complexity`). Higher levels can help with dense text and complex layouts but add latency."
    ),
  num_images: z
    .number()
    .int()
    .min(1)
    .max(10)
    .default(1)
    .describe(
      "Number of images to generate. Must be 1 for SVG output. For GIF output, all frames of all outputs share the request's pixel budget."
    ),
  output_format: z
    .enum(["jpeg", "png", "webp", "gif", "svg"])
    .default("png")
    .describe(
      "Output format for the images. 'gif' returns an animation and 'svg' a vector image."
    ),
  output_compression: z
    .number()
    .int()
    .min(0)
    .max(100)
    .nullable()
    .optional()
    .describe(
      "Compression level from 0 to 100. Only supported when output_format is 'jpeg' or 'webp'."
    ),
  frame_count: z
    .number()
    .int()
    .min(2)
    .max(16)
    .default(9)
    .describe(
      "GIF only: number of frames. image_size applies to each frame; reduce size or count if the request exceeds the pixel budget."
    ),
  frame_duration_ms: z
    .number()
    .int()
    .min(20)
    .max(2000)
    .default(200)
    .describe("GIF only: milliseconds per frame, rounded to 10 ms."),
  svg_model: z
    .enum([
      "gpt-6-astra",
      "gpt-5.5",
      "gpt-5.4",
      "gpt-5.6-terra",
      "gpt-6-luna",
      "gpt-6-sol",
    ])
    .or(FalOpenaiGptImage2p6SvgModelAliasSchema)
    .default("gpt-6-astra")
    .describe(
      "SVG only: the model that converts the generated reference image into vector paths. Larger models produce more accurate shapes."
    ),
  sync_mode: z
    .boolean()
    .default(false)
    .describe(
      "If `True`, the media will be returned as a data URI and the output data won't be available in the request history."
    ),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe("Authorized callers may set false to request relaxed screening."),
});
export type FalOpenaiGptImage2p6FlareTextToImageRequest = z.input<
  typeof FalOpenaiGptImage2p6FlareTextToImageRequestSchema
>;
export type FalOpenaiGptImage2p6FlareTextToImageRequestInput =
  FalOpenaiGptImage2p6FlareTextToImageRequest;
export type FalOpenaiGptImage2p6FlareTextToImageParsedRequest = z.output<
  typeof FalOpenaiGptImage2p6FlareTextToImageRequestSchema
>;

const FalOpenaiGptImage2p5FlareEditImageSizeSchema = z.object({
  width: z
    .number()
    .int()
    .gt(0)
    .max(14142)
    .default(512)
    .describe("The width of the generated image."),
  height: z
    .number()
    .int()
    .gt(0)
    .max(14142)
    .default(512)
    .describe("The height of the generated image."),
});

// Pinned to the live queue OpenAPI read on 2026-10-08
// (sha256 334fdc31c66f89efbc208261b35d4e7b4dd085ad7f8940e18b22160fd19d8efe). Field order follows x-fal-order-properties.
// Docs: https://fal.ai/models/openai/gpt-image-2.5/flare/edit/api
export const FalOpenaiGptImage2p5FlareEditRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(32000)
    .describe("The prompt for image generation"),
  image_urls: z
    .array(z.string())
    .max(16)
    .describe(
      "The URLs of the images to use as a reference for the generation. A maximum of 16 images are allowed."
    ),
  mask_url: z
    .string()
    .nullable()
    .optional()
    .describe(
      "The URL of the mask image to use for the generation. This indicates what part of the image to edit."
    ),
  image_size: z
    .union([
      FalOpenaiGptImage2p5FlareEditImageSizeSchema,
      z.enum([
        "square_hd",
        "square",
        "portrait_4_3",
        "portrait_16_9",
        "landscape_4_3",
        "landscape_16_9",
        "auto",
      ]),
    ])
    .default("auto")
    .describe(
      "The size of the generated image. Use 'auto' to infer from input images."
    ),
  background: z
    .enum(["auto", "transparent", "opaque"])
    .default("auto")
    .describe("Background for the generated image"),
  quality: z
    .enum(["auto", "low", "medium", "high", "xhigh", "max"])
    .default("high")
    .describe(
      "Quality for the generated image. Higher settings increase detail, latency, and token usage. Use 'auto' to let the model choose."
    ),
  num_images: z
    .number()
    .int()
    .min(1)
    .max(10)
    .default(1)
    .describe("Number of images to generate"),
  output_format: z
    .enum(["jpeg", "png", "webp"])
    .default("png")
    .describe("Output format for the images"),
  output_compression: z
    .number()
    .int()
    .min(0)
    .max(100)
    .nullable()
    .optional()
    .describe(
      "Compression level from 0 to 100. Only supported when output_format is 'jpeg' or 'webp'."
    ),
  sync_mode: z
    .boolean()
    .default(false)
    .describe(
      "If `True`, the media will be returned as a data URI and the output data won't be available in the request history."
    ),
});
export type FalOpenaiGptImage2p5FlareEditRequest = z.input<
  typeof FalOpenaiGptImage2p5FlareEditRequestSchema
>;
export type FalOpenaiGptImage2p5FlareEditRequestInput =
  FalOpenaiGptImage2p5FlareEditRequest;
export type FalOpenaiGptImage2p5FlareEditParsedRequest = z.output<
  typeof FalOpenaiGptImage2p5FlareEditRequestSchema
>;

const FalOpenaiGptImage2p5FlareTextToImageImageSizeSchema = z.object({
  width: z
    .number()
    .int()
    .gt(0)
    .max(14142)
    .default(512)
    .describe("The width of the generated image."),
  height: z
    .number()
    .int()
    .gt(0)
    .max(14142)
    .default(512)
    .describe("The height of the generated image."),
});

// Pinned to the live queue OpenAPI read on 2026-10-08
// (sha256 15adb86fc7e37de581565f74ff324161a7218000ae2753bddd034dac4242a293). Field order follows x-fal-order-properties.
// Docs: https://fal.ai/models/openai/gpt-image-2.5/flare/text-to-image/api
export const FalOpenaiGptImage2p5FlareTextToImageRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(32000)
    .describe("The prompt for image generation"),
  image_size: z
    .union([
      FalOpenaiGptImage2p5FlareTextToImageImageSizeSchema,
      z.enum([
        "square_hd",
        "square",
        "portrait_4_3",
        "portrait_16_9",
        "landscape_4_3",
        "landscape_16_9",
        "auto",
      ]),
    ])
    .default("landscape_4_3")
    .describe(
      "The size of the generated image. Supports preset names, explicit {width, height}, or 'auto' to let the model pick the best size. Concrete sizes must have both dimensions as multiples of 16, max edge 3840px, aspect ratio <= 3:1, total pixels between 655,360 and 8,294,400."
    ),
  background: z
    .enum(["auto", "transparent", "opaque"])
    .default("auto")
    .describe("Background for the generated image"),
  quality: z
    .enum(["auto", "low", "medium", "high", "xhigh", "max"])
    .default("high")
    .describe(
      "Quality for the generated image. Higher settings increase detail, latency, and token usage. Use 'auto' to let the model choose."
    ),
  num_images: z
    .number()
    .int()
    .min(1)
    .max(10)
    .default(1)
    .describe("Number of images to generate"),
  output_format: z
    .enum(["jpeg", "png", "webp"])
    .default("png")
    .describe("Output format for the images"),
  output_compression: z
    .number()
    .int()
    .min(0)
    .max(100)
    .nullable()
    .optional()
    .describe(
      "Compression level from 0 to 100. Only supported when output_format is 'jpeg' or 'webp'."
    ),
  sync_mode: z
    .boolean()
    .default(false)
    .describe(
      "If `True`, the media will be returned as a data URI and the output data won't be available in the request history."
    ),
});
export type FalOpenaiGptImage2p5FlareTextToImageRequest = z.input<
  typeof FalOpenaiGptImage2p5FlareTextToImageRequestSchema
>;
export type FalOpenaiGptImage2p5FlareTextToImageRequestInput =
  FalOpenaiGptImage2p5FlareTextToImageRequest;
export type FalOpenaiGptImage2p5FlareTextToImageParsedRequest = z.output<
  typeof FalOpenaiGptImage2p5FlareTextToImageRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-10-08
// (sha256 1b18a611c1f4a0a7f2430aaa0cdb8ff3063021366f02e513c4f55aafe0920089). Field order follows x-fal-order-properties.
// Docs: https://fal.ai/models/microsoft/mai-image-2.5-pro/api
export const FalMicrosoftMaiImage2p5ProRequestSchema = z.object({
  prompt: z
    .string()
    .min(3)
    .max(5000)
    .describe("The text prompt to generate an image from."),
  num_images: z
    .number()
    .int()
    .min(1)
    .max(4)
    .default(1)
    .describe("The number of images to generate."),
  aspect_ratio: z
    .enum(["auto", "1:1", "4:3", "3:4", "16:9", "9:16", "3:2", "2:3"])
    .default("auto")
    .describe(
      'The aspect ratio of the generated image. Use "auto" to let the model decide based on the prompt.'
    ),
  output_format: z
    .enum(["jpeg", "png", "webp"])
    .default("png")
    .describe("The format of the generated image."),
  sync_mode: z
    .boolean()
    .default(false)
    .describe(
      "If `True`, the media will be returned as a data URI and the output data won't be available in the request history."
    ),
});
export type FalMicrosoftMaiImage2p5ProRequest = z.input<
  typeof FalMicrosoftMaiImage2p5ProRequestSchema
>;
export type FalMicrosoftMaiImage2p5ProRequestInput =
  FalMicrosoftMaiImage2p5ProRequest;
export type FalMicrosoftMaiImage2p5ProParsedRequest = z.output<
  typeof FalMicrosoftMaiImage2p5ProRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-10-08
// (sha256 39588aa3f4029718ccbd21956ceac6aad20cb2fafcc70280100476c18fea407f). Field order follows x-fal-order-properties.
// Docs: https://fal.ai/models/microsoft/mai-image-2.5-pro/edit/api
export const FalMicrosoftMaiImage2p5ProEditRequestSchema = z.object({
  prompt: z
    .string()
    .min(3)
    .max(5000)
    .describe("The instruction describing how to edit the input image(s)."),
  num_images: z
    .number()
    .int()
    .min(1)
    .max(4)
    .default(1)
    .describe("The number of images to generate."),
  aspect_ratio: z
    .enum(["auto", "1:1", "4:3", "3:4", "16:9", "9:16", "3:2", "2:3"])
    .default("auto")
    .describe(
      'The aspect ratio of the generated image. Use "auto" to match the input or let the model decide.'
    ),
  output_format: z
    .enum(["jpeg", "png", "webp"])
    .default("png")
    .describe("The format of the generated image."),
  sync_mode: z
    .boolean()
    .default(false)
    .describe(
      "If `True`, the media will be returned as a data URI and the output data won't be available in the request history."
    ),
  image_url: z
    .string()
    .default("")
    .describe(
      "The URL of the image to edit. Provide one http(s) or data: URL."
    ),
});
export type FalMicrosoftMaiImage2p5ProEditRequest = z.input<
  typeof FalMicrosoftMaiImage2p5ProEditRequestSchema
>;
export type FalMicrosoftMaiImage2p5ProEditRequestInput =
  FalMicrosoftMaiImage2p5ProEditRequest;
export type FalMicrosoftMaiImage2p5ProEditParsedRequest = z.output<
  typeof FalMicrosoftMaiImage2p5ProEditRequestSchema
>;

// The custom ImageSize component both MAI-Image-2.7 leaves publish.
const FalMicrosoftMaiImage2p7ImageSizeSchema = z.object({
  width: z
    .number()
    .int()
    .gt(0)
    .max(14142)
    .default(512)
    .describe("The width of the generated image."),
  height: z
    .number()
    .int()
    .gt(0)
    .max(14142)
    .default(512)
    .describe("The height of the generated image."),
});

// Pinned to the live queue OpenAPI read on 2026-11-20
// (sha256 6be8ad1b6176ba07bd96bd0b3ba3b5b2d77b28534fe9014ddf53ed7fcf88c4c9). Field order follows x-fal-order-properties.
// Docs: https://fal.ai/models/microsoft/mai-image-2.7/edit/api
// The image_size side and pixel limits and the transparent-background format
// rule are documented, not probe-confirmed: free 422 pairing probes on
// 2026-11-20 drew no field error for 512x1024, 767x1024, 2048x2064 or
// transparent jpeg, so fal checks them (if at all) after field validation.
export const FalMicrosoftMaiImage2p7EditRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(32000)
    .describe("The instruction describing how to edit the input images."),
  image_urls: z
    .array(z.string())
    .min(1)
    .max(5)
    .describe("The URLs of the images to edit or reference (up to 5)."),
  image_size: z
    .union([
      FalMicrosoftMaiImage2p7ImageSizeSchema,
      z.enum([
        "square_hd",
        "portrait_4_3",
        "landscape_4_3",
        "portrait_3_2",
        "landscape_3_2",
        "portrait_16_9",
        "landscape_16_9",
      ]),
    ])
    .nullable()
    .optional()
    .describe(
      "The size of the edited image. If not set, the model picks a size close to the input. Each side must be at least 768 pixels and the total pixel count at most 4,194,304 (2048x2048). Custom sizes are rounded down to a multiple of 16."
    ),
  resolution: z
    .enum(["1K", "2K"])
    .default("1K")
    .describe(
      'Resolution of preset image sizes: "1K" (about 1 megapixel) or "2K" (each side doubled). Ignored for custom sizes.'
    ),
  background: z
    .enum(["opaque", "transparent"])
    .default("opaque")
    .describe(
      'Use "transparent" for a transparent background (requires png or webp output).'
    ),
  output_format: z
    .enum(["jpeg", "png", "webp"])
    .default("png")
    .describe("The format of the edited image."),
  sync_mode: z
    .boolean()
    .default(false)
    .describe(
      "If `True`, the media will be returned as a data URI and the output data won't be available in the request history."
    ),
});
export type FalMicrosoftMaiImage2p7EditRequest = z.input<
  typeof FalMicrosoftMaiImage2p7EditRequestSchema
>;
export type FalMicrosoftMaiImage2p7EditRequestInput =
  FalMicrosoftMaiImage2p7EditRequest;
export type FalMicrosoftMaiImage2p7EditParsedRequest = z.output<
  typeof FalMicrosoftMaiImage2p7EditRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-11-20
// (sha256 48c07fe76b2e06e358aa5ed4796d54b208621c5cf5d5b2d019c50d677112b639).
// Docs: https://fal.ai/models/microsoft/mai-image-2.7/flash/edit/api
// The Flash edit Input matches the MAI-Image-2.7 edit Input field for field
// (names, order, required, bounds, defaults and descriptions), so it reuses
// that shape; only the token card differs. The same free 422 probes drew no
// field error for the documented size and background rules.
export const FalMicrosoftMaiImage2p7FlashEditRequestSchema =
  FalMicrosoftMaiImage2p7EditRequestSchema.extend({});
export type FalMicrosoftMaiImage2p7FlashEditRequest = z.input<
  typeof FalMicrosoftMaiImage2p7FlashEditRequestSchema
>;
export type FalMicrosoftMaiImage2p7FlashEditRequestInput =
  FalMicrosoftMaiImage2p7FlashEditRequest;
export type FalMicrosoftMaiImage2p7FlashEditParsedRequest = z.output<
  typeof FalMicrosoftMaiImage2p7FlashEditRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-11-20
// (sha256 bc8c6966d7827b0eef018d29dacb5a883aeffc736f9ae0fd5ca5881201b29b6a). Field order follows x-fal-order-properties.
// Docs: https://fal.ai/models/microsoft/mai-image-2.7/text-to-image/api
// As on the edit leaf, the image_size side and pixel limits and the
// transparent-background format rule are documented, not probe-confirmed:
// free 422 pairing probes on 2026-11-20 drew no field error for them.
export const FalMicrosoftMaiImage2p7TextToImageRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(32000)
    .describe("The text prompt to generate an image from."),
  image_size: z
    .union([
      FalMicrosoftMaiImage2p7ImageSizeSchema,
      z.enum([
        "square_hd",
        "portrait_4_3",
        "landscape_4_3",
        "portrait_3_2",
        "landscape_3_2",
        "portrait_16_9",
        "landscape_16_9",
      ]),
    ])
    .default("square_hd")
    .describe(
      "The size of the generated image. Each side must be at least 768 pixels and the total pixel count at most 4,194,304 (2048x2048). Custom sizes are rounded down to a multiple of 16."
    ),
  resolution: z
    .enum(["1K", "2K"])
    .default("1K")
    .describe(
      'Resolution of preset image sizes: "1K" (about 1 megapixel) or "2K" (each side doubled). Ignored for custom sizes.'
    ),
  background: z
    .enum(["opaque", "transparent"])
    .default("opaque")
    .describe(
      'Use "transparent" for a transparent background (requires png or webp output).'
    ),
  output_format: z
    .enum(["jpeg", "png", "webp"])
    .default("png")
    .describe("The format of the generated image."),
  sync_mode: z
    .boolean()
    .default(false)
    .describe(
      "If `True`, the media will be returned as a data URI and the output data won't be available in the request history."
    ),
});
export type FalMicrosoftMaiImage2p7TextToImageRequest = z.input<
  typeof FalMicrosoftMaiImage2p7TextToImageRequestSchema
>;
export type FalMicrosoftMaiImage2p7TextToImageRequestInput =
  FalMicrosoftMaiImage2p7TextToImageRequest;
export type FalMicrosoftMaiImage2p7TextToImageParsedRequest = z.output<
  typeof FalMicrosoftMaiImage2p7TextToImageRequestSchema
>;

// Flash publishes the same image options as the base model and a shorter prompt limit.
export const FalMicrosoftMaiImage2p7FlashTextToImageRequestSchema =
  FalMicrosoftMaiImage2p7TextToImageRequestSchema.extend({
    prompt: z
      .string()
      .min(1)
      .max(20000)
      .describe("The text prompt to generate an image from."),
  });
export type FalMicrosoftMaiImage2p7FlashTextToImageRequest = z.input<
  typeof FalMicrosoftMaiImage2p7FlashTextToImageRequestSchema
>;
export type FalMicrosoftMaiImage2p7FlashTextToImageRequestInput =
  FalMicrosoftMaiImage2p7FlashTextToImageRequest;
export type FalMicrosoftMaiImage2p7FlashTextToImageParsedRequest = z.output<
  typeof FalMicrosoftMaiImage2p7FlashTextToImageRequestSchema
>;

const FalMicrosoftMaiTranscribe2LanguageSchema = z.enum([
  "af",
  "ar",
  "as",
  "az",
  "bg",
  "bn",
  "bs",
  "ca",
  "cs",
  "da",
  "de",
  "el",
  "en",
  "es",
  "et",
  "fa",
  "fi",
  "fil",
  "fr",
  "gl",
  "gu",
  "he",
  "hi",
  "hu",
  "hy",
  "id",
  "is",
  "it",
  "ja",
  "kk",
  "kn",
  "ko",
  "lt",
  "lv",
  "mk",
  "ml",
  "mr",
  "ms",
  "nb",
  "ne",
  "nl",
  "or",
  "pa",
  "pl",
  "pt",
  "ro",
  "ru",
  "sk",
  "sl",
  "sv",
  "sw",
  "ta",
  "te",
  "th",
  "tr",
  "uk",
  "ur",
  "vi",
  "yue",
  "zh",
]);

// Pinned to the live queue OpenAPI read on 2026-12-23
// (sha256 dbd3fe2e60456c4421f385d420ead81f0990230a51f42b2fb050fc835b1ac0b2).
// Field order follows x-fal-order-properties.
// Docs: https://fal.ai/models/microsoft/mai-transcribe-2/speech-to-text/api
export const FalMicrosoftMaiTranscribe2SpeechToTextRequestSchema = z.object({
  audio_url: z
    .string()
    .describe(
      "URL of the audio to transcribe (WAV, MP3, FLAC or Ogg-Opus), up to 250 MB and 2 hours."
    ),
  language: FalMicrosoftMaiTranscribe2LanguageSchema.nullable()
    .optional()
    .describe(
      "Force transcription in one language (ISO 639 code). Leave empty to detect the language automatically, which also handles code switching; only set it when you are certain of the spoken language."
    ),
  diarize: z
    .boolean()
    .default(false)
    .describe(
      "Label each segment with its speaker. Diarization supports shorter recordings than plain transcription."
    ),
  timestamps: z
    .enum(["none", "segment", "word"])
    .default("segment")
    .describe(
      "Timing granularity: `segment` times each speaker/language segment, `word` also times every word, `none` omits timing."
    ),
  transcription_style: z
    .enum(["verbatim", "clean"])
    .default("verbatim")
    .describe(
      "`verbatim` keeps fillers and false starts; `clean` removes them for readable captions and notes."
    ),
  keyterms: z
    .array(z.string())
    .max(200)
    .default([])
    .describe(
      "Domain terms, names or abbreviations to bias recognition toward. Hints, not forced output. Up to 200 keyterms."
    ),
});
export type FalMicrosoftMaiTranscribe2SpeechToTextRequest = z.input<
  typeof FalMicrosoftMaiTranscribe2SpeechToTextRequestSchema
>;
export type FalMicrosoftMaiTranscribe2SpeechToTextRequestInput =
  FalMicrosoftMaiTranscribe2SpeechToTextRequest;
export type FalMicrosoftMaiTranscribe2SpeechToTextParsedRequest = z.output<
  typeof FalMicrosoftMaiTranscribe2SpeechToTextRequestSchema
>;

// Pinned to the live OpenAPI (MaiRealtimeEvent) and live WebSocket session
// captured 2026-12-24 on wss://fal.run/microsoft/mai-transcribe-2-streaming/realtime.
// Client events are sent as binary MessagePack frames; additional event
// properties are passed through.
// Docs: https://fal.ai/models/microsoft/mai-transcribe-2-streaming/realtime/api
export const FalMicrosoftMaiTranscribe2StreamingRealtimeEventSchema =
  z.looseObject({
    type: z
      .enum([
        "session.update",
        "input_audio_buffer.append",
        "input_audio_buffer.commit",
      ])
      .or(z.string().min(1))
      .describe(
        "Realtime client event type: `session.update`, `input_audio_buffer.append`, or `input_audio_buffer.commit`."
      ),
    event_id: z
      .string()
      .optional()
      .describe("Optional client-assigned event identifier."),
    session: z
      .looseObject({
        type: z
          .literal("transcription")
          .optional()
          .describe("Realtime session kind (`transcription`)."),
        audio: z
          .looseObject({
            input: z
              .looseObject({
                format: z
                  .looseObject({
                    type: z
                      .literal("audio/pcm")
                      .optional()
                      .describe("PCM16 mono input audio format (`audio/pcm`)."),
                    rate: z
                      .number()
                      .int()
                      .positive()
                      .optional()
                      .describe(
                        "Input PCM16 sample rate in Hz (e.g. 16000 or 24000)."
                      ),
                  })
                  .optional()
                  .describe("Input audio format settings."),
                transcription: z
                  .looseObject({
                    model: z
                      .string()
                      .optional()
                      .describe(
                        "Transcription model identifier (`MAI-Transcribe-2-Streaming`)."
                      ),
                    language:
                      FalMicrosoftMaiTranscribe2LanguageSchema.nullable()
                        .optional()
                        .describe(
                          "Optional ISO 639 language code (60 supported languages) or null for automatic detection."
                        ),
                    prompt: z
                      .string()
                      .nullable()
                      .optional()
                      .describe("Optional prompt or biasing text."),
                  })
                  .optional()
                  .describe("Transcription settings."),
              })
              .optional()
              .describe("Input audio settings."),
          })
          .optional()
          .describe("Session audio settings."),
      })
      .optional()
      .describe("Session configuration payload for `session.update` events."),
    audio: z
      .string()
      .optional()
      .describe(
        "Base64-encoded PCM16 mono audio bytes for `input_audio_buffer.append` events."
      ),
  });
export type FalMicrosoftMaiTranscribe2StreamingRealtimeEvent = z.input<
  typeof FalMicrosoftMaiTranscribe2StreamingRealtimeEventSchema
>;
export type FalMicrosoftMaiTranscribe2StreamingRealtimeEventInput =
  FalMicrosoftMaiTranscribe2StreamingRealtimeEvent;
export type FalMicrosoftMaiTranscribe2StreamingRealtimeParsedEvent = z.output<
  typeof FalMicrosoftMaiTranscribe2StreamingRealtimeEventSchema
>;

const FalNvidiaCosmos3SuperImageToVideoImageSizeSchema = z.object({
  width: z
    .number()
    .int()
    .gt(0)
    .max(14142)
    .default(512)
    .describe("The width of the generated image."),
  height: z
    .number()
    .int()
    .gt(0)
    .max(14142)
    .default(512)
    .describe("The height of the generated image."),
});

// Pinned to the live queue OpenAPI read on 2026-10-08
// (sha256 4924d039363d46ea7c2caed4304f68383c957f05514cc14711d833dccb8ef079). Field order follows x-fal-order-properties.
// Docs: https://fal.ai/models/nvidia/cosmos-3-super/image-to-video/api
export const FalNvidiaCosmos3SuperImageToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(4096)
    .describe(
      "Text prompt describing the motion and scene of the video to generate."
    ),
  image_url: z
    .string()
    .describe("URL of the conditioning first-frame image for the video."),
  negative_prompt: z
    .string()
    .max(2048)
    .default(
      "The video captures a series of frames showing macroblocking artifacts, chromatic aberration, high-frequency noise, and rolling shutter distortion. It includes static with no motion, motion blur, over-saturation, shaky footage, low resolution, grainy texture, pixelated images, poorly lit areas, underexposed and overexposed scenes, poor color balance, washed out colors, choppy sequences, jerky movements, low frame rate, bit-depth compression artifacts, color banding, unnatural transitions, outdated special effects, fake elements, unconvincing visuals, poorly edited content, jump cuts, hard cut, visual noise, and flickering. It features moiré patterns, edge halos, and temporal aliasing. Furthermore, the content defies common sense, generating illogical scenarios, nonsensical entities, absurd character behaviors, and conceptual paradoxes that violate basic human reasoning and everyday reality. The video looks like a surreal or glitchy hallucination. Overall, the video is of poor quality."
    )
    .describe(
      "Content to steer the generation away from (artifacts, unwanted motion). Defaults to NVIDIA's recommended i2v negative prompt; pass an empty string to disable."
    ),
  enable_prompt_expansion: z
    .boolean()
    .default(true)
    .describe(
      "If true, the Cosmos3-Nano Reasoner (a VLM that sees the first frame) rewrites the prompt into the dense caption Cosmos3 was trained on. The app starts a local Reasoner by default, or uses COSMOS_PROMPT_UPSAMPLER_BASE_URL when configured. Falls back to the raw prompt if expansion fails."
    ),
  enable_agentic_generation: z
    .boolean()
    .default(false)
    .describe(
      "Enable the iterative Cosmos agentic loop: prompt upsampling, candidate video generation, VLM critique of sampled frames, and prompt rewrite. Each candidate is a full render, so this is substantially slower and costlier than a single generation."
    ),
  agentic_max_iterations: z
    .number()
    .int()
    .min(1)
    .max(3)
    .default(2)
    .describe(
      "Maximum agentic prompt stages when agentic generation is enabled."
    ),
  agentic_samples_per_iteration: z
    .number()
    .int()
    .min(1)
    .max(3)
    .default(2)
    .describe(
      "Candidate videos to generate and judge per agentic iteration. The best candidate advances to the next rewrite stage."
    ),
  agentic_early_stop: z
    .boolean()
    .default(true)
    .describe(
      "Stop the agentic loop early when the critic score clears the strict quality threshold."
    ),
  image_size: z
    .union([
      FalNvidiaCosmos3SuperImageToVideoImageSizeSchema,
      z.enum([
        "square_hd",
        "square",
        "portrait_4_3",
        "portrait_16_9",
        "landscape_4_3",
        "landscape_16_9",
      ]),
    ])
    .default({ height: 480, width: 832 })
    .describe(
      "The size of the generated video. The request is clamped and snapped to the nearest supported NVIDIA tier (256p/480p/720p) and aspect ratio."
    ),
  num_frames: z
    .number()
    .int()
    .min(5)
    .max(189)
    .default(189)
    .describe(
      "Number of frames to generate. More frames yield a longer video."
    ),
  frames_per_second: z
    .number()
    .int()
    .min(4)
    .max(60)
    .default(24)
    .describe("Frames per second of the output video."),
  num_inference_steps: z
    .number()
    .int()
    .min(1)
    .max(50)
    .default(28)
    .describe(
      "Number of denoising steps. More steps yield higher quality but take longer."
    ),
  guidance_scale: z
    .number()
    .min(0)
    .max(20)
    .default(6)
    .describe(
      "Classifier-free guidance scale. Higher values increase prompt adherence at the cost of diversity."
    ),
  seed: z
    .number()
    .int()
    .nullable()
    .optional()
    .describe(
      "The same seed and prompt given to the same model version will produce the same video every time."
    ),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe(
      "Enable content moderation for the input prompt and image. Disabling it requires account authorization; unauthorized requests are always checked."
    ),
  sync_mode: z
    .boolean()
    .default(false)
    .describe(
      "If `True`, the video is returned as a data URI and the output data won't be available in the request history."
    ),
});
export type FalNvidiaCosmos3SuperImageToVideoRequest = z.input<
  typeof FalNvidiaCosmos3SuperImageToVideoRequestSchema
>;
export type FalNvidiaCosmos3SuperImageToVideoRequestInput =
  FalNvidiaCosmos3SuperImageToVideoRequest;
export type FalNvidiaCosmos3SuperImageToVideoParsedRequest = z.output<
  typeof FalNvidiaCosmos3SuperImageToVideoRequestSchema
>;

const FalNvidiaCosmos3SuperTextToImageImageSizeSchema = z.object({
  width: z
    .number()
    .int()
    .gt(0)
    .max(14142)
    .default(512)
    .describe("The width of the generated image."),
  height: z
    .number()
    .int()
    .gt(0)
    .max(14142)
    .default(512)
    .describe("The height of the generated image."),
});

// Pinned to the live queue OpenAPI read on 2026-10-08
// (sha256 955b94ac6f9420a59b7c7fd9adfc3858137c4222458e3aa3349535984851bace). Field order follows x-fal-order-properties.
// Docs: https://fal.ai/models/nvidia/cosmos-3-super/text-to-image/api
export const FalNvidiaCosmos3SuperTextToImageRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(4096)
    .describe("Text prompt describing the image to generate."),
  negative_prompt: z
    .string()
    .max(1024)
    .default("")
    .describe(
      "Content to steer the generation away from (colors, objects, artifacts)."
    ),
  enable_prompt_expansion: z
    .boolean()
    .default(false)
    .describe(
      "Expand the prompt with OpenRouter before image generation. When enabled, the prompt is rewritten into the dense structured-JSON format Cosmos3 was trained on; generation falls back to the raw prompt if expansion fails."
    ),
  enable_agentic_generation: z
    .boolean()
    .default(false)
    .describe(
      "Automatically generate and compare multiple candidate images, then refine the prompt between rounds to better match the original request. This can improve prompt adherence but increases latency and billable image generations."
    ),
  agentic_max_iterations: z
    .number()
    .int()
    .min(1)
    .max(3)
    .default(2)
    .describe(
      "Maximum number of refinement rounds when agentic generation is enabled."
    ),
  agentic_samples_per_iteration: z
    .number()
    .int()
    .min(1)
    .max(3)
    .default(2)
    .describe(
      "Candidate images to generate and judge per agentic iteration. The best candidate advances to the next rewrite stage."
    ),
  agentic_early_stop: z
    .boolean()
    .default(true)
    .describe(
      "Stop early when a candidate image is already a strong match for the prompt."
    ),
  image_size: z
    .union([
      FalNvidiaCosmos3SuperTextToImageImageSizeSchema,
      z.enum([
        "square_hd",
        "square",
        "portrait_4_3",
        "portrait_16_9",
        "landscape_4_3",
        "landscape_16_9",
      ]),
    ])
    .default("square_hd")
    .describe(
      "The size of the generated image. Each edge is clamped to 512-1280px (multiples of 16)."
    ),
  num_inference_steps: z
    .number()
    .int()
    .min(1)
    .max(50)
    .default(28)
    .describe(
      "Number of denoising steps. More steps yield higher quality but take longer."
    ),
  guidance_scale: z
    .number()
    .min(0)
    .max(20)
    .default(4)
    .describe(
      "Classifier-free guidance scale. Higher values increase prompt adherence at the cost of diversity."
    ),
  num_images: z
    .number()
    .int()
    .min(1)
    .max(4)
    .default(1)
    .describe("The number of images to generate."),
  seed: z
    .number()
    .int()
    .nullable()
    .optional()
    .describe(
      "The same seed and prompt given to the same model version will produce the same image every time."
    ),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe(
      "Enable content moderation for the input prompt and generated images. Disabling it requires account authorization; unauthorized requests are always checked, and images flagged as unsafe are returned as black images."
    ),
  sync_mode: z
    .boolean()
    .default(false)
    .describe(
      "If `True`, the image is returned as a data URI and the output data won't be available in the request history."
    ),
  output_format: z
    .enum(["jpeg", "png"])
    .default("jpeg")
    .describe("The format of the generated image."),
});
export type FalNvidiaCosmos3SuperTextToImageRequest = z.input<
  typeof FalNvidiaCosmos3SuperTextToImageRequestSchema
>;
export type FalNvidiaCosmos3SuperTextToImageRequestInput =
  FalNvidiaCosmos3SuperTextToImageRequest;
export type FalNvidiaCosmos3SuperTextToImageParsedRequest = z.output<
  typeof FalNvidiaCosmos3SuperTextToImageRequestSchema
>;

const FalLumaAgentRayV3p2ReframeRayReframeSourcePositionSchema = z.object({
  x_norm: z
    .number()
    .min(-2)
    .max(2)
    .describe(
      "Left edge of the source rectangle as a fraction of output width."
    ),
  y_norm: z
    .number()
    .min(-2)
    .max(2)
    .describe(
      "Top edge of the source rectangle as a fraction of output height."
    ),
  w_norm: z
    .number()
    .gt(0)
    .max(2)
    .describe("Width of the source rectangle as a fraction of output width."),
  h_norm: z
    .number()
    .gt(0)
    .max(2)
    .describe("Height of the source rectangle as a fraction of output height."),
});

// Pinned to the live queue OpenAPI read on 2026-10-08
// (sha256 6b7fbb43e98d0206bcaffe7046e871a54a8b5e37b63a1264fe03e34b902bb335). Field order follows x-fal-order-properties.
// Docs: https://fal.ai/models/luma/agent/ray/v3.2/reframe/api
export const FalLumaAgentRayV3p2ReframeRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(6000)
    .describe(
      "Text prompt describing the content to paint into the newly exposed canvas area when reframing to the target aspect ratio."
    ),
  video_url: z
    .string()
    .min(1)
    .describe(
      "URL of the source video to reframe (must be 10 seconds or less)."
    ),
  aspect_ratio: z
    .enum(["3:4", "4:3", "1:1", "9:16", "16:9", "21:9"])
    .describe("Target aspect ratio for the reframed video."),
  resolution: z
    .enum(["540p", "720p", "1080p"])
    .default("540p")
    .describe(
      "Resolution of the reframed video. Higher resolutions cost more."
    ),
  duration: z
    .enum(["5s", "10s"])
    .nullable()
    .optional()
    .describe(
      "Duration of the reframed video. Defaults to matching the source video's duration; set explicitly to 5s or 10s to override."
    ),
  source_position:
    FalLumaAgentRayV3p2ReframeRayReframeSourcePositionSchema.nullable()
      .optional()
      .describe(
        "Optional normalized source rectangle controlling where the source video sits in the output canvas."
      ),
});
export type FalLumaAgentRayV3p2ReframeRequest = z.input<
  typeof FalLumaAgentRayV3p2ReframeRequestSchema
>;
export type FalLumaAgentRayV3p2ReframeRequestInput =
  FalLumaAgentRayV3p2ReframeRequest;
export type FalLumaAgentRayV3p2ReframeParsedRequest = z.output<
  typeof FalLumaAgentRayV3p2ReframeRequestSchema
>;

const FalLumaAgentRayV3p2VideoToVideoRayEditPoseControlSchema = z.object({
  enabled: z
    .boolean()
    .default(true)
    .describe("Enable pose / skeleton conditioning for the edit."),
  strength: z
    .enum(["precise", "coarse"])
    .nullable()
    .optional()
    .describe(
      "Pose conditioning precision. 'precise' follows the source pose tightly; 'coarse' allows more freedom. Leave unset for the default."
    ),
});

const FalLumaAgentRayV3p2VideoToVideoRayEditDepthControlSchema = z.object({
  enabled: z
    .boolean()
    .default(true)
    .describe("Enable depth / scene-geometry conditioning for the edit."),
  blur: z
    .number()
    .min(0)
    .max(1)
    .nullable()
    .optional()
    .describe(
      "Depth blur. Higher values allow more geometric freedom. Leave unset for the default."
    ),
});

const FalLumaAgentRayV3p2VideoToVideoRayEditNormalsControlSchema = z.object({
  enabled: z
    .boolean()
    .default(true)
    .describe("Enable surface-normals conditioning for the edit."),
  augmentation: z
    .number()
    .min(0)
    .max(1)
    .nullable()
    .optional()
    .describe(
      "Surface-normals augmentation. Higher values allow more reinterpretation of surface geometry. Leave unset for the default."
    ),
});

const FalLumaAgentRayV3p2VideoToVideoRayEditTrajectoryControlSchema = z.object({
  enabled: z
    .boolean()
    .default(true)
    .describe("Enable motion-trajectory conditioning for the edit."),
  sparsity: z
    .number()
    .min(0)
    .max(1)
    .nullable()
    .optional()
    .describe(
      "Motion-trajectory sparsity. Higher values use fewer motion anchors. Leave unset for the default."
    ),
});

const FalLumaAgentRayV3p2VideoToVideoRayEditFaceControlSchema = z.object({
  enabled: z
    .boolean()
    .default(true)
    .describe("Enable face-identity conditioning for the edit."),
});

const FalLumaAgentRayV3p2VideoToVideoRayEditControlsSchema = z
  .object({
    pose: FalLumaAgentRayV3p2VideoToVideoRayEditPoseControlSchema.nullable()
      .optional()
      .describe("Pose / skeleton conditioning."),
    depth: FalLumaAgentRayV3p2VideoToVideoRayEditDepthControlSchema.nullable()
      .optional()
      .describe("Depth / scene-geometry conditioning."),
    normals:
      FalLumaAgentRayV3p2VideoToVideoRayEditNormalsControlSchema.nullable()
        .optional()
        .describe("Surface-normals conditioning."),
    trajectory:
      FalLumaAgentRayV3p2VideoToVideoRayEditTrajectoryControlSchema.nullable()
        .optional()
        .describe("Motion-trajectory conditioning."),
    face: FalLumaAgentRayV3p2VideoToVideoRayEditFaceControlSchema.nullable()
      .optional()
      .describe("Face-identity conditioning."),
  })
  .describe(
    "Per-signal conditioning controls for ray-3.2 video editing.\n\nEach signal is optional; include only the signals you want to tune. Cannot\nbe combined with auto_controls. Mirrors the Luma Agents ``video.edit.controls``\nobject — see https://docs.agents.lumalabs.ai/api/resources/generations."
  );

// Pinned to the live queue OpenAPI read on 2026-10-08
// (sha256 8bd14a741c36236019df945f9b48fe593fddd54853d7ea947ace9731e68c84c3). Field order follows x-fal-order-properties.
// Docs: https://fal.ai/models/luma/agent/ray/v3.2/video-to-video/api
export const FalLumaAgentRayV3p2VideoToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(6000)
    .describe("Text prompt describing how to edit the source video."),
  video_url: z.string().min(1).describe("URL of the source video to edit."),
  user: z
    .string()
    .nullable()
    .optional()
    .describe(
      "Optional opaque identifier for the end user making the request. Used only for abuse attribution; never interpreted by fal."
    ),
  start_image_url: z
    .string()
    .nullable()
    .optional()
    .describe(
      "Optional URL of an image to use as the edited video's first frame — e.g. a restyled version of the source's opening frame to steer the look of the edit. Leave unset to let the model derive the first frame from the source video."
    ),
  resolution: z
    .enum(["540p", "720p", "1080p"])
    .default("540p")
    .describe("Resolution of the edited video. Higher resolutions cost more."),
  duration: z
    .enum(["5s", "10s"])
    .default("5s")
    .describe("Duration of the edited video."),
  edit_strength: z
    .enum([
      "adhere_1",
      "adhere_2",
      "adhere_3",
      "flex_1",
      "flex_2",
      "flex_3",
      "reimagine_1",
      "reimagine_2",
      "reimagine_3",
    ])
    .nullable()
    .optional()
    .describe(
      "How closely the edit preserves the source video. 'adhere_*' stays closest to the source, 'flex_*' is balanced, and 'reimagine_*' diverges most. Leave unset to use Luma's default. Cannot be combined with auto_controls."
    ),
  auto_controls: z
    .boolean()
    .default(false)
    .describe(
      "Let the model derive the edit conditioning schedule from the source video. Cannot be combined with edit_strength."
    ),
  hdr: z
    .boolean()
    .default(false)
    .describe(
      "Generate an HDR-encoded MP4. Requires HDR access on the account and a resolution of 720p or 1080p."
    ),
  exr_export: z
    .boolean()
    .default(false)
    .describe(
      "Also export an EXR file alongside the MP4. Requires hdr=true and HDR access."
    ),
  controls: FalLumaAgentRayV3p2VideoToVideoRayEditControlsSchema.nullable()
    .optional()
    .describe(
      "Per-signal conditioning controls (pose, depth, normals, trajectory, face) for finer control than edit_strength. Cannot be combined with auto_controls."
    ),
  keyframes: z
    .array(z.string())
    .min(1)
    .max(64)
    .nullable()
    .optional()
    .describe(
      "Multi-keyframe edit guide frames: up to 64 image URLs pinned at the source-frame positions given by keyframe_indexes. Mutually exclusive with start_image_url. Provide keyframes and keyframe_indexes together (same length)."
    ),
  keyframe_indexes: z
    .array(z.number().int())
    .min(1)
    .max(64)
    .nullable()
    .optional()
    .describe(
      "Source-video frame positions where each keyframes[i] is anchored. Non-negative, unique, and the same length as keyframes."
    ),
});
export type FalLumaAgentRayV3p2VideoToVideoRequest = z.input<
  typeof FalLumaAgentRayV3p2VideoToVideoRequestSchema
>;
export type FalLumaAgentRayV3p2VideoToVideoRequestInput =
  FalLumaAgentRayV3p2VideoToVideoRequest;
export type FalLumaAgentRayV3p2VideoToVideoParsedRequest = z.output<
  typeof FalLumaAgentRayV3p2VideoToVideoRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-10-08
// (sha256 e95ae20b1a5eaf379534320d570eed680354232f5c035907988f14486305d5cd). Field order follows x-fal-order-properties.
// Docs: https://fal.ai/models/luma/agent/ray/v3.2/image-to-video/api
export const FalLumaAgentRayV3p2ImageToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(6000)
    .describe("Text prompt describing the motion/scene to generate."),
  image_url: z
    .string()
    .min(1)
    .nullable()
    .optional()
    .describe(
      "URL of the image used as the first frame of the video. Provide either image_url (optionally with end_image_url) or keyframes — the two anchoring modes are mutually exclusive."
    ),
  end_image_url: z
    .string()
    .nullable()
    .optional()
    .describe(
      "Optional URL of an image used as the last frame. When set, the model interpolates between image_url and end_image_url. Cannot be combined with keyframes."
    ),
  aspect_ratio: z
    .enum(["3:4", "4:3", "1:1", "9:16", "16:9", "21:9"])
    .default("16:9")
    .describe("Aspect ratio of the generated video."),
  resolution: z
    .enum(["540p", "720p", "1080p"])
    .default("540p")
    .describe(
      "Resolution of the generated video. Higher resolutions cost more."
    ),
  duration: z
    .enum(["5s", "10s"])
    .default("5s")
    .describe(
      "Duration of the generated video. 10s requires multi-keyframe input (keyframes / keyframe_indexes); it is not supported with a single image_url / end_image_url anchor."
    ),
  loop: z
    .boolean()
    .default(false)
    .describe(
      "Generate a seamless loop. Only valid for standard-dynamic-range generations without an end frame or keyframes."
    ),
  hdr: z
    .boolean()
    .default(false)
    .describe(
      "Generate an HDR-encoded MP4. Requires HDR access on the account and a resolution of 720p or 1080p; not supported with loop."
    ),
  exr_export: z
    .boolean()
    .default(false)
    .describe(
      "Also export an EXR file alongside the MP4. Requires hdr=true and HDR access."
    ),
  keyframes: z
    .array(z.string())
    .min(1)
    .max(64)
    .nullable()
    .optional()
    .describe(
      "Multi-keyframe image-to-video guide frames: 1-64 image URLs pinned at the positions given by keyframe_indexes. Mutually exclusive with image_url, end_image_url, and loop; unlocks 10s and HDR. Provide keyframes and keyframe_indexes together (same length)."
    ),
  keyframe_indexes: z
    .array(z.number().int())
    .min(1)
    .max(64)
    .nullable()
    .optional()
    .describe(
      "Output-frame positions (duration x 24fps: 5s -> 0-120, 10s -> 0-240) where each keyframes[i] is anchored. Non-negative, unique, and the same length as keyframes."
    ),
});
export type FalLumaAgentRayV3p2ImageToVideoRequest = z.input<
  typeof FalLumaAgentRayV3p2ImageToVideoRequestSchema
>;
export type FalLumaAgentRayV3p2ImageToVideoRequestInput =
  FalLumaAgentRayV3p2ImageToVideoRequest;
export type FalLumaAgentRayV3p2ImageToVideoParsedRequest = z.output<
  typeof FalLumaAgentRayV3p2ImageToVideoRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-10-08
// (sha256 1b65c2b603474ce4cb84c9b680a6b5d374187e871ea347c5526ec5e9ac11e5e1). Field order follows x-fal-order-properties.
// Docs: https://fal.ai/models/luma/agent/ray/v3.2/text-to-video/api
export const FalLumaAgentRayV3p2TextToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(6000)
    .describe("Text prompt describing the video to generate."),
  aspect_ratio: z
    .enum(["3:4", "4:3", "1:1", "9:16", "16:9", "21:9"])
    .default("16:9")
    .describe("Aspect ratio of the generated video."),
  resolution: z
    .enum(["540p", "720p", "1080p"])
    .default("540p")
    .describe(
      "Resolution of the generated video. Higher resolutions cost more."
    ),
  duration: z
    .enum(["5s", "10s"])
    .default("5s")
    .describe("Duration of the generated video."),
  loop: z
    .boolean()
    .default(false)
    .describe(
      "Generate a seamless loop. Only valid for 5s, standard-dynamic-range generations without an end frame."
    ),
  hdr: z
    .boolean()
    .default(false)
    .describe(
      "Generate an HDR-encoded MP4. Requires HDR access on the account and a resolution of 720p or 1080p; not supported with 10s or loop."
    ),
  exr_export: z
    .boolean()
    .default(false)
    .describe(
      "Also export an EXR file alongside the MP4. Requires hdr=true and HDR access."
    ),
});
export type FalLumaAgentRayV3p2TextToVideoRequest = z.input<
  typeof FalLumaAgentRayV3p2TextToVideoRequestSchema
>;
export type FalLumaAgentRayV3p2TextToVideoRequestInput =
  FalLumaAgentRayV3p2TextToVideoRequest;
export type FalLumaAgentRayV3p2TextToVideoParsedRequest = z.output<
  typeof FalLumaAgentRayV3p2TextToVideoRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-10-15
// (sha256 d9b32415819fc7e1e7b4cee205718e2a16343e07a0b4fd5e4245736ae738b505). Field order follows x-fal-order-properties.
// Docs: https://fal.ai/models/bria/fibo-edit-1.5/expand/api
export const FalBriaFiboEdit1p5ExpandRequestSchema = z.object({
  image_url: z.string().describe("The image to expand (file or URL)."),
  canvas_size: z
    .array(z.number().int())
    .min(2)
    .max(2)
    .nullable()
    .optional()
    .describe(
      "The desired size of the final image after the expansion, as [width, height]. Area must be under 25 megapixels. Pairs with 'original_image_location'."
    ),
  aspect_ratio: z
    .enum(["1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9"])
    .nullable()
    .optional()
    .describe(
      "The desired aspect ratio of the final image. Used over 'original_image_size' and 'original_image_location' if provided: the original is centred and the canvas grows around it."
    ),
  original_image_size: z
    .array(z.number().int())
    .min(2)
    .max(2)
    .nullable()
    .optional()
    .describe(
      "The desired size of the original inside the canvas, as [width, height]; it is resized to this before being placed. Ignored if 'aspect_ratio' is provided."
    ),
  original_image_location: z
    .array(z.number().int())
    .min(2)
    .max(2)
    .nullable()
    .optional()
    .describe(
      "Top-left corner of the original within the canvas, as [x, y]. May sit outside the canvas, in which case the original is cropped. Ignored if 'aspect_ratio' is provided."
    ),
  prompt: z
    .string()
    .nullable()
    .optional()
    .describe(
      "What should appear in the expanded area. Omit it and the model is asked only to extend the image, which is usually what you want for a plain canvas change."
    ),
  seed: z
    .number()
    .int()
    .min(0)
    .max(2147483647)
    .nullable()
    .optional()
    .describe(
      "Reuse the seed from a previous response to recreate that result. Omit it for a random one, which is reported in the response either way."
    ),
  negative_prompt: z
    .string()
    .nullable()
    .optional()
    .describe(
      "Not supported by this model, and refused rather than ignored -- see 'prompt'. Present only so a request written against the SDXL expansion endpoint fails loudly here instead of silently losing the field."
    ),
  sync_mode: z
    .boolean()
    .default(false)
    .describe(
      "If true, returns the image directly in the response (increases latency)."
    ),
  retain_original_quality: z
    .boolean()
    .default(true)
    .describe(
      "Keep the original's own pixels at full resolution. Generation happens near one megapixel, so a larger canvas is scaled up afterwards; leave this on and the region the mask protected is not resampled at all. Turn it off for a uniformly soft result, which can hide the seam on a textured background."
    ),
  preserve_alpha: z
    .boolean()
    .default(true)
    .describe(
      "Keep the input's transparency. The model works in RGB, so the alpha channel is not generated -- the original's own is extended outwards by replicating its edges, which is what expanding a cutout means. Turn it off to get a flattened RGB result."
    ),
  return_model_output: z
    .boolean()
    .default(false)
    .describe(
      "Also return the model's own frame, before the original was pasted back and the seam blended. Diagnostic only -- it does not change the returned image. Use it to tell a bad generation apart from a bad composite: a boundary already broken in that frame came from the model, not from post-processing."
    ),
});
export type FalBriaFiboEdit1p5ExpandRequest = z.input<
  typeof FalBriaFiboEdit1p5ExpandRequestSchema
>;
export type FalBriaFiboEdit1p5ExpandRequestInput =
  FalBriaFiboEdit1p5ExpandRequest;
export type FalBriaFiboEdit1p5ExpandParsedRequest = z.output<
  typeof FalBriaFiboEdit1p5ExpandRequestSchema
>;

// Live fal OpenAPI verified 2026-10-15 and unchanged on 2026-10-17. Its
// Input requires nothing: image_url defaults to the example image, Bria's
// own sample photo, which fal then processes and bills. image_url is
// required here instead, so a request without a source image fails
// validation rather than paying for that sample.
export const FalBriaGuidedRemoveBackgroundRequestSchema = z.object({
  image_url: z
    .string()
    .describe(
      "Source image as a public URL, a base64 data URI (data:image/png;base64,...) or raw base64-encoded image bytes."
    ),
  prompt: z
    .string()
    .nullable()
    .optional()
    .describe(
      "Optional. Plain words for how to change the default cutout of the photo's obvious subject: add something ('the person with the mat and the plant'), drop something ('the woman at her desk without the lamp') or narrow it ('only the chair'). Everything kept is the original pixels with a new alpha channel. Leave it empty for the plain cutout of the obvious subject."
    ),
  autocrop: z
    .boolean()
    .default(false)
    .describe("Tighten the output canvas to the kept content."),
  sync_mode: z
    .boolean()
    .default(false)
    .describe(
      "If true, the function waits for the image to be generated and uploaded before returning, so the image is returned directly (base64) instead of via the CDN. Increases latency."
    ),
});
export type FalBriaGuidedRemoveBackgroundRequest = z.input<
  typeof FalBriaGuidedRemoveBackgroundRequestSchema
>;
export type FalBriaGuidedRemoveBackgroundRequestInput =
  FalBriaGuidedRemoveBackgroundRequest;
export type FalBriaGuidedRemoveBackgroundParsedRequest = z.output<
  typeof FalBriaGuidedRemoveBackgroundRequestSchema
>;

// The ImageSize component publishes only 0 < side <= 14142. fal's validator
// is stricter for an explicit size and answers 422 (free, 2026-10-15) unless
// each side is a multiple of 16 and at most 2048 and the aspect ratio is
// between 1:16 and 16:1, as the field description says.
const FalMarigoldV2ImageSizeSchema = z
  .object({
    width: z
      .number()
      .int()
      .gt(0)
      .max(2048)
      .multipleOf(16)
      .default(512)
      .describe("The width of the generated image."),
    height: z
      .number()
      .int()
      .gt(0)
      .max(2048)
      .multipleOf(16)
      .default(512)
      .describe("The height of the generated image."),
  })
  .refine(
    (size) =>
      Math.max(size.width, size.height) / Math.min(size.width, size.height) <=
      16,
    { message: "image_size aspect ratio must be between 1:16 and 16:1" }
  );

// Pinned to the live queue OpenAPI read on 2026-10-15
// (sha256 f29dd92e601effe057892d51be46ec5c097c84cd5060b6f6454ed7f447a1108c). Field order follows x-fal-order-properties.
// Docs: https://fal.ai/models/fal-ai/marigold-v2/api
export const FalMarigoldV2RequestSchema = z.object({
  prediction_type: z
    .enum(["depth", "see-through-depth", "normals", "albedo"])
    .default("depth")
    .describe("Prediction map to generate."),
  image_url: z.string().describe("Input image url."),
  image_size: z
    .union([
      FalMarigoldV2ImageSizeSchema,
      z.enum([
        "square_hd",
        "square",
        "portrait_4_3",
        "portrait_16_9",
        "landscape_4_3",
        "landscape_16_9",
      ]),
    ])
    .nullable()
    .optional()
    .describe(
      "Inference size as an explicit {width, height} object or a preset string (e.g. square_hd, landscape_4_3). Both dimensions must be multiples of 16 and no larger than 2048 pixels on either side, with an aspect ratio between 1:16 and 16:1. Defaults to the input image's dimensions rounded to the nearest multiple of 16."
    ),
  seed: z
    .number()
    .int()
    .nullable()
    .optional()
    .describe(
      "Random seed. Only affects the VAE encoder's latent sampling (the forward pass itself is a single deterministic step); the same seed and image reproduce the same output."
    ),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe("Authorized callers may set false to request relaxed screening."),
});
export type FalMarigoldV2Request = z.input<typeof FalMarigoldV2RequestSchema>;
export type FalMarigoldV2RequestInput = FalMarigoldV2Request;
export type FalMarigoldV2ParsedRequest = z.output<
  typeof FalMarigoldV2RequestSchema
>;

// Mirelo SFX 2.0 text-to-audio.
export const FalMireloAiSfx2p0TextToAudioRequestSchema = z
  .object({
    prompt: z
      .string()
      .min(1)
      .max(2000)
      .describe("What the sound effect should sound like"),
    negative_prompt: z
      .string()
      .max(1000)
      .nullable()
      .optional()
      .describe("Sounds to keep out of the result"),
    duration: z
      .number()
      .min(0.1)
      .max(600)
      .default(30)
      .describe(
        "Seconds of sound to generate, up to the deployment's text-to-SFX maximum"
      ),
    // Upstream permits int64 seeds beyond Zod int()'s safe-integer range.
    seed: z
      .number()
      .refine(Number.isInteger, "Seed must be an integer")
      .min(-1)
      .max(9223372036854776000)
      .nullable()
      .optional()
      .describe("Seed of the first sample; -1 or unset is random"),
    num_samples: z
      .number()
      .int()
      .min(1)
      .max(4)
      .default(2)
      .describe("Number of samples to generate, in one batched forward"),
    upload_audio_format: z
      .enum(["wav", "mp3", "aac", "flac"])
      .default("wav")
      .describe("Audio format of each file"),
    upload_audio_bitrate_kbps: z
      .number()
      .int()
      .min(32)
      .max(320)
      .nullable()
      .optional()
      .describe(
        "Bitrate in kbps for an mp3 or aac upload. mp3 is written at exactly this constant rate, one of 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320. aac takes 32 to 256 as a target the encoder may undershoot on mono or sparse audio. Unset keeps the default: mp3 at LAME V0 VBR, aac at a 256 kbps target. Refused with a lossless upload_audio_format."
      ),
  })
  .refine(
    (p) =>
      p.upload_audio_bitrate_kbps == null ||
      p.upload_audio_format === "mp3" ||
      p.upload_audio_format === "aac",
    {
      path: ["upload_audio_bitrate_kbps"],
      message: "Bitrate is refused for lossless audio formats",
    }
  )
  .refine(
    (p) =>
      p.upload_audio_bitrate_kbps == null ||
      p.upload_audio_format !== "mp3" ||
      [32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320].includes(
        p.upload_audio_bitrate_kbps
      ),
    {
      path: ["upload_audio_bitrate_kbps"],
      message: "mp3 requires a supported constant bitrate",
    }
  )
  .refine(
    (p) =>
      p.upload_audio_bitrate_kbps == null ||
      p.upload_audio_format !== "aac" ||
      p.upload_audio_bitrate_kbps <= 256,
    {
      path: ["upload_audio_bitrate_kbps"],
      message: "aac bitrate must not exceed 256 kbps",
    }
  );
export type FalMireloAiSfx2p0TextToAudioRequest = z.input<
  typeof FalMireloAiSfx2p0TextToAudioRequestSchema
>;
export type FalMireloAiSfx2p0TextToAudioRequestInput =
  FalMireloAiSfx2p0TextToAudioRequest;
export type FalMireloAiSfx2p0TextToAudioParsedRequest = z.output<
  typeof FalMireloAiSfx2p0TextToAudioRequestSchema
>;

// Mirelo SFX 2.0 video-to-audio.
export const FalMireloAiSfx2p0VideoToAudioRequestSchema = z
  .object({
    video_url: z.string().describe("Video URL to add sound to."),
    text_prompt: z
      .string()
      .max(2000)
      .nullable()
      .optional()
      .describe("Optional text prompt guiding generation."),
    negative_prompt: z
      .string()
      .max(1000)
      .nullable()
      .optional()
      .describe(
        "Sounds to keep out of the result, as a short comma-separated list."
      ),
    preserve_speech: z
      .boolean()
      .default(true)
      .describe(
        "Keep the speech in the input's audio and generate the rest of the soundtrack around it. False generates sound effects only and suppresses speech."
      ),
    duration: z
      .number()
      .min(1)
      .max(600)
      .default(10)
      .describe(
        "Seconds of sound to generate, at least 1 s, clamped to the video's length. Over 10 s generates in 10 s windows. A video shorter than 1 s answers 400."
      ),
    num_samples: z
      .number()
      .int()
      .min(1)
      .max(4)
      .default(2)
      .describe("Number of variations to generate."),
    seed: z
      .number()
      .refine(Number.isInteger, "Seed must be an integer")
      .min(-1)
      .max(18446744073709552000)
      .nullable()
      .optional()
      .describe("Seed for generation. -1 or None for random."),
    upload_audio_format: z
      .enum(["wav", "mp3", "aac", "flac"])
      .default("wav")
      .describe("Audio format of each file"),
    upload_audio_bitrate_kbps: z
      .number()
      .int()
      .min(32)
      .max(320)
      .nullable()
      .optional()
      .describe(
        "Bitrate in kbps for an mp3 or aac upload. mp3 is written at exactly this constant rate, one of 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320. aac takes 32 to 256 as a target the encoder may undershoot on mono or sparse audio. Unset keeps the default: mp3 at LAME V0 VBR, aac at a 256 kbps target. Refused with a lossless upload_audio_format."
      ),
  })
  .refine(
    (p) =>
      p.upload_audio_bitrate_kbps == null ||
      p.upload_audio_format === "mp3" ||
      p.upload_audio_format === "aac",
    {
      path: ["upload_audio_bitrate_kbps"],
      message: "Bitrate is refused for lossless audio formats",
    }
  )
  .refine(
    (p) =>
      p.upload_audio_bitrate_kbps == null ||
      p.upload_audio_format !== "mp3" ||
      [32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320].includes(
        p.upload_audio_bitrate_kbps
      ),
    {
      path: ["upload_audio_bitrate_kbps"],
      message: "mp3 requires a supported constant bitrate",
    }
  )
  .refine(
    (p) =>
      p.upload_audio_bitrate_kbps == null ||
      p.upload_audio_format !== "aac" ||
      p.upload_audio_bitrate_kbps <= 256,
    {
      path: ["upload_audio_bitrate_kbps"],
      message: "aac bitrate must not exceed 256 kbps",
    }
  );
export type FalMireloAiSfx2p0VideoToAudioRequest = z.input<
  typeof FalMireloAiSfx2p0VideoToAudioRequestSchema
>;
export type FalMireloAiSfx2p0VideoToAudioRequestInput =
  FalMireloAiSfx2p0VideoToAudioRequest;
export type FalMireloAiSfx2p0VideoToAudioParsedRequest = z.output<
  typeof FalMireloAiSfx2p0VideoToAudioRequestSchema
>;

// Mirelo SFX 2.0 video-to-video.
export const FalMireloAiSfx2p0VideoToVideoRequestSchema = z.object({
  video_url: z.string().describe("Video URL to add sound to."),
  text_prompt: z
    .string()
    .max(2000)
    .nullable()
    .optional()
    .describe("Optional text prompt guiding generation."),
  negative_prompt: z
    .string()
    .max(1000)
    .nullable()
    .optional()
    .describe(
      "Sounds to keep out of the result, as a short comma-separated list."
    ),
  preserve_speech: z
    .boolean()
    .default(true)
    .describe(
      "Keep the speech in the input's audio and generate the rest of the soundtrack around it. False generates sound effects only and suppresses speech."
    ),
  duration: z
    .number()
    .min(1)
    .max(600)
    .default(10)
    .describe(
      "Seconds of sound to generate, at least 1 s, clamped to the video's length. Over 10 s generates in 10 s windows. A video shorter than 1 s answers 400."
    ),
  num_samples: z
    .number()
    .int()
    .min(1)
    .max(4)
    .default(2)
    .describe("Number of variations to generate."),
  seed: z
    .number()
    .refine(Number.isInteger, "Seed must be an integer")
    .min(-1)
    .max(18446744073709552000)
    .nullable()
    .optional()
    .describe("Seed for generation. -1 or None for random."),
});
export type FalMireloAiSfx2p0VideoToVideoRequest = z.input<
  typeof FalMireloAiSfx2p0VideoToVideoRequestSchema
>;
export type FalMireloAiSfx2p0VideoToVideoRequestInput =
  FalMireloAiSfx2p0VideoToVideoRequest;
export type FalMireloAiSfx2p0VideoToVideoParsedRequest = z.output<
  typeof FalMireloAiSfx2p0VideoToVideoRequestSchema
>;

// Mureka lyrics generation.
export const FalMurekaApiGenerateLyricsRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .describe("Topic, theme, or title to use when writing the lyrics."),
});
export type FalMurekaApiGenerateLyricsRequest = z.input<
  typeof FalMurekaApiGenerateLyricsRequestSchema
>;
export type FalMurekaApiGenerateLyricsRequestInput =
  FalMurekaApiGenerateLyricsRequest;
export type FalMurekaApiGenerateLyricsParsedRequest = z.output<
  typeof FalMurekaApiGenerateLyricsRequestSchema
>;

// Mureka ships new model ids on its own cadence, so the Mureka model enums
// are unioned with an alias instead of a bare `.or(z.string())`, which would
// accept typos. The alias matches Mureka's id grammar: `mureka-` followed by
// a numeric version with an optional dotted minor (mureka-8, mureka-9.5) or
// an o-series id (mureka-o1). Anything else must be added to an enum.
const FalMurekaModelAliasSchema = z
  .string()
  .regex(
    /^mureka-(?:o\d+|\d+(?:\.\d+)?)$/,
    "Expected a listed model or a versioned Mureka alias (e.g. mureka-10)"
  );

// Mureka instrumental generation. output_format and enable_safety_checker
// re-read from the live queue OpenAPI on 2026-12-11
// (sha256 f6fce2d02e1f890305e88c96928a817643d2d1bcfb37b93e759b961d814ebe06);
// num_outputs re-read on 2026-12-23 (matches the 2026-12-21 survey copy).
// Docs: https://fal.ai/models/mureka/api/generate/instrumental/api
export const FalMurekaApiGenerateInstrumentalRequestSchema = z
  .object({
    model: z
      .enum(["mureka-7.6", "mureka-8", "mureka-9", "mureka-9.5"])
      .or(FalMurekaModelAliasSchema)
      .default("mureka-9.5")
      .describe("Model used to generate the instrumental."),
    prompt: z
      .string()
      .min(1)
      .max(1024)
      .nullable()
      .optional()
      .describe(
        "Description of the desired instrumental. Provide exactly one of prompt or instrumental_id."
      ),
    instrumental_id: z
      .string()
      .min(1)
      .nullable()
      .optional()
      .describe(
        "Instrumental ID returned by /files/upload with purpose='instrumental'. Provide exactly one of instrumental_id or prompt."
      ),
    num_outputs: z
      .number()
      .int()
      .min(1)
      .max(3)
      .default(1)
      .describe(
        "Number of instrumentals to generate. Each is billed separately."
      ),
    output_format: z
      .enum(["mp3", "wav", "flac"])
      .default("mp3")
      .describe(
        "Audio format of the returned file. mp3 is compressed; wav and flac are lossless and much larger."
      ),
    enable_safety_checker: z
      .boolean()
      .default(true)
      .describe(
        "Authorized callers may set false to request relaxed screening."
      ),
  })
  .refine((p) => (p.prompt != null) !== (p.instrumental_id != null), {
    path: ["prompt"],
    message: "Provide exactly one of prompt or instrumental_id.",
  });
export type FalMurekaApiGenerateInstrumentalRequest = z.input<
  typeof FalMurekaApiGenerateInstrumentalRequestSchema
>;
export type FalMurekaApiGenerateInstrumentalRequestInput =
  FalMurekaApiGenerateInstrumentalRequest;
export type FalMurekaApiGenerateInstrumentalParsedRequest = z.output<
  typeof FalMurekaApiGenerateInstrumentalRequestSchema
>;

// Mureka song generation. output_format, enable_safety_checker and duration
// re-read from the live queue OpenAPI on 2026-12-11
// (sha256 7051040d90849766a6403de8e8573537ac13cf4d22002621dd74d7286748d7d5);
// num_outputs re-read on 2026-12-23 (matches the 2026-12-21 survey copy).
// The duration's mureka-9.5-only rule is prose upstream, so it stays in the
// description rather than a refinement.
// Docs: https://fal.ai/models/mureka/api/generate/song/api
export const FalMurekaApiGenerateSongRequestSchema = z
  .object({
    model: z
      .enum(["mureka-7.6", "mureka-o2", "mureka-8", "mureka-9", "mureka-9.5"])
      .or(FalMurekaModelAliasSchema)
      .default("mureka-9.5")
      .describe("The model to use for song generation."),
    lyrics: z
      .string()
      .min(1)
      .max(5000)
      .nullable()
      .optional()
      .describe(
        "Lyrics to sing, up to 5,000 characters. Provide this for lyrics-to-song generation; otherwise provide prompt for prompt-to-song generation."
      ),
    styles: z
      .array(
        z.enum([
          "pop",
          "rock",
          "jazz",
          "r&b",
          "edm",
          "ambient",
          "folk",
          "latin",
          "k-pop",
          "j-pop",
          "house",
          "gospel",
          "lo-fi",
        ])
      )
      .min(1)
      .nullable()
      .optional()
      .describe(
        "One or more musical genres for prompt-to-song generation. This cannot be used when lyrics is provided."
      ),
    prompt: z
      .string()
      .min(1)
      .max(2000)
      .nullable()
      .optional()
      .describe(
        "Describe the desired song, mood, instrumentation, and vocals. Required when lyrics is omitted; with lyrics, it acts as a music-style control."
      ),
    gender: z
      .enum(["female", "male"])
      .nullable()
      .optional()
      .describe(
        "Preferred vocal gender for lyrics-to-song generation. An uploaded or cloned voice takes precedence."
      ),
    reference_id: z
      .string()
      .min(1)
      .nullable()
      .optional()
      .describe(
        "Reference-music ID returned by /files/upload with purpose='reference'."
      ),
    vocal_id: z
      .string()
      .min(1)
      .nullable()
      .optional()
      .describe("Voice ID returned by /voice/clone."),
    melody_id: z
      .string()
      .min(1)
      .nullable()
      .optional()
      .describe(
        "Melody ID returned by /files/upload with purpose='melody'. This cannot be combined with prompt, reference_id, or vocal_id."
      ),
    num_outputs: z
      .number()
      .int()
      .min(1)
      .max(3)
      .default(1)
      .describe("Number of songs to generate. Each song is billed separately."),
    output_format: z
      .enum(["mp3", "wav", "flac"])
      .default("mp3")
      .describe(
        "Audio format of the returned file. mp3 is compressed; wav and flac are lossless and much larger."
      ),
    enable_safety_checker: z
      .boolean()
      .default(true)
      .describe(
        "Authorized callers may set false to request relaxed screening."
      ),
    duration: z
      .number()
      .int()
      .min(120)
      .max(300)
      .nullable()
      .optional()
      .describe(
        "Target song duration in seconds. Supported only by model 9.5. If omitted, the model determines the duration automatically. The length of the lyrics also affects the target duration."
      ),
  })
  .refine((p) => p.lyrics != null || p.prompt != null, {
    path: ["prompt"],
    message: "Prompt is required when lyrics is omitted.",
  })
  .refine((p) => p.lyrics == null || p.styles == null, {
    path: ["styles"],
    message: "Styles cannot be used when lyrics is provided.",
  })
  .refine(
    (p) =>
      p.melody_id == null ||
      (p.prompt == null && p.reference_id == null && p.vocal_id == null),
    {
      path: ["melody_id"],
      message:
        "Melody ID cannot be combined with prompt, reference_id, or vocal_id.",
    }
  );
export type FalMurekaApiGenerateSongRequest = z.input<
  typeof FalMurekaApiGenerateSongRequestSchema
>;
export type FalMurekaApiGenerateSongRequestInput =
  FalMurekaApiGenerateSongRequest;
export type FalMurekaApiGenerateSongParsedRequest = z.output<
  typeof FalMurekaApiGenerateSongRequestSchema
>;

// Live OpenAPI checked twice on 2026-10-15; no safety-checker input.
export const FalMurekaApiGeneratePodcastRequestSchema = z.object({
  conversations: z
    .array(
      z.object({
        text: z
          .string()
          .min(1)
          .max(400)
          .describe(
            "Text spoken in this conversation turn, up to 400 characters."
          ),
        voice: z
          .enum(["Ethan", "Victoria", "Jake", "Luna", "Emma"])
          .describe("Built-in voice used for this conversation turn."),
      })
    )
    .min(1)
    .max(10)
    .describe("Ordered conversation turns used to generate the podcast audio."),
});
export type FalMurekaApiGeneratePodcastRequest = z.input<
  typeof FalMurekaApiGeneratePodcastRequestSchema
>;
export type FalMurekaApiGeneratePodcastRequestInput =
  FalMurekaApiGeneratePodcastRequest;
export type FalMurekaApiGeneratePodcastParsedRequest = z.output<
  typeof FalMurekaApiGeneratePodcastRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-12-09
// (sha256 591aeb2eb48a882643c31725a1f63eace46a9fa9bc0bfc9295beab616232f7a4). Field order follows x-fal-order-properties.
// Docs: https://fal.ai/models/google/nano-banana-3/api
export const FalNanoBanana3TextToImageRequestSchema = z
  .object({
    prompt: z
      .string()
      .min(3)
      .max(50000)
      .describe("The text prompt to generate an image from."),
    num_images: z
      .number()
      .int()
      .min(1)
      .max(4)
      .default(1)
      .describe("The number of images to generate."),
    seed: z
      .number()
      .int()
      .nullable()
      .optional()
      .describe("The seed for the random number generator."),
    aspect_ratio: z
      .enum([
        "auto",
        "21:9",
        "16:9",
        "3:2",
        "4:3",
        "5:4",
        "1:1",
        "4:5",
        "3:4",
        "2:3",
        "9:16",
        "4:1",
        "1:4",
        "8:1",
        "1:8",
      ])
      .nullable()
      .default("auto")
      .describe(
        'The aspect ratio of the generated image. Supports extreme ratios: 4:1, 1:4, 8:1, 1:8. Use "auto" to let the model decide based on the prompt.'
      ),
    output_format: z
      .enum(["jpeg", "png", "webp"])
      .default("png")
      .describe("The format of the generated image."),
    safety_tolerance: z
      .enum(["1", "2", "3", "4", "5", "6"])
      .default("4")
      .describe(
        "The safety tolerance level for content moderation. 1 is the most strict (blocks most content), 6 is the least strict."
      ),
    sync_mode: z
      .boolean()
      .default(false)
      .describe(
        "If true, the media will be returned as a data URI and the output data won't be available in the request history."
      ),
    system_prompt: z
      .string()
      .max(50000)
      .default("")
      .describe(
        "Optional system instruction that steers the model's persona and output style across the request. Leave blank to omit."
      ),
    resolution: z
      .enum(["1K", "2K", "4K", "8K"])
      .default("1K")
      .describe("The resolution of the image to generate."),
    background: z
      .enum(["auto", "transparent", "opaque"])
      .default("auto")
      .describe(
        "Background transparency mode (`auto`, `transparent`, or `opaque`). `transparent` requires `output_format='png'` and produces a true RGBA PNG."
      ),
    limit_generations: z
      .boolean()
      .default(true)
      .describe(
        "Experimental: limit each round of prompting to one generation. When true, instructions in the prompt about the number of images are disregarded and intermediate images are ignored. This may affect generation quality."
      ),
    enable_web_search: z
      .boolean()
      .default(false)
      .describe(
        "Let the model use the latest information from the web to generate the image."
      ),
    enable_image_search: z
      .boolean()
      .default(false)
      .describe(
        "Enable Google Image Search grounding alongside or instead of web search."
      ),
    thinking_level: z
      .enum(["minimal", "medium", "high"])
      .nullable()
      .default("medium")
      .describe(
        "How much the model reasons before generating. Higher levels can improve complex compositions."
      ),
  })
  .refine((p) => p.background !== "transparent" || p.output_format === "png", {
    path: ["output_format"],
    message: "Transparent backgrounds require PNG output.",
  });
export type FalNanoBanana3TextToImageRequest = z.input<
  typeof FalNanoBanana3TextToImageRequestSchema
>;
export type FalNanoBanana3TextToImageRequestInput =
  FalNanoBanana3TextToImageRequest;
export type FalNanoBanana3TextToImageParsedRequest = z.output<
  typeof FalNanoBanana3TextToImageRequestSchema
>;

// The ImageSize component publishes only 0 < side <= 14142 (default 512).
// NanoBanana3EditInput.image_size adds x-fal area and aspect-ratio bounds
// (262144..4194304 pixels, 1:8..8:1), matching the field description.
const FalNanoBanana3EditImageSizeSchema = z
  .object({
    width: z
      .number()
      .int()
      .gt(0)
      .max(14142)
      .default(512)
      .describe("The width of the generated image."),
    height: z
      .number()
      .int()
      .gt(0)
      .max(14142)
      .default(512)
      .describe("The height of the generated image."),
  })
  .refine(
    ({ width, height }) => {
      const area = width * height;
      return (
        area >= 262144 &&
        area <= 4194304 &&
        width <= 8 * height &&
        height <= 8 * width
      );
    },
    {
      message:
        "image_size must have total area between 262144 (512x512) and 4194304 (2048x2048) pixels and aspect ratio between 1:8 and 8:1.",
    }
  );

// Pinned to the live queue OpenAPI read on 2026-12-09
// (sha256 598bab0c493171e710f28a7de9bd8839ac19936f4ccd02bb971f3c92476e715e)
// and updated with image_size from the 2026-12-23 re-read
// (sha256 f9630b83c28aacd797fe1325acde55a07156ea959fa641c650822d3dc8d80904).
// Field order follows x-fal-order-properties. Free 422 probes on 2026-12-09
// confirmed the prompt, num_images, resolution and background validators. The
// four refinements below restate documented rules (including image_size/mask_url
// mutual exclusion) that are documented rather than probe-confirmed.
// Docs: https://fal.ai/models/google/nano-banana-3/edit/api
export const FalNanoBanana3EditRequestSchema = z
  .object({
    prompt: z
      .string()
      .min(3)
      .max(50000)
      .describe("The prompt for image editing."),
    num_images: z
      .number()
      .int()
      .min(1)
      .max(4)
      .default(1)
      .describe("The number of images to generate."),
    seed: z
      .number()
      .int()
      .nullable()
      .optional()
      .describe("The seed for the random number generator."),
    aspect_ratio: z
      .enum([
        "auto",
        "21:9",
        "16:9",
        "3:2",
        "4:3",
        "5:4",
        "1:1",
        "4:5",
        "3:4",
        "2:3",
        "9:16",
        "4:1",
        "1:4",
        "8:1",
        "1:8",
      ])
      .nullable()
      .default("auto")
      .describe(
        "The aspect ratio of the generated image. Supports extreme ratios: 4:1, 1:4, 8:1, 1:8."
      ),
    output_format: z
      .enum(["jpeg", "png", "webp"])
      .default("png")
      .describe("The format of the generated image."),
    safety_tolerance: z
      .enum(["1", "2", "3", "4", "5", "6"])
      .default("4")
      .describe(
        "The safety tolerance level for content moderation. 1 is the most strict (blocks most content), 6 is the least strict."
      ),
    sync_mode: z
      .boolean()
      .default(false)
      .describe(
        "If true, the media will be returned as a data URI and the output data won't be available in the request history."
      ),
    image_urls: z
      .array(z.string())
      .optional()
      .describe(
        "The image URLs to edit. Optional when video_url or pdf_url is provided. When mask_url is provided, image_urls[0] is the base image."
      ),
    system_prompt: z
      .string()
      .max(50000)
      .default("")
      .describe(
        "Optional system instruction that steers the model's persona and output style across the request. Leave blank to omit."
      ),
    resolution: z
      .enum(["1K", "2K", "4K", "8K"])
      .default("1K")
      .describe(
        "The resolution of the image to generate. Tiers are by pixel area, so 8K at 16:9 is 10880x6120."
      ),
    image_size: z
      .union([
        FalNanoBanana3EditImageSizeSchema,
        z.enum([
          "square_hd",
          "square",
          "portrait_4_3",
          "portrait_16_9",
          "landscape_4_3",
          "landscape_16_9",
        ]),
      ])
      .nullable()
      .optional()
      .describe(
        "Exact output size in pixels, as a width and height or a preset name. Overrides resolution and aspect_ratio. The total area must be between 512x512 and 2048x2048 pixels and the aspect ratio between 1:8 and 8:1. Cannot be combined with mask_url, because masked edits always keep the dimensions of the base image."
      ),
    mask_url: z
      .string()
      .nullable()
      .optional()
      .describe(
        "Optional lossless binary PNG mask matching the EXIF-oriented dimensions of image_urls[0]. White pixels (>127) are editable; black pixels (<=127) are preserved."
      ),
    video_url: z
      .string()
      .nullable()
      .optional()
      .describe(
        "Optional video context: an http(s)/data URL (max 15MB) or a YouTube URL."
      ),
    pdf_url: z
      .string()
      .nullable()
      .optional()
      .describe("Optional PDF context: an http(s)/data URL (max 15MB)."),
    limit_generations: z
      .boolean()
      .default(true)
      .describe(
        "Experimental: limit each round of prompting to one generation. When true, instructions in the prompt about the number of images are disregarded and intermediate images are ignored. This may affect generation quality."
      ),
    enable_web_search: z
      .boolean()
      .default(false)
      .describe(
        "Let the model use the latest information from the web to generate the image."
      ),
    enable_image_search: z
      .boolean()
      .default(false)
      .describe(
        "Enable Google Image Search grounding alongside or instead of web search."
      ),
    background: z
      .enum(["auto", "transparent", "opaque"])
      .default("auto")
      .describe(
        "Background transparency mode (`auto`, `transparent`, or `opaque`). `transparent` requires `output_format='png'` and produces a true RGBA PNG."
      ),
    thinking_level: z
      .enum(["minimal", "medium", "high"])
      .nullable()
      .default("medium")
      .describe(
        "How much the model reasons before generating. Higher levels can improve complex compositions and use more thinking tokens."
      ),
  })
  .refine(
    (value) =>
      Boolean(value.image_urls?.length || value.video_url || value.pdf_url),
    {
      message: "Provide image_urls, video_url, or pdf_url.",
      path: ["image_urls"],
    }
  )
  .refine((value) => !value.mask_url || Boolean(value.image_urls?.length), {
    message: "mask_url needs image_urls: image_urls[0] is the base image.",
    path: ["mask_url"],
  })
  .refine((value) => !(value.mask_url && value.image_size != null), {
    message:
      "image_size cannot be combined with mask_url: masked edits keep the dimensions of the base image.",
    path: ["image_size"],
  })
  .refine(
    (value) =>
      value.background !== "transparent" || value.output_format === "png",
    {
      path: ["output_format"],
      message: "Transparent backgrounds require PNG output.",
    }
  );
export type FalNanoBanana3EditRequest = z.input<
  typeof FalNanoBanana3EditRequestSchema
>;
export type FalNanoBanana3EditRequestInput = FalNanoBanana3EditRequest;
export type FalNanoBanana3EditParsedRequest = z.output<
  typeof FalNanoBanana3EditRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-12-09
// (sha256 01c8221baf10abec14e380aef964f7a6e992304ca0eea2f4e97863860e2cea8c). Field order follows x-fal-order-properties.
// Free 422 pairing probes the same day confirmed every bound below: 0 and 15
// image_urls, a missing image_urls, resolution "1K" and safety_tolerance "7"
// were refused, and 14 image_urls passed. Upsampling takes no prompt or
// thinking level; "8K requires at least a 2K-tier input image" depends on the
// input's pixels, which no local check can read.
// Docs: https://fal.ai/models/google/nano-banana-3/upsample/api
export const FalNanoBanana3UpsampleRequestSchema = z.object({
  image_urls: z
    .array(z.string())
    .min(1)
    .max(14)
    .describe(
      "1 to 14 input images to upscale while preserving composition and aspect ratio."
    ),
  resolution: z
    .enum(["2K", "4K", "8K"])
    .default("2K")
    .describe(
      "Target upscale resolution tier (`2K`, `4K`, or `8K`). `8K` requires at least a `2K`-tier input image."
    ),
  output_format: z
    .enum(["jpeg", "png", "webp"])
    .default("png")
    .describe("The format of the upscaled output images."),
  sync_mode: z
    .boolean()
    .default(false)
    .describe(
      "If `True`, return data URIs directly instead of uploading to CDN."
    ),
  safety_tolerance: z
    .enum(["1", "2", "3", "4", "5", "6"])
    .default("4")
    .describe("The safety tolerance level for the upsampling request."),
});
export type FalNanoBanana3UpsampleRequest = z.input<
  typeof FalNanoBanana3UpsampleRequestSchema
>;
export type FalNanoBanana3UpsampleRequestInput = FalNanoBanana3UpsampleRequest;
export type FalNanoBanana3UpsampleParsedRequest = z.output<
  typeof FalNanoBanana3UpsampleRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-12-09
// (sha256 cc40279228b10fed51e895d6817d791618d69d2b07be3ca9aa17de1da45ce622). Field order follows x-fal-order-properties.
// Free 422 pairing probes the same day confirmed the field bounds below: a
// missing image_url, 11 objects, objects as a string, placement "middle" or
// null, aspect_ratio "2:1", thinking_level "max", safety_tolerance "7" and a
// 50001-character prompt were refused; 10 objects, an empty objects list and a
// 50000-character prompt passed. The refinement restates the documented rule
// that prompt is required when both objects and marked_image_url are omitted;
// fal's field validation did not report it, so it is documented, not
// probe-confirmed.
// Docs: https://fal.ai/models/google/nano-banana-3/segment/api
export const FalNanoBanana3SegmentRequestSchema = z
  .object({
    image_url: z
      .string()
      .describe("Clean input image URL to segment objects from."),
    objects: z
      .array(z.string())
      .max(10)
      .optional()
      .describe(
        "One or more target object descriptions to extract onto transparent RGBA PNGs (in order)."
      ),
    marked_image_url: z
      .string()
      .nullable()
      .optional()
      .describe(
        "Optional copy of `image_url` with bold visual markup (e.g. red box, circle, or arrow) around the target object to disambiguate crowded scenes."
      ),
    prompt: z
      .string()
      .max(50000)
      .default("")
      .describe(
        "Optional custom segmentation instructions. Required if both `objects` and `marked_image_url` are omitted."
      ),
    placement: z
      .enum(["original", "centered"])
      .default("original")
      .describe(
        "Placement of the extracted cutout: `original` preserves canvas coordinates for recompositing; `centered` centers the cutout with even transparent margins."
      ),
    aspect_ratio: z
      .enum([
        "auto",
        "21:9",
        "16:9",
        "3:2",
        "4:3",
        "5:4",
        "1:1",
        "4:5",
        "3:4",
        "2:3",
        "9:16",
        "4:1",
        "1:4",
        "8:1",
        "1:8",
      ])
      .nullable()
      .default("auto")
      .describe("Output aspect ratio."),
    resolution: z
      .enum(["1K", "2K", "4K", "8K"])
      .default("2K")
      .describe(
        "The resolution of the image to generate. Tiers are by pixel area, so 8K at 16:9 is 10880x6120. An 8K image in the default `png` output format is about 100 MB; `jpeg` is roughly half that and returns sooner. Google notes that 4K and 8K at the `high` thinking level can take several minutes."
      ),
    thinking_level: z
      .enum(["minimal", "medium", "high"])
      .nullable()
      .default("medium")
      .describe(
        "Reasoning depth. Use `high` when extracting multiple objects in one call."
      ),
    seed: z
      .number()
      .int()
      .nullable()
      .optional()
      .describe("Optional random seed for reproducibility."),
    sync_mode: z
      .boolean()
      .default(false)
      .describe(
        "If `True`, return data URIs directly instead of uploading to CDN."
      ),
    safety_tolerance: z
      .enum(["1", "2", "3", "4", "5", "6"])
      .default("4")
      .describe("The safety tolerance level for the request."),
  })
  .refine(
    (value) =>
      Boolean(value.objects?.length || value.marked_image_url || value.prompt),
    {
      message:
        "Provide objects, marked_image_url, or prompt: prompt is required when both objects and marked_image_url are omitted.",
      path: ["prompt"],
    }
  );
export type FalNanoBanana3SegmentRequest = z.input<
  typeof FalNanoBanana3SegmentRequestSchema
>;
export type FalNanoBanana3SegmentRequestInput = FalNanoBanana3SegmentRequest;
export type FalNanoBanana3SegmentParsedRequest = z.output<
  typeof FalNanoBanana3SegmentRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-12-09
// (sha256 612dc144f81f6099b50b4e60ce87d4cc8ca157954d2d5e69ba42e9afde84b4e6). Field order follows x-fal-order-properties.
// Free 422 pairing probes the same day confirmed the field bounds below: a
// missing image_url, num_layers 2, 7, 3.5 or null, layers of 0, 2 or 7 items
// or a bare string, a 50001-character or null prompt, aspect_ratio "2:1",
// thinking_level "max", safety_tolerance "7" and seed 1.5 were refused;
// num_layers 3 and 6, layers of 3 or 6 items or null, a 50000-character
// prompt, a null aspect_ratio, thinking_level or seed, and layers of 3 items
// beside num_layers 5 passed; an unknown output_format was ignored.
// Docs: https://fal.ai/models/google/nano-banana-3/layer-decomposition/api
export const FalNanoBanana3LayerDecompositionRequestSchema = z.object({
  image_url: z
    .string()
    .describe(
      "Input image URL to decompose into 3 to 6 full-canvas registered PNG layers."
    ),
  layers: z
    .array(z.string())
    .min(3)
    .max(6)
    .nullable()
    .optional()
    .describe(
      "Optional ordered layer descriptions (3 to 6 items), starting with Layer 0 (the clean inpainted background) followed by each transparent foreground layer. Overrides `num_layers` when provided."
    ),
  num_layers: z
    .number()
    .int()
    .min(3)
    .max(6)
    .default(4)
    .describe(
      "Number of layers to decompose the image into (3 to 6) when `layers` descriptions are not explicitly specified."
    ),
  prompt: z
    .string()
    .max(50000)
    .default("")
    .describe(
      "Optional extra decomposition instructions (e.g. omitting text from foreground layers)."
    ),
  aspect_ratio: z
    .enum([
      "auto",
      "21:9",
      "16:9",
      "3:2",
      "4:3",
      "5:4",
      "1:1",
      "4:5",
      "3:4",
      "2:3",
      "9:16",
      "4:1",
      "1:4",
      "8:1",
      "1:8",
    ])
    .nullable()
    .default("auto")
    .describe(
      "Output aspect ratio. Match the source image's aspect ratio to prevent spatial drift."
    ),
  resolution: z
    .enum(["1K", "2K", "4K", "8K"])
    .default("2K")
    .describe(
      "The resolution of the image to generate. Tiers are by pixel area, so 8K at 16:9 is 10880x6120. An 8K image in the default `png` output format is about 100 MB; `jpeg` is roughly half that and returns sooner. Google notes that 4K and 8K at the `high` thinking level can take several minutes."
    ),
  thinking_level: z
    .enum(["minimal", "medium", "high"])
    .nullable()
    .default("high")
    .describe(
      "Reasoning depth. `high` is recommended for tight spatial registration across layers."
    ),
  seed: z
    .number()
    .int()
    .nullable()
    .optional()
    .describe("Optional random seed for reproducibility."),
  sync_mode: z
    .boolean()
    .default(false)
    .describe(
      "If `True`, return data URIs directly instead of uploading to CDN."
    ),
  safety_tolerance: z
    .enum(["1", "2", "3", "4", "5", "6"])
    .default("4")
    .describe("The safety tolerance level for the request."),
});
export type FalNanoBanana3LayerDecompositionRequest = z.input<
  typeof FalNanoBanana3LayerDecompositionRequestSchema
>;
export type FalNanoBanana3LayerDecompositionRequestInput =
  FalNanoBanana3LayerDecompositionRequest;
export type FalNanoBanana3LayerDecompositionParsedRequest = z.output<
  typeof FalNanoBanana3LayerDecompositionRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-12-09
// (sha256 3d651646555bda5405dbb9be79d7654ca16e0b515e779bd0488668523918a1d5). Field order follows x-fal-order-properties.
// Free 422 pairing probes the same day confirmed the field bounds below: a
// missing, 2-character, 50001-character or null prompt, a 50001-character or
// null system_prompt, 15 image_urls, null or a bare string for image_urls, a
// non-string image_urls item, aspect_ratio "2:1", resolution null,
// thinking_level "max", seed 1.5, sync_mode "maybe" and safety_tolerance "7"
// or the number 4 were refused; a 3- or 50000-character prompt, a
// 50000-character system_prompt, 0 or 14 image_urls, resolution "8K",
// safety_tolerance "6", and a null aspect_ratio, thinking_level or seed
// passed; unknown output_format and background fields were ignored.
// Docs: https://fal.ai/models/google/nano-banana-3/svg-layering/api
export const FalNanoBanana3SvgLayeringRequestSchema = z.object({
  prompt: z
    .string()
    .min(3)
    .max(50000)
    .describe(
      "The text prompt describing the layered SVG graphic to generate."
    ),
  system_prompt: z
    .string()
    .max(50000)
    .default("")
    .describe(
      "Optional system instruction that steers the model's persona and output style."
    ),
  image_urls: z
    .array(z.string())
    .max(14)
    .optional()
    .describe(
      "Optional reference image URLs (up to 14) to guide SVG generation."
    ),
  aspect_ratio: z
    .enum([
      "auto",
      "21:9",
      "16:9",
      "3:2",
      "4:3",
      "5:4",
      "1:1",
      "4:5",
      "3:4",
      "2:3",
      "9:16",
      "4:1",
      "1:4",
      "8:1",
      "1:8",
    ])
    .nullable()
    .default("auto")
    .describe("The aspect ratio of the generated layered SVG and preview."),
  resolution: z
    .enum(["1K", "2K", "4K", "8K"])
    .default("1K")
    .describe(
      "The resolution of the image to generate. Tiers are by pixel area, so 8K at 16:9 is 10880x6120. An 8K image in the default `png` output format is about 100 MB; `jpeg` is roughly half that and returns sooner. Google notes that 4K and 8K at the `high` thinking level can take several minutes."
    ),
  thinking_level: z
    .enum(["minimal", "medium", "high"])
    .nullable()
    .default("medium")
    .describe("How much the model reasons before generating the layered SVG."),
  seed: z
    .number()
    .int()
    .nullable()
    .optional()
    .describe("Optional random seed for reproducibility."),
  sync_mode: z
    .boolean()
    .default(false)
    .describe(
      "If `True`, return data URIs directly instead of uploading to CDN."
    ),
  safety_tolerance: z
    .enum(["1", "2", "3", "4", "5", "6"])
    .default("4")
    .describe("The safety tolerance level for the generation."),
});
export type FalNanoBanana3SvgLayeringRequest = z.input<
  typeof FalNanoBanana3SvgLayeringRequestSchema
>;
export type FalNanoBanana3SvgLayeringRequestInput =
  FalNanoBanana3SvgLayeringRequest;
export type FalNanoBanana3SvgLayeringParsedRequest = z.output<
  typeof FalNanoBanana3SvgLayeringRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-12-09
// (sha256 7cbfe8cfc53d77fd2630e893647e661fd72e635aa2a7656a87bcf51e57c5bd6c). Field order follows x-fal-order-properties.
// Free 422 pairing probes the same day confirmed the field bounds below: a
// missing or null image_url, a missing or null task, task "depth", a
// 5001-character or null target, a 50001-character or null prompt,
// aspect_ratio "2:1", resolution null, thinking_level "max", seed 1.5,
// sync_mode "maybe" and safety_tolerance "7" or the number 4 were refused;
// all three tasks, a 5000-character target, a 50000-character prompt,
// resolution "8K", safety_tolerance "6", and a null aspect_ratio,
// thinking_level or seed passed; unknown output_format and background fields
// were ignored. fal also refused an image_url without an http(s) or data:
// scheme, as it does for every fal image input.
// Docs: https://fal.ai/models/google/nano-banana-3/dense-perception/api
export const FalNanoBanana3DensePerceptionRequestSchema = z.object({
  image_url: z
    .string()
    .describe(
      "Input image URL to analyze into a pixel-aligned lossless PNG perception map."
    ),
  task: z
    .enum(["instance_segmentation", "metric_depth", "surface_normals"])
    .describe(
      "Dense visual perception task: `instance_segmentation` (flat-color masks), `metric_depth` (rainbow gradient 0m->inf), or `surface_normals` (camera-space RGB normal map)."
    ),
  target: z
    .string()
    .max(5000)
    .default("")
    .describe(
      "Target object category for `instance_segmentation` (e.g. `corn kernel`, `car`, `person`)."
    ),
  prompt: z
    .string()
    .max(50000)
    .default("")
    .describe(
      "Optional natural-language steering instruction (e.g. treating glass as opaque vs transparent for `metric_depth`, or ignoring paper creases for `surface_normals`)."
    ),
  aspect_ratio: z
    .enum([
      "auto",
      "21:9",
      "16:9",
      "3:2",
      "4:3",
      "5:4",
      "1:1",
      "4:5",
      "3:4",
      "2:3",
      "9:16",
      "4:1",
      "1:4",
      "8:1",
      "1:8",
    ])
    .nullable()
    .default("auto")
    .describe("Output aspect ratio."),
  resolution: z
    .enum(["1K", "2K", "4K", "8K"])
    .default("2K")
    .describe(
      "The resolution of the image to generate. Tiers are by pixel area, so 8K at 16:9 is 10880x6120. An 8K image in the default `png` output format is about 100 MB; `jpeg` is roughly half that and returns sooner. Google notes that 4K and 8K at the `high` thinking level can take several minutes."
    ),
  thinking_level: z
    .enum(["minimal", "medium", "high"])
    .nullable()
    .default("high")
    .describe(
      "Reasoning depth. `high` is recommended for dense visual perception."
    ),
  seed: z
    .number()
    .int()
    .nullable()
    .optional()
    .describe("Optional random seed for reproducibility."),
  sync_mode: z
    .boolean()
    .default(false)
    .describe(
      "If `True`, return data URIs directly instead of uploading to CDN."
    ),
  safety_tolerance: z
    .enum(["1", "2", "3", "4", "5", "6"])
    .default("4")
    .describe("The safety tolerance level for the request."),
});
export type FalNanoBanana3DensePerceptionRequest = z.input<
  typeof FalNanoBanana3DensePerceptionRequestSchema
>;
export type FalNanoBanana3DensePerceptionRequestInput =
  FalNanoBanana3DensePerceptionRequest;
export type FalNanoBanana3DensePerceptionParsedRequest = z.output<
  typeof FalNanoBanana3DensePerceptionRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-12-09
// (sha256 fb08675d352177abec95f4c9058b432568f9dcf654e91a106bda43d305af1ecb). Field order follows x-fal-order-properties.
// Free 422 pairing probes the same day confirmed the field bounds below: a
// missing or null prompt, a 2- or 50001-character prompt, a missing or null
// video_url, num_images 0, 5, 1.5 or null, seed 1.5, aspect_ratio "2:1",
// output_format "gif" or null, sync_mode "maybe", 15 or null image_urls, a
// 50001-character or null system_prompt, resolution null, limit_generations
// "maybe" or null, enable_web_search "maybe" and thinking_level "max" were
// refused; a 3- and a 50000-character prompt, num_images 4, 14 or no
// image_urls, a 50000-character system_prompt, resolution "8K",
// safety_tolerance "6", and a null seed, aspect_ratio or thinking_level
// passed; unknown background and enable_image_search fields were ignored.
// fal also refused a video_url without an http(s) or data: scheme, and it
// coerced the number 4 for safety_tolerance; the schema keeps the OpenAPI's
// string enum. The 15 MB video cap is a property of the file, which no local
// check can read.
// Docs: https://fal.ai/models/google/nano-banana-3/video-to-image/api
export const FalNanoBanana3VideoToImageRequestSchema = z.object({
  prompt: z
    .string()
    .min(3)
    .max(50000)
    .describe(
      "The prompt describing the image to generate from the video context."
    ),
  num_images: z
    .number()
    .int()
    .min(1)
    .max(4)
    .default(1)
    .describe("The number of images to generate."),
  seed: z
    .number()
    .int()
    .nullable()
    .optional()
    .describe("The seed for the random number generator."),
  aspect_ratio: z
    .enum([
      "auto",
      "21:9",
      "16:9",
      "3:2",
      "4:3",
      "5:4",
      "1:1",
      "4:5",
      "3:4",
      "2:3",
      "9:16",
      "4:1",
      "1:4",
      "8:1",
      "1:8",
    ])
    .nullable()
    .default("auto")
    .describe(
      "The aspect ratio of the generated image. Supports extreme ratios: 4:1, 1:4, 8:1, 1:8."
    ),
  output_format: z
    .enum(["jpeg", "png", "webp"])
    .default("png")
    .describe("The format of the generated image."),
  safety_tolerance: z
    .enum(["1", "2", "3", "4", "5", "6"])
    .default("4")
    .describe(
      "The safety tolerance level for content moderation. 1 is the most strict (blocks most content), 6 is the least strict."
    ),
  sync_mode: z
    .boolean()
    .default(false)
    .describe(
      "If true, the media will be returned as a data URI and the output data won't be available in the request history."
    ),
  image_urls: z
    .array(z.string())
    .max(14)
    .optional()
    .describe(
      "Optional reference image URLs (up to 14) to combine with the video context."
    ),
  video_url: z
    .string()
    .describe(
      "Video to use as multimodal input context. Accepts an http(s)/data URL to a video file (max 15MB) or a YouTube URL."
    ),
  system_prompt: z
    .string()
    .max(50000)
    .default("")
    .describe(
      "Optional system instruction that steers the model's persona and output style."
    ),
  resolution: z
    .enum(["1K", "2K", "4K", "8K"])
    .default("1K")
    .describe(
      "The resolution of the image to generate. Tiers are by pixel area, so 8K at 16:9 is 10880x6120. An 8K image in the default `png` output format is about 100 MB; `jpeg` is roughly half that and returns sooner. Google notes that 4K and 8K at the `high` thinking level can take several minutes."
    ),
  limit_generations: z
    .boolean()
    .default(true)
    .describe("Limit generations per round to 1 image."),
  enable_web_search: z
    .boolean()
    .default(false)
    .describe("Enable web search grounding for the generation."),
  thinking_level: z
    .enum(["minimal", "medium", "high"])
    .nullable()
    .default("medium")
    .describe("How much the model reasons before generating."),
});
export type FalNanoBanana3VideoToImageRequest = z.input<
  typeof FalNanoBanana3VideoToImageRequestSchema
>;
export type FalNanoBanana3VideoToImageRequestInput =
  FalNanoBanana3VideoToImageRequest;
export type FalNanoBanana3VideoToImageParsedRequest = z.output<
  typeof FalNanoBanana3VideoToImageRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-10-15
// (sha256 1c5ec483eb4aa2e6efbd59994755d1afaea973d23cda42c6269f43cd0772253b). Field order follows x-fal-order-properties.
// Docs: https://fal.ai/models/google/nano-banana-2.1/api
export const FalNanoBanana2p1TextToImageRequestSchema = z.object({
  prompt: z
    .string()
    .min(3)
    .max(50000)
    .describe("The text prompt to generate an image from."),
  num_images: z
    .number()
    .int()
    .min(1)
    .max(4)
    .default(1)
    .describe("The number of images to generate."),
  seed: z
    .number()
    .int()
    .nullable()
    .optional()
    .describe("The seed for the random number generator."),
  aspect_ratio: z
    .enum([
      "auto",
      "21:9",
      "16:9",
      "3:2",
      "4:3",
      "5:4",
      "1:1",
      "4:5",
      "3:4",
      "2:3",
      "9:16",
      "4:1",
      "1:4",
      "8:1",
      "1:8",
    ])
    .nullable()
    .default("auto")
    .describe(
      'The aspect ratio of the generated image. Supports extreme ratios: 4:1, 1:4, 8:1, 1:8. Use "auto" to let the model decide based on the prompt.'
    ),
  output_format: z
    .enum(["jpeg", "png", "webp"])
    .default("png")
    .describe("The format of the generated image."),
  safety_tolerance: z
    .enum(["1", "2", "3", "4", "5", "6"])
    .default("4")
    .describe(
      "The safety tolerance level for content moderation. 1 is the most strict (blocks most content), 6 is the least strict."
    ),
  sync_mode: z
    .boolean()
    .default(false)
    .describe(
      "If true, the media will be returned as a data URI and the output data won't be available in the request history."
    ),
  system_prompt: z
    .string()
    .max(50000)
    .default("")
    .describe(
      "Optional system instruction that steers the model's persona and output style across the request. Leave blank to omit."
    ),
  resolution: z
    .enum(["1K", "2K", "4K"])
    .default("1K")
    .describe("The resolution of the image to generate."),
  limit_generations: z
    .boolean()
    .default(true)
    .describe(
      "Experimental: limit each round of prompting to one generation. When true, instructions in the prompt about the number of images are disregarded and intermediate images are ignored. This may affect generation quality."
    ),
  enable_web_search: z
    .boolean()
    .default(false)
    .describe(
      "Let the model use the latest information from the web to generate the image."
    ),
  thinking_level: z
    .enum(["minimal", "medium", "high"])
    .nullable()
    .default("medium")
    .describe(
      "How much the model reasons before generating. Higher levels can improve complex compositions."
    ),
});
export type FalNanoBanana2p1TextToImageRequest = z.input<
  typeof FalNanoBanana2p1TextToImageRequestSchema
>;
export type FalNanoBanana2p1TextToImageRequestInput =
  FalNanoBanana2p1TextToImageRequest;
export type FalNanoBanana2p1TextToImageParsedRequest = z.output<
  typeof FalNanoBanana2p1TextToImageRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-10-15
// (sha256 05484a53bb030d157a1f2afd93122309b94d686760de0cdb76359562a9a1c462). Field order follows x-fal-order-properties.
// Docs: https://fal.ai/models/google/nano-banana-2.1/edit/api
export const FalNanoBanana2p1EditRequestSchema = z
  .object({
    prompt: z
      .string()
      .min(3)
      .max(50000)
      .describe("The prompt for image editing."),
    num_images: z
      .number()
      .int()
      .min(1)
      .max(4)
      .default(1)
      .describe("The number of images to generate."),
    seed: z
      .number()
      .int()
      .nullable()
      .optional()
      .describe("The seed for the random number generator."),
    aspect_ratio: z
      .enum([
        "auto",
        "21:9",
        "16:9",
        "3:2",
        "4:3",
        "5:4",
        "1:1",
        "4:5",
        "3:4",
        "2:3",
        "9:16",
        "4:1",
        "1:4",
        "8:1",
        "1:8",
      ])
      .nullable()
      .default("auto")
      .describe(
        'The aspect ratio of the generated image. Supports extreme ratios: 4:1, 1:4, 8:1, 1:8. Use "auto" to let the model decide based on the prompt.'
      ),
    output_format: z
      .enum(["jpeg", "png", "webp"])
      .default("png")
      .describe("The format of the generated image."),
    safety_tolerance: z
      .enum(["1", "2", "3", "4", "5", "6"])
      .default("4")
      .describe(
        "The safety tolerance level for content moderation. 1 is the most strict (blocks most content), 6 is the least strict."
      ),
    sync_mode: z
      .boolean()
      .default(false)
      .describe(
        "If true, the media will be returned as a data URI and the output data won't be available in the request history."
      ),
    image_urls: z
      .array(z.string())
      .optional()
      .describe(
        "The image URLs to edit. Optional when video_url or pdf_url is provided."
      ),
    system_prompt: z
      .string()
      .max(50000)
      .default("")
      .describe(
        "Optional system instruction that steers the model's persona and output style across the request. Leave blank to omit."
      ),
    resolution: z
      .enum(["1K", "2K", "4K"])
      .default("1K")
      .describe("The resolution of the image to generate."),
    video_url: z
      .string()
      .nullable()
      .optional()
      .describe(
        "Optional video context: an http(s)/data URL (max 15MB) or a YouTube URL."
      ),
    pdf_url: z
      .string()
      .nullable()
      .optional()
      .describe("Optional PDF context: an http(s)/data URL (max 15MB)."),
    limit_generations: z
      .boolean()
      .default(true)
      .describe(
        "Experimental: limit each round of prompting to one generation. When true, instructions in the prompt about the number of images are disregarded and intermediate images are ignored. This may affect generation quality."
      ),
    enable_web_search: z
      .boolean()
      .default(false)
      .describe(
        "Let the model use the latest information from the web to generate the image."
      ),
    thinking_level: z
      .enum(["minimal", "medium", "high"])
      .nullable()
      .default("medium")
      .describe(
        "How much the model reasons before generating. Higher levels can improve complex compositions."
      ),
  })
  .refine(
    (value) =>
      Boolean(value.image_urls?.length || value.video_url || value.pdf_url),
    {
      message: "Provide image_urls, video_url, or pdf_url.",
      path: ["image_urls"],
    }
  );
export type FalNanoBanana2p1EditRequest = z.input<
  typeof FalNanoBanana2p1EditRequestSchema
>;
export type FalNanoBanana2p1EditRequestInput = FalNanoBanana2p1EditRequest;
export type FalNanoBanana2p1EditParsedRequest = z.output<
  typeof FalNanoBanana2p1EditRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-10-15
// (sha256 6d9c73eca933c4393df207f09673c106c7d141ee3c8f051ff1439ba18ba8acb8). Field order follows x-fal-order-properties.
// Free 422 probes the same day confirmed image_url as the only required
// field, the prompt, duration and resolution validators below, and that an
// undocumented field is ignored, so the schema is not strict.
// Docs: https://fal.ai/models/fal-ai/vidu/q4/image-to-video/api
export const FalViduQ4ImageToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .max(5000)
    .default("")
    .describe("Text prompt for video generation, max 5000 characters"),
  image_url: z
    .string()
    .describe(
      "URL or base64 data URI of the image to use as the first frame. Supports png, jpeg, jpg and webp up to 50 MB."
    ),
  duration: z
    .number()
    .int()
    .min(3)
    .max(16)
    .default(5)
    .describe("Duration of the video in seconds (3-16)"),
  seed: z
    .number()
    .int()
    .nullable()
    .optional()
    .describe(
      "Random seed for reproducibility. A random seed is chosen when it is omitted or null."
    ),
  resolution: z
    .enum(["540p", "720p", "1080p", "2K", "4K"])
    .default("720p")
    .describe("Output video resolution"),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe("Authorized callers may set false to request relaxed screening."),
});
export type FalViduQ4ImageToVideoRequest = z.input<
  typeof FalViduQ4ImageToVideoRequestSchema
>;
export type FalViduQ4ImageToVideoRequestInput = FalViduQ4ImageToVideoRequest;
export type FalViduQ4ImageToVideoParsedRequest = z.output<
  typeof FalViduQ4ImageToVideoRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-10-15
// (sha256 6e7d7ffccca066c5971c586e7ee4da9d15c97987b694c90f4010ef50cab096d2). Field order follows x-fal-order-properties.
// The OpenAPI states the reference limits only in its descriptions. Free 422
// probes the same day showed the validator enforces both ("Maximum 12
// reference images are allowed", "Maximum 3 reference audio clips are
// allowed"), so they are restated as .max(). The probes also accepted a
// prompt with no references and ignored an undocumented field, so neither
// list is required and the schema is not strict.
// Docs: https://fal.ai/models/fal-ai/vidu/q4/reference-to-video/api
export const FalViduQ4ReferenceToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(5000)
    .describe(
      "Text prompt for video generation, max 5000 characters. Refer to references by their position in the lists: [@reference_image_1], [@reference_image_2], ... for images and [reference_audio_1], [reference_audio_2], ... for audio clips."
    ),
  reference_image_urls: z
    .array(z.string())
    .max(12)
    .optional()
    .describe(
      "URLs or base64 data URIs of up to 12 reference images (png, jpeg, jpg, webp) used to keep subjects consistent."
    ),
  reference_audio_urls: z
    .array(z.string())
    .max(3)
    .optional()
    .describe(
      "URLs or base64 data URIs of up to 3 mp3 reference audio clips (3-12 seconds each, max 50 MB) used to keep voices consistent."
    ),
  duration: z
    .number()
    .int()
    .min(3)
    .max(16)
    .default(5)
    .describe("Duration of the video in seconds (3-16)"),
  seed: z
    .number()
    .int()
    .nullable()
    .optional()
    .describe(
      "Random seed for reproducibility. A random seed is chosen when it is omitted or null."
    ),
  aspect_ratio: z
    .enum(["16:9", "9:16", "4:3", "3:4", "1:1"])
    .default("16:9")
    .describe("The aspect ratio of the output video"),
  resolution: z
    .enum(["540p", "720p", "1080p", "2K", "4K"])
    .default("720p")
    .describe("Output video resolution"),
  audio: z
    .boolean()
    .default(false)
    .describe(
      "Whether to generate audio (dialogue and sound effects) with the video. When false, the output video is silent."
    ),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe("Authorized callers may set false to request relaxed screening."),
});
export type FalViduQ4ReferenceToVideoRequest = z.input<
  typeof FalViduQ4ReferenceToVideoRequestSchema
>;
export type FalViduQ4ReferenceToVideoRequestInput =
  FalViduQ4ReferenceToVideoRequest;
export type FalViduQ4ReferenceToVideoParsedRequest = z.output<
  typeof FalViduQ4ReferenceToVideoRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-10-21.
// sha256 c3742d25a3e1a809a3a3c5348ce4f6db1dffa64d4d5e0e853f57409ec3162e24
// additionalProperties is false; field order follows x-fal-order-properties.
// Docs: https://fal.ai/models/minimax/h3-max/reframe-video/api
export const FalMinimaxH3MaxReframeVideoRequestSchema = z
  .object({
    prompt: z
      .string()
      .max(50000)
      .default("")
      .describe(
        "Optional guidance for the new surroundings. Expansion captions the source automatically."
      ),
    video_url: z
      .string()
      .describe(
        "Source video, 0.25 to 300 seconds; fitted onto the target canvas with its timeline and audio preserved."
      ),
    aspect_ratio: z
      .enum(["16:9", "9:16", "1:1", "4:3", "3:4", "21:9", "9:21"])
      .default("16:9")
      .describe(
        "Target canvas aspect ratio; the source is contain-fitted and the rest is outpainted."
      ),
    resolution: z
      .enum(["480p", "768p", "1080p"])
      .default("768p")
      .describe(
        "Target canvas resolution profile. 1080p uses learned latent upscaling from a native 768p reframe."
      ),
    seed: z.number().int().min(0).max(4294967295).nullable().optional(),
    enable_safety_checker: z.boolean().default(true),
  })
  .strict();
export type FalMinimaxH3MaxReframeVideoRequest = z.input<
  typeof FalMinimaxH3MaxReframeVideoRequestSchema
>;
export type FalMinimaxH3MaxReframeVideoRequestInput =
  FalMinimaxH3MaxReframeVideoRequest;
export type FalMinimaxH3MaxReframeVideoParsedRequest = z.output<
  typeof FalMinimaxH3MaxReframeVideoRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-10-15
// (sha256 64357740e7d598378b8e14a81afc273e34c1456f9a2da4974a758e9460eeff2e, the same JSON as the planning archive). Field order follows x-fal-order-properties.
// additionalProperties is false, and a free 422 probe the same day refused an
// undocumented field (extra_forbidden), so the schema is strict, like recast.
// Docs: https://fal.ai/models/minimax/h3-max/relight/api
export const FalMinimaxH3MaxRelightRequestSchema = z
  .object({
    video_url: z
      .string()
      .min(1)
      .describe(
        "Source video up to 15 seconds long. Converted to constant 24 fps and trimmed at the end to the closest 17n+5 frame count, with at least 56 frames (about 2.33 seconds) remaining. The output matches this prepared video's frame count and duration."
      ),
    reference_image_url: z
      .string()
      .min(1)
      .describe("Sphere render showing the target lighting."),
    resolution: z
      .enum(["480P", "768P", "1080P", "2K"])
      .default("768P")
      .describe(
        "Output video resolution. 480P and 768P generate natively; 1080P and 2K (1440p) use latent upscaling and refinement from 768P."
      ),
    aspect_ratio: z
      .enum(["adaptive", "21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])
      .default("16:9")
      .describe("Output video aspect ratio."),
    seed: z
      .number()
      .int()
      .nullable()
      .optional()
      .describe("Random seed for video generation."),
    enable_safety_checker: z
      .boolean()
      .default(true)
      .describe("Enable safety checking."),
    sync_mode: z
      .boolean()
      .default(false)
      .describe("Return video as a data URI."),
  })
  .strict();
export type FalMinimaxH3MaxRelightRequest = z.input<
  typeof FalMinimaxH3MaxRelightRequestSchema
>;
export type FalMinimaxH3MaxRelightRequestInput = FalMinimaxH3MaxRelightRequest;
export type FalMinimaxH3MaxRelightParsedRequest = z.output<
  typeof FalMinimaxH3MaxRelightRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-10-15
// (sha256 72a97fab0452ca5c7f76a61db3139abb0b99227dda754d218f9d015c7ca1bab5). Field order follows x-fal-order-properties.
// Free 422 probes the same day confirmed video_url as the only required field,
// the upscale_factor set ("must be one of [2.0, 2.25, 4.0]") and the step
// bounds, and showed an undocumented field is ignored, so the schema is not
// strict. The multiple-of-16 rule for 2x and 4x is a model-level check that a
// free probe cannot reach, so it stays in the description.
// Docs: https://fal.ai/models/fal-ai/kandinsky6-vsr/api
export const FalKandinsky6VsrRequestSchema = z.object({
  video_url: z
    .string()
    .describe(
      "The input video to upscale. Clips are resampled to 24fps and capped at 121 frames (~5s). For 2x and 4x upscaling, width and height must be multiples of 16."
    ),
  upscale_factor: z
    .union([z.literal(2), z.literal(2.25), z.literal(4)])
    .default(2.25)
    .describe(
      "Total upscale factor applied to the input resolution. One of 2, 2.25 or 4."
    ),
  num_inference_steps: z
    .number()
    .int()
    .min(2)
    .max(50)
    .default(5)
    .describe("The number of denoising steps used for each tile."),
  seed: z
    .number()
    .int()
    .nullable()
    .optional()
    .describe("The random seed used for the generation process."),
  sync_mode: z
    .boolean()
    .default(false)
    .describe(
      "If `True`, the media will be returned as a data URI and the output data won't be available in the request history."
    ),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe("Authorized callers may set false to request relaxed screening."),
});
export type FalKandinsky6VsrRequest = z.input<
  typeof FalKandinsky6VsrRequestSchema
>;
export type FalKandinsky6VsrRequestInput = FalKandinsky6VsrRequest;
export type FalKandinsky6VsrParsedRequest = z.output<
  typeof FalKandinsky6VsrRequestSchema
>;

// Kandinsky 6.0 VSR Lite: live OpenAPI 2026-10-15.
// OpenAPI defaults to 5 steps; the pricing card says 2. Preserve the API contract.
// Docs: https://fal.ai/models/fal-ai/kandinsky6-vsr/lite/api
export const FalKandinsky6VsrLiteRequestSchema = z.object({
  video_url: z
    .string()
    .describe(
      "The input video to upscale. Clips are resampled to 24fps and capped at 121 frames (~5s). For 2x and 4x upscaling, width and height must be multiples of 16."
    ),
  upscale_factor: z
    .union([z.literal(2), z.literal(2.25), z.literal(4)])
    .default(2.25)
    .describe(
      "Total upscale factor applied to the input resolution. One of 2, 2.25 or 4."
    ),
  num_inference_steps: z
    .number()
    .int()
    .min(2)
    .max(50)
    .default(5)
    .describe("The number of denoising steps used for each tile."),
  seed: z
    .number()
    .int()
    .nullable()
    .optional()
    .describe("The random seed used for the generation process."),
  sync_mode: z
    .boolean()
    .default(false)
    .describe(
      "If `True`, the media will be returned as a data URI and the output data won't be available in the request history."
    ),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe("Authorized callers may set false to request relaxed screening."),
});
export type FalKandinsky6VsrLiteRequest = z.input<
  typeof FalKandinsky6VsrLiteRequestSchema
>;
export type FalKandinsky6VsrLiteRequestInput = FalKandinsky6VsrLiteRequest;
export type FalKandinsky6VsrLiteParsedRequest = z.output<
  typeof FalKandinsky6VsrLiteRequestSchema
>;

// Kandinsky 6.0 Lite text-to-video: live OpenAPI 2026-10-15.
// Docs: https://fal.ai/models/fal-ai/kandinsky6-lite/text-to-video/api
export const FalKandinsky6LiteTextToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .describe("The text prompt describing the video and its sound."),
  aspect_ratio: z
    .enum(["16:9", "9:16", "1:1", "4:3", "3:4"])
    .default("16:9")
    .describe("The aspect ratio of the generated video."),
  generate_audio: z
    .boolean()
    .default(true)
    .describe("Whether to generate a synchronized audio track."),
  enable_prompt_expansion: z
    .boolean()
    .default(false)
    .describe(
      "Whether to rewrite the prompt into a detailed video+audio description with the model's own Qwen2.5-VL text encoder before generating."
    ),
  upscale_factor: z
    .union([z.literal(2), z.literal(2.25), z.literal(4)])
    .nullable()
    .optional()
    .describe(
      "If set, upscale the generated video by this factor with Kandinsky 6 video super-resolution. One of 2, 2.25 or 4; 2.25 turns the 480p output into 1080p."
    ),
  seed: z
    .number()
    .int()
    .nullable()
    .optional()
    .describe("The random seed used for the generation process."),
  sync_mode: z
    .boolean()
    .default(false)
    .describe(
      "If `True`, the media will be returned as a data URI and the output data won't be available in the request history."
    ),
  num_inference_steps: z
    .number()
    .int()
    .min(4)
    .max(16)
    .default(10)
    .describe("The number of denoising steps. Lite is tuned for 10."),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe("Authorized callers may set false to request relaxed screening."),
});
export type FalKandinsky6LiteTextToVideoRequest = z.input<
  typeof FalKandinsky6LiteTextToVideoRequestSchema
>;
export type FalKandinsky6LiteTextToVideoRequestInput =
  FalKandinsky6LiteTextToVideoRequest;
export type FalKandinsky6LiteTextToVideoParsedRequest = z.output<
  typeof FalKandinsky6LiteTextToVideoRequestSchema
>;

// Kandinsky 6.0 Lite image-to-video: live OpenAPI 2026-10-15.
// Docs: https://fal.ai/models/fal-ai/kandinsky6-lite/image-to-video/api
export const FalKandinsky6LiteImageToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .describe("The text prompt describing the video and its sound."),
  image_url: z
    .string()
    .describe("The image used as the first frame of the video."),
  aspect_ratio: z
    .enum(["16:9", "9:16", "1:1", "4:3", "3:4", "auto"])
    .default("auto")
    .describe(
      "The aspect ratio of the generated video. `auto` picks the supported ratio closest to the image's; the image is center-cropped to it."
    ),
  generate_audio: z
    .boolean()
    .default(true)
    .describe("Whether to generate a synchronized audio track."),
  enable_prompt_expansion: z
    .boolean()
    .default(false)
    .describe(
      "Whether to rewrite the prompt into a detailed video+audio description with the model's own Qwen2.5-VL text encoder before generating."
    ),
  upscale_factor: z
    .union([z.literal(2), z.literal(2.25), z.literal(4)])
    .nullable()
    .optional()
    .describe(
      "If set, upscale the generated video by this factor with Kandinsky 6 video super-resolution. One of 2, 2.25 or 4; 2.25 turns the 480p output into 1080p."
    ),
  seed: z
    .number()
    .int()
    .nullable()
    .optional()
    .describe("The random seed used for the generation process."),
  sync_mode: z
    .boolean()
    .default(false)
    .describe(
      "If `True`, the media will be returned as a data URI and the output data won't be available in the request history."
    ),
  num_inference_steps: z
    .number()
    .int()
    .min(4)
    .max(16)
    .default(10)
    .describe("The number of denoising steps. Lite is tuned for 10."),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe("Authorized callers may set false to request relaxed screening."),
});
export type FalKandinsky6LiteImageToVideoRequest = z.input<
  typeof FalKandinsky6LiteImageToVideoRequestSchema
>;
export type FalKandinsky6LiteImageToVideoRequestInput =
  FalKandinsky6LiteImageToVideoRequest;
export type FalKandinsky6LiteImageToVideoParsedRequest = z.output<
  typeof FalKandinsky6LiteImageToVideoRequestSchema
>;

// Kandinsky 6.0 Pro text-to-video: live OpenAPI 2026-10-15.
// Docs: https://fal.ai/models/fal-ai/kandinsky6-pro/text-to-video/api
export const FalKandinsky6ProTextToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .describe("The text prompt describing the video and its sound."),
  negative_prompt: z
    .string()
    .nullable()
    .optional()
    .describe(
      "What to avoid in the video. Defaults to the model's built-in negative prompt."
    ),
  aspect_ratio: z
    .enum(["16:9", "9:16", "1:1", "4:3", "3:4"])
    .default("16:9")
    .describe("The aspect ratio of the generated video."),
  generate_audio: z
    .boolean()
    .default(true)
    .describe("Whether to generate a synchronized audio track."),
  enable_prompt_expansion: z
    .boolean()
    .default(false)
    .describe(
      "Whether to rewrite the prompt into a detailed video+audio description with the model's own Qwen2.5-VL text encoder before generating."
    ),
  upscale_factor: z
    .union([z.literal(2), z.literal(2.25), z.literal(4)])
    .nullable()
    .optional()
    .describe(
      "If set, upscale the generated video by this factor with Kandinsky 6 video super-resolution. One of 2, 2.25 or 4; 2.25 turns the 480p output into 1080p."
    ),
  seed: z
    .number()
    .int()
    .nullable()
    .optional()
    .describe("The random seed used for the generation process."),
  sync_mode: z
    .boolean()
    .default(false)
    .describe(
      "If `True`, the media will be returned as a data URI and the output data won't be available in the request history."
    ),
  num_inference_steps: z
    .number()
    .int()
    .min(8)
    .max(50)
    .default(50)
    .describe("The number of denoising steps."),
  guidance_scale: z
    .number()
    .min(1)
    .max(10)
    .default(5)
    .describe("Classifier-free guidance strength."),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe("Authorized callers may set false to request relaxed screening."),
});
export type FalKandinsky6ProTextToVideoRequest = z.input<
  typeof FalKandinsky6ProTextToVideoRequestSchema
>;
export type FalKandinsky6ProTextToVideoRequestInput =
  FalKandinsky6ProTextToVideoRequest;
export type FalKandinsky6ProTextToVideoParsedRequest = z.output<
  typeof FalKandinsky6ProTextToVideoRequestSchema
>;

// Kandinsky 6.0 Pro image-to-video: live OpenAPI 2026-10-15.
// Docs: https://fal.ai/models/fal-ai/kandinsky6-pro/image-to-video/api
export const FalKandinsky6ProImageToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .describe("The text prompt describing the video and its sound."),
  image_url: z
    .string()
    .describe("The image used as the first frame of the video."),
  negative_prompt: z
    .string()
    .nullable()
    .optional()
    .describe(
      "What to avoid in the video. Defaults to the model's built-in negative prompt."
    ),
  aspect_ratio: z
    .enum(["16:9", "9:16", "1:1", "4:3", "3:4", "auto"])
    .default("auto")
    .describe(
      "The aspect ratio of the generated video. `auto` picks the supported ratio closest to the image's; the image is center-cropped to it."
    ),
  generate_audio: z
    .boolean()
    .default(true)
    .describe("Whether to generate a synchronized audio track."),
  enable_prompt_expansion: z
    .boolean()
    .default(false)
    .describe(
      "Whether to rewrite the prompt into a detailed video+audio description with the model's own Qwen2.5-VL text encoder before generating."
    ),
  upscale_factor: z
    .union([z.literal(2), z.literal(2.25), z.literal(4)])
    .nullable()
    .optional()
    .describe(
      "If set, upscale the generated video by this factor with Kandinsky 6 video super-resolution. One of 2, 2.25 or 4; 2.25 turns the 480p output into 1080p."
    ),
  seed: z
    .number()
    .int()
    .nullable()
    .optional()
    .describe("The random seed used for the generation process."),
  sync_mode: z
    .boolean()
    .default(false)
    .describe(
      "If `True`, the media will be returned as a data URI and the output data won't be available in the request history."
    ),
  num_inference_steps: z
    .number()
    .int()
    .min(8)
    .max(50)
    .default(50)
    .describe("The number of denoising steps."),
  guidance_scale: z
    .number()
    .min(1)
    .max(10)
    .default(5)
    .describe("Classifier-free guidance strength."),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe("Authorized callers may set false to request relaxed screening."),
});
export type FalKandinsky6ProImageToVideoRequest = z.input<
  typeof FalKandinsky6ProImageToVideoRequestSchema
>;
export type FalKandinsky6ProImageToVideoRequestInput =
  FalKandinsky6ProImageToVideoRequest;
export type FalKandinsky6ProImageToVideoParsedRequest = z.output<
  typeof FalKandinsky6ProImageToVideoRequestSchema
>;

// The ImageSize component publishes only 0 < side <= 14142. The field's x-fal
// hints (sides from 256 to 2560 in multiples of 16, at most 4194304 pixels)
// all passed fal's validator in free 422 probes (2026-10-15), so they stay in
// the description rather than in the schema.
const FalFlux2FlexImageSizeSchema = z.object({
  width: z
    .number()
    .int()
    .gt(0)
    .max(14142)
    .default(512)
    .describe("The width of the generated image."),
  height: z
    .number()
    .int()
    .gt(0)
    .max(14142)
    .default(512)
    .describe("The height of the generated image."),
});

// FLUX.2 Flex text-to-image: live OpenAPI 2026-10-15.
// Docs: https://fal.ai/models/fal-ai/flux-2-flex/api
export const FalFlux2FlexRequestSchema = z.object({
  prompt: z.string().describe("The prompt to generate an image from."),
  image_size: z
    .union([
      FalFlux2FlexImageSizeSchema,
      z.enum([
        "square_hd",
        "square",
        "portrait_4_3",
        "portrait_16_9",
        "landscape_4_3",
        "landscape_16_9",
      ]),
    ])
    .default("landscape_4_3")
    .describe(
      "The size of the generated image. fal publishes these limits for an explicit size: each side from 256 to 2560 pixels in multiples of 16, and at most 4194304 pixels in total."
    ),
  seed: z
    .number()
    .int()
    .nullable()
    .optional()
    .describe("The seed to use for the generation."),
  safety_tolerance: z
    .enum(["1", "2", "3", "4", "5"])
    .default("2")
    .describe(
      "The safety tolerance level for the generated image. 1 being the most strict and 5 being the most permissive."
    ),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe(
      "Whether to enable the safety checker. Disabling it requires account authorization; unauthorized requests are always checked."
    ),
  output_format: z
    .enum(["jpeg", "png"])
    .default("jpeg")
    .describe("The format of the generated image."),
  sync_mode: z
    .boolean()
    .default(false)
    .describe(
      "If `True`, the media will be returned as a data URI and the output data won't be available in the request history."
    ),
  guidance_scale: z
    .number()
    .min(1.5)
    .max(10)
    .default(3.5)
    .describe("The guidance scale to use for the generation."),
  num_inference_steps: z
    .number()
    .int()
    .min(2)
    .max(50)
    .default(28)
    .describe("The number of inference steps to perform."),
});
export type FalFlux2FlexRequest = z.input<typeof FalFlux2FlexRequestSchema>;
export type FalFlux2FlexRequestInput = FalFlux2FlexRequest;
export type FalFlux2FlexParsedRequest = z.output<
  typeof FalFlux2FlexRequestSchema
>;

// Upstream refuses image_url and end_image_url unless each is "a valid HTTPS
// URL or a Data URI" (unbilled 422 probes, 2026-10-15). An empty string, a
// bare https://, an ftp: URL, a relative path and the upper-case HTTPS: and
// DATA: schemes were refused; a lower-case http: URL, any data: URI (even
// text/plain) and a leading space passed. The pattern restates what passed.
const FalKlingVideoO3StandardImageToVideoImageUrlSchema = z
  .string()
  .regex(
    /^\s*(?:https?:\/\/[^\s/?#]+|data:)/,
    "Input must be a valid HTTPS URL or a Data URI"
  );

const FalKlingVideoO3StandardImageToVideoKlingV3MultiPromptElementSchema =
  z.object({
    prompt: z.string().describe("The prompt for this shot."),
    duration: z
      .enum([
        "1",
        "2",
        "3",
        "4",
        "5",
        "6",
        "7",
        "8",
        "9",
        "10",
        "11",
        "12",
        "13",
        "14",
        "15",
      ])
      .default("5")
      .describe("The duration of this shot in seconds"),
  });

// Docs: https://fal.ai/models/fal-ai/kling-video/o3/pro/text-to-video/api
export const FalKlingVideoO3ProTextToVideoRequestSchema = z
  .object({
    enable_safety_checker: z
      .boolean()
      .default(true)
      .describe(
        "Disabling safety checks requires account authorization; unauthorized requests are always checked."
      ),
    prompt: z
      .string()
      .max(2500)
      .nullable()
      .optional()
      .describe(
        "Text prompt for video generation. Required unless multi_prompt is provided."
      ),
    duration: z
      .enum([
        "3",
        "4",
        "5",
        "6",
        "7",
        "8",
        "9",
        "10",
        "11",
        "12",
        "13",
        "14",
        "15",
      ])
      .default("5")
      .describe("Video duration in seconds (3-15s)."),
    aspect_ratio: z
      .enum(["16:9", "9:16", "1:1"])
      .default("16:9")
      .describe("Aspect ratio of the generated video."),
    generate_audio: z
      .boolean()
      .default(false)
      .describe("Whether to generate native audio for the video."),
    multi_prompt: z
      .array(FalKlingVideoO3StandardImageToVideoKlingV3MultiPromptElementSchema)
      .nullable()
      .optional()
      .describe("List of prompts for multi-shot video generation."),
    shot_type: z
      .enum(["customize", "intelligent"])
      .default("customize")
      .describe(
        "The type of multi-shot video generation. 'intelligent' lets the model automatically determine shot structure."
      ),
  })
  .refine((v) => v.prompt != null || v.multi_prompt != null, {
    message:
      "fal-ai/kling-video/o3/pro/text-to-video needs prompt or multi_prompt",
    path: ["prompt"],
  });
export type FalKlingVideoO3ProTextToVideoRequest = z.input<
  typeof FalKlingVideoO3ProTextToVideoRequestSchema
>;
export type FalKlingVideoO3ProTextToVideoRequestInput =
  FalKlingVideoO3ProTextToVideoRequest;
export type FalKlingVideoO3ProTextToVideoParsedRequest = z.output<
  typeof FalKlingVideoO3ProTextToVideoRequestSchema
>;

// Kling O3 Standard image-to-video: live OpenAPI 2026-10-15. Field order
// follows x-fal-order-properties. The prompt-or-multi_prompt rule comes from
// the prompt description; a guarded 422 probe cannot reach it.
// Docs: https://fal.ai/models/fal-ai/kling-video/o3/standard/image-to-video/api
export const FalKlingVideoO3StandardImageToVideoRequestSchema = z
  .object({
    enable_safety_checker: z
      .boolean()
      .default(true)
      .describe(
        "Disabling safety checks requires account authorization; unauthorized requests are always checked."
      ),
    prompt: z
      .string()
      .max(2500)
      .nullable()
      .optional()
      .describe(
        "Text prompt for video generation. Either prompt or multi_prompt must be provided, but not both."
      ),
    image_url: FalKlingVideoO3StandardImageToVideoImageUrlSchema.describe(
      "URL of the start frame image. At most 50 MB, at least 300 px per side, with an aspect ratio from 0.4 to 2.5."
    ),
    end_image_url: FalKlingVideoO3StandardImageToVideoImageUrlSchema.nullable()
      .optional()
      .describe(
        "URL of the end frame image (optional). At most 50 MB, at least 300 px per side, with an aspect ratio from 0.4 to 2.5."
      ),
    duration: z
      .enum([
        "3",
        "4",
        "5",
        "6",
        "7",
        "8",
        "9",
        "10",
        "11",
        "12",
        "13",
        "14",
        "15",
      ])
      .default("5")
      .describe("Video duration in seconds (3-15s)."),
    generate_audio: z
      .boolean()
      .default(false)
      .describe("Whether to generate native audio for the video."),
    multi_prompt: z
      .array(FalKlingVideoO3StandardImageToVideoKlingV3MultiPromptElementSchema)
      .nullable()
      .optional()
      .describe("List of prompts for multi-shot video generation."),
    shot_type: z
      .enum(["customize", "intelligent"])
      .default("customize")
      .describe(
        "The type of multi-shot video generation. 'intelligent' lets the model automatically determine shot structure."
      ),
  })
  .refine((v) => v.prompt != null || v.multi_prompt != null, {
    message:
      "fal-ai/kling-video/o3/standard/image-to-video needs prompt or multi_prompt",
    path: ["prompt"],
  })
  .refine((v) => !(v.prompt != null && v.multi_prompt != null), {
    message:
      "fal-ai/kling-video/o3/standard/image-to-video multi_prompt and prompt are mutually exclusive",
    path: ["prompt"],
  });
export type FalKlingVideoO3StandardImageToVideoRequest = z.input<
  typeof FalKlingVideoO3StandardImageToVideoRequestSchema
>;
export type FalKlingVideoO3StandardImageToVideoRequestInput =
  FalKlingVideoO3StandardImageToVideoRequest;
export type FalKlingVideoO3StandardImageToVideoParsedRequest = z.output<
  typeof FalKlingVideoO3StandardImageToVideoRequestSchema
>;

// Docs: https://fal.ai/models/fal-ai/kling-video/o3/pro/image-to-video/api
export const FalKlingVideoO3ProImageToVideoRequestSchema = z
  .object({
    enable_safety_checker: z
      .boolean()
      .default(true)
      .describe(
        "Disabling safety checks requires account authorization; unauthorized requests are always checked."
      ),
    prompt: z
      .string()
      .max(2500)
      .nullable()
      .optional()
      .describe(
        "Text prompt for video generation. Either prompt or multi_prompt must be provided, but not both."
      ),
    image_url: FalKlingVideoO3StandardImageToVideoImageUrlSchema.describe(
      "URL of the start frame image. At most 50 MB, at least 300 px per side, with an aspect ratio from 0.4 to 2.5."
    ),
    end_image_url: FalKlingVideoO3StandardImageToVideoImageUrlSchema.nullable()
      .optional()
      .describe(
        "URL of the end frame image (optional). At most 50 MB, at least 300 px per side, with an aspect ratio from 0.4 to 2.5."
      ),
    duration: z
      .enum([
        "3",
        "4",
        "5",
        "6",
        "7",
        "8",
        "9",
        "10",
        "11",
        "12",
        "13",
        "14",
        "15",
      ])
      .default("5")
      .describe("Video duration in seconds (3-15s)."),
    generate_audio: z
      .boolean()
      .default(false)
      .describe("Whether to generate native audio for the video."),
    multi_prompt: z
      .array(FalKlingVideoO3StandardImageToVideoKlingV3MultiPromptElementSchema)
      .nullable()
      .optional()
      .describe("List of prompts for multi-shot video generation."),
    shot_type: z
      .enum(["customize", "intelligent"])
      .default("customize")
      .describe(
        "The type of multi-shot video generation. 'intelligent' lets the model automatically determine shot structure."
      ),
  })
  .refine((v) => v.prompt != null || v.multi_prompt != null, {
    message:
      "fal-ai/kling-video/o3/pro/image-to-video needs prompt or multi_prompt",
    path: ["prompt"],
  })
  .refine((v) => !(v.prompt != null && v.multi_prompt != null), {
    message:
      "fal-ai/kling-video/o3/pro/image-to-video multi_prompt and prompt are mutually exclusive",
    path: ["prompt"],
  });
export type FalKlingVideoO3ProImageToVideoRequest = z.input<
  typeof FalKlingVideoO3ProImageToVideoRequestSchema
>;
export type FalKlingVideoO3ProImageToVideoRequestInput =
  FalKlingVideoO3ProImageToVideoRequest;
export type FalKlingVideoO3ProImageToVideoParsedRequest = z.output<
  typeof FalKlingVideoO3ProImageToVideoRequestSchema
>;

// Docs: https://fal.ai/models/fal-ai/kling-video/o3/pro/reference-to-video/api
export const FalKlingVideoO3ProReferenceToVideoRequestSchema = z
  .object({
    enable_safety_checker: z.boolean().default(true),
    prompt: z
      .string()
      .max(2500)
      .nullable()
      .optional()
      .describe(
        "Either prompt or multi_prompt must be provided, but not both."
      ),
    multi_prompt: z
      .array(FalKlingVideoO3StandardImageToVideoKlingV3MultiPromptElementSchema)
      .nullable()
      .optional(),
    start_image_url:
      FalKlingVideoO3StandardImageToVideoImageUrlSchema.nullable()
        .optional()
        .describe("Image to use as the first frame."),
    end_image_url: FalKlingVideoO3StandardImageToVideoImageUrlSchema.nullable()
      .optional()
      .describe("Image to use as the last frame."),
    image_urls: z
      .array(FalKlingVideoO3StandardImageToVideoImageUrlSchema)
      .nullable()
      .optional()
      .describe(
        "Reference images for style/appearance, referenced as @Image1, @Image2. Maximum four combined elements and images when using video."
      ),
    elements: z
      .array(
        z.object({
          frontal_image_url:
            FalKlingVideoO3StandardImageToVideoImageUrlSchema.nullable().optional(),
          reference_image_urls: z
            .array(FalKlingVideoO3StandardImageToVideoImageUrlSchema)
            .min(1)
            .max(3)
            .nullable()
            .optional()
            .describe(
              "Additional reference images from different angles; one to three images."
            ),
          video_url: z
            .string()
            .nullable()
            .optional()
            .describe(
              "Element video; at most one element per request may use video."
            ),
          voice_id: z.string().nullable().optional(),
        })
      )
      .nullable()
      .optional()
      .describe("Characters or objects referenced as @Element1, @Element2."),
    generate_audio: z.boolean().default(false),
    duration: z
      .enum([
        "3",
        "4",
        "5",
        "6",
        "7",
        "8",
        "9",
        "10",
        "11",
        "12",
        "13",
        "14",
        "15",
      ])
      .default("5"),
    shot_type: z.enum(["customize", "intelligent"]).default("customize"),
    aspect_ratio: z.enum(["16:9", "9:16", "1:1"]).default("16:9"),
  })
  .refine((v) => (v.prompt != null) !== (v.multi_prompt != null), {
    message: "Provide exactly one of prompt or multi_prompt",
    path: ["prompt"],
  })
  .superRefine((v, ctx) => {
    const videos = v.elements?.filter((e) => e.video_url != null).length ?? 0;
    if (videos > 1)
      ctx.addIssue({
        code: "custom",
        message: "At most one element may use video",
        path: ["elements"],
      });
    if (
      videos > 0 &&
      (v.elements?.length ?? 0) + (v.image_urls?.length ?? 0) > 4
    )
      ctx.addIssue({
        code: "custom",
        message: "At most four combined elements and images when using video",
        path: ["image_urls"],
      });
  });
export type FalKlingVideoO3ProReferenceToVideoRequest = z.input<
  typeof FalKlingVideoO3ProReferenceToVideoRequestSchema
>;
export type FalKlingVideoO3ProReferenceToVideoRequestInput =
  FalKlingVideoO3ProReferenceToVideoRequest;
export type FalKlingVideoO3ProReferenceToVideoParsedRequest = z.output<
  typeof FalKlingVideoO3ProReferenceToVideoRequestSchema
>;

// Docs: https://fal.ai/models/fal-ai/kling-video/o3/pro/video-to-video/edit/api
export const FalKlingVideoO3ProVideoToVideoEditRequestSchema = z
  .object({
    enable_safety_checker: z.boolean().default(true),
    prompt: z
      .string()
      .max(2500)
      .describe(
        "Text prompt for video generation. Reference the video as @Video1."
      ),
    video_url: z
      .string()
      .describe(
        "Reference MP4/MOV video: 3-15 seconds, 720-3840px, maximum 200MB."
      ),
    image_urls: z
      .array(FalKlingVideoO3StandardImageToVideoImageUrlSchema)
      .nullable()
      .optional()
      .describe(
        "Reference images as @Image1, @Image2. Maximum four combined images and elements."
      ),
    keep_audio: z
      .boolean()
      .default(true)
      .describe("Keep the original audio from the reference video."),
    elements: z
      .array(
        z.object({
          frontal_image_url:
            FalKlingVideoO3StandardImageToVideoImageUrlSchema.nullable().optional(),
          reference_image_urls: z
            .array(FalKlingVideoO3StandardImageToVideoImageUrlSchema)
            .min(1)
            .max(3)
            .nullable()
            .optional()
            .describe("Additional reference images; one to three images."),
        })
      )
      .nullable()
      .optional()
      .describe("Characters or objects referenced as @Element1, @Element2."),
    shot_type: z.literal("customize").default("customize"),
  })
  .refine((v) => (v.elements?.length ?? 0) + (v.image_urls?.length ?? 0) <= 4, {
    message: "At most four combined elements and reference images",
    path: ["image_urls"],
  });
export type FalKlingVideoO3ProVideoToVideoEditRequest = z.input<
  typeof FalKlingVideoO3ProVideoToVideoEditRequestSchema
>;
export type FalKlingVideoO3ProVideoToVideoEditRequestInput =
  FalKlingVideoO3ProVideoToVideoEditRequest;
export type FalKlingVideoO3ProVideoToVideoEditParsedRequest = z.output<
  typeof FalKlingVideoO3ProVideoToVideoEditRequestSchema
>;

// Docs: https://fal.ai/models/fal-ai/kling-video/o3/pro/video-to-video/reference/api
export const FalKlingVideoO3ProVideoToVideoReferenceRequestSchema = z
  .object({
    enable_safety_checker: z.boolean().default(true),
    prompt: z
      .string()
      .max(2500)
      .describe(
        "Text prompt for video generation. Reference the video as @Video1."
      ),
    video_url: z
      .string()
      .describe(
        "Reference MP4/MOV video: 3-15 seconds, 720-3840px, maximum 200MB."
      ),
    image_urls: z
      .array(FalKlingVideoO3StandardImageToVideoImageUrlSchema)
      .nullable()
      .optional()
      .describe(
        "Reference images as @Image1, @Image2. Maximum four combined images and elements."
      ),
    keep_audio: z
      .boolean()
      .default(true)
      .describe("Keep the original audio from the reference video."),
    elements: z
      .array(
        z.object({
          frontal_image_url:
            FalKlingVideoO3StandardImageToVideoImageUrlSchema.nullable().optional(),
          reference_image_urls: z
            .array(FalKlingVideoO3StandardImageToVideoImageUrlSchema)
            .min(1)
            .max(3)
            .nullable()
            .optional()
            .describe("Additional reference images; one to three images."),
        })
      )
      .nullable()
      .optional()
      .describe("Characters or objects referenced as @Element1, @Element2."),
    shot_type: z.literal("customize").default("customize"),
    aspect_ratio: z.enum(["auto", "16:9", "9:16", "1:1"]).default("auto"),
    duration: z
      .enum([
        "3",
        "4",
        "5",
        "6",
        "7",
        "8",
        "9",
        "10",
        "11",
        "12",
        "13",
        "14",
        "15",
      ])
      .nullable()
      .optional()
      .describe("Video duration in seconds (3-15s)."),
  })
  .refine((v) => (v.elements?.length ?? 0) + (v.image_urls?.length ?? 0) <= 4, {
    message: "At most four combined elements and reference images",
    path: ["image_urls"],
  });
export type FalKlingVideoO3ProVideoToVideoReferenceRequest = z.input<
  typeof FalKlingVideoO3ProVideoToVideoReferenceRequestSchema
>;
export type FalKlingVideoO3ProVideoToVideoReferenceRequestInput =
  FalKlingVideoO3ProVideoToVideoReferenceRequest;
export type FalKlingVideoO3ProVideoToVideoReferenceParsedRequest = z.output<
  typeof FalKlingVideoO3ProVideoToVideoReferenceRequestSchema
>;

// VEED Clean Audio
export const FalVeedCleanAudioRequestSchema = z.object({
  audio_url: z
    .string()
    .describe(
      "The recording to clean. Any audio or video ffmpeg can decode (wav, mp3, m4a, aac, ogg, mp4, mov, webm, ...); a video's audio track is used (call /video to get the video back with the cleaned track) and multi-channel input is mixed down to mono. Up to 30 minutes and 512 MB. A public URL or a data URI."
    ),
  strength: z
    .number()
    .min(0)
    .max(1)
    .default(0.874)
    .describe(
      "How much of the original is allowed to remain under speech: the suppression floor is 1 - strength (the default 0.874 is the validated -18 dB). Lower keeps more room tone behind the voice; silence between words is always fully cleaned."
    ),
  target_lufs: z
    .number()
    .min(-40)
    .max(-8)
    .nullable()
    .default(-19)
    .describe(
      "Integrated loudness of the output (ITU-R BS.1770). The default -19 LUFS is the level the VEED editor delivers; true peak is capped at -1.1 dBTP. Pass null through the API to skip loudness normalization and keep the input level."
    ),
  output_format: z
    .enum(["flac", "wav"])
    .default("flac")
    .describe(
      "Container for the 48 kHz mono 16-bit output. FLAC is lossless at about half the size of WAV."
    ),
});

export type FalVeedCleanAudioRequest = z.input<
  typeof FalVeedCleanAudioRequestSchema
>;
export type FalVeedCleanAudioRequestInput = FalVeedCleanAudioRequest;
export type FalVeedCleanAudioParsedRequest = z.output<
  typeof FalVeedCleanAudioRequestSchema
>;

// Creatify Boreal
export const FalCreatifyBorealRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(5000)
    .describe(
      "Direction for the visuals, spoken dialogue, sounds, and on-screen text. Structure it with `[VISUAL]`, `[SPEECH]`, `[SOUNDS]`, and `[TEXT]` sections for best results. English is the validated language."
    ),
  image_url: z
    .string()
    .nullable()
    .optional()
    .describe(
      "Optional reference image to animate. Guides identity, composition, and appearance; the output follows this image's aspect ratio."
    ),
  audio_url: z
    .string()
    .nullable()
    .optional()
    .describe(
      "Optional driving audio (narration, dialogue, or a soundtrack). When provided it is preserved in the output instead of generated speech."
    ),
  negative_prompt: z
    .string()
    .default("")
    .describe("Content or artifacts to avoid in the generated video."),
  resolution: z
    .enum(["720p", "1080p", "2k"])
    .default("720p")
    .describe(
      "Delivery tier. `2k` is 2016 px on the long edge for 16:9 and 9:16, and the 1440p row for 1:1, 4:3 and 3:4."
    ),
  aspect_ratio: z
    .enum(["auto", "16:9", "9:16", "1:1", "4:3", "3:4"])
    .default("auto")
    .describe(
      "Frame ratio. `auto` follows the reference image's own ratio, and is landscape (16:9) when there is no image. A named ratio renders that ratio; with an image it centre-crops the image to it."
    ),
  duration: z
    .number()
    .min(1)
    .max(20)
    .default(10)
    .describe(
      "Length of the generated video in seconds at 24 FPS, rounded by the model to the nearest legal frame count (5 s -> 121 frames, 10 s -> 241, 15 s -> 361). With `audio_url`, the first `duration` seconds of the audio are used; shorter audio is padded with silence."
    ),
  manifest_disclosure: z
    .boolean()
    .default(false)
    .describe(
      "Add a visible `AI-generated` disclosure label to the video. Invisible C2PA metadata and watermarking are always applied."
    ),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe("Authorized callers may set false to request relaxed screening."),
});
export type FalCreatifyBorealRequest = z.input<
  typeof FalCreatifyBorealRequestSchema
>;
export type FalCreatifyBorealRequestInput = FalCreatifyBorealRequest;
export type FalCreatifyBorealParsedRequest = z.output<
  typeof FalCreatifyBorealRequestSchema
>;

// OpenRouter Decisions model IDs retain their vendor/name grammar.
const FalOpenrouterDecisionsModelAliasSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:[.-][a-z0-9]+)*\/[a-z0-9]+(?:[._:-][a-z0-9]+)*$/);
export const FalOpenrouterRouterDecisionsRequestSchema = z
  .object({
    state: z
      .union([
        z.string(),
        z.record(z.string(), z.unknown()),
        z.array(z.unknown()),
      ])
      .describe(
        "Text, structured JSON, or an array mixing text strings with OpenRouter media parts: image_url, input_audio, and video_url. Images and videos use base64 data URLs; input_audio uses raw base64 data and a format. Media support and limits depend on the selected Decisions model. See https://openrouter.ai/docs/guides/community/multimodal-decisions."
      ),
    image_urls: z
      .union([z.array(z.string()), z.null()])
      .describe(
        "Optional image URLs or base64 image data URLs appended to state. Public images are downloaded and encoded inline for OpenRouter. Inline images are limited to 16 MiB per image. Up to 128 convenience images and 32 MiB of total encoded image data (including data URL metadata) are allowed per request. The selected Decisions model must support images."
      )
      .optional(),
    questions: z
      .record(
        z.string(),
        z.discriminatedUnion("type", [
          z.object({
            type: z.literal("noul"),
            instructions: z
              .union([
                z.string(),
                z.record(z.string(), z.unknown()),
                z.array(z.unknown()),
              ])
              .describe(
                "The yes/no question, as text or structured multimodal content."
              ),
            criteria: z
              .union([
                z.object({
                  true: z
                    .union([
                      z.string(),
                      z.record(z.string(), z.unknown()),
                      z.array(z.unknown()),
                    ])
                    .describe("What should count as a yes/true outcome."),
                  false: z
                    .union([
                      z.string(),
                      z.record(z.string(), z.unknown()),
                      z.array(z.unknown()),
                    ])
                    .describe("What should count as a no/false outcome."),
                }),
                z.null(),
              ])
              .describe(
                "Optional descriptions clarifying true and false outcomes."
              )
              .optional(),
          }),
          z.object({
            type: z.literal("choice"),
            instructions: z
              .union([
                z.string(),
                z.record(z.string(), z.unknown()),
                z.array(z.unknown()),
              ])
              .describe(
                "The question, as text or structured multimodal content."
              ),
            criteria: z
              .record(
                z.string(),
                z.union([
                  z.string(),
                  z.record(z.string(), z.unknown()),
                  z.array(z.unknown()),
                  z.null(),
                ])
              )
              .refine((value) => Object.keys(value).length >= 2, {
                message: "Must contain at least 2 entries",
              })
              .refine((value) => Object.keys(value).length <= 255, {
                message: "Must contain at most 255 entries",
              })
              .describe(
                "Answer options mapped to descriptions of each option."
              ),
          }),
          z.object({
            type: z.literal("score"),
            instructions: z
              .union([
                z.string(),
                z.record(z.string(), z.unknown()),
                z.array(z.unknown()),
              ])
              .describe(
                "The property to score, as text or structured multimodal content."
              ),
            criteria: z
              .array(
                z.union([
                  z.string(),
                  z.record(z.string(), z.unknown()),
                  z.array(z.unknown()),
                ])
              )
              .min(2)
              .max(10)
              .describe(
                "Ordered level descriptions, from the low end to the high end."
              ),
          }),
        ])
      )
      .refine((value) => Object.keys(value).length >= 1, {
        message: "Must contain at least 1 entries",
      })
      .describe(
        "Questions keyed by caller-defined IDs. Each question is evaluated independently against the same state."
      ),
    model: z
      .enum(["typesafe/jev-1.13"])
      .or(FalOpenrouterDecisionsModelAliasSchema)
      .default("typesafe/jev-1.13")
      .describe(
        "Any OpenRouter Decisions model ID or alias. Choose a model that supports the supplied input modalities."
      ),
    session_id: z
      .union([z.string().max(256), z.null()])
      .describe("Identifier for grouping related decision requests.")
      .optional(),
    enable_safety_checker: z
      .boolean()
      .default(true)
      .describe(
        "Authorized callers may set false to request relaxed screening."
      ),
  })
  .strict();
export type FalOpenrouterRouterDecisionsRequest = z.input<
  typeof FalOpenrouterRouterDecisionsRequestSchema
>;
export type FalOpenrouterRouterDecisionsRequestInput =
  FalOpenrouterRouterDecisionsRequest;
export type FalOpenrouterRouterDecisionsParsedRequest = z.output<
  typeof FalOpenrouterRouterDecisionsRequestSchema
>;

// One SO-101 joint row: shoulder pan, shoulder lift, elbow flex, wrist flex,
// wrist roll (degrees) and gripper (percent).
const FalFlux3ActionSo101JointRowSchema = z.array(z.number()).min(6).max(6);

// FLUX 3 Action SO-101 robot action: live OpenAPI 2026-10-16.
// Docs: https://fal.ai/models/fal-ai/flux-3-action/so101/api
// Free 422 probes (2026-10-16) returned three pairing rules as field errors,
// beyond the OpenAPI's "Requires" notes: the two histories come together, the
// two history frames come together, and the frames need both histories.
export const FalFlux3ActionSo101RequestSchema = z
  .object({
    prompt: z
      .string()
      .min(1)
      .max(2000)
      .describe("Natural-language task instruction for the robot."),
    scene_image_url: z
      .string()
      .describe(
        "Current frame from the fixed scene camera (tiled left). Resized to 256x256."
      ),
    wrist_image_url: z
      .string()
      .describe(
        "Current frame from the wrist camera (tiled right). Resized to 256x256."
      ),
    state: FalFlux3ActionSo101JointRowSchema.describe(
      "Measured state: shoulder pan, shoulder lift, elbow flex, wrist flex, wrist roll (degrees), gripper (percent)."
    ),
    state_history: z
      .array(FalFlux3ActionSo101JointRowSchema)
      .min(7)
      .max(7)
      .nullable()
      .optional()
      .describe(
        "Measured states at the 7 control ticks (30 Hz) before `state`, oldest first. Requires `command_history`. Omit for a fresh episode."
      ),
    command_history: z
      .array(FalFlux3ActionSo101JointRowSchema)
      .min(8)
      .max(8)
      .nullable()
      .optional()
      .describe(
        "Absolute commands in effect at each of the 8 observation ticks, oldest first; the last row is the most recent command sent. Requires `state_history`."
      ),
    history_scene_image_url: z
      .string()
      .nullable()
      .optional()
      .describe(
        "Scene frame from the oldest history tick (7 ticks before now). Requires `state_history`. Defaults to the current frame."
      ),
    history_wrist_image_url: z
      .string()
      .nullable()
      .optional()
      .describe(
        "Wrist frame from the oldest history tick. Requires `state_history`."
      ),
    num_inference_steps: z
      .number()
      .int()
      .min(1)
      .max(8)
      .default(4)
      .describe("Euler denoising steps. The checkpoint was validated at 4."),
    guidance_scale: z
      .number()
      .min(1)
      .max(10)
      .default(3)
      .describe(
        "Classifier-free guidance on video and action; 1.0 disables CFG."
      ),
    seed: z
      .number()
      .int()
      .nullable()
      .optional()
      .describe(
        "Sampling seed. Omit for a random seed; the reference evaluation seed is 0 for DROID and 42 for SO-101."
      ),
  })
  .refine((v) => (v.state_history == null) === (v.command_history == null), {
    message: "state_history and command_history must be provided together",
    path: ["command_history"],
  })
  .refine(
    (v) =>
      (v.history_scene_image_url == null) ===
      (v.history_wrist_image_url == null),
    {
      message:
        "history_scene_image_url and history_wrist_image_url must be provided together",
      path: ["history_wrist_image_url"],
    }
  )
  .refine(
    (v) =>
      (v.history_scene_image_url == null &&
        v.history_wrist_image_url == null) ||
      (v.state_history != null && v.command_history != null),
    {
      message: "history images require state_history and command_history",
      path: ["history_wrist_image_url"],
    }
  );
export type FalFlux3ActionSo101Request = z.input<
  typeof FalFlux3ActionSo101RequestSchema
>;
export type FalFlux3ActionSo101RequestInput = FalFlux3ActionSo101Request;
export type FalFlux3ActionSo101ParsedRequest = z.output<
  typeof FalFlux3ActionSo101RequestSchema
>;

// Grok Voice one-shot speech reply and its typed server-side tools.
const FalXaiGrokSearchLocationSchema = z
  .object({
    timezone: z
      .string()
      .min(1)
      .max(128)
      .nullable()
      .describe("IANA timezone name, for example America/New_York.")
      .default(null),
    city: z
      .string()
      .min(1)
      .max(128)
      .nullable()
      .describe("City used to localize web-search results.")
      .default(null),
    country: z
      .string()
      .min(1)
      .max(128)
      .nullable()
      .describe("Country used to localize web-search results.")
      .default(null),
    region: z
      .string()
      .min(1)
      .max(128)
      .nullable()
      .describe("Region used to localize web-search results.")
      .default(null),
  })
  .strict();

const FalXaiGrokWebSearchToolSchema = z
  .object({
    allowed_domains: z
      .array(
        z
          .string()
          .regex(
            /^[^:/]+$/,
            "Domains must contain a hostname only, without protocol or path."
          )
      )
      .min(1)
      .max(5)
      .nullable()
      .describe(
        "Restrict results to at most five domains, without protocol or path."
      )
      .default(null),
    excluded_domains: z
      .array(
        z
          .string()
          .regex(
            /^[^:/]+$/,
            "Domains must contain a hostname only, without protocol or path."
          )
      )
      .min(1)
      .max(5)
      .nullable()
      .describe(
        "Exclude results from at most five domains, without protocol or path."
      )
      .default(null),
    enabled: z
      .boolean()
      .describe(
        "Whether to include web_search in session.tools. Disabled by default; set true to let the agent search the web."
      )
      .default(false),
    location: FalXaiGrokSearchLocationSchema.nullable()
      .describe("Optional location used to localize search results.")
      .default(null),
    enable_image_understanding: z
      .boolean()
      .nullable()
      .describe("Allow the agent to inspect images found during web search.")
      .default(null),
  })
  .strict()
  .describe("Configuration for one xAI web_search tool declaration.")
  .refine((v) => v.allowed_domains == null || v.excluded_domains == null, {
    message: "allowed_domains and excluded_domains are mutually exclusive.",
  });

const FalXaiGrokXSearchToolSchema = z
  .object({
    from_date: z
      .string()
      .date()
      .nullable()
      .describe("Earliest post date, as ISO YYYY-MM-DD.")
      .default(null),
    allowed_x_handles: z
      .array(z.string())
      .min(1)
      .max(20)
      .nullable()
      .describe("Restrict results to posts from at most 20 X handles.")
      .default(null),
    excluded_x_handles: z
      .array(z.string())
      .min(1)
      .max(20)
      .nullable()
      .describe("Exclude posts from at most 20 X handles.")
      .default(null),
    enabled: z
      .boolean()
      .describe(
        "Whether to include x_search in session.tools. Disabled by default; set true to let the agent search X posts."
      )
      .default(false),
    enable_video_understanding: z
      .boolean()
      .nullable()
      .describe("Allow the agent to inspect videos found on X.")
      .default(null),
    to_date: z
      .string()
      .date()
      .nullable()
      .describe("Latest post date, as ISO YYYY-MM-DD.")
      .default(null),
    enable_image_understanding: z
      .boolean()
      .nullable()
      .describe("Allow the agent to inspect images found on X.")
      .default(null),
  })
  .strict()
  .describe("Configuration for one xAI x_search tool declaration.")
  .refine((v) => v.allowed_x_handles == null || v.excluded_x_handles == null, {
    message: "allowed_x_handles and excluded_x_handles are mutually exclusive.",
  })
  .refine(
    (v) => v.from_date == null || v.to_date == null || v.from_date <= v.to_date,
    {
      message: "from_date must be on or before to_date.",
    }
  );

const FalXaiGrokRemoteMCPToolSchema = z
  .object({
    server_description: z
      .string()
      .max(2000)
      .nullable()
      .describe("Description of the capabilities exposed by this server.")
      .default(null),
    allowed_tools: z
      .array(z.string())
      .min(1)
      .nullable()
      .describe("Optional allow-list of tool names exposed from this server.")
      .default(null),
    authorization: z
      .string()
      .nullable()
      .describe("Sensitive authorization value forwarded only to xAI.")
      .default(null),
    enabled: z.boolean().describe("False omits this server.").default(true),
    server_label: z
      .string()
      .min(1)
      .max(128)
      .describe("Label xAI uses to identify and prefix this server's tools."),
    server_url: z
      .string()
      .url()
      .regex(/^https?:\/\//, "URL scheme should be http or https")
      .min(1)
      .describe(
        "Caller-selected HTTP(S) MCP endpoint. xAI makes the remote connection and supports Streaming HTTP/SSE transports. Use at your own risk; fal does not connect to or SSRF-fetch this URL."
      ),
    headers: z
      .record(z.string(), z.string())
      .nullable()
      .describe("Sensitive MCP request headers forwarded only to xAI.")
      .default(null),
  })
  .strict()
  .describe(
    "A caller-selected remote MCP server that xAI will connect to.\n\nUse at your own risk. The connection is made by xAI's infrastructure,\nnot by fal; choosing this tool explicitly accepts that trust boundary.\nAuthentication and headers are masked in fal error metadata and logs."
  );

const FalXaiGrokToolsConfigurationSchema = z
  .object({
    web_search: FalXaiGrokWebSearchToolSchema.describe(
      "xAI-managed web search; off unless enabled is set true."
    ).default({
      allowed_domains: null,
      excluded_domains: null,
      enabled: false,
      location: null,
      enable_image_understanding: null,
    }),
    x_search: FalXaiGrokXSearchToolSchema.describe(
      "xAI-managed X search; off unless enabled is set true."
    ).default({
      from_date: null,
      allowed_x_handles: null,
      excluded_x_handles: null,
      enabled: false,
      enable_video_understanding: null,
      to_date: null,
      enable_image_understanding: null,
    }),
    mcp_servers: z
      .array(FalXaiGrokRemoteMCPToolSchema)
      .describe("Remote MCP servers that xAI connects to and executes.")
      .optional(),
  })
  .strict()
  .describe(
    "Typed xAI tools supported by this app's convenience configuration.\n\nEvery tool is disabled in the default configuration: the searches must\nbe switched on via their ``enabled`` flags and ``mcp_servers`` starts\nempty. ``file_search`` / collections are intentionally absent and\nunsupported due to Zero Data Retention (ZDR) requirements. Caller-side\nfunction tools are likewise absent from the typed configuration — they\nrequire a client that answers callback events over /realtime, so they\nremain available only to raw ``session.update`` passthrough clients.\nRaw realtime passthrough stays generic except that ZDR-incompatible\ntool declarations are rejected in-band."
  );

export const FalXaiGrokVoiceRequestSchema = z.object({
  voice: z
    .enum([
      "carina",
      "zagan",
      "helix",
      "orion",
      "luna",
      "iris",
      "altair",
      "zenith",
      "perseus",
      "helios",
      "lux",
      "kepler",
      "rigel",
      "cosmo",
      "celeste",
      "ursa",
      "sirius",
      "lumen",
      "castor",
      "naksh",
      "atlas",
      "aurora",
      "liora",
      "ara",
      "eve",
      "leo",
      "rex",
      "sal",
    ])
    .nullable()
    .describe(
      "Built-in xAI voice for the agent's reply. Uses Grok's default voice when omitted."
    )
    .optional(),
  tools: FalXaiGrokToolsConfigurationSchema.describe(
    "Server-side tools available to the agent. Web, X, and remote MCP tools are supported; every tool is disabled by default. file_search/collections are unsupported by the typed configuration due to ZDR."
  ).prefault({
    web_search: { enabled: false },
    x_search: { enabled: false },
    mcp_servers: [],
  }),
  prompt: z
    .string()
    .max(20000)
    .nullable()
    .describe(
      "Optional system instructions describing the agent's persona and conversation context. Uses Grok's default persona when omitted."
    )
    .optional(),
  enable_safety_checker: z
    .boolean()
    .describe("Authorized callers may set false to request relaxed screening.")
    .default(true),
  audio_url: z
    .string()
    .describe(
      "URL of the audio containing the user's speech. The Grok agent listens to it and replies with speech. Most common audio formats are supported; the audio is converted to 16-bit 24 kHz mono PCM before being sent to Grok. Maximum duration 10 minutes, maximum file size 50 MB."
    ),
});
export type FalXaiGrokVoiceRequest = z.input<
  typeof FalXaiGrokVoiceRequestSchema
>;
export type FalXaiGrokVoiceRequestInput = FalXaiGrokVoiceRequest;
export type FalXaiGrokVoiceParsedRequest = z.output<
  typeof FalXaiGrokVoiceRequestSchema
>;

// Pixelcut Looping Video
export const FalPixelcutLoopingVideoRequestSchema = z.object({
  image_url: z
    .string()
    .describe("Input image the video starts and ends on (JPEG, PNG, or WebP)"),
  prompt: z
    .string()
    .max(4000)
    .default("")
    .describe(
      "Optional creative direction for the motion. Camera stays locked regardless."
    ),
  duration: z
    .number()
    .int()
    .min(5)
    .max(15)
    .default(5)
    .describe("Video duration in seconds"),
  resolution: z
    .enum(["480p", "768p", "1080p"])
    .default("1080p")
    .describe("Output resolution"),
  motion: z
    .enum(["subtle", "spin"])
    .default("subtle")
    .describe(
      "Motion style: subtle for gentle ambient movement, spin for one full 360-degree revolution ending on the source frame"
    ),
  include_audio: z
    .boolean()
    .default(false)
    .describe(
      "Keep the generated audio track (off by default; the loop is silent)"
    ),
});
export type FalPixelcutLoopingVideoRequest = z.input<
  typeof FalPixelcutLoopingVideoRequestSchema
>;
export type FalPixelcutLoopingVideoRequestInput =
  FalPixelcutLoopingVideoRequest;
export type FalPixelcutLoopingVideoParsedRequest = z.output<
  typeof FalPixelcutLoopingVideoRequestSchema
>;

// PixVerse VibeMV music video
export const FalPixverseMusicVideoVibemvRequestSchema = z.object({
  audio_url: z
    .string()
    .describe("URL of an MP3 or WAV file between 10 seconds and 6 minutes."),
  image_url: z
    .string()
    .nullable()
    .describe("Optional character reference image URL.")
    .optional(),
  style_image_url: z
    .string()
    .nullable()
    .describe(
      "Optional style reference image URL. Only used with the Custom style."
    )
    .optional(),
  music_style: z
    .enum([
      "Pop",
      "Rock",
      "Hip Hop",
      "R&B",
      "Jazz",
      "Reggae",
      "Country",
      "Folk",
      "Electronic",
      "Classical",
      "Soul",
      "Funk",
      "Metal",
      "Ambient",
      "Others",
    ])
    .nullable()
    .describe("Optional musical genre used to guide the visuals.")
    .optional(),
  style: z
    .enum([
      "Custom",
      "Cinematic",
      "Lo-fi",
      "Dreamscape",
      "Woolen Felt",
      "Candy",
      "Golden Age",
      "Voxel",
      "Retro Game",
      "Claymation",
      "Woodland Tale",
      "Impressionism",
      "Decadence",
      "Futuristic",
      "Chromatic Clash",
      "Holiday",
    ])
    .default("Cinematic")
    .describe("Visual style for the music video."),
  aspect_ratio: z
    .enum(["16:9", "9:16", "1:1", "4:3", "3:4"])
    .default("16:9")
    .describe("Aspect ratio of the generated video."),
  resolution: z
    .enum(["720p", "1080p"])
    .default("720p")
    .describe("Resolution of the generated video."),
  lyrics: z
    .string()
    .max(5000)
    .nullable()
    .describe("Optional lyrics to display as subtitles.")
    .optional(),
  lip_sync_switch: z
    .boolean()
    .default(false)
    .describe(
      "Enable lip sync so characters mouth the vocals. Works best with a character reference image."
    ),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe("Authorized callers may set false to request relaxed screening."),
});
export type FalPixverseMusicVideoVibemvRequest = z.input<
  typeof FalPixverseMusicVideoVibemvRequestSchema
>;
export type FalPixverseMusicVideoVibemvRequestInput =
  FalPixverseMusicVideoVibemvRequest;
export type FalPixverseMusicVideoVibemvParsedRequest = z.output<
  typeof FalPixverseMusicVideoVibemvRequestSchema
>;

// Docs: https://fal.ai/models/pixverse/v7/text-to-video/api
export const FalPixverseV7TextToVideoRequestSchema = z.object({
  // The card limits the prompt to 20,000 characters, but fal's validator
  // accepted a 20,001-character prompt in a free probe on 2026-12-15, so the
  // limit stays prose.
  prompt: z
    .string()
    .describe(
      "Scene, subject actions and camera movement to generate. The card limits it to 20,000 characters."
    ),
  resolution: z
    .enum(["480p", "720p", "1080p", "2k"])
    .default("720p")
    .describe("Output resolution."),
  aspect_ratio: z
    .enum(["16:9", "4:3", "3:2", "21:9", "1:1", "9:16", "3:4", "2:3"])
    .default("16:9")
    .describe("Output aspect ratio."),
  duration: z
    .number()
    .int()
    .min(3)
    .max(60)
    .default(5)
    .describe("Output seconds, 3 to 60."),
  seed: z
    .number()
    .int()
    .nullable()
    .describe("Same seed and prompt give the same video.")
    .optional(),
  generate_audio_switch: z
    .boolean()
    .default(false)
    .describe("Generate audio (background music, sound effects, dialogue)."),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe("Authorized callers may set false to request relaxed screening."),
});
export type FalPixverseV7TextToVideoRequest = z.input<
  typeof FalPixverseV7TextToVideoRequestSchema
>;
export type FalPixverseV7TextToVideoRequestInput =
  FalPixverseV7TextToVideoRequest;
export type FalPixverseV7TextToVideoParsedRequest = z.output<
  typeof FalPixverseV7TextToVideoRequestSchema
>;

// Docs: https://fal.ai/models/pixverse/v7/image-to-video/api
// The input image sets the aspect ratio, so there is no aspect_ratio (fal's
// validator ignored one in a free probe on 2026-12-16). The prompt is optional
// and nullable; the other settings match text-to-video.
export const FalPixverseV7ImageToVideoRequestSchema =
  FalPixverseV7TextToVideoRequestSchema.omit({ aspect_ratio: true }).extend({
    prompt: z
      .string()
      .nullable()
      .describe(
        "Optional motion to generate. The card limits it to 20,000 characters."
      )
      .optional(),
    image_url: z
      .string()
      .describe(
        "URL of the image to animate. It sets the output aspect ratio."
      ),
  });
export type FalPixverseV7ImageToVideoRequest = z.input<
  typeof FalPixverseV7ImageToVideoRequestSchema
>;
export type FalPixverseV7ImageToVideoRequestInput =
  FalPixverseV7ImageToVideoRequest;
export type FalPixverseV7ImageToVideoParsedRequest = z.output<
  typeof FalPixverseV7ImageToVideoRequestSchema
>;

const FalPixverseV7RefNameSchema = z
  .string()
  .nullable()
  .describe(
    "A unique name for this reference. Use @ref_name in the prompt to refer to it."
  )
  .optional();

// Docs: https://fal.ai/models/pixverse/v7/reference-to-video/api
// The prompt calls each reference by @ref_name. The card asks for at least one
// image or video reference and the OpenAPI marks every list optional, so that
// rule stays prose. aspect_ratio adds "auto" (the default); the other settings
// match text-to-video.
export const FalPixverseV7ReferenceToVideoRequestSchema =
  FalPixverseV7TextToVideoRequestSchema.extend({
    prompt: z
      .string()
      .describe(
        "The role of each reference, called by @ref_name. The card limits it to 20,000 characters."
      ),
    aspect_ratio: z
      .enum(["auto", "16:9", "4:3", "3:2", "21:9", "1:1", "9:16", "3:4", "2:3"])
      .default("auto")
      .describe("Output aspect ratio. Auto lets the model choose."),
    image_references: z
      .array(
        z.object({
          image_url: z.string().describe("URL of the reference image."),
          ref_name: FalPixverseV7RefNameSchema,
        })
      )
      .max(30)
      .optional()
      .describe(
        "Up to 30 reference images. Provide at least one image or video reference."
      ),
    video_references: z
      .array(
        z.object({
          video_url: z
            .string()
            .describe(
              "URL of the reference video: MP4 or MOV, 3 to 30 seconds, at most 1920 px per side and 50 MB."
            ),
          ref_name: FalPixverseV7RefNameSchema,
        })
      )
      .max(5)
      .optional()
      .describe(
        "Up to 5 reference videos, each at least 3 seconds and 30 seconds combined. Their seconds bill beside the output's."
      ),
    audio_references: z
      .array(
        z.object({
          audio_url: z
            .string()
            .describe(
              "URL of the reference audio: MP3, M4A or WAV, 3 to 30 seconds, at most 15 MB."
            ),
          ref_name: FalPixverseV7RefNameSchema,
        })
      )
      .max(5)
      .optional()
      .describe(
        "Up to 5 reference audio clips, each at least 3 seconds and 30 seconds combined."
      ),
  });
export type FalPixverseV7ReferenceToVideoRequest = z.input<
  typeof FalPixverseV7ReferenceToVideoRequestSchema
>;
export type FalPixverseV7ReferenceToVideoRequestInput =
  FalPixverseV7ReferenceToVideoRequest;
export type FalPixverseV7ReferenceToVideoParsedRequest = z.output<
  typeof FalPixverseV7ReferenceToVideoRequestSchema
>;

// MiniMax H3 Max VHS styled text-to-video
export const FalMinimaxH3MaxStylesVhsRequestSchema = z
  .object({
    prompt: z
      .string()
      .min(1)
      .max(49910)
      .describe(
        "Describe the scene, action, camera and sound. VHS style and tape damage are applied automatically."
      ),
    image_url: z
      .string()
      .nullable()
      .describe(
        "Optional first-frame image. Use a 4:3 image for the classic VHS frame; the image's aspect ratio determines the output canvas."
      )
      .optional(),
    damage_level: z
      .enum(["light", "medium", "heavy"])
      .default("medium")
      .describe(
        "Tape wear: light adds subtle analog noise, medium adds visible damage, and heavy adds strong tracking errors and distortion."
      ),
    duration: z
      .number()
      .int()
      .min(5)
      .max(15)
      .default(5)
      .describe("Requested video duration in seconds."),
    aspect_ratio: z
      .enum(["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])
      .default("16:9")
      .describe(
        "Video aspect ratio for text-only generation. Ignored when image_url is provided."
      ),
    seed: z
      .number()
      .int()
      .nullable()
      .describe("Random seed. Omit to choose one automatically.")
      .optional(),
  })
  .strict();
export type FalMinimaxH3MaxStylesVhsRequest = z.input<
  typeof FalMinimaxH3MaxStylesVhsRequestSchema
>;
export type FalMinimaxH3MaxStylesVhsRequestInput =
  FalMinimaxH3MaxStylesVhsRequest;
export type FalMinimaxH3MaxStylesVhsParsedRequest = z.output<
  typeof FalMinimaxH3MaxStylesVhsRequestSchema
>;

// MiniMax H3 Max Retro Toon 70s styled text-to-video
export const FalMinimaxH3MaxStylesRetroToon70sRequestSchema = z
  .object({
    prompt: z
      .string()
      .min(1)
      .max(49864)
      .describe(
        "Describe the scene, action, camera and sound. The retro 1970s hand-painted animation style is applied automatically."
      ),
    image_url: z
      .string()
      .nullable()
      .describe(
        "Optional first-frame image. Use painted-style artwork for the most consistent look; the image's aspect ratio determines the output canvas."
      )
      .optional(),
    duration: z
      .number()
      .int()
      .min(5)
      .max(15)
      .default(5)
      .describe("Requested video duration in seconds."),
    aspect_ratio: z
      .enum(["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])
      .default("16:9")
      .describe(
        "Video aspect ratio for text-only generation. Ignored when image_url is provided."
      ),
    seed: z
      .number()
      .int()
      .nullable()
      .describe("Random seed. Omit to choose one automatically.")
      .optional(),
  })
  .strict();
export type FalMinimaxH3MaxStylesRetroToon70sRequest = z.input<
  typeof FalMinimaxH3MaxStylesRetroToon70sRequestSchema
>;
export type FalMinimaxH3MaxStylesRetroToon70sRequestInput =
  FalMinimaxH3MaxStylesRetroToon70sRequest;
export type FalMinimaxH3MaxStylesRetroToon70sParsedRequest = z.output<
  typeof FalMinimaxH3MaxStylesRetroToon70sRequestSchema
>;

// MiniMax H3 Max Low Poly styled text-to-video
export const FalMinimaxH3MaxStylesLowPolyRequestSchema = z
  .object({
    prompt: z
      .string()
      .min(1)
      .max(49914)
      .describe(
        "Describe the scene, action, camera and sound. The retro low-poly 3D style is applied automatically."
      ),
    image_url: z
      .string()
      .nullable()
      .describe(
        "Optional first-frame image. Use low-poly or retro 3D artwork for the most consistent look; the image's aspect ratio determines the output canvas."
      )
      .optional(),
    duration: z
      .number()
      .int()
      .min(5)
      .max(15)
      .default(5)
      .describe("Requested video duration in seconds."),
    aspect_ratio: z
      .enum(["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])
      .default("16:9")
      .describe(
        "Video aspect ratio for text-only generation. Ignored when image_url is provided."
      ),
    seed: z
      .number()
      .int()
      .nullable()
      .describe("Random seed. Omit to choose one automatically.")
      .optional(),
  })
  .strict();
export type FalMinimaxH3MaxStylesLowPolyRequest = z.input<
  typeof FalMinimaxH3MaxStylesLowPolyRequestSchema
>;
export type FalMinimaxH3MaxStylesLowPolyRequestInput =
  FalMinimaxH3MaxStylesLowPolyRequest;
export type FalMinimaxH3MaxStylesLowPolyParsedRequest = z.output<
  typeof FalMinimaxH3MaxStylesLowPolyRequestSchema
>;

// MiniMax H3 Max Hand Drawn styled text-to-video
export const FalMinimaxH3MaxStylesHandDrawnRequestSchema = z
  .object({
    prompt: z
      .string()
      .min(1)
      .max(49868)
      .describe(
        "Describe the scene, action, camera and sound. The Hand drawn style is applied automatically."
      ),
    image_url: z
      .string()
      .nullable()
      .describe(
        "Optional first-frame image. Use pencil artwork for the most consistent look; the image's aspect ratio determines the output canvas."
      )
      .optional(),
    duration: z
      .number()
      .int()
      .min(5)
      .max(15)
      .default(5)
      .describe("Requested video duration in seconds."),
    aspect_ratio: z
      .enum(["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])
      .default("16:9")
      .describe(
        "Video aspect ratio for text-only generation. Ignored when image_url is provided."
      ),
    seed: z
      .number()
      .int()
      .nullable()
      .describe("Random seed. Omit to choose one automatically.")
      .optional(),
  })
  .strict();
export type FalMinimaxH3MaxStylesHandDrawnRequest = z.input<
  typeof FalMinimaxH3MaxStylesHandDrawnRequestSchema
>;
export type FalMinimaxH3MaxStylesHandDrawnRequestInput =
  FalMinimaxH3MaxStylesHandDrawnRequest;
export type FalMinimaxH3MaxStylesHandDrawnParsedRequest = z.output<
  typeof FalMinimaxH3MaxStylesHandDrawnRequestSchema
>;

// MiniMax H3 Max 16-bit Pixel styled text-to-video
export const FalMinimaxH3MaxStylesSixteenBitPixelRequestSchema = z
  .object({
    prompt: z
      .string()
      .min(1)
      .max(49815)
      .describe(
        "Describe the scene, action, camera and sound. The 16-bit pixel style is applied automatically."
      ),
    image_url: z
      .string()
      .nullable()
      .describe(
        "Optional first-frame image. Use pixel artwork for the most consistent style. When provided, its aspect ratio determines the output canvas."
      )
      .optional(),
    duration: z
      .number()
      .int()
      .min(5)
      .max(15)
      .default(5)
      .describe("Requested video duration in seconds."),
    aspect_ratio: z
      .enum(["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])
      .default("16:9")
      .describe(
        "Video aspect ratio for text-only generation. Ignored when image_url is provided."
      ),
    seed: z
      .number()
      .int()
      .nullable()
      .describe("Random seed. Omit to choose one automatically.")
      .optional(),
  })
  .strict();
export type FalMinimaxH3MaxStylesSixteenBitPixelRequest = z.input<
  typeof FalMinimaxH3MaxStylesSixteenBitPixelRequestSchema
>;
export type FalMinimaxH3MaxStylesSixteenBitPixelRequestInput =
  FalMinimaxH3MaxStylesSixteenBitPixelRequest;
export type FalMinimaxH3MaxStylesSixteenBitPixelParsedRequest = z.output<
  typeof FalMinimaxH3MaxStylesSixteenBitPixelRequestSchema
>;

// Bytedance Seedance 2.0 US text-to-video
export const FalBytedanceSeedance2p0UsTextToVideoRequestSchema = z.object({
  prompt: z.string().describe("The text prompt used to generate the video"),
  resolution: z
    .enum(["480p", "720p", "1080p", "4k"])
    .default("720p")
    .describe(
      "Video resolution - 480p for faster generation, 720p for balance, 1080p for high quality, 4k for highest quality."
    ),
  duration: z
    .enum([
      "auto",
      "4",
      "5",
      "6",
      "7",
      "8",
      "9",
      "10",
      "11",
      "12",
      "13",
      "14",
      "15",
    ])
    .default("auto")
    .describe(
      "Duration of the video in seconds. Supports 4 to 15 seconds, or auto to let the model decide based on the prompt."
    ),
  aspect_ratio: z
    .enum(["auto", "21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])
    .default("auto")
    .describe(
      "The aspect ratio of the generated video. Use 16:9 for landscape, 9:16 for portrait/vertical, 1:1 for square, 21:9 for ultrawide cinematic, or auto to let the model decide."
    ),
  generate_audio: z
    .boolean()
    .default(true)
    .describe(
      "Whether to generate synchronized audio for the video, including sound effects, ambient sounds, and lip-synced speech."
    ),
  bitrate_mode: z
    .enum(["standard", "high"])
    .default("standard")
    .describe(
      "Output bitrate mode. 'high' requests a higher-quality, larger-file encode from the model; 'standard' uses the default bitrate."
    ),
  codec: z
    .enum(["auto", "H264", "H265"])
    .default("auto")
    .describe(
      "'auto' retains default video codec behaviour; 'H264' uses H.264; 'H265' uses H.265."
    ),
  end_user_id: z
    .string()
    .nullable()
    .describe("The unique user ID of the end user.")
    .optional(),
});
export type FalBytedanceSeedance2p0UsTextToVideoRequest = z.input<
  typeof FalBytedanceSeedance2p0UsTextToVideoRequestSchema
>;
export type FalBytedanceSeedance2p0UsTextToVideoRequestInput =
  FalBytedanceSeedance2p0UsTextToVideoRequest;
export type FalBytedanceSeedance2p0UsTextToVideoParsedRequest = z.output<
  typeof FalBytedanceSeedance2p0UsTextToVideoRequestSchema
>;

// Bytedance Seedance 2.0 US image-to-video
export const FalBytedanceSeedance2p0UsImageToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .describe(
      "The text prompt describing the desired motion and action for the video."
    ),
  image_url: z
    .string()
    .describe(
      "The URL of the starting frame image to animate. Supported formats: JPEG, PNG, WebP. Max 30 MB."
    ),
  end_image_url: z
    .string()
    .nullable()
    .optional()
    .describe(
      "The URL of the image to use as the last frame of the video. When provided, the generated video will transition from the starting image to this ending image. Supported formats: JPEG, PNG, WebP. Max 30 MB."
    ),
  resolution: z
    .enum(["480p", "720p", "1080p", "4k"])
    .default("720p")
    .describe(
      "Video resolution - 480p for faster generation, 720p for balance, 1080p for high quality, 4k for highest quality."
    ),
  duration: z
    .enum([
      "auto",
      "4",
      "5",
      "6",
      "7",
      "8",
      "9",
      "10",
      "11",
      "12",
      "13",
      "14",
      "15",
    ])
    .default("auto")
    .describe(
      "Duration of the video in seconds. Supports 4 to 15 seconds, or auto to let the model decide based on the prompt."
    ),
  aspect_ratio: z
    .enum(["auto", "21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])
    .default("auto")
    .describe(
      "The aspect ratio of the generated video. Use 16:9 for landscape, 9:16 for portrait/vertical, 1:1 for square, 21:9 for ultrawide cinematic, or auto to infer from the input image."
    ),
  generate_audio: z
    .boolean()
    .default(true)
    .describe(
      "Whether to generate synchronized audio for the video, including sound effects, ambient sounds, and lip-synced speech."
    ),
  bitrate_mode: z
    .enum(["standard", "high"])
    .default("standard")
    .describe(
      "Output bitrate mode. 'high' requests a higher-quality, larger-file encode from the model; 'standard' uses the default bitrate."
    ),
  codec: z
    .enum(["auto", "H264", "H265"])
    .default("auto")
    .describe(
      "'auto' retains default video codec behaviour; 'H264' uses H.264; 'H265' uses H.265."
    ),
  end_user_id: z
    .string()
    .nullable()
    .describe("The unique user ID of the end user.")
    .optional(),
});
export type FalBytedanceSeedance2p0UsImageToVideoRequest = z.input<
  typeof FalBytedanceSeedance2p0UsImageToVideoRequestSchema
>;
export type FalBytedanceSeedance2p0UsImageToVideoRequestInput =
  FalBytedanceSeedance2p0UsImageToVideoRequest;
export type FalBytedanceSeedance2p0UsImageToVideoParsedRequest = z.output<
  typeof FalBytedanceSeedance2p0UsImageToVideoRequestSchema
>;

// Bytedance Seedance 2.0 US reference-to-video
export const FalBytedanceSeedance2p0UsReferenceToVideoRequestSchema = z
  .object({
    prompt: z.string().describe("The text prompt used to generate the video."),
    image_urls: z
      .array(z.string())
      .max(9)
      .optional()
      .describe(
        "Reference images to guide video generation. Refer to them in the prompt as @Image1, @Image2, etc. Supported formats: JPEG, PNG, WebP. Max 30 MB per image. Up to 9 images. Total files across all modalities must not exceed 12."
      ),
    video_urls: z
      .array(z.string())
      .max(3)
      .optional()
      .describe(
        "Reference videos to guide video generation. Refer to them in the prompt as @Video1, @Video2, etc. Supported formats: MP4, MOV. Up to 3 videos, combined duration must be between 2 and 15 seconds, total size under 50 MB. Each video must be between ~480p (640x640) and ~720p (834x1112) in resolution."
      ),
    audio_urls: z
      .array(z.string())
      .max(3)
      .optional()
      .describe(
        "Reference audio to guide video generation. Refer to them in the prompt as @Audio1, @Audio2, etc. Supported formats: MP3, WAV. Up to 3 files, combined duration must not exceed 15 seconds. Max 15 MB per file. At least one reference image or video is required."
      ),
    resolution: z
      .enum(["480p", "720p", "1080p", "4k"])
      .default("720p")
      .describe(
        "Video resolution - 480p for faster generation, 720p for balance, 1080p for high quality, 4k for highest quality."
      ),
    duration: z
      .enum([
        "auto",
        "4",
        "5",
        "6",
        "7",
        "8",
        "9",
        "10",
        "11",
        "12",
        "13",
        "14",
        "15",
      ])
      .default("auto")
      .describe(
        "Duration of the video in seconds. Supports 4 to 15 seconds, or auto to let the model decide based on the prompt."
      ),
    aspect_ratio: z
      .enum(["auto", "21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])
      .default("auto")
      .describe(
        "The aspect ratio of the generated video. Use 16:9 for landscape, 9:16 for portrait/vertical, 1:1 for square, 21:9 for ultrawide cinematic, or auto to let the model decide."
      ),
    generate_audio: z
      .boolean()
      .default(true)
      .describe(
        "Whether to generate synchronized audio for the video, including sound effects, ambient sounds, and lip-synced speech."
      ),
    bitrate_mode: z
      .enum(["standard", "high"])
      .default("standard")
      .describe(
        "Output bitrate mode. 'high' requests a higher-quality, larger-file encode from the model; 'standard' uses the default bitrate."
      ),
    codec: z
      .enum(["auto", "H264", "H265"])
      .default("auto")
      .describe(
        "'auto' retains default video codec behaviour; 'H264' uses H.264; 'H265' uses H.265."
      ),
    end_user_id: z
      .string()
      .nullable()
      .describe("The unique user ID of the end user.")
      .optional(),
  })
  // Both rules are documented in the field descriptions only; fal's 422
  // validator does not report them, so they are restated here.
  .refine(
    (v) =>
      (v.image_urls?.length ?? 0) +
        (v.video_urls?.length ?? 0) +
        (v.audio_urls?.length ?? 0) <=
      12,
    { message: "Total files across all modalities must not exceed 12" }
  )
  .refine(
    (v) =>
      (v.audio_urls?.length ?? 0) === 0 ||
      (v.image_urls?.length ?? 0) + (v.video_urls?.length ?? 0) > 0,
    {
      message: "Audio references require at least one image or video",
      path: ["audio_urls"],
    }
  );
export type FalBytedanceSeedance2p0UsReferenceToVideoRequest = z.input<
  typeof FalBytedanceSeedance2p0UsReferenceToVideoRequestSchema
>;
export type FalBytedanceSeedance2p0UsReferenceToVideoRequestInput =
  FalBytedanceSeedance2p0UsReferenceToVideoRequest;
export type FalBytedanceSeedance2p0UsReferenceToVideoParsedRequest = z.output<
  typeof FalBytedanceSeedance2p0UsReferenceToVideoRequestSchema
>;

// Bytedance Seedance 2.5 US text-to-video
export const FalBytedanceSeedance2p5UsTextToVideoRequestSchema = z.object({
  prompt: z.string().describe("The text prompt used to generate the video"),
  resolution: Seedance2p5ResolutionSchema.default("720p").describe(
    "Video resolution - 480p for faster generation, 720p for balance, 1080p for high quality, 4k for highest quality."
  ),
  draft: z
    .boolean()
    .default(false)
    .describe(
      "Generate a draft preview at 480p, overriding resolution. Returns a draft_id for completing the draft at 1080p or 4k within 14 days."
    ),
  duration: z
    .enum([
      "auto",
      "4",
      "5",
      "6",
      "7",
      "8",
      "9",
      "10",
      "11",
      "12",
      "13",
      "14",
      "15",
      "16",
      "17",
      "18",
      "19",
      "20",
      "21",
      "22",
      "23",
      "24",
      "25",
      "26",
      "27",
      "28",
      "29",
      "30",
    ])
    .default("auto")
    .describe(
      "Duration of the video in seconds. Supports 4 to 30 seconds, or auto to let the model decide based on the prompt."
    ),
  aspect_ratio: z
    .enum(["auto", "21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])
    .default("auto")
    .describe(
      "The aspect ratio of the generated video. Use 16:9 for landscape, 9:16 for portrait/vertical, 1:1 for square, 21:9 for ultrawide cinematic, or auto to let the model decide."
    ),
  generate_audio: z
    .boolean()
    .default(true)
    .describe(
      "Whether to generate synchronized audio for the video, including sound effects, ambient sounds, and lip-synced speech."
    ),
  bitrate_mode: z
    .enum(["standard", "high"])
    .default("standard")
    .describe(
      "Output bitrate mode. 'high' requests a higher-quality, larger-file encode from the model; 'standard' uses the default bitrate."
    ),
  codec: z
    .enum(["auto", "H264", "H265"])
    .default("auto")
    .describe(
      "'auto' retains default video codec behaviour; 'H264' uses H.264; 'H265' uses H.265."
    ),
  end_user_id: z
    .string()
    .nullable()
    .describe("The unique user ID of the end user.")
    .optional(),
});
export type FalBytedanceSeedance2p5UsTextToVideoRequest = z.input<
  typeof FalBytedanceSeedance2p5UsTextToVideoRequestSchema
>;
export type FalBytedanceSeedance2p5UsTextToVideoRequestInput =
  FalBytedanceSeedance2p5UsTextToVideoRequest;
export type FalBytedanceSeedance2p5UsTextToVideoParsedRequest = z.output<
  typeof FalBytedanceSeedance2p5UsTextToVideoRequestSchema
>;

// Bytedance Seedance 2.5 US image-to-video
export const FalBytedanceSeedance2p5UsImageToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .nullable()
    .optional()
    .describe(
      "The text prompt describing the desired motion and action for the video."
    ),
  image_url: z
    .string()
    .describe(
      "The URL of the starting frame image to animate. Supported formats: JPEG, PNG, WebP. Max 30 MB."
    ),
  end_image_url: z
    .string()
    .nullable()
    .optional()
    .describe(
      "The URL of the image to use as the last frame of the video. When provided, the generated video will transition from the starting image to this ending image. Supported formats: JPEG, PNG, WebP. Max 30 MB."
    ),
  resolution: Seedance2p5ResolutionSchema.default("720p").describe(
    "Video resolution - 480p for faster generation, 720p for balance, 1080p for high quality, 4k for highest quality."
  ),
  draft: z
    .boolean()
    .default(false)
    .describe(
      "Generate a draft preview at 480p, overriding resolution. Returns a draft_id for completing the draft at 1080p or 4k within 14 days."
    ),
  duration: z
    .enum([
      "auto",
      "4",
      "5",
      "6",
      "7",
      "8",
      "9",
      "10",
      "11",
      "12",
      "13",
      "14",
      "15",
      "16",
      "17",
      "18",
      "19",
      "20",
      "21",
      "22",
      "23",
      "24",
      "25",
      "26",
      "27",
      "28",
      "29",
      "30",
    ])
    .default("auto")
    .describe(
      "Duration of the video in seconds. Supports 4 to 30 seconds, or auto to let the model decide based on the prompt."
    ),
  // The live Input declares const "auto"; fal's validator does not enforce it.
  aspect_ratio: z
    .literal("auto")
    .default("auto")
    .describe(
      'The aspect ratio of the generated video. Always "auto" for image-to-video'
    ),
  generate_audio: z
    .boolean()
    .default(true)
    .describe(
      "Whether to generate synchronized audio for the video, including sound effects, ambient sounds, and lip-synced speech."
    ),
  bitrate_mode: z
    .enum(["standard", "high"])
    .default("standard")
    .describe(
      "Output bitrate mode. 'high' requests a higher-quality, larger-file encode from the model; 'standard' uses the default bitrate."
    ),
  codec: z
    .enum(["auto", "H264", "H265"])
    .default("auto")
    .describe(
      "'auto' retains default video codec behaviour; 'H264' uses H.264; 'H265' uses H.265."
    ),
  end_user_id: z
    .string()
    .nullable()
    .describe("The unique user ID of the end user.")
    .optional(),
});
export type FalBytedanceSeedance2p5UsImageToVideoRequest = z.input<
  typeof FalBytedanceSeedance2p5UsImageToVideoRequestSchema
>;
export type FalBytedanceSeedance2p5UsImageToVideoRequestInput =
  FalBytedanceSeedance2p5UsImageToVideoRequest;
export type FalBytedanceSeedance2p5UsImageToVideoParsedRequest = z.output<
  typeof FalBytedanceSeedance2p5UsImageToVideoRequestSchema
>;

// Bytedance Seedance 2.5 Flash image-to-video, from the live queue OpenAPI
// read 2026-11-25 (Seedance25FlashImageToVideoInput). It matches the
// standard 2.5 image-to-video Input without draft, and with resolution
// limited to 480p and 720p.
export const FalBytedanceSeedance2p5FlashImageToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .nullable()
    .optional()
    .describe(
      "The text prompt describing the desired motion and action for the video."
    ),
  image_url: z
    .string()
    .describe(
      "The URL of the starting frame image to animate. Supported formats: JPEG, PNG, WebP, BMP, TIFF, GIF, HEIC, HEIF. Max 30 MB."
    ),
  end_image_url: z
    .string()
    .nullable()
    .optional()
    .describe(
      "The URL of the image to use as the last frame of the video. When provided, the generated video will transition from the starting image to this ending image. Supported formats: JPEG, PNG, WebP, BMP, TIFF, GIF, HEIC, HEIF. Max 30 MB."
    ),
  resolution: z
    .enum(["480p", "720p"])
    .default("720p")
    .describe("Video resolution: 480p or 720p."),
  duration: z
    .enum([
      "auto",
      "4",
      "5",
      "6",
      "7",
      "8",
      "9",
      "10",
      "11",
      "12",
      "13",
      "14",
      "15",
      "16",
      "17",
      "18",
      "19",
      "20",
      "21",
      "22",
      "23",
      "24",
      "25",
      "26",
      "27",
      "28",
      "29",
      "30",
    ])
    .default("auto")
    .describe(
      "Duration of the video in seconds. Supports 4 to 30 seconds, or auto to let the model decide based on the prompt."
    ),
  // The live Input declares const "auto": the output follows the input image.
  aspect_ratio: z
    .literal("auto")
    .default("auto")
    .describe(
      'The aspect ratio of the generated video. Always "auto" for image-to-video'
    ),
  generate_audio: z
    .boolean()
    .default(true)
    .describe(
      "Whether to generate synchronized audio for the video, including sound effects, ambient sounds, and lip-synced speech."
    ),
  bitrate_mode: z
    .enum(["standard", "high"])
    .default("standard")
    .describe(
      "Output bitrate mode. 'high' requests a higher-quality, larger-file encode from the model; 'standard' uses the default bitrate."
    ),
  codec: z
    .enum(["auto", "H264", "H265"])
    .default("auto")
    .describe(
      "'auto' retains default video codec behaviour; 'H264' uses H.264; 'H265' uses H.265."
    ),
  output_format: z
    .enum(["mp4", "mov"])
    .default("mp4")
    .describe(
      "Output video format. 'mp4' is broadly compatible; 'mov' targets professional post-production but may not be supported by all players."
    ),
  return_last_frame: z
    .boolean()
    .default(false)
    .describe(
      "If true, also return the last frame of the generated video as an image."
    ),
  end_user_id: z
    .string()
    .nullable()
    .describe("The unique user ID of the end user.")
    .optional(),
});
export type FalBytedanceSeedance2p5FlashImageToVideoRequest = z.input<
  typeof FalBytedanceSeedance2p5FlashImageToVideoRequestSchema
>;
export type FalBytedanceSeedance2p5FlashImageToVideoRequestInput =
  FalBytedanceSeedance2p5FlashImageToVideoRequest;
export type FalBytedanceSeedance2p5FlashImageToVideoParsedRequest = z.output<
  typeof FalBytedanceSeedance2p5FlashImageToVideoRequestSchema
>;

// fal queue OpenAPI, Seedance25FlashReferenceToVideoInput (2026-11-25).
// The reference limits are published in the individual field descriptions.
export const FalBytedanceSeedance2p5FlashReferenceToVideoRequestSchema =
  z.object({
    prompt: z
      .string()
      .nullable()
      .optional()
      .describe("Describe the video to generate."),
    task: z
      .enum(["auto", "reference", "editing", "extension"])
      .default("reference")
      .describe(
        "Reference uses the supplied media as guidance. Editing modifies a reference video and sets aspect ratio and duration to auto. Extension continues a video and sets its aspect ratio to auto. Auto lets the model choose the task."
      ),
    image_urls: z
      .array(z.string())
      .max(10)
      .optional()
      .describe(
        "Up to 10 reference images, 30 MB each. Refer to them as @Image1, @Image2, etc."
      ),
    video_urls: z
      .array(z.string())
      .max(5)
      .optional()
      .describe(
        "Up to 5 reference videos, totaling up to 30.2 seconds. A single extension video may be up to 120 seconds, of which the last 30.2 seconds are used. Refer to them as @Video1, @Video2, etc."
      ),
    audio_urls: z
      .array(z.string())
      .max(5)
      .optional()
      .describe(
        "Up to 5 audio references, totaling up to 30.2 seconds. Refer to them as @Audio1, @Audio2, etc."
      ),
    resolution:
      FalBytedanceSeedance2p5FlashImageToVideoRequestSchema.shape.resolution,
    duration:
      FalBytedanceSeedance2p5FlashImageToVideoRequestSchema.shape.duration,
    aspect_ratio: Seedance2p5AspectRatioSchema.default("auto").describe(
      "Output aspect ratio. Auto lets the model choose."
    ),
    ...FalBytedanceSeedance2p5FlashImageToVideoRequestSchema.pick({
      generate_audio: true,
      bitrate_mode: true,
      codec: true,
      output_format: true,
      return_last_frame: true,
    }).shape,
    seed: z
      .number()
      .int()
      .nullable()
      .optional()
      .describe("Random seed for generation."),
    end_user_id:
      FalBytedanceSeedance2p5FlashImageToVideoRequestSchema.shape.end_user_id,
  });
export type FalBytedanceSeedance2p5FlashReferenceToVideoRequest = z.input<
  typeof FalBytedanceSeedance2p5FlashReferenceToVideoRequestSchema
>;
export type FalBytedanceSeedance2p5FlashReferenceToVideoRequestInput =
  FalBytedanceSeedance2p5FlashReferenceToVideoRequest;
export type FalBytedanceSeedance2p5FlashReferenceToVideoParsedRequest =
  z.output<typeof FalBytedanceSeedance2p5FlashReferenceToVideoRequestSchema>;

// fal queue OpenAPI, Seedance25FlashTextToVideoInput (2026-11-30).
// Prompt is required. Resolution is 480p or 720p. Duration is "auto" or a
// digit string from "4" to "30". There is no draft request field.
export const FalBytedanceSeedance2p5FlashTextToVideoRequestSchema = z.object({
  prompt: z.string().describe("The text prompt used to generate the video."),
  resolution:
    FalBytedanceSeedance2p5FlashImageToVideoRequestSchema.shape.resolution,
  duration:
    FalBytedanceSeedance2p5FlashImageToVideoRequestSchema.shape.duration,
  aspect_ratio: Seedance2p5AspectRatioSchema.default("auto").describe(
    "The aspect ratio of the generated video. Use 16:9 for landscape, 9:16 for portrait, 1:1 for square, 21:9 for ultrawide, or auto to let the model decide."
  ),
  ...FalBytedanceSeedance2p5FlashImageToVideoRequestSchema.pick({
    generate_audio: true,
    bitrate_mode: true,
    codec: true,
    output_format: true,
    return_last_frame: true,
  }).shape,
  end_user_id:
    FalBytedanceSeedance2p5FlashImageToVideoRequestSchema.shape.end_user_id,
});
export type FalBytedanceSeedance2p5FlashTextToVideoRequest = z.input<
  typeof FalBytedanceSeedance2p5FlashTextToVideoRequestSchema
>;
export type FalBytedanceSeedance2p5FlashTextToVideoRequestInput =
  FalBytedanceSeedance2p5FlashTextToVideoRequest;
export type FalBytedanceSeedance2p5FlashTextToVideoParsedRequest = z.output<
  typeof FalBytedanceSeedance2p5FlashTextToVideoRequestSchema
>;

// Bytedance Seedance 2.6 image-to-video, from the live queue OpenAPI read
// 2026-12-23 (Seedance26ImageToVideoInput). It is the 2.5 Flash
// image-to-video Input with resolution 720p, 1080p or 4k: 2.6 has no 480p
// and no draft mode.
export const FalBytedanceSeedance2p6ImageToVideoRequestSchema =
  FalBytedanceSeedance2p5FlashImageToVideoRequestSchema.extend({
    resolution: z
      .enum(["720p", "1080p", "4k"])
      .default("720p")
      .describe("Video resolution: 720p, 1080p, or 4k."),
    generate_audio: z
      .boolean()
      .default(true)
      .describe(
        "Whether to generate synchronized audio for the video, including sound effects, ambient sounds, and lip-synced speech. The cost of video generation is the same regardless of whether audio is generated or not."
      ),
    codec: z
      .enum(["auto", "H264", "H265"])
      .default("auto")
      .describe(
        "'auto' uses the default video codec; US backend output is kept unchanged. 'H264' and 'H265' select H.264 and H.265 respectively."
      ),
  });
export type FalBytedanceSeedance2p6ImageToVideoRequest = z.input<
  typeof FalBytedanceSeedance2p6ImageToVideoRequestSchema
>;
export type FalBytedanceSeedance2p6ImageToVideoRequestInput =
  FalBytedanceSeedance2p6ImageToVideoRequest;
export type FalBytedanceSeedance2p6ImageToVideoParsedRequest = z.output<
  typeof FalBytedanceSeedance2p6ImageToVideoRequestSchema
>;

// Bytedance Seedance 2.6 reference-to-video, from the live queue OpenAPI read
// 2026-12-23 (Seedance26ReferenceToVideoInput). fal publishes the reference
// caps in the field descriptions only; its validator does not report them.
export const FalBytedanceSeedance2p6ReferenceToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .nullable()
    .optional()
    .describe("The text prompt used to generate the video."),
  task: z
    .enum(["auto", "reference", "editing", "extension"])
    .default("reference")
    .describe(
      "The type of video generation task. Reference uses the supplied media as guidance. Editing modifies a reference video and automatically coerces aspect_ratio and duration to auto. Extension continues a reference video and automatically coerces aspect_ratio to auto. Auto leaves the task type unset so the model decides it from the prompt and references."
    ),
  image_urls: z
    .array(z.string())
    .max(30)
    .optional()
    .describe(
      "Reference images to guide video generation. Refer to them in the prompt as @Image1, @Image2, etc. Supported formats: JPG, PNG, WebP, BMP, TIFF, GIF, HEIC, HEIF. Max 30 MB per image. Up to 30 images. Total files across all modalities must not exceed 50."
    ),
  video_urls: z
    .array(z.string())
    .max(10)
    .optional()
    .describe(
      "Reference videos to guide video generation. Refer to them in the prompt as @Video1, @Video2, etc. Supported formats: MP4, MOV. Up to 10 videos. Each video must be 1.8 to 30.2 seconds and no larger than 200 MB; combined duration must not exceed 30.2 seconds. An extension with a single video accepts up to 120 seconds; only its last 30.2 seconds are sent to the model. Dimensions must be 300 to 6,000 pixels per side, aspect ratio 0.4 to 2.5, and frame rate 24 to 60 FPS."
    ),
  audio_urls: z
    .array(z.string())
    .max(10)
    .optional()
    .describe(
      "Reference audio to guide video generation. Refer to them in the prompt as @Audio1, @Audio2, etc. Supported formats: MP3, WAV. Up to 10 files. Each file must be 1.8 to 30.2 seconds and no larger than 15 MB; combined duration must not exceed 30.2 seconds."
    ),
  resolution: FalBytedanceSeedance2p6ImageToVideoRequestSchema.shape.resolution,
  duration: FalBytedanceSeedance2p6ImageToVideoRequestSchema.shape.duration,
  aspect_ratio: Seedance2p5AspectRatioSchema.default("auto").describe(
    "The aspect ratio of the generated video. Use 16:9 for landscape, 9:16 for portrait/vertical, 1:1 for square, 21:9 for ultrawide cinematic, or auto to let the model decide."
  ),
  ...FalBytedanceSeedance2p6ImageToVideoRequestSchema.pick({
    generate_audio: true,
    bitrate_mode: true,
    codec: true,
    output_format: true,
    return_last_frame: true,
  }).shape,
  seed: z
    .number()
    .int()
    .nullable()
    .optional()
    .describe(
      "Random seed for reproducibility. Note that results may still vary slightly even with the same seed."
    ),
  end_user_id:
    FalBytedanceSeedance2p6ImageToVideoRequestSchema.shape.end_user_id,
});
export type FalBytedanceSeedance2p6ReferenceToVideoRequest = z.input<
  typeof FalBytedanceSeedance2p6ReferenceToVideoRequestSchema
>;
export type FalBytedanceSeedance2p6ReferenceToVideoRequestInput =
  FalBytedanceSeedance2p6ReferenceToVideoRequest;
export type FalBytedanceSeedance2p6ReferenceToVideoParsedRequest = z.output<
  typeof FalBytedanceSeedance2p6ReferenceToVideoRequestSchema
>;

// Bytedance Seedance 2.6 text-to-video, from the live queue OpenAPI read
// 2026-12-23 (Seedance26TextToVideoInput). Prompt is required. The Input has
// no seed, unlike 2.6 image-to-video and reference-to-video; the response
// still returns one.
export const FalBytedanceSeedance2p6TextToVideoRequestSchema = z.object({
  prompt: z.string().describe("The text prompt used to generate the video"),
  ...FalBytedanceSeedance2p6ReferenceToVideoRequestSchema.pick({
    resolution: true,
    duration: true,
    aspect_ratio: true,
    generate_audio: true,
    bitrate_mode: true,
    codec: true,
    output_format: true,
    return_last_frame: true,
    end_user_id: true,
  }).shape,
});
export type FalBytedanceSeedance2p6TextToVideoRequest = z.input<
  typeof FalBytedanceSeedance2p6TextToVideoRequestSchema
>;
export type FalBytedanceSeedance2p6TextToVideoRequestInput =
  FalBytedanceSeedance2p6TextToVideoRequest;
export type FalBytedanceSeedance2p6TextToVideoParsedRequest = z.output<
  typeof FalBytedanceSeedance2p6TextToVideoRequestSchema
>;

// Bytedance Seedance 2.6 Flash image-to-video, from the live queue OpenAPI
// read 2026-12-23 (Seedance26FlashImageToVideoInput). It is the 2.6
// image-to-video Input without 4k.
export const FalBytedanceSeedance2p6FlashImageToVideoRequestSchema =
  FalBytedanceSeedance2p6ImageToVideoRequestSchema.extend({
    resolution: z
      .enum(["720p", "1080p"])
      .default("720p")
      .describe("Video resolution: 720p or 1080p."),
  });
export type FalBytedanceSeedance2p6FlashImageToVideoRequest = z.input<
  typeof FalBytedanceSeedance2p6FlashImageToVideoRequestSchema
>;
export type FalBytedanceSeedance2p6FlashImageToVideoRequestInput =
  FalBytedanceSeedance2p6FlashImageToVideoRequest;
export type FalBytedanceSeedance2p6FlashImageToVideoParsedRequest = z.output<
  typeof FalBytedanceSeedance2p6FlashImageToVideoRequestSchema
>;

// Bytedance Seedance 2.6 Flash reference-to-video, from the live queue OpenAPI
// read 2026-12-23 (Seedance26FlashReferenceToVideoInput). It is the 2.6
// reference-to-video Input with 10 images, 5 videos and 5 audio files instead
// of 30, 10 and 10, and without 4k. fal publishes the caps in the field
// descriptions only.
export const FalBytedanceSeedance2p6FlashReferenceToVideoRequestSchema =
  FalBytedanceSeedance2p6ReferenceToVideoRequestSchema.extend({
    image_urls: z
      .array(z.string())
      .max(10)
      .optional()
      .describe(
        "Reference images to guide video generation. Refer to them in the prompt as @Image1, @Image2, etc. Supported formats: JPG, PNG, WebP, BMP, TIFF, GIF, HEIC, HEIF. Max 30 MB per image. Up to 10 images."
      ),
    video_urls: z
      .array(z.string())
      .max(5)
      .optional()
      .describe(
        "Reference videos to guide video generation. Refer to them in the prompt as @Video1, @Video2, etc. Supported formats: MP4, MOV. Up to 5 videos. Each video must be 1.8 to 30.2 seconds and no larger than 200 MB; combined duration must not exceed 30.2 seconds. An extension with a single video accepts up to 120 seconds; only its last 30.2 seconds are sent to the model. Dimensions must be 300 to 6,000 pixels per side, aspect ratio 0.4 to 2.5, and frame rate 24 to 60 FPS."
      ),
    audio_urls: z
      .array(z.string())
      .max(5)
      .optional()
      .describe(
        "Reference audio to guide video generation. Refer to them in the prompt as @Audio1, @Audio2, etc. Supported formats: MP3, WAV. Up to 5 files. Each file must be 1.8 to 30.2 seconds and no larger than 15 MB; combined duration must not exceed 30.2 seconds."
      ),
    resolution:
      FalBytedanceSeedance2p6FlashImageToVideoRequestSchema.shape.resolution,
  });
export type FalBytedanceSeedance2p6FlashReferenceToVideoRequest = z.input<
  typeof FalBytedanceSeedance2p6FlashReferenceToVideoRequestSchema
>;
export type FalBytedanceSeedance2p6FlashReferenceToVideoRequestInput =
  FalBytedanceSeedance2p6FlashReferenceToVideoRequest;
export type FalBytedanceSeedance2p6FlashReferenceToVideoParsedRequest =
  z.output<typeof FalBytedanceSeedance2p6FlashReferenceToVideoRequestSchema>;

// Bytedance Seedance 2.6 Flash text-to-video, from the live queue OpenAPI read
// 2026-12-23 (Seedance26FlashTextToVideoInput). It is the 2.6 text-to-video
// Input without 4k; neither has a seed.
export const FalBytedanceSeedance2p6FlashTextToVideoRequestSchema =
  FalBytedanceSeedance2p6TextToVideoRequestSchema.extend({
    resolution:
      FalBytedanceSeedance2p6FlashImageToVideoRequestSchema.shape.resolution,
  });
export type FalBytedanceSeedance2p6FlashTextToVideoRequest = z.input<
  typeof FalBytedanceSeedance2p6FlashTextToVideoRequestSchema
>;
export type FalBytedanceSeedance2p6FlashTextToVideoRequestInput =
  FalBytedanceSeedance2p6FlashTextToVideoRequest;
export type FalBytedanceSeedance2p6FlashTextToVideoParsedRequest = z.output<
  typeof FalBytedanceSeedance2p6FlashTextToVideoRequestSchema
>;

// Bytedance Seedance 2.5 US reference-to-video. The per-modality caps are
// documented in the field descriptions only (fal's 422 validator does not
// report them); together they also bound the documented 50-file total.
export const FalBytedanceSeedance2p5UsReferenceToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .nullable()
    .optional()
    .describe("The text prompt used to generate the video."),
  task: z
    .enum(["auto", "reference", "editing", "extension"])
    .default("reference")
    .describe(
      "The type of video generation task. Reference uses the supplied media as guidance. Editing modifies a reference video and automatically coerces aspect_ratio and duration to auto. Extension continues a reference video and automatically coerces aspect_ratio to auto. Auto leaves the task type unset so the model decides it from the prompt and references."
    ),
  image_urls: z
    .array(z.string())
    .max(30)
    .optional()
    .describe(
      "Reference images to guide video generation. Refer to them in the prompt as @Image1, @Image2, etc. Supported formats: JPG, PNG, WebP, BMP, TIFF, GIF, HEIC, HEIF. Max 30 MB per image. Up to 30 images. Total files across all modalities must not exceed 50."
    ),
  video_urls: z
    .array(z.string())
    .max(10)
    .optional()
    .describe(
      "Reference videos to guide video generation. Refer to them in the prompt as @Video1, @Video2, etc. Supported formats: MP4, MOV. Up to 10 videos. Each video must be 1.8 to 30.2 seconds and no larger than 200 MB; combined duration must not exceed 30.2 seconds. Dimensions must be 300 to 6,000 pixels per side, aspect ratio 0.4 to 2.5, and frame rate 24 to 60 FPS."
    ),
  audio_urls: z
    .array(z.string())
    .max(10)
    .optional()
    .describe(
      "Reference audio to guide video generation. Refer to them in the prompt as @Audio1, @Audio2, etc. Supported formats: MP3, WAV. Up to 10 files. Each file must be 1.8 to 30.2 seconds and no larger than 15 MB; combined duration must not exceed 30.2 seconds."
    ),
  resolution: Seedance2p5ResolutionSchema.default("720p").describe(
    "Video resolution - 480p for faster generation, 720p for balance, 1080p for high quality, 4k for highest quality."
  ),
  draft: z
    .boolean()
    .default(false)
    .describe(
      "Generate a draft preview at 480p, overriding resolution. Returns a draft_id for completing the draft at 1080p or 4k within 14 days."
    ),
  duration: z
    .enum([
      "auto",
      "4",
      "5",
      "6",
      "7",
      "8",
      "9",
      "10",
      "11",
      "12",
      "13",
      "14",
      "15",
      "16",
      "17",
      "18",
      "19",
      "20",
      "21",
      "22",
      "23",
      "24",
      "25",
      "26",
      "27",
      "28",
      "29",
      "30",
    ])
    .default("auto")
    .describe(
      "Duration of the video in seconds. Supports 4 to 30 seconds, or auto to let the model decide based on the prompt."
    ),
  aspect_ratio: z
    .enum(["auto", "21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])
    .default("auto")
    .describe(
      "The aspect ratio of the generated video. Use 16:9 for landscape, 9:16 for portrait/vertical, 1:1 for square, 21:9 for ultrawide cinematic, or auto to let the model decide."
    ),
  generate_audio: z
    .boolean()
    .default(true)
    .describe(
      "Whether to generate synchronized audio for the video, including sound effects, ambient sounds, and lip-synced speech."
    ),
  bitrate_mode: z
    .enum(["standard", "high"])
    .default("standard")
    .describe(
      "Output bitrate mode. 'high' requests a higher-quality, larger-file encode from the model; 'standard' uses the default bitrate."
    ),
  codec: z
    .enum(["auto", "H264", "H265"])
    .default("auto")
    .describe(
      "'auto' retains default video codec behaviour; 'H264' uses H.264; 'H265' uses H.265."
    ),
  seed: z
    .number()
    .int()
    .nullable()
    .optional()
    .describe(
      "Random seed for reproducibility. Note that results may still vary slightly even with the same seed."
    ),
  end_user_id: z
    .string()
    .nullable()
    .describe("The unique user ID of the end user.")
    .optional(),
});
export type FalBytedanceSeedance2p5UsReferenceToVideoRequest = z.input<
  typeof FalBytedanceSeedance2p5UsReferenceToVideoRequestSchema
>;
export type FalBytedanceSeedance2p5UsReferenceToVideoRequestInput =
  FalBytedanceSeedance2p5UsReferenceToVideoRequest;
export type FalBytedanceSeedance2p5UsReferenceToVideoParsedRequest = z.output<
  typeof FalBytedanceSeedance2p5UsReferenceToVideoRequestSchema
>;

// Bytedance Seedance 2.5 draft completion
export const FalBytedanceSeedance2p5DraftCompleteRequestSchema = z.object({
  draft_id: z
    .string()
    .min(1)
    .max(8192)
    .describe(
      "The draft_id returned with draft enabled. Valid for seven days and only for the original caller."
    ),
  resolution: z
    .enum(["1080p", "4k"])
    .default("1080p")
    .describe("Resolution of the completed video: 1080p or 4k."),
  codec: z
    .enum(["auto", "H264", "H265"])
    .default("auto")
    .describe(
      "'auto' retains default video codec behaviour; 'H264' uses H.264; 'H265' uses H.265."
    ),
});
export type FalBytedanceSeedance2p5DraftCompleteRequest = z.input<
  typeof FalBytedanceSeedance2p5DraftCompleteRequestSchema
>;
export type FalBytedanceSeedance2p5DraftCompleteRequestInput =
  FalBytedanceSeedance2p5DraftCompleteRequest;
export type FalBytedanceSeedance2p5DraftCompleteParsedRequest = z.output<
  typeof FalBytedanceSeedance2p5DraftCompleteRequestSchema
>;

// Bytedance Seedance 2.5 US draft completion, queue OpenAPI read 2026-10-31.
export const FalBytedanceSeedance2p5UsDraftCompleteRequestSchema = z.object({
  draft_id: z
    .string()
    .min(1)
    .max(8192)
    .describe(
      "The draft_id returned with draft enabled. Valid for 14 days and only for the original caller."
    ),
  resolution: z
    .enum(["1080p", "4k"])
    .default("1080p")
    .describe("Resolution of the completed video: 1080p or 4k."),
  codec: z
    .enum(["auto", "H264", "H265"])
    .default("auto")
    .describe(
      "'auto' retains default video codec behaviour; 'H264' uses H.264; 'H265' uses H.265."
    ),
});
export type FalBytedanceSeedance2p5UsDraftCompleteRequest = z.input<
  typeof FalBytedanceSeedance2p5UsDraftCompleteRequestSchema
>;
export type FalBytedanceSeedance2p5UsDraftCompleteRequestInput =
  FalBytedanceSeedance2p5UsDraftCompleteRequest;
export type FalBytedanceSeedance2p5UsDraftCompleteParsedRequest = z.output<
  typeof FalBytedanceSeedance2p5UsDraftCompleteRequestSchema
>;

// Meshy 6 Lite retexture
export const FalMeshyV6LiteRetextureRequestSchema = z
  .object({
    model_url: z
      .string()
      .describe(
        "URL or base64 data URI of a 3D model to texture. Supports .glb, .gltf, .obj, .fbx, .stl formats. Can be a publicly accessible URL or data URI with MIME type application/octet-stream."
      ),
    text_style_prompt: z
      .string()
      .max(800)
      .nullable()
      .optional()
      .describe(
        "Describe your desired texture style using text. Maximum 800 characters. Required if image_style_url is not provided."
      ),
    image_style_url: z
      .string()
      .nullable()
      .optional()
      .describe(
        "2D image to guide the texturing process. Supports .jpg, .jpeg, and .png formats. Required if text_style_prompt is not provided. If both are provided, image_style_url takes precedence."
      ),
    texture_resolution: z
      .enum(["2k", "4k", "8k"])
      .default("2k")
      .describe(
        "Base color resolution: 2k (2048), 4k (4096), or 8k (8192). 4k and 8k require Meshy 6 or 7, so this Meshy 6 Lite endpoint supports 2k only. At 8k, PBR maps are 4k and no emission map is generated."
      ),
    enable_original_uv: z
      .boolean()
      .default(true)
      .describe(
        "Use the original UV mapping of the model instead of generating new UVs. If the model has no original UV, output quality may be reduced."
      ),
    enable_pbr: z
      .boolean()
      .default(false)
      .describe(
        "Generate PBR Maps (metallic, roughness, normal) in addition to base color."
      ),
    enable_safety_checker: z
      .boolean()
      .default(true)
      .describe(
        "If set to true, input data will be checked for safety before processing."
      ),
  })
  // Documented in the field descriptions only; fal's 422 validator does not
  // report it, so it is restated here.
  .refine((v) => v.text_style_prompt != null || v.image_style_url != null, {
    message: "Either text_style_prompt or image_style_url is required",
    path: ["text_style_prompt"],
  });
export type FalMeshyV6LiteRetextureRequest = z.input<
  typeof FalMeshyV6LiteRetextureRequestSchema
>;
export type FalMeshyV6LiteRetextureRequestInput =
  FalMeshyV6LiteRetextureRequest;
export type FalMeshyV6LiteRetextureParsedRequest = z.output<
  typeof FalMeshyV6LiteRetextureRequestSchema
>;

// Pinned to queue OpenAPI on 2026-10-21, SHA256 d2e92b45121a0a4a962289efa74efff19eb6736e4f0a13560d522e5de79b6dde.
// Docs: https://fal.ai/models/bria/fibo-2/generate/api
const FalBriaFibo2PromptObjectSchema = z.object({
  description: z
    .union([z.string(), z.null()])
    .optional()
    .describe("A description of the object to be generated."),
  location: z
    .union([z.string(), z.null()])
    .optional()
    .describe("The location of the object in the image."),
  relationship: z
    .string()
    .describe("The relationship of the object to other objects in the image."),
  relative_size: z
    .union([z.string(), z.null()])
    .optional()
    .describe("The relative size of the object in the image."),
  shape_and_color: z
    .union([z.string(), z.null()])
    .optional()
    .describe("The shape and color of the object."),
  texture: z
    .union([z.string(), z.null()])
    .optional()
    .describe("The texture of the object."),
  appearance_details: z
    .union([z.string(), z.null()])
    .optional()
    .describe("The appearance details of the object."),
  number_of_objects: z
    .union([z.number().int(), z.null()])
    .optional()
    .describe("The number of objects in the image."),
  pose: z
    .union([z.string(), z.null()])
    .optional()
    .describe("The pose of the object in the image."),
  expression: z
    .union([z.string(), z.null()])
    .optional()
    .describe("The expression of the object in the image."),
  clothing: z
    .union([z.string(), z.null()])
    .optional()
    .describe("The clothing of the object in the image."),
  action: z
    .union([z.string(), z.null()])
    .optional()
    .describe("The action of the object in the image."),
  gender: z
    .union([z.string(), z.null()])
    .optional()
    .describe("The gender of the object in the image."),
  skin_tone_and_texture: z
    .union([z.string(), z.null()])
    .optional()
    .describe("The skin tone and texture of the object in the image."),
  orientation: z
    .union([z.string(), z.null()])
    .optional()
    .describe("The orientation of the object in the image."),
});

const FalBriaFibo2LightingSchema = z.object({
  conditions: z
    .union([z.string(), z.null()])
    .optional()
    .describe("The conditions of the lighting in the image to be generated."),
  direction: z
    .union([z.string(), z.null()])
    .optional()
    .describe("The direction of the lighting in the image to be generated."),
  shadows: z
    .union([z.string(), z.null()])
    .optional()
    .describe("The shadows in the image to be generated."),
});

const FalBriaFibo2AestheticsSchema = z.object({
  composition: z
    .union([z.string(), z.null()])
    .optional()
    .describe("The composition of the image to be generated."),
  color_scheme: z
    .union([z.string(), z.null()])
    .optional()
    .describe("The color scheme of the image to be generated."),
  mood_atmosphere: z
    .union([z.string(), z.null()])
    .optional()
    .describe("The mood and atmosphere of the image to be generated."),
});

const FalBriaFibo2PhotographicCharacteristicsSchema = z.object({
  depth_of_field: z
    .union([z.string(), z.null()])
    .optional()
    .describe("The depth of field in the image to be generated."),
  focus: z
    .union([z.string(), z.null()])
    .optional()
    .describe("The focus in the image to be generated."),
  camera_angle: z
    .union([z.string(), z.null()])
    .optional()
    .describe("The angle of the camera in the image to be generated."),
  lens_focal_length: z
    .union([z.string(), z.null()])
    .optional()
    .describe("The focal length of the lens in the image to be generated."),
});

const FalBriaFibo2TextRenderSchema = z.object({
  text: z
    .string()
    .describe(
      "The text to render. fibo-2 is also shown an image of it, so it renders as written."
    ),
  location: z
    .union([z.string(), z.null()])
    .optional()
    .describe("Where the text sits in the image."),
  size: z
    .union([z.string(), z.null()])
    .optional()
    .describe("The size of the text in the image."),
  color: z
    .union([z.string(), z.null()])
    .optional()
    .describe("The color of the text."),
  font: z
    .union([z.string(), z.null()])
    .optional()
    .describe("The style of the font."),
  appearance_details: z
    .union([z.string(), z.null()])
    .optional()
    .describe("Any other notable visual details of the text."),
});

const FalBriaFibo2VglSchema = z.object({
  short_description: z
    .union([z.string(), z.null()])
    .optional()
    .describe("A short description of the image to be generated."),
  objects: z
    .union([z.array(FalBriaFibo2PromptObjectSchema), z.null()])
    .default([])
    .describe(
      "A list of objects in the image to be generated, along with their attributes and relationships to other objects in the image."
    ),
  background_setting: z
    .union([z.string(), z.null()])
    .optional()
    .describe("The background setting of the image to be generated."),
  lighting: z
    .union([FalBriaFibo2LightingSchema, z.null()])
    .optional()
    .describe("The lighting of the image to be generated."),
  aesthetics: z
    .union([FalBriaFibo2AestheticsSchema, z.null()])
    .optional()
    .describe("The aesthetics of the image to be generated."),
  photographic_characteristics: z
    .union([FalBriaFibo2PhotographicCharacteristicsSchema, z.null()])
    .optional()
    .describe("The photographic characteristics of the image to be generated."),
  style_medium: z
    .union([z.string(), z.null()])
    .optional()
    .describe("The style medium of the image to be generated."),
  text_render: z
    .union([z.array(FalBriaFibo2TextRenderSchema), z.null()])
    .default([])
    .describe("A list of text to be rendered in the image."),
  context: z
    .union([z.string(), z.null()])
    .optional()
    .describe("The context of the image to be generated."),
  artistic_style: z
    .union([z.string(), z.null()])
    .optional()
    .describe("The artistic style of the image to be generated."),
});

export const FalBriaFibo2GenerateRequestSchema = z.object({
  prompt: z
    .union([z.string(), z.null()])
    .optional()
    .describe(
      "What to generate, in free-form text. It is expanded into a VGL, which is returned. With 'vgl', the change to make to it."
    ),
  style: z
    .union([
      z.enum(["Kodak Film", "Hard Flash", "Hazy Dreamy", "Rough Realism"]),
      z.null(),
    ])
    .optional()
    .describe(
      "A style for the generated image. Requires 'prompt'; not with 'image_url', 'vgl' or 'negative_prompt'."
    ),
  image_url: z
    .union([z.string(), z.null()])
    .optional()
    .describe(
      "A reference image (inspire mode). With 'prompt', VGL uses it as a visual reference for the prompt's scene and generates a new image of that scene, not the image. Alone, the VGL describes the image itself, so the result is a close variation of it. Not with 'vgl'."
    ),
  vgl: z
    .union([FalBriaFibo2VglSchema, z.null()])
    .optional()
    .describe(
      "A VGL (Visual Generation Language) document: the structured JSON description of the scene. Alone, the model renders it as-is. With 'prompt', VGL changes it by the prompt (refine) and the result is rendered. Accepts what a previous request returned. Not with 'image_url' or 'style'."
    ),
  seed: z
    .number()
    .int()
    .min(0)
    .max(2147483647)
    .default(5555)
    .describe("Random seed for reproducibility, 0 to 2147483647."),
  aspect_ratio: z
    .enum([
      "1:1",
      "1:2",
      "1:3",
      "1:4",
      "1:5",
      "2:1",
      "2:3",
      "3:1",
      "3:2",
      "3:4",
      "4:1",
      "4:3",
      "4:5",
      "5:1",
      "5:4",
      "9:16",
      "9:21",
      "10:16",
      "16:9",
      "16:10",
      "21:9",
    ])
    .default("1:1")
    .describe(
      "Aspect ratio of the image, at about one megapixel. Options: 1:1, 1:2, 1:3, 1:4, 1:5, 2:1, 2:3, 3:1, 3:2, 3:4, 4:1, 4:3, 4:5, 5:1, 5:4, 9:16, 9:21, 10:16, 16:9, 16:10, 21:9"
    ),
  sync_mode: z
    .boolean()
    .default(false)
    .describe(
      "If true, returns the image directly in the response (increases latency)."
    ),
});
export type FalBriaFibo2GenerateRequest = z.input<
  typeof FalBriaFibo2GenerateRequestSchema
>;
export type FalBriaFibo2GenerateRequestInput = FalBriaFibo2GenerateRequest;
export type FalBriaFibo2GenerateParsedRequest = z.output<
  typeof FalBriaFibo2GenerateRequestSchema
>;

// Pinned to queue OpenAPI on 2026-10-21, SHA256 6640b80bea925979b34b6b489b09b88269e535edffb14b8a92c84493f9e7e9be.
// Docs: https://fal.ai/models/bria/fibo-2/edit/api
const FalBriaFibo2VglEditSchema = z
  .object({
    short_description: z
      .union([z.string(), z.null()])
      .optional()
      .describe("A short description of the image to be generated."),
    objects: z
      .union([z.array(FalBriaFibo2PromptObjectSchema), z.null()])
      .default([])
      .describe(
        "A list of objects in the image to be generated, along with their attributes and relationships to other objects in the image."
      ),
    background_setting: z
      .union([z.string(), z.null()])
      .optional()
      .describe("The background setting of the image to be generated."),
    lighting: z
      .union([FalBriaFibo2LightingSchema, z.null()])
      .optional()
      .describe("The lighting of the image to be generated."),
    aesthetics: z
      .union([FalBriaFibo2AestheticsSchema, z.null()])
      .optional()
      .describe("The aesthetics of the image to be generated."),
    photographic_characteristics: z
      .union([FalBriaFibo2PhotographicCharacteristicsSchema, z.null()])
      .optional()
      .describe(
        "The photographic characteristics of the image to be generated."
      ),
    style_medium: z
      .union([z.string(), z.null()])
      .optional()
      .describe("The style medium of the image to be generated."),
    text_render: z
      .union([z.array(FalBriaFibo2TextRenderSchema), z.null()])
      .default([])
      .describe("A list of text to be rendered in the image."),
    context: z
      .union([z.string(), z.null()])
      .optional()
      .describe("The context of the image to be generated."),
    artistic_style: z
      .union([z.string(), z.null()])
      .optional()
      .describe("The artistic style of the image to be generated."),
    edit_instruction: z
      .union([z.string(), z.null()])
      .optional()
      .describe("The edit instruction for the image."),
  })
  .passthrough();
export const FalBriaFibo2EditRequestSchema = z.object({
  image_urls: z
    .array(z.string())
    .min(1)
    .max(4)
    .describe(
      "1-4 images to edit (files or URLs). The instruction refers to them as <image_1>, <image_2> and so on, in the order they are sent."
    ),
  instruction: z
    .union([z.string(), z.null()])
    .optional()
    .describe(
      "The edit, in free-form text. It is expanded into a VGL, which is returned. With 'vgl', the change to make to it."
    ),
  aspect_ratio: z
    .union([
      z.enum([
        "1:1",
        "1:2",
        "1:3",
        "1:4",
        "1:5",
        "2:1",
        "2:3",
        "3:1",
        "3:2",
        "3:4",
        "4:1",
        "4:3",
        "4:5",
        "5:1",
        "5:4",
        "9:16",
        "9:21",
        "10:16",
        "16:9",
        "16:10",
        "21:9",
      ]),
      z.null(),
    ])
    .optional()
    .describe(
      "Output aspect ratio, at about one megapixel. Left unset, the output keeps the ratio of the first image. A single image always keeps its own ratio."
    ),
  seed: z
    .number()
    .int()
    .min(0)
    .max(2147483647)
    .default(5555)
    .describe("Random seed for reproducibility, 0 to 2147483647."),
  mask_url: z
    .union([z.string(), z.null()])
    .optional()
    .describe(
      "Mask (file or URL) marking the region to regenerate: white where the model should edit, black elsewhere. Single-image requests only, at that image's size. A masked edit comes back at the image's own size, with its own pixels outside the mask."
    ),
  sync_mode: z
    .boolean()
    .default(false)
    .describe(
      "If true, returns the image directly in the response (increases latency)."
    ),
  vgl: z
    .union([FalBriaFibo2VglEditSchema, z.null()])
    .optional()
    .describe(
      "A VGL (Visual Generation Language) document. Alone, it is the edit as-is and must carry its 'edit_instruction'. With 'instruction', it is the first image's VGL, the baseline the edit is written from. Accepts what a previous request returned."
    ),
});
export type FalBriaFibo2EditRequest = z.input<
  typeof FalBriaFibo2EditRequestSchema
>;
export type FalBriaFibo2EditRequestInput = FalBriaFibo2EditRequest;
export type FalBriaFibo2EditParsedRequest = z.output<
  typeof FalBriaFibo2EditRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-10-23
// (sha256 38699e695604901e3a29ce970df53431f02b98fd6a315712c32be4a26776d00b).
// Field order follows x-fal-order-properties. additionalProperties is false,
// and free 422 probes the same day refused an extra field, an out-of-set
// language and an expressiveness_boost outside 0 to 1, while accepting a blank
// text, a null language and any reference_audio_url string.
// Docs: https://fal.ai/models/heygen/heygen-voice/api
export const FalHeygenHeygenVoiceRequestSchema = z
  .object({
    text: z.string().min(1).max(5000).describe("The text to speak."),
    voice: z
      .enum([
        "Jonah",
        "Nadine",
        "Tabitha",
        "Soren",
        "Elowen",
        "Vincent",
        "Jocelyn",
        "Marielle",
        "Corinne",
        "Lucian",
        "Kieran",
        "Hugh",
        "Noelle",
        "Bram",
        "Ewan",
        "Iona",
        "Cecily",
        "Simon",
        "Weston",
        "Felicity",
        "Gareth",
        "Rory",
        "Meredith",
        "Sabrina",
      ])
      .default("Jonah")
      .describe(
        "HeyGen public voice. Ignored when reference_audio_url is set."
      ),
    reference_audio_url: z
      .string()
      .nullable()
      .optional()
      .describe(
        "Recording of a single speaker to clone instead of using a public voice. Only the first 3 minutes are used."
      ),
    language: z
      .enum([
        "ar",
        "be",
        "bg",
        "ca",
        "cs",
        "da",
        "de",
        "el",
        "en",
        "es",
        "fa",
        "fi",
        "fr",
        "he",
        "hi",
        "hr",
        "hu",
        "id",
        "it",
        "ja",
        "ko",
        "mk",
        "ms",
        "nl",
        "pl",
        "pt",
        "ro",
        "ru",
        "sk",
        "sl",
        "sr",
        "sv",
        "ta",
        "th",
        "tl",
        "tr",
        "uk",
        "vi",
        "zh",
      ])
      .nullable()
      .optional()
      .describe("Language of the text. Detected from the text when omitted."),
    expressiveness_boost: z
      .number()
      .min(0)
      .max(1)
      .default(1)
      .describe("How expressive the delivery is."),
    enable_safety_checker: z
      .boolean()
      .default(true)
      .describe(
        "Authorized callers may set false to request relaxed screening."
      ),
  })
  .strict();
export type FalHeygenHeygenVoiceRequest = z.input<
  typeof FalHeygenHeygenVoiceRequestSchema
>;
export type FalHeygenHeygenVoiceRequestInput = FalHeygenHeygenVoiceRequest;
export type FalHeygenHeygenVoiceParsedRequest = z.output<
  typeof FalHeygenHeygenVoiceRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-10-23
// (sha256 e415617de686d811142876f673690a0da2fe1d981d7ce4ffc10caccde88e7ac5).
// Its HeygenVoiceTurboInput is JSON-identical to heygen/heygen-voice's input,
// and the same free 422 probes drew the same field errors, so turbo shares that
// schema.
// Docs: https://fal.ai/models/heygen/heygen-voice/turbo/api
export const FalHeygenHeygenVoiceTurboRequestSchema =
  FalHeygenHeygenVoiceRequestSchema;
export type FalHeygenHeygenVoiceTurboRequest = z.input<
  typeof FalHeygenHeygenVoiceTurboRequestSchema
>;
export type FalHeygenHeygenVoiceTurboRequestInput =
  FalHeygenHeygenVoiceTurboRequest;
export type FalHeygenHeygenVoiceTurboParsedRequest = z.output<
  typeof FalHeygenHeygenVoiceTurboRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-10-23
// (sha256 91c773e92a8764a6ddbdec3d4c5e2076aa5bb97459f55d50f66f1dbda3ff18d9).
// Field order follows x-fal-order-properties. additionalProperties is false.
// Docs: https://fal.ai/models/ideogram/vector/image-to-vector/api
export const FalIdeogramVectorImageToVectorRequestSchema = z
  .object({
    image_url: z
      .string()
      .describe("The image to convert to SVG. JPEG, PNG or WebP, max 50MB."),
    mode: z
      .enum(["default", "simple"])
      .default("default")
      .describe(
        "`default` preserves finer details; `simple` uses fewer, simpler shapes."
      ),
  })
  .strict();
export type FalIdeogramVectorImageToVectorRequest = z.input<
  typeof FalIdeogramVectorImageToVectorRequestSchema
>;
export type FalIdeogramVectorImageToVectorRequestInput =
  FalIdeogramVectorImageToVectorRequest;
export type FalIdeogramVectorImageToVectorParsedRequest = z.output<
  typeof FalIdeogramVectorImageToVectorRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-10-23
// (sha256 8141fc19a5f3a5fbe9b59247ab983a5804d268dfbae311963cd6e4ae88cd6dfe).
// Field order follows x-fal-order-properties. additionalProperties is false.
// Docs: https://fal.ai/models/ideogram/vector/text-to-vector/api
export const FalIdeogramVectorTextToVectorRequestSchema = z
  .object({
    prompt: z
      .string()
      .min(1)
      .max(9500)
      .describe("A text description of the SVG to generate."),
    quality: z
      .enum(["low", "medium", "high"])
      .default("medium")
      .describe(
        "Generation quality. `low` is fastest, `high` is highest quality."
      ),
    num_images: z
      .number()
      .int()
      .min(1)
      .max(8)
      .default(1)
      .describe("Number of SVGs to generate."),
    aspect_ratio: z
      .enum([
        "auto",
        "1:1",
        "1:4",
        "1:3",
        "1:2",
        "9:16",
        "10:16",
        "2:3",
        "3:4",
        "4:5",
        "5:4",
        "4:3",
        "3:2",
        "16:10",
        "16:9",
        "2:1",
        "3:1",
        "4:1",
      ])
      .default("auto")
      .describe("The aspect ratio of the generated SVG."),
    seed: z
      .number()
      .int()
      .min(0)
      .max(2147483647)
      .nullable()
      .optional()
      .describe("Seed for reproducible generation."),
    image_urls: z
      .array(z.string())
      .max(5)
      .nullable()
      .optional()
      .describe(
        "Optional reference images (up to 5, max 10MB each). The first image is the primary source; the others are additional references."
      ),
  })
  .strict();
export type FalIdeogramVectorTextToVectorRequest = z.input<
  typeof FalIdeogramVectorTextToVectorRequestSchema
>;
export type FalIdeogramVectorTextToVectorRequestInput =
  FalIdeogramVectorTextToVectorRequest;
export type FalIdeogramVectorTextToVectorParsedRequest = z.output<
  typeof FalIdeogramVectorTextToVectorRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-10-23
// (sha256 32f6a4ab26aebcb0d97234366f2ac872045fa5eff5ecd430b6cf3a5285e4629d).
// Field order follows x-fal-order-properties; additionalProperties is false.
// The OpenAPI describes only enable_safety_checker.
// The queue OpenAPI re-read on 2026-11-25
// (sha256 cba0da0a7241a60402346f87c687f681c238e97af6cf46016cf4ec48fda572c7)
// raised duration's maximum from 15 to 30 seconds; every other field rule is
// unchanged.
// Docs: https://fal.ai/models/heygen/heygen-video/text-to-video/api
export const FalHeygenHeygenVideoTextToVideoRequestSchema = z
  .object({
    prompt: z.string().min(1).max(32000),
    duration: z.number().int().min(5).max(30).default(5),
    resolution: z.enum(["480p", "768p", "1080p", "2k"]).default("768p"),
    prompt_enhancement: z
      .enum(["turbo", "quality", "ultraquality", "disabled"])
      .default("turbo"),
    seed: z.number().int().min(0).max(4294967295).nullable().optional(),
    aspect_ratio: z
      .enum(["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])
      .default("16:9"),
    enable_safety_checker: z
      .boolean()
      .default(true)
      .describe(
        "Authorized callers may set false to request relaxed screening."
      ),
  })
  .strict();
export type FalHeygenHeygenVideoTextToVideoRequest = z.input<
  typeof FalHeygenHeygenVideoTextToVideoRequestSchema
>;
export type FalHeygenHeygenVideoTextToVideoRequestInput =
  FalHeygenHeygenVideoTextToVideoRequest;
export type FalHeygenHeygenVideoTextToVideoParsedRequest = z.output<
  typeof FalHeygenHeygenVideoTextToVideoRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-10-23
// (sha256 2b872b7c7eb6bae233b43ad3ccaeb18f372ff6465154e563aca1896ac9068c21).
// Field order follows x-fal-order-properties; additionalProperties is false.
// The OpenAPI describes only image_url and enable_safety_checker.
// The queue OpenAPI re-read on 2026-11-25
// (sha256 55aeeab43497bc6467b7c18276853832d35a7bd609c1568551f737fcfe335d61)
// raised duration's maximum from 15 to 30 seconds; every other field rule is
// unchanged.
// Docs: https://fal.ai/models/heygen/heygen-video/image-to-video/api
export const FalHeygenHeygenVideoImageToVideoRequestSchema = z
  .object({
    prompt: z.string().min(1).max(32000),
    duration: z.number().int().min(5).max(30).default(5),
    resolution: z.enum(["480p", "768p", "1080p", "2k"]).default("768p"),
    prompt_enhancement: z
      .enum(["turbo", "quality", "ultraquality", "disabled"])
      .default("turbo"),
    seed: z.number().int().min(0).max(4294967295).nullable().optional(),
    image_url: z.string().describe("Image to use as the first frame"),
    enable_safety_checker: z
      .boolean()
      .default(true)
      .describe(
        "Authorized callers may set false to request relaxed screening."
      ),
  })
  .strict();
export type FalHeygenHeygenVideoImageToVideoRequest = z.input<
  typeof FalHeygenHeygenVideoImageToVideoRequestSchema
>;
export type FalHeygenHeygenVideoImageToVideoRequestInput =
  FalHeygenHeygenVideoImageToVideoRequest;
export type FalHeygenHeygenVideoImageToVideoParsedRequest = z.output<
  typeof FalHeygenHeygenVideoImageToVideoRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-10-23
// (sha256 851444de7b5a9fca64f2e0884f9ca58bea71b0dad031e7394a9811056abd074d).
// Field order follows x-fal-order-properties; additionalProperties is false.
// Free 422 probes the same day returned "At least one reference image or
// video is required" at reference_video_urls whenever neither list had an
// item (audio references alone do not count), and refused null lists.
// The queue OpenAPI re-read on 2026-11-25
// (sha256 101dbb959290d787746b1eb9d6e2c9bd06474ce6826dd859d67c238f7d0a24a0)
// raised duration's maximum from 15 to 30 seconds; the model page prose still
// says 5 to 15, but the machine-readable input schema is the contract.
// Docs: https://fal.ai/models/heygen/heygen-video/reference-to-video/api
export const FalHeygenHeygenVideoReferenceToVideoRequestSchema = z
  .object({
    prompt: z.string().min(1).max(32000),
    duration: z.number().int().min(5).max(30).default(5),
    resolution: z.enum(["480p", "768p", "1080p", "2k"]).default("768p"),
    prompt_enhancement: z
      .enum(["turbo", "quality", "ultraquality", "disabled"])
      .default("turbo"),
    seed: z.number().int().min(0).max(4294967295).nullable().optional(),
    reference_image_urls: z.array(z.string()).max(9).optional(),
    reference_video_urls: z.array(z.string()).max(3).optional(),
    reference_audio_urls: z.array(z.string()).max(3).optional(),
    aspect_ratio: z
      .enum(["adaptive", "21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])
      .default("adaptive"),
    enable_safety_checker: z
      .boolean()
      .default(true)
      .describe(
        "Authorized callers may set false to request relaxed screening."
      ),
  })
  .strict()
  .refine(
    (v) =>
      (v.reference_image_urls?.length ?? 0) +
        (v.reference_video_urls?.length ?? 0) >
      0,
    {
      message: "At least one reference image or video is required",
      path: ["reference_video_urls"],
    }
  );
export type FalHeygenHeygenVideoReferenceToVideoRequest = z.input<
  typeof FalHeygenHeygenVideoReferenceToVideoRequestSchema
>;
export type FalHeygenHeygenVideoReferenceToVideoRequestInput =
  FalHeygenHeygenVideoReferenceToVideoRequest;
export type FalHeygenHeygenVideoReferenceToVideoParsedRequest = z.output<
  typeof FalHeygenHeygenVideoReferenceToVideoRequestSchema
>;

// HeyGen's stock avatar and voice catalogs as fal publishes them (live queue
// OpenAPI, 2026-10-23). The 1286 avatar names are byte-identical in
// fal-ai/heygen/avatar3 and avatar4 digital-twin and v2 video-agent (v3
// video-agent prepends "auto"); the 102 voice names are shared by the avatar3
// and avatar4 digital-twin and avatar4 image-to-video inputs. fal's validator
// accepted an unknown avatar and voice in a free 422 probe, but the contract is
// the OpenAPI, so the schemas keep the published lists.
const HeygenStockAvatarSchema = z.enum([
  "Abigail (Upper Body)",
  "Abigail Office Front",
  "Abigail Office Side",
  "Abigail Sofa Front",
  "Abigail Sofa Side",
  "Aditya in Brown blazer",
  "Aditya in Blue blazer",
  "Aditya in Blue shirt",
  "Aditya in Blue t-shirt",
  "Aditya in Beige blazer",
  "Adrian in Blue Shirt",
  "Adrian in Blue Suit",
  "Adrian in Blue Sweater",
  "Adriana BizTalk Front",
  "Adriana BizTalk Side",
  "Adriana Business Front 2",
  "Adriana Business Front ",
  "Adriana Business Side",
  "Adriana Nurse Front 2",
  "Adriana Nurse Front",
  "Adriana Nurse Side 2",
  "Adriana Nurse Side",
  "Adriana Nurse Sitting Side",
  "Adriana SuitSofa Front",
  "Aiko",
  "Albert in Blue Polo shirt",
  "Albert in Blue blazer",
  "Albert in Blue shirt",
  "Albert in Blue suit",
  "Albert in Khaki blazer",
  "Albert in White shirt",
  "Amanda in Blue Shirt (Front)",
  "Amanda in Blue Shirt (Left)",
  "Amanda in Blue Shirt (Right)",
  "Amanda in Grey Shirt (Front)",
  "Amanda in Grey Shirt (Left)",
  "Amanda in Grey Shirt (Right)",
  "Amanda in Maintenance (Front)",
  "Amanda in Maintenance (Left)",
  "Amanda in Maintenance (Right)",
  "Amelia Business Training Front 2",
  "Amelia Business Training Front",
  "Amelia Business Training Side 2",
  "Amelia Business Training Side",
  "Amelia Lounge Front 2",
  "Amelia Lounge Front",
  "Amelia Lounge Side 2",
  "Amelia Lounge Side",
  "Amelia Yoga Front 2",
  "Amelia Yoga Front",
  "Amelia Yoga Side 2",
  "Amelia Yoga Side",
  "Alex in Black Suit",
  "Alex in Jacket",
  "Alex in White Coat",
  "Alex in Yellow Sweater",
  "Anja Office Front",
  "Anja Office Side ",
  "Anja Sofa Front",
  "Anja Sofa Side ",
  "Ann Business Front",
  "Ann Business Sitting",
  "Ann Casual Front",
  "Ann Casual Lying",
  "Ann Casual Sitting 2",
  "Ann Casual Sitting",
  "Ann Doctor Sitting",
  "Ann Doctor Standing",
  "Ann Sweater Front",
  "Ann Sweater Side",
  "Ann Therapist",
  "Anna in White T-shirt",
  "Anna in Turtleneck T-shirt",
  "Anna in Brown T-shirt",
  "Annelise in Dark blue dress",
  "Annelise in Off white dress",
  "Annelise in Sky blue dress",
  "Annelise in White dress",
  "Annelore in Blue blazer",
  "Annelore in Blue dress",
  "Annelore in Red blazer",
  "Annelore in Red sweater",
  "Annelore in White shirt",
  "Annie in Grey Jacket",
  "Annie in White Shirt",
  "Annie in Tan Jacket",
  "Annie in Blue Casual",
  "Annie in Light Blue",
  "Annie in Brown Shirt",
  "Annie in Black Shirt",
  "Annie in Pink Suit",
  "Annie in Grey Dress",
  "Annie in Blue Vest",
  "Annie in Black V-neck Shirt",
  "Annie in Blue Suit",
  "Annie Bar Sitting Front",
  "Annie Bar Sitting Side",
  "Annie Bar Standing Front 2",
  "Annie Bar Standing Front 3",
  "Annie Bar Standing Front",
  "Annie Bar Standing Side 2",
  "Annie Bar Standing Side 3",
  "Annie Bar Standing Side",
  "Annie Business Casual Standing Front 2",
  "Annie Business Casual Standing Front",
  "Annie Business Casual Standing Side 2",
  "Annie Business Casual Standing Side",
  "Annie Casual Sitting Front 2",
  "Annie Casual Sitting Front",
  "Annie Casual Sitting Side 2",
  "Annie Casual Sitting Side",
  "Annie Casual Standing Front 2",
  "Annie Casual Standing Front",
  "Annie Casual Standing Side 2",
  "Annie Casual Standing Side",
  "Annie Desk Sitting Front 2",
  "Annie Desk Sitting Front",
  "Annie Desk Sitting Side 2",
  "Annie Desk Sitting Side",
  "Annie Lounge Standing Front",
  "Annie Lounge Standing Side",
  "Annie Office Sitting Front 2",
  "Annie Office Sitting Front",
  "Annie Office Sitting Side 2",
  "Annie Office Sitting Side",
  "Annie Office Standing Front",
  "Annie Office Standing Side",
  "Annie Sofa Sitting Front 3",
  "Annie Sofa Sitting Front",
  "Annie Sofa Sitting Side 2",
  "Annie Sofa Sitting Side 3",
  "Annie Sofa Sitting Side",
  "Annie Sofa Sitting Front 2",
  "Annie Studio Pink Sitting Front",
  "Annie Studio Pink Sitting Side",
  "Annie Studio Pink Standing Front",
  "Annie Studio Pink Standing Side",
  "Armando Casual Front",
  "Armando Casual Side",
  "Armando Suit Front",
  "Armando Suit Side",
  "Armando Sweater Front 2",
  "Armando Sweater Front",
  "Armando Sweater Side 2",
  "Armando Sweater Side",
  "Artur Office Front 2",
  "Artur Office Front",
  "Artur Office Side 2",
  "Artur Office Side",
  "Artur Sofa Casual Front 2",
  "Artur Sofa Casual Front",
  "Artur Sofa Casual Side 2",
  "Artur Sofa Causal Side",
  "Aubrey Sofa Side",
  "Aubrey (Upper Body)",
  "Aubrey Night Scene Front",
  "Aubrey Outdoor Sport Front",
  "Aubrey Outdoor Sport Side",
  "Aubrey Sofa Front",
  "August Casual Front 2",
  "August Casual Front",
  "August Cool Sitting",
  "August Cool Style",
  "August Employee Front",
  "August Hoodies Front 2",
  "August Hoodies Front",
  "Bahar (Upper Body)",
  "Bahar Business Front",
  "Bahar Business Side",
  "Bahar Business Sitting Front",
  "Bahar Business Sitting Side",
  "Bahar Casual Sitting Front 2",
  "Bahar Casual Sitting Front",
  "Bahar Casual Sitting Side 2",
  "Bahar Casual Sitting Side",
  "Bahar Denim Casual Front",
  "Bahar Denim Casual Side",
  "Bahar Denim Front",
  "Bahar Denim Side",
  "Bahar Jacket Casual Front",
  "Bahar Jacket Casual Side",
  "Bahar Jacket Front",
  "Bahar Jacket Side",
  "Bahar Suit Front",
  "Bahar Suit Side",
  "Bastien in Blue T-shirt",
  "Bastien in Blue blazer",
  "Bastien in Blue shirt",
  "Bastien in White shirt",
  "Blanka Lounge Front",
  "Blanka Lounge Side",
  "Blanka Outdoor Business Front",
  "Blanka Outdoor Business Side",
  "Blanka Outdoor Reading Front",
  "Blanka Outdoor Reading Side",
  "Blanka Picnic Front",
  "Blanka Picnic Side",
  "Bojan Business Training Front 2",
  "Bojan Business Training Front",
  "Bojan Business Training Side 2",
  "Bojan Business Training Side",
  "Bojan Lounge Front 2",
  "Bojan Lounge Front",
  "Bojan Lounge Side 2",
  "Bojan Lounge Side",
  "Bojan Sport Front 2",
  "Bojan Sport Front",
  "Bojan Sport Side 2",
  "Bojan Sport Side",
  "Bradley in Blue Polo (Front)",
  "Bradley in Blue Polo (Left)",
  "Bradley in Blue Polo (Right)",
  "Bradley in Blue Shirt (Front)",
  "Bradley in Blue Shirt (Left)",
  "Bradley in Blue Shirt (Right)",
  "Bradley in Doctor (Front)",
  "Bradley in Doctor (Left)",
  "Bradley in Doctor (Right)",
  "Brandon in Grey Suit",
  "Brandon in Blue Sweater",
  "Brandon in White Shirt",
  "Brandon Business Sitting Front",
  "Brandon Business Sitting Side",
  "Brandon Business Standing Front",
  "Brandon Business Standing Side",
  "Brandon Casual Sitting Front",
  "Brandon Casual Sitting Side",
  "Brandon Kitchen Standing Front",
  "Brandon Kitchen Standing Side",
  "Brandon Lobby Sitting Front",
  "Brandon Lobby Sitting Side",
  "Brandon Lobby Standing Front",
  "Brandon Lobby Standing Side",
  "Brandon Office Sitting Front",
  "Brandon Office Sitting Side",
  "Brandon Office Standing Front",
  "Brandon Office Standing Side",
  "Brandon Sofa Sitting Front",
  "Brandon Sofa Sitting Side",
  "Brent Office Front 2",
  "Brent Office Front",
  "Brent Office Side 2",
  "Brent Office Side",
  "Brent Sofa Front 2",
  "Brent Sofa Front",
  "Brent Sofa Side 2",
  "Brent Sofa Side",
  "Briana in White shirt",
  "Briana in Striped T-shirt",
  "Briana in Brown suit",
  "Bruce",
  "Bryan Casual Front",
  "Bryan Casual Side",
  "Bryan Fitness Coach",
  "Bryan Tech Expert",
  "Bryan Plaid Shirt Front",
  "Bryan Plaid Shirt Side",
  "Bryan Suit Front",
  "Bryan Suit Side",
  "Bryce in Black t-shirt",
  "Bryce in Blue blazer",
  "Bryce in Blue shirt",
  "Bryce in Grey blazer",
  "Bryce in White shirt",
  "Byron Business Front 2",
  "Byron Business Front",
  "Byron Business Side 2",
  "Byron Business Side",
  "Byron Business Sitting Front",
  "Byron Business Sitting Size",
  "Byron Casual Front 2",
  "Byron Casual Front",
  "Byron Casual Side 2",
  "Byron Casual Side",
  "Byron Casual Sitting Front",
  "Byron Casual Sitting Side",
  "Byron Jacket Front",
  "Byron Jacket Side",
  "Byron Sitting Front",
  "Byron Sitting Side",
  "Byron Suit Front",
  "Byron Suit Side",
  "Candace in Beige Dress (Front)",
  "Candace in Beige Dress (Left)",
  "Candace in Beige Dress (Right)",
  "Candace in Doctor (Front)",
  "Candace in Doctor (Left)",
  "Candace in Doctor (Right)",
  "Candace in Pink Blazer (Front)",
  "Candace in Pink Blazer (Right)",
  "Candace in Pink Blazer  (Left)",
  "Carla in Doctor (Front)",
  "Carla in Doctor (Left)",
  "Carla in Doctor (Right)",
  "Carla in Dress  (Left)",
  "Carla in Shirt (Front)",
  "Carla in Shirt (Left)",
  "Carla in Shirt (Right)",
  "Carlotta BizTalk Front",
  "Carlotta BizTalk Side",
  "Carlotta Business Front",
  "Carlotta Business Side",
  "Carlotta Casual Front",
  "Carlotta Casual Side",
  "Carlotta Casual Sitting Front",
  "Carlotta Casual Sitting Side",
  "Carlotta Half Front",
  "Carlotta Pink Jumpsuit Front 2",
  "Carlotta Pink Jumpsuit Front",
  "Carlotta Pink Jumpsuit Side 2",
  "Carlotta Pink Jumpsuit Side",
  "Carlotta Pink Jumpsuit Sitting Front",
  "Carlotta Pink Jumpsuit Sitting Side",
  "Caroline Business Sitting Front",
  "Caroline Business Sitting Side",
  "Caroline Business Standing Front",
  "Caroline Business Standing Side",
  "Caroline in Blue Suit",
  "Caroline in White Shirt",
  "Caroline in Yellow Casual",
  "Caroline in Yellow Skirt",
  "Caroline Casual Sitting Front",
  "Caroline Casual Sitting Side",
  "Caroline Kitchen Standing Front",
  "Caroline Kitchen Standing Side",
  "Caroline Lobby Sitting Front",
  "Caroline Lobby Sitting Side",
  "Caroline Lobby Standing Front",
  "Caroline Lobby Standing Side",
  "Caroline Office Sitting Front",
  "Caroline Office Sitting Side",
  "Caroline Office Standing Front",
  "Caroline Office Standing Side",
  "Caroline Sofa Sitting Front",
  "Caroline Sofa Sitting Side",
  "Chad in Blue Shirt (Front)",
  "Chad in Blue Shirt (Left)",
  "Chad in Blue Shirt (Right)",
  "Chad in Grey Shirt (Front)",
  "Chad in Grey Shirt (Left)",
  "Chad in Grey Shirt (Right)",
  "Chad in Maintenance (Front)",
  "Chad in Maintenance (Left)",
  "Chad in Maintenance (Right)",
  "Chakir in Headscarf (Front)",
  "Chakir in Headscarf (Left)",
  "Chakir in Headscarf (Right)",
  "Chakir in White Shirt (Front)",
  "Chakir in White Shirt (Right)",
  "Chakir in white Shirt (Left)",
  "Chloe (Upper Body)",
  "Chloe Lounge Front",
  "Chloe Lounge Side",
  "Chloe Outdoor Side",
  "Colin Business Front 2",
  "Colin Business Front",
  "Colin Jacket Front",
  "Colin Sitting Cool Style 2",
  "Colin Sitting Cool Style",
  "Colin Suit Front",
  "Colin Sweater Front",
  "Colin Sweater Sitting Front",
  "Connie Business Front",
  "Connie Business Sitting Front",
  "Connie Casual Sitting Front",
  "Connie Casual Sitting Side",
  "Connie Education Front",
  "Connie Education Side 2",
  "Connie Education Side",
  "Connie Skirt Front",
  "Connie Skirt Side",
  "Connie Skirt Sitting Front",
  "Connie Skirt Sitting Side",
  "Connie Suit Front",
  "Conrad House Front",
  "Conrad House Side",
  "Conrad Sofa Front",
  "Conrad Sofa Side",
  "Crisanto Business Front",
  "Crisanto Business Side",
  "Crisanto Chef Front 2",
  "Crisanto Chef Front",
  "Crisanto Chef Side 2",
  "Crisanto Chef Side",
  "Crisanto Chef Sitting ",
  "Crisanto Education Front",
  "Crisanto Education Side",
  "Crisanto Nurse Front 2",
  "Crisanto Nurse Front",
  "Crisanto Nurse Side 2",
  "Crisanto Nurse Side",
  "Crisanto Nurse Sitting Front",
  "Crisanto Nurse Sitting Side",
  "Crisanto Suit Front",
  "Crisanto Suit Side",
  "Daphne in Blue blazer",
  "Daphne in Blue shirt",
  "Daphne in Grey blazer",
  "Daphne in Grey suit",
  "Daphne in Pink hoodie",
  "Daphne in White t-shirt",
  "Darnell in Blue Shirt (Front)",
  "Darnell in Blue Shirt (Left)",
  "Darnell in Blue Shirt (Right)",
  "Darnell in Bordeaux Polo (Front)",
  "Darnell in Bordeaux Polo (Left)",
  "Darnell in Bordeaux Polo (Right)",
  "Darnell in Doctor (Front)",
  "Darnell in Doctor (Left)",
  "Darnell in Doctor (Right)",
  "Derya Indoor Front 2",
  "Derya Indoor Front",
  "Derya Indoor Side 2",
  "Derya Indoor Side",
  "Derya Office Front 2",
  "Derya Office Front",
  "Derya Office Side 2",
  "Derya Office Side",
  "Dexter Casual Front",
  "Dexter Casuat Side",
  "Dexter Doctor Sitting",
  "Dexter Doctor Standing",
  "Dexter Lawyer",
  "Dexter Suit Front",
  "Dexter Suit Side",
  "Dexter Winter Coat Front",
  "Dexter Winter Coat Side",
  "Diana in Black Camisole Top",
  "Diana in Striped Shirt",
  "Diana in White Shirt",
  "Diora in Blue blazer",
  "Diora in Green blazer",
  "Diora in Pink shirt",
  "Diora in White shirt",
  "Diora in White t-shirt",
  "Diran Casual Front",
  "Diran Casual Side",
  "Diran Jacket Front",
  "Diran Jacket Side",
  "Diran Macbook Business Front",
  "Diran Macbook Business Side",
  "Diran Macbook Casual Front",
  "Diran Macbook Casual Side",
  "Diran Macbook Sitting Front 2",
  "Diran Macbook Sitting Front",
  "Diran Macbook Sitting Side 2",
  "Diran Macbook Sitting Side",
  "Diran Suit Front",
  "Diran Suit Side",
  "Diran iPad Front",
  "Diran iPad Side",
  "Diran iPad Sitting Front",
  "Diran iPad Sitting Side",
  "Elenora Casual Front",
  "Elenora Casual Side",
  "Elenora Fitness Coach",
  "Elenora Fitness Coach 2",
  "Elenora Tech Expert",
  "Elenora Suit Front",
  "Elenora Suit Side",
  "Elenora YellowDress Front",
  "Elenora YellowDress Side",
  "Emanuel Office Front",
  "Emanuel Office Side",
  "Emanuel Sofa Front",
  "Emanuel Sofa Side",
  "Emery in Blue blazer",
  "Emery in Blue suit",
  "Emery in Green shirt",
  "Emery in Khaki blazer",
  "Emery in Red blazer",
  "Emery in White t-shirt",
  "Emilia Outdoor Business Front",
  "Emilia Outdoor Business Side",
  "Emilia Outdoor Yoga Front 2",
  "Emilia Outdoor Yoga Front",
  "Emilia Outdoor Yoga Side",
  "Emilia Picnic Front",
  "Emilia Picnic Side",
  "Edward in Black Suit",
  "Edward",
  "Edward in Blue Shirt",
  "Esmond in Black coat",
  "Esmond in Black shirt",
  "Esmond in Blue blazer",
  "Esmond in Blue suit",
  "Esmond in Grey sweater",
  "Fernando Business Indoor Front",
  "Fernando Business Indoor Side",
  "Fernando OutdoorChair Front 2",
  "Fernando Outdoor Chair Front",
  "Fernando Outdoor Chair Side",
  "Fernando Outdoor Front",
  "Fernando Outdoor Side",
  "Fernando Outdoor Table Front",
  "Fernando Outdoor Table Side",
  "Fina Business Sitting Front",
  "Fina Business Sitting Side",
  "Fina Casual Front 2",
  "Fina Casual Front",
  "Fina Casual Side 2",
  "Fina Casual Side",
  "Fina Casual Sitting Front",
  "Fina Casual Sitting Side",
  "Fina Denim Front",
  "Fina Denim Side",
  "Fina Denim Sitting Front",
  "Fina Employee Front",
  "Fina Employee Side",
  "Fina Suit Front",
  "Fina Suit Side",
  "Fina Support Front",
  "Fina Support Side",
  "Florin Business Sitting Front",
  "Florin Business Sitting Side",
  "Florin Maintain Front 2",
  "Florin Maintain Front",
  "Florin Maintain Side 2",
  "Florin Maintain Side",
  "Florin Maintain Siiting Front",
  "Florin Maintain Siiting Side",
  "Florin Suit Front 2",
  "Florin Suit Front",
  "Florin Suit Side 2",
  "Florin Suit Side",
  "Francis in Blazer (Front)",
  "Francis in Blazer (Left)",
  "Francis in Blazer (Right)",
  "Francis in Doctor (Front)",
  "Francis in Doctor (Left)",
  "Francis in Doctor (Right)",
  "Francis in Shirt (Front)",
  "Francis in Shirt (Left)",
  "Francis in Shirt (Right)",
  "Fred in Blue Long Shirt (Front)",
  "Fred in Blue Long Shirt (Left)",
  "Fred in Blue Long Shirt (Right)",
  "Fred in Blue Short Shirt (Front)",
  "Fred in Blue Short Shirt (Left)",
  "Fred in Blue Short Shirt (Right)",
  "Freja in Blue blazer",
  "Freja in Grey blazer",
  "Freja in White blazer",
  "Freja in White polo shirt",
  "Freja in White shirt",
  "Gabriel in Black Sweatshirt",
  "Gabriel in Blue Suit",
  "Gabriel in Gray Shirt",
  "Gala Bedroom Front",
  "Gala Business Sofa Front 2",
  "Gala Business Sofa Front 3",
  "Gala Business Sofa Front",
  "Gala Business Sofa Side 2",
  "Gala Business Sofa Side 3",
  "Gala Business Sofa Side",
  "Gala Casual Sofa with iPad Front",
  "Gala Casual Sofa with iPad Side 2",
  "Gala Casual Sofa with iPad Side",
  "Gala Office Front",
  "Gala Office Side",
  "Gala Sofa Front 2",
  "Gala Sofa Front 3",
  "Gala Sofa Front",
  "Gala Sofa Side 2",
  "Gala Sofa Side 3",
  "Gala Sofa Side",
  "Georgia (Upper Body)",
  "Georgia Casual Front",
  "Georgia Casual Side",
  "Georgia Office Front",
  "Georgia Office Side",
  "Gerardo Sofa Side",
  "Gerardo Indoor Front",
  "Gerardo Indoor Side",
  "Gerardo Night Scene Front 2",
  "Gerardo Night Scene Front",
  "Gerardo Outdoor Sport Front",
  "Gerardo Outdoor Sport Side",
  "Gerardo Sofa Front",
  "Giulia Office Front 2",
  "Giulia Office Front",
  "Giulia Office Side 2",
  "Giulia Office Side",
  "Giulia Sofa Front",
  "Giulia Sofa Side",
  "Giulia Sofa  Front 2",
  "Giulia Sofa  Side 3",
  "Hada Casual Cup Front",
  "Hada Casual Cup Side",
  "Hada Casual Front",
  "Hada Casual Side",
  "Hada Casual Sitting Front 2",
  "Hada Casual Sitting Front",
  "Hada Casual Sitting Side 2",
  "Hada Casual Sitting Side",
  "Hada LivelyGestures Front",
  "Hada LivelyGestures Side",
  "Hada LivelyGestures Sitting Front",
  "Hada LivelyGestures Sitting Side",
  "Hada Suit Front 2",
  "Hada Suit Front",
  "Hada Suit Side 2",
  "Hada Suit Side",
  "Hada Suit Sitting Front 2",
  "Hada Suit Sitting Front",
  "Hada Suit Sitting Side",
  "Harrison in Black Suit",
  "Harrison in Gray Suit",
  "Harrison in White Shirt",
  "Ian in Beige Shirt",
  "Ian in Black Jacket",
  "Ian in Gray Suit",
  "Ida Lounge Front 2",
  "Ida Lounge Front",
  "Ida Lounge Side 2",
  "Ida Lounge Side",
  "Ida Sofa Front 2",
  "Ida Sofa Front",
  "Ida Sofa Side 2",
  "Ida Sofa Side",
  "Iker in Almond sweater",
  "Iker in Black blazer",
  "Iker in Blue shirt",
  "Iker in Grey blazer",
  "Iker in White shirt",
  "Imelda BizTalk Front",
  "Imelda BizTalk Side",
  "Imelda Business Front",
  "Imelda Business Side",
  "Imelda Business Sitting Front 2",
  "Imelda Business Sitting Front",
  "Imelda Business Sitting Side 2",
  "Imelda Business Sitting Side",
  "Imelda Casual Front",
  "Imelda Casual Side",
  "Imelda Coat Front 2",
  "Imelda Coat Front",
  "Imelda Coat Side",
  "Imelda Customer Support Front",
  "Imelda Customer Support Side",
  "Imelda Full Side ",
  "Imelda Suit Front",
  "Imelda Suit Side",
  "Ivan in Black Suit",
  "Ivan in Gary Suit",
  "Ivan in Suit",
  "Ivan in Sweater",
  "Jason in Black Jacket",
  "Jason in Blue Suit",
  "Jason in Gray Shirt",
  "Javi Intense Sitting Speaking Front",
  "Javi Intense Sitting Speaking Side",
  "Javi Intense Sitting Speaking ",
  "Javi Intense Speaking Front 2",
  "Javi Intense Speaking Front 3",
  "Javi Intense Speaking Front",
  "Javi Intense Speaking Side 3",
  "Javi Intense Speaking Side",
  "Javi in Passionate Gestures 2",
  "Javi in Passionate Gestures 3",
  "Javi in Passionate Gestures",
  "Jin (Upper Body)",
  "Jin Blue Casual Front",
  "Jin Blue Casual Side",
  "Jin Business Café Mode Front",
  "Jin Business Café Mode Side",
  "Jin Business Sitting Front",
  "Jin Business Sitting Side",
  "Jin Casual Café Mode Front",
  "Jin Casual Café Mode Side",
  "Jin Casual Sitting Front",
  "Jin Casual Sitting Side",
  "Jin Suit Front",
  "Jin Suit Side",
  "Jin Vest Front",
  "Jin Vest Side",
  "Jin Vest Sitting Front",
  "Jin Vest Sitting Side",
  "Jin in Education Front",
  "Jin in Education Side",
  "Jinwoo in Black vest",
  "Jinwoo in Blue suit",
  "Jinwoo in White T-shirt",
  "Jinwoo in White shirt",
  "Jinwoo in White suit",
  "Jocelyn Office Front 2",
  "Jocelyn Office Front",
  "Jocelyn Office Side 2",
  "Jocelyn Office Side",
  "Jocelyn Sofa Front 2",
  "Jocelyn Sofa Front",
  "Jocelyn Sofa Side 2",
  "Jocelyn Sofa Side",
  "Joel Couch Front",
  "Joel Couch Side",
  "Joel Gym Front",
  "Joel Gym Side",
  "Joel Mountain Front",
  "Joel Mountain Side",
  "Jonas (Upper Body)",
  "Jonas Gym Front 2",
  "Jonas Gym Front",
  "Jonas Gym Side 2",
  "Jonas Gym Side ",
  "June Office Front 2",
  "Juan Office Front",
  "Juan Office Side 2",
  "Juan Office Side",
  "Juan Sofa Front 2",
  "Juan Sofa Front",
  "Juan Sofa Side 2",
  "Juan Sofa Side",
  "Judita (Upper Body)",
  "Judita Yoga Front 2",
  "Judita Yoga Front",
  "Judita Yoga Side 2",
  "Judita Yoga Side",
  "Judith (Upper Body)",
  "Judith Business Front 2",
  "Judith Business Front",
  "Judith Business Sitting Front",
  "Judith Casual Front",
  "Judith Casual Sitting Front",
  "Judith Suit Front",
  "Judy Business Front",
  "Judy Business Side",
  "Judy Business Sitting Front",
  "Judy Casual Front",
  "Judy Casual Side",
  "Judy Casual Sitting",
  "Judy ConfidentSpeaking Front",
  "Judy ConfidentSpeaking Side",
  "Judy Doctor Sitting",
  "Judy Doctor Standing",
  "Judy Lawyer",
  "Judy NurseSitting Front 2",
  "Judy NurseSitting Front",
  "Judy NurseSitting Side 2",
  "Judy NurseSitting Side",
  "Judy Nurse Front 2",
  "Judy Nurse Front",
  "Judy Nurse OnDuty Front",
  "Judy Nurse OnDuty Side",
  "Judy Nurse Side 2",
  "Judy Nurse Side",
  "Judy Suit Front",
  "Judy Suit Side",
  "Judy Teacher Sitting",
  "Judy HR",
  "Judy Teacher Standing",
  "June (Upper Body)",
  "June HR",
  "June Office Front",
  "June Office Side 2",
  "June Office Side",
  "June Sofa Casual Front 2",
  "June Sofa Casual Front",
  "June Sofa Casual Side 2",
  "June Sofa Casual Side",
  "Justin in Black Shirt",
  "Justin in Black Suit",
  "Justin in White Shirt",
  "Justo Business Front 2",
  "Justo Business Front",
  "Justo Business Side 2",
  "Justo Business Side",
  "Justo Casual Sitting",
  "Justo CustomerService Front 2",
  "Justo CustomerService Front",
  "Justo CustomerService Side",
  "Justo CustomerService Sitting Front",
  "Justo CustomerService Sitting Side",
  "Justo EmployeeTraining Front",
  "Justo Suit Casual Front ",
  "Justo Suit Casual Side ",
  "Karolin in Gray Suit",
  "Karolin in Sweatshirt",
  "Karolin in Black Suit",
  "Kavya Indoor Front",
  "Kavya Indoor Side",
  "Kavya Outdoor Side",
  "Kavya Outdoor Sport Front",
  "Kavya Outdoor Sport Side",
  "Kavya Sofa Front",
  "Kavya Sofa Side",
  "Kelly in Blue Shirt  (Front)",
  "Kelly in Blue Shirt (Left)",
  "Kelly in Blue Shirt (Right)",
  "Kelly in Doctor (Front)",
  "Kelly in Doctor (Left)",
  "Kelly in Doctor (Right)",
  "Kelly in Pink Shirt (Front)",
  "Kelly in Pink Shirt (Left)",
  "Kelly in Pink Shirt (Right)",
  "Klara in Black blazer",
  "Klara in Blue blazer",
  "Klara in Blue dress",
  "Klara in Pink shirt",
  "Klara in White blazer",
  "Klara in White shirt",
  "Kristin in Lace Dress",
  "Kristin in V-neck Shirt",
  "Kristin in Black Suit",
  "Leos Office Front 2",
  "Leos Office Front",
  "Leos Office Side 2",
  "Leos Office Side",
  "Leos Sofa Front 2",
  "Leos Sofa Front",
  "Leos Sofa Side 2",
  "Leos Sofa Side",
  "Leszek Lounge Front",
  "Leszek Lounge Side",
  "Leszek Outdoor Business Front",
  "Leszek Outdoor Business Side",
  "Leszek Outdoor Casual Front",
  "Leszek Outdoor Casual Side",
  "Leszek Sofa Front",
  "Leszek Sofa Side",
  "Leah",
  "Leah in Black Suit",
  "Lina Casual Front 2",
  "Lina Casual Front",
  "Lina Casual Side 2",
  "Lina Casual Side",
  "Lina Casual Sitting Front",
  "Lina Casual Sitting Side",
  "Lina Dress Front",
  "Lina Dress Side 2",
  "Lina Dress Side",
  "Lina Dress Sitting Front",
  "Lina Dress Sitting Side",
  "Lina Sweater Front 2",
  "Lina Sweater Front",
  "Lina Sweater Side 2",
  "Lina Sweater Side",
  "Lina Sweater Sitting Front 2",
  "Lina Sweater Sitting Front",
  "Lina Sweater Sitting Side 2",
  "Lina Sweater Sitting Side",
  "Lisa",
  "Luca",
  "Lucien in Black coat",
  "Lucien in Black polo-shirt",
  "Lucien in Blue blazer",
  "Lucien in Blue shirt",
  "Lucien in Grey blazer",
  "Lucien in White shirt",
  "Luke in Brown Suit",
  "Luke in Yellow Jacket",
  "Luke in Blue Suit",
  "Marcus (Upper Body)",
  "Marcus Café Front 2",
  "Marcus Café Front",
  "Marcus Café Side 2",
  "Marcus Café Side",
  "Marcus Casual Front",
  "Marcus Casual Side",
  "Marcus Casual Sitting Front 2",
  "Marcus Casual Sitting Front",
  "Marcus Casual Sitting Side 2",
  "Marcus Casual Sitting Side",
  "Marcus Denim Jacket Front",
  "Marcus Denim Jacket Side",
  "Marcus Education Front",
  "Marcus Education Side",
  "Marcus Sitting Front",
  "Marcus Sitting Side",
  "Marcus Suit Front",
  "Marcus Suit Side",
  "Maria in Suit",
  "Maria in Sweater",
  "Maria in Black Suit",
  "Martina Office Front 2",
  "Martina Office Front",
  "Martina Office Side 2",
  "Martina Office Side",
  "Martina Sofa Front 2",
  "Martina Sofa Front",
  "Martina Sofa Side 2",
  "Martina Sofa Side",
  "Masha Office Front 2",
  "Masha Office Front",
  "Masha Office Side 2",
  "Masha Office Side",
  "Masha Sofa Casual Front 2",
  "Masha Sofa Casual Front",
  "Masha Sofa Casual Side 2",
  "Masha Sofa Casual Side",
  "Mason in Blue Suit",
  "Mason in White Shirt",
  "Mason in Blue Sweater",
  "Matteo Office Front 2",
  "Matteo Office Front",
  "Matteo Office Side 2",
  "Matteo Office Side",
  "Matteo Sofa Front 2",
  "Matteo Sofa Front",
  "Matteo Sofa Side 2",
  "Matteo Sofa Side",
  "Max (Upper Body)",
  "Max Indoor Front",
  "Max Indoor Side",
  "Max Outdoor Sport Front",
  "Max Outdoor Sport Side",
  "Milena Office Front 2",
  "Milena Office Front",
  "Milena Office Side 2",
  "Milena Office Side",
  "Milena Sofa Front 2",
  "Milena Sofa Front",
  "Milena Sofa Side 2",
  "Milena Sofa Side",
  "Miles (Upper Body)",
  "Miles Outdoor Front",
  "Miles Outdoor Side",
  "Miles Sofa Front 2",
  "Miles Sofa Front",
  "Miles Sofa Side 2",
  "Miles Sofa Side",
  "Minho in Blue blazer",
  "Minho in Blue shirt",
  "Minho in Green polo-shirt",
  "Minho in Khaki jacket",
  "Minho in White shirt",
  "Minho in White t-shirt",
  "Mireia Business Indoor Front",
  "Mireia Business Indoor Side",
  "Mireia Outdoor Chair Front",
  "Mireia Outdoor Front",
  "Mireia Outdoor Side",
  "Mireia Outdoor Table Front",
  "Mireia Outdoor Table Side",
  "Miyu Office Front 2",
  "Miyu Office Front",
  "Miyu Office Side 2",
  "Miyu Office Side",
  "Miyu Sofa Business Front",
  "Miyu Sofa Business Side",
  "Miyu Sofa Casual Front 2",
  "Miyu Sofa Casual Front",
  "Miyu Sofa Casual Side 2 ",
  "Miyu Sofa Casual Side",
  "Nadim in Black blazer",
  "Nadim in Blue blazer",
  "Nadim in Blue jacket",
  "Nadim in Puffer vest",
  "Nadim in White shirt",
  "Neil in Black Shirt",
  "Neil in Black Suit ",
  "Neil in Yellow Jacket",
  "Nico",
  "Noah Lobby Front 2",
  "Noah Lobby Front",
  "Noah Lobby Side 2",
  "Noah Lobby Side",
  "Noah Office Front 2",
  "Noah Office Front",
  "Noah Office Side 2",
  "Noah Office Side",
  "Noah Sofa Front 2",
  "Noah Sofa Front ",
  "Noah Sofa Side 2",
  "Noah Sofa Side",
  "Nour in Black blazer",
  "Nour in Brown dress",
  "Nour in Grey hoodie",
  "Nour in Sporty vest",
  "Nour in White shirt",
  "Odelia in Blue Suit",
  "Odelia in Red Dress ",
  "Odelia in Yellow Suit",
  "Onat (Upper Body)",
  "Onat Casual Front",
  "Onat Casual Side",
  "Onat Casual Sitting Front",
  "Onat Casual Sitting Side",
  "Onat Macbook Front 2",
  "Onat Macbook Front",
  "Onat Macbook Side 2",
  "Onat Macbook Side",
  "Onat Suit Front",
  "Onat Suit Side",
  "Onat Suit Sitting Front",
  "Onat Suit Sitting Side",
  "Onat iPad Front",
  "Onat iPad Side",
  "Onat iPad Sitting Front",
  "Onat iPad Sitting Side",
  "Oxana (Upper Body)",
  "Oxana Gym Front 2",
  "Oxana Gym Front",
  "Oxana Gym Side 2",
  "Oxana Gym Side",
  "Oxana Office Front 2",
  "Oxana Office Front",
  "Oxana Office Side 2",
  "Oxana Office Side",
  "Oxana Sofa Front 2",
  "Oxana Sofa Front",
  "Oxana Sofa Side 2",
  "Oxana Sofa Side",
  "Oxana Yoga Front 2",
  "Oxana Yoga Front",
  "Oxana Yoga Side 2",
  "Oxana Yoga Side",
  "Patrizio Business Training Front",
  "Patrizio Business Training Side",
  "Patrizio Office Front",
  "Patrizio Office Side 2",
  "Patrizio Office Side",
  "Patrizio Sofa Front",
  "Patrizio Sofa Side",
  "Piper Business Sofa Front",
  "Piper Business Sofa Side",
  "Piper Education Front",
  "Piper Education Side",
  "Rasmus Lounge Front 2",
  "Rasmus Lounge Front",
  "Rasmus Lounge Side 2",
  "Rasmus Lounge Side",
  "Rasmus Sofa Front 2",
  "Rasmus Sofa Front",
  "Rasmus Sofa Side 2",
  "Rasmus Sofa Side",
  "Raul (Upper Body)",
  "Raul Business Sofa Front 2",
  "Raul Business Sofa Front",
  "Raul Business Sofa Side 2",
  "Raul Business Sofa Side",
  "Raul Casual Sofa Front 2",
  "Raul Casual Sofa Front",
  "Raul Casual Sofa Side 2",
  "Raul Casual Sofa Side",
  "Raul Casual Sofa no iPad Front",
  "Raul Casual Sofa no iPad Side",
  "Raul Casual Sofa with iPad Front",
  "Raul Casual Sofa with iPad Side",
  "Raul Office Front 2",
  "Raul Office Front",
  "Raul Office Side",
  "Raul Sofa Front 2",
  "Raul Sofa Front",
  "Raul Sofa Side 2",
  "Raul Sofa Side",
  "Rebecca",
  "Ren (Upper Body)",
  "Ren Office Front 2",
  "Ren Office Front",
  "Ren Office Side 2",
  "Ren Office Side",
  "Ren Sofa Business Front",
  "Ren Sofa Business Side",
  "Ren Sofa Casual Front 2",
  "Ren Sofa Casual Front",
  "Ren Sofa Casual Side 2 ",
  "Ren Sofa Casual Side",
  "Riley (Upper Body)",
  "Riley Casual Front",
  "Riley Casual Side",
  "Riley Office Front",
  "Riley Office Side",
  "Roman Outdoor Sport Front",
  "Roman Outdoor Sport Side",
  "Sabine Office Front 2",
  "Sabine Office Front",
  "Sabine Office Side",
  "Sabine Sofa Side",
  "Salma in headscarf (Front)",
  "Salma in headscarf (Left)",
  "Salma in headscarf (Right)",
  "Santa Avatar Present Standing ",
  "Santa Avatar Sitting 2",
  "Santa Avatar Sitting",
  "Santa Avatar Sitting Side",
  "Santa Avatar Standing",
  "Santa Fireplace Front",
  "Santa Fireplace Side",
  "Saskia in Blue blazer",
  "Saskia in Blue shirt",
  "Saskia in Green blazer",
  "Saskia in Grey vest",
  "Saskia in White blazer",
  "Scarlett Couch Front 2",
  "Scarlett Couch Front",
  "Scarlett Couch Side 2",
  "Scarlett Couch Side",
  "Scarlett Fireplace Front",
  "Scarlett Fireplace Side",
  "Scarlett Hall Front",
  "Scarlett Hall Side",
  "Scarlett Yoga Front",
  "Scarlett Yoga Side",
  "Seema Business Front",
  "Seema Business Side",
  "Seema Business Sitting Side",
  "Seema Casual Front",
  "Seema Casual Side",
  "Seema Casual Sitting Front",
  "Seema Casual Sitting Side",
  "Seema Nurse Front 2",
  "Seema Nurse Front",
  "Seema Nurse Side 2",
  "Seema Nurse Side",
  "Shawn Business Front",
  "Shawn Business Side",
  "Shawn Casual Sitting Front",
  "Shawn Casual Sitting Side",
  "Shawn Sitting Front",
  "Shawn Sitting Side",
  "Shawn Suit Front",
  "Shawn Suit Side",
  "Shawn Therapist",
  "Shirley Business Front",
  "Shirley Business Side",
  "Shirley Casual Front 2",
  "Shirley Casual Front",
  "Shirley Casual Side",
  "Shirley Casual Sitting Front 2",
  "Shirley Casual Sitting Front",
  "Shirley Casual Sitting Side 2",
  "Shirley Casual Sitting Side",
  "Shirley Education Front",
  "Shirley Education Side 2",
  "Shirley Education Side",
  "Shirley Sitting Front",
  "Shirley Sitting Side",
  "Shirley Skirt Front",
  "Shirley Skirt Side",
  "Shirley Suit Front",
  "Shirley Suit Side",
  "Silas (Upper Body)",
  "Silas Customer Support",
  "Silas HR",
  "Silas Lounge Front",
  "Silas Lounge Side",
  "Silas Sofa Side 2",
  "Silas Sofa Side",
  "Sloane in Blue dress",
  "Sloane in Grey suit",
  "Sloane in Pink sweater",
  "Sophia in Black Shirt",
  "Sophia in Suit ",
  "Sophia in White Suit",
  "Sophie",
  "Stacy in Doctor (Front)",
  "Stacy in Doctor (Left)",
  "Stacy in Doctor (Right)",
  "Stacy in Dress (Front)",
  "Stacy in Dress (Left)",
  "Stacy in Dress (Right)",
  "Stacy in Shirt (Front)",
  "Stacy in Shirt (Left)",
  "Stacy in Shirt (Right)",
  "Susan in Black Shirt",
  "Susan in Black Suit",
  "Susan in Suit",
  "Tahlia in Blue dress",
  "Tahlia in Blue suit",
  "Tahlia in Dark blue suit",
  "Tahlia in Red suit",
  "Tahlia in White shirt",
  "Teodor (Upper Body)",
  "Teodor Office Front 2",
  "Teodor Office Front",
  "Teodor Office Side 2",
  "Teodor Office Side",
  "Teodor Sofa Front 2",
  "Teodor Sofa Front",
  "Teodor Sofa Side 2",
  "Teodor Sofa Side",
  "Timothy (Upper Body)",
  "Timothy Casual Front",
  "Timothy Casual Side",
  "Timothy Office Front",
  "Timothy Office Side",
  "Tito Casual Front 2",
  "Tito Casual Front",
  "Tito Casual Side 2",
  "Tito Casual Side",
  "Tito Casual Sitting Front",
  "Tito Casual Sitting Side",
  "Tito Coat Front 2",
  "Tito Coat Front",
  "Tito Coat Full Side",
  "Tito Coat Side 2",
  "Tito Coat Side",
  "Tito Painter Front",
  "Tito Painter Full Side",
  "Tito Painter Side",
  "Tito Painter Sitting Front",
  "Tito Painter Sitting Side",
  "Travis in Polo Shirt",
  "Travis in Gray Suit",
  "Travis in Black Suit",
  "Trevor  in Plaid Shirt",
  "Trevor in Blue Shirt",
  "Trevor in Blue Suit",
  "Trevor in Suit",
  "Tuba Business Chair Front",
  "Tuba Business Chair Side",
  "Tuba Business Front",
  "Tuba Business Side",
  "Tuba Business Sofa Front",
  "Tuba Business Sofa Side",
  "Tuba Casual Front",
  "Tuba Casual Side",
  "Tuba Casual Sitting Front",
  "Tuba Casual Sitting Side",
  "Tuba Macbook Front",
  "Tuba Macbook Side",
  "Veit Office Front",
  "Veit Office Side",
  "Veit Sofa Front",
  "Veit Sofa Side",
  "Vernon Office Front 2",
  "Vernon Office Front",
  "Vernon Office Side 2",
  "Vernon Office Side",
  "Verena Office Front",
  "Verena Office Side",
  "Verena Sofa Front",
  "Verena Sofa Side",
  "Vernon (Upper Body)",
  "Vernon Lounge Front 2",
  "Vernon Lounge Side 2",
  "Vernon Lounge Side",
  "Vince (Upper Body)",
  "Vince Business Sofa Front",
  "Vince Business Training Front",
  "Vince Business Training Side 2",
  "Vince Business Training Side",
  "Vince Sofa Casual Front 2",
  "Vince Sofa Casual Front",
  "Vince Sofa Casual Side 2",
  "Vince Sofa Casual Side",
  "Violante Brown Suit Front 2",
  "Violante Brown Suit Front ",
  "Violante Business Sitting Front",
  "Violante Business Sitting Side",
  "Violante Casual Sitting Front ",
  "Violante Casual Sitting Side",
  "Violante Sport Front 2",
  "Violante Sport Front",
  "Violante Sport Side",
  "Violante Sport Sitting Side",
  "Violante Suit Front",
  "Vivianna in Black shirt",
  "Wade in Black Suit",
  "Wade in Black Jacket",
  "Wade in Gray Jacket",
  "Yola Active Speaking Front",
  "Yola Active Speaking Side",
  "Yola Business Front",
  "Yola Business Side",
  "Yola Calm Speaking Front",
  "Yola Calm Speaking Side",
  "Yola Casual Front",
  "Yola Casual Side",
  "Yola Employee Badge Front",
  "Yola Employee Badge Side",
  "Zosia in Blue blazer",
  "Zosia in Green dress",
  "Zosia in Khaki blazer",
  "Zosia in White dress",
  "Zosia in Yellow shirt",
  "Austin in Suit",
  "Austin in Blue Casual Suit",
  "Austin in Black Jacket",
  "Austin in Blue Suit",
  "Candace in Pink Blazer (Upper Body)",
  "Chad in Blue Shirt (Upper Body)",
  "Daisy in Suit",
  "Daisy in Shirt",
  "Daisy in Dress",
  "Daisy in T-shirt",
  "Francis in Blazer (Upper Body)",
  "Matthew",
  "Matthew in Suit",
  "Matthew in Flowery Shirt",
  "Matthew in Grey Sweater",
  "Nik in Black Shirt",
  "Nik in Blue Sweater",
  "Tyler in Casual Suit",
  "Tyler in Shirt",
  "Tyler in Suit",
]);
const HeygenStockVoiceSchema = z.enum([
  "Warm Pro Narrator",
  "Chill Brian",
  "Ivy",
  "John Doe",
  "Monika Sogam",
  "Hope ",
  "Archer ",
  "Brittney",
  "Patrick",
  "David Castlemore",
  "Michael C",
  "Adam Stone ",
  "Juniper",
  "Cassidy ",
  "Jessica Anne Bogart",
  "Arabella",
  "Andrew",
  "Spuds Oxley ",
  "Grace Elder",
  "Helen",
  "Canyon Rivers",
  "Derya - Lifelike - Excited 🤩",
  "Mellow Marcus",
  "Jack Sterling - Broadcaster 🎙️",
  "Brenda - UGC - 1.mp4",
  "Reid",
  "Reagan",
  "Terry",
  "Jenny",
  "Radio Rick",
  "Denise",
  "Tim in car - Excited 🤩",
  "Iskander",
  "Thompson",
  "Delicate Daisy - Excited 🤩",
  "Kingston",
  "George UGC 1",
  "Bold Blake",
  "Jane",
  "Expressive Evan",
  "Marianne - IA",
  "Aaron",
  "Modern Recipe Host - Voice 1",
  "Willow",
  "Cute Chloe - Friendly 😊",
  "Rafael",
  "June - Lifelike",
  "Crisp Chloe",
  "Slick Simon",
  "Nassim - Informative",
  "Baritone Ben",
  "Maxwell",
  "Ellie Faye - Excited 🤩",
  "Milani",
  "Feisty Fiona - Excited 🤩",
  "Professor Dean",
  "Rose - UGC - 1.mp4",
  "Shona",
  "Hudson Wilder",
  "Ann - IA",
  "Alastair Kensington",
  "Oxley",
  "Christina",
  "Andrew Rizz ",
  "Peyton",
  "Gerardo - Outdoor",
  "Chloe - Lifelike",
  "Stephanie",
  "Anthony - IA",
  "Signal - Voice 1",
  "Luca",
  "Lisa - Voice 1",
  "T.W.Tucker",
  "Jack Sullivan - Serious 😐",
  "Winter",
  "Mireia - Lifelike",
  "Georgia",
  "Stella",
  "Masha - Lifelike",
  "Charming Charles - Friendly 😊",
  "Serenity",
  "Annie - Excited",
  "Ralph",
  "Bethany",
  "Dominic",
  "Mason Finn",
  "Leena",
  "Veteran Victor",
  "Tamara",
  "Nik Public",
  "Calm Chloe",
  "Sevik",
  "Reilly",
  "Raul",
  "Imposing Ian",
  "Relaxed Ray",
  "Dexter - Professional",
  "Relaxed Rick",
  "Edwin",
  "Rupert Blackwood",
  "Ginny",
  "Hope",
]);

// The character and voice objects of the avatar3 and avatar4 digital-twin inputs
// (identical in both live OpenAPIs).
const HeygenDigitalTwinCharacterSchema = z
  .object({
    avatar: HeygenStockAvatarSchema.describe(
      "ID of the avatar to use in the video"
    ),
    avatar_style: z
      .enum(["normal", "circle", "closeUp"])
      .default("closeUp")
      .describe("Style of the avatar display"),
  })
  .describe("Character configuration for the video");
const HeygenDigitalTwinTextVoiceSchema = z
  .object({
    prompt: z
      .string()
      .nullable()
      .optional()
      .describe("The text that the avatar will speak in the video"),
    voice: HeygenStockVoiceSchema.nullable()
      .optional()
      .describe("Name of the voice to use for the avatar"),
    voice_id: z
      .string()
      .nullable()
      .optional()
      .describe(
        "Direct voice ID. When provided, this is used instead of looking up the voice by name."
      ),
    speed: z
      .number()
      .min(0.5)
      .max(2)
      .nullable()
      .default(1)
      .describe("Speed of the speech (0.5 to 2.0)"),
  })
  .describe("Voice configuration for the character");

// Pinned to the live queue OpenAPI read on 2026-10-23
// (sha256 c088f32e3ae911b2441ead3f5a600eec4f70f1e0bc63f3e863d578367e618ffc).
// Field order follows x-fal-order-properties. The input is open: free 422
// probes accepted unknown fields at every level, an empty voice object and
// nulls, and confirmed the avatar_style, speed and aspect_ratio rules.
// Docs: https://fal.ai/models/fal-ai/heygen/avatar3/digital-twin/api
export const FalHeygenAvatar3DigitalTwinRequestSchema = z.object({
  character: HeygenDigitalTwinCharacterSchema,
  voice: HeygenDigitalTwinTextVoiceSchema,
  audio_url: z
    .string()
    .nullable()
    .optional()
    .describe(
      "URL of an audio file for the avatar to lip-sync to. When provided, the avatar uses this audio instead of text-to-speech."
    ),
  resolution: z
    .enum(["360p", "480p", "540p", "720p", "1080p"])
    .default("720p")
    .describe(
      "Video resolution preset. Options: 360p, 480p, 540p, 720p, 1080p"
    ),
  aspect_ratio: z
    .enum(["16:9", "9:16", "4:5", "5:4", "1:1"])
    .default("16:9")
    .describe(
      "Aspect ratio of the output video. Use '9:16' for portrait (vertical) videos, '16:9' for landscape, '1:1' for square, '4:5' for portrait social video, or '5:4' for landscape social video."
    ),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe("Authorized callers may set false to request relaxed screening."),
});
export type FalHeygenAvatar3DigitalTwinRequest = z.input<
  typeof FalHeygenAvatar3DigitalTwinRequestSchema
>;
export type FalHeygenAvatar3DigitalTwinRequestInput =
  FalHeygenAvatar3DigitalTwinRequest;
export type FalHeygenAvatar3DigitalTwinParsedRequest = z.output<
  typeof FalHeygenAvatar3DigitalTwinRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-10-23
// (sha256 fb0e640568d5eba6dab7fd146f72be4938d10c14c16e9fd356889c9d98630d23).
// Field order follows x-fal-order-properties. The input equals avatar3's
// except that aspect_ratio adds "auto"; free 422 probes drew the same field
// errors (open input, unknown avatar and voice names accepted).
// Docs: https://fal.ai/models/fal-ai/heygen/avatar4/digital-twin/api
export const FalHeygenAvatar4DigitalTwinRequestSchema = z.object({
  character: HeygenDigitalTwinCharacterSchema,
  voice: HeygenDigitalTwinTextVoiceSchema,
  audio_url: z
    .string()
    .nullable()
    .optional()
    .describe(
      "URL of an audio file for the avatar to lip-sync to. When provided, the avatar uses this audio instead of text-to-speech."
    ),
  resolution: z
    .enum(["360p", "480p", "540p", "720p", "1080p"])
    .default("720p")
    .describe(
      "Video resolution preset. Options: 360p, 480p, 540p, 720p, 1080p"
    ),
  aspect_ratio: z
    .enum(["16:9", "9:16", "4:5", "5:4", "1:1", "auto"])
    .default("16:9")
    .describe(
      "Aspect ratio of the output video. Supported values: '16:9', '9:16', '4:5', '5:4', '1:1', and 'auto'. 'auto' preserves the source aspect ratio when HeyGen can read it, falling back to '16:9' otherwise."
    ),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe("Authorized callers may set false to request relaxed screening."),
});
export type FalHeygenAvatar4DigitalTwinRequest = z.input<
  typeof FalHeygenAvatar4DigitalTwinRequestSchema
>;
export type FalHeygenAvatar4DigitalTwinRequestInput =
  FalHeygenAvatar4DigitalTwinRequest;
export type FalHeygenAvatar4DigitalTwinParsedRequest = z.output<
  typeof FalHeygenAvatar4DigitalTwinRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-10-23
// (sha256 8b7bd442063f5217a7d5e9237d22fa3770fba78a899225f38bbdfde8e4bd7191).
// Field order follows x-fal-order-properties. The input is open; free 422
// probes confirmed the talking_style, expression and background.type rules,
// accepted nulls and an unknown voice, and found no field rule requiring a
// prompt or an audio_url. A first paid attempt returned a free 422 (zero units)
// with the body-level rule restated below.
// Docs: https://fal.ai/models/fal-ai/heygen/avatar4/image-to-video/api
export const FalHeygenAvatar4ImageToVideoRequestSchema = z
  .object({
    image_url: z
      .string()
      .describe(
        "URL of the image to animate. The image should contain a clear face."
      ),
    prompt: z
      .string()
      .nullable()
      .optional()
      .describe("The text the avatar will speak"),
    voice: HeygenStockVoiceSchema.nullable()
      .optional()
      .describe("Name of the voice to use for the avatar"),
    audio_url: z
      .string()
      .nullable()
      .optional()
      .describe(
        "URL of an audio file for the avatar to lip-sync to. When provided, overrides prompt and voice."
      ),
    talking_style: z
      .enum(["stable", "expressive"])
      .default("stable")
      .describe(
        "Talking style - 'stable' for minimal movement, 'expressive' for more animation"
      ),
    expression: z
      .literal("happy")
      .nullable()
      .optional()
      .describe("Facial expression"),
    background: z
      .object({
        type: z
          .enum(["color", "image", "video"])
          .default("color")
          .describe("Type of background"),
        value: z
          .string()
          .default("#FFFFFF")
          .describe(
            "Background value - hex color for 'color' type, URL for 'image' or 'video' type"
          ),
      })
      .optional()
      .describe("Background configuration"),
    resolution: z
      .enum(["360p", "480p", "540p", "720p", "1080p"])
      .default("720p")
      .describe(
        "Video resolution preset. Options: 360p, 480p, 540p, 720p, 1080p"
      ),
    aspect_ratio: z
      .enum(["16:9", "9:16", "4:5", "5:4", "1:1", "auto"])
      .default("16:9")
      .describe(
        "Aspect ratio of the output video. Supported values: '16:9', '9:16', '4:5', '5:4', '1:1', and 'auto'. 'auto' preserves the source aspect ratio when HeyGen can read it, falling back to '16:9' otherwise."
      ),
    caption: z
      .boolean()
      .default(false)
      .describe("Whether to add captions to the video"),
    enable_safety_checker: z
      .boolean()
      .default(true)
      .describe(
        "Authorized callers may set false to request relaxed screening."
      ),
  })
  .refine((v) => !v.prompt || Boolean(v.audio_url) || Boolean(v.voice), {
    message: "voice is required when using prompt (without audio_url)",
  });
export type FalHeygenAvatar4ImageToVideoRequest = z.input<
  typeof FalHeygenAvatar4ImageToVideoRequestSchema
>;
export type FalHeygenAvatar4ImageToVideoRequestInput =
  FalHeygenAvatar4ImageToVideoRequest;
export type FalHeygenAvatar4ImageToVideoParsedRequest = z.output<
  typeof FalHeygenAvatar4ImageToVideoRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-10-23
// (sha256 86e5a05104f3b9a5b19186e924335ada4f6ce52f8796e5050f66070455820740).
// Field order follows x-fal-order-properties. The input is open and has no
// required field. avatar is a free string (the OpenAPI lists 497 Avatar
// V-eligible names as examples, not an enum); voice is the stock catalog.
// Free 422 probes confirmed the fit, output_format, background.type and
// watermark rules, accepted nulls and unknown names, and found no field rule
// requiring a prompt or an audio_url.
// Docs: https://fal.ai/models/fal-ai/heygen/avatar5/digital-twin/api
export const FalHeygenAvatar5DigitalTwinRequestSchema = z.object({
  avatar: z
    .string()
    .nullable()
    .default("Abigail Sofa Front")
    .describe("Name of the Avatar V-eligible avatar to use."),
  prompt: z
    .string()
    .nullable()
    .optional()
    .describe(
      "Text the avatar will speak. Required when ``audio_url`` is not provided."
    ),
  voice: HeygenStockVoiceSchema.nullable()
    .default("Warm Pro Narrator")
    .describe(
      "Name of the text-to-speech voice to use for the avatar when ``audio_url`` is not provided."
    ),
  audio_url: z
    .string()
    .nullable()
    .optional()
    .describe(
      "HTTP(S) URL of an audio file for the avatar to lip-sync to. When provided, the avatar uses this audio instead of text-to-speech and ``prompt``/``voice`` are ignored."
    ),
  fit: z
    .enum(["contain", "cover"])
    .default("cover")
    .describe(
      "How the avatar fits within the output frame. 'contain' keeps the full avatar in view (may letterbox); 'cover' fills the frame (may crop)."
    ),
  remove_background: z
    .boolean()
    .default(false)
    .describe(
      "Remove the avatar's background. Requires a matting-enabled avatar."
    ),
  background: z
    .object({
      type: z
        .enum(["color", "image"])
        .default("color")
        .describe(
          "Type of background. 'color' for a solid hex color, 'image' for an image URL."
        ),
      value: z
        .string()
        .default("#FFFFFF")
        .describe(
          "Background value \u2014 hex color for 'color' type, or HTTP(S) URL for 'image' type."
        ),
    })
    .nullable()
    .optional()
    .describe(
      "Optional background to composite behind the avatar. Ignored when ``output_format='webm'`` (webm output is transparent)."
    ),
  watermark: z
    .object({
      image_url: z
        .string()
        .describe(
          "HTTP(S) URL of the watermark image to overlay on the video."
        ),
      scale: z
        .number()
        .gt(0)
        .max(2)
        .nullable()
        .optional()
        .describe(
          "Watermark scale relative to the video (0.0 exclusive\u20132.0)."
        ),
      opacity: z
        .number()
        .min(0)
        .max(1)
        .nullable()
        .optional()
        .describe("Watermark opacity (0.0 = transparent, 1.0 = opaque)."),
      placement: z
        .enum(["top-left", "top-right", "bottom-left", "bottom-right"])
        .nullable()
        .optional()
        .describe("Where to place the watermark on the video."),
    })
    .nullable()
    .optional()
    .describe("Optional watermark image to overlay on the output video."),
  caption: z
    .boolean()
    .default(false)
    .describe("Generate a sidecar SRT caption file alongside the video."),
  output_format: z
    .enum(["mp4", "webm"])
    .default("mp4")
    .describe(
      "Output container format. 'webm' produces a transparent video (automatically removes the background) and ignores the ``background`` field."
    ),
  resolution: z
    .enum(["720p", "1080p", "4k"])
    .default("720p")
    .describe("Output resolution preset."),
  aspect_ratio: z
    .enum(["16:9", "9:16", "4:5", "5:4", "1:1", "auto"])
    .default("16:9")
    .describe(
      "Aspect ratio of the output video. Supported values: '16:9', '9:16', '4:5', '5:4', '1:1', and 'auto'. 'auto' preserves the source aspect ratio when HeyGen can read it, falling back to '16:9' otherwise."
    ),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe("Authorized callers may set false to request relaxed screening."),
});
export type FalHeygenAvatar5DigitalTwinRequest = z.input<
  typeof FalHeygenAvatar5DigitalTwinRequestSchema
>;
export type FalHeygenAvatar5DigitalTwinRequestInput =
  FalHeygenAvatar5DigitalTwinRequest;
export type FalHeygenAvatar5DigitalTwinParsedRequest = z.output<
  typeof FalHeygenAvatar5DigitalTwinRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-10-23
// (sha256 0463a29ebf4175b9c0cdeeca4353f3e248b221f267bb733b3471d5e7d25cf8b6).
// Field order follows x-fal-order-properties. The input is open; free 422
// probes confirmed the start_time/end_time minimum and the boolean flags, and
// accepted nulls and unknown fields. The precision tier's input is identical.
// Docs: https://fal.ai/models/fal-ai/heygen/v3/lipsync/speed/api
export const FalHeygenV3LipsyncSpeedRequestSchema = z.object({
  video_url: z.string().describe("URL of the source video to lip-sync."),
  audio_url: z.string().describe("URL of the replacement audio file."),
  title: z
    .string()
    .nullable()
    .optional()
    .describe("Optional title for the lipsync job."),
  enable_caption: z
    .boolean()
    .default(false)
    .describe("Generate captions in the output video."),
  enable_dynamic_duration: z
    .boolean()
    .default(true)
    .describe("Allow duration adjustment to match the new audio."),
  disable_music_track: z
    .boolean()
    .default(false)
    .describe("Remove background music from the source video."),
  enable_speech_enhancement: z
    .boolean()
    .default(false)
    .describe("Enhance the replacement audio quality."),
  start_time: z
    .number()
    .min(0)
    .nullable()
    .optional()
    .describe("Start time in seconds for partial lipsync."),
  end_time: z
    .number()
    .min(0)
    .nullable()
    .optional()
    .describe("End time in seconds for partial lipsync."),
});
export type FalHeygenV3LipsyncSpeedRequest = z.input<
  typeof FalHeygenV3LipsyncSpeedRequestSchema
>;
export type FalHeygenV3LipsyncSpeedRequestInput =
  FalHeygenV3LipsyncSpeedRequest;
export type FalHeygenV3LipsyncSpeedParsedRequest = z.output<
  typeof FalHeygenV3LipsyncSpeedRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-10-23
// (sha256 be02cf5994fec755821650ca28d228e6a84b35b5992fa165ee148e7abe89e8ce).
// Its input is identical to the speed tier's in the live OpenAPI, so the
// schemas are shared.
// Docs: https://fal.ai/models/fal-ai/heygen/v3/lipsync/precision/api
export const FalHeygenV3LipsyncPrecisionRequestSchema =
  FalHeygenV3LipsyncSpeedRequestSchema;
export type FalHeygenV3LipsyncPrecisionRequest = z.input<
  typeof FalHeygenV3LipsyncPrecisionRequestSchema
>;
export type FalHeygenV3LipsyncPrecisionRequestInput =
  FalHeygenV3LipsyncPrecisionRequest;
export type FalHeygenV3LipsyncPrecisionParsedRequest = z.output<
  typeof FalHeygenV3LipsyncPrecisionRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-10-23
// (sha256 8c880d3bf1a13d6d5375b716462775380682dce2c8836209abd98b0654fce4e3).
// Field order follows x-fal-order-properties. The input is open; free 422
// probes confirmed an integer speaker_num and the srt_role set, accepted
// nulls and unknown fields, and showed fal downloading video_url during
// validation. The 178-language output_language set is the documented
// contract only: the validator let "Klingon" through to that download. The
// precision tier's input is identical.
// Docs: https://fal.ai/models/fal-ai/heygen/v2/translate/speed/api
export const FalHeygenV2TranslateSpeedRequestSchema = z.object({
  video_url: z
    .string()
    .describe("URL of the video to translate. Maximum length is 8 minutes."),
  output_language: z
    .enum([
      "English",
      "Spanish",
      "French",
      "Hindi",
      "Italian",
      "German",
      "Polish",
      "Portuguese",
      "Chinese",
      "Japanese",
      "Dutch",
      "Turkish",
      "Korean",
      "Danish",
      "Arabic",
      "Romanian",
      "Mandarin",
      "Filipino",
      "Swedish",
      "Indonesian",
      "Ukrainian",
      "Greek",
      "Czech",
      "Bulgarian",
      "Malay",
      "Slovak",
      "Croatian",
      "Tamil",
      "Finnish",
      "Russian",
      "Afrikaans (South Africa)",
      "Albanian (Albania)",
      "Amharic (Ethiopia)",
      "Arabic (Algeria)",
      "Arabic (Bahrain)",
      "Arabic (Egypt)",
      "Arabic (Iraq)",
      "Arabic (Jordan)",
      "Arabic (Kuwait)",
      "Arabic (Lebanon)",
      "Arabic (Libya)",
      "Arabic (Morocco)",
      "Arabic (Oman)",
      "Arabic (Qatar)",
      "Arabic (Saudi Arabia)",
      "Arabic (Syria)",
      "Arabic (Tunisia)",
      "Arabic (United Arab Emirates)",
      "Arabic (Yemen)",
      "Armenian (Armenia)",
      "Azerbaijani (Latin, Azerbaijan)",
      "Bangla (Bangladesh)",
      "Basque",
      "Bengali (India)",
      "Bosnian (Bosnia and Herzegovina)",
      "Bulgarian (Bulgaria)",
      "Burmese (Myanmar)",
      "Catalan",
      "Chinese (Cantonese, Traditional)",
      "Chinese (Jilu Mandarin, Simplified)",
      "Chinese (Mandarin, Simplified)",
      "Chinese (Northeastern Mandarin, Simplified)",
      "Chinese (Southwestern Mandarin, Simplified)",
      "Chinese (Taiwanese Mandarin, Traditional)",
      "Chinese (Wu, Simplified)",
      "Chinese (Zhongyuan Mandarin Henan, Simplified)",
      "Chinese (Zhongyuan Mandarin Shaanxi, Simplified)",
      "Croatian (Croatia)",
      "Czech (Czechia)",
      "Danish (Denmark)",
      "Dutch (Belgium)",
      "Dutch (Netherlands)",
      "English (Australia)",
      "English (Canada)",
      "English (Hong Kong SAR)",
      "English (India)",
      "English (Ireland)",
      "English (Kenya)",
      "English (New Zealand)",
      "English (Nigeria)",
      "English (Philippines)",
      "English (Singapore)",
      "English (South Africa)",
      "English (Tanzania)",
      "English (UK)",
      "English (United States)",
      "Estonian (Estonia)",
      "Filipino (Philippines)",
      "Finnish (Finland)",
      "French (Belgium)",
      "French (Canada)",
      "French (France)",
      "French (Switzerland)",
      "Galician",
      "Georgian (Georgia)",
      "German (Austria)",
      "German (Germany)",
      "German (Switzerland)",
      "Greek (Greece)",
      "Gujarati (India)",
      "Hebrew (Israel)",
      "Hindi (India)",
      "Hungarian (Hungary)",
      "Icelandic (Iceland)",
      "Indonesian (Indonesia)",
      "Irish (Ireland)",
      "Italian (Italy)",
      "Japanese (Japan)",
      "Javanese (Latin, Indonesia)",
      "Kannada (India)",
      "Kazakh (Kazakhstan)",
      "Khmer (Cambodia)",
      "Korean (Korea)",
      "Lao (Laos)",
      "Latvian (Latvia)",
      "Lithuanian (Lithuania)",
      "Macedonian (North Macedonia)",
      "Malay (Malaysia)",
      "Malayalam (India)",
      "Maltese (Malta)",
      "Marathi (India)",
      "Mongolian (Mongolia)",
      "Nepali (Nepal)",
      "Norwegian Bokmål (Norway)",
      "Pashto (Afghanistan)",
      "Persian (Iran)",
      "Polish (Poland)",
      "Portuguese (Brazil)",
      "Portuguese (Portugal)",
      "Romanian (Romania)",
      "Russian (Russia)",
      "Serbian (Latin, Serbia)",
      "Sinhala (Sri Lanka)",
      "Slovak (Slovakia)",
      "Slovenian (Slovenia)",
      "Somali (Somalia)",
      "Spanish (Argentina)",
      "Spanish (Bolivia)",
      "Spanish (Chile)",
      "Spanish (Colombia)",
      "Spanish (Costa Rica)",
      "Spanish (Cuba)",
      "Spanish (Dominican Republic)",
      "Spanish (Ecuador)",
      "Spanish (El Salvador)",
      "Spanish (Equatorial Guinea)",
      "Spanish (Guatemala)",
      "Spanish (Honduras)",
      "Spanish (Mexico)",
      "Spanish (Nicaragua)",
      "Spanish (Panama)",
      "Spanish (Paraguay)",
      "Spanish (Peru)",
      "Spanish (Puerto Rico)",
      "Spanish (Spain)",
      "Spanish (United States)",
      "Spanish (Uruguay)",
      "Spanish (Venezuela)",
      "Sundanese (Indonesia)",
      "Swahili (Kenya)",
      "Swahili (Tanzania)",
      "Swedish (Sweden)",
      "Tamil (India)",
      "Tamil (Malaysia)",
      "Tamil (Singapore)",
      "Tamil (Sri Lanka)",
      "Telugu (India)",
      "Thai (Thailand)",
      "Turkish (Türkiye)",
      "Ukrainian (Ukraine)",
      "Urdu (India)",
      "Urdu (Pakistan)",
      "Uzbek (Latin, Uzbekistan)",
      "Vietnamese (Vietnam)",
      "Welsh (United Kingdom)",
      "Zulu (South Africa)",
      "English - Your Accent",
      "English - American Accent",
    ])
    .describe("The target language to translate the video into"),
  translate_audio_only: z
    .boolean()
    .nullable()
    .default(false)
    .describe(
      "Translate only the audio, ignore the faces and only translate the voice track"
    ),
  speaker_num: z
    .number()
    .int()
    .nullable()
    .optional()
    .describe("Number of speakers in the video"),
  enable_dynamic_duration: z
    .boolean()
    .nullable()
    .default(true)
    .describe(
      "Enable dynamic duration to enhance conversational fluidity between languages with different speaking rates"
    ),
  brand_glossary_id: z
    .string()
    .nullable()
    .optional()
    .describe("HeyGen brand glossary ID for custom term translations."),
  srt_url: z
    .string()
    .nullable()
    .optional()
    .describe("Optional URL of a custom SRT subtitle file."),
  srt_role: z
    .enum(["input", "output"])
    .nullable()
    .optional()
    .describe(
      "Whether the custom SRT applies to the source or translated video."
    ),
  enable_caption: z
    .boolean()
    .default(false)
    .describe("Generate an SRT caption file alongside the translated video."),
});
export type FalHeygenV2TranslateSpeedRequest = z.input<
  typeof FalHeygenV2TranslateSpeedRequestSchema
>;
export type FalHeygenV2TranslateSpeedRequestInput =
  FalHeygenV2TranslateSpeedRequest;
export type FalHeygenV2TranslateSpeedParsedRequest = z.output<
  typeof FalHeygenV2TranslateSpeedRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-10-23
// (sha256 d91c4603858d69fed8e809f5b285ac7a8e0f4f75f6acaf52db298e4ad5dc1e19).
// Its input is identical to the speed tier's in the live OpenAPI, so the
// schemas are shared; the same free 422 probes, sent to this endpoint,
// returned the speed tier's errors.
// Docs: https://fal.ai/models/fal-ai/heygen/v2/translate/precision/api
export const FalHeygenV2TranslatePrecisionRequestSchema =
  FalHeygenV2TranslateSpeedRequestSchema;
export type FalHeygenV2TranslatePrecisionRequest = z.input<
  typeof FalHeygenV2TranslatePrecisionRequestSchema
>;
export type FalHeygenV2TranslatePrecisionRequestInput =
  FalHeygenV2TranslatePrecisionRequest;
export type FalHeygenV2TranslatePrecisionParsedRequest = z.output<
  typeof FalHeygenV2TranslatePrecisionRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-10-23
// (sha256 a3b40b064d5e1220d58a17af556cb5f99b1330cdf10b42d97d45ff99c94f8e1c).
// Field order follows x-fal-order-properties. The input is open; free 422
// probes confirmed the 255-character title limit and accepted a null or blank
// title, a blank video_url and unknown fields.
// Docs: https://fal.ai/models/fal-ai/heygen/v3/filler-word-removal/api
export const FalHeygenV3FillerWordRemovalRequestSchema = z.object({
  video_url: z
    .string()
    .describe(
      "URL of the source video to remove filler words and long silences from."
    ),
  title: z
    .string()
    .max(255)
    .nullable()
    .optional()
    .describe("Optional display title for the removal job."),
});
export type FalHeygenV3FillerWordRemovalRequest = z.input<
  typeof FalHeygenV3FillerWordRemovalRequestSchema
>;
export type FalHeygenV3FillerWordRemovalRequestInput =
  FalHeygenV3FillerWordRemovalRequest;
export type FalHeygenV3FillerWordRemovalParsedRequest = z.output<
  typeof FalHeygenV3FillerWordRemovalRequestSchema
>;

// One shot of a Kling 4.0 multi-shot prompt (identical in the text-, image-
// and reference-to-video inputs).
const KlingV4ShotSchema = z.object({
  prompt: z.string().min(1).max(512).describe("The prompt for this shot."),
  duration: z
    .number()
    .int()
    .min(1)
    .max(30)
    .default(5)
    .describe("Shot duration in seconds."),
});

// Pinned to the live queue OpenAPI read on 2026-10-23
// (sha256 ea74eb8549123787065241f081373a6d1da0272b1cb1a0206ae5be42d70f5e40).
// Field order follows x-fal-order-properties. The input is open; free 422
// probes confirmed the prompt and duration bounds, the resolution and
// aspect_ratio sets, the multi_prompt minimum and the shot bounds, and
// accepted a blank prompt, nulls and unknown fields, also inside a shot. The
// prompt-or-multi_prompt rule did not surface as a field error, so it stays
// described.
// Docs: https://fal.ai/models/kling/v4/text-to-video/api
export const FalKlingV4TextToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .max(26000)
    .nullable()
    .optional()
    .describe("Text prompt. Either prompt or multi_prompt must be provided."),
  multi_prompt: z
    .array(KlingV4ShotSchema)
    .min(1)
    .nullable()
    .optional()
    .describe(
      "Per-shot prompts for multi-shot generation. The video duration is the sum of the shot durations."
    ),
  duration: z
    .number()
    .int()
    .min(3)
    .max(30)
    .default(5)
    .describe("Video duration in seconds (3-30)."),
  hdr: z
    .boolean()
    .optional()
    .describe("10-bit HDR at 1080p or 4k, billed per output second."),
  resolution: z
    .enum(["720p", "1080p", "4k"])
    .default("1080p")
    .describe("Output resolution."),
  aspect_ratio: z
    .enum(["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"])
    .default("16:9")
    .describe("Aspect ratio of the generated video."),
});
export type FalKlingV4TextToVideoRequest = z.input<
  typeof FalKlingV4TextToVideoRequestSchema
>;
export type FalKlingV4TextToVideoRequestInput = FalKlingV4TextToVideoRequest;
export type FalKlingV4TextToVideoParsedRequest = z.output<
  typeof FalKlingV4TextToVideoRequestSchema
>;

// Kling 4.0 media inputs: free 422 probes on all four kling/v4 endpoints
// (2026-10-23) refused, with this message, any image or video URL that is
// neither an http(s) URL with a dotted host nor a data URI. A data URI must
// start with a lowercase "data:" and contain a comma; its media type and
// payload went unchecked.
const KlingV4MediaUrlSchema = z
  .string()
  .refine(
    (v) => /^data:[^,]*,/.test(v) || /^https?:\/\/[^\s/?#]+\.[^\s/?#]+/.test(v),
    { message: "Input must be a valid HTTPS URL or a Data URI" }
  );

// Pinned to the live queue OpenAPI read on 2026-10-23
// (sha256 391eb745954b9a89dd333e980d7f75b5f4d10deba8ca8235c1a0882c0986b0d2).
// Field order follows x-fal-order-properties; the output aspect ratio follows
// the input frames. The input is open; free 422 probes confirmed the media URL
// rule on start_image_url and end_image_url, the duration bounds, the
// resolution set and the shot rules, and accepted nulls and unknown fields.
// Docs: https://fal.ai/models/kling/v4/image-to-video/api
export const FalKlingV4ImageToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .max(26000)
    .nullable()
    .optional()
    .describe("Text prompt. Either prompt or multi_prompt must be provided."),
  start_image_url: KlingV4MediaUrlSchema.describe(
    "Image to use as the first frame of the video.\n\nMax file size: 30.0MB, Min width: 300px, Min height: 300px, Min aspect ratio: 0.40, Max aspect ratio: 2.50, Timeout: 20.0s"
  ),
  end_image_url: KlingV4MediaUrlSchema.nullable()
    .optional()
    .describe("Image to use as the last frame of the video."),
  multi_prompt: z
    .array(KlingV4ShotSchema)
    .min(1)
    .nullable()
    .optional()
    .describe(
      "Per-shot prompts for multi-shot generation. The video duration is the sum of the shot durations."
    ),
  duration: z
    .number()
    .int()
    .min(3)
    .max(30)
    .default(5)
    .describe("Video duration in seconds (3-30)."),
  hdr: z
    .boolean()
    .optional()
    .describe("10-bit HDR at 1080p or 4k, billed per output second."),
  resolution: z
    .enum(["720p", "1080p", "4k"])
    .default("1080p")
    .describe("Output resolution."),
});
export type FalKlingV4ImageToVideoRequest = z.input<
  typeof FalKlingV4ImageToVideoRequestSchema
>;
export type FalKlingV4ImageToVideoRequestInput = FalKlingV4ImageToVideoRequest;
export type FalKlingV4ImageToVideoParsedRequest = z.output<
  typeof FalKlingV4ImageToVideoRequestSchema
>;

// Docs: https://fal.ai/models/kling/v4/flash/image-to-video/api
export const FalKlingV4FlashImageToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .max(26000)
    .nullish()
    .describe("Optional text describing the shot."),
  start_image_url: FalKlingV4ImageToVideoRequestSchema.shape.start_image_url,
  duration: z
    .number()
    .int()
    .min(3)
    .max(20)
    .default(5)
    .describe("Output duration in seconds."),
  resolution: z.enum(["720p"]).default("720p").describe("Output resolution."),
});
export type FalKlingV4FlashImageToVideoRequest = z.input<
  typeof FalKlingV4FlashImageToVideoRequestSchema
>;
export type FalKlingV4FlashImageToVideoRequestInput =
  FalKlingV4FlashImageToVideoRequest;
export type FalKlingV4FlashImageToVideoParsedRequest = z.output<
  typeof FalKlingV4FlashImageToVideoRequestSchema
>;

// Docs: https://fal.ai/models/kling/v4/flash/text-to-video/api
export const FalKlingV4FlashTextToVideoRequestSchema = z.object({
  prompt: z.string().max(26000).describe("Text prompt for video generation."),
  duration: FalKlingV4FlashImageToVideoRequestSchema.shape.duration,
  resolution: FalKlingV4FlashImageToVideoRequestSchema.shape.resolution,
  aspect_ratio: FalKlingV4TextToVideoRequestSchema.shape.aspect_ratio,
});
export type FalKlingV4FlashTextToVideoRequest = z.input<
  typeof FalKlingV4FlashTextToVideoRequestSchema
>;
export type FalKlingV4FlashTextToVideoRequestInput =
  FalKlingV4FlashTextToVideoRequest;
export type FalKlingV4FlashTextToVideoParsedRequest = z.output<
  typeof FalKlingV4FlashTextToVideoRequestSchema
>;

// A Kling 4.0 reference element (an image character or a video element).
// Free 422 probes returned this rule as a field error on elements[i]: a
// frontal image with at least one reference image, or a video, but not both.
// A frontal image alone or references alone fail; either one beside a video
// passes.
const KlingV4ElementSchema = z
  .object({
    frontal_image_url: KlingV4MediaUrlSchema.nullable()
      .optional()
      .describe("The frontal image of the element (main view)."),
    reference_image_urls: z
      .array(KlingV4MediaUrlSchema)
      .max(3)
      .nullable()
      .optional()
      .describe("Additional views of the element from different angles (1-3)."),
    video_url: KlingV4MediaUrlSchema.nullable()
      .optional()
      .describe("A video of the element, used instead of images (3-30s)."),
    voice_id: z
      .string()
      .nullable()
      .optional()
      .describe(
        "Voice bound to this element. Create one with https://fal.ai/models/fal-ai/kling-video/create-voice"
      ),
  })
  .refine(
    (e) =>
      Boolean(e.frontal_image_url && e.reference_image_urls?.length) !==
      Boolean(e.video_url),
    {
      message:
        "An element needs either frontal_image_url with reference_image_urls, or video_url, but not both.",
    }
  );

// Pinned to the live queue OpenAPI read on 2026-10-23
// (sha256 3ff67e55f550d7d72418efb1a5fffed687cefd75697c47228e07810bfad583ff).
// Field order follows x-fal-order-properties. The input is open; free 422
// probes confirmed the media URL rule on every image and video field, the list
// maxima, the duration maximum, the aspect_ratio set and the element rule,
// and accepted nulls and unknown fields.
// Docs: https://fal.ai/models/kling/v4/reference-to-video/api
export const FalKlingV4ReferenceToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .max(26000)
    .nullable()
    .optional()
    .describe(
      "Text prompt. Reference inputs as @Image1, @Video1, @Element1, etc. Either prompt or multi_prompt must be provided."
    ),
  multi_prompt: z
    .array(KlingV4ShotSchema)
    .min(1)
    .nullable()
    .optional()
    .describe(
      "Per-shot prompts for multi-shot generation. The video duration is the sum of the shot durations."
    ),
  duration: z
    .number()
    .int()
    .min(3)
    .max(30)
    .default(5)
    .describe("Video duration in seconds (3-30)."),
  start_image_url: KlingV4MediaUrlSchema.nullable()
    .optional()
    .describe(
      "Optional image to use as the first frame. Counts toward the image reference limit."
    ),
  image_urls: z
    .array(KlingV4MediaUrlSchema)
    .max(10)
    .nullable()
    .optional()
    .describe(
      "Reference images, referenced as @Image1, @Image2, ... (max 10)."
    ),
  video_urls: z
    .array(KlingV4MediaUrlSchema)
    .max(5)
    .nullable()
    .optional()
    .describe(
      "Reference videos (3-30s each, 30s combined with element videos), referenced as @Video1, @Video2, ... (max 5)."
    ),
  elements: z
    .array(KlingV4ElementSchema)
    .max(7)
    .nullable()
    .optional()
    .describe(
      "Characters/objects, referenced as @Element1, @Element2, ... (max 7). Up to 3 elements may carry a voice_id and up to 3 may be video elements."
    ),
  hdr: z
    .boolean()
    .optional()
    .describe("10-bit HDR at 1080p or 4k, billed per output second."),
  resolution: z
    .enum(["720p", "1080p", "4k"])
    .default("1080p")
    .describe("Output resolution."),
  aspect_ratio: z
    .enum(["auto", "16:9", "9:16", "1:1", "4:3", "3:4", "21:9"])
    .default("16:9")
    .describe(
      "Aspect ratio of the generated video. 'auto' adapts it to the references."
    ),
});
export type FalKlingV4ReferenceToVideoRequest = z.input<
  typeof FalKlingV4ReferenceToVideoRequestSchema
>;
export type FalKlingV4ReferenceToVideoRequestInput =
  FalKlingV4ReferenceToVideoRequest;
export type FalKlingV4ReferenceToVideoParsedRequest = z.output<
  typeof FalKlingV4ReferenceToVideoRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-12-23
// (sha256 f0f6659f85bb40668a57ab1b639ece67e28270502c9e0362cbd3e9878cf98f8d).
// Field order follows x-fal-order-properties. Free 422 probes on 2026-12-23
// confirmed required prompt (1-52,000 chars) and image_urls (1-9 HTTPS URLs or
// Data URIs), duration integer 3-45 or null, resolution 480p/1080p,
// aspect_ratio enum, and boolean enable_safety_checker.
// Docs: https://fal.ai/models/kling/v4.5-preview/reference-to-video/api
export const FalKlingV4p5PreviewReferenceToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(52000)
    .describe(
      "Text prompt describing the scene, action, camera movement, and the role of each reference image. Refer to entries in image_urls as @Image1, @Image2, etc. (or @image_1, @image_2; 1-indexed). English characters / 52000 + other characters / 22000 must not exceed 1."
    ),
  image_urls: z
    .array(KlingV4MediaUrlSchema)
    .min(1)
    .max(9)
    .describe(
      "1 to 9 reference images (characters, props, settings, products). At least 300 px per side, up to 30 MB each, aspect ratio between 2:5 and 5:2. Refer to them in the prompt as @Image1, @Image2, etc."
    ),
  duration: z
    .number()
    .int()
    .min(3)
    .max(45)
    .nullable()
    .default(10)
    .describe(
      "Video duration in seconds (3-45). Set to null to recognize duration from the prompt (defaults to 30 seconds if none is recognized)."
    ),
  resolution: z
    .enum(["480p", "1080p"])
    .default("1080p")
    .describe(
      "Output resolution. 480p is Draft Mode: a cheaper preview whose draft_id converts to 1080p with /v4.5-preview/draft-to-video before draft_expires_at."
    ),
  aspect_ratio: z
    .enum(["auto", "16:9", "9:16", "1:1", "4:3", "3:4", "21:9"])
    .default("auto")
    .describe(
      "Aspect ratio of the generated video. Use 'auto' to recognize the aspect ratio from the prompt (defaults to 16:9 if none is recognized)."
    ),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe(
      "Disabling safety checks requires account authorization; unauthorized requests are always checked."
    ),
});
export type FalKlingV4p5PreviewReferenceToVideoRequest = z.input<
  typeof FalKlingV4p5PreviewReferenceToVideoRequestSchema
>;
export type FalKlingV4p5PreviewReferenceToVideoRequestInput =
  FalKlingV4p5PreviewReferenceToVideoRequest;
export type FalKlingV4p5PreviewReferenceToVideoParsedRequest = z.output<
  typeof FalKlingV4p5PreviewReferenceToVideoRequestSchema
>;

const KlingV4FlashReferenceImageSchema =
  FalKlingV4ImageToVideoRequestSchema.shape.start_image_url.describe(
    "Reference image up to 30 MB, at least 300 px on both axes, with aspect ratio 0.4–2.5."
  );

const KlingV4FlashElementSchema = z
  .object({
    frontal_image_url: KlingV4FlashReferenceImageSchema.nullish(),
    reference_image_urls: z
      .array(KlingV4FlashReferenceImageSchema)
      .min(1)
      .max(3)
      .nullish()
      .describe("Additional views of the element."),
    video_url: KlingV4MediaUrlSchema.nullish().describe(
      "Element video, 3–8 seconds, used in place of images. Up to 300 MB, 700–4553 px on both axes, aspect ratio 0.4–2.5, 23.9–60.05 fps."
    ),
  })
  .refine(
    (e) =>
      !(e.video_url && (e.frontal_image_url || e.reference_image_urls?.length)),
    { message: "Use a video or images for an element." }
  );

// Docs: https://fal.ai/models/kling/v4/flash/reference-to-video/api
export const FalKlingV4FlashReferenceToVideoRequestSchema = z
  .object({
    prompt: FalKlingV4FlashTextToVideoRequestSchema.shape.prompt.describe(
      "Reference images, videos and elements as @Image1, @Video1 and @Element1 in the prompt."
    ),
    duration: FalKlingV4FlashImageToVideoRequestSchema.shape.duration,
    start_image_url:
      FalKlingV4ReferenceToVideoRequestSchema.shape.start_image_url,
    image_urls: z
      .array(KlingV4FlashReferenceImageSchema)
      .max(10)
      .nullish()
      .describe("Reference images, numbered from @Image1."),
    video_urls:
      FalKlingV4ReferenceToVideoRequestSchema.shape.video_urls.describe(
        "Up to 5 reference videos, 3–20 seconds each. All videos, including element videos, share a 20-second limit. Each video can be up to 300 MB, 700–4553 px on both axes, aspect ratio 0.4–2.5, 23.9–60.05 fps."
      ),
    elements: z
      .array(KlingV4FlashElementSchema)
      .max(7)
      .refine(
        (elements) =>
          elements.filter((element) => element.video_url).length <= 3,
        "At most three elements may contain a video."
      )
      .nullish()
      .describe("Up to seven elements, including up to three video elements."),
    keep_audio: z
      .boolean()
      .default(false)
      .describe("Keep the audio of the first reference video."),
    resolution: FalKlingV4FlashImageToVideoRequestSchema.shape.resolution,
    aspect_ratio: FalKlingV4ReferenceToVideoRequestSchema.shape.aspect_ratio,
  })
  .refine(
    (p) =>
      (p.image_urls?.length ?? 0) + Number(Boolean(p.start_image_url)) <= 10,
    {
      message: "The start frame and image references may total at most 10.",
      path: ["image_urls"],
    }
  );
export type FalKlingV4FlashReferenceToVideoRequest = z.input<
  typeof FalKlingV4FlashReferenceToVideoRequestSchema
>;
export type FalKlingV4FlashReferenceToVideoRequestInput =
  FalKlingV4FlashReferenceToVideoRequest;
export type FalKlingV4FlashReferenceToVideoParsedRequest = z.output<
  typeof FalKlingV4FlashReferenceToVideoRequestSchema
>;

// Docs: https://fal.ai/models/kling/v4/flash/video-to-video/api
export const FalKlingV4FlashVideoToVideoRequestSchema = z.object({
  prompt: FalKlingV4FlashTextToVideoRequestSchema.shape.prompt.describe(
    "Edit instruction. Reference the source video as @Video1."
  ),
  video_url: KlingV4MediaUrlSchema.describe(
    "The source video (@Video1), 3–20 s, up to 300 MB, 700–4553 px on both axes, aspect ratio 0.4–2.5, 23.9–60.05 fps."
  ),
  image_urls: FalKlingV4FlashReferenceToVideoRequestSchema.shape.image_urls,
  video_urls: z
    .array(KlingV4MediaUrlSchema)
    .max(4)
    .nullish()
    .describe(
      "Reference videos, numbered from @Video2. The source, reference and element videos may total up to 20 seconds."
    ),
  elements: FalKlingV4FlashReferenceToVideoRequestSchema.shape.elements,
  keep_audio: z
    .boolean()
    .default(false)
    .describe("Keep the audio of the source video."),
  duration: z
    .number()
    .int()
    .min(3)
    .max(20)
    .nullish()
    .describe(
      "Output duration in seconds. Defaults to the source video's length."
    ),
  resolution: FalKlingV4FlashImageToVideoRequestSchema.shape.resolution,
});
export type FalKlingV4FlashVideoToVideoRequest = z.input<
  typeof FalKlingV4FlashVideoToVideoRequestSchema
>;
export type FalKlingV4FlashVideoToVideoRequestInput =
  FalKlingV4FlashVideoToVideoRequest;
export type FalKlingV4FlashVideoToVideoParsedRequest = z.output<
  typeof FalKlingV4FlashVideoToVideoRequestSchema
>;

// A Kling 4.0 image element of the video edit input.
const KlingV4ImageElementSchema = z.object({
  frontal_image_url: KlingV4MediaUrlSchema.describe(
    "The frontal image of the element (main view).\n\nMax file size: 30.0MB, Min width: 300px, Min height: 300px, Min aspect ratio: 0.40, Max aspect ratio: 2.50, Timeout: 20.0s"
  ),
  reference_image_urls: z
    .array(KlingV4MediaUrlSchema)
    .min(1)
    .max(3)
    .describe("Additional views of the element from different angles (1-3)."),
});

// Pinned to the live queue OpenAPI read on 2026-10-23
// (sha256 6b77dabd8cb452df550e38c2a03125a725c2f26ba13b993d53863ce7509090e2).
// Field order follows x-fal-order-properties. The input is open; free 422
// probes confirmed the media URL rule, the prompt, list and duration bounds
// and the element fields (one to three references), and accepted a blank
// prompt, nulls and unknown fields, also inside an element.
// Docs: https://fal.ai/models/kling/v4/video-to-video/edit/api
export const FalKlingV4VideoToVideoEditRequestSchema = z.object({
  prompt: z
    .string()
    .max(26000)
    .describe("Edit instruction. Reference the source video as @Video1."),
  video_url: KlingV4MediaUrlSchema.describe(
    "The video to edit (3-30s), referenced as @Video1.\n\nMax file size: 300.0MB, Min width: 700px, Min height: 700px, Max width: 4553px, Max height: 4553px, Min aspect ratio: 0.40, Max aspect ratio: 2.50, Min duration: 3.0s, Max duration: 30.05s, Min FPS: 23.9, Max FPS: 60.05, Timeout: 30.0s"
  ),
  image_urls: z
    .array(KlingV4MediaUrlSchema)
    .max(10)
    .nullable()
    .optional()
    .describe("Reference images, referenced as @Image1, @Image2, ..."),
  elements: z
    .array(KlingV4ImageElementSchema)
    .max(7)
    .nullable()
    .optional()
    .describe("Characters/objects, referenced as @Element1, @Element2, ..."),
  duration: z
    .number()
    .int()
    .min(3)
    .max(30)
    .nullable()
    .optional()
    .describe(
      "Output duration in seconds (3-30). Defaults to the source video's length."
    ),
  hdr: z
    .boolean()
    .optional()
    .describe("10-bit HDR at 1080p or 4k, billed per output second."),
  resolution: z
    .enum(["720p", "1080p", "4k"])
    .default("1080p")
    .describe("Output resolution."),
});
export type FalKlingV4VideoToVideoEditRequest = z.input<
  typeof FalKlingV4VideoToVideoEditRequestSchema
>;
export type FalKlingV4VideoToVideoEditRequestInput =
  FalKlingV4VideoToVideoEditRequest;
export type FalKlingV4VideoToVideoEditParsedRequest = z.output<
  typeof FalKlingV4VideoToVideoEditRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-11-20
// (sha256 15c4978af1d2649f0bd7a10ea685c2bab1223116df919226194a23eb29708990).
// Field order follows x-fal-order-properties. The input is open. The media
// URL rule is the one free 422 probes confirmed on the four kling/v4 video
// endpoints; this image route was not probed, because a rejected body can
// still be billed. Images and elements combined must stay at or under 10;
// that limit is documented and not checked here.
// Docs: https://fal.ai/models/kling/v4/image-to-image/api
export const FalKlingV4ImageToImageRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(50000)
    .describe(
      "Text prompt. Reference images as @Image1, @Image2, ... and elements as @Element1, @Element2, ..."
    ),
  image_urls: z
    .array(KlingV4MediaUrlSchema)
    .min(1)
    .max(10)
    .describe(
      "Reference images (1-10).\n\nMax file size: 30.0MB, Min width: 300px, Min height: 300px, Min aspect ratio: 0.40, Max aspect ratio: 2.50, Timeout: 20.0s"
    ),
  elements: z
    .array(KlingV4ImageElementSchema)
    .max(7)
    .nullable()
    .optional()
    .describe(
      "Elements, referenced as @Element1, @Element2, ... (max 7). Images and elements combined must not exceed 10."
    ),
  result_type: z
    .enum(["single", "series"])
    .default("single")
    .describe(
      "'single' returns independent images; 'series' returns a coherent set of related images."
    ),
  num_images: z
    .number()
    .int()
    .min(1)
    .max(9)
    .default(1)
    .describe(
      "Number of independent images to generate (1-9). Only used when result_type is 'single'."
    ),
  series_amount: z
    .union([z.number().int().min(2).max(10), z.literal("auto")])
    .default(4)
    .describe(
      "Number of images in the series (2-10), or 'auto' to let the model choose. Only used when result_type is 'series'."
    ),
  resolution: z
    .enum(["2K", "4K", "8K"])
    .default("2K")
    .describe("Output resolution."),
  aspect_ratio: z
    .enum(["auto", "16:9", "9:16", "1:1", "4:3", "3:4", "3:2", "2:3", "21:9"])
    .default("auto")
    .describe(
      "Aspect ratio of generated images. 'auto' picks one from the input content."
    ),
  sync_mode: z
    .boolean()
    .default(false)
    .describe("If `True`, the media will be returned as a data URI."),
});
export type FalKlingV4ImageToImageRequest = z.input<
  typeof FalKlingV4ImageToImageRequestSchema
>;
export type FalKlingV4ImageToImageRequestInput = FalKlingV4ImageToImageRequest;
export type FalKlingV4ImageToImageParsedRequest = z.output<
  typeof FalKlingV4ImageToImageRequestSchema
>;

// Docs: https://fal.ai/models/kling/v4/long-image/api
export const FalKlingV4LongImageRequestSchema = z
  .object({
    prompt: z
      .string()
      .min(1)
      .max(166000)
      .describe("Text prompt for the long image."),
    skill: z
      .enum(["ecommerce", "webpage"])
      .default("webpage")
      .describe(
        "Design a product detail page (ecommerce) or a website (webpage)."
      ),
    image_urls: z
      .array(KlingV4MediaUrlSchema)
      .min(1)
      .max(3)
      .nullish()
      .describe(
        "Product images for ecommerce (1–3), referenced as @Image1, @Image2, and @Image3. Images must be at least 300 × 300 pixels, up to 30 MB, with an aspect ratio between 0.4 and 2.5."
      ),
    style_image_url: KlingV4MediaUrlSchema.nullish().describe(
      "Optional webpage layout and style reference, addressed as @StyleImage. Images must be at least 300 × 300 pixels, up to 30 MB, with an aspect ratio between 0.4 and 2.5."
    ),
    subject_image_url: KlingV4MediaUrlSchema.nullish().describe(
      "Optional webpage subject reference, addressed as @SubjectImage. Images must be at least 300 × 300 pixels, up to 30 MB, with an aspect ratio between 0.4 and 2.5."
    ),
    length: z
      .enum(["short", "medium", "long"])
      .default("medium")
      .describe("Ecommerce page length. Webpage designs ignore this field."),
    resolution: z
      .enum(["1K", "2K"])
      .default("1K")
      .describe("Output resolution."),
    sync_mode: z
      .boolean()
      .default(false)
      .describe("Return the media as a data URI."),
  })
  .superRefine((request, ctx) => {
    if (request.skill === "webpage") {
      if (request.image_urls != null) {
        ctx.addIssue({
          code: "custom",
          path: ["image_urls"],
          message: "Product images require the ecommerce skill.",
        });
      }
      return;
    }
    if (request.image_urls == null) {
      ctx.addIssue({
        code: "custom",
        path: ["image_urls"],
        message: "Ecommerce requires one to three product images.",
      });
    }
    for (const field of ["style_image_url", "subject_image_url"] as const) {
      if (request[field] != null) {
        ctx.addIssue({
          code: "custom",
          path: [field],
          message: "This reference requires the webpage skill.",
        });
      }
    }
  });
export type FalKlingV4LongImageRequest = z.input<
  typeof FalKlingV4LongImageRequestSchema
>;
export type FalKlingV4LongImageRequestInput = FalKlingV4LongImageRequest;
export type FalKlingV4LongImageParsedRequest = z.output<
  typeof FalKlingV4LongImageRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-11-20
// (sha256 a6a499f3f677057d97bc6a9cc076c8b801a2323ce8250f85e3a9cf4fa9ad0c74).
// Field order follows x-fal-order-properties. The input is open.
// Docs: https://fal.ai/models/kling/v4/text-to-image/api
export const FalKlingV4TextToImageRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(50000)
    .describe("Text prompt for image generation."),
  result_type: z
    .enum(["single", "series"])
    .default("single")
    .describe(
      "'single' returns independent images; 'series' returns a coherent set of related images."
    ),
  num_images: z
    .number()
    .int()
    .min(1)
    .max(9)
    .default(1)
    .describe(
      "Number of independent images to generate (1-9). Only used when result_type is 'single'."
    ),
  series_amount: z
    .union([z.number().int().min(2).max(10), z.literal("auto")])
    .default(4)
    .describe(
      "Number of images in the series (2-10), or 'auto' to let the model choose. Only used when result_type is 'series'."
    ),
  resolution: z
    .enum(["2K", "4K", "8K"])
    .default("2K")
    .describe("Output resolution."),
  aspect_ratio: z
    .enum(["auto", "16:9", "9:16", "1:1", "4:3", "3:4", "3:2", "2:3", "21:9"])
    .default("auto")
    .describe(
      "Aspect ratio of generated images. 'auto' picks one from the input content."
    ),
  sync_mode: z
    .boolean()
    .default(false)
    .describe("If `True`, the media will be returned as a data URI."),
});
export type FalKlingV4TextToImageRequest = z.input<
  typeof FalKlingV4TextToImageRequestSchema
>;
export type FalKlingV4TextToImageRequestInput = FalKlingV4TextToImageRequest;
export type FalKlingV4TextToImageParsedRequest = z.output<
  typeof FalKlingV4TextToImageRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-10-23
// (sha256 896571542e77dada6cfd0bcabc34f17f1db6e4b7afdfa75784e8b3a72461bb05).
// Field order follows x-fal-order-properties. The input is open; free 422
// probes confirmed config.orientation, an integer config.duration of at
// least 5 and a non-null config, and accepted unknown fields and an unknown
// avatar (the schema keeps the published stock catalog).
// Docs: https://fal.ai/models/fal-ai/heygen/v2/video-agent/api
export const FalHeygenV2VideoAgentRequestSchema = z.object({
  prompt: z
    .string()
    .describe(
      "Natural language prompt describing the video to generate. Include details about style, visual elements, and desired length for best results."
    ),
  config: z
    .object({
      orientation: z
        .enum(["portrait", "landscape"])
        .default("portrait")
        .describe("Video orientation"),
      avatar: HeygenStockAvatarSchema.default(
        "Adriana SuitSofa Front"
      ).describe("Optional avatar name to use"),
      duration: z
        .number()
        .int()
        .min(5)
        .nullable()
        .optional()
        .describe(
          "Approximate duration in seconds (minimum 5). Suggested presets: 30, 60, or 90 seconds."
        ),
    })
    .optional()
    .describe("Video configuration options"),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe("Authorized callers may set false to request relaxed screening."),
});
export type FalHeygenV2VideoAgentRequest = z.input<
  typeof FalHeygenV2VideoAgentRequestSchema
>;
export type FalHeygenV2VideoAgentRequestInput = FalHeygenV2VideoAgentRequest;
export type FalHeygenV2VideoAgentParsedRequest = z.output<
  typeof FalHeygenV2VideoAgentRequestSchema
>;

// Pinned to the live queue OpenAPI read on 2026-10-23
// (sha256 c4ff495b4c92891649987e740ec38b8ef706aa8fe238c4d508eca84e3dbbd7dd).
// Field order follows x-fal-order-properties. The avatar and voice lists are
// "auto" plus the shared stock catalogs. The input is open; free 422 probes
// confirmed the prompt and file_urls maxima, string file URLs, the
// orientation set and a boolean incognito_mode, and accepted a blank
// prompt, nulls, unknown fields and unknown avatar and voice names.
// Docs: https://fal.ai/models/fal-ai/heygen/v3/video-agent/api
export const FalHeygenV3VideoAgentRequestSchema = z.object({
  prompt: z
    .string()
    .max(10000)
    .describe(
      "Natural language prompt describing the video to generate. The agent handles avatar selection, script, and production automatically."
    ),
  avatar: z
    .enum(["auto", ...HeygenStockAvatarSchema.options])
    .default("auto")
    .describe(
      "Avatar to use in the video. Set to 'auto' to let the agent auto-select based on the prompt."
    ),
  voice: z
    .enum(["auto", ...HeygenStockVoiceSchema.options])
    .default("auto")
    .describe(
      "Voice for narration. Set to 'auto' to let the agent auto-select."
    ),
  style_id: z
    .string()
    .nullable()
    .optional()
    .describe("Style template ID from the /v3/video-agent/styles endpoint."),
  orientation: z
    .enum(["landscape", "portrait"])
    .nullable()
    .optional()
    .describe("Video orientation. Auto-detected from the prompt if omitted."),
  file_urls: z
    .array(z.string())
    .max(20)
    .nullable()
    .optional()
    .describe(
      "URLs of files to include as assets in the video (images, videos, audio, PDFs). Maximum 20 files."
    ),
  incognito_mode: z
    .boolean()
    .default(false)
    .describe("When enabled, disables the agent's memory functions."),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe("Authorized callers may set false to request relaxed screening."),
});
export type FalHeygenV3VideoAgentRequest = z.input<
  typeof FalHeygenV3VideoAgentRequestSchema
>;
export type FalHeygenV3VideoAgentRequestInput = FalHeygenV3VideoAgentRequest;
export type FalHeygenV3VideoAgentParsedRequest = z.output<
  typeof FalHeygenV3VideoAgentRequestSchema
>;

// Sand.ai MAGI-2 image-to-video: one 1080p clip from a start frame and an
// optional end frame. Pinned to the live queue OpenAPI Magi2ImageToVideoInput
// read on 2026-12-09
// (sha256 b0d0d6016ffbbd8264280af7fbb727478f19ba4e4717971968c8fdc396a6ba06).
// Field order follows x-fal-order-properties. Free 422 pairing probes the
// same day confirmed the bounds below: a missing or null image_url, duration
// 3, 31, 4.5 or null, a 15001-character prompt, seed -1, 4294967296 or 1.5,
// aspect_ratio "2:1", "auto" or null, a null generate_audio or
// enable_safety_checker, and the string "maybe" for any boolean were refused;
// duration 4 and 30, a 15000-character, empty or null prompt, seed 0,
// 4294967295 or null, and a null end_image_url or enable_prompt_expansion
// passed, and an unknown resolution field was ignored. fal coerced the string
// "5" for duration and accepted an image_url or end_image_url without a URL
// scheme at validation; the schema keeps the OpenAPI's integer and plain
// strings. prompt stays optional as the OpenAPI has it, although two
// prompt-less calls that day failed with a free 500 downstream_service_error
// and the same call with a prompt succeeded.
// Docs: https://fal.ai/models/sand-ai/magi-2/image-to-video/api
export const FalSandAiMagi2ImageToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .max(15000)
    .nullish()
    .describe("Optional text prompt describing the motion."),
  duration: z
    .number()
    .int()
    .min(4)
    .max(30)
    .default(5)
    .describe("Video duration in seconds."),
  generate_audio: z
    .boolean()
    .default(true)
    .describe("Whether to generate a synchronized audio track."),
  enable_prompt_expansion: z
    .boolean()
    .nullish()
    .describe(
      "Let Sand AI rewrite the prompt. Leave unset for the model default."
    ),
  seed: z
    .number()
    .int()
    .min(0)
    .max(4294967295)
    .nullish()
    .describe("Random seed. Leave unset for a random seed."),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe("Authorized callers may set false to request relaxed screening."),
  image_url: z.string().describe("Image used as the first frame of the video."),
  end_image_url: z
    .string()
    .nullish()
    .describe("Optional image used as the last frame of the video."),
  aspect_ratio: z
    .enum(["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])
    .default("16:9")
    .describe("Aspect ratio of the generated video."),
});
export type FalSandAiMagi2ImageToVideoRequest = z.input<
  typeof FalSandAiMagi2ImageToVideoRequestSchema
>;
export type FalSandAiMagi2ImageToVideoRequestInput =
  FalSandAiMagi2ImageToVideoRequest;
export type FalSandAiMagi2ImageToVideoParsedRequest = z.output<
  typeof FalSandAiMagi2ImageToVideoRequestSchema
>;

// Sand.ai MAGI-2 reference-to-video: one 1080p clip guided by reference
// images, videos and audio clips. Pinned to the live queue OpenAPI
// Magi2ReferenceToVideoInput read on 2026-12-09
// (sha256 0680e91100535c29cd0682811da93a4c7d35dd002dd978ab80926eddd90ada07).
// Field order follows x-fal-order-properties. Free 422 pairing probes the
// same day confirmed the bounds below: 11 reference images, 6 reference videos
// or 6 reference audio clips, a null or string-valued reference list, a
// non-string list item, duration 3, 31, 4.5 or null, a 15001-character prompt,
// seed -1, 4294967296 or 1.5, aspect_ratio "2:1", "auto" or null, a null
// generate_audio or enable_safety_checker, and the string "maybe" for any
// boolean were refused; 10 images, 5 videos, 5 audio clips, empty lists,
// duration 4 and 30, a 15000-character, empty or null prompt, seed 0,
// 4294967295 or null, and a null enable_prompt_expansion passed, and an
// unknown image_url field was ignored. fal accepted a reference URL without a
// scheme at validation; the schema keeps plain strings. The refinement
// restates the OpenAPI's rule that prompt is optional only when at least one
// reference is given; fal's field validation did not report it for an empty
// body, so it is documented, not probe-confirmed. The per-clip 2-30 s and 30 s
// combined limits on reference videos and audio depend on the media and stay
// in the descriptions.
// Docs: https://fal.ai/models/sand-ai/magi-2/reference-to-video/api
export const FalSandAiMagi2ReferenceToVideoRequestSchema = z
  .object({
    prompt: z
      .string()
      .max(15000)
      .nullish()
      .describe(
        "Text prompt. Optional when at least one reference is provided."
      ),
    duration: z
      .number()
      .int()
      .min(4)
      .max(30)
      .default(5)
      .describe("Video duration in seconds."),
    generate_audio: z
      .boolean()
      .default(true)
      .describe("Whether to generate a synchronized audio track."),
    enable_prompt_expansion: z
      .boolean()
      .nullish()
      .describe(
        "Let Sand AI rewrite the prompt. Leave unset for the model default."
      ),
    seed: z
      .number()
      .int()
      .min(0)
      .max(4294967295)
      .nullish()
      .describe("Random seed. Leave unset for a random seed."),
    enable_safety_checker: z
      .boolean()
      .default(true)
      .describe(
        "Authorized callers may set false to request relaxed screening."
      ),
    reference_image_urls: z
      .array(z.string())
      .max(10)
      .optional()
      .describe("Up to 10 reference images."),
    reference_video_urls: z
      .array(z.string())
      .max(5)
      .optional()
      .describe(
        "Up to 5 reference videos (MP4/MOV, 2-30 s each, 30 s combined)."
      ),
    reference_audio_urls: z
      .array(z.string())
      .max(5)
      .optional()
      .describe(
        "Up to 5 reference audio clips (WAV/MP3, 2-30 s each, 30 s combined)."
      ),
    aspect_ratio: z
      .enum(["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])
      .default("16:9")
      .describe("Aspect ratio of the generated video."),
  })
  .refine(
    (value) =>
      Boolean(
        value.prompt ||
        value.reference_image_urls?.length ||
        value.reference_video_urls?.length ||
        value.reference_audio_urls?.length
      ),
    {
      message:
        "Provide a prompt or at least one reference image, video or audio clip: prompt is optional only when a reference is given.",
      path: ["prompt"],
    }
  );
export type FalSandAiMagi2ReferenceToVideoRequest = z.input<
  typeof FalSandAiMagi2ReferenceToVideoRequestSchema
>;
export type FalSandAiMagi2ReferenceToVideoRequestInput =
  FalSandAiMagi2ReferenceToVideoRequest;
export type FalSandAiMagi2ReferenceToVideoParsedRequest = z.output<
  typeof FalSandAiMagi2ReferenceToVideoRequestSchema
>;

// Sand.ai MAGI-2 text-to-video: one 1080p clip from a text prompt. Pinned to
// the live queue OpenAPI Magi2TextToVideoInput read on 2026-12-10
// (sha256 7aadf1780aba918e1e712e23b51e175c4ac1af4de546d35242d4bdeb0014421c).
// Field order follows x-fal-order-properties. Free 422 pairing probes the
// same day confirmed the bounds below: a missing, null, empty, numeric or
// 15001-character prompt, duration 3, 31, 4.5 or null, seed -1, 4294967296 or
// 1.5, aspect_ratio "2:1", "auto" or null, a null generate_audio or
// enable_safety_checker, and the string "maybe" for any boolean were refused;
// a 1- or 15000-character prompt, duration 4 and 30, seed 0, 4294967295 or
// null, and a null enable_prompt_expansion passed, and an unknown image_url
// field was ignored.
// Docs: https://fal.ai/models/sand-ai/magi-2/text-to-video/api
export const FalSandAiMagi2TextToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(15000)
    .describe("Text prompt describing the video to generate."),
  duration: z
    .number()
    .int()
    .min(4)
    .max(30)
    .default(5)
    .describe("Video duration in seconds."),
  generate_audio: z
    .boolean()
    .default(true)
    .describe("Whether to generate a synchronized audio track."),
  enable_prompt_expansion: z
    .boolean()
    .nullish()
    .describe(
      "Let Sand AI rewrite the prompt. Leave unset for the model default."
    ),
  seed: z
    .number()
    .int()
    .min(0)
    .max(4294967295)
    .nullish()
    .describe("Random seed. Leave unset for a random seed."),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe("Authorized callers may set false to request relaxed screening."),
  aspect_ratio: z
    .enum(["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])
    .default("16:9")
    .describe("Aspect ratio of the generated video."),
});
export type FalSandAiMagi2TextToVideoRequest = z.input<
  typeof FalSandAiMagi2TextToVideoRequestSchema
>;
export type FalSandAiMagi2TextToVideoRequestInput =
  FalSandAiMagi2TextToVideoRequest;
export type FalSandAiMagi2TextToVideoParsedRequest = z.output<
  typeof FalSandAiMagi2TextToVideoRequestSchema
>;

// Alibaba Qwen-Audio-3.1-TTS Plus: preset-voice multilingual text-to-speech.
// Pinned to the live queue OpenAPI QwenAudio31TtsPlusInput read on 2026-12-11
// (sha256 1b05e7d96cfe427ccd35b64b1e197bd6b94f1679b394c38aae8f5014d07f2bee).
// Field order follows x-fal-order-properties. Free 422 pairing probes the
// same day confirmed the bounds below: a missing, null, empty, numeric or
// 20001-character text, a null or unknown voice or language, a numeric or
// 1001-character instruction, and a null or "maybe" enable_safety_checker
// were refused; a 1- or 20000-character text, all four voices, documented
// languages, a null, empty or 1000-character instruction, and
// enable_safety_checker false passed, and an unknown field was ignored.
// Docs: https://fal.ai/models/alibaba/qwen-audio-3.1-tts/plus/api
export const FalAlibabaQwenAudio3p1TtsPlusRequestSchema = z.object({
  text: z.string().min(1).max(20000).describe("The text to convert to speech."),
  voice: z
    .enum([
      "longanhuan_v3.1",
      "longanlingxin_v3.1",
      "longanfengyue_v3.1",
      "xunanchuan_v3.1",
    ])
    .default("longanhuan_v3.1")
    .describe(
      "The voice used for speech synthesis. See the [Qwen-Audio-TTS voice list](https://docs.qwencloud.com/developer-guides/speech/voice-list/qwen-audio-tts). A voice must belong to the variant you are calling. Plus offers four system voices: longanhuan_v3.1, longanlingxin_v3.1, longanfengyue_v3.1, and xunanchuan_v3.1."
    ),
  language: z
    .enum([
      "Auto",
      "Chinese",
      "English",
      "Spanish",
      "Russian",
      "Italian",
      "French",
      "Korean",
      "Japanese",
      "German",
      "Portuguese",
      "Vietnamese",
      "Indonesian",
      "Arabic",
      "Malay",
      "Thai",
      "Filipino",
      "Other",
      "Cantonese",
      "Northeastern Chinese",
      "Gansu",
      "Guizhou",
      "Henan",
      "Hebei",
      "Hubei",
      "Hunan",
      "Ningxia",
      "Shaanxi",
      "Shanxi",
      "Shandong",
      "Qingdao",
      "Sichuan",
      "Chongqing",
      "Yunnan",
      "Jiangxi",
      "Zhejiang",
      "Ningbo",
      "Shanghainese",
    ])
    .default("Auto")
    .describe(
      "Language or Chinese dialect of the input text. `Auto` lets the model treat the text as Mandarin or English. Set this when the text is another language or dialect, or when numbers and abbreviations should be read in a specific language."
    ),
  instruction: z
    .string()
    .max(1000)
    .nullish()
    .describe(
      "Optional natural-language direction for emotion, pace, or role (for example, 'Speak gently at a slower pace'). Do not repeat the language or dialect already set in `language`."
    ),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe("Authorized callers may set false to request relaxed screening."),
});
export type FalAlibabaQwenAudio3p1TtsPlusRequest = z.input<
  typeof FalAlibabaQwenAudio3p1TtsPlusRequestSchema
>;
export type FalAlibabaQwenAudio3p1TtsPlusRequestInput =
  FalAlibabaQwenAudio3p1TtsPlusRequest;
export type FalAlibabaQwenAudio3p1TtsPlusParsedRequest = z.output<
  typeof FalAlibabaQwenAudio3p1TtsPlusRequestSchema
>;

// Google Lyria 3 Pro via fal: full-length music generation from text or image prompts.
// Pinned to the live queue OpenAPI Lyria3ProInput read on 2026-12-11 and 2026-12-12
// (sha256 f4604689a493fa1a5e29fa76bff97129e7c82a9d94e912ff20ce20db4ce09687).
// Field order follows x-fal-order-properties. Free 422 pairing probes confirmed
// every bound: missing/null/empty/numeric/5001-char prompt, non-empty/null/numeric
// negative_prompt (rejected with "Negative prompting is not supported by Lyria 3."),
// numeric image_url, and null/"maybe" enable_safety_checker were refused; 1-char
// and 5000-char prompt, empty negative_prompt, null/empty/string image_url, and
// boolean enable_safety_checker passed, and unknown fields were ignored.
// Docs: https://fal.ai/models/fal-ai/lyria3/pro/api
export const FalLyria3ProRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(5000)
    .describe(
      "The text prompt describing the music you want to generate. Include genre, mood, instrumentation, tempo, and vocal style for best results. Lyria 3 supports vocals, lyrics, and multi-language generation."
    ),
  negative_prompt: z
    .string()
    .default("")
    .refine((value) => value.length === 0, {
      message: "Negative prompting is not supported by Lyria 3.",
    })
    .describe(
      "Deprecated. Negative prompting is not supported by Lyria 3; non-empty values are rejected."
    ),
  image_url: z
    .string()
    .nullish()
    .describe(
      "Optional image URL to use as inspiration for music generation. The model will create music that matches the mood and theme of the image."
    ),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe("Authorized callers may set false to request relaxed screening."),
});
export type FalLyria3ProRequest = z.input<typeof FalLyria3ProRequestSchema>;
export type FalLyria3ProRequestInput = FalLyria3ProRequest;
export type FalLyria3ProParsedRequest = z.output<
  typeof FalLyria3ProRequestSchema
>;

const FalElevenlabsMusicSectionSchema = z.object({
  section_name: z
    .string()
    .min(1)
    .max(100)
    .describe("The name of the section. Must be between 1 and 100 characters."),
  positive_local_styles: z
    .array(z.string())
    .describe("The styles that should be present in this section."),
  negative_local_styles: z
    .array(z.string())
    .describe("The styles that should not be present in this section."),
  duration_ms: z
    .number()
    .int()
    .min(3000)
    .max(120000)
    .describe(
      "The duration of the section in milliseconds. Must be between 3000ms and 120000ms."
    ),
  // fal enforces the line cap in a validator (a list-level value_error), not
  // as an OpenAPI maxLength, so it is a refine with fal's message.
  lines: z
    .array(z.string())
    .refine((lines) => lines.every((line) => line.length <= 200), {
      message: "Each line must be at most 200 characters long.",
    })
    .describe(
      "The lyrics of the section. Each line must be at most 200 characters long."
    ),
});

const FalElevenlabsMusicCompositionPlanSchema = z.object({
  positive_global_styles: z
    .array(z.string())
    .describe("The styles that should be present in the entire song."),
  negative_global_styles: z
    .array(z.string())
    .describe("The styles that should not be present in the entire song."),
  sections: z
    .array(FalElevenlabsMusicSectionSchema)
    .describe("The sections of the song."),
});

// ElevenLabs Music (v1, the music_v1 model) via fal: text-to-music from a
// prompt or a section-based composition plan.
// Pinned to the live queue OpenAPI ElevenlabsMusicInput read on 2026-12-11
// and 2026-12-13 (sha256
// bc28afa00e226a1a6a41137d1d27b59973ce99c98466cd872273650375e73b3d).
// Field order follows x-fal-order-properties. Free 422 pairing probes on
// 2026-12-13 confirmed every bound: a 4101-char or numeric prompt, a
// music_length_ms of 2999, 600001 or 3000.5, a null or non-boolean
// force_instrumental, enable_safety_checker or respect_sections_durations,
// an output_format off the list (including v2.5's mp3_48000_192) or null,
// a composition_plan missing any required key or with null styles, a
// section_name of 0 or 101 chars, a duration_ms of 2999 or 120001, and a
// 201-char line ("Each line must be at most 200 characters long.") were
// refused. A null or empty prompt, a null music_length_ms, a null
// composition_plan, an empty sections list, 31 sections, sections totalling
// more than 600000 ms, a prompt sent with a composition_plan, and unknown
// fields such as seed passed field validation. The prose rules that
// music_length_ms and force_instrumental work only with prompt stay in the
// descriptions: probing them past field validation would generate and bill.
// Docs: https://fal.ai/models/fal-ai/elevenlabs/music/api
export const FalElevenlabsMusicRequestSchema = z.object({
  prompt: z
    .string()
    .max(4100)
    .nullable()
    .optional()
    .describe("The text prompt describing the music to generate"),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe(
      "Check input content for safety. Disabling requires account authorization."
    ),
  composition_plan: FalElevenlabsMusicCompositionPlanSchema.nullable()
    .optional()
    .describe("The composition plan for the music"),
  music_length_ms: z
    .number()
    .int()
    .min(3000)
    .max(600000)
    .nullable()
    .optional()
    .describe(
      "The length of the song to generate in milliseconds. Used only in conjunction with prompt. Must be between 3000ms and 600000ms. Optional - if not provided, the model will choose a length based on the prompt."
    ),
  force_instrumental: z
    .boolean()
    .default(false)
    .describe(
      "If true, guarantees that the generated song will be instrumental. If false, the song may or may not be instrumental depending on the prompt. Can only be used with prompt."
    ),
  respect_sections_durations: z
    .boolean()
    .default(true)
    .describe(
      "Controls how strictly section durations in the composition_plan are enforced. It will only have an effect if it is used with composition_plan. When set to true, the model will precisely respect each section's duration_ms from the plan. When set to false, the model may adjust individual section durations which will generally lead to better generation quality and improved latency, while always preserving the total song duration from the plan."
    ),
  output_format: z
    .enum([
      "mp3_22050_32",
      "mp3_44100_32",
      "mp3_44100_64",
      "mp3_44100_96",
      "mp3_44100_128",
      "mp3_44100_192",
      "pcm_8000",
      "pcm_16000",
      "pcm_22050",
      "pcm_24000",
      "pcm_44100",
      "pcm_48000",
      "ulaw_8000",
      "alaw_8000",
      "opus_48000_32",
      "opus_48000_64",
      "opus_48000_96",
      "opus_48000_128",
      "opus_48000_192",
    ])
    .default("mp3_44100_128")
    .describe(
      "Output format of the generated audio. Formatted as codec_sample_rate_bitrate. So an mp3 with 22.05kHz sample rate at 32kbs is represented as mp3_22050_32. MP3 with 192kbps bitrate requires you to be subscribed to Creator tier or above. PCM with 44.1kHz sample rate requires you to be subscribed to Pro tier or above. Note that the μ-law format (sometimes written mu-law, often approximated as u-law) is commonly used for Twilio audio inputs."
    ),
});
export type FalElevenlabsMusicRequest = z.input<
  typeof FalElevenlabsMusicRequestSchema
>;
export type FalElevenlabsMusicRequestInput = FalElevenlabsMusicRequest;
export type FalElevenlabsMusicParsedRequest = z.output<
  typeof FalElevenlabsMusicRequestSchema
>;

function splitFalMusicV2Lines(text: string): string[] {
  if (text.length === 0) return [];
  const trimmed = text.endsWith("\r\n")
    ? text.slice(0, -2)
    : text.endsWith("\n") || text.endsWith("\r")
      ? text.slice(0, -1)
      : text;
  return trimmed.split(/\r\n|\n|\r/);
}

const FalElevenlabsMusicV2AudioReferenceSchema = z
  .object({
    audio_url: z
      .string()
      .describe("URL of the audio clip to use as the style reference."),
    start_ms: z
      .number()
      .int()
      .min(0)
      .default(0)
      .describe(
        "Offset into the clip where the referenced window starts, in milliseconds."
      ),
    end_ms: z
      .number()
      .int()
      .gt(0)
      .nullable()
      .optional()
      .describe(
        "Offset into the clip where the referenced window ends, in milliseconds. Defaults to 30000ms after start_ms, or the end of the clip if it is shorter. The window must be at most 30000ms long."
      ),
    strength: z
      .enum(["low", "medium", "high", "xhigh"])
      .nullable()
      .optional()
      .describe(
        "How strongly the model follows the reference. Low lets it deviate and be more creative, high keeps it close to the reference."
      ),
  })
  // fal enforces both window bounds in Pydantic validators rather than
  // OpenAPI keywords, so they stay as refines with fal's messages.
  .refine((ref) => ref.end_ms == null || ref.end_ms > ref.start_ms, {
    message: "end_ms must be greater than start_ms",
  })
  .refine((ref) => ref.end_ms == null || ref.end_ms - ref.start_ms <= 30000, {
    message: "The referenced window must be at most 30000ms long",
  })
  .describe(
    "An audio clip whose style conditions a ``music_v2`` / ``music_v2.5`` chunk.\n\nElevenLabs conditions on a *song id*, which only exists after the clip has\nbeen uploaded to them, so the app uploads on the caller's behalf and caches\nthe resulting id (see ``ElevenLabsTTS._resolve_audio_reference``)."
  );

const FalElevenlabsMusicV2GenerationChunkSchema = z
  .object({
    // fal enforces the 30-line and 200-character-per-line caps in Pydantic
    // validators (splitlines() semantics), not as OpenAPI keywords.
    text: z
      .string()
      .refine((text) => splitFalMusicV2Lines(text).length <= 30, {
        message: "text must be at most 30 lines long.",
      })
      .refine(
        (text) =>
          splitFalMusicV2Lines(text).every((line) => line.length <= 200),
        {
          message: "Each line must be at most 200 characters long.",
        }
      )
      .describe(
        "The text to generate for this chunk. Can start with an optional section name in square brackets, e.g. [Verse 1], followed by lyric lines, plus inline directions in curly braces, e.g. {scratching}. Section names must be between 1 and 100 characters. At most 30 lines are allowed, each at most 200 characters."
      ),
    duration_ms: z
      .number()
      .int()
      .min(3000)
      .max(120000)
      .describe(
        "The duration of the chunk in milliseconds. Must be between 3000ms and 120000ms."
      ),
    positive_styles: z
      .array(z.string())
      .describe(
        "The styles and musical directions that should be present in this chunk. Use English for best results. The styles of the first chunk matter most as they set the overall tone and genre; later chunks can add nuance, progression or change direction."
      ),
    negative_styles: z
      .array(z.string())
      .nullable()
      .optional()
      .describe(
        "The styles and musical directions that should not be present in this chunk. Leaving this empty is a good default; only set it to explicitly avoid a particular style or direction."
      ),
    context_adherence: z
      .enum(["low", "medium", "high"])
      .nullable()
      .optional()
      .describe(
        "How closely this chunk follows the context of its surrounding chunks. Low adherence lets the model deviate and be more creative, high adherence keeps it consistent with the surrounding context."
      ),
    audio_reference: FalElevenlabsMusicV2AudioReferenceSchema.nullable()
      .optional()
      .describe(
        "An audio clip whose style conditions this chunk. The reference on the first chunk matters most: it influences every later chunk, so condition from the first chunk to style the whole song."
      ),
  })
  .describe(
    "One generation chunk of a ``music_v2`` / ``music_v2.5`` composition plan.\n\nThe v2 models replaced v1's ``sections`` (``MusicPrompt``) with ``chunks``\n(``CompositionPlan``); the two shapes are not interchangeable -- sending a\nv1 section plan to a v2 model (or vice versa) is rejected by ElevenLabs."
  );

const FalElevenlabsMusicV2CompositionPlanSchema = z
  .object({
    chunks: z
      .array(FalElevenlabsMusicV2GenerationChunkSchema)
      .min(1)
      .max(30)
      .describe(
        "The chunks that make up the generation, in order. At most 30 chunks, totalling between 3000ms and 600000ms."
      ),
  })
  // fal enforces the 3000ms–600000ms total chunk duration in a Pydantic
  // model validator rather than an OpenAPI keyword.
  .superRefine((plan, ctx) => {
    const total = plan.chunks.reduce(
      (sum, chunk) => sum + chunk.duration_ms,
      0
    );
    if (total < 3000 || total > 600000) {
      ctx.addIssue({
        code: "custom",
        message: `The total duration of all chunks must be between 3000ms and 600000ms, got ${total}ms`,
      });
    }
  });

// ElevenLabs Music v2 (the music_v2 model) via fal: text-to-music from a
// prompt or a chunk-based composition plan.
// Pinned to the live queue OpenAPI MusicV2Input read on 2026-12-11 and
// 2026-12-13 (sha256
// af19be194e4831eef27ac1e571ca1dcf9e50bf2399f65e377d54851bd30b273e).
// Field order follows x-fal-order-properties. Free 422 pairing probes on
// 2026-12-13 (63 probes, 0 billable) confirmed every bound: a 4101-char or
// numeric prompt, a music_length_ms of 2999, 600001 or 3000.5, a null or
// non-boolean force_instrumental or enable_safety_checker, a float seed, a
// null or unlisted output_format, a composition_plan missing chunks or with
// 0 or 31 chunks or total chunk duration > 600000 ms, a chunk missing text/
// duration_ms/positive_styles or with duration_ms outside 3000–120000 or
// float, a chunk text exceeding 30 splitlines() lines or with a 201-char
// line, null positive_styles, invalid context_adherence, and an
// audio_reference missing audio_url or with negative/null start_ms,
// end_ms <= 0, end_ms <= start_ms, end_ms - start_ms > 30000, or invalid
// strength were all refused. Null/empty prompt, null/0/-1 seed, null
// music_length_ms, null composition_plan, a trailing newline on a 30-line
// chunk text, a 101-char bracketed section name, prompt sent alongside
// composition_plan, and unknown extra fields passed Pydantic validation.
// The prose rules that music_length_ms/force_instrumental work only with
// prompt and seed only with composition_plan stay in the descriptions.
// Docs: https://fal.ai/models/elevenlabs/music/v2/api
export const FalElevenlabsMusicV2RequestSchema = z.object({
  prompt: z
    .string()
    .max(4100)
    .nullable()
    .optional()
    .describe("The text prompt describing the music to generate"),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe(
      "Check input content for safety. Disabling requires account authorization."
    ),
  composition_plan: FalElevenlabsMusicV2CompositionPlanSchema.nullable()
    .optional()
    .describe("The chunk-based composition plan for the music"),
  music_length_ms: z
    .number()
    .int()
    .min(3000)
    .max(600000)
    .nullable()
    .optional()
    .describe(
      "The length of the song to generate in milliseconds. Used only in conjunction with prompt. Must be between 3000ms and 600000ms. Optional - if not provided, the model will choose a length based on the prompt."
    ),
  force_instrumental: z
    .boolean()
    .default(false)
    .describe(
      "If true, guarantees that the generated song will be instrumental. If false, the song may or may not be instrumental depending on the prompt. Can only be used with prompt."
    ),
  seed: z
    .number()
    .int()
    .nullable()
    .optional()
    .describe(
      "Random seed to initialize the music generation process. Can only be used with composition_plan. The same seed with the same parameters gives more consistent results, but exact reproducibility is not guaranteed."
    ),
  output_format: z
    .enum([
      "mp3_22050_32",
      "mp3_24000_48",
      "mp3_44100_32",
      "mp3_44100_64",
      "mp3_44100_96",
      "mp3_44100_128",
      "mp3_44100_192",
      "mp3_48000_128",
      "mp3_48000_192",
      "mp3_48000_240",
      "mp3_48000_320",
      "pcm_8000",
      "pcm_16000",
      "pcm_22050",
      "pcm_24000",
      "pcm_32000",
      "pcm_44100",
      "pcm_48000",
      "ulaw_8000",
      "alaw_8000",
      "opus_48000_32",
      "opus_48000_64",
      "opus_48000_96",
      "opus_48000_128",
      "opus_48000_192",
    ])
    .default("mp3_48000_192")
    .describe(
      "Output format of the generated audio. Formatted as codec_sample_rate_bitrate. So an mp3 with 22.05kHz sample rate at 32kbs is represented as mp3_22050_32. Note that the μ-law format (sometimes written mu-law, often approximated as u-law) is commonly used for Twilio audio inputs."
    ),
});
export type FalElevenlabsMusicV2Request = z.input<
  typeof FalElevenlabsMusicV2RequestSchema
>;
export type FalElevenlabsMusicV2RequestInput = FalElevenlabsMusicV2Request;
export type FalElevenlabsMusicV2ParsedRequest = z.output<
  typeof FalElevenlabsMusicV2RequestSchema
>;

// MiniMax Music 2.5+ via fal: full-length music generation with instrumental
// mode (is_instrumental) and automatic lyrics optimization (lyrics_optimizer).
// Pinned to the live queue OpenAPI MinimaxMusicV25Input / AudioSetting25 read
// on 2026-12-11 and 2026-12-13 (sha256
// b5455f0a160bb36f561a10868bff40de34295d55ee4495c311d3ba970ff82bfb).
// Field order follows x-fal-order-properties. 59 free 422 pairing probes
// confirmed every field bound and enum: prompt 1-2000 chars (required,
// non-null), lyrics 0-3500 chars (default "", non-null), is_instrumental /
// lyrics_optimizer / enable_safety_checker booleans (non-null), audio_setting
// object (non-null, optional subfields sample_rate 16000|24000|32000|44100,
// bitrate 32000|64000|128000|256000, format mp3|wav|pcm, all non-null), and
// unknown fields ignored at both top level and inside audio_setting.
// Docs: https://fal.ai/models/fal-ai/minimax-music/v2.5/api
export const FalMinimaxMusicV2p5SampleRateSchema = z.union([
  z.literal(16000),
  z.literal(24000),
  z.literal(32000),
  z.literal(44100),
]);
export type FalMinimaxMusicV2p5SampleRate = z.infer<
  typeof FalMinimaxMusicV2p5SampleRateSchema
>;

export const FalMinimaxMusicV2p5BitrateSchema = z.union([
  z.literal(32000),
  z.literal(64000),
  z.literal(128000),
  z.literal(256000),
]);
export type FalMinimaxMusicV2p5Bitrate = z.infer<
  typeof FalMinimaxMusicV2p5BitrateSchema
>;

export const FalMinimaxMusicV2p5AudioFormatSchema = z.enum([
  "mp3",
  "wav",
  "pcm",
]);
export type FalMinimaxMusicV2p5AudioFormat = z.infer<
  typeof FalMinimaxMusicV2p5AudioFormatSchema
>;

export const FalMinimaxMusicV2p5AudioSettingSchema = z.object({
  sample_rate: FalMinimaxMusicV2p5SampleRateSchema.default(44100).describe(
    "Sample rate of generated audio"
  ),
  bitrate: FalMinimaxMusicV2p5BitrateSchema.default(256000).describe(
    "Bitrate of generated audio"
  ),
  format:
    FalMinimaxMusicV2p5AudioFormatSchema.default("mp3").describe(
      "Audio format"
    ),
});
export type FalMinimaxMusicV2p5AudioSetting = z.input<
  typeof FalMinimaxMusicV2p5AudioSettingSchema
>;

export const FalMinimaxMusicV2p5RequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(2000)
    .describe(
      "A description of the music style, mood, genre, and scenario. Max 2000 characters."
    ),
  lyrics: z
    .string()
    .max(3500)
    .default("")
    .describe(
      "Lyrics of the song. Use \\n to separate lines. Supports structure tags: [Intro], [Verse], [Pre Chorus], [Chorus], [Bridge], [Outro], [Interlude], [Hook], [Break], [Solo], [Inst]. Max 3500 characters. Required when is_instrumental is false and lyrics_optimizer is false."
    ),
  is_instrumental: z
    .boolean()
    .default(false)
    .describe("When true, generates vocal-free instrumental music."),
  lyrics_optimizer: z
    .boolean()
    .default(false)
    .describe(
      "When true and lyrics is empty, auto-generates lyrics from the prompt."
    ),
  audio_setting: FalMinimaxMusicV2p5AudioSettingSchema.optional().describe(
    "Audio configuration settings"
  ),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe("Authorized callers may set false to request relaxed screening."),
});
export type FalMinimaxMusicV2p5Request = z.input<
  typeof FalMinimaxMusicV2p5RequestSchema
>;
export type FalMinimaxMusicV2p5RequestInput = FalMinimaxMusicV2p5Request;
export type FalMinimaxMusicV2p5ParsedRequest = z.output<
  typeof FalMinimaxMusicV2p5RequestSchema
>;

// Docs: https://fal.ai/models/alibaba/happy-wan/image-to-video/api
export const FalAlibabaHappyWanImageToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(25_000)
    .regex(/\S/)
    .describe("Motion to generate."),
  start_image_url: z.string().nullish().describe("First frame of the video."),
  end_image_url: z.string().nullish().describe("Last frame of the video."),
  resolution: z
    .enum(["480p", "720p", "1080p"])
    .default("1080p")
    .describe("Output resolution."),
  aspect_ratio: z
    .enum(["adaptive", "21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])
    .default("adaptive")
    .describe("Output aspect ratio. Adaptive follows the input media."),
  duration: z
    .number()
    .int()
    .min(2)
    .max(45)
    .nullable()
    .default(5)
    .describe("Output seconds. Use null to let the model choose."),
  audio: z.boolean().default(true).describe("Include an audio track."),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe(
      "Enable fal input and output moderation. Disabling requires account authorization."
    ),
});

export type FalAlibabaHappyWanImageToVideoRequest = z.input<
  typeof FalAlibabaHappyWanImageToVideoRequestSchema
>;
export type FalAlibabaHappyWanImageToVideoRequestInput =
  FalAlibabaHappyWanImageToVideoRequest;
export type FalAlibabaHappyWanImageToVideoParsedRequest = z.output<
  typeof FalAlibabaHappyWanImageToVideoRequestSchema
>;

// Docs: https://fal.ai/models/alibaba/happy-wan/edit-video/api
export const FalAlibabaHappyWanEditVideoRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(25_000)
    .regex(/\S/)
    .describe("What to change. The source video is Video 1."),
  video_url: z
    .string()
    .describe(
      "Video to edit. The output follows its length, and its seconds bill beside the output's."
    ),
  reference_image_urls: z
    .array(z.string())
    .max(50)
    .optional()
    .describe("Up to 50 reference images. Image 1 is the first URL."),
  reference_video_urls: z
    .array(z.string())
    .max(9)
    .optional()
    .describe(
      "Extra reference videos, Video 2 onward. All clips together total at most 45 seconds, and each one bills its seconds."
    ),
  reference_audio_urls: z
    .array(z.string())
    .max(10)
    .optional()
    .describe(
      "Up to 10 wav or mp3 references of 2-45 seconds and at most 15 MB each, 45 seconds in total."
    ),
  resolution: z
    .enum(["480p", "720p", "1080p"])
    .default("1080p")
    .describe("Output resolution. Every billed video second uses its rate."),
  audio: z.boolean().default(true).describe("Include an audio track."),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe(
      "Enable fal input and output moderation. Disabling requires account authorization."
    ),
});

export type FalAlibabaHappyWanEditVideoRequest = z.input<
  typeof FalAlibabaHappyWanEditVideoRequestSchema
>;
export type FalAlibabaHappyWanEditVideoRequestInput =
  FalAlibabaHappyWanEditVideoRequest;
export type FalAlibabaHappyWanEditVideoParsedRequest = z.output<
  typeof FalAlibabaHappyWanEditVideoRequestSchema
>;

// Docs: https://fal.ai/models/alibaba/happy-wan/text-to-video/api
export const FalAlibabaHappyWanTextToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(25_000)
    .regex(/\S/)
    .describe("Video to generate."),
  resolution: z
    .enum(["480p", "720p", "1080p"])
    .default("1080p")
    .describe("Output resolution."),
  aspect_ratio: z
    .enum(["adaptive", "21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])
    .default("adaptive")
    .describe("Output aspect ratio."),
  duration: z
    .number()
    .int()
    .min(2)
    .max(45)
    .nullable()
    .default(5)
    .describe("Output seconds. Use null to let the model choose."),
  audio: z.boolean().default(true).describe("Include an audio track."),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe(
      "Enable fal input and output moderation. Disabling requires account authorization."
    ),
});

export type FalAlibabaHappyWanTextToVideoRequest = z.input<
  typeof FalAlibabaHappyWanTextToVideoRequestSchema
>;
export type FalAlibabaHappyWanTextToVideoRequestInput =
  FalAlibabaHappyWanTextToVideoRequest;
export type FalAlibabaHappyWanTextToVideoParsedRequest = z.output<
  typeof FalAlibabaHappyWanTextToVideoRequestSchema
>;

// Docs: https://fal.ai/models/alibaba/happy-wan/reference-to-video/api
export const FalAlibabaHappyWanReferenceToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(25_000)
    .regex(/\S/)
    .describe(
      "How to use the references, addressed in list order (Image 1, Video 1, Audio 1)."
    ),
  reference_image_urls: z
    .array(z.string())
    .max(50)
    .optional()
    .describe("Up to 50 reference images. Image 1 is the first URL."),
  reference_video_urls: z
    .array(z.string())
    .max(10)
    .optional()
    .describe(
      "Up to 10 reference videos of 2-45 seconds, 24-60 fps and at most 100 MB each, 45 seconds in total. Their seconds bill beside the output's."
    ),
  reference_audio_urls: z
    .array(z.string())
    .max(10)
    .optional()
    .describe(
      "Up to 10 wav or mp3 references of 2-45 seconds and at most 15 MB each, 45 seconds in total."
    ),
  resolution: z
    .enum(["480p", "720p", "1080p"])
    .default("1080p")
    .describe("Output resolution. Every billed video second uses its rate."),
  aspect_ratio: z
    .enum(["adaptive", "21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])
    .default("adaptive")
    .describe("Output aspect ratio. Adaptive follows the input media."),
  duration: z
    .number()
    .int()
    .min(2)
    .max(45)
    .nullable()
    .default(5)
    .describe("Output seconds. Use null to let the model choose."),
  audio: z.boolean().default(true).describe("Include an audio track."),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe(
      "Enable fal input and output moderation. Disabling requires account authorization."
    ),
});

export type FalAlibabaHappyWanReferenceToVideoRequest = z.input<
  typeof FalAlibabaHappyWanReferenceToVideoRequestSchema
>;
export type FalAlibabaHappyWanReferenceToVideoRequestInput =
  FalAlibabaHappyWanReferenceToVideoRequest;
export type FalAlibabaHappyWanReferenceToVideoParsedRequest = z.output<
  typeof FalAlibabaHappyWanReferenceToVideoRequestSchema
>;

// Docs: https://fal.ai/models/alibaba/happy-wan/extend-video/api
export const FalAlibabaHappyWanExtendVideoRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(25_000)
    .regex(/\S/)
    .describe(
      "How to continue the video. The result is only the new segment, not the source clip."
    ),
  video_url: z
    .string()
    .describe(
      "Video to extend (Video 1). The output is only the new segment, but the source's seconds bill beside it."
    ),
  reference_video_urls: z
    .array(z.string())
    .max(9)
    .optional()
    .describe(
      "Extra reference videos, Video 2 onward. All clips together total at most 45 seconds, and each one bills its seconds."
    ),
  resolution: z
    .enum(["480p", "720p", "1080p"])
    .default("1080p")
    .describe("Output resolution. Every billed video second uses its rate."),
  duration: z
    .number()
    .int()
    .min(2)
    .max(45)
    .nullable()
    .default(5)
    .describe(
      "Seconds of new video. Use null to let the model choose. The source clip is not in the output."
    ),
  audio: z.boolean().default(true).describe("Include an audio track."),
  enable_safety_checker: z
    .boolean()
    .default(true)
    .describe(
      "Enable fal input and output moderation. Disabling requires account authorization."
    ),
});

export type FalAlibabaHappyWanExtendVideoRequest = z.input<
  typeof FalAlibabaHappyWanExtendVideoRequestSchema
>;
export type FalAlibabaHappyWanExtendVideoRequestInput =
  FalAlibabaHappyWanExtendVideoRequest;
export type FalAlibabaHappyWanExtendVideoParsedRequest = z.output<
  typeof FalAlibabaHappyWanExtendVideoRequestSchema
>;

// HappyWan Prime widens resolution with "4k" and adds optional `hdr` (default
// false, requires 4k). Plain HappyWan and HappyWan Prime US stay on the
// 480p/720p/1080p schemas above.
const happyWanPrimeHdrRule = {
  message: "hdr requires resolution 4k",
  path: ["hdr"],
};

// Docs: https://fal.ai/models/alibaba/happy-wan/prime/image-to-video/api
export const FalAlibabaHappyWanPrimeImageToVideoRequestSchema =
  FalAlibabaHappyWanImageToVideoRequestSchema.extend({
    resolution: z
      .enum(["480p", "720p", "1080p", "4k"])
      .default("1080p")
      .describe("Output resolution. HDR requires 4k."),
    hdr: z
      .boolean()
      .default(false)
      .describe("Output HDR video. Requires 4k resolution."),
  }).refine((v) => !v.hdr || v.resolution === "4k", happyWanPrimeHdrRule);

export type FalAlibabaHappyWanPrimeImageToVideoRequest = z.input<
  typeof FalAlibabaHappyWanPrimeImageToVideoRequestSchema
>;
export type FalAlibabaHappyWanPrimeImageToVideoRequestInput =
  FalAlibabaHappyWanPrimeImageToVideoRequest;
export type FalAlibabaHappyWanPrimeImageToVideoParsedRequest = z.output<
  typeof FalAlibabaHappyWanPrimeImageToVideoRequestSchema
>;

// Docs: https://fal.ai/models/alibaba/happy-wan/prime/edit-video/api
export const FalAlibabaHappyWanPrimeEditVideoRequestSchema =
  FalAlibabaHappyWanEditVideoRequestSchema.extend({
    resolution: z
      .enum(["480p", "720p", "1080p", "4k"])
      .default("1080p")
      .describe(
        "Output resolution. HDR requires 4k. Every billed video second uses its rate."
      ),
    hdr: z
      .boolean()
      .default(false)
      .describe("Output HDR video. Requires 4k resolution."),
  }).refine((v) => !v.hdr || v.resolution === "4k", happyWanPrimeHdrRule);

export type FalAlibabaHappyWanPrimeEditVideoRequest = z.input<
  typeof FalAlibabaHappyWanPrimeEditVideoRequestSchema
>;
export type FalAlibabaHappyWanPrimeEditVideoRequestInput =
  FalAlibabaHappyWanPrimeEditVideoRequest;
export type FalAlibabaHappyWanPrimeEditVideoParsedRequest = z.output<
  typeof FalAlibabaHappyWanPrimeEditVideoRequestSchema
>;

// Docs: https://fal.ai/models/alibaba/happy-wan/prime/text-to-video/api
export const FalAlibabaHappyWanPrimeTextToVideoRequestSchema =
  FalAlibabaHappyWanTextToVideoRequestSchema.extend({
    resolution: z
      .enum(["480p", "720p", "1080p", "4k"])
      .default("1080p")
      .describe("Output resolution. HDR requires 4k."),
    hdr: z
      .boolean()
      .default(false)
      .describe("Output HDR video. Requires 4k resolution."),
  }).refine((v) => !v.hdr || v.resolution === "4k", happyWanPrimeHdrRule);

export type FalAlibabaHappyWanPrimeTextToVideoRequest = z.input<
  typeof FalAlibabaHappyWanPrimeTextToVideoRequestSchema
>;
export type FalAlibabaHappyWanPrimeTextToVideoRequestInput =
  FalAlibabaHappyWanPrimeTextToVideoRequest;
export type FalAlibabaHappyWanPrimeTextToVideoParsedRequest = z.output<
  typeof FalAlibabaHappyWanPrimeTextToVideoRequestSchema
>;

// Docs: https://fal.ai/models/alibaba/happy-wan/prime/reference-to-video/api
export const FalAlibabaHappyWanPrimeReferenceToVideoRequestSchema =
  FalAlibabaHappyWanReferenceToVideoRequestSchema.extend({
    resolution: z
      .enum(["480p", "720p", "1080p", "4k"])
      .default("1080p")
      .describe(
        "Output resolution. HDR requires 4k. Every billed video second uses its rate."
      ),
    hdr: z
      .boolean()
      .default(false)
      .describe("Output HDR video. Requires 4k resolution."),
  }).refine((v) => !v.hdr || v.resolution === "4k", happyWanPrimeHdrRule);

export type FalAlibabaHappyWanPrimeReferenceToVideoRequest = z.input<
  typeof FalAlibabaHappyWanPrimeReferenceToVideoRequestSchema
>;
export type FalAlibabaHappyWanPrimeReferenceToVideoRequestInput =
  FalAlibabaHappyWanPrimeReferenceToVideoRequest;
export type FalAlibabaHappyWanPrimeReferenceToVideoParsedRequest = z.output<
  typeof FalAlibabaHappyWanPrimeReferenceToVideoRequestSchema
>;

// Docs: https://fal.ai/models/alibaba/happy-wan/prime/extend-video/api
export const FalAlibabaHappyWanPrimeExtendVideoRequestSchema =
  FalAlibabaHappyWanExtendVideoRequestSchema.extend({
    resolution: z
      .enum(["480p", "720p", "1080p", "4k"])
      .default("1080p")
      .describe(
        "Output resolution. HDR requires 4k. Every billed video second uses its rate."
      ),
    hdr: z
      .boolean()
      .default(false)
      .describe("Output HDR video. Requires 4k resolution."),
  }).refine((v) => !v.hdr || v.resolution === "4k", happyWanPrimeHdrRule);

export type FalAlibabaHappyWanPrimeExtendVideoRequest = z.input<
  typeof FalAlibabaHappyWanPrimeExtendVideoRequestSchema
>;
export type FalAlibabaHappyWanPrimeExtendVideoRequestInput =
  FalAlibabaHappyWanPrimeExtendVideoRequest;
export type FalAlibabaHappyWanPrimeExtendVideoParsedRequest = z.output<
  typeof FalAlibabaHappyWanPrimeExtendVideoRequestSchema
>;

export const FAL_ENDPOINT_REQUEST_SCHEMAS = {
  "alibaba/happy-wan/image-to-video":
    FalAlibabaHappyWanImageToVideoRequestSchema,
  "alibaba/happy-wan/prime/image-to-video":
    FalAlibabaHappyWanPrimeImageToVideoRequestSchema,
  "alibaba/happy-wan/us/prime/image-to-video":
    FalAlibabaHappyWanImageToVideoRequestSchema,
  "alibaba/happy-wan/edit-video": FalAlibabaHappyWanEditVideoRequestSchema,
  "alibaba/happy-wan/prime/edit-video":
    FalAlibabaHappyWanPrimeEditVideoRequestSchema,
  "alibaba/happy-wan/us/prime/edit-video":
    FalAlibabaHappyWanEditVideoRequestSchema,
  "alibaba/happy-wan/text-to-video": FalAlibabaHappyWanTextToVideoRequestSchema,
  "alibaba/happy-wan/prime/text-to-video":
    FalAlibabaHappyWanPrimeTextToVideoRequestSchema,
  "alibaba/happy-wan/us/prime/text-to-video":
    FalAlibabaHappyWanTextToVideoRequestSchema,
  "alibaba/happy-wan/reference-to-video":
    FalAlibabaHappyWanReferenceToVideoRequestSchema,
  "alibaba/happy-wan/prime/reference-to-video":
    FalAlibabaHappyWanPrimeReferenceToVideoRequestSchema,
  "alibaba/happy-wan/us/prime/reference-to-video":
    FalAlibabaHappyWanReferenceToVideoRequestSchema,
  "alibaba/happy-wan/extend-video": FalAlibabaHappyWanExtendVideoRequestSchema,
  "alibaba/happy-wan/prime/extend-video":
    FalAlibabaHappyWanPrimeExtendVideoRequestSchema,
  "alibaba/happy-wan/us/prime/extend-video":
    FalAlibabaHappyWanExtendVideoRequestSchema,
  "fal-ai/minimax-music/v2.5": FalMinimaxMusicV2p5RequestSchema,
  "elevenlabs/music/v2": FalElevenlabsMusicV2RequestSchema,
  "fal-ai/elevenlabs/music": FalElevenlabsMusicRequestSchema,
  "fal-ai/lyria3/pro": FalLyria3ProRequestSchema,
  "alibaba/qwen-audio-3.1-tts/plus": FalAlibabaQwenAudio3p1TtsPlusRequestSchema,
  "sand-ai/magi-2/image-to-video": FalSandAiMagi2ImageToVideoRequestSchema,
  "sand-ai/magi-2/reference-to-video":
    FalSandAiMagi2ReferenceToVideoRequestSchema,
  "sand-ai/magi-2/text-to-video": FalSandAiMagi2TextToVideoRequestSchema,
  "openai/gpt-image-2": FalOpenaiGptImage2RequestSchema,
  "openai/gpt-image-2/edit": FalOpenaiGptImage2EditRequestSchema,
  "fal-ai/heygen/v3/video-agent": FalHeygenV3VideoAgentRequestSchema,
  "fal-ai/heygen/v2/video-agent": FalHeygenV2VideoAgentRequestSchema,
  "kling/v4/video-to-video/edit": FalKlingV4VideoToVideoEditRequestSchema,
  "kling/v4/reference-to-video": FalKlingV4ReferenceToVideoRequestSchema,
  "kling/v4.5-preview/reference-to-video":
    FalKlingV4p5PreviewReferenceToVideoRequestSchema,
  "kling/v4/long-image": FalKlingV4LongImageRequestSchema,
  "kling/v4/image-to-image": FalKlingV4ImageToImageRequestSchema,
  "kling/v4/text-to-image": FalKlingV4TextToImageRequestSchema,
  "kling/v4/flash/image-to-video": FalKlingV4FlashImageToVideoRequestSchema,
  "kling/v4/flash/text-to-video": FalKlingV4FlashTextToVideoRequestSchema,
  "kling/v4/flash/reference-to-video":
    FalKlingV4FlashReferenceToVideoRequestSchema,
  "kling/v4/flash/video-to-video": FalKlingV4FlashVideoToVideoRequestSchema,
  "kling/v4/image-to-video": FalKlingV4ImageToVideoRequestSchema,
  "kling/v4/text-to-video": FalKlingV4TextToVideoRequestSchema,
  "fal-ai/heygen/v3/filler-word-removal":
    FalHeygenV3FillerWordRemovalRequestSchema,
  "fal-ai/heygen/v2/translate/precision":
    FalHeygenV2TranslatePrecisionRequestSchema,
  "fal-ai/heygen/v2/translate/speed": FalHeygenV2TranslateSpeedRequestSchema,
  "fal-ai/heygen/v3/lipsync/precision":
    FalHeygenV3LipsyncPrecisionRequestSchema,
  "fal-ai/heygen/v3/lipsync/speed": FalHeygenV3LipsyncSpeedRequestSchema,
  "fal-ai/heygen/avatar5/digital-twin":
    FalHeygenAvatar5DigitalTwinRequestSchema,
  "fal-ai/heygen/avatar4/image-to-video":
    FalHeygenAvatar4ImageToVideoRequestSchema,
  "fal-ai/heygen/avatar4/digital-twin":
    FalHeygenAvatar4DigitalTwinRequestSchema,
  "fal-ai/heygen/avatar3/digital-twin":
    FalHeygenAvatar3DigitalTwinRequestSchema,
  "heygen/heygen-video/reference-to-video":
    FalHeygenHeygenVideoReferenceToVideoRequestSchema,
  "heygen/heygen-video/image-to-video":
    FalHeygenHeygenVideoImageToVideoRequestSchema,
  "heygen/heygen-video/text-to-video":
    FalHeygenHeygenVideoTextToVideoRequestSchema,
  "ideogram/vector/text-to-vector": FalIdeogramVectorTextToVectorRequestSchema,
  "ideogram/vector/image-to-vector":
    FalIdeogramVectorImageToVectorRequestSchema,
  "heygen/heygen-voice/turbo": FalHeygenHeygenVoiceTurboRequestSchema,
  "heygen/heygen-voice": FalHeygenHeygenVoiceRequestSchema,
  "meshy/v6-lite/retexture": FalMeshyV6LiteRetextureRequestSchema,
  "bytedance/seedance-2.5/draft/complete":
    FalBytedanceSeedance2p5DraftCompleteRequestSchema,
  "bytedance/seedance-2.5/us/draft/complete":
    FalBytedanceSeedance2p5UsDraftCompleteRequestSchema,
  "bytedance/seedance-2.5/us/reference-to-video":
    FalBytedanceSeedance2p5UsReferenceToVideoRequestSchema,
  "bytedance/seedance-2.5/us/image-to-video":
    FalBytedanceSeedance2p5UsImageToVideoRequestSchema,
  "bytedance/seedance-2.5/flash/image-to-video":
    FalBytedanceSeedance2p5FlashImageToVideoRequestSchema,
  "bytedance/seedance-2.5/flash/reference-to-video":
    FalBytedanceSeedance2p5FlashReferenceToVideoRequestSchema,
  "bytedance/seedance-2.5/flash/text-to-video":
    FalBytedanceSeedance2p5FlashTextToVideoRequestSchema,
  "bytedance/seedance-2.6/image-to-video":
    FalBytedanceSeedance2p6ImageToVideoRequestSchema,
  "bytedance/seedance-2.6/reference-to-video":
    FalBytedanceSeedance2p6ReferenceToVideoRequestSchema,
  "bytedance/seedance-2.6/text-to-video":
    FalBytedanceSeedance2p6TextToVideoRequestSchema,
  "bytedance/seedance-2.6/flash/image-to-video":
    FalBytedanceSeedance2p6FlashImageToVideoRequestSchema,
  "bytedance/seedance-2.6/flash/reference-to-video":
    FalBytedanceSeedance2p6FlashReferenceToVideoRequestSchema,
  "bytedance/seedance-2.6/flash/text-to-video":
    FalBytedanceSeedance2p6FlashTextToVideoRequestSchema,
  "bytedance/seedance-2.5/us/text-to-video":
    FalBytedanceSeedance2p5UsTextToVideoRequestSchema,
  "bytedance/seedance-2.0/us/reference-to-video":
    FalBytedanceSeedance2p0UsReferenceToVideoRequestSchema,
  "bytedance/seedance-2.0/us/image-to-video":
    FalBytedanceSeedance2p0UsImageToVideoRequestSchema,
  "bytedance/seedance-2.0/us/text-to-video":
    FalBytedanceSeedance2p0UsTextToVideoRequestSchema,
  "minimax/h3-max/styles/16bit-pixel":
    FalMinimaxH3MaxStylesSixteenBitPixelRequestSchema,
  "minimax/h3-max/styles/hand-drawn":
    FalMinimaxH3MaxStylesHandDrawnRequestSchema,
  "minimax/h3-max/styles/low-poly": FalMinimaxH3MaxStylesLowPolyRequestSchema,
  "minimax/h3-max/styles/retro-toon-70s":
    FalMinimaxH3MaxStylesRetroToon70sRequestSchema,
  "minimax/h3-max/styles/vhs": FalMinimaxH3MaxStylesVhsRequestSchema,
  "pixverse/music-video/vibemv": FalPixverseMusicVideoVibemvRequestSchema,
  "pixverse/v7/text-to-video": FalPixverseV7TextToVideoRequestSchema,
  "pixverse/v7/image-to-video": FalPixverseV7ImageToVideoRequestSchema,
  "pixverse/v7/reference-to-video": FalPixverseV7ReferenceToVideoRequestSchema,
  "pixelcut/looping-video": FalPixelcutLoopingVideoRequestSchema,
  "xai/grok-voice": FalXaiGrokVoiceRequestSchema,
  "fal-ai/flux-3-action/so101": FalFlux3ActionSo101RequestSchema,
  "openrouter/router/decisions": FalOpenrouterRouterDecisionsRequestSchema,
  "creatify/boreal": FalCreatifyBorealRequestSchema,
  "veed/clean-audio": FalVeedCleanAudioRequestSchema,
  "fal-ai/kling-video/o3/pro/reference-to-video":
    FalKlingVideoO3ProReferenceToVideoRequestSchema,
  "fal-ai/kling-video/o3/pro/video-to-video/reference":
    FalKlingVideoO3ProVideoToVideoReferenceRequestSchema,
  "fal-ai/kling-video/o3/pro/video-to-video/edit":
    FalKlingVideoO3ProVideoToVideoEditRequestSchema,
  "fal-ai/kling-video/o3/pro/image-to-video":
    FalKlingVideoO3ProImageToVideoRequestSchema,
  "fal-ai/kling-video/o3/pro/text-to-video":
    FalKlingVideoO3ProTextToVideoRequestSchema,
  "fal-ai/kling-video/o3/standard/image-to-video":
    FalKlingVideoO3StandardImageToVideoRequestSchema,
  "fal-ai/flux-2-flex": FalFlux2FlexRequestSchema,
  "fal-ai/kandinsky6-pro/image-to-video":
    FalKandinsky6ProImageToVideoRequestSchema,
  "fal-ai/kandinsky6-pro/text-to-video":
    FalKandinsky6ProTextToVideoRequestSchema,
  "fal-ai/kandinsky6-lite/image-to-video":
    FalKandinsky6LiteImageToVideoRequestSchema,
  "fal-ai/kandinsky6-lite/text-to-video":
    FalKandinsky6LiteTextToVideoRequestSchema,
  "fal-ai/kandinsky6-vsr/lite": FalKandinsky6VsrLiteRequestSchema,
  "fal-ai/kandinsky6-vsr": FalKandinsky6VsrRequestSchema,
  "minimax/h3-max/reframe-video": FalMinimaxH3MaxReframeVideoRequestSchema,
  "minimax/h3-max/relight": FalMinimaxH3MaxRelightRequestSchema,
  "fal-ai/vidu/q4/reference-to-video": FalViduQ4ReferenceToVideoRequestSchema,
  "fal-ai/vidu/q4/image-to-video": FalViduQ4ImageToVideoRequestSchema,
  "google/nano-banana-3": FalNanoBanana3TextToImageRequestSchema,
  "google/nano-banana-3/edit": FalNanoBanana3EditRequestSchema,
  "google/nano-banana-3/upsample": FalNanoBanana3UpsampleRequestSchema,
  "google/nano-banana-3/segment": FalNanoBanana3SegmentRequestSchema,
  "google/nano-banana-3/layer-decomposition":
    FalNanoBanana3LayerDecompositionRequestSchema,
  "google/nano-banana-3/svg-layering": FalNanoBanana3SvgLayeringRequestSchema,
  "google/nano-banana-3/dense-perception":
    FalNanoBanana3DensePerceptionRequestSchema,
  "google/nano-banana-3/video-to-image":
    FalNanoBanana3VideoToImageRequestSchema,
  "google/nano-banana-2.1/edit": FalNanoBanana2p1EditRequestSchema,
  "google/nano-banana-2.1": FalNanoBanana2p1TextToImageRequestSchema,
  "mureka/api/generate/podcast": FalMurekaApiGeneratePodcastRequestSchema,
  "mureka/api/generate/song": FalMurekaApiGenerateSongRequestSchema,
  "mureka/api/generate/instrumental":
    FalMurekaApiGenerateInstrumentalRequestSchema,
  "mureka/api/generate/lyrics": FalMurekaApiGenerateLyricsRequestSchema,
  "mirelo-ai/sfx2.0/video-to-video": FalMireloAiSfx2p0VideoToVideoRequestSchema,
  "mirelo-ai/sfx2.0/video-to-audio": FalMireloAiSfx2p0VideoToAudioRequestSchema,
  "mirelo-ai/sfx2.0/text-to-audio": FalMireloAiSfx2p0TextToAudioRequestSchema,
  "fal-ai/marigold-v2": FalMarigoldV2RequestSchema,
  "bria/guided-remove-background": FalBriaGuidedRemoveBackgroundRequestSchema,
  "bria/fibo-edit-1.5/expand": FalBriaFiboEdit1p5ExpandRequestSchema,
  "luma/agent/ray/v3.2/text-to-video":
    FalLumaAgentRayV3p2TextToVideoRequestSchema,
  "luma/agent/ray/v3.2/image-to-video":
    FalLumaAgentRayV3p2ImageToVideoRequestSchema,
  "luma/agent/ray/v3.2/video-to-video":
    FalLumaAgentRayV3p2VideoToVideoRequestSchema,
  "luma/agent/ray/v3.2/reframe": FalLumaAgentRayV3p2ReframeRequestSchema,
  "nvidia/cosmos-3-super/text-to-image":
    FalNvidiaCosmos3SuperTextToImageRequestSchema,
  "nvidia/cosmos-3-super/image-to-video":
    FalNvidiaCosmos3SuperImageToVideoRequestSchema,
  "microsoft/mai-image-2.5-pro/edit":
    FalMicrosoftMaiImage2p5ProEditRequestSchema,
  "microsoft/mai-image-2.5-pro": FalMicrosoftMaiImage2p5ProRequestSchema,
  "microsoft/mai-image-2.7/edit": FalMicrosoftMaiImage2p7EditRequestSchema,
  "microsoft/mai-image-2.7/flash/edit":
    FalMicrosoftMaiImage2p7FlashEditRequestSchema,
  "microsoft/mai-image-2.7/flash/text-to-image":
    FalMicrosoftMaiImage2p7FlashTextToImageRequestSchema,
  "microsoft/mai-image-2.7/text-to-image":
    FalMicrosoftMaiImage2p7TextToImageRequestSchema,
  "microsoft/mai-transcribe-2/speech-to-text":
    FalMicrosoftMaiTranscribe2SpeechToTextRequestSchema,
  "openai/gpt-image-2.5/flare/text-to-image":
    FalOpenaiGptImage2p5FlareTextToImageRequestSchema,
  "openai/gpt-image-2.5/flare/edit": FalOpenaiGptImage2p5FlareEditRequestSchema,
  "openai/gpt-image-2.5/sunburst/text-to-image":
    FalOpenaiGptImage2p5SunburstTextToImageRequestSchema,
  "openai/gpt-image-2.5/sunburst/edit":
    FalOpenaiGptImage2p5SunburstEditRequestSchema,
  "openai/gpt-image-2.6/sunburst/text-to-image":
    FalOpenaiGptImage2p6SunburstTextToImageRequestSchema,
  "openai/gpt-image-2.6/sunburst/edit":
    FalOpenaiGptImage2p6SunburstEditRequestSchema,
  "openai/gpt-image-2.6/flare/edit": FalOpenaiGptImage2p6FlareEditRequestSchema,
  "openai/gpt-image-2.6/flare/text-to-image":
    FalOpenaiGptImage2p6FlareTextToImageRequestSchema,
  "meta/muse-image/edit": FalMetaMuseImageEditRequestSchema,
  "krea/v3/edit": FalKreaV3EditRequestSchema,
  "krea/v3/text-to-image": FalKreaV3TextToImageRequestSchema,
  "meta/muse-image/text-to-image": FalMetaMuseImageTextToImageRequestSchema,
  "meta/muse-video-2/text-to-video": FalMetaMuseVideo2TextToVideoRequestSchema,
  "meta/muse-video-2/image-to-video":
    FalMetaMuseVideo2ImageToVideoRequestSchema,
  "meta/muse-video-2/reference-to-video":
    FalMetaMuseVideo2ReferenceToVideoRequestSchema,
  "meta/muse-video-2/video-to-video":
    FalMetaMuseVideo2VideoToVideoRequestSchema,
  "meta/muse-video-2/continue-video":
    FalMetaMuseVideo2ContinueVideoRequestSchema,
  "elevenlabs/music/v2.5": FalElevenlabsMusicV2p5RequestSchema,
  "bria/fibo-gen-1.5/text-to-image": FalBriaFiboGen1p5TextToImageRequestSchema,
  "bria/fibo-2/edit": FalBriaFibo2EditRequestSchema,
  "bria/fibo-2/generate": FalBriaFibo2GenerateRequestSchema,
  "bria/fibo-edit-1.5/edit": FalBriaFiboEdit1p5EditRequestSchema,
  "blackforestlabs/flux-3/edit-video":
    FalBlackforestlabsFlux3EditVideoRequestSchema,
  "alibaba/happy-horse/v1.1/text-to-video":
    FalAlibabaHappyHorseV1p1TextToVideoRequestSchema,
  "alibaba/happy-horse/v1.1/image-to-video":
    FalAlibabaHappyHorseV1p1ImageToVideoRequestSchema,
  "alibaba/happy-horse/v1.1/reference-to-video":
    FalAlibabaHappyHorseV1p1ReferenceToVideoRequestSchema,
  "alibaba/happy-horse/video-edit": FalAlibabaHappyHorseVideoEditRequestSchema,
  "alibaba/happy-horse/text-to-video":
    FalAlibabaHappyHorseTextToVideoRequestSchema,
  "alibaba/happy-horse/image-to-video":
    FalAlibabaHappyHorseImageToVideoRequestSchema,
  "alibaba/happy-horse/reference-to-video":
    FalAlibabaHappyHorseReferenceToVideoRequestSchema,
  "alibaba/qwen-audio-3-tts": FalAlibabaQwenAudio3TtsRequestSchema,
  "fal-ai/kling-video/v3/turbo/pro/image-to-video":
    FalKlingVideoV3TurboProImageToVideoRequestSchema,
  "fal-ai/kling-video/v3/turbo/pro/text-to-video":
    FalKlingVideoV3TurboProTextToVideoRequestSchema,
  "fal-ai/kling-video/v3/turbo/standard/image-to-video":
    FalKlingVideoV3TurboStandardImageToVideoRequestSchema,
  "fal-ai/kling-video/v3/turbo/standard/text-to-video":
    FalKlingVideoV3TurboStandardTextToVideoRequestSchema,
  "lightricks/ltx-2.5/audio-to-video/fast":
    FalLightricksLtx2p5AudioToVideoFastRequestSchema,
  "lightricks/ltx-2.5/audio-to-video/pro":
    FalLightricksLtx2p5AudioToVideoProRequestSchema,
  "lightricks/ltx-2.5/text-to-video/pro":
    FalLightricksLtx2p5TextToVideoProRequestSchema,
  "lightricks/ltx-2.5/text-to-video/fast":
    FalLightricksLtx2p5TextToVideoFastRequestSchema,
  "google/gemini-omni-flash/v1.1/text-to-video":
    FalGeminiOmniFlashV1p1TextToVideoRequestSchema,
  "google/gemini-omni-flash/v1.1/image-to-video":
    FalGeminiOmniFlashV1p1ImageToVideoRequestSchema,
  "google/gemini-omni-flash/v1.1/reference-to-video":
    FalGeminiOmniFlashV1p1ReferenceToVideoRequestSchema,
  "google/gemini-omni-flash/v1.1/edit": FalGeminiOmniFlashV1p1EditRequestSchema,
  "google/gemini-omni-flash/v1.2/edit": FalGeminiOmniFlashV1p2EditRequestSchema,
  "google/gemini-omni-flash/v1.2/reference-to-video":
    FalGeminiOmniFlashV1p2ReferenceToVideoRequestSchema,
  "google/gemini-omni-flash/v1.2/text-to-video":
    FalGeminiOmniFlashV1p2TextToVideoRequestSchema,
  "google/gemini-omni-flash/v1.2/image-to-video":
    FalGeminiOmniFlashV1p2ImageToVideoRequestSchema,
  "google/gemini-omni-flash/v1.2/extend":
    FalGeminiOmniFlashV1p2ExtendRequestSchema,
  "google/gemini-omni-flash/v1.2/upscale":
    FalGeminiOmniFlashV1p2UpscaleRequestSchema,
  "xai/grok-imagine-video/v1.5/image-to-video":
    FalXaiGrokImagineVideoV1p5ImageToVideoRequestSchema,
  "xai/grok-imagine-video/v1.5/text-to-video":
    FalXaiGrokImagineVideoV1p5TextToVideoRequestSchema,
  "minimax/h3-max-turbo/text-to-video":
    FalMinimaxH3MaxTurboTextToVideoRequestSchema,
  "minimax/h3-max-turbo/image-to-video":
    FalMinimaxH3MaxTurboImageToVideoRequestSchema,
  "minimax/h3-max-turbo/reference-to-video":
    FalMinimaxH3MaxTurboReferenceToVideoRequestSchema,
  "minimax/h3-max/lip-sync/image-to-video":
    FalMinimaxH3MaxLipSyncImageToVideoRequestSchema,
  "minimax/h3-max/3d-to-video": FalMinimaxH3MaxThreeDToVideoRequestSchema,
  "minimax/h3-max/reference-to-video":
    FalMinimaxH3MaxReferenceToVideoRequestSchema,
  "minimax/h3-max/camera-controls": FalMinimaxH3MaxCameraControlsRequestSchema,
  "minimax/h3-max/text-to-video": FalMinimaxH3MaxTextToVideoRequestSchema,
  "minimax/h3-max/image-to-video": FalMinimaxH3MaxImageToVideoRequestSchema,
  "minimax/h3-max/extend-video": FalMinimaxH3MaxExtendVideoRequestSchema,
  "bria/fibo-edit-1.5/product-holding":
    FalBriaFiboEdit1p5ProductHoldingRequestSchema,
  "bria/fibo-edit-1.5/virtual-try-on":
    FalBriaFiboEdit1p5VirtualTryOnRequestSchema,
  "google/lyria-3.5": FalGoogleLyria3p5RequestSchema,
  "meshy/v7.1/multi-image-to-3d": FalMeshyV7p1MultiImageTo3dRequestSchema,
  "meshy/v7.1/image-to-3d": FalMeshyV7p1ImageTo3dRequestSchema,
  "meshy/v7.1/text-to-3d": FalMeshyV7p1TextTo3dRequestSchema,
  "recraft/v4.1/flash/text-to-image":
    FalRecraftV4p1FlashTextToImageRequestSchema,
  "tripo3d/p2/image-to-3d": FalTripo3dP2ImageTo3dRequestSchema,
  "tripo3d/p2/text-to-3d": FalTripo3dP2TextTo3dRequestSchema,
  "bytedance/seedream/v5/flash/text-to-image":
    FalBytedanceSeedreamV5FlashTextToImageRequestSchema,
  "bytedance/seedream/v5/flash/edit":
    FalBytedanceSeedreamV5FlashEditRequestSchema,
  "bytedance/seedream/v5/flash/layerize":
    FalBytedanceSeedreamV5FlashLayerizeRequestSchema,
  "google/gemini-3.8-flash-lite-tts":
    FalGoogleGemini3p8FlashLiteTtsRequestSchema,
  "google/gemini-3.8-flash-tts": FalGoogleGemini3p8FlashTtsRequestSchema,
  "elevenlabs/tts/eleven-v4": FalElevenlabsTtsElevenV4RequestSchema,
  "elevenlabs/tts/eleven-v4-turbo": FalElevenlabsTtsElevenV4TurboRequestSchema,
  "minimax/h3-max/insert-video": FalMinimaxH3MaxInsertVideoRequestSchema,
  "ideogram/v4.5": FalIdeogramV4p5RequestSchema,
  "ideogram/v4.5/edit": FalIdeogramV4p5EditRequestSchema,
  "xai/grok-imagine-video/v1.5/lite/image-to-video":
    FalXaiGrokImagineVideoV1p5LiteImageToVideoRequestSchema,
  "blackforestlabs/flux-3/text-to-image": FalFlux3TextToImageRequestSchema,
  "blackforestlabs/flux-3.1/edit-image": FalFlux3p1EditImageRequestSchema,
  "blackforestlabs/flux-3.1/fast/edit-image":
    FalFlux3p1FastEditImageRequestSchema,
  "blackforestlabs/flux-3.1/fast/image-to-video":
    FalFlux3p1FastImageToVideoRequestSchema,
  "blackforestlabs/flux-3.1/fast/reference-to-video":
    FalFlux3p1FastReferenceToVideoRequestSchema,
  "blackforestlabs/flux-3.1/fast/text-to-image":
    FalFlux3p1FastTextToImageRequestSchema,
  "blackforestlabs/flux-3.1/fast/text-to-video":
    FalFlux3p1FastTextToVideoRequestSchema,
  "blackforestlabs/flux-3.1/image-to-video":
    FalFlux3p1ImageToVideoRequestSchema,
  "blackforestlabs/flux-3.1/reference-to-video":
    FalFlux3p1ReferenceToVideoRequestSchema,
  "blackforestlabs/flux-3.1/text-to-image": FalFlux3p1TextToImageRequestSchema,
  "blackforestlabs/flux-3.1/text-to-video": FalFlux3p1TextToVideoRequestSchema,
  "blackforestlabs/flux-3/klein/base/trainer":
    FalFlux3KleinTrainerRequestSchema,
  "blackforestlabs/flux-3/klein/base/trainer/edit":
    FalFlux3KleinTrainerRequestSchema,
  "blackforestlabs/flux-3/klein/base/edit-image/lora":
    FalFlux3KleinEditImageLoraRequestSchema,
  "blackforestlabs/flux-3/klein/edit-image/lora":
    FalFlux3KleinEditImageLoraRequestSchema,
  "blackforestlabs/flux-3/klein/base/text-to-image/lora":
    FalFlux3KleinTextToImageLoraRequestSchema,
  "blackforestlabs/flux-3/klein/text-to-image/lora":
    FalFlux3KleinTextToImageLoraRequestSchema,
  "blackforestlabs/flux-3/klein/text-to-image":
    FalFlux3KleinTextToImageRequestSchema,
  "blackforestlabs/flux-3/klein/edit-image":
    FalFlux3KleinEditImageRequestSchema,
  "blackforestlabs/flux-3/edit-image": FalFlux3EditImageRequestSchema,
  "minimax/h3-max/recast": FalMinimaxH3MaxRecastRequestSchema,
  "xai/grok-imagine-video/v1.5/lite/text-to-video":
    FalXaiGrokImagineVideoV1p5LiteTextToVideoRequestSchema,
  "minimax/h3-max-turbo/extend-video":
    FalMinimaxH3MaxTurboExtendVideoRequestSchema,
  "alibaba/qwen-image-3/text-to-image":
    FalAlibabaQwenImage3TextToImageRequestSchema,
  "blackforestlabs/flux-3/extend-video": FalFlux3ExtendVideoRequestSchema,
  "blackforestlabs/flux-3/first-last-frame-to-video":
    FalFlux3FirstLastFrameToVideoRequestSchema,
  "blackforestlabs/flux-3/image-to-video": FalFlux3ImageToVideoRequestSchema,
  "blackforestlabs/flux-3/image-to-video/draft":
    FalFlux3ImageToVideoDraftRequestSchema,
  "blackforestlabs/flux-3/extend-video/draft":
    FalFlux3ExtendVideoDraftRequestSchema,
  "blackforestlabs/flux-3/first-last-frame-to-video/draft":
    FalFlux3FirstLastFrameToVideoDraftRequestSchema,
  "blackforestlabs/flux-3/keyframes-to-video/draft":
    FalFlux3KeyframesToVideoDraftRequestSchema,
  "blackforestlabs/flux-3/keyframes-to-video":
    FalFlux3KeyframesToVideoRequestSchema,
  "blackforestlabs/flux-3/text-to-video": FalFlux3TextToVideoRequestSchema,
  "blackforestlabs/flux-3/text-to-video/draft":
    FalFlux3TextToVideoDraftRequestSchema,
  "blackforestlabs/flux-3/draft-enhance": FalFlux3DraftEnhanceRequestSchema,
  "blackforestlabs/flux-3-max/image-to-video":
    FalFlux3MaxImageToVideoRequestSchema,
  "blackforestlabs/flux-3-max/keyframes-to-video":
    FalFlux3MaxKeyframesToVideoRequestSchema,
  "blackforestlabs/flux-3-max/text-to-video":
    FalFlux3MaxTextToVideoRequestSchema,
  "blackforestlabs/flux-video-upscale": FalFluxVideoUpscaleRequestSchema,
  "bytedance/seedance-2.0/image-to-video":
    FalSeedance2p0ImageToVideoRequestSchema,
  "bytedance/seedance-2.0/text-to-video":
    FalSeedance2p0TextToVideoRequestSchema,
  "bytedance/seedance-2.0/fast/image-to-video":
    FalSeedance2p0FastImageToVideoRequestSchema,
  "bytedance/seedance-2.0/fast/text-to-video":
    FalSeedance2p0FastTextToVideoRequestSchema,
  "bytedance/seedance-2.0/mini/image-to-video":
    FalSeedance2p0MiniImageToVideoRequestSchema,
  "bytedance/seedance-2.0/mini/reference-to-video":
    FalSeedance2p0MiniReferenceToVideoRequestSchema,
  "bytedance/seedance-2.0/mini/text-to-video":
    FalSeedance2p0MiniTextToVideoRequestSchema,
  "bytedance/seedance-2.0/reference-to-video":
    FalSeedance2p0ReferenceToVideoRequestSchema,
  "bytedance/seedance-2.0/fast/reference-to-video":
    FalSeedance2p0FastReferenceToVideoRequestSchema,
  "bytedance/seedance-2.5/text-to-video":
    FalSeedance2p5TextToVideoRequestSchema,
  "bytedance/seedance-2.5/image-to-video":
    FalSeedance2p5ImageToVideoRequestSchema,
  "bytedance/seedance-2.5/reference-to-video":
    FalSeedance2p5ReferenceToVideoRequestSchema,
  "lightricks/ltx-2.5/image-to-video/pro":
    FalLtx2p5ImageToVideoProRequestSchema,
  "lightricks/ltx-2.5/image-to-video/fast":
    FalLtx2p5ImageToVideoFastRequestSchema,
  "fal-ai/nano-banana-pro/edit": FalNanoBananaProEditRequestSchema,
  "fal-ai/nano-banana-pro": FalNanoBananaProTextToImageRequestSchema,
  "fal-ai/nano-banana": FalNanoBananaTextToImageRequestSchema,
  "fal-ai/nano-banana/edit": FalNanoBananaEditRequestSchema,
  "fal-ai/nano-banana-2": FalNanoBanana2TextToImageRequestSchema,
  "fal-ai/nano-banana-2/edit": FalNanoBanana2EditRequestSchema,
  "google/nano-banana-2-lite": FalNanoBanana2LiteTextToImageRequestSchema,
  "google/nano-banana-lite/edit": FalNanoBanana2LiteEditRequestSchema,
  "google/virtual-try-on": FalVirtualTryOnRequestSchema,
  "topaz/upscale/image/precision": FalTopazUpscaleImagePrecisionRequestSchema,
  "topaz/upscale/video/precision": FalTopazUpscaleVideoPrecisionRequestSchema,
  "meshy/v7/image-to-3d": FalMeshyV7ImageTo3dRequestSchema,
  "google/gemini-omni-flash": FalGeminiOmniFlashRequestSchema,
  "google/gemini-omni-flash/edit": FalGeminiOmniFlashEditRequestSchema,
  "google/gemini-omni-flash/image-to-video":
    FalGeminiOmniFlashImageToVideoRequestSchema,
  "google/gemini-omni-flash/reference-to-video":
    FalGeminiOmniFlashReferenceToVideoRequestSchema,
  "fal-ai/bytedance/seedream/v5/lite/edit": FalSeedreamV5LiteEditRequestSchema,
  "fal-ai/bytedance/seedream/v5/lite/text-to-image":
    FalSeedreamV5LiteTextToImageRequestSchema,
  "bytedance/seedream/v5/pro/layerize": FalSeedreamV5ProLayerizeRequestSchema,
  "bytedance/seedream/v5/pro/text-to-image":
    FalSeedreamV5ProTextToImageRequestSchema,
  "bytedance/seedream/v5/pro/edit": FalSeedreamV5ProEditRequestSchema,
  "bytedance/seedream/v5.5/edit": FalSeedreamV55EditRequestSchema,
  "bytedance/seedream/v5.5/layerize": FalSeedreamV55LayerizeRequestSchema,
  "bytedance/seedream/v5.5/text-to-image":
    FalSeedreamV55TextToImageRequestSchema,
  "fal-ai/bytedance/seed-speech/tts/v2": FalSeedSpeechTtsV2RequestSchema,
  "minimax/music-3": FalMinimaxMusic3RequestSchema,
  "fal-ai/elevenlabs/speech-to-text/scribe-v2":
    FalElevenlabsSpeechToTextScribeV2RequestSchema,
  "alibaba/qwen-image-3/edit": FalAlibabaQwenImage3EditRequestSchema,
  "alibaba/wan-3.0/text-to-video": FalWan3p0TextToVideoRequestSchema,
  "alibaba/wan-3.0/image-to-video": FalWan3p0ImageToVideoRequestSchema,
  "alibaba/wan-3.0/reference-to-video": FalWan3p0ReferenceToVideoRequestSchema,
  "alibaba/wan-3.0-prime/text-to-video": FalWan3p0TextToVideoRequestSchema,
  "alibaba/wan-3.0-prime/image-to-video": FalWan3p0ImageToVideoRequestSchema,
  "alibaba/wan-3.0-prime/reference-to-video":
    FalWan3p0ReferenceToVideoRequestSchema,
  "minimax/h3/text-to-video": FalMinimaxH3TextToVideoRequestSchema,
  "minimax/h3/text-to-video/lora": FalMinimaxH3TextToVideoLoraRequestSchema,
  "minimax/h3/image-to-video": FalMinimaxH3ImageToVideoRequestSchema,
  "minimax/h3/image-to-video/lora": FalMinimaxH3ImageToVideoLoraRequestSchema,
  "minimax/h3/reference-to-video": FalMinimaxH3ReferenceToVideoRequestSchema,
  "minimax/h3/reference-to-video/lora":
    FalMinimaxH3ReferenceToVideoLoraRequestSchema,
  "minimax/h3/t2v/trainer": FalMinimaxH3T2vTrainerRequestSchema,
  "minimax/h3/i2v/trainer": FalMinimaxH3I2vTrainerRequestSchema,
  "minimax/h3/flf2v/trainer": FalMinimaxH3Flf2vTrainerRequestSchema,
  "minimax/h3/ref2va/trainer": FalMinimaxH3Ref2vaTrainerRequestSchema,
  "fal-ai/wan/v2.7/text-to-image": FalWanV2p7TextToImageRequestSchema,
  "fal-ai/wan/v2.7/edit": FalWanV2p7EditRequestSchema,
  "fal-ai/wan/v2.7/pro/text-to-image": FalWanV2p7TextToImageRequestSchema,
  "fal-ai/wan/v2.7/pro/edit": FalWanV2p7EditRequestSchema,
  "fal-ai/wan/v2.7/text-to-video": FalWanV2p7TextToVideoRequestSchema,
  "fal-ai/wan/v2.7/image-to-video": FalWanV2p7ImageToVideoRequestSchema,
  "fal-ai/wan/v2.7/reference-to-video": FalWanV2p7ReferenceToVideoRequestSchema,
  "fal-ai/wan/v2.7/edit-video": FalWanV2p7EditVideoRequestSchema,
  "xai/grok-imagine-image/edit": FalXaiGrokImagineImageEditRequestSchema,
  "fal-ai/hunyuan-image/v3/instruct/edit":
    FalHunyuanImageV3InstructEditRequestSchema,
  "fal-ai/kling-video/v3/pro/image-to-video":
    FalKlingVideoV3ProImageToVideoRequestSchema,
  "fal-ai/kling-video/v3/pro/text-to-video":
    FalKlingVideoV3ProTextToVideoRequestSchema,
  "fal-ai/kling-video/v3/standard/image-to-video":
    FalKlingVideoV3StandardImageToVideoRequestSchema,
  "fal-ai/kling-video/v3/standard/text-to-video":
    FalKlingVideoV3StandardTextToVideoRequestSchema,
  "fal-ai/kling-video/o3/4k/image-to-video":
    FalKlingVideoO3p4kImageToVideoRequestSchema,
  "fal-ai/kling-video/o3/4k/reference-to-video":
    FalKlingVideoO3p4kReferenceToVideoRequestSchema,
  "fal-ai/kling-video/o3/4k/text-to-video":
    FalKlingVideoO3p4kTextToVideoRequestSchema,
  "fal-ai/veo3.1": FalVeo3p1TextToVideoRequestSchema,
  "fal-ai/veo3.1/image-to-video": FalVeo3p1ImageToVideoRequestSchema,
  "xai/grok-imagine-video/image-to-video":
    FalXaiGrokImagineVideoImageToVideoRequestSchema,
  "xai/grok-imagine-video/reference-to-video":
    FalXaiGrokImagineVideoReferenceToVideoRequestSchema,
  "xai/grok-imagine-video/v1.5/reference-to-video":
    FalXaiGrokImagineVideoV1p5ReferenceToVideoRequestSchema,
  "xai/grok-imagine-video/extend-video":
    FalXaiGrokImagineVideoExtendVideoRequestSchema,
  "xai/grok-imagine-video/edit-video":
    FalXaiGrokImagineVideoEditVideoRequestSchema,
  "xai/grok-imagine-image": FalXaiGrokImagineImageRequestSchema,
  "xai/grok-imagine-image/v2.0/edit":
    FalXaiGrokImagineImageV2p0EditRequestSchema,
  "xai/grok-imagine-image/v2.0/text-to-image":
    FalXaiGrokImagineImageV2p0TextToImageRequestSchema,
  "fal-ai/qwen-image-edit": FalQwenImageEditRequestSchema,
  "fal-ai/gpt-image-1.5/edit": FalGptImage1p5EditRequestSchema,
  "fal-ai/gpt-image-1.5": FalGptImage1p5RequestSchema,
  "fal-ai/qwen-image": FalQwenImageRequestSchema,
} as const;

export type FalEndpointId = keyof typeof FAL_ENDPOINT_REQUEST_SCHEMAS;

export type FalEndpointInputMap = {
  [K in FalEndpointId]: z.input<(typeof FAL_ENDPOINT_REQUEST_SCHEMAS)[K]>;
};

export type FalQueueSubmitRequest<Id extends string = string> = Omit<
  FalQueueSubmitParams,
  "endpoint_id" | "input"
> & {
  endpoint_id: Id;
  input: Id extends FalEndpointId
    ? FalEndpointInputMap[Id]
    : Record<string, unknown>;
};
