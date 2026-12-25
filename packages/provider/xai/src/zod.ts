import { z } from "zod";

export const XAI_GROK_IMAGINE_VIDEO = "grok-imagine-video";
export const XAI_GROK_IMAGINE_VIDEO_1_5 = "grok-imagine-video-1.5";
export const XAI_GROK_IMAGINE_VIDEO_1_5_PREVIEW = `${XAI_GROK_IMAGINE_VIDEO_1_5}-preview`;
export const XAI_GROK_IMAGINE_VIDEO_1_5_PREFIX = XAI_GROK_IMAGINE_VIDEO_1_5;
export const XAI_GROK_IMAGINE_VIDEO_1_5_LITE = `${XAI_GROK_IMAGINE_VIDEO_1_5}-lite`;
export const XAI_GROK_VOICE_TRANSCRIBE_2_0 = "grok-voice-transcribe-2.0";
/**
 * @deprecated xAI retired `grok-imagine-image-quality` on 2026-11-02. The
 * slug still resolves: `grok-imagine-image-2.0` serves it with
 * `quality: "low"` and bills it at the 2.0 low rate. Name
 * `grok-imagine-image-2.0` and pass `quality` instead
 * (https://docs.x.ai/developers/migration/imagine-image-quality-nov-2).
 */
export const XAI_GROK_IMAGINE_IMAGE_QUALITY = "grok-imagine-image-quality";

// grok-imagine-video-1.5-lite and its dated snapshots. The lite model page
// lists text and image to video only
// (https://docs.x.ai/developers/models/grok-imagine-video-1.5-lite), so it
// takes no reference images or voices.
export function isXaiGrokImagineVideo15LiteModel(model: string): boolean {
  return (
    model === XAI_GROK_IMAGINE_VIDEO_1_5_LITE ||
    model.startsWith(`${XAI_GROK_IMAGINE_VIDEO_1_5_LITE}-`)
  );
}

// grok-imagine-video-1.5 with its aliases and dated snapshots, such as
// grok-imagine-video-1.5-preview and grok-imagine-video-1.5-2026-05-30.
// grok-imagine-video-1.5-lite shares the prefix but is its own model, so it
// and its snapshots are outside the family.
export function isXaiGrokImagineVideo15Model(model: string): boolean {
  if (isXaiGrokImagineVideo15LiteModel(model)) return false;
  return (
    model === XAI_GROK_IMAGINE_VIDEO_1_5 ||
    model.startsWith(`${XAI_GROK_IMAGINE_VIDEO_1_5}-`)
  );
}

// The classic grok-imagine-video and its dated snapshots, such as
// grok-imagine-video-2026-01-01. It never matches 1.5, 1.5-lite or another
// version.
export function isXaiGrokImagineVideoLegacyModel(model: string): boolean {
  return (
    model === XAI_GROK_IMAGINE_VIDEO ||
    /^grok-imagine-video-\d{4}-\d{2}-\d{2}$/.test(model)
  );
}

// ---------------------------------------------------------------------------
// Sub-schemas (composable building blocks)
// ---------------------------------------------------------------------------

export const XaiMessageSchema = z.object({
  role: z.enum(["user", "assistant", "system"]),
  content: z.string(),
});

export const XaiToolFunctionSchema = z.object({
  name: z.string(),
  description: z.string().optional(),
  parameters: z.record(z.string(), z.unknown()).optional(),
});

export const XaiToolSchema = z.object({
  type: z.literal("function"),
  function: XaiToolFunctionSchema,
});

export const XaiImageReferenceSchema = z
  .object({
    url: z.string().min(1).optional(),
    image_url: z.string().min(1).optional(),
    file_id: z.string().min(1).optional(),
    type: z.enum(["image_url"]).optional(),
  })
  .refine(
    (value) =>
      value.url !== undefined ||
      value.image_url !== undefined ||
      value.file_id !== undefined,
    {
      message: "Either url, image_url, or file_id is required",
    }
  );

export const XaiVideoReferenceSchema = z
  .object({
    url: z.string().min(1).optional(),
    file_id: z.string().min(1).optional(),
  })
  .refine((value) => value.url !== undefined || value.file_id !== undefined, {
    message: "Either url or file_id is required",
  });

export const XaiVideoReferenceInputSchema = z.union([
  z.string().min(1),
  XaiVideoReferenceSchema,
]);

const XAI_VIDEO_REFERENCE_AUDIO_VOICE_ID_MESSAGE =
  "voice_id must not be empty or whitespace-only";

export const XaiVideoReferenceAudioSchema = z.object({
  voice_id: z
    .string()
    .min(1, XAI_VIDEO_REFERENCE_AUDIO_VOICE_ID_MESSAGE)
    .refine(
      (value) => value.length === 0 || value.trim().length > 0,
      XAI_VIDEO_REFERENCE_AUDIO_VOICE_ID_MESSAGE
    ),
});

// xAI's reference-to-video doc (read 2026-11-01)
// https://docs.x.ai/developers/model-capabilities/video/reference-to-video
// allows "Up to **14** per request on `grok-imagine-video-1.5`; up to **7** on
// `grok-imagine-video`" reference images and up to 3 preset voices. Keyframes:
// "At most 4 keyframes per request", each `timestamp_s` "greater than 0 and
// less than `duration`", and "Anchors snap to a 1/3-second grid. Two
// keyframes that round to the same slot are rejected." The REST reference
// (docs.x.ai/developers/rest-api-reference/inference/videos) gives duration
// "Range: [1, 15]. Default: 8." Legacy reference-to-video keeps its 10-second
// cap; the 1.5 family supports the normal 15 seconds.
export const XAI_VIDEO_REFERENCE_IMAGE_MAX = 14;
export const XAI_VIDEO_LEGACY_REFERENCE_IMAGE_MAX = 7;
export const XAI_VIDEO_REFERENCE_AUDIO_MAX = 3;
export const XAI_VIDEO_REFERENCE_DURATION_MAX = 15;
export const XAI_VIDEO_LEGACY_REFERENCE_DURATION_MAX = 10;
export const XAI_VIDEO_KEYFRAME_MAX = 4;
export const XAI_VIDEO_DEFAULT_DURATION = 8;
export const XAI_VIDEO_KEYFRAME_SLOTS_PER_SECOND = 3;

export const XaiVideoKeyframeSchema = z.object({
  image: XaiVideoReferenceSchema,
  timestamp_s: z.number().positive(),
});

const XaiImagineStoragePublicUrlOptionsSchema = z.object({
  expires_after: z.number().int().min(3600).max(2592000).optional(),
});

export const XaiFileUploadRequestSchema = z.object({
  file: z.instanceof(Blob),
  filename: z.string().min(1),
  purpose: z.string().min(1).optional(),
});

export const XaiFilePublicUrlRequestSchema = z.object({
  expires_after: z.number().int().min(3600).max(2592000).optional(),
});

export const XaiImagineStorageOptionsSchema = z.object({
  filename: z.string().min(1),
  expires_after: z.number().int().min(3600).max(2592000).optional(),
  public_url: z
    .union([z.boolean(), XaiImagineStoragePublicUrlOptionsSchema])
    .optional(),
});

export const XaiChunkConfigurationSchema = z.object({
  chars_configuration: z
    .object({
      max_chunk_size_chars: z.number().int().positive(),
      chunk_overlap_chars: z.number().int(),
    })
    .optional(),
  tokens_configuration: z
    .object({
      max_chunk_size_tokens: z.number().int().positive(),
      chunk_overlap_tokens: z.number().int(),
      encoding_name: z.string().optional(),
    })
    .optional(),
  markdown_tokens_configuration: z
    .object({
      max_chunk_size_tokens: z.number().int().positive(),
      chunk_overlap_tokens: z.number().int(),
      encoding_name: z.string().optional(),
    })
    .optional(),
  markdown_chars_configuration: z
    .object({
      max_chunk_size_chars: z.number().int().positive(),
      chunk_overlap_chars: z.number().int(),
    })
    .optional(),
  code_tokens_configuration: z
    .object({
      max_chunk_size_tokens: z.number().int().positive(),
      chunk_overlap_tokens: z.number().int(),
      encoding_name: z.string().optional(),
    })
    .optional(),
  code_chars_configuration: z
    .object({
      max_chunk_size_chars: z.number().int().positive(),
      chunk_overlap_chars: z.number().int(),
    })
    .optional(),
  table_configuration: z
    .object({
      max_chunk_size_tokens: z.number().int().positive(),
      encoding_name: z.string().optional(),
    })
    .optional(),
  bytes_configuration: z
    .object({
      max_chunk_size_bytes: z.number().int().positive(),
      chunk_overlap_bytes: z.number().int(),
    })
    .optional(),
  strip_whitespace: z.boolean().optional(),
  inject_name_into_chunks: z.boolean().optional(),
});

export const XaiFieldDefinitionSchema = z.object({
  key: z.string().min(1),
  required: z.boolean().optional(),
  unique: z.boolean().optional(),
  inject_into_chunk: z.boolean().optional(),
  description: z.string().optional(),
});

// ---------------------------------------------------------------------------
// Chat completions
// ---------------------------------------------------------------------------

export const XaiChatRequestSchema = z
  .object({
    model: z.string().optional(),
    messages: z.array(XaiMessageSchema),
    temperature: z.number().min(0).max(2).optional(),
    max_tokens: z.number().int().positive().optional(),
    tools: z.array(XaiToolSchema).optional(),
    tool_choice: z
      .union([
        z.enum(["auto", "none"]),
        z.object({
          type: z.literal("function"),
          function: z.object({ name: z.string() }),
        }),
      ])
      .optional(),
    deferred: z.boolean().optional(),
  })
  // xAI answers an empty list with 400 "Bad data: Messages cannot be empty"
  // (tests/failures/xai/chat-completions-empty-messages.har).
  .refine((v) => v.messages.length > 0, {
    message: "messages cannot be empty",
    path: ["messages"],
  });

// ---------------------------------------------------------------------------
// Images
// ---------------------------------------------------------------------------

// The image aspect ratios and resolutions xAI's request parser accepts (free
// 422 probes, 2026-10-31). 21:9, 5:2 and 1.5k arrived with
// grok-imagine-image-2.0.
const XaiImageAspectRatioSchema = z.enum([
  "1:1",
  "16:9",
  "9:16",
  "4:3",
  "3:4",
  "3:2",
  "2:3",
  "2:1",
  "1:2",
  "19.5:9",
  "9:19.5",
  "20:9",
  "9:20",
  "21:9",
  "5:2",
  "auto",
]);

const XaiImageResolutionSchema = z.enum(["1k", "2k", "1.5k"]);

// docs.x.ai lists low, medium and auto
// (/developers/model-capabilities/images/generation#quality). The request
// parser also takes "high", which the docs do not list, so it stays out.
const XaiImageQualitySchema = z
  .enum(["low", "medium", "auto"])
  .describe(
    "grok-imagine-image-2.0 only. auto, the default, serves low for generation and medium for editing; the image is billed at the quality served."
  );

export const XaiImageGenerateRequestSchema = z.object({
  prompt: z.string().min(1),
  model: z.string().optional(),
  n: z.number().int().min(1).max(10).optional(),
  response_format: z.enum(["url", "b64_json"]).optional(),
  deferred: z
    .boolean()
    .nullable()
    .optional()
    .describe(
      'If set, the request returns immediately with a request_id and the image is generated in the background. Poll GET /v1/images/{request_id} for the result. Only response_format: "url" is supported in this mode.'
    ),
  aspect_ratio: XaiImageAspectRatioSchema.optional(),
  resolution: XaiImageResolutionSchema.optional(),
  quality: XaiImageQualitySchema.optional(),
  storage_options: XaiImagineStorageOptionsSchema.optional(),
  user: z.string().optional(),
});

export const XaiImageEditRequestSchema = z
  .object({
    prompt: z.string().min(1),
    model: z.string().optional(),
    image: XaiImageReferenceSchema.optional(),
    image_file_id: z.string().min(1).optional(),
    // Up to five sources with grok-imagine-image-2.0; earlier models take
    // three (docs.x.ai multi-image editing and the 2026-11-02 migration note).
    images: z.array(XaiImageReferenceSchema).min(1).max(5).optional(),
    image_file_ids: z.array(z.string().min(1)).min(1).max(5).optional(),
    n: z.number().int().min(1).max(10).optional(),
    response_format: z.enum(["url", "b64_json"]).optional(),
    aspect_ratio: XaiImageAspectRatioSchema.optional(),
    resolution: XaiImageResolutionSchema.optional(),
    quality: XaiImageQualitySchema.optional(),
    storage_options: XaiImagineStorageOptionsSchema.optional(),
    user: z.string().optional(),
  })
  .refine(
    (value) =>
      value.image !== undefined ||
      value.image_file_id !== undefined ||
      value.images !== undefined ||
      value.image_file_ids !== undefined,
    {
      message:
        "Either image, image_file_id, images, or image_file_ids is required",
    }
  );

// ---------------------------------------------------------------------------
// Videos
// ---------------------------------------------------------------------------

// The REST reference (docs.x.ai/developers/rest-api-reference/inference/videos)
// and the video overview list these nine ratios for grok-imagine-video-1.5,
// 1.5-lite and grok-imagine-video, and xAI's request parser lists the same
// nine (free 422 probe, 2026-11-01).
const XaiVideoAspectRatioSchema = z.enum([
  "1:1",
  "16:9",
  "9:16",
  "4:3",
  "3:4",
  "3:2",
  "2:3",
  "21:9",
  "5:2",
]);

// xAI's request parser takes 480p, 720p and 1080p (free 422 probe,
// 2026-10-31). 1080p is for grok-imagine-video-1.5 (text and image to video)
// and 1.5-lite; grok-imagine-video and reference-to-video go up to 720p
// (docs.x.ai/developers/model-capabilities/video/generation). The server
// applies the per-model limits.
const XaiVideoResolutionSchema = z
  .enum(["480p", "720p", "1080p"])
  .describe(
    "480p (the default), 720p or 1080p. 1080p: grok-imagine-video-1.5 text and image to video, and grok-imagine-video-1.5-lite; grok-imagine-video and reference-to-video go up to 720p."
  );

// Keep finite literal unions so exported request types and request schemas
// show the supported second values, not an unbounded number.
const XaiVideoGenerateDurationSchema = z.union([
  z.literal(1),
  z.literal(2),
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
]);

const XaiVideoExtendDurationSchema = z.union([
  z.literal(2),
  z.literal(3),
  z.literal(4),
  z.literal(5),
  z.literal(6),
  z.literal(7),
  z.literal(8),
  z.literal(9),
  z.literal(10),
]);

// Mode-selector groups for a video generation request. Both the schema
// refinement on XaiVideoGenerateRequestSchema and the pre-transport guard in
// xai.ts compute the groups and messages through these shared helpers so the
// two enforcement layers can never disagree.
export interface XaiVideoModeGroupsCandidate {
  image?: unknown;
  image_file_id?: unknown;
  last_frame?: unknown;
  last_frame_file_id?: unknown;
  keyframes?: readonly unknown[];
  video?: unknown;
  video_file_id?: unknown;
  reference_images?: readonly unknown[];
  reference_image_file_ids?: readonly unknown[];
  reference_audios?: readonly unknown[];
}

export interface XaiVideoModeGroups {
  reference: boolean;
  imageToVideo: boolean;
  lastFrame: boolean;
  keyframes: boolean;
  videoEdit: boolean;
}

export function computeXaiVideoModeGroups(
  candidate: XaiVideoModeGroupsCandidate
): XaiVideoModeGroups {
  return {
    // An empty array on either reference spelling does NOT activate
    // reference mode, and an empty keyframes array pins nothing.
    reference:
      (candidate.reference_images?.length ?? 0) > 0 ||
      (candidate.reference_image_file_ids?.length ?? 0) > 0 ||
      (candidate.reference_audios?.length ?? 0) > 0,
    imageToVideo:
      candidate.image !== undefined || candidate.image_file_id !== undefined,
    lastFrame:
      candidate.last_frame !== undefined ||
      candidate.last_frame_file_id !== undefined,
    keyframes: (candidate.keyframes?.length ?? 0) > 0,
    videoEdit:
      candidate.video !== undefined || candidate.video_file_id !== undefined,
  };
}

// Video editing leads, so a conflict with it names video editing first.
const XAI_VIDEO_MODE_GROUP_LABELS: Record<keyof XaiVideoModeGroups, string> = {
  videoEdit: "video editing (video/video_file_id)",
  reference:
    "reference (reference_images/reference_image_file_ids/reference_audios)",
  imageToVideo: "image-to-video (image/image_file_id)",
  lastFrame: "last frame (last_frame/last_frame_file_id)",
  keyframes: "keyframes (keyframes)",
};

// Names only the mode groups actually active; call with >= 2 active groups.
export function buildXaiVideoModeExclusivityMessage(
  groups: XaiVideoModeGroups
): string {
  const active = (
    Object.keys(XAI_VIDEO_MODE_GROUP_LABELS) as (keyof XaiVideoModeGroups)[]
  )
    .filter((key) => groups[key])
    .map((key) => XAI_VIDEO_MODE_GROUP_LABELS[key]);
  const [first, ...rest] = active;
  return (
    `Only one video mode can be active per request: ${first} cannot be ` +
    `combined with ${rest.join(" or ")}`
  );
}

export type XaiVideoReferenceIssueKind =
  | "mode"
  | "image-count"
  | "legacy-image-count"
  | "audio-count"
  | "voice-id"
  | "audio-model"
  | "image-model"
  | "frame-model"
  | "keyframe-count"
  | "keyframe-time"
  | "keyframe-window"
  | "keyframe-slot"
  | "duration"
  | "prompt";

export interface XaiVideoReferenceIssue {
  kind: XaiVideoReferenceIssueKind;
  path: readonly PropertyKey[];
  message: string;
}

export interface XaiVideoReferenceValidationCandidate extends XaiVideoModeGroupsCandidate {
  model?: unknown;
  duration?: unknown;
  prompt?: unknown;
}

const XAI_VIDEO_REFERENCE_IMAGE_COUNT_MESSAGE = `reference images must contain at most ${XAI_VIDEO_REFERENCE_IMAGE_MAX} items`;
const XAI_VIDEO_REFERENCE_IMAGE_FILE_ID_COUNT_MESSAGE = `reference_image_file_ids must contain at most ${XAI_VIDEO_REFERENCE_IMAGE_MAX} items`;
const XAI_VIDEO_REFERENCE_AUDIO_COUNT_MESSAGE = `reference_audios must contain at most ${XAI_VIDEO_REFERENCE_AUDIO_MAX} items`;
const XAI_VIDEO_REFERENCE_IMAGE_MODEL_MESSAGE =
  "reference images are not supported on grok-imagine-video-1.5-lite, which takes text and image to video only";
const XAI_VIDEO_REFERENCE_AUDIO_MODEL_MESSAGE =
  "reference_audios requires the grok-imagine-video-1.5 model family";
const XAI_VIDEO_REFERENCE_DURATION_MESSAGE =
  "duration must be at most 10 seconds for legacy reference-to-video";
const XAI_VIDEO_KEYFRAME_COUNT_MESSAGE = `keyframes must contain at most ${XAI_VIDEO_KEYFRAME_MAX} items`;
const XAI_VIDEO_KEYFRAME_TIME_MESSAGE =
  "timestamp_s must be a number greater than 0";
const XAI_VIDEO_PROMPT_MESSAGE =
  "prompt is required unless the request pins a frame (image, image_file_id, last_frame, last_frame_file_id or keyframes)";
const XAI_VIDEO_INACTIVE_GROUPS: XaiVideoModeGroups = {
  reference: false,
  imageToVideo: false,
  lastFrame: false,
  keyframes: false,
  videoEdit: false,
};

export function collectXaiVideoReferenceIssues(
  candidate: XaiVideoReferenceValidationCandidate
): XaiVideoReferenceIssue[] {
  const issues: XaiVideoReferenceIssue[] = [];
  const groups = computeXaiVideoModeGroups(candidate);
  const model =
    typeof candidate.model === "string" ? candidate.model : undefined;
  // Pinned frames and image plus references are reference-to-video on the
  // 1.5 family; a model-less request is sent as 1.5.
  const frameModel = model === undefined || isXaiGrokImagineVideo15Model(model);
  const legacyModel =
    model !== undefined && isXaiGrokImagineVideoLegacyModel(model);

  // A source video excludes every other group on every model. Elsewhere only
  // a named model outside the 1.5 family keeps the one-mode rule, for image
  // plus references.
  if (
    groups.videoEdit &&
    (groups.reference ||
      groups.imageToVideo ||
      groups.lastFrame ||
      groups.keyframes)
  ) {
    issues.push({
      kind: "mode",
      path: [],
      message: buildXaiVideoModeExclusivityMessage(groups),
    });
  } else if (!frameModel && groups.imageToVideo && groups.reference) {
    issues.push({
      kind: "mode",
      path: [],
      message: buildXaiVideoModeExclusivityMessage({
        ...XAI_VIDEO_INACTIVE_GROUPS,
        reference: true,
        imageToVideo: true,
      }),
    });
  }

  for (const [field, message] of [
    ["reference_images", XAI_VIDEO_REFERENCE_IMAGE_COUNT_MESSAGE],
    [
      "reference_image_file_ids",
      XAI_VIDEO_REFERENCE_IMAGE_FILE_ID_COUNT_MESSAGE,
    ],
  ] as const) {
    const count = candidate[field]?.length ?? 0;
    if (legacyModel && count > XAI_VIDEO_LEGACY_REFERENCE_IMAGE_MAX) {
      issues.push({
        kind: "legacy-image-count",
        path: [field],
        message: `${field} must contain at most ${XAI_VIDEO_LEGACY_REFERENCE_IMAGE_MAX} items on grok-imagine-video`,
      });
    } else if (count > XAI_VIDEO_REFERENCE_IMAGE_MAX) {
      issues.push({ kind: "image-count", path: [field], message });
    }
  }

  const referenceAudios = candidate.reference_audios;
  if ((referenceAudios?.length ?? 0) > XAI_VIDEO_REFERENCE_AUDIO_MAX) {
    issues.push({
      kind: "audio-count",
      path: ["reference_audios"],
      message: XAI_VIDEO_REFERENCE_AUDIO_COUNT_MESSAGE,
    });
  }
  referenceAudios?.forEach((referenceAudio, index) => {
    const voiceId =
      typeof referenceAudio === "object" && referenceAudio !== null
        ? (referenceAudio as { voice_id?: unknown }).voice_id
        : undefined;
    if (typeof voiceId !== "string" || voiceId.trim().length === 0) {
      issues.push({
        kind: "voice-id",
        path: ["reference_audios", index, "voice_id"],
        message: XAI_VIDEO_REFERENCE_AUDIO_VOICE_ID_MESSAGE,
      });
    }
  });

  if (
    (referenceAudios?.length ?? 0) > 0 &&
    model !== undefined &&
    !isXaiGrokImagineVideo15Model(model)
  ) {
    issues.push({
      kind: "audio-model",
      path: ["model"],
      message: XAI_VIDEO_REFERENCE_AUDIO_MODEL_MESSAGE,
    });
  }

  if (
    ((candidate.reference_images?.length ?? 0) > 0 ||
      (candidate.reference_image_file_ids?.length ?? 0) > 0) &&
    model !== undefined &&
    isXaiGrokImagineVideo15LiteModel(model)
  ) {
    issues.push({
      kind: "image-model",
      path: ["model"],
      message: XAI_VIDEO_REFERENCE_IMAGE_MODEL_MESSAGE,
    });
  }

  if (!frameModel) {
    for (const [field, present] of [
      ["last_frame", candidate.last_frame !== undefined],
      ["last_frame_file_id", candidate.last_frame_file_id !== undefined],
      ["keyframes", groups.keyframes],
    ] as const) {
      if (!present) continue;
      issues.push({
        kind: "frame-model",
        path: ["model"],
        message: `${field} requires the grok-imagine-video-1.5 model family`,
      });
    }
  }

  const keyframes = candidate.keyframes;
  if ((keyframes?.length ?? 0) > XAI_VIDEO_KEYFRAME_MAX) {
    issues.push({
      kind: "keyframe-count",
      path: ["keyframes"],
      message: XAI_VIDEO_KEYFRAME_COUNT_MESSAGE,
    });
  }
  const clipSeconds =
    typeof candidate.duration === "number"
      ? candidate.duration
      : XAI_VIDEO_DEFAULT_DURATION;
  const slots = new Map<number, number>();
  keyframes?.forEach((keyframe, index) => {
    const path = ["keyframes", index, "timestamp_s"];
    const seconds =
      typeof keyframe === "object" && keyframe !== null
        ? (keyframe as { timestamp_s?: unknown }).timestamp_s
        : undefined;
    if (
      typeof seconds !== "number" ||
      !Number.isFinite(seconds) ||
      seconds <= 0
    ) {
      issues.push({
        kind: "keyframe-time",
        path,
        message: XAI_VIDEO_KEYFRAME_TIME_MESSAGE,
      });
      return;
    }
    if (seconds >= clipSeconds) {
      issues.push({
        kind: "keyframe-window",
        path,
        message: `timestamp_s must be less than the clip duration of ${clipSeconds} seconds`,
      });
      return;
    }
    // xAI's own cookbook rounds to the nearest slot (placeStages).
    const slot = Math.round(seconds * XAI_VIDEO_KEYFRAME_SLOTS_PER_SECOND);
    const earlier = slots.get(slot);
    if (earlier === undefined) {
      slots.set(slot, index);
      return;
    }
    issues.push({
      kind: "keyframe-slot",
      path,
      message: `keyframes ${earlier} and ${index} round to the same 1/3-second slot; keep keyframes at least 1/3 s apart`,
    });
  });

  if (groups.reference && typeof candidate.duration === "number") {
    const maxDuration = legacyModel
      ? XAI_VIDEO_LEGACY_REFERENCE_DURATION_MAX
      : XAI_VIDEO_REFERENCE_DURATION_MAX;
    if (candidate.duration > maxDuration) {
      issues.push({
        kind: "duration",
        path: ["duration"],
        message:
          maxDuration === XAI_VIDEO_LEGACY_REFERENCE_DURATION_MAX
            ? XAI_VIDEO_REFERENCE_DURATION_MESSAGE
            : `duration must be at most ${XAI_VIDEO_REFERENCE_DURATION_MAX} seconds when using references`,
      });
    }
  }

  // Text-to-video and reference-only requests need a prompt; a pinned frame
  // makes it optional.
  if (
    !groups.imageToVideo &&
    !groups.lastFrame &&
    !groups.keyframes &&
    typeof candidate.prompt !== "string"
  ) {
    issues.push({
      kind: "prompt",
      path: ["prompt"],
      message: XAI_VIDEO_PROMPT_MESSAGE,
    });
  }

  return issues;
}

export const XaiVideoGenerateRequestSchema = z
  .object({
    prompt: z.string().min(1).optional(),
    model: z.string().optional(),
    duration: XaiVideoGenerateDurationSchema.optional(),
    aspect_ratio: XaiVideoAspectRatioSchema.optional(),
    resolution: XaiVideoResolutionSchema.optional(),
    image: XaiVideoReferenceSchema.optional(),
    image_file_id: z.string().min(1).optional(),
    last_frame: XaiVideoReferenceSchema.optional(),
    last_frame_file_id: z.string().min(1).optional(),
    keyframes: z
      .array(XaiVideoKeyframeSchema)
      .max(XAI_VIDEO_KEYFRAME_MAX, XAI_VIDEO_KEYFRAME_COUNT_MESSAGE)
      .optional(),
    video: XaiVideoReferenceSchema.optional(),
    video_file_id: z.string().min(1).optional(),
    reference_images: z
      .array(XaiVideoReferenceSchema)
      .max(
        XAI_VIDEO_REFERENCE_IMAGE_MAX,
        XAI_VIDEO_REFERENCE_IMAGE_COUNT_MESSAGE
      )
      .optional(),
    reference_image_file_ids: z
      .array(z.string().min(1))
      .max(
        XAI_VIDEO_REFERENCE_IMAGE_MAX,
        XAI_VIDEO_REFERENCE_IMAGE_FILE_ID_COUNT_MESSAGE
      )
      .optional(),
    reference_audios: z
      .array(XaiVideoReferenceAudioSchema)
      .max(
        XAI_VIDEO_REFERENCE_AUDIO_MAX,
        XAI_VIDEO_REFERENCE_AUDIO_COUNT_MESSAGE
      )
      .optional(),
    storage_options: XaiImagineStorageOptionsSchema.optional(),
    // The video generation guide's Audio section sends
    // `"generate_audio": false` for a silent clip
    // (docs.x.ai/developers/model-capabilities/video/generation); the REST
    // reference does not list the field.
    generate_audio: z.boolean().optional(),
    // A signed PUT URL for the finished video, and an end-user id (REST
    // reference, as on the edits endpoint).
    output: z.object({ upload_url: z.string() }).optional(),
    user: z.string().optional(),
  })
  // xAI's reference-to-video doc (read 2026-11-01)
  // https://docs.x.ai/developers/model-capabilities/video/reference-to-video:
  // "`image` combined with `reference_images`, `reference_audios`, or
  // `last_frame` is the matching first-frame pin." Its video generation doc
  // (.../video/generation): "On `grok-imagine-video-1.5`, `image` combined
  // with `reference_images`, `reference_audios`, `last_frame`, or `keyframes`
  // is reference-to-video with a pinned first frame. ... Classic
  // `grok-imagine-video` still rejects `last_frame` and `keyframes` and
  // rejects combining `image` with reference inputs." A source video still
  // excludes every other mode. The field level checks counts and values;
  // this adds only the rules it cannot express, so no issue is reported
  // twice.
  .superRefine((value, ctx) => {
    const crossFieldKinds = new Set<XaiVideoReferenceIssueKind>([
      "mode",
      "legacy-image-count",
      "audio-model",
      "image-model",
      "frame-model",
      "keyframe-window",
      "keyframe-slot",
      "duration",
      "prompt",
    ]);
    for (const issue of collectXaiVideoReferenceIssues(value)) {
      if (!crossFieldKinds.has(issue.kind)) continue;
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: issue.message,
        path: [...issue.path],
      });
    }
  });

export const XaiGrokImagineVideo15ImageToVideoRequestSchema = z
  .object({
    // The image is always pinned, so the prompt is optional.
    prompt: z.string().min(1).optional(),
    model: z.literal(XAI_GROK_IMAGINE_VIDEO_1_5_PREVIEW).optional(),
    image: XaiVideoReferenceInputSchema.optional(),
    image_file_id: z.string().min(1).optional(),
    duration: XaiVideoGenerateDurationSchema.optional(),
    aspect_ratio: XaiVideoAspectRatioSchema.optional(),
    resolution: XaiVideoResolutionSchema.optional(),
    storage_options: XaiImagineStorageOptionsSchema.optional(),
    pollIntervalMs: z.number().int().min(0).optional(),
    maxPolls: z.number().int().positive().optional(),
  })
  .refine(
    (value) => value.image !== undefined || value.image_file_id !== undefined,
    {
      message: "Either image or image_file_id is required",
    }
  );

export const XaiVideoEditRequestSchema = z
  .object({
    prompt: z.string().min(1),
    model: z.string().optional(),
    video: XaiVideoReferenceSchema.optional(),
    video_file_id: z.string().min(1).optional(),
    output: z.object({ upload_url: z.string() }).optional(),
    storage_options: XaiImagineStorageOptionsSchema.optional(),
    user: z.string().optional(),
  })
  .refine(
    (value) => value.video !== undefined || value.video_file_id !== undefined,
    {
      message: "Either video or video_file_id is required",
    }
  );

export const XaiVideoExtendRequestSchema = z
  .object({
    prompt: z.string().min(1),
    model: z.string().optional(),
    duration: XaiVideoExtendDurationSchema.optional(),
    video: XaiVideoReferenceSchema.optional(),
    video_file_id: z.string().min(1).optional(),
    storage_options: XaiImagineStorageOptionsSchema.optional(),
  })
  .refine(
    (value) => value.video !== undefined || value.video_file_id !== undefined,
    {
      message: "Either video or video_file_id is required",
    }
  );

// ---------------------------------------------------------------------------
// Batches
// ---------------------------------------------------------------------------

export const XaiBatchCreateRequestSchema = z.object({
  name: z.string().min(1),
});

export const XaiBatchAddRequestsBodySchema = z.object({
  batch_requests: z.array(
    z.object({
      batch_request_id: z.string().nullable().optional(),
      batch_request: z.object({
        chat_get_completion: z.record(z.string(), z.unknown()),
      }),
    })
  ),
});

// ---------------------------------------------------------------------------
// Collections
// ---------------------------------------------------------------------------

export const XaiCollectionCreateRequestSchema = z.object({
  collection_name: z.string().min(1),
  collection_description: z.string().optional(),
  team_id: z.string().optional(),
  index_configuration: z.object({ model_name: z.string() }).optional(),
  chunk_configuration: XaiChunkConfigurationSchema.optional(),
  metric_space: z
    .enum([
      "HNSW_METRIC_UNKNOWN",
      "HNSW_METRIC_COSINE",
      "HNSW_METRIC_EUCLIDEAN",
      "HNSW_METRIC_INNER_PRODUCT",
    ])
    .optional(),
  field_definitions: z.array(XaiFieldDefinitionSchema).optional(),
});

export const XaiCollectionUpdateRequestSchema = z.object({
  team_id: z.string().optional(),
  collection_name: z.string().optional(),
  collection_description: z.string().optional(),
  chunk_configuration: XaiChunkConfigurationSchema.optional(),
  field_definition_updates: z
    .array(
      z.object({
        field_definition: XaiFieldDefinitionSchema,
        operation: z.enum(["FIELD_DEFINITION_ADD", "FIELD_DEFINITION_DELETE"]),
      })
    )
    .optional(),
});

// ---------------------------------------------------------------------------
// Documents
// ---------------------------------------------------------------------------

export const XaiDocumentAddRequestSchema = z.object({
  team_id: z.string().optional(),
  fields: z.record(z.string(), z.string()).optional(),
});

export const XaiDocumentSearchRequestSchema = z.object({
  query: z.string().min(1),
  source: z.object({
    collection_ids: z.array(z.string()),
    rag_pipeline: z.enum(["chroma_db", "es"]).optional(),
  }),
  filter: z.string().nullable().optional(),
  instructions: z.string().nullable().optional(),
  limit: z.number().int().positive().nullable().optional(),
  ranking_metric: z
    .enum([
      "RANKING_METRIC_UNKNOWN",
      "RANKING_METRIC_L2_DISTANCE",
      "RANKING_METRIC_COSINE_SIMILARITY",
    ])
    .optional(),
  group_by: z
    .object({
      keys: z.array(z.string()),
      aggregate: z.record(z.string(), z.unknown()).optional(),
    })
    .optional(),
  retrieval_mode: z
    .object({
      type: z.enum(["hybrid", "keyword", "semantic"]),
    })
    .optional(),
});

// ---------------------------------------------------------------------------
// Responses API
// ---------------------------------------------------------------------------

export const XaiResponseInputTextContentSchema = z.object({
  type: z.literal("input_text"),
  text: z.string(),
});

export const XaiResponseInputImageContentSchema = z.object({
  type: z.literal("input_image"),
  image_url: z.string().optional(),
  file_id: z.string().optional(),
  detail: z.enum(["auto", "low", "high"]).optional(),
});

export const XaiResponseInputContentSchema = z.discriminatedUnion("type", [
  XaiResponseInputTextContentSchema,
  XaiResponseInputImageContentSchema,
]);

export const XaiResponseInputMessageSchema = z.object({
  role: z.enum(["user", "assistant", "system", "developer"]),
  content: z.union([z.string(), z.array(XaiResponseInputContentSchema)]),
});

export const XaiResponseFunctionCallOutputSchema = z.object({
  type: z.literal("function_call_output"),
  call_id: z.string(),
  output: z.string(),
});

export const XaiResponseItemReferenceSchema = z.object({
  type: z.literal("item_reference"),
  id: z.string(),
});

export const XaiResponseFunctionToolSchema = z.object({
  type: z.literal("function"),
  name: z.string(),
  description: z.string().optional(),
  parameters: z.record(z.string(), z.unknown()).optional(),
  strict: z.boolean().optional(),
});

export const XaiResponseWebSearchToolSchema = z.object({
  type: z.enum(["web_search", "web_search_preview"]),
  filters: z
    .object({
      allowed_domains: z.array(z.string()).optional(),
      excluded_domains: z.array(z.string()).optional(),
    })
    .optional(),
  search_context_size: z.enum(["low", "medium", "high"]).optional(),
  user_location: z
    .object({
      type: z.literal("approximate"),
      city: z.string().optional(),
      state: z.string().optional(),
      country: z.string().optional(),
      timezone: z.string().optional(),
    })
    .optional(),
});

export const XaiResponseFileSearchToolSchema = z.object({
  type: z.literal("file_search"),
  vector_store_ids: z.array(z.string()),
  max_num_results: z.number().int().positive().optional(),
});

export const XaiResponseToolSchema = z.discriminatedUnion("type", [
  XaiResponseFunctionToolSchema,
  XaiResponseFileSearchToolSchema,
  XaiResponseWebSearchToolSchema.extend({
    type: z.literal("web_search"),
  }),
  XaiResponseWebSearchToolSchema.extend({
    type: z.literal("web_search_preview"),
  }),
]);

export const XaiResponseTextFormatSchema = z.object({
  format: z.union([
    z.object({ type: z.literal("text") }),
    z.object({ type: z.literal("json_object") }),
    z.object({
      type: z.literal("json_schema"),
      name: z.string(),
      schema: z.record(z.string(), z.unknown()),
      description: z.string().optional(),
      strict: z.boolean().optional(),
    }),
  ]),
});

export const XaiResponseReasoningSchema = z.object({
  effort: z.enum(["low", "medium", "high", "xhigh"]).optional(),
  summary: z.enum(["auto", "concise", "detailed"]).optional(),
});

// xAI retired Live Search. Probed live on 2026-07-20 with a valid key: an
// otherwise-identical request carrying `search_parameters` returns HTTP 410
// from BOTH POST /v1/chat/completions and POST /v1/responses —
// {"error":"Live search is deprecated. Please switch to the Agent Tools API:
// https://docs.x.ai/docs/guides/tools/overview"} — while the same requests
// without it return 200. There is no endpoint left that accepts the field, so
// it is rejected here rather than tightened: a schema error naming the
// replacement beats a billed round trip that can only 410. The replacement is
// `tools: [{ type: "web_search" }]`, already modeled by XaiResponseToolSchema.
const XAI_SEARCH_PARAMETERS_RETIRED =
  'xAI retired Live Search: `search_parameters` returns HTTP 410 on both /v1/chat/completions and /v1/responses. Use the Agent Tools API instead — `tools: [{ type: "web_search" }]`. See https://docs.x.ai/docs/guides/tools/overview';

export const XaiResponseRequestSchema = z.object({
  model: z.string(),
  input: z.union([
    z.string(),
    z.array(
      z.union([
        XaiResponseInputMessageSchema,
        XaiResponseFunctionCallOutputSchema,
        XaiResponseItemReferenceSchema,
      ])
    ),
  ]),
  instructions: z.string().optional(),
  previous_response_id: z.string().optional(),
  max_output_tokens: z.number().int().positive().optional(),
  temperature: z.number().min(0).max(2).optional(),
  top_p: z.number().min(0).max(1).optional(),
  tools: z.array(XaiResponseToolSchema).optional(),
  tool_choice: z
    .union([
      z.enum(["auto", "none", "required"]),
      z.object({
        type: z.literal("function"),
        name: z.string(),
      }),
    ])
    .optional(),
  store: z.boolean().optional(),
  stream: z.boolean().optional(),
  metadata: z.record(z.string(), z.string()).optional(),
  text: XaiResponseTextFormatSchema.optional(),
  reasoning: XaiResponseReasoningSchema.optional(),
  search_parameters: z
    .never({ error: XAI_SEARCH_PARAMETERS_RETIRED })
    .optional(),
  prompt_cache_key: z.string().optional(),
  parallel_tool_calls: z.boolean().optional(),
  include: z.array(z.string()).optional(),
  user: z.string().optional(),
});

// Responses API — compaction. Compacts a full input window into a shorter
// canonical window. The request mirrors the `/v1/responses` `input` shape but
// accepts only `model` + `input` (no instructions, tools, sampling, etc.).
export const XaiResponseCompactRequestSchema = z.object({
  model: z.string(),
  input: z.union([
    z.string(),
    z.array(
      z.union([
        XaiResponseInputMessageSchema,
        XaiResponseFunctionCallOutputSchema,
        XaiResponseItemReferenceSchema,
      ])
    ),
  ]),
});

// ---------------------------------------------------------------------------
// Tokenize text
// ---------------------------------------------------------------------------

export const XaiTokenizeTextRequestSchema = z.object({
  model: z.string().min(1),
  text: z.string().min(1),
  user: z.string().nullable().optional(),
});

// ---------------------------------------------------------------------------
// Realtime
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Voice (TTS / STT / Custom Voices)
// ---------------------------------------------------------------------------

export const XaiTtsRequestSchema = z.object({
  text: z.string().min(1),
  voice_id: z.string(),
  language: z.string().optional(),
});

// Documented REST POST /v1/stt options from
// https://docs.x.ai/developers/model-capabilities/audio/speech-to-text.md and
// https://docs.x.ai/developers/rest-api-reference/inference/voice.md (read
// 2026-12-11). `audio_format` is only required for raw/headerless formats
// (`pcm`, `mulaw`, `alaw`); container formats are auto-detected.
export const XaiSttAudioFormatSchema = z.enum([
  "pcm",
  "mulaw",
  "alaw",
  "wav",
  "mp3",
  "ogg",
  "opus",
  "flac",
  "aac",
  "mp4",
  "m4a",
  "mkv",
  "webm",
  "avi",
  "mov",
]);

export const XaiSttSampleRateSchema = z.union([
  z.literal(8000),
  z.literal(16000),
  z.literal(22050),
  z.literal(24000),
  z.literal(44100),
  z.literal(48000),
]);

export const XaiSttModelSchema = z
  .enum([XAI_GROK_VOICE_TRANSCRIBE_2_0])
  .or(z.string().min(1))
  .describe(
    'Speech-to-text model ID. Defaults to "grok-voice-transcribe-2.0" when omitted.'
  );

export const XaiSttRequestSchema = z
  .object({
    file: z.instanceof(Blob).optional(),
    url: z.string().min(1).optional(),
    filename: z.string().optional(),
    model: XaiSttModelSchema.optional(),
    audio_format: XaiSttAudioFormatSchema.optional(),
    sample_rate: XaiSttSampleRateSchema.optional(),
    language: z.string().optional(),
    format: z.boolean().optional(),
    multichannel: z.boolean().optional(),
    channels: z.number().int().min(2).max(8).optional(),
    diarize: z.boolean().optional(),
    keyterm: z.array(z.string().min(1).max(50)).max(100).optional(),
    filler_words: z.boolean().optional(),
    vad_threshold: z.number().min(0).max(1).optional(),
    redact: z.union([z.string().min(1), z.array(z.string().min(1))]).optional(),
    show_redacted_text: z.boolean().optional(),
  })
  .refine((value) => value.file !== undefined || value.url !== undefined, {
    message: "Either file or url is required",
  });

// Documented streaming WebSocket wss://api.x.ai/v1/stt query parameters from
// https://docs.x.ai/developers/model-capabilities/audio/speech-to-text.md and
// https://docs.x.ai/stt-streaming.ws.json (read 2026-12-12).
export const XaiSttStreamingEncodingSchema = z.enum([
  "pcm",
  "mulaw",
  "alaw",
  "opus",
]);

export const XaiSttStreamingParamsSchema = z
  .object({
    model: XaiSttModelSchema.optional(),
    encoding: XaiSttStreamingEncodingSchema.optional().describe(
      'Audio encoding format ("pcm", "mulaw", "alaw", or "opus"). Defaults to "pcm".'
    ),
    sample_rate: XaiSttSampleRateSchema.optional().describe(
      "Audio sample rate in Hz (8000, 16000, 22050, 24000, 44100, or 48000). Defaults to 16000. Ignored with encoding=opus."
    ),
    interim_results: z
      .boolean()
      .optional()
      .describe(
        "When true, emit partial transcript events (is_final=false) every ~500 ms. Defaults to false."
      ),
    endpointing: z
      .number()
      .int()
      .min(0)
      .max(5000)
      .optional()
      .describe(
        "Silence duration in ms before speech_final=true (0-5000). Defaults to 400."
      ),
    language: z
      .string()
      .optional()
      .describe(
        'Language code (e.g. "en", "fr", "de", "ja"). Biases transcription and selects formatting rules for format=true.'
      ),
    format: z
      .boolean()
      .optional()
      .describe(
        "When true, enables Inverse Text Normalization (numbers, currency, units). Requires language. Defaults to false."
      ),
    multichannel: z
      .boolean()
      .optional()
      .describe(
        "When true, enables per-channel transcription for interleaved multichannel audio. Requires channels >= 2. Not supported with encoding=opus."
      ),
    channels: z
      .number()
      .int()
      .min(1)
      .max(8)
      .optional()
      .describe(
        "Number of interleaved audio channels (1-8; 2-8 required when multichannel=true). Defaults to 1."
      ),
    diarize: z
      .boolean()
      .optional()
      .describe(
        "When true, enables speaker diarization (adds speaker index to words). Defaults to false."
      ),
    keyterm: z
      .array(z.string().min(1).max(50))
      .max(100)
      .optional()
      .describe(
        "Key terms to bias transcription toward (max 100 terms, each up to 50 chars)."
      ),
    filler_words: z
      .boolean()
      .optional()
      .describe(
        'When true, filler words (e.g. "uh", "um") are included. Defaults to false.'
      ),
    smart_turn: z
      .number()
      .min(0)
      .max(1)
      .optional()
      .describe(
        "Enable Smart Turn end-of-turn detection with confidence threshold (0.0-1.0)."
      ),
    smart_turn_timeout: z
      .number()
      .int()
      .min(1)
      .max(5000)
      .optional()
      .describe(
        "Maximum silence duration in ms before forcing speech_final when smart_turn is enabled (1-5000)."
      ),
    vad_threshold: z
      .number()
      .min(0)
      .max(1)
      .optional()
      .describe(
        "Speech-probability threshold for the voice-activity gate (0.0-1.0). Defaults to 0."
      ),
    redact: z
      .union([z.string().min(1), z.array(z.string().min(1))])
      .optional()
      .describe(
        'Types of sensitive data to replace with tags (e.g. "pii", "pci", "phi", or a single type such as "ssn").'
      ),
  })
  .superRefine((value, ctx) => {
    if (
      value.encoding === "opus" &&
      value.channels !== undefined &&
      value.channels > 1
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["channels"],
        message: "encoding=opus supports mono only (channels=1)",
      });
    }
    if (value.multichannel === true) {
      if (value.encoding === "opus") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["multichannel"],
          message: "multichannel is not supported with encoding=opus",
        });
      }
      if (value.channels === undefined || value.channels < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["channels"],
          message: "channels must be between 2 and 8 when multichannel is true",
        });
      }
    }
    if (
      value.format === true &&
      (value.language === undefined || value.language.length === 0)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["language"],
        message: "language is required when format is true",
      });
    }
  });

export const XaiCustomVoiceCreateRequestSchema = z.object({
  file: z.instanceof(Blob),
  name: z.string().min(1).optional(),
  language: z.string().optional(),
  description: z.string().optional(),
  gender: z.enum(["male", "female", "neutral"]).optional(),
  accent: z.string().optional(),
  age: z.enum(["young", "middle-aged", "old"]).optional(),
  use_case: z
    .enum([
      "conversational",
      "narration",
      "characters",
      "educational",
      "advertisement",
      "social_media",
      "entertainment",
    ])
    .optional(),
  tone: z
    .enum([
      "warm",
      "casual",
      "professional",
      "friendly",
      "authoritative",
      "expressive",
      "calm",
    ])
    .optional(),
  filename: z.string().optional(),
});

export const XaiCustomVoiceListParamsSchema = z.object({
  limit: z.number().int().min(1).max(1000).optional(),
  pagination_token: z.string().optional(),
});

export const XaiCustomVoiceUpdateRequestSchema = z.object({
  name: z.string().min(1).nullable().optional(),
  description: z.string().min(1).nullable().optional(),
  gender: z.enum(["male", "female", "neutral"]).nullable().optional(),
  accent: z.string().min(1).nullable().optional(),
  age: z.enum(["young", "middle-aged", "old"]).nullable().optional(),
  language: z.string().min(1).nullable().optional(),
  use_case: z
    .enum([
      "conversational",
      "narration",
      "characters",
      "educational",
      "advertisement",
      "social_media",
      "entertainment",
    ])
    .nullable()
    .optional(),
  tone: z
    .enum([
      "warm",
      "casual",
      "professional",
      "friendly",
      "authoritative",
      "expressive",
      "calm",
    ])
    .nullable()
    .optional(),
});

export const XaiRealtimeClientSecretRequestSchema = z.object({
  expires_after: z
    .object({
      seconds: z.number().int().min(1).max(3600),
    })
    .optional(),
  session: z.record(z.string(), z.unknown()).nullable().optional(),
});

// ---------------------------------------------------------------------------
// Management billing
// ---------------------------------------------------------------------------

export const XaiBillingUsageAggregationSchema = z.enum([
  "AGGREGATION_NONE",
  "AGGREGATION_SUM",
  "AGGREGATION_AVG",
  "AGGREGATION_VAR",
  "AGGREGATION_STD",
  "AGGREGATION_MIN",
  "AGGREGATION_MAX",
  "AGGREGATION_P50",
  "AGGREGATION_P90",
  "AGGREGATION_P99",
  "AGGREGATION_P999",
  "AGGREGATION_COUNT",
  "AGGREGATION_COUNT_DISTINCT",
]);

export const XaiBillingUsageTimeUnitSchema = z.enum([
  "TIME_UNIT_INVALID",
  "TIME_UNIT_MONTH",
  "TIME_UNIT_CALENDAR_WEEK",
  "TIME_UNIT_DAY",
  "TIME_UNIT_HOUR",
  "TIME_UNIT_QUARTER_HOUR",
  "TIME_UNIT_MINUTE",
  "TIME_UNIT_SECOND",
  "TIME_UNIT_NONE",
]);

export const XaiBillingUsageRequestSchema = z.object({
  analyticsRequest: z.object({
    timeRange: z.object({
      startTime: z.string(),
      endTime: z.string(),
      timezone: z.string(),
    }),
    timeUnit: XaiBillingUsageTimeUnitSchema.optional(),
    values: z.array(
      z.object({
        name: z.string().min(1),
        aggregation: XaiBillingUsageAggregationSchema,
      })
    ),
    groupBy: z.array(z.string()).optional(),
    filters: z.array(z.string()).optional(),
  }),
});

// ---------------------------------------------------------------------------
// Options
// ---------------------------------------------------------------------------

export const XaiOptionsSchema = z.object({
  apiKey: z.string().min(1),
  baseURL: z.string().url().optional(),
  managementApiKey: z.string().optional(),
  managementBaseURL: z.string().url().optional(),
  timeout: z.number().int().positive().optional(),
  fetch: z
    .custom<
      (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>
    >()
    .optional(),
  paygate: z.custom<import("./paygate").PayGateConfig>().optional(),
});

// ---------------------------------------------------------------------------
// Inferred types (source of truth — replaces hand-written interfaces)
// ---------------------------------------------------------------------------

export type XaiOptions = z.infer<typeof XaiOptionsSchema>;
export type XaiMessage = z.infer<typeof XaiMessageSchema>;
export type XaiToolFunction = z.infer<typeof XaiToolFunctionSchema>;
export type XaiTool = z.infer<typeof XaiToolSchema>;
export type XaiImageReference = z.infer<typeof XaiImageReferenceSchema>;
export type XaiVideoReference = z.infer<typeof XaiVideoReferenceSchema>;
export type XaiVideoReferenceAudio = z.infer<
  typeof XaiVideoReferenceAudioSchema
>;
export type XaiVideoKeyframe = z.infer<typeof XaiVideoKeyframeSchema>;
export type XaiVideoReferenceInput = z.infer<
  typeof XaiVideoReferenceInputSchema
>;
export type XaiImagineStorageOptions = z.infer<
  typeof XaiImagineStorageOptionsSchema
>;
export type XaiFileUploadRequest = z.input<typeof XaiFileUploadRequestSchema>;
export type XaiFileUploadRequestInput = XaiFileUploadRequest;
export type XaiFileUploadParsedRequest = z.output<
  typeof XaiFileUploadRequestSchema
>;
export type XaiFilePublicUrlRequest = z.input<
  typeof XaiFilePublicUrlRequestSchema
>;
export type XaiFilePublicUrlRequestInput = XaiFilePublicUrlRequest;
export type XaiFilePublicUrlParsedRequest = z.output<
  typeof XaiFilePublicUrlRequestSchema
>;
export type XaiChunkConfiguration = z.infer<typeof XaiChunkConfigurationSchema>;
export type XaiFieldDefinition = z.infer<typeof XaiFieldDefinitionSchema>;
export type XaiChatRequest = z.input<typeof XaiChatRequestSchema>;
export type XaiChatRequestInput = XaiChatRequest;
export type XaiChatParsedRequest = z.output<typeof XaiChatRequestSchema>;
export type XaiImageGenerateRequest = z.input<
  typeof XaiImageGenerateRequestSchema
>;
export type XaiImageGenerateRequestInput = XaiImageGenerateRequest;
export type XaiImageGenerateParsedRequest = z.output<
  typeof XaiImageGenerateRequestSchema
>;
export type XaiImageEditRequest = z.input<typeof XaiImageEditRequestSchema>;
export type XaiImageEditRequestInput = XaiImageEditRequest;
export type XaiImageEditParsedRequest = z.output<
  typeof XaiImageEditRequestSchema
>;
export type XaiVideoGenerateRequest = z.input<
  typeof XaiVideoGenerateRequestSchema
>;
export type XaiVideoGenerateRequestInput = XaiVideoGenerateRequest;
export type XaiVideoGenerateParsedRequest = z.output<
  typeof XaiVideoGenerateRequestSchema
>;
export type XaiGrokImagineVideo15ImageToVideoRequest = z.input<
  typeof XaiGrokImagineVideo15ImageToVideoRequestSchema
>;
export type XaiGrokImagineVideo15ImageToVideoRequestInput =
  XaiGrokImagineVideo15ImageToVideoRequest;
export type XaiGrokImagineVideo15ImageToVideoParsedRequest = z.output<
  typeof XaiGrokImagineVideo15ImageToVideoRequestSchema
>;
export type XaiVideoEditRequest = z.input<typeof XaiVideoEditRequestSchema>;
export type XaiVideoEditRequestInput = XaiVideoEditRequest;
export type XaiVideoEditParsedRequest = z.output<
  typeof XaiVideoEditRequestSchema
>;
export type XaiVideoExtendRequest = z.input<typeof XaiVideoExtendRequestSchema>;
export type XaiVideoExtendRequestInput = XaiVideoExtendRequest;
export type XaiVideoExtendParsedRequest = z.output<
  typeof XaiVideoExtendRequestSchema
>;
export type XaiBatchCreateRequest = z.input<typeof XaiBatchCreateRequestSchema>;
export type XaiBatchCreateRequestInput = XaiBatchCreateRequest;
export type XaiBatchCreateParsedRequest = z.output<
  typeof XaiBatchCreateRequestSchema
>;
export type XaiBatchAddRequestsBody = z.infer<
  typeof XaiBatchAddRequestsBodySchema
>;
export type XaiCollectionCreateRequest = z.input<
  typeof XaiCollectionCreateRequestSchema
>;
export type XaiCollectionCreateRequestInput = XaiCollectionCreateRequest;
export type XaiCollectionCreateParsedRequest = z.output<
  typeof XaiCollectionCreateRequestSchema
>;
export type XaiCollectionUpdateRequest = z.input<
  typeof XaiCollectionUpdateRequestSchema
>;
export type XaiCollectionUpdateRequestInput = XaiCollectionUpdateRequest;
export type XaiCollectionUpdateParsedRequest = z.output<
  typeof XaiCollectionUpdateRequestSchema
>;
export type XaiDocumentAddRequest = z.input<typeof XaiDocumentAddRequestSchema>;
export type XaiDocumentAddRequestInput = XaiDocumentAddRequest;
export type XaiDocumentAddParsedRequest = z.output<
  typeof XaiDocumentAddRequestSchema
>;
export type XaiDocumentSearchRequest = z.input<
  typeof XaiDocumentSearchRequestSchema
>;
export type XaiDocumentSearchRequestInput = XaiDocumentSearchRequest;
export type XaiDocumentSearchParsedRequest = z.output<
  typeof XaiDocumentSearchRequestSchema
>;
export type XaiResponseInputTextContent = z.infer<
  typeof XaiResponseInputTextContentSchema
>;
export type XaiResponseInputImageContent = z.infer<
  typeof XaiResponseInputImageContentSchema
>;
export type XaiResponseInputContent = z.infer<
  typeof XaiResponseInputContentSchema
>;
export type XaiResponseInputMessage = z.infer<
  typeof XaiResponseInputMessageSchema
>;
export type XaiResponseFunctionCallOutput = z.infer<
  typeof XaiResponseFunctionCallOutputSchema
>;
export type XaiResponseItemReference = z.infer<
  typeof XaiResponseItemReferenceSchema
>;
export type XaiResponseInputItem =
  | XaiResponseInputMessage
  | XaiResponseFunctionCallOutput
  | XaiResponseItemReference;
export type XaiResponseFunctionTool = z.infer<
  typeof XaiResponseFunctionToolSchema
>;
export type XaiResponseWebSearchTool = z.infer<
  typeof XaiResponseWebSearchToolSchema
>;
export type XaiResponseFileSearchTool = z.infer<
  typeof XaiResponseFileSearchToolSchema
>;
export type XaiResponseTool = z.infer<typeof XaiResponseToolSchema>;
export type XaiResponseTextFormat = z.infer<typeof XaiResponseTextFormatSchema>;
export type XaiResponseReasoning = z.infer<typeof XaiResponseReasoningSchema>;
export type XaiResponseRequest = z.input<typeof XaiResponseRequestSchema>;
export type XaiResponseRequestInput = XaiResponseRequest;
export type XaiResponseParsedRequest = z.output<
  typeof XaiResponseRequestSchema
>;
export type XaiResponseCompactRequest = z.input<
  typeof XaiResponseCompactRequestSchema
>;
export type XaiResponseCompactRequestInput = XaiResponseCompactRequest;
export type XaiResponseCompactParsedRequest = z.output<
  typeof XaiResponseCompactRequestSchema
>;
export type XaiTokenizeTextRequest = z.input<
  typeof XaiTokenizeTextRequestSchema
>;
export type XaiTokenizeTextRequestInput = XaiTokenizeTextRequest;
export type XaiTokenizeTextParsedRequest = z.output<
  typeof XaiTokenizeTextRequestSchema
>;
export type XaiRealtimeClientSecretRequest = z.input<
  typeof XaiRealtimeClientSecretRequestSchema
>;
export type XaiRealtimeClientSecretRequestInput =
  XaiRealtimeClientSecretRequest;
export type XaiRealtimeClientSecretParsedRequest = z.output<
  typeof XaiRealtimeClientSecretRequestSchema
>;
export type XaiTtsRequest = z.input<typeof XaiTtsRequestSchema>;
export type XaiTtsRequestInput = XaiTtsRequest;
export type XaiTtsParsedRequest = z.output<typeof XaiTtsRequestSchema>;
export type XaiSttAudioFormat = z.infer<typeof XaiSttAudioFormatSchema>;
export type XaiSttSampleRate = z.infer<typeof XaiSttSampleRateSchema>;
export type XaiSttRequest = z.input<typeof XaiSttRequestSchema>;
export type XaiSttRequestInput = XaiSttRequest;
export type XaiSttParsedRequest = z.output<typeof XaiSttRequestSchema>;
export type XaiSttStreamingEncoding = z.infer<
  typeof XaiSttStreamingEncodingSchema
>;
export type XaiSttStreamingParams = z.input<typeof XaiSttStreamingParamsSchema>;
export type XaiSttStreamingParamsInput = XaiSttStreamingParams;
export type XaiSttStreamingParsedParams = z.output<
  typeof XaiSttStreamingParamsSchema
>;
export type XaiCustomVoiceCreateRequest = z.input<
  typeof XaiCustomVoiceCreateRequestSchema
>;
export type XaiCustomVoiceCreateRequestInput = XaiCustomVoiceCreateRequest;
export type XaiCustomVoiceCreateParsedRequest = z.output<
  typeof XaiCustomVoiceCreateRequestSchema
>;
export type XaiCustomVoiceListParams = z.input<
  typeof XaiCustomVoiceListParamsSchema
>;
export type XaiCustomVoiceUpdateRequest = z.input<
  typeof XaiCustomVoiceUpdateRequestSchema
>;
export type XaiCustomVoiceUpdateRequestInput = XaiCustomVoiceUpdateRequest;
export type XaiCustomVoiceUpdateParsedRequest = z.output<
  typeof XaiCustomVoiceUpdateRequestSchema
>;
export type XaiBillingUsageRequest = z.input<
  typeof XaiBillingUsageRequestSchema
>;
export type XaiBillingUsageRequestInput = XaiBillingUsageRequest;
export type XaiBillingUsageParsedRequest = z.output<
  typeof XaiBillingUsageRequestSchema
>;
