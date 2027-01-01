/**
 * The frontier registry is a committed leaderboard snapshot, one directory
 * per task type. Mapped endpoints have to keep resolving, every board is
 * pinned, the derived r2v list has to match its sources, and the generated
 * registry and docs/frontier.md have to match a fresh render. Nothing here
 * contacts the network.
 */
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import type { ZodType } from "zod";
import { describe, expect, it } from "vitest";
import {
  FRONTIER,
  FRONTIER_TYPES,
  FRONTIER_TYPE_CODES,
  PRICING,
  formatFrontierScore,
  frontier,
  frontierType,
} from "@apicity/cost";
import {
  NunchuxAlibabaVideoSynthesisRequestSchema,
  NunchuxBytedanceGenerationTasksRequestSchema,
  NunchuxBytedanceV2GenerationTasksRequestSchema,
  NunchuxSeedream55RequestSchema,
  NunchuxGoogleInteractionsRequestSchema,
  NunchuxGoogleV2InteractionsRequestSchema,
  NunchuxMinimaxVideoGenerationRequestSchema,
  NunchuxKlingImage4RequestSchema,
  NunchuxKling4OmniVideoRequestSchema,
  NunchuxKling4FlashOmniVideoRequestSchema,
  NunchuxVideosGenerationsRequestSchema,
  NunchuxOpenAiImagesEditsRequestSchema,
  NunchuxOpenAiImagesGenerationsRequestSchema,
} from "@apicity/nunchux";
import { createFal } from "@apicity/fal";
import {
  FalMurekaApiGenerateInstrumentalRequestSchema,
  FalMurekaApiGenerateSongRequestSchema,
  FalXaiGrokVoiceRequestSchema,
} from "@apicity/fal/zod";
import {
  GOOGLE_INTERACTION_MODELS,
  GOOGLE_TRANSCRIBE_MODELS,
  GOOGLE_TTS_MODELS,
  GoogleBidiGenerateContentSetupMessageSchema,
  GoogleGenerateContentRequestSchema,
  GoogleInteractionCreateRequestSchema,
  GoogleLiveModelSchema,
  googleLiveModelName,
} from "@apicity/google";
import { createWaveSpeed } from "@apicity/wavespeed";
import { BachVideoV2RequestSchema } from "@apicity/bach";
import { GoogleFlowVideosRequestSchema } from "@apicity/googleflow/zod";
import {
  SunoGenerateRequestSchema,
  SunoMusicGenerateRequestSchema,
  SunoMusicModelSchema,
  VeoGenerateRequestSchema,
} from "@apicity/kie/zod";
import {
  MACHGEN_IMAGE_MODELS,
  MACHGEN_SPEECH_SURFACES,
  MACHGEN_VIDEO_GRIDS,
  MACHGEN_VIDEO_MODEL_TASK_TYPES,
} from "@apicity/machgen";
import {
  OpenAiLiveModelSchema,
  OpenAiLiveSessionCreateRequestSchema,
  OpenAiLiveSessionStartEventSchema,
  OpenAiRealtimeClientSecretRequestSchema,
} from "@apicity/openai/zod";
import {
  XAI_GROK_IMAGINE_VIDEO,
  XAI_GROK_IMAGINE_VIDEO_1_5,
  XaiRealtimeClientSecretRequestSchema,
  XaiSttModelSchema,
  XaiSttStreamingParamsSchema,
  XaiVideoGenerateRequestSchema,
} from "@apicity/xai/zod";
import {
  AlibabaFunAsrRealtimeModelSchema,
  AlibabaInferenceRunTaskRequestSchema,
  AlibabaLiveParamsSchema,
  AlibabaQwenAsrMessageModelSchema,
  AlibabaQwenAsrStreamingModelSchema,
  AlibabaQwenAudioAsrModelSchema,
  AlibabaQwenAudioAsrRequestSchema,
  AlibabaQwenAudioLiveModelSchema,
  AlibabaQwenAudioRealtimeModelSchema,
  AlibabaQwenAudioTtsModelSchema,
  AlibabaRealtimeParamsSchema,
  AlibabaSpeechSynthesizerRequestSchema,
  AlibabaVideoSynthesisRequestSchema,
} from "@apicity/alibaba/zod";
import {
  ElevenLabsComposeMusicRequestSchema,
  ElevenLabsCreateRealtimeClientSecretRequestSchema,
  ElevenLabsRealtimeModelSchema,
  ElevenLabsSpeechToTextRealtimeModelSchema,
  ElevenLabsSpeechToTextRealtimeParamsSchema,
  ElevenLabsSpeechToTextRequestSchema,
  ElevenLabsTextToSpeechRequestSchema,
} from "@apicity/elevenlabs/zod";
import { resolveEndpointFn } from "../../packages/cli/src/registry";
import {
  zodToJsonSchema,
  type JsonSchema,
} from "../../packages/cli/src/schema";
import {
  formatFrontierPrice,
  frontierPrice,
} from "../../packages/provider/cost/src/frontier/price";
import { modelInputSchemas } from "../../packages/provider/kie/src/model-schemas";
import { connectElevenLabsRealtime } from "../../packages/provider/elevenlabs/src/realtime";
import { connectXaiRealtime } from "../../packages/provider/xai/src/realtime";
import {
  DOCS_PATH,
  ENDPOINT_DOCS_PATH,
  FRONTIER_DATA_PATH,
  FRONTIER_METRICS,
  TYPE_IDENTITY,
  catalogProblems,
  derivedProblems,
  endpointMapProblems,
  loadEndpointDocRows,
  loadFrontierModel,
  metricsSentence,
  providerSourceText,
  renderFrontierDocument,
  renderFrontierModule,
  resolutionProblems,
  snapshotProblems,
  sourceHasExactUrl,
  structuralProblems,
  textCarriesTypeKeyword,
} from "../../scripts/lib/frontier-models.mjs";
import { repoRoot } from "../../scripts/lib/provider-scope.mjs";

const KIE_IMAGE_FIELDS = [
  "image_urls",
  "first_frame_url",
  "image_url",
  "start_image_url",
  "first_frame",
] as const;

/** Image inputs on a KIE image model. Size and count fields are not inputs. */
const KIE_IMAGE_INPUT_FIELDS = [
  "image",
  "image_input",
  "image_url",
  "image_urls",
  "input_urls",
  "reference_image_urls",
] as const;

const T2I_SEED: ReadonlyArray<readonly [number, string, string, number]> = [
  [1, "GPT Image 2.6 Sunburst (max)", "OpenAI", 1265],
  [2, "GPT Image 2.6 Flare (max)", "OpenAI", 1229],
  [3, "GPT Image 2.5 Sunburst (max)", "OpenAI", 1229],
  [4, "GPT Image 2.5 Flare (max)", "OpenAI", 1214],
  [5, "Nano Banana 3", "Google", 1214],
  [6, "MAI-Image-2.7", "Microsoft AI", 1206],
  [7, "GPT Image 2 (high)", "OpenAI", 1200],
  [8, "Qwen-Image-3.5", "Alibaba", 1190],
  [9, "Muse Image 2", "Meta", 1186],
  [10, "FLUX 3.1 Image (Fast)", "Black Forest Labs", 1185],
];

const T2V_SEED: ReadonlyArray<readonly [number, string, string, number]> = [
  [1, "Kling 4.5 Preview", "KlingAI", 1270],
  [2, "Muse Video 2 (720p)", "Meta", 1262],
  [3, "Dreamina Seedance 2.6", "ByteDance Seed", 1236],
  [4, "PixVerse V7", "PixVerse", 1207],
  [5, "HappyWan", "Alibaba", 1195],
  [6, "Agnes Video 3.0 Preview", "Sapiens AI", 1175],
  [7, "Utopai X", "Utopai Studios", 1173],
  [8, "Wan 3.0", "Alibaba", 1169],
  [9, "MiniMax H3 (768p)", "MiniMax", 1161],
  [10, "Hyperflow H3", "Video Rebirth", 1155],
];

const I2V_SEED: ReadonlyArray<readonly [number, string, string, number]> = [
  [1, "Kling 4.5 Preview", "KlingAI", 1246],
  [2, "Dreamina Seedance 2.6", "ByteDance Seed", 1217],
  [3, "PixVerse V7", "PixVerse", 1186],
  [4, "Muse Video 2 (720p)", "Meta", 1185],
  [5, "HappyWan", "Alibaba", 1184],
  [6, "Dreamina Seedance 2.5", "ByteDance Seed", 1158],
  [7, "MAGI-2", "Sand.ai", 1156],
  [8, "Bach 1.0 Pro", "Video Rebirth", 1150],
  [9, "Utopai X", "Utopai Studios", 1149],
  [10, "Dreamina Seedance 2.0", "ByteDance Seed", 1139],
];

const V2V_SEED: ReadonlyArray<readonly [number, string, string, number]> = [
  [1, "Muse Video 2 (720p)", "Meta", 1256],
  [2, "HappyWan", "Alibaba", 1244],
  [3, "Dreamina Seedance 2.6", "ByteDance Seed", 1218],
  [4, "Wan 3.0", "Alibaba", 1218],
  [5, "Bach 1.0 Pro", "Video Rebirth", 1209],
  [6, "Gemini Omni Flash 1.2", "Google", 1178],
  [7, "Dreamina Seedance 2.5", "ByteDance Seed", 1168],
  [8, "FLUX 3.1 (Quality)", "Black Forest Labs", 1167],
  [9, "Hyperflow H3", "Video Rebirth", 1165],
  [10, "Gemini Omni Flash 1.1", "Google", 1156],
];

/**
 * Derived: each Elo is the better of the model's t2v and i2v Elos. Equal
 * Elos keep source order, the t2v model first.
 */
const R2V_SEED: ReadonlyArray<readonly [number, string, string, number]> = [
  [1, "Kling 4.5 Preview", "KlingAI", 1270],
  [2, "Muse Video 2 (720p)", "Meta", 1262],
  [3, "Dreamina Seedance 2.6", "ByteDance Seed", 1236],
  [4, "PixVerse V7", "PixVerse", 1207],
  [5, "HappyWan", "Alibaba", 1195],
  [6, "Wan 3.0", "Alibaba", 1169],
  [7, "MiniMax H3 (768p)", "MiniMax", 1161],
  [8, "Dreamina Seedance 2.5", "ByteDance Seed", 1158],
  [9, "MAGI-2", "Sand.ai", 1156],
  [10, "Hyperflow H3", "Video Rebirth", 1155],
];
const I2V_UNMAPPED = ["Utopai X"];

const TTS_SEED: ReadonlyArray<readonly [number, string, string, number]> = [
  [1, "Qwen-Audio-4-TTS", "Alibaba", 1370],
  [2, "Qwen-Audio-3.1-TTS-Plus", "Alibaba", 1366],
  [3, "Mistral Voxtral 3.1 TTS", "Mistral", 1346],
  [4, "Fish Audio S3 Pro", "Fish Audio", 1345],
  [5, "Eleven v4 Turbo", "ElevenLabs", 1344],
  [6, "Eleven v4", "ElevenLabs", 1343],
  [7, "Gradium TTS", "Gradium", 1324],
  [8, "StepAudio 3 TTS", "StepFun", 1309],
  [9, "MOSS-TTS-2.0-Pro-Preview", "MOSS AI", 1309],
  [10, "Lightning V3.1 Pro (Oct 2026)", "Smallest.ai", 1300],
];
const TTS_UNMAPPED = [
  "Mistral Voxtral 3.1 TTS",
  "Gradium TTS",
  "StepAudio 3 TTS",
  "MOSS-TTS-2.0-Pro-Preview",
  "Lightning V3.1 Pro (Oct 2026)",
];

const TTS_CLONE_SEED: ReadonlyArray<readonly [number, string, string, number]> =
  [
    [1, "Qwen-Audio-4-TTS", "Alibaba", 1274],
    [2, "MOSS-TTS-2.0-Pro-Preview", "MOSS AI", 1245],
    [3, "Seed TTS 3.0", "ByteDance Seed", 1235],
    [4, "Qwen-Audio-3.1-TTS-Flash", "Alibaba", 1221],
    [5, "Qwen-Audio-3.1-TTS-Plus", "Alibaba", 1214],
    [6, "HeyGen Voice", "HeyGen", 1190],
    [7, "HeyGen Voice Turbo", "HeyGen", 1188],
    [8, "Simba 3.5", "SpeechifyAI", 1184],
    [9, "Fish Audio S3 Pro", "Fish Audio", 1172],
    [10, "Mistral Voxtral 3.1 TTS", "Mistral", 1164],
  ];
const TTS_CLONE_UNMAPPED = [
  "MOSS-TTS-2.0-Pro-Preview",
  "Seed TTS 3.0",
  "Simba 3.5",
  "Fish Audio S3 Pro",
  "Mistral Voxtral 3.1 TTS",
];

const MUSIC_VOCAL_SEED: ReadonlyArray<
  readonly [number, string, string, number]
> = [
  [1, "Mureka V9.6", "Mureka", 1167],
  [2, "ACE Music v1", "ACE Studio", 1155],
  [3, "Suno v6.1", "Suno", 1150],
  [4, "Suno v6", "Suno", 1149],
  [5, "Suno v6-mini", "Suno", 1137],
  [6, "Suno v6.1-wild", "Suno", 1102],
  [7, "Mureka V9.5", "Mureka", 1101],
  [8, "Migu Music v1.0", "Migu", 1087],
  [9, "Mureka V9", "Mureka", 1062],
  [10, "Lyria 3.5", "Google", 1054],
];
const MUSIC_VOCAL_UNMAPPED = ["Migu Music v1.0"];

const MUSIC_INSTRUMENTAL_SEED: ReadonlyArray<
  readonly [number, string, string, number]
> = [
  [1, "Suno v6.1", "Suno", 1148],
  [2, "Suno v6", "Suno", 1147],
  [3, "Mureka V9.6", "Mureka", 1141],
  [4, "Suno v6-mini", "Suno", 1108],
  [5, "Suno v6.1-wild", "Suno", 1092],
  [6, "Mureka V9.5", "Mureka", 1080],
  [7, "Mureka V9", "Mureka", 1077],
  [8, "Lyria 3 Pro", "Google", 1074],
  [9, "Lyria 3.5", "Google", 1071],
  [10, "Lyria 4", "Google", 1070],
];
const MUSIC_INSTRUMENTAL_UNMAPPED: string[] = [];

const STT_SEED: ReadonlyArray<readonly [number, string, string, number]> = [
  [1, "Qwen-Audio-4-ASR", "Alibaba", 1.58],
  [2, "Seed ASR 2.5", "ByteDance Seed", 1.59],
  [3, "Fun-Realtime-ASR-preview", "Alibaba", 1.67],
  [4, "Scribe v3", "ElevenLabs", 1.87],
  [5, "MAI-Transcribe-2.5", "Microsoft AI", 1.88],
  [6, "Xing Audio ASR", "China Telecom AI", 1.93],
  [7, "Mistral Voxtral Small Transcribe 3.1", "Mistral", 1.96],
  [8, "MAI-Transcribe-2", "Microsoft AI", 1.97],
  [9, "Zoom Scribe V2.1 Pro", "Zoom", 1.98],
  [10, "Mistral Voxtral Mini Transcribe 3.1", "Mistral", 1.98],
];
const STT_UNMAPPED = [
  "Seed ASR 2.5",
  "MAI-Transcribe-2.5",
  "Xing Audio ASR",
  "Mistral Voxtral Small Transcribe 3.1",
  "Zoom Scribe V2.1 Pro",
  "Mistral Voxtral Mini Transcribe 3.1",
];

const STT_STREAMING_SEED: ReadonlyArray<
  readonly [number, string, string, number]
> = [
  [1, "Qwen-Audio-4-ASR-Streaming-Preview", "Alibaba Cloud", 1.87],
  [2, "Zoom Scribe V2.1 Pro Live", "Zoom", 2.2],
  [3, "MAI-Transcribe-2-Streaming", "Microsoft AI", 2.33],
  [4, "Gemini Transcribe Live 1", "Google", 2.43],
  [5, "Grok Voice Transcribe 2.0 (Streaming)", "SpaceXAI", 2.54],
  [6, "ElevenLabs Scribe v3 Live", "ElevenLabs", 2.66],
  [7, "Gemini 3.5 Transcribe Live", "Google", 2.68],
  [8, "Rumble-2 Realtime", "Reson8", 2.71],
  [9, "Muse Voice Transcribe", "Meta", 2.9],
  [10, "Cartesia Ink Preview (external endpoints)", "Cartesia", 2.91],
];
const STT_STREAMING_UNMAPPED = STT_STREAMING_SEED.map(
  ([, model]) => model
).filter(
  (model) =>
    model !== "Qwen-Audio-4-ASR-Streaming-Preview" &&
    model !== "MAI-Transcribe-2-Streaming" &&
    model !== "Gemini Transcribe Live 1" &&
    model !== "Grok Voice Transcribe 2.0 (Streaming)" &&
    model !== "ElevenLabs Scribe v3 Live" &&
    model !== "Gemini 3.5 Transcribe Live"
);

const S2S_SEED: ReadonlyArray<readonly [number, string, string, number]> = [
  [1, "Gemini Live Duplex 1 (Medium)", "Google", 90.9],
  [2, "Phonic 1.1 (High)", "Phonic", 90.2],
  [3, "Gemini Live 1 (High)", "Google", 89.6],
  [4, "Qwen Audio 4 Live (alpha)", "Alibaba Cloud", 88.9],
  [5, "GPT-Live-1.2 (Astra, high)", "OpenAI", 88.3],
  [6, "Muse Realtime Voice", "Meta", 86.6],
  [7, "Grok Voice 3.0", "SpaceXAI", 85.5],
  [8, "Realtime1-Mini", "Fish Audio", 84.9],
  [9, "Eleven Realtime v1 Max", "ElevenLabs", 80.2],
];
const S2S_UNMAPPED = [
  "Gemini Live Duplex 1 (Medium)",
  "Phonic 1.1 (High)",
  "Gemini Live 1 (High)",
  "Muse Realtime Voice",
  "Realtime1-Mini",
];

/**
 * ElevenLabs music ids the compose schema lists by name. The schema's alias
 * hatch also accepts any versioned `music_vN` id, which is a grammar, not
 * evidence that ElevenLabs serves that id, so the frontier registry reads
 * only the listed ones.
 */
const ELEVENLABS_MUSIC_MODELS = new Set<string>(
  ElevenLabsComposeMusicRequestSchema.shape.model_id.unwrap().options[0].options
);

/**
 * ElevenLabs STT ids the speech-to-text schema lists by name. The schema's
 * alias hatch accepts any versioned `scribe_vN` id, which is a grammar, not
 * evidence that ElevenLabs serves or prices that id, so the frontier registry
 * reads only the listed ones.
 */
const ELEVENLABS_STT_MODELS = new Set<string>(
  ElevenLabsSpeechToTextRequestSchema.shape.model_id.options[0].options
);

/**
 * Alibaba Fun-ASR-Realtime ids listed by name in the DashScope inference
 * schema. Its alias hatch accepts dated snapshots and variants matching the
 * family grammar, so the frontier registry checks only the listed ones.
 */
const ALIBABA_FUN_ASR_REALTIME_MODELS = new Set<string>(
  AlibabaFunAsrRealtimeModelSchema.options[0].options
);

// Keep only listed Qwen ASR ids. A matching alias alone is insufficient
// evidence that DashScope serves a streaming model.
const ALIBABA_QWEN_ASR_MODELS = new Set<string>([
  ...AlibabaQwenAsrMessageModelSchema.options[0].options,
  ...AlibabaQwenAsrStreamingModelSchema.options[0].options,
]);

/** Listed file-transcription ids; the alias hatch is not evidence either. */
const ALIBABA_QWEN_AUDIO_ASR_MODELS = new Set<string>(
  AlibabaQwenAudioAsrModelSchema.options[0].options
);

/**
 * Gemini Live model ids listed by name in the Vertex Live API schema. Its
 * alias hatch accepts any id in the Gemini grammar, so the frontier registry
 * checks only the listed ones.
 */
const GOOGLE_LIVE_MODELS = new Set<string>(
  GoogleLiveModelSchema.options[0].options
);

/**
 * The Live API overview (read 2026-12-13): the transcribe models return text
 * only, so they belong on stt-streaming; the others answer out loud (s2s).
 */
const isGoogleLiveTranscriber = (modelId: string) =>
  modelId.includes("-transcribe-");

/**
 * xAI STT model ids listed by name in the streaming STT schema. Its alias
 * hatch accepts any non-empty string, so the frontier registry checks only
 * the listed ones.
 */
const XAI_STT_MODELS = new Set<string>(XaiSttModelSchema.options[0].options);

/**
 * ElevenLabs realtime Scribe ids listed by name in the socket's params
 * schema. Its alias hatch accepts the `_realtime` / `_live` grammar, so the
 * frontier registry checks only the listed ones.
 */
const ELEVENLABS_REALTIME_STT_MODELS = new Set<string>(
  ElevenLabsSpeechToTextRealtimeModelSchema.options[0].options
);

/**
 * ElevenLabs ConvAI Realtime s2s ids listed by name in the client_secrets
 * session schema. Its alias hatch accepts future versioned ids, so the
 * frontier registry checks only the listed ones.
 */
const ELEVENLABS_REALTIME_MODELS = new Set<string>(
  ElevenLabsRealtimeModelSchema.options[0].options
);

/**
 * Alibaba Qwen-Audio-TTS ids listed by name in the SpeechSynthesizer schema.
 * Its alias hatch accepts the family grammar, so the frontier registry checks
 * only the listed ones.
 */
const ALIBABA_QWEN_AUDIO_TTS_MODELS = new Set<string>(
  AlibabaQwenAudioTtsModelSchema.options[0].options
);

/**
 * Alibaba Qwen-Audio-Realtime ids listed by name in the realtime socket's
 * params schema. Its alias hatch accepts the family grammar, so the frontier
 * registry checks only the listed ones.
 */
const ALIBABA_QWEN_AUDIO_REALTIME_MODELS = new Set<string>(
  AlibabaQwenAudioRealtimeModelSchema.options[0].options
);

/** Alibaba Qwen-Audio-Live ids listed by name, for the same reason. */
const ALIBABA_QWEN_AUDIO_LIVE_MODELS = new Set<string>(
  AlibabaQwenAudioLiveModelSchema.options[0].options
);

/**
 * Speech-to-speech ids on shared realtime session calls whose model is a free
 * string. Each id is pinned from the upstream realtime spec that serves it on
 * the wrapped endpoint. OpenAI's `gpt-live-1` is deliberately omitted: OpenAI
 * serves it on `v1/live/sessions` and marks `v1/realtime` unsupported, so it
 * resolves through the closed GPT-Live enum on `v1.live.sessions` instead.
 */
const FREE_STRING_S2S_MODELS: ReadonlyArray<{
  provider: string;
  dotPath: string;
  modelId: string;
}> = [
  // https://docs.x.ai/voice-realtime.ws.json (read 2026-12-11) enumerates
  // `grok-voice-3.0` on wss://api.x.ai/v1/realtime; browsers mint an ephemeral
  // secret via POST /v1/realtime/client_secrets and servers connect through
  // connectXaiRealtime from @apicity/xai/realtime.
  {
    provider: "xai",
    dotPath: "v1.realtime.clientSecrets",
    modelId: "grok-voice-3.0",
  },
];

/** KIE field names that carry media rather than a setting. */
const KIE_MEDIA_FIELD =
  /(_url|_urls|_list|_ids|_references|task_id)$|^reference_/;

/** KIE fields that take a source or reference video. */
const KIE_VIDEO_INPUT_FIELDS = [
  "video_url",
  "video_urls",
  "video_list",
  "reference_video",
  "reference_video_urls",
] as const;

/** A KIE id named for an image or reference operation is not text-to-video. */
const KIE_NOT_TEXT_TO_VIDEO = /image-to-video|reference-to-video|r2v/;

/** Extend, reframe, upscale, lip-sync and motion transfer are not edits. */
const KIE_NOT_AN_EDIT =
  /extend|reframe|upscale|lip-sync|motion-control|animate/;

const ALIBABA_VIDEO_SYNTHESIS =
  "api.v1.services.aigc.videoGeneration.videoSynthesis";

/** MachGen task types per frontier type. It has no V2V task type. */
const MACHGEN_TASK: Readonly<Record<string, string>> = {
  t2i: "T2I",
  i2i: "I2I",
  t2v: "T2V",
  i2v: "I2V",
  r2v: "R2V",
  tts: "T2S",
};

/** MachGen video model ids on its shared generate call. */
const MACHGEN_IDS: Readonly<Record<string, string>> = {
  "Kling 4.5 Preview": "Kling-v4.5-preview",
  "Wan 3.0": "Alibaba-Wan-3.0",
  "MiniMax H3 (768p)": "MiniMax-H3",
  "Dreamina Seedance 2.6": "Seedance-2.6",
  "Dreamina Seedance 2.5": "Seedance-2.5",
  "Dreamina Seedance 2.0": "Seedance-2.0",
  "Gemini Omni Flash 1.2": "Gemini-Omni-1.2-Flash",
};

/** The MachGen image ids per frontier model, on the same generate call. */
const MACHGEN_IMAGE_IDS: Readonly<Record<string, string>> = {
  "GPT Image 2.6 Sunburst (max)": "GPT-Image-2.6-Sunburst",
  "GPT Image 2.5 Sunburst (max)": "GPT-Image-2.5-Sunburst",
  "GPT Image 2.6 Flare (max)": "GPT-Image-2.6-Flare",
  "MAI-Image-2.7": "MAI-Image-2.7",
  "GPT Image 2.5 Flare (max)": "GPT-Image-2.5-Flare",
  "GPT Image 2 (high)": "GPT-Image-2",
  "Muse Image 2": "Muse-Image-2.0",
};

/**
 * True when MachGen lists the frontier type's task for this model id. Every
 * image model runs both T2I and I2I, and no video task.
 */
function machgenHas(type: string, modelId: string): boolean {
  if (type === "v2v") {
    // An R2V edit, or a RECAST, which edits one source video.
    const tasks: Readonly<Record<string, readonly string[]>> =
      MACHGEN_VIDEO_MODEL_TASK_TYPES;
    return (
      (MACHGEN_VIDEO_GRIDS[modelId]?.R2V?.operations?.includes("edit") ??
        false) ||
      (tasks[modelId] ?? []).includes("RECAST")
    );
  }
  const task = MACHGEN_TASK[type];
  if (task === undefined) return false;
  // Speech takes a preset voice_id, not a reference clip, so tts only.
  if (task === "T2S") {
    return MACHGEN_SPEECH_SURFACES[modelId]?.T2S !== undefined;
  }
  if (task === "T2I" || task === "I2I") {
    return (MACHGEN_IMAGE_MODELS as readonly string[]).includes(modelId);
  }
  const tasks: Readonly<Record<string, readonly string[]>> =
    MACHGEN_VIDEO_MODEL_TASK_TYPES;
  return (tasks[modelId] ?? []).includes(task);
}

/**
 * Image ids on shared calls whose model is a free string. Their schemas name
 * no model, so each id is pinned here from the upstream list that names it
 * for the call.
 */
const FREE_STRING_IMAGE_MODELS: ReadonlyArray<{
  type: "t2i" | "i2i";
  provider: string;
  dotPath: string;
  modelId: string;
}> = [
  // https://docs.x.ai/developers/models lists it at 0.04 USD/image.
  {
    type: "t2i",
    provider: "xai",
    dotPath: "v1.images.generations",
    modelId: "grok-imagine-image-2.0",
  },
  // https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/start/express-mode/overview
  // lists it among the express-mode models.
  {
    type: "t2i",
    provider: "google",
    dotPath: "v1.publishers.google.models.generateContent",
    modelId: "gemini-3.1-flash-image",
  },
  // https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/gemini/nano-banana-2-1
  // documents global Vertex generateContent image generation and editing.
  ...(["t2i", "i2i"] as const).map((type) => ({
    type,
    provider: "google" as const,
    dotPath:
      "v1.projects.locations.global.publishers.google.models.generateContent",
    modelId: "gemini-nano-banana-2.1",
  })),
  // https://docs.cloud.google.com/gemini/platform/models/gemini/nano-banana-3
  // (read 2026-12-09) serves it only on locations/global and lists image
  // generation and image editing as supported.
  ...(["t2i", "i2i"] as const).map((type) => ({
    type,
    provider: "google" as const,
    dotPath:
      "v1.projects.locations.global.publishers.google.models.generateContent",
    modelId: "gemini-nano-banana-3",
  })),
  // Each https://developers.openai.com/api/docs/models/<id> page (read
  // 2026-10-31 and 2026-11-21) marks v1/images/generations and
  // v1/images/edits supported.
  ...(
    [
      ["t2i", "v1.images.generations"],
      ["i2i", "v1.images.edits"],
    ] as const
  ).flatMap(([type, dotPath]) =>
    [
      "gpt-image-2.6-sunburst",
      "gpt-image-2.6-flare",
      "gpt-image-2.5-sunburst",
      "gpt-image-2.5-flare",
      "gpt-image-2",
    ].map((modelId) => ({ type, provider: "openai", dotPath, modelId }))
  ),
];

function readQuoted(block: string): string[] {
  return [...block.matchAll(/"([^"]+)"/g)].map((match) => match[1]);
}

function readConstArray(source: string, name: string): string[] {
  const match = source.match(
    new RegExp(`const ${name} = \\[([\\s\\S]*?)\\] as const`)
  );
  if (!match?.[1]) throw new Error(`missing ${name}`);
  return readQuoted(match[1]);
}

function readGoogleFlowImageModels(source: string): string[] {
  const match = source.match(
    /export const GoogleFlowImagesRequestSchema = z[\s\S]*?model: z\s*\.enum\(\[([\s\S]*?)\]\)/
  );
  if (!match?.[1]) throw new Error("missing googleflow image model enum");
  return readQuoted(match[1]);
}

function readVeoModels(source: string): string[] {
  const match = source.match(
    /export const VeoGenerateRequestSchema = z\.object\(\{[\s\S]*?\.enum\(\[([\s\S]*?)\]\)\s*\.or\(KieVeoModelAliasSchema\)/
  );
  if (!match?.[1]) throw new Error("missing kie Veo model enum");
  return readQuoted(match[1]);
}

function kieCreateTaskModels(): Set<string> {
  const ids = new Set<string>();
  for (const [id, schema] of Object.entries(modelInputSchemas)) {
    if (schema.type !== "image" && schema.type !== "video") continue;
    const imageBacked =
      id.includes("image-to-video") ||
      KIE_IMAGE_FIELDS.some((name) => name in schema.fields);
    if (imageBacked) ids.add(id);
  }
  return ids;
}

/**
 * A KIE image id is edit-only when it cannot run from a prompt alone: a
 * required image input, or a name that is an edit / image-to-image operation.
 * An optional image field keeps the id in both registries.
 */
function isKieEditOnly(
  id: string,
  imageFields: ReadonlyArray<readonly [string, { required?: boolean }]>
): boolean {
  if (imageFields.some(([, field]) => field.required === true)) return true;
  return (
    id.includes("image-to-image") ||
    id.includes("image-edit") ||
    id.endsWith("/edit") ||
    id.endsWith("-edit")
  );
}

function kieImageTaskModels(): { t2i: Set<string>; i2i: Set<string> } {
  const t2i = new Set<string>();
  const i2i = new Set<string>();
  for (const [id, schema] of Object.entries(modelInputSchemas)) {
    if (schema.type !== "image") continue;
    const imageFields = Object.entries(schema.fields).filter(([name]) =>
      (KIE_IMAGE_INPUT_FIELDS as readonly string[]).includes(name)
    );
    if (!isKieEditOnly(id, imageFields)) t2i.add(id);
    if (imageFields.length > 0) i2i.add(id);
  }
  return { t2i, i2i };
}

/**
 * KIE video ids per type. A t2v id runs from a prompt alone: no required
 * media and no image or reference operation in its name. A v2v id takes a
 * video and is not an extend, reframe, upscale, lip-sync or motion transfer.
 * An r2v id takes a reference: a field named for one or described as one.
 */
function kieVideoTaskModels(): Record<"t2v" | "v2v" | "r2v", Set<string>> {
  const registry = {
    t2v: new Set<string>(),
    v2v: new Set<string>(),
    r2v: new Set<string>(),
  };
  for (const [id, schema] of Object.entries(modelInputSchemas)) {
    if (schema.type !== "video") continue;
    const fields = Object.entries(schema.fields);
    const needsMedia = fields.some(
      ([name, field]) => field.required === true && KIE_MEDIA_FIELD.test(name)
    );
    if (!needsMedia && !KIE_NOT_TEXT_TO_VIDEO.test(id)) registry.t2v.add(id);
    const takesVideo = fields.some(([name]) =>
      (KIE_VIDEO_INPUT_FIELDS as readonly string[]).includes(name)
    );
    if (takesVideo && !KIE_NOT_AN_EDIT.test(id)) registry.v2v.add(id);
    const takesReference = fields.some(
      ([name, field]) =>
        name.startsWith("reference_") ||
        name.endsWith("_references") ||
        /^reference\b/i.test(field.description ?? "")
    );
    if (takesReference) registry.r2v.add(id);
  }
  return registry;
}

/**
 * KIE audio ids that synthesize speech from text or dialogue turns, excluding
 * audio isolation and sound-effect endpoints. None currently accept a
 * reference audio clip for controlled voice cloning.
 */
function kieAudioTtsModels(): Set<string> {
  const tts = new Set<string>();
  for (const [id, schema] of Object.entries(modelInputSchemas)) {
    if (schema.type !== "audio") continue;
    if (id.includes("sound-effect") || "audio_url" in schema.fields) continue;
    if (
      "text" in schema.fields ||
      "dialogue_turns" in schema.fields ||
      "dialogue" in schema.fields
    ) {
      tts.add(id);
    }
  }
  return tts;
}

/**
 * Google Flow models whose POST /videos branch declares a reference image
 * slot (R2V) or a source video slot (the Omni Flash V2V edit).
 */
function googleflowVideoModes(): Record<"r2v" | "v2v", Set<string>> {
  const schema = zodToJsonSchema(GoogleFlowVideosRequestSchema);
  const modes = { r2v: new Set<string>(), v2v: new Set<string>() };
  for (const branch of (schema.anyOf ?? []) as JsonSchema[]) {
    const properties = (branch.properties ?? {}) as Record<string, JsonSchema>;
    const model = properties.model?.const;
    if (typeof model !== "string") continue;
    if ("referenceImage_1" in properties) modes.r2v.add(model);
    if ("referenceVideo_1" in properties) modes.v2v.add(model);
  }
  return modes;
}

/**
 * A fal leaf documents a video edit when the request schema `apicity
 * describe` prints takes a source video and says "edit": an edit leaf, or a
 * task mode such as Seedance 2.5's `task: "editing"`.
 */
function falLeafEditsVideo(
  fal: Record<string, unknown>,
  dotPath: string
): boolean {
  const schema = resolveEndpointFn(fal, "POST", dotPath)?.schema;
  if (schema === undefined) return false;
  const json = zodToJsonSchema(schema);
  const inputs = Object.keys((json.properties ?? {}) as JsonSchema);
  return (
    inputs.some((name) => /^(video_urls?|reference_video_urls)$/.test(name)) &&
    /\bedit/i.test(JSON.stringify(json))
  );
}

/**
 * A WaveSpeed leaf documents video-to-video when its request schema takes a
 * `video` input that it describes as edited: `.../video-edit` carries no v2v
 * keyword.
 */
function wavespeedLeafEditsVideo(
  wavespeed: Record<string, unknown>,
  dotPath: string
): boolean {
  const schema = resolveEndpointFn(wavespeed, "POST", dotPath)?.schema;
  if (schema === undefined) return false;
  const json = zodToJsonSchema(schema);
  const inputs = Object.keys((json.properties ?? {}) as JsonSchema);
  return inputs.includes("video") && /\bedit/i.test(JSON.stringify(json));
}

/**
 * A WaveSpeed TTS leaf documents speech synthesis from `text` (`elevenlabs/
 * eleven-v4-turbo` carries no `tts` or `text-to-speech` keyword in its path).
 */
function wavespeedLeafSynthesizesSpeech(
  wavespeed: Record<string, unknown>,
  dotPath: string
): boolean {
  const schema = resolveEndpointFn(wavespeed, "POST", dotPath)?.schema;
  if (schema === undefined) return false;
  const json = zodToJsonSchema(schema);
  const inputs = Object.keys((json.properties ?? {}) as JsonSchema);
  return (
    inputs.includes("text") &&
    /\bspeech\b/i.test(JSON.stringify(json)) &&
    !inputs.some((name) => /^(image|images|video|videos)$/.test(name))
  );
}

/**
 * A WaveSpeed voice-cloning leaf declares a reference audio input alongside
 * `text` to clone a target speaker directly.
 */
function wavespeedLeafClonesVoice(
  wavespeed: Record<string, unknown>,
  dotPath: string
): boolean {
  const schema = resolveEndpointFn(wavespeed, "POST", dotPath)?.schema;
  if (schema === undefined) return false;
  const inputs = Object.keys(
    (zodToJsonSchema(schema).properties ?? {}) as JsonSchema
  );
  return (
    inputs.includes("text") &&
    inputs.some((name) =>
      /reference_audio|speaker_audio|voice_audio/.test(name)
    )
  );
}

/**
 * Identify WaveSpeed transcription by its audio input and schema description.
 * The model path need not include a speech-to-text keyword.
 */
function wavespeedLeafTranscribesSpeech(
  wavespeed: Record<string, unknown>,
  dotPath: string
): boolean {
  const schema = resolveEndpointFn(wavespeed, "POST", dotPath)?.schema;
  if (schema === undefined) return false;
  const json = zodToJsonSchema(schema);
  const inputs = Object.keys((json.properties ?? {}) as JsonSchema);
  return (
    inputs.includes("audio") &&
    !inputs.includes("text") &&
    /\btranscrib/i.test(JSON.stringify(json))
  );
}

/**
 * A fal leaf documents text-to-image when the request schema `apicity
 * describe` prints takes a prompt and an image count or size, and no media
 * input: GPT Image 2's `openai/gpt-image-2` names no type in its path.
 */
function falLeafMakesImageFromText(
  fal: Record<string, unknown>,
  dotPath: string
): boolean {
  const schema = resolveEndpointFn(fal, "POST", dotPath)?.schema;
  if (schema === undefined) return false;
  const inputs = Object.keys(
    (zodToJsonSchema(schema).properties ?? {}) as JsonSchema
  );
  return (
    inputs.includes("prompt") &&
    inputs.some((name) => name === "num_images" || name === "image_size") &&
    !inputs.some((name) => /_urls?$|^(image|images|video|audio)$/.test(name))
  );
}

/**
 * A WaveSpeed music leaf takes a prompt and documents music
 * (`mureka-ai/mureka-v9.5/generate-bgm` carries no `music` or `instrumental`
 * keyword in its path). An instrumental row may not take lyrics to sing.
 */
function wavespeedLeafComposesMusic(
  wavespeed: Record<string, unknown>,
  dotPath: string,
  type: "music-vocal" | "music-instrumental"
): boolean {
  const schema = resolveEndpointFn(wavespeed, "POST", dotPath)?.schema;
  if (schema === undefined) return false;
  const json = zodToJsonSchema(schema);
  const inputs = Object.keys((json.properties ?? {}) as JsonSchema);
  return (
    inputs.includes("prompt") &&
    /\bmusic\b/i.test(JSON.stringify(json)) &&
    (type === "music-vocal" || !inputs.includes("lyrics"))
  );
}

/**
 * A fal TTS leaf accepts spoken text (or dialogue prompt/turns) to synthesize
 * speech.
 */
function falLeafSynthesizesSpeech(
  fal: Record<string, unknown>,
  dotPath: string
): boolean {
  const schema = resolveEndpointFn(fal, "POST", dotPath)?.schema;
  if (schema === undefined) return false;
  const inputs = Object.keys(
    (zodToJsonSchema(schema).properties ?? {}) as JsonSchema
  );
  return (
    inputs.includes("text") ||
    (inputs.includes("prompt") && inputs.includes("voice"))
  );
}

/**
 * A fal controlled-voice / voice-cloning leaf declares a reference audio input
 * to clone a target speaker directly.
 */
function falLeafClonesVoice(
  fal: Record<string, unknown>,
  dotPath: string
): boolean {
  const schema = resolveEndpointFn(fal, "POST", dotPath)?.schema;
  if (schema === undefined) return false;
  const inputs = Object.keys(
    (zodToJsonSchema(schema).properties ?? {}) as JsonSchema
  );
  return (
    inputs.includes("text") &&
    inputs.some((name) =>
      /reference_audio|speaker_audio|voice_audio/.test(name)
    )
  );
}

/**
 * A fal music leaf takes a prompt. A vocal row may not be a dedicated
 * instrumental leaf, and an instrumental row may not take lyrics to sing
 * unless it exposes an explicit instrumental switch (such as
 * `is_instrumental`).
 */
function falLeafComposesMusic(
  fal: Record<string, unknown>,
  dotPath: string,
  type: "music-vocal" | "music-instrumental"
): boolean {
  const schema = resolveEndpointFn(fal, "POST", dotPath)?.schema;
  if (schema === undefined) return false;
  const inputs = Object.keys(
    (zodToJsonSchema(schema).properties ?? {}) as JsonSchema
  );
  if (!inputs.includes("prompt")) return false;
  return type === "music-vocal"
    ? !/instrumental/i.test(dotPath)
    : !inputs.includes("lyrics") || inputs.includes("is_instrumental");
}

/**
 * A fal speech-to-text leaf takes `audio_url` without a text-to-speech `text`
 * field or spoken-reply agent schema (`xai/grok-voice` is S2S, not STT).
 */
function falLeafTranscribesSpeech(
  fal: Record<string, unknown>,
  dotPath: string
): boolean {
  const schema = resolveEndpointFn(fal, "POST", dotPath)?.schema;
  if (schema === undefined) return false;
  const json = zodToJsonSchema(schema);
  const inputs = Object.keys((json.properties ?? {}) as JsonSchema);
  return (
    inputs.includes("audio_url") &&
    !inputs.includes("text") &&
    !/replies with speech|speech-to-speech/i.test(JSON.stringify(json))
  );
}

/**
 * A fal speech-to-speech leaf takes spoken audio (`audio_url`) and documents a
 * spoken reply (`xai/grok-voice` carries no `speech-to-speech` keyword in its
 * path). STT-only and TTS-only leaves do not pass.
 */
function falLeafSpeaksReply(
  fal: Record<string, unknown>,
  dotPath: string
): boolean {
  const schema = resolveEndpointFn(fal, "POST", dotPath)?.schema;
  if (schema === undefined) return false;
  const json = zodToJsonSchema(schema);
  const inputs = Object.keys((json.properties ?? {}) as JsonSchema);
  return (
    inputs.includes("audio_url") &&
    /replies with speech|speech-to-speech/i.test(JSON.stringify(json))
  );
}

function liveRegistry() {
  const kieZod = readFileSync(
    path.join(repoRoot, "packages/provider/kie/src/zod.ts"),
    "utf8"
  );
  const googleflowZod = readFileSync(
    path.join(repoRoot, "packages/provider/googleflow/src/zod.ts"),
    "utf8"
  );
  const alibabaZod = readFileSync(
    path.join(repoRoot, "packages/provider/alibaba/src/zod.ts"),
    "utf8"
  );
  const kieVeo = new Set(readVeoModels(kieZod));
  for (const model of kieVeo) {
    const parsed = VeoGenerateRequestSchema.safeParse({
      prompt: "frontier",
      model,
      imageUrls: ["https://example.com/frame.png"],
      generationType: "FIRST_AND_LAST_FRAMES_2_VIDEO",
    });
    if (!parsed.success) {
      throw new Error(`kie Veo model ${model} does not accept an image`);
    }
  }
  const kieCreateTask = kieCreateTaskModels();
  const kieImage = kieImageTaskModels();
  const kieVideo = kieVideoTaskModels();
  const kieTts = kieAudioTtsModels();
  const googleflowVideos = new Set(
    readConstArray(googleflowZod, "VIDEOS_ENUMERATED_MODELS")
  );
  const googleflowModes = googleflowVideoModes();
  const googleflowImages = new Set(readGoogleFlowImageModels(googleflowZod));
  const alibabaModels = readConstArray(alibabaZod, "VIDEO_SYNTHESIS_MODELS");
  const alibabaVideoByOp = {
    t2v: new Set(
      alibabaModels.filter(
        (model) =>
          AlibabaVideoSynthesisRequestSchema.safeParse({
            model,
            input: { prompt: "frontier" },
          }).success
      )
    ),
    i2v: new Set(
      alibabaModels.filter(
        (model) =>
          AlibabaVideoSynthesisRequestSchema.safeParse({
            model,
            input: {
              prompt: "frontier",
              media: [
                { type: "first_frame", url: "https://example.com/frame.png" },
              ],
            },
          }).success
      )
    ),
    r2v: new Set(
      alibabaModels.filter(
        (model) =>
          AlibabaVideoSynthesisRequestSchema.safeParse({
            model,
            input: {
              prompt: "frontier",
              media: [
                {
                  type: "reference_image",
                  url: "https://example.com/reference.png",
                },
              ],
            },
          }).success
      )
    ),
    v2v: new Set(
      alibabaModels.filter(
        (model) =>
          AlibabaVideoSynthesisRequestSchema.safeParse({
            model,
            input: {
              prompt: "frontier",
              media: [
                {
                  type:
                    model === "wan2.7-videoedit" ||
                    model === "happyhorse-1.0-video-edit"
                      ? "video"
                      : "reference_video",
                  url: "https://example.com/clip.mp4",
                },
              ],
            },
          }).success
      )
    ),
  };
  const xaiReferenceVideo = new Set(
    [XAI_GROK_IMAGINE_VIDEO, XAI_GROK_IMAGINE_VIDEO_1_5].filter(
      (model) =>
        XaiVideoGenerateRequestSchema.safeParse({
          model,
          prompt: "frontier",
          reference_images: [{ url: "https://example.com/reference.png" }],
        }).success
    )
  );
  const xaiImageVideo = new Set(
    [XAI_GROK_IMAGINE_VIDEO, XAI_GROK_IMAGINE_VIDEO_1_5].filter(
      (model) =>
        XaiVideoGenerateRequestSchema.safeParse({
          model,
          prompt: "frontier",
          image: { url: "https://example.com/frame.png" },
        }).success
    )
  );
  const fal = createFal({ apiKey: "frontier" }) as unknown as Record<
    string,
    unknown
  >;
  const sources = new Map<string, string>();
  const sourceHasUrl = (provider: string, url: string) => {
    let source = sources.get(provider);
    if (source === undefined) {
      source = providerSourceText(provider);
      sources.set(provider, source);
    }
    return sourceHasExactUrl(source, url);
  };
  const registryHas = (
    type: string,
    entry: {
      provider: string;
      dotPath: string;
      modelId?: string;
      adapter?: string;
      note?: string;
    }
  ) => {
    if (entry.provider === "machgen" && entry.dotPath === "api.v0.generate") {
      // v2v for an adapter is R2V with a video reference. The wire model
      // stays off v2v unless its grid documents an edit.
      if (type === "v2v" && entry.adapter) {
        const videos =
          MACHGEN_VIDEO_GRIDS[entry.modelId ?? ""]?.R2V?.references?.videos ??
          0;
        return (
          videos > 0 &&
          entry.modelId !== undefined &&
          machgenHas("r2v", entry.modelId)
        );
      }
      return entry.modelId !== undefined && machgenHas(type, entry.modelId);
    }
    if (type === "t2i" || type === "i2i") {
      if (entry.modelId === undefined) return false;
      if (
        entry.provider === "kie" &&
        entry.dotPath === "api.v1.jobs.createTask"
      ) {
        const ids = type === "t2i" ? kieImage.t2i : kieImage.i2i;
        return ids.has(entry.modelId);
      }
      if (
        entry.provider === "nunchux" &&
        entry.dotPath === "v1.google.v1beta.interactions"
      ) {
        return NunchuxGoogleInteractionsRequestSchema.shape.model.options[0].options.some(
          (id) => id === entry.modelId
        );
      }
      // Nano Banana 3 answers on /v2 only; /v1 refuses it before the fetch.
      if (
        entry.provider === "nunchux" &&
        entry.dotPath === "v2.google.v1beta.interactions"
      ) {
        return NunchuxGoogleV2InteractionsRequestSchema.shape.model.options[0].options.some(
          (id) => id === entry.modelId
        );
      }
      if (
        entry.provider === "nunchux" &&
        entry.dotPath === "v2.openai.images.generations"
      ) {
        return (
          type === "t2i" &&
          NunchuxOpenAiImagesGenerationsRequestSchema.shape.model.options[0].options.some(
            (id) => id === entry.modelId
          )
        );
      }
      if (
        entry.provider === "nunchux" &&
        entry.dotPath === "v2.bytedance.images.generations"
      ) {
        return (
          type === "i2i" &&
          NunchuxSeedream55RequestSchema.safeParse({
            model: entry.modelId,
            prompt: "Paint the cat",
            image: "https://example.com/cat.jpg",
          }).success
        );
      }
      if (
        entry.provider === "nunchux" &&
        entry.dotPath === "v2.openai.images.edits"
      ) {
        return (
          type === "i2i" &&
          NunchuxOpenAiImagesEditsRequestSchema.shape.model.options[0].options.some(
            (id) => id === entry.modelId
          )
        );
      }
      if (entry.provider === "googleflow" && entry.dotPath === "v1.images") {
        return googleflowImages.has(entry.modelId);
      }
      return FREE_STRING_IMAGE_MODELS.some(
        (pinned) =>
          pinned.type === type &&
          pinned.provider === entry.provider &&
          pinned.dotPath === entry.dotPath &&
          pinned.modelId === entry.modelId
      );
    }
    if (
      (type === "t2v" || type === "r2v" || type === "v2v") &&
      entry.provider === "nunchux" &&
      entry.dotPath ===
        "v1.alibaba.services.aigc.videoGeneration.videoSynthesis"
    ) {
      return NunchuxAlibabaVideoSynthesisRequestSchema.shape.model.options[0].options.some(
        (id) =>
          id === entry.modelId &&
          (type === "v2v"
            ? /video-?edit$/.test(id)
            : id === "wan3.0-video" ||
              id === "wan3.0-video-prime" ||
              id.endsWith(`-${type}`))
      );
    }
    if (
      (type === "t2v" || type === "i2v" || type === "r2v") &&
      entry.provider === "nunchux" &&
      entry.dotPath === "v2.bytedance.contents.generations.tasks"
    ) {
      return NunchuxBytedanceV2GenerationTasksRequestSchema.shape.model.options[0].options.some(
        (id) => id === entry.modelId
      );
    }
    if (
      (type === "t2v" || type === "i2v" || type === "r2v") &&
      entry.provider === "nunchux" &&
      entry.dotPath === "v1.videos.generations"
    ) {
      return NunchuxVideosGenerationsRequestSchema.shape.model.options[0].options.some(
        (id) =>
          entry.modelId === id &&
          id.endsWith(type === "r2v" ? "-ref2va" : "-fl2va")
      );
    }
    // MiniMax-H3 serves t2v, i2v and r2v on the one call.
    if (
      (type === "t2v" || type === "i2v" || type === "r2v") &&
      entry.provider === "nunchux" &&
      entry.dotPath === "v1.minimax.v2.videoGeneration"
    ) {
      return NunchuxMinimaxVideoGenerationRequestSchema.shape.model.options[0].options.some(
        (id) => id === entry.modelId
      );
    }
    if (
      (type === "t2v" || type === "i2v" || type === "r2v") &&
      entry.provider === "nunchux" &&
      entry.dotPath === "v1.bytedance.contents.generations.tasks"
    ) {
      // Nunchux lists 2.0 for text and first-frame inputs. The 2.5 recording
      // also confirms reference-to-video on this shared endpoint.
      return NunchuxBytedanceGenerationTasksRequestSchema.shape.model.options[0].options.some(
        (id) =>
          id === entry.modelId &&
          (type !== "r2v" || id === "dreamina-seedance-2-5-260628")
      );
    }
    if (type === "t2v" || type === "v2v" || type === "r2v") {
      if (entry.modelId === undefined) return false;
      if (
        entry.provider === "kie" &&
        entry.dotPath === "api.v1.jobs.createTask"
      ) {
        return kieVideo[type].has(entry.modelId);
      }
      if (entry.provider === "googleflow" && entry.dotPath === "v1.videos") {
        const ids = type === "t2v" ? googleflowVideos : googleflowModes[type];
        return ids.has(entry.modelId);
      }
      if (
        entry.provider === "alibaba" &&
        entry.dotPath === ALIBABA_VIDEO_SYNTHESIS
      ) {
        return alibabaVideoByOp[type].has(entry.modelId);
      }
      if (
        entry.provider === "xai" &&
        entry.dotPath === "v1.videos.generations"
      ) {
        return type === "r2v" && xaiReferenceVideo.has(entry.modelId);
      }
      if (
        entry.provider === "google" &&
        entry.dotPath === "v1.projects.locations.global.interactions"
      ) {
        return (
          entry.modelId === "gemini-omni-1.2-flash" ||
          entry.modelId === "gemini-omni-1.1-flash-preview"
        );
      }
      return false;
    }
    if (type === "tts" || type === "tts-clone") {
      if (entry.modelId === undefined) return false;
      if (
        entry.provider === "kie" &&
        entry.dotPath === "api.v1.jobs.createTask"
      ) {
        return type === "tts" && kieTts.has(entry.modelId);
      }
      // https://docs.cloud.google.com/gemini/platform/models/gemini/3-8-flash-tts
      // (read 2026-12-13) serves Gemini TTS on global generateContent with
      // responseModalities ["AUDIO"] and speechConfig.voiceConfig.voice.
      if (
        entry.provider === "google" &&
        entry.dotPath ===
          "v1.projects.locations.global.publishers.google.models.generateContent"
      ) {
        return (
          type === "tts" &&
          (GOOGLE_TTS_MODELS as readonly string[]).includes(entry.modelId) &&
          GoogleGenerateContentRequestSchema.safeParse({
            contents: [{ role: "user", parts: [{ text: "frontier" }] }],
            generationConfig: {
              responseModalities: ["AUDIO"],
              speechConfig: { voiceConfig: { voice: "Kore" } },
            },
          }).success
        );
      }
      if (
        entry.provider === "elevenlabs" &&
        entry.dotPath === "v1.textToSpeech"
      ) {
        return ElevenLabsTextToSpeechRequestSchema.safeParse({
          text: "frontier",
          model_id: entry.modelId,
        }).success;
      }
      if (
        entry.provider === "alibaba" &&
        entry.dotPath === "api.v1.services.audio.tts.speechSynthesizer"
      ) {
        return (
          ALIBABA_QWEN_AUDIO_TTS_MODELS.has(entry.modelId) &&
          AlibabaSpeechSynthesizerRequestSchema.safeParse({
            model: entry.modelId,
            input: { text: "frontier", voice: "longanhuan_v3.1" },
          }).success
        );
      }
      return false;
    }
    if (type === "music-vocal" || type === "music-instrumental") {
      if (entry.modelId === undefined) return false;
      // https://docs.cloud.google.com/gemini/platform/models/lyria/lyria-3
      // (read 2026-12-24): the Interactions call also lists text and video
      // models, so only its Lyria ids belong on the music boards.
      if (
        entry.provider === "google" &&
        entry.dotPath === "v1.projects.locations.global.interactions"
      ) {
        return (
          entry.modelId.startsWith("lyria-") &&
          (GOOGLE_INTERACTION_MODELS as readonly string[]).includes(
            entry.modelId
          ) &&
          GoogleInteractionCreateRequestSchema.safeParse({
            model: entry.modelId,
            store: false,
            input: "frontier",
          }).success
        );
      }
      if (
        entry.provider === "kie" &&
        entry.dotPath === "api.v1.jobs.createTask"
      ) {
        // One createTask id serves every Suno version, so the row's note must
        // name a listed input.model and the board's input.instrumental value.
        const version = /input\.model to "([^"]+)"/.exec(entry.note ?? "")?.[1];
        const instrumental = type === "music-instrumental";
        return (
          entry.modelId === "ai-music-api/generate" &&
          version !== undefined &&
          SunoMusicModelSchema.safeParse(version).success &&
          (entry.note ?? "").includes(
            `input.instrumental to ${String(instrumental)}`
          ) &&
          SunoMusicGenerateRequestSchema.safeParse({
            model: entry.modelId,
            input: {
              custom_mode: true,
              instrumental,
              model: version,
              title: "frontier",
              style: "frontier",
            },
          }).success
        );
      }
      if (entry.provider === "elevenlabs" && entry.dotPath === "v1.music") {
        return (
          ELEVENLABS_MUSIC_MODELS.has(entry.modelId) &&
          ElevenLabsComposeMusicRequestSchema.safeParse({
            prompt: "frontier",
            model_id: entry.modelId,
            ...(type === "music-instrumental"
              ? { force_instrumental: true }
              : {}),
          }).success
        );
      }
      return false;
    }
    if (type === "stt") {
      if (entry.modelId === undefined) return false;
      if (
        entry.provider === "elevenlabs" &&
        entry.dotPath === "v1.speechToText"
      ) {
        return (
          ELEVENLABS_STT_MODELS.has(entry.modelId) &&
          ElevenLabsSpeechToTextRequestSchema.safeParse({
            model_id: entry.modelId,
          }).success
        );
      }
      if (
        entry.provider === "alibaba" &&
        entry.dotPath === "api.v1.services.aigc.multimodalGeneration.generation"
      ) {
        return (
          ALIBABA_QWEN_AUDIO_ASR_MODELS.has(entry.modelId) &&
          AlibabaQwenAudioAsrRequestSchema.safeParse({
            model: entry.modelId,
            input: {
              messages: [
                {
                  role: "user",
                  content: [
                    {
                      type: "input_audio",
                      input_audio: { data: "https://example.com/speech.wav" },
                    },
                  ],
                },
              ],
            },
            parameters: { format: "wav" },
          }).success
        );
      }
      if (
        entry.provider === "alibaba" &&
        entry.dotPath === "apiWs.v1.inference"
      ) {
        return (
          ALIBABA_FUN_ASR_REALTIME_MODELS.has(entry.modelId) &&
          AlibabaInferenceRunTaskRequestSchema.safeParse({
            header: {
              action: "run-task",
              task_id: "frontier",
              streaming: "duplex",
            },
            payload: {
              task_group: "audio",
              task: "asr",
              function: "recognition",
              model: entry.modelId,
              parameters: { format: "pcm", sample_rate: 16000 },
              input: {},
            },
          }).success
        );
      }
      if (
        entry.provider === "google" &&
        entry.dotPath ===
          "v1.projects.locations.publishers.google.models.generateContent"
      ) {
        return (
          (GOOGLE_TRANSCRIBE_MODELS as readonly string[]).includes(
            entry.modelId
          ) &&
          GoogleGenerateContentRequestSchema.safeParse({
            contents: [
              {
                role: "user",
                parts: [
                  { inlineData: { mimeType: "audio/wav", data: "UklGRg==" } },
                ],
              },
            ],
            generationConfig: {
              audioTranscriptionConfig: {
                mode: "VERBATIM",
                wordTimestamp: true,
              },
            },
          }).success
        );
      }
      return false;
    }
    if (type === "stt-streaming") {
      if (entry.modelId === undefined) return false;
      if (
        entry.provider === "google" &&
        entry.dotPath ===
          "google.cloud.aiplatform.v1.llmBidiService.bidiGenerateContent"
      ) {
        return (
          GOOGLE_LIVE_MODELS.has(entry.modelId) &&
          isGoogleLiveTranscriber(entry.modelId) &&
          GoogleBidiGenerateContentSetupMessageSchema.safeParse({
            setup: {
              model: googleLiveModelName(entry.modelId, {
                project: "frontier",
                location: "us",
              }),
            },
          }).success
        );
      }
      if (entry.provider === "xai" && entry.dotPath === "v1.stt") {
        return (
          XAI_STT_MODELS.has(entry.modelId) &&
          XaiSttStreamingParamsSchema.safeParse({
            model: entry.modelId,
          }).success
        );
      }
      if (
        entry.provider === "elevenlabs" &&
        entry.dotPath === "v1.speechToText.realtime"
      ) {
        return (
          ELEVENLABS_REALTIME_STT_MODELS.has(entry.modelId) &&
          ElevenLabsSpeechToTextRealtimeParamsSchema.safeParse({
            model_id: entry.modelId,
          }).success
        );
      }
      if (
        entry.provider === "alibaba" &&
        entry.dotPath === "apiWs.v1.inference"
      ) {
        return (
          ALIBABA_QWEN_ASR_MODELS.has(entry.modelId) &&
          AlibabaInferenceRunTaskRequestSchema.safeParse({
            header: {
              action: "run-task",
              task_id: "frontier",
              streaming: "duplex",
            },
            payload: {
              task_group: "audio",
              task: "asr",
              function: "recognition",
              model: entry.modelId,
              parameters: { format: "pcm", sample_rate: 16000 },
              input: {},
            },
          }).success
        );
      }
      return false;
    }
    if (type === "s2s") {
      if (entry.modelId === undefined) return false;
      // https://docs.cloud.google.com/gemini/platform/models/gemini/3-8-live
      // (read 2026-12-13): gemini-3.8-live speaks its reply over the Live API
      // socket with responseModalities ["AUDIO"].
      if (
        entry.provider === "google" &&
        entry.dotPath ===
          "google.cloud.aiplatform.v1.llmBidiService.bidiGenerateContent"
      ) {
        return (
          GOOGLE_LIVE_MODELS.has(entry.modelId) &&
          !isGoogleLiveTranscriber(entry.modelId) &&
          GoogleBidiGenerateContentSetupMessageSchema.safeParse({
            setup: {
              model: googleLiveModelName(entry.modelId, {
                project: "frontier",
                location: "us",
              }),
              generationConfig: { responseModalities: ["AUDIO"] },
            },
          }).success
        );
      }
      // GPT-Live ids resolve against the listed enum, not the open alias.
      if (entry.provider === "openai" && entry.dotPath === "v1.live.sessions") {
        return OpenAiLiveModelSchema.options[0].options.some(
          (id) => id === entry.modelId
        );
      }
      if (
        entry.provider === "xai" &&
        entry.dotPath === "v1.realtime.clientSecrets"
      ) {
        return (
          XaiRealtimeClientSecretRequestSchema.safeParse({}).success &&
          FREE_STRING_S2S_MODELS.some(
            (pinned) =>
              pinned.provider === entry.provider &&
              pinned.dotPath === entry.dotPath &&
              pinned.modelId === entry.modelId
          )
        );
      }
      // https://www.alibabacloud.com/help/en/model-studio/audio-realtime-websocket-access
      // (read 2026-12-13): Qwen-Audio-Realtime answers out loud over the
      // /api-ws/v1/realtime socket, which takes the model as a query param.
      if (
        entry.provider === "alibaba" &&
        entry.dotPath === "apiWs.v1.realtime"
      ) {
        return (
          ALIBABA_QWEN_AUDIO_REALTIME_MODELS.has(entry.modelId) &&
          AlibabaRealtimeParamsSchema.safeParse({ model: entry.modelId })
            .success
        );
      }
      // https://www.alibabacloud.com/help/en/model-studio/qwen-audio-live-websocket-access
      // (read 2027-01-01): the workspace host's /api-ws/v1/live socket takes
      // the service model as a query param too.
      if (entry.provider === "alibaba" && entry.dotPath === "apiWs.v1.live") {
        return (
          ALIBABA_QWEN_AUDIO_LIVE_MODELS.has(entry.modelId) &&
          AlibabaLiveParamsSchema.safeParse({ model: entry.modelId }).success
        );
      }
      if (
        entry.provider === "elevenlabs" &&
        entry.dotPath === "v1.convai.realtime.clientSecrets"
      ) {
        return (
          ELEVENLABS_REALTIME_MODELS.has(entry.modelId) &&
          ElevenLabsCreateRealtimeClientSecretRequestSchema.safeParse({
            session: { model: entry.modelId },
          }).success
        );
      }
      return false;
    }
    if (type !== "i2v" || entry.modelId === undefined) return false;
    if (
      entry.provider === "kie" &&
      entry.dotPath === "api.v1.jobs.createTask"
    ) {
      return kieCreateTask.has(entry.modelId);
    }
    if (entry.provider === "kie" && entry.dotPath === "api.v1.veo.generate") {
      return kieVeo.has(entry.modelId);
    }
    if (entry.provider === "googleflow" && entry.dotPath === "v1.videos") {
      return googleflowVideos.has(entry.modelId);
    }
    if (
      entry.provider === "alibaba" &&
      entry.dotPath === ALIBABA_VIDEO_SYNTHESIS
    ) {
      return alibabaVideoByOp.i2v.has(entry.modelId);
    }
    if (entry.provider === "xai" && entry.dotPath === "v1.videos.generations") {
      return xaiImageVideo.has(entry.modelId);
    }
    if (entry.provider === "bach" && entry.dotPath === "api.vdr.video.v2") {
      return BachVideoV2RequestSchema.safeParse({
        model_name: entry.modelId,
        input: {
          task: "i2v",
          prompt: "frontier",
          image_url: "https://example.com/frame.png",
        },
      }).success;
    }
    return false;
  };
  const wavespeed = createWaveSpeed({ apiKey: "frontier" });
  const klingImageSet = wavespeed.api.v3.kwaivgi.klingImageV4p0.imageSet.schema;
  const nunchuxOmniSchemas = new Map<string, ZodType>([
    ["v1.klingai.omniVideo.kling4p0", NunchuxKling4OmniVideoRequestSchema],
    [
      "v2.klingai.omniVideo.kling4p0Flash",
      NunchuxKling4FlashOmniVideoRequestSchema,
    ],
  ]);
  const leafDocuments = (
    type: string,
    entry: { provider: string; dotPath: string }
  ) =>
    (entry.provider === "wavespeed" &&
      entry.dotPath === "api.v3.kwaivgi.klingImageV4p0.imageSet" &&
      (type === "t2i" || type === "i2i") &&
      "images" in klingImageSet.shape &&
      klingImageSet.safeParse({
        prompt: "Show two views of a cat.",
        num_images: 2,
        ...(type === "i2i" ? { images: ["https://example.com/cat.jpg"] } : {}),
      }).success) ||
    (entry.provider === "wavespeed" &&
      entry.dotPath === "api.v3.kwaivgi.klingImageV4p0.longImage" &&
      (type === "t2i" || type === "i2i") &&
      wavespeed.api.v3.kwaivgi.klingImageV4p0.longImage.schema.safeParse({
        prompt: "Design a vertical page for a cat print.",
        ...(type === "i2i"
          ? { page_type: "ecommerce", images: ["https://example.com/cat.jpg"] }
          : { page_type: "webpage" }),
      }).success) ||
    (entry.provider === "wavespeed" &&
      type === "i2i" &&
      entry.dotPath === "api.v3.bytedance.seedreamV5p5.layerDecomposition" &&
      wavespeed.api.v3.bytedance.seedreamV5p5.layerDecomposition.schema.safeParse(
        {
          image: "https://example.com/cat.jpg",
          prompt: "Isolate the cat from the background.",
        }
      ).success) ||
    (entry.provider === "nunchux" &&
      entry.dotPath === "v2.klingai.imageGeneration.klingImage4p0" &&
      (type === "t2i" || type === "i2i") &&
      NunchuxKlingImage4RequestSchema.safeParse({
        contents:
          type === "t2i"
            ? [{ type: "prompt", text: "Paint a cat" }]
            : [
                { type: "prompt", text: "Paint @cat" },
                {
                  type: "refer_image",
                  id: "cat",
                  url: "https://example.com/cat.jpg",
                },
              ],
      }).success) ||
    (entry.provider === "nunchux" &&
      (type === "r2v" || type === "v2v") &&
      nunchuxOmniSchemas.get(entry.dotPath)?.safeParse({
        contents: [
          { type: "prompt", text: "A cat moves" },
          {
            type: type === "r2v" ? "refer_image" : "base_video",
            url: "https://example.com/ref",
          },
        ],
      }).success) ||
    (entry.provider === "fal" &&
      ((type === "v2v" && falLeafEditsVideo(fal, entry.dotPath)) ||
        (type === "t2i" && falLeafMakesImageFromText(fal, entry.dotPath)) ||
        (type === "s2s" && falLeafSpeaksReply(fal, entry.dotPath)))) ||
    (entry.provider === "wavespeed" &&
      ((type === "v2v" &&
        wavespeedLeafEditsVideo(
          wavespeed as unknown as Record<string, unknown>,
          entry.dotPath
        )) ||
        (type === "tts" &&
          wavespeedLeafSynthesizesSpeech(
            wavespeed as unknown as Record<string, unknown>,
            entry.dotPath
          )) ||
        (type === "stt" &&
          wavespeedLeafTranscribesSpeech(
            wavespeed as unknown as Record<string, unknown>,
            entry.dotPath
          )) ||
        ((type === "music-vocal" || type === "music-instrumental") &&
          wavespeedLeafComposesMusic(
            wavespeed as unknown as Record<string, unknown>,
            entry.dotPath,
            type
          ))));
  return {
    docsRows: loadEndpointDocRows(),
    sourceHasUrl,
    registryHas,
    leafDocuments,
  };
}

interface EndpointRecord {
  provider: string;
  dotPath: string;
  modelId?: string;
  pricingKey?: string;
  adapter?: string;
  transport?: "http" | "websocket";
  note?: string;
}

/** Each model's MachGen rows; a model with none is left out. */
function machgenRows(
  map: Record<string, EndpointRecord[]>
): Record<string, EndpointRecord[]> {
  return Object.fromEntries(
    Object.entries(map)
      .map(
        ([model, list]) =>
          [model, list.filter((entry) => entry.provider === "machgen")] as const
      )
      .filter(([, list]) => list.length > 0)
  );
}

/** One MachGen generate row per model, with the id `ids` maps it to. */
function machgenGenerate(
  models: string[],
  ids: Readonly<Record<string, string>>
): Record<string, EndpointRecord[]> {
  return Object.fromEntries(
    models.map((model) => [
      model,
      [
        {
          provider: "machgen",
          dotPath: "api.v0.generate",
          modelId: ids[model],
        },
      ],
    ])
  );
}

function frontierFiles(type: string) {
  const dir = path.join(repoRoot, "scripts/frontier", type);
  return {
    snapshot: JSON.parse(
      readFileSync(path.join(dir, "leaderboard.json"), "utf8")
    ) as {
      leaderboardId?: string;
      derived?: boolean;
      sources?: string[];
      sourceUrl: string;
      capturedOn: string;
      methodology: string;
      entries: Array<{
        rank: number;
        model: string;
        creator: string;
        elo?: number;
        score?: number;
      }>;
    },
    endpointMap: JSON.parse(
      readFileSync(path.join(dir, "endpoints.json"), "utf8")
    ) as Record<string, EndpointRecord[]>,
  };
}

type VideoType = "t2v" | "i2v" | "r2v";

/** Leaf names and URL suffixes used in video model IDs and pricing keys. */
const VIDEO_OPERATION: Record<VideoType, { leaf: string; suffix: string }> = {
  t2v: { leaf: "textToVideo", suffix: "/text-to-video" },
  i2v: { leaf: "imageToVideo", suffix: "/image-to-video" },
  r2v: { leaf: "referenceToVideo", suffix: "/reference-to-video" },
};

/**
 * The `to` endpoint a `from` endpoint implies for the same model: the
 * sibling leaf or KIE id of the other operation, or the same shared callable
 * when its model id is in the `to` registry.
 */
function impliedEndpoint(
  entry: EndpointRecord,
  from: VideoType,
  to: VideoType,
  ctx: ReturnType<typeof liveRegistry>
): EndpointRecord | undefined {
  if (entry.modelId === undefined) {
    const segments = entry.dotPath.split(".");
    if (segments[segments.length - 1] !== VIDEO_OPERATION[from].leaf) {
      return undefined;
    }
    const dotPath = [...segments.slice(0, -1), VIDEO_OPERATION[to].leaf].join(
      "."
    );
    const listed = ctx.docsRows.some(
      (row) =>
        row.provider === entry.provider &&
        row.dotPath === dotPath &&
        row.method === "POST"
    );
    return listed ? { provider: entry.provider, dotPath } : undefined;
  }
  const suffix = VIDEO_OPERATION[from].suffix;
  if (entry.modelId.endsWith(suffix)) {
    const modelId =
      entry.modelId.slice(0, -suffix.length) + VIDEO_OPERATION[to].suffix;
    return Object.prototype.hasOwnProperty.call(modelInputSchemas, modelId)
      ? { ...entry, modelId }
      : undefined;
  }
  if (entry.modelId.endsWith("-to-video")) return undefined;
  // An adapter names one board's product. It does not pull that product
  // onto the derived reference-to-video board: v2v is its video-reference row.
  if (to === "r2v" && entry.adapter) return undefined;
  return ctx.registryHas(to, entry) ? entry : undefined;
}

function listFiles(dir: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir)) {
    const child = path.join(dir, entry);
    if (statSync(child).isDirectory()) found.push(...listFiles(child));
    else found.push(child);
  }
  return found;
}

/** Drop fenced examples so provider README snippets are not this guard. */
function withoutFences(source: string): string {
  return source.replace(/```[\s\S]*?```/g, "");
}

describe("frontier snapshots", () => {
  const { snapshot, endpointMap } = frontierFiles("i2v");

  it("pins the text-to-image and video rankings and Elos", () => {
    for (const [type, seed] of [
      ["t2i", T2I_SEED],
      ["t2v", T2V_SEED],
      ["i2v", I2V_SEED],
      ["v2v", V2V_SEED],
      ["r2v", R2V_SEED],
    ] as const) {
      expect(
        FRONTIER[type].entries.map(({ rank, model, creator, elo }) => [
          rank,
          model,
          creator,
          elo,
        ]),
        type
      ).toEqual(seed);
    }
  });

  it("rejects a snapshot whose ranks skip, repeat, or pass 10", () => {
    const broken = {
      ...snapshot,
      entries: snapshot.entries.map((entry, index) =>
        index === 2 ? { ...entry, rank: 2 } : entry
      ),
    };
    const problems = snapshotProblems(broken);
    expect(problems.some((problem) => problem.includes("duplicated"))).toBe(
      true
    );
    expect(problems.some((problem) => problem.includes("missing 3"))).toBe(
      true
    );

    const extra = {
      ...snapshot,
      entries: [
        ...snapshot.entries,
        { rank: 11, model: "Eleventh", creator: "Nobody", elo: 1 },
      ],
    };
    expect(
      snapshotProblems(extra).some((problem) => problem.includes("top 10"))
    ).toBe(true);
  });

  it("requires an explicit endpoint list for every leaderboard model", () => {
    const dropped = { ...endpointMap };
    delete dropped["HappyWan"];
    expect(
      endpointMapProblems(snapshot, dropped).some((problem) =>
        problem.includes("HappyWan")
      )
    ).toBe(true);
    expect(
      endpointMapProblems(snapshot, { ...endpointMap, Extra: [] }).some(
        (problem) => problem.includes("Extra")
      )
    ).toBe(true);
  });

  it("reports an endpoint URL that has left the provider source", () => {
    const problems = resolutionProblems("i2v", endpointMap, {
      ...liveRegistry(),
      sourceHasUrl: () => false,
    });
    expect(problems.length).toBeGreaterThan(0);
    expect(problems.every((problem) => problem.includes("is not in"))).toBe(
      true
    );
  });
});

describe("frontier image snapshots", () => {
  const t2i = frontierFiles("t2i");
  const i2i = frontierFiles("i2i");

  it("keeps text-to-image ids out of the edit-only registry", () => {
    const { t2i: text, i2i: edit } = kieImageTaskModels();
    expect(text.has("nano-banana-2-1")).toBe(true);
    expect(edit.has("nano-banana-2-1")).toBe(true);
    expect(text.has("gpt-image-2-text-to-image")).toBe(true);
    expect(edit.has("gpt-image-2-text-to-image")).toBe(false);
    expect(text.has("gpt-image-2-image-to-image")).toBe(false);
    expect(edit.has("gpt-image-2-image-to-image")).toBe(true);
    expect(text.has("grok-imagine-image-2-0/image-edit")).toBe(false);
    expect(edit.has("grok-imagine-image-2-0/text-to-image")).toBe(false);
    expect(edit.has("seedream/5-pro-image-to-image")).toBe(true);
    expect(text.has("seedream/5-pro-text-to-image")).toBe(true);
  });

  it("maps MAI-Image-2.7 text-to-image to fal, WaveSpeed and MachGen", () => {
    expect(t2i.endpointMap["MAI-Image-2.7"]).toEqual([
      {
        provider: "fal",
        dotPath: "microsoft.maiImage2p7.textToImage",
        pricingKey: "microsoft/mai-image-2.7/text-to-image",
      },
      {
        provider: "wavespeed",
        dotPath: "api.v3.microsoft.maiImage2p7.textToImage",
        pricingKey: "microsoft/mai-image-2.7/text-to-image",
      },
      {
        provider: "machgen",
        dotPath: "api.v0.generate",
        modelId: "MAI-Image-2.7",
      },
    ]);
  });

  it("lists Nunchux GPT Image text-to-image below max quality", () => {
    const nunchux = {
      provider: "nunchux",
      dotPath: "v2.openai.images.generations",
    };
    expect(t2i.endpointMap["GPT Image 2.6 Sunburst (max)"]).toContainEqual({
      ...nunchux,
      modelId: "gpt-image-2.6-sunburst",
    });
    expect(t2i.endpointMap["GPT Image 2.6 Flare (max)"]).toContainEqual({
      ...nunchux,
      modelId: "gpt-image-2.6-flare",
    });
    expect(t2i.endpointMap["GPT Image 2.5 Sunburst (max)"]).toContainEqual({
      ...nunchux,
      modelId: "gpt-image-2.5-sunburst",
    });
    expect(t2i.endpointMap["GPT Image 2.5 Flare (max)"]).toContainEqual({
      ...nunchux,
      modelId: "gpt-image-2.5-flare",
    });
    expect(t2i.endpointMap["GPT Image 2 (high)"]).toContainEqual({
      ...nunchux,
      modelId: "gpt-image-2",
      note: "Nunchux caps gpt-image-2 at medium quality. auto renders at medium, and high is rejected, so the board's high setting cannot be reproduced.",
    });
    // The board's (max) setting is not on this route.
    expect(
      NunchuxOpenAiImagesGenerationsRequestSchema.safeParse({
        model: "gpt-image-2.6-sunburst",
        prompt: "a red paper lantern",
        quality: "max",
      }).success
    ).toBe(false);
    expect(
      NunchuxOpenAiImagesGenerationsRequestSchema.shape.model.options[0].options
    ).toEqual([
      "gpt-image-2.6-sunburst",
      "gpt-image-2.6-flare",
      "gpt-image-2.5-sunburst",
      "gpt-image-2.5-flare",
      "gpt-image-2",
    ]);
    expect(
      NunchuxOpenAiImagesGenerationsRequestSchema.safeParse({
        model: "gpt-image-2",
        prompt: "a red paper lantern",
        quality: "high",
      }).success
    ).toBe(false);
  });

  it("maps Muse Image 2 to KIE and WaveSpeed alongside MachGen for text-to-image", () => {
    expect(frontier("t2i")).toContainEqual(
      expect.objectContaining({
        rank: 9,
        model: "Muse Image 2",
        provider: "kie",
        dotPath: "api.v1.jobs.createTask",
        modelId: "muse/image-2-0",
        price: expect.objectContaining({
          unit: "images",
          min: 0.005,
          max: 0.005,
        }),
      })
    );
    expect(t2i.endpointMap["Muse Image 2"]).toContainEqual({
      provider: "wavespeed",
      dotPath: "api.v3.meta.museImage2.textToImage",
      pricingKey: "meta/muse-image-2/text-to-image",
    });
  });

  it("maps Qwen-Image-3.5 to fal and WaveSpeed for text-to-image and image editing", () => {
    expect(frontier("t2i")).toContainEqual(
      expect.objectContaining({
        rank: 8,
        model: "Qwen-Image-3.5",
        provider: "fal",
        dotPath: "alibaba.qwenImage3p5.textToImage",
        price: expect.objectContaining({
          unit: "images",
          min: 0.012,
          max: 0.024,
        }),
      })
    );
    expect(frontier("t2i")).toContainEqual(
      expect.objectContaining({
        rank: 8,
        model: "Qwen-Image-3.5",
        provider: "wavespeed",
        dotPath: "api.v3.alibaba.qwenImage3p5.textToImage",
        price: expect.objectContaining({
          unit: "images",
          min: 0.012,
          max: 0.024,
        }),
      })
    );
    expect(t2i.endpointMap["Qwen-Image-3.5"]).toEqual([
      {
        provider: "fal",
        dotPath: "alibaba.qwenImage3p5.textToImage",
        pricingKey: "alibaba/qwen-image-3.5/text-to-image",
      },
      {
        provider: "wavespeed",
        dotPath: "api.v3.alibaba.qwenImage3p5.textToImage",
        pricingKey: "alibaba/qwen-image-3.5/text-to-image",
      },
    ]);
    expect(frontier("i2i")).toContainEqual(
      expect.objectContaining({
        rank: 5,
        model: "Qwen-Image-3.5",
        provider: "fal",
        dotPath: "alibaba.qwenImage3p5.edit",
        price: expect.objectContaining({
          unit: "images",
          min: 0.012,
          max: 0.024,
        }),
      })
    );
    expect(frontier("i2i")).toContainEqual(
      expect.objectContaining({
        rank: 5,
        model: "Qwen-Image-3.5",
        provider: "wavespeed",
        dotPath: "api.v3.alibaba.qwenImage3p5.edit",
        price: expect.objectContaining({
          unit: "images",
          min: 0.012,
          max: 0.024,
        }),
      })
    );
    expect(i2i.endpointMap["Qwen-Image-3.5"]).toEqual([
      {
        provider: "fal",
        dotPath: "alibaba.qwenImage3p5.edit",
        pricingKey: "alibaba/qwen-image-3.5/edit",
      },
      {
        provider: "wavespeed",
        dotPath: "api.v3.alibaba.qwenImage3p5.edit",
        pricingKey: "alibaba/qwen-image-3.5/edit",
      },
    ]);
  });

  it("maps WaveSpeed FLUX 3.1 Image on surviving Fast (t2i) and Quality (i2i) rows with explicit mode notes", () => {
    // On 2026-12-30, Qwen-Image-3.5 entered t2i (#8) and i2i (#5), pushing
    // FLUX 3.1 Image (Quality) off t2i and FLUX 3.1 Image (Fast) off i2i;
    // the endpoints for the leaving rows still ship.
    expect(t2i.endpointMap["FLUX 3.1 Image (Quality)"]).toBeUndefined();
    expect(t2i.endpointMap["FLUX 3.1 Image (Fast)"]).toContainEqual({
      provider: "wavespeed",
      dotPath: "api.v3.blackForestLabs.flux3p1Image.textToImage",
      pricingKey: "black-forest-labs/flux-3.1-image/text-to-image",
      note: 'WaveSpeed serves Quality and Fast on one endpoint. Pass mode="fast" for Fast; omitting mode selects Quality.',
    });
    expect(i2i.endpointMap["FLUX 3.1 Image (Quality)"]).toContainEqual({
      provider: "wavespeed",
      dotPath: "api.v3.blackForestLabs.flux3p1Image.edit",
      pricingKey: "black-forest-labs/flux-3.1-image/edit",
      note: 'WaveSpeed serves Quality and Fast on one endpoint. Omit mode or pass mode="quality" for Quality.',
    });
    expect(i2i.endpointMap["FLUX 3.1 Image (Fast)"]).toBeUndefined();
  });

  it("lists the Nunchux Kling Image 4.0 endpoint for editing", () => {
    expect(i2i.endpointMap["Kling Image 4.0"]).toContainEqual({
      provider: "nunchux",
      dotPath: "v2.klingai.imageGeneration.klingImage4p0",
      pricingKey: "klingai/image-generation/kling-image-4.0",
    });
    // Kling Image 4.0 left t2i on 2026-12-23; its endpoints still ship.
    expect(t2i.endpointMap["Kling Image 4.0"]).toBeUndefined();
  });

  // PRICING.openai prices each GPT Image id, so the rows carry no pricingKey.
  it("lists OpenAI's images calls on every mapped GPT Image row", () => {
    const openaiRows = (
      map: Record<string, ReadonlyArray<{ provider: string }>>
    ) =>
      Object.fromEntries(
        Object.entries(map).flatMap(([model, entries]) =>
          entries
            .filter((entry) => entry.provider === "openai")
            .map((entry) => [model, entry])
        )
      );
    const row = (dotPath: string, modelId: string) => ({
      provider: "openai",
      dotPath,
      modelId,
    });
    expect(openaiRows(t2i.endpointMap)).toEqual({
      "GPT Image 2.6 Sunburst (max)": row(
        "v1.images.generations",
        "gpt-image-2.6-sunburst"
      ),
      "GPT Image 2.6 Flare (max)": row(
        "v1.images.generations",
        "gpt-image-2.6-flare"
      ),
      "GPT Image 2.5 Sunburst (max)": row(
        "v1.images.generations",
        "gpt-image-2.5-sunburst"
      ),
      "GPT Image 2.5 Flare (max)": row(
        "v1.images.generations",
        "gpt-image-2.5-flare"
      ),
      "GPT Image 2 (high)": row("v1.images.generations", "gpt-image-2"),
    });
    expect(openaiRows(i2i.endpointMap)).toEqual({
      "GPT Image 2.6 Sunburst (max)": row(
        "v1.images.edits",
        "gpt-image-2.6-sunburst"
      ),
      "GPT Image 2.6 Flare (max)": row(
        "v1.images.edits",
        "gpt-image-2.6-flare"
      ),
      "GPT Image 2.5 Sunburst (max)": row(
        "v1.images.edits",
        "gpt-image-2.5-sunburst"
      ),
      "GPT Image 2.5 Flare (max)": row(
        "v1.images.edits",
        "gpt-image-2.5-flare"
      ),
    });
  });

  it("takes an unnamed t2i leaf only when its schema documents text to image", () => {
    const ctx = liveRegistry();
    expect(
      ctx.leafDocuments("t2i", { provider: "fal", dotPath: "openai.gptImage2" })
    ).toBe(true);
    for (const dotPath of [
      "openai.gptImage2.edit",
      "krea.v3.edit",
      "minimax.h3.textToVideo",
    ]) {
      expect(ctx.leafDocuments("t2i", { provider: "fal", dotPath })).toBe(
        false
      );
    }
    expect(
      resolutionProblems(
        "t2i",
        { Demo: [{ provider: "fal", dotPath: "openai.gptImage2.edit" }] },
        ctx
      )
    ).toEqual(['"Demo"[0] fal openai.gptImage2.edit is not a t2i endpoint']);
    expect(
      ctx.leafDocuments("i2i", { provider: "fal", dotPath: "openai.gptImage2" })
    ).toBe(false);
  });

  it("lists MachGen through its generate call for t2i and i2i", () => {
    expect(machgenRows(t2i.endpointMap)).toEqual({
      ...machgenGenerate(Object.keys(MACHGEN_IMAGE_IDS), MACHGEN_IMAGE_IDS),
      "Muse Image 2": [
        {
          provider: "machgen",
          dotPath: "api.v0.generate",
          modelId: "Muse-Image-2.0",
          note: "Set model to Muse-Image-2.0 and task_type to T2I. MachGen offers it to accounts with early access; ten ratios at 1K or 2K cost the same.",
        },
      ],
    });
    expect(machgenRows(i2i.endpointMap)).toEqual(
      machgenGenerate(
        [
          "MAI-Image-2.7",
          "GPT Image 2.6 Sunburst (max)",
          "GPT Image 2.6 Flare (max)",
          "GPT Image 2.5 Sunburst (max)",
          "GPT Image 2.5 Flare (max)",
          "MAI-Image-2.7-Flash",
        ],
        {
          ...MACHGEN_IMAGE_IDS,
          "MAI-Image-2.7-Flash": "MAI-Image-2.7-Flash",
        }
      )
    );
  });
});

describe("frontier video snapshots", () => {
  const t2v = frontierFiles("t2v");
  const i2v = frontierFiles("i2v");
  const v2v = frontierFiles("v2v");
  const r2v = frontierFiles("r2v");
  /** The boards r2v re-ranks, in the order its snapshot names them. */
  const sources = [t2v.snapshot, i2v.snapshot].map((snapshot) => ({
    leaderboardId: snapshot.leaderboardId ?? "",
    entries: snapshot.entries,
  }));

  it("resolves Dreamina Seedance 2.6 on each supported video route", () => {
    const model = "Dreamina Seedance 2.6";
    const ctx = liveRegistry();
    const kie = {
      provider: "kie",
      dotPath: "api.v1.jobs.createTask",
      modelId: "bytedance/seedance-2-6",
    };
    const machgen = {
      provider: "machgen",
      dotPath: "api.v0.generate",
      modelId: "Seedance-2.6",
    };
    const nunchux = {
      provider: "nunchux",
      dotPath: "v2.bytedance.contents.generations.tasks",
      modelId: "dreamina-seedance-2-6-261215",
    };
    for (const [type, board] of [
      ["t2v", t2v],
      ["i2v", i2v],
      ["r2v", r2v],
      ["v2v", v2v],
    ] as const) {
      const routes = board.endpointMap[model];
      const operation = VIDEO_OPERATION[type === "v2v" ? "r2v" : type];
      const fal = {
        provider: "fal",
        dotPath: `bytedance.seedance2p6.${operation.leaf}`,
        pricingKey: `bytedance/seedance-2.6${operation.suffix}`,
      };
      // fal edits through reference-to-video. WaveSpeed has a dedicated
      // edit route and Nunchux v2 only documents reference inputs.
      if (type === "v2v") {
        expect(routes).toEqual([
          fal,
          {
            provider: "wavespeed",
            dotPath: "api.v3.bytedance.seedance2p6.videoEdit",
            pricingKey: "bytedance/seedance-2.6/video-edit",
          },
          kie,
          machgen,
        ]);
      } else {
        expect(routes).toEqual([
          fal,
          kie,
          machgen,
          {
            provider: "wavespeed",
            dotPath: `api.v3.${fal.dotPath}`,
            pricingKey: fal.pricingKey,
          },
          nunchux,
        ]);
      }
      expect(resolutionProblems(type, { [model]: routes }, ctx)).toEqual([]);
      for (const route of routes) expect(frontierPrice(route)).not.toBeNull();
    }
  });

  it("refuses a derived entry out of order, off its sources, or unmapped", () => {
    const entries = r2v.snapshot.entries;
    const problemsFor = (
      changed: Array<(typeof entries)[number]>,
      endpointMap = r2v.endpointMap,
      boards = sources
    ) =>
      derivedProblems(
        { ...r2v.snapshot, entries: changed },
        endpointMap,
        boards
      );

    // MAGI-2 (1156) ahead of Dreamina Seedance 2.5 (1158).
    const swapped = [entries[8], entries[7], ...entries.slice(9)];
    expect(
      problemsFor([...entries.slice(0, 7), ...swapped]).some((problem) =>
        problem.includes("best Elo down")
      )
    ).toBe(true);
    // Equal Elos keep source order. No two live models tie, so raise
    // Hyperflow H3 (1155, t2v) to MAGI-2's 1156 (i2v): the t2v model comes
    // first when tied, and MAGI-2 ahead of Hyperflow H3 is refused.
    expect(entries.slice(8).map((entry) => entry.model)).toEqual([
      "MAGI-2",
      "Hyperflow H3",
    ]);
    const tie = (entry: (typeof entries)[number]) =>
      entry.model === "Hyperflow H3" ? { ...entry, elo: 1156 } : entry;
    const tied = entries.map(tie);
    const tiedSources = sources.map((source) => ({
      ...source,
      entries: source.entries.map(tie),
    }));
    const tiedOrdered = [...tied.slice(0, 8), tied[9], tied[8]].map(
      (entry, index) => ({ ...entry, rank: index + 1 })
    );
    expect(
      tiedOrdered.slice(8).map((entry) => [entry.model, entry.elo])
    ).toEqual([
      ["Hyperflow H3", 1156],
      ["MAGI-2", 1156],
    ]);
    expect(problemsFor(tiedOrdered, r2v.endpointMap, tiedSources)).toEqual([]);
    expect(
      problemsFor(tied, r2v.endpointMap, tiedSources).some((problem) =>
        problem.includes("best Elo down")
      )
    ).toBe(true);
    // Dreamina Seedance 2.6 scores 1217 on i2v and 1236 on t2v.
    expect(
      problemsFor(
        entries.map((entry) =>
          entry.model === "Dreamina Seedance 2.6"
            ? { ...entry, elo: 1217 }
            : entry
        )
      ).some((problem) => problem.includes("elo must be 1236"))
    ).toBe(true);
    // Hyperflow H3 reaches r2v from t2v alone, so a creator that board
    // does not give it (here MiniMax, whose H3 it is built on) is refused.
    const creditMiniMax = (entry: (typeof entries)[number]) =>
      entry.model === "Hyperflow H3" ? { ...entry, creator: "MiniMax" } : entry;
    expect(
      problemsFor(
        entries.map(creditMiniMax),
        r2v.endpointMap,
        sources.map((source) =>
          source.leaderboardId === "AA-Video-I2V v2.1"
            ? { ...source, entries: source.entries.map(creditMiniMax) }
            : source
        )
      ).some((problem) => problem.includes("AA-Video-T2V v2.1 gives it"))
    ).toBe(true);
    // Aleph 2.0 is on the video-editing board, which r2v does not re-rank.
    expect(
      problemsFor([
        ...entries,
        { rank: 7, model: "Aleph 2.0", creator: "Runway", elo: 1006 },
      ]).some((problem) => problem.includes("is in no source snapshot"))
    ).toBe(true);
    expect(
      problemsFor(entries, { ...r2v.endpointMap, "MAGI-2": [] }).some(
        (problem) => problem.includes("has no endpoint")
      )
    ).toBe(true);
  });

  it("refuses a derived snapshot with a leaderboardId or without sources", () => {
    expect(
      snapshotProblems({ ...r2v.snapshot, leaderboardId: "AA-Video-R2V" })
    ).toContain(
      "a derived snapshot names its sources instead of a leaderboardId"
    );
    expect(snapshotProblems({ ...r2v.snapshot, sources: [] })).toContain(
      "snapshot.sources must list the source leaderboard ids"
    );
    expect(
      snapshotProblems({ ...t2v.snapshot, sources: ["AA-Video-I2V v2.1"] })
    ).toContain("snapshot.sources belongs to a derived snapshot");
  });

  it("sorts KIE video ids into the t2v, v2v and r2v registries", () => {
    const { t2v: text, v2v: edit, r2v: reference } = kieVideoTaskModels();
    for (const id of [
      "wan/3-0-video",
      "minimax-h3/text-to-video",
      "bytedance/seedance-2-5",
      "google/gemini-omni-flash-1-1",
      "google/gemini-omni-flash-1-2",
    ]) {
      expect(text.has(id), id).toBe(true);
    }
    for (const id of [
      "minimax-h3/image-to-video",
      "minimax-h3/reference-to-video",
      "grok-imagine-video-1-5-preview",
      "kling-3.0-omni/transformation",
      "bytedance/seedance-2-5-draft",
    ]) {
      expect(text.has(id), id).toBe(false);
    }
    for (const id of [
      "happyhorse/video-edit",
      "wan/2-7-videoedit",
      "kling-3.0-omni/transformation",
      "google/gemini-omni-flash-1-2",
    ]) {
      expect(edit.has(id), id).toBe(true);
    }
    for (const id of [
      "minimax-h3/text-to-video",
      "topaz/video-upscale",
      "volcengine/video-to-video-lip-sync",
      "pixverse-v6/extend",
    ]) {
      expect(edit.has(id), id).toBe(false);
    }
    for (const id of [
      "minimax-h3/reference-to-video",
      "happyhorse-1-1/reference-to-video",
      "wan/3-0-video",
      "google/gemini-omni-flash-1-1",
      "google/gemini-omni-flash-1-2",
    ]) {
      expect(reference.has(id), id).toBe(true);
    }
    for (const id of [
      "grok-imagine/image-to-video",
      "happyhorse-1-1/image-to-video",
      "minimax-h3/text-to-video",
    ]) {
      expect(reference.has(id), id).toBe(false);
    }
  });

  it("maps Muse Video 2 (720p) to KIE muse/video-2-0 on t2v and r2v alongside fal and WaveSpeed", () => {
    const { t2v: text, r2v: reference } = kieVideoTaskModels();
    expect(text.has("muse/video-2-0")).toBe(true);
    expect(reference.has("muse/video-2-0")).toBe(true);
    expect(t2v.endpointMap["Muse Video 2 (720p)"]).toContainEqual({
      provider: "kie",
      dotPath: "api.v1.jobs.createTask",
      modelId: "muse/video-2-0",
      note: "KIE's one muse/video-2-0 id covers every usage; text to video means a prompt with no reference media. 6 credits ($0.03) per generated second at 720p, sound included.",
    });
    expect(r2v.endpointMap["Muse Video 2 (720p)"]).toContainEqual({
      provider: "kie",
      dotPath: "api.v1.jobs.createTask",
      modelId: "muse/video-2-0",
      note: "KIE's one muse/video-2-0 id covers every usage; reference to video means any mix of reference_images (up to 20), reference_videos (up to 5) and reference_audios (up to 5) named @ImageN, @VideoN or @AudioN in the prompt. 6 credits ($0.03) per generated second at 720p, sound and reference images included.",
    });
    for (const type of ["t2v", "r2v"] as const) {
      expect(frontier(type)).toContainEqual(
        expect.objectContaining({
          rank: 2,
          model: "Muse Video 2 (720p)",
          provider: "kie",
          dotPath: "api.v1.jobs.createTask",
          modelId: "muse/video-2-0",
          price: expect.objectContaining({
            unit: "seconds",
            min: 0.03,
            max: 0.03,
          }),
        })
      );
    }
  });

  it("lists MachGen through its generate call for each supported video mode", () => {
    const expected = (models: string[]) => machgenGenerate(models, MACHGEN_IDS);
    const hyperflow = {
      provider: "machgen",
      dotPath: "api.v0.generate",
      modelId: "MiniMax-H3-Turbo",
      adapter: "hyperflow",
      note: "The open weights are the product, reached through MiniMax-H3-Turbo at 480p and 768p. Video-to-video is reference-to-video with a video reference.",
    };
    expect(machgenRows(t2v.endpointMap)).toEqual({
      ...expected([
        "Kling 4.5 Preview",
        "Dreamina Seedance 2.6",
        "Wan 3.0",
        "MiniMax H3 (768p)",
      ]),
      "Hyperflow H3": [hyperflow],
    });
    expect(machgenRows(i2v.endpointMap)).toEqual({
      ...expected([
        "Kling 4.5 Preview",
        "Dreamina Seedance 2.6",
        "Dreamina Seedance 2.5",
        "Dreamina Seedance 2.0",
      ]),
    });
    expect(machgenRows(r2v.endpointMap)).toEqual({
      ...expected([
        "Dreamina Seedance 2.6",
        "Wan 3.0",
        "MiniMax H3 (768p)",
        "Dreamina Seedance 2.5",
      ]),
      "Hyperflow H3": [hyperflow],
    });
    expect(machgenRows(v2v.endpointMap)).toEqual({
      ...expected([
        "Dreamina Seedance 2.6",
        "Gemini Omni Flash 1.2",
        "Dreamina Seedance 2.5",
      ]),
      "Hyperflow H3": [hyperflow],
    });
  });

  it("refuses a MachGen id on a type MachGen does not run it for", () => {
    const ctx = liveRegistry();
    const refused = (type: string, modelId: string) =>
      resolutionProblems(
        type,
        {
          Demo: [{ provider: "machgen", dotPath: "api.v0.generate", modelId }],
        },
        ctx
      ).some((problem) => problem.includes(`machgen ${type} model registry`));
    expect(refused("i2v", "Grok-Imagine-Video-1.5")).toBe(false);
    expect(refused("t2v", "Grok-Imagine-Video-1.5")).toBe(true);
    expect(refused("r2v", "Grok-Imagine-Video-1.5")).toBe(true);
    for (const type of ["t2v", "i2v", "r2v"]) {
      expect(refused(type, "Topaz-Video-Precision"), type).toBe(true);
    }
    expect(refused("i2v", "MiniMax-H3-Turbo")).toBe(false);
    expect(refused("t2v", "Vidu-Q4-Preview")).toBe(true);
    expect(refused("v2v", "MiniMax-H3-Turbo")).toBe(true);
    expect(
      resolutionProblems(
        "v2v",
        {
          Demo: [
            {
              provider: "machgen",
              dotPath: "api.v0.generate",
              modelId: "MiniMax-H3-Turbo",
              adapter: "hyperflow",
            },
          ],
        },
        ctx
      )
    ).toEqual([]);
    expect(
      impliedEndpoint(
        {
          provider: "machgen",
          dotPath: "api.v0.generate",
          modelId: "MiniMax-H3-Turbo",
          adapter: "hyperflow",
        },
        "t2v",
        "r2v",
        ctx
      )
    ).toBeUndefined();
    expect(refused("v2v", "Seedance-2.5")).toBe(false);
    expect(refused("v2v", "Gemini-Omni-1.2-Flash")).toBe(false);
    expect(refused("t2v", "Gemini-Omni-1.2-Flash")).toBe(false);
    expect(refused("i2v", "Gemini-Omni-1.2-Flash")).toBe(false);
    expect(refused("r2v", "Gemini-Omni-1.2-Flash")).toBe(false);
    expect(refused("i2v", "Seedance-2.5-Flash")).toBe(false);
    expect(refused("r2v", "Seedance-2.5-Flash")).toBe(false);
    // No edit operation on its R2V surface.
    expect(refused("v2v", "Seedance-2.5-Flash")).toBe(true);
    // Kling 4.0 runs I2V and R2V (reference and edit); T2V is not wired yet.
    expect(refused("i2v", "Kling-v4")).toBe(false);
    expect(refused("t2v", "Kling-v4")).toBe(true);
    expect(refused("r2v", "Kling-v4")).toBe(false);
    expect(refused("v2v", "Kling-v4")).toBe(false);
    // Kling 4.5 Preview runs T2V and I2V, and has no R2V.
    expect(refused("t2v", "Kling-v4.5-preview")).toBe(false);
    expect(refused("i2v", "Kling-v4.5-preview")).toBe(false);
    expect(refused("r2v", "Kling-v4.5-preview")).toBe(true);
    expect(refused("v2v", "Kling-v4.5-preview")).toBe(true);
    expect(refused("v2v", "Seedance-2.0")).toBe(true);
    expect(refused("v2v", "Alibaba-Wan-3.0")).toBe(true);
    expect(refused("t2i", "MiniMax-H3")).toBe(true);
    expect(refused("t2i", "GPT-Image-2")).toBe(false);
    expect(refused("i2i", "Nano-Banana-2")).toBe(false);
    expect(refused("i2v", "GPT-Image-2")).toBe(true);
    expect(refused("v2v", "Nano-Banana-2.1")).toBe(true);
  });
});

describe("frontier speech snapshots", () => {
  const tts = frontierFiles("tts");
  const ttsClone = frontierFiles("tts-clone");

  it("pins the tts and tts-clone top-10 snapshots and unmapped models", () => {
    expect(structuralProblems()).toEqual([]);
    expect(tts.snapshot.capturedOn).toBe("2026-12-31");
    expect(ttsClone.snapshot.capturedOn).toBe("2026-12-29");
    expect(
      tts.snapshot.entries.map((entry) => [
        entry.rank,
        entry.model,
        entry.creator,
        entry.elo,
      ])
    ).toEqual(TTS_SEED);
    expect(
      ttsClone.snapshot.entries.map((entry) => [
        entry.rank,
        entry.model,
        entry.creator,
        entry.elo,
      ])
    ).toEqual(TTS_CLONE_SEED);

    const unmappedOf = (map: Record<string, EndpointRecord[]>) =>
      Object.entries(map)
        .filter(([, list]) => list.length === 0)
        .map(([model]) => model);
    expect(unmappedOf(tts.endpointMap)).toEqual(TTS_UNMAPPED);
    expect(unmappedOf(ttsClone.endpointMap)).toEqual(TTS_CLONE_UNMAPPED);
  });

  it("resolves every mapped tts and tts-clone endpoint against live provider registries and pricing", () => {
    const ctx = liveRegistry();
    expect(resolutionProblems("tts", tts.endpointMap, ctx)).toEqual([]);
    expect(resolutionProblems("tts-clone", ttsClone.endpointMap, ctx)).toEqual(
      []
    );

    const fal = createFal({ apiKey: "frontier" }) as unknown as Record<
      string,
      unknown
    >;
    const wavespeed = createWaveSpeed({
      apiKey: "frontier",
    }) as unknown as Record<string, unknown>;
    for (const entries of Object.values(tts.endpointMap)) {
      for (const entry of entries) {
        if (entry.provider === "fal") {
          expect(
            falLeafSynthesizesSpeech(fal, entry.dotPath),
            entry.dotPath
          ).toBe(true);
        }
        if (entry.provider === "wavespeed") {
          expect(
            wavespeedLeafSynthesizesSpeech(wavespeed, entry.dotPath),
            entry.dotPath
          ).toBe(true);
        }
        expect(() => frontierPrice(entry)).not.toThrow();
      }
    }
    for (const entries of Object.values(ttsClone.endpointMap)) {
      for (const entry of entries) {
        if (entry.provider === "fal") {
          expect(falLeafClonesVoice(fal, entry.dotPath), entry.dotPath).toBe(
            true
          );
        }
        if (entry.provider === "wavespeed") {
          expect(
            wavespeedLeafClonesVoice(wavespeed, entry.dotPath),
            entry.dotPath
          ).toBe(true);
        }
        expect(() => frontierPrice(entry)).not.toThrow();
      }
    }

    // fal and WaveSpeed ElevenLabs TTS leaves accept only preset voice names or
    // voice IDs, not reference audio clips, so they stay off tts-clone.
    expect(falLeafClonesVoice(fal, "elevenlabs.tts.elevenV4")).toBe(false);
    expect(falLeafClonesVoice(fal, "elevenlabs.tts.elevenV4Turbo")).toBe(false);
    expect(
      wavespeedLeafClonesVoice(wavespeed, "api.v3.elevenlabs.elevenV4")
    ).toBe(false);
    expect(
      wavespeedLeafClonesVoice(wavespeed, "api.v3.elevenlabs.elevenV4Turbo")
    ).toBe(false);
    // Gemini 3.8 Flash TTS on WaveSpeed picks prebuilt voices by name, for one
    // speaker or two, and takes no reference audio.
    expect(
      wavespeedLeafClonesVoice(
        wavespeed,
        "api.v3.google.gemini3p8Flash.textToSpeech"
      )
    ).toBe(false);
    expect(falLeafClonesVoice(fal, "heygen.heygenVoice")).toBe(true);
    expect(falLeafClonesVoice(fal, "heygen.heygenVoice.turbo")).toBe(true);
    expect(wavespeedLeafClonesVoice(wavespeed, "api.v3.heygen.voice")).toBe(
      true
    );
    expect(
      wavespeedLeafClonesVoice(wavespeed, "api.v3.heygen.voice.turbo")
    ).toBe(true);
  });

  it("sorts KIE audio ids into the tts registry and checks ElevenLabs TTS schema support", () => {
    const kieTts = kieAudioTtsModels();
    expect(kieTts.has("google/gemini-3-8-flash-tts")).toBe(true);
    expect(kieTts.has("elevenlabs/text-to-speech-multilingual-v2")).toBe(true);
    expect(kieTts.has("elevenlabs/text-to-speech-v4")).toBe(true);
    expect(kieTts.has("elevenlabs/text-to-speech-v4-turbo")).toBe(true);
    expect(kieTts.has("elevenlabs/audio-isolation")).toBe(false);
    expect(kieTts.has("elevenlabs/sound-effect-v2")).toBe(false);

    // ElevenLabs v1.textToSpeech lists eleven_v4 and eleven_v4_turbo directly,
    // while unlisted non-versioned ids are rejected by the schema.
    expect(
      ElevenLabsTextToSpeechRequestSchema.safeParse({
        text: "Hello",
        model_id: "eleven_v4",
      }).success
    ).toBe(true);
    expect(
      ElevenLabsTextToSpeechRequestSchema.safeParse({
        text: "Hello",
        model_id: "eleven_v4_turbo",
      }).success
    ).toBe(true);
    expect(
      ElevenLabsTextToSpeechRequestSchema.safeParse({
        text: "Hello",
        model_id: "eleven_v4_turbo_bogus",
      }).success
    ).toBe(false);

    const ctx = liveRegistry();
    expect(
      resolutionProblems(
        "tts",
        {
          "Eleven v4 Turbo": [
            {
              provider: "elevenlabs",
              dotPath: "v1.textToSpeech",
              modelId: "eleven_v4_turbo",
            },
          ],
        },
        ctx
      )
    ).toEqual([]);
    expect(
      resolutionProblems(
        "tts",
        {
          "Eleven v4 Turbo": [
            {
              provider: "elevenlabs",
              dotPath: "v1.textToSpeech",
              modelId: "eleven_v4_turbo_bogus",
            },
          ],
        },
        ctx
      )
    ).toEqual([
      '"Eleven v4 Turbo"[0] elevenlabs v1.textToSpeech model eleven_v4_turbo_bogus is not in the elevenlabs tts model registry',
    ]);
    expect(
      resolutionProblems(
        "tts-clone",
        {
          "Gemini 3.8 Flash TTS": [
            {
              provider: "kie",
              dotPath: "api.v1.jobs.createTask",
              modelId: "google/gemini-3-8-flash-tts",
            },
          ],
        },
        ctx
      )
    ).toEqual([
      '"Gemini 3.8 Flash TTS"[0] kie api.v1.jobs.createTask model google/gemini-3-8-flash-tts is not in the kie tts-clone model registry',
    ]);
  });

  it("maps exact tts and tts-clone endpoints and keeps older model versions unmapped", () => {
    expect(tts.endpointMap["Eleven v4 Turbo"]).toEqual([
      {
        provider: "fal",
        dotPath: "elevenlabs.tts.elevenV4Turbo",
        pricingKey: "elevenlabs/tts/eleven-v4-turbo",
      },
      {
        provider: "elevenlabs",
        dotPath: "v1.textToSpeech",
        modelId: "eleven_v4_turbo",
      },
      {
        provider: "kie",
        dotPath: "api.v1.jobs.createTask",
        modelId: "elevenlabs/text-to-speech-v4-turbo",
      },
      {
        provider: "wavespeed",
        dotPath: "api.v3.elevenlabs.elevenV4Turbo",
        pricingKey: "elevenlabs/eleven-v4-turbo",
      },
    ]);
    expect(tts.endpointMap["Eleven v4"]).toEqual([
      {
        provider: "fal",
        dotPath: "elevenlabs.tts.elevenV4",
        pricingKey: "elevenlabs/tts/eleven-v4",
      },
      {
        provider: "elevenlabs",
        dotPath: "v1.textToSpeech",
        modelId: "eleven_v4",
      },
      {
        provider: "kie",
        dotPath: "api.v1.jobs.createTask",
        modelId: "elevenlabs/text-to-speech-v4",
      },
      {
        provider: "machgen",
        dotPath: "api.v0.generate",
        modelId: "Eleven-v4",
        note: "task_type T2S with audio_config.voice_id from the account's voice library (premade voices such as JBFqnCBsd6RMkjVDRZzb); T2D takes audio_config.turns of up to 10 voices. Billed per character of the spoken text.",
      },
      {
        provider: "wavespeed",
        dotPath: "api.v3.elevenlabs.elevenV4",
        pricingKey: "elevenlabs/eleven-v4",
      },
    ]);
    expect(tts.endpointMap["Fish Audio S3 Pro"]).toEqual([
      {
        provider: "machgen",
        dotPath: "api.v0.generate",
        modelId: "Fish-S3-Pro",
        note: "task_type T2S with audio_config.voice_id from the account's Fish Audio voice library (premade voices such as 933563129e564b19a115bedd57b7406a); T2D takes up to 20 audio_config.turns across up to 10 voices. Billed per UTF-8 byte of the spoken text (T2D prepends <|speaker:N|> lines).",
      },
    ]);
    // Fish Audio Drama 3 left tts on 2026-12-18; its MachGen endpoint still ships.
    expect(tts.endpointMap["Fish Audio Drama 3"]).toBeUndefined();
    expect(tts.endpointMap["Gemini 3.8 Flash TTS"]).toBeUndefined();
    expect(tts.endpointMap["Sonic 3.6"]).toBeUndefined();
    expect(tts.endpointMap["Simba 3.5"]).toBeUndefined();
    expect(tts.endpointMap["Lightning V3.1 Pro (Oct 2026)"]).toEqual([]);
    expect(tts.endpointMap["Gradium TTS"]).toEqual([]);

    expect(ttsClone.endpointMap["HeyGen Voice"]).toEqual([
      {
        provider: "fal",
        dotPath: "heygen.heygenVoice",
        pricingKey: "heygen/heygen-voice",
        note: "Pass reference_audio_url to clone a single speaker (only the first 3 minutes are used); omitting it selects a public voice.",
      },
      {
        provider: "wavespeed",
        dotPath: "api.v3.heygen.voice",
        pricingKey: "heygen/voice",
        note: "Pass reference_audio to clone a single speaker (only the first 3 minutes are used); omitting it selects a public voice. Minimum charge is 1,000 characters ($0.035) per request.",
      },
    ]);
    expect(ttsClone.endpointMap["HeyGen Voice Turbo"]).toEqual([
      {
        provider: "fal",
        dotPath: "heygen.heygenVoice.turbo",
        pricingKey: "heygen/heygen-voice/turbo",
        note: "Pass reference_audio_url to clone a single speaker (only the first 3 minutes are used); omitting it selects a public voice.",
      },
      {
        provider: "wavespeed",
        dotPath: "api.v3.heygen.voice.turbo",
        pricingKey: "heygen/voice/turbo",
        note: "Pass reference_audio to clone a single speaker (only the first 3 minutes are used); omitting it selects a public voice. Minimum charge is 1,000 characters ($0.005) per request.",
      },
    ]);
    // Eleven v4 and Eleven v4 Turbo left tts-clone on 2026-12-18; their
    // elevenlabs v1.textToSpeech endpoints stay on tts.
    expect(ttsClone.endpointMap["Eleven v4"]).toBeUndefined();
    expect(ttsClone.endpointMap["Eleven v4 Turbo"]).toBeUndefined();
    expect(ttsClone.endpointMap["QwenAudio4-TTS-Preview"]).toBeUndefined();
    expect(tts.endpointMap["Qwen-Audio-4-TTS"]).toEqual([
      {
        provider: "alibaba",
        dotPath: "api.v1.services.audio.tts.speechSynthesizer",
        modelId: "qwen-audio-4-tts",
        note: "Pass a qwen-audio-4-tts system voice (e.g. longanhuan_v4) as input.voice; the response returns an audio URL valid for 24 hours. Price is the International (Singapore) list rate ($0.2 per 10,000 characters, a Chinese character counting as 2); China (Beijing) lists $0.197866 per 10,000 characters.",
      },
      {
        provider: "wavespeed",
        dotPath: "api.v3.alibaba.qwenAudio4.tts",
        pricingKey: "alibaba/qwen-audio-4/tts",
        note: "On WaveSpeed, choose one of 33 presets or omit voice for longanlingxin_v4. Each Han character counts twice toward the price and the 20,000-character limit.",
      },
    ]);
    expect(ttsClone.endpointMap["Qwen-Audio-4-TTS"]).toEqual([
      {
        provider: "alibaba",
        dotPath: "api.v1.services.audio.tts.speechSynthesizer",
        modelId: "qwen-audio-4-tts",
        note: "Two-step cloning: create a voice with api.v1.services.audio.tts.customization (model voice-enrollment, action create_voice, target_model qwen-audio-4-tts, a 10-20 s reference recording as audio; free), poll query_voice until status is OK, then pass its voice_id as input.voice to api.v1.services.audio.tts.speechSynthesizer. Set input.speech_mode to similarity to stay closest to the reference recording. Price is the International (Singapore) list rate ($0.2 per 10,000 characters); China (Beijing) lists $0.197866.",
      },
    ]);

    expect(tts.endpointMap["Qwen-Audio-3.1-TTS-Plus"]).toEqual([
      {
        provider: "alibaba",
        dotPath: "api.v1.services.audio.tts.speechSynthesizer",
        modelId: "qwen-audio-3.1-tts-plus",
        note: "Pass a system voice listed for the model (e.g. longanhuan_v3.1) as input.voice; the response returns an audio URL valid for 24 hours. Price is the International (Singapore) list rate ($0.3 per 10,000 characters, a Chinese character counting as 2); China (Beijing) lists $0.2 per 10,000 characters.",
      },
      {
        provider: "fal",
        dotPath: "alibaba.qwenAudio3p1Tts.plus",
        pricingKey: "alibaba/qwen-audio-3.1-tts/plus",
      },
    ]);

    expect(ttsClone.endpointMap["Qwen-Audio-3.1-TTS-Plus"]).toEqual([
      {
        provider: "alibaba",
        dotPath: "api.v1.services.audio.tts.speechSynthesizer",
        modelId: "qwen-audio-3.1-tts-plus",
        note: "Two-step cloning: create a voice with api.v1.services.audio.tts.customization (model voice-enrollment, action create_voice, target_model qwen-audio-3.1-tts-plus, a 10-20 s reference recording as audio; free), poll query_voice until status is OK, then pass its voice_id as input.voice to api.v1.services.audio.tts.speechSynthesizer. Price is the International (Singapore) list rate ($0.3 per 10,000 characters); China (Beijing) lists $0.2.",
      },
    ]);

    expect(ttsClone.endpointMap["Qwen-Audio-3.1-TTS-Flash"]).toEqual([
      {
        provider: "alibaba",
        dotPath: "api.v1.services.audio.tts.speechSynthesizer",
        modelId: "qwen-audio-3.1-tts-flash",
        note: "Two-step cloning: create a voice with api.v1.services.audio.tts.customization (model voice-enrollment, action create_voice, target_model qwen-audio-3.1-tts-flash, a 10-20 s reference recording as audio; free), poll query_voice until status is OK, then pass its voice_id as input.voice to api.v1.services.audio.tts.speechSynthesizer. Token-billed: China (Beijing) lists $0.212 / $1.696 per 1M input / output tokens; International (Singapore) and EU (Frankfurt) list $0.23 / $1.87.",
      },
    ]);

    // Older versions (fal alibaba.qwenAudio3Tts = 3.0 Flash; fal
    // bytedance.seedSpeech.tts.v2 = v2) are never aliased as 3.1 or 3.0.
    expect(ttsClone.endpointMap["Seed TTS 3.0"]).toEqual([]);
  });
});

describe("frontier music snapshots", () => {
  const vocal = frontierFiles("music-vocal");
  const instrumental = frontierFiles("music-instrumental");
  const fal = createFal({ apiKey: "frontier" }) as unknown as Record<
    string,
    unknown
  >;
  const wavespeed = createWaveSpeed({
    apiKey: "frontier",
  }) as unknown as Record<string, unknown>;
  const MUREKA_DEFAULT = 'Leave model at its default, "mureka-9.5".';
  const MUREKA_BGM = {
    provider: "wavespeed",
    dotPath: "api.v3.murekaAi.murekaV9p5.generateBgm",
    pricingKey: "mureka-ai/mureka-v9.5/generate-bgm",
    note: "Background music without vocals; one track per request at a flat price.",
  };
  const MUREKA_SONG = {
    provider: "wavespeed",
    dotPath: "api.v3.murekaAi.murekaV9p5.generateSong",
    pricingKey: "mureka-ai/mureka-v9.5/generate-song",
    note: "Lyrics-based song generation; one song per request at a flat price.",
  };
  const MUREKA_PROMPT_SONG = {
    provider: "wavespeed",
    dotPath: "api.v3.murekaAi.murekaV9p5.promptToSong",
    pricingKey: "mureka-ai/mureka-v9.5/prompt-to-song",
    note: "Prompt-only song generation (no lyrics input; use generateSong to supply lyrics); one song per request at a flat price.",
  };
  const MUREKA_9 = 'Set model to "mureka-9"; the default is "mureka-9.5".';
  const MUREKA_9_BGM = {
    provider: "wavespeed",
    dotPath: "api.v3.murekaAi.murekaV9.generateBgm",
    pricingKey: "mureka-ai/mureka-v9/generate-bgm",
    note: "Background music without vocals; set number_of_songs (1-3, default 1), billed per track.",
  };
  const MUREKA_9_SONG = {
    provider: "wavespeed",
    dotPath: "api.v3.murekaAi.murekaV9.generateSong",
    pricingKey: "mureka-ai/mureka-v9/generate-song",
    note: "Lyrics-based song generation; set number_of_songs (1-3, default 1), billed per song.",
  };

  it("pins the music-vocal and music-instrumental top-10 snapshots and unmapped models", () => {
    expect(structuralProblems()).toEqual([]);
    expect(vocal.snapshot.capturedOn).toBe("2026-12-28");
    expect(instrumental.snapshot.capturedOn).toBe("2026-12-28");
    expect(vocal.snapshot.leaderboardId).toBe("AA-Music-Vocal v1.1");
    expect(instrumental.snapshot.leaderboardId).toBe(
      "AA-Music-Instrumental v1.1"
    );
    expect(
      vocal.snapshot.entries.map((entry) => [
        entry.rank,
        entry.model,
        entry.creator,
        entry.elo,
      ])
    ).toEqual(MUSIC_VOCAL_SEED);
    expect(
      instrumental.snapshot.entries.map((entry) => [
        entry.rank,
        entry.model,
        entry.creator,
        entry.elo,
      ])
    ).toEqual(MUSIC_INSTRUMENTAL_SEED);

    const unmappedOf = (map: Record<string, EndpointRecord[]>) =>
      Object.entries(map)
        .filter(([, list]) => list.length === 0)
        .map(([model]) => model);
    expect(unmappedOf(vocal.endpointMap)).toEqual(MUSIC_VOCAL_UNMAPPED);
    expect(unmappedOf(instrumental.endpointMap)).toEqual(
      MUSIC_INSTRUMENTAL_UNMAPPED
    );
  });

  it("maps Mureka V9.6 on the vocal board to fal and WaveSpeed", () => {
    const song = {
      provider: "fal",
      dotPath: "mureka.v9p6.generate.song",
      pricingKey: "mureka/v9.6/generate/song",
    };
    const wavespeedSong = {
      provider: "wavespeed",
      dotPath: "api.v3.murekaAi.murekaV9p6.generateSong",
      pricingKey: "mureka-ai/mureka-v9.6/generate-song",
    };
    expect(vocal.endpointMap["Mureka V9.6"]).toEqual([
      { ...song, note: expect.stringContaining("supply lyrics ($0.15/song)") },
      {
        ...wavespeedSong,
        note: "Lyrics-based song generation; set duration (120-300 seconds) for a target length; one song per request at a flat price.",
      },
    ]);
    expect(frontierPrice(wavespeedSong)).toEqual({
      unit: "generations",
      min: 0.225,
      max: 0.225,
      url: "https://wavespeed.ai/models/mureka-ai/mureka-v9.6/generate-song",
      asOf: "2026-12-29",
    });
    // The WaveSpeed leaf requires lyrics, so it stays off music-instrumental.
    expect(
      wavespeedLeafComposesMusic(
        wavespeed,
        wavespeedSong.dotPath,
        "music-instrumental"
      )
    ).toBe(false);
    expect(frontierPrice(song)).toEqual({
      unit: "generations",
      min: 0.15,
      max: 0.5,
      url: "https://fal.ai/models/mureka/v9.6/generate/song",
      asOf: "2026-12-28",
    });
    expect(falLeafComposesMusic(fal, song.dotPath, "music-instrumental")).toBe(
      false
    );
  });

  it("maps Mureka V9.6 on the instrumental board to fal and WaveSpeed", () => {
    const track = {
      provider: "fal",
      dotPath: "mureka.v9p6.generate.instrumental",
      pricingKey: "mureka/v9.6/generate/instrumental",
    };
    const wavespeedTrack = {
      provider: "wavespeed",
      dotPath: "api.v3.murekaAi.murekaV9p6.generateBgm",
      pricingKey: "mureka-ai/mureka-v9.6/generate-bgm",
    };
    expect(instrumental.endpointMap["Mureka V9.6"]).toEqual([
      { ...track, note: expect.stringContaining("flat $0.15 per track") },
      {
        ...wavespeedTrack,
        note: "Background music without vocals; set duration (120-300 seconds) for a target length; one track per request at a flat price.",
      },
    ]);
    expect(frontierPrice(wavespeedTrack)).toEqual({
      unit: "generations",
      min: 0.225,
      max: 0.225,
      url: "https://wavespeed.ai/models/mureka-ai/mureka-v9.6/generate-bgm",
      asOf: "2026-12-29",
    });
    expect(frontierPrice(track)).toEqual({
      unit: "generations",
      min: 0.15,
      max: 0.15,
      url: "https://fal.ai/models/mureka/v9.6/generate/instrumental",
      asOf: "2026-12-28",
    });
    expect(falLeafComposesMusic(fal, track.dotPath, "music-vocal")).toBe(false);
  });

  it("maps ACE Music v1 on the vocal board at one flat price per song", () => {
    const aceMusic = {
      provider: "wavespeed",
      dotPath: "api.v3.aceMusic.aceMusicV1",
      pricingKey: "ace-music/ace-music-v1",
    };
    expect(vocal.endpointMap["ACE Music v1"]).toEqual([
      {
        ...aceMusic,
        note: expect.stringContaining("supply the sung lines in lyrics"),
      },
    ]);
    expect(frontierPrice(aceMusic)).toEqual({
      unit: "generations",
      min: 0.15,
      max: 0.15,
      url: "https://wavespeed.ai/models/ace-music/ace-music-v1",
      asOf: "2026-12-28",
    });
    expect(instrumental.endpointMap).not.toHaveProperty(["ACE Music v1"]);
  });

  it("resolves every mapped music endpoint against live provider registries and pricing", () => {
    const ctx = liveRegistry();
    expect(resolutionProblems("music-vocal", vocal.endpointMap, ctx)).toEqual(
      []
    );
    expect(
      resolutionProblems("music-instrumental", instrumental.endpointMap, ctx)
    ).toEqual([]);

    for (const [type, files] of [
      ["music-vocal", vocal],
      ["music-instrumental", instrumental],
    ] as const) {
      for (const entries of Object.values(files.endpointMap)) {
        for (const entry of entries) {
          if (entry.provider === "fal") {
            expect(
              falLeafComposesMusic(fal, entry.dotPath, type),
              `${type} ${entry.dotPath}`
            ).toBe(true);
          }
          if (entry.provider === "wavespeed") {
            expect(
              wavespeedLeafComposesMusic(wavespeed, entry.dotPath, type),
              `${type} ${entry.dotPath}`
            ).toBe(true);
          }
          expect(() => frontierPrice(entry)).not.toThrow();
        }
      }
    }

    // The song leaf takes lyrics, so it stays off the instrumental board;
    // the instrumental leaf stays off the vocal board.
    expect(
      falLeafComposesMusic(
        fal,
        "mureka.api.generate.song",
        "music-instrumental"
      )
    ).toBe(false);
    expect(
      falLeafComposesMusic(
        fal,
        "mureka.api.generate.instrumental",
        "music-vocal"
      )
    ).toBe(false);
    expect(
      frontierPrice({
        provider: "fal",
        dotPath: "mureka.api.generate.instrumental",
        pricingKey: "mureka/api/generate/instrumental",
      })
    ).toEqual({ unit: "dynamic" });
    // WaveSpeed's Mureka V9.5 BGM leaf names no music keyword in its path;
    // its schema documents music and takes no lyrics.
    expect(
      wavespeedLeafComposesMusic(
        wavespeed,
        "api.v3.murekaAi.murekaV9p5.generateBgm",
        "music-instrumental"
      )
    ).toBe(true);
    expect(frontierPrice(MUREKA_BGM)).toEqual({
      unit: "generations",
      min: 0.225,
      max: 0.225,
      url: "https://wavespeed.ai/models/mureka-ai/mureka-v9.5/generate-bgm",
      asOf: "2026-12-29",
    });
    // WaveSpeed's Mureka V9.5 song leaf takes lyrics, so it belongs on
    // music-vocal and stays off music-instrumental.
    expect(
      wavespeedLeafComposesMusic(
        wavespeed,
        "api.v3.murekaAi.murekaV9p5.generateSong",
        "music-vocal"
      )
    ).toBe(true);
    expect(
      wavespeedLeafComposesMusic(
        wavespeed,
        "api.v3.murekaAi.murekaV9p5.generateSong",
        "music-instrumental"
      )
    ).toBe(false);
    expect(frontierPrice(MUREKA_SONG)).toEqual({
      unit: "generations",
      min: 0.225,
      max: 0.225,
      url: "https://wavespeed.ai/models/mureka-ai/mureka-v9.5/generate-song",
      asOf: "2026-12-29",
    });
    // WaveSpeed's Mureka V9.5 prompt-to-song leaf takes a prompt and music
    // styles but no lyrics; it writes a whole song, so it is mapped on
    // music-vocal only.
    expect(
      wavespeedLeafComposesMusic(
        wavespeed,
        "api.v3.murekaAi.murekaV9p5.promptToSong",
        "music-vocal"
      )
    ).toBe(true);
    expect(frontierPrice(MUREKA_PROMPT_SONG)).toEqual({
      unit: "generations",
      min: 0.75,
      max: 0.75,
      url: "https://wavespeed.ai/models/mureka-ai/mureka-v9.5/prompt-to-song",
      asOf: "2026-12-29",
    });
    // WaveSpeed's Mureka V9 BGM leaf documents background music and takes no
    // lyrics; it bills $0.07 per generated track (number_of_songs 1-3).
    expect(
      wavespeedLeafComposesMusic(
        wavespeed,
        "api.v3.murekaAi.murekaV9.generateBgm",
        "music-instrumental"
      )
    ).toBe(true);
    expect(frontierPrice(MUREKA_9_BGM)).toEqual({
      unit: "generations",
      min: 0.07,
      max: 0.07,
      url: "https://wavespeed.ai/models/mureka-ai/mureka-v9/generate-bgm",
      asOf: "2026-12-11",
    });
    // WaveSpeed's Mureka V9 song leaf takes lyrics, so it belongs on
    // music-vocal and stays off music-instrumental; it bills $0.07 per
    // generated song (number_of_songs 1-3).
    expect(
      wavespeedLeafComposesMusic(
        wavespeed,
        "api.v3.murekaAi.murekaV9.generateSong",
        "music-vocal"
      )
    ).toBe(true);
    expect(
      wavespeedLeafComposesMusic(
        wavespeed,
        "api.v3.murekaAi.murekaV9.generateSong",
        "music-instrumental"
      )
    ).toBe(false);
    expect(frontierPrice(MUREKA_9_SONG)).toEqual({
      unit: "generations",
      min: 0.07,
      max: 0.07,
      url: "https://wavespeed.ai/models/mureka-ai/mureka-v9/generate-song",
      asOf: "2026-12-11",
    });
  });

  it("selects Mureka V9 and V9.5 by the fal leaves' listed model ids", () => {
    // Both leaves list mureka-9 and mureka-9.5 by name (not only through the
    // version alias) and default to mureka-9.5, which the notes rely on.
    for (const schema of [
      FalMurekaApiGenerateSongRequestSchema,
      FalMurekaApiGenerateInstrumentalRequestSchema,
    ]) {
      const listed: readonly string[] =
        schema.shape.model.unwrap().options[0].options;
      expect(listed).toContain("mureka-9");
      expect(listed).toContain("mureka-9.5");
      expect(schema.parse({ prompt: "frontier" }).model).toBe("mureka-9.5");
    }
    // The song table prices both models in both modes.
    const song = PRICING.fal["mureka/api/generate/song"];
    expect(song?.kind).toBe("perUnit");
    const songRates = song?.kind === "perUnit" ? song.rates : {};
    expect(Object.keys(songRates)).toEqual(
      expect.arrayContaining([
        "mureka-9|lyrics",
        "mureka-9|prompt",
        "mureka-9.5|lyrics",
        "mureka-9.5|prompt",
      ])
    );

    for (const [files, dotPath, pricingKey] of [
      [vocal, "mureka.api.generate.song", "mureka/api/generate/song"],
      [
        instrumental,
        "mureka.api.generate.instrumental",
        "mureka/api/generate/instrumental",
      ],
    ] as const) {
      expect(files.endpointMap["Mureka V9.5"]).toEqual([
        { provider: "fal", dotPath, pricingKey, note: MUREKA_DEFAULT },
        ...(files === vocal ? [MUREKA_SONG, MUREKA_PROMPT_SONG] : [MUREKA_BGM]),
      ]);
      expect(files.endpointMap["Mureka V9"]).toEqual([
        { provider: "fal", dotPath, pricingKey, note: MUREKA_9 },
        ...(files === vocal ? [MUREKA_9_SONG] : [MUREKA_9_BGM]),
      ]);
    }
  });

  it("reads ElevenLabs music ids from the listed enum, not the version alias", () => {
    expect([...ELEVENLABS_MUSIC_MODELS]).toEqual([
      "music_v1",
      "music_v2",
      "music_v2_5",
    ]);
    // music_v3 passes only the alias grammar, so it stays off the registry
    // until ElevenLabs publishes it and the enum lists it by name.
    expect(
      ElevenLabsComposeMusicRequestSchema.safeParse({
        prompt: "frontier",
        model_id: "music_v3",
      }).success
    ).toBe(true);
    const ctx = liveRegistry();
    expect(
      resolutionProblems(
        "music-vocal",
        {
          "Eleven Music v2.5": [
            {
              provider: "elevenlabs",
              dotPath: "v1.music",
              modelId: "music_v3",
              pricingKey: "music",
            },
          ],
        },
        ctx
      )
    ).toEqual([
      '"Eleven Music v2.5"[0] elevenlabs v1.music model music_v3 is not in the elevenlabs music-vocal model registry',
    ]);
    // The compose call takes force_instrumental, which the instrumental
    // rows' note names.
    expect(
      Object.keys(
        (zodToJsonSchema(ElevenLabsComposeMusicRequestSchema).properties ??
          {}) as JsonSchema
      )
    ).toContain("force_instrumental");
    // v1.music bills by output length through PRICING.elevenlabs.music, not
    // by model id, so its rows carry that key.
    expect(PRICING.elevenlabs["music_v2"]).toBeUndefined();
    expect(PRICING.elevenlabs["music_v2_5"]).toBeUndefined();
    expect(
      frontierPrice({
        provider: "elevenlabs",
        dotPath: "v1.music",
        modelId: "music_v2",
        pricingKey: "music",
      })
    ).toMatchObject({ unit: "seconds", min: 0.0025, max: 0.0025 });
    expect(
      frontierPrice({
        provider: "elevenlabs",
        dotPath: "v1.music",
        modelId: "music_v2_5",
        pricingKey: "music",
      })
    ).toMatchObject({ unit: "seconds", min: 0.0025, max: 0.0025 });

    // Eleven Music v2 left music-vocal on 2026-12-18; Eleven Music v2.5 left
    // music-vocal and Eleven Music + Eleven Music v2 left music-instrumental on
    // 2026-12-28. All of their endpoints and pricing still ship.
    expect(vocal.endpointMap["Eleven Music v2.5"]).toBeUndefined();
    expect(vocal.endpointMap["Eleven Music v2"]).toBeUndefined();
    expect(instrumental.endpointMap["Eleven Music"]).toBeUndefined();
    expect(instrumental.endpointMap["Eleven Music v2"]).toBeUndefined();
    expect(
      Object.keys(
        (zodToJsonSchema(
          resolveEndpointFn(fal, "POST", "falAi.elevenlabs.music")
            ?.schema as ZodType
        ).properties ?? {}) as JsonSchema
      )
    ).toContain("force_instrumental");
    expect(
      frontierPrice({
        provider: "fal",
        dotPath: "falAi.elevenlabs.music",
        pricingKey: "fal-ai/elevenlabs/music",
      })
    ).toMatchObject({ unit: "generations", min: 0.6, max: 0.6 });
    expect(
      Object.keys(
        (zodToJsonSchema(
          resolveEndpointFn(wavespeed, "POST", "api.v3.elevenlabs.music")
            ?.schema as ZodType
        ).properties ?? {}) as JsonSchema
      )
    ).toContain("force_instrumental");
    expect(
      frontierPrice({
        provider: "wavespeed",
        dotPath: "api.v3.elevenlabs.music",
        pricingKey: "elevenlabs/music",
      })
    ).toMatchObject({ unit: "seconds", min: 0.01, max: 0.01 });
    expect(
      Object.keys(
        (zodToJsonSchema(
          resolveEndpointFn(fal, "POST", "elevenlabs.music.v2")
            ?.schema as ZodType
        ).properties ?? {}) as JsonSchema
      )
    ).toContain("force_instrumental");
    expect(
      frontierPrice({
        provider: "fal",
        dotPath: "elevenlabs.music.v2",
        pricingKey: "elevenlabs/music/v2",
      })
    ).toMatchObject({ unit: "generations", min: 0.6, max: 0.6 });
    expect(
      Object.keys(
        (zodToJsonSchema(
          resolveEndpointFn(wavespeed, "POST", "api.v3.elevenlabs.musicV2")
            ?.schema as ZodType
        ).properties ?? {}) as JsonSchema
      )
    ).toContain("force_instrumental");
    expect(
      frontierPrice({
        provider: "wavespeed",
        dotPath: "api.v3.elevenlabs.musicV2",
        pricingKey: "elevenlabs/music-v2",
      })
    ).toMatchObject({ unit: "generations", min: 0.75, max: 0.75 });
  });

  it("maps Lyria and Suno versions to their supported music boards", () => {
    // Lyria 3.5 is prompt only: no lyrics field and no instrumental switch.
    const lyria = resolveEndpointFn(fal, "POST", "google.lyria3p5")?.schema;
    expect(lyria).toBeDefined();
    const lyriaInputs = Object.keys(
      (zodToJsonSchema(lyria as ZodType).properties ?? {}) as JsonSchema
    );
    expect(lyriaInputs).toContain("prompt");
    expect(lyriaInputs).not.toContain("lyrics");
    expect(lyriaInputs.some((name) => /instrumental/.test(name))).toBe(false);
    // WaveSpeed's Lyria 3.5 leaf takes a 1-5,000-character prompt and an
    // optional reference image: no lyrics field and no instrumental switch,
    // so it maps on both boards at a flat $0.10 per run.
    const wsLyria3p5 = "api.v3.google.lyria3p5.music";
    const wsLyria3p5Inputs = Object.keys(
      (zodToJsonSchema(
        resolveEndpointFn(wavespeed, "POST", wsLyria3p5)?.schema as ZodType
      ).properties ?? {}) as JsonSchema
    );
    expect(wsLyria3p5Inputs).toEqual(["prompt", "image"]);
    expect(
      wavespeedLeafComposesMusic(wavespeed, wsLyria3p5, "music-vocal")
    ).toBe(true);
    expect(
      wavespeedLeafComposesMusic(wavespeed, wsLyria3p5, "music-instrumental")
    ).toBe(true);
    const WS_LYRIA_3P5 = {
      provider: "wavespeed",
      dotPath: wsLyria3p5,
      pricingKey: "google/lyria-3.5/music",
    };
    expect(frontierPrice(WS_LYRIA_3P5)).toEqual({
      unit: "generations",
      min: 0.1,
      max: 0.1,
      url: "https://wavespeed.ai/models/google/lyria-3.5/music",
      asOf: "2026-12-11",
    });
    expect(vocal.endpointMap["Lyria 3.5"]).toEqual([
      {
        provider: "fal",
        dotPath: "google.lyria3p5",
        pricingKey: "google/lyria-3.5",
        note: "Prompt only: describe the vocals and lyrics in the prompt; there is no lyrics field.",
      },
      {
        ...WS_LYRIA_3P5,
        note: "Put the lyrics or timestamps in the prompt (1-5,000 characters; there is no lyrics field); optional reference image. One song per run at a flat price.",
      },
    ]);
    expect(instrumental.endpointMap["Lyria 3.5"]).toEqual([
      {
        provider: "fal",
        dotPath: "google.lyria3p5",
        pricingKey: "google/lyria-3.5",
        note: "No instrumental switch: ask for no vocals in the prompt.",
      },
      {
        ...WS_LYRIA_3P5,
        note: "Request instrumental music in the prompt (1-5,000 characters; there is no instrumental switch); optional reference image. One song per run at a flat price.",
      },
    ]);

    // fal's Lyria 4 leaf takes a 1-5,000-character prompt and mp3 or wav
    // output, at a flat $0.10 per track.
    const falLyria4 = "google.lyria4";
    expect(
      Object.keys(
        (zodToJsonSchema(
          resolveEndpointFn(fal, "POST", falLyria4)?.schema as ZodType
        ).properties ?? {}) as JsonSchema
      )
    ).toEqual(["prompt", "output_format", "enable_safety_checker"]);
    const FAL_LYRIA_4 = {
      provider: "fal",
      dotPath: falLyria4,
      pricingKey: "google/lyria-4",
    };
    expect(frontierPrice(FAL_LYRIA_4)).toEqual({
      unit: "generations",
      min: 0.1,
      max: 0.1,
      url: "https://fal.ai/models/google/lyria-4",
      asOf: "2026-12-30",
    });
    // WaveSpeed's Lyria 4 leaf takes a 1-20,000-character prompt, an optional
    // reference clip and mp3 or wav output, at a flat $0.125 per run. Lyria 4
    // is on the instrumental board only.
    const wsLyria4 = "api.v3.google.lyria4.music";
    expect(
      Object.keys(
        (zodToJsonSchema(
          resolveEndpointFn(wavespeed, "POST", wsLyria4)?.schema as ZodType
        ).properties ?? {}) as JsonSchema
      )
    ).toEqual(["prompt", "audio", "output_format"]);
    expect(
      wavespeedLeafComposesMusic(wavespeed, wsLyria4, "music-instrumental")
    ).toBe(true);
    const WS_LYRIA_4 = {
      provider: "wavespeed",
      dotPath: wsLyria4,
      pricingKey: "google/lyria-4/music",
    };
    expect(frontierPrice(WS_LYRIA_4)).toEqual({
      unit: "generations",
      min: 0.125,
      max: 0.125,
      url: "https://wavespeed.ai/models/google/lyria-4/music",
      asOf: "2026-12-25",
    });
    expect(instrumental.endpointMap["Lyria 4"]).toEqual([
      {
        ...FAL_LYRIA_4,
        note: "No instrumental switch: write 'Instrumental only, no vocals' in the prompt (1-5,000 characters); mp3 or wav output. One track per run at a flat price.",
      },
      {
        ...WS_LYRIA_4,
        note: "Write 'Instrumental only, no vocals' in the prompt (1-20,000 characters; there is no instrumental switch); optional reference clip and mp3 or wav output. One song per run at a flat price.",
      },
    ]);
    expect(vocal.endpointMap).not.toHaveProperty(["Lyria 4"]);

    // google serves Lyria 3 Pro on its Interactions call as a modelId, at a
    // flat $0.08 per song.
    expect(GOOGLE_INTERACTION_MODELS).toContain("lyria-3-pro-preview");
    const GOOGLE_LYRIA_3_PRO = {
      provider: "google",
      dotPath: "v1.projects.locations.global.interactions",
      modelId: "lyria-3-pro-preview",
    };
    expect(frontierPrice(GOOGLE_LYRIA_3_PRO)).toEqual({
      unit: "generations",
      min: 0.08,
      max: 0.08,
      url: "https://cloud.google.com/vertex-ai/generative-ai/pricing",
      asOf: "2026-12-24",
    });
    // A listed video model and an unlisted Lyria id both stay off the board.
    for (const modelId of ["gemini-omni-1.2-flash", "lyria-3-ultra"]) {
      expect(
        resolutionProblems(
          "music-vocal",
          { "Lyria 3 Pro": [{ ...GOOGLE_LYRIA_3_PRO, modelId }] },
          liveRegistry()
        )
      ).toEqual([
        `"Lyria 3 Pro"[0] google v1.projects.locations.global.interactions model ${modelId} is not in the google music-vocal model registry`,
      ]);
    }
    const lyria3Pro = resolveEndpointFn(
      fal,
      "POST",
      "falAi.lyria3.pro"
    )?.schema;
    expect(lyria3Pro).toBeDefined();
    const lyria3ProInputs = Object.keys(
      (zodToJsonSchema(lyria3Pro as ZodType).properties ?? {}) as JsonSchema
    );
    expect(lyria3ProInputs).toContain("prompt");
    expect(lyria3ProInputs).not.toContain("lyrics");
    expect(lyria3ProInputs.some((name) => /instrumental/.test(name))).toBe(
      false
    );
    // WaveSpeed's Lyria 3 Pro leaf takes a prompt and an optional reference
    // image: no lyrics field and no instrumental switch, so it maps on both
    // boards at a flat $0.08 per run.
    const wsLyria3Pro = "api.v3.google.lyria3Pro.music";
    const wsLyria3ProInputs = Object.keys(
      (zodToJsonSchema(
        resolveEndpointFn(wavespeed, "POST", wsLyria3Pro)?.schema as ZodType
      ).properties ?? {}) as JsonSchema
    );
    expect(wsLyria3ProInputs).toEqual(["prompt", "image"]);
    expect(
      wavespeedLeafComposesMusic(wavespeed, wsLyria3Pro, "music-vocal")
    ).toBe(true);
    expect(
      wavespeedLeafComposesMusic(wavespeed, wsLyria3Pro, "music-instrumental")
    ).toBe(true);
    const WS_LYRIA_3_PRO = {
      provider: "wavespeed",
      dotPath: wsLyria3Pro,
      pricingKey: "google/lyria-3-pro/music",
    };
    expect(frontierPrice(WS_LYRIA_3_PRO)).toEqual({
      unit: "generations",
      min: 0.08,
      max: 0.08,
      url: "https://wavespeed.ai/models/google/lyria-3-pro/music",
      asOf: "2026-12-11",
    });
    // Lyria 3 Pro left music-vocal on 2026-12-28 while keeping its rows on
    // music-instrumental.
    expect(vocal.endpointMap["Lyria 3 Pro"]).toBeUndefined();
    expect(instrumental.endpointMap["Lyria 3 Pro"]).toEqual([
      {
        provider: "fal",
        dotPath: "falAi.lyria3.pro",
        pricingKey: "fal-ai/lyria3/pro",
        note: "No instrumental switch: ask for no vocals in the prompt.",
      },
      {
        ...GOOGLE_LYRIA_3_PRO,
        note: "Requires OAuth2 Bearer auth (oauthToken) and store: false; ask for no vocals in the prompt (there is no instrumental switch).",
      },
      {
        ...WS_LYRIA_3_PRO,
        note: "Optional reference image; ask for no vocals in the prompt (there is no instrumental switch). One track per run at a flat price.",
      },
    ]);

    // KIE's legacy Suno call lists versions through V5_5; V6 lives on
    // createTask as ai-music-api/generate, with the version in input.model.
    const suno: readonly string[] =
      SunoGenerateRequestSchema.shape.model.options[0].options;
    expect(suno).not.toContain("V6");
    expect(SunoMusicModelSchema.options).toEqual([
      "V6",
      "V6_MINI",
      "V6_WILD",
      "V6_1",
      "V6_1_WILD",
    ]);
    for (const [name, version] of [
      ["Suno v6.1", "V6_1"],
      ["Suno v6", "V6"],
      ["Suno v6-mini", "V6_MINI"],
      ["Suno v6.1-wild", "V6_1_WILD"],
    ] as const) {
      for (const [board, instrumentalFlag] of [
        [vocal, false],
        [instrumental, true],
      ] as const) {
        expect(board.endpointMap[name]).toEqual([
          {
            provider: "kie",
            dotPath: "api.v1.jobs.createTask",
            modelId: "ai-music-api/generate",
            note: `Set input.model to "${version}" and input.instrumental to ${String(instrumentalFlag)}.`,
          },
        ]);
      }
    }

    // fal wraps MiniMax Music 3 (a different version) and MiniMax Music 2.5+
    // at falAi.minimaxMusic.v2p5 with is_instrumental: true for vocal-free
    // instrumental music.
    expect(
      loadEndpointDocRows().some(
        (row) => row.provider === "fal" && row.dotPath === "minimax.music3"
      )
    ).toBe(true);
    const minimaxMusic25 = resolveEndpointFn(
      fal,
      "POST",
      "falAi.minimaxMusic.v2p5"
    )?.schema;
    expect(minimaxMusic25).toBeDefined();
    expect(
      Object.keys(
        (zodToJsonSchema(minimaxMusic25 as ZodType).properties ??
          {}) as JsonSchema
      )
    ).toContain("is_instrumental");
    // MiniMax Music 2.5+ left music-instrumental on 2026-12-18; the fal
    // endpoint and its pricing still ship.
    expect(instrumental.endpointMap["MiniMax Music 2.5+"]).toBeUndefined();
    expect(
      frontierPrice({
        provider: "fal",
        dotPath: "falAi.minimaxMusic.v2p5",
        pricingKey: "fal-ai/minimax-music/v2.5",
      })
    ).toMatchObject({ unit: "generations", min: 0.15, max: 0.15 });
  });
});

describe("frontier speech-to-text and speech-to-speech snapshots", () => {
  const stt = frontierFiles("stt");
  const sttStreaming = frontierFiles("stt-streaming");
  const s2s = frontierFiles("s2s");
  const fal = createFal({ apiKey: "frontier" }) as unknown as Record<
    string,
    unknown
  >;
  const XAI_REALTIME_NOTE =
    'Mints a client secret for browser Realtime WebSocket sessions; server callers connect with connectXaiRealtime from @apicity/xai/realtime (model "grok-voice-3.0").';
  const FAL_GROK_VOICE_NOTE =
    "One-shot HTTP turn (audio_url in, WAV reply out) backed by xAI's Grok Voice agent; not a multi-turn WebSocket session.";

  it("pins the stt, stt-streaming, and s2s top-10 snapshots, score directions, and unmapped models", () => {
    expect(structuralProblems()).toEqual([]);
    expect(stt.snapshot.capturedOn).toBe("2026-12-31");
    expect(sttStreaming.snapshot.capturedOn).toBe("2026-12-23");
    expect(s2s.snapshot.capturedOn).toBe("2026-12-31");
    expect(stt.snapshot.leaderboardId).toBe("AA-WER v2.2");
    expect(sttStreaming.snapshot.leaderboardId).toBe("AA-WER Streaming");
    expect(s2s.snapshot.leaderboardId).toBe("AA-Speech-to-Speech Index v2");

    expect(
      stt.snapshot.entries.map((entry) => [
        entry.rank,
        entry.model,
        entry.creator,
        entry.score,
      ])
    ).toEqual(STT_SEED);
    expect(
      sttStreaming.snapshot.entries.map((entry) => [
        entry.rank,
        entry.model,
        entry.creator,
        entry.score,
      ])
    ).toEqual(STT_STREAMING_SEED);
    expect(
      s2s.snapshot.entries.map((entry) => [
        entry.rank,
        entry.model,
        entry.creator,
        entry.score,
      ])
    ).toEqual(S2S_SEED);

    // WER rises or holds from rank 1 to 10; Index falls or holds; none carry elo.
    for (const entries of [
      stt.snapshot.entries,
      sttStreaming.snapshot.entries,
    ]) {
      for (let i = 0; i < entries.length; i++) {
        expect(entries[i].elo).toBeUndefined();
        if (i > 0) {
          expect(entries[i].score).toBeGreaterThanOrEqual(
            entries[i - 1].score as number
          );
        }
      }
    }
    for (let i = 0; i < s2s.snapshot.entries.length; i++) {
      expect(s2s.snapshot.entries[i].elo).toBeUndefined();
      if (i > 0) {
        expect(s2s.snapshot.entries[i].score).toBeLessThanOrEqual(
          s2s.snapshot.entries[i - 1].score as number
        );
      }
    }

    const unmappedOf = (map: Record<string, EndpointRecord[]>) =>
      Object.entries(map)
        .filter(([, list]) => list.length === 0)
        .map(([model]) => model);
    expect(unmappedOf(stt.endpointMap)).toEqual(STT_UNMAPPED);
    expect(stt.endpointMap["Gemini Transcribe 1"]).toBeUndefined();
    expect(unmappedOf(sttStreaming.endpointMap)).toEqual(
      STT_STREAMING_UNMAPPED
    );
    expect(unmappedOf(s2s.endpointMap)).toEqual(S2S_UNMAPPED);
  });

  it("resolves mapped stt and s2s endpoints against live provider registries and pricing", () => {
    const ctx = liveRegistry();
    expect(resolutionProblems("stt", stt.endpointMap, ctx)).toEqual([]);
    expect(
      resolutionProblems("stt-streaming", sttStreaming.endpointMap, ctx)
    ).toEqual([]);
    expect(resolutionProblems("s2s", s2s.endpointMap, ctx)).toEqual([]);

    const wavespeed = createWaveSpeed({
      apiKey: "frontier",
    }) as unknown as Record<string, unknown>;
    for (const entries of Object.values(stt.endpointMap)) {
      for (const entry of entries) {
        if (entry.provider === "fal") {
          expect(
            falLeafTranscribesSpeech(fal, entry.dotPath),
            entry.dotPath
          ).toBe(true);
        }
        if (entry.provider === "wavespeed") {
          expect(
            wavespeedLeafTranscribesSpeech(wavespeed, entry.dotPath),
            entry.dotPath
          ).toBe(true);
        }
        expect(() => frontierPrice(entry)).not.toThrow();
      }
    }
    for (const entries of Object.values(s2s.endpointMap)) {
      for (const entry of entries) {
        if (entry.provider === "fal") {
          expect(falLeafSpeaksReply(fal, entry.dotPath), entry.dotPath).toBe(
            true
          );
        }
        expect(() => frontierPrice(entry)).not.toThrow();
      }
    }

    // STT and TTS fal leaves stay off s2s, and s2s/TTS leaves stay off stt.
    expect(
      falLeafSpeaksReply(fal, "falAi.elevenlabs.speechToText.scribeV2")
    ).toBe(false);
    expect(falLeafSpeaksReply(fal, "elevenlabs.tts.elevenV4")).toBe(false);
    expect(falLeafSpeaksReply(fal, "heygen.heygenVoice")).toBe(false);
    expect(falLeafTranscribesSpeech(fal, "xai.grokVoice")).toBe(false);
    expect(falLeafTranscribesSpeech(fal, "elevenlabs.tts.elevenV4")).toBe(
      false
    );
    expect(
      wavespeedLeafTranscribesSpeech(
        wavespeed,
        "api.v3.elevenlabs.elevenV4Turbo"
      )
    ).toBe(false);
    expect(
      wavespeedLeafSynthesizesSpeech(wavespeed, "api.v3.elevenlabs.scribeV3")
    ).toBe(false);
    expect(
      resolutionProblems(
        "s2s",
        {
          "Eleven v4": [
            {
              provider: "fal",
              dotPath: "elevenlabs.tts.elevenV4",
              pricingKey: "elevenlabs/tts/eleven-v4",
            },
          ],
        },
        ctx
      )
    ).toEqual([
      '"Eleven v4"[0] fal elevenlabs.tts.elevenV4 is not a s2s endpoint',
    ]);
  });

  it("maps Scribe v3 on stt, keeps Scribe v2 endpoints resolvable after leaving stt, and rejects unlisted scribe alias ids", () => {
    expect([...ELEVENLABS_STT_MODELS]).toEqual([
      "scribe_v1",
      "scribe_v2",
      "scribe_v2_medical",
      "scribe_v3",
    ]);
    // scribe_v4 passes only the alias grammar and has no PRICING.elevenlabs key.
    expect(
      ElevenLabsSpeechToTextRequestSchema.safeParse({
        model_id: "scribe_v4",
      }).success
    ).toBe(true);
    expect(PRICING.elevenlabs["scribe_v4"]).toBeUndefined();
    const ctx = liveRegistry();
    expect(
      resolutionProblems(
        "stt",
        {
          "Scribe v3": [
            {
              provider: "elevenlabs",
              dotPath: "v1.speechToText",
              modelId: "scribe_v4",
            },
          ],
        },
        ctx
      )
    ).toEqual([
      '"Scribe v3"[0] elevenlabs v1.speechToText model scribe_v4 is not in the elevenlabs stt model registry',
    ]);

    // Qwen-Audio-4-ASR entered stt at #1 on 2026-12-31, pushing
    // Scribe v2 off the top 10; Scribe v2's ElevenLabs and fal endpoints and
    // pricing still ship and remain valid in the stt registry.
    const [qwenAsr] = stt.endpointMap["Qwen-Audio-4-ASR"];
    expect(stt.endpointMap["Qwen-Audio-4-ASR"]).toHaveLength(1);
    expect(qwenAsr).toMatchObject({
      provider: "alibaba",
      dotPath: "api.v1.services.aigc.multimodalGeneration.generation",
      modelId: "qwen-audio-4-asr",
      note: expect.stringContaining("top-level text"),
    });
    // An image model on the same route, and an unlisted alias, stay out.
    for (const modelId of ["qwen-image-2.0", "qwen-audio-9-asr"]) {
      expect(
        resolutionProblems(
          "stt",
          { "Qwen-Audio-4-ASR": [{ ...qwenAsr, modelId }] },
          ctx
        ),
        modelId
      ).toEqual([
        `"Qwen-Audio-4-ASR"[0] alibaba api.v1.services.aigc.multimodalGeneration.generation model ${modelId} is not in the alibaba stt model registry`,
      ]);
    }
    expect(stt.endpointMap["Scribe v2"]).toBeUndefined();
    expect(
      resolutionProblems(
        "stt",
        {
          "Scribe v3": [
            {
              provider: "elevenlabs",
              dotPath: "v1.speechToText",
              modelId: "scribe_v2",
            },
            {
              provider: "fal",
              dotPath: "falAi.elevenlabs.speechToText.scribeV2",
              pricingKey: "fal-ai/elevenlabs/speech-to-text/scribe-v2",
            },
          ],
        },
        ctx
      )
    ).toEqual([]);
    expect(stt.endpointMap["Scribe v3"]).toEqual([
      {
        provider: "elevenlabs",
        dotPath: "v1.speechToText",
        modelId: "scribe_v3",
      },
      {
        provider: "wavespeed",
        dotPath: "api.v3.elevenlabs.scribeV3",
        pricingKey: "elevenlabs/scribe-v3",
      },
    ]);
    expect(
      frontierPrice({
        provider: "elevenlabs",
        dotPath: "v1.speechToText",
        modelId: "scribe_v3",
      })
    ).toMatchObject({ unit: "seconds", min: 0.0000555556, max: 0.0000694444 });
    expect(
      frontierPrice({
        provider: "wavespeed",
        dotPath: "api.v3.elevenlabs.scribeV3",
        pricingKey: "elevenlabs/scribe-v3",
      })
    ).toMatchObject({
      unit: "seconds",
      min: 0.0001666667,
      max: 0.0002,
    });

    expect(
      frontierPrice({
        provider: "elevenlabs",
        dotPath: "v1.speechToText",
        modelId: "scribe_v2",
      })
    ).toMatchObject({ unit: "seconds", min: 0.0000555556, max: 0.0000694444 });
    expect(
      frontierPrice({
        provider: "fal",
        dotPath: "falAi.elevenlabs.speechToText.scribeV2",
        pricingKey: "fal-ai/elevenlabs/speech-to-text/scribe-v2",
      })
    ).toMatchObject({
      unit: "seconds",
      min: 0.0001333333,
      max: 0.0001733333,
    });
  });

  it("maps Grok Voice 3.0 on xAI realtime and fal S2S, and OpenAI GPT-Live-1.2 on v1/live/sessions, never on v1/realtime", () => {
    expect(typeof connectXaiRealtime).toBe("function");
    expect(XaiRealtimeClientSecretRequestSchema.safeParse({}).success).toBe(
      true
    );
    // fal xai.grokVoice is an audio-in/audio-out S2S endpoint exposing the 28
    // Grok Voice 3.0 voices (carina..liora + ara/eve/leo/rex/sal).
    const falVoices = FalXaiGrokVoiceRequestSchema.shape.voice
      .unwrap()
      .unwrap().options;
    expect(falVoices).toHaveLength(28);
    expect(falVoices).toContain("carina");
    expect(falVoices).toContain("ara");

    expect(s2s.endpointMap["Grok Voice 3.0"]).toEqual([
      {
        provider: "xai",
        dotPath: "v1.realtime.clientSecrets",
        modelId: "grok-voice-3.0",
        transport: "websocket",
        note: XAI_REALTIME_NOTE,
      },
      {
        provider: "fal",
        dotPath: "xai.grokVoice",
        pricingKey: "xai/grok-voice",
        note: FAL_GROK_VOICE_NOTE,
      },
    ]);
    expect(frontierPrice(s2s.endpointMap["Grok Voice 3.0"][0])).toEqual({
      unit: "seconds",
      min: 0.0013333333,
      max: 0.0013333333,
      asOf: "2026-12-11",
      url: "https://docs.x.ai/developers/pricing.md",
    });
    expect(frontierPrice(s2s.endpointMap["Grok Voice 3.0"][1])).toEqual({
      unit: "dynamic",
    });

    // OpenAI documents gpt-live-1 and gpt-live-1.2 on v1/live/sessions and
    // marks v1/realtime unsupported. Even though PRICING.openai prices both
    // and the Realtime schema accepts any model string, the s2s registry
    // refuses mapping gpt-live-1.2 onto v1.realtime.clientSecrets.
    expect(PRICING.openai["gpt-live-1"]).toBeDefined();
    expect(PRICING.openai["gpt-live-1.2"]).toBeDefined();
    expect(
      OpenAiRealtimeClientSecretRequestSchema.safeParse({
        session: { type: "realtime", model: "gpt-live-1.2" },
      }).success
    ).toBe(true);
    expect(
      loadEndpointDocRows()
        .filter(
          (row) =>
            row.provider === "openai" && row.fullUrl.includes("/v1/live/")
        )
        .map((row) => [row.method, row.dotPath, row.fullUrl])
    ).toEqual([
      ["POST", "v1.live.sessions", "https://api.openai.com/v1/live/sessions"],
      ["WS", "v1.live.sessions", "wss://api.openai.com/v1/live/sessions"],
    ]);
    const ctx = liveRegistry();
    expect(
      resolutionProblems(
        "s2s",
        {
          "GPT-Live-1.2 (Astra, high)": [
            {
              provider: "openai",
              dotPath: "v1.realtime.clientSecrets",
              modelId: "gpt-live-1.2",
              transport: "websocket",
              note: REALTIME_NOTE,
            },
          ],
        },
        ctx
      )
    ).toEqual([
      '"GPT-Live-1.2 (Astra, high)"[0] openai v1.realtime.clientSecrets model gpt-live-1.2 is not in the openai s2s model registry',
    ]);

    // GPT-Live-1.2 (Astra, high) is gpt-live-1.2 on v1.live.sessions, a
    // websocket entry, so it resolves to the WS row beside the WebRTC POST;
    // the Responses delegation the board scores goes in the note.
    const liveNote =
      "Open the GPT-Live primary WebSocket with connectOpenAiLive from " +
      "@apicity/openai/realtime (or openai.ws.v1.live.sessions), send " +
      'session.start { session: { model: "gpt-live-1.2", audio: { format } } }, ' +
      "wait for session.started, stream base64 PCM with " +
      "session.input_audio.append, then send session.close and read " +
      "usage.seconds from session.closed; POST v1.live.sessions opens the " +
      "same session over WebRTC (SDP offer in, SDP answer out), and the CLI " +
      "describes the WS row with --method WS and does not open sessions. The " +
      "board scores gpt-live-1.2 delegating to an Astra Responses backend at " +
      'high effort: session.delegation { type: "responses", responses: { ' +
      'model, reasoning: { effort: "high" } } }.';
    const liveRow = {
      provider: "openai",
      dotPath: "v1.live.sessions",
      modelId: "gpt-live-1.2",
      transport: "websocket",
      note: liveNote,
    };
    expect(s2s.endpointMap["GPT-Live-1.2 (Astra, high)"]).toEqual([liveRow]);
    // GPT-Live-1 (Astra, medium) left s2s on 2026-12-19 and GPT-Live-1 (Sol,
    // low) left on 2026-12-18; the openai v1.live.sessions schema and
    // delegation support still ship.
    expect(s2s.endpointMap["GPT-Live-1 (Astra, medium)"]).toBeUndefined();
    expect(s2s.endpointMap["GPT-Live-1 (Sol, low)"]).toBeUndefined();
    for (const [model, backend, effort] of [
      ["gpt-live-1.2", "gpt-6.3-astra", "high"],
      ["gpt-live-1", "gpt-6.2-astra", "medium"],
      ["gpt-live-1", "gpt-6.2-sol", "low"],
    ]) {
      const delegation = {
        type: "responses",
        responses: { model: backend, reasoning: { effort } },
      };
      expect(
        OpenAiLiveSessionCreateRequestSchema.safeParse({
          session: { model, delegation },
          transport: { type: "webrtc", sdp: "v=0" },
        }).success
      ).toBe(true);
      expect(
        OpenAiLiveSessionStartEventSchema.safeParse({
          type: "session.start",
          session: {
            model,
            audio: { format: { type: "audio/pcm", rate: 24000 } },
            delegation,
          },
        }).success
      ).toBe(true);
    }
    // The websocket entry resolves to the WS row, not the POST row: a source
    // check that accepts only the wss URL still reports no problem.
    expect(
      resolutionProblems(
        "s2s",
        {
          "GPT-Live-1.2 (Astra, high)": [liveRow],
        },
        {
          ...ctx,
          sourceHasUrl: (provider: string, fullUrl: string) =>
            fullUrl === "wss://api.openai.com/v1/live/sessions" &&
            ctx.sourceHasUrl(provider, fullUrl),
        }
      )
    ).toEqual([]);
    expect(
      frontierPrice(s2s.endpointMap["GPT-Live-1.2 (Astra, high)"][0])
    ).toEqual({
      unit: "seconds",
      min: 0.0008333333,
      max: 0.0008333333,
      asOf: "2026-12-19",
      url: "https://developers.openai.com/api/docs/pricing",
    });
    // gpt-live-1 and gpt-live-1.1 are listed; the transcription model and a
    // bare alias match of the open grammar are not board-resolvable ids.
    const liveEntry = (modelId: string) => ({
      "GPT-Live-1.2 (Astra, high)": [{ ...liveRow, modelId }],
    });
    expect(resolutionProblems("s2s", liveEntry("gpt-live-1"), ctx)).toEqual([]);
    expect(resolutionProblems("s2s", liveEntry("gpt-live-1.1"), ctx)).toEqual(
      []
    );
    expect(
      resolutionProblems("s2s", liveEntry("gpt-live-transcribe"), ctx)
    ).toEqual([
      '"GPT-Live-1.2 (Astra, high)"[0] openai v1.live.sessions model gpt-live-transcribe is not in the openai s2s model registry',
    ]);
    expect(resolutionProblems("s2s", liveEntry("gpt-live-2"), ctx)).toEqual([
      '"GPT-Live-1.2 (Astra, high)"[0] openai v1.live.sessions model gpt-live-2 is not in the openai s2s model registry',
    ]);

    expect(typeof connectElevenLabsRealtime).toBe("function");
    expect(s2s.endpointMap["Eleven Realtime v1 Max"]).toEqual([
      {
        provider: "elevenlabs",
        dotPath: "v1.convai.realtime.clientSecrets",
        modelId: "eleven_realtime_v1_max",
        transport: "websocket",
        note: 'Mints an ephemeral client secret for Realtime WebSocket sessions (session.model "eleven_realtime_v1_max"); connect to wss://api.elevenlabs.io/v1/convai/realtime with connectElevenLabsRealtime from @apicity/elevenlabs/realtime.',
      },
    ]);
    expect(frontierPrice(s2s.endpointMap["Eleven Realtime v1 Max"][0])).toEqual(
      {
        unit: "seconds",
        min: 0.0013333333,
        max: 0.0013333333,
        asOf: "2026-12-11",
        url: "https://elevenlabs.io/pricing/api",
      }
    );
    const elRealtimeEntry = (modelId: string) => ({
      "Eleven Realtime v1 Max": [
        { ...s2s.endpointMap["Eleven Realtime v1 Max"][0], modelId },
      ],
    });
    expect(
      resolutionProblems("s2s", elRealtimeEntry("eleven_realtime_v1_mini"), ctx)
    ).toEqual([]);
    expect(
      resolutionProblems("s2s", elRealtimeEntry("eleven_realtime_v2_max"), ctx)
    ).toEqual([
      '"Eleven Realtime v1 Max"[0] elevenlabs v1.convai.realtime.clientSecrets model eleven_realtime_v2_max is not in the elevenlabs s2s model registry',
    ]);

    // Gemini 3.8 Live left s2s on 2026-12-18; its Vertex Live API endpoint and
    // pricing still ship, and the s2s registry still accepts gemini-3.8-live
    // while refusing transcribers and unlisted ids.
    expect(s2s.endpointMap["Gemini 3.8 Live"]).toBeUndefined();
    expect(PRICING.google["gemini-3.8-live"]).toMatchObject({
      kind: "tokens",
      modalityRates: { audio: { input: 3, output: 12 } },
    });
    const geminiLive = {
      provider: "google",
      dotPath: "google.cloud.aiplatform.v1.llmBidiService.bidiGenerateContent",
      modelId: "gemini-3.8-live",
      transport: "websocket",
      note: 'WebSocket-only: connect with connectGoogleBidiGenerateContent and googleLiveModelName("gemini-3.8-live", project, location), sending responseModalities ["AUDIO"].',
    };
    const geminiLiveEntry = (modelId: string) => ({
      "Gemini 3.8 Live": [{ ...geminiLive, modelId }],
    });
    expect(
      resolutionProblems("s2s", geminiLiveEntry("gemini-3.8-live"), ctx)
    ).toEqual([]);
    expect(
      resolutionProblems(
        "s2s",
        geminiLiveEntry("gemini-transcribe-live-1"),
        ctx
      )
    ).toEqual([
      '"Gemini 3.8 Live"[0] google google.cloud.aiplatform.v1.llmBidiService.bidiGenerateContent model gemini-transcribe-live-1 is not in the google s2s model registry',
    ]);
    expect(
      resolutionProblems("s2s", geminiLiveEntry("gemini-4-live"), ctx)
    ).toEqual([
      '"Gemini 3.8 Live"[0] google google.cloud.aiplatform.v1.llmBidiService.bidiGenerateContent model gemini-4-live is not in the google s2s model registry',
    ]);

    // The board scores the alpha version of qwen-audio-4-live, which the
    // session picks in session.update, on a workspace host.
    const qwenLive = s2s.endpointMap["Qwen Audio 4 Live (alpha)"];
    expect(qwenLive).toEqual([
      {
        provider: "alibaba",
        dotPath: "apiWs.v1.live",
        modelId: "qwen-audio-4-live",
        transport: "websocket",
        note: expect.stringContaining('session.model "alpha"') as unknown,
      },
    ]);
    expect(qwenLive[0].note).toContain("connectAlibabaLive");
    expect(qwenLive[0].note).toContain(
      "https://{WorkspaceId}.cn-beijing.maas.aliyuncs.com"
    );
    expect(frontierPrice(qwenLive[0])).toMatchObject({
      unit: "seconds",
      min: 0.00065,
      max: 0.00065,
      asOf: "2027-01-01",
    });
    for (const modelId of ["qwen-audio-3.1-live", "qwen-audio-5-live"]) {
      expect(
        resolutionProblems(
          "s2s",
          { "Qwen Audio 4 Live (alpha)": [{ ...qwenLive[0], modelId }] },
          ctx
        )
      ).toEqual([
        `"Qwen Audio 4 Live (alpha)"[0] alibaba apiWs.v1.live model ${modelId} is not in the alibaba s2s model registry`,
      ]);
    }

    // Qwen Audio 4 Live (alpha) entered s2s at #4 on 2026-12-31, pushing Qwen
    // Audio 3.0 Realtime Plus off the board; its Alibaba Realtime endpoint and
    // pricing still ship, and the s2s registry still accepts
    // qwen-audio-3.0-realtime-plus while refusing speech synthesizers and
    // unlisted ids.
    expect(s2s.endpointMap["Qwen Audio 3.0 Realtime Plus"]).toBeUndefined();
    const qwenRealtime = {
      provider: "alibaba",
      dotPath: "apiWs.v1.realtime",
      modelId: "qwen-audio-3.0-realtime-plus",
      transport: "websocket",
      note: 'WebSocket-only: open the session with connectAlibabaRealtime from @apicity/alibaba/realtime (or alibaba.ws.apiWs.v1.realtime) with params { model: "qwen-audio-3.0-realtime-plus" }, and read usage from response.done.',
    };
    expect(PRICING.alibaba["qwen-audio-3.0-realtime-plus"]).toMatchObject({
      kind: "tokens",
      modalityRates: { audio: { input: 5.501, output: 20.628 } },
    });
    // A speech synthesizer does not hold a conversation, and an unlisted
    // version in the family grammar is not evidence that DashScope serves it.
    const qwenRealtimeEntry = (modelId: string) => ({
      "Qwen Audio 4 Live (alpha)": [{ ...qwenRealtime, modelId }],
    });
    expect(
      resolutionProblems(
        "s2s",
        qwenRealtimeEntry("qwen-audio-3.0-realtime-plus"),
        ctx
      )
    ).toEqual([]);
    for (const modelId of [
      "qwen-audio-3.1-tts-plus",
      "qwen-audio-4.0-realtime-plus",
    ]) {
      expect(
        resolutionProblems("s2s", qwenRealtimeEntry(modelId), ctx)
      ).toEqual([
        `"Qwen Audio 4 Live (alpha)"[0] alibaba apiWs.v1.realtime model ${modelId} is not in the alibaba s2s model registry`,
      ]);
    }
    expect(
      resolutionProblems(
        "stt-streaming",
        {
          "Gemini Transcribe Live 1": [
            {
              ...sttStreaming.endpointMap["Gemini Transcribe Live 1"][0],
              modelId: "gemini-3.8-live",
            },
          ],
        },
        ctx
      )
    ).toEqual([
      '"Gemini Transcribe Live 1"[0] google google.cloud.aiplatform.v1.llmBidiService.bidiGenerateContent model gemini-3.8-live is not in the google stt-streaming model registry',
    ]);
    // The board still says Preview. DashScope serves the GA model ID.
    expect(
      sttStreaming.endpointMap["Qwen-Audio-4-ASR-Streaming-Preview"]
    ).toMatchObject([
      {
        provider: "alibaba",
        dotPath: "apiWs.v1.inference",
        modelId: "qwen-audio-4-asr-streaming",
        transport: "websocket",
        note: expect.stringContaining("payload.usage.duration"),
      },
    ]);
    // Keep ASR Message available even though it left the board.
    expect(
      sttStreaming.endpointMap["Qwen Audio 3.1 ASR Flash Message"]
    ).toBeUndefined();
    const qwenAsr = {
      provider: "alibaba",
      dotPath: "apiWs.v1.inference",
      modelId: "qwen-audio-3.1-asr-flash-message",
      transport: "websocket",
      note: 'WebSocket-only: connect with connectAlibabaInference from @apicity/alibaba/realtime and send a run-task event for model "qwen-audio-3.1-asr-flash-message".',
    };
    expect(
      resolutionProblems(
        "stt-streaming",
        { "Qwen Audio 3.1 ASR Flash Message": [qwenAsr] },
        ctx
      )
    ).toEqual([]);
    expect(PRICING.alibaba["qwen-audio-3.1-asr-flash-message"]).toMatchObject({
      kind: "tokens",
      rate: { input: 0.848, output: 0.636 },
    });
    // Fun-ASR-Realtime is on the file-transcription stt board, and an
    // unlisted version in the family grammar is not evidence that DashScope
    // serves it.
    for (const modelId of [
      "fun-asr-realtime",
      "qwen-audio-9.9-asr-flash-message",
      "qwen-audio-9.9-asr-streaming",
    ]) {
      expect(
        resolutionProblems(
          "stt-streaming",
          { "Qwen Audio 3.1 ASR Flash Message": [{ ...qwenAsr, modelId }] },
          ctx
        )
      ).toEqual([
        `"Qwen Audio 3.1 ASR Flash Message"[0] alibaba apiWs.v1.inference model ${modelId} is not in the alibaba stt-streaming model registry`,
      ]);
    }
    const [gemini35TranscribeLive] =
      sttStreaming.endpointMap["Gemini 3.5 Transcribe Live"];
    expect(sttStreaming.endpointMap["Gemini 3.5 Transcribe Live"]).toHaveLength(
      1
    );
    expect(gemini35TranscribeLive).toMatchObject({
      provider: "google",
      dotPath: "google.cloud.aiplatform.v1.llmBidiService.bidiGenerateContent",
      modelId: "gemini-3.5-transcribe-live",
      transport: "websocket",
    });
    expect(gemini35TranscribeLive.note).toContain(
      'googleLiveModelName("gemini-3.5-transcribe-live"'
    );
    expect(PRICING.google["gemini-3.5-transcribe-live"]).toMatchObject({
      kind: "tokens",
      rate: { input: 3.5, output: 21 },
      modalityRates: { audio: { input: 3.5 } },
    });
    expect(
      resolutionProblems(
        "s2s",
        geminiLiveEntry("gemini-3.5-transcribe-live"),
        ctx
      )
    ).toEqual([
      '"Gemini 3.8 Live"[0] google google.cloud.aiplatform.v1.llmBidiService.bidiGenerateContent model gemini-3.5-transcribe-live is not in the google s2s model registry',
    ]);
  });
});

describe("frontier generated registry", () => {
  it("keeps data.ts equal to a fresh render and FRONTIER equal to the JSON", async () => {
    const rendered = await renderFrontierModule();
    expect(readFileSync(FRONTIER_DATA_PATH, "utf8")).toBe(rendered);
    expect(rendered).toContain("Generated by pnpm run gen:frontier");
    expect(rendered).toContain("Do not edit");

    const { snapshot, endpointMap } = frontierFiles("i2v");
    expect(FRONTIER.i2v.entries.map((entry) => entry.model)).toEqual(
      snapshot.entries.map((entry) => entry.model)
    );
    for (const entry of FRONTIER.i2v.entries) {
      expect(entry.endpoints).toEqual(endpointMap[entry.model]);
    }
    for (const type of [
      "t2i",
      "i2i",
      "t2v",
      "v2v",
      "r2v",
      "stt",
      "stt-streaming",
      "tts",
      "tts-clone",
      "s2s",
      "music-vocal",
      "music-instrumental",
    ] as const) {
      const files = frontierFiles(type);
      expect(FRONTIER[type].entries.map((entry) => entry.model)).toEqual(
        files.snapshot.entries.map((entry) => entry.model)
      );
      for (const entry of FRONTIER[type].entries) {
        expect(entry.endpoints).toEqual(files.endpointMap[entry.model]);
      }
    }
    expect(FRONTIER.r2v).toMatchObject({
      leaderboardId: "",
      sourceUrl:
        "https://artificialanalysis.ai/video/leaderboard/text-to-video",
      capturedOn: "2026-12-30",
    });
    expect(frontier("video-editing")).toEqual(frontier("v2v"));
    // googleflow's omni-flash runs as Omni 1.2 Flash since Google retired
    // Omni 1.1 Flash on 2026-12-05, so it no longer reaches the 1.1 row.
    // Gemini Omni Flash 1.2 left t2v and r2v on 2026-12-13 while staying on v2v.
    expect(
      frontier("v2v", { provider: "googleflow" }).map((row) => row.model)
    ).toEqual(["Gemini Omni Flash 1.2"]);
    expect(
      frontier("video-editing", { provider: "googleflow" }).map(
        (row) => row.model
      )
    ).toEqual(["Gemini Omni Flash 1.2"]);
    expect(
      frontier("r2v", { provider: "googleflow" }).map((row) => row.model)
    ).toEqual([]);
    expect(
      frontier("t2v", { provider: "googleflow" }).map((row) => row.model)
    ).toEqual([]);
    expect(
      frontier("v2v", { provider: "google" }).map((row) => row.model)
    ).toEqual(["Gemini Omni Flash 1.2", "Gemini Omni Flash 1.1"]);
    expect(
      frontier("r2v", { provider: "google" }).map((row) => row.model)
    ).toEqual([]);
    expect(
      frontier("t2v", { provider: "google" }).map((row) => row.model)
    ).toEqual([]);
    expect([...new Set(frontier("r2v").map((row) => row.model))]).toEqual(
      R2V_SEED.map((row) => row[1])
    );

    // An unmapped model has no endpoint, so it yields no row.
    const rows = frontier("i2v");
    expect([...new Set(rows.map((row) => row.model))]).toEqual(
      I2V_SEED.map((row) => row[1]).filter(
        (model) => !I2V_UNMAPPED.includes(model)
      )
    );
    expect(frontier("image-to-video")).toEqual(rows);
    expect(
      frontier("t2v").find((row) => row.model === "Hyperflow H3")
    ).toMatchObject({
      provider: "machgen",
      dotPath: "api.v0.generate",
      modelId: "MiniMax-H3-Turbo",
      adapter: "hyperflow",
    });
    // Pika H3 Flex and Wan 2.7 left v2v on 2026-12-15, taking their rows.
    for (const model of ["Pika H3 Flex", "Wan 2.7"]) {
      expect(frontier("v2v").some((row) => row.model === model)).toBe(false);
    }
    expect(frontierType("image-editing")).toBe("i2i");
    expect(frontierType("nope")).toBeUndefined();
    expect(() => frontier("nope")).toThrow(RangeError);
    expect(() => frontier("nope")).toThrow(
      "expected one of t2i, i2i, t2v, i2v, v2v, r2v, stt, stt-streaming, tts, tts-clone, s2s, music-vocal, music-instrumental"
    );

    const model = loadFrontierModel();
    expect(model.frontier.i2v.entries).toEqual(FRONTIER.i2v.entries);
  });

  it("lists thirteen types, each with its metric, and keeps Elo boards' elo", () => {
    expect([...FRONTIER_TYPE_CODES]).toEqual([
      "t2i",
      "i2i",
      "t2v",
      "i2v",
      "v2v",
      "r2v",
      "stt",
      "stt-streaming",
      "tts",
      "tts-clone",
      "s2s",
      "music-vocal",
      "music-instrumental",
    ]);
    expect(TYPE_IDENTITY.map((identity) => identity.type)).toEqual([
      ...FRONTIER_TYPE_CODES,
    ]);
    expect(
      Object.fromEntries(
        FRONTIER_TYPES.map((info) => [info.type, info.metric.key])
      )
    ).toEqual({
      t2i: "elo",
      i2i: "elo",
      t2v: "elo",
      i2v: "elo",
      v2v: "elo",
      r2v: "elo",
      stt: "wer",
      "stt-streaming": "wer",
      tts: "elo",
      "tts-clone": "elo",
      s2s: "index",
      "music-vocal": "elo",
      "music-instrumental": "elo",
    });
    for (const info of FRONTIER_TYPES) {
      expect(FRONTIER[info.type].metric).toEqual(info.metric);
    }
    for (const type of [
      "t2i",
      "i2i",
      "t2v",
      "i2v",
      "v2v",
      "r2v",
      "tts",
      "tts-clone",
      "music-vocal",
      "music-instrumental",
    ] as const) {
      const { snapshot } = frontierFiles(type);
      expect(
        FRONTIER[type].entries.map((entry) => [entry.score, entry.elo])
      ).toEqual(snapshot.entries.map((entry) => [entry.elo, entry.elo]));
      for (const row of frontier(type)) expect(row.score).toBe(row.elo);
    }
    // WER and index boards carry score only, with elo absent.
    const expectedNonEloCapturedOn = {
      stt: "2026-12-31",
      "stt-streaming": "2026-12-23",
      s2s: "2026-12-31",
    } as const;
    for (const type of ["stt", "stt-streaming", "s2s"] as const) {
      const { snapshot } = frontierFiles(type);
      expect(FRONTIER[type].capturedOn).toBe(expectedNonEloCapturedOn[type]);
      expect(
        FRONTIER[type].entries.map((entry) => [entry.score, entry.elo])
      ).toEqual(snapshot.entries.map((entry) => [entry.score, undefined]));
      for (const row of frontier(type)) {
        expect(row.elo).toBeUndefined();
      }
    }
    expect(frontier("stt")).toMatchObject([
      {
        type: "stt",
        rank: 1,
        model: "Qwen-Audio-4-ASR",
        score: 1.58,
        provider: "alibaba",
        dotPath: "api.v1.services.aigc.multimodalGeneration.generation",
        modelId: "qwen-audio-4-asr",
        price: {
          unit: "seconds",
          min: 0.00003,
          max: 0.00003,
          asOf: "2026-12-31",
        },
      },
      {
        type: "stt",
        rank: 3,
        model: "Fun-Realtime-ASR-preview",
        score: 1.67,
        provider: "alibaba",
        dotPath: "apiWs.v1.inference",
        modelId: "fun-asr-realtime",
        transport: "websocket",
      },
      {
        type: "stt",
        rank: 4,
        model: "Scribe v3",
        score: 1.87,
        provider: "elevenlabs",
        dotPath: "v1.speechToText",
        modelId: "scribe_v3",
      },
      {
        type: "stt",
        rank: 4,
        model: "Scribe v3",
        score: 1.87,
        provider: "wavespeed",
        dotPath: "api.v3.elevenlabs.scribeV3",
      },
      {
        type: "stt",
        rank: 8,
        model: "MAI-Transcribe-2",
        score: 1.97,
        provider: "fal",
        dotPath: "microsoft.maiTranscribe2.speechToText",
      },
    ]);
    expect(frontier("stt-streaming")).toMatchObject([
      {
        type: "stt-streaming",
        rank: 1,
        model: "Qwen-Audio-4-ASR-Streaming-Preview",
        score: 1.87,
        provider: "alibaba",
        dotPath: "apiWs.v1.inference",
        modelId: "qwen-audio-4-asr-streaming",
        transport: "websocket",
        price: {
          unit: "seconds",
          min: 0.00005,
          max: 0.00005,
          asOf: "2026-12-30",
          url: "https://www.alibabacloud.com/help/en/model-studio/model-pricing",
        },
      },
      {
        type: "stt-streaming",
        rank: 3,
        model: "MAI-Transcribe-2-Streaming",
        score: 2.33,
        provider: "fal",
        dotPath: "microsoft.maiTranscribe2Streaming.realtime",
        transport: "websocket",
        price: {
          unit: "seconds",
          min: 0.00015,
          max: 0.00015,
          asOf: "2026-12-24",
          url: "https://fal.ai/models/microsoft/mai-transcribe-2-streaming/realtime",
        },
      },
      {
        type: "stt-streaming",
        rank: 4,
        model: "Gemini Transcribe Live 1",
        score: 2.43,
        provider: "google",
        dotPath:
          "google.cloud.aiplatform.v1.llmBidiService.bidiGenerateContent",
        modelId: "gemini-transcribe-live-1",
        transport: "websocket",
        price: null,
      },
      {
        type: "stt-streaming",
        rank: 5,
        model: "Grok Voice Transcribe 2.0 (Streaming)",
        score: 2.54,
        provider: "xai",
        dotPath: "v1.stt",
        modelId: "grok-voice-transcribe-2.0",
        transport: "websocket",
        price: {
          unit: "seconds",
          min: 0.0000555556,
          max: 0.0000555556,
          asOf: "2026-12-11",
          url: "https://docs.x.ai/developers/pricing.md",
        },
      },
      {
        type: "stt-streaming",
        rank: 6,
        model: "ElevenLabs Scribe v3 Live",
        score: 2.66,
        provider: "elevenlabs",
        dotPath: "v1.speechToText.realtime",
        modelId: "scribe_v3_live",
        transport: "websocket",
        price: {
          unit: "seconds",
          min: 0.0000611111,
          max: 0.0000611111,
          asOf: "2026-12-11",
          url: "https://elevenlabs.io/pricing/api",
        },
      },
      {
        type: "stt-streaming",
        rank: 7,
        model: "Gemini 3.5 Transcribe Live",
        score: 2.68,
        provider: "google",
        dotPath:
          "google.cloud.aiplatform.v1.llmBidiService.bidiGenerateContent",
        modelId: "gemini-3.5-transcribe-live",
        transport: "websocket",
        price: null,
      },
    ]);
    expect(frontier("s2s")).toMatchObject([
      {
        type: "s2s",
        rank: 4,
        model: "Qwen Audio 4 Live (alpha)",
        score: 88.9,
        provider: "alibaba",
        dotPath: "apiWs.v1.live",
        modelId: "qwen-audio-4-live",
        transport: "websocket",
        price: {
          unit: "seconds",
          min: 0.00065,
          max: 0.00065,
          asOf: "2027-01-01",
          url: "https://www.alibabacloud.com/help/en/model-studio/model-pricing",
        },
      },
      {
        type: "s2s",
        rank: 5,
        model: "GPT-Live-1.2 (Astra, high)",
        score: 88.3,
        provider: "openai",
        dotPath: "v1.live.sessions",
        modelId: "gpt-live-1.2",
        transport: "websocket",
        price: {
          unit: "seconds",
          min: 0.0008333333,
          max: 0.0008333333,
          asOf: "2026-12-19",
          url: "https://developers.openai.com/api/docs/pricing",
        },
      },
      {
        type: "s2s",
        rank: 7,
        model: "Grok Voice 3.0",
        score: 85.5,
        provider: "xai",
        dotPath: "v1.realtime.clientSecrets",
        modelId: "grok-voice-3.0",
        transport: "websocket",
        price: {
          unit: "seconds",
          min: 0.0013333333,
          max: 0.0013333333,
          asOf: "2026-12-11",
          url: "https://docs.x.ai/developers/pricing.md",
        },
      },
      {
        type: "s2s",
        rank: 7,
        model: "Grok Voice 3.0",
        score: 85.5,
        provider: "fal",
        dotPath: "xai.grokVoice",
        price: { unit: "dynamic" },
      },
      {
        type: "s2s",
        rank: 9,
        model: "Eleven Realtime v1 Max",
        score: 80.2,
        provider: "elevenlabs",
        dotPath: "v1.convai.realtime.clientSecrets",
        modelId: "eleven_realtime_v1_max",
        transport: "websocket",
        price: {
          unit: "seconds",
          min: 0.0013333333,
          max: 0.0013333333,
          asOf: "2026-12-11",
          url: "https://elevenlabs.io/pricing/api",
        },
      },
    ]);
    expect(frontierType("asr")).toBe("stt");
    expect(frontierType("streaming-stt")).toBe("stt-streaming");
    expect(frontierType("speech-arena")).toBe("tts");
    expect(frontierType("voice-cloning")).toBe("tts-clone");
    expect(frontierType("realtime-voice")).toBe("s2s");
    expect(frontierType("music")).toBe("music-vocal");
    expect(frontierType("music-inst")).toBe("music-instrumental");
    expect(frontierType("text-to-speech-controlled-voice")).toBe("tts-clone");
  });

  it("keeps docs/frontier.md equal to a fresh render", async () => {
    const rendered = await renderFrontierDocument();
    const doc = readFileSync(DOCS_PATH, "utf8");
    expect(doc).toBe(rendered);
    expect(doc).toContain("Coverage policy (2026-10-22)");
    expect(doc).toContain(
      "reference-to-video is derived because no leaderboard"
    );
    expect(doc).toContain("leaderboard\nexists.");
    expect(doc).toContain("image-to-video),\ncaptured 2026-12-24");
    expect(doc).toContain("text-to-image),\ncaptured 2026-12-30");
    expect(doc).toContain("editing),\ncaptured 2026-12-31");
    expect(doc).toContain("text-to-video),\ncaptured 2026-12-30");
    expect(doc).toContain("video-editing),\ncaptured 2026-12-24");
    expect(doc).toContain("not yet in apicity");
    expect(doc).not.toMatch(/^, captured /m);
    for (const heading of [
      "## text-to-image (`t2i`)",
      "## image-to-image (`i2i`)",
      "## text-to-video (`t2v`)",
      "## image-to-video (`i2v`)",
      "## video-to-video (`v2v`)",
      "## reference-to-video (`r2v`)",
    ]) {
      expect(doc).toContain(heading);
    }
    // All thirteen boards now carry committed top-10 snapshots.
    expect(doc).not.toContain("no data yet");
    const sttSection = doc.slice(
      doc.indexOf("## speech-to-text (`stt`)"),
      doc.indexOf("## text-to-speech (`tts`)")
    );
    expect(sttSection).toContain(
      "[AA-WER v2.2](https://artificialanalysis.ai/speech-to-text/non-streaming),\ncaptured 2026-12-31"
    );
    expect(sttSection).toContain(
      "[AA-WER Streaming](https://artificialanalysis.ai/speech-to-text/streaming),\ncaptured 2026-12-23"
    );
    expect(sttSection).toMatch(
      /\| Rank \| Model +\| Creator +\| WER \(%\) \| Price +\| apicity endpoints +\|/
    );
    expect(sttSection).toMatch(
      /\| 1 +\| Qwen-Audio-4-ASR +\| Alibaba +\| 1\.58% +\| 0\.00003 USD\/s +\| \[alibaba `qwen-audio-4-asr`\]/
    );
    expect(sttSection).toMatch(
      /\| 2 +\| Seed ASR 2\.5 +\| ByteDance Seed +\| 1\.59% +\| - +\| not yet in apicity +\|/
    );
    expect(sttSection).not.toContain("Gemini Transcribe 1");
    expect(sttSection).not.toContain("Scribe v2");
    expect(sttSection).not.toContain("2.11%");
    expect(sttSection).toContain("1.67%");
    expect(sttSection).toContain("1.96%");
    expect(sttSection).toContain("1.98%");
    expect(sttSection).not.toContain("elevenlabs `scribe_v2`");
    expect(sttSection).toContain("elevenlabs `scribe_v3`");
    expect(sttSection).toContain("wavespeed `api.v3.elevenlabs.scribeV3`");
    expect(sttSection).not.toContain(
      "fal `falAi.elevenlabs.speechToText.scribeV2`"
    );
    expect(sttSection).toContain("0.0000555556 USD/s");
    expect(sttSection).toContain("0.0001666667-0.0002 USD/s");
    expect(sttSection).toContain("1.87%");
    expect(sttSection).toContain("Qwen-Audio-4-ASR-Streaming-Preview");
    expect(sttSection).toContain("alibaba `qwen-audio-4-asr`");
    expect(sttSection).toContain("0.00003 USD/s");
    expect(sttSection).toContain("alibaba `qwen-audio-4-asr-streaming`");
    expect(sttSection).toContain("0.00005 USD/s");
    expect(sttSection).not.toContain("Qwen Audio 3.1 ASR Flash Message");
    expect(sttSection).toContain("2.20%");
    expect(sttSection).toContain("Zoom Scribe V2.1 Pro Live");
    expect(sttSection).toContain("2.91%");
    const s2sSection = doc.slice(
      doc.indexOf("## speech-to-speech (`s2s`)"),
      doc.indexOf("## music-generation-vocal (`music-vocal`)")
    );
    expect(s2sSection).toContain(
      "[AA-Speech-to-Speech Index v2](https://artificialanalysis.ai/speech-to-speech),\ncaptured 2026-12-31"
    );
    expect(s2sSection).toMatch(
      /\| Rank \| Model +\| Creator +\| Index \| Price +\| apicity endpoints +\|/
    );
    expect(s2sSection).toContain("90.9");
    expect(s2sSection).toContain("88.9");
    expect(s2sSection).toContain("Qwen Audio 4 Live (alpha)");
    expect(s2sSection).toContain("88.3");
    expect(s2sSection).toContain("85.5");
    expect(s2sSection).not.toContain("75.5");
    expect(s2sSection).not.toContain("Qwen Audio 3.0 Realtime Plus");
    expect(s2sSection).toContain(
      "[openai `gpt-live-1.2`](../packages/provider/openai/README.md#live) (WebSocket)"
    );
    expect(s2sSection).toContain(
      "[xai `grok-voice-3.0`](../packages/provider/xai/README.md#realtime) (WebSocket)"
    );
    expect(s2sSection).toContain("fal `xai.grokVoice`");
    expect(s2sSection).toContain("0.0013333333 USD/s, dynamic");
    expect(s2sSection).toContain("connectXaiRealtime");
    expect(s2sSection).toContain("connectAlibabaLive");
    expect(s2sSection).toMatch(
      /\| 4 +\| Qwen Audio 4 Live \(alpha\) +\| Alibaba Cloud \| 88\.9 +\| 0\.00065 USD\/s +\| \[alibaba `qwen-audio-4-live`\]\(\.\.\/packages\/provider\/alibaba\/README\.md#apiws\) \(WebSocket\)/
    );
    expect(s2sSection).toContain("One-shot HTTP turn");
    const ttsSection = doc.slice(
      doc.indexOf("## text-to-speech (`tts`)"),
      doc.indexOf("## speech-to-speech (`s2s`)")
    );
    const ttsOnlySection = ttsSection.slice(
      0,
      ttsSection.indexOf("## text-to-speech-controlled-voice (`tts-clone`)")
    );
    expect(ttsSection).not.toContain("no data yet");
    expect(ttsSection).toContain("provider-voice),\ncaptured 2026-12-31");
    expect(ttsSection).toContain("controlled-voice),\ncaptured 2026-12-29");
    expect(ttsSection).toContain("Qwen-Audio-4-TTS");
    expect(ttsSection).toContain("Gradium TTS");
    expect(ttsSection).not.toContain("Sonic 3.6");
    expect(ttsOnlySection).toContain("Lightning V3.1 Pro (Oct 2026)");
    expect(ttsOnlySection).not.toContain("Simba 3.5");
    expect(ttsSection).not.toContain("QwenAudio4-TTS-Preview");
    expect(ttsSection).toContain("fal `elevenlabs.tts.elevenV4Turbo`");
    expect(ttsSection).toContain("elevenlabs `eleven_v4_turbo`");
    expect(ttsSection).toContain("wavespeed `api.v3.elevenlabs.elevenV4Turbo`");
    expect(ttsSection).toContain("fal `elevenlabs.tts.elevenV4`");
    expect(ttsSection).toContain("wavespeed `api.v3.elevenlabs.elevenV4`");
    expect(ttsSection).toContain("elevenlabs `eleven_v4`");
    expect(ttsSection).not.toContain("Gemini 3.8 Flash TTS");
    expect(ttsSection).toContain("fal `heygen.heygenVoice`");
    expect(ttsSection).toContain("wavespeed `api.v3.heygen.voice`");
    expect(ttsSection).toContain("fal `heygen.heygenVoice.turbo`");
    expect(ttsSection).toContain("wavespeed `api.v3.heygen.voice.turbo`");
    expect(ttsSection).toContain("0.00004 USD/character");
    expect(ttsSection).toContain("0.00008 USD/character");
    expect(ttsSection).toContain("0.00003 USD/character");
    expect(ttsSection).toContain("0.000035 USD/character");
    expect(ttsSection).toContain("0.000004 USD/character");
    expect(ttsSection).toContain("0.000005 USD/character");
    expect(ttsSection).toContain("reference_audio_url");
    expect(ttsSection).not.toContain("Fish Audio Drama 3");
    const musicSection = doc.slice(
      doc.indexOf("## music-generation-vocal (`music-vocal`)"),
      doc.indexOf("## Refresh")
    );
    expect(musicSection).not.toContain("no data yet");
    expect(musicSection).toContain(
      "[AA-Music-Vocal v1.1](https://artificialanalysis.ai/music/leaderboard/vocals),\ncaptured 2026-12-28"
    );
    expect(musicSection).toContain(
      "[AA-Music-Instrumental v1.1](https://artificialanalysis.ai/music/leaderboard/instrumental),\ncaptured 2026-12-28"
    );
    expect(musicSection).toContain("Suno v6.1");
    expect(musicSection).toContain("Suno v6.1-wild");
    expect(musicSection).not.toContain("Eleven Music");
    expect(musicSection).toContain("fal `mureka.api.generate.song`");
    expect(musicSection).toContain("fal `mureka.v9p6.generate.song`");
    expect(musicSection).toContain("fal `mureka.api.generate.instrumental`");
    expect(musicSection).toContain("fal `mureka.v9p6.generate.instrumental`");
    expect(musicSection).toContain("fal `google.lyria3p5`");
    expect(musicSection).toContain("fal `google.lyria4`");
    expect(musicSection).toContain("fal `falAi.lyria3.pro`");
    expect(musicSection).not.toContain("fal `falAi.minimaxMusic.v2p5`");
    expect(musicSection).toContain("wavespeed `api.v3.aceMusic.aceMusicV1`");
    expect(musicSection).toContain("wavespeed `api.v3.google.lyria3Pro.music`");
    expect(musicSection).toContain("wavespeed `api.v3.google.lyria3p5.music`");
    expect(musicSection).toContain("wavespeed `api.v3.google.lyria4.music`");
    expect(musicSection).toContain("| 0.1 USD/generation, 0.1 USD/generation ");
    expect(musicSection).toContain(
      "| 0.08 USD/generation, 0.08 USD/generation, 0.08 USD/generation "
    );
    expect(musicSection).toContain("google `lyria-3-pro-preview`");
    expect(musicSection).toContain("0.03-0.5 USD/generation");
    expect(musicSection).toContain("0.08 USD/generation");
    expect(musicSection).toContain("0.1 USD/generation");
    expect(musicSection).toContain("| dynamic, 0.225 USD/generation");
    expect(musicSection).toContain("| dynamic, 0.07 USD/generation");
    expect(musicSection).toContain(
      "wavespeed `api.v3.murekaAi.murekaV9.generateBgm`"
    );
    expect(musicSection).toContain(
      "wavespeed `api.v3.murekaAi.murekaV9.generateSong`"
    );
    expect(musicSection).toContain(
      "wavespeed `api.v3.murekaAi.murekaV9p6.generateSong`"
    );
    expect(musicSection).toContain(
      "wavespeed `api.v3.murekaAi.murekaV9p6.generateBgm`"
    );
    expect(musicSection).toContain(
      "| 0.03-0.5 USD/generation, 0.07 USD/generation "
    );
    expect(musicSection).toContain('Mureka V9: Set model to "mureka-9"');
    const derived = doc.slice(doc.indexOf("## reference-to-video"));
    expect(derived).toContain(
      "[AA-Video-T2V v2.1](https://artificialanalysis.ai/video/leaderboard/text-to-video)\nand\n[AA-Video-I2V v2.1](https://artificialanalysis.ai/video/leaderboard/image-to-video),\ncaptured 2026-12-30. Derived:"
    );
    expect(doc).toContain("fal `meta.museVideo2.imageToVideo`");
    expect(doc).toContain("kie `pixverse-v7/image-to-video`");
    expect(doc).toContain("fal `geminiOmniFlash.v1p1.edit`");
    expect(doc).toContain("Qwen-Image-3.5");
    expect(doc).toContain("fal `alibaba.qwenImage3p5.textToImage`");
    expect(doc).toContain("fal `alibaba.qwenImage3p5.edit`");
    expect(doc).toContain(
      "wavespeed `api.v3.alibaba.qwenImage3p5.textToImage`"
    );
    expect(doc).toContain("wavespeed `api.v3.alibaba.qwenImage3p5.edit`");
    expect(doc).toContain("FLUX 3.1 Image (Quality)");
    expect(doc).toContain("machgen `Alibaba-Wan-3.0`");
    expect(doc).toContain("machgen `MiniMax-H3-Turbo adapter=hyperflow`");
    // Pika H3 Flex left v2v on 2026-12-15 with its MachGen adapter row.
    expect(doc).not.toContain("adapter=pika_h3_flex");
    expect(doc).toContain("## Refresh");
    expect(doc).toContain("re-derives `r2v`");
    expect(doc).toMatch(
      /\| Rank \| Model +\| Creator +\| Elo +\| Price +\| apicity endpoints +\|/
    );
    expect(doc).toContain("Prices as of");
    // MachGen's MiniMax-H3 range spans its whole table, SHARPEN included.
    expect(doc).toContain(
      "0.05-0.16 USD/s, 0.04-0.065 USD/s, 0.015-0.15 USD/s"
    );
    expect(doc.replace(/\s+/g, " ")).toContain(
      "nothing in the build, tests, or CI may download a leaderboard or a price"
    );
  });

  // ac-bc91yf: the sentence under the coverage policy is derived from the
  // type list, so it names every type once under its board's metric.
  it("groups every type under its board's metric below the coverage policy", () => {
    const { types } = loadFrontierModel();
    const sentence = metricsSentence(types);
    expect(sentence.startsWith(`The ${types.length} types rank by`)).toBe(true);
    expect(types).toHaveLength(TYPE_IDENTITY.length);
    for (const { type } of TYPE_IDENTITY) {
      expect(sentence.split(`\`${type}\``), type).toHaveLength(2);
    }
    expect(sentence).toContain(
      "word error rate, lowest first, for `stt` and `stt-streaming`;"
    );
    expect(sentence).toContain("and a 0-100 index, highest first, for `s2s`.");
    const doc = readFileSync(DOCS_PATH, "utf8");
    expect(doc.replace(/\s+/g, " ")).toContain(sentence);
  });

  it("refuses a metric with no ranking phrase", () => {
    expect(() =>
      metricsSentence([{ type: "t2x", metric: { key: "bleu" } }])
    ).toThrow("no ranking phrase for frontier metric bleu");
  });

  it("points the root README at the doc and drops the old table", () => {
    const readme = readFileSync(path.join(repoRoot, "README.md"), "utf8");
    const using = readme.indexOf("## Using the CLI");
    const section = readme.indexOf("## Frontier models");
    const library = readme.indexOf("\n## Library\n");
    expect(using).toBeGreaterThan(-1);
    expect(section).toBeGreaterThan(using);
    expect(library).toBeGreaterThan(section);
    expect(readme).toContain("apicity frontier");
    expect(readme).toContain('frontier("i2v")');
    expect(readme).toContain('import { frontier } from "@apicity/cost"');
    expect(readme).toContain("docs/frontier.md");
    expect(readme).not.toContain("## Features");
    expect(readme).not.toContain("\n## Example\n");
    expect(readme).not.toContain("frontier-models:");
    expect(readme).not.toContain("| Rank |");
    expect(readme).not.toContain("Frontier image-to-video models");
  });

  // ac-bc91yf: every surface that lists the frontier types names all of them,
  // not the six image and video types the first release shipped.
  it("names every frontier type in the README, CLI README and skill", () => {
    const named = (text: string, type: string): boolean =>
      new RegExp(`\`${type}\`|[ (,]${type}[,)\\s]`).test(text);
    const between = (text: string, start: string, end: string): string => {
      const from = text.indexOf(start);
      const to = text.indexOf(end, from + start.length);
      expect(from, start).toBeGreaterThan(-1);
      expect(to, end).toBeGreaterThan(from);
      return text.slice(from, to);
    };
    const read = (file: string): string =>
      readFileSync(path.join(repoRoot, file), "utf8");
    const surfaces = {
      "README.md": between(
        read("README.md"),
        "## Frontier models",
        "\n## Library\n"
      ),
      "packages/cli/README.md": between(
        read("packages/cli/README.md"),
        "## Frontier models",
        "\n## "
      ),
      "skills/apicity/SKILL.md": between(
        read("skills/apicity/SKILL.md"),
        "To pick an image, video, speech or music model",
        "\n\n"
      ),
    };
    for (const [file, text] of Object.entries(surfaces)) {
      expect(text, file).not.toMatch(/six image and video/);
      for (const { type } of TYPE_IDENTITY) {
        expect(named(text, type), `${file}: ${type}`).toBe(true);
      }
    }
  });

  it("does not download the leaderboard from authored code", () => {
    const authored = [
      ...listFiles(path.join(repoRoot, "scripts/lib")).filter((file) =>
        file.endsWith(".mjs")
      ),
      path.join(repoRoot, "scripts/gen-frontier.mjs"),
      path.join(repoRoot, "scripts/lib/frontier-price-catalog.ts"),
      path.join(repoRoot, "packages/provider/cost/src/frontier/index.ts"),
      path.join(repoRoot, "packages/provider/cost/src/frontier/price.ts"),
    ];
    for (const file of authored) {
      const text = readFileSync(file, "utf8");
      expect(text, file).not.toMatch(/\bfetch\s*\(/);
      expect(text, file).not.toContain("node:http");
      expect(text, file).not.toContain("artificialanalysis.ai");
    }

    const docGen = readFileSync(
      path.join(repoRoot, "scripts/doc-gen.mjs"),
      "utf8"
    );
    const docGenCode = withoutFences(docGen);
    expect(docGenCode).toContain("syncFrontierDoc");
    expect(docGenCode).not.toMatch(/\bfetch\s*\(/);
    expect(docGenCode).not.toContain("node:http");
    expect(docGen).not.toContain("artificialanalysis.ai");
    expect(docGen).toContain(
      'import { syncFrontierDoc } from "./lib/frontier-models.mjs"'
    );
    expect(docGen).toContain("syncFrontierDoc({ check })");

    const data = readFileSync(FRONTIER_DATA_PATH, "utf8");
    expect(data).not.toMatch(/\bfetch\s*\(/);
    expect(data).not.toContain("node:http");
    expect(readFileSync(ENDPOINT_DOCS_PATH, "utf8")).not.toContain(
      "artificialanalysis.ai"
    );
    const frontierDir = path.join(repoRoot, "scripts/frontier");
    for (const file of listFiles(frontierDir)) {
      const text = readFileSync(file, "utf8");
      const isSnapshot =
        file.endsWith("leaderboard.json") || file.endsWith("catalog.json");
      if (isSnapshot) {
        expect(text).toContain("artificialanalysis.ai");
      } else {
        expect(text, file).not.toContain("artificialanalysis.ai");
      }
    }
  });
});

/** A snapshot of `entries` with a valid identity, for the score checks. */
function boardOf(entries: object[]) {
  return {
    leaderboardId: "AA-Test v1.0",
    sourceUrl: "https://example.com/board",
    capturedOn: "2026-12-11",
    methodology: "Synthetic.",
    entries,
  };
}

/**
 * A scratch repository root holding the real catalog plus the given type
 * directories, so a WER or index board renders without committing data.
 */
function scratchFrontier(
  types: Record<string, { snapshot: object; endpointMap: object }>
): string {
  const root = mkdtempSync(path.join(os.tmpdir(), "frontier-"));
  const dir = path.join(root, "scripts", "frontier");
  mkdirSync(dir, { recursive: true });
  cpSync(
    path.join(repoRoot, "scripts/frontier/catalog.json"),
    path.join(dir, "catalog.json")
  );
  for (const [type, files] of Object.entries(types)) {
    mkdirSync(path.join(dir, type));
    writeFileSync(
      path.join(dir, type, "leaderboard.json"),
      JSON.stringify(files.snapshot)
    );
    writeFileSync(
      path.join(dir, type, "endpoints.json"),
      JSON.stringify(files.endpointMap)
    );
  }
  return root;
}

const REALTIME_NOTE =
  "Mints a client secret for a Realtime WebSocket session; connect with connectOpenAiRealtime.";

describe("frontier metrics, scores and transport", () => {
  it("pins each catalog metric, parser and page marker", () => {
    const catalog = JSON.parse(
      readFileSync(path.join(repoRoot, "scripts/frontier/catalog.json"), "utf8")
    ) as Array<Record<string, unknown>>;
    expect(catalogProblems(catalog)).toEqual([]);
    const at = (type: string) =>
      catalog.findIndex((item) => item.type === type);
    const edit = (type: string, change: Record<string, unknown>) =>
      catalog.map((item, index) =>
        index === at(type) ? { ...item, ...change } : item
      );
    const problems = (type: string, change: Record<string, unknown>) =>
      catalogProblems(edit(type, change)).join("\n");

    expect(problems("stt", { metric: FRONTIER_METRICS.elo })).toContain(
      `catalog[${at("stt")}].metric must be`
    );
    expect(
      problems("s2s", { metric: { ...FRONTIER_METRICS.index, extra: 1 } })
    ).toContain("metric must be");
    expect(
      problems("tts", { metric: { ...FRONTIER_METRICS.elo, unit: "%" } })
    ).toContain("metric must be");
    expect(problems("music-vocal", { parser: "nope" })).toContain(
      "parser must be one of arena-boards, music-initial-data, stt-non-streaming, stt-streaming, s2s-index"
    );
    expect(problems("t2i", { parser: undefined })).toContain("parser must be");
    expect(problems("r2v", { parser: "arena-boards" })).toContain(
      "is derived and names no parser or pageMarker"
    );
    expect(problems("tts", { pageMarker: " " })).toContain(
      "pageMarker must be a non-empty string"
    );
    expect(catalogProblems(catalog.slice(0, 6)).join("\n")).toContain(
      "catalog must list 13 types"
    );
  });

  it("checks an Elo board's elo and any score beside it", () => {
    const elo = [
      { rank: 1, model: "A", creator: "X", elo: 1200 },
      { rank: 2, model: "B", creator: "Y", elo: 1210, score: 1210 },
    ];
    // Elo boards keep the page's rank order; Elo is not re-sorted.
    expect(snapshotProblems(boardOf(elo))).toEqual([]);
    expect(snapshotProblems(boardOf(elo), FRONTIER_METRICS.elo)).toEqual([]);
    expect(
      snapshotProblems(
        boardOf([{ rank: 1, model: "A", creator: "X", elo: 1200, score: 1 }])
      )
    ).toEqual(["snapshot.entries[0].score must equal its elo on an Elo board"]);
    expect(
      snapshotProblems(
        boardOf([{ rank: 1, model: "A", creator: "X", score: 1200 }])
      )
    ).toEqual(["snapshot.entries[0].elo must be an integer"]);
  });

  it("checks a WER board's scores, lowest first, with no elo", () => {
    const wer = FRONTIER_METRICS.wer;
    const rows = [
      { rank: 1, model: "A", creator: "X", score: 1.73 },
      { rank: 2, model: "B", creator: "Y", score: 1.95 },
      { rank: 3, model: "C", creator: "Z", score: 1.95 },
    ];
    expect(snapshotProblems(boardOf(rows), wer)).toEqual([]);
    expect(
      snapshotProblems(
        boardOf([
          { rank: 1, model: "A", creator: "X", score: 2.1 },
          { rank: 2, model: "B", creator: "Y", score: 1.95 },
        ]),
        wer
      )
    ).toEqual([
      "snapshot wer scores must rise or hold from rank 1; rank 2 (1.95) beats rank 1 (2.1)",
    ]);
    // Ranks, not file order, decide the direction.
    expect(snapshotProblems(boardOf([rows[1], rows[0], rows[2]]), wer)).toEqual(
      []
    );
    expect(
      snapshotProblems(
        boardOf([{ rank: 1, model: "A", creator: "X", score: 1.7, elo: 1 }]),
        wer
      )
    ).toEqual(["snapshot.entries[0].elo belongs to an Elo board, not wer"]);
    for (const score of [-0.1, 100.5, Number.NaN, "1.7"]) {
      expect(
        snapshotProblems(
          boardOf([{ rank: 1, model: "A", creator: "X", score }]),
          wer
        )
      ).toEqual(["snapshot.entries[0].score must be a number from 0 to 100"]);
    }
  });

  it("checks an index board's scores, highest first, with no elo", () => {
    const index = FRONTIER_METRICS.index;
    expect(
      snapshotProblems(
        boardOf([
          { rank: 1, model: "A", creator: "X", score: 90.1 },
          { rank: 2, model: "B", creator: "Y", score: 90.1 },
          { rank: 3, model: "C", creator: "Z", score: 76 },
        ]),
        index
      )
    ).toEqual([]);
    expect(
      snapshotProblems(
        boardOf([
          { rank: 1, model: "A", creator: "X", score: 76 },
          { rank: 2, model: "B", creator: "Y", score: 90.1 },
        ]),
        index
      )
    ).toEqual([
      "snapshot index scores must fall or hold from rank 1; rank 2 (90.1) beats rank 1 (76)",
    ]);
  });

  it("formats a score in its metric", () => {
    expect(formatFrontierScore(1162, FRONTIER_METRICS.elo)).toBe("1162");
    expect(formatFrontierScore(1.73, FRONTIER_METRICS.wer)).toBe("1.73%");
    expect(formatFrontierScore(2, FRONTIER_METRICS.wer)).toBe("2.00%");
    expect(formatFrontierScore(90.1, FRONTIER_METRICS.index)).toBe("90.1");
    expect(formatFrontierScore(76, FRONTIER_METRICS.index)).toBe("76.0");
    for (const info of FRONTIER_TYPES) {
      expect(info.metric).toEqual(
        FRONTIER_METRICS[info.metric.key as keyof typeof FRONTIER_METRICS]
      );
    }
  });

  it("validates the optional transport field", () => {
    const snapshot = { entries: [{ model: "Live" }] };
    const leaf = {
      provider: "openai",
      dotPath: "v1.realtime.clientSecrets",
      pricingKey: "unpriced",
    };
    expect(
      endpointMapProblems(snapshot, {
        Live: [{ ...leaf, transport: "websocket", note: REALTIME_NOTE }],
      })
    ).toEqual([]);
    expect(
      endpointMapProblems(snapshot, {
        Live: [{ ...leaf, transport: "http" }],
      })
    ).toEqual([]);
    expect(
      endpointMapProblems(snapshot, {
        Live: [{ ...leaf, transport: "websocket" }],
      })
    ).toEqual([
      'endpoint map "Live"[0] has transport "websocket" and needs a note',
    ]);
    expect(
      endpointMapProblems(snapshot, {
        Live: [{ ...leaf, transport: "grpc", note: REALTIME_NOTE }],
      })
    ).toEqual([
      'endpoint map "Live"[0].transport must be "http" or "websocket"',
    ]);
  });

  it("resolves a WebSocket session endpoint like any other row", () => {
    const map = {
      "GPT-Live-1": [
        {
          provider: "openai",
          dotPath: "v1.realtime.clientSecrets",
          pricingKey: "unpriced",
          transport: "websocket",
          note: REALTIME_NOTE,
        },
      ],
      "Grok Voice 3.0": [
        {
          provider: "xai",
          dotPath: "v1.realtime.clientSecrets",
          pricingKey: "unpriced",
          transport: "websocket",
          note: "Mints a client secret for a Realtime WebSocket session; connect with connectXaiRealtime.",
        },
      ],
    };
    const ctx = liveRegistry();
    expect(resolutionProblems("s2s", map, ctx)).toEqual([]);
    expect(resolutionProblems("stt-streaming", map, ctx)).toEqual([]);
    expect(resolutionProblems("tts", map, ctx)).toEqual([
      '"GPT-Live-1"[0] openai v1.realtime.clientSecrets is not a tts endpoint',
      '"Grok Voice 3.0"[0] xai v1.realtime.clientSecrets is not a tts endpoint',
    ]);
  });

  it("resolves WebSocket-only WS rows and shared POST+WS dotPaths", () => {
    const wsUrl = "wss://api.x.ai/v1/stt";
    const postUrl = "https://api.x.ai/v1/stt";
    const wsRow = {
      provider: "xai",
      dotPath: "v1.stt",
      method: "WS",
      fullUrl: wsUrl,
      docsUrl: "https://docs.x.ai/stt",
    };
    const postRow = {
      provider: "xai",
      dotPath: "v1.stt",
      method: "POST",
      fullUrl: postUrl,
      docsUrl: "https://docs.x.ai/stt",
    };
    const wsEntry = {
      provider: "xai",
      dotPath: "v1.stt",
      modelId: "grok-voice-transcribe-2.0",
      transport: "websocket",
      note: "Streams audio over WebSocket.",
    };
    const makeCtx = (
      docsRows: Array<typeof wsRow>,
      allowedUrls: ReadonlySet<string>
    ) => ({
      docsRows,
      registryHas: () => true,
      sourceHasUrl: (provider: string, url: string) =>
        provider === "xai" && allowedUrls.has(url),
    });

    // transport: "websocket" with only a WS wss:// row present in source -> ok
    expect(
      resolutionProblems(
        "stt-streaming",
        { StreamModel: [wsEntry] },
        makeCtx([wsRow], new Set([wsUrl]))
      )
    ).toEqual([]);

    // Same WS-only row without transport, or with "http", expects POST and finds 0
    for (const transport of [undefined, "http"] as const) {
      const entry =
        transport === undefined
          ? { provider: "xai", dotPath: "v1.stt", modelId: "m" }
          : { provider: "xai", dotPath: "v1.stt", modelId: "m", transport };
      expect(
        resolutionProblems(
          "stt-streaming",
          { HttpModel: [entry] },
          makeCtx([wsRow], new Set([wsUrl]))
        )
      ).toEqual([
        '"HttpModel"[0] xai v1.stt expected one POST endpoint-docs row for v1.stt, found 0',
      ]);
    }

    // POST + WS at one dotPath: websocket checks wss://, http checks https://
    expect(
      resolutionProblems(
        "stt-streaming",
        { StreamModel: [wsEntry] },
        makeCtx([postRow, wsRow], new Set([wsUrl]))
      )
    ).toEqual([]);
    expect(
      resolutionProblems(
        "stt",
        {
          BatchModel: [
            {
              provider: "xai",
              dotPath: "v1.stt",
              modelId: "m",
              transport: "http",
            },
          ],
        },
        makeCtx([postRow, wsRow], new Set([postUrl]))
      )
    ).toEqual([]);

    // WS row with an https:// URL is rejected
    expect(
      resolutionProblems(
        "stt-streaming",
        { StreamModel: [wsEntry] },
        makeCtx([{ ...wsRow, fullUrl: postUrl }], new Set([postUrl]))
      )
    ).toEqual([
      `"StreamModel"[0] xai v1.stt WS row URL ${postUrl} must start with wss://`,
    ]);

    // Two WS rows at one dotPath report "expected one POST or WS ... found 2"
    expect(
      resolutionProblems(
        "stt-streaming",
        { StreamModel: [wsEntry] },
        makeCtx([wsRow, wsRow], new Set([wsUrl]))
      )
    ).toEqual([
      '"StreamModel"[0] xai v1.stt expected one POST or WS endpoint-docs row for v1.stt, found 2',
    ]);
  });

  it("recognizes the audio and music leaves by path or URL", () => {
    const rows = loadEndpointDocRows();
    const carries = (type: string, provider: string, dotPath: string) => {
      const row = rows.find(
        (item) =>
          item.provider === provider &&
          item.dotPath === dotPath &&
          item.method === "POST"
      );
      expect(row, `${provider} ${dotPath}`).toBeDefined();
      return (
        textCarriesTypeKeyword(type, dotPath) ||
        textCarriesTypeKeyword(type, row?.fullUrl ?? "")
      );
    };
    const cases: Array<[string, string, string, boolean]> = [
      ["stt", "openai", "v1.audio.transcriptions", true],
      ["stt", "xai", "v1.stt", true],
      ["stt", "elevenlabs", "v1.speechToText", true],
      ["stt", "openai", "v1.audio.speech", false],
      ["stt-streaming", "openai", "v1.realtime.clientSecrets", true],
      ["stt-streaming", "fal", "falAi.elevenlabs.speechToText.scribeV2", true],
      ["tts", "openai", "v1.audio.speech", true],
      ["tts", "elevenlabs", "v1.textToSpeech", true],
      ["tts", "xai", "v1.tts", true],
      ["tts", "fal", "google.gemini3p8FlashTts", true],
      ["tts", "wavespeed", "api.v3.google.gemini3p8Flash.textToSpeech", true],
      ["tts", "openai", "v1.audio.transcriptions", false],
      ["tts-clone", "xai", "v1.customVoices", true],
      ["tts-clone", "fal", "heygen.heygenVoice", true],
      ["tts-clone", "wavespeed", "api.v3.heygen.voice", true],
      ["tts-clone", "wavespeed", "api.v3.heygen.voice.turbo", true],
      ["tts-clone", "elevenlabs", "v1.music", false],
      ["s2s", "elevenlabs", "v1.speechToSpeech", true],
      ["s2s", "xai", "v1.realtime.clientSecrets", true],
      ["s2s", "elevenlabs", "v1.textToSpeech", false],
      ["music-vocal", "elevenlabs", "v1.music", true],
      ["music-vocal", "fal", "google.lyria3p5", true],
      ["music-vocal", "fal", "falAi.lyria3.pro", true],
      ["music-vocal", "fal", "mureka.api.generate.song", true],
      ["music-vocal", "fal", "mureka.v9p6.generate.song", true],
      ["music-vocal", "elevenlabs", "v1.soundGeneration", false],
      ["music-instrumental", "fal", "mureka.v9p6.generate.instrumental", true],
      ["music-instrumental", "fal", "falAi.lyria3.pro", true],
      ["music-instrumental", "fal", "google.lyria4", true],
      ["music-instrumental", "fal", "falAi.minimaxMusic.v2p5", true],
      ["music-vocal", "wavespeed", "api.v3.aceMusic.aceMusicV1", true],
      [
        "music-vocal",
        "wavespeed",
        "api.v3.murekaAi.murekaV9p6.generateSong",
        true,
      ],
      ["music-vocal", "wavespeed", "api.v3.google.lyria3Pro.music", true],
      [
        "music-instrumental",
        "wavespeed",
        "api.v3.google.lyria3Pro.music",
        true,
      ],
      ["music-vocal", "wavespeed", "api.v3.google.lyria3p5.music", true],
      ["music-instrumental", "wavespeed", "api.v3.google.lyria3p5.music", true],
      ["music-instrumental", "wavespeed", "api.v3.google.lyria4.music", true],
      ["music-vocal", "wavespeed", "api.v3.elevenlabs.musicV2", true],
      ["music-instrumental", "wavespeed", "api.v3.elevenlabs.musicV2", true],
      ["music-instrumental", "fal", "elevenlabs.music.v2p5", true],
      ["music-instrumental", "kie", "api.v1.generate.addInstrumental", true],
      ["music-instrumental", "openai", "v1.audio.speech", false],
    ];
    for (const [type, provider, dotPath, expected] of cases) {
      expect(carries(type, provider, dotPath), `${type} ${dotPath}`).toBe(
        expected
      );
    }
  });

  it("renders WER and index boards with their own score column", async () => {
    const root = scratchFrontier({
      stt: {
        snapshot: {
          leaderboardId: "AA-WER v2.2",
          sourceUrl:
            "https://artificialanalysis.ai/speech-to-text/non-streaming",
          capturedOn: "2026-12-11",
          methodology: "Word error rate across three datasets.",
          entries: [
            {
              rank: 1,
              model: "Fun-Realtime-ASR-preview",
              creator: "Alibaba",
              score: 1.73,
            },
            { rank: 2, model: "Scribe v2", creator: "ElevenLabs", score: 2.2 },
          ],
        },
        endpointMap: {
          "Fun-Realtime-ASR-preview": [],
          "Scribe v2": [
            {
              provider: "elevenlabs",
              dotPath: "v1.speechToText",
              modelId: "scribe_v2",
            },
          ],
        },
      },
      s2s: {
        snapshot: {
          leaderboardId: "AA-Speech-to-Speech Index v2",
          sourceUrl: "https://artificialanalysis.ai/speech-to-speech",
          capturedOn: "2026-12-11",
          methodology:
            "Composite of reasoning, agentic, arena and task scores.",
          entries: [
            { rank: 1, model: "GPT-Live-1", creator: "OpenAI", score: 83.3 },
            { rank: 2, model: "Gemini 3.8 Live", creator: "Google", score: 76 },
          ],
        },
        endpointMap: {
          "GPT-Live-1": [
            {
              provider: "openai",
              dotPath: "v1.realtime.clientSecrets",
              modelId: "gpt-realtime-2.1",
              transport: "websocket",
              note: REALTIME_NOTE,
            },
          ],
          "Gemini 3.8 Live": [],
        },
      },
    });
    try {
      expect(structuralProblems(root)).toEqual([]);
      const model = loadFrontierModel(root);
      expect(model.frontier.stt.metric).toEqual(FRONTIER_METRICS.wer);
      expect(model.frontier.stt.entries[0]).toEqual({
        rank: 1,
        model: "Fun-Realtime-ASR-preview",
        creator: "Alibaba",
        score: 1.73,
        endpoints: [],
      });
      expect(model.frontier.s2s.entries[0]).not.toHaveProperty("elo");

      const module = await renderFrontierModule(root);
      expect(module).toContain('key: "wer"');
      expect(module).toMatch(
        /model: "Scribe v2",\n\s+creator: "ElevenLabs",\n\s+score: 2.2,\n\s+endpoints:/
      );

      const doc = await renderFrontierDocument(root);
      const stt = doc.slice(
        doc.indexOf("## speech-to-text (`stt`)"),
        doc.indexOf("## speech-to-text-streaming")
      );
      expect(stt).toMatch(
        /\| Rank \| Model +\| Creator +\| WER \(%\) \| Price +\| apicity endpoints +\|/
      );
      expect(stt).toMatch(
        /\| 1 +\| Fun-Realtime-ASR-preview \| Alibaba +\| 1\.73% +\| - +\| not yet in apicity +\|/
      );
      expect(stt).toMatch(
        /\| 2 +\| Scribe v2 +\| ElevenLabs \| 2\.20% +\| 0\.0000555556-0\.0000694444 USD\/s \| \[elevenlabs `scribe_v2`\]/
      );
      const s2s = doc.slice(
        doc.indexOf("## speech-to-speech (`s2s`)"),
        doc.indexOf("## music-generation-vocal")
      );
      expect(s2s).toMatch(
        /\| Rank \| Model +\| Creator \| Index \| Price \| apicity endpoints +\|/
      );
      expect(s2s).toMatch(
        /\| 1 +\| GPT-Live-1 +\| OpenAI +\| 83\.3 +\| - +\| \[openai `gpt-realtime-2\.1`\]\(\.\.\/packages\/provider\/openai\/README\.md\) \(WebSocket\) \|/
      );
      expect(s2s).toMatch(/\| 2 +\| Gemini 3\.8 Live \| Google +\| 76\.0 +\|/);
      expect(s2s.replace(/\s+/g, " ")).toContain(
        `GPT-Live-1: ${REALTIME_NOTE}`
      );

      // A WER board's leaderboard.json may not carry an elo.
      writeFileSync(
        path.join(root, "scripts/frontier/stt/leaderboard.json"),
        JSON.stringify({
          leaderboardId: "AA-WER v2.2",
          sourceUrl:
            "https://artificialanalysis.ai/speech-to-text/non-streaming",
          capturedOn: "2026-12-11",
          methodology: "Word error rate.",
          entries: [
            { rank: 1, model: "Scribe v2", creator: "ElevenLabs", elo: 1100 },
          ],
        })
      );
      expect(structuralProblems(root)).toContain(
        "stt: snapshot.entries[0].score must be a number from 0 to 100"
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe("frontier prices", () => {
  it("requires pricingKey on a dedicated leaf", () => {
    const snapshot = { entries: [{ model: "Demo" }] };
    expect(
      endpointMapProblems(snapshot, {
        Demo: [{ provider: "fal", dotPath: "minimax.h3.imageToVideo" }],
      }).some((problem) => problem.includes("pricingKey"))
    ).toBe(true);
    expect(
      endpointMapProblems(snapshot, {
        Demo: [
          {
            provider: "fal",
            dotPath: "minimax.h3.imageToVideo",
            pricingKey: "unpriced",
          },
        ],
      })
    ).toEqual([]);
  });

  it("renders the design examples and the token and unpriced cases", () => {
    expect(formatFrontierPrice(null)).toBe("-");
    expect(formatFrontierPrice({ unit: "dynamic" })).toBe("dynamic");
    expect(
      formatFrontierPrice({
        unit: "seconds",
        min: 0.04,
        max: 0.16,
        asOf: "2026-01-01",
        url: "https://example.invalid",
      })
    ).toBe("0.04-0.16 USD/s");
    expect(
      formatFrontierPrice({
        unit: "images",
        min: 0.08,
        max: 0.08,
        asOf: "2026-01-01",
        url: "https://example.invalid",
      })
    ).toBe("0.08 USD/image");
    expect(
      frontierPrice({
        provider: "xai",
        dotPath: "v1.images.generations",
        modelId: "grok-imagine-image-2.0",
      })
    ).toMatchObject({ unit: "generations" });
    expect(
      frontierPrice({
        provider: "xai",
        dotPath: "v1.chat.completions",
        modelId: "grok-4",
      })
    ).toBeNull();
    expect(
      frontierPrice({
        provider: "fal",
        dotPath: "example.leaf",
        pricingKey: "unpriced",
      })
    ).toBeNull();
    expect(() =>
      frontierPrice({
        provider: "kie",
        dotPath: "api.v1.jobs.createTask",
        modelId: "not-a-model",
      })
    ).toThrow(/unpriced/);
  });

  it("ranges audio per-unit rates and leaves token-priced models null", () => {
    const characters = frontierPrice({
      provider: "elevenlabs",
      dotPath: "v1.textToSpeech",
      modelId: "eleven_v4",
    });
    expect(characters).toMatchObject({ unit: "characters" });
    expect(formatFrontierPrice(characters)).toMatch(/^[\d.-]+ USD\/character$/);
    const turboCharacters = frontierPrice({
      provider: "elevenlabs",
      dotPath: "v1.textToSpeech",
      modelId: "eleven_v4_turbo",
    });
    expect(turboCharacters).toMatchObject({
      unit: "characters",
      min: 0.00004,
      max: 0.00004,
    });
    expect(formatFrontierPrice(turboCharacters)).toBe("0.00004 USD/character");
    const fishBytes = frontierPrice({
      provider: "machgen",
      dotPath: "api.v0.generate",
      modelId: "Fish-S3-Pro",
    });
    expect(fishBytes).toMatchObject({
      unit: "bytes",
      min: 0.000015,
      max: 0.000015,
    });
    expect(formatFrontierPrice(fishBytes)).toBe("0.000015 USD/byte");
    const dramaBytes = frontierPrice({
      provider: "machgen",
      dotPath: "api.v0.generate",
      modelId: "Fish-Drama-3",
    });
    expect(dramaBytes).toMatchObject({
      unit: "bytes",
      min: 0.00005,
      max: 0.00005,
    });
    expect(formatFrontierPrice(dramaBytes)).toBe("0.00005 USD/byte");
    const seconds = frontierPrice({
      provider: "elevenlabs",
      dotPath: "v1.speechToText",
      modelId: "scribe_v2",
    });
    expect(seconds).toMatchObject({ unit: "seconds" });
    expect(formatFrontierPrice(seconds)).toMatch(/^[\d.-]+ USD\/s$/);
    const generations = frontierPrice({
      provider: "fal",
      dotPath: "google.lyria3p5",
      pricingKey: "google/lyria-3.5",
    });
    expect(formatFrontierPrice(generations)).toMatch(
      /^[\d.-]+ USD\/generation$/
    );
    const rate = { asOf: "2026-01-01", url: "https://example.invalid" };
    expect(
      formatFrontierPrice({ unit: "songs", min: 0.5, max: 0.5, ...rate })
    ).toBe("0.5 USD/song");
    expect(
      formatFrontierPrice({ unit: "requests", min: 0.01, max: 0.02, ...rate })
    ).toBe("0.01-0.02 USD/request");
    // Token rule: realtime speech and token-billed TTS have no unit range.
    expect(
      frontierPrice({
        provider: "openai",
        dotPath: "v1.realtime.clientSecrets",
        modelId: "gpt-realtime-2.1",
      })
    ).toBeNull();
    expect(
      frontierPrice({
        provider: "kie",
        dotPath: "api.v1.jobs.createTask",
        modelId: "google/gemini-3-8-flash-tts",
      })
    ).toBeNull();
  });
});
