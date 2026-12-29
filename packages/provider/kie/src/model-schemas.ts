import type { KieMediaModel, ModelInputSchema } from "./types";
import {
  BytedanceSeedAudio15OutputFormatSchema,
  ElevenLabsTextToDialogueStabilityContract,
  Ltx25AspectRatioSchema,
  Ltx25FastResolutionSchema,
  Ltx25ProResolutionSchema,
  HappyWanAspectRatioSchema,
  HappyWanOutputFormatSchema,
  HappyWanReferenceTaskTypeSchema,
  HappyWanResolutionSchema,
  HappyWanVideoPrimeAspectRatioSchema,
  HappyWanVideoPrimeDynamicRangeSchema,
  HappyWanVideoPrimeResolutionSchema,
  ElevenLabsTextToSpeechNumericContract,
  ElevenLabsTextToSpeechV4BackgroundNoiseSchema,
  ElevenLabsTextToSpeechV4EnvironmentSchema,
  ElevenLabsTextToSpeechV4FilterPresetSchema,
  ElevenLabsTextToSpeechV4LanguageCodeSchema,
  GoogleGeminiTtsAccentSchema,
  GoogleGemini38TtsVoiceNameSchema,
  GoogleGeminiTtsDialogueTextMaxLength,
  GoogleGeminiTtsPaceSchema,
  GoogleGeminiTtsStyleSchema,
  GoogleGeminiTtsTemperatureContract,
  GoogleGeminiTtsVoiceNameSchema,
  GoogleGeminiOmniFlash11ResolutionSchema,
  GoogleGeminiOmniFlash12AspectRatioSchema,
  Seedream55BackgroundSchema,
  Seedream55OutputFormatSchema,
  Seedream55SizeSchema,
  GptImage25AspectRatioSchema,
  GptImage25BackgroundSchema,
  GptImage25ResolutionSchema,
  GptImage26AspectRatioSchema,
  GptImage26BackgroundSchema,
  GptImage26ComplexitySchema,
  GptImage26ModerationSchema,
  GptImage26OutputFormatSchema,
  GptImage26QualitySchema,
  GptImage26ResolutionSchema,
  HAPPYHORSE_DURATION_MAX_SECONDS,
  HAPPYHORSE_DURATION_MIN_SECONDS,
  Kling40AspectRatioSchema,
  Kling40DynamicRangeSchema,
  Kling40ElementTagSchema,
  Kling40FixedAspectRatioSchema,
  Kling40ResolutionSchema,
  Kling40FlashResolutionSchema,
  Kling45PreviewAspectRatioSchema,
  Kling45PreviewTextToVideoAspectRatioSchema,
  Kling45PreviewResolutionSchema,
  KlingOmniAspectRatioSchema,
  KlingOmniResolutionSchema,
  Magi2AspectRatioSchema,
  Magi2ResolutionSchema,
  MuseImage20AspectRatioSchema,
  MuseImage20OutputFormatSchema,
  MuseImage20ResolutionSchema,
  MiniMaxH3FixedAspectRatioSchema,
  MiniMaxH3ImageAspectRatioSchema,
  MiniMaxH3ImageOutputFormatSchema,
  MiniMaxH3ImageResolutionSchema,
  MiniMaxH3ReferenceAspectRatioSchema,
  MiniMaxH3ReferenceClipDurationMs,
  MiniMaxH3ResolutionSchema,
  NvidiaNemotron35TranscribeTargetLanguageSchema,
  Qwen21AspectRatioSchema,
  Qwen21BackgroundSchema,
  Qwen21OutputFormatSchema,
  Qwen21ResolutionSchema,
  SunoMusicGenerateInputSchema,
  SunoMusicModelSchema,
  SunoSpeechModelSchema,
  Wan27VideoEditDurationValues,
  ViduQ4ResolutionSchema,
  ViduQ4ReferenceAspectRatioSchema,
} from "./zod";

const viduQ4DurationField = {
  type: "integer",
  minimum: 3,
  maximum: 16,
  default: 5,
  description: "Output duration in seconds (3-16; default 5)",
} as const;
const viduQ4ResolutionField = {
  type: "string",
  enum: ViduQ4ResolutionSchema.options,
  default: "720p",
  description: "Output resolution (default 720p)",
} as const;
const viduQ4AudioField = {
  type: "boolean",
  default: true,
  description: "Generate audio (default true); does not change pricing",
} as const;

const happyHorseDurationField = {
  type: "integer",
  minimum: HAPPYHORSE_DURATION_MIN_SECONDS,
  maximum: HAPPYHORSE_DURATION_MAX_SECONDS,
  default: 5,
  description: `Duration in seconds, ${HAPPYHORSE_DURATION_MIN_SECONDS}-${HAPPYHORSE_DURATION_MAX_SECONDS} (default 5)`,
} as const;

const elevenLabsTextToSpeechNumericFields = {
  stability: {
    type: "number",
    ...ElevenLabsTextToSpeechNumericContract.stability,
    description: `Inclusive ${ElevenLabsTextToSpeechNumericContract.stability.minimum}-${ElevenLabsTextToSpeechNumericContract.stability.maximum}; direct schema parsing defaults to ${ElevenLabsTextToSpeechNumericContract.stability.default} while createTask preserves an omitted field`,
  },
  similarity_boost: {
    type: "number",
    ...ElevenLabsTextToSpeechNumericContract.similarity_boost,
    description: `Inclusive ${ElevenLabsTextToSpeechNumericContract.similarity_boost.minimum}-${ElevenLabsTextToSpeechNumericContract.similarity_boost.maximum}; direct schema parsing defaults to ${ElevenLabsTextToSpeechNumericContract.similarity_boost.default} while createTask preserves an omitted field`,
  },
  style: {
    type: "number",
    ...ElevenLabsTextToSpeechNumericContract.style,
    description: `Inclusive ${ElevenLabsTextToSpeechNumericContract.style.minimum}-${ElevenLabsTextToSpeechNumericContract.style.maximum}; direct schema parsing defaults to ${ElevenLabsTextToSpeechNumericContract.style.default} while createTask preserves an omitted field`,
  },
  speed: {
    type: "number",
    ...ElevenLabsTextToSpeechNumericContract.speed,
    description: `Inclusive ${ElevenLabsTextToSpeechNumericContract.speed.minimum}-${ElevenLabsTextToSpeechNumericContract.speed.maximum}; direct schema parsing defaults to ${ElevenLabsTextToSpeechNumericContract.speed.default} while createTask preserves an omitted field`,
  },
} as const;

// Eleven v4 input, shared by elevenlabs/text-to-speech-v4-turbo and
// elevenlabs/text-to-speech-v4 (identical KIE contracts).
const elevenLabsTextToSpeechV4Fields = {
  text: {
    type: "string",
    minLength: 1,
    maxLength: 10000,
    description:
      "Single-speaker text, up to 10,000 characters (audio tags such as [laughs] count); required unless dialogue is sent, ignored when it is",
  },
  voice: {
    type: "string",
    minLength: 1,
    description:
      "Preset voice ID (e.g. TX3LPaxmHKxFdv7VOQHJ) or name (e.g. Liam); required unless dialogue is sent",
  },
  dialogue: {
    type: "array",
    minItems: 1,
    description:
      "Multi-speaker segments spoken in order; 10,000 characters across all segments. Replaces text and voice",
    items: {
      type: "object",
      properties: {
        text: { type: "string", required: true, maxLength: 10000 },
        voice: { type: "string", required: true },
      },
    },
  },
  stability: {
    type: "number",
    ...ElevenLabsTextToSpeechNumericContract.stability,
    description: `Inclusive ${ElevenLabsTextToSpeechNumericContract.stability.minimum}-${ElevenLabsTextToSpeechNumericContract.stability.maximum}; below ${ElevenLabsTextToSpeechNumericContract.stability.default} more expressive, above more consistent; direct schema parsing defaults to ${ElevenLabsTextToSpeechNumericContract.stability.default} while createTask preserves an omitted field`,
  },
  similarity_boost: {
    type: "number",
    ...ElevenLabsTextToSpeechNumericContract.similarity_boost,
    description: `Inclusive ${ElevenLabsTextToSpeechNumericContract.similarity_boost.minimum}-${ElevenLabsTextToSpeechNumericContract.similarity_boost.maximum}; direct schema parsing defaults to ${ElevenLabsTextToSpeechNumericContract.similarity_boost.default} while createTask preserves an omitted field`,
  },
  language_code: {
    type: "string",
    enum: ElevenLabsTextToSpeechV4LanguageCodeSchema.options,
    description: "Language code; omit for automatic detection",
  },
  audio_effects: {
    type: "object",
    description:
      "Optional Filter, Noise, Space and Distance effects at no extra cost; omit for none",
    properties: {
      filter_preset_id: {
        type: "string",
        enum: ElevenLabsTextToSpeechV4FilterPresetSchema.options,
      },
      background_noise_id: {
        type: "string",
        enum: ElevenLabsTextToSpeechV4BackgroundNoiseSchema.options,
      },
      environment_id: {
        type: "string",
        enum: ElevenLabsTextToSpeechV4EnvironmentSchema.options,
      },
      distance: {
        type: "number",
        minimum: 0,
        maximum: 1,
        description: "0 (close) to 1 (far); upstream default 0",
      },
      send_level: {
        type: "number",
        minimum: 0,
        maximum: 1,
        description: "Reverb send with environment_id; upstream default 1",
      },
      pan: {
        type: "number",
        minimum: -1,
        maximum: 1,
        description: "-1 (left) to 1 (right); upstream default 0",
      },
    },
  },
} as const;

const happyHorse11AspectRatios = [
  "16:9",
  "9:16",
  "3:4",
  "4:3",
  "4:5",
  "5:4",
  "1:1",
  "9:21",
  "21:9",
] as const;

const wan27ImageBboxListField = {
  type: "array",
  description:
    "Interactive editing bounding boxes, max 2 per image; each box has exactly four integer coordinates in [x1, y1, x2, y2] format",
  items: {
    type: "array",
    maxItems: 2,
    items: {
      type: "array",
      minItems: 4,
      maxItems: 4,
      items: { type: "integer" },
    },
  },
} as const;

// Only the two 2.2 turbo text-to-video/image-to-video fragments bound `seed`
// (0-2147483647), matching `wanSeedField` in zod.ts. Speech-to-video and both
// wan 2.5 fragments declare a bare integer — see `wanSeedMetadataField` below.
// No model records a default: the turbo fragments publish a nominal
// `default: 0` next to "if None, a random seed is chosen", and recording it
// here would have agents reading `apicity describe` prefill a fixed seed, so
// it is described rather than applied — the same documented-defaults
// treatment zod.ts gives it.
const wanTurboSeedField = {
  type: "integer",
  minimum: 0,
  maximum: 2147483647,
  description:
    "Random seed (0-2147483647); omitting it selects a random seed. The fragment's nominal default 0 is documented, not applied.",
} as const;

// Different upstream evidence, so a different local contract: the
// speech-to-video and wan 2.5 fragments declare `seed` as a bare integer with
// no bounds at all, and zod.ts leaves those three unbounded to match.
const wanSeedMetadataField = {
  type: "integer",
  description:
    "Random seed; omitting it selects a random seed. The fragment declares no bounds, so none are published.",
} as const;

// wan 2.5 `duration` is a required string enum and `resolution` is optional,
// and neither fragment documents a default for either (the only `default:` in
// both is on `model`). Both stay undefaulted so callers see exactly the
// contract the zod schemas enforce.
const wan25DurationField = {
  type: "string",
  required: true,
  enum: ["5", "10"],
  description:
    'Clip length in seconds as a string, "5" or "10"; required, with no documented default',
} as const;

const wan25ResolutionField = {
  type: "string",
  enum: ["720p", "1080p"],
  description:
    "Video resolution, 720p or 1080p; the fragment documents no default, so an omitted value is left to Kie",
} as const;

const miniMaxH3PromptField = {
  type: "string",
  required: true,
  minLength: 1,
  maxLength: 7000,
  description: "Video generation prompt (1-7000 characters)",
} as const;

const miniMaxH3DurationField = {
  type: "integer",
  required: true,
  minimum: 4,
  maximum: 15,
  default: 6,
  description:
    "Duration in seconds, 4-15; documented upstream default 6, but the SDK requires callers to supply it",
} as const;

const miniMaxH3ResolutionField = {
  type: "string",
  enum: MiniMaxH3ResolutionSchema.options,
  default: "2K",
  description:
    "Output resolution; documented upstream default 2K, not synthesized locally when omitted",
} as const;

const miniMaxH3MediaAddressItem = {
  type: "string",
  description: "HTTP, HTTPS, or OSS media URL",
} as const;

// Fields both MiniMax H3 Image models describe in the same words.
const miniMaxH3ImageResolutionField = {
  type: "string",
  enum: MiniMaxH3ImageResolutionSchema.options,
  default: "2K",
  description:
    "Output size tier (1K about 1 MP, 2K about 4 MP, 4K about 16 MP); documented upstream default 2K, not synthesized locally when omitted. Sets the price: 1K and 2K cost the same, 4K more. Not with width/height",
} as const;

const miniMaxH3ImageSeedField = {
  type: "integer",
  minimum: 0,
  maximum: 2147483647,
  description:
    "Random seed (0-2147483647); omitting it selects a random seed, which the result returns. Reproducible only with expand_prompt false",
} as const;

const miniMaxH3ImageExpandPromptField = {
  type: "boolean",
  default: true,
  description:
    "Rewrite the prompt into a detailed English description before generating (default true, recommended)",
} as const;

const miniMaxH3ImageOutputFormatField = {
  type: "string",
  enum: MiniMaxH3ImageOutputFormatSchema.options,
  default: "png",
  description: "Output image format (default png); jpeg is much smaller",
} as const;

const miniMaxH3ImageWidthField = {
  type: "integer",
  minimum: 1,
  maximum: 8192,
  description:
    "Custom output width in pixels (1-8192), set together with height and never with resolution or aspect_ratio. width x height must total 655,360-20,000,000 pixels at a width : height of 1:3 to 3:1, and bills by its total pixels: up to 1.2 MP as 1K, up to 4.5 MP as 2K, larger as 4K",
} as const;

const miniMaxH3ImageHeightField = {
  type: "integer",
  minimum: 1,
  maximum: 8192,
  description:
    "Custom output height in pixels (1-8192), set together with width; see width for the limits and billing",
} as const;

function miniMaxH3ReferenceClipWindow(window: {
  minimum: number;
  maximum: number;
  maximumTotal: number;
}): string {
  return `Each file must last ${window.minimum}-${window.maximum} ms (${window.minimum / 1000}-${window.maximum / 1000} seconds), with ${window.maximumTotal} ms combined at most`;
}

const klingOmniMediaReferenceItem = {
  type: "string",
  pattern: "^(https?|oss)://",
  description: "HTTP, HTTPS, or OSS media URL",
} as const;

const klingOmniPromptField = {
  type: "string",
  required: true,
  minLength: 1,
  maxLength: 3072,
  description: "Video prompt (1-3072 characters; whitespace-only is invalid)",
} as const;

const klingOmniDurationField = {
  type: "integer",
  minimum: 3,
  maximum: 15,
  default: 5,
  description: "Duration in whole seconds, 3-15 (default 5)",
} as const;

const klingOmniResolutionField = {
  type: "string",
  enum: KlingOmniResolutionSchema.options,
  default: "720p",
  description: "Output resolution (default 720p)",
} as const;

const klingOmniMultiPromptField = {
  type: "array",
  maxItems: 6,
  description:
    "Custom shots; required and non-empty when customize_multi_shots=true, empty or omitted when false",
  items: {
    type: "object",
    properties: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 512,
        description: "Shot prompt (1-512 characters)",
      },
      duration: {
        type: "integer",
        required: true,
        minimum: 1,
        maximum: 15,
        description: "Shot duration in whole seconds, 1-15",
      },
    },
  },
} as const;

const klingOmniElementItem = {
  type: "object",
  properties: {
    name: {
      type: "string",
      required: true,
      minLength: 1,
      description: "Unique subject name referenced from prompts as @name",
    },
    description: {
      type: "string",
      required: true,
      minLength: 1,
      description: "Subject description",
    },
    element_input_urls: {
      type: "array",
      required: true,
      minItems: 1,
      maxItems: 4,
      description:
        "One video character URL or 2-4 multi-image subject URLs; media types cannot be mixed",
      items: klingOmniMediaReferenceItem,
    },
    element_input_audio_urls: {
      type: "array",
      description: "Optional subject audio URLs",
      items: klingOmniMediaReferenceItem,
    },
    start_time: {
      type: "integer",
      description: "Optional video-subject trim start in milliseconds",
    },
    end_time: {
      type: "integer",
      description: "Optional video-subject trim end in milliseconds",
    },
  },
} as const;

const klingOmniMultiShotFields = {
  customize_multi_shots: {
    type: "boolean",
    description:
      "Enable custom shots; mutually exclusive with prefer_multi_shots",
  },
  prefer_multi_shots: {
    type: "boolean",
    description:
      "Enable intelligent shot planning; mutually exclusive with customize_multi_shots",
  },
  multi_prompt: klingOmniMultiPromptField,
} as const;

const kling40MediaUrlItem = {
  type: "string",
  pattern: "^https?://.+",
  description: "HTTP or HTTPS URL",
} as const;

const kling40DurationField = {
  type: "integer",
  minimum: 3,
  maximum: 30,
  default: 5,
  description: "Output seconds, 3-30 (default 5)",
} as const;

const kling40ResolutionField = {
  type: "string",
  enum: Kling40ResolutionSchema.options,
  default: "720p",
  description: "Output resolution (default 720p)",
} as const;
const kling40DynamicRangeField = {
  type: "string",
  enum: Kling40DynamicRangeSchema.options,
  default: "sdr",
  description:
    "Dynamic range: sdr (default) or hdr; hdr is supported only with resolution 1080p or 4k",
} as const;

// Kling 4.0 Flash limits, shared by both Flash models.
const kling40FlashDurationField = {
  type: "integer",
  minimum: 3,
  maximum: 20,
  default: 5,
  description: "Output seconds, 3-20 (default 5)",
} as const;

const kling40FlashResolutionField = {
  type: "string",
  enum: Kling40FlashResolutionSchema.options,
  default: "720p",
  description: "Output resolution: 720p only on Kling 4.0 Flash (default 720p)",
} as const;

// Kling 4.5 Preview fields every generation id shares. The resolution default
// is KIE's and depends on draft, so it is described, not declared.
const kling45PreviewResolutionField = {
  type: "string",
  enum: Kling45PreviewResolutionSchema.options,
  description:
    "Output resolution: 480p or 1080p. Omitted, KIE uses 1080p, or 480p when draft is true",
} as const;

const kling45PreviewDraftField = {
  type: "boolean",
  default: false,
  description:
    "true makes a 480p draft (1080p is refused), billed like any 480p clip. KIE's kling-4.5-preview/draft-to-video turns it into a 1080p video within 14 days; that id is not in apicity yet",
} as const;

// MAGI-2 fields every id shares.
const magi2SharedFields = {
  duration: {
    type: "integer",
    minimum: 4,
    maximum: 30,
    default: 5,
    description:
      "Output length in whole seconds, 4-30 (default 5). Billed per second",
  },
  resolution: {
    type: "string",
    enum: Magi2ResolutionSchema.options,
    default: "1080p",
    description: "Output resolution; only 1080p (the default)",
  },
  generate_audio: {
    type: "boolean",
    default: true,
    description:
      "Generate sound with the video: dialogue, sound effects, ambience (default true). false gives a silent video at the same price",
  },
  seed: {
    type: "integer",
    minimum: 0,
    maximum: 2147483647,
    description: "Optional random seed (0-2147483647); random if omitted",
  },
} as const;

const magi2MediaUrlItem = {
  type: "string",
  pattern: "^https?://.+",
  description: "Public http(s) URL",
} as const;

const kling40MaterialNameField = {
  type: "string",
  required: true,
  pattern: "^[\\u4e00-\\u9fa5A-Za-z0-9_]{1,20}$",
  description:
    "Mentioned in the prompt as @name: 1-20 Chinese characters, letters, digits or underscores, unique across elements and voices (case-insensitive). image_N, video_N, keyframe_N, object_N, audio_N, first_frame and last_frame are reserved",
} as const;

const kling40ElementItem = {
  type: "object",
  properties: {
    name: kling40MaterialNameField,
    image_urls: {
      type: "array",
      minItems: 2,
      maxItems: 4,
      description:
        "Image subject: 2-4 image URLs, the first is the primary view; exclusive with video_url",
      items: kling40MediaUrlItem,
    },
    video_url: {
      type: "string",
      pattern: "^https?://.+",
      description:
        "Video subject: one 3-8 s single-shot character video, shortest side at least 700 px; exclusive with image_urls",
    },
    tag: {
      type: "string",
      enum: Kling40ElementTagSchema.options,
      description:
        "Subject category; inferred from the primary image when omitted. A video subject is always character",
    },
    description: {
      type: "string",
      maxLength: 100,
      description: "Optional subject description (max 100 characters)",
    },
    voice_url: {
      type: "string",
      pattern: "^https?://.+",
      description:
        "Reference audio bound to a character subject; not mentionable on its own and outside the voices quota",
    },
  },
} as const;

// Flash elements add a `type` that must match the subject's media.
const kling40FlashElementItem = {
  type: "object",
  properties: {
    ...kling40ElementItem.properties,
    type: {
      type: "string",
      enum: ["image", "video"],
      default: "image",
      description:
        "Subject type, default image: image takes 2-4 image_urls, video takes one video_url and is always a character",
    },
  },
} as const;

const kling40VoiceItem = {
  type: "object",
  properties: {
    name: kling40MaterialNameField,
    audio_url: {
      type: "string",
      required: true,
      pattern: "^https?://.+",
      description:
        "Reference audio URL; the task fails when no usable voice is detected",
    },
  },
} as const;

const googleGeminiTtsTemperatureField = {
  type: "number",
  minimum: GoogleGeminiTtsTemperatureContract.minimum,
  maximum: GoogleGeminiTtsTemperatureContract.maximum,
  default: GoogleGeminiTtsTemperatureContract.default,
  description: `Sampling temperature ${GoogleGeminiTtsTemperatureContract.minimum}-${GoogleGeminiTtsTemperatureContract.maximum}; documented upstream default ${GoogleGeminiTtsTemperatureContract.default}, not synthesized locally when omitted`,
} as const;

const googleGeminiTtsSpeakerItem = {
  type: "object",
  properties: {
    speaker_id: {
      type: "string",
      required: true,
      description:
        'Speaker identifier in "Speaker N" format (e.g. "Speaker 1")',
    },
    voice_name: {
      type: "string",
      required: true,
      enum: GoogleGeminiTtsVoiceNameSchema.options,
      description: "PascalCase Gemini TTS voice name",
    },
    audio_profile: {
      type: "string",
      description: "Free-text audio profile / persona description",
    },
    accent: {
      type: "string",
      required: true,
      enum: GoogleGeminiTtsAccentSchema.options,
      description: "Speaker accent",
    },
    style: {
      type: "string",
      enum: GoogleGeminiTtsStyleSchema.options,
      description: "Emotional delivery style",
    },
    pace: {
      type: "string",
      enum: GoogleGeminiTtsPaceSchema.options,
      description: "Speaking pace",
    },
  },
} as const;

const googleGeminiTtsDialogueTurnItem = {
  type: "object",
  properties: {
    speaker_id: {
      type: "string",
      required: true,
      description: 'Matching speaker_id from speakers (e.g. "Speaker 1")',
    },
    text: {
      type: "string",
      required: true,
      minLength: 1,
      maxLength: GoogleGeminiTtsDialogueTextMaxLength,
      description: `Spoken text, optionally with tone tags (max ${GoogleGeminiTtsDialogueTextMaxLength} characters)`,
    },
  },
} as const;

const googleGemini38TtsFields = {
  temperature: {
    type: "number",
    minimum: 0,
    maximum: 2,
    default: 1,
    description: "Sampling temperature (default 1)",
  },
  speakers: {
    type: "array",
    required: true,
    minItems: 1,
    description: "Speaker configurations",
    items: {
      type: "object",
      properties: {
        speaker_id: {
          type: "string",
          required: true,
          description: 'Speaker identifier in "Speaker N" format',
        },
        voice_name: {
          type: "string",
          enum: GoogleGemini38TtsVoiceNameSchema.options,
          default: "Fola",
          description: "Gemini 3.8 voice (default Fola)",
        },
      },
    },
  },
  filler_words: {
    type: "boolean",
    default: false,
    description: "Insert filler words; only takes effect with two speakers",
  },
  dialogue_turns: {
    type: "array",
    required: true,
    minItems: 1,
    description: "Dialogue turns in output order",
    items: {
      type: "object",
      properties: {
        speaker_id: {
          type: "string",
          required: true,
          description: "Corresponding speaker identifier",
        },
        text: {
          type: "string",
          required: true,
          minLength: 1,
          maxLength: 10000,
          description:
            "Spoken text, including optional angle-bracket tone tags",
        },
        style: {
          type: "string",
          description: "Freeform per-turn tone, emotion, and pace",
        },
      },
    },
  },
} as const;

const googleGeminiTtsFields = {
  temperature: googleGeminiTtsTemperatureField,
  scene: {
    type: "string",
    description: "Scene / ambience description for the dialogue",
  },
  sample_context: {
    type: "string",
    description: "Overall tone or style context for the dialogue",
  },
  speakers: {
    type: "array",
    required: true,
    minItems: 1,
    description: "Speaker configurations; speaker_id values must be unique",
    items: googleGeminiTtsSpeakerItem,
  },
  dialogue_turns: {
    type: "array",
    required: true,
    minItems: 1,
    description: "Dialogue turns in sequential playback order",
    items: googleGeminiTtsDialogueTurnItem,
  },
} as const;

// LTX 2.5 fields shared by the five ltx/2-5-* pages (ac-ujmlmh): prompt, fps
// and seed on every page, aspect_ratio on the two text-to-video pages.
const ltx25PromptField = {
  type: "string",
  required: true,
  minLength: 1,
  maxLength: 5000,
  description:
    'Text prompt, 1-5000 characters; text in quotes is spoken as dialogue, and "Shot 1 / Shot 2" writes several shots',
} as const;

const ltx25FpsField = {
  type: "integer",
  enum: [24, 25, 48, 50],
  default: 24,
  description: "Frame rate (default 24); does not change the price",
} as const;

const ltx25AspectRatioField = {
  type: "string",
  enum: Ltx25AspectRatioSchema.options,
  default: "16:9",
  description: "Aspect ratio (default 16:9)",
} as const;

// The LTX 2.5 Fast tier's resolution and duration, shared by its text- and
// image-to-video models.
const ltx25FastResolutionField = {
  type: "string",
  enum: Ltx25FastResolutionSchema.options,
  default: "1080p",
  description:
    "Output resolution, the short side (default 1080p); billing depends on resolution",
} as const;

const ltx25FastDurationField = {
  type: "integer",
  enum: [6, 8, 10, 12, 14, 16, 18, 20],
  default: 10,
  description:
    "Seconds (default 10): 6-20 in steps of 2 at 720p or 1080p with 24 or 25 fps; only 6, 8 or 10 at 1440p or at 48 or 50 fps",
} as const;

// The LTX 2.5 Pro tier's resolution and duration, shared by its text- and
// image-to-video models.
const ltx25ProResolutionField = {
  type: "string",
  enum: Ltx25ProResolutionSchema.options,
  default: "1080p",
  description:
    "Output resolution, the short side (default 1080p); billing depends on resolution",
} as const;

const ltx25ProDurationField = {
  type: "integer",
  enum: [6, 8, 10],
  default: 10,
  description: "Seconds: 6, 8 or 10 (default 10), at any frame rate",
} as const;

const ltx25SeedField = {
  type: "integer",
  minimum: 0,
  maximum: 2147483647,
  description: "Random seed 0-2147483647; random when omitted",
} as const;

// HappyWan Video (https://docs.kie.ai/market/happywan/video).
const happyWanVideoFields = {
  prompt: {
    type: "string",
    maxLength: 20000,
    description:
      "Text prompt, up to 20,000 characters; refer to reference media as Image1, Video1, Audio1 in array order. Optional when any image, video or audio input is given",
  },
  first_frame_url: {
    type: "string",
    description:
      "First-frame image URL (JPG/PNG/BMP/WEBP/HEIC/HEIF/TIFF/GIF, up to 30 MB, each side 240-8000 px); cannot be combined with any reference_*_urls",
  },
  last_frame_url: {
    type: "string",
    description:
      "Last-frame image URL, alone or with first_frame_url; cannot be combined with any reference_*_urls",
  },
  reference_image_urls: {
    type: "array",
    items: { type: "string" },
    maxItems: 50,
    description:
      "Up to 50 reference images, Image1, Image2 ... in array order; not with first_frame_url / last_frame_url",
  },
  reference_video_urls: {
    type: "array",
    items: { type: "string" },
    maxItems: 10,
    description:
      "Up to 10 reference videos (MP4/MOV, each 2-45 s, 45 s in total; input plus output at most 90 s), Video1, Video2 ... in array order. Required by edit and extend; their seconds are billed too",
  },
  reference_audio_urls: {
    type: "array",
    items: { type: "string" },
    maxItems: 10,
    description:
      "Up to 10 reference audio clips (MP3/WAV, each 2-45 s, 45 s in total), Audio1, Audio2 ... in array order",
  },
  reference_task_type: {
    type: "string",
    enum: HappyWanReferenceTaskTypeSchema.options,
    default: "auto",
    description:
      "How the inputs are used (default auto): reference, edit (edit the input video) or extend (continue it); edit and extend need reference_video_urls and aspect_ratio adaptive, and edit needs duration -1",
  },
  resolution: {
    type: "string",
    enum: HappyWanResolutionSchema.options,
    default: "1080P",
    description:
      "Output resolution (default 1080P); billing depends on resolution",
  },
  aspect_ratio: {
    type: "string",
    enum: HappyWanAspectRatioSchema.options,
    default: "adaptive",
    description:
      "Output aspect ratio (default adaptive, picked from the inputs and prompt)",
  },
  duration: {
    type: "integer",
    minimum: -1,
    maximum: 45,
    default: -1,
    description:
      "Output seconds: -1 (default, the model picks the length, which is billed) or 2-45",
  },
  audio: {
    type: "boolean",
    default: true,
    description: "Whether the output video has sound (default true)",
  },
  output_format: {
    type: "string",
    enum: HappyWanOutputFormatSchema.options,
    default: "mp4",
    description: "Output container (default mp4)",
  },
  return_last_frame: {
    type: "boolean",
    default: false,
    description:
      "Also return the output's last frame as a JPEG, lastFrameUrl (default false)",
  },
  nsfw_checker: {
    type: "boolean",
    default: false,
    description: "Extra content filtering (default false)",
  },
} as const;

// HappyWan Video Prime (https://docs.kie.ai/market/happywan/video-prime): adds
// resolution 4K (10-bit H.265/HEVC, mp4 only), dynamic_range (sdr | hdr, hdr at
// 4K only), and aspect_ratio UHD / DCI (at 4K only, not with first/last frames).
const happyWanVideoPrimeFields = {
  prompt: {
    type: "string",
    maxLength: 20000,
    description:
      "Text prompt, up to 20,000 characters; refer to reference media as Image1, Video1, Audio1 in array order. Optional when any image, video or audio input is given",
  },
  first_frame_url: {
    type: "string",
    description:
      "First-frame image URL (JPG/PNG/BMP/WEBP/HEIC/HEIF/TIFF/GIF, up to 30 MB, each side 240-8000 px); cannot be combined with any reference_*_urls",
  },
  last_frame_url: {
    type: "string",
    description:
      "Last-frame image URL, alone or with first_frame_url; cannot be combined with any reference_*_urls",
  },
  reference_image_urls: {
    type: "array",
    items: { type: "string" },
    maxItems: 50,
    description:
      "Up to 50 reference images, Image1, Image2 ... in array order; not with first_frame_url / last_frame_url",
  },
  reference_video_urls: {
    type: "array",
    items: { type: "string" },
    maxItems: 10,
    description:
      "Up to 10 reference videos (MP4/MOV, each 2-45 s, 45 s in total; input plus output at most 90 s), Video1, Video2 ... in array order. Required by edit and extend; their seconds are billed too",
  },
  reference_audio_urls: {
    type: "array",
    items: { type: "string" },
    maxItems: 10,
    description:
      "Up to 10 reference audio clips (MP3/WAV, each 2-45 s, 45 s in total), Audio1, Audio2 ... in array order",
  },
  reference_task_type: {
    type: "string",
    enum: HappyWanReferenceTaskTypeSchema.options,
    default: "auto",
    description:
      "How the inputs are used (default auto): reference, edit (edit the input video) or extend (continue it); edit and extend need reference_video_urls and aspect_ratio adaptive, and edit needs duration -1",
  },
  resolution: {
    type: "string",
    enum: HappyWanVideoPrimeResolutionSchema.options,
    default: "1080P",
    description:
      'Output resolution (default 1080P); "4K" outputs 10-bit H.265/HEVC video and requires output_format "mp4". Billing depends on resolution',
  },
  dynamic_range: {
    type: "string",
    enum: HappyWanVideoPrimeDynamicRangeSchema.options,
    default: "sdr",
    description:
      'Dynamic range of the output video (default sdr); "hdr" is only available when resolution is "4K". Billing depends on dynamic range',
  },
  aspect_ratio: {
    type: "string",
    enum: HappyWanVideoPrimeAspectRatioSchema.options,
    default: "adaptive",
    description:
      'Output aspect ratio (default adaptive, picked from the inputs and prompt). "UHD" (16:9, 3840x2160) and "DCI" (17:9, 4096x2160) are only available when resolution is "4K" and not with first_frame_url or last_frame_url',
  },
  duration: {
    type: "integer",
    minimum: -1,
    maximum: 45,
    default: -1,
    description:
      "Output seconds: -1 (default, the model picks the length, which is billed) or 2-45",
  },
  audio: {
    type: "boolean",
    default: true,
    description: "Whether the output video has sound (default true)",
  },
  output_format: {
    type: "string",
    enum: HappyWanOutputFormatSchema.options,
    default: "mp4",
    description:
      'Output container (default mp4); only "mp4" is supported when resolution is "4K"',
  },
  return_last_frame: {
    type: "boolean",
    default: false,
    description:
      "Also return the output's last frame as a JPEG, lastFrameUrl (default false)",
  },
  nsfw_checker: {
    type: "boolean",
    default: false,
    description: "Extra content filtering (default false)",
  },
} as const;

export const modelInputSchemas: Record<KieMediaModel, ModelInputSchema> = {
  // https://docs.kie.ai/market/vidu-q4/image-to-video
  "vidu-q4/image-to-video": {
    type: "video",
    fields: {
      image_url: {
        type: "string",
        required: true,
        description:
          "HTTP(S) JPG/JPEG/PNG/WEBP image URL, up to 50 MB; output inherits aspect ratio",
      },
      prompt: {
        type: "string",
        maxLength: 20000,
        description: "Optional video prompt (max 20000 characters)",
      },
      duration: viduQ4DurationField,
      resolution: viduQ4ResolutionField,
      audio: viduQ4AudioField,
    },
  },
  // https://docs.kie.ai/market/vidu-q4/reference-to-video
  "vidu-q4/reference-to-video": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 20000,
        description: "Video prompt; reference images and audio by their order",
      },
      reference_image_urls: {
        type: "array",
        required: true,
        minItems: 1,
        maxItems: 15,
        items: { type: "string" },
        description: "1-15 HTTP(S) JPG/JPEG/PNG/WEBP reference image URLs",
      },
      reference_audio_urls: {
        type: "array",
        maxItems: 3,
        items: { type: "string" },
        description:
          "Up to 3 HTTP(S) MP3 references, 3-12 seconds each, up to 50 MB",
      },
      aspect_ratio: {
        type: "string",
        enum: ViduQ4ReferenceAspectRatioSchema.options,
        default: "16:9",
        description: "Output aspect ratio (default 16:9)",
      },
      duration: viduQ4DurationField,
      resolution: viduQ4ResolutionField,
      audio: viduQ4AudioField,
    },
  },
  // https://docs.kie.ai/market/ltx/2-5-fast-text-to-video
  "ltx/2-5-fast-text-to-video": {
    type: "video",
    fields: {
      prompt: ltx25PromptField,
      resolution: ltx25FastResolutionField,
      fps: ltx25FpsField,
      duration: ltx25FastDurationField,
      aspect_ratio: ltx25AspectRatioField,
      seed: ltx25SeedField,
    },
  },
  // https://docs.kie.ai/market/ltx/2-5-fast-image-to-video
  "ltx/2-5-fast-image-to-video": {
    type: "video",
    fields: {
      image_url: {
        type: "string",
        required: true,
        description:
          "Public URL of the first-frame image (JPG, PNG or WEBP, up to 10 MB); the output keeps its aspect ratio, capped at 3:1",
      },
      prompt: ltx25PromptField,
      resolution: ltx25FastResolutionField,
      fps: ltx25FpsField,
      duration: ltx25FastDurationField,
      seed: ltx25SeedField,
    },
  },
  // https://docs.kie.ai/market/ltx/2-5-fast-audio-to-video
  "ltx/2-5-fast-audio-to-video": {
    type: "video",
    fields: {
      audio_url: {
        type: "string",
        required: true,
        description:
          "Public URL of the input audio (MP3, WAV, M4A, AAC, OGG or FLAC; at least 2 seconds, up to 50 MB); it becomes the soundtrack",
      },
      image_url: {
        type: "string",
        description:
          "Optional first-frame image URL (JPG, PNG or WEBP, up to 10 MB); the output keeps its aspect ratio, otherwise 16:9",
      },
      prompt: ltx25PromptField,
      resolution: ltx25FastResolutionField,
      fps: ltx25FpsField,
      duration: {
        type: "number",
        minimum: 2,
        maximum: 20,
        description:
          "Seconds cut from the start of the audio, 2-20 (decimals allowed), at most 10 at 1440p or at 48 or 50 fps; omitted, the audio's length up to that limit",
      },
      seed: ltx25SeedField,
    },
  },
  // https://docs.kie.ai/market/ltx/2-5-pro-text-to-video
  "ltx/2-5-pro-text-to-video": {
    type: "video",
    fields: {
      prompt: ltx25PromptField,
      resolution: ltx25ProResolutionField,
      fps: ltx25FpsField,
      duration: ltx25ProDurationField,
      aspect_ratio: ltx25AspectRatioField,
      seed: ltx25SeedField,
    },
  },
  // https://docs.kie.ai/market/ltx/2-5-pro-image-to-video
  "ltx/2-5-pro-image-to-video": {
    type: "video",
    fields: {
      image_url: {
        type: "string",
        required: true,
        description:
          "Public URL of the first-frame image (JPG, PNG or WEBP, up to 10 MB); the output keeps its aspect ratio, capped at 3:1",
      },
      prompt: ltx25PromptField,
      resolution: ltx25ProResolutionField,
      fps: ltx25FpsField,
      duration: ltx25ProDurationField,
      seed: ltx25SeedField,
    },
  },
  // https://docs.kie.ai/market/happywan/video
  "happywan/video": {
    type: "video",
    fields: happyWanVideoFields,
  },
  // https://docs.kie.ai/market/happywan/video-prime
  "happywan/video-prime": {
    type: "video",
    fields: happyWanVideoPrimeFields,
  },
  // https://docs.kie.ai/market/muse/image-2-0
  "muse/image-2-0": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 32000,
        description:
          "Describe the image or edit. Name references @Image1 through @Image10 in array order (case-sensitive)",
      },
      aspect_ratio: {
        type: "string",
        enum: MuseImage20AspectRatioSchema.options,
        default: "auto",
        description:
          "Output shape. With auto the model chooses the shape and ignores resolution",
      },
      resolution: {
        type: "string",
        enum: MuseImage20ResolutionSchema.options,
        default: "1K",
        description:
          "Size for a specific aspect_ratio. Both sizes cost one credit",
      },
      image_size: {
        type: "string",
        pattern: "^[0-9]+x[0-9]+$",
        description:
          "Exact WxH overrides aspect_ratio and resolution. Ratio from 1:4 to 4:1, 262,144-4,608,000 pixels after rounding each side up to a multiple of 16",
      },
      images: {
        type: "array",
        minItems: 1,
        maxItems: 10,
        items: {
          type: "string",
          description: "Public HTTP(S) URL of a JPEG, PNG or WebP image",
        },
        description:
          "Supply one image to edit or up to ten to combine. Omit for text to image",
      },
      output_format: {
        type: "string",
        enum: MuseImage20OutputFormatSchema.options,
        default: "webp",
        description: "File format for the single output image",
      },
    },
  },
  // https://docs.kie.ai/market/muse/video-2-0
  "muse/video-2-0": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 32000,
        description:
          'What happens in the clip (1-32,000 characters, not blank). Name reference media as @Image1, @Video1, @Audio1 (numbered from 1 in array order, case-sensitive), e.g. "use @Image1 as the first frame" for image to video. With previous_video, call it "the previous video" and describe only what happens next',
      },
      reference_images: {
        type: "array",
        maxItems: 20,
        description:
          'Reference images, up to 20 (JPEG, PNG or WebP), each a public http(s) URL or {"image_url": "..."}, named @Image1, @Image2, ... in the prompt. One image plus a prompt naming @Image1 as the first frame is image to video',
        items: {
          type: "string",
          acceptedTypes: ["string", "object"],
          description: 'Public http(s) URL, or {"image_url": "<url>"}',
        },
      },
      reference_videos: {
        type: "array",
        maxItems: 5,
        description:
          'Reference videos, up to 5 MP4 or MOV clips totalling 30 s or less, each a public http(s) URL or {"video_url": "..."}, named @Video1, @Video2, ... in the prompt (to edit a clip or borrow its camera movement)',
        items: {
          type: "string",
          acceptedTypes: ["string", "object"],
          description: 'Public http(s) URL, or {"video_url": "<url>"}',
        },
      },
      reference_audios: {
        type: "array",
        maxItems: 5,
        description:
          'Reference audio, up to 5 clips (WAV, MP3, OGG, FLAC or M4A), each a public http(s) URL or {"audio_url": "..."}, named @Audio1, @Audio2, ... in the prompt (a voice or music)',
        items: {
          type: "string",
          acceptedTypes: ["string", "object"],
          description: 'Public http(s) URL, or {"audio_url": "<url>"}',
        },
      },
      previous_video: {
        type: "string",
        acceptedTypes: ["string", "object"],
        description:
          'The shot to continue from, a public http(s) URL or {"video_url": "..."}. The result is a new clip that picks up from its last frame, not the two joined. Can be combined with reference media',
      },
      ratio: {
        type: "string",
        enum: ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9", "auto"],
        default: "16:9",
        description:
          "Output aspect ratio (default 16:9): 16:9 and 9:16 give 1280x720 and 720x1280, 1:1 720x720, 4:3 and 3:4 960x720 and 720x960, 21:9 1344x576; auto lets the model choose from the prompt",
      },
      resolution: {
        type: "string",
        enum: ["720p"],
        default: "720p",
        description: "Output resolution; only 720p (the default)",
      },
      duration: {
        type: "integer",
        minimum: -1,
        maximum: 30,
        default: 10,
        description:
          "Output length in whole seconds, 4-30, or -1 to let the model decide (default 10: about 10 s when omitted; 0-3 are refused). The task result reports the actual length, which is what bills",
      },
      nsfw_checker: {
        type: "boolean",
        description:
          "Extra content filtering; omitted or false returns the model's result directly",
      },
    },
  },
  // https://docs.kie.ai/market/magi-2/image-to-video
  "magi-2/image-to-video": {
    type: "video",
    fields: {
      first_frame_url: {
        type: "string",
        required: true,
        pattern: "^https?://.+",
        description:
          "First frame, a public http(s) URL (JPG, PNG or WEBP, up to 30 MB). The output follows its aspect ratio (a 4:5 frame came back 3:4 on 2026-12-27); there is no aspect_ratio field",
      },
      last_frame_url: {
        type: "string",
        pattern: "^https?://.+",
        description:
          "Optional last frame, a public http(s) URL (JPG, PNG or WEBP, up to 30 MB); the video ends on it",
      },
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 15000,
        description:
          "The motion, camera moves and sound, 1-15,000 characters. Put dialogue in quotes",
      },
      ...magi2SharedFields,
    },
  },
  // https://docs.kie.ai/market/magi-2/reference-to-video
  "magi-2/reference-to-video": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 15000,
        description:
          'The subjects, action, camera moves and sound, and how to use each reference file, 1-15,000 characters. KIE documents no reference token: name a file in words, such as "the first reference image". Put dialogue in quotes',
      },
      reference_image_urls: {
        type: "array",
        maxItems: 10,
        description:
          "Reference images, up to 10 (JPG, PNG or WEBP). A request needs at least one reference image, video or audio clip",
        items: magi2MediaUrlItem,
      },
      reference_video_urls: {
        type: "array",
        maxItems: 5,
        description:
          "Reference videos, up to 5 (MP4 or MOV), 2-30 s each and 30 s in all. Their length is not billed. A request needs at least one reference image, video or audio clip",
        items: magi2MediaUrlItem,
      },
      reference_audio_urls: {
        type: "array",
        maxItems: 5,
        description:
          "Reference audio clips, up to 5 (MP3 or WAV), 2-30 s each and 30 s in all. Their length is not billed. A request needs at least one reference image, video or audio clip",
        items: magi2MediaUrlItem,
      },
      aspect_ratio: {
        type: "string",
        enum: Magi2AspectRatioSchema.options,
        default: "16:9",
        description:
          "Output aspect ratio (default 16:9). It does not follow the reference files",
      },
      ...magi2SharedFields,
    },
  },
  "kling-3.0/video": {
    type: "video",
    fields: {
      prompt: { type: "string", description: "Video generation prompt" },
      image_urls: {
        type: "array",
        description: "Reference image URLs",
        items: { type: "string" },
      },
      sound: {
        type: "boolean",
        description: "Include sound (default false, true when multi_shots)",
      },
      duration: {
        type: "string",
        required: true,
        enum: [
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
        ],
        description: "Duration in seconds",
      },
      aspect_ratio: {
        type: "string",
        enum: ["16:9", "9:16", "1:1"],
        description: "Output aspect ratio",
      },
      mode: {
        type: "string",
        required: true,
        enum: ["std", "pro", "4K"],
        description: "Quality mode",
      },
      multi_shots: {
        type: "boolean",
        required: true,
        description: "Enable multi-shot mode",
      },
      multi_prompt: {
        type: "array",
        description: "Per-shot prompts",
        items: {
          type: "object",
          properties: {
            prompt: { type: "string", required: true },
            duration: { type: "number", required: true },
          },
        },
      },
      kling_elements: {
        type: "array",
        description: "Kling elements for generation",
        items: {
          type: "object",
          properties: {
            name: { type: "string", required: true },
            description: { type: "string", required: true },
            element_input_urls: {
              type: "array",
              items: { type: "string" },
            },
          },
        },
      },
    },
  },

  "kling-3.0/motion-control": {
    type: "video",
    fields: {
      prompt: { type: "string", description: "Motion control prompt" },
      input_urls: {
        type: "array",
        required: true,
        description: "Input image URLs",
        items: { type: "string" },
      },
      video_urls: {
        type: "array",
        required: true,
        description: "Input video URLs",
        items: { type: "string" },
      },
      mode: {
        type: "string",
        enum: ["720p", "1080p"],
        description: "Output resolution (default 720p)",
      },
      character_orientation: {
        type: "string",
        enum: ["video", "image"],
        description: "Character orientation source (default video)",
      },
      background_source: {
        type: "string",
        enum: ["input_video", "input_image"],
        description: "Background source (default input_video)",
      },
    },
  },

  "kling/v3-turbo-image-to-video": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        description: "Video generation prompt",
      },
      image_urls: {
        type: "array",
        required: true,
        description: "Input image URL (exactly 1)",
        items: { type: "string" },
      },
      duration: {
        type: "string",
        required: true,
        description: "Duration in seconds",
      },
      resolution: {
        type: "string",
        required: true,
        enum: ["720p", "1080p"],
        description: "Output resolution",
      },
    },
  },

  "kling/v3-turbo-text-to-video": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        maxLength: 2500,
        description: "Video generation prompt",
      },
      duration: {
        type: "string",
        enum: [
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
        ],
        default: "5",
        description: "Duration in seconds, 3-15 (default 5)",
      },
      aspect_ratio: {
        type: "string",
        enum: ["1:1", "9:16", "16:9"],
        default: "16:9",
        description: "Output aspect ratio (default 16:9)",
      },
      resolution: {
        type: "string",
        enum: ["720p", "1080p"],
        default: "720p",
        description: "Output resolution (default 720p)",
      },
    },
  },

  "kling-2.6/text-to-video": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        maxLength: 2500,
        description: "Video generation prompt (max 2500 characters)",
      },
      sound: {
        type: "boolean",
        required: true,
        description: "Whether the generated video contains sound",
      },
      aspect_ratio: {
        type: "string",
        required: true,
        enum: ["16:9", "9:16", "1:1"],
        description: "Output aspect ratio",
      },
      duration: {
        type: "string",
        required: true,
        enum: ["5", "10"],
        description: "Duration in seconds",
      },
    },
  },

  "kling-2.6/image-to-video": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        maxLength: 2500,
        description: "Video generation prompt (max 2500 characters)",
      },
      image_urls: {
        type: "array",
        required: true,
        description: "Input image URL (exactly 1)",
        items: { type: "string" },
      },
      sound: {
        type: "boolean",
        required: true,
        description: "Whether the generated video contains sound",
      },
      duration: {
        type: "string",
        required: true,
        enum: ["5", "10"],
        description: "Duration in seconds",
      },
    },
  },

  "kling-2.6/motion-control": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        maxLength: 2500,
        description: "Optional motion-control prompt",
      },
      input_urls: {
        type: "array",
        required: true,
        description: "Reference image URL (exactly 1)",
        items: { type: "string" },
      },
      video_urls: {
        type: "array",
        required: true,
        description: "Motion video URL (exactly 1)",
        items: { type: "string" },
      },
      character_orientation: {
        type: "string",
        required: true,
        enum: ["image", "video"],
        description: "Character orientation source",
      },
      mode: {
        type: "string",
        required: true,
        enum: ["720p", "1080p"],
        description: "Output resolution mode",
      },
    },
  },

  "kling/ai-avatar-pro": {
    type: "video",
    fields: {
      image_url: {
        type: "string",
        required: true,
        description: "Avatar image URL",
      },
      audio_url: {
        type: "string",
        required: true,
        description: "Driving audio URL",
      },
      prompt: {
        type: "string",
        required: true,
        maxLength: 5000,
        description: "Avatar generation prompt (empty string allowed)",
      },
    },
  },

  "kling/ai-avatar-standard": {
    type: "video",
    fields: {
      image_url: {
        type: "string",
        required: true,
        description: "Avatar image URL",
      },
      audio_url: {
        type: "string",
        required: true,
        description: "Driving audio URL",
      },
      prompt: {
        type: "string",
        required: true,
        maxLength: 5000,
        description: "Avatar generation prompt (empty string allowed)",
      },
    },
  },

  "kling/v2-1-master-image-to-video": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        maxLength: 5000,
        description: "Video generation prompt",
      },
      image_url: {
        type: "string",
        required: true,
        description: "Input image URL",
      },
      duration: {
        type: "string",
        enum: ["5", "10"],
        description: "Duration in seconds (default 5)",
      },
      negative_prompt: {
        type: "string",
        maxLength: 500,
        description: "Negative prompt",
      },
      cfg_scale: {
        type: "number",
        minimum: 0,
        maximum: 1,
        description: "CFG scale 0-1 (default 0.5)",
      },
    },
  },

  "kling/v2-1-master-text-to-video": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        maxLength: 5000,
        description: "Video generation prompt",
      },
      duration: {
        type: "string",
        enum: ["5", "10"],
        description: "Duration in seconds (default 5)",
      },
      aspect_ratio: {
        type: "string",
        enum: ["16:9", "9:16", "1:1"],
        description: "Output aspect ratio (default 16:9)",
      },
      negative_prompt: {
        type: "string",
        maxLength: 500,
        description: "Negative prompt",
      },
      cfg_scale: {
        type: "number",
        minimum: 0,
        maximum: 1,
        description: "CFG scale 0-1 (default 0.5)",
      },
    },
  },

  "kling/v2-1-pro": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        maxLength: 5000,
        description: "Video generation prompt",
      },
      image_url: {
        type: "string",
        required: true,
        description: "Input image URL",
      },
      duration: {
        type: "string",
        enum: ["5", "10"],
        description: "Duration in seconds (default 5)",
      },
      negative_prompt: {
        type: "string",
        maxLength: 500,
        description: "Negative prompt",
      },
      cfg_scale: {
        type: "number",
        minimum: 0,
        maximum: 1,
        description: "CFG scale 0-1 (default 0.5)",
      },
      tail_image_url: {
        type: "string",
        description: "Optional end-frame image URL",
      },
    },
  },

  "kling/v2-1-standard": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        maxLength: 5000,
        description: "Video generation prompt",
      },
      image_url: {
        type: "string",
        required: true,
        description: "Input image URL",
      },
      duration: {
        type: "string",
        enum: ["5", "10"],
        description: "Duration in seconds (default 5)",
      },
      negative_prompt: {
        type: "string",
        maxLength: 500,
        description: "Negative prompt",
      },
      cfg_scale: {
        type: "number",
        minimum: 0,
        maximum: 1,
        description: "CFG scale 0-1 (default 0.5)",
      },
    },
  },

  "kling/v2-5-turbo-image-to-video-pro": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        maxLength: 2500,
        description: "Video generation prompt",
      },
      image_url: {
        type: "string",
        required: true,
        description: "Input image URL",
      },
      tail_image_url: {
        type: "string",
        description: "Optional end-frame image URL",
      },
      duration: {
        type: "string",
        enum: ["5", "10"],
        description: "Duration in seconds (default 5)",
      },
      negative_prompt: {
        type: "string",
        maxLength: 2496,
        description: "Negative prompt (max 2496 characters)",
      },
      cfg_scale: {
        type: "number",
        minimum: 0,
        maximum: 1,
        description: "CFG scale 0-1 (default 0.5)",
      },
    },
  },

  "kling/v2-5-turbo-text-to-video-pro": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        maxLength: 2500,
        description: "Video generation prompt",
      },
      duration: {
        type: "string",
        enum: ["5", "10"],
        description: "Duration in seconds (default 5)",
      },
      aspect_ratio: {
        type: "string",
        enum: ["16:9", "9:16", "1:1"],
        description: "Output aspect ratio (default 16:9)",
      },
      negative_prompt: {
        type: "string",
        maxLength: 2500,
        description: "Negative prompt",
      },
      cfg_scale: {
        type: "number",
        minimum: 0,
        maximum: 1,
        description: "CFG scale 0-1 (default 0.5)",
      },
    },
  },

  // Sources:
  // - https://docs.kie.ai/market/kling/v3-omni-text-to-video
  // - https://docs.kie.ai/market/kling/v3-omni-image-to-video
  // - https://docs.kie.ai/market/kling/v3-omni-reference-to-video
  // - https://docs.kie.ai/market/kling/v3-omni-transformation
  "kling-3.0-omni/text-to-video": {
    type: "video",
    fields: {
      prompt: klingOmniPromptField,
      ...klingOmniMultiShotFields,
      customize_multi_shots: {
        type: "boolean",
        default: true,
        description:
          "Enable custom shots; upstream defaults true, so a prompt-only request should explicitly pass false or supply non-empty multi_prompt. Mutually exclusive with prefer_multi_shots.",
      },
      elements: {
        type: "array",
        maxItems: 7,
        description:
          "One-time subjects: up to 7 multi-image subjects, up to 3 video subjects, or up to 3 video plus 4 multi-image subjects",
        items: klingOmniElementItem,
      },
      audio: {
        type: "boolean",
        description: "Generate audio (upstream default false)",
      },
      resolution: klingOmniResolutionField,
      aspect_ratio: {
        type: "string",
        enum: ["16:9", "9:16", "1:1"],
        default: "16:9",
        description: "Output aspect ratio (default 16:9)",
      },
      duration: klingOmniDurationField,
    },
  },

  "kling-3.0-omni/image-to-video": {
    type: "video",
    fields: {
      prompt: klingOmniPromptField,
      image_urls: {
        type: "array",
        required: true,
        minItems: 1,
        maxItems: 2,
        description:
          "One first-frame URL or two first-and-last-frame URLs (JPG/JPEG/PNG)",
        items: klingOmniMediaReferenceItem,
      },
      duration: klingOmniDurationField,
      resolution: klingOmniResolutionField,
      aspect_ratio: {
        type: "string",
        enum: KlingOmniAspectRatioSchema.options,
        default: "auto",
        description:
          "Output aspect ratio; upstream default auto, with fixed ratios available for custom multi-shot mode. The SDK does not synthesize this context-dependent default.",
      },
      audio: {
        type: "boolean",
        description: "Generate audio; pass explicitly when needed",
      },
      ...klingOmniMultiShotFields,
      elements: {
        type: "array",
        maxItems: 3,
        description: "One-time subject assets, up to 3 subjects",
        items: klingOmniElementItem,
      },
    },
  },

  "kling-3.0-omni/reference-to-video": {
    type: "video",
    fields: {
      prompt: klingOmniPromptField,
      image_urls: {
        type: "array",
        minItems: 1,
        maxItems: 7,
        description:
          "Reference images: required without video (max 7), or max 4 with one video",
        items: klingOmniMediaReferenceItem,
      },
      video_urls: {
        type: "array",
        minItems: 1,
        maxItems: 1,
        description:
          "Exactly one MP4/MOV reference video when present; video-backed requests require audio=false",
        items: klingOmniMediaReferenceItem,
      },
      duration: klingOmniDurationField,
      resolution: klingOmniResolutionField,
      aspect_ratio: {
        type: "string",
        enum: KlingOmniAspectRatioSchema.options,
        description:
          "Fixed ratio without video or with video plus images; video-only input requires explicit auto. Variant defaults are documented but not synthesized locally.",
      },
      audio: {
        type: "boolean",
        description:
          "Generate audio without video; video-backed requests require explicit false",
      },
      ...klingOmniMultiShotFields,
      elements: {
        type: "array",
        description:
          "One-time subjects share the reference quota; video-backed requests impose the upstream composition limits",
        items: klingOmniElementItem,
      },
    },
  },

  "kling-3.0-omni/transformation": {
    type: "video",
    fields: {
      prompt: klingOmniPromptField,
      image_urls: {
        type: "array",
        minItems: 1,
        maxItems: 4,
        description: "Optional reference image URLs, up to 4",
        items: klingOmniMediaReferenceItem,
      },
      video_urls: {
        type: "array",
        required: true,
        minItems: 1,
        maxItems: 1,
        description: "Exactly one MP4/MOV source video",
        items: klingOmniMediaReferenceItem,
      },
      duration: {
        type: "string",
        description:
          "String duration supported only by the video-with-images shape",
      },
      resolution: klingOmniResolutionField,
      aspect_ratio: {
        type: "string",
        enum: KlingOmniAspectRatioSchema.options,
        description:
          "Video-only input uses auto; video with images uses 16:9, 9:16, or 1:1. Variant defaults are documented but not synthesized locally.",
      },
      audio: {
        type: "boolean",
        description: "Whether to enable audio",
      },
      elements: {
        type: "array",
        maxItems: 7,
        description:
          "One-time subjects: up to 7 multi-image subjects, up to 3 video subjects, or up to 3 video plus 4 multi-image subjects",
        items: klingOmniElementItem,
      },
    },
  },

  // Sources:
  // - https://docs.kie.ai/market/kling/v4-reference-to-video
  // - https://docs.kie.ai/market/kling/v4-keyframe-to-video
  "kling-4.0/reference-to-video": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 8000,
        description:
          "Video prompt (1-8000 characters). Mention materials as @image_1, @video_1 or @name; every mention must match a material in this request",
      },
      duration: kling40DurationField,
      resolution: kling40ResolutionField,
      dynamic_range: kling40DynamicRangeField,
      aspect_ratio: {
        type: "string",
        enum: Kling40AspectRatioSchema.options,
        description:
          "Output aspect ratio; upstream uses auto when any material is provided and 16:9 otherwise",
      },
      image_urls: {
        type: "array",
        maxItems: 10,
        default: [],
        description:
          "Reference images, mentioned as @image_1, @image_2, ... in order; each side 300-65536 px, aspect ratio 0.40-2.5",
        items: kling40MediaUrlItem,
      },
      video_urls: {
        type: "array",
        maxItems: 5,
        default: [],
        description:
          "Reference videos of 2-30 s each, mentioned as @video_1, @video_2, ...; at most 5 together with video elements",
        items: kling40MediaUrlItem,
      },
      keep_original_sound: {
        type: "boolean",
        default: false,
        description:
          "Keep the reference videos' audio; applies only with video_urls, otherwise native audio is generated",
      },
      elements: {
        type: "array",
        maxItems: 7,
        default: [],
        description: "Subjects for this task, at most 3 of them video subjects",
        items: kling40ElementItem,
      },
      voices: {
        type: "array",
        maxItems: 3,
        default: [],
        description: "Standalone voice references, mentioned as @name",
        items: kling40VoiceItem,
      },
    },
  },

  "kling-4.0/keyframe-to-video": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 8000,
        description:
          "Video prompt (1-8000 characters). Mention frames as @first_frame, @keyframe_1, ... and @last_frame; only frames in this request can be mentioned",
      },
      duration: {
        type: "integer",
        minimum: 3,
        maximum: 30,
        default: 5,
        description:
          "Output seconds, 3-30 (default 5). Also caps first + keyframes + last: 3 s allows 4 frames, one more per second, 10 from 9 s",
      },
      resolution: kling40ResolutionField,
      dynamic_range: kling40DynamicRangeField,
      aspect_ratio: {
        type: "string",
        enum: Kling40AspectRatioSchema.options,
        description:
          "Used only without frames (text-to-video, default 16:9); with frames the output follows the first frame",
      },
      first_frame_url: {
        type: "string",
        pattern: "^https?://.+",
        description: "First-frame image URL, mentioned as @first_frame",
      },
      keyframe_urls: {
        type: "array",
        maxItems: 8,
        default: [],
        description:
          "Middle-frame image URLs in chronological order, mentioned as @keyframe_1, @keyframe_2, ...",
        items: kling40MediaUrlItem,
      },
      last_frame_url: {
        type: "string",
        pattern: "^https?://.+",
        description: "Last-frame image URL, mentioned as @last_frame",
      },
    },
  },

  // https://docs.kie.ai/market/kling/v4-flash-keyframe-to-video
  "kling-4.0/flash-keyframe-to-video": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 8000,
        description:
          "Video prompt (1-8000 characters). Mention the first frame as @first_frame; Flash takes no middle frames and no last frame",
      },
      duration: kling40FlashDurationField,
      resolution: kling40FlashResolutionField,
      aspect_ratio: {
        type: "string",
        enum: Kling40FixedAspectRatioSchema.options,
        description:
          "Used only without first_frame_url (text-to-video, default 16:9); with a first frame the output follows it. There is no auto",
      },
      first_frame_url: {
        type: "string",
        pattern: "^https?://.+",
        description:
          "Optional first-frame image URL, mentioned as @first_frame; without it the request is text-to-video",
      },
    },
  },

  // https://docs.kie.ai/market/kling/v4-5-preview-text-to-video
  "kling-4.5-preview/text-to-video": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 52000,
        description:
          "Describe what to show or avoid. For mixed prompts, English characters / 52,000 + other characters / 20,000 must be at most one.",
      },
      aspect_ratio: {
        type: "string",
        enum: Kling45PreviewTextToVideoAspectRatioSchema.options,
        default: "auto",
        description:
          "With auto, KIE follows the aspect ratio in the prompt or uses 16:9.",
      },
      resolution: kling45PreviewResolutionField,
      duration: {
        type: "integer",
        minimum: 3,
        maximum: 45,
        description:
          "Output seconds, 3-45. No default: omitted, the model takes the length the prompt states or makes 30 s, and that length is billed",
      },
      draft: kling45PreviewDraftField,
    },
  },

  // https://docs.kie.ai/market/kling/v4-5-preview-image-to-video
  "kling-4.5-preview/image-to-video": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        maxLength: 52000,
        description:
          "What happens in the video, including what to avoid. Optional. Up to 52,000 characters of English or 20,000 with none (English / 52,000 + other / 20,000 must not exceed 1)",
      },
      first_frame_url: {
        type: "string",
        required: true,
        pattern: "^https?://.+",
        description:
          "Start frame URL: JPG, JPEG or PNG, up to 30 MB, each side at least 300 px, aspect ratio 2:5 to 5:2. There is no aspect_ratio field",
      },
      last_frame_url: {
        type: "string",
        pattern: "^https?://.+",
        description:
          "Optional end frame URL with the start frame's limits; works only together with first_frame_url",
      },
      resolution: kling45PreviewResolutionField,
      duration: {
        type: "integer",
        minimum: 3,
        maximum: 45,
        description:
          "Output seconds, 3-45. No default: omitted, the model takes the length the prompt states or makes 30 s, and that length is billed",
      },
      draft: kling45PreviewDraftField,
    },
  },

  // https://docs.kie.ai/market/kling/v4-5-preview-reference-to-video
  "kling-4.5-preview/reference-to-video": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 20000,
        description:
          "What happens in the video, including what to avoid. Required, 1-20,000 characters. Reference images in image_urls as @image_1, @image_2, ... @image_9 in array order (underscore required: @image1 is plain text); only reference images you passed",
      },
      image_urls: {
        type: "array",
        required: true,
        minItems: 1,
        maxItems: 9,
        description:
          "Reference images, 1-9 public PNG or JPEG URLs (up to 30 MB each, at least 300 px a side, ratio 0.40-2.50), named @image_1 to @image_9 in array order",
        items: kling40MediaUrlItem,
      },
      aspect_ratio: {
        type: "string",
        enum: Kling45PreviewAspectRatioSchema.options,
        default: "16:9",
        description:
          "Output aspect ratio (width:height), default 16:9. Supports 16:9, 9:16, 1:1, 21:9, 4:3, 3:4; auto is not supported",
      },
      resolution: kling45PreviewResolutionField,
      duration: {
        type: "integer",
        minimum: 3,
        maximum: 45,
        description:
          "Output seconds, 3-45. No default: omitted, the model takes the length the prompt states or makes 10 s (always 10 s when draft is true), and that length is billed",
      },
      draft: {
        type: "boolean",
        default: false,
        description:
          "true makes a 480p draft (1080p is refused), billed like any 480p clip; every image in image_urls must be named in the prompt (@image_1, @image_2, ...), and an omitted duration always gives 10 s. KIE's kling-4.5-preview/draft-to-video turns it into a 1080p video within 14 days; that id is not in apicity yet",
      },
    },
  },

  // https://docs.kie.ai/market/kling/v4-flash-reference-to-video
  "kling-4.0/flash-reference-to-video": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 8000,
        description:
          "Video prompt (1-8000 characters). Mention assets as @image_1, @video_1 or @name; every mention must match an asset in this request",
      },
      duration: kling40FlashDurationField,
      resolution: kling40FlashResolutionField,
      aspect_ratio: {
        type: "string",
        enum: Kling40AspectRatioSchema.options,
        description:
          "Output aspect ratio; upstream uses auto when any asset is provided and 16:9 otherwise",
      },
      image_urls: {
        type: "array",
        maxItems: 10,
        default: [],
        description:
          "Reference images, mentioned as @image_1, @image_2, ... in order",
        items: kling40MediaUrlItem,
      },
      video_urls: {
        type: "array",
        maxItems: 5,
        default: [],
        description:
          "Reference videos, mentioned as @video_1, @video_2, ...; at most 5 together with video elements, 2-20 s combined. Video input bills the output and the input seconds",
        items: kling40MediaUrlItem,
      },
      keep_original_sound: {
        type: "boolean",
        default: false,
        description:
          "Keep the reference videos' audio; applies only with video_urls, otherwise native audio is generated",
      },
      elements: {
        type: "array",
        maxItems: 7,
        default: [],
        description:
          "Subjects for this task, at most 3 of them video subjects; image_urls, video_urls and elements total at most 15. No standalone voices on Flash",
        items: kling40FlashElementItem,
      },
    },
  },

  // https://docs.kie.ai/market/kling-4-0/image
  "kling-4-0/image": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 20000,
        description:
          "Image prompt (1-20000 characters). Mention reference images as @image_1, @image_2, ... in image_urls order and elements as @name; put text to render in quotation marks",
      },
      image_urls: {
        type: "array",
        maxItems: 10,
        default: [],
        items: { type: "string" },
        description:
          "Reference images for image-to-image, up to 10 public jpg, jpeg or png URLs (20 MB each); omit for text-to-image. Each adds 0.5 credits",
      },
      elements: {
        type: "array",
        maxItems: 10,
        default: [],
        description:
          "Subjects for this task only, mentioned as @name: each { name (1-20 chars; image_N and object_N reserved), image_urls (2-4), tag?, description? (max 100) }. image_urls and elements together cannot exceed 10. Each adds 0.5 credits",
      },
      mode: {
        type: "string",
        enum: ["default", "series"],
        default: "default",
        description:
          "default: standard generation, count 1-9; series: a coherent set of images, count required, 2-10",
      },
      resolution: {
        type: "string",
        enum: ["2k", "4k", "8k"],
        default: "2k",
        description:
          "Output resolution (default 2k); 2k and 4k usually return PNG, 8k returns JPEG",
      },
      aspect_ratio: {
        type: "string",
        enum: [
          "auto",
          "9:16",
          "2:3",
          "3:4",
          "1:1",
          "4:3",
          "3:2",
          "16:9",
          "21:9",
        ],
        default: "auto",
        description:
          "Output aspect ratio (default auto: the model chooses from the prompt and references)",
      },
      count: {
        type: "integer",
        minimum: 1,
        maximum: 10,
        description:
          "Images to generate, each billed: 1-9 in default mode (omitted: 1), required and 2-10 in series mode",
      },
    },
  },

  // https://docs.kie.ai/market/kling-4-0/long-image
  "kling-4-0/long-image": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 20000,
        description:
          "Prompt (1-20000 characters). ecommerce: mention product images as @image_1, @image_2, ...; webpage: mention style_image as @style and subject_image as @subject",
      },
      skill: {
        type: "string",
        required: true,
        enum: ["ecommerce", "webpage"],
        description:
          "ecommerce: a product detail page from image_urls, with length; webpage: a web page design, with optional style_image and subject_image",
      },
      image_urls: {
        type: "array",
        minItems: 1,
        maxItems: 3,
        items: { type: "string" },
        description:
          "ecommerce only, required there: 1-3 public jpg, jpeg or png product images (20 MB each). Each adds 0.5 credits",
      },
      style_image: {
        type: "string",
        description:
          "webpage only: a style reference image, mentioned as @style. Adds 0.5 credits",
      },
      subject_image: {
        type: "string",
        description:
          "webpage only: a subject reference image kept in the output, mentioned as @subject. Adds 0.5 credits",
      },
      length: {
        type: "string",
        enum: ["short", "medium", "long"],
        description:
          "ecommerce only: short (about 2-5 sections), medium (6-10, the default) or long (11-18)",
      },
      resolution: {
        type: "string",
        enum: ["1k", "2k"],
        default: "2k",
        description: "Output resolution, 1k or 2k (default 2k)",
      },
    },
  },

  "grok-imagine/text-to-image": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 5000,
        description: "Image generation prompt (max 5000 chars)",
      },
      aspect_ratio: {
        type: "string",
        enum: ["2:3", "3:2", "1:1", "16:9", "9:16"],
        description: "Output aspect ratio (default 1:1)",
      },
      nsfw_checker: {
        type: "boolean",
        description:
          "Enable content filtering (default false; false returns raw model output)",
      },
      enable_pro: {
        type: "boolean",
        description: "Quality mode when true, speed mode when false",
      },
    },
  },

  "grok-imagine/image-to-image": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        maxLength: 390000,
        description: "Modification prompt (max 390000 chars)",
      },
      image_urls: {
        type: "array",
        required: true,
        minItems: 1,
        maxItems: 5,
        description:
          "1-5 input image URLs; reference each in the prompt as @image1 ... @image5",
        items: { type: "string" },
      },
      nsfw_checker: {
        type: "boolean",
        description:
          "Enable content filtering (default false; false returns raw model output)",
      },
    },
  },

  // KIE's current Grok Imagine 1.5 Quick Start keeps video generation on the
  // existing suite slugs rather than a new stable "1.5" model slug.
  "grok-imagine/text-to-video": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 5000,
        description: "Video generation prompt (max 5000 chars)",
      },
      aspect_ratio: {
        type: "string",
        enum: ["2:3", "3:2", "1:1", "16:9", "9:16"],
        description: "Output aspect ratio (default 2:3)",
      },
      mode: {
        type: "string",
        enum: ["fun", "normal", "spicy"],
        description: "Generation mode (default normal)",
      },
      duration: {
        type: "integer",
        acceptedTypes: ["integer", "string"],
        minimum: 6,
        maximum: 30,
        default: 6,
        description:
          "Duration in whole seconds (6-30, default 6); accepts an integer or a canonical decimal string matching ^(?:[6-9]|[12][0-9]|30)$ and preserves the supplied representation",
      },
      resolution: {
        type: "string",
        enum: ["480p", "720p", "1080p"],
        description: "Output resolution (default 480p)",
      },
      nsfw_checker: {
        type: "boolean",
        description:
          "Enable content filtering (default false; false returns raw model output)",
      },
    },
  },

  "grok-imagine/image-to-video": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        maxLength: 4096,
        description: "Video generation prompt (max 4096 chars)",
      },
      image_urls: {
        type: "array",
        minItems: 1,
        maxItems: 7,
        description:
          "External JPEG/PNG/WEBP image URLs (max 7, 10MB each; max 1 at 1080p); mutually exclusive with task_id",
        items: { type: "string" },
      },
      task_id: {
        type: "string",
        description:
          "Grok-generated image task ID; use with index and without image_urls",
      },
      index: {
        type: "integer",
        minimum: 0,
        maximum: 5,
        default: 0,
        description: "Image index (0-5, default 0)",
      },
      mode: {
        type: "string",
        enum: ["fun", "normal", "spicy"],
        description:
          "Generation mode (default normal; spicy requires task_id and is unavailable with external image_urls)",
      },
      duration: {
        type: "integer",
        acceptedTypes: ["integer", "string"],
        minimum: 6,
        maximum: 30,
        default: 6,
        description:
          "Duration in whole seconds (6-30, default 6); accepts an integer or a canonical decimal string matching ^(?:[6-9]|[12][0-9]|30)$ and preserves the supplied representation",
      },
      resolution: {
        type: "string",
        enum: ["480p", "720p", "1080p"],
        description: "Output resolution (default 480p)",
      },
      aspect_ratio: {
        type: "string",
        enum: ["2:3", "3:2", "1:1", "16:9", "9:16"],
        description: "Output aspect ratio (default 16:9)",
      },
      nsfw_checker: {
        type: "boolean",
        description:
          "Enable content filtering (default false; false returns raw model output)",
      },
    },
  },

  // KIE's Grok Imagine Video 1.5 preview slug. Prefer
  // grok-imagine/image-to-video for the current Quick Start; only this slug
  // takes the frame controls (first and last frame, loop, keyframes).
  "grok-imagine-video-1-5-preview": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        maxLength: 4096,
        description: "Video generation prompt (max 4096 chars)",
      },
      image_urls: {
        type: "array",
        required: true,
        minItems: 1,
        description:
          "Input image URLs (jpeg/png/webp, max 20MB each; max 1 at 1080p)",
        items: { type: "string" },
      },
      aspect_ratio: {
        type: "string",
        enum: ["auto", "1:1", "16:9", "9:16", "4:3", "3:4", "3:2", "2:3"],
        description:
          "Output aspect ratio (default auto; follows image size if unset)",
      },
      resolution: {
        type: "string",
        enum: ["480p", "720p", "1080p"],
        description: "Output resolution (default 480p)",
      },
      duration: {
        type: "integer",
        minimum: 1,
        maximum: 15,
        default: 8,
        description: "Duration in seconds (1-15, default 8)",
      },
      first_frame_url: {
        type: "string",
        description: "First-frame image URL; can be sent with image_urls",
      },
      last_frame_url: {
        type: "string",
        description: "Last-frame image URL",
      },
      loop_url: {
        type: "string",
        description:
          "One image URL used as both the first and the last frame; cannot be combined with a different first_frame_url or last_frame_url",
      },
      keyframes: {
        type: "array",
        maxItems: 4,
        description:
          "Up to 4 mid-video keyframes, each an image url pinned at timestamp_s seconds",
        items: {
          type: "object",
          properties: {
            url: {
              type: "string",
              required: true,
              description: "Keyframe image URL",
            },
            timestamp_s: {
              type: "number",
              required: true,
              exclusiveMinimum: 0,
              description:
                "Seconds into the video, greater than 0 and less than duration; keyframes at least 1/3 s apart",
            },
          },
        },
      },
      enable_audio: {
        type: "boolean",
        default: true,
        description:
          "Generate an audio track (default true; false returns a video without one)",
      },
      nsfw_checker: {
        type: "boolean",
        description:
          "Enable content filtering (default false; false returns raw model output)",
      },
    },
  },

  "grok-imagine/extend": {
    type: "video",
    fields: {
      task_id: {
        type: "string",
        required: true,
        maxLength: 100,
        description: "Video task ID to extend (max 100 chars)",
      },
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 5000,
        description: "Extension prompt",
      },
      extend_at: {
        type: "number",
        required: true,
        minimum: 0,
        description:
          "Required extension position (number >= 0, including fractions); preserved without coercion or a client default",
      },
      extend_times: {
        type: "string",
        required: true,
        enum: ["6", "10"],
        description:
          'Required extension duration as the exact string "6" or "10"; numbers are rejected and values are preserved without coercion',
      },
    },
  },

  "grok-imagine/upscale": {
    type: "video",
    fields: {
      task_id: {
        type: "string",
        required: true,
        maxLength: 100,
        description: "Video task ID to upscale (max 100 chars)",
      },
      resolution: {
        type: "string",
        enum: ["720p", "1080p"],
        description:
          "Target resolution (default 720p); KIE prices the source-to-target pair: 480p to 720p, 480p to 1080p, 720p to 1080p",
      },
    },
  },

  // https://docs.kie.ai/market/grok-imagine-image-2-0/text-to-image
  "grok-imagine-image-2-0/text-to-image": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        description: "Image generation prompt (minimum 1 character)",
      },
      aspect_ratio: {
        type: "string",
        required: true,
        enum: ["1:1", "2:3", "3:2", "16:9", "9:16"],
        description: "Required output aspect ratio; no upstream default",
      },
    },
  },

  // https://docs.kie.ai/market/grok-imagine-image-2-0/segment-map
  "grok-imagine-image-2-0/segment-map": {
    type: "image",
    fields: {
      task_id: {
        type: "string",
        minLength: 1,
        description:
          "Existing grok-imagine-image-2-0/text-to-image task ID; exactly one of task_id or image_url. Results arrive as named mask layers in segments[] with maskUrl, name, and index",
      },
      image_url: {
        type: "string",
        description:
          "Public http(s) URL of the image to segment; exactly one of task_id or image_url",
      },
    },
  },

  // https://docs.kie.ai/market/grok-imagine-image-2-0/image-to-image
  "grok-imagine-image-2-0/image-edit": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 8000,
        description: "Image editing prompt (1-8000 characters)",
      },
      aspect_ratio: {
        type: "string",
        required: true,
        enum: ["1:1", "2:3", "3:2", "16:9", "9:16", "auto"],
        description: "Required output aspect ratio; no upstream default",
      },
      image_urls: {
        type: "array",
        required: true,
        minItems: 1,
        maxItems: 5,
        items: { type: "string" },
        description:
          "1-5 reference image URLs to edit; for the task_id and mask_indexs form use grok-imagine-image-2-0/segment-edit",
      },
    },
  },

  // Kie's slug and id disagree here: the page below is titled "Grok Imagine
  // Image 2.0 Segment Edit" and documents this id; .../segment-edit is a 404.
  // https://docs.kie.ai/market/grok-imagine-image-2-0/image-edit
  "grok-imagine-image-2-0/segment-edit": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        description: "Segment editing prompt (minimum 1 character)",
      },
      task_id: {
        type: "string",
        required: true,
        minLength: 1,
        description:
          "Source task ID from grok-imagine-image-2-0/text-to-image, or from grok-imagine-image-2-0/segment-map given an image_url (minimum 1 character)",
      },
      mask_indexs: {
        type: "array",
        minItems: 1,
        items: { type: "integer", minimum: 0 },
        description:
          "Optional segment selection with at least 1 item; each entry is a segment's index from the segment-map result, counted from 0 (upstream spelling preserved)",
      },
    },
  },

  "nano-banana-pro": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        description: "Image generation prompt",
      },
      image_input: {
        type: "array",
        description: "Reference images",
        items: { type: "string" },
      },
      aspect_ratio: {
        type: "string",
        enum: [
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
          "auto",
        ],
        description: "Output aspect ratio",
      },
      resolution: {
        type: "string",
        enum: ["1K", "2K", "4K"],
        description: "Output resolution",
      },
      output_format: {
        type: "string",
        enum: ["png", "jpg"],
        description: "Image format",
      },
    },
  },

  "bytedance/seedance-2-fast": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        description: "Video generation prompt (3-2500 chars)",
      },
      first_frame_url: {
        type: "string",
        description: "First frame image URL or asset://{assetId}",
      },
      last_frame_url: {
        type: "string",
        description: "Last frame image URL or asset://{assetId}",
      },
      reference_image_urls: {
        type: "array",
        description:
          "Reference image URLs or asset:// refs (max 9 total with first+last frames)",
        items: { type: "string" },
      },
      reference_video_urls: {
        type: "array",
        description: "Reference video URLs (max 3, total duration <= 15s)",
        items: { type: "string" },
      },
      reference_audio_urls: {
        type: "array",
        description: "Reference audio URLs (max 3, total duration <= 15s)",
        items: { type: "string" },
      },
      return_last_frame: {
        type: "boolean",
        description:
          "Return the last frame of the video as an image (default false)",
      },
      generate_audio: {
        type: "boolean",
        description: "Generate accompanying audio (default true, higher cost)",
      },
      resolution: {
        type: "string",
        enum: ["480p", "720p"],
        description: "Output resolution (default 720p)",
      },
      aspect_ratio: {
        type: "string",
        enum: ["1:1", "4:3", "3:4", "16:9", "9:16", "21:9", "adaptive"],
        description: "Output aspect ratio (default 16:9)",
      },
      duration: {
        type: "number",
        description: "Duration in seconds, 4-15 (default 8)",
      },
      web_search: {
        type: "boolean",
        required: true,
        description: "Use online search",
      },
      nsfw_checker: {
        type: "boolean",
        description: "Content safety filter (default false)",
      },
    },
  },

  "bytedance/seedance-2": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        description: "Video generation prompt (3-20000 chars)",
      },
      first_frame_url: {
        type: "string",
        description: "First frame image URL or asset://{assetId}",
      },
      last_frame_url: {
        type: "string",
        description: "Last frame image URL or asset://{assetId}",
      },
      reference_image_urls: {
        type: "array",
        description:
          "Reference image URLs or asset:// refs (max 9 total with first+last frames)",
        items: { type: "string" },
      },
      reference_video_urls: {
        type: "array",
        description: "Reference video URLs (max 3, total duration <= 15s)",
        items: { type: "string" },
      },
      reference_audio_urls: {
        type: "array",
        description: "Reference audio URLs (max 3, total duration <= 15s)",
        items: { type: "string" },
      },
      return_last_frame: {
        type: "boolean",
        description:
          "Return the last frame of the video as an image (default false)",
      },
      generate_audio: {
        type: "boolean",
        description: "Generate accompanying audio (default true, higher cost)",
      },
      resolution: {
        type: "string",
        enum: ["480p", "720p", "1080p", "4k"],
        description: "Output resolution (default 720p)",
      },
      aspect_ratio: {
        type: "string",
        enum: ["1:1", "4:3", "3:4", "16:9", "9:16", "21:9", "adaptive"],
        description: "Output aspect ratio (default 16:9)",
      },
      duration: {
        type: "number",
        description: "Duration in seconds, 4-15 (default 5)",
      },
      web_search: {
        type: "boolean",
        required: true,
        description: "Use online search",
      },
      nsfw_checker: {
        type: "boolean",
        description: "Content safety filter (default false)",
      },
    },
  },

  "bytedance/seedance-2-5": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        maxLength: 30000,
        description: "Optional video generation prompt (max 30000 chars)",
      },
      first_frame_url: {
        type: "string",
        description:
          "First frame image URL or non-empty asset://{assetId} reference; requires adaptive aspect_ratio and is mutually exclusive with populated reference_*_urls",
      },
      last_frame_url: {
        type: "string",
        description:
          "Last frame image URL or non-empty asset://{assetId} reference; requires first_frame_url and adaptive aspect_ratio and is mutually exclusive with populated reference_*_urls",
      },
      reference_image_urls: {
        type: "array",
        maxItems: 30,
        description:
          "Up to 30 image URLs or asset:// refs; JPEG/PNG/WebP/BMP/TIFF/GIF, each under 30 MB with dimensions 300-6000 px and aspect ratio (0.4, 2.5)",
        items: { type: "string" },
      },
      reference_video_urls: {
        type: "array",
        maxItems: 10,
        description:
          "Up to 10 video URLs or asset:// refs; MP4/MOV, 480p/720p, 2-30 seconds, 24-60 FPS, 300-6000 px dimensions, 409600-927408 pixels, under 200 MB each and 30 seconds total",
        items: { type: "string" },
      },
      reference_audio_urls: {
        type: "array",
        maxItems: 10,
        description:
          "Up to 10 audio URLs or asset:// refs; WAV/MP3, 2-30 seconds and under 15 MB each",
        items: { type: "string" },
      },
      omni_reference_task_type: {
        type: "string",
        enum: ["auto", "reference", "edit", "extend"],
        description:
          "Reference task type, only with reference_*_urls (omitted: detected automatically); edit and extend need reference_video_urls and adaptive aspect_ratio, and edit needs duration -1",
      },
      return_last_frame: {
        type: "boolean",
        default: false,
        description:
          "Return the last generated frame as an image (default false)",
      },
      generate_audio: {
        type: "boolean",
        default: false,
        description:
          "Generate accompanying audio (default false; KIE applies true when the field is omitted)",
      },
      resolution: {
        type: "string",
        enum: ["480p", "720p", "1080p", "4k"],
        default: "720p",
        description:
          "Output resolution (default 720p); 4k is 3840x2160 at 16:9, H.265 (HEVC) 10-bit",
      },
      aspect_ratio: {
        type: "string",
        enum: ["1:1", "4:3", "3:4", "16:9", "9:16", "21:9", "adaptive"],
        default: "adaptive",
        description:
          "Output aspect ratio (default adaptive); first_frame_url or last_frame_url requires adaptive",
      },
      duration: {
        type: "integer",
        enum: [
          -1, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21,
          22, 23, 24, 25, 26, 27, 28, 29, 30,
        ],
        default: 5,
        description:
          "Duration in seconds; -1 selects automatic length, otherwise 4-30 (default 5)",
      },
      output_format: {
        type: "string",
        enum: ["mp4", "mov"],
        default: "mp4",
        description: "Output video format (default mp4)",
      },
      draft: {
        type: "boolean",
        default: false,
        description:
          "Generate a 480p preview draft; task ID is valid for 7 days",
      },
      web_search: {
        type: "boolean",
        description: "Enable web search for generation",
      },
      nsfw_checker: {
        type: "boolean",
        default: false,
        description: "Content safety filter (default false)",
      },
    },
  },

  "bytedance/seedance-2-5-draft": {
    type: "video",
    fields: {
      draft_task_id: {
        type: "string",
        required: true,
        minLength: 1,
        description:
          "Seedance 2.5 draft task ID, valid for 7 days from creation",
      },
      resolution: {
        type: "string",
        required: true,
        enum: ["1080p"],
        description: "Output video resolution",
      },
      output_format: {
        type: "string",
        enum: ["mp4", "mov"],
        description: "Output video format",
      },
      return_last_frame: {
        type: "boolean",
        default: false,
        description: "Return the last frame as a JPEG",
      },
      nsfw_checker: {
        type: "boolean",
        default: false,
        description: "Content safety filter",
      },
    },
  },

  "bytedance/seedance-2-5-flash": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        maxLength: 20480,
        description:
          "Video generation prompt (max 20480 chars); required for text-to-video",
      },
      first_frame_url: {
        type: "string",
        description:
          "First frame image URL or non-empty asset://{assetId} reference; requires adaptive aspect_ratio and is mutually exclusive with populated reference_*_urls",
      },
      last_frame_url: {
        type: "string",
        description:
          "Last frame image URL or non-empty asset://{assetId} reference; requires first_frame_url and adaptive aspect_ratio and is mutually exclusive with populated reference_*_urls",
      },
      reference_image_urls: {
        type: "array",
        maxItems: 10,
        description:
          "Up to 10 image URLs or asset:// refs; JPEG/PNG/WebP, each under 30 MB with dimensions 300-6000 px and aspect ratio (0.4, 2.5)",
        items: { type: "string" },
      },
      reference_video_urls: {
        type: "array",
        maxItems: 5,
        description:
          "Up to 5 video URLs or asset:// refs; MP4/MOV, 480p/720p, 2-30 seconds, 24-60 FPS, 300-6000 px dimensions, 409600-927408 pixels, under 200 MB each and 30 seconds total",
        items: { type: "string" },
      },
      reference_audio_urls: {
        type: "array",
        maxItems: 5,
        description:
          "Up to 5 audio URLs or asset:// refs; WAV/MP3, 2-30 seconds and under 15 MB each, 30 seconds total; audio-only references need a prompt",
        items: { type: "string" },
      },
      omni_reference_task_type: {
        type: "string",
        enum: ["auto", "reference", "edit", "extend"],
        description:
          "Reference task type, only with reference_*_urls (omitted: detected automatically); edit and extend need reference_video_urls and adaptive aspect_ratio, and edit needs duration -1",
      },
      return_last_frame: {
        type: "boolean",
        default: false,
        description:
          "Return the last generated frame as an image (default false)",
      },
      generate_audio: {
        type: "boolean",
        default: false,
        description:
          "Generate accompanying audio (default false; KIE applies true when the field is omitted)",
      },
      resolution: {
        type: "string",
        enum: ["480p", "720p"],
        default: "720p",
        description: "Output resolution (default 720p)",
      },
      aspect_ratio: {
        type: "string",
        enum: ["1:1", "4:3", "3:4", "16:9", "9:16", "21:9", "adaptive"],
        default: "adaptive",
        description:
          "Output aspect ratio (default adaptive); first_frame_url or last_frame_url requires adaptive",
      },
      duration: {
        type: "integer",
        enum: [
          -1, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21,
          22, 23, 24, 25, 26, 27, 28, 29, 30,
        ],
        description:
          "Duration in seconds: 4-30, or -1 for automatic length; omitted, the model chooses and KIE bills the generated length",
      },
      output_format: {
        type: "string",
        enum: ["mp4", "mov"],
        default: "mp4",
        description: "Output video format (default mp4)",
      },
      web_search: {
        type: "boolean",
        description: "Enable web search for generation",
      },
      nsfw_checker: {
        type: "boolean",
        default: false,
        description: "Content safety filter (default false)",
      },
    },
  },

  "bytedance/seedance-2-6": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        maxLength: 20480,
        description:
          "Video generation prompt (max 20480 chars); required for text-to-video",
      },
      first_frame_url: {
        type: "string",
        description:
          "First frame image URL or non-empty asset://{assetId} reference; mutually exclusive with populated reference_*_urls",
      },
      last_frame_url: {
        type: "string",
        description:
          "Last frame image URL or non-empty asset://{assetId} reference; requires first_frame_url and is mutually exclusive with populated reference_*_urls",
      },
      reference_image_urls: {
        type: "array",
        maxItems: 30,
        description:
          "Up to 30 image URLs or asset:// refs; JPEG/PNG/WebP, each under 30 MB with dimensions 300-6000 px and aspect ratio (0.4, 2.5)",
        items: { type: "string" },
      },
      reference_video_urls: {
        type: "array",
        maxItems: 10,
        description:
          "Up to 10 video URLs or asset:// refs; MP4/MOV/MKV, 2-30 seconds, 24-60 FPS, up to 200 MB each and 30 seconds total",
        items: { type: "string" },
      },
      reference_audio_urls: {
        type: "array",
        maxItems: 10,
        description:
          "Up to 10 audio URLs or asset:// refs; WAV/MP3/AAC/OGG, 2-30 seconds and up to 15 MB each, 30 seconds total; audio-only references need a prompt",
        items: { type: "string" },
      },
      omni_reference_task_type: {
        type: "string",
        enum: ["auto", "reference", "edit", "extend"],
        description:
          "Reference task type, only with reference_*_urls (omitted: detected automatically); edit and extend need reference_video_urls and adaptive aspect_ratio, and edit needs duration -1",
      },
      return_last_frame: {
        type: "boolean",
        default: false,
        description:
          "Return the last generated frame as an image (default false)",
      },
      generate_audio: {
        type: "boolean",
        default: false,
        description:
          "Generate accompanying audio (default false; KIE applies true when the field is omitted)",
      },
      resolution: {
        type: "string",
        enum: ["720p", "1080p", "4k"],
        default: "720p",
        description:
          "Output resolution (default 720p); 1080p and 4k are H.265 (HEVC) 10-bit",
      },
      aspect_ratio: {
        type: "string",
        enum: ["1:1", "4:3", "3:4", "16:9", "9:16", "21:9", "adaptive"],
        default: "adaptive",
        description: "Output aspect ratio (default adaptive)",
      },
      duration: {
        type: "integer",
        enum: [
          -1, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21,
          22, 23, 24, 25, 26, 27, 28, 29, 30,
        ],
        default: 5,
        description:
          "Duration in seconds: 4-30 (default 5), or -1 for automatic length, billed at the generated length",
      },
      output_format: {
        type: "string",
        enum: ["mp4", "mov"],
        default: "mp4",
        description: "Output video format (default mp4)",
      },
      web_search: {
        type: "boolean",
        description: "Enable web search for generation",
      },
      nsfw_checker: {
        type: "boolean",
        default: false,
        description: "Content safety filter (default false)",
      },
    },
  },

  "bytedance/seedance-2-6-flash": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        maxLength: 20480,
        description:
          "Video generation prompt (max 20480 chars); required for text-to-video",
      },
      first_frame_url: {
        type: "string",
        description:
          "First frame image URL or non-empty asset://{assetId} reference; mutually exclusive with populated reference_*_urls",
      },
      last_frame_url: {
        type: "string",
        description:
          "Last frame image URL or non-empty asset://{assetId} reference; requires first_frame_url and is mutually exclusive with populated reference_*_urls",
      },
      reference_image_urls: {
        type: "array",
        maxItems: 10,
        description:
          "Up to 10 image URLs or asset:// refs; JPEG/PNG/WebP, each under 30 MB with dimensions 300-6000 px and aspect ratio (0.4, 2.5)",
        items: { type: "string" },
      },
      reference_video_urls: {
        type: "array",
        maxItems: 5,
        description:
          "Up to 5 video URLs or asset:// refs; MP4/MOV/MKV, 2-30 seconds, 24-60 FPS, up to 200 MB each and 30 seconds total",
        items: { type: "string" },
      },
      reference_audio_urls: {
        type: "array",
        maxItems: 5,
        description:
          "Up to 5 audio URLs or asset:// refs; WAV/MP3/AAC/OGG, 2-30 seconds and up to 15 MB each, 30 seconds total; audio-only references need a prompt",
        items: { type: "string" },
      },
      omni_reference_task_type: {
        type: "string",
        enum: ["auto", "reference", "edit", "extend"],
        description:
          "Reference task type, only with reference_*_urls (omitted: detected automatically); edit and extend need reference_video_urls and adaptive aspect_ratio, and edit needs duration -1",
      },
      return_last_frame: {
        type: "boolean",
        default: false,
        description:
          "Return the last generated frame as an image (default false)",
      },
      generate_audio: {
        type: "boolean",
        default: false,
        description:
          "Generate accompanying audio (default false; KIE applies true when the field is omitted)",
      },
      resolution: {
        type: "string",
        enum: ["720p", "1080p"],
        default: "720p",
        description:
          "Output resolution (default 720p); 1080p is H.265 (HEVC) 10-bit",
      },
      aspect_ratio: {
        type: "string",
        enum: ["1:1", "4:3", "3:4", "16:9", "9:16", "21:9", "adaptive"],
        default: "adaptive",
        description: "Output aspect ratio (default adaptive)",
      },
      duration: {
        type: "integer",
        enum: [
          -1, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21,
          22, 23, 24, 25, 26, 27, 28, 29, 30,
        ],
        default: 5,
        description:
          "Duration in seconds: 4-30 (default 5), or -1 for automatic length, billed at the generated length",
      },
      output_format: {
        type: "string",
        enum: ["mp4", "mov"],
        default: "mp4",
        description: "Output video format (default mp4)",
      },
      web_search: {
        type: "boolean",
        description: "Enable web search for generation",
      },
      nsfw_checker: {
        type: "boolean",
        default: false,
        description: "Content safety filter (default false)",
      },
    },
  },

  "bytedance/seedance-2-mini": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        maxLength: 20000,
        description: "Text prompt or description for the generated video",
      },
      first_frame_url: {
        type: "string",
        description:
          "First frame image URL or asset://{assetId}; cannot be combined with reference_*_urls",
      },
      last_frame_url: {
        type: "string",
        description:
          "Last frame image URL or asset://{assetId}, for the first-and-last-frames scenario; cannot be combined with reference_*_urls",
      },
      reference_image_urls: {
        type: "array",
        default: [],
        description:
          "Reference image URLs (JPEG, PNG, WEBP, JPG, or GIF; max 30 MB each)",
        items: { type: "string" },
      },
      reference_video_urls: {
        type: "array",
        maxItems: 3,
        default: [],
        description:
          "Reference video URLs (MP4, MOV, or MKV; up to 3 videos, 15 seconds total)",
        items: { type: "string" },
      },
      reference_audio_urls: {
        type: "array",
        maxItems: 3,
        default: [],
        description:
          "Reference audio URLs (MP3 or WAV; up to 3 clips, 15 seconds total)",
        items: { type: "string" },
      },
      generate_audio: {
        type: "boolean",
        default: true,
        description: "Generate accompanying audio (default true)",
      },
      resolution: {
        type: "string",
        enum: ["480p", "720p"],
        default: "720p",
        description: "Output resolution (default 720p)",
      },
      aspect_ratio: {
        type: "string",
        enum: ["16:9", "4:3", "1:1", "3:4", "9:16", "21:9", "adaptive"],
        default: "16:9",
        description: "Output aspect ratio (default 16:9)",
      },
      duration: {
        type: "integer",
        enum: [-1, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
        default: 5,
        description:
          "Duration in seconds: 4-15, or -1 for automatic length (default 5); with -1, KIE bills the generated length",
      },
      web_search: {
        type: "boolean",
        default: false,
        description: "Use online search (default false)",
      },
      nsfw_checker: {
        type: "boolean",
        default: true,
        description: "Content safety filter (default true)",
      },
    },
  },

  "nano-banana-2": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        maxLength: 20000,
        description: "Image generation prompt (max 20000 chars)",
      },
      image_input: {
        type: "array",
        maxItems: 14,
        description: "Reference image URLs (max 14)",
        items: { type: "string" },
      },
      aspect_ratio: {
        type: "string",
        enum: [
          "1:1",
          "1:4",
          "1:8",
          "2:3",
          "3:2",
          "3:4",
          "4:1",
          "4:3",
          "4:5",
          "5:4",
          "8:1",
          "9:16",
          "16:9",
          "21:9",
          "auto",
        ],
        default: "auto",
        description: "Output aspect ratio (default auto)",
      },
      resolution: {
        type: "string",
        enum: ["1K", "2K", "4K"],
        default: "1K",
        description: "Output resolution (default 1K)",
      },
      output_format: {
        type: "string",
        enum: ["png", "jpg"],
        default: "jpg",
        description: "Image format (default jpg)",
      },
    },
  },

  // https://docs.kie.ai/market/google/nanobanana-2-1
  "nano-banana-2-1": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        maxLength: 20000,
        description: "Image generation prompt (max 20000 chars)",
      },
      image_input: {
        type: "array",
        maxItems: 10,
        description: "Reference image URLs (max 10)",
        items: { type: "string" },
      },
      aspect_ratio: {
        type: "string",
        enum: [
          "1:1",
          "1:4",
          "1:8",
          "2:3",
          "3:2",
          "3:4",
          "4:1",
          "4:3",
          "4:5",
          "5:4",
          "8:1",
          "9:16",
          "16:9",
          "21:9",
          "auto",
        ],
        default: "auto",
        description: "Output aspect ratio (default auto)",
      },
      resolution: {
        type: "string",
        enum: ["1K", "2K", "4K"],
        default: "1K",
        description: "Output resolution (default 1K)",
      },
      output_format: {
        type: "string",
        enum: ["png", "jpg"],
        default: "jpg",
        description: "Image format (default jpg)",
      },
    },
  },

  // https://docs.kie.ai/market/google/nano-banana-3
  "nano-banana-3": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        maxLength: 20000,
        description: "Image generation or edit prompt (max 20000 chars)",
      },
      image_input: {
        type: "array",
        maxItems: 14,
        description:
          "Reference image URLs (max 14: up to 10 object and 4 character images; max 13 when mask_url is set, with the first image edited and the rest as references; JPEG, PNG or WEBP, 50 MB each; only PNG or JPEG when background is transparent or opaque; can be combined with video_url). Omit for text-to-image",
        items: { type: "string" },
      },
      aspect_ratio: {
        type: "string",
        enum: [
          "1:1",
          "2:3",
          "3:2",
          "1:4",
          "4:1",
          "3:4",
          "4:3",
          "4:5",
          "5:4",
          "1:8",
          "8:1",
          "9:16",
          "16:9",
          "21:9",
          "auto",
        ],
        default: "auto",
        description:
          "Output aspect ratio (default auto: the input image's ratio, else 1:1; must be auto when mask_url is set)",
      },
      resolution: {
        type: "string",
        enum: ["1K", "2K", "4K", "8K"],
        default: "1K",
        description: "Output resolution tier by pixel area (default 1K)",
      },
      background: {
        type: "string",
        enum: ["auto", "transparent", "opaque"],
        default: "auto",
        description:
          "Output background (default auto); transparent returns a PNG with an alpha channel (or WebP when output_format is webp). transparent and opaque cannot be used with mask_url",
      },
      video_url: {
        type: "string",
        description:
          "Optional http(s) URL of a reference video: a public YouTube link (youtube.com or youtu.be) or an MP4, MOV or WebM file (max 100 MB, 10 minutes, must carry duration metadata). Can be combined with image_input; cannot be combined with mask_url",
      },
      mask_url: {
        type: "string",
        description:
          "Optional http(s) URL of a PNG mask image (max 50 MB, same dimensions as the first image_input image; white = editable, black = keep). Requires image_input (max 13 images), aspect_ratio auto, background auto, and no video_url",
      },
      output_format: {
        type: "string",
        enum: ["auto", "png", "jpeg", "jpg", "webp"],
        default: "auto",
        description:
          "Output file format (default auto: usually a JPEG, or a PNG when background is transparent); with a transparent background use png or webp (jpg and jpeg both return a JPEG)",
      },
    },
  },

  // https://docs.kie.ai/market/google/nano-banana-3-layer-decomposition
  "nano-banana-3-layer-decomposition": {
    type: "image",
    fields: {
      image_url: {
        type: "string",
        required: true,
        description:
          "URL of the image to split into layers: exactly one publicly accessible PNG or JPEG, at most 50 MB",
      },
      prompt: {
        type: "string",
        maxLength: 2000,
        description:
          "Optional: which elements to put on separate layers (max 2000 chars). Without a prompt each visual element gets its own layer",
      },
      resolution: {
        type: "string",
        enum: ["1K", "2K", "4K", "8K"],
        default: "1K",
        description:
          "Resolution tier of each output layer by pixel area (default 1K). Every returned image, the background included, bills at this tier",
      },
      aspect_ratio: {
        type: "string",
        enum: [
          "1:1",
          "2:3",
          "3:2",
          "1:4",
          "4:1",
          "3:4",
          "4:3",
          "4:5",
          "5:4",
          "1:8",
          "8:1",
          "9:16",
          "16:9",
          "21:9",
          "auto",
        ],
        default: "auto",
        description:
          "Aspect ratio of each output layer (default auto: usually follows the source image)",
      },
      num_layers: {
        type: "integer",
        acceptedTypes: ["integer", "string"],
        minimum: 3,
        maximum: 6,
        default: "auto",
        description:
          'Total layers including the background: integer 3-6 or "auto" (default auto: the model decides). Billing follows the layers actually returned; when layer_prompts is also set, must be "auto" or equal to layer_prompts.length',
      },
      layer_prompts: {
        type: "array",
        minItems: 3,
        maxItems: 6,
        items: {
          type: "string",
          minLength: 1,
          maxLength: 500,
        },
        description:
          "Descriptions of the layers to separate (3-6 non-blank items, 1-500 chars each; first = background layer, rest = element layers in order). When num_layers is also set, num_layers must be auto or equal to the item count",
      },
    },
  },

  // https://docs.kie.ai/market/google/nano-banana-3-upscale
  "nano-banana-3-upscale": {
    type: "image",
    fields: {
      image_url: {
        type: "string",
        required: true,
        description:
          "URL of the image to upscale: exactly one publicly accessible PNG or JPEG, at most 50 MB, each side 16-16384 px, at most 8192x8192 pixels in total, aspect ratio between 1:8 and 8:1",
      },
      resolution: {
        type: "string",
        enum: ["2K", "4K", "8K"],
        default: "2K",
        description:
          "Target resolution of the upscaled image (default 2K); billed by this tier. 8K works best with a source at 2K or above",
      },
      output_format: {
        type: "string",
        enum: ["auto", "jpeg", "png", "webp"],
        default: "auto",
        description:
          "File format of the upscaled image (default auto, which returns a JPEG)",
      },
    },
  },

  // https://docs.kie.ai/market/google/nano-banana-3-segment
  "nano-banana-3-segment": {
    type: "image",
    fields: {
      image_url: {
        type: "string",
        required: true,
        description:
          "Public http(s) URL of the source image: exactly one PNG or JPEG, at most 50 MB",
      },
      objects: {
        type: "array",
        minItems: 1,
        maxItems: 6,
        items: {
          type: "string",
          minLength: 1,
          maxLength: 200,
        },
        description:
          "Objects to cut out (1-6 non-blank strings, 1-200 chars each; one transparent PNG returned per item, in order). At least one of objects or marked_image_url is required; when both are set, items describe the marked objects",
      },
      marked_image_url: {
        type: "string",
        description:
          "Public http(s) URL of a marked copy of image_url (PNG or JPEG, max 50 MB, same dimensions) with the target object marked by a red box or circle. At least one of objects or marked_image_url is required; when used alone, one image of the marked object is returned",
      },
      placement: {
        type: "string",
        enum: ["original", "centered"],
        default: "original",
        description:
          "How each cutout is placed in its output (default original: same aspect ratio as the source image with the object at its original position and everything else transparent; centered: centered, tightly cropped, and redrawn as a cleaner version)",
      },
      resolution: {
        type: "string",
        enum: ["1K", "2K", "4K", "8K"],
        default: "1K",
        description:
          "Resolution tier of each output image by pixel area (default 1K). Every returned image bills at this tier",
      },
      prompt: {
        type: "string",
        maxLength: 500,
        description:
          "Optional additional instructions for the cutout (max 500 chars)",
      },
    },
  },

  // https://docs.kie.ai/market/seedream/seedream (model id bytedance/seedream)
  "bytedance/seedream": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 3,
        maxLength: 5000,
        description: "Image generation prompt (3-5000 chars)",
      },
      image_size: {
        type: "string",
        enum: [
          "square",
          "square_hd",
          "portrait_4_3",
          "portrait_16_9",
          "landscape_4_3",
          "landscape_16_9",
        ],
        default: "square_hd",
        description: "Output image size (default square_hd)",
      },
      guidance_scale: {
        type: "number",
        minimum: 1,
        maximum: 10,
        default: 2.5,
        description: "Prompt adherence strength 1-10 (default 2.5)",
      },
      seed: {
        type: "integer",
        description: "Random seed for generation",
      },
    },
  },

  // https://docs.kie.ai/market/seedream/seedream-v4-edit
  "bytedance/seedream-v4-edit": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 3,
        maxLength: 5000,
        description: "Image edit prompt (3-5000 chars)",
      },
      image_urls: {
        type: "array",
        required: true,
        minItems: 1,
        maxItems: 10,
        description:
          "Input image URLs after upload (1-10; jpeg/png/webp, max 10 MB each)",
        items: { type: "string" },
      },
      image_size: {
        type: "string",
        enum: [
          "square",
          "square_hd",
          "portrait_4_3",
          "portrait_3_2",
          "portrait_16_9",
          "landscape_4_3",
          "landscape_3_2",
          "landscape_16_9",
          "landscape_21_9",
        ],
        default: "square_hd",
        description: "Output image size / aspect (default square_hd)",
      },
      image_resolution: {
        type: "string",
        enum: ["1K", "2K", "4K"],
        default: "1K",
        description: "Pixel scale combined with image_size (default 1K)",
      },
      max_images: {
        type: "integer",
        minimum: 1,
        maximum: 6,
        default: 1,
        description: "Max images per generation run 1-6 (default 1)",
      },
      seed: {
        type: "integer",
        description: "Random seed for generation",
      },
      nsfw_checker: {
        type: "boolean",
        default: false,
        description:
          "When false, content filtering is disabled (documented default false)",
      },
    },
  },

  // https://docs.kie.ai/market/seedream/seedream-v4-text-to-image
  "bytedance/seedream-v4-text-to-image": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 3,
        maxLength: 5000,
        description: "Image generation prompt (3-5000 chars)",
      },
      image_size: {
        type: "string",
        enum: [
          "square",
          "square_hd",
          "portrait_4_3",
          "portrait_3_2",
          "portrait_16_9",
          "landscape_4_3",
          "landscape_3_2",
          "landscape_16_9",
          "landscape_21_9",
        ],
        default: "square_hd",
        description: "Output image size / aspect (default square_hd)",
      },
      image_resolution: {
        type: "string",
        enum: ["1K", "2K", "4K"],
        default: "1K",
        description: "Pixel scale combined with image_size (default 1K)",
      },
      max_images: {
        type: "integer",
        minimum: 1,
        maximum: 6,
        default: 1,
        description: "Max images per generation run 1-6 (default 1)",
      },
      seed: {
        type: "integer",
        description: "Random seed for generation",
      },
      nsfw_checker: {
        type: "boolean",
        default: false,
        description:
          "When false, content filtering is disabled (documented default false)",
      },
    },
  },

  // https://docs.kie.ai/market/bytedance/v1-lite-image-to-video
  "bytedance/v1-lite-image-to-video": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 3,
        maxLength: 10000,
        description: "Video generation prompt (3-10000 chars)",
      },
      image_url: {
        type: "string",
        required: true,
        description: "Source image URL after upload (jpeg/png/webp, max 10 MB)",
      },
      resolution: {
        type: "string",
        enum: ["480p", "720p", "1080p"],
        default: "720p",
        description: "Output resolution (default 720p)",
      },
      duration: {
        type: "string",
        enum: ["5", "10"],
        default: "5",
        description: 'Duration in seconds as numeric string "5" or "10"',
      },
      camera_fixed: {
        type: "boolean",
        description: "Lock camera position when true",
      },
      seed: {
        type: "integer",
        minimum: -1,
        maximum: 2147483647,
        description: "Random seed (-1 for random)",
      },
      enable_safety_checker: {
        type: "boolean",
        description: "Upstream safety checker toggle",
      },
      end_image_url: {
        type: "string",
        description: "Optional end-frame image URL after upload",
      },
      nsfw_checker: {
        type: "boolean",
        default: false,
        description:
          "When false, content filtering is disabled (documented default false)",
      },
    },
  },

  // https://docs.kie.ai/market/bytedance/v1-lite-text-to-video
  "bytedance/v1-lite-text-to-video": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 3,
        maxLength: 10000,
        description: "Video generation prompt (3-10000 chars)",
      },
      aspect_ratio: {
        type: "string",
        enum: ["16:9", "4:3", "1:1", "3:4", "9:16", "9:21"],
        default: "16:9",
        description: "Output aspect ratio (default 16:9; includes 9:21)",
      },
      resolution: {
        type: "string",
        enum: ["480p", "720p", "1080p"],
        default: "720p",
        description: "Output resolution (default 720p)",
      },
      duration: {
        type: "string",
        enum: ["5", "10"],
        default: "5",
        description: 'Duration in seconds as numeric string "5" or "10"',
      },
      camera_fixed: {
        type: "boolean",
        description: "Lock camera position when true",
      },
      seed: {
        type: "integer",
        minimum: -1,
        maximum: 2147483647,
        description: "Random seed (-1 for random)",
      },
      enable_safety_checker: {
        type: "boolean",
        description: "Upstream safety checker toggle",
      },
      nsfw_checker: {
        type: "boolean",
        default: false,
        description:
          "When false, content filtering is disabled (documented default false)",
      },
    },
  },

  // https://docs.kie.ai/market/bytedance/v1-pro-fast-image-to-video
  "bytedance/v1-pro-fast-image-to-video": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 3,
        maxLength: 10000,
        description: "Video generation prompt (3-10000 chars)",
      },
      image_url: {
        type: "string",
        required: true,
        description: "Source image URL after upload (jpeg/png/webp, max 10 MB)",
      },
      resolution: {
        type: "string",
        enum: ["720p", "1080p"],
        default: "720p",
        description: "Output resolution (default 720p; no 480p)",
      },
      duration: {
        type: "string",
        enum: ["5", "10"],
        default: "5",
        description: 'Duration in seconds as numeric string "5" or "10"',
      },
      nsfw_checker: {
        type: "boolean",
        default: false,
        description:
          "When false, content filtering is disabled (documented default false)",
      },
    },
  },

  // https://docs.kie.ai/market/bytedance/v1-pro-image-to-video
  "bytedance/v1-pro-image-to-video": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 3,
        maxLength: 10000,
        description: "Video generation prompt (3-10000 chars)",
      },
      image_url: {
        type: "string",
        required: true,
        description: "Source image URL after upload (jpeg/png/webp, max 10 MB)",
      },
      resolution: {
        type: "string",
        enum: ["480p", "720p", "1080p"],
        default: "720p",
        description: "Output resolution (default 720p)",
      },
      duration: {
        type: "string",
        enum: ["5", "10"],
        default: "5",
        description: 'Duration in seconds as numeric string "5" or "10"',
      },
      camera_fixed: {
        type: "boolean",
        description: "Lock camera position when true",
      },
      seed: {
        type: "integer",
        minimum: -1,
        maximum: 2147483647,
        description: "Random seed (-1 for random)",
      },
      enable_safety_checker: {
        type: "boolean",
        description: "Upstream safety checker toggle",
      },
      nsfw_checker: {
        type: "boolean",
        default: false,
        description:
          "When false, content filtering is disabled (documented default false)",
      },
    },
  },

  // https://docs.kie.ai/market/bytedance/v1-pro-text-to-video
  "bytedance/v1-pro-text-to-video": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 3,
        maxLength: 10000,
        description: "Video generation prompt (3-10000 chars)",
      },
      aspect_ratio: {
        type: "string",
        enum: ["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"],
        default: "16:9",
        description: "Output aspect ratio (default 16:9; includes 21:9)",
      },
      resolution: {
        type: "string",
        enum: ["480p", "720p", "1080p"],
        default: "720p",
        description: "Output resolution (default 720p)",
      },
      duration: {
        type: "string",
        enum: ["5", "10"],
        default: "5",
        description: 'Duration in seconds as numeric string "5" or "10"',
      },
      camera_fixed: {
        type: "boolean",
        description: "Lock camera position when true",
      },
      seed: {
        type: "integer",
        minimum: -1,
        maximum: 2147483647,
        description: "Random seed (-1 for random)",
      },
      enable_safety_checker: {
        type: "boolean",
        description: "Upstream safety checker toggle",
      },
      nsfw_checker: {
        type: "boolean",
        default: false,
        description:
          "When false, content filtering is disabled (documented default false)",
      },
    },
  },

  // https://docs.kie.ai/market/bytedance/seed-audio-1-5-text-to-audio
  // Billing follows the actual output audio length (0.45 credits / $0.00225
  // per second), so there is no duration field to describe.
  "bytedance/seed-audio-1-5-text-to-audio": {
    type: "audio",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 10000,
        description:
          'Text-to-audio prompt (1-10,000 chars). Must include the exact words to be spoken in quotes (e.g. `A narrator says: "Hello."`); prompts with only music or sound effects are rejected',
      },
      reference_audio_urls: {
        type: "array",
        maxItems: 6,
        description:
          "Optional. Up to 6 public http(s) reference voice URLs (MP3 or WAV, 2-30 s and up to 15 MB each, 180 s total). Mutually exclusive with reference_image_url",
        items: {
          type: "string",
          pattern: "^https?://.+",
          description: "Public http(s) URL of a reference MP3 or WAV voice",
        },
      },
      reference_image_url: {
        type: "string",
        pattern: "^https?://.+",
        description:
          "Optional. One public http(s) reference image URL for the scene (JPEG, PNG, WEBP, BMP, TIFF, GIF, HEIC or HEIF; under 10 MB, 300-6000 px per side, aspect ratio 0.4-2.5). Mutually exclusive with reference_audio_urls",
      },
      output_format: {
        type: "string",
        enum: BytedanceSeedAudio15OutputFormatSchema.options,
        default: "mp3",
        description: "Output audio format: mp3 (default) or wav",
      },
    },
  },

  // https://docs.kie.ai/market/google/nano-banana-2-lite
  "nano-banana-2-lite": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        maxLength: 20000,
        description: "Image generation prompt (max 20000 chars)",
      },
      image_urls: {
        type: "array",
        maxItems: 10,
        description:
          "Optional reference image URLs (max 10; omit or [] for text-to-image)",
        items: { type: "string" },
      },
      aspect_ratio: {
        type: "string",
        enum: [
          "1:1",
          "1:4",
          "1:8",
          "2:3",
          "3:2",
          "3:4",
          "4:1",
          "4:3",
          "4:5",
          "5:4",
          "8:1",
          "9:16",
          "16:9",
          "21:9",
          "auto",
        ],
        default: "auto",
        description: "Output aspect ratio (default auto)",
      },
    },
  },

  "gpt-image/1.5-image-to-image": {
    type: "image",
    fields: {
      input_urls: {
        type: "array",
        required: true,
        description: "Input image URLs",
        items: { type: "string" },
      },
      prompt: {
        type: "string",
        required: true,
        description: "Modification prompt",
      },
      aspect_ratio: {
        type: "string",
        enum: ["1:1", "2:3", "3:2"],
        description: "Output aspect ratio",
      },
      quality: {
        type: "string",
        enum: ["medium", "high"],
        description: "Output quality",
      },
    },
  },

  // https://docs.kie.ai/market/gpt-image/1-5-text-to-image
  "gpt-image/1.5-text-to-image": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        description: "Text description of the image to generate",
      },
      aspect_ratio: {
        type: "string",
        required: true,
        enum: ["1:1", "2:3", "3:2"],
        description: "Output aspect ratio (documented default 1:1)",
      },
      quality: {
        type: "string",
        required: true,
        enum: ["medium", "high"],
        description: "Output quality (documented default medium)",
      },
    },
  },

  "gpt-image-2-image-to-image": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        description: "Modification prompt (max 20000 chars)",
      },
      input_urls: {
        type: "array",
        required: true,
        description: "Input image URLs (max 16)",
        items: { type: "string" },
      },
      aspect_ratio: {
        type: "string",
        enum: [
          "auto",
          "1:1",
          "3:2",
          "2:3",
          "4:3",
          "3:4",
          "5:4",
          "4:5",
          "16:9",
          "9:16",
          "2:1",
          "1:2",
          "3:1",
          "1:3",
          "21:9",
          "9:21",
        ],
        description:
          "Output aspect ratio (default auto). 2K does not support 5:4, 4:5, 3:1, 1:3 or 9:21; 4K does not support 3:1, 1:3 or 9:21",
      },
      resolution: {
        type: "string",
        enum: ["1K", "2K", "4K"],
        description:
          "Output resolution. 1:1 cannot upscale to 4K; auto/unset aspect_ratio is 1K only — other combos fail at task creation.",
      },
      background: {
        type: "string",
        enum: ["transparent", "opaque", "auto"],
        description: "Image background; only supported at 1K resolution",
      },
      nsfw_checker: {
        type: "boolean",
        description:
          "Enable content filtering (default false; false returns raw model output)",
      },
    },
  },

  "gpt-image-2-text-to-image": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        description: "Image generation prompt (max 20000 chars)",
      },
      aspect_ratio: {
        type: "string",
        enum: [
          "auto",
          "1:1",
          "3:2",
          "2:3",
          "4:3",
          "3:4",
          "5:4",
          "4:5",
          "9:16",
          "16:9",
          "2:1",
          "1:2",
          "3:1",
          "1:3",
          "21:9",
          "9:21",
        ],
        description:
          "Output aspect ratio (default auto). 2K does not support 5:4, 4:5, 3:1, 1:3 or 9:21; 4K does not support 3:1, 1:3 or 9:21",
      },
      resolution: {
        type: "string",
        enum: ["1K", "2K", "4K"],
        description:
          "Output resolution. 1:1 cannot upscale to 4K; auto/unset aspect_ratio is 1K only — other combos fail at task creation.",
      },
      background: {
        type: "string",
        enum: ["transparent", "opaque", "auto"],
        description: "Image background; only supported at 1K resolution",
      },
      nsfw_checker: {
        type: "boolean",
        description:
          "Enable content filtering (default false; false returns raw model output)",
      },
    },
  },

  "gpt-image-2-5-flare-image-to-image": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 20000,
        description: "Text prompt (max 20000 chars)",
      },
      input_urls: {
        type: "array",
        required: true,
        minItems: 1,
        maxItems: 16,
        items: { type: "string" },
        description: "Input image URLs (1-16)",
      },
      aspect_ratio: {
        type: "string",
        enum: GptImage25AspectRatioSchema.options,
        default: "auto",
        description:
          "Output aspect ratio (default auto). 27:16, 16:27, 9:8 and 8:9 support 1K only.",
      },
      resolution: {
        type: "string",
        enum: GptImage25ResolutionSchema.options,
        default: "1K",
        description:
          "Output resolution 1K/2K/4K; default 1K (observed 2026-09-11). 2K and 4K are unavailable for 27:16, 16:27, 9:8 and 8:9.",
      },
      background: {
        type: "string",
        enum: GptImage25BackgroundSchema.options,
        description:
          "Image background (transparent, opaque, auto); no documented default",
      },
    },
  },

  "gpt-image-2-5-flare-text-to-image": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 20000,
        description: "Text prompt (max 20000 chars)",
      },
      aspect_ratio: {
        type: "string",
        enum: GptImage25AspectRatioSchema.options,
        default: "auto",
        description:
          "Output aspect ratio (default auto). 27:16, 16:27, 9:8 and 8:9 support 1K only.",
      },
      resolution: {
        type: "string",
        enum: GptImage25ResolutionSchema.options,
        default: "1K",
        description:
          "Output resolution 1K/2K/4K; default 1K (observed 2026-09-11). 2K and 4K are unavailable for 27:16, 16:27, 9:8 and 8:9.",
      },
      background: {
        type: "string",
        enum: GptImage25BackgroundSchema.options,
        description:
          "Image background (transparent, opaque, auto); no documented default",
      },
    },
  },

  "gpt-image-2-5-sunburst-image-to-image": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 20000,
        description: "Text prompt (max 20000 chars)",
      },
      input_urls: {
        type: "array",
        required: true,
        minItems: 1,
        maxItems: 16,
        items: { type: "string" },
        description: "Input image URLs (1-16)",
      },
      aspect_ratio: {
        type: "string",
        enum: GptImage25AspectRatioSchema.options,
        default: "auto",
        description:
          "Output aspect ratio (default auto). 27:16, 16:27, 9:8 and 8:9 support 1K only.",
      },
      resolution: {
        type: "string",
        enum: GptImage25ResolutionSchema.options,
        default: "1K",
        description:
          "Output resolution 1K/2K/4K; default 1K (observed 2026-09-11). 2K and 4K are unavailable for 27:16, 16:27, 9:8 and 8:9.",
      },
      background: {
        type: "string",
        enum: GptImage25BackgroundSchema.options,
        description:
          "Image background (transparent, opaque, auto); no documented default",
      },
    },
  },

  "gpt-image-2-5-sunburst-text-to-image": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 20000,
        description: "Text prompt (max 20000 chars)",
      },
      aspect_ratio: {
        type: "string",
        enum: GptImage25AspectRatioSchema.options,
        default: "auto",
        description:
          "Output aspect ratio (default auto). 27:16, 16:27, 9:8 and 8:9 support 1K only.",
      },
      resolution: {
        type: "string",
        enum: GptImage25ResolutionSchema.options,
        default: "1K",
        description:
          "Output resolution 1K/2K/4K; default 1K (observed 2026-09-11). 2K and 4K are unavailable for 27:16, 16:27, 9:8 and 8:9.",
      },
      background: {
        type: "string",
        enum: GptImage25BackgroundSchema.options,
        description:
          "Image background (transparent, opaque, auto); no documented default",
      },
    },
  },

  "gpt-image-2-6/sunburst-text-to-image": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 32000,
        description:
          "Text description of the image to generate (1-32,000 characters). Put any text that should appear in the image in quotes.",
      },
      aspect_ratio: {
        type: "string",
        enum: GptImage26AspectRatioSchema.options,
        default: "auto",
        description:
          "Aspect ratio (default auto). For static images the pixel size comes from aspect_ratio and resolution; GIF frames use size instead.",
      },
      resolution: {
        type: "string",
        enum: GptImage26ResolutionSchema.options,
        default: "1K",
        description:
          "Resolution tier (default 1K). 1:1 and auto render 1024x1024, 2048x2048 or 2880x2880; the docs table lists every ratio. GIF frames use size instead.",
      },
      quality: {
        type: "string",
        enum: GptImage26QualitySchema.options,
        default: "medium",
        description: "Quality (default medium)",
      },
      background: {
        type: "string",
        enum: GptImage26BackgroundSchema.options,
        default: "auto",
        description:
          "Background (default auto). transparent needs output_format png, webp or gif.",
      },
      output_format: {
        type: "string",
        enum: GptImage26OutputFormatSchema.options,
        default: "png",
        description:
          "Output format (default png). gif takes size, frame_count and frame_duration_ms; svg takes the svg object.",
      },
      complexity: {
        type: "string",
        enum: GptImage26ComplexitySchema.options,
        default: "high",
        description: "Planning complexity (default high)",
      },
      moderation: {
        type: "string",
        enum: GptImage26ModerationSchema.options,
        default: "low",
        description: "Moderation strength (default low)",
      },
      output_compression: {
        type: "integer",
        minimum: 0,
        maximum: 100,
        description:
          "JPEG / WebP compression, 0-100. Send only with output_format jpeg or webp.",
      },
      size: {
        type: "string",
        pattern: "^(?:auto|\\d+x\\d+)$",
        description:
          "GIF per-frame pixel size: auto (currently 512x512) or WIDTHxHEIGHT, both multiples of 16. GIF only. The packed sprite sheet must stay within 3840 per side, 8,294,400 pixels and a 3:1 ratio, or kie answers 400.",
      },
      frame_count: {
        type: "integer",
        minimum: 2,
        maximum: 16,
        description: "GIF frame count, 2-16 (upstream default 9). GIF only.",
      },
      frame_duration_ms: {
        type: "integer",
        minimum: 20,
        maximum: 2000,
        description:
          "Milliseconds per GIF frame, 20-2000, rounded to 10 ms (upstream default 200). GIF only.",
      },
      svg: {
        type: "object",
        description:
          "SVG options; send only with output_format svg. SVG output also bills the author model's tokens.",
        properties: {
          model: {
            type: "string",
            enum: ["gpt-6-sol", "gpt-5.6-luna", "gpt-5.6-terra"],
            default: "gpt-5.6-luna",
            description:
              "Text model that writes the SVG (default gpt-5.6-luna); kie may add newer GPT chat ids",
          },
        },
      },
    },
  },

  "gpt-image-2-6/sunburst-image-to-image": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 32000,
        description:
          "Instruction for how to edit or combine the input images (1-32,000 characters). Say what should stay the same and what should change.",
      },
      input_urls: {
        type: "array",
        required: true,
        minItems: 1,
        maxItems: 16,
        description:
          "Reference image URLs (1-16, publicly accessible; jpeg, png or webp)",
        items: { type: "string" },
      },
      mask_url: {
        type: "string",
        description:
          "Inpaint mask URL. Not with markup, and not with output_format gif or svg.",
      },
      markup: {
        type: "string",
        description:
          "URL of a transparent PNG overlaid on the first reference image. Not with mask_url.",
      },
      aspect_ratio: {
        type: "string",
        enum: GptImage26AspectRatioSchema.options,
        default: "auto",
        description:
          "Aspect ratio (default auto). For static images the pixel size comes from aspect_ratio and resolution.",
      },
      resolution: {
        type: "string",
        enum: GptImage26ResolutionSchema.options,
        default: "1K",
        description:
          "Resolution tier (default 1K). 1:1 and auto render 1024x1024, 2048x2048 or 2880x2880; the docs table lists every ratio.",
      },
      quality: {
        type: "string",
        enum: GptImage26QualitySchema.options,
        default: "medium",
        description: "Quality (default medium)",
      },
      background: {
        type: "string",
        enum: GptImage26BackgroundSchema.options,
        default: "auto",
        description:
          "Background (default auto). transparent needs output_format png, webp or gif.",
      },
      output_format: {
        type: "string",
        enum: GptImage26OutputFormatSchema.options,
        default: "png",
        description:
          "Output format (default png). gif takes frame_count and frame_duration_ms; svg takes the svg object.",
      },
      complexity: {
        type: "string",
        enum: GptImage26ComplexitySchema.options,
        default: "high",
        description: "Planning complexity (default high)",
      },
      moderation: {
        type: "string",
        enum: GptImage26ModerationSchema.options,
        default: "low",
        description: "Moderation strength (default low)",
      },
      output_compression: {
        type: "integer",
        minimum: 0,
        maximum: 100,
        description:
          "JPEG / WebP compression, 0-100. Send only with output_format jpeg or webp.",
      },
      frame_count: {
        type: "integer",
        minimum: 2,
        maximum: 16,
        description: "GIF frame count, 2-16 (upstream default 9). GIF only.",
      },
      frame_duration_ms: {
        type: "integer",
        minimum: 20,
        maximum: 2000,
        description:
          "Milliseconds per GIF frame, 20-2000, rounded to 10 ms (upstream default 200). GIF only.",
      },
      svg: {
        type: "object",
        description:
          "SVG options; send only with output_format svg. SVG output also bills the author model's tokens.",
        properties: {
          model: {
            type: "string",
            enum: ["gpt-6-sol", "gpt-5.6-luna", "gpt-5.6-terra"],
            default: "gpt-5.6-luna",
            description:
              "Text model that writes the SVG (default gpt-5.6-luna); kie may add newer GPT chat ids",
          },
        },
      },
    },
  },

  "gpt-image-2-6/flare-text-to-image": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 32000,
        description:
          "Text description of the image to generate (1-32,000 characters). Put any text that should appear in the image in quotes.",
      },
      aspect_ratio: {
        type: "string",
        enum: GptImage26AspectRatioSchema.options,
        default: "auto",
        description:
          "Aspect ratio (default auto). For static images the pixel size comes from aspect_ratio and resolution; GIF frames use size instead.",
      },
      resolution: {
        type: "string",
        enum: GptImage26ResolutionSchema.options,
        default: "1K",
        description:
          "Resolution tier (default 1K). 1:1 and auto render 1024x1024, 2048x2048 or 2880x2880; the docs table lists every ratio. GIF frames use size instead.",
      },
      quality: {
        type: "string",
        enum: GptImage26QualitySchema.options,
        default: "medium",
        description: "Quality (default medium)",
      },
      background: {
        type: "string",
        enum: GptImage26BackgroundSchema.options,
        default: "auto",
        description:
          "Background (default auto). transparent needs output_format png, webp or gif.",
      },
      output_format: {
        type: "string",
        enum: GptImage26OutputFormatSchema.options,
        default: "png",
        description:
          "Output format (default png). gif takes size, frame_count and frame_duration_ms; svg takes the svg object.",
      },
      complexity: {
        type: "string",
        enum: GptImage26ComplexitySchema.options,
        default: "high",
        description: "Planning complexity (default high)",
      },
      moderation: {
        type: "string",
        enum: GptImage26ModerationSchema.options,
        default: "low",
        description: "Moderation strength (default low)",
      },
      output_compression: {
        type: "integer",
        minimum: 0,
        maximum: 100,
        description:
          "JPEG / WebP compression, 0-100. Send only with output_format jpeg or webp.",
      },
      size: {
        type: "string",
        pattern: "^(?:auto|\\d+x\\d+)$",
        description:
          "GIF per-frame pixel size: auto (currently 512x512) or WIDTHxHEIGHT, both multiples of 16. GIF only. The packed sprite sheet must stay within 3840 per side, 8,294,400 pixels and a 3:1 ratio, or kie answers 400.",
      },
      frame_count: {
        type: "integer",
        minimum: 2,
        maximum: 16,
        description: "GIF frame count, 2-16 (upstream default 9). GIF only.",
      },
      frame_duration_ms: {
        type: "integer",
        minimum: 20,
        maximum: 2000,
        description:
          "Milliseconds per GIF frame, 20-2000, rounded to 10 ms (upstream default 200). GIF only.",
      },
      svg: {
        type: "object",
        description:
          "SVG options; send only with output_format svg. SVG output also bills the author model's tokens.",
        properties: {
          model: {
            type: "string",
            enum: ["gpt-6-sol", "gpt-5.6-luna", "gpt-5.6-terra"],
            default: "gpt-5.6-luna",
            description:
              "Text model that writes the SVG (default gpt-5.6-luna); kie may add newer GPT chat ids",
          },
        },
      },
    },
  },

  "gpt-image-2-6/flare-image-to-image": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 32000,
        description:
          "Instruction for how to edit or combine the input images (1-32,000 characters). Say what should stay the same and what should change.",
      },
      input_urls: {
        type: "array",
        required: true,
        minItems: 1,
        maxItems: 16,
        description:
          "Reference image URLs (1-16, publicly accessible; jpeg, png or webp)",
        items: { type: "string" },
      },
      mask_url: {
        type: "string",
        description:
          "Inpaint mask URL. Not with markup, and not with output_format gif or svg.",
      },
      markup: {
        type: "string",
        description:
          "URL of a transparent PNG overlaid on the first reference image. Not with mask_url.",
      },
      aspect_ratio: {
        type: "string",
        enum: GptImage26AspectRatioSchema.options,
        default: "auto",
        description:
          "Aspect ratio (default auto). For static images the pixel size comes from aspect_ratio and resolution.",
      },
      resolution: {
        type: "string",
        enum: GptImage26ResolutionSchema.options,
        default: "1K",
        description:
          "Resolution tier (default 1K). 1:1 and auto render 1024x1024, 2048x2048 or 2880x2880; the docs table lists every ratio.",
      },
      quality: {
        type: "string",
        enum: GptImage26QualitySchema.options,
        default: "medium",
        description: "Quality (default medium)",
      },
      background: {
        type: "string",
        enum: GptImage26BackgroundSchema.options,
        default: "auto",
        description:
          "Background (default auto). transparent needs output_format png, webp or gif.",
      },
      output_format: {
        type: "string",
        enum: GptImage26OutputFormatSchema.options,
        default: "png",
        description:
          "Output format (default png). gif takes frame_count and frame_duration_ms; svg takes the svg object.",
      },
      complexity: {
        type: "string",
        enum: GptImage26ComplexitySchema.options,
        default: "high",
        description: "Planning complexity (default high)",
      },
      moderation: {
        type: "string",
        enum: GptImage26ModerationSchema.options,
        default: "low",
        description: "Moderation strength (default low)",
      },
      output_compression: {
        type: "integer",
        minimum: 0,
        maximum: 100,
        description:
          "JPEG / WebP compression, 0-100. Send only with output_format jpeg or webp.",
      },
      frame_count: {
        type: "integer",
        minimum: 2,
        maximum: 16,
        description: "GIF frame count, 2-16 (upstream default 9). GIF only.",
      },
      frame_duration_ms: {
        type: "integer",
        minimum: 20,
        maximum: 2000,
        description:
          "Milliseconds per GIF frame, 20-2000, rounded to 10 ms (upstream default 200). GIF only.",
      },
      svg: {
        type: "object",
        description:
          "SVG options; send only with output_format svg. SVG output also bills the author model's tokens.",
        properties: {
          model: {
            type: "string",
            enum: ["gpt-6-sol", "gpt-5.6-luna", "gpt-5.6-terra"],
            default: "gpt-5.6-luna",
            description:
              "Text model that writes the SVG (default gpt-5.6-luna); kie may add newer GPT chat ids",
          },
        },
      },
    },
  },

  // https://docs.kie.ai/market/gpt/gpt-image-2-6-economy-text-to-image
  "gpt-image-2-6/economy-text-to-image": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 20000,
        description:
          "Text description of the image to generate (1-20,000 characters): subject, setting, composition, lighting and style. Put any text that should appear in the image in quotes.",
      },
      aspect_ratio: {
        type: "string",
        required: true,
        enum: ["auto", "1:1", "16:9", "9:16", "3:2", "2:3", "21:9", "4:3"],
        description:
          "Output aspect ratio (auto: the model picks the frame that fits the prompt). Economy supports these eight only. Required here: kie documents an auto default, but a task sent without aspect_ratio fails upstream (refunded).",
      },
      background: {
        type: "string",
        enum: ["transparent", "opaque", "auto"],
        default: "auto",
        description:
          "transparent (cut-outs, icons, stickers), opaque (always a solid background) or auto (default: the model decides)",
      },
      output_format: {
        type: "string",
        enum: ["png", "gif"],
        default: "png",
        description:
          "Output image format (default png); economy supports png and gif only. Only png has a published price.",
      },
      frame_count: {
        type: "string",
        enum: ["auto", "4", "9", "16", "25", "36", "64"],
        default: "auto",
        description:
          "GIF only: number of frames, as a string (default auto: the model chooses)",
      },
      frame_duration_ms: {
        type: "integer",
        acceptedTypes: ["integer", "string"],
        minimum: 20,
        maximum: 2000,
        default: "auto",
        description:
          'GIF only: milliseconds per frame, "auto" (default: the model chooses) or an integer 20-2000, rounded to a multiple of 10',
      },
    },
  },

  // https://docs.kie.ai/market/gpt/gpt-image-2-6-economy-image-to-image
  "gpt-image-2-6/economy-image-to-image": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 20000,
        description:
          "Instruction for how to edit or combine the input images (1-20,000 characters): say what should stay the same and what should change. Put any text that should appear in the image in quotes.",
      },
      input_urls: {
        type: "array",
        maxItems: 16,
        description:
          "Up to 16 public URLs of the images to edit or use as references (JPEG, PNG or WebP, up to 30 MB each); refer to several by their order in the prompt",
        items: { type: "string" },
      },
      aspect_ratio: {
        type: "string",
        required: true,
        enum: ["auto", "1:1", "16:9", "9:16", "3:2", "2:3", "21:9", "4:3"],
        description:
          "Output aspect ratio (auto: the model picks the frame that fits the prompt and input images). Economy supports these eight only. Required here: kie documents an auto default, but a task sent without aspect_ratio fails upstream (refunded).",
      },
      background: {
        type: "string",
        enum: ["transparent", "opaque", "auto"],
        default: "auto",
        description:
          "transparent (cut-outs, icons, stickers), opaque (always a solid background) or auto (default: the model decides)",
      },
      output_format: {
        type: "string",
        enum: ["png"],
        default: "png",
        description:
          "Output image format; economy image-to-image supports png only",
      },
    },
  },

  "seedream/5-lite-image-to-image": {
    type: "image",
    fields: {
      image_urls: {
        type: "array",
        required: true,
        description: "Input image URLs (max 14)",
        items: { type: "string" },
      },
      prompt: {
        type: "string",
        required: true,
        description: "Modification prompt (3-3000 chars)",
      },
      aspect_ratio: {
        type: "string",
        enum: ["1:1", "4:3", "3:4", "16:9", "9:16", "2:3", "3:2", "21:9"],
        description: "Output aspect ratio (default 16:9)",
      },
      quality: {
        type: "string",
        required: true,
        enum: ["basic", "high", "ultra"],
        description:
          "Output quality (basic=2K, high=3K, ultra=4K). Required — Kie rejects createTask without it.",
      },
      output_format: {
        type: "string",
        enum: ["png", "jpeg"],
        description:
          "Output image format. Optional with no default; the docs ask callers to set it explicitly.",
      },
      nsfw_checker: {
        type: "boolean",
        description: "Content safety filter",
      },
    },
  },

  "seedream/5-lite-text-to-image": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        description: "Text description of the image to generate (3-3000 chars)",
      },
      aspect_ratio: {
        type: "string",
        enum: ["1:1", "4:3", "3:4", "16:9", "9:16", "2:3", "3:2", "21:9"],
        description: "Output aspect ratio (default 16:9)",
      },
      quality: {
        type: "string",
        required: true,
        enum: ["basic", "high", "ultra"],
        description:
          "Output quality (basic=2K, high=3K, ultra=4K). Required — Kie rejects createTask without it.",
      },
      output_format: {
        type: "string",
        enum: ["png", "jpeg"],
        description:
          "Output image format. Optional with no default; the docs ask callers to set it explicitly.",
      },
      nsfw_checker: {
        type: "boolean",
        description: "Content safety filter",
      },
    },
  },

  "seedream/5-pro-image-to-image": {
    type: "image",
    fields: {
      image_urls: {
        type: "array",
        required: true,
        description: "Input image URLs (max 10)",
        items: { type: "string" },
      },
      prompt: {
        type: "string",
        required: true,
        description: "Modification prompt (3-5000 chars)",
      },
      aspect_ratio: {
        type: "string",
        enum: ["1:1", "4:3", "3:4", "16:9", "9:16", "2:3", "3:2", "21:9"],
        description: "Output aspect ratio (default 1:1)",
      },
      quality: {
        type: "string",
        required: true,
        enum: ["basic", "high"],
        description:
          "Output quality (basic=1K, high=2K). Required — Kie rejects createTask without it.",
      },
      output_format: {
        type: "string",
        enum: ["png", "jpeg"],
        description: "Output image format (default png)",
      },
      nsfw_checker: {
        type: "boolean",
        description: "Content safety filter",
      },
    },
  },

  "seedream/5-pro-text-to-image": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        description: "Text description of the image to generate (3-5000 chars)",
      },
      aspect_ratio: {
        type: "string",
        enum: ["1:1", "4:3", "3:4", "16:9", "9:16", "2:3", "3:2", "21:9"],
        description: "Output aspect ratio (default 1:1)",
      },
      quality: {
        type: "string",
        required: true,
        enum: ["basic", "high"],
        description:
          "Output quality (basic=1K, high=2K). Required — Kie rejects createTask without it.",
      },
      output_format: {
        type: "string",
        enum: ["png", "jpeg"],
        description: "Output image format (default png)",
      },
      nsfw_checker: {
        type: "boolean",
        description: "Content safety filter",
      },
    },
  },

  // https://docs.kie.ai/market/seedream/5-flash-text-to-image
  "seedream/5-flash-text-to-image": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 3,
        maxLength: 5000,
        description: "Text description of the image to generate (3-5000 chars)",
      },
      aspect_ratio: {
        type: "string",
        enum: ["1:1", "4:3", "3:4", "16:9", "9:16", "2:3", "3:2", "21:9"],
        default: "1:1",
        description: "Output aspect ratio (default 1:1)",
      },
      size: {
        type: "string",
        enum: ["1K", "1.5K", "2K"],
        default: "1K",
        description: "Output size (default 1K)",
      },
      output_format: {
        type: "string",
        enum: ["png", "jpeg"],
        default: "png",
        description: "Output image format (default png)",
      },
      nsfw_checker: {
        type: "boolean",
        description: "Content safety filter",
      },
    },
  },

  // https://docs.kie.ai/market/seedream/5-flash-image-to-image
  "seedream/5-flash-image-to-image": {
    type: "image",
    fields: {
      image_urls: {
        type: "array",
        required: true,
        minItems: 1,
        maxItems: 10,
        description:
          "One to ten uploaded JPEG, PNG, or WebP image URLs. Each image must be at most 30 MB; remote file contents are checked by KIE.",
      },
      prompt: {
        type: "string",
        required: true,
        minLength: 3,
        maxLength: 5000,
        description: "Text description of the image to generate (3-5000 chars)",
      },
      aspect_ratio: {
        type: "string",
        enum: ["1:1", "4:3", "3:4", "16:9", "9:16", "2:3", "3:2", "21:9"],
        default: "1:1",
        description: "Output aspect ratio (default 1:1)",
      },
      size: {
        type: "string",
        enum: ["1K", "1.5K", "2K"],
        default: "1K",
        description: "Output size (default 1K)",
      },
      output_format: {
        type: "string",
        enum: ["png", "jpeg"],
        default: "png",
        description: "Output image format (default png)",
      },
      nsfw_checker: {
        type: "boolean",
        description: "Content safety filter",
      },
    },
  },

  // https://docs.kie.ai/market/seedream/5-5-image-to-image
  "seedream/5-5-image-to-image": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 5,
        maxLength: 5000,
        description: "Editing instruction (5-5000 chars)",
      },
      image_urls: {
        type: "array",
        required: true,
        minItems: 1,
        maxItems: 10,
        description:
          "Input image URLs (1-10, publicly accessible; JPEG, PNG or WEBP, at most 10 MB each). Each input image is billed on top of the output image.",
        items: { type: "string" },
      },
      aspect_ratio: {
        type: "string",
        enum: [
          "1:1",
          "4:3",
          "3:4",
          "16:9",
          "9:16",
          "2:3",
          "3:2",
          "21:9",
          "auto",
        ],
        default: "auto",
        description: "Output aspect ratio (default auto, decided by the model)",
      },
      size: {
        type: "string",
        enum: Seedream55SizeSchema.options,
        default: "2K",
        description:
          "Output resolution tier (default 2K). At 3K, supply a fixed aspect_ratio.",
      },
      output_format: {
        type: "string",
        enum: Seedream55OutputFormatSchema.options,
        default: "png",
        description: "Output image format (default png)",
      },
      background: {
        type: "string",
        enum: Seedream55BackgroundSchema.options,
        default: "auto",
        description:
          "Output background (default auto, decided by the model); transparent only with output_format png",
      },
      nsfw_checker: {
        type: "boolean",
        default: false,
        description:
          "Content filter (default false: results come back unfiltered)",
      },
    },
  },

  // https://docs.kie.ai/market/seedream/5-5-text-to-image
  "seedream/5-5-text-to-image": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 5,
        maxLength: 5000,
        description: "Text prompt (5-5000 chars)",
      },
      aspect_ratio: {
        type: "string",
        required: true,
        enum: ["1:1", "4:3", "3:4", "16:9", "9:16", "2:3", "3:2", "21:9"],
        description: "Aspect ratio of the output image (required; no auto)",
      },
      size: {
        type: "string",
        enum: Seedream55SizeSchema.options,
        default: "2K",
        description: "Output resolution tier (default 2K)",
      },
      output_format: {
        type: "string",
        enum: Seedream55OutputFormatSchema.options,
        default: "png",
        description: "Output image format (default png)",
      },
      background: {
        type: "string",
        enum: Seedream55BackgroundSchema.options,
        default: "auto",
        description:
          "Output background (default auto, decided by the model); transparent only with output_format png",
      },
      nsfw_checker: {
        type: "boolean",
        default: false,
        description:
          "Content filter (default false: results come back unfiltered)",
      },
    },
  },

  // https://docs.kie.ai/market/seedream/5-5-layer-decomposition
  "seedream/5-5-layer-decomposition": {
    type: "image",
    fields: {
      image_url: {
        type: "string",
        required: true,
        description:
          "URL of the image to decompose: exactly one publicly accessible JPEG, PNG or WEBP, at most 10 MB. It is billed on top of the output images.",
      },
      prompt: {
        type: "string",
        maxLength: 2000,
        description:
          "Optional: which elements to separate (0-2000 chars). Without a prompt, the model picks the main elements; <bbox>x1 y1 x2 y2</bbox> marks positions with coordinates normalized to 0-1000.",
      },
      size: {
        type: "string",
        enum: ["auto", "1K", "1.5K", "2K"],
        default: "auto",
        description:
          "Output resolution tier (default auto: keeps the input size, clamped to 1K-2K, and bills at the 2K rate)",
      },
      output_format: {
        type: "string",
        enum: ["png", "jpeg"],
        default: "png",
        description:
          "Base-image format (default png); separated layers are always transparent PNG",
      },
      max_images: {
        type: "integer",
        minimum: 2,
        maximum: 100,
        default: 30,
        description:
          "Maximum output images, base image included (2-100, default 30). Billing counts the images actually returned.",
      },
      text_recognition: {
        type: "boolean",
        default: false,
        description: "Recognize text in the layers (default false)",
      },
      nsfw_checker: {
        type: "boolean",
        default: false,
        description:
          "Content filter (default false: results come back unfiltered)",
      },
    },
  },

  // https://docs.kie.ai/market/seedream/5-pro-layer-decomposition
  "seedream/5-pro-layer-decomposition": {
    type: "image",
    fields: {
      image_url: {
        type: "string",
        required: true,
        description:
          "Exactly one remote source image URL. Upstream accepts PNG, JPEG, WebP, BMP, TIFF, or GIF up to 30 MB, 262,144-36,000,000 pixels, and 1:16-16:1 aspect ratio; HEIC/HEIF is not supported. These are upstream remote-image constraints; the SDK does not fetch or inspect the binary locally.",
      },
      prompt: {
        type: "string",
        maxLength: 5000,
        description:
          "Optional element-selection prompt (up to 5000 characters). Without a prompt, elements are detected automatically. Passes through <bbox>x1 y1 x2 y2</bbox> markup with normalized 0-1000 coordinates unchanged.",
      },
      size: {
        type: "string",
        enum: ["auto", "1K", "1.5K", "2K"],
        default: "auto",
        description: "Output size (default auto)",
      },
      output_format: {
        type: "string",
        enum: ["png", "jpeg"],
        default: "jpeg",
        description:
          "Base-image output format (default jpeg); all separated layers remain PNG.",
      },
    },
  },

  // https://docs.kie.ai/market/seedream/5-flash-layer-decomposition
  "seedream/5-flash-layer-decomposition": {
    type: "image",
    fields: {
      nsfw_checker: {
        type: "boolean",
        description:
          "Optional content safety filter, documented on the product page.",
      },
      image_url: {
        type: "string",
        required: true,
        description:
          "Exactly one remote source image URL. Upstream accepts PNG, JPEG, WebP, BMP, TIFF, or GIF up to 30 MB, 262,144-36,000,000 pixels, and 1:16-16:1 aspect ratio; HEIC/HEIF is not supported. These are upstream remote-image constraints; the SDK does not fetch or inspect the binary locally.",
      },
      prompt: {
        type: "string",
        minLength: 3,
        maxLength: 5000,
        description:
          "Optional element-selection prompt (3-5000 characters). Without a prompt, elements are detected automatically. Passes through <bbox>x1 y1 x2 y2</bbox> markup with normalized 0-1000 coordinates unchanged.",
      },
      size: {
        type: "string",
        enum: ["auto", "1K", "1.5K", "2K"],
        default: "auto",
        description: "Output size (default auto)",
      },
      output_format: {
        type: "string",
        enum: ["png", "jpeg"],
        default: "jpeg",
        description:
          "Base-image output format (default jpeg); all separated layers remain PNG.",
      },
    },
  },

  // https://docs.kie.ai/market/seedream/4-5-text-to-image
  "seedream/4.5-text-to-image": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        description: "Text description of the image to generate (3-3000 chars)",
      },
      aspect_ratio: {
        type: "string",
        enum: ["1:1", "4:3", "3:4", "16:9", "9:16", "2:3", "3:2", "21:9"],
        description: "Output aspect ratio (default 1:1)",
      },
      quality: {
        type: "string",
        required: true,
        enum: ["basic", "high"],
        description:
          "Output quality (basic=2K, high=4K). Required — Kie rejects createTask without it.",
      },
      nsfw_checker: {
        type: "boolean",
        description: "Content safety filter",
      },
    },
  },

  // https://docs.kie.ai/market/seedream/4-5-edit
  "seedream/4.5-edit": {
    type: "image",
    fields: {
      image_urls: {
        type: "array",
        required: true,
        description: "Input image URLs (max 14)",
        items: { type: "string" },
      },
      prompt: {
        type: "string",
        required: true,
        description: "Modification prompt (3-3000 chars)",
      },
      aspect_ratio: {
        type: "string",
        enum: ["1:1", "4:3", "3:4", "16:9", "9:16", "2:3", "3:2", "21:9"],
        description: "Output aspect ratio (default 1:1)",
      },
      quality: {
        type: "string",
        required: true,
        enum: ["basic", "high"],
        description:
          "Output quality (basic=2K, high=4K). Required — Kie rejects createTask without it.",
      },
      nsfw_checker: {
        type: "boolean",
        description: "Content safety filter",
      },
    },
  },

  "qwen2/text-to-image": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        maxLength: 5000,
        description: "Image generation prompt (max 5000 chars)",
      },
      image_size: {
        type: "string",
        enum: ["1:1", "3:4", "4:3", "9:16", "16:9"],
        default: "16:9",
        description: "Output image aspect ratio (default 16:9)",
      },
      seed: { type: "integer", description: "Random seed" },
      output_format: {
        type: "string",
        enum: ["jpeg", "png"],
        default: "png",
        description: "Image format (default png)",
      },
      nsfw_checker: {
        type: "boolean",
        default: false,
        description: "Content safety filter (default false)",
      },
    },
  },

  "qwen2/image-edit": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        maxLength: 800,
        description: "Image editing prompt (max 800 chars)",
      },
      image_url: {
        type: "string",
        required: true,
        description: "Source image URL to edit (JPEG, PNG, or WEBP; max 10MB)",
      },
      image_size: {
        type: "string",
        enum: ["1:1", "2:3", "3:2", "3:4", "4:3", "9:16", "16:9", "21:9"],
        default: "16:9",
        description: "Output image aspect ratio (default 16:9)",
      },
      output_format: {
        type: "string",
        enum: ["jpeg", "png"],
        default: "png",
        description: "Image format (default png)",
      },
      seed: {
        type: "integer",
        description:
          "Optional integer random seed (no documented bounds or default)",
      },
      nsfw_checker: {
        type: "boolean",
        default: false,
        description: "Content safety filter (default false)",
      },
    },
  },

  // https://docs.kie.ai/market/qwen2-1/text-to-image
  "qwen2-1/text-to-image": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 5000,
        description:
          "Image description in any language (1-5000 chars; longer input returns 422)",
      },
      aspect_ratio: {
        type: "string",
        enum: Qwen21AspectRatioSchema.options,
        default: "1:1",
        description:
          "Output aspect ratio (default 1:1). Pixel size also depends on resolution.",
      },
      resolution: {
        type: "string",
        enum: Qwen21ResolutionSchema.options,
        default: "1K",
        description:
          "Output resolution tier (default 1K). 1K is faster; 2K has four times the pixels. Only 1K and 2K are accepted.",
      },
      background: {
        type: "string",
        enum: Qwen21BackgroundSchema.options,
        default: "opaque",
        description:
          "Background type (default opaque). transparent outputs a real alpha channel and requires png or webp.",
      },
      output_format: {
        type: "string",
        enum: Qwen21OutputFormatSchema.options,
        default: "png",
        description:
          "Output image format (default png). png and webp carry an alpha channel; jpeg cannot be transparent.",
      },
      enhance_prompt: {
        type: "boolean",
        default: true,
        description:
          "Rewrite the prompt into a fuller scene description before generating (default true)",
      },
      seed: {
        type: "integer",
        description:
          "Random seed; the seed actually used is returned with the result",
      },
      nsfw_checker: {
        type: "boolean",
        default: false,
        description: "Content safety filter (default false)",
      },
    },
  },

  // https://docs.kie.ai/market/qwen2-1/image-to-image
  "qwen2-1/image-to-image": {
    type: "image",
    fields: {
      image_urls: {
        type: "array",
        required: true,
        minItems: 1,
        maxItems: 10,
        items: { type: "string" },
        description:
          "Reference image URLs (1-10; JPEG/PNG/WebP up to 30MB and 25MP each, directly GET-retrievable)",
      },
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 5000,
        description:
          "Result description in any language (1-5000 chars). With mask_url, describe what belongs inside the white area.",
      },
      mask_url: {
        type: "string",
        description:
          "Optional inpainting mask switching to local-edit mode (white = change, black = keep). Requires exactly one image_urls entry; cannot combine with background transparent.",
      },
      aspect_ratio: {
        type: "string",
        enum: ["auto", ...Qwen21AspectRatioSchema.options],
        default: "auto",
        description:
          "Output aspect ratio (default auto: taken from the first reference image). Ignored in local-edit mode.",
      },
      resolution: {
        type: "string",
        enum: Qwen21ResolutionSchema.options,
        default: "1K",
        description:
          "Output resolution tier (default 1K). Only 1K and 2K are accepted; 2K can take up to ~3 minutes with references.",
      },
      background: {
        type: "string",
        enum: Qwen21BackgroundSchema.options,
        default: "opaque",
        description:
          "Background type (default opaque). transparent requires png or webp and cannot combine with mask_url.",
      },
      output_format: {
        type: "string",
        enum: Qwen21OutputFormatSchema.options,
        default: "png",
        description:
          "Output image format (default png). jpeg cannot be combined with a transparent background.",
      },
      enhance_prompt: {
        type: "boolean",
        default: true,
        description:
          "Rewrite the prompt before generating (default true). Ignored in local-edit mode.",
      },
      seed: {
        type: "integer",
        description:
          "Random seed; the seed actually used is returned with the result",
      },
      nsfw_checker: {
        type: "boolean",
        default: false,
        description: "Content safety filter (default false)",
      },
    },
  },

  // https://docs.kie.ai/market/qwen3/text-to-image
  "qwen3/text-to-image": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        maxLength: 5000,
        description: "Image generation prompt (max 5000 chars)",
      },
      image_size: {
        type: "string",
        enum: ["1:1", "3:2", "2:3", "4:3", "3:4", "16:9", "9:16", "21:9"],
        default: "16:9",
        description: "Output image aspect ratio (default 16:9)",
      },
      output_format: {
        type: "string",
        enum: ["png", "jpeg"],
        default: "png",
        description: "Image format (default png)",
      },
      prompt_extend: {
        type: "boolean",
        default: true,
        description: "Extend the prompt automatically (default true)",
      },
      nsfw_checker: {
        type: "boolean",
        default: false,
        description: "Content safety filter (default false)",
      },
      negative_prompt: {
        type: "string",
        maxLength: 5000,
        description: "Negative prompt (max 5000 chars)",
      },
      seed: {
        type: "integer",
        minimum: 0,
        maximum: 2147483647,
        default: 1,
        description: "Random seed (0-2147483647, default 1)",
      },
      resolution: {
        type: "string",
        enum: ["1K", "2K"],
        description: "Output resolution; no documented default",
      },
    },
  },

  // https://docs.kie.ai/market/qwen3/image-to-image
  "qwen3/image-to-image": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        maxLength: 5000,
        description: "Image generation prompt (max 5000 chars)",
      },
      image_size: {
        type: "string",
        enum: ["1:1", "3:2", "2:3", "4:3", "3:4", "16:9", "9:16", "21:9"],
        default: "16:9",
        description: "Output image aspect ratio (default 16:9)",
      },
      output_format: {
        type: "string",
        enum: ["png", "jpeg"],
        default: "png",
        description: "Image format (default png)",
      },
      prompt_extend: {
        type: "boolean",
        default: true,
        description: "Extend the prompt automatically (default true)",
      },
      nsfw_checker: {
        type: "boolean",
        default: false,
        description: "Content safety filter (default false)",
      },
      negative_prompt: {
        type: "string",
        maxLength: 5000,
        description: "Negative prompt (max 5000 chars)",
      },
      seed: {
        type: "integer",
        minimum: 0,
        maximum: 2147483647,
        default: 1,
        description: "Random seed (0-2147483647, default 1)",
      },
      image_urls: {
        type: "array",
        required: true,
        minItems: 1,
        maxItems: 3,
        description: "Reference image URLs (1-3 URLs)",
        items: {
          type: "string",
          description: "HTTP or HTTPS source image URL",
        },
      },
      resolution: {
        type: "string",
        enum: ["1K", "2K"],
        default: "1K",
        description: "Output resolution (default 1K)",
      },
    },
  },

  // https://docs.kie.ai/market/qwen3-pro/text-to-image
  "qwen3/pro-text-to-image": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        maxLength: 5000,
        description: "Image generation prompt (max 5000 chars)",
      },
      image_size: {
        type: "string",
        enum: ["1:1", "3:2", "2:3", "4:3", "3:4", "16:9", "9:16", "21:9"],
        default: "16:9",
        description: "Output image aspect ratio (default 16:9)",
      },
      output_format: {
        type: "string",
        enum: ["png", "jpeg"],
        default: "png",
        description: "Image format (default png)",
      },
      prompt_extend: {
        type: "boolean",
        default: true,
        description: "Extend the prompt automatically (default true)",
      },
      nsfw_checker: {
        type: "boolean",
        default: false,
        description: "Content safety filter (default false)",
      },
      negative_prompt: {
        type: "string",
        maxLength: 5000,
        description: "Negative prompt (max 5000 chars)",
      },
      seed: {
        type: "integer",
        minimum: 0,
        maximum: 2147483647,
        default: 1,
        description: "Random seed (0-2147483647, default 1)",
      },
      resolution: {
        type: "string",
        enum: ["1K", "2K"],
        description: "Output resolution; no documented default",
      },
    },
  },

  // https://docs.kie.ai/market/qwen3-pro/image-to-image
  "qwen3/pro-image-to-image": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        maxLength: 5000,
        description: "Image generation prompt (max 5000 chars)",
      },
      image_size: {
        type: "string",
        enum: ["1:1", "3:2", "2:3", "4:3", "3:4", "16:9", "9:16", "21:9"],
        default: "16:9",
        description: "Output image aspect ratio (default 16:9)",
      },
      output_format: {
        type: "string",
        enum: ["png", "jpeg"],
        default: "png",
        description: "Image format (default png)",
      },
      prompt_extend: {
        type: "boolean",
        default: true,
        description: "Extend the prompt automatically (default true)",
      },
      nsfw_checker: {
        type: "boolean",
        default: false,
        description: "Content safety filter (default false)",
      },
      negative_prompt: {
        type: "string",
        maxLength: 5000,
        description: "Negative prompt (max 5000 chars)",
      },
      seed: {
        type: "integer",
        minimum: 0,
        maximum: 2147483647,
        default: 1,
        description: "Random seed (0-2147483647, default 1)",
      },
      image_urls: {
        type: "array",
        required: true,
        minItems: 1,
        maxItems: 3,
        description: "Reference image URLs (1-3 URLs)",
        items: {
          type: "string",
          description: "HTTP or HTTPS source image URL",
        },
      },
      resolution: {
        type: "string",
        enum: ["1K", "2K"],
        default: "1K",
        description: "Output resolution (default 1K)",
      },
    },
  },

  // Unversioned Qwen v1 (enum-only; digit-required qwenN/* alias unchanged).
  // Sources:
  // - https://docs.kie.ai/market/qwen/text-to-image
  // - https://docs.kie.ai/market/qwen/image-edit
  // - https://docs.kie.ai/market/qwen/image-to-image
  "qwen/text-to-image": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        maxLength: 5000,
        description: "Image generation prompt (max 5000 chars)",
      },
      image_size: {
        type: "string",
        enum: [
          "square",
          "square_hd",
          "portrait_4_3",
          "portrait_16_9",
          "landscape_4_3",
          "landscape_16_9",
        ],
        description:
          "Output image size token (no documented default; set it explicitly)",
      },
      num_inference_steps: {
        type: "number",
        minimum: 2,
        maximum: 250,
        default: 30,
        description: "Inference steps (2-250, default 30)",
      },
      seed: { type: "integer", description: "Random seed" },
      guidance_scale: {
        type: "number",
        minimum: 0,
        maximum: 20,
        default: 2.5,
        description: "CFG scale (0-20, default 2.5)",
      },
      enable_safety_checker: {
        type: "boolean",
        description: "Enable model safety checker when true",
      },
      output_format: {
        type: "string",
        enum: ["png", "jpeg"],
        default: "png",
        description: "Image format (default png)",
      },
      negative_prompt: {
        type: "string",
        maxLength: 500,
        description: "Negative prompt (max 500 chars)",
      },
      acceleration: {
        type: "string",
        enum: ["none", "regular", "high"],
        default: "none",
        description: "Acceleration level (default none)",
      },
      nsfw_checker: {
        type: "boolean",
        default: false,
        description: "Content safety filter (default false)",
      },
    },
  },

  "qwen/image-edit": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        maxLength: 2000,
        description: "Image editing prompt (max 2000 chars)",
      },
      image_url: {
        type: "string",
        required: true,
        description:
          "Source image URL to edit (jpeg/png/webp after upload; max 10 MB)",
      },
      acceleration: {
        type: "string",
        enum: ["none", "regular", "high"],
        default: "none",
        description: "Acceleration level (default none)",
      },
      image_size: {
        type: "string",
        enum: [
          "square",
          "square_hd",
          "portrait_4_3",
          "portrait_16_9",
          "landscape_4_3",
          "landscape_16_9",
        ],
        default: "landscape_4_3",
        description: "Output image size token (default landscape_4_3)",
      },
      num_inference_steps: {
        type: "number",
        minimum: 2,
        maximum: 49,
        default: 25,
        description: "Inference steps (2-49, default 25)",
      },
      seed: { type: "integer", description: "Random seed" },
      guidance_scale: {
        type: "number",
        minimum: 0,
        maximum: 20,
        default: 4,
        description: "CFG scale (0-20, default 4)",
      },
      sync_mode: {
        type: "boolean",
        description: "Wait for generation before returning when true",
      },
      num_images: {
        type: "string",
        enum: ["1", "2", "3", "4"],
        description: 'Number of images as the exact string "1"–"4"',
      },
      enable_safety_checker: {
        type: "boolean",
        description: "Enable model safety checker when true",
      },
      output_format: {
        type: "string",
        enum: ["jpeg", "png"],
        default: "png",
        description: "Image format (default png)",
      },
      negative_prompt: {
        type: "string",
        maxLength: 500,
        description: "Negative prompt (max 500 chars)",
      },
      nsfw_checker: {
        type: "boolean",
        default: false,
        description: "Content safety filter (default false)",
      },
    },
  },

  "qwen/image-to-image": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        maxLength: 5000,
        description: "Image generation prompt (max 5000 chars)",
      },
      image_url: {
        type: "string",
        required: true,
        description:
          "Reference image URL (jpeg/png/webp after upload; max 10 MB)",
      },
      strength: {
        type: "number",
        minimum: 0,
        maximum: 1,
        default: 0.8,
        description: "Denoising strength (0-1, default 0.8)",
      },
      output_format: {
        type: "string",
        enum: ["png", "jpeg"],
        default: "png",
        description: "Image format (default png)",
      },
      acceleration: {
        type: "string",
        enum: ["none", "regular", "high"],
        default: "none",
        description: "Acceleration level (default none)",
      },
      negative_prompt: {
        type: "string",
        maxLength: 500,
        description: "Negative prompt (max 500 chars)",
      },
      seed: { type: "integer", description: "Random seed" },
      num_inference_steps: {
        type: "number",
        minimum: 2,
        maximum: 250,
        default: 30,
        description: "Inference steps (2-250, default 30)",
      },
      guidance_scale: {
        type: "number",
        minimum: 0,
        maximum: 20,
        default: 2.5,
        description: "CFG scale (0-20, default 2.5)",
      },
      enable_safety_checker: {
        type: "boolean",
        description: "Enable model safety checker when true",
      },
      nsfw_checker: {
        type: "boolean",
        default: false,
        description: "Content safety filter (default false)",
      },
    },
  },

  "wan/2-7-image-to-video": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 5000,
        description: "Positive prompt (max 5000 chars)",
      },
      negative_prompt: {
        type: "string",
        maxLength: 500,
        description: "Negative prompt (max 500 chars)",
      },
      first_frame_url: {
        type: "string",
        description: "First frame image URL",
      },
      last_frame_url: {
        type: "string",
        description: "Last frame image URL",
      },
      first_clip_url: {
        type: "string",
        description: "First clip video URL for video continuation",
      },
      driving_audio_url: {
        type: "string",
        description: "Driving audio URL",
      },
      resolution: {
        type: "string",
        enum: ["720p", "1080p"],
        description: "Video resolution (default 1080p)",
      },
      duration: {
        type: "integer",
        minimum: 2,
        maximum: 15,
        default: 5,
        description: "Duration in seconds, 2-15 (default 5)",
      },
      prompt_extend: {
        type: "boolean",
        description: "Intelligent prompt rewriting (default true)",
      },
      watermark: {
        type: "boolean",
        description: "AI-generated watermark (default false)",
      },
      seed: {
        type: "integer",
        minimum: 0,
        maximum: 2147483647,
        description: "Random seed (0-2147483647)",
      },
      nsfw_checker: {
        type: "boolean",
        description: "Content safety filter (default false)",
      },
    },
  },

  // https://docs.kie.ai/market/wan/3-0-video
  "wan/3-0-video": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        maxLength: 20000,
        description:
          "Text prompt (max 20000 chars, truncated upstream). Required for text-to-video; recommended alongside media otherwise. In reference mode address media as Image1/Video1/Audio1.",
      },
      first_frame_url: {
        type: "string",
        description:
          "First frame image URL. Cannot be combined with any reference_* parameter.",
      },
      last_frame_url: {
        type: "string",
        description:
          "Last frame image URL. Cannot be combined with any reference_* parameter.",
      },
      reference_image_urls: {
        type: "array",
        items: { type: "string" },
        maxItems: 10,
        description:
          "Reference images (max 10), mapped to Image1, Image2, ... by array order.",
      },
      reference_video_urls: {
        type: "array",
        items: { type: "string" },
        maxItems: 5,
        description:
          "Reference videos (max 5). Each clip 1-15s, total <= 15s; input duration + duration <= 30s.",
      },
      reference_audio_urls: {
        type: "array",
        items: { type: "string" },
        maxItems: 5,
        description:
          "Reference audio (max 5). Each clip 1-15s, total <= 15s. Not recommended as the only media input.",
      },
      reference_file_urls: {
        type: "array",
        items: { type: "string" },
        maxItems: 1,
        description:
          "File-to-video source (max 1). Mutually exclusive with reference_link_urls and the frame parameters.",
      },
      reference_link_urls: {
        type: "array",
        items: { type: "string" },
        maxItems: 1,
        description:
          "Link-to-video source (max 1), a public page needing no login. Mutually exclusive with reference_file_urls and the frame parameters.",
      },
      resolution: {
        type: "string",
        enum: ["480P", "720P", "1080P"],
        description: "Output resolution (default 1080P). Uppercase upstream.",
      },
      aspect_ratio: {
        type: "string",
        enum: ["adaptive", "16:9", "4:3", "1:1", "3:4", "9:16"],
        description: "Output aspect ratio (default adaptive).",
      },
      duration: {
        type: "number",
        description:
          "Output seconds (default 5, range 2-30). Pass -1 for a model-chosen intelligent duration.",
      },
      audio: {
        type: "boolean",
        description:
          "Whether the output carries an audio track (default true).",
      },
      seed: {
        type: "number",
        minimum: 0,
        maximum: 2147483647,
        description: "Random seed for reproducible results.",
      },
      nsfw_checker: {
        type: "boolean",
        description:
          "Content filtering (default false). Standard Wan 3.0 model.",
      },
    },
  },

  // https://docs.kie.ai/market/wan/3-0-video-prime
  "wan/3-0-video-prime": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        maxLength: 20000,
        description:
          "Text prompt (max 20000 chars, truncated upstream). Required for text-to-video; recommended alongside media otherwise. In reference mode address media as Image1/Video1/Audio1.",
      },
      first_frame_url: {
        type: "string",
        description:
          "First frame image URL. Cannot be combined with any reference_* parameter.",
      },
      last_frame_url: {
        type: "string",
        description:
          "Last frame image URL. Cannot be combined with any reference_* parameter.",
      },
      reference_image_urls: {
        type: "array",
        items: { type: "string" },
        maxItems: 10,
        description:
          "Reference images (max 10), mapped to Image1, Image2, ... by array order.",
      },
      reference_video_urls: {
        type: "array",
        items: { type: "string" },
        maxItems: 5,
        description:
          "Reference videos (max 5). Each clip 1-15s, total <= 15s; input duration + duration <= 30s.",
      },
      reference_audio_urls: {
        type: "array",
        items: { type: "string" },
        maxItems: 5,
        description:
          "Reference audio (max 5). Each clip 1-15s, total <= 15s. Not recommended as the only media input.",
      },
      reference_file_urls: {
        type: "array",
        items: { type: "string" },
        maxItems: 1,
        description:
          "File-to-video source (max 1). Mutually exclusive with reference_link_urls and the frame parameters.",
      },
      reference_link_urls: {
        type: "array",
        items: { type: "string" },
        maxItems: 1,
        description:
          "Link-to-video source (max 1), a public page needing no login. Mutually exclusive with reference_file_urls and the frame parameters.",
      },
      resolution: {
        type: "string",
        enum: ["480P", "720P", "1080P"],
        description: "Output resolution (default 1080P). Uppercase upstream.",
      },
      aspect_ratio: {
        type: "string",
        enum: ["adaptive", "16:9", "4:3", "1:1", "3:4", "9:16"],
        description: "Output aspect ratio (default adaptive).",
      },
      duration: {
        type: "number",
        description:
          "Output seconds (default 5, range 2-30). Pass -1 for a model-chosen intelligent duration.",
      },
      audio: {
        type: "boolean",
        description:
          "Whether the output carries an audio track (default true).",
      },
      seed: {
        type: "number",
        minimum: 0,
        maximum: 2147483647,
        description: "Random seed for reproducible results.",
      },
      nsfw_checker: {
        type: "boolean",
        description:
          "Content filtering (default false). High-speed Wan 3.0 Prime model.",
      },
    },
  },

  "wan/2-7-text-to-video": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 5000,
        description: "Positive prompt (max 5000 chars)",
      },
      negative_prompt: {
        type: "string",
        maxLength: 500,
        description: "Negative prompt (max 500 chars)",
      },
      audio_url: {
        type: "string",
        description: "Optional custom audio URL",
      },
      resolution: {
        type: "string",
        enum: ["720p", "1080p"],
        description: "Video resolution (default 1080p)",
      },
      ratio: {
        type: "string",
        enum: ["16:9", "9:16", "1:1", "4:3", "3:4"],
        description: "Video aspect ratio (default 16:9)",
      },
      duration: {
        type: "integer",
        minimum: 2,
        maximum: 15,
        default: 5,
        description: "Duration in seconds, 2-15 (default 5)",
      },
      prompt_extend: {
        type: "boolean",
        description: "Intelligent prompt rewriting (default true)",
      },
      watermark: {
        type: "boolean",
        description: "AI-generated watermark (default false)",
      },
      seed: {
        type: "integer",
        minimum: 0,
        maximum: 2147483647,
        description: "Random seed (0-2147483647)",
      },
      nsfw_checker: {
        type: "boolean",
        description: "Content safety filter (default false)",
      },
    },
  },

  "wan/2-7-r2v": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 5000,
        description: "Positive prompt (max 5000 chars)",
      },
      negative_prompt: {
        type: "string",
        maxLength: 500,
        description: "Negative prompt (max 500 chars)",
      },
      reference_image: {
        type: "array",
        maxItems: 5,
        description: "Array of reference image URLs (max 5 total with videos)",
      },
      reference_video: {
        type: "array",
        maxItems: 5,
        description: "Array of reference video URLs (max 5 total with images)",
      },
      first_frame: {
        type: "string",
        description: "First frame image URL (overrides aspect_ratio)",
      },
      reference_voice: {
        type: "string",
        description: "Audio URL for voice timbre (wav/mp3, 1-10s, max 15MB)",
      },
      resolution: {
        type: "string",
        enum: ["720p", "1080p"],
        description: "Video resolution (default 1080p)",
      },
      aspect_ratio: {
        type: "string",
        enum: ["16:9", "9:16", "1:1", "4:3", "3:4"],
        description:
          "Video aspect ratio (default 16:9, ignored if first_frame set)",
      },
      duration: {
        type: "integer",
        minimum: 2,
        maximum: 10,
        default: 5,
        description: "Duration in seconds, 2-10 (default 5)",
      },
      prompt_extend: {
        type: "boolean",
        description: "Intelligent prompt rewriting (default true)",
      },
      watermark: {
        type: "boolean",
        description: "AI-generated watermark (default false)",
      },
      seed: {
        type: "integer",
        minimum: 0,
        maximum: 2147483647,
        description: "Random seed (0-2147483647)",
      },
      nsfw_checker: {
        type: "boolean",
        description: "Content safety filter (default false)",
      },
    },
  },

  "wan/2-7-videoedit": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        maxLength: 5000,
        description: "Positive prompt (max 5000 chars)",
      },
      negative_prompt: {
        type: "string",
        maxLength: 500,
        description: "Negative prompt (max 500 chars)",
      },
      video_url: {
        type: "string",
        required: true,
        description: "Source video URL (mp4/mov, 2-10s, max 100MB)",
      },
      reference_image: {
        type: "string",
        description: "Reference image URL for style guidance (max 20MB)",
      },
      resolution: {
        type: "string",
        enum: ["720p", "1080p"],
        description: "Video resolution (default 1080p)",
      },
      aspect_ratio: {
        type: "string",
        enum: ["16:9", "9:16", "1:1", "4:3", "3:4"],
        description: "Output aspect ratio (default matches input video)",
      },
      duration: {
        type: "integer",
        enum: Wan27VideoEditDurationValues,
        minimum: 0,
        maximum: 10,
        default: 0,
        description:
          "Duration in seconds, 0 or 2-10 (default 0 = full input duration)",
      },
      audio_setting: {
        type: "string",
        enum: ["auto", "origin"],
        description:
          "Audio handling: auto (model decides) or origin (keep original)",
      },
      prompt_extend: {
        type: "boolean",
        description: "Intelligent prompt rewriting (default true)",
      },
      watermark: {
        type: "boolean",
        description: "AI-generated watermark (default false)",
      },
      seed: {
        type: "integer",
        minimum: 0,
        maximum: 2147483647,
        description: "Random seed (0-2147483647)",
      },
      nsfw_checker: {
        type: "boolean",
        description: "Content safety filter (default false)",
      },
    },
  },

  "wan/2-7-image": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 5000,
        description: "Prompt for image generation or editing (max 5000 chars)",
      },
      input_urls: {
        type: "array",
        maxItems: 9,
        description: "Array of input image URLs (max 9)",
      },
      aspect_ratio: {
        type: "string",
        enum: ["1:1", "16:9", "4:3", "21:9", "3:4", "9:16", "8:1", "1:8"],
        description:
          "Output aspect ratio when no image input is provided (default 1:1)",
      },
      enable_sequential: {
        type: "boolean",
        description: "Enable sequential/group image mode (default false)",
      },
      n: {
        type: "integer",
        minimum: 1,
        maximum: 12,
        description:
          "Number of images to generate: 1-4 when sequential=false (default 4), 1-12 when sequential=true (default 12)",
      },
      resolution: {
        type: "string",
        required: true,
        enum: ["1K", "2K", "4K"],
        description:
          "Output resolution; required when aspect_ratio is present, including when the aspect_ratio default is applied",
      },
      thinking_mode: {
        type: "boolean",
        description:
          "Enable thinking mode (only when sequential=false and no input_urls, default false)",
      },
      color_palette: {
        type: "array",
        minItems: 3,
        maxItems: 10,
        description:
          "Custom color theme with 3-10 {hex, ratio} entries (only when sequential=false)",
      },
      bbox_list: wan27ImageBboxListField,
      watermark: {
        type: "boolean",
        description: "Add watermark (default false)",
      },
      seed: {
        type: "integer",
        minimum: 0,
        maximum: 2147483647,
        description: "Random seed (0-2147483647)",
      },
      nsfw_checker: {
        type: "boolean",
        description: "Content safety filter (default false)",
      },
    },
  },

  "wan/2-7-image-pro": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 5000,
        description: "Prompt for image generation or editing (max 5000 chars)",
      },
      input_urls: {
        type: "array",
        maxItems: 9,
        description: "Array of input image URLs (max 9)",
      },
      aspect_ratio: {
        type: "string",
        enum: ["1:1", "16:9", "4:3", "21:9", "3:4", "9:16", "8:1", "1:8"],
        description:
          "Output aspect ratio when no image input is provided (default 1:1)",
      },
      enable_sequential: {
        type: "boolean",
        description: "Enable sequential/group image mode (default false)",
      },
      n: {
        type: "integer",
        minimum: 1,
        maximum: 12,
        description:
          "Number of images to generate: 1-4 when sequential=false (default 4), 1-12 when sequential=true (default 12)",
      },
      resolution: {
        type: "string",
        required: true,
        enum: ["1K", "2K", "4K"],
        description:
          "Output resolution; required when aspect_ratio is present, including when the aspect_ratio default is applied; 4K only for text-to-image in standard mode",
      },
      thinking_mode: {
        type: "boolean",
        description:
          "Enable thinking mode (only when sequential=false and no input_urls, default false)",
      },
      color_palette: {
        type: "array",
        minItems: 3,
        maxItems: 10,
        description:
          "Custom color theme with 3-10 {hex, ratio} entries (only when sequential=false)",
      },
      bbox_list: wan27ImageBboxListField,
      watermark: {
        type: "boolean",
        description: "Add watermark (default false)",
      },
      seed: {
        type: "integer",
        minimum: 0,
        maximum: 2147483647,
        description: "Random seed (0-2147483647)",
      },
      nsfw_checker: {
        type: "boolean",
        description: "Content safety filter (default false)",
      },
    },
  },

  // https://docs.kie.ai/market/wan/2-2-a14b-image-to-video-turbo
  "wan/2-2-a14b-image-to-video-turbo": {
    type: "video",
    fields: {
      image_url: {
        type: "string",
        required: true,
        description:
          "Input image URL, resized and centre-cropped to the chosen aspect ratio (JPEG/PNG/WEBP, max 10MB)",
      },
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 5000,
        description: "Positive prompt (max 5000 chars)",
      },
      resolution: {
        type: "string",
        enum: ["480p", "720p"],
        default: "720p",
        description: "Video resolution, 480p or 720p (default 720p)",
      },
      enable_prompt_expansion: {
        type: "boolean",
        description: "Expand the prompt with an LLM before generating",
      },
      seed: wanTurboSeedField,
      acceleration: {
        type: "string",
        enum: ["none", "regular"],
        default: "none",
        description:
          "Acceleration level; more acceleration is faster but lower quality (default none)",
      },
      nsfw_checker: {
        type: "boolean",
        description: "Content safety filter (default false)",
      },
    },
  },

  // https://docs.kie.ai/market/wan/2-2-a14b-speech-to-video-turbo
  "wan/2-2-a14b-speech-to-video-turbo": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 5000,
        description: "Positive prompt (max 5000 chars)",
      },
      image_url: {
        type: "string",
        required: true,
        description:
          "Input image URL, resized and centre-cropped to the chosen aspect ratio (JPEG/PNG/WEBP, max 10MB)",
      },
      audio_url: {
        type: "string",
        required: true,
        description:
          "Driving audio URL (MP3/WAV/OGG/M4A/FLAC/AAC/WMA, max 10MB)",
      },
      num_frames: {
        type: "integer",
        minimum: 40,
        maximum: 120,
        default: 80,
        description:
          "Frames to generate, 40-120 in steps of 4 (default 80); divided by frames_per_second this is the clip length (80/16 = 5s at the defaults)",
      },
      frames_per_second: {
        type: "integer",
        minimum: 4,
        maximum: 60,
        default: 16,
        description:
          "Frames per second of the generated video, 4-60 (default 16)",
      },
      resolution: {
        type: "string",
        enum: ["480p", "580p", "720p"],
        default: "480p",
        description: "Video resolution, 480p, 580p, or 720p (default 480p)",
      },
      negative_prompt: {
        type: "string",
        maxLength: 500,
        description: "Negative prompt (max 500 chars)",
      },
      seed: wanSeedMetadataField,
      num_inference_steps: {
        type: "integer",
        minimum: 2,
        maximum: 40,
        default: 27,
        description:
          "Sampling steps, 2-40 (default 27); higher is better quality and slower",
      },
      guidance_scale: {
        type: "number",
        minimum: 1,
        maximum: 10,
        default: 3.5,
        description:
          "Classifier-free guidance scale, 1-10 in steps of 0.1 (default 3.5)",
      },
      shift: {
        type: "number",
        minimum: 1,
        maximum: 10,
        default: 5,
        description: "Shift value, 1-10 in steps of 0.1 (default 5)",
      },
      nsfw_checker: {
        type: "boolean",
        description: "Content safety filter (default false)",
      },
    },
  },

  // https://docs.kie.ai/market/wan/2-2-a14b-text-to-video-turbo
  "wan/2-2-a14b-text-to-video-turbo": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 5000,
        description: "Positive prompt (max 5000 chars)",
      },
      resolution: {
        type: "string",
        enum: ["480p", "720p"],
        default: "720p",
        description: "Video resolution, 480p or 720p (default 720p)",
      },
      aspect_ratio: {
        type: "string",
        enum: ["16:9", "9:16"],
        default: "16:9",
        description: "Video aspect ratio, 16:9 or 9:16 (default 16:9)",
      },
      enable_prompt_expansion: {
        type: "boolean",
        description: "Expand the prompt with an LLM before generating",
      },
      seed: wanTurboSeedField,
      acceleration: {
        type: "string",
        enum: ["none", "regular"],
        default: "none",
        description:
          "Acceleration level; more acceleration is faster but lower quality (default none)",
      },
      nsfw_checker: {
        type: "boolean",
        description: "Content safety filter (default false)",
      },
    },
  },

  // https://docs.kie.ai/market/wan/2-2-animate-move
  "wan/2-2-animate-move": {
    type: "video",
    fields: {
      video_url: {
        type: "string",
        required: true,
        description:
          "Driving video URL whose motion is transferred (MP4/MOV/MKV, max 10MB); the output inherits its length",
      },
      image_url: {
        type: "string",
        required: true,
        description:
          "Character image URL, resized and centre-cropped to the chosen aspect ratio (JPEG/PNG/WEBP, max 10MB)",
      },
      resolution: {
        type: "string",
        enum: ["480p", "580p", "720p"],
        default: "480p",
        description: "Video resolution, 480p, 580p, or 720p (default 480p)",
      },
      nsfw_checker: {
        type: "boolean",
        description: "Content safety filter (default false)",
      },
    },
  },

  // https://docs.kie.ai/market/wan/2-2-animate-replace
  "wan/2-2-animate-replace": {
    type: "video",
    fields: {
      video_url: {
        type: "string",
        required: true,
        description:
          "Source video URL whose character is replaced (MP4/MOV/MKV, max 10MB); the output inherits its length",
      },
      image_url: {
        type: "string",
        required: true,
        description:
          "Replacement character image URL, resized and centre-cropped to the chosen aspect ratio (JPEG/PNG/WEBP, max 10MB)",
      },
      resolution: {
        type: "string",
        enum: ["480p", "580p", "720p"],
        default: "480p",
        description: "Video resolution, 480p, 580p, or 720p (default 480p)",
      },
      nsfw_checker: {
        type: "boolean",
        description: "Content safety filter (default false)",
      },
    },
  },

  // https://docs.kie.ai/market/wan/2-5-image-to-video
  "wan/2-5-image-to-video": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 800,
        description: "Positive prompt (max 800 chars)",
      },
      image_url: {
        type: "string",
        required: true,
        description:
          "First-frame image URL, publicly accessible (JPEG/PNG/WEBP, max 10MB)",
      },
      duration: wan25DurationField,
      resolution: wan25ResolutionField,
      negative_prompt: {
        type: "string",
        maxLength: 500,
        description: "Negative prompt (max 500 chars)",
      },
      enable_prompt_expansion: {
        type: "boolean",
        description: "Expand the prompt with an LLM before generating",
      },
      seed: wanSeedMetadataField,
      nsfw_checker: {
        type: "boolean",
        description: "Content safety filter (default false)",
      },
    },
  },

  // https://docs.kie.ai/market/wan/2-5-text-to-video
  "wan/2-5-text-to-video": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 800,
        description: "Positive prompt in Chinese or English (max 800 chars)",
      },
      duration: wan25DurationField,
      aspect_ratio: {
        type: "string",
        enum: ["16:9", "9:16", "1:1"],
        description:
          "Video aspect ratio; the fragment documents no default, so an omitted value is left to Kie",
      },
      resolution: wan25ResolutionField,
      negative_prompt: {
        type: "string",
        maxLength: 500,
        description: "Negative prompt (max 500 chars)",
      },
      enable_prompt_expansion: {
        type: "boolean",
        description: "Expand the prompt with an LLM before generating",
      },
      seed: wanSeedMetadataField,
      nsfw_checker: {
        type: "boolean",
        description: "Content safety filter (default false)",
      },
    },
  },

  // https://docs.kie.ai/market/wan/2-6-flash-image-to-video
  "wan/2-6-flash-image-to-video": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 2,
        maxLength: 1500,
        description: "Video generation prompt (2-1500 chars)",
      },
      image_urls: {
        type: "array",
        required: true,
        minItems: 1,
        maxItems: 1,
        description: "Input image URL (exactly 1; at least 256x256px)",
        items: { type: "string" },
      },
      duration: {
        type: "string",
        enum: ["5", "10", "15"],
        default: "5",
        description: 'Duration in seconds as numeric string "5", "10" or "15"',
      },
      resolution: {
        type: "string",
        enum: ["720p", "1080p"],
        default: "1080p",
        description: "Video resolution tier (default 1080p)",
      },
      audio: {
        type: "boolean",
        required: true,
        description:
          "Generate the video with audio; required because pricing differs with and without sound",
      },
      multi_shots: {
        type: "boolean",
        description:
          "Compose multiple shots with transitions instead of one continuous shot",
      },
      nsfw_checker: {
        type: "boolean",
        default: false,
        description:
          "When false, content filtering is disabled (documented default false)",
      },
    },
  },

  // https://docs.kie.ai/market/wan/2-6-flash-video-to-video
  "wan/2-6-flash-video-to-video": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 2,
        maxLength: 1500,
        description: "Video generation prompt (2-1500 chars)",
      },
      video_urls: {
        type: "array",
        required: true,
        minItems: 1,
        maxItems: 3,
        description: "Input video URLs (1-3; mp4/quicktime/matroska)",
        items: { type: "string" },
      },
      duration: {
        type: "string",
        enum: ["5", "10"],
        default: "5",
        description: 'Duration in seconds as numeric string "5" or "10"',
      },
      resolution: {
        type: "string",
        enum: ["720p", "1080p"],
        default: "1080p",
        description: "Video resolution tier (default 1080p)",
      },
      audio: {
        type: "boolean",
        description:
          "Generate the video with audio; affects cost, and is optional here unlike on flash-image-to-video",
      },
      multi_shots: {
        type: "boolean",
        description:
          "Compose multiple shots with transitions instead of one continuous shot",
      },
      nsfw_checker: {
        type: "boolean",
        default: false,
        description:
          "When false, content filtering is disabled (documented default false)",
      },
    },
  },

  // https://docs.kie.ai/market/wan/2-6-image-to-video
  "wan/2-6-image-to-video": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 2,
        maxLength: 5000,
        description: "Video generation prompt (2-5000 chars)",
      },
      image_urls: {
        type: "array",
        required: true,
        minItems: 1,
        maxItems: 1,
        description: "Input image URL (exactly 1; at least 256x256px)",
        items: { type: "string" },
      },
      duration: {
        type: "string",
        enum: ["5", "10", "15"],
        default: "5",
        description: 'Duration in seconds as numeric string "5", "10" or "15"',
      },
      resolution: {
        type: "string",
        enum: ["720p", "1080p"],
        default: "1080p",
        description: "Video resolution tier (default 1080p)",
      },
      multi_shots: {
        type: "boolean",
        default: false,
        description:
          "Compose multiple shots with transitions instead of one continuous shot",
      },
      nsfw_checker: {
        type: "boolean",
        default: false,
        description:
          "When false, content filtering is disabled (documented default false)",
      },
    },
  },

  // https://docs.kie.ai/market/wan/2-6-text-to-video
  "wan/2-6-text-to-video": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 5000,
        description: "Video generation prompt (1-5000 chars)",
      },
      duration: {
        type: "string",
        enum: ["5", "10", "15"],
        default: "5",
        description: 'Duration in seconds as numeric string "5", "10" or "15"',
      },
      resolution: {
        type: "string",
        enum: ["720p", "1080p"],
        default: "1080p",
        description: "Video resolution tier (default 1080p)",
      },
      multi_shots: {
        type: "boolean",
        default: false,
        description:
          "Compose multiple shots with transitions instead of one continuous shot",
      },
      nsfw_checker: {
        type: "boolean",
        default: false,
        description:
          "When false, content filtering is disabled (documented default false)",
      },
    },
  },

  // https://docs.kie.ai/market/wan/2-6-video-to-video
  "wan/2-6-video-to-video": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 2,
        maxLength: 5000,
        description: "Video generation prompt (2-5000 chars)",
      },
      video_urls: {
        type: "array",
        required: true,
        minItems: 1,
        maxItems: 3,
        description: "Input video URLs (1-3; mp4/quicktime/matroska)",
        items: { type: "string" },
      },
      duration: {
        type: "string",
        enum: ["5", "10"],
        default: "5",
        description: 'Duration in seconds as numeric string "5" or "10"',
      },
      resolution: {
        type: "string",
        enum: ["720p", "1080p"],
        default: "1080p",
        description: "Video resolution tier (default 1080p)",
      },
      multi_shots: {
        type: "boolean",
        default: false,
        description:
          "Compose multiple shots with transitions instead of one continuous shot",
      },
      nsfw_checker: {
        type: "boolean",
        default: false,
        description:
          "When false, content filtering is disabled (documented default false)",
      },
    },
  },

  "elevenlabs/audio-isolation": {
    type: "audio",
    fields: {
      audio_url: {
        type: "string",
        required: true,
        description: "Source audio URL to isolate speech or foreground audio",
      },
    },
  },

  "elevenlabs/text-to-dialogue-v3": {
    type: "audio",
    fields: {
      dialogue: {
        type: "array",
        required: true,
        description: "Dialogue turns to synthesize",
        items: {
          type: "object",
          properties: {
            text: { type: "string", required: true },
            voice: { type: "string", required: true },
          },
        },
      },
      stability: {
        type: "number",
        enum: ElevenLabsTextToDialogueStabilityContract.values,
        default: ElevenLabsTextToDialogueStabilityContract.default,
        description: `Discrete values ${ElevenLabsTextToDialogueStabilityContract.values.join(", ")}; direct schema parsing defaults to ${ElevenLabsTextToDialogueStabilityContract.default} while createTask preserves an omitted field`,
      },
    },
  },

  "elevenlabs/text-to-speech-multilingual-v2": {
    type: "audio",
    fields: {
      text: {
        type: "string",
        required: true,
        description: "Text to synthesize",
      },
      voice: {
        type: "string",
        required: true,
        description: "Voice name or voice ID",
      },
      ...elevenLabsTextToSpeechNumericFields,
      timestamps: {
        type: "boolean",
        description: "Return timestamp metadata when supported",
      },
      previous_text: {
        type: "string",
        description: "Previous context text",
      },
      next_text: {
        type: "string",
        description: "Next context text",
      },
      language_code: {
        type: "string",
        description: "Optional language code",
      },
    },
  },

  "elevenlabs/text-to-speech-turbo-2-5": {
    type: "audio",
    fields: {
      text: {
        type: "string",
        required: true,
        description: "Text to synthesize",
      },
      voice: {
        type: "string",
        required: true,
        description: "Voice name or voice ID",
      },
      ...elevenLabsTextToSpeechNumericFields,
      timestamps: {
        type: "boolean",
        description: "Return timestamp metadata when supported",
      },
      previous_text: {
        type: "string",
        description: "Previous context text",
      },
      next_text: {
        type: "string",
        description: "Next context text",
      },
      language_code: {
        type: "string",
        description: "Optional language code",
      },
    },
  },

  // https://docs.kie.ai/market/elevenlabs/text-to-speech-v4
  "elevenlabs/text-to-speech-v4": {
    type: "audio",
    fields: elevenLabsTextToSpeechV4Fields,
  },

  // https://docs.kie.ai/market/elevenlabs/text-to-speech-v4-turbo
  "elevenlabs/text-to-speech-v4-turbo": {
    type: "audio",
    fields: elevenLabsTextToSpeechV4Fields,
  },

  "elevenlabs/sound-effect-v2": {
    type: "audio",
    fields: {
      text: {
        type: "string",
        required: true,
        description: "Sound effect prompt",
      },
      loop: {
        type: "boolean",
        description: "Generate a loopable sound",
      },
      prompt_influence: {
        type: "number",
        description: "Prompt influence strength",
      },
      output_format: {
        type: "string",
        description: "Requested audio output format",
      },
    },
  },

  // https://docs.kie.ai/suno-api/generate-music (Suno on createTask)
  "ai-music-api/generate": {
    type: "audio",
    fields: {
      custom_mode: {
        type: "boolean",
        required: true,
        description:
          "true: custom mode (title required; style, lyrics or negative_tags); false: simple mode driven by prompt and references",
      },
      instrumental: {
        type: "boolean",
        required: true,
        description: "Generate music without vocals",
      },
      model: {
        type: "string",
        required: true,
        enum: SunoMusicModelSchema.options,
        description: SunoMusicGenerateInputSchema.shape.model.description,
      },
      prompt: {
        type: "string",
        maxLength: 5000,
        description:
          "Custom mode: sung as lyrics when lyrics is absent. Simple mode: the core idea (max 3000 chars)",
      },
      lyrics: {
        type: "string",
        maxLength: 5000,
        description: "Lyrics; in custom mode they take priority over prompt",
      },
      style: {
        type: "string",
        maxLength: 1000,
        description: "Music style, e.g. Jazz",
      },
      title: {
        type: "string",
        maxLength: 80,
        description: "Track title; required in custom mode",
      },
      negative_tags: {
        type: "string",
        description: "Styles or traits to exclude",
      },
      vocal_gender: {
        type: "string",
        enum: ["m", "f"],
        description: "Custom mode only; raises the probability only",
      },
      style_weight: {
        type: "number",
        minimum: 0,
        maximum: 1,
        description: "Custom mode only; 0-1, two decimals",
      },
      weirdness_constraint: {
        type: "number",
        minimum: 0,
        maximum: 1,
        description: "Custom mode only; 0-1, two decimals",
      },
      audio_weight: {
        type: "number",
        minimum: 0,
        maximum: 1,
        description: "Custom mode only and not with instrumental; 0-1",
      },
      variety: {
        type: "integer",
        minimum: 0,
        maximum: 4,
        description: "Custom mode only; 0 off to 4 max (upstream default 1)",
      },
      persona_id: {
        type: "string",
        description: "Persona ID or Voice ID",
      },
      persona_model: {
        type: "string",
        enum: ["style_persona", "voice_persona"],
        description:
          SunoMusicGenerateInputSchema.shape.persona_model.description,
      },
      duration: {
        type: "number",
        minimum: 10,
        maximum: 360,
        description: SunoMusicGenerateInputSchema.shape.duration.description,
      },
      max_mode: {
        type: "boolean",
        description: SunoMusicGenerateInputSchema.shape.max_mode.description,
      },
      image_urls: {
        type: "array",
        maxItems: 5,
        description: "Simple mode only; up to 5 image URLs",
        items: { type: "string" },
      },
      video_urls: {
        type: "array",
        maxItems: 1,
        description: "Simple mode only; 1 video URL (max 241 s)",
        items: { type: "string" },
      },
      audio_urls: {
        type: "array",
        description: "Simple mode only; audio URLs (6 s to 30 min each)",
        items: { type: "string" },
      },
      midi_urls: {
        type: "array",
        maxItems: 1,
        description: SunoMusicGenerateInputSchema.shape.midi_urls.description,
        items: { type: "string" },
      },
    },
  },

  // https://docs.kie.ai/suno-api/generate-speech (Suno Speech on createTask)
  "ai-music-api/speech": {
    type: "audio",
    fields: {
      customMode: {
        type: "boolean",
        required: true,
        description:
          "Mode switch. Required. false is Simple (scene prompt; the model writes the script), true is Advanced (explicit script plus optional voice/style controls)",
      },
      model: {
        type: "string",
        enum: SunoSpeechModelSchema.options,
        default: "V6_MINI",
        description:
          "Optional, available in both modes. Suno model version used for speech (default V6_MINI): V6_MINI, V6, V6_WILD, V6_1 or V6_1_WILD",
      },
      prompt: {
        type: "string",
        minLength: 1,
        maxLength: 3000,
        description:
          "Simple mode only (customMode: false). Required scene description; the model writes the script. After trimming whitespace, 1-3,000 characters",
      },
      script: {
        type: "string",
        minLength: 1,
        maxLength: 5000,
        description:
          "Advanced mode only (customMode: true). Required text to be spoken. After trimming whitespace, 1-5,000 characters; multiline is supported",
      },
      tone: {
        type: "string",
        maxLength: 1000,
        description:
          "Advanced mode only, optional. Tone, rhythm, emotion, setting, accent and accompaniment style. After trimming whitespace, 0-1,000 characters",
      },
      variety: {
        type: "integer",
        minimum: 0,
        maximum: 4,
        description:
          "Advanced mode only, optional. Integer from 0 (exact style) to 4 (unreasonably varied)",
      },
      vocalGender: {
        type: "string",
        enum: ["f", "m"],
        description:
          "Advanced mode only, optional. Vocal gender: f or m (case-insensitive). Do not send female or male",
      },
      backgroundMusic: {
        type: "boolean",
        description:
          "Advanced mode only, optional. Whether to add background music (true: on, false: off)",
      },
    },
  },

  "recraft/crisp-upscale": {
    type: "image",
    fields: {
      image: {
        type: "string",
        required: true,
        description:
          "Image URL to upscale (jpeg/png/webp; max 10MB; file URL after upload)",
      },
    },
  },

  "recraft/remove-background": {
    type: "image",
    fields: {
      image: {
        type: "string",
        required: true,
        description:
          "Image URL for background removal (jpeg/png/webp; max 5MB; file URL after upload)",
      },
    },
  },

  "pixverse-v6/text-to-video": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 3,
        maxLength: 5000,
        description: "Video generation prompt (3-5000 chars)",
      },
      aspect_ratio: {
        type: "string",
        required: true,
        enum: ["16:9", "4:3", "1:1", "3:4", "9:16", "2:3", "3:2", "21:9"],
        default: "16:9",
        description:
          "Output video aspect ratio (default 16:9; spec-required despite documented default)",
      },
      quality: {
        type: "string",
        required: true,
        enum: ["360p", "540p", "720p", "1080p"],
        default: "720p",
        description:
          "Output video resolution (default 720p; spec-required despite documented default)",
      },
      duration: {
        type: "integer",
        required: true,
        minimum: 1,
        maximum: 15,
        default: 5,
        description:
          "Output video duration in seconds, 1-15 (default 5; spec-required despite documented default)",
      },
      generate_audio_switch: {
        type: "boolean",
        default: false,
        description:
          "Generate audio synchronized with the video content (default false)",
      },
      generate_multi_clip_switch: {
        type: "boolean",
        default: false,
        description: "Generate a multi-clip video (default false)",
      },
      seed: {
        type: "integer",
        minimum: 0,
        maximum: 2147483647,
        description: "Random seed (0-2147483647)",
      },
    },
  },

  "pixverse-v6/image-to-video": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 3,
        maxLength: 5000,
        description: "Video generation prompt (3-5000 chars)",
      },
      image_urls: {
        type: "array",
        required: true,
        minItems: 1,
        maxItems: 2,
        description:
          "Source image URLs (up to 2; JPG/JPEG/PNG/WebP, max 20MB each)",
        items: {
          type: "string",
        },
      },
      quality: {
        type: "string",
        required: true,
        enum: ["360p", "540p", "720p", "1080p"],
        default: "720p",
        description:
          "Output video resolution (default 720p; spec-required despite documented default)",
      },
      duration: {
        type: "integer",
        minimum: 1,
        maximum: 15,
        default: 5,
        description:
          "Output video duration in seconds, 1-15 (default 5; required unless template_id is set, and mutually exclusive with it)",
      },
      template_id: {
        type: "string",
        minLength: 1,
        description:
          "PixVerse effect template; fixes the duration, so duration must be omitted (ids listed at https://docs.kie.ai/market/pixverse/image-to-video)",
      },
      generate_audio_switch: {
        type: "boolean",
        default: false,
        description:
          "Generate audio synchronized with the video content (default false)",
      },
      generate_multi_clip_switch: {
        type: "boolean",
        default: false,
        description: "Generate a multi-clip video (default false)",
      },
      seed: {
        type: "integer",
        minimum: 0,
        maximum: 2147483647,
        description: "Random seed (0-2147483647)",
      },
    },
  },

  "pixverse-v6/transition": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 3,
        maxLength: 5000,
        description: "Video generation prompt (3-5000 chars)",
      },
      first_frame_image_url: {
        type: "string",
        required: true,
        description: "First frame image URL (JPG/JPEG/PNG/WebP, max 20MB)",
      },
      last_frame_image_url: {
        type: "string",
        required: true,
        description: "Last frame image URL (JPG/JPEG/PNG/WebP, max 20MB)",
      },
      quality: {
        type: "string",
        required: true,
        enum: ["360p", "540p", "720p", "1080p"],
        default: "720p",
        description:
          "Output video resolution (default 720p; spec-required despite documented default)",
      },
      duration: {
        type: "integer",
        required: true,
        minimum: 1,
        maximum: 15,
        default: 5,
        description:
          "Output video duration in seconds, 1-15 (default 5; spec-required despite documented default)",
      },
      generate_audio_switch: {
        type: "boolean",
        default: false,
        description:
          "Generate audio synchronized with the video content (default false)",
      },
      seed: {
        type: "integer",
        minimum: 0,
        maximum: 2147483647,
        description: "Random seed (0-2147483647)",
      },
    },
  },

  // Upstream models `input` as an anyOf of two variants that differ only in
  // the discriminator, so `taskId` and `video_url` are each required in their
  // own variant and neither is required in this flat map. Exactly one must be
  // sent. Unlike its three siblings, `extend` documents no defaults at all.
  "pixverse-v6/extend": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 3,
        maxLength: 5000,
        description: "Video generation prompt (3-5000 chars)",
      },
      taskId: {
        type: "string",
        description:
          "taskId of a successful parent video task to extend; mutually exclusive with video_url",
      },
      video_url: {
        type: "string",
        description:
          "URL of the video to extend; mutually exclusive with taskId",
      },
      quality: {
        type: "string",
        required: true,
        enum: ["360p", "540p", "720p", "1080p"],
        description: "Output video resolution",
      },
      duration: {
        type: "integer",
        required: true,
        minimum: 1,
        maximum: 15,
        description: "Output video duration in seconds, 1-15",
      },
      generate_audio_switch: {
        type: "boolean",
        description: "Generate audio synchronized with the video content",
      },
      seed: {
        type: "integer",
        minimum: 0,
        maximum: 2147483647,
        description: "Random seed (0-2147483647)",
      },
    },
  },

  "pixverse-v6/reference-to-video": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 3,
        maxLength: 5000,
        description: "Video generation prompt (3-5000 chars)",
      },
      image_references: {
        type: "array",
        required: true,
        minItems: 1,
        maxItems: 7,
        description:
          "Reference images (1-7); ref_name values are addressable as @name in the prompt and must be unique within the list",
        items: {
          type: "object",
          properties: {
            image_url: {
              type: "string",
              required: true,
              description: "Reference image URL",
            },
            type: {
              type: "string",
              enum: ["subject", "background"],
              default: "subject",
              description: "How the reference is used",
            },
            ref_name: {
              type: "string",
              minLength: 1,
              maxLength: 30,
              description: "Name referenced in the prompt via @name",
            },
          },
        },
      },
      aspect_ratio: {
        type: "string",
        required: true,
        enum: ["16:9", "4:3", "1:1", "3:4", "9:16", "2:3", "3:2", "21:9"],
        default: "16:9",
        description:
          "Output video aspect ratio (default 16:9; spec-required despite documented default)",
      },
      quality: {
        type: "string",
        required: true,
        enum: ["360p", "540p", "720p", "1080p"],
        default: "720p",
        description:
          "Output video resolution (default 720p; spec-required despite documented default)",
      },
      duration: {
        type: "integer",
        required: true,
        minimum: 1,
        maximum: 15,
        default: 5,
        description:
          "Output video duration in seconds, 1-15 (default 5; spec-required despite documented default)",
      },
      generate_audio_switch: {
        type: "boolean",
        default: false,
        description:
          "Generate audio synchronized with the video content (default false)",
      },
      seed: {
        type: "integer",
        minimum: 0,
        maximum: 2147483647,
        description: "Random seed (0-2147483647)",
      },
    },
  },

  // PixVerse V6 Max: upstream documents no defaults beyond
  // generate_audio_switch, so none are recorded here. image-to-video's
  // forbidden aspect_ratio is a schema-side rejection, not a field to send.
  "pixverse-v6-max/text-to-video": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 5000,
        description: "Generation prompt (1-5000 characters)",
      },
      aspect_ratio: {
        type: "string",
        required: true,
        enum: ["16:9", "4:3", "1:1", "3:4", "9:16", "2:3", "3:2", "21:9"],
        description: "Output aspect ratio",
      },
      quality: {
        type: "string",
        required: true,
        enum: ["360p", "540p", "720p", "1080p"],
        description: "Output resolution: 360p, 540p, 720p or 1080p",
      },
      duration: {
        type: "integer",
        required: true,
        minimum: 1,
        maximum: 15,
        description: "Output length in seconds, 1-15",
      },
      generate_audio_switch: {
        type: "boolean",
        default: false,
        description:
          "Generate native audio synchronized with the video (default false)",
      },
      seed: {
        type: "integer",
        minimum: 0,
        maximum: 2147483647,
        description: "Random seed, 0-2147483647; omit it for a random seed",
      },
    },
  },

  "pixverse-v6-max/image-to-video": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 5000,
        description: "Generation prompt (1-5000 characters)",
      },
      image_urls: {
        type: "array",
        required: true,
        minItems: 1,
        maxItems: 1,
        description:
          "Exactly one first-frame image URL (HTTP, HTTPS or OSS; JPG, JPEG, PNG or WebP, each side at most 10,000 px, at most 20 MB). The output aspect ratio follows this image",
        items: {
          type: "string",
        },
      },
      quality: {
        type: "string",
        required: true,
        enum: ["360p", "540p", "720p", "1080p"],
        description: "Output resolution: 360p, 540p, 720p or 1080p",
      },
      duration: {
        type: "integer",
        required: true,
        minimum: 1,
        maximum: 15,
        description: "Output length in seconds, 1-15",
      },
      generate_audio_switch: {
        type: "boolean",
        default: false,
        description:
          "Generate native audio synchronized with the video (default false)",
      },
      seed: {
        type: "integer",
        minimum: 0,
        maximum: 2147483647,
        description: "Random seed, 0-2147483647; omit it for a random seed",
      },
    },
  },

  // https://docs.kie.ai/market/pixverse/v7-text-to-video
  "pixverse-v7/text-to-video": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 20000,
        description:
          "Text prompt describing the subject, the scene and the camera movement (1-20,000 characters)",
      },
      aspect_ratio: {
        type: "string",
        enum: ["16:9", "4:3", "3:2", "21:9", "1:1", "9:16", "3:4", "2:3"],
        default: "16:9",
        description: "Output aspect ratio (default 16:9)",
      },
      duration: {
        type: "integer",
        minimum: 3,
        maximum: 60,
        default: 10,
        description:
          "Output length in whole seconds, 3-60 (default 10); billed per second",
      },
      quality: {
        type: "string",
        enum: ["480p", "720p", "1080p", "2k"],
        default: "1080p",
        description:
          "Output resolution: 480p, 720p, 1080p (default) or 2k; billed per second at this quality",
      },
      generate_audio_switch: {
        type: "boolean",
        default: true,
        description:
          "Generate audio together with the video (default true); no extra charge",
      },
    },
  },

  // https://docs.kie.ai/market/pixverse/v7-image-to-video
  "pixverse-v7/image-to-video": {
    type: "video",
    fields: {
      image_urls: {
        type: "array",
        required: true,
        minItems: 1,
        maxItems: 1,
        description:
          "Exactly one image URL to animate (HTTP or HTTPS; JPG, JPEG, PNG or WebP, at most 20 MB, each side at most 10,000 px). The output aspect ratio follows this image",
        items: {
          type: "string",
        },
      },
      prompt: {
        type: "string",
        maxLength: 20000,
        description:
          "Optional description of the motion you want in the image (up to 20,000 characters)",
      },
      duration: {
        type: "integer",
        minimum: 3,
        maximum: 60,
        default: 10,
        description:
          "Output length in whole seconds, 3-60 (default 10); billed per second",
      },
      quality: {
        type: "string",
        enum: ["480p", "720p", "1080p", "2k"],
        default: "1080p",
        description:
          "Output resolution: 480p, 720p, 1080p (default) or 2k; billed per second at this quality",
      },
      generate_audio_switch: {
        type: "boolean",
        default: true,
        description:
          "Generate audio together with the video (default true); no extra charge",
      },
    },
  },

  // https://docs.kie.ai/market/pixverse/v7-reference-to-video
  "pixverse-v7/reference-to-video": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 20000,
        description:
          "How to use each reference, calling it as `@` + its ref_name followed by a space (1-20,000 characters)",
      },
      image_references: {
        type: "array",
        maxItems: 30,
        description:
          "Reference images, up to 30, for how subjects and scenes look; free. A request needs at least one image or video reference",
        items: {
          type: "object",
          properties: {
            image_url: {
              type: "string",
              required: true,
              description:
                "Reference image URL (HTTP or HTTPS; JPG, JPEG, PNG or WebP, at most 10 MB, each side at most 4,096 px)",
            },
            ref_name: {
              type: "string",
              description:
                "Optional name to call this reference in the prompt as `@` + the name, followed by a space; unique across all references in the request",
            },
          },
        },
      },
      video_references: {
        type: "array",
        maxItems: 5,
        description:
          "Reference videos, up to 5 and 30 s in total, for camera movement and motion. Their summed length, rounded up once, is billed on top of the output, up to 90 billed seconds. A request needs at least one image or video reference",
        items: {
          type: "object",
          properties: {
            video_url: {
              type: "string",
              required: true,
              description:
                "Reference video URL (HTTP or HTTPS; MP4 or MOV, 3-30 s, at most 50 MB, each side at most 1,920 px)",
            },
            ref_name: {
              type: "string",
              description:
                "Optional name to call this reference in the prompt as `@` + the name, followed by a space; unique across all references in the request",
            },
          },
        },
      },
      audio_references: {
        type: "array",
        maxItems: 5,
        description:
          "Optional reference audio clips, up to 5 and 30 s in total, to set the rhythm; free. Use with at least one image or video reference",
        items: {
          type: "object",
          properties: {
            audio_url: {
              type: "string",
              required: true,
              description:
                "Reference audio URL (HTTP or HTTPS; MP3, M4A or WAV, 3-30 s, at most 15 MB)",
            },
            ref_name: {
              type: "string",
              description:
                "Optional name to call this reference in the prompt as `@` + the name, followed by a space; unique across all references in the request",
            },
          },
        },
      },
      aspect_ratio: {
        type: "string",
        enum: [
          "auto",
          "16:9",
          "4:3",
          "3:2",
          "21:9",
          "1:1",
          "9:16",
          "3:4",
          "2:3",
        ],
        default: "16:9",
        description:
          "Output aspect ratio; auto lets the model choose (default 16:9)",
      },
      duration: {
        type: "integer",
        minimum: 3,
        maximum: 60,
        default: 10,
        description:
          "Output length in whole seconds, 3-60 (default 10), not counting reference videos; billed per second",
      },
      quality: {
        type: "string",
        enum: ["480p", "720p", "1080p", "2k"],
        default: "1080p",
        description:
          "Output resolution: 480p, 720p, 1080p (default) or 2k; billed per second at this quality",
      },
      generate_audio_switch: {
        type: "boolean",
        default: true,
        description:
          "Generate audio together with the video (default true); no extra charge",
      },
    },
  },

  "happyhorse/text-to-video": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 5000,
        description:
          "Video generation prompt (max 5000 non-Chinese / 2500 Chinese chars)",
      },
      resolution: {
        type: "string",
        enum: ["720p", "1080p"],
        description: "Output resolution (default 1080p)",
      },
      aspect_ratio: {
        type: "string",
        enum: ["16:9", "9:16", "1:1", "4:3", "3:4"],
        description: "Output aspect ratio (default 16:9)",
      },
      duration: happyHorseDurationField,
      seed: {
        type: "integer",
        minimum: 0,
        maximum: 2147483647,
        description: "Random seed (0-2147483647)",
      },
    },
  },

  "happyhorse/image-to-video": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        maxLength: 5000,
        description:
          "Video generation prompt (max 5000 non-Chinese / 2500 Chinese chars)",
      },
      image_urls: {
        type: "array",
        required: true,
        minItems: 1,
        maxItems: 1,
        description: "First-frame image URL list (exactly 1 image required)",
        items: { type: "string" },
      },
      resolution: {
        type: "string",
        enum: ["720p", "1080p"],
        description: "Output resolution (default 1080p)",
      },
      duration: happyHorseDurationField,
      seed: {
        type: "integer",
        minimum: 0,
        maximum: 2147483647,
        description: "Random seed (0-2147483647)",
      },
    },
  },

  "happyhorse/reference-to-video": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 5000,
        description:
          "Video generation prompt (max 5000 non-Chinese / 2500 Chinese chars)",
      },
      reference_image: {
        type: "array",
        required: true,
        minItems: 1,
        maxItems: 9,
        description:
          "Reference image URLs (1-9 images; order defines character1, character2, ...)",
        items: { type: "string" },
      },
      resolution: {
        type: "string",
        enum: ["720p", "1080p"],
        description: "Output resolution (default 1080p)",
      },
      aspect_ratio: {
        type: "string",
        enum: ["16:9", "9:16", "1:1", "4:3", "3:4"],
        description: "Output aspect ratio (default 16:9)",
      },
      duration: happyHorseDurationField,
      seed: {
        type: "integer",
        minimum: 0,
        maximum: 2147483647,
        description: "Random seed (0-2147483647)",
      },
    },
  },

  "happyhorse/video-edit": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 5000,
        description:
          "Edit instruction (max 5000 non-Chinese / 2500 Chinese chars)",
      },
      video_url: {
        type: "string",
        required: true,
        description:
          "Source video URL (mp4/mov, 3-60s, max 100MB, longest side <=2160px)",
      },
      reference_image: {
        type: "array",
        maxItems: 5,
        description: "Optional reference image URLs (0-5)",
        items: { type: "string" },
      },
      resolution: {
        type: "string",
        enum: ["720p", "1080p"],
        description: "Output resolution (default 1080p)",
      },
      audio_setting: {
        type: "string",
        enum: ["auto", "origin"],
        description:
          "Audio handling: auto (model decides) or origin (keep original) (default auto)",
      },
      seed: {
        type: "integer",
        minimum: 0,
        maximum: 2147483647,
        description: "Random seed (0-2147483647)",
      },
    },
  },

  // Sources:
  // - https://docs.kie.ai/market/happyhorse-1-1/image-to-video
  // - https://docs.kie.ai/market/happyhorse-1-1/text-to-video
  // - https://docs.kie.ai/market/happyhorse-1-1/reference-to-video
  // - https://kie.ai/happyhorse-1-1
  "happyhorse-1-1/text-to-video": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 5000,
        description:
          "Video generation prompt (max 5000 non-Chinese / 2500 Chinese chars)",
      },
      resolution: {
        type: "string",
        enum: ["720p", "1080p"],
        default: "1080p",
        description: "Output resolution (default 1080p)",
      },
      aspect_ratio: {
        type: "string",
        enum: happyHorse11AspectRatios,
        default: "16:9",
        description: "Output aspect ratio (default 16:9)",
      },
      duration: happyHorseDurationField,
    },
  },

  "happyhorse-1-1/image-to-video": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        maxLength: 5000,
        default: "",
        description:
          "Video generation prompt (max 5000 non-Chinese / 2500 Chinese chars)",
      },
      image_urls: {
        type: "array",
        required: true,
        minItems: 1,
        maxItems: 1,
        description:
          "First-frame image URL list (exactly 1 JPEG/JPG/PNG/WEBP image, max 20 MB)",
        items: { type: "string" },
      },
      resolution: {
        type: "string",
        enum: ["720p", "1080p"],
        default: "1080p",
        description: "Output resolution (default 1080p)",
      },
      duration: happyHorseDurationField,
    },
  },

  "happyhorse-1-1/reference-to-video": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 5000,
        description:
          "Video generation prompt (max 5000 non-Chinese / 2500 Chinese chars)",
      },
      reference_image: {
        type: "array",
        required: true,
        minItems: 1,
        maxItems: 9,
        description:
          "Reference image URLs (1-9 JPEG/JPG/PNG/WEBP images, max 20 MB each)",
        items: { type: "string" },
      },
      resolution: {
        type: "string",
        enum: ["720p", "1080p"],
        default: "1080p",
        description: "Output resolution (default 1080p)",
      },
      aspect_ratio: {
        type: "string",
        enum: happyHorse11AspectRatios,
        default: "16:9",
        description: "Output aspect ratio (default 16:9)",
      },
      duration: happyHorseDurationField,
    },
  },

  "omnihuman-1-5": {
    type: "video",
    fields: {
      image_url: {
        type: "string",
        required: true,
        description:
          "Portrait image URL (jpeg/png/webp, max 10MB; supports people, pets, anime, and other subjects)",
      },
      mask_url: {
        type: "array",
        maxItems: 5,
        description:
          "Optional subject mask image URLs (jpeg/png/webp, max 5, max 10MB each)",
        items: { type: "string" },
      },
      audio_url: {
        type: "string",
        required: true,
        description:
          "Driving audio URL (mp3/wav/aac/ogg/mp4, max 10MB, less than 60 seconds)",
      },
      prompt: {
        type: "string",
        maxLength: 1000,
        description:
          "Optional motion prompt (max 1000 chars; Chinese, English, Japanese, Korean, Spanish, or Indonesian)",
      },
      output_resolution: {
        type: "string",
        enum: ["720", "1080"],
        description: "Output resolution (default 1080)",
      },
      pe_fast_mode: {
        type: "boolean",
        description: "Fast mode trades quality for speed (default false)",
      },
      seed: {
        type: "integer",
        minimum: -1,
        default: -1,
        description: "Random seed (-1 for random, default -1)",
      },
    },
  },

  // - https://docs.kie.ai/market/omnihuman-1-5/human-identification
  "omnihuman-1-5/human-identification": {
    type: "image",
    fields: {
      image_url: {
        type: "string",
        required: true,
        description:
          "Portrait image URL for human identification (jpg/png/jpeg, max 5 MB, under 4096x4096; recommended single person facing forward)",
      },
    },
  },

  // - https://docs.kie.ai/market/omnihuman-1-5/subject-detection
  "omnihuman-1-5/subject-detection": {
    type: "image",
    fields: {
      image_url: {
        type: "string",
        required: true,
        description:
          "Portrait image URL for subject detection (jpg/png/jpeg, max 5 MB; supports up to 5 subjects)",
      },
    },
  },

  // - https://docs.kie.ai/market/omnihuman-2-0
  // The output length follows the driving audio, so there is no duration
  // field to describe.
  "omnihuman-2-0": {
    type: "video",
    fields: {
      image_urls: {
        type: "array",
        required: true,
        minItems: 1,
        maxItems: 1,
        description:
          "Exactly one source image URL (jpeg, png, webp, bmp, tiff, gif, heic or heif; under 30 MB; aspect ratio 0.4-2.5; each side 300-6000 px)",
        items: { type: "string" },
      },
      audio_url: {
        type: "string",
        required: true,
        description:
          "Driving audio URL for motion and lip sync (wav or mp3, 4-300 seconds, under 15 MB); the video length follows the audio",
      },
      prompt: {
        type: "string",
        maxLength: 300,
        description:
          "Optional scene, motion and camera direction, up to 300 characters (Chinese, English, Japanese, Korean, Mexican Spanish or Indonesian)",
      },
      enable_watermark: {
        type: "boolean",
        default: true,
        description: "Add a watermark to the output video (default true)",
      },
    },
  },

  // - https://docs.kie.ai/market/longcat/avatar-1-6
  // The output length follows the driving audio, so there is no duration
  // field to describe.
  "longcat/avatar-1-6": {
    type: "video",
    fields: {
      image_url: {
        type: "string",
        required: true,
        description:
          "Public URL of one image of a single speaking subject (person, cartoon or 3D character; JPG, PNG or WEBP, up to 20 MB, width and height at least 256 px; recommended aspect ratio 0.4-2.5)",
      },
      audio_url: {
        type: "string",
        required: true,
        description:
          "Public URL of the speech or singing audio clip (MP3, WAV, M4A, AAC, OGG or FLAC, 1-180 seconds, up to 50 MB); sets the output video length and is kept as the soundtrack",
      },
      prompt: {
        type: "string",
        maxLength: 2000,
        description:
          "Optional motion, expression, head/hand movement and camera direction, up to 2,000 characters (English recommended); omitted, the subject talks naturally",
      },
      resolution: {
        type: "string",
        enum: ["480p", "720p"],
        default: "720p",
        description:
          "Output resolution, lowercase: 480p or 720p (default 720p). Output is 25 fps MP4; billing depends on resolution",
      },
      seed: {
        type: "integer",
        minimum: 0,
        maximum: 2147483647,
        description:
          "Optional random seed (0-2147483647); same seed with the same inputs gives the same video; random if omitted",
      },
      nsfw_checker: {
        type: "boolean",
        description:
          "Optional. Every request's prompt and image are reviewed before generation, whether true, false or omitted; a flagged request fails with failCode 400 and is not charged",
      },
    },
  },

  // - https://docs.kie.ai/market/nvidia/nemotron-3-5-transcribe
  // Billing follows the decoded input audio length (resultObject.duration), so
  // there is no duration field to describe.
  "nvidia/nemotron-3-5-transcribe": {
    type: "audio",
    fields: {
      audio_url: {
        type: "string",
        required: true,
        description:
          "Public http(s) URL of the audio to transcribe, or of a video with an audio track (only the sound is used; directly downloadable without login; MP3, WAV, M4A/AAC, FLAC, OGG/Opus, WEBM, MP4 or MOV; up to 60 minutes and 200 MB)",
      },
      timestamps: {
        type: "boolean",
        default: false,
        description:
          "Include word-level start/end times (seconds) and speaker labels in the JSON result file (default false). Transcription only; cannot be combined with target_language",
      },
      target_language: {
        type: "string",
        enum: NvidiaNemotron35TranscribeTargetLanguageSchema.options,
        description:
          "Omit to transcribe in the spoken language (40 languages auto-detected). Set to translate speech to or from English across 32 target language codes; cannot be combined with timestamps: true",
      },
    },
  },

  "volcengine/video-to-video-lip-sync": {
    type: "video",
    fields: {
      mode: {
        type: "string",
        required: true,
        enum: ["lite", "basic"],
        description: "Lip-sync processing mode",
      },
      video_url: {
        type: "string",
        required: true,
        description: "Source video asset URL",
      },
      audio_url: {
        type: "string",
        required: true,
        description: "Target pure vocal audio URL (max 10MB)",
      },
      separate_vocal: {
        type: "boolean",
        description:
          "Separate vocals before lip-sync processing (default false)",
      },
      open_scenedet: {
        type: "boolean",
        description:
          "Enable scene segmentation and speaker identification in basic mode (default false)",
      },
      align_audio: {
        type: "boolean",
        description:
          "Loop video when audio is longer than video in lite mode (default true)",
      },
      align_audio_reverse: {
        type: "boolean",
        description:
          "Loop video backward when align_audio is enabled in lite mode (default false)",
      },
      templ_start_seconds: {
        type: "number",
        description: "Start offset in seconds for lite mode (default 0)",
      },
    },
  },

  "gemini-omni-video": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 20000,
        description: "Multimodal video generation prompt (max 20000 chars)",
      },
      image_urls: {
        type: "array",
        maxItems: 7,
        description:
          "Reference image URLs (max 7, each image up to 20MB; each counts as 1 quota unit)",
        items: { type: "string" },
      },
      audio_ids: {
        type: "array",
        maxItems: 3,
        description:
          "Audio IDs created by gemini-omni-audio (max 3; does not count toward visual quota)",
        items: { type: "string" },
      },
      video_list: {
        type: "array",
        maxItems: 1,
        description:
          "Reference video clip list (max 1; source video under 100MB and 30s; each clip counts as 2 quota units)",
        items: {
          type: "object",
          properties: {
            url: {
              type: "string",
              required: true,
              description: "Reference video URL",
            },
            start: {
              type: "number",
              required: true,
              minimum: 0,
              description: "Clip start time in seconds",
            },
            ends: {
              type: "number",
              required: true,
              minimum: 0,
              description:
                "Clip end time in seconds; must be greater than start and less than 10 seconds after start",
            },
          },
        },
      },
      character_ids: {
        type: "array",
        maxItems: 3,
        description:
          "Character IDs created by gemini-omni-character (max 3; each counts as 1 quota unit)",
        items: { type: "string" },
      },
      duration: {
        type: "string",
        required: true,
        enum: ["4", "6", "8", "10"],
        description:
          "Output duration in seconds; ignored by Kie when video input is provided",
      },
      aspect_ratio: {
        type: "string",
        enum: ["16:9", "9:16"],
        description: "Output aspect ratio",
      },
      seed: {
        type: "integer",
        minimum: 0,
        maximum: 2147483647,
        description: "Random seed",
      },
      resolution: {
        type: "string",
        enum: ["720p", "1080p", "4k"],
        default: "720p",
        description: "Output resolution (default 720p)",
      },
    },
  },

  // Docs: https://docs.kie.ai/market/google/gemini-omni-flash-1-1
  "google/gemini-omni-flash-1-1": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 20000,
        description: "Multimodal video generation prompt (max 20000 chars)",
      },
      image_urls: {
        type: "array",
        maxItems: 7,
        description:
          "Reference image URLs (max 7, each image up to 20MB; each counts as 1 quota unit); mutually exclusive with first_frame_url",
        items: { type: "string" },
      },
      first_frame_url: {
        type: "string",
        description:
          "First-frame image URL; mutually exclusive with image_urls, audio_ids, video_list and character_ids",
      },
      last_frame_url: {
        type: "string",
        description:
          "Last-frame image URL; requires first_frame_url to also be set",
      },
      audio_ids: {
        type: "array",
        maxItems: 3,
        description:
          "Audio IDs created by gemini-omni-audio (max 3; does not count toward visual quota); mutually exclusive with first_frame_url",
        items: { type: "string" },
      },
      video_list: {
        type: "array",
        maxItems: 1,
        description:
          "Reference video clip list (max 1; source video under 100MB; each clip counts as 2 quota units); mutually exclusive with first_frame_url",
        items: {
          type: "object",
          properties: {
            url: {
              type: "string",
              required: true,
              description: "Reference video URL",
            },
            start: {
              type: "number",
              required: true,
              minimum: 0,
              description: "Clip start time in seconds",
            },
            ends: {
              type: "number",
              required: true,
              minimum: 0,
              description:
                "Clip end time in seconds; must be greater than start and must not exceed 10 seconds after start",
            },
          },
        },
      },
      character_ids: {
        type: "array",
        maxItems: 7,
        description:
          "Character IDs created by gemini-omni-character (max 7; max 3 when video_list is present; each counts as 1 quota unit); mutually exclusive with first_frame_url",
        items: { type: "string" },
      },
      duration: {
        type: "string",
        required: true,
        enum: ["4", "6", "8", "10"],
        description:
          "Output duration in seconds; ignored by Kie when video input is provided",
      },
      aspect_ratio: {
        type: "string",
        enum: ["16:9", "9:16"],
        description: "Output aspect ratio",
      },
      seed: {
        type: "integer",
        minimum: 0,
        maximum: 2147483647,
        description: "Random seed",
      },
      resolution: {
        type: "string",
        enum: GoogleGeminiOmniFlash11ResolutionSchema.options,
        default: "720p",
        description: "Output resolution (default 720p)",
      },
    },
  },

  // Source: https://docs.kie.ai/market/google/gemini-omni-flash-1-2
  "google/gemini-omni-flash-1-2": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 20000,
        description:
          "Video prompt (1-20000 chars). Describe the scene, action, camera, and sound.",
      },
      duration: {
        type: "integer",
        minimum: 3,
        maximum: 15,
        description:
          "Output seconds. Required, 3-15, for text / reference images / characters and first frame only; 3-10 with first and last frame. Do not send with video_list: the output follows the input video.",
      },
      aspect_ratio: {
        type: "string",
        enum: GoogleGeminiOmniFlash12AspectRatioSchema.options,
        default: "16:9",
        description:
          "Aspect ratio (default 16:9). auto is treated as 16:9 when no reference image is provided.",
      },
      resolution: {
        type: "string",
        enum: GoogleGeminiOmniFlash11ResolutionSchema.options,
        default: "720p",
        description: "Output resolution (default 720p)",
      },
      seeds: {
        type: "integer",
        minimum: 10000,
        maximum: 99999,
        description:
          "Random seed, 10000-99999; one integer. Generated when omitted.",
      },
      image_urls: {
        type: "array",
        maxItems: 6,
        description:
          "Reference image URLs (max 6, each up to 20MB; 1 quota slot each). Two images are not first/last frames. Not with first_frame_url or last_frame_url.",
        items: { type: "string" },
      },
      character_ids: {
        type: "array",
        maxItems: 2,
        description:
          "Character IDs from /api/v1/omni/character/create (max 2; your own characters only; outside the image quota). Not with first_frame_url or last_frame_url.",
        items: { type: "string" },
      },
      first_frame_url: {
        type: "string",
        description:
          "First-frame image URL. Not with image_urls, video_list or character_ids.",
      },
      last_frame_url: {
        type: "string",
        description:
          "Last-frame image URL; requires first_frame_url, and duration is then 3-10.",
      },
      video_list: {
        type: "array",
        maxItems: 1,
        description:
          "Video URL to edit (max 1, MP4 recommended, at most 15 seconds; 2 quota slots). Selects video-edit mode: do not send duration. Combines with image_urls and character_ids; not with first/last frames. Billed for the input video's length.",
        items: { type: "string" },
      },
    },
  },

  // https://docs.kie.ai/market/google/gemini-omni-flash-1-2-extend
  "google/gemini-omni-flash-1-2-extend": {
    type: "video",
    fields: {
      task_id: {
        type: "string",
        required: true,
        minLength: 1,
        description:
          "A completed google/gemini-omni-flash-1-2 or extend task whose video is 360p or 720p and at most 15 s long",
      },
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 20000,
        description:
          "What happens next (1-20000 characters): action, camera, environment and sound",
      },
      duration: {
        type: "integer",
        required: true,
        minimum: 3,
        maximum: 10,
        description:
          "Seconds to add at the end, 3-10; the output is about the source length plus this. Only these seconds bill",
      },
      image_urls: {
        type: "array",
        maxItems: 3,
        items: { type: "string" },
        description:
          "Up to 3 public png, jpeg or webp reference images (20 MB each) that keep people and objects consistent",
      },
    },
  },

  // Sources:
  // - https://docs.kie.ai/market/minimax-h3/text-to-video
  // - https://docs.kie.ai/market/minimax-h3/image-to-video
  // - https://docs.kie.ai/market/minimax-h3/reference-to-video
  "minimax-h3/text-to-video": {
    type: "video",
    fields: {
      prompt: miniMaxH3PromptField,
      aspect_ratio: {
        type: "string",
        required: true,
        enum: MiniMaxH3FixedAspectRatioSchema.options,
        description: "Output aspect ratio; adaptive is not accepted",
      },
      duration: miniMaxH3DurationField,
      resolution: miniMaxH3ResolutionField,
    },
  },

  "minimax-h3/image-to-video": {
    type: "video",
    fields: {
      prompt: miniMaxH3PromptField,
      first_frame_url: {
        type: "string",
        description:
          "HTTP, HTTPS, or OSS first-frame URL; at least one of first_frame_url or last_frame_url is required. Upstream media restrictions (not inspected locally): JPG/JPEG/PNG/WEBP/HEIC/HEIF, at most 30 MB, side length 256-5760 px, and aspect ratio 0.4-2.5",
      },
      last_frame_url: {
        type: "string",
        description:
          "HTTP, HTTPS, or OSS last-frame URL; at least one of first_frame_url or last_frame_url is required. Upstream media restrictions (not inspected locally): JPG/JPEG/PNG/WEBP/HEIC/HEIF, at most 30 MB, side length 256-5760 px, and aspect ratio 0.4-2.5",
      },
      duration: miniMaxH3DurationField,
      resolution: miniMaxH3ResolutionField,
    },
  },

  "minimax-h3/reference-to-video": {
    type: "video",
    fields: {
      prompt: miniMaxH3PromptField,
      reference_image_urls: {
        type: "array",
        maxItems: 9,
        description:
          "HTTP, HTTPS, or OSS reference image URLs (max 9); at least one of reference_image_urls or reference_video_urls must be non-empty. Upstream media restrictions (not inspected locally): JPG/JPEG/PNG/WEBP/HEIC/HEIF, at most 30 MB per image, side length 256-5760 px, and aspect ratio 0.4-2.5",
        items: miniMaxH3MediaAddressItem,
      },
      reference_video_urls: {
        type: "array",
        maxItems: 3,
        description: `HTTP, HTTPS, or OSS reference video URLs (max 3); at least one of reference_image_urls or reference_video_urls must be non-empty. ${miniMaxH3ReferenceClipWindow(MiniMaxH3ReferenceClipDurationMs.video)}; Kie rejects a clip outside the per-file window at submission, so check local media against MiniMaxH3ReferenceClipDurationMs.video. Other upstream media restrictions (not inspected locally): MP4/MOV with H.264/H.265 video and AAC/MP3 audio, at most 50 MB per file, side length 256-5760 px, aspect ratio 0.4-2.5, and frame rate 23.976-60 fps`,
        items: miniMaxH3MediaAddressItem,
      },
      reference_audio_urls: {
        type: "array",
        maxItems: 3,
        description: `HTTP, HTTPS, or OSS reference audio URLs (max 3); audio cannot be the sole reference and must accompany an image or video. ${miniMaxH3ReferenceClipWindow(MiniMaxH3ReferenceClipDurationMs.audio)}, as documented upstream but not yet observed at runtime; check local media against MiniMaxH3ReferenceClipDurationMs.audio. Other upstream media restrictions (not inspected locally): WAV/MP3, at most 15 MB per file`,
        items: miniMaxH3MediaAddressItem,
      },
      aspect_ratio: {
        type: "string",
        enum: MiniMaxH3ReferenceAspectRatioSchema.options,
        default: "adaptive",
        description:
          "Output aspect ratio; documented upstream default adaptive, not synthesized locally when omitted",
      },
      duration: miniMaxH3DurationField,
      resolution: miniMaxH3ResolutionField,
    },
  },

  // https://docs.kie.ai/market/minimax-h3/text-to-image
  "minimax-h3/text-to-image": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 5000,
        description:
          "Text prompt (1-5000 characters); Chinese and English are both supported",
      },
      aspect_ratio: {
        type: "string",
        enum: MiniMaxH3ImageAspectRatioSchema.options,
        default: "auto",
        description:
          "Output aspect ratio; documented upstream default auto (the prompt rewriter picks the ratio, or 1:1 with expand_prompt false), not synthesized locally when omitted. Not with width/height",
      },
      resolution: miniMaxH3ImageResolutionField,
      seed: miniMaxH3ImageSeedField,
      expand_prompt: miniMaxH3ImageExpandPromptField,
      output_format: miniMaxH3ImageOutputFormatField,
      width: miniMaxH3ImageWidthField,
      height: miniMaxH3ImageHeightField,
    },
  },

  // https://docs.kie.ai/market/minimax-h3/image-edit
  "minimax-h3/image-edit": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 5000,
        description:
          "Editing instruction (1-5000 characters); refer to the reference images as <Picture 1>, <Picture 2>, ... in image_urls order",
      },
      aspect_ratio: {
        type: "string",
        enum: MiniMaxH3ImageAspectRatioSchema.options,
        default: "auto",
        description:
          "Output aspect ratio; documented upstream default auto (follows the first reference image, any ratio from 1:3 to 3:1), not synthesized locally when omitted. Not with width/height",
      },
      resolution: miniMaxH3ImageResolutionField,
      seed: miniMaxH3ImageSeedField,
      expand_prompt: miniMaxH3ImageExpandPromptField,
      output_format: miniMaxH3ImageOutputFormatField,
      image_urls: {
        type: "array",
        required: true,
        minItems: 1,
        maxItems: 16,
        description:
          "Reference image URLs (1-16 public http(s) URLs; each at most 20 MB and 64 MP; JPG, PNG, WEBP, HEIC or BMP, transparency filled with white). Each one bills 0.5 credits on top of the output image, the first included",
        items: { type: "string" },
      },
      width: miniMaxH3ImageWidthField,
      height: miniMaxH3ImageHeightField,
    },
  },

  // Sources:
  // - https://docs.kie.ai/google/gemini-2-5-pro-tts
  // - https://docs.kie.ai/market/google/gemini-3-1-flash-tts
  "google/gemini-2-5-pro-tts": {
    type: "audio",
    fields: googleGeminiTtsFields,
  },

  "google/gemini-3-1-flash-tts": {
    type: "audio",
    fields: googleGeminiTtsFields,
  },

  // https://docs.kie.ai/market/google/gemini-3-8-flash-tts
  "google/gemini-3-8-flash-tts": {
    type: "audio",
    fields: googleGemini38TtsFields,
  },

  // https://docs.kie.ai/market/google/gemini-3-8-flash-lite-tts
  "google/gemini-3-8-flash-lite-tts": {
    type: "audio",
    fields: googleGemini38TtsFields,
  },

  // Sources:
  // - https://docs.kie.ai/market/google/imagen4
  // - https://docs.kie.ai/market/google/imagen4-fast
  // - https://docs.kie.ai/market/google/imagen4-ultra
  "google/imagen4": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 5000,
        description: "Text prompt describing the image (max 5000 characters)",
      },
      negative_prompt: {
        type: "string",
        maxLength: 5000,
        description:
          "Description of what to discourage in the generated images (max 5000 characters)",
      },
      aspect_ratio: {
        type: "string",
        enum: ["1:1", "16:9", "9:16", "3:4", "4:3", "auto"],
        default: "1:1",
        description: "Aspect ratio of the generated image (default 1:1)",
      },
      seed: {
        type: "string",
        maxLength: 500,
        description:
          "Random seed for reproducible generation (string, max 500 characters)",
      },
    },
  },

  "google/imagen4-fast": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 5000,
        description: "Text prompt describing the image (max 5000 characters)",
      },
      negative_prompt: {
        type: "string",
        maxLength: 5000,
        description:
          "Description of what to discourage in the generated images (max 5000 characters)",
      },
      aspect_ratio: {
        type: "string",
        enum: ["1:1", "16:9", "9:16", "3:4", "4:3", "auto"],
        default: "16:9",
        description: "Aspect ratio of the generated image (default 16:9)",
      },
      seed: {
        type: "integer",
        description: "Random seed for reproducible generation (integer)",
      },
    },
  },

  "google/imagen4-ultra": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 5000,
        description: "Text prompt describing the image (max 5000 characters)",
      },
      negative_prompt: {
        type: "string",
        maxLength: 5000,
        description:
          "Description of what to discourage in the generated images (max 5000 characters)",
      },
      aspect_ratio: {
        type: "string",
        enum: ["1:1", "16:9", "9:16", "3:4", "4:3", "auto"],
        default: "1:1",
        description: "Aspect ratio of the generated image (default 1:1)",
      },
      seed: {
        type: "string",
        maxLength: 500,
        description:
          "Random seed for reproducible generation (string, max 500 characters)",
      },
    },
  },

  // Sources:
  // - https://docs.kie.ai/market/google/nano-banana
  // - https://docs.kie.ai/market/google/nano-banana-edit
  "google/nano-banana": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 20000,
        description: "Image generation prompt (max 20000 characters)",
      },
      output_format: {
        type: "string",
        enum: ["png", "jpeg"],
        default: "png",
        description: "Output image format (default png)",
      },
      aspect_ratio: {
        type: "string",
        enum: [
          "1:1",
          "9:16",
          "16:9",
          "3:4",
          "4:3",
          "3:2",
          "2:3",
          "5:4",
          "4:5",
          "21:9",
          "auto",
        ],
        default: "1:1",
        description: "Aspect ratio of the generated image (default 1:1)",
      },
      image_size: {
        type: "string",
        enum: [
          "1:1",
          "9:16",
          "16:9",
          "3:4",
          "4:3",
          "3:2",
          "2:3",
          "5:4",
          "4:5",
          "21:9",
          "auto",
        ],
        default: "1:1",
        description:
          "Deprecated: use aspect_ratio. Legacy aspect-ratio field still accepted by upstream",
      },
      nsfw_checker: {
        type: "boolean",
        default: false,
        description:
          "When false, content filtering is disabled (documented default false)",
      },
    },
  },

  "google/nano-banana-edit": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 20000,
        description: "Image editing prompt (max 20000 characters)",
      },
      image_urls: {
        type: "array",
        required: true,
        minItems: 1,
        maxItems: 10,
        description:
          "Input image URLs after upload (1-10; jpeg/png/webp, max 10 MB each)",
        items: { type: "string" },
      },
      output_format: {
        type: "string",
        enum: ["png", "jpeg"],
        default: "png",
        description: "Output image format (default png)",
      },
      aspect_ratio: {
        type: "string",
        enum: [
          "1:1",
          "9:16",
          "16:9",
          "3:4",
          "4:3",
          "3:2",
          "2:3",
          "5:4",
          "4:5",
          "21:9",
          "auto",
        ],
        default: "1:1",
        description: "Aspect ratio of the generated image (default 1:1)",
      },
      image_size: {
        type: "string",
        enum: [
          "1:1",
          "9:16",
          "16:9",
          "3:4",
          "4:3",
          "3:2",
          "2:3",
          "5:4",
          "4:5",
          "21:9",
          "auto",
        ],
        default: "1:1",
        description:
          "Deprecated: use aspect_ratio. Legacy aspect-ratio field still accepted by upstream",
      },
    },
  },

  // - https://docs.kie.ai/market/topaz/image-upscale
  // - https://docs.kie.ai/market/topaz/video-upscale
  "topaz/image-upscale": {
    type: "image",
    fields: {
      image_url: {
        type: "string",
        required: true,
        description:
          "URL of the image to upscale (jpeg/png/webp after upload; max 10 MB)",
      },
      upscale_factor: {
        type: "string",
        required: true,
        enum: ["1", "2", "4"],
        default: "2",
        description:
          'Scale factor as the exact string "1", "2", or "4" (documented default "2"; required by upstream)',
      },
    },
  },

  "topaz/video-upscale": {
    type: "video",
    fields: {
      video_url: {
        type: "string",
        required: true,
        description:
          "URL of the video to upscale (mp4/quicktime/mkv after upload; max 50 MB)",
      },
      upscale_factor: {
        type: "string",
        enum: ["1", "2", "4"],
        default: "2",
        description:
          'Scale factor as the exact string "1", "2", or "4" (documented default "2")',
      },
    },
  },

  // https://docs.kie.ai/market/kie/image-upscale
  "kie/image-upscale": {
    type: "image",
    fields: {
      image_url: {
        type: "string",
        required: true,
        description:
          "URL of the image to upscale: one publicly downloadable http(s) JPG, PNG, WEBP or GIF (first frame only), at most 20 MB",
      },
      upscale_factor: {
        type: "string",
        enum: ["1", "2", "4", "8"],
        default: "2",
        description:
          'Multiplies width and height as the exact string "1", "2", "4" or "8" (default "2"); "1" enhances at the same size. The output must stay within 67,108,864 pixels and 16,384 px per side, or KIE answers 422 and charges nothing. Bills one tier by total output pixels: 2K up to 4.19 MP, 4K up to 16.78 MP, 8K up to 67.11 MP',
      },
    },
  },

  // https://docs.kie.ai/market/kie/video-upscale
  "video/upscale": {
    type: "video",
    fields: {
      video_url: {
        type: "string",
        required: true,
        description:
          "URL of the video to upscale: one publicly downloadable http(s) MP4, MOV or MKV, at most 50 MB and 60 s (checked after download, so an over-limit video fails the task)",
      },
      resolution: {
        type: "string",
        enum: ["1080P", "2K", "4K"],
        default: "2K",
        description:
          "Output box, uppercase exactly as shown (default 2K): 1080P 1920x1080, 2K 2560x1440, 4K 3840x2160, rotated for portrait. The source is fitted inside with its aspect ratio kept and nothing cropped. Bills each second of input video: 1080P 1.5 credits, 2K 3, 4K 6",
      },
    },
  },

  // - https://docs.kie.ai/market/infinitalk/from-audio
  "infinitalk/from-audio": {
    type: "video",
    fields: {
      image_url: {
        type: "string",
        required: true,
        description:
          "Portrait image URL (jpeg/png/webp after upload; max 10 MB; resized/center-cropped to aspect ratio)",
      },
      audio_url: {
        type: "string",
        required: true,
        description:
          "Driving audio URL (mpeg/wav/aac/mp4/ogg after upload; max 10 MB)",
      },
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 5000,
        description: "Text prompt guiding video generation (max 5000 chars)",
      },
      resolution: {
        type: "string",
        enum: ["480p", "720p"],
        default: "480p",
        description: "Output video resolution (default 480p)",
      },
      seed: {
        type: "integer",
        minimum: 10000,
        maximum: 1000000,
        description: "Random seed for reproducibility (10000–1000000)",
      },
    },
  },

  // - https://docs.kie.ai/market/z-image/z-image
  "z-image": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 1000,
        description: "Image generation prompt (max 1000 chars)",
      },
      aspect_ratio: {
        type: "string",
        required: true,
        enum: ["1:1", "4:3", "3:4", "16:9", "9:16"],
        default: "1:1",
        description:
          "Output aspect ratio (required by upstream; documented default 1:1)",
      },
      nsfw_checker: {
        type: "boolean",
        default: false,
        description:
          "When false, content filtering is disabled (documented default false)",
      },
    },
  },

  // https://docs.kie.ai/market/flux2/flex-image-to-image
  "flux-2/flex-image-to-image": {
    type: "image",
    fields: {
      input_urls: {
        type: "array",
        required: true,
        minItems: 1,
        maxItems: 8,
        description:
          "Input reference image URLs after upload (1-8; jpeg/png/webp, max 10 MB each)",
        items: { type: "string" },
      },
      prompt: {
        type: "string",
        required: true,
        minLength: 3,
        maxLength: 5000,
        description: "Image generation prompt (3-5000 chars)",
      },
      aspect_ratio: {
        type: "string",
        required: true,
        enum: ["1:1", "4:3", "3:4", "16:9", "9:16", "3:2", "2:3", "auto"],
        description:
          "Output aspect ratio (documented default 1:1; auto matches first input)",
      },
      resolution: {
        type: "string",
        required: true,
        enum: ["1K", "2K"],
        description: "Output resolution (documented default 1K)",
      },
      nsfw_checker: {
        type: "boolean",
        default: false,
        description:
          "When false, content filtering is disabled (documented default false)",
      },
    },
  },

  // https://docs.kie.ai/market/flux2/flex-text-to-image
  "flux-2/flex-text-to-image": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 3,
        maxLength: 5000,
        description: "Image generation prompt (3-5000 chars)",
      },
      aspect_ratio: {
        type: "string",
        required: true,
        enum: ["1:1", "4:3", "3:4", "16:9", "9:16", "3:2", "2:3"],
        description: "Output aspect ratio (documented default 1:1)",
      },
      resolution: {
        type: "string",
        required: true,
        enum: ["1K", "2K"],
        description: "Output resolution (documented default 1K)",
      },
      nsfw_checker: {
        type: "boolean",
        default: false,
        description:
          "When false, content filtering is disabled (documented default false)",
      },
    },
  },

  // https://docs.kie.ai/market/flux2/pro-image-to-image
  "flux-2/pro-image-to-image": {
    type: "image",
    fields: {
      input_urls: {
        type: "array",
        required: true,
        minItems: 1,
        maxItems: 8,
        description:
          "Input reference image URLs after upload (1-8; jpeg/png/webp, max 10 MB each)",
        items: { type: "string" },
      },
      prompt: {
        type: "string",
        required: true,
        minLength: 3,
        maxLength: 5000,
        description: "Image generation prompt (3-5000 chars)",
      },
      aspect_ratio: {
        type: "string",
        required: true,
        enum: ["1:1", "4:3", "3:4", "16:9", "9:16", "3:2", "2:3", "auto"],
        description:
          "Output aspect ratio (documented default 1:1; auto matches first input)",
      },
      resolution: {
        type: "string",
        required: true,
        enum: ["1K", "2K"],
        description: "Output resolution (documented default 1K)",
      },
      nsfw_checker: {
        type: "boolean",
        default: false,
        description:
          "When false, content filtering is disabled (documented default false)",
      },
    },
  },

  // https://docs.kie.ai/market/flux3/klein-text-to-image
  "flux-3/klein-text-to-image": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        minLength: 1,
        maxLength: 5000,
        description:
          "A text description of the image you want to generate (Max length: 5000 characters)",
        required: true,
      },
      aspect_ratio: {
        type: "string",
        enum: [
          "1:1",
          "4:3",
          "3:4",
          "3:2",
          "2:3",
          "16:9",
          "9:16",
          "21:9",
          "9:21",
        ],
        default: "1:1",
        description:
          "Aspect ratio of the generated image\nOptions: 1:1; 4:3; 3:4; 3:2; 2:3; 16:9; 9:16; 21:9; 9:21",
      },
      resolution: {
        type: "string",
        enum: ["1K", "2K", "4K"],
        default: "1K",
        description: "Resolution of the generated image\nOptions: 1K; 2K; 4K",
      },
      width: {
        type: "integer",
        minimum: 256,
        maximum: 4096,
        description:
          "Image width. Both width and height must be passed at the same time. Aspect ratio must be between 1:2.5 and 2.5:1. Once passed, aspect_ratio and resolution are ignored.",
      },
      height: {
        type: "integer",
        minimum: 256,
        maximum: 4096,
        description:
          "Image height. Both width and height must be passed at the same time. Aspect ratio must be between 1:2.5 and 2.5:1. Once passed, aspect_ratio and resolution are ignored.",
      },
      output_format: {
        type: "string",
        enum: ["png", "jpeg", "webp"],
        default: "png",
        description: "Format of the output image\nOptions: png; jpeg; webp",
      },
      num_images: {
        type: "integer",
        minimum: 1,
        maximum: 4,
        default: 1,
        description: "Number of images to generate",
      },
      seed: {
        type: "integer",
        minimum: 0,
        maximum: 2147483647,
        description: "Random seed",
      },
      enhance_prompt: {
        type: "boolean",
        enum: [true, false],
        default: true,
        description:
          "Rewrites the prompt into a fuller description before generating, which noticeably improves quality. Enabled by default (also when the parameter is omitted); pass false to turn it off. Applies to both text-to-image and image editing; in editing, the rewrite preserves the intent of the original instruction.",
      },
      nsfw_checker: {
        type: "boolean",
        description:
          "Defaults to false. When false, no additional content filtering is applied and results are returned directly by the model.",
        default: false,
      },
    },
  },
  // https://docs.kie.ai/market/flux3/klein-edit-image
  "flux-3/klein-edit-image": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        minLength: 1,
        maxLength: 5000,
        description:
          "An instruction describing how to edit the image (Max length: 5000 characters)",
        required: true,
      },
      image_urls: {
        type: "array",
        minItems: 1,
        maxItems: 10,
        description:
          "Input images to transform or use as reference (supports up to 10 images) (File URL after upload, not file content; Accepted types: image/jpeg, image/png, image/webp; Max size: 30.0MB)",
        required: true,
        items: {
          type: "string",
          pattern: "^https?://.+",
        },
      },
      aspect_ratio: {
        type: "string",
        enum: [
          "1:1",
          "4:3",
          "3:4",
          "3:2",
          "2:3",
          "16:9",
          "9:16",
          "21:9",
          "9:21",
          "auto",
        ],
        default: "auto",
        description:
          "Aspect ratio of the generated image. Select auto to match the first input image ratio.\nOptions: 1:1; 4:3; 3:4; 3:2; 2:3; 16:9; 9:16; 21:9; 9:21; auto",
      },
      resolution: {
        type: "string",
        enum: ["1K", "2K", "4K"],
        default: "1K",
        description: "Resolution of the generated image\nOptions: 1K; 2K; 4K",
      },
      width: {
        type: "integer",
        minimum: 256,
        maximum: 4096,
        description:
          "Width of the generated image. Both width and height must be passed at the same time. Must be an integer between 256 and 4096. The aspect ratio (width:height) must be between 1:2.5 and 2.5:1. Once passed, aspect_ratio and resolution are ignored.",
      },
      height: {
        type: "integer",
        minimum: 256,
        maximum: 4096,
        description:
          "Height of the generated image. Both width and height must be passed at the same time. Must be an integer between 256 and 4096. The aspect ratio (width:height) must be between 1:2.5 and 2.5:1. Once passed, aspect_ratio and resolution are ignored.",
      },
      output_format: {
        type: "string",
        enum: ["png", "jpeg", "webp"],
        default: "png",
        description: "Format of the output image\nOptions: png; jpeg; webp",
      },
      num_images: {
        type: "integer",
        minimum: 1,
        maximum: 4,
        default: 1,
        description: "Number of images to generate",
      },
      seed: {
        type: "integer",
        minimum: 0,
        maximum: 2147483647,
        description: "Random seed",
      },
      enhance_prompt: {
        type: "boolean",
        enum: [true, false],
        default: true,
        description:
          "Rewrites the prompt into a fuller description before generating, which noticeably improves quality. Enabled by default (also when the parameter is omitted); pass false to turn it off. Applies to both text-to-image and image editing; in editing, the rewrite preserves the intent of the original instruction.",
      },
      nsfw_checker: {
        type: "boolean",
        description:
          "Defaults to false. When false, no additional content filtering is applied and results are returned directly by the model.",
        default: false,
      },
    },
  },

  // https://docs.kie.ai/market/flux2/pro-text-to-image
  "flux-2/pro-text-to-image": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 3,
        maxLength: 5000,
        description: "Image generation prompt (3-5000 chars)",
      },
      aspect_ratio: {
        type: "string",
        required: true,
        enum: ["1:1", "4:3", "3:4", "16:9", "9:16", "3:2", "2:3"],
        description: "Output aspect ratio (documented default 1:1)",
      },
      resolution: {
        type: "string",
        required: true,
        enum: ["1K", "2K"],
        description: "Output resolution (documented default 1K)",
      },
      nsfw_checker: {
        type: "boolean",
        default: false,
        description:
          "When false, content filtering is disabled (documented default false)",
      },
    },
  },

  // - https://docs.kie.ai/market/ideogram/v3-text-to-image
  // - https://docs.kie.ai/market/ideogram/v3-edit
  // - https://docs.kie.ai/market/ideogram/v3-remix
  // - https://docs.kie.ai/market/ideogram/character
  // - https://docs.kie.ai/market/ideogram/character-edit
  // - https://docs.kie.ai/market/ideogram/character-remix
  "ideogram/v3-text-to-image": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 5000,
        description: "Description of the image to generate (max 5000 chars)",
      },
      rendering_speed: {
        type: "string",
        enum: ["TURBO", "BALANCED", "QUALITY"],
        description: "Rendering speed (documented default BALANCED)",
      },
      style: {
        type: "string",
        enum: ["AUTO", "GENERAL", "REALISTIC", "DESIGN"],
        description: "Style type; cannot be used with style_codes",
      },
      expand_prompt: {
        type: "boolean",
        description: "Whether MagicPrompt should enhance the prompt",
      },
      image_size: {
        type: "string",
        enum: [
          "square",
          "square_hd",
          "portrait_4_3",
          "portrait_16_9",
          "landscape_4_3",
          "landscape_16_9",
        ],
        description: "Resolution of the generated image",
      },
      seed: {
        type: "integer",
        description: "Seed for the random number generator",
      },
      negative_prompt: {
        type: "string",
        maxLength: 5000,
        description:
          "What to exclude from the image (max 5000 chars; prompt wins conflicts)",
      },
    },
  },

  "ideogram/v3-edit": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 5000,
        description: "Prompt to fill the masked region (max 5000 chars)",
      },
      image_url: {
        type: "string",
        required: true,
        description:
          "Source image URL (jpeg/png/webp after upload; max 10 MB; must match mask dimensions)",
      },
      mask_url: {
        type: "string",
        required: true,
        description:
          "Mask image URL (jpeg/png/webp after upload; max 10 MB; must match image dimensions)",
      },
      rendering_speed: {
        type: "string",
        enum: ["TURBO", "BALANCED", "QUALITY"],
        default: "BALANCED",
        description: "Rendering speed (documented default BALANCED)",
      },
      expand_prompt: {
        type: "boolean",
        default: true,
        description:
          "Whether MagicPrompt should enhance the prompt (documented default true)",
      },
      seed: {
        type: "integer",
        description: "Seed for the random number generator",
      },
    },
  },

  "ideogram/v3-remix": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 5000,
        description: "Prompt to remix the image with (max 5000 chars)",
      },
      image_url: {
        type: "string",
        required: true,
        description:
          "Image URL to remix (jpeg/png/webp after upload; max 10 MB)",
      },
      rendering_speed: {
        type: "string",
        enum: ["TURBO", "BALANCED", "QUALITY"],
        description: "Rendering speed",
      },
      style: {
        type: "string",
        enum: ["AUTO", "GENERAL", "REALISTIC", "DESIGN"],
        description: "Style type; cannot be used with style_codes",
      },
      expand_prompt: {
        type: "boolean",
        description: "Whether MagicPrompt should enhance the prompt",
      },
      image_size: {
        type: "string",
        enum: [
          "square",
          "square_hd",
          "portrait_4_3",
          "portrait_16_9",
          "landscape_4_3",
          "landscape_16_9",
        ],
        description: "Resolution of the generated image",
      },
      num_images: {
        type: "string",
        enum: ["1", "2", "3", "4"],
        description: 'Number of images as the exact string "1"–"4"',
      },
      seed: {
        type: "integer",
        description: "Seed for the random number generator",
      },
      strength: {
        type: "number",
        minimum: 0.01,
        maximum: 1,
        description: "Strength of the input image in the remix (0.01–1)",
      },
      negative_prompt: {
        type: "string",
        maxLength: 5000,
        description:
          "What to exclude from the image (max 5000 chars; prompt wins conflicts)",
      },
    },
  },

  "ideogram/character": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 5000,
        description: "Prompt describing the character scene (max 5000 chars)",
      },
      reference_image_urls: {
        type: "array",
        required: true,
        description:
          "Character reference image URLs (only first used; jpeg/png/webp; max 10 MB total)",
      },
      rendering_speed: {
        type: "string",
        enum: ["TURBO", "BALANCED", "QUALITY"],
        default: "BALANCED",
        description: "Rendering speed (documented default BALANCED)",
      },
      style: {
        type: "string",
        enum: ["AUTO", "REALISTIC", "FICTION"],
        default: "AUTO",
        description:
          "Style type; cannot be used with style_codes (documented default AUTO)",
      },
      expand_prompt: {
        type: "boolean",
        description: "Whether MagicPrompt should enhance the prompt",
      },
      num_images: {
        type: "string",
        enum: ["1", "2", "3", "4"],
        default: "1",
        description: 'Number of images as the exact string "1"–"4"',
      },
      image_size: {
        type: "string",
        enum: [
          "square",
          "square_hd",
          "portrait_4_3",
          "portrait_16_9",
          "landscape_4_3",
          "landscape_16_9",
        ],
        default: "square_hd",
        description: "Resolution of the generated image",
      },
      seed: {
        type: "integer",
        description: "Seed for the random number generator",
      },
      negative_prompt: {
        type: "string",
        maxLength: 5000,
        description:
          "What to exclude from the image (max 5000 chars; prompt wins conflicts)",
      },
    },
  },

  "ideogram/character-edit": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 5000,
        description: "Prompt to fill the masked region (max 5000 chars)",
      },
      image_url: {
        type: "string",
        required: true,
        description:
          "Source image URL (jpeg/png/webp after upload; max 10 MB; must match mask dimensions)",
      },
      mask_url: {
        type: "string",
        required: true,
        description:
          "Mask image URL (jpeg/png/webp after upload; max 10 MB; must match image dimensions)",
      },
      reference_image_urls: {
        type: "array",
        required: true,
        description:
          "Character reference image URLs (only first used; jpeg/png/webp; max 10 MB total)",
      },
      rendering_speed: {
        type: "string",
        enum: ["TURBO", "BALANCED", "QUALITY"],
        default: "BALANCED",
        description: "Rendering speed (documented default BALANCED)",
      },
      style: {
        type: "string",
        enum: ["AUTO", "REALISTIC", "FICTION"],
        default: "AUTO",
        description:
          "Style type; cannot be used with style_codes (documented default AUTO)",
      },
      expand_prompt: {
        type: "boolean",
        description: "Whether MagicPrompt should enhance the prompt",
      },
      num_images: {
        type: "string",
        enum: ["1", "2", "3", "4"],
        default: "1",
        description: 'Number of images as the exact string "1"–"4"',
      },
      seed: {
        type: "integer",
        description: "Seed for the random number generator",
      },
    },
  },

  "ideogram/character-remix": {
    type: "image",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 5000,
        description: "Prompt to remix the image with (max 5000 chars)",
      },
      image_url: {
        type: "string",
        required: true,
        description:
          "Image URL to remix (jpeg/png/webp after upload; max 10 MB)",
      },
      reference_image_urls: {
        type: "array",
        required: true,
        description:
          "Character reference image URLs (only first used; jpeg/png/webp; max 10 MB total)",
      },
      rendering_speed: {
        type: "string",
        enum: ["TURBO", "BALANCED", "QUALITY"],
        default: "BALANCED",
        description: "Rendering speed (documented default BALANCED)",
      },
      style: {
        type: "string",
        enum: ["AUTO", "REALISTIC", "FICTION"],
        default: "AUTO",
        description:
          "Style type; cannot be used with style_codes (documented default AUTO)",
      },
      expand_prompt: {
        type: "boolean",
        description: "Whether MagicPrompt should enhance the prompt",
      },
      image_size: {
        type: "string",
        enum: [
          "square",
          "square_hd",
          "portrait_4_3",
          "portrait_16_9",
          "landscape_4_3",
          "landscape_16_9",
        ],
        default: "square_hd",
        description: "Resolution of the generated image",
      },
      num_images: {
        type: "string",
        enum: ["1", "2", "3", "4"],
        default: "1",
        description: 'Number of images as the exact string "1"–"4"',
      },
      seed: {
        type: "integer",
        description: "Seed for the random number generator",
      },
      strength: {
        type: "number",
        minimum: 0.1,
        maximum: 1,
        default: 0.8,
        description: "Strength of the input image in the remix (0.1–1)",
      },
      negative_prompt: {
        type: "string",
        maxLength: 500,
        description:
          "What to exclude from the image (max 500 chars on character-remix)",
      },
      image_urls: {
        type: "array",
        description:
          "Style reference image URLs (jpeg/png/webp; max 10 MB total)",
      },
      reference_mask_urls: {
        type: "string",
        description:
          "Character-reference mask URL (OpenAPI types as string; only first mask used)",
      },
    },
  },

  // https://docs.kie.ai/market/hailuo/02-image-to-video-pro
  "hailuo/02-image-to-video-pro": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 1500,
        description: "Text prompt describing the desired video animation",
      },
      image_url: {
        type: "string",
        required: true,
        description:
          "Input image to animate (file URL after upload; jpeg/png/webp, max 10 MB)",
      },
      end_image_url: {
        type: "string",
        description:
          "Optional last-frame image URL after upload (jpeg/png/webp, max 10 MB)",
      },
      prompt_optimizer: {
        type: "boolean",
        description: "Whether to use the model's prompt optimizer",
      },
      nsfw_checker: {
        type: "boolean",
        default: false,
        description:
          "When false, content filtering is disabled (documented default false)",
      },
    },
  },

  // https://docs.kie.ai/market/hailuo/02-image-to-video-standard
  "hailuo/02-image-to-video-standard": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 1500,
        description: "Text prompt describing the video to generate",
      },
      image_url: {
        type: "string",
        required: true,
        description:
          "First-frame image URL after upload (jpeg/png/webp, max 10 MB)",
      },
      end_image_url: {
        type: "string",
        description:
          "Optional last-frame image URL after upload (jpeg/png/webp, max 10 MB)",
      },
      duration: {
        type: "string",
        enum: ["6", "10"],
        default: "10",
        description:
          'Video duration in seconds as a string enum ("6" or "10"; documented default "10")',
      },
      resolution: {
        type: "string",
        enum: ["512P", "768P"],
        default: "768P",
        description: "Output resolution (documented default 768P)",
      },
      prompt_optimizer: {
        type: "boolean",
        description: "Whether to use the model's prompt optimizer",
      },
      nsfw_checker: {
        type: "boolean",
        default: false,
        description:
          "When false, content filtering is disabled (documented default false)",
      },
    },
  },

  // https://docs.kie.ai/market/hailuo/02-text-to-video-pro
  "hailuo/02-text-to-video-pro": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 1500,
        description: "Text prompt for video generation",
      },
      prompt_optimizer: {
        type: "boolean",
        description: "Whether to use the model's prompt optimizer",
      },
      nsfw_checker: {
        type: "boolean",
        default: false,
        description:
          "When false, content filtering is disabled (documented default false)",
      },
    },
  },

  // https://docs.kie.ai/market/hailuo/02-text-to-video-standard
  "hailuo/02-text-to-video-standard": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 1500,
        description: "Text description for video generation",
      },
      duration: {
        type: "string",
        enum: ["6", "10"],
        default: "6",
        description:
          'Video duration in seconds as a string enum ("6" or "10"; documented default "6")',
      },
      prompt_optimizer: {
        type: "boolean",
        description: "Whether to use the model's prompt optimizer",
      },
      nsfw_checker: {
        type: "boolean",
        default: false,
        description:
          "When false, content filtering is disabled (documented default false)",
      },
    },
  },

  // https://docs.kie.ai/market/hailuo/2-3-image-to-video-pro
  "hailuo/2-3-image-to-video-pro": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 5000,
        description: "Text prompt describing the desired video animation",
      },
      image_url: {
        type: "string",
        required: true,
        description:
          "Input image to animate (file URL after upload; jpeg/png/webp, max 10 MB)",
      },
      duration: {
        type: "string",
        enum: ["6", "10"],
        default: "6",
        description:
          'Video duration in seconds as a string enum ("6" or "10"; documented default "6"; 10s unsupported at 1080P)',
      },
      resolution: {
        type: "string",
        enum: ["768P", "1080P"],
        default: "768P",
        description: "Output resolution (documented default 768P)",
      },
      nsfw_checker: {
        type: "boolean",
        default: false,
        description:
          "When false, content filtering is disabled (documented default false)",
      },
    },
  },

  // https://docs.kie.ai/market/hailuo/2-3-image-to-video-standard
  "hailuo/2-3-image-to-video-standard": {
    type: "video",
    fields: {
      prompt: {
        type: "string",
        required: true,
        minLength: 1,
        maxLength: 5000,
        description: "Text prompt describing the desired video animation",
      },
      image_url: {
        type: "string",
        required: true,
        description:
          "Input image to animate (file URL after upload; jpeg/png/webp, max 10 MB)",
      },
      duration: {
        type: "string",
        enum: ["6", "10"],
        default: "6",
        description:
          'Video duration in seconds as a string enum ("6" or "10"; documented default "6"; 10s unsupported at 1080P)',
      },
      resolution: {
        type: "string",
        enum: ["768P", "1080P"],
        default: "768P",
        description: "Output resolution (documented default 768P)",
      },
      nsfw_checker: {
        type: "boolean",
        default: false,
        description:
          "When false, content filtering is disabled (documented default false)",
      },
    },
  },
};
