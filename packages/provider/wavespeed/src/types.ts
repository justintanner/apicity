import type { z } from "zod";
import type {
  WaveSpeedAceMusicAceMusicV1RequestSchema,
  WaveSpeedAlibabaHappyhorse1p0VideoEditRequestSchema,
  WaveSpeedAlibabaHappyhorse1p1ImageToVideoRequestSchema,
  WaveSpeedAlibabaHappyhorse1p1ReferenceToVideoRequestSchema,
  WaveSpeedAlibabaHappywanImageToVideoRequestSchema,
  WaveSpeedAlibabaHappywanImageToVideoSpicyRequestSchema,
  WaveSpeedAlibabaHappywanMotionControlRequestSchema,
  WaveSpeedAlibabaHappywanPrimeImageToVideoRequestSchema,
  WaveSpeedAlibabaHappywanPrimeImageToVideoSpicyRequestSchema,
  WaveSpeedAlibabaHappywanPrimeMotionControlRequestSchema,
  WaveSpeedAlibabaHappywanPrimeReferenceToVideoRequestSchema,
  WaveSpeedAlibabaHappywanPrimeTalkingAvatarRequestSchema,
  WaveSpeedAlibabaHappywanPrimeTextToVideoRequestSchema,
  WaveSpeedAlibabaHappywanPrimeVideoEditRequestSchema,
  WaveSpeedAlibabaHappywanPrimeVideoExtendRequestSchema,
  WaveSpeedAlibabaHappywanReferenceToVideoRequestSchema,
  WaveSpeedAlibabaHappywanTalkingAvatarRequestSchema,
  WaveSpeedAlibabaHappywanTextToVideoRequestSchema,
  WaveSpeedAlibabaHappywanVideoEditRequestSchema,
  WaveSpeedAlibabaHappywanVideoExtendRequestSchema,
  WaveSpeedAlibabaQwenAudio4TtsRequestSchema,
  WaveSpeedAlibabaQwenImage3p5EditRequestSchema,
  WaveSpeedAlibabaQwenImage3p5TextToImageRequestSchema,
  WaveSpeedAlibabaWan2p7VideoEditRequestSchema,
  WaveSpeedAlibabaWan3p0ImageToVideoRequestSchema,
  WaveSpeedAlibabaWan3p0ImageToVideoSpicyRequestSchema,
  WaveSpeedAlibabaWan3p0PrimeImageToVideoRequestSchema,
  WaveSpeedAlibabaWan3p0PrimeImageToVideoSpicyRequestSchema,
  WaveSpeedAlibabaWan3p0ReferenceToVideoRequestSchema,
  WaveSpeedAlibabaWan3p0PrimeReferenceToVideoRequestSchema,
  WaveSpeedAlibabaWan3p0TextToVideoRequestSchema,
  WaveSpeedAlibabaWan3p0PrimeTextToVideoRequestSchema,
  WaveSpeedAlibabaWan3p0VideoEditRequestSchema,
  WaveSpeedAlibabaWan3p0VideoExtendRequestSchema,
  WaveSpeedAlibabaWan3p0PrimeVideoEditRequestSchema,
  WaveSpeedAlibabaWan3p0PrimeVideoExtendRequestSchema,
  WaveSpeedBlackForestLabsFlux3ImageToVideoRequestSchema,
  WaveSpeedBlackForestLabsFlux3TextToVideoRequestSchema,
  WaveSpeedBlackForestLabsFlux3p1ImageBoundingBoxSchema,
  WaveSpeedBlackForestLabsFlux3p1ImageBoxSchema,
  WaveSpeedBlackForestLabsFlux3p1ImageEditBoundingBoxSchema,
  WaveSpeedBlackForestLabsFlux3p1ImageEditRequestSchema,
  WaveSpeedBlackForestLabsFlux3p1ImageTextToImageRequestSchema,
  WaveSpeedBlackForestLabsFlux3p1VideoImageToVideoRequestSchema,
  WaveSpeedBlackForestLabsFlux3p1VideoReferenceToVideoRequestSchema,
  WaveSpeedBlackForestLabsFlux3p1VideoTextToVideoRequestSchema,
  WaveSpeedBlackForestLabsFlux3p1VideoVideoEditRequestSchema,
  WaveSpeedBytedanceSeedance2p0ImageToVideoRequestSchema,
  WaveSpeedBytedanceSeedance2p0ReferenceToVideoRequestSchema,
  WaveSpeedBytedanceSeedance2p0TextToVideoRequestSchema,
  WaveSpeedBytedanceSeedance2p0VideoEditRequestSchema,
  WaveSpeedBytedanceSeedance2p5FlashImageToVideoRequestSchema,
  WaveSpeedBytedanceSeedance2p5FlashImageToVideoSpicyRequestSchema,
  WaveSpeedBytedanceSeedance2p5FlashImageToVideoTurboRequestSchema,
  WaveSpeedBytedanceSeedance2p5FlashMotionControlRequestSchema,
  WaveSpeedBytedanceSeedance2p5FlashReferenceToVideoRequestSchema,
  WaveSpeedBytedanceSeedance2p5ImageToVideoRequestSchema,
  WaveSpeedBytedanceSeedance2p5ReferenceToVideoRequestSchema,
  WaveSpeedBytedanceSeedance2p5TextToVideoRequestSchema,
  WaveSpeedBytedanceSeedance2p5VideoEditRequestSchema,
  WaveSpeedBytedanceSeedance2p6FlashImageToVideoRequestSchema,
  WaveSpeedBytedanceSeedance2p6FlashReferenceToVideoRequestSchema,
  WaveSpeedBytedanceSeedance2p6FlashTextToVideoRequestSchema,
  WaveSpeedBytedanceSeedance2p6FlashVideoEditRequestSchema,
  WaveSpeedBytedanceSeedance2p6FlashVideoExtendRequestSchema,
  WaveSpeedBytedanceSeedance2p6ImageToVideoRequestSchema,
  WaveSpeedBytedanceSeedance2p6ReferenceToVideoRequestSchema,
  WaveSpeedBytedanceSeedance2p6TextToVideoRequestSchema,
  WaveSpeedBytedanceSeedance2p6VideoEditRequestSchema,
  WaveSpeedBytedanceSeedance2p6VideoExtendRequestSchema,
  WaveSpeedBytedanceSeedreamV5p5RequestSchema,
  WaveSpeedBytedanceSeedreamV5p5EditRequestSchema,
  WaveSpeedBytedanceSeedreamV5p5LayerDecompositionRequestSchema,
  WaveSpeedElevenlabsElevenV4RequestSchema,
  WaveSpeedElevenlabsElevenV4TurboRequestSchema,
  WaveSpeedElevenlabsMusicRequestSchema,
  WaveSpeedElevenlabsMusicV2RequestSchema,
  WaveSpeedElevenlabsScribeV3RequestSchema,
  WaveSpeedMurekaAiMurekaV9GenerateBgmRequestSchema,
  WaveSpeedMurekaAiMurekaV9GenerateSongRequestSchema,
  WaveSpeedMurekaAiMurekaV9p5GenerateBgmRequestSchema,
  WaveSpeedMurekaAiMurekaV9p5GenerateSongRequestSchema,
  WaveSpeedMurekaAiMurekaV9p5PromptToSongRequestSchema,
  WaveSpeedMurekaAiMurekaV9p6GenerateBgmRequestSchema,
  WaveSpeedMurekaAiMurekaV9p6GenerateSongRequestSchema,
  WaveSpeedPixversePixverseV7ImageToVideoRequestSchema,
  WaveSpeedPixversePixverseV7ReferenceToVideoRequestSchema,
  WaveSpeedPixversePixverseV7TextToVideoRequestSchema,
  WaveSpeedMetaMuseImage2TextToImageRequestSchema,
  WaveSpeedMetaMuseVideo2TextToVideoRequestSchema,
  WaveSpeedMetaMuseVideo2ReferenceToVideoRequestSchema,
  WaveSpeedMetaMuseVideo2VideoEditRequestSchema,
  WaveSpeedGoogleGeminiOmni1p1FlashImageToVideoRequestSchema,
  WaveSpeedGoogleGeminiOmni1p1FlashReferenceToVideoRequestSchema,
  WaveSpeedGoogleGeminiOmni1p2FlashReferenceToVideoRequestSchema,
  WaveSpeedGoogleGeminiOmni1p1FlashTextToVideoRequestSchema,
  WaveSpeedGoogleGeminiOmni1p2FlashTextToVideoRequestSchema,
  WaveSpeedGoogleGeminiOmni1p1FlashVideoEditRequestSchema,
  WaveSpeedGoogleGeminiOmni1p2FlashVideoEditRequestSchema,
  WaveSpeedGoogleNanoBanana2p1EditRequestSchema,
  WaveSpeedGoogleNanoBanana2p1TextToImageRequestSchema,
  WaveSpeedGoogleNanoBanana3TextToImageRequestSchema,
  WaveSpeedGoogleNanoBanana3EditRequestSchema,
  WaveSpeedGoogleNanoBanana3TextToVectorRequestSchema,
  WaveSpeedGoogleNanoBanana3LayerDecompositionRequestSchema,
  WaveSpeedGoogleNanoBanana3UpscaleRequestSchema,
  WaveSpeedGoogleLyria3ProMusicRequestSchema,
  WaveSpeedGoogleLyria3p5MusicRequestSchema,
  WaveSpeedGoogleLyria4MusicRequestSchema,
  WaveSpeedGoogleGemini3p8FlashTextToSpeechRequestSchema,
  WaveSpeedHeygenVideo1p0ReferenceToVideoRequestSchema,
  WaveSpeedHeygenVideo1p0ImageToVideoRequestSchema,
  WaveSpeedHeygenVideo1p0TextToVideoRequestSchema,
  WaveSpeedHeygenVoiceRequestSchema,
  WaveSpeedHeygenVoiceTurboRequestSchema,
  WaveSpeedKwaivgiKlingImageV4p0EditRequestSchema,
  WaveSpeedKwaivgiKlingImageV4p0ImageSetRequestSchema,
  WaveSpeedKwaivgiKlingImageV4p0LongImageRequestSchema,
  WaveSpeedKwaivgiKlingImageV4p0TextToImageRequestSchema,
  WaveSpeedKwaivgiKlingV4p0ImageToVideoRequestSchema,
  WaveSpeedKwaivgiKlingV4p0VideoExtendRequestSchema,
  WaveSpeedKwaivgiKlingV4p0VideoEditRequestSchema,
  WaveSpeedKwaivgiKlingV4p0ReferenceToVideoRequestSchema,
  WaveSpeedKwaivgiKlingV4p0TextToVideoRequestSchema,
  WaveSpeedKwaivgiKlingV4p0FlashImageToVideoRequestSchema,
  WaveSpeedKwaivgiKlingV4p0FlashVideoEditRequestSchema,
  WaveSpeedKwaivgiKlingV4p0FlashReferenceToVideoRequestSchema,
  WaveSpeedKwaivgiKlingV4p0FlashTextToVideoRequestSchema,
  WaveSpeedKwaivgiKlingVideoO3ProVideoEditRequestSchema,
  WaveSpeedMicrosoftMaiImage2p7EditRequestSchema,
  WaveSpeedMicrosoftMaiImage2p7FlashEditRequestSchema,
  WaveSpeedMicrosoftMaiImage2p7FlashTextToImageRequestSchema,
  WaveSpeedMicrosoftMaiImage2p7TextToImageRequestSchema,
  WaveSpeedMinimaxH3HighspeedImageToVideoRequestSchema,
  WaveSpeedMinimaxH3HighspeedReferenceToVideoRequestSchema,
  WaveSpeedMinimaxH3HighspeedTextToVideoRequestSchema,
  WaveSpeedMinimaxH3ImageToVideoRequestSchema,
  WaveSpeedMinimaxH3LiteImageToVideoRequestSchema,
  WaveSpeedMinimaxH3LiteReferenceToVideoRequestSchema,
  WaveSpeedMinimaxH3LiteTextToVideoRequestSchema,
  WaveSpeedMinimaxH3ReferenceToVideoRequestSchema,
  WaveSpeedMinimaxH3TextToVideoRequestSchema,
  WaveSpeedOpenaiGptImage2EditRequestSchema,
  WaveSpeedOpenaiGptImage2TextToImageRequestSchema,
  WaveSpeedOpenaiGptImage2p5FlareEditRequestSchema,
  WaveSpeedOpenaiGptImage2p5FlareTextToImageRequestSchema,
  WaveSpeedOpenaiGptImage2p5SunburstEditRequestSchema,
  WaveSpeedOpenaiGptImage2p5SunburstTextToImageRequestSchema,
  WaveSpeedOpenaiGptImage2p6FlareEditRequestSchema,
  WaveSpeedOpenaiGptImage2p6FlareTextToImageRequestSchema,
  WaveSpeedOpenaiGptImage2p6SunburstEditRequestSchema,
  WaveSpeedOpenaiGptImage2p6SunburstTextToImageRequestSchema,
  WaveSpeedPredictionStatusSchema,
  WaveSpeedPrunaAiPVideo2ProImageToVideoRequestSchema,
  WaveSpeedRunwaymlAleph2RequestSchema,
  WaveSpeedSandAiMagi2ImageToVideoRequestSchema,
  WaveSpeedSandAiMagi2TextToVideoRequestSchema,
  WaveSpeedSandAiMagi2ReferenceToVideoRequestSchema,
  WaveSpeedSkyworkAiSkyreelsV4TextToVideoRequestSchema,
  WaveSpeedSkyworkAiSkyreelsV4ImageToVideoRequestSchema,
  WaveSpeedSkyworkAiSkyreelsV4ReferenceToVideoRequestSchema,
  WaveSpeedWavespeedAiMinimaxH3SingularityImageToVideoRequestSchema,
  WaveSpeedWavespeedAiMinimaxH3SingularityReferenceToVideoRequestSchema,
  WaveSpeedWavespeedAiMinimaxH3ImageToVideoRequestSchema,
  WaveSpeedWavespeedAiMinimaxH3ReferenceToVideoRequestSchema,
  WaveSpeedWavespeedAiMinimaxH3TextToVideoRequestSchema,
  WaveSpeedWavespeedAiMinimaxH3VideoEditRequestSchema,
  WaveSpeedXAiGrokImagineImageV2p0TextToImageRequestSchema,
  WaveSpeedXAiGrokImagineVideoV1p5ImageToVideoRequestSchema,
  WaveSpeedXAiGrokImagineVideoV1p5ReferenceToVideoRequestSchema,
} from "./zod";

/**
 * `status` is the HTTP status, or 408 on timeout, 499 when the caller aborts
 * and 500 when no response arrived. `code` is the `code` of WaveSpeed's
 * `{ code, message }` error envelope, such as 404 for an unknown prediction
 * or 4005-4007 when a price cannot be calculated.
 */
export class WaveSpeedError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly body?: unknown,
    public readonly code?: number
  ) {
    super(message);
    this.name = "WaveSpeedError";
  }
}

export interface WaveSpeedOptions {
  /** Sent as `Authorization: Bearer`; defaults to `WAVESPEED_API_KEY`. */
  apiKey?: string;
  baseURL?: string;
  timeout?: number;
  fetch?: typeof fetch;
}

export type WaveSpeedPredictionStatus = z.infer<
  typeof WaveSpeedPredictionStatusSchema
>;

export interface WaveSpeedPredictionUrls {
  /** This prediction's `api.v3.predictions.result` URL. */
  get: string;
  [key: string]: unknown;
}

export interface WaveSpeedPredictionTimings {
  /** Inference time in milliseconds. */
  inference?: number;
  [key: string]: unknown;
}

export interface WaveSpeedPrediction {
  id: string;
  model: string;
  status: WaveSpeedPredictionStatus;
  /**
   * Media URLs for the media models, text or structured values for others.
   * Empty until the prediction completes; absent once it is deleted.
   * Generated media URLs are temporary.
   */
  outputs?: unknown[];
  urls?: WaveSpeedPredictionUrls;
  created_at?: string;
  timings?: WaveSpeedPredictionTimings;
  /** Why a prediction failed; empty on success. */
  error?: string;
  /** WaveSpeed's task error code: 0 on success, 1xxx or 5xxx on failure. */
  code?: number;
  [key: string]: unknown;
}

export interface WaveSpeedPredictionResponse {
  code: number;
  message: string;
  data: WaveSpeedPrediction;
  [key: string]: unknown;
}

export type WaveSpeedAceMusicAceMusicV1Request = z.input<
  typeof WaveSpeedAceMusicAceMusicV1RequestSchema
>;

/** Poll `api.v3.predictions.result` for the generated song URL. */
export interface WaveSpeedAceMusicAceMusicV1Method {
  (
    request: WaveSpeedAceMusicAceMusicV1Request,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedAceMusicAceMusicV1RequestSchema;
}
export interface WaveSpeedAceMusicNamespace {
  aceMusicV1: WaveSpeedAceMusicAceMusicV1Method;
}

export type WaveSpeedAlibabaWan3p0TextToVideoRequest = z.input<
  typeof WaveSpeedAlibabaWan3p0TextToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedAlibabaWan3p0TextToVideoMethod {
  (
    request: WaveSpeedAlibabaWan3p0TextToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedAlibabaWan3p0TextToVideoRequestSchema;
}
export type WaveSpeedAlibabaWan3p0PrimeTextToVideoRequest = z.input<
  typeof WaveSpeedAlibabaWan3p0PrimeTextToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedAlibabaWan3p0PrimeTextToVideoMethod {
  (
    request: WaveSpeedAlibabaWan3p0PrimeTextToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedAlibabaWan3p0PrimeTextToVideoRequestSchema;
}
export type WaveSpeedAlibabaWan3p0ImageToVideoRequest = z.input<
  typeof WaveSpeedAlibabaWan3p0ImageToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedAlibabaWan3p0ImageToVideoMethod {
  (
    request: WaveSpeedAlibabaWan3p0ImageToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedAlibabaWan3p0ImageToVideoRequestSchema;
}
export type WaveSpeedAlibabaWan3p0ImageToVideoSpicyRequest = z.input<
  typeof WaveSpeedAlibabaWan3p0ImageToVideoSpicyRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedAlibabaWan3p0ImageToVideoSpicyMethod {
  (
    request: WaveSpeedAlibabaWan3p0ImageToVideoSpicyRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedAlibabaWan3p0ImageToVideoSpicyRequestSchema;
}
export type WaveSpeedAlibabaWan3p0PrimeImageToVideoRequest = z.input<
  typeof WaveSpeedAlibabaWan3p0PrimeImageToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedAlibabaWan3p0PrimeImageToVideoMethod {
  (
    request: WaveSpeedAlibabaWan3p0PrimeImageToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedAlibabaWan3p0PrimeImageToVideoRequestSchema;
}
export type WaveSpeedAlibabaWan3p0PrimeImageToVideoSpicyRequest = z.input<
  typeof WaveSpeedAlibabaWan3p0PrimeImageToVideoSpicyRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedAlibabaWan3p0PrimeImageToVideoSpicyMethod {
  (
    request: WaveSpeedAlibabaWan3p0PrimeImageToVideoSpicyRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedAlibabaWan3p0PrimeImageToVideoSpicyRequestSchema;
}
export type WaveSpeedAlibabaWan3p0VideoEditRequest = z.input<
  typeof WaveSpeedAlibabaWan3p0VideoEditRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedAlibabaWan3p0VideoEditMethod {
  (
    request: WaveSpeedAlibabaWan3p0VideoEditRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedAlibabaWan3p0VideoEditRequestSchema;
}
export type WaveSpeedAlibabaWan3p0VideoExtendRequest = z.input<
  typeof WaveSpeedAlibabaWan3p0VideoExtendRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedAlibabaWan3p0VideoExtendMethod {
  (
    request: WaveSpeedAlibabaWan3p0VideoExtendRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedAlibabaWan3p0VideoExtendRequestSchema;
}
export type WaveSpeedAlibabaWan3p0PrimeVideoEditRequest = z.input<
  typeof WaveSpeedAlibabaWan3p0PrimeVideoEditRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedAlibabaWan3p0PrimeVideoEditMethod {
  (
    request: WaveSpeedAlibabaWan3p0PrimeVideoEditRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedAlibabaWan3p0PrimeVideoEditRequestSchema;
}
export type WaveSpeedAlibabaWan3p0ReferenceToVideoRequest = z.input<
  typeof WaveSpeedAlibabaWan3p0ReferenceToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedAlibabaWan3p0ReferenceToVideoMethod {
  (
    request: WaveSpeedAlibabaWan3p0ReferenceToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedAlibabaWan3p0ReferenceToVideoRequestSchema;
}
export type WaveSpeedAlibabaWan3p0PrimeReferenceToVideoRequest = z.input<
  typeof WaveSpeedAlibabaWan3p0PrimeReferenceToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedAlibabaWan3p0PrimeReferenceToVideoMethod {
  (
    request: WaveSpeedAlibabaWan3p0PrimeReferenceToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedAlibabaWan3p0PrimeReferenceToVideoRequestSchema;
}
export type WaveSpeedAlibabaWan3p0PrimeVideoExtendRequest = z.input<
  typeof WaveSpeedAlibabaWan3p0PrimeVideoExtendRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedAlibabaWan3p0PrimeVideoExtendMethod {
  (
    request: WaveSpeedAlibabaWan3p0PrimeVideoExtendRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedAlibabaWan3p0PrimeVideoExtendRequestSchema;
}
export interface WaveSpeedAlibabaWan3p0PrimeNamespace {
  videoEdit: WaveSpeedAlibabaWan3p0PrimeVideoEditMethod;
  videoExtend: WaveSpeedAlibabaWan3p0PrimeVideoExtendMethod;
  referenceToVideo: WaveSpeedAlibabaWan3p0PrimeReferenceToVideoMethod;
  textToVideo: WaveSpeedAlibabaWan3p0PrimeTextToVideoMethod;
  imageToVideo: WaveSpeedAlibabaWan3p0PrimeImageToVideoMethod;
  imageToVideoSpicy: WaveSpeedAlibabaWan3p0PrimeImageToVideoSpicyMethod;
}
export interface WaveSpeedAlibabaWan3p0Namespace {
  textToVideo: WaveSpeedAlibabaWan3p0TextToVideoMethod;
  imageToVideo: WaveSpeedAlibabaWan3p0ImageToVideoMethod;
  imageToVideoSpicy: WaveSpeedAlibabaWan3p0ImageToVideoSpicyMethod;
  videoEdit: WaveSpeedAlibabaWan3p0VideoEditMethod;
  videoExtend: WaveSpeedAlibabaWan3p0VideoExtendMethod;
  referenceToVideo: WaveSpeedAlibabaWan3p0ReferenceToVideoMethod;
}
export type WaveSpeedAlibabaHappyhorse1p1ImageToVideoRequest = z.input<
  typeof WaveSpeedAlibabaHappyhorse1p1ImageToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedAlibabaHappyhorse1p1ImageToVideoMethod {
  (
    request: WaveSpeedAlibabaHappyhorse1p1ImageToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedAlibabaHappyhorse1p1ImageToVideoRequestSchema;
}
export type WaveSpeedAlibabaHappyhorse1p1ReferenceToVideoRequest = z.input<
  typeof WaveSpeedAlibabaHappyhorse1p1ReferenceToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedAlibabaHappyhorse1p1ReferenceToVideoMethod {
  (
    request: WaveSpeedAlibabaHappyhorse1p1ReferenceToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedAlibabaHappyhorse1p1ReferenceToVideoRequestSchema;
}
export interface WaveSpeedAlibabaHappyhorse1p1Namespace {
  imageToVideo: WaveSpeedAlibabaHappyhorse1p1ImageToVideoMethod;
  referenceToVideo: WaveSpeedAlibabaHappyhorse1p1ReferenceToVideoMethod;
}
export type WaveSpeedAlibabaHappywanImageToVideoRequest = z.input<
  typeof WaveSpeedAlibabaHappywanImageToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedAlibabaHappywanImageToVideoMethod {
  (
    request: WaveSpeedAlibabaHappywanImageToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedAlibabaHappywanImageToVideoRequestSchema;
}
export type WaveSpeedAlibabaHappywanImageToVideoSpicyRequest = z.input<
  typeof WaveSpeedAlibabaHappywanImageToVideoSpicyRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedAlibabaHappywanImageToVideoSpicyMethod {
  (
    request: WaveSpeedAlibabaHappywanImageToVideoSpicyRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedAlibabaHappywanImageToVideoSpicyRequestSchema;
}
export type WaveSpeedAlibabaHappywanVideoEditRequest = z.input<
  typeof WaveSpeedAlibabaHappywanVideoEditRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedAlibabaHappywanVideoEditMethod {
  (
    request: WaveSpeedAlibabaHappywanVideoEditRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedAlibabaHappywanVideoEditRequestSchema;
}
export type WaveSpeedAlibabaHappywanTextToVideoRequest = z.input<
  typeof WaveSpeedAlibabaHappywanTextToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedAlibabaHappywanTextToVideoMethod {
  (
    request: WaveSpeedAlibabaHappywanTextToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedAlibabaHappywanTextToVideoRequestSchema;
}
export type WaveSpeedAlibabaHappywanReferenceToVideoRequest = z.input<
  typeof WaveSpeedAlibabaHappywanReferenceToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedAlibabaHappywanReferenceToVideoMethod {
  (
    request: WaveSpeedAlibabaHappywanReferenceToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedAlibabaHappywanReferenceToVideoRequestSchema;
}
export type WaveSpeedAlibabaHappywanVideoExtendRequest = z.input<
  typeof WaveSpeedAlibabaHappywanVideoExtendRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedAlibabaHappywanVideoExtendMethod {
  (
    request: WaveSpeedAlibabaHappywanVideoExtendRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedAlibabaHappywanVideoExtendRequestSchema;
}
export type WaveSpeedAlibabaHappywanMotionControlRequest = z.input<
  typeof WaveSpeedAlibabaHappywanMotionControlRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedAlibabaHappywanMotionControlMethod {
  (
    request: WaveSpeedAlibabaHappywanMotionControlRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedAlibabaHappywanMotionControlRequestSchema;
}
export type WaveSpeedAlibabaHappywanTalkingAvatarRequest = z.input<
  typeof WaveSpeedAlibabaHappywanTalkingAvatarRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedAlibabaHappywanTalkingAvatarMethod {
  (
    request: WaveSpeedAlibabaHappywanTalkingAvatarRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedAlibabaHappywanTalkingAvatarRequestSchema;
}
export interface WaveSpeedAlibabaHappywanNamespace {
  imageToVideo: WaveSpeedAlibabaHappywanImageToVideoMethod;
  imageToVideoSpicy: WaveSpeedAlibabaHappywanImageToVideoSpicyMethod;
  videoEdit: WaveSpeedAlibabaHappywanVideoEditMethod;
  textToVideo: WaveSpeedAlibabaHappywanTextToVideoMethod;
  referenceToVideo: WaveSpeedAlibabaHappywanReferenceToVideoMethod;
  videoExtend: WaveSpeedAlibabaHappywanVideoExtendMethod;
  motionControl: WaveSpeedAlibabaHappywanMotionControlMethod;
  talkingAvatar: WaveSpeedAlibabaHappywanTalkingAvatarMethod;
}
export type WaveSpeedAlibabaHappywanPrimeImageToVideoRequest = z.input<
  typeof WaveSpeedAlibabaHappywanPrimeImageToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedAlibabaHappywanPrimeImageToVideoMethod {
  (
    request: WaveSpeedAlibabaHappywanPrimeImageToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedAlibabaHappywanPrimeImageToVideoRequestSchema;
}
export type WaveSpeedAlibabaHappywanPrimeImageToVideoSpicyRequest = z.input<
  typeof WaveSpeedAlibabaHappywanPrimeImageToVideoSpicyRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedAlibabaHappywanPrimeImageToVideoSpicyMethod {
  (
    request: WaveSpeedAlibabaHappywanPrimeImageToVideoSpicyRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedAlibabaHappywanPrimeImageToVideoSpicyRequestSchema;
}
export type WaveSpeedAlibabaHappywanPrimeVideoEditRequest = z.input<
  typeof WaveSpeedAlibabaHappywanPrimeVideoEditRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedAlibabaHappywanPrimeVideoEditMethod {
  (
    request: WaveSpeedAlibabaHappywanPrimeVideoEditRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedAlibabaHappywanPrimeVideoEditRequestSchema;
}
export type WaveSpeedAlibabaHappywanPrimeTextToVideoRequest = z.input<
  typeof WaveSpeedAlibabaHappywanPrimeTextToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedAlibabaHappywanPrimeTextToVideoMethod {
  (
    request: WaveSpeedAlibabaHappywanPrimeTextToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedAlibabaHappywanPrimeTextToVideoRequestSchema;
}
export type WaveSpeedAlibabaHappywanPrimeReferenceToVideoRequest = z.input<
  typeof WaveSpeedAlibabaHappywanPrimeReferenceToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedAlibabaHappywanPrimeReferenceToVideoMethod {
  (
    request: WaveSpeedAlibabaHappywanPrimeReferenceToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedAlibabaHappywanPrimeReferenceToVideoRequestSchema;
}
export type WaveSpeedAlibabaHappywanPrimeVideoExtendRequest = z.input<
  typeof WaveSpeedAlibabaHappywanPrimeVideoExtendRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedAlibabaHappywanPrimeVideoExtendMethod {
  (
    request: WaveSpeedAlibabaHappywanPrimeVideoExtendRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedAlibabaHappywanPrimeVideoExtendRequestSchema;
}
export type WaveSpeedAlibabaHappywanPrimeMotionControlRequest = z.input<
  typeof WaveSpeedAlibabaHappywanPrimeMotionControlRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedAlibabaHappywanPrimeMotionControlMethod {
  (
    request: WaveSpeedAlibabaHappywanPrimeMotionControlRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedAlibabaHappywanPrimeMotionControlRequestSchema;
}
export type WaveSpeedAlibabaHappywanPrimeTalkingAvatarRequest = z.input<
  typeof WaveSpeedAlibabaHappywanPrimeTalkingAvatarRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedAlibabaHappywanPrimeTalkingAvatarMethod {
  (
    request: WaveSpeedAlibabaHappywanPrimeTalkingAvatarRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedAlibabaHappywanPrimeTalkingAvatarRequestSchema;
}
export interface WaveSpeedAlibabaHappywanPrimeNamespace {
  imageToVideo: WaveSpeedAlibabaHappywanPrimeImageToVideoMethod;
  imageToVideoSpicy: WaveSpeedAlibabaHappywanPrimeImageToVideoSpicyMethod;
  videoEdit: WaveSpeedAlibabaHappywanPrimeVideoEditMethod;
  textToVideo: WaveSpeedAlibabaHappywanPrimeTextToVideoMethod;
  referenceToVideo: WaveSpeedAlibabaHappywanPrimeReferenceToVideoMethod;
  videoExtend: WaveSpeedAlibabaHappywanPrimeVideoExtendMethod;
  motionControl: WaveSpeedAlibabaHappywanPrimeMotionControlMethod;
  talkingAvatar: WaveSpeedAlibabaHappywanPrimeTalkingAvatarMethod;
}
export type WaveSpeedAlibabaHappyhorse1p0VideoEditRequest = z.input<
  typeof WaveSpeedAlibabaHappyhorse1p0VideoEditRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedAlibabaHappyhorse1p0VideoEditMethod {
  (
    request: WaveSpeedAlibabaHappyhorse1p0VideoEditRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedAlibabaHappyhorse1p0VideoEditRequestSchema;
}
export interface WaveSpeedAlibabaHappyhorse1p0Namespace {
  videoEdit: WaveSpeedAlibabaHappyhorse1p0VideoEditMethod;
}
export type WaveSpeedAlibabaWan2p7VideoEditRequest = z.input<
  typeof WaveSpeedAlibabaWan2p7VideoEditRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedAlibabaWan2p7VideoEditMethod {
  (
    request: WaveSpeedAlibabaWan2p7VideoEditRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedAlibabaWan2p7VideoEditRequestSchema;
}
export interface WaveSpeedAlibabaWan2p7Namespace {
  videoEdit: WaveSpeedAlibabaWan2p7VideoEditMethod;
}
export type WaveSpeedAlibabaQwenAudio4TtsRequest = z.input<
  typeof WaveSpeedAlibabaQwenAudio4TtsRequestSchema
>;

/** Poll `api.v3.predictions.result` for the synthesized audio URL. */
export interface WaveSpeedAlibabaQwenAudio4TtsMethod {
  (
    request: WaveSpeedAlibabaQwenAudio4TtsRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedAlibabaQwenAudio4TtsRequestSchema;
}
export interface WaveSpeedAlibabaQwenAudio4Namespace {
  tts: WaveSpeedAlibabaQwenAudio4TtsMethod;
}
export type WaveSpeedAlibabaQwenImage3p5EditRequest = z.input<
  typeof WaveSpeedAlibabaQwenImage3p5EditRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedAlibabaQwenImage3p5EditMethod {
  (
    request: WaveSpeedAlibabaQwenImage3p5EditRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedAlibabaQwenImage3p5EditRequestSchema;
}
export type WaveSpeedAlibabaQwenImage3p5TextToImageRequest = z.input<
  typeof WaveSpeedAlibabaQwenImage3p5TextToImageRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedAlibabaQwenImage3p5TextToImageMethod {
  (
    request: WaveSpeedAlibabaQwenImage3p5TextToImageRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedAlibabaQwenImage3p5TextToImageRequestSchema;
}
export interface WaveSpeedAlibabaQwenImage3p5Namespace {
  edit: WaveSpeedAlibabaQwenImage3p5EditMethod;
  textToImage: WaveSpeedAlibabaQwenImage3p5TextToImageMethod;
}
export interface WaveSpeedAlibabaNamespace {
  wan3p0: WaveSpeedAlibabaWan3p0Namespace;
  wan3p0Prime: WaveSpeedAlibabaWan3p0PrimeNamespace;
  happyhorse1p1: WaveSpeedAlibabaHappyhorse1p1Namespace;
  happyhorse1p0: WaveSpeedAlibabaHappyhorse1p0Namespace;
  happywan: WaveSpeedAlibabaHappywanNamespace;
  happywanPrime: WaveSpeedAlibabaHappywanPrimeNamespace;
  wan2p7: WaveSpeedAlibabaWan2p7Namespace;
  qwenAudio4: WaveSpeedAlibabaQwenAudio4Namespace;
  qwenImage3p5: WaveSpeedAlibabaQwenImage3p5Namespace;
}

export type WaveSpeedHeygenVideo1p0TextToVideoRequest = z.input<
  typeof WaveSpeedHeygenVideo1p0TextToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedHeygenVideo1p0TextToVideoMethod {
  (
    request: WaveSpeedHeygenVideo1p0TextToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedHeygenVideo1p0TextToVideoRequestSchema;
}
export type WaveSpeedHeygenVideo1p0ImageToVideoRequest = z.input<
  typeof WaveSpeedHeygenVideo1p0ImageToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedHeygenVideo1p0ImageToVideoMethod {
  (
    request: WaveSpeedHeygenVideo1p0ImageToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedHeygenVideo1p0ImageToVideoRequestSchema;
}
export type WaveSpeedHeygenVideo1p0ReferenceToVideoRequest = z.input<
  typeof WaveSpeedHeygenVideo1p0ReferenceToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedHeygenVideo1p0ReferenceToVideoMethod {
  (
    request: WaveSpeedHeygenVideo1p0ReferenceToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedHeygenVideo1p0ReferenceToVideoRequestSchema;
}
export interface WaveSpeedHeygenVideo1p0Namespace {
  textToVideo: WaveSpeedHeygenVideo1p0TextToVideoMethod;
  imageToVideo: WaveSpeedHeygenVideo1p0ImageToVideoMethod;
  referenceToVideo: WaveSpeedHeygenVideo1p0ReferenceToVideoMethod;
}
export type WaveSpeedHeygenVoiceRequest = z.input<
  typeof WaveSpeedHeygenVoiceRequestSchema
>;
export type WaveSpeedHeygenVoiceTurboRequest = z.input<
  typeof WaveSpeedHeygenVoiceTurboRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedHeygenVoiceTurboMethod {
  (
    request: WaveSpeedHeygenVoiceTurboRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedHeygenVoiceTurboRequestSchema;
}

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedHeygenVoiceNamespace {
  (
    request: WaveSpeedHeygenVoiceRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedHeygenVoiceRequestSchema;
  turbo: WaveSpeedHeygenVoiceTurboMethod;
}
export interface WaveSpeedHeygenNamespace {
  video1p0: WaveSpeedHeygenVideo1p0Namespace;
  voice: WaveSpeedHeygenVoiceNamespace;
}

export type WaveSpeedMinimaxH3TextToVideoRequest = z.input<
  typeof WaveSpeedMinimaxH3TextToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedMinimaxH3TextToVideoMethod {
  (
    request: WaveSpeedMinimaxH3TextToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedMinimaxH3TextToVideoRequestSchema;
}
export type WaveSpeedMinimaxH3ImageToVideoRequest = z.input<
  typeof WaveSpeedMinimaxH3ImageToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedMinimaxH3ImageToVideoMethod {
  (
    request: WaveSpeedMinimaxH3ImageToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedMinimaxH3ImageToVideoRequestSchema;
}
export type WaveSpeedMinimaxH3ReferenceToVideoRequest = z.input<
  typeof WaveSpeedMinimaxH3ReferenceToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedMinimaxH3ReferenceToVideoMethod {
  (
    request: WaveSpeedMinimaxH3ReferenceToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedMinimaxH3ReferenceToVideoRequestSchema;
}
export interface WaveSpeedMinimaxH3Namespace {
  textToVideo: WaveSpeedMinimaxH3TextToVideoMethod;
  imageToVideo: WaveSpeedMinimaxH3ImageToVideoMethod;
  referenceToVideo: WaveSpeedMinimaxH3ReferenceToVideoMethod;
}
export type WaveSpeedMinimaxH3HighspeedTextToVideoRequest = z.input<
  typeof WaveSpeedMinimaxH3HighspeedTextToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedMinimaxH3HighspeedTextToVideoMethod {
  (
    request: WaveSpeedMinimaxH3HighspeedTextToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedMinimaxH3HighspeedTextToVideoRequestSchema;
}
export type WaveSpeedMinimaxH3HighspeedImageToVideoRequest = z.input<
  typeof WaveSpeedMinimaxH3HighspeedImageToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedMinimaxH3HighspeedImageToVideoMethod {
  (
    request: WaveSpeedMinimaxH3HighspeedImageToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedMinimaxH3HighspeedImageToVideoRequestSchema;
}
export type WaveSpeedMinimaxH3HighspeedReferenceToVideoRequest = z.input<
  typeof WaveSpeedMinimaxH3HighspeedReferenceToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedMinimaxH3HighspeedReferenceToVideoMethod {
  (
    request: WaveSpeedMinimaxH3HighspeedReferenceToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedMinimaxH3HighspeedReferenceToVideoRequestSchema;
}
export interface WaveSpeedMinimaxH3HighspeedNamespace {
  textToVideo: WaveSpeedMinimaxH3HighspeedTextToVideoMethod;
  imageToVideo: WaveSpeedMinimaxH3HighspeedImageToVideoMethod;
  referenceToVideo: WaveSpeedMinimaxH3HighspeedReferenceToVideoMethod;
}
export type WaveSpeedMinimaxH3LiteTextToVideoRequest = z.input<
  typeof WaveSpeedMinimaxH3LiteTextToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedMinimaxH3LiteTextToVideoMethod {
  (
    request: WaveSpeedMinimaxH3LiteTextToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedMinimaxH3LiteTextToVideoRequestSchema;
}
export type WaveSpeedMinimaxH3LiteImageToVideoRequest = z.input<
  typeof WaveSpeedMinimaxH3LiteImageToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedMinimaxH3LiteImageToVideoMethod {
  (
    request: WaveSpeedMinimaxH3LiteImageToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedMinimaxH3LiteImageToVideoRequestSchema;
}
export type WaveSpeedMinimaxH3LiteReferenceToVideoRequest = z.input<
  typeof WaveSpeedMinimaxH3LiteReferenceToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedMinimaxH3LiteReferenceToVideoMethod {
  (
    request: WaveSpeedMinimaxH3LiteReferenceToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedMinimaxH3LiteReferenceToVideoRequestSchema;
}
export interface WaveSpeedMinimaxH3LiteNamespace {
  textToVideo: WaveSpeedMinimaxH3LiteTextToVideoMethod;
  imageToVideo: WaveSpeedMinimaxH3LiteImageToVideoMethod;
  referenceToVideo: WaveSpeedMinimaxH3LiteReferenceToVideoMethod;
}
export interface WaveSpeedMinimaxNamespace {
  h3: WaveSpeedMinimaxH3Namespace;
  h3Highspeed: WaveSpeedMinimaxH3HighspeedNamespace;
  h3Lite: WaveSpeedMinimaxH3LiteNamespace;
}

export type WaveSpeedBytedanceSeedance2p5TextToVideoRequest = z.input<
  typeof WaveSpeedBytedanceSeedance2p5TextToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedBytedanceSeedance2p5TextToVideoMethod {
  (
    request: WaveSpeedBytedanceSeedance2p5TextToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedBytedanceSeedance2p5TextToVideoRequestSchema;
}
export type WaveSpeedBytedanceSeedance2p5ImageToVideoRequest = z.input<
  typeof WaveSpeedBytedanceSeedance2p5ImageToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedBytedanceSeedance2p5ImageToVideoMethod {
  (
    request: WaveSpeedBytedanceSeedance2p5ImageToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedBytedanceSeedance2p5ImageToVideoRequestSchema;
}
export type WaveSpeedBytedanceSeedance2p5VideoEditRequest = z.input<
  typeof WaveSpeedBytedanceSeedance2p5VideoEditRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedBytedanceSeedance2p5VideoEditMethod {
  (
    request: WaveSpeedBytedanceSeedance2p5VideoEditRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedBytedanceSeedance2p5VideoEditRequestSchema;
}
export type WaveSpeedBytedanceSeedance2p5ReferenceToVideoRequest = z.input<
  typeof WaveSpeedBytedanceSeedance2p5ReferenceToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedBytedanceSeedance2p5ReferenceToVideoMethod {
  (
    request: WaveSpeedBytedanceSeedance2p5ReferenceToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedBytedanceSeedance2p5ReferenceToVideoRequestSchema;
}
export interface WaveSpeedBytedanceSeedance2p5Namespace {
  textToVideo: WaveSpeedBytedanceSeedance2p5TextToVideoMethod;
  imageToVideo: WaveSpeedBytedanceSeedance2p5ImageToVideoMethod;
  videoEdit: WaveSpeedBytedanceSeedance2p5VideoEditMethod;
  referenceToVideo: WaveSpeedBytedanceSeedance2p5ReferenceToVideoMethod;
}
export type WaveSpeedBytedanceSeedance2p5FlashImageToVideoRequest = z.input<
  typeof WaveSpeedBytedanceSeedance2p5FlashImageToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedBytedanceSeedance2p5FlashImageToVideoMethod {
  (
    request: WaveSpeedBytedanceSeedance2p5FlashImageToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedBytedanceSeedance2p5FlashImageToVideoRequestSchema;
}
export type WaveSpeedBytedanceSeedance2p5FlashImageToVideoSpicyRequest =
  z.input<
    typeof WaveSpeedBytedanceSeedance2p5FlashImageToVideoSpicyRequestSchema
  >;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedBytedanceSeedance2p5FlashImageToVideoSpicyMethod {
  (
    request: WaveSpeedBytedanceSeedance2p5FlashImageToVideoSpicyRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedBytedanceSeedance2p5FlashImageToVideoSpicyRequestSchema;
}
export type WaveSpeedBytedanceSeedance2p5FlashImageToVideoTurboRequest =
  z.input<
    typeof WaveSpeedBytedanceSeedance2p5FlashImageToVideoTurboRequestSchema
  >;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedBytedanceSeedance2p5FlashImageToVideoTurboMethod {
  (
    request: WaveSpeedBytedanceSeedance2p5FlashImageToVideoTurboRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedBytedanceSeedance2p5FlashImageToVideoTurboRequestSchema;
}
export type WaveSpeedBytedanceSeedance2p5FlashMotionControlRequest = z.input<
  typeof WaveSpeedBytedanceSeedance2p5FlashMotionControlRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedBytedanceSeedance2p5FlashMotionControlMethod {
  (
    request: WaveSpeedBytedanceSeedance2p5FlashMotionControlRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedBytedanceSeedance2p5FlashMotionControlRequestSchema;
}
export type WaveSpeedBytedanceSeedance2p5FlashReferenceToVideoRequest = z.input<
  typeof WaveSpeedBytedanceSeedance2p5FlashReferenceToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedBytedanceSeedance2p5FlashReferenceToVideoMethod {
  (
    request: WaveSpeedBytedanceSeedance2p5FlashReferenceToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedBytedanceSeedance2p5FlashReferenceToVideoRequestSchema;
}
export interface WaveSpeedBytedanceSeedance2p5FlashNamespace {
  imageToVideo: WaveSpeedBytedanceSeedance2p5FlashImageToVideoMethod;
  imageToVideoSpicy: WaveSpeedBytedanceSeedance2p5FlashImageToVideoSpicyMethod;
  imageToVideoTurbo: WaveSpeedBytedanceSeedance2p5FlashImageToVideoTurboMethod;
  motionControl: WaveSpeedBytedanceSeedance2p5FlashMotionControlMethod;
  referenceToVideo: WaveSpeedBytedanceSeedance2p5FlashReferenceToVideoMethod;
}
export type WaveSpeedBytedanceSeedance2p6ImageToVideoRequest = z.input<
  typeof WaveSpeedBytedanceSeedance2p6ImageToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedBytedanceSeedance2p6ImageToVideoMethod {
  (
    request: WaveSpeedBytedanceSeedance2p6ImageToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedBytedanceSeedance2p6ImageToVideoRequestSchema;
}
export type WaveSpeedBytedanceSeedance2p6ReferenceToVideoRequest = z.input<
  typeof WaveSpeedBytedanceSeedance2p6ReferenceToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedBytedanceSeedance2p6ReferenceToVideoMethod {
  (
    request: WaveSpeedBytedanceSeedance2p6ReferenceToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedBytedanceSeedance2p6ReferenceToVideoRequestSchema;
}
export type WaveSpeedBytedanceSeedance2p6VideoEditRequest = z.input<
  typeof WaveSpeedBytedanceSeedance2p6VideoEditRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedBytedanceSeedance2p6VideoEditMethod {
  (
    request: WaveSpeedBytedanceSeedance2p6VideoEditRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedBytedanceSeedance2p6VideoEditRequestSchema;
}
export type WaveSpeedBytedanceSeedance2p6VideoExtendRequest = z.input<
  typeof WaveSpeedBytedanceSeedance2p6VideoExtendRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedBytedanceSeedance2p6VideoExtendMethod {
  (
    request: WaveSpeedBytedanceSeedance2p6VideoExtendRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedBytedanceSeedance2p6VideoExtendRequestSchema;
}
export type WaveSpeedBytedanceSeedance2p6TextToVideoRequest = z.input<
  typeof WaveSpeedBytedanceSeedance2p6TextToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedBytedanceSeedance2p6TextToVideoMethod {
  (
    request: WaveSpeedBytedanceSeedance2p6TextToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedBytedanceSeedance2p6TextToVideoRequestSchema;
}
export interface WaveSpeedBytedanceSeedance2p6Namespace {
  imageToVideo: WaveSpeedBytedanceSeedance2p6ImageToVideoMethod;
  referenceToVideo: WaveSpeedBytedanceSeedance2p6ReferenceToVideoMethod;
  videoEdit: WaveSpeedBytedanceSeedance2p6VideoEditMethod;
  videoExtend: WaveSpeedBytedanceSeedance2p6VideoExtendMethod;
  textToVideo: WaveSpeedBytedanceSeedance2p6TextToVideoMethod;
}
export type WaveSpeedBytedanceSeedance2p6FlashImageToVideoRequest = z.input<
  typeof WaveSpeedBytedanceSeedance2p6FlashImageToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedBytedanceSeedance2p6FlashImageToVideoMethod {
  (
    request: WaveSpeedBytedanceSeedance2p6FlashImageToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedBytedanceSeedance2p6FlashImageToVideoRequestSchema;
}
export type WaveSpeedBytedanceSeedance2p6FlashReferenceToVideoRequest = z.input<
  typeof WaveSpeedBytedanceSeedance2p6FlashReferenceToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedBytedanceSeedance2p6FlashReferenceToVideoMethod {
  (
    request: WaveSpeedBytedanceSeedance2p6FlashReferenceToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedBytedanceSeedance2p6FlashReferenceToVideoRequestSchema;
}
export type WaveSpeedBytedanceSeedance2p6FlashVideoEditRequest = z.input<
  typeof WaveSpeedBytedanceSeedance2p6FlashVideoEditRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedBytedanceSeedance2p6FlashVideoEditMethod {
  (
    request: WaveSpeedBytedanceSeedance2p6FlashVideoEditRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedBytedanceSeedance2p6FlashVideoEditRequestSchema;
}
export type WaveSpeedBytedanceSeedance2p6FlashVideoExtendRequest = z.input<
  typeof WaveSpeedBytedanceSeedance2p6FlashVideoExtendRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedBytedanceSeedance2p6FlashVideoExtendMethod {
  (
    request: WaveSpeedBytedanceSeedance2p6FlashVideoExtendRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedBytedanceSeedance2p6FlashVideoExtendRequestSchema;
}
export type WaveSpeedBytedanceSeedance2p6FlashTextToVideoRequest = z.input<
  typeof WaveSpeedBytedanceSeedance2p6FlashTextToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedBytedanceSeedance2p6FlashTextToVideoMethod {
  (
    request: WaveSpeedBytedanceSeedance2p6FlashTextToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedBytedanceSeedance2p6FlashTextToVideoRequestSchema;
}
export interface WaveSpeedBytedanceSeedance2p6FlashNamespace {
  imageToVideo: WaveSpeedBytedanceSeedance2p6FlashImageToVideoMethod;
  referenceToVideo: WaveSpeedBytedanceSeedance2p6FlashReferenceToVideoMethod;
  videoEdit: WaveSpeedBytedanceSeedance2p6FlashVideoEditMethod;
  videoExtend: WaveSpeedBytedanceSeedance2p6FlashVideoExtendMethod;
  textToVideo: WaveSpeedBytedanceSeedance2p6FlashTextToVideoMethod;
}
export type WaveSpeedBytedanceSeedance2p0TextToVideoRequest = z.input<
  typeof WaveSpeedBytedanceSeedance2p0TextToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedBytedanceSeedance2p0TextToVideoMethod {
  (
    request: WaveSpeedBytedanceSeedance2p0TextToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedBytedanceSeedance2p0TextToVideoRequestSchema;
}
export type WaveSpeedBytedanceSeedance2p0ImageToVideoRequest = z.input<
  typeof WaveSpeedBytedanceSeedance2p0ImageToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedBytedanceSeedance2p0ImageToVideoMethod {
  (
    request: WaveSpeedBytedanceSeedance2p0ImageToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedBytedanceSeedance2p0ImageToVideoRequestSchema;
}
export type WaveSpeedBytedanceSeedance2p0VideoEditRequest = z.input<
  typeof WaveSpeedBytedanceSeedance2p0VideoEditRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedBytedanceSeedance2p0VideoEditMethod {
  (
    request: WaveSpeedBytedanceSeedance2p0VideoEditRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedBytedanceSeedance2p0VideoEditRequestSchema;
}
export type WaveSpeedBytedanceSeedance2p0ReferenceToVideoRequest = z.input<
  typeof WaveSpeedBytedanceSeedance2p0ReferenceToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedBytedanceSeedance2p0ReferenceToVideoMethod {
  (
    request: WaveSpeedBytedanceSeedance2p0ReferenceToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedBytedanceSeedance2p0ReferenceToVideoRequestSchema;
}
export interface WaveSpeedBytedanceSeedance2p0Namespace {
  textToVideo: WaveSpeedBytedanceSeedance2p0TextToVideoMethod;
  imageToVideo: WaveSpeedBytedanceSeedance2p0ImageToVideoMethod;
  videoEdit: WaveSpeedBytedanceSeedance2p0VideoEditMethod;
  referenceToVideo: WaveSpeedBytedanceSeedance2p0ReferenceToVideoMethod;
}
export type WaveSpeedBytedanceSeedreamV5p5EditRequest = z.input<
  typeof WaveSpeedBytedanceSeedreamV5p5EditRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedBytedanceSeedreamV5p5EditMethod {
  (
    request: WaveSpeedBytedanceSeedreamV5p5EditRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedBytedanceSeedreamV5p5EditRequestSchema;
}
export type WaveSpeedBytedanceSeedreamV5p5LayerDecompositionRequest = z.input<
  typeof WaveSpeedBytedanceSeedreamV5p5LayerDecompositionRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedBytedanceSeedreamV5p5LayerDecompositionMethod {
  (
    request: WaveSpeedBytedanceSeedreamV5p5LayerDecompositionRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedBytedanceSeedreamV5p5LayerDecompositionRequestSchema;
}
export interface WaveSpeedBytedanceSeedreamV5p5Namespace {
  edit: WaveSpeedBytedanceSeedreamV5p5EditMethod;
  layerDecomposition: WaveSpeedBytedanceSeedreamV5p5LayerDecompositionMethod;
}
export type WaveSpeedBytedanceSeedreamV5p5Request = z.input<
  typeof WaveSpeedBytedanceSeedreamV5p5RequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedBytedanceSeedreamV5p5Method extends WaveSpeedBytedanceSeedreamV5p5Namespace {
  (
    request: WaveSpeedBytedanceSeedreamV5p5Request,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedBytedanceSeedreamV5p5RequestSchema;
}
export interface WaveSpeedBytedanceNamespace {
  seedance2p6: WaveSpeedBytedanceSeedance2p6Namespace;
  seedance2p6Flash: WaveSpeedBytedanceSeedance2p6FlashNamespace;
  seedance2p5: WaveSpeedBytedanceSeedance2p5Namespace;
  seedance2p5Flash: WaveSpeedBytedanceSeedance2p5FlashNamespace;
  seedance2p0: WaveSpeedBytedanceSeedance2p0Namespace;
  seedreamV5p5: WaveSpeedBytedanceSeedreamV5p5Method;
}

export type WaveSpeedBlackForestLabsFlux3TextToVideoRequest = z.input<
  typeof WaveSpeedBlackForestLabsFlux3TextToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedBlackForestLabsFlux3TextToVideoMethod {
  (
    request: WaveSpeedBlackForestLabsFlux3TextToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedBlackForestLabsFlux3TextToVideoRequestSchema;
}
export type WaveSpeedBlackForestLabsFlux3ImageToVideoRequest = z.input<
  typeof WaveSpeedBlackForestLabsFlux3ImageToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedBlackForestLabsFlux3ImageToVideoMethod {
  (
    request: WaveSpeedBlackForestLabsFlux3ImageToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedBlackForestLabsFlux3ImageToVideoRequestSchema;
}
export interface WaveSpeedBlackForestLabsFlux3Namespace {
  textToVideo: WaveSpeedBlackForestLabsFlux3TextToVideoMethod;
  imageToVideo: WaveSpeedBlackForestLabsFlux3ImageToVideoMethod;
}
export type WaveSpeedBlackForestLabsFlux3p1ImageBox = z.input<
  typeof WaveSpeedBlackForestLabsFlux3p1ImageBoxSchema
>;
export type WaveSpeedBlackForestLabsFlux3p1ImageBoundingBox = z.input<
  typeof WaveSpeedBlackForestLabsFlux3p1ImageBoundingBoxSchema
>;
export type WaveSpeedBlackForestLabsFlux3p1ImageTextToImageRequest = z.input<
  typeof WaveSpeedBlackForestLabsFlux3p1ImageTextToImageRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedBlackForestLabsFlux3p1ImageTextToImageMethod {
  (
    request: WaveSpeedBlackForestLabsFlux3p1ImageTextToImageRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedBlackForestLabsFlux3p1ImageTextToImageRequestSchema;
}
export type WaveSpeedBlackForestLabsFlux3p1ImageEditBoundingBox = z.input<
  typeof WaveSpeedBlackForestLabsFlux3p1ImageEditBoundingBoxSchema
>;
export type WaveSpeedBlackForestLabsFlux3p1ImageEditRequest = z.input<
  typeof WaveSpeedBlackForestLabsFlux3p1ImageEditRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedBlackForestLabsFlux3p1ImageEditMethod {
  (
    request: WaveSpeedBlackForestLabsFlux3p1ImageEditRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedBlackForestLabsFlux3p1ImageEditRequestSchema;
}
export interface WaveSpeedBlackForestLabsFlux3p1ImageNamespace {
  textToImage: WaveSpeedBlackForestLabsFlux3p1ImageTextToImageMethod;
  edit: WaveSpeedBlackForestLabsFlux3p1ImageEditMethod;
}
export type WaveSpeedBlackForestLabsFlux3p1VideoVideoEditRequest = z.input<
  typeof WaveSpeedBlackForestLabsFlux3p1VideoVideoEditRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedBlackForestLabsFlux3p1VideoVideoEditMethod {
  (
    request: WaveSpeedBlackForestLabsFlux3p1VideoVideoEditRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedBlackForestLabsFlux3p1VideoVideoEditRequestSchema;
}
export type WaveSpeedBlackForestLabsFlux3p1VideoImageToVideoRequest = z.input<
  typeof WaveSpeedBlackForestLabsFlux3p1VideoImageToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedBlackForestLabsFlux3p1VideoImageToVideoMethod {
  (
    request: WaveSpeedBlackForestLabsFlux3p1VideoImageToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedBlackForestLabsFlux3p1VideoImageToVideoRequestSchema;
}
export type WaveSpeedBlackForestLabsFlux3p1VideoReferenceToVideoRequest =
  z.input<
    typeof WaveSpeedBlackForestLabsFlux3p1VideoReferenceToVideoRequestSchema
  >;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedBlackForestLabsFlux3p1VideoReferenceToVideoMethod {
  (
    request: WaveSpeedBlackForestLabsFlux3p1VideoReferenceToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedBlackForestLabsFlux3p1VideoReferenceToVideoRequestSchema;
}
export type WaveSpeedBlackForestLabsFlux3p1VideoTextToVideoRequest = z.input<
  typeof WaveSpeedBlackForestLabsFlux3p1VideoTextToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedBlackForestLabsFlux3p1VideoTextToVideoMethod {
  (
    request: WaveSpeedBlackForestLabsFlux3p1VideoTextToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedBlackForestLabsFlux3p1VideoTextToVideoRequestSchema;
}
export interface WaveSpeedBlackForestLabsFlux3p1VideoNamespace {
  imageToVideo: WaveSpeedBlackForestLabsFlux3p1VideoImageToVideoMethod;
  referenceToVideo: WaveSpeedBlackForestLabsFlux3p1VideoReferenceToVideoMethod;
  textToVideo: WaveSpeedBlackForestLabsFlux3p1VideoTextToVideoMethod;
  videoEdit: WaveSpeedBlackForestLabsFlux3p1VideoVideoEditMethod;
}
export interface WaveSpeedBlackForestLabsNamespace {
  flux3: WaveSpeedBlackForestLabsFlux3Namespace;
  flux3p1Image: WaveSpeedBlackForestLabsFlux3p1ImageNamespace;
  flux3p1Video: WaveSpeedBlackForestLabsFlux3p1VideoNamespace;
}

export type WaveSpeedGoogleGeminiOmni1p1FlashTextToVideoRequest = z.input<
  typeof WaveSpeedGoogleGeminiOmni1p1FlashTextToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedGoogleGeminiOmni1p1FlashTextToVideoMethod {
  (
    request: WaveSpeedGoogleGeminiOmni1p1FlashTextToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedGoogleGeminiOmni1p1FlashTextToVideoRequestSchema;
}
export type WaveSpeedGoogleGeminiOmni1p1FlashImageToVideoRequest = z.input<
  typeof WaveSpeedGoogleGeminiOmni1p1FlashImageToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedGoogleGeminiOmni1p1FlashImageToVideoMethod {
  (
    request: WaveSpeedGoogleGeminiOmni1p1FlashImageToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedGoogleGeminiOmni1p1FlashImageToVideoRequestSchema;
}
export type WaveSpeedGoogleGeminiOmni1p1FlashVideoEditRequest = z.input<
  typeof WaveSpeedGoogleGeminiOmni1p1FlashVideoEditRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedGoogleGeminiOmni1p1FlashVideoEditMethod {
  (
    request: WaveSpeedGoogleGeminiOmni1p1FlashVideoEditRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedGoogleGeminiOmni1p1FlashVideoEditRequestSchema;
}
export type WaveSpeedGoogleGeminiOmni1p2FlashTextToVideoRequest = z.input<
  typeof WaveSpeedGoogleGeminiOmni1p2FlashTextToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedGoogleGeminiOmni1p2FlashTextToVideoMethod {
  (
    request: WaveSpeedGoogleGeminiOmni1p2FlashTextToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedGoogleGeminiOmni1p2FlashTextToVideoRequestSchema;
}
export type WaveSpeedGoogleGeminiOmni1p2FlashVideoEditRequest = z.input<
  typeof WaveSpeedGoogleGeminiOmni1p2FlashVideoEditRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedGoogleGeminiOmni1p2FlashVideoEditMethod {
  (
    request: WaveSpeedGoogleGeminiOmni1p2FlashVideoEditRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedGoogleGeminiOmni1p2FlashVideoEditRequestSchema;
}
export type WaveSpeedGoogleGeminiOmni1p2FlashReferenceToVideoRequest = z.input<
  typeof WaveSpeedGoogleGeminiOmni1p2FlashReferenceToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedGoogleGeminiOmni1p2FlashReferenceToVideoMethod {
  (
    request: WaveSpeedGoogleGeminiOmni1p2FlashReferenceToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedGoogleGeminiOmni1p2FlashReferenceToVideoRequestSchema;
}
export interface WaveSpeedGoogleGeminiOmni1p2FlashNamespace {
  textToVideo: WaveSpeedGoogleGeminiOmni1p2FlashTextToVideoMethod;
  videoEdit: WaveSpeedGoogleGeminiOmni1p2FlashVideoEditMethod;
  referenceToVideo: WaveSpeedGoogleGeminiOmni1p2FlashReferenceToVideoMethod;
}
export type WaveSpeedGoogleGeminiOmni1p1FlashReferenceToVideoRequest = z.input<
  typeof WaveSpeedGoogleGeminiOmni1p1FlashReferenceToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedGoogleGeminiOmni1p1FlashReferenceToVideoMethod {
  (
    request: WaveSpeedGoogleGeminiOmni1p1FlashReferenceToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedGoogleGeminiOmni1p1FlashReferenceToVideoRequestSchema;
}
export interface WaveSpeedGoogleGeminiOmni1p1FlashNamespace {
  textToVideo: WaveSpeedGoogleGeminiOmni1p1FlashTextToVideoMethod;
  imageToVideo: WaveSpeedGoogleGeminiOmni1p1FlashImageToVideoMethod;
  videoEdit: WaveSpeedGoogleGeminiOmni1p1FlashVideoEditMethod;
  referenceToVideo: WaveSpeedGoogleGeminiOmni1p1FlashReferenceToVideoMethod;
}
export type WaveSpeedGoogleNanoBanana2p1TextToImageRequest = z.input<
  typeof WaveSpeedGoogleNanoBanana2p1TextToImageRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedGoogleNanoBanana2p1TextToImageMethod {
  (
    request: WaveSpeedGoogleNanoBanana2p1TextToImageRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedGoogleNanoBanana2p1TextToImageRequestSchema;
}
export type WaveSpeedGoogleNanoBanana2p1EditRequest = z.input<
  typeof WaveSpeedGoogleNanoBanana2p1EditRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedGoogleNanoBanana2p1EditMethod {
  (
    request: WaveSpeedGoogleNanoBanana2p1EditRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedGoogleNanoBanana2p1EditRequestSchema;
}
export interface WaveSpeedGoogleNanoBanana2p1Namespace {
  edit: WaveSpeedGoogleNanoBanana2p1EditMethod;
  textToImage: WaveSpeedGoogleNanoBanana2p1TextToImageMethod;
}
export type WaveSpeedGoogleNanoBanana3TextToImageRequest = z.input<
  typeof WaveSpeedGoogleNanoBanana3TextToImageRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedGoogleNanoBanana3TextToImageMethod {
  (
    request: WaveSpeedGoogleNanoBanana3TextToImageRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedGoogleNanoBanana3TextToImageRequestSchema;
}
export type WaveSpeedGoogleNanoBanana3EditRequest = z.input<
  typeof WaveSpeedGoogleNanoBanana3EditRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedGoogleNanoBanana3EditMethod {
  (
    request: WaveSpeedGoogleNanoBanana3EditRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedGoogleNanoBanana3EditRequestSchema;
}
export type WaveSpeedGoogleNanoBanana3TextToVectorRequest = z.input<
  typeof WaveSpeedGoogleNanoBanana3TextToVectorRequestSchema
>;

/**
 * A model submit answers at once; poll `api.v3.predictions.result`, whose
 * completed `outputs` hold the URL of one SVG.
 */
export interface WaveSpeedGoogleNanoBanana3TextToVectorMethod {
  (
    request: WaveSpeedGoogleNanoBanana3TextToVectorRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedGoogleNanoBanana3TextToVectorRequestSchema;
}
export type WaveSpeedGoogleNanoBanana3LayerDecompositionRequest = z.input<
  typeof WaveSpeedGoogleNanoBanana3LayerDecompositionRequestSchema
>;

/**
 * A model submit answers at once; poll `api.v3.predictions.result`, whose
 * completed `outputs` hold one URL per layer, the background included.
 */
export interface WaveSpeedGoogleNanoBanana3LayerDecompositionMethod {
  (
    request: WaveSpeedGoogleNanoBanana3LayerDecompositionRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedGoogleNanoBanana3LayerDecompositionRequestSchema;
}
export type WaveSpeedGoogleNanoBanana3UpscaleRequest = z.input<
  typeof WaveSpeedGoogleNanoBanana3UpscaleRequestSchema
>;

/**
 * A model submit answers at once; poll `api.v3.predictions.result`, whose
 * completed `outputs` hold the URL of the upscaled image.
 */
export interface WaveSpeedGoogleNanoBanana3UpscaleMethod {
  (
    request: WaveSpeedGoogleNanoBanana3UpscaleRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedGoogleNanoBanana3UpscaleRequestSchema;
}
export interface WaveSpeedGoogleNanoBanana3Namespace {
  textToImage: WaveSpeedGoogleNanoBanana3TextToImageMethod;
  edit: WaveSpeedGoogleNanoBanana3EditMethod;
  textToVector: WaveSpeedGoogleNanoBanana3TextToVectorMethod;
  layerDecomposition: WaveSpeedGoogleNanoBanana3LayerDecompositionMethod;
  upscale: WaveSpeedGoogleNanoBanana3UpscaleMethod;
}
export type WaveSpeedGoogleLyria3ProMusicRequest = z.input<
  typeof WaveSpeedGoogleLyria3ProMusicRequestSchema
>;

/**
 * A model submit answers at once; poll `api.v3.predictions.result`, whose
 * completed `outputs` hold the URL of the generated music track.
 */
export interface WaveSpeedGoogleLyria3ProMusicMethod {
  (
    request: WaveSpeedGoogleLyria3ProMusicRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedGoogleLyria3ProMusicRequestSchema;
}
export interface WaveSpeedGoogleLyria3ProNamespace {
  music: WaveSpeedGoogleLyria3ProMusicMethod;
}
export type WaveSpeedGoogleLyria3p5MusicRequest = z.input<
  typeof WaveSpeedGoogleLyria3p5MusicRequestSchema
>;

/**
 * A model submit answers at once; poll `api.v3.predictions.result`, whose
 * completed `outputs` hold the URL of the generated song.
 */
export interface WaveSpeedGoogleLyria3p5MusicMethod {
  (
    request: WaveSpeedGoogleLyria3p5MusicRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedGoogleLyria3p5MusicRequestSchema;
}
export interface WaveSpeedGoogleLyria3p5Namespace {
  music: WaveSpeedGoogleLyria3p5MusicMethod;
}
export type WaveSpeedGoogleLyria4MusicRequest = z.input<
  typeof WaveSpeedGoogleLyria4MusicRequestSchema
>;

/**
 * A model submit answers at once; poll `api.v3.predictions.result`, whose
 * completed `outputs` hold the URL of the generated song.
 */
export interface WaveSpeedGoogleLyria4MusicMethod {
  (
    request: WaveSpeedGoogleLyria4MusicRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedGoogleLyria4MusicRequestSchema;
}
export interface WaveSpeedGoogleLyria4Namespace {
  music: WaveSpeedGoogleLyria4MusicMethod;
}
export type WaveSpeedGoogleGemini3p8FlashTextToSpeechRequest = z.input<
  typeof WaveSpeedGoogleGemini3p8FlashTextToSpeechRequestSchema
>;

/**
 * A model submit answers at once; poll `api.v3.predictions.result`, whose
 * completed `outputs` hold the URL of the synthesized speech audio.
 */
export interface WaveSpeedGoogleGemini3p8FlashTextToSpeechMethod {
  (
    request: WaveSpeedGoogleGemini3p8FlashTextToSpeechRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedGoogleGemini3p8FlashTextToSpeechRequestSchema;
}
export interface WaveSpeedGoogleGemini3p8FlashNamespace {
  textToSpeech: WaveSpeedGoogleGemini3p8FlashTextToSpeechMethod;
}
export interface WaveSpeedGoogleNamespace {
  geminiOmni1p1Flash: WaveSpeedGoogleGeminiOmni1p1FlashNamespace;
  geminiOmni1p2Flash: WaveSpeedGoogleGeminiOmni1p2FlashNamespace;
  nanoBanana2p1: WaveSpeedGoogleNanoBanana2p1Namespace;
  nanoBanana3: WaveSpeedGoogleNanoBanana3Namespace;
  lyria3Pro: WaveSpeedGoogleLyria3ProNamespace;
  lyria3p5: WaveSpeedGoogleLyria3p5Namespace;
  lyria4: WaveSpeedGoogleLyria4Namespace;
  gemini3p8Flash: WaveSpeedGoogleGemini3p8FlashNamespace;
}

export type WaveSpeedXAiGrokImagineVideoV1p5ImageToVideoRequest = z.input<
  typeof WaveSpeedXAiGrokImagineVideoV1p5ImageToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedXAiGrokImagineVideoV1p5ImageToVideoMethod {
  (
    request: WaveSpeedXAiGrokImagineVideoV1p5ImageToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedXAiGrokImagineVideoV1p5ImageToVideoRequestSchema;
}
export type WaveSpeedXAiGrokImagineVideoV1p5ReferenceToVideoRequest = z.input<
  typeof WaveSpeedXAiGrokImagineVideoV1p5ReferenceToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedXAiGrokImagineVideoV1p5ReferenceToVideoMethod {
  (
    request: WaveSpeedXAiGrokImagineVideoV1p5ReferenceToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedXAiGrokImagineVideoV1p5ReferenceToVideoRequestSchema;
}
export interface WaveSpeedXAiGrokImagineVideoV1p5Namespace {
  imageToVideo: WaveSpeedXAiGrokImagineVideoV1p5ImageToVideoMethod;
  referenceToVideo: WaveSpeedXAiGrokImagineVideoV1p5ReferenceToVideoMethod;
}
export type WaveSpeedXAiGrokImagineImageV2p0TextToImageRequest = z.input<
  typeof WaveSpeedXAiGrokImagineImageV2p0TextToImageRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedXAiGrokImagineImageV2p0TextToImageMethod {
  (
    request: WaveSpeedXAiGrokImagineImageV2p0TextToImageRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedXAiGrokImagineImageV2p0TextToImageRequestSchema;
}
export interface WaveSpeedXAiGrokImagineImageV2p0Namespace {
  textToImage: WaveSpeedXAiGrokImagineImageV2p0TextToImageMethod;
}
export interface WaveSpeedXAiNamespace {
  grokImagineVideoV1p5: WaveSpeedXAiGrokImagineVideoV1p5Namespace;
  grokImagineImageV2p0: WaveSpeedXAiGrokImagineImageV2p0Namespace;
}
export type WaveSpeedWavespeedAiMinimaxH3VideoEditRequest = z.input<
  typeof WaveSpeedWavespeedAiMinimaxH3VideoEditRequestSchema
>;

/**
 * WaveSpeed's open-weights MiniMax H3 (MiniMax's own minimax/h3 has no video
 * edit on WaveSpeed). A model submit answers at once; poll
 * `api.v3.predictions.result`.
 */
export interface WaveSpeedWavespeedAiMinimaxH3VideoEditMethod {
  (
    request: WaveSpeedWavespeedAiMinimaxH3VideoEditRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedWavespeedAiMinimaxH3VideoEditRequestSchema;
}
export type WaveSpeedWavespeedAiMinimaxH3ImageToVideoRequest = z.input<
  typeof WaveSpeedWavespeedAiMinimaxH3ImageToVideoRequestSchema
>;

/**
 * WaveSpeed's open-weights MiniMax H3 image-to-video. A model submit answers
 * at once; poll `api.v3.predictions.result`.
 */
export interface WaveSpeedWavespeedAiMinimaxH3ImageToVideoMethod {
  (
    request: WaveSpeedWavespeedAiMinimaxH3ImageToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedWavespeedAiMinimaxH3ImageToVideoRequestSchema;
}
export type WaveSpeedWavespeedAiMinimaxH3TextToVideoRequest = z.input<
  typeof WaveSpeedWavespeedAiMinimaxH3TextToVideoRequestSchema
>;

/**
 * WaveSpeed's open-weights MiniMax H3 text-to-video. A model submit answers at
 * once; poll `api.v3.predictions.result`.
 */
export interface WaveSpeedWavespeedAiMinimaxH3TextToVideoMethod {
  (
    request: WaveSpeedWavespeedAiMinimaxH3TextToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedWavespeedAiMinimaxH3TextToVideoRequestSchema;
}
export type WaveSpeedWavespeedAiMinimaxH3ReferenceToVideoRequest = z.input<
  typeof WaveSpeedWavespeedAiMinimaxH3ReferenceToVideoRequestSchema
>;

/**
 * WaveSpeed's open-weights MiniMax H3 reference-to-video. A model submit
 * answers at once; poll `api.v3.predictions.result`.
 */
export interface WaveSpeedWavespeedAiMinimaxH3ReferenceToVideoMethod {
  (
    request: WaveSpeedWavespeedAiMinimaxH3ReferenceToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedWavespeedAiMinimaxH3ReferenceToVideoRequestSchema;
}
export interface WaveSpeedWavespeedAiMinimaxH3Namespace {
  videoEdit: WaveSpeedWavespeedAiMinimaxH3VideoEditMethod;
  imageToVideo: WaveSpeedWavespeedAiMinimaxH3ImageToVideoMethod;
  textToVideo: WaveSpeedWavespeedAiMinimaxH3TextToVideoMethod;
  referenceToVideo: WaveSpeedWavespeedAiMinimaxH3ReferenceToVideoMethod;
}
export type WaveSpeedWavespeedAiMinimaxH3SingularityImageToVideoRequest =
  z.input<
    typeof WaveSpeedWavespeedAiMinimaxH3SingularityImageToVideoRequestSchema
  >;

/**
 * WaveSpeed's open-weights MiniMax H3 Singularity image-to-video. A model
 * submit answers at once; poll `api.v3.predictions.result`.
 */
export interface WaveSpeedWavespeedAiMinimaxH3SingularityImageToVideoMethod {
  (
    request: WaveSpeedWavespeedAiMinimaxH3SingularityImageToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedWavespeedAiMinimaxH3SingularityImageToVideoRequestSchema;
}
export type WaveSpeedWavespeedAiMinimaxH3SingularityReferenceToVideoRequest =
  z.input<
    typeof WaveSpeedWavespeedAiMinimaxH3SingularityReferenceToVideoRequestSchema
  >;

/**
 * WaveSpeed's open-weights MiniMax H3 Singularity reference-to-video. A model
 * submit answers at once; poll `api.v3.predictions.result`.
 */
export interface WaveSpeedWavespeedAiMinimaxH3SingularityReferenceToVideoMethod {
  (
    request: WaveSpeedWavespeedAiMinimaxH3SingularityReferenceToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedWavespeedAiMinimaxH3SingularityReferenceToVideoRequestSchema;
}
export interface WaveSpeedWavespeedAiMinimaxH3SingularityNamespace {
  imageToVideo: WaveSpeedWavespeedAiMinimaxH3SingularityImageToVideoMethod;
  referenceToVideo: WaveSpeedWavespeedAiMinimaxH3SingularityReferenceToVideoMethod;
}
export interface WaveSpeedWavespeedAiNamespace {
  minimaxH3: WaveSpeedWavespeedAiMinimaxH3Namespace;
  minimaxH3Singularity: WaveSpeedWavespeedAiMinimaxH3SingularityNamespace;
}

export interface WaveSpeedPredictionsNamespace {
  /** Poll at least 2 s apart until `data.status` is terminal. */
  result(
    id: string,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
}
export type WaveSpeedRunwaymlAleph2Request = z.input<
  typeof WaveSpeedRunwaymlAleph2RequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedRunwaymlAleph2Method {
  (
    request: WaveSpeedRunwaymlAleph2Request,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedRunwaymlAleph2RequestSchema;
}
export interface WaveSpeedRunwaymlNamespace {
  aleph2: WaveSpeedRunwaymlAleph2Method;
}
export type WaveSpeedKwaivgiKlingVideoO3ProVideoEditRequest = z.input<
  typeof WaveSpeedKwaivgiKlingVideoO3ProVideoEditRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedKwaivgiKlingVideoO3ProVideoEditMethod {
  (
    request: WaveSpeedKwaivgiKlingVideoO3ProVideoEditRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedKwaivgiKlingVideoO3ProVideoEditRequestSchema;
}
export interface WaveSpeedKwaivgiKlingVideoO3ProNamespace {
  videoEdit: WaveSpeedKwaivgiKlingVideoO3ProVideoEditMethod;
}
export type WaveSpeedKwaivgiKlingImageV4p0EditRequest = z.input<
  typeof WaveSpeedKwaivgiKlingImageV4p0EditRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedKwaivgiKlingImageV4p0EditMethod {
  (
    request: WaveSpeedKwaivgiKlingImageV4p0EditRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedKwaivgiKlingImageV4p0EditRequestSchema;
}
export type WaveSpeedKwaivgiKlingImageV4p0ImageSetRequest = z.input<
  typeof WaveSpeedKwaivgiKlingImageV4p0ImageSetRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedKwaivgiKlingImageV4p0ImageSetMethod {
  (
    request: WaveSpeedKwaivgiKlingImageV4p0ImageSetRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedKwaivgiKlingImageV4p0ImageSetRequestSchema;
}
export type WaveSpeedKwaivgiKlingImageV4p0LongImageRequest = z.input<
  typeof WaveSpeedKwaivgiKlingImageV4p0LongImageRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedKwaivgiKlingImageV4p0LongImageMethod {
  (
    request: WaveSpeedKwaivgiKlingImageV4p0LongImageRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedKwaivgiKlingImageV4p0LongImageRequestSchema;
}
export interface WaveSpeedKwaivgiKlingImageV4p0Namespace {
  edit: WaveSpeedKwaivgiKlingImageV4p0EditMethod;
  imageSet: WaveSpeedKwaivgiKlingImageV4p0ImageSetMethod;
  longImage: WaveSpeedKwaivgiKlingImageV4p0LongImageMethod;
  textToImage: WaveSpeedKwaivgiKlingImageV4p0TextToImageMethod;
}
export type WaveSpeedKwaivgiKlingImageV4p0TextToImageRequest = z.input<
  typeof WaveSpeedKwaivgiKlingImageV4p0TextToImageRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedKwaivgiKlingImageV4p0TextToImageMethod {
  (
    request: WaveSpeedKwaivgiKlingImageV4p0TextToImageRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedKwaivgiKlingImageV4p0TextToImageRequestSchema;
}
export type WaveSpeedKwaivgiKlingV4p0ImageToVideoRequest = z.input<
  typeof WaveSpeedKwaivgiKlingV4p0ImageToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedKwaivgiKlingV4p0ImageToVideoMethod {
  (
    request: WaveSpeedKwaivgiKlingV4p0ImageToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedKwaivgiKlingV4p0ImageToVideoRequestSchema;
}
export type WaveSpeedKwaivgiKlingV4p0VideoExtendRequest = z.input<
  typeof WaveSpeedKwaivgiKlingV4p0VideoExtendRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedKwaivgiKlingV4p0VideoExtendMethod {
  (
    request: WaveSpeedKwaivgiKlingV4p0VideoExtendRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedKwaivgiKlingV4p0VideoExtendRequestSchema;
}
export type WaveSpeedKwaivgiKlingV4p0VideoEditRequest = z.input<
  typeof WaveSpeedKwaivgiKlingV4p0VideoEditRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedKwaivgiKlingV4p0VideoEditMethod {
  (
    request: WaveSpeedKwaivgiKlingV4p0VideoEditRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedKwaivgiKlingV4p0VideoEditRequestSchema;
}
export type WaveSpeedKwaivgiKlingV4p0ReferenceToVideoRequest = z.input<
  typeof WaveSpeedKwaivgiKlingV4p0ReferenceToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedKwaivgiKlingV4p0ReferenceToVideoMethod {
  (
    request: WaveSpeedKwaivgiKlingV4p0ReferenceToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedKwaivgiKlingV4p0ReferenceToVideoRequestSchema;
}
export type WaveSpeedKwaivgiKlingV4p0TextToVideoRequest = z.input<
  typeof WaveSpeedKwaivgiKlingV4p0TextToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedKwaivgiKlingV4p0TextToVideoMethod {
  (
    request: WaveSpeedKwaivgiKlingV4p0TextToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedKwaivgiKlingV4p0TextToVideoRequestSchema;
}
export interface WaveSpeedKwaivgiKlingV4p0Namespace {
  imageToVideo: WaveSpeedKwaivgiKlingV4p0ImageToVideoMethod;
  videoExtend: WaveSpeedKwaivgiKlingV4p0VideoExtendMethod;
  videoEdit: WaveSpeedKwaivgiKlingV4p0VideoEditMethod;
  referenceToVideo: WaveSpeedKwaivgiKlingV4p0ReferenceToVideoMethod;
  textToVideo: WaveSpeedKwaivgiKlingV4p0TextToVideoMethod;
}
export type WaveSpeedKwaivgiKlingV4p0FlashImageToVideoRequest = z.input<
  typeof WaveSpeedKwaivgiKlingV4p0FlashImageToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedKwaivgiKlingV4p0FlashImageToVideoMethod {
  (
    request: WaveSpeedKwaivgiKlingV4p0FlashImageToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedKwaivgiKlingV4p0FlashImageToVideoRequestSchema;
}
export type WaveSpeedKwaivgiKlingV4p0FlashVideoEditRequest = z.input<
  typeof WaveSpeedKwaivgiKlingV4p0FlashVideoEditRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedKwaivgiKlingV4p0FlashVideoEditMethod {
  (
    request: WaveSpeedKwaivgiKlingV4p0FlashVideoEditRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedKwaivgiKlingV4p0FlashVideoEditRequestSchema;
}
export type WaveSpeedKwaivgiKlingV4p0FlashReferenceToVideoRequest = z.input<
  typeof WaveSpeedKwaivgiKlingV4p0FlashReferenceToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedKwaivgiKlingV4p0FlashReferenceToVideoMethod {
  (
    request: WaveSpeedKwaivgiKlingV4p0FlashReferenceToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedKwaivgiKlingV4p0FlashReferenceToVideoRequestSchema;
}
export type WaveSpeedKwaivgiKlingV4p0FlashTextToVideoRequest = z.input<
  typeof WaveSpeedKwaivgiKlingV4p0FlashTextToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedKwaivgiKlingV4p0FlashTextToVideoMethod {
  (
    request: WaveSpeedKwaivgiKlingV4p0FlashTextToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedKwaivgiKlingV4p0FlashTextToVideoRequestSchema;
}
export interface WaveSpeedKwaivgiKlingV4p0FlashNamespace {
  imageToVideo: WaveSpeedKwaivgiKlingV4p0FlashImageToVideoMethod;
  videoEdit: WaveSpeedKwaivgiKlingV4p0FlashVideoEditMethod;
  referenceToVideo: WaveSpeedKwaivgiKlingV4p0FlashReferenceToVideoMethod;
  textToVideo: WaveSpeedKwaivgiKlingV4p0FlashTextToVideoMethod;
}
export interface WaveSpeedKwaivgiNamespace {
  klingV4p0: WaveSpeedKwaivgiKlingV4p0Namespace;
  klingV4p0Flash: WaveSpeedKwaivgiKlingV4p0FlashNamespace;
  klingVideoO3Pro: WaveSpeedKwaivgiKlingVideoO3ProNamespace;
  klingImageV4p0: WaveSpeedKwaivgiKlingImageV4p0Namespace;
}
export type WaveSpeedOpenaiGptImage2p6SunburstTextToImageRequest = z.input<
  typeof WaveSpeedOpenaiGptImage2p6SunburstTextToImageRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedOpenaiGptImage2p6SunburstTextToImageMethod {
  (
    request: WaveSpeedOpenaiGptImage2p6SunburstTextToImageRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedOpenaiGptImage2p6SunburstTextToImageRequestSchema;
}
export type WaveSpeedOpenaiGptImage2p6SunburstEditRequest = z.input<
  typeof WaveSpeedOpenaiGptImage2p6SunburstEditRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedOpenaiGptImage2p6SunburstEditMethod {
  (
    request: WaveSpeedOpenaiGptImage2p6SunburstEditRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedOpenaiGptImage2p6SunburstEditRequestSchema;
}
export interface WaveSpeedOpenaiGptImage2p6SunburstNamespace {
  edit: WaveSpeedOpenaiGptImage2p6SunburstEditMethod;
  textToImage: WaveSpeedOpenaiGptImage2p6SunburstTextToImageMethod;
}
export type WaveSpeedOpenaiGptImage2p6FlareTextToImageRequest = z.input<
  typeof WaveSpeedOpenaiGptImage2p6FlareTextToImageRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedOpenaiGptImage2p6FlareTextToImageMethod {
  (
    request: WaveSpeedOpenaiGptImage2p6FlareTextToImageRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedOpenaiGptImage2p6FlareTextToImageRequestSchema;
}
export type WaveSpeedOpenaiGptImage2p6FlareEditRequest = z.input<
  typeof WaveSpeedOpenaiGptImage2p6FlareEditRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedOpenaiGptImage2p6FlareEditMethod {
  (
    request: WaveSpeedOpenaiGptImage2p6FlareEditRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedOpenaiGptImage2p6FlareEditRequestSchema;
}
export interface WaveSpeedOpenaiGptImage2p6FlareNamespace {
  edit: WaveSpeedOpenaiGptImage2p6FlareEditMethod;
  textToImage: WaveSpeedOpenaiGptImage2p6FlareTextToImageMethod;
}
export type WaveSpeedOpenaiGptImage2p5SunburstTextToImageRequest = z.input<
  typeof WaveSpeedOpenaiGptImage2p5SunburstTextToImageRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedOpenaiGptImage2p5SunburstTextToImageMethod {
  (
    request: WaveSpeedOpenaiGptImage2p5SunburstTextToImageRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedOpenaiGptImage2p5SunburstTextToImageRequestSchema;
}
export type WaveSpeedOpenaiGptImage2p5SunburstEditRequest = z.input<
  typeof WaveSpeedOpenaiGptImage2p5SunburstEditRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedOpenaiGptImage2p5SunburstEditMethod {
  (
    request: WaveSpeedOpenaiGptImage2p5SunburstEditRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedOpenaiGptImage2p5SunburstEditRequestSchema;
}
export interface WaveSpeedOpenaiGptImage2p5SunburstNamespace {
  textToImage: WaveSpeedOpenaiGptImage2p5SunburstTextToImageMethod;
  edit: WaveSpeedOpenaiGptImage2p5SunburstEditMethod;
}
export type WaveSpeedOpenaiGptImage2p5FlareTextToImageRequest = z.input<
  typeof WaveSpeedOpenaiGptImage2p5FlareTextToImageRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedOpenaiGptImage2p5FlareTextToImageMethod {
  (
    request: WaveSpeedOpenaiGptImage2p5FlareTextToImageRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedOpenaiGptImage2p5FlareTextToImageRequestSchema;
}
export type WaveSpeedOpenaiGptImage2p5FlareEditRequest = z.input<
  typeof WaveSpeedOpenaiGptImage2p5FlareEditRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedOpenaiGptImage2p5FlareEditMethod {
  (
    request: WaveSpeedOpenaiGptImage2p5FlareEditRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedOpenaiGptImage2p5FlareEditRequestSchema;
}
export interface WaveSpeedOpenaiGptImage2p5FlareNamespace {
  textToImage: WaveSpeedOpenaiGptImage2p5FlareTextToImageMethod;
  edit: WaveSpeedOpenaiGptImage2p5FlareEditMethod;
}
export type WaveSpeedOpenaiGptImage2TextToImageRequest = z.input<
  typeof WaveSpeedOpenaiGptImage2TextToImageRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedOpenaiGptImage2TextToImageMethod {
  (
    request: WaveSpeedOpenaiGptImage2TextToImageRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedOpenaiGptImage2TextToImageRequestSchema;
}
export type WaveSpeedOpenaiGptImage2EditRequest = z.input<
  typeof WaveSpeedOpenaiGptImage2EditRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedOpenaiGptImage2EditMethod {
  (
    request: WaveSpeedOpenaiGptImage2EditRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedOpenaiGptImage2EditRequestSchema;
}
export interface WaveSpeedOpenaiGptImage2Namespace {
  edit: WaveSpeedOpenaiGptImage2EditMethod;
  textToImage: WaveSpeedOpenaiGptImage2TextToImageMethod;
}
export interface WaveSpeedOpenaiNamespace {
  gptImage2p6Flare: WaveSpeedOpenaiGptImage2p6FlareNamespace;
  gptImage2p6Sunburst: WaveSpeedOpenaiGptImage2p6SunburstNamespace;
  gptImage2p5Sunburst: WaveSpeedOpenaiGptImage2p5SunburstNamespace;
  gptImage2p5Flare: WaveSpeedOpenaiGptImage2p5FlareNamespace;
  gptImage2: WaveSpeedOpenaiGptImage2Namespace;
}
export type WaveSpeedPrunaAiPVideo2ProImageToVideoRequest = z.input<
  typeof WaveSpeedPrunaAiPVideo2ProImageToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedPrunaAiPVideo2ProImageToVideoMethod {
  (
    request: WaveSpeedPrunaAiPVideo2ProImageToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedPrunaAiPVideo2ProImageToVideoRequestSchema;
}
export interface WaveSpeedPrunaAiPVideo2ProNamespace {
  imageToVideo: WaveSpeedPrunaAiPVideo2ProImageToVideoMethod;
}
export interface WaveSpeedPrunaAiNamespace {
  pVideo2Pro: WaveSpeedPrunaAiPVideo2ProNamespace;
}
export type WaveSpeedSandAiMagi2ImageToVideoRequest = z.input<
  typeof WaveSpeedSandAiMagi2ImageToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedSandAiMagi2ImageToVideoMethod {
  (
    request: WaveSpeedSandAiMagi2ImageToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedSandAiMagi2ImageToVideoRequestSchema;
}
export type WaveSpeedSandAiMagi2TextToVideoRequest = z.input<
  typeof WaveSpeedSandAiMagi2TextToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedSandAiMagi2TextToVideoMethod {
  (
    request: WaveSpeedSandAiMagi2TextToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedSandAiMagi2TextToVideoRequestSchema;
}
export type WaveSpeedSandAiMagi2ReferenceToVideoRequest = z.input<
  typeof WaveSpeedSandAiMagi2ReferenceToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedSandAiMagi2ReferenceToVideoMethod {
  (
    request: WaveSpeedSandAiMagi2ReferenceToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedSandAiMagi2ReferenceToVideoRequestSchema;
}
export interface WaveSpeedSandAiMagi2Namespace {
  imageToVideo: WaveSpeedSandAiMagi2ImageToVideoMethod;
  textToVideo: WaveSpeedSandAiMagi2TextToVideoMethod;
  referenceToVideo: WaveSpeedSandAiMagi2ReferenceToVideoMethod;
}
export interface WaveSpeedSandAiNamespace {
  magi2: WaveSpeedSandAiMagi2Namespace;
}
export type WaveSpeedSkyworkAiSkyreelsV4TextToVideoRequest = z.input<
  typeof WaveSpeedSkyworkAiSkyreelsV4TextToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedSkyworkAiSkyreelsV4TextToVideoMethod {
  (
    request: WaveSpeedSkyworkAiSkyreelsV4TextToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedSkyworkAiSkyreelsV4TextToVideoRequestSchema;
}
export type WaveSpeedSkyworkAiSkyreelsV4ImageToVideoRequest = z.input<
  typeof WaveSpeedSkyworkAiSkyreelsV4ImageToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedSkyworkAiSkyreelsV4ImageToVideoMethod {
  (
    request: WaveSpeedSkyworkAiSkyreelsV4ImageToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedSkyworkAiSkyreelsV4ImageToVideoRequestSchema;
}
export type WaveSpeedSkyworkAiSkyreelsV4ReferenceToVideoRequest = z.input<
  typeof WaveSpeedSkyworkAiSkyreelsV4ReferenceToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedSkyworkAiSkyreelsV4ReferenceToVideoMethod {
  (
    request: WaveSpeedSkyworkAiSkyreelsV4ReferenceToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedSkyworkAiSkyreelsV4ReferenceToVideoRequestSchema;
}
export interface WaveSpeedSkyworkAiSkyreelsV4Namespace {
  textToVideo: WaveSpeedSkyworkAiSkyreelsV4TextToVideoMethod;
  imageToVideo: WaveSpeedSkyworkAiSkyreelsV4ImageToVideoMethod;
  referenceToVideo: WaveSpeedSkyworkAiSkyreelsV4ReferenceToVideoMethod;
}
export interface WaveSpeedSkyworkAiNamespace {
  skyreelsV4: WaveSpeedSkyworkAiSkyreelsV4Namespace;
}
export type WaveSpeedMicrosoftMaiImage2p7EditRequest = z.input<
  typeof WaveSpeedMicrosoftMaiImage2p7EditRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedMicrosoftMaiImage2p7EditMethod {
  (
    request: WaveSpeedMicrosoftMaiImage2p7EditRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedMicrosoftMaiImage2p7EditRequestSchema;
}
export type WaveSpeedMicrosoftMaiImage2p7TextToImageRequest = z.input<
  typeof WaveSpeedMicrosoftMaiImage2p7TextToImageRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedMicrosoftMaiImage2p7TextToImageMethod {
  (
    request: WaveSpeedMicrosoftMaiImage2p7TextToImageRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedMicrosoftMaiImage2p7TextToImageRequestSchema;
}
export interface WaveSpeedMicrosoftMaiImage2p7Namespace {
  edit: WaveSpeedMicrosoftMaiImage2p7EditMethod;
  textToImage: WaveSpeedMicrosoftMaiImage2p7TextToImageMethod;
}
export type WaveSpeedMicrosoftMaiImage2p7FlashEditRequest = z.input<
  typeof WaveSpeedMicrosoftMaiImage2p7FlashEditRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedMicrosoftMaiImage2p7FlashEditMethod {
  (
    request: WaveSpeedMicrosoftMaiImage2p7FlashEditRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedMicrosoftMaiImage2p7FlashEditRequestSchema;
}
export type WaveSpeedMicrosoftMaiImage2p7FlashTextToImageRequest = z.input<
  typeof WaveSpeedMicrosoftMaiImage2p7FlashTextToImageRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedMicrosoftMaiImage2p7FlashTextToImageMethod {
  (
    request: WaveSpeedMicrosoftMaiImage2p7FlashTextToImageRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedMicrosoftMaiImage2p7FlashTextToImageRequestSchema;
}
export interface WaveSpeedMicrosoftMaiImage2p7FlashNamespace {
  edit: WaveSpeedMicrosoftMaiImage2p7FlashEditMethod;
  textToImage: WaveSpeedMicrosoftMaiImage2p7FlashTextToImageMethod;
}
export interface WaveSpeedMicrosoftNamespace {
  maiImage2p7: WaveSpeedMicrosoftMaiImage2p7Namespace;
  maiImage2p7Flash: WaveSpeedMicrosoftMaiImage2p7FlashNamespace;
}
export type WaveSpeedElevenlabsElevenV4Request = z.input<
  typeof WaveSpeedElevenlabsElevenV4RequestSchema
>;

/**
 * A model submit answers at once; poll `api.v3.predictions.result`, whose
 * completed `outputs` hold the URL of the synthesized speech audio.
 */
export interface WaveSpeedElevenlabsElevenV4Method {
  (
    request: WaveSpeedElevenlabsElevenV4Request,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedElevenlabsElevenV4RequestSchema;
}
export type WaveSpeedElevenlabsElevenV4TurboRequest = z.input<
  typeof WaveSpeedElevenlabsElevenV4TurboRequestSchema
>;

/**
 * A model submit answers at once; poll `api.v3.predictions.result`, whose
 * completed `outputs` hold the URL of the synthesized speech audio.
 */
export interface WaveSpeedElevenlabsElevenV4TurboMethod {
  (
    request: WaveSpeedElevenlabsElevenV4TurboRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedElevenlabsElevenV4TurboRequestSchema;
}
export type WaveSpeedElevenlabsMusicRequest = z.input<
  typeof WaveSpeedElevenlabsMusicRequestSchema
>;

/**
 * A model submit answers at once; poll `api.v3.predictions.result`, whose
 * completed `outputs` hold the URL of the generated music track.
 */
export interface WaveSpeedElevenlabsMusicMethod {
  (
    request: WaveSpeedElevenlabsMusicRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedElevenlabsMusicRequestSchema;
}
export type WaveSpeedElevenlabsMusicV2Request = z.input<
  typeof WaveSpeedElevenlabsMusicV2RequestSchema
>;

/**
 * A model submit answers at once; poll `api.v3.predictions.result`, whose
 * completed `outputs` hold the URL of the generated MP3 track.
 */
export interface WaveSpeedElevenlabsMusicV2Method {
  (
    request: WaveSpeedElevenlabsMusicV2Request,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedElevenlabsMusicV2RequestSchema;
}
export type WaveSpeedElevenlabsScribeV3Request = z.input<
  typeof WaveSpeedElevenlabsScribeV3RequestSchema
>;

/**
 * A model submit answers at once; poll `api.v3.predictions.result`, whose
 * completed `outputs` hold the structured transcription result object.
 */
export interface WaveSpeedElevenlabsScribeV3Method {
  (
    request: WaveSpeedElevenlabsScribeV3Request,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedElevenlabsScribeV3RequestSchema;
}
export interface WaveSpeedElevenlabsNamespace {
  elevenV4: WaveSpeedElevenlabsElevenV4Method;
  elevenV4Turbo: WaveSpeedElevenlabsElevenV4TurboMethod;
  music: WaveSpeedElevenlabsMusicMethod;
  musicV2: WaveSpeedElevenlabsMusicV2Method;
  scribeV3: WaveSpeedElevenlabsScribeV3Method;
}
export type WaveSpeedMurekaAiMurekaV9p5GenerateBgmRequest = z.input<
  typeof WaveSpeedMurekaAiMurekaV9p5GenerateBgmRequestSchema
>;

/**
 * A model submit answers at once; poll `api.v3.predictions.result`, whose
 * completed `outputs` hold the URL of the generated background-music track.
 */
export interface WaveSpeedMurekaAiMurekaV9p5GenerateBgmMethod {
  (
    request: WaveSpeedMurekaAiMurekaV9p5GenerateBgmRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedMurekaAiMurekaV9p5GenerateBgmRequestSchema;
}
export type WaveSpeedMurekaAiMurekaV9p5GenerateSongRequest = z.input<
  typeof WaveSpeedMurekaAiMurekaV9p5GenerateSongRequestSchema
>;

/**
 * A model submit answers at once; poll `api.v3.predictions.result`, whose
 * completed `outputs` hold the URL of the generated vocal song.
 */
export interface WaveSpeedMurekaAiMurekaV9p5GenerateSongMethod {
  (
    request: WaveSpeedMurekaAiMurekaV9p5GenerateSongRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedMurekaAiMurekaV9p5GenerateSongRequestSchema;
}
export type WaveSpeedMurekaAiMurekaV9p5PromptToSongRequest = z.input<
  typeof WaveSpeedMurekaAiMurekaV9p5PromptToSongRequestSchema
>;

/**
 * A model submit answers at once; poll `api.v3.predictions.result`, whose
 * completed `outputs` hold the URL of the song generated from the prompt.
 */
export interface WaveSpeedMurekaAiMurekaV9p5PromptToSongMethod {
  (
    request: WaveSpeedMurekaAiMurekaV9p5PromptToSongRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedMurekaAiMurekaV9p5PromptToSongRequestSchema;
}
export type WaveSpeedMurekaAiMurekaV9GenerateBgmRequest = z.input<
  typeof WaveSpeedMurekaAiMurekaV9GenerateBgmRequestSchema
>;

/**
 * A model submit answers at once; poll `api.v3.predictions.result`, whose
 * completed `outputs` hold the URL(s) of the generated background-music
 * track(s).
 */
export interface WaveSpeedMurekaAiMurekaV9GenerateBgmMethod {
  (
    request: WaveSpeedMurekaAiMurekaV9GenerateBgmRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedMurekaAiMurekaV9GenerateBgmRequestSchema;
}
export type WaveSpeedMurekaAiMurekaV9GenerateSongRequest = z.input<
  typeof WaveSpeedMurekaAiMurekaV9GenerateSongRequestSchema
>;

/**
 * A model submit answers at once; poll `api.v3.predictions.result`, whose
 * completed `outputs` hold the URL(s) of the generated vocal song(s).
 */
export interface WaveSpeedMurekaAiMurekaV9GenerateSongMethod {
  (
    request: WaveSpeedMurekaAiMurekaV9GenerateSongRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedMurekaAiMurekaV9GenerateSongRequestSchema;
}
export interface WaveSpeedMurekaAiMurekaV9Namespace {
  generateBgm: WaveSpeedMurekaAiMurekaV9GenerateBgmMethod;
  generateSong: WaveSpeedMurekaAiMurekaV9GenerateSongMethod;
}
export interface WaveSpeedMurekaAiMurekaV9p5Namespace {
  generateBgm: WaveSpeedMurekaAiMurekaV9p5GenerateBgmMethod;
  generateSong: WaveSpeedMurekaAiMurekaV9p5GenerateSongMethod;
  promptToSong: WaveSpeedMurekaAiMurekaV9p5PromptToSongMethod;
}
export type WaveSpeedMurekaAiMurekaV9p6GenerateBgmRequest = z.input<
  typeof WaveSpeedMurekaAiMurekaV9p6GenerateBgmRequestSchema
>;

/**
 * A model submit answers at once; poll `api.v3.predictions.result`, whose
 * completed `outputs` hold the URL of the generated background-music track.
 */
export interface WaveSpeedMurekaAiMurekaV9p6GenerateBgmMethod {
  (
    request: WaveSpeedMurekaAiMurekaV9p6GenerateBgmRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedMurekaAiMurekaV9p6GenerateBgmRequestSchema;
}
export type WaveSpeedMurekaAiMurekaV9p6GenerateSongRequest = z.input<
  typeof WaveSpeedMurekaAiMurekaV9p6GenerateSongRequestSchema
>;

/**
 * A model submit answers at once; poll `api.v3.predictions.result`, whose
 * completed `outputs` hold the URL of the generated vocal song.
 */
export interface WaveSpeedMurekaAiMurekaV9p6GenerateSongMethod {
  (
    request: WaveSpeedMurekaAiMurekaV9p6GenerateSongRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedMurekaAiMurekaV9p6GenerateSongRequestSchema;
}
export interface WaveSpeedMurekaAiMurekaV9p6Namespace {
  generateBgm: WaveSpeedMurekaAiMurekaV9p6GenerateBgmMethod;
  generateSong: WaveSpeedMurekaAiMurekaV9p6GenerateSongMethod;
}
export interface WaveSpeedMurekaAiNamespace {
  murekaV9: WaveSpeedMurekaAiMurekaV9Namespace;
  murekaV9p5: WaveSpeedMurekaAiMurekaV9p5Namespace;
  murekaV9p6: WaveSpeedMurekaAiMurekaV9p6Namespace;
}
export type WaveSpeedPixversePixverseV7ImageToVideoRequest = z.input<
  typeof WaveSpeedPixversePixverseV7ImageToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedPixversePixverseV7ImageToVideoMethod {
  (
    request: WaveSpeedPixversePixverseV7ImageToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedPixversePixverseV7ImageToVideoRequestSchema;
}
export type WaveSpeedPixversePixverseV7ReferenceToVideoRequest = z.input<
  typeof WaveSpeedPixversePixverseV7ReferenceToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedPixversePixverseV7ReferenceToVideoMethod {
  (
    request: WaveSpeedPixversePixverseV7ReferenceToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedPixversePixverseV7ReferenceToVideoRequestSchema;
}
export type WaveSpeedPixversePixverseV7TextToVideoRequest = z.input<
  typeof WaveSpeedPixversePixverseV7TextToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedPixversePixverseV7TextToVideoMethod {
  (
    request: WaveSpeedPixversePixverseV7TextToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedPixversePixverseV7TextToVideoRequestSchema;
}
export interface WaveSpeedPixversePixverseV7Namespace {
  imageToVideo: WaveSpeedPixversePixverseV7ImageToVideoMethod;
  referenceToVideo: WaveSpeedPixversePixverseV7ReferenceToVideoMethod;
  textToVideo: WaveSpeedPixversePixverseV7TextToVideoMethod;
}
export interface WaveSpeedPixverseNamespace {
  pixverseV7: WaveSpeedPixversePixverseV7Namespace;
}
export type WaveSpeedMetaMuseImage2TextToImageRequest = z.input<
  typeof WaveSpeedMetaMuseImage2TextToImageRequestSchema
>;

/** Poll `api.v3.predictions.result` with the returned prediction ID. */
export interface WaveSpeedMetaMuseImage2TextToImageMethod {
  (
    request: WaveSpeedMetaMuseImage2TextToImageRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedMetaMuseImage2TextToImageRequestSchema;
}
export interface WaveSpeedMetaMuseImage2Namespace {
  textToImage: WaveSpeedMetaMuseImage2TextToImageMethod;
}
export type WaveSpeedMetaMuseVideo2TextToVideoRequest = z.input<
  typeof WaveSpeedMetaMuseVideo2TextToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedMetaMuseVideo2TextToVideoMethod {
  (
    request: WaveSpeedMetaMuseVideo2TextToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedMetaMuseVideo2TextToVideoRequestSchema;
}
export type WaveSpeedMetaMuseVideo2ReferenceToVideoRequest = z.input<
  typeof WaveSpeedMetaMuseVideo2ReferenceToVideoRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedMetaMuseVideo2ReferenceToVideoMethod {
  (
    request: WaveSpeedMetaMuseVideo2ReferenceToVideoRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedMetaMuseVideo2ReferenceToVideoRequestSchema;
}
export type WaveSpeedMetaMuseVideo2VideoEditRequest = z.input<
  typeof WaveSpeedMetaMuseVideo2VideoEditRequestSchema
>;

/** A model submit answers at once; poll `api.v3.predictions.result`. */
export interface WaveSpeedMetaMuseVideo2VideoEditMethod {
  (
    request: WaveSpeedMetaMuseVideo2VideoEditRequest,
    signal?: AbortSignal
  ): Promise<WaveSpeedPredictionResponse>;
  schema: typeof WaveSpeedMetaMuseVideo2VideoEditRequestSchema;
}
export interface WaveSpeedMetaMuseVideo2Namespace {
  textToVideo: WaveSpeedMetaMuseVideo2TextToVideoMethod;
  referenceToVideo: WaveSpeedMetaMuseVideo2ReferenceToVideoMethod;
  videoEdit: WaveSpeedMetaMuseVideo2VideoEditMethod;
}
export interface WaveSpeedMetaNamespace {
  museImage2: WaveSpeedMetaMuseImage2Namespace;
  museVideo2: WaveSpeedMetaMuseVideo2Namespace;
}
export interface WaveSpeedV3Namespace {
  predictions: WaveSpeedPredictionsNamespace;
  aceMusic: WaveSpeedAceMusicNamespace;
  alibaba: WaveSpeedAlibabaNamespace;
  heygen: WaveSpeedHeygenNamespace;
  minimax: WaveSpeedMinimaxNamespace;
  bytedance: WaveSpeedBytedanceNamespace;
  blackForestLabs: WaveSpeedBlackForestLabsNamespace;
  google: WaveSpeedGoogleNamespace;
  xAi: WaveSpeedXAiNamespace;
  wavespeedAi: WaveSpeedWavespeedAiNamespace;
  runwayml: WaveSpeedRunwaymlNamespace;
  kwaivgi: WaveSpeedKwaivgiNamespace;
  openai: WaveSpeedOpenaiNamespace;
  prunaAi: WaveSpeedPrunaAiNamespace;
  sandAi: WaveSpeedSandAiNamespace;
  skyworkAi: WaveSpeedSkyworkAiNamespace;
  microsoft: WaveSpeedMicrosoftNamespace;
  elevenlabs: WaveSpeedElevenlabsNamespace;
  murekaAi: WaveSpeedMurekaAiNamespace;
  pixverse: WaveSpeedPixverseNamespace;
  meta: WaveSpeedMetaNamespace;
}
export interface WaveSpeedApiNamespace {
  v3: WaveSpeedV3Namespace;
}
export interface WaveSpeedProvider {
  api: WaveSpeedApiNamespace;
}
