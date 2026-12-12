import { z } from "zod";

// Agnes ships video ids on its own cadence (agnes-video-2.5, then
// agnes-video-3.0-preview), so the model enum stays open through a versioned
// alias: `agnes-video-<version>` (dotted numeric) plus optional lowercase
// variant segments, e.g. agnes-video-3.0 or agnes-video-3.1-flash. Text and
// image ids (agnes-3.0-flash, agnes-image-2.5-flash) are not matched.
export const AgnesVideoModelAliasSchema = z
  .string()
  .regex(
    /^agnes-video-\d+(?:\.\d+)*(?:-[a-z0-9]+)*$/,
    "Expected a listed model or a versioned Agnes video id (e.g. agnes-video-3.0-preview)"
  );

export const AgnesVideoModelSchema = z
  .enum(["agnes-video-3.0-preview", "agnes-video-2.5", "agnes-video-2.5-flash"])
  .or(AgnesVideoModelAliasSchema);

export const AgnesAgnesapiRequestSchema = z.object({
  video_id: z
    .string()
    .min(1)
    .describe(
      "The `video_id` from the create response (Agnes Video 3.0 Preview answers with the task id, `task_…`)."
    ),
  model_name: AgnesVideoModelSchema.describe(
    "The model the task was created with, e.g. `agnes-video-3.0-preview`."
  ),
});

export const AgnesV1VideosRequestSchema = z.object({
  model: z
    .enum(["agnes-video-3.0-preview"])
    .or(AgnesVideoModelAliasSchema)
    .describe("Video model id, e.g. `agnes-video-3.0-preview`."),
  prompt: z
    .string()
    .min(1)
    .describe("Describe the subject, action, scene, and camera movement."),
  mode: z
    .literal("text")
    .describe(
      "Generation mode. Agnes Video 3.0 Preview is text-to-video only: `text`."
    ),
  seconds: z
    .string()
    .regex(/^[1-9]\d*$/, 'Expected whole seconds as a string, e.g. "5"')
    .optional()
    .describe(
      'Requested duration in whole seconds, sent as a string such as `"5"`. Billed per output second.'
    ),
  size: z
    .enum(["1080P"])
    .optional()
    .describe(
      "Output resolution tier. Agnes Video 3.0 Preview renders `1080P`."
    ),
  aspect_ratio: z
    .string()
    .regex(/^\d+:\d+$/, "Expected an aspect ratio such as 16:9")
    .optional()
    .describe("Output aspect ratio, such as `16:9`."),
  seed: z.number().int().optional().describe("Random seed."),
  n: z.literal(1).optional().describe("Number of outputs; only `1`."),
});
