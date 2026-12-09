import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { computeEstimate, estimateEndpoint } from "@apicity/cost";
import type { HarEntry } from "../har-data";

describe("Nunchux Wan 3.0 video pricing", () => {
  const har = JSON.parse(
    readFileSync(
      "tests/recordings/nunchux_350094952/wan-3-0-text-to-video_3837927036/recording.har",
      "utf8"
    )
  ) as { log: { entries: HarEntry[] } };
  const body = JSON.parse(
    har.log.entries[0]!.request.postData!.text!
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
  const reference = (type: string) => ({
    ...body,
    input: {
      prompt: "Video 1",
      media: [{ type, url: "https://example.com/ref" }],
    },
    parameters: { resolution: "720P", duration: 5 },
  });

  it("prices the recorded 480P clip and the 1080P five-second default", () => {
    expect(quote(body).usd).toBeCloseTo(0.1, 9);
    expect(quote({ ...body, parameters: undefined }).usd).toBeCloseTo(1, 9);
  });
  it("prices the recorded reference-image clip like a text-to-video clip", () => {
    const r2v = JSON.parse(
      (
        JSON.parse(
          readFileSync(
            "tests/recordings/nunchux_350094952/wan-3-0-reference-to-video_3561610200/recording.har",
            "utf8"
          )
        ) as { log: { entries: HarEntry[] } }
      ).log.entries[0]!.request.postData!.text!
    ) as Record<string, unknown>;
    const estimate = quote(r2v);
    expect(estimate.usd).toBeCloseTo(0.1, 9);
    expect(estimate.warnings).toEqual([]);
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
  it("bills reference video at the output rate, up to 15 input seconds", () => {
    const video = reference("reference_video");
    expect(quote(video, 8).usd).toBeCloseTo(1.3, 9);
    expect(quote(video, 16).usd).toBeCloseTo(2.0, 9);
    for (const seconds of [undefined, 0, -1, NaN]) {
      const estimate = quote(video, seconds);
      expect(estimate.usd).toBe(0);
      expect(estimate.warnings.join(" ")).toContain(
        "costHints.inputDurationSeconds"
      );
    }
    expect(
      quote({ ...video, parameters: { duration: 28 } }, 8).warnings.length
    ).toBeGreaterThan(0);
  });
  it.each(["reference_image", "reference_audio"])(
    "does not bill %s inputs",
    (type) => {
      expect(quote(reference(type), 8).usd).toBeCloseTo(0.5, 9);
    }
  );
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

  it.each(["wan3.0-video", "wan3.0-video-prime"])(
    "prices every published %s tier per output second",
    (model) => {
      for (const row of Object.values(pin.feeds).map((feed) => feed[model]!)) {
        expect(row.prices.map((cell) => [cell.unit, cell.basis])).toEqual([
          ["480P", "per_second"],
          ["720P", "per_second"],
          ["1080P", "per_second"],
        ]);
        for (const cell of row.prices) {
          for (const duration of [2, 30]) {
            const estimate = quote(model, { resolution: cell.unit, duration });
            expect(estimate.status).toBe("priced");
            expect(estimate.usd).toBeCloseTo(
              duration * cell.credits * pin.creditValueUsd,
              9
            );
          }
        }
      }
    }
  );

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

describe("Nunchux Wan 2.7 generation pricing", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/nunchux-evidence/nunchux-wan-2-7-2026-11-30.json",
      "utf8"
    )
  ) as {
    credit_value_usd: number;
    models: Record<
      string,
      {
        prices: { unit: string; basis: string; credits: number }[];
        max_billable_input_video_seconds?: number;
      }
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
          prompt: "A fox running",
          media: mediaTypes.map((type) => ({
            type,
            url: "https://example.com/ref",
          })),
        },
      },
      costHints: { inputDurationSeconds },
    });

  it.each([
    ["wan2.7-t2v", []],
    ["wan2.7-i2v", ["first_frame", "driving_audio"]],
    ["wan2.7-r2v", ["reference_image"]],
  ] as const)(
    "prices the published tiers and default for %s",
    (model, mediaTypes) => {
      const cells = evidence.models[model]!.prices;
      expect(cells.map((cell) => [cell.unit, cell.basis])).toEqual([
        ["720P", "per_second"],
        ["1080P", "per_second"],
      ]);
      for (const cell of cells) {
        const estimate = quote(
          model,
          { resolution: cell.unit, duration: 15 },
          [...mediaTypes],
          3
        );
        expect(estimate.status).toBe("priced");
        expect(estimate.usd).toBeCloseTo(
          15 * cell.credits * evidence.credit_value_usd
        );
      }
      expect(quote(model, undefined, [...mediaTypes]).usd).toBeCloseTo(0.75);
      for (const parameters of [
        { resolution: "480P" },
        { duration: 16 },
        { duration: 1 },
        { duration: 2.5 },
      ]) {
        expect(quote(model, parameters, [...mediaTypes]).status).not.toBe(
          "priced"
        );
      }
    }
  );

  it("adds the reference videos' aggregate length up to the published cap", () => {
    const media = ["reference_video", "reference_video", "reference_image"];
    const params = { duration: 2, resolution: "720P" };
    const model = "wan2.7-r2v";
    expect(evidence.models[model]?.max_billable_input_video_seconds).toBe(5);
    expect(quote(model, params, media, 3).usd).toBeCloseTo(0.5);
    expect(quote(model, params, media, 12).usd).toBeCloseTo(0.7);
    const missing = quote(model, params, media);
    expect(missing.status).not.toBe("priced");
    expect(missing.warnings.join(" ")).toContain(
      "costHints.inputDurationSeconds"
    );
  });
});

describe("Nunchux HappyHorse generation pricing", () => {
  // Both feeds' HappyHorse rows, read 2026-11-30.
  const pin = JSON.parse(
    readFileSync(
      "tests/fixtures/nunchux-evidence/nunchux-happyhorse-pricing-2026-11-30.json",
      "utf8"
    )
  ) as {
    creditValueUsd: number;
    feeds: Record<
      string,
      Record<
        string,
        {
          prices: Array<{ basis: string; unit: string; credits: number }>;
          input_video_billed?: boolean;
        }
      >
    >;
  };
  const quote = (model: string, parameters?: Record<string, unknown>) =>
    computeEstimate({
      provider: "nunchux",
      payload: {
        model,
        input: { prompt: "a fox trotting through a snowy forest at dawn" },
        ...(parameters ? { parameters } : {}),
      },
    });

  it("prices every published HappyHorse generation cell per output second", () => {
    expect(pin.creditValueUsd).toBe(1);
    const feeds = Object.values(pin.feeds);
    expect(feeds).toHaveLength(2);
    for (const models of feeds) {
      expect(Object.keys(models).sort()).toEqual([
        "happyhorse-1.0-i2v",
        "happyhorse-1.0-r2v",
        "happyhorse-1.0-t2v",
        "happyhorse-1.1-i2v",
        "happyhorse-1.1-r2v",
        "happyhorse-1.1-t2v",
      ]);
      for (const [model, row] of Object.entries(models)) {
        expect(row.input_video_billed, model).toBeUndefined();
        expect(
          row.prices.map((p) => p.unit),
          model
        ).toEqual(
          model.startsWith("happyhorse-1.1")
            ? ["480P", "720P", "1080P"]
            : ["720P", "1080P"]
        );
        for (const price of row.prices) {
          expect(price.basis, model).toBe("per_second");
          const estimate = quote(model, {
            resolution: price.unit,
            duration: 7,
          });
          expect(estimate.warnings, model).toEqual([]);
          expect(estimate.usd, `${model} ${price.unit}`).toBeCloseTo(
            7 * price.credits * pin.creditValueUsd,
            9
          );
        }
      }
    }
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
  it("bills no input on image and reference tasks", () => {
    const withMedia = (model: string, type: string) =>
      computeEstimate({
        provider: "nunchux",
        payload: {
          model,
          input: {
            prompt: "[Image 1] waves",
            media: [{ type, url: "https://example.com/cat.jpg" }],
          },
          parameters: { resolution: "720P", duration: 5 },
        },
        costHints: { inputDurationSeconds: 8 },
      });
    expect(withMedia("happyhorse-1.1-i2v", "first_frame").usd).toBeCloseTo(
      0.7,
      9
    );
    expect(withMedia("happyhorse-1.0-r2v", "reference_image").usd).toBeCloseTo(
      0.7,
      9
    );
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
  const receipt = JSON.parse(
    har.log.entries.at(-1)!.response.content.text!
  ) as { usage: { completion_tokens: number } };
  it("prices the recorded 16:9 clip at its settled token charge", () => {
    expect(receipt.usage.completion_tokens).toBe(38830);
    const estimate = computeEstimate({ provider: "nunchux", payload: body });
    expect(estimate.warnings).toEqual([]);
    expect(estimate.usd).toBeCloseTo(
      (receipt.usage.completion_tokens * 10.7) / 1e6,
      9
    );
  });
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
  it("prices the recorded 16:9 reference-image render on output tokens alone", () => {
    const har = JSON.parse(
      readFileSync(
        "tests/recordings/nunchux_350094952/seedance-2-5-reference-to-video_2938573094/recording.har",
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
      ratio: "16:9",
      usage: { completion_tokens: 38830 },
    });
    const request = { provider: "nunchux" as const, payload };
    const estimate = computeEstimate(request);
    expect(estimate.warnings).toEqual([]);
    expect(estimate.usd).toBeCloseTo(
      (receipt.usage.completion_tokens * 10.7) / 1e6,
      9
    );
    expect(
      computeEstimate({ ...request, costHints: { inputDurationSeconds: 4 } })
        .usd
    ).toBe(estimate.usd);
  });
  it("selects the reference-video rate", () => {
    const payload = {
      ...body,
      content: [
        { type: "text", text: "Follow this motion." },
        {
          type: "video_url",
          role: "reference_video",
          video_url: { url: "https://example.com/clip.mp4" },
        },
      ],
    };
    const request = { provider: "nunchux" as const, payload };
    for (const inputDurationSeconds of [undefined, 0, -1, NaN]) {
      const estimate = computeEstimate({
        ...request,
        costHints: { inputDurationSeconds },
      });
      expect(estimate.usd).toBe(0);
      expect(estimate.warnings.join(" ")).toContain(
        "costHints.inputDurationSeconds"
      );
    }
    // Four seconds of input add 96 frames to the 97 output frames at 854 × 480.
    expect(
      computeEstimate({ ...request, costHints: { inputDurationSeconds: 4 } })
        .usd
    ).toBeCloseTo((77260 * 6.4) / 1e6, 9);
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
  const receipt = JSON.parse(
    har.log.entries.at(-1)!.response.content.text!
  ) as { ratio: string; usage: { completion_tokens: number } };
  const request = { provider: "nunchux" as const, payload };

  it("matches the first-frame receipt and its settled list charge", () => {
    expect(receipt).toMatchObject({
      ratio: "3:4",
      usage: { completion_tokens: 39891 },
    });
    const estimate = computeEstimate({
      ...request,
      costHints: { aspectRatio: receipt.ratio },
    });
    expect(estimate.warnings).toEqual([]);
    expect(estimate.usd).toBeCloseTo(
      (receipt.usage.completion_tokens * 7) / 1e6,
      9
    );
    expect(estimate.usd).toBeCloseTo(0.279237, 9);
    expect(computeEstimate(request).warnings.join(" ")).toContain(
      "costHints.aspectRatio"
    );
  });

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

  it.each([
    {
      recording: "seedance-2-5-flash-image-to-video_1072552811",
      tokens: 39820,
      usd: 0.27874,
      firstFrame: true,
    },
    {
      recording: "seedance-2-5-flash-reference-to-video_219916323",
      tokens: 38830,
      usd: 0.27181,
      firstFrame: false,
    },
    {
      recording: "seedance-2-5-flash-text-to-video_1628853661",
      tokens: 38830,
      usd: 0.27181,
      firstFrame: false,
    },
  ])(
    "reconciles $recording to its settled charge",
    ({ recording, tokens, usd, firstFrame }) => {
      const har = JSON.parse(
        readFileSync(
          `tests/recordings/nunchux_350094952/${recording}/recording.har`,
          "utf8"
        )
      ) as { log: { entries: HarEntry[] } };
      const payload = JSON.parse(
        har.log.entries[0]!.request.postData!.text!
      ) as Record<string, unknown>;
      const receipt = JSON.parse(
        har.log.entries.at(-1)!.response.content.text!
      ) as { ratio: string; usage: { completion_tokens: number } };
      expect(receipt.usage.completion_tokens).toBe(tokens);
      const estimate = computeEstimate({
        provider: "nunchux",
        payload,
        costHints: firstFrame ? { aspectRatio: receipt.ratio } : undefined,
      });
      expect(estimate.warnings).toEqual([]);
      expect(estimate.usd).toBeCloseTo(usd, 9);
    }
  );

  it.each(evidence.feeds["https://api.nunchux.com/pricing"]!.prices)(
    "matches the published $match.resolution rate with video input $match.video_input",
    ({ basis, credits, match }) => {
      expect(basis).toBe("per_1m_tokens");
      const content = match.video_input
        ? [{ type: "video_url" }]
        : [{ type: "text", text: "A still camera." }];
      const estimate = computeEstimate({
        provider: "nunchux",
        payload: {
          model: evidence.model,
          duration: 4,
          resolution: match.resolution,
          content,
        },
        costHints: match.video_input ? { inputDurationSeconds: 4 } : undefined,
      });
      const tokens =
        match.resolution === "480p"
          ? match.video_input
            ? 77260
            : 38830
          : match.video_input
            ? 173700
            : 87300;
      expect(estimate.warnings).toEqual([]);
      expect(estimate.usd).toBeCloseTo((tokens * credits) / 1e6, 9);
    }
  );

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

describe("Nunchux Seedance 2.0 family list rates", () => {
  // Both feeds' 2.0, 2.0 Fast and 2.0 Mini rows, read 2026-11-30.
  const pin = JSON.parse(
    readFileSync(
      "tests/fixtures/nunchux-evidence/nunchux-seedance-2-0-2026-11-30.json",
      "utf8"
    )
  ) as {
    creditValueUsd: number;
    feeds: Record<
      string,
      Record<
        string,
        {
          prices: Array<{
            basis: string;
            credits: number;
            match: { resolution: string; video_input: boolean };
          }>;
        }
      >
    >;
  };
  // 16:9, 4 s out, plus 4 s of reference video; ByteDance's 2.0-series
  // sizes (the 720p and 1080p counts match the Seedance 2.0 tests above).
  const tokens: Record<string, number> = {
    "480p": 40595,
    "720p": 87300,
    "1080p": 196425,
  };
  const tokensWithInput: Record<string, number> = {
    "480p": 80771,
    "720p": 173700,
    "1080p": 390825,
  };
  const quote = (model: string, resolution: string, video: boolean) =>
    computeEstimate({
      provider: "nunchux",
      payload: {
        model,
        duration: 4,
        resolution,
        content: [
          { type: "text", text: "A still camera." },
          ...(video
            ? [
                {
                  type: "video_url",
                  role: "reference_video",
                  video_url: { url: "https://example.com/clip.mp4" },
                },
              ]
            : []),
        ],
      },
      costHints: video ? { inputDurationSeconds: 4 } : undefined,
    });

  it("prices every published cell per million completion tokens", () => {
    expect(pin.creditValueUsd).toBe(1);
    const feeds = Object.values(pin.feeds);
    expect(feeds).toHaveLength(2);
    for (const models of feeds) {
      expect(Object.keys(models).sort()).toEqual([
        "dreamina-seedance-2-0-260128",
        "dreamina-seedance-2-0-fast-260128",
        "dreamina-seedance-2-0-mini-260615",
      ]);
      for (const [model, row] of Object.entries(models)) {
        for (const price of row.prices) {
          const { resolution, video_input } = price.match;
          const label = `${model} ${resolution} ${video_input}`;
          expect(price.basis, label).toBe("per_1m_tokens");
          const estimate = quote(model, resolution, video_input);
          expect(estimate.warnings, label).toEqual([]);
          expect(estimate.usd, label).toBeCloseTo(
            ((video_input ? tokensWithInput : tokens)[resolution]! *
              price.credits *
              pin.creditValueUsd) /
              1e6,
            9
          );
        }
      }
    }
  });
  it.each([
    "dreamina-seedance-2-0-fast-260128",
    "dreamina-seedance-2-0-mini-260615",
  ])("fails closed on 1080p for %s, which Nunchux refuses", (model) => {
    for (const video of [false, true]) {
      const estimate = quote(model, "1080p", video);
      expect(estimate.usd).toBe(0);
      expect(estimate.warnings.join(" ")).toContain("1080p");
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
  it("prices the recorded 1K image at list", () => {
    const request = { provider: "nunchux" as const, payload };
    expect(computeEstimate(request)).toMatchObject({
      usd: 0.0336,
      warnings: [],
    });
    expect(
      estimateEndpoint({
        ...request,
        method: "POST",
        dotPath: "v1.google.v1beta.interactions",
      })
    ).toMatchObject({ status: "priced", usd: 0.0336 });
  });
  it("prices the recorded 1K edit at list, like a 1K generation", () => {
    const edit = JSON.parse(
      (
        JSON.parse(
          readFileSync(
            "tests/recordings/nunchux_350094952/nano-banana-2-1-edit_4018369537/recording.har",
            "utf8"
          )
        ) as { log: { entries: HarEntry[] } }
      ).log.entries[0]!.request.postData!.text!
    ) as Record<string, unknown>;
    expect(edit.input).toHaveLength(2);
    expect(computeEstimate({ provider: "nunchux", payload: edit })).toEqual(
      expect.objectContaining({ usd: 0.0336, warnings: [] })
    );
  });
  it("prices sizes independently and defaults to 4K", () => {
    expect(quote({ type: "image", image_size: "2K" }).usd).toBe(0.0504);
    expect(quote({ type: "image", image_size: "4K" }).usd).toBe(0.113);
    expect(quote({ type: "image" }).usd).toBe(0.113);
  });
  it("reports unsupported sizes and models", () => {
    const size = quote({ type: "image", image_size: "512" });
    expect(size.usd).toBe(0);
    expect(size.warnings.length).toBeGreaterThan(0);
    const model = computeEstimate({
      provider: "nunchux",
      payload: { ...payload, model: "gemini-unknown" },
    });
    expect(model.usd).toBe(0);
    expect(model.warnings.length).toBeGreaterThan(0);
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

  it("prices the recorded 1K image at the 0.0336 credits it billed", () => {
    expect(recorded.model).toBe("gemini-nano-banana-3");
    const request = { provider: "nunchux" as const, payload: recorded };
    expect(computeEstimate(request)).toMatchObject({
      usd: 0.0336,
      warnings: [],
    });
    expect(
      estimateEndpoint({
        ...request,
        method: "POST",
        dotPath: "v2.google.v1beta.interactions",
      })
    ).toMatchObject({ status: "priced", usd: 0.0336 });
  });
  it("prices the feed's 2K and 4K rows and bills an omitted size at 4K", () => {
    expect(nb3({ type: "image", image_size: "2K" }).usd).toBe(0.0504);
    expect(nb3({ type: "image", image_size: "4K" }).usd).toBe(0.113);
    expect(nb3({ type: "image" }).usd).toBe(0.113);
  });
  it("finds no rate for 512 or 8K, which Nunchux does not offer", () => {
    for (const image_size of ["512", "8K"]) {
      const estimate = nb3({ type: "image", image_size });
      expect(estimate.usd).toBe(0);
      expect(estimate.warnings.length).toBeGreaterThan(0);
    }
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
  const image = {
    type: "image_url",
    role: "reference_image",
    image_url: { url: "https://example.com/i.jpg" },
  };
  const video = {
    type: "video_url",
    role: "reference_video",
    video_url: { url: "https://example.com/v.mp4" },
  };

  it("prices the recorded 768P four-second clip at list", () => {
    expect(quote(body)).toMatchObject({ warnings: [] });
    expect(quote(body).usd).toBeCloseTo(0.32, 9);
    expect(quote({ ...body, resolution: "2K", duration: 15 }).usd).toBeCloseTo(
      1.95,
      9
    );
  });
  it("prices the recorded first-frame clip like a text-to-video clip", () => {
    const i2v = JSON.parse(
      (
        JSON.parse(
          readFileSync(
            "tests/recordings/nunchux_350094952/minimax-h3-image-to-video_177567466/recording.har",
            "utf8"
          )
        ) as {
          log: { entries: HarEntry[] };
        }
      ).log.entries[0]!.request.postData!.text!
    ) as Record<string, unknown>;
    expect(quote(i2v)).toMatchObject({ warnings: [] });
    expect(quote(i2v).usd).toBeCloseTo(0.32, 9);
  });
  it("prices the recorded one-reference-image clip within the included five", () => {
    const r2v = JSON.parse(
      (
        JSON.parse(
          readFileSync(
            "tests/recordings/nunchux_350094952/minimax-h3-reference-to-video_4063826930/recording.har",
            "utf8"
          )
        ) as {
          log: { entries: HarEntry[] };
        }
      ).log.entries[0]!.request.postData!.text!
    ) as Record<string, unknown>;
    expect(quote(r2v)).toMatchObject({ warnings: [] });
    expect(quote(r2v).usd).toBeCloseTo(0.32, 9);
  });
  it("adds 0.04 for each reference image beyond the first five", () => {
    expect(
      quote({ ...body, content: [text, ...Array(5).fill(image)] }).usd
    ).toBeCloseTo(0.32, 9);
    expect(
      quote({ ...body, content: [text, ...Array(7).fill(image)] }).usd
    ).toBeCloseTo(0.4, 9);
  });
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
  // Docs example: 28 text-input, 0 image-input, 1643 image-output tokens.
  const docsHints = {
    inputTokens: 28,
    imageInputTokens: 0,
    imageOutputTokens: 1643,
    outputTokens: 1643,
  };
  const quote = (model: string, costHints?: Record<string, number>) =>
    computeEstimate({
      provider: "nunchux",
      payload: { model, prompt: "a red paper lantern" },
      costHints,
    });

  it("prices the docs usage for GPT Image 2, 2.5 and 2.6", () => {
    const usd = (28 * 5 + 1643 * 30) / 1e6;
    for (const model of [
      "gpt-image-2.6-sunburst",
      "gpt-image-2.6-flare",
      "gpt-image-2.5-sunburst",
      "gpt-image-2.5-flare",
      "gpt-image-2",
    ]) {
      const estimate = quote(model, docsHints);
      expect(estimate.warnings).toEqual([]);
      expect(estimate.usd).toBeCloseTo(usd, 9);
    }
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

  it("matches the recorded Flare low square charge", () => {
    const har = JSON.parse(
      readFileSync(
        "tests/recordings/nunchux_350094952/gpt-image-2-6-flare-text-to-image_1265807457/recording.har",
        "utf8"
      )
    ) as { log: { entries: HarEntry[] } };
    const generation = har.log.entries.find(
      (entry) => entry.request.method === "POST"
    );
    const body = JSON.parse(generation?.response.content.text ?? "{}") as {
      usage: {
        input_tokens: number;
        input_tokens_details: { image_tokens: number };
        output_tokens: number;
      };
    };
    const credits = har.log.entries
      .filter((entry) => entry.request.url.endsWith("/v1/credits"))
      .map(
        (entry) =>
          (
            JSON.parse(entry.response.content.text ?? "{}") as {
              credits_remaining: number;
            }
          ).credits_remaining
      );
    const estimate = quote("gpt-image-2.6-flare", {
      inputTokens: body.usage.input_tokens,
      imageInputTokens: body.usage.input_tokens_details.image_tokens,
      imageOutputTokens: body.usage.output_tokens,
      outputTokens: body.usage.output_tokens,
    });
    expect(credits).toEqual([17.099247, 17.074477]);
    expect(estimate.warnings).toEqual([]);
    expect(estimate.usd).toBeCloseTo(credits[0]! - credits[1]!, 9);
  });

  it("matches the recorded Flare low square edit", () => {
    const har = JSON.parse(
      readFileSync(
        "tests/recordings/nunchux_350094952/gpt-image-2-6-flare-image-edit_1630864014/recording.har",
        "utf8"
      )
    ) as { log: { entries: HarEntry[] } };
    const edit = har.log.entries.find(
      (entry) => entry.request.method === "POST"
    );
    const body = JSON.parse(edit?.response.content.text ?? "{}") as {
      usage: {
        input_tokens: number;
        input_tokens_details: { image_tokens: number; text_tokens: number };
        output_tokens: number;
      };
    };
    const credits = har.log.entries
      .filter((entry) => entry.request.url.endsWith("/v1/credits"))
      .map(
        (entry) =>
          (
            JSON.parse(entry.response.content.text ?? "{}") as {
              credits_remaining: number;
            }
          ).credits_remaining
      );
    const estimate = quote("gpt-image-2.6-flare", {
      inputTokens: body.usage.input_tokens,
      imageInputTokens: body.usage.input_tokens_details.image_tokens,
      imageOutputTokens: body.usage.output_tokens,
      outputTokens: body.usage.output_tokens,
    });
    expect(body.usage.input_tokens_details).toEqual({
      image_tokens: 768,
      text_tokens: 22,
    });
    expect(body.usage.output_tokens).toBe(824);
    expect(credits).toEqual([17.074477, 17.043503]);
    expect(estimate.warnings).toEqual([]);
    expect(estimate.usd).toBeCloseTo(credits[0]! - credits[1]!, 9);
    expect(estimate.usd).toBeCloseTo(0.030974, 9);
  });

  it("matches the recorded Sunburst 2.5 low square charge", () => {
    const har = JSON.parse(
      readFileSync(
        "tests/recordings/nunchux_350094952/gpt-image-2-5-sunburst-text-to-image_2954541496/recording.har",
        "utf8"
      )
    ) as { log: { entries: HarEntry[] } };
    const generation = har.log.entries.find(
      (entry) => entry.request.method === "POST"
    );
    const body = JSON.parse(generation?.response.content.text ?? "{}") as {
      usage: {
        input_tokens: number;
        input_tokens_details: { image_tokens: number; text_tokens: number };
        output_tokens: number;
      };
    };
    const credits = har.log.entries
      .filter((entry) => entry.request.url.endsWith("/v1/credits"))
      .map(
        (entry) =>
          (
            JSON.parse(entry.response.content.text ?? "{}") as {
              credits_remaining: number;
            }
          ).credits_remaining
      );
    const estimate = quote("gpt-image-2.5-sunburst", {
      inputTokens: body.usage.input_tokens,
      imageInputTokens: body.usage.input_tokens_details.image_tokens,
      imageOutputTokens: body.usage.output_tokens,
      outputTokens: body.usage.output_tokens,
    });
    expect(body.usage.input_tokens_details).toEqual({
      image_tokens: 0,
      text_tokens: 10,
    });
    expect(body.usage.output_tokens).toBe(196);
    expect(credits).toEqual([13.746143, 13.740213]);
    expect(estimate.warnings).toEqual([]);
    expect(estimate.usd).toBeCloseTo(credits[0]! - credits[1]!, 9);
    expect(estimate.usd).toBeCloseTo(0.00593, 9);
  });

  it("matches the recorded GPT Image 2 low square charge", () => {
    const har = JSON.parse(
      readFileSync(
        "tests/recordings/nunchux_350094952/gpt-image-2-text-to-image_3756668447/recording.har",
        "utf8"
      )
    ) as { log: { entries: HarEntry[] } };
    const generation = har.log.entries.find(
      (entry) => entry.request.method === "POST"
    );
    const body = JSON.parse(generation?.response.content.text ?? "{}") as {
      usage: {
        input_tokens: number;
        input_tokens_details: { image_tokens: number; text_tokens: number };
        output_tokens: number;
      };
    };
    const credits = har.log.entries
      .filter((entry) => entry.request.url.endsWith("/v1/credits"))
      .map(
        (entry) =>
          (
            JSON.parse(entry.response.content.text ?? "{}") as {
              credits_remaining: number;
            }
          ).credits_remaining
      );
    const estimate = quote("gpt-image-2", {
      inputTokens: body.usage.input_tokens,
      imageInputTokens: body.usage.input_tokens_details.image_tokens,
      imageOutputTokens: body.usage.output_tokens,
      outputTokens: body.usage.output_tokens,
    });
    expect(body.usage.input_tokens_details).toEqual({
      image_tokens: 0,
      text_tokens: 10,
    });
    expect(body.usage.output_tokens).toBe(196);
    expect(credits).toEqual([13.710015, 13.704085]);
    expect(estimate.warnings).toEqual([]);
    expect(estimate.usd).toBeCloseTo(credits[0]! - credits[1]!, 9);
    expect(estimate.usd).toBeCloseTo(0.00593, 9);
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

  it.each([
    "minimax-h3-fast-image-to-video_570848961",
    "minimax-h3-fast-text-to-video_1629338923",
  ])("prices the requested four seconds for %s", (recording) => {
    const har = JSON.parse(
      readFileSync(
        `tests/recordings/nunchux_350094952/${recording}/recording.har`,
        "utf8"
      )
    ) as { log: { entries: HarEntry[] } };
    const exchange = har.log.entries[0]!;
    const body = JSON.parse(exchange.request.postData!.text!) as Record<
      string,
      unknown
    >;
    const response = JSON.parse(exchange.response.content.text!) as {
      usage: { output_seconds: number };
    };
    expect(response.usage.output_seconds).toBeCloseTo(107 / 24, 9);
    expect(body.duration).toBe(4);
    const quote = estimate(body);
    expect(quote.warnings).toEqual([]);
    expect(quote.usd).toBeCloseTo(0.072, 9);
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

  it("matches the settled single-image receipt", () => {
    const har = JSON.parse(
      readFileSync(
        "tests/recordings/nunchux_350094952/minimax-h3-fast-reference-to-video_2397696657/recording.har",
        "utf8"
      )
    ) as { log: { entries: HarEntry[] } };
    const exchange = har.log.entries[0]!;
    const body = JSON.parse(exchange.request.postData!.text!) as Record<
      string,
      unknown
    >;
    const response = JSON.parse(exchange.response.content.text!) as {
      usage: { output_seconds: number };
    };
    expect(body.model).toBe(evidence.model);
    expect(body.duration).toBe(4);
    expect(response.usage.output_seconds).toBeCloseTo(107 / 24, 9);
    const estimate = quote(body);
    expect(estimate.warnings).toEqual([]);
    expect(estimate.usd).toBeCloseTo(0.072, 9);
  });

  it("uses the published rates for requested seconds, reference clips and additional images", () => {
    for (const [tier, cell] of Object.entries(evidence.pricing.tiers)) {
      expect(cell.free_reference_images).toBe(5);
      expect(cell.min_reference_clip_seconds).toBe(2);
      expect(cell.max_reference_video_seconds).toBe(15);
      for (const [size, secondRate] of Object.entries(
        cell.credits_per_second_by_short_edge
      )) {
        const payload = {
          tier,
          duration: 4,
          extra: { short_edge: Number(size) },
        };
        for (const images of [1, 5, 6, 9]) {
          const quoteWithImages = quote({
            ...payload,
            refs: [
              ...refs("reference_image", images),
              ...refs("reference_audio", 3),
            ],
          });
          expect(quoteWithImages.warnings).toEqual([]);
          expect(quoteWithImages.usd).toBeCloseTo(
            4 * secondRate +
              Math.max(0, images - 5) *
                cell.credits_per_extra_image_by_short_edge[size]!,
            9
          );
        }
        const mixed = quote(
          {
            ...payload,
            refs: [
              ...refs("reference_image", 7),
              ...refs("reference_video", 2),
            ],
          },
          6.25
        );
        expect(mixed.warnings).toEqual([]);
        expect(mixed.usd).toBeCloseTo(
          10.25 * secondRate +
            2 * cell.credits_per_extra_image_by_short_edge[size]!,
          9
        );
      }
    }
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

describe("Nunchux Kling 4.0 image-to-video", () => {
  const { pricing } = JSON.parse(
    readFileSync(
      "tests/fixtures/nunchux-evidence/kling-4.0-2026-12-01.json",
      "utf8"
    )
  ) as { pricing: { credits: Record<string, { i2v: number }> } };
  const quote = (payload: Record<string, unknown>) =>
    estimateEndpoint({
      provider: "nunchux",
      method: "POST",
      dotPath: "v1.klingai.imageToVideo.kling4p0",
      payload,
    });
  it("matches the settled three-second recording", () => {
    const har = JSON.parse(
      readFileSync(
        "tests/recordings/nunchux_350094952/kling-4-image-to-video_2185878773/recording.har",
        "utf8"
      )
    ) as { log: { entries: HarEntry[] } };
    const post = har.log.entries.filter(
      (entry) => entry.request.method === "POST"
    );
    expect(post).toHaveLength(1);
    const payload = JSON.parse(post[0]!.request.postData!.text!) as Record<
      string,
      unknown
    >;
    expect(quote(payload).usd).toBeCloseTo(0.471, 9);
  });

  it("resolves the price from the endpoint and applies the published resolution and duration defaults", () => {
    expect(quote({}).usd).toBeCloseTo(
      10 * pricing.credits["per_sec/pro"]!.i2v,
      9
    );
    for (const [resolution, mode] of [
      ["720p", "std"],
      ["1080p", "pro"],
    ] as const) {
      const rate = pricing.credits[`per_sec/${mode}`]!.i2v;
      expect(pricing.credits[`per_sec/${mode}/audio_on`]!.i2v).toBe(rate);
      for (const duration of [3, 10, 30]) {
        const estimate = quote({ settings: { resolution, duration } });
        expect(estimate.status).toBe("priced");
        expect(estimate.warnings).toEqual([]);
        expect(estimate.usd).toBeCloseTo(duration * rate, 9);
      }
    }
    for (const settings of [
      { duration: 2 },
      { duration: 3.5 },
      { duration: 31 },
      { resolution: "4k" },
    ]) {
      expect(quote({ settings }).status).toBe("unavailable");
    }
  });
});

describe.each([
  {
    modality: "i2v",
    dotPath: "v2.klingai.imageToVideo.kling4p0Flash",
    recording: "kling-4-flash-image-to-video_211747756",
  },
  {
    modality: "t2v",
    dotPath: "v2.klingai.textToVideo.kling4p0Flash",
    recording: "kling-4-flash-text-to-video_403834736",
  },
] as const)(
  "Nunchux Kling 4.0 Flash $modality",
  ({ modality, dotPath, recording }) => {
    const quote = (payload: Record<string, unknown>) =>
      estimateEndpoint({
        provider: "nunchux",
        method: "POST",
        dotPath,
        payload,
      });

    it("uses the Flash 720p price and enforces the published duration limits", () => {
      const { pricing } = JSON.parse(
        readFileSync(
          "tests/fixtures/nunchux-evidence/kling-4.0-flash-2026-12-01.json",
          "utf8"
        )
      ) as {
        pricing: { credits: Record<string, { i2v: number; t2v: number }> };
      };
      const rate = pricing.credits["per_sec/std"]![modality];
      expect(pricing.credits["per_sec/std/audio_on"]![modality]).toBe(rate);
      expect(quote({}).usd).toBeCloseTo(10 * rate, 9);
      for (const duration of [3, 10, 20]) {
        const result = quote({ settings: { resolution: "720p", duration } });
        expect(result.status).toBe("priced");
        expect(result.usd).toBeCloseTo(rate * duration, 9);
      }
      for (const settings of [
        { resolution: "1080p" },
        { duration: 21 },
        { duration: 2 },
        { duration: 3.5 },
      ]) {
        expect(quote({ settings }).status).toBe("unavailable");
      }
    });

    it("matches the single recorded submit and settled wallet debit", () => {
      const har = JSON.parse(
        readFileSync(
          `tests/recordings/nunchux_350094952/${recording}/recording.har`,
          "utf8"
        )
      ) as { log: { entries: HarEntry[] } };
      const posts = har.log.entries.filter(
        (entry) => entry.request.method === "POST"
      );
      expect(posts).toHaveLength(1);
      const payload = JSON.parse(posts[0]!.request.postData!.text!) as Record<
        string,
        unknown
      >;
      expect(quote(payload).usd).toBeCloseTo(0.282, 9);
    });
  }
);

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
  it("matches the recorded single-image charge", () => {
    const har = JSON.parse(
      readFileSync(
        "tests/recordings/nunchux_350094952/kling-4-omni-video_1931425301/recording.har",
        "utf8"
      )
    ) as { log: { entries: HarEntry[] } };
    const post = har.log.entries.filter(
      (entry) => entry.request.method === "POST"
    );
    expect(post).toHaveLength(1);
    const payload = JSON.parse(post[0]!.request.postData!.text!) as Record<
      string,
      unknown
    >;
    const estimate = estimateEndpoint({
      provider: "nunchux",
      method: "POST",
      dotPath: "v1.klingai.omniVideo.kling4p0",
      payload,
    });
    expect(estimate.status).toBe("priced");
    expect(estimate.usd).toBeCloseTo(0.471, 9);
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
  it("matches the single reference-image submission and settled charge", () => {
    const har = JSON.parse(
      readFileSync(
        "tests/recordings/nunchux_350094952/kling-4-flash-omni-video_3019346036/recording.har",
        "utf8"
      )
    ) as { log: { entries: HarEntry[] } };
    const posts = har.log.entries.filter(
      (entry) => entry.request.method === "POST"
    );
    expect(posts).toHaveLength(1);
    const payload = JSON.parse(posts[0]!.request.postData!.text!) as Record<
      string,
      unknown
    >;
    expect(quote(payload).usd).toBeCloseTo(0.282, 9);
  });
});

describe("Nunchux Kling 4.0 text-to-video", () => {
  const { pricing } = JSON.parse(
    readFileSync(
      "tests/fixtures/nunchux-evidence/kling-4.0-2026-12-01.json",
      "utf8"
    )
  ) as { pricing: { credits: Record<string, { t2v: number }> } };
  const quote = (payload: Record<string, unknown>) =>
    estimateEndpoint({
      provider: "nunchux",
      method: "POST",
      dotPath: "v1.klingai.textToVideo.kling4p0",
      payload,
    });
  it("matches the recorded three-second prompt-only charge", () => {
    const har = JSON.parse(
      readFileSync(
        "tests/recordings/nunchux_350094952/kling-4-text-to-video_3826312375/recording.har",
        "utf8"
      )
    ) as { log: { entries: HarEntry[] } };
    const post = har.log.entries.filter(
      (entry) => entry.request.method === "POST"
    );
    expect(post).toHaveLength(1);
    const payload = JSON.parse(post[0]!.request.postData!.text!) as Record<
      string,
      unknown
    >;
    expect(quote(payload).usd).toBeCloseTo(0.471, 9);
  });

  it("prices the prompt-only request by resolution and output duration", () => {
    expect(quote({ prompt: "A paper boat." }).usd).toBeCloseTo(
      10 * pricing.credits["per_sec/pro"]!.t2v,
      9
    );
    for (const [resolution, mode] of [
      ["720p", "std"],
      ["1080p", "pro"],
    ] as const) {
      expect(pricing.credits[`per_sec/${mode}/audio_on`]!.t2v).toBe(
        pricing.credits[`per_sec/${mode}`]!.t2v
      );
      for (const duration of [3, 30]) {
        const estimate = quote({
          prompt: "A paper boat.",
          settings: { resolution, duration },
        });
        expect(estimate.status).toBe("priced");
        expect(estimate.usd).toBeCloseTo(
          duration * pricing.credits[`per_sec/${mode}`]!.t2v,
          9
        );
      }
    }
    for (const settings of [
      { duration: 2 },
      { duration: 31 },
      { resolution: "4k" },
    ])
      expect(quote({ settings }).status).toBe("unavailable");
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

  it("matches the recorded edit and charges each reference once per task", () => {
    expect(quote(request.settings)).toMatchObject({
      status: "priced",
      usd: 0.066,
      warnings: [],
    });
    const refs = [
      ...request.contents,
      { type: "element", id: "sky", element_id: "e1" },
    ];
    expect(quote({ resolution: "4k", n: 9 }, refs).usd).toBeCloseTo(
      9 * 0.094 + 2 * 0.003,
      9
    );
    expect(quote({ resolution: "8k", result_type: "series" }).usd).toBeCloseTo(
      4 * 0.157 + 0.003,
      9
    );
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
