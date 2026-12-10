import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { createWaveSpeed, WaveSpeedError } from "@apicity/wavespeed";
import {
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
  WaveSpeedBytedanceSeedreamV5p5RequestSchema,
  WaveSpeedBytedanceSeedreamV5p5EditRequestSchema,
  WaveSpeedBytedanceSeedreamV5p5LayerDecompositionRequestSchema,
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
  WaveSpeedHeygenVideo1p0ReferenceToVideoRequestSchema,
  WaveSpeedHeygenVideo1p0TextToVideoRequestSchema,
  WaveSpeedKwaivgiKlingImageV4p0EditRequestSchema,
  WaveSpeedKwaivgiKlingImageV4p0ImageSetRequestSchema,
  WaveSpeedKwaivgiKlingImageV4p0LongImageRequestSchema,
  WaveSpeedKwaivgiKlingImageV4p0TextToImageRequestSchema,
  WaveSpeedKwaivgiKlingVideoO3ProVideoEditRequestSchema,
  WaveSpeedMicrosoftMaiImage2p7EditRequestSchema,
  WaveSpeedMicrosoftMaiImage2p7FlashEditRequestSchema,
  WaveSpeedMicrosoftMaiImage2p7FlashTextToImageRequestSchema,
  WaveSpeedMicrosoftMaiImage2p7TextToImageRequestSchema,
  WaveSpeedMinimaxH3ImageToVideoRequestSchema,
  WaveSpeedMinimaxH3ReferenceToVideoRequestSchema,
  WaveSpeedMinimaxH3TextToVideoRequestSchema,
  WaveSpeedOpenaiGptImage2p5FlareEditRequestSchema,
  WaveSpeedOpenaiGptImage2p5FlareTextToImageRequestSchema,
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
  it("exposes the prediction result read as a function", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(Object.keys(wavespeed)).toEqual(["api"]);
    expect(Object.keys(wavespeed.api)).toEqual(["v3"]);
    expect(Object.keys(wavespeed.api.v3)).toEqual([
      "predictions",
      "alibaba",
      "heygen",
      "minimax",
      "bytedance",
      "blackForestLabs",
      "google",
      "xAi",
      "wavespeedAi",
      "runwayml",
      "kwaivgi",
      "openai",
      "prunaAi",
      "sandAi",
      "skyworkAi",
      "microsoft",
    ]);
    expect(Object.keys(wavespeed.api.v3.predictions)).toEqual(["result"]);
    expect(typeof wavespeed.api.v3.predictions.result).toBe("function");
  });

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

  it("strips trailing slashes from baseURL and encodes the id", async () => {
    const { requests, fetch } = capture(() => jsonResponse(COMPLETED));
    const wavespeed = createWaveSpeed({
      apiKey: "ws-key",
      baseURL: "https://wavespeed.test//",
      fetch,
    });

    await wavespeed.api.v3.predictions.result("a/b c");

    expect(requests[0].url).toBe(
      "https://wavespeed.test/api/v3/predictions/a%2Fb%20c/result"
    );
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

  it("rejects an error envelope with its status, code and message", async () => {
    const body = { code: 404, message: "Prediction not found." };
    const { fetch } = capture(() => jsonResponse(body, 404));

    const error = await createWaveSpeed({ apiKey: "ws-key", fetch })
      .api.v3.predictions.result("abc")
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(WaveSpeedError);
    expect(error).toMatchObject({
      name: "WaveSpeedError",
      message: "WaveSpeed API error 404: Prediction not found.",
      status: 404,
      code: 404,
      body,
    });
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

describe("wavespeed alibaba/wan-3.0/text-to-video", () => {
  // The payload tests/integration/wavespeed-alibaba-wan-3-0-text-to-video.test.ts
  // recorded.
  const RECORDED = {
    prompt: "A red paper boat drifts across a calm pond at sunrise.",
    resolution: "480p",
    duration: 2,
    generate_audio: false,
  };

  it("posts the request as JSON to the model's URL", async () => {
    const created = {
      code: 200,
      message: "success",
      data: { id: "abc", model: "alibaba/wan-3.0/text-to-video" },
    };
    const { requests, fetch } = capture(() => jsonResponse(created));
    const wavespeed = createWaveSpeed({ apiKey: "ws-key", fetch });

    await expect(
      wavespeed.api.v3.alibaba.wan3p0.textToVideo({
        prompt: RECORDED.prompt,
        resolution: "480p",
        duration: 2,
        generate_audio: false,
      })
    ).resolves.toEqual(created);

    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe(
      "https://api.wavespeed.ai/api/v3/alibaba/wan-3.0/text-to-video"
    );
    expect(requests[0].init.method).toBe("POST");
    expect(requests[0].init.headers).toEqual({
      Authorization: "Bearer ws-key",
      "Content-Type": "application/json",
    });
    expect(JSON.parse(String(requests[0].init.body))).toEqual(RECORDED);
  });

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(wavespeed.api.v3.alibaba.wan3p0.textToVideo.schema).toBe(
      WaveSpeedAlibabaWan3p0TextToVideoRequestSchema
    );
    expect(
      WaveSpeedAlibabaWan3p0TextToVideoRequestSchema.safeParse(RECORDED).success
    ).toBe(true);
  });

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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(wavespeed.api.v3.heygen.video1p0.textToVideo.schema).toBe(
      WaveSpeedHeygenVideo1p0TextToVideoRequestSchema
    );
    expect(
      WaveSpeedHeygenVideo1p0TextToVideoRequestSchema.safeParse(RECORDED)
        .success
    ).toBe(true);
  });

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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(wavespeed.api.v3.minimax.h3.textToVideo.schema).toBe(
      WaveSpeedMinimaxH3TextToVideoRequestSchema
    );
    expect(
      WaveSpeedMinimaxH3TextToVideoRequestSchema.safeParse(RECORDED).success
    ).toBe(true);
  });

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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(wavespeed.api.v3.bytedance.seedance2p5.textToVideo.schema).toBe(
      WaveSpeedBytedanceSeedance2p5TextToVideoRequestSchema
    );
    expect(
      WaveSpeedBytedanceSeedance2p5TextToVideoRequestSchema.safeParse(RECORDED)
        .success
    ).toBe(true);
  });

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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(wavespeed.api.v3.blackForestLabs.flux3.textToVideo.schema).toBe(
      WaveSpeedBlackForestLabsFlux3TextToVideoRequestSchema
    );
    expect(
      WaveSpeedBlackForestLabsFlux3TextToVideoRequestSchema.safeParse(RECORDED)
        .success
    ).toBe(true);
  });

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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(Object.keys(wavespeed.api.v3.bytedance)).toEqual([
      "seedance2p5",
      "seedance2p5Flash",
      "seedance2p0",
      "seedreamV5p5",
    ]);
    expect(wavespeed.api.v3.bytedance.seedance2p0.textToVideo.schema).toBe(
      WaveSpeedBytedanceSeedance2p0TextToVideoRequestSchema
    );
    expect(
      WaveSpeedBytedanceSeedance2p0TextToVideoRequestSchema.safeParse(RECORDED)
        .success
    ).toBe(true);
  });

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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(wavespeed.api.v3.google.geminiOmni1p1Flash.textToVideo.schema).toBe(
      WaveSpeedGoogleGeminiOmni1p1FlashTextToVideoRequestSchema
    );
    expect(
      WaveSpeedGoogleGeminiOmni1p1FlashTextToVideoRequestSchema.safeParse(
        RECORDED
      ).success
    ).toBe(true);
  });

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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(wavespeed.api.v3.google.geminiOmni1p2Flash.textToVideo.schema).toBe(
      WaveSpeedGoogleGeminiOmni1p2FlashTextToVideoRequestSchema
    );
    expect(
      WaveSpeedGoogleGeminiOmni1p2FlashTextToVideoRequestSchema.safeParse(
        RECORDED
      ).success
    ).toBe(true);
  });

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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(Object.keys(wavespeed.api.v3.minimax.h3)).toContain("imageToVideo");
    expect(wavespeed.api.v3.minimax.h3.imageToVideo.schema).toBe(
      WaveSpeedMinimaxH3ImageToVideoRequestSchema
    );
    expect(
      WaveSpeedMinimaxH3ImageToVideoRequestSchema.safeParse(RECORDED).success
    ).toBe(true);
  });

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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(Object.keys(wavespeed.api.v3.bytedance.seedance2p5)).toContain(
      "imageToVideo"
    );
    expect(wavespeed.api.v3.bytedance.seedance2p5.imageToVideo.schema).toBe(
      WaveSpeedBytedanceSeedance2p5ImageToVideoRequestSchema
    );
    expect(
      WaveSpeedBytedanceSeedance2p5ImageToVideoRequestSchema.safeParse(RECORDED)
        .success
    ).toBe(true);
  });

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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(Object.keys(wavespeed.api.v3.google.geminiOmni1p1Flash)).toContain(
      "imageToVideo"
    );
    expect(wavespeed.api.v3.google.geminiOmni1p1Flash.imageToVideo.schema).toBe(
      WaveSpeedGoogleGeminiOmni1p1FlashImageToVideoRequestSchema
    );
    expect(
      WaveSpeedGoogleGeminiOmni1p1FlashImageToVideoRequestSchema.safeParse(
        RECORDED
      ).success
    ).toBe(true);
  });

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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(Object.keys(wavespeed.api.v3.alibaba.wan3p0)).toContain(
      "imageToVideo"
    );
    expect(wavespeed.api.v3.alibaba.wan3p0.imageToVideo.schema).toBe(
      WaveSpeedAlibabaWan3p0ImageToVideoRequestSchema
    );
    expect(
      WaveSpeedAlibabaWan3p0ImageToVideoRequestSchema.safeParse(RECORDED)
        .success
    ).toBe(true);
  });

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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(Object.keys(wavespeed.api.v3.bytedance.seedance2p0)).toEqual([
      "textToVideo",
      "imageToVideo",
      "videoEdit",
      "referenceToVideo",
    ]);
    expect(wavespeed.api.v3.bytedance.seedance2p0.imageToVideo.schema).toBe(
      WaveSpeedBytedanceSeedance2p0ImageToVideoRequestSchema
    );
    expect(
      WaveSpeedBytedanceSeedance2p0ImageToVideoRequestSchema.safeParse(RECORDED)
        .success
    ).toBe(true);
  });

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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(Object.keys(wavespeed.api.v3.blackForestLabs.flux3)).toEqual([
      "textToVideo",
      "imageToVideo",
    ]);
    expect(wavespeed.api.v3.blackForestLabs.flux3.imageToVideo.schema).toBe(
      WaveSpeedBlackForestLabsFlux3ImageToVideoRequestSchema
    );
    expect(
      WaveSpeedBlackForestLabsFlux3ImageToVideoRequestSchema.safeParse(RECORDED)
        .success
    ).toBe(true);
  });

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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(wavespeed.api.v3.xAi.grokImagineVideoV1p5.imageToVideo.schema).toBe(
      WaveSpeedXAiGrokImagineVideoV1p5ImageToVideoRequestSchema
    );
    expect(
      WaveSpeedXAiGrokImagineVideoV1p5ImageToVideoRequestSchema.safeParse(
        RECORDED
      ).success
    ).toBe(true);
  });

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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(Object.keys(wavespeed.api.v3.alibaba)).toEqual([
      "wan3p0",
      "wan3p0Prime",
      "happyhorse1p1",
      "happyhorse1p0",
      "wan2p7",
    ]);
    expect(wavespeed.api.v3.alibaba.happyhorse1p1.imageToVideo.schema).toBe(
      WaveSpeedAlibabaHappyhorse1p1ImageToVideoRequestSchema
    );
    expect(
      WaveSpeedAlibabaHappyhorse1p1ImageToVideoRequestSchema.safeParse(RECORDED)
        .success
    ).toBe(true);
  });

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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(Object.keys(wavespeed.api.v3.alibaba.wan3p0)).toContain("videoEdit");
    expect(wavespeed.api.v3.alibaba.wan3p0.videoEdit.schema).toBe(
      WaveSpeedAlibabaWan3p0VideoEditRequestSchema
    );
    expect(
      WaveSpeedAlibabaWan3p0VideoEditRequestSchema.safeParse(RECORDED).success
    ).toBe(true);
  });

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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(Object.keys(wavespeed.api.v3.alibaba.wan3p0)).toEqual([
      "textToVideo",
      "imageToVideo",
      "imageToVideoSpicy",
      "videoEdit",
      "referenceToVideo",
    ]);
    expect(wavespeed.api.v3.alibaba.wan3p0.referenceToVideo.schema).toBe(
      WaveSpeedAlibabaWan3p0ReferenceToVideoRequestSchema
    );
    expect(
      WaveSpeedAlibabaWan3p0ReferenceToVideoRequestSchema.safeParse(RECORDED)
        .success
    ).toBe(true);
  });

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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(Object.keys(wavespeed.api.v3.bytedance.seedance2p5)).toContain(
      "videoEdit"
    );
    expect(wavespeed.api.v3.bytedance.seedance2p5.videoEdit.schema).toBe(
      WaveSpeedBytedanceSeedance2p5VideoEditRequestSchema
    );
    expect(
      WaveSpeedBytedanceSeedance2p5VideoEditRequestSchema.safeParse(RECORDED)
        .success
    ).toBe(true);
  });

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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(Object.keys(wavespeed.api.v3.heygen.video1p0)).toEqual([
      "textToVideo",
      "imageToVideo",
      "referenceToVideo",
    ]);
    expect(wavespeed.api.v3.heygen.video1p0.referenceToVideo.schema).toBe(
      WaveSpeedHeygenVideo1p0ReferenceToVideoRequestSchema
    );
    expect(
      WaveSpeedHeygenVideo1p0ReferenceToVideoRequestSchema.safeParse(RECORDED)
        .success
    ).toBe(true);
  });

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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(Object.keys(wavespeed.api.v3.google.geminiOmni1p1Flash)).toEqual([
      "textToVideo",
      "imageToVideo",
      "videoEdit",
      "referenceToVideo",
    ]);
    expect(wavespeed.api.v3.google.geminiOmni1p1Flash.videoEdit.schema).toBe(
      WaveSpeedGoogleGeminiOmni1p1FlashVideoEditRequestSchema
    );
    expect(
      WaveSpeedGoogleGeminiOmni1p1FlashVideoEditRequestSchema.safeParse(
        RECORDED
      ).success
    ).toBe(true);
  });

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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(wavespeed.api.v3.google.geminiOmni1p2Flash.videoEdit).toBeTypeOf(
      "function"
    );
    expect(wavespeed.api.v3.google.geminiOmni1p2Flash.videoEdit.schema).toBe(
      WaveSpeedGoogleGeminiOmni1p2FlashVideoEditRequestSchema
    );
    expect(
      WaveSpeedGoogleGeminiOmni1p2FlashVideoEditRequestSchema.safeParse(
        RECORDED
      ).success
    ).toBe(true);
  });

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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(Object.keys(wavespeed.api.v3.minimax.h3)).toEqual([
      "textToVideo",
      "imageToVideo",
      "referenceToVideo",
    ]);
    expect(wavespeed.api.v3.minimax.h3.referenceToVideo.schema).toBe(
      WaveSpeedMinimaxH3ReferenceToVideoRequestSchema
    );
    expect(
      WaveSpeedMinimaxH3ReferenceToVideoRequestSchema.safeParse(RECORDED)
        .success
    ).toBe(true);
  });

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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(Object.keys(wavespeed.api.v3.wavespeedAi)).toEqual(["minimaxH3"]);
    expect(Object.keys(wavespeed.api.v3.wavespeedAi.minimaxH3)).toEqual([
      "videoEdit",
    ]);
    expect(wavespeed.api.v3.wavespeedAi.minimaxH3.videoEdit.schema).toBe(
      WaveSpeedWavespeedAiMinimaxH3VideoEditRequestSchema
    );
    expect(
      WaveSpeedWavespeedAiMinimaxH3VideoEditRequestSchema.safeParse(RECORDED)
        .success
    ).toBe(true);
  });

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
    expect(shape.enable_prompt_expansion.description).toContain(
      "WaveSpeed default: true."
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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(Object.keys(wavespeed.api.v3.bytedance.seedance2p5)).toEqual([
      "textToVideo",
      "imageToVideo",
      "videoEdit",
      "referenceToVideo",
    ]);
    expect(wavespeed.api.v3.bytedance.seedance2p5.referenceToVideo.schema).toBe(
      WaveSpeedBytedanceSeedance2p5ReferenceToVideoRequestSchema
    );
    expect(
      WaveSpeedBytedanceSeedance2p5ReferenceToVideoRequestSchema.safeParse(
        RECORDED
      ).success
    ).toBe(true);
  });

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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(Object.keys(wavespeed.api.v3.alibaba.happyhorse1p0)).toEqual([
      "videoEdit",
    ]);
    expect(wavespeed.api.v3.alibaba.happyhorse1p0.videoEdit.schema).toBe(
      WaveSpeedAlibabaHappyhorse1p0VideoEditRequestSchema
    );
    expect(
      WaveSpeedAlibabaHappyhorse1p0VideoEditRequestSchema.safeParse(RECORDED)
        .success
    ).toBe(true);
  });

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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(wavespeed.api.v3.bytedance.seedance2p0.videoEdit.schema).toBe(
      WaveSpeedBytedanceSeedance2p0VideoEditRequestSchema
    );
    expect(
      WaveSpeedBytedanceSeedance2p0VideoEditRequestSchema.safeParse(RECORDED)
        .success
    ).toBe(true);
  });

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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(wavespeed.api.v3.bytedance.seedance2p0.referenceToVideo.schema).toBe(
      WaveSpeedBytedanceSeedance2p0ReferenceToVideoRequestSchema
    );
    expect(
      WaveSpeedBytedanceSeedance2p0ReferenceToVideoRequestSchema.safeParse(
        RECORDED
      ).success
    ).toBe(true);
  });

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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(Object.keys(wavespeed.api.v3.alibaba.wan2p7)).toEqual(["videoEdit"]);
    expect(wavespeed.api.v3.alibaba.wan2p7.videoEdit.schema).toBe(
      WaveSpeedAlibabaWan2p7VideoEditRequestSchema
    );
    expect(
      WaveSpeedAlibabaWan2p7VideoEditRequestSchema.safeParse(RECORDED).success
    ).toBe(true);
  });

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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(
      wavespeed.api.v3.google.geminiOmni1p1Flash.referenceToVideo.schema
    ).toBe(WaveSpeedGoogleGeminiOmni1p1FlashReferenceToVideoRequestSchema);
    expect(
      WaveSpeedGoogleGeminiOmni1p1FlashReferenceToVideoRequestSchema.safeParse(
        RECORDED
      ).success
    ).toBe(true);
  });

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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(Object.keys(wavespeed.api.v3.google.geminiOmni1p2Flash)).toEqual([
      "textToVideo",
      "videoEdit",
      "referenceToVideo",
    ]);
    expect(
      wavespeed.api.v3.google.geminiOmni1p2Flash.referenceToVideo.schema
    ).toBe(WaveSpeedGoogleGeminiOmni1p2FlashReferenceToVideoRequestSchema);
    expect(
      WaveSpeedGoogleGeminiOmni1p2FlashReferenceToVideoRequestSchema.safeParse(
        RECORDED
      ).success
    ).toBe(true);
  });

  it("posts the payload to the model's submit URL", async () => {
    const { requests, fetch } = capture(() =>
      jsonResponse({
        code: 200,
        message: "success",
        data: {
          id: "p1",
          model: "google/gemini-omni-1.2-flash/reference-to-video",
          status: "created",
        },
      })
    );
    const wavespeed = createWaveSpeed({ apiKey: "ws-key", fetch });

    await wavespeed.api.v3.google.geminiOmni1p2Flash.referenceToVideo({
      prompt: RECORDED.prompt,
      images: RECORDED.images,
      resolution: "360p",
      duration: 3,
    });

    expect(requests).toHaveLength(1);
    expect(requests[0].init.method).toBe("POST");
    expect(requests[0].url).toBe(
      "https://api.wavespeed.ai/api/v3/google/gemini-omni-1.2-flash/reference-to-video"
    );
    expect(JSON.parse(String(requests[0].init.body))).toEqual(RECORDED);
  });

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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(Object.keys(wavespeed.api.v3.runwayml)).toEqual(["aleph2"]);
    expect(wavespeed.api.v3.runwayml.aleph2.schema).toBe(
      WaveSpeedRunwaymlAleph2RequestSchema
    );
    expect(
      WaveSpeedRunwaymlAleph2RequestSchema.safeParse(RECORDED).success
    ).toBe(true);
  });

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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(Object.keys(wavespeed.api.v3.xAi.grokImagineVideoV1p5)).toEqual([
      "imageToVideo",
      "referenceToVideo",
    ]);
    expect(
      wavespeed.api.v3.xAi.grokImagineVideoV1p5.referenceToVideo.schema
    ).toBe(WaveSpeedXAiGrokImagineVideoV1p5ReferenceToVideoRequestSchema);
    expect(
      WaveSpeedXAiGrokImagineVideoV1p5ReferenceToVideoRequestSchema.safeParse(
        RECORDED
      ).success
    ).toBe(true);
  });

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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(Object.keys(wavespeed.api.v3.kwaivgi)).toEqual([
      "klingV4p0",
      "klingV4p0Flash",
      "klingVideoO3Pro",
      "klingImageV4p0",
    ]);
    expect(Object.keys(wavespeed.api.v3.kwaivgi.klingVideoO3Pro)).toEqual([
      "videoEdit",
    ]);
    expect(wavespeed.api.v3.kwaivgi.klingVideoO3Pro.videoEdit.schema).toBe(
      WaveSpeedKwaivgiKlingVideoO3ProVideoEditRequestSchema
    );
    expect(
      WaveSpeedKwaivgiKlingVideoO3ProVideoEditRequestSchema.safeParse(RECORDED)
        .success
    ).toBe(true);
  });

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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(Object.keys(wavespeed.api.v3.alibaba.happyhorse1p1)).toEqual([
      "imageToVideo",
      "referenceToVideo",
    ]);
    expect(wavespeed.api.v3.alibaba.happyhorse1p1.referenceToVideo.schema).toBe(
      WaveSpeedAlibabaHappyhorse1p1ReferenceToVideoRequestSchema
    );
    expect(
      WaveSpeedAlibabaHappyhorse1p1ReferenceToVideoRequestSchema.safeParse(
        RECORDED
      ).success
    ).toBe(true);
  });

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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(Object.keys(wavespeed.api.v3.openai)).toEqual([
      "gptImage2p6Flare",
      "gptImage2p6Sunburst",
      "gptImage2p5Sunburst",
      "gptImage2p5Flare",
      "gptImage2",
    ]);
    expect(Object.keys(wavespeed.api.v3.openai.gptImage2p6Sunburst)).toEqual([
      "textToImage",
      "edit",
    ]);
    expect(wavespeed.api.v3.openai.gptImage2p6Sunburst.textToImage.schema).toBe(
      WaveSpeedOpenaiGptImage2p6SunburstTextToImageRequestSchema
    );
    expect(
      WaveSpeedOpenaiGptImage2p6SunburstTextToImageRequestSchema.safeParse(
        RECORDED
      ).success
    ).toBe(true);
  });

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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(wavespeed.api.v3.openai.gptImage2p6Sunburst.edit.schema).toBe(
      WaveSpeedOpenaiGptImage2p6SunburstEditRequestSchema
    );
    expect(
      WaveSpeedOpenaiGptImage2p6SunburstEditRequestSchema.safeParse(RECORDED)
        .success
    ).toBe(true);
  });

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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(Object.keys(wavespeed.api.v3.openai.gptImage2p6Flare)).toEqual([
      "textToImage",
      "edit",
    ]);
    expect(wavespeed.api.v3.openai.gptImage2p6Flare.textToImage.schema).toBe(
      WaveSpeedOpenaiGptImage2p6FlareTextToImageRequestSchema
    );
    expect(
      WaveSpeedOpenaiGptImage2p6FlareTextToImageRequestSchema.safeParse(
        RECORDED
      ).success
    ).toBe(true);
  });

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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(wavespeed.api.v3.openai.gptImage2p6Flare.edit.schema).toBe(
      WaveSpeedOpenaiGptImage2p6FlareEditRequestSchema
    );
    expect(
      WaveSpeedOpenaiGptImage2p6FlareEditRequestSchema.safeParse(RECORDED)
        .success
    ).toBe(true);
  });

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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(Object.keys(wavespeed.api.v3.google.nanoBanana2p1)).toEqual([
      "textToImage",
      "edit",
    ]);
    expect(wavespeed.api.v3.google.nanoBanana2p1.textToImage.schema).toBe(
      WaveSpeedGoogleNanoBanana2p1TextToImageRequestSchema
    );
    expect(
      WaveSpeedGoogleNanoBanana2p1TextToImageRequestSchema.safeParse(RECORDED)
        .success
    ).toBe(true);
  });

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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(wavespeed.api.v3.google.nanoBanana2p1.edit.schema).toBe(
      WaveSpeedGoogleNanoBanana2p1EditRequestSchema
    );
    expect(
      WaveSpeedGoogleNanoBanana2p1EditRequestSchema.safeParse(RECORDED).success
    ).toBe(true);
  });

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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(Object.keys(wavespeed.api.v3.openai.gptImage2p5Sunburst)).toEqual([
      "textToImage",
      "edit",
    ]);
    expect(wavespeed.api.v3.openai.gptImage2p5Sunburst.textToImage.schema).toBe(
      WaveSpeedOpenaiGptImage2p5SunburstTextToImageRequestSchema
    );
    expect(
      WaveSpeedOpenaiGptImage2p5SunburstTextToImageRequestSchema.safeParse(
        RECORDED
      ).success
    ).toBe(true);
  });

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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(wavespeed.api.v3.openai.gptImage2p5Sunburst.edit.schema).toBe(
      WaveSpeedOpenaiGptImage2p5SunburstEditRequestSchema
    );
    expect(
      WaveSpeedOpenaiGptImage2p5SunburstEditRequestSchema.safeParse(RECORDED)
        .success
    ).toBe(true);
  });

  it("posts the payload to the model's submit URL", async () => {
    const { requests, fetch } = capture(() =>
      jsonResponse({
        code: 200,
        message: "success",
        data: {
          id: "p1",
          model: "openai/gpt-image-2.5-sunburst/edit",
          status: "created",
        },
      })
    );
    const wavespeed = createWaveSpeed({ apiKey: "ws-key", fetch });

    await wavespeed.api.v3.openai.gptImage2p5Sunburst.edit({
      ...RECORDED,
      quality: "low",
      resolution: "1k",
    });

    expect(requests).toHaveLength(1);
    expect(requests[0].init.method).toBe("POST");
    expect(requests[0].url).toBe(
      "https://api.wavespeed.ai/api/v3/openai/gpt-image-2.5-sunburst/edit"
    );
    expect(JSON.parse(String(requests[0].init.body))).toEqual(RECORDED);
  });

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

describe("wavespeed openai/gpt-image-2.5-flare/text-to-image", () => {
  // The payload
  // tests/integration/wavespeed-openai-gpt-image-2-5-flare-text-to-image.test.ts
  // recorded.
  const RECORDED = {
    prompt: "A red paper boat drifts across a calm pond at sunrise.",
    quality: "low",
    resolution: "1k",
  };

  it("attaches the Sunburst schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(Object.keys(wavespeed.api.v3.openai.gptImage2p5Flare)).toEqual([
      "textToImage",
      "edit",
    ]);
    expect(wavespeed.api.v3.openai.gptImage2p5Flare.textToImage.schema).toBe(
      WaveSpeedOpenaiGptImage2p5FlareTextToImageRequestSchema
    );
    expect(WaveSpeedOpenaiGptImage2p5FlareTextToImageRequestSchema).toBe(
      WaveSpeedOpenaiGptImage2p5SunburstTextToImageRequestSchema
    );
    expect(
      WaveSpeedOpenaiGptImage2p5FlareTextToImageRequestSchema.safeParse(
        RECORDED
      ).success
    ).toBe(true);
  });
});

describe("wavespeed openai/gpt-image-2.5-flare/edit", () => {
  // The payload
  // tests/integration/wavespeed-openai-gpt-image-2-5-flare-edit.test.ts
  // records: the cheapest edit, low quality at 1k with one input image.
  const RECORDED = {
    prompt: "Give the cat a small red knitted scarf.",
    images: [
      "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg",
    ],
    quality: "low",
    resolution: "1k",
  };

  it("attaches the Sunburst edit schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(wavespeed.api.v3.openai.gptImage2p5Flare.edit.schema).toBe(
      WaveSpeedOpenaiGptImage2p5FlareEditRequestSchema
    );
    expect(WaveSpeedOpenaiGptImage2p5FlareEditRequestSchema).toBe(
      WaveSpeedOpenaiGptImage2p5SunburstEditRequestSchema
    );
    expect(
      WaveSpeedOpenaiGptImage2p5FlareEditRequestSchema.safeParse(RECORDED)
        .success
    ).toBe(true);
  });

  it("posts the payload to the model's submit URL", async () => {
    const { requests, fetch } = capture(() =>
      jsonResponse({
        code: 200,
        message: "success",
        data: {
          id: "p1",
          model: "openai/gpt-image-2.5-flare/edit",
          status: "created",
        },
      })
    );
    const wavespeed = createWaveSpeed({ apiKey: "ws-key", fetch });

    await wavespeed.api.v3.openai.gptImage2p5Flare.edit({
      ...RECORDED,
      quality: "low",
      resolution: "1k",
    });

    expect(requests).toHaveLength(1);
    expect(requests[0].init.method).toBe("POST");
    expect(requests[0].url).toBe(
      "https://api.wavespeed.ai/api/v3/openai/gpt-image-2.5-flare/edit"
    );
    expect(JSON.parse(String(requests[0].init.body))).toEqual(RECORDED);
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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(Object.keys(wavespeed.api.v3.prunaAi)).toEqual(["pVideo2Pro"]);
    expect(Object.keys(wavespeed.api.v3.prunaAi.pVideo2Pro)).toEqual([
      "imageToVideo",
    ]);
    expect(wavespeed.api.v3.prunaAi.pVideo2Pro.imageToVideo.schema).toBe(
      WaveSpeedPrunaAiPVideo2ProImageToVideoRequestSchema
    );
    expect(
      WaveSpeedPrunaAiPVideo2ProImageToVideoRequestSchema.safeParse(RECORDED)
        .success
    ).toBe(true);
  });

  it("posts the payload to the model's submit URL", async () => {
    const { requests, fetch } = capture(() =>
      jsonResponse({
        code: 200,
        message: "success",
        data: {
          id: "p1",
          model: "pruna-ai/p-video-2-pro/image-to-video",
          status: "created",
        },
      })
    );
    const wavespeed = createWaveSpeed({ apiKey: "ws-key", fetch });

    await wavespeed.api.v3.prunaAi.pVideo2Pro.imageToVideo({
      prompt: RECORDED.prompt,
      image: RECORDED.image,
      duration: 5,
      resolution: "480p",
      mode: "cost",
    });

    expect(requests).toHaveLength(1);
    expect(requests[0].init.method).toBe("POST");
    expect(requests[0].url).toBe(
      "https://api.wavespeed.ai/api/v3/pruna-ai/p-video-2-pro/image-to-video"
    );
    expect(JSON.parse(String(requests[0].init.body))).toEqual(RECORDED);
  });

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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(Object.keys(wavespeed.api.v3.openai.gptImage2)).toEqual([
      "textToImage",
      "edit",
    ]);
    expect(wavespeed.api.v3.openai.gptImage2.textToImage.schema).toBe(
      WaveSpeedOpenaiGptImage2TextToImageRequestSchema
    );
    expect(
      WaveSpeedOpenaiGptImage2TextToImageRequestSchema.safeParse(RECORDED)
        .success
    ).toBe(true);
  });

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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(Object.keys(wavespeed.api.v3.xAi)).toEqual([
      "grokImagineVideoV1p5",
      "grokImagineImageV2p0",
    ]);
    expect(Object.keys(wavespeed.api.v3.xAi.grokImagineImageV2p0)).toEqual([
      "textToImage",
    ]);
    expect(wavespeed.api.v3.xAi.grokImagineImageV2p0.textToImage.schema).toBe(
      WaveSpeedXAiGrokImagineImageV2p0TextToImageRequestSchema
    );
    expect(
      WaveSpeedXAiGrokImagineImageV2p0TextToImageRequestSchema.safeParse(
        RECORDED
      ).success
    ).toBe(true);
  });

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

describe("wavespeed bytedance/seedream-v5.5", () => {
  const schema = WaveSpeedBytedanceSeedreamV5p5RequestSchema;
  it("exposes the callable generator and the image edit with their respective schemas", () => {
    const model = createWaveSpeed({ apiKey: "test-key" }).api.v3.bytedance
      .seedreamV5p5;
    expect(typeof model).toBe("function");
    expect(model.schema).toBe(schema);
    expect(model).toHaveProperty(
      "example.source",
      "wavespeed/bytedance-seedream-v5-5"
    );
    expect(model.edit).toHaveProperty(
      "example.source",
      "wavespeed/bytedance-seedream-v5-5-edit"
    );
    expect(model.edit.schema).toBe(
      WaveSpeedBytedanceSeedreamV5p5EditRequestSchema
    );
    expect(Object.keys(schema.shape).sort()).toEqual([
      "aspect_ratio",
      "background",
      "output_format",
      "prompt",
      "resolution",
    ]);
    expect(schema.parse({ prompt: "Draw a lighthouse." })).toEqual({
      prompt: "Draw a lighthouse.",
    });
    for (const resolution of ["1k", "1.5k", "2k", "3k"]) {
      const request = {
        prompt: "Draw a lighthouse.",
        resolution,
        aspect_ratio: "21:9",
        background: "transparent",
        output_format: "jpeg",
      };
      expect(schema.parse(request)).toEqual(request);
    }
    for (const change of [
      { prompt: undefined },
      { resolution: "4k" },
      { aspect_ratio: "auto" },
      { background: "white" },
      { output_format: "webp" },
    ]) {
      expect(
        schema.safeParse({ prompt: "Draw a lighthouse.", ...change }).success
      ).toBe(false);
    }
  });
});

describe("wavespeed bytedance/seedream-v5.5/layer-decomposition", () => {
  const schema = WaveSpeedBytedanceSeedreamV5p5LayerDecompositionRequestSchema;
  const image = "https://example.com/cat.jpg";
  it("accepts one image with optional layer instructions and output settings", () => {
    const model = createWaveSpeed({ apiKey: "test-key" }).api.v3.bytedance
      .seedreamV5p5;
    expect(model.layerDecomposition.schema).toBe(schema);
    expect(schema.parse({ image })).toEqual({ image });
    for (const resolution of ["1k", "1.5k", "2k"]) {
      const request = {
        image,
        resolution,
        prompt: "Isolate the cat.",
        max_images: 100,
        output_format: "jpeg",
      };
      expect(schema.parse(request)).toEqual(request);
    }
  });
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
  const aspectRatios = [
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
  ] as const;

  it("owns flux3p1Image under api.v3.blackForestLabs and accepts all documented options", () => {
    const wavespeed = createWaveSpeed({ apiKey: "test-key" });
    const leaf = wavespeed.api.v3.blackForestLabs.flux3p1Image.textToImage;
    expect(leaf.schema).toBe(schema);
    expect(schema.parse({ prompt: "A ceramic teapot." })).toEqual({
      prompt: "A ceramic teapot.",
    });
    for (const aspect_ratio of aspectRatios) {
      expect(
        schema.safeParse({ prompt: "A ceramic teapot.", aspect_ratio }).success
      ).toBe(true);
    }
    for (const mode of ["quality", "fast"] as const) {
      for (const resolution of ["1k", "2k", "4k"] as const) {
        for (const output_format of ["jpeg", "png"] as const) {
          const request = {
            prompt: "Poster with <fruit> on the left.",
            mode,
            resolution,
            output_format,
            aspect_ratio: "16:9" as const,
            bounding_boxes: [
              {
                id: "fruit",
                description: "a red apple",
                box: { x_min: 0.05, y_min: 0.3, x_max: 0.45, y_max: 0.9 },
              },
              {
                box: { x_min: 0, y_min: 0, x_max: 1, y_max: 1 },
              },
            ],
          };
          expect(schema.parse(request)).toEqual(request);
        }
      }
    }
    const maxBoxes = Array.from({ length: 32 }, (_, index) => ({
      id: `item_${index}`,
      box: { x_min: 0, y_min: 0, x_max: 1, y_max: 1 },
    }));
    expect(
      schema.safeParse({ prompt: "Grid", bounding_boxes: maxBoxes }).success
    ).toBe(true);
  });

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
  const aspectRatios = [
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
  ] as const;

  it("exposes edit under api.v3.blackForestLabs.flux3p1Image and accepts documented options", () => {
    const wavespeed = createWaveSpeed({ apiKey: "test-key" });
    const leaf = wavespeed.api.v3.blackForestLabs.flux3p1Image.edit;
    expect(leaf.schema).toBe(schema);
    expect(
      schema.parse({ prompt: "Add a red scarf.", images: [image] })
    ).toEqual({
      prompt: "Add a red scarf.",
      images: [image],
    });
    for (const aspect_ratio of aspectRatios) {
      expect(
        schema.safeParse({
          prompt: "Reframe.",
          images: [image],
          aspect_ratio,
        }).success
      ).toBe(true);
    }
    // Up to 10 images without a mask, up to 9 with a mask, and reference boxes
    // supporting placement, moving, and removal (source_image + source_box without box).
    expect(
      schema.safeParse({
        prompt: "Combine images.",
        images: Array.from({ length: 10 }, () => image),
        bounding_boxes: [
          { id: "new_item", description: "red apple", box },
          {
            id: "moved",
            description: "cat",
            source_image: 1,
            source_box: box,
            box: { x_min: 0.2, y_min: 0.2, x_max: 0.8, y_max: 0.8 },
          },
          { id: "removed", source_image: 2, source_box: box },
        ],
        mode: "fast",
        resolution: "4k",
        output_format: "png",
      }).success
    ).toBe(true);
    expect(
      schema.safeParse({
        prompt: "Inpaint the hat.",
        images: Array.from({ length: 9 }, () => image),
        mask_image: "https://example.com/mask.png",
        mode: "quality",
        resolution: "2k",
      }).success
    ).toBe(true);
  });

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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(wavespeed.api.v3.bytedance.seedreamV5p5.edit.schema).toBe(
      WaveSpeedBytedanceSeedreamV5p5EditRequestSchema
    );
    expect(
      WaveSpeedBytedanceSeedreamV5p5EditRequestSchema.safeParse(RECORDED)
        .success
    ).toBe(true);
  });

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

  it("accepts a prompt alone and shares optional references across the set", () => {
    const client = createWaveSpeed({ apiKey: "test-key" });
    expect(client.api.v3.kwaivgi.klingImageV4p0.imageSet.schema).toBe(schema);
    expect(schema.parse(request)).toEqual(request);
    const largest = {
      ...request,
      num_images: 10,
      resolution: "8k",
      images: Array<string>(10).fill("https://example.com/cup.jpg"),
      aspect_ratio: "21:9",
      output_format: "webp",
    };
    expect(schema.parse(largest)).toEqual(largest);
    expect(
      schema.safeParse({ ...request, num_images: 2, images: [] }).success
    ).toBe(true);
  });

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

  it("requires product photos for ecommerce and accepts a text-only webpage", () => {
    const client = createWaveSpeed({ apiKey: "test-key" });
    expect(client.api.v3.kwaivgi.klingImageV4p0.longImage.schema).toBe(schema);
    expect(schema.parse(website)).toEqual(website);
    expect(schema.safeParse({ ...website, images: [] }).success).toBe(true);
    expect(schema.safeParse({ ...product, images: [image] }).success).toBe(
      true
    );
    for (const page of [product, website]) {
      const full = {
        ...page,
        images: [image, image, image],
        length: "long",
        resolution: "2k",
        output_format: "webp",
      };
      expect(schema.parse(full)).toEqual(full);
    }
  });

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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(Object.keys(wavespeed.api.v3.kwaivgi.klingImageV4p0)).toEqual([
      "edit",
      "imageSet",
      "longImage",
      "textToImage",
    ]);
    expect(wavespeed.api.v3.kwaivgi.klingImageV4p0.edit.schema).toBe(
      WaveSpeedKwaivgiKlingImageV4p0EditRequestSchema
    );
    expect(
      WaveSpeedKwaivgiKlingImageV4p0EditRequestSchema.safeParse(RECORDED)
        .success
    ).toBe(true);
  });

  it("posts the payload to the model's submit URL", async () => {
    const { requests, fetch } = capture(() =>
      jsonResponse({
        code: 200,
        message: "success",
        data: {
          id: "p1",
          model: "kwaivgi/kling-image-v4.0/edit",
          status: "created",
        },
      })
    );
    const wavespeed = createWaveSpeed({ apiKey: "ws-key", fetch });

    await wavespeed.api.v3.kwaivgi.klingImageV4p0.edit({
      prompt: RECORDED.prompt,
      images: [CAT_IMAGE],
    });

    expect(requests).toHaveLength(1);
    expect(requests[0].init.method).toBe("POST");
    expect(requests[0].url).toBe(
      "https://api.wavespeed.ai/api/v3/kwaivgi/kling-image-v4.0/edit"
    );
    expect(JSON.parse(String(requests[0].init.body))).toEqual(RECORDED);
  });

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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(Object.keys(wavespeed.api.v3.kwaivgi.klingImageV4p0)).toEqual([
      "edit",
      "imageSet",
      "longImage",
      "textToImage",
    ]);
    expect(wavespeed.api.v3.kwaivgi.klingImageV4p0.textToImage.schema).toBe(
      WaveSpeedKwaivgiKlingImageV4p0TextToImageRequestSchema
    );
    expect(
      WaveSpeedKwaivgiKlingImageV4p0TextToImageRequestSchema.safeParse(RECORDED)
        .success
    ).toBe(true);
  });

  it("posts the payload to the model's submit URL", async () => {
    const { requests, fetch } = capture(() =>
      jsonResponse({
        code: 200,
        message: "success",
        data: {
          id: "p1",
          model: "kwaivgi/kling-image-v4.0/text-to-image",
          status: "created",
        },
      })
    );
    const wavespeed = createWaveSpeed({ apiKey: "ws-key", fetch });

    await wavespeed.api.v3.kwaivgi.klingImageV4p0.textToImage({
      prompt: RECORDED.prompt,
    });

    expect(requests).toHaveLength(1);
    expect(requests[0].init.method).toBe("POST");
    expect(requests[0].url).toBe(
      "https://api.wavespeed.ai/api/v3/kwaivgi/kling-image-v4.0/text-to-image"
    );
    expect(JSON.parse(String(requests[0].init.body))).toEqual(RECORDED);
  });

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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(Object.keys(wavespeed.api.v3.skyworkAi)).toEqual(["skyreelsV4"]);
    expect(Object.keys(wavespeed.api.v3.skyworkAi.skyreelsV4)).toEqual([
      "textToVideo",
      "imageToVideo",
      "referenceToVideo",
    ]);
    expect(wavespeed.api.v3.skyworkAi.skyreelsV4.textToVideo.schema).toBe(
      WaveSpeedSkyworkAiSkyreelsV4TextToVideoRequestSchema
    );
    expect(
      WaveSpeedSkyworkAiSkyreelsV4TextToVideoRequestSchema.safeParse(RECORDED)
        .success
    ).toBe(true);
  });

  it("posts the payload to the model's submit URL", async () => {
    const { requests, fetch } = capture(() =>
      jsonResponse({
        code: 200,
        message: "success",
        data: {
          id: "p1",
          model: "skywork-ai/skyreels-v4/text-to-video",
          status: "created",
        },
      })
    );
    const wavespeed = createWaveSpeed({ apiKey: "ws-key", fetch });

    await wavespeed.api.v3.skyworkAi.skyreelsV4.textToVideo({
      prompt: RECORDED.prompt,
      duration: 3,
      resolution: "480p",
      sound: false,
      mode: "fast",
    });

    expect(requests).toHaveLength(1);
    expect(requests[0].init.method).toBe("POST");
    expect(requests[0].url).toBe(
      "https://api.wavespeed.ai/api/v3/skywork-ai/skyreels-v4/text-to-video"
    );
    expect(JSON.parse(String(requests[0].init.body))).toEqual(RECORDED);
  });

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

  it("attaches the schema, which takes the recorded payload", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(wavespeed.api.v3.skyworkAi.skyreelsV4.imageToVideo.schema).toBe(
      WaveSpeedSkyworkAiSkyreelsV4ImageToVideoRequestSchema
    );
    expect(
      WaveSpeedSkyworkAiSkyreelsV4ImageToVideoRequestSchema.safeParse(RECORDED)
        .success
    ).toBe(true);
  });

  it("posts the payload to the model's submit URL", async () => {
    const { requests, fetch } = capture(() =>
      jsonResponse({
        code: 200,
        message: "success",
        data: {
          id: "p1",
          model: "skywork-ai/skyreels-v4/image-to-video",
          status: "created",
        },
      })
    );
    const wavespeed = createWaveSpeed({ apiKey: "ws-key", fetch });

    await wavespeed.api.v3.skyworkAi.skyreelsV4.imageToVideo({
      prompt: RECORDED.prompt,
      image: IMAGE,
      duration: 3,
      resolution: "480p",
      sound: false,
      mode: "fast",
    });

    expect(requests).toHaveLength(1);
    expect(requests[0].init.method).toBe("POST");
    expect(requests[0].url).toBe(
      "https://api.wavespeed.ai/api/v3/skywork-ai/skyreels-v4/image-to-video"
    );
    expect(JSON.parse(String(requests[0].init.body))).toEqual(RECORDED);
  });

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

  it("attaches the schema and owns the microsoft.maiImage2p7 namespace", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(Object.keys(wavespeed.api.v3.microsoft)).toEqual([
      "maiImage2p7",
      "maiImage2p7Flash",
    ]);
    expect(Object.keys(wavespeed.api.v3.microsoft.maiImage2p7)).toEqual([
      "edit",
      "textToImage",
    ]);
    expect(wavespeed.api.v3.microsoft.maiImage2p7.edit.schema).toBe(
      WaveSpeedMicrosoftMaiImage2p7EditRequestSchema
    );
    expect(
      Object.keys(WaveSpeedMicrosoftMaiImage2p7EditRequestSchema.shape)
    ).toEqual(["prompt", "images"]);
    expect(
      WaveSpeedMicrosoftMaiImage2p7EditRequestSchema.safeParse(RECORDED).success
    ).toBe(true);
  });

  it("posts the payload to the model's submit URL", async () => {
    const { requests, fetch } = capture(() =>
      jsonResponse({
        code: 200,
        message: "success",
        data: {
          id: "p1",
          model: "microsoft/mai-image-2.7/edit",
          status: "created",
        },
      })
    );
    const wavespeed = createWaveSpeed({ apiKey: "ws-key", fetch });

    await wavespeed.api.v3.microsoft.maiImage2p7.edit({
      prompt: RECORDED.prompt,
      images: [CAT_IMAGE],
    });

    expect(requests).toHaveLength(1);
    expect(requests[0].init.method).toBe("POST");
    expect(requests[0].url).toBe(
      "https://api.wavespeed.ai/api/v3/microsoft/mai-image-2.7/edit"
    );
    expect(JSON.parse(String(requests[0].init.body))).toEqual(RECORDED);
  });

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

  it("attaches the public schema and preserves optional inputs on submit", async () => {
    const { requests, fetch } = capture(() =>
      jsonResponse({ code: 200, data: { id: "p1" } })
    );
    const generate = createWaveSpeed({ apiKey: "ws-key", fetch }).api.v3
      .microsoft.maiImage2p7.textToImage;
    expect(generate.schema).toBe(schema);
    expect(schema.parse({ prompt })).toEqual({ prompt });
    const payload = { prompt, resolution: "2k", aspect_ratio: "1:4" } as const;
    await generate(payload);
    expect(requests).toHaveLength(1);
    const [request] = requests;
    expect(request.url).toBe(
      "https://api.wavespeed.ai/api/v3/microsoft/mai-image-2.7/text-to-image"
    );
    expect(request.init.method).toBe("POST");
    expect(JSON.parse(String(request.init.body))).toEqual(payload);
  });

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

describe("wavespeed microsoft/mai-image-2.7-flash/text-to-image", () => {
  const schema = WaveSpeedMicrosoftMaiImage2p7FlashTextToImageRequestSchema;
  it("accepts the published prompt length, aspect ratios and resolution tiers", () => {
    const client = createWaveSpeed({ apiKey: "test-key" });
    expect(client.api.v3.microsoft.maiImage2p7Flash.textToImage.schema).toBe(
      schema
    );
    expect(Object.keys(schema.shape).sort()).toEqual([
      "aspect_ratio",
      "prompt",
      "resolution",
    ]);
    const request = {
      prompt: "a".repeat(20000),
      aspect_ratio: "1:4",
      resolution: "2k",
    };
    expect(schema.parse(request)).toEqual(request);
    for (const change of [
      { prompt: "" },
      { prompt: "a".repeat(20001) },
      { aspect_ratio: "auto" },
      { resolution: "4k" },
    ]) {
      expect(schema.safeParse({ ...request, ...change }).success).toBe(false);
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

  it("attaches the schema and owns the microsoft.maiImage2p7Flash namespace", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(Object.keys(wavespeed.api.v3.microsoft.maiImage2p7Flash)).toEqual([
      "edit",
      "textToImage",
    ]);
    expect(wavespeed.api.v3.microsoft.maiImage2p7Flash.edit.schema).toBe(
      WaveSpeedMicrosoftMaiImage2p7FlashEditRequestSchema
    );
    expect(
      Object.keys(WaveSpeedMicrosoftMaiImage2p7FlashEditRequestSchema.shape)
    ).toEqual(["prompt", "images"]);
    expect(
      WaveSpeedMicrosoftMaiImage2p7FlashEditRequestSchema.safeParse(RECORDED)
        .success
    ).toBe(true);
  });

  it("posts the payload to the model's submit URL", async () => {
    const { requests, fetch } = capture(() =>
      jsonResponse({
        code: 200,
        message: "success",
        data: {
          id: "p1",
          model: "microsoft/mai-image-2.7-flash/edit",
          status: "created",
        },
      })
    );
    const wavespeed = createWaveSpeed({ apiKey: "ws-key", fetch });

    await wavespeed.api.v3.microsoft.maiImage2p7Flash.edit({
      prompt: RECORDED.prompt,
      images: [CAT_IMAGE],
    });

    expect(requests).toHaveLength(1);
    expect(requests[0].init.method).toBe("POST");
    expect(requests[0].url).toBe(
      "https://api.wavespeed.ai/api/v3/microsoft/mai-image-2.7-flash/edit"
    );
    expect(JSON.parse(String(requests[0].init.body))).toEqual(RECORDED);
  });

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

  it("owns bytedance.seedance2p5Flash and attaches the schema", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(Object.keys(wavespeed.api.v3.bytedance.seedance2p5)).toEqual([
      "textToVideo",
      "imageToVideo",
      "videoEdit",
      "referenceToVideo",
    ]);
    expect(Object.keys(wavespeed.api.v3.bytedance.seedance2p5Flash)).toEqual([
      "imageToVideo",
      "referenceToVideo",
    ]);
    expect(
      wavespeed.api.v3.bytedance.seedance2p5Flash.imageToVideo.schema
    ).toBe(WaveSpeedBytedanceSeedance2p5FlashImageToVideoRequestSchema);
    expect(
      Object.keys(
        WaveSpeedBytedanceSeedance2p5FlashImageToVideoRequestSchema.shape
      )
    ).toEqual([
      "prompt",
      "image",
      "last_image",
      "resolution",
      "duration",
      "generate_audio",
      "output_format",
    ]);
    expect(
      WaveSpeedBytedanceSeedance2p5FlashImageToVideoRequestSchema.safeParse(
        RECORDED
      ).success
    ).toBe(true);
  });

  it("posts the payload to the model's submit URL", async () => {
    const { requests, fetch } = capture(() =>
      jsonResponse({
        code: 200,
        message: "success",
        data: {
          id: "p1",
          model: "bytedance/seedance-2.5-flash/image-to-video",
          status: "created",
        },
      })
    );
    const wavespeed = createWaveSpeed({ apiKey: "ws-key", fetch });

    await wavespeed.api.v3.bytedance.seedance2p5Flash.imageToVideo(RECORDED);

    expect(requests).toHaveLength(1);
    expect(requests[0].init.method).toBe("POST");
    expect(requests[0].url).toBe(
      "https://api.wavespeed.ai/api/v3/bytedance/seedance-2.5-flash/image-to-video"
    );
    expect(JSON.parse(String(requests[0].init.body))).toEqual(RECORDED);
  });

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

  it("adds a leaf to bytedance.seedance2p5Flash and attaches the schema", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });

    expect(
      wavespeed.api.v3.bytedance.seedance2p5Flash.referenceToVideo.schema
    ).toBe(WaveSpeedBytedanceSeedance2p5FlashReferenceToVideoRequestSchema);
    expect(
      Object.keys(
        WaveSpeedBytedanceSeedance2p5FlashReferenceToVideoRequestSchema.shape
      )
    ).toEqual([
      "prompt",
      "reference_images",
      "reference_videos",
      "reference_audios",
      "aspect_ratio",
      "resolution",
      "duration",
      "generate_audio",
      "output_format",
    ]);
    expect(
      WaveSpeedBytedanceSeedance2p5FlashReferenceToVideoRequestSchema.safeParse(
        RECORDED
      ).success
    ).toBe(true);
    // Only the prompt is required; with no reference it runs as text-to-video.
    expect(
      WaveSpeedBytedanceSeedance2p5FlashReferenceToVideoRequestSchema.safeParse(
        {
          prompt: RECORDED.prompt,
        }
      ).success
    ).toBe(true);
  });

  it("posts the payload to the model's submit URL", async () => {
    const { requests, fetch } = capture(() =>
      jsonResponse({
        code: 200,
        message: "success",
        data: {
          id: "p1",
          model: "bytedance/seedance-2.5-flash/reference-to-video",
          status: "created",
        },
      })
    );
    const wavespeed = createWaveSpeed({ apiKey: "ws-key", fetch });

    await wavespeed.api.v3.bytedance.seedance2p5Flash.referenceToVideo(
      RECORDED
    );

    expect(requests).toHaveLength(1);
    expect(requests[0].init.method).toBe("POST");
    expect(requests[0].url).toBe(
      "https://api.wavespeed.ai/api/v3/bytedance/seedance-2.5-flash/reference-to-video"
    );
    expect(JSON.parse(String(requests[0].init.body))).toEqual(RECORDED);
  });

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

  it("accepts a prompt alone or up to three images and one video", () => {
    const wavespeed = createWaveSpeed({ apiKey: "ws-key" });
    expect(wavespeed.api.v3.skyworkAi.skyreelsV4.referenceToVideo.schema).toBe(
      schema
    );
    expect(schema.safeParse({ prompt }).success).toBe(true);
    expect(
      schema.safeParse({
        prompt,
        images: [image, image, image],
        ref_videos: [video],
        aspect_ratio: "9:16",
        duration: 15,
        resolution: "720p",
        sound: true,
        mode: "std",
      }).success
    ).toBe(true);
  });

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

  it("matches the live fields, defaults, duration range and enumerations", () => {
    expect(Object.keys(schema.shape).sort()).toEqual(
      Object.keys(catalog.properties).sort()
    );
    expect(z.toJSONSchema(schema).required?.sort()).toEqual(
      [...catalog.required].sort()
    );
    expect(schema.parse(input)).toEqual(input);
    for (const key of [
      "aspect_ratio",
      "dynamic_range",
      "resolution",
    ] as const) {
      expect(schema.shape[key].unwrap().options).toEqual(
        catalog.properties[key].enum
      );
    }
    for (const key of ["duration", "dynamic_range", "resolution"] as const) {
      expect(schema.shape[key].description).toContain(
        `WaveSpeed default: ${catalog.properties[key].default}`
      );
    }
    for (const duration of catalog.properties.duration.enum) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(true);
    }
    for (const duration of [2, 3.5, 31]) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(false);
    }
  });

  it("accepts HDR only for 1080p and 4k", () => {
    for (const resolution of [undefined, "720p", "1080p", "4k"]) {
      const result = schema.safeParse({
        ...input,
        resolution,
        dynamic_range: "hdr",
      });
      expect(result.success).toBe(
        resolution === "1080p" || resolution === "4k"
      );
    }
  });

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

describe("WaveSpeed Kling 4.0 text-to-video", () => {
  const schema = createWaveSpeed({ apiKey: "test" }).api.v3.kwaivgi.klingV4p0
    .textToVideo.schema;
  const catalog = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/kwaivgi-kling-v4.0-text-to-video-2026-11-30.json",
      "utf8"
    )
  ).request_schema as {
    required: string[];
    properties: {
      duration: { enum: number[]; default: number };
      aspect_ratio: { enum: string[]; default: string };
      resolution: { enum: string[]; default: string };
      dynamic_range: { enum: string[]; default: string };
    };
  };

  it("matches the prompt requirement, supported formats and defaults", () => {
    const input = { prompt: "A paper boat floats." };
    expect(Object.keys(schema.shape).sort()).toEqual(
      Object.keys(catalog.properties).sort()
    );
    expect(z.toJSONSchema(schema).required).toEqual(catalog.required);
    expect(schema.parse(input)).toEqual(input);
    for (const key of [
      "aspect_ratio",
      "dynamic_range",
      "resolution",
    ] as const) {
      expect(schema.shape[key].unwrap().options).toEqual(
        catalog.properties[key].enum
      );
    }
    for (const key of [
      "aspect_ratio",
      "duration",
      "resolution",
      "dynamic_range",
    ] as const) {
      expect(schema.shape[key].description).toContain(
        `WaveSpeed default: ${catalog.properties[key].default}`
      );
    }
    for (const duration of catalog.properties.duration.enum) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(true);
    }
    for (const duration of [2, 3.5, 31]) {
      expect(schema.safeParse({ ...input, duration }).success).toBe(false);
    }
    for (const resolution of [undefined, "720p", "1080p", "4k"]) {
      expect(
        schema.safeParse({ ...input, resolution, dynamic_range: "hdr" }).success
      ).toBe(resolution === "1080p" || resolution === "4k");
    }
  });
});

describe("WaveSpeed Kling 4.0 Flash reference-to-video", () => {
  const schema = createWaveSpeed({ apiKey: "test" }).api.v3.kwaivgi
    .klingV4p0Flash.referenceToVideo.schema;
  const prompt = "Follow the reference.";
  const catalog = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/kwaivgi-kling-v4.0-flash-reference-to-video-2026-11-30.json",
      "utf8"
    )
  ).request_schema as {
    required: string[];
    properties: {
      duration: { enum: number[]; default: number };
      aspect_ratio: { enum: string[]; default: string };
      keep_original_sound: { default: boolean };
      images: { maxItems: number };
      videos: { maxItems: number };
    };
  };

  it("matches the published fields, reference limits, durations and defaults", () => {
    expect(Object.keys(schema.shape).sort()).toEqual(
      Object.keys(catalog.properties).sort()
    );
    expect(z.toJSONSchema(schema).required).toEqual(catalog.required);
    expect(schema.parse({ prompt })).toEqual({ prompt });
    expect(schema.shape.aspect_ratio.unwrap().options).toEqual(
      catalog.properties.aspect_ratio.enum
    );
    for (const key of [
      "aspect_ratio",
      "duration",
      "keep_original_sound",
    ] as const) {
      expect(schema.shape[key].description).toContain(
        `WaveSpeed default: ${catalog.properties[key].default}`
      );
    }
    for (const duration of catalog.properties.duration.enum) {
      expect(schema.safeParse({ prompt, duration }).success).toBe(true);
    }
    for (const key of ["images", "videos"] as const) {
      const media = Array.from(
        { length: catalog.properties[key].maxItems },
        () => "https://example.com/ref"
      );
      expect(schema.safeParse({ prompt, [key]: media }).success).toBe(true);
      expect(
        schema.safeParse({ prompt, [key]: [...media, media[0]] }).success
      ).toBe(false);
    }
  });

  it("requires a video to keep its sound", () => {
    expect(
      schema.safeParse({
        prompt,
        images: ["cat.jpg"],
        keep_original_sound: true,
      }).success
    ).toBe(false);
    expect(
      schema.safeParse({ prompt, videos: [], keep_original_sound: true })
        .success
    ).toBe(false);
    expect(
      schema.safeParse({
        prompt,
        videos: ["clip.mp4"],
        keep_original_sound: true,
      }).success
    ).toBe(true);
  });
});

describe("WaveSpeed Kling 4.0 reference-to-video", () => {
  const schema = createWaveSpeed({ apiKey: "test" }).api.v3.kwaivgi.klingV4p0
    .referenceToVideo.schema;
  const prompt = "Follow the references.";
  const catalog = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/kwaivgi-kling-v4.0-reference-to-video-2026-11-30.json",
      "utf8"
    )
  ).request_schema as {
    required: string[];
    properties: {
      duration: { enum: number[]; default: number };
      aspect_ratio: { enum: string[]; default: string };
      resolution: { enum: string[]; default: string };
      dynamic_range: { enum: string[]; default: string };
      keep_original_sound: { default: boolean };
      images: { maxItems: number };
      videos: { maxItems: number };
      audios: { maxItems: number };
    };
  };

  it("matches the schema, defaults, duration limits and media counts", () => {
    expect(Object.keys(schema.shape).sort()).toEqual(
      Object.keys(catalog.properties).sort()
    );
    expect(z.toJSONSchema(schema).required).toEqual(catalog.required);
    expect(schema.parse({ prompt })).toEqual({ prompt });
    for (const key of [
      "aspect_ratio",
      "resolution",
      "dynamic_range",
    ] as const) {
      expect(schema.shape[key].unwrap().options).toEqual(
        catalog.properties[key].enum
      );
    }
    for (const key of [
      "aspect_ratio",
      "resolution",
      "dynamic_range",
      "duration",
      "keep_original_sound",
    ] as const) {
      expect(schema.shape[key].description).toContain(
        `WaveSpeed default: ${catalog.properties[key].default}`
      );
    }
    for (const duration of catalog.properties.duration.enum) {
      expect(schema.safeParse({ prompt, duration }).success).toBe(true);
    }
    for (const key of ["images", "videos", "audios"] as const) {
      const media = Array.from(
        { length: catalog.properties[key].maxItems },
        () => "https://example.com/ref"
      );
      expect(schema.safeParse({ prompt, [key]: media }).success).toBe(true);
      expect(
        schema.safeParse({ prompt, [key]: [...media, media[0]] }).success
      ).toBe(false);
    }
  });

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

  it.each([
    "reference_images",
    "reference_videos",
    "reference_audios",
  ] as const)("bounds %s by the published count", (key) => {
    const media = Array.from(
      { length: catalog.properties[key].maxItems },
      () => "ref"
    );
    expect(schema.safeParse({ ...input, [key]: media }).success).toBe(true);
    expect(
      schema.safeParse({ ...input, [key]: [...media, "extra"] }).success
    ).toBe(false);
  });

  it("allows a thirty-second image-guided output and reserves time for each input video", () => {
    const { minimum, maximum } = catalog.properties.duration;
    const image = { ...input, reference_images: ["ref.jpg"] };
    expect(
      schema.safeParse({ ...image, duration: minimum, seed: -1 }).success
    ).toBe(true);
    expect(
      schema.safeParse({ ...image, duration: maximum, seed: 2147483647 })
        .success
    ).toBe(true);
    expect(schema.safeParse({ ...image, duration: maximum + 1 }).success).toBe(
      false
    );
    expect(
      schema.safeParse({
        ...input,
        reference_videos: ["ref.mp4"],
        duration: 30,
      }).success
    ).toBe(false);
    expect(
      schema.safeParse({
        ...input,
        reference_videos: ["ref.mp4"],
        duration: 29,
      }).success
    ).toBe(true);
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
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/google-nano-banana-3-text-to-image-2026-12-09.json",
      "utf8"
    )
  ) as {
    request_schema: {
      required: string[];
      properties: {
        aspect_ratio: { enum: string[]; default: string };
        resolution: { enum: string[]; default: string };
        background: { enum: string[]; default: string };
        output_format: { enum: string[]; default: string };
        enable_web_search: { default: boolean };
        enable_image_search: { default: boolean };
        prompt: { type: string };
      };
    };
  };
  const catalog = evidence.request_schema;
  const schema = WaveSpeedGoogleNanoBanana3TextToImageRequestSchema;
  const RECORDED = {
    prompt: "A red paper boat drifts across a calm pond at sunrise.",
    resolution: "1k" as const,
  };

  it("owns nanoBanana3 under api.v3.google and matches the published schema", async () => {
    const { requests, fetch } = capture(() => jsonResponse(COMPLETED));
    const wavespeed = createWaveSpeed({ apiKey: "ws-key", fetch });

    expect(Object.keys(wavespeed.api.v3.google.nanoBanana3)).toEqual([
      "textToImage",
      "edit",
      "textToVector",
      "layerDecomposition",
      "upscale",
    ]);
    const textToImage = wavespeed.api.v3.google.nanoBanana3.textToImage;
    expect(textToImage.schema).toBe(schema);
    expect(Object.keys(schema.shape).sort()).toEqual(
      Object.keys(catalog.properties).sort()
    );
    expect(
      Object.entries(schema.shape)
        .filter(([, field]) => !field.safeParse(undefined).success)
        .map(([key]) => key)
        .sort()
    ).toEqual([...catalog.required].sort());
    expect(schema.shape.aspect_ratio.unwrap().options).toEqual(
      catalog.properties.aspect_ratio.enum
    );
    expect(schema.shape.resolution.unwrap().options).toEqual(
      catalog.properties.resolution.enum
    );
    expect(schema.shape.background.unwrap().options).toEqual(
      catalog.properties.background.enum
    );
    expect(schema.shape.output_format.unwrap().options).toEqual(
      catalog.properties.output_format.enum
    );
    expect(schema.parse(RECORDED)).toEqual(RECORDED);

    await textToImage(RECORDED);
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe(
      "https://api.wavespeed.ai/api/v3/google/nano-banana-3/text-to-image"
    );
    expect(requests[0].init.method).toBe("POST");
    expect(JSON.parse(String(requests[0].init.body))).toEqual(RECORDED);
  });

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
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/google-nano-banana-3-edit-2026-12-09.json",
      "utf8"
    )
  ) as {
    request_schema: {
      required: string[];
      properties: {
        aspect_ratio: { enum: string[] };
        resolution: { enum: string[]; default: string };
        background: { enum: string[]; default: string };
        output_format: { enum: string[]; default: string };
        images: { maxItems: number };
        enable_web_search: { default: boolean };
        enable_image_search: { default: boolean };
        prompt: { type: string };
      };
    };
    refused: { image_count: number; status: number }[];
  };
  const catalog = evidence.request_schema;
  const schema = WaveSpeedGoogleNanoBanana3EditRequestSchema;
  const image =
    "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg";
  const RECORDED = {
    prompt: "Give the cat a small red knitted scarf.",
    images: [image],
    resolution: "1k" as const,
  };

  it("adds edit beside textToImage and matches the published schema", async () => {
    const { requests, fetch } = capture(() => jsonResponse(COMPLETED));
    const wavespeed = createWaveSpeed({ apiKey: "ws-key", fetch });

    const edit = wavespeed.api.v3.google.nanoBanana3.edit;
    expect(edit).not.toBe(wavespeed.api.v3.google.nanoBanana3.textToImage);
    expect(edit.schema).toBe(schema);
    expect(Object.keys(schema.shape).sort()).toEqual(
      Object.keys(catalog.properties).sort()
    );
    expect(
      Object.entries(schema.shape)
        .filter(([, field]) => !field.safeParse(undefined).success)
        .map(([key]) => key)
        .sort()
    ).toEqual([...catalog.required].sort());
    expect(schema.shape.aspect_ratio.unwrap().options).toEqual(
      catalog.properties.aspect_ratio.enum
    );
    expect(schema.shape.resolution.unwrap().options).toEqual(
      catalog.properties.resolution.enum
    );
    expect(schema.shape.background.unwrap().options).toEqual(
      catalog.properties.background.enum
    );
    expect(schema.shape.output_format.unwrap().options).toEqual(
      catalog.properties.output_format.enum
    );
    expect(schema.parse(RECORDED)).toEqual(RECORDED);

    await edit(RECORDED);
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe(
      "https://api.wavespeed.ai/api/v3/google/nano-banana-3/edit"
    );
    expect(requests[0].init.method).toBe("POST");
    expect(JSON.parse(String(requests[0].init.body))).toEqual(RECORDED);
  });

  it("caps images at the 14 the price endpoint allows", () => {
    expect(catalog.properties.images.maxItems).toBe(14);
    // The free quote refused 15 images on 2026-12-09.
    expect(evidence.refused).toEqual([
      expect.objectContaining({ image_count: 15, status: 400 }),
    ]);
    expect(
      schema.safeParse({ ...RECORDED, images: Array(14).fill(image) }).success
    ).toBe(true);
    expect(
      schema.safeParse({ ...RECORDED, images: Array(15).fill(image) }).success
    ).toBe(false);
  });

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
  });
});

describe("wavespeed google/nano-banana-3/text-to-vector", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/google-nano-banana-3-text-to-vector-2026-12-10.json",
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

  it("adds textToVector beside textToImage and edit and matches the published schema", async () => {
    const { requests, fetch } = capture(() => jsonResponse(COMPLETED));
    const wavespeed = createWaveSpeed({ apiKey: "ws-key", fetch });

    const textToVector = wavespeed.api.v3.google.nanoBanana3.textToVector;
    expect(textToVector.schema).toBe(schema);
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect(Object.keys(schema.shape).sort()).toEqual(
      Object.keys(catalog.properties).sort()
    );
    expect(
      Object.entries(schema.shape)
        .filter(([, field]) => !field.safeParse(undefined).success)
        .map(([key]) => key)
    ).toEqual(catalog.required);
    expect(schema.shape.aspect_ratio.unwrap().options).toEqual(
      catalog.properties.aspect_ratio.enum
    );
    expect(catalog.properties.aspect_ratio.default).toBe("1:1");
    expect(schema.parse(RECORDED)).toEqual(RECORDED);

    await textToVector(RECORDED);
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe(
      "https://api.wavespeed.ai/api/v3/google/nano-banana-3/text-to-vector"
    );
    expect(requests[0].init.method).toBe("POST");
    expect(JSON.parse(String(requests[0].init.body))).toEqual(RECORDED);
  });

  it("caps the optional reference images at the published 14", () => {
    expect(catalog.properties.images.maxItems).toBe(14);
    // The price takes no inputs, so the free quote accepted all of these on
    // 2026-12-10; the published schema is the only source of the limits.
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
      "tests/fixtures/wavespeed-evidence/google-nano-banana-3-layer-decomposition-2026-12-10.json",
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

  it("adds layerDecomposition under nanoBanana3 and matches the published schema", async () => {
    const { requests, fetch } = capture(() => jsonResponse(COMPLETED));
    const wavespeed = createWaveSpeed({ apiKey: "ws-key", fetch });

    const layerDecomposition =
      wavespeed.api.v3.google.nanoBanana3.layerDecomposition;
    expect(layerDecomposition.schema).toBe(schema);
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect(
      Object.entries(schema.shape)
        .filter(([, field]) => !field.safeParse(undefined).success)
        .map(([key]) => key)
    ).toEqual(catalog.required);
    expect(schema.shape.resolution.unwrap().options).toEqual(
      catalog.properties.resolution.enum
    );
    expect(catalog.properties.resolution.default).toBe("1k");
    expect(catalog.properties.num_layers.default).toBe(4);
    expect(schema.parse(RECORDED)).toEqual(RECORDED);

    await layerDecomposition(RECORDED);
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe(
      "https://api.wavespeed.ai/api/v3/google/nano-banana-3/layer-decomposition"
    );
    expect(requests[0].init.method).toBe("POST");
    expect(JSON.parse(String(requests[0].init.body))).toEqual(RECORDED);
  });

  it("bounds num_layers to the published 3-6 the price endpoint enforces", () => {
    const { minimum, maximum, type } = catalog.properties.num_layers;
    expect([type, minimum, maximum]).toEqual(["integer", 3, 6]);
    // The free quote refused these on 2026-12-10.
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
      "tests/fixtures/wavespeed-evidence/google-nano-banana-3-upscale-2026-12-10.json",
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

  it("adds upscale under nanoBanana3 and matches the published schema", async () => {
    const { requests, fetch } = capture(() => jsonResponse(COMPLETED));
    const wavespeed = createWaveSpeed({ apiKey: "ws-key", fetch });

    const upscale = wavespeed.api.v3.google.nanoBanana3.upscale;
    expect(upscale.schema).toBe(schema);
    expect(Object.keys(schema.shape)).toEqual(catalog["x-order-properties"]);
    expect(
      Object.entries(schema.shape)
        .filter(([, field]) => !field.safeParse(undefined).success)
        .map(([key]) => key)
    ).toEqual(catalog.required);
    expect(schema.shape.resolution.unwrap().options).toEqual(
      catalog.properties.resolution.enum
    );
    expect(schema.shape.output_format.unwrap().options).toEqual(
      catalog.properties.output_format.enum
    );
    expect(catalog.properties.resolution.default).toBe("2k");
    expect(catalog.properties.output_format.default).toBe("png");
    expect(schema.parse(RECORDED)).toEqual(RECORDED);

    await upscale(RECORDED);
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe(
      "https://api.wavespeed.ai/api/v3/google/nano-banana-3/upscale"
    );
    expect(requests[0].init.method).toBe("POST");
    expect(JSON.parse(String(requests[0].init.body))).toEqual(RECORDED);
  });

  it("refuses the resolutions the price endpoint refused", () => {
    // The free quote refused these on 2026-12-10.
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
