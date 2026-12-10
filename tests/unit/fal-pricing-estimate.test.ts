import { describe, expect, it } from "vitest";
import { FAL_ENDPOINT_REQUEST_SCHEMAS } from "../../packages/provider/fal/src/zod";
import { computeEstimate } from "../../packages/provider/cost/src/compute";
import {
  fal as falPricing,
  FAL_DYNAMIC_PRICING_ENDPOINTS,
} from "../../packages/provider/cost/src/pricing/fal";
import { MODEL_SLUGS } from "../../packages/provider/cost/src/slugs";
import type { CostHints } from "../../packages/provider/cost/src/types";

const est = (endpoint: string, payload: Record<string, unknown>) =>
  computeEstimate({ provider: "fal", endpoint, payload });

describe("fal video pricing estimates", () => {
  // Every REQ-001 endpoint id must be a registered fal endpoint and either a
  // PRICING.fal key or on the documented dynamic-path list — never silently
  // absent, and never both (AC-1).
  const REQ_001_ENDPOINTS = [
    "bytedance/seedance-2.0/text-to-video",
    "bytedance/seedance-2.0/image-to-video",
    "bytedance/seedance-2.0/reference-to-video",
    "bytedance/seedance-2.0/fast/text-to-video",
    "bytedance/seedance-2.0/fast/image-to-video",
    "bytedance/seedance-2.0/fast/reference-to-video",
    "bytedance/seedance-2.5/text-to-video",
    "bytedance/seedance-2.5/image-to-video",
    "bytedance/seedance-2.5/reference-to-video",
    "alibaba/wan-3.0/text-to-video",
    "alibaba/wan-3.0/image-to-video",
    "alibaba/wan-3.0/reference-to-video",
    "alibaba/wan-3.0-prime/text-to-video",
    "alibaba/wan-3.0-prime/image-to-video",
    "alibaba/wan-3.0-prime/reference-to-video",
    "fal-ai/wan/v2.7/text-to-video",
    "fal-ai/wan/v2.7/image-to-video",
    "fal-ai/wan/v2.7/reference-to-video",
    "fal-ai/wan/v2.7/edit-video",
    "fal-ai/kling-video/v3/pro/text-to-video",
    "fal-ai/kling-video/v3/pro/image-to-video",
    "fal-ai/kling-video/v3/standard/text-to-video",
    "fal-ai/kling-video/v3/standard/image-to-video",
    "fal-ai/kling-video/o3/4k/text-to-video",
    "fal-ai/kling-video/o3/4k/image-to-video",
    "fal-ai/kling-video/o3/4k/reference-to-video",
    "fal-ai/veo3.1",
    "fal-ai/veo3.1/image-to-video",
    "lightricks/ltx-2.5/image-to-video/pro",
    "lightricks/ltx-2.5/image-to-video/fast",
    "xai/grok-imagine-video/image-to-video",
    "xai/grok-imagine-video/reference-to-video",
    "xai/grok-imagine-video/v1.5/reference-to-video",
    "xai/grok-imagine-video/extend-video",
    "xai/grok-imagine-video/edit-video",
    "minimax/music-3",
    "topaz/upscale/image/precision",
    "topaz/upscale/video/precision",
    "meshy/v7/image-to-3d",
    "bytedance/seedream/v5/pro/layerize",
    "minimax/h3/text-to-video",
    "minimax/h3/image-to-video",
    "minimax/h3/reference-to-video",
    "bytedance/seedream/v5/pro/text-to-image",
    "bytedance/seedream/v5/pro/edit",
    "google/gemini-omni-flash",
    "google/gemini-omni-flash/edit",
    "google/gemini-omni-flash/image-to-video",
    "google/gemini-omni-flash/reference-to-video",
  ];

  it("covers every REQ-001 endpoint statically or on the dynamic list", () => {
    const dynamic: readonly string[] = FAL_DYNAMIC_PRICING_ENDPOINTS;
    expect(REQ_001_ENDPOINTS).toHaveLength(49);
    for (const endpoint of REQ_001_ENDPOINTS) {
      expect(endpoint in FAL_ENDPOINT_REQUEST_SCHEMAS, endpoint).toBe(true);
      const priced = endpoint in falPricing;
      const isDynamic = dynamic.includes(endpoint);
      expect(priced || isDynamic, endpoint).toBe(true);
      expect(priced && isDynamic, endpoint).toBe(false);
    }
  });

  it("leaves no registered fal endpoint silently unpriced", () => {
    const dynamic: readonly string[] = FAL_DYNAMIC_PRICING_ENDPOINTS;
    const unpriced = Object.keys(FAL_ENDPOINT_REQUEST_SCHEMAS).filter(
      (endpoint) => !(endpoint in falPricing) && !dynamic.includes(endpoint)
    );
    expect(unpriced).toEqual([]);
  });

  it.each([
    { keyterms: undefined, usd: 0.008, rate: 0.008 / 60 },
    { keyterms: ["ApiCity"], usd: 0.0104, rate: (0.008 * 1.3) / 60 },
  ])(
    "prices one minute of Scribe V2 with keyterms=$keyterms",
    ({ keyterms, usd, rate }) => {
      const result = computeEstimate({
        provider: "fal",
        endpoint: "fal-ai/elevenlabs/speech-to-text/scribe-v2",
        payload: {
          audio_url: "https://example.com/audio.mp3",
          ...(keyterms ? { keyterms } : {}),
        },
        costHints: { durationSeconds: 60 },
      });

      expect(result.usd).toBeCloseTo(usd, 10);
      expect(result.breakdown).toEqual({
        units: 60,
        unit: "seconds",
        perUnitUsd: rate,
      });
      expect(result.warnings).toEqual([]);
    }
  );

  describe("Grok video extend", () => {
    const endpoint = "xai/grok-imagine-video/extend-video";
    const payload = { prompt: "p", video_url: "u", duration: 4 };
    const estimate = (
      costHints?: CostHints,
      body: Record<string, unknown> = payload
    ) =>
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: body,
        ...(costHints ? { costHints } : {}),
      });

    it.each([
      ["no hints", undefined],
      ["no source length", { inputResolution: "480p" }],
      ["no source resolution", { inputDurationSeconds: 8 }],
      ["a zero length", { inputDurationSeconds: 0, inputResolution: "480p" }],
      [
        "a negative length",
        { inputDurationSeconds: -8, inputResolution: "480p" },
      ],
      [
        "a resolution with no rate",
        { inputDurationSeconds: 8, inputResolution: "1080p" },
      ],
      [
        "a resolution inherited from Object.prototype",
        { inputDurationSeconds: 8, inputResolution: "constructor" },
      ],
    ])("fails closed on %s, naming both hints", (_name, costHints) => {
      const result = estimate(costHints);

      expect(result.usd).toBe(0);
      expect(result.breakdown).toEqual({});
      expect(result.warnings).toHaveLength(1);
      expect(result.warnings[0]).toContain("costHints.inputDurationSeconds");
      expect(result.warnings[0]).toContain("costHints.inputResolution");
    });
  });

  it("prices audio-tiered families (kling v3, veo 3.1)", () => {
    expect(
      est("fal-ai/kling-video/v3/pro/text-to-video", {
        prompt: "p",
        duration: "5",
        generate_audio: false,
      }).usd
    ).toBeCloseTo(0.56, 10);

    // generate_audio defaults to true (the audio-on rate).
    expect(
      est("fal-ai/kling-video/v3/pro/image-to-video", {
        prompt: "p",
        start_image_url: "u",
        duration: "5",
      }).usd
    ).toBeCloseTo(0.84, 10);

    expect(
      est("fal-ai/kling-video/v3/standard/text-to-video", {
        prompt: "p",
        duration: "10",
        generate_audio: true,
      }).usd
    ).toBeCloseTo(1.26, 10);

    // Standard image-to-video, audio left at its default: $0.126/s.
    expect(
      est("fal-ai/kling-video/v3/standard/image-to-video", {
        prompt: "p",
        start_image_url: "u",
        duration: "5",
      }).usd
    ).toBeCloseTo(0.63, 10);

    expect(
      est("fal-ai/veo3.1", {
        prompt: "p",
        duration: "6s",
        resolution: "4k",
        generate_audio: true,
      }).usd
    ).toBeCloseTo(3.6, 10);

    // Veo defaults: "8s", 720p, audio on.
    expect(
      est("fal-ai/veo3.1/image-to-video", { prompt: "p", image_url: "u" }).usd
    ).toBeCloseTo(3.2, 10);

    expect(
      est("fal-ai/veo3.1", {
        prompt: "p",
        duration: "4s",
        resolution: "1080p",
        generate_audio: false,
      }).usd
    ).toBeCloseTo(0.8, 10);
  });

  // Seedance 2.0, 2.0 Fast and 2.5 bill tokens of the delivered video:
  // ByteDance's published width x height for the resolution and aspect
  // ratio, times 24 x duration + 1 frames, / 1024. Reference clips add their
  // own frames at the output size, x 0.6. Twelve ids price locally; four stay
  // dynamic (planning ac-0ay3v4 for ac-j3d6ki.3). Every expected number is a
  // literal worked from that formula, never through the code under test.
  const seedanceRecorded = {
    prompt: "p",
    resolution: "480p",
    duration: "4",
    aspect_ratio: "1:1",
    generate_audio: false,
  };
  const seedanceReference = {
    ...seedanceRecorded,
    image_urls: ["u"],
    video_urls: ["u"],
  };
  const seedance = (
    endpoint: string,
    payload: Record<string, unknown>,
    costHints?: CostHints
  ) =>
    computeEstimate({
      provider: "fal",
      endpoint,
      payload,
      ...(costHints ? { costHints } : {}),
    });

  it("prices other Seedance sizes and lengths from the same formula", () => {
    const at = (
      endpoint: string,
      resolution: string,
      aspect_ratio: string,
      duration: string
    ) =>
      seedance(endpoint, {
        ...seedanceRecorded,
        resolution,
        aspect_ratio,
        duration,
      });
    const cases: Array<[string, string, string, string, number]> = [
      // 1280 x 720 x 121 / 1024 = 108,900 tokens at $0.014.
      ["bytedance/seedance-2.0/text-to-video", "720p", "16:9", "5", 1.5246],
      // 1920 x 1080 x 121 / 1024 = 245,025 tokens at $0.014.
      ["bytedance/seedance-2.0/text-to-video", "1080p", "16:9", "5", 3.43035],
      // 3840 x 2160 x 121 / 1024 = 980,100 tokens at $0.008.
      ["bytedance/seedance-2.0/text-to-video", "4k", "16:9", "5", 7.8408],
      // 720 x 1280 x 121 / 1024 = 108,900 tokens at $0.0112.
      [
        "bytedance/seedance-2.0/fast/text-to-video",
        "720p",
        "9:16",
        "5",
        1.21968,
      ],
      // 864 x 496 x 361 / 1024 = 151,078.5 tokens at $0.0112.
      [
        "bytedance/seedance-2.0/fast/text-to-video",
        "480p",
        "16:9",
        "15",
        1.6920792,
      ],
      // 2.5's own 480p 16:9 cell, 854 x 480: 48,437.8125 tokens at $0.0214.
      [
        "bytedance/seedance-2.5/text-to-video",
        "480p",
        "16:9",
        "5",
        1.0365691875,
      ],
      // 245,025 tokens at 2.5's billed 1080p $0.0234116 (0.0214 x 1.094).
      [
        "bytedance/seedance-2.5/text-to-video",
        "1080p",
        "16:9",
        "5",
        5.73642729,
      ],
      // 1112 x 834 x 721 / 1024 = 652,989.421875 tokens at $0.0214.
      [
        "bytedance/seedance-2.5/text-to-video",
        "720p",
        "4:3",
        "30",
        13.973973628125,
      ],
      // 2206 x 946 x 97 / 1024 = 197,682.58984375 tokens at $0.0234116.
      [
        "bytedance/seedance-2.5/us/text-to-video",
        "1080p",
        "21:9",
        "4",
        4.628065720385937,
      ],
    ];
    for (const [endpoint, resolution, aspect, duration, usd] of cases) {
      const result = at(endpoint, resolution, aspect, duration);
      const label = `${endpoint} ${resolution} ${aspect} ${duration}`;
      expect(result.usd, label).toBeCloseTo(usd, 10);
      expect(result.warnings, label).toEqual([]);
    }

    // An omitted resolution is the documented default, 720p.
    expect(
      seedance("bytedance/seedance-2.0/text-to-video", {
        prompt: "p",
        duration: "5",
        aspect_ratio: "16:9",
        generate_audio: false,
      }).usd
    ).toBeCloseTo(1.5246, 10);

    // duration "auto" prices through costHints.durationSeconds.
    const auto = seedance(
      "bytedance/seedance-2.0/text-to-video",
      {
        ...seedanceRecorded,
        resolution: "720p",
        aspect_ratio: "16:9",
        duration: "auto",
      },
      { durationSeconds: 5 }
    );
    expect(auto.usd).toBeCloseTo(1.5246, 10);
    expect(auto.warnings).toEqual([]);

    // A 2.5 draft renders at 480p whatever resolution says.
    const draft = seedance("bytedance/seedance-2.5/text-to-video", {
      ...seedanceRecorded,
      resolution: "1080p",
      draft: true,
      aspect_ratio: "16:9",
      duration: "5",
    });
    expect(draft.usd).toBeCloseTo(1.0365691875, 10);
    expect(draft.warnings).toEqual([]);

    // So does the US 2.5 draft flag (queue OpenAPI read 2026-10-31):
    // 854 x 480 x 121 / 1024 = 48,437.8125 tokens at $0.0214.
    const usDraft = seedance("bytedance/seedance-2.5/us/text-to-video", {
      ...seedanceRecorded,
      resolution: "1080p",
      draft: true,
      aspect_ratio: "16:9",
      duration: "5",
    });
    expect(usDraft.usd).toBeCloseTo(1.0365691875, 10);
    expect(usDraft.warnings).toEqual([]);
    // A 1080p US reference draft prices like the recorded 480p reference call.
    // Without the flag, 1080p bills 0.6 x 1440 x 1440 x (96 + 97) / 1024 =
    // 234,495 tokens at $0.0234116.
    for (const [draftFlag, usd] of [
      [true, 0.991248],
      [false, 5.489903142],
    ] as const) {
      const usReferenceDraft = seedance(
        "bytedance/seedance-2.5/us/reference-to-video",
        { ...seedanceReference, resolution: "1080p", draft: draftFlag },
        { inputDurationSeconds: 4 }
      );
      expect(usReferenceDraft.usd, String(draftFlag)).toBeCloseTo(usd, 10);
      expect(usReferenceDraft.warnings, String(draftFlag)).toEqual([]);
    }

    // An images-only reference bills the output alone, without the 0.6.
    const imagesOnly = seedance("bytedance/seedance-2.5/reference-to-video", {
      ...seedanceRecorded,
      image_urls: ["u"],
    });
    expect(imagesOnly.usd).toBeCloseTo(0.83032, 10);
    expect(imagesOnly.warnings).toEqual([]);

    // Audio, bitrate, codec and an end frame never change the price.
    const base = seedance("bytedance/seedance-2.0/image-to-video", {
      ...seedanceRecorded,
      image_url: "u",
    }).usd;
    for (const extra of [
      { generate_audio: true },
      { generate_audio: undefined },
      { bitrate_mode: "high" },
      { bitrate_mode: "standard" },
      { codec: "H265" },
      { end_image_url: "u" },
    ]) {
      expect(
        seedance("bytedance/seedance-2.0/image-to-video", {
          ...seedanceRecorded,
          image_url: "u",
          ...extra,
        }).usd,
        JSON.stringify(extra)
      ).toBe(base);
    }
  });

  it("prices a completed Seedance 2.5 draft from its hints", () => {
    const endpoint = "bytedance/seedance-2.5/draft/complete";
    // 1920 x 1080 x 121 / 1024 = 245,025 tokens at the billed 1080p
    // $0.0234116 (0.0214 x 1.094).
    const plain = seedance(
      endpoint,
      { draft_id: "d" },
      { durationSeconds: 5, aspectRatio: "16:9" }
    );
    expect(plain.usd).toBeCloseTo(5.73642729, 10);
    expect(plain.warnings).toEqual([]);
    // A draft with a 4 s video input: 0.6 x 1920 x 1080 x (96 + 121) / 1024
    // = 263,655 tokens.
    const withVideo = seedance(
      endpoint,
      { draft_id: "d" },
      { durationSeconds: 5, aspectRatio: "16:9", inputDurationSeconds: 4 }
    );
    expect(withVideo.usd).toBeCloseTo(6.172585398, 10);
    expect(withVideo.warnings).toEqual([]);
  });

  it("fails closed when a Seedance request does not fix the output", () => {
    const failsWith = (
      label: string,
      result: ReturnType<typeof computeEstimate>,
      ...fragments: string[]
    ) => {
      expect(result.usd, label).toBe(0);
      expect(result.warnings, label).toHaveLength(1);
      for (const fragment of fragments) {
        expect(result.warnings[0], label).toContain(fragment);
      }
    };
    const t2v = "bytedance/seedance-2.0/text-to-video";

    failsWith(
      "aspect auto",
      seedance(t2v, { ...seedanceRecorded, aspect_ratio: "auto" }),
      'aspect_ratio "auto"'
    );
    failsWith(
      "aspect omitted",
      seedance(t2v, {
        prompt: "p",
        resolution: "480p",
        duration: "4",
        generate_audio: false,
      }),
      'aspect_ratio "auto"'
    );
    failsWith(
      "duration auto, no hint",
      seedance(t2v, { ...seedanceRecorded, duration: "auto" }),
      'duration "auto"',
      "costHints.durationSeconds"
    );
    failsWith(
      "duration auto, fractional hint",
      seedance(
        t2v,
        { ...seedanceRecorded, duration: "auto" },
        { durationSeconds: 4.5 }
      ),
      "costHints.durationSeconds"
    );
    failsWith(
      "reference clip, no hint",
      seedance("bytedance/seedance-2.5/reference-to-video", seedanceReference),
      "costHints.inputDurationSeconds"
    );
    failsWith(
      "reference clip under 4 s",
      seedance("bytedance/seedance-2.5/reference-to-video", seedanceReference, {
        inputDurationSeconds: 3,
      }),
      "costHints.inputDurationSeconds",
      "under 4 s"
    );
    for (const task of ["editing", "extension"]) {
      failsWith(
        `task ${task}`,
        seedance(
          "bytedance/seedance-2.5/reference-to-video",
          { ...seedanceReference, task },
          { inputDurationSeconds: 4 }
        ),
        `task '${task}'`
      );
    }
    for (const resolution of ["1080p", "4k"]) {
      failsWith(
        `2.0 US ${resolution}`,
        seedance("bytedance/seedance-2.0/us/text-to-video", {
          ...seedanceRecorded,
          resolution,
        }),
        `resolution '${resolution}' has no published rate`
      );
    }
    failsWith(
      "2.0 US reference without video",
      seedance("bytedance/seedance-2.0/us/reference-to-video", {
        ...seedanceRecorded,
        image_urls: ["u"],
      }),
      "only a request with video_urls"
    );
    failsWith(
      "draft completion, no aspect",
      seedance(
        "bytedance/seedance-2.5/draft/complete",
        { draft_id: "d" },
        { durationSeconds: 5 }
      ),
      "costHints.aspectRatio"
    );
    failsWith(
      "draft completion, auto aspect",
      seedance(
        "bytedance/seedance-2.5/draft/complete",
        { draft_id: "d" },
        { durationSeconds: 5, aspectRatio: "auto" }
      ),
      "costHints.aspectRatio"
    );
    failsWith(
      "draft completion, no duration",
      seedance(
        "bytedance/seedance-2.5/draft/complete",
        { draft_id: "d" },
        { aspectRatio: "16:9" }
      ),
      "costHints.durationSeconds"
    );
  });

  it("prices Wan 3.0 base, MiniMax H3 and Grok 1.5 reference from their cards", () => {
    // Cards read 2026-10-29. Omitted Wan resolution is 1080p ($0.20/s) and
    // omitted duration is 5. Omitted H3 resolution is 2K ($0.13/s).
    for (const endpoint of [
      "alibaba/wan-3.0/text-to-video",
      "alibaba/wan-3.0/image-to-video",
      "alibaba/wan-3.0/reference-to-video",
    ]) {
      const payload =
        endpoint === "alibaba/wan-3.0/image-to-video"
          ? { start_image_url: "https://example.com/cat.jpg" }
          : endpoint.endsWith("reference-to-video")
            ? { reference_image_urls: ["https://example.com/cat.jpg"] }
            : { prompt: "p" };
      const priced = est(endpoint, payload);
      expect(priced.usd, endpoint).toBeCloseTo(1, 10);
      expect(priced.rateAsOf, endpoint).toBe("2026-10-29");
      expect(priced.warnings, endpoint).toEqual([]);
    }
    expect(
      est("alibaba/wan-3.0/text-to-video", {
        prompt: "p",
        duration: 5,
        resolution: "480p",
      }).usd
    ).toBeCloseTo(0.25, 10);

    for (const endpoint of [
      "minimax/h3/text-to-video",
      "minimax/h3/image-to-video",
    ]) {
      const priced = est(endpoint, {
        prompt: "p",
        ...(endpoint.endsWith("image-to-video")
          ? { image_url: "https://example.com/cat.jpg" }
          : {}),
      });
      expect(priced.usd, endpoint).toBeCloseTo(0.65, 10);
      expect(priced.rateAsOf, endpoint).toBe("2026-10-29");
    }
    expect(
      est("minimax/h3/text-to-video", {
        prompt: "p",
        duration: 5,
        resolution: "4K",
      }).usd
    ).toBeCloseTo(0.8, 10);
    const h3Ref = "minimax/h3/reference-to-video";
    expect(est(h3Ref, { prompt: "p" }).usd).toBeCloseTo(0.65, 10);
    expect(
      est(h3Ref, {
        prompt: "p",
        reference_image_urls: ["a", "b", "c", "d", "e", "f"],
      }).usd
    ).toBeCloseTo(0.73, 10);
    const badImages = est(h3Ref, { prompt: "p", reference_image_urls: "a" });
    expect(badImages.usd).toBe(0);
    expect(badImages.warnings.length).toBeGreaterThan(0);

    // Default duration 8 at 480p, plus $0.01 per reference image. 1080p is
    // the sibling card, not this one.
    const grok = "xai/grok-imagine-video/v1.5/reference-to-video";
    const grokDefault = est(grok, {
      prompt: "p",
      reference_image_urls: ["https://example.com/cat.jpg"],
    });
    expect(grokDefault.usd).toBeCloseTo(0.65, 10);
    expect(grokDefault.rateAsOf).toBe("2026-10-29");
    expect(
      est(grok, {
        prompt: "p",
        duration: 5,
        resolution: "720p",
        reference_image_urls: ["a", "b"],
      }).usd
    ).toBeCloseTo(0.72, 10);
    const grok1080 = est(grok, {
      prompt: "p",
      resolution: "1080p",
      reference_image_urls: ["a"],
    });
    expect(grok1080.usd).toBe(0);
    expect(grok1080.warnings.join(" ")).toMatch(/no rate/);
  });

  it("warns instead of guessing when seconds are not derivable", () => {
    // Kling duration is a bare string upstream; non-digit strings warn.
    const kling = est("fal-ai/kling-video/v3/pro/text-to-video", {
      prompt: "p",
      duration: "5s",
    });
    expect(kling.usd).toBe(0);
    expect(kling.warnings.join(" ")).toMatch(/could not derive units/);

    // wan edit-video duration defaults to 0 = "match the source video",
    // whose length is not in the payload.
    const wanEdit = est("fal-ai/wan/v2.7/edit-video", {
      prompt: "p",
      video_url: "u",
    });
    expect(wanEdit.usd).toBe(0);
    expect(wanEdit.warnings.join(" ")).toMatch(/could not derive units/);
    expect(
      est("fal-ai/wan/v2.7/edit-video", {
        prompt: "p",
        video_url: "u",
        duration: 8,
      }).usd
    ).toBeCloseTo(1.2, 10);
  });
});

// Static estimates for the REQ-002 edit/image endpoints (ac-h7kvm.7 WI-3).
// Rates were sourced from each endpoint's fal.ai page on 2026-07-22; the
// evidence table lives on bead ac-rx647.
describe("fal edit/image pricing estimates", () => {
  const estimate = (endpoint: string, payload: Record<string, unknown> = {}) =>
    computeEstimate({ provider: "fal" as const, endpoint, payload });

  // Every REQ-002 endpoint id must be a PRICING.fal key or on the documented
  // dynamic-path list — never silently absent, and never both.
  const REQ_002_ENDPOINTS = [
    "fal-ai/nano-banana-pro/edit",
    "fal-ai/nano-banana-2/edit",
    "google/nano-banana-2-lite",
    "google/nano-banana-lite/edit",
    "fal-ai/bytedance/seedream/v5/lite/edit",
    "fal-ai/wan/v2.7/text-to-image",
    "fal-ai/wan/v2.7/edit",
    "fal-ai/wan/v2.7/pro/text-to-image",
    "fal-ai/wan/v2.7/pro/edit",
    "xai/grok-imagine-image",
    "xai/grok-imagine-image/edit",
    "fal-ai/hunyuan-image/v3/instruct/edit",
    "fal-ai/qwen-image-edit",
    "fal-ai/gpt-image-1.5",
    "fal-ai/gpt-image-1.5/edit",
    "xai/grok-imagine-image/v2.0/edit",
    "xai/grok-imagine-image/v2.0/text-to-image",
  ];

  it("covers every REQ-002 endpoint statically or on the dynamic list", () => {
    const dynamic: readonly string[] = FAL_DYNAMIC_PRICING_ENDPOINTS;
    expect(REQ_002_ENDPOINTS).toHaveLength(17);
    for (const endpoint of REQ_002_ENDPOINTS) {
      const priced = endpoint in falPricing;
      const isDynamic = dynamic.includes(endpoint);
      expect(priced || isDynamic, endpoint).toBe(true);
      expect(priced && isDynamic, endpoint).toBe(false);
    }
  });

  it("counts wan text-to-image output from max_images", () => {
    // The Wan 2.7 t2i schemas define max_images, not num_images.
    const result = estimate("fal-ai/wan/v2.7/text-to-image", {
      prompt: "a cat",
      max_images: 3,
    });
    expect(result.usd).toBeCloseTo(0.09, 10); // 3 * 0.03
    expect(result.breakdown.units).toBe(3);

    const pro = estimate("fal-ai/wan/v2.7/pro/text-to-image", {
      prompt: "a cat",
    });
    expect(pro.usd).toBe(0.075); // defaults to 1 image
  });

  it("estimates the per-megapixel edit endpoints", () => {
    const hunyuan = estimate("fal-ai/hunyuan-image/v3/instruct/edit", {
      image_size: { width: 2048, height: 2048 },
    });
    // 2048*2048 = 4,194,304 px = exactly 4 megapixels of 1024x1024 px
    expect(hunyuan.usd).toBeCloseTo(0.36, 10);
    expect(hunyuan.breakdown).toEqual({
      units: 4,
      unit: "megapixels",
      perUnitUsd: 0.09,
    });

    const qwen = estimate("fal-ai/qwen-image-edit", {
      image_size: "square_hd",
      num_images: 2,
    });
    // 1024x1024 is exactly 1 megapixel per image, 2 images.
    expect(qwen.usd).toBeCloseTo(0.06, 10);
    expect(qwen.breakdown.units).toBe(2);
  });

  // ac-hntqm6: fal counts a megapixel as 1024x1024 = 1,048,576 px. The three
  // card-stated endpoints round each image up; usd = units x the card rate.
  it.each([
    ["square_hd", "square_hd", 1, 1],
    ["1024x1024", { width: 1024, height: 1024 }, 1, 1],
    ["1000x1000", { width: 1000, height: 1000 }, 1, 1],
    ["1024x1040", { width: 1024, height: 1040 }, 1, 2],
    ["1920x1080", { width: 1920, height: 1080 }, 1, 2],
    ["1448x1448", { width: 1448, height: 1448 }, 1, 2],
    ["2048x2048", { width: 2048, height: 2048 }, 1, 4],
    ["2048x2064", { width: 2048, height: 2064 }, 1, 5],
    ["square_hd x2", "square_hd", 2, 2],
    ["1920x1080 x4", { width: 1920, height: 1080 }, 4, 8],
  ] as const)(
    "rounds %s up to whole 1024x1024 megapixels per image",
    (_label, image_size, num_images, units) => {
      for (const [endpoint, rate] of [
        ["fal-ai/flux/dev", 0.025],
        ["fal-ai/flux/schnell", 0.003],
        ["fal-ai/qwen-image", 0.02],
      ] as const) {
        const result = estimate(endpoint, {
          prompt: "x",
          image_size,
          num_images,
        });
        expect(result.breakdown, endpoint).toEqual({
          units,
          unit: "megapixels",
          perUnitUsd: rate,
        });
        expect(result.usd, endpoint).toBeCloseTo(units * rate, 10);
        expect(result.rateAsOf, endpoint).toBe("2026-10-15");
        expect(result.warnings, endpoint).toEqual([]);
      }
    }
  );

  it.each([
    ["square", "square", "0.2500"],
    ["landscape_4_3", "landscape_4_3", "0.7500"],
    ["1000x1000", { width: 1000, height: 1000 }, "0.9537"],
    ["1024x1040", { width: 1024, height: 1040 }, "1.0156"],
    ["1920x1080", { width: 1920, height: 1080 }, "1.9775"],
  ] as const)(
    "warns on the partial-megapixel %s edit size instead of rounding",
    (_label, image_size, perImage) => {
      for (const endpoint of [
        "fal-ai/hunyuan-image/v3/instruct/edit",
        "fal-ai/qwen-image-edit",
      ]) {
        const result = estimate(endpoint, { image_size });
        expect(result.usd, endpoint).toBe(0);
        expect(result.warnings, endpoint).toEqual([
          `fal '${endpoint}': image_size is ${perImage} megapixels per image; fal publishes no rounding rule for this endpoint, so only whole-megapixel sizes are priced`,
        ]);
      }
    }
  );

  it("warns on hunyuan image_size omitted or 'auto' instead of guessing", () => {
    // image_size defaults to "auto" upstream, which has no fixed dimensions,
    // so the minimal valid payload — no image_size at all — must warn exactly
    // like the explicit spelling rather than fall back to 1 MP/image.
    for (const payload of [
      { prompt: "recolor", image_urls: ["https://example.com/a.png"] },
      { image_size: "auto" },
    ]) {
      const result = estimate("fal-ai/hunyuan-image/v3/instruct/edit", payload);
      expect(result.usd).toBe(0);
      expect(result.warnings).toContain(
        "fal 'fal-ai/hunyuan-image/v3/instruct/edit': could not derive units from payload (check duration / text)"
      );
    }
  });

  it("selects gpt-image-1.5 rates on the quality × size grid", () => {
    // fal defaults quality to high and generation image_size to 1024x1024.
    expect(estimate("fal-ai/gpt-image-1.5").usd).toBe(0.133);
    expect(
      estimate("fal-ai/gpt-image-1.5", {
        quality: "low",
        image_size: "1536x1024",
      }).usd
    ).toBe(0.013);
    expect(
      estimate("fal-ai/gpt-image-1.5", {
        quality: "medium",
        image_size: "1024x1536",
      }).usd
    ).toBe(0.051);
    expect(estimate("fal-ai/gpt-image-1.5", { num_images: 2 }).usd).toBeCloseTo(
      0.266,
      10
    );
    expect(
      estimate("fal-ai/gpt-image-1.5/edit", {
        quality: "low",
        image_size: "1024x1024",
      }).usd
    ).toBe(0.009);
  });

  it("keeps every dynamic-priced endpoint out of both registries", () => {
    // alibaba/qwen-image-3/text-to-image and its /edit sibling are
    // compute-second-metered — the model page states 1K/2K tier rates but
    // publishes no image_size-to-tier selector, and the pricing API reports one
    // flat compute-second price with no tier at all (ac-kjdp0j);
    // blackforestlabs/flux-video-upscale depends on delivered output metadata;
    // google/nano-banana-2-lite and google/nano-banana-lite/edit are
    // token-metered without a published tokens-per-image constant;
    // xai/grok-imagine-image/v2.0/edit and text-to-image are
    // compute-second-metered; bytedance/seedream/v5/pro/edit bills a bare
    // "units" unit whose quantity no request field determines — a recorded
    // 1024x1024 `square_hd` call with num_images 1 and one (free) input image
    // was billed 2 units (USD 0.135), not the 1 unit every statically priced
    // per-image fal endpoint bills; bytedance/seedream/v5/pro/layerize is
    // compute-second-metered too, and the layer count it returns is the model's
    // choice rather than a request field;
    // bytedance/seedream/v5/pro/text-to-image bills a bare "units" unit whose
    // quantity no request field determines — a recorded 1024x1024 `square_hd`
    // call with num_images 1 was billed 2 units (USD 0.135), not the 1 unit
    // every statically priced per-image fal endpoint bills;
    // google/gemini-omni-flash is token-metered, and its page's "approximately
    // $0.125 per second" 720p figure predicts USD 0.375 for the recorded
    // duration-3 call that actually billed USD 0.382914;
    // google/gemini-omni-flash/edit is token-metered on a source video whose
    // length no request field carries; google/gemini-omni-flash/image-to-video
    // is token-metered over an input image and prompt whose token counts no
    // request field carries; google/gemini-omni-flash/reference-to-video is
    // token-metered over reference images and a prompt whose token counts no
    // request field carries; lightricks/ltx-2.5/image-to-video/fast is
    // compute-second-metered too, and its payload `duration` may be "auto", so
    // it does not even fix the OUTPUT length at request time;
    // lightricks/ltx-2.5/image-to-video/pro is compute-second-metered too, and
    // its payload `duration` may be "auto", so it does not even fix the OUTPUT
    // length at request time; meshy/v7/image-to-3d is compute-second-metered
    // too — its request only sizes the mesh and toggles generation stages, and
    // upstream publishes no seconds-per-unit constant for any of them
    // (ac-yhn0aq); minimax/music-3 is compute-second-metered too — its `duration`
    // is an upper bound on OUTPUT seconds the model may undershoot, not the
    // wall-clock GPU seconds fal bills; topaz/upscale/image/precision bills on
    // OUTPUT area ($0.08 per 24 megapixels of output) and the request carries
    // only `image_url`, so the source dimensions the area depends on are not a
    // request field; topaz/upscale/video/precision bills on the DELIVERED video
    // ($0.10 per 10 seconds of output at 720p, more at 1080p and 4K), and
    // output resolution, duration and frame rate are all properties of the
    // source clip rather than request fields.
    // Mirelo SFX 2.0 text-to-audio, video-to-audio
    // and video-to-video each bill 2 units for a 1.5-second sample,
    // contradicting the card's seconds formula. Mureka instrumental billed 2
    // units ($0.015) for a mureka-7.6 request its card prices at $0.045.
    // Mureka podcast bills output minutes that no request field fixes. Nano
    // Banana 2.1 bills prompt, thinking and image tokens that no request field
    // fixes. Kandinsky 6.0 VSR bills output megapixels per output frame, set by
    // the source clip and the model rather than a request field. Kandinsky
    // 6.0 Lite text-to-video and image-to-video each billed 0.5011 units
    // ($0.0802 and $0.0852) for a four-step clip their cards price at half a
    // unit ($0.08 and $0.085), and Kandinsky 6.0 Pro text-to-video and
    // image-to-video each billed 0.1756 units ($0.2371 and $0.2458) for an
    // eight-step clip their cards price at $0.24 and $0.25. FLUX.2 Flex billed
    // 0.834 processed megapixels ($0.0417) for a 1024x768 image its card
    // rounds up to one megapixel ($0.05). FLUX 3 Action SO-101 bills compute
    // seconds that no request field fixes. Grok Voice bills seconds whose
    // meaning is unpublished and which differ from input/reply duration.
    // Three Seedance ids stay. 2.0 and 2.0 Fast reference-to-video are
    // unrecorded, and the one 2.0-series reference recording (2.0 US)
    // divides by 1000 where the card says 1024. 2.5 Flash
    // image-to-video follows the input image's aspect, which no request field
    // sizes (ac-j3d6ki.3). Reframe-video also bills generated overlap. HeyGen
    // digital twins bill whole output seconds that the spoken script sets
    // (ac-7wb7u7). All use fal's pricing-estimate API.
    expect(FAL_DYNAMIC_PRICING_ENDPOINTS).toEqual([
      "alibaba/qwen-image-3/edit",
      "alibaba/qwen-image-3/text-to-image",
      "blackforestlabs/flux-3/klein/base/edit-image/lora",
      "blackforestlabs/flux-3/klein/base/text-to-image/lora",
      "blackforestlabs/flux-3/klein/base/trainer/edit",
      "blackforestlabs/flux-3/klein/edit-image",
      "blackforestlabs/flux-3/klein/edit-image/lora",
      "blackforestlabs/flux-3/klein/text-to-image",
      "blackforestlabs/flux-3/klein/text-to-image/lora",
      "blackforestlabs/flux-video-upscale",
      "bytedance/seedance-2.0/fast/reference-to-video",
      "bytedance/seedance-2.0/reference-to-video",
      "bytedance/seedance-2.5/flash/image-to-video",
      "bytedance/seedream/v5/pro/edit",
      "bytedance/seedream/v5/pro/layerize",
      "bytedance/seedream/v5/pro/text-to-image",
      "fal-ai/flux-2-flex",
      "fal-ai/flux-3-action/so101",
      "fal-ai/heygen/avatar3/digital-twin",
      "fal-ai/heygen/avatar4/digital-twin",
      "fal-ai/heygen/avatar4/image-to-video",
      "fal-ai/heygen/avatar5/digital-twin",
      "fal-ai/heygen/v2/translate/precision",
      "fal-ai/heygen/v2/translate/speed",
      "fal-ai/heygen/v2/video-agent",
      "fal-ai/heygen/v3/filler-word-removal",
      "fal-ai/heygen/v3/lipsync/precision",
      "fal-ai/heygen/v3/lipsync/speed",
      "fal-ai/heygen/v3/video-agent",
      "fal-ai/kandinsky6-lite/image-to-video",
      "fal-ai/kandinsky6-lite/text-to-video",
      "fal-ai/kandinsky6-pro/image-to-video",
      "fal-ai/kandinsky6-pro/text-to-video",
      "fal-ai/kandinsky6-vsr",
      "fal-ai/kandinsky6-vsr/lite",
      "google/gemini-omni-flash",
      "google/gemini-omni-flash/edit",
      "google/gemini-omni-flash/image-to-video",
      "google/gemini-omni-flash/reference-to-video",
      "google/gemini-omni-flash/v1.1/edit",
      "google/gemini-omni-flash/v1.1/image-to-video",
      "google/gemini-omni-flash/v1.1/reference-to-video",
      "google/gemini-omni-flash/v1.1/text-to-video",
      "google/gemini-omni-flash/v1.2/edit",
      "google/gemini-omni-flash/v1.2/extend",
      "google/gemini-omni-flash/v1.2/image-to-video",
      "google/gemini-omni-flash/v1.2/reference-to-video",
      "google/gemini-omni-flash/v1.2/text-to-video",
      "google/gemini-omni-flash/v1.2/upscale",
      "google/nano-banana-2-lite",
      "google/nano-banana-2.1",
      "google/nano-banana-2.1/edit",
      "google/nano-banana-3",
      "google/nano-banana-3/dense-perception",
      "google/nano-banana-3/edit",
      "google/nano-banana-3/layer-decomposition",
      "google/nano-banana-3/segment",
      "google/nano-banana-3/svg-layering",
      "google/nano-banana-3/upsample",
      "google/nano-banana-3/video-to-image",
      "google/nano-banana-lite/edit",
      "lightricks/ltx-2.5/image-to-video/fast",
      "lightricks/ltx-2.5/image-to-video/pro",
      "luma/agent/ray/v3.2/reframe",
      "luma/agent/ray/v3.2/text-to-video",
      "meshy/v7/image-to-3d",
      "microsoft/mai-image-2.5-pro",
      "microsoft/mai-image-2.5-pro/edit",
      "microsoft/mai-image-2.7/edit",
      "microsoft/mai-image-2.7/flash/edit",
      "microsoft/mai-image-2.7/flash/text-to-image",
      "microsoft/mai-image-2.7/text-to-image",
      "minimax/h3-max-turbo/reference-to-video",
      "minimax/h3-max/3d-to-video",
      "minimax/h3-max/extend-video",
      "minimax/h3-max/insert-video",
      "minimax/h3-max/lip-sync/image-to-video",
      "minimax/h3-max/reference-to-video",
      "minimax/h3-max/reframe-video",
      "minimax/music-3",
      "mirelo-ai/sfx2.0/text-to-audio",
      "mirelo-ai/sfx2.0/video-to-audio",
      "mirelo-ai/sfx2.0/video-to-video",
      "mureka/api/generate/instrumental",
      "mureka/api/generate/podcast",
      "openai/gpt-image-2",
      "openai/gpt-image-2/edit",
      "openai/gpt-image-2.5/flare/edit",
      "openai/gpt-image-2.5/flare/text-to-image",
      "openai/gpt-image-2.5/sunburst/edit",
      "openai/gpt-image-2.5/sunburst/text-to-image",
      "openai/gpt-image-2.6/flare/edit",
      "openai/gpt-image-2.6/flare/text-to-image",
      "openai/gpt-image-2.6/sunburst/edit",
      "openai/gpt-image-2.6/sunburst/text-to-image",
      "openrouter/router/decisions",
      "topaz/upscale/image/precision",
      "topaz/upscale/video/precision",
      "xai/grok-imagine-image/v2.0/edit",
      "xai/grok-imagine-image/v2.0/text-to-image",
      "xai/grok-voice",
    ]);
    for (const endpoint of FAL_DYNAMIC_PRICING_ENDPOINTS) {
      expect(falPricing[endpoint], endpoint).toBeUndefined();
      expect(
        (MODEL_SLUGS.fal as Record<string, string>)[endpoint],
        endpoint
      ).toBeUndefined();
      const result = estimate(endpoint, { prompt: "a cat" });
      expect(result.usd).toBe(0);
      // The warning names fal's estimate API rather than reporting a lookup
      // miss; the wording itself is pinned by the case above (ac-nz65nc).
      expect(result.warnings[0], endpoint).toContain("models/pricing/estimate");
    }
  });
});
