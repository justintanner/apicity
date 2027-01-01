import { z } from "zod";

// The prediction statuses WaveSpeed documents (Predictions API, read
// 2026-11-02). `completed` carries the outputs; `failed`, `cancelled`,
// `timeout` and `deleted` are terminal failures; the rest are still running.
export const WaveSpeedPredictionStatusSchema = z.enum([
  "created",
  "processing",
  "completed",
  "failed",
  "cancelled",
  "timeout",
  "deleted",
]);

// ace-music/ace-music-v1, from WaveSpeed's model schema (2026-12-28).
export const WaveSpeedAceMusicAceMusicV1RequestSchema = z.strictObject({
  prompt: z
    .string()
    .min(1)
    .max(2000)
    .describe(
      "Describe the music style, instruments, tempo and vocal delivery."
    ),
  lyrics: z
    .string()
    .max(5000)
    .optional()
    .describe(
      "Write one sung line per line, with optional section tags such as [Verse]. Omit lyrics or leave them empty for an instrumental."
    ),
  duration: z
    .number()
    .int()
    .min(30)
    .max(360)
    .optional()
    .describe(
      "Target length in seconds, from 30 to 360. If omitted, the model chooses a length to fit the lyrics."
    ),
  output_format: z
    .enum(["mp3", "wav", "flac"])
    .optional()
    .describe("Audio format. WaveSpeed defaults to mp3."),
});

// alibaba/qwen-audio-4/tts, WaveSpeed model schema and exact price quotes
// (2026-12-31). A JS string's length counts UTF-16 code units. WaveSpeed
// accepts 20,000 emoji but only 10,000 Han characters.
export const WaveSpeedAlibabaQwenAudio4TtsRequestSchema = z.strictObject({
  text: z
    .string()
    .min(1)
    .refine((text) => {
      let count = 0;
      for (const ch of text) {
        count += /\p{Script=Han}/u.test(ch) ? 2 : 1;
        if (count > 20_000) return false;
      }
      return true;
    }, "Text exceeds 20,000 billable characters. Each Han character counts twice.")
    .meta({ maxLength: 20_000 })
    .describe(
      "Text to convert to speech, up to 20,000 characters. Each Han character counts twice."
    ),
  voice: z
    .enum([
      "longanlingxin_v4",
      "longanlingxi_v4",
      "longanfengyue_v4",
      "tangxiaoning_v4",
      "longanhuan_v4",
      "xunanchuan_v4",
      "fangqingyue_v4",
      "hanjinzhou_v4",
      "heyaochen_v4",
      "zhouzhiheng_v4",
      "chenganhe_v4",
      "linyujia_v4",
      "qiaoqingyou_v4",
      "suyuan_v4",
      "fangtinglan_v4",
      "chenzhaoyang_v4",
      "liangmoheng_v4",
      "suhuaining_v4",
      "chengshuyan_v4",
      "Ethan_v4",
      "Claire_v4",
      "Beth_v4",
      "Cally_v4",
      "Abby_v4",
      "xuyanchu_v4",
      "wenhuaizhi_v4",
      "huozhuoshi_v4",
      "longxiaoxia_v4",
      "yuxiaoyun_v4",
      "anmingyuan_v4",
      "longling_v4",
      "longniuniu_v4",
      "longxiu_v4",
    ])
    .optional()
    .describe("Preset voice. WaveSpeed defaults to longanlingxin_v4."),
  instruction: z
    .string()
    .optional()
    .describe(
      "Delivery instructions. The provider may truncate them after 100 characters, counting Han characters twice."
    ),
  language_hints: z
    .array(z.string())
    .max(1)
    .optional()
    .describe("At most one language or dialect code, such as en, zh or zh-sh."),
  duration: z
    .number()
    .min(0)
    .max(60)
    .multipleOf(0.1)
    .optional()
    .describe(
      "Target duration in 0.1-second steps, up to 60 seconds. Omit or set to 0 for natural pacing."
    ),
  speed: z
    .number()
    .min(0.5)
    .max(2)
    .optional()
    .describe("Speaking speed multiplier. Defaults to 1."),
  pitch: z
    .number()
    .min(0.5)
    .max(2)
    .optional()
    .describe("Pitch multiplier. Defaults to 1."),
  volume: z
    .number()
    .int()
    .min(0)
    .max(100)
    .optional()
    .describe("Output volume. Defaults to 50."),
  format: z
    .enum(["wav", "mp3"])
    .optional()
    .describe("Audio file format. Defaults to wav."),
  sample_rate: z
    .literal([48000, 44100, 24000, 22050, 16000, 12000, 8000])
    .optional()
    .describe("Sample rate in Hz. Defaults to 48000."),
});

// alibaba/qwen-image-3.5/edit, from WaveSpeed's model schema
// (GET /center/default/api/v1/model_schema/alibaba/qwen-image-3.5/edit,
// read 2026-12-30). One request returns one edited image.
export const WaveSpeedAlibabaQwenImage3p5EditRequestSchema = z
  .strictObject({
    prompt: z
      .string()
      .min(1)
      .describe("Text prompt describing the desired edit."),
    images: z
      .array(z.string().min(1))
      .min(1)
      .max(10)
      .describe("Reference images for editing, up to 10."),
    aspect_ratio: z
      .enum([
        "1:1",
        "1:2",
        "2:1",
        "1:3",
        "3:1",
        "2:3",
        "3:2",
        "3:4",
        "4:3",
        "4:5",
        "5:4",
        "9:16",
        "16:9",
        "9:21",
        "21:9",
      ])
      .optional()
      .describe(
        "The aspect ratio of the generated image. If not specified, it is determined automatically from the input image."
      ),
    resolution: z
      .enum(["1k", "2k"])
      .optional()
      .describe(
        "Output resolution tier used for billing. WaveSpeed defaults to `1k`."
      ),
    background: z
      .enum(["auto", "transparent"])
      .optional()
      .describe(
        "Background of the output image. `transparent` returns a PNG with an alpha channel; describe the transparent area in the prompt. `auto` leaves the background to the prompt. WaveSpeed defaults to `auto`."
      ),
    consistent_edit: z
      .boolean()
      .optional()
      .describe(
        "Keep the areas your prompt does not mention unchanged. To edit step by step, pass the previous output as the input image. Cannot be combined with a transparent background. WaveSpeed defaults to false."
      ),
    enable_prompt_expansion: z
      .boolean()
      .optional()
      .describe(
        "Whether to enable intelligent prompt expansion. WaveSpeed defaults to false."
      ),
    seed: z
      .number()
      .int()
      .min(-1)
      .max(2147483647)
      .optional()
      .describe(
        "Random seed for reproducibility (-1 for random, 0-2147483647 for specific seed)."
      ),
  })
  .refine(
    ({ consistent_edit, background }) =>
      !(consistent_edit === true && background === "transparent"),
    {
      path: ["consistent_edit"],
      message:
        "consistent_edit cannot be combined with a transparent background.",
    }
  );

// alibaba/qwen-image-3.5/text-to-image, from WaveSpeed's model schema
// (GET /center/default/api/v1/model_schema/alibaba/qwen-image-3.5/text-to-image,
// read 2026-12-31). One request returns one image.
export const WaveSpeedAlibabaQwenImage3p5TextToImageRequestSchema =
  z.strictObject({
    prompt: z
      .string()
      .min(1)
      .describe("Text prompt describing the desired image."),
    aspect_ratio: z
      .enum([
        "1:1",
        "1:2",
        "2:1",
        "1:3",
        "3:1",
        "2:3",
        "3:2",
        "3:4",
        "4:3",
        "4:5",
        "5:4",
        "9:16",
        "16:9",
        "9:21",
        "21:9",
      ])
      .optional()
      .describe(
        "The aspect ratio of the generated image. WaveSpeed defaults to `1:1`."
      ),
    resolution: z
      .enum(["1k", "2k"])
      .optional()
      .describe(
        "Output resolution tier used for billing. WaveSpeed defaults to `1k`."
      ),
    background: z
      .enum(["auto", "transparent"])
      .optional()
      .describe(
        "Background of the output image. `transparent` returns a PNG with an alpha channel; describe the transparent area in the prompt. `auto` leaves the background to the prompt. WaveSpeed defaults to `auto`."
      ),
    enable_prompt_expansion: z
      .boolean()
      .optional()
      .describe(
        "Whether to enable intelligent prompt expansion. WaveSpeed defaults to false."
      ),
    seed: z
      .number()
      .int()
      .min(-1)
      .max(2147483647)
      .optional()
      .describe(
        "Random seed for reproducibility (-1 for random, 0-2147483647 for specific seed)."
      ),
  });

// alibaba/wan-3.0/text-to-video, from WaveSpeed's model catalog
// (GET /api/v3/models, read 2026-11-02).
export const WaveSpeedAlibabaWan3p0TextToVideoRequestSchema = z.object({
  prompt: z.string().describe("The positive prompt for the generation."),
  resolution: z
    .enum(["480p", "720p", "1080p"])
    .optional()
    .describe("Resolution of the video. WaveSpeed default: `720p`."),
  aspect_ratio: z
    .enum(["16:9", "9:16", "1:1", "4:3", "3:4"])
    .optional()
    .describe("Aspect ratio of the video. WaveSpeed default: `16:9`."),
  duration: z
    .number()
    .int()
    .min(2)
    .max(30)
    .optional()
    .describe("Length of the video in seconds, 2-30. WaveSpeed default: 5."),
  enable_prompt_expansion: z
    .boolean()
    .optional()
    .describe(
      "Let WaveSpeed's prompt optimizer rewrite the prompt. WaveSpeed default: false."
    ),
  generate_audio: z
    .boolean()
    .optional()
    .describe("Generate an audio track. WaveSpeed default: true."),
  seed: z
    .number()
    .int()
    .optional()
    .describe("Random seed; -1 picks a random one."),
});

// heygen/video-1.0/text-to-video, from WaveSpeed's model catalog
// (GET /api/v3/models, read 2026-11-02).
export const WaveSpeedHeygenVideo1p0TextToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(32000)
    .describe("Describe the scene, action, and camera movement."),
  duration: z
    .number()
    .int()
    .min(5)
    .max(15)
    .optional()
    .describe("Length of the video in seconds, 5-15. WaveSpeed default: 5."),
  resolution: z
    .enum(["480p", "768p"])
    .optional()
    .describe("Resolution of the video. WaveSpeed default: `768p`."),
  aspect_ratio: z
    .enum(["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])
    .optional()
    .describe("Aspect ratio of the video. WaveSpeed default: `16:9`."),
  prompt_enhancement: z
    .enum(["disabled", "turbo", "quality"])
    .optional()
    .describe(
      "Rewrite the prompt before generating. WaveSpeed default: `disabled`."
    ),
  seed: z
    .number()
    .int()
    .min(0)
    .max(2147483647)
    .optional()
    .describe("Random seed. Omit for a random result."),
});

// https://wavespeed.ai/models/heygen/video-1.0/image-to-video (read 2026-11-18).
export const WaveSpeedHeygenVideo1p0ImageToVideoRequestSchema = z.object({
  image: z
    .string()
    .min(1)
    .describe("First-frame image. The output follows its aspect ratio."),
  prompt: z
    .string()
    .min(1)
    .max(32000)
    .describe("Describe the scene, action, and camera movement."),
  duration: z
    .number()
    .int()
    .min(5)
    .max(15)
    .optional()
    .describe("Length of the video in seconds, 5-15. WaveSpeed default: 5."),
  resolution: z
    .enum(["480p", "768p", "1080p", "2k"])
    .optional()
    .describe("Resolution of the video. WaveSpeed default: `768p`."),
  prompt_enhancement: z
    .enum(["disabled", "turbo", "quality"])
    .optional()
    .describe(
      "Rewrite the prompt before generating. WaveSpeed default: `disabled`."
    ),
  seed: z
    .number()
    .int()
    .min(0)
    .max(2147483647)
    .optional()
    .describe("Random seed. Omit for a random result."),
});

// minimax/h3/text-to-video, from WaveSpeed's model catalog
// (GET /api/v3/models, read 2026-11-02).
export const WaveSpeedMinimaxH3TextToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .max(7000)
    .describe(
      "Text description of the video scene, action, camera movement, and style."
    ),
  aspect_ratio: z
    .enum(["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])
    .optional()
    .describe("Aspect ratio of the video. WaveSpeed default: `16:9`."),
  resolution: z
    .enum(["768p", "2k"])
    .optional()
    .describe("Resolution of the video. WaveSpeed default: `768p`."),
  duration: z
    .number()
    .int()
    .min(4)
    .max(15)
    .optional()
    .describe("Length of the video in seconds, 4-15. WaveSpeed default: 5."),
});

// bytedance/seedance-2.5/text-to-video, from WaveSpeed's model catalog
// (GET /api/v3/models, read 2026-11-02; output_format added 2026-11-30).
export const WaveSpeedBytedanceSeedance2p5TextToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .describe(
      "Describe the scene, action, camera movement, and mood for the video."
    ),
  reference_images: z
    .array(z.string())
    .max(30)
    .optional()
    .describe(
      "Public URLs of up to 30 images that guide visual style, characters, or scene composition."
    ),
  reference_videos: z
    .array(z.string())
    .max(10)
    .optional()
    .describe(
      "Public URLs of up to 10 reference videos, at most 30 s in all. They bill by their length."
    ),
  reference_audios: z
    .array(z.string())
    .max(10)
    .optional()
    .describe(
      "Public URLs of up to 10 reference audio clips, at most 30 s in all."
    ),
  aspect_ratio: z
    .enum(["16:9", "9:16", "4:3", "3:4", "1:1", "21:9"])
    .optional()
    .describe("Aspect ratio of the video. WaveSpeed default: `16:9`."),
  resolution: z
    .enum(["480p", "720p", "1080p", "4k"])
    .optional()
    .describe("Resolution of the video. WaveSpeed default: `720p`."),
  duration: z
    .number()
    .int()
    .min(4)
    .max(30)
    .optional()
    .describe("Length of the video in seconds, 4-30. WaveSpeed default: 5."),
  generate_audio: z
    .boolean()
    .optional()
    .describe(
      "Generate native audio synchronized with the video. WaveSpeed default: true."
    ),
  output_format: z
    .enum(["mp4", "mov"])
    .optional()
    .describe(
      "Container of the output video. `mov` is a QuickTime file with 4:4:4 video (H.264 up to 1080p, HEVC 10-bit at 4k) and uncompressed audio, for post-production. Some players cannot play it. WaveSpeed default: `mp4`."
    ),
});

// black-forest-labs/flux-3/text-to-video, from WaveSpeed's model catalog
// (GET /api/v3/models, read 2026-11-02).
export const WaveSpeedBlackForestLabsFlux3TextToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .describe("The text prompt describing the video you want to generate."),
  aspect_ratio: z
    .enum(["21:9", "2:1", "16:9", "4:3", "1:1", "3:4", "9:16"])
    .optional()
    .describe("Aspect ratio of the video. WaveSpeed default: `9:16`."),
  resolution: z
    .enum(["720p", "1080p"])
    .optional()
    .describe("Resolution of the video. WaveSpeed default: `720p`."),
  duration: z
    .number()
    .int()
    .min(5)
    .max(20)
    .optional()
    .describe("Length of the video in seconds, 5-20. WaveSpeed default: 5."),
  generate_audio: z
    .boolean()
    .optional()
    .describe("Generate an audio track. WaveSpeed default: true."),
});

// bytedance/seedance-2.0/text-to-video, from WaveSpeed's model catalog
// (GET /api/v3/models, read 2026-11-02).
export const WaveSpeedBytedanceSeedance2p0TextToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .describe(
      "Describe the scene, action, camera movement, and mood for the video."
    ),
  reference_images: z
    .array(z.string())
    .max(9)
    .optional()
    .describe(
      "Public URLs of up to 9 images that guide visual style, characters, or scene composition."
    ),
  reference_videos: z
    .array(z.string())
    .max(3)
    .optional()
    .describe(
      "Public URLs of up to 3 reference videos, at most 15 s in all. They bill by their length."
    ),
  reference_audios: z
    .array(z.string())
    .max(3)
    .optional()
    .describe(
      "Public URLs of up to 3 reference audio clips, at most 15 s in all."
    ),
  aspect_ratio: z
    .enum(["16:9", "9:16", "4:3", "3:4", "1:1", "21:9"])
    .optional()
    .describe("Aspect ratio of the video. WaveSpeed default: `16:9`."),
  resolution: z
    .enum(["480p", "720p", "1080p", "4k"])
    .optional()
    .describe("Resolution of the video. WaveSpeed default: `720p`."),
  duration: z
    .number()
    .int()
    .min(4)
    .max(15)
    .optional()
    .describe("Length of the video in seconds, 4-15. WaveSpeed default: 5."),
  enable_web_search: z
    .boolean()
    .optional()
    .describe(
      "Search the web for real-time information. WaveSpeed default: false."
    ),
  generate_audio: z
    .boolean()
    .optional()
    .describe(
      "Generate native audio synchronized with the video. WaveSpeed default: true."
    ),
});

// google/gemini-omni-1.1-flash/text-to-video, from WaveSpeed's model catalog
// (GET /api/v3/models, read 2026-11-02).
export const WaveSpeedGoogleGeminiOmni1p1FlashTextToVideoRequestSchema =
  z.object({
    prompt: z
      .string()
      .describe("Text prompt describing the video to generate."),
    aspect_ratio: z
      .enum(["16:9", "9:16"])
      .optional()
      .describe("Aspect ratio of the video. WaveSpeed default: `16:9`."),
    resolution: z
      .enum(["360p", "720p", "1080p", "4k"])
      .optional()
      .describe("Resolution of the video. WaveSpeed default: `720p`."),
    duration: z
      .number()
      .int()
      .min(3)
      .max(10)
      .optional()
      .describe("Length of the video in seconds, 3-10. WaveSpeed default: 8."),
  });

// WaveSpeed model page, read 2026-11-18:
// https://wavespeed.ai/models/google/gemini-omni-1.2-flash/text-to-video
export const WaveSpeedGoogleGeminiOmni1p2FlashTextToVideoRequestSchema =
  z.object({
    prompt: z
      .string()
      .describe("Text prompt describing the video to generate."),
    aspect_ratio: z
      .enum(["16:9", "9:16"])
      .optional()
      .describe("Aspect ratio of the video. WaveSpeed default: `16:9`."),
    resolution: z
      .enum(["360p", "720p", "1080p", "4k"])
      .optional()
      .describe("Resolution of the video. WaveSpeed default: `720p`."),
    duration: z
      .number()
      .int()
      .min(3)
      .max(15)
      .optional()
      .describe("Length of the video in seconds, 3-15. WaveSpeed default: 8."),
  });

// minimax/h3/image-to-video, from WaveSpeed's model catalog
// (GET /api/v3/models, read 2026-11-02).
export const WaveSpeedMinimaxH3ImageToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .max(7000)
    .describe("Text description of the desired motion and scene."),
  image: z
    .string()
    .describe(
      "First frame: a public URL or Base64 data, 256-5760 px per side, aspect ratio 0.4-2.5."
    ),
  last_image: z
    .string()
    .optional()
    .describe("Last frame: a public URL or Base64 data."),
  resolution: z
    .enum(["768p", "2k"])
    .optional()
    .describe("Resolution of the video. WaveSpeed default: `768p`."),
  duration: z
    .number()
    .int()
    .min(4)
    .max(15)
    .optional()
    .describe("Length of the video in seconds, 4-15. WaveSpeed default: 5."),
});

// minimax/h3-highspeed/text-to-video, from WaveSpeed's model schema
// (GET /center/default/api/v1/model_schema/minimax/h3-highspeed/text-to-video,
// read 2026-12-17).
export const WaveSpeedMinimaxH3HighspeedTextToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(7000)
    .describe(
      "Text description of the video scene, action, camera movement, and style."
    ),
  aspect_ratio: z
    .enum(["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])
    .optional()
    .describe("Output aspect ratio. WaveSpeed default: `16:9`."),
  resolution: z
    .enum(["768p"])
    .optional()
    .describe("Output video resolution. WaveSpeed default: `768p`."),
  duration: z
    .number()
    .int()
    .min(4)
    .max(15)
    .optional()
    .describe("Output video duration in seconds, 4-15. WaveSpeed default: 5."),
});

// minimax/h3-highspeed/image-to-video, from WaveSpeed's model schema
// (GET /center/default/api/v1/model_schema/minimax/h3-highspeed/image-to-video,
// read 2026-12-17).
export const WaveSpeedMinimaxH3HighspeedImageToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(7000)
    .describe("Text description of the desired motion and scene."),
  image: z
    .string()
    .describe(
      "First-frame image URL or Base64 data. Supported image dimensions are 256-5760 pixels per side, with an aspect ratio between 0.4 and 2.5."
    ),
  last_image: z
    .string()
    .optional()
    .describe("Optional last-frame image URL or Base64 data."),
  resolution: z
    .enum(["768p"])
    .optional()
    .describe("Output video resolution. WaveSpeed default: `768p`."),
  duration: z
    .number()
    .int()
    .min(4)
    .max(15)
    .optional()
    .describe("Output video duration in seconds, 4-15. WaveSpeed default: 5."),
});

// minimax/h3-highspeed/reference-to-video, from WaveSpeed's model schema
// (GET /center/default/api/v1/model_schema/minimax/h3-highspeed/reference-to-video,
// read 2026-12-17). The field docs require at least one reference image or
// video (audio cannot be provided alone); the published schema cannot say so.
export const WaveSpeedMinimaxH3HighspeedReferenceToVideoRequestSchema = z
  .object({
    prompt: z
      .string()
      .min(1)
      .max(7000)
      .describe(
        "Text description of the desired video scene and interactions."
      ),
    reference_images: z
      .array(z.string())
      .max(9)
      .optional()
      .describe(
        "Up to 9 reference image URLs. At least one reference image or video is required. Images must be 256-5760 pixels per side, with a width-to-height ratio of 0.4-2.5."
      ),
    reference_videos: z
      .array(z.string())
      .max(3)
      .optional()
      .describe(
        "Up to 3 reference video URLs. Clips are adjusted to 2-15 seconds each, with a combined maximum of 15 seconds; longer clips are trimmed and shorter clips are extended. Use MP4 or MOV, up to 50 MB per file, 256-5760 pixels per side, width-to-height ratio 0.4-2.5, and 23.976-60 FPS. At least one image or video is required."
      ),
    reference_audios: z
      .array(z.string())
      .max(3)
      .optional()
      .describe(
        "Up to 3 optional WAV or MP3 reference audio URLs, up to 15 MB per file. Each clip must be 2-15 seconds, with a combined maximum of 15 seconds. Audio is not automatically trimmed and cannot be provided alone."
      ),
    aspect_ratio: z
      .enum(["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])
      .optional()
      .describe("Output aspect ratio. WaveSpeed default: `16:9`."),
    resolution: z
      .enum(["768p"])
      .optional()
      .describe("Output video resolution. WaveSpeed default: `768p`."),
    duration: z
      .number()
      .int()
      .min(4)
      .max(15)
      .optional()
      .describe(
        "Output video duration in seconds, 4-15. WaveSpeed default: 5."
      ),
  })
  .refine(
    ({ reference_images, reference_videos }) =>
      [reference_images, reference_videos].some(
        (list) => (list?.length ?? 0) > 0
      ),
    { message: "Supply at least one reference image or video." }
  );

// minimax/h3-lite/text-to-video, from WaveSpeed's model schema
// (GET /center/default/api/v1/model_schema/minimax/h3-lite/text-to-video,
// read 2026-12-17).
export const WaveSpeedMinimaxH3LiteTextToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(7000)
    .describe(
      "Text description of the video scene, action, camera movement, and style."
    ),
  aspect_ratio: z
    .enum(["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])
    .optional()
    .describe("Output aspect ratio. WaveSpeed default: `16:9`."),
  resolution: z
    .enum(["768p", "480p"])
    .optional()
    .describe("Output video resolution. WaveSpeed default: `768p`."),
  duration: z
    .number()
    .int()
    .min(4)
    .max(15)
    .optional()
    .describe("Output video duration in seconds, 4-15. WaveSpeed default: 5."),
});

// minimax/h3-lite/image-to-video, from WaveSpeed's model schema
// (GET /center/default/api/v1/model_schema/minimax/h3-lite/image-to-video,
// read 2026-12-17).
export const WaveSpeedMinimaxH3LiteImageToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(7000)
    .describe("Text description of the desired motion and scene."),
  image: z
    .string()
    .describe(
      "First-frame image URL or Base64 data. Supported image dimensions are 256-5760 pixels per side, with an aspect ratio between 0.4 and 2.5."
    ),
  last_image: z
    .string()
    .optional()
    .describe("Optional last-frame image URL or Base64 data."),
  resolution: z
    .enum(["768p", "480p"])
    .optional()
    .describe("Output video resolution. WaveSpeed default: `768p`."),
  duration: z
    .number()
    .int()
    .min(4)
    .max(15)
    .optional()
    .describe("Output video duration in seconds, 4-15. WaveSpeed default: 5."),
});

// minimax/h3-lite/reference-to-video, from WaveSpeed's model schema
// (GET /center/default/api/v1/model_schema/minimax/h3-lite/reference-to-video,
// read 2026-12-17). The field docs require at least one reference image or
// video (audio cannot be provided alone); the published schema cannot say so.
export const WaveSpeedMinimaxH3LiteReferenceToVideoRequestSchema = z
  .object({
    prompt: z
      .string()
      .min(1)
      .max(7000)
      .describe(
        "Text description of the desired video scene and interactions."
      ),
    reference_images: z
      .array(z.string())
      .max(9)
      .optional()
      .describe(
        "Up to 9 reference image URLs. At least one reference image or video is required. Images must be 256-5760 pixels per side, with a width-to-height ratio of 0.4-2.5."
      ),
    reference_videos: z
      .array(z.string())
      .max(3)
      .optional()
      .describe(
        "Up to 3 reference video URLs. Clips are adjusted to 2-15 seconds each, with a combined maximum of 15 seconds; longer clips are trimmed and shorter clips are extended. Use MP4 or MOV, up to 50 MB per file, 256-5760 pixels per side, width-to-height ratio 0.4-2.5, and 23.976-60 FPS. At least one image or video is required."
      ),
    reference_audios: z
      .array(z.string())
      .max(3)
      .optional()
      .describe(
        "Up to 3 optional WAV or MP3 reference audio URLs, up to 15 MB per file. Each clip must be 2-15 seconds, with a combined maximum of 15 seconds. Audio is not automatically trimmed and cannot be provided alone."
      ),
    aspect_ratio: z
      .enum(["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])
      .optional()
      .describe("Output aspect ratio. WaveSpeed default: `16:9`."),
    resolution: z
      .enum(["768p", "480p"])
      .optional()
      .describe("Output video resolution. WaveSpeed default: `768p`."),
    duration: z
      .number()
      .int()
      .min(4)
      .max(15)
      .optional()
      .describe(
        "Output video duration in seconds, 4-15. WaveSpeed default: 5."
      ),
  })
  .refine(
    ({ reference_images, reference_videos }) =>
      [reference_images, reference_videos].some(
        (list) => (list?.length ?? 0) > 0
      ),
    { message: "Supply at least one reference image or video." }
  );

// bytedance/seedance-2.5/image-to-video, from WaveSpeed's model catalog
// (GET /api/v3/models, read 2026-11-02; output_format added 2026-11-30).
export const WaveSpeedBytedanceSeedance2p5ImageToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .describe(
      "Describe the scene, action, camera movement, and mood for the video."
    ),
  image: z.string().describe("Public URL of the start frame."),
  last_image: z.string().optional().describe("Public URL of the last frame."),
  resolution: z
    .enum(["480p", "720p", "1080p", "4k"])
    .optional()
    .describe("Resolution of the video. WaveSpeed default: `720p`."),
  duration: z
    .number()
    .int()
    .min(4)
    .max(30)
    .optional()
    .describe("Length of the video in seconds, 4-30. WaveSpeed default: 5."),
  generate_audio: z
    .boolean()
    .optional()
    .describe(
      "Generate native audio synchronized with the video. WaveSpeed default: true."
    ),
  output_format: z
    .enum(["mp4", "mov"])
    .optional()
    .describe(
      "Container of the output video. `mov` is a QuickTime file with 4:4:4 video (H.264 up to 1080p, HEVC 10-bit at 4k) and uncompressed audio, for post-production. Some players cannot play it. WaveSpeed default: `mp4`."
    ),
});

// bytedance/seedance-2.5-flash/image-to-video, from WaveSpeed's model page
// and llms.txt, both read 2026-11-25.
export const WaveSpeedBytedanceSeedance2p5FlashImageToVideoRequestSchema =
  z.object({
    prompt: z
      .string()
      .describe(
        "Describe the scene, action, camera movement, and mood for the video."
      ),
    image: z
      .string()
      .describe("Start image URL to guide the video generation."),
    last_image: z
      .string()
      .optional()
      .describe("Last frame image URL for video continuation."),
    resolution: z
      .enum(["480p", "720p", "1080p", "4k"])
      .optional()
      .describe(
        "Output video resolution. 1080p and 4k are generated at 720p and upscaled. WaveSpeed default: `720p`."
      ),
    duration: z
      .number()
      .int()
      .min(4)
      .max(30)
      .optional()
      .describe("Length of the video in seconds, 4-30. WaveSpeed default: 5."),
    generate_audio: z
      .boolean()
      .optional()
      .describe(
        "Generate native audio synchronized with the video. WaveSpeed default: true."
      ),
    // mov at 1080p or 4k is refused upstream. This stays a ZodObject:
    // a superRefine would become ZodEffects and apicity describe would
    // drop the object shape.
    output_format: z
      .enum(["mp4", "mov"])
      .optional()
      .describe(
        "Container of the output video. `mov` is QuickTime H.264 4:4:4 with uncompressed audio and is not available at 1080p or 4k. WaveSpeed default: `mp4`."
      ),
  });

// bytedance/seedance-2.5-flash/image-to-video-spicy, from WaveSpeed's published
// schema (/center/default/api/v1/model_schema, read 2026-12-17). Unlike the
// plain image-to-video route, prompt is optional, resolution is 480p or 720p
// only, output_format is absent, and seed is supported.
export const WaveSpeedBytedanceSeedance2p5FlashImageToVideoSpicyRequestSchema =
  z.object({
    image: z
      .string()
      .min(1)
      .describe("Start image URL to guide the video generation."),
    prompt: z
      .string()
      .optional()
      .describe(
        "Optional prompt describing the scene, action, camera movement, and mood for the video."
      ),
    last_image: z
      .string()
      .min(1)
      .optional()
      .describe("Last frame image URL for video continuation."),
    resolution: z
      .enum(["480p", "720p"])
      .optional()
      .describe("Output video resolution. WaveSpeed default: `720p`."),
    duration: z
      .number()
      .int()
      .min(4)
      .max(30)
      .optional()
      .describe("Length of the video in seconds, 4-30. WaveSpeed default: 5."),
    generate_audio: z
      .boolean()
      .optional()
      .describe(
        "Generate native audio synchronized with the output video. WaveSpeed default: true. Audio does not change the price."
      ),
    seed: z
      .number()
      .int()
      .optional()
      .describe(
        "Random seed for generation. -1 means a random seed will be used."
      ),
  });

// bytedance/seedance-2.5-flash/image-to-video-turbo, from WaveSpeed's published
// schema (/center/default/api/v1/model_schema, read 2026-12-17). Unlike the
// plain image-to-video route, resolution is 720p or 1080p only (generated at
// 480p and upscaled) and output_format is absent.
export const WaveSpeedBytedanceSeedance2p5FlashImageToVideoTurboRequestSchema =
  z.object({
    prompt: z
      .string()
      .describe(
        "Describe the scene, action, camera movement, and mood for the video."
      ),
    image: z
      .string()
      .describe("Start image URL to guide the video generation."),
    last_image: z
      .string()
      .optional()
      .describe("Last frame image URL for video continuation."),
    resolution: z
      .enum(["720p", "1080p"])
      .optional()
      .describe(
        "Output video resolution. The video is generated at 480p and upscaled. WaveSpeed default: `720p`."
      ),
    duration: z
      .number()
      .int()
      .min(4)
      .max(30)
      .optional()
      .describe("Length of the video in seconds, 4-30. WaveSpeed default: 5."),
    generate_audio: z
      .boolean()
      .optional()
      .describe(
        "Generate native audio synchronized with the output video. WaveSpeed default: true. Audio does not change the price."
      ),
  });

// bytedance/seedance-2.5-flash/motion-control, from WaveSpeed's published
// schema (/center/default/api/v1/model_schema, read 2026-12-17). Both
// reference_images and prompt are optional there, but the field docs require
// at least one reference image or a prompt describing the replacement
// character. There is no duration field: output follows the reference video's
// length (clamped to 4-30 s for billing).
export const WaveSpeedBytedanceSeedance2p5FlashMotionControlRequestSchema = z
  .object({
    video: z
      .string()
      .describe(
        "URL of the motion reference video, 4-30 s. Only the first 30 s of a longer video are used, and a shorter video is billed as 4 s; the result follows its duration, camera and background."
      ),
    reference_images: z
      .array(z.string())
      .max(10)
      .optional()
      .describe(
        "Public URLs of up to 10 reference images. The first image is the character performing the motion; extra images supply outfit, props or a location. Without an image, describe the character in prompt."
      ),
    prompt: z
      .string()
      .optional()
      .describe(
        "Optional extra direction for the result. Required when no reference image is given: describe the character who replaces the person in the video."
      ),
    resolution: z
      .enum(["480p", "720p", "1080p"])
      .optional()
      .describe(
        "Output video resolution. 1080p is generated at 720p and upscaled. WaveSpeed default: `720p`."
      ),
    generate_audio: z
      .boolean()
      .optional()
      .describe(
        "Generate native audio for the output; false keeps the reference video's audio track. WaveSpeed default: true. Audio does not change the price."
      ),
  })
  .refine(
    ({ reference_images, prompt }) =>
      (reference_images?.length ?? 0) > 0 || Boolean(prompt?.trim().length),
    {
      message:
        "Supply at least one reference image or describe the character in prompt.",
    }
  );

// bytedance/seedance-2.5-flash/reference-to-video, from WaveSpeed's model
// catalog (GET /api/v3/models) and llms.txt, both read 2026-11-25.
export const WaveSpeedBytedanceSeedance2p5FlashReferenceToVideoRequestSchema =
  z.object({
    prompt: z
      .string()
      .describe(
        "Describe the scene, action, camera movement, and mood for the video. Refer to the references as @Image 1, @Video 1, @Audio 1, in upload order."
      ),
    reference_images: z
      .array(z.string())
      .max(10)
      .optional()
      .describe(
        "Public URLs of up to 10 images that keep characters, products, or scenes consistent. Provide at least one reference; with none, the request runs as text-to-video."
      ),
    reference_videos: z
      .array(z.string())
      .max(5)
      .optional()
      .describe(
        "Public URLs of up to 5 reference videos, at most 30 s in all. They bill by their length."
      ),
    reference_audios: z
      .array(z.string())
      .max(5)
      .optional()
      .describe(
        "Public URLs of up to 5 reference audio clips, at most 30 s in all."
      ),
    aspect_ratio: z
      .enum(["16:9", "9:16", "4:3", "3:4", "1:1", "21:9"])
      .optional()
      .describe("Aspect ratio of the video. WaveSpeed default: `16:9`."),
    resolution: z
      .enum(["480p", "720p", "1080p", "4k"])
      .optional()
      .describe(
        "Output video resolution. 1080p and 4k are generated at 720p and upscaled. WaveSpeed default: `720p`."
      ),
    duration: z
      .number()
      .int()
      .min(4)
      .max(30)
      .optional()
      .describe("Length of the video in seconds, 4-30. WaveSpeed default: 5."),
    generate_audio: z
      .boolean()
      .optional()
      .describe(
        "Generate native audio synchronized with the video. WaveSpeed default: true."
      ),
    // mov at 1080p or 4k is refused upstream. This stays a ZodObject:
    // a superRefine would become ZodEffects and apicity describe would
    // drop the object shape.
    output_format: z
      .enum(["mp4", "mov"])
      .optional()
      .describe(
        "Container of the output video. `mov` is QuickTime H.264 4:4:4 with uncompressed audio and is not available at 1080p or 4k. WaveSpeed default: `mp4`."
      ),
  });

// bytedance/seedance-2.6/image-to-video, from WaveSpeed's published model
// schema and llms.txt, both read 2026-12-23. No 480p tier on 2.6.
export const WaveSpeedBytedanceSeedance2p6ImageToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .describe(
      "Describe the scene, action, camera movement, and mood for the video."
    ),
  image: z.string().describe("Start image URL to guide the video generation."),
  last_image: z
    .string()
    .optional()
    .describe("Last frame image URL for video continuation."),
  resolution: z
    .enum(["720p", "1080p", "4k"])
    .optional()
    .describe("Output video resolution. WaveSpeed default: `720p`."),
  duration: z
    .number()
    .int()
    .min(4)
    .max(30)
    .optional()
    .describe("Length of the video in seconds, 4-30. WaveSpeed default: `5`."),
  generate_audio: z
    .boolean()
    .optional()
    .describe(
      "Generate native audio synchronized with the video. WaveSpeed default: `true`."
    ),
  output_format: z
    .enum(["mp4", "mov"])
    .optional()
    .describe(
      "Container of the output video. `mov` is a QuickTime file with 4:4:4 video (H.264 at 720p, HEVC 10-bit at 1080p and 4k) and uncompressed audio, which some players cannot play. WaveSpeed default: `mp4`."
    ),
});

// bytedance/seedance-2.6/reference-to-video, from WaveSpeed's published model
// schema and llms.txt, both read 2026-12-23. No 480p tier on 2.6.
export const WaveSpeedBytedanceSeedance2p6ReferenceToVideoRequestSchema =
  z.object({
    prompt: z
      .string()
      .describe(
        "Describe the scene, action, camera movement, and mood for the video. Refer to reference media as `@Image 1`, `@Video 1`, `@Audio 1` (in upload order) and say what each is for."
      ),
    reference_images: z
      .array(z.string())
      .max(30)
      .optional()
      .describe(
        "Reference image URLs, up to 30, to keep characters, products, or scenes consistent and to guide style and composition. Provide at least one reference image, video, or audio; with none, the request runs as text-to-video."
      ),
    reference_videos: z
      .array(z.string())
      .max(10)
      .optional()
      .describe(
        "Reference video URLs, up to 10 and 30 seconds in all, for motion, camera work, or a character to follow. They change the rate and bill by their length."
      ),
    reference_audios: z
      .array(z.string())
      .max(10)
      .optional()
      .describe(
        "Reference audio URLs, up to 10 and 30 seconds in all, for voice, music, or sound style."
      ),
    aspect_ratio: z
      .enum(["16:9", "9:16", "4:3", "3:4", "1:1", "21:9"])
      .optional()
      .describe(
        "Aspect ratio of the generated video. WaveSpeed default: `16:9`."
      ),
    resolution: z
      .enum(["720p", "1080p", "4k"])
      .optional()
      .describe("Output video resolution. WaveSpeed default: `720p`."),
    duration: z
      .number()
      .int()
      .min(4)
      .max(30)
      .optional()
      .describe(
        "Length of the video in seconds, 4-30. WaveSpeed default: `5`."
      ),
    generate_audio: z
      .boolean()
      .optional()
      .describe(
        "Generate native audio synchronized with the video. WaveSpeed default: `true`."
      ),
    output_format: z
      .enum(["mp4", "mov"])
      .optional()
      .describe(
        "Container of the output video. `mov` is a QuickTime file with 4:4:4 video (H.264 at 720p, HEVC 10-bit at 1080p and 4k) and uncompressed audio, which some players cannot play. WaveSpeed default: `mp4`."
      ),
  });

// bytedance/seedance-2.6/video-edit, from WaveSpeed's published model
// schema and llms.txt, both read 2026-12-23. No 480p tier on 2.6.
export const WaveSpeedBytedanceSeedance2p6VideoEditRequestSchema = z.object({
  prompt: z
    .string()
    .describe("Describe the edit you want applied to the input video."),
  video: z
    .string()
    .describe(
      "URL of the input video to edit. Videos longer than 30 s are trimmed to 30 s; videos shorter than 4 s are padded to 4 s."
    ),
  reference_images: z
    .array(z.string())
    .max(30)
    .optional()
    .describe(
      "Reference image URLs, up to 30, to guide the edit (subject identity, style, etc.)."
    ),
  reference_audios: z
    .array(z.string())
    .max(10)
    .optional()
    .describe("Reference audio URLs, up to 10, to guide audio generation."),
  resolution: z
    .enum(["720p", "1080p", "4k"])
    .optional()
    .describe("Output video resolution. WaveSpeed default: `720p`."),
  generate_audio: z
    .boolean()
    .optional()
    .describe(
      "Generate native audio for the edited output; `false` keeps the input video's audio track instead. WaveSpeed default: `true`."
    ),
  output_format: z
    .enum(["mp4", "mov"])
    .optional()
    .describe(
      "Container of the output video. `mov` is a QuickTime file with 4:4:4 video (H.264 at 720p, HEVC 10-bit at 1080p and 4k) and uncompressed audio, which some players cannot play. WaveSpeed default: `mp4`."
    ),
});

// bytedance/seedance-2.6-flash/image-to-video, from WaveSpeed's published model
// schema and llms.txt, both read 2026-12-23. No 480p tier on 2.6; Flash has no 4k.
export const WaveSpeedBytedanceSeedance2p6FlashImageToVideoRequestSchema =
  z.object({
    prompt: z
      .string()
      .describe(
        "Describe the scene, action, camera movement, and mood for the video."
      ),
    image: z
      .string()
      .describe("Start image URL to guide the video generation."),
    last_image: z
      .string()
      .optional()
      .describe("Last frame image URL for video continuation."),
    resolution: z
      .enum(["720p", "1080p"])
      .optional()
      .describe("Output video resolution. WaveSpeed default: `720p`."),
    duration: z
      .number()
      .int()
      .min(4)
      .max(30)
      .optional()
      .describe(
        "Length of the video in seconds, 4-30. WaveSpeed default: `5`."
      ),
    generate_audio: z
      .boolean()
      .optional()
      .describe(
        "Generate native audio synchronized with the video. WaveSpeed default: `true`."
      ),
    output_format: z
      .enum(["mp4", "mov"])
      .optional()
      .describe(
        "Container of the output video. `mov` is a QuickTime file with 4:4:4 video (H.264 at 720p, HEVC 10-bit at 1080p) and uncompressed audio, which some players cannot play. WaveSpeed default: `mp4`."
      ),
  });

// bytedance/seedance-2.6-flash/reference-to-video, from WaveSpeed's published model
// schema and llms.txt, both read 2026-12-23. No 480p tier on 2.6; Flash has no 4k.
export const WaveSpeedBytedanceSeedance2p6FlashReferenceToVideoRequestSchema =
  z.object({
    prompt: z
      .string()
      .describe(
        "Describe the scene, action, camera movement, and mood for the video. Refer to reference media as `@Image 1`, `@Video 1`, `@Audio 1` (in upload order) and say what each is for."
      ),
    reference_images: z
      .array(z.string())
      .max(10)
      .optional()
      .describe(
        "Reference image URLs, up to 10, to keep characters, products, or scenes consistent and to guide style and composition. Provide at least one reference image, video, or audio; with none, the request runs as text-to-video."
      ),
    reference_videos: z
      .array(z.string())
      .max(5)
      .optional()
      .describe(
        "Reference video URLs, up to 5 and 30 seconds in all, for motion, camera work, or a character to follow. They change the rate and bill by their length."
      ),
    reference_audios: z
      .array(z.string())
      .max(5)
      .optional()
      .describe(
        "Reference audio URLs, up to 5 and 30 seconds in all, for voice, music, or sound style."
      ),
    aspect_ratio: z
      .enum(["16:9", "9:16", "4:3", "3:4", "1:1", "21:9"])
      .optional()
      .describe(
        "Aspect ratio of the generated video. WaveSpeed default: `16:9`."
      ),
    resolution: z
      .enum(["720p", "1080p"])
      .optional()
      .describe("Output video resolution. WaveSpeed default: `720p`."),
    duration: z
      .number()
      .int()
      .min(4)
      .max(30)
      .optional()
      .describe(
        "Length of the video in seconds, 4-30. WaveSpeed default: `5`."
      ),
    generate_audio: z
      .boolean()
      .optional()
      .describe(
        "Generate native audio synchronized with the video. WaveSpeed default: `true`."
      ),
    output_format: z
      .enum(["mp4", "mov"])
      .optional()
      .describe(
        "Container of the output video. `mov` is a QuickTime file with 4:4:4 video (H.264 at 720p, HEVC 10-bit at 1080p) and uncompressed audio, which some players cannot play. WaveSpeed default: `mp4`."
      ),
  });

// bytedance/seedance-2.6-flash/video-edit, from WaveSpeed's published model
// schema and llms.txt, both read 2026-12-23. No 480p tier on 2.6; Flash has no 4k.
export const WaveSpeedBytedanceSeedance2p6FlashVideoEditRequestSchema =
  z.object({
    prompt: z
      .string()
      .describe("Describe the edit you want applied to the input video."),
    video: z
      .string()
      .describe(
        "URL of the input video to edit. Videos longer than 30 s are trimmed to 30 s; videos shorter than 4 s are padded to 4 s."
      ),
    reference_images: z
      .array(z.string())
      .max(10)
      .optional()
      .describe(
        "Reference image URLs, up to 10, to guide the edit (subject identity, style, etc.)."
      ),
    reference_audios: z
      .array(z.string())
      .max(5)
      .optional()
      .describe("Reference audio URLs, up to 5, to guide audio generation."),
    resolution: z
      .enum(["720p", "1080p"])
      .optional()
      .describe("Output video resolution. WaveSpeed default: `720p`."),
    generate_audio: z
      .boolean()
      .optional()
      .describe(
        "Generate native audio for the edited output; `false` keeps the input video's audio track instead. WaveSpeed default: `true`."
      ),
    output_format: z
      .enum(["mp4", "mov"])
      .optional()
      .describe(
        "Container of the output video. `mov` is a QuickTime file with 4:4:4 video (H.264 at 720p, HEVC 10-bit at 1080p) and uncompressed audio, which some players cannot play. WaveSpeed default: `mp4`."
      ),
  });

// bytedance/seedance-2.6/video-extend, from WaveSpeed's published model
// schema and llms.txt, both read 2026-12-23. No 480p tier on 2.6.
export const WaveSpeedBytedanceSeedance2p6VideoExtendRequestSchema = z.object({
  prompt: z
    .string()
    .describe(
      "Describe the cinematic continuation: action, camera movement, lighting, mood."
    ),
  video: z
    .string()
    .describe(
      "URL of the input video to extend. The last 30 seconds serve as context, and the new footage continues from the ending."
    ),
  resolution: z
    .enum(["720p", "1080p", "4k"])
    .optional()
    .describe(
      "Output resolution of the new segment. WaveSpeed default: `720p`."
    ),
  duration: z
    .number()
    .int()
    .min(4)
    .max(30)
    .optional()
    .describe(
      "Length in seconds of the new segment to append, 4-30. WaveSpeed default: `5`."
    ),
  generate_audio: z
    .boolean()
    .optional()
    .describe(
      "Generate native audio synchronized with the video. WaveSpeed default: `true`."
    ),
});

// bytedance/seedance-2.6-flash/video-extend, from WaveSpeed's published model
// schema and llms.txt, both read 2026-12-23. No 480p tier on 2.6; Flash has no 4k.
export const WaveSpeedBytedanceSeedance2p6FlashVideoExtendRequestSchema =
  z.object({
    prompt: z
      .string()
      .describe(
        "Describe the cinematic continuation: action, camera movement, lighting, mood."
      ),
    video: z
      .string()
      .describe(
        "URL of the input video to extend. The last 30 seconds serve as context, and the new footage continues from the ending."
      ),
    resolution: z
      .enum(["720p", "1080p"])
      .optional()
      .describe(
        "Output resolution of the new segment. WaveSpeed default: `720p`."
      ),
    duration: z
      .number()
      .int()
      .min(4)
      .max(30)
      .optional()
      .describe(
        "Length in seconds of the new segment to append, 4-30. WaveSpeed default: `5`."
      ),
    generate_audio: z
      .boolean()
      .optional()
      .describe(
        "Generate native audio synchronized with the video. WaveSpeed default: `true`."
      ),
  });

// bytedance/seedance-2.6/text-to-video, from WaveSpeed's published model
// schema and llms.txt, both read 2026-12-23. No 480p tier on 2.6.
export const WaveSpeedBytedanceSeedance2p6TextToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .describe(
      "Describe the scene, action, camera movement, and mood for the video."
    ),
  reference_images: z
    .array(z.string())
    .max(30)
    .optional()
    .describe(
      "Reference image URLs, up to 30, to guide visual style, characters, or scene composition."
    ),
  reference_videos: z
    .array(z.string())
    .max(10)
    .optional()
    .describe(
      "Reference video URLs, up to 10 and 30 seconds in all. They change the rate and bill by their length."
    ),
  reference_audios: z
    .array(z.string())
    .max(10)
    .optional()
    .describe("Reference audio URLs, up to 10 and 30 seconds in all."),
  aspect_ratio: z
    .enum(["16:9", "9:16", "4:3", "3:4", "1:1", "21:9"])
    .optional()
    .describe(
      "Aspect ratio of the generated video. WaveSpeed default: `16:9`."
    ),
  resolution: z
    .enum(["720p", "1080p", "4k"])
    .optional()
    .describe("Output video resolution. WaveSpeed default: `720p`."),
  duration: z
    .number()
    .int()
    .min(4)
    .max(30)
    .optional()
    .describe("Length of the video in seconds, 4-30. WaveSpeed default: `5`."),
  generate_audio: z
    .boolean()
    .optional()
    .describe(
      "Generate native audio synchronized with the video. WaveSpeed default: `true`."
    ),
  output_format: z
    .enum(["mp4", "mov"])
    .optional()
    .describe(
      "Container of the output video. `mov` is a QuickTime file with 4:4:4 video (H.264 at 720p, HEVC 10-bit at 1080p and 4k) and uncompressed audio, which some players cannot play. WaveSpeed default: `mp4`."
    ),
});

// bytedance/seedance-2.6-flash/text-to-video, from WaveSpeed's published model
// schema and llms.txt, both read 2026-12-23. No 480p tier on 2.6; Flash has no 4k.
export const WaveSpeedBytedanceSeedance2p6FlashTextToVideoRequestSchema =
  z.object({
    prompt: z
      .string()
      .describe(
        "Describe the scene, action, camera movement, and mood for the video."
      ),
    reference_images: z
      .array(z.string())
      .max(10)
      .optional()
      .describe(
        "Reference image URLs, up to 10, to guide visual style, characters, or scene composition."
      ),
    reference_videos: z
      .array(z.string())
      .max(5)
      .optional()
      .describe(
        "Reference video URLs, up to 5 and 30 seconds in all. They change the rate and bill by their length."
      ),
    reference_audios: z
      .array(z.string())
      .max(5)
      .optional()
      .describe("Reference audio URLs, up to 5 and 30 seconds in all."),
    aspect_ratio: z
      .enum(["16:9", "9:16", "4:3", "3:4", "1:1", "21:9"])
      .optional()
      .describe(
        "Aspect ratio of the generated video. WaveSpeed default: `16:9`."
      ),
    resolution: z
      .enum(["720p", "1080p"])
      .optional()
      .describe("Output video resolution. WaveSpeed default: `720p`."),
    duration: z
      .number()
      .int()
      .min(4)
      .max(30)
      .optional()
      .describe(
        "Length of the video in seconds, 4-30. WaveSpeed default: `5`."
      ),
    generate_audio: z
      .boolean()
      .optional()
      .describe(
        "Generate native audio synchronized with the video. WaveSpeed default: `true`."
      ),
    output_format: z
      .enum(["mp4", "mov"])
      .optional()
      .describe(
        "Container of the output video. `mov` is a QuickTime file with 4:4:4 video (H.264 at 720p, HEVC 10-bit at 1080p) and uncompressed audio, which some players cannot play. WaveSpeed default: `mp4`."
      ),
  });

// google/gemini-omni-1.1-flash/image-to-video, from WaveSpeed's model catalog
// (GET /api/v3/models, read 2026-11-02).
export const WaveSpeedGoogleGeminiOmni1p1FlashImageToVideoRequestSchema =
  z.object({
    image: z.string().describe("Public URL of the image to animate."),
    last_image: z
      .string()
      .optional()
      .describe(
        "Public URL of an end frame; the video then runs from the first image to it."
      ),
    prompt: z
      .string()
      .describe("Text prompt describing how the image should be animated."),
    aspect_ratio: z
      .enum(["16:9", "9:16"])
      .optional()
      .describe("Aspect ratio of the video. WaveSpeed default: `16:9`."),
    resolution: z
      .enum(["360p", "720p", "1080p", "4k"])
      .optional()
      .describe("Resolution of the video. WaveSpeed default: `720p`."),
    duration: z
      .number()
      .int()
      .min(3)
      .max(10)
      .optional()
      .describe("Length of the video in seconds, 3-10. WaveSpeed default: 8."),
  });

// alibaba/wan-3.0/image-to-video, from WaveSpeed's model catalog
// (GET /api/v3/models, read 2026-11-02).
export const WaveSpeedAlibabaWan3p0ImageToVideoRequestSchema = z.object({
  prompt: z.string().describe("The positive prompt for the generation."),
  image: z
    .string()
    .describe("First frame: a public URL or Base64-encoded data."),
  last_image: z
    .string()
    .optional()
    .describe("Last frame: a public URL or Base64-encoded data."),
  resolution: z
    .enum(["480p", "720p", "1080p"])
    .optional()
    .describe("Resolution of the video. WaveSpeed default: `720p`."),
  aspect_ratio: z
    .enum(["16:9", "9:16", "1:1", "4:3", "3:4"])
    .optional()
    .describe(
      "Aspect ratio of the video. Omitted, WaveSpeed adapts it to the input image."
    ),
  duration: z
    .number()
    .int()
    .min(2)
    .max(30)
    .optional()
    .describe("Length of the video in seconds, 2-30. WaveSpeed default: 5."),
  enable_prompt_expansion: z
    .boolean()
    .optional()
    .describe(
      "Let WaveSpeed's prompt optimizer rewrite the prompt. WaveSpeed default: false."
    ),
  generate_audio: z
    .boolean()
    .optional()
    .describe("Generate an audio track. WaveSpeed default: true."),
  seed: z
    .number()
    .int()
    .optional()
    .describe("Random seed; -1 picks a random one."),
});

export const WaveSpeedAlibabaWan3p0PrimeImageToVideoRequestSchema =
  WaveSpeedAlibabaWan3p0ImageToVideoRequestSchema.extend({
    seed: z
      .number()
      .int()
      .min(-1)
      .max(2147483647)
      .optional()
      .describe("Seed from 0 to 2147483647. Use -1 to choose a random seed."),
  });

export const WaveSpeedAlibabaWan3p0ImageToVideoSpicyRequestSchema =
  WaveSpeedAlibabaWan3p0ImageToVideoRequestSchema.extend({
    prompt: z
      .string()
      .optional()
      .describe("Optional description of the scene, motion and mood."),
  });

export const WaveSpeedAlibabaWan3p0PrimeImageToVideoSpicyRequestSchema =
  WaveSpeedAlibabaWan3p0ImageToVideoSpicyRequestSchema;

export const WaveSpeedAlibabaWan3p0PrimeTextToVideoRequestSchema =
  WaveSpeedAlibabaWan3p0TextToVideoRequestSchema.extend({
    seed: WaveSpeedAlibabaWan3p0PrimeImageToVideoRequestSchema.shape.seed,
  });

// bytedance/seedance-2.0/image-to-video, from WaveSpeed's model catalog
// (GET /api/v3/models, read 2026-11-02).
export const WaveSpeedBytedanceSeedance2p0ImageToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .describe(
      "Describe the scene, action, camera movement, and mood for the video."
    ),
  image: z.string().describe("Public URL of the start frame."),
  last_image: z.string().optional().describe("Public URL of the last frame."),
  aspect_ratio: z
    .enum(["16:9", "9:16", "4:3", "3:4", "1:1", "21:9"])
    .optional()
    .describe(
      "Aspect ratio of the video. Omitted, WaveSpeed adapts it to the input image."
    ),
  resolution: z
    .enum(["480p", "720p", "1080p", "4k"])
    .optional()
    .describe("Resolution of the video. WaveSpeed default: `720p`."),
  duration: z
    .number()
    .int()
    .min(4)
    .max(15)
    .optional()
    .describe("Length of the video in seconds, 4-15. WaveSpeed default: 5."),
  enable_web_search: z
    .boolean()
    .optional()
    .describe(
      "Search the web for real-time information. WaveSpeed default: false."
    ),
  generate_audio: z
    .boolean()
    .optional()
    .describe(
      "Generate native audio synchronized with the video. WaveSpeed default: true."
    ),
});

// black-forest-labs/flux-3/image-to-video, from WaveSpeed's model catalog
// (GET /api/v3/models, read 2026-11-02).
export const WaveSpeedBlackForestLabsFlux3ImageToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .describe("The text prompt describing the video you want to generate."),
  image: z
    .string()
    .describe(
      "Public URL of the image the video starts from (PNG, JPEG or WebP)."
    ),
  aspect_ratio: z
    .enum(["21:9", "2:1", "16:9", "4:3", "1:1", "3:4", "9:16"])
    .optional()
    .describe("Aspect ratio of the video."),
  resolution: z
    .enum(["720p", "1080p"])
    .optional()
    .describe("Resolution of the video. WaveSpeed default: `720p`."),
  duration: z
    .number()
    .int()
    .min(5)
    .max(20)
    .optional()
    .describe("Length of the video in seconds, 5-20. WaveSpeed default: 5."),
  generate_audio: z
    .boolean()
    .optional()
    .describe("Generate an audio track. WaveSpeed default: true."),
});

// black-forest-labs/flux-3.1-image/text-to-image, from WaveSpeed's model
// catalog (GET /api/v3/models and model_schema, read 2026-12-06).
export const WaveSpeedBlackForestLabsFlux3p1ImageBoxSchema = z.object({
  x_min: z
    .number()
    .min(0)
    .max(1)
    .describe("Left edge, as a fraction of the width (0 to 1)."),
  y_min: z
    .number()
    .min(0)
    .max(1)
    .describe("Top edge, as a fraction of the height (0 to 1)."),
  x_max: z
    .number()
    .min(0)
    .max(1)
    .describe("Right edge, as a fraction of the width (0 to 1)."),
  y_max: z
    .number()
    .min(0)
    .max(1)
    .describe("Bottom edge, as a fraction of the height (0 to 1)."),
});

export const WaveSpeedBlackForestLabsFlux3p1ImageBoundingBoxSchema = z.object({
  id: z
    .string()
    .max(64)
    .optional()
    .describe(
      "A short name for the element. Refer to it in the prompt as <id>."
    ),
  description: z.string().max(1000).optional().describe("What the element is."),
  box: WaveSpeedBlackForestLabsFlux3p1ImageBoxSchema.describe(
    "Where the element goes in the output image."
  ),
});

export const WaveSpeedBlackForestLabsFlux3p1ImageTextToImageRequestSchema =
  z.object({
    prompt: z
      .string()
      .min(1)
      .describe(
        "Describe the subject, composition, lighting, style, and any text to include. Refer to a bounding box element as <id>."
      ),
    bounding_boxes: z
      .array(WaveSpeedBlackForestLabsFlux3p1ImageBoundingBoxSchema)
      .max(32)
      .optional()
      .describe(
        "Optional layout: up to 32 elements, each placed in a box. Coordinates are fractions of the image from its top-left corner (0 to 1)."
      ),
    aspect_ratio: z
      .enum([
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
      .optional()
      .describe("The aspect ratio of the generated image. Defaults to 1:1."),
    resolution: z
      .enum(["1k", "2k", "4k"])
      .optional()
      .describe(
        "Output resolution tier. Higher tiers cost more and take longer. WaveSpeed defaults to 1k."
      ),
    mode: z
      .enum(["quality", "fast"])
      .optional()
      .describe(
        "quality gives the most detail and the best text; fast is quicker and costs less. WaveSpeed defaults to quality."
      ),
    output_format: z
      .enum(["jpeg", "png"])
      .optional()
      .describe(
        "The format of the generated image. WaveSpeed defaults to jpeg."
      ),
  });

// black-forest-labs/flux-3.1-image/edit, from WaveSpeed's model catalog
// (GET /api/v3/models and model_schema, read 2026-12-06).
export const WaveSpeedBlackForestLabsFlux3p1ImageEditBoundingBoxSchema = z
  .object({
    id: z
      .string()
      .max(64)
      .optional()
      .describe(
        "A short name for the element. Refer to it in the prompt as <id>."
      ),
    description: z
      .string()
      .max(1000)
      .optional()
      .describe("What the element is."),
    box: WaveSpeedBlackForestLabsFlux3p1ImageBoxSchema.optional().describe(
      "Where the element goes in the output image. Leave it out, with a source, to remove the element."
    ),
    source_image: z
      .number()
      .int()
      .min(1)
      .max(10)
      .optional()
      .describe(
        "The number of the input image the element is taken from, starting at 1."
      ),
    source_box:
      WaveSpeedBlackForestLabsFlux3p1ImageBoxSchema.optional().describe(
        "Where the element is in that input image."
      ),
  })
  .refine(
    ({ source_image, source_box }) =>
      (source_image === undefined) === (source_box === undefined),
    {
      path: ["source_box"],
      message: "source_image and source_box must be paired.",
    }
  )
  .refine(
    ({ box, source_image, source_box }) =>
      box !== undefined ||
      (source_image !== undefined && source_box !== undefined),
    {
      path: ["box"],
      message:
        "Provide a target box, a paired source_image and source_box, or both.",
    }
  );

export const WaveSpeedBlackForestLabsFlux3p1ImageEditRequestSchema = z
  .object({
    prompt: z
      .string()
      .min(1)
      .describe(
        "Describe the changes. Refer to input images by their order, such as image 1 or image 2, and to a bounding box element as <id>."
      ),
    images: z
      .array(z.string().min(1))
      .min(1)
      .max(10)
      .describe(
        "Upload 1-10 input images in reference order (1-9 with a mask). Each must be at least 256 pixels per dimension and at most 4 megapixels. Omit aspect_ratio to follow the first image."
      ),
    mask_image: z
      .string()
      .min(1)
      .optional()
      .describe(
        "Optional mask for the first input image: white areas are edited, black areas are kept. It must have the first image's aspect ratio. With a mask, at most 9 input images, and aspect_ratio cannot be set."
      ),
    bounding_boxes: z
      .array(WaveSpeedBlackForestLabsFlux3p1ImageEditBoundingBoxSchema)
      .max(32)
      .optional()
      .describe(
        "Optional layout: up to 32 elements, each placed in a box. Coordinates are fractions of the image from its top-left corner (0 to 1). An element can also be taken from a box in one of the input images."
      ),
    aspect_ratio: z
      .enum([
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
      .optional()
      .describe(
        "The aspect ratio of the generated image. If not specified, it is determined automatically from the first input image. Cannot be set together with mask_image."
      ),
    resolution: z
      .enum(["1k", "2k", "4k"])
      .optional()
      .describe(
        "Output resolution tier. Higher tiers cost more and take longer. WaveSpeed defaults to 1k."
      ),
    mode: z
      .enum(["quality", "fast"])
      .optional()
      .describe(
        "quality gives the most detail and the best text; fast is quicker and costs less. WaveSpeed defaults to quality."
      ),
    output_format: z
      .enum(["jpeg", "png"])
      .optional()
      .describe(
        "The format of the generated image. WaveSpeed defaults to jpeg."
      ),
  })
  .refine(({ mask_image, images }) => !mask_image || images.length <= 9, {
    path: ["images"],
    message: "With a mask_image, at most 9 input images may be provided.",
  })
  .refine(
    ({ mask_image, aspect_ratio }) => !mask_image || aspect_ratio === undefined,
    {
      path: ["aspect_ratio"],
      message: "aspect_ratio cannot be set together with mask_image.",
    }
  );

// x-ai/grok-imagine-video-v1.5/image-to-video, from WaveSpeed's model catalog
// (GET /api/v3/models, read 2026-11-02).
export const WaveSpeedXAiGrokImagineVideoV1p5ImageToVideoRequestSchema =
  z.object({
    prompt: z
      .string()
      .describe(
        "Text description of the desired motion, camera movement, and scene."
      ),
    image: z.string().describe("Public URL of the image to animate."),
    duration: z
      .number()
      .int()
      .min(1)
      .max(15)
      .optional()
      .describe("Length of the video in seconds, 1-15. WaveSpeed default: 6."),
    resolution: z
      .enum(["480p", "720p", "1080p"])
      .optional()
      .describe("Resolution of the video. WaveSpeed default: `720p`."),
  });

// alibaba/happyhorse-1.1/image-to-video, from WaveSpeed's model catalog
// (GET /api/v3/models, read 2026-11-02).
export const WaveSpeedAlibabaHappyhorse1p1ImageToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .max(2500)
    .describe("Text prompt guiding the animation, up to 2500 characters."),
  image: z
    .string()
    .describe(
      "Public URL of the first frame: JPEG, PNG, BMP or WebP, at least 300 px, aspect ratio 1:2.5-2.5:1, at most 10 MB."
    ),
  resolution: z
    .enum(["480p", "720p", "1080p"])
    .optional()
    .describe("Resolution of the video. WaveSpeed default: `720p`."),
  duration: z
    .number()
    .int()
    .min(3)
    .max(15)
    .optional()
    .describe("Length of the video in seconds, 3-15. WaveSpeed default: 5."),
  seed: z.number().int().optional().describe("Random seed."),
});

// alibaba/happywan/image-to-video, from WaveSpeed's published schema
// (/center/default/api/v1/model_schema, read 2026-12-15). Both frames are
// optional there, but the field docs require at least one of them.
export const WaveSpeedAlibabaHappywanImageToVideoRequestSchema = z
  .object({
    prompt: z.string().describe("Text prompt guiding the animation."),
    image: z
      .string()
      .min(1)
      .optional()
      .describe(
        "First frame: a public URL or Base64-encoded image. Supply image, last_image or both."
      ),
    last_image: z
      .string()
      .min(1)
      .optional()
      .describe(
        "Last frame: a public URL or Base64-encoded image. Alone, the video ends on it; with image, it controls both ends."
      ),
    resolution: z
      .enum(["480p", "720p", "1080p"])
      .optional()
      .describe("Resolution of the video. WaveSpeed default: `720p`."),
    aspect_ratio: z
      .enum(["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"])
      .optional()
      .describe(
        "Aspect ratio of the video. Without one, it follows the input image."
      ),
    duration: z
      .number()
      .int()
      .min(2)
      .max(45)
      .optional()
      .describe("Length of the video in seconds, 2-45. WaveSpeed default: 5."),
    generate_audio: z
      .boolean()
      .optional()
      .describe(
        "Generate an audio track. WaveSpeed default: true. Audio does not change the price."
      ),
  })
  .refine(({ image, last_image }) => Boolean(image || last_image), {
    message: "Supply image, last_image or both.",
  });

// alibaba/happywan-prime/* routes widened resolution to include "4k" between
// 2026-12-16 and 2026-12-17 (GET /api/v3/models and free POST
// /api/v3/model/price quotes, read 2026-12-17); plain alibaba/happywan/*
// routes remain 480p / 720p / 1080p.
const happywanPrimeResolution = z
  .enum(["480p", "720p", "1080p", "4k"])
  .optional()
  .describe("Resolution of the video. WaveSpeed default: `720p`.");

// alibaba/happywan-prime/{text,image,reference}-to-video added dynamic_range
// between 2026-12-25 and 2026-12-26 (GET /api/v3/models, model pages and free
// quotes, read 2026-12-26). HDR requires resolution "4k". The other five
// alibaba/happywan-prime/* routes and all plain alibaba/happywan/* routes have
// no dynamic_range field.
const happywanPrimeDynamicRange = z
  .enum(["sdr", "hdr"])
  .optional()
  .describe(
    "Dynamic range. `hdr` is 10-bit HDR10 (PQ) and needs `resolution` `4k`; it adds a per-second charge. `sdr` is standard. WaveSpeed default: `sdr`."
  );

const happywanPrimeHdrRule = {
  check: ({
    dynamic_range,
    resolution,
  }: {
    dynamic_range?: "sdr" | "hdr";
    resolution?: "480p" | "720p" | "1080p" | "4k";
  }) => dynamic_range !== "hdr" || resolution === "4k",
  params: {
    path: ["dynamic_range"],
    message: "HDR requires 4k resolution.",
  },
};

const happywanImageToVideoShape =
  WaveSpeedAlibabaHappywanImageToVideoRequestSchema.shape;

// alibaba/happywan-prime/image-to-video shares
// alibaba/happywan/image-to-video's schema and frame rule, with resolution
// widened to include "4k" (2026-12-17) and dynamic_range added (2026-12-26,
// GET /api/v3/models and free quotes).
export const WaveSpeedAlibabaHappywanPrimeImageToVideoRequestSchema = z
  .object({
    prompt: happywanImageToVideoShape.prompt,
    image: happywanImageToVideoShape.image,
    last_image: happywanImageToVideoShape.last_image,
    resolution: happywanPrimeResolution,
    dynamic_range: happywanPrimeDynamicRange,
    aspect_ratio: happywanImageToVideoShape.aspect_ratio,
    duration: happywanImageToVideoShape.duration,
    generate_audio: happywanImageToVideoShape.generate_audio,
  })
  .refine(({ image, last_image }) => Boolean(image || last_image), {
    message: "Supply image, last_image or both.",
  })
  .refine(happywanPrimeHdrRule.check, happywanPrimeHdrRule.params);

// alibaba/happywan/image-to-video-spicy, from WaveSpeed's published schema
// (/center/default/api/v1/model_schema, read 2026-12-16). Unlike the plain
// route, image is required and prompt is optional.
export const WaveSpeedAlibabaHappywanImageToVideoSpicyRequestSchema = z.object({
  image: z
    .string()
    .min(1)
    .describe("First frame: a public URL or Base64-encoded image."),
  prompt: z
    .string()
    .optional()
    .describe(
      "Optional prompt describing the scene, action, camera movement and mood."
    ),
  last_image: z
    .string()
    .min(1)
    .optional()
    .describe(
      "Optional last frame: a public URL or Base64-encoded image to guide the end of the clip."
    ),
  resolution: z
    .enum(["480p", "720p", "1080p"])
    .optional()
    .describe("Resolution of the video. WaveSpeed default: `720p`."),
  aspect_ratio: z
    .enum(["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"])
    .optional()
    .describe(
      "Aspect ratio of the video. Without one, it follows the input image."
    ),
  duration: z
    .number()
    .int()
    .min(2)
    .max(45)
    .optional()
    .describe("Length of the video in seconds, 2-45. WaveSpeed default: 5."),
  generate_audio: z
    .boolean()
    .optional()
    .describe(
      "Generate an audio track. WaveSpeed default: true. Audio does not change the price."
    ),
});

// alibaba/happywan-prime/image-to-video-spicy shares
// alibaba/happywan/image-to-video-spicy's schema, with resolution widened to
// include "4k" (GET /api/v3/models and free quotes, read 2026-12-17).
export const WaveSpeedAlibabaHappywanPrimeImageToVideoSpicyRequestSchema =
  z.object({
    ...WaveSpeedAlibabaHappywanImageToVideoSpicyRequestSchema.shape,
    resolution: happywanPrimeResolution,
  });

// alibaba/happywan/video-edit, from WaveSpeed's published schema
// (/center/default/api/v1/model_schema, read 2026-12-15). The output follows
// the input's length: there is no duration field.
export const WaveSpeedAlibabaHappywanVideoEditRequestSchema = z.object({
  prompt: z
    .string()
    .max(5000)
    .describe(
      "Describe the edit you want applied to the input video. At most 5,000 characters."
    ),
  video: z
    .string()
    .describe(
      "URL of the input video to edit, 2-45 s. Videos longer than 45 s are trimmed to 45 s."
    ),
  reference_images: z
    .array(z.string())
    .max(50)
    .optional()
    .describe("Public URLs of up to 50 images that guide the edit."),
  reference_audios: z
    .array(z.string())
    .max(10)
    .optional()
    .describe(
      "Public URLs of up to 10 reference audio clips, each 2-45 s and at most 45 s in all."
    ),
  resolution: z
    .enum(["480p", "720p", "1080p"])
    .optional()
    .describe("Resolution of the video. WaveSpeed default: `720p`."),
  generate_audio: z
    .boolean()
    .optional()
    .describe(
      "Generate native audio for the edit; false keeps the input's audio track. WaveSpeed default: true."
    ),
});

// alibaba/happywan-prime/video-edit shares alibaba/happywan/video-edit's
// schema, with resolution widened to include "4k" (GET /api/v3/models and free
// quotes, read 2026-12-17). There is no duration field.
export const WaveSpeedAlibabaHappywanPrimeVideoEditRequestSchema = z.object({
  ...WaveSpeedAlibabaHappywanVideoEditRequestSchema.shape,
  resolution: happywanPrimeResolution,
});

// alibaba/happywan/text-to-video, from WaveSpeed's published schema
// (/center/default/api/v1/model_schema, read 2026-12-16).
export const WaveSpeedAlibabaHappywanTextToVideoRequestSchema = z.object({
  prompt: z.string().describe("Text prompt describing the video."),
  resolution: z
    .enum(["480p", "720p", "1080p"])
    .optional()
    .describe("Resolution of the video. WaveSpeed default: `720p`."),
  aspect_ratio: z
    .enum(["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"])
    .optional()
    .describe("Aspect ratio of the video. WaveSpeed default: `16:9`."),
  duration: z
    .number()
    .int()
    .min(2)
    .max(45)
    .optional()
    .describe("Length of the video in seconds, 2-45. WaveSpeed default: 5."),
  generate_audio: z
    .boolean()
    .optional()
    .describe(
      "Generate an audio track. WaveSpeed default: true. Audio does not change the price."
    ),
});

const happywanTextToVideoShape =
  WaveSpeedAlibabaHappywanTextToVideoRequestSchema.shape;

// alibaba/happywan-prime/text-to-video shares
// alibaba/happywan/text-to-video's schema, with resolution widened to include
// "4k" (2026-12-17) and dynamic_range added (2026-12-26, GET /api/v3/models
// and free quotes).
export const WaveSpeedAlibabaHappywanPrimeTextToVideoRequestSchema = z
  .object({
    prompt: happywanTextToVideoShape.prompt,
    resolution: happywanPrimeResolution,
    dynamic_range: happywanPrimeDynamicRange,
    aspect_ratio: happywanTextToVideoShape.aspect_ratio,
    duration: happywanTextToVideoShape.duration,
    generate_audio: happywanTextToVideoShape.generate_audio,
  })
  .refine(happywanPrimeHdrRule.check, happywanPrimeHdrRule.params);

// alibaba/happywan/reference-to-video, from WaveSpeed's published schema
// (/center/default/api/v1/model_schema, read 2026-12-16). Every reference
// list is optional there, but the field docs require at least one reference
// image, video or audio clip.
export const WaveSpeedAlibabaHappywanReferenceToVideoRequestSchema = z
  .object({
    prompt: z
      .string()
      .describe(
        "Text prompt saying how each reference should be used. Refer to them as Image 1, Video 1 and Audio 1, numbered per type in array order."
      ),
    reference_images: z
      .array(z.string())
      .max(50)
      .optional()
      .describe(
        "Public URLs of up to 50 reference images. Supply at least one reference image, video or audio clip."
      ),
    reference_videos: z
      .array(z.string())
      .max(10)
      .optional()
      .describe(
        "Public URLs of up to 10 reference videos, each 2-45 s and at most 45 s in all. Their combined length, rounded up, is billed with the output."
      ),
    reference_audios: z
      .array(z.string())
      .max(10)
      .optional()
      .describe(
        "Public URLs of up to 10 reference audio clips, each 2-45 s and at most 45 s in all."
      ),
    resolution: z
      .enum(["480p", "720p", "1080p"])
      .optional()
      .describe("Resolution of the video. WaveSpeed default: `720p`."),
    aspect_ratio: z
      .enum(["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"])
      .optional()
      .describe("Aspect ratio of the video. WaveSpeed default: `16:9`."),
    duration: z
      .number()
      .int()
      .min(2)
      .max(45)
      .optional()
      .describe("Length of the video in seconds, 2-45. WaveSpeed default: 5."),
    generate_audio: z
      .boolean()
      .optional()
      .describe(
        "Generate an audio track. WaveSpeed default: true. Audio does not change the price."
      ),
  })
  .refine(
    ({ reference_images, reference_videos, reference_audios }) =>
      [reference_images, reference_videos, reference_audios].some(
        (list) => (list?.length ?? 0) > 0
      ),
    { message: "Supply at least one reference image, video or audio clip." }
  );

const happywanReferenceToVideoShape =
  WaveSpeedAlibabaHappywanReferenceToVideoRequestSchema.shape;

// alibaba/happywan-prime/reference-to-video shares
// alibaba/happywan/reference-to-video's schema and reference rule, with
// resolution widened to include "4k" (2026-12-17) and dynamic_range added
// (2026-12-26, GET /api/v3/models and free quotes).
export const WaveSpeedAlibabaHappywanPrimeReferenceToVideoRequestSchema = z
  .object({
    prompt: happywanReferenceToVideoShape.prompt,
    reference_images: happywanReferenceToVideoShape.reference_images,
    reference_videos: happywanReferenceToVideoShape.reference_videos,
    reference_audios: happywanReferenceToVideoShape.reference_audios,
    resolution: happywanPrimeResolution,
    dynamic_range: happywanPrimeDynamicRange,
    aspect_ratio: happywanReferenceToVideoShape.aspect_ratio,
    duration: happywanReferenceToVideoShape.duration,
    generate_audio: happywanReferenceToVideoShape.generate_audio,
  })
  .refine(
    ({ reference_images, reference_videos, reference_audios }) =>
      [reference_images, reference_videos, reference_audios].some(
        (list) => (list?.length ?? 0) > 0
      ),
    { message: "Supply at least one reference image, video or audio clip." }
  )
  .refine(happywanPrimeHdrRule.check, happywanPrimeHdrRule.params);

// alibaba/happywan/video-extend, from WaveSpeed's published schema
// (/center/default/api/v1/model_schema, read 2026-12-16). The prompt's
// 5,000-character cap comes from its field description.
export const WaveSpeedAlibabaHappywanVideoExtendRequestSchema = z.object({
  prompt: z
    .string()
    .max(5000)
    .describe(
      "Describe the new scene content, action and camera movement. At most 5,000 characters."
    ),
  video: z
    .string()
    .describe(
      "URL of the source video, at least 2 s long. Forward extension is guided by up to its last 45 s, backward by up to its first 45 s."
    ),
  direction: z
    .enum(["forward", "backward", "both"])
    .optional()
    .describe(
      "Where the new content goes: `forward` after the source, `backward` before it, or `both` around it. WaveSpeed default: `forward`."
    ),
  resolution: z
    .enum(["480p", "720p", "1080p"])
    .optional()
    .describe("Resolution of the video. WaveSpeed default: `720p`."),
  duration: z
    .number()
    .int()
    .min(2)
    .max(45)
    .optional()
    .describe(
      "Seconds of new content, 2-45; with `both`, the total for both sides. The source's rounded-up length plus this value must not exceed 45 s. WaveSpeed default: 5."
    ),
  generate_audio: z
    .boolean()
    .optional()
    .describe(
      "Generate audio for the new content. WaveSpeed default: true. Audio does not change the price."
    ),
});

// alibaba/happywan-prime/video-extend shares
// alibaba/happywan/video-extend's schema, with resolution widened to include
// "4k" (GET /api/v3/models and free quotes, read 2026-12-17).
export const WaveSpeedAlibabaHappywanPrimeVideoExtendRequestSchema = z.object({
  ...WaveSpeedAlibabaHappywanVideoExtendRequestSchema.shape,
  resolution: happywanPrimeResolution,
});

// alibaba/happywan/talking-avatar, from WaveSpeed's published schema
// (/center/default/api/v1/model_schema, read 2026-12-16). image and audio
// are required; the field docs cap prompt at 5,000 characters. There is no
// duration field: the output follows the audio's length, and only the first
// 45 s of a longer recording are processed.
export const WaveSpeedAlibabaHappywanTalkingAvatarRequestSchema = z.object({
  image: z.string().describe("URL of the portrait image to animate."),
  audio: z
    .string()
    .describe(
      "URL of a nonempty speech recording, 2-45 s. Only the first 45 s of a longer recording are processed; the video follows the processed length."
    ),
  prompt: z
    .string()
    .max(5000)
    .optional()
    .describe(
      "Optional guidance for the avatar's expression and movement, at most 5,000 characters. Leave it out for natural speaking behavior."
    ),
  resolution: z
    .enum(["480p", "720p", "1080p"])
    .optional()
    .describe("Resolution of the video. WaveSpeed default: `720p`."),
});

// alibaba/happywan-prime/talking-avatar shares
// alibaba/happywan/talking-avatar's schema, with resolution widened to include
// "4k" (GET /api/v3/models and free quotes, read 2026-12-17).
export const WaveSpeedAlibabaHappywanPrimeTalkingAvatarRequestSchema = z.object(
  {
    ...WaveSpeedAlibabaHappywanTalkingAvatarRequestSchema.shape,
    resolution: happywanPrimeResolution,
  }
);

// alibaba/happywan/motion-control, from WaveSpeed's published schema
// (/center/default/api/v1/model_schema, read 2026-12-16). Both
// reference_images and prompt are optional there, but the field docs require
// at least one reference image or a prompt describing the replacement
// character, and cap prompt at 5,000 characters. There is no duration field:
// output follows the reference video's length.
export const WaveSpeedAlibabaHappywanMotionControlRequestSchema = z
  .object({
    video: z
      .string()
      .describe(
        "URL of the motion reference video, 2-45 s. Only the first 45 s of a longer video are used; the result follows its duration, camera and background."
      ),
    reference_images: z
      .array(z.string())
      .max(50)
      .optional()
      .describe(
        "Public URLs of up to 50 reference images. The first image is the character performing the motion; extra images supply outfit, props or a location. Without an image, describe the character in prompt."
      ),
    prompt: z
      .string()
      .max(5000)
      .optional()
      .describe(
        "Optional extra direction, at most 5,000 characters. Required when no reference image is given: describe the character who replaces the person in the video."
      ),
    resolution: z
      .enum(["480p", "720p", "1080p"])
      .optional()
      .describe("Resolution of the video. WaveSpeed default: `720p`."),
    generate_audio: z
      .boolean()
      .optional()
      .describe(
        "Generate native audio for the output; false keeps the reference video's audio track. WaveSpeed default: true. Audio does not change the price."
      ),
  })
  .refine(
    ({ reference_images, prompt }) =>
      (reference_images?.length ?? 0) > 0 || Boolean(prompt?.trim().length),
    {
      message:
        "Supply at least one reference image or describe the character in prompt.",
    }
  );

// alibaba/happywan-prime/motion-control shares
// alibaba/happywan/motion-control's schema and refinement, with resolution
// widened to include "4k" (GET /api/v3/models and free quotes, read
// 2026-12-17).
export const WaveSpeedAlibabaHappywanPrimeMotionControlRequestSchema = z
  .object({
    ...WaveSpeedAlibabaHappywanMotionControlRequestSchema.shape,
    resolution: happywanPrimeResolution,
  })
  .refine(
    ({ reference_images, prompt }) =>
      (reference_images?.length ?? 0) > 0 || Boolean(prompt?.trim().length),
    {
      message:
        "Supply at least one reference image or describe the character in prompt.",
    }
  );

// alibaba/wan-3.0/video-edit, from WaveSpeed's model catalog
// (GET /api/v3/models, read 2026-11-02).
export const WaveSpeedAlibabaWan3p0VideoEditRequestSchema = z.object({
  prompt: z
    .string()
    .describe("Describe the edit you want applied to the input video."),
  video: z
    .string()
    .describe(
      "URL of the input video to edit. Videos longer than 15 s are trimmed to 15 s."
    ),
  reference_images: z
    .array(z.string())
    .max(10)
    .optional()
    .describe("Public URLs of up to 10 images that guide the edit."),
  reference_audios: z
    .array(z.string())
    .max(5)
    .optional()
    .describe(
      "Public URLs of up to 5 reference audio clips, at most 15 s in all."
    ),
  resolution: z
    .enum(["480p", "720p", "1080p"])
    .optional()
    .describe("Resolution of the video. WaveSpeed default: `720p`."),
  duration: z
    .number()
    .int()
    .min(2)
    .max(15)
    .optional()
    .describe(
      "Output length in seconds, 2-15. Omitted, WaveSpeed follows the input's length, rounded up into 2-15."
    ),
  generate_audio: z
    .boolean()
    .optional()
    .describe(
      "Generate native audio for the edit; false keeps the input's audio track. WaveSpeed default: true."
    ),
  enable_prompt_expansion: z
    .boolean()
    .optional()
    .describe(
      "Let WaveSpeed's prompt optimizer rewrite the prompt. WaveSpeed default: false."
    ),
  seed: z
    .number()
    .int()
    .optional()
    .describe("Random seed; -1 picks a random one."),
});

export const WaveSpeedAlibabaWan3p0PrimeVideoEditRequestSchema =
  WaveSpeedAlibabaWan3p0VideoEditRequestSchema.extend({
    prompt: z
      .string()
      .describe(
        "Describe the edit. Refer to assets as Video 1, Image 1 or Audio 1."
      ),
    video: z
      .string()
      .describe(
        "URL of the source video. WaveSpeed pads clips shorter than one second, trims clips longer than 15 seconds and selects the output aspect ratio from the source dimensions."
      ),
  });

// alibaba/wan-3.0-prime/video-extend, from WaveSpeed's published schema
// (/center/default/api/v1/model_schema, read 2026-12-17).
export const WaveSpeedAlibabaWan3p0PrimeVideoExtendRequestSchema = z.object({
  prompt: z.string().describe("The positive prompt for the generation."),
  video: z
    .string()
    .describe(
      "Source video URL. Inputs longer than 120 seconds are automatically trimmed to their last 120 seconds before extension."
    ),
  last_image: z
    .string()
    .optional()
    .describe(
      "Optional last frame image for generating the video. Supports URL or Base64-encoded data."
    ),
  resolution: z
    .enum(["480p", "720p", "1080p"])
    .optional()
    .describe("Resolution of the generated video. WaveSpeed default: `720p`."),
  duration: z
    .number()
    .int()
    .min(2)
    .max(30)
    .optional()
    .describe(
      "Length in seconds of the new segment to append, 2-30. Final output duration is the retained source duration plus this value. WaveSpeed default: 5."
    ),
  enable_prompt_expansion: z
    .boolean()
    .optional()
    .describe(
      "Let WaveSpeed's prompt optimizer rewrite the prompt. WaveSpeed default: false."
    ),
  generate_audio: z
    .boolean()
    .optional()
    .describe(
      "Generate audio for the new segment; existing source audio is preserved. WaveSpeed default: true."
    ),
  seed: z
    .number()
    .int()
    .optional()
    .describe("Random seed; -1 picks a random one."),
});

// alibaba/wan-3.0/video-extend publishes the same Input as
// alibaba/wan-3.0-prime/video-extend (/center/default/api/v1/model_schema,
// read 2026-12-17), so it reuses that shape.
export const WaveSpeedAlibabaWan3p0VideoExtendRequestSchema = z.object(
  WaveSpeedAlibabaWan3p0PrimeVideoExtendRequestSchema.shape
);

// alibaba/wan-3.0/reference-to-video, from WaveSpeed's model catalog
// (GET /api/v3/models, read 2026-11-02).
export const WaveSpeedAlibabaWan3p0ReferenceToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .describe(
      "The positive prompt for the generation. Refer to the references as Image 1, Video 1, Audio 1, ..., numbered per type in array order."
    ),
  reference_images: z
    .array(z.string())
    .max(10)
    .optional()
    .describe(
      "Public URLs of up to 10 reference images. At least one reference image, video, or audio is required."
    ),
  reference_videos: z
    .array(z.string())
    .max(5)
    .optional()
    .describe(
      "Public URLs of up to 5 reference videos (MP4 or MOV, 1-15 s each, at most 15 s in all)."
    ),
  reference_audios: z
    .array(z.string())
    .max(5)
    .optional()
    .describe(
      "Public URLs of up to 5 reference audio clips, at most 15 s in all."
    ),
  resolution: z
    .enum(["480p", "720p", "1080p"])
    .optional()
    .describe("Resolution of the video. WaveSpeed default: `720p`."),
  aspect_ratio: z
    .enum(["16:9", "9:16", "1:1", "4:3", "3:4"])
    .optional()
    .describe("Aspect ratio of the video. WaveSpeed default: `16:9`."),
  duration: z
    .number()
    .int()
    .min(2)
    .max(30)
    .optional()
    .describe(
      "Length of the video in seconds, 2-30; with reference videos, their length plus this must not exceed 30. WaveSpeed default: 5."
    ),
  enable_prompt_expansion: z
    .boolean()
    .optional()
    .describe(
      "Let WaveSpeed's prompt optimizer rewrite the prompt. WaveSpeed default: false."
    ),
  generate_audio: z
    .boolean()
    .optional()
    .describe("Generate an audio track. WaveSpeed default: true."),
  seed: z
    .number()
    .int()
    .optional()
    .describe("Random seed; -1 picks a random one."),
});

export const WaveSpeedAlibabaWan3p0PrimeReferenceToVideoRequestSchema =
  WaveSpeedAlibabaWan3p0ReferenceToVideoRequestSchema.extend({
    reference_videos:
      WaveSpeedAlibabaWan3p0ReferenceToVideoRequestSchema.shape.reference_videos.describe(
        "Up to five MP4 or MOV URLs over HTTP, HTTPS or temporary OSS. Each clip must be 1–15 seconds, 240–4096 pixels per side, at most 8:1 and at most 100 MB. Combined video length is limited to 15 seconds."
      ),
    seed: WaveSpeedAlibabaWan3p0PrimeImageToVideoRequestSchema.shape.seed,
  })
    .refine(
      ({ reference_images, reference_videos, reference_audios }) =>
        Boolean(
          reference_images?.length ||
          reference_videos?.length ||
          reference_audios?.length
        ),
      { message: "Supply at least one reference image, video or audio clip." }
    )
    .refine(
      ({ reference_videos, duration }) =>
        (reference_videos?.length ?? 0) + (duration ?? 5) <= 30,
      {
        path: ["duration"],
        message:
          "Reference video length plus output duration must fit within 30 seconds. Each video needs at least one second.",
      }
    );

// bytedance/seedance-2.5/video-edit, from WaveSpeed's model catalog
// (GET /api/v3/models, read 2026-11-02; output_format added 2026-11-30).
export const WaveSpeedBytedanceSeedance2p5VideoEditRequestSchema = z.object({
  prompt: z
    .string()
    .describe("Describe the edit you want applied to the input video."),
  video: z
    .string()
    .describe(
      "URL of the input video to edit. Videos longer than 30 s are trimmed to 30 s; videos shorter than 4 s are padded to 4 s."
    ),
  reference_images: z
    .array(z.string())
    .max(30)
    .optional()
    .describe(
      "Public URLs of up to 30 images that guide the edit (subject identity, style)."
    ),
  reference_audios: z
    .array(z.string())
    .max(10)
    .optional()
    .describe("Public URLs of up to 10 audio clips that guide the audio."),
  resolution: z
    .enum(["480p", "720p", "1080p", "4k"])
    .optional()
    .describe("Resolution of the video. WaveSpeed default: `720p`."),
  generate_audio: z
    .boolean()
    .optional()
    .describe(
      "Generate native audio for the edit; false keeps the input's audio track. WaveSpeed default: true."
    ),
  output_format: z
    .enum(["mp4", "mov"])
    .optional()
    .describe(
      "Container of the output video. `mov` is a QuickTime file with 4:4:4 video (H.264 up to 1080p, HEVC 10-bit at 4k) and uncompressed audio, for post-production. Some players cannot play it. WaveSpeed default: `mp4`."
    ),
});

// heygen/video-1.0/reference-to-video, from WaveSpeed's model catalog
// (GET /api/v3/models, read 2026-11-02).
export const WaveSpeedHeygenVideo1p0ReferenceToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(32000)
    .describe("Describe the scene, action, and camera movement."),
  reference_images: z
    .array(z.string())
    .max(9)
    .optional()
    .describe(
      "Public URLs of up to 9 reference images. Provide reference images or videos, at most 12 references in all."
    ),
  reference_videos: z
    .array(z.string())
    .max(3)
    .optional()
    .describe(
      "Public URLs of up to 3 reference videos. Only each video's first 5 s guide the generation, but WaveSpeed bills their full length, up to 600 s in all."
    ),
  reference_audios: z
    .array(z.string())
    .max(3)
    .optional()
    .describe(
      "Public URLs of up to 3 reference audio clips; they need reference images or videos."
    ),
  duration: z
    .number()
    .int()
    .min(5)
    .max(15)
    .optional()
    .describe("Length of the video in seconds, 5-15. WaveSpeed default: 5."),
  resolution: z
    .enum(["480p", "768p", "1080p", "2k"])
    .optional()
    .describe("Resolution of the video. WaveSpeed default: `768p`."),
  aspect_ratio: z
    .enum(["16:9", "9:16"])
    .optional()
    .describe("Aspect ratio of the video. WaveSpeed default: `16:9`."),
  prompt_enhancement: z
    .enum(["disabled", "turbo", "quality"])
    .optional()
    .describe(
      "Rewrite the prompt before generating. WaveSpeed default: `disabled`."
    ),
  seed: z
    .number()
    .int()
    .min(0)
    .max(2147483647)
    .optional()
    .describe("Random seed. Omit for a random result."),
});

// google/gemini-omni-1.1-flash/video-edit, from WaveSpeed's model catalog
// (GET /api/v3/models, read 2026-11-02).
export const WaveSpeedGoogleGeminiOmni1p1FlashVideoEditRequestSchema = z.object(
  {
    video: z.string().describe("URL of the source video to edit."),
    prompt: z
      .string()
      .describe("Instruction describing how to edit the source video."),
    resolution: z
      .enum(["360p", "720p", "1080p", "4k"])
      .optional()
      .describe("Resolution of the edited video. WaveSpeed default: `720p`."),
  }
);

// google/gemini-omni-1.2-flash/video-edit, from the WaveSpeed model page
// (https://wavespeed.ai/models/google/gemini-omni-1.2-flash/video-edit, read 2026-11-18).
export const WaveSpeedGoogleGeminiOmni1p2FlashVideoEditRequestSchema = z.object(
  {
    video: z
      .string()
      .describe("URL of the source video to edit (at most 10 seconds)."),
    prompt: z
      .string()
      .describe("Instruction describing how to edit the source video."),
    resolution: z
      .enum(["360p", "720p", "1080p", "4k"])
      .optional()
      .describe("Resolution of the edited video. WaveSpeed default: `720p`."),
  }
);

// minimax/h3/reference-to-video, from WaveSpeed's model catalog
// (GET /api/v3/models, read 2026-11-02).
export const WaveSpeedMinimaxH3ReferenceToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .max(7000)
    .describe("Text description of the desired video scene and interactions."),
  reference_images: z
    .array(z.string())
    .max(9)
    .optional()
    .describe(
      "Public URLs of up to 9 reference images. At least one reference image or video is required."
    ),
  reference_videos: z
    .array(z.string())
    .max(3)
    .optional()
    .describe(
      "Public URLs of up to 3 reference videos. Each clip is normalized to 2-15 s, and their combined length is capped at 15 s."
    ),
  reference_audios: z
    .array(z.string())
    .max(3)
    .optional()
    .describe(
      "Public URLs of up to 3 reference audio clips; audio cannot be provided alone."
    ),
  aspect_ratio: z
    .enum(["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"])
    .optional()
    .describe("Aspect ratio of the video. WaveSpeed default: `16:9`."),
  resolution: z
    .enum(["768p", "2k"])
    .optional()
    .describe("Resolution of the video. WaveSpeed default: `768p`."),
  duration: z
    .number()
    .int()
    .min(4)
    .max(15)
    .optional()
    .describe("Length of the video in seconds, 4-15. WaveSpeed default: 5."),
});

// wavespeed-ai/minimax-h3/video-edit, from WaveSpeed's model catalog
// (GET /api/v3/models, read 2026-11-02; enable_prompt_expansion added from
// the 2026-11-30 read, default flipped to false on the 2027-01-01 read).
// This is WaveSpeed's open-weights MiniMax H3: MiniMax's own minimax/h3 has
// no video edit on WaveSpeed.
export const WaveSpeedWavespeedAiMinimaxH3VideoEditRequestSchema = z.object({
  prompt: z
    .string()
    .describe(
      "Describe the edit you want applied to the input video: lighting, weather, style, environment, or specific elements."
    ),
  video: z
    .string()
    .describe(
      "URL of the input video to edit. It drives subject identity, composition, and motion."
    ),
  reference_images: z
    .array(z.string())
    .max(9)
    .optional()
    .describe(
      "Public URLs of up to 9 images that guide the edit; refer to them in the prompt as <Picture 1>..<Picture 9>."
    ),
  reference_audios: z
    .array(z.string())
    .max(3)
    .optional()
    .describe(
      "Public URLs of up to 3 audio clips that guide the audio; refer to them in the prompt as <Audio 1>..<Audio 3>."
    ),
  resolution: z
    .enum(["480p", "540p", "768p", "1080p"])
    .optional()
    .describe("Resolution of the video. WaveSpeed default: `768p`."),
  aspect_ratio: z
    .enum(["16:9", "9:16", "1:1", "4:3", "3:4", "21:9", "9:21"])
    .optional()
    .describe(
      "Aspect ratio of the video. Omitted, WaveSpeed follows the input video."
    ),
  duration: z
    .number()
    .int()
    .min(3)
    .max(15)
    .optional()
    .describe(
      "Output length in seconds, 3-15. Omitted, WaveSpeed follows the input video."
    ),
  generate_audio: z
    .boolean()
    .optional()
    .describe(
      "Generate native audio for the edit; false keeps the input's audio track. WaveSpeed default: true."
    ),
  enable_prompt_expansion: z
    .boolean()
    .optional()
    .describe(
      "Expand the prompt into a detailed description before generation when that helps. Off by default: the prompt is used exactly as written. WaveSpeed default: false."
    ),
  seed: z
    .number()
    .int()
    .optional()
    .describe("Random seed; a negative value picks a random one."),
});

// wavespeed-ai/minimax-h3-singularity/image-to-video, from WaveSpeed's model
// schema (GET /center/default/api/v1/model_schema/wavespeed-ai/minimax-h3-singularity/image-to-video,
// read 2026-12-17; enable_prompt_expansion default flipped to false on the
// 2027-01-01 read). WaveSpeed's open-weights MiniMax H3 Singularity I2V route.
export const WaveSpeedWavespeedAiMinimaxH3SingularityImageToVideoRequestSchema =
  z.object({
    prompt: z
      .string()
      .describe(
        "Text description of the desired motion, scene, and soundtrack. Audio is generated natively together with the video."
      ),
    image: z
      .string()
      .describe(
        "First-frame image URL. The output canvas follows this image's aspect ratio."
      ),
    last_image: z
      .string()
      .optional()
      .describe(
        "Optional last-frame image URL. When provided, the video interpolates from the first frame to this frame."
      ),
    resolution: z
      .enum(["480p", "540p", "768p", "1080p"])
      .optional()
      .describe(
        "Output video resolution. 768p is the model's native canvas; 480p is a faster, lower-cost tier; 540p is a mid tier at 1.5x the 480p price. 1080p is the highest-quality full-HD tier at 2x the 768p price (generation takes longer). WaveSpeed default: `768p`."
      ),
    duration: z
      .number()
      .int()
      .min(3)
      .max(15)
      .optional()
      .describe(
        "Output video duration in seconds, 3-15. WaveSpeed default: 5."
      ),
    enable_prompt_expansion: z
      .boolean()
      .optional()
      .describe(
        "Expand the prompt into a detailed description before generation when that helps. Off by default: the prompt is used exactly as written. WaveSpeed default: false."
      ),
    seed: z
      .number()
      .int()
      .optional()
      .describe(
        "The random seed to use for the generation. -1 means a random seed will be used."
      ),
  });

// wavespeed-ai/minimax-h3-singularity/reference-to-video, from WaveSpeed's
// model schema (GET /center/default/api/v1/model_schema/wavespeed-ai/minimax-h3-singularity/reference-to-video,
// read 2026-12-17; enable_prompt_expansion default flipped to false on the
// 2027-01-01 read). The reference_images field docs require at least one
// reference input; the published schema cannot say so.
export const WaveSpeedWavespeedAiMinimaxH3SingularityReferenceToVideoRequestSchema =
  z
    .object({
      prompt: z
        .string()
        .describe(
          "Text description of the desired video. Refer to reference inputs as <Picture 1>..<Picture 9>, <Video 1>..<Video 3>, and <Audio 1>..<Audio 3>. Audio is generated natively together with the video."
        ),
      reference_images: z
        .array(z.string())
        .max(9)
        .optional()
        .describe(
          "Reference image URLs (up to 9). At least one reference input (image, video or audio) is required."
        ),
      reference_videos: z
        .array(z.string())
        .max(3)
        .optional()
        .describe(
          "Reference video URLs (up to 3, usable at any output resolution). Their soundtracks are used automatically. Total reference video duration is budgeted to 15 seconds; longer inputs are truncated fairly."
        ),
      reference_audios: z
        .array(z.string())
        .max(3)
        .optional()
        .describe(
          "Standalone reference audio URLs (up to 3, trimmed to 15 seconds each)."
        ),
      aspect_ratio: z
        .enum(["16:9", "9:16", "1:1", "4:3", "3:4", "21:9", "9:21"])
        .optional()
        .describe("Output aspect ratio. WaveSpeed default: `16:9`."),
      resolution: z
        .enum(["480p", "540p", "768p", "1080p"])
        .optional()
        .describe(
          "Output video resolution. 768p is the model's native canvas; 480p is a faster, lower-cost tier; 540p is a mid tier at 1.5x the 480p price. 1080p is the highest-quality full-HD tier at 2x the 768p price (generation takes longer). WaveSpeed default: `768p`."
        ),
      duration: z
        .number()
        .int()
        .min(3)
        .max(15)
        .optional()
        .describe(
          "Output video duration in seconds, 3-15. WaveSpeed default: 5."
        ),
      enable_prompt_expansion: z
        .boolean()
        .optional()
        .describe(
          "Expand the prompt into a detailed description before generation when that helps. Off by default: the prompt is used exactly as written. WaveSpeed default: false."
        ),
      seed: z
        .number()
        .int()
        .optional()
        .describe(
          "The random seed to use for the generation. -1 means a random seed will be used."
        ),
    })
    .refine(
      ({ reference_images, reference_videos, reference_audios }) =>
        [reference_images, reference_videos, reference_audios].some(
          (list) => (list?.length ?? 0) > 0
        ),
      { message: "Supply at least one reference image, video or audio." }
    );

// wavespeed-ai/minimax-h3/image-to-video, from WaveSpeed's model schema
// (GET /center/default/api/v1/model_schema/wavespeed-ai/minimax-h3/image-to-video,
// read 2026-12-17). WaveSpeed's open-weights MiniMax H3 I2V route publishes
// the same Input as the Singularity route above, so it shares that shape.
export const WaveSpeedWavespeedAiMinimaxH3ImageToVideoRequestSchema = z.object(
  WaveSpeedWavespeedAiMinimaxH3SingularityImageToVideoRequestSchema.shape
);

// wavespeed-ai/minimax-h3/text-to-video, from WaveSpeed's model schema
// (GET /center/default/api/v1/model_schema/wavespeed-ai/minimax-h3/text-to-video,
// read 2026-12-17; enable_prompt_expansion default flipped to false on the
// 2027-01-01 read). WaveSpeed's open-weights MiniMax H3 T2V route.
export const WaveSpeedWavespeedAiMinimaxH3TextToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .describe(
      "Text description of the video scene, action, camera movement, and the desired soundtrack. Audio is generated natively together with the video."
    ),
  aspect_ratio: z
    .enum(["16:9", "9:16", "1:1", "4:3", "3:4", "21:9", "9:21"])
    .optional()
    .describe("Output aspect ratio. WaveSpeed default: `16:9`."),
  resolution: z
    .enum(["480p", "540p", "768p", "1080p"])
    .optional()
    .describe(
      "Output video resolution. 768p is the model's native canvas; 480p is a faster, lower-cost tier; 540p is a mid tier at 1.5x the 480p price. 1080p is the highest-quality full-HD tier at 2x the 768p price (generation takes longer). WaveSpeed default: `768p`."
    ),
  duration: z
    .number()
    .int()
    .min(3)
    .max(15)
    .optional()
    .describe("Output video duration in seconds, 3-15. WaveSpeed default: 5."),
  enable_prompt_expansion: z
    .boolean()
    .optional()
    .describe(
      "Expand the prompt into a detailed description before generation when that helps. Off by default: the prompt is used exactly as written. WaveSpeed default: false."
    ),
  seed: z
    .number()
    .int()
    .optional()
    .describe(
      "The random seed to use for the generation. -1 means a random seed will be used."
    ),
});

// wavespeed-ai/minimax-h3/reference-to-video, from WaveSpeed's model schema
// (GET /center/default/api/v1/model_schema/wavespeed-ai/minimax-h3/reference-to-video,
// read 2026-12-17). WaveSpeed's open-weights MiniMax H3 R2V route publishes
// the same Input as the Singularity route above (including the field-doc
// requirement for at least one reference input), so it shares that shape.
export const WaveSpeedWavespeedAiMinimaxH3ReferenceToVideoRequestSchema = z
  .object(
    WaveSpeedWavespeedAiMinimaxH3SingularityReferenceToVideoRequestSchema.shape
  )
  .refine(
    ({ reference_images, reference_videos, reference_audios }) =>
      [reference_images, reference_videos, reference_audios].some(
        (list) => (list?.length ?? 0) > 0
      ),
    { message: "Supply at least one reference image, video or audio." }
  );

// bytedance/seedance-2.5/reference-to-video, from WaveSpeed's model catalog
// (GET /api/v3/models, read 2026-11-02; output_format added 2026-11-30).
export const WaveSpeedBytedanceSeedance2p5ReferenceToVideoRequestSchema =
  z.object({
    prompt: z
      .string()
      .describe(
        "Describe the scene, action, camera movement, and mood for the video. Refer to the references as @Image 1, @Video 1, @Audio 1, in upload order."
      ),
    reference_images: z
      .array(z.string())
      .max(30)
      .optional()
      .describe(
        "Public URLs of up to 30 images that keep characters, products, or scenes consistent. Provide at least one reference; with none, the request runs as text-to-video."
      ),
    reference_videos: z
      .array(z.string())
      .max(10)
      .optional()
      .describe(
        "Public URLs of up to 10 reference videos, at most 30 s in all. They bill by their length."
      ),
    reference_audios: z
      .array(z.string())
      .max(10)
      .optional()
      .describe(
        "Public URLs of up to 10 reference audio clips, at most 30 s in all."
      ),
    aspect_ratio: z
      .enum(["16:9", "9:16", "4:3", "3:4", "1:1", "21:9"])
      .optional()
      .describe("Aspect ratio of the video. WaveSpeed default: `16:9`."),
    resolution: z
      .enum(["480p", "720p", "1080p", "4k"])
      .optional()
      .describe("Resolution of the video. WaveSpeed default: `720p`."),
    duration: z
      .number()
      .int()
      .min(4)
      .max(30)
      .optional()
      .describe("Length of the video in seconds, 4-30. WaveSpeed default: 5."),
    generate_audio: z
      .boolean()
      .optional()
      .describe(
        "Generate native audio synchronized with the video. WaveSpeed default: true."
      ),
    output_format: z
      .enum(["mp4", "mov"])
      .optional()
      .describe(
        "Container of the output video. `mov` is a QuickTime file with 4:4:4 video (H.264 up to 1080p, HEVC 10-bit at 4k) and uncompressed audio, for post-production. Some players cannot play it. WaveSpeed default: `mp4`."
      ),
  });

// alibaba/happyhorse-1.0/video-edit, from WaveSpeed's model catalog
// (GET /api/v3/models, read 2026-11-02 and 2026-11-06).
export const WaveSpeedAlibabaHappyhorse1p0VideoEditRequestSchema = z.object({
  prompt: z.string().describe("Text description of the desired edits."),
  video: z.string().describe("URL of the source video to edit."),
  images: z
    .array(z.string())
    .max(5)
    .optional()
    .describe("Public URLs of up to 5 reference images for the edit."),
  resolution: z
    .enum(["720p", "1080p"])
    .optional()
    .describe("Resolution of the video. WaveSpeed default: `720p`."),
  seed: z
    .number()
    .int()
    .optional()
    .describe("Random seed for reproducibility."),
});

// bytedance/seedance-2.0/video-edit, from WaveSpeed's model catalog
// (GET /api/v3/models, read 2026-11-02 and 2026-11-06).
export const WaveSpeedBytedanceSeedance2p0VideoEditRequestSchema = z.object({
  prompt: z
    .string()
    .describe("Describe the edit you want applied to the input video."),
  video: z
    .string()
    .describe(
      "URL of the input video to edit. Videos longer than 15 s are trimmed to 15 s."
    ),
  reference_images: z
    .array(z.string())
    .max(9)
    .optional()
    .describe(
      "Public URLs of up to 9 images that guide the edit (subject identity, style)."
    ),
  reference_audios: z
    .array(z.string())
    .max(3)
    .optional()
    .describe("Public URLs of up to 3 audio clips that guide the audio."),
  aspect_ratio: z
    .enum(["16:9", "9:16", "4:3", "3:4", "1:1", "21:9"])
    .optional()
    .describe(
      "Aspect ratio of the video. Omitted, WaveSpeed follows the input video."
    ),
  resolution: z
    .enum(["480p", "720p", "1080p", "4k"])
    .optional()
    .describe("Resolution of the video. WaveSpeed default: `720p`."),
  duration: z
    .number()
    .int()
    .min(4)
    .max(15)
    .optional()
    .describe(
      "Output length in seconds, 4-15. Omitted, WaveSpeed follows the input video. Hidden in WaveSpeed's playground, accepted by its API."
    ),
  enable_web_search: z
    .boolean()
    .optional()
    .describe(
      "Enable web search for real-time information. WaveSpeed default: false."
    ),
  generate_audio: z
    .boolean()
    .optional()
    .describe(
      "Generate native audio for the edit; false keeps the input's audio track. WaveSpeed default: true."
    ),
});

// bytedance/seedance-2.0/reference-to-video, from WaveSpeed's model catalog
// (GET /api/v3/models, read 2026-11-02 and 2026-11-06).
export const WaveSpeedBytedanceSeedance2p0ReferenceToVideoRequestSchema =
  z.object({
    prompt: z
      .string()
      .describe(
        "Describe the scene, action, camera movement, and mood for the video. Refer to the references as @Image 1, @Video 1, @Audio 1, in upload order, and say what each is for."
      ),
    reference_images: z
      .array(z.string())
      .max(9)
      .optional()
      .describe(
        "Public URLs of up to 9 images that keep characters, products, or scenes consistent. Provide at least one reference; with none, the request runs as text-to-video."
      ),
    reference_videos: z
      .array(z.string())
      .max(3)
      .optional()
      .describe(
        "Public URLs of up to 3 reference videos, at most 15 s in all. They bill by their length."
      ),
    reference_audios: z
      .array(z.string())
      .max(3)
      .optional()
      .describe(
        "Public URLs of up to 3 reference audio clips, at most 15 s in all."
      ),
    aspect_ratio: z
      .enum(["16:9", "9:16", "4:3", "3:4", "1:1", "21:9"])
      .optional()
      .describe("Aspect ratio of the video. WaveSpeed default: `16:9`."),
    resolution: z
      .enum(["480p", "720p", "1080p", "4k"])
      .optional()
      .describe("Resolution of the video. WaveSpeed default: `720p`."),
    duration: z
      .number()
      .int()
      .min(4)
      .max(15)
      .optional()
      .describe("Length of the video in seconds, 4-15. WaveSpeed default: 5."),
    enable_web_search: z
      .boolean()
      .optional()
      .describe(
        "Enable web search for real-time information. WaveSpeed default: false."
      ),
    generate_audio: z
      .boolean()
      .optional()
      .describe(
        "Generate native audio synchronized with the video. WaveSpeed default: true."
      ),
  });

// alibaba/wan-2.7/video-edit, from WaveSpeed's model catalog
// (GET /api/v3/models, read 2026-11-02 and 2026-11-06).
export const WaveSpeedAlibabaWan2p7VideoEditRequestSchema = z.object({
  prompt: z.string().describe("The positive prompt for the edit."),
  video: z.string().describe("URL of the source video to edit."),
  reference_images: z
    .array(z.string())
    .max(3)
    .optional()
    .describe("Public URLs of up to 3 reference images for the edit."),
  negative_prompt: z
    .string()
    .optional()
    .describe("The negative prompt for the edit."),
  resolution: z
    .enum(["720p", "1080p"])
    .optional()
    .describe("Resolution of the video. WaveSpeed default: `720p`."),
  duration: z
    .number()
    .int()
    .min(0)
    .max(10)
    .optional()
    .describe(
      "Output length in seconds: 0 uses the input video's length, up to 10 s; 2-10 trims it from 0 s. WaveSpeed default: 0."
    ),
  audio_setting: z
    .enum(["auto", "origin"])
    .optional()
    .describe(
      "`auto` lets the model decide from the prompt; `origin` keeps the input video's audio. WaveSpeed default: `auto`."
    ),
  enable_prompt_expansion: z
    .boolean()
    .optional()
    .describe("Enable the prompt optimizer. WaveSpeed default: false."),
  seed: z
    .number()
    .int()
    .optional()
    .describe("Random seed; -1 picks a random one."),
});

// google/gemini-omni-1.1-flash/reference-to-video, from WaveSpeed's model
// catalog (GET /api/v3/models, read 2026-11-02 and 2026-11-06).
export const WaveSpeedGoogleGeminiOmni1p1FlashReferenceToVideoRequestSchema =
  z.object({
    prompt: z
      .string()
      .describe(
        "Text prompt describing the video and how the references guide it. Refer to images as <IMAGE_REF_0>, <IMAGE_REF_1>, ... and videos as <VIDEO_REF_0>, ..., numbered from 0 in array order."
      ),
    images: z
      .array(z.string())
      .max(10)
      .optional()
      .describe("Public URLs of up to 10 reference images."),
    reference_videos: z
      .array(z.string())
      .max(3)
      .optional()
      .describe(
        "Public URLs of up to 3 reference videos, each at most 3 s long."
      ),
    aspect_ratio: z
      .enum(["16:9", "9:16"])
      .optional()
      .describe("Aspect ratio of the video. WaveSpeed default: `16:9`."),
    resolution: z
      .enum(["360p", "720p", "1080p", "4k"])
      .optional()
      .describe("Resolution of the video. WaveSpeed default: `720p`."),
    duration: z
      .number()
      .int()
      .min(3)
      .max(10)
      .optional()
      .describe("Length of the video in seconds, 3-10. WaveSpeed default: 8."),
  });

// google/gemini-omni-1.2-flash/reference-to-video, from WaveSpeed's model
// catalog (GET /api/v3/models, read 2026-11-18): the 1.1 fields with
// 3-15 s instead of 3-10 s.
export const WaveSpeedGoogleGeminiOmni1p2FlashReferenceToVideoRequestSchema =
  z.object({
    prompt: z
      .string()
      .describe(
        "Text prompt describing the video and how the reference media guides it. Refer to images as <IMAGE_REF_0>, <IMAGE_REF_1>, ... and videos as <VIDEO_REF_0>, ..., numbered from 0 in array order."
      ),
    images: z
      .array(z.string())
      .max(10)
      .optional()
      .describe("Public URLs of up to 10 reference images."),
    reference_videos: z
      .array(z.string())
      .max(3)
      .optional()
      .describe(
        "Public URLs of up to 3 reference videos, each at most 3 s long."
      ),
    aspect_ratio: z
      .enum(["16:9", "9:16"])
      .optional()
      .describe("Aspect ratio of the video. WaveSpeed default: `16:9`."),
    resolution: z
      .enum(["360p", "720p", "1080p", "4k"])
      .optional()
      .describe("Resolution of the video. WaveSpeed default: `720p`."),
    duration: z
      .number()
      .int()
      .min(3)
      .max(15)
      .optional()
      .describe("Length of the video in seconds, 3-15. WaveSpeed default: 8."),
  });

// runwayml/aleph-2, from WaveSpeed's model catalog (GET /api/v3/models, read
// 2026-11-02 and 2026-11-06).
export const WaveSpeedRunwaymlAleph2RequestSchema = z.object({
  prompt: z.string().describe("Text prompt describing the edit to apply."),
  video: z
    .string()
    .describe("URL of the input video to edit, 2-30 s long and under 16 MB."),
  keyframe_images: z
    .array(z.string())
    .max(5)
    .optional()
    .describe("Public URLs of up to 5 keyframe images."),
  keyframe_positions: z
    .array(z.string())
    .max(5)
    .optional()
    .describe(
      "Position of each keyframe: `first`, `last`, or a timestamp in seconds."
    ),
  seed: z
    .number()
    .int()
    .optional()
    .describe("Random seed for reproducible generation."),
});

// x-ai/grok-imagine-video-v1.5/reference-to-video, from WaveSpeed's model
// catalog (GET /api/v3/models, read 2026-11-02 and 2026-11-06).
export const WaveSpeedXAiGrokImagineVideoV1p5ReferenceToVideoRequestSchema =
  z.object({
    prompt: z
      .string()
      .describe(
        "Text description of the desired motion and scene. Refer to the reference images as <IMAGE_0>, <IMAGE_1>, ..., numbered from 0 in array order."
      ),
    reference_images: z
      .array(z.string())
      .max(7)
      .describe("Public URLs of up to 7 reference images guiding the video."),
    duration: z
      .number()
      .int()
      .min(1)
      .max(15)
      .optional()
      .describe("Length of the video in seconds, 1-15. WaveSpeed default: 6."),
    aspect_ratio: z
      .enum(["16:9", "1:1", "9:16", "3:2", "2:3"])
      .optional()
      .describe("Aspect ratio of the video. WaveSpeed default: `16:9`."),
    resolution: z
      .enum(["480p", "720p"])
      .optional()
      .describe("Resolution of the video. WaveSpeed default: `720p`."),
  });

// kwaivgi/kling-image-v4.0/edit, from WaveSpeed's model catalog
// (GET /api/v3/models, read 2026-11-20). The model page's parameter table
// matches. Resolution defaults to 2k, the cheapest tier.
export const WaveSpeedKwaivgiKlingImageV4p0EditRequestSchema = z.object({
  prompt: z
    .string()
    .describe(
      "Text prompt describing the image to create from the input images. Refer to the input images as <<<image_1>>>, <<<image_2>>>, etc. in array order."
    ),
  images: z
    .array(z.string())
    .min(1)
    .max(10)
    .describe(
      "Input image URLs, 1-10: subjects, products, styles or scenes to combine or transform. Each one adds to the price."
    ),
  aspect_ratio: z
    .enum(["1:1", "3:2", "2:3", "3:4", "4:3", "9:16", "16:9", "21:9"])
    .optional()
    .describe(
      "Aspect ratio of the generated image. When omitted, WaveSpeed chooses it from the input images."
    ),
  resolution: z
    .enum(["2k", "4k", "8k"])
    .optional()
    .describe(
      "Output resolution. 2k is the cheapest, then 4k, then 8k. WaveSpeed default: `2k`."
    ),
  num_images: z
    .number()
    .int()
    .min(1)
    .max(9)
    .optional()
    .describe(
      "Number of independent output images, 1-9. Each one is billed at the resolution rate. WaveSpeed default: 1."
    ),
  output_format: z
    .enum(["png", "jpeg", "webp"])
    .optional()
    .describe("Output image format. WaveSpeed default: `png`."),
});

// Image sets share one subject and visual style across all outputs.
export const WaveSpeedKwaivgiKlingImageV4p0ImageSetRequestSchema =
  WaveSpeedKwaivgiKlingImageV4p0EditRequestSchema.extend({
    prompt: z
      .string()
      .describe(
        "Describe the subject, style and views in the set. Refer to inputs as <<<image_1>>>, <<<image_2>>> and so on."
      ),
    images: z
      .array(z.string())
      .max(10)
      .optional()
      .describe("Up to 10 reference image URLs shared across the set."),
    aspect_ratio:
      WaveSpeedKwaivgiKlingImageV4p0EditRequestSchema.shape.aspect_ratio.describe(
        "Aspect ratio of every output. When omitted, WaveSpeed chooses it from the prompt and reference images."
      ),
    num_images: z
      .number()
      .int()
      .min(2)
      .max(10)
      .optional()
      .describe(
        "Number of images in the set, from 2 to 10. WaveSpeed defaults to 4."
      ),
  });

// A long image is one vertical page. Ecommerce needs product photos, while
// a webpage can be generated from the prompt alone.
export const WaveSpeedKwaivgiKlingImageV4p0LongImageRequestSchema = z
  .object({
    prompt: z
      .string()
      .describe(
        "Describe the page content, style and layout. Refer to inputs as <<<image_1>>>, <<<image_2>>> and so on."
      ),
    page_type: z
      .enum(["ecommerce", "webpage"])
      .describe(
        "Select a product detail page or a website design. WaveSpeed lists ecommerce as the default and requires this field."
      ),
    images: z
      .array(z.string())
      .max(3)
      .optional()
      .describe(
        "Provide 1–3 product photos for ecommerce or up to 3 optional webpage references. Maximum 30 MB per image."
      ),
    length: z
      .enum(["short", "medium", "long"])
      .optional()
      .describe(
        "Ecommerce layout length in sections: short (about 2–5), medium (6–10) or long (11–18). Defaults to medium. Webpage designs ignore length."
      ),
    resolution: z
      .enum(["1k", "2k"])
      .optional()
      .describe("Page width tier. WaveSpeed defaults to 1k."),
    output_format:
      WaveSpeedKwaivgiKlingImageV4p0EditRequestSchema.shape.output_format,
  })
  .refine(
    ({ page_type, images }) =>
      page_type !== "ecommerce" || (images?.length ?? 0) > 0,
    {
      path: ["images"],
      message: "Ecommerce pages require at least one product photo.",
    }
  );

// kwaivgi/kling-image-v4.0/text-to-image, from WaveSpeed's model catalog
// (GET /api/v3/models) and the model page, both read 2026-11-20 and
// unchanged since the survey. Resolution defaults to 2k, the cheapest
// tier. Aspect ratio defaults to 1:1. There is no images field.
export const WaveSpeedKwaivgiKlingImageV4p0TextToImageRequestSchema = z.object({
  prompt: z
    .string()
    .describe(
      "Text prompt for image generation. Text you quote in the prompt (titles, labels, signs) is rendered in the image."
    ),
  aspect_ratio: z
    .enum(["1:1", "3:2", "2:3", "3:4", "4:3", "9:16", "16:9", "21:9"])
    .optional()
    .describe("Aspect ratio of the generated image. WaveSpeed default: `1:1`."),
  resolution: z
    .enum(["2k", "4k", "8k"])
    .optional()
    .describe(
      "Output resolution. 2k is the cheapest, then 4k, then 8k. WaveSpeed default: `2k`."
    ),
  num_images: z
    .number()
    .int()
    .min(1)
    .max(9)
    .optional()
    .describe(
      "Number of independent output images, 1-9. Each one is billed at the resolution rate. WaveSpeed default: 1."
    ),
  output_format: z
    .enum(["png", "jpeg", "webp"])
    .optional()
    .describe("Output image format. WaveSpeed default: `png`."),
});

// kwaivgi/kling-video-o3-pro/video-edit, from WaveSpeed's model catalog
// (GET /api/v3/models, read 2026-11-02 and 2026-11-06).
export const WaveSpeedKwaivgiKlingVideoO3ProVideoEditRequestSchema = z.object({
  prompt: z
    .string()
    .describe(
      "The positive prompt for the edit. Refer to images as <<<image_1>>>, <<<image_2>>>, ... in array order, the input video as <<<video_1>>> and elements as <<<element_1>>>, <<<element_2>>>, etc."
    ),
  video: z
    .string()
    .describe(
      "URL of the video to edit: .mp4 or .mov, up to 200 MB, 3-15 s (longer videos are trimmed to 15 s), width and height between 700 and 3840 px. The output's length follows it."
    ),
  images: z
    .array(z.string())
    .max(4)
    .optional()
    .describe(
      "Public URLs of up to 4 reference images of the element, scene or style."
    ),
  keep_original_sound: z
    .boolean()
    .optional()
    .describe(
      "Keep the original sound from the video. WaveSpeed default: true."
    ),
  element_list: z
    .array(
      z.object({
        element_id: z
          .string()
          .optional()
          .describe(
            "Element ID returned by kwaivgi/kling-elements or kwaivgi/kling-elements-advanced."
          ),
      })
    )
    .max(3)
    .optional()
    .describe("Up to 3 element references."),
});

// alibaba/happyhorse-1.1/reference-to-video, from WaveSpeed's model catalog
// (GET /api/v3/models, read 2026-11-02 and 2026-11-06).
export const WaveSpeedAlibabaHappyhorse1p1ReferenceToVideoRequestSchema =
  z.object({
    prompt: z
      .string()
      .describe(
        "Text description of the desired scene. Refer to the reference images as [Image 1], [Image 2], ... in array order."
      ),
    images: z
      .array(z.string())
      .max(9)
      .describe("Public URLs of 1-9 reference images."),
    resolution: z
      .enum(["480p", "720p", "1080p"])
      .optional()
      .describe("Resolution of the video. WaveSpeed default: `720p`."),
    aspect_ratio: z
      .enum(["16:9", "9:16", "1:1", "4:3", "3:4", "4:5", "5:4", "9:21", "21:9"])
      .optional()
      .describe("Aspect ratio of the video. WaveSpeed default: `16:9`."),
    duration: z
      .number()
      .int()
      .min(3)
      .max(15)
      .optional()
      .describe("Length of the video in seconds, 3-15. WaveSpeed default: 5."),
    seed: z
      .number()
      .int()
      .optional()
      .describe("Random seed for reproducibility."),
  });

// Shared by the four GPT Image 2.6 inputs in the 2026-12-03 model catalog.
const gptImage2p6Background = z
  .enum(["auto", "transparent", "opaque"])
  .optional()
  .describe(
    "WaveSpeed defaults to `opaque`. With `auto`, the model chooses the background. With `transparent`, WaveSpeed returns a PNG regardless of `output_format`."
  );

// openai/gpt-image-2.6-sunburst/text-to-image, from the request schema on
// WaveSpeed's model page (read 2026-11-16).
export const WaveSpeedOpenaiGptImage2p6SunburstTextToImageRequestSchema =
  z.object({
    prompt: z.string().describe("The positive prompt for the generation."),
    background: gptImage2p6Background,
    aspect_ratio: z
      .enum([
        "1:1",
        "1:2",
        "2:1",
        "1:3",
        "3:1",
        "2:3",
        "3:2",
        "3:4",
        "4:3",
        "4:5",
        "5:4",
        "9:16",
        "16:9",
        "9:21",
        "21:9",
      ])
      .optional()
      .describe("Aspect ratio of the image. WaveSpeed default: `1:1`."),
    resolution: z
      .enum(["1k", "2k", "4k"])
      .optional()
      .describe("Resolution of the image. WaveSpeed default: `1k`."),
    quality: z
      .enum(["low", "medium", "high", "xhigh", "max"])
      .optional()
      .describe(
        "Rendering quality. Higher tiers add detail and cost more. WaveSpeed default: `medium`."
      ),
    complexity: z
      .enum(["low", "medium", "high"])
      .optional()
      .describe(
        "How much planning the model does before drawing. It does not change the price. WaveSpeed default: `high`."
      ),
    output_format: z
      .enum(["png", "jpeg", "webp", "gif", "svg"])
      .optional()
      .describe(
        "Format of the output. `gif` returns an animation, `svg` a vector image. WaveSpeed default: `png`."
      ),
    frame_count: z
      .number()
      .int()
      .min(2)
      .max(16)
      .optional()
      .describe(
        "GIF only: number of animation frames, 2-16. WaveSpeed default: 9."
      ),
    frame_duration_ms: z
      .number()
      .int()
      .min(20)
      .max(2000)
      .optional()
      .describe(
        "GIF only: milliseconds per frame, 20-2000. WaveSpeed default: 200."
      ),
  });

// openai/gpt-image-2.6-sunburst/edit, from the request schema on WaveSpeed's
// model page (read 2026-11-16).
export const WaveSpeedOpenaiGptImage2p6SunburstEditRequestSchema = z.object({
  prompt: z.string().describe("The positive prompt for the generation."),
  background: gptImage2p6Background,
  images: z
    .array(z.string())
    .max(16)
    .describe("Public URLs of 1-16 input images to edit."),
  mask_image: z
    .string()
    .optional()
    .describe(
      "Mask for the first input image: white marks the area to edit, black the area to keep (a PNG whose transparent area marks the edit is also accepted). Use either `mask_image` or `markup_image`."
    ),
  markup_image: z
    .string()
    .optional()
    .describe(
      "Transparent PNG of annotations (circles, arrows, notes) drawn over the first input image to show where and how to edit it. Use either `mask_image` or `markup_image`."
    ),
  aspect_ratio: z
    .enum([
      "1:1",
      "1:2",
      "2:1",
      "1:3",
      "3:1",
      "2:3",
      "3:2",
      "3:4",
      "4:3",
      "4:5",
      "5:4",
      "9:16",
      "16:9",
      "9:21",
      "21:9",
    ])
    .optional()
    .describe(
      "Aspect ratio of the image. When omitted, it follows the input image."
    ),
  resolution: z
    .enum(["1k", "2k", "4k"])
    .optional()
    .describe("Resolution of the image. WaveSpeed default: `1k`."),
  quality: z
    .enum(["low", "medium", "high", "xhigh", "max"])
    .optional()
    .describe(
      "Rendering quality. Higher tiers add detail and cost more. WaveSpeed default: `medium`."
    ),
  complexity: z
    .enum(["low", "medium", "high"])
    .optional()
    .describe(
      "How much planning the model does before drawing. It does not change the price. WaveSpeed default: `high`."
    ),
  output_format: z
    .enum(["png", "jpeg", "webp", "gif"])
    .optional()
    .describe(
      "Format of the output. `gif` returns an animation. WaveSpeed default: `png`."
    ),
  frame_count: z
    .number()
    .int()
    .min(2)
    .max(16)
    .optional()
    .describe(
      "GIF only: number of animation frames, 2-16. WaveSpeed default: 9."
    ),
  frame_duration_ms: z
    .number()
    .int()
    .min(20)
    .max(2000)
    .optional()
    .describe(
      "GIF only: milliseconds per frame, 20-2000. WaveSpeed default: 200."
    ),
});

// openai/gpt-image-2.6-flare/text-to-image: the model page (read 2026-11-16)
// gives it the same request schema as the Sunburst model.
export const WaveSpeedOpenaiGptImage2p6FlareTextToImageRequestSchema =
  WaveSpeedOpenaiGptImage2p6SunburstTextToImageRequestSchema;

// openai/gpt-image-2.6-flare/edit: the model page (read 2026-11-16) gives it
// the same request schema as the Sunburst model.
export const WaveSpeedOpenaiGptImage2p6FlareEditRequestSchema =
  WaveSpeedOpenaiGptImage2p6SunburstEditRequestSchema;

// google/nano-banana-2.1/text-to-image, from the request schema on WaveSpeed's
// model page (read 2026-11-16).
export const WaveSpeedGoogleNanoBanana2p1TextToImageRequestSchema = z.object({
  prompt: z.string().describe("The positive prompt for the generation."),
  aspect_ratio: z
    .enum([
      "1:1",
      "3:2",
      "2:3",
      "3:4",
      "4:3",
      "4:5",
      "5:4",
      "9:16",
      "16:9",
      "21:9",
      "1:4",
      "4:1",
      "1:8",
      "8:1",
    ])
    .optional()
    .describe("Aspect ratio of the image. WaveSpeed default: `1:1`."),
  resolution: z
    .enum(["1k", "2k", "4k"])
    .optional()
    .describe("Resolution of the image. WaveSpeed default: `1k`."),
  output_format: z
    .enum(["png", "jpeg"])
    .optional()
    .describe("Format of the output image. WaveSpeed default: `png`."),
  enable_web_search: z
    .boolean()
    .optional()
    .describe(
      "Let the model use web search for real-time information. Costs more. WaveSpeed default: false."
    ),
  enable_image_search: z
    .boolean()
    .optional()
    .describe(
      "Let the model use image search for real-time information. Costs more. WaveSpeed default: false."
    ),
});

// google/nano-banana-2.1/edit, from the request schema on WaveSpeed's model
// page (read 2026-11-16).
export const WaveSpeedGoogleNanoBanana2p1EditRequestSchema = z.object({
  prompt: z.string().describe("The positive prompt for the generation."),
  images: z
    .array(z.string())
    .max(14)
    .describe("Public URLs of 1-14 input images to edit."),
  aspect_ratio: z
    .enum([
      "1:1",
      "3:2",
      "2:3",
      "3:4",
      "4:3",
      "4:5",
      "5:4",
      "9:16",
      "16:9",
      "21:9",
      "1:4",
      "4:1",
      "1:8",
      "8:1",
    ])
    .optional()
    .describe(
      "Aspect ratio of the image. When omitted, it follows the input image."
    ),
  resolution: z
    .enum(["1k", "2k", "4k"])
    .optional()
    .describe("Resolution of the image. WaveSpeed default: `1k`."),
  output_format: z
    .enum(["png", "jpeg"])
    .optional()
    .describe("Format of the output image. WaveSpeed default: `png`."),
  enable_web_search: z
    .boolean()
    .optional()
    .describe(
      "Let the model use web search for real-time information. Costs more. WaveSpeed default: false."
    ),
  enable_image_search: z
    .boolean()
    .optional()
    .describe(
      "Let the model use image search for real-time information. Costs more. WaveSpeed default: false."
    ),
});

// google/nano-banana-3/text-to-image, from WaveSpeed's model schema
// (GET /center/default/api/v1/model_schema/google/nano-banana-3/text-to-image,
// read 2026-12-09).
export const WaveSpeedGoogleNanoBanana3TextToImageRequestSchema = z
  .object({
    prompt: z
      .string()
      .min(1)
      .describe("The positive prompt for the generation."),
    aspect_ratio: z
      .enum([
        "1:1",
        "3:2",
        "2:3",
        "3:4",
        "4:3",
        "4:5",
        "5:4",
        "9:16",
        "16:9",
        "21:9",
        "1:4",
        "4:1",
        "1:8",
        "8:1",
      ])
      .optional()
      .describe("Aspect ratio of the image. WaveSpeed default: `1:1`."),
    resolution: z
      .enum(["1k", "2k", "4k", "8k"])
      .optional()
      .describe("Resolution of the image. WaveSpeed default: `1k`."),
    background: z
      .enum(["auto", "transparent", "opaque"])
      .optional()
      .describe(
        'Background of the output image. `transparent` returns a PNG with an alpha channel (not available with `output_format: "jpeg"`); `opaque` fills the background; `auto` lets the model decide. WaveSpeed default: `auto`.'
      ),
    output_format: z
      .enum(["png", "jpeg"])
      .optional()
      .describe("Format of the output image. WaveSpeed default: `png`."),
    enable_web_search: z
      .boolean()
      .optional()
      .describe(
        "Let the model use web search for real-time information. Costs more. WaveSpeed default: false."
      ),
    enable_image_search: z
      .boolean()
      .optional()
      .describe(
        "Let the model use image search for real-time information. Costs more. WaveSpeed default: false."
      ),
  })
  .refine(
    ({ background, output_format }) =>
      background !== "transparent" || output_format !== "jpeg",
    {
      path: ["output_format"],
      message:
        'background "transparent" returns a PNG and cannot be combined with output_format "jpeg".',
    }
  );

// google/nano-banana-3/edit, from WaveSpeed's model schema and catalog
// (GET /center/default/api/v1/model_schema/google/nano-banana-3/edit and
// GET /api/v3/models, read 2026-12-09; mask_image added 2026-12-10). Free
// /api/v3/model/price quotes refused 15 images and a 16k resolution; that
// check covers only the price inputs.
export const WaveSpeedGoogleNanoBanana3EditRequestSchema = z
  .object({
    prompt: z
      .string()
      .min(1)
      .describe("The positive prompt for the generation."),
    images: z
      .array(z.string())
      .max(14)
      .describe(
        "Public URLs of up to 14 input images to edit (at most 13 when mask_image is set, since the mask counts toward the 14-image limit)."
      ),
    mask_image: z
      .string()
      .min(1)
      .optional()
      .describe(
        "Optional mask for the first input image: white areas are redrawn, black areas are kept. It must have the first image's aspect ratio. Counts as one of the 14 input images (at most 13 in images with a mask), and aspect_ratio cannot be set together with mask_image."
      ),
    aspect_ratio: z
      .enum([
        "1:1",
        "3:2",
        "2:3",
        "3:4",
        "4:3",
        "4:5",
        "5:4",
        "9:16",
        "16:9",
        "21:9",
        "1:4",
        "4:1",
        "1:8",
        "8:1",
      ])
      .optional()
      .describe(
        "Aspect ratio of the image. When omitted, it follows the input image. Cannot be set together with mask_image."
      ),
    resolution: z
      .enum(["1k", "2k", "4k", "8k"])
      .optional()
      .describe("Resolution of the image. WaveSpeed default: `1k`."),
    background: z
      .enum(["auto", "transparent", "opaque"])
      .optional()
      .describe(
        'Background of the output image. `transparent` returns a PNG with an alpha channel (not available with `output_format: "jpeg"`); `opaque` fills the background; `auto` lets the model decide from the prompt and the input images. WaveSpeed default: `auto`.'
      ),
    enable_web_search: z
      .boolean()
      .optional()
      .describe(
        "Let the model use web search for real-time information. Costs more. WaveSpeed default: false."
      ),
    enable_image_search: z
      .boolean()
      .optional()
      .describe(
        "Let the model use image search for real-time information. Costs more. WaveSpeed default: false."
      ),
    output_format: z
      .enum(["png", "jpeg"])
      .optional()
      .describe("Format of the output image. WaveSpeed default: `png`."),
  })
  .refine(
    ({ background, output_format }) =>
      background !== "transparent" || output_format !== "jpeg",
    {
      path: ["output_format"],
      message:
        'background "transparent" returns a PNG and cannot be combined with output_format "jpeg".',
    }
  )
  .refine(({ mask_image, images }) => !mask_image || images.length <= 13, {
    path: ["images"],
    message: "With a mask_image, at most 13 input images may be provided.",
  })
  .refine(
    ({ mask_image, aspect_ratio }) => !mask_image || aspect_ratio === undefined,
    {
      path: ["aspect_ratio"],
      message: "aspect_ratio cannot be set together with mask_image.",
    }
  );

// google/nano-banana-3/text-to-vector, from WaveSpeed's model schema
// (GET /center/default/api/v1/model_schema/google/nano-banana-3/text-to-vector,
// read 2026-12-10). The output is one SVG. The model's price takes no inputs,
// so the free /api/v3/model/price quote validates none of these fields (it
// quoted 15 images and an off-list aspect_ratio).
export const WaveSpeedGoogleNanoBanana3TextToVectorRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .describe("Describe the graphic, including any text to set in quotes."),
  images: z
    .array(z.string())
    .max(14)
    .optional()
    .describe(
      "Public URLs of up to 14 optional reference images for style, subject or layout."
    ),
  aspect_ratio: z
    .enum([
      "1:1",
      "3:2",
      "2:3",
      "3:4",
      "4:3",
      "4:5",
      "5:4",
      "9:16",
      "16:9",
      "21:9",
      "1:4",
      "4:1",
      "1:8",
      "8:1",
    ])
    .optional()
    .describe("Aspect ratio of the SVG canvas. WaveSpeed default: `1:1`."),
});

// google/nano-banana-3/layer-decomposition, from WaveSpeed's model schema
// (GET /center/default/api/v1/model_schema/google/nano-banana-3/layer-decomposition,
// read 2026-12-10). The outputs are a filled-in background plus one
// transparent PNG per object. Free /api/v3/model/price quotes the same day
// refused 2, 7 and 3.5 layers and an 8k resolution, the model's two price
// inputs; the quote does not check image or prompt.
export const WaveSpeedGoogleNanoBanana3LayerDecompositionRequestSchema =
  z.object({
    image: z
      .string()
      .min(1)
      .describe("URL of the image to decompose into layers."),
    prompt: z
      .string()
      .optional()
      .describe(
        "Optional guidance for the split, for example which objects or text should get a layer of their own. Leave it out to let the model decide."
      ),
    num_layers: z
      .number()
      .int()
      .min(3)
      .max(6)
      .optional()
      .describe(
        "How many layers to split the image into, the background included, from 3 to 6. Billed per layer. WaveSpeed default: 4."
      ),
    resolution: z
      .enum(["1k", "2k", "4k"])
      .optional()
      .describe("Resolution of the layers. WaveSpeed default: `1k`."),
  });

// google/nano-banana-3/upscale, from WaveSpeed's model schema
// (GET /center/default/api/v1/model_schema/google/nano-banana-3/upscale, read
// 2026-12-10). Free /api/v3/model/price quotes the same day refused a 1k, 16k
// and 4K resolution, the model's one price input; the quote does not check
// image or output_format.
export const WaveSpeedGoogleNanoBanana3UpscaleRequestSchema = z.object({
  image: z
    .string()
    .min(1)
    .describe("URL of the image to upscale. Transparency is kept."),
  resolution: z
    .enum(["2k", "4k", "8k"])
    .optional()
    .describe(
      "Target resolution. Billed per resolution. WaveSpeed default: `2k`."
    ),
  output_format: z
    .enum(["png", "jpeg"])
    .optional()
    .describe(
      "Format of the output image; `png` keeps transparency. WaveSpeed default: `png`."
    ),
});

// Shared by the four GPT Image 2.5 inputs in the 2026-12-03 model catalog.
const gptImage2p5Background = z
  .enum(["auto", "transparent", "opaque"])
  .optional()
  .describe(
    "WaveSpeed defaults to `opaque`. With `auto`, the model chooses the background. With `transparent`, WaveSpeed returns a PNG regardless of `output_format`."
  );

// openai/gpt-image-2.5-sunburst/text-to-image, from the request schema on
// WaveSpeed's model page (read 2026-11-16). The 2026-12-03 catalog adds
// optional `background`. Unlike GPT Image 2.6 it has no `complexity`, no gif
// or svg output and no frame controls.
export const WaveSpeedOpenaiGptImage2p5SunburstTextToImageRequestSchema =
  z.object({
    prompt: z.string().describe("The positive prompt for the generation."),
    background: gptImage2p5Background,
    aspect_ratio: z
      .enum([
        "1:1",
        "1:2",
        "2:1",
        "1:3",
        "3:1",
        "2:3",
        "3:2",
        "3:4",
        "4:3",
        "4:5",
        "5:4",
        "9:16",
        "16:9",
        "9:21",
        "21:9",
      ])
      .optional()
      .describe("Aspect ratio of the image. WaveSpeed default: `1:1`."),
    resolution: z
      .enum(["1k", "2k", "4k"])
      .optional()
      .describe("Resolution of the image. WaveSpeed default: `1k`."),
    quality: z
      .enum(["low", "medium", "high", "xhigh", "max"])
      .optional()
      .describe(
        "Rendering quality. Higher tiers add detail and cost more. WaveSpeed default: `medium`."
      ),
    output_format: z
      .enum(["png", "jpeg", "webp"])
      .optional()
      .describe("Format of the output image. WaveSpeed default: `png`."),
  });

// openai/gpt-image-2.5-flare/text-to-image: the model page (read 2026-11-16)
// gives it the same request schema as the Sunburst model.
export const WaveSpeedOpenaiGptImage2p5FlareTextToImageRequestSchema =
  WaveSpeedOpenaiGptImage2p5SunburstTextToImageRequestSchema;

// openai/gpt-image-2.5-sunburst/edit, from WaveSpeed's model catalog
// (GET /api/v3/models, read 2026-11-20; `background` re-read 2026-12-03).
// Unlike the GPT Image 2.6 edit it has no `markup_image`, no `complexity`,
// no gif output and no frame controls.
export const WaveSpeedOpenaiGptImage2p5SunburstEditRequestSchema = z.object({
  prompt: z.string().describe("The positive prompt for the generation."),
  background: gptImage2p5Background,
  images: z
    .array(z.string())
    .max(16)
    .describe("Public URLs of 1-16 input images to edit."),
  mask_image: z
    .string()
    .optional()
    .describe(
      "Mask for the first input image: white marks the area to edit, black the area to keep (a PNG whose transparent area marks the edit is also accepted). It is resized to the first image."
    ),
  aspect_ratio: z
    .enum([
      "1:1",
      "1:2",
      "2:1",
      "1:3",
      "3:1",
      "2:3",
      "3:2",
      "3:4",
      "4:3",
      "4:5",
      "5:4",
      "9:16",
      "16:9",
      "9:21",
      "21:9",
    ])
    .optional()
    .describe(
      "Aspect ratio of the image. When omitted, it follows the input image."
    ),
  resolution: z
    .enum(["1k", "2k", "4k"])
    .optional()
    .describe("Resolution of the image. WaveSpeed default: `1k`."),
  quality: z
    .enum(["low", "medium", "high", "xhigh", "max"])
    .optional()
    .describe(
      "Rendering quality. Higher tiers add detail and cost more. WaveSpeed default: `medium`."
    ),
  output_format: z
    .enum(["png", "jpeg", "webp"])
    .optional()
    .describe("Format of the output image. WaveSpeed default: `png`."),
});

// openai/gpt-image-2.5-flare/edit: WaveSpeed's catalog (read 2026-11-20)
// gives it the same request schema as the Sunburst model.
export const WaveSpeedOpenaiGptImage2p5FlareEditRequestSchema =
  WaveSpeedOpenaiGptImage2p5SunburstEditRequestSchema;

// pruna-ai/p-video-2-pro/image-to-video, from WaveSpeed's model catalog
// (GET /api/v3/models, read 2026-11-18).
export const WaveSpeedPrunaAiPVideo2ProImageToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .describe("Text prompt describing the video to generate."),
  image: z
    .string()
    .min(1)
    .describe(
      "First frame: a public URL of the reference image, which sets the output canvas."
    ),
  last_image: z
    .string()
    .min(1)
    .optional()
    .describe("Last frame: a public URL of an optional reference image."),
  duration: z
    .number()
    .int()
    .min(5)
    .max(15)
    .optional()
    .describe("Length of the video in seconds, 5-15. WaveSpeed default: 5."),
  resolution: z
    .enum(["480p", "768p"])
    .optional()
    .describe("Resolution of the video. WaveSpeed default: `768p`."),
  mode: z
    .enum(["speed", "quality", "cost"])
    .optional()
    .describe(
      "Generation mode: `cost` bills less at the quality of `speed`, `speed` renders faster, and `quality` renders at higher quality. WaveSpeed default: `speed`."
    ),
  prompt_upsampler: z
    .enum(["off", "turbo", "max"])
    .optional()
    .describe(
      "Prompt expansion, independent of `mode`; it does not change the price. WaveSpeed default: `turbo`."
    ),
  seed: z
    .number()
    .int()
    .optional()
    .describe("Random seed for reproducible output. Omit for a random seed."),
});

// openai/gpt-image-2/text-to-image, from the request schema on WaveSpeed's
// model page (read 2026-11-16): the GPT Image 2.5 fields with three quality
// tiers instead of five.
export const WaveSpeedOpenaiGptImage2TextToImageRequestSchema = z.object({
  prompt: z.string().describe("The positive prompt for the generation."),
  aspect_ratio: z
    .enum([
      "1:1",
      "1:2",
      "2:1",
      "1:3",
      "3:1",
      "2:3",
      "3:2",
      "3:4",
      "4:3",
      "4:5",
      "5:4",
      "9:16",
      "16:9",
      "9:21",
      "21:9",
    ])
    .optional()
    .describe("Aspect ratio of the image. WaveSpeed default: `1:1`."),
  resolution: z
    .enum(["1k", "2k", "4k"])
    .optional()
    .describe("Resolution of the image. WaveSpeed default: `1k`."),
  quality: z
    .enum(["low", "medium", "high"])
    .optional()
    .describe(
      "Quality of the image. Higher quality costs more. WaveSpeed default: `medium`."
    ),
  output_format: z
    .enum(["png", "jpeg", "webp"])
    .optional()
    .describe("Format of the output image. WaveSpeed default: `png`."),
});

export const WaveSpeedOpenaiGptImage2EditRequestSchema =
  WaveSpeedOpenaiGptImage2TextToImageRequestSchema.extend({
    images: z
      .array(z.string())
      .min(1)
      .max(16)
      .describe("URLs of 1–16 input images to edit."),
    aspect_ratio:
      WaveSpeedOpenaiGptImage2TextToImageRequestSchema.shape.aspect_ratio.describe(
        "Aspect ratio of the output. When omitted, it follows the input image."
      ),
  });

// x-ai/grok-imagine-image-v2.0/text-to-image, from the request schema on
// WaveSpeed's model page (read 2026-11-16).
export const WaveSpeedXAiGrokImagineImageV2p0TextToImageRequestSchema =
  z.object({
    prompt: z
      .string()
      .min(1)
      .describe("Text description of the image to generate."),
    aspect_ratio: z
      .enum([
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
      ])
      .optional()
      .describe("Aspect ratio of the image. WaveSpeed default: `1:1`."),
    resolution: z
      .enum(["1k", "2k"])
      .optional()
      .describe(
        "Resolution tier of the image. WaveSpeed default: `2k`, the more expensive tier."
      ),
    quality: z
      .enum(["low", "medium"])
      .optional()
      .describe(
        "Quality tier. WaveSpeed default: `medium`, the more expensive tier."
      ),
  });

// bytedance/seedream-v5.5/edit, from WaveSpeed's model catalog (2026-12-03).
export const WaveSpeedBytedanceSeedreamV5p5EditRequestSchema = z.object({
  prompt: z.string().describe("The positive prompt for the generation."),
  images: z
    .array(z.string())
    .max(10)
    .describe(
      "URLs of the images to edit, up to 10. Each one adds to the price."
    ),
  aspect_ratio: z
    .enum([
      "1:1",
      "1:2",
      "2:1",
      "1:3",
      "3:1",
      "2:3",
      "3:2",
      "3:4",
      "4:3",
      "4:5",
      "5:4",
      "9:16",
      "16:9",
      "9:21",
      "21:9",
    ])
    .optional()
    .describe(
      "Aspect ratio of the image. When omitted, it follows the input image."
    ),
  resolution: z
    .enum(["1k", "1.5k", "2k", "3k"])
    .optional()
    .describe(
      "Output resolution. WaveSpeed defaults to `1k`. The 1k and 1.5k tiers cost the same."
    ),
  output_format: z
    .enum(["jpeg", "png"])
    .optional()
    .describe(
      "Format of the output image. A transparent background always returns a png. WaveSpeed default: `png`."
    ),
  background: z
    .enum(["auto", "transparent", "opaque"])
    .optional()
    .describe(
      "`transparent` returns a png with an alpha channel, `opaque` a solid background, and `auto` lets the model decide from the prompt and output format. WaveSpeed default: `auto`."
    ),
});

// Text generation takes the same output controls as editing, with a square default.
export const WaveSpeedBytedanceSeedreamV5p5RequestSchema =
  WaveSpeedBytedanceSeedreamV5p5EditRequestSchema.omit({ images: true }).extend(
    {
      aspect_ratio:
        WaveSpeedBytedanceSeedreamV5p5EditRequestSchema.shape.aspect_ratio.describe(
          "Aspect ratio of the generated image. WaveSpeed defaults to 1:1."
        ),
    }
  );

// The first output is the base image. Each subsequent output is a transparent PNG layer.
export const WaveSpeedBytedanceSeedreamV5p5LayerDecompositionRequestSchema =
  z.object({
    image: z
      .string()
      .describe("URL of the PNG or JPEG image to separate into layers."),
    prompt: z
      .string()
      .optional()
      .describe("Objects or groups to isolate into layers."),
    resolution: z
      .enum(["1k", "1.5k", "2k"])
      .optional()
      .describe(
        "Output resolution. WaveSpeed defaults to 1k. The 1k and 1.5k tiers cost the same."
      ),
    max_images: z
      .number()
      .int()
      .min(2)
      .max(100)
      .optional()
      .describe(
        "Maximum number of images including the base, from 2 to 100. WaveSpeed defaults to 30 and bills for this limit even if fewer layers are returned."
      ),
    output_format: z
      .enum(["jpeg", "png"])
      .optional()
      .describe(
        "Format of the base image. Defaults to png. All subsequent layers are transparent PNGs."
      ),
  });

// skywork-ai/skyreels-v4/text-to-video, from WaveSpeed's model catalog
// (GET /api/v3/models, read 2026-11-18).
export const WaveSpeedSkyworkAiSkyreelsV4TextToVideoRequestSchema = z.object({
  prompt: z.string().describe("The prompt describing the video to generate."),
  duration: z
    .number()
    .int()
    .min(3)
    .max(15)
    .optional()
    .describe("Length of the video in seconds, 3-15. WaveSpeed default: 5."),
  aspect_ratio: z
    .enum(["16:9", "9:16", "1:1"])
    .optional()
    .describe("Aspect ratio of the video. WaveSpeed default: `16:9`."),
  resolution: z
    .enum(["480p", "720p", "1080p"])
    .optional()
    .describe("Resolution of the video. WaveSpeed default: `1080p`."),
  sound: z
    .boolean()
    .optional()
    .describe(
      "Generate sound effects with the video. WaveSpeed default: false."
    ),
  mode: z
    .enum(["std", "fast"])
    .optional()
    .describe(
      "Quality/performance mode. `fast` currently requires `sound` false. WaveSpeed default: `std`."
    ),
});

// skywork-ai/skyreels-v4/image-to-video, from WaveSpeed's model catalog
// (GET /api/v3/models, read 2026-11-20). The first-frame image sets the
// framing, so there is no aspect_ratio; last_image and images add frames.
export const WaveSpeedSkyworkAiSkyreelsV4ImageToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .describe("The prompt describing the video motion or camera behavior."),
  image: z.string().describe("First frame image URL."),
  last_image: z.string().optional().describe("Optional end frame image URL."),
  images: z
    .array(z.string())
    .max(6)
    .optional()
    .describe("Optional middle frame image URLs. Upload up to 6 images."),
  duration: z
    .number()
    .int()
    .min(3)
    .max(15)
    .optional()
    .describe("Length of the video in seconds, 3-15. WaveSpeed default: 5."),
  resolution: z
    .enum(["480p", "720p", "1080p"])
    .optional()
    .describe("Output video resolution. WaveSpeed default: `1080p`."),
  sound: z
    .boolean()
    .optional()
    .describe(
      "Whether to generate sound effects with the video. WaveSpeed default: false."
    ),
  mode: z
    .enum(["std", "fast"])
    .optional()
    .describe(
      "Quality/performance mode. `fast` currently requires `sound` false. WaveSpeed default: `std`."
    ),
});

// WaveSpeed's SkyReels V4 reference-to-video catalog, read 2026-11-25.
export const WaveSpeedSkyworkAiSkyreelsV4ReferenceToVideoRequestSchema =
  z.object({
    prompt: WaveSpeedSkyworkAiSkyreelsV4TextToVideoRequestSchema.shape.prompt,
    images: z
      .array(z.string())
      .max(3)
      .optional()
      .describe("Up to three reference image URLs."),
    ref_videos: z
      .array(z.string())
      .max(1)
      .optional()
      .describe("Up to one reference video URL."),
    aspect_ratio:
      WaveSpeedSkyworkAiSkyreelsV4TextToVideoRequestSchema.shape.aspect_ratio,
    duration:
      WaveSpeedSkyworkAiSkyreelsV4TextToVideoRequestSchema.shape.duration,
    resolution:
      WaveSpeedSkyworkAiSkyreelsV4TextToVideoRequestSchema.shape.resolution,
    sound: WaveSpeedSkyworkAiSkyreelsV4TextToVideoRequestSchema.shape.sound,
    mode: WaveSpeedSkyworkAiSkyreelsV4TextToVideoRequestSchema.shape.mode,
  });

// microsoft/mai-image-2.7/edit, from WaveSpeed's model catalog
// (GET /api/v3/models) and the model page / llms.txt, all read 2026-11-25.
// Only prompt (max 20000 chars) and 1-5 input images are accepted.
export const WaveSpeedMicrosoftMaiImage2p7EditRequestSchema = z.object({
  prompt: z
    .string()
    .max(20000)
    .describe(
      "Text prompt describing the image edit or how to combine the input images."
    ),
  images: z
    .array(z.string())
    .min(1)
    .max(5)
    .describe(
      "Input image URLs to edit or combine, 1-5. Each input image adds to the price."
    ),
});

// microsoft/mai-image-2.7/text-to-image, WaveSpeed catalog and model page, 2026-11-25.
export const WaveSpeedMicrosoftMaiImage2p7TextToImageRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(20000)
    .describe("Text describing the image to generate."),
  aspect_ratio: z
    .enum([
      "1:1",
      "16:9",
      "9:16",
      "4:3",
      "3:4",
      "3:2",
      "2:3",
      "21:9",
      "9:21",
      "4:1",
      "1:4",
    ])
    .optional()
    .describe("Aspect ratio of the image. WaveSpeed defaults to 1:1."),
  resolution: z
    .enum(["1k", "2k"])
    .optional()
    .describe("Output size tier. WaveSpeed defaults to 1k."),
});

// Flash and standard text-to-image accept the same prompt, ratios and widths.
export const WaveSpeedMicrosoftMaiImage2p7FlashTextToImageRequestSchema =
  WaveSpeedMicrosoftMaiImage2p7TextToImageRequestSchema;

// microsoft/mai-image-2.7-flash/edit, from WaveSpeed's model catalog
// (GET /api/v3/models) read 2026-11-25: required prompt (max 20000 chars)
// and 1-5 input images; no other field is accepted.
export const WaveSpeedMicrosoftMaiImage2p7FlashEditRequestSchema = z.object({
  prompt: z
    .string()
    .max(20000)
    .describe(
      "Describe the edit, or how to combine the input images. Say what to change and what must stay the same."
    ),
  images: z
    .array(z.string())
    .min(1)
    .max(5)
    .describe(
      "Input image URLs (1-5). One image is edited; several are combined. Each input image adds to the price."
    ),
});

// The catalog and the model's downloadable schema agree on the required
// prompt and the five aspect ratios (2026-11-30).
export const WaveSpeedSandAiMagi2ImageToVideoRequestSchema = z.object({
  image: z.string().min(1).describe("Public URL of the starting image."),
  prompt: z
    .string()
    .max(15000)
    .describe("Motion, camera and sound guidance, up to 15,000 characters."),
  last_image: z
    .string()
    .min(1)
    .optional()
    .describe("Public URL of the optional last frame."),
  aspect_ratio: z
    .enum(["16:9", "9:16", "1:1", "4:3", "3:4"])
    .optional()
    .describe("Output aspect ratio. Defaults to the starting image's framing."),
  duration: z
    .number()
    .int()
    .min(4)
    .max(30)
    .optional()
    .describe(
      "Video length in whole seconds, from 4 to 30. WaveSpeed default: 5."
    ),
  generate_audio: z
    .boolean()
    .optional()
    .describe(
      "Generate audio with the video. WaveSpeed default: true. Audio does not change the price."
    ),
});

export const WaveSpeedSandAiMagi2TextToVideoRequestSchema = z.object({
  prompt: WaveSpeedSandAiMagi2ImageToVideoRequestSchema.shape.prompt.describe(
    "Describe the scene, motion, camera and desired sound, up to 15,000 characters."
  ),
  aspect_ratio: z
    .enum(["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"])
    .optional()
    .describe("Output aspect ratio. WaveSpeed default: `16:9`."),
  duration: WaveSpeedSandAiMagi2ImageToVideoRequestSchema.shape.duration,
  generate_audio:
    WaveSpeedSandAiMagi2ImageToVideoRequestSchema.shape.generate_audio,
});

export const WaveSpeedSandAiMagi2ReferenceToVideoRequestSchema = z.object({
  prompt: WaveSpeedSandAiMagi2TextToVideoRequestSchema.shape.prompt.describe(
    "Describe the video and the role of each reference, up to 15,000 characters."
  ),
  images: z
    .array(z.string())
    .max(10)
    .optional()
    .describe("Up to 10 reference image URLs."),
  videos: z
    .array(z.string())
    .max(5)
    .optional()
    .describe(
      "Up to 5 reference video URLs, 2–30 seconds each and 30 seconds total. WaveSpeed trims longer clips."
    ),
  audios: z
    .array(z.string())
    .max(5)
    .optional()
    .describe(
      "Up to 5 reference audio URLs, 2–30 seconds each and 30 seconds total. WaveSpeed trims longer clips."
    ),
  aspect_ratio: WaveSpeedSandAiMagi2TextToVideoRequestSchema.shape.aspect_ratio,
  duration: WaveSpeedSandAiMagi2TextToVideoRequestSchema.shape.duration,
  generate_audio:
    WaveSpeedSandAiMagi2TextToVideoRequestSchema.shape.generate_audio,
});

export const WaveSpeedKwaivgiKlingV4p0FlashImageToVideoRequestSchema = z.object(
  {
    image: z.string().min(1).describe("First frame image URL (JPEG or PNG)."),
    prompt: z.string().describe("Describe the motion, camera and sound."),
    duration: z
      .number()
      .int()
      .min(3)
      .max(20)
      .optional()
      .describe(
        "Output length in whole seconds, from 3 to 20. WaveSpeed default: 5."
      ),
    aspect_ratio: z
      .enum(["16:9", "9:16", "1:1", "21:9"])
      .optional()
      .describe(
        "Output aspect ratio. Omit to use the first frame's aspect ratio."
      ),
  }
);

export const WaveSpeedKwaivgiKlingV4p0FlashTextToVideoRequestSchema =
  WaveSpeedKwaivgiKlingV4p0FlashImageToVideoRequestSchema.omit({
    image: true,
  }).extend({
    prompt: z
      .string()
      .describe("Describe the video and the sound to generate."),
    aspect_ratio:
      WaveSpeedKwaivgiKlingV4p0FlashImageToVideoRequestSchema.shape.aspect_ratio.describe(
        "Output aspect ratio. WaveSpeed default: 16:9."
      ),
  });

const klingV4p0OutputSettings = z
  .object({
    duration: z
      .number()
      .int()
      .min(3)
      .max(30)
      .optional()
      .describe(
        "Output length in whole seconds, from 3 to 30. WaveSpeed default: 5."
      ),
    resolution: z
      .enum(["720p", "1080p", "4k"])
      .optional()
      .describe("Output resolution. WaveSpeed default: 720p."),
    dynamic_range: z
      .enum(["sdr", "hdr"])
      .optional()
      .describe(
        "HDR uses 10-bit HLG at 1080p or 4k and costs extra per output second. WaveSpeed default: sdr."
      ),
  })
  .refine(
    ({ dynamic_range, resolution }) =>
      dynamic_range !== "hdr" || resolution === "1080p" || resolution === "4k",
    {
      path: ["dynamic_range"],
      message: "HDR requires 1080p or 4k resolution.",
    }
  );

export const WaveSpeedKwaivgiKlingV4p0TextToVideoRequestSchema =
  klingV4p0OutputSettings.safeExtend({
    prompt: WaveSpeedKwaivgiKlingV4p0FlashTextToVideoRequestSchema.shape.prompt,
    aspect_ratio:
      WaveSpeedKwaivgiKlingV4p0FlashTextToVideoRequestSchema.shape.aspect_ratio,
  });

export const WaveSpeedKwaivgiKlingV4p0ImageToVideoRequestSchema =
  klingV4p0OutputSettings
    .safeExtend({
      image:
        WaveSpeedKwaivgiKlingV4p0FlashImageToVideoRequestSchema.shape.image,
      prompt:
        WaveSpeedKwaivgiKlingV4p0FlashImageToVideoRequestSchema.shape.prompt,
      aspect_ratio:
        WaveSpeedKwaivgiKlingV4p0FlashImageToVideoRequestSchema.shape
          .aspect_ratio,
      last_image: z
        .string()
        .min(1)
        .optional()
        .describe("Optional last frame image URL."),
      keyframes: z
        .array(z.string().min(1))
        .max(9)
        .optional()
        .describe(
          "Intermediate frame URLs in order. The first frame, keyframes and optional last frame total at most ten images."
        ),
    })
    .refine(
      ({ keyframes, last_image }) =>
        !last_image || (keyframes?.length ?? 0) <= 8,
      {
        path: ["keyframes"],
        message:
          "With a last frame, at most eight intermediate frames fit the ten-image limit.",
      }
    );

const klingReferenceSound = z.refine<{
  keep_original_sound?: boolean;
  videos?: string[];
}>(
  ({ keep_original_sound, videos }) =>
    !keep_original_sound || Boolean(videos?.length),
  {
    path: ["keep_original_sound"],
    message: "Keeping the original sound requires a reference video.",
  }
);

export const WaveSpeedKwaivgiKlingV4p0FlashReferenceToVideoRequestSchema =
  WaveSpeedKwaivgiKlingV4p0FlashTextToVideoRequestSchema.extend({
    prompt: z
      .string()
      .describe(
        "Describe the video. Refer to images as @Image1, @Image2 and clips as @Video1, @Video2 in array order."
      ),
    images: z
      .array(z.string().min(1))
      .max(10)
      .optional()
      .describe("Up to ten reference image URLs."),
    videos: z
      .array(z.string().min(1))
      .max(5)
      .optional()
      .describe(
        "Up to five reference video URLs for motion, camera and pacing. WaveSpeed uses up to 20 seconds of combined footage."
      ),
    keep_original_sound: z
      .boolean()
      .optional()
      .describe(
        "Keep audio from the reference video. Requires a video when enabled. WaveSpeed default: false."
      ),
    aspect_ratio: z
      .enum(["auto", "16:9", "9:16", "1:1", "21:9"])
      .optional()
      .describe(
        "Output aspect ratio. Auto follows the reference media. WaveSpeed default: auto."
      ),
  }).check(klingReferenceSound);

export const WaveSpeedKwaivgiKlingV4p0ReferenceToVideoRequestSchema =
  klingV4p0OutputSettings
    .safeExtend({
      prompt: z
        .string()
        .describe(
          "Describe the video. Refer to images as @Image1, clips as @Video1 and audio as @Audio1, numbered in array order."
        ),
      images:
        WaveSpeedKwaivgiKlingV4p0FlashReferenceToVideoRequestSchema.shape
          .images,
      videos:
        WaveSpeedKwaivgiKlingV4p0FlashReferenceToVideoRequestSchema.shape.videos.describe(
          "Up to five reference video URLs for motion, camera and pacing. WaveSpeed uses up to 30 seconds in total."
        ),
      audios: z
        .array(z.string().min(1))
        .max(3)
        .optional()
        .describe(
          "Up to three reference audio URLs, 5–30 seconds each. Across all media types a request accepts at most 15 files."
        ),
      keep_original_sound:
        WaveSpeedKwaivgiKlingV4p0FlashReferenceToVideoRequestSchema.shape
          .keep_original_sound,
      aspect_ratio:
        WaveSpeedKwaivgiKlingV4p0FlashReferenceToVideoRequestSchema.shape
          .aspect_ratio,
    })
    .check(klingReferenceSound)
    .refine(
      ({ images, videos, audios }) =>
        (images?.length ?? 0) + (videos?.length ?? 0) + (audios?.length ?? 0) <=
        15,
      {
        message:
          "At most 15 reference images, videos and audio files are allowed in total.",
      }
    );

export const WaveSpeedKwaivgiKlingV4p0FlashVideoEditRequestSchema = z.object({
  prompt: z
    .string()
    .describe(
      "Describe the edit. Refer to reference images as @Image1, @Image2 in array order."
    ),
  video: z
    .string()
    .min(1)
    .describe(
      "URL of the source video. The output follows its length, 3–20 seconds. Longer inputs are trimmed to 20 seconds."
    ),
  images:
    WaveSpeedKwaivgiKlingV4p0FlashReferenceToVideoRequestSchema.shape.images,
  keep_original_sound: z
    .boolean()
    .optional()
    .describe(
      "Keep the source video's audio. By default WaveSpeed generates synchronized audio. WaveSpeed default: false."
    ),
  aspect_ratio:
    WaveSpeedKwaivgiKlingV4p0FlashImageToVideoRequestSchema.shape.aspect_ratio.describe(
      "Output aspect ratio. Omit to use the source video's framing."
    ),
});

export const WaveSpeedKwaivgiKlingV4p0VideoEditRequestSchema =
  WaveSpeedKwaivgiKlingV4p0FlashVideoEditRequestSchema.extend({
    prompt: z
      .string()
      .describe(
        "Describe the edit. Use @Video1 for the source, @Image1 for the first image and @Audio1 for the first audio reference."
      ),
    video: z
      .string()
      .min(1)
      .describe(
        "URL of the source video, 3–30 seconds. WaveSpeed trims longer inputs to 30 seconds."
      ),
    audios:
      WaveSpeedKwaivgiKlingV4p0ReferenceToVideoRequestSchema.shape.audios.describe(
        "Up to three reference audio URLs, 5–30 seconds each, to guide voices and sound."
      ),
    resolution: klingV4p0OutputSettings.shape.resolution,
    duration: klingV4p0OutputSettings.shape.duration.describe(
      "Output length in whole seconds, from 3 to 30. Omit to use the source video's length."
    ),
  });

export const WaveSpeedKwaivgiKlingV4p0VideoExtendRequestSchema = z.object({
  prompt: z
    .string()
    .describe(
      "Describe the action, camera movement and sound for the continuation."
    ),
  video: z
    .string()
    .min(1)
    .describe(
      "URL of the source video. The extension begins at its last frame and is appended to the original clip."
    ),
  last_image:
    WaveSpeedKwaivgiKlingV4p0ImageToVideoRequestSchema.shape.last_image.describe(
      "Optional target image URL for the final frame of the continuation."
    ),
  duration: klingV4p0OutputSettings.shape.duration.describe(
    "Length of the new segment in whole seconds, from 3 to 30. WaveSpeed default: 5."
  ),
  resolution: klingV4p0OutputSettings.shape.resolution,
});

// elevenlabs/eleven-v4-turbo, from WaveSpeed's model schema
// (GET /center/default/api/v1/model_schema/elevenlabs/eleven-v4-turbo, read
// 2026-12-25). Free /api/v3/model/price quotes accepted 10,000 characters
// and refused empty or missing text and 10,001 characters.
export const WaveSpeedElevenlabsElevenV4TurboRequestSchema = z.object({
  text: z
    .string()
    .min(1)
    .max(10000)
    .describe(
      "Text to convert to speech. Supports expressive audio tags such as [whispering] and [laughing]. Maximum 10,000 characters for this endpoint."
    ),
  voice_id: z
    .string()
    .min(1)
    .describe(
      "The voice to use for speech generation. Choose a preset voice name (such as Alicia, Aria, Callum, Charlotte, Adam, Bella) or enter any ElevenLabs voice ID. WaveSpeed default in UI: `Alicia`."
    ),
  stability: z
    .number()
    .min(0)
    .max(1)
    .optional()
    .describe(
      "How consistent the delivery stays, 0-1. Lower values allow more expressive variation; higher values favor consistency. WaveSpeed default: 0.5."
    ),
  similarity: z
    .number()
    .min(0)
    .max(1)
    .optional()
    .describe(
      "How closely the generated speech follows the selected voice, 0-1. Higher values increase voice similarity. WaveSpeed default: 0.75."
    ),
});

// elevenlabs/eleven-v4, from WaveSpeed's model schema
// (GET /center/default/api/v1/model_schema/elevenlabs/eleven-v4, read
// 2026-12-25). The request schema matches eleven-v4-turbo's, including the
// 10,000-character text limit, so both models share one field set.
export const WaveSpeedElevenlabsElevenV4RequestSchema = z.object(
  WaveSpeedElevenlabsElevenV4TurboRequestSchema.shape
);

// elevenlabs/music, from WaveSpeed's model schema
// (GET /center/default/api/v1/model_schema/elevenlabs/music, read 2026-12-11
// and re-verified 2026-12-13). `music_length_ms` (integer 5,000–300,000 ms,
// default 10,000 ms) is the sole price input ($0.01/s prorated to the exact
// millisecond, no rounding: $0.05 at 5,000 ms, $0.10 at 10,000 ms, $3.00 at
// 300,000 ms); free /api/v3/model/price quotes refused out-of-range,
// non-integer, string, and null `music_length_ms` with HTTP 400. Non-pricing
// fields (`prompt`, `force_instrumental`, `output_format`) are not validated
// by the quote endpoint.
export const WaveSpeedElevenlabsMusicRequestSchema = z.object({
  prompt: z
    .string()
    .max(4096)
    .describe(
      "Text description of the music you want to generate. Maximum 4,096 characters."
    ),
  music_length_ms: z
    .number()
    .int()
    .min(5000)
    .max(300000)
    .optional()
    .describe(
      "Target duration in milliseconds (5,000–300,000 ms, i.e., 5 seconds to 5 minutes). Billed at $0.01/s prorated to the exact millisecond. WaveSpeed default: 10000."
    ),
  force_instrumental: z
    .boolean()
    .optional()
    .describe(
      "Generate instrumental music without vocals. WaveSpeed default: true."
    ),
  output_format: z
    .enum([
      "mp3_standard",
      "mp3_high_quality",
      "wav_16khz",
      "wav_22khz",
      "wav_24khz",
      "wav_cd_quality",
    ])
    .optional()
    .describe(
      "Audio output format and quality. WaveSpeed default: `mp3_standard`."
    ),
});

// elevenlabs/music-v2, from WaveSpeed's model schema
// (GET /center/default/api/v1/model_schema/elevenlabs/music-v2, read
// 2026-12-11 and re-verified 2026-12-13). `music_length_ms` (integer
// 3,000–600,000 ms, catalog default 30,000 ms, required by the published
// schema) is the sole price input: $0.75 per started minute, the requested
// length rounded up to the next whole minute with a one-minute minimum ($0.75
// at 3,000–60,000 ms, $1.50 at 60,001–120,000 ms, $7.50 at 600,000 ms). Free
// /api/v3/model/price quotes refused out-of-range, non-integer, string, and
// null `music_length_ms` with HTTP 400 and accepted 3,500 ms (the catalog's
// 1,000 ms `step` is a UI slider hint, not a bound). Non-pricing fields
// (`prompt`, `force_instrumental`, `output_format`) are not validated by the
// quote endpoint.
export const WaveSpeedElevenlabsMusicV2RequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(4100)
    .describe(
      "Describe the genre, mood, instruments, vocals and optional lyrics of the music to generate. Maximum 4,100 characters."
    ),
  music_length_ms: z
    .number()
    .int()
    .min(3000)
    .max(600000)
    .describe(
      "Requested music duration in milliseconds (3,000–600,000; 30,000 = 30 seconds). Billed at $0.75 per started minute (rounded up, one-minute minimum). WaveSpeed default: 30000."
    ),
  force_instrumental: z
    .boolean()
    .optional()
    .describe(
      "If true, guarantees instrumental music without vocals. If false, vocals depend on the prompt. WaveSpeed default: false."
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
    ])
    .optional()
    .describe(
      "MP3 output format, written as codec_sample_rate_bitrate. WaveSpeed default: `mp3_48000_192` (48 kHz, 192 kbps)."
    ),
});

// elevenlabs/scribe-v3, from WaveSpeed's model schema
// (GET /center/default/api/v1/model_schema/elevenlabs/scribe-v3, read
// 2026-12-25). Free /api/v3/model/price quotes confirmed `audio` and
// `keyterms` are the price inputs ($0.01/min base, $0.012/min with 1+
// keyterms, 10 s minimum, 60 min cap). WaveSpeed accepts HTTP/HTTPS audio
// URLs as well as raw or data-URI base64 audio (refusing non-HTTP/non-base64
// strings such as ftp:// with HTTP 400), and refused invalid keyterms (empty,
// >49 chars, >5 words, disallowed chars, >100 items) with HTTP 400; a live
// bogus enum probe (`numbers_format: "roman"`) returned HTTP 400 without
// billing.
export const WaveSpeedElevenlabsScribeV3RequestSchema = z.object({
  audio: z
    .string()
    .min(1)
    .describe(
      "Public direct URL or base64 audio (raw or data URI) of the audio file to transcribe. Upload a file or supply a URL."
    ),
  language_code: z
    .string()
    .regex(/^[a-z]{2,3}$/)
    .optional()
    .describe(
      "ISO-639-1 or ISO-639-3 language code (2-3 lowercase ASCII letters). Omit for automatic detection."
    ),
  secondary_language_codes: z
    .array(z.string())
    .max(100)
    .optional()
    .describe(
      "Up to 100 additional ISO-639-1 or ISO-639-3 language codes expected in the audio, alongside language_code. Omit when not needed."
    ),
  numbers_format: z
    .enum(["digits", "words"])
    .optional()
    .describe(
      "Write numbers as digits (42) or words (forty-two). Omit to use the model default."
    ),
  diarize: z
    .boolean()
    .optional()
    .describe("Identify different speakers. WaveSpeed default: false."),
  tag_audio_events: z
    .boolean()
    .optional()
    .describe(
      "Include audio events such as laughter. WaveSpeed default: true."
    ),
  keyterms: z
    .array(
      z
        .string()
        .min(1)
        .max(49)
        .regex(/^[^\s<>{}[\]\\]+(?:\s+[^\s<>{}[\]\\]+){0,4}$/)
    )
    .max(100)
    .optional()
    .describe(
      "Up to 100 recognition hints, each under 50 characters and at most 5 words. Additional charge applies (1.2x). WaveSpeed default: []."
    ),
});

// heygen/voice, from WaveSpeed's model schema
// (GET /center/default/api/v1/model_schema/heygen/voice, read 2026-12-11 and
// re-verified 2026-12-12). Free /api/v3/model/price quotes confirmed `text` is
// the sole price input (1-5,000 Unicode code points, $0.035 per 1,000
// characters with a 1,000-character / $0.035 minimum per request and exact
// prorating above 1,000 characters); empty and >5,000-character text returned
// 400, while voice, reference_audio, language and expressiveness_boost add
// nothing and are not checked by the price endpoint.
export const WaveSpeedHeygenVoiceRequestSchema = z.object({
  text: z
    .string()
    .min(1)
    .max(5000)
    .describe("The text to speak into speech. Maximum 5,000 characters."),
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
    .optional()
    .describe(
      "Public voice to use. Ignored when reference_audio is provided. WaveSpeed default: `Jonah`."
    ),
  reference_audio: z
    .string()
    .min(1)
    .regex(/^https?:\/\//)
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
    .optional()
    .describe("Language of the text. Detected from the text when omitted."),
  expressiveness_boost: z
    .number()
    .min(0)
    .max(1)
    .optional()
    .describe("How expressive the delivery is, 0-1. WaveSpeed default: 1."),
});

// mureka-ai/mureka-v9.5/generate-bgm, from WaveSpeed's model schema
// (GET /center/default/api/v1/model_schema/mureka-ai/mureka-v9.5/generate-bgm,
// read 2026-12-12; `duration` added 2026-12-29). One request returns one
// background-music track. The schema sets no maxLength on `prompt`; its
// description names Mureka's official 1,024-character limit, which fal's
// Mureka V9.5 instrumental schema enforces too. The model's price takes no
// inputs, so the free /api/v3/model/price quote validates none of these fields.
export const WaveSpeedMurekaAiMurekaV9p5GenerateBgmRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(1024)
    .describe(
      "Describe the background music: mood, genre, instruments and use. Mureka's official limit is 1,024 characters."
    ),
  duration: z
    .number()
    .int()
    .min(120)
    .max(300)
    .optional()
    .describe(
      "Target length of the track in seconds, 120 to 300. The result is not exact and can run well past a short target; V9.6 follows the target more closely. If omitted, the model chooses the length."
    ),
  output_format: z
    .enum(["mp3", "wav", "flac"])
    .optional()
    .describe(
      "Audio format of the track WaveSpeed re-uploads to its CDN. WaveSpeed default: `mp3`."
    ),
});

// heygen/voice/turbo, from WaveSpeed's model schema
// (GET /center/default/api/v1/model_schema/heygen/voice/turbo, read 2026-12-11
// and re-verified 2026-12-12). WaveSpeed publishes a request schema identical
// to heygen/voice, so the turbo schema is a distinct object with the same
// fields. Free /api/v3/model/price quotes confirmed `text` is the sole price
// input (1-5,000 Unicode code points, $0.005 per 1,000 characters with a
// 1,000-character / $0.005 minimum per request and exact prorating above
// 1,000 characters); empty and >5,000-character text returned 400, while
// voice, reference_audio, language and expressiveness_boost add nothing and
// are not checked by the price endpoint.
export const WaveSpeedHeygenVoiceTurboRequestSchema = z.object(
  WaveSpeedHeygenVoiceRequestSchema.shape
);

// mureka-ai/mureka-v9.5/generate-song, from WaveSpeed's model schema
// (GET /center/default/api/v1/model_schema/mureka-ai/mureka-v9.5/generate-song,
// read 2026-12-12; `duration` added 2026-12-29). One request returns one vocal
// song. The schema sets no maxLength on `lyrics` or `prompt`; their
// descriptions name Mureka's official 5,000-character lyrics limit and
// 1,024-character style prompt limit. The `duration` mutual-exclusion rule
// against `reference_id`, `vocal_id`, and `melody_id` stays in the field
// description rather than a `.refine()` so `.pick()`, `.omit()`, and
// `.partial()` continue working on this exported schema in Zod 4.6. The
// model's price takes no inputs, so the free /api/v3/model/price quote
// validates none of these fields.
export const WaveSpeedMurekaAiMurekaV9p5GenerateSongRequestSchema = z.object({
  lyrics: z
    .string()
    .min(1)
    .max(5000)
    .describe(
      "Lyrics for the generated song. Mureka's official limit is 5,000 characters."
    ),
  prompt: z
    .string()
    .max(1024)
    .optional()
    .describe(
      "Optional style prompt describing the song's music style, mood, and instrumentation. Mureka's official limit is 1,024 characters."
    ),
  duration: z
    .number()
    .int()
    .min(120)
    .max(300)
    .optional()
    .describe(
      "Target length of the song in seconds, 120 to 300. The result is not exact and can run well past a short target; V9.6 follows the target more closely. If omitted, the model chooses the length. Cannot be combined with reference_id, vocal_id, or melody_id."
    ),
  gender: z
    .enum(["female", "male"])
    .optional()
    .describe(
      "Optional vocal gender preference. Leave unset to omit this parameter."
    ),
  output_format: z
    .enum(["mp3", "wav", "flac"])
    .optional()
    .describe(
      "Audio format of the song WaveSpeed re-uploads to its CDN. WaveSpeed default: `mp3`."
    ),
  reference_id: z
    .string()
    .optional()
    .describe("Optional Mureka uploaded reference file ID."),
  vocal_id: z
    .string()
    .optional()
    .describe("Optional Mureka uploaded vocal file ID."),
  melody_id: z
    .string()
    .optional()
    .describe("Optional Mureka uploaded melody file ID."),
});

// mureka-ai/mureka-v9.5/prompt-to-song, from WaveSpeed's model schema
// (GET /center/default/api/v1/model_schema/mureka-ai/mureka-v9.5/prompt-to-song,
// read 2026-12-12; `duration` added 2026-12-29). One request returns one song.
// The schema requires no field (its required example is `{}`) and sets no
// maxLength on `prompt`; the prompt's description names a 2,000-character
// limit. `styles` takes up to 13 of the 13 listed styles. The `duration`
// mutual-exclusion rule against `reference_id` and `vocal_id` stays in the
// field description rather than a `.refine()` so `.pick()`, `.omit()`, and
// `.partial()` continue working on this exported schema in Zod 4.6. The
// model's price takes no inputs, so the free /api/v3/model/price quote
// validates none of these fields.
export const WaveSpeedMurekaAiMurekaV9p5PromptToSongRequestSchema = z.object({
  prompt: z
    .string()
    .max(2000)
    .optional()
    .describe(
      "Optional description of the song to generate, up to 2,000 characters."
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
    .max(13)
    .optional()
    .describe("Optional music styles used to guide generation."),
  duration: z
    .number()
    .int()
    .min(120)
    .max(300)
    .optional()
    .describe(
      "Target length of the song in seconds, 120 to 300. The result is not exact and can run well past a short target; V9.6 follows the target more closely. If omitted, the model chooses the length. Cannot be combined with reference_id or vocal_id."
    ),
  output_format: z
    .enum(["mp3", "wav", "flac"])
    .optional()
    .describe(
      "Audio format of the song WaveSpeed re-uploads to its CDN. WaveSpeed default: `mp3`."
    ),
  reference_id: z
    .string()
    .optional()
    .describe("Optional Mureka uploaded reference file ID."),
  vocal_id: z
    .string()
    .optional()
    .describe("Optional Mureka uploaded vocal file ID."),
});

// mureka-ai/mureka-v9/generate-bgm, from WaveSpeed's model schema
// (GET /center/default/api/v1/model_schema/mureka-ai/mureka-v9/generate-bgm,
// read 2026-12-12). `number_of_songs` (integer 1–3, default 1) is the sole
// price input ($0.07 per generated track; free /api/v3/model/price quotes
// returned $0.07/$0.14/$0.21 for 1/2/3 and refused 0, 4, -1, 1.5 and "2"
// with HTTP 400). The schema requires `prompt` with no minLength or maxLength;
// its description names Mureka's official 1,024-character limit. Non-pricing
// fields (`prompt`, `output_format`, `instrumental_id`) are not validated by
// the quote endpoint.
export const WaveSpeedMurekaAiMurekaV9GenerateBgmRequestSchema = z.object({
  prompt: z
    .string()
    .max(1024)
    .describe(
      "Prompt describing the background music: mood, genre, instruments and use. Mureka's official limit is 1,024 characters."
    ),
  number_of_songs: z
    .number()
    .int()
    .min(1)
    .max(3)
    .optional()
    .describe(
      "Number of background-music tracks to generate (1–3). Mureka charges per generated track ($0.07 each). WaveSpeed default: 1."
    ),
  output_format: z
    .enum(["mp3", "wav", "flac"])
    .optional()
    .describe(
      "Audio format of the track WaveSpeed re-uploads to its CDN. WaveSpeed default: `mp3`."
    ),
  instrumental_id: z
    .string()
    .optional()
    .describe("Optional Mureka uploaded instrumental reference file ID."),
});

// mureka-ai/mureka-v9/generate-song, from WaveSpeed's model schema
// (GET /center/default/api/v1/model_schema/mureka-ai/mureka-v9/generate-song,
// read 2026-12-12). `number_of_songs` (integer 1–3, default 1) is the sole
// price input ($0.07 per generated song; free /api/v3/model/price quotes
// returned $0.07/$0.14/$0.21 for 1/2/3 and refused 0, 4, -1, 1.5 and "2"
// with HTTP 400). The schema requires `lyrics` with no minLength or maxLength;
// its description names Mureka's official 3,000-character lyrics limit and
// 1,024-character style prompt limit. Non-pricing fields (`lyrics`, `prompt`,
// `output_format`, `reference_id`, `vocal_id`, `melody_id`) are not validated
// by the quote endpoint.
export const WaveSpeedMurekaAiMurekaV9GenerateSongRequestSchema = z.object({
  lyrics: z
    .string()
    .max(3000)
    .describe(
      "Lyrics for the generated song. Mureka's official limit is 3,000 characters."
    ),
  prompt: z
    .string()
    .max(1024)
    .optional()
    .describe(
      "Optional style prompt describing the song's music style, mood, and instrumentation. Mureka's official limit is 1,024 characters."
    ),
  number_of_songs: z
    .number()
    .int()
    .min(1)
    .max(3)
    .optional()
    .describe(
      "Number of songs to generate (1–3). Mureka charges per generated song ($0.07 each). WaveSpeed default: 1."
    ),
  output_format: z
    .enum(["mp3", "wav", "flac"])
    .optional()
    .describe(
      "Audio format of the song WaveSpeed re-uploads to its CDN. WaveSpeed default: `mp3`."
    ),
  reference_id: z
    .string()
    .optional()
    .describe("Optional Mureka uploaded reference file ID."),
  vocal_id: z
    .string()
    .optional()
    .describe("Optional Mureka uploaded vocal file ID."),
  melody_id: z
    .string()
    .optional()
    .describe("Optional Mureka uploaded melody file ID."),
});

// mureka-ai/mureka-v9.6/generate-bgm, from WaveSpeed's model schema
// (GET /center/default/api/v1/model_schema/mureka-ai/mureka-v9.6/generate-bgm,
// read 2026-12-29). One request returns one background-music track. The
// schema sets no maxLength on `prompt`; its description names Mureka's
// official 1,024-character limit, which fal's Mureka V9.6 instrumental schema
// enforces too. The model's price takes no inputs, so the free
// /api/v3/model/price quote validates none of these fields.
export const WaveSpeedMurekaAiMurekaV9p6GenerateBgmRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(1024)
    .describe(
      "Describe the background music: mood, genre, instruments and use. Mureka's official limit is 1,024 characters."
    ),
  duration: z
    .number()
    .int()
    .min(120)
    .max(300)
    .optional()
    .describe(
      "Target length of the track in seconds, 120-300. The track can run slightly shorter or longer. Leave unset to let the model choose the length. It does not change the price."
    ),
  output_format: z
    .enum(["mp3", "wav", "flac"])
    .optional()
    .describe(
      "Audio format of the track WaveSpeed re-uploads to its CDN. WaveSpeed default: `mp3`."
    ),
});

// mureka-ai/mureka-v9.6/generate-song, from WaveSpeed's model schema
// (GET /center/default/api/v1/model_schema/mureka-ai/mureka-v9.6/generate-song,
// read 2026-12-29). One request returns one vocal song. The schema sets no
// maxLength on `lyrics` or `prompt`; their descriptions name Mureka's official
// 5,000-character lyrics limit and 1,024-character style prompt limit. The rule
// that `duration` excludes the three file IDs is also only in the field
// description. The model's price takes no inputs, so the free
// /api/v3/model/price quote validates none of these fields.
export const WaveSpeedMurekaAiMurekaV9p6GenerateSongRequestSchema = z
  .object({
    lyrics: z
      .string()
      .min(1)
      .max(5000)
      .describe(
        "Lyrics for the generated song. Mureka's official limit is 5,000 characters."
      ),
    prompt: z
      .string()
      .max(1024)
      .optional()
      .describe(
        "Optional style prompt describing the song's music style, mood, and instrumentation. Mureka's official limit is 1,024 characters."
      ),
    duration: z
      .number()
      .int()
      .min(120)
      .max(300)
      .optional()
      .describe(
        "Target length of the song in seconds, 120-300. The song can run slightly shorter or longer. Leave unset to let the model choose the length. Cannot be combined with reference_id, vocal_id or melody_id. It does not change the price."
      ),
    gender: z
      .enum(["female", "male"])
      .optional()
      .describe(
        "Optional vocal gender preference. Leave unset to omit this parameter."
      ),
    output_format: z
      .enum(["mp3", "wav", "flac"])
      .optional()
      .describe(
        "Audio format of the song WaveSpeed re-uploads to its CDN. WaveSpeed default: `mp3`."
      ),
    reference_id: z
      .string()
      .optional()
      .describe(
        "Optional Mureka uploaded reference file ID. Cannot be combined with duration."
      ),
    vocal_id: z
      .string()
      .optional()
      .describe(
        "Optional Mureka uploaded vocal file ID. Cannot be combined with duration."
      ),
    melody_id: z
      .string()
      .optional()
      .describe(
        "Optional Mureka uploaded melody file ID. Cannot be combined with duration."
      ),
  })
  .refine(
    ({ duration, reference_id, vocal_id, melody_id }) =>
      duration === undefined ||
      [reference_id, vocal_id, melody_id].every((id) => id === undefined),
    {
      message:
        "duration cannot be combined with reference_id, vocal_id or melody_id.",
      path: ["duration"],
    }
  );

// google/lyria-3-pro/music, from WaveSpeed's model schema
// (GET /center/default/api/v1/model_schema/google/lyria-3-pro/music, read
// 2026-12-12): required `prompt` and optional reference `image`, with no
// length bounds and `additionalProperties: false`. The model page record is
// fixed-price (base_price 80000 micros, `variable_price` false, no
// `price_inputs`), so free /api/v3/model/price quotes returned $0.08 for every
// body tried, including an empty one, and validate nothing.
export const WaveSpeedGoogleLyria3ProMusicRequestSchema = z.object({
  prompt: z
    .string()
    .describe(
      "The positive prompt describing the music: genre, mood, instrumentation and tempo. Lyria 3 Pro has no lyrics field or instrumental switch, so describe any vocals and lyrics, or ask for no vocals, in the prompt."
    ),
  image: z
    .string()
    .optional()
    .describe(
      "Optional reference image URL; the music follows its mood and theme. It does not change the price."
    ),
});

// google/lyria-3.5/music, from WaveSpeed's model schema
// (GET /center/default/api/v1/model_schema/google/lyria-3.5/music, read
// 2026-12-12): required `prompt` (1-5,000 characters) and optional reference
// `image`, with `additionalProperties: false`. The model page record is
// fixed-price (base_price 100000 micros, `variable_price` false, no
// `price_inputs`), so free /api/v3/model/price quotes returned $0.10 for every
// body tried, including an empty one and a 5,001-character prompt, and
// validate nothing.
export const WaveSpeedGoogleLyria3p5MusicRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(5000)
    .describe(
      "Describe the music: genre, mood, tempo, instruments, vocals and structure. Include original lyrics or timestamps, or request instrumental music; there is no lyrics field or instrumental switch. Length: 1-5,000 characters. Duration hints in the prompt guide generation (songs run up to about three minutes); exact length is not guaranteed."
    ),
  image: z
    .string()
    .optional()
    .describe(
      "Optional reference image URL to inspire the mood and theme of the music. It does not change the price."
    ),
});

// google/lyria-4/music, from WaveSpeed's model schema
// (GET /center/default/api/v1/model_schema/google/lyria-4/music, read
// 2026-12-25): required `prompt` (1-20,000 characters), optional reference
// `audio` and `output_format` (`mp3` or `wav`, default `mp3`), with
// `additionalProperties: false`. The model page record is fixed-price
// (base_price 125000 micros, `variable_price` false, no `price_inputs`), so
// free /api/v3/model/price quotes returned $0.125 for every body tried,
// including an empty one, a 20,001-character prompt and `output_format: "ogg"`,
// and validate nothing.
export const WaveSpeedGoogleLyria4MusicRequestSchema = z.object({
  prompt: z
    .string()
    .min(1)
    .max(20000)
    .describe(
      "Describe the song: genre, mood, tempo, instruments and vocal style. Add your own lyrics under a 'Lyrics:' header with section tags such as [Verse] and [Chorus], or timestamps such as [0:00 - 0:30]. Write 'Instrumental only, no vocals' for instrumental music; there is no lyrics field or instrumental switch. Length: 1-20,000 characters."
    ),
  audio: z
    .string()
    .optional()
    .describe(
      "Optional URL of an instrumental clip (WAV or MP3, at least 3 seconds, no singing, speech or humming) to build the song around or use as a style reference. It does not change the price."
    ),
  output_format: z
    .enum(["mp3", "wav"])
    .optional()
    .describe(
      "Output audio format: mp3 (48 kHz stereo, 192 kbps) or wav (48 kHz stereo, 16-bit). Default: mp3. It does not change the price."
    ),
});

// The 30 prebuilt Gemini voices WaveSpeed lists for
// google/gemini-3.8-flash/text-to-speech, for single-speaker `voice` and for
// each dialogue speaker. Read from the published model schema on 2026-12-13.
export const WaveSpeedGoogleGemini3p8FlashVoiceSchema = z.enum([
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
  "Puck",
  "Pulcherrima",
  "Rasalgethi",
  "Sadachbia",
  "Sadaltager",
  "Schedar",
  "Sulafat",
  "Umbriel",
  "Vindemiatrix",
  "Zephyr",
  "Zubenelgenubi",
]);

// google/gemini-3.8-flash/text-to-speech, from WaveSpeed's model schema
// (GET /center/default/api/v1/model_schema/google/gemini-3.8-flash/text-to-speech,
// read 2026-12-13), with `additionalProperties: false` at every level and no
// required top-level field. Single-speaker speech sends `text` (1-8,000
// characters) with an optional `voice`; a dialogue leaves `text` out and sends
// two `speakers` plus up to 100 `turns`. The page record lists
// `style_instructions`, `text` and `turns` as price inputs: free
// /api/v3/model/price quotes on 2026-12-13 billed every Unicode code point of
// `text`, `style_instructions` and each turn's `text` and `style_instructions`
// at $0.05 per 1,000 characters with a 1,000-character ($0.05) minimum, while
// voice, speakers and speaker IDs add nothing. The quote refused text over
// 8,000, style_instructions over 2,000, more than 100 turns, an empty turn text
// and a turn without speaker_id; it did not check voice names or speakers.
export const WaveSpeedGoogleGemini3p8FlashTextToSpeechRequestSchema = z.object({
  text: z
    .string()
    .min(1)
    .max(8000)
    .optional()
    .describe(
      "Text to speak (1-8,000 characters). For a dialogue, leave text out and send speakers and turns. Delivery directions belong in style_instructions. Billed per character with style_instructions at $0.05 per 1,000 characters, $0.05 minimum."
    ),
  voice: WaveSpeedGoogleGemini3p8FlashVoiceSchema.optional().describe(
    "Prebuilt voice for single-speaker speech. WaveSpeed default: `Kore`."
  ),
  style_instructions: z
    .string()
    .max(2000)
    .optional()
    .describe(
      "Optional delivery style, tone, pacing or accent, up to 2,000 characters. Counted as billable characters."
    ),
  speakers: z
    .array(
      z.object({
        speaker_id: z
          .string()
          .min(1)
          .describe("Speaker name the turns refer to, such as Alice or Bob."),
        voice: WaveSpeedGoogleGemini3p8FlashVoiceSchema.describe(
          "Prebuilt voice for this speaker."
        ),
      })
    )
    .max(2)
    .optional()
    .describe(
      "Optional dialogue setup: exactly two distinct speaker IDs and their voices, then turns with text left out. Omit for single-speaker speech."
    ),
  turns: z
    .array(
      z.object({
        speaker_id: z
          .string()
          .min(1)
          .describe("One of the two configured speaker IDs."),
        text: z
          .string()
          .min(1)
          .max(8000)
          .describe("Words this speaker says (1-8,000 characters)."),
        style_instructions: z
          .string()
          .max(2000)
          .optional()
          .describe(
            "Optional tone or pacing for this turn, up to 2,000 characters. Counted as billable characters."
          ),
      })
    )
    .max(100)
    .optional()
    .describe(
      "Optional dialogue turns (up to 100), each matching one of the two speakers. Leave text out for a dialogue. The total input must fit 8,192 tokens; every turn's text and style_instructions are billable characters."
    ),
});

// pixverse/pixverse-v7/text-to-video, from WaveSpeed's published schema
// (/center/default/api/v1/model_schema, read 2026-12-16).
export const WaveSpeedPixversePixverseV7TextToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .max(20000)
    .describe(
      "Text prompt describing the video, up to 20,000 characters. Time cues such as [0.5s] or [2s-4s] place actions, camera moves, dialogue and effects on the timeline."
    ),
  aspect_ratio: z
    .enum(["16:9", "4:3", "1:1", "3:4", "9:16", "3:2", "2:3", "21:9"])
    .optional()
    .describe("Aspect ratio of the video. WaveSpeed default: `16:9`."),
  resolution: z
    .enum(["480p", "720p", "1080p", "2k"])
    .optional()
    .describe("Output resolution. WaveSpeed default: `720p`."),
  duration: z
    .number()
    .int()
    .min(3)
    .max(60)
    .optional()
    .describe("Length of the video in seconds, 3-60. WaveSpeed default: 5."),
  generate_audio_switch: z
    .boolean()
    .optional()
    .describe(
      "Generate native audio (dialogue, sound effects and ambience). WaveSpeed default: true. Audio does not change the price."
    ),
  seed: z
    .number()
    .int()
    .min(0)
    .max(2147483647)
    .optional()
    .describe("Random seed, 0-2147483647. 0 or omitted picks a random seed."),
});

// pixverse/pixverse-v7/image-to-video, from WaveSpeed's published schema
// (/center/default/api/v1/model_schema, read 2026-12-16).
export const WaveSpeedPixversePixverseV7ImageToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .max(20000)
    .describe(
      "Text prompt describing the video, up to 20,000 characters. Time cues such as [0.5s] or [2s-4s] place actions, camera moves, dialogue and effects on the timeline."
    ),
  image: z
    .string()
    .describe("Image to animate; the video keeps its aspect ratio."),
  resolution: z
    .enum(["480p", "720p", "1080p", "2k"])
    .optional()
    .describe("Output resolution. WaveSpeed default: `720p`."),
  duration: z
    .number()
    .int()
    .min(3)
    .max(60)
    .optional()
    .describe("Length of the video in seconds, 3-60. WaveSpeed default: 5."),
  generate_audio_switch: z
    .boolean()
    .optional()
    .describe(
      "Generate native audio (dialogue, sound effects and ambience). WaveSpeed default: true. Audio does not change the price."
    ),
  seed: z
    .number()
    .int()
    .min(0)
    .max(2147483647)
    .optional()
    .describe("Random seed, 0-2147483647. 0 or omitted picks a random seed."),
});

// pixverse/pixverse-v7/reference-to-video, from WaveSpeed's published schema
// (/center/default/api/v1/model_schema, read 2026-12-16). Only the prompt is
// required: the schema and llms.txt mark every reference list optional, and
// the free quote prices a prompt-only body, so no reference rule is enforced.
export const WaveSpeedPixversePixverseV7ReferenceToVideoRequestSchema =
  z.object({
    prompt: z
      .string()
      .max(20000)
      .describe(
        "Text prompt describing the video, up to 20,000 characters. Address an image by its ref_name (@name), videos as @video1, @video2 ... and audio as @audio1, @audio2 ... in the order given. Time cues such as [0.5s] or [2s-4s] place actions on the timeline."
      ),
    images: z
      .array(
        z.object({
          image: z.string().describe("URL of the reference image."),
          ref_name: z
            .string()
            .optional()
            .describe(
              "Name used to address this image in the prompt as @name."
            ),
          type: z
            .enum(["subject", "background"])
            .optional()
            .describe(
              "Whether the image is a subject or a background. WaveSpeed default: `subject`."
            ),
        })
      )
      .max(30)
      .optional()
      .describe(
        "Up to 30 reference images (20 MB each) for characters, products and scenes. They do not change the price."
      ),
    videos: z
      .array(z.string())
      .max(5)
      .optional()
      .describe(
        "URLs of up to 5 reference videos (50 MB each) for motion, camera movement and pacing, addressed as @video1, @video2 ... Videos longer than 30 s in total are trimmed to 30 s; their combined seconds, rounded up once, bill with the output duration."
      ),
    audios: z
      .array(z.string())
      .max(5)
      .optional()
      .describe(
        "URLs of up to 5 reference audio files (15 MB each) for voice, music or sound, addressed as @audio1, @audio2 ... Audio longer than 30 s in total is trimmed to 30 s. Audio does not change the price."
      ),
    aspect_ratio: z
      .enum(["auto", "16:9", "4:3", "1:1", "3:4", "9:16", "3:2", "2:3", "21:9"])
      .optional()
      .describe(
        "Aspect ratio of the video; `auto` follows the references. WaveSpeed default: `auto`."
      ),
    resolution: z
      .enum(["480p", "720p", "1080p", "2k"])
      .optional()
      .describe("Output resolution. WaveSpeed default: `720p`."),
    duration: z
      .number()
      .int()
      .min(3)
      .max(60)
      .optional()
      .describe(
        "Length of the output video in seconds, 3-60. WaveSpeed default: 5."
      ),
    generate_audio_switch: z
      .boolean()
      .optional()
      .describe(
        "Generate native audio (dialogue, sound effects and ambience). WaveSpeed default: true. Audio does not change the price."
      ),
    seed: z
      .number()
      .int()
      .min(0)
      .max(2147483647)
      .optional()
      .describe("Random seed, 0-2147483647. 0 or omitted picks a random seed."),
  });

// black-forest-labs/flux-3.1-video/video-edit, from WaveSpeed's published
// schema (/center/default/api/v1/model_schema, read 2026-12-16). There is no
// duration field: WaveSpeed uses up to the first 20 s of the input video.
export const WaveSpeedBlackForestLabsFlux3p1VideoVideoEditRequestSchema =
  z.object({
    video: z
      .string()
      .describe(
        "The video to edit. Only the first 20 seconds are used. The generated result may differ in duration from the processed source clip."
      ),
    prompt: z
      .string()
      .describe(
        'Describe the change, for example "make the jacket red" or "replace the man with the woman from image 1".'
      ),
    images: z
      .array(z.string())
      .max(7)
      .optional()
      .describe("Optional reference images for the edit (up to 7)."),
    resolution: z
      .enum(["720p", "1080p", "2k", "4k"])
      .optional()
      .describe(
        "Resolution of the generated video. WaveSpeed default: `720p`."
      ),
    mode: z
      .enum(["quality", "fast"])
      .optional()
      .describe(
        "quality for the best result, fast for a lower price and quicker drafts. WaveSpeed default: `quality`."
      ),
  });

// black-forest-labs/flux-3.1-video/text-to-video, from WaveSpeed's published
// schema (/center/default/api/v1/model_schema, read 2026-12-16).
export const WaveSpeedBlackForestLabsFlux3p1VideoTextToVideoRequestSchema =
  z.object({
    prompt: z
      .string()
      .describe("Describe the video: subject, action, camera and sound."),
    aspect_ratio: z
      .enum(["21:9", "2:1", "16:9", "4:3", "1:1", "3:4", "9:16", "9:21"])
      .optional()
      .describe("The aspect ratio of the video. WaveSpeed default: `16:9`."),
    resolution: z
      .enum(["720p", "1080p", "2k", "4k"])
      .optional()
      .describe(
        "Resolution of the generated video. WaveSpeed default: `720p`."
      ),
    duration: z
      .number()
      .int()
      .min(5)
      .max(20)
      .optional()
      .describe("Video length in seconds (5-20). WaveSpeed default: 5."),
    mode: z
      .enum(["quality", "fast"])
      .optional()
      .describe(
        "quality for the best result, fast for a lower price and quicker drafts. WaveSpeed default: `quality`."
      ),
  });

// black-forest-labs/flux-3.1-video/image-to-video, from WaveSpeed's published
// schema (/center/default/api/v1/model_schema, read 2026-12-17).
export const WaveSpeedBlackForestLabsFlux3p1VideoImageToVideoRequestSchema =
  z.object({
    image: z
      .string()
      .describe("The first frame of the video. The video keeps its shape."),
    prompt: z
      .string()
      .describe("Describe the video: subject, action, camera and sound."),
    resolution: z
      .enum(["720p", "1080p", "2k", "4k"])
      .optional()
      .describe(
        "Resolution of the generated video. WaveSpeed default: `720p`."
      ),
    duration: z
      .number()
      .int()
      .min(5)
      .max(20)
      .optional()
      .describe("Video length in seconds (5-20). WaveSpeed default: 5."),
    mode: z
      .enum(["quality", "fast"])
      .optional()
      .describe(
        "quality for the best result, fast for a lower price and quicker drafts. WaveSpeed default: `quality`."
      ),
  });

// black-forest-labs/flux-3.1-video/reference-to-video, from WaveSpeed's
// published schema (/center/default/api/v1/model_schema, read 2026-12-17).
// Only prompt is required, and the quote priced a prompt-only body, so no
// reference is enforced. The images field's "up to 8 references in total"
// stays prose: the quote priced 9 images, 4 videos and 3 audios alike, so
// only the published per-list maxItems are checked here.
export const WaveSpeedBlackForestLabsFlux3p1VideoReferenceToVideoRequestSchema =
  z.object({
    prompt: z
      .string()
      .describe(
        'Describe the video and how to use the references, for example "the woman from image 1 wears the jacket from image 2".'
      ),
    images: z
      .array(z.string())
      .max(8)
      .optional()
      .describe(
        "Reference images: characters, products, outfits, places (up to 8 references in total). They do not change the price."
      ),
    videos: z
      .array(z.string())
      .max(3)
      .optional()
      .describe(
        "Reference videos for motion or style (up to 3; the first 20 seconds of each are used). They do not change the price."
      ),
    audios: z
      .array(z.string())
      .max(2)
      .optional()
      .describe(
        "Reference audio, such as a voice or a song (up to 2). They do not change the price."
      ),
    aspect_ratio: z
      .enum(["21:9", "2:1", "16:9", "4:3", "1:1", "3:4", "9:16", "9:21"])
      .optional()
      .describe(
        "The aspect ratio of the video. Leave empty to let the references decide."
      ),
    resolution: z
      .enum(["720p", "1080p", "2k", "4k"])
      .optional()
      .describe(
        "Resolution of the generated video. WaveSpeed default: `720p`."
      ),
    duration: z
      .number()
      .int()
      .min(5)
      .max(20)
      .optional()
      .describe("Video length in seconds (5-20). WaveSpeed default: 5."),
    mode: z
      .enum(["quality", "fast"])
      .optional()
      .describe(
        "quality for the best result, fast for a lower price and quicker drafts. WaveSpeed default: `quality`."
      ),
  });

// meta/muse-image-2/text-to-image, from WaveSpeed's published schema
// (/center/default/api/v1/model_schema, read 2026-12-25).
export const WaveSpeedMetaMuseImage2TextToImageRequestSchema = z.strictObject({
  prompt: z
    .string()
    .min(1)
    .describe("Describe the image. Put text to render in quotes."),
  aspect_ratio: z
    .enum([
      "1:1",
      "3:2",
      "2:3",
      "4:3",
      "3:4",
      "16:9",
      "9:16",
      "21:9",
      "9:21",
      "4:1",
      "1:4",
    ])
    .optional()
    .describe("Image aspect ratio. WaveSpeed defaults to `1:1`."),
  resolution: z
    .enum(["1k", "2k"])
    .optional()
    .describe(
      "Image resolution. WaveSpeed defaults to `2k`. Both sizes cost the same."
    ),
  output_format: z
    .enum(["jpeg", "png", "webp"])
    .optional()
    .describe("Output image format. WaveSpeed defaults to `jpeg`."),
});

// meta/muse-video-2/text-to-video, from WaveSpeed's published schema
// (/center/default/api/v1/model_schema, read 2026-12-17). WaveSpeed names no
// output resolution; the T2V board row is the 720p variant.
export const WaveSpeedMetaMuseVideo2TextToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .max(10000)
    .describe(
      "Text describing the video, up to 10,000 characters: scene, action, camera movement and sound. Put spoken lines in quotes."
    ),
  duration: z
    .number()
    .int()
    .min(4)
    .max(30)
    .optional()
    .describe("Length of the video in seconds, 4-30. WaveSpeed default: 5."),
  aspect_ratio: z
    .enum(["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"])
    .optional()
    .describe("Aspect ratio of the video. WaveSpeed default: `16:9`."),
});

// meta/muse-video-2/reference-to-video, from WaveSpeed's published schema
// (/center/default/api/v1/model_schema, read 2026-12-17). WaveSpeed names no
// output resolution; the R2V board row is the 720p variant.
export const WaveSpeedMetaMuseVideo2ReferenceToVideoRequestSchema = z.object({
  prompt: z
    .string()
    .max(10000)
    .describe(
      "Text describing the video, up to 10,000 characters. Refer to the inputs as @Image1, @Image2 ... and @Audio1, @Audio2 ... in the order given. Put spoken lines in quotes with the speaker."
    ),
  reference_images: z
    .array(z.string())
    .min(1)
    .max(20)
    .describe(
      "Public URLs of 1 to 20 reference images (characters, products, places), referred to in the prompt as @Image1, @Image2 ... in the order given. They add no charge."
    ),
  reference_audios: z
    .array(z.string())
    .max(5)
    .optional()
    .describe(
      "Public URLs of up to 5 voice or music clips, referred to in the prompt as @Audio1, @Audio2 ... Only the first 30 seconds of each are used. They add no charge."
    ),
  duration: z
    .number()
    .int()
    .min(4)
    .max(30)
    .optional()
    .describe("Length of the video in seconds, 4-30. WaveSpeed default: 5."),
  aspect_ratio: z
    .enum(["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"])
    .optional()
    .describe("Aspect ratio of the video. WaveSpeed default: `16:9`."),
});

// meta/muse-video-2/video-edit, from WaveSpeed's published schema
// (/center/default/api/v1/model_schema, read 2026-12-17). The edit keeps the
// source's length, so there is no duration; WaveSpeed names no output
// resolution and no aspect ratio.
export const WaveSpeedMetaMuseVideo2VideoEditRequestSchema = z.object({
  video: z
    .string()
    .describe(
      "Public URL of the video to edit. The result has the same length in whole seconds, from 4 to 30; only the first 30 seconds are used. WaveSpeed bills the source and the edit for that length each."
    ),
  prompt: z
    .string()
    .max(10000)
    .describe(
      "Text describing the change and what must stay the same, up to 10,000 characters. Refer to the inputs as @Video1, @Image1 ... and @Audio1 ... in the order given."
    ),
  reference_images: z
    .array(z.string())
    .max(20)
    .optional()
    .describe(
      "Public URLs of up to 20 reference images, for example a new product, outfit or place, referred to in the prompt as @Image1, @Image2 ... They add no charge."
    ),
  reference_audios: z
    .array(z.string())
    .max(5)
    .optional()
    .describe(
      "Public URLs of up to 5 voice or music clips, referred to in the prompt as @Audio1, @Audio2 ... Only the first 30 seconds of each are used. They add no charge."
    ),
});
