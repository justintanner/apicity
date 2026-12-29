import {
  MediaGenerationRequest,
  TaskResponse,
  KieOptions,
  KieProvider,
  KieError,
  KieCreditsResponse,
  KieAnthropicModelsRequest,
  KieAnthropicModelsResponse,
  KieModelsRequest,
  KieModelsResponse,
  KieModelSchemaResponse,
  KieModelPriceResponse,
  KieModelSuccessRateResponse,
  KieApiEnvelope,
  DownloadUrlRequest,
  DownloadUrlResponse,
  KieOpenAiModelsResponse,
  Gpt4oImageDownloadUrlRequest,
  Gpt4oImageDownloadUrlResponse,
  UploadMediaRequest,
  UploadMediaResponse,
  FileUrlUploadRequest,
  FileBase64UploadRequest,
  KieTaskInfo,
  KieXaiModelsResponse,
  Gpt4oImageRecordInfo,
  GeminiOmniAudioCreateRequest,
  GeminiOmniAudioCreateResponse,
  GeminiOmniCharacterCreateRequest,
  GeminiOmniCharacterCreateResponse,
  FluxKontextGenerateRequest,
  Gpt4oImageGenerateRequest,
  RunwayGenerateRequest,
  RunwayExtendRequest,
  RunwayRecordDetail,
} from "./types";
import type { z } from "zod";
import type { FluxKontextRecordInfoResponse, KieMediaModel } from "./zod";
import {
  CreateTaskRequestSchema,
  DownloadUrlRequestSchema,
  Gpt4oImageDownloadUrlRequestSchema,
  UploadMediaRequestSchema,
  FileUrlUploadRequestSchema,
  FileBase64UploadRequestSchema,
  GeminiOmniVideoRequestSchema,
  GoogleGeminiOmniFlash11RequestSchema,
  GoogleGeminiOmniFlash12RequestSchema,
  GoogleGeminiOmniFlash12ExtendRequestSchema,
  GeminiOmniAudioCreateRequestSchema,
  GeminiOmniCharacterCreateRequestSchema,
  GeminiOmniCharacterCreateResponseSchema,
  FluxKontextGenerateRequestSchema,
  Gpt4oImageGenerateRequestSchema,
  RunwayGenerateRequestSchema,
  RunwayExtendRequestSchema,
  RunwayRecordDetailResponseSchema,
  FluxKontextRecordInfoRequestSchema,
  FluxKontextRecordInfoResponseSchema,
  GrokImageToVideoRequestSchema,
  RecordInfoRequestSchema,
  KieAnthropicModelsRequestSchema,
  KieModelsRequestSchema,
  KieModelIdRequestSchema,
  Gpt4oImageRecordInfoResponseSchema,
  Seedance2MiniRecordInfoResponseSchema,
  Seedance2MiniRequestSchema,
  Seedance2FastRequestSchema,
  Seedance2RequestSchema,
  Seedance25RequestSchema,
  Seedance25DraftRequestSchema,
  Seedance25FlashRequestSchema,
  Seedance26RequestSchema,
  Seedance26FlashRequestSchema,
  BytedanceSeedreamRequestSchema,
  BytedanceSeedreamV4EditRequestSchema,
  BytedanceSeedreamV4TextToImageRequestSchema,
  BytedanceV1LiteImageToVideoRequestSchema,
  BytedanceV1LiteTextToVideoRequestSchema,
  BytedanceV1ProFastImageToVideoRequestSchema,
  BytedanceV1ProImageToVideoRequestSchema,
  BytedanceV1ProTextToVideoRequestSchema,
  BytedanceSeedAudio15TextToAudioRequestSchema,
  PixverseV6TextToVideoRequestSchema,
  PixverseV6ImageToVideoRequestSchema,
  PixverseV6TransitionRequestSchema,
  PixverseV6ExtendRequestSchema,
  PixverseV6ReferenceToVideoRequestSchema,
  PixverseV6MaxTextToVideoRequestSchema,
  PixverseV6MaxImageToVideoRequestSchema,
  PixverseV7TextToVideoRequestSchema,
  PixverseV7ImageToVideoRequestSchema,
  PixverseV7ReferenceToVideoRequestSchema,
  MiniMaxH3TextToVideoRequestSchema,
  MiniMaxH3ImageToVideoRequestSchema,
  MiniMaxH3ReferenceToVideoRequestSchema,
  MiniMaxH3TextToImageRequestSchema,
  MiniMaxH3ImageEditRequestSchema,
  GoogleGemini25ProTtsRequestSchema,
  GoogleGemini31FlashTtsRequestSchema,
  GoogleGemini38FlashTtsRequestSchema,
  GoogleGemini38FlashLiteTtsRequestSchema,
  GoogleImagen4RequestSchema,
  GoogleImagen4FastRequestSchema,
  GoogleImagen4UltraRequestSchema,
  GoogleNanoBananaRequestSchema,
  GoogleNanoBananaEditRequestSchema,
  TopazImageUpscaleRequestSchema,
  TopazVideoUpscaleRequestSchema,
  KieImageUpscaleRequestSchema,
  KieVideoUpscaleRequestSchema,
  InfinitalkFromAudioRequestSchema,
  ZImageRequestSchema,
  Flux3KleinTextToImageRequestSchema,
  Flux3KleinEditImageRequestSchema,
  Flux2ProTextToImageRequestSchema,
  Flux2FlexTextToImageRequestSchema,
  Flux2ProImageToImageRequestSchema,
  Flux2FlexImageToImageRequestSchema,
  Hailuo02TextToVideoProRequestSchema,
  Hailuo02TextToVideoStandardRequestSchema,
  Hailuo02ImageToVideoProRequestSchema,
  Hailuo02ImageToVideoStandardRequestSchema,
  Hailuo23ImageToVideoProRequestSchema,
  Hailuo23ImageToVideoStandardRequestSchema,
  Omnihuman15HumanIdentificationRequestSchema,
  Omnihuman15SubjectDetectionRequestSchema,
  IdeogramV3TextToImageRequestSchema,
  IdeogramV3EditRequestSchema,
  IdeogramV3RemixRequestSchema,
  IdeogramCharacterRequestSchema,
  IdeogramCharacterEditRequestSchema,
  IdeogramCharacterRemixRequestSchema,
  Wan30VideoRequestSchema,
  Wan30VideoPrimeRequestSchema,
  Wan27ImageToVideoRequestSchema,
  Wan27TextToVideoRequestSchema,
  Wan27RefToVideoRequestSchema,
  Wan27VideoEditRequestSchema,
  Wan27ImageRequestSchema,
  Wan27ImageProRequestSchema,
  Wan22A14bImageToVideoTurboRequestSchema,
  Wan22A14bSpeechToVideoTurboRequestSchema,
  Wan22A14bTextToVideoTurboRequestSchema,
  Wan22AnimateMoveRequestSchema,
  Wan22AnimateReplaceRequestSchema,
  Wan25ImageToVideoRequestSchema,
  Wan25TextToVideoRequestSchema,
  Wan26FlashImageToVideoRequestSchema,
  Wan26FlashVideoToVideoRequestSchema,
  Wan26ImageToVideoRequestSchema,
  Wan26TextToVideoRequestSchema,
  Wan26VideoToVideoRequestSchema,
  GrokTextToImageRequestSchema,
  GrokImageToImageRequestSchema,
  GrokTextToVideoRequestSchema,
  GrokVideo15PreviewRequestSchema,
  GrokVideoExtendRequestSchema,
  GrokVideoUpscaleRequestSchema,
  GrokImagineImage2TextToImageRequestSchema,
  GrokImagineImage2SegmentMapRequestSchema,
  GrokImagineImage2ImageEditRequestSchema,
  GrokImagineImage2SegmentEditRequestSchema,
  KlingVideoRequestSchema,
  KlingMotionControlRequestSchema,
  KlingV3TurboImageToVideoRequestSchema,
  KlingV3TurboTextToVideoRequestSchema,
  Kling26TextToVideoRequestSchema,
  Kling26ImageToVideoRequestSchema,
  Kling26MotionControlRequestSchema,
  KlingAiAvatarProRequestSchema,
  KlingAiAvatarStandardRequestSchema,
  KlingV21MasterImageToVideoRequestSchema,
  KlingV21MasterTextToVideoRequestSchema,
  KlingV21ProRequestSchema,
  KlingV21StandardRequestSchema,
  KlingV25TurboImageToVideoProRequestSchema,
  KlingV25TurboTextToVideoProRequestSchema,
  KlingOmniTextToVideoRequestSchema,
  KlingOmniImageToVideoRequestSchema,
  KlingOmniReferenceToVideoRequestSchema,
  KlingOmniTransformationRequestSchema,
  Kling40ReferenceToVideoRequestSchema,
  Kling40KeyframeToVideoRequestSchema,
  Kling40FlashKeyframeToVideoRequestSchema,
  Kling40FlashReferenceToVideoRequestSchema,
  Kling45PreviewTextToVideoRequestSchema,
  Kling45PreviewImageToVideoRequestSchema,
  Kling45PreviewReferenceToVideoRequestSchema,
  Kling40ImageRequestSchema,
  Kling40LongImageRequestSchema,
  NanoBananaProRequestSchema,
  NanoBanana2RequestSchema,
  NanoBanana21RequestSchema,
  NanoBanana3RequestSchema,
  NanoBanana3LayerDecompositionRequestSchema,
  NanoBanana3UpscaleRequestSchema,
  NanoBanana3SegmentRequestSchema,
  ViduQ4ImageToVideoRequestSchema,
  ViduQ4ReferenceToVideoRequestSchema,
  Ltx25FastTextToVideoRequestSchema,
  Ltx25FastImageToVideoRequestSchema,
  Ltx25FastAudioToVideoRequestSchema,
  Ltx25ProTextToVideoRequestSchema,
  Ltx25ProImageToVideoRequestSchema,
  HappyWanVideoRequestSchema,
  HappyWanVideoPrimeRequestSchema,
  MuseImage20RequestSchema,
  MuseVideo20RequestSchema,
  Magi2ImageToVideoRequestSchema,
  Magi2ReferenceToVideoRequestSchema,
  LongcatAvatar16RequestSchema,
  NvidiaNemotron35TranscribeRequestSchema,
  NanoBanana2LiteRequestSchema,
  GptImageToImageRequestSchema,
  GptImage15TextToImageRequestSchema,
  GptImage2ImageToImageRequestSchema,
  GptImage2TextToImageRequestSchema,
  GptImage25FlareImageToImageRequestSchema,
  GptImage25FlareTextToImageRequestSchema,
  GptImage25SunburstImageToImageRequestSchema,
  GptImage25SunburstTextToImageRequestSchema,
  GptImage26SunburstTextToImageRequestSchema,
  GptImage26SunburstImageToImageRequestSchema,
  GptImage26FlareTextToImageRequestSchema,
  GptImage26FlareImageToImageRequestSchema,
  GptImage26EconomyTextToImageRequestSchema,
  GptImage26EconomyImageToImageRequestSchema,
  Seedream45EditRequestSchema,
  Seedream45TextToImageRequestSchema,
  SeedreamImageToImageRequestSchema,
  SeedreamTextToImageRequestSchema,
  SeedreamProImageToImageRequestSchema,
  SeedreamProTextToImageRequestSchema,
  SeedreamFlashTextToImageRequestSchema,
  SeedreamFlashImageToImageRequestSchema,
  SeedreamProLayerDecompositionRequestSchema,
  SeedreamFlashLayerDecompositionRequestSchema,
  Seedream55ImageToImageRequestSchema,
  Seedream55TextToImageRequestSchema,
  Seedream55LayerDecompositionRequestSchema,
  Qwen2TextToImageRequestSchema,
  Qwen2ImageEditRequestSchema,
  Qwen21TextToImageRequestSchema,
  Qwen21ImageToImageRequestSchema,
  Qwen3TextToImageRequestSchema,
  Qwen3ImageToImageRequestSchema,
  Qwen3ProTextToImageRequestSchema,
  Qwen3ProImageToImageRequestSchema,
  QwenTextToImageRequestSchema,
  QwenImageEditRequestSchema,
  QwenImageToImageRequestSchema,
  HappyHorseTextToVideoRequestSchema,
  HappyHorseImageToVideoRequestSchema,
  HappyHorseReferenceToVideoRequestSchema,
  HappyHorseVideoEditRequestSchema,
  HappyHorse11TextToVideoRequestSchema,
  HappyHorse11ImageToVideoRequestSchema,
  HappyHorse11ReferenceToVideoRequestSchema,
  ElevenLabsAudioIsolationRequestSchema,
  ElevenLabsTextToDialogueV3RequestSchema,
  ElevenLabsTextToSpeechMultilingualV2RequestSchema,
  ElevenLabsTextToSpeechTurbo25RequestSchema,
  ElevenLabsTextToSpeechV4RequestSchema,
  ElevenLabsTextToSpeechV4TurboRequestSchema,
  ElevenLabsSoundEffectV2RequestSchema,
  SunoMusicGenerateRequestSchema,
  SunoSpeechRequestSchema,
  Omnihuman15RequestSchema,
  Omnihuman20RequestSchema,
  VolcengineVideoToVideoLipSyncRequestSchema,
  RecraftCrispUpscaleRequestSchema,
  RecraftRemoveBackgroundRequestSchema,
} from "./zod";
import { modelInputSchemas } from "./model-schemas";
import { createVeoProvider } from "./veo";
import { createSunoProvider } from "./suno";
import { createChatProvider } from "./chat";
import { createClaudeProvider } from "./claude";
import { createAnthropicProvider } from "./anthropic";
import { createGeminiProvider } from "./gemini";
import { createResponsesProvider } from "./responses";
import { createGemini31ProProvider } from "./gemini-31-pro";
import { createGpt52Provider } from "./gpt-52";
import { createGemini36FlashOpenaiProvider } from "./gemini-36-flash-openai";
import { createGemini37FlashOpenaiProvider } from "./gemini-37-flash-openai";
import { createGemini38FlashOpenaiProvider } from "./gemini-38-flash-openai";
import { createGemini4ArgonOpenaiProvider } from "./gemini-4-argon-openai";
import { createGemini4NeonOpenaiProvider } from "./gemini-4-neon-openai";
import { createGemini3ProProvider } from "./gemini-3-pro";
import { attachExamples } from "./example";
import { createReplayStore } from "./paygate";
import { withPaidGate } from "./with-paid-gate";
import { createKieTransport, kieRequest } from "./request";

const MIME_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
  bmp: "image/bmp",
  svg: "image/svg+xml",
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
  avi: "video/x-msvideo",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  ogg: "audio/ogg",
  flac: "audio/flac",
  aac: "audio/aac",
  m4a: "audio/mp4",
};

// Models whose createTask payload is validated before the request leaves the
// process. Each entry is a model id and the schema that rejects a malformed
// payload for it. Every KIE_MEDIA_MODELS id carries an entry here — not most
// of them, not the ones that happened to get recorded — and the table's
// `satisfies Record<KieMediaModel, z.ZodType>` clause enforces that membership
// rule. Tsc names every missing id up to five; at six or more it names the
// first four and reports the remainder as `and N more.`
//
// The key is KieMediaModel, not string, so a mistyped id fails at the table
// with TS2353 rather than becoming an unreachable guard. Duplicate keys fail
// at the repeated entry with TS1117.
//
// If a future model genuinely cannot be guarded, reintroduce an exemption
// table and its reason map together in one visible, reviewable diff; an empty
// exemption table would silently pre-authorize bypasses.
//
// `as const` keeps readonly, per-key concrete schema types; `satisfies` checks
// the total mapping without erasing those value types to `z.ZodType`.
// validateCreateTaskRequest uses an own-property lookup so an untyped or
// generated caller's non-catalogue id still falls through unvalidated.
export const CREATE_TASK_GUARDS = {
  "kling-3.0/video": KlingVideoRequestSchema,
  "kling-3.0/motion-control": KlingMotionControlRequestSchema,
  "kling/v3-turbo-image-to-video": KlingV3TurboImageToVideoRequestSchema,
  "kling/v3-turbo-text-to-video": KlingV3TurboTextToVideoRequestSchema,
  "kling-2.6/image-to-video": Kling26ImageToVideoRequestSchema,
  "kling-2.6/motion-control": Kling26MotionControlRequestSchema,
  "kling-2.6/text-to-video": Kling26TextToVideoRequestSchema,
  "kling/ai-avatar-pro": KlingAiAvatarProRequestSchema,
  "kling/ai-avatar-standard": KlingAiAvatarStandardRequestSchema,
  "kling/v2-1-master-image-to-video": KlingV21MasterImageToVideoRequestSchema,
  "kling/v2-1-master-text-to-video": KlingV21MasterTextToVideoRequestSchema,
  "kling/v2-1-pro": KlingV21ProRequestSchema,
  "kling/v2-1-standard": KlingV21StandardRequestSchema,
  "kling/v2-5-turbo-image-to-video-pro":
    KlingV25TurboImageToVideoProRequestSchema,
  "kling/v2-5-turbo-text-to-video-pro":
    KlingV25TurboTextToVideoProRequestSchema,
  "kling-3.0-omni/text-to-video": KlingOmniTextToVideoRequestSchema,
  "kling-3.0-omni/image-to-video": KlingOmniImageToVideoRequestSchema,
  "kling-3.0-omni/reference-to-video": KlingOmniReferenceToVideoRequestSchema,
  "kling-3.0-omni/transformation": KlingOmniTransformationRequestSchema,
  "kling-4.0/reference-to-video": Kling40ReferenceToVideoRequestSchema,
  "kling-4.0/keyframe-to-video": Kling40KeyframeToVideoRequestSchema,
  "kling-4.0/flash-keyframe-to-video": Kling40FlashKeyframeToVideoRequestSchema,
  "kling-4.0/flash-reference-to-video":
    Kling40FlashReferenceToVideoRequestSchema,
  "kling-4.5-preview/text-to-video": Kling45PreviewTextToVideoRequestSchema,
  "kling-4.5-preview/image-to-video": Kling45PreviewImageToVideoRequestSchema,
  "kling-4.5-preview/reference-to-video":
    Kling45PreviewReferenceToVideoRequestSchema,
  "kling-4-0/image": Kling40ImageRequestSchema,
  "kling-4-0/long-image": Kling40LongImageRequestSchema,
  "grok-imagine/text-to-image": GrokTextToImageRequestSchema,
  "grok-imagine/image-to-image": GrokImageToImageRequestSchema,
  "grok-imagine/text-to-video": GrokTextToVideoRequestSchema,
  "grok-imagine/image-to-video": GrokImageToVideoRequestSchema,
  "grok-imagine-video-1-5-preview": GrokVideo15PreviewRequestSchema,
  "nano-banana-pro": NanoBananaProRequestSchema,
  "nano-banana-2": NanoBanana2RequestSchema,
  "nano-banana-2-1": NanoBanana21RequestSchema,
  "nano-banana-3": NanoBanana3RequestSchema,
  "nano-banana-3-layer-decomposition":
    NanoBanana3LayerDecompositionRequestSchema,
  "nano-banana-3-upscale": NanoBanana3UpscaleRequestSchema,
  "nano-banana-3-segment": NanoBanana3SegmentRequestSchema,
  "nano-banana-2-lite": NanoBanana2LiteRequestSchema,
  "gpt-image/1.5-image-to-image": GptImageToImageRequestSchema,
  "gpt-image/1.5-text-to-image": GptImage15TextToImageRequestSchema,
  "gpt-image-2-image-to-image": GptImage2ImageToImageRequestSchema,
  "gpt-image-2-text-to-image": GptImage2TextToImageRequestSchema,
  "gpt-image-2-5-flare-image-to-image":
    GptImage25FlareImageToImageRequestSchema,
  "gpt-image-2-5-flare-text-to-image": GptImage25FlareTextToImageRequestSchema,
  "gpt-image-2-5-sunburst-image-to-image":
    GptImage25SunburstImageToImageRequestSchema,
  "gpt-image-2-5-sunburst-text-to-image":
    GptImage25SunburstTextToImageRequestSchema,
  "gpt-image-2-6/sunburst-text-to-image":
    GptImage26SunburstTextToImageRequestSchema,
  "gpt-image-2-6/sunburst-image-to-image":
    GptImage26SunburstImageToImageRequestSchema,
  "gpt-image-2-6/flare-text-to-image": GptImage26FlareTextToImageRequestSchema,
  "gpt-image-2-6/flare-image-to-image":
    GptImage26FlareImageToImageRequestSchema,
  "gpt-image-2-6/economy-text-to-image":
    GptImage26EconomyTextToImageRequestSchema,
  "gpt-image-2-6/economy-image-to-image":
    GptImage26EconomyImageToImageRequestSchema,
  "seedream/5-lite-image-to-image": SeedreamImageToImageRequestSchema,
  "seedream/5-lite-text-to-image": SeedreamTextToImageRequestSchema,
  "seedream/5-pro-image-to-image": SeedreamProImageToImageRequestSchema,
  "seedream/5-pro-text-to-image": SeedreamProTextToImageRequestSchema,
  "seedream/5-flash-text-to-image": SeedreamFlashTextToImageRequestSchema,
  "seedream/5-flash-image-to-image": SeedreamFlashImageToImageRequestSchema,
  "seedream/5-pro-layer-decomposition":
    SeedreamProLayerDecompositionRequestSchema,
  "seedream/5-flash-layer-decomposition":
    SeedreamFlashLayerDecompositionRequestSchema,
  "seedream/5-5-image-to-image": Seedream55ImageToImageRequestSchema,
  "seedream/5-5-text-to-image": Seedream55TextToImageRequestSchema,
  "seedream/5-5-layer-decomposition": Seedream55LayerDecompositionRequestSchema,
  "seedream/4.5-text-to-image": Seedream45TextToImageRequestSchema,
  "seedream/4.5-edit": Seedream45EditRequestSchema,
  "grok-imagine/extend": GrokVideoExtendRequestSchema,
  "grok-imagine/upscale": GrokVideoUpscaleRequestSchema,
  "grok-imagine-image-2-0/text-to-image":
    GrokImagineImage2TextToImageRequestSchema,
  "grok-imagine-image-2-0/segment-map":
    GrokImagineImage2SegmentMapRequestSchema,
  "grok-imagine-image-2-0/image-edit": GrokImagineImage2ImageEditRequestSchema,
  "grok-imagine-image-2-0/segment-edit":
    GrokImagineImage2SegmentEditRequestSchema,
  "qwen2/text-to-image": Qwen2TextToImageRequestSchema,
  "qwen2/image-edit": Qwen2ImageEditRequestSchema,
  "qwen2-1/text-to-image": Qwen21TextToImageRequestSchema,
  "qwen2-1/image-to-image": Qwen21ImageToImageRequestSchema,
  "qwen3/text-to-image": Qwen3TextToImageRequestSchema,
  "qwen3/image-to-image": Qwen3ImageToImageRequestSchema,
  "qwen3/pro-text-to-image": Qwen3ProTextToImageRequestSchema,
  "qwen3/pro-image-to-image": Qwen3ProImageToImageRequestSchema,
  "qwen/text-to-image": QwenTextToImageRequestSchema,
  "qwen/image-edit": QwenImageEditRequestSchema,
  "qwen/image-to-image": QwenImageToImageRequestSchema,
  "bytedance/seedance-2-fast": Seedance2FastRequestSchema,
  "bytedance/seedance-2": Seedance2RequestSchema,
  "bytedance/seedance-2-5": Seedance25RequestSchema,
  "bytedance/seedance-2-5-draft": Seedance25DraftRequestSchema,
  "bytedance/seedance-2-5-flash": Seedance25FlashRequestSchema,
  "bytedance/seedance-2-6": Seedance26RequestSchema,
  "bytedance/seedance-2-6-flash": Seedance26FlashRequestSchema,
  "bytedance/seedance-2-mini": Seedance2MiniRequestSchema,
  "bytedance/seedream": BytedanceSeedreamRequestSchema,
  "bytedance/seedream-v4-edit": BytedanceSeedreamV4EditRequestSchema,
  "bytedance/seedream-v4-text-to-image":
    BytedanceSeedreamV4TextToImageRequestSchema,
  "bytedance/v1-lite-image-to-video": BytedanceV1LiteImageToVideoRequestSchema,
  "bytedance/v1-lite-text-to-video": BytedanceV1LiteTextToVideoRequestSchema,
  "bytedance/v1-pro-fast-image-to-video":
    BytedanceV1ProFastImageToVideoRequestSchema,
  "bytedance/v1-pro-image-to-video": BytedanceV1ProImageToVideoRequestSchema,
  "bytedance/v1-pro-text-to-video": BytedanceV1ProTextToVideoRequestSchema,
  "bytedance/seed-audio-1-5-text-to-audio":
    BytedanceSeedAudio15TextToAudioRequestSchema,
  "wan/3-0-video": Wan30VideoRequestSchema,
  "wan/3-0-video-prime": Wan30VideoPrimeRequestSchema,
  "wan/2-7-image-to-video": Wan27ImageToVideoRequestSchema,
  "wan/2-7-text-to-video": Wan27TextToVideoRequestSchema,
  "wan/2-7-r2v": Wan27RefToVideoRequestSchema,
  "wan/2-7-videoedit": Wan27VideoEditRequestSchema,
  "wan/2-7-image": Wan27ImageRequestSchema,
  "wan/2-7-image-pro": Wan27ImageProRequestSchema,
  "wan/2-2-a14b-image-to-video-turbo": Wan22A14bImageToVideoTurboRequestSchema,
  "wan/2-2-a14b-speech-to-video-turbo":
    Wan22A14bSpeechToVideoTurboRequestSchema,
  "wan/2-2-a14b-text-to-video-turbo": Wan22A14bTextToVideoTurboRequestSchema,
  "wan/2-2-animate-move": Wan22AnimateMoveRequestSchema,
  "wan/2-2-animate-replace": Wan22AnimateReplaceRequestSchema,
  "wan/2-5-image-to-video": Wan25ImageToVideoRequestSchema,
  "wan/2-5-text-to-video": Wan25TextToVideoRequestSchema,
  "wan/2-6-flash-image-to-video": Wan26FlashImageToVideoRequestSchema,
  "wan/2-6-flash-video-to-video": Wan26FlashVideoToVideoRequestSchema,
  "wan/2-6-image-to-video": Wan26ImageToVideoRequestSchema,
  "wan/2-6-text-to-video": Wan26TextToVideoRequestSchema,
  "wan/2-6-video-to-video": Wan26VideoToVideoRequestSchema,
  "happyhorse/text-to-video": HappyHorseTextToVideoRequestSchema,
  "happyhorse/image-to-video": HappyHorseImageToVideoRequestSchema,
  "happyhorse/reference-to-video": HappyHorseReferenceToVideoRequestSchema,
  "happyhorse/video-edit": HappyHorseVideoEditRequestSchema,
  "happyhorse-1-1/text-to-video": HappyHorse11TextToVideoRequestSchema,
  "happyhorse-1-1/image-to-video": HappyHorse11ImageToVideoRequestSchema,
  "happyhorse-1-1/reference-to-video":
    HappyHorse11ReferenceToVideoRequestSchema,
  "omnihuman-1-5": Omnihuman15RequestSchema,
  "omnihuman-1-5/human-identification":
    Omnihuman15HumanIdentificationRequestSchema,
  "omnihuman-1-5/subject-detection": Omnihuman15SubjectDetectionRequestSchema,
  "omnihuman-2-0": Omnihuman20RequestSchema,
  "volcengine/video-to-video-lip-sync":
    VolcengineVideoToVideoLipSyncRequestSchema,
  "gemini-omni-video": GeminiOmniVideoRequestSchema,
  "elevenlabs/audio-isolation": ElevenLabsAudioIsolationRequestSchema,
  "elevenlabs/text-to-dialogue-v3": ElevenLabsTextToDialogueV3RequestSchema,
  "elevenlabs/text-to-speech-multilingual-v2":
    ElevenLabsTextToSpeechMultilingualV2RequestSchema,
  "elevenlabs/text-to-speech-turbo-2-5":
    ElevenLabsTextToSpeechTurbo25RequestSchema,
  "elevenlabs/text-to-speech-v4": ElevenLabsTextToSpeechV4RequestSchema,
  "elevenlabs/text-to-speech-v4-turbo":
    ElevenLabsTextToSpeechV4TurboRequestSchema,
  "elevenlabs/sound-effect-v2": ElevenLabsSoundEffectV2RequestSchema,
  "ai-music-api/generate": SunoMusicGenerateRequestSchema,
  "ai-music-api/speech": SunoSpeechRequestSchema,
  "recraft/crisp-upscale": RecraftCrispUpscaleRequestSchema,
  "recraft/remove-background": RecraftRemoveBackgroundRequestSchema,
  "pixverse-v6/text-to-video": PixverseV6TextToVideoRequestSchema,
  "pixverse-v6/image-to-video": PixverseV6ImageToVideoRequestSchema,
  "pixverse-v6/transition": PixverseV6TransitionRequestSchema,
  "pixverse-v6/extend": PixverseV6ExtendRequestSchema,
  "pixverse-v6/reference-to-video": PixverseV6ReferenceToVideoRequestSchema,
  "pixverse-v6-max/text-to-video": PixverseV6MaxTextToVideoRequestSchema,
  "pixverse-v6-max/image-to-video": PixverseV6MaxImageToVideoRequestSchema,
  "pixverse-v7/text-to-video": PixverseV7TextToVideoRequestSchema,
  "pixverse-v7/image-to-video": PixverseV7ImageToVideoRequestSchema,
  "pixverse-v7/reference-to-video": PixverseV7ReferenceToVideoRequestSchema,
  "minimax-h3/text-to-video": MiniMaxH3TextToVideoRequestSchema,
  "minimax-h3/image-to-video": MiniMaxH3ImageToVideoRequestSchema,
  "minimax-h3/reference-to-video": MiniMaxH3ReferenceToVideoRequestSchema,
  "minimax-h3/text-to-image": MiniMaxH3TextToImageRequestSchema,
  "minimax-h3/image-edit": MiniMaxH3ImageEditRequestSchema,
  "google/gemini-2-5-pro-tts": GoogleGemini25ProTtsRequestSchema,
  "google/gemini-3-1-flash-tts": GoogleGemini31FlashTtsRequestSchema,
  "google/gemini-3-8-flash-tts": GoogleGemini38FlashTtsRequestSchema,
  "google/gemini-3-8-flash-lite-tts": GoogleGemini38FlashLiteTtsRequestSchema,
  "google/gemini-omni-flash-1-1": GoogleGeminiOmniFlash11RequestSchema,
  "google/gemini-omni-flash-1-2": GoogleGeminiOmniFlash12RequestSchema,
  "google/gemini-omni-flash-1-2-extend":
    GoogleGeminiOmniFlash12ExtendRequestSchema,
  "google/imagen4": GoogleImagen4RequestSchema,
  "google/imagen4-fast": GoogleImagen4FastRequestSchema,
  "google/imagen4-ultra": GoogleImagen4UltraRequestSchema,
  "google/nano-banana": GoogleNanoBananaRequestSchema,
  "google/nano-banana-edit": GoogleNanoBananaEditRequestSchema,
  "topaz/image-upscale": TopazImageUpscaleRequestSchema,
  "topaz/video-upscale": TopazVideoUpscaleRequestSchema,
  "kie/image-upscale": KieImageUpscaleRequestSchema,
  "video/upscale": KieVideoUpscaleRequestSchema,
  "infinitalk/from-audio": InfinitalkFromAudioRequestSchema,
  "z-image": ZImageRequestSchema,
  "flux-2/flex-image-to-image": Flux2FlexImageToImageRequestSchema,
  "flux-2/flex-text-to-image": Flux2FlexTextToImageRequestSchema,
  "flux-2/pro-image-to-image": Flux2ProImageToImageRequestSchema,
  "flux-2/pro-text-to-image": Flux2ProTextToImageRequestSchema,
  "flux-3/klein-text-to-image": Flux3KleinTextToImageRequestSchema,
  "flux-3/klein-edit-image": Flux3KleinEditImageRequestSchema,
  "ideogram/character": IdeogramCharacterRequestSchema,
  "ideogram/character-edit": IdeogramCharacterEditRequestSchema,
  "ideogram/character-remix": IdeogramCharacterRemixRequestSchema,
  "ideogram/v3-edit": IdeogramV3EditRequestSchema,
  "ideogram/v3-remix": IdeogramV3RemixRequestSchema,
  "ideogram/v3-text-to-image": IdeogramV3TextToImageRequestSchema,
  "hailuo/02-image-to-video-pro": Hailuo02ImageToVideoProRequestSchema,
  "hailuo/02-image-to-video-standard":
    Hailuo02ImageToVideoStandardRequestSchema,
  "hailuo/02-text-to-video-pro": Hailuo02TextToVideoProRequestSchema,
  "hailuo/02-text-to-video-standard": Hailuo02TextToVideoStandardRequestSchema,
  "hailuo/2-3-image-to-video-pro": Hailuo23ImageToVideoProRequestSchema,
  "hailuo/2-3-image-to-video-standard":
    Hailuo23ImageToVideoStandardRequestSchema,
  "vidu-q4/image-to-video": ViduQ4ImageToVideoRequestSchema,
  "vidu-q4/reference-to-video": ViduQ4ReferenceToVideoRequestSchema,
  "ltx/2-5-fast-text-to-video": Ltx25FastTextToVideoRequestSchema,
  "ltx/2-5-fast-image-to-video": Ltx25FastImageToVideoRequestSchema,
  "ltx/2-5-fast-audio-to-video": Ltx25FastAudioToVideoRequestSchema,
  "ltx/2-5-pro-text-to-video": Ltx25ProTextToVideoRequestSchema,
  "ltx/2-5-pro-image-to-video": Ltx25ProImageToVideoRequestSchema,
  "happywan/video": HappyWanVideoRequestSchema,
  "happywan/video-prime": HappyWanVideoPrimeRequestSchema,
  "muse/image-2-0": MuseImage20RequestSchema,
  "muse/video-2-0": MuseVideo20RequestSchema,
  "magi-2/image-to-video": Magi2ImageToVideoRequestSchema,
  "magi-2/reference-to-video": Magi2ReferenceToVideoRequestSchema,
  "longcat/avatar-1-6": LongcatAvatar16RequestSchema,
  "nvidia/nemotron-3-5-transcribe": NvidiaNemotron35TranscribeRequestSchema,
} as const satisfies Record<KieMediaModel, z.ZodType>;

function validateCreateTaskRequest(req: MediaGenerationRequest): void {
  // Every MediaGenerationRequest union member pins a model id that is a
  // KIE_MEDIA_MODELS entry today, so a well-typed request always finds its
  // guard. This stays a lookup rather than a direct index because the model
  // aliases (KieMediaWanModelAliasSchema and its siblings) deliberately accept
  // future family members ahead of the catalogue — an untyped or generated
  // caller can send such an id, and it falls through unvalidated until that
  // model is catalogued. Index after the own-property check via KieMediaModel
  // so the wider MediaGenerationRequest model union does not fail tsc on the
  // lookup.
  const model = req.model;
  const guard: z.ZodType | undefined = Object.prototype.hasOwnProperty.call(
    CREATE_TASK_GUARDS,
    model
  )
    ? CREATE_TASK_GUARDS[model as KieMediaModel]
    : undefined;
  if (!guard) {
    return;
  }

  const parsed = guard.safeParse(req);
  if (parsed.success) {
    return;
  }

  const message = parsed.error.issues
    .map((issue) => {
      const path = issue.path.length ? `${issue.path.join(".")}: ` : "";
      return `${path}${issue.message}`;
    })
    .join("; ");

  throw new KieError(`Invalid Kie createTask request: ${message}`, 400, {
    issues: parsed.error.issues,
  });
}

function inferMimeType(filename: string): string | undefined {
  const ext = filename.split(".").pop()?.toLowerCase();
  return ext ? MIME_TYPES[ext] : undefined;
}

/**
 * The query string of `GET /api/v1/models`, `?` included, or `""` with no
 * filter. Filters go in the order `taskType`, `provider`, `q`, and an empty
 * one is not sent. A `taskType` array becomes one parameter whose values are
 * joined with a comma. Every value is percent-encoded, so no raw space is
 * ever sent.
 */
function modelCatalogQuery(req: KieModelsRequest): string {
  const taskTypes = (
    Array.isArray(req.taskType) ? req.taskType : [req.taskType]
  ).filter((value): value is string => Boolean(value));
  const params: string[] = [];
  if (taskTypes.length > 0) {
    const joined = taskTypes.map((value) => encodeURIComponent(value));
    params.push(`taskType=${joined.join(",")}`);
  }
  if (req.provider) params.push(`provider=${encodeURIComponent(req.provider)}`);
  if (req.q) params.push(`q=${encodeURIComponent(req.q)}`);
  return params.length > 0 ? `?${params.join("&")}` : "";
}

/**
 * `/api/v1/models/<model>/<suffix>` for the per-model discovery GETs. The
 * slash of a two-segment id stays literal, as the kie-models skill requires;
 * each segment is percent-encoded on its own, so `?`, `#` or a space cannot
 * leave the path. The id is never lowercased or trimmed: ids are
 * case-sensitive. Nor is it validated before the call (no provider leaf
 * validates at runtime), so one residual stays: a segment of exactly `..`
 * survives the encoding and the URL parser resolves it, so `price("..")`
 * reaches another GET path on the same host, with the caller's own key.
 */
function modelPath(
  model: string,
  suffix: "schema" | "price" | "success-rate"
): string {
  const segments = model.split("/").map((part) => encodeURIComponent(part));
  return `/api/v1/models/${segments.join("/")}/${suffix}`;
}

export function createKie(opts: KieOptions): KieProvider {
  const baseURL = opts.baseURL ?? "https://api.kie.ai";
  const uploadBaseURL = opts.uploadBaseURL ?? "https://kieai.redpandaai.co";
  const doFetch = opts.fetch ?? fetch;
  const timeout = opts.timeout ?? 30000;
  const transport = createKieTransport({
    baseURL,
    apiKey: opts.apiKey,
    doFetch,
    timeout,
    requestFailedPrefix: "Kie request failed",
  });
  const uploadTransport = createKieTransport({
    baseURL: uploadBaseURL,
    apiKey: opts.apiKey,
    doFetch,
    timeout,
    errorPrefix: "Kie upload error",
    requestFailedPrefix: "Kie upload failed",
    jsonContentType: false,
  });
  const paygate = opts.paygate
    ? {
        ...opts.paygate,
        replayStore: opts.paygate.replayStore ?? createReplayStore(),
      }
    : undefined;
  // POST https://api.kie.ai/api/v1/jobs/createTask
  // Docs: https://docs.kie.ai/market/quickstart
  async function createTask(
    req: MediaGenerationRequest
  ): Promise<TaskResponse> {
    validateCreateTaskRequest(req);

    return await transport.postJson<TaskResponse>(
      "/api/v1/jobs/createTask",
      req
    );
  }

  // GET https://api.kie.ai/api/v1/jobs/recordInfo?taskId={taskId}
  // Docs: https://docs.kie.ai/market/common/get-task-detail
  async function recordInfo(taskId: string): Promise<KieTaskInfo> {
    return await transport.getJson<KieTaskInfo>(
      `/api/v1/jobs/recordInfo?taskId=${encodeURIComponent(taskId)}`
    );
  }

  // GET https://api.kie.ai/api/v1/gpt4o-image/record-info?taskId={taskId}
  // Docs: https://docs.kie.ai/4o-image-api/get-4-o-image-details
  async function gpt4oImageRecordInfo(
    taskId: string
  ): Promise<Gpt4oImageRecordInfo> {
    return await transport.getJson<Gpt4oImageRecordInfo>(
      `/api/v1/gpt4o-image/record-info?taskId=${encodeURIComponent(taskId)}`
    );
  }

  // POST https://kieai.redpandaai.co/api/file-stream-upload
  // Docs: https://docs.kie.ai/file-upload-api/upload-file-stream
  async function fileStreamUpload(
    req: UploadMediaRequest
  ): Promise<UploadMediaResponse> {
    const mimeType = req.mimeType ?? inferMimeType(req.filename);
    if (!mimeType) {
      throw new KieError(
        `Cannot determine MIME type for: ${req.filename}`,
        400
      );
    }

    const formData = new FormData();
    const file = new File([req.file], req.filename, { type: mimeType });
    formData.append("file", file);
    formData.append("uploadPath", req.uploadPath);
    if (req.fileName) {
      formData.append("fileName", req.fileName);
    }

    return await uploadTransport.postForm<UploadMediaResponse>(
      "/api/file-stream-upload",
      formData
    );
  }

  // POST https://kieai.redpandaai.co/api/file-url-upload
  // Docs: https://docs.kie.ai/file-upload-api/upload-file-url
  async function fileUrlUpload(
    req: FileUrlUploadRequest
  ): Promise<UploadMediaResponse> {
    return await uploadTransport.postJson<UploadMediaResponse>(
      "/api/file-url-upload",
      {
        fileUrl: req.fileUrl,
        uploadPath: req.uploadPath,
        ...(req.fileName ? { fileName: req.fileName } : {}),
      }
    );
  }

  // POST https://kieai.redpandaai.co/api/file-base64-upload
  // Docs: https://docs.kie.ai/file-upload-api/upload-file-base-64
  async function fileBase64Upload(
    req: FileBase64UploadRequest
  ): Promise<UploadMediaResponse> {
    return await uploadTransport.postJson<UploadMediaResponse>(
      "/api/file-base64-upload",
      {
        base64Data: req.base64Data,
        uploadPath: req.uploadPath,
        ...(req.fileName ? { fileName: req.fileName } : {}),
        ...(req.mimeType ? { mimeType: req.mimeType } : {}),
      }
    );
  }

  // POST https://api.kie.ai/api/v1/common/download-url
  // Docs: https://docs.kie.ai/common-api/download-url
  async function downloadUrl(
    req: DownloadUrlRequest
  ): Promise<DownloadUrlResponse> {
    return await transport.postJson<DownloadUrlResponse>(
      "/api/v1/common/download-url",
      req
    );
  }

  // POST https://api.kie.ai/api/v1/omni/audio/create
  // Docs: https://docs.kie.ai/market/gemini-omni-audio
  async function omniAudioCreate(
    req: GeminiOmniAudioCreateRequest
  ): Promise<GeminiOmniAudioCreateResponse> {
    const response = await kieRequest<
      KieApiEnvelope<{
        audioId?: string;
        kieAudioId?: string;
        name: string;
      }>
    >(transport, {
      method: "POST",
      path: "/api/v1/omni/audio/create",
      body: req,
    });

    if (!response.data) {
      return response as GeminiOmniAudioCreateResponse;
    }

    const id = response.data.audioId ?? response.data.kieAudioId;

    if (!id) {
      return response as GeminiOmniAudioCreateResponse;
    }

    return {
      ...response,
      data: {
        ...response.data,
        audioId: response.data.audioId ?? id,
        kieAudioId: response.data.kieAudioId ?? id,
      },
    };
  }

  // POST https://api.kie.ai/api/v1/omni/character/create
  // Docs: https://docs.kie.ai/market/gemini-omni-character
  async function omniCharacterCreate(
    req: GeminiOmniCharacterCreateRequest
  ): Promise<GeminiOmniCharacterCreateResponse> {
    return kieRequest<GeminiOmniCharacterCreateResponse>(transport, {
      method: "POST",
      path: "/api/v1/omni/character/create",
      body: req,
    });
  }

  // POST https://api.kie.ai/api/v1/flux/kontext/generate
  // Docs: https://docs.kie.ai/flux-kontext-api/generate-or-edit-image
  async function fluxKontextGenerate(
    req: FluxKontextGenerateRequest
  ): Promise<TaskResponse> {
    return kieRequest<TaskResponse>(transport, {
      method: "POST",
      path: "/api/v1/flux/kontext/generate",
      body: req,
    });
  }

  // POST https://api.kie.ai/api/v1/gpt4o-image/generate
  // Docs: https://docs.kie.ai/4o-image-api/generate-4-o-image
  async function gpt4oImageGenerate(
    req: Gpt4oImageGenerateRequest
  ): Promise<TaskResponse> {
    return kieRequest<TaskResponse>(transport, {
      method: "POST",
      path: "/api/v1/gpt4o-image/generate",
      body: req,
    });
  }

  // POST https://api.kie.ai/api/v1/gpt4o-image/download-url
  // Docs: https://docs.kie.ai/4o-image-api/get-4-o-image-download-url
  async function gpt4oImageDownloadUrl(
    req: Gpt4oImageDownloadUrlRequest
  ): Promise<Gpt4oImageDownloadUrlResponse> {
    return await transport.postJson<Gpt4oImageDownloadUrlResponse>(
      "/api/v1/gpt4o-image/download-url",
      req
    );
  }

  // POST https://api.kie.ai/api/v1/runway/generate
  // Docs: https://docs.kie.ai/runway-api/generate-ai-video
  async function runwayGenerate(
    req: RunwayGenerateRequest
  ): Promise<TaskResponse> {
    return kieRequest<TaskResponse>(transport, {
      method: "POST",
      path: "/api/v1/runway/generate",
      body: req,
    });
  }

  // POST https://api.kie.ai/api/v1/runway/extend
  // Docs: https://docs.kie.ai/runway-api/extend-ai-video
  async function runwayExtend(req: RunwayExtendRequest): Promise<TaskResponse> {
    return kieRequest<TaskResponse>(transport, {
      method: "POST",
      path: "/api/v1/runway/extend",
      body: req,
    });
  }

  // GET https://api.kie.ai/api/v1/runway/record-detail?taskId={taskId}
  // Docs: https://docs.kie.ai/runway-api/get-ai-video-details
  async function runwayRecordDetail(
    taskId: string
  ): Promise<RunwayRecordDetail> {
    return await transport.getJson<RunwayRecordDetail>(
      `/api/v1/runway/record-detail?taskId=${encodeURIComponent(taskId)}`
    );
  }

  // GET https://api.kie.ai/xai/v1/models
  // Docs: https://docs.kie.ai/ai-agent/grok-build
  async function xaiModels(): Promise<KieXaiModelsResponse> {
    return kieRequest<KieXaiModelsResponse>(transport, {
      method: "GET",
      path: "/xai/v1/models",
      hasPayload: (body) => Array.isArray(body.data),
    });
  }

  // GET https://api.kie.ai/api/v1/flux/kontext/record-info?taskId={taskId}
  // Docs: https://docs.kie.ai/flux-kontext-api/get-image-details
  async function fluxKontextRecordInfo(
    taskId: string
  ): Promise<FluxKontextRecordInfoResponse> {
    return await transport.getJson<FluxKontextRecordInfoResponse>(
      `/api/v1/flux/kontext/record-info?taskId=${encodeURIComponent(taskId)}`
    );
  }

  // GET https://api.kie.ai/openai/v1/models
  // Docs: https://docs.kie.ai/ai-agent/codex-cli
  async function openaiModels(): Promise<KieOpenAiModelsResponse> {
    return kieRequest<KieOpenAiModelsResponse>(transport, {
      method: "GET",
      path: "/openai/v1/models",
      hasPayload: (body) => Array.isArray(body.data),
    });
  }

  // GET https://api.kie.ai/api/v1/chat/credit
  // Docs: https://docs.kie.ai/common-api/get-account-credits
  async function credit(): Promise<KieCreditsResponse> {
    try {
      return await transport.getJson<KieCreditsResponse>("/api/v1/chat/credit");
    } catch (error) {
      if (error instanceof KieError) {
        throw new KieError(
          `Failed to get credits: ${error.status}`,
          error.status,
          error.body,
          error.code
        );
      }
      throw error;
    }
  }

  // GET https://api.kie.ai/anthropic/v1/models
  // Docs: https://docs.kie.ai/ai-agent/claude-code
  async function anthropicModels(
    req: KieAnthropicModelsRequest = {},
    signal?: AbortSignal
  ): Promise<KieAnthropicModelsResponse> {
    // Anthropic paging: `after_id` is the previous page's `last_id`. Without
    // it the URL carries no query string at all.
    const query = req.after_id
      ? `?after_id=${encodeURIComponent(req.after_id)}`
      : "";
    return kieRequest<KieAnthropicModelsResponse>(transport, {
      method: "GET",
      path: `/anthropic/v1/models${query}`,
      signal,
      hasPayload: (body) => Array.isArray(body.data),
    });
  }

  // GET https://api.kie.ai/api/v1/models
  // Docs: https://docs.kie.ai/ai-agent/install-kie-models
  async function modelCatalog(
    req: KieModelsRequest = {},
    signal?: AbortSignal
  ): Promise<KieModelsResponse> {
    return kieRequest<KieModelsResponse>(transport, {
      method: "GET",
      path: `/api/v1/models${modelCatalogQuery(req)}`,
      signal,
      envelopeData: (data) => Array.isArray(data.models),
    });
  }

  // sig-ok: `schema` would shadow the reserved `.schema` zod key (OQ-1).
  // GET https://api.kie.ai/api/v1/models/{model}/schema
  // Docs: https://docs.kie.ai/ai-agent/install-kie-models
  async function modelSchema(
    model: string,
    signal?: AbortSignal
  ): Promise<KieModelSchemaResponse> {
    return kieRequest<KieModelSchemaResponse>(transport, {
      method: "GET",
      path: modelPath(model, "schema"),
      signal,
      envelopeData: (data) =>
        typeof data.model === "string" && "openapi" in data,
    });
  }

  // GET https://api.kie.ai/api/v1/models/{model}/price
  // Docs: https://docs.kie.ai/ai-agent/install-kie-models
  async function modelPrice(
    model: string,
    signal?: AbortSignal
  ): Promise<KieModelPriceResponse> {
    return kieRequest<KieModelPriceResponse>(transport, {
      method: "GET",
      path: modelPath(model, "price"),
      signal,
      envelopeData: (data) => "pricingDesc" in data,
    });
  }

  // GET https://api.kie.ai/api/v1/models/{model}/success-rate
  // Docs: https://docs.kie.ai/ai-agent/install-kie-models
  async function modelSuccessRate(
    model: string,
    signal?: AbortSignal
  ): Promise<KieModelSuccessRateResponse> {
    return kieRequest<KieModelSuccessRateResponse>(transport, {
      method: "GET",
      path: modelPath(model, "success-rate"),
      signal,
      envelopeData: (data) => Array.isArray(data.points),
    });
  }

  return attachExamples(
    withPaidGate(
      "kie",
      {
        veo: withPaidGate(
          "kie",
          createVeoProvider(baseURL, opts.apiKey, doFetch, timeout),
          { config: paygate }
        ),
        // Nested gate so Suno task-creating leaves (api.v1.generate, wav,
        // mp4, vocalRemoval, midi, voice.generate, voice.validate,
        // voice.regenerate) match PAID_ENDPOINTS exact keys. Free
        // record-info / style helpers stay unlisted and unblocked.
        suno: withPaidGate(
          "kie",
          createSunoProvider(baseURL, opts.apiKey, doFetch, timeout),
          { config: paygate }
        ),
        chat: createChatProvider(baseURL, opts.apiKey, doFetch, timeout),
        ...createClaudeProvider(baseURL, opts.apiKey, doFetch, timeout),
        ...createGeminiProvider(baseURL, opts.apiKey, doFetch, timeout),
        ...createGemini31ProProvider(baseURL, opts.apiKey, doFetch, timeout),
        ...createGpt52Provider(baseURL, opts.apiKey, doFetch, timeout),
        ...createGemini36FlashOpenaiProvider(
          baseURL,
          opts.apiKey,
          doFetch,
          timeout
        ),
        ...createGemini37FlashOpenaiProvider(
          baseURL,
          opts.apiKey,
          doFetch,
          timeout
        ),
        ...createGemini38FlashOpenaiProvider(
          baseURL,
          opts.apiKey,
          doFetch,
          timeout
        ),
        ...createGemini4ArgonOpenaiProvider(
          baseURL,
          opts.apiKey,
          doFetch,
          timeout
        ),
        ...createGemini4NeonOpenaiProvider(
          baseURL,
          opts.apiKey,
          doFetch,
          timeout
        ),
        ...createGemini3ProProvider(baseURL, opts.apiKey, doFetch, timeout),
        modelInputSchemas,
        post: (() => {
          // codex / grok / openai / xai / api.v1.responses share
          // createResponsesProvider. Merge api.v1.responses into the existing
          // api.v1 namespace so the explicit `api: { v1: { … } }` object does
          // not overwrite it.
          const responses = createResponsesProvider(
            baseURL,
            opts.apiKey,
            doFetch,
            timeout
          );
          const anthropic = createAnthropicProvider(
            baseURL,
            opts.apiKey,
            doFetch,
            timeout
          );
          return {
            anthropic: anthropic.post.anthropic,
            codex: responses.codex,
            grok: responses.grok,
            openai: responses.openai,
            xai: responses.xai,
            api: {
              v1: {
                responses: responses.api.v1.responses,
                jobs: {
                  createTask: Object.assign(createTask, {
                    schema: CreateTaskRequestSchema,
                  }),
                },
                common: {
                  downloadUrl: Object.assign(downloadUrl, {
                    schema: DownloadUrlRequestSchema,
                  }),
                },
                omni: {
                  audio: {
                    create: Object.assign(omniAudioCreate, {
                      schema: GeminiOmniAudioCreateRequestSchema,
                    }),
                  },
                  character: {
                    create: Object.assign(omniCharacterCreate, {
                      schema: GeminiOmniCharacterCreateRequestSchema,
                      responseSchema: GeminiOmniCharacterCreateResponseSchema,
                    }),
                  },
                },
                flux: {
                  kontext: {
                    generate: Object.assign(fluxKontextGenerate, {
                      schema: FluxKontextGenerateRequestSchema,
                    }),
                  },
                },
                gpt4oImage: {
                  generate: Object.assign(gpt4oImageGenerate, {
                    schema: Gpt4oImageGenerateRequestSchema,
                  }),
                  downloadUrl: Object.assign(gpt4oImageDownloadUrl, {
                    schema: Gpt4oImageDownloadUrlRequestSchema,
                  }),
                },
                runway: {
                  generate: Object.assign(runwayGenerate, {
                    schema: RunwayGenerateRequestSchema,
                  }),
                  extend: Object.assign(runwayExtend, {
                    schema: RunwayExtendRequestSchema,
                  }),
                },
              },
              fileStreamUpload: Object.assign(fileStreamUpload, {
                schema: UploadMediaRequestSchema,
              }),
              fileUrlUpload: Object.assign(fileUrlUpload, {
                schema: FileUrlUploadRequestSchema,
              }),
              fileBase64Upload: Object.assign(fileBase64Upload, {
                schema: FileBase64UploadRequestSchema,
              }),
            },
          };
        })(),
        get: {
          anthropic: {
            v1: {
              models: Object.assign(anthropicModels, {
                schema: KieAnthropicModelsRequestSchema,
              }),
            },
          },
          api: {
            v1: {
              jobs: {
                recordInfo: Object.assign(recordInfo, {
                  schema: RecordInfoRequestSchema,
                  seedance2MiniResponseSchema:
                    Seedance2MiniRecordInfoResponseSchema,
                }),
              },
              gpt4oImage: {
                recordInfo: Object.assign(gpt4oImageRecordInfo, {
                  schema: RecordInfoRequestSchema,
                  responseSchema: Gpt4oImageRecordInfoResponseSchema,
                }),
              },
              runway: {
                recordDetail: Object.assign(runwayRecordDetail, {
                  schema: RecordInfoRequestSchema,
                  responseSchema: RunwayRecordDetailResponseSchema,
                }),
              },
              flux: {
                kontext: {
                  recordInfo: Object.assign(fluxKontextRecordInfo, {
                    schema: FluxKontextRecordInfoRequestSchema,
                    responseSchema: FluxKontextRecordInfoResponseSchema,
                  }),
                },
              },
              chat: { credit },
              models: Object.assign(modelCatalog, {
                schema: KieModelsRequestSchema,
                modelSchema: Object.assign(modelSchema, {
                  schema: KieModelIdRequestSchema,
                }),
                price: Object.assign(modelPrice, {
                  schema: KieModelIdRequestSchema,
                }),
                successRate: Object.assign(modelSuccessRate, {
                  schema: KieModelIdRequestSchema,
                }),
              }),
            },
          },
          openai: { v1: { models: openaiModels } },
          xai: { v1: { models: xaiModels } },
        },
      },
      { config: paygate }
    )
  );
}

export async function submitMediaJob(
  provider: KieProvider,
  request: MediaGenerationRequest,
  approval?: import("./types").KieApproval
): Promise<string> {
  const result = await provider.post.api.v1.jobs.createTask(request, approval);
  if (!result.data?.taskId) {
    throw new KieError(
      `createTask failed: ${result.msg ?? "no taskId in response"}`,
      result.code
    );
  }
  return result.data.taskId;
}

export async function uploadFile(
  provider: KieProvider,
  file: Blob,
  filename: string,
  uploadPath: string = "uploads"
): Promise<string> {
  const result = await provider.post.api.fileStreamUpload({
    file,
    filename,
    uploadPath,
  });
  if (!result.data?.downloadUrl) {
    throw new KieError(
      `upload failed: no downloadUrl in response`,
      result.code
    );
  }
  return result.data.downloadUrl;
}
