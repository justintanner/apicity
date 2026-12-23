import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { computeEstimate, type CostHints } from "@apicity/cost";
import { createNunchux } from "@apicity/nunchux";

// The price feed and Nunchux's free 400s, read 2026-12-23 (ac-bxhiin).
const evidence = JSON.parse(
  readFileSync(
    "tests/fixtures/nunchux-evidence/nunchux-seedance-2-6-2026-12-23.json",
    "utf8"
  )
) as {
  model: string;
  feeds: Record<
    string,
    {
      v2_only: boolean;
      prices: Array<{
        basis: string;
        credits: number;
        match: { resolution: string; video_input: boolean };
      }>;
    }
  >;
  probes: Array<{
    label: string;
    request: { resolution: string };
    status: number;
    response: { code: string; message: string };
  }>;
};
const model = evidence.model;
const { schema } = createNunchux().v2.bytedance.contents.generations.tasks;

const text = { type: "text", text: "The cat blinks slowly." };
const image = (role: string) => ({
  type: "image_url",
  role,
  image_url: { url: "https://example.com/cat.jpg" },
});
const video = {
  type: "video_url",
  role: "reference_video",
  video_url: { url: "https://example.com/clip.mp4" },
};
const audio = {
  type: "audio_url",
  role: "reference_audio",
  audio_url: { url: "https://example.com/clip.mp3" },
};
const accepts = (body: Record<string, unknown>) =>
  schema.safeParse({ model, content: [text], ...body }).success;

describe("Nunchux Seedance 2.6 request", () => {
  it.each([
    ["text-to-video", [text]],
    ["image-to-video", [text, image("first_frame")]],
    ["first and last frame", [text, image("first_frame"), image("last_frame")]],
    ["reference images", [text, image("reference_image")]],
    ["reference video", [text, video]],
    ["mixed references", [text, image("reference_image"), video, audio]],
  ])("takes %s content", (_task, content) => {
    for (const resolution of ["720p", "1080p", "4k", undefined])
      expect(accepts({ content, resolution, duration: 4 })).toBe(true);
  });

  it("rejects frames mixed with references and out-of-range lengths", () => {
    expect(accepts({ content: [text, image("first_frame"), video] })).toBe(
      false
    );
    expect(accepts({ content: [image("first_frame"), text] })).toBe(false);
    for (const [duration, ok] of [
      [3, false],
      [4, true],
      [30, true],
      [31, false],
    ] as const)
      expect(accepts({ duration }), String(duration)).toBe(ok);
  });

  it("refuses 480p in Nunchux's own words", () => {
    const probe = evidence.probes.find((p) => p.label === "v2-480p")!;
    expect(probe.status).toBe(400);
    expect(probe.response.message).toContain("(supported: 720p, 1080p, 4k)");
    const result = schema.safeParse({
      model,
      content: [text],
      resolution: "480p",
    });
    expect(result.error?.issues.map((i) => [i.path, i.message])).toEqual([
      [
        ["resolution"],
        "Resolution '480p' is not available for dreamina-seedance-2-6-261215 (supported: 720p, 1080p, 4k).",
      ],
    ]);
  });

  it("keeps Seedance 2.5 Flash at 480p and 720p", () => {
    const flash = (resolution: string) =>
      accepts({ model: "dreamina-seedance-2-5-flash-261115", resolution });
    expect(["480p", "720p", "1080p", "4k"].map(flash)).toEqual([
      true,
      true,
      false,
      false,
    ]);
  });

  it("opens the model alias to /v2-only ids alone", () => {
    // /v1 does not know 2.6, and /v2-only is what the feed says.
    expect(evidence.feeds["https://api.nunchux.com/pricing"]!.v2_only).toBe(
      true
    );
    expect(
      evidence.probes.find((p) => p.label === "v1-bogus-resolution")!.response
        .message
    ).toContain(`Unknown ByteDance model: ${model}`);
    for (const [id, ok] of [
      ["dreamina-seedance-2-6-270101", true],
      ["dreamina-seedance-2-6-flash-261215", true],
      ["dreamina-seedance-2-5-flash-270101", true],
      ["dreamina-seedance-3-0-270601", true],
      ["dreamina-seedance-2-5-260628", false],
      ["dreamina-seedance-2-0-fast-260128", false],
      ["dreamina-seedance-2-6", false],
      ["seedance", false],
    ] as const)
      expect(accepts({ model: id }), id).toBe(ok);
  });
});

describe("Nunchux Seedance 2.6 pricing", () => {
  const estimate = (body: Record<string, unknown>, costHints?: CostHints) =>
    computeEstimate({
      provider: "nunchux",
      payload: { model, content: [text], duration: 4, ...body },
      costHints,
    });
  const prices = evidence.feeds["https://api.nunchux.com/pricing"]!.prices;
  // 16:9 frame area at each tier, from ByteDance's size table.
  const area: Record<string, number> = {
    "720p": 1280 * 720,
    "1080p": 1920 * 1080,
    "4k": 3840 * 2160,
  };

  it("matches every feed row", () => {
    expect(prices).toHaveLength(6);
    for (const { basis, credits, match } of prices) {
      expect(basis).toBe("per_1m_tokens");
      const { resolution, video_input } = match;
      const result = video_input
        ? estimate(
            { resolution, content: [text, video] },
            { inputDurationSeconds: 6 }
          )
        : estimate({ resolution });
      const frames = 24 * (video_input ? 10 : 4) + 1;
      const tokens = Math.round((area[resolution]! * frames) / 1024);
      const label = `${resolution} ${video_input}`;
      expect(result.warnings, label).toEqual([]);
      expect(result.rateAsOf, label).toBe("2026-12-23");
      expect(result.usd, label).toBeCloseTo((tokens * credits) / 1e6, 9);
    }
  });

  // The recorded 4 s call on cat1.jpg returned 834x1112 (3:4) at 97 frames:
  // 87,850 completion tokens, and credits_remaining fell by 1.027845.
  it("reproduces the recorded bill", () => {
    const content = [text, image("first_frame")];
    const result = estimate({ content }, { aspectRatio: "3:4" });
    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(1.027845, 9);
  });

  it.each<[string, Record<string, unknown>, string]>([
    ["480p", { resolution: "480p" }, "prices 720p, 1080p and 4k"],
    ["31 s", { duration: 31 }, "Seedance 2.6 accepts at most 30"],
    [
      "an unknown clip length",
      { content: [text, video] },
      "inputDurationSeconds",
    ],
    [
      "an unknown frame shape",
      { content: [text, image("first_frame")] },
      "aspectRatio",
    ],
  ])("fails closed on %s", (_name, body, warning) => {
    const { usd, warnings } = estimate(body);
    expect(usd).toBe(0);
    expect(warnings.join(" ")).toContain(warning);
  });
});
