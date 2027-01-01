import { guardHeaders } from "./guard-headers";
import { attachExamples } from "./example";
import { WaveSpeedError } from "./types";
import type {
  WaveSpeedAceMusicAceMusicV1Request,
  WaveSpeedAlibabaHappyhorse1p0VideoEditRequest,
  WaveSpeedAlibabaHappyhorse1p1ImageToVideoRequest,
  WaveSpeedAlibabaHappyhorse1p1ReferenceToVideoRequest,
  WaveSpeedAlibabaHappywanImageToVideoRequest,
  WaveSpeedAlibabaHappywanImageToVideoSpicyRequest,
  WaveSpeedAlibabaHappywanMotionControlRequest,
  WaveSpeedAlibabaHappywanPrimeImageToVideoRequest,
  WaveSpeedAlibabaHappywanPrimeImageToVideoSpicyRequest,
  WaveSpeedAlibabaHappywanPrimeMotionControlRequest,
  WaveSpeedAlibabaHappywanPrimeReferenceToVideoRequest,
  WaveSpeedAlibabaHappywanPrimeTalkingAvatarRequest,
  WaveSpeedAlibabaHappywanPrimeTextToVideoRequest,
  WaveSpeedAlibabaHappywanPrimeVideoEditRequest,
  WaveSpeedAlibabaHappywanPrimeVideoExtendRequest,
  WaveSpeedAlibabaHappywanReferenceToVideoRequest,
  WaveSpeedAlibabaHappywanTalkingAvatarRequest,
  WaveSpeedAlibabaHappywanTextToVideoRequest,
  WaveSpeedAlibabaHappywanVideoEditRequest,
  WaveSpeedAlibabaHappywanVideoExtendRequest,
  WaveSpeedAlibabaQwenAudio4TtsRequest,
  WaveSpeedAlibabaQwenImage3p5EditRequest,
  WaveSpeedAlibabaQwenImage3p5TextToImageRequest,
  WaveSpeedAlibabaWan2p7VideoEditRequest,
  WaveSpeedAlibabaWan3p0ImageToVideoRequest,
  WaveSpeedAlibabaWan3p0ImageToVideoSpicyRequest,
  WaveSpeedAlibabaWan3p0PrimeImageToVideoRequest,
  WaveSpeedAlibabaWan3p0PrimeImageToVideoSpicyRequest,
  WaveSpeedAlibabaWan3p0ReferenceToVideoRequest,
  WaveSpeedAlibabaWan3p0PrimeReferenceToVideoRequest,
  WaveSpeedAlibabaWan3p0TextToVideoRequest,
  WaveSpeedAlibabaWan3p0PrimeTextToVideoRequest,
  WaveSpeedAlibabaWan3p0VideoEditRequest,
  WaveSpeedAlibabaWan3p0VideoExtendRequest,
  WaveSpeedAlibabaWan3p0PrimeVideoEditRequest,
  WaveSpeedAlibabaWan3p0PrimeVideoExtendRequest,
  WaveSpeedBlackForestLabsFlux3ImageToVideoRequest,
  WaveSpeedBlackForestLabsFlux3TextToVideoRequest,
  WaveSpeedBlackForestLabsFlux3p1ImageEditRequest,
  WaveSpeedBlackForestLabsFlux3p1ImageTextToImageRequest,
  WaveSpeedBlackForestLabsFlux3p1VideoImageToVideoRequest,
  WaveSpeedBlackForestLabsFlux3p1VideoReferenceToVideoRequest,
  WaveSpeedBlackForestLabsFlux3p1VideoTextToVideoRequest,
  WaveSpeedBlackForestLabsFlux3p1VideoVideoEditRequest,
  WaveSpeedBytedanceSeedance2p0ImageToVideoRequest,
  WaveSpeedBytedanceSeedance2p0ReferenceToVideoRequest,
  WaveSpeedBytedanceSeedance2p0TextToVideoRequest,
  WaveSpeedBytedanceSeedance2p0VideoEditRequest,
  WaveSpeedBytedanceSeedance2p5FlashImageToVideoRequest,
  WaveSpeedBytedanceSeedance2p5FlashImageToVideoSpicyRequest,
  WaveSpeedBytedanceSeedance2p5FlashImageToVideoTurboRequest,
  WaveSpeedBytedanceSeedance2p5FlashMotionControlRequest,
  WaveSpeedBytedanceSeedance2p5FlashReferenceToVideoRequest,
  WaveSpeedBytedanceSeedance2p5ImageToVideoRequest,
  WaveSpeedBytedanceSeedance2p5ReferenceToVideoRequest,
  WaveSpeedBytedanceSeedance2p5TextToVideoRequest,
  WaveSpeedBytedanceSeedance2p5VideoEditRequest,
  WaveSpeedBytedanceSeedance2p6FlashImageToVideoRequest,
  WaveSpeedBytedanceSeedance2p6FlashReferenceToVideoRequest,
  WaveSpeedBytedanceSeedance2p6FlashTextToVideoRequest,
  WaveSpeedBytedanceSeedance2p6FlashVideoEditRequest,
  WaveSpeedBytedanceSeedance2p6FlashVideoExtendRequest,
  WaveSpeedBytedanceSeedance2p6ImageToVideoRequest,
  WaveSpeedBytedanceSeedance2p6ReferenceToVideoRequest,
  WaveSpeedBytedanceSeedance2p6TextToVideoRequest,
  WaveSpeedBytedanceSeedance2p6VideoEditRequest,
  WaveSpeedBytedanceSeedance2p6VideoExtendRequest,
  WaveSpeedBytedanceSeedreamV5p5Request,
  WaveSpeedBytedanceSeedreamV5p5EditRequest,
  WaveSpeedBytedanceSeedreamV5p5LayerDecompositionRequest,
  WaveSpeedElevenlabsElevenV4Request,
  WaveSpeedElevenlabsElevenV4TurboRequest,
  WaveSpeedElevenlabsMusicRequest,
  WaveSpeedElevenlabsMusicV2Request,
  WaveSpeedElevenlabsScribeV3Request,
  WaveSpeedMurekaAiMurekaV9GenerateBgmRequest,
  WaveSpeedMurekaAiMurekaV9GenerateSongRequest,
  WaveSpeedMurekaAiMurekaV9p5GenerateBgmRequest,
  WaveSpeedMurekaAiMurekaV9p5GenerateSongRequest,
  WaveSpeedMurekaAiMurekaV9p5PromptToSongRequest,
  WaveSpeedMurekaAiMurekaV9p6GenerateBgmRequest,
  WaveSpeedMurekaAiMurekaV9p6GenerateSongRequest,
  WaveSpeedPixversePixverseV7ImageToVideoRequest,
  WaveSpeedPixversePixverseV7ReferenceToVideoRequest,
  WaveSpeedPixversePixverseV7TextToVideoRequest,
  WaveSpeedMetaMuseImage2TextToImageRequest,
  WaveSpeedMetaMuseVideo2TextToVideoRequest,
  WaveSpeedMetaMuseVideo2ReferenceToVideoRequest,
  WaveSpeedMetaMuseVideo2VideoEditRequest,
  WaveSpeedGoogleGeminiOmni1p1FlashImageToVideoRequest,
  WaveSpeedGoogleGeminiOmni1p1FlashReferenceToVideoRequest,
  WaveSpeedGoogleGeminiOmni1p2FlashReferenceToVideoRequest,
  WaveSpeedGoogleGeminiOmni1p1FlashTextToVideoRequest,
  WaveSpeedGoogleGeminiOmni1p2FlashTextToVideoRequest,
  WaveSpeedGoogleGeminiOmni1p1FlashVideoEditRequest,
  WaveSpeedGoogleGeminiOmni1p2FlashVideoEditRequest,
  WaveSpeedGoogleNanoBanana2p1EditRequest,
  WaveSpeedGoogleNanoBanana2p1TextToImageRequest,
  WaveSpeedGoogleNanoBanana3TextToImageRequest,
  WaveSpeedGoogleNanoBanana3EditRequest,
  WaveSpeedGoogleNanoBanana3TextToVectorRequest,
  WaveSpeedGoogleNanoBanana3LayerDecompositionRequest,
  WaveSpeedGoogleNanoBanana3UpscaleRequest,
  WaveSpeedGoogleLyria3ProMusicRequest,
  WaveSpeedGoogleLyria3p5MusicRequest,
  WaveSpeedGoogleLyria4MusicRequest,
  WaveSpeedGoogleGemini3p8FlashTextToSpeechRequest,
  WaveSpeedHeygenVideo1p0ReferenceToVideoRequest,
  WaveSpeedHeygenVideo1p0ImageToVideoRequest,
  WaveSpeedHeygenVideo1p0TextToVideoRequest,
  WaveSpeedHeygenVoiceRequest,
  WaveSpeedHeygenVoiceTurboRequest,
  WaveSpeedKwaivgiKlingImageV4p0EditRequest,
  WaveSpeedKwaivgiKlingImageV4p0ImageSetRequest,
  WaveSpeedKwaivgiKlingImageV4p0LongImageRequest,
  WaveSpeedKwaivgiKlingImageV4p0TextToImageRequest,
  WaveSpeedKwaivgiKlingV4p0ImageToVideoRequest,
  WaveSpeedKwaivgiKlingV4p0VideoExtendRequest,
  WaveSpeedKwaivgiKlingV4p0VideoEditRequest,
  WaveSpeedKwaivgiKlingV4p0ReferenceToVideoRequest,
  WaveSpeedKwaivgiKlingV4p0TextToVideoRequest,
  WaveSpeedKwaivgiKlingV4p0FlashImageToVideoRequest,
  WaveSpeedKwaivgiKlingV4p0FlashVideoEditRequest,
  WaveSpeedKwaivgiKlingV4p0FlashReferenceToVideoRequest,
  WaveSpeedKwaivgiKlingV4p0FlashTextToVideoRequest,
  WaveSpeedKwaivgiKlingVideoO3ProVideoEditRequest,
  WaveSpeedMicrosoftMaiImage2p7EditRequest,
  WaveSpeedMicrosoftMaiImage2p7FlashEditRequest,
  WaveSpeedMicrosoftMaiImage2p7FlashTextToImageRequest,
  WaveSpeedMicrosoftMaiImage2p7TextToImageRequest,
  WaveSpeedMinimaxH3HighspeedImageToVideoRequest,
  WaveSpeedMinimaxH3HighspeedReferenceToVideoRequest,
  WaveSpeedMinimaxH3HighspeedTextToVideoRequest,
  WaveSpeedMinimaxH3ImageToVideoRequest,
  WaveSpeedMinimaxH3LiteImageToVideoRequest,
  WaveSpeedMinimaxH3LiteReferenceToVideoRequest,
  WaveSpeedMinimaxH3LiteTextToVideoRequest,
  WaveSpeedMinimaxH3ReferenceToVideoRequest,
  WaveSpeedMinimaxH3TextToVideoRequest,
  WaveSpeedOpenaiGptImage2EditRequest,
  WaveSpeedOpenaiGptImage2TextToImageRequest,
  WaveSpeedOpenaiGptImage2p5FlareEditRequest,
  WaveSpeedOpenaiGptImage2p5FlareTextToImageRequest,
  WaveSpeedOpenaiGptImage2p5SunburstEditRequest,
  WaveSpeedOpenaiGptImage2p5SunburstTextToImageRequest,
  WaveSpeedOpenaiGptImage2p6FlareEditRequest,
  WaveSpeedOpenaiGptImage2p6FlareTextToImageRequest,
  WaveSpeedOpenaiGptImage2p6SunburstEditRequest,
  WaveSpeedOpenaiGptImage2p6SunburstTextToImageRequest,
  WaveSpeedOptions,
  WaveSpeedPredictionResponse,
  WaveSpeedProvider,
  WaveSpeedPrunaAiPVideo2ProImageToVideoRequest,
  WaveSpeedRunwaymlAleph2Request,
  WaveSpeedSandAiMagi2ImageToVideoRequest,
  WaveSpeedSandAiMagi2TextToVideoRequest,
  WaveSpeedSandAiMagi2ReferenceToVideoRequest,
  WaveSpeedSkyworkAiSkyreelsV4TextToVideoRequest,
  WaveSpeedSkyworkAiSkyreelsV4ImageToVideoRequest,
  WaveSpeedSkyworkAiSkyreelsV4ReferenceToVideoRequest,
  WaveSpeedWavespeedAiMinimaxH3SingularityImageToVideoRequest,
  WaveSpeedWavespeedAiMinimaxH3SingularityReferenceToVideoRequest,
  WaveSpeedWavespeedAiMinimaxH3ImageToVideoRequest,
  WaveSpeedWavespeedAiMinimaxH3ReferenceToVideoRequest,
  WaveSpeedWavespeedAiMinimaxH3TextToVideoRequest,
  WaveSpeedWavespeedAiMinimaxH3VideoEditRequest,
  WaveSpeedXAiGrokImagineImageV2p0TextToImageRequest,
  WaveSpeedXAiGrokImagineVideoV1p5ImageToVideoRequest,
  WaveSpeedXAiGrokImagineVideoV1p5ReferenceToVideoRequest,
} from "./types";
import {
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

interface WaveSpeedErrorEnvelope {
  code?: number;
  message?: string;
}

// API errors answer `{ code, message }`; `code` is the HTTP status or, for a
// failed price calculation, 4005-4007.
function errorEnvelope(body: unknown): WaveSpeedErrorEnvelope {
  if (body === null || typeof body !== "object") return {};
  const record = body as Record<string, unknown>;
  return {
    code: typeof record.code === "number" ? record.code : undefined,
    message: typeof record.message === "string" ? record.message : undefined,
  };
}

export function createWaveSpeed(
  options: WaveSpeedOptions = {}
): WaveSpeedProvider {
  const baseURL = (options.baseURL ?? "https://api.wavespeed.ai").replace(
    /\/+$/,
    ""
  );
  const doFetch = guardHeaders(options.fetch ?? fetch);
  const timeout = options.timeout ?? 60000;

  async function request<T>(
    method: "GET" | "POST",
    path: string,
    body?: unknown,
    signal?: AbortSignal
  ): Promise<T> {
    const key = options.apiKey ?? process.env.WAVESPEED_API_KEY;
    if (!key)
      throw new WaveSpeedError(
        "WaveSpeed API key is required. Pass apiKey or set WAVESPEED_API_KEY.",
        401
      );
    const controller = new AbortController();
    const relayAbort = () => controller.abort();
    if (signal?.aborted) controller.abort();
    else signal?.addEventListener("abort", relayAbort, { once: true });
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const response = await doFetch(`${baseURL}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${key}`,
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: controller.signal,
      });
      if (!response.ok) {
        const raw = (await response.text()).replaceAll(key, "[REDACTED]");
        let errorBody: unknown = raw;
        try {
          errorBody = JSON.parse(raw) as unknown;
        } catch {
          /* Keep non-JSON upstream errors. */
        }
        const { code, message } = errorEnvelope(errorBody);
        throw new WaveSpeedError(
          `WaveSpeed API error ${response.status}: ${message ?? raw.slice(0, 200)}`,
          response.status,
          errorBody,
          code
        );
      }
      return (await response.json()) as T;
    } catch (error) {
      if (error instanceof WaveSpeedError) throw error;
      if (signal?.aborted)
        throw new WaveSpeedError("WaveSpeed request aborted by caller", 499);
      if (controller.signal.aborted)
        throw new WaveSpeedError("WaveSpeed request timed out", 408);
      throw new WaveSpeedError(
        `WaveSpeed request failed: ${error instanceof Error ? error.message : String(error)}`,
        500
      );
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", relayAbort);
    }
  }

  return attachExamples({
    api: {
      v3: {
        predictions: {
          // GET https://api.wavespeed.ai/api/v3/predictions/{id}/result
          // Docs: https://wavespeed.ai/docs/get-result
          result: async (id: string, signal?: AbortSignal) => {
            return request<WaveSpeedPredictionResponse>(
              "GET",
              `/api/v3/predictions/${encodeURIComponent(id)}/result`,
              undefined,
              signal
            );
          },
        },
        aceMusic: {
          // POST https://api.wavespeed.ai/api/v3/ace-music/ace-music-v1
          // Docs: https://wavespeed.ai/models/ace-music/ace-music-v1
          aceMusicV1: Object.assign(
            async (
              body: WaveSpeedAceMusicAceMusicV1Request,
              signal?: AbortSignal
            ) => {
              return request<WaveSpeedPredictionResponse>(
                "POST",
                "/api/v3/ace-music/ace-music-v1",
                body,
                signal
              );
            },
            { schema: WaveSpeedAceMusicAceMusicV1RequestSchema }
          ),
        },
        alibaba: {
          wan3p0: {
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/alibaba/wan-3.0/text-to-video
            // Docs: https://wavespeed.ai/models/alibaba/wan-3.0/text-to-video
            textToVideo: Object.assign(
              async (
                body: WaveSpeedAlibabaWan3p0TextToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/alibaba/wan-3.0/text-to-video",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedAlibabaWan3p0TextToVideoRequestSchema }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/alibaba/wan-3.0/image-to-video
            // Docs: https://wavespeed.ai/models/alibaba/wan-3.0/image-to-video
            imageToVideo: Object.assign(
              async (
                body: WaveSpeedAlibabaWan3p0ImageToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/alibaba/wan-3.0/image-to-video",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedAlibabaWan3p0ImageToVideoRequestSchema }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/alibaba/wan-3.0/image-to-video-spicy
            // Docs: https://wavespeed.ai/models/alibaba/wan-3.0/image-to-video-spicy
            imageToVideoSpicy: Object.assign(
              async (
                body: WaveSpeedAlibabaWan3p0ImageToVideoSpicyRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/alibaba/wan-3.0/image-to-video-spicy",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedAlibabaWan3p0ImageToVideoSpicyRequestSchema }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/alibaba/wan-3.0/video-edit
            // Docs: https://wavespeed.ai/models/alibaba/wan-3.0/video-edit
            videoEdit: Object.assign(
              async (
                body: WaveSpeedAlibabaWan3p0VideoEditRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/alibaba/wan-3.0/video-edit",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedAlibabaWan3p0VideoEditRequestSchema }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/alibaba/wan-3.0/video-extend
            // Docs: https://wavespeed.ai/models/alibaba/wan-3.0/video-extend
            videoExtend: Object.assign(
              async (
                body: WaveSpeedAlibabaWan3p0VideoExtendRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/alibaba/wan-3.0/video-extend",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedAlibabaWan3p0VideoExtendRequestSchema }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/alibaba/wan-3.0/reference-to-video
            // Docs: https://wavespeed.ai/models/alibaba/wan-3.0/reference-to-video
            referenceToVideo: Object.assign(
              async (
                body: WaveSpeedAlibabaWan3p0ReferenceToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/alibaba/wan-3.0/reference-to-video",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedAlibabaWan3p0ReferenceToVideoRequestSchema }
            ),
          },
          wan3p0Prime: {
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/alibaba/wan-3.0-prime/video-edit
            // Docs: https://wavespeed.ai/models/alibaba/wan-3.0-prime/video-edit
            videoEdit: Object.assign(
              async (
                body: WaveSpeedAlibabaWan3p0PrimeVideoEditRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/alibaba/wan-3.0-prime/video-edit",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedAlibabaWan3p0PrimeVideoEditRequestSchema }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/alibaba/wan-3.0-prime/video-extend
            // Docs: https://wavespeed.ai/models/alibaba/wan-3.0-prime/video-extend
            videoExtend: Object.assign(
              async (
                body: WaveSpeedAlibabaWan3p0PrimeVideoExtendRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/alibaba/wan-3.0-prime/video-extend",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedAlibabaWan3p0PrimeVideoExtendRequestSchema }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/alibaba/wan-3.0-prime/reference-to-video
            // Docs: https://wavespeed.ai/models/alibaba/wan-3.0-prime/reference-to-video
            referenceToVideo: Object.assign(
              async (
                body: WaveSpeedAlibabaWan3p0PrimeReferenceToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/alibaba/wan-3.0-prime/reference-to-video",
                  body,
                  signal
                );
              },
              {
                schema:
                  WaveSpeedAlibabaWan3p0PrimeReferenceToVideoRequestSchema,
              }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/alibaba/wan-3.0-prime/text-to-video
            // Docs: https://wavespeed.ai/models/alibaba/wan-3.0-prime/text-to-video
            textToVideo: Object.assign(
              async (
                body: WaveSpeedAlibabaWan3p0PrimeTextToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/alibaba/wan-3.0-prime/text-to-video",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedAlibabaWan3p0PrimeTextToVideoRequestSchema }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/alibaba/wan-3.0-prime/image-to-video
            // Docs: https://wavespeed.ai/models/alibaba/wan-3.0-prime/image-to-video
            imageToVideo: Object.assign(
              async (
                body: WaveSpeedAlibabaWan3p0PrimeImageToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/alibaba/wan-3.0-prime/image-to-video",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedAlibabaWan3p0PrimeImageToVideoRequestSchema }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/alibaba/wan-3.0-prime/image-to-video-spicy
            // Docs: https://wavespeed.ai/models/alibaba/wan-3.0-prime/image-to-video-spicy
            imageToVideoSpicy: Object.assign(
              async (
                body: WaveSpeedAlibabaWan3p0PrimeImageToVideoSpicyRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/alibaba/wan-3.0-prime/image-to-video-spicy",
                  body,
                  signal
                );
              },
              {
                schema:
                  WaveSpeedAlibabaWan3p0PrimeImageToVideoSpicyRequestSchema,
              }
            ),
          },
          happyhorse1p1: {
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/alibaba/happyhorse-1.1/image-to-video
            // Docs: https://wavespeed.ai/models/alibaba/happyhorse-1.1/image-to-video
            imageToVideo: Object.assign(
              async (
                body: WaveSpeedAlibabaHappyhorse1p1ImageToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/alibaba/happyhorse-1.1/image-to-video",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedAlibabaHappyhorse1p1ImageToVideoRequestSchema }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/alibaba/happyhorse-1.1/reference-to-video
            // Docs: https://wavespeed.ai/models/alibaba/happyhorse-1.1/reference-to-video
            referenceToVideo: Object.assign(
              async (
                body: WaveSpeedAlibabaHappyhorse1p1ReferenceToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/alibaba/happyhorse-1.1/reference-to-video",
                  body,
                  signal
                );
              },
              {
                schema:
                  WaveSpeedAlibabaHappyhorse1p1ReferenceToVideoRequestSchema,
              }
            ),
          },
          happyhorse1p0: {
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/alibaba/happyhorse-1.0/video-edit
            // Docs: https://wavespeed.ai/models/alibaba/happyhorse-1.0/video-edit
            videoEdit: Object.assign(
              async (
                body: WaveSpeedAlibabaHappyhorse1p0VideoEditRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/alibaba/happyhorse-1.0/video-edit",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedAlibabaHappyhorse1p0VideoEditRequestSchema }
            ),
          },
          happywan: {
            // POST https://api.wavespeed.ai/api/v3/alibaba/happywan/image-to-video
            // Docs: https://wavespeed.ai/models/alibaba/happywan/image-to-video
            imageToVideo: Object.assign(
              async (
                body: WaveSpeedAlibabaHappywanImageToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/alibaba/happywan/image-to-video",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedAlibabaHappywanImageToVideoRequestSchema }
            ),
            // POST https://api.wavespeed.ai/api/v3/alibaba/happywan/image-to-video-spicy
            // Docs: https://wavespeed.ai/models/alibaba/happywan/image-to-video-spicy
            imageToVideoSpicy: Object.assign(
              async (
                body: WaveSpeedAlibabaHappywanImageToVideoSpicyRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/alibaba/happywan/image-to-video-spicy",
                  body,
                  signal
                );
              },
              {
                schema: WaveSpeedAlibabaHappywanImageToVideoSpicyRequestSchema,
              }
            ),
            // POST https://api.wavespeed.ai/api/v3/alibaba/happywan/video-edit
            // Docs: https://wavespeed.ai/models/alibaba/happywan/video-edit
            videoEdit: Object.assign(
              async (
                body: WaveSpeedAlibabaHappywanVideoEditRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/alibaba/happywan/video-edit",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedAlibabaHappywanVideoEditRequestSchema }
            ),
            // POST https://api.wavespeed.ai/api/v3/alibaba/happywan/text-to-video
            // Docs: https://wavespeed.ai/models/alibaba/happywan/text-to-video
            textToVideo: Object.assign(
              async (
                body: WaveSpeedAlibabaHappywanTextToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/alibaba/happywan/text-to-video",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedAlibabaHappywanTextToVideoRequestSchema }
            ),
            // POST https://api.wavespeed.ai/api/v3/alibaba/happywan/reference-to-video
            // Docs: https://wavespeed.ai/models/alibaba/happywan/reference-to-video
            referenceToVideo: Object.assign(
              async (
                body: WaveSpeedAlibabaHappywanReferenceToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/alibaba/happywan/reference-to-video",
                  body,
                  signal
                );
              },
              {
                schema: WaveSpeedAlibabaHappywanReferenceToVideoRequestSchema,
              }
            ),
            // POST https://api.wavespeed.ai/api/v3/alibaba/happywan/video-extend
            // Docs: https://wavespeed.ai/models/alibaba/happywan/video-extend
            videoExtend: Object.assign(
              async (
                body: WaveSpeedAlibabaHappywanVideoExtendRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/alibaba/happywan/video-extend",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedAlibabaHappywanVideoExtendRequestSchema }
            ),
            // POST https://api.wavespeed.ai/api/v3/alibaba/happywan/motion-control
            // Docs: https://wavespeed.ai/models/alibaba/happywan/motion-control
            motionControl: Object.assign(
              async (
                body: WaveSpeedAlibabaHappywanMotionControlRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/alibaba/happywan/motion-control",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedAlibabaHappywanMotionControlRequestSchema }
            ),
            // POST https://api.wavespeed.ai/api/v3/alibaba/happywan/talking-avatar
            // Docs: https://wavespeed.ai/models/alibaba/happywan/talking-avatar
            talkingAvatar: Object.assign(
              async (
                body: WaveSpeedAlibabaHappywanTalkingAvatarRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/alibaba/happywan/talking-avatar",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedAlibabaHappywanTalkingAvatarRequestSchema }
            ),
          },
          happywanPrime: {
            // POST https://api.wavespeed.ai/api/v3/alibaba/happywan-prime/image-to-video
            // Docs: https://wavespeed.ai/models/alibaba/happywan-prime/image-to-video
            imageToVideo: Object.assign(
              async (
                body: WaveSpeedAlibabaHappywanPrimeImageToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/alibaba/happywan-prime/image-to-video",
                  body,
                  signal
                );
              },
              {
                schema: WaveSpeedAlibabaHappywanPrimeImageToVideoRequestSchema,
              }
            ),
            // POST https://api.wavespeed.ai/api/v3/alibaba/happywan-prime/image-to-video-spicy
            // Docs: https://wavespeed.ai/models/alibaba/happywan-prime/image-to-video-spicy
            imageToVideoSpicy: Object.assign(
              async (
                body: WaveSpeedAlibabaHappywanPrimeImageToVideoSpicyRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/alibaba/happywan-prime/image-to-video-spicy",
                  body,
                  signal
                );
              },
              {
                schema:
                  WaveSpeedAlibabaHappywanPrimeImageToVideoSpicyRequestSchema,
              }
            ),
            // POST https://api.wavespeed.ai/api/v3/alibaba/happywan-prime/video-edit
            // Docs: https://wavespeed.ai/models/alibaba/happywan-prime/video-edit
            videoEdit: Object.assign(
              async (
                body: WaveSpeedAlibabaHappywanPrimeVideoEditRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/alibaba/happywan-prime/video-edit",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedAlibabaHappywanPrimeVideoEditRequestSchema }
            ),
            // POST https://api.wavespeed.ai/api/v3/alibaba/happywan-prime/text-to-video
            // Docs: https://wavespeed.ai/models/alibaba/happywan-prime/text-to-video
            textToVideo: Object.assign(
              async (
                body: WaveSpeedAlibabaHappywanPrimeTextToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/alibaba/happywan-prime/text-to-video",
                  body,
                  signal
                );
              },
              {
                schema: WaveSpeedAlibabaHappywanPrimeTextToVideoRequestSchema,
              }
            ),
            // POST https://api.wavespeed.ai/api/v3/alibaba/happywan-prime/reference-to-video
            // Docs: https://wavespeed.ai/models/alibaba/happywan-prime/reference-to-video
            referenceToVideo: Object.assign(
              async (
                body: WaveSpeedAlibabaHappywanPrimeReferenceToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/alibaba/happywan-prime/reference-to-video",
                  body,
                  signal
                );
              },
              {
                schema:
                  WaveSpeedAlibabaHappywanPrimeReferenceToVideoRequestSchema,
              }
            ),
            // POST https://api.wavespeed.ai/api/v3/alibaba/happywan-prime/video-extend
            // Docs: https://wavespeed.ai/models/alibaba/happywan-prime/video-extend
            videoExtend: Object.assign(
              async (
                body: WaveSpeedAlibabaHappywanPrimeVideoExtendRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/alibaba/happywan-prime/video-extend",
                  body,
                  signal
                );
              },
              {
                schema: WaveSpeedAlibabaHappywanPrimeVideoExtendRequestSchema,
              }
            ),
            // POST https://api.wavespeed.ai/api/v3/alibaba/happywan-prime/motion-control
            // Docs: https://wavespeed.ai/models/alibaba/happywan-prime/motion-control
            motionControl: Object.assign(
              async (
                body: WaveSpeedAlibabaHappywanPrimeMotionControlRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/alibaba/happywan-prime/motion-control",
                  body,
                  signal
                );
              },
              {
                schema: WaveSpeedAlibabaHappywanPrimeMotionControlRequestSchema,
              }
            ),
            // POST https://api.wavespeed.ai/api/v3/alibaba/happywan-prime/talking-avatar
            // Docs: https://wavespeed.ai/models/alibaba/happywan-prime/talking-avatar
            talkingAvatar: Object.assign(
              async (
                body: WaveSpeedAlibabaHappywanPrimeTalkingAvatarRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/alibaba/happywan-prime/talking-avatar",
                  body,
                  signal
                );
              },
              {
                schema: WaveSpeedAlibabaHappywanPrimeTalkingAvatarRequestSchema,
              }
            ),
          },
          wan2p7: {
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/alibaba/wan-2.7/video-edit
            // Docs: https://wavespeed.ai/models/alibaba/wan-2.7/video-edit
            videoEdit: Object.assign(
              async (
                body: WaveSpeedAlibabaWan2p7VideoEditRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/alibaba/wan-2.7/video-edit",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedAlibabaWan2p7VideoEditRequestSchema }
            ),
          },
          qwenAudio4: {
            // POST https://api.wavespeed.ai/api/v3/alibaba/qwen-audio-4/tts
            // Docs: https://wavespeed.ai/models/alibaba/qwen-audio-4/tts
            tts: Object.assign(
              async (
                body: WaveSpeedAlibabaQwenAudio4TtsRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/alibaba/qwen-audio-4/tts",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedAlibabaQwenAudio4TtsRequestSchema }
            ),
          },
          qwenImage3p5: {
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/alibaba/qwen-image-3.5/edit
            // Docs: https://wavespeed.ai/models/alibaba/qwen-image-3.5/edit
            edit: Object.assign(
              async (
                body: WaveSpeedAlibabaQwenImage3p5EditRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/alibaba/qwen-image-3.5/edit",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedAlibabaQwenImage3p5EditRequestSchema }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/alibaba/qwen-image-3.5/text-to-image
            // Docs: https://wavespeed.ai/models/alibaba/qwen-image-3.5/text-to-image
            textToImage: Object.assign(
              async (
                body: WaveSpeedAlibabaQwenImage3p5TextToImageRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/alibaba/qwen-image-3.5/text-to-image",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedAlibabaQwenImage3p5TextToImageRequestSchema }
            ),
          },
        },
        heygen: {
          video1p0: {
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/heygen/video-1.0/text-to-video
            // Docs: https://wavespeed.ai/models/heygen/video-1.0/text-to-video
            textToVideo: Object.assign(
              async (
                body: WaveSpeedHeygenVideo1p0TextToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/heygen/video-1.0/text-to-video",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedHeygenVideo1p0TextToVideoRequestSchema }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/heygen/video-1.0/image-to-video
            // Docs: https://wavespeed.ai/models/heygen/video-1.0/image-to-video
            imageToVideo: Object.assign(
              async (
                body: WaveSpeedHeygenVideo1p0ImageToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/heygen/video-1.0/image-to-video",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedHeygenVideo1p0ImageToVideoRequestSchema }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/heygen/video-1.0/reference-to-video
            // Docs: https://wavespeed.ai/models/heygen/video-1.0/reference-to-video
            referenceToVideo: Object.assign(
              async (
                body: WaveSpeedHeygenVideo1p0ReferenceToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/heygen/video-1.0/reference-to-video",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedHeygenVideo1p0ReferenceToVideoRequestSchema }
            ),
          },
          // POST https://api.wavespeed.ai/api/v3/heygen/voice
          // Docs: https://wavespeed.ai/models/heygen/voice
          voice: Object.assign(
            async (body: WaveSpeedHeygenVoiceRequest, signal?: AbortSignal) => {
              return request<WaveSpeedPredictionResponse>(
                "POST",
                "/api/v3/heygen/voice",
                body,
                signal
              );
            },
            {
              schema: WaveSpeedHeygenVoiceRequestSchema,
              // POST https://api.wavespeed.ai/api/v3/heygen/voice/turbo
              // Docs: https://wavespeed.ai/models/heygen/voice/turbo
              turbo: Object.assign(
                async (
                  body: WaveSpeedHeygenVoiceTurboRequest,
                  signal?: AbortSignal
                ) => {
                  return request<WaveSpeedPredictionResponse>(
                    "POST",
                    "/api/v3/heygen/voice/turbo",
                    body,
                    signal
                  );
                },
                { schema: WaveSpeedHeygenVoiceTurboRequestSchema }
              ),
            }
          ),
        },
        minimax: {
          h3: {
            // POST https://api.wavespeed.ai/api/v3/minimax/h3/text-to-video
            // Docs: https://wavespeed.ai/models/minimax/h3/text-to-video
            textToVideo: Object.assign(
              async (
                body: WaveSpeedMinimaxH3TextToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/minimax/h3/text-to-video",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedMinimaxH3TextToVideoRequestSchema }
            ),
            // POST https://api.wavespeed.ai/api/v3/minimax/h3/image-to-video
            // Docs: https://wavespeed.ai/models/minimax/h3/image-to-video
            imageToVideo: Object.assign(
              async (
                body: WaveSpeedMinimaxH3ImageToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/minimax/h3/image-to-video",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedMinimaxH3ImageToVideoRequestSchema }
            ),
            // POST https://api.wavespeed.ai/api/v3/minimax/h3/reference-to-video
            // Docs: https://wavespeed.ai/models/minimax/h3/reference-to-video
            referenceToVideo: Object.assign(
              async (
                body: WaveSpeedMinimaxH3ReferenceToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/minimax/h3/reference-to-video",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedMinimaxH3ReferenceToVideoRequestSchema }
            ),
          },
          h3Highspeed: {
            // POST https://api.wavespeed.ai/api/v3/minimax/h3-highspeed/text-to-video
            // Docs: https://wavespeed.ai/models/minimax/h3-highspeed/text-to-video
            textToVideo: Object.assign(
              async (
                body: WaveSpeedMinimaxH3HighspeedTextToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/minimax/h3-highspeed/text-to-video",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedMinimaxH3HighspeedTextToVideoRequestSchema }
            ),
            // POST https://api.wavespeed.ai/api/v3/minimax/h3-highspeed/image-to-video
            // Docs: https://wavespeed.ai/models/minimax/h3-highspeed/image-to-video
            imageToVideo: Object.assign(
              async (
                body: WaveSpeedMinimaxH3HighspeedImageToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/minimax/h3-highspeed/image-to-video",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedMinimaxH3HighspeedImageToVideoRequestSchema }
            ),
            // POST https://api.wavespeed.ai/api/v3/minimax/h3-highspeed/reference-to-video
            // Docs: https://wavespeed.ai/models/minimax/h3-highspeed/reference-to-video
            referenceToVideo: Object.assign(
              async (
                body: WaveSpeedMinimaxH3HighspeedReferenceToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/minimax/h3-highspeed/reference-to-video",
                  body,
                  signal
                );
              },
              {
                schema:
                  WaveSpeedMinimaxH3HighspeedReferenceToVideoRequestSchema,
              }
            ),
          },
          h3Lite: {
            // POST https://api.wavespeed.ai/api/v3/minimax/h3-lite/text-to-video
            // Docs: https://wavespeed.ai/models/minimax/h3-lite/text-to-video
            textToVideo: Object.assign(
              async (
                body: WaveSpeedMinimaxH3LiteTextToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/minimax/h3-lite/text-to-video",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedMinimaxH3LiteTextToVideoRequestSchema }
            ),
            // POST https://api.wavespeed.ai/api/v3/minimax/h3-lite/image-to-video
            // Docs: https://wavespeed.ai/models/minimax/h3-lite/image-to-video
            imageToVideo: Object.assign(
              async (
                body: WaveSpeedMinimaxH3LiteImageToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/minimax/h3-lite/image-to-video",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedMinimaxH3LiteImageToVideoRequestSchema }
            ),
            // POST https://api.wavespeed.ai/api/v3/minimax/h3-lite/reference-to-video
            // Docs: https://wavespeed.ai/models/minimax/h3-lite/reference-to-video
            referenceToVideo: Object.assign(
              async (
                body: WaveSpeedMinimaxH3LiteReferenceToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/minimax/h3-lite/reference-to-video",
                  body,
                  signal
                );
              },
              {
                schema: WaveSpeedMinimaxH3LiteReferenceToVideoRequestSchema,
              }
            ),
          },
        },
        bytedance: {
          seedance2p6: {
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/bytedance/seedance-2.6/image-to-video
            // Docs: https://wavespeed.ai/models/bytedance/seedance-2.6/image-to-video
            imageToVideo: Object.assign(
              async (
                body: WaveSpeedBytedanceSeedance2p6ImageToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/bytedance/seedance-2.6/image-to-video",
                  body,
                  signal
                );
              },
              {
                schema: WaveSpeedBytedanceSeedance2p6ImageToVideoRequestSchema,
              }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/bytedance/seedance-2.6/reference-to-video
            // Docs: https://wavespeed.ai/models/bytedance/seedance-2.6/reference-to-video
            referenceToVideo: Object.assign(
              async (
                body: WaveSpeedBytedanceSeedance2p6ReferenceToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/bytedance/seedance-2.6/reference-to-video",
                  body,
                  signal
                );
              },
              {
                schema:
                  WaveSpeedBytedanceSeedance2p6ReferenceToVideoRequestSchema,
              }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/bytedance/seedance-2.6/video-edit
            // Docs: https://wavespeed.ai/models/bytedance/seedance-2.6/video-edit
            videoEdit: Object.assign(
              async (
                body: WaveSpeedBytedanceSeedance2p6VideoEditRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/bytedance/seedance-2.6/video-edit",
                  body,
                  signal
                );
              },
              {
                schema: WaveSpeedBytedanceSeedance2p6VideoEditRequestSchema,
              }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/bytedance/seedance-2.6/video-extend
            // Docs: https://wavespeed.ai/models/bytedance/seedance-2.6/video-extend
            videoExtend: Object.assign(
              async (
                body: WaveSpeedBytedanceSeedance2p6VideoExtendRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/bytedance/seedance-2.6/video-extend",
                  body,
                  signal
                );
              },
              {
                schema: WaveSpeedBytedanceSeedance2p6VideoExtendRequestSchema,
              }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/bytedance/seedance-2.6/text-to-video
            // Docs: https://wavespeed.ai/models/bytedance/seedance-2.6/text-to-video
            textToVideo: Object.assign(
              async (
                body: WaveSpeedBytedanceSeedance2p6TextToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/bytedance/seedance-2.6/text-to-video",
                  body,
                  signal
                );
              },
              {
                schema: WaveSpeedBytedanceSeedance2p6TextToVideoRequestSchema,
              }
            ),
          },
          seedance2p6Flash: {
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/bytedance/seedance-2.6-flash/image-to-video
            // Docs: https://wavespeed.ai/models/bytedance/seedance-2.6-flash/image-to-video
            imageToVideo: Object.assign(
              async (
                body: WaveSpeedBytedanceSeedance2p6FlashImageToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/bytedance/seedance-2.6-flash/image-to-video",
                  body,
                  signal
                );
              },
              {
                schema:
                  WaveSpeedBytedanceSeedance2p6FlashImageToVideoRequestSchema,
              }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/bytedance/seedance-2.6-flash/reference-to-video
            // Docs: https://wavespeed.ai/models/bytedance/seedance-2.6-flash/reference-to-video
            referenceToVideo: Object.assign(
              async (
                body: WaveSpeedBytedanceSeedance2p6FlashReferenceToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/bytedance/seedance-2.6-flash/reference-to-video",
                  body,
                  signal
                );
              },
              {
                schema:
                  WaveSpeedBytedanceSeedance2p6FlashReferenceToVideoRequestSchema,
              }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/bytedance/seedance-2.6-flash/video-edit
            // Docs: https://wavespeed.ai/models/bytedance/seedance-2.6-flash/video-edit
            videoEdit: Object.assign(
              async (
                body: WaveSpeedBytedanceSeedance2p6FlashVideoEditRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/bytedance/seedance-2.6-flash/video-edit",
                  body,
                  signal
                );
              },
              {
                schema:
                  WaveSpeedBytedanceSeedance2p6FlashVideoEditRequestSchema,
              }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/bytedance/seedance-2.6-flash/video-extend
            // Docs: https://wavespeed.ai/models/bytedance/seedance-2.6-flash/video-extend
            videoExtend: Object.assign(
              async (
                body: WaveSpeedBytedanceSeedance2p6FlashVideoExtendRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/bytedance/seedance-2.6-flash/video-extend",
                  body,
                  signal
                );
              },
              {
                schema:
                  WaveSpeedBytedanceSeedance2p6FlashVideoExtendRequestSchema,
              }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/bytedance/seedance-2.6-flash/text-to-video
            // Docs: https://wavespeed.ai/models/bytedance/seedance-2.6-flash/text-to-video
            textToVideo: Object.assign(
              async (
                body: WaveSpeedBytedanceSeedance2p6FlashTextToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/bytedance/seedance-2.6-flash/text-to-video",
                  body,
                  signal
                );
              },
              {
                schema:
                  WaveSpeedBytedanceSeedance2p6FlashTextToVideoRequestSchema,
              }
            ),
          },
          seedance2p5: {
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/bytedance/seedance-2.5/text-to-video
            // Docs: https://wavespeed.ai/models/bytedance/seedance-2.5/text-to-video
            textToVideo: Object.assign(
              async (
                body: WaveSpeedBytedanceSeedance2p5TextToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/bytedance/seedance-2.5/text-to-video",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedBytedanceSeedance2p5TextToVideoRequestSchema }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/bytedance/seedance-2.5/image-to-video
            // Docs: https://wavespeed.ai/models/bytedance/seedance-2.5/image-to-video
            imageToVideo: Object.assign(
              async (
                body: WaveSpeedBytedanceSeedance2p5ImageToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/bytedance/seedance-2.5/image-to-video",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedBytedanceSeedance2p5ImageToVideoRequestSchema }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/bytedance/seedance-2.5/video-edit
            // Docs: https://wavespeed.ai/models/bytedance/seedance-2.5/video-edit
            videoEdit: Object.assign(
              async (
                body: WaveSpeedBytedanceSeedance2p5VideoEditRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/bytedance/seedance-2.5/video-edit",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedBytedanceSeedance2p5VideoEditRequestSchema }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/bytedance/seedance-2.5/reference-to-video
            // Docs: https://wavespeed.ai/models/bytedance/seedance-2.5/reference-to-video
            referenceToVideo: Object.assign(
              async (
                body: WaveSpeedBytedanceSeedance2p5ReferenceToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/bytedance/seedance-2.5/reference-to-video",
                  body,
                  signal
                );
              },
              {
                schema:
                  WaveSpeedBytedanceSeedance2p5ReferenceToVideoRequestSchema,
              }
            ),
          },
          seedance2p5Flash: {
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/bytedance/seedance-2.5-flash/image-to-video
            // Docs: https://wavespeed.ai/models/bytedance/seedance-2.5-flash/image-to-video
            imageToVideo: Object.assign(
              async (
                body: WaveSpeedBytedanceSeedance2p5FlashImageToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/bytedance/seedance-2.5-flash/image-to-video",
                  body,
                  signal
                );
              },
              {
                schema:
                  WaveSpeedBytedanceSeedance2p5FlashImageToVideoRequestSchema,
              }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/bytedance/seedance-2.5-flash/image-to-video-spicy
            // Docs: https://wavespeed.ai/models/bytedance/seedance-2.5-flash/image-to-video-spicy
            imageToVideoSpicy: Object.assign(
              async (
                body: WaveSpeedBytedanceSeedance2p5FlashImageToVideoSpicyRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/bytedance/seedance-2.5-flash/image-to-video-spicy",
                  body,
                  signal
                );
              },
              {
                schema:
                  WaveSpeedBytedanceSeedance2p5FlashImageToVideoSpicyRequestSchema,
              }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/bytedance/seedance-2.5-flash/image-to-video-turbo
            // Docs: https://wavespeed.ai/models/bytedance/seedance-2.5-flash/image-to-video-turbo
            imageToVideoTurbo: Object.assign(
              async (
                body: WaveSpeedBytedanceSeedance2p5FlashImageToVideoTurboRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/bytedance/seedance-2.5-flash/image-to-video-turbo",
                  body,
                  signal
                );
              },
              {
                schema:
                  WaveSpeedBytedanceSeedance2p5FlashImageToVideoTurboRequestSchema,
              }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/bytedance/seedance-2.5-flash/motion-control
            // Docs: https://wavespeed.ai/models/bytedance/seedance-2.5-flash/motion-control
            motionControl: Object.assign(
              async (
                body: WaveSpeedBytedanceSeedance2p5FlashMotionControlRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/bytedance/seedance-2.5-flash/motion-control",
                  body,
                  signal
                );
              },
              {
                schema:
                  WaveSpeedBytedanceSeedance2p5FlashMotionControlRequestSchema,
              }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/bytedance/seedance-2.5-flash/reference-to-video
            // Docs: https://wavespeed.ai/models/bytedance/seedance-2.5-flash/reference-to-video
            referenceToVideo: Object.assign(
              async (
                body: WaveSpeedBytedanceSeedance2p5FlashReferenceToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/bytedance/seedance-2.5-flash/reference-to-video",
                  body,
                  signal
                );
              },
              {
                schema:
                  WaveSpeedBytedanceSeedance2p5FlashReferenceToVideoRequestSchema,
              }
            ),
          },
          seedance2p0: {
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/bytedance/seedance-2.0/text-to-video
            // Docs: https://wavespeed.ai/models/bytedance/seedance-2.0/text-to-video
            textToVideo: Object.assign(
              async (
                body: WaveSpeedBytedanceSeedance2p0TextToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/bytedance/seedance-2.0/text-to-video",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedBytedanceSeedance2p0TextToVideoRequestSchema }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/bytedance/seedance-2.0/image-to-video
            // Docs: https://wavespeed.ai/models/bytedance/seedance-2.0/image-to-video
            imageToVideo: Object.assign(
              async (
                body: WaveSpeedBytedanceSeedance2p0ImageToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/bytedance/seedance-2.0/image-to-video",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedBytedanceSeedance2p0ImageToVideoRequestSchema }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/bytedance/seedance-2.0/video-edit
            // Docs: https://wavespeed.ai/models/bytedance/seedance-2.0/video-edit
            videoEdit: Object.assign(
              async (
                body: WaveSpeedBytedanceSeedance2p0VideoEditRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/bytedance/seedance-2.0/video-edit",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedBytedanceSeedance2p0VideoEditRequestSchema }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/bytedance/seedance-2.0/reference-to-video
            // Docs: https://wavespeed.ai/models/bytedance/seedance-2.0/reference-to-video
            referenceToVideo: Object.assign(
              async (
                body: WaveSpeedBytedanceSeedance2p0ReferenceToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/bytedance/seedance-2.0/reference-to-video",
                  body,
                  signal
                );
              },
              {
                schema:
                  WaveSpeedBytedanceSeedance2p0ReferenceToVideoRequestSchema,
              }
            ),
          },
          // sig-ok: version dots become "p" (fal dot rule)
          // POST https://api.wavespeed.ai/api/v3/bytedance/seedream-v5.5
          // Docs: https://wavespeed.ai/models/bytedance/seedream-v5.5
          seedreamV5p5: Object.assign(
            async (
              body: WaveSpeedBytedanceSeedreamV5p5Request,
              signal?: AbortSignal
            ) =>
              request<WaveSpeedPredictionResponse>(
                "POST",
                "/api/v3/bytedance/seedream-v5.5",
                body,
                signal
              ),
            {
              schema: WaveSpeedBytedanceSeedreamV5p5RequestSchema,
              // sig-ok: version dots become "p" (fal dot rule)
              // POST https://api.wavespeed.ai/api/v3/bytedance/seedream-v5.5/edit
              // Docs: https://wavespeed.ai/models/bytedance/seedream-v5.5/edit
              edit: Object.assign(
                async (
                  body: WaveSpeedBytedanceSeedreamV5p5EditRequest,
                  signal?: AbortSignal
                ) => {
                  return request<WaveSpeedPredictionResponse>(
                    "POST",
                    "/api/v3/bytedance/seedream-v5.5/edit",
                    body,
                    signal
                  );
                },
                { schema: WaveSpeedBytedanceSeedreamV5p5EditRequestSchema }
              ),
              // sig-ok: version dots become "p" (fal dot rule)
              // POST https://api.wavespeed.ai/api/v3/bytedance/seedream-v5.5/layer-decomposition
              // Docs: https://wavespeed.ai/models/bytedance/seedream-v5.5/layer-decomposition
              layerDecomposition: Object.assign(
                async (
                  body: WaveSpeedBytedanceSeedreamV5p5LayerDecompositionRequest,
                  signal?: AbortSignal
                ) => {
                  return request<WaveSpeedPredictionResponse>(
                    "POST",
                    "/api/v3/bytedance/seedream-v5.5/layer-decomposition",
                    body,
                    signal
                  );
                },
                {
                  schema:
                    WaveSpeedBytedanceSeedreamV5p5LayerDecompositionRequestSchema,
                }
              ),
            }
          ),
        },
        blackForestLabs: {
          flux3: {
            // POST https://api.wavespeed.ai/api/v3/black-forest-labs/flux-3/text-to-video
            // Docs: https://wavespeed.ai/models/black-forest-labs/flux-3/text-to-video
            textToVideo: Object.assign(
              async (
                body: WaveSpeedBlackForestLabsFlux3TextToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/black-forest-labs/flux-3/text-to-video",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedBlackForestLabsFlux3TextToVideoRequestSchema }
            ),
            // POST https://api.wavespeed.ai/api/v3/black-forest-labs/flux-3/image-to-video
            // Docs: https://wavespeed.ai/models/black-forest-labs/flux-3/image-to-video
            imageToVideo: Object.assign(
              async (
                body: WaveSpeedBlackForestLabsFlux3ImageToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/black-forest-labs/flux-3/image-to-video",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedBlackForestLabsFlux3ImageToVideoRequestSchema }
            ),
          },
          flux3p1Image: {
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/black-forest-labs/flux-3.1-image/text-to-image
            // Docs: https://wavespeed.ai/models/black-forest-labs/flux-3.1-image/text-to-image
            textToImage: Object.assign(
              async (
                body: WaveSpeedBlackForestLabsFlux3p1ImageTextToImageRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/black-forest-labs/flux-3.1-image/text-to-image",
                  body,
                  signal
                );
              },
              {
                schema:
                  WaveSpeedBlackForestLabsFlux3p1ImageTextToImageRequestSchema,
              }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/black-forest-labs/flux-3.1-image/edit
            // Docs: https://wavespeed.ai/models/black-forest-labs/flux-3.1-image/edit
            edit: Object.assign(
              async (
                body: WaveSpeedBlackForestLabsFlux3p1ImageEditRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/black-forest-labs/flux-3.1-image/edit",
                  body,
                  signal
                );
              },
              {
                schema: WaveSpeedBlackForestLabsFlux3p1ImageEditRequestSchema,
              }
            ),
          },
          flux3p1Video: {
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/black-forest-labs/flux-3.1-video/image-to-video
            // Docs: https://wavespeed.ai/models/black-forest-labs/flux-3.1-video/image-to-video
            imageToVideo: Object.assign(
              async (
                body: WaveSpeedBlackForestLabsFlux3p1VideoImageToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/black-forest-labs/flux-3.1-video/image-to-video",
                  body,
                  signal
                );
              },
              {
                schema:
                  WaveSpeedBlackForestLabsFlux3p1VideoImageToVideoRequestSchema,
              }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/black-forest-labs/flux-3.1-video/reference-to-video
            // Docs: https://wavespeed.ai/models/black-forest-labs/flux-3.1-video/reference-to-video
            referenceToVideo: Object.assign(
              async (
                body: WaveSpeedBlackForestLabsFlux3p1VideoReferenceToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/black-forest-labs/flux-3.1-video/reference-to-video",
                  body,
                  signal
                );
              },
              {
                schema:
                  WaveSpeedBlackForestLabsFlux3p1VideoReferenceToVideoRequestSchema,
              }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/black-forest-labs/flux-3.1-video/text-to-video
            // Docs: https://wavespeed.ai/models/black-forest-labs/flux-3.1-video/text-to-video
            textToVideo: Object.assign(
              async (
                body: WaveSpeedBlackForestLabsFlux3p1VideoTextToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/black-forest-labs/flux-3.1-video/text-to-video",
                  body,
                  signal
                );
              },
              {
                schema:
                  WaveSpeedBlackForestLabsFlux3p1VideoTextToVideoRequestSchema,
              }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/black-forest-labs/flux-3.1-video/video-edit
            // Docs: https://wavespeed.ai/models/black-forest-labs/flux-3.1-video/video-edit
            videoEdit: Object.assign(
              async (
                body: WaveSpeedBlackForestLabsFlux3p1VideoVideoEditRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/black-forest-labs/flux-3.1-video/video-edit",
                  body,
                  signal
                );
              },
              {
                schema:
                  WaveSpeedBlackForestLabsFlux3p1VideoVideoEditRequestSchema,
              }
            ),
          },
        },
        google: {
          geminiOmni1p1Flash: {
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/google/gemini-omni-1.1-flash/text-to-video
            // Docs: https://wavespeed.ai/models/google/gemini-omni-1.1-flash/text-to-video
            textToVideo: Object.assign(
              async (
                body: WaveSpeedGoogleGeminiOmni1p1FlashTextToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/google/gemini-omni-1.1-flash/text-to-video",
                  body,
                  signal
                );
              },
              {
                schema:
                  WaveSpeedGoogleGeminiOmni1p1FlashTextToVideoRequestSchema,
              }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/google/gemini-omni-1.1-flash/image-to-video
            // Docs: https://wavespeed.ai/models/google/gemini-omni-1.1-flash/image-to-video
            imageToVideo: Object.assign(
              async (
                body: WaveSpeedGoogleGeminiOmni1p1FlashImageToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/google/gemini-omni-1.1-flash/image-to-video",
                  body,
                  signal
                );
              },
              {
                schema:
                  WaveSpeedGoogleGeminiOmni1p1FlashImageToVideoRequestSchema,
              }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/google/gemini-omni-1.1-flash/video-edit
            // Docs: https://wavespeed.ai/models/google/gemini-omni-1.1-flash/video-edit
            videoEdit: Object.assign(
              async (
                body: WaveSpeedGoogleGeminiOmni1p1FlashVideoEditRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/google/gemini-omni-1.1-flash/video-edit",
                  body,
                  signal
                );
              },
              {
                schema: WaveSpeedGoogleGeminiOmni1p1FlashVideoEditRequestSchema,
              }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/google/gemini-omni-1.1-flash/reference-to-video
            // Docs: https://wavespeed.ai/models/google/gemini-omni-1.1-flash/reference-to-video
            referenceToVideo: Object.assign(
              async (
                body: WaveSpeedGoogleGeminiOmni1p1FlashReferenceToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/google/gemini-omni-1.1-flash/reference-to-video",
                  body,
                  signal
                );
              },
              {
                schema:
                  WaveSpeedGoogleGeminiOmni1p1FlashReferenceToVideoRequestSchema,
              }
            ),
          },
          geminiOmni1p2Flash: {
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/google/gemini-omni-1.2-flash/text-to-video
            // Docs: https://wavespeed.ai/models/google/gemini-omni-1.2-flash/text-to-video
            textToVideo: Object.assign(
              async (
                body: WaveSpeedGoogleGeminiOmni1p2FlashTextToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/google/gemini-omni-1.2-flash/text-to-video",
                  body,
                  signal
                );
              },
              {
                schema:
                  WaveSpeedGoogleGeminiOmni1p2FlashTextToVideoRequestSchema,
              }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/google/gemini-omni-1.2-flash/video-edit
            // Docs: https://wavespeed.ai/models/google/gemini-omni-1.2-flash/video-edit
            videoEdit: Object.assign(
              async (
                body: WaveSpeedGoogleGeminiOmni1p2FlashVideoEditRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/google/gemini-omni-1.2-flash/video-edit",
                  body,
                  signal
                );
              },
              {
                schema: WaveSpeedGoogleGeminiOmni1p2FlashVideoEditRequestSchema,
              }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/google/gemini-omni-1.2-flash/reference-to-video
            // Docs: https://wavespeed.ai/models/google/gemini-omni-1.2-flash/reference-to-video
            referenceToVideo: Object.assign(
              async (
                body: WaveSpeedGoogleGeminiOmni1p2FlashReferenceToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/google/gemini-omni-1.2-flash/reference-to-video",
                  body,
                  signal
                );
              },
              {
                schema:
                  WaveSpeedGoogleGeminiOmni1p2FlashReferenceToVideoRequestSchema,
              }
            ),
          },
          nanoBanana2p1: {
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/google/nano-banana-2.1/text-to-image
            // Docs: https://wavespeed.ai/models/google/nano-banana-2.1/text-to-image
            textToImage: Object.assign(
              async (
                body: WaveSpeedGoogleNanoBanana2p1TextToImageRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/google/nano-banana-2.1/text-to-image",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedGoogleNanoBanana2p1TextToImageRequestSchema }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/google/nano-banana-2.1/edit
            // Docs: https://wavespeed.ai/models/google/nano-banana-2.1/edit
            edit: Object.assign(
              async (
                body: WaveSpeedGoogleNanoBanana2p1EditRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/google/nano-banana-2.1/edit",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedGoogleNanoBanana2p1EditRequestSchema }
            ),
          },
          nanoBanana3: {
            // POST https://api.wavespeed.ai/api/v3/google/nano-banana-3/text-to-image
            // Docs: https://wavespeed.ai/models/google/nano-banana-3/text-to-image
            textToImage: Object.assign(
              async (
                body: WaveSpeedGoogleNanoBanana3TextToImageRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/google/nano-banana-3/text-to-image",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedGoogleNanoBanana3TextToImageRequestSchema }
            ),
            // POST https://api.wavespeed.ai/api/v3/google/nano-banana-3/edit
            // Docs: https://wavespeed.ai/models/google/nano-banana-3/edit
            edit: Object.assign(
              async (
                body: WaveSpeedGoogleNanoBanana3EditRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/google/nano-banana-3/edit",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedGoogleNanoBanana3EditRequestSchema }
            ),
            // POST https://api.wavespeed.ai/api/v3/google/nano-banana-3/text-to-vector
            // Docs: https://wavespeed.ai/models/google/nano-banana-3/text-to-vector
            textToVector: Object.assign(
              async (
                body: WaveSpeedGoogleNanoBanana3TextToVectorRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/google/nano-banana-3/text-to-vector",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedGoogleNanoBanana3TextToVectorRequestSchema }
            ),
            // POST https://api.wavespeed.ai/api/v3/google/nano-banana-3/layer-decomposition
            // Docs: https://wavespeed.ai/models/google/nano-banana-3/layer-decomposition
            layerDecomposition: Object.assign(
              async (
                body: WaveSpeedGoogleNanoBanana3LayerDecompositionRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/google/nano-banana-3/layer-decomposition",
                  body,
                  signal
                );
              },
              {
                schema:
                  WaveSpeedGoogleNanoBanana3LayerDecompositionRequestSchema,
              }
            ),
            // POST https://api.wavespeed.ai/api/v3/google/nano-banana-3/upscale
            // Docs: https://wavespeed.ai/models/google/nano-banana-3/upscale
            upscale: Object.assign(
              async (
                body: WaveSpeedGoogleNanoBanana3UpscaleRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/google/nano-banana-3/upscale",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedGoogleNanoBanana3UpscaleRequestSchema }
            ),
          },
          lyria3Pro: {
            // POST https://api.wavespeed.ai/api/v3/google/lyria-3-pro/music
            // Docs: https://wavespeed.ai/models/google/lyria-3-pro/music
            music: Object.assign(
              async (
                body: WaveSpeedGoogleLyria3ProMusicRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/google/lyria-3-pro/music",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedGoogleLyria3ProMusicRequestSchema }
            ),
          },
          lyria3p5: {
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/google/lyria-3.5/music
            // Docs: https://wavespeed.ai/models/google/lyria-3.5/music
            music: Object.assign(
              async (
                body: WaveSpeedGoogleLyria3p5MusicRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/google/lyria-3.5/music",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedGoogleLyria3p5MusicRequestSchema }
            ),
          },
          lyria4: {
            // POST https://api.wavespeed.ai/api/v3/google/lyria-4/music
            // Docs: https://wavespeed.ai/models/google/lyria-4/music
            music: Object.assign(
              async (
                body: WaveSpeedGoogleLyria4MusicRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/google/lyria-4/music",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedGoogleLyria4MusicRequestSchema }
            ),
          },
          gemini3p8Flash: {
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/google/gemini-3.8-flash/text-to-speech
            // Docs: https://wavespeed.ai/models/google/gemini-3.8-flash/text-to-speech
            textToSpeech: Object.assign(
              async (
                body: WaveSpeedGoogleGemini3p8FlashTextToSpeechRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/google/gemini-3.8-flash/text-to-speech",
                  body,
                  signal
                );
              },
              {
                schema: WaveSpeedGoogleGemini3p8FlashTextToSpeechRequestSchema,
              }
            ),
          },
        },
        xAi: {
          grokImagineVideoV1p5: {
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/x-ai/grok-imagine-video-v1.5/image-to-video
            // Docs: https://wavespeed.ai/models/x-ai/grok-imagine-video-v1.5/image-to-video
            imageToVideo: Object.assign(
              async (
                body: WaveSpeedXAiGrokImagineVideoV1p5ImageToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/x-ai/grok-imagine-video-v1.5/image-to-video",
                  body,
                  signal
                );
              },
              {
                schema:
                  WaveSpeedXAiGrokImagineVideoV1p5ImageToVideoRequestSchema,
              }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/x-ai/grok-imagine-video-v1.5/reference-to-video
            // Docs: https://wavespeed.ai/models/x-ai/grok-imagine-video-v1.5/reference-to-video
            referenceToVideo: Object.assign(
              async (
                body: WaveSpeedXAiGrokImagineVideoV1p5ReferenceToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/x-ai/grok-imagine-video-v1.5/reference-to-video",
                  body,
                  signal
                );
              },
              {
                schema:
                  WaveSpeedXAiGrokImagineVideoV1p5ReferenceToVideoRequestSchema,
              }
            ),
          },
          grokImagineImageV2p0: {
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/x-ai/grok-imagine-image-v2.0/text-to-image
            // Docs: https://wavespeed.ai/models/x-ai/grok-imagine-image-v2.0/text-to-image
            textToImage: Object.assign(
              async (
                body: WaveSpeedXAiGrokImagineImageV2p0TextToImageRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/x-ai/grok-imagine-image-v2.0/text-to-image",
                  body,
                  signal
                );
              },
              {
                schema:
                  WaveSpeedXAiGrokImagineImageV2p0TextToImageRequestSchema,
              }
            ),
          },
        },
        wavespeedAi: {
          minimaxH3: {
            // POST https://api.wavespeed.ai/api/v3/wavespeed-ai/minimax-h3/video-edit
            // Docs: https://wavespeed.ai/models/wavespeed-ai/minimax-h3/video-edit
            videoEdit: Object.assign(
              async (
                body: WaveSpeedWavespeedAiMinimaxH3VideoEditRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/wavespeed-ai/minimax-h3/video-edit",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedWavespeedAiMinimaxH3VideoEditRequestSchema }
            ),
            // POST https://api.wavespeed.ai/api/v3/wavespeed-ai/minimax-h3/image-to-video
            // Docs: https://wavespeed.ai/models/wavespeed-ai/minimax-h3/image-to-video
            imageToVideo: Object.assign(
              async (
                body: WaveSpeedWavespeedAiMinimaxH3ImageToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/wavespeed-ai/minimax-h3/image-to-video",
                  body,
                  signal
                );
              },
              {
                schema: WaveSpeedWavespeedAiMinimaxH3ImageToVideoRequestSchema,
              }
            ),
            // POST https://api.wavespeed.ai/api/v3/wavespeed-ai/minimax-h3/text-to-video
            // Docs: https://wavespeed.ai/models/wavespeed-ai/minimax-h3/text-to-video
            textToVideo: Object.assign(
              async (
                body: WaveSpeedWavespeedAiMinimaxH3TextToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/wavespeed-ai/minimax-h3/text-to-video",
                  body,
                  signal
                );
              },
              {
                schema: WaveSpeedWavespeedAiMinimaxH3TextToVideoRequestSchema,
              }
            ),
            // POST https://api.wavespeed.ai/api/v3/wavespeed-ai/minimax-h3/reference-to-video
            // Docs: https://wavespeed.ai/models/wavespeed-ai/minimax-h3/reference-to-video
            referenceToVideo: Object.assign(
              async (
                body: WaveSpeedWavespeedAiMinimaxH3ReferenceToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/wavespeed-ai/minimax-h3/reference-to-video",
                  body,
                  signal
                );
              },
              {
                schema:
                  WaveSpeedWavespeedAiMinimaxH3ReferenceToVideoRequestSchema,
              }
            ),
          },
          minimaxH3Singularity: {
            // POST https://api.wavespeed.ai/api/v3/wavespeed-ai/minimax-h3-singularity/image-to-video
            // Docs: https://wavespeed.ai/models/wavespeed-ai/minimax-h3-singularity/image-to-video
            imageToVideo: Object.assign(
              async (
                body: WaveSpeedWavespeedAiMinimaxH3SingularityImageToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/wavespeed-ai/minimax-h3-singularity/image-to-video",
                  body,
                  signal
                );
              },
              {
                schema:
                  WaveSpeedWavespeedAiMinimaxH3SingularityImageToVideoRequestSchema,
              }
            ),
            // POST https://api.wavespeed.ai/api/v3/wavespeed-ai/minimax-h3-singularity/reference-to-video
            // Docs: https://wavespeed.ai/models/wavespeed-ai/minimax-h3-singularity/reference-to-video
            referenceToVideo: Object.assign(
              async (
                body: WaveSpeedWavespeedAiMinimaxH3SingularityReferenceToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/wavespeed-ai/minimax-h3-singularity/reference-to-video",
                  body,
                  signal
                );
              },
              {
                schema:
                  WaveSpeedWavespeedAiMinimaxH3SingularityReferenceToVideoRequestSchema,
              }
            ),
          },
        },
        runwayml: {
          // POST https://api.wavespeed.ai/api/v3/runwayml/aleph-2
          // Docs: https://wavespeed.ai/models/runwayml/aleph-2
          aleph2: Object.assign(
            async (
              body: WaveSpeedRunwaymlAleph2Request,
              signal?: AbortSignal
            ) => {
              return request<WaveSpeedPredictionResponse>(
                "POST",
                "/api/v3/runwayml/aleph-2",
                body,
                signal
              );
            },
            { schema: WaveSpeedRunwaymlAleph2RequestSchema }
          ),
        },
        kwaivgi: {
          klingV4p0: {
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/kwaivgi/kling-v4.0/image-to-video
            // Docs: https://wavespeed.ai/models/kwaivgi/kling-v4.0/image-to-video
            imageToVideo: Object.assign(
              async (
                body: WaveSpeedKwaivgiKlingV4p0ImageToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/kwaivgi/kling-v4.0/image-to-video",
                  body,
                  signal
                );
              },
              {
                schema: WaveSpeedKwaivgiKlingV4p0ImageToVideoRequestSchema,
              }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/kwaivgi/kling-v4.0/video-extend
            // Docs: https://wavespeed.ai/models/kwaivgi/kling-v4.0/video-extend
            videoExtend: Object.assign(
              async (
                body: WaveSpeedKwaivgiKlingV4p0VideoExtendRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/kwaivgi/kling-v4.0/video-extend",
                  body,
                  signal
                );
              },
              {
                schema: WaveSpeedKwaivgiKlingV4p0VideoExtendRequestSchema,
              }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/kwaivgi/kling-v4.0/video-edit
            // Docs: https://wavespeed.ai/models/kwaivgi/kling-v4.0/video-edit
            videoEdit: Object.assign(
              async (
                body: WaveSpeedKwaivgiKlingV4p0VideoEditRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/kwaivgi/kling-v4.0/video-edit",
                  body,
                  signal
                );
              },
              {
                schema: WaveSpeedKwaivgiKlingV4p0VideoEditRequestSchema,
              }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/kwaivgi/kling-v4.0/reference-to-video
            // Docs: https://wavespeed.ai/models/kwaivgi/kling-v4.0/reference-to-video
            referenceToVideo: Object.assign(
              async (
                body: WaveSpeedKwaivgiKlingV4p0ReferenceToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/kwaivgi/kling-v4.0/reference-to-video",
                  body,
                  signal
                );
              },
              {
                schema: WaveSpeedKwaivgiKlingV4p0ReferenceToVideoRequestSchema,
              }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/kwaivgi/kling-v4.0/text-to-video
            // Docs: https://wavespeed.ai/models/kwaivgi/kling-v4.0/text-to-video
            textToVideo: Object.assign(
              async (
                body: WaveSpeedKwaivgiKlingV4p0TextToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/kwaivgi/kling-v4.0/text-to-video",
                  body,
                  signal
                );
              },
              {
                schema: WaveSpeedKwaivgiKlingV4p0TextToVideoRequestSchema,
              }
            ),
          },
          klingV4p0Flash: {
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/kwaivgi/kling-v4.0-flash/image-to-video
            // Docs: https://wavespeed.ai/models/kwaivgi/kling-v4.0-flash/image-to-video
            imageToVideo: Object.assign(
              async (
                body: WaveSpeedKwaivgiKlingV4p0FlashImageToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/kwaivgi/kling-v4.0-flash/image-to-video",
                  body,
                  signal
                );
              },
              {
                schema: WaveSpeedKwaivgiKlingV4p0FlashImageToVideoRequestSchema,
              }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/kwaivgi/kling-v4.0-flash/video-edit
            // Docs: https://wavespeed.ai/models/kwaivgi/kling-v4.0-flash/video-edit
            videoEdit: Object.assign(
              async (
                body: WaveSpeedKwaivgiKlingV4p0FlashVideoEditRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/kwaivgi/kling-v4.0-flash/video-edit",
                  body,
                  signal
                );
              },
              {
                schema: WaveSpeedKwaivgiKlingV4p0FlashVideoEditRequestSchema,
              }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/kwaivgi/kling-v4.0-flash/reference-to-video
            // Docs: https://wavespeed.ai/models/kwaivgi/kling-v4.0-flash/reference-to-video
            referenceToVideo: Object.assign(
              async (
                body: WaveSpeedKwaivgiKlingV4p0FlashReferenceToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/kwaivgi/kling-v4.0-flash/reference-to-video",
                  body,
                  signal
                );
              },
              {
                schema:
                  WaveSpeedKwaivgiKlingV4p0FlashReferenceToVideoRequestSchema,
              }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/kwaivgi/kling-v4.0-flash/text-to-video
            // Docs: https://wavespeed.ai/models/kwaivgi/kling-v4.0-flash/text-to-video
            textToVideo: Object.assign(
              async (
                body: WaveSpeedKwaivgiKlingV4p0FlashTextToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/kwaivgi/kling-v4.0-flash/text-to-video",
                  body,
                  signal
                );
              },
              {
                schema: WaveSpeedKwaivgiKlingV4p0FlashTextToVideoRequestSchema,
              }
            ),
          },
          klingVideoO3Pro: {
            // POST https://api.wavespeed.ai/api/v3/kwaivgi/kling-video-o3-pro/video-edit
            // Docs: https://wavespeed.ai/models/kwaivgi/kling-video-o3-pro/video-edit
            videoEdit: Object.assign(
              async (
                body: WaveSpeedKwaivgiKlingVideoO3ProVideoEditRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/kwaivgi/kling-video-o3-pro/video-edit",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedKwaivgiKlingVideoO3ProVideoEditRequestSchema }
            ),
          },
          klingImageV4p0: {
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/kwaivgi/kling-image-v4.0/edit
            // Docs: https://wavespeed.ai/models/kwaivgi/kling-image-v4.0/edit
            edit: Object.assign(
              async (
                body: WaveSpeedKwaivgiKlingImageV4p0EditRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/kwaivgi/kling-image-v4.0/edit",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedKwaivgiKlingImageV4p0EditRequestSchema }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/kwaivgi/kling-image-v4.0/image-set
            // Docs: https://wavespeed.ai/models/kwaivgi/kling-image-v4.0/image-set
            imageSet: Object.assign(
              async (
                body: WaveSpeedKwaivgiKlingImageV4p0ImageSetRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/kwaivgi/kling-image-v4.0/image-set",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedKwaivgiKlingImageV4p0ImageSetRequestSchema }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/kwaivgi/kling-image-v4.0/long-image
            // Docs: https://wavespeed.ai/models/kwaivgi/kling-image-v4.0/long-image
            longImage: Object.assign(
              async (
                body: WaveSpeedKwaivgiKlingImageV4p0LongImageRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/kwaivgi/kling-image-v4.0/long-image",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedKwaivgiKlingImageV4p0LongImageRequestSchema }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/kwaivgi/kling-image-v4.0/text-to-image
            // Docs: https://wavespeed.ai/models/kwaivgi/kling-image-v4.0/text-to-image
            textToImage: Object.assign(
              async (
                body: WaveSpeedKwaivgiKlingImageV4p0TextToImageRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/kwaivgi/kling-image-v4.0/text-to-image",
                  body,
                  signal
                );
              },
              {
                schema: WaveSpeedKwaivgiKlingImageV4p0TextToImageRequestSchema,
              }
            ),
          },
        },
        openai: {
          gptImage2p6Flare: {
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/openai/gpt-image-2.6-flare/text-to-image
            // Docs: https://wavespeed.ai/models/openai/gpt-image-2.6-flare/text-to-image
            textToImage: Object.assign(
              async (
                body: WaveSpeedOpenaiGptImage2p6FlareTextToImageRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/openai/gpt-image-2.6-flare/text-to-image",
                  body,
                  signal
                );
              },
              {
                schema: WaveSpeedOpenaiGptImage2p6FlareTextToImageRequestSchema,
              }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/openai/gpt-image-2.6-flare/edit
            // Docs: https://wavespeed.ai/models/openai/gpt-image-2.6-flare/edit
            edit: Object.assign(
              async (
                body: WaveSpeedOpenaiGptImage2p6FlareEditRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/openai/gpt-image-2.6-flare/edit",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedOpenaiGptImage2p6FlareEditRequestSchema }
            ),
          },
          gptImage2p6Sunburst: {
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/openai/gpt-image-2.6-sunburst/text-to-image
            // Docs: https://wavespeed.ai/models/openai/gpt-image-2.6-sunburst/text-to-image
            textToImage: Object.assign(
              async (
                body: WaveSpeedOpenaiGptImage2p6SunburstTextToImageRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/openai/gpt-image-2.6-sunburst/text-to-image",
                  body,
                  signal
                );
              },
              {
                schema:
                  WaveSpeedOpenaiGptImage2p6SunburstTextToImageRequestSchema,
              }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/openai/gpt-image-2.6-sunburst/edit
            // Docs: https://wavespeed.ai/models/openai/gpt-image-2.6-sunburst/edit
            edit: Object.assign(
              async (
                body: WaveSpeedOpenaiGptImage2p6SunburstEditRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/openai/gpt-image-2.6-sunburst/edit",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedOpenaiGptImage2p6SunburstEditRequestSchema }
            ),
          },
          gptImage2p5Sunburst: {
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/openai/gpt-image-2.5-sunburst/text-to-image
            // Docs: https://wavespeed.ai/models/openai/gpt-image-2.5-sunburst/text-to-image
            textToImage: Object.assign(
              async (
                body: WaveSpeedOpenaiGptImage2p5SunburstTextToImageRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/openai/gpt-image-2.5-sunburst/text-to-image",
                  body,
                  signal
                );
              },
              {
                schema:
                  WaveSpeedOpenaiGptImage2p5SunburstTextToImageRequestSchema,
              }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/openai/gpt-image-2.5-sunburst/edit
            // Docs: https://wavespeed.ai/models/openai/gpt-image-2.5-sunburst/edit
            edit: Object.assign(
              async (
                body: WaveSpeedOpenaiGptImage2p5SunburstEditRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/openai/gpt-image-2.5-sunburst/edit",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedOpenaiGptImage2p5SunburstEditRequestSchema }
            ),
          },
          gptImage2p5Flare: {
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/openai/gpt-image-2.5-flare/text-to-image
            // Docs: https://wavespeed.ai/models/openai/gpt-image-2.5-flare/text-to-image
            textToImage: Object.assign(
              async (
                body: WaveSpeedOpenaiGptImage2p5FlareTextToImageRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/openai/gpt-image-2.5-flare/text-to-image",
                  body,
                  signal
                );
              },
              {
                schema: WaveSpeedOpenaiGptImage2p5FlareTextToImageRequestSchema,
              }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/openai/gpt-image-2.5-flare/edit
            // Docs: https://wavespeed.ai/models/openai/gpt-image-2.5-flare/edit
            edit: Object.assign(
              async (
                body: WaveSpeedOpenaiGptImage2p5FlareEditRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/openai/gpt-image-2.5-flare/edit",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedOpenaiGptImage2p5FlareEditRequestSchema }
            ),
          },
          gptImage2: {
            // POST https://api.wavespeed.ai/api/v3/openai/gpt-image-2/text-to-image
            // Docs: https://wavespeed.ai/models/openai/gpt-image-2/text-to-image
            textToImage: Object.assign(
              async (
                body: WaveSpeedOpenaiGptImage2TextToImageRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/openai/gpt-image-2/text-to-image",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedOpenaiGptImage2TextToImageRequestSchema }
            ),
            // POST https://api.wavespeed.ai/api/v3/openai/gpt-image-2/edit
            // Docs: https://wavespeed.ai/models/openai/gpt-image-2/edit
            edit: Object.assign(
              async (
                body: WaveSpeedOpenaiGptImage2EditRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/openai/gpt-image-2/edit",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedOpenaiGptImage2EditRequestSchema }
            ),
          },
        },
        prunaAi: {
          pVideo2Pro: {
            // POST https://api.wavespeed.ai/api/v3/pruna-ai/p-video-2-pro/image-to-video
            // Docs: https://wavespeed.ai/models/pruna-ai/p-video-2-pro/image-to-video
            imageToVideo: Object.assign(
              async (
                body: WaveSpeedPrunaAiPVideo2ProImageToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/pruna-ai/p-video-2-pro/image-to-video",
                  body,
                  signal
                );
              },
              {
                schema: WaveSpeedPrunaAiPVideo2ProImageToVideoRequestSchema,
              }
            ),
          },
        },
        sandAi: {
          magi2: {
            // POST https://api.wavespeed.ai/api/v3/sand-ai/magi-2/image-to-video
            // Docs: https://wavespeed.ai/models/sand-ai/magi-2/image-to-video
            imageToVideo: Object.assign(
              async (
                body: WaveSpeedSandAiMagi2ImageToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/sand-ai/magi-2/image-to-video",
                  body,
                  signal
                );
              },
              {
                schema: WaveSpeedSandAiMagi2ImageToVideoRequestSchema,
              }
            ),
            // POST https://api.wavespeed.ai/api/v3/sand-ai/magi-2/text-to-video
            // Docs: https://wavespeed.ai/models/sand-ai/magi-2/text-to-video
            textToVideo: Object.assign(
              async (
                body: WaveSpeedSandAiMagi2TextToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/sand-ai/magi-2/text-to-video",
                  body,
                  signal
                );
              },
              {
                schema: WaveSpeedSandAiMagi2TextToVideoRequestSchema,
              }
            ),
            // POST https://api.wavespeed.ai/api/v3/sand-ai/magi-2/reference-to-video
            // Docs: https://wavespeed.ai/models/sand-ai/magi-2/reference-to-video
            referenceToVideo: Object.assign(
              async (
                body: WaveSpeedSandAiMagi2ReferenceToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/sand-ai/magi-2/reference-to-video",
                  body,
                  signal
                );
              },
              {
                schema: WaveSpeedSandAiMagi2ReferenceToVideoRequestSchema,
              }
            ),
          },
        },
        skyworkAi: {
          skyreelsV4: {
            // POST https://api.wavespeed.ai/api/v3/skywork-ai/skyreels-v4/text-to-video
            // Docs: https://wavespeed.ai/models/skywork-ai/skyreels-v4/text-to-video
            textToVideo: Object.assign(
              async (
                body: WaveSpeedSkyworkAiSkyreelsV4TextToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/skywork-ai/skyreels-v4/text-to-video",
                  body,
                  signal
                );
              },
              {
                schema: WaveSpeedSkyworkAiSkyreelsV4TextToVideoRequestSchema,
              }
            ),
            // POST https://api.wavespeed.ai/api/v3/skywork-ai/skyreels-v4/image-to-video
            // Docs: https://wavespeed.ai/models/skywork-ai/skyreels-v4/image-to-video
            imageToVideo: Object.assign(
              async (
                body: WaveSpeedSkyworkAiSkyreelsV4ImageToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/skywork-ai/skyreels-v4/image-to-video",
                  body,
                  signal
                );
              },
              {
                schema: WaveSpeedSkyworkAiSkyreelsV4ImageToVideoRequestSchema,
              }
            ),
            // POST https://api.wavespeed.ai/api/v3/skywork-ai/skyreels-v4/reference-to-video
            // Docs: https://wavespeed.ai/models/skywork-ai/skyreels-v4/reference-to-video
            referenceToVideo: Object.assign(
              async (
                body: WaveSpeedSkyworkAiSkyreelsV4ReferenceToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/skywork-ai/skyreels-v4/reference-to-video",
                  body,
                  signal
                );
              },
              {
                schema:
                  WaveSpeedSkyworkAiSkyreelsV4ReferenceToVideoRequestSchema,
              }
            ),
          },
        },
        microsoft: {
          maiImage2p7: {
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/microsoft/mai-image-2.7/edit
            // Docs: https://wavespeed.ai/models/microsoft/mai-image-2.7/edit
            edit: Object.assign(
              async (
                body: WaveSpeedMicrosoftMaiImage2p7EditRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/microsoft/mai-image-2.7/edit",
                  body,
                  signal
                );
              },
              {
                schema: WaveSpeedMicrosoftMaiImage2p7EditRequestSchema,
              }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/microsoft/mai-image-2.7/text-to-image
            // Docs: https://wavespeed.ai/models/microsoft/mai-image-2.7/text-to-image
            textToImage: Object.assign(
              async (
                body: WaveSpeedMicrosoftMaiImage2p7TextToImageRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/microsoft/mai-image-2.7/text-to-image",
                  body,
                  signal
                );
              },
              {
                schema: WaveSpeedMicrosoftMaiImage2p7TextToImageRequestSchema,
              }
            ),
          },
          maiImage2p7Flash: {
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/microsoft/mai-image-2.7-flash/edit
            // Docs: https://wavespeed.ai/models/microsoft/mai-image-2.7-flash/edit
            edit: Object.assign(
              async (
                body: WaveSpeedMicrosoftMaiImage2p7FlashEditRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/microsoft/mai-image-2.7-flash/edit",
                  body,
                  signal
                );
              },
              {
                schema: WaveSpeedMicrosoftMaiImage2p7FlashEditRequestSchema,
              }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/microsoft/mai-image-2.7-flash/text-to-image
            // Docs: https://wavespeed.ai/models/microsoft/mai-image-2.7-flash/text-to-image
            textToImage: Object.assign(
              async (
                body: WaveSpeedMicrosoftMaiImage2p7FlashTextToImageRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/microsoft/mai-image-2.7-flash/text-to-image",
                  body,
                  signal
                );
              },
              {
                schema:
                  WaveSpeedMicrosoftMaiImage2p7FlashTextToImageRequestSchema,
              }
            ),
          },
        },
        elevenlabs: {
          // POST https://api.wavespeed.ai/api/v3/elevenlabs/eleven-v4
          // Docs: https://wavespeed.ai/models/elevenlabs/eleven-v4
          elevenV4: Object.assign(
            async (
              body: WaveSpeedElevenlabsElevenV4Request,
              signal?: AbortSignal
            ) => {
              return request<WaveSpeedPredictionResponse>(
                "POST",
                "/api/v3/elevenlabs/eleven-v4",
                body,
                signal
              );
            },
            { schema: WaveSpeedElevenlabsElevenV4RequestSchema }
          ),
          // POST https://api.wavespeed.ai/api/v3/elevenlabs/eleven-v4-turbo
          // Docs: https://wavespeed.ai/models/elevenlabs/eleven-v4-turbo
          elevenV4Turbo: Object.assign(
            async (
              body: WaveSpeedElevenlabsElevenV4TurboRequest,
              signal?: AbortSignal
            ) => {
              return request<WaveSpeedPredictionResponse>(
                "POST",
                "/api/v3/elevenlabs/eleven-v4-turbo",
                body,
                signal
              );
            },
            { schema: WaveSpeedElevenlabsElevenV4TurboRequestSchema }
          ),
          // POST https://api.wavespeed.ai/api/v3/elevenlabs/music
          // Docs: https://wavespeed.ai/models/elevenlabs/music
          music: Object.assign(
            async (
              body: WaveSpeedElevenlabsMusicRequest,
              signal?: AbortSignal
            ) => {
              return request<WaveSpeedPredictionResponse>(
                "POST",
                "/api/v3/elevenlabs/music",
                body,
                signal
              );
            },
            { schema: WaveSpeedElevenlabsMusicRequestSchema }
          ),
          // POST https://api.wavespeed.ai/api/v3/elevenlabs/music-v2
          // Docs: https://wavespeed.ai/models/elevenlabs/music-v2
          musicV2: Object.assign(
            async (
              body: WaveSpeedElevenlabsMusicV2Request,
              signal?: AbortSignal
            ) => {
              return request<WaveSpeedPredictionResponse>(
                "POST",
                "/api/v3/elevenlabs/music-v2",
                body,
                signal
              );
            },
            { schema: WaveSpeedElevenlabsMusicV2RequestSchema }
          ),
          // POST https://api.wavespeed.ai/api/v3/elevenlabs/scribe-v3
          // Docs: https://wavespeed.ai/models/elevenlabs/scribe-v3
          scribeV3: Object.assign(
            async (
              body: WaveSpeedElevenlabsScribeV3Request,
              signal?: AbortSignal
            ) => {
              return request<WaveSpeedPredictionResponse>(
                "POST",
                "/api/v3/elevenlabs/scribe-v3",
                body,
                signal
              );
            },
            { schema: WaveSpeedElevenlabsScribeV3RequestSchema }
          ),
        },
        murekaAi: {
          murekaV9: {
            // POST https://api.wavespeed.ai/api/v3/mureka-ai/mureka-v9/generate-bgm
            // Docs: https://wavespeed.ai/models/mureka-ai/mureka-v9/generate-bgm
            generateBgm: Object.assign(
              async (
                body: WaveSpeedMurekaAiMurekaV9GenerateBgmRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/mureka-ai/mureka-v9/generate-bgm",
                  body,
                  signal
                );
              },
              {
                schema: WaveSpeedMurekaAiMurekaV9GenerateBgmRequestSchema,
              }
            ),
            // POST https://api.wavespeed.ai/api/v3/mureka-ai/mureka-v9/generate-song
            // Docs: https://wavespeed.ai/models/mureka-ai/mureka-v9/generate-song
            generateSong: Object.assign(
              async (
                body: WaveSpeedMurekaAiMurekaV9GenerateSongRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/mureka-ai/mureka-v9/generate-song",
                  body,
                  signal
                );
              },
              {
                schema: WaveSpeedMurekaAiMurekaV9GenerateSongRequestSchema,
              }
            ),
          },
          murekaV9p5: {
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/mureka-ai/mureka-v9.5/generate-bgm
            // Docs: https://wavespeed.ai/models/mureka-ai/mureka-v9.5/generate-bgm
            generateBgm: Object.assign(
              async (
                body: WaveSpeedMurekaAiMurekaV9p5GenerateBgmRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/mureka-ai/mureka-v9.5/generate-bgm",
                  body,
                  signal
                );
              },
              {
                schema: WaveSpeedMurekaAiMurekaV9p5GenerateBgmRequestSchema,
              }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/mureka-ai/mureka-v9.5/generate-song
            // Docs: https://wavespeed.ai/models/mureka-ai/mureka-v9.5/generate-song
            generateSong: Object.assign(
              async (
                body: WaveSpeedMurekaAiMurekaV9p5GenerateSongRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/mureka-ai/mureka-v9.5/generate-song",
                  body,
                  signal
                );
              },
              {
                schema: WaveSpeedMurekaAiMurekaV9p5GenerateSongRequestSchema,
              }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/mureka-ai/mureka-v9.5/prompt-to-song
            // Docs: https://wavespeed.ai/models/mureka-ai/mureka-v9.5/prompt-to-song
            promptToSong: Object.assign(
              async (
                body: WaveSpeedMurekaAiMurekaV9p5PromptToSongRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/mureka-ai/mureka-v9.5/prompt-to-song",
                  body,
                  signal
                );
              },
              {
                schema: WaveSpeedMurekaAiMurekaV9p5PromptToSongRequestSchema,
              }
            ),
          },
          murekaV9p6: {
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/mureka-ai/mureka-v9.6/generate-bgm
            // Docs: https://wavespeed.ai/models/mureka-ai/mureka-v9.6/generate-bgm
            generateBgm: Object.assign(
              async (
                body: WaveSpeedMurekaAiMurekaV9p6GenerateBgmRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/mureka-ai/mureka-v9.6/generate-bgm",
                  body,
                  signal
                );
              },
              {
                schema: WaveSpeedMurekaAiMurekaV9p6GenerateBgmRequestSchema,
              }
            ),
            // sig-ok: version dots become "p" (fal dot rule)
            // POST https://api.wavespeed.ai/api/v3/mureka-ai/mureka-v9.6/generate-song
            // Docs: https://wavespeed.ai/models/mureka-ai/mureka-v9.6/generate-song
            generateSong: Object.assign(
              async (
                body: WaveSpeedMurekaAiMurekaV9p6GenerateSongRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/mureka-ai/mureka-v9.6/generate-song",
                  body,
                  signal
                );
              },
              {
                schema: WaveSpeedMurekaAiMurekaV9p6GenerateSongRequestSchema,
              }
            ),
          },
        },
        pixverse: {
          pixverseV7: {
            // POST https://api.wavespeed.ai/api/v3/pixverse/pixverse-v7/image-to-video
            // Docs: https://wavespeed.ai/models/pixverse/pixverse-v7/image-to-video
            imageToVideo: Object.assign(
              async (
                body: WaveSpeedPixversePixverseV7ImageToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/pixverse/pixverse-v7/image-to-video",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedPixversePixverseV7ImageToVideoRequestSchema }
            ),
            // POST https://api.wavespeed.ai/api/v3/pixverse/pixverse-v7/reference-to-video
            // Docs: https://wavespeed.ai/models/pixverse/pixverse-v7/reference-to-video
            referenceToVideo: Object.assign(
              async (
                body: WaveSpeedPixversePixverseV7ReferenceToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/pixverse/pixverse-v7/reference-to-video",
                  body,
                  signal
                );
              },
              {
                schema:
                  WaveSpeedPixversePixverseV7ReferenceToVideoRequestSchema,
              }
            ),
            // POST https://api.wavespeed.ai/api/v3/pixverse/pixverse-v7/text-to-video
            // Docs: https://wavespeed.ai/models/pixverse/pixverse-v7/text-to-video
            textToVideo: Object.assign(
              async (
                body: WaveSpeedPixversePixverseV7TextToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/pixverse/pixverse-v7/text-to-video",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedPixversePixverseV7TextToVideoRequestSchema }
            ),
          },
        },
        meta: {
          museImage2: {
            // POST https://api.wavespeed.ai/api/v3/meta/muse-image-2/text-to-image
            // Docs: https://wavespeed.ai/models/meta/muse-image-2/text-to-image
            textToImage: Object.assign(
              async (
                body: WaveSpeedMetaMuseImage2TextToImageRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/meta/muse-image-2/text-to-image",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedMetaMuseImage2TextToImageRequestSchema }
            ),
          },
          museVideo2: {
            // POST https://api.wavespeed.ai/api/v3/meta/muse-video-2/text-to-video
            // Docs: https://wavespeed.ai/models/meta/muse-video-2/text-to-video
            textToVideo: Object.assign(
              async (
                body: WaveSpeedMetaMuseVideo2TextToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/meta/muse-video-2/text-to-video",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedMetaMuseVideo2TextToVideoRequestSchema }
            ),
            // POST https://api.wavespeed.ai/api/v3/meta/muse-video-2/reference-to-video
            // Docs: https://wavespeed.ai/models/meta/muse-video-2/reference-to-video
            referenceToVideo: Object.assign(
              async (
                body: WaveSpeedMetaMuseVideo2ReferenceToVideoRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/meta/muse-video-2/reference-to-video",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedMetaMuseVideo2ReferenceToVideoRequestSchema }
            ),
            // POST https://api.wavespeed.ai/api/v3/meta/muse-video-2/video-edit
            // Docs: https://wavespeed.ai/models/meta/muse-video-2/video-edit
            videoEdit: Object.assign(
              async (
                body: WaveSpeedMetaMuseVideo2VideoEditRequest,
                signal?: AbortSignal
              ) => {
                return request<WaveSpeedPredictionResponse>(
                  "POST",
                  "/api/v3/meta/muse-video-2/video-edit",
                  body,
                  signal
                );
              },
              { schema: WaveSpeedMetaMuseVideo2VideoEditRequestSchema }
            ),
          },
        },
      },
    },
  });
}
