import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { computeEstimate, estimateEndpoint } from "@apicity/cost";
import type { HarEntry } from "../har-data";

const RECORDING =
  "tests/recordings/agnes_117666929/agnes-video-3-0-preview-timeout_301005105/recording.har";

function recordedPayload(): Record<string, unknown> {
  const har = JSON.parse(readFileSync(RECORDING, "utf8")) as {
    log: { entries: HarEntry[] };
  };
  return JSON.parse(har.log.entries[0]!.request.postData!.text!) as Record<
    string,
    unknown
  >;
}

const quote = (payload: Record<string, unknown>, durationSeconds?: number) =>
  computeEstimate({
    provider: "agnes",
    payload,
    costHints: { durationSeconds },
  });

describe("Agnes Video 3.0 Preview pricing", () => {
  it("prices the recorded 5 s 1080P create at the 0.40 USD list price", () => {
    const payload = recordedPayload();
    expect(payload).toMatchObject({
      model: "agnes-video-3.0-preview",
      seconds: "5",
      size: "1080P",
    });
    const estimate = quote(payload);
    expect(estimate.warnings).toEqual([]);
    expect(estimate.usd).toBeCloseTo(0.4, 9);
  });

  it("bills each output second at 0.08 USD, 1080P by default", () => {
    const base = {
      model: "agnes-video-3.0-preview",
      prompt: "A cat",
      mode: "text",
    };
    expect(quote({ ...base, seconds: "10" }).usd).toBeCloseTo(0.8, 9);
    expect(quote({ ...base, seconds: "8", size: "1080P" }).usd).toBeCloseTo(
      0.64,
      9
    );
  });

  it("prices an absent duration only from costHints.durationSeconds", () => {
    const base = { model: "agnes-video-3.0-preview", prompt: "A cat" };
    expect(quote(base, 6).usd).toBeCloseTo(0.48, 9);
    for (const hint of [undefined, 0, -1]) {
      const estimate = quote(base, hint);
      expect(estimate.usd).toBe(0);
      expect(estimate.warnings.length).toBeGreaterThan(0);
    }
  });

  it("fails closed on a malformed duration or an unpriced resolution", () => {
    const base = { model: "agnes-video-3.0-preview", prompt: "A cat" };
    for (const seconds of ["5.5", "0", "five", ""]) {
      const estimate = quote({ ...base, seconds }, 5);
      expect(estimate.usd, seconds).toBe(0);
      expect(estimate.warnings.length, seconds).toBeGreaterThan(0);
    }
    const estimate = quote({ ...base, seconds: "5", size: "720P" });
    expect(estimate.usd).toBe(0);
    expect(estimate.warnings.length).toBeGreaterThan(0);
  });

  it("classifies the endpoints: create metered, query free", () => {
    const create = estimateEndpoint({
      provider: "agnes",
      method: "POST",
      dotPath: "v1.videos",
      payload: recordedPayload(),
    });
    expect(create).toMatchObject({
      status: "priced",
      billing: { kind: "metered", unit: "seconds" },
    });
    expect(create.usd).toBeCloseTo(0.4, 9);

    const query = estimateEndpoint({
      provider: "agnes",
      method: "GET",
      dotPath: "agnesapi",
      payload: {},
    });
    expect(query).toMatchObject({
      status: "zero",
      usd: 0,
      billing: { kind: "free" },
    });
  });
});
