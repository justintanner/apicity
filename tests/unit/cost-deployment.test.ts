import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  computeEstimate,
  estimateEndpoint,
  extractActual,
  PRICING,
  type CostHints,
} from "@apicity/cost";
import { entryToProviderExchange, type HarEntry } from "@apicity/har";

const hints: CostHints = {
  inputTokens: 1000,
  outputTokens: 100,
  cacheReadInputTokens: 0,
};
const alibaba = (
  baseURL?: string,
  costHints: CostHints = hints,
  model = "qwen3.8-max"
) =>
  computeEstimate({
    provider: "alibaba",
    payload: { model },
    baseURL,
    costHints,
  });
const google = (
  baseURL?: string,
  costHints: CostHints = hints,
  endpoint = "gemini-2.5-flash"
) =>
  computeEstimate({
    provider: "google",
    endpoint,
    payload: { contents: [{ parts: [{ text: "Hello" }] }] },
    baseURL,
    costHints,
  });

describe("deployment-aware pricing", () => {
  it.each([
    ["qwen3.8-max", "International"],
    ["qwen3.8-max-0902", "International"],
    ["qwen3.7-max", "International"],
    ["qwen3.7-max-preview", "International"],
    ["qwen3.8-max", "Global"],
    ["qwen3.8-max-0902", "Global"],
    ["qwen3.7-max", "Global"],
    ["qwen3.7-plus", "International"],
    ["qwen3.6-plus", "International"],
    ["qwen3.5-plus", "International"],
    ["qwen3.7-plus", "Global"],
    ["qwen3.6-plus", "Global"],
    ["qwen3.5-plus", "Global"],
    ["qwen3.8-flash", "International"],
    ["qwen3.7-flash", "International"],
    ["qwen3.6-flash", "International"],
    ["qwen3.5-flash", "International"],
    ["qwen3.8-flash", "Global"],
    ["qwen3.7-flash", "Global"],
    ["qwen3.6-flash", "Global"],
    ["qwen3.5-flash", "Global"],
    ["qwen3.5-omni-plus", "International"],
    ["qwen3.5-omni-flash", "International"],
    ["qwen3-omni-flash", "International"],
    ["qwen3-vl-plus", "International"],
    ["qwen3-vl-plus", "Global"],
    ["qwen3-coder-flash", "International"],
    ["qwen3-coder-flash", "Global"],
    ["qwen3.8-2.4t-a95b", "International"],
    ["qwen3.8-27b", "International"],
    ["qwen3.6-35b-a3b", "International"],
    ["qwen3.6-27b", "International"],
    ["qwen3.6-35b-a3b", "Global"],
    ["qwen3.5-397b-a17b", "International"],
    ["qwen3.5-122b-a10b", "International"],
    ["qwen3.5-27b", "International"],
    ["qwen3.5-35b-a3b", "International"],
    ["qwen3.5-397b-a17b", "Global"],
    ["qwen3.5-122b-a10b", "Global"],
    ["qwen3.5-27b", "Global"],
  ] as const)("covers surveyed %s in %s", (model, scope) => {
    const result = computeEstimate({
      provider: "alibaba",
      payload: { model, enable_thinking: true },
      costHints: { ...hints, alibabaDeploymentScope: scope },
    });
    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeGreaterThan(0);
    expect(result.rateAsOf).toBe("2026-11-04");
  });
  it.each([
    "https://workspace.us-east-1.maas.aliyuncs.com",
    "https://workspace.eu-central-1.maas.aliyuncs.com",
    "https://workspace.ap-northeast-1.maas.aliyuncs.com",
    "https://cn-hongkong.dashscope.aliyuncs.com",
    "https://custom.example",
    "https://dashscope.aliyuncs.com.evil.example",
  ])("requires explicit scope for %s", (base) => {
    expect(alibaba(base).warnings.join()).toContain(
      "costHints.alibabaDeploymentScope"
    );
    expect(
      alibaba(base, { ...hints, alibabaDeploymentScope: "Global" }).warnings
    ).toEqual([]);
  });
  it("rejects conflicts and malformed URLs", () => {
    expect(
      alibaba("https://dashscope.aliyuncs.com", {
        ...hints,
        alibabaDeploymentScope: "International",
      }).warnings.join()
    ).toContain("conflicts with baseURL");
    expect(alibaba("not a URL").warnings.join()).toContain("baseURL");
  });
  it("reprices the whole Alibaba request above a tier boundary", () => {
    const run = (n: number) =>
      alibaba(
        "https://dashscope-intl.aliyuncs.com",
        { ...hints, inputTokens: n },
        "qwen3.7-plus"
      );
    expect(run(256000).breakdown.inputUsdPerMillion).toBe(0.4);
    expect(run(256001).breakdown.inputUsdPerMillion).toBe(1.2);
    expect(run(1000001).warnings.join()).toContain("published tiers");
  });
  it("requires declared counts and refuses unknown models", () => {
    expect(alibaba(undefined, {}).warnings.join()).toContain(
      "costHints.inputTokens"
    );
    expect(alibaba(undefined, hints, "qwen3-max").warnings.join()).toContain(
      "no bundled rate"
    );
  });
  it("rejects regional Google hosts and location paths", () => {
    for (const base of [
      "https://us-central1-aiplatform.googleapis.com",
      "https://custom.example",
      "https://aiplatform.googleapis.com/v1/projects/a/locations/us-central1",
    ])
      expect(google(base).warnings.join()).toContain("baseURL region");
  });
  it("requires a Google path model and keeps the payload untouched", () => {
    const payload = { contents: [{ parts: [{ text: "Hello" }] }] };
    expect(
      estimateEndpoint({
        provider: "google",
        method: "POST",
        dotPath: "v1.publishers.google.models.generateContent",
        endpoint: "gemini-2.5-flash",
        payload,
        costHints: hints,
      }).status
    ).toBe("priced");
    expect(payload).not.toHaveProperty("model");
    expect(google(undefined, hints, "").warnings.join()).toContain("not found");
  });
  it.each(["priority", "batch"])(
    "fails closed for unsupported %s tier",
    (serviceTier) => {
      expect(
        google(undefined, { ...hints, serviceTier }).warnings.length
      ).toBeGreaterThan(0);
      expect(
        alibaba(undefined, { ...hints, serviceTier }).warnings.length
      ).toBeGreaterThan(0);
    }
  );
  it("fails closed on unbundled modalities", () => {
    expect(
      computeEstimate({
        provider: "google",
        endpoint: "gemini-2.5-flash",
        payload: {
          contents: [
            { parts: [{ inlineData: { mimeType: "audio/wav", data: "x" } }] },
          ],
        },
        costHints: hints,
      }).warnings.join()
    ).toContain("modality");
  });
  it("does not price Google's reported audio usage at text rates", () => {
    const actual = extractActual({
      provider: "google",
      method: "POST",
      url: "https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-2.5-flash:generateContent",
      status: 200,
      requestBody: null,
      responseHeaders: {},
      responseBody: {
        usageMetadata: {
          promptTokenCount: 1000,
          candidatesTokenCount: 100,
          promptTokensDetails: [{ modality: "AUDIO", tokenCount: 1000 }],
        },
      },
    });
    expect(actual.derivedUsd).toBeNull();
    expect(actual.uncoveredCharge).toContain("modality");
  });
  it("derives Google generateContent AUDIO usage when the model has audio modality rates", () => {
    // Model with audio input rate (no audio output rate): audio prompt derives.
    const audioInActual = extractActual({
      provider: "google",
      method: "POST",
      url: "https://aiplatform.googleapis.com/v1/projects/apicity/locations/global/publishers/google/models/gemini-transcribe-live-1:generateContent",
      status: 200,
      requestBody: {
        contents: [
          {
            role: "user",
            parts: [{ inlineData: { mimeType: "audio/wav", data: "AAAA" } }],
          },
        ],
      },
      responseHeaders: {},
      responseBody: {
        usageMetadata: {
          promptTokenCount: 149,
          candidatesTokenCount: 18,
          promptTokensDetails: [{ modality: "AUDIO", tokenCount: 149 }],
          candidatesTokensDetails: [{ modality: "TEXT", tokenCount: 18 }],
        },
      },
    });
    expect(audioInActual.warnings).toEqual([]);
    expect(audioInActual.uncoveredCharge).toBeUndefined();
    expect(audioInActual.basis).toBe("derived");
    expect(audioInActual.usage.audioInputTokens).toBe(149);
    expect(audioInActual.usage.audioOutputTokens).toBe(0);
    expect(audioInActual.derivedUsd).toBeCloseTo(
      (149 * 2.5 + 18 * 15) / 1e6,
      12
    );

    // Cumulative streaming usageMetadata frames use the latest modality lists.
    const streamedAudioIn = extractActual({
      provider: "google",
      method: "POST",
      url: "https://aiplatform.googleapis.com/v1/projects/apicity/locations/global/publishers/google/models/gemini-transcribe-live-1:streamGenerateContent",
      status: 200,
      requestBody: null,
      responseHeaders: {},
      responseBody: [
        {
          usageMetadata: {
            promptTokenCount: 149,
            candidatesTokenCount: 8,
            promptTokensDetails: [{ modality: "AUDIO", tokenCount: 149 }],
            candidatesTokensDetails: [{ modality: "TEXT", tokenCount: 8 }],
          },
        },
        {
          usageMetadata: {
            promptTokenCount: 149,
            candidatesTokenCount: 18,
            promptTokensDetails: [{ modality: "AUDIO", tokenCount: 149 }],
            candidatesTokensDetails: [{ modality: "TEXT", tokenCount: 18 }],
          },
        },
      ],
    });
    expect(streamedAudioIn.warnings).toEqual([]);
    expect(streamedAudioIn.usage.audioInputTokens).toBe(149);
    expect(streamedAudioIn.derivedUsd).toBeCloseTo(
      audioInActual.derivedUsd as number,
      12
    );

    // Model with audio input rate only still fails closed on AUDIO output.
    const uncoveredAudioOut = extractActual({
      provider: "google",
      method: "POST",
      url: "https://aiplatform.googleapis.com/v1/projects/apicity/locations/global/publishers/google/models/gemini-transcribe-live-1:generateContent",
      status: 200,
      requestBody: null,
      responseHeaders: {},
      responseBody: {
        usageMetadata: {
          promptTokenCount: 2,
          candidatesTokenCount: 21,
          promptTokensDetails: [{ modality: "TEXT", tokenCount: 2 }],
          candidatesTokensDetails: [{ modality: "AUDIO", tokenCount: 21 }],
        },
      },
    });
    expect(uncoveredAudioOut.derivedUsd).toBeNull();
    expect(uncoveredAudioOut.usage.audioOutputTokens).toBe(21);
    expect(uncoveredAudioOut.uncoveredCharge).toContain("modality");

    // Model with audio output rate (Gemini 3.8 Flash TTS): 2 TEXT in, 21 AUDIO out.
    const ttsUrl =
      "https://aiplatform.googleapis.com/v1/projects/477314613503/locations/global/publishers/google/models/gemini-3.8-flash-tts:generateContent";
    const ttsActual = extractActual({
      provider: "google",
      method: "POST",
      url: ttsUrl,
      status: 200,
      requestBody: {
        contents: [{ role: "user", parts: [{ text: "Hello." }] }],
        generationConfig: {
          responseModalities: ["AUDIO"],
          speechConfig: { voiceConfig: { voice: "Kore" } },
        },
      },
      responseHeaders: {},
      responseBody: {
        usageMetadata: {
          promptTokenCount: 2,
          candidatesTokenCount: 21,
          totalTokenCount: 23,
          promptTokensDetails: [{ modality: "TEXT", tokenCount: 2 }],
          candidatesTokensDetails: [{ modality: "AUDIO", tokenCount: 21 }],
        },
      },
    });
    expect(ttsActual.warnings).toEqual([]);
    expect(ttsActual.uncoveredCharge).toBeUndefined();
    expect(ttsActual.basis).toBe("derived");
    expect(ttsActual.usage.inputTokens).toBe(2);
    expect(ttsActual.usage.outputTokens).toBe(21);
    expect(ttsActual.usage.audioInputTokens).toBe(0);
    expect(ttsActual.usage.audioOutputTokens).toBe(21);
    expect(ttsActual.derivedUsd).toBeCloseTo((2 * 0.5 + 21 * 9) / 1e6, 12);

    // Cached AUDIO tokens fail closed when audio.cacheRead is absent.
    const cachedAudio = extractActual({
      provider: "google",
      method: "POST",
      url: ttsUrl,
      status: 200,
      requestBody: null,
      responseHeaders: {},
      responseBody: {
        usageMetadata: {
          promptTokenCount: 10,
          cachedContentTokenCount: 5,
          candidatesTokenCount: 21,
          promptTokensDetails: [{ modality: "AUDIO", tokenCount: 10 }],
          cacheTokensDetails: [{ modality: "AUDIO", tokenCount: 5 }],
          candidatesTokensDetails: [{ modality: "AUDIO", tokenCount: 21 }],
        },
      },
    });
    expect(cachedAudio.derivedUsd).toBeNull();
    expect(cachedAudio.uncoveredCharge).toContain("modality");

    // Text-only usageMetadata on a model carrying modalityRates.audio defaults audio counts to 0.
    const textOnlyOnTts = extractActual({
      provider: "google",
      method: "POST",
      url: ttsUrl,
      status: 200,
      requestBody: {
        contents: [{ role: "user", parts: [{ text: "Hello." }] }],
      },
      responseHeaders: {},
      responseBody: {
        usageMetadata: {
          promptTokenCount: 2,
          candidatesTokenCount: 5,
          promptTokensDetails: [{ modality: "TEXT", tokenCount: 2 }],
          candidatesTokensDetails: [{ modality: "TEXT", tokenCount: 5 }],
        },
      },
    });
    expect(textOnlyOnTts.warnings).toEqual([]);
    expect(textOnlyOnTts.basis).toBe("derived");
    expect(textOnlyOnTts.derivedUsd).toBeCloseTo((2 * 0.5 + 5 * 9) / 1e6, 12);
  });
  it("keeps failing closed on unbundled Google usageMetadata modalities", () => {
    const audioOutOnTextModel = extractActual({
      provider: "google",
      method: "POST",
      url: "https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-2.5-flash:generateContent",
      status: 200,
      requestBody: null,
      responseHeaders: {},
      responseBody: {
        usageMetadata: {
          promptTokenCount: 2,
          candidatesTokenCount: 21,
          promptTokensDetails: [{ modality: "TEXT", tokenCount: 2 }],
          candidatesTokensDetails: [{ modality: "AUDIO", tokenCount: 21 }],
        },
      },
    });
    expect(audioOutOnTextModel.derivedUsd).toBeNull();
    expect(audioOutOnTextModel.usage.audioOutputTokens).toBe(21);
    expect(audioOutOnTextModel.uncoveredCharge).toContain("modality");

    const imageOnTextModel = extractActual({
      provider: "google",
      method: "POST",
      url: "https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-2.5-flash:generateContent",
      status: 200,
      requestBody: null,
      responseHeaders: {},
      responseBody: {
        usageMetadata: {
          promptTokenCount: 1120,
          candidatesTokenCount: 10,
          promptTokensDetails: [{ modality: "IMAGE", tokenCount: 1120 }],
        },
      },
    });
    expect(imageOnTextModel.derivedUsd).toBeNull();
    expect(imageOnTextModel.usage.imageInputTokens).toBe(1120);
    expect(imageOnTextModel.uncoveredCharge).toContain("modality");

    const audioOnImageModel = extractActual({
      provider: "google",
      method: "POST",
      url: "https://aiplatform.googleapis.com/v1/projects/477314613503/locations/global/publishers/google/models/gemini-nano-banana-2.1:generateContent",
      status: 200,
      requestBody: null,
      responseHeaders: {},
      responseBody: {
        usageMetadata: {
          promptTokenCount: 1130,
          candidatesTokenCount: 1120,
          promptTokensDetails: [
            { modality: "AUDIO", tokenCount: 10 },
            { modality: "IMAGE", tokenCount: 1120 },
          ],
          candidatesTokensDetails: [{ modality: "IMAGE", tokenCount: 1120 }],
        },
      },
    });
    expect(audioOnImageModel.derivedUsd).toBeNull();
    expect(audioOnImageModel.uncoveredCharge).toContain("modality");

    const videoInMetadata = extractActual({
      provider: "google",
      method: "POST",
      url: "https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-2.5-flash:generateContent",
      status: 200,
      requestBody: null,
      responseHeaders: {},
      responseBody: {
        usageMetadata: {
          promptTokenCount: 500,
          candidatesTokenCount: 10,
          promptTokensDetails: [{ modality: "VIDEO", tokenCount: 500 }],
        },
      },
    });
    expect(videoInMetadata.derivedUsd).toBeNull();
    expect(videoInMetadata.uncoveredCharge).toContain("modality");

    const missingAudioCount = extractActual({
      provider: "google",
      method: "POST",
      url: "https://aiplatform.googleapis.com/v1/projects/apicity/locations/global/publishers/google/models/gemini-transcribe-live-1:generateContent",
      status: 200,
      requestBody: null,
      responseHeaders: {},
      responseBody: {
        usageMetadata: {
          promptTokenCount: 149,
          candidatesTokenCount: 18,
          promptTokensDetails: [{ modality: "AUDIO" }],
        },
      },
    });
    expect(missingAudioCount.derivedUsd).toBeNull();
    expect(missingAudioCount.uncoveredCharge).toContain("modality");
  });
  it("prices Google Nano Banana 2.1 text, reasoning, and image tokens", () => {
    const req = {
      provider: "google" as const,
      endpoint: "gemini-nano-banana-2.1",
      baseURL:
        "https://aiplatform.googleapis.com/v1/projects/my-project/locations/global",
      payload: {
        contents: [
          {
            role: "user",
            parts: [
              { text: "Edit this" },
              { inlineData: { mimeType: "image/png", data: "AAAA" } },
            ],
          },
        ],
        generationConfig: {
          responseModalities: ["IMAGE"],
          imageConfig: { imageSize: "1K", aspectRatio: "1:1" },
        },
      },
    };
    // Without declared token usage, estimate fails closed rather than guessing.
    expect(computeEstimate(req).warnings.join()).toContain(
      "costHints.imageOutputTokens"
    );
    const est = computeEstimate({
      ...req,
      costHints: {
        inputTokens: 1130,
        outputTokens: 1140,
        cacheReadInputTokens: 0,
        imageInputTokens: 1120,
        imageOutputTokens: 1120,
        cacheReadImageInputTokens: 0,
      },
    });
    expect(est.warnings).toEqual([]);
    // (10 text-in + 1120 image-in) * 1.5 + 20 text/thinking-out * 7.5 + 1120 image-out * 30
    expect(est.usd).toBeCloseTo((1130 * 1.5 + 20 * 7.5 + 1120 * 30) / 1e6, 12);

    const actual = extractActual({
      provider: "google",
      method: "POST",
      url: "https://aiplatform.googleapis.com/v1/projects/477314613503/locations/global/publishers/google/models/gemini-nano-banana-2.1:generateContent",
      status: 200,
      requestBody: req.payload,
      responseHeaders: {},
      responseBody: {
        usageMetadata: {
          promptTokenCount: 1130,
          candidatesTokenCount: 1120,
          thoughtsTokenCount: 20,
          promptTokensDetails: [
            { modality: "TEXT", tokenCount: 10 },
            { modality: "IMAGE", tokenCount: 1120 },
          ],
          candidatesTokensDetails: [{ modality: "IMAGE", tokenCount: 1120 }],
        },
      },
    });
    expect(actual.warnings).toEqual([]);
    expect(actual.basis).toBe("derived");
    expect(actual.derivedUsd).toBeCloseTo(est.usd, 12);
    expect(actual.usage.imageInputTokens).toBe(1120);
    expect(actual.usage.imageOutputTokens).toBe(1120);
  });
  it("prices Google Gemini Omni 1.2 and 1.1 Flash multimodal video/text tokens", () => {
    const req12 = {
      provider: "google" as const,
      payload: {
        model: "gemini-omni-1.2-flash",
        store: false,
        input: [
          {
            type: "user_input",
            content: [{ type: "text", text: "A red paper boat." }],
          },
        ],
        response_format: [
          {
            type: "video",
            delivery: "inline",
            resolution: "360p",
            duration: "3s",
          },
        ],
      },
    };
    // Without declared token usage, estimate fails closed rather than guessing.
    expect(computeEstimate(req12).warnings.join()).toContain(
      "costHints.videoOutputTokens"
    );
    const est12 = computeEstimate({
      ...req12,
      costHints: {
        inputTokens: 10,
        outputTokens: 6000,
        imageInputTokens: 0,
        audioInputTokens: 0,
        videoInputTokens: 0,
        videoOutputTokens: 5793,
      },
    });
    expect(est12.warnings).toEqual([]);
    // 10 * 1.5 + 207 * 9 + 5793 * 12
    expect(est12.usd).toBeCloseTo((10 * 1.5 + 207 * 9 + 5793 * 12) / 1e6, 12);

    const actual12 = extractActual({
      provider: "google",
      method: "POST",
      url: "https://aiplatform.googleapis.com/v1/projects/apicity-youtube/locations/global/interactions",
      status: 200,
      requestBody: req12.payload,
      responseHeaders: {},
      responseBody: {
        id: "int-12",
        model: "gemini-omni-1.2-flash",
        status: "completed",
        usage: {
          total_input_tokens: 10,
          input_tokens_by_modality: [{ modality: "text", tokens: 10 }],
          total_output_tokens: 5793,
          output_tokens_by_modality: [{ modality: "video", tokens: 5793 }],
          total_thought_tokens: 207,
          total_tokens: 6010,
        },
      },
    });
    expect(actual12.warnings).toEqual([]);
    expect(actual12.basis).toBe("derived");
    expect(actual12.derivedUsd).toBeCloseTo(est12.usd, 12);
    expect(actual12.usage.videoOutputTokens).toBe(5793);

    // Gemini Omni 1.1 Flash preview bills $17.50/1M video output tokens
    const actual11 = extractActual({
      provider: "google",
      method: "POST",
      url: "https://aiplatform.googleapis.com/v1/projects/apicity-youtube/locations/global/interactions",
      status: 200,
      requestBody: { model: "gemini-omni-1.1-flash-preview" },
      responseHeaders: {},
      responseBody: {
        id: "int-11",
        model: "gemini-omni-1.1-flash-preview",
        status: "completed",
        usage: {
          total_input_tokens: 17386,
          input_tokens_by_modality: [
            { modality: "text", tokens: 10 },
            { modality: "video", tokens: 17376 },
          ],
          total_output_tokens: 5793,
          output_tokens_by_modality: [{ modality: "video", tokens: 5793 }],
          total_thought_tokens: 100,
          total_tokens: 23279,
        },
      },
    });
    expect(actual11.warnings).toEqual([]);
    expect(actual11.basis).toBe("derived");
    expect(actual11.derivedUsd).toBeCloseTo(
      (17386 * 1.5 + 100 * 9 + 5793 * 17.5) / 1e6,
      12
    );
  });
  it("prices a Gemini Transcribe Live 1 session from its usageMetadata tokens", () => {
    expect(PRICING.google["gemini-transcribe-live-1"]).toMatchObject({
      kind: "tokens",
      rate: { input: 2.5, output: 15 },
      modalityRates: { audio: { input: 2.5 } },
      source: {
        url: "https://cloud.google.com/vertex-ai/generative-ai/pricing",
        asOf: "2026-12-18",
      },
    });
    // The billed session in
    // tests/fixtures/google-bidi-generate-content-transcribe-live-1.transcript.json
    // reported 149 AUDIO prompt tokens and 18 TEXT candidate tokens.
    const session = estimateEndpoint({
      provider: "google",
      method: "WS",
      dotPath: "google.cloud.aiplatform.v1.llmBidiService.bidiGenerateContent",
      endpoint: "gemini-transcribe-live-1",
      payload: {},
      costHints: { inputTokens: 149, audioInputTokens: 149, outputTokens: 18 },
    });
    expect(session.status).toBe("priced");
    const estimate = computeEstimate({
      provider: "google",
      payload: { model: "gemini-transcribe-live-1" },
      costHints: { inputTokens: 149, audioInputTokens: 149, outputTokens: 18 },
    });
    expect(estimate.warnings).toEqual([]);
    expect(estimate.usd).toBeCloseTo((149 * 2.5 + 18 * 15) / 1e6, 12);
    expect(estimate.notes).toContain(
      "Google audio-input/text-output list rates, snapshot 2026-12-18."
    );
    // Audio input must be declared as audio, never priced at a text guess.
    expect(
      computeEstimate({
        provider: "google",
        payload: { model: "gemini-transcribe-live-1" },
        costHints: { inputTokens: 149, outputTokens: 18 },
      }).warnings.join()
    ).toContain("costHints.audioInputTokens");
  });
  it("prices a Gemini 3.5 Transcribe Live session on global, us, and eu hosts from its usageMetadata tokens", () => {
    expect(PRICING.google["gemini-3.5-transcribe-live"]).toMatchObject({
      kind: "tokens",
      rate: { input: 3.5, output: 21 },
      modalityRates: { audio: { input: 3.5 } },
      source: {
        url: "https://cloud.google.com/vertex-ai/generative-ai/pricing",
        asOf: "2026-12-18",
      },
    });
    // The billed global session in
    // tests/fixtures/google-bidi-generate-content-gemini-3-5-transcribe-live.transcript.json
    // reported 149 AUDIO prompt tokens and 18 TEXT candidate tokens.
    const costHints = {
      inputTokens: 149,
      audioInputTokens: 149,
      outputTokens: 18,
    };
    const usd = (149 * 3.5 + 18 * 21) / 1e6;
    const session = estimateEndpoint({
      provider: "google",
      method: "WS",
      dotPath: "google.cloud.aiplatform.v1.llmBidiService.bidiGenerateContent",
      endpoint: "gemini-3.5-transcribe-live",
      payload: {},
      costHints,
    });
    expect(session.status).toBe("priced");
    for (const baseURL of [
      undefined,
      "https://aiplatform.googleapis.com",
      "wss://aiplatform.googleapis.com/ws/google.cloud.aiplatform.v1.LlmBidiService/BidiGenerateContent",
      "https://aiplatform.us.rep.googleapis.com",
      "https://aiplatform.eu.rep.googleapis.com/v1/projects/p/locations/eu",
    ]) {
      const estimate = computeEstimate({
        provider: "google",
        payload: { model: "gemini-3.5-transcribe-live" },
        costHints,
        baseURL,
      });
      expect(estimate.warnings).toEqual([]);
      expect(estimate.usd).toBeCloseTo(usd, 12);
      expect(estimate.usd).toBeCloseTo(0.0008995, 12);
      expect(estimate.notes).toContain(
        "Google audio-input/text-output list rates, snapshot 2026-12-18."
      );
    }
    // Audio input must be declared as audio, never priced at a text guess.
    expect(
      computeEstimate({
        provider: "google",
        payload: { model: "gemini-3.5-transcribe-live" },
        costHints: { inputTokens: 149, outputTokens: 18 },
      }).warnings.join()
    ).toContain("costHints.audioInputTokens");
    // Single regions and mismatched host/location fail closed.
    for (const baseURL of [
      "https://us-central1-aiplatform.googleapis.com/v1/projects/p/locations/us-central1",
      "https://aiplatform.us.rep.googleapis.com/v1/projects/p/locations/global",
      "https://aiplatform.googleapis.com/v1/projects/p/locations/us",
    ]) {
      expect(
        computeEstimate({
          provider: "google",
          payload: { model: "gemini-3.5-transcribe-live" },
          costHints,
          baseURL,
        }).warnings.join()
      ).toContain("baseURL region");
    }
  });
  it("prices a Gemini 3.8 Live session by modality, reasoning tokens as text output", () => {
    expect(PRICING.google["gemini-3.8-live"]).toEqual({
      kind: "tokens",
      rate: { input: 0.75, output: 4.5 },
      modalityRates: {
        audio: { input: 3, output: 12 },
        image: { input: 1 },
        video: { input: 1, output: 1 },
      },
      source: {
        url: "https://cloud.google.com/model-garden/pricing",
        asOf: "2026-12-11",
      },
    });
    // The billed turn in
    // tests/fixtures/google-bidi-generate-content-gemini-3-8-live.transcript.json
    // reported prompt 162 (AUDIO 156, TEXT 6), candidates 56 (AUDIO 47,
    // TEXT 9) and thoughtsTokenCount 201, which bills as text output.
    const costHints = {
      inputTokens: 162,
      audioInputTokens: 156,
      imageInputTokens: 0,
      videoInputTokens: 0,
      outputTokens: 56 + 201,
      audioOutputTokens: 47,
      videoOutputTokens: 0,
    };
    const usd = (6 * 0.75 + 156 * 3 + 210 * 4.5 + 47 * 12) / 1e6;
    const session = estimateEndpoint({
      provider: "google",
      method: "WS",
      dotPath: "google.cloud.aiplatform.v1.llmBidiService.bidiGenerateContent",
      endpoint: "gemini-3.8-live",
      payload: {},
      costHints,
    });
    expect(session.status).toBe("priced");
    for (const baseURL of [
      undefined,
      "https://aiplatform.us.rep.googleapis.com",
      "https://aiplatform.eu.rep.googleapis.com/v1/projects/p/locations/eu",
    ]) {
      const estimate = computeEstimate({
        provider: "google",
        payload: { model: "gemini-3.8-live" },
        costHints,
        baseURL,
      });
      expect(estimate.warnings).toEqual([]);
      expect(estimate.usd).toBeCloseTo(usd, 12);
      expect(estimate.usd).toBeCloseTo(0.0019815, 12);
      expect(estimate.notes).toContain(
        "Google Live API Non-global text/audio/image/video rates, snapshot 2026-12-11."
      );
    }
    // Audio output must be declared, never priced as text output.
    expect(
      computeEstimate({
        provider: "google",
        payload: { model: "gemini-3.8-live" },
        costHints: { ...costHints, audioOutputTokens: undefined },
      }).warnings.join()
    ).toContain("costHints.audioOutputTokens");
    // The model is not served on global.
    expect(
      computeEstimate({
        provider: "google",
        payload: { model: "gemini-3.8-live" },
        costHints,
        baseURL:
          "https://aiplatform.us.rep.googleapis.com/v1/projects/p/locations/global",
      }).warnings.join()
    ).toContain("baseURL region");
  });
  it("prices Gemini Transcribe 1 on us/eu rep hosts and fails closed on disallowed hosts or models", () => {
    expect(PRICING.google["gemini-transcribe-1"]).toMatchObject({
      kind: "tokens",
      rate: { input: 1.25, output: 7.5 },
      modalityRates: { audio: { input: 1.25 } },
      source: {
        url: "https://aistudio.google.com/docs/pricing",
        asOf: "2026-12-13",
      },
    });

    const audioHints: CostHints = {
      inputTokens: 149,
      audioInputTokens: 149,
      outputTokens: 18,
    };
    const expectedUsd = (149 * 1.25 + 18 * 7.5) / 1e6;

    // Allowed us/eu rep hosts (with matching or absent path location) for multi-region models
    for (const baseURL of [
      "https://aiplatform.us.rep.googleapis.com/v1/projects/477314613503/locations/us",
      "https://aiplatform.eu.rep.googleapis.com/v1/projects/477314613503/locations/eu",
      "https://aiplatform.us.rep.googleapis.com",
      "https://aiplatform.eu.rep.googleapis.com/v1",
    ]) {
      const est = computeEstimate({
        provider: "google",
        endpoint: "gemini-transcribe-1",
        baseURL,
        payload: {
          contents: [
            {
              role: "user",
              parts: [{ inlineData: { mimeType: "audio/wav", data: "AAAA" } }],
            },
          ],
        },
        costHints: audioHints,
      });
      expect(est.warnings).toEqual([]);
      expect(est.usd).toBeCloseTo(expectedUsd, 12);
    }

    // gemini-transcribe-live-1 is also allowed on us/eu rep hosts
    const liveRep = computeEstimate({
      provider: "google",
      endpoint: "gemini-transcribe-live-1",
      baseURL:
        "https://aiplatform.us.rep.googleapis.com/v1/projects/p/locations/us",
      payload: {},
      costHints: audioHints,
    });
    expect(liveRep.warnings).toEqual([]);
    expect(liveRep.usd).toBeCloseTo((149 * 2.5 + 18 * 15) / 1e6, 12);

    // Fail closed on single-region hosts, invalid hosts, and host/location mismatches
    for (const baseURL of [
      "https://us-central1-aiplatform.googleapis.com/v1/projects/p/locations/us-central1",
      "https://us-aiplatform.googleapis.com/v1/projects/p/locations/us",
      "https://custom.example/v1/projects/p/locations/us",
      "https://aiplatform.googleapis.com/v1/projects/p/locations/us",
      "https://aiplatform.googleapis.com/v1/projects/p/locations/us-central1",
      "https://aiplatform.us.rep.googleapis.com/v1/projects/p/locations/eu",
      "https://aiplatform.us.rep.googleapis.com/v1/projects/p/locations/global",
      "https://aiplatform.eu.rep.googleapis.com/v1/projects/p/locations/us",
    ]) {
      expect(
        computeEstimate({
          provider: "google",
          endpoint: "gemini-transcribe-1",
          baseURL,
          payload: {},
          costHints: audioHints,
        }).warnings.join()
      ).toContain("baseURL region");
    }

    // Fail closed when global-only models are sent to rep hosts
    for (const model of ["gemini-2.5-flash", "gemini-3.8-flash-tts"]) {
      expect(
        computeEstimate({
          provider: "google",
          endpoint: model,
          baseURL:
            "https://aiplatform.us.rep.googleapis.com/v1/projects/p/locations/us",
          payload: { contents: [{ parts: [{ text: "Hello" }] }] },
          costHints:
            model === "gemini-3.8-flash-tts"
              ? { inputTokens: 2, outputTokens: 21, audioOutputTokens: 21 }
              : hints,
        }).warnings.join()
      ).toContain("baseURL region");
    }

    // Committed Polly HAR derives exact USD with both auto-detected and explicit provider
    const har = JSON.parse(
      readFileSync(
        "tests/recordings/google_2644829574/gemini-transcribe-1_1109358468/recording.har",
        "utf8"
      )
    ) as { log: { entries: HarEntry[] } };
    const entry = har.log.entries[0];
    for (const meta of [undefined, { provider: "google" }]) {
      const exchange = entryToProviderExchange(entry, meta);
      expect(exchange.provider).toBe("google");
      const actual = extractActual(exchange);
      expect(actual.warnings).toEqual([]);
      expect(actual.uncoveredCharge).toBeUndefined();
      expect(actual.basis).toBe("derived");
      expect(actual.usage.inputTokens).toBe(149);
      expect(actual.usage.audioInputTokens).toBe(149);
      expect(actual.usage.outputTokens).toBe(18);
      expect(actual.derivedUsd).toBeCloseTo(expectedUsd, 12);
    }
  });
  it("does not collapse conflicting regional prices into a scope rate", () => {
    expect(
      alibaba(
        "https://custom.example",
        { ...hints, alibabaDeploymentScope: "Global" },
        "deepseek-v4-pro"
      ).warnings.join()
    ).toContain("regional rates disagree");
  });

  it("prices Google Vertex AI Veo per second by model, resolution, and generateAudio", () => {
    const liteSilent = computeEstimate({
      provider: "google",
      endpoint: "veo-3.1-lite-generate-001",
      baseURL: "https://us-central1-aiplatform.googleapis.com/v1",
      payload: {
        instances: [{ prompt: "A red paper boat" }],
        parameters: {
          durationSeconds: 4,
          resolution: "720p",
          generateAudio: false,
          sampleCount: 1,
        },
      },
    });
    expect(liteSilent.warnings).toEqual([]);
    expect(liteSilent.usd).toBeCloseTo(0.12, 12);

    const fastDefault = computeEstimate({
      provider: "google",
      endpoint: "veo-3.1-fast-generate-001",
      payload: {
        instances: [{ prompt: "A red paper boat" }],
      },
    });
    expect(fastDefault.warnings).toEqual([]);
    expect(fastDefault.usd).toBeCloseTo(0.8, 12);

    const flagship4k = computeEstimate({
      provider: "google",
      endpoint: "veo-3.1-generate-001",
      payload: {
        instances: [{ prompt: "A red paper boat" }],
        parameters: {
          durationSeconds: 8,
          resolution: "4k",
          generateAudio: true,
        },
      },
    });
    expect(flagship4k.warnings).toEqual([]);
    expect(flagship4k.usd).toBeCloseTo(4.8, 12);
  });
});
