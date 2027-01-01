import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { createWaveSpeed, WaveSpeedError } from "@apicity/wavespeed";
import {
  WaveSpeedAceMusicAceMusicV1RequestSchema,
  WaveSpeedAlibabaHappyhorse1p0VideoEditRequestSchema,
  WaveSpeedAlibabaHappyhorse1p1ImageToVideoRequestSchema,
  WaveSpeedAlibabaHappyhorse1p1ReferenceToVideoRequestSchema,
  WaveSpeedAlibabaWan2p7VideoEditRequestSchema,
  WaveSpeedAlibabaWan3p0ImageToVideoRequestSchema,
  WaveSpeedAlibabaWan3p0ReferenceToVideoRequestSchema,
  WaveSpeedAlibabaWan3p0TextToVideoRequestSchema,
  WaveSpeedAlibabaWan3p0VideoEditRequestSchema,
  WaveSpeedBlackForestLabsFlux3ImageToVideoRequestSchema,
  WaveSpeedBlackForestLabsFlux3TextToVideoRequestSchema,
  WaveSpeedBlackForestLabsFlux3p1ImageEditRequestSchema,
  WaveSpeedBlackForestLabsFlux3p1ImageTextToImageRequestSchema,
  WaveSpeedBytedanceSeedance2p0ImageToVideoRequestSchema,
  WaveSpeedBytedanceSeedance2p0ReferenceToVideoRequestSchema,
  WaveSpeedBytedanceSeedance2p0TextToVideoRequestSchema,
  WaveSpeedBytedanceSeedance2p0VideoEditRequestSchema,
  WaveSpeedBytedanceSeedance2p5FlashImageToVideoRequestSchema,
  WaveSpeedBytedanceSeedance2p5FlashReferenceToVideoRequestSchema,
  WaveSpeedBytedanceSeedance2p5ImageToVideoRequestSchema,
  WaveSpeedBytedanceSeedance2p5ReferenceToVideoRequestSchema,
  WaveSpeedBytedanceSeedance2p5TextToVideoRequestSchema,
  WaveSpeedBytedanceSeedance2p5VideoEditRequestSchema,
  WaveSpeedBytedanceSeedreamV5p5EditRequestSchema,
  WaveSpeedBytedanceSeedreamV5p5LayerDecompositionRequestSchema,
  WaveSpeedElevenlabsElevenV4RequestSchema,
  WaveSpeedElevenlabsElevenV4TurboRequestSchema,
  WaveSpeedElevenlabsMusicRequestSchema,
  WaveSpeedElevenlabsMusicV2RequestSchema,
  WaveSpeedElevenlabsScribeV3RequestSchema,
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
  WaveSpeedGoogleGemini3p8FlashVoiceSchema,
  WaveSpeedHeygenVideo1p0ReferenceToVideoRequestSchema,
  WaveSpeedHeygenVideo1p0TextToVideoRequestSchema,
  WaveSpeedHeygenVoiceRequestSchema,
  WaveSpeedHeygenVoiceTurboRequestSchema,
  WaveSpeedKwaivgiKlingImageV4p0EditRequestSchema,
  WaveSpeedKwaivgiKlingImageV4p0ImageSetRequestSchema,
  WaveSpeedKwaivgiKlingImageV4p0LongImageRequestSchema,
  WaveSpeedKwaivgiKlingImageV4p0TextToImageRequestSchema,
  WaveSpeedKwaivgiKlingVideoO3ProVideoEditRequestSchema,
  WaveSpeedMicrosoftMaiImage2p7EditRequestSchema,
  WaveSpeedMicrosoftMaiImage2p7FlashEditRequestSchema,
  WaveSpeedMicrosoftMaiImage2p7TextToImageRequestSchema,
  WaveSpeedMurekaAiMurekaV9GenerateBgmRequestSchema,
  WaveSpeedMurekaAiMurekaV9GenerateSongRequestSchema,
  WaveSpeedMurekaAiMurekaV9p5GenerateBgmRequestSchema,
  WaveSpeedMurekaAiMurekaV9p5GenerateSongRequestSchema,
  WaveSpeedMurekaAiMurekaV9p5PromptToSongRequestSchema,
  WaveSpeedMurekaAiMurekaV9p6GenerateBgmRequestSchema,
  WaveSpeedMurekaAiMurekaV9p6GenerateSongRequestSchema,
  WaveSpeedMinimaxH3ImageToVideoRequestSchema,
  WaveSpeedMinimaxH3ReferenceToVideoRequestSchema,
  WaveSpeedMinimaxH3TextToVideoRequestSchema,
  WaveSpeedOpenaiGptImage2EditRequestSchema,
  WaveSpeedOpenaiGptImage2TextToImageRequestSchema,
  WaveSpeedOpenaiGptImage2p5SunburstEditRequestSchema,
  WaveSpeedOpenaiGptImage2p5SunburstTextToImageRequestSchema,
  WaveSpeedOpenaiGptImage2p6FlareEditRequestSchema,
  WaveSpeedOpenaiGptImage2p6FlareTextToImageRequestSchema,
  WaveSpeedOpenaiGptImage2p6SunburstEditRequestSchema,
  WaveSpeedOpenaiGptImage2p6SunburstTextToImageRequestSchema,
  WaveSpeedPredictionStatusSchema,
  WaveSpeedPrunaAiPVideo2ProImageToVideoRequestSchema,
  WaveSpeedRunwaymlAleph2RequestSchema,
  WaveSpeedSkyworkAiSkyreelsV4TextToVideoRequestSchema,
  WaveSpeedSkyworkAiSkyreelsV4ImageToVideoRequestSchema,
  WaveSpeedSkyworkAiSkyreelsV4ReferenceToVideoRequestSchema,
  WaveSpeedWavespeedAiMinimaxH3VideoEditRequestSchema,
  WaveSpeedXAiGrokImagineImageV2p0TextToImageRequestSchema,
  WaveSpeedXAiGrokImagineVideoV1p5ImageToVideoRequestSchema,
  WaveSpeedXAiGrokImagineVideoV1p5ReferenceToVideoRequestSchema,
} from "@apicity/wavespeed/zod";
import aceMusic from "../fixtures/wavespeed-evidence/ace-music-ace-music-v1-2026-12-28.json";
import murekaV9p6Bgm from "../fixtures/wavespeed-evidence/mureka-ai-mureka-v9-6-generate-bgm-2026-12-29.json";
import murekaV9p6Song from "../fixtures/wavespeed-evidence/mureka-ai-mureka-v9-6-generate-song-2026-12-29.json";

interface CapturedRequest {
  url: string;
  init: RequestInit;
}

function capture(respond: () => Response) {
  const requests: CapturedRequest[] = [];
  const fetch: typeof globalThis.fetch = async (url, init) => {
    requests.push({ url: String(url), init: init ?? {} });
    return respond();
  };
  return { requests, fetch };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

// The documented history sample, as a result read answers it.
const COMPLETED = {
  code: 200,
  message: "success",
  data: {
    id: "e6832d4abffb4d79bfbca19783fca133",
    model: "wavespeed-ai/z-image/turbo",
    outputs: ["https://example.com/output/example.jpeg"],
    urls: {
      get: "https://api.wavespeed.ai/api/v3/predictions/e6832d4abffb4d79bfbca19783fca133/result",
    },
    status: "completed",
    created_at: "2025-05-19T06:09:15.948268264Z",
    error: "",
    timings: { inference: 25729 },
  },
};

// Never answers; rejects once the request's signal aborts.
const hangingFetch: typeof globalThis.fetch = (_url, init) =>
  new Promise((_resolve, reject) => {
    init?.signal?.addEventListener(
      "abort",
      () => reject(new Error("aborted")),
      { once: true }
    );
  });

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("wavespeed provider", () => {
  it("reads a prediction with the key as a Bearer token", async () => {
    const { requests, fetch } = capture(() => jsonResponse(COMPLETED));
    const wavespeed = createWaveSpeed({ apiKey: "ws-key", fetch });

    await expect(
      wavespeed.api.v3.predictions.result(COMPLETED.data.id)
    ).resolves.toEqual(COMPLETED);

    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe(
      "https://api.wavespeed.ai/api/v3/predictions/e6832d4abffb4d79bfbca19783fca133/result"
    );
    expect(requests[0].init.method).toBe("GET");
    expect(requests[0].init.headers).toEqual({
      Authorization: "Bearer ws-key",
    });
    expect(requests[0].init.body).toBeUndefined();
  });

  it("reads WAVESPEED_API_KEY when no apiKey is passed", async () => {
    vi.stubEnv("WAVESPEED_API_KEY", "env-key");
    const { requests, fetch } = capture(() => jsonResponse(COMPLETED));

    await createWaveSpeed({ fetch }).api.v3.predictions.result("abc");

    expect(requests[0].init.headers).toEqual({
      Authorization: "Bearer env-key",
    });
  });

  it("rejects without a key before sending anything", async () => {
    vi.stubEnv("WAVESPEED_API_KEY", "");
    const { requests, fetch } = capture(() => jsonResponse(COMPLETED));

    const error = await createWaveSpeed({ fetch })
      .api.v3.predictions.result("abc")
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(WaveSpeedError);
    expect(error).toMatchObject({
      name: "WaveSpeedError",
      message:
        "WaveSpeed API key is required. Pass apiKey or set WAVESPEED_API_KEY.",
      status: 401,
    });
    expect(requests).toHaveLength(0);
  });

  it("redacts the key from an error body that echoes it", async () => {
    const { fetch } = capture(() =>
      jsonResponse({ code: 401, message: "Invalid API key ws-key." }, 401)
    );

    const error = (await createWaveSpeed({ apiKey: "ws-key", fetch })
      .api.v3.predictions.result("abc")
      .catch((caught: unknown) => caught)) as WaveSpeedError;

    expect(error.message).toBe(
      "WaveSpeed API error 401: Invalid API key [REDACTED]."
    );
    expect(error.code).toBe(401);
    expect(JSON.stringify(error.body)).not.toContain("ws-key");
  });

  it("rejects a non-JSON error with its status and a bounded message", async () => {
    const page = `<html>${"x".repeat(500)}</html>`;
    const { fetch } = capture(() => new Response(page, { status: 502 }));

    const error = (await createWaveSpeed({ apiKey: "ws-key", fetch })
      .api.v3.predictions.result("abc")
      .catch((caught: unknown) => caught)) as WaveSpeedError;

    expect(error).toMatchObject({
      name: "WaveSpeedError",
      status: 502,
      body: page,
    });
    expect(error.code).toBeUndefined();
    expect(error.message).toBe(
      `WaveSpeed API error 502: ${page.slice(0, 200)}`
    );
  });

  it("reports a timeout as 408, a caller abort as 499 and no response as 500", async () => {
    await expect(
      createWaveSpeed({
        apiKey: "ws-key",
        timeout: 1,
        fetch: hangingFetch,
      }).api.v3.predictions.result("abc")
    ).rejects.toMatchObject({ status: 408 });

    const caller = new AbortController();
    const pending = createWaveSpeed({
      apiKey: "ws-key",
      fetch: hangingFetch,
    }).api.v3.predictions.result("abc", caller.signal);
    caller.abort();
    await expect(pending).rejects.toMatchObject({ status: 499 });

    await expect(
      createWaveSpeed({
        apiKey: "ws-key",
        fetch: async () => {
          throw new TypeError("fetch failed");
        },
      }).api.v3.predictions.result("abc")
    ).rejects.toMatchObject({
      message: "WaveSpeed request failed: fetch failed",
      status: 500,
    });
  });

  it("lists the documented prediction statuses", () => {
    expect(WaveSpeedPredictionStatusSchema.options).toEqual([
      "created",
      "processing",
      "completed",
      "failed",
      "cancelled",
      "timeout",
      "deleted",
    ]);
    expect(WaveSpeedPredictionStatusSchema.safeParse("queued").success).toBe(
      false
    );
  });
});

describe("wavespeed ace-music/ace-music-v1", () => {
  const schema = WaveSpeedAceMusicAceMusicV1RequestSchema;
  const catalog = aceMusic.request_schema;

  it("submits a prompt alone without injecting the optional fields", async () => {
    const { requests, fetch } = capture(() => jsonResponse(COMPLETED));
    const { aceMusicV1 } = createWaveSpeed({ apiKey: "ws-key", fetch }).api.v3
      .aceMusic;
    expect(aceMusicV1.schema).toBe(schema);
    const payload = { prompt: "Fingerpicked folk guitar" };
    await aceMusicV1(schema.parse(payload));
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe(
      "https://api.wavespeed.ai/api/v3/ace-music/ace-music-v1"
    );
    expect(requests[0].init.method).toBe("POST");
    expect(JSON.parse(String(requests[0].init.body))).toEqual(payload);
  });

  it("matches the catalog fields, formats and inclusive limits", () => {
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    const { prompt, lyrics, duration, output_format } = catalog.properties;
    expect(z.toJSONSchema(schema)).toMatchObject({
      required: catalog.required,
      additionalProperties: catalog.additionalProperties,
      properties: {
        prompt: { minLength: 1, maxLength: prompt.maxLength },
        lyrics: { maxLength: lyrics.maxLength },
        duration: {
          type: "integer",
          minimum: duration.minimum,
          maximum: duration.maximum,
        },
        output_format: { enum: output_format.enum },
      },
    });
    const longest = { prompt: "a".repeat(2000), lyrics: "b".repeat(5000) };
    expect(schema.parse(longest)).toEqual(longest);
    for (const { inputs } of aceMusic.quotes) {
      expect(schema.parse(inputs)).toEqual(inputs);
    }
  });

  it("rejects the format WaveSpeed refused and invalid song inputs", () => {
    expect(aceMusic.validation.status).toBe(400);
    const prompt = "Piano ballad";
    for (const body of [
      aceMusic.validation.inputs,
      { lyrics: "Words alone" },
      { prompt: "" },
      { prompt: "a".repeat(2001) },
      { prompt, lyrics: "b".repeat(5001) },
      { prompt, duration: 29 },
      { prompt, duration: 30.5 },
      { prompt, duration: 361 },
      { prompt, instrumental: true },
    ]) {
      expect(schema.safeParse(body).success).toBe(false);
    }
  });
});

describe("wavespeed alibaba/wan-3.0/text-to-video", () => {
  // The payload tests/integration/wavespeed-alibaba-wan-3-0-text-to-video.test.ts
  // recorded.
  const RECORDED = {
    prompt: "A red paper boat drifts across a calm pond at sunrise.",
    resolution: "480p",
    duration: 2,
    generate_audio: false,
  };

  it("rejects values off WaveSpeed's grid", () => {
    for (const [field, value] of [
      ["resolution", "360p"],
      ["aspect_ratio", "21:9"],
      ["duration", 1],
      ["duration", 31],
      ["duration", 2.5],
    ] as const) {
      expect(
        WaveSpeedAlibabaWan3p0TextToVideoRequestSchema.safeParse({
          ...RECORDED,
          [field]: value,
        }).success,
        `${field} ${value}`
      ).toBe(false);
    }
    expect(
      WaveSpeedAlibabaWan3p0TextToVideoRequestSchema.safeParse({
        resolution: "480p",
      }).success
    ).toBe(false);
  });
});

describe("wavespeed heygen/video-1.0/image-to-video", () => {
  const schema = createWaveSpeed({ apiKey: "ws-key" }).api.v3.heygen.video1p0
    .imageToVideo.schema;
  const minimal = {
    image: "https://example.com/cat.jpg",
    prompt: "Cat blinks.",
  };

  it("accepts the required fields and documented upper limits", () => {
    expect(schema.safeParse(minimal).success).toBe(true);
    expect(
      schema.safeParse({
        ...minimal,
        duration: 15,
        resolution: "2k",
        seed: 2147483647,
        prompt_enhancement: "quality",
      }).success
    ).toBe(true);
  });

  it.each([
    ["image", ""],
    ["prompt", ""],
    ["prompt", "a".repeat(32001)],
    ["duration", 4],
    ["duration", 16],
    ["duration", 5.5],
    ["resolution", "720p"],
    ["prompt_enhancement", "on"],
    ["seed", -1],
    ["seed", 2147483648],
  ])("rejects an out-of-range %s", (field, value) => {
    expect(schema.safeParse({ ...minimal, [field]: value }).success).toBe(
      false
    );
  });
});

describe("wavespeed heygen/video-1.0/text-to-video", () => {
  // The payload tests/integration/wavespeed-heygen-video-1-0-text-to-video.test.ts
  // recorded.
  const RECORDED = {
    prompt: "A red paper boat drifts across a calm pond at sunrise.",
    duration: 5,
    resolution: "480p",
  };

  it("rejects values off WaveSpeed's grid", () => {
    for (const [field, value] of [
      ["resolution", "720p"],
      ["aspect_ratio", "2:1"],
      ["duration", 4],
      ["duration", 16],
      ["prompt_enhancement", "max"],
      ["seed", -1],
    ] as const) {
      expect(
        WaveSpeedHeygenVideo1p0TextToVideoRequestSchema.safeParse({
          ...RECORDED,
          [field]: value,
        }).success,
        `${field} ${value}`
      ).toBe(false);
    }
  });
});

describe("wavespeed minimax/h3/text-to-video", () => {
  // The payload tests/integration/wavespeed-minimax-h3-text-to-video.test.ts
  // recorded.
  const RECORDED = {
    prompt: "A red paper boat drifts across a calm pond at sunrise.",
    resolution: "768p",
    duration: 4,
  };

  it("rejects values off WaveSpeed's grid", () => {
    for (const [field, value] of [
      ["resolution", "1080p"],
      ["aspect_ratio", "2:1"],
      ["duration", 3],
      ["duration", 16],
      ["duration", 4.5],
    ] as const) {
      expect(
        WaveSpeedMinimaxH3TextToVideoRequestSchema.safeParse({
          ...RECORDED,
          [field]: value,
        }).success,
        `${field} ${value}`
      ).toBe(false);
    }
  });
});

describe("wavespeed bytedance/seedance-2.5/text-to-video", () => {
  // The payload tests/integration/wavespeed-bytedance-seedance-2-5-text-to-video.test.ts
  // recorded.
  const RECORDED = {
    prompt: "A red paper boat drifts across a calm pond at sunrise.",
    resolution: "480p",
    duration: 4,
    generate_audio: false,
  };

  it("rejects values off WaveSpeed's grid", () => {
    const url = "https://example.com/clip.mp4";
    for (const [field, value] of [
      ["resolution", "2k"],
      ["aspect_ratio", "2:1"],
      ["duration", 3],
      ["duration", 31],
      ["reference_videos", Array(11).fill(url)],
      ["reference_images", Array(31).fill(url)],
      ["output_format", "webm"],
    ] as const) {
      expect(
        WaveSpeedBytedanceSeedance2p5TextToVideoRequestSchema.safeParse({
          ...RECORDED,
          [field]: value,
        }).success,
        field
      ).toBe(false);
    }
    for (const format of ["mp4", "mov"] as const) {
      expect(
        WaveSpeedBytedanceSeedance2p5TextToVideoRequestSchema.safeParse({
          ...RECORDED,
          output_format: format,
        }).success,
        format
      ).toBe(true);
    }
  });
});

describe("wavespeed black-forest-labs/flux-3/text-to-video", () => {
  // The payload tests/integration/wavespeed-black-forest-labs-flux-3-text-to-video.test.ts
  // recorded.
  const RECORDED = {
    prompt: "A red paper boat drifts across a calm pond at sunrise.",
    resolution: "720p",
    duration: 5,
    generate_audio: false,
  };

  it("rejects values off WaveSpeed's grid", () => {
    for (const [field, value] of [
      ["resolution", "480p"],
      ["aspect_ratio", "5:2"],
      ["duration", 4],
      ["duration", 21],
    ] as const) {
      expect(
        WaveSpeedBlackForestLabsFlux3TextToVideoRequestSchema.safeParse({
          ...RECORDED,
          [field]: value,
        }).success,
        `${field} ${value}`
      ).toBe(false);
    }
  });
});

describe("wavespeed bytedance/seedance-2.0/text-to-video", () => {
  // The payload tests/integration/wavespeed-bytedance-seedance-2-0-text-to-video.test.ts
  // recorded.
  const RECORDED = {
    prompt: "A red paper boat drifts across a calm pond at sunrise.",
    resolution: "480p",
    duration: 4,
    generate_audio: false,
  };

  it("rejects values off WaveSpeed's grid", () => {
    const url = "https://example.com/clip.mp4";
    for (const [field, value] of [
      ["resolution", "2k"],
      ["aspect_ratio", "2:1"],
      ["duration", 3],
      ["duration", 16],
      ["reference_videos", Array(4).fill(url)],
      ["reference_images", Array(10).fill(url)],
    ] as const) {
      expect(
        WaveSpeedBytedanceSeedance2p0TextToVideoRequestSchema.safeParse({
          ...RECORDED,
          [field]: value,
        }).success,
        field
      ).toBe(false);
    }
  });
});

describe("wavespeed google/gemini-omni-1.1-flash/text-to-video", () => {
  // The payload tests/integration/wavespeed-google-gemini-omni-1-1-flash-text-to-video.test.ts
  // recorded.
  const RECORDED = {
    prompt: "A red paper boat drifts across a calm pond at sunrise.",
    resolution: "360p",
    duration: 3,
  };

  it("rejects values off WaveSpeed's grid", () => {
    for (const [field, value] of [
      ["resolution", "480p"],
      ["aspect_ratio", "1:1"],
      ["duration", 2],
      ["duration", 11],
    ] as const) {
      expect(
        WaveSpeedGoogleGeminiOmni1p1FlashTextToVideoRequestSchema.safeParse({
          ...RECORDED,
          [field]: value,
        }).success,
        `${field} ${value}`
      ).toBe(false);
    }
  });
});

describe("wavespeed google/gemini-omni-1.2-flash/text-to-video", () => {
  // The payload tests/integration/wavespeed-google-gemini-omni-1-2-flash-text-to-video.test.ts
  // recorded.
  const RECORDED = {
    prompt: "A red paper boat drifts across a calm pond at sunrise.",
    resolution: "360p",
    duration: 3,
  };

  it("accepts the 15-second maximum", () => {
    expect(
      WaveSpeedGoogleGeminiOmni1p2FlashTextToVideoRequestSchema.safeParse({
        ...RECORDED,
        duration: 15,
      }).success
    ).toBe(true);
  });

  it("rejects values off WaveSpeed's grid", () => {
    for (const [field, value] of [
      ["resolution", "480p"],
      ["aspect_ratio", "1:1"],
      ["duration", 2],
      ["duration", 16],
      ["duration", 3.5],
    ] as const) {
      expect(
        WaveSpeedGoogleGeminiOmni1p2FlashTextToVideoRequestSchema.safeParse({
          ...RECORDED,
          [field]: value,
        }).success,
        `${field} ${value}`
      ).toBe(false);
    }
  });
});

describe("wavespeed minimax/h3/image-to-video", () => {
  // The payload tests/integration/wavespeed-minimax-h3-image-to-video.test.ts
  // recorded.
  const RECORDED = {
    prompt: "The cat slowly blinks and turns its head toward the window.",
    image:
      "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg",
    resolution: "768p",
    duration: 4,
  };

  it("rejects values off WaveSpeed's grid", () => {
    for (const [field, value] of [
      ["resolution", "1080p"],
      ["duration", 3],
      ["duration", 16],
      ["prompt", "x".repeat(7001)],
    ] as const) {
      expect(
        WaveSpeedMinimaxH3ImageToVideoRequestSchema.safeParse({
          ...RECORDED,
          [field]: value,
        }).success,
        field
      ).toBe(false);
    }
    expect(
      WaveSpeedMinimaxH3ImageToVideoRequestSchema.safeParse({
        ...RECORDED,
        image: undefined,
      }).success
    ).toBe(false);
  });

  it("holds the catalog's prompt limits on the text-to-video siblings", () => {
    expect(
      WaveSpeedMinimaxH3TextToVideoRequestSchema.safeParse({
        prompt: "x".repeat(7001),
      }).success
    ).toBe(false);
    expect(
      WaveSpeedHeygenVideo1p0TextToVideoRequestSchema.safeParse({ prompt: "" })
        .success
    ).toBe(false);
    expect(
      WaveSpeedHeygenVideo1p0TextToVideoRequestSchema.safeParse({
        prompt: "x".repeat(32001),
      }).success
    ).toBe(false);
  });
});

describe("wavespeed bytedance/seedance-2.5/image-to-video", () => {
  // The payload tests/integration/wavespeed-bytedance-seedance-2-5-image-to-video.test.ts
  // recorded.
  const RECORDED = {
    prompt: "The cat slowly blinks and turns its head toward the window.",
    image:
      "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg",
    resolution: "480p",
    duration: 4,
    generate_audio: false,
  };

  it("rejects values off WaveSpeed's grid", () => {
    for (const [field, value] of [
      ["resolution", "2k"],
      ["duration", 3],
      ["duration", 31],
      ["image", undefined],
      ["output_format", "webm"],
    ] as const) {
      expect(
        WaveSpeedBytedanceSeedance2p5ImageToVideoRequestSchema.safeParse({
          ...RECORDED,
          [field]: value,
        }).success,
        `${field} ${String(value)}`
      ).toBe(false);
    }
    for (const format of ["mp4", "mov"] as const) {
      expect(
        WaveSpeedBytedanceSeedance2p5ImageToVideoRequestSchema.safeParse({
          ...RECORDED,
          output_format: format,
        }).success,
        format
      ).toBe(true);
    }
  });
});

describe("wavespeed google/gemini-omni-1.1-flash/image-to-video", () => {
  // The payload tests/integration/wavespeed-google-gemini-omni-1-1-flash-image-to-video.test.ts
  // recorded.
  const RECORDED = {
    image:
      "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg",
    prompt: "The cat slowly blinks and turns its head toward the window.",
    resolution: "360p",
    duration: 3,
  };

  it("rejects values off WaveSpeed's grid", () => {
    for (const [field, value] of [
      ["resolution", "480p"],
      ["aspect_ratio", "1:1"],
      ["duration", 2],
      ["duration", 11],
      ["image", undefined],
    ] as const) {
      expect(
        WaveSpeedGoogleGeminiOmni1p1FlashImageToVideoRequestSchema.safeParse({
          ...RECORDED,
          [field]: value,
        }).success,
        `${field} ${value}`
      ).toBe(false);
    }
  });
});

describe("wavespeed alibaba/wan-3.0/image-to-video", () => {
  // The payload tests/integration/wavespeed-alibaba-wan-3-0-image-to-video.test.ts
  // recorded.
  const RECORDED = {
    prompt: "The cat slowly blinks and turns its head toward the window.",
    image:
      "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg",
    resolution: "480p",
    duration: 2,
    generate_audio: false,
  };

  it("rejects values off WaveSpeed's grid", () => {
    for (const [field, value] of [
      ["resolution", "360p"],
      ["aspect_ratio", "21:9"],
      ["duration", 1],
      ["duration", 31],
      ["image", undefined],
    ] as const) {
      expect(
        WaveSpeedAlibabaWan3p0ImageToVideoRequestSchema.safeParse({
          ...RECORDED,
          [field]: value,
        }).success,
        `${field} ${value}`
      ).toBe(false);
    }
  });
});

describe("wavespeed bytedance/seedance-2.0/image-to-video", () => {
  // The payload tests/integration/wavespeed-bytedance-seedance-2-0-image-to-video.test.ts
  // recorded.
  const RECORDED = {
    prompt: "The cat slowly blinks and turns its head toward the window.",
    image:
      "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg",
    resolution: "480p",
    duration: 4,
    generate_audio: false,
  };

  it("rejects values off WaveSpeed's grid", () => {
    for (const [field, value] of [
      ["resolution", "2k"],
      ["aspect_ratio", "2:1"],
      ["duration", 3],
      ["duration", 16],
      ["image", undefined],
    ] as const) {
      expect(
        WaveSpeedBytedanceSeedance2p0ImageToVideoRequestSchema.safeParse({
          ...RECORDED,
          [field]: value,
        }).success,
        `${field} ${value}`
      ).toBe(false);
    }
  });
});

describe("wavespeed black-forest-labs/flux-3/image-to-video", () => {
  // The payload tests/integration/wavespeed-black-forest-labs-flux-3-image-to-video.test.ts
  // recorded.
  const RECORDED = {
    prompt: "The cat slowly blinks and turns its head toward the window.",
    image:
      "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg",
    resolution: "720p",
    duration: 5,
    generate_audio: false,
  };

  it("rejects values off WaveSpeed's grid", () => {
    for (const [field, value] of [
      ["resolution", "480p"],
      ["aspect_ratio", "5:2"],
      ["duration", 4],
      ["duration", 21],
      ["image", undefined],
    ] as const) {
      expect(
        WaveSpeedBlackForestLabsFlux3ImageToVideoRequestSchema.safeParse({
          ...RECORDED,
          [field]: value,
        }).success,
        `${field} ${value}`
      ).toBe(false);
    }
  });
});

describe("wavespeed x-ai/grok-imagine-video-v1.5/image-to-video", () => {
  // The payload tests/integration/wavespeed-x-ai-grok-imagine-video-v1-5-image-to-video.test.ts
  // recorded.
  const RECORDED = {
    prompt: "The cat slowly blinks and turns its head toward the window.",
    image:
      "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg",
    duration: 1,
    resolution: "480p",
  };

  it("rejects values off WaveSpeed's grid", () => {
    for (const [field, value] of [
      ["resolution", "360p"],
      ["duration", 0],
      ["duration", 16],
      ["image", undefined],
    ] as const) {
      expect(
        WaveSpeedXAiGrokImagineVideoV1p5ImageToVideoRequestSchema.safeParse({
          ...RECORDED,
          [field]: value,
        }).success,
        `${field} ${value}`
      ).toBe(false);
    }
  });
});

describe("wavespeed alibaba/happyhorse-1.1/image-to-video", () => {
  // The payload tests/integration/wavespeed-alibaba-happyhorse-1-1-image-to-video.test.ts
  // recorded.
  const RECORDED = {
    prompt: "The cat slowly blinks and turns its head toward the window.",
    image:
      "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg",
    resolution: "480p",
    duration: 3,
  };

  it("rejects values off WaveSpeed's grid", () => {
    for (const [field, value] of [
      ["resolution", "360p"],
      ["duration", 2],
      ["duration", 16],
      ["prompt", "x".repeat(2501)],
      ["image", undefined],
    ] as const) {
      expect(
        WaveSpeedAlibabaHappyhorse1p1ImageToVideoRequestSchema.safeParse({
          ...RECORDED,
          [field]: value,
        }).success,
        field
      ).toBe(false);
    }
  });
});

describe("wavespeed alibaba/wan-3.0/video-edit", () => {
  // The payload tests/integration/wavespeed-alibaba-wan-3-0-video-edit.test.ts
  // recorded.
  const RECORDED = {
    prompt: "Make the cat's fur bright orange.",
    video:
      "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1-kling-o3-3s.mp4",
    resolution: "480p",
    duration: 2,
    generate_audio: false,
  };

  it("rejects values off WaveSpeed's grid", () => {
    const url = "https://example.com/ref.jpg";
    for (const [field, value] of [
      ["resolution", "360p"],
      ["duration", 1],
      ["duration", 16],
      ["reference_images", Array(11).fill(url)],
      ["video", undefined],
    ] as const) {
      expect(
        WaveSpeedAlibabaWan3p0VideoEditRequestSchema.safeParse({
          ...RECORDED,
          [field]: value,
        }).success,
        field
      ).toBe(false);
    }
  });
});

describe("wavespeed alibaba/wan-3.0/reference-to-video", () => {
  // The payload
  // tests/integration/wavespeed-alibaba-wan-3-0-reference-to-video.test.ts
  // recorded.
  const RECORDED = {
    prompt:
      "The cat from the reference image walks across a sunlit wooden floor.",
    reference_images: [
      "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg",
    ],
    resolution: "480p",
    duration: 2,
    generate_audio: false,
  };

  it("rejects values off WaveSpeed's grid", () => {
    const url = "https://example.com/ref.mp4";
    for (const [field, value] of [
      ["resolution", "360p"],
      ["aspect_ratio", "21:9"],
      ["duration", 1],
      ["duration", 31],
      ["reference_images", Array(11).fill(url)],
      ["reference_videos", Array(6).fill(url)],
      ["reference_audios", Array(6).fill(url)],
      ["prompt", undefined],
    ] as const) {
      expect(
        WaveSpeedAlibabaWan3p0ReferenceToVideoRequestSchema.safeParse({
          ...RECORDED,
          [field]: value,
        }).success,
        field
      ).toBe(false);
    }
  });
});

describe("wavespeed bytedance/seedance-2.5/video-edit", () => {
  // The payload
  // tests/integration/wavespeed-bytedance-seedance-2-5-video-edit.test.ts
  // recorded.
  const RECORDED = {
    prompt: "Make the cat's fur bright orange.",
    video:
      "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1-kling-o3-3s.mp4",
    resolution: "480p",
    generate_audio: false,
  };

  it("rejects values off WaveSpeed's grid", () => {
    const url = "https://example.com/ref.jpg";
    for (const [field, value] of [
      ["resolution", "360p"],
      ["reference_images", Array(31).fill(url)],
      ["reference_audios", Array(11).fill(url)],
      ["video", undefined],
      ["prompt", undefined],
      ["output_format", "webm"],
    ] as const) {
      expect(
        WaveSpeedBytedanceSeedance2p5VideoEditRequestSchema.safeParse({
          ...RECORDED,
          [field]: value,
        }).success,
        field
      ).toBe(false);
    }
    for (const format of ["mp4", "mov"] as const) {
      expect(
        WaveSpeedBytedanceSeedance2p5VideoEditRequestSchema.safeParse({
          ...RECORDED,
          output_format: format,
        }).success,
        format
      ).toBe(true);
    }
  });
});

describe("wavespeed heygen/video-1.0/reference-to-video", () => {
  // The payload
  // tests/integration/wavespeed-heygen-video-1-0-reference-to-video.test.ts
  // recorded.
  const RECORDED = {
    prompt:
      "The cat from the reference image walks across a sunlit wooden floor.",
    reference_images: [
      "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg",
    ],
    duration: 5,
    resolution: "480p",
  };

  it("rejects values off WaveSpeed's grid", () => {
    const url = "https://example.com/ref.mp4";
    for (const [field, value] of [
      ["resolution", "720p"],
      ["aspect_ratio", "1:1"],
      ["prompt_enhancement", "fast"],
      ["duration", 4],
      ["duration", 16],
      ["seed", -1],
      ["prompt", ""],
      ["reference_images", Array(10).fill(url)],
      ["reference_videos", Array(4).fill(url)],
      ["reference_audios", Array(4).fill(url)],
    ] as const) {
      expect(
        WaveSpeedHeygenVideo1p0ReferenceToVideoRequestSchema.safeParse({
          ...RECORDED,
          [field]: value,
        }).success,
        field
      ).toBe(false);
    }
  });
});

describe("wavespeed google/gemini-omni-1.1-flash/video-edit", () => {
  // The payload
  // tests/integration/wavespeed-google-gemini-omni-1-1-flash-video-edit.test.ts
  // recorded.
  const RECORDED = {
    video:
      "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1-kling-o3-3s.mp4",
    prompt: "Make the cat's fur bright orange.",
    resolution: "360p",
  };

  it("rejects values off WaveSpeed's grid", () => {
    for (const [field, value] of [
      ["resolution", "480p"],
      ["video", undefined],
      ["prompt", undefined],
    ] as const) {
      expect(
        WaveSpeedGoogleGeminiOmni1p1FlashVideoEditRequestSchema.safeParse({
          ...RECORDED,
          [field]: value,
        }).success,
        field
      ).toBe(false);
    }
  });
});

describe("wavespeed google/gemini-omni-1.2-flash/video-edit", () => {
  // The payload
  // tests/integration/wavespeed-google-gemini-omni-1-2-flash-video-edit.test.ts
  // recorded.
  const RECORDED = {
    video:
      "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1-kling-o3-3s.mp4",
    prompt: "Make the cat's fur bright orange.",
    resolution: "360p",
  };

  it("rejects values off WaveSpeed's grid", () => {
    for (const [field, value] of [
      ["resolution", "480p"],
      ["video", undefined],
      ["prompt", undefined],
    ] as const) {
      expect(
        WaveSpeedGoogleGeminiOmni1p2FlashVideoEditRequestSchema.safeParse({
          ...RECORDED,
          [field]: value,
        }).success,
        field
      ).toBe(false);
    }
  });
});

describe("wavespeed minimax/h3/reference-to-video", () => {
  // The payload
  // tests/integration/wavespeed-minimax-h3-reference-to-video.test.ts
  // recorded.
  const RECORDED = {
    prompt:
      "The cat from the reference image walks across a sunlit wooden floor.",
    reference_images: [
      "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg",
    ],
    resolution: "768p",
    duration: 4,
  };

  it("rejects values off WaveSpeed's grid", () => {
    const url = "https://example.com/ref.mp4";
    for (const [field, value] of [
      ["resolution", "1080p"],
      ["aspect_ratio", "2:1"],
      ["duration", 3],
      ["duration", 16],
      ["prompt", "x".repeat(7001)],
      ["reference_images", Array(10).fill(url)],
      ["reference_videos", Array(4).fill(url)],
      ["reference_audios", Array(4).fill(url)],
    ] as const) {
      expect(
        WaveSpeedMinimaxH3ReferenceToVideoRequestSchema.safeParse({
          ...RECORDED,
          [field]: value,
        }).success,
        field
      ).toBe(false);
    }
  });
});

describe("wavespeed wavespeed-ai/minimax-h3/video-edit", () => {
  // The payload
  // tests/integration/wavespeed-wavespeed-ai-minimax-h3-video-edit.test.ts
  // recorded.
  const RECORDED = {
    prompt: "Make the cat's fur bright orange.",
    video:
      "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1-kling-o3-3s.mp4",
    resolution: "480p",
    duration: 3,
    generate_audio: false,
  };

  it("rejects values off WaveSpeed's grid", () => {
    const url = "https://example.com/ref.jpg";
    for (const [field, value] of [
      ["resolution", "720p"],
      ["aspect_ratio", "2:1"],
      ["duration", 2],
      ["duration", 16],
      ["reference_images", Array(10).fill(url)],
      ["reference_audios", Array(4).fill(url)],
      ["video", undefined],
    ] as const) {
      expect(
        WaveSpeedWavespeedAiMinimaxH3VideoEditRequestSchema.safeParse({
          ...RECORDED,
          [field]: value,
        }).success,
        field
      ).toBe(false);
    }
  });

  it("follows the 2026-11-30 catalog field for field, with the prompt expansion switch", () => {
    const evidence = JSON.parse(
      readFileSync(
        "tests/fixtures/wavespeed-evidence/wavespeed-ai-minimax-h3-video-edit-2026-11-30.json",
        "utf8"
      )
    ) as {
      catalog: {
        request_schema: {
          required: string[];
          "x-order-properties": string[];
          properties: Record<string, { type: string; default?: unknown }>;
        };
      };
    };
    const catalog = evidence.catalog.request_schema;
    const shape = WaveSpeedWavespeedAiMinimaxH3VideoEditRequestSchema.shape;
    expect(Object.keys(shape)).toEqual(catalog["x-order-properties"]);
    expect(
      Object.entries(shape)
        .filter(([, field]) => !field.safeParse(undefined).success)
        .map(([name]) => name)
        .sort()
    ).toEqual([...catalog.required].sort());

    expect(catalog.properties.enable_prompt_expansion).toMatchObject({
      type: "boolean",
      default: true,
    });
    // WaveSpeed flipped the default from true (2026-11-30 snapshot) to false
    // (re-read 2027-01-01, ac-17vkzt).
    expect(shape.enable_prompt_expansion.description).toContain(
      "WaveSpeed default: false."
    );
    for (const value of [true, false]) {
      expect(
        WaveSpeedWavespeedAiMinimaxH3VideoEditRequestSchema.parse({
          ...RECORDED,
          enable_prompt_expansion: value,
        }).enable_prompt_expansion
      ).toBe(value);
    }
    expect(
      WaveSpeedWavespeedAiMinimaxH3VideoEditRequestSchema.safeParse({
        ...RECORDED,
        enable_prompt_expansion: "yes",
      }).success
    ).toBe(false);
  });
});

describe("wavespeed bytedance/seedance-2.5/reference-to-video", () => {
  // The payload
  // tests/integration/wavespeed-bytedance-seedance-2-5-reference-to-video.test.ts
  // recorded.
  const RECORDED = {
    prompt:
      "The cat from the reference image walks across a sunlit wooden floor.",
    reference_images: [
      "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg",
    ],
    resolution: "480p",
    duration: 4,
    generate_audio: false,
  };

  it("rejects values off WaveSpeed's grid", () => {
    const url = "https://example.com/ref.mp4";
    for (const [field, value] of [
      ["resolution", "360p"],
      ["aspect_ratio", "9:21"],
      ["duration", 3],
      ["duration", 31],
      ["reference_images", Array(31).fill(url)],
      ["reference_videos", Array(11).fill(url)],
      ["reference_audios", Array(11).fill(url)],
      ["prompt", undefined],
      ["output_format", "webm"],
    ] as const) {
      expect(
        WaveSpeedBytedanceSeedance2p5ReferenceToVideoRequestSchema.safeParse({
          ...RECORDED,
          [field]: value,
        }).success,
        field
      ).toBe(false);
    }
    for (const format of ["mp4", "mov"] as const) {
      expect(
        WaveSpeedBytedanceSeedance2p5ReferenceToVideoRequestSchema.safeParse({
          ...RECORDED,
          output_format: format,
        }).success,
        format
      ).toBe(true);
    }
  });
});

describe("wavespeed Seedance 2.5 catalog field order 2026-11-30", () => {
  it("places output_format last, matching the catalog", () => {
    const evidence = JSON.parse(
      readFileSync(
        "tests/fixtures/wavespeed-evidence/bytedance-seedance-2-5-2026-11-30.json",
        "utf8"
      )
    ) as { models: { id: string; order: string[] }[] };
    const schemas = {
      "bytedance/seedance-2.5/image-to-video":
        WaveSpeedBytedanceSeedance2p5ImageToVideoRequestSchema,
      "bytedance/seedance-2.5/text-to-video":
        WaveSpeedBytedanceSeedance2p5TextToVideoRequestSchema,
      "bytedance/seedance-2.5/video-edit":
        WaveSpeedBytedanceSeedance2p5VideoEditRequestSchema,
      "bytedance/seedance-2.5/reference-to-video":
        WaveSpeedBytedanceSeedance2p5ReferenceToVideoRequestSchema,
    } as const;
    for (const model of evidence.models) {
      const schema = schemas[model.id as keyof typeof schemas];
      expect(Object.keys(schema.shape), model.id).toEqual(model.order);
      expect(model.order.at(-1), model.id).toBe("output_format");
      expect(schema.shape.output_format.description).toContain(
        "WaveSpeed default: `mp4`."
      );
    }
  });
});

describe("wavespeed alibaba/happyhorse-1.0/video-edit", () => {
  // The payload
  // tests/integration/wavespeed-alibaba-happyhorse-1-0-video-edit.test.ts
  // recorded.
  const RECORDED = {
    prompt: "Make the cat's fur bright orange.",
    video:
      "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1-kling-o3-3s.mp4",
    resolution: "720p",
  };

  it("takes up to 5 reference images", () => {
    const url = "https://example.com/ref.jpg";

    expect(
      WaveSpeedAlibabaHappyhorse1p0VideoEditRequestSchema.safeParse({
        ...RECORDED,
        images: Array(5).fill(url),
      }).success
    ).toBe(true);
  });

  it("rejects values off WaveSpeed's grid", () => {
    const url = "https://example.com/ref.jpg";
    for (const [field, value] of [
      ["resolution", "480p"],
      ["images", Array(6).fill(url)],
      ["seed", 1.5],
      ["prompt", undefined],
      ["video", undefined],
    ] as const) {
      expect(
        WaveSpeedAlibabaHappyhorse1p0VideoEditRequestSchema.safeParse({
          ...RECORDED,
          [field]: value,
        }).success,
        field
      ).toBe(false);
    }
  });
});

describe("wavespeed bytedance/seedance-2.0/video-edit", () => {
  // The payload
  // tests/integration/wavespeed-bytedance-seedance-2-0-video-edit.test.ts
  // recorded.
  const RECORDED = {
    prompt: "Make the cat's fur bright orange.",
    video:
      "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1-kling-o3-3s.mp4",
    resolution: "480p",
    duration: 4,
    generate_audio: false,
  };

  it("rejects values off WaveSpeed's grid", () => {
    const url = "https://example.com/ref.jpg";
    for (const [field, value] of [
      ["resolution", "540p"],
      ["aspect_ratio", "2:1"],
      ["duration", 3],
      ["duration", 16],
      ["reference_images", Array(10).fill(url)],
      ["reference_audios", Array(4).fill(url)],
      ["prompt", undefined],
      ["video", undefined],
    ] as const) {
      expect(
        WaveSpeedBytedanceSeedance2p0VideoEditRequestSchema.safeParse({
          ...RECORDED,
          [field]: value,
        }).success,
        field
      ).toBe(false);
    }
  });
});

describe("wavespeed bytedance/seedance-2.0/reference-to-video", () => {
  // The payload
  // tests/integration/wavespeed-bytedance-seedance-2-0-reference-to-video.test.ts
  // recorded.
  const RECORDED = {
    prompt:
      "The cat from the reference image walks across a sunlit wooden floor.",
    reference_images: [
      "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg",
    ],
    resolution: "480p",
    duration: 4,
    generate_audio: false,
  };

  it("rejects values off WaveSpeed's grid", () => {
    const url = "https://example.com/ref.mp4";
    for (const [field, value] of [
      ["resolution", "360p"],
      ["aspect_ratio", "9:21"],
      ["duration", 3],
      ["duration", 16],
      ["reference_images", Array(10).fill(url)],
      ["reference_videos", Array(4).fill(url)],
      ["reference_audios", Array(4).fill(url)],
      ["prompt", undefined],
    ] as const) {
      expect(
        WaveSpeedBytedanceSeedance2p0ReferenceToVideoRequestSchema.safeParse({
          ...RECORDED,
          [field]: value,
        }).success,
        field
      ).toBe(false);
    }
  });
});

describe("wavespeed alibaba/wan-2.7/video-edit", () => {
  // The payload
  // tests/integration/wavespeed-alibaba-wan-2-7-video-edit.test.ts recorded.
  const RECORDED = {
    prompt: "Make the cat's fur bright orange.",
    video:
      "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1-kling-o3-3s.mp4",
    resolution: "720p",
    duration: 2,
    audio_setting: "origin",
  };

  it("rejects values off WaveSpeed's grid", () => {
    const url = "https://example.com/ref.jpg";
    for (const [field, value] of [
      ["resolution", "480p"],
      ["duration", -1],
      ["duration", 11],
      ["audio_setting", "mute"],
      ["reference_images", Array(4).fill(url)],
      ["prompt", undefined],
      ["video", undefined],
    ] as const) {
      expect(
        WaveSpeedAlibabaWan2p7VideoEditRequestSchema.safeParse({
          ...RECORDED,
          [field]: value,
        }).success,
        field
      ).toBe(false);
    }
  });
});

describe("wavespeed google/gemini-omni-1.1-flash/reference-to-video", () => {
  // The payload
  // tests/integration/wavespeed-google-gemini-omni-1-1-flash-reference-to-video.test.ts
  // recorded.
  const RECORDED = {
    prompt:
      "The cat from the reference image walks across a sunlit wooden floor.",
    images: [
      "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg",
    ],
    resolution: "360p",
    duration: 3,
  };

  it("rejects values off WaveSpeed's grid", () => {
    const url = "https://example.com/ref.mp4";
    for (const [field, value] of [
      ["resolution", "480p"],
      ["aspect_ratio", "1:1"],
      ["duration", 2],
      ["duration", 11],
      ["images", Array(11).fill(url)],
      ["reference_videos", Array(4).fill(url)],
      ["prompt", undefined],
    ] as const) {
      expect(
        WaveSpeedGoogleGeminiOmni1p1FlashReferenceToVideoRequestSchema.safeParse(
          {
            ...RECORDED,
            [field]: value,
          }
        ).success,
        field
      ).toBe(false);
    }
  });
});

describe("wavespeed google/gemini-omni-1.2-flash/reference-to-video", () => {
  // The payload
  // tests/integration/wavespeed-google-gemini-omni-1-2-flash-reference-to-video.test.ts
  // recorded.
  const RECORDED = {
    prompt: "The cat from <IMAGE_REF_0> walks across a sunlit wooden floor.",
    images: [
      "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg",
    ],
    resolution: "360p",
    duration: 3,
  };

  it("takes every documented option, up to 15 s", () => {
    const url = "https://example.com/ref.mp4";
    expect(
      WaveSpeedGoogleGeminiOmni1p2FlashReferenceToVideoRequestSchema.safeParse({
        prompt: "<IMAGE_REF_0> meets <VIDEO_REF_0>",
        images: Array(10).fill(url),
        reference_videos: Array(3).fill(url),
        aspect_ratio: "9:16",
        resolution: "4k",
        duration: 15,
      }).success
    ).toBe(true);
  });

  it("rejects values off WaveSpeed's grid", () => {
    const url = "https://example.com/ref.mp4";
    for (const [field, value] of [
      ["resolution", "480p"],
      ["aspect_ratio", "1:1"],
      ["duration", 2],
      ["duration", 16],
      ["duration", 3.5],
      ["images", Array(11).fill(url)],
      ["reference_videos", Array(4).fill(url)],
      ["prompt", undefined],
    ] as const) {
      expect(
        WaveSpeedGoogleGeminiOmni1p2FlashReferenceToVideoRequestSchema.safeParse(
          {
            ...RECORDED,
            [field]: value,
          }
        ).success,
        `${field} ${value}`
      ).toBe(false);
    }
  });
});

describe("wavespeed runwayml/aleph-2", () => {
  // The payload tests/integration/wavespeed-runwayml-aleph-2.test.ts recorded.
  const RECORDED = {
    prompt: "Make the cat's fur bright orange.",
    video:
      "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1-kling-o3-3s.mp4",
  };

  it("rejects values off WaveSpeed's grid", () => {
    const url = "https://example.com/key.jpg";
    for (const [field, value] of [
      ["keyframe_images", Array(6).fill(url)],
      ["keyframe_positions", Array(6).fill("first")],
      ["seed", 1.5],
      ["prompt", undefined],
      ["video", undefined],
    ] as const) {
      expect(
        WaveSpeedRunwaymlAleph2RequestSchema.safeParse({
          ...RECORDED,
          [field]: value,
        }).success,
        field
      ).toBe(false);
    }
  });
});

describe("wavespeed x-ai/grok-imagine-video-v1.5/reference-to-video", () => {
  // The payload
  // tests/integration/wavespeed-x-ai-grok-imagine-video-v1-5-reference-to-video.test.ts
  // recorded.
  const RECORDED = {
    prompt:
      "The cat from the reference image walks across a sunlit wooden floor.",
    reference_images: [
      "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg",
    ],
    duration: 1,
    resolution: "480p",
  };

  it("rejects values off WaveSpeed's grid", () => {
    const url = "https://example.com/ref.jpg";
    for (const [field, value] of [
      ["resolution", "1080p"],
      ["aspect_ratio", "4:3"],
      ["duration", 0],
      ["duration", 16],
      ["reference_images", Array(8).fill(url)],
      ["reference_images", undefined],
      ["prompt", undefined],
    ] as const) {
      expect(
        WaveSpeedXAiGrokImagineVideoV1p5ReferenceToVideoRequestSchema.safeParse(
          {
            ...RECORDED,
            [field]: value,
          }
        ).success,
        field
      ).toBe(false);
    }
  });
});

describe("wavespeed kwaivgi/kling-video-o3-pro/video-edit", () => {
  // The payload
  // tests/integration/wavespeed-kwaivgi-kling-video-o3-pro-video-edit.test.ts
  // recorded.
  const RECORDED = {
    prompt: "Make the cat's fur bright orange.",
    video:
      "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1-kling-o3-3s.mp4",
    keep_original_sound: true,
  };

  it("takes element references", () => {
    expect(
      WaveSpeedKwaivgiKlingVideoO3ProVideoEditRequestSchema.safeParse({
        ...RECORDED,
        element_list: [{ element_id: "element-1" }],
      }).success
    ).toBe(true);
  });

  it("rejects values off WaveSpeed's grid", () => {
    const url = "https://example.com/ref.jpg";
    for (const [field, value] of [
      ["images", Array(5).fill(url)],
      ["element_list", Array(4).fill({ element_id: "element-1" })],
      ["keep_original_sound", "yes"],
      ["prompt", undefined],
      ["video", undefined],
    ] as const) {
      expect(
        WaveSpeedKwaivgiKlingVideoO3ProVideoEditRequestSchema.safeParse({
          ...RECORDED,
          [field]: value,
        }).success,
        field
      ).toBe(false);
    }
  });
});

describe("wavespeed alibaba/happyhorse-1.1/reference-to-video", () => {
  // The payload
  // tests/integration/wavespeed-alibaba-happyhorse-1-1-reference-to-video.test.ts
  // recorded.
  const RECORDED = {
    prompt:
      "The cat from the reference image walks across a sunlit wooden floor.",
    images: [
      "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg",
    ],
    resolution: "480p",
    duration: 3,
  };

  it("rejects values off WaveSpeed's grid", () => {
    const url = "https://example.com/ref.jpg";
    for (const [field, value] of [
      ["resolution", "4k"],
      ["aspect_ratio", "2:1"],
      ["duration", 2],
      ["duration", 16],
      ["images", Array(10).fill(url)],
      ["images", undefined],
      ["prompt", undefined],
    ] as const) {
      expect(
        WaveSpeedAlibabaHappyhorse1p1ReferenceToVideoRequestSchema.safeParse({
          ...RECORDED,
          [field]: value,
        }).success,
        field
      ).toBe(false);
    }
  });
});

describe("WaveSpeed GPT Image 2.5 backgrounds", () => {
  const { openai } = createWaveSpeed({ apiKey: "ws-key" }).api.v3;
  it.each(["gptImage2p5Sunburst", "gptImage2p5Flare"] as const)(
    "%s accepts the documented backgrounds for generation and editing",
    (model) => {
      for (const [schema, input] of [
        [openai[model].textToImage.schema, { prompt: "A koi pond" }],
        [
          openai[model].edit.schema,
          { prompt: "Remove the sky", images: ["https://example.com/koi.png"] },
        ],
      ] as const) {
        expect(schema.parse(input)).toEqual(input);
        for (const background of ["auto", "transparent", "opaque"]) {
          expect(schema.parse({ ...input, background }).background).toBe(
            background
          );
        }
        expect(schema.safeParse({ ...input, background: "blue" }).success).toBe(
          false
        );
      }
    }
  );
});

describe("WaveSpeed GPT Image 2.6 backgrounds", () => {
  const { openai } = createWaveSpeed({ apiKey: "ws-key" }).api.v3;
  it.each(["gptImage2p6Sunburst", "gptImage2p6Flare"] as const)(
    "%s accepts the documented backgrounds for generation and editing",
    (model) => {
      for (const [schema, input] of [
        [openai[model].textToImage.schema, { prompt: "A koi pond" }],
        [
          openai[model].edit.schema,
          { prompt: "Remove the sky", images: ["https://example.com/koi.png"] },
        ],
      ] as const) {
        expect(schema.parse(input)).toEqual(input);
        for (const background of ["auto", "transparent", "opaque"]) {
          expect(schema.parse({ ...input, background }).background).toBe(
            background
          );
        }
        expect(schema.safeParse({ ...input, background: "blue" }).success).toBe(
          false
        );
      }
    }
  );
});

describe("wavespeed openai/gpt-image-2.6-sunburst/text-to-image", () => {
  // The payload
  // tests/integration/wavespeed-openai-gpt-image-2-6-sunburst-text-to-image.test.ts
  // recorded.
  const RECORDED = {
    prompt: "A red paper boat drifts across a calm pond at sunrise.",
    quality: "low",
    resolution: "1k",
  };

  it("takes every documented option", () => {
    expect(
      WaveSpeedOpenaiGptImage2p6SunburstTextToImageRequestSchema.safeParse({
        prompt: "A koi pond",
        aspect_ratio: "21:9",
        resolution: "4k",
        quality: "max",
        complexity: "low",
        output_format: "gif",
        frame_count: 16,
        frame_duration_ms: 20,
      }).success
    ).toBe(true);
  });

  it("rejects values off WaveSpeed's grid", () => {
    for (const [field, value] of [
      ["resolution", "8k"],
      ["quality", "ultra"],
      ["aspect_ratio", "7:5"],
      ["complexity", "max"],
      ["output_format", "tiff"],
      ["frame_count", 1],
      ["frame_count", 17],
      ["frame_duration_ms", 19],
      ["frame_duration_ms", 2001],
      ["prompt", undefined],
    ] as const) {
      expect(
        WaveSpeedOpenaiGptImage2p6SunburstTextToImageRequestSchema.safeParse({
          ...RECORDED,
          [field]: value,
        }).success,
        field
      ).toBe(false);
    }
  });
});

describe("wavespeed openai/gpt-image-2.6-sunburst/edit", () => {
  // The payload
  // tests/integration/wavespeed-openai-gpt-image-2-6-sunburst-edit.test.ts
  // recorded.
  const RECORDED = {
    prompt: "Give the cat a small red knitted scarf.",
    images: [
      "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg",
    ],
    quality: "low",
    resolution: "1k",
  };

  it("takes every documented option", () => {
    const url = "https://example.com/ref.png";
    expect(
      WaveSpeedOpenaiGptImage2p6SunburstEditRequestSchema.safeParse({
        prompt: "Swap the sky",
        images: Array(16).fill(url),
        mask_image: url,
        markup_image: url,
        aspect_ratio: "9:21",
        resolution: "4k",
        quality: "max",
        complexity: "medium",
        output_format: "gif",
        frame_count: 2,
        frame_duration_ms: 2000,
      }).success
    ).toBe(true);
  });

  it("rejects values off WaveSpeed's grid", () => {
    const url = "https://example.com/ref.png";
    for (const [field, value] of [
      ["resolution", "8k"],
      ["quality", "ultra"],
      ["aspect_ratio", "7:5"],
      ["output_format", "svg"],
      ["frame_count", 17],
      ["frame_duration_ms", 19],
      ["images", Array(17).fill(url)],
      ["images", undefined],
      ["prompt", undefined],
    ] as const) {
      expect(
        WaveSpeedOpenaiGptImage2p6SunburstEditRequestSchema.safeParse({
          ...RECORDED,
          [field]: value,
        }).success,
        field
      ).toBe(false);
    }
  });
});

describe("wavespeed openai/gpt-image-2.6-flare/text-to-image", () => {
  // The payload
  // tests/integration/wavespeed-openai-gpt-image-2-6-flare-text-to-image.test.ts
  // recorded.
  const RECORDED = {
    prompt: "A red paper boat drifts across a calm pond at sunrise.",
    quality: "low",
    resolution: "1k",
  };

  it("takes every documented option and rejects values off the grid", () => {
    const schema = WaveSpeedOpenaiGptImage2p6FlareTextToImageRequestSchema;
    expect(
      schema.safeParse({
        prompt: "A koi pond",
        aspect_ratio: "1:3",
        resolution: "4k",
        quality: "xhigh",
        complexity: "medium",
        output_format: "svg",
      }).success
    ).toBe(true);
    for (const [field, value] of [
      ["resolution", "8k"],
      ["quality", "ultra"],
      ["output_format", "tiff"],
      ["frame_count", 17],
      ["prompt", undefined],
    ] as const) {
      expect(
        schema.safeParse({ ...RECORDED, [field]: value }).success,
        field
      ).toBe(false);
    }
  });
});

describe("wavespeed openai/gpt-image-2.6-flare/edit", () => {
  // The payload
  // tests/integration/wavespeed-openai-gpt-image-2-6-flare-edit.test.ts
  // recorded.
  const RECORDED = {
    prompt: "Give the cat a small red knitted scarf.",
    images: [
      "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg",
    ],
    quality: "low",
    resolution: "1k",
  };

  it("takes every documented option and rejects values off the grid", () => {
    const schema = WaveSpeedOpenaiGptImage2p6FlareEditRequestSchema;
    const url = "https://example.com/ref.png";
    expect(
      schema.safeParse({
        prompt: "Swap the sky",
        images: Array(16).fill(url),
        mask_image: url,
        aspect_ratio: "3:1",
        resolution: "2k",
        quality: "high",
        output_format: "webp",
      }).success
    ).toBe(true);
    for (const [field, value] of [
      ["resolution", "8k"],
      ["quality", "ultra"],
      ["output_format", "svg"],
      ["images", Array(17).fill(url)],
      ["images", undefined],
      ["prompt", undefined],
    ] as const) {
      expect(
        schema.safeParse({ ...RECORDED, [field]: value }).success,
        field
      ).toBe(false);
    }
  });
});

describe("wavespeed google/nano-banana-2.1/text-to-image", () => {
  // The payload
  // tests/integration/wavespeed-google-nano-banana-2-1-text-to-image.test.ts
  // recorded.
  const RECORDED = {
    prompt: "A red paper boat drifts across a calm pond at sunrise.",
    resolution: "1k",
  };

  it("takes every documented option and rejects values off the grid", () => {
    const schema = WaveSpeedGoogleNanoBanana2p1TextToImageRequestSchema;
    expect(
      schema.safeParse({
        prompt: "A koi pond",
        aspect_ratio: "8:1",
        resolution: "4k",
        output_format: "jpeg",
        enable_web_search: true,
        enable_image_search: true,
      }).success
    ).toBe(true);
    for (const [field, value] of [
      ["resolution", "8k"],
      ["aspect_ratio", "1:2"],
      ["output_format", "webp"],
      ["enable_web_search", "yes"],
      ["prompt", undefined],
    ] as const) {
      expect(
        schema.safeParse({ ...RECORDED, [field]: value }).success,
        field
      ).toBe(false);
    }
  });
});

describe("wavespeed google/nano-banana-2.1/edit", () => {
  // The payload
  // tests/integration/wavespeed-google-nano-banana-2-1-edit.test.ts recorded.
  const RECORDED = {
    prompt: "Give the cat a small red knitted scarf.",
    images: [
      "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg",
    ],
    resolution: "1k",
  };

  it("takes every documented option and rejects values off the grid", () => {
    const schema = WaveSpeedGoogleNanoBanana2p1EditRequestSchema;
    const url = "https://example.com/ref.png";
    expect(
      schema.safeParse({
        prompt: "Swap the sky",
        images: Array(14).fill(url),
        aspect_ratio: "1:8",
        resolution: "4k",
        output_format: "jpeg",
        enable_web_search: true,
        enable_image_search: false,
      }).success
    ).toBe(true);
    for (const [field, value] of [
      ["resolution", "8k"],
      ["aspect_ratio", "1:2"],
      ["output_format", "webp"],
      ["images", Array(15).fill(url)],
      ["images", undefined],
      ["prompt", undefined],
    ] as const) {
      expect(
        schema.safeParse({ ...RECORDED, [field]: value }).success,
        field
      ).toBe(false);
    }
  });
});

describe("wavespeed openai/gpt-image-2.5-sunburst/text-to-image", () => {
  // The payload
  // tests/integration/wavespeed-openai-gpt-image-2-5-sunburst-text-to-image.test.ts
  // recorded.
  const RECORDED = {
    prompt: "A red paper boat drifts across a calm pond at sunrise.",
    quality: "low",
    resolution: "1k",
  };

  it("takes every documented option", () => {
    expect(
      WaveSpeedOpenaiGptImage2p5SunburstTextToImageRequestSchema.safeParse({
        prompt: "A koi pond",
        aspect_ratio: "9:21",
        resolution: "4k",
        quality: "max",
        output_format: "webp",
        background: "transparent",
      }).success
    ).toBe(true);
  });

  it("rejects values off WaveSpeed's grid and the GPT Image 2.6 extras", () => {
    for (const [field, value] of [
      ["resolution", "8k"],
      ["quality", "ultra"],
      ["aspect_ratio", "7:5"],
      ["output_format", "svg"],
      ["output_format", "gif"],
      ["background", "blue"],
      ["prompt", undefined],
    ] as const) {
      expect(
        WaveSpeedOpenaiGptImage2p5SunburstTextToImageRequestSchema.safeParse({
          ...RECORDED,
          [field]: value,
        }).success,
        field
      ).toBe(false);
    }
  });
});

describe("wavespeed openai/gpt-image-2.5-sunburst/edit", () => {
  // The payload
  // tests/integration/wavespeed-openai-gpt-image-2-5-sunburst-edit.test.ts
  // records: the cheapest edit, low quality at 1k with one input image.
  const RECORDED = {
    prompt: "Give the cat a small red knitted scarf.",
    images: [
      "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg",
    ],
    quality: "low",
    resolution: "1k",
  };

  it("takes every documented option", () => {
    const url = "https://example.com/ref.png";
    expect(
      WaveSpeedOpenaiGptImage2p5SunburstEditRequestSchema.safeParse({
        prompt: "Swap the sky",
        images: Array(16).fill(url),
        mask_image: url,
        aspect_ratio: "9:21",
        resolution: "4k",
        quality: "max",
        output_format: "webp",
        background: "auto",
      }).success
    ).toBe(true);
  });

  it("rejects values off WaveSpeed's grid and the GPT Image 2.6 extras", () => {
    const url = "https://example.com/ref.png";
    for (const [field, value] of [
      ["resolution", "8k"],
      ["quality", "ultra"],
      ["aspect_ratio", "7:5"],
      ["output_format", "gif"],
      ["output_format", "svg"],
      ["background", "blue"],
      ["images", Array(17).fill(url)],
      ["images", undefined],
      ["prompt", undefined],
    ] as const) {
      expect(
        WaveSpeedOpenaiGptImage2p5SunburstEditRequestSchema.safeParse({
          ...RECORDED,
          [field]: value,
        }).success,
        field
      ).toBe(false);
    }
    const parsed = WaveSpeedOpenaiGptImage2p5SunburstEditRequestSchema.parse({
      ...RECORDED,
      markup_image: url,
      complexity: "low",
    });
    expect(parsed).not.toHaveProperty("markup_image");
    expect(parsed).not.toHaveProperty("complexity");
  });
});

describe("wavespeed pruna-ai/p-video-2-pro/image-to-video", () => {
  // The payload
  // tests/integration/wavespeed-pruna-ai-p-video-2-pro-image-to-video.test.ts
  // recorded.
  const RECORDED = {
    prompt: "The cat slowly blinks and turns its head toward the window.",
    image:
      "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg",
    duration: 5,
    resolution: "480p",
    mode: "cost",
  };

  it("takes every documented option", () => {
    expect(
      WaveSpeedPrunaAiPVideo2ProImageToVideoRequestSchema.safeParse({
        ...RECORDED,
        last_image: RECORDED.image,
        duration: 15,
        resolution: "768p",
        mode: "quality",
        prompt_upsampler: "off",
        seed: 1712789405,
      }).success
    ).toBe(true);
  });

  it("rejects values off WaveSpeed's grid", () => {
    for (const [field, value] of [
      ["duration", 4],
      ["duration", 16],
      ["duration", 5.5],
      ["resolution", "720p"],
      ["mode", "turbo"],
      ["prompt_upsampler", "on"],
      ["seed", 1.5],
      ["image", ""],
      ["last_image", ""],
      ["image", undefined],
      ["prompt", undefined],
    ] as const) {
      expect(
        WaveSpeedPrunaAiPVideo2ProImageToVideoRequestSchema.safeParse({
          ...RECORDED,
          [field]: value,
        }).success,
        `${field} ${value}`
      ).toBe(false);
    }
  });
});

describe("wavespeed openai/gpt-image-2/edit", () => {
  const schema = createWaveSpeed({ apiKey: "ws-key" }).api.v3.openai.gptImage2
    .edit.schema;
  const image = "https://example.com/cat.jpg";
  const request = { prompt: "Give the cat a red scarf.", images: [image] };

  it("accepts 1–16 images and the documented output settings", () => {
    expect(schema).toBe(WaveSpeedOpenaiGptImage2EditRequestSchema);
    expect(schema.parse(request)).toEqual(request);
    expect(
      schema.safeParse({
        ...request,
        images: Array<string>(16).fill(image),
        aspect_ratio: "9:21",
        resolution: "4k",
        quality: "high",
        output_format: "webp",
      }).success
    ).toBe(true);
  });

  it("rejects missing inputs and requests outside the model's limits", () => {
    for (const change of [
      { prompt: undefined },
      { images: undefined },
      { images: [] },
      { images: Array<string>(17).fill(image) },
      { quality: "max" },
      { resolution: "8k" },
      { output_format: "gif" },
      { aspect_ratio: "7:5" },
    ]) {
      expect(schema.safeParse({ ...request, ...change }).success).toBe(false);
    }
  });
});

describe("wavespeed openai/gpt-image-2/text-to-image", () => {
  // The payload
  // tests/integration/wavespeed-openai-gpt-image-2-text-to-image.test.ts
  // recorded.
  const RECORDED = {
    prompt: "A red paper boat drifts across a calm pond at sunrise.",
    quality: "low",
    resolution: "1k",
  };

  it("takes every documented option", () => {
    expect(
      WaveSpeedOpenaiGptImage2TextToImageRequestSchema.safeParse({
        prompt: "A koi pond",
        aspect_ratio: "3:1",
        resolution: "4k",
        quality: "high",
        output_format: "jpeg",
      }).success
    ).toBe(true);
  });

  it("rejects the GPT Image 2.5 tiers above high and values off the grid", () => {
    for (const [field, value] of [
      ["quality", "xhigh"],
      ["quality", "max"],
      ["resolution", "8k"],
      ["aspect_ratio", "7:5"],
      ["output_format", "svg"],
      ["prompt", undefined],
    ] as const) {
      expect(
        WaveSpeedOpenaiGptImage2TextToImageRequestSchema.safeParse({
          ...RECORDED,
          [field]: value,
        }).success,
        `${field} ${String(value)}`
      ).toBe(false);
    }
  });
});

describe("wavespeed x-ai/grok-imagine-image-v2.0/text-to-image", () => {
  // The payload
  // tests/integration/wavespeed-x-ai-grok-imagine-image-v2-0-text-to-image.test.ts
  // recorded.
  const RECORDED = {
    prompt: "A red paper boat drifts across a calm pond at sunrise.",
    quality: "low",
    resolution: "1k",
  };

  it("takes every documented option", () => {
    expect(
      WaveSpeedXAiGrokImagineImageV2p0TextToImageRequestSchema.safeParse({
        prompt: "A koi pond",
        aspect_ratio: "19.5:9",
        resolution: "2k",
        quality: "medium",
      }).success
    ).toBe(true);
  });

  it("rejects values off WaveSpeed's grid", () => {
    for (const [field, value] of [
      ["resolution", "4k"],
      ["quality", "high"],
      ["aspect_ratio", "21:9"],
      ["prompt", ""],
      ["prompt", undefined],
    ] as const) {
      expect(
        WaveSpeedXAiGrokImagineImageV2p0TextToImageRequestSchema.safeParse({
          ...RECORDED,
          [field]: value,
        }).success,
        `${field} ${String(value)}`
      ).toBe(false);
    }
  });
});

describe("wavespeed bytedance/seedream-v5.5/layer-decomposition", () => {
  const schema = WaveSpeedBytedanceSeedreamV5p5LayerDecompositionRequestSchema;
  const image = "https://example.com/cat.jpg";
  it.each([
    { image: undefined },
    { max_images: 1 },
    { max_images: 101 },
    { max_images: 2.5 },
    { resolution: "3k" },
    { output_format: "webp" },
  ])("rejects unsupported inputs %o", (change) => {
    expect(schema.safeParse({ image, ...change }).success).toBe(false);
  });
});

describe("wavespeed black-forest-labs/flux-3.1-image/text-to-image", () => {
  const schema = WaveSpeedBlackForestLabsFlux3p1ImageTextToImageRequestSchema;

  it.each([
    { prompt: "" },
    { mode: "turbo" },
    { resolution: "8k" },
    { aspect_ratio: "auto" },
    { output_format: "webp" },
    {
      bounding_boxes: Array.from({ length: 33 }, () => ({
        box: { x_min: 0, y_min: 0, x_max: 1, y_max: 1 },
      })),
    },
    {
      bounding_boxes: [{ box: { x_min: -0.1, y_min: 0, x_max: 1, y_max: 1 } }],
    },
    {
      bounding_boxes: [{ box: { x_min: 0, y_min: 0, x_max: 1.1, y_max: 1 } }],
    },
    {
      bounding_boxes: [
        {
          id: "a".repeat(65),
          box: { x_min: 0, y_min: 0, x_max: 1, y_max: 1 },
        },
      ],
    },
    {
      bounding_boxes: [
        {
          description: "a".repeat(1001),
          box: { x_min: 0, y_min: 0, x_max: 1, y_max: 1 },
        },
      ],
    },
    { bounding_boxes: [{ id: "missing_box" }] },
  ])("rejects unsupported inputs %o", (change) => {
    expect(
      schema.safeParse({ prompt: "A ceramic teapot.", ...change }).success
    ).toBe(false);
  });
});

describe("wavespeed black-forest-labs/flux-3.1-image/edit", () => {
  const schema = WaveSpeedBlackForestLabsFlux3p1ImageEditRequestSchema;
  const image = "https://example.com/cat.jpg";
  const box = { x_min: 0.1, y_min: 0.1, x_max: 0.9, y_max: 0.9 };

  it.each([
    { prompt: "" },
    { images: [] },
    { images: [""] },
    { images: Array.from({ length: 11 }, () => image) },
    {
      images: Array.from({ length: 10 }, () => image),
      mask_image: "https://example.com/mask.png",
    },
    { mask_image: "https://example.com/mask.png", aspect_ratio: "16:9" },
    { mode: "turbo" },
    { resolution: "8k" },
    { aspect_ratio: "auto" },
    { output_format: "webp" },
    {
      bounding_boxes: Array.from({ length: 33 }, () => ({ box })),
    },
    { bounding_boxes: [{ id: "empty_entry" }] },
    { bounding_boxes: [{ source_image: 1, box }] },
    { bounding_boxes: [{ source_box: box, box }] },
    { bounding_boxes: [{ source_image: 0, source_box: box }] },
    { bounding_boxes: [{ source_image: 11, source_box: box }] },
    { bounding_boxes: [{ source_image: 1.5, source_box: box }] },
  ])("rejects unsupported inputs %o", (change) => {
    expect(
      schema.safeParse({
        prompt: "Add a scarf.",
        images: [image],
        ...change,
      }).success
    ).toBe(false);
  });
});

describe("wavespeed bytedance/seedream-v5.5/edit", () => {
  // The payload tests/integration/wavespeed-bytedance-seedream-v5-5-edit.test.ts
  // recorded.
  const CAT_IMAGE =
    "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg";
  const RECORDED = {
    prompt: "Give the cat a small red knitted scarf.",
    images: [CAT_IMAGE],
    resolution: "1k",
  };

  it.each(["1k", "1.5k", "2k", "3k"])(
    "takes %s with ten images",
    (resolution) => {
      expect(
        WaveSpeedBytedanceSeedreamV5p5EditRequestSchema.safeParse({
          prompt: "Make it a watercolour",
          images: Array.from({ length: 10 }, () => CAT_IMAGE),
          aspect_ratio: "9:21",
          resolution,
          output_format: "jpeg",
          background: "transparent",
        }).success
      ).toBe(true);
    }
  );

  it("rejects values off WaveSpeed's grid", () => {
    for (const [field, value] of [
      ["images", Array.from({ length: 11 }, () => CAT_IMAGE)],
      ["images", undefined],
      ["resolution", "4k"],
      ["aspect_ratio", "7:5"],
      ["output_format", "webp"],
      ["background", "white"],
      ["prompt", undefined],
    ] as const) {
      expect(
        WaveSpeedBytedanceSeedreamV5p5EditRequestSchema.safeParse({
          ...RECORDED,
          [field]: value,
        }).success,
        field
      ).toBe(false);
    }
  });
});

describe("wavespeed kwaivgi/kling-image-v4.0/image-set", () => {
  const request = { prompt: "Show a ceramic cup from four angles." };
  const schema = WaveSpeedKwaivgiKlingImageV4p0ImageSetRequestSchema;

  it("rejects counts, references and output settings outside the catalog", () => {
    for (const change of [
      { prompt: undefined },
      { num_images: 1 },
      { num_images: 11 },
      { num_images: 2.5 },
      { images: Array<string>(11).fill("https://example.com/cup.jpg") },
      { resolution: "1k" },
      { aspect_ratio: "5:3" },
      { output_format: "gif" },
    ]) {
      expect(schema.safeParse({ ...request, ...change }).success).toBe(false);
    }
  });
});

describe("wavespeed kwaivgi/kling-image-v4.0/long-image", () => {
  const schema = WaveSpeedKwaivgiKlingImageV4p0LongImageRequestSchema;
  const product = { prompt: "Design a product page.", page_type: "ecommerce" };
  const website = { prompt: "Design a homepage.", page_type: "webpage" };
  const image = "https://example.com/product.png";

  it.each([
    product,
    { ...product, images: [] },
    { prompt: website.prompt },
    { page_type: "webpage" },
    { ...website, page_type: "news" },
    { ...website, images: Array<string>(4).fill(image) },
    { ...website, length: "tall" },
    { ...website, resolution: "4k" },
    { ...website, output_format: "gif" },
  ])("rejects unsupported page inputs %o", (request) => {
    expect(schema.safeParse(request).success).toBe(false);
  });
});

describe("wavespeed kwaivgi/kling-image-v4.0/edit", () => {
  // The payload
  // tests/integration/wavespeed-kwaivgi-kling-image-v4-0-edit.test.ts
  // recorded (the cat photo at its pinned raw URL). Defaults are the
  // cheapest request: 2k and one output image.
  const CAT_IMAGE =
    "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg";
  const RECORDED = {
    prompt: "Give the cat a small red knitted scarf.",
    images: [CAT_IMAGE],
  };

  it("takes every documented option and ten images", () => {
    expect(
      WaveSpeedKwaivgiKlingImageV4p0EditRequestSchema.safeParse({
        prompt: "Place the cat on the cushion.",
        images: Array.from({ length: 10 }, () => CAT_IMAGE),
        aspect_ratio: "21:9",
        resolution: "8k",
        num_images: 9,
        output_format: "webp",
      }).success
    ).toBe(true);
  });

  it("rejects values off WaveSpeed's grid", () => {
    for (const [field, value] of [
      ["images", []],
      ["images", Array.from({ length: 11 }, () => CAT_IMAGE)],
      ["images", undefined],
      ["resolution", "1k"],
      ["aspect_ratio", "1:2"],
      ["output_format", "gif"],
      ["num_images", 0],
      ["num_images", 10],
      ["num_images", 1.5],
      ["prompt", undefined],
    ] as const) {
      expect(
        WaveSpeedKwaivgiKlingImageV4p0EditRequestSchema.safeParse({
          ...RECORDED,
          [field]: value,
        }).success,
        `${field} ${String(value)}`
      ).toBe(false);
    }
  });
});

describe("wavespeed kwaivgi/kling-image-v4.0/text-to-image", () => {
  // The payload
  // tests/integration/wavespeed-kwaivgi-kling-image-v4-0-text-to-image.test.ts
  // records. Defaults are the cheapest request: 2k, 1:1, one png.
  const RECORDED = {
    prompt: "A red paper boat drifts across a calm pond at sunrise.",
  };

  it("takes every documented option", () => {
    expect(
      WaveSpeedKwaivgiKlingImageV4p0TextToImageRequestSchema.safeParse({
        prompt: "A paper boat",
        aspect_ratio: "21:9",
        resolution: "8k",
        num_images: 9,
        output_format: "webp",
      }).success
    ).toBe(true);
  });

  it("rejects values off WaveSpeed's grid and an images field is absent", () => {
    for (const [field, value] of [
      ["resolution", "1k"],
      ["aspect_ratio", "1:2"],
      ["output_format", "gif"],
      ["num_images", 0],
      ["num_images", 10],
      ["num_images", 1.5],
      ["prompt", undefined],
    ] as const) {
      expect(
        WaveSpeedKwaivgiKlingImageV4p0TextToImageRequestSchema.safeParse({
          ...RECORDED,
          [field]: value,
        }).success,
        `${field} ${String(value)}`
      ).toBe(false);
    }
    const parsed =
      WaveSpeedKwaivgiKlingImageV4p0TextToImageRequestSchema.safeParse({
        ...RECORDED,
        images: ["https://example.com/cat.jpg"],
      });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data).not.toHaveProperty("images");
    }
  });
});

describe("wavespeed skywork-ai/skyreels-v4/text-to-video", () => {
  // The payload
  // tests/integration/wavespeed-skywork-ai-skyreels-v4-text-to-video.test.ts
  // recorded.
  const RECORDED = {
    prompt: "A red paper boat drifts across a calm pond at sunrise.",
    duration: 3,
    resolution: "480p",
    sound: false,
    mode: "fast",
  };

  it("takes every documented option", () => {
    expect(
      WaveSpeedSkyworkAiSkyreelsV4TextToVideoRequestSchema.safeParse({
        prompt: "A koi pond",
        duration: 15,
        aspect_ratio: "1:1",
        resolution: "1080p",
        sound: true,
        mode: "std",
      }).success
    ).toBe(true);
  });

  it("rejects values off WaveSpeed's grid", () => {
    for (const [field, value] of [
      ["duration", 2],
      ["duration", 16],
      ["duration", 3.5],
      ["resolution", "4k"],
      ["aspect_ratio", "4:3"],
      ["mode", "turbo"],
      ["sound", "yes"],
      ["prompt", undefined],
    ] as const) {
      expect(
        WaveSpeedSkyworkAiSkyreelsV4TextToVideoRequestSchema.safeParse({
          ...RECORDED,
          [field]: value,
        }).success,
        `${field} ${value}`
      ).toBe(false);
    }
  });
});

describe("wavespeed skywork-ai/skyreels-v4/image-to-video", () => {
  // The payload
  // tests/integration/wavespeed-skywork-ai-skyreels-v4-image-to-video.test.ts
  // recorded (the cat photo at its pinned raw URL).
  const IMAGE =
    "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg";
  const RECORDED = {
    prompt: "The cat slowly blinks and turns its head toward the window.",
    image: IMAGE,
    duration: 3,
    resolution: "480p",
    sound: false,
    mode: "fast",
  };

  it("takes every documented option, in the catalog's order", () => {
    expect(
      Object.keys(WaveSpeedSkyworkAiSkyreelsV4ImageToVideoRequestSchema.shape)
    ).toEqual([
      "prompt",
      "image",
      "last_image",
      "images",
      "duration",
      "resolution",
      "sound",
      "mode",
    ]);
    expect(
      WaveSpeedSkyworkAiSkyreelsV4ImageToVideoRequestSchema.safeParse({
        prompt: "A koi pond",
        image: IMAGE,
        last_image: IMAGE,
        images: [IMAGE, IMAGE, IMAGE, IMAGE, IMAGE, IMAGE],
        duration: 15,
        resolution: "1080p",
        sound: true,
        mode: "std",
      }).success
    ).toBe(true);
  });

  it("rejects values off WaveSpeed's grid", () => {
    for (const [field, value] of [
      ["duration", 2],
      ["duration", 16],
      ["duration", 3.5],
      ["resolution", "4k"],
      ["mode", "turbo"],
      ["sound", "yes"],
      ["images", [IMAGE, IMAGE, IMAGE, IMAGE, IMAGE, IMAGE, IMAGE]],
      ["image", undefined],
      ["prompt", undefined],
    ] as const) {
      expect(
        WaveSpeedSkyworkAiSkyreelsV4ImageToVideoRequestSchema.safeParse({
          ...RECORDED,
          [field]: value,
        }).success,
        `${field} ${String(value)}`
      ).toBe(false);
    }
  });
});

describe("wavespeed microsoft/mai-image-2.7/edit", () => {
  // The payload
  // tests/integration/wavespeed-microsoft-mai-image-2-7-edit.test.ts
  // recorded (the cat photo at its pinned raw URL).
  const CAT_IMAGE =
    "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg";
  const RECORDED = {
    prompt: "Give the cat a small blue knitted scarf.",
    images: [CAT_IMAGE],
  };

  it("accepts up to five images and a 20000-character prompt", () => {
    expect(
      WaveSpeedMicrosoftMaiImage2p7EditRequestSchema.safeParse({
        prompt: "a".repeat(20000),
        images: Array.from({ length: 5 }, () => CAT_IMAGE),
      }).success
    ).toBe(true);
  });

  it("rejects values off WaveSpeed's bounds", () => {
    for (const [field, value] of [
      ["images", []],
      ["images", Array.from({ length: 6 }, () => CAT_IMAGE)],
      ["images", undefined],
      ["prompt", undefined],
      ["prompt", "a".repeat(20001)],
    ] as const) {
      expect(
        WaveSpeedMicrosoftMaiImage2p7EditRequestSchema.safeParse({
          ...RECORDED,
          [field]: value,
        }).success,
        `${field} ${String(value)}`
      ).toBe(false);
    }
  });
});

describe("wavespeed microsoft/mai-image-2.7/text-to-image", () => {
  const schema = WaveSpeedMicrosoftMaiImage2p7TextToImageRequestSchema;
  const prompt = "A sleeping tabby cat on a blue blanket.";

  it("accepts the documented aspect ratios and prompt length", () => {
    for (const aspect_ratio of [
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
    ]) {
      expect(
        schema.safeParse({ prompt, aspect_ratio, resolution: "1k" }).success
      ).toBe(true);
    }
    expect(schema.safeParse({ prompt: "a".repeat(20000) }).success).toBe(true);
  });

  it("rejects missing or out-of-range inputs", () => {
    for (const payload of [
      {},
      { prompt: "" },
      { prompt: "a".repeat(20001) },
      { prompt, aspect_ratio: "2:1" },
      { prompt, resolution: "4k" },
    ]) {
      expect(schema.safeParse(payload).success).toBe(false);
    }
  });
});

describe("wavespeed microsoft/mai-image-2.7-flash/edit", () => {
  // The payload
  // tests/integration/wavespeed-microsoft-mai-image-2-7-flash-edit.test.ts
  // recorded (the cat photo at its pinned raw URL).
  const CAT_IMAGE =
    "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg";
  const RECORDED = {
    prompt: "Give the cat a small blue knitted scarf.",
    images: [CAT_IMAGE],
  };

  it("accepts up to five images and a 20000-character prompt", () => {
    expect(
      WaveSpeedMicrosoftMaiImage2p7FlashEditRequestSchema.safeParse({
        prompt: "a".repeat(20000),
        images: Array.from({ length: 5 }, () => CAT_IMAGE),
      }).success
    ).toBe(true);
  });

  // WaveSpeed answered a free quote with an empty images list with HTTP 400
  // "field \"images\" must contain at least 1 item(s)" (2026-11-25).
  it("rejects values off WaveSpeed's bounds", () => {
    for (const [field, value] of [
      ["images", []],
      ["images", Array.from({ length: 6 }, () => CAT_IMAGE)],
      ["images", undefined],
      ["prompt", undefined],
      ["prompt", "a".repeat(20001)],
    ] as const) {
      expect(
        WaveSpeedMicrosoftMaiImage2p7FlashEditRequestSchema.safeParse({
          ...RECORDED,
          [field]: value,
        }).success,
        `${field} ${String(value)}`
      ).toBe(false);
    }
  });
});

describe("wavespeed bytedance/seedance-2.5-flash/image-to-video", () => {
  // The payload
  // tests/integration/wavespeed-bytedance-seedance-2-5-flash-image-to-video.test.ts
  // records (the cat photo at its pinned raw URL).
  const RECORDED = {
    prompt: "The cat slowly blinks and turns its head toward the window.",
    image:
      "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg",
    resolution: "480p",
    duration: 4,
    generate_audio: false,
  } as const;

  it("rejects values off WaveSpeed's grid", () => {
    for (const [field, value] of [
      ["resolution", "2k"],
      ["duration", 3],
      ["duration", 31],
      ["image", undefined],
      ["prompt", undefined],
      ["output_format", "webm"],
    ] as const) {
      expect(
        WaveSpeedBytedanceSeedance2p5FlashImageToVideoRequestSchema.safeParse({
          ...RECORDED,
          [field]: value,
        }).success,
        `${field} ${String(value)}`
      ).toBe(false);
    }
  });
});

describe("wavespeed bytedance/seedance-2.5-flash/reference-to-video", () => {
  // The payload
  // tests/integration/wavespeed-bytedance-seedance-2-5-flash-reference-to-video.test.ts
  // records (the cat photo at its pinned raw URL as the one reference).
  const RECORDED = {
    prompt: "The cat from @Image 1 slowly blinks and turns its head.",
    reference_images: [
      "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg",
    ],
    resolution: "480p" as const,
    duration: 4,
    generate_audio: false,
  };

  it("rejects values off WaveSpeed's grid", () => {
    const urls = (count: number) =>
      Array.from({ length: count }, (_, i) => `https://example.com/${i}`);
    for (const [field, value] of [
      ["resolution", "2k"],
      ["duration", 3],
      ["duration", 31],
      ["duration", 4.5],
      ["aspect_ratio", "2:1"],
      ["output_format", "webm"],
      ["prompt", undefined],
      ["reference_images", urls(11)],
      ["reference_videos", urls(6)],
      ["reference_audios", urls(6)],
    ] as const) {
      expect(
        WaveSpeedBytedanceSeedance2p5FlashReferenceToVideoRequestSchema.safeParse(
          {
            ...RECORDED,
            [field]: value,
          }
        ).success,
        `${field} ${String(value)}`
      ).toBe(false);
    }
    expect(
      WaveSpeedBytedanceSeedance2p5FlashReferenceToVideoRequestSchema.safeParse(
        {
          ...RECORDED,
          reference_images: urls(10),
          reference_videos: urls(5),
          reference_audios: urls(5),
        }
      ).success
    ).toBe(true);
  });
});

describe("wavespeed skywork-ai/skyreels-v4/reference-to-video", () => {
  const schema = WaveSpeedSkyworkAiSkyreelsV4ReferenceToVideoRequestSchema;
  const prompt = "A cat turns toward the window.";
  const image = "https://example.com/cat.jpg";
  const video = "https://example.com/cat.mp4";

  it("rejects excess references and unsupported generation options", () => {
    for (const invalid of [
      { prompt: undefined },
      { images: [image, image, image, image] },
      { ref_videos: [video, video] },
      { ref_videos: video },
      { aspect_ratio: "4:3" },
      { duration: 2 },
      { duration: 3.5 },
      { duration: 16 },
      { resolution: "4k" },
      { mode: "turbo" },
      { sound: "false" },
    ]) {
      expect(schema.safeParse({ prompt, ...invalid }).success).toBe(false);
    }
  });
});

// ac-m7ityt: the 2026-11-30 re-read found no schema change on the four Wan
// 3.0 endpoints. This pins each schema to the catalog read that day: field
// order, required fields, types, enums, numeric and array limits, and the
// defaults the descriptions state.
describe("wavespeed Wan 3.0 catalog parity 2026-11-30", () => {
  interface CatalogProperty {
    type: string;
    enum?: unknown[];
    default?: unknown;
    minimum?: number;
    maximum?: number;
    maxItems?: number;
    items?: { type: string };
  }
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/alibaba-wan-3-0-2026-11-30.json",
      "utf8"
    )
  ) as {
    models: {
      id: string;
      catalog: {
        request_schema: {
          required: string[];
          "x-order-properties": string[];
          properties: Record<string, CatalogProperty>;
        };
      };
    }[];
  };
  const schemas = {
    "alibaba/wan-3.0/text-to-video":
      WaveSpeedAlibabaWan3p0TextToVideoRequestSchema,
    "alibaba/wan-3.0/image-to-video":
      WaveSpeedAlibabaWan3p0ImageToVideoRequestSchema,
    "alibaba/wan-3.0/reference-to-video":
      WaveSpeedAlibabaWan3p0ReferenceToVideoRequestSchema,
    "alibaba/wan-3.0/video-edit": WaveSpeedAlibabaWan3p0VideoEditRequestSchema,
  } as const;
  const SAFE = Number.MAX_SAFE_INTEGER;
  const limits = (property: CatalogProperty) => ({
    type: property.type,
    enum: property.enum,
    minimum: property.minimum === -SAFE ? undefined : property.minimum,
    maximum: property.maximum === SAFE ? undefined : property.maximum,
    maxItems: property.maxItems,
    items: property.items?.type,
  });

  it("matches the catalog's fields, types, enums and limits", () => {
    expect(evidence.models.map((model) => model.id)).toEqual(
      Object.keys(schemas)
    );
    for (const model of evidence.models) {
      const catalog = model.catalog.request_schema;
      const schema = schemas[model.id as keyof typeof schemas];
      expect(Object.keys(schema.shape), model.id).toEqual(
        catalog["x-order-properties"]
      );
      const json = z.toJSONSchema(schema) as {
        required: string[];
        properties: Record<string, CatalogProperty>;
      };
      expect([...json.required].sort(), model.id).toEqual(
        [...catalog.required].sort()
      );
      for (const [name, property] of Object.entries(catalog.properties)) {
        expect(limits(json.properties[name]), `${model.id} ${name}`).toEqual(
          limits(property)
        );
      }
    }
  });

  it("states every catalog default in the field description", () => {
    let defaults = 0;
    for (const model of evidence.models) {
      const schema = schemas[model.id as keyof typeof schemas];
      const shape = schema.shape as Record<string, z.ZodType>;
      for (const [name, property] of Object.entries(
        model.catalog.request_schema.properties
      )) {
        const description = shape[name].description ?? "";
        if (property.default === undefined) {
          expect(description, `${model.id} ${name}`).not.toContain(
            "WaveSpeed default"
          );
          continue;
        }
        defaults += 1;
        const shown =
          typeof property.default === "string"
            ? `\`${property.default}\``
            : String(property.default);
        expect(description, `${model.id} ${name}`).toContain(
          `WaveSpeed default: ${shown}.`
        );
      }
    }
    expect(defaults).toBe(17);
  });
});

describe("WaveSpeed MAGI-2 image-to-video", () => {
  const method = createWaveSpeed({ apiKey: "test" }).api.v3.sandAi.magi2
    .imageToVideo;
  const input = { image: "https://example.com/cat.jpg", prompt: "Blink." };
  const catalog = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/sand-ai-magi-2-image-to-video-2026-11-30.json",
      "utf8"
    )
  ).request_schema as {
    required: string[];
    properties: {
      duration: { enum: number[]; default: number };
      prompt: { maxLength: number };
      aspect_ratio: { enum: string[] };
      generate_audio: { default: boolean };
    };
  };

  it("matches the fields, requirements and defaults in the live request schema", () => {
    const schema = method.schema;
    expect(Object.keys(schema.shape).sort()).toEqual(
      Object.keys(catalog.properties).sort()
    );
    expect(z.toJSONSchema(schema).required?.sort()).toEqual(
      [...catalog.required].sort()
    );
    expect(schema.parse(input)).toEqual(input);
    expect(schema.shape.duration.description).toContain(
      `WaveSpeed default: ${catalog.properties.duration.default}`
    );
    expect(schema.shape.generate_audio.description).toContain(
      `WaveSpeed default: ${catalog.properties.generate_audio.default}`
    );
    expect(schema.shape.aspect_ratio.unwrap().options).toEqual(
      catalog.properties.aspect_ratio.enum
    );
    expect(schema.safeParse({ ...input, aspect_ratio: "21:9" }).success).toBe(
      false
    );
  });

  it("enforces the prompt limit and every published whole-second duration", () => {
    const { duration, prompt } = catalog.properties;
    for (const seconds of duration.enum) {
      expect(
        method.schema.safeParse({ ...input, duration: seconds }).success
      ).toBe(true);
    }
    for (const seconds of [3, 4.5, 31]) {
      expect(
        method.schema.safeParse({ ...input, duration: seconds }).success
      ).toBe(false);
    }
    expect(
      method.schema.safeParse({
        ...input,
        prompt: "a".repeat(prompt.maxLength),
      }).success
    ).toBe(true);
    expect(
      method.schema.safeParse({
        ...input,
        prompt: "a".repeat(prompt.maxLength + 1),
      }).success
    ).toBe(false);
  });
});

describe("WaveSpeed MAGI-2 text-to-video", () => {
  const schema = createWaveSpeed({ apiKey: "test" }).api.v3.sandAi.magi2
    .textToVideo.schema;
  const catalog = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/sand-ai-magi-2-text-to-video-2026-11-30.json",
      "utf8"
    )
  ).request_schema as {
    required: string[];
    properties: {
      aspect_ratio: { enum: string[]; default: string };
      duration: { enum: number[]; default: number };
      prompt: { maxLength: number };
      generate_audio: { default: boolean };
    };
  };
  it("exposes the prompt-only default and six documented aspect ratios", () => {
    expect(Object.keys(schema.shape).sort()).toEqual(
      Object.keys(catalog.properties).sort()
    );
    expect(z.toJSONSchema(schema).required).toEqual(catalog.required);
    expect(schema.parse({ prompt: "A red boat." })).toEqual({
      prompt: "A red boat.",
    });
    expect(schema.shape.aspect_ratio.unwrap().options).toEqual(
      catalog.properties.aspect_ratio.enum
    );
    expect(schema.shape.aspect_ratio.description).toContain(
      catalog.properties.aspect_ratio.default
    );
    expect(schema.shape.duration.description).toContain(
      `WaveSpeed default: ${catalog.properties.duration.default}.`
    );
    expect(schema.shape.generate_audio.description).toContain(
      `WaveSpeed default: ${catalog.properties.generate_audio.default}.`
    );
  });
  it("enforces the published prompt and duration limits", () => {
    const prompt = "a".repeat(catalog.properties.prompt.maxLength);
    expect(schema.safeParse({ prompt }).success).toBe(true);
    expect(schema.safeParse({ prompt: prompt + "a" }).success).toBe(false);
    for (const duration of catalog.properties.duration.enum) {
      expect(schema.safeParse({ prompt: "Boat", duration }).success).toBe(true);
    }
    for (const duration of [3, 4.5, 31]) {
      expect(schema.safeParse({ prompt: "Boat", duration }).success).toBe(
        false
      );
    }
  });
});

describe("WaveSpeed MAGI-2 reference-to-video", () => {
  const schema = createWaveSpeed({ apiKey: "test" }).api.v3.sandAi.magi2
    .referenceToVideo.schema;
  const catalog = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/sand-ai-magi-2-reference-to-video-2026-11-30.json",
      "utf8"
    )
  ).request_schema as {
    required: string[];
    properties: {
      images: { maxItems: number };
      videos: { maxItems: number };
      audios: { maxItems: number };
      aspect_ratio: { enum: string[] };
    };
  };
  it("accepts a prompt alone or with any combination of reference media", () => {
    expect(Object.keys(schema.shape).sort()).toEqual(
      Object.keys(catalog.properties).sort()
    );
    expect(z.toJSONSchema(schema).required).toEqual(catalog.required);
    expect(schema.parse({ prompt: "Describe a cat." })).toEqual({
      prompt: "Describe a cat.",
    });
    expect(schema.shape.aspect_ratio.unwrap().options).toEqual(
      catalog.properties.aspect_ratio.enum
    );
    const boundary = {
      prompt: "Guide the scene with these references.",
      images: Array<string>(10).fill("cat.jpg"),
      videos: Array<string>(5).fill("clip.mp4"),
      audios: Array<string>(5).fill("sound.mp3"),
    };
    expect(schema.parse(boundary)).toEqual(boundary);
  });
  it.each(["images", "videos", "audios"] as const)(
    "enforces the catalog limit on %s",
    (field) => {
      const max = catalog.properties[field].maxItems;
      expect(
        schema.safeParse({
          prompt: "Guide the scene.",
          [field]: Array<string>(max).fill("url"),
        }).success
      ).toBe(true);
      expect(
        schema.safeParse({
          prompt: "Guide the scene.",
          [field]: Array<string>(max + 1).fill("url"),
        }).success
      ).toBe(false);
      expect(
        schema.safeParse({ prompt: "Guide the scene.", [field]: [4] }).success
      ).toBe(false);
    }
  );
});

describe("WaveSpeed Kling 4.0 Flash image-to-video", () => {
  const schema = createWaveSpeed({ apiKey: "test" }).api.v3.kwaivgi
    .klingV4p0Flash.imageToVideo.schema;
  const catalog = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/kwaivgi-kling-v4.0-flash-image-to-video-2026-11-30.json",
      "utf8"
    )
  ).request_schema as {
    required: string[];
    properties: {
      duration: { enum: number[]; default: number };
      aspect_ratio: { enum: string[] };
    };
  };

  it("exposes the published fields, aspect ratios and duration limits", () => {
    const input = { image: "https://example.com/cat.jpg", prompt: "Blink." };
    expect(Object.keys(schema.shape).sort()).toEqual(
      Object.keys(catalog.properties).sort()
    );
    expect(z.toJSONSchema(schema).required?.sort()).toEqual(
      [...catalog.required].sort()
    );
    expect(schema.parse(input)).toEqual(input);
    expect(schema.shape.aspect_ratio.unwrap().options).toEqual(
      catalog.properties.aspect_ratio.enum
    );
    expect(schema.shape.duration.description).toContain(
      `WaveSpeed default: ${catalog.properties.duration.default}`
    );
    for (const duration of catalog.properties.duration.enum) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(true);
    }
    for (const duration of [2, 3.5, 21]) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(false);
    }
  });
});

describe("WaveSpeed Kling 4.0 image-to-video", () => {
  const schema = createWaveSpeed({ apiKey: "test" }).api.v3.kwaivgi.klingV4p0
    .imageToVideo.schema;
  const input = { image: "https://example.com/cat.jpg", prompt: "Blink." };
  const catalog = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/kwaivgi-kling-v4.0-image-to-video-2026-11-30.json",
      "utf8"
    )
  ).request_schema as {
    required: string[];
    properties: {
      duration: { enum: number[]; default: number };
      aspect_ratio: { enum: string[] };
      resolution: { enum: string[]; default: string };
      dynamic_range: { enum: string[]; default: string };
      keyframes: { maxItems: number };
    };
  };

  it("counts the first and last frames toward the ten-image limit", () => {
    const keyframes = Array.from(
      { length: catalog.properties.keyframes.maxItems },
      () => input.image
    );
    expect(schema.safeParse({ ...input, keyframes }).success).toBe(true);
    expect(
      schema.safeParse({ ...input, keyframes: [...keyframes, input.image] })
        .success
    ).toBe(false);
    expect(
      schema.safeParse({ ...input, last_image: input.image, keyframes }).success
    ).toBe(false);
    expect(
      schema.safeParse({
        ...input,
        last_image: input.image,
        keyframes: keyframes.slice(1),
      }).success
    ).toBe(true);
  });
});

describe("WaveSpeed Kling 4.0 Flash text-to-video", () => {
  const schema = createWaveSpeed({ apiKey: "test" }).api.v3.kwaivgi
    .klingV4p0Flash.textToVideo.schema;
  const catalog = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/kwaivgi-kling-v4.0-flash-text-to-video-2026-11-30.json",
      "utf8"
    )
  ).request_schema as {
    required: string[];
    properties: {
      duration: { enum: number[]; default: number };
      aspect_ratio: { enum: string[]; default: string };
    };
  };

  it("matches the prompt requirement and the published durations, ratios and defaults", () => {
    const input = { prompt: "A paper boat floats." };
    expect(Object.keys(schema.shape).sort()).toEqual(
      Object.keys(catalog.properties).sort()
    );
    expect(z.toJSONSchema(schema).required).toEqual(catalog.required);
    expect(schema.parse(input)).toEqual(input);
    expect(schema.shape.aspect_ratio.unwrap().options).toEqual(
      catalog.properties.aspect_ratio.enum
    );
    for (const key of ["aspect_ratio", "duration"] as const) {
      expect(schema.shape[key].description).toContain(
        `WaveSpeed default: ${catalog.properties[key].default}`
      );
    }
    for (const duration of catalog.properties.duration.enum) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(true);
    }
    for (const duration of [2, 3.5, 21]) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(false);
    }
  });
});

describe("WaveSpeed Kling 4.0 reference-to-video", () => {
  const schema = createWaveSpeed({ apiKey: "test" }).api.v3.kwaivgi.klingV4p0
    .referenceToVideo.schema;
  const prompt = "Follow the references.";

  it("allows fifteen references across types and validates sound and HDR", () => {
    const images = Array.from({ length: 10 }, () => "cat.jpg");
    const videos = ["one.mp4", "two.mp4"];
    const audios = ["one.mp3", "two.mp3", "three.mp3"];
    expect(
      schema.safeParse({
        prompt,
        images,
        videos,
        audios,
        keep_original_sound: true,
      }).success
    ).toBe(true);
    expect(
      schema.safeParse({
        prompt,
        images,
        videos: [...videos, "three.mp4"],
        audios,
      }).success
    ).toBe(false);
    expect(
      schema.safeParse({ prompt, audios, keep_original_sound: true }).success
    ).toBe(false);
    expect(schema.safeParse({ prompt, dynamic_range: "hdr" }).success).toBe(
      false
    );
    expect(
      schema.safeParse({ prompt, resolution: "4k", dynamic_range: "hdr" })
        .success
    ).toBe(true);
  });
});

describe("WaveSpeed Kling 4.0 Flash video edit", () => {
  const schema = createWaveSpeed({ apiKey: "test" }).api.v3.kwaivgi
    .klingV4p0Flash.videoEdit.schema;
  const catalog = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/kwaivgi-kling-v4.0-flash-video-edit-2026-11-30.json",
      "utf8"
    )
  ).request_schema as {
    required: string[];
    properties: {
      images: { maxItems: number };
      aspect_ratio: { enum: string[] };
      keep_original_sound: { default: boolean };
    };
  };

  it("requires a prompt and source video and permits up to ten reference images", () => {
    const input = { prompt: "Change the setting.", video: "source.mp4" };
    expect(Object.keys(schema.shape).sort()).toEqual(
      Object.keys(catalog.properties).sort()
    );
    expect(z.toJSONSchema(schema).required?.sort()).toEqual(
      [...catalog.required].sort()
    );
    expect(schema.parse(input)).toEqual(input);
    expect(schema.shape.aspect_ratio.unwrap().options).toEqual(
      catalog.properties.aspect_ratio.enum
    );
    expect(schema.shape.keep_original_sound.description).toContain(
      `WaveSpeed default: ${catalog.properties.keep_original_sound.default}`
    );
    const images = Array.from(
      { length: catalog.properties.images.maxItems },
      () => "cat.jpg"
    );
    expect(
      schema.safeParse({ ...input, images, keep_original_sound: true }).success
    ).toBe(true);
    expect(
      schema.safeParse({ ...input, images: [...images, images[0]] }).success
    ).toBe(false);
  });
});

describe("WaveSpeed Kling 4.0 video edit", () => {
  const schema = createWaveSpeed({ apiKey: "test" }).api.v3.kwaivgi.klingV4p0
    .videoEdit.schema;
  const catalog = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/kwaivgi-kling-v4.0-video-edit-2026-12-01.json",
      "utf8"
    )
  ).request_schema as {
    required: string[];
    properties: {
      aspect_ratio: { enum: string[] };
      resolution: { enum: string[]; default: string };
      duration: { enum: number[] };
      keep_original_sound: { default: boolean };
      images: { maxItems: number };
      audios: { maxItems: number };
    };
  };
  const input = { prompt: "Change the setting.", video: "source.mp4" };

  it("matches the live schema and leaves source-derived defaults to WaveSpeed", () => {
    expect(Object.keys(schema.shape).sort()).toEqual(
      Object.keys(catalog.properties).sort()
    );
    expect(z.toJSONSchema(schema).required?.sort()).toEqual(
      [...catalog.required].sort()
    );
    expect(schema.parse(input)).toEqual(input);
    for (const key of ["aspect_ratio", "resolution"] as const) {
      expect(schema.shape[key].unwrap().options).toEqual(
        catalog.properties[key].enum
      );
    }
    for (const key of ["resolution", "keep_original_sound"] as const) {
      expect(schema.shape[key].description).toContain(
        `WaveSpeed default: ${catalog.properties[key].default}`
      );
    }
    for (const duration of catalog.properties.duration.enum) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(true);
    }
    for (const duration of [2, 30.5, 31]) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(false);
    }
  });

  it.each(["images", "audios"] as const)(
    "checks the published limit for %s",
    (key) => {
      const refs = Array.from(
        { length: catalog.properties[key].maxItems },
        () => "reference"
      );
      expect(schema.safeParse({ ...input, [key]: refs }).success).toBe(true);
      expect(
        schema.safeParse({ ...input, [key]: [...refs, "extra"] }).success
      ).toBe(false);
    }
  );
});

describe("WaveSpeed Kling 4.0 video extension", () => {
  const schema = createWaveSpeed({ apiKey: "test" }).api.v3.kwaivgi.klingV4p0
    .videoExtend.schema;
  const catalog = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/kwaivgi-kling-v4.0-video-extend-2026-12-01.json",
      "utf8"
    )
  ).request_schema as {
    required: string[];
    properties: {
      resolution: { enum: string[]; default: string };
      duration: { enum: number[]; default: number };
    };
  };
  const input = { prompt: "Continue the clip.", video: "source.mp4" };

  it("matches the catalog fields, resolution choices and provider defaults", () => {
    expect(Object.keys(schema.shape).sort()).toEqual(
      Object.keys(catalog.properties).sort()
    );
    expect(z.toJSONSchema(schema).required?.sort()).toEqual(
      [...catalog.required].sort()
    );
    expect(schema.parse(input)).toEqual(input);
    expect(schema.shape.resolution.unwrap().options).toEqual(
      catalog.properties.resolution.enum
    );
    for (const key of ["duration", "resolution"] as const) {
      expect(schema.shape[key].description).toContain(
        `WaveSpeed default: ${catalog.properties[key].default}`
      );
    }
  });

  it("accepts a target frame and whole extension lengths from three to thirty seconds", () => {
    for (const duration of catalog.properties.duration.enum) {
      expect(
        schema.safeParse({ ...input, last_image: "end.jpg", duration }).success
      ).toBe(true);
    }
    for (const duration of [2, 4.5, 31]) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(false);
    }
    expect(schema.safeParse({ ...input, last_image: "" }).success).toBe(false);
  });
});

describe("WaveSpeed Wan 3.0 Prime image-to-video", () => {
  const schema = createWaveSpeed({ apiKey: "test" }).api.v3.alibaba.wan3p0Prime
    .imageToVideo.schema;
  const catalog = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/alibaba-wan-3.0-prime-image-to-video-2026-12-01.json",
      "utf8"
    )
  ).request_schema as {
    required: string[];
    properties: {
      aspect_ratio: { enum: string[] };
      resolution: { enum: string[]; default: string };
      duration: { minimum: number; maximum: number; default: number };
      enable_prompt_expansion: { default: boolean };
      generate_audio: { default: boolean };
    };
  };
  const input = {
    image: "data:image/png;base64,abc",
    prompt: "Animate the scene.",
  };

  it("matches the catalog fields, enums and provider defaults", () => {
    expect(Object.keys(schema.shape).sort()).toEqual(
      Object.keys(catalog.properties).sort()
    );
    expect(z.toJSONSchema(schema).required?.sort()).toEqual(
      [...catalog.required].sort()
    );
    expect(schema.parse(input)).toEqual(input);
    for (const key of ["resolution", "aspect_ratio"] as const) {
      expect(schema.shape[key].unwrap().options).toEqual(
        catalog.properties[key].enum
      );
    }
    for (const key of [
      "duration",
      "resolution",
      "enable_prompt_expansion",
      "generate_audio",
    ] as const) {
      expect(schema.shape[key].description?.replaceAll("`", "")).toContain(
        `WaveSpeed default: ${catalog.properties[key].default}`
      );
    }
  });

  it("accepts end frames and enforces the published duration and seed limits", () => {
    const { minimum, maximum } = catalog.properties.duration;
    for (const duration of [minimum, maximum]) {
      for (const seed of [-1, 0, 2147483647]) {
        expect(
          schema.safeParse({ ...input, last_image: "end.jpg", duration, seed })
            .success
        ).toBe(true);
      }
    }
    for (const extra of [
      { duration: minimum - 1 },
      { duration: maximum + 1 },
      { duration: 2.5 },
      { seed: -2 },
      { seed: 2147483648 },
    ]) {
      expect(schema.safeParse({ ...input, ...extra }).success).toBe(false);
    }
  });
});

describe("WaveSpeed Wan 3.0 Prime text-to-video", () => {
  const schema = createWaveSpeed({ apiKey: "test" }).api.v3.alibaba.wan3p0Prime
    .textToVideo.schema;
  const catalog = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/alibaba-wan-3.0-prime-text-to-video-2026-12-01.json",
      "utf8"
    )
  ).request_schema as {
    required: string[];
    properties: {
      aspect_ratio: { enum: string[]; default: string };
      resolution: { enum: string[]; default: string };
      duration: { minimum: number; maximum: number; default: number };
      enable_prompt_expansion: { default: boolean };
      generate_audio: { default: boolean };
    };
  };
  const input = { prompt: "A paper boat floats downstream." };

  it("accepts a prompt alone and documents the catalog defaults and choices", () => {
    expect(Object.keys(schema.shape).sort()).toEqual(
      Object.keys(catalog.properties).sort()
    );
    expect(z.toJSONSchema(schema).required).toEqual(catalog.required);
    expect(schema.parse(input)).toEqual(input);
    for (const key of ["resolution", "aspect_ratio"] as const) {
      expect(schema.shape[key].unwrap().options).toEqual(
        catalog.properties[key].enum
      );
    }
    for (const key of [
      "aspect_ratio",
      "duration",
      "resolution",
      "enable_prompt_expansion",
      "generate_audio",
    ] as const) {
      expect(schema.shape[key].description?.replaceAll("`", "")).toContain(
        `WaveSpeed default: ${catalog.properties[key].default}`
      );
    }
  });

  it("enforces whole seconds and accepts random or fixed seeds", () => {
    const { minimum, maximum } = catalog.properties.duration;
    expect(
      schema.safeParse({ ...input, duration: minimum, seed: -1 }).success
    ).toBe(true);
    expect(
      schema.safeParse({ ...input, duration: maximum, seed: 2147483647 })
        .success
    ).toBe(true);
    for (const extra of [
      { duration: minimum - 1 },
      { duration: maximum + 1 },
      { duration: 2.5 },
      { seed: -2 },
      { seed: 2147483648 },
    ]) {
      expect(schema.safeParse({ ...input, ...extra }).success).toBe(false);
    }
  });
});

describe("WaveSpeed Wan 3.0 Prime reference-to-video", () => {
  const schema = createWaveSpeed({ apiKey: "test" }).api.v3.alibaba.wan3p0Prime
    .referenceToVideo.schema;
  const catalog = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/alibaba-wan-3.0-prime-reference-to-video-2026-12-01.json",
      "utf8"
    )
  ).request_schema as {
    required: string[];
    properties: {
      aspect_ratio: { enum: string[]; default: string };
      resolution: { enum: string[]; default: string };
      duration: { minimum: number; maximum: number; default: number };
      enable_prompt_expansion: { default: boolean };
      generate_audio: { default: boolean };
      reference_images: { maxItems: number };
      reference_videos: { maxItems: number };
      reference_audios: { maxItems: number };
    };
  };
  const input = { prompt: "Follow the reference." };

  it("reflects the live controls and requires at least one reference", () => {
    expect(Object.keys(schema.shape).sort()).toEqual(
      Object.keys(catalog.properties).sort()
    );
    expect(z.toJSONSchema(schema).required).toEqual(catalog.required);
    expect(schema.safeParse(input).success).toBe(false);
    expect(
      schema.safeParse({
        ...input,
        reference_images: [],
        reference_videos: [],
        reference_audios: [],
      }).success
    ).toBe(false);
    for (const key of ["resolution", "aspect_ratio"] as const) {
      expect(schema.shape[key].unwrap().options).toEqual(
        catalog.properties[key].enum
      );
    }
    for (const key of [
      "aspect_ratio",
      "duration",
      "resolution",
      "enable_prompt_expansion",
      "generate_audio",
    ] as const) {
      expect(schema.shape[key].description?.replaceAll("`", "")).toContain(
        `WaveSpeed default: ${catalog.properties[key].default}`
      );
    }
  });
});

describe.each([
  ["wan-3.0", "wan3p0"],
  ["wan-3.0-prime", "wan3p0Prime"],
] as const)("WaveSpeed %s Spicy image-to-video", (model, namespace) => {
  const schema = createWaveSpeed({ apiKey: "test" }).api.v3.alibaba[namespace]
    .imageToVideoSpicy.schema;
  const catalog = JSON.parse(
    readFileSync(
      `tests/fixtures/wavespeed-evidence/alibaba-${model}-image-to-video-spicy-2026-12-01.json`,
      "utf8"
    )
  ).request_schema as {
    required: string[];
    properties: {
      aspect_ratio: { enum: string[] };
      resolution: { enum: string[]; default: string };
      duration: { minimum: number; maximum: number; default: number };
      enable_prompt_expansion: { default: boolean };
      generate_audio: { default: boolean };
    };
  };
  const input = { image: "cat.jpg" };

  it("accepts an image alone or with a prompt and a target frame", () => {
    expect(Object.keys(schema.shape).sort()).toEqual(
      Object.keys(catalog.properties).sort()
    );
    expect(z.toJSONSchema(schema).required).toEqual(catalog.required);
    expect(schema.parse(input)).toEqual(input);
    expect(schema.safeParse({ prompt: "Animate." }).success).toBe(false);
    expect(
      schema.safeParse({
        ...input,
        prompt: "Blink.",
        last_image: "end.jpg",
        seed: -1,
      }).success
    ).toBe(true);
    expect(schema.safeParse({ ...input, seed: 1.5 }).success).toBe(false);
  });

  it("reflects the live defaults, duration limits and output choices", () => {
    for (const key of ["resolution", "aspect_ratio"] as const) {
      expect(schema.shape[key].unwrap().options).toEqual(
        catalog.properties[key].enum
      );
    }
    for (const key of [
      "duration",
      "resolution",
      "enable_prompt_expansion",
      "generate_audio",
    ] as const) {
      expect(schema.shape[key].description?.replaceAll("`", "")).toContain(
        `WaveSpeed default: ${catalog.properties[key].default}`
      );
    }
    const { minimum, maximum } = catalog.properties.duration;
    for (const duration of [minimum, maximum]) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(true);
    }
    for (const duration of [minimum - 1, 2.5, maximum + 1]) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(false);
    }
  });
});

describe("WaveSpeed Wan 3.0 Prime video edit", () => {
  const schema = createWaveSpeed({ apiKey: "test" }).api.v3.alibaba.wan3p0Prime
    .videoEdit.schema;
  const catalog = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/alibaba-wan-3.0-prime-video-edit-2026-12-01.json",
      "utf8"
    )
  ).request_schema as {
    required: string[];
    properties: {
      resolution: { enum: string[]; default: string };
      duration: { minimum: number; maximum: number };
      enable_prompt_expansion: { default: boolean };
      generate_audio: { default: boolean };
      reference_images: { maxItems: number };
      reference_audios: { maxItems: number };
    };
  };
  const input = { prompt: "Change the background.", video: "source.mp4" };

  it("matches the catalog and leaves duration to follow the source", () => {
    expect(Object.keys(schema.shape).sort()).toEqual(
      Object.keys(catalog.properties).sort()
    );
    expect(z.toJSONSchema(schema).required?.sort()).toEqual(
      [...catalog.required].sort()
    );
    expect(schema.parse(input)).toEqual(input);
    expect(schema.shape.resolution.unwrap().options).toEqual(
      catalog.properties.resolution.enum
    );
    for (const key of [
      "resolution",
      "enable_prompt_expansion",
      "generate_audio",
    ] as const) {
      expect(schema.shape[key].description?.replaceAll("`", "")).toContain(
        `WaveSpeed default: ${catalog.properties[key].default}`
      );
    }
    const { minimum, maximum } = catalog.properties.duration;
    for (const duration of [minimum, maximum]) {
      expect(
        schema.safeParse({
          ...input,
          duration,
          generate_audio: false,
          seed: -1,
        }).success
      ).toBe(true);
    }
    for (const duration of [minimum - 1, 2.5, maximum + 1]) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(false);
    }
  });

  it.each(["reference_images", "reference_audios"] as const)(
    "enforces the published count of %s",
    (key) => {
      const media = Array.from(
        { length: catalog.properties[key].maxItems },
        () => "ref"
      );
      expect(schema.safeParse({ ...input, [key]: media }).success).toBe(true);
      expect(
        schema.safeParse({ ...input, [key]: [...media, "extra"] }).success
      ).toBe(false);
    }
  );
});

describe("wavespeed google/nano-banana-3/text-to-image", () => {
  const schema = WaveSpeedGoogleNanoBanana3TextToImageRequestSchema;
  const RECORDED = {
    prompt: "A red paper boat drifts across a calm pond at sunrise.",
    resolution: "1k" as const,
  };

  it("takes every documented option and rejects invalid values or transparent JPEG", () => {
    expect(
      schema.safeParse({
        prompt: "A koi pond",
        aspect_ratio: "8:1",
        resolution: "8k",
        background: "transparent",
        output_format: "png",
        enable_web_search: true,
        enable_image_search: true,
      }).success
    ).toBe(true);
    expect(
      schema.safeParse({
        prompt: "A koi pond",
        background: "transparent",
      }).success
    ).toBe(true);
    expect(
      schema.safeParse({
        prompt: "A koi pond",
        background: "opaque",
        output_format: "jpeg",
      }).success
    ).toBe(true);
    expect(
      schema.safeParse({
        prompt: "A koi pond",
        background: "auto",
        output_format: "jpeg",
      }).success
    ).toBe(true);

    for (const [label, payload] of [
      ["empty prompt", { prompt: "" }],
      ["missing prompt", { resolution: "1k" }],
      ["unsupported resolution", { ...RECORDED, resolution: "16k" }],
      ["unsupported aspect_ratio", { ...RECORDED, aspect_ratio: "1:2" }],
      ["unsupported background", { ...RECORDED, background: "clear" }],
      ["unsupported output_format", { ...RECORDED, output_format: "webp" }],
      ["non-boolean search", { ...RECORDED, enable_web_search: "yes" }],
      [
        "transparent jpeg",
        { ...RECORDED, background: "transparent", output_format: "jpeg" },
      ],
    ] as const) {
      expect(schema.safeParse(payload).success, label).toBe(false);
    }
  });
});

describe("wavespeed google/nano-banana-3/edit", () => {
  const schema = WaveSpeedGoogleNanoBanana3EditRequestSchema;
  const image =
    "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg";
  const RECORDED = {
    prompt: "Give the cat a small red knitted scarf.",
    images: [image],
    resolution: "1k" as const,
  };

  it("takes every documented option and rejects invalid values or transparent JPEG", () => {
    expect(
      schema.safeParse({
        prompt: "A koi pond",
        images: [image, image],
        aspect_ratio: "8:1",
        resolution: "8k",
        background: "transparent",
        output_format: "png",
        enable_web_search: true,
        enable_image_search: true,
      }).success
    ).toBe(true);
    expect(
      schema.safeParse({
        ...RECORDED,
        images: Array.from({ length: 14 }, () => image),
      }).success
    ).toBe(true);
    expect(
      schema.safeParse({
        ...RECORDED,
        mask_image: "https://example.com/mask.png",
      }).success
    ).toBe(true);
    expect(
      schema.safeParse({
        ...RECORDED,
        images: Array.from({ length: 13 }, () => image),
        mask_image: "https://example.com/mask.png",
        resolution: "8k",
        background: "transparent",
        output_format: "png",
        enable_web_search: true,
        enable_image_search: true,
      }).success
    ).toBe(true);
    expect(
      schema.safeParse({ ...RECORDED, background: "transparent" }).success
    ).toBe(true);
    for (const background of ["opaque", "auto"])
      expect(
        schema.safeParse({ ...RECORDED, background, output_format: "jpeg" })
          .success
      ).toBe(true);

    for (const [label, payload] of [
      ["empty prompt", { ...RECORDED, prompt: "" }],
      ["missing prompt", { images: [image] }],
      ["missing images", { prompt: "A koi pond" }],
      ["images as a string", { ...RECORDED, images: image }],
      [
        "15 images",
        { ...RECORDED, images: Array.from({ length: 15 }, () => image) },
      ],
      ["empty mask_image", { ...RECORDED, mask_image: "" }],
      [
        "mask_image with 14 images",
        {
          ...RECORDED,
          images: Array.from({ length: 14 }, () => image),
          mask_image: "https://example.com/mask.png",
        },
      ],
      [
        "mask_image with aspect_ratio",
        {
          ...RECORDED,
          mask_image: "https://example.com/mask.png",
          aspect_ratio: "16:9",
        },
      ],
      ["unsupported resolution", { ...RECORDED, resolution: "16k" }],
      ["unsupported aspect_ratio", { ...RECORDED, aspect_ratio: "1:2" }],
      ["unsupported background", { ...RECORDED, background: "clear" }],
      ["unsupported output_format", { ...RECORDED, output_format: "webp" }],
      ["non-boolean search", { ...RECORDED, enable_image_search: "yes" }],
      [
        "transparent jpeg",
        { ...RECORDED, background: "transparent", output_format: "jpeg" },
      ],
    ] as const) {
      expect(schema.safeParse(payload).success, label).toBe(false);
    }

    const maskPlusFourteen = schema.safeParse({
      ...RECORDED,
      images: Array.from({ length: 14 }, () => image),
      mask_image: "https://example.com/mask.png",
    });
    expect(maskPlusFourteen.success).toBe(false);
    if (!maskPlusFourteen.success) {
      expect(maskPlusFourteen.error.issues[0]?.path).toEqual(["images"]);
    }

    const maskPlusAspect = schema.safeParse({
      ...RECORDED,
      mask_image: "https://example.com/mask.png",
      aspect_ratio: "16:9",
    });
    expect(maskPlusAspect.success).toBe(false);
    if (!maskPlusAspect.success) {
      expect(maskPlusAspect.error.issues[0]?.path).toEqual(["aspect_ratio"]);
    }
  });
});

describe("wavespeed google/nano-banana-3/text-to-vector", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/google-nano-banana-3-text-to-vector-2026-12-13.json",
      "utf8"
    )
  ) as {
    request_schema: {
      required: string[];
      properties: {
        prompt: { type: string };
        images: { type: string; maxItems: number; items: { type: string } };
        aspect_ratio: { enum: string[]; default: string };
      };
      "x-order-properties": string[];
    };
    unvalidated: { case: string; status: number }[];
  };
  const catalog = evidence.request_schema;
  const schema = WaveSpeedGoogleNanoBanana3TextToVectorRequestSchema;
  const image =
    "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg";
  const RECORDED = {
    prompt: 'A minimalist flat logo of a sitting cat above the word "apicity".',
  };

  it("caps the optional reference images at the published 14", () => {
    expect(catalog.properties.images.maxItems).toBe(14);
    // The price takes no inputs, so the free quote accepted all of these on
    // 2026-12-10 and again on 2026-12-13; the published schema is the only
    // source of the limits.
    expect(evidence.unvalidated.map(({ status }) => status)).toEqual([
      200, 200, 200,
    ]);
    expect(schema.safeParse({ ...RECORDED, images: [] }).success).toBe(true);
    expect(
      schema.safeParse({ ...RECORDED, images: Array(14).fill(image) }).success
    ).toBe(true);
    expect(
      schema.safeParse({ ...RECORDED, images: Array(15).fill(image) }).success
    ).toBe(false);
  });

  it("takes every documented option and rejects invalid values", () => {
    for (const aspect_ratio of catalog.properties.aspect_ratio.enum)
      expect(
        schema.safeParse({ ...RECORDED, images: [image, image], aspect_ratio })
          .success,
        aspect_ratio
      ).toBe(true);

    for (const [label, payload] of [
      ["empty prompt", { prompt: "" }],
      ["missing prompt", { images: [image] }],
      ["images as a string", { ...RECORDED, images: image }],
      ["non-string image", { ...RECORDED, images: [1] }],
      ["unsupported aspect_ratio", { ...RECORDED, aspect_ratio: "1:2" }],
    ] as const) {
      expect(schema.safeParse(payload).success, label).toBe(false);
    }
  });
});

describe("wavespeed google/nano-banana-3/layer-decomposition", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/google-nano-banana-3-layer-decomposition-2026-12-13.json",
      "utf8"
    )
  ) as {
    request_schema: {
      required: string[];
      properties: {
        image: { type: string };
        prompt: { type: string };
        num_layers: {
          type: string;
          minimum: number;
          maximum: number;
          default: number;
        };
        resolution: { enum: string[]; default: string };
      };
      "x-order-properties": string[];
    };
    refused: {
      num_layers?: number;
      resolution?: string;
      status: number;
    }[];
  };
  const catalog = evidence.request_schema;
  const schema = WaveSpeedGoogleNanoBanana3LayerDecompositionRequestSchema;
  const RECORDED = {
    image:
      "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg",
  };

  it("bounds num_layers to the published 3-6 the price endpoint enforces", () => {
    const { minimum, maximum, type } = catalog.properties.num_layers;
    expect([type, minimum, maximum]).toEqual(["integer", 3, 6]);
    // The free quote refused these on 2026-12-10 and again on 2026-12-13.
    expect(evidence.refused).toEqual([
      expect.objectContaining({ num_layers: 2, status: 400 }),
      expect.objectContaining({ num_layers: 7, status: 400 }),
      expect.objectContaining({ num_layers: 3.5, status: 400 }),
      expect.objectContaining({ resolution: "8k", status: 400 }),
    ]);
    for (const num_layers of [3, 4, 5, 6])
      expect(
        schema.safeParse({ ...RECORDED, num_layers }).success,
        String(num_layers)
      ).toBe(true);
    for (const num_layers of [2, 7, 3.5])
      expect(
        schema.safeParse({ ...RECORDED, num_layers }).success,
        String(num_layers)
      ).toBe(false);
  });

  it("takes every documented option and rejects invalid values", () => {
    for (const resolution of catalog.properties.resolution.enum)
      expect(
        schema.safeParse({
          ...RECORDED,
          prompt: "Give the cat and the cushion layers of their own.",
          num_layers: 6,
          resolution,
        }).success,
        resolution
      ).toBe(true);

    for (const [label, payload] of [
      ["missing image", { prompt: "Split the cat" }],
      ["empty image", { image: "" }],
      ["image as an array", { image: [RECORDED.image] }],
      ["num_layers as a string", { ...RECORDED, num_layers: "4" }],
      ["unsupported resolution", { ...RECORDED, resolution: "8k" }],
      ["non-string prompt", { ...RECORDED, prompt: 1 }],
    ] as const) {
      expect(schema.safeParse(payload).success, label).toBe(false);
    }
  });
});

describe("wavespeed google/nano-banana-3/upscale", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/google-nano-banana-3-upscale-2026-12-13.json",
      "utf8"
    )
  ) as {
    request_schema: {
      required: string[];
      properties: {
        image: { type: string };
        resolution: { enum: string[]; default: string };
        output_format: { enum: string[]; default: string };
      };
      "x-order-properties": string[];
    };
    refused: { resolution?: string; status: number }[];
  };
  const catalog = evidence.request_schema;
  const schema = WaveSpeedGoogleNanoBanana3UpscaleRequestSchema;
  const RECORDED = {
    image:
      "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg",
  };

  it("refuses the resolutions the price endpoint refused", () => {
    // The free quote refused these on 2026-12-10 and again on 2026-12-13.
    expect(evidence.refused).toEqual([
      expect.objectContaining({ resolution: "1k", status: 400 }),
      expect.objectContaining({ resolution: "16k", status: 400 }),
      expect.objectContaining({ resolution: "4K", status: 400 }),
    ]);
    for (const { resolution } of evidence.refused)
      expect(
        schema.safeParse({ ...RECORDED, resolution }).success,
        String(resolution)
      ).toBe(false);
  });

  it("takes every documented option and rejects invalid values", () => {
    for (const resolution of catalog.properties.resolution.enum)
      for (const output_format of catalog.properties.output_format.enum)
        expect(
          schema.safeParse({ ...RECORDED, resolution, output_format }).success,
          `${resolution} ${output_format}`
        ).toBe(true);

    for (const [label, payload] of [
      ["missing image", { resolution: "4k" }],
      ["empty image", { image: "" }],
      ["image as an array", { image: [RECORDED.image] }],
      ["unsupported output_format", { ...RECORDED, output_format: "webp" }],
      ["resolution as a number", { ...RECORDED, resolution: 4 }],
    ] as const) {
      expect(schema.safeParse(payload).success, label).toBe(false);
    }
  });
});

describe("wavespeed elevenlabs/music", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/elevenlabs-music-2026-12-13.json",
      "utf8"
    )
  ) as {
    request_schema: {
      required: string[];
      "x-order-properties": string[];
      properties: {
        prompt: { maxLength: number };
        music_length_ms: { minimum: number; maximum: number; default: number };
        force_instrumental: { default: boolean };
        output_format: { enum: string[]; default: string };
      };
    };
    refused: {
      case: string;
      music_length_ms: unknown;
      status: number;
    }[];
  };
  const catalog = evidence.request_schema;
  const schema = WaveSpeedElevenlabsMusicRequestSchema;
  const RECORDED = {
    prompt: "Calm piano",
    music_length_ms: 5000,
    force_instrumental: true,
  };

  it("adds music to api.v3.elevenlabs and matches the published schema", async () => {
    const { requests, fetch } = capture(() => jsonResponse(COMPLETED));
    const wavespeed = createWaveSpeed({ apiKey: "ws-key", fetch });

    expect(Object.keys(wavespeed.api.v3.elevenlabs)).toContain("music");
    const music = wavespeed.api.v3.elevenlabs.music;
    expect(music.schema).toBe(schema);
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect(
      Object.entries(schema.shape)
        .filter(([, field]) => !field.safeParse(undefined).success)
        .map(([key]) => key)
    ).toEqual(catalog.required);
    expect(catalog.properties.prompt.maxLength).toBe(4096);
    expect(catalog.properties.music_length_ms).toMatchObject({
      minimum: 5000,
      maximum: 300000,
      default: 10000,
    });
    expect(catalog.properties.force_instrumental.default).toBe(true);
    expect(catalog.properties.output_format).toMatchObject({
      default: "mp3_standard",
      enum: [
        "mp3_standard",
        "mp3_high_quality",
        "wav_16khz",
        "wav_22khz",
        "wav_24khz",
        "wav_cd_quality",
      ],
    });
    expect(schema.parse(RECORDED)).toEqual(RECORDED);

    await music(RECORDED);
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe(
      "https://api.wavespeed.ai/api/v3/elevenlabs/music"
    );
    expect(requests[0].init.method).toBe("POST");
    expect(JSON.parse(String(requests[0].init.body))).toEqual(RECORDED);
  });

  it("refuses the music_length_ms inputs the price endpoint refused", () => {
    expect(evidence.refused).toHaveLength(8);
    for (const item of evidence.refused) {
      expect(item.status, item.case).toBe(400);
      expect(
        schema.safeParse({
          prompt: "Calm piano",
          music_length_ms: item.music_length_ms,
        }).success,
        item.case
      ).toBe(false);
    }
  });

  it("accepts documented bounds and output formats, and rejects invalid payloads", () => {
    expect(schema.safeParse({ prompt: "Calm piano" }).success).toBe(true);
    expect(schema.safeParse({ prompt: "a".repeat(4096) }).success).toBe(true);
    for (const output_format of catalog.properties.output_format.enum) {
      expect(
        schema.safeParse({
          prompt: "Calm piano",
          music_length_ms: 5000,
          force_instrumental: false,
          output_format,
        }).success,
        output_format
      ).toBe(true);
    }
    expect(
      schema.safeParse({
        prompt: "Calm piano",
        music_length_ms: 300000,
        force_instrumental: true,
        output_format: "wav_cd_quality",
      }).success
    ).toBe(true);

    for (const [label, payload] of [
      ["missing prompt", {}],
      ["prompt over 4096 chars", { prompt: "a".repeat(4097) }],
      [
        "music_length_ms below 5000",
        { prompt: "Calm piano", music_length_ms: 4999 },
      ],
      [
        "music_length_ms above 300000",
        { prompt: "Calm piano", music_length_ms: 300001 },
      ],
      [
        "non-integer music_length_ms",
        { prompt: "Calm piano", music_length_ms: 5000.5 },
      ],
      [
        "string music_length_ms",
        { prompt: "Calm piano", music_length_ms: "5000" },
      ],
      ["null music_length_ms", { prompt: "Calm piano", music_length_ms: null }],
      [
        "non-boolean force_instrumental",
        { prompt: "Calm piano", force_instrumental: "true" },
      ],
      [
        "off-list output_format",
        { prompt: "Calm piano", output_format: "ogg" },
      ],
    ] as const) {
      expect(schema.safeParse(payload).success, label).toBe(false);
    }
  });
});

describe("wavespeed elevenlabs/music-v2", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/elevenlabs-music-v2-2026-12-13.json",
      "utf8"
    )
  ) as {
    request_schema: {
      additionalProperties: boolean;
      required: string[];
      "x-order-properties": string[];
      properties: {
        prompt: { minLength: number; maxLength: number };
        music_length_ms: {
          type: string;
          minimum: number;
          maximum: number;
          default: number;
        };
        force_instrumental: { type: string; default: boolean };
        output_format: { enum: string[]; default: string };
      };
    };
    refused: {
      case: string;
      music_length_ms: unknown;
      status: number;
    }[];
  };
  const catalog = evidence.request_schema;
  const schema = WaveSpeedElevenlabsMusicV2RequestSchema;
  const RECORDED = {
    prompt: "Calm piano",
    music_length_ms: 3000,
    force_instrumental: true,
  };

  it("adds musicV2 to api.v3.elevenlabs and matches the published schema", async () => {
    const { requests, fetch } = capture(() => jsonResponse(COMPLETED));
    const wavespeed = createWaveSpeed({ apiKey: "ws-key", fetch });

    expect(Object.keys(wavespeed.api.v3.elevenlabs)).toEqual(
      expect.arrayContaining(["music", "musicV2"])
    );
    const musicV2 = wavespeed.api.v3.elevenlabs.musicV2;
    expect(musicV2.schema).toBe(schema);
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect(catalog.additionalProperties).toBe(false);
    expect(
      Object.entries(schema.shape)
        .filter(([, field]) => !field.safeParse(undefined).success)
        .map(([key]) => key)
    ).toEqual(catalog.required);
    expect(catalog.required).toEqual(["prompt", "music_length_ms"]);
    expect(catalog.properties.prompt).toMatchObject({
      minLength: 1,
      maxLength: 4100,
    });
    expect(catalog.properties.music_length_ms).toMatchObject({
      type: "integer",
      minimum: 3000,
      maximum: 600000,
      default: 30000,
    });
    expect(catalog.properties.force_instrumental).toMatchObject({
      type: "boolean",
      default: false,
    });
    expect(catalog.properties.output_format.default).toBe("mp3_48000_192");
    expect(schema.shape.output_format.unwrap().options).toEqual(
      catalog.properties.output_format.enum
    );
    expect(schema.parse(RECORDED)).toEqual(RECORDED);

    await musicV2(RECORDED);
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe(
      "https://api.wavespeed.ai/api/v3/elevenlabs/music-v2"
    );
    expect(requests[0].init.method).toBe("POST");
    expect(JSON.parse(String(requests[0].init.body))).toEqual(RECORDED);
  });

  it("refuses the music_length_ms inputs the price endpoint refused", () => {
    expect(evidence.refused).toHaveLength(7);
    for (const item of evidence.refused) {
      expect(item.status, item.case).toBe(400);
      expect(
        schema.safeParse({
          prompt: "Calm piano",
          music_length_ms: item.music_length_ms,
        }).success,
        item.case
      ).toBe(false);
    }
  });

  it("accepts documented bounds and output formats, and rejects invalid payloads", () => {
    for (const music_length_ms of [3000, 3500, 60001, 600000])
      expect(
        schema.safeParse({ prompt: "Calm piano", music_length_ms }).success,
        String(music_length_ms)
      ).toBe(true);
    expect(
      schema.safeParse({ prompt: "a".repeat(4100), music_length_ms: 3000 })
        .success
    ).toBe(true);
    for (const output_format of catalog.properties.output_format.enum) {
      expect(
        schema.safeParse({
          prompt: "Calm piano",
          music_length_ms: 3000,
          force_instrumental: false,
          output_format,
        }).success,
        output_format
      ).toBe(true);
    }

    for (const [label, payload] of [
      ["empty body", {}],
      ["missing music_length_ms", { prompt: "Calm piano" }],
      ["missing prompt", { music_length_ms: 3000 }],
      ["empty prompt", { prompt: "", music_length_ms: 3000 }],
      [
        "prompt over 4100 chars",
        { prompt: "a".repeat(4101), music_length_ms: 3000 },
      ],
      [
        "music_length_ms below 3000",
        { prompt: "Calm piano", music_length_ms: 2999 },
      ],
      [
        "music_length_ms above 600000",
        { prompt: "Calm piano", music_length_ms: 600001 },
      ],
      [
        "non-boolean force_instrumental",
        {
          prompt: "Calm piano",
          music_length_ms: 3000,
          force_instrumental: "true",
        },
      ],
      [
        "off-list output_format",
        {
          prompt: "Calm piano",
          music_length_ms: 3000,
          output_format: "mp3_bogus",
        },
      ],
      [
        "v1 output_format",
        {
          prompt: "Calm piano",
          music_length_ms: 3000,
          output_format: "mp3_standard",
        },
      ],
    ] as const) {
      expect(schema.safeParse(payload).success, label).toBe(false);
    }
  });
});

describe("wavespeed elevenlabs/scribe-v3", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/elevenlabs-scribe-v3-2026-12-25.json",
      "utf8"
    )
  ) as {
    request_schema: {
      required: string[];
      properties: {
        audio: { type: string };
        language_code: {
          type: string;
          pattern: string;
          "x-suggestions": string[];
        };
        secondary_language_codes: {
          type: string;
          maxItems: number;
          items: { type: string };
        };
        numbers_format: { type: string; enum: string[] };
        diarize: { type: string; default: boolean };
        tag_audio_events: { type: string; default: boolean };
        keyterms: {
          type: string;
          default: string[];
          maxItems: number;
          items: {
            type: string;
            minLength: number;
            maxLength: number;
            pattern: string;
          };
        };
      };
      "x-order-properties": string[];
    };
    refused: {
      case: string;
      payload?: Record<string, unknown>;
      repeatItem?: string;
      count?: number;
      status: number;
    }[];
  };
  const catalog = evidence.request_schema;
  const schema = WaveSpeedElevenlabsScribeV3RequestSchema;
  const RECORDED = {
    audio:
      "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/dialog.mp3",
  };

  it("adds scribeV3 under api.v3.elevenlabs and matches the published schema", async () => {
    const { requests, fetch } = capture(() => jsonResponse(COMPLETED));
    const wavespeed = createWaveSpeed({ apiKey: "ws-key", fetch });

    expect(Object.keys(wavespeed.api.v3.elevenlabs)).toContain("scribeV3");
    const scribeV3 = wavespeed.api.v3.elevenlabs.scribeV3;
    expect(scribeV3.schema).toBe(schema);
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect(
      Object.entries(schema.shape)
        .filter(([, field]) => !field.safeParse(undefined).success)
        .map(([key]) => key)
    ).toEqual(catalog.required);
    expect(catalog.properties.audio.type).toBe("string");
    expect(catalog.properties.language_code.pattern).toBe("^[a-z]{2,3}$");
    expect(catalog.properties.secondary_language_codes.maxItems).toBe(100);
    expect(catalog.properties.numbers_format.enum).toEqual(["digits", "words"]);
    expect(catalog.properties.diarize.default).toBe(false);
    expect(catalog.properties.tag_audio_events.default).toBe(true);
    expect(catalog.properties.keyterms).toMatchObject({
      default: [],
      maxItems: 100,
      items: {
        minLength: 1,
        maxLength: 49,
      },
    });
    expect(schema.parse(RECORDED)).toEqual(RECORDED);

    await scribeV3(RECORDED);
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe(
      "https://api.wavespeed.ai/api/v3/elevenlabs/scribe-v3"
    );
    expect(requests[0].init.method).toBe("POST");
    expect(JSON.parse(String(requests[0].init.body))).toEqual(RECORDED);
  });

  it("refuses every keyterm and enum input WaveSpeed refused", () => {
    expect(evidence.refused.length).toBeGreaterThanOrEqual(9);
    for (const item of evidence.refused) {
      expect(item.status).toBe(400);
      const payload =
        item.payload ??
        ({
          audio: RECORDED.audio,
          keyterms: Array.from(
            { length: item.count! },
            (_, i) => `${item.repeatItem}${i}`
          ),
        } as Record<string, unknown>);
      expect(schema.safeParse(payload).success, item.case).toBe(false);
    }
  });

  it("accepts documented language suggestions, URL or base64 audio, optional fields, and bounds, and rejects invalid payloads", () => {
    for (const code of catalog.properties.language_code["x-suggestions"]) {
      expect(
        schema.safeParse({ ...RECORDED, language_code: code }).success,
        code
      ).toBe(true);
    }
    expect(
      schema.safeParse({ audio: "data:audio/mpeg;base64,SUQzAw==" }).success
    ).toBe(true);
    expect(schema.safeParse({ audio: "SUQzAw==" }).success).toBe(true);
    expect(
      schema.safeParse({
        ...RECORDED,
        language_code: "eng",
        secondary_language_codes: ["spa", "fra"],
        numbers_format: "digits",
        diarize: true,
        tag_audio_events: false,
        keyterms: ["a".repeat(49), "one two three four five", "Scribe-v3"],
      }).success
    ).toBe(true);
    expect(
      schema.safeParse({
        ...RECORDED,
        numbers_format: "words",
        keyterms: Array.from({ length: 100 }, (_, i) => `term${i}`),
        secondary_language_codes: Array.from({ length: 100 }, () => "en"),
      }).success
    ).toBe(true);

    for (const [label, payload] of [
      ["missing audio", {}],
      ["empty audio", { audio: "" }],
      ["language_code 1 char", { ...RECORDED, language_code: "e" }],
      ["language_code 4 chars", { ...RECORDED, language_code: "engl" }],
      ["language_code uppercase", { ...RECORDED, language_code: "EN" }],
      ["invalid numbers_format", { ...RECORDED, numbers_format: "roman" }],
      [
        "secondary_language_codes over 100",
        {
          ...RECORDED,
          secondary_language_codes: Array.from({ length: 101 }, () => "en"),
        },
      ],
      ["keyterm leading space", { ...RECORDED, keyterms: [" lead"] }],
      ["keyterm trailing space", { ...RECORDED, keyterms: ["trail "] }],
      ["diarize as string", { ...RECORDED, diarize: "true" }],
    ] as const) {
      expect(schema.safeParse(payload).success, label).toBe(false);
    }
  });
});

describe("wavespeed elevenlabs/eleven-v4", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/elevenlabs-eleven-v4-2026-12-25.json",
      "utf8"
    )
  ) as {
    request_schema: {
      required: string[];
      properties: {
        text: { type: string; minLength: number; maxLength: number };
        voice_id: {
          type: string;
          minLength: number;
          default: string;
          "x-suggestions": string[];
        };
        stability: {
          type: string;
          minimum: number;
          maximum: number;
          default: number;
        };
        similarity: {
          type: string;
          minimum: number;
          maximum: number;
          default: number;
        };
      };
      "x-order-properties": string[];
    };
    refused: {
      case: string;
      text?: string;
      repeat?: string;
      characters?: number;
      status: number;
    }[];
  };
  const catalog = evidence.request_schema;
  const schema = WaveSpeedElevenlabsElevenV4RequestSchema;
  const RECORDED = {
    text: "Hello.",
    voice_id: "Alicia",
  };

  it("adds elevenV4 to api.v3.elevenlabs and matches the published schema", async () => {
    const { requests, fetch } = capture(() => jsonResponse(COMPLETED));
    const wavespeed = createWaveSpeed({ apiKey: "ws-key", fetch });

    expect(Object.keys(wavespeed.api.v3.elevenlabs)).toContain("elevenV4");
    const elevenV4 = wavespeed.api.v3.elevenlabs.elevenV4;
    expect(elevenV4.schema).toBe(schema);
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect(
      Object.entries(schema.shape)
        .filter(([, field]) => !field.safeParse(undefined).success)
        .map(([key]) => key)
    ).toEqual(catalog.required);
    expect(catalog.properties.text.minLength).toBe(1);
    expect(catalog.properties.text.maxLength).toBe(10000);
    expect(catalog.properties.voice_id.default).toBe("Alicia");
    expect(catalog.properties.stability).toMatchObject({
      minimum: 0,
      maximum: 1,
      default: 0.5,
    });
    expect(catalog.properties.similarity).toMatchObject({
      minimum: 0,
      maximum: 1,
      default: 0.75,
    });
    expect(schema.parse(RECORDED)).toEqual(RECORDED);

    await elevenV4(RECORDED);
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe(
      "https://api.wavespeed.ai/api/v3/elevenlabs/eleven-v4"
    );
    expect(requests[0].init.method).toBe("POST");
    expect(JSON.parse(String(requests[0].init.body))).toEqual(RECORDED);
  });

  it("publishes the same request schema as Eleven v4 Turbo", () => {
    const turbo = JSON.parse(
      readFileSync(
        "tests/fixtures/wavespeed-evidence/elevenlabs-eleven-v4-turbo-2026-12-25.json",
        "utf8"
      )
    ) as { request_schema: unknown };
    expect(catalog).toEqual(turbo.request_schema);
    expect(schema).not.toBe(WaveSpeedElevenlabsElevenV4TurboRequestSchema);
    expect(Object.keys(schema.shape)).toEqual(
      Object.keys(WaveSpeedElevenlabsElevenV4TurboRequestSchema.shape)
    );
  });

  it("refuses the text inputs the price endpoint refused", () => {
    expect(evidence.refused).toEqual([
      expect.objectContaining({ case: "empty text", status: 400 }),
      expect.objectContaining({ case: "missing text", status: 400 }),
      expect.objectContaining({ case: "10001 ASCII characters", status: 400 }),
      expect.objectContaining({
        case: "10001 emoji code points",
        status: 400,
      }),
    ]);
    for (const item of evidence.refused) {
      const payload =
        item.text !== undefined
          ? { text: item.text, voice_id: "Alicia" }
          : item.repeat !== undefined && item.characters !== undefined
            ? {
                text: item.repeat.repeat(item.characters),
                voice_id: "Alicia",
              }
            : { voice_id: "Alicia" };
      expect(schema.safeParse(payload).success, item.case).toBe(false);
    }
  });

  it("accepts preset voices, custom ElevenLabs voice IDs, and bounds, and rejects invalid payloads", () => {
    for (const voice_id of [
      ...catalog.properties.voice_id["x-suggestions"],
      "JBFqnCBsd6RMkjVDRZzb",
    ]) {
      expect(
        schema.safeParse({ text: "Hello.", voice_id }).success,
        voice_id
      ).toBe(true);
    }
    for (const character of ["a", "😀"]) {
      for (const length of [5001, 10000]) {
        expect(
          schema.safeParse({
            text: character.repeat(length),
            voice_id: "Alicia",
            stability: 0,
            similarity: 1,
          }).success,
          `${length} ${character}`
        ).toBe(true);
      }
    }
    expect(
      schema.safeParse({
        text: "[whispering] Hello.",
        voice_id: "Alicia",
        stability: 1,
        similarity: 0,
      }).success
    ).toBe(true);

    for (const [label, payload] of [
      ["missing text", { voice_id: "Alicia" }],
      ["empty text", { text: "", voice_id: "Alicia" }],
      ["missing voice_id", { text: "Hello." }],
      ["empty voice_id", { text: "Hello.", voice_id: "" }],
      ["stability below 0", { ...RECORDED, stability: -0.01 }],
      ["stability above 1", { ...RECORDED, stability: 1.01 }],
      ["similarity below 0", { ...RECORDED, similarity: -0.01 }],
      ["similarity above 1", { ...RECORDED, similarity: 1.01 }],
      ["stability as string", { ...RECORDED, stability: "0.5" }],
    ] as const) {
      expect(schema.safeParse(payload).success, label).toBe(false);
    }
  });
});

describe("wavespeed elevenlabs/eleven-v4-turbo", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/elevenlabs-eleven-v4-turbo-2026-12-25.json",
      "utf8"
    )
  ) as {
    request_schema: {
      required: string[];
      properties: {
        text: { type: string; minLength: number; maxLength: number };
        voice_id: {
          type: string;
          minLength: number;
          default: string;
          "x-suggestions": string[];
        };
        stability: {
          type: string;
          minimum: number;
          maximum: number;
          default: number;
        };
        similarity: {
          type: string;
          minimum: number;
          maximum: number;
          default: number;
        };
      };
      "x-order-properties": string[];
    };
    refused: {
      case: string;
      text?: string;
      repeat?: string;
      characters?: number;
      status: number;
    }[];
  };
  const catalog = evidence.request_schema;
  const schema = WaveSpeedElevenlabsElevenV4TurboRequestSchema;
  const RECORDED = {
    text: "Hello.",
    voice_id: "Alicia",
  };

  it("declares api.v3.elevenlabs with elevenV4Turbo and matches the published schema", async () => {
    const { requests, fetch } = capture(() => jsonResponse(COMPLETED));
    const wavespeed = createWaveSpeed({ apiKey: "ws-key", fetch });

    expect(Object.keys(wavespeed.api.v3.elevenlabs)).toContain("elevenV4Turbo");
    const elevenV4Turbo = wavespeed.api.v3.elevenlabs.elevenV4Turbo;
    expect(elevenV4Turbo.schema).toBe(schema);
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect(
      Object.entries(schema.shape)
        .filter(([, field]) => !field.safeParse(undefined).success)
        .map(([key]) => key)
    ).toEqual(catalog.required);
    expect(catalog.properties.text.minLength).toBe(1);
    expect(catalog.properties.text.maxLength).toBe(10000);
    expect(catalog.properties.voice_id.default).toBe("Alicia");
    expect(catalog.properties.stability).toMatchObject({
      minimum: 0,
      maximum: 1,
      default: 0.5,
    });
    expect(catalog.properties.similarity).toMatchObject({
      minimum: 0,
      maximum: 1,
      default: 0.75,
    });
    expect(schema.parse(RECORDED)).toEqual(RECORDED);

    await elevenV4Turbo(RECORDED);
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe(
      "https://api.wavespeed.ai/api/v3/elevenlabs/eleven-v4-turbo"
    );
    expect(requests[0].init.method).toBe("POST");
    expect(JSON.parse(String(requests[0].init.body))).toEqual(RECORDED);
  });

  it("refuses the text inputs the price endpoint refused", () => {
    expect(evidence.refused).toEqual([
      expect.objectContaining({ case: "empty text", status: 400 }),
      expect.objectContaining({ case: "missing text", status: 400 }),
      expect.objectContaining({ case: "10001 ASCII characters", status: 400 }),
      expect.objectContaining({
        case: "10001 emoji code points",
        status: 400,
      }),
    ]);
    for (const item of evidence.refused) {
      const payload =
        item.text !== undefined
          ? { text: item.text, voice_id: "Alicia" }
          : item.repeat !== undefined && item.characters !== undefined
            ? {
                text: item.repeat.repeat(item.characters),
                voice_id: "Alicia",
              }
            : { voice_id: "Alicia" };
      expect(schema.safeParse(payload).success, item.case).toBe(false);
    }
  });

  it("accepts preset voices, custom ElevenLabs voice IDs, and bounds, and rejects invalid payloads", () => {
    for (const voice_id of [
      ...catalog.properties.voice_id["x-suggestions"],
      "JBFqnCBsd6RMkjVDRZzb",
    ]) {
      expect(
        schema.safeParse({ text: "Hello.", voice_id }).success,
        voice_id
      ).toBe(true);
    }
    for (const character of ["a", "😀"]) {
      for (const length of [5001, 10000]) {
        expect(
          schema.safeParse({
            text: character.repeat(length),
            voice_id: "Alicia",
            stability: 0,
            similarity: 1,
          }).success,
          `${length} ${character}`
        ).toBe(true);
      }
    }
    expect(
      schema.safeParse({
        text: "[whispering] Hello.",
        voice_id: "Alicia",
        stability: 1,
        similarity: 0,
      }).success
    ).toBe(true);

    for (const [label, payload] of [
      ["missing text", { voice_id: "Alicia" }],
      ["empty text", { text: "", voice_id: "Alicia" }],
      ["missing voice_id", { text: "Hello." }],
      ["empty voice_id", { text: "Hello.", voice_id: "" }],
      ["stability below 0", { ...RECORDED, stability: -0.01 }],
      ["stability above 1", { ...RECORDED, stability: 1.01 }],
      ["similarity below 0", { ...RECORDED, similarity: -0.01 }],
      ["similarity above 1", { ...RECORDED, similarity: 1.01 }],
      ["stability as string", { ...RECORDED, stability: "0.5" }],
    ] as const) {
      expect(schema.safeParse(payload).success, label).toBe(false);
    }
  });
});

describe("wavespeed heygen/voice", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/heygen-voice-2026-12-12.json",
      "utf8"
    )
  ) as {
    request_schema: {
      required: string[];
      "x-order-properties": string[];
      properties: {
        text: { minLength: number; maxLength: number };
        voice: { default: string; enum: string[] };
        reference_audio: { pattern: string; minLength: number };
        language: { enum: string[] };
        expressiveness_boost: {
          minimum: number;
          maximum: number;
          default: number;
        };
      };
    };
    refused: {
      case: string;
      text?: string;
      repeat?: string;
      characters?: number;
      status: number;
    }[];
  };
  const catalog = evidence.request_schema;
  const schema = WaveSpeedHeygenVoiceRequestSchema;
  const RECORDED = {
    text: "Hello.",
  };

  it("declares api.v3.heygen.voice as a callable namespace matching the published schema", async () => {
    const { requests, fetch } = capture(() => jsonResponse(COMPLETED));
    const wavespeed = createWaveSpeed({ apiKey: "ws-key", fetch });

    expect(Object.keys(wavespeed.api.v3.heygen)).toEqual(
      expect.arrayContaining(["video1p0", "voice"])
    );
    const voice = wavespeed.api.v3.heygen.voice;
    expect(typeof voice).toBe("function");
    expect(voice.schema).toBe(schema);
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect(
      Object.entries(schema.shape)
        .filter(([, field]) => !field.safeParse(undefined).success)
        .map(([key]) => key)
    ).toEqual(catalog.required);
    expect(catalog.properties.text).toMatchObject({
      minLength: 1,
      maxLength: 5000,
    });
    expect(catalog.properties.voice.default).toBe("Jonah");
    expect(catalog.properties.voice.enum).toHaveLength(24);
    expect(catalog.properties.reference_audio).toMatchObject({
      minLength: 1,
      pattern: "^https?://",
    });
    expect(catalog.properties.language.enum).toHaveLength(39);
    expect(catalog.properties.expressiveness_boost).toMatchObject({
      minimum: 0,
      maximum: 1,
      default: 1,
    });
    expect(schema.parse(RECORDED)).toEqual(RECORDED);

    await voice(RECORDED);
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe(
      "https://api.wavespeed.ai/api/v3/heygen/voice"
    );
    expect(requests[0].init.method).toBe("POST");
    expect(JSON.parse(String(requests[0].init.body))).toEqual(RECORDED);
  });

  it("refuses the text inputs the price endpoint refused", () => {
    expect(evidence.refused).toEqual([
      expect.objectContaining({ case: "empty text", status: 400 }),
      expect.objectContaining({ case: "5001 ASCII characters", status: 400 }),
      expect.objectContaining({
        case: "5001 emoji code points",
        status: 400,
      }),
    ]);
    for (const item of evidence.refused) {
      const payload =
        item.text !== undefined
          ? { text: item.text }
          : { text: item.repeat!.repeat(item.characters!) };
      expect(schema.safeParse(payload).success, item.case).toBe(false);
    }
  });

  it("accepts all documented voices, languages, reference_audio, and bounds, and rejects invalid payloads", () => {
    for (const voice of catalog.properties.voice.enum) {
      expect(schema.safeParse({ text: "Hello.", voice }).success, voice).toBe(
        true
      );
    }
    for (const language of catalog.properties.language.enum) {
      expect(
        schema.safeParse({ text: "Hello.", language }).success,
        language
      ).toBe(true);
    }
    expect(
      schema.safeParse({
        text: "a".repeat(5000),
        voice: "Nadine",
        reference_audio: "https://example.com/speaker.wav",
        language: "en",
        expressiveness_boost: 0,
      }).success
    ).toBe(true);
    expect(
      schema.safeParse({
        text: "Hello.",
        reference_audio: "http://example.com/speaker.mp3",
        expressiveness_boost: 1,
      }).success
    ).toBe(true);

    for (const [label, payload] of [
      ["missing text", {}],
      ["empty text", { text: "" }],
      ["text over 5000 chars", { text: "a".repeat(5001) }],
      ["unknown voice", { ...RECORDED, voice: "UnknownVoice" }],
      ["unknown language", { ...RECORDED, language: "xx" }],
      ["empty reference_audio", { ...RECORDED, reference_audio: "" }],
      [
        "non-http reference_audio",
        { ...RECORDED, reference_audio: "ftp://example.com/speaker.wav" },
      ],
      [
        "expressiveness_boost below 0",
        { ...RECORDED, expressiveness_boost: -0.01 },
      ],
      [
        "expressiveness_boost above 1",
        { ...RECORDED, expressiveness_boost: 1.01 },
      ],
      [
        "expressiveness_boost as string",
        { ...RECORDED, expressiveness_boost: "1" },
      ],
    ] as const) {
      expect(schema.safeParse(payload).success, label).toBe(false);
    }
  });
});

describe("wavespeed mureka-ai/mureka-v9.5/generate-bgm", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/mureka-ai-mureka-v9-5-generate-bgm-2026-12-29.json",
      "utf8"
    )
  ) as {
    request_schema: {
      additionalProperties: boolean;
      required: string[];
      "x-order-properties": string[];
      properties: {
        prompt: { type: string; minLength: number; description: string };
        duration: {
          type: string;
          minimum: number;
          maximum: number;
          description: string;
        };
        output_format: { type: string; default: string; enum: string[] };
      };
    };
    unvalidated: { case: string; status: number; price: number }[];
  };
  const catalog = evidence.request_schema;
  const schema = WaveSpeedMurekaAiMurekaV9p5GenerateBgmRequestSchema;
  const RECORDED = { prompt: "Calm piano" };

  it("declares api.v3.murekaAi.murekaV9p5.generateBgm matching the published schema", async () => {
    const { requests, fetch } = capture(() => jsonResponse(COMPLETED));
    const wavespeed = createWaveSpeed({ apiKey: "ws-key", fetch });

    expect(Object.keys(wavespeed.api.v3.murekaAi)).toEqual(
      expect.arrayContaining(["murekaV9p5"])
    );
    expect(Object.keys(wavespeed.api.v3.murekaAi.murekaV9p5)).toEqual(
      expect.arrayContaining(["generateBgm"])
    );
    const generateBgm = wavespeed.api.v3.murekaAi.murekaV9p5.generateBgm;
    expect(typeof generateBgm).toBe("function");
    expect(generateBgm.schema).toBe(schema);
    expect(catalog.additionalProperties).toBe(false);
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect(
      Object.entries(schema.shape)
        .filter(([, field]) => !field.safeParse(undefined).success)
        .map(([key]) => key)
    ).toEqual(catalog.required);
    expect(catalog.properties.prompt).toMatchObject({
      type: "string",
      minLength: 1,
    });
    // The catalog has no maxLength; the description names Mureka's limit.
    expect(catalog.properties.prompt).not.toHaveProperty("maxLength");
    expect(catalog.properties.prompt.description).toContain(
      "up to 1024 characters"
    );
    expect(catalog.properties.duration).toMatchObject({
      type: "integer",
      minimum: 120,
      maximum: 300,
    });
    expect(catalog.properties.output_format).toMatchObject({
      type: "string",
      default: "mp3",
      enum: ["mp3", "wav", "flac"],
    });
    expect(schema.shape.output_format.unwrap().options).toEqual(
      catalog.properties.output_format.enum
    );
    expect(schema.parse(RECORDED)).toEqual(RECORDED);

    await generateBgm(RECORDED);
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe(
      "https://api.wavespeed.ai/api/v3/mureka-ai/mureka-v9.5/generate-bgm"
    );
    expect(requests[0].init.method).toBe("POST");
    expect(JSON.parse(String(requests[0].init.body))).toEqual(RECORDED);
  });

  it("pins the quote's unvalidated inputs, which the schema still refuses", () => {
    expect(evidence.unvalidated).toEqual([
      { case: "1025 characters", status: 200, price: 0.225 },
      { case: "off-list output_format ogg", status: 200, price: 0.225 },
      { case: "empty prompt", status: 200, price: 0.225 },
      { case: "missing prompt", status: 200, price: 0.225 },
      { case: "duration 119 (below min)", status: 200, price: 0.225 },
      { case: "duration 301 (above max)", status: 200, price: 0.225 },
      { case: "duration 120.5 (non-integer)", status: 200, price: 0.225 },
    ]);
    for (const [label, payload] of [
      ["1025-character prompt", { prompt: "a".repeat(1025) }],
      ["off-list output_format", { ...RECORDED, output_format: "ogg" }],
      ["empty prompt", { prompt: "" }],
      ["missing prompt", {}],
      ["duration below 120", { ...RECORDED, duration: 119 }],
      ["duration above 300", { ...RECORDED, duration: 301 }],
      ["non-integer duration", { ...RECORDED, duration: 120.5 }],
      ["string duration", { ...RECORDED, duration: "180" }],
    ] as const) {
      expect(schema.safeParse(payload).success, label).toBe(false);
    }
  });

  it("accepts every output format, duration 120-300 s, and a 1,024-character prompt", () => {
    for (const output_format of catalog.properties.output_format.enum) {
      expect(
        schema.safeParse({ ...RECORDED, output_format }).success,
        output_format
      ).toBe(true);
    }
    for (const duration of [120, 240, 300]) {
      expect(
        schema.safeParse({ ...RECORDED, duration }).success,
        String(duration)
      ).toBe(true);
    }
    expect(schema.safeParse({ prompt: "a".repeat(1024) }).success).toBe(true);
    expect(schema.safeParse({ prompt: "a" }).success).toBe(true);
    expect(schema.safeParse({ prompt: 42 }).success).toBe(false);
  });
});

describe("wavespeed heygen/voice/turbo", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/heygen-voice-turbo-2026-12-12.json",
      "utf8"
    )
  ) as {
    request_schema: {
      required: string[];
      "x-order-properties": string[];
      properties: {
        text: { minLength: number; maxLength: number };
        voice: { default: string; enum: string[] };
        reference_audio: { pattern: string; minLength: number };
        language: { enum: string[] };
        expressiveness_boost: {
          minimum: number;
          maximum: number;
          default: number;
        };
      };
    };
    refused: {
      case: string;
      text?: string;
      repeat?: string;
      characters?: number;
      status: number;
    }[];
  };
  const catalog = evidence.request_schema;
  const schema = WaveSpeedHeygenVoiceTurboRequestSchema;
  const RECORDED = {
    text: "Hello.",
  };

  it("attaches api.v3.heygen.voice.turbo as a leaf of the voice namespace", async () => {
    const { requests, fetch } = capture(() => jsonResponse(COMPLETED));
    const wavespeed = createWaveSpeed({ apiKey: "ws-key", fetch });

    const voice = wavespeed.api.v3.heygen.voice;
    expect(typeof voice).toBe("function");
    expect(voice.schema).toBe(WaveSpeedHeygenVoiceRequestSchema);
    const turbo = voice.turbo;
    expect(typeof turbo).toBe("function");
    expect(turbo.schema).toBe(schema);
    expect(schema.parse(RECORDED)).toEqual(RECORDED);

    await turbo(RECORDED);
    await voice(RECORDED);
    expect(requests).toHaveLength(2);
    expect(requests[0].url).toBe(
      "https://api.wavespeed.ai/api/v3/heygen/voice/turbo"
    );
    expect(requests[0].init.method).toBe("POST");
    expect(JSON.parse(String(requests[0].init.body))).toEqual(RECORDED);
    expect(requests[1].url).toBe(
      "https://api.wavespeed.ai/api/v3/heygen/voice"
    );
  });

  it("matches the published schema, which is identical to heygen/voice", () => {
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect(
      Object.entries(schema.shape)
        .filter(([, field]) => !field.safeParse(undefined).success)
        .map(([key]) => key)
    ).toEqual(catalog.required);
    expect(catalog.properties.text).toMatchObject({
      minLength: 1,
      maxLength: 5000,
    });
    expect(catalog.properties.voice.default).toBe("Jonah");
    expect(catalog.properties.voice.enum).toHaveLength(24);
    expect(catalog.properties.reference_audio).toMatchObject({
      minLength: 1,
      pattern: "^https?://",
    });
    expect(catalog.properties.language.enum).toHaveLength(39);
    expect(catalog.properties.expressiveness_boost).toMatchObject({
      minimum: 0,
      maximum: 1,
      default: 1,
    });

    const voice = JSON.parse(
      readFileSync(
        "tests/fixtures/wavespeed-evidence/heygen-voice-2026-12-12.json",
        "utf8"
      )
    ) as { request_schema: unknown };
    expect(catalog).toEqual(voice.request_schema);
    expect(schema).not.toBe(WaveSpeedHeygenVoiceRequestSchema);
    expect(Object.keys(schema.shape)).toEqual(
      Object.keys(WaveSpeedHeygenVoiceRequestSchema.shape)
    );
  });

  it("refuses the text inputs the price endpoint refused", () => {
    expect(evidence.refused).toEqual([
      expect.objectContaining({ case: "empty text", status: 400 }),
      expect.objectContaining({ case: "5001 ASCII characters", status: 400 }),
      expect.objectContaining({
        case: "5001 emoji code points",
        status: 400,
      }),
    ]);
    for (const item of evidence.refused) {
      const payload =
        item.text !== undefined
          ? { text: item.text }
          : { text: item.repeat!.repeat(item.characters!) };
      expect(schema.safeParse(payload).success, item.case).toBe(false);
    }
  });

  it("accepts all documented voices, languages, reference_audio, and bounds, and rejects invalid payloads", () => {
    for (const voice of catalog.properties.voice.enum) {
      expect(schema.safeParse({ text: "Hello.", voice }).success, voice).toBe(
        true
      );
    }
    for (const language of catalog.properties.language.enum) {
      expect(
        schema.safeParse({ text: "Hello.", language }).success,
        language
      ).toBe(true);
    }
    expect(
      schema.safeParse({
        text: "a".repeat(5000),
        voice: "Nadine",
        reference_audio: "https://example.com/speaker.wav",
        language: "en",
        expressiveness_boost: 0,
      }).success
    ).toBe(true);

    for (const [label, payload] of [
      ["missing text", {}],
      ["empty text", { text: "" }],
      ["text over 5000 chars", { text: "a".repeat(5001) }],
      ["unknown voice", { ...RECORDED, voice: "UnknownVoice" }],
      ["unknown language", { ...RECORDED, language: "xx" }],
      ["empty reference_audio", { ...RECORDED, reference_audio: "" }],
      [
        "non-http reference_audio",
        { ...RECORDED, reference_audio: "ftp://example.com/speaker.wav" },
      ],
      [
        "expressiveness_boost below 0",
        { ...RECORDED, expressiveness_boost: -0.01 },
      ],
      [
        "expressiveness_boost above 1",
        { ...RECORDED, expressiveness_boost: 1.01 },
      ],
    ] as const) {
      expect(schema.safeParse(payload).success, label).toBe(false);
    }
  });
});

describe("wavespeed mureka-ai/mureka-v9.5/generate-song", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/mureka-ai-mureka-v9-5-generate-song-2026-12-29.json",
      "utf8"
    )
  ) as {
    request_schema: {
      additionalProperties: boolean;
      required: string[];
      "x-order-properties": string[];
      properties: {
        lyrics: { type: string; minLength: number; description: string };
        prompt: { type: string; description: string };
        duration: {
          type: string;
          minimum: number;
          maximum: number;
          description: string;
        };
        gender: { type: string; enum: string[] };
        output_format: { type: string; default: string; enum: string[] };
        reference_id: { type: string };
        vocal_id: { type: string };
        melody_id: { type: string };
      };
    };
    unvalidated: { case: string; status: number; price: number }[];
  };
  const catalog = evidence.request_schema;
  const schema = WaveSpeedMurekaAiMurekaV9p5GenerateSongRequestSchema;
  const RECORDED = { lyrics: "La la la" };

  it("attaches api.v3.murekaAi.murekaV9p5.generateSong matching the published schema", async () => {
    const { requests, fetch } = capture(() => jsonResponse(COMPLETED));
    const wavespeed = createWaveSpeed({ apiKey: "ws-key", fetch });

    expect(Object.keys(wavespeed.api.v3.murekaAi.murekaV9p5)).toEqual(
      expect.arrayContaining(["generateBgm", "generateSong"])
    );
    const generateSong = wavespeed.api.v3.murekaAi.murekaV9p5.generateSong;
    expect(typeof generateSong).toBe("function");
    expect(generateSong.schema).toBe(schema);
    expect(catalog.additionalProperties).toBe(false);
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect(
      Object.entries(schema.shape)
        .filter(([, field]) => !field.safeParse(undefined).success)
        .map(([key]) => key)
    ).toEqual(catalog.required);
    expect(catalog.properties.lyrics).toMatchObject({
      type: "string",
      minLength: 1,
    });
    // The catalog sets no maxLength; descriptions name Mureka's limits.
    expect(catalog.properties.lyrics).not.toHaveProperty("maxLength");
    expect(catalog.properties.lyrics.description).toContain(
      "up to 5000 characters"
    );
    expect(catalog.properties.prompt).toMatchObject({ type: "string" });
    expect(catalog.properties.prompt).not.toHaveProperty("minLength");
    expect(catalog.properties.prompt).not.toHaveProperty("maxLength");
    expect(catalog.properties.prompt.description).toContain(
      "up to 1024 characters"
    );
    expect(catalog.properties.duration).toMatchObject({
      type: "integer",
      minimum: 120,
      maximum: 300,
    });
    // Exclusivity with reference_id/vocal_id/melody_id stays in the field
    // description (not a refinement) so .pick()/.omit()/.partial() keep
    // working on the exported schema.
    expect(schema.shape.duration.description).toContain(
      "reference_id, vocal_id, or melody_id"
    );
    expect(() => schema.pick({ lyrics: true, duration: true })).not.toThrow();
    expect(() => schema.omit({ melody_id: true })).not.toThrow();
    expect(() => schema.partial()).not.toThrow();
    expect(catalog.properties.gender).toMatchObject({
      type: "string",
      enum: ["female", "male"],
    });
    expect(schema.shape.gender.unwrap().options).toEqual(
      catalog.properties.gender.enum
    );
    expect(catalog.properties.output_format).toMatchObject({
      type: "string",
      default: "mp3",
      enum: ["mp3", "wav", "flac"],
    });
    expect(schema.shape.output_format.unwrap().options).toEqual(
      catalog.properties.output_format.enum
    );
    expect(schema.parse(RECORDED)).toEqual(RECORDED);

    await generateSong(RECORDED);
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe(
      "https://api.wavespeed.ai/api/v3/mureka-ai/mureka-v9.5/generate-song"
    );
    expect(requests[0].init.method).toBe("POST");
    expect(JSON.parse(String(requests[0].init.body))).toEqual(RECORDED);
  });

  it("pins the quote's unvalidated inputs, which the schema still refuses", () => {
    expect(evidence.unvalidated).toEqual([
      { case: "5001-character lyrics", status: 200, price: 0.225 },
      { case: "1025-character prompt", status: 200, price: 0.225 },
      { case: "off-list gender neutral", status: 200, price: 0.225 },
      { case: "off-list output_format ogg", status: 200, price: 0.225 },
      { case: "empty lyrics", status: 200, price: 0.225 },
      { case: "missing lyrics", status: 200, price: 0.225 },
      { case: "duration 119 (below min)", status: 200, price: 0.225 },
      { case: "duration 301 (above max)", status: 200, price: 0.225 },
      { case: "duration 120.5 (non-integer)", status: 200, price: 0.225 },
    ]);
    for (const [label, payload] of [
      ["5001-character lyrics", { lyrics: "a".repeat(5001) }],
      ["1025-character prompt", { ...RECORDED, prompt: "a".repeat(1025) }],
      ["off-list gender", { ...RECORDED, gender: "neutral" }],
      ["off-list output_format", { ...RECORDED, output_format: "ogg" }],
      ["empty lyrics", { lyrics: "" }],
      ["missing lyrics", {}],
      ["duration below 120", { ...RECORDED, duration: 119 }],
      ["duration above 300", { ...RECORDED, duration: 301 }],
      ["non-integer duration", { ...RECORDED, duration: 120.5 }],
      ["string duration", { ...RECORDED, duration: "180" }],
    ] as const) {
      expect(schema.safeParse(payload).success, label).toBe(false);
    }
  });

  it("accepts every enum value, duration 120-300 s, optional IDs, and boundary lengths", () => {
    for (const gender of catalog.properties.gender.enum) {
      expect(schema.safeParse({ ...RECORDED, gender }).success, gender).toBe(
        true
      );
    }
    for (const output_format of catalog.properties.output_format.enum) {
      expect(
        schema.safeParse({ ...RECORDED, output_format }).success,
        output_format
      ).toBe(true);
    }
    for (const duration of [120, 240, 300]) {
      expect(
        schema.safeParse({ ...RECORDED, duration }).success,
        String(duration)
      ).toBe(true);
    }
    expect(
      schema.safeParse({
        lyrics: "a".repeat(5000),
        prompt: "a".repeat(1024),
        gender: "female",
        output_format: "flac",
        reference_id: "ref_123",
        vocal_id: "voc_123",
        melody_id: "mel_123",
      }).success
    ).toBe(true);
    expect(schema.safeParse({ lyrics: "a" }).success).toBe(true);
    expect(schema.safeParse({ lyrics: 42 }).success).toBe(false);
  });
});

describe("wavespeed mureka-ai/mureka-v9.5/prompt-to-song", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/mureka-ai-mureka-v9-5-prompt-to-song-2026-12-29.json",
      "utf8"
    )
  ) as {
    request_schema: {
      additionalProperties: boolean;
      required?: string[];
      "x-order-properties": string[];
      properties: {
        prompt: { type: string; description: string };
        styles: {
          type: string;
          maxItems: number;
          items: { type: string; enum: string[] };
        };
        duration: {
          type: string;
          minimum: number;
          maximum: number;
          description: string;
        };
        output_format: { type: string; default: string; enum: string[] };
        reference_id: { type: string };
        vocal_id: { type: string };
      };
    };
    unvalidated: { case: string; status: number; price: number }[];
  };
  const catalog = evidence.request_schema;
  const schema = WaveSpeedMurekaAiMurekaV9p5PromptToSongRequestSchema;
  const RECORDED = { prompt: "Calm pop song" };

  it("attaches api.v3.murekaAi.murekaV9p5.promptToSong matching the published schema", async () => {
    const { requests, fetch } = capture(() => jsonResponse(COMPLETED));
    const wavespeed = createWaveSpeed({ apiKey: "ws-key", fetch });

    expect(Object.keys(wavespeed.api.v3.murekaAi.murekaV9p5)).toEqual(
      expect.arrayContaining(["generateBgm", "generateSong", "promptToSong"])
    );
    const promptToSong = wavespeed.api.v3.murekaAi.murekaV9p5.promptToSong;
    expect(typeof promptToSong).toBe("function");
    expect(promptToSong.schema).toBe(schema);
    expect(catalog.additionalProperties).toBe(false);
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    // The catalog requires no field; its required example is `{}`.
    expect(catalog).not.toHaveProperty("required");
    expect(
      Object.entries(schema.shape)
        .filter(([, field]) => !field.safeParse(undefined).success)
        .map(([key]) => key)
    ).toEqual([]);
    expect(catalog.properties.prompt).toMatchObject({ type: "string" });
    // The catalog sets no length bounds; the description names the limit.
    expect(catalog.properties.prompt).not.toHaveProperty("minLength");
    expect(catalog.properties.prompt).not.toHaveProperty("maxLength");
    expect(catalog.properties.prompt.description).toContain(
      "up to 2000 characters"
    );
    expect(catalog.properties.styles).toMatchObject({
      type: "array",
      maxItems: 13,
      items: { type: "string" },
    });
    expect(schema.shape.styles.unwrap().element.options).toEqual(
      catalog.properties.styles.items.enum
    );
    expect(catalog.properties.styles.items.enum).toHaveLength(13);
    expect(catalog.properties.duration).toMatchObject({
      type: "integer",
      minimum: 120,
      maximum: 300,
    });
    // Exclusivity with reference_id/vocal_id stays in the field description
    // (not a refinement) so .pick()/.omit()/.partial() keep working on the
    // exported schema.
    expect(schema.shape.duration.description).toContain(
      "reference_id or vocal_id"
    );
    expect(() => schema.pick({ prompt: true, duration: true })).not.toThrow();
    expect(() => schema.omit({ vocal_id: true })).not.toThrow();
    expect(() => schema.partial()).not.toThrow();
    expect(catalog.properties.output_format).toMatchObject({
      type: "string",
      default: "mp3",
      enum: ["mp3", "wav", "flac"],
    });
    expect(schema.shape.output_format.unwrap().options).toEqual(
      catalog.properties.output_format.enum
    );
    expect(catalog.properties.reference_id).toMatchObject({ type: "string" });
    expect(catalog.properties.vocal_id).toMatchObject({ type: "string" });
    expect(schema.parse(RECORDED)).toEqual(RECORDED);

    await promptToSong(RECORDED);
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe(
      "https://api.wavespeed.ai/api/v3/mureka-ai/mureka-v9.5/prompt-to-song"
    );
    expect(requests[0].init.method).toBe("POST");
    expect(JSON.parse(String(requests[0].init.body))).toEqual(RECORDED);
  });

  it("pins the quote's unvalidated inputs, which the schema still refuses", () => {
    expect(evidence.unvalidated).toEqual([
      { case: "2001-character prompt", status: 200, price: 0.75 },
      { case: "off-list style metal", status: 200, price: 0.75 },
      { case: "14 styles", status: 200, price: 0.75 },
      { case: "off-list output_format ogg", status: 200, price: 0.75 },
      { case: "styles as a string", status: 200, price: 0.75 },
      { case: "unknown field lyrics", status: 200, price: 0.75 },
      { case: "duration 119 (below min)", status: 200, price: 0.75 },
      { case: "duration 301 (above max)", status: 200, price: 0.75 },
      { case: "duration 120.5 (non-integer)", status: 200, price: 0.75 },
    ]);
    const styles = catalog.properties.styles.items.enum;
    for (const [label, payload] of [
      ["2001-character prompt", { prompt: "a".repeat(2001) }],
      ["off-list style", { ...RECORDED, styles: ["metal"] }],
      ["14 styles", { ...RECORDED, styles: [...styles, "pop"] }],
      ["off-list output_format", { ...RECORDED, output_format: "ogg" }],
      ["styles as a string", { ...RECORDED, styles: "pop" }],
      ["duration below 120", { ...RECORDED, duration: 119 }],
      ["duration above 300", { ...RECORDED, duration: 301 }],
      ["non-integer duration", { ...RECORDED, duration: 120.5 }],
      ["string duration", { ...RECORDED, duration: "180" }],
    ] as const) {
      expect(schema.safeParse(payload).success, label).toBe(false);
    }
    // An unknown field is stripped, not sent: lyrics belong to generateSong.
    expect(schema.parse({ ...RECORDED, lyrics: "La la la" })).toEqual(RECORDED);
  });

  it("accepts an empty body, every enum value, duration 120-300 s, optional IDs, and boundary lengths", () => {
    expect(schema.safeParse({}).success).toBe(true);
    for (const style of catalog.properties.styles.items.enum) {
      expect(
        schema.safeParse({ ...RECORDED, styles: [style] }).success,
        style
      ).toBe(true);
    }
    for (const output_format of catalog.properties.output_format.enum) {
      expect(
        schema.safeParse({ ...RECORDED, output_format }).success,
        output_format
      ).toBe(true);
    }
    for (const duration of [120, 240, 300]) {
      expect(
        schema.safeParse({ ...RECORDED, duration }).success,
        String(duration)
      ).toBe(true);
    }
    expect(
      schema.safeParse({
        prompt: "a".repeat(2000),
        styles: catalog.properties.styles.items.enum,
        output_format: "flac",
        reference_id: "ref_123",
        vocal_id: "voc_123",
      }).success
    ).toBe(true);
    expect(schema.safeParse({ styles: [] }).success).toBe(true);
    expect(schema.safeParse({ prompt: 42 }).success).toBe(false);
  });
});

// The Mureka V9.6 fixtures store a long run of one character as that character
// plus its length in `repeat`.
const quotedBody = ({
  inputs,
  repeat = {},
}: {
  inputs: Record<string, unknown>;
  repeat?: Record<string, number | undefined>;
}) => {
  const full = { ...inputs };
  for (const [key, count] of Object.entries(repeat))
    full[key] = String(inputs[key]).repeat(count ?? 1);
  return full;
};

describe("wavespeed mureka-ai/mureka-v9.6/generate-bgm", () => {
  const schema = WaveSpeedMurekaAiMurekaV9p6GenerateBgmRequestSchema;
  const catalog = murekaV9p6Bgm.request_schema;
  const prompt = "Calm piano";

  it("submits a prompt alone without injecting the optional fields", async () => {
    const { requests, fetch } = capture(() => jsonResponse(COMPLETED));
    const { murekaAi } = createWaveSpeed({ apiKey: "ws-key", fetch }).api.v3;
    const { generateBgm } = murekaAi.murekaV9p6;
    expect(generateBgm.schema).toBe(schema);

    await generateBgm(schema.parse({ prompt }));
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe(
      "https://api.wavespeed.ai/api/v3/mureka-ai/mureka-v9.6/generate-bgm"
    );
    expect(requests[0].init.method).toBe("POST");
    expect(JSON.parse(String(requests[0].init.body))).toEqual({ prompt });
  });

  it("matches the catalog fields, formats and duration range", () => {
    const { properties } = catalog;
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect(z.toJSONSchema(schema)).toMatchObject({
      required: catalog.required,
      additionalProperties: catalog.additionalProperties,
      properties: {
        // The catalog sets no maxLength; the description names Mureka's limit.
        prompt: { minLength: properties.prompt.minLength, maxLength: 1024 },
        duration: {
          type: "integer",
          minimum: properties.duration.minimum,
          maximum: properties.duration.maximum,
        },
        output_format: { enum: properties.output_format.enum },
      },
    });
    expect(properties.prompt).not.toHaveProperty("maxLength");
    expect(properties.prompt.description).toContain("up to 1024 characters");
  });

  it.each(murekaV9p6Bgm.quotes)("accepts the quoted body: $case", (row) => {
    expect(schema.parse(quotedBody(row))).toEqual(quotedBody(row));
  });

  // The free quote priced every one of these; the schema still refuses them.
  it.each(murekaV9p6Bgm.unvalidated)("refuses $case", (row) => {
    expect(row).toMatchObject({ status: 200, price: 0.225 });
    expect(schema.safeParse(quotedBody(row)).success).toBe(false);
  });
});

describe("wavespeed mureka-ai/mureka-v9.6/generate-song", () => {
  const schema = WaveSpeedMurekaAiMurekaV9p6GenerateSongRequestSchema;
  const catalog = murekaV9p6Song.request_schema;
  const lyrics = "La la la";

  it("submits lyrics alone without injecting the optional fields", async () => {
    const { requests, fetch } = capture(() => jsonResponse(COMPLETED));
    const { murekaAi } = createWaveSpeed({ apiKey: "ws-key", fetch }).api.v3;
    const { generateSong } = murekaAi.murekaV9p6;
    expect(generateSong.schema).toBe(schema);

    await generateSong(schema.parse({ lyrics }));
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe(
      "https://api.wavespeed.ai/api/v3/mureka-ai/mureka-v9.6/generate-song"
    );
    expect(requests[0].init.method).toBe("POST");
    expect(JSON.parse(String(requests[0].init.body))).toEqual({ lyrics });
  });

  it("matches the catalog fields, enums and duration range", () => {
    const { properties } = catalog;
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect(z.toJSONSchema(schema)).toMatchObject({
      required: catalog.required,
      additionalProperties: catalog.additionalProperties,
      properties: {
        // The catalog sets no maxLength; descriptions name Mureka's limits.
        lyrics: { minLength: properties.lyrics.minLength, maxLength: 5000 },
        prompt: { maxLength: 1024 },
        duration: {
          type: "integer",
          minimum: properties.duration.minimum,
          maximum: properties.duration.maximum,
        },
        gender: { enum: properties.gender.enum },
        output_format: { enum: properties.output_format.enum },
      },
    });
    expect(properties.lyrics).not.toHaveProperty("maxLength");
    expect(properties.lyrics.description).toContain("up to 5000 characters");
    expect(properties.prompt).not.toHaveProperty("maxLength");
    expect(properties.prompt.description).toContain("up to 1024 characters");
    expect(properties.duration.description).toContain(
      "Cannot be combined with reference_id, vocal_id or melody_id."
    );
  });

  it.each(murekaV9p6Song.quotes)("accepts the quoted body: $case", (row) => {
    expect(schema.parse(quotedBody(row))).toEqual(quotedBody(row));
  });

  // The free quote priced every one of these; the schema still refuses them.
  it.each(murekaV9p6Song.unvalidated)("refuses $case", (row) => {
    expect(row).toMatchObject({ status: 200, price: 0.225 });
    expect(schema.safeParse(quotedBody(row)).success).toBe(false);
  });

  it("combines the three file IDs, but none of them with duration", () => {
    const ids = {
      reference_id: "ref_123",
      vocal_id: "voc_123",
      melody_id: "mel_123",
    };
    expect(schema.safeParse({ lyrics, ...ids }).success).toBe(true);
    const refused = schema.safeParse({ lyrics, ...ids, duration: 120 });
    expect(refused.error?.issues).toMatchObject([
      {
        path: ["duration"],
        message:
          "duration cannot be combined with reference_id, vocal_id or melody_id.",
      },
    ]);
  });
});

describe("wavespeed mureka-ai/mureka-v9/generate-bgm", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/mureka-ai-mureka-v9-generate-bgm-2026-12-12.json",
      "utf8"
    )
  ) as {
    request_schema: {
      additionalProperties: boolean;
      required: string[];
      "x-order-properties": string[];
      properties: {
        prompt: { type: string; description: string };
        number_of_songs: {
          type: string;
          default: number;
          minimum: number;
          maximum: number;
        };
        output_format: { type: string; default: string; enum: string[] };
        instrumental_id: { type: string };
      };
    };
    refused: {
      case: string;
      number_of_songs: unknown;
      status: number;
      code: number;
      message: string;
    }[];
    unvalidated: { case: string; status: number; price: number }[];
  };
  const catalog = evidence.request_schema;
  const schema = WaveSpeedMurekaAiMurekaV9GenerateBgmRequestSchema;
  const RECORDED = { prompt: "Calm piano" };

  it("declares api.v3.murekaAi.murekaV9.generateBgm matching the published schema", async () => {
    const { requests, fetch } = capture(() => jsonResponse(COMPLETED));
    const wavespeed = createWaveSpeed({ apiKey: "ws-key", fetch });

    expect(Object.keys(wavespeed.api.v3.murekaAi)).toEqual(
      expect.arrayContaining(["murekaV9", "murekaV9p5"])
    );
    expect(Object.keys(wavespeed.api.v3.murekaAi.murekaV9)).toEqual(
      expect.arrayContaining(["generateBgm"])
    );
    const generateBgm = wavespeed.api.v3.murekaAi.murekaV9.generateBgm;
    expect(typeof generateBgm).toBe("function");
    expect(generateBgm.schema).toBe(schema);
    expect(catalog.additionalProperties).toBe(false);
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect(
      Object.entries(schema.shape)
        .filter(([, field]) => !field.safeParse(undefined).success)
        .map(([key]) => key)
    ).toEqual(catalog.required);
    expect(catalog.properties.prompt).toMatchObject({ type: "string" });
    // The catalog sets no length bounds; the description names Mureka's limit.
    expect(catalog.properties.prompt).not.toHaveProperty("minLength");
    expect(catalog.properties.prompt).not.toHaveProperty("maxLength");
    expect(catalog.properties.prompt.description).toContain(
      "up to 1024 characters"
    );
    expect(catalog.properties.number_of_songs).toMatchObject({
      type: "integer",
      default: 1,
      minimum: 1,
      maximum: 3,
    });
    expect(catalog.properties.output_format).toMatchObject({
      type: "string",
      default: "mp3",
      enum: ["mp3", "wav", "flac"],
    });
    expect(schema.shape.output_format.unwrap().options).toEqual(
      catalog.properties.output_format.enum
    );
    expect(catalog.properties.instrumental_id).toMatchObject({
      type: "string",
    });
    expect(schema.parse(RECORDED)).toEqual(RECORDED);

    await generateBgm(RECORDED);
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe(
      "https://api.wavespeed.ai/api/v3/mureka-ai/mureka-v9/generate-bgm"
    );
    expect(requests[0].init.method).toBe("POST");
    expect(JSON.parse(String(requests[0].init.body))).toEqual(RECORDED);
  });

  it("refuses every invalid number_of_songs rejected by the quote endpoint", () => {
    expect(evidence.refused).toHaveLength(5);
    for (const item of evidence.refused) {
      expect(item.status).toBe(400);
      expect(
        schema.safeParse({
          ...RECORDED,
          number_of_songs: item.number_of_songs,
        }).success,
        item.case
      ).toBe(false);
    }
  });

  it("pins the quote's unvalidated inputs, which the schema checks", () => {
    expect(evidence.unvalidated).toEqual([
      { case: "1025-character prompt", status: 200, price: 0.07 },
      { case: "empty prompt", status: 200, price: 0.07 },
      { case: "missing prompt", status: 200, price: 0.07 },
      { case: "instrumental_id only", status: 200, price: 0.07 },
      { case: "off-list output_format ogg", status: 200, price: 0.07 },
      { case: "unknown field lyrics", status: 200, price: 0.07 },
    ]);
    for (const [label, payload] of [
      ["1025-character prompt", { prompt: "a".repeat(1025) }],
      ["missing prompt", {}],
      ["instrumental_id only", { instrumental_id: "inst_123" }],
      ["off-list output_format", { ...RECORDED, output_format: "ogg" }],
    ] as const) {
      expect(schema.safeParse(payload).success, label).toBe(false);
    }
    // The catalog sets no minLength on prompt (e.g. when paired with instrumental_id).
    expect(schema.safeParse({ prompt: "" }).success).toBe(true);
    // An unknown field is stripped, not sent: lyrics belong to generateSong.
    expect(schema.parse({ ...RECORDED, lyrics: "La la la" })).toEqual(RECORDED);
  });

  it("accepts every output format, number_of_songs 1–3, optional instrumental_id, and boundary lengths", () => {
    for (const number_of_songs of [1, 2, 3]) {
      expect(
        schema.safeParse({ ...RECORDED, number_of_songs }).success,
        `number_of_songs ${number_of_songs}`
      ).toBe(true);
    }
    for (const output_format of catalog.properties.output_format.enum) {
      expect(
        schema.safeParse({ ...RECORDED, output_format }).success,
        output_format
      ).toBe(true);
    }
    expect(
      schema.safeParse({
        prompt: "a".repeat(1024),
        number_of_songs: 3,
        output_format: "flac",
        instrumental_id: "inst_123",
      }).success
    ).toBe(true);
    expect(schema.safeParse({ prompt: "a" }).success).toBe(true);
    expect(schema.safeParse({ prompt: 42 }).success).toBe(false);
  });
});

describe("wavespeed mureka-ai/mureka-v9/generate-song", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/mureka-ai-mureka-v9-generate-song-2026-12-12.json",
      "utf8"
    )
  ) as {
    request_schema: {
      additionalProperties: boolean;
      required: string[];
      "x-order-properties": string[];
      properties: {
        lyrics: { type: string; description: string };
        prompt: { type: string; description: string };
        number_of_songs: {
          type: string;
          default: number;
          minimum: number;
          maximum: number;
        };
        output_format: { type: string; default: string; enum: string[] };
        reference_id: { type: string };
        vocal_id: { type: string };
        melody_id: { type: string };
      };
    };
    refused: { case: string; number_of_songs: unknown; status: number }[];
    unvalidated: { case: string; status: number; price: number }[];
  };
  const catalog = evidence.request_schema;
  const schema = WaveSpeedMurekaAiMurekaV9GenerateSongRequestSchema;
  const RECORDED = { lyrics: "La la la" };

  it("attaches api.v3.murekaAi.murekaV9.generateSong matching the published schema", async () => {
    const { requests, fetch } = capture(() => jsonResponse(COMPLETED));
    const wavespeed = createWaveSpeed({ apiKey: "ws-key", fetch });

    expect(Object.keys(wavespeed.api.v3.murekaAi.murekaV9)).toEqual(
      expect.arrayContaining(["generateBgm", "generateSong"])
    );
    const generateSong = wavespeed.api.v3.murekaAi.murekaV9.generateSong;
    expect(typeof generateSong).toBe("function");
    expect(generateSong.schema).toBe(schema);
    expect(catalog.additionalProperties).toBe(false);
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect(
      Object.entries(schema.shape)
        .filter(([, field]) => !field.safeParse(undefined).success)
        .map(([key]) => key)
    ).toEqual(catalog.required);
    expect(catalog.properties.lyrics).toMatchObject({ type: "string" });
    // The catalog sets no length bounds; descriptions name Mureka's limits.
    expect(catalog.properties.lyrics).not.toHaveProperty("minLength");
    expect(catalog.properties.lyrics).not.toHaveProperty("maxLength");
    expect(catalog.properties.lyrics.description).toContain(
      "up to 3000 characters"
    );
    expect(catalog.properties.prompt).toMatchObject({ type: "string" });
    expect(catalog.properties.prompt).not.toHaveProperty("minLength");
    expect(catalog.properties.prompt).not.toHaveProperty("maxLength");
    expect(catalog.properties.prompt.description).toContain(
      "up to 1024 characters"
    );
    expect(catalog.properties.number_of_songs).toMatchObject({
      type: "integer",
      default: 1,
      minimum: 1,
      maximum: 3,
    });
    expect(catalog.properties.output_format).toMatchObject({
      type: "string",
      default: "mp3",
      enum: ["mp3", "wav", "flac"],
    });
    expect(schema.shape.output_format.unwrap().options).toEqual(
      catalog.properties.output_format.enum
    );
    expect(catalog.properties.reference_id).toMatchObject({ type: "string" });
    expect(catalog.properties.vocal_id).toMatchObject({ type: "string" });
    expect(catalog.properties.melody_id).toMatchObject({ type: "string" });
    expect(schema.parse(RECORDED)).toEqual(RECORDED);

    await generateSong(RECORDED);
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe(
      "https://api.wavespeed.ai/api/v3/mureka-ai/mureka-v9/generate-song"
    );
    expect(requests[0].init.method).toBe("POST");
    expect(JSON.parse(String(requests[0].init.body))).toEqual(RECORDED);
  });

  it("refuses every invalid number_of_songs rejected by the quote endpoint", () => {
    expect(evidence.refused).toHaveLength(5);
    for (const item of evidence.refused) {
      expect(item.status).toBe(400);
      expect(
        schema.safeParse({
          ...RECORDED,
          number_of_songs: item.number_of_songs,
        }).success,
        item.case
      ).toBe(false);
    }
  });

  it("pins the quote's unvalidated inputs, which the schema checks", () => {
    expect(evidence.unvalidated).toEqual([
      { case: "3001-character lyrics", status: 200, price: 0.07 },
      { case: "1025-character prompt", status: 200, price: 0.07 },
      { case: "empty lyrics", status: 200, price: 0.07 },
      { case: "missing lyrics", status: 200, price: 0.07 },
      { case: "off-list output_format ogg", status: 200, price: 0.07 },
      { case: "unknown field gender", status: 200, price: 0.07 },
      { case: "unknown field instrumental_id", status: 200, price: 0.07 },
    ]);
    for (const [label, payload] of [
      ["3001-character lyrics", { lyrics: "a".repeat(3001) }],
      ["1025-character prompt", { ...RECORDED, prompt: "a".repeat(1025) }],
      ["missing lyrics", {}],
      ["off-list output_format", { ...RECORDED, output_format: "ogg" }],
    ] as const) {
      expect(schema.safeParse(payload).success, label).toBe(false);
    }
    // The catalog sets no minLength on lyrics.
    expect(schema.safeParse({ lyrics: "" }).success).toBe(true);
    // Unknown fields are stripped, not sent: gender is V9.5-only and
    // instrumental_id belongs to generateBgm.
    expect(
      schema.parse({
        ...RECORDED,
        gender: "female",
        instrumental_id: "inst_123",
      })
    ).toEqual(RECORDED);
  });

  it("accepts every output format, number_of_songs 1–3, optional IDs, and boundary lengths", () => {
    for (const number_of_songs of [1, 2, 3]) {
      expect(
        schema.safeParse({ ...RECORDED, number_of_songs }).success,
        `number_of_songs ${number_of_songs}`
      ).toBe(true);
    }
    for (const output_format of catalog.properties.output_format.enum) {
      expect(
        schema.safeParse({ ...RECORDED, output_format }).success,
        output_format
      ).toBe(true);
    }
    expect(
      schema.safeParse({
        lyrics: "a".repeat(3000),
        prompt: "a".repeat(1024),
        number_of_songs: 3,
        output_format: "flac",
        reference_id: "ref_123",
        vocal_id: "voc_123",
        melody_id: "mel_123",
      }).success
    ).toBe(true);
    expect(schema.safeParse({ lyrics: "a" }).success).toBe(true);
    expect(schema.safeParse({ lyrics: 42 }).success).toBe(false);
  });
});

describe("wavespeed google/lyria-3-pro/music", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/google-lyria-3-pro-music-2026-12-12.json",
      "utf8"
    )
  ) as {
    request_schema: {
      additionalProperties: boolean;
      required: string[];
      "x-order-properties": string[];
      properties: {
        prompt: { type: string; description: string };
        image: { type: string; "x-accept": string };
      };
    };
    quotes: { case: string; image?: string }[];
    unvalidated: { case: string; status: number; price: number }[];
  };
  const catalog = evidence.request_schema;
  const schema = WaveSpeedGoogleLyria3ProMusicRequestSchema;
  const RECORDED = { prompt: "Calm piano" };

  it("declares api.v3.google.lyria3Pro.music matching the published schema", async () => {
    const { requests, fetch } = capture(() => jsonResponse(COMPLETED));
    const wavespeed = createWaveSpeed({ apiKey: "ws-key", fetch });

    expect(Object.keys(wavespeed.api.v3.google)).toEqual(
      expect.arrayContaining(["nanoBanana3", "lyria3Pro"])
    );
    expect(Object.keys(wavespeed.api.v3.google.lyria3Pro)).toEqual(["music"]);
    const music = wavespeed.api.v3.google.lyria3Pro.music;
    expect(typeof music).toBe("function");
    expect(music.schema).toBe(schema);
    expect(catalog.additionalProperties).toBe(false);
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect(catalog.required).toEqual(["prompt"]);
    expect(
      Object.entries(schema.shape)
        .filter(([, field]) => !field.safeParse(undefined).success)
        .map(([key]) => key)
    ).toEqual(catalog.required);
    expect(catalog.properties.prompt).toMatchObject({ type: "string" });
    // The catalog sets no length bounds on the prompt.
    expect(catalog.properties.prompt).not.toHaveProperty("minLength");
    expect(catalog.properties.prompt).not.toHaveProperty("maxLength");
    expect(catalog.properties.image).toMatchObject({
      type: "string",
      "x-accept": "image/*",
    });
    expect(schema.parse(RECORDED)).toEqual(RECORDED);

    await music(RECORDED);
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe(
      "https://api.wavespeed.ai/api/v3/google/lyria-3-pro/music"
    );
    expect(requests[0].init.method).toBe("POST");
    expect(JSON.parse(String(requests[0].init.body))).toEqual(RECORDED);
  });

  it("pins the quote's unvalidated inputs, which the schema checks where it can", () => {
    expect(evidence.unvalidated).toEqual([
      { case: "empty body", status: 200, price: 0.08 },
      { case: "image only", status: 200, price: 0.08 },
      { case: "empty prompt", status: 200, price: 0.08 },
      { case: "numeric prompt", status: 200, price: 0.08 },
      { case: "unreachable image URL", status: 200, price: 0.08 },
      { case: "unknown field negative_prompt", status: 200, price: 0.08 },
      { case: "unknown field duration", status: 200, price: 0.08 },
    ]);
    const image = evidence.quotes.find((quote) => quote.image)?.image;
    expect(image).toMatch(/^https:\/\//);
    for (const [label, payload] of [
      ["empty body", {}],
      ["image only", { image }],
      ["numeric prompt", { prompt: 42 }],
      ["numeric image", { ...RECORDED, image: 42 }],
    ] as const) {
      expect(schema.safeParse(payload).success, label).toBe(false);
    }
    // The catalog sets no minLength, and the schema cannot see that a URL is
    // unreachable.
    expect(schema.safeParse({ prompt: "" }).success).toBe(true);
    expect(
      schema.safeParse({
        ...RECORDED,
        image: "https://example.invalid/none.jpg",
      }).success
    ).toBe(true);
    // Unknown fields are stripped, not sent: Lyria 3 Pro on WaveSpeed takes no
    // negative prompt or duration.
    expect(
      schema.parse({ ...RECORDED, negative_prompt: "drums", duration: 300 })
    ).toEqual(RECORDED);
  });

  it("accepts a reference image and long prompts", () => {
    const image = evidence.quotes.find((quote) => quote.image)?.image;
    expect(schema.safeParse({ ...RECORDED, image }).success).toBe(true);
    expect(schema.safeParse({ prompt: "a" }).success).toBe(true);
    expect(schema.safeParse({ prompt: "a".repeat(20000) }).success).toBe(true);
  });
});

describe("wavespeed google/lyria-3.5/music", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/google-lyria-3p5-music-2026-12-12.json",
      "utf8"
    )
  ) as {
    request_schema: {
      additionalProperties: boolean;
      required: string[];
      "x-order-properties": string[];
      properties: {
        prompt: {
          type: string;
          minLength: number;
          maxLength: number;
          description: string;
        };
        image: { type: string; "x-accept": string };
      };
    };
    quotes: { case: string; image?: string }[];
    unvalidated: { case: string; status: number; price: number }[];
  };
  const catalog = evidence.request_schema;
  const schema = WaveSpeedGoogleLyria3p5MusicRequestSchema;
  const RECORDED = { prompt: "Calm piano" };

  it("declares api.v3.google.lyria3p5.music matching the published schema", async () => {
    const { requests, fetch } = capture(() => jsonResponse(COMPLETED));
    const wavespeed = createWaveSpeed({ apiKey: "ws-key", fetch });

    expect(Object.keys(wavespeed.api.v3.google)).toEqual(
      expect.arrayContaining(["lyria3Pro", "lyria3p5"])
    );
    expect(Object.keys(wavespeed.api.v3.google.lyria3p5)).toEqual(["music"]);
    const music = wavespeed.api.v3.google.lyria3p5.music;
    expect(typeof music).toBe("function");
    expect(music.schema).toBe(schema);
    expect(catalog.additionalProperties).toBe(false);
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect(catalog.required).toEqual(["prompt"]);
    expect(
      Object.entries(schema.shape)
        .filter(([, field]) => !field.safeParse(undefined).success)
        .map(([key]) => key)
    ).toEqual(catalog.required);
    expect(catalog.properties.prompt).toMatchObject({
      type: "string",
      minLength: 1,
      maxLength: 5000,
    });
    const prompt = z.toJSONSchema(schema.shape.prompt) as {
      minLength?: number;
      maxLength?: number;
    };
    expect(prompt.minLength).toBe(catalog.properties.prompt.minLength);
    expect(prompt.maxLength).toBe(catalog.properties.prompt.maxLength);
    expect(catalog.properties.image).toMatchObject({
      type: "string",
      "x-accept": "image/*",
    });
    expect(schema.parse(RECORDED)).toEqual(RECORDED);

    await music(RECORDED);
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe(
      "https://api.wavespeed.ai/api/v3/google/lyria-3.5/music"
    );
    expect(requests[0].init.method).toBe("POST");
    expect(JSON.parse(String(requests[0].init.body))).toEqual(RECORDED);
  });

  it("pins the quote's unvalidated inputs, which the schema checks where it can", () => {
    expect(evidence.unvalidated).toEqual([
      {
        case: "5001-character prompt (over maxLength 5000)",
        status: 200,
        price: 0.1,
      },
      { case: "empty body", status: 200, price: 0.1 },
      { case: "image only", status: 200, price: 0.1 },
      { case: "empty prompt", status: 200, price: 0.1 },
      { case: "numeric prompt", status: 200, price: 0.1 },
      { case: "unreachable image URL", status: 200, price: 0.1 },
      { case: "unknown field negative_prompt", status: 200, price: 0.1 },
      { case: "unknown field duration", status: 200, price: 0.1 },
    ]);
    const image = evidence.quotes.find((quote) => quote.image)?.image;
    expect(image).toMatch(/^https:\/\//);
    for (const [label, payload] of [
      ["5001-character prompt", { prompt: "a".repeat(5001) }],
      ["empty body", {}],
      ["image only", { image }],
      ["empty prompt", { prompt: "" }],
      ["numeric prompt", { prompt: 42 }],
      ["numeric image", { ...RECORDED, image: 42 }],
    ] as const) {
      expect(schema.safeParse(payload).success, label).toBe(false);
    }
    // The schema cannot see that a URL is unreachable.
    expect(
      schema.safeParse({
        ...RECORDED,
        image: "https://example.invalid/none.jpg",
      }).success
    ).toBe(true);
    // Unknown fields are stripped, not sent: Lyria 3.5 on WaveSpeed takes no
    // negative prompt or duration (a duration hint goes in the prompt).
    expect(
      schema.parse({ ...RECORDED, negative_prompt: "drums", duration: 300 })
    ).toEqual(RECORDED);
  });

  it("accepts a reference image and prompts from 1 to 5,000 characters", () => {
    const image = evidence.quotes.find((quote) => quote.image)?.image;
    expect(schema.safeParse({ ...RECORDED, image }).success).toBe(true);
    expect(schema.safeParse({ prompt: "a" }).success).toBe(true);
    expect(schema.safeParse({ prompt: "a".repeat(5000) }).success).toBe(true);
  });
});

describe("wavespeed google/gemini-3.8-flash/text-to-speech", () => {
  interface CatalogString {
    type: string;
    minLength?: number;
    maxLength?: number;
    enum?: string[];
    default?: string;
  }
  interface CatalogItems {
    additionalProperties: boolean;
    required: string[];
    "x-order-properties": string[];
    properties: Record<string, CatalogString>;
  }
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/google-gemini-3p8-flash-text-to-speech-2026-12-13.json",
      "utf8"
    )
  ) as {
    request_schema: {
      additionalProperties: boolean;
      required?: string[];
      "x-order-properties": string[];
      properties: {
        text: CatalogString;
        voice: CatalogString;
        style_instructions: CatalogString;
        speakers: { type: string; maxItems: number; items: CatalogItems };
        turns: { type: string; maxItems: number; items: CatalogItems };
      };
    };
    quotes: { case: string; inputs: Record<string, unknown> }[];
    refused: { case: string; inputs: Record<string, unknown> }[];
    unvalidated: {
      case: string;
      inputs: Record<string, unknown>;
      status: number;
      price: number;
    }[];
  };
  const expand = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(expand);
    if (value !== null && typeof value === "object") {
      const record = value as Record<string, unknown>;
      if (typeof record.repeat === "string" && typeof record.count === "number")
        return record.repeat.repeat(record.count);
      if (Array.isArray(record.cycle) && typeof record.count === "number") {
        const cycle = record.cycle.map(expand);
        return Array.from(
          { length: record.count },
          (_, index) => cycle[index % cycle.length]
        );
      }
      return Object.fromEntries(
        Object.entries(record).map(([key, item]) => [key, expand(item)])
      );
    }
    return value;
  };
  const catalog = evidence.request_schema;
  const schema = WaveSpeedGoogleGemini3p8FlashTextToSpeechRequestSchema;
  const RECORDED = { text: "Hello." };
  const SPEAKERS = [
    { speaker_id: "Alice", voice: "Kore" },
    { speaker_id: "Bob", voice: "Puck" },
  ];

  it("declares api.v3.google.gemini3p8Flash.textToSpeech matching the published schema", async () => {
    const { requests, fetch } = capture(() => jsonResponse(COMPLETED));
    const wavespeed = createWaveSpeed({ apiKey: "ws-key", fetch });

    expect(Object.keys(wavespeed.api.v3.google)).toEqual(
      expect.arrayContaining(["lyria3p5", "gemini3p8Flash"])
    );
    expect(Object.keys(wavespeed.api.v3.google.gemini3p8Flash)).toEqual([
      "textToSpeech",
    ]);
    const textToSpeech = wavespeed.api.v3.google.gemini3p8Flash.textToSpeech;
    expect(typeof textToSpeech).toBe("function");
    expect(textToSpeech.schema).toBe(schema);

    // Top level: every field optional (no `required` key), fields in the
    // published order, extra keys refused upstream.
    expect(catalog.additionalProperties).toBe(false);
    expect(catalog).not.toHaveProperty("required");
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect(
      Object.entries(schema.shape)
        .filter(([, field]) => !field.safeParse(undefined).success)
        .map(([key]) => key)
    ).toEqual([]);

    const json = z.toJSONSchema(schema) as {
      properties: Record<
        string,
        {
          minLength?: number;
          maxLength?: number;
          enum?: string[];
          maxItems?: number;
          items?: {
            required?: string[];
            properties: Record<
              string,
              { minLength?: number; maxLength?: number; enum?: string[] }
            >;
          };
        }
      >;
    };
    for (const key of ["text", "style_instructions"] as const) {
      expect(json.properties[key].minLength, key).toBe(
        catalog.properties[key].minLength
      );
      expect(json.properties[key].maxLength, key).toBe(
        catalog.properties[key].maxLength
      );
    }
    expect(catalog.properties.text).toMatchObject({
      minLength: 1,
      maxLength: 8000,
    });
    expect(catalog.properties.style_instructions.maxLength).toBe(2000);
    expect(catalog.properties.voice.default).toBe("Kore");
    expect(json.properties.voice.enum).toEqual(catalog.properties.voice.enum);
    expect(WaveSpeedGoogleGemini3p8FlashVoiceSchema.options).toEqual(
      catalog.properties.voice.enum
    );
    expect(WaveSpeedGoogleGemini3p8FlashVoiceSchema.options).toHaveLength(30);

    for (const key of ["speakers", "turns"] as const) {
      const published = catalog.properties[key];
      const ours = json.properties[key];
      expect(published.type, key).toBe("array");
      expect(ours.maxItems, key).toBe(published.maxItems);
      expect(published.items.additionalProperties, key).toBe(false);
      expect(ours.items?.required, key).toEqual(published.items.required);
      expect(Object.keys(ours.items?.properties ?? {}), key).toEqual(
        published.items["x-order-properties"]
      );
      for (const [field, spec] of Object.entries(published.items.properties)) {
        const mine = ours.items?.properties[field];
        expect(mine?.minLength, `${key}.${field}`).toBe(spec.minLength);
        expect(mine?.maxLength, `${key}.${field}`).toBe(spec.maxLength);
        expect(mine?.enum, `${key}.${field}`).toEqual(spec.enum);
      }
    }
    expect(catalog.properties.speakers.maxItems).toBe(2);
    expect(catalog.properties.turns.maxItems).toBe(100);
    expect(schema.parse(RECORDED)).toEqual(RECORDED);

    await textToSpeech(RECORDED);
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe(
      "https://api.wavespeed.ai/api/v3/google/gemini-3.8-flash/text-to-speech"
    );
    expect(requests[0].init.method).toBe("POST");
    expect(JSON.parse(String(requests[0].init.body))).toEqual(RECORDED);
  });

  it("refuses every input the price endpoint refused", () => {
    expect(evidence.refused.map((item) => item.case)).toEqual([
      "8001 characters (over maxLength 8000)",
      "style_instructions 2001 (over maxLength 2000)",
      "dialogue 101 turns (over maxItems 100)",
      "turn text 8001 (over maxLength)",
      "turn style 2001 (over maxLength)",
      "turn with empty text",
      "turn without speaker_id",
    ]);
    for (const item of evidence.refused) {
      expect(schema.safeParse(expand(item.inputs)).success, item.case).toBe(
        false
      );
    }
  });

  it("pins the quote's unvalidated inputs, which the schema checks where it can", () => {
    expect(
      evidence.unvalidated.map(({ case: label, status, price }) => ({
        case: label,
        status,
        price,
      }))
    ).toEqual([
      { case: "empty body", status: 200, price: 0.05 },
      { case: "empty text", status: 200, price: 0.05 },
      { case: "off-enum voice", status: 200, price: 0.05 },
      { case: "numeric text", status: 200, price: 0.05 },
      { case: "three speakers", status: 200, price: 0.05 },
      { case: "turn with unknown speaker", status: 200, price: 0.05 },
      { case: "unknown field", status: 200, price: 0.05 },
    ]);
    const inputs = Object.fromEntries(
      evidence.unvalidated.map((item) => [item.case, expand(item.inputs)])
    );
    for (const label of [
      "empty text",
      "off-enum voice",
      "numeric text",
      "three speakers",
    ]) {
      expect(schema.safeParse(inputs[label]).success, label).toBe(false);
    }
    // The published schema requires no field, so an empty body passes it, and
    // it cannot tie a turn's speaker_id to the configured speakers.
    expect(schema.safeParse(inputs["empty body"]).success).toBe(true);
    expect(schema.safeParse(inputs["turn with unknown speaker"]).success).toBe(
      true
    );
    // Unknown fields are stripped, not sent.
    expect(schema.parse(inputs["unknown field"])).toEqual(RECORDED);
  });

  it("accepts every quoted request: single speaker, style and dialogue", () => {
    expect(evidence.quotes).toHaveLength(27);
    for (const quote of evidence.quotes) {
      expect(schema.safeParse(expand(quote.inputs)).success, quote.case).toBe(
        true
      );
    }
    expect(
      schema.safeParse({
        voice: "Zubenelgenubi",
        style_instructions: "Warm and slow.",
        speakers: SPEAKERS,
        turns: [
          { speaker_id: "Alice", text: "Hi, Bob." },
          {
            speaker_id: "Bob",
            text: "Hi, Alice.",
            style_instructions: "Cheerful.",
          },
        ],
      }).success
    ).toBe(true);
    for (const [label, payload] of [
      [
        "speaker with off-enum voice",
        { speakers: [{ speaker_id: "A", voice: "Bogus" }] },
      ],
      [
        "speaker with empty speaker_id",
        { speakers: [{ speaker_id: "", voice: "Kore" }] },
      ],
      ["speaker without voice", { speakers: [{ speaker_id: "Alice" }] }],
      ["turn without text", { turns: [{ speaker_id: "Alice" }] }],
      [
        "turn with empty speaker_id",
        { turns: [{ speaker_id: "", text: "Hi." }] },
      ],
      ["voice as number", { ...RECORDED, voice: 1 }],
    ] as const) {
      expect(schema.safeParse(payload).success, label).toBe(false);
    }
  });
});

describe("WaveSpeed HappyWan image-to-video", () => {
  const schema = createWaveSpeed({ apiKey: "test" }).api.v3.alibaba.happywan
    .imageToVideo.schema;
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/alibaba-happywan-image-to-video-2026-12-15.json",
      "utf8"
    )
  ) as {
    request_schema: {
      required: string[];
      "x-order-properties": string[];
      properties: {
        aspect_ratio: { enum: string[] };
        resolution: { enum: string[]; default: string };
        duration: { minimum: number; maximum: number; default: number };
        generate_audio: { default: boolean };
      };
    };
    quotes: { case: string; inputs: Record<string, unknown> }[];
    unvalidated: { case: string; inputs: Record<string, unknown> }[];
    rejected: { case: string; inputs: Record<string, unknown> }[];
  };
  const catalog = evidence.request_schema;
  const input = {
    prompt: "Animate the scene.",
    image: "data:image/png;base64,abc",
  };

  it("matches the published fields, order, enums and provider defaults", () => {
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect(z.toJSONSchema(schema).required).toEqual(catalog.required);
    expect(schema.parse(input)).toEqual(input);
    for (const key of ["resolution", "aspect_ratio"] as const) {
      expect(schema.shape[key].unwrap().options).toEqual(
        catalog.properties[key].enum
      );
    }
    for (const key of ["duration", "resolution", "generate_audio"] as const) {
      expect(schema.shape[key].description?.replaceAll("`", "")).toContain(
        `WaveSpeed default: ${catalog.properties[key].default}`
      );
    }
  });

  it("accepts every quoted request and refuses what WaveSpeed refused", () => {
    expect(evidence.quotes).toHaveLength(14);
    for (const quote of evidence.quotes) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(true);
    }
    expect(evidence.rejected).toHaveLength(4);
    for (const quote of evidence.rejected) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(false);
    }
  });

  it("refuses what the quote prices without checking", () => {
    // The quote only validates its price inputs, so it priced a request with
    // no frame, an off-list aspect ratio and an empty body. The field docs
    // require a frame, and the published schema lists the ratios and
    // requires the prompt.
    expect(evidence.unvalidated.map(({ case: label }) => label)).toEqual([
      "no image (prompt only), 480p 2 s",
      "aspect_ratio 2:1 (off-enum)",
      "empty body",
    ]);
    for (const quote of evidence.unvalidated) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(false);
    }
  });

  it("needs a first frame, a last frame or both", () => {
    const { image, ...prompt } = input;
    expect(schema.safeParse({ ...prompt, last_image: image }).success).toBe(
      true
    );
    expect(schema.safeParse({ ...input, last_image: "end.jpg" }).success).toBe(
      true
    );
    const result = schema.safeParse(prompt);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(
      "Supply image, last_image or both."
    );
    expect(schema.safeParse({ ...prompt, image: "" }).success).toBe(false);
  });

  it("enforces the published duration range", () => {
    const { minimum, maximum } = catalog.properties.duration;
    for (const duration of [minimum, maximum]) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(true);
    }
    for (const duration of [minimum - 1, maximum + 1, 2.5]) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(false);
    }
  });
});

describe("WaveSpeed HappyWan Prime image-to-video", () => {
  const schema = createWaveSpeed({ apiKey: "test" }).api.v3.alibaba
    .happywanPrime.imageToVideo.schema;
  const read = (path: string) =>
    JSON.parse(readFileSync(path, "utf8")) as {
      request_schema: {
        required: string[];
        "x-order-properties": string[];
        properties: {
          aspect_ratio: { enum: string[] };
          resolution: { enum: string[]; default: string };
          duration: { minimum: number; maximum: number; default: number };
          generate_audio: { default: boolean };
        };
      };
      quotes: { case: string; inputs: Record<string, unknown> }[];
      unvalidated: { case: string; inputs: Record<string, unknown> }[];
      rejected: { case: string; inputs: Record<string, unknown> }[];
    };
  const evidence = read(
    "tests/fixtures/wavespeed-evidence/alibaba-happywan-prime-image-to-video-2026-12-15.json"
  );
  const catalog = evidence.request_schema;
  const input = {
    prompt: "Animate the scene.",
    image: "data:image/png;base64,abc",
  };

  it("widens HappyWan's resolution enum with 4k while keeping plain HappyWan on 480p-1080p", () => {
    const happywanSchema = createWaveSpeed({ apiKey: "test" }).api.v3.alibaba
      .happywan.imageToVideo.schema;
    expect(schema.shape.resolution.unwrap().options).toEqual([
      "480p",
      "720p",
      "1080p",
      "4k",
    ]);
    expect(happywanSchema.shape.resolution.unwrap().options).toEqual([
      "480p",
      "720p",
      "1080p",
    ]);
    expect(schema.safeParse({ ...input, resolution: "4k" }).success).toBe(true);
    expect(
      happywanSchema.safeParse({ ...input, resolution: "4k" }).success
    ).toBe(false);
    expect(schema.safeParse({ ...input, resolution: "4K" }).success).toBe(
      false
    );
    expect(schema.safeParse({ ...input, resolution: "2k" }).success).toBe(
      false
    );
  });

  it("matches the published fields, order, enums and provider defaults", () => {
    const expectedOrder = [
      ...catalog["x-order-properties"].slice(
        0,
        catalog["x-order-properties"].indexOf("resolution") + 1
      ),
      "dynamic_range",
      ...catalog["x-order-properties"].slice(
        catalog["x-order-properties"].indexOf("resolution") + 1
      ),
    ];
    expect(Object.keys(schema.shape)).toEqual(expectedOrder);
    expect(z.toJSONSchema(schema).required).toEqual(catalog.required);
    expect(schema.parse(input)).toEqual(input);
    expect(schema.shape.resolution.unwrap().options).toEqual([
      ...catalog.properties.resolution.enum,
      "4k",
    ]);
    expect(schema.shape.dynamic_range.unwrap().options).toEqual(["sdr", "hdr"]);
    expect(
      schema.shape.dynamic_range.description?.replaceAll("`", "")
    ).toContain("WaveSpeed default: sdr");
    expect(schema.shape.aspect_ratio.unwrap().options).toEqual(
      catalog.properties.aspect_ratio.enum
    );
    for (const key of ["duration", "resolution", "generate_audio"] as const) {
      expect(schema.shape[key].description?.replaceAll("`", "")).toContain(
        `WaveSpeed default: ${catalog.properties[key].default}`
      );
    }
  });

  it("accepts dynamic_range sdr anywhere and hdr only at 4k while keeping plain and other Prime routes unchanged", () => {
    for (const resolution of [undefined, "480p", "720p", "1080p", "4k"]) {
      const payload =
        resolution === undefined
          ? { ...input, dynamic_range: "sdr" }
          : { ...input, resolution, dynamic_range: "sdr" };
      expect(
        schema.safeParse(payload).success,
        `sdr at ${resolution ?? "default"}`
      ).toBe(true);
    }
    expect(
      schema.safeParse({ ...input, resolution: "4k", dynamic_range: "hdr" })
        .success
    ).toBe(true);
    for (const resolution of [undefined, "480p", "720p", "1080p"]) {
      const payload =
        resolution === undefined
          ? { ...input, dynamic_range: "hdr" }
          : { ...input, resolution, dynamic_range: "hdr" };
      const refused = schema.safeParse(payload);
      expect(refused.success, `hdr at ${resolution ?? "default"}`).toBe(false);
      expect(refused.error?.issues[0]?.path).toEqual(["dynamic_range"]);
      expect(refused.error?.issues[0]?.message).toBe(
        "HDR requires 4k resolution."
      );
    }
    for (const dynamic_range of ["bogus", "HDR", "HDR10", "", true]) {
      expect(
        schema.safeParse({ ...input, resolution: "4k", dynamic_range }).success,
        `bogus ${String(dynamic_range)}`
      ).toBe(false);
    }
    // Frame refine still applies with 4k HDR.
    expect(
      schema.safeParse({
        prompt: input.prompt,
        resolution: "4k",
        dynamic_range: "hdr",
      }).success
    ).toBe(false);
    // Plain HappyWan and the five unchanged Prime routes have no dynamic_range.
    const ws = createWaveSpeed({ apiKey: "test" }).api.v3.alibaba;
    const unchanged = [
      ws.happywan.imageToVideo.schema,
      ws.happywan.imageToVideoSpicy.schema,
      ws.happywan.textToVideo.schema,
      ws.happywan.referenceToVideo.schema,
      ws.happywanPrime.imageToVideoSpicy.schema,
      ws.happywanPrime.videoEdit.schema,
      ws.happywanPrime.videoExtend.schema,
      ws.happywanPrime.motionControl.schema,
      ws.happywanPrime.talkingAvatar.schema,
    ];
    for (const other of unchanged) {
      expect("dynamic_range" in other.shape).toBe(false);
    }
    expect(
      ws.happywanPrime.imageToVideoSpicy.schema.parse({
        image: input.image,
        resolution: "4k",
        dynamic_range: "hdr",
      })
    ).not.toHaveProperty("dynamic_range");
    expect(
      ws.happywan.imageToVideo.schema.parse({
        ...input,
        dynamic_range: "hdr",
      })
    ).not.toHaveProperty("dynamic_range");
  });

  it("accepts every quoted request and refuses what WaveSpeed refused", () => {
    expect(evidence.quotes).toHaveLength(14);
    for (const quote of evidence.quotes) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(true);
    }
    expect(evidence.rejected).toHaveLength(4);
    for (const quote of evidence.rejected) {
      // 4k was added on 2026-12-17; every other 2026-12-15 refusal still holds.
      const expected = quote.case === "resolution 4k (off-enum)";
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(expected);
    }
  });

  it("refuses what the quote prices without checking", () => {
    // As for HappyWan, the quote priced a request with no frame, an off-list
    // aspect ratio and an empty body. The field docs require a frame, and the
    // published schema lists the ratios and requires the prompt.
    expect(evidence.unvalidated.map(({ case: label }) => label)).toEqual([
      "no image (prompt only), 480p 2 s",
      "aspect_ratio 2:1 (off-enum)",
      "empty body",
    ]);
    for (const quote of evidence.unvalidated) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(false);
    }
  });

  it("needs a first frame, a last frame or both", () => {
    const { image, ...prompt } = input;
    expect(schema.safeParse({ ...prompt, last_image: image }).success).toBe(
      true
    );
    expect(schema.safeParse({ ...input, last_image: "end.jpg" }).success).toBe(
      true
    );
    const result = schema.safeParse(prompt);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(
      "Supply image, last_image or both."
    );
    expect(schema.safeParse({ ...prompt, image: "" }).success).toBe(false);
  });

  it("enforces the published duration range", () => {
    const { minimum, maximum } = catalog.properties.duration;
    for (const duration of [minimum, maximum]) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(true);
    }
    for (const duration of [minimum - 1, maximum + 1, 2.5]) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(false);
    }
  });
});

describe("WaveSpeed HappyWan video edit", () => {
  const schema = createWaveSpeed({ apiKey: "test" }).api.v3.alibaba.happywan
    .videoEdit.schema;
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/alibaba-happywan-video-edit-2026-12-15.json",
      "utf8"
    )
  ) as {
    request_schema: {
      required: string[];
      "x-order-properties": string[];
      properties: {
        prompt: { description: string };
        resolution: { enum: string[]; default: string };
        generate_audio: { default: boolean };
        reference_images: { maxItems: number };
        reference_audios: { maxItems: number };
      };
    };
    quotes: { case: string; inputs: Record<string, unknown> }[];
    unvalidated: { case: string; inputs: Record<string, unknown> }[];
    rejected: { case: string; inputs: Record<string, unknown> }[];
  };
  const catalog = evidence.request_schema;
  const input = {
    prompt: "Make the cat's fur bright orange.",
    video: "https://example.com/cat.mp4",
  };

  it("matches the published fields, order, enums and provider defaults", () => {
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect(z.toJSONSchema(schema).required).toEqual(catalog.required);
    expect(schema.parse(input)).toEqual(input);
    expect(schema.shape.resolution.unwrap().options).toEqual(
      catalog.properties.resolution.enum
    );
    for (const key of ["resolution", "generate_audio"] as const) {
      expect(schema.shape[key].description?.replaceAll("`", "")).toContain(
        `WaveSpeed default: ${catalog.properties[key].default}`
      );
    }
    expect("duration" in schema.shape).toBe(false);
  });

  it("enforces the published list and prompt limits", () => {
    for (const key of ["reference_images", "reference_audios"] as const) {
      const max = catalog.properties[key].maxItems;
      const urls = (n: number) =>
        Array.from({ length: n }, (_, i) => `https://example.com/${i}`);
      expect(schema.safeParse({ ...input, [key]: urls(max) }).success).toBe(
        true
      );
      expect(schema.safeParse({ ...input, [key]: urls(max + 1) }).success).toBe(
        false
      );
    }
    expect(catalog.properties.prompt.description).toContain(
      "Maximum 5,000 characters"
    );
    expect(
      schema.safeParse({ ...input, prompt: "a".repeat(5000) }).success
    ).toBe(true);
    expect(
      schema.safeParse({ ...input, prompt: "a".repeat(5001) }).success
    ).toBe(false);
  });

  it("accepts every quoted request and refuses what WaveSpeed refused", () => {
    expect(evidence.quotes).toHaveLength(11);
    for (const quote of evidence.quotes) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(true);
    }
    expect(evidence.rejected.map(({ case: label }) => label)).toEqual([
      "off-enum resolution 4k",
    ]);
    for (const quote of evidence.rejected) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(false);
    }
  });

  it("handles what the quote prices without checking", () => {
    // The quote only validates its price inputs, so it priced a body with no
    // video, an empty body and an unknown duration field. The published
    // schema requires prompt and video and has no duration.
    expect(evidence.unvalidated.map(({ case: label }) => label)).toEqual([
      "480p, no video",
      "empty body",
      "unknown field",
    ]);
    const [noVideo, empty, unknown] = evidence.unvalidated;
    expect(schema.safeParse(noVideo?.inputs).success).toBe(false);
    expect(schema.safeParse(empty?.inputs).success).toBe(false);
    expect(schema.parse(unknown?.inputs)).not.toHaveProperty("duration");
  });
});

describe("WaveSpeed HappyWan Prime video edit", () => {
  const schema = createWaveSpeed({ apiKey: "test" }).api.v3.alibaba
    .happywanPrime.videoEdit.schema;
  const read = (path: string) =>
    JSON.parse(readFileSync(path, "utf8")) as {
      request_schema: {
        required: string[];
        "x-order-properties": string[];
        properties: {
          prompt: { description: string };
          resolution: { enum: string[]; default: string };
          generate_audio: { default: boolean };
          reference_images: { maxItems: number };
          reference_audios: { maxItems: number };
        };
      };
      quotes: { case: string; inputs: Record<string, unknown> }[];
      unvalidated: { case: string; inputs: Record<string, unknown> }[];
      rejected: { case: string; inputs: Record<string, unknown> }[];
    };
  const evidence = read(
    "tests/fixtures/wavespeed-evidence/alibaba-happywan-prime-video-edit-2026-12-16.json"
  );
  const catalog = evidence.request_schema;
  const input = {
    prompt: "Make the cat's fur bright orange.",
    video: "https://example.com/cat.mp4",
  };

  it("widens HappyWan's resolution enum with 4k while keeping plain HappyWan on 480p-1080p", () => {
    const happywanSchema = createWaveSpeed({ apiKey: "test" }).api.v3.alibaba
      .happywan.videoEdit.schema;
    expect(schema.shape.resolution.unwrap().options).toEqual([
      "480p",
      "720p",
      "1080p",
      "4k",
    ]);
    expect(happywanSchema.shape.resolution.unwrap().options).toEqual([
      "480p",
      "720p",
      "1080p",
    ]);
    expect(schema.safeParse({ ...input, resolution: "4k" }).success).toBe(true);
    expect(
      happywanSchema.safeParse({ ...input, resolution: "4k" }).success
    ).toBe(false);
    expect(schema.safeParse({ ...input, resolution: "4K" }).success).toBe(
      false
    );
    expect(schema.safeParse({ ...input, resolution: "2k" }).success).toBe(
      false
    );
  });

  it("matches the published fields, order, enums and provider defaults", () => {
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect(z.toJSONSchema(schema).required).toEqual(catalog.required);
    expect(schema.parse(input)).toEqual(input);
    expect(schema.shape.resolution.unwrap().options).toEqual([
      ...catalog.properties.resolution.enum,
      "4k",
    ]);
    for (const key of ["resolution", "generate_audio"] as const) {
      expect(schema.shape[key].description?.replaceAll("`", "")).toContain(
        `WaveSpeed default: ${catalog.properties[key].default}`
      );
    }
    expect("duration" in schema.shape).toBe(false);
  });

  it("enforces the published list and prompt limits", () => {
    for (const key of ["reference_images", "reference_audios"] as const) {
      const max = catalog.properties[key].maxItems;
      const urls = (n: number) =>
        Array.from({ length: n }, (_, i) => `https://example.com/${i}`);
      expect(schema.safeParse({ ...input, [key]: urls(max) }).success).toBe(
        true
      );
      expect(schema.safeParse({ ...input, [key]: urls(max + 1) }).success).toBe(
        false
      );
    }
    expect(catalog.properties.prompt.description).toContain(
      "Maximum 5,000 characters"
    );
    expect(
      schema.safeParse({ ...input, prompt: "a".repeat(5000) }).success
    ).toBe(true);
    expect(
      schema.safeParse({ ...input, prompt: "a".repeat(5001) }).success
    ).toBe(false);
  });

  it("accepts every quoted request and 4k while refusing uppercase 4K", () => {
    expect(evidence.quotes).toHaveLength(11);
    for (const quote of evidence.quotes) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(true);
    }
    // 4k was added on 2026-12-17.
    expect(evidence.rejected.map(({ case: label }) => label)).toEqual([
      "off-enum resolution 4k",
    ]);
    for (const quote of evidence.rejected) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(true);
    }
    expect(schema.safeParse({ ...input, resolution: "4K" }).success).toBe(
      false
    );
  });

  it("handles what the quote prices without checking", () => {
    // As for HappyWan, the quote priced a body with no video, an empty body
    // and an unknown duration field. The published schema requires prompt
    // and video and has no duration.
    expect(evidence.unvalidated.map(({ case: label }) => label)).toEqual([
      "480p, no video",
      "empty body",
      "unknown field",
    ]);
    const [noVideo, empty, unknown] = evidence.unvalidated;
    expect(schema.safeParse(noVideo?.inputs).success).toBe(false);
    expect(schema.safeParse(empty?.inputs).success).toBe(false);
    expect(schema.parse(unknown?.inputs)).not.toHaveProperty("duration");
  });
});

describe("WaveSpeed HappyWan text-to-video", () => {
  const schema = createWaveSpeed({ apiKey: "test" }).api.v3.alibaba.happywan
    .textToVideo.schema;
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/alibaba-happywan-text-to-video-2026-12-16.json",
      "utf8"
    )
  ) as {
    request_schema: {
      required: string[];
      additionalProperties: boolean;
      "x-order-properties": string[];
      properties: {
        aspect_ratio: { enum: string[]; default: string };
        resolution: { enum: string[]; default: string };
        duration: { minimum: number; maximum: number; default: number };
        generate_audio: { default: boolean };
      };
    };
    quotes: { case: string; inputs: Record<string, unknown> }[];
    unvalidated: { case: string; inputs: Record<string, unknown> }[];
    rejected: { case: string; inputs: Record<string, unknown> }[];
  };
  const catalog = evidence.request_schema;
  const input = { prompt: "A cat slowly blinks." };

  it("matches the published fields, order, enums and provider defaults", () => {
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect(z.toJSONSchema(schema).required).toEqual(catalog.required);
    expect(schema.parse(input)).toEqual(input);
    for (const key of ["resolution", "aspect_ratio"] as const) {
      expect(schema.shape[key].unwrap().options).toEqual(
        catalog.properties[key].enum
      );
    }
    for (const key of [
      "duration",
      "resolution",
      "aspect_ratio",
      "generate_audio",
    ] as const) {
      expect(schema.shape[key].description?.replaceAll("`", "")).toContain(
        `WaveSpeed default: ${catalog.properties[key].default}`
      );
    }
  });

  it("accepts every quoted request and refuses what WaveSpeed refused", () => {
    expect(evidence.quotes).toHaveLength(15);
    for (const quote of evidence.quotes) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(true);
    }
    expect(evidence.rejected).toHaveLength(4);
    for (const quote of evidence.rejected) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(false);
    }
  });

  it("handles what the quote prices without checking", () => {
    // The quote only validates its price inputs, so it priced an off-list
    // aspect ratio, an image field this model does not take and an empty
    // body. The published schema lists the ratios, allows no other fields
    // and requires the prompt.
    expect(evidence.unvalidated.map(({ case: label }) => label)).toEqual([
      "aspect_ratio 2:1 (off-enum)",
      "unknown field image, 480p 2 s",
      "empty body",
    ]);
    const [offEnum, image, empty] = evidence.unvalidated;
    expect(schema.safeParse(offEnum?.inputs).success).toBe(false);
    expect(catalog.additionalProperties).toBe(false);
    expect(schema.parse(image?.inputs)).not.toHaveProperty("image");
    expect(schema.safeParse(empty?.inputs).success).toBe(false);
  });

  it("enforces the published duration range", () => {
    const { minimum, maximum } = catalog.properties.duration;
    for (const duration of [minimum, maximum]) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(true);
    }
    for (const duration of [minimum - 1, maximum + 1, 2.5]) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(false);
    }
  });
});

describe("WaveSpeed HappyWan Prime text-to-video", () => {
  const schema = createWaveSpeed({ apiKey: "test" }).api.v3.alibaba
    .happywanPrime.textToVideo.schema;
  const read = (path: string) =>
    JSON.parse(readFileSync(path, "utf8")) as {
      request_schema: {
        required: string[];
        additionalProperties: boolean;
        "x-order-properties": string[];
        properties: {
          aspect_ratio: { enum: string[]; default: string };
          resolution: { enum: string[]; default: string };
          duration: { minimum: number; maximum: number; default: number };
          generate_audio: { default: boolean };
        };
      };
      quotes: { case: string; inputs: Record<string, unknown> }[];
      unvalidated: { case: string; inputs: Record<string, unknown> }[];
      rejected: { case: string; inputs: Record<string, unknown> }[];
    };
  const evidence = read(
    "tests/fixtures/wavespeed-evidence/alibaba-happywan-prime-text-to-video-2026-12-16.json"
  );
  const catalog = evidence.request_schema;
  const input = { prompt: "A cat slowly blinks." };

  it("widens HappyWan's resolution enum with 4k while keeping plain HappyWan on 480p-1080p", () => {
    const happywanSchema = createWaveSpeed({ apiKey: "test" }).api.v3.alibaba
      .happywan.textToVideo.schema;
    expect(schema.shape.resolution.unwrap().options).toEqual([
      "480p",
      "720p",
      "1080p",
      "4k",
    ]);
    expect(happywanSchema.shape.resolution.unwrap().options).toEqual([
      "480p",
      "720p",
      "1080p",
    ]);
    expect(schema.safeParse({ ...input, resolution: "4k" }).success).toBe(true);
    expect(
      happywanSchema.safeParse({ ...input, resolution: "4k" }).success
    ).toBe(false);
    expect(schema.safeParse({ ...input, resolution: "4K" }).success).toBe(
      false
    );
    expect(schema.safeParse({ ...input, resolution: "2k" }).success).toBe(
      false
    );
  });

  it("matches the published fields, order, enums and provider defaults", () => {
    const expectedOrder = [
      ...catalog["x-order-properties"].slice(
        0,
        catalog["x-order-properties"].indexOf("resolution") + 1
      ),
      "dynamic_range",
      ...catalog["x-order-properties"].slice(
        catalog["x-order-properties"].indexOf("resolution") + 1
      ),
    ];
    expect(Object.keys(schema.shape)).toEqual(expectedOrder);
    expect(z.toJSONSchema(schema).required).toEqual(catalog.required);
    expect(schema.parse(input)).toEqual(input);
    expect(schema.shape.resolution.unwrap().options).toEqual([
      ...catalog.properties.resolution.enum,
      "4k",
    ]);
    expect(schema.shape.dynamic_range.unwrap().options).toEqual(["sdr", "hdr"]);
    expect(
      schema.shape.dynamic_range.description?.replaceAll("`", "")
    ).toContain("WaveSpeed default: sdr");
    expect(schema.shape.aspect_ratio.unwrap().options).toEqual(
      catalog.properties.aspect_ratio.enum
    );
    for (const key of [
      "duration",
      "resolution",
      "aspect_ratio",
      "generate_audio",
    ] as const) {
      expect(schema.shape[key].description?.replaceAll("`", "")).toContain(
        `WaveSpeed default: ${catalog.properties[key].default}`
      );
    }
  });

  it("accepts dynamic_range sdr anywhere and hdr only at 4k", () => {
    for (const resolution of [undefined, "480p", "720p", "1080p", "4k"]) {
      const payload =
        resolution === undefined
          ? { ...input, dynamic_range: "sdr" }
          : { ...input, resolution, dynamic_range: "sdr" };
      expect(
        schema.safeParse(payload).success,
        `sdr at ${resolution ?? "default"}`
      ).toBe(true);
    }
    expect(
      schema.safeParse({ ...input, resolution: "4k", dynamic_range: "hdr" })
        .success
    ).toBe(true);
    for (const resolution of [undefined, "480p", "720p", "1080p"]) {
      const payload =
        resolution === undefined
          ? { ...input, dynamic_range: "hdr" }
          : { ...input, resolution, dynamic_range: "hdr" };
      const refused = schema.safeParse(payload);
      expect(refused.success, `hdr at ${resolution ?? "default"}`).toBe(false);
      expect(refused.error?.issues[0]?.path).toEqual(["dynamic_range"]);
      expect(refused.error?.issues[0]?.message).toBe(
        "HDR requires 4k resolution."
      );
    }
    for (const dynamic_range of ["bogus", "HDR", "HDR10", "", true]) {
      expect(
        schema.safeParse({ ...input, resolution: "4k", dynamic_range }).success,
        `bogus ${String(dynamic_range)}`
      ).toBe(false);
    }
    const plain = createWaveSpeed({ apiKey: "test" }).api.v3.alibaba.happywan
      .textToVideo.schema;
    expect("dynamic_range" in plain.shape).toBe(false);
  });

  it("accepts every quoted request and refuses what WaveSpeed refused", () => {
    expect(evidence.quotes).toHaveLength(15);
    for (const quote of evidence.quotes) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(true);
    }
    expect(evidence.rejected).toHaveLength(4);
    for (const quote of evidence.rejected) {
      // 4k was added on 2026-12-17; every other 2026-12-16 refusal still holds.
      const expected = quote.case === "resolution 4k (off-enum)";
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(expected);
    }
  });

  it("handles what the quote prices without checking", () => {
    // The quote only validates its price inputs, so it priced an off-list
    // aspect ratio, an image field this model does not take and an empty
    // body. The published schema lists the ratios, allows no other fields
    // and requires the prompt.
    expect(evidence.unvalidated.map(({ case: label }) => label)).toEqual([
      "aspect_ratio 2:1 (off-enum)",
      "unknown field image, 480p 2 s",
      "empty body",
    ]);
    const [offEnum, image, empty] = evidence.unvalidated;
    expect(schema.safeParse(offEnum?.inputs).success).toBe(false);
    expect(catalog.additionalProperties).toBe(false);
    expect(schema.parse(image?.inputs)).not.toHaveProperty("image");
    expect(schema.safeParse(empty?.inputs).success).toBe(false);
  });

  it("enforces the published duration range", () => {
    const { minimum, maximum } = catalog.properties.duration;
    for (const duration of [minimum, maximum]) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(true);
    }
    for (const duration of [minimum - 1, maximum + 1, 2.5]) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(false);
    }
  });
});

describe("WaveSpeed HappyWan reference-to-video", () => {
  const schema = createWaveSpeed({ apiKey: "test" }).api.v3.alibaba.happywan
    .referenceToVideo.schema;
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/alibaba-happywan-reference-to-video-2026-12-16.json",
      "utf8"
    )
  ) as {
    request_schema: {
      required: string[];
      additionalProperties: boolean;
      "x-order-properties": string[];
      properties: {
        aspect_ratio: { enum: string[]; default: string };
        resolution: { enum: string[]; default: string };
        duration: { minimum: number; maximum: number; default: number };
        generate_audio: { default: boolean };
        reference_images: { maxItems: number };
        reference_videos: { maxItems: number };
        reference_audios: { maxItems: number };
      };
    };
    quotes: { case: string; inputs: Record<string, unknown> }[];
    unvalidated: { case: string; inputs: Record<string, unknown> }[];
    rejected: { case: string; inputs: Record<string, unknown> }[];
  };
  const catalog = evidence.request_schema;
  const input = {
    prompt: "Image 1 is a cat. The cat slowly blinks.",
    reference_images: ["https://example.com/cat.jpg"],
  };

  it("matches the published fields, order, enums, limits and defaults", () => {
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect(z.toJSONSchema(schema).required).toEqual(catalog.required);
    expect(schema.parse(input)).toEqual(input);
    for (const key of ["resolution", "aspect_ratio"] as const) {
      expect(schema.shape[key].unwrap().options).toEqual(
        catalog.properties[key].enum
      );
    }
    const properties = z.toJSONSchema(schema).properties as Record<
      string,
      { maxItems?: number }
    >;
    for (const key of [
      "reference_images",
      "reference_videos",
      "reference_audios",
    ] as const) {
      expect(properties[key]?.maxItems, key).toBe(
        catalog.properties[key].maxItems
      );
    }
    for (const key of [
      "duration",
      "resolution",
      "aspect_ratio",
      "generate_audio",
    ] as const) {
      expect(schema.shape[key].description?.replaceAll("`", "")).toContain(
        `WaveSpeed default: ${catalog.properties[key].default}`
      );
    }
  });

  it("accepts every quoted request and refuses what WaveSpeed refused", () => {
    expect(evidence.quotes).toHaveLength(24);
    for (const quote of evidence.quotes) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(true);
    }
    expect(evidence.rejected).toHaveLength(5);
    for (const quote of evidence.rejected) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(false);
    }
  });

  it("refuses what the quote prices without checking", () => {
    // The quote only validates its price inputs, so it priced a request with
    // no reference, an empty body, an image field this model does not take,
    // an off-list aspect ratio and 51 reference images. The field docs
    // require a reference, and the published schema requires the prompt,
    // lists the ratios and takes at most 50 images.
    expect(evidence.unvalidated.map(({ case: label }) => label)).toEqual([
      "480p 2 s, prompt only (no reference)",
      "empty body",
      "unknown field image",
      "off-enum aspect_ratio 2:1",
      "51 reference images",
    ]);
    for (const quote of evidence.unvalidated) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(false);
    }
    expect(catalog.additionalProperties).toBe(false);
    expect(
      schema.parse({ ...input, image: "https://example.com/cat.jpg" })
    ).not.toHaveProperty("image");
  });

  it("needs at least one reference image, video or audio clip", () => {
    const { prompt } = input;
    for (const key of [
      "reference_images",
      "reference_videos",
      "reference_audios",
    ]) {
      expect(
        schema.safeParse({ prompt, [key]: ["https://example.com/ref"] })
          .success,
        key
      ).toBe(true);
    }
    const result = schema.safeParse({
      prompt,
      reference_images: [],
      reference_videos: [],
      reference_audios: [],
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(
      "Supply at least one reference image, video or audio clip."
    );
  });

  it("enforces the published duration range", () => {
    const { minimum, maximum } = catalog.properties.duration;
    for (const duration of [minimum, maximum]) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(true);
    }
    for (const duration of [minimum - 1, maximum + 1, 2.5]) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(false);
    }
  });
});

describe("WaveSpeed HappyWan Prime reference-to-video", () => {
  const schema = createWaveSpeed({ apiKey: "test" }).api.v3.alibaba
    .happywanPrime.referenceToVideo.schema;
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/alibaba-happywan-prime-reference-to-video-2026-12-16.json",
      "utf8"
    )
  ) as {
    request_schema: {
      required: string[];
      additionalProperties: boolean;
      "x-order-properties": string[];
      properties: {
        aspect_ratio: { enum: string[]; default: string };
        resolution: { enum: string[]; default: string };
        duration: { minimum: number; maximum: number; default: number };
        generate_audio: { default: boolean };
        reference_images: { maxItems: number };
        reference_videos: { maxItems: number };
        reference_audios: { maxItems: number };
      };
    };
    quotes: { case: string; inputs: Record<string, unknown> }[];
    unvalidated: { case: string; inputs: Record<string, unknown> }[];
    rejected: { case: string; inputs: Record<string, unknown> }[];
  };
  const catalog = evidence.request_schema;
  const input = {
    prompt: "Image 1 is a cat. The cat slowly blinks.",
    reference_images: ["https://example.com/cat.jpg"],
  };

  it("matches the published fields, order, enums, limits and defaults", () => {
    const happywanSchema = createWaveSpeed({ apiKey: "test" }).api.v3.alibaba
      .happywan.referenceToVideo.schema;
    const expectedOrder = [
      ...catalog["x-order-properties"].slice(
        0,
        catalog["x-order-properties"].indexOf("resolution") + 1
      ),
      "dynamic_range",
      ...catalog["x-order-properties"].slice(
        catalog["x-order-properties"].indexOf("resolution") + 1
      ),
    ];
    expect(Object.keys(schema.shape)).toEqual(expectedOrder);
    expect(z.toJSONSchema(schema).required).toEqual(catalog.required);
    expect(schema.parse(input)).toEqual(input);
    expect(schema.shape.resolution.unwrap().options).toEqual([
      ...catalog.properties.resolution.enum,
      "4k",
    ]);
    expect(schema.shape.dynamic_range.unwrap().options).toEqual(["sdr", "hdr"]);
    expect(
      schema.shape.dynamic_range.description?.replaceAll("`", "")
    ).toContain("WaveSpeed default: sdr");
    expect(happywanSchema.shape.resolution.unwrap().options).toEqual([
      "480p",
      "720p",
      "1080p",
    ]);
    expect("dynamic_range" in happywanSchema.shape).toBe(false);
    expect(schema.safeParse({ ...input, resolution: "4k" }).success).toBe(true);
    expect(
      happywanSchema.safeParse({ ...input, resolution: "4k" }).success
    ).toBe(false);
    expect(schema.safeParse({ ...input, resolution: "4K" }).success).toBe(
      false
    );
    expect(schema.shape.aspect_ratio.unwrap().options).toEqual(
      catalog.properties.aspect_ratio.enum
    );
    const properties = z.toJSONSchema(schema).properties as Record<
      string,
      { maxItems?: number }
    >;
    for (const key of [
      "reference_images",
      "reference_videos",
      "reference_audios",
    ] as const) {
      expect(properties[key]?.maxItems, key).toBe(
        catalog.properties[key].maxItems
      );
    }
    for (const key of [
      "duration",
      "resolution",
      "aspect_ratio",
      "generate_audio",
    ] as const) {
      expect(schema.shape[key].description?.replaceAll("`", "")).toContain(
        `WaveSpeed default: ${catalog.properties[key].default}`
      );
    }
  });

  it("accepts dynamic_range sdr anywhere and hdr only at 4k while keeping the reference rule", () => {
    for (const resolution of [undefined, "480p", "720p", "1080p", "4k"]) {
      const payload =
        resolution === undefined
          ? { ...input, dynamic_range: "sdr" }
          : { ...input, resolution, dynamic_range: "sdr" };
      expect(
        schema.safeParse(payload).success,
        `sdr at ${resolution ?? "default"}`
      ).toBe(true);
    }
    expect(
      schema.safeParse({ ...input, resolution: "4k", dynamic_range: "hdr" })
        .success
    ).toBe(true);
    for (const resolution of [undefined, "480p", "720p", "1080p"]) {
      const payload =
        resolution === undefined
          ? { ...input, dynamic_range: "hdr" }
          : { ...input, resolution, dynamic_range: "hdr" };
      const refused = schema.safeParse(payload);
      expect(refused.success, `hdr at ${resolution ?? "default"}`).toBe(false);
      expect(refused.error?.issues[0]?.path).toEqual(["dynamic_range"]);
      expect(refused.error?.issues[0]?.message).toBe(
        "HDR requires 4k resolution."
      );
    }
    for (const dynamic_range of ["bogus", "HDR", "HDR10", "", true]) {
      expect(
        schema.safeParse({ ...input, resolution: "4k", dynamic_range }).success,
        `bogus ${String(dynamic_range)}`
      ).toBe(false);
    }
    // Reference refine still applies with 4k HDR.
    expect(
      schema.safeParse({
        prompt: input.prompt,
        resolution: "4k",
        dynamic_range: "hdr",
      }).success
    ).toBe(false);
  });

  it("accepts every quoted request and refuses what WaveSpeed refused", () => {
    expect(evidence.quotes).toHaveLength(24);
    for (const quote of evidence.quotes) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(true);
    }
    expect(evidence.rejected).toHaveLength(5);
    for (const quote of evidence.rejected) {
      // 4k was added on 2026-12-17; every other 2026-12-16 refusal still holds.
      const expected = quote.case === "off-enum resolution 4k";
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(expected);
    }
  });

  it("refuses what the quote prices without checking", () => {
    // The quote only validates its price inputs, so it priced a request with
    // no reference, an empty body, an image field this model does not take,
    // an off-list aspect ratio and 51 reference images. The field docs
    // require a reference, and the published schema requires the prompt,
    // lists the ratios and takes at most 50 images.
    expect(evidence.unvalidated.map(({ case: label }) => label)).toEqual([
      "480p 2 s, prompt only (no reference)",
      "empty body",
      "unknown field image",
      "off-enum aspect_ratio 2:1",
      "51 reference images",
    ]);
    for (const quote of evidence.unvalidated) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(false);
    }
    expect(catalog.additionalProperties).toBe(false);
    expect(
      schema.parse({ ...input, image: "https://example.com/cat.jpg" })
    ).not.toHaveProperty("image");
  });

  it("needs at least one reference image, video or audio clip", () => {
    const { prompt } = input;
    for (const key of [
      "reference_images",
      "reference_videos",
      "reference_audios",
    ]) {
      expect(
        schema.safeParse({ prompt, [key]: ["https://example.com/ref"] })
          .success,
        key
      ).toBe(true);
    }
    const result = schema.safeParse({
      prompt,
      reference_images: [],
      reference_videos: [],
      reference_audios: [],
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(
      "Supply at least one reference image, video or audio clip."
    );
  });

  it("enforces the published duration range", () => {
    const { minimum, maximum } = catalog.properties.duration;
    for (const duration of [minimum, maximum]) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(true);
    }
    for (const duration of [minimum - 1, maximum + 1, 2.5]) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(false);
    }
  });
});

describe("WaveSpeed HappyWan video extend", () => {
  const schema = createWaveSpeed({ apiKey: "test" }).api.v3.alibaba.happywan
    .videoExtend.schema;
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/alibaba-happywan-video-extend-2026-12-16.json",
      "utf8"
    )
  ) as {
    request_schema: {
      required: string[];
      additionalProperties: boolean;
      "x-order-properties": string[];
      properties: {
        prompt: { description: string };
        direction: { enum: string[]; default: string };
        resolution: { enum: string[]; default: string };
        duration: { minimum: number; maximum: number; default: number };
        generate_audio: { default: boolean };
      };
    };
    quotes: { case: string; inputs: Record<string, unknown> }[];
    unvalidated: { case: string; inputs: Record<string, unknown> }[];
    rejected: { case: string; inputs: Record<string, unknown> }[];
  };
  const catalog = evidence.request_schema;
  const input = {
    prompt: "Continue the scene: the cat slowly blinks.",
    video: "https://example.com/cat.mp4",
  };

  it("matches the published fields, order, enums and provider defaults", () => {
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    // The published list is ["video", "prompt"]; zod lists shape order.
    expect([...(z.toJSONSchema(schema).required ?? [])].sort()).toEqual(
      [...catalog.required].sort()
    );
    expect(schema.parse(input)).toEqual(input);
    for (const key of ["direction", "resolution"] as const) {
      expect(schema.shape[key].unwrap().options).toEqual(
        catalog.properties[key].enum
      );
    }
    for (const key of [
      "direction",
      "resolution",
      "duration",
      "generate_audio",
    ] as const) {
      expect(schema.shape[key].description?.replaceAll("`", "")).toContain(
        `WaveSpeed default: ${catalog.properties[key].default}`
      );
    }
  });

  it("enforces the published duration range and prompt limit", () => {
    const { minimum, maximum } = catalog.properties.duration;
    for (const duration of [minimum, maximum]) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(true);
    }
    for (const duration of [minimum - 1, maximum + 1, 2.5]) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(false);
    }
    expect(catalog.properties.prompt.description).toContain(
      "Maximum 5000 characters"
    );
    expect(
      schema.safeParse({ ...input, prompt: "a".repeat(5000) }).success
    ).toBe(true);
    expect(
      schema.safeParse({ ...input, prompt: "a".repeat(5001) }).success
    ).toBe(false);
  });

  it("accepts every quoted request and refuses what WaveSpeed refused", () => {
    expect(evidence.quotes).toHaveLength(21);
    for (const quote of evidence.quotes) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(true);
    }
    expect(evidence.rejected.map(({ case: label }) => label)).toEqual([
      "off-enum direction sideways",
      "off-enum resolution 4k",
      "duration 1",
      "duration 46",
      "duration 2.5",
    ]);
    for (const quote of evidence.rejected) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(false);
    }
  });

  it("handles what the quote prices without checking", () => {
    // The quote only validates its price inputs, so it priced a body with no
    // video, one with no prompt, an empty body, an image field this model
    // does not take and an image URL in place of the video. The published
    // schema requires prompt and video and takes no other fields; a URL's
    // media type is not something the schema can check.
    expect(evidence.unvalidated.map(({ case: label }) => label)).toEqual([
      "no video",
      "no prompt",
      "empty body",
      "unknown field image",
      "image URL as video",
    ]);
    const [noVideo, noPrompt, empty, unknown, imageAsVideo] =
      evidence.unvalidated;
    expect(schema.safeParse(noVideo?.inputs).success).toBe(false);
    expect(schema.safeParse(noPrompt?.inputs).success).toBe(false);
    expect(schema.safeParse(empty?.inputs).success).toBe(false);
    expect(catalog.additionalProperties).toBe(false);
    expect(schema.parse(unknown?.inputs)).not.toHaveProperty("image");
    expect(schema.safeParse(imageAsVideo?.inputs).success).toBe(true);
  });
});

describe("WaveSpeed HappyWan Prime video extend", () => {
  const schema = createWaveSpeed({ apiKey: "test" }).api.v3.alibaba
    .happywanPrime.videoExtend.schema;
  const read = (path: string) =>
    JSON.parse(readFileSync(path, "utf8")) as {
      request_schema: {
        required: string[];
        additionalProperties: boolean;
        "x-order-properties": string[];
        properties: {
          prompt: { description: string };
          direction: { enum: string[]; default: string };
          resolution: { enum: string[]; default: string };
          duration: { minimum: number; maximum: number; default: number };
          generate_audio: { default: boolean };
        };
      };
      quotes: { case: string; inputs: Record<string, unknown> }[];
      unvalidated: { case: string; inputs: Record<string, unknown> }[];
      rejected: { case: string; inputs: Record<string, unknown> }[];
    };
  const evidence = read(
    "tests/fixtures/wavespeed-evidence/alibaba-happywan-prime-video-extend-2026-12-16.json"
  );
  const catalog = evidence.request_schema;
  const input = {
    prompt: "Continue the scene: the cat slowly blinks.",
    video: "https://example.com/cat.mp4",
  };

  it("widens HappyWan's resolution enum with 4k while keeping plain HappyWan on 480p-1080p", () => {
    const happywanSchema = createWaveSpeed({ apiKey: "test" }).api.v3.alibaba
      .happywan.videoExtend.schema;
    expect(schema.shape.resolution.unwrap().options).toEqual([
      "480p",
      "720p",
      "1080p",
      "4k",
    ]);
    expect(happywanSchema.shape.resolution.unwrap().options).toEqual([
      "480p",
      "720p",
      "1080p",
    ]);
    expect(schema.safeParse({ ...input, resolution: "4k" }).success).toBe(true);
    expect(
      happywanSchema.safeParse({ ...input, resolution: "4k" }).success
    ).toBe(false);
    expect(schema.safeParse({ ...input, resolution: "4K" }).success).toBe(
      false
    );
    expect(schema.safeParse({ ...input, resolution: "2k" }).success).toBe(
      false
    );
  });

  it("matches the published fields, order, enums and provider defaults", () => {
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    // The published list is ["video", "prompt"]; zod lists shape order.
    expect([...(z.toJSONSchema(schema).required ?? [])].sort()).toEqual(
      [...catalog.required].sort()
    );
    expect(schema.parse(input)).toEqual(input);
    expect(schema.shape.direction.unwrap().options).toEqual(
      catalog.properties.direction.enum
    );
    expect(schema.shape.resolution.unwrap().options).toEqual([
      ...catalog.properties.resolution.enum,
      "4k",
    ]);
    for (const key of [
      "direction",
      "resolution",
      "duration",
      "generate_audio",
    ] as const) {
      expect(schema.shape[key].description?.replaceAll("`", "")).toContain(
        `WaveSpeed default: ${catalog.properties[key].default}`
      );
    }
  });

  it("enforces the published duration range and prompt limit", () => {
    const { minimum, maximum } = catalog.properties.duration;
    for (const duration of [minimum, maximum]) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(true);
    }
    for (const duration of [minimum - 1, maximum + 1, 2.5]) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(false);
    }
    expect(catalog.properties.prompt.description).toContain(
      "Maximum 5000 characters"
    );
    expect(
      schema.safeParse({ ...input, prompt: "a".repeat(5000) }).success
    ).toBe(true);
    expect(
      schema.safeParse({ ...input, prompt: "a".repeat(5001) }).success
    ).toBe(false);
  });

  it("accepts every quoted request and refuses what WaveSpeed refused", () => {
    expect(evidence.quotes).toHaveLength(21);
    for (const quote of evidence.quotes) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(true);
    }
    expect(evidence.rejected.map(({ case: label }) => label)).toEqual([
      "off-enum direction sideways",
      "off-enum resolution 4k",
      "duration 1",
      "duration 46",
      "duration 2.5",
    ]);
    for (const quote of evidence.rejected) {
      // 4k was added on 2026-12-17; every other 2026-12-16 refusal still holds.
      const expected = quote.case === "off-enum resolution 4k";
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(expected);
    }
  });

  it("handles what the quote prices without checking", () => {
    // The quote only validates its price inputs, so it priced a body with no
    // video, one with no prompt, an empty body, an image field this model
    // does not take and an image URL in place of the video. The published
    // schema requires prompt and video and takes no other fields; a URL's
    // media type is not something the schema can check.
    expect(evidence.unvalidated.map(({ case: label }) => label)).toEqual([
      "no video",
      "no prompt",
      "empty body",
      "unknown field image",
      "image URL as video",
    ]);
    const [noVideo, noPrompt, empty, unknown, imageAsVideo] =
      evidence.unvalidated;
    expect(schema.safeParse(noVideo?.inputs).success).toBe(false);
    expect(schema.safeParse(noPrompt?.inputs).success).toBe(false);
    expect(schema.safeParse(empty?.inputs).success).toBe(false);
    expect(catalog.additionalProperties).toBe(false);
    expect(schema.parse(unknown?.inputs)).not.toHaveProperty("image");
    expect(schema.safeParse(imageAsVideo?.inputs).success).toBe(true);
  });
});

describe("WaveSpeed HappyWan motion control", () => {
  const schema = createWaveSpeed({ apiKey: "test" }).api.v3.alibaba.happywan
    .motionControl.schema;
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/alibaba-happywan-motion-control-2026-12-16.json",
      "utf8"
    )
  ) as {
    request_schema: {
      required: string[];
      additionalProperties: boolean;
      "x-order-properties": string[];
      properties: {
        prompt: { description: string };
        reference_images: { maxItems: number };
        resolution: { enum: string[]; default: string };
        generate_audio: { default: boolean };
      };
    };
    quotes: { case: string; inputs: Record<string, unknown> }[];
    unvalidated: { case: string; inputs: Record<string, unknown> }[];
    rejected: { case: string; inputs: Record<string, unknown> }[];
  };
  const catalog = evidence.request_schema;
  const input = {
    video: "https://example.com/motion.mp4",
    prompt: "A knight in silver armor.",
  };

  it("matches the published fields, order, enums, limits and defaults", () => {
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect(z.toJSONSchema(schema).required).toEqual(catalog.required);
    expect(schema.parse(input)).toEqual(input);
    expect(schema.shape.resolution.unwrap().options).toEqual(
      catalog.properties.resolution.enum
    );
    const properties = z.toJSONSchema(schema).properties as Record<
      string,
      { maxItems?: number }
    >;
    expect(properties.reference_images?.maxItems).toBe(
      catalog.properties.reference_images.maxItems
    );
    for (const key of ["resolution", "generate_audio"] as const) {
      expect(schema.shape[key].description?.replaceAll("`", "")).toContain(
        `WaveSpeed default: ${catalog.properties[key].default}`
      );
    }
  });

  it("requires a reference image or character prompt and caps both", () => {
    expect(
      schema.safeParse({
        video: input.video,
        reference_images: ["https://example.com/char.jpg"],
      }).success
    ).toBe(true);
    expect(schema.safeParse(input).success).toBe(true);

    const missing = schema.safeParse({ video: input.video });
    expect(missing.success).toBe(false);
    expect(missing.error?.issues[0]?.message).toBe(
      "Supply at least one reference image or describe the character in prompt."
    );
    expect(
      schema.safeParse({
        video: input.video,
        reference_images: [],
        prompt: "   ",
      }).success
    ).toBe(false);

    expect(catalog.properties.prompt.description).toContain(
      "Maximum 5,000 characters"
    );
    expect(
      schema.safeParse({ ...input, prompt: "a".repeat(5000) }).success
    ).toBe(true);
    expect(
      schema.safeParse({ ...input, prompt: "a".repeat(5001) }).success
    ).toBe(false);
    expect(
      schema.safeParse({
        video: input.video,
        reference_images: Array.from(
          { length: 50 },
          (_, i) => `https://example.com/${i}.jpg`
        ),
      }).success
    ).toBe(true);
    expect(
      schema.safeParse({
        video: input.video,
        reference_images: Array.from(
          { length: 51 },
          (_, i) => `https://example.com/${i}.jpg`
        ),
      }).success
    ).toBe(false);
  });

  it("accepts every quoted request and refuses what WaveSpeed refused", () => {
    expect(evidence.quotes).toHaveLength(14);
    for (const quote of evidence.quotes) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(true);
    }
    expect(evidence.rejected.map(({ case: label }) => label)).toEqual([
      "off-enum resolution 4k",
      "off-enum resolution 720P",
    ]);
    for (const quote of evidence.rejected) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(false);
    }
  });

  it("handles what the quote prices without checking", () => {
    expect(evidence.unvalidated.map(({ case: label }) => label)).toEqual([
      "video only (no reference_images or prompt)",
      "empty reference_images and no prompt",
      "480p, no video",
      "empty body",
      "unknown field duration",
      "image URL as video",
      "51 reference_images",
      "prompt 5001 chars",
    ]);
    const [
      videoOnly,
      emptyRefs,
      noVideo,
      empty,
      unknown,
      imageAsVideo,
      tooManyImages,
      longPrompt,
    ] = evidence.unvalidated;
    for (const bad of [
      videoOnly,
      emptyRefs,
      noVideo,
      empty,
      tooManyImages,
      longPrompt,
    ]) {
      expect(schema.safeParse(bad?.inputs).success, bad?.case).toBe(false);
    }
    expect(catalog.additionalProperties).toBe(false);
    expect(schema.parse(unknown?.inputs)).not.toHaveProperty("duration");
    expect(schema.safeParse(imageAsVideo?.inputs).success).toBe(true);
  });
});

describe("WaveSpeed HappyWan Prime motion control", () => {
  const schema = createWaveSpeed({ apiKey: "test" }).api.v3.alibaba
    .happywanPrime.motionControl.schema;
  const read = (path: string) =>
    JSON.parse(readFileSync(path, "utf8")) as {
      request_schema: {
        required: string[];
        additionalProperties: boolean;
        "x-order-properties": string[];
        properties: {
          prompt: { description: string };
          reference_images: { maxItems: number };
          resolution: { enum: string[]; default: string };
          generate_audio: { default: boolean };
        };
      };
      quotes: { case: string; inputs: Record<string, unknown> }[];
      unvalidated: { case: string; inputs: Record<string, unknown> }[];
      rejected: { case: string; inputs: Record<string, unknown> }[];
    };
  const evidence = read(
    "tests/fixtures/wavespeed-evidence/alibaba-happywan-prime-motion-control-2026-12-16.json"
  );
  const catalog = evidence.request_schema;
  const input = {
    video: "https://example.com/motion.mp4",
    prompt: "A knight in silver armor.",
  };

  it("widens HappyWan's resolution enum with 4k while keeping plain HappyWan on 480p-1080p", () => {
    const happywanSchema = createWaveSpeed({ apiKey: "test" }).api.v3.alibaba
      .happywan.motionControl.schema;
    expect(schema.shape.resolution.unwrap().options).toEqual([
      "480p",
      "720p",
      "1080p",
      "4k",
    ]);
    expect(happywanSchema.shape.resolution.unwrap().options).toEqual([
      "480p",
      "720p",
      "1080p",
    ]);
    expect(schema.safeParse({ ...input, resolution: "4k" }).success).toBe(true);
    expect(
      happywanSchema.safeParse({ ...input, resolution: "4k" }).success
    ).toBe(false);
    expect(schema.safeParse({ ...input, resolution: "4K" }).success).toBe(
      false
    );
    expect(schema.safeParse({ ...input, resolution: "2k" }).success).toBe(
      false
    );
  });

  it("matches the published fields, order, enums, limits and defaults", () => {
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect(z.toJSONSchema(schema).required).toEqual(catalog.required);
    expect(schema.parse(input)).toEqual(input);
    expect(schema.shape.resolution.unwrap().options).toEqual([
      ...catalog.properties.resolution.enum,
      "4k",
    ]);
    const properties = z.toJSONSchema(schema).properties as Record<
      string,
      { maxItems?: number }
    >;
    expect(properties.reference_images?.maxItems).toBe(
      catalog.properties.reference_images.maxItems
    );
    for (const key of ["resolution", "generate_audio"] as const) {
      expect(schema.shape[key].description?.replaceAll("`", "")).toContain(
        `WaveSpeed default: ${catalog.properties[key].default}`
      );
    }
  });

  it("requires a reference image or character prompt and caps both", () => {
    expect(
      schema.safeParse({
        video: input.video,
        reference_images: ["https://example.com/char.jpg"],
      }).success
    ).toBe(true);
    expect(schema.safeParse(input).success).toBe(true);

    const missing = schema.safeParse({ video: input.video });
    expect(missing.success).toBe(false);
    expect(missing.error?.issues[0]?.message).toBe(
      "Supply at least one reference image or describe the character in prompt."
    );
    expect(
      schema.safeParse({
        video: input.video,
        reference_images: [],
        prompt: "   ",
      }).success
    ).toBe(false);

    expect(catalog.properties.prompt.description).toContain(
      "Maximum 5,000 characters"
    );
    expect(
      schema.safeParse({ ...input, prompt: "a".repeat(5000) }).success
    ).toBe(true);
    expect(
      schema.safeParse({ ...input, prompt: "a".repeat(5001) }).success
    ).toBe(false);
    expect(
      schema.safeParse({
        video: input.video,
        reference_images: Array.from(
          { length: 50 },
          (_, i) => `https://example.com/${i}.jpg`
        ),
      }).success
    ).toBe(true);
    expect(
      schema.safeParse({
        video: input.video,
        reference_images: Array.from(
          { length: 51 },
          (_, i) => `https://example.com/${i}.jpg`
        ),
      }).success
    ).toBe(false);
  });

  it("accepts every quoted request and refuses what WaveSpeed refused", () => {
    expect(evidence.quotes).toHaveLength(14);
    for (const quote of evidence.quotes) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(true);
    }
    expect(evidence.rejected.map(({ case: label }) => label)).toEqual([
      "off-enum resolution 4k",
      "off-enum resolution 720P",
    ]);
    for (const quote of evidence.rejected) {
      // 4k was added on 2026-12-17; uppercase 720P is still refused.
      const expected = quote.case === "off-enum resolution 4k";
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(expected);
    }
  });

  it("handles what the quote prices without checking", () => {
    expect(evidence.unvalidated.map(({ case: label }) => label)).toEqual([
      "video only (no reference_images or prompt)",
      "empty reference_images and no prompt",
      "480p, no video",
      "empty body",
      "unknown field duration",
      "image URL as video",
      "51 reference_images",
      "prompt 5001 chars",
    ]);
    const [
      videoOnly,
      emptyRefs,
      noVideo,
      empty,
      unknown,
      imageAsVideo,
      tooManyImages,
      longPrompt,
    ] = evidence.unvalidated;
    for (const bad of [
      videoOnly,
      emptyRefs,
      noVideo,
      empty,
      tooManyImages,
      longPrompt,
    ]) {
      expect(schema.safeParse(bad?.inputs).success, bad?.case).toBe(false);
    }
    expect(catalog.additionalProperties).toBe(false);
    expect(schema.parse(unknown?.inputs)).not.toHaveProperty("duration");
    expect(schema.safeParse(imageAsVideo?.inputs).success).toBe(true);
  });
});

describe("WaveSpeed HappyWan talking avatar", () => {
  const schema = createWaveSpeed({ apiKey: "test" }).api.v3.alibaba.happywan
    .talkingAvatar.schema;
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/alibaba-happywan-talking-avatar-2026-12-16.json",
      "utf8"
    )
  ) as {
    request_schema: {
      required: string[];
      additionalProperties: boolean;
      "x-order-properties": string[];
      properties: {
        prompt: { description: string };
        resolution: { enum: string[]; default: string };
      };
    };
    quotes: { case: string; inputs: Record<string, unknown> }[];
    unvalidated: { case: string; inputs: Record<string, unknown> }[];
    rejected: { case: string; inputs: Record<string, unknown> }[];
  };
  const catalog = evidence.request_schema;
  const input = {
    image: "https://example.com/portrait.jpg",
    audio: "https://example.com/speech.mp3",
  };

  it("matches the published fields, order, enums, limits and defaults", () => {
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect(z.toJSONSchema(schema).required).toEqual(catalog.required);
    expect(schema.parse(input)).toEqual(input);
    expect(schema.shape.resolution.unwrap().options).toEqual(
      catalog.properties.resolution.enum
    );
    expect(schema.shape.resolution.description?.replaceAll("`", "")).toContain(
      `WaveSpeed default: ${catalog.properties.resolution.default}`
    );
    expect(catalog.properties.prompt.description).toContain(
      "Maximum 5,000 characters"
    );
    expect(
      schema.safeParse({ ...input, prompt: "a".repeat(5000) }).success
    ).toBe(true);
    expect(
      schema.safeParse({ ...input, prompt: "a".repeat(5001) }).success
    ).toBe(false);
  });

  it("accepts every quoted request and refuses what WaveSpeed refused", () => {
    expect(evidence.quotes).toHaveLength(19);
    for (const quote of evidence.quotes) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(true);
    }
    expect(evidence.rejected.map(({ case: label }) => label)).toEqual([
      "off-enum resolution 4k",
      "uppercase resolution 720P",
    ]);
    for (const quote of evidence.rejected) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(false);
    }
  });

  it("handles what the quote prices without checking", () => {
    expect(evidence.unvalidated.map(({ case: label }) => label)).toEqual([
      "no image",
      "no audio",
      "empty body",
      "prompt 5,001 characters",
      "unknown field duration 10",
      "video as audio jump.mp4 8.04 s",
    ]);
    const [noImage, noAudio, empty, longPrompt, unknown, videoAsAudio] =
      evidence.unvalidated;
    for (const bad of [noImage, noAudio, empty, longPrompt]) {
      expect(schema.safeParse(bad?.inputs).success, bad?.case).toBe(false);
    }
    expect(catalog.additionalProperties).toBe(false);
    expect(schema.parse(unknown?.inputs)).not.toHaveProperty("duration");
    expect(schema.safeParse(videoAsAudio?.inputs).success).toBe(true);
  });
});

describe("WaveSpeed HappyWan Prime talking avatar", () => {
  const schema = createWaveSpeed({ apiKey: "test" }).api.v3.alibaba
    .happywanPrime.talkingAvatar.schema;
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/alibaba-happywan-prime-talking-avatar-2026-12-16.json",
      "utf8"
    )
  ) as {
    request_schema: {
      required: string[];
      additionalProperties: boolean;
      "x-order-properties": string[];
      properties: {
        prompt: { description: string };
        resolution: { enum: string[]; default: string };
      };
    };
    quotes: { case: string; inputs: Record<string, unknown> }[];
    unvalidated: { case: string; inputs: Record<string, unknown> }[];
    rejected: { case: string; inputs: Record<string, unknown> }[];
  };
  const catalog = evidence.request_schema;
  const input = {
    image: "https://example.com/portrait.jpg",
    audio: "https://example.com/speech.mp3",
  };

  it("matches the published fields, order, enums, limits and defaults", () => {
    const happywanSchema = createWaveSpeed({ apiKey: "test" }).api.v3.alibaba
      .happywan.talkingAvatar.schema;
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect(z.toJSONSchema(schema).required).toEqual(catalog.required);
    expect(schema.parse(input)).toEqual(input);
    expect(schema.shape.resolution.unwrap().options).toEqual([
      ...catalog.properties.resolution.enum,
      "4k",
    ]);
    expect(happywanSchema.shape.resolution.unwrap().options).toEqual([
      "480p",
      "720p",
      "1080p",
    ]);
    expect(schema.safeParse({ ...input, resolution: "4k" }).success).toBe(true);
    expect(
      happywanSchema.safeParse({ ...input, resolution: "4k" }).success
    ).toBe(false);
    expect(schema.safeParse({ ...input, resolution: "4K" }).success).toBe(
      false
    );
    expect(schema.shape.resolution.description?.replaceAll("`", "")).toContain(
      `WaveSpeed default: ${catalog.properties.resolution.default}`
    );
    expect(catalog.properties.prompt.description).toContain(
      "Maximum 5,000 characters"
    );
    expect(
      schema.safeParse({ ...input, prompt: "a".repeat(5000) }).success
    ).toBe(true);
    expect(
      schema.safeParse({ ...input, prompt: "a".repeat(5001) }).success
    ).toBe(false);
  });

  it("accepts every quoted request and refuses what WaveSpeed refused", () => {
    expect(evidence.quotes).toHaveLength(19);
    for (const quote of evidence.quotes) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(true);
    }
    expect(evidence.rejected.map(({ case: label }) => label)).toEqual([
      "off-enum resolution 4k",
      "uppercase resolution 720P",
    ]);
    for (const quote of evidence.rejected) {
      // 4k was added on 2026-12-17; uppercase 720P is still refused.
      const expected = quote.case === "off-enum resolution 4k";
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(expected);
    }
  });

  it("handles what the quote prices without checking", () => {
    expect(evidence.unvalidated.map(({ case: label }) => label)).toEqual([
      "no image",
      "no audio",
      "empty body",
      "prompt 5,001 characters",
      "unknown field duration 10",
      "video as audio jump.mp4 8.04 s",
    ]);
    const [noImage, noAudio, empty, longPrompt, unknown, videoAsAudio] =
      evidence.unvalidated;
    for (const bad of [noImage, noAudio, empty, longPrompt]) {
      expect(schema.safeParse(bad?.inputs).success, bad?.case).toBe(false);
    }
    expect(catalog.additionalProperties).toBe(false);
    expect(schema.parse(unknown?.inputs)).not.toHaveProperty("duration");
    expect(schema.safeParse(videoAsAudio?.inputs).success).toBe(true);
  });
});

describe("WaveSpeed PixVerse V7 text-to-video", () => {
  const schema = createWaveSpeed({ apiKey: "test" }).api.v3.pixverse.pixverseV7
    .textToVideo.schema;
  interface Quote {
    case: string;
    inputs: Record<string, unknown>;
    promptRepeat?: { char: string; count: number };
  }
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/pixverse-pixverse-v7-text-to-video-2026-12-16.json",
      "utf8"
    )
  ) as {
    request_schema: {
      required: string[];
      additionalProperties: boolean;
      "x-order-properties": string[];
      properties: {
        prompt: { maxLength: number };
        aspect_ratio: { enum: string[]; default: string };
        resolution: { enum: string[]; default: string };
        duration: { minimum: number; maximum: number; default: number };
        generate_audio_switch: { default: boolean };
        seed: { minimum: number; maximum: number };
      };
    };
    quotes: Quote[];
    unvalidated: Quote[];
    rejected: Quote[];
  };
  const catalog = evidence.request_schema;
  const input = { prompt: "A cat slowly blinks." };
  // The fixture stores a long probe prompt as a repeated character.
  const body = ({ inputs, promptRepeat }: Quote) =>
    promptRepeat
      ? { ...inputs, prompt: promptRepeat.char.repeat(promptRepeat.count) }
      : inputs;

  it("matches the published fields, order, enums, bounds and defaults", () => {
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect(z.toJSONSchema(schema).required).toEqual(catalog.required);
    expect(schema.parse(input)).toEqual(input);
    for (const key of ["resolution", "aspect_ratio"] as const) {
      expect(schema.shape[key].unwrap().options).toEqual(
        catalog.properties[key].enum
      );
    }
    for (const key of [
      "duration",
      "resolution",
      "aspect_ratio",
      "generate_audio_switch",
    ] as const) {
      expect(schema.shape[key].description?.replaceAll("`", "")).toContain(
        `WaveSpeed default: ${catalog.properties[key].default}`
      );
    }
    const json = z.toJSONSchema(schema) as {
      properties: Record<
        string,
        { maxLength?: number; minimum?: number; maximum?: number }
      >;
    };
    expect(json.properties.prompt?.maxLength).toBe(
      catalog.properties.prompt.maxLength
    );
    expect(json.properties.seed?.minimum).toBe(catalog.properties.seed.minimum);
    expect(json.properties.seed?.maximum).toBe(catalog.properties.seed.maximum);
  });

  it("accepts every quoted request and refuses what WaveSpeed refused", () => {
    expect(evidence.quotes).toHaveLength(20);
    for (const quote of evidence.quotes) {
      expect(schema.safeParse(body(quote)).success, quote.case).toBe(true);
    }
    expect(evidence.rejected).toHaveLength(4);
    for (const quote of evidence.rejected) {
      expect(schema.safeParse(body(quote)).success, quote.case).toBe(false);
    }
  });

  it("handles what the quote prices without checking", () => {
    // The quote only validates its price inputs (duration and resolution),
    // so it priced an off-list aspect ratio, an image field this model does
    // not take, an empty body, a prompt over the published 20,000-character
    // limit and a negative seed. The published schema lists the ratios,
    // allows no other fields, requires the prompt and bounds both.
    expect(evidence.unvalidated.map(({ case: label }) => label)).toEqual([
      "aspect_ratio 2:1 (off-enum)",
      "unknown field image, 480p 3 s",
      "empty body",
      "prompt 20001 chars (over maxLength 20000), 480p 3 s",
      "seed -1 (under minimum 0), 480p 3 s",
    ]);
    const [offEnum, image, empty, longPrompt, negativeSeed] =
      evidence.unvalidated;
    expect(schema.safeParse(offEnum?.inputs).success).toBe(false);
    expect(catalog.additionalProperties).toBe(false);
    expect(schema.parse(image?.inputs)).not.toHaveProperty("image");
    expect(schema.safeParse(empty?.inputs).success).toBe(false);
    expect(longPrompt && body(longPrompt).prompt).toHaveLength(20001);
    expect(longPrompt && schema.safeParse(body(longPrompt)).success).toBe(
      false
    );
    expect(schema.safeParse(negativeSeed?.inputs).success).toBe(false);
  });

  it("enforces the published duration range", () => {
    const { minimum, maximum } = catalog.properties.duration;
    for (const duration of [minimum, maximum]) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(true);
    }
    for (const duration of [minimum - 1, maximum + 1, 3.5]) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(false);
    }
  });
});

describe("WaveSpeed PixVerse V7 image-to-video", () => {
  const schema = createWaveSpeed({ apiKey: "test" }).api.v3.pixverse.pixverseV7
    .imageToVideo.schema;
  interface Quote {
    case: string;
    inputs: Record<string, unknown>;
    promptRepeat?: { char: string; count: number };
  }
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/pixverse-pixverse-v7-image-to-video-2026-12-16.json",
      "utf8"
    )
  ) as {
    request_schema: {
      required: string[];
      additionalProperties: boolean;
      "x-order-properties": string[];
      properties: {
        prompt: { maxLength: number };
        image: { type: string };
        resolution: { enum: string[]; default: string };
        duration: { minimum: number; maximum: number; default: number };
        generate_audio_switch: { default: boolean };
        seed: { minimum: number; maximum: number };
      };
    };
    quotes: Quote[];
    unvalidated: Quote[];
    rejected: Quote[];
  };
  const catalog = evidence.request_schema;
  const input = {
    prompt: "The cat slowly blinks.",
    image: "https://example.com/cat.jpg",
  };
  // The fixture stores a long probe prompt as a repeated character.
  const body = ({ inputs, promptRepeat }: Quote) =>
    promptRepeat
      ? { ...inputs, prompt: promptRepeat.char.repeat(promptRepeat.count) }
      : inputs;

  it("matches the published fields, order, enums, bounds and defaults", () => {
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect([...(z.toJSONSchema(schema).required ?? [])].sort()).toEqual(
      [...catalog.required].sort()
    );
    expect(schema.parse(input)).toEqual(input);
    expect(schema.shape.resolution.unwrap().options).toEqual(
      catalog.properties.resolution.enum
    );
    for (const key of [
      "duration",
      "resolution",
      "generate_audio_switch",
    ] as const) {
      expect(schema.shape[key].description?.replaceAll("`", "")).toContain(
        `WaveSpeed default: ${catalog.properties[key].default}`
      );
    }
    const json = z.toJSONSchema(schema) as {
      properties: Record<
        string,
        { maxLength?: number; minimum?: number; maximum?: number }
      >;
    };
    expect(json.properties.prompt?.maxLength).toBe(
      catalog.properties.prompt.maxLength
    );
    expect(json.properties.seed?.minimum).toBe(catalog.properties.seed.minimum);
    expect(json.properties.seed?.maximum).toBe(catalog.properties.seed.maximum);
  });

  it("accepts every quoted request and refuses what WaveSpeed refused", () => {
    expect(evidence.quotes).toHaveLength(20);
    for (const quote of evidence.quotes) {
      expect(schema.safeParse(body(quote)).success, quote.case).toBe(true);
    }
    expect(evidence.rejected).toHaveLength(4);
    for (const quote of evidence.rejected) {
      expect(schema.safeParse(body(quote)).success, quote.case).toBe(false);
    }
  });

  it("handles what the quote prices without checking", () => {
    // The quote only validates its price inputs (duration and resolution),
    // so it priced an aspect_ratio field this model does not take, a missing
    // image, an empty body, a prompt over the published 20,000-character
    // limit and a negative seed. The published schema allows no extra fields,
    // requires both prompt and image, and bounds prompt length and seed.
    expect(evidence.unvalidated.map(({ case: label }) => label)).toEqual([
      "unknown field aspect_ratio, 480p 3 s",
      "missing image, 480p 3 s",
      "empty body",
      "prompt 20001 chars (over maxLength 20000), 480p 3 s",
      "seed -1 (under minimum 0), 480p 3 s",
    ]);
    const [aspectRatio, missingImage, empty, longPrompt, negativeSeed] =
      evidence.unvalidated;
    expect(catalog.additionalProperties).toBe(false);
    expect(schema.parse(aspectRatio?.inputs)).not.toHaveProperty(
      "aspect_ratio"
    );
    expect(schema.safeParse(missingImage?.inputs).success).toBe(false);
    expect(schema.safeParse(empty?.inputs).success).toBe(false);
    expect(longPrompt && body(longPrompt).prompt).toHaveLength(20001);
    expect(longPrompt && schema.safeParse(body(longPrompt)).success).toBe(
      false
    );
    expect(schema.safeParse(negativeSeed?.inputs).success).toBe(false);
  });

  it("enforces the published duration range", () => {
    const { minimum, maximum } = catalog.properties.duration;
    for (const duration of [minimum, maximum]) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(true);
    }
    for (const duration of [minimum - 1, maximum + 1, 3.5]) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(false);
    }
  });
});

describe("WaveSpeed PixVerse V7 reference-to-video", () => {
  const schema = createWaveSpeed({ apiKey: "test" }).api.v3.pixverse.pixverseV7
    .referenceToVideo.schema;
  interface Quote {
    case: string;
    inputs: Record<string, unknown>;
    promptRepeat?: { char: string; count: number };
  }
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/pixverse-pixverse-v7-reference-to-video-2026-12-16.json",
      "utf8"
    )
  ) as {
    request_schema: {
      required: string[];
      additionalProperties: boolean;
      "x-order-properties": string[];
      properties: {
        prompt: { maxLength: number };
        images: {
          maxItems: number;
          items: {
            required: string[];
            "x-order-properties": string[];
            properties: { type: { enum: string[]; default: string } };
          };
        };
        videos: { maxItems: number };
        audios: { maxItems: number };
        aspect_ratio: { enum: string[]; default: string };
        resolution: { enum: string[]; default: string };
        duration: { minimum: number; maximum: number; default: number };
        generate_audio_switch: { default: boolean };
        seed: { minimum: number; maximum: number };
      };
    };
    quotes: Quote[];
    unvalidated: Quote[];
    rejected: Quote[];
  };
  const catalog = evidence.request_schema;
  const input = { prompt: "A cat slowly blinks." };
  // The fixture stores a long probe prompt as a repeated character.
  const body = ({ inputs, promptRepeat }: Quote) =>
    promptRepeat
      ? { ...inputs, prompt: promptRepeat.char.repeat(promptRepeat.count) }
      : inputs;

  it("matches the published fields, order, enums, bounds and defaults", () => {
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect(z.toJSONSchema(schema).required).toEqual(catalog.required);
    expect(catalog.required).toEqual(["prompt"]);
    expect(schema.parse(input)).toEqual(input);
    expect(schema.shape.resolution.unwrap().options).toEqual(
      catalog.properties.resolution.enum
    );
    expect(schema.shape.aspect_ratio.unwrap().options).toEqual(
      catalog.properties.aspect_ratio.enum
    );
    const image = schema.shape.images.unwrap().element;
    expect(Object.keys(image.shape)).toEqual(
      catalog.properties.images.items["x-order-properties"]
    );
    expect(z.toJSONSchema(image).required).toEqual(
      catalog.properties.images.items.required
    );
    expect(image.shape.type.unwrap().options).toEqual(
      catalog.properties.images.items.properties.type.enum
    );
    expect(image.shape.type.description?.replaceAll("`", "")).toContain(
      `WaveSpeed default: ${catalog.properties.images.items.properties.type.default}`
    );
    for (const key of [
      "aspect_ratio",
      "duration",
      "resolution",
      "generate_audio_switch",
    ] as const) {
      expect(schema.shape[key].description?.replaceAll("`", "")).toContain(
        `WaveSpeed default: ${catalog.properties[key].default}`
      );
    }
    const json = z.toJSONSchema(schema) as {
      properties: Record<
        string,
        {
          maxLength?: number;
          maxItems?: number;
          minimum?: number;
          maximum?: number;
        }
      >;
    };
    expect(json.properties.prompt?.maxLength).toBe(
      catalog.properties.prompt.maxLength
    );
    for (const key of ["images", "videos", "audios"] as const) {
      expect(json.properties[key]?.maxItems, key).toBe(
        catalog.properties[key].maxItems
      );
    }
    expect(json.properties.seed?.minimum).toBe(catalog.properties.seed.minimum);
    expect(json.properties.seed?.maximum).toBe(catalog.properties.seed.maximum);
  });

  it("accepts every quoted request and refuses what WaveSpeed refused", () => {
    expect(evidence.quotes).toHaveLength(28);
    for (const quote of evidence.quotes) {
      expect(schema.safeParse(body(quote)).success, quote.case).toBe(true);
    }
    // The quote checks its price inputs: a sixth reference video, an
    // off-enum resolution and a duration outside 3-60 s or not whole.
    expect(evidence.rejected.map(({ case: label }) => label)).toEqual([
      "6 reference videos (cat 3.0 s x6)",
      "off-enum resolution 4k",
      "duration 2",
      "duration 61",
      "duration 3.5",
    ]);
    for (const quote of evidence.rejected) {
      expect(schema.safeParse(body(quote)).success, quote.case).toBe(false);
    }
  });

  it("handles what the quote prices without checking", () => {
    // The quote validates only duration, resolution and videos, so it priced
    // a body with no reference, an empty body, an off-enum aspect ratio, an
    // unknown field, 31 images, 6 audio clips, a prompt over 20,000
    // characters and images sent as plain URLs. The published schema
    // requires only the prompt (llms.txt's required example is prompt-only),
    // allows no extra fields and bounds the rest.
    expect(evidence.unvalidated.map(({ case: label }) => label)).toEqual([
      "480p 3 s, prompt only (no reference)",
      "empty body",
      "off-enum aspect_ratio 2:1",
      "unknown field image",
      "31 reference images",
      "6 reference audios",
      "prompt 20,001 characters",
      "images as plain URL strings",
    ]);
    const [
      promptOnly,
      empty,
      aspectRatio,
      unknownField,
      images31,
      audios6,
      longPrompt,
      plainImages,
    ] = evidence.unvalidated;
    expect(promptOnly && schema.safeParse(body(promptOnly)).success).toBe(true);
    expect(catalog.additionalProperties).toBe(false);
    expect(unknownField && schema.parse(body(unknownField))).not.toHaveProperty(
      "image"
    );
    expect(longPrompt && body(longPrompt).prompt).toHaveLength(20001);
    for (const quote of [
      empty,
      aspectRatio,
      images31,
      audios6,
      longPrompt,
      plainImages,
    ]) {
      expect(quote && schema.safeParse(body(quote)).success, quote?.case).toBe(
        false
      );
    }
  });

  it("enforces the published duration range", () => {
    const { minimum, maximum } = catalog.properties.duration;
    for (const duration of [minimum, maximum]) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(true);
    }
    for (const duration of [minimum - 1, maximum + 1, 3.5]) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(false);
    }
  });
});

describe("WaveSpeed FLUX 3.1 Video video edit", () => {
  const schema = createWaveSpeed({ apiKey: "test" }).api.v3.blackForestLabs
    .flux3p1Video.videoEdit.schema;
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/black-forest-labs-flux-3.1-video-video-edit-2026-12-16.json",
      "utf8"
    )
  ) as {
    request_schema: {
      required: string[];
      additionalProperties: boolean;
      "x-order-properties": string[];
      properties: {
        images: { maxItems: number };
        resolution: { enum: string[]; default: string };
        mode: { enum: string[]; default: string };
      };
    };
    quotes: { case: string; inputs: Record<string, unknown> }[];
    unvalidated: { case: string; inputs: Record<string, unknown> }[];
    rejected: { case: string; inputs: Record<string, unknown> }[];
  };
  const catalog = evidence.request_schema;
  const input = {
    video: "https://example.com/cat.mp4",
    prompt: "Make the cat's fur bright orange.",
  };

  it("wires api.v3.blackForestLabs.flux3p1Video.videoEdit to POST /api/v3/black-forest-labs/flux-3.1-video/video-edit", async () => {
    const { requests, fetch } = capture(() => jsonResponse(COMPLETED));
    const client = createWaveSpeed({ apiKey: "ws-key", fetch });

    expect(Object.keys(client.api.v3.blackForestLabs)).toEqual(
      expect.arrayContaining(["flux3", "flux3p1Image", "flux3p1Video"])
    );
    expect(Object.keys(client.api.v3.blackForestLabs.flux3p1Video)).toEqual([
      "imageToVideo",
      "referenceToVideo",
      "textToVideo",
      "videoEdit",
    ]);
    const payload = {
      ...input,
      resolution: "720p" as const,
      mode: "fast" as const,
    };
    await client.api.v3.blackForestLabs.flux3p1Video.videoEdit(payload);
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe(
      "https://api.wavespeed.ai/api/v3/black-forest-labs/flux-3.1-video/video-edit"
    );
    expect(requests[0].init.method).toBe("POST");
    expect(JSON.parse(String(requests[0].init.body))).toEqual(payload);
  });

  it("matches the published fields, order, enums, bounds and defaults", () => {
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect(z.toJSONSchema(schema).required).toEqual(catalog.required);
    expect(catalog.required).toEqual(["video", "prompt"]);
    expect(schema.parse(input)).toEqual(input);
    for (const key of ["resolution", "mode"] as const) {
      expect(schema.shape[key].unwrap().options).toEqual(
        catalog.properties[key].enum
      );
      expect(schema.shape[key].description?.replaceAll("`", "")).toContain(
        `WaveSpeed default: ${catalog.properties[key].default}`
      );
    }
    const json = z.toJSONSchema(schema) as {
      properties: Record<string, { maxItems?: number }>;
    };
    expect(json.properties.images?.maxItems).toBe(
      catalog.properties.images.maxItems
    );
    expect("duration" in schema.shape).toBe(false);
  });

  it("accepts every quoted request and refuses what WaveSpeed refused", () => {
    expect(evidence.quotes).toHaveLength(20);
    for (const quote of evidence.quotes) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(true);
    }
    expect(evidence.rejected.map(({ case: label }) => label)).toEqual([
      "off-enum resolution 480p",
      "uppercase resolution 2K",
      "off-enum mode standard",
      "uppercase mode FAST",
    ]);
    for (const quote of evidence.rejected) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(false);
    }
  });

  it("handles what the quote prices without checking", () => {
    // The quote validates only its price inputs (mode and resolution), so it
    // priced 8 reference images, an unknown duration field, an empty prompt,
    // a missing prompt and a missing video. The published schema caps images
    // at 7, requires video and prompt (no minLength) and allows no extra keys.
    expect(evidence.unvalidated.map(({ case: label }) => label)).toEqual([
      "8 reference images (over maxItems 7)",
      "unknown field",
      "empty prompt",
      "missing prompt",
      "missing video",
    ]);
    const [images8, unknownField, emptyPrompt, missingPrompt, missingVideo] =
      evidence.unvalidated;
    expect(catalog.additionalProperties).toBe(false);
    expect(
      unknownField && schema.parse(unknownField.inputs)
    ).not.toHaveProperty("duration");
    expect(emptyPrompt && schema.safeParse(emptyPrompt.inputs).success).toBe(
      true
    );
    for (const quote of [images8, missingPrompt, missingVideo]) {
      expect(quote && schema.safeParse(quote.inputs).success, quote?.case).toBe(
        false
      );
    }
  });
});

describe("WaveSpeed HappyWan Spicy image-to-video", () => {
  const schema = createWaveSpeed({ apiKey: "test" }).api.v3.alibaba.happywan
    .imageToVideoSpicy.schema;
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/alibaba-happywan-image-to-video-spicy-2026-12-16.json",
      "utf8"
    )
  ) as {
    request_schema: {
      required: string[];
      "x-order-properties": string[];
      properties: {
        aspect_ratio: { enum: string[] };
        resolution: { enum: string[]; default: string };
        duration: { minimum: number; maximum: number; default: number };
        generate_audio: { default: boolean };
      };
    };
    quotes: { case: string; inputs: Record<string, unknown> }[];
    unvalidated: { case: string; inputs: Record<string, unknown> }[];
    rejected: { case: string; inputs: Record<string, unknown> }[];
  };
  const catalog = evidence.request_schema;
  const input = {
    image: "data:image/png;base64,abc",
  };

  it("matches the published fields, order, enums and provider defaults", () => {
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect(z.toJSONSchema(schema).required).toEqual(catalog.required);
    expect(schema.parse(input)).toEqual(input);
    for (const key of ["resolution", "aspect_ratio"] as const) {
      expect(schema.shape[key].unwrap().options).toEqual(
        catalog.properties[key].enum
      );
    }
    for (const key of ["duration", "resolution", "generate_audio"] as const) {
      expect(schema.shape[key].description?.replaceAll("`", "")).toContain(
        `WaveSpeed default: ${catalog.properties[key].default}`
      );
    }
  });

  it("accepts every quoted request and refuses what WaveSpeed refused", () => {
    expect(evidence.quotes).toHaveLength(18);
    for (const quote of evidence.quotes) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(true);
    }
    expect(evidence.rejected).toHaveLength(4);
    for (const quote of evidence.rejected) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(false);
    }
  });

  it("refuses what the quote prices without checking", () => {
    expect(evidence.unvalidated.map(({ case: label }) => label)).toEqual([
      "no image (prompt only), 480p 2 s",
      "last_image only (no image), 480p 2 s",
      "aspect_ratio 2:1 (off-enum)",
      "empty body",
    ]);
    for (const quote of evidence.unvalidated) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(false);
    }
  });

  it("requires image and accepts optional prompt and last_image", () => {
    expect(schema.safeParse({ image: "" }).success).toBe(false);
    expect(schema.safeParse({ prompt: "Animate." }).success).toBe(false);
    expect(schema.safeParse({ last_image: "end.jpg" }).success).toBe(false);
    expect(
      schema.safeParse({
        ...input,
        prompt: "Bold motion.",
        last_image: "end.jpg",
      }).success
    ).toBe(true);
    expect(schema.safeParse({ ...input, last_image: "" }).success).toBe(false);
  });

  it("enforces the published duration range", () => {
    const { minimum, maximum } = catalog.properties.duration;
    for (const duration of [minimum, maximum]) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(true);
    }
    for (const duration of [minimum - 1, maximum + 1, 2.5]) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(false);
    }
  });
});

describe("WaveSpeed HappyWan Prime Spicy image-to-video", () => {
  const schema = createWaveSpeed({ apiKey: "test" }).api.v3.alibaba
    .happywanPrime.imageToVideoSpicy.schema;
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/alibaba-happywan-prime-image-to-video-spicy-2026-12-16.json",
      "utf8"
    )
  ) as {
    request_schema: {
      required: string[];
      "x-order-properties": string[];
      properties: {
        aspect_ratio: { enum: string[] };
        resolution: { enum: string[]; default: string };
        duration: { minimum: number; maximum: number; default: number };
        generate_audio: { default: boolean };
      };
    };
    quotes: { case: string; inputs: Record<string, unknown> }[];
    unvalidated: { case: string; inputs: Record<string, unknown> }[];
    rejected: { case: string; inputs: Record<string, unknown> }[];
  };
  const catalog = evidence.request_schema;
  const input = {
    image: "data:image/png;base64,abc",
  };

  it("matches the published fields, order, enums and provider defaults", () => {
    const happywanSchema = createWaveSpeed({ apiKey: "test" }).api.v3.alibaba
      .happywan.imageToVideoSpicy.schema;
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect(z.toJSONSchema(schema).required).toEqual(catalog.required);
    expect(schema.parse(input)).toEqual(input);
    expect(schema.shape.resolution.unwrap().options).toEqual([
      ...catalog.properties.resolution.enum,
      "4k",
    ]);
    expect(happywanSchema.shape.resolution.unwrap().options).toEqual([
      "480p",
      "720p",
      "1080p",
    ]);
    expect(schema.safeParse({ ...input, resolution: "4k" }).success).toBe(true);
    expect(
      happywanSchema.safeParse({ ...input, resolution: "4k" }).success
    ).toBe(false);
    expect(schema.safeParse({ ...input, resolution: "4K" }).success).toBe(
      false
    );
    expect(schema.shape.aspect_ratio.unwrap().options).toEqual(
      catalog.properties.aspect_ratio.enum
    );
    for (const key of ["duration", "resolution", "generate_audio"] as const) {
      expect(schema.shape[key].description?.replaceAll("`", "")).toContain(
        `WaveSpeed default: ${catalog.properties[key].default}`
      );
    }
  });

  it("accepts every quoted request and refuses what WaveSpeed refused", () => {
    expect(evidence.quotes).toHaveLength(18);
    for (const quote of evidence.quotes) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(true);
    }
    expect(evidence.rejected).toHaveLength(4);
    for (const quote of evidence.rejected) {
      // 4k was added on 2026-12-17; every other 2026-12-16 refusal still holds.
      const expected = quote.case === "resolution 4k (off-enum)";
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(expected);
    }
  });

  it("refuses what the quote prices without checking", () => {
    expect(evidence.unvalidated.map(({ case: label }) => label)).toEqual([
      "no image (prompt only), 480p 2 s",
      "last_image only (no image), 480p 2 s",
      "aspect_ratio 2:1 (off-enum)",
      "empty body",
    ]);
    for (const quote of evidence.unvalidated) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(false);
    }
  });

  it("requires image and accepts optional prompt and last_image", () => {
    expect(schema.safeParse({ image: "" }).success).toBe(false);
    expect(schema.safeParse({ prompt: "Animate." }).success).toBe(false);
    expect(schema.safeParse({ last_image: "end.jpg" }).success).toBe(false);
    expect(
      schema.safeParse({
        ...input,
        prompt: "Bold motion.",
        last_image: "end.jpg",
      }).success
    ).toBe(true);
    expect(schema.safeParse({ ...input, last_image: "" }).success).toBe(false);
  });

  it("enforces the published duration range", () => {
    const { minimum, maximum } = catalog.properties.duration;
    for (const duration of [minimum, maximum]) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(true);
    }
    for (const duration of [minimum - 1, maximum + 1, 2.5]) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(false);
    }
  });
});

describe("WaveSpeed FLUX 3.1 Video text-to-video", () => {
  const schema = createWaveSpeed({ apiKey: "test" }).api.v3.blackForestLabs
    .flux3p1Video.textToVideo.schema;
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/black-forest-labs-flux-3.1-video-text-to-video-2026-12-16.json",
      "utf8"
    )
  ) as {
    request_schema: {
      required: string[];
      additionalProperties: boolean;
      "x-order-properties": string[];
      properties: {
        aspect_ratio: { enum: string[]; default: string };
        resolution: { enum: string[]; default: string };
        mode: { enum: string[]; default: string };
        duration: { minimum: number; maximum: number; default: number };
      };
    };
    quotes: { case: string; inputs: Record<string, unknown> }[];
    unvalidated: { case: string; inputs: Record<string, unknown> }[];
    rejected: { case: string; inputs: Record<string, unknown> }[];
  };
  const catalog = evidence.request_schema;
  const input = {
    prompt:
      "A red fox trots across a snowy meadow at dawn, camera tracking alongside.",
  };

  it("wires api.v3.blackForestLabs.flux3p1Video.textToVideo to POST /api/v3/black-forest-labs/flux-3.1-video/text-to-video", async () => {
    const { requests, fetch } = capture(() => jsonResponse(COMPLETED));
    const client = createWaveSpeed({ apiKey: "ws-key", fetch });

    const payload = {
      ...input,
      resolution: "720p" as const,
      duration: 5,
      mode: "fast" as const,
    };
    await client.api.v3.blackForestLabs.flux3p1Video.textToVideo(payload);
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe(
      "https://api.wavespeed.ai/api/v3/black-forest-labs/flux-3.1-video/text-to-video"
    );
    expect(requests[0].init.method).toBe("POST");
    expect(JSON.parse(String(requests[0].init.body))).toEqual(payload);
  });

  it("matches the published fields, order, enums, bounds and defaults", () => {
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect(z.toJSONSchema(schema).required).toEqual(catalog.required);
    expect(catalog.required).toEqual(["prompt"]);
    expect(schema.parse(input)).toEqual(input);
    for (const key of ["aspect_ratio", "resolution", "mode"] as const) {
      expect(schema.shape[key].unwrap().options).toEqual(
        catalog.properties[key].enum
      );
      expect(schema.shape[key].description?.replaceAll("`", "")).toContain(
        `WaveSpeed default: ${catalog.properties[key].default}`
      );
    }
    const json = z.toJSONSchema(schema) as {
      properties: Record<
        string,
        { type?: string; minimum?: number; maximum?: number }
      >;
    };
    expect(json.properties.duration).toMatchObject({
      type: "integer",
      minimum: catalog.properties.duration.minimum,
      maximum: catalog.properties.duration.maximum,
    });
    expect(schema.shape.duration.description).toContain(
      `WaveSpeed default: ${catalog.properties.duration.default}`
    );
  });

  it("accepts every quoted request and refuses what WaveSpeed refused", () => {
    expect(evidence.quotes).toHaveLength(17);
    for (const quote of evidence.quotes) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(true);
    }
    expect(evidence.rejected.map(({ case: label }) => label)).toEqual([
      "duration 4 (below schema minimum)",
      "duration 21 (above schema maximum)",
      "duration 6.5 (non-integer)",
      "duration 1",
      "mode bogus (off enum)",
      "resolution 480p (off enum)",
    ]);
    for (const quote of evidence.rejected) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(false);
    }
  });

  it("requires the prompt that the quote did not check", () => {
    // The quote priced an empty body at the defaults; the published schema
    // requires prompt and allows no extra keys.
    expect(evidence.unvalidated.map(({ case: label }) => label)).toEqual([
      "empty inputs",
    ]);
    expect(catalog.additionalProperties).toBe(false);
    expect(schema.safeParse(evidence.unvalidated[0]?.inputs).success).toBe(
      false
    );
  });
});

describe("WaveSpeed FLUX 3.1 Video image-to-video", () => {
  const schema = createWaveSpeed({ apiKey: "test" }).api.v3.blackForestLabs
    .flux3p1Video.imageToVideo.schema;
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/black-forest-labs-flux-3.1-video-image-to-video-2026-12-17.json",
      "utf8"
    )
  ) as {
    request_schema: {
      required: string[];
      additionalProperties: boolean;
      "x-order-properties": string[];
      properties: {
        resolution: { enum: string[]; default: string };
        mode: { enum: string[]; default: string };
        duration: { minimum: number; maximum: number; default: number };
      };
    };
    quotes: { case: string; inputs: Record<string, unknown> }[];
    unvalidated: { case: string; inputs: Record<string, unknown> }[];
    rejected: { case: string; inputs: Record<string, unknown> }[];
  };
  const catalog = evidence.request_schema;
  const input = {
    image:
      "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg",
    prompt:
      "The cat slowly blinks and tilts its head as soft sunlight shifts across the room.",
  };

  it("wires api.v3.blackForestLabs.flux3p1Video.imageToVideo to POST /api/v3/black-forest-labs/flux-3.1-video/image-to-video", async () => {
    const { requests, fetch } = capture(() => jsonResponse(COMPLETED));
    const client = createWaveSpeed({ apiKey: "ws-key", fetch });

    const payload = {
      ...input,
      resolution: "720p" as const,
      duration: 5,
      mode: "fast" as const,
    };
    await client.api.v3.blackForestLabs.flux3p1Video.imageToVideo(payload);
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe(
      "https://api.wavespeed.ai/api/v3/black-forest-labs/flux-3.1-video/image-to-video"
    );
    expect(requests[0].init.method).toBe("POST");
    expect(JSON.parse(String(requests[0].init.body))).toEqual(payload);
  });

  it("matches the published fields, order, enums, bounds and defaults", () => {
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect(z.toJSONSchema(schema).required).toEqual(catalog.required);
    expect(catalog.required).toEqual(["image", "prompt"]);
    expect(schema.parse(input)).toEqual(input);
    for (const key of ["resolution", "mode"] as const) {
      expect(schema.shape[key].unwrap().options).toEqual(
        catalog.properties[key].enum
      );
      expect(schema.shape[key].description?.replaceAll("`", "")).toContain(
        `WaveSpeed default: ${catalog.properties[key].default}`
      );
    }
    const json = z.toJSONSchema(schema) as {
      properties: Record<
        string,
        { type?: string; minimum?: number; maximum?: number }
      >;
    };
    expect(json.properties.duration).toMatchObject({
      type: "integer",
      minimum: catalog.properties.duration.minimum,
      maximum: catalog.properties.duration.maximum,
    });
    expect(schema.shape.duration.description).toContain(
      `WaveSpeed default: ${catalog.properties.duration.default}`
    );
  });

  it("accepts every quoted request and refuses what WaveSpeed refused", () => {
    expect(evidence.quotes).toHaveLength(16);
    for (const quote of evidence.quotes) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(true);
    }
    expect(evidence.rejected.map(({ case: label }) => label)).toEqual([
      "duration 4 (below schema minimum)",
      "duration 21 (above schema maximum)",
      "duration 6.5 (non-integer)",
      "duration 1",
      "mode bogus (off enum)",
      "resolution 480p (off enum)",
    ]);
    for (const quote of evidence.rejected) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(false);
    }
  });

  it("requires image and prompt that the quote did not check", () => {
    // The quote priced missing required fields at the defaults; the published
    // schema requires image and prompt and allows no extra keys.
    expect(evidence.unvalidated.map(({ case: label }) => label)).toEqual([
      "missing prompt",
      "missing image",
      "empty inputs",
    ]);
    expect(catalog.additionalProperties).toBe(false);
    for (const row of evidence.unvalidated) {
      expect(schema.safeParse(row.inputs).success, row.case).toBe(false);
    }
  });
});

describe("WaveSpeed FLUX 3.1 Video reference-to-video", () => {
  const schema = createWaveSpeed({ apiKey: "test" }).api.v3.blackForestLabs
    .flux3p1Video.referenceToVideo.schema;
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/black-forest-labs-flux-3.1-video-reference-to-video-2026-12-17.json",
      "utf8"
    )
  ) as {
    request_schema: {
      required: string[];
      additionalProperties: boolean;
      "x-order-properties": string[];
      properties: {
        aspect_ratio: { enum: string[]; default?: string };
        resolution: { enum: string[]; default: string };
        mode: { enum: string[]; default: string };
        duration: { minimum: number; maximum: number; default: number };
        images: { maxItems: number; items: { type: string } };
        videos: { maxItems: number; items: { type: string } };
        audios: { maxItems: number; items: { type: string } };
      };
    };
    quotes: { case: string; inputs: Record<string, unknown> }[];
    unvalidated: { case: string; inputs: Record<string, unknown> }[];
    rejected: { case: string; inputs: Record<string, unknown> }[];
  };
  const catalog = evidence.request_schema;
  const input = {
    prompt:
      "The cat from image 1 slowly blinks and tilts its head as soft sunlight shifts across the room.",
    images: [
      "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg",
    ],
  };

  it("wires api.v3.blackForestLabs.flux3p1Video.referenceToVideo to POST /api/v3/black-forest-labs/flux-3.1-video/reference-to-video", async () => {
    const { requests, fetch } = capture(() => jsonResponse(COMPLETED));
    const client = createWaveSpeed({ apiKey: "ws-key", fetch });

    const payload = {
      ...input,
      resolution: "720p" as const,
      duration: 5,
      mode: "fast" as const,
    };
    await client.api.v3.blackForestLabs.flux3p1Video.referenceToVideo(payload);
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe(
      "https://api.wavespeed.ai/api/v3/black-forest-labs/flux-3.1-video/reference-to-video"
    );
    expect(requests[0].init.method).toBe("POST");
    expect(JSON.parse(String(requests[0].init.body))).toEqual(payload);
  });

  it("matches the published fields, order, enums, bounds and defaults", () => {
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect(z.toJSONSchema(schema).required).toEqual(catalog.required);
    expect(catalog.required).toEqual(["prompt"]);
    expect(schema.parse(input)).toEqual(input);
    expect(schema.parse({ prompt: input.prompt })).toEqual({
      prompt: input.prompt,
    });
    for (const key of ["resolution", "mode"] as const) {
      expect(schema.shape[key].unwrap().options).toEqual(
        catalog.properties[key].enum
      );
      expect(schema.shape[key].description?.replaceAll("`", "")).toContain(
        `WaveSpeed default: ${catalog.properties[key].default}`
      );
    }
    // No published default: the references decide the shape.
    expect(catalog.properties.aspect_ratio.default).toBeUndefined();
    expect(schema.shape.aspect_ratio.unwrap().options).toEqual(
      catalog.properties.aspect_ratio.enum
    );
    expect(schema.shape.aspect_ratio.description).not.toContain(
      "WaveSpeed default"
    );
    const json = z.toJSONSchema(schema) as {
      properties: Record<
        string,
        {
          type?: string;
          minimum?: number;
          maximum?: number;
          maxItems?: number;
          items?: { type?: string };
        }
      >;
    };
    expect(json.properties.duration).toMatchObject({
      type: "integer",
      minimum: catalog.properties.duration.minimum,
      maximum: catalog.properties.duration.maximum,
    });
    expect(schema.shape.duration.description).toContain(
      `WaveSpeed default: ${catalog.properties.duration.default}`
    );
    for (const key of ["images", "videos", "audios"] as const) {
      expect(json.properties[key], key).toMatchObject({
        type: "array",
        maxItems: catalog.properties[key].maxItems,
        items: { type: catalog.properties[key].items.type },
      });
    }
    expect(
      ["images", "videos", "audios"].map(
        (key) => catalog.properties[key as "images"].maxItems
      )
    ).toEqual([8, 3, 2]);
  });

  it("accepts every quoted request and refuses what WaveSpeed refused", () => {
    expect(evidence.quotes).toHaveLength(21);
    for (const quote of evidence.quotes) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(true);
    }
    expect(evidence.rejected.map(({ case: label }) => label)).toEqual([
      "duration 4 (below schema minimum)",
      "duration 21 (above schema maximum)",
      "duration 6.5 (non-integer)",
      "mode bogus (off enum)",
      "resolution 480p (off enum)",
    ]);
    for (const quote of evidence.rejected) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(false);
    }
  });

  it("refuses what the quote priced but the published schema forbids", () => {
    // The quote checks only duration, mode and resolution; the published
    // schema requires prompt, caps each reference list and allows no extra
    // keys (an unknown key is stripped, not sent).
    expect(evidence.unvalidated.map(({ case: label }) => label)).toEqual([
      "empty inputs",
      "missing prompt",
      "nine reference images (above maxItems 8)",
      "four reference videos (above maxItems 3)",
      "three reference audios (above maxItems 2)",
      "aspect ratio 5:4 (off enum)",
      "unknown field image",
    ]);
    expect(catalog.additionalProperties).toBe(false);
    for (const row of evidence.unvalidated.slice(0, -1)) {
      expect(schema.safeParse(row.inputs).success, row.case).toBe(false);
    }
    const unknown = evidence.unvalidated.at(-1)?.inputs ?? {};
    expect(unknown).toHaveProperty("image");
    expect(schema.parse(unknown)).not.toHaveProperty("image");
  });
});

describe("WaveSpeed Wan 3.0 Prime video extend", () => {
  const schema = createWaveSpeed({ apiKey: "test" }).api.v3.alibaba.wan3p0Prime
    .videoExtend.schema;
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/alibaba-wan-3.0-prime-video-extend-2026-12-17.json",
      "utf8"
    )
  ) as {
    request_schema: {
      required: string[];
      additionalProperties: boolean;
      "x-order-properties": string[];
      properties: {
        resolution: { enum: string[]; default: string };
        duration: { minimum: number; maximum: number; default: number };
        enable_prompt_expansion: { default: boolean };
        generate_audio: { default: boolean };
      };
    };
    quotes: { case: string; inputs: Record<string, unknown> }[];
    unvalidated: { case: string; inputs: Record<string, unknown> }[];
    rejected: { case: string; inputs: Record<string, unknown> }[];
  };
  const catalog = evidence.request_schema;
  const input = {
    prompt: "Continue the scene: the cat slowly blinks.",
    video: "https://example.com/cat.mp4",
  };

  it("matches the published fields, order, enums and provider defaults", () => {
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect([...(z.toJSONSchema(schema).required ?? [])].sort()).toEqual(
      [...catalog.required].sort()
    );
    expect(schema.parse(input)).toEqual(input);
    expect(schema.shape.resolution.unwrap().options).toEqual(
      catalog.properties.resolution.enum
    );
    for (const key of [
      "resolution",
      "duration",
      "enable_prompt_expansion",
      "generate_audio",
    ] as const) {
      expect(schema.shape[key].description?.replaceAll("`", "")).toContain(
        `WaveSpeed default: ${catalog.properties[key].default}`
      );
    }
  });

  it("enforces the published duration range and integer seed", () => {
    const { minimum, maximum } = catalog.properties.duration;
    for (const duration of [minimum, maximum]) {
      expect(
        schema.safeParse({
          ...input,
          duration,
          last_image: "https://example.com/end.jpg",
          enable_prompt_expansion: true,
          generate_audio: false,
          seed: -1,
        }).success
      ).toBe(true);
    }
    for (const duration of [minimum - 1, maximum + 1, 2.5]) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(false);
    }
    expect(schema.safeParse({ ...input, seed: 1.5 }).success).toBe(false);
  });

  it("accepts every quoted request and refuses what WaveSpeed refused", () => {
    expect(evidence.quotes).toHaveLength(18);
    for (const quote of evidence.quotes) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(true);
    }
    expect(evidence.rejected.map(({ case: label }) => label)).toEqual([
      "off-enum resolution 4k",
      "duration 1",
      "duration 31",
      "duration 2.5",
    ]);
    for (const quote of evidence.rejected) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(false);
    }
  });

  it("handles what the quote prices without checking", () => {
    // The quote only validates its price inputs (duration and resolution), so
    // it priced missing video/prompt, an empty body, an unknown direction
    // field and unbounded integer seeds.
    expect(evidence.unvalidated.map(({ case: label }) => label)).toEqual([
      "no video",
      "no prompt",
      "empty body",
      "unknown field direction",
      "seed -2",
      "seed 2147483648",
    ]);
    const [noVideo, noPrompt, empty, unknown, seedNeg, seedHigh] =
      evidence.unvalidated;
    expect(schema.safeParse(noVideo?.inputs).success).toBe(false);
    expect(schema.safeParse(noPrompt?.inputs).success).toBe(false);
    expect(schema.safeParse(empty?.inputs).success).toBe(false);
    expect(catalog.additionalProperties).toBe(false);
    expect(schema.parse(unknown?.inputs)).not.toHaveProperty("direction");
    expect(schema.safeParse(seedNeg?.inputs).success).toBe(true);
    expect(schema.safeParse(seedHigh?.inputs).success).toBe(true);
  });
});

describe("WaveSpeed Wan 3.0 video extend", () => {
  const client = createWaveSpeed({ apiKey: "test" });
  const schema = client.api.v3.alibaba.wan3p0.videoExtend.schema;
  const prime = client.api.v3.alibaba.wan3p0Prime.videoExtend.schema;
  const read = (path: string) =>
    JSON.parse(readFileSync(path, "utf8")) as {
      model: string;
      request_schema: {
        required: string[];
        additionalProperties: boolean;
        "x-order-properties": string[];
      };
      quotes: { case: string; inputs: Record<string, unknown> }[];
      unvalidated: { case: string; inputs: Record<string, unknown> }[];
      rejected: { case: string; inputs: Record<string, unknown> }[];
    };
  const evidence = read(
    "tests/fixtures/wavespeed-evidence/alibaba-wan-3.0-video-extend-2026-12-17.json"
  );
  const catalog = evidence.request_schema;

  it("publishes the same input schema as Wan 3.0 Prime, so it reuses its shape", () => {
    const primeEvidence = read(
      "tests/fixtures/wavespeed-evidence/alibaba-wan-3.0-prime-video-extend-2026-12-17.json"
    );
    expect(evidence.model).toBe("alibaba/wan-3.0/video-extend");
    expect(primeEvidence.model).toBe("alibaba/wan-3.0-prime/video-extend");
    expect(catalog).toEqual(primeEvidence.request_schema);
    expect(schema).not.toBe(prime);
    expect(z.toJSONSchema(schema)).toEqual(z.toJSONSchema(prime));
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect([...(z.toJSONSchema(schema).required ?? [])].sort()).toEqual(
      [...catalog.required].sort()
    );
  });

  it("accepts every quoted request and refuses what WaveSpeed refused", () => {
    expect(evidence.quotes).toHaveLength(18);
    for (const quote of evidence.quotes) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(true);
    }
    expect(evidence.rejected.map(({ case: label }) => label)).toEqual([
      "off-enum resolution 4k",
      "duration 1",
      "duration 31",
      "duration 2.5",
    ]);
    for (const quote of evidence.rejected) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(false);
    }
  });

  it("handles what the quote prices without checking", () => {
    // The quote only validates its price inputs (duration and resolution), so
    // it priced missing video/prompt, an empty body, an unknown direction
    // field and unbounded integer seeds.
    expect(evidence.unvalidated.map(({ case: label }) => label)).toEqual([
      "no video",
      "no prompt",
      "empty body",
      "unknown field direction",
      "seed -2",
      "seed 2147483648",
    ]);
    const [noVideo, noPrompt, empty, unknown, seedNeg, seedHigh] =
      evidence.unvalidated;
    expect(schema.safeParse(noVideo?.inputs).success).toBe(false);
    expect(schema.safeParse(noPrompt?.inputs).success).toBe(false);
    expect(schema.safeParse(empty?.inputs).success).toBe(false);
    expect(catalog.additionalProperties).toBe(false);
    expect(schema.parse(unknown?.inputs)).not.toHaveProperty("direction");
    expect(schema.safeParse(seedNeg?.inputs).success).toBe(true);
    expect(schema.safeParse(seedHigh?.inputs).success).toBe(true);
  });
});

describe("WaveSpeed MiniMax H3 Highspeed image-to-video", () => {
  const client = createWaveSpeed({ apiKey: "test" });
  const schema = client.api.v3.minimax.h3Highspeed.imageToVideo.schema;
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/minimax-h3-highspeed-image-to-video-2026-12-17.json",
      "utf8"
    )
  ) as {
    model: string;
    request_schema: {
      required: string[];
      additionalProperties: boolean;
      "x-order-properties": string[];
      properties: {
        prompt: { minLength: number; maxLength: number };
        resolution: { default: string; enum: string[] };
        duration: { default: number; enum: number[] };
      };
    };
    quotes: { case: string; inputs: Record<string, unknown> }[];
    unvalidated: { case: string; inputs: Record<string, unknown> }[];
    rejected: { case: string; inputs: Record<string, unknown> }[];
  };
  const catalog = evidence.request_schema;

  it("matches WaveSpeed's published input schema and property order", () => {
    expect(evidence.model).toBe("minimax/h3-highspeed/image-to-video");
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect([...(z.toJSONSchema(schema).required ?? [])].sort()).toEqual(
      [...catalog.required].sort()
    );
    expect(catalog.properties.prompt.minLength).toBe(1);
    expect(catalog.properties.prompt.maxLength).toBe(7000);
    expect(catalog.properties.resolution).toMatchObject({
      default: "768p",
      enum: ["768p"],
    });
    expect(catalog.properties.duration).toMatchObject({
      default: 5,
      enum: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
    });
    expect(
      schema.safeParse({
        prompt: "a".repeat(7000),
        image: "https://example.com/cat.jpg",
      }).success
    ).toBe(true);
    expect(
      schema.safeParse({
        prompt: "a".repeat(7001),
        image: "https://example.com/cat.jpg",
      }).success
    ).toBe(false);
  });

  it("accepts every quoted request and refuses what WaveSpeed refused", () => {
    expect(evidence.quotes).toHaveLength(15);
    for (const quote of evidence.quotes) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(true);
    }
    expect(evidence.rejected.map(({ case: label }) => label)).toEqual([
      "duration 3",
      "duration 16",
      "duration 4.5",
    ]);
    for (const quote of evidence.rejected) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(false);
    }
  });

  it("handles what the quote prices without checking", () => {
    // The quote only validates its single price input (duration), so it priced
    // missing required fields, an empty prompt, off-enum resolutions and an
    // unknown seed field.
    expect(evidence.unvalidated.map(({ case: label }) => label)).toEqual([
      "no image",
      "no prompt",
      "empty body",
      "empty prompt",
      "off-enum resolution 2k",
      "off-enum resolution 480p",
      "off-enum resolution 1080p",
      "unknown field seed",
    ]);
    const [
      noImage,
      noPrompt,
      empty,
      emptyPrompt,
      res2k,
      res480p,
      res1080p,
      unknown,
    ] = evidence.unvalidated;
    expect(schema.safeParse(noImage?.inputs).success).toBe(false);
    expect(schema.safeParse(noPrompt?.inputs).success).toBe(false);
    expect(schema.safeParse(empty?.inputs).success).toBe(false);
    expect(schema.safeParse(emptyPrompt?.inputs).success).toBe(false);
    expect(schema.safeParse(res2k?.inputs).success).toBe(false);
    expect(schema.safeParse(res480p?.inputs).success).toBe(false);
    expect(schema.safeParse(res1080p?.inputs).success).toBe(false);
    expect(catalog.additionalProperties).toBe(false);
    expect(schema.parse(unknown?.inputs)).not.toHaveProperty("seed");
  });
});

describe("WaveSpeed MiniMax H3 Lite image-to-video", () => {
  const client = createWaveSpeed({ apiKey: "test" });
  const schema = client.api.v3.minimax.h3Lite.imageToVideo.schema;
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/minimax-h3-lite-image-to-video-2026-12-17.json",
      "utf8"
    )
  ) as {
    model: string;
    request_schema: {
      required: string[];
      additionalProperties: boolean;
      "x-order-properties": string[];
      properties: {
        prompt: { minLength: number; maxLength: number };
        resolution: { default: string; enum: string[] };
        duration: { default: number; enum: number[] };
      };
    };
    quotes: { case: string; inputs: Record<string, unknown> }[];
    unvalidated: {
      case: string;
      inputs: Record<string, unknown>;
      promptRepeat?: { char: string; count: number };
    }[];
    rejected: { case: string; inputs: Record<string, unknown> }[];
  };
  const catalog = evidence.request_schema;

  it("matches WaveSpeed's published input schema and property order", () => {
    expect(evidence.model).toBe("minimax/h3-lite/image-to-video");
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect([...(z.toJSONSchema(schema).required ?? [])].sort()).toEqual(
      [...catalog.required].sort()
    );
    expect(catalog.properties.prompt.minLength).toBe(1);
    expect(catalog.properties.prompt.maxLength).toBe(7000);
    expect(catalog.properties.resolution).toMatchObject({
      default: "768p",
      enum: ["768p", "480p"],
    });
    expect(schema.shape.resolution.unwrap().options).toEqual(
      catalog.properties.resolution.enum
    );
    expect(catalog.properties.duration).toMatchObject({
      default: 5,
      enum: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
    });
    expect(
      schema.safeParse({
        prompt: "a".repeat(7000),
        image: "https://example.com/cat.jpg",
      }).success
    ).toBe(true);
    expect(
      schema.safeParse({
        prompt: "a".repeat(7001),
        image: "https://example.com/cat.jpg",
      }).success
    ).toBe(false);
  });

  it("accepts every quoted request and refuses what WaveSpeed refused", () => {
    expect(evidence.quotes).toHaveLength(31);
    for (const quote of evidence.quotes) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(true);
    }
    expect(evidence.rejected.map(({ case: label }) => label)).toEqual([
      "off-enum resolution 2k",
      "off-enum resolution 1080p",
      "off-enum resolution 720p",
      "off-enum resolution 480P (upper case)",
      "duration 3",
      "duration 16",
      "duration 4.5",
      "duration string 5",
    ]);
    for (const quote of evidence.rejected) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(false);
    }
  });

  it("handles what the quote prices without checking", () => {
    // The quote validates only its price inputs (duration and resolution), so
    // it priced missing required fields, an empty or over-long prompt and an
    // unknown seed field.
    expect(evidence.unvalidated.map(({ case: label }) => label)).toEqual([
      "no image",
      "no prompt",
      "empty body",
      "empty prompt",
      "prompt 7001 characters",
      "unknown field seed",
    ]);
    const [noImage, noPrompt, empty, emptyPrompt, longPrompt, unknown] =
      evidence.unvalidated;
    expect(schema.safeParse(noImage?.inputs).success).toBe(false);
    expect(schema.safeParse(noPrompt?.inputs).success).toBe(false);
    expect(schema.safeParse(empty?.inputs).success).toBe(false);
    expect(schema.safeParse(emptyPrompt?.inputs).success).toBe(false);
    expect(longPrompt?.promptRepeat).toEqual({ char: "a", count: 7001 });
    expect(
      schema.safeParse({
        ...longPrompt?.inputs,
        prompt: "a".repeat(7001),
      }).success
    ).toBe(false);
    expect(catalog.additionalProperties).toBe(false);
    expect(schema.parse(unknown?.inputs)).not.toHaveProperty("seed");
  });
});

describe("WaveSpeed MiniMax H3 Singularity image-to-video", () => {
  const client = createWaveSpeed({ apiKey: "test" });
  const schema =
    client.api.v3.wavespeedAi.minimaxH3Singularity.imageToVideo.schema;
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/wavespeed-ai-minimax-h3-singularity-image-to-video-2026-12-17.json",
      "utf8"
    )
  ) as {
    model: string;
    request_schema: {
      required: string[];
      additionalProperties: boolean;
      "x-order-properties": string[];
      properties: {
        resolution: { default: string; enum: string[] };
        duration: { default: number; enum: number[] };
        enable_prompt_expansion: { default: boolean; type: string };
        seed: { type: string };
      };
    };
    quotes: { case: string; inputs: Record<string, unknown> }[];
    unvalidated: { case: string; inputs: Record<string, unknown> }[];
    rejected: { case: string; inputs: Record<string, unknown> }[];
  };
  const catalog = evidence.request_schema;

  it("matches WaveSpeed's published input schema and property order", () => {
    expect(evidence.model).toBe(
      "wavespeed-ai/minimax-h3-singularity/image-to-video"
    );
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect([...(z.toJSONSchema(schema).required ?? [])].sort()).toEqual(
      [...catalog.required].sort()
    );
    expect(catalog.properties.resolution).toMatchObject({
      default: "768p",
      enum: ["480p", "540p", "768p", "1080p"],
    });
    expect(schema.shape.resolution.unwrap().options).toEqual(
      catalog.properties.resolution.enum
    );
    expect(catalog.properties.duration).toMatchObject({
      default: 5,
      enum: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
    });
    expect(catalog.properties.enable_prompt_expansion).toMatchObject({
      default: true,
      type: "boolean",
    });
    // WaveSpeed flipped the default from true (2026-12-17 snapshot) to false
    // (re-read 2027-01-01, ac-17vkzt).
    expect(schema.shape.enable_prompt_expansion.description).toContain(
      "WaveSpeed default: false."
    );
    expect(catalog.properties.seed.type).toBe("integer");
  });

  it("accepts every quoted request and refuses what WaveSpeed refused", () => {
    expect(evidence.quotes).toHaveLength(46);
    for (const quote of evidence.quotes) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(true);
    }
    expect(evidence.rejected.map(({ case: label }) => label)).toEqual([
      "off-enum resolution 2k",
      "off-enum resolution 720p",
      "off-enum resolution 480P (upper case)",
      "duration 2",
      "duration 16",
      "duration 3.5",
      "duration string 5",
    ]);
    for (const quote of evidence.rejected) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(false);
    }
  });

  it("handles what the quote prices without checking", () => {
    // The quote validates only its price inputs (duration and resolution), so
    // it priced missing required fields, an empty prompt, an unknown field,
    // non-integer seed, and string enable_prompt_expansion.
    expect(evidence.unvalidated.map(({ case: label }) => label)).toEqual([
      "no image",
      "no prompt",
      "empty body",
      "empty prompt",
      "unknown field aspect_ratio",
      "seed -2",
      "seed 2147483648",
      "seed 1.5",
      "enable_prompt_expansion string true",
    ]);
    const [
      noImage,
      noPrompt,
      empty,
      emptyPrompt,
      unknown,
      seedNeg,
      seedHigh,
      seedFloat,
      badExpansion,
    ] = evidence.unvalidated;
    expect(schema.safeParse(noImage?.inputs).success).toBe(false);
    expect(schema.safeParse(noPrompt?.inputs).success).toBe(false);
    expect(schema.safeParse(empty?.inputs).success).toBe(false);
    // Schema publishes no minLength on prompt.
    expect(schema.safeParse(emptyPrompt?.inputs).success).toBe(true);
    expect(catalog.additionalProperties).toBe(false);
    expect(schema.parse(unknown?.inputs)).not.toHaveProperty("aspect_ratio");
    // Schema publishes no minimum/maximum on integer seed.
    expect(schema.safeParse(seedNeg?.inputs).success).toBe(true);
    expect(schema.safeParse(seedHigh?.inputs).success).toBe(true);
    expect(schema.safeParse(seedFloat?.inputs).success).toBe(false);
    expect(schema.safeParse(badExpansion?.inputs).success).toBe(false);
  });
});

describe("WaveSpeed open-weights MiniMax H3 image-to-video", () => {
  const client = createWaveSpeed({ apiKey: "test" });
  const schema = client.api.v3.wavespeedAi.minimaxH3.imageToVideo.schema;
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/wavespeed-ai-minimax-h3-image-to-video-2026-12-17.json",
      "utf8"
    )
  ) as {
    model: string;
    request_schema: {
      required: string[];
      additionalProperties: boolean;
      "x-order-properties": string[];
      properties: {
        resolution: { default: string; enum: string[] };
        duration: { default: number; enum: number[] };
        enable_prompt_expansion: { default: boolean; type: string };
        seed: { type: string };
      };
    };
    quotes: { case: string; inputs: Record<string, unknown> }[];
    unvalidated: { case: string; inputs: Record<string, unknown> }[];
    rejected: { case: string; inputs: Record<string, unknown> }[];
  };
  const catalog = evidence.request_schema;

  it("matches WaveSpeed's published input schema and property order", () => {
    expect(evidence.model).toBe("wavespeed-ai/minimax-h3/image-to-video");
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect([...(z.toJSONSchema(schema).required ?? [])].sort()).toEqual(
      [...catalog.required].sort()
    );
    expect(catalog.properties.resolution).toMatchObject({
      default: "768p",
      enum: ["480p", "540p", "768p", "1080p"],
    });
    expect(schema.shape.resolution.unwrap().options).toEqual(
      catalog.properties.resolution.enum
    );
    expect(catalog.properties.duration).toMatchObject({
      default: 5,
      enum: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
    });
    expect(catalog.properties.enable_prompt_expansion).toMatchObject({
      default: true,
      type: "boolean",
    });
    // WaveSpeed flipped the default from true (2026-12-17 snapshot) to false
    // (re-read 2027-01-01, ac-17vkzt).
    expect(schema.shape.enable_prompt_expansion.description).toContain(
      "WaveSpeed default: false."
    );
    expect(catalog.properties.seed.type).toBe("integer");
  });

  it("shares the Singularity route's published schema and zod shape", () => {
    const singularity = JSON.parse(
      readFileSync(
        "tests/fixtures/wavespeed-evidence/wavespeed-ai-minimax-h3-singularity-image-to-video-2026-12-17.json",
        "utf8"
      )
    ) as { request_schema: unknown };
    expect(catalog).toEqual(singularity.request_schema);
    const sibling =
      client.api.v3.wavespeedAi.minimaxH3Singularity.imageToVideo.schema;
    expect(schema).not.toBe(sibling);
    expect(z.toJSONSchema(schema)).toEqual(z.toJSONSchema(sibling));
  });

  it("accepts every quoted request and refuses what WaveSpeed refused", () => {
    expect(evidence.quotes).toHaveLength(46);
    for (const quote of evidence.quotes) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(true);
    }
    expect(evidence.rejected.map(({ case: label }) => label)).toEqual([
      "off-enum resolution 2k",
      "off-enum resolution 720p",
      "off-enum resolution 480P (upper case)",
      "duration 2",
      "duration 16",
      "duration 3.5",
      "duration string 5",
    ]);
    for (const quote of evidence.rejected) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(false);
    }
  });

  it("handles what the quote prices without checking", () => {
    // The quote validates only its price inputs (duration and resolution), so
    // it priced missing required fields, an empty prompt, an unknown field,
    // non-integer seed, and string enable_prompt_expansion.
    expect(evidence.unvalidated.map(({ case: label }) => label)).toEqual([
      "no image",
      "no prompt",
      "empty body",
      "empty prompt",
      "unknown field aspect_ratio",
      "seed -2",
      "seed 2147483648",
      "seed 1.5",
      "enable_prompt_expansion string true",
    ]);
    const [
      noImage,
      noPrompt,
      empty,
      emptyPrompt,
      unknown,
      seedNeg,
      seedHigh,
      seedFloat,
      badExpansion,
    ] = evidence.unvalidated;
    expect(schema.safeParse(noImage?.inputs).success).toBe(false);
    expect(schema.safeParse(noPrompt?.inputs).success).toBe(false);
    expect(schema.safeParse(empty?.inputs).success).toBe(false);
    // Schema publishes no minLength on prompt.
    expect(schema.safeParse(emptyPrompt?.inputs).success).toBe(true);
    expect(catalog.additionalProperties).toBe(false);
    expect(schema.parse(unknown?.inputs)).not.toHaveProperty("aspect_ratio");
    // Schema publishes no minimum/maximum on integer seed.
    expect(schema.safeParse(seedNeg?.inputs).success).toBe(true);
    expect(schema.safeParse(seedHigh?.inputs).success).toBe(true);
    expect(schema.safeParse(seedFloat?.inputs).success).toBe(false);
    expect(schema.safeParse(badExpansion?.inputs).success).toBe(false);
  });
});

describe("WaveSpeed MiniMax H3 Highspeed text-to-video", () => {
  const client = createWaveSpeed({ apiKey: "test" });
  const schema = client.api.v3.minimax.h3Highspeed.textToVideo.schema;
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/minimax-h3-highspeed-text-to-video-2026-12-17.json",
      "utf8"
    )
  ) as {
    model: string;
    request_schema: {
      required: string[];
      additionalProperties: boolean;
      "x-order-properties": string[];
      properties: {
        prompt: { minLength: number; maxLength: number };
        aspect_ratio: { default: string; enum: string[] };
        resolution: { default: string; enum: string[] };
        duration: { default: number; enum: number[] };
      };
    };
    quotes: { case: string; inputs: Record<string, unknown> }[];
    unvalidated: { case: string; inputs: Record<string, unknown> }[];
    rejected: { case: string; inputs: Record<string, unknown> }[];
  };
  const catalog = evidence.request_schema;

  it("matches WaveSpeed's published input schema and property order", () => {
    expect(evidence.model).toBe("minimax/h3-highspeed/text-to-video");
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect([...(z.toJSONSchema(schema).required ?? [])].sort()).toEqual(
      [...catalog.required].sort()
    );
    expect(catalog.properties.prompt.minLength).toBe(1);
    expect(catalog.properties.prompt.maxLength).toBe(7000);
    expect(catalog.properties.aspect_ratio).toMatchObject({
      default: "16:9",
      enum: ["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"],
    });
    expect(catalog.properties.resolution).toMatchObject({
      default: "768p",
      enum: ["768p"],
    });
    expect(catalog.properties.duration).toMatchObject({
      default: 5,
      enum: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
    });
    expect(schema.safeParse({ prompt: "a".repeat(7000) }).success).toBe(true);
    expect(schema.safeParse({ prompt: "a".repeat(7001) }).success).toBe(false);
  });

  it("accepts every quoted request and refuses what WaveSpeed refused", () => {
    expect(evidence.quotes).toHaveLength(21);
    for (const quote of evidence.quotes) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(true);
    }
    expect(evidence.rejected.map(({ case: label }) => label)).toEqual([
      "duration 3",
      "duration 16",
      "duration 4.5",
      "duration string 5",
    ]);
    for (const quote of evidence.rejected) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(false);
    }
  });

  it("handles what the quote prices without checking", () => {
    // The quote only validates its single price input (duration), so it priced
    // missing prompt, an empty body, an empty prompt, off-enum aspect_ratio and
    // resolutions, and an unknown seed field.
    expect(evidence.unvalidated.map(({ case: label }) => label)).toEqual([
      "no prompt",
      "empty body",
      "empty prompt",
      "off-enum aspect_ratio 2:1",
      "off-enum resolution 2k",
      "off-enum resolution 480p",
      "off-enum resolution 1080p",
      "unknown field seed",
    ]);
    const [
      noPrompt,
      empty,
      emptyPrompt,
      badAspect,
      res2k,
      res480p,
      res1080p,
      unknown,
    ] = evidence.unvalidated;
    expect(schema.safeParse(noPrompt?.inputs).success).toBe(false);
    expect(schema.safeParse(empty?.inputs).success).toBe(false);
    expect(schema.safeParse(emptyPrompt?.inputs).success).toBe(false);
    expect(schema.safeParse(badAspect?.inputs).success).toBe(false);
    expect(schema.safeParse(res2k?.inputs).success).toBe(false);
    expect(schema.safeParse(res480p?.inputs).success).toBe(false);
    expect(schema.safeParse(res1080p?.inputs).success).toBe(false);
    expect(catalog.additionalProperties).toBe(false);
    expect(schema.parse(unknown?.inputs)).not.toHaveProperty("seed");
  });
});

describe("WaveSpeed MiniMax H3 Lite text-to-video", () => {
  const client = createWaveSpeed({ apiKey: "test" });
  const schema = client.api.v3.minimax.h3Lite.textToVideo.schema;
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/minimax-h3-lite-text-to-video-2026-12-17.json",
      "utf8"
    )
  ) as {
    model: string;
    request_schema: {
      required: string[];
      additionalProperties: boolean;
      "x-order-properties": string[];
      properties: {
        prompt: { minLength: number; maxLength: number };
        aspect_ratio: { default: string; enum: string[] };
        resolution: { default: string; enum: string[] };
        duration: { default: number; enum: number[] };
      };
    };
    quotes: { case: string; inputs: Record<string, unknown> }[];
    unvalidated: {
      case: string;
      inputs: Record<string, unknown>;
      promptRepeat?: { char: string; count: number };
    }[];
    rejected: { case: string; inputs: Record<string, unknown> }[];
  };
  const catalog = evidence.request_schema;

  it("is a leaf on the image-to-video sibling's namespace", () => {
    expect(Object.keys(client.api.v3.minimax.h3Lite)).toEqual(
      expect.arrayContaining(["textToVideo", "imageToVideo"])
    );
  });

  it("matches WaveSpeed's published input schema and property order", () => {
    expect(evidence.model).toBe("minimax/h3-lite/text-to-video");
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect([...(z.toJSONSchema(schema).required ?? [])].sort()).toEqual(
      [...catalog.required].sort()
    );
    expect(catalog.properties.prompt.minLength).toBe(1);
    expect(catalog.properties.prompt.maxLength).toBe(7000);
    expect(catalog.properties.aspect_ratio).toMatchObject({
      default: "16:9",
      enum: ["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"],
    });
    expect(schema.shape.aspect_ratio.unwrap().options).toEqual(
      catalog.properties.aspect_ratio.enum
    );
    expect(catalog.properties.resolution).toMatchObject({
      default: "768p",
      enum: ["768p", "480p"],
    });
    expect(schema.shape.resolution.unwrap().options).toEqual(
      catalog.properties.resolution.enum
    );
    expect(catalog.properties.duration).toMatchObject({
      default: 5,
      enum: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
    });
    expect(schema.safeParse({ prompt: "a".repeat(7000) }).success).toBe(true);
    expect(schema.safeParse({ prompt: "a".repeat(7001) }).success).toBe(false);
  });

  it("accepts every quoted request and refuses what WaveSpeed refused", () => {
    expect(evidence.quotes).toHaveLength(34);
    for (const quote of evidence.quotes) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(true);
    }
    expect(evidence.rejected.map(({ case: label }) => label)).toEqual([
      "off-enum resolution 720p",
      "off-enum resolution 1080p",
      "duration 3",
      "duration 16",
      "duration 4.5",
      "duration string 5",
    ]);
    for (const quote of evidence.rejected) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(false);
    }
  });

  it("handles what the quote prices without checking", () => {
    // The quote validates only its price inputs (duration and resolution), so
    // it priced a missing, empty or over-long prompt, an empty body, an
    // off-enum aspect_ratio and unknown seed and image fields.
    expect(evidence.unvalidated.map(({ case: label }) => label)).toEqual([
      "no prompt",
      "empty body",
      "empty prompt",
      "prompt 7001 chars",
      "off-enum aspect_ratio 2:1",
      "unknown field seed",
      "unknown field image",
    ]);
    const [
      noPrompt,
      empty,
      emptyPrompt,
      longPrompt,
      badAspect,
      unknownSeed,
      unknownImage,
    ] = evidence.unvalidated;
    expect(schema.safeParse(noPrompt?.inputs).success).toBe(false);
    expect(schema.safeParse(empty?.inputs).success).toBe(false);
    expect(schema.safeParse(emptyPrompt?.inputs).success).toBe(false);
    expect(longPrompt?.promptRepeat).toEqual({ char: "a", count: 7001 });
    expect(
      schema.safeParse({
        ...longPrompt?.inputs,
        prompt: "a".repeat(7001),
      }).success
    ).toBe(false);
    expect(schema.safeParse(badAspect?.inputs).success).toBe(false);
    expect(catalog.additionalProperties).toBe(false);
    expect(schema.parse(unknownSeed?.inputs)).not.toHaveProperty("seed");
    expect(schema.parse(unknownImage?.inputs)).not.toHaveProperty("image");
  });
});

describe("WaveSpeed open-weights MiniMax H3 text-to-video", () => {
  const client = createWaveSpeed({ apiKey: "test" });
  const schema = client.api.v3.wavespeedAi.minimaxH3.textToVideo.schema;
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/wavespeed-ai-minimax-h3-text-to-video-2026-12-17.json",
      "utf8"
    )
  ) as {
    model: string;
    request_schema: {
      required: string[];
      additionalProperties: boolean;
      "x-order-properties": string[];
      properties: {
        aspect_ratio: { default: string; enum: string[] };
        resolution: { default: string; enum: string[] };
        duration: { default: number; enum: number[] };
        enable_prompt_expansion: { default: boolean; type: string };
        seed: { type: string };
      };
    };
    quotes: { case: string; inputs: Record<string, unknown> }[];
    unvalidated: { case: string; inputs: Record<string, unknown> }[];
    rejected: { case: string; inputs: Record<string, unknown> }[];
  };
  const catalog = evidence.request_schema;

  it("is a leaf on the existing wavespeedAi.minimaxH3 namespace", () => {
    expect(Object.keys(client.api.v3.wavespeedAi.minimaxH3)).toEqual(
      expect.arrayContaining(["videoEdit", "imageToVideo", "textToVideo"])
    );
  });

  it("matches WaveSpeed's published input schema and property order", () => {
    expect(evidence.model).toBe("wavespeed-ai/minimax-h3/text-to-video");
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect([...(z.toJSONSchema(schema).required ?? [])].sort()).toEqual(
      [...catalog.required].sort()
    );
    expect(catalog.properties.aspect_ratio).toMatchObject({
      default: "16:9",
      enum: ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9", "9:21"],
    });
    expect(schema.shape.aspect_ratio.unwrap().options).toEqual(
      catalog.properties.aspect_ratio.enum
    );
    expect(catalog.properties.resolution).toMatchObject({
      default: "768p",
      enum: ["480p", "540p", "768p", "1080p"],
    });
    expect(schema.shape.resolution.unwrap().options).toEqual(
      catalog.properties.resolution.enum
    );
    expect(catalog.properties.duration).toMatchObject({
      default: 5,
      enum: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
    });
    expect(catalog.properties.enable_prompt_expansion).toMatchObject({
      default: true,
      type: "boolean",
    });
    // WaveSpeed flipped the default from true (2026-12-17 snapshot) to false
    // (re-read 2027-01-01, ac-17vkzt).
    expect(schema.shape.enable_prompt_expansion.description).toContain(
      "WaveSpeed default: false."
    );
    expect(catalog.properties.seed.type).toBe("integer");
  });

  it("accepts every quoted request and refuses what WaveSpeed refused", () => {
    expect(evidence.quotes).toHaveLength(52);
    for (const quote of evidence.quotes) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(true);
    }
    expect(evidence.rejected.map(({ case: label }) => label)).toEqual([
      "off-enum resolution 2k",
      "off-enum resolution 720p",
      "off-enum resolution 480P (upper case)",
      "duration 2",
      "duration 16",
      "duration 3.5",
      "duration string 5",
    ]);
    for (const quote of evidence.rejected) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(false);
    }
  });

  it("handles what the quote prices without checking", () => {
    // The quote validates only its price inputs (duration and resolution), so
    // it priced a missing or empty prompt, an empty body, an off-enum
    // aspect_ratio, an unknown image field, non-integer seed, and string
    // enable_prompt_expansion.
    expect(evidence.unvalidated.map(({ case: label }) => label)).toEqual([
      "no prompt",
      "empty body",
      "empty prompt",
      "off-enum aspect_ratio 2:1",
      "unknown field image",
      "seed -2",
      "seed 2147483648",
      "seed 1.5",
      "enable_prompt_expansion string true",
    ]);
    const [
      noPrompt,
      empty,
      emptyPrompt,
      badAspect,
      unknownImage,
      seedNeg,
      seedHigh,
      seedFloat,
      badExpansion,
    ] = evidence.unvalidated;
    expect(schema.safeParse(noPrompt?.inputs).success).toBe(false);
    expect(schema.safeParse(empty?.inputs).success).toBe(false);
    // Schema publishes no minLength on prompt.
    expect(schema.safeParse(emptyPrompt?.inputs).success).toBe(true);
    expect(schema.safeParse(badAspect?.inputs).success).toBe(false);
    expect(catalog.additionalProperties).toBe(false);
    expect(schema.parse(unknownImage?.inputs)).not.toHaveProperty("image");
    // Schema publishes no minimum/maximum on integer seed.
    expect(schema.safeParse(seedNeg?.inputs).success).toBe(true);
    expect(schema.safeParse(seedHigh?.inputs).success).toBe(true);
    expect(schema.safeParse(seedFloat?.inputs).success).toBe(false);
    expect(schema.safeParse(badExpansion?.inputs).success).toBe(false);
  });
});

describe("WaveSpeed MiniMax H3 Highspeed reference-to-video", () => {
  const schema = createWaveSpeed({ apiKey: "test" }).api.v3.minimax.h3Highspeed
    .referenceToVideo.schema;
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/minimax-h3-highspeed-reference-to-video-2026-12-17.json",
      "utf8"
    )
  ) as {
    model: string;
    request_schema: {
      required: string[];
      additionalProperties: boolean;
      "x-order-properties": string[];
      properties: {
        prompt: { minLength: number; maxLength: number };
        aspect_ratio: { enum: string[]; default: string };
        resolution: { enum: string[]; default: string };
        duration: { enum: number[]; default: number };
        reference_images: { maxItems: number };
        reference_videos: { maxItems: number };
        reference_audios: { maxItems: number };
      };
    };
    quotes: { case: string; inputs: Record<string, unknown> }[];
    unvalidated: {
      case: string;
      inputs: Record<string, unknown>;
      promptRepeat?: { char: string; count: number };
    }[];
    rejected: { case: string; inputs: Record<string, unknown> }[];
  };
  const catalog = evidence.request_schema;
  const input = {
    prompt: "Image 1 is a cat. The cat slowly blinks.",
    reference_images: ["https://example.com/cat.jpg"],
  };

  it("matches the published fields, order, enums, limits and defaults", () => {
    expect(evidence.model).toBe("minimax/h3-highspeed/reference-to-video");
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect(z.toJSONSchema(schema).required).toEqual(catalog.required);
    expect(schema.parse(input)).toEqual(input);
    expect(catalog.properties.prompt).toMatchObject({
      minLength: 1,
      maxLength: 7000,
    });
    expect(
      schema.safeParse({ ...input, prompt: "a".repeat(7000) }).success
    ).toBe(true);
    for (const key of ["resolution", "aspect_ratio"] as const) {
      expect(schema.shape[key].unwrap().options).toEqual(
        catalog.properties[key].enum
      );
    }
    const properties = z.toJSONSchema(schema).properties as Record<
      string,
      { maxItems?: number }
    >;
    for (const key of [
      "reference_images",
      "reference_videos",
      "reference_audios",
    ] as const) {
      expect(properties[key]?.maxItems, key).toBe(
        catalog.properties[key].maxItems
      );
    }
    for (const key of ["duration", "resolution", "aspect_ratio"] as const) {
      expect(schema.shape[key].description?.replaceAll("`", "")).toContain(
        `WaveSpeed default: ${catalog.properties[key].default}`
      );
    }
  });

  it("enforces the published duration enum (4-15 s, integers)", () => {
    expect(catalog.properties.duration.enum).toEqual([
      4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15,
    ]);
    for (const duration of catalog.properties.duration.enum) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(true);
    }
    for (const duration of [3, 16, 4.5, "5"]) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(false);
    }
  });

  it("accepts every quoted request and refuses what WaveSpeed refused", () => {
    expect(evidence.quotes).toHaveLength(40);
    for (const quote of evidence.quotes) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(true);
    }
    expect(evidence.rejected.map(({ case: label }) => label)).toEqual([
      "10 reference images",
      "4 reference videos",
      "duration 3",
      "duration 16",
      "duration 4.5",
      "duration string 5",
    ]);
    for (const quote of evidence.rejected) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(false);
    }
  });

  it("refuses what the quote prices without checking", () => {
    // The quote validates only its price inputs (duration and the image and
    // video lists), so it priced a request with no reference, audio alone, no
    // prompt, an empty or 7,001-character prompt, an off-list aspect ratio or
    // resolution, an image field this model does not take and a fourth audio
    // clip. The field docs require an image or video reference, and the
    // published schema bounds the prompt, lists the enums and takes at most
    // three audio clips.
    expect(evidence.unvalidated.map(({ case: label }) => label)).toEqual([
      "prompt only (no reference), 4 s",
      "audio only, 4 s",
      "empty body",
      "empty prompt",
      "prompt 7001 chars",
      "off-enum aspect_ratio 2:1",
      "off-enum resolution 1080p",
      "off-enum resolution 480p",
      "unknown field image",
      "4 reference audios",
    ]);
    for (const quote of evidence.unvalidated) {
      const inputs = quote.promptRepeat
        ? {
            ...quote.inputs,
            prompt: quote.promptRepeat.char.repeat(quote.promptRepeat.count),
          }
        : quote.inputs;
      if (quote.case === "unknown field image") {
        expect(catalog.additionalProperties).toBe(false);
        expect(schema.parse(inputs)).not.toHaveProperty("image");
        continue;
      }
      expect(schema.safeParse(inputs).success, quote.case).toBe(false);
    }
  });

  it("needs at least one reference image or video; audio cannot be alone", () => {
    const { prompt } = input;
    for (const key of ["reference_images", "reference_videos"]) {
      expect(
        schema.safeParse({ prompt, [key]: ["https://example.com/ref"] })
          .success,
        key
      ).toBe(true);
    }
    const result = schema.safeParse({
      prompt,
      reference_images: [],
      reference_videos: [],
      reference_audios: ["https://example.com/ref.mp3"],
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(
      "Supply at least one reference image or video."
    );
  });
});

describe("WaveSpeed MiniMax H3 Lite reference-to-video", () => {
  const schema = createWaveSpeed({ apiKey: "test" }).api.v3.minimax.h3Lite
    .referenceToVideo.schema;
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/minimax-h3-lite-reference-to-video-2026-12-17.json",
      "utf8"
    )
  ) as {
    model: string;
    request_schema: {
      required: string[];
      additionalProperties: boolean;
      "x-order-properties": string[];
      properties: {
        prompt: { minLength: number; maxLength: number };
        aspect_ratio: { enum: string[]; default: string };
        resolution: { enum: string[]; default: string };
        duration: { enum: number[]; default: number };
        reference_images: { maxItems: number };
        reference_videos: { maxItems: number };
        reference_audios: { maxItems: number };
      };
    };
    quotes: { case: string; inputs: Record<string, unknown> }[];
    unvalidated: {
      case: string;
      inputs: Record<string, unknown>;
      promptRepeat?: { char: string; count: number };
    }[];
    rejected: { case: string; inputs: Record<string, unknown> }[];
  };
  const catalog = evidence.request_schema;
  const input = {
    prompt: "Image 1 is a cat. The cat slowly blinks.",
    reference_images: ["https://example.com/cat.jpg"],
  };

  it("matches the published fields, order, enums, limits and defaults", () => {
    expect(evidence.model).toBe("minimax/h3-lite/reference-to-video");
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect(z.toJSONSchema(schema).required).toEqual(catalog.required);
    expect(schema.parse(input)).toEqual(input);
    expect(catalog.properties.prompt).toMatchObject({
      minLength: 1,
      maxLength: 7000,
    });
    expect(
      schema.safeParse({ ...input, prompt: "a".repeat(7000) }).success
    ).toBe(true);
    for (const key of ["resolution", "aspect_ratio"] as const) {
      expect(schema.shape[key].unwrap().options).toEqual(
        catalog.properties[key].enum
      );
    }
    const properties = z.toJSONSchema(schema).properties as Record<
      string,
      { maxItems?: number }
    >;
    for (const key of [
      "reference_images",
      "reference_videos",
      "reference_audios",
    ] as const) {
      expect(properties[key]?.maxItems, key).toBe(
        catalog.properties[key].maxItems
      );
    }
    for (const key of ["duration", "resolution", "aspect_ratio"] as const) {
      expect(schema.shape[key].description?.replaceAll("`", "")).toContain(
        `WaveSpeed default: ${catalog.properties[key].default}`
      );
    }
  });

  it("enforces the published duration enum (4-15 s, integers)", () => {
    expect(catalog.properties.duration.enum).toEqual([
      4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15,
    ]);
    for (const duration of catalog.properties.duration.enum) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(true);
    }
    for (const duration of [3, 16, 4.5, "5"]) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(false);
    }
  });

  it("accepts every quoted request and refuses what WaveSpeed refused", () => {
    expect(evidence.quotes).toHaveLength(67);
    for (const quote of evidence.quotes) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(true);
    }
    expect(evidence.rejected.map(({ case: label }) => label)).toEqual([
      "off-enum resolution 1080p",
      "off-enum resolution 720p",
      "off-enum resolution 480P",
      "10 reference images",
      "4 reference videos",
      "duration 3",
      "duration 16",
      "duration 4.5",
      "duration string 5",
    ]);
    for (const quote of evidence.rejected) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(false);
    }
  });

  it("refuses what the quote prices without checking", () => {
    // The quote validates only its price inputs (duration, resolution and the
    // image and video lists), so it priced a request with no reference, audio
    // alone, no prompt, an empty or 7,001-character prompt, an off-list aspect
    // ratio, an image field this model does not take and a fourth audio clip.
    // The field docs require an image or video reference, and the published
    // schema bounds the prompt, lists the aspect-ratio enum and takes at most
    // three audio clips.
    expect(evidence.unvalidated.map(({ case: label }) => label)).toEqual([
      "prompt only (no reference), 480p 4 s",
      "audio only, 480p 4 s",
      "empty body",
      "empty prompt",
      "prompt 7001 chars",
      "off-enum aspect_ratio 2:1",
      "unknown field image",
      "4 reference audios",
    ]);
    for (const quote of evidence.unvalidated) {
      const inputs = quote.promptRepeat
        ? {
            ...quote.inputs,
            prompt: quote.promptRepeat.char.repeat(quote.promptRepeat.count),
          }
        : quote.inputs;
      if (quote.case === "unknown field image") {
        expect(catalog.additionalProperties).toBe(false);
        expect(schema.parse(inputs)).not.toHaveProperty("image");
        continue;
      }
      expect(schema.safeParse(inputs).success, quote.case).toBe(false);
    }
  });

  it("needs at least one reference image or video; audio cannot be alone", () => {
    const { prompt } = input;
    for (const key of ["reference_images", "reference_videos"]) {
      expect(
        schema.safeParse({ prompt, [key]: ["https://example.com/ref"] })
          .success,
        key
      ).toBe(true);
    }
    const result = schema.safeParse({
      prompt,
      reference_images: [],
      reference_videos: [],
      reference_audios: ["https://example.com/ref.mp3"],
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(
      "Supply at least one reference image or video."
    );
  });
});

describe("WaveSpeed MiniMax H3 Singularity reference-to-video", () => {
  const client = createWaveSpeed({ apiKey: "test" });
  const schema =
    client.api.v3.wavespeedAi.minimaxH3Singularity.referenceToVideo.schema;
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/wavespeed-ai-minimax-h3-singularity-reference-to-video-2026-12-17.json",
      "utf8"
    )
  ) as {
    model: string;
    request_schema: {
      required: string[];
      additionalProperties: boolean;
      "x-order-properties": string[];
      properties: {
        prompt: { type: string; minLength?: number; maxLength?: number };
        aspect_ratio: { enum: string[]; default: string };
        resolution: { enum: string[]; default: string };
        duration: { enum: number[]; default: number };
        enable_prompt_expansion: { default: boolean; type: string };
        seed: { type: string };
        reference_images: { maxItems: number };
        reference_videos: { maxItems: number };
        reference_audios: { maxItems: number };
      };
    };
    quotes: { case: string; inputs: Record<string, unknown> }[];
    unvalidated: {
      case: string;
      inputs: Record<string, unknown>;
      promptRepeat?: { char: string; count: number };
    }[];
    rejected: { case: string; inputs: Record<string, unknown> }[];
  };
  const catalog = evidence.request_schema;
  const input = {
    prompt: "Picture 1 is a cat. The cat slowly blinks.",
    reference_images: ["https://example.com/cat.jpg"],
  };

  it("is a leaf on the image-to-video sibling's namespace", () => {
    expect(Object.keys(client.api.v3.wavespeedAi.minimaxH3Singularity)).toEqual(
      expect.arrayContaining(["imageToVideo", "referenceToVideo"])
    );
  });

  it("matches the published fields, order, enums, limits and defaults", () => {
    expect(evidence.model).toBe(
      "wavespeed-ai/minimax-h3-singularity/reference-to-video"
    );
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect(z.toJSONSchema(schema).required).toEqual(catalog.required);
    expect(schema.parse(input)).toEqual(input);
    // The published prompt has no length bounds.
    expect(catalog.properties.prompt).toEqual({
      description: expect.any(String),
      type: "string",
    });
    for (const key of ["resolution", "aspect_ratio"] as const) {
      expect(schema.shape[key].unwrap().options).toEqual(
        catalog.properties[key].enum
      );
    }
    const properties = z.toJSONSchema(schema).properties as Record<
      string,
      { maxItems?: number }
    >;
    for (const key of [
      "reference_images",
      "reference_videos",
      "reference_audios",
    ] as const) {
      expect(properties[key]?.maxItems, key).toBe(
        catalog.properties[key].maxItems
      );
    }
    for (const key of ["duration", "resolution", "aspect_ratio"] as const) {
      expect(schema.shape[key].description?.replaceAll("`", "")).toContain(
        `WaveSpeed default: ${catalog.properties[key].default}`
      );
    }
    // WaveSpeed flipped enable_prompt_expansion from default true (2026-12-17
    // snapshot) to default false (re-read 2027-01-01, ac-17vkzt).
    expect(schema.shape.enable_prompt_expansion.description).toContain(
      "WaveSpeed default: false."
    );
    expect(catalog.properties.enable_prompt_expansion.type).toBe("boolean");
    expect(catalog.properties.seed.type).toBe("integer");
  });

  it("enforces the published duration enum (3-15 s, integers)", () => {
    expect(catalog.properties.duration.enum).toEqual([
      3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15,
    ]);
    for (const duration of catalog.properties.duration.enum) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(true);
    }
    for (const duration of [2, 16, 3.5, "5"]) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(false);
    }
  });

  it("accepts every quoted request and refuses what WaveSpeed refused", () => {
    expect(evidence.quotes).toHaveLength(112);
    for (const quote of evidence.quotes) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(true);
    }
    expect(evidence.rejected.map(({ case: label }) => label)).toEqual([
      "off-enum resolution 2k",
      "off-enum resolution 720p",
      "off-enum resolution 480P",
      "10 reference images",
      "4 reference videos",
      "4 reference audios",
      "duration 2",
      "duration 16",
      "duration 3.5",
      "duration string 5",
    ]);
    for (const quote of evidence.rejected) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(false);
    }
  });

  it("handles what the quote prices without checking", () => {
    // The quote validates only its price inputs (duration, resolution and the
    // three reference lists), so it priced a request with no reference, audio
    // alone, empty lists, an empty body, an empty or 20,001-character prompt,
    // an off-list aspect ratio and an image field this model does not take.
    // The field docs require at least one reference input (audio counts), the
    // published schema lists the aspect-ratio enum and sets no prompt bounds.
    expect(evidence.unvalidated.map(({ case: label }) => label)).toEqual([
      "prompt only (no reference), 480p 3 s",
      "prompt only (no reference), catalog defaults",
      "audio only, 480p 3 s",
      "empty reference lists, 480p 3 s",
      "empty body",
      "empty prompt",
      "prompt 20001 chars",
      "off-enum aspect_ratio 2:1",
      "unknown field image",
    ]);
    const accepted = new Set([
      "audio only, 480p 3 s",
      "empty prompt",
      "prompt 20001 chars",
    ]);
    for (const quote of evidence.unvalidated) {
      const inputs = quote.promptRepeat
        ? {
            ...quote.inputs,
            prompt: quote.promptRepeat.char.repeat(quote.promptRepeat.count),
          }
        : quote.inputs;
      if (quote.case === "unknown field image") {
        expect(catalog.additionalProperties).toBe(false);
        expect(schema.parse(inputs)).not.toHaveProperty("image");
        continue;
      }
      expect(schema.safeParse(inputs).success, quote.case).toBe(
        accepted.has(quote.case)
      );
    }
  });

  it("needs at least one reference image, video or audio clip", () => {
    const { prompt } = input;
    for (const key of [
      "reference_images",
      "reference_videos",
      "reference_audios",
    ]) {
      expect(
        schema.safeParse({ prompt, [key]: ["https://example.com/ref"] })
          .success,
        key
      ).toBe(true);
    }
    const result = schema.safeParse({
      prompt,
      reference_images: [],
      reference_videos: [],
      reference_audios: [],
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(
      "Supply at least one reference image, video or audio."
    );
  });
});

describe("WaveSpeed MiniMax H3 Open Weights reference-to-video", () => {
  const client = createWaveSpeed({ apiKey: "test" });
  const schema = client.api.v3.wavespeedAi.minimaxH3.referenceToVideo.schema;
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/wavespeed-ai-minimax-h3-reference-to-video-2026-12-17.json",
      "utf8"
    )
  ) as {
    model: string;
    request_schema: {
      required: string[];
      additionalProperties: boolean;
      "x-order-properties": string[];
      properties: {
        prompt: { type: string; minLength?: number; maxLength?: number };
        aspect_ratio: { enum: string[]; default: string };
        resolution: { enum: string[]; default: string };
        duration: { enum: number[]; default: number };
        enable_prompt_expansion: { default: boolean; type: string };
        seed: { type: string };
        reference_images: { maxItems: number };
        reference_videos: { maxItems: number };
        reference_audios: { maxItems: number };
      };
    };
    quotes: { case: string; inputs: Record<string, unknown> }[];
    unvalidated: {
      case: string;
      inputs: Record<string, unknown>;
      promptRepeat?: { char: string; count: number };
    }[];
    rejected: { case: string; inputs: Record<string, unknown> }[];
  };
  const catalog = evidence.request_schema;
  const input = {
    prompt: "Picture 1 is a cat. The cat slowly blinks.",
    reference_images: ["https://example.com/cat.jpg"],
  };

  it("is a leaf on the existing wavespeedAi.minimaxH3 namespace", () => {
    expect(Object.keys(client.api.v3.wavespeedAi.minimaxH3)).toEqual(
      expect.arrayContaining([
        "videoEdit",
        "imageToVideo",
        "textToVideo",
        "referenceToVideo",
      ])
    );
  });

  it("matches the published fields, order, enums, limits and defaults", () => {
    expect(evidence.model).toBe("wavespeed-ai/minimax-h3/reference-to-video");
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect(z.toJSONSchema(schema).required).toEqual(catalog.required);
    expect(schema.parse(input)).toEqual(input);
    // The published prompt has no length bounds.
    expect(catalog.properties.prompt).toEqual({
      description: expect.any(String),
      type: "string",
    });
    for (const key of ["resolution", "aspect_ratio"] as const) {
      expect(schema.shape[key].unwrap().options).toEqual(
        catalog.properties[key].enum
      );
    }
    const properties = z.toJSONSchema(schema).properties as Record<
      string,
      { maxItems?: number }
    >;
    for (const key of [
      "reference_images",
      "reference_videos",
      "reference_audios",
    ] as const) {
      expect(properties[key]?.maxItems, key).toBe(
        catalog.properties[key].maxItems
      );
    }
    for (const key of ["duration", "resolution", "aspect_ratio"] as const) {
      expect(schema.shape[key].description?.replaceAll("`", "")).toContain(
        `WaveSpeed default: ${catalog.properties[key].default}`
      );
    }
    // WaveSpeed flipped enable_prompt_expansion from default true (2026-12-17
    // snapshot) to default false (re-read 2027-01-01, ac-17vkzt).
    expect(schema.shape.enable_prompt_expansion.description).toContain(
      "WaveSpeed default: false."
    );
    expect(catalog.properties.enable_prompt_expansion.type).toBe("boolean");
    expect(catalog.properties.seed.type).toBe("integer");
  });

  it("enforces the published duration enum (3-15 s, integers)", () => {
    expect(catalog.properties.duration.enum).toEqual([
      3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15,
    ]);
    for (const duration of catalog.properties.duration.enum) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(true);
    }
    for (const duration of [2, 16, 3.5, "5"]) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(false);
    }
  });

  it("accepts every quoted request and refuses what WaveSpeed refused", () => {
    expect(evidence.quotes).toHaveLength(112);
    for (const quote of evidence.quotes) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(true);
    }
    expect(evidence.rejected.map(({ case: label }) => label)).toEqual([
      "off-enum resolution 2k",
      "off-enum resolution 720p",
      "off-enum resolution 480P",
      "10 reference images",
      "4 reference videos",
      "4 reference audios",
      "duration 2",
      "duration 16",
      "duration 3.5",
      "duration string 5",
    ]);
    for (const quote of evidence.rejected) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(false);
    }
  });

  it("handles what the quote prices without checking", () => {
    // The quote validates only its price inputs (duration, resolution and the
    // three reference lists), so it priced a request with no reference, audio
    // alone, empty lists, an empty body, an empty or 20,001-character prompt,
    // an off-list aspect ratio and an image field this model does not take.
    // The field docs require at least one reference input (audio counts), the
    // published schema lists the aspect-ratio enum and sets no prompt bounds.
    expect(evidence.unvalidated.map(({ case: label }) => label)).toEqual([
      "prompt only (no reference), 480p 3 s",
      "prompt only (no reference), catalog defaults",
      "audio only, 480p 3 s",
      "empty reference lists, 480p 3 s",
      "empty body",
      "empty prompt",
      "prompt 20001 chars",
      "off-enum aspect_ratio 2:1",
      "unknown field image",
    ]);
    const accepted = new Set([
      "audio only, 480p 3 s",
      "empty prompt",
      "prompt 20001 chars",
    ]);
    for (const quote of evidence.unvalidated) {
      const inputs = quote.promptRepeat
        ? {
            ...quote.inputs,
            prompt: quote.promptRepeat.char.repeat(quote.promptRepeat.count),
          }
        : quote.inputs;
      if (quote.case === "unknown field image") {
        expect(catalog.additionalProperties).toBe(false);
        expect(schema.parse(inputs)).not.toHaveProperty("image");
        continue;
      }
      expect(schema.safeParse(inputs).success, quote.case).toBe(
        accepted.has(quote.case)
      );
    }
  });

  it("needs at least one reference image, video or audio clip", () => {
    const { prompt } = input;
    for (const key of [
      "reference_images",
      "reference_videos",
      "reference_audios",
    ]) {
      expect(
        schema.safeParse({ prompt, [key]: ["https://example.com/ref"] })
          .success,
        key
      ).toBe(true);
    }
    const result = schema.safeParse({
      prompt,
      reference_images: [],
      reference_videos: [],
      reference_audios: [],
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(
      "Supply at least one reference image, video or audio."
    );
  });
});

describe("WaveSpeed Seedance 2.5 Flash Spicy image-to-video", () => {
  const schema = createWaveSpeed({ apiKey: "test" }).api.v3.bytedance
    .seedance2p5Flash.imageToVideoSpicy.schema;
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/bytedance-seedance-2.5-flash-image-to-video-spicy-2026-12-17.json",
      "utf8"
    )
  ) as {
    request_schema: {
      required: string[];
      "x-order-properties": string[];
      properties: {
        resolution: { enum: string[]; default: string };
        duration: { minimum: number; maximum: number; default: number };
        generate_audio: { default: boolean };
      };
    };
    quotes: { case: string; inputs: Record<string, unknown> }[];
    unvalidated: { case: string; inputs: Record<string, unknown> }[];
    rejected: { case: string; inputs: Record<string, unknown> }[];
  };
  const catalog = evidence.request_schema;
  const input = {
    image: "https://example.com/cat1.jpg",
  };

  it("matches the published fields, order, enums and provider defaults", () => {
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect(z.toJSONSchema(schema).required).toEqual(catalog.required);
    expect(schema.parse(input)).toEqual(input);
    expect(schema.shape.resolution.unwrap().options).toEqual(
      catalog.properties.resolution.enum
    );
    for (const key of ["duration", "resolution", "generate_audio"] as const) {
      expect(schema.shape[key].description?.replaceAll("`", "")).toContain(
        `WaveSpeed default: ${catalog.properties[key].default}`
      );
    }
  });

  it("accepts every quoted request and refuses what WaveSpeed refused", () => {
    expect(evidence.quotes).toHaveLength(19);
    for (const quote of evidence.quotes) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(true);
    }
    expect(evidence.rejected).toHaveLength(7);
    for (const quote of evidence.rejected) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(false);
    }
  });

  it("refuses what the quote prices without checking", () => {
    expect(evidence.unvalidated.map(({ case: label }) => label)).toEqual([
      "no image (prompt only), 480p 4 s",
      "last_image only (no image), 480p 4 s",
      "empty body",
      "seed 1.5 (non-integer)",
    ]);
    for (const quote of evidence.unvalidated) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(false);
    }
  });

  it("requires image and accepts optional prompt, last_image and seed", () => {
    expect(schema.safeParse({ image: "" }).success).toBe(false);
    expect(schema.safeParse({ prompt: "Animate." }).success).toBe(false);
    expect(schema.safeParse({ last_image: "end.jpg" }).success).toBe(false);
    expect(
      schema.safeParse({
        ...input,
        prompt: "Bold motion.",
        last_image: "end.jpg",
        seed: -1,
      }).success
    ).toBe(true);
    expect(schema.safeParse({ ...input, last_image: "" }).success).toBe(false);
    expect(schema.safeParse({ ...input, seed: 1.5 }).success).toBe(false);
  });

  it("enforces the published duration range and resolution enum", () => {
    const { minimum, maximum } = catalog.properties.duration;
    for (const duration of [minimum, maximum]) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(true);
    }
    for (const duration of [minimum - 1, maximum + 1, 4.5, "4"]) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(false);
    }
    for (const resolution of ["1080p", "4k", "480P"]) {
      expect(schema.safeParse({ ...input, resolution }).success).toBe(false);
    }
  });
});

describe("WaveSpeed Seedance 2.5 Flash Turbo image-to-video", () => {
  const schema = createWaveSpeed({ apiKey: "test" }).api.v3.bytedance
    .seedance2p5Flash.imageToVideoTurbo.schema;
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/bytedance-seedance-2.5-flash-image-to-video-turbo-2026-12-17.json",
      "utf8"
    )
  ) as {
    request_schema: {
      required: string[];
      "x-order-properties": string[];
      properties: {
        resolution: { enum: string[]; default: string };
        duration: { minimum: number; maximum: number; default: number };
        generate_audio: { default: boolean };
      };
    };
    quotes: { case: string; inputs: Record<string, unknown> }[];
    unvalidated: { case: string; inputs: Record<string, unknown> }[];
    rejected: { case: string; inputs: Record<string, unknown> }[];
  };
  const catalog = evidence.request_schema;
  const input = {
    prompt: "The cat slowly blinks.",
    image: "https://example.com/cat1.jpg",
  };

  it("matches the published fields, order, enums and provider defaults", () => {
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect(z.toJSONSchema(schema).required).toEqual(catalog.required);
    expect(schema.parse(input)).toEqual(input);
    expect(schema.shape.resolution.unwrap().options).toEqual(
      catalog.properties.resolution.enum
    );
    for (const key of ["duration", "resolution", "generate_audio"] as const) {
      expect(schema.shape[key].description?.replaceAll("`", "")).toContain(
        `WaveSpeed default: ${catalog.properties[key].default}`
      );
    }
  });

  it("accepts every quoted request and refuses what WaveSpeed refused", () => {
    expect(evidence.quotes).toHaveLength(19);
    for (const quote of evidence.quotes) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(true);
    }
    expect(evidence.rejected).toHaveLength(7);
    for (const quote of evidence.rejected) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(false);
    }
  });

  it("refuses the missing fields the quote priced without checking", () => {
    expect(evidence.unvalidated.map(({ case: label }) => label)).toEqual([
      "no prompt (image only), 720p 4 s",
      "no image (prompt only), 720p 4 s",
      "empty body",
      "unknown seed field, 720p 4 s",
      "unknown output_format field, 720p 4 s",
    ]);
    for (const quote of evidence.unvalidated.slice(0, 3)) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(false);
    }
    // seed and output_format are not published for this route: zod strips
    // them rather than refusing the request.
    for (const quote of evidence.unvalidated.slice(3)) {
      const parsed = schema.safeParse(quote.inputs);
      expect(parsed.success, quote.case).toBe(true);
      expect(parsed.data, quote.case).not.toHaveProperty("seed");
      expect(parsed.data, quote.case).not.toHaveProperty("output_format");
    }
  });

  it("requires prompt and image and accepts an optional last_image", () => {
    expect(schema.safeParse({ image: input.image }).success).toBe(false);
    expect(schema.safeParse({ prompt: input.prompt }).success).toBe(false);
    expect(
      schema.safeParse({
        ...input,
        last_image: "end.jpg",
        resolution: "1080p",
        duration: 30,
        generate_audio: true,
      }).success
    ).toBe(true);
  });

  it("enforces the published duration range and resolution enum", () => {
    const { minimum, maximum } = catalog.properties.duration;
    for (const duration of [minimum, maximum]) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(true);
    }
    for (const duration of [minimum - 1, maximum + 1, 4.5, "4"]) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(false);
    }
    for (const resolution of ["480p", "4k", "720P"]) {
      expect(schema.safeParse({ ...input, resolution }).success).toBe(false);
    }
  });
});

describe("WaveSpeed Muse Video 2 text-to-video", () => {
  const schema = createWaveSpeed({ apiKey: "test" }).api.v3.meta.museVideo2
    .textToVideo.schema;
  interface Quote {
    case: string;
    inputs: Record<string, unknown>;
    promptRepeat?: { char: string; count: number };
  }
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/meta-muse-video-2-text-to-video-2026-12-18.json",
      "utf8"
    )
  ) as {
    request_schema: {
      required: string[];
      additionalProperties: boolean;
      "x-order-properties": string[];
      properties: {
        prompt: { maxLength: number };
        duration: { minimum: number; maximum: number; default: number };
        aspect_ratio: { enum: string[]; default: string };
      };
    };
    quotes: Quote[];
    unvalidated: Quote[];
    rejected: Quote[];
  };
  const catalog = evidence.request_schema;
  const input = { prompt: "A cat slowly blinks." };
  // The fixture stores a long probe prompt as a repeated character.
  const body = ({ inputs, promptRepeat }: Quote) =>
    promptRepeat
      ? { ...inputs, prompt: promptRepeat.char.repeat(promptRepeat.count) }
      : inputs;

  it("matches the published fields, order, enum, bounds and defaults", () => {
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect(z.toJSONSchema(schema).required).toEqual(catalog.required);
    expect(schema.parse(input)).toEqual(input);
    expect(schema.shape.aspect_ratio.unwrap().options).toEqual(
      catalog.properties.aspect_ratio.enum
    );
    for (const key of ["duration", "aspect_ratio"] as const) {
      expect(schema.shape[key].description?.replaceAll("`", "")).toContain(
        `WaveSpeed default: ${catalog.properties[key].default}`
      );
    }
    const json = z.toJSONSchema(schema) as {
      properties: Record<
        string,
        { maxLength?: number; minimum?: number; maximum?: number }
      >;
    };
    expect(json.properties.prompt?.maxLength).toBe(
      catalog.properties.prompt.maxLength
    );
    expect(json.properties.duration?.minimum).toBe(
      catalog.properties.duration.minimum
    );
    expect(json.properties.duration?.maximum).toBe(
      catalog.properties.duration.maximum
    );
    // WaveSpeed publishes no resolution field for this model.
    expect(Object.keys(catalog.properties)).not.toContain("resolution");
  });

  it("accepts every quoted request and refuses what WaveSpeed refused", () => {
    expect(evidence.quotes).toHaveLength(17);
    for (const quote of evidence.quotes) {
      expect(schema.safeParse(body(quote)).success, quote.case).toBe(true);
    }
    expect(evidence.rejected).toHaveLength(4);
    for (const quote of evidence.rejected) {
      expect(schema.safeParse(body(quote)).success, quote.case).toBe(false);
    }
  });

  it("handles what the quote prices without checking", () => {
    // The quote only validates its price input (duration), so it priced an
    // off-list aspect ratio, resolution and image fields this model does not
    // take, an empty body, a prompt over the published 10,000-character limit
    // and an empty prompt. The published schema lists the ratios, allows no
    // other fields, requires the prompt and bounds its length from above only.
    expect(evidence.unvalidated.map(({ case: label }) => label)).toEqual([
      "aspect_ratio 2:1 (off-enum), 4 s",
      "unknown field resolution 1080p, 4 s",
      "unknown field image, 4 s",
      "empty body",
      "prompt 10001 chars (over maxLength 10000), 4 s",
      "empty prompt, 4 s",
    ]);
    const [offEnum, resolution, image, empty, longPrompt, emptyPrompt] =
      evidence.unvalidated;
    expect(schema.safeParse(offEnum?.inputs).success).toBe(false);
    expect(catalog.additionalProperties).toBe(false);
    expect(schema.parse(resolution?.inputs)).not.toHaveProperty("resolution");
    expect(schema.parse(image?.inputs)).not.toHaveProperty("image");
    expect(schema.safeParse(empty?.inputs).success).toBe(false);
    expect(longPrompt && body(longPrompt).prompt).toHaveLength(10001);
    expect(longPrompt && schema.safeParse(body(longPrompt)).success).toBe(
      false
    );
    expect(schema.safeParse(emptyPrompt?.inputs).success).toBe(true);
  });

  it("enforces the published duration range", () => {
    const { minimum, maximum } = catalog.properties.duration;
    for (const duration of [minimum, maximum]) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(true);
    }
    for (const duration of [minimum - 1, maximum + 1, 4.5]) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(false);
    }
  });
});
describe("WaveSpeed Seedance 2.5 Flash motion control", () => {
  const schema = createWaveSpeed({ apiKey: "test" }).api.v3.bytedance
    .seedance2p5Flash.motionControl.schema;
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/bytedance-seedance-2.5-flash-motion-control-2026-12-17.json",
      "utf8"
    )
  ) as {
    request_schema: {
      required: string[];
      additionalProperties: boolean;
      "x-order-properties": string[];
      properties: {
        reference_images: { maxItems: number };
        resolution: { enum: string[]; default: string };
        generate_audio: { default: boolean };
      };
    };
    quotes: { case: string; inputs: Record<string, unknown> }[];
    unvalidated: { case: string; inputs: Record<string, unknown> }[];
    rejected: { case: string; inputs: Record<string, unknown> }[];
  };
  const catalog = evidence.request_schema;
  const input = {
    video: "https://example.com/motion.mp4",
    prompt: "A knight in silver armor.",
  };

  it("matches the published fields, order, enums, limits and defaults", () => {
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect(z.toJSONSchema(schema).required).toEqual(catalog.required);
    expect(schema.parse(input)).toEqual(input);
    expect(schema.shape.resolution.unwrap().options).toEqual(
      catalog.properties.resolution.enum
    );
    const properties = z.toJSONSchema(schema).properties as Record<
      string,
      { maxItems?: number }
    >;
    expect(properties.reference_images?.maxItems).toBe(
      catalog.properties.reference_images.maxItems
    );
    for (const key of ["resolution", "generate_audio"] as const) {
      expect(schema.shape[key].description?.replaceAll("`", "")).toContain(
        `WaveSpeed default: ${catalog.properties[key].default}`
      );
    }
  });

  it("requires a reference image or character prompt and caps reference_images at 10", () => {
    expect(
      schema.safeParse({
        video: input.video,
        reference_images: ["https://example.com/char.jpg"],
      }).success
    ).toBe(true);
    expect(schema.safeParse(input).success).toBe(true);

    const missing = schema.safeParse({ video: input.video });
    expect(missing.success).toBe(false);
    expect(missing.error?.issues[0]?.message).toBe(
      "Supply at least one reference image or describe the character in prompt."
    );
    expect(
      schema.safeParse({
        video: input.video,
        reference_images: [],
        prompt: "   ",
      }).success
    ).toBe(false);

    expect(
      schema.safeParse({
        video: input.video,
        reference_images: Array.from(
          { length: 10 },
          (_, i) => `https://example.com/${i}.jpg`
        ),
      }).success
    ).toBe(true);
    expect(
      schema.safeParse({
        video: input.video,
        reference_images: Array.from(
          { length: 11 },
          (_, i) => `https://example.com/${i}.jpg`
        ),
      }).success
    ).toBe(false);
  });

  it("accepts every quoted request and refuses what WaveSpeed refused", () => {
    expect(evidence.quotes).toHaveLength(17);
    for (const quote of evidence.quotes) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(true);
    }
    expect(evidence.rejected.map(({ case: label }) => label)).toEqual([
      "off-enum resolution 4k",
      "off-enum resolution 720P",
      "off-enum resolution 360p",
    ]);
    for (const quote of evidence.rejected) {
      expect(schema.safeParse(quote.inputs).success, quote.case).toBe(false);
    }
  });

  it("handles what the quote prices without checking", () => {
    expect(evidence.unvalidated.map(({ case: label }) => label)).toEqual([
      "video only (no reference_images or prompt)",
      "empty reference_images and no prompt",
      "480p, no video",
      "empty body",
      "unknown field duration",
      "unknown field output_format",
      "image URL as video",
      "11 reference_images",
    ]);
    const [
      videoOnly,
      emptyRefs,
      noVideo,
      empty,
      unknownDuration,
      unknownFormat,
      imageAsVideo,
      tooManyImages,
    ] = evidence.unvalidated;
    for (const bad of [videoOnly, emptyRefs, noVideo, empty, tooManyImages]) {
      expect(schema.safeParse(bad?.inputs).success, bad?.case).toBe(false);
    }
    expect(catalog.additionalProperties).toBe(false);
    expect(schema.parse(unknownDuration?.inputs)).not.toHaveProperty(
      "duration"
    );
    expect(schema.parse(unknownFormat?.inputs)).not.toHaveProperty(
      "output_format"
    );
    expect(schema.safeParse(imageAsVideo?.inputs).success).toBe(true);
  });
});

describe("WaveSpeed Muse Video 2 reference-to-video", () => {
  const schema = createWaveSpeed({ apiKey: "test" }).api.v3.meta.museVideo2
    .referenceToVideo.schema;
  interface Quote {
    case: string;
    inputs: Record<string, unknown>;
    promptRepeat?: { char: string; count: number };
  }
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/meta-muse-video-2-reference-to-video-2026-12-18.json",
      "utf8"
    )
  ) as {
    request_schema: {
      required: string[];
      additionalProperties: boolean;
      "x-order-properties": string[];
      properties: {
        prompt: { maxLength: number };
        reference_images: { minItems: number; maxItems: number };
        reference_audios: { maxItems: number };
        duration: { minimum: number; maximum: number; default: number };
        aspect_ratio: { enum: string[]; default: string };
      };
    };
    quotes: Quote[];
    unvalidated: Quote[];
    rejected: Quote[];
  };
  const catalog = evidence.request_schema;
  const image =
    "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg";
  const input = {
    prompt: "The cat in @Image1 slowly blinks.",
    reference_images: [image],
  };
  // The fixture stores a long probe prompt as a repeated character.
  const body = ({ inputs, promptRepeat }: Quote) =>
    promptRepeat
      ? { ...inputs, prompt: promptRepeat.char.repeat(promptRepeat.count) }
      : inputs;

  it("matches the published fields, order, enum, bounds and defaults", () => {
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect([...(z.toJSONSchema(schema).required ?? [])].sort()).toEqual(
      [...catalog.required].sort()
    );
    expect(schema.parse(input)).toEqual(input);
    expect(schema.shape.aspect_ratio.unwrap().options).toEqual(
      catalog.properties.aspect_ratio.enum
    );
    for (const key of ["duration", "aspect_ratio"] as const) {
      expect(schema.shape[key].description?.replaceAll("`", "")).toContain(
        `WaveSpeed default: ${catalog.properties[key].default}`
      );
    }
    const json = z.toJSONSchema(schema) as {
      properties: Record<
        string,
        {
          maxLength?: number;
          minimum?: number;
          maximum?: number;
          minItems?: number;
          maxItems?: number;
        }
      >;
    };
    expect(json.properties.prompt?.maxLength).toBe(
      catalog.properties.prompt.maxLength
    );
    expect(json.properties.reference_images?.minItems).toBe(
      catalog.properties.reference_images.minItems
    );
    expect(json.properties.reference_images?.maxItems).toBe(
      catalog.properties.reference_images.maxItems
    );
    expect(json.properties.reference_audios?.maxItems).toBe(
      catalog.properties.reference_audios.maxItems
    );
    expect(json.properties.duration?.minimum).toBe(
      catalog.properties.duration.minimum
    );
    expect(json.properties.duration?.maximum).toBe(
      catalog.properties.duration.maximum
    );
    // WaveSpeed publishes no resolution field for this model.
    expect(Object.keys(catalog.properties)).not.toContain("resolution");
  });

  it("accepts every quoted request and refuses what WaveSpeed refused", () => {
    expect(evidence.quotes).toHaveLength(20);
    for (const quote of evidence.quotes) {
      expect(schema.safeParse(body(quote)).success, quote.case).toBe(true);
    }
    expect(evidence.rejected).toHaveLength(4);
    for (const quote of evidence.rejected) {
      expect(schema.safeParse(body(quote)).success, quote.case).toBe(false);
    }
  });

  it("handles what the quote prices without checking", () => {
    // The quote only validates its price input (duration), so it priced
    // reference lists over the published limits, a missing or empty image
    // list, an empty body, an off-list aspect ratio, a resolution field this
    // model does not take, a prompt over the published 10,000-character limit
    // and an empty prompt. The published schema requires 1-20 images, caps
    // the audio at 5, lists the ratios, allows no other fields, requires the
    // prompt and bounds its length from above only.
    expect(evidence.unvalidated.map(({ case: label }) => label)).toEqual([
      "21 images (over maxItems 20), 4 s",
      "six audios (over maxItems 5), 4 s",
      "empty reference_images, 4 s",
      "no reference_images (required), 4 s",
      "empty body",
      "aspect_ratio 2:1 (off-enum), 4 s",
      "unknown field resolution 1080p, 4 s",
      "prompt 10001 chars (over maxLength 10000), 4 s",
      "empty prompt, 4 s",
    ]);
    const [
      tooManyImages,
      tooManyAudios,
      noImages,
      missingImages,
      empty,
      offEnum,
      resolution,
      longPrompt,
      emptyPrompt,
    ] = evidence.unvalidated;
    for (const refused of [
      tooManyImages,
      tooManyAudios,
      noImages,
      missingImages,
      empty,
      offEnum,
    ]) {
      expect(schema.safeParse(refused?.inputs).success, refused?.case).toBe(
        false
      );
    }
    expect(catalog.additionalProperties).toBe(false);
    expect(schema.parse(resolution?.inputs)).not.toHaveProperty("resolution");
    expect(longPrompt && body(longPrompt).prompt).toHaveLength(10001);
    expect(longPrompt && schema.safeParse(body(longPrompt)).success).toBe(
      false
    );
    expect(schema.safeParse(emptyPrompt?.inputs).success).toBe(true);
  });

  it("enforces the published duration range", () => {
    const { minimum, maximum } = catalog.properties.duration;
    for (const duration of [minimum, maximum]) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(true);
    }
    for (const duration of [minimum - 1, maximum + 1, 4.5]) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(false);
    }
  });
});

describe("WaveSpeed Muse Video 2 video-edit", () => {
  const schema = createWaveSpeed({ apiKey: "test" }).api.v3.meta.museVideo2
    .videoEdit.schema;
  interface Quote {
    case: string;
    inputs: Record<string, unknown>;
    promptRepeat?: { char: string; count: number };
  }
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/meta-muse-video-2-video-edit-2026-12-18.json",
      "utf8"
    )
  ) as {
    request_schema: {
      required: string[];
      additionalProperties: boolean;
      "x-order-properties": string[];
      properties: {
        video: { description: string };
        prompt: { maxLength: number };
        reference_images: { maxItems: number };
        reference_audios: { maxItems: number };
      };
    };
    quotes: Quote[];
    unvalidated: Quote[];
    rejected: Quote[];
  };
  const catalog = evidence.request_schema;
  const input = {
    video:
      "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1-kling-o3-3s.mp4",
    prompt:
      "Make @Video1 look like a watercolor painting; keep the motion the same.",
  };
  // The fixture stores a long probe prompt as a repeated character.
  const body = ({ inputs, promptRepeat }: Quote) =>
    promptRepeat
      ? { ...inputs, prompt: promptRepeat.char.repeat(promptRepeat.count) }
      : inputs;

  it("matches the published fields, order and bounds", () => {
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect([...(z.toJSONSchema(schema).required ?? [])].sort()).toEqual(
      [...catalog.required].sort()
    );
    expect(schema.parse(input)).toEqual(input);
    const json = z.toJSONSchema(schema) as {
      properties: Record<string, { maxLength?: number; maxItems?: number }>;
    };
    expect(json.properties.prompt?.maxLength).toBe(
      catalog.properties.prompt.maxLength
    );
    expect(json.properties.reference_images?.maxItems).toBe(
      catalog.properties.reference_images.maxItems
    );
    expect(json.properties.reference_audios?.maxItems).toBe(
      catalog.properties.reference_audios.maxItems
    );
    // The edit keeps the source's length: WaveSpeed publishes no duration,
    // aspect ratio or resolution for this model.
    for (const key of ["duration", "aspect_ratio", "resolution"]) {
      expect(Object.keys(catalog.properties)).not.toContain(key);
      expect(Object.keys(schema.shape)).not.toContain(key);
    }
    expect(catalog.properties.video.description).toContain("to edit");
    expect(schema.shape.video.description).toContain("to edit");
  });

  it("accepts every quoted request; the quote refused none", () => {
    expect(evidence.quotes).toHaveLength(12);
    for (const quote of evidence.quotes) {
      expect(schema.safeParse(body(quote)).success, quote.case).toBe(true);
    }
    expect(evidence.rejected).toEqual([]);
  });

  it("handles what the quote prices without checking", () => {
    // The quote validates nothing here: it priced a missing video, an empty
    // body, an image or an audio file as the video, a missing, empty or
    // over-long prompt, reference lists over the published limits and fields
    // this model does not take. The published schema requires video and
    // prompt, bounds the prompt from above only, caps the lists and allows no
    // other fields.
    expect(evidence.unvalidated.map(({ case: label }) => label)).toEqual([
      "no video (required)",
      "empty body",
      "image URL as video",
      "audio URL as video (dialog.mp3)",
      "cat clip, no prompt (required)",
      "cat clip, empty prompt",
      "cat clip, prompt 10001 chars (over maxLength 10000)",
      "cat clip, 21 reference images (over maxItems 20)",
      "cat clip, six reference audios (over maxItems 5)",
      "cat clip, unknown field duration 10",
      "cat clip, unknown field aspect_ratio 9:16",
      "jump clip, unknown field resolution 1080p",
    ]);
    const [
      noVideo,
      empty,
      imageAsVideo,
      audioAsVideo,
      noPrompt,
      emptyPrompt,
      longPrompt,
      tooManyImages,
      tooManyAudios,
      duration,
      aspectRatio,
      resolution,
    ] = evidence.unvalidated;
    for (const refused of [
      noVideo,
      empty,
      noPrompt,
      tooManyImages,
      tooManyAudios,
    ]) {
      expect(schema.safeParse(refused?.inputs).success, refused?.case).toBe(
        false
      );
    }
    expect(longPrompt && body(longPrompt).prompt).toHaveLength(10001);
    expect(longPrompt && schema.safeParse(body(longPrompt)).success).toBe(
      false
    );
    // A URL is a URL: the schema cannot tell an image or audio file from a
    // video, and the prompt has no published minimum length.
    for (const accepted of [imageAsVideo, audioAsVideo, emptyPrompt]) {
      expect(schema.safeParse(accepted?.inputs).success, accepted?.case).toBe(
        true
      );
    }
    expect(catalog.additionalProperties).toBe(false);
    expect(schema.parse(duration?.inputs)).not.toHaveProperty("duration");
    expect(schema.parse(aspectRatio?.inputs)).not.toHaveProperty(
      "aspect_ratio"
    );
    expect(schema.parse(resolution?.inputs)).not.toHaveProperty("resolution");
  });
});

describe("wavespeed google/lyria-4/music", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/google-lyria-4-music-2026-12-25.json",
      "utf8"
    )
  ) as {
    request_schema: {
      additionalProperties: boolean;
      required: string[];
      "x-order-properties": string[];
      properties: {
        prompt: { type: string; minLength: number; maxLength: number };
        audio: { type: string; "x-accept": string };
        output_format: { type: string; enum: string[]; default: string };
      };
    };
    quotes: { case: string; audio?: string }[];
    unvalidated: { case: string; status: number; price: number }[];
  };
  const catalog = evidence.request_schema;
  const schema = WaveSpeedGoogleLyria4MusicRequestSchema;
  const PAYLOAD = { prompt: "Calm solo piano instrumental, no vocals" };
  const audio = evidence.quotes.find((quote) => quote.audio)?.audio;

  it("declares api.v3.google.lyria4.music matching the published schema", async () => {
    const { requests, fetch } = capture(() => jsonResponse(COMPLETED));
    const wavespeed = createWaveSpeed({ apiKey: "ws-key", fetch });

    expect(Object.keys(wavespeed.api.v3.google)).toEqual(
      expect.arrayContaining(["lyria3Pro", "lyria3p5", "lyria4"])
    );
    expect(Object.keys(wavespeed.api.v3.google.lyria4)).toEqual(["music"]);
    const music = wavespeed.api.v3.google.lyria4.music;
    expect(music.schema).toBe(schema);
    expect(catalog.additionalProperties).toBe(false);
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect(catalog.required).toEqual(["prompt"]);
    expect(
      Object.entries(schema.shape)
        .filter(([, field]) => !field.safeParse(undefined).success)
        .map(([key]) => key)
    ).toEqual(catalog.required);
    expect(catalog.properties.prompt).toMatchObject({
      type: "string",
      minLength: 1,
      maxLength: 20000,
    });
    expect(z.toJSONSchema(schema.shape.prompt)).toMatchObject({
      minLength: catalog.properties.prompt.minLength,
      maxLength: catalog.properties.prompt.maxLength,
    });
    expect(catalog.properties.audio).toMatchObject({
      type: "string",
      "x-accept": "audio/*",
    });
    expect(z.toJSONSchema(schema.shape.output_format)).toMatchObject({
      enum: catalog.properties.output_format.enum,
    });
    expect(catalog.properties.output_format.default).toBe("mp3");

    await music(PAYLOAD);
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe(
      "https://api.wavespeed.ai/api/v3/google/lyria-4/music"
    );
    expect(requests[0].init.method).toBe("POST");
    expect(JSON.parse(String(requests[0].init.body))).toEqual(PAYLOAD);
  });

  it("refuses the bodies the free quote accepted, where it can", () => {
    expect(evidence.unvalidated.map((item) => item.case)).toEqual([
      "off-enum output_format ogg",
      "20001-character prompt (over maxLength 20000)",
      "empty prompt",
      "empty body",
      "numeric prompt",
      "audio only",
      "unreachable audio URL",
      "unknown field image",
      "unknown field duration",
    ]);
    expect(audio).toMatch(/^https:\/\//);
    for (const [label, payload] of [
      ["ogg output", { ...PAYLOAD, output_format: "ogg" }],
      ["20001-character prompt", { prompt: "a".repeat(20001) }],
      ["empty prompt", { prompt: "" }],
      ["empty body", {}],
      ["numeric prompt", { prompt: 42 }],
      ["audio only", { audio }],
      ["numeric audio", { ...PAYLOAD, audio: 42 }],
    ] as const) {
      expect(schema.safeParse(payload).success, label).toBe(false);
    }
    // Lyria 4 on WaveSpeed takes no image or duration: parsing strips them.
    expect(
      schema.parse({
        ...PAYLOAD,
        image: "https://example.invalid/none.jpg",
        duration: 300,
      })
    ).toEqual(PAYLOAD);
  });

  it("accepts a reference clip, both formats and 1 to 20,000 characters", () => {
    for (const output_format of catalog.properties.output_format.enum) {
      const payload = { ...PAYLOAD, audio, output_format };
      expect(schema.parse(payload), output_format).toEqual(payload);
    }
    expect(schema.safeParse({ prompt: "a" }).success).toBe(true);
    expect(schema.safeParse({ prompt: "a".repeat(20000) }).success).toBe(true);
  });
});
