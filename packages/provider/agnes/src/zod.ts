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
      "The `video_id` (`video_…`) from the create response. Its `id` and `task_id` identify the task and are not accepted here."
    ),
  model_name: AgnesVideoModelSchema.describe(
    "The model the task was created with, e.g. `agnes-video-3.0-preview`."
  ),
});
