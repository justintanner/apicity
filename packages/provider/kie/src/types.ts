import type { KieMediaModel } from "./zod";

export interface ApicitySchemaIssue {
  path: readonly PropertyKey[];
  message: string;
  code?: string;
}

export interface ApicitySchemaError {
  issues: readonly ApicitySchemaIssue[];
}

export type ApicitySafeParseResult<T> =
  | { success: true; data: T }
  | { success: false; error: ApicitySchemaError };

export interface ApicitySchema<T = unknown> {
  parse(data: unknown): T;
  safeParse(data: unknown): ApicitySafeParseResult<T>;
  description?: string;
}

// ---------------------------------------------------------------------------
// Request types — derived from Zod schemas (source of truth in zod.ts)
// ---------------------------------------------------------------------------

export type {
  KieMediaModel,
  MediaType,
  KlingElement,
  MultiShotPrompt,
  KlingVideoRequest,
  KlingVideoRequestInput,
  KlingVideoParsedRequest,
  KlingMotionControlRequest,
  KlingMotionControlRequestInput,
  KlingMotionControlParsedRequest,
  KlingV3TurboImageToVideoRequest,
  KlingV3TurboImageToVideoRequestInput,
  KlingV3TurboImageToVideoParsedRequest,
  KlingV3TurboTextToVideoRequest,
  KlingV3TurboTextToVideoRequestInput,
  KlingV3TurboTextToVideoParsedRequest,
  KlingMarketDuration,
  KlingCfgScale,
  Kling26TextToVideoRequest,
  Kling26TextToVideoRequestInput,
  Kling26TextToVideoParsedRequest,
  Kling26ImageToVideoRequest,
  Kling26ImageToVideoRequestInput,
  Kling26ImageToVideoParsedRequest,
  Kling26MotionControlRequest,
  Kling26MotionControlRequestInput,
  Kling26MotionControlParsedRequest,
  KlingAiAvatarProRequest,
  KlingAiAvatarProRequestInput,
  KlingAiAvatarProParsedRequest,
  KlingAiAvatarStandardRequest,
  KlingAiAvatarStandardRequestInput,
  KlingAiAvatarStandardParsedRequest,
  KlingV21MasterImageToVideoRequest,
  KlingV21MasterImageToVideoRequestInput,
  KlingV21MasterImageToVideoParsedRequest,
  KlingV21MasterTextToVideoRequest,
  KlingV21MasterTextToVideoRequestInput,
  KlingV21MasterTextToVideoParsedRequest,
  KlingV21ProRequest,
  KlingV21ProRequestInput,
  KlingV21ProParsedRequest,
  KlingV21StandardRequest,
  KlingV21StandardRequestInput,
  KlingV21StandardParsedRequest,
  KlingV25TurboImageToVideoProRequest,
  KlingV25TurboImageToVideoProRequestInput,
  KlingV25TurboImageToVideoProParsedRequest,
  KlingV25TurboTextToVideoProRequest,
  KlingV25TurboTextToVideoProRequestInput,
  KlingV25TurboTextToVideoProParsedRequest,
  KlingOmniTextToVideoInput,
  KlingOmniTextToVideoParsedInput,
  KlingOmniTextToVideoRequest,
  KlingOmniTextToVideoRequestInput,
  KlingOmniTextToVideoParsedRequest,
  KlingOmniImageToVideoInput,
  KlingOmniImageToVideoParsedInput,
  KlingOmniImageToVideoRequest,
  KlingOmniImageToVideoRequestInput,
  KlingOmniImageToVideoParsedRequest,
  KlingOmniReferenceToVideoInput,
  KlingOmniReferenceToVideoParsedInput,
  KlingOmniReferenceToVideoRequest,
  KlingOmniReferenceToVideoRequestInput,
  KlingOmniReferenceToVideoParsedRequest,
  KlingOmniTransformationInput,
  KlingOmniTransformationParsedInput,
  KlingOmniTransformationRequest,
  KlingOmniTransformationRequestInput,
  KlingOmniTransformationParsedRequest,
  Kling40ReferenceToVideoInput,
  Kling40ReferenceToVideoParsedInput,
  Kling40ReferenceToVideoRequest,
  Kling40ReferenceToVideoRequestInput,
  Kling40ReferenceToVideoParsedRequest,
  Kling40KeyframeToVideoInput,
  Kling40KeyframeToVideoParsedInput,
  Kling40KeyframeToVideoRequest,
  Kling40KeyframeToVideoRequestInput,
  Kling40KeyframeToVideoParsedRequest,
  Kling40FlashKeyframeToVideoRequest,
  Kling40FlashKeyframeToVideoRequestInput,
  Kling40FlashKeyframeToVideoParsedRequest,
  Kling40FlashReferenceToVideoRequest,
  Kling40FlashReferenceToVideoRequestInput,
  Kling40FlashReferenceToVideoParsedRequest,
  Kling45PreviewResolution,
  Kling45PreviewAspectRatio,
  Kling45PreviewTextToVideoAspectRatio,
  Kling45PreviewTextToVideoInput,
  Kling45PreviewTextToVideoParsedInput,
  Kling45PreviewTextToVideoRequest,
  Kling45PreviewTextToVideoRequestInput,
  Kling45PreviewTextToVideoParsedRequest,
  Kling45PreviewImageToVideoInput,
  Kling45PreviewImageToVideoParsedInput,
  Kling45PreviewImageToVideoRequest,
  Kling45PreviewImageToVideoRequestInput,
  Kling45PreviewImageToVideoParsedRequest,
  Kling45PreviewReferenceToVideoInput,
  Kling45PreviewReferenceToVideoParsedInput,
  Kling45PreviewReferenceToVideoRequest,
  Kling45PreviewReferenceToVideoRequestInput,
  Kling45PreviewReferenceToVideoParsedRequest,
  Kling40ImageRequest,
  Kling40ImageRequestInput,
  Kling40ImageParsedRequest,
  Kling40LongImageRequest,
  Kling40LongImageRequestInput,
  Kling40LongImageParsedRequest,
  KieImageUpscaleFactor,
  KieImageUpscaleRequest,
  KieImageUpscaleRequestInput,
  KieImageUpscaleParsedRequest,
  KieVideoUpscaleResolution,
  KieVideoUpscaleRequest,
  KieVideoUpscaleRequestInput,
  KieVideoUpscaleParsedRequest,
  PixverseV6MaxTextToVideoInput,
  PixverseV6MaxTextToVideoParsedInput,
  PixverseV6MaxTextToVideoRequest,
  PixverseV6MaxTextToVideoRequestInput,
  PixverseV6MaxTextToVideoParsedRequest,
  PixverseV6MaxImageToVideoInput,
  PixverseV6MaxImageToVideoParsedInput,
  PixverseV6MaxImageToVideoRequest,
  PixverseV6MaxImageToVideoRequestInput,
  PixverseV6MaxImageToVideoParsedRequest,
  PixverseV7TextToVideoInput,
  PixverseV7TextToVideoParsedInput,
  PixverseV7TextToVideoRequest,
  PixverseV7TextToVideoRequestInput,
  PixverseV7TextToVideoParsedRequest,
  PixverseV7ImageToVideoInput,
  PixverseV7ImageToVideoParsedInput,
  PixverseV7ImageToVideoRequest,
  PixverseV7ImageToVideoRequestInput,
  PixverseV7ImageToVideoParsedRequest,
  PixverseV7ReferenceToVideoInput,
  PixverseV7ReferenceToVideoParsedInput,
  PixverseV7ReferenceToVideoRequest,
  PixverseV7ReferenceToVideoRequestInput,
  PixverseV7ReferenceToVideoParsedRequest,
  GrokTextToImageRequest,
  GrokTextToImageRequestInput,
  GrokTextToImageParsedRequest,
  GrokImageToImageRequest,
  GrokImageToImageRequestInput,
  GrokImageToImageParsedRequest,
  GrokTextToVideoRequest,
  GrokTextToVideoRequestInput,
  GrokTextToVideoParsedRequest,
  GrokImageToVideoRequest,
  GrokImageToVideoRequestInput,
  GrokImageToVideoParsedRequest,
  GrokVideo15Keyframe,
  GrokVideo15PreviewInput,
  GrokVideo15PreviewRequest,
  GrokVideo15PreviewRequestInput,
  GrokVideo15PreviewParsedRequest,
  GrokVideoExtendRequest,
  GrokVideoExtendRequestInput,
  GrokVideoExtendParsedRequest,
  GrokVideoUpscaleRequest,
  GrokVideoUpscaleRequestInput,
  GrokVideoUpscaleParsedRequest,
  GrokImagineImage2TextToImageRequest,
  GrokImagineImage2TextToImageRequestInput,
  GrokImagineImage2TextToImageParsedRequest,
  GrokImagineImage2SegmentMapRequest,
  GrokImagineImage2SegmentMapRequestInput,
  GrokImagineImage2SegmentMapParsedRequest,
  GrokImagineImage2ImageEditAspectRatio,
  GrokImagineImage2ImageEditRequest,
  GrokImagineImage2ImageEditRequestInput,
  GrokImagineImage2ImageEditParsedRequest,
  GrokImagineImage2SegmentEditRequest,
  GrokImagineImage2SegmentEditRequestInput,
  GrokImagineImage2SegmentEditParsedRequest,
  NanoBananaProRequest,
  NanoBananaProRequestInput,
  NanoBananaProParsedRequest,
  NanoBanana2Request,
  NanoBanana2RequestInput,
  NanoBanana2ParsedRequest,
  ViduQ4ReferenceAspectRatio,
  ViduQ4ReferenceToVideoRequest,
  ViduQ4ReferenceToVideoRequestInput,
  ViduQ4ReferenceToVideoParsedRequest,
  ViduQ4Resolution,
  ViduQ4Duration,
  ViduQ4ImageToVideoRequest,
  ViduQ4ImageToVideoRequestInput,
  ViduQ4ImageToVideoParsedRequest,
  Ltx25Fps,
  Ltx25AspectRatio,
  Ltx25FastResolution,
  Ltx25FastDuration,
  Ltx25FastTextToVideoInput,
  Ltx25FastTextToVideoRequest,
  Ltx25FastTextToVideoRequestInput,
  Ltx25FastTextToVideoParsedRequest,
  Ltx25FastImageToVideoInput,
  Ltx25FastImageToVideoRequest,
  Ltx25FastImageToVideoRequestInput,
  Ltx25FastImageToVideoParsedRequest,
  Ltx25FastAudioToVideoInput,
  Ltx25FastAudioToVideoRequest,
  Ltx25FastAudioToVideoRequestInput,
  Ltx25FastAudioToVideoParsedRequest,
  Ltx25ProResolution,
  Ltx25ProDuration,
  Ltx25ProTextToVideoInput,
  Ltx25ProTextToVideoRequest,
  Ltx25ProTextToVideoRequestInput,
  Ltx25ProTextToVideoParsedRequest,
  Ltx25ProImageToVideoInput,
  Ltx25ProImageToVideoRequest,
  Ltx25ProImageToVideoRequestInput,
  Ltx25ProImageToVideoParsedRequest,
  HappyWanResolution,
  HappyWanVideoPrimeResolution,
  HappyWanVideoPrimeDynamicRange,
  HappyWanAspectRatio,
  HappyWanVideoPrimeAspectRatio,
  HappyWanDuration,
  HappyWanReferenceTaskType,
  HappyWanOutputFormat,
  HappyWanVideoInput,
  HappyWanVideoPrimeInput,
  HappyWanVideoRequest,
  HappyWanVideoRequestInput,
  HappyWanVideoParsedRequest,
  HappyWanVideoPrimeRequest,
  HappyWanVideoPrimeRequestInput,
  HappyWanVideoPrimeParsedRequest,
  MuseImage20AspectRatio,
  MuseImage20Resolution,
  MuseImage20OutputFormat,
  MuseImage20Input,
  MuseImage20ParsedInput,
  MuseImage20Request,
  MuseImage20RequestInput,
  MuseImage20ParsedRequest,
  MuseVideo20Ratio,
  MuseVideo20Input,
  MuseVideo20ParsedInput,
  MuseVideo20Request,
  MuseVideo20RequestInput,
  MuseVideo20ParsedRequest,
  Magi2Resolution,
  Magi2ImageToVideoInput,
  Magi2ImageToVideoParsedInput,
  Magi2ImageToVideoRequest,
  Magi2ImageToVideoRequestInput,
  Magi2ImageToVideoParsedRequest,
  Magi2AspectRatio,
  Magi2ReferenceToVideoInput,
  Magi2ReferenceToVideoParsedInput,
  Magi2ReferenceToVideoRequest,
  Magi2ReferenceToVideoRequestInput,
  Magi2ReferenceToVideoParsedRequest,
  NanoBanana21Request,
  NanoBanana21RequestInput,
  NanoBanana21ParsedRequest,
  NanoBanana3Request,
  NanoBanana3RequestInput,
  NanoBanana3ParsedRequest,
  NanoBanana3LayerDecompositionRequest,
  NanoBanana3LayerDecompositionRequestInput,
  NanoBanana3LayerDecompositionParsedRequest,
  NanoBanana3SegmentRequest,
  NanoBanana3SegmentRequestInput,
  NanoBanana3SegmentParsedRequest,
  SunoMusicGenerateRequest,
  SunoMusicGenerateRequestInput,
  SunoMusicGenerateParsedRequest,
  SunoSpeechInput,
  SunoSpeechParsedInput,
  SunoSpeechRequest,
  SunoSpeechRequestInput,
  SunoSpeechParsedRequest,
  SunoSpeechTrack,
  SunoSpeechTaskResultJson,
  NanoBanana3UpscaleRequest,
  NanoBanana3UpscaleRequestInput,
  NanoBanana3UpscaleParsedRequest,
  NanoBanana2LiteAspectRatio,
  NanoBanana2LiteRequest,
  NanoBanana2LiteRequestInput,
  NanoBanana2LiteParsedRequest,
  GptImageToImageRequest,
  GptImageToImageRequestInput,
  GptImageToImageParsedRequest,
  GptImage15TextToImageAspectRatio,
  GptImage15TextToImageRequest,
  GptImage15TextToImageRequestInput,
  GptImage15TextToImageParsedRequest,
  GptImage2ImageToImageRequest,
  GptImage2ImageToImageRequestInput,
  GptImage2ImageToImageParsedRequest,
  GptImage2TextToImageRequest,
  GptImage2TextToImageRequestInput,
  GptImage2TextToImageParsedRequest,
  GptImage25FlareTextToImageRequest,
  GptImage25FlareTextToImageRequestInput,
  GptImage25FlareTextToImageParsedRequest,
  GptImage25FlareImageToImageRequest,
  GptImage25FlareImageToImageRequestInput,
  GptImage25FlareImageToImageParsedRequest,
  GptImage25SunburstTextToImageRequest,
  GptImage25SunburstTextToImageRequestInput,
  GptImage25SunburstTextToImageParsedRequest,
  GptImage25SunburstImageToImageRequest,
  GptImage25SunburstImageToImageRequestInput,
  GptImage25SunburstImageToImageParsedRequest,
  GptImage26SunburstTextToImageRequest,
  GptImage26SunburstTextToImageRequestInput,
  GptImage26SunburstTextToImageParsedRequest,
  GptImage26SunburstImageToImageRequest,
  GptImage26SunburstImageToImageRequestInput,
  GptImage26SunburstImageToImageParsedRequest,
  GptImage26FlareTextToImageRequest,
  GptImage26FlareTextToImageRequestInput,
  GptImage26FlareTextToImageParsedRequest,
  GptImage26FlareImageToImageRequest,
  GptImage26FlareImageToImageRequestInput,
  GptImage26FlareImageToImageParsedRequest,
  GptImage26EconomyAspectRatio,
  GptImage26EconomyOutputFormat,
  GptImage26EconomyFrameCount,
  GptImage26EconomyTextToImageRequest,
  GptImage26EconomyTextToImageRequestInput,
  GptImage26EconomyTextToImageParsedRequest,
  GptImage26EconomyImageToImageOutputFormat,
  GptImage26EconomyImageToImageRequest,
  GptImage26EconomyImageToImageRequestInput,
  GptImage26EconomyImageToImageParsedRequest,
  Seedream55Size,
  Seedream55OutputFormat,
  Seedream55Background,
  Seedream55ImageToImageRequest,
  Seedream55ImageToImageRequestInput,
  Seedream55ImageToImageParsedRequest,
  Seedream55TextToImageRequest,
  Seedream55TextToImageRequestInput,
  Seedream55TextToImageParsedRequest,
  Seedream55LayerDecompositionRequest,
  Seedream55LayerDecompositionRequestInput,
  Seedream55LayerDecompositionParsedRequest,
  SeedreamImageToImageRequest,
  SeedreamImageToImageRequestInput,
  SeedreamImageToImageParsedRequest,
  SeedreamTextToImageRequest,
  SeedreamTextToImageRequestInput,
  SeedreamTextToImageParsedRequest,
  SeedreamProImageToImageRequest,
  SeedreamProImageToImageRequestInput,
  SeedreamProImageToImageParsedRequest,
  SeedreamFlashImageToImageRequest,
  SeedreamFlashImageToImageRequestInput,
  SeedreamFlashImageToImageParsedRequest,
  SeedreamFlashTextToImageRequest,
  SeedreamFlashTextToImageRequestInput,
  SeedreamFlashTextToImageParsedRequest,
  SeedreamProTextToImageRequest,
  SeedreamProTextToImageRequestInput,
  SeedreamProTextToImageParsedRequest,
  SeedreamFlashLayerDecompositionRequest,
  SeedreamFlashLayerDecompositionRequestInput,
  SeedreamFlashLayerDecompositionParsedRequest,
  SeedreamProLayerDecompositionRequest,
  SeedreamProLayerDecompositionRequestInput,
  SeedreamProLayerDecompositionParsedRequest,
  Seedream45TextToImageRequest,
  Seedream45TextToImageRequestInput,
  Seedream45TextToImageParsedRequest,
  Seedream45EditRequest,
  Seedream45EditRequestInput,
  Seedream45EditParsedRequest,
  Qwen2TextToImageRequest,
  Qwen2TextToImageRequestInput,
  Qwen2TextToImageParsedRequest,
  Qwen2ImageEditRequest,
  Qwen2ImageEditRequestInput,
  Qwen2ImageEditParsedRequest,
  Qwen21AspectRatio,
  Qwen21Resolution,
  Qwen21Background,
  Qwen21OutputFormat,
  Qwen21TextToImageRequest,
  Qwen21TextToImageRequestInput,
  Qwen21TextToImageParsedRequest,
  Qwen21ImageToImageRequest,
  Qwen21ImageToImageRequestInput,
  Qwen21ImageToImageParsedRequest,
  Qwen3Resolution,
  Qwen3ImageSize,
  Qwen3OutputFormat,
  Qwen3TextToImageRequest,
  Qwen3TextToImageRequestInput,
  Qwen3TextToImageParsedRequest,
  Qwen3ImageToImageRequest,
  Qwen3ImageToImageRequestInput,
  Qwen3ImageToImageParsedRequest,
  Qwen3ProTextToImageRequest,
  Qwen3ProTextToImageRequestInput,
  Qwen3ProTextToImageParsedRequest,
  Qwen3ProImageToImageRequest,
  Qwen3ProImageToImageRequestInput,
  Qwen3ProImageToImageParsedRequest,
  QwenImageSize,
  QwenAcceleration,
  QwenImageEditNumImages,
  QwenTextToImageRequest,
  QwenTextToImageRequestInput,
  QwenTextToImageParsedRequest,
  QwenImageEditRequest,
  QwenImageEditRequestInput,
  QwenImageEditParsedRequest,
  QwenImageToImageRequest,
  QwenImageToImageRequestInput,
  QwenImageToImageParsedRequest,
  Seedance2FastRequest,
  Seedance2FastRequestInput,
  Seedance2FastParsedRequest,
  Seedance2Request,
  Seedance2RequestInput,
  Seedance2ParsedRequest,
  Seedance2MiniInput,
  Seedance2MiniRequest,
  Seedance2MiniRequestInput,
  Seedance2MiniParsedRequest,
  Seedance25Input,
  Seedance25DraftInput,
  Seedance25Request,
  Seedance25DraftRequest,
  Seedance25RequestInput,
  Seedance25DraftRequestInput,
  Seedance25ParsedRequest,
  Seedance25DraftParsedRequest,
  Seedance25FlashInput,
  Seedance25FlashRequest,
  Seedance25FlashRequestInput,
  Seedance25FlashParsedRequest,
  Seedance26Input,
  Seedance26Request,
  Seedance26RequestInput,
  Seedance26ParsedRequest,
  Seedance26FlashInput,
  Seedance26FlashRequest,
  Seedance26FlashRequestInput,
  Seedance26FlashParsedRequest,
  BytedanceSeedreamImageSize,
  BytedanceSeedreamInput,
  BytedanceSeedreamRequest,
  BytedanceSeedreamRequestInput,
  BytedanceSeedreamParsedRequest,
  BytedanceSeedreamV4ImageSize,
  BytedanceSeedreamV4ImageResolution,
  BytedanceSeedreamV4TextToImageInput,
  BytedanceSeedreamV4TextToImageRequest,
  BytedanceSeedreamV4TextToImageRequestInput,
  BytedanceSeedreamV4TextToImageParsedRequest,
  BytedanceSeedreamV4EditInput,
  BytedanceSeedreamV4EditRequest,
  BytedanceSeedreamV4EditRequestInput,
  BytedanceSeedreamV4EditParsedRequest,
  BytedanceV1VideoDuration,
  BytedanceV1VideoResolution,
  BytedanceV1ProFastVideoResolution,
  BytedanceV1LiteTextAspectRatio,
  BytedanceV1ProTextAspectRatio,
  BytedanceV1LiteImageToVideoInput,
  BytedanceV1LiteImageToVideoRequest,
  BytedanceV1LiteImageToVideoRequestInput,
  BytedanceV1LiteImageToVideoParsedRequest,
  BytedanceV1LiteTextToVideoInput,
  BytedanceV1LiteTextToVideoRequest,
  BytedanceV1LiteTextToVideoRequestInput,
  BytedanceV1LiteTextToVideoParsedRequest,
  BytedanceV1ProFastImageToVideoInput,
  BytedanceV1ProFastImageToVideoRequest,
  BytedanceV1ProFastImageToVideoRequestInput,
  BytedanceV1ProFastImageToVideoParsedRequest,
  BytedanceV1ProImageToVideoInput,
  BytedanceV1ProImageToVideoRequest,
  BytedanceV1ProImageToVideoRequestInput,
  BytedanceV1ProImageToVideoParsedRequest,
  BytedanceV1ProTextToVideoInput,
  BytedanceV1ProTextToVideoRequest,
  BytedanceV1ProTextToVideoRequestInput,
  BytedanceV1ProTextToVideoParsedRequest,
  BytedanceSeedAudio15OutputFormat,
  BytedanceSeedAudio15TextToAudioInput,
  BytedanceSeedAudio15TextToAudioParsedInput,
  BytedanceSeedAudio15TextToAudioRequest,
  BytedanceSeedAudio15TextToAudioRequestInput,
  BytedanceSeedAudio15TextToAudioParsedRequest,
  BytedanceSeedAudio15TextToAudioTaskResultJson,
  Seedance2MiniTaskResultJson,
  Seedance2MiniRecordInfoData,
  Seedance2MiniRecordInfoResponse,
  Wan27ImageToVideoRequest,
  Wan27ImageToVideoRequestInput,
  Wan27ImageToVideoParsedRequest,
  Wan27TextToVideoRequest,
  Wan27TextToVideoRequestInput,
  Wan27TextToVideoParsedRequest,
  Wan27RefToVideoRequest,
  Wan27RefToVideoRequestInput,
  Wan27RefToVideoParsedRequest,
  Wan27VideoEditRequest,
  Wan27VideoEditRequestInput,
  Wan27VideoEditParsedRequest,
  Wan27ImageColorPalette,
  Wan27ImageRequest,
  Wan27ImageRequestInput,
  Wan27ImageParsedRequest,
  Wan27ImageProRequest,
  Wan27ImageProRequestInput,
  Wan27ImageProParsedRequest,
  Wan22A14bTurboResolution,
  Wan22A14bTurboAcceleration,
  Wan22A14bTurboAspectRatio,
  Wan22ExtendedResolution,
  Wan25Duration,
  Wan25Resolution,
  Wan25AspectRatio,
  Wan26Duration,
  Wan26VideoDuration,
  Wan26Resolution,
  Wan22A14bImageToVideoTurboRequest,
  Wan22A14bImageToVideoTurboRequestInput,
  Wan22A14bImageToVideoTurboParsedRequest,
  Wan22A14bSpeechToVideoTurboRequest,
  Wan22A14bSpeechToVideoTurboRequestInput,
  Wan22A14bSpeechToVideoTurboParsedRequest,
  Wan22A14bTextToVideoTurboRequest,
  Wan22A14bTextToVideoTurboRequestInput,
  Wan22A14bTextToVideoTurboParsedRequest,
  Wan22AnimateMoveRequest,
  Wan22AnimateMoveRequestInput,
  Wan22AnimateMoveParsedRequest,
  Wan22AnimateReplaceRequest,
  Wan22AnimateReplaceRequestInput,
  Wan22AnimateReplaceParsedRequest,
  Wan25ImageToVideoRequest,
  Wan25ImageToVideoRequestInput,
  Wan25ImageToVideoParsedRequest,
  Wan25TextToVideoRequest,
  Wan25TextToVideoRequestInput,
  Wan25TextToVideoParsedRequest,
  Wan26FlashImageToVideoRequest,
  Wan26FlashImageToVideoRequestInput,
  Wan26FlashImageToVideoParsedRequest,
  Wan26FlashVideoToVideoRequest,
  Wan26FlashVideoToVideoRequestInput,
  Wan26FlashVideoToVideoParsedRequest,
  Wan26ImageToVideoRequest,
  Wan26ImageToVideoRequestInput,
  Wan26ImageToVideoParsedRequest,
  Wan26TextToVideoRequest,
  Wan26TextToVideoRequestInput,
  Wan26TextToVideoParsedRequest,
  Wan26VideoToVideoRequest,
  Wan26VideoToVideoRequestInput,
  Wan26VideoToVideoParsedRequest,
  Wan27TaskResultJson,
  Wan27VideoResult,
  Wan27ImageResult,
  MiniMaxH3TextToVideoInput,
  MiniMaxH3TextToVideoParsedInput,
  MiniMaxH3TextToVideoRequest,
  MiniMaxH3TextToVideoRequestInput,
  MiniMaxH3TextToVideoParsedRequest,
  MiniMaxH3ImageToVideoInput,
  MiniMaxH3ImageToVideoParsedInput,
  MiniMaxH3ImageToVideoRequest,
  MiniMaxH3ImageToVideoRequestInput,
  MiniMaxH3ImageToVideoParsedRequest,
  MiniMaxH3ReferenceToVideoInput,
  MiniMaxH3ReferenceToVideoParsedInput,
  MiniMaxH3ReferenceToVideoRequest,
  MiniMaxH3ReferenceToVideoRequestInput,
  MiniMaxH3ReferenceToVideoParsedRequest,
  MiniMaxH3TextToImageRequest,
  MiniMaxH3TextToImageRequestInput,
  MiniMaxH3TextToImageParsedRequest,
  MiniMaxH3ImageEditRequest,
  MiniMaxH3ImageEditRequestInput,
  MiniMaxH3ImageEditParsedRequest,
  MiniMaxH3ImageTaskResultJson,
  GoogleGeminiTtsInput,
  GoogleGeminiTtsParsedInput,
  GoogleGemini25ProTtsRequest,
  GoogleGemini25ProTtsRequestInput,
  GoogleGemini25ProTtsParsedRequest,
  GoogleGemini38FlashLiteTtsRequest,
  GoogleGemini38FlashLiteTtsRequestInput,
  GoogleGemini38FlashLiteTtsParsedRequest,
  GoogleGemini38FlashTtsRequest,
  GoogleGemini38FlashTtsRequestInput,
  GoogleGemini38FlashTtsParsedRequest,
  GoogleGemini31FlashTtsRequest,
  GoogleGemini31FlashTtsRequestInput,
  GoogleGemini31FlashTtsParsedRequest,
  GoogleImagen4AspectRatio,
  GoogleImagen4Request,
  GoogleImagen4RequestInput,
  GoogleImagen4ParsedRequest,
  GoogleImagen4FastRequest,
  GoogleImagen4FastRequestInput,
  GoogleImagen4FastParsedRequest,
  GoogleImagen4UltraRequest,
  GoogleImagen4UltraRequestInput,
  GoogleImagen4UltraParsedRequest,
  GoogleNanoBananaAspectRatio,
  GoogleNanoBananaOutputFormat,
  GoogleNanoBananaRequest,
  GoogleNanoBananaRequestInput,
  GoogleNanoBananaParsedRequest,
  GoogleNanoBananaEditRequest,
  GoogleNanoBananaEditRequestInput,
  GoogleNanoBananaEditParsedRequest,
  TopazUpscaleFactor,
  TopazImageUpscaleRequest,
  TopazImageUpscaleRequestInput,
  TopazImageUpscaleParsedRequest,
  TopazVideoUpscaleRequest,
  TopazVideoUpscaleRequestInput,
  TopazVideoUpscaleParsedRequest,
  InfinitalkFromAudioResolution,
  InfinitalkFromAudioRequest,
  InfinitalkFromAudioRequestInput,
  InfinitalkFromAudioParsedRequest,
  ZImageAspectRatio,
  ZImageRequest,
  ZImageRequestInput,
  ZImageParsedRequest,
  Flux2TextToImageAspectRatio,
  Flux2ImageToImageAspectRatio,
  Flux2Resolution,
  Flux3KleinAspectRatio,
  Flux3KleinResolution,
  Flux3KleinTextToImageRequest,
  Flux3KleinTextToImageRequestInput,
  Flux3KleinTextToImageParsedRequest,
  Flux3KleinEditImageRequest,
  Flux3KleinEditImageRequestInput,
  Flux3KleinEditImageParsedRequest,
  Flux2ProTextToImageRequest,
  Flux2ProTextToImageRequestInput,
  Flux2ProTextToImageParsedRequest,
  Flux2FlexTextToImageRequest,
  Flux2FlexTextToImageRequestInput,
  Flux2FlexTextToImageParsedRequest,
  Flux2ProImageToImageRequest,
  Flux2ProImageToImageRequestInput,
  Flux2ProImageToImageParsedRequest,
  Flux2FlexImageToImageRequest,
  Flux2FlexImageToImageRequestInput,
  Flux2FlexImageToImageParsedRequest,
  IdeogramRenderingSpeed,
  IdeogramImageSize,
  IdeogramNumImages,
  IdeogramV3Style,
  IdeogramCharacterStyle,
  IdeogramV3TextToImageRequest,
  IdeogramV3TextToImageRequestInput,
  IdeogramV3TextToImageParsedRequest,
  IdeogramV3EditRequest,
  IdeogramV3EditRequestInput,
  IdeogramV3EditParsedRequest,
  IdeogramV3RemixRequest,
  IdeogramV3RemixRequestInput,
  IdeogramV3RemixParsedRequest,
  IdeogramCharacterRequest,
  IdeogramCharacterRequestInput,
  IdeogramCharacterParsedRequest,
  IdeogramCharacterEditRequest,
  IdeogramCharacterEditRequestInput,
  IdeogramCharacterEditParsedRequest,
  IdeogramCharacterRemixRequest,
  IdeogramCharacterRemixRequestInput,
  IdeogramCharacterRemixParsedRequest,
  HailuoDuration,
  Hailuo02StandardResolution,
  Hailuo23Resolution,
  Hailuo02TextToVideoProRequest,
  Hailuo02TextToVideoProRequestInput,
  Hailuo02TextToVideoProParsedRequest,
  Hailuo02TextToVideoStandardRequest,
  Hailuo02TextToVideoStandardRequestInput,
  Hailuo02TextToVideoStandardParsedRequest,
  Hailuo02ImageToVideoProRequest,
  Hailuo02ImageToVideoProRequestInput,
  Hailuo02ImageToVideoProParsedRequest,
  Hailuo02ImageToVideoStandardRequest,
  Hailuo02ImageToVideoStandardRequestInput,
  Hailuo02ImageToVideoStandardParsedRequest,
  Hailuo23ImageToVideoProRequest,
  Hailuo23ImageToVideoProRequestInput,
  Hailuo23ImageToVideoProParsedRequest,
  Hailuo23ImageToVideoStandardRequest,
  Hailuo23ImageToVideoStandardRequestInput,
  Hailuo23ImageToVideoStandardParsedRequest,
  MediaGenerationRequest,
  MediaGenerationRequestInput,
  MediaGenerationParsedRequest,
  RecordInfoRequest,
  RecordInfoRequestInput,
  TaskResponseParsed,
  UploadMediaRequest,
  UploadMediaRequestInput,
  UploadMediaParsedRequest,
  FileUrlUploadRequest,
  FileUrlUploadRequestInput,
  FileUrlUploadParsedRequest,
  FileBase64UploadRequest,
  FileBase64UploadRequestInput,
  FileBase64UploadParsedRequest,
  DownloadUrlRequest,
  DownloadUrlRequestInput,
  DownloadUrlParsedRequest,
  Gpt4oImageDownloadUrlRequest,
  Gpt4oImageDownloadUrlRequestInput,
  Gpt4oImageDownloadUrlParsedRequest,
  KieOptions,
  // Standalone parameter union types
  KlingDuration,
  KlingAspectRatio,
  KlingMode,
  KlingV3TurboDuration,
  KlingV3TurboTextToVideoDuration,
  KlingV3TurboResolution,
  KlingV3TurboAspectRatio,
  GrokImagineMode,
  GrokTextToVideoMode,
  GrokImageToVideoMode,
  GrokTextToVideoAspectRatio,
  GrokImageToVideoAspectRatio,
  GrokTextToVideoDuration,
  GrokImagineDuration,
  GrokImageToVideoDuration,
  GrokImagineResolution,
  GrokVideo15AspectRatio,
  NanoBananaResolution,
  NanoBananaOutputFormat,
  NanoBanana3AspectRatio,
  NanoBanana3Resolution,
  NanoBanana3Background,
  NanoBanana3OutputFormat,
  NanoBanana3LayerDecompositionNumLayers,
  NanoBanana3SegmentPlacement,
  SunoMusicModel,
  SunoMusicPersonaModel,
  SunoSpeechModel,
  SunoSpeechVocalGender,
  NanoBanana3UpscaleResolution,
  NanoBanana3UpscaleOutputFormat,
  GptImageQuality,
  GptImage2Background,
  GptImage2ImageToImageAspectRatio,
  GptImage2ImageToImageResolution,
  GptImage2TextToImageAspectRatio,
  GptImage2TextToImageResolution,
  GptImage25AspectRatio,
  GptImage25Resolution,
  GptImage25Background,
  GptImage26AspectRatio,
  GptImage26Resolution,
  GptImage26Quality,
  GptImage26Background,
  GptImage26OutputFormat,
  GptImage26Complexity,
  GptImage26Moderation,
  GptImage26SvgModel,
  Wan27Resolution,
  Wan27AspectRatio,
  Wan27AudioSetting,
  Wan27ImageResolution,
  Wan27ImageAspectRatio,
  Wan27VideoEditDuration,
  Seedance2MiniResolution,
  Seedance2MiniAspectRatio,
  Seedance2MiniTaskState,
  MiniMaxH3Prompt,
  MiniMaxH3Duration,
  MiniMaxH3Resolution,
  MiniMaxH3FixedAspectRatio,
  MiniMaxH3ReferenceAspectRatio,
  MiniMaxH3MediaAddress,
  MiniMaxH3ImageAspectRatio,
  MiniMaxH3ImageResolution,
  MiniMaxH3ImageOutputFormat,
  KlingOmniResolution,
  KlingOmniDuration,
  KlingOmniAspectRatio,
  KlingOmniMediaReference,
  KlingOmniMultiShotPrompt,
  KlingOmniElement,
  Kling40Resolution,
  Kling40DynamicRange,
  Kling40Duration,
  Kling40AspectRatio,
  Kling40ElementTag,
  Kling40Element,
  Kling40Voice,
  Kling40TaskResultJson,
  Kling40FlashDuration,
  Kling40FlashResolution,
  Kling40FlashElement,
  Kling40ImageMode,
  Kling40ImageResolution,
  Kling40ImageAspectRatio,
  Kling40ImageElement,
  Kling40LongImageSkill,
  Kling40LongImageLength,
  Kling40LongImageResolution,
  PixverseV6MaxTaskResultJson,
  PixverseV7Quality,
  Omnihuman20TaskResultJson,
  GoogleGeminiTtsVoiceName,
  GoogleGeminiTtsAccent,
  GoogleGeminiTtsStyle,
  GoogleGeminiTtsPace,
  GoogleGeminiTtsSpeakerId,
  GoogleGeminiTtsSpeaker,
  GoogleGeminiTtsDialogueTurn,
  HappyHorseResolution,
  HappyHorseAspectRatio,
  HappyHorse11AspectRatio,
  HappyHorseAudioSetting,
  HappyHorseDuration,
  Omnihuman15OutputResolution,
  VolcengineVideoToVideoLipSyncMode,
  GeminiOmniVideoDuration,
  GeminiOmniVideoAspectRatio,
  GeminiOmniVideoResolution,
  GoogleGeminiOmniFlash11Resolution,
  GoogleGeminiOmniFlash12AspectRatio,
  HappyHorseTextToVideoRequest,
  HappyHorseTextToVideoRequestInput,
  HappyHorseTextToVideoParsedRequest,
  HappyHorseImageToVideoRequest,
  HappyHorseImageToVideoRequestInput,
  HappyHorseImageToVideoParsedRequest,
  HappyHorseReferenceToVideoRequest,
  HappyHorseReferenceToVideoRequestInput,
  HappyHorseReferenceToVideoParsedRequest,
  HappyHorseVideoEditRequest,
  HappyHorseVideoEditRequestInput,
  HappyHorseVideoEditParsedRequest,
  HappyHorse11TextToVideoRequest,
  HappyHorse11TextToVideoRequestInput,
  HappyHorse11TextToVideoParsedRequest,
  HappyHorse11ImageToVideoRequest,
  HappyHorse11ImageToVideoRequestInput,
  HappyHorse11ImageToVideoParsedRequest,
  HappyHorse11ReferenceToVideoRequest,
  HappyHorse11ReferenceToVideoRequestInput,
  HappyHorse11ReferenceToVideoParsedRequest,
  HappyHorse11CreateTaskResponse,
  Omnihuman15Request,
  Omnihuman15RequestInput,
  Omnihuman15ParsedRequest,
  Omnihuman15HumanIdentificationRequest,
  Omnihuman15HumanIdentificationRequestInput,
  Omnihuman15HumanIdentificationParsedRequest,
  Omnihuman15SubjectDetectionRequest,
  Omnihuman15SubjectDetectionRequestInput,
  Omnihuman15SubjectDetectionParsedRequest,
  Omnihuman20Input,
  Omnihuman20ParsedInput,
  Omnihuman20Request,
  Omnihuman20RequestInput,
  Omnihuman20ParsedRequest,
  LongcatAvatar16Resolution,
  LongcatAvatar16Input,
  LongcatAvatar16ParsedInput,
  LongcatAvatar16Request,
  LongcatAvatar16RequestInput,
  LongcatAvatar16ParsedRequest,
  LongcatAvatar16TaskResultJson,
  NvidiaNemotron35TranscribeTargetLanguage,
  NvidiaNemotron35TranscribeInput,
  NvidiaNemotron35TranscribeParsedInput,
  NvidiaNemotron35TranscribeRequest,
  NvidiaNemotron35TranscribeRequestInput,
  NvidiaNemotron35TranscribeParsedRequest,
  NvidiaNemotron35TranscribeResultObject,
  NvidiaNemotron35TranscribeTaskResultJson,
  VolcengineVideoToVideoLipSyncRequest,
  VolcengineVideoToVideoLipSyncRequestInput,
  VolcengineVideoToVideoLipSyncParsedRequest,
  GeminiOmniVideoRequest,
  GeminiOmniVideoRequestInput,
  GeminiOmniVideoParsedRequest,
  GoogleGeminiOmniFlash11Request,
  GoogleGeminiOmniFlash11RequestInput,
  GoogleGeminiOmniFlash11ParsedRequest,
  GoogleGeminiOmniFlash12Request,
  GoogleGeminiOmniFlash12RequestInput,
  GoogleGeminiOmniFlash12ParsedRequest,
  GoogleGeminiOmniFlash12ExtendRequest,
  GoogleGeminiOmniFlash12ExtendRequestInput,
  GoogleGeminiOmniFlash12ExtendParsedRequest,
  ElevenLabsAudioIsolationRequest,
  ElevenLabsAudioIsolationRequestInput,
  ElevenLabsAudioIsolationParsedRequest,
  ElevenLabsTextToDialogueV3Request,
  ElevenLabsTextToDialogueV3RequestInput,
  ElevenLabsTextToDialogueV3ParsedRequest,
  ElevenLabsTextToSpeechMultilingualV2Request,
  ElevenLabsTextToSpeechMultilingualV2RequestInput,
  ElevenLabsTextToSpeechMultilingualV2ParsedRequest,
  ElevenLabsTextToSpeechTurbo25Request,
  ElevenLabsTextToSpeechTurbo25RequestInput,
  ElevenLabsTextToSpeechTurbo25ParsedRequest,
  ElevenLabsTextToSpeechV4Request,
  ElevenLabsTextToSpeechV4RequestInput,
  ElevenLabsTextToSpeechV4ParsedRequest,
  ElevenLabsTextToSpeechV4TurboRequest,
  ElevenLabsTextToSpeechV4TurboRequestInput,
  ElevenLabsTextToSpeechV4TurboParsedRequest,
  ElevenLabsTextToSpeechV4LanguageCode,
  ElevenLabsTextToSpeechV4AudioEffects,
  ElevenLabsSoundEffectV2Request,
  ElevenLabsSoundEffectV2RequestInput,
  ElevenLabsSoundEffectV2ParsedRequest,
  GeminiOmniAudioVoiceId,
  GeminiOmniAudioCreateRequest,
  GeminiOmniAudioCreateRequestInput,
  GeminiOmniAudioCreateParsedRequest,
  GeminiOmniCharacterCreateRequest,
  GeminiOmniCharacterCreateRequestInput,
  GeminiOmniCharacterCreateParsedRequest,
  GeminiOmniCharacterCreateData,
  GeminiOmniCharacterCreateResponse,
  FluxKontextGenerateRequest,
  FluxKontextGenerateRequestInput,
  FluxKontextGenerateParsedRequest,
  FluxKontextModel,
  FluxKontextAspectRatio,
  Gpt4oImageGenerateRequest,
  Gpt4oImageGenerateRequestInput,
  Gpt4oImageGenerateParsedRequest,
  Gpt4oImageSize,
  Gpt4oImageFallbackModel,
  RunwayGenerateRequest,
  RunwayGenerateRequestInput,
  RunwayGenerateParsedRequest,
  RunwayExtendRequest,
  RunwayExtendRequestInput,
  RunwayExtendParsedRequest,
  RunwayQuality,
  RunwayAspectRatio,
  RunwayDuration,
  FluxKontextRecordInfoRequest,
  FluxKontextRecordInfoRequestInput,
  FluxKontextSuccessFlag,
  FluxKontextRecordInfoData,
  FluxKontextRecordInfoResponse,
  KieGeminiRole,
  KieGeminiThinkingLevel,
  KieGeminiInlineData,
  KieGeminiFileData,
  KieGeminiPart,
  KieGeminiContent,
  KieGeminiFunctionParameters,
  KieGeminiFunctionDeclaration,
  KieGeminiGoogleSearch,
  KieGeminiGoogleSearchTool,
  KieGeminiFunctionDeclarationsTool,
  KieGeminiTool,
  KieGeminiThinkingConfig,
  KieGeminiGenerationConfig,
  KieGemini36FlashStreamGenerateContentRequest,
  KieGemini36FlashStreamGenerateContentParsedRequest,
  KieGemini37FlashStreamGenerateContentRequest,
  KieGemini37FlashStreamGenerateContentParsedRequest,
  KieGemini38FlashStreamGenerateContentRequest,
  KieGemini38FlashStreamGenerateContentParsedRequest,
  KieGemini4NeonStreamGenerateContentRequest,
  KieGemini4NeonStreamGenerateContentParsedRequest,
  KieGemini4NeonThinkingLevel,
  KieGemini4NeonThinkingConfig,
  KieGemini4NeonGenerationConfig,
  KieResponsesModel,
  KieResponsesReasoningEffort,
  KieResponsesMessageRole,
  KieResponsesInputText,
  KieResponsesInputImage,
  KieResponsesInputFile,
  KieResponsesInputContent,
  KieResponsesInputMessage,
  KieResponsesReasoning,
  KieResponsesWebSearchTool,
  KieResponsesFunctionTool,
  KieResponsesTool,
  KieResponsesRequest,
  KieResponsesParsedRequest,
  KieGrokResponsesModel,
  KieGrokResponsesRequest,
  KieXaiResponsesModel,
  KieXaiResponsesRequest,
  KieApiResponsesModel,
  KieApiResponsesRequest,
  KieOpenAiResponsesModel,
  KieOpenAiResponsesRequest,
  KieOpenAiResponsesParsedRequest,
  KieResponsesThinking,
  KieResponsesTextFormat,
  KieResponsesText,
} from "./zod";

// ---------------------------------------------------------------------------
// Response types (hand-written — not schema-ified yet)
// ---------------------------------------------------------------------------

export interface KieApiEnvelope<T = Record<string, unknown>> {
  code: number;
  msg: string;
  data?: T;
}

export type TaskResponse = KieApiEnvelope<{ taskId: string }>;

export interface UploadFileData {
  fileName: string;
  filePath: string;
  downloadUrl: string;
  fileSize: number;
  mimeType: string;
  uploadedAt: string;
}

export interface UploadMediaResponse {
  success: boolean;
  code: number;
  msg: string;
  data?: UploadFileData;
}

export type DownloadUrlResponse = KieApiEnvelope<string>;

/** Same envelope as common download-url: `data` is the temporary URL string. */
export type Gpt4oImageDownloadUrlResponse = KieApiEnvelope<string>;

export type KieTaskState =
  | "waiting"
  | "queuing"
  | "generating"
  | "success"
  | "fail";

export interface KieTaskInfoData {
  taskId?: string;
  model?: string;
  state?: string;
  param?: string;
  resultJson?: string;
  failCode?: string;
  failMsg?: string;
  costTime?: number;
  completeTime?: number;
  createTime?: number;
  updateTime?: number;
  progress?: number;
}

export type KieTaskInfo = KieApiEnvelope<KieTaskInfoData>;
export type KieCreditsResponse = KieApiEnvelope<number>;

export type Gpt4oImageStatus =
  | "GENERATING"
  | "SUCCESS"
  | "CREATE_TASK_FAILED"
  | "GENERATE_FAILED";

export interface Gpt4oImageRecordInfoData {
  taskId?: string;
  paramJson?: string;
  completeTime?: number | null;
  response?: {
    resultUrls?: string[];
  } | null;
  successFlag?: number;
  status?: Gpt4oImageStatus;
  errorCode?: number | null;
  errorMessage?: string | null;
  createTime?: number | null;
  progress?: string | null;
}

export interface Gpt4oImageRecordInfo {
  code: number;
  msg: string;
  data?: Gpt4oImageRecordInfoData | null;
}

export interface RunwayVideoInfo {
  videoId?: string;
  taskId?: string;
  videoUrl?: string;
  imageUrl?: string;
}

export interface RunwayGenerateParam {
  prompt?: string;
  imageUrl?: string;
  expandPrompt?: boolean;
  [key: string]: unknown;
}

export interface RunwayRecordDetailData {
  taskId?: string;
  parentTaskId?: string | null;
  generateParam?: RunwayGenerateParam | null;
  state?: string;
  generateTime?: string | null;
  videoInfo?: RunwayVideoInfo | null;
  failCode?: number | null;
  failMsg?: string | null;
  expireFlag?: number | null;
}

export interface RunwayRecordDetail {
  code: number;
  msg: string;
  data?: RunwayRecordDetailData | null;
}

export interface GeminiOmniAudioCreateData {
  audioId: string;
  kieAudioId: string;
  name: string;
}

export type GeminiOmniAudioCreateResponse =
  KieApiEnvelope<GeminiOmniAudioCreateData>;

// ---------------------------------------------------------------------------
// Model input schema types (for parameter discovery / UI generation)
// ---------------------------------------------------------------------------

export type PayloadFieldType =
  | "string"
  | "number"
  | "integer"
  | "boolean"
  | "array"
  | "object";

export interface PayloadFieldSchema {
  type: PayloadFieldType;
  acceptedTypes?: readonly PayloadFieldType[];
  required?: boolean;
  description?: string;
  enum?: readonly (string | number | boolean)[];
  minimum?: number;
  maximum?: number;
  exclusiveMinimum?: number;
  exclusiveMaximum?: number;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  minItems?: number;
  maxItems?: number;
  default?: string | number | boolean | null | readonly unknown[];
  items?: PayloadFieldSchema;
  properties?: Record<string, PayloadFieldSchema>;
}

export interface ModelInputSchema {
  type: "image" | "video" | "audio" | "transcription";
  fields: Record<string, PayloadFieldSchema>;
}

// ---------------------------------------------------------------------------
// Method interface types (endpoint shapes with .schema)
// ---------------------------------------------------------------------------

import type {
  MediaGenerationRequest,
  DownloadUrlRequest,
  Gpt4oImageDownloadUrlRequest,
  UploadMediaRequest,
  FileUrlUploadRequest,
  FileBase64UploadRequest,
  GeminiOmniAudioCreateRequest,
  GeminiOmniCharacterCreateRequest,
  GeminiOmniCharacterCreateResponse,
  FluxKontextGenerateRequest,
  Gpt4oImageGenerateRequest,
  RunwayGenerateRequest,
  RunwayExtendRequest,
  FluxKontextRecordInfoRequest,
  FluxKontextRecordInfoResponse,
  RecordInfoRequest,
  Seedance2MiniRecordInfoResponse,
  KieAnthropicModelsRequest,
  KieModelsRequest,
  KieModelIdRequest,
} from "./zod";

export type { PayGateApproval as KieApproval } from "./paygate";
import type { PayGateApproval as KieApproval } from "./paygate";

interface KieCreateTaskMethod {
  (req: MediaGenerationRequest, approval?: KieApproval): Promise<TaskResponse>;
  schema: ApicitySchema<MediaGenerationRequest>;
}

interface KieDownloadUrlMethod {
  (req: DownloadUrlRequest): Promise<DownloadUrlResponse>;
  schema: ApicitySchema<DownloadUrlRequest>;
}

interface KieGpt4oImageDownloadUrlMethod {
  (req: Gpt4oImageDownloadUrlRequest): Promise<Gpt4oImageDownloadUrlResponse>;
  schema: ApicitySchema<Gpt4oImageDownloadUrlRequest>;
}

interface KieFileStreamUploadMethod {
  (req: UploadMediaRequest): Promise<UploadMediaResponse>;
  schema: ApicitySchema<UploadMediaRequest>;
}

interface KieFileUrlUploadMethod {
  (req: FileUrlUploadRequest): Promise<UploadMediaResponse>;
  schema: ApicitySchema<FileUrlUploadRequest>;
}

interface KieFileBase64UploadMethod {
  (req: FileBase64UploadRequest): Promise<UploadMediaResponse>;
  schema: ApicitySchema<FileBase64UploadRequest>;
}

interface KieGeminiOmniAudioCreateMethod {
  (
    req: GeminiOmniAudioCreateRequest,
    approval?: KieApproval
  ): Promise<GeminiOmniAudioCreateResponse>;
  schema: ApicitySchema<GeminiOmniAudioCreateRequest>;
}

interface KieGeminiOmniCharacterCreateMethod {
  (
    req: GeminiOmniCharacterCreateRequest,
    approval?: KieApproval
  ): Promise<GeminiOmniCharacterCreateResponse>;
  schema: ApicitySchema<GeminiOmniCharacterCreateRequest>;
  responseSchema: ApicitySchema<GeminiOmniCharacterCreateResponse>;
}

interface KieFluxKontextGenerateMethod {
  (
    req: FluxKontextGenerateRequest,
    approval?: KieApproval
  ): Promise<TaskResponse>;
  schema: ApicitySchema<FluxKontextGenerateRequest>;
}

interface KieGpt4oImageGenerateMethod {
  (
    req: Gpt4oImageGenerateRequest,
    approval?: KieApproval
  ): Promise<TaskResponse>;
  schema: ApicitySchema<Gpt4oImageGenerateRequest>;
}

interface KieRecordInfoMethod {
  (taskId: string): Promise<KieTaskInfo>;
  schema: ApicitySchema<RecordInfoRequest>;
  seedance2MiniResponseSchema: ApicitySchema<Seedance2MiniRecordInfoResponse>;
}

interface KieGpt4oImageRecordInfoMethod {
  (taskId: string): Promise<Gpt4oImageRecordInfo>;
  schema: ApicitySchema<RecordInfoRequest>;
  responseSchema: ApicitySchema<Gpt4oImageRecordInfo>;
}

interface KieRunwayGenerateMethod {
  (req: RunwayGenerateRequest, approval?: KieApproval): Promise<TaskResponse>;
  schema: ApicitySchema<RunwayGenerateRequest>;
}

interface KieRunwayExtendMethod {
  (req: RunwayExtendRequest, approval?: KieApproval): Promise<TaskResponse>;
  schema: ApicitySchema<RunwayExtendRequest>;
}

interface KieRunwayRecordDetailMethod {
  (taskId: string): Promise<RunwayRecordDetail>;
  schema: ApicitySchema<RecordInfoRequest>;
  responseSchema: ApicitySchema<RunwayRecordDetail>;
}

interface KieFluxKontextRecordInfoMethod {
  (taskId: string): Promise<FluxKontextRecordInfoResponse>;
  schema: ApicitySchema<FluxKontextRecordInfoRequest>;
  responseSchema: ApicitySchema<FluxKontextRecordInfoResponse>;
}

// ---------------------------------------------------------------------------
// Coding-agent proxy: Claude Code (`https://api.kie.ai/anthropic`)
// ---------------------------------------------------------------------------

/**
 * One model from `GET /anthropic/v1/models`, Anthropic-shaped. `id` is the
 * value Claude Code sends as `model`. Open to extra keys, so a new upstream
 * field never breaks a caller.
 */
export interface KieAnthropicModel {
  id: string;
  type?: string;
  display_name?: string;
  created_at?: string;
  max_input_tokens?: number | null;
  max_tokens?: number | null;
  [key: string]: unknown;
}

/** One listing page. While `has_more`, ask again with `after_id: last_id`. */
export interface KieAnthropicModelsResponse {
  data: KieAnthropicModel[];
  has_more?: boolean;
  first_id?: string | null;
  last_id?: string | null;
  [key: string]: unknown;
}

export interface KieAnthropicModelsMethod {
  (
    req?: KieAnthropicModelsRequest,
    signal?: AbortSignal
  ): Promise<KieAnthropicModelsResponse>;
  schema: ApicitySchema<KieAnthropicModelsRequest>;
}

export interface KieAnthropicModelsV1Namespace {
  models: KieAnthropicModelsMethod;
}

// POST namespace
interface KiePostApiNamespace {
  v1: {
    responses: import("./responses").KieApiResponsesMethod;
    jobs: { createTask: KieCreateTaskMethod };
    common: { downloadUrl: KieDownloadUrlMethod };
    omni: {
      audio: {
        create: KieGeminiOmniAudioCreateMethod;
      };
      character: {
        create: KieGeminiOmniCharacterCreateMethod;
      };
    };
    flux: {
      kontext: {
        generate: KieFluxKontextGenerateMethod;
      };
    };
    gpt4oImage: {
      generate: KieGpt4oImageGenerateMethod;
      downloadUrl: KieGpt4oImageDownloadUrlMethod;
    };
    runway: {
      generate: KieRunwayGenerateMethod;
      extend: KieRunwayExtendMethod;
    };
  };
  fileStreamUpload: KieFileStreamUploadMethod;
  fileUrlUpload: KieFileUrlUploadMethod;
  fileBase64Upload: KieFileBase64UploadMethod;
}

// ---------------------------------------------------------------------------
// Coding-agent proxy: Codex CLI (`https://api.kie.ai/openai/v1`)
// ---------------------------------------------------------------------------

/** One OpenAI-compatible entry of `GET /openai/v1/models`. */
export interface KieOpenAiModel {
  id: string;
  object?: string;
  created?: number;
  owned_by?: string;
  [key: string]: unknown;
}

/** One reasoning level a Codex model accepts, e.g. `{ effort: "high" }`. */
export interface KieOpenAiCodexReasoningLevel {
  effort: string;
  [key: string]: unknown;
}

/**
 * One entry of the richer Codex listing. `slug` is the value Codex sends as
 * `model` to `post.openai.v1.responses`.
 */
export interface KieOpenAiCodexModel {
  slug: string;
  display_name?: string;
  context_window?: number;
  default_reasoning_level?: string;
  supported_reasoning_levels?: KieOpenAiCodexReasoningLevel[];
  [key: string]: unknown;
}

/** The same models twice: OpenAI-style `data` and Codex-style `models`. */
export interface KieOpenAiModelsResponse {
  object?: string;
  data: KieOpenAiModel[];
  models?: KieOpenAiCodexModel[];
  [key: string]: unknown;
}

export interface KieOpenAiModelsV1Namespace {
  models(): Promise<KieOpenAiModelsResponse>;
}

// ---------------------------------------------------------------------------
// Model discovery (`https://api.kie.ai/api/v1/models`, the kie-models skill)
// ---------------------------------------------------------------------------

/**
 * A `KieApiEnvelope` whose `data` is always there: what a discovery leaf
 * resolves with, because it rejects every other answer.
 */
export interface KieDataEnvelope<T> extends KieApiEnvelope<T> {
  data: T;
}

/**
 * One catalog entry. `model` (equal to `slug`) is the id every other call
 * takes. Open to extra keys, so a new upstream field never breaks a caller.
 */
export interface KieCatalogModel {
  model: string;
  slug: string;
  title: string;
  provider: string;
  taskType: string[];
  description: string | null;
  /** Pricing prose, not a number; `null` for a few models. */
  pricingDesc: string | null;
  [key: string]: unknown;
}

/** The catalog in one page: `total` is the length of `models`. */
export interface KieModelsCatalog {
  total: number;
  models: KieCatalogModel[];
  [key: string]: unknown;
}

export type KieModelsResponse = KieDataEnvelope<KieModelsCatalog>;

/**
 * `GET /api/v1/models`, the kie-models skill's first call: pick a model from
 * the live catalog, never from memory. Its children are the per-model
 * discovery leaves.
 */
export interface KieModelsMethod {
  /**
   * The whole catalog, or the models every given filter matches; a filter
   * that matches nothing resolves with `total: 0`. The four `/api/v1/models`
   * endpoints share one budget of one request per second per account, and a
   * faster call rejects as a `KieError` with status 429: compose
   * `withRateLimit` to pace calls, or `withRetry` to retry them.
   */
  (req?: KieModelsRequest, signal?: AbortSignal): Promise<KieModelsResponse>;
  schema: ApicitySchema<KieModelsRequest>;
  modelSchema: KieModelSchemaMethod;
  price: KieModelPriceMethod;
  successRate: KieModelSuccessRateMethod;
}

/**
 * A model's OpenAPI 3.1 document, inlined: `paths` names the endpoint and
 * method to call, and `components` holds the schemas its `$ref`s point at.
 * Not resolved or validated here; open to every other OpenAPI key.
 */
export interface KieModelOpenApiDocument {
  openapi: string;
  paths: Record<string, Record<string, unknown>>;
  components?: Record<string, unknown>;
  [key: string]: unknown;
}

/** `openapi` is `null` while KIE has not synced the model's document. */
export interface KieModelSchemaData {
  model: string;
  openapi: KieModelOpenApiDocument | null;
  [key: string]: unknown;
}

export type KieModelSchemaResponse = KieDataEnvelope<KieModelSchemaData>;

/** `GET /api/v1/models/{model}/schema`: the model's OpenAPI document. */
export interface KieModelSchemaMethod {
  (model: string, signal?: AbortSignal): Promise<KieModelSchemaResponse>;
  schema: ApicitySchema<KieModelIdRequest>;
}

/** `pricingDesc` is KIE's pricing prose, or `null` when it has none. */
export interface KieModelPriceData {
  model: string;
  pricingDesc: string | null;
  [key: string]: unknown;
}

export type KieModelPriceResponse = KieDataEnvelope<KieModelPriceData>;

/** `GET /api/v1/models/{model}/price`: the model's pricing text. */
export interface KieModelPriceMethod {
  (model: string, signal?: AbortSignal): Promise<KieModelPriceResponse>;
  schema: ApicitySchema<KieModelIdRequest>;
}

/**
 * One ten-minute bucket. `successRate` and `errorRate` are percentages, or
 * `null` when the bucket had no traffic.
 */
export interface KieModelSuccessRatePoint {
  start: string;
  end: string;
  successRate: number | null;
  errorRate: number | null;
  isNormal: boolean;
  [key: string]: unknown;
}

/** The last 24 hours, at most 144 points; `[]` means no monitoring data. */
export interface KieModelSuccessRateData {
  model: string;
  points: KieModelSuccessRatePoint[];
  [key: string]: unknown;
}

export type KieModelSuccessRateResponse =
  KieDataEnvelope<KieModelSuccessRateData>;

/** `GET /api/v1/models/{model}/success-rate`: 24 hours of success rate. */
export interface KieModelSuccessRateMethod {
  (model: string, signal?: AbortSignal): Promise<KieModelSuccessRateResponse>;
  schema: ApicitySchema<KieModelIdRequest>;
}

// GET namespace
interface KieGetApiNamespace {
  v1: {
    jobs: { recordInfo: KieRecordInfoMethod };
    gpt4oImage: { recordInfo: KieGpt4oImageRecordInfoMethod };
    runway: { recordDetail: KieRunwayRecordDetailMethod };
    flux: {
      kontext: {
        recordInfo: KieFluxKontextRecordInfoMethod;
      };
    };
    chat: { credit(): Promise<KieCreditsResponse> };
    models: KieModelsMethod;
  };
}

// ---------------------------------------------------------------------------
// Coding-agent proxy: Grok Build (`https://api.kie.ai/xai/v1`)
// ---------------------------------------------------------------------------

/**
 * One entry of `GET /xai/v1/models`, OpenAI-shaped. `id` is the value Grok
 * Build sends as `model`; its bundled spelling (for example `grok-4.6`) is not.
 */
export interface KieXaiModel {
  id: string;
  object?: string;
  owned_by?: string;
  created?: number;
  aliases?: string[];
  [key: string]: unknown;
}

export interface KieXaiModelsResponse {
  object?: string;
  data: KieXaiModel[];
  [key: string]: unknown;
}

export interface KieXaiModelsV1Namespace {
  models(): Promise<KieXaiModelsResponse>;
}

// Provider interface (sub-provider types imported in index.ts)
export interface KieProvider {
  post: {
    anthropic: import("./anthropic").KieAnthropicProvider["post"]["anthropic"];
    api: KiePostApiNamespace;
    codex: import("./responses").KieResponsesProvider["codex"];
    grok: import("./responses").KieResponsesProvider["grok"];
    openai: import("./responses").KieResponsesProvider["openai"];
    xai: import("./responses").KieResponsesProvider["xai"];
  };
  get: {
    anthropic: { v1: KieAnthropicModelsV1Namespace };
    api: KieGetApiNamespace;
    openai: { v1: KieOpenAiModelsV1Namespace };
    xai: { v1: KieXaiModelsV1Namespace };
  };
  modelInputSchemas: Record<KieMediaModel, ModelInputSchema>;
  veo: import("./veo").VeoProvider;
  suno: import("./suno").SunoProvider;
  chat: import("./chat").KieChatProvider;
  claude: import("./claude").KieClaudeProvider["claude"];
  gemini: import("./gemini").KieGeminiProvider["gemini"];
  gemini31Pro: import("./gemini-31-pro").KieGemini31ProProvider["gemini31Pro"];
  gpt52: import("./gpt-52").KieGpt52Provider["gpt52"];
  gemini36FlashOpenai: import("./gemini-36-flash-openai").KieGemini36FlashOpenaiProvider["gemini36FlashOpenai"];
  gemini37FlashOpenai: import("./gemini-37-flash-openai").KieGemini37FlashOpenaiProvider["gemini37FlashOpenai"];
  gemini38FlashOpenai: import("./gemini-38-flash-openai").KieGemini38FlashOpenaiProvider["gemini38FlashOpenai"];
  gemini4ArgonOpenai: import("./gemini-4-argon-openai").KieGemini4ArgonOpenaiProvider["gemini4ArgonOpenai"];
  gemini4NeonOpenai: import("./gemini-4-neon-openai").KieGemini4NeonOpenaiProvider["gemini4NeonOpenai"];
  gemini3Pro: import("./gemini-3-pro").KieGemini3ProProvider["gemini3Pro"];
}

// Error class
export class KieError extends Error {
  readonly status: number;
  readonly body: unknown;
  readonly code?: string;

  constructor(message: string, status: number, body?: unknown, code?: string) {
    super(message);
    this.name = "KieError";
    this.status = status;
    this.body = body ?? null;
    this.code = code;
  }
}
export type {
  VeoGenerateRequestInput,
  VeoExtendRequestInput,
  VeoGet1080pVideoRequestInput,
  VeoGet4kVideoRequestInput,
  VeoRecordInfoRequestInput,
  VeoRecordInfoParsedRequest,
  VeoSuccessFlag,
  SunoGenerateRequestInput,
  KieChatRequestInput,
  KieClaudeRequestInput,
  KieAnthropicMessagesModel,
  KieAnthropicModelsRequest,
  KieModelsRequest,
  KieModelIdRequest,
} from "./zod";
