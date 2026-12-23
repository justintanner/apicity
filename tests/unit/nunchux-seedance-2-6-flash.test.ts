import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  computeEstimate,
  MODEL_DISPLAY,
  MODEL_SLUGS,
  type CostHints,
} from "@apicity/cost";
import { createNunchux } from "@apicity/nunchux";

// The price feed and Nunchux's free 400s, read 2026-12-23 (ac-l0b3cp).
const evidence = JSON.parse(
  readFileSync(
    "tests/fixtures/nunchux-evidence/nunchux-seedance-2-6-flash-2026-12-23.json",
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
const model = "dreamina-seedance-2-6-flash-261215";
const feed = evidence.feeds["https://api.nunchux.com/pricing"]!;
const { v1, v2 } = createNunchux();
const { schema } = v2.bytedance.contents.generations.tasks;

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

describe("Nunchux Seedance 2.6 Flash request", () => {
  it.each([
    ["text-to-video", [text]],
    ["image-to-video", [text, image("first_frame")]],
    ["first and last frame", [text, image("first_frame"), image("last_frame")]],
    ["mixed references", [text, image("reference_image"), video]],
  ])("takes %s content at 720p and 1080p", (_task, content) => {
    for (const resolution of ["720p", "1080p", undefined])
      expect(
        schema.safeParse({ model, content, resolution, duration: 30 }).success
      ).toBe(true);
  });

  it("refuses 480p and 4k in Nunchux's own words", () => {
    for (const resolution of ["480p", "4k"]) {
      const probe = evidence.probes.find(
        (p) => p.label === `v2-${resolution}`
      )!;
      expect(probe.status).toBe(400);
      expect(probe.response.message).toContain("(supported: 720p, 1080p)");
      const result = schema.safeParse({ model, content: [text], resolution });
      expect(result.error?.issues.map((i) => [i.path, i.message])).toEqual([
        [
          ["resolution"],
          `Resolution '${resolution}' is not available for ${model} (supported: 720p, 1080p).`,
        ],
      ]);
    }
  });

  it("is a /v2 model only, like its listed siblings", () => {
    expect(evidence.model).toBe(model);
    expect(feed.v2_only).toBe(true);
    expect(
      evidence.probes.find((p) => p.label === "v1-bogus-resolution")!.response
        .message
    ).toContain(`Unknown ByteDance model: ${model}`);
    const onV1 = (id: string) =>
      v1.bytedance.contents.generations.tasks.schema
        .safeParse({ model: id, content: [text] })
        .error?.issues.map((i) => [i.path, i.message]);
    for (const id of [
      model,
      "dreamina-seedance-2-6-261215",
      "dreamina-seedance-2-5-flash-261115",
    ])
      expect(onV1(id), id).toEqual([
        [
          ["model"],
          `model '${id}' is served on /v2 only: POST /v2/bytedance/contents/generations/tasks`,
        ],
      ]);
    expect(onV1("dreamina-seedance-2-5-260628")).toBeUndefined();
  });
});

describe("Nunchux Seedance 2.6 Flash pricing", () => {
  const estimate = (body: Record<string, unknown>, costHints?: CostHints) =>
    computeEstimate({
      provider: "nunchux",
      payload: { model, content: [text], duration: 4, ...body },
      costHints,
    });
  // 16:9 frame area at each tier, from ByteDance's size table.
  const area: Record<string, number> = {
    "720p": 1280 * 720,
    "1080p": 1920 * 1080,
  };

  it("matches every feed row", () => {
    expect(feed.prices).toHaveLength(4);
    for (const { basis, credits, match } of feed.prices) {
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

  // The recorded 4 s call on cat1.jpg returned a 3:4 clip: 87,850 completion
  // tokens, and credits_remaining fell by 0.412895.
  it("reproduces the recorded bill", () => {
    const content = [text, image("first_frame")];
    const result = estimate({ content }, { aspectRatio: "3:4" });
    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.412895, 9);
  });

  it.each<[string, Record<string, unknown>, string]>([
    ["480p", { resolution: "480p" }, "prices 720p and 1080p"],
    ["4k", { resolution: "4k" }, "prices 720p and 1080p"],
    ["31 s", { duration: 31 }, "Seedance 2.6 Flash accepts at most 30"],
    [
      "an unknown clip length",
      { content: [text, video] },
      "inputDurationSeconds",
    ],
  ])("fails closed on %s", (_name, body, warning) => {
    const { usd, warnings } = estimate(body);
    expect(usd).toBe(0);
    expect(warnings.join(" ")).toContain(warning);
  });

  it("has its own slug and display name", () => {
    expect(MODEL_SLUGS.nunchux[model]).toBe("sd2p6flash");
    expect(MODEL_DISPLAY.nunchux[model]).toBe("Seedance 2.6 Flash");
  });
});
