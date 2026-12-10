import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { classifyEstimate, estimateEndpoint, PRICING } from "@apicity/cost";

// Each correction docs/cost-learning-pass-1.md applied, pinned to what its
// committed recording billed at the price read on 2026-11-04. Each row's source
// date moves with it, so an old rate cannot come back unnoticed.
interface Recording {
  log: {
    entries: Array<{
      request: { url: string; postData?: { text?: string } };
      response: {
        headers: Array<{ name: string; value: string }>;
        content?: { text?: string };
      };
    }>;
  };
}

const read = (recording: string) =>
  JSON.parse(
    readFileSync(`tests/recordings/${recording}/recording.har`, "utf8")
  ) as Recording;

function payloadOf(har: Recording, url: RegExp): Record<string, unknown> {
  const submit = har.log.entries.find(
    (entry) => entry.request.postData?.text && url.test(entry.request.url)
  );
  return JSON.parse(submit!.request.postData!.text!) as Record<string, unknown>;
}

function billableUnits(har: Recording): number {
  for (const entry of har.log.entries) {
    const header = entry.response.headers.find(
      ({ name }) => name.toLowerCase() === "x-fal-billable-units"
    );
    if (header) return Number(header.value);
  }
  throw new Error("no x-fal-billable-units header");
}

const FAL = "fal_2801268556";

describe("fal corrections, at header units x the price on 2026-11-04", () => {
  it("floors a trainer's billed steps at 100, and counts more as asked", () => {
    const dotPath = "minimax.h3.t2v.trainer";
    const usd = (number_of_steps?: number) =>
      estimateEndpoint({
        provider: "fal",
        method: "POST",
        dotPath,
        payload: { training_data_url: "https://x", number_of_steps },
      }).usd;
    expect(usd(1)).toBeCloseTo(0.5, 6);
    expect(usd(99)).toBeCloseTo(0.5, 6);
    expect(usd(101)).toBeCloseTo(0.505, 6);
    expect(usd()).toBeCloseTo(10, 6);
  });

  it("states the whole Mureka song grid from the card", () => {
    expect(PRICING.fal["mureka/api/generate/song"]).toMatchObject({
      rates: {
        "mureka-7.6|lyrics": 0.03,
        "mureka-o2|lyrics": 0.045,
        "mureka-8|lyrics": 0.045,
        "mureka-9|lyrics": 0.045,
        "mureka-9.5|lyrics": 0.15,
        "mureka-7.6|prompt": 0.3,
        "mureka-o2|prompt": 0.3,
        "mureka-8|prompt": 0.3,
        "mureka-9|prompt": 0.3,
        "mureka-9.5|prompt": 0.5,
      },
    });
  });
});

// ac-cukhhs re-read these cards on 2026-11-16. The November promotion had
// ended. Header units still come from the promotional recording; the price is
// the published list rate that day. Vidu Q4 stays on list rates through
// 2026-11-30 and is pinned in its own tests.
describe("fal MiniMax H3 Max list rates, read 2026-11-16", () => {
  it("keeps fal-ai/vidu/q4 on list rates through 2026-11-30", () => {
    for (const key of [
      "fal-ai/vidu/q4/image-to-video",
      "fal-ai/vidu/q4/reference-to-video",
    ]) {
      expect(PRICING.fal[key]).toMatchObject({
        rates: {
          "540p": 0.045,
          "720p": 0.095,
          "1080p": 0.12,
          "2K": 0.19,
          "4K": 0.39,
        },
        source: { asOf: "2026-11-16" },
      });
    }
  });
});

// ac-56i8d6 re-read these cards on 2026-12-09. The pass had moved them to the
// 2026-11-04 list ($0.02/s at 480p and 768p, $0.06/s above) after the October
// promotion. Header units still come from the 5 s 480p recordings, billed at the
// promo's $0.01; the price is the published 480p list rate today. The pricing
// API's one unit price, $0.02 a second, is not reference-to-video's $0.025.
describe("fal HeyGen Video list rates, read 2026-12-09", () => {
  it("prices the 768p default at 5 s", () => {
    const usd = (dotPath: string) =>
      estimateEndpoint({
        provider: "fal",
        method: "POST",
        dotPath,
        payload: { prompt: "p" },
      }).usd;
    expect(usd("heygen.heygenVideo.textToVideo")).toBeCloseTo(0.175, 6);
    expect(usd("heygen.heygenVideo.imageToVideo")).toBeCloseTo(0.175, 6);
    expect(usd("heygen.heygenVideo.referenceToVideo")).toBeCloseTo(0.25, 6);
  });
});

// The three rows the pass left open, as ac-1m1poe settled them. fal states no
// USD on a call, so header units x a rate is the bill.
describe("fal rows the pass left open", () => {
  const responseOf = (har: Recording) =>
    JSON.parse(har.log.entries[0]!.response.content!.text!) as {
      video: { height: number; duration: number; num_frames: number };
    };

  it("prices Grok video extend at the bill its source explains", () => {
    const har = read(`${FAL}/xai-grok-imagine-video-extend-video_332223061`);
    const payload = payloadOf(har, /fal\.run/);
    const dotPath = "xai.grokImagineVideo.extendVideo";

    // tests/fixtures/jump.mp4 is 193 frames at 480p, and 4 new seconds at 24 fps
    // make the 289 frames the call returned, so the source ran 8 s.
    expect(payload.duration).toBe(4);
    const { video } = responseOf(har);
    expect(video.height).toBe(480);
    expect(video.num_frames).toBe(193 + 4 * 24);

    const hinted = estimateEndpoint({
      provider: "fal",
      method: "POST",
      dotPath,
      payload,
      costHints: { inputDurationSeconds: 8, inputResolution: "480p" },
    });
    expect(hinted.status).toBe("priced");
    expect(hinted.usd).toBeCloseTo(billableUnits(har) * 0.05, 6);
    expect(hinted.warnings).toEqual([]);
    expect(
      PRICING.fal["xai/grok-imagine-video/extend-video"]!.source?.asOf
    ).toBe("2026-11-04");

    // Without its source there is no figure, where this row used to quote 0.20.
    const bare = estimateEndpoint({
      provider: "fal",
      method: "POST",
      dotPath,
      payload,
    });
    expect(bare.usd).toBe(0);
    expect(bare.status).toBe("unavailable");
    expect(classifyEstimate(bare)).toBe("prohibitive");
    expect(bare.warnings[0]).toContain("costHints.inputDurationSeconds");
  });
});

// An edit bills both videos, and usage.duration, "used for billing", says so.
describe("Alibaba wan2.7-videoedit", () => {
  const har = read("alibaba_1329897167/wan-videoedit_1470878067");
  const payload = payloadOf(har, /video-synthesis/);
  const estimate = (costHints?: Record<string, unknown>) =>
    estimateEndpoint({
      provider: "alibaba",
      method: "POST",
      dotPath: "api.v1.services.aigc.videoGeneration.videoSynthesis",
      payload,
      costHints: { alibabaDeploymentScope: "International", ...costHints },
    });

  it("gives no figure without its source's length, where it once assumed 5 s", () => {
    const bare = estimate();
    expect(bare.usd).toBe(0);
    expect(bare.status).toBe("unavailable");
    expect(classifyEstimate(bare)).toBe("prohibitive");
    expect(bare.warnings[0]).toContain("costHints.inputDurationSeconds");
  });
});

describe("KIE corrections", () => {
  it("gives reference-to-video the shared ladder the feed now prints", () => {
    const rates = (key: string) =>
      (PRICING.kie[key] as unknown as { rates: Record<string, number> }).rates;
    expect(rates("pixverse-v6/reference-to-video")).toEqual(
      rates("pixverse-v6/text-to-video")
    );
  });
});
