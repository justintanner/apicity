import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { computeEstimate, estimateEndpoint } from "@apicity/cost";
import type { HarEntry } from "../har-data";

describe("Nunchux Wan 3.0 video pricing", () => {
  const quote = (
    payload: Record<string, unknown>,
    inputDurationSeconds?: number
  ) =>
    computeEstimate({
      provider: "nunchux",
      payload,
      costHints: { inputDurationSeconds },
    });
  it("prices the recorded Wan 2.7 edit from the source clip's length", () => {
    const edit = JSON.parse(
      (
        JSON.parse(
          readFileSync(
            "tests/recordings/nunchux_350094952/wan-2-7-video-edit_1170098627/recording.har",
            "utf8"
          )
        ) as {
          log: { entries: HarEntry[] };
        }
      ).log.entries[0]!.request.postData!.text!
    ) as Record<string, unknown>;
    // Output 2 s plus the 3 s source billed up to the output length: 4 s.
    expect(quote(edit, 3)).toMatchObject({ warnings: [] });
    expect(quote(edit, 3).usd).toBeCloseTo(0.4, 9);
    // Without a duration the output follows the source: 3 + 3 seconds.
    expect(
      quote({ ...edit, parameters: { resolution: "720P" } }, 3).usd
    ).toBeCloseTo(0.6, 9);
    // The source bills at most 10 seconds; 1080P is the default tier.
    expect(
      quote({ ...edit, parameters: { duration: 10 } }, 12).usd
    ).toBeCloseTo(3, 9);
    for (const seconds of [undefined, 0, -1, NaN]) {
      const estimate = quote(edit, seconds);
      expect(estimate.usd).toBe(0);
      expect(estimate.warnings.join(" ")).toContain(
        "costHints.inputDurationSeconds"
      );
    }
    for (const parameters of [{ resolution: "480P" }, { duration: 11 }]) {
      const estimate = quote({ ...edit, parameters }, 3);
      expect(estimate.usd).toBe(0);
      expect(estimate.warnings.length).toBeGreaterThan(0);
    }
  });
  it("prices the recorded HappyHorse 1.0 edit from the source clip's length", () => {
    const edit = JSON.parse(
      (
        JSON.parse(
          readFileSync(
            "tests/recordings/nunchux_350094952/happyhorse-1-0-video-edit_3156347330/recording.har",
            "utf8"
          )
        ) as {
          log: { entries: HarEntry[] };
        }
      ).log.entries[0]!.request.postData!.text!
    ) as Record<string, unknown>;
    // 3 s out plus the 3 s source at 720P: 6 s.
    expect(quote(edit, 3)).toMatchObject({ warnings: [] });
    expect(quote(edit, 3).usd).toBeCloseTo(0.84, 9);
    // The source bills at most 15 seconds; 1080P is the default tier.
    expect(quote({ ...edit, parameters: { duration: 5 } }, 20).usd).toBeCloseTo(
      4.8,
      9
    );
    for (const seconds of [undefined, 0, -1, NaN]) {
      const estimate = quote(edit, seconds);
      expect(estimate.usd).toBe(0);
      expect(estimate.warnings.join(" ")).toContain(
        "costHints.inputDurationSeconds"
      );
    }
    for (const parameters of [{ resolution: "480P" }, { duration: 2 }]) {
      const estimate = quote({ ...edit, parameters }, 3);
      expect(estimate.usd).toBe(0);
      expect(estimate.warnings.length).toBeGreaterThan(0);
    }
  });
});

describe("Nunchux Wan 3.0 Prime pricing", () => {
  // Both feeds' Wan 3.0 and Prime rows, read 2026-11-30.
  const pin = JSON.parse(
    readFileSync(
      "tests/fixtures/nunchux-evidence/nunchux-wan-3-0-prime-2026-11-30.json",
      "utf8"
    )
  ) as {
    creditValueUsd: number;
    feeds: Record<
      string,
      Record<
        string,
        {
          prices: { unit: string; basis: string; credits: number }[];
          input_video_billed?: boolean;
          max_billable_input_video_seconds?: number;
        }
      >
    >;
  };
  const quote = (
    model: string,
    parameters?: Record<string, unknown>,
    mediaTypes: string[] = [],
    inputDurationSeconds?: number
  ) =>
    estimateEndpoint({
      provider: "nunchux",
      method: "POST",
      dotPath: "v1.alibaba.services.aigc.videoGeneration.videoSynthesis",
      payload: {
        model,
        parameters,
        input: {
          prompt: "Video 1 walks",
          media: mediaTypes.map((type) => ({
            type,
            url: "https://example.com/ref",
          })),
        },
      },
      costHints: { inputDurationSeconds },
    });

  it("lists the same Wan 3.0 prices in both feeds", () => {
    // The keyed feed adds entrypoint and access; the billing fields match.
    const billing = (feed: (typeof pin.feeds)[string]) =>
      Object.fromEntries(
        Object.entries(feed).map(([model, row]) => [
          model,
          [
            row.prices,
            row.input_video_billed,
            row.max_billable_input_video_seconds,
          ],
        ])
      );
    const [publicFeed, keyedFeed] = Object.values(pin.feeds);
    expect(Object.keys(pin.feeds)).toHaveLength(2);
    expect(billing(keyedFeed!)).toEqual(billing(publicFeed!));
  });

  it("prices the Prime default at 5 seconds of 1080P and refuses off-grid controls", () => {
    expect(quote("wan3.0-video-prime").usd).toBeCloseTo(1.4, 9);
    for (const parameters of [
      { resolution: "540P" },
      { duration: 1 },
      { duration: 31 },
      { duration: 2.5 },
    ]) {
      const estimate = quote("wan3.0-video-prime", parameters);
      expect(estimate.status).not.toBe("priced");
      expect(estimate.usd).toBe(0);
    }
  });

  it("bills Prime reference video at the output rate up to the published cap", () => {
    const model = "wan3.0-video-prime";
    const row = pin.feeds["https://api.nunchux.com/pricing"]![model]!;
    expect(row.input_video_billed).toBe(true);
    expect(row.max_billable_input_video_seconds).toBe(15);
    const params = { resolution: "720P", duration: 5 };
    const media = ["reference_video", "reference_image", "reference_audio"];
    // 5 s output plus 8 s input at $0.14: 13 s.
    expect(quote(model, params, media, 8).usd).toBeCloseTo(1.82, 9);
    // The input bills at most 15 seconds: 20 s.
    expect(quote(model, params, media, 20).usd).toBeCloseTo(2.8, 9);
    // Images and audio alone bill the output only.
    expect(
      quote(model, params, ["reference_image", "reference_audio"]).usd
    ).toBeCloseTo(0.7, 9);
    const missing = quote(model, params, media);
    expect(missing.status).not.toBe("priced");
    expect(missing.warnings.join(" ")).toContain(
      "costHints.inputDurationSeconds"
    );
    // Input plus output past 30 seconds is refused.
    expect(
      quote(model, { ...params, duration: 20 }, media, 12).status
    ).not.toBe("priced");
  });
});

describe("Nunchux HappyHorse generation pricing", () => {
  const quote = (model: string, parameters?: Record<string, unknown>) =>
    computeEstimate({
      provider: "nunchux",
      payload: {
        model,
        input: { prompt: "a fox trotting through a snowy forest at dawn" },
        ...(parameters ? { parameters } : {}),
      },
    });
  it("defaults to 1080P for 5 seconds", () => {
    expect(quote("happyhorse-1.1-t2v").usd).toBeCloseTo(0.9, 9);
    expect(quote("happyhorse-1.0-r2v").usd).toBeCloseTo(1.2, 9);
  });
  it("fails closed off the published grid", () => {
    for (const [model, parameters] of [
      ["happyhorse-1.0-t2v", { resolution: "480P" }],
      ["happyhorse-1.1-i2v", { duration: 2 }],
      ["happyhorse-1.1-i2v", { duration: 16 }],
      ["happyhorse-1.0-i2v", { duration: 4.5 }],
    ] as const) {
      const estimate = quote(model, parameters);
      expect(estimate.usd, `${model} ${JSON.stringify(parameters)}`).toBe(0);
      expect(estimate.warnings.length).toBeGreaterThan(0);
    }
  });
});

describe("Nunchux Seedance 2.5 pricing", () => {
  const har = JSON.parse(
    readFileSync(
      "tests/recordings/nunchux_350094952/seedance-2-5-text-to-video_3674644594/recording.har",
      "utf8"
    )
  ) as { log: { entries: HarEntry[] } };
  const body = JSON.parse(
    har.log.entries[0]!.request.postData!.text!
  ) as Record<string, unknown>;
  it("requires the input frame shape and uses the default 720p resolution", () => {
    const payload = {
      ...body,
      content: [
        { type: "text", text: "Animate this frame." },
        {
          type: "image_url",
          role: "first_frame",
          image_url: { url: "https://example.com/frame.jpg" },
        },
      ],
      resolution: undefined,
    };
    expect(
      computeEstimate({ provider: "nunchux", payload }).warnings.join(" ")
    ).toContain("costHints.aspectRatio");
    expect(
      computeEstimate({
        provider: "nunchux",
        payload,
        costHints: { aspectRatio: "1:1" },
      }).usd
    ).toBeCloseTo((87300 * 10.7) / 1e6, 9);
  });
  it("prices the recorded first-frame render with its reported output ratio", () => {
    const har = JSON.parse(
      readFileSync(
        "tests/recordings/nunchux_350094952/seedance-2-5-image-to-video_3270814726/recording.har",
        "utf8"
      )
    ) as { log: { entries: HarEntry[] } };
    const payload = JSON.parse(
      har.log.entries[0]!.request.postData!.text!
    ) as Record<string, unknown>;
    const receipt = JSON.parse(
      har.log.entries.at(-1)!.response.content.text!
    ) as { ratio: string; usage: { completion_tokens: number } };
    expect(receipt).toMatchObject({
      ratio: "281:374",
      usage: { completion_tokens: 39820 },
    });
    const request = { provider: "nunchux" as const, payload };
    const estimate = computeEstimate({
      ...request,
      costHints: { aspectRatio: receipt.ratio },
    });
    expect(estimate.warnings).toEqual([]);
    expect(estimate.usd).toBeCloseTo(
      (receipt.usage.completion_tokens * 10.7) / 1e6,
      9
    );
    const missing = computeEstimate(request);
    expect(missing.usd).toBe(0);
    expect(missing.warnings.join(" ")).toContain("costHints.aspectRatio");
    expect(
      computeEstimate({
        ...request,
        payload: { ...payload, resolution: "720p" },
        costHints: { aspectRatio: receipt.ratio },
      }).usd
    ).toBe(0);
  });
});

describe("Nunchux Seedance 2.0 pricing", () => {
  const har = JSON.parse(
    readFileSync(
      "tests/recordings/nunchux_350094952/seedance-2-0-image-to-video_3582590595/recording.har",
      "utf8"
    )
  ) as { log: { entries: HarEntry[] } };
  const payload = JSON.parse(
    har.log.entries[0]!.request.postData!.text!
  ) as Record<string, unknown>;
  const request = { provider: "nunchux" as const, payload };

  it.each([
    ["720p", 87300, 7, 173700, 4.3],
    ["1080p", 196425, 7.7, 390825, 4.7],
  ] as const)(
    "selects the %s rates with and without reference video",
    (resolution, tokens, rate, withInput, videoRate) => {
      const plain = {
        ...payload,
        resolution,
        content: [{ type: "text", text: "A still camera." }],
      };
      expect(computeEstimate({ ...request, payload: plain }).usd).toBeCloseTo(
        (tokens * rate) / 1e6,
        9
      );
      const reference = {
        ...plain,
        content: [
          ...plain.content,
          {
            type: "video_url",
            role: "reference_video",
            video_url: { url: "https://example.com/clip.mp4" },
          },
        ],
      };
      expect(
        computeEstimate({ ...request, payload: reference }).warnings.join(" ")
      ).toContain("costHints.inputDurationSeconds");
      expect(
        computeEstimate({
          ...request,
          payload: reference,
          costHints: { inputDurationSeconds: 4 },
        }).usd
      ).toBeCloseTo((withInput * videoRate) / 1e6, 9);
    }
  );

  it("rejects unpriced resolutions and unverified frame shapes", () => {
    for (const [resolution, aspectRatio] of [
      ["4k", "3:4"],
      ["480p", "281:374"],
    ] as const) {
      const estimate = computeEstimate({
        ...request,
        payload: { ...payload, resolution },
        costHints: { aspectRatio },
      });
      expect(estimate.usd).toBe(0);
      expect(estimate.warnings.length).toBeGreaterThan(0);
    }
  });
});

describe("Nunchux Seedance 2.5 Flash pricing", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/nunchux-evidence/nunchux-seedance-2-5-flash-2026-12-01.json",
      "utf8"
    )
  ) as {
    model: string;
    feeds: Record<
      string,
      {
        prices: {
          basis: string;
          credits: number;
          match: { resolution: string; video_input: boolean };
        }[];
      }
    >;
  };

  it("rejects unpublished tiers and out-of-range durations", () => {
    for (const invalid of [{ resolution: "1080p" }, { duration: 31 }]) {
      const est = computeEstimate({
        provider: "nunchux",
        payload: { model: evidence.model, duration: 4, ...invalid },
      });
      expect(est.usd).toBe(0);
      expect(est.warnings.length).toBeGreaterThan(0);
    }
  });
});

const har = JSON.parse(
  readFileSync(
    "tests/recordings/nunchux_350094952/nano-banana-2-1-text-to-image_903528036/recording.har",
    "utf8"
  )
) as { log: { entries: HarEntry[] } };
const payload = JSON.parse(
  har.log.entries[0]!.request.postData!.text!
) as Record<string, unknown>;
const quote = (response_format: Record<string, unknown>) =>
  computeEstimate({
    provider: "nunchux",
    payload: { ...payload, response_format },
  });

describe("Nunchux Nano Banana 2.1 pricing", () => {
  it("prices sizes independently and defaults to 4K", () => {
    expect(quote({ type: "image", image_size: "2K" }).usd).toBe(0.0504);
    expect(quote({ type: "image", image_size: "4K" }).usd).toBe(0.113);
    expect(quote({ type: "image" }).usd).toBe(0.113);
  });
});

describe("Nunchux Nano Banana 3 pricing", () => {
  const recorded = JSON.parse(
    (
      JSON.parse(
        readFileSync(
          "tests/recordings/nunchux_350094952/nano-banana-3-text-to-image_2647669525/recording.har",
          "utf8"
        )
      ) as { log: { entries: HarEntry[] } }
    ).log.entries[0]!.request.postData!.text!
  ) as Record<string, unknown>;
  const nb3 = (response_format: Record<string, unknown>) =>
    computeEstimate({
      provider: "nunchux",
      payload: { ...recorded, response_format },
    });
  it("prices the feed's 2K and 4K rows and bills an omitted size at 4K", () => {
    expect(nb3({ type: "image", image_size: "2K" }).usd).toBe(0.0504);
    expect(nb3({ type: "image", image_size: "4K" }).usd).toBe(0.113);
    expect(nb3({ type: "image" }).usd).toBe(0.113);
  });
});

describe("Nunchux MiniMax H3 pricing", () => {
  const body = JSON.parse(
    (
      JSON.parse(
        readFileSync(
          "tests/recordings/nunchux_350094952/minimax-h3-text-to-video_1104830590/recording.har",
          "utf8"
        )
      ) as {
        log: { entries: HarEntry[] };
      }
    ).log.entries[0]!.request.postData!.text!
  ) as Record<string, unknown>;
  const quote = (
    payload: Record<string, unknown>,
    inputDurationSeconds?: number
  ) =>
    computeEstimate({
      provider: "nunchux",
      payload,
      costHints: { inputDurationSeconds },
    });
  const text = (body.content as unknown[])[0];
  const video = {
    type: "video_url",
    role: "reference_video",
    video_url: { url: "https://example.com/v.mp4" },
  };
  it("bills reference video seconds at the output rate from the hint", () => {
    expect(quote({ ...body, content: [text, video] }, 5).usd).toBeCloseTo(
      0.72,
      9
    );
    for (const seconds of [undefined, 0, -1, NaN]) {
      const estimate = quote({ ...body, content: [text, video] }, seconds);
      expect(estimate.usd).toBe(0);
      expect(estimate.warnings.join(" ")).toContain(
        "costHints.inputDurationSeconds"
      );
    }
  });
  it("fails closed without a resolution or with an off-grid duration", () => {
    for (const payload of [
      { ...body, resolution: undefined },
      { ...body, duration: 3 },
      { ...body, duration: 16 },
    ]) {
      const estimate = quote(payload);
      expect(estimate.usd).toBe(0);
      expect(estimate.warnings.length).toBeGreaterThan(0);
    }
  });
});

describe("Nunchux GPT Image pricing", () => {
  const quote = (model: string, costHints?: Record<string, number>) =>
    computeEstimate({
      provider: "nunchux",
      payload: { model, prompt: "a red paper lantern" },
      costHints,
    });

  it("adds image-input tokens at $8 per million", () => {
    const estimate = quote("gpt-image-2.6-flare", {
      inputTokens: 150,
      imageInputTokens: 100,
      imageOutputTokens: 10,
    });
    expect(estimate.warnings).toEqual([]);
    expect(estimate.usd).toBeCloseTo((50 * 5 + 100 * 8 + 10 * 30) / 1e6, 9);
  });

  it("fails closed without the three usage hints", () => {
    const estimate = quote("gpt-image-2.6-flare");
    expect(estimate.usd).toBe(0);
    expect(estimate.warnings.join(" ")).toContain("costHints.inputTokens");
  });

  it("rejects an output count that includes unpublished text output", () => {
    const estimate = quote("gpt-image-2.6-flare", {
      inputTokens: 28,
      imageInputTokens: 0,
      imageOutputTokens: 1643,
      outputTokens: 1700,
    });
    expect(estimate.usd).toBe(0);
    expect(estimate.warnings.join(" ")).toContain("no text-output rate");
  });
});

describe("Nunchux MiniMax H3 Fast frame generation", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/nunchux-evidence/nunchux-minimax-h3-fast-fl2va-2026-12-01.json",
      "utf8"
    )
  ) as {
    model: string;
    pricing: {
      tiers: Record<
        string,
        { credits_per_second_by_short_edge: Record<string, number> }
      >;
    };
  };
  const estimate = (body: Record<string, unknown>) =>
    computeEstimate({
      provider: "nunchux",
      payload: { model: evidence.model, ...body },
    });

  it("matches all four published cells and the defaults", () => {
    for (const [tier, pricing] of Object.entries(evidence.pricing.tiers)) {
      for (const [size, rate] of Object.entries(
        pricing.credits_per_second_by_short_edge
      )) {
        expect(
          estimate({
            tier,
            extra: { short_edge: Number(size) },
            duration: 5.25,
          }).usd
        ).toBeCloseTo(5.25 * rate, 9);
      }
    }
    expect(estimate({}).usd).toBeCloseTo(5.1667 * 0.03, 9);
    for (const invalid of [
      { duration: 3.5 },
      { duration: 16 },
      { extra: { short_edge: 1080 } },
      { tier: "other" },
    ]) {
      const quote = estimate(invalid);
      expect(quote.usd).toBe(0);
      expect(quote.warnings.length).toBeGreaterThan(0);
    }
  });
});

describe("Nunchux MiniMax H3 Fast reference generation", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/nunchux-evidence/nunchux-minimax-h3-fast-ref2va-2026-12-01.json",
      "utf8"
    )
  ) as {
    model: string;
    pricing: {
      tiers: Record<
        string,
        {
          credits_per_second_by_short_edge: Record<string, number>;
          credits_per_extra_image_by_short_edge: Record<string, number>;
          free_reference_images: number;
          min_reference_clip_seconds: number;
          max_reference_video_seconds: number;
        }
      >;
    };
  };
  const refs = (role: string, count: number) =>
    Array.from({ length: count }, () => ({
      role,
      url: "https://example.com/ref",
    }));
  const quote = (
    payload: Record<string, unknown>,
    inputDurationSeconds?: number
  ) =>
    computeEstimate({
      provider: "nunchux",
      payload: { model: evidence.model, ...payload },
      costHints: { inputDurationSeconds },
    });

  it("uses the default output settings and requires valid clip lengths", () => {
    const payload = { refs: refs("reference_video", 3) };
    for (const seconds of [6, 15]) {
      expect(quote(payload, seconds).usd).toBeCloseTo(
        (5.1667 + seconds) * 0.03,
        9
      );
    }
    for (const seconds of [undefined, 0, 5.99, 15.01]) {
      const result = quote(payload, seconds);
      expect(result.usd).toBe(0);
      expect(result.warnings.join(" ")).toContain(
        "costHints.inputDurationSeconds"
      );
    }
    expect(quote({ refs: refs("reference_audio", 1) }, 10).usd).toBeCloseTo(
      5.1667 * 0.03,
      9
    );
  });
});

describe("Nunchux Kling 4.0 Omni Video", () => {
  const { pricing } = JSON.parse(
    readFileSync(
      "tests/fixtures/nunchux-evidence/kling-4.0-2026-12-01.json",
      "utf8"
    )
  ) as { pricing: { credits: Record<string, { omni: number }> } };
  const quote = (
    types: string[],
    settings: Record<string, unknown> = {},
    costHints?: { durationSeconds?: number; inputDurationSeconds?: number }
  ) =>
    estimateEndpoint({
      provider: "nunchux",
      method: "POST",
      dotPath: "v1.klingai.omniVideo.kling4p0",
      payload: {
        contents: [
          { type: "prompt", text: "Pan left" },
          ...types.map((type) => ({ type, url: "https://example.com/input" })),
        ],
        settings,
      },
      costHints,
    });
  it("matches the published output-second rates with and without video input", () => {
    for (const [resolution, mode] of [
      ["720p", "std"],
      ["1080p", "pro"],
    ] as const) {
      for (const type of ["refer_image", "feature_video", "base_video"]) {
        const cell = `per_sec/${mode}${type === "refer_image" ? "" : "/video_in"}`;
        const rate = pricing.credits[cell]!.omni;
        expect(pricing.credits[cell + "/audio_on"]!.omni).toBe(rate);
        const estimate = quote([type], { resolution, duration: 3 });
        expect(estimate.status).toBe("priced");
        expect(estimate.usd).toBeCloseTo(3 * rate, 9);
      }
    }
    expect(quote(["refer_image"]).usd).toBeCloseTo(10 * 0.2355, 9);
  });

  it("uses the source length for an edit that omits duration", () => {
    expect(
      quote(["base_video"], {}, { inputDurationSeconds: 4.25 }).usd
    ).toBeCloseTo(4.25 * 0.1413, 9);
    expect(quote(["base_video"]).status).toBe("unavailable");
    expect(
      quote(["base_video", "feature_video"], {}, { inputDurationSeconds: 9 })
        .status
    ).toBe("unavailable");
    expect(
      quote(
        ["base_video", "feature_video"],
        {},
        { inputDurationSeconds: 9, durationSeconds: 5 }
      ).usd
    ).toBeCloseTo(5 * 0.1413, 9);
  });
});

describe("Nunchux Kling 4.0 Flash Omni video", () => {
  const quote = (
    payload: Record<string, unknown>,
    inputDurationSeconds?: number
  ) =>
    estimateEndpoint({
      provider: "nunchux",
      method: "POST",
      dotPath: "v2.klingai.omniVideo.kling4p0Flash",
      payload,
      costHints: { inputDurationSeconds },
    });
  it("selects the 720p per-output-second rate for images or video", () => {
    const { pricing } = JSON.parse(
      readFileSync(
        "tests/fixtures/nunchux-evidence/kling-4.0-flash-2026-12-01.json",
        "utf8"
      )
    ) as { pricing: { credits: Record<string, { omni: number }> } };
    for (const type of [
      "refer_image",
      "first_frame",
      "base_video",
      "feature_video",
    ]) {
      const isClip = type === "base_video" || type === "feature_video";
      const cell = isClip ? "per_sec/std/video_in" : "per_sec/std";
      const rate = pricing.credits[cell]!.omni;
      expect(pricing.credits[cell + "/audio_on"]!.omni).toBe(rate);
      const contents = [
        { type: "prompt", text: "Pan left." },
        { type, url: "https://example.com/input" },
      ];
      expect(quote({ contents }).usd).toBeCloseTo(10 * rate, 9);
      for (const duration of [3, 20])
        expect(
          quote(
            { contents, settings: { duration, resolution: "720p" } },
            isClip ? 4.5 : undefined
          ).usd
        ).toBeCloseTo(duration * rate, 9);
      for (const settings of [{ duration: 21 }, { resolution: "1080p" }])
        expect(quote({ contents, settings }).status).toBe("unavailable");
      if (isClip)
        for (const seconds of [0, 2.9, 20.1])
          expect(quote({ contents }, seconds).status).toBe("unavailable");
    }
  });
});

describe("Nunchux Kling Image 4.0 pricing", () => {
  const dotPath = "v2.klingai.imageGeneration.klingImage4p0";
  function recordedRequest(recording: string) {
    const har = JSON.parse(
      readFileSync(
        `tests/recordings/nunchux_350094952/${recording}/recording.har`,
        "utf8"
      )
    ) as { log: { entries: HarEntry[] } };
    const posts = har.log.entries.filter((e) => e.request.method === "POST");
    expect(posts).toHaveLength(1);
    return JSON.parse(posts[0]!.request.postData!.text!) as {
      contents: Record<string, unknown>[];
      settings?: Record<string, unknown>;
    };
  }
  const request = recordedRequest("kling-image-4-image-to-image_443907323");
  const quote = (
    settings?: Record<string, unknown>,
    contents = request.contents,
    outputImages?: number
  ) =>
    estimateEndpoint({
      provider: "nunchux",
      method: "POST",
      dotPath,
      payload: { contents, settings },
      costHints: { outputImages },
    });

  it("matches the recorded default text-to-image charge", () => {
    const generation = recordedRequest(
      "kling-image-4-text-to-image_3742451865"
    );
    expect(quote(generation.settings, generation.contents)).toMatchObject({
      status: "priced",
      usd: 0.063,
      warnings: [],
    });
  });
  it("uses the actual output count for an automatic series", () => {
    const settings = { result_type: "series", series_amount: "auto" };
    expect(quote(settings, request.contents, 10).usd).toBeCloseTo(
      10 * 0.063 + 0.003,
      9
    );
    for (const count of [undefined, 1, 2.5, 11]) {
      const result = quote(settings, request.contents, count);
      expect(result.usd).toBe(0);
      expect(result.warnings.join(" ")).toContain("costHints.outputImages");
    }
    for (const settings of [
      { resolution: "1k" },
      { n: 10 },
      { result_type: "series", series_amount: 11 },
    ])
      expect(quote(settings).warnings.length).toBeGreaterThan(0);
  });
});

describe("Nunchux Seedream 5.5 pricing", () => {
  const quote = (fields: Record<string, unknown>) =>
    estimateEndpoint({
      provider: "nunchux",
      method: "POST",
      dotPath: "v2.bytedance.images.generations",
      payload: { model: "dola-seedream-5-5-261028", ...fields },
    });

  it("prices the default and named or custom sizes with a surcharge per input", () => {
    expect(quote({})).toMatchObject({
      status: "priced",
      usd: 0.035,
      warnings: [],
    });
    for (const size of ["1K", "1.5K", "1280x720", "1612x1612"]) {
      expect(quote({ size }).usd).toBeCloseTo(0.02, 9);
      expect(
        quote({ size, image: "https://example.com/cat.jpg" }).usd
      ).toBeCloseTo(0.028, 9);
    }
    for (const size of ["2K", "1613x1613", "2048x2048"]) {
      expect(quote({ size }).usd).toBeCloseTo(0.035, 9);
      expect(
        quote({
          size,
          image: Array<string>(10).fill("https://example.com/cat.jpg"),
        }).usd
      ).toBeCloseTo(0.115, 9);
    }
  });
  it("declines unsupported sizes and image counts", () => {
    for (const fields of [
      { size: "4K" },
      { size: "4096x4096" },
      { size: "4001x250" },
      { image: [] },
      { image: Array<string>(11).fill("cat") },
    ])
      expect(quote(fields).status).toBe("unavailable");
  });
});
