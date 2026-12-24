import {
  FalAlibabaHappyWanImageToVideoRequest,
  FalAlibabaHappyWanImageToVideoResponse,
  FalAlibabaHappyWanEditVideoRequest,
  FalAlibabaHappyWanTextToVideoRequest,
  FalAlibabaHappyWanReferenceToVideoRequest,
  FalAlibabaHappyWanExtendVideoRequest,
  FalAlibabaHappyWanPrimeImageToVideoRequest,
  FalAlibabaHappyWanPrimeEditVideoRequest,
  FalAlibabaHappyWanPrimeTextToVideoRequest,
  FalAlibabaHappyWanPrimeReferenceToVideoRequest,
  FalAlibabaHappyWanPrimeExtendVideoRequest,
  FalMinimaxMusicV2p5Request,
  FalMinimaxMusicV2p5Response,
  FalElevenlabsMusicV2Request,
  FalElevenlabsMusicV2Response,
  FalElevenlabsMusicRequest,
  FalElevenlabsMusicResponse,
  FalLyria3ProRequest,
  FalLyria3ProResponse,
  FalAlibabaQwenAudio3p1TtsPlusRequest,
  FalAlibabaQwenAudio3p1TtsPlusResponse,
  FalSandAiMagi2ImageToVideoRequest,
  FalSandAiMagi2ImageToVideoResponse,
  FalSandAiMagi2ReferenceToVideoRequest,
  FalSandAiMagi2ReferenceToVideoResponse,
  FalSandAiMagi2TextToVideoRequest,
  FalSandAiMagi2TextToVideoResponse,
  FalHeygenV3VideoAgentRequest,
  FalHeygenV3VideoAgentResponse,
  FalHeygenV2VideoAgentRequest,
  FalHeygenV2VideoAgentResponse,
  FalKlingV4VideoToVideoEditRequest,
  FalKlingV4VideoToVideoEditResponse,
  FalKlingV4ReferenceToVideoRequest,
  FalKlingV4ReferenceToVideoResponse,
  FalKlingV4p5PreviewReferenceToVideoRequest,
  FalKlingV4p5PreviewReferenceToVideoResponse,
  FalKlingV4FlashImageToVideoRequest,
  FalKlingV4FlashImageToVideoResponse,
  FalKlingV4FlashTextToVideoRequest,
  FalKlingV4FlashTextToVideoResponse,
  FalKlingV4FlashReferenceToVideoRequest,
  FalKlingV4FlashReferenceToVideoResponse,
  FalKlingV4FlashVideoToVideoRequest,
  FalKlingV4FlashVideoToVideoResponse,
  FalKlingV4ImageToVideoRequest,
  FalKlingV4ImageToVideoResponse,
  FalKlingV4ImageToImageRequest,
  FalKlingV4ImageToImageResponse,
  FalKlingV4LongImageRequest,
  FalKlingV4LongImageResponse,
  FalKlingV4TextToImageRequest,
  FalKlingV4TextToImageResponse,
  FalKlingV4TextToVideoRequest,
  FalKlingV4TextToVideoResponse,
  FalHeygenV3FillerWordRemovalRequest,
  FalHeygenV3FillerWordRemovalResponse,
  FalHeygenV2TranslatePrecisionRequest,
  FalHeygenV2TranslatePrecisionResponse,
  FalHeygenV2TranslateSpeedRequest,
  FalHeygenV2TranslateSpeedResponse,
  FalHeygenV3LipsyncPrecisionRequest,
  FalHeygenV3LipsyncPrecisionResponse,
  FalHeygenV3LipsyncSpeedRequest,
  FalHeygenV3LipsyncSpeedResponse,
  FalHeygenAvatar5DigitalTwinRequest,
  FalHeygenAvatar5DigitalTwinResponse,
  FalHeygenAvatar4ImageToVideoRequest,
  FalHeygenAvatar4ImageToVideoResponse,
  FalHeygenAvatar4DigitalTwinRequest,
  FalHeygenAvatar4DigitalTwinResponse,
  FalHeygenAvatar3DigitalTwinRequest,
  FalHeygenAvatar3DigitalTwinResponse,
  FalHeygenHeygenVideoReferenceToVideoRequest,
  FalHeygenHeygenVideoReferenceToVideoResponse,
  FalHeygenHeygenVideoImageToVideoRequest,
  FalHeygenHeygenVideoImageToVideoResponse,
  FalHeygenHeygenVideoTextToVideoRequest,
  FalHeygenHeygenVideoTextToVideoResponse,
  FalIdeogramVectorTextToVectorRequest,
  FalIdeogramVectorTextToVectorResponse,
  FalIdeogramVectorImageToVectorRequest,
  FalIdeogramVectorImageToVectorResponse,
  FalHeygenHeygenVoiceTurboRequest,
  FalHeygenHeygenVoiceTurboResponse,
  FalHeygenHeygenVoiceRequest,
  FalHeygenHeygenVoiceResponse,
  FalMeshyV6LiteRetextureRequest,
  FalMeshyV6LiteRetextureResponse,
  FalBytedanceSeedance2p5DraftCompleteRequest,
  FalBytedanceSeedance2p5DraftCompleteResponse,
  FalBytedanceSeedance2p5UsDraftCompleteRequest,
  FalBytedanceSeedance2p5UsDraftCompleteResponse,
  FalBytedanceSeedance2p5UsReferenceToVideoRequest,
  FalBytedanceSeedance2p5UsImageToVideoRequest,
  FalBytedanceSeedance2p5FlashImageToVideoRequest,
  FalBytedanceSeedance2p5FlashReferenceToVideoRequest,
  FalBytedanceSeedance2p5FlashTextToVideoRequest,
  FalBytedanceSeedance2p6ImageToVideoRequest,
  FalBytedanceSeedance2p6ReferenceToVideoRequest,
  FalBytedanceSeedance2p6TextToVideoRequest,
  FalBytedanceSeedance2p6FlashImageToVideoRequest,
  FalBytedanceSeedance2p6FlashReferenceToVideoRequest,
  FalBytedanceSeedance2p6FlashTextToVideoRequest,
  FalBytedanceSeedance2p5UsTextToVideoRequest,
  FalBytedanceSeedance2p5UsReferenceToVideoResponse,
  FalBytedanceSeedance2p5UsImageToVideoResponse,
  FalBytedanceSeedance2p5FlashImageToVideoResponse,
  FalBytedanceSeedance2p5FlashReferenceToVideoResponse,
  FalBytedanceSeedance2p5FlashTextToVideoResponse,
  FalBytedanceSeedance2p6ImageToVideoResponse,
  FalBytedanceSeedance2p6ReferenceToVideoResponse,
  FalBytedanceSeedance2p6TextToVideoResponse,
  FalBytedanceSeedance2p6FlashImageToVideoResponse,
  FalBytedanceSeedance2p6FlashReferenceToVideoResponse,
  FalBytedanceSeedance2p6FlashTextToVideoResponse,
  FalBytedanceSeedance2p5UsTextToVideoResponse,
  FalBytedanceSeedance2p0UsReferenceToVideoRequest,
  FalBytedanceSeedance2p0UsImageToVideoRequest,
  FalBytedanceSeedance2p0UsTextToVideoRequest,
  FalBytedanceSeedance2p0UsReferenceToVideoResponse,
  FalBytedanceSeedance2p0UsImageToVideoResponse,
  FalBytedanceSeedance2p0UsTextToVideoResponse,
  FalMinimaxH3MaxStylesSixteenBitPixelRequest,
  FalMinimaxH3MaxStylesHandDrawnRequest,
  FalMinimaxH3MaxStylesLowPolyRequest,
  FalMinimaxH3MaxStylesSixteenBitPixelResponse,
  FalMinimaxH3MaxStylesHandDrawnResponse,
  FalMinimaxH3MaxStylesLowPolyResponse,
  FalMinimaxH3MaxStylesRetroToon70sRequest,
  FalMinimaxH3MaxStylesRetroToon70sResponse,
  FalMinimaxH3MaxStylesVhsRequest,
  FalMinimaxH3MaxStylesVhsResponse,
  FalPixverseMusicVideoVibemvRequest,
  FalPixverseMusicVideoVibemvResponse,
  FalPixverseV7TextToVideoRequest,
  FalPixverseV7TextToVideoResponse,
  FalPixverseV7ImageToVideoRequest,
  FalPixverseV7ReferenceToVideoRequest,
  FalPixelcutLoopingVideoRequest,
  FalPixelcutLoopingVideoResponse,
  FalXaiGrokVoiceRequest,
  FalXaiGrokVoiceResponse,
  FalFlux3ActionSo101Request,
  FalFlux3ActionSo101Response,
  FalOpenrouterRouterDecisionsRequest,
  FalOpenrouterRouterDecisionsResponse,
  FalCreatifyBorealRequest,
  FalCreatifyBorealResponse,
  FalVeedCleanAudioRequest,
  FalVeedCleanAudioResponse,
  FalKlingVideoO3ProTextToVideoRequest,
  FalKlingVideoO3ProReferenceToVideoRequest,
  FalKlingVideoO3ProVideoToVideoReferenceRequest,
  FalKlingVideoO3ProVideoToVideoEditRequest,
  FalKlingVideoO3ProImageToVideoRequest,
  FalKlingVideoO3StandardImageToVideoRequest,
  FalKlingVideoO3ProTextToVideoResponse,
  FalKlingVideoO3ProReferenceToVideoResponse,
  FalKlingVideoO3ProVideoToVideoReferenceResponse,
  FalKlingVideoO3ProVideoToVideoEditResponse,
  FalKlingVideoO3ProImageToVideoResponse,
  FalKlingVideoO3StandardImageToVideoResponse,
  FalFlux2FlexRequest,
  FalFlux2FlexResponse,
  FalKandinsky6ProImageToVideoRequest,
  FalKandinsky6ProImageToVideoResponse,
  FalKandinsky6ProTextToVideoRequest,
  FalKandinsky6ProTextToVideoResponse,
  FalKandinsky6LiteImageToVideoRequest,
  FalKandinsky6LiteImageToVideoResponse,
  FalKandinsky6LiteTextToVideoRequest,
  FalKandinsky6LiteTextToVideoResponse,
  FalKandinsky6VsrLiteRequest,
  FalKandinsky6VsrLiteResponse,
  FalKandinsky6VsrRequest,
  FalKandinsky6VsrResponse,
  FalMinimaxH3MaxRelightRequest,
  FalMinimaxH3MaxReframeVideoRequest,
  FalMinimaxH3MaxRelightResponse,
  FalMinimaxH3MaxReframeVideoResponse,
  FalViduQ4ReferenceToVideoRequest,
  FalViduQ4ReferenceToVideoResponse,
  FalViduQ4ImageToVideoRequest,
  FalViduQ4ImageToVideoResponse,
  FalNanoBanana3TextToImageRequest,
  FalNanoBanana3TextToImageResponse,
  FalNanoBanana3EditRequest,
  FalNanoBanana3EditResponse,
  FalNanoBanana3UpsampleRequest,
  FalNanoBanana3UpsampleResponse,
  FalNanoBanana3SegmentRequest,
  FalNanoBanana3SegmentResponse,
  FalNanoBanana3LayerDecompositionRequest,
  FalNanoBanana3LayerDecompositionResponse,
  FalNanoBanana3SvgLayeringRequest,
  FalNanoBanana3SvgLayeringResponse,
  FalNanoBanana3DensePerceptionRequest,
  FalNanoBanana3DensePerceptionResponse,
  FalNanoBanana3VideoToImageRequest,
  FalNanoBanana3VideoToImageResponse,
  FalNanoBanana2p1EditRequest,
  FalNanoBanana2p1EditResponse,
  FalNanoBanana2p1TextToImageRequest,
  FalNanoBanana2p1TextToImageResponse,
  FalMurekaApiGeneratePodcastRequest,
  FalMurekaApiGeneratePodcastResponse,
  FalMurekaApiGenerateSongRequest,
  FalMurekaApiGenerateInstrumentalRequest,
  FalMurekaApiGenerateSongResponse,
  FalMurekaApiGenerateInstrumentalResponse,
  FalMurekaApiGenerateLyricsRequest,
  FalMurekaApiGenerateLyricsResponse,
  FalMireloAiSfx2p0VideoToVideoRequest,
  FalMireloAiSfx2p0VideoToVideoResponse,
  FalMireloAiSfx2p0VideoToAudioRequest,
  FalMireloAiSfx2p0VideoToAudioResponse,
  FalMireloAiSfx2p0TextToAudioRequest,
  FalMireloAiSfx2p0TextToAudioResponse,
  FalMarigoldV2Request,
  FalMarigoldV2Response,
  FalBriaGuidedRemoveBackgroundRequest,
  FalBriaGuidedRemoveBackgroundResponse,
  FalBriaFiboEdit1p5ExpandResponse,
  FalBriaFiboEdit1p5ExpandRequest,
  FalLumaAgentRayV3p2TextToVideoResponse,
  FalLumaAgentRayV3p2TextToVideoRequest,
  FalLumaAgentRayV3p2ImageToVideoResponse,
  FalLumaAgentRayV3p2ImageToVideoRequest,
  FalLumaAgentRayV3p2VideoToVideoResponse,
  FalLumaAgentRayV3p2VideoToVideoRequest,
  FalLumaAgentRayV3p2ReframeResponse,
  FalLumaAgentRayV3p2ReframeRequest,
  FalNvidiaCosmos3SuperTextToImageResponse,
  FalNvidiaCosmos3SuperTextToImageRequest,
  FalNvidiaCosmos3SuperImageToVideoResponse,
  FalNvidiaCosmos3SuperImageToVideoRequest,
  FalMicrosoftMaiImage2p5ProEditResponse,
  FalMicrosoftMaiImage2p5ProEditRequest,
  FalMicrosoftMaiImage2p5ProResponse,
  FalMicrosoftMaiImage2p5ProRequest,
  FalMicrosoftMaiImage2p7EditResponse,
  FalMicrosoftMaiImage2p7EditRequest,
  FalMicrosoftMaiImage2p7TextToImageResponse,
  FalMicrosoftMaiImage2p7TextToImageRequest,
  FalMicrosoftMaiImage2p7FlashEditResponse,
  FalMicrosoftMaiImage2p7FlashEditRequest,
  FalMicrosoftMaiImage2p7FlashTextToImageResponse,
  FalMicrosoftMaiImage2p7FlashTextToImageRequest,
  FalMicrosoftMaiTranscribe2SpeechToTextResponse,
  FalMicrosoftMaiTranscribe2SpeechToTextRequest,
  FalMaiTranscribe2StreamingRealtimeConnection,
  FalMaiTranscribe2StreamingRealtimeSessionOptions,
  FalOpenaiGptImage2p5FlareTextToImageResponse,
  FalOpenaiGptImage2p5FlareTextToImageRequest,
  FalOpenaiGptImage2p5FlareEditResponse,
  FalOpenaiGptImage2p5FlareEditRequest,
  FalOpenaiGptImage2p5SunburstTextToImageResponse,
  FalOpenaiGptImage2p6SunburstTextToImageResponse,
  FalOpenaiGptImage2p6SunburstEditResponse,
  FalOpenaiGptImage2p6FlareEditResponse,
  FalOpenaiGptImage2p6FlareTextToImageResponse,
  FalOpenaiGptImage2Response,
  FalOpenaiGptImage2EditResponse,
  FalOpenaiGptImage2p5SunburstTextToImageRequest,
  FalOpenaiGptImage2p6SunburstTextToImageRequest,
  FalOpenaiGptImage2p6SunburstEditRequest,
  FalOpenaiGptImage2p6FlareEditRequest,
  FalOpenaiGptImage2p6FlareTextToImageRequest,
  FalOpenaiGptImage2Request,
  FalOpenaiGptImage2EditRequest,
  FalOpenaiGptImage2p5SunburstEditResponse,
  FalOpenaiGptImage2p5SunburstEditRequest,
  FalMetaMuseImageEditResponse,
  FalMetaMuseImageEditRequest,
  FalMetaMuseVideo2VideoToVideoResponse,
  FalMetaMuseVideo2VideoToVideoRequest,
  FalMetaMuseVideo2ContinueVideoResponse,
  FalMetaMuseVideo2ContinueVideoRequest,
  FalKreaV3EditResponse,
  FalKreaV3EditRequest,
  FalKreaV3TextToImageResponse,
  FalKreaV3TextToImageRequest,
  FalMetaMuseImageTextToImageResponse,
  FalMetaMuseImageTextToImageRequest,
  FalMetaMuseVideo2TextToVideoResponse,
  FalMetaMuseVideo2TextToVideoRequest,
  FalMetaMuseVideo2ImageToVideoResponse,
  FalMetaMuseVideo2ImageToVideoRequest,
  FalMetaMuseVideo2ReferenceToVideoResponse,
  FalMetaMuseVideo2ReferenceToVideoRequest,
  FalElevenlabsMusicV2p5Response,
  FalElevenlabsMusicV2p5Request,
  FalBriaFiboGen1p5TextToImageResponse,
  FalBriaFiboGen1p5TextToImageRequest,
  FalBriaFibo2EditRequest,
  FalBriaFibo2EditResponse,
  FalBriaFibo2GenerateRequest,
  FalBriaFibo2GenerateResponse,
  FalBriaFiboEdit1p5EditResponse,
  FalBriaFiboEdit1p5EditRequest,
  FalBlackforestlabsFlux3EditVideoResponse,
  FalBlackforestlabsFlux3EditVideoRequest,
  FalAlibabaHappyHorseV1p1TextToVideoResponse,
  FalAlibabaHappyHorseV1p1TextToVideoRequest,
  FalAlibabaHappyHorseV1p1ImageToVideoResponse,
  FalAlibabaHappyHorseV1p1ImageToVideoRequest,
  FalAlibabaHappyHorseV1p1ReferenceToVideoResponse,
  FalAlibabaHappyHorseV1p1ReferenceToVideoRequest,
  FalAlibabaHappyHorseVideoEditResponse,
  FalAlibabaHappyHorseVideoEditRequest,
  FalAlibabaHappyHorseTextToVideoResponse,
  FalAlibabaHappyHorseTextToVideoRequest,
  FalAlibabaHappyHorseImageToVideoResponse,
  FalAlibabaHappyHorseImageToVideoRequest,
  FalAlibabaHappyHorseReferenceToVideoResponse,
  FalAlibabaHappyHorseReferenceToVideoRequest,
  FalAlibabaQwenAudio3TtsResponse,
  FalAlibabaQwenAudio3TtsRequest,
  FalKlingVideoV3TurboProImageToVideoResponse,
  FalKlingVideoV3TurboProImageToVideoRequest,
  FalKlingVideoV3TurboProTextToVideoResponse,
  FalKlingVideoV3TurboProTextToVideoRequest,
  FalKlingVideoV3TurboStandardImageToVideoResponse,
  FalKlingVideoV3TurboStandardImageToVideoRequest,
  FalKlingVideoV3TurboStandardTextToVideoResponse,
  FalKlingVideoV3TurboStandardTextToVideoRequest,
  FalLightricksLtx2p5AudioToVideoFastResponse,
  FalLightricksLtx2p5AudioToVideoFastRequest,
  FalLightricksLtx2p5AudioToVideoProResponse,
  FalLightricksLtx2p5AudioToVideoProRequest,
  FalLightricksLtx2p5TextToVideoProResponse,
  FalLightricksLtx2p5TextToVideoProRequest,
  FalLightricksLtx2p5TextToVideoFastResponse,
  FalLightricksLtx2p5TextToVideoFastRequest,
  FalGeminiOmniFlashV1p1TextToVideoResponse,
  FalGeminiOmniFlashV1p1TextToVideoRequest,
  FalGeminiOmniFlashV1p1ImageToVideoResponse,
  FalGeminiOmniFlashV1p1ImageToVideoRequest,
  FalGeminiOmniFlashV1p1ReferenceToVideoResponse,
  FalGeminiOmniFlashV1p1ReferenceToVideoRequest,
  FalGeminiOmniFlashV1p1EditResponse,
  FalGeminiOmniFlashV1p1EditRequest,
  FalGeminiOmniFlashV1p2EditResponse,
  FalGeminiOmniFlashV1p2EditRequest,
  FalGeminiOmniFlashV1p2ReferenceToVideoResponse,
  FalGeminiOmniFlashV1p2ReferenceToVideoRequest,
  FalGeminiOmniFlashV1p2TextToVideoResponse,
  FalGeminiOmniFlashV1p2TextToVideoRequest,
  FalGeminiOmniFlashV1p2ImageToVideoResponse,
  FalGeminiOmniFlashV1p2ImageToVideoRequest,
  FalGeminiOmniFlashV1p2ExtendResponse,
  FalGeminiOmniFlashV1p2ExtendRequest,
  FalGeminiOmniFlashV1p2UpscaleResponse,
  FalGeminiOmniFlashV1p2UpscaleRequest,
  FalXaiGrokImagineVideoV1p5ImageToVideoResponse,
  FalXaiGrokImagineVideoV1p5ImageToVideoRequest,
  FalXaiGrokImagineVideoV1p5TextToVideoResponse,
  FalXaiGrokImagineVideoV1p5TextToVideoRequest,
  FalMinimaxH3MaxTurboTextToVideoResponse,
  FalMinimaxH3MaxTurboTextToVideoRequest,
  FalMinimaxH3MaxTurboImageToVideoResponse,
  FalMinimaxH3MaxTurboImageToVideoRequest,
  FalMinimaxH3MaxTurboReferenceToVideoResponse,
  FalMinimaxH3MaxTurboReferenceToVideoRequest,
  FalMinimaxH3MaxLipSyncImageToVideoResponse,
  FalMinimaxH3MaxLipSyncImageToVideoRequest,
  FalMinimaxH3MaxThreeDToVideoResponse,
  FalMinimaxH3MaxThreeDToVideoRequest,
  FalMinimaxH3MaxReferenceToVideoResponse,
  FalMinimaxH3MaxReferenceToVideoRequest,
  FalMinimaxH3MaxCameraControlsResponse,
  FalMinimaxH3MaxCameraControlsRequest,
  FalMinimaxH3MaxTextToVideoResponse,
  FalMinimaxH3MaxTextToVideoRequest,
  FalMinimaxH3MaxImageToVideoResponse,
  FalMinimaxH3MaxImageToVideoRequest,
  FalMinimaxH3MaxExtendVideoResponse,
  FalMinimaxH3MaxExtendVideoRequest,
  FalBriaFiboEdit1p5ProductHoldingResponse,
  FalBriaFiboEdit1p5ProductHoldingRequest,
  FalBriaFiboEdit1p5VirtualTryOnResponse,
  FalBriaFiboEdit1p5VirtualTryOnRequest,
  FalGoogleLyria3p5Response,
  FalGoogleLyria3p5Request,
  FalMeshyV7p1MultiImageTo3dResponse,
  FalMeshyV7p1MultiImageTo3dRequest,
  FalMeshyV7p1ImageTo3dResponse,
  FalMeshyV7p1ImageTo3dRequest,
  FalMeshyV7p1TextTo3dResponse,
  FalMeshyV7p1TextTo3dRequest,
  FalRecraftV4p1FlashTextToImageResponse,
  FalRecraftV4p1FlashTextToImageRequest,
  FalTripo3dP2ImageTo3dResponse,
  FalTripo3dP2ImageTo3dRequest,
  FalTripo3dP2TextTo3dResponse,
  FalTripo3dP2TextTo3dRequest,
  FalBytedanceSeedreamV5FlashTextToImageResponse,
  FalBytedanceSeedreamV5FlashTextToImageRequest,
  FalBytedanceSeedreamV5FlashEditResponse,
  FalBytedanceSeedreamV5FlashEditRequest,
  FalBytedanceSeedreamV5FlashLayerizeResponse,
  FalBytedanceSeedreamV5FlashLayerizeRequest,
  FalGoogleGemini3p8FlashLiteTtsResponse,
  FalGoogleGemini3p8FlashLiteTtsRequest,
  FalGoogleGemini3p8FlashTtsResponse,
  FalGoogleGemini3p8FlashTtsRequest,
  FalElevenlabsTtsElevenV4Response,
  FalElevenlabsTtsElevenV4Request,
  FalElevenlabsTtsElevenV4TurboResponse,
  FalElevenlabsTtsElevenV4TurboRequest,
  FalMinimaxH3MaxInsertVideoResponse,
  FalMinimaxH3MaxInsertVideoRequest,
  FalIdeogramV4p5Response,
  FalIdeogramV4p5Request,
  FalIdeogramV4p5EditRequest,
  FalIdeogramV4p5EditResponse,
  FalXaiGrokImagineVideoV1p5LiteImageToVideoRequest,
  FalXaiGrokImagineVideoV1p5LiteImageToVideoResponse,
  FalFlux3TextToImageRequest,
  FalFlux3TextToImageResponse,
  FalFlux3p1EditImageRequest,
  FalFlux3p1EditImageResponse,
  FalFlux3p1FastEditImageRequest,
  FalFlux3p1FastEditImageResponse,
  FalFlux3p1FastImageToVideoRequest,
  FalFlux3p1FastImageToVideoResponse,
  FalFlux3p1FastReferenceToVideoRequest,
  FalFlux3p1FastReferenceToVideoResponse,
  FalFlux3p1FastTextToImageRequest,
  FalFlux3p1FastTextToImageResponse,
  FalFlux3p1FastTextToVideoRequest,
  FalFlux3p1FastTextToVideoResponse,
  FalFlux3p1ImageToVideoRequest,
  FalFlux3p1ImageToVideoResponse,
  FalFlux3p1ReferenceToVideoRequest,
  FalFlux3p1ReferenceToVideoResponse,
  FalFlux3p1TextToImageRequest,
  FalFlux3p1TextToImageResponse,
  FalFlux3p1TextToVideoRequest,
  FalFlux3p1TextToVideoResponse,
  FalFlux3KleinTrainerRequest,
  FalFlux3KleinTrainerResponse,
  FalFlux3KleinEditImageRequest,
  FalFlux3KleinEditImageLoraRequest,
  FalFlux3KleinTextToImageRequest,
  FalFlux3KleinTextToImageLoraRequest,
  FalFlux3KleinImageResponse,
  FalFlux3EditImageRequest,
  FalFlux3EditImageResponse,
  FalMinimaxH3MaxRecastRequest,
  FalMinimaxH3MaxRecastResponse,
  FalXaiGrokImagineVideoV1p5LiteTextToVideoRequest,
  FalXaiGrokImagineVideoV1p5LiteTextToVideoResponse,
  FalMinimaxH3MaxTurboExtendVideoRequest,
  FalMinimaxH3MaxTurboExtendVideoResponse,
  ApicitySchema,
  FalOptions,
  FalProvider,
  FalError,
  FalErrorType,
  FalModelSearchParams,
  FalModelSearchResponse,
  FalPricingParams,
  FalPricingResponse,
  FalEstimateRequest,
  FalEstimateResponse,
  FalUsageParams,
  FalUsageResponse,
  FalAnalyticsParams,
  FalAnalyticsResponse,
  FalRequestsParams,
  FalRequestsResponse,
  FalDeletePayloadsParams,
  FalDeletePayloadsResponse,
  FalQueueSubmitParams,
  FalQueueSubmitResponse,
  FalQueueStatusParams,
  FalQueueStatusResponse,
  FalQueueResultParams,
  FalQueueResultResponse,
  FalLogsStreamParams,
  FalLabelFilter,
  FalLogEntry,
  FalFileItem,
  FalFilesListParams,
  FalFilesUploadUrlParams,
  FalFilesUploadLocalParams,
  FalWorkflowListParams,
  FalWorkflowListResponse,
  FalWorkflowGetParams,
  FalWorkflowGetResponse,
  FalAppsQueueParams,
  FalAppsQueueResponse,
  FalSeedance2p0ImageToVideoRequest,
  FalSeedance2p0ImageToVideoResponse,
  FalSeedance2p0TextToVideoRequest,
  FalSeedance2p0TextToVideoResponse,
  FalSeedance2p0FastImageToVideoRequest,
  FalSeedance2p0FastImageToVideoResponse,
  FalSeedance2p0FastTextToVideoRequest,
  FalSeedance2p0FastTextToVideoResponse,
  FalSeedance2p0MiniImageToVideoRequest,
  FalSeedance2p0MiniImageToVideoResponse,
  FalSeedance2p0MiniReferenceToVideoRequest,
  FalSeedance2p0MiniReferenceToVideoResponse,
  FalSeedance2p0MiniTextToVideoRequest,
  FalSeedance2p0MiniTextToVideoResponse,
  FalSeedance2p0ReferenceToVideoRequest,
  FalSeedance2p0ReferenceToVideoResponse,
  FalSeedance2p0FastReferenceToVideoRequest,
  FalSeedance2p0FastReferenceToVideoResponse,
  FalSeedance2p5TextToVideoRequest,
  FalSeedance2p5TextToVideoResponse,
  FalSeedance2p5ImageToVideoRequest,
  FalSeedance2p5ImageToVideoResponse,
  FalSeedance2p5ReferenceToVideoRequest,
  FalSeedance2p5ReferenceToVideoResponse,
  FalLtx2p5ImageToVideoProRequest,
  FalLtx2p5ImageToVideoProResponse,
  FalLtx2p5ImageToVideoFastRequest,
  FalLtx2p5ImageToVideoFastResponse,
  FalNanoBananaProTextToImageRequest,
  FalNanoBananaProTextToImageResponse,
  FalNanoBananaProEditRequest,
  FalNanoBananaProEditResponse,
  FalNanoBanana2TextToImageRequest,
  FalNanoBanana2TextToImageResponse,
  FalNanoBanana2EditRequest,
  FalNanoBanana2EditResponse,
  FalNanoBanana2LiteTextToImageRequest,
  FalNanoBanana2LiteTextToImageResponse,
  FalNanoBanana2LiteEditRequest,
  FalNanoBanana2LiteEditResponse,
  FalVirtualTryOnRequest,
  FalVirtualTryOnResponse,
  FalTopazUpscaleImagePrecisionRequest,
  FalTopazUpscaleImagePrecisionResponse,
  FalTopazUpscaleVideoPrecisionRequest,
  FalTopazUpscaleVideoPrecisionResponse,
  FalMeshyV7ImageTo3dRequest,
  FalMeshyV7ImageTo3dResponse,
  FalGeminiOmniFlashRequest,
  FalGeminiOmniFlashResponse,
  FalGeminiOmniFlashEditRequest,
  FalGeminiOmniFlashEditResponse,
  FalGeminiOmniFlashImageToVideoRequest,
  FalGeminiOmniFlashImageToVideoResponse,
  FalGeminiOmniFlashReferenceToVideoRequest,
  FalGeminiOmniFlashReferenceToVideoResponse,
  FalSeedreamV5LiteEditRequest,
  FalSeedreamV5LiteEditResponse,
  FalSeedreamV5LiteTextToImageRequest,
  FalSeedreamV5LiteTextToImageResponse,
  FalSeedreamV5ProLayerizeRequest,
  FalSeedreamV5ProLayerizeResponse,
  FalMinimaxH3TextToVideoRequest,
  FalMinimaxH3TextToVideoLoraRequest,
  FalMinimaxH3TextToVideoResponse,
  FalMinimaxH3ImageToVideoRequest,
  FalMinimaxH3ImageToVideoLoraRequest,
  FalMinimaxH3ImageToVideoResponse,
  FalMinimaxH3T2vTrainerRequest,
  FalMinimaxH3T2vTrainerResponse,
  FalMinimaxH3I2vTrainerRequest,
  FalMinimaxH3I2vTrainerResponse,
  FalMinimaxH3Flf2vTrainerRequest,
  FalMinimaxH3Flf2vTrainerResponse,
  FalMinimaxH3Ref2vaTrainerRequest,
  FalMinimaxH3Ref2vaTrainerResponse,
  FalSeedreamV5ProTextToImageRequest,
  FalSeedreamV5ProTextToImageResponse,
  FalSeedreamV5ProEditRequest,
  FalSeedreamV5ProEditResponse,
  FalSeedreamV55EditRequest,
  FalSeedreamV55LayerizeRequest,
  FalSeedreamV55EditResponse,
  FalSeedreamV55LayerizeResponse,
  FalSeedreamV55TextToImageRequest,
  FalSeedreamV55TextToImageResponse,
  FalSeedSpeechTtsV2Request,
  FalSeedSpeechTtsV2Response,
  FalMinimaxMusic3Request,
  FalMinimaxMusic3Response,
  FalElevenlabsSpeechToTextScribeV2Request,
  FalElevenlabsSpeechToTextScribeV2Response,
  FalAlibabaQwenImage3TextToImageRequest,
  FalAlibabaQwenImage3EditRequest,
  FalAlibabaQwenImage3EditResponse,
  FalWan3p0TextToVideoRequest,
  FalWan3p0TextToVideoResponse,
  FalWan3p0ImageToVideoRequest,
  FalWan3p0ImageToVideoResponse,
  FalWan3p0ReferenceToVideoRequest,
  FalWan3p0ReferenceToVideoResponse,
  FalMinimaxH3ReferenceToVideoRequest,
  FalMinimaxH3ReferenceToVideoLoraRequest,
  FalMinimaxH3ReferenceToVideoResponse,
  FalAlibabaQwenImage3TextToImageResponse,
  FalWanV2p7TextToImageRequest,
  FalWanV2p7TextToImageResponse,
  FalWanV2p7EditRequest,
  FalWanV2p7EditResponse,
  FalWanV2p7TextToVideoRequest,
  FalWanV2p7TextToVideoResponse,
  FalWanV2p7ImageToVideoRequest,
  FalWanV2p7ImageToVideoResponse,
  FalWanV2p7ReferenceToVideoRequest,
  FalWanV2p7ReferenceToVideoResponse,
  FalWanV2p7EditVideoRequest,
  FalWanV2p7EditVideoResponse,
  FalFlux3TextToVideoRequest,
  FalFlux3TextToVideoDraftRequest,
  FalFlux3DraftEnhanceRequest,
  FalFlux3TextToVideoDraftResponse,
  FalFlux3DraftEnhanceResponse,
  FalFlux3ImageToVideoRequest,
  FalFlux3ImageToVideoDraftRequest,
  FalFlux3ExtendVideoDraftRequest,
  FalFlux3FirstLastFrameToVideoDraftRequest,
  FalFlux3KeyframesToVideoDraftRequest,
  FalFlux3ImageToVideoDraftResponse,
  FalFlux3ExtendVideoDraftResponse,
  FalFlux3FirstLastFrameToVideoDraftResponse,
  FalFlux3KeyframesToVideoDraftResponse,
  FalFlux3FirstLastFrameToVideoRequest,
  FalFlux3KeyframesToVideoRequest,
  FalFlux3ExtendVideoRequest,
  FalFlux3VideoResponse,
  FalFlux3MaxTextToVideoRequest,
  FalFlux3MaxImageToVideoRequest,
  FalFlux3MaxKeyframesToVideoRequest,
  FalFlux3MaxVideoResponse,
  FalFluxVideoUpscaleRequest,
  FalFluxVideoUpscaleResponse,
  FalXaiGrokImagineImageRequest,
  FalXaiGrokImagineImageResponse,
  FalXaiGrokImagineImageV2p0TextToImageRequest,
  FalXaiGrokImagineImageV2p0TextToImageResponse,
  FalXaiGrokImagineImageV2p0EditRequest,
  FalXaiGrokImagineImageV2p0EditResponse,
  FalXaiGrokImagineImageEditRequest,
  FalXaiGrokImagineImageEditResponse,
  FalQwenImageRequest,
  FalQwenImageResponse,
  FalQwenImageEditRequest,
  FalQwenImageEditResponse,
  FalGptImage1p5Request,
  FalGptImage1p5Response,
  FalGptImage1p5EditRequest,
  FalGptImage1p5EditResponse,
  FalNanoBananaTextToImageRequest,
  FalNanoBananaTextToImageResponse,
  FalNanoBananaEditRequest,
  FalNanoBananaEditResponse,
  FalXaiGrokImagineVideoImageToVideoRequest,
  FalXaiGrokImagineVideoImageToVideoResponse,
  FalXaiGrokImagineVideoReferenceToVideoRequest,
  FalXaiGrokImagineVideoReferenceToVideoResponse,
  FalXaiGrokImagineVideoV1p5ReferenceToVideoRequest,
  FalXaiGrokImagineVideoV1p5ReferenceToVideoResponse,
  FalXaiGrokImagineVideoExtendVideoRequest,
  FalXaiGrokImagineVideoExtendVideoResponse,
  FalXaiGrokImagineVideoEditVideoRequest,
  FalXaiGrokImagineVideoEditVideoResponse,
  FalVeo3p1TextToVideoRequest,
  FalVeo3p1TextToVideoResponse,
  FalVeo3p1ImageToVideoRequest,
  FalVeo3p1ImageToVideoResponse,
  FalStorageLifecycle,
  FalStorageUploadInitiateParams,
  FalStorageUploadInitiateMultipartParams,
  FalStorageUploadCompleteMultipartParams,
  FalStorageUploadInitiateResponse,
  FalStorageNamespace,
  FalKlingVideoV3ProImageToVideoRequest,
  FalKlingVideoV3ProImageToVideoResponse,
  FalKlingVideoV3ProTextToVideoRequest,
  FalKlingVideoV3ProTextToVideoResponse,
  FalKlingVideoV3StandardImageToVideoRequest,
  FalKlingVideoV3StandardImageToVideoResponse,
  FalKlingVideoV3StandardTextToVideoRequest,
  FalKlingVideoV3StandardTextToVideoResponse,
  FalKlingVideoO3p4kImageToVideoRequest,
  FalKlingVideoO3p4kImageToVideoResponse,
  FalKlingVideoO3p4kReferenceToVideoRequest,
  FalKlingVideoO3p4kReferenceToVideoResponse,
  FalKlingVideoO3p4kTextToVideoRequest,
  FalKlingVideoO3p4kTextToVideoResponse,
  FalHunyuanImageV3InstructEditRequest,
  FalHunyuanImageV3InstructEditResponse,
  FalRunNamespace,
} from "./types";
import {
  FalAlibabaHappyWanImageToVideoRequestSchema,
  FalAlibabaHappyWanEditVideoRequestSchema,
  FalAlibabaHappyWanTextToVideoRequestSchema,
  FalAlibabaHappyWanReferenceToVideoRequestSchema,
  FalAlibabaHappyWanExtendVideoRequestSchema,
  FalAlibabaHappyWanPrimeImageToVideoRequestSchema,
  FalAlibabaHappyWanPrimeEditVideoRequestSchema,
  FalAlibabaHappyWanPrimeTextToVideoRequestSchema,
  FalAlibabaHappyWanPrimeReferenceToVideoRequestSchema,
  FalAlibabaHappyWanPrimeExtendVideoRequestSchema,
  FalMinimaxMusicV2p5RequestSchema,
  FalElevenlabsMusicV2RequestSchema,
  FalElevenlabsMusicRequestSchema,
  FalLyria3ProRequestSchema,
  FalAlibabaQwenAudio3p1TtsPlusRequestSchema,
  FalSandAiMagi2ImageToVideoRequestSchema,
  FalSandAiMagi2ReferenceToVideoRequestSchema,
  FalSandAiMagi2TextToVideoRequestSchema,
  FalHeygenV3VideoAgentRequestSchema,
  FalHeygenV2VideoAgentRequestSchema,
  FalKlingV4VideoToVideoEditRequestSchema,
  FalKlingV4ReferenceToVideoRequestSchema,
  FalKlingV4p5PreviewReferenceToVideoRequestSchema,
  FalKlingV4FlashImageToVideoRequestSchema,
  FalKlingV4FlashTextToVideoRequestSchema,
  FalKlingV4FlashReferenceToVideoRequestSchema,
  FalKlingV4FlashVideoToVideoRequestSchema,
  FalKlingV4ImageToVideoRequestSchema,
  FalKlingV4ImageToImageRequestSchema,
  FalKlingV4LongImageRequestSchema,
  FalKlingV4TextToImageRequestSchema,
  FalKlingV4TextToVideoRequestSchema,
  FalHeygenV3FillerWordRemovalRequestSchema,
  FalHeygenV2TranslatePrecisionRequestSchema,
  FalHeygenV2TranslateSpeedRequestSchema,
  FalHeygenV3LipsyncPrecisionRequestSchema,
  FalHeygenV3LipsyncSpeedRequestSchema,
  FalHeygenAvatar5DigitalTwinRequestSchema,
  FalHeygenAvatar4ImageToVideoRequestSchema,
  FalHeygenAvatar4DigitalTwinRequestSchema,
  FalHeygenAvatar3DigitalTwinRequestSchema,
  FalHeygenHeygenVideoReferenceToVideoRequestSchema,
  FalHeygenHeygenVideoImageToVideoRequestSchema,
  FalHeygenHeygenVideoTextToVideoRequestSchema,
  FalIdeogramVectorTextToVectorRequestSchema,
  FalIdeogramVectorImageToVectorRequestSchema,
  FalHeygenHeygenVoiceTurboRequestSchema,
  FalHeygenHeygenVoiceRequestSchema,
  FalMeshyV6LiteRetextureRequestSchema,
  FalBytedanceSeedance2p5DraftCompleteRequestSchema,
  FalBytedanceSeedance2p5UsDraftCompleteRequestSchema,
  FalBytedanceSeedance2p5UsReferenceToVideoRequestSchema,
  FalBytedanceSeedance2p5UsImageToVideoRequestSchema,
  FalBytedanceSeedance2p5FlashImageToVideoRequestSchema,
  FalBytedanceSeedance2p5FlashReferenceToVideoRequestSchema,
  FalBytedanceSeedance2p5FlashTextToVideoRequestSchema,
  FalBytedanceSeedance2p6ImageToVideoRequestSchema,
  FalBytedanceSeedance2p6ReferenceToVideoRequestSchema,
  FalBytedanceSeedance2p6TextToVideoRequestSchema,
  FalBytedanceSeedance2p6FlashImageToVideoRequestSchema,
  FalBytedanceSeedance2p6FlashReferenceToVideoRequestSchema,
  FalBytedanceSeedance2p6FlashTextToVideoRequestSchema,
  FalBytedanceSeedance2p5UsTextToVideoRequestSchema,
  FalBytedanceSeedance2p0UsReferenceToVideoRequestSchema,
  FalBytedanceSeedance2p0UsImageToVideoRequestSchema,
  FalBytedanceSeedance2p0UsTextToVideoRequestSchema,
  FalMinimaxH3MaxStylesSixteenBitPixelRequestSchema,
  FalMinimaxH3MaxStylesHandDrawnRequestSchema,
  FalMinimaxH3MaxStylesLowPolyRequestSchema,
  FalMinimaxH3MaxStylesRetroToon70sRequestSchema,
  FalMinimaxH3MaxStylesVhsRequestSchema,
  FalPixverseMusicVideoVibemvRequestSchema,
  FalPixverseV7TextToVideoRequestSchema,
  FalPixverseV7ImageToVideoRequestSchema,
  FalPixverseV7ReferenceToVideoRequestSchema,
  FalPixelcutLoopingVideoRequestSchema,
  FalXaiGrokVoiceRequestSchema,
  FalFlux3ActionSo101RequestSchema,
  FalOpenrouterRouterDecisionsRequestSchema,
  FalCreatifyBorealRequestSchema,
  FalVeedCleanAudioRequestSchema,
  FalKlingVideoO3ProTextToVideoRequestSchema,
  FalKlingVideoO3ProReferenceToVideoRequestSchema,
  FalKlingVideoO3ProVideoToVideoReferenceRequestSchema,
  FalKlingVideoO3ProVideoToVideoEditRequestSchema,
  FalKlingVideoO3ProImageToVideoRequestSchema,
  FalKlingVideoO3StandardImageToVideoRequestSchema,
  FalFlux2FlexRequestSchema,
  FalKandinsky6ProImageToVideoRequestSchema,
  FalKandinsky6ProTextToVideoRequestSchema,
  FalKandinsky6LiteImageToVideoRequestSchema,
  FalKandinsky6LiteTextToVideoRequestSchema,
  FalKandinsky6VsrLiteRequestSchema,
  FalKandinsky6VsrRequestSchema,
  FalMinimaxH3MaxRelightRequestSchema,
  FalMinimaxH3MaxReframeVideoRequestSchema,
  FalViduQ4ReferenceToVideoRequestSchema,
  FalViduQ4ImageToVideoRequestSchema,
  FalNanoBanana3TextToImageRequestSchema,
  FalNanoBanana3EditRequestSchema,
  FalNanoBanana3UpsampleRequestSchema,
  FalNanoBanana3SegmentRequestSchema,
  FalNanoBanana3LayerDecompositionRequestSchema,
  FalNanoBanana3SvgLayeringRequestSchema,
  FalNanoBanana3DensePerceptionRequestSchema,
  FalNanoBanana3VideoToImageRequestSchema,
  FalNanoBanana2p1EditRequestSchema,
  FalNanoBanana2p1TextToImageRequestSchema,
  FalMurekaApiGeneratePodcastRequestSchema,
  FalMurekaApiGenerateSongRequestSchema,
  FalMurekaApiGenerateInstrumentalRequestSchema,
  FalMurekaApiGenerateLyricsRequestSchema,
  FalMireloAiSfx2p0VideoToVideoRequestSchema,
  FalMireloAiSfx2p0VideoToAudioRequestSchema,
  FalMireloAiSfx2p0TextToAudioRequestSchema,
  FalMarigoldV2RequestSchema,
  FalBriaGuidedRemoveBackgroundRequestSchema,
  FalBriaFiboEdit1p5ExpandRequestSchema,
  FalLumaAgentRayV3p2TextToVideoRequestSchema,
  FalLumaAgentRayV3p2ImageToVideoRequestSchema,
  FalLumaAgentRayV3p2VideoToVideoRequestSchema,
  FalLumaAgentRayV3p2ReframeRequestSchema,
  FalNvidiaCosmos3SuperTextToImageRequestSchema,
  FalNvidiaCosmos3SuperImageToVideoRequestSchema,
  FalMicrosoftMaiImage2p5ProEditRequestSchema,
  FalMicrosoftMaiImage2p5ProRequestSchema,
  FalMicrosoftMaiImage2p7EditRequestSchema,
  FalMicrosoftMaiImage2p7TextToImageRequestSchema,
  FalMicrosoftMaiImage2p7FlashEditRequestSchema,
  FalMicrosoftMaiImage2p7FlashTextToImageRequestSchema,
  FalMicrosoftMaiTranscribe2SpeechToTextRequestSchema,
  FalMicrosoftMaiTranscribe2StreamingRealtimeEventSchema,
  FalOpenaiGptImage2p5FlareTextToImageRequestSchema,
  FalOpenaiGptImage2p5FlareEditRequestSchema,
  FalOpenaiGptImage2p5SunburstTextToImageRequestSchema,
  FalOpenaiGptImage2p6SunburstTextToImageRequestSchema,
  FalOpenaiGptImage2p6SunburstEditRequestSchema,
  FalOpenaiGptImage2p6FlareEditRequestSchema,
  FalOpenaiGptImage2p6FlareTextToImageRequestSchema,
  FalOpenaiGptImage2RequestSchema,
  FalOpenaiGptImage2EditRequestSchema,
  FalOpenaiGptImage2p5SunburstEditRequestSchema,
  FalMetaMuseImageEditRequestSchema,
  FalMetaMuseVideo2VideoToVideoRequestSchema,
  FalMetaMuseVideo2ContinueVideoRequestSchema,
  FalKreaV3EditRequestSchema,
  FalKreaV3TextToImageRequestSchema,
  FalMetaMuseImageTextToImageRequestSchema,
  FalMetaMuseVideo2TextToVideoRequestSchema,
  FalMetaMuseVideo2ImageToVideoRequestSchema,
  FalMetaMuseVideo2ReferenceToVideoRequestSchema,
  FalElevenlabsMusicV2p5RequestSchema,
  FalBriaFiboGen1p5TextToImageRequestSchema,
  FalBriaFibo2EditRequestSchema,
  FalBriaFibo2GenerateRequestSchema,
  FalBriaFiboEdit1p5EditRequestSchema,
  FalBlackforestlabsFlux3EditVideoRequestSchema,
  FalAlibabaHappyHorseV1p1TextToVideoRequestSchema,
  FalAlibabaHappyHorseV1p1ImageToVideoRequestSchema,
  FalAlibabaHappyHorseV1p1ReferenceToVideoRequestSchema,
  FalAlibabaHappyHorseVideoEditRequestSchema,
  FalAlibabaHappyHorseTextToVideoRequestSchema,
  FalAlibabaHappyHorseImageToVideoRequestSchema,
  FalAlibabaHappyHorseReferenceToVideoRequestSchema,
  FalAlibabaQwenAudio3TtsRequestSchema,
  FalKlingVideoV3TurboProImageToVideoRequestSchema,
  FalKlingVideoV3TurboProTextToVideoRequestSchema,
  FalKlingVideoV3TurboStandardImageToVideoRequestSchema,
  FalKlingVideoV3TurboStandardTextToVideoRequestSchema,
  FalLightricksLtx2p5AudioToVideoFastRequestSchema,
  FalLightricksLtx2p5AudioToVideoProRequestSchema,
  FalLightricksLtx2p5TextToVideoProRequestSchema,
  FalLightricksLtx2p5TextToVideoFastRequestSchema,
  FalGeminiOmniFlashV1p1TextToVideoRequestSchema,
  FalGeminiOmniFlashV1p1ImageToVideoRequestSchema,
  FalGeminiOmniFlashV1p1ReferenceToVideoRequestSchema,
  FalGeminiOmniFlashV1p1EditRequestSchema,
  FalGeminiOmniFlashV1p2EditRequestSchema,
  FalGeminiOmniFlashV1p2ReferenceToVideoRequestSchema,
  FalGeminiOmniFlashV1p2TextToVideoRequestSchema,
  FalGeminiOmniFlashV1p2ImageToVideoRequestSchema,
  FalGeminiOmniFlashV1p2ExtendRequestSchema,
  FalGeminiOmniFlashV1p2UpscaleRequestSchema,
  FalXaiGrokImagineVideoV1p5ImageToVideoRequestSchema,
  FalXaiGrokImagineVideoV1p5TextToVideoRequestSchema,
  FalMinimaxH3MaxTurboTextToVideoRequestSchema,
  FalMinimaxH3MaxTurboImageToVideoRequestSchema,
  FalMinimaxH3MaxTurboReferenceToVideoRequestSchema,
  FalMinimaxH3MaxLipSyncImageToVideoRequestSchema,
  FalMinimaxH3MaxThreeDToVideoRequestSchema,
  FalMinimaxH3MaxReferenceToVideoRequestSchema,
  FalMinimaxH3MaxCameraControlsRequestSchema,
  FalMinimaxH3MaxTextToVideoRequestSchema,
  FalMinimaxH3MaxImageToVideoRequestSchema,
  FalMinimaxH3MaxExtendVideoRequestSchema,
  FalBriaFiboEdit1p5ProductHoldingRequestSchema,
  FalBriaFiboEdit1p5VirtualTryOnRequestSchema,
  FalGoogleLyria3p5RequestSchema,
  FalMeshyV7p1MultiImageTo3dRequestSchema,
  FalMeshyV7p1ImageTo3dRequestSchema,
  FalMeshyV7p1TextTo3dRequestSchema,
  FalRecraftV4p1FlashTextToImageRequestSchema,
  FalTripo3dP2ImageTo3dRequestSchema,
  FalTripo3dP2TextTo3dRequestSchema,
  FalBytedanceSeedreamV5FlashTextToImageRequestSchema,
  FalBytedanceSeedreamV5FlashEditRequestSchema,
  FalBytedanceSeedreamV5FlashLayerizeRequestSchema,
  FalGoogleGemini3p8FlashLiteTtsRequestSchema,
  FalGoogleGemini3p8FlashTtsRequestSchema,
  FalElevenlabsTtsElevenV4RequestSchema,
  FalElevenlabsTtsElevenV4TurboRequestSchema,
  FalMinimaxH3MaxInsertVideoRequestSchema,
  FalIdeogramV4p5RequestSchema,
  FalPricingEstimateRequestSchema,
  FalDeletePayloadsRequestSchema,
  FalQueueSubmitRequestSchema,
  FalLogsStreamRequestSchema,
  FalFilesUploadUrlRequestSchema,
  FalFilesUploadLocalRequestSchema,
  FalSeedance2p0ImageToVideoRequestSchema,
  FalSeedance2p0TextToVideoRequestSchema,
  FalSeedance2p0FastImageToVideoRequestSchema,
  FalSeedance2p0FastTextToVideoRequestSchema,
  FalSeedance2p0MiniImageToVideoRequestSchema,
  FalSeedance2p0MiniReferenceToVideoRequestSchema,
  FalSeedance2p0MiniTextToVideoRequestSchema,
  FalSeedance2p0ReferenceToVideoRequestSchema,
  FalSeedance2p0FastReferenceToVideoRequestSchema,
  FalSeedance2p5TextToVideoRequestSchema,
  FalSeedance2p5ImageToVideoRequestSchema,
  FalSeedance2p5ReferenceToVideoRequestSchema,
  FalLtx2p5ImageToVideoProRequestSchema,
  FalLtx2p5ImageToVideoFastRequestSchema,
  FalNanoBananaProTextToImageRequestSchema,
  FalNanoBananaProEditRequestSchema,
  FalNanoBanana2TextToImageRequestSchema,
  FalNanoBanana2EditRequestSchema,
  FalNanoBanana2LiteTextToImageRequestSchema,
  FalNanoBanana2LiteEditRequestSchema,
  FalVirtualTryOnRequestSchema,
  FalTopazUpscaleImagePrecisionRequestSchema,
  FalTopazUpscaleVideoPrecisionRequestSchema,
  FalMeshyV7ImageTo3dRequestSchema,
  FalGeminiOmniFlashRequestSchema,
  FalGeminiOmniFlashEditRequestSchema,
  FalGeminiOmniFlashImageToVideoRequestSchema,
  FalGeminiOmniFlashReferenceToVideoRequestSchema,
  FalSeedreamV5LiteEditRequestSchema,
  FalSeedreamV5LiteTextToImageRequestSchema,
  FalSeedreamV5ProLayerizeRequestSchema,
  FalMinimaxH3TextToVideoRequestSchema,
  FalMinimaxH3TextToVideoLoraRequestSchema,
  FalMinimaxH3ImageToVideoRequestSchema,
  FalMinimaxH3ImageToVideoLoraRequestSchema,
  FalMinimaxH3T2vTrainerRequestSchema,
  FalMinimaxH3I2vTrainerRequestSchema,
  FalMinimaxH3Flf2vTrainerRequestSchema,
  FalMinimaxH3Ref2vaTrainerRequestSchema,
  FalSeedreamV5ProTextToImageRequestSchema,
  FalSeedreamV5ProEditRequestSchema,
  FalSeedreamV55EditRequestSchema,
  FalSeedreamV55LayerizeRequestSchema,
  FalSeedreamV55TextToImageRequestSchema,
  FalSeedSpeechTtsV2RequestSchema,
  FalMinimaxMusic3RequestSchema,
  FalElevenlabsSpeechToTextScribeV2RequestSchema,
  FalAlibabaQwenImage3TextToImageRequestSchema,
  FalAlibabaQwenImage3EditRequestSchema,
  FalWan3p0TextToVideoRequestSchema,
  FalWan3p0ImageToVideoRequestSchema,
  FalWan3p0ReferenceToVideoRequestSchema,
  FalMinimaxH3ReferenceToVideoRequestSchema,
  FalMinimaxH3ReferenceToVideoLoraRequestSchema,
  FalWanV2p7TextToImageRequestSchema,
  FalWanV2p7EditRequestSchema,
  FalWanV2p7TextToVideoRequestSchema,
  FalWanV2p7ImageToVideoRequestSchema,
  FalWanV2p7ReferenceToVideoRequestSchema,
  FalWanV2p7EditVideoRequestSchema,
  FalFlux3TextToVideoRequestSchema,
  FalFlux3TextToVideoDraftRequestSchema,
  FalFlux3DraftEnhanceRequestSchema,
  FalFlux3ImageToVideoRequestSchema,
  FalFlux3ImageToVideoDraftRequestSchema,
  FalFlux3ExtendVideoDraftRequestSchema,
  FalFlux3FirstLastFrameToVideoDraftRequestSchema,
  FalFlux3KeyframesToVideoDraftRequestSchema,
  FalFlux3FirstLastFrameToVideoRequestSchema,
  FalFlux3KeyframesToVideoRequestSchema,
  FalFlux3MaxTextToVideoRequestSchema,
  FalFlux3MaxImageToVideoRequestSchema,
  FalFlux3MaxKeyframesToVideoRequestSchema,
  FalMinimaxH3MaxTurboExtendVideoRequestSchema,
  FalXaiGrokImagineVideoV1p5LiteImageToVideoRequestSchema,
  FalXaiGrokImagineVideoV1p5LiteTextToVideoRequestSchema,
  FalMinimaxH3MaxRecastRequestSchema,
  FalFlux3EditImageRequestSchema,
  FalFlux3TextToImageRequestSchema,
  FalFlux3p1EditImageRequestSchema,
  FalFlux3p1FastEditImageRequestSchema,
  FalFlux3p1FastImageToVideoRequestSchema,
  FalFlux3p1FastReferenceToVideoRequestSchema,
  FalFlux3p1FastTextToImageRequestSchema,
  FalFlux3p1FastTextToVideoRequestSchema,
  FalFlux3p1ImageToVideoRequestSchema,
  FalFlux3p1ReferenceToVideoRequestSchema,
  FalFlux3p1TextToImageRequestSchema,
  FalFlux3p1TextToVideoRequestSchema,
  FalFlux3KleinTrainerRequestSchema,
  FalFlux3KleinEditImageRequestSchema,
  FalFlux3KleinEditImageLoraRequestSchema,
  FalFlux3KleinTextToImageRequestSchema,
  FalFlux3KleinTextToImageLoraRequestSchema,
  FalIdeogramV4p5EditRequestSchema,
  FalFlux3ExtendVideoRequestSchema,
  FalFluxVideoUpscaleRequestSchema,
  FalXaiGrokImagineImageRequestSchema,
  FalXaiGrokImagineImageV2p0TextToImageRequestSchema,
  FalXaiGrokImagineImageV2p0EditRequestSchema,
  FalXaiGrokImagineImageEditRequestSchema,
  FalQwenImageRequestSchema,
  FalQwenImageEditRequestSchema,
  FalGptImage1p5RequestSchema,
  FalGptImage1p5EditRequestSchema,
  FalNanoBananaTextToImageRequestSchema,
  FalNanoBananaEditRequestSchema,
  FalXaiGrokImagineVideoImageToVideoRequestSchema,
  FalXaiGrokImagineVideoReferenceToVideoRequestSchema,
  FalXaiGrokImagineVideoV1p5ReferenceToVideoRequestSchema,
  FalXaiGrokImagineVideoExtendVideoRequestSchema,
  FalXaiGrokImagineVideoEditVideoRequestSchema,
  FalVeo3p1TextToVideoRequestSchema,
  FalVeo3p1ImageToVideoRequestSchema,
  FalStorageUploadInitiateRequestSchema,
  FalStorageUploadInitiateMultipartRequestSchema,
  FalStorageUploadCompleteMultipartRequestSchema,
  FalKlingVideoV3ProImageToVideoRequestSchema,
  FalKlingVideoV3ProTextToVideoRequestSchema,
  FalKlingVideoV3StandardImageToVideoRequestSchema,
  FalKlingVideoV3StandardTextToVideoRequestSchema,
  FalKlingVideoO3p4kImageToVideoRequestSchema,
  FalKlingVideoO3p4kReferenceToVideoRequestSchema,
  FalKlingVideoO3p4kTextToVideoRequestSchema,
  FalHunyuanImageV3InstructEditRequestSchema,
} from "./zod";
import { attachExamples } from "./example";

// Helper function to safely handle AbortSignal across different environments
function attachAbortHandler(
  signal: AbortSignal | undefined,
  controller: AbortController
): void {
  if (!signal) return;

  // Handle both standard AbortSignal and node-fetch's AbortSignal
  if (typeof signal.addEventListener === "function") {
    signal.addEventListener("abort", () => controller.abort(), { once: true });
  } else if (signal.aborted) {
    // Already aborted, abort our controller too
    controller.abort();
  }
}

// Build query string from parameters (no case conversion)
export function buildQueryString(params: Record<string, unknown>): string {
  const searchParams = new URLSearchParams();

  for (const [key, value] of Object.entries(params)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      for (const item of value) {
        searchParams.append(key, String(item));
      }
    } else {
      searchParams.append(key, String(value));
    }
  }

  const queryString = searchParams.toString();
  return queryString ? `?${queryString}` : "";
}

// Error response from fal API
interface FalApiErrorResponse {
  error: {
    type: FalErrorType;
    message: string;
    docs_url?: string;
    request_id?: string;
  };
}

function isFalApiErrorResponse(data: unknown): data is FalApiErrorResponse {
  return (
    typeof data === "object" &&
    data !== null &&
    "error" in data &&
    typeof (data as Record<string, unknown>).error === "object" &&
    (data as Record<string, unknown>).error !== null
  );
}

// SSE stream parser: yields parsed data payloads from an SSE Response
async function* sseToIterable<T>(res: Response): AsyncIterable<T> {
  if (!res.body) return;
  const reader = (res.body as ReadableStream<Uint8Array>).getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });

    const parts = buffer.split(/\r?\n\r?\n/);
    for (let i = 0; i < parts.length - 1; i++) {
      const chunk = parts[i];
      const lines = chunk.split(/\r?\n/);
      for (const line of lines) {
        const trimmed = line.trimStart();
        if (trimmed.startsWith("data:")) {
          const payload = trimmed.slice(5).trim();
          if (payload) {
            yield JSON.parse(payload) as T;
          }
        }
      }
    }
    buffer = parts[parts.length - 1];
  }

  const trailing = buffer.trim();
  if (trailing.length) {
    const lines = trailing.split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trimStart();
      if (trimmed.startsWith("data:")) {
        const payload = trimmed.slice(5).trim();
        if (payload) {
          yield JSON.parse(payload) as T;
        }
      }
    }
  }
}

const providerFetch = new WeakMap<object, typeof fetch>();

export function createFal(opts: FalOptions): FalProvider {
  const baseURL = opts.baseURL ?? "https://api.fal.ai/v1";
  const doFetch = opts.fetch ?? fetch;
  const timeout = opts.timeout ?? 30000;

  async function makeRequest<T>(
    method: "GET" | "POST" | "DELETE" | "PUT",
    path: string,
    // Accept any typed request/params object directly — callers no longer
    // launder their interface through `as unknown as Record<string, unknown>`.
    paramsOrBody?: object,
    signal?: AbortSignal,
    headers?: Record<string, string>,
    customBaseURL?: string
  ): Promise<T> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeout);

    if (signal) {
      attachAbortHandler(signal, controller);
    }

    const base = customBaseURL ?? baseURL;
    const url =
      method === "GET" && paramsOrBody
        ? `${base}${path}${buildQueryString(paramsOrBody as Record<string, unknown>)}`
        : `${base}${path}`;

    const requestInit: RequestInit = {
      method,
      headers: {
        Authorization: `Key ${opts.apiKey}`,
        "Content-Type": "application/json",
        ...headers,
      },
      signal: controller.signal,
    };

    if (method !== "GET" && paramsOrBody) {
      requestInit.body = JSON.stringify(paramsOrBody);
    }

    try {
      const res = await doFetch(url, requestInit);
      clearTimeout(timeoutId);

      if (!res.ok) {
        let errorData: unknown;
        try {
          errorData = await res.json();
        } catch {
          errorData = null;
        }

        if (isFalApiErrorResponse(errorData)) {
          throw new FalError(
            errorData.error.message,
            res.status,
            errorData.error.type,
            errorData.error.request_id,
            errorData.error.docs_url,
            errorData
          );
        }

        throw new FalError(
          `Fal API error: ${res.status}`,
          res.status,
          "server_error",
          undefined,
          undefined,
          errorData
        );
      }

      if (res.status === 204) {
        return undefined as T;
      }

      return (await res.json()) as T;
    } catch (error) {
      clearTimeout(timeoutId);
      if (error instanceof FalError) throw error;
      throw new FalError(`Fal request failed: ${error}`, 500, "server_error");
    }
  }

  async function makeStreamPostWithQuery(
    path: string,
    queryParams: Record<string, unknown>,
    body?: unknown,
    signal?: AbortSignal
  ): Promise<Response> {
    const qs = buildQueryString(queryParams);
    const url = `${baseURL}${path}${qs}`;

    const controller = new AbortController();
    // No timeout for stream — connections are long-lived

    if (signal) {
      attachAbortHandler(signal, controller);
    }

    const requestInit: RequestInit = {
      method: "POST",
      headers: {
        Authorization: `Key ${opts.apiKey}`,
        "Content-Type": "application/json",
        Accept: "text/event-stream",
      },
      signal: controller.signal,
    };

    if (body !== undefined) {
      requestInit.body = JSON.stringify(body);
    }

    const res = await doFetch(url, requestInit);

    if (!res.ok) {
      let errorData: unknown;
      try {
        errorData = await res.json();
      } catch {
        errorData = null;
      }

      if (isFalApiErrorResponse(errorData)) {
        throw new FalError(
          errorData.error.message,
          res.status,
          errorData.error.type,
          errorData.error.request_id,
          errorData.error.docs_url,
          errorData
        );
      }

      throw new FalError(
        `Fal API error: ${res.status}`,
        res.status,
        "server_error",
        undefined,
        undefined,
        errorData
      );
    }

    return res;
  }

  async function makeRawRequest(
    method: "GET" | "POST",
    path: string,
    body?: FormData,
    signal?: AbortSignal,
    queryParams?: Record<string, unknown>
  ): Promise<Response> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeout);

    if (signal) {
      attachAbortHandler(signal, controller);
    }

    let url = `${baseURL}${path}`;
    if (queryParams) {
      url += buildQueryString(queryParams);
    }

    const requestInit: RequestInit = {
      method,
      headers: {
        Authorization: `Key ${opts.apiKey}`,
      },
      signal: controller.signal,
    };

    if (body) {
      requestInit.body = body;
    }

    try {
      const res = await doFetch(url, requestInit);
      clearTimeout(timeoutId);

      if (!res.ok) {
        let errorData: unknown;
        try {
          errorData = await res.json();
        } catch {
          errorData = null;
        }

        if (isFalApiErrorResponse(errorData)) {
          throw new FalError(
            errorData.error.message,
            res.status,
            errorData.error.type,
            errorData.error.request_id,
            errorData.error.docs_url,
            errorData
          );
        }

        throw new FalError(
          `Fal API error: ${res.status}`,
          res.status,
          "server_error",
          undefined,
          undefined,
          errorData
        );
      }

      return res;
    } catch (error) {
      clearTimeout(timeoutId);
      if (error instanceof FalError) throw error;
      throw new FalError(`Fal request failed: ${error}`, 500, "server_error");
    }
  }

  // Schema-attached endpoint builder. Collapses the repeated
  // `Object.assign(async fn, { schema })` run wrappers: each endpoint declares
  // only its HTTP method, path, request/response types, and zod `.schema`. The
  // typed request object flows straight into makeRequest (no
  // `Record<string, unknown>` laundering); `opts.defaults` are merged under the
  // request and `opts.base` routes to an alternate host (e.g. fal.run).
  function jsonBody<TReq extends object, TResp>(
    method: "POST" | "DELETE" | "PUT",
    path: string,
    schema: ApicitySchema<TReq>,
    opts?: { base?: string; defaults?: Partial<TReq> }
  ): {
    (params: TReq, signal?: AbortSignal): Promise<TResp>;
    schema: ApicitySchema<TReq>;
  } {
    return Object.assign(
      (params: TReq, signal?: AbortSignal): Promise<TResp> =>
        makeRequest<TResp>(
          method,
          path,
          opts?.defaults ? { ...opts.defaults, ...params } : params,
          signal,
          undefined,
          opts?.base
        ),
      { schema }
    );
  }

  // GET https://api.fal.ai/v1/models/pricing
  // Docs: https://docs.fal.ai
  const pricing = Object.assign(
    async function pricing(
      params: FalPricingParams,
      signal?: AbortSignal
    ): Promise<FalPricingResponse> {
      return makeRequest<FalPricingResponse>(
        "GET",
        "/models/pricing",
        params,
        signal
      );
    },
    {
      // POST https://api.fal.ai/v1/models/pricing/estimate
      // Docs: https://docs.fal.ai
      estimate: Object.assign(
        async function estimate(
          req: FalEstimateRequest,
          signal?: AbortSignal
        ): Promise<FalEstimateResponse> {
          return makeRequest<FalEstimateResponse>(
            "POST",
            "/models/pricing/estimate",
            req,
            signal
          );
        },
        {
          schema: FalPricingEstimateRequestSchema,
        }
      ),
    }
  );

  const requests = {
    // GET https://api.fal.ai/v1/models/requests/by-endpoint
    // Docs: https://docs.fal.ai
    byEndpoint: async function byEndpoint(
      params: FalRequestsParams,
      signal?: AbortSignal
    ): Promise<FalRequestsResponse> {
      return makeRequest<FalRequestsResponse>(
        "GET",
        "/models/requests/by-endpoint",
        params,
        signal
      );
    },

    // DELETE https://api.fal.ai/v1/models/requests/{param}/payloads
    // Docs: https://docs.fal.ai
    payloads: Object.assign(
      async function payloads(
        params: FalDeletePayloadsParams,
        signal?: AbortSignal
      ): Promise<FalDeletePayloadsResponse> {
        const headers: Record<string, string> = {};
        if (params.idempotency_key) {
          headers["Idempotency-Key"] = params.idempotency_key;
        }
        return makeRequest<FalDeletePayloadsResponse>(
          "DELETE",
          `/models/requests/${params.request_id}/payloads`,
          undefined,
          signal,
          headers
        );
      },
      {
        schema: FalDeletePayloadsRequestSchema,
      }
    ),
  };

  // GET https://api.fal.ai/v1/models
  // Docs: https://docs.fal.ai
  const models = Object.assign(
    async function models(
      params?: FalModelSearchParams,
      signal?: AbortSignal
    ): Promise<FalModelSearchResponse> {
      return makeRequest<FalModelSearchResponse>(
        "GET",
        "/models",
        params,
        signal
      );
    },
    {
      pricing,

      // GET https://api.fal.ai/v1/models/usage
      // Docs: https://docs.fal.ai
      usage: async function usage(
        params?: FalUsageParams,
        signal?: AbortSignal
      ): Promise<FalUsageResponse> {
        return makeRequest<FalUsageResponse>(
          "GET",
          "/models/usage",
          params,
          signal
        );
      },

      // GET https://api.fal.ai/v1/models/analytics
      // Docs: https://docs.fal.ai
      analytics: async function analytics(
        params: FalAnalyticsParams,
        signal?: AbortSignal
      ): Promise<FalAnalyticsResponse> {
        return makeRequest<FalAnalyticsResponse>(
          "GET",
          "/models/analytics",
          params,
          signal
        );
      },

      requests,
    }
  );

  const queueBaseURL = opts.queueBaseURL ?? "https://queue.fal.run";
  const runBaseURL = opts.runBaseURL ?? "https://fal.run";
  const restBaseURL = opts.restBaseURL ?? "https://rest.fal.ai";

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/alibaba/qwen-image-3/text-to-image
  // Docs: https://fal.ai/models/alibaba/qwen-image-3/text-to-image/api
  const alibabaQwenImage3TextToImage = jsonBody<
    FalAlibabaQwenImage3TextToImageRequest,
    FalAlibabaQwenImage3TextToImageResponse
  >(
    "POST",
    "/alibaba/qwen-image-3/text-to-image",
    FalAlibabaQwenImage3TextToImageRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/alibaba/qwen-image-3/edit
  // Docs: https://fal.ai/models/alibaba/qwen-image-3/edit/api
  const alibabaQwenImage3Edit = jsonBody<
    FalAlibabaQwenImage3EditRequest,
    FalAlibabaQwenImage3EditResponse
  >(
    "POST",
    "/alibaba/qwen-image-3/edit",
    FalAlibabaQwenImage3EditRequestSchema,
    {
      base: runBaseURL,
    }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/alibaba/wan-3.0/text-to-video
  // Docs: https://fal.ai/models/alibaba/wan-3.0/text-to-video/api
  const alibabaWan3p0TextToVideo = jsonBody<
    FalWan3p0TextToVideoRequest,
    FalWan3p0TextToVideoResponse
  >(
    "POST",
    "/alibaba/wan-3.0/text-to-video",
    FalWan3p0TextToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/alibaba/wan-3.0/image-to-video
  // Docs: https://fal.ai/models/alibaba/wan-3.0/image-to-video/api
  const alibabaWan3p0ImageToVideo = jsonBody<
    FalWan3p0ImageToVideoRequest,
    FalWan3p0ImageToVideoResponse
  >(
    "POST",
    "/alibaba/wan-3.0/image-to-video",
    FalWan3p0ImageToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/alibaba/wan-3.0/reference-to-video
  // Docs: https://fal.ai/models/alibaba/wan-3.0/reference-to-video/api
  const alibabaWan3p0ReferenceToVideo = jsonBody<
    FalWan3p0ReferenceToVideoRequest,
    FalWan3p0ReferenceToVideoResponse
  >(
    "POST",
    "/alibaba/wan-3.0/reference-to-video",
    FalWan3p0ReferenceToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/alibaba/wan-3.0-prime/text-to-video
  // Docs: https://fal.ai/models/alibaba/wan-3.0-prime/text-to-video/api
  const alibabaWan3p0PrimeTextToVideo = jsonBody<
    FalWan3p0TextToVideoRequest,
    FalWan3p0TextToVideoResponse
  >(
    "POST",
    "/alibaba/wan-3.0-prime/text-to-video",
    FalWan3p0TextToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/alibaba/wan-3.0-prime/image-to-video
  // Docs: https://fal.ai/models/alibaba/wan-3.0-prime/image-to-video/api
  const alibabaWan3p0PrimeImageToVideo = jsonBody<
    FalWan3p0ImageToVideoRequest,
    FalWan3p0ImageToVideoResponse
  >(
    "POST",
    "/alibaba/wan-3.0-prime/image-to-video",
    FalWan3p0ImageToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/alibaba/wan-3.0-prime/reference-to-video
  // Docs: https://fal.ai/models/alibaba/wan-3.0-prime/reference-to-video/api
  const alibabaWan3p0PrimeReferenceToVideo = jsonBody<
    FalWan3p0ReferenceToVideoRequest,
    FalWan3p0ReferenceToVideoResponse
  >(
    "POST",
    "/alibaba/wan-3.0-prime/reference-to-video",
    FalWan3p0ReferenceToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/blackforestlabs/flux-3/text-to-video
  // Docs: https://fal.ai/models/blackforestlabs/flux-3/text-to-video/api
  const blackforestlabsFlux3TextToVideo = jsonBody<
    FalFlux3TextToVideoRequest,
    FalFlux3VideoResponse
  >(
    "POST",
    "/blackforestlabs/flux-3/text-to-video",
    FalFlux3TextToVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/blackforestlabs/flux-3/text-to-video/draft
  // Docs: https://fal.ai/models/blackforestlabs/flux-3/text-to-video/draft/api
  const blackforestlabsFlux3TextToVideoDraft = jsonBody<
    FalFlux3TextToVideoDraftRequest,
    FalFlux3TextToVideoDraftResponse
  >(
    "POST",
    "/blackforestlabs/flux-3/text-to-video/draft",
    FalFlux3TextToVideoDraftRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/blackforestlabs/flux-3/draft-enhance
  // Docs: https://fal.ai/models/blackforestlabs/flux-3/draft-enhance/api
  const blackforestlabsFlux3DraftEnhance = jsonBody<
    FalFlux3DraftEnhanceRequest,
    FalFlux3DraftEnhanceResponse
  >(
    "POST",
    "/blackforestlabs/flux-3/draft-enhance",
    FalFlux3DraftEnhanceRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/blackforestlabs/flux-3/image-to-video/draft
  // Docs: https://fal.ai/models/blackforestlabs/flux-3/image-to-video/draft/api
  const blackforestlabsFlux3ImageToVideoDraft = jsonBody<
    FalFlux3ImageToVideoDraftRequest,
    FalFlux3ImageToVideoDraftResponse
  >(
    "POST",
    "/blackforestlabs/flux-3/image-to-video/draft",
    FalFlux3ImageToVideoDraftRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/blackforestlabs/flux-3/extend-video/draft
  // Docs: https://fal.ai/models/blackforestlabs/flux-3/extend-video/draft/api
  const blackforestlabsFlux3ExtendVideoDraft = jsonBody<
    FalFlux3ExtendVideoDraftRequest,
    FalFlux3ExtendVideoDraftResponse
  >(
    "POST",
    "/blackforestlabs/flux-3/extend-video/draft",
    FalFlux3ExtendVideoDraftRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/blackforestlabs/flux-3/first-last-frame-to-video/draft
  // Docs: https://fal.ai/models/blackforestlabs/flux-3/first-last-frame-to-video/draft/api
  const blackforestlabsFlux3FirstLastFrameToVideoDraft = jsonBody<
    FalFlux3FirstLastFrameToVideoDraftRequest,
    FalFlux3FirstLastFrameToVideoDraftResponse
  >(
    "POST",
    "/blackforestlabs/flux-3/first-last-frame-to-video/draft",
    FalFlux3FirstLastFrameToVideoDraftRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/blackforestlabs/flux-3/keyframes-to-video/draft
  // Docs: https://fal.ai/models/blackforestlabs/flux-3/keyframes-to-video/draft/api
  const blackforestlabsFlux3KeyframesToVideoDraft = jsonBody<
    FalFlux3KeyframesToVideoDraftRequest,
    FalFlux3KeyframesToVideoDraftResponse
  >(
    "POST",
    "/blackforestlabs/flux-3/keyframes-to-video/draft",
    FalFlux3KeyframesToVideoDraftRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/blackforestlabs/flux-3-max/text-to-video
  // Docs: https://fal.ai/models/blackforestlabs/flux-3-max/text-to-video/api
  const blackforestlabsFlux3MaxTextToVideo = jsonBody<
    FalFlux3MaxTextToVideoRequest,
    FalFlux3MaxVideoResponse
  >(
    "POST",
    "/blackforestlabs/flux-3-max/text-to-video",
    FalFlux3MaxTextToVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/blackforestlabs/flux-3-max/image-to-video
  // Docs: https://fal.ai/models/blackforestlabs/flux-3-max/image-to-video/api
  const blackforestlabsFlux3MaxImageToVideo = jsonBody<
    FalFlux3MaxImageToVideoRequest,
    FalFlux3MaxVideoResponse
  >(
    "POST",
    "/blackforestlabs/flux-3-max/image-to-video",
    FalFlux3MaxImageToVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/blackforestlabs/flux-3-max/keyframes-to-video
  // Docs: https://fal.ai/models/blackforestlabs/flux-3-max/keyframes-to-video/api
  const blackforestlabsFlux3MaxKeyframesToVideo = jsonBody<
    FalFlux3MaxKeyframesToVideoRequest,
    FalFlux3MaxVideoResponse
  >(
    "POST",
    "/blackforestlabs/flux-3-max/keyframes-to-video",
    FalFlux3MaxKeyframesToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/blackforestlabs/flux-3/image-to-video
  // Docs: https://fal.ai/models/blackforestlabs/flux-3/image-to-video/api
  const blackforestlabsFlux3ImageToVideo = jsonBody<
    FalFlux3ImageToVideoRequest,
    FalFlux3VideoResponse
  >(
    "POST",
    "/blackforestlabs/flux-3/image-to-video",
    FalFlux3ImageToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/blackforestlabs/flux-3/first-last-frame-to-video
  // Docs: https://fal.ai/models/blackforestlabs/flux-3/first-last-frame-to-video/api
  const blackforestlabsFlux3FirstLastFrameToVideo = jsonBody<
    FalFlux3FirstLastFrameToVideoRequest,
    FalFlux3VideoResponse
  >(
    "POST",
    "/blackforestlabs/flux-3/first-last-frame-to-video",
    FalFlux3FirstLastFrameToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/blackforestlabs/flux-3/keyframes-to-video
  // Docs: https://fal.ai/models/blackforestlabs/flux-3/keyframes-to-video/api
  const blackforestlabsFlux3KeyframesToVideo = jsonBody<
    FalFlux3KeyframesToVideoRequest,
    FalFlux3VideoResponse
  >(
    "POST",
    "/blackforestlabs/flux-3/keyframes-to-video",
    FalFlux3KeyframesToVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/ideogram/v4.5/edit
  // Docs: https://fal.ai/models/ideogram/v4.5/edit/api
  const ideogramV4p5Edit = jsonBody<
    FalIdeogramV4p5EditRequest,
    FalIdeogramV4p5EditResponse
  >("POST", "/ideogram/v4.5/edit", FalIdeogramV4p5EditRequestSchema, {
    base: runBaseURL,
  });

  // POST https://fal.run/xai/grok-imagine-video/v1.5/lite/image-to-video
  // Docs: https://fal.ai/models/xai/grok-imagine-video/v1.5/lite/image-to-video/api
  const xaiGrokImagineVideoV1p5LiteImageToVideo = jsonBody<
    FalXaiGrokImagineVideoV1p5LiteImageToVideoRequest,
    FalXaiGrokImagineVideoV1p5LiteImageToVideoResponse
  >(
    "POST",
    "/xai/grok-imagine-video/v1.5/lite/image-to-video",
    FalXaiGrokImagineVideoV1p5LiteImageToVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/xai/grok-imagine-video/v1.5/lite/text-to-video
  // Docs: https://fal.ai/models/xai/grok-imagine-video/v1.5/lite/text-to-video/api
  const xaiGrokImagineVideoV1p5LiteTextToVideo = jsonBody<
    FalXaiGrokImagineVideoV1p5LiteTextToVideoRequest,
    FalXaiGrokImagineVideoV1p5LiteTextToVideoResponse
  >(
    "POST",
    "/xai/grok-imagine-video/v1.5/lite/text-to-video",
    FalXaiGrokImagineVideoV1p5LiteTextToVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/minimax/h3-max/recast
  // Docs: https://fal.ai/models/minimax/h3-max/recast/api
  const minimaxH3MaxRecast = jsonBody<
    FalMinimaxH3MaxRecastRequest,
    FalMinimaxH3MaxRecastResponse
  >("POST", "/minimax/h3-max/recast", FalMinimaxH3MaxRecastRequestSchema, {
    base: runBaseURL,
  });

  // POST https://fal.run/blackforestlabs/flux-3/edit-image
  // Docs: https://fal.ai/models/blackforestlabs/flux-3/edit-image/api
  const blackforestlabsFlux3EditImage = jsonBody<
    FalFlux3EditImageRequest,
    FalFlux3EditImageResponse
  >(
    "POST",
    "/blackforestlabs/flux-3/edit-image",
    FalFlux3EditImageRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/blackforestlabs/flux-3/text-to-image
  // Docs: https://fal.ai/models/blackforestlabs/flux-3/text-to-image/api
  const blackforestlabsFlux3TextToImage = jsonBody<
    FalFlux3TextToImageRequest,
    FalFlux3TextToImageResponse
  >(
    "POST",
    "/blackforestlabs/flux-3/text-to-image",
    FalFlux3TextToImageRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/blackforestlabs/flux-3.1/edit-image
  // Docs: https://fal.ai/models/blackforestlabs/flux-3.1/edit-image/api
  const blackforestlabsFlux3p1EditImage = jsonBody<
    FalFlux3p1EditImageRequest,
    FalFlux3p1EditImageResponse
  >(
    "POST",
    "/blackforestlabs/flux-3.1/edit-image",
    FalFlux3p1EditImageRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/blackforestlabs/flux-3.1/fast/edit-image
  // Docs: https://fal.ai/models/blackforestlabs/flux-3.1/fast/edit-image/api
  const blackforestlabsFlux3p1FastEditImage = jsonBody<
    FalFlux3p1FastEditImageRequest,
    FalFlux3p1FastEditImageResponse
  >(
    "POST",
    "/blackforestlabs/flux-3.1/fast/edit-image",
    FalFlux3p1FastEditImageRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/blackforestlabs/flux-3.1/fast/text-to-image
  // Docs: https://fal.ai/models/blackforestlabs/flux-3.1/fast/text-to-image/api
  const blackforestlabsFlux3p1FastTextToImage = jsonBody<
    FalFlux3p1FastTextToImageRequest,
    FalFlux3p1FastTextToImageResponse
  >(
    "POST",
    "/blackforestlabs/flux-3.1/fast/text-to-image",
    FalFlux3p1FastTextToImageRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/blackforestlabs/flux-3.1/fast/text-to-video
  // Docs: https://fal.ai/models/blackforestlabs/flux-3.1/fast/text-to-video/api
  const blackforestlabsFlux3p1FastTextToVideo = jsonBody<
    FalFlux3p1FastTextToVideoRequest,
    FalFlux3p1FastTextToVideoResponse
  >(
    "POST",
    "/blackforestlabs/flux-3.1/fast/text-to-video",
    FalFlux3p1FastTextToVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/blackforestlabs/flux-3.1/fast/image-to-video
  // Docs: https://fal.ai/models/blackforestlabs/flux-3.1/fast/image-to-video/api
  const blackforestlabsFlux3p1FastImageToVideo = jsonBody<
    FalFlux3p1FastImageToVideoRequest,
    FalFlux3p1FastImageToVideoResponse
  >(
    "POST",
    "/blackforestlabs/flux-3.1/fast/image-to-video",
    FalFlux3p1FastImageToVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/blackforestlabs/flux-3.1/fast/reference-to-video
  // Docs: https://fal.ai/models/blackforestlabs/flux-3.1/fast/reference-to-video/api
  const blackforestlabsFlux3p1FastReferenceToVideo = jsonBody<
    FalFlux3p1FastReferenceToVideoRequest,
    FalFlux3p1FastReferenceToVideoResponse
  >(
    "POST",
    "/blackforestlabs/flux-3.1/fast/reference-to-video",
    FalFlux3p1FastReferenceToVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/blackforestlabs/flux-3.1/text-to-image
  // Docs: https://fal.ai/models/blackforestlabs/flux-3.1/text-to-image/api
  const blackforestlabsFlux3p1TextToImage = jsonBody<
    FalFlux3p1TextToImageRequest,
    FalFlux3p1TextToImageResponse
  >(
    "POST",
    "/blackforestlabs/flux-3.1/text-to-image",
    FalFlux3p1TextToImageRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/blackforestlabs/flux-3.1/text-to-video
  // Docs: https://fal.ai/models/blackforestlabs/flux-3.1/text-to-video/api
  const blackforestlabsFlux3p1TextToVideo = jsonBody<
    FalFlux3p1TextToVideoRequest,
    FalFlux3p1TextToVideoResponse
  >(
    "POST",
    "/blackforestlabs/flux-3.1/text-to-video",
    FalFlux3p1TextToVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/blackforestlabs/flux-3.1/image-to-video
  // Docs: https://fal.ai/models/blackforestlabs/flux-3.1/image-to-video/api
  const blackforestlabsFlux3p1ImageToVideo = jsonBody<
    FalFlux3p1ImageToVideoRequest,
    FalFlux3p1ImageToVideoResponse
  >(
    "POST",
    "/blackforestlabs/flux-3.1/image-to-video",
    FalFlux3p1ImageToVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/blackforestlabs/flux-3.1/reference-to-video
  // Docs: https://fal.ai/models/blackforestlabs/flux-3.1/reference-to-video/api
  const blackforestlabsFlux3p1ReferenceToVideo = jsonBody<
    FalFlux3p1ReferenceToVideoRequest,
    FalFlux3p1ReferenceToVideoResponse
  >(
    "POST",
    "/blackforestlabs/flux-3.1/reference-to-video",
    FalFlux3p1ReferenceToVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/blackforestlabs/flux-3/klein/base/trainer
  // Docs: https://fal.ai/models/blackforestlabs/flux-3/klein/base/trainer/api
  const blackforestlabsFlux3KleinBaseTrainer = jsonBody<
    FalFlux3KleinTrainerRequest,
    FalFlux3KleinTrainerResponse
  >(
    "POST",
    "/blackforestlabs/flux-3/klein/base/trainer",
    FalFlux3KleinTrainerRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/blackforestlabs/flux-3/klein/base/trainer/edit
  // Docs: https://fal.ai/models/blackforestlabs/flux-3/klein/base/trainer/edit/api
  const blackforestlabsFlux3KleinBaseTrainerEdit = jsonBody<
    FalFlux3KleinTrainerRequest,
    FalFlux3KleinTrainerResponse
  >(
    "POST",
    "/blackforestlabs/flux-3/klein/base/trainer/edit",
    FalFlux3KleinTrainerRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/blackforestlabs/flux-3/klein/base/text-to-image/lora
  // Docs: https://fal.ai/models/blackforestlabs/flux-3/klein/base/text-to-image/lora/api
  const blackforestlabsFlux3KleinBaseTextToImageLora = jsonBody<
    FalFlux3KleinTextToImageLoraRequest,
    FalFlux3KleinImageResponse
  >(
    "POST",
    "/blackforestlabs/flux-3/klein/base/text-to-image/lora",
    FalFlux3KleinTextToImageLoraRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/blackforestlabs/flux-3/klein/text-to-image
  // Docs: https://fal.ai/models/blackforestlabs/flux-3/klein/text-to-image/api
  const blackforestlabsFlux3KleinTextToImage = jsonBody<
    FalFlux3KleinTextToImageRequest,
    FalFlux3KleinImageResponse
  >(
    "POST",
    "/blackforestlabs/flux-3/klein/text-to-image",
    FalFlux3KleinTextToImageRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/blackforestlabs/flux-3/klein/text-to-image/lora
  // Docs: https://fal.ai/models/blackforestlabs/flux-3/klein/text-to-image/lora/api
  const blackforestlabsFlux3KleinTextToImageLora = jsonBody<
    FalFlux3KleinTextToImageLoraRequest,
    FalFlux3KleinImageResponse
  >(
    "POST",
    "/blackforestlabs/flux-3/klein/text-to-image/lora",
    FalFlux3KleinTextToImageLoraRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/blackforestlabs/flux-3/klein/base/edit-image/lora
  // Docs: https://fal.ai/models/blackforestlabs/flux-3/klein/base/edit-image/lora/api
  const blackforestlabsFlux3KleinBaseEditImageLora = jsonBody<
    FalFlux3KleinEditImageLoraRequest,
    FalFlux3KleinImageResponse
  >(
    "POST",
    "/blackforestlabs/flux-3/klein/base/edit-image/lora",
    FalFlux3KleinEditImageLoraRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/blackforestlabs/flux-3/klein/edit-image
  // Docs: https://fal.ai/models/blackforestlabs/flux-3/klein/edit-image/api
  const blackforestlabsFlux3KleinEditImage = jsonBody<
    FalFlux3KleinEditImageRequest,
    FalFlux3KleinImageResponse
  >(
    "POST",
    "/blackforestlabs/flux-3/klein/edit-image",
    FalFlux3KleinEditImageRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/blackforestlabs/flux-3/klein/edit-image/lora
  // Docs: https://fal.ai/models/blackforestlabs/flux-3/klein/edit-image/lora/api
  const blackforestlabsFlux3KleinEditImageLora = jsonBody<
    FalFlux3KleinEditImageLoraRequest,
    FalFlux3KleinImageResponse
  >(
    "POST",
    "/blackforestlabs/flux-3/klein/edit-image/lora",
    FalFlux3KleinEditImageLoraRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/minimax/h3-max-turbo/extend-video
  // Docs: https://fal.ai/models/minimax/h3-max-turbo/extend-video/api
  const minimaxH3MaxTurboExtendVideo = jsonBody<
    FalMinimaxH3MaxTurboExtendVideoRequest,
    FalMinimaxH3MaxTurboExtendVideoResponse
  >(
    "POST",
    "/minimax/h3-max-turbo/extend-video",
    FalMinimaxH3MaxTurboExtendVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/blackforestlabs/flux-3/extend-video
  // Docs: https://fal.ai/models/blackforestlabs/flux-3/extend-video/api
  const blackforestlabsFlux3ExtendVideo = jsonBody<
    FalFlux3ExtendVideoRequest,
    FalFlux3VideoResponse
  >(
    "POST",
    "/blackforestlabs/flux-3/extend-video",
    FalFlux3ExtendVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/blackforestlabs/flux-video-upscale
  // Docs: https://fal.ai/models/blackforestlabs/flux-video-upscale/api
  const blackforestlabsFluxVideoUpscale = jsonBody<
    FalFluxVideoUpscaleRequest,
    FalFluxVideoUpscaleResponse
  >(
    "POST",
    "/blackforestlabs/flux-video-upscale",
    FalFluxVideoUpscaleRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/bytedance/seedance-2.0/image-to-video
  // Docs: https://docs.fal.ai
  const bytedanceSeedance2p0ImageToVideo = jsonBody<
    FalSeedance2p0ImageToVideoRequest,
    FalSeedance2p0ImageToVideoResponse
  >(
    "POST",
    "/bytedance/seedance-2.0/image-to-video",
    FalSeedance2p0ImageToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/bytedance/seedance-2.0/text-to-video
  // Docs: https://docs.fal.ai
  const bytedanceSeedance2p0TextToVideo = jsonBody<
    FalSeedance2p0TextToVideoRequest,
    FalSeedance2p0TextToVideoResponse
  >(
    "POST",
    "/bytedance/seedance-2.0/text-to-video",
    FalSeedance2p0TextToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/bytedance/seedance-2.0/fast/image-to-video
  // Docs: https://docs.fal.ai
  const bytedanceSeedance2p0FastImageToVideo = jsonBody<
    FalSeedance2p0FastImageToVideoRequest,
    FalSeedance2p0FastImageToVideoResponse
  >(
    "POST",
    "/bytedance/seedance-2.0/fast/image-to-video",
    FalSeedance2p0FastImageToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/bytedance/seedance-2.0/mini/image-to-video
  // Docs: https://fal.ai/models/bytedance/seedance-2.0/mini/image-to-video/api
  const bytedanceSeedance2p0MiniImageToVideo = jsonBody<
    FalSeedance2p0MiniImageToVideoRequest,
    FalSeedance2p0MiniImageToVideoResponse
  >(
    "POST",
    "/bytedance/seedance-2.0/mini/image-to-video",
    FalSeedance2p0MiniImageToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/bytedance/seedance-2.0/mini/reference-to-video
  // Docs: https://fal.ai/models/bytedance/seedance-2.0/mini/reference-to-video/api
  const bytedanceSeedance2p0MiniReferenceToVideo = jsonBody<
    FalSeedance2p0MiniReferenceToVideoRequest,
    FalSeedance2p0MiniReferenceToVideoResponse
  >(
    "POST",
    "/bytedance/seedance-2.0/mini/reference-to-video",
    FalSeedance2p0MiniReferenceToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/bytedance/seedance-2.0/mini/text-to-video
  // Docs: https://fal.ai/models/bytedance/seedance-2.0/mini/text-to-video/api
  const bytedanceSeedance2p0MiniTextToVideo = jsonBody<
    FalSeedance2p0MiniTextToVideoRequest,
    FalSeedance2p0MiniTextToVideoResponse
  >(
    "POST",
    "/bytedance/seedance-2.0/mini/text-to-video",
    FalSeedance2p0MiniTextToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/bytedance/seedance-2.0/fast/text-to-video
  // Docs: https://docs.fal.ai
  const bytedanceSeedance2p0FastTextToVideo = jsonBody<
    FalSeedance2p0FastTextToVideoRequest,
    FalSeedance2p0FastTextToVideoResponse
  >(
    "POST",
    "/bytedance/seedance-2.0/fast/text-to-video",
    FalSeedance2p0FastTextToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/bytedance/seedance-2.0/reference-to-video
  // Docs: https://docs.fal.ai
  const bytedanceSeedance2p0ReferenceToVideo = jsonBody<
    FalSeedance2p0ReferenceToVideoRequest,
    FalSeedance2p0ReferenceToVideoResponse
  >(
    "POST",
    "/bytedance/seedance-2.0/reference-to-video",
    FalSeedance2p0ReferenceToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/bytedance/seedance-2.0/fast/reference-to-video
  // Docs: https://docs.fal.ai
  const bytedanceSeedance2p0FastReferenceToVideo = jsonBody<
    FalSeedance2p0FastReferenceToVideoRequest,
    FalSeedance2p0FastReferenceToVideoResponse
  >(
    "POST",
    "/bytedance/seedance-2.0/fast/reference-to-video",
    FalSeedance2p0FastReferenceToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/bytedance/seedance-2.5/text-to-video
  // Docs: https://fal.ai/models/bytedance/seedance-2.5/text-to-video/api
  const bytedanceSeedance2p5TextToVideo = jsonBody<
    FalSeedance2p5TextToVideoRequest,
    FalSeedance2p5TextToVideoResponse
  >(
    "POST",
    "/bytedance/seedance-2.5/text-to-video",
    FalSeedance2p5TextToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/bytedance/seedance-2.5/image-to-video
  // Docs: https://fal.ai/models/bytedance/seedance-2.5/image-to-video/api
  const bytedanceSeedance2p5ImageToVideo = jsonBody<
    FalSeedance2p5ImageToVideoRequest,
    FalSeedance2p5ImageToVideoResponse
  >(
    "POST",
    "/bytedance/seedance-2.5/image-to-video",
    FalSeedance2p5ImageToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/bytedance/seedance-2.5/reference-to-video
  // Docs: https://fal.ai/models/bytedance/seedance-2.5/reference-to-video/api
  const bytedanceSeedance2p5ReferenceToVideo = jsonBody<
    FalSeedance2p5ReferenceToVideoRequest,
    FalSeedance2p5ReferenceToVideoResponse
  >(
    "POST",
    "/bytedance/seedance-2.5/reference-to-video",
    FalSeedance2p5ReferenceToVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/lightricks/ltx-2.5/image-to-video/pro
  // Docs: https://fal.ai/models/lightricks/ltx-2.5/image-to-video/pro/api
  const lightricksLtx2p5ImageToVideoPro = jsonBody<
    FalLtx2p5ImageToVideoProRequest,
    FalLtx2p5ImageToVideoProResponse
  >(
    "POST",
    "/lightricks/ltx-2.5/image-to-video/pro",
    FalLtx2p5ImageToVideoProRequestSchema,
    { base: runBaseURL }
  );
  // POST https://fal.run/lightricks/ltx-2.5/image-to-video/fast
  // Docs: https://fal.ai/models/lightricks/ltx-2.5/image-to-video/fast/api
  const lightricksLtx2p5ImageToVideoFast = jsonBody<
    FalLtx2p5ImageToVideoFastRequest,
    FalLtx2p5ImageToVideoFastResponse
  >(
    "POST",
    "/lightricks/ltx-2.5/image-to-video/fast",
    FalLtx2p5ImageToVideoFastRequestSchema,
    { base: runBaseURL }
  );
  // POST https://fal.run/minimax/h3/text-to-video
  // Docs: https://fal.ai/models/minimax/h3/text-to-video/api
  const minimaxH3TextToVideo = jsonBody<
    FalMinimaxH3TextToVideoRequest,
    FalMinimaxH3TextToVideoResponse
  >("POST", "/minimax/h3/text-to-video", FalMinimaxH3TextToVideoRequestSchema, {
    base: runBaseURL,
  });
  // POST https://fal.run/minimax/h3/text-to-video/lora
  // Docs: https://fal.ai/models/minimax/h3/text-to-video/lora/api
  const minimaxH3TextToVideoLora = jsonBody<
    FalMinimaxH3TextToVideoLoraRequest,
    FalMinimaxH3TextToVideoResponse
  >(
    "POST",
    "/minimax/h3/text-to-video/lora",
    FalMinimaxH3TextToVideoLoraRequestSchema,
    { base: runBaseURL }
  );
  // POST https://fal.run/minimax/h3/image-to-video
  // Docs: https://fal.ai/models/minimax/h3/image-to-video/api
  const minimaxH3ImageToVideo = jsonBody<
    FalMinimaxH3ImageToVideoRequest,
    FalMinimaxH3ImageToVideoResponse
  >(
    "POST",
    "/minimax/h3/image-to-video",
    FalMinimaxH3ImageToVideoRequestSchema,
    { base: runBaseURL }
  );
  // POST https://fal.run/minimax/h3/image-to-video/lora
  // Docs: https://fal.ai/models/minimax/h3/image-to-video/lora/api
  const minimaxH3ImageToVideoLora = jsonBody<
    FalMinimaxH3ImageToVideoLoraRequest,
    FalMinimaxH3ImageToVideoResponse
  >(
    "POST",
    "/minimax/h3/image-to-video/lora",
    FalMinimaxH3ImageToVideoLoraRequestSchema,
    { base: runBaseURL }
  );
  // POST https://fal.run/minimax/h3/reference-to-video/lora
  // Docs: https://fal.ai/models/minimax/h3/reference-to-video/lora/api
  const minimaxH3ReferenceToVideoLora = jsonBody<
    FalMinimaxH3ReferenceToVideoLoraRequest,
    FalMinimaxH3ReferenceToVideoResponse
  >(
    "POST",
    "/minimax/h3/reference-to-video/lora",
    FalMinimaxH3ReferenceToVideoLoraRequestSchema,
    { base: runBaseURL }
  );
  // POST https://fal.run/minimax/h3/t2v/trainer
  // Docs: https://fal.ai/models/minimax/h3/t2v/trainer/api
  const minimaxH3T2vTrainer = jsonBody<
    FalMinimaxH3T2vTrainerRequest,
    FalMinimaxH3T2vTrainerResponse
  >("POST", "/minimax/h3/t2v/trainer", FalMinimaxH3T2vTrainerRequestSchema, {
    base: runBaseURL,
  });
  // POST https://fal.run/minimax/h3/i2v/trainer
  // Docs: https://fal.ai/models/minimax/h3/i2v/trainer/api
  const minimaxH3I2vTrainer = jsonBody<
    FalMinimaxH3I2vTrainerRequest,
    FalMinimaxH3I2vTrainerResponse
  >("POST", "/minimax/h3/i2v/trainer", FalMinimaxH3I2vTrainerRequestSchema, {
    base: runBaseURL,
  });
  // POST https://fal.run/minimax/h3/flf2v/trainer
  // Docs: https://fal.ai/models/minimax/h3/flf2v/trainer/api
  const minimaxH3Flf2vTrainer = jsonBody<
    FalMinimaxH3Flf2vTrainerRequest,
    FalMinimaxH3Flf2vTrainerResponse
  >(
    "POST",
    "/minimax/h3/flf2v/trainer",
    FalMinimaxH3Flf2vTrainerRequestSchema,
    {
      base: runBaseURL,
    }
  );
  // POST https://fal.run/minimax/h3/ref2va/trainer
  // Docs: https://fal.ai/models/minimax/h3/ref2va/trainer/api
  const minimaxH3Ref2vaTrainer = jsonBody<
    FalMinimaxH3Ref2vaTrainerRequest,
    FalMinimaxH3Ref2vaTrainerResponse
  >(
    "POST",
    "/minimax/h3/ref2va/trainer",
    FalMinimaxH3Ref2vaTrainerRequestSchema,
    {
      base: runBaseURL,
    }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/nano-banana-pro/edit
  // Docs: https://docs.fal.ai
  const nanoBananaProEdit = jsonBody<
    FalNanoBananaProEditRequest,
    FalNanoBananaProEditResponse
  >("POST", "/fal-ai/nano-banana-pro/edit", FalNanoBananaProEditRequestSchema, {
    base: runBaseURL,
    defaults: { safety_tolerance: "6" },
  });

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/nano-banana-pro
  // Docs: https://docs.fal.ai
  const nanoBananaProTextToImage = jsonBody<
    FalNanoBananaProTextToImageRequest,
    FalNanoBananaProTextToImageResponse
  >(
    "POST",
    "/fal-ai/nano-banana-pro",
    FalNanoBananaProTextToImageRequestSchema,
    { base: runBaseURL, defaults: { safety_tolerance: "6" } }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/nano-banana
  // Docs: https://docs.fal.ai
  const nanoBananaTextToImage = jsonBody<
    FalNanoBananaTextToImageRequest,
    FalNanoBananaTextToImageResponse
  >("POST", "/fal-ai/nano-banana", FalNanoBananaTextToImageRequestSchema, {
    base: runBaseURL,
  });

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/nano-banana/edit
  // Docs: https://docs.fal.ai
  const nanoBananaEdit = jsonBody<
    FalNanoBananaEditRequest,
    FalNanoBananaEditResponse
  >("POST", "/fal-ai/nano-banana/edit", FalNanoBananaEditRequestSchema, {
    base: runBaseURL,
  });

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/nano-banana-2
  // Docs: https://docs.fal.ai
  const nanoBanana2TextToImage = jsonBody<
    FalNanoBanana2TextToImageRequest,
    FalNanoBanana2TextToImageResponse
  >("POST", "/fal-ai/nano-banana-2", FalNanoBanana2TextToImageRequestSchema, {
    base: runBaseURL,
  });

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/nano-banana-2/edit
  // Docs: https://docs.fal.ai
  const nanoBanana2Edit = jsonBody<
    FalNanoBanana2EditRequest,
    FalNanoBanana2EditResponse
  >("POST", "/fal-ai/nano-banana-2/edit", FalNanoBanana2EditRequestSchema, {
    base: runBaseURL,
  });

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/google/nano-banana-2-lite
  // Docs: https://fal.ai/models/google/nano-banana-2-lite/api
  const nanoBanana2LiteTextToImage = jsonBody<
    FalNanoBanana2LiteTextToImageRequest,
    FalNanoBanana2LiteTextToImageResponse
  >(
    "POST",
    "/google/nano-banana-2-lite",
    FalNanoBanana2LiteTextToImageRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/google/nano-banana-lite/edit
  // Docs: https://fal.ai/models/google/nano-banana-lite/edit/api
  const nanoBanana2LiteEdit = jsonBody<
    FalNanoBanana2LiteEditRequest,
    FalNanoBanana2LiteEditResponse
  >(
    "POST",
    "/google/nano-banana-lite/edit",
    FalNanoBanana2LiteEditRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/google/virtual-try-on
  // Docs: https://fal.ai/models/google/virtual-try-on/api
  const virtualTryOn = jsonBody<
    FalVirtualTryOnRequest,
    FalVirtualTryOnResponse
  >("POST", "/google/virtual-try-on", FalVirtualTryOnRequestSchema, {
    base: runBaseURL,
  });

  // POST https://fal.run/topaz/upscale/image/precision
  // Docs: https://fal.ai/models/topaz/upscale/image/precision/api
  const topazUpscaleImagePrecision = jsonBody<
    FalTopazUpscaleImagePrecisionRequest,
    FalTopazUpscaleImagePrecisionResponse
  >(
    "POST",
    "/topaz/upscale/image/precision",
    FalTopazUpscaleImagePrecisionRequestSchema,
    { base: runBaseURL }
  );
  // POST https://fal.run/topaz/upscale/video/precision
  // Docs: https://fal.ai/models/topaz/upscale/video/precision/api
  const topazUpscaleVideoPrecision = jsonBody<
    FalTopazUpscaleVideoPrecisionRequest,
    FalTopazUpscaleVideoPrecisionResponse
  >(
    "POST",
    "/topaz/upscale/video/precision",
    FalTopazUpscaleVideoPrecisionRequestSchema,
    { base: runBaseURL }
  );
  // POST https://fal.run/meshy/v7/image-to-3d
  // Docs: https://fal.ai/models/meshy/v7/image-to-3d/api
  const meshyV7ImageTo3d = jsonBody<
    FalMeshyV7ImageTo3dRequest,
    FalMeshyV7ImageTo3dResponse
  >("POST", "/meshy/v7/image-to-3d", FalMeshyV7ImageTo3dRequestSchema, {
    base: runBaseURL,
  });
  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/google/gemini-omni-flash/edit
  // Docs: https://fal.ai/models/google/gemini-omni-flash/edit/api
  const geminiOmniFlashEdit = jsonBody<
    FalGeminiOmniFlashEditRequest,
    FalGeminiOmniFlashEditResponse
  >(
    "POST",
    "/google/gemini-omni-flash/edit",
    FalGeminiOmniFlashEditRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/google/gemini-omni-flash/image-to-video
  // Docs: https://fal.ai/models/google/gemini-omni-flash/image-to-video/api
  const geminiOmniFlashImageToVideo = jsonBody<
    FalGeminiOmniFlashImageToVideoRequest,
    FalGeminiOmniFlashImageToVideoResponse
  >(
    "POST",
    "/google/gemini-omni-flash/image-to-video",
    FalGeminiOmniFlashImageToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/google/gemini-omni-flash/reference-to-video
  // Docs: https://fal.ai/models/google/gemini-omni-flash/reference-to-video/api
  const geminiOmniFlashReferenceToVideo = jsonBody<
    FalGeminiOmniFlashReferenceToVideoRequest,
    FalGeminiOmniFlashReferenceToVideoResponse
  >(
    "POST",
    "/google/gemini-omni-flash/reference-to-video",
    FalGeminiOmniFlashReferenceToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/google/gemini-omni-flash/v1.1/edit
  // Docs: https://fal.ai/models/google/gemini-omni-flash/v1.1/edit/api
  const geminiOmniFlashV1p1Edit = jsonBody<
    FalGeminiOmniFlashV1p1EditRequest,
    FalGeminiOmniFlashV1p1EditResponse
  >(
    "POST",
    "/google/gemini-omni-flash/v1.1/edit",
    FalGeminiOmniFlashV1p1EditRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/google/gemini-omni-flash/v1.1/reference-to-video
  // Docs: https://fal.ai/models/google/gemini-omni-flash/v1.1/reference-to-video/api
  const geminiOmniFlashV1p1ReferenceToVideo = jsonBody<
    FalGeminiOmniFlashV1p1ReferenceToVideoRequest,
    FalGeminiOmniFlashV1p1ReferenceToVideoResponse
  >(
    "POST",
    "/google/gemini-omni-flash/v1.1/reference-to-video",
    FalGeminiOmniFlashV1p1ReferenceToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/google/gemini-omni-flash/v1.1/image-to-video
  // Docs: https://fal.ai/models/google/gemini-omni-flash/v1.1/image-to-video/api
  const geminiOmniFlashV1p1ImageToVideo = jsonBody<
    FalGeminiOmniFlashV1p1ImageToVideoRequest,
    FalGeminiOmniFlashV1p1ImageToVideoResponse
  >(
    "POST",
    "/google/gemini-omni-flash/v1.1/image-to-video",
    FalGeminiOmniFlashV1p1ImageToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/google/gemini-omni-flash/v1.1/text-to-video
  // Docs: https://fal.ai/models/google/gemini-omni-flash/v1.1/text-to-video/api
  const geminiOmniFlashV1p1TextToVideo = jsonBody<
    FalGeminiOmniFlashV1p1TextToVideoRequest,
    FalGeminiOmniFlashV1p1TextToVideoResponse
  >(
    "POST",
    "/google/gemini-omni-flash/v1.1/text-to-video",
    FalGeminiOmniFlashV1p1TextToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/google/gemini-omni-flash/v1.2/edit
  // Docs: https://fal.ai/models/google/gemini-omni-flash/v1.2/edit/api
  const geminiOmniFlashV1p2Edit = jsonBody<
    FalGeminiOmniFlashV1p2EditRequest,
    FalGeminiOmniFlashV1p2EditResponse
  >(
    "POST",
    "/google/gemini-omni-flash/v1.2/edit",
    FalGeminiOmniFlashV1p2EditRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/google/gemini-omni-flash/v1.2/reference-to-video
  // Docs: https://fal.ai/models/google/gemini-omni-flash/v1.2/reference-to-video/api
  const geminiOmniFlashV1p2ReferenceToVideo = jsonBody<
    FalGeminiOmniFlashV1p2ReferenceToVideoRequest,
    FalGeminiOmniFlashV1p2ReferenceToVideoResponse
  >(
    "POST",
    "/google/gemini-omni-flash/v1.2/reference-to-video",
    FalGeminiOmniFlashV1p2ReferenceToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/google/gemini-omni-flash/v1.2/text-to-video
  // Docs: https://fal.ai/models/google/gemini-omni-flash/v1.2/text-to-video/api
  const geminiOmniFlashV1p2TextToVideo = jsonBody<
    FalGeminiOmniFlashV1p2TextToVideoRequest,
    FalGeminiOmniFlashV1p2TextToVideoResponse
  >(
    "POST",
    "/google/gemini-omni-flash/v1.2/text-to-video",
    FalGeminiOmniFlashV1p2TextToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/google/gemini-omni-flash/v1.2/image-to-video
  // Docs: https://fal.ai/models/google/gemini-omni-flash/v1.2/image-to-video/api
  const geminiOmniFlashV1p2ImageToVideo = jsonBody<
    FalGeminiOmniFlashV1p2ImageToVideoRequest,
    FalGeminiOmniFlashV1p2ImageToVideoResponse
  >(
    "POST",
    "/google/gemini-omni-flash/v1.2/image-to-video",
    FalGeminiOmniFlashV1p2ImageToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/google/gemini-omni-flash/v1.2/extend
  // Docs: https://fal.ai/models/google/gemini-omni-flash/v1.2/extend/api
  const geminiOmniFlashV1p2Extend = jsonBody<
    FalGeminiOmniFlashV1p2ExtendRequest,
    FalGeminiOmniFlashV1p2ExtendResponse
  >(
    "POST",
    "/google/gemini-omni-flash/v1.2/extend",
    FalGeminiOmniFlashV1p2ExtendRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/google/gemini-omni-flash/v1.2/upscale
  // Docs: https://fal.ai/models/google/gemini-omni-flash/v1.2/upscale/api
  const geminiOmniFlashV1p2Upscale = jsonBody<
    FalGeminiOmniFlashV1p2UpscaleRequest,
    FalGeminiOmniFlashV1p2UpscaleResponse
  >(
    "POST",
    "/google/gemini-omni-flash/v1.2/upscale",
    FalGeminiOmniFlashV1p2UpscaleRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/google/gemini-omni-flash
  // Docs: https://fal.ai/models/google/gemini-omni-flash/api
  const geminiOmniFlash = Object.assign(
    jsonBody<FalGeminiOmniFlashRequest, FalGeminiOmniFlashResponse>(
      "POST",
      "/google/gemini-omni-flash",
      FalGeminiOmniFlashRequestSchema,
      { base: runBaseURL }
    ),
    {
      v1p1: {
        // POST https://fal.run/google/gemini-omni-flash/v1.1/text-to-video
        // Docs: https://fal.ai/models/google/gemini-omni-flash/v1.1/text-to-video/api
        textToVideo: geminiOmniFlashV1p1TextToVideo,
        // POST https://fal.run/google/gemini-omni-flash/v1.1/image-to-video
        // Docs: https://fal.ai/models/google/gemini-omni-flash/v1.1/image-to-video/api
        imageToVideo: geminiOmniFlashV1p1ImageToVideo,
        // POST https://fal.run/google/gemini-omni-flash/v1.1/reference-to-video
        // Docs: https://fal.ai/models/google/gemini-omni-flash/v1.1/reference-to-video/api
        referenceToVideo: geminiOmniFlashV1p1ReferenceToVideo,
        // POST https://fal.run/google/gemini-omni-flash/v1.1/edit
        // Docs: https://fal.ai/models/google/gemini-omni-flash/v1.1/edit/api
        edit: geminiOmniFlashV1p1Edit,
      },
      v1p2: {
        // POST https://fal.run/google/gemini-omni-flash/v1.2/edit
        // Docs: https://fal.ai/models/google/gemini-omni-flash/v1.2/edit/api
        edit: geminiOmniFlashV1p2Edit,
        // POST https://fal.run/google/gemini-omni-flash/v1.2/reference-to-video
        // Docs: https://fal.ai/models/google/gemini-omni-flash/v1.2/reference-to-video/api
        referenceToVideo: geminiOmniFlashV1p2ReferenceToVideo,
        // POST https://fal.run/google/gemini-omni-flash/v1.2/text-to-video
        // Docs: https://fal.ai/models/google/gemini-omni-flash/v1.2/text-to-video/api
        textToVideo: geminiOmniFlashV1p2TextToVideo,
        // POST https://fal.run/google/gemini-omni-flash/v1.2/image-to-video
        // Docs: https://fal.ai/models/google/gemini-omni-flash/v1.2/image-to-video/api
        imageToVideo: geminiOmniFlashV1p2ImageToVideo,
        // POST https://fal.run/google/gemini-omni-flash/v1.2/extend
        // Docs: https://fal.ai/models/google/gemini-omni-flash/v1.2/extend/api
        extend: geminiOmniFlashV1p2Extend,
        // POST https://fal.run/google/gemini-omni-flash/v1.2/upscale
        // Docs: https://fal.ai/models/google/gemini-omni-flash/v1.2/upscale/api
        upscale: geminiOmniFlashV1p2Upscale,
      },
      edit: geminiOmniFlashEdit,
      imageToVideo: geminiOmniFlashImageToVideo,
      referenceToVideo: geminiOmniFlashReferenceToVideo,
    }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/bytedance/seedream/v5/lite/edit
  // Docs: https://docs.fal.ai
  const seedreamV5LiteEdit = jsonBody<
    FalSeedreamV5LiteEditRequest,
    FalSeedreamV5LiteEditResponse
  >(
    "POST",
    "/fal-ai/bytedance/seedream/v5/lite/edit",
    FalSeedreamV5LiteEditRequestSchema,
    { base: runBaseURL, defaults: { enable_safety_checker: false } }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/bytedance/seedream/v5/lite/text-to-image
  // Docs: https://docs.fal.ai
  const seedreamV5LiteTextToImage = jsonBody<
    FalSeedreamV5LiteTextToImageRequest,
    FalSeedreamV5LiteTextToImageResponse
  >(
    "POST",
    "/fal-ai/bytedance/seedream/v5/lite/text-to-image",
    FalSeedreamV5LiteTextToImageRequestSchema,
    { base: runBaseURL, defaults: { enable_safety_checker: false } }
  );

  // POST https://fal.run/bytedance/seedream/v5/pro/layerize
  // Docs: https://fal.ai/models/bytedance/seedream/v5/pro/layerize/api
  const seedreamV5ProLayerize = jsonBody<
    FalSeedreamV5ProLayerizeRequest,
    FalSeedreamV5ProLayerizeResponse
  >(
    "POST",
    "/bytedance/seedream/v5/pro/layerize",
    FalSeedreamV5ProLayerizeRequestSchema,
    { base: runBaseURL }
  );
  // POST https://fal.run/bytedance/seedream/v5/pro/text-to-image
  // Docs: https://fal.ai/models/bytedance/seedream/v5/pro/text-to-image/api
  const seedreamV5ProTextToImage = jsonBody<
    FalSeedreamV5ProTextToImageRequest,
    FalSeedreamV5ProTextToImageResponse
  >(
    "POST",
    "/bytedance/seedream/v5/pro/text-to-image",
    FalSeedreamV5ProTextToImageRequestSchema,
    { base: runBaseURL }
  );
  // POST https://fal.run/bytedance/seedream/v5/pro/edit
  // Docs: https://fal.ai/models/bytedance/seedream/v5/pro/edit/api
  const seedreamV5ProEdit = jsonBody<
    FalSeedreamV5ProEditRequest,
    FalSeedreamV5ProEditResponse
  >(
    "POST",
    "/bytedance/seedream/v5/pro/edit",
    FalSeedreamV5ProEditRequestSchema,
    { base: runBaseURL }
  );
  // POST https://fal.run/bytedance/seedream/v5.5/edit
  // Docs: https://fal.ai/models/bytedance/seedream/v5.5/edit/api
  const seedreamV55Edit = jsonBody<
    FalSeedreamV55EditRequest,
    FalSeedreamV55EditResponse
  >("POST", "/bytedance/seedream/v5.5/edit", FalSeedreamV55EditRequestSchema, {
    base: runBaseURL,
  });
  // POST https://fal.run/bytedance/seedream/v5.5/layerize
  // Docs: https://fal.ai/models/bytedance/seedream/v5.5/layerize/api
  const seedreamV55Layerize = jsonBody<
    FalSeedreamV55LayerizeRequest,
    FalSeedreamV55LayerizeResponse
  >(
    "POST",
    "/bytedance/seedream/v5.5/layerize",
    FalSeedreamV55LayerizeRequestSchema,
    {
      base: runBaseURL,
    }
  );
  // POST https://fal.run/bytedance/seedream/v5.5/text-to-image
  // Docs: https://fal.ai/models/bytedance/seedream/v5.5/text-to-image/api
  const seedreamV55TextToImage = jsonBody<
    FalSeedreamV55TextToImageRequest,
    FalSeedreamV55TextToImageResponse
  >(
    "POST",
    "/bytedance/seedream/v5.5/text-to-image",
    FalSeedreamV55TextToImageRequestSchema,
    {
      base: runBaseURL,
    }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/bytedance/seed-speech/tts/v2
  // Docs: https://fal.ai/models/fal-ai/bytedance/seed-speech/tts/v2/api
  const seedSpeechTtsV2 = jsonBody<
    FalSeedSpeechTtsV2Request,
    FalSeedSpeechTtsV2Response
  >(
    "POST",
    "/fal-ai/bytedance/seed-speech/tts/v2",
    FalSeedSpeechTtsV2RequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/minimax/music-3
  // Docs: https://fal.ai/models/minimax/music-3/api
  const minimaxMusic3 = jsonBody<
    FalMinimaxMusic3Request,
    FalMinimaxMusic3Response
  >("POST", "/minimax/music-3", FalMinimaxMusic3RequestSchema, {
    base: runBaseURL,
  });

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/elevenlabs/speech-to-text/scribe-v2
  // Docs: https://docs.fal.ai
  const elevenlabsSpeechToTextScribeV2 = jsonBody<
    FalElevenlabsSpeechToTextScribeV2Request,
    FalElevenlabsSpeechToTextScribeV2Response
  >(
    "POST",
    "/fal-ai/elevenlabs/speech-to-text/scribe-v2",
    FalElevenlabsSpeechToTextScribeV2RequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/wan/v2.7/text-to-image
  // Docs: https://docs.fal.ai
  const wanV2p7TextToImage = jsonBody<
    FalWanV2p7TextToImageRequest,
    FalWanV2p7TextToImageResponse
  >(
    "POST",
    "/fal-ai/wan/v2.7/text-to-image",
    FalWanV2p7TextToImageRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/wan/v2.7/edit
  // Docs: https://docs.fal.ai
  const wanV2p7Edit = jsonBody<FalWanV2p7EditRequest, FalWanV2p7EditResponse>(
    "POST",
    "/fal-ai/wan/v2.7/edit",
    FalWanV2p7EditRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/wan/v2.7/pro/text-to-image
  // Docs: https://docs.fal.ai
  const wanV2p7ProTextToImage = jsonBody<
    FalWanV2p7TextToImageRequest,
    FalWanV2p7TextToImageResponse
  >(
    "POST",
    "/fal-ai/wan/v2.7/pro/text-to-image",
    FalWanV2p7TextToImageRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/wan/v2.7/pro/edit
  // Docs: https://docs.fal.ai
  const wanV2p7ProEdit = jsonBody<
    FalWanV2p7EditRequest,
    FalWanV2p7EditResponse
  >("POST", "/fal-ai/wan/v2.7/pro/edit", FalWanV2p7EditRequestSchema, {
    base: runBaseURL,
  });

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/wan/v2.7/text-to-video
  // Docs: https://docs.fal.ai
  const wanV2p7TextToVideo = jsonBody<
    FalWanV2p7TextToVideoRequest,
    FalWanV2p7TextToVideoResponse
  >(
    "POST",
    "/fal-ai/wan/v2.7/text-to-video",
    FalWanV2p7TextToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/wan/v2.7/image-to-video
  // Docs: https://docs.fal.ai
  const wanV2p7ImageToVideo = jsonBody<
    FalWanV2p7ImageToVideoRequest,
    FalWanV2p7ImageToVideoResponse
  >(
    "POST",
    "/fal-ai/wan/v2.7/image-to-video",
    FalWanV2p7ImageToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/wan/v2.7/reference-to-video
  // Docs: https://docs.fal.ai
  const wanV2p7ReferenceToVideo = jsonBody<
    FalWanV2p7ReferenceToVideoRequest,
    FalWanV2p7ReferenceToVideoResponse
  >(
    "POST",
    "/fal-ai/wan/v2.7/reference-to-video",
    FalWanV2p7ReferenceToVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/minimax/h3/reference-to-video
  // Docs: https://fal.ai/models/minimax/h3/reference-to-video/api
  const minimaxH3ReferenceToVideo = jsonBody<
    FalMinimaxH3ReferenceToVideoRequest,
    FalMinimaxH3ReferenceToVideoResponse
  >(
    "POST",
    "/minimax/h3/reference-to-video",
    FalMinimaxH3ReferenceToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/wan/v2.7/edit-video
  // Docs: https://docs.fal.ai
  const wanV2p7EditVideo = jsonBody<
    FalWanV2p7EditVideoRequest,
    FalWanV2p7EditVideoResponse
  >("POST", "/fal-ai/wan/v2.7/edit-video", FalWanV2p7EditVideoRequestSchema, {
    base: runBaseURL,
  });

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/xai/grok-imagine-image/edit
  // Docs: https://docs.fal.ai
  const xaiGrokImagineImageEdit = jsonBody<
    FalXaiGrokImagineImageEditRequest,
    FalXaiGrokImagineImageEditResponse
  >(
    "POST",
    "/xai/grok-imagine-image/edit",
    FalXaiGrokImagineImageEditRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/xai/grok-imagine-image/v2.0/text-to-image
  // Docs: https://fal.ai/models/xai/grok-imagine-image/v2.0/text-to-image/api
  const xaiGrokImagineImageV2p0TextToImage = jsonBody<
    FalXaiGrokImagineImageV2p0TextToImageRequest,
    FalXaiGrokImagineImageV2p0TextToImageResponse
  >(
    "POST",
    "/xai/grok-imagine-image/v2.0/text-to-image",
    FalXaiGrokImagineImageV2p0TextToImageRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/xai/grok-imagine-image/v2.0/edit
  // Docs: https://fal.ai/models/xai/grok-imagine-image/v2.0/edit/api
  const xaiGrokImagineImageV2p0Edit = jsonBody<
    FalXaiGrokImagineImageV2p0EditRequest,
    FalXaiGrokImagineImageV2p0EditResponse
  >(
    "POST",
    "/xai/grok-imagine-image/v2.0/edit",
    FalXaiGrokImagineImageV2p0EditRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/hunyuan-image/v3/instruct/edit
  // Docs: https://docs.fal.ai
  const hunyuanImageV3InstructEdit = jsonBody<
    FalHunyuanImageV3InstructEditRequest,
    FalHunyuanImageV3InstructEditResponse
  >(
    "POST",
    "/fal-ai/hunyuan-image/v3/instruct/edit",
    FalHunyuanImageV3InstructEditRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/kling-video/v3/pro/image-to-video
  // Docs: https://docs.fal.ai
  const klingVideoV3ProImageToVideo = jsonBody<
    FalKlingVideoV3ProImageToVideoRequest,
    FalKlingVideoV3ProImageToVideoResponse
  >(
    "POST",
    "/fal-ai/kling-video/v3/pro/image-to-video",
    FalKlingVideoV3ProImageToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/kling-video/v3/pro/text-to-video
  // Docs: https://docs.fal.ai
  const klingVideoV3ProTextToVideo = jsonBody<
    FalKlingVideoV3ProTextToVideoRequest,
    FalKlingVideoV3ProTextToVideoResponse
  >(
    "POST",
    "/fal-ai/kling-video/v3/pro/text-to-video",
    FalKlingVideoV3ProTextToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/kling-video/v3/standard/image-to-video
  // Docs: https://docs.fal.ai
  const klingVideoV3StandardImageToVideo = jsonBody<
    FalKlingVideoV3StandardImageToVideoRequest,
    FalKlingVideoV3StandardImageToVideoResponse
  >(
    "POST",
    "/fal-ai/kling-video/v3/standard/image-to-video",
    FalKlingVideoV3StandardImageToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/kling-video/v3/standard/text-to-video
  // Docs: https://docs.fal.ai
  const klingVideoV3StandardTextToVideo = jsonBody<
    FalKlingVideoV3StandardTextToVideoRequest,
    FalKlingVideoV3StandardTextToVideoResponse
  >(
    "POST",
    "/fal-ai/kling-video/v3/standard/text-to-video",
    FalKlingVideoV3StandardTextToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/kling-video/o3/4k/image-to-video
  // Docs: https://docs.fal.ai
  const klingVideoO3p4kImageToVideo = jsonBody<
    FalKlingVideoO3p4kImageToVideoRequest,
    FalKlingVideoO3p4kImageToVideoResponse
  >(
    "POST",
    "/fal-ai/kling-video/o3/4k/image-to-video",
    FalKlingVideoO3p4kImageToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/kling-video/o3/4k/reference-to-video
  // Docs: https://docs.fal.ai
  const klingVideoO3p4kReferenceToVideo = jsonBody<
    FalKlingVideoO3p4kReferenceToVideoRequest,
    FalKlingVideoO3p4kReferenceToVideoResponse
  >(
    "POST",
    "/fal-ai/kling-video/o3/4k/reference-to-video",
    FalKlingVideoO3p4kReferenceToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/kling-video/o3/4k/text-to-video
  // Docs: https://docs.fal.ai
  const klingVideoO3p4kTextToVideo = jsonBody<
    FalKlingVideoO3p4kTextToVideoRequest,
    FalKlingVideoO3p4kTextToVideoResponse
  >(
    "POST",
    "/fal-ai/kling-video/o3/4k/text-to-video",
    FalKlingVideoO3p4kTextToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/veo3.1
  // Docs: https://docs.fal.ai
  const veo3p1TextToVideo = jsonBody<
    FalVeo3p1TextToVideoRequest,
    FalVeo3p1TextToVideoResponse
  >("POST", "/fal-ai/veo3.1", FalVeo3p1TextToVideoRequestSchema, {
    base: runBaseURL,
  });

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/veo3.1/image-to-video
  // Docs: https://docs.fal.ai
  const veo3p1ImageToVideo = jsonBody<
    FalVeo3p1ImageToVideoRequest,
    FalVeo3p1ImageToVideoResponse
  >(
    "POST",
    "/fal-ai/veo3.1/image-to-video",
    FalVeo3p1ImageToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/xai/grok-imagine-video/image-to-video
  // Docs: https://docs.fal.ai
  const xaiGrokImagineVideoImageToVideo = jsonBody<
    FalXaiGrokImagineVideoImageToVideoRequest,
    FalXaiGrokImagineVideoImageToVideoResponse
  >(
    "POST",
    "/xai/grok-imagine-video/image-to-video",
    FalXaiGrokImagineVideoImageToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/xai/grok-imagine-video/reference-to-video
  // Docs: https://docs.fal.ai
  const xaiGrokImagineVideoReferenceToVideo = jsonBody<
    FalXaiGrokImagineVideoReferenceToVideoRequest,
    FalXaiGrokImagineVideoReferenceToVideoResponse
  >(
    "POST",
    "/xai/grok-imagine-video/reference-to-video",
    FalXaiGrokImagineVideoReferenceToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/xai/grok-imagine-video/v1.5/reference-to-video
  // Docs: https://fal.ai/models/xai/grok-imagine-video/v1.5/reference-to-video/api
  const xaiGrokImagineVideoV1p5ReferenceToVideo = jsonBody<
    FalXaiGrokImagineVideoV1p5ReferenceToVideoRequest,
    FalXaiGrokImagineVideoV1p5ReferenceToVideoResponse
  >(
    "POST",
    "/xai/grok-imagine-video/v1.5/reference-to-video",
    FalXaiGrokImagineVideoV1p5ReferenceToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/xai/grok-imagine-video/extend-video
  // Docs: https://docs.fal.ai
  const xaiGrokImagineVideoExtendVideo = jsonBody<
    FalXaiGrokImagineVideoExtendVideoRequest,
    FalXaiGrokImagineVideoExtendVideoResponse
  >(
    "POST",
    "/xai/grok-imagine-video/extend-video",
    FalXaiGrokImagineVideoExtendVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/xai/grok-imagine-video/edit-video
  // Docs: https://docs.fal.ai
  const xaiGrokImagineVideoEditVideo = jsonBody<
    FalXaiGrokImagineVideoEditVideoRequest,
    FalXaiGrokImagineVideoEditVideoResponse
  >(
    "POST",
    "/xai/grok-imagine-video/edit-video",
    FalXaiGrokImagineVideoEditVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/xai/grok-imagine-image
  // Docs: https://fal.ai/models/xai/grok-imagine-image/api
  const xaiGrokImagineImage = Object.assign(
    jsonBody<FalXaiGrokImagineImageRequest, FalXaiGrokImagineImageResponse>(
      "POST",
      "/xai/grok-imagine-image",
      FalXaiGrokImagineImageRequestSchema,
      { base: runBaseURL }
    ),
    {
      edit: xaiGrokImagineImageEdit,
      v2p0: {
        textToImage: xaiGrokImagineImageV2p0TextToImage,
        edit: xaiGrokImagineImageV2p0Edit,
      },
    }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/qwen-image-edit
  // Docs: https://docs.fal.ai
  const qwenImageEdit = jsonBody<
    FalQwenImageEditRequest,
    FalQwenImageEditResponse
  >("POST", "/fal-ai/qwen-image-edit", FalQwenImageEditRequestSchema, {
    base: runBaseURL,
  });

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/gpt-image-1.5/edit
  // Docs: https://fal.ai/models/fal-ai/gpt-image-1.5/edit/api
  const gptImage1p5Edit = jsonBody<
    FalGptImage1p5EditRequest,
    FalGptImage1p5EditResponse
  >("POST", "/fal-ai/gpt-image-1.5/edit", FalGptImage1p5EditRequestSchema, {
    base: runBaseURL,
  });

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/gpt-image-1.5
  // Docs: https://fal.ai/models/fal-ai/gpt-image-1.5/api
  const gptImage1p5 = Object.assign(
    jsonBody<FalGptImage1p5Request, FalGptImage1p5Response>(
      "POST",
      "/fal-ai/gpt-image-1.5",
      FalGptImage1p5RequestSchema,
      { base: runBaseURL }
    ),
    {
      edit: gptImage1p5Edit,
    }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/qwen-image
  // Docs: https://fal.ai/models/fal-ai/qwen-image/api
  const qwenImage = Object.assign(
    jsonBody<FalQwenImageRequest, FalQwenImageResponse>(
      "POST",
      "/fal-ai/qwen-image",
      FalQwenImageRequestSchema,
      { base: runBaseURL }
    ),
    {
      edit: qwenImageEdit,
    }
  );

  async function storageInitiateCall(
    path: string,
    params:
      | FalStorageUploadInitiateParams
      | FalStorageUploadInitiateMultipartParams,
    signal?: AbortSignal
  ): Promise<FalStorageUploadInitiateResponse> {
    const {
      file_name,
      content_type,
      storage_type = "fal-cdn-v3",
      lifecycle,
    } = params;
    const url = `${restBaseURL}${path}?storage_type=${encodeURIComponent(storage_type)}`;
    const headers: Record<string, string> = {
      Authorization: `Key ${opts.apiKey}`,
      "Content-Type": "application/json",
    };
    if (lifecycle) {
      headers["X-Fal-Object-Lifecycle"] = JSON.stringify(lifecycle);
    }
    const res = await doFetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify({ file_name, content_type }),
      signal,
    });
    if (!res.ok) {
      throw new FalError(
        `Fal storage error: ${res.status}`,
        res.status,
        "server_error"
      );
    }
    return (await res.json()) as FalStorageUploadInitiateResponse;
  }

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://rest.fal.ai/storage/upload/initiate
  // Docs: https://docs.fal.ai
  const storageUploadInitiate = Object.assign(
    async function initiate(
      params: FalStorageUploadInitiateParams,
      signal?: AbortSignal
    ): Promise<FalStorageUploadInitiateResponse> {
      return storageInitiateCall("/storage/upload/initiate", params, signal);
    },
    {
      schema: FalStorageUploadInitiateRequestSchema,
    }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://rest.fal.ai/storage/upload/initiate-multipart
  // Docs: https://docs.fal.ai
  const storageUploadInitiateMultipart = Object.assign(
    async function initiateMultipart(
      params: FalStorageUploadInitiateMultipartParams,
      signal?: AbortSignal
    ): Promise<FalStorageUploadInitiateResponse> {
      return storageInitiateCall(
        "/storage/upload/initiate-multipart",
        params,
        signal
      );
    },
    {
      schema: FalStorageUploadInitiateMultipartRequestSchema,
    }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://rest.fal.ai/storage/upload/complete-multipart
  // Docs: https://docs.fal.ai
  const storageUploadCompleteMultipart = Object.assign(
    async function completeMultipart(
      params: FalStorageUploadCompleteMultipartParams,
      signal?: AbortSignal
    ): Promise<Response> {
      const upload = new URL(params.upload_url);
      const completeUrl = `${upload.origin}${upload.pathname}/complete${upload.search}`;
      return doFetch(completeUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ parts: params.parts }),
        signal,
      });
    },
    {
      schema: FalStorageUploadCompleteMultipartRequestSchema,
    }
  );

  const storage: FalStorageNamespace = {
    upload: {
      initiate: storageUploadInitiate,
      initiateMultipart: storageUploadInitiateMultipart,
      completeMultipart: storageUploadCompleteMultipart,
    },
  };

  // POST https://fal.run/ideogram/v4.5
  // Docs: https://fal.ai/models/ideogram/v4.5/api
  const ideogramV4p5 = jsonBody<
    FalIdeogramV4p5Request,
    FalIdeogramV4p5Response
  >("POST", "/ideogram/v4.5", FalIdeogramV4p5RequestSchema, {
    base: runBaseURL,
  });

  // POST https://fal.run/minimax/h3-max/insert-video
  // Docs: https://fal.ai/models/minimax/h3-max/insert-video/api
  const minimaxH3MaxInsertVideo = jsonBody<
    FalMinimaxH3MaxInsertVideoRequest,
    FalMinimaxH3MaxInsertVideoResponse
  >(
    "POST",
    "/minimax/h3-max/insert-video",
    FalMinimaxH3MaxInsertVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/elevenlabs/tts/eleven-v4-turbo
  // Docs: https://fal.ai/models/elevenlabs/tts/eleven-v4-turbo/api
  const elevenlabsTtsElevenV4Turbo = jsonBody<
    FalElevenlabsTtsElevenV4TurboRequest,
    FalElevenlabsTtsElevenV4TurboResponse
  >(
    "POST",
    "/elevenlabs/tts/eleven-v4-turbo",
    FalElevenlabsTtsElevenV4TurboRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/elevenlabs/tts/eleven-v4
  // Docs: https://fal.ai/models/elevenlabs/tts/eleven-v4/api
  const elevenlabsTtsElevenV4 = jsonBody<
    FalElevenlabsTtsElevenV4Request,
    FalElevenlabsTtsElevenV4Response
  >(
    "POST",
    "/elevenlabs/tts/eleven-v4",
    FalElevenlabsTtsElevenV4RequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/google/gemini-3.8-flash-tts
  // Docs: https://fal.ai/models/google/gemini-3.8-flash-tts/api
  const googleGemini3p8FlashTts = jsonBody<
    FalGoogleGemini3p8FlashTtsRequest,
    FalGoogleGemini3p8FlashTtsResponse
  >(
    "POST",
    "/google/gemini-3.8-flash-tts",
    FalGoogleGemini3p8FlashTtsRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/google/gemini-3.8-flash-lite-tts
  // Docs: https://fal.ai/models/google/gemini-3.8-flash-lite-tts/api
  const googleGemini3p8FlashLiteTts = jsonBody<
    FalGoogleGemini3p8FlashLiteTtsRequest,
    FalGoogleGemini3p8FlashLiteTtsResponse
  >(
    "POST",
    "/google/gemini-3.8-flash-lite-tts",
    FalGoogleGemini3p8FlashLiteTtsRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/bytedance/seedream/v5/flash/layerize
  // Docs: https://fal.ai/models/bytedance/seedream/v5/flash/layerize/api
  const bytedanceSeedreamV5FlashLayerize = jsonBody<
    FalBytedanceSeedreamV5FlashLayerizeRequest,
    FalBytedanceSeedreamV5FlashLayerizeResponse
  >(
    "POST",
    "/bytedance/seedream/v5/flash/layerize",
    FalBytedanceSeedreamV5FlashLayerizeRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/bytedance/seedream/v5/flash/edit
  // Docs: https://fal.ai/models/bytedance/seedream/v5/flash/edit/api
  const bytedanceSeedreamV5FlashEdit = jsonBody<
    FalBytedanceSeedreamV5FlashEditRequest,
    FalBytedanceSeedreamV5FlashEditResponse
  >(
    "POST",
    "/bytedance/seedream/v5/flash/edit",
    FalBytedanceSeedreamV5FlashEditRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/bytedance/seedream/v5/flash/text-to-image
  // Docs: https://fal.ai/models/bytedance/seedream/v5/flash/text-to-image/api
  const bytedanceSeedreamV5FlashTextToImage = jsonBody<
    FalBytedanceSeedreamV5FlashTextToImageRequest,
    FalBytedanceSeedreamV5FlashTextToImageResponse
  >(
    "POST",
    "/bytedance/seedream/v5/flash/text-to-image",
    FalBytedanceSeedreamV5FlashTextToImageRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/tripo3d/p2/text-to-3d
  // Docs: https://fal.ai/models/tripo3d/p2/text-to-3d/api
  const tripo3dP2TextTo3d = jsonBody<
    FalTripo3dP2TextTo3dRequest,
    FalTripo3dP2TextTo3dResponse
  >("POST", "/tripo3d/p2/text-to-3d", FalTripo3dP2TextTo3dRequestSchema, {
    base: runBaseURL,
  });

  // POST https://fal.run/tripo3d/p2/image-to-3d
  // Docs: https://fal.ai/models/tripo3d/p2/image-to-3d/api
  const tripo3dP2ImageTo3d = jsonBody<
    FalTripo3dP2ImageTo3dRequest,
    FalTripo3dP2ImageTo3dResponse
  >("POST", "/tripo3d/p2/image-to-3d", FalTripo3dP2ImageTo3dRequestSchema, {
    base: runBaseURL,
  });

  // POST https://fal.run/recraft/v4.1/flash/text-to-image
  // Docs: https://fal.ai/models/recraft/v4.1/flash/text-to-image/api
  const recraftV4p1FlashTextToImage = jsonBody<
    FalRecraftV4p1FlashTextToImageRequest,
    FalRecraftV4p1FlashTextToImageResponse
  >(
    "POST",
    "/recraft/v4.1/flash/text-to-image",
    FalRecraftV4p1FlashTextToImageRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/meshy/v7.1/text-to-3d
  // Docs: https://fal.ai/models/meshy/v7.1/text-to-3d/api
  const meshyV7p1TextTo3d = jsonBody<
    FalMeshyV7p1TextTo3dRequest,
    FalMeshyV7p1TextTo3dResponse
  >("POST", "/meshy/v7.1/text-to-3d", FalMeshyV7p1TextTo3dRequestSchema, {
    base: runBaseURL,
  });

  // POST https://fal.run/meshy/v7.1/image-to-3d
  // Docs: https://fal.ai/models/meshy/v7.1/image-to-3d/api
  const meshyV7p1ImageTo3d = jsonBody<
    FalMeshyV7p1ImageTo3dRequest,
    FalMeshyV7p1ImageTo3dResponse
  >("POST", "/meshy/v7.1/image-to-3d", FalMeshyV7p1ImageTo3dRequestSchema, {
    base: runBaseURL,
  });

  // POST https://fal.run/meshy/v7.1/multi-image-to-3d
  // Docs: https://fal.ai/models/meshy/v7.1/multi-image-to-3d/api
  const meshyV7p1MultiImageTo3d = jsonBody<
    FalMeshyV7p1MultiImageTo3dRequest,
    FalMeshyV7p1MultiImageTo3dResponse
  >(
    "POST",
    "/meshy/v7.1/multi-image-to-3d",
    FalMeshyV7p1MultiImageTo3dRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/google/lyria-3.5
  // Docs: https://fal.ai/models/google/lyria-3.5/api
  const googleLyria3p5 = jsonBody<
    FalGoogleLyria3p5Request,
    FalGoogleLyria3p5Response
  >("POST", "/google/lyria-3.5", FalGoogleLyria3p5RequestSchema, {
    base: runBaseURL,
  });

  // POST https://fal.run/bria/fibo-edit-1.5/virtual-try-on
  // Docs: https://fal.ai/models/bria/fibo-edit-1.5/virtual-try-on/api
  const briaFiboEdit1p5VirtualTryOn = jsonBody<
    FalBriaFiboEdit1p5VirtualTryOnRequest,
    FalBriaFiboEdit1p5VirtualTryOnResponse
  >(
    "POST",
    "/bria/fibo-edit-1.5/virtual-try-on",
    FalBriaFiboEdit1p5VirtualTryOnRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/bria/fibo-edit-1.5/product-holding
  // Docs: https://fal.ai/models/bria/fibo-edit-1.5/product-holding/api
  const briaFiboEdit1p5ProductHolding = jsonBody<
    FalBriaFiboEdit1p5ProductHoldingRequest,
    FalBriaFiboEdit1p5ProductHoldingResponse
  >(
    "POST",
    "/bria/fibo-edit-1.5/product-holding",
    FalBriaFiboEdit1p5ProductHoldingRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/minimax/h3-max/extend-video
  // Docs: https://fal.ai/models/minimax/h3-max/extend-video/api
  const minimaxH3MaxExtendVideo = jsonBody<
    FalMinimaxH3MaxExtendVideoRequest,
    FalMinimaxH3MaxExtendVideoResponse
  >(
    "POST",
    "/minimax/h3-max/extend-video",
    FalMinimaxH3MaxExtendVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/minimax/h3-max/image-to-video
  // Docs: https://fal.ai/models/minimax/h3-max/image-to-video/api
  const minimaxH3MaxImageToVideo = jsonBody<
    FalMinimaxH3MaxImageToVideoRequest,
    FalMinimaxH3MaxImageToVideoResponse
  >(
    "POST",
    "/minimax/h3-max/image-to-video",
    FalMinimaxH3MaxImageToVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/minimax/h3-max/text-to-video
  // Docs: https://fal.ai/models/minimax/h3-max/text-to-video/api
  const minimaxH3MaxTextToVideo = jsonBody<
    FalMinimaxH3MaxTextToVideoRequest,
    FalMinimaxH3MaxTextToVideoResponse
  >(
    "POST",
    "/minimax/h3-max/text-to-video",
    FalMinimaxH3MaxTextToVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/minimax/h3-max/camera-controls
  // Docs: https://fal.ai/models/minimax/h3-max/camera-controls/api
  const minimaxH3MaxCameraControls = jsonBody<
    FalMinimaxH3MaxCameraControlsRequest,
    FalMinimaxH3MaxCameraControlsResponse
  >(
    "POST",
    "/minimax/h3-max/camera-controls",
    FalMinimaxH3MaxCameraControlsRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/minimax/h3-max/reference-to-video
  // Docs: https://fal.ai/models/minimax/h3-max/reference-to-video/api
  const minimaxH3MaxReferenceToVideo = jsonBody<
    FalMinimaxH3MaxReferenceToVideoRequest,
    FalMinimaxH3MaxReferenceToVideoResponse
  >(
    "POST",
    "/minimax/h3-max/reference-to-video",
    FalMinimaxH3MaxReferenceToVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/minimax/h3-max/3d-to-video
  // Docs: https://fal.ai/models/minimax/h3-max/3d-to-video/api
  const minimaxH3MaxThreeDToVideo = jsonBody<
    FalMinimaxH3MaxThreeDToVideoRequest,
    FalMinimaxH3MaxThreeDToVideoResponse
  >(
    "POST",
    "/minimax/h3-max/3d-to-video",
    FalMinimaxH3MaxThreeDToVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/minimax/h3-max/lip-sync/image-to-video
  // Docs: https://fal.ai/models/minimax/h3-max/lip-sync/image-to-video/api
  const minimaxH3MaxLipSyncImageToVideo = jsonBody<
    FalMinimaxH3MaxLipSyncImageToVideoRequest,
    FalMinimaxH3MaxLipSyncImageToVideoResponse
  >(
    "POST",
    "/minimax/h3-max/lip-sync/image-to-video",
    FalMinimaxH3MaxLipSyncImageToVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/minimax/h3-max-turbo/image-to-video
  // Docs: https://fal.ai/models/minimax/h3-max-turbo/image-to-video/api
  const minimaxH3MaxTurboImageToVideo = jsonBody<
    FalMinimaxH3MaxTurboImageToVideoRequest,
    FalMinimaxH3MaxTurboImageToVideoResponse
  >(
    "POST",
    "/minimax/h3-max-turbo/image-to-video",
    FalMinimaxH3MaxTurboImageToVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/minimax/h3-max-turbo/text-to-video
  // Docs: https://fal.ai/models/minimax/h3-max-turbo/text-to-video/api
  const minimaxH3MaxTurboTextToVideo = jsonBody<
    FalMinimaxH3MaxTurboTextToVideoRequest,
    FalMinimaxH3MaxTurboTextToVideoResponse
  >(
    "POST",
    "/minimax/h3-max-turbo/text-to-video",
    FalMinimaxH3MaxTurboTextToVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/minimax/h3-max-turbo/reference-to-video
  // Docs: https://fal.ai/models/minimax/h3-max-turbo/reference-to-video/api
  const minimaxH3MaxTurboReferenceToVideo = jsonBody<
    FalMinimaxH3MaxTurboReferenceToVideoRequest,
    FalMinimaxH3MaxTurboReferenceToVideoResponse
  >(
    "POST",
    "/minimax/h3-max-turbo/reference-to-video",
    FalMinimaxH3MaxTurboReferenceToVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/xai/grok-imagine-video/v1.5/text-to-video
  // Docs: https://fal.ai/models/xai/grok-imagine-video/v1.5/text-to-video/api
  const xaiGrokImagineVideoV1p5TextToVideo = jsonBody<
    FalXaiGrokImagineVideoV1p5TextToVideoRequest,
    FalXaiGrokImagineVideoV1p5TextToVideoResponse
  >(
    "POST",
    "/xai/grok-imagine-video/v1.5/text-to-video",
    FalXaiGrokImagineVideoV1p5TextToVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/xai/grok-imagine-video/v1.5/image-to-video
  // Docs: https://fal.ai/models/xai/grok-imagine-video/v1.5/image-to-video/api
  const xaiGrokImagineVideoV1p5ImageToVideo = jsonBody<
    FalXaiGrokImagineVideoV1p5ImageToVideoRequest,
    FalXaiGrokImagineVideoV1p5ImageToVideoResponse
  >(
    "POST",
    "/xai/grok-imagine-video/v1.5/image-to-video",
    FalXaiGrokImagineVideoV1p5ImageToVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/lightricks/ltx-2.5/text-to-video/fast
  // Docs: https://fal.ai/models/lightricks/ltx-2.5/text-to-video/fast/api
  const lightricksLtx2p5TextToVideoFast = jsonBody<
    FalLightricksLtx2p5TextToVideoFastRequest,
    FalLightricksLtx2p5TextToVideoFastResponse
  >(
    "POST",
    "/lightricks/ltx-2.5/text-to-video/fast",
    FalLightricksLtx2p5TextToVideoFastRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/lightricks/ltx-2.5/text-to-video/pro
  // Docs: https://fal.ai/models/lightricks/ltx-2.5/text-to-video/pro/api
  const lightricksLtx2p5TextToVideoPro = jsonBody<
    FalLightricksLtx2p5TextToVideoProRequest,
    FalLightricksLtx2p5TextToVideoProResponse
  >(
    "POST",
    "/lightricks/ltx-2.5/text-to-video/pro",
    FalLightricksLtx2p5TextToVideoProRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/lightricks/ltx-2.5/audio-to-video/pro
  // Docs: https://fal.ai/models/lightricks/ltx-2.5/audio-to-video/pro/api
  const lightricksLtx2p5AudioToVideoPro = jsonBody<
    FalLightricksLtx2p5AudioToVideoProRequest,
    FalLightricksLtx2p5AudioToVideoProResponse
  >(
    "POST",
    "/lightricks/ltx-2.5/audio-to-video/pro",
    FalLightricksLtx2p5AudioToVideoProRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/lightricks/ltx-2.5/audio-to-video/fast
  // Docs: https://fal.ai/models/lightricks/ltx-2.5/audio-to-video/fast/api
  const lightricksLtx2p5AudioToVideoFast = jsonBody<
    FalLightricksLtx2p5AudioToVideoFastRequest,
    FalLightricksLtx2p5AudioToVideoFastResponse
  >(
    "POST",
    "/lightricks/ltx-2.5/audio-to-video/fast",
    FalLightricksLtx2p5AudioToVideoFastRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/kling-video/v3/turbo/standard/text-to-video
  // Docs: https://fal.ai/models/fal-ai/kling-video/v3/turbo/standard/text-to-video/api
  const klingVideoV3TurboStandardTextToVideo = jsonBody<
    FalKlingVideoV3TurboStandardTextToVideoRequest,
    FalKlingVideoV3TurboStandardTextToVideoResponse
  >(
    "POST",
    "/fal-ai/kling-video/v3/turbo/standard/text-to-video",
    FalKlingVideoV3TurboStandardTextToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/kling-video/v3/turbo/standard/image-to-video
  // Docs: https://fal.ai/models/fal-ai/kling-video/v3/turbo/standard/image-to-video/api
  const klingVideoV3TurboStandardImageToVideo = jsonBody<
    FalKlingVideoV3TurboStandardImageToVideoRequest,
    FalKlingVideoV3TurboStandardImageToVideoResponse
  >(
    "POST",
    "/fal-ai/kling-video/v3/turbo/standard/image-to-video",
    FalKlingVideoV3TurboStandardImageToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/kling-video/v3/turbo/pro/text-to-video
  // Docs: https://fal.ai/models/fal-ai/kling-video/v3/turbo/pro/text-to-video/api
  const klingVideoV3TurboProTextToVideo = jsonBody<
    FalKlingVideoV3TurboProTextToVideoRequest,
    FalKlingVideoV3TurboProTextToVideoResponse
  >(
    "POST",
    "/fal-ai/kling-video/v3/turbo/pro/text-to-video",
    FalKlingVideoV3TurboProTextToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/kling-video/v3/turbo/pro/image-to-video
  // Docs: https://fal.ai/models/fal-ai/kling-video/v3/turbo/pro/image-to-video/api
  const klingVideoV3TurboProImageToVideo = jsonBody<
    FalKlingVideoV3TurboProImageToVideoRequest,
    FalKlingVideoV3TurboProImageToVideoResponse
  >(
    "POST",
    "/fal-ai/kling-video/v3/turbo/pro/image-to-video",
    FalKlingVideoV3TurboProImageToVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/alibaba/qwen-audio-3-tts
  // Docs: https://fal.ai/models/alibaba/qwen-audio-3-tts/api
  const alibabaQwenAudio3Tts = jsonBody<
    FalAlibabaQwenAudio3TtsRequest,
    FalAlibabaQwenAudio3TtsResponse
  >("POST", "/alibaba/qwen-audio-3-tts", FalAlibabaQwenAudio3TtsRequestSchema, {
    base: runBaseURL,
  });

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/alibaba/qwen-audio-3.1-tts/plus
  // Docs: https://fal.ai/models/alibaba/qwen-audio-3.1-tts/plus/api
  const alibabaQwenAudio3p1TtsPlus = jsonBody<
    FalAlibabaQwenAudio3p1TtsPlusRequest,
    FalAlibabaQwenAudio3p1TtsPlusResponse
  >(
    "POST",
    "/alibaba/qwen-audio-3.1-tts/plus",
    FalAlibabaQwenAudio3p1TtsPlusRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/fal-ai/elevenlabs/music
  // Docs: https://fal.ai/models/fal-ai/elevenlabs/music/api
  const falAiElevenlabsMusic = jsonBody<
    FalElevenlabsMusicRequest,
    FalElevenlabsMusicResponse
  >("POST", "/fal-ai/elevenlabs/music", FalElevenlabsMusicRequestSchema, {
    base: runBaseURL,
  });

  // POST https://fal.run/fal-ai/lyria3/pro
  // Docs: https://fal.ai/models/fal-ai/lyria3/pro/api
  const falAiLyria3Pro = jsonBody<FalLyria3ProRequest, FalLyria3ProResponse>(
    "POST",
    "/fal-ai/lyria3/pro",
    FalLyria3ProRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/minimax-music/v2.5
  // Docs: https://fal.ai/models/fal-ai/minimax-music/v2.5/api
  const falAiMinimaxMusicV2p5 = jsonBody<
    FalMinimaxMusicV2p5Request,
    FalMinimaxMusicV2p5Response
  >("POST", "/fal-ai/minimax-music/v2.5", FalMinimaxMusicV2p5RequestSchema, {
    base: runBaseURL,
  });

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/alibaba/happy-horse/v1.1/reference-to-video
  // Docs: https://fal.ai/models/alibaba/happy-horse/v1.1/reference-to-video/api
  const alibabaHappyHorseV1p1ReferenceToVideo = jsonBody<
    FalAlibabaHappyHorseV1p1ReferenceToVideoRequest,
    FalAlibabaHappyHorseV1p1ReferenceToVideoResponse
  >(
    "POST",
    "/alibaba/happy-horse/v1.1/reference-to-video",
    FalAlibabaHappyHorseV1p1ReferenceToVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/alibaba/happy-horse/video-edit
  // Docs: https://fal.ai/models/alibaba/happy-horse/video-edit/api
  const alibabaHappyHorseVideoEdit = jsonBody<
    FalAlibabaHappyHorseVideoEditRequest,
    FalAlibabaHappyHorseVideoEditResponse
  >(
    "POST",
    "/alibaba/happy-horse/video-edit",
    FalAlibabaHappyHorseVideoEditRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/alibaba/happy-horse/text-to-video
  // Docs: https://fal.ai/models/alibaba/happy-horse/text-to-video/api
  const alibabaHappyHorseTextToVideo = jsonBody<
    FalAlibabaHappyHorseTextToVideoRequest,
    FalAlibabaHappyHorseTextToVideoResponse
  >(
    "POST",
    "/alibaba/happy-horse/text-to-video",
    FalAlibabaHappyHorseTextToVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/alibaba/happy-horse/image-to-video
  // Docs: https://fal.ai/models/alibaba/happy-horse/image-to-video/api
  const alibabaHappyHorseImageToVideo = jsonBody<
    FalAlibabaHappyHorseImageToVideoRequest,
    FalAlibabaHappyHorseImageToVideoResponse
  >(
    "POST",
    "/alibaba/happy-horse/image-to-video",
    FalAlibabaHappyHorseImageToVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/alibaba/happy-horse/reference-to-video
  // Docs: https://fal.ai/models/alibaba/happy-horse/reference-to-video/api
  const alibabaHappyHorseReferenceToVideo = jsonBody<
    FalAlibabaHappyHorseReferenceToVideoRequest,
    FalAlibabaHappyHorseReferenceToVideoResponse
  >(
    "POST",
    "/alibaba/happy-horse/reference-to-video",
    FalAlibabaHappyHorseReferenceToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/alibaba/happy-horse/v1.1/image-to-video
  // Docs: https://fal.ai/models/alibaba/happy-horse/v1.1/image-to-video/api
  const alibabaHappyHorseV1p1ImageToVideo = jsonBody<
    FalAlibabaHappyHorseV1p1ImageToVideoRequest,
    FalAlibabaHappyHorseV1p1ImageToVideoResponse
  >(
    "POST",
    "/alibaba/happy-horse/v1.1/image-to-video",
    FalAlibabaHappyHorseV1p1ImageToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/alibaba/happy-horse/v1.1/text-to-video
  // Docs: https://fal.ai/models/alibaba/happy-horse/v1.1/text-to-video/api
  const alibabaHappyHorseV1p1TextToVideo = jsonBody<
    FalAlibabaHappyHorseV1p1TextToVideoRequest,
    FalAlibabaHappyHorseV1p1TextToVideoResponse
  >(
    "POST",
    "/alibaba/happy-horse/v1.1/text-to-video",
    FalAlibabaHappyHorseV1p1TextToVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/blackforestlabs/flux-3/edit-video
  // Docs: https://fal.ai/models/blackforestlabs/flux-3/edit-video/api
  const blackforestlabsFlux3EditVideo = jsonBody<
    FalBlackforestlabsFlux3EditVideoRequest,
    FalBlackforestlabsFlux3EditVideoResponse
  >(
    "POST",
    "/blackforestlabs/flux-3/edit-video",
    FalBlackforestlabsFlux3EditVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/bria/fibo-2/edit
  // Docs: https://fal.ai/models/bria/fibo-2/edit/api
  const briaFibo2Edit = jsonBody<
    FalBriaFibo2EditRequest,
    FalBriaFibo2EditResponse
  >("POST", "/bria/fibo-2/edit", FalBriaFibo2EditRequestSchema, {
    base: runBaseURL,
  });

  // POST https://fal.run/bria/fibo-2/generate
  // Docs: https://fal.ai/models/bria/fibo-2/generate/api
  const briaFibo2Generate = jsonBody<
    FalBriaFibo2GenerateRequest,
    FalBriaFibo2GenerateResponse
  >("POST", "/bria/fibo-2/generate", FalBriaFibo2GenerateRequestSchema, {
    base: runBaseURL,
  });

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/bria/fibo-edit-1.5/edit
  // Docs: https://fal.ai/models/bria/fibo-edit-1.5/edit/api
  const briaFiboEdit1p5Edit = jsonBody<
    FalBriaFiboEdit1p5EditRequest,
    FalBriaFiboEdit1p5EditResponse
  >("POST", "/bria/fibo-edit-1.5/edit", FalBriaFiboEdit1p5EditRequestSchema, {
    base: runBaseURL,
  });

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/bria/fibo-gen-1.5/text-to-image
  // Docs: https://fal.ai/models/bria/fibo-gen-1.5/text-to-image/api
  const briaFiboGen1p5TextToImage = jsonBody<
    FalBriaFiboGen1p5TextToImageRequest,
    FalBriaFiboGen1p5TextToImageResponse
  >(
    "POST",
    "/bria/fibo-gen-1.5/text-to-image",
    FalBriaFiboGen1p5TextToImageRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/elevenlabs/music/v2
  // Docs: https://fal.ai/models/elevenlabs/music/v2/api
  const elevenlabsMusicV2 = jsonBody<
    FalElevenlabsMusicV2Request,
    FalElevenlabsMusicV2Response
  >("POST", "/elevenlabs/music/v2", FalElevenlabsMusicV2RequestSchema, {
    base: runBaseURL,
  });

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/elevenlabs/music/v2.5
  // Docs: https://fal.ai/models/elevenlabs/music/v2.5/api
  const elevenlabsMusicV2p5 = jsonBody<
    FalElevenlabsMusicV2p5Request,
    FalElevenlabsMusicV2p5Response
  >("POST", "/elevenlabs/music/v2.5", FalElevenlabsMusicV2p5RequestSchema, {
    base: runBaseURL,
  });

  // POST https://fal.run/meta/muse-image/text-to-image
  // Docs: https://fal.ai/models/meta/muse-image/text-to-image/api
  const metaMuseImageTextToImage = jsonBody<
    FalMetaMuseImageTextToImageRequest,
    FalMetaMuseImageTextToImageResponse
  >(
    "POST",
    "/meta/muse-image/text-to-image",
    FalMetaMuseImageTextToImageRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/meta/muse-image/edit
  // Docs: https://fal.ai/models/meta/muse-image/edit/api
  const metaMuseImageEdit = jsonBody<
    FalMetaMuseImageEditRequest,
    FalMetaMuseImageEditResponse
  >("POST", "/meta/muse-image/edit", FalMetaMuseImageEditRequestSchema, {
    base: runBaseURL,
  });

  // POST https://fal.run/meta/muse-video-2/text-to-video
  // Docs: https://fal.ai/models/meta/muse-video-2/text-to-video/api
  const metaMuseVideo2TextToVideo = jsonBody<
    FalMetaMuseVideo2TextToVideoRequest,
    FalMetaMuseVideo2TextToVideoResponse
  >(
    "POST",
    "/meta/muse-video-2/text-to-video",
    FalMetaMuseVideo2TextToVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/meta/muse-video-2/image-to-video
  // Docs: https://fal.ai/models/meta/muse-video-2/image-to-video/api
  const metaMuseVideo2ImageToVideo = jsonBody<
    FalMetaMuseVideo2ImageToVideoRequest,
    FalMetaMuseVideo2ImageToVideoResponse
  >(
    "POST",
    "/meta/muse-video-2/image-to-video",
    FalMetaMuseVideo2ImageToVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/meta/muse-video-2/reference-to-video
  // Docs: https://fal.ai/models/meta/muse-video-2/reference-to-video/api
  const metaMuseVideo2ReferenceToVideo = jsonBody<
    FalMetaMuseVideo2ReferenceToVideoRequest,
    FalMetaMuseVideo2ReferenceToVideoResponse
  >(
    "POST",
    "/meta/muse-video-2/reference-to-video",
    FalMetaMuseVideo2ReferenceToVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/meta/muse-video-2/video-to-video
  // Docs: https://fal.ai/models/meta/muse-video-2/video-to-video/api
  const metaMuseVideo2VideoToVideo = jsonBody<
    FalMetaMuseVideo2VideoToVideoRequest,
    FalMetaMuseVideo2VideoToVideoResponse
  >(
    "POST",
    "/meta/muse-video-2/video-to-video",
    FalMetaMuseVideo2VideoToVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/meta/muse-video-2/continue-video
  // Docs: https://fal.ai/models/meta/muse-video-2/continue-video/api
  const metaMuseVideo2ContinueVideo = jsonBody<
    FalMetaMuseVideo2ContinueVideoRequest,
    FalMetaMuseVideo2ContinueVideoResponse
  >(
    "POST",
    "/meta/muse-video-2/continue-video",
    FalMetaMuseVideo2ContinueVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/krea/v3/edit
  // Docs: https://fal.ai/models/krea/v3/edit/api
  const kreaV3Edit = jsonBody<FalKreaV3EditRequest, FalKreaV3EditResponse>(
    "POST",
    "/krea/v3/edit",
    FalKreaV3EditRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/krea/v3/text-to-image
  // Docs: https://fal.ai/models/krea/v3/text-to-image/api
  const kreaV3TextToImage = jsonBody<
    FalKreaV3TextToImageRequest,
    FalKreaV3TextToImageResponse
  >("POST", "/krea/v3/text-to-image", FalKreaV3TextToImageRequestSchema, {
    base: runBaseURL,
  });

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/openai/gpt-image-2.5/sunburst/edit
  // Docs: https://fal.ai/models/openai/gpt-image-2.5/sunburst/edit/api
  const openaiGptImage2p5SunburstEdit = jsonBody<
    FalOpenaiGptImage2p5SunburstEditRequest,
    FalOpenaiGptImage2p5SunburstEditResponse
  >(
    "POST",
    "/openai/gpt-image-2.5/sunburst/edit",
    FalOpenaiGptImage2p5SunburstEditRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/openai/gpt-image-2.5/sunburst/text-to-image
  // Docs: https://fal.ai/models/openai/gpt-image-2.5/sunburst/text-to-image/api
  const openaiGptImage2p5SunburstTextToImage = jsonBody<
    FalOpenaiGptImage2p5SunburstTextToImageRequest,
    FalOpenaiGptImage2p5SunburstTextToImageResponse
  >(
    "POST",
    "/openai/gpt-image-2.5/sunburst/text-to-image",
    FalOpenaiGptImage2p5SunburstTextToImageRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/openai/gpt-image-2.6/sunburst/text-to-image
  // Docs: https://fal.ai/models/openai/gpt-image-2.6/sunburst/text-to-image/api
  const openaiGptImage2p6SunburstTextToImage = jsonBody<
    FalOpenaiGptImage2p6SunburstTextToImageRequest,
    FalOpenaiGptImage2p6SunburstTextToImageResponse
  >(
    "POST",
    "/openai/gpt-image-2.6/sunburst/text-to-image",
    FalOpenaiGptImage2p6SunburstTextToImageRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/openai/gpt-image-2.6/sunburst/edit
  // Docs: https://fal.ai/models/openai/gpt-image-2.6/sunburst/edit/api
  const openaiGptImage2p6SunburstEdit = jsonBody<
    FalOpenaiGptImage2p6SunburstEditRequest,
    FalOpenaiGptImage2p6SunburstEditResponse
  >(
    "POST",
    "/openai/gpt-image-2.6/sunburst/edit",
    FalOpenaiGptImage2p6SunburstEditRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/openai/gpt-image-2.6/flare/edit
  // Docs: https://fal.ai/models/openai/gpt-image-2.6/flare/edit/api
  const openaiGptImage2p6FlareEdit = jsonBody<
    FalOpenaiGptImage2p6FlareEditRequest,
    FalOpenaiGptImage2p6FlareEditResponse
  >(
    "POST",
    "/openai/gpt-image-2.6/flare/edit",
    FalOpenaiGptImage2p6FlareEditRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/openai/gpt-image-2.6/flare/text-to-image
  // Docs: https://fal.ai/models/openai/gpt-image-2.6/flare/text-to-image/api
  const openaiGptImage2p6FlareTextToImage = jsonBody<
    FalOpenaiGptImage2p6FlareTextToImageRequest,
    FalOpenaiGptImage2p6FlareTextToImageResponse
  >(
    "POST",
    "/openai/gpt-image-2.6/flare/text-to-image",
    FalOpenaiGptImage2p6FlareTextToImageRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/openai/gpt-image-2
  // Docs: https://fal.ai/models/openai/gpt-image-2/api
  const openaiGptImage2 = jsonBody<
    FalOpenaiGptImage2Request,
    FalOpenaiGptImage2Response
  >("POST", "/openai/gpt-image-2", FalOpenaiGptImage2RequestSchema, {
    base: runBaseURL,
  });

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/openai/gpt-image-2.5/flare/edit
  // Docs: https://fal.ai/models/openai/gpt-image-2.5/flare/edit/api
  const openaiGptImage2p5FlareEdit = jsonBody<
    FalOpenaiGptImage2p5FlareEditRequest,
    FalOpenaiGptImage2p5FlareEditResponse
  >(
    "POST",
    "/openai/gpt-image-2.5/flare/edit",
    FalOpenaiGptImage2p5FlareEditRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/openai/gpt-image-2/edit
  // Docs: https://fal.ai/models/openai/gpt-image-2/edit/api
  const openaiGptImage2Edit = jsonBody<
    FalOpenaiGptImage2EditRequest,
    FalOpenaiGptImage2EditResponse
  >("POST", "/openai/gpt-image-2/edit", FalOpenaiGptImage2EditRequestSchema, {
    base: runBaseURL,
  });

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/openai/gpt-image-2.5/flare/text-to-image
  // Docs: https://fal.ai/models/openai/gpt-image-2.5/flare/text-to-image/api
  const openaiGptImage2p5FlareTextToImage = jsonBody<
    FalOpenaiGptImage2p5FlareTextToImageRequest,
    FalOpenaiGptImage2p5FlareTextToImageResponse
  >(
    "POST",
    "/openai/gpt-image-2.5/flare/text-to-image",
    FalOpenaiGptImage2p5FlareTextToImageRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/microsoft/mai-image-2.5-pro/edit
  // Docs: https://fal.ai/models/microsoft/mai-image-2.5-pro/edit/api
  const microsoftMaiImage2p5ProEdit = jsonBody<
    FalMicrosoftMaiImage2p5ProEditRequest,
    FalMicrosoftMaiImage2p5ProEditResponse
  >(
    "POST",
    "/microsoft/mai-image-2.5-pro/edit",
    FalMicrosoftMaiImage2p5ProEditRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/microsoft/mai-image-2.5-pro
  // Docs: https://fal.ai/models/microsoft/mai-image-2.5-pro/api
  const microsoftMaiImage2p5Pro = Object.assign(
    jsonBody<
      FalMicrosoftMaiImage2p5ProRequest,
      FalMicrosoftMaiImage2p5ProResponse
    >(
      "POST",
      "/microsoft/mai-image-2.5-pro",
      FalMicrosoftMaiImage2p5ProRequestSchema,
      { base: runBaseURL }
    ),
    {
      // sig-ok: stylistic dotPath divergence from URL
      // POST https://fal.run/microsoft/mai-image-2.5-pro/edit
      // Docs: https://fal.ai/models/microsoft/mai-image-2.5-pro/edit/api
      edit: microsoftMaiImage2p5ProEdit,
    }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/microsoft/mai-image-2.7/edit
  // Docs: https://fal.ai/models/microsoft/mai-image-2.7/edit/api
  const microsoftMaiImage2p7Edit = jsonBody<
    FalMicrosoftMaiImage2p7EditRequest,
    FalMicrosoftMaiImage2p7EditResponse
  >(
    "POST",
    "/microsoft/mai-image-2.7/edit",
    FalMicrosoftMaiImage2p7EditRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/microsoft/mai-image-2.7/text-to-image
  // Docs: https://fal.ai/models/microsoft/mai-image-2.7/text-to-image/api
  const microsoftMaiImage2p7TextToImage = jsonBody<
    FalMicrosoftMaiImage2p7TextToImageRequest,
    FalMicrosoftMaiImage2p7TextToImageResponse
  >(
    "POST",
    "/microsoft/mai-image-2.7/text-to-image",
    FalMicrosoftMaiImage2p7TextToImageRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/microsoft/mai-image-2.7/flash/edit
  // Docs: https://fal.ai/models/microsoft/mai-image-2.7/flash/edit/api
  const microsoftMaiImage2p7FlashEdit = jsonBody<
    FalMicrosoftMaiImage2p7FlashEditRequest,
    FalMicrosoftMaiImage2p7FlashEditResponse
  >(
    "POST",
    "/microsoft/mai-image-2.7/flash/edit",
    FalMicrosoftMaiImage2p7FlashEditRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/microsoft/mai-transcribe-2/speech-to-text
  // Docs: https://fal.ai/models/microsoft/mai-transcribe-2/speech-to-text/api
  const microsoftMaiTranscribe2SpeechToText = jsonBody<
    FalMicrosoftMaiTranscribe2SpeechToTextRequest,
    FalMicrosoftMaiTranscribe2SpeechToTextResponse
  >(
    "POST",
    "/microsoft/mai-transcribe-2/speech-to-text",
    FalMicrosoftMaiTranscribe2SpeechToTextRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/nvidia/cosmos-3-super/image-to-video
  // Docs: https://fal.ai/models/nvidia/cosmos-3-super/image-to-video/api
  const nvidiaCosmos3SuperImageToVideo = jsonBody<
    FalNvidiaCosmos3SuperImageToVideoRequest,
    FalNvidiaCosmos3SuperImageToVideoResponse
  >(
    "POST",
    "/nvidia/cosmos-3-super/image-to-video",
    FalNvidiaCosmos3SuperImageToVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/nvidia/cosmos-3-super/text-to-image
  // Docs: https://fal.ai/models/nvidia/cosmos-3-super/text-to-image/api
  const nvidiaCosmos3SuperTextToImage = jsonBody<
    FalNvidiaCosmos3SuperTextToImageRequest,
    FalNvidiaCosmos3SuperTextToImageResponse
  >(
    "POST",
    "/nvidia/cosmos-3-super/text-to-image",
    FalNvidiaCosmos3SuperTextToImageRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/luma/agent/ray/v3.2/reframe
  // Docs: https://fal.ai/models/luma/agent/ray/v3.2/reframe/api
  const lumaAgentRayV3p2Reframe = jsonBody<
    FalLumaAgentRayV3p2ReframeRequest,
    FalLumaAgentRayV3p2ReframeResponse
  >(
    "POST",
    "/luma/agent/ray/v3.2/reframe",
    FalLumaAgentRayV3p2ReframeRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/luma/agent/ray/v3.2/video-to-video
  // Docs: https://fal.ai/models/luma/agent/ray/v3.2/video-to-video/api
  const lumaAgentRayV3p2VideoToVideo = jsonBody<
    FalLumaAgentRayV3p2VideoToVideoRequest,
    FalLumaAgentRayV3p2VideoToVideoResponse
  >(
    "POST",
    "/luma/agent/ray/v3.2/video-to-video",
    FalLumaAgentRayV3p2VideoToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/luma/agent/ray/v3.2/image-to-video
  // Docs: https://fal.ai/models/luma/agent/ray/v3.2/image-to-video/api
  const lumaAgentRayV3p2ImageToVideo = jsonBody<
    FalLumaAgentRayV3p2ImageToVideoRequest,
    FalLumaAgentRayV3p2ImageToVideoResponse
  >(
    "POST",
    "/luma/agent/ray/v3.2/image-to-video",
    FalLumaAgentRayV3p2ImageToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/luma/agent/ray/v3.2/text-to-video
  // Docs: https://fal.ai/models/luma/agent/ray/v3.2/text-to-video/api
  const lumaAgentRayV3p2TextToVideo = jsonBody<
    FalLumaAgentRayV3p2TextToVideoRequest,
    FalLumaAgentRayV3p2TextToVideoResponse
  >(
    "POST",
    "/luma/agent/ray/v3.2/text-to-video",
    FalLumaAgentRayV3p2TextToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/bria/fibo-edit-1.5/expand
  // Docs: https://fal.ai/models/bria/fibo-edit-1.5/expand/api
  const briaFiboEdit1p5Expand = jsonBody<
    FalBriaFiboEdit1p5ExpandRequest,
    FalBriaFiboEdit1p5ExpandResponse
  >(
    "POST",
    "/bria/fibo-edit-1.5/expand",
    FalBriaFiboEdit1p5ExpandRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/bria/guided-remove-background
  // Docs: https://fal.ai/models/bria/guided-remove-background/api
  const briaGuidedRemoveBackground = jsonBody<
    FalBriaGuidedRemoveBackgroundRequest,
    FalBriaGuidedRemoveBackgroundResponse
  >(
    "POST",
    "/bria/guided-remove-background",
    FalBriaGuidedRemoveBackgroundRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/marigold-v2
  // Docs: https://fal.ai/models/fal-ai/marigold-v2/api
  const marigoldV2 = jsonBody<FalMarigoldV2Request, FalMarigoldV2Response>(
    "POST",
    "/fal-ai/marigold-v2",
    FalMarigoldV2RequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/mirelo-ai/sfx2.0/text-to-audio
  // Docs: https://fal.ai/models/mirelo-ai/sfx2.0/text-to-audio/api
  const mireloAiSfx2p0TextToAudio = jsonBody<
    FalMireloAiSfx2p0TextToAudioRequest,
    FalMireloAiSfx2p0TextToAudioResponse
  >(
    "POST",
    "/mirelo-ai/sfx2.0/text-to-audio",
    FalMireloAiSfx2p0TextToAudioRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/mirelo-ai/sfx2.0/video-to-audio
  // Docs: https://fal.ai/models/mirelo-ai/sfx2.0/video-to-audio/api
  const mireloAiSfx2p0VideoToAudio = jsonBody<
    FalMireloAiSfx2p0VideoToAudioRequest,
    FalMireloAiSfx2p0VideoToAudioResponse
  >(
    "POST",
    "/mirelo-ai/sfx2.0/video-to-audio",
    FalMireloAiSfx2p0VideoToAudioRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/mirelo-ai/sfx2.0/video-to-video
  // Docs: https://fal.ai/models/mirelo-ai/sfx2.0/video-to-video/api
  const mireloAiSfx2p0VideoToVideo = jsonBody<
    FalMireloAiSfx2p0VideoToVideoRequest,
    FalMireloAiSfx2p0VideoToVideoResponse
  >(
    "POST",
    "/mirelo-ai/sfx2.0/video-to-video",
    FalMireloAiSfx2p0VideoToVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/mureka/api/generate/lyrics
  // Docs: https://fal.ai/models/mureka/api/generate/lyrics/api
  const murekaApiGenerateLyrics = jsonBody<
    FalMurekaApiGenerateLyricsRequest,
    FalMurekaApiGenerateLyricsResponse
  >(
    "POST",
    "/mureka/api/generate/lyrics",
    FalMurekaApiGenerateLyricsRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/mureka/api/generate/instrumental
  // Docs: https://fal.ai/models/mureka/api/generate/instrumental/api
  const murekaApiGenerateInstrumental = jsonBody<
    FalMurekaApiGenerateInstrumentalRequest,
    FalMurekaApiGenerateInstrumentalResponse
  >(
    "POST",
    "/mureka/api/generate/instrumental",
    FalMurekaApiGenerateInstrumentalRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/mureka/api/generate/song
  // Docs: https://fal.ai/models/mureka/api/generate/song/api
  const murekaApiGenerateSong = jsonBody<
    FalMurekaApiGenerateSongRequest,
    FalMurekaApiGenerateSongResponse
  >(
    "POST",
    "/mureka/api/generate/song",
    FalMurekaApiGenerateSongRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/mureka/api/generate/podcast
  // Docs: https://fal.ai/models/mureka/api/generate/podcast/api
  const murekaApiGeneratePodcast = jsonBody<
    FalMurekaApiGeneratePodcastRequest,
    FalMurekaApiGeneratePodcastResponse
  >(
    "POST",
    "/mureka/api/generate/podcast",
    FalMurekaApiGeneratePodcastRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/google/nano-banana-3
  // Docs: https://fal.ai/models/google/nano-banana-3/api
  const nanoBanana3TextToImage = jsonBody<
    FalNanoBanana3TextToImageRequest,
    FalNanoBanana3TextToImageResponse
  >("POST", "/google/nano-banana-3", FalNanoBanana3TextToImageRequestSchema, {
    base: runBaseURL,
  });

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/google/nano-banana-3/edit
  // Docs: https://fal.ai/models/google/nano-banana-3/edit/api
  const nanoBanana3Edit = jsonBody<
    FalNanoBanana3EditRequest,
    FalNanoBanana3EditResponse
  >("POST", "/google/nano-banana-3/edit", FalNanoBanana3EditRequestSchema, {
    base: runBaseURL,
  });

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/google/nano-banana-3/upsample
  // Docs: https://fal.ai/models/google/nano-banana-3/upsample/api
  const nanoBanana3Upsample = jsonBody<
    FalNanoBanana3UpsampleRequest,
    FalNanoBanana3UpsampleResponse
  >(
    "POST",
    "/google/nano-banana-3/upsample",
    FalNanoBanana3UpsampleRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/google/nano-banana-3/segment
  // Docs: https://fal.ai/models/google/nano-banana-3/segment/api
  const nanoBanana3Segment = jsonBody<
    FalNanoBanana3SegmentRequest,
    FalNanoBanana3SegmentResponse
  >(
    "POST",
    "/google/nano-banana-3/segment",
    FalNanoBanana3SegmentRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/google/nano-banana-3/layer-decomposition
  // Docs: https://fal.ai/models/google/nano-banana-3/layer-decomposition/api
  const nanoBanana3LayerDecomposition = jsonBody<
    FalNanoBanana3LayerDecompositionRequest,
    FalNanoBanana3LayerDecompositionResponse
  >(
    "POST",
    "/google/nano-banana-3/layer-decomposition",
    FalNanoBanana3LayerDecompositionRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/google/nano-banana-3/svg-layering
  // Docs: https://fal.ai/models/google/nano-banana-3/svg-layering/api
  const nanoBanana3SvgLayering = jsonBody<
    FalNanoBanana3SvgLayeringRequest,
    FalNanoBanana3SvgLayeringResponse
  >(
    "POST",
    "/google/nano-banana-3/svg-layering",
    FalNanoBanana3SvgLayeringRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/google/nano-banana-3/dense-perception
  // Docs: https://fal.ai/models/google/nano-banana-3/dense-perception/api
  const nanoBanana3DensePerception = jsonBody<
    FalNanoBanana3DensePerceptionRequest,
    FalNanoBanana3DensePerceptionResponse
  >(
    "POST",
    "/google/nano-banana-3/dense-perception",
    FalNanoBanana3DensePerceptionRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/google/nano-banana-3/video-to-image
  // Docs: https://fal.ai/models/google/nano-banana-3/video-to-image/api
  const nanoBanana3VideoToImage = jsonBody<
    FalNanoBanana3VideoToImageRequest,
    FalNanoBanana3VideoToImageResponse
  >(
    "POST",
    "/google/nano-banana-3/video-to-image",
    FalNanoBanana3VideoToImageRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/google/nano-banana-2.1
  // Docs: https://fal.ai/models/google/nano-banana-2.1/api
  const nanoBanana2p1TextToImage = jsonBody<
    FalNanoBanana2p1TextToImageRequest,
    FalNanoBanana2p1TextToImageResponse
  >(
    "POST",
    "/google/nano-banana-2.1",
    FalNanoBanana2p1TextToImageRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/google/nano-banana-2.1/edit
  // Docs: https://fal.ai/models/google/nano-banana-2.1/edit/api
  const nanoBanana2p1Edit = jsonBody<
    FalNanoBanana2p1EditRequest,
    FalNanoBanana2p1EditResponse
  >("POST", "/google/nano-banana-2.1/edit", FalNanoBanana2p1EditRequestSchema, {
    base: runBaseURL,
  });

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/vidu/q4/image-to-video
  // Docs: https://fal.ai/models/fal-ai/vidu/q4/image-to-video/api
  const viduQ4ImageToVideo = jsonBody<
    FalViduQ4ImageToVideoRequest,
    FalViduQ4ImageToVideoResponse
  >(
    "POST",
    "/fal-ai/vidu/q4/image-to-video",
    FalViduQ4ImageToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/vidu/q4/reference-to-video
  // Docs: https://fal.ai/models/fal-ai/vidu/q4/reference-to-video/api
  const viduQ4ReferenceToVideo = jsonBody<
    FalViduQ4ReferenceToVideoRequest,
    FalViduQ4ReferenceToVideoResponse
  >(
    "POST",
    "/fal-ai/vidu/q4/reference-to-video",
    FalViduQ4ReferenceToVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/minimax/h3-max/reframe-video
  // Docs: https://fal.ai/models/minimax/h3-max/reframe-video/api
  const minimaxH3MaxReframeVideo = jsonBody<
    FalMinimaxH3MaxReframeVideoRequest,
    FalMinimaxH3MaxReframeVideoResponse
  >(
    "POST",
    "/minimax/h3-max/reframe-video",
    FalMinimaxH3MaxReframeVideoRequestSchema,
    {
      base: runBaseURL,
    }
  );

  // POST https://fal.run/minimax/h3-max/relight
  // Docs: https://fal.ai/models/minimax/h3-max/relight/api
  const minimaxH3MaxRelight = jsonBody<
    FalMinimaxH3MaxRelightRequest,
    FalMinimaxH3MaxRelightResponse
  >("POST", "/minimax/h3-max/relight", FalMinimaxH3MaxRelightRequestSchema, {
    base: runBaseURL,
  });

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/kandinsky6-vsr/lite
  // Docs: https://fal.ai/models/fal-ai/kandinsky6-vsr/lite/api
  const kandinsky6VsrLite = jsonBody<
    FalKandinsky6VsrLiteRequest,
    FalKandinsky6VsrLiteResponse
  >("POST", "/fal-ai/kandinsky6-vsr/lite", FalKandinsky6VsrLiteRequestSchema, {
    base: runBaseURL,
  });

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/kandinsky6-vsr
  // Docs: https://fal.ai/models/fal-ai/kandinsky6-vsr/api
  const kandinsky6Vsr = Object.assign(
    jsonBody<FalKandinsky6VsrRequest, FalKandinsky6VsrResponse>(
      "POST",
      "/fal-ai/kandinsky6-vsr",
      FalKandinsky6VsrRequestSchema,
      { base: runBaseURL }
    ),
    {
      // sig-ok: stylistic dotPath divergence from URL
      // POST https://fal.run/fal-ai/kandinsky6-vsr/lite
      // Docs: https://fal.ai/models/fal-ai/kandinsky6-vsr/lite/api
      lite: kandinsky6VsrLite,
    }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/kandinsky6-lite/text-to-video
  // Docs: https://fal.ai/models/fal-ai/kandinsky6-lite/text-to-video/api
  const kandinsky6LiteTextToVideo = jsonBody<
    FalKandinsky6LiteTextToVideoRequest,
    FalKandinsky6LiteTextToVideoResponse
  >(
    "POST",
    "/fal-ai/kandinsky6-lite/text-to-video",
    FalKandinsky6LiteTextToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/kandinsky6-lite/image-to-video
  // Docs: https://fal.ai/models/fal-ai/kandinsky6-lite/image-to-video/api
  const kandinsky6LiteImageToVideo = jsonBody<
    FalKandinsky6LiteImageToVideoRequest,
    FalKandinsky6LiteImageToVideoResponse
  >(
    "POST",
    "/fal-ai/kandinsky6-lite/image-to-video",
    FalKandinsky6LiteImageToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/kandinsky6-pro/text-to-video
  // Docs: https://fal.ai/models/fal-ai/kandinsky6-pro/text-to-video/api
  const kandinsky6ProTextToVideo = jsonBody<
    FalKandinsky6ProTextToVideoRequest,
    FalKandinsky6ProTextToVideoResponse
  >(
    "POST",
    "/fal-ai/kandinsky6-pro/text-to-video",
    FalKandinsky6ProTextToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/kandinsky6-pro/image-to-video
  // Docs: https://fal.ai/models/fal-ai/kandinsky6-pro/image-to-video/api
  const kandinsky6ProImageToVideo = jsonBody<
    FalKandinsky6ProImageToVideoRequest,
    FalKandinsky6ProImageToVideoResponse
  >(
    "POST",
    "/fal-ai/kandinsky6-pro/image-to-video",
    FalKandinsky6ProImageToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/flux-2-flex
  // Docs: https://fal.ai/models/fal-ai/flux-2-flex/api
  const flux2Flex = Object.assign(
    jsonBody<FalFlux2FlexRequest, FalFlux2FlexResponse>(
      "POST",
      "/fal-ai/flux-2-flex",
      FalFlux2FlexRequestSchema,
      { base: runBaseURL }
    ),
    {}
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/kling-video/o3/pro/text-to-video
  // Docs: https://fal.ai/models/fal-ai/kling-video/o3/pro/text-to-video/api
  const klingVideoO3ProTextToVideo = jsonBody<
    FalKlingVideoO3ProTextToVideoRequest,
    FalKlingVideoO3ProTextToVideoResponse
  >(
    "POST",
    "/fal-ai/kling-video/o3/pro/text-to-video",
    FalKlingVideoO3ProTextToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/kling-video/o3/pro/reference-to-video
  // Docs: https://fal.ai/models/fal-ai/kling-video/o3/pro/reference-to-video/api
  const klingVideoO3ProReferenceToVideo = jsonBody<
    FalKlingVideoO3ProReferenceToVideoRequest,
    FalKlingVideoO3ProReferenceToVideoResponse
  >(
    "POST",
    "/fal-ai/kling-video/o3/pro/reference-to-video",
    FalKlingVideoO3ProReferenceToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/kling-video/o3/pro/video-to-video/reference
  // Docs: https://fal.ai/models/fal-ai/kling-video/o3/pro/video-to-video/reference/api
  const klingVideoO3ProVideoToVideoReference = jsonBody<
    FalKlingVideoO3ProVideoToVideoReferenceRequest,
    FalKlingVideoO3ProVideoToVideoReferenceResponse
  >(
    "POST",
    "/fal-ai/kling-video/o3/pro/video-to-video/reference",
    FalKlingVideoO3ProVideoToVideoReferenceRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/kling-video/o3/pro/video-to-video/edit
  // Docs: https://fal.ai/models/fal-ai/kling-video/o3/pro/video-to-video/edit/api
  const klingVideoO3ProVideoToVideoEdit = jsonBody<
    FalKlingVideoO3ProVideoToVideoEditRequest,
    FalKlingVideoO3ProVideoToVideoEditResponse
  >(
    "POST",
    "/fal-ai/kling-video/o3/pro/video-to-video/edit",
    FalKlingVideoO3ProVideoToVideoEditRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/kling-video/o3/pro/image-to-video
  // Docs: https://fal.ai/models/fal-ai/kling-video/o3/pro/image-to-video/api
  const klingVideoO3ProImageToVideo = jsonBody<
    FalKlingVideoO3ProImageToVideoRequest,
    FalKlingVideoO3ProImageToVideoResponse
  >(
    "POST",
    "/fal-ai/kling-video/o3/pro/image-to-video",
    FalKlingVideoO3ProImageToVideoRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/kling-video/o3/standard/image-to-video
  // Docs: https://fal.ai/models/fal-ai/kling-video/o3/standard/image-to-video/api
  const klingVideoO3StandardImageToVideo = jsonBody<
    FalKlingVideoO3StandardImageToVideoRequest,
    FalKlingVideoO3StandardImageToVideoResponse
  >(
    "POST",
    "/fal-ai/kling-video/o3/standard/image-to-video",
    FalKlingVideoO3StandardImageToVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/veed/clean-audio
  // Docs: https://fal.ai/models/veed/clean-audio/api
  const veedCleanAudio = jsonBody<
    FalVeedCleanAudioRequest,
    FalVeedCleanAudioResponse
  >("POST", "/veed/clean-audio", FalVeedCleanAudioRequestSchema, {
    base: runBaseURL,
  });

  // POST https://fal.run/creatify/boreal
  // Docs: https://fal.ai/models/creatify/boreal/api
  const creatifyBoreal = jsonBody<
    FalCreatifyBorealRequest,
    FalCreatifyBorealResponse
  >("POST", "/creatify/boreal", FalCreatifyBorealRequestSchema, {
    base: runBaseURL,
  });

  // POST https://fal.run/openrouter/router/decisions
  // Docs: https://fal.ai/models/openrouter/router/decisions/api
  const openrouterRouterDecisions = jsonBody<
    FalOpenrouterRouterDecisionsRequest,
    FalOpenrouterRouterDecisionsResponse
  >(
    "POST",
    "/openrouter/router/decisions",
    FalOpenrouterRouterDecisionsRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/fal-ai/flux-3-action/so101
  // Docs: https://fal.ai/models/fal-ai/flux-3-action/so101/api
  const flux3ActionSo101 = jsonBody<
    FalFlux3ActionSo101Request,
    FalFlux3ActionSo101Response
  >("POST", "/fal-ai/flux-3-action/so101", FalFlux3ActionSo101RequestSchema, {
    base: runBaseURL,
  });

  // POST https://fal.run/xai/grok-voice
  // Docs: https://fal.ai/models/xai/grok-voice/api
  const xaiGrokVoice = Object.assign(
    jsonBody<FalXaiGrokVoiceRequest, FalXaiGrokVoiceResponse>(
      "POST",
      "/xai/grok-voice",
      FalXaiGrokVoiceRequestSchema,
      { base: runBaseURL }
    ),
    {}
  );

  // POST https://fal.run/pixelcut/looping-video
  // Docs: https://fal.ai/models/pixelcut/looping-video/api
  const pixelcutLoopingVideo = jsonBody<
    FalPixelcutLoopingVideoRequest,
    FalPixelcutLoopingVideoResponse
  >("POST", "/pixelcut/looping-video", FalPixelcutLoopingVideoRequestSchema, {
    base: runBaseURL,
  });

  // POST https://fal.run/pixverse/music-video/vibemv
  // Docs: https://fal.ai/models/pixverse/music-video/vibemv/api
  const pixverseMusicVideoVibemv = jsonBody<
    FalPixverseMusicVideoVibemvRequest,
    FalPixverseMusicVideoVibemvResponse
  >(
    "POST",
    "/pixverse/music-video/vibemv",
    FalPixverseMusicVideoVibemvRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/pixverse/v7/text-to-video
  // Docs: https://fal.ai/models/pixverse/v7/text-to-video/api
  const pixverseV7TextToVideo = jsonBody<
    FalPixverseV7TextToVideoRequest,
    FalPixverseV7TextToVideoResponse
  >(
    "POST",
    "/pixverse/v7/text-to-video",
    FalPixverseV7TextToVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/pixverse/v7/image-to-video
  // Docs: https://fal.ai/models/pixverse/v7/image-to-video/api
  const pixverseV7ImageToVideo = jsonBody<
    FalPixverseV7ImageToVideoRequest,
    FalPixverseV7TextToVideoResponse
  >(
    "POST",
    "/pixverse/v7/image-to-video",
    FalPixverseV7ImageToVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/pixverse/v7/reference-to-video
  // Docs: https://fal.ai/models/pixverse/v7/reference-to-video/api
  const pixverseV7ReferenceToVideo = jsonBody<
    FalPixverseV7ReferenceToVideoRequest,
    FalPixverseV7TextToVideoResponse
  >(
    "POST",
    "/pixverse/v7/reference-to-video",
    FalPixverseV7ReferenceToVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/minimax/h3-max/styles/vhs
  // Docs: https://fal.ai/models/minimax/h3-max/styles/vhs/api
  const minimaxH3MaxStylesVhs = jsonBody<
    FalMinimaxH3MaxStylesVhsRequest,
    FalMinimaxH3MaxStylesVhsResponse
  >(
    "POST",
    "/minimax/h3-max/styles/vhs",
    FalMinimaxH3MaxStylesVhsRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/minimax/h3-max/styles/retro-toon-70s
  // Docs: https://fal.ai/models/minimax/h3-max/styles/retro-toon-70s/api
  const minimaxH3MaxStylesRetroToon70s = jsonBody<
    FalMinimaxH3MaxStylesRetroToon70sRequest,
    FalMinimaxH3MaxStylesRetroToon70sResponse
  >(
    "POST",
    "/minimax/h3-max/styles/retro-toon-70s",
    FalMinimaxH3MaxStylesRetroToon70sRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/minimax/h3-max/styles/low-poly
  // Docs: https://fal.ai/models/minimax/h3-max/styles/low-poly/api
  const minimaxH3MaxStylesLowPoly = jsonBody<
    FalMinimaxH3MaxStylesLowPolyRequest,
    FalMinimaxH3MaxStylesLowPolyResponse
  >(
    "POST",
    "/minimax/h3-max/styles/low-poly",
    FalMinimaxH3MaxStylesLowPolyRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/minimax/h3-max/styles/hand-drawn
  // Docs: https://fal.ai/models/minimax/h3-max/styles/hand-drawn/api
  const minimaxH3MaxStylesHandDrawn = jsonBody<
    FalMinimaxH3MaxStylesHandDrawnRequest,
    FalMinimaxH3MaxStylesHandDrawnResponse
  >(
    "POST",
    "/minimax/h3-max/styles/hand-drawn",
    FalMinimaxH3MaxStylesHandDrawnRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/minimax/h3-max/styles/16bit-pixel
  // Docs: https://fal.ai/models/minimax/h3-max/styles/16bit-pixel/api
  const minimaxH3MaxStylesSixteenBitPixel = jsonBody<
    FalMinimaxH3MaxStylesSixteenBitPixelRequest,
    FalMinimaxH3MaxStylesSixteenBitPixelResponse
  >(
    "POST",
    "/minimax/h3-max/styles/16bit-pixel",
    FalMinimaxH3MaxStylesSixteenBitPixelRequestSchema,
    { base: runBaseURL }
  );

  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/bytedance/seedance-2.0/us/text-to-video
  // Docs: https://fal.ai/models/bytedance/seedance-2.0/us/text-to-video/api
  const bytedanceSeedance2p0UsTextToVideo = jsonBody<
    FalBytedanceSeedance2p0UsTextToVideoRequest,
    FalBytedanceSeedance2p0UsTextToVideoResponse
  >(
    "POST",
    "/bytedance/seedance-2.0/us/text-to-video",
    FalBytedanceSeedance2p0UsTextToVideoRequestSchema,
    { base: runBaseURL }
  );
  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/bytedance/seedance-2.0/us/image-to-video
  // Docs: https://fal.ai/models/bytedance/seedance-2.0/us/image-to-video/api
  const bytedanceSeedance2p0UsImageToVideo = jsonBody<
    FalBytedanceSeedance2p0UsImageToVideoRequest,
    FalBytedanceSeedance2p0UsImageToVideoResponse
  >(
    "POST",
    "/bytedance/seedance-2.0/us/image-to-video",
    FalBytedanceSeedance2p0UsImageToVideoRequestSchema,
    { base: runBaseURL }
  );
  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/bytedance/seedance-2.0/us/reference-to-video
  // Docs: https://fal.ai/models/bytedance/seedance-2.0/us/reference-to-video/api
  const bytedanceSeedance2p0UsReferenceToVideo = jsonBody<
    FalBytedanceSeedance2p0UsReferenceToVideoRequest,
    FalBytedanceSeedance2p0UsReferenceToVideoResponse
  >(
    "POST",
    "/bytedance/seedance-2.0/us/reference-to-video",
    FalBytedanceSeedance2p0UsReferenceToVideoRequestSchema,
    { base: runBaseURL }
  );
  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/bytedance/seedance-2.5/us/text-to-video
  // Docs: https://fal.ai/models/bytedance/seedance-2.5/us/text-to-video/api
  const bytedanceSeedance2p5UsTextToVideo = jsonBody<
    FalBytedanceSeedance2p5UsTextToVideoRequest,
    FalBytedanceSeedance2p5UsTextToVideoResponse
  >(
    "POST",
    "/bytedance/seedance-2.5/us/text-to-video",
    FalBytedanceSeedance2p5UsTextToVideoRequestSchema,
    { base: runBaseURL }
  );
  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/bytedance/seedance-2.5/us/image-to-video
  // Docs: https://fal.ai/models/bytedance/seedance-2.5/us/image-to-video/api
  const bytedanceSeedance2p5UsImageToVideo = jsonBody<
    FalBytedanceSeedance2p5UsImageToVideoRequest,
    FalBytedanceSeedance2p5UsImageToVideoResponse
  >(
    "POST",
    "/bytedance/seedance-2.5/us/image-to-video",
    FalBytedanceSeedance2p5UsImageToVideoRequestSchema,
    { base: runBaseURL }
  );
  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/bytedance/seedance-2.5/flash/image-to-video
  // Docs: https://fal.ai/models/bytedance/seedance-2.5/flash/image-to-video/api
  const bytedanceSeedance2p5FlashImageToVideo = jsonBody<
    FalBytedanceSeedance2p5FlashImageToVideoRequest,
    FalBytedanceSeedance2p5FlashImageToVideoResponse
  >(
    "POST",
    "/bytedance/seedance-2.5/flash/image-to-video",
    FalBytedanceSeedance2p5FlashImageToVideoRequestSchema,
    { base: runBaseURL }
  );
  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/bytedance/seedance-2.5/flash/reference-to-video
  // Docs: https://fal.ai/models/bytedance/seedance-2.5/flash/reference-to-video/api
  const bytedanceSeedance2p5FlashReferenceToVideo = jsonBody<
    FalBytedanceSeedance2p5FlashReferenceToVideoRequest,
    FalBytedanceSeedance2p5FlashReferenceToVideoResponse
  >(
    "POST",
    "/bytedance/seedance-2.5/flash/reference-to-video",
    FalBytedanceSeedance2p5FlashReferenceToVideoRequestSchema,
    { base: runBaseURL }
  );
  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/bytedance/seedance-2.5/flash/text-to-video
  // Docs: https://fal.ai/models/bytedance/seedance-2.5/flash/text-to-video/api
  const bytedanceSeedance2p5FlashTextToVideo = jsonBody<
    FalBytedanceSeedance2p5FlashTextToVideoRequest,
    FalBytedanceSeedance2p5FlashTextToVideoResponse
  >(
    "POST",
    "/bytedance/seedance-2.5/flash/text-to-video",
    FalBytedanceSeedance2p5FlashTextToVideoRequestSchema,
    { base: runBaseURL }
  );
  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/bytedance/seedance-2.6/image-to-video
  // Docs: https://fal.ai/models/bytedance/seedance-2.6/image-to-video/api
  const bytedanceSeedance2p6ImageToVideo = jsonBody<
    FalBytedanceSeedance2p6ImageToVideoRequest,
    FalBytedanceSeedance2p6ImageToVideoResponse
  >(
    "POST",
    "/bytedance/seedance-2.6/image-to-video",
    FalBytedanceSeedance2p6ImageToVideoRequestSchema,
    { base: runBaseURL }
  );
  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/bytedance/seedance-2.6/reference-to-video
  // Docs: https://fal.ai/models/bytedance/seedance-2.6/reference-to-video/api
  const bytedanceSeedance2p6ReferenceToVideo = jsonBody<
    FalBytedanceSeedance2p6ReferenceToVideoRequest,
    FalBytedanceSeedance2p6ReferenceToVideoResponse
  >(
    "POST",
    "/bytedance/seedance-2.6/reference-to-video",
    FalBytedanceSeedance2p6ReferenceToVideoRequestSchema,
    { base: runBaseURL }
  );
  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/bytedance/seedance-2.6/text-to-video
  // Docs: https://fal.ai/models/bytedance/seedance-2.6/text-to-video/api
  const bytedanceSeedance2p6TextToVideo = jsonBody<
    FalBytedanceSeedance2p6TextToVideoRequest,
    FalBytedanceSeedance2p6TextToVideoResponse
  >(
    "POST",
    "/bytedance/seedance-2.6/text-to-video",
    FalBytedanceSeedance2p6TextToVideoRequestSchema,
    { base: runBaseURL }
  );
  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/bytedance/seedance-2.6/flash/image-to-video
  // Docs: https://fal.ai/models/bytedance/seedance-2.6/flash/image-to-video/api
  const bytedanceSeedance2p6FlashImageToVideo = jsonBody<
    FalBytedanceSeedance2p6FlashImageToVideoRequest,
    FalBytedanceSeedance2p6FlashImageToVideoResponse
  >(
    "POST",
    "/bytedance/seedance-2.6/flash/image-to-video",
    FalBytedanceSeedance2p6FlashImageToVideoRequestSchema,
    { base: runBaseURL }
  );
  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/bytedance/seedance-2.6/flash/reference-to-video
  // Docs: https://fal.ai/models/bytedance/seedance-2.6/flash/reference-to-video/api
  const bytedanceSeedance2p6FlashReferenceToVideo = jsonBody<
    FalBytedanceSeedance2p6FlashReferenceToVideoRequest,
    FalBytedanceSeedance2p6FlashReferenceToVideoResponse
  >(
    "POST",
    "/bytedance/seedance-2.6/flash/reference-to-video",
    FalBytedanceSeedance2p6FlashReferenceToVideoRequestSchema,
    { base: runBaseURL }
  );
  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/bytedance/seedance-2.6/flash/text-to-video
  // Docs: https://fal.ai/models/bytedance/seedance-2.6/flash/text-to-video/api
  const bytedanceSeedance2p6FlashTextToVideo = jsonBody<
    FalBytedanceSeedance2p6FlashTextToVideoRequest,
    FalBytedanceSeedance2p6FlashTextToVideoResponse
  >(
    "POST",
    "/bytedance/seedance-2.6/flash/text-to-video",
    FalBytedanceSeedance2p6FlashTextToVideoRequestSchema,
    { base: runBaseURL }
  );
  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/bytedance/seedance-2.5/us/reference-to-video
  // Docs: https://fal.ai/models/bytedance/seedance-2.5/us/reference-to-video/api
  const bytedanceSeedance2p5UsReferenceToVideo = jsonBody<
    FalBytedanceSeedance2p5UsReferenceToVideoRequest,
    FalBytedanceSeedance2p5UsReferenceToVideoResponse
  >(
    "POST",
    "/bytedance/seedance-2.5/us/reference-to-video",
    FalBytedanceSeedance2p5UsReferenceToVideoRequestSchema,
    { base: runBaseURL }
  );
  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/bytedance/seedance-2.5/draft/complete
  // Docs: https://fal.ai/models/bytedance/seedance-2.5/draft/complete/api
  const bytedanceSeedance2p5DraftComplete = jsonBody<
    FalBytedanceSeedance2p5DraftCompleteRequest,
    FalBytedanceSeedance2p5DraftCompleteResponse
  >(
    "POST",
    "/bytedance/seedance-2.5/draft/complete",
    FalBytedanceSeedance2p5DraftCompleteRequestSchema,
    { base: runBaseURL }
  );
  // sig-ok: stylistic dotPath divergence from URL
  // POST https://fal.run/bytedance/seedance-2.5/us/draft/complete
  // Docs: https://fal.ai/models/bytedance/seedance-2.5/us/draft/complete/api
  const bytedanceSeedance2p5UsDraftComplete = jsonBody<
    FalBytedanceSeedance2p5UsDraftCompleteRequest,
    FalBytedanceSeedance2p5UsDraftCompleteResponse
  >(
    "POST",
    "/bytedance/seedance-2.5/us/draft/complete",
    FalBytedanceSeedance2p5UsDraftCompleteRequestSchema,
    { base: runBaseURL }
  );
  // POST https://fal.run/meshy/v6-lite/retexture
  // Docs: https://fal.ai/models/meshy/v6-lite/retexture/api
  const meshyV6LiteRetexture = jsonBody<
    FalMeshyV6LiteRetextureRequest,
    FalMeshyV6LiteRetextureResponse
  >("POST", "/meshy/v6-lite/retexture", FalMeshyV6LiteRetextureRequestSchema, {
    base: runBaseURL,
  });

  // POST https://fal.run/heygen/heygen-voice
  // Docs: https://fal.ai/models/heygen/heygen-voice/api
  const heygenHeygenVoice = jsonBody<
    FalHeygenHeygenVoiceRequest,
    FalHeygenHeygenVoiceResponse
  >("POST", "/heygen/heygen-voice", FalHeygenHeygenVoiceRequestSchema, {
    base: runBaseURL,
  });

  // POST https://fal.run/heygen/heygen-voice/turbo
  // Docs: https://fal.ai/models/heygen/heygen-voice/turbo/api
  const heygenHeygenVoiceTurbo = jsonBody<
    FalHeygenHeygenVoiceTurboRequest,
    FalHeygenHeygenVoiceTurboResponse
  >(
    "POST",
    "/heygen/heygen-voice/turbo",
    FalHeygenHeygenVoiceTurboRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/ideogram/vector/image-to-vector
  // Docs: https://fal.ai/models/ideogram/vector/image-to-vector/api
  const ideogramVectorImageToVector = jsonBody<
    FalIdeogramVectorImageToVectorRequest,
    FalIdeogramVectorImageToVectorResponse
  >(
    "POST",
    "/ideogram/vector/image-to-vector",
    FalIdeogramVectorImageToVectorRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/ideogram/vector/text-to-vector
  // Docs: https://fal.ai/models/ideogram/vector/text-to-vector/api
  const ideogramVectorTextToVector = jsonBody<
    FalIdeogramVectorTextToVectorRequest,
    FalIdeogramVectorTextToVectorResponse
  >(
    "POST",
    "/ideogram/vector/text-to-vector",
    FalIdeogramVectorTextToVectorRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/heygen/heygen-video/text-to-video
  // Docs: https://fal.ai/models/heygen/heygen-video/text-to-video/api
  const heygenHeygenVideoTextToVideo = jsonBody<
    FalHeygenHeygenVideoTextToVideoRequest,
    FalHeygenHeygenVideoTextToVideoResponse
  >(
    "POST",
    "/heygen/heygen-video/text-to-video",
    FalHeygenHeygenVideoTextToVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/heygen/heygen-video/image-to-video
  // Docs: https://fal.ai/models/heygen/heygen-video/image-to-video/api
  const heygenHeygenVideoImageToVideo = jsonBody<
    FalHeygenHeygenVideoImageToVideoRequest,
    FalHeygenHeygenVideoImageToVideoResponse
  >(
    "POST",
    "/heygen/heygen-video/image-to-video",
    FalHeygenHeygenVideoImageToVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/heygen/heygen-video/reference-to-video
  // Docs: https://fal.ai/models/heygen/heygen-video/reference-to-video/api
  const heygenHeygenVideoReferenceToVideo = jsonBody<
    FalHeygenHeygenVideoReferenceToVideoRequest,
    FalHeygenHeygenVideoReferenceToVideoResponse
  >(
    "POST",
    "/heygen/heygen-video/reference-to-video",
    FalHeygenHeygenVideoReferenceToVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/fal-ai/heygen/avatar3/digital-twin
  // Docs: https://fal.ai/models/fal-ai/heygen/avatar3/digital-twin/api
  const heygenAvatar3DigitalTwin = jsonBody<
    FalHeygenAvatar3DigitalTwinRequest,
    FalHeygenAvatar3DigitalTwinResponse
  >(
    "POST",
    "/fal-ai/heygen/avatar3/digital-twin",
    FalHeygenAvatar3DigitalTwinRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/fal-ai/heygen/avatar4/digital-twin
  // Docs: https://fal.ai/models/fal-ai/heygen/avatar4/digital-twin/api
  const heygenAvatar4DigitalTwin = jsonBody<
    FalHeygenAvatar4DigitalTwinRequest,
    FalHeygenAvatar4DigitalTwinResponse
  >(
    "POST",
    "/fal-ai/heygen/avatar4/digital-twin",
    FalHeygenAvatar4DigitalTwinRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/fal-ai/heygen/avatar4/image-to-video
  // Docs: https://fal.ai/models/fal-ai/heygen/avatar4/image-to-video/api
  const heygenAvatar4ImageToVideo = jsonBody<
    FalHeygenAvatar4ImageToVideoRequest,
    FalHeygenAvatar4ImageToVideoResponse
  >(
    "POST",
    "/fal-ai/heygen/avatar4/image-to-video",
    FalHeygenAvatar4ImageToVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/fal-ai/heygen/avatar5/digital-twin
  // Docs: https://fal.ai/models/fal-ai/heygen/avatar5/digital-twin/api
  const heygenAvatar5DigitalTwin = jsonBody<
    FalHeygenAvatar5DigitalTwinRequest,
    FalHeygenAvatar5DigitalTwinResponse
  >(
    "POST",
    "/fal-ai/heygen/avatar5/digital-twin",
    FalHeygenAvatar5DigitalTwinRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/fal-ai/heygen/v3/lipsync/speed
  // Docs: https://fal.ai/models/fal-ai/heygen/v3/lipsync/speed/api
  const heygenV3LipsyncSpeed = jsonBody<
    FalHeygenV3LipsyncSpeedRequest,
    FalHeygenV3LipsyncSpeedResponse
  >(
    "POST",
    "/fal-ai/heygen/v3/lipsync/speed",
    FalHeygenV3LipsyncSpeedRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/fal-ai/heygen/v3/lipsync/precision
  // Docs: https://fal.ai/models/fal-ai/heygen/v3/lipsync/precision/api
  const heygenV3LipsyncPrecision = jsonBody<
    FalHeygenV3LipsyncPrecisionRequest,
    FalHeygenV3LipsyncPrecisionResponse
  >(
    "POST",
    "/fal-ai/heygen/v3/lipsync/precision",
    FalHeygenV3LipsyncPrecisionRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/fal-ai/heygen/v2/translate/speed
  // Docs: https://fal.ai/models/fal-ai/heygen/v2/translate/speed/api
  const heygenV2TranslateSpeed = jsonBody<
    FalHeygenV2TranslateSpeedRequest,
    FalHeygenV2TranslateSpeedResponse
  >(
    "POST",
    "/fal-ai/heygen/v2/translate/speed",
    FalHeygenV2TranslateSpeedRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/fal-ai/heygen/v2/translate/precision
  // Docs: https://fal.ai/models/fal-ai/heygen/v2/translate/precision/api
  const heygenV2TranslatePrecision = jsonBody<
    FalHeygenV2TranslatePrecisionRequest,
    FalHeygenV2TranslatePrecisionResponse
  >(
    "POST",
    "/fal-ai/heygen/v2/translate/precision",
    FalHeygenV2TranslatePrecisionRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/fal-ai/heygen/v3/filler-word-removal
  // Docs: https://fal.ai/models/fal-ai/heygen/v3/filler-word-removal/api
  const heygenV3FillerWordRemoval = jsonBody<
    FalHeygenV3FillerWordRemovalRequest,
    FalHeygenV3FillerWordRemovalResponse
  >(
    "POST",
    "/fal-ai/heygen/v3/filler-word-removal",
    FalHeygenV3FillerWordRemovalRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/kling/v4/text-to-video
  // Docs: https://fal.ai/models/kling/v4/text-to-video/api
  const klingV4TextToVideo = jsonBody<
    FalKlingV4TextToVideoRequest,
    FalKlingV4TextToVideoResponse
  >("POST", "/kling/v4/text-to-video", FalKlingV4TextToVideoRequestSchema, {
    base: runBaseURL,
  });

  // POST https://fal.run/kling/v4/image-to-video
  // Docs: https://fal.ai/models/kling/v4/image-to-video/api
  const klingV4ImageToVideo = jsonBody<
    FalKlingV4ImageToVideoRequest,
    FalKlingV4ImageToVideoResponse
  >("POST", "/kling/v4/image-to-video", FalKlingV4ImageToVideoRequestSchema, {
    base: runBaseURL,
  });

  // POST https://fal.run/kling/v4/image-to-image
  // Docs: https://fal.ai/models/kling/v4/image-to-image/api
  const klingV4ImageToImage = jsonBody<
    FalKlingV4ImageToImageRequest,
    FalKlingV4ImageToImageResponse
  >("POST", "/kling/v4/image-to-image", FalKlingV4ImageToImageRequestSchema, {
    base: runBaseURL,
  });

  // POST https://fal.run/kling/v4/long-image
  // Docs: https://fal.ai/models/kling/v4/long-image/api
  const klingV4LongImage = jsonBody<
    FalKlingV4LongImageRequest,
    FalKlingV4LongImageResponse
  >("POST", "/kling/v4/long-image", FalKlingV4LongImageRequestSchema, {
    base: runBaseURL,
  });

  // POST https://fal.run/kling/v4/text-to-image
  // Docs: https://fal.ai/models/kling/v4/text-to-image/api
  const klingV4TextToImage = jsonBody<
    FalKlingV4TextToImageRequest,
    FalKlingV4TextToImageResponse
  >("POST", "/kling/v4/text-to-image", FalKlingV4TextToImageRequestSchema, {
    base: runBaseURL,
  });

  // POST https://fal.run/kling/v4/reference-to-video
  // Docs: https://fal.ai/models/kling/v4/reference-to-video/api
  const klingV4ReferenceToVideo = jsonBody<
    FalKlingV4ReferenceToVideoRequest,
    FalKlingV4ReferenceToVideoResponse
  >(
    "POST",
    "/kling/v4/reference-to-video",
    FalKlingV4ReferenceToVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/kling/v4.5-preview/reference-to-video
  // Docs: https://fal.ai/models/kling/v4.5-preview/reference-to-video/api
  const klingV4p5PreviewReferenceToVideo = jsonBody<
    FalKlingV4p5PreviewReferenceToVideoRequest,
    FalKlingV4p5PreviewReferenceToVideoResponse
  >(
    "POST",
    "/kling/v4.5-preview/reference-to-video",
    FalKlingV4p5PreviewReferenceToVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/kling/v4/video-to-video/edit
  // Docs: https://fal.ai/models/kling/v4/video-to-video/edit/api
  const klingV4VideoToVideoEdit = jsonBody<
    FalKlingV4VideoToVideoEditRequest,
    FalKlingV4VideoToVideoEditResponse
  >(
    "POST",
    "/kling/v4/video-to-video/edit",
    FalKlingV4VideoToVideoEditRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/fal-ai/heygen/v2/video-agent
  // Docs: https://fal.ai/models/fal-ai/heygen/v2/video-agent/api
  const heygenV2VideoAgent = jsonBody<
    FalHeygenV2VideoAgentRequest,
    FalHeygenV2VideoAgentResponse
  >(
    "POST",
    "/fal-ai/heygen/v2/video-agent",
    FalHeygenV2VideoAgentRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/fal-ai/heygen/v3/video-agent
  // Docs: https://fal.ai/models/fal-ai/heygen/v3/video-agent/api
  const heygenV3VideoAgent = jsonBody<
    FalHeygenV3VideoAgentRequest,
    FalHeygenV3VideoAgentResponse
  >(
    "POST",
    "/fal-ai/heygen/v3/video-agent",
    FalHeygenV3VideoAgentRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/sand-ai/magi-2/image-to-video
  // Docs: https://fal.ai/models/sand-ai/magi-2/image-to-video/api
  const sandAiMagi2ImageToVideo = jsonBody<
    FalSandAiMagi2ImageToVideoRequest,
    FalSandAiMagi2ImageToVideoResponse
  >(
    "POST",
    "/sand-ai/magi-2/image-to-video",
    FalSandAiMagi2ImageToVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/sand-ai/magi-2/reference-to-video
  // Docs: https://fal.ai/models/sand-ai/magi-2/reference-to-video/api
  const sandAiMagi2ReferenceToVideo = jsonBody<
    FalSandAiMagi2ReferenceToVideoRequest,
    FalSandAiMagi2ReferenceToVideoResponse
  >(
    "POST",
    "/sand-ai/magi-2/reference-to-video",
    FalSandAiMagi2ReferenceToVideoRequestSchema,
    { base: runBaseURL }
  );

  // POST https://fal.run/sand-ai/magi-2/text-to-video
  // Docs: https://fal.ai/models/sand-ai/magi-2/text-to-video/api
  const sandAiMagi2TextToVideo = jsonBody<
    FalSandAiMagi2TextToVideoRequest,
    FalSandAiMagi2TextToVideoResponse
  >(
    "POST",
    "/sand-ai/magi-2/text-to-video",
    FalSandAiMagi2TextToVideoRequestSchema,
    { base: runBaseURL }
  );

  const run: FalRunNamespace = {
    sandAi: {
      magi2: {
        // POST https://fal.run/sand-ai/magi-2/image-to-video
        // Docs: https://fal.ai/models/sand-ai/magi-2/image-to-video/api
        imageToVideo: sandAiMagi2ImageToVideo,
        // POST https://fal.run/sand-ai/magi-2/reference-to-video
        // Docs: https://fal.ai/models/sand-ai/magi-2/reference-to-video/api
        referenceToVideo: sandAiMagi2ReferenceToVideo,
        // POST https://fal.run/sand-ai/magi-2/text-to-video
        // Docs: https://fal.ai/models/sand-ai/magi-2/text-to-video/api
        textToVideo: sandAiMagi2TextToVideo,
      },
    },
    kling: {
      v4: {
        // POST https://fal.run/kling/v4/text-to-video
        // Docs: https://fal.ai/models/kling/v4/text-to-video/api
        textToVideo: klingV4TextToVideo,
        videoToVideo: {
          // POST https://fal.run/kling/v4/video-to-video/edit
          // Docs: https://fal.ai/models/kling/v4/video-to-video/edit/api
          edit: klingV4VideoToVideoEdit,
        },
        // POST https://fal.run/kling/v4/reference-to-video
        // Docs: https://fal.ai/models/kling/v4/reference-to-video/api
        referenceToVideo: klingV4ReferenceToVideo,
        // POST https://fal.run/kling/v4/image-to-video
        // Docs: https://fal.ai/models/kling/v4/image-to-video/api
        imageToVideo: klingV4ImageToVideo,
        flash: {
          // POST https://fal.run/kling/v4/flash/image-to-video
          // Docs: https://fal.ai/models/kling/v4/flash/image-to-video/api
          imageToVideo: jsonBody<
            FalKlingV4FlashImageToVideoRequest,
            FalKlingV4FlashImageToVideoResponse
          >(
            "POST",
            "/kling/v4/flash/image-to-video",
            FalKlingV4FlashImageToVideoRequestSchema,
            { base: runBaseURL }
          ),
          // POST https://fal.run/kling/v4/flash/text-to-video
          // Docs: https://fal.ai/models/kling/v4/flash/text-to-video/api
          textToVideo: jsonBody<
            FalKlingV4FlashTextToVideoRequest,
            FalKlingV4FlashTextToVideoResponse
          >(
            "POST",
            "/kling/v4/flash/text-to-video",
            FalKlingV4FlashTextToVideoRequestSchema,
            { base: runBaseURL }
          ),
          // POST https://fal.run/kling/v4/flash/reference-to-video
          // Docs: https://fal.ai/models/kling/v4/flash/reference-to-video/api
          referenceToVideo: jsonBody<
            FalKlingV4FlashReferenceToVideoRequest,
            FalKlingV4FlashReferenceToVideoResponse
          >(
            "POST",
            "/kling/v4/flash/reference-to-video",
            FalKlingV4FlashReferenceToVideoRequestSchema,
            { base: runBaseURL }
          ),
          // POST https://fal.run/kling/v4/flash/video-to-video
          // Docs: https://fal.ai/models/kling/v4/flash/video-to-video/api
          videoToVideo: jsonBody<
            FalKlingV4FlashVideoToVideoRequest,
            FalKlingV4FlashVideoToVideoResponse
          >(
            "POST",
            "/kling/v4/flash/video-to-video",
            FalKlingV4FlashVideoToVideoRequestSchema,
            { base: runBaseURL }
          ),
        },
        // POST https://fal.run/kling/v4/image-to-image
        // Docs: https://fal.ai/models/kling/v4/image-to-image/api
        imageToImage: klingV4ImageToImage,
        // POST https://fal.run/kling/v4/long-image
        // Docs: https://fal.ai/models/kling/v4/long-image/api
        longImage: klingV4LongImage,
        // POST https://fal.run/kling/v4/text-to-image
        // Docs: https://fal.ai/models/kling/v4/text-to-image/api
        textToImage: klingV4TextToImage,
      },
      v4p5Preview: {
        // POST https://fal.run/kling/v4.5-preview/reference-to-video
        // Docs: https://fal.ai/models/kling/v4.5-preview/reference-to-video/api
        referenceToVideo: klingV4p5PreviewReferenceToVideo,
      },
    },
    heygen: {
      v2: {
        // POST https://fal.run/fal-ai/heygen/v2/video-agent
        // Docs: https://fal.ai/models/fal-ai/heygen/v2/video-agent/api
        videoAgent: heygenV2VideoAgent,
        translate: {
          // POST https://fal.run/fal-ai/heygen/v2/translate/speed
          // Docs: https://fal.ai/models/fal-ai/heygen/v2/translate/speed/api
          speed: heygenV2TranslateSpeed,
          // POST https://fal.run/fal-ai/heygen/v2/translate/precision
          // Docs: https://fal.ai/models/fal-ai/heygen/v2/translate/precision/api
          precision: heygenV2TranslatePrecision,
        },
      },
      v3: {
        // POST https://fal.run/fal-ai/heygen/v3/filler-word-removal
        // Docs: https://fal.ai/models/fal-ai/heygen/v3/filler-word-removal/api
        fillerWordRemoval: heygenV3FillerWordRemoval,
        // POST https://fal.run/fal-ai/heygen/v3/video-agent
        // Docs: https://fal.ai/models/fal-ai/heygen/v3/video-agent/api
        videoAgent: heygenV3VideoAgent,
        lipsync: {
          // POST https://fal.run/fal-ai/heygen/v3/lipsync/speed
          // Docs: https://fal.ai/models/fal-ai/heygen/v3/lipsync/speed/api
          speed: heygenV3LipsyncSpeed,
          // POST https://fal.run/fal-ai/heygen/v3/lipsync/precision
          // Docs: https://fal.ai/models/fal-ai/heygen/v3/lipsync/precision/api
          precision: heygenV3LipsyncPrecision,
        },
      },
      avatar5: {
        // POST https://fal.run/fal-ai/heygen/avatar5/digital-twin
        // Docs: https://fal.ai/models/fal-ai/heygen/avatar5/digital-twin/api
        digitalTwin: heygenAvatar5DigitalTwin,
      },
      avatar4: {
        // POST https://fal.run/fal-ai/heygen/avatar4/digital-twin
        // Docs: https://fal.ai/models/fal-ai/heygen/avatar4/digital-twin/api
        digitalTwin: heygenAvatar4DigitalTwin,
        // POST https://fal.run/fal-ai/heygen/avatar4/image-to-video
        // Docs: https://fal.ai/models/fal-ai/heygen/avatar4/image-to-video/api
        imageToVideo: heygenAvatar4ImageToVideo,
      },
      avatar3: {
        // POST https://fal.run/fal-ai/heygen/avatar3/digital-twin
        // Docs: https://fal.ai/models/fal-ai/heygen/avatar3/digital-twin/api
        digitalTwin: heygenAvatar3DigitalTwin,
      },
      heygenVideo: {
        // POST https://fal.run/heygen/heygen-video/text-to-video
        // Docs: https://fal.ai/models/heygen/heygen-video/text-to-video/api
        textToVideo: heygenHeygenVideoTextToVideo,
        // POST https://fal.run/heygen/heygen-video/reference-to-video
        // Docs: https://fal.ai/models/heygen/heygen-video/reference-to-video/api
        referenceToVideo: heygenHeygenVideoReferenceToVideo,
        // POST https://fal.run/heygen/heygen-video/image-to-video
        // Docs: https://fal.ai/models/heygen/heygen-video/image-to-video/api
        imageToVideo: heygenHeygenVideoImageToVideo,
      },
      // POST https://fal.run/heygen/heygen-voice
      // Docs: https://fal.ai/models/heygen/heygen-voice/api
      heygenVoice: Object.assign(heygenHeygenVoice, {
        // POST https://fal.run/heygen/heygen-voice/turbo
        // Docs: https://fal.ai/models/heygen/heygen-voice/turbo/api
        turbo: heygenHeygenVoiceTurbo,
      }),
    },
    pixverse: {
      musicVideo: {
        // POST https://fal.run/pixverse/music-video/vibemv
        // Docs: https://fal.ai/models/pixverse/music-video/vibemv/api
        vibemv: pixverseMusicVideoVibemv,
      },
      v7: {
        // POST https://fal.run/pixverse/v7/text-to-video
        // Docs: https://fal.ai/models/pixverse/v7/text-to-video/api
        textToVideo: pixverseV7TextToVideo,
        // POST https://fal.run/pixverse/v7/image-to-video
        // Docs: https://fal.ai/models/pixverse/v7/image-to-video/api
        imageToVideo: pixverseV7ImageToVideo,
        // POST https://fal.run/pixverse/v7/reference-to-video
        // Docs: https://fal.ai/models/pixverse/v7/reference-to-video/api
        referenceToVideo: pixverseV7ReferenceToVideo,
      },
    },
    pixelcut: {
      // POST https://fal.run/pixelcut/looping-video
      // Docs: https://fal.ai/models/pixelcut/looping-video/api
      loopingVideo: pixelcutLoopingVideo,
    },
    flux3Action: {
      // sig-ok: stylistic dotPath divergence from URL
      // POST https://fal.run/fal-ai/flux-3-action/so101
      // Docs: https://fal.ai/models/fal-ai/flux-3-action/so101/api
      so101: flux3ActionSo101,
    },
    openrouter: {
      router: {
        // POST https://fal.run/openrouter/router/decisions
        // Docs: https://fal.ai/models/openrouter/router/decisions/api
        decisions: openrouterRouterDecisions,
      },
    },
    creatify: {
      // POST https://fal.run/creatify/boreal
      // Docs: https://fal.ai/models/creatify/boreal/api
      boreal: creatifyBoreal,
    },
    veed: {
      // POST https://fal.run/veed/clean-audio
      // Docs: https://fal.ai/models/veed/clean-audio/api
      cleanAudio: veedCleanAudio,
    },
    // sig-ok: stylistic dotPath divergence from URL
    // POST https://fal.run/fal-ai/flux-2-flex
    // Docs: https://fal.ai/models/fal-ai/flux-2-flex/api
    flux2Flex,
    krea: {
      v3: {
        // POST https://fal.run/krea/v3/edit
        // Docs: https://fal.ai/models/krea/v3/edit/api
        edit: kreaV3Edit,
        // POST https://fal.run/krea/v3/text-to-image
        // Docs: https://fal.ai/models/krea/v3/text-to-image/api
        textToImage: kreaV3TextToImage,
      },
    },
    kandinsky6Pro: {
      // sig-ok: stylistic dotPath divergence from URL
      // POST https://fal.run/fal-ai/kandinsky6-pro/image-to-video
      // Docs: https://fal.ai/models/fal-ai/kandinsky6-pro/image-to-video/api
      imageToVideo: kandinsky6ProImageToVideo,
      // sig-ok: stylistic dotPath divergence from URL
      // POST https://fal.run/fal-ai/kandinsky6-pro/text-to-video
      // Docs: https://fal.ai/models/fal-ai/kandinsky6-pro/text-to-video/api
      textToVideo: kandinsky6ProTextToVideo,
    },
    kandinsky6Lite: {
      // sig-ok: stylistic dotPath divergence from URL
      // POST https://fal.run/fal-ai/kandinsky6-lite/image-to-video
      // Docs: https://fal.ai/models/fal-ai/kandinsky6-lite/image-to-video/api
      imageToVideo: kandinsky6LiteImageToVideo,
      // sig-ok: stylistic dotPath divergence from URL
      // POST https://fal.run/fal-ai/kandinsky6-lite/text-to-video
      // Docs: https://fal.ai/models/fal-ai/kandinsky6-lite/text-to-video/api
      textToVideo: kandinsky6LiteTextToVideo,
    },
    // sig-ok: stylistic dotPath divergence from URL
    // POST https://fal.run/fal-ai/kandinsky6-vsr
    // Docs: https://fal.ai/models/fal-ai/kandinsky6-vsr/api
    kandinsky6Vsr,
    vidu: {
      q4: {
        // sig-ok: stylistic dotPath divergence from URL
        // POST https://fal.run/fal-ai/vidu/q4/reference-to-video
        // Docs: https://fal.ai/models/fal-ai/vidu/q4/reference-to-video/api
        referenceToVideo: viduQ4ReferenceToVideo,
        // sig-ok: stylistic dotPath divergence from URL
        // POST https://fal.run/fal-ai/vidu/q4/image-to-video
        // Docs: https://fal.ai/models/fal-ai/vidu/q4/image-to-video/api
        imageToVideo: viduQ4ImageToVideo,
      },
    },
    nanoBanana3: {
      // sig-ok: stylistic dotPath divergence from URL
      // POST https://fal.run/google/nano-banana-3
      // Docs: https://fal.ai/models/google/nano-banana-3/api
      textToImage: nanoBanana3TextToImage,
      // sig-ok: stylistic dotPath divergence from URL
      // POST https://fal.run/google/nano-banana-3/edit
      // Docs: https://fal.ai/models/google/nano-banana-3/edit/api
      edit: nanoBanana3Edit,
      // sig-ok: stylistic dotPath divergence from URL
      // POST https://fal.run/google/nano-banana-3/upsample
      // Docs: https://fal.ai/models/google/nano-banana-3/upsample/api
      upsample: nanoBanana3Upsample,
      // sig-ok: stylistic dotPath divergence from URL
      // POST https://fal.run/google/nano-banana-3/segment
      // Docs: https://fal.ai/models/google/nano-banana-3/segment/api
      segment: nanoBanana3Segment,
      // sig-ok: stylistic dotPath divergence from URL
      // POST https://fal.run/google/nano-banana-3/layer-decomposition
      // Docs: https://fal.ai/models/google/nano-banana-3/layer-decomposition/api
      layerDecomposition: nanoBanana3LayerDecomposition,
      // sig-ok: stylistic dotPath divergence from URL
      // POST https://fal.run/google/nano-banana-3/svg-layering
      // Docs: https://fal.ai/models/google/nano-banana-3/svg-layering/api
      svgLayering: nanoBanana3SvgLayering,
      // sig-ok: stylistic dotPath divergence from URL
      // POST https://fal.run/google/nano-banana-3/dense-perception
      // Docs: https://fal.ai/models/google/nano-banana-3/dense-perception/api
      densePerception: nanoBanana3DensePerception,
      // sig-ok: stylistic dotPath divergence from URL
      // POST https://fal.run/google/nano-banana-3/video-to-image
      // Docs: https://fal.ai/models/google/nano-banana-3/video-to-image/api
      videoToImage: nanoBanana3VideoToImage,
    },
    nanoBanana2p1: {
      // sig-ok: stylistic dotPath divergence from URL
      // POST https://fal.run/google/nano-banana-2.1/edit
      // Docs: https://fal.ai/models/google/nano-banana-2.1/edit/api
      edit: nanoBanana2p1Edit,
      // sig-ok: stylistic dotPath divergence from URL
      // POST https://fal.run/google/nano-banana-2.1
      // Docs: https://fal.ai/models/google/nano-banana-2.1/api
      textToImage: nanoBanana2p1TextToImage,
    },
    mureka: {
      api: {
        generate: {
          // POST https://fal.run/mureka/api/generate/lyrics
          // Docs: https://fal.ai/models/mureka/api/generate/lyrics/api
          lyrics: murekaApiGenerateLyrics,
          // POST https://fal.run/mureka/api/generate/instrumental
          // Docs: https://fal.ai/models/mureka/api/generate/instrumental/api
          instrumental: murekaApiGenerateInstrumental,
          // POST https://fal.run/mureka/api/generate/song
          // Docs: https://fal.ai/models/mureka/api/generate/song/api
          song: murekaApiGenerateSong,
          // POST https://fal.run/mureka/api/generate/podcast
          // Docs: https://fal.ai/models/mureka/api/generate/podcast/api
          podcast: murekaApiGeneratePodcast,
        },
      },
    },
    mireloAi: {
      sfx2p0: {
        // sig-ok: stylistic dotPath divergence from URL
        // POST https://fal.run/mirelo-ai/sfx2.0/text-to-audio
        // Docs: https://fal.ai/models/mirelo-ai/sfx2.0/text-to-audio/api
        textToAudio: mireloAiSfx2p0TextToAudio,
        // sig-ok: stylistic dotPath divergence from URL
        // POST https://fal.run/mirelo-ai/sfx2.0/video-to-audio
        // Docs: https://fal.ai/models/mirelo-ai/sfx2.0/video-to-audio/api
        videoToAudio: mireloAiSfx2p0VideoToAudio,
        // sig-ok: stylistic dotPath divergence from URL
        // POST https://fal.run/mirelo-ai/sfx2.0/video-to-video
        // Docs: https://fal.ai/models/mirelo-ai/sfx2.0/video-to-video/api
        videoToVideo: mireloAiSfx2p0VideoToVideo,
      },
    },
    // sig-ok: stylistic dotPath divergence from URL
    // POST https://fal.run/fal-ai/marigold-v2
    // Docs: https://fal.ai/models/fal-ai/marigold-v2/api
    marigoldV2,
    luma: {
      agent: {
        ray: {
          v3p2: {
            // sig-ok: stylistic dotPath divergence from URL
            // POST https://fal.run/luma/agent/ray/v3.2/text-to-video
            // Docs: https://fal.ai/models/luma/agent/ray/v3.2/text-to-video/api
            textToVideo: lumaAgentRayV3p2TextToVideo,
            // sig-ok: stylistic dotPath divergence from URL
            // POST https://fal.run/luma/agent/ray/v3.2/image-to-video
            // Docs: https://fal.ai/models/luma/agent/ray/v3.2/image-to-video/api
            imageToVideo: lumaAgentRayV3p2ImageToVideo,
            // sig-ok: stylistic dotPath divergence from URL
            // POST https://fal.run/luma/agent/ray/v3.2/video-to-video
            // Docs: https://fal.ai/models/luma/agent/ray/v3.2/video-to-video/api
            videoToVideo: lumaAgentRayV3p2VideoToVideo,
            // sig-ok: stylistic dotPath divergence from URL
            // POST https://fal.run/luma/agent/ray/v3.2/reframe
            // Docs: https://fal.ai/models/luma/agent/ray/v3.2/reframe/api
            reframe: lumaAgentRayV3p2Reframe,
          },
        },
      },
    },
    nvidia: {
      cosmos3Super: {
        // POST https://fal.run/nvidia/cosmos-3-super/text-to-image
        // Docs: https://fal.ai/models/nvidia/cosmos-3-super/text-to-image/api
        textToImage: nvidiaCosmos3SuperTextToImage,
        // POST https://fal.run/nvidia/cosmos-3-super/image-to-video
        // Docs: https://fal.ai/models/nvidia/cosmos-3-super/image-to-video/api
        imageToVideo: nvidiaCosmos3SuperImageToVideo,
      },
    },
    microsoft: {
      // sig-ok: stylistic dotPath divergence from URL
      // POST https://fal.run/microsoft/mai-image-2.5-pro
      // Docs: https://fal.ai/models/microsoft/mai-image-2.5-pro/api
      maiImage2p5Pro: microsoftMaiImage2p5Pro,
      maiImage2p7: {
        // sig-ok: stylistic dotPath divergence from URL
        // POST https://fal.run/microsoft/mai-image-2.7/edit
        // Docs: https://fal.ai/models/microsoft/mai-image-2.7/edit/api
        edit: microsoftMaiImage2p7Edit,
        // sig-ok: stylistic dotPath divergence from URL
        // POST https://fal.run/microsoft/mai-image-2.7/text-to-image
        // Docs: https://fal.ai/models/microsoft/mai-image-2.7/text-to-image/api
        textToImage: microsoftMaiImage2p7TextToImage,
        flash: {
          // sig-ok: stylistic dotPath divergence from URL
          // POST https://fal.run/microsoft/mai-image-2.7/flash/edit
          // Docs: https://fal.ai/models/microsoft/mai-image-2.7/flash/edit/api
          edit: microsoftMaiImage2p7FlashEdit,
          // sig-ok: stylistic dotPath divergence from URL
          // POST https://fal.run/microsoft/mai-image-2.7/flash/text-to-image
          // Docs: https://fal.ai/models/microsoft/mai-image-2.7/flash/text-to-image/api
          textToImage: jsonBody<
            FalMicrosoftMaiImage2p7FlashTextToImageRequest,
            FalMicrosoftMaiImage2p7FlashTextToImageResponse
          >(
            "POST",
            "/microsoft/mai-image-2.7/flash/text-to-image",
            FalMicrosoftMaiImage2p7FlashTextToImageRequestSchema,
            { base: runBaseURL }
          ),
        },
      },
      maiTranscribe2: {
        // POST https://fal.run/microsoft/mai-transcribe-2/speech-to-text
        // Docs: https://fal.ai/models/microsoft/mai-transcribe-2/speech-to-text/api
        speechToText: microsoftMaiTranscribe2SpeechToText,
      },
    },
    openai: {
      // POST https://fal.run/openai/gpt-image-2
      // Docs: https://fal.ai/models/openai/gpt-image-2/api
      gptImage2: Object.assign(openaiGptImage2, {
        // POST https://fal.run/openai/gpt-image-2/edit
        // Docs: https://fal.ai/models/openai/gpt-image-2/edit/api
        edit: openaiGptImage2Edit,
      }),
      gptImage2p5: {
        flare: {
          // sig-ok: stylistic dotPath divergence from URL
          // POST https://fal.run/openai/gpt-image-2.5/flare/text-to-image
          // Docs: https://fal.ai/models/openai/gpt-image-2.5/flare/text-to-image/api
          textToImage: openaiGptImage2p5FlareTextToImage,
          // sig-ok: stylistic dotPath divergence from URL
          // POST https://fal.run/openai/gpt-image-2.5/flare/edit
          // Docs: https://fal.ai/models/openai/gpt-image-2.5/flare/edit/api
          edit: openaiGptImage2p5FlareEdit,
        },
        sunburst: {
          // sig-ok: stylistic dotPath divergence from URL
          // POST https://fal.run/openai/gpt-image-2.5/sunburst/text-to-image
          // Docs: https://fal.ai/models/openai/gpt-image-2.5/sunburst/text-to-image/api
          textToImage: openaiGptImage2p5SunburstTextToImage,
          // sig-ok: stylistic dotPath divergence from URL
          // POST https://fal.run/openai/gpt-image-2.5/sunburst/edit
          // Docs: https://fal.ai/models/openai/gpt-image-2.5/sunburst/edit/api
          edit: openaiGptImage2p5SunburstEdit,
        },
      },
      gptImage2p6: {
        sunburst: {
          // sig-ok: stylistic dotPath divergence from URL
          // POST https://fal.run/openai/gpt-image-2.6/sunburst/text-to-image
          // Docs: https://fal.ai/models/openai/gpt-image-2.6/sunburst/text-to-image/api
          textToImage: openaiGptImage2p6SunburstTextToImage,
          // sig-ok: stylistic dotPath divergence from URL
          // POST https://fal.run/openai/gpt-image-2.6/sunburst/edit
          // Docs: https://fal.ai/models/openai/gpt-image-2.6/sunburst/edit/api
          edit: openaiGptImage2p6SunburstEdit,
        },
        flare: {
          // sig-ok: stylistic dotPath divergence from URL
          // POST https://fal.run/openai/gpt-image-2.6/flare/edit
          // Docs: https://fal.ai/models/openai/gpt-image-2.6/flare/edit/api
          edit: openaiGptImage2p6FlareEdit,
          // sig-ok: stylistic dotPath divergence from URL
          // POST https://fal.run/openai/gpt-image-2.6/flare/text-to-image
          // Docs: https://fal.ai/models/openai/gpt-image-2.6/flare/text-to-image/api
          textToImage: openaiGptImage2p6FlareTextToImage,
        },
      },
    },
    meta: {
      museImage: {
        // POST https://fal.run/meta/muse-image/edit
        // Docs: https://fal.ai/models/meta/muse-image/edit/api
        edit: metaMuseImageEdit,
        // POST https://fal.run/meta/muse-image/text-to-image
        // Docs: https://fal.ai/models/meta/muse-image/text-to-image/api
        textToImage: metaMuseImageTextToImage,
      },
      museVideo2: {
        // POST https://fal.run/meta/muse-video-2/text-to-video
        // Docs: https://fal.ai/models/meta/muse-video-2/text-to-video/api
        textToVideo: metaMuseVideo2TextToVideo,
        // POST https://fal.run/meta/muse-video-2/image-to-video
        // Docs: https://fal.ai/models/meta/muse-video-2/image-to-video/api
        imageToVideo: metaMuseVideo2ImageToVideo,
        // POST https://fal.run/meta/muse-video-2/reference-to-video
        // Docs: https://fal.ai/models/meta/muse-video-2/reference-to-video/api
        referenceToVideo: metaMuseVideo2ReferenceToVideo,
        // POST https://fal.run/meta/muse-video-2/video-to-video
        // Docs: https://fal.ai/models/meta/muse-video-2/video-to-video/api
        videoToVideo: metaMuseVideo2VideoToVideo,
        // POST https://fal.run/meta/muse-video-2/continue-video
        // Docs: https://fal.ai/models/meta/muse-video-2/continue-video/api
        continueVideo: metaMuseVideo2ContinueVideo,
      },
    },
    // POST https://fal.run/bria/fibo-edit-1.5/virtual-try-on
    // Docs: https://fal.ai/models/bria/fibo-edit-1.5/virtual-try-on/api
    bria: {
      fibo2: {
        // POST https://fal.run/bria/fibo-2/edit
        // Docs: https://fal.ai/models/bria/fibo-2/edit/api
        edit: briaFibo2Edit,
        // POST https://fal.run/bria/fibo-2/generate
        // Docs: https://fal.ai/models/bria/fibo-2/generate/api
        generate: briaFibo2Generate,
      },
      // POST https://fal.run/bria/guided-remove-background
      // Docs: https://fal.ai/models/bria/guided-remove-background/api
      guidedRemoveBackground: briaGuidedRemoveBackground,
      fiboGen1p5: {
        // sig-ok: stylistic dotPath divergence from URL
        // POST https://fal.run/bria/fibo-gen-1.5/text-to-image
        // Docs: https://fal.ai/models/bria/fibo-gen-1.5/text-to-image/api
        textToImage: briaFiboGen1p5TextToImage,
      },
      fiboEdit1p5: {
        // sig-ok: stylistic dotPath divergence from URL
        // POST https://fal.run/bria/fibo-edit-1.5/expand
        // Docs: https://fal.ai/models/bria/fibo-edit-1.5/expand/api
        expand: briaFiboEdit1p5Expand,
        // sig-ok: stylistic dotPath divergence from URL
        // POST https://fal.run/bria/fibo-edit-1.5/edit
        // Docs: https://fal.ai/models/bria/fibo-edit-1.5/edit/api
        edit: briaFiboEdit1p5Edit,
        // POST https://fal.run/bria/fibo-edit-1.5/product-holding
        // Docs: https://fal.ai/models/bria/fibo-edit-1.5/product-holding/api
        productHolding: briaFiboEdit1p5ProductHolding,
        virtualTryOn: briaFiboEdit1p5VirtualTryOn,
      },
    },
    // POST https://fal.run/recraft/v4.1/flash/text-to-image
    // Docs: https://fal.ai/models/recraft/v4.1/flash/text-to-image/api
    recraft: { v4p1: { flash: { textToImage: recraftV4p1FlashTextToImage } } },
    // POST https://fal.run/tripo3d/p2/text-to-3d
    // Docs: https://fal.ai/models/tripo3d/p2/text-to-3d/api
    tripo3d: {
      p2: {
        // POST https://fal.run/tripo3d/p2/image-to-3d
        // Docs: https://fal.ai/models/tripo3d/p2/image-to-3d/api
        imageTo3d: tripo3dP2ImageTo3d,
        textTo3d: tripo3dP2TextTo3d,
      },
    },
    // POST https://fal.run/google/gemini-3.8-flash-tts
    // Docs: https://fal.ai/models/google/gemini-3.8-flash-tts/api
    google: {
      // POST https://fal.run/google/lyria-3.5
      // Docs: https://fal.ai/models/google/lyria-3.5/api
      lyria3p5: googleLyria3p5,
      // POST https://fal.run/google/gemini-3.8-flash-lite-tts
      // Docs: https://fal.ai/models/google/gemini-3.8-flash-lite-tts/api
      gemini3p8FlashLiteTts: googleGemini3p8FlashLiteTts,
      gemini3p8FlashTts: googleGemini3p8FlashTts,
    },
    // POST https://fal.run/elevenlabs/tts/eleven-v4-turbo
    // Docs: https://fal.ai/models/elevenlabs/tts/eleven-v4-turbo/api
    elevenlabs: {
      music: {
        // POST https://fal.run/elevenlabs/music/v2
        // Docs: https://fal.ai/models/elevenlabs/music/v2/api
        v2: elevenlabsMusicV2,
        // sig-ok: stylistic dotPath divergence from URL
        // POST https://fal.run/elevenlabs/music/v2.5
        // Docs: https://fal.ai/models/elevenlabs/music/v2.5/api
        v2p5: elevenlabsMusicV2p5,
      },
      tts: {
        // POST https://fal.run/elevenlabs/tts/eleven-v4
        // Docs: https://fal.ai/models/elevenlabs/tts/eleven-v4/api
        elevenV4: elevenlabsTtsElevenV4,
        elevenV4Turbo: elevenlabsTtsElevenV4Turbo,
      },
    },
    ideogram: {
      vector: {
        // POST https://fal.run/ideogram/vector/image-to-vector
        // Docs: https://fal.ai/models/ideogram/vector/image-to-vector/api
        imageToVector: ideogramVectorImageToVector,
        // POST https://fal.run/ideogram/vector/text-to-vector
        // Docs: https://fal.ai/models/ideogram/vector/text-to-vector/api
        textToVector: ideogramVectorTextToVector,
      },
      v4p5: Object.assign(ideogramV4p5, {
        // POST https://fal.run/ideogram/v4.5/edit
        // Docs: https://fal.ai/models/ideogram/v4.5/edit/api
        edit: ideogramV4p5Edit,
      }),
    },
    alibaba: {
      happyWan: {
        // POST https://fal.run/alibaba/happy-wan/image-to-video
        // Docs: https://fal.ai/models/alibaba/happy-wan/image-to-video/api
        imageToVideo: jsonBody<
          FalAlibabaHappyWanImageToVideoRequest,
          FalAlibabaHappyWanImageToVideoResponse
        >(
          "POST",
          "/alibaba/happy-wan/image-to-video",
          FalAlibabaHappyWanImageToVideoRequestSchema,
          { base: runBaseURL }
        ),
        // POST https://fal.run/alibaba/happy-wan/edit-video
        // Docs: https://fal.ai/models/alibaba/happy-wan/edit-video/api
        editVideo: jsonBody<
          FalAlibabaHappyWanEditVideoRequest,
          FalAlibabaHappyWanImageToVideoResponse
        >(
          "POST",
          "/alibaba/happy-wan/edit-video",
          FalAlibabaHappyWanEditVideoRequestSchema,
          { base: runBaseURL }
        ),
        // POST https://fal.run/alibaba/happy-wan/text-to-video
        // Docs: https://fal.ai/models/alibaba/happy-wan/text-to-video/api
        textToVideo: jsonBody<
          FalAlibabaHappyWanTextToVideoRequest,
          FalAlibabaHappyWanImageToVideoResponse
        >(
          "POST",
          "/alibaba/happy-wan/text-to-video",
          FalAlibabaHappyWanTextToVideoRequestSchema,
          { base: runBaseURL }
        ),
        // POST https://fal.run/alibaba/happy-wan/reference-to-video
        // Docs: https://fal.ai/models/alibaba/happy-wan/reference-to-video/api
        referenceToVideo: jsonBody<
          FalAlibabaHappyWanReferenceToVideoRequest,
          FalAlibabaHappyWanImageToVideoResponse
        >(
          "POST",
          "/alibaba/happy-wan/reference-to-video",
          FalAlibabaHappyWanReferenceToVideoRequestSchema,
          { base: runBaseURL }
        ),
        // POST https://fal.run/alibaba/happy-wan/extend-video
        // Docs: https://fal.ai/models/alibaba/happy-wan/extend-video/api
        extendVideo: jsonBody<
          FalAlibabaHappyWanExtendVideoRequest,
          FalAlibabaHappyWanImageToVideoResponse
        >(
          "POST",
          "/alibaba/happy-wan/extend-video",
          FalAlibabaHappyWanExtendVideoRequestSchema,
          { base: runBaseURL }
        ),
        prime: {
          // POST https://fal.run/alibaba/happy-wan/prime/image-to-video
          // Docs: https://fal.ai/models/alibaba/happy-wan/prime/image-to-video/api
          imageToVideo: jsonBody<
            FalAlibabaHappyWanPrimeImageToVideoRequest,
            FalAlibabaHappyWanImageToVideoResponse
          >(
            "POST",
            "/alibaba/happy-wan/prime/image-to-video",
            FalAlibabaHappyWanPrimeImageToVideoRequestSchema,
            { base: runBaseURL }
          ),
          // POST https://fal.run/alibaba/happy-wan/prime/edit-video
          // Docs: https://fal.ai/models/alibaba/happy-wan/prime/edit-video/api
          editVideo: jsonBody<
            FalAlibabaHappyWanPrimeEditVideoRequest,
            FalAlibabaHappyWanImageToVideoResponse
          >(
            "POST",
            "/alibaba/happy-wan/prime/edit-video",
            FalAlibabaHappyWanPrimeEditVideoRequestSchema,
            { base: runBaseURL }
          ),
          // POST https://fal.run/alibaba/happy-wan/prime/text-to-video
          // Docs: https://fal.ai/models/alibaba/happy-wan/prime/text-to-video/api
          textToVideo: jsonBody<
            FalAlibabaHappyWanPrimeTextToVideoRequest,
            FalAlibabaHappyWanImageToVideoResponse
          >(
            "POST",
            "/alibaba/happy-wan/prime/text-to-video",
            FalAlibabaHappyWanPrimeTextToVideoRequestSchema,
            { base: runBaseURL }
          ),
          // POST https://fal.run/alibaba/happy-wan/prime/reference-to-video
          // Docs: https://fal.ai/models/alibaba/happy-wan/prime/reference-to-video/api
          referenceToVideo: jsonBody<
            FalAlibabaHappyWanPrimeReferenceToVideoRequest,
            FalAlibabaHappyWanImageToVideoResponse
          >(
            "POST",
            "/alibaba/happy-wan/prime/reference-to-video",
            FalAlibabaHappyWanPrimeReferenceToVideoRequestSchema,
            { base: runBaseURL }
          ),
          // POST https://fal.run/alibaba/happy-wan/prime/extend-video
          // Docs: https://fal.ai/models/alibaba/happy-wan/prime/extend-video/api
          extendVideo: jsonBody<
            FalAlibabaHappyWanPrimeExtendVideoRequest,
            FalAlibabaHappyWanImageToVideoResponse
          >(
            "POST",
            "/alibaba/happy-wan/prime/extend-video",
            FalAlibabaHappyWanPrimeExtendVideoRequestSchema,
            { base: runBaseURL }
          ),
        },
        us: {
          prime: {
            // POST https://fal.run/alibaba/happy-wan/us/prime/image-to-video
            // Docs: https://fal.ai/models/alibaba/happy-wan/us/prime/image-to-video/api
            imageToVideo: jsonBody<
              FalAlibabaHappyWanImageToVideoRequest,
              FalAlibabaHappyWanImageToVideoResponse
            >(
              "POST",
              "/alibaba/happy-wan/us/prime/image-to-video",
              FalAlibabaHappyWanImageToVideoRequestSchema,
              { base: runBaseURL }
            ),
            // POST https://fal.run/alibaba/happy-wan/us/prime/edit-video
            // Docs: https://fal.ai/models/alibaba/happy-wan/us/prime/edit-video/api
            editVideo: jsonBody<
              FalAlibabaHappyWanEditVideoRequest,
              FalAlibabaHappyWanImageToVideoResponse
            >(
              "POST",
              "/alibaba/happy-wan/us/prime/edit-video",
              FalAlibabaHappyWanEditVideoRequestSchema,
              { base: runBaseURL }
            ),
            // POST https://fal.run/alibaba/happy-wan/us/prime/text-to-video
            // Docs: https://fal.ai/models/alibaba/happy-wan/us/prime/text-to-video/api
            textToVideo: jsonBody<
              FalAlibabaHappyWanTextToVideoRequest,
              FalAlibabaHappyWanImageToVideoResponse
            >(
              "POST",
              "/alibaba/happy-wan/us/prime/text-to-video",
              FalAlibabaHappyWanTextToVideoRequestSchema,
              { base: runBaseURL }
            ),
            // POST https://fal.run/alibaba/happy-wan/us/prime/reference-to-video
            // Docs: https://fal.ai/models/alibaba/happy-wan/us/prime/reference-to-video/api
            referenceToVideo: jsonBody<
              FalAlibabaHappyWanReferenceToVideoRequest,
              FalAlibabaHappyWanImageToVideoResponse
            >(
              "POST",
              "/alibaba/happy-wan/us/prime/reference-to-video",
              FalAlibabaHappyWanReferenceToVideoRequestSchema,
              { base: runBaseURL }
            ),
            // POST https://fal.run/alibaba/happy-wan/us/prime/extend-video
            // Docs: https://fal.ai/models/alibaba/happy-wan/us/prime/extend-video/api
            extendVideo: jsonBody<
              FalAlibabaHappyWanExtendVideoRequest,
              FalAlibabaHappyWanImageToVideoResponse
            >(
              "POST",
              "/alibaba/happy-wan/us/prime/extend-video",
              FalAlibabaHappyWanExtendVideoRequestSchema,
              { base: runBaseURL }
            ),
          },
        },
      },
      happyHorse: {
        v1p1: {
          // sig-ok: stylistic dotPath divergence from URL
          // POST https://fal.run/alibaba/happy-horse/v1.1/text-to-video
          // Docs: https://fal.ai/models/alibaba/happy-horse/v1.1/text-to-video/api
          textToVideo: alibabaHappyHorseV1p1TextToVideo,
          // sig-ok: stylistic dotPath divergence from URL
          // POST https://fal.run/alibaba/happy-horse/v1.1/image-to-video
          // Docs: https://fal.ai/models/alibaba/happy-horse/v1.1/image-to-video/api
          imageToVideo: alibabaHappyHorseV1p1ImageToVideo,
          // sig-ok: stylistic dotPath divergence from URL
          // POST https://fal.run/alibaba/happy-horse/v1.1/reference-to-video
          // Docs: https://fal.ai/models/alibaba/happy-horse/v1.1/reference-to-video/api
          referenceToVideo: alibabaHappyHorseV1p1ReferenceToVideo,
        },
        // POST https://fal.run/alibaba/happy-horse/video-edit
        // Docs: https://fal.ai/models/alibaba/happy-horse/video-edit/api
        videoEdit: alibabaHappyHorseVideoEdit,
        // POST https://fal.run/alibaba/happy-horse/text-to-video
        // Docs: https://fal.ai/models/alibaba/happy-horse/text-to-video/api
        textToVideo: alibabaHappyHorseTextToVideo,
        // POST https://fal.run/alibaba/happy-horse/image-to-video
        // Docs: https://fal.ai/models/alibaba/happy-horse/image-to-video/api
        imageToVideo: alibabaHappyHorseImageToVideo,
        // POST https://fal.run/alibaba/happy-horse/reference-to-video
        // Docs: https://fal.ai/models/alibaba/happy-horse/reference-to-video/api
        referenceToVideo: alibabaHappyHorseReferenceToVideo,
      },
      // POST https://fal.run/alibaba/qwen-audio-3-tts
      // Docs: https://fal.ai/models/alibaba/qwen-audio-3-tts/api
      qwenAudio3Tts: alibabaQwenAudio3Tts,
      qwenAudio3p1Tts: {
        // sig-ok: stylistic dotPath divergence from URL
        // POST https://fal.run/alibaba/qwen-audio-3.1-tts/plus
        // Docs: https://fal.ai/models/alibaba/qwen-audio-3.1-tts/plus/api
        plus: alibabaQwenAudio3p1TtsPlus,
      },
      wan3p0: {
        textToVideo: alibabaWan3p0TextToVideo,
        imageToVideo: alibabaWan3p0ImageToVideo,
        referenceToVideo: alibabaWan3p0ReferenceToVideo,
      },
      wan3p0Prime: {
        textToVideo: alibabaWan3p0PrimeTextToVideo,
        imageToVideo: alibabaWan3p0PrimeImageToVideo,
        referenceToVideo: alibabaWan3p0PrimeReferenceToVideo,
      },
      qwenImage3: {
        textToImage: alibabaQwenImage3TextToImage,
        edit: alibabaQwenImage3Edit,
      },
    },
    blackforestlabs: {
      flux3: {
        klein: {
          // POST https://fal.run/blackforestlabs/flux-3/klein/edit-image
          // Docs: https://fal.ai/models/blackforestlabs/flux-3/klein/edit-image/api
          editImage: Object.assign(blackforestlabsFlux3KleinEditImage, {
            // POST https://fal.run/blackforestlabs/flux-3/klein/edit-image/lora
            // Docs: https://fal.ai/models/blackforestlabs/flux-3/klein/edit-image/lora/api
            lora: blackforestlabsFlux3KleinEditImageLora,
          }),
          // POST https://fal.run/blackforestlabs/flux-3/klein/text-to-image
          // Docs: https://fal.ai/models/blackforestlabs/flux-3/klein/text-to-image/api
          textToImage: Object.assign(blackforestlabsFlux3KleinTextToImage, {
            // POST https://fal.run/blackforestlabs/flux-3/klein/text-to-image/lora
            // Docs: https://fal.ai/models/blackforestlabs/flux-3/klein/text-to-image/lora/api
            lora: blackforestlabsFlux3KleinTextToImageLora,
          }),
          base: {
            editImage: {
              // POST https://fal.run/blackforestlabs/flux-3/klein/base/edit-image/lora
              // Docs: https://fal.ai/models/blackforestlabs/flux-3/klein/base/edit-image/lora/api
              lora: blackforestlabsFlux3KleinBaseEditImageLora,
            },
            // POST https://fal.run/blackforestlabs/flux-3/klein/base/trainer
            // Docs: https://fal.ai/models/blackforestlabs/flux-3/klein/base/trainer/api
            trainer: Object.assign(blackforestlabsFlux3KleinBaseTrainer, {
              // POST https://fal.run/blackforestlabs/flux-3/klein/base/trainer/edit
              // Docs: https://fal.ai/models/blackforestlabs/flux-3/klein/base/trainer/edit/api
              edit: blackforestlabsFlux3KleinBaseTrainerEdit,
            }),
            textToImage: {
              // POST https://fal.run/blackforestlabs/flux-3/klein/base/text-to-image/lora
              // Docs: https://fal.ai/models/blackforestlabs/flux-3/klein/base/text-to-image/lora/api
              lora: blackforestlabsFlux3KleinBaseTextToImageLora,
            },
          },
        },
        // POST https://fal.run/blackforestlabs/flux-3/edit-video
        // Docs: https://fal.ai/models/blackforestlabs/flux-3/edit-video/api
        editVideo: blackforestlabsFlux3EditVideo,
        // POST https://fal.run/blackforestlabs/flux-3/text-to-image
        // Docs: https://fal.ai/models/blackforestlabs/flux-3/text-to-image/api
        textToImage: blackforestlabsFlux3TextToImage,
        // POST https://fal.run/blackforestlabs/flux-3/edit-image
        // Docs: https://fal.ai/models/blackforestlabs/flux-3/edit-image/api
        editImage: blackforestlabsFlux3EditImage,
        // POST https://fal.run/blackforestlabs/flux-3/draft-enhance
        // Docs: https://fal.ai/models/blackforestlabs/flux-3/draft-enhance/api
        draftEnhance: blackforestlabsFlux3DraftEnhance,
        extendVideo: Object.assign(blackforestlabsFlux3ExtendVideo, {
          // POST https://fal.run/blackforestlabs/flux-3/extend-video/draft
          // Docs: https://fal.ai/models/blackforestlabs/flux-3/extend-video/draft/api
          draft: blackforestlabsFlux3ExtendVideoDraft,
        }),
        firstLastFrameToVideo: Object.assign(
          blackforestlabsFlux3FirstLastFrameToVideo,
          {
            // POST https://fal.run/blackforestlabs/flux-3/first-last-frame-to-video/draft
            // Docs: https://fal.ai/models/blackforestlabs/flux-3/first-last-frame-to-video/draft/api
            draft: blackforestlabsFlux3FirstLastFrameToVideoDraft,
          }
        ),
        imageToVideo: Object.assign(blackforestlabsFlux3ImageToVideo, {
          // POST https://fal.run/blackforestlabs/flux-3/image-to-video/draft
          // Docs: https://fal.ai/models/blackforestlabs/flux-3/image-to-video/draft/api
          draft: blackforestlabsFlux3ImageToVideoDraft,
        }),
        keyframesToVideo: Object.assign(blackforestlabsFlux3KeyframesToVideo, {
          // POST https://fal.run/blackforestlabs/flux-3/keyframes-to-video/draft
          // Docs: https://fal.ai/models/blackforestlabs/flux-3/keyframes-to-video/draft/api
          draft: blackforestlabsFlux3KeyframesToVideoDraft,
        }),
        textToVideo: Object.assign(blackforestlabsFlux3TextToVideo, {
          // POST https://fal.run/blackforestlabs/flux-3/text-to-video/draft
          // Docs: https://fal.ai/models/blackforestlabs/flux-3/text-to-video/draft/api
          draft: blackforestlabsFlux3TextToVideoDraft,
        }),
      },
      flux3p1: {
        // POST https://fal.run/blackforestlabs/flux-3.1/edit-image
        // Docs: https://fal.ai/models/blackforestlabs/flux-3.1/edit-image/api
        editImage: blackforestlabsFlux3p1EditImage,
        fast: {
          // POST https://fal.run/blackforestlabs/flux-3.1/fast/edit-image
          // Docs: https://fal.ai/models/blackforestlabs/flux-3.1/fast/edit-image/api
          editImage: blackforestlabsFlux3p1FastEditImage,
          // POST https://fal.run/blackforestlabs/flux-3.1/fast/image-to-video
          // Docs: https://fal.ai/models/blackforestlabs/flux-3.1/fast/image-to-video/api
          imageToVideo: blackforestlabsFlux3p1FastImageToVideo,
          // POST https://fal.run/blackforestlabs/flux-3.1/fast/reference-to-video
          // Docs: https://fal.ai/models/blackforestlabs/flux-3.1/fast/reference-to-video/api
          referenceToVideo: blackforestlabsFlux3p1FastReferenceToVideo,
          // POST https://fal.run/blackforestlabs/flux-3.1/fast/text-to-image
          // Docs: https://fal.ai/models/blackforestlabs/flux-3.1/fast/text-to-image/api
          textToImage: blackforestlabsFlux3p1FastTextToImage,
          // POST https://fal.run/blackforestlabs/flux-3.1/fast/text-to-video
          // Docs: https://fal.ai/models/blackforestlabs/flux-3.1/fast/text-to-video/api
          textToVideo: blackforestlabsFlux3p1FastTextToVideo,
        },
        // POST https://fal.run/blackforestlabs/flux-3.1/image-to-video
        // Docs: https://fal.ai/models/blackforestlabs/flux-3.1/image-to-video/api
        imageToVideo: blackforestlabsFlux3p1ImageToVideo,
        // POST https://fal.run/blackforestlabs/flux-3.1/reference-to-video
        // Docs: https://fal.ai/models/blackforestlabs/flux-3.1/reference-to-video/api
        referenceToVideo: blackforestlabsFlux3p1ReferenceToVideo,
        // POST https://fal.run/blackforestlabs/flux-3.1/text-to-image
        // Docs: https://fal.ai/models/blackforestlabs/flux-3.1/text-to-image/api
        textToImage: blackforestlabsFlux3p1TextToImage,
        // POST https://fal.run/blackforestlabs/flux-3.1/text-to-video
        // Docs: https://fal.ai/models/blackforestlabs/flux-3.1/text-to-video/api
        textToVideo: blackforestlabsFlux3p1TextToVideo,
      },
      flux3Max: {
        // POST https://fal.run/blackforestlabs/flux-3-max/image-to-video
        // Docs: https://fal.ai/models/blackforestlabs/flux-3-max/image-to-video/api
        imageToVideo: blackforestlabsFlux3MaxImageToVideo,
        // POST https://fal.run/blackforestlabs/flux-3-max/keyframes-to-video
        // Docs: https://fal.ai/models/blackforestlabs/flux-3-max/keyframes-to-video/api
        keyframesToVideo: blackforestlabsFlux3MaxKeyframesToVideo,
        // POST https://fal.run/blackforestlabs/flux-3-max/text-to-video
        // Docs: https://fal.ai/models/blackforestlabs/flux-3-max/text-to-video/api
        textToVideo: blackforestlabsFlux3MaxTextToVideo,
      },
      fluxVideoUpscale: blackforestlabsFluxVideoUpscale,
    },
    bytedance: {
      seedance2p0: {
        us: {
          // POST https://fal.run/bytedance/seedance-2.0/us/text-to-video
          // Docs: https://fal.ai/models/bytedance/seedance-2.0/us/text-to-video/api
          textToVideo: bytedanceSeedance2p0UsTextToVideo,
          // POST https://fal.run/bytedance/seedance-2.0/us/image-to-video
          // Docs: https://fal.ai/models/bytedance/seedance-2.0/us/image-to-video/api
          imageToVideo: bytedanceSeedance2p0UsImageToVideo,
          // POST https://fal.run/bytedance/seedance-2.0/us/reference-to-video
          // Docs: https://fal.ai/models/bytedance/seedance-2.0/us/reference-to-video/api
          referenceToVideo: bytedanceSeedance2p0UsReferenceToVideo,
        },
        imageToVideo: bytedanceSeedance2p0ImageToVideo,
        textToVideo: bytedanceSeedance2p0TextToVideo,
        referenceToVideo: bytedanceSeedance2p0ReferenceToVideo,
        fast: {
          imageToVideo: bytedanceSeedance2p0FastImageToVideo,
          textToVideo: bytedanceSeedance2p0FastTextToVideo,
          referenceToVideo: bytedanceSeedance2p0FastReferenceToVideo,
        },
        mini: {
          // POST https://fal.run/bytedance/seedance-2.0/mini/image-to-video
          // Docs: https://fal.ai/models/bytedance/seedance-2.0/mini/image-to-video/api
          imageToVideo: bytedanceSeedance2p0MiniImageToVideo,
          // POST https://fal.run/bytedance/seedance-2.0/mini/reference-to-video
          // Docs: https://fal.ai/models/bytedance/seedance-2.0/mini/reference-to-video/api
          referenceToVideo: bytedanceSeedance2p0MiniReferenceToVideo,
          // POST https://fal.run/bytedance/seedance-2.0/mini/text-to-video
          // Docs: https://fal.ai/models/bytedance/seedance-2.0/mini/text-to-video/api
          textToVideo: bytedanceSeedance2p0MiniTextToVideo,
        },
      },
      seedance2p5: {
        us: {
          // POST https://fal.run/bytedance/seedance-2.5/us/text-to-video
          // Docs: https://fal.ai/models/bytedance/seedance-2.5/us/text-to-video/api
          textToVideo: bytedanceSeedance2p5UsTextToVideo,
          // POST https://fal.run/bytedance/seedance-2.5/us/image-to-video
          // Docs: https://fal.ai/models/bytedance/seedance-2.5/us/image-to-video/api
          imageToVideo: bytedanceSeedance2p5UsImageToVideo,
          // POST https://fal.run/bytedance/seedance-2.5/us/reference-to-video
          // Docs: https://fal.ai/models/bytedance/seedance-2.5/us/reference-to-video/api
          referenceToVideo: bytedanceSeedance2p5UsReferenceToVideo,
          draft: {
            // POST https://fal.run/bytedance/seedance-2.5/us/draft/complete
            // Docs: https://fal.ai/models/bytedance/seedance-2.5/us/draft/complete/api
            complete: bytedanceSeedance2p5UsDraftComplete,
          },
        },
        draft: {
          // POST https://fal.run/bytedance/seedance-2.5/draft/complete
          // Docs: https://fal.ai/models/bytedance/seedance-2.5/draft/complete/api
          complete: bytedanceSeedance2p5DraftComplete,
        },
        flash: {
          // POST https://fal.run/bytedance/seedance-2.5/flash/image-to-video
          // Docs: https://fal.ai/models/bytedance/seedance-2.5/flash/image-to-video/api
          imageToVideo: bytedanceSeedance2p5FlashImageToVideo,
          // POST https://fal.run/bytedance/seedance-2.5/flash/reference-to-video
          // Docs: https://fal.ai/models/bytedance/seedance-2.5/flash/reference-to-video/api
          referenceToVideo: bytedanceSeedance2p5FlashReferenceToVideo,
          // POST https://fal.run/bytedance/seedance-2.5/flash/text-to-video
          // Docs: https://fal.ai/models/bytedance/seedance-2.5/flash/text-to-video/api
          textToVideo: bytedanceSeedance2p5FlashTextToVideo,
        },
        imageToVideo: bytedanceSeedance2p5ImageToVideo,
        referenceToVideo: bytedanceSeedance2p5ReferenceToVideo,
        textToVideo: bytedanceSeedance2p5TextToVideo,
      },
      seedance2p6: {
        // POST https://fal.run/bytedance/seedance-2.6/image-to-video
        // Docs: https://fal.ai/models/bytedance/seedance-2.6/image-to-video/api
        imageToVideo: bytedanceSeedance2p6ImageToVideo,
        // POST https://fal.run/bytedance/seedance-2.6/reference-to-video
        // Docs: https://fal.ai/models/bytedance/seedance-2.6/reference-to-video/api
        referenceToVideo: bytedanceSeedance2p6ReferenceToVideo,
        // POST https://fal.run/bytedance/seedance-2.6/text-to-video
        // Docs: https://fal.ai/models/bytedance/seedance-2.6/text-to-video/api
        textToVideo: bytedanceSeedance2p6TextToVideo,
        flash: {
          // POST https://fal.run/bytedance/seedance-2.6/flash/image-to-video
          // Docs: https://fal.ai/models/bytedance/seedance-2.6/flash/image-to-video/api
          imageToVideo: bytedanceSeedance2p6FlashImageToVideo,
          // POST https://fal.run/bytedance/seedance-2.6/flash/reference-to-video
          // Docs: https://fal.ai/models/bytedance/seedance-2.6/flash/reference-to-video/api
          referenceToVideo: bytedanceSeedance2p6FlashReferenceToVideo,
          // POST https://fal.run/bytedance/seedance-2.6/flash/text-to-video
          // Docs: https://fal.ai/models/bytedance/seedance-2.6/flash/text-to-video/api
          textToVideo: bytedanceSeedance2p6FlashTextToVideo,
        },
      },
      seedSpeech: {
        tts: {
          v2: seedSpeechTtsV2,
        },
      },
      seedream: {
        v5: {
          // POST https://fal.run/bytedance/seedream/v5/flash/layerize
          // Docs: https://fal.ai/models/bytedance/seedream/v5/flash/layerize/api
          flash: {
            // POST https://fal.run/bytedance/seedream/v5/flash/text-to-image
            // Docs: https://fal.ai/models/bytedance/seedream/v5/flash/text-to-image/api
            textToImage: bytedanceSeedreamV5FlashTextToImage,
            // POST https://fal.run/bytedance/seedream/v5/flash/edit
            // Docs: https://fal.ai/models/bytedance/seedream/v5/flash/edit/api
            edit: bytedanceSeedreamV5FlashEdit,
            layerize: bytedanceSeedreamV5FlashLayerize,
          },
          lite: {
            edit: seedreamV5LiteEdit,
            textToImage: seedreamV5LiteTextToImage,
          },
          pro: {
            layerize: seedreamV5ProLayerize,
            textToImage: seedreamV5ProTextToImage,
            edit: seedreamV5ProEdit,
          },
        },
        v5p5: {
          // POST https://fal.run/bytedance/seedream/v5.5/edit
          // Docs: https://fal.ai/models/bytedance/seedream/v5.5/edit/api
          edit: seedreamV55Edit,
          // POST https://fal.run/bytedance/seedream/v5.5/layerize
          // Docs: https://fal.ai/models/bytedance/seedream/v5.5/layerize/api
          layerize: seedreamV55Layerize,
          // POST https://fal.run/bytedance/seedream/v5.5/text-to-image
          // Docs: https://fal.ai/models/bytedance/seedream/v5.5/text-to-image/api
          textToImage: seedreamV55TextToImage,
        },
      },
    },
    minimax: {
      h3Max: {
        styles: {
          // sig-ok: 16bit-pixel starts with a digit; spell the number in the identifier
          // POST https://fal.run/minimax/h3-max/styles/16bit-pixel
          // Docs: https://fal.ai/models/minimax/h3-max/styles/16bit-pixel/api
          sixteenBitPixel: minimaxH3MaxStylesSixteenBitPixel,
          // POST https://fal.run/minimax/h3-max/styles/hand-drawn
          // Docs: https://fal.ai/models/minimax/h3-max/styles/hand-drawn/api
          handDrawn: minimaxH3MaxStylesHandDrawn,
          // POST https://fal.run/minimax/h3-max/styles/low-poly
          // Docs: https://fal.ai/models/minimax/h3-max/styles/low-poly/api
          lowPoly: minimaxH3MaxStylesLowPoly,
          // POST https://fal.run/minimax/h3-max/styles/retro-toon-70s
          // Docs: https://fal.ai/models/minimax/h3-max/styles/retro-toon-70s/api
          retroToon70s: minimaxH3MaxStylesRetroToon70s,
          // POST https://fal.run/minimax/h3-max/styles/vhs
          // Docs: https://fal.ai/models/minimax/h3-max/styles/vhs/api
          vhs: minimaxH3MaxStylesVhs,
        },
        lipSync: {
          // POST https://fal.run/minimax/h3-max/lip-sync/image-to-video
          // Docs: https://fal.ai/models/minimax/h3-max/lip-sync/image-to-video/api
          imageToVideo: minimaxH3MaxLipSyncImageToVideo,
        },
        // POST https://fal.run/minimax/h3-max/reframe-video
        // Docs: https://fal.ai/models/minimax/h3-max/reframe-video/api
        reframeVideo: minimaxH3MaxReframeVideo,
        // POST https://fal.run/minimax/h3-max/relight
        // Docs: https://fal.ai/models/minimax/h3-max/relight/api
        relight: minimaxH3MaxRelight,
        // POST https://fal.run/minimax/h3-max/3d-to-video
        // Docs: https://fal.ai/models/minimax/h3-max/3d-to-video/api
        threeDToVideo: minimaxH3MaxThreeDToVideo,
        // POST https://fal.run/minimax/h3-max/reference-to-video
        // Docs: https://fal.ai/models/minimax/h3-max/reference-to-video/api
        referenceToVideo: minimaxH3MaxReferenceToVideo,
        // POST https://fal.run/minimax/h3-max/camera-controls
        // Docs: https://fal.ai/models/minimax/h3-max/camera-controls/api
        cameraControls: minimaxH3MaxCameraControls,
        // POST https://fal.run/minimax/h3-max/text-to-video
        // Docs: https://fal.ai/models/minimax/h3-max/text-to-video/api
        textToVideo: minimaxH3MaxTextToVideo,
        // POST https://fal.run/minimax/h3-max/image-to-video
        // Docs: https://fal.ai/models/minimax/h3-max/image-to-video/api
        imageToVideo: minimaxH3MaxImageToVideo,
        // POST https://fal.run/minimax/h3-max/extend-video
        // Docs: https://fal.ai/models/minimax/h3-max/extend-video/api
        extendVideo: minimaxH3MaxExtendVideo,
        // POST https://fal.run/minimax/h3-max/insert-video
        // Docs: https://fal.ai/models/minimax/h3-max/insert-video/api
        insertVideo: minimaxH3MaxInsertVideo,
        // POST https://fal.run/minimax/h3-max/recast
        // Docs: https://fal.ai/models/minimax/h3-max/recast/api
        recast: minimaxH3MaxRecast,
      },
      h3MaxTurbo: {
        // POST https://fal.run/minimax/h3-max-turbo/text-to-video
        // Docs: https://fal.ai/models/minimax/h3-max-turbo/text-to-video/api
        textToVideo: minimaxH3MaxTurboTextToVideo,
        // POST https://fal.run/minimax/h3-max-turbo/image-to-video
        // Docs: https://fal.ai/models/minimax/h3-max-turbo/image-to-video/api
        imageToVideo: minimaxH3MaxTurboImageToVideo,
        // POST https://fal.run/minimax/h3-max-turbo/extend-video
        // Docs: https://fal.ai/models/minimax/h3-max-turbo/extend-video/api
        extendVideo: minimaxH3MaxTurboExtendVideo,
        // POST https://fal.run/minimax/h3-max-turbo/reference-to-video
        // Docs: https://fal.ai/models/minimax/h3-max-turbo/reference-to-video/api
        referenceToVideo: minimaxH3MaxTurboReferenceToVideo,
      },
      h3: {
        textToVideo: Object.assign(minimaxH3TextToVideo, {
          // POST https://fal.run/minimax/h3/text-to-video/lora
          // Docs: https://fal.ai/models/minimax/h3/text-to-video/lora/api
          lora: minimaxH3TextToVideoLora,
        }),
        imageToVideo: Object.assign(minimaxH3ImageToVideo, {
          // POST https://fal.run/minimax/h3/image-to-video/lora
          // Docs: https://fal.ai/models/minimax/h3/image-to-video/lora/api
          lora: minimaxH3ImageToVideoLora,
        }),
        referenceToVideo: Object.assign(minimaxH3ReferenceToVideo, {
          // POST https://fal.run/minimax/h3/reference-to-video/lora
          // Docs: https://fal.ai/models/minimax/h3/reference-to-video/lora/api
          lora: minimaxH3ReferenceToVideoLora,
        }),
        t2v: {
          // POST https://fal.run/minimax/h3/t2v/trainer
          // Docs: https://fal.ai/models/minimax/h3/t2v/trainer/api
          trainer: minimaxH3T2vTrainer,
        },
        i2v: {
          // POST https://fal.run/minimax/h3/i2v/trainer
          // Docs: https://fal.ai/models/minimax/h3/i2v/trainer/api
          trainer: minimaxH3I2vTrainer,
        },
        flf2v: {
          // POST https://fal.run/minimax/h3/flf2v/trainer
          // Docs: https://fal.ai/models/minimax/h3/flf2v/trainer/api
          trainer: minimaxH3Flf2vTrainer,
        },
        ref2va: {
          // POST https://fal.run/minimax/h3/ref2va/trainer
          // Docs: https://fal.ai/models/minimax/h3/ref2va/trainer/api
          trainer: minimaxH3Ref2vaTrainer,
        },
      },
      music3: minimaxMusic3,
    },
    nanoBananaPro: {
      textToImage: nanoBananaProTextToImage,
      edit: nanoBananaProEdit,
    },
    nanoBanana: {
      textToImage: nanoBananaTextToImage,
      edit: nanoBananaEdit,
    },
    nanoBanana2: {
      textToImage: nanoBanana2TextToImage,
      edit: nanoBanana2Edit,
    },
    nanoBanana2Lite: {
      textToImage: nanoBanana2LiteTextToImage,
      edit: nanoBanana2LiteEdit,
    },
    virtualTryOn,
    topaz: {
      upscale: {
        image: {
          precision: topazUpscaleImagePrecision,
        },
        video: {
          precision: topazUpscaleVideoPrecision,
        },
      },
    },
    geminiOmniFlash,
    qwenImage,
    klingVideo: {
      o3: {
        pro: {
          videoToVideo: {
            // sig-ok: stylistic dotPath divergence from URL
            // POST https://fal.run/fal-ai/kling-video/o3/pro/video-to-video/reference
            // Docs: https://fal.ai/models/fal-ai/kling-video/o3/pro/video-to-video/reference/api
            reference: klingVideoO3ProVideoToVideoReference,
            // sig-ok: stylistic dotPath divergence from URL
            // POST https://fal.run/fal-ai/kling-video/o3/pro/video-to-video/edit
            // Docs: https://fal.ai/models/fal-ai/kling-video/o3/pro/video-to-video/edit/api
            edit: klingVideoO3ProVideoToVideoEdit,
          },
          // sig-ok: stylistic dotPath divergence from URL
          // POST https://fal.run/fal-ai/kling-video/o3/pro/reference-to-video
          // Docs: https://fal.ai/models/fal-ai/kling-video/o3/pro/reference-to-video/api
          referenceToVideo: klingVideoO3ProReferenceToVideo,
          // sig-ok: stylistic dotPath divergence from URL
          // POST https://fal.run/fal-ai/kling-video/o3/pro/image-to-video
          // Docs: https://fal.ai/models/fal-ai/kling-video/o3/pro/image-to-video/api
          imageToVideo: klingVideoO3ProImageToVideo,
          // sig-ok: stylistic dotPath divergence from URL
          // POST https://fal.run/fal-ai/kling-video/o3/pro/text-to-video
          // Docs: https://fal.ai/models/fal-ai/kling-video/o3/pro/text-to-video/api
          textToVideo: klingVideoO3ProTextToVideo,
        },
        standard: {
          // sig-ok: stylistic dotPath divergence from URL
          // POST https://fal.run/fal-ai/kling-video/o3/standard/image-to-video
          // Docs: https://fal.ai/models/fal-ai/kling-video/o3/standard/image-to-video/api
          imageToVideo: klingVideoO3StandardImageToVideo,
        },
      },
      v3: {
        turbo: {
          pro: {
            // sig-ok: stylistic dotPath divergence from URL
            // POST https://fal.run/fal-ai/kling-video/v3/turbo/pro/image-to-video
            // Docs: https://fal.ai/models/fal-ai/kling-video/v3/turbo/pro/image-to-video/api
            imageToVideo: klingVideoV3TurboProImageToVideo,
            // sig-ok: stylistic dotPath divergence from URL
            // POST https://fal.run/fal-ai/kling-video/v3/turbo/pro/text-to-video
            // Docs: https://fal.ai/models/fal-ai/kling-video/v3/turbo/pro/text-to-video/api
            textToVideo: klingVideoV3TurboProTextToVideo,
          },
          standard: {
            // sig-ok: stylistic dotPath divergence from URL
            // POST https://fal.run/fal-ai/kling-video/v3/turbo/standard/image-to-video
            // Docs: https://fal.ai/models/fal-ai/kling-video/v3/turbo/standard/image-to-video/api
            imageToVideo: klingVideoV3TurboStandardImageToVideo,
            // sig-ok: stylistic dotPath divergence from URL
            // POST https://fal.run/fal-ai/kling-video/v3/turbo/standard/text-to-video
            // Docs: https://fal.ai/models/fal-ai/kling-video/v3/turbo/standard/text-to-video/api
            textToVideo: klingVideoV3TurboStandardTextToVideo,
          },
        },
        pro: {
          imageToVideo: klingVideoV3ProImageToVideo,
          textToVideo: klingVideoV3ProTextToVideo,
        },
        standard: {
          imageToVideo: klingVideoV3StandardImageToVideo,
          textToVideo: klingVideoV3StandardTextToVideo,
        },
      },
      o3p4k: {
        imageToVideo: klingVideoO3p4kImageToVideo,
        referenceToVideo: klingVideoO3p4kReferenceToVideo,
        textToVideo: klingVideoO3p4kTextToVideo,
      },
    },
    meshy: {
      v6Lite: {
        // POST https://fal.run/meshy/v6-lite/retexture
        // Docs: https://fal.ai/models/meshy/v6-lite/retexture/api
        retexture: meshyV6LiteRetexture,
      },
      // POST https://fal.run/meshy/v7.1/text-to-3d
      // Docs: https://fal.ai/models/meshy/v7.1/text-to-3d/api
      v7p1: {
        // POST https://fal.run/meshy/v7.1/multi-image-to-3d
        // Docs: https://fal.ai/models/meshy/v7.1/multi-image-to-3d/api
        multiImageTo3d: meshyV7p1MultiImageTo3d,
        // POST https://fal.run/meshy/v7.1/image-to-3d
        // Docs: https://fal.ai/models/meshy/v7.1/image-to-3d/api
        imageTo3d: meshyV7p1ImageTo3d,
        textTo3d: meshyV7p1TextTo3d,
      },
      v7: {
        imageTo3d: meshyV7ImageTo3d,
      },
    },
    lightricks: {
      ltx2p5: {
        audioToVideo: {
          // POST https://fal.run/lightricks/ltx-2.5/audio-to-video/fast
          // Docs: https://fal.ai/models/lightricks/ltx-2.5/audio-to-video/fast/api
          fast: lightricksLtx2p5AudioToVideoFast,
          // POST https://fal.run/lightricks/ltx-2.5/audio-to-video/pro
          // Docs: https://fal.ai/models/lightricks/ltx-2.5/audio-to-video/pro/api
          pro: lightricksLtx2p5AudioToVideoPro,
        },
        textToVideo: {
          // POST https://fal.run/lightricks/ltx-2.5/text-to-video/pro
          // Docs: https://fal.ai/models/lightricks/ltx-2.5/text-to-video/pro/api
          pro: lightricksLtx2p5TextToVideoPro,
          // POST https://fal.run/lightricks/ltx-2.5/text-to-video/fast
          // Docs: https://fal.ai/models/lightricks/ltx-2.5/text-to-video/fast/api
          fast: lightricksLtx2p5TextToVideoFast,
        },
        imageToVideo: {
          pro: lightricksLtx2p5ImageToVideoPro,
          fast: lightricksLtx2p5ImageToVideoFast,
        },
      },
    },
    gptImage1p5,
    hunyuan: {
      v3: {
        instructEdit: hunyuanImageV3InstructEdit,
      },
    },
    veo3p1: {
      textToVideo: veo3p1TextToVideo,
      imageToVideo: veo3p1ImageToVideo,
    },
    falAi: {
      elevenlabs: {
        speechToText: {
          scribeV2: elevenlabsSpeechToTextScribeV2,
        },
        // POST https://fal.run/fal-ai/elevenlabs/music
        // Docs: https://fal.ai/models/fal-ai/elevenlabs/music/api
        music: falAiElevenlabsMusic,
      },
      lyria3: {
        // POST https://fal.run/fal-ai/lyria3/pro
        // Docs: https://fal.ai/models/fal-ai/lyria3/pro/api
        pro: falAiLyria3Pro,
      },
      minimaxMusic: {
        // sig-ok: stylistic dotPath divergence from URL
        // POST https://fal.run/fal-ai/minimax-music/v2.5
        // Docs: https://fal.ai/models/fal-ai/minimax-music/v2.5/api
        v2p5: falAiMinimaxMusicV2p5,
      },
    },
    wan: {
      v2p7: {
        textToImage: wanV2p7TextToImage,
        edit: wanV2p7Edit,
        textToVideo: wanV2p7TextToVideo,
        imageToVideo: wanV2p7ImageToVideo,
        referenceToVideo: wanV2p7ReferenceToVideo,
        editVideo: wanV2p7EditVideo,
        pro: {
          textToImage: wanV2p7ProTextToImage,
          edit: wanV2p7ProEdit,
        },
      },
    },
    xai: {
      // POST https://fal.run/xai/grok-voice
      // Docs: https://fal.ai/models/xai/grok-voice/api
      grokVoice: xaiGrokVoice,
      grokImagineImage: xaiGrokImagineImage,
      grokImagineVideo: {
        imageToVideo: xaiGrokImagineVideoImageToVideo,
        referenceToVideo: xaiGrokImagineVideoReferenceToVideo,
        extendVideo: xaiGrokImagineVideoExtendVideo,
        editVideo: xaiGrokImagineVideoEditVideo,
        v1p5: {
          // POST https://fal.run/xai/grok-imagine-video/v1.5/image-to-video
          // Docs: https://fal.ai/models/xai/grok-imagine-video/v1.5/image-to-video/api
          imageToVideo: xaiGrokImagineVideoV1p5ImageToVideo,
          // POST https://fal.run/xai/grok-imagine-video/v1.5/text-to-video
          // Docs: https://fal.ai/models/xai/grok-imagine-video/v1.5/text-to-video/api
          textToVideo: xaiGrokImagineVideoV1p5TextToVideo,
          lite: {
            // POST https://fal.run/xai/grok-imagine-video/v1.5/lite/image-to-video
            // Docs: https://fal.ai/models/xai/grok-imagine-video/v1.5/lite/image-to-video/api
            imageToVideo: xaiGrokImagineVideoV1p5LiteImageToVideo,
            // POST https://fal.run/xai/grok-imagine-video/v1.5/lite/text-to-video
            // Docs: https://fal.ai/models/xai/grok-imagine-video/v1.5/lite/text-to-video/api
            textToVideo: xaiGrokImagineVideoV1p5LiteTextToVideo,
          },
          referenceToVideo: xaiGrokImagineVideoV1p5ReferenceToVideo,
        },
      },
    },
  };

  const queue = {
    // sig-ok: stylistic dotPath divergence from URL
    // POST https://queue.fal.run/{endpoint_id}{query}
    // Docs: https://fal.ai/docs/inference-api/queue/submit
    submit: Object.assign(
      async function submit(
        params: FalQueueSubmitParams,
        signal?: AbortSignal
      ): Promise<FalQueueSubmitResponse> {
        const { endpoint_id } = params;
        const headers: Record<string, string> = {};
        if (params.priority) {
          headers["X-Fal-Queue-Priority"] = params.priority;
        }
        if (params.timeout !== undefined) {
          headers["X-Fal-Request-Timeout"] = String(params.timeout);
        }
        if (params.no_retry) {
          headers["X-Fal-No-Retry"] = "1";
        }
        if (params.runner_hint) {
          headers["X-Fal-Runner-Hint"] = params.runner_hint;
        }
        if (params.store_io) {
          headers["X-Fal-Store-IO"] = params.store_io;
        }
        if (params.object_lifecycle_preference) {
          headers["X-Fal-Object-Lifecycle-Preference"] =
            params.object_lifecycle_preference;
        }

        const query = params.webhook
          ? `?fal_webhook=${encodeURIComponent(params.webhook)}`
          : "";

        return makeRequest<FalQueueSubmitResponse>(
          "POST",
          `/${endpoint_id}${query}`,
          params.input,
          signal,
          headers,
          queueBaseURL
        );
      },
      {
        schema: FalQueueSubmitRequestSchema,
      }
    ),

    // sig-ok: stylistic dotPath divergence from URL
    // GET https://queue.fal.run/{endpoint_id}/requests/{request_id}/status
    // Docs: https://fal.ai/docs/inference-api/queue/status
    status: async function status(
      params: FalQueueStatusParams,
      signal?: AbortSignal
    ): Promise<FalQueueStatusResponse> {
      const { endpoint_id, request_id } = params;
      const queryParams: Record<string, unknown> = {};
      if (params.logs) {
        queryParams.logs = "1";
      }
      return makeRequest<FalQueueStatusResponse>(
        "GET",
        `/${endpoint_id}/requests/${request_id}/status`,
        Object.keys(queryParams).length > 0 ? queryParams : undefined,
        signal,
        undefined,
        queueBaseURL
      );
    },

    // sig-ok: stylistic dotPath divergence from URL
    // GET https://queue.fal.run/{endpoint_id}/requests/{request_id}
    // Docs: https://fal.ai/docs/inference-api/queue/result
    result: async function result(
      params: FalQueueResultParams,
      signal?: AbortSignal
    ): Promise<FalQueueResultResponse> {
      const { endpoint_id, request_id } = params;
      return makeRequest<FalQueueResultResponse>(
        "GET",
        `/${endpoint_id}/requests/${request_id}`,
        undefined,
        signal,
        undefined,
        queueBaseURL
      );
    },
  };

  function buildLogsQueryParams(params?: object): Record<string, unknown> {
    if (!params) return {};
    const query: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined) {
        query[key] = value;
      }
    }
    return query;
  }

  const serverless = {
    logs: {
      // sig-ok: stylistic dotPath divergence from URL
      // POST https://api.fal.ai/v1/serverless/logs/stream
      // Docs: https://docs.fal.ai
      stream: Object.assign(
        async function stream(
          params?: FalLogsStreamParams,
          body?: FalLabelFilter[],
          signal?: AbortSignal
        ): Promise<AsyncIterable<FalLogEntry>> {
          const res = await makeStreamPostWithQuery(
            "/serverless/logs/stream",
            buildLogsQueryParams(params),
            body,
            signal
          );
          return sseToIterable<FalLogEntry>(res);
        },
        {
          schema: FalLogsStreamRequestSchema,
        }
      ),
    },

    files: {
      // GET https://api.fal.ai/v1/serverless/files/list
      // Docs: https://fal.ai/docs/platform-apis/v1/serverless/files/list
      list: async function list(
        params?: FalFilesListParams,
        signal?: AbortSignal
      ): Promise<FalFileItem[]> {
        if (!params?.dir) {
          return makeRequest<FalFileItem[]>(
            "GET",
            "/serverless/files/list",
            undefined,
            signal
          );
        }
        return makeRequest<FalFileItem[]>(
          "GET",
          `/serverless/files/list/${params.dir}`,
          undefined,
          signal
        );
      },

      // sig-ok: stylistic dotPath divergence from URL
      // POST https://api.fal.ai/v1/serverless/files/file/url/{param}
      // Docs: https://docs.fal.ai
      uploadUrl: Object.assign(
        async function uploadUrl(
          params: FalFilesUploadUrlParams,
          signal?: AbortSignal
        ): Promise<boolean> {
          return makeRequest<boolean>(
            "POST",
            `/serverless/files/file/url/${params.file}`,
            { url: params.url },
            signal
          );
        },
        {
          schema: FalFilesUploadUrlRequestSchema,
        }
      ),

      // sig-ok: stylistic dotPath divergence from URL
      // POST https://api.fal.ai/v1/serverless/files/file/local/{param}
      // Docs: https://docs.fal.ai
      uploadLocal: Object.assign(
        async function uploadLocal(
          params: FalFilesUploadLocalParams,
          signal?: AbortSignal
        ): Promise<boolean> {
          const formData = new FormData();
          formData.append(
            "file_upload",
            params.file,
            params.filename ?? "upload"
          );

          const queryParams: Record<string, unknown> = {};
          if (params.unzip) {
            queryParams.unzip = "true";
          }

          const res = await makeRawRequest(
            "POST",
            `/serverless/files/file/local/${params.target_path}`,
            formData,
            signal,
            Object.keys(queryParams).length > 0 ? queryParams : undefined
          );
          return (await res.json()) as boolean;
        },
        {
          schema: FalFilesUploadLocalRequestSchema,
        }
      ),
    },

    apps: {
      // GET https://api.fal.ai/v1/serverless/apps/{owner}/{name}/queue
      // Docs: https://fal.ai/docs/platform-apis/v1/serverless/apps/queue
      queue: async function queue(
        params: FalAppsQueueParams,
        signal?: AbortSignal
      ): Promise<FalAppsQueueResponse> {
        const { owner, name } = params;
        return makeRequest<FalAppsQueueResponse>(
          "GET",
          `/serverless/apps/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/queue`,
          undefined,
          signal
        );
      },
    },

    // GET https://api.fal.ai/v1/serverless/metrics
    // Docs: https://fal.ai/docs/platform-apis/v1/serverless/metrics
    metrics: async function metrics(signal?: AbortSignal): Promise<string> {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), timeout);

      if (signal) {
        attachAbortHandler(signal, controller);
      }

      try {
        const res = await doFetch(`${baseURL}/serverless/metrics`, {
          method: "GET",
          headers: {
            Authorization: `Key ${opts.apiKey}`,
          },
          signal: controller.signal,
        });
        clearTimeout(timeoutId);

        if (!res.ok) {
          let errorData: unknown;
          try {
            errorData = await res.json();
          } catch {
            errorData = null;
          }

          if (isFalApiErrorResponse(errorData)) {
            throw new FalError(
              errorData.error.message,
              res.status,
              errorData.error.type,
              errorData.error.request_id,
              errorData.error.docs_url,
              errorData
            );
          }

          throw new FalError(
            `Fal API error: ${res.status}`,
            res.status,
            "server_error",
            undefined,
            undefined,
            errorData
          );
        }

        return await res.text();
      } catch (error) {
        clearTimeout(timeoutId);
        if (error instanceof FalError) throw error;
        throw new FalError(`Fal request failed: ${error}`, 500, "server_error");
      }
    },
  };
  // GET https://api.fal.ai/v1/workflows
  // Docs: https://docs.fal.ai
  const workflows = Object.assign(
    async function workflows(
      params?: FalWorkflowListParams,
      signal?: AbortSignal
    ): Promise<FalWorkflowListResponse> {
      return makeRequest<FalWorkflowListResponse>(
        "GET",
        "/workflows",
        params,
        signal
      );
    },
    {
      // GET https://api.fal.ai/v1/workflows/{username}/{workflow_name}
      // Docs: https://fal.ai/docs/platform-apis/v1/workflows/get
      get: async function get(
        params: FalWorkflowGetParams,
        signal?: AbortSignal
      ): Promise<FalWorkflowGetResponse> {
        const { username, workflow_name } = params;
        return makeRequest<FalWorkflowGetResponse>(
          "GET",
          `/workflows/${encodeURIComponent(username)}/${encodeURIComponent(workflow_name)}`,
          undefined,
          signal
        );
      },
    }
  );

  // ==================== Verb-Prefixed API Surface ====================

  // GET https://api.fal.ai/v1/models/pricing
  // Docs: https://docs.fal.ai
  const getV1ModelsPricing = async function pricing(
    params: FalPricingParams,
    signal?: AbortSignal
  ): Promise<FalPricingResponse> {
    return makeRequest<FalPricingResponse>(
      "GET",
      "/models/pricing",
      params,
      signal
    );
  };

  const getV1ModelsRequests = {
    // GET https://api.fal.ai/v1/models/requests/by-endpoint
    // Docs: https://docs.fal.ai
    byEndpoint: async function byEndpoint(
      params: FalRequestsParams,
      signal?: AbortSignal
    ): Promise<FalRequestsResponse> {
      return makeRequest<FalRequestsResponse>(
        "GET",
        "/models/requests/by-endpoint",
        params,
        signal
      );
    },

    // GET https://api.fal.ai/v1/models/requests/{param}/payloads
    // Docs: https://docs.fal.ai
    payloads: Object.assign(
      async function payloads(
        params: FalDeletePayloadsParams,
        signal?: AbortSignal
      ): Promise<FalDeletePayloadsResponse> {
        const headers: Record<string, string> = {};
        if (params.idempotency_key) {
          headers["Idempotency-Key"] = params.idempotency_key;
        }
        return makeRequest<FalDeletePayloadsResponse>(
          "DELETE",
          `/models/requests/${params.request_id}/payloads`,
          undefined,
          signal,
          headers
        );
      },
      {
        schema: FalDeletePayloadsRequestSchema,
      }
    ),
  };

  // GET https://api.fal.ai/v1/models
  // Docs: https://docs.fal.ai
  const getV1Models = Object.assign(
    async function models(
      params?: FalModelSearchParams,
      signal?: AbortSignal
    ): Promise<FalModelSearchResponse> {
      return makeRequest<FalModelSearchResponse>(
        "GET",
        "/models",
        params,
        signal
      );
    },
    {
      pricing: getV1ModelsPricing,

      // GET https://api.fal.ai/v1/models/usage
      // Docs: https://docs.fal.ai
      usage: async function usage(
        params?: FalUsageParams,
        signal?: AbortSignal
      ): Promise<FalUsageResponse> {
        return makeRequest<FalUsageResponse>(
          "GET",
          "/models/usage",
          params,
          signal
        );
      },

      // GET https://api.fal.ai/v1/models/analytics
      // Docs: https://docs.fal.ai
      analytics: async function analytics(
        params: FalAnalyticsParams,
        signal?: AbortSignal
      ): Promise<FalAnalyticsResponse> {
        return makeRequest<FalAnalyticsResponse>(
          "GET",
          "/models/analytics",
          params,
          signal
        );
      },

      requests: getV1ModelsRequests,
    }
  );

  const getV1Queue = {
    // sig-ok: stylistic dotPath divergence from URL
    // GET https://queue.fal.run/{endpoint_id}/requests/{request_id}/status
    // Docs: https://fal.ai/docs/inference-api/queue/status
    status: async function status(
      params: FalQueueStatusParams,
      signal?: AbortSignal
    ): Promise<FalQueueStatusResponse> {
      const { endpoint_id, request_id } = params;
      const queryParams: Record<string, unknown> = {};
      if (params.logs) {
        queryParams.logs = "1";
      }
      return makeRequest<FalQueueStatusResponse>(
        "GET",
        `/${endpoint_id}/requests/${request_id}/status`,
        Object.keys(queryParams).length > 0 ? queryParams : undefined,
        signal,
        undefined,
        queueBaseURL
      );
    },

    // sig-ok: stylistic dotPath divergence from URL
    // GET https://queue.fal.run/{endpoint_id}/requests/{request_id}
    // Docs: https://fal.ai/docs/inference-api/queue/result
    result: async function result(
      params: FalQueueResultParams,
      signal?: AbortSignal
    ): Promise<FalQueueResultResponse> {
      const { endpoint_id, request_id } = params;
      return makeRequest<FalQueueResultResponse>(
        "GET",
        `/${endpoint_id}/requests/${request_id}`,
        undefined,
        signal,
        undefined,
        queueBaseURL
      );
    },
  };

  const getV1ServerlessFiles = {
    // GET https://api.fal.ai/v1/serverless/files/list
    // Docs: https://fal.ai/docs/platform-apis/v1/serverless/files/list
    list: async function list(
      params?: FalFilesListParams,
      signal?: AbortSignal
    ): Promise<FalFileItem[]> {
      if (!params?.dir) {
        return makeRequest<FalFileItem[]>(
          "GET",
          "/serverless/files/list",
          undefined,
          signal
        );
      }
      return makeRequest<FalFileItem[]>(
        "GET",
        `/serverless/files/list/${params.dir}`,
        undefined,
        signal
      );
    },
  };

  const getV1ServerlessApps = {
    // GET https://api.fal.ai/v1/serverless/apps/{owner}/{name}/queue
    // Docs: https://fal.ai/docs/platform-apis/v1/serverless/apps/queue
    queue: async function queue(
      params: FalAppsQueueParams,
      signal?: AbortSignal
    ): Promise<FalAppsQueueResponse> {
      const { owner, name } = params;
      return makeRequest<FalAppsQueueResponse>(
        "GET",
        `/serverless/apps/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/queue`,
        undefined,
        signal
      );
    },
  };

  const getV1Serverless = {
    files: getV1ServerlessFiles,
    apps: getV1ServerlessApps,

    // GET https://api.fal.ai/v1/serverless/metrics
    // Docs: https://fal.ai/docs/platform-apis/v1/serverless/metrics
    metrics: async function metrics(signal?: AbortSignal): Promise<string> {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), timeout);

      if (signal) {
        attachAbortHandler(signal, controller);
      }

      try {
        const res = await doFetch(`${baseURL}/serverless/metrics`, {
          method: "GET",
          headers: {
            Authorization: `Key ${opts.apiKey}`,
          },
          signal: controller.signal,
        });
        clearTimeout(timeoutId);

        if (!res.ok) {
          let errorData: unknown;
          try {
            errorData = await res.json();
          } catch {
            errorData = null;
          }

          if (isFalApiErrorResponse(errorData)) {
            throw new FalError(
              errorData.error.message,
              res.status,
              errorData.error.type,
              errorData.error.request_id,
              errorData.error.docs_url,
              errorData
            );
          }

          throw new FalError(
            `Fal API error: ${res.status}`,
            res.status,
            "server_error",
            undefined,
            undefined,
            errorData
          );
        }

        return await res.text();
      } catch (error) {
        clearTimeout(timeoutId);
        if (error instanceof FalError) throw error;
        throw new FalError(`Fal request failed: ${error}`, 500, "server_error");
      }
    },
  };

  // GET https://api.fal.ai/v1/workflows
  // Docs: https://docs.fal.ai
  const getV1Workflows = Object.assign(
    async function workflows(
      params?: FalWorkflowListParams,
      signal?: AbortSignal
    ): Promise<FalWorkflowListResponse> {
      return makeRequest<FalWorkflowListResponse>(
        "GET",
        "/workflows",
        params,
        signal
      );
    },
    {
      // GET https://api.fal.ai/v1/workflows/{username}/{workflow_name}
      // Docs: https://fal.ai/docs/platform-apis/v1/workflows/get
      get: async function get(
        params: FalWorkflowGetParams,
        signal?: AbortSignal
      ): Promise<FalWorkflowGetResponse> {
        const { username, workflow_name } = params;
        return makeRequest<FalWorkflowGetResponse>(
          "GET",
          `/workflows/${encodeURIComponent(username)}/${encodeURIComponent(workflow_name)}`,
          undefined,
          signal
        );
      },
    }
  );

  const getV1 = {
    models: getV1Models,
    queue: getV1Queue,
    serverless: getV1Serverless,
    workflows: getV1Workflows,
  };

  // POST v1 namespace
  const postV1ModelsPricing = {
    // POST https://api.fal.ai/v1/models/pricing/estimate
    // Docs: https://docs.fal.ai
    estimate: Object.assign(
      async function estimate(
        req: FalEstimateRequest,
        signal?: AbortSignal
      ): Promise<FalEstimateResponse> {
        return makeRequest<FalEstimateResponse>(
          "POST",
          "/models/pricing/estimate",
          req,
          signal
        );
      },
      {
        schema: FalPricingEstimateRequestSchema,
      }
    ),
  };

  const postV1Models = {
    pricing: postV1ModelsPricing,
  };

  const postV1Queue = {
    // sig-ok: stylistic dotPath divergence from URL
    // POST https://queue.fal.run/{endpoint_id}{query}
    // Docs: https://fal.ai/docs/inference-api/queue/submit
    submit: Object.assign(
      async function submit(
        params: FalQueueSubmitParams,
        signal?: AbortSignal
      ): Promise<FalQueueSubmitResponse> {
        const { endpoint_id } = params;
        const headers: Record<string, string> = {};
        if (params.priority) {
          headers["X-Fal-Queue-Priority"] = params.priority;
        }
        if (params.timeout !== undefined) {
          headers["X-Fal-Request-Timeout"] = String(params.timeout);
        }
        if (params.no_retry) {
          headers["X-Fal-No-Retry"] = "1";
        }
        if (params.runner_hint) {
          headers["X-Fal-Runner-Hint"] = params.runner_hint;
        }
        if (params.store_io) {
          headers["X-Fal-Store-IO"] = params.store_io;
        }
        if (params.object_lifecycle_preference) {
          headers["X-Fal-Object-Lifecycle-Preference"] =
            params.object_lifecycle_preference;
        }

        const query = params.webhook
          ? `?fal_webhook=${encodeURIComponent(params.webhook)}`
          : "";

        return makeRequest<FalQueueSubmitResponse>(
          "POST",
          `/${endpoint_id}${query}`,
          params.input,
          signal,
          headers,
          queueBaseURL
        );
      },
      {
        schema: FalQueueSubmitRequestSchema,
      }
    ),
  };

  const postV1ServerlessFiles = {
    // sig-ok: stylistic dotPath divergence from URL
    // POST https://api.fal.ai/v1/serverless/files/file/url/{param}
    // Docs: https://docs.fal.ai
    uploadUrl: Object.assign(
      async function uploadUrl(
        params: FalFilesUploadUrlParams,
        signal?: AbortSignal
      ): Promise<boolean> {
        return makeRequest<boolean>(
          "POST",
          `/serverless/files/file/url/${params.file}`,
          { url: params.url },
          signal
        );
      },
      {
        schema: FalFilesUploadUrlRequestSchema,
      }
    ),

    // sig-ok: stylistic dotPath divergence from URL
    // POST https://api.fal.ai/v1/serverless/files/file/local/{param}
    // Docs: https://docs.fal.ai
    uploadLocal: Object.assign(
      async function uploadLocal(
        params: FalFilesUploadLocalParams,
        signal?: AbortSignal
      ): Promise<boolean> {
        const formData = new FormData();
        formData.append(
          "file_upload",
          params.file,
          params.filename ?? "upload"
        );

        const queryParams: Record<string, unknown> = {};
        if (params.unzip) {
          queryParams.unzip = "true";
        }

        const res = await makeRawRequest(
          "POST",
          `/serverless/files/file/local/${params.target_path}`,
          formData,
          signal,
          Object.keys(queryParams).length > 0 ? queryParams : undefined
        );
        return (await res.json()) as boolean;
      },
      {
        schema: FalFilesUploadLocalRequestSchema,
      }
    ),
  };

  const postV1Serverless = {
    files: postV1ServerlessFiles,
  };

  const postV1 = {
    models: postV1Models,
    queue: postV1Queue,
    serverless: postV1Serverless,
  };

  // POST stream v1 namespace
  const postStreamV1ServerlessLogs = {
    // sig-ok: stylistic dotPath divergence from URL
    // POST https://api.fal.ai/v1/serverless/logs/stream
    // Docs: https://docs.fal.ai
    stream: Object.assign(
      async function stream(
        params?: FalLogsStreamParams,
        body?: FalLabelFilter[],
        signal?: AbortSignal
      ): Promise<AsyncIterable<FalLogEntry>> {
        const res = await makeStreamPostWithQuery(
          "/serverless/logs/stream",
          buildLogsQueryParams(params),
          body,
          signal
        );
        return sseToIterable<FalLogEntry>(res);
      },
      {
        schema: FalLogsStreamRequestSchema,
      }
    ),
  };

  const postStreamV1Serverless = {
    logs: postStreamV1ServerlessLogs,
  };

  const postStreamV1 = {
    serverless: postStreamV1Serverless,
  };

  const postStream = {
    v1: postStreamV1,
  };

  // DELETE v1 namespace
  const deleteV1ModelsRequests = {
    // DELETE https://api.fal.ai/v1/models/requests/{param}/payloads
    // Docs: https://docs.fal.ai
    payloads: Object.assign(
      async function payloads(
        params: FalDeletePayloadsParams,
        signal?: AbortSignal
      ): Promise<FalDeletePayloadsResponse> {
        const headers: Record<string, string> = {};
        if (params.idempotency_key) {
          headers["Idempotency-Key"] = params.idempotency_key;
        }
        return makeRequest<FalDeletePayloadsResponse>(
          "DELETE",
          `/models/requests/${params.request_id}/payloads`,
          undefined,
          signal,
          headers
        );
      },
      {
        schema: FalDeletePayloadsRequestSchema,
      }
    ),
  };

  const deleteV1Models = {
    requests: deleteV1ModelsRequests,
  };

  const deleteV1 = {
    models: deleteV1Models,
  };

  const aiV1 = {
    models,
    queue,
    serverless,
    workflows,
  };

  // WS wss://fal.run/microsoft/mai-transcribe-2-streaming/realtime
  // Docs: https://fal.ai/models/microsoft/mai-transcribe-2-streaming/realtime/api
  const wsMicrosoftMaiTranscribe2StreamingRealtime = Object.assign(
    async function realtime(
      options: FalMaiTranscribe2StreamingRealtimeSessionOptions
    ): Promise<FalMaiTranscribe2StreamingRealtimeConnection> {
      // Loaded on first use so the main entry point never imports `ws`.
      const { connectFalMaiTranscribe2StreamingRealtime } =
        await import("./realtime");
      return connectFalMaiTranscribe2StreamingRealtime({
        ...options,
        apiKey: opts.apiKey,
        baseURL: options.baseURL ?? runBaseURL,
      });
    },
    {
      schema: FalMicrosoftMaiTranscribe2StreamingRealtimeEventSchema,
    }
  );

  const ws = {
    microsoft: {
      maiTranscribe2Streaming: {
        realtime: wsMicrosoftMaiTranscribe2StreamingRealtime,
      },
    },
  };

  providerFetch.set(storage.upload.initiate, opts.fetch ?? fetch);
  return attachExamples({
    // api.fal.ai/v1/* — management API
    v1: aiV1,
    // fal.run/* — synchronous inference
    run,
    // wss://fal.run/* — realtime WebSocket inference
    ws,
    // rest.fal.ai/* — CDN storage uploads
    storage,
    // Verb-prefixed API surface
    get: { v1: getV1 },
    post: { v1: postV1, run, stream: postStream },
    delete: { v1: deleteV1 },
  });
}

// Upload bytes to fal's CDN via the `storage.upload.initiate` + signed PUT
// flow. Returns a stable `https://v3.fal.media/...` URL that fal model
// endpoints can fetch directly — no third-party host dependency.
export async function uploadFile(
  provider: FalProvider,
  args: {
    data: Uint8Array | Buffer | Blob;
    filename: string;
    contentType: string;
    storage_type?: "fal-cdn-v3";
    lifecycle?: FalStorageLifecycle;
  },
  signal?: AbortSignal
): Promise<string> {
  const initiateParams: FalStorageUploadInitiateParams = {
    file_name: args.filename,
    content_type: args.contentType,
    ...(args.storage_type ? { storage_type: args.storage_type } : {}),
    ...(args.lifecycle ? { lifecycle: args.lifecycle } : {}),
  };
  const { file_url, upload_url } = await provider.storage.upload.initiate(
    initiateParams,
    signal
  );

  const body =
    args.data instanceof Blob
      ? args.data
      : new Blob([new Uint8Array(args.data)], { type: args.contentType });

  const res = await (
    providerFetch.get(provider.storage.upload.initiate) ?? fetch
  )(upload_url, {
    method: "PUT",
    headers: { "Content-Type": args.contentType },
    body,
    signal,
  });
  if (!res.ok) {
    throw new FalError(
      `Fal storage PUT failed: ${res.status} ${res.statusText}`,
      res.status,
      "server_error"
    );
  }

  return file_url;
}
