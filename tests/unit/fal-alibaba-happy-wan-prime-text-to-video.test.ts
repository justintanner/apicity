import { describe, expect, it } from "vitest";
import { computeEstimate } from "@apicity/cost";
import { createFal } from "@apicity/fal";
import { FAL_ENDPOINT_REQUEST_SCHEMAS } from "@apicity/fal/zod";

const endpoint = "alibaba/happy-wan/prime/text-to-video";
const fal = createFal({ apiKey: "fal-test-key" });
const schema = fal.run.alibaba.happyWan.prime.textToVideo.schema;
const prompt = "A cat slowly blinks.";

describe("HappyWan Prime text-to-video", () => {
  it("widens HappyWan text-to-video with 4k resolution and optional hdr", () => {
    expect(schema).toBe(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]);
    expect(schema).not.toBe(fal.run.alibaba.happyWan.textToVideo.schema);
    expect(schema.parse({ prompt })).toEqual({
      prompt,
      resolution: "1080p",
      aspect_ratio: "adaptive",
      duration: 5,
      audio: true,
      enable_safety_checker: true,
      hdr: false,
    });
    expect(schema.parse({ prompt, resolution: "4k", hdr: true })).toMatchObject(
      {
        resolution: "4k",
        hdr: true,
      }
    );
    expect(
      schema.safeParse({ prompt, resolution: "4k", hdr: false }).success
    ).toBe(true);
    expect(schema.safeParse({ prompt, resolution: "4k" }).success).toBe(true);
    expect(
      schema.safeParse({ prompt, resolution: "480p", hdr: false }).success
    ).toBe(true);
  });

  it("rejects hdr without resolution 4k and values outside the contract", () => {
    for (const fields of [
      { hdr: true },
      { resolution: "480p", hdr: true },
      { resolution: "720p", hdr: true },
      { resolution: "1080p", hdr: true },
    ]) {
      const parsed = schema.safeParse({ prompt, ...fields });
      expect(parsed.success).toBe(false);
      if (!parsed.success) {
        expect(parsed.error.issues[0]).toMatchObject({
          path: ["hdr"],
          message: "hdr requires resolution 4k",
        });
      }
    }
    expect(schema.safeParse({ prompt, resolution: "8k" }).success).toBe(false);
  });

  it.each([
    ["480p", undefined, 0.136],
    ["720p", undefined, 0.28],
    ["1080p", undefined, 0.56],
    ["4k", undefined, 1.02],
    ["4k", false, 1.02],
    ["4k", true, 1.18],
  ] as const)(
    "prices two seconds at %s (hdr=%s) at the card's list rate",
    (resolution, hdr, usd) => {
      expect(
        computeEstimate({
          provider: "fal",
          endpoint,
          payload: {
            resolution,
            duration: 2,
            ...(hdr === undefined ? {} : { hdr }),
          },
        }).usd
      ).toBeCloseTo(usd);
    }
  );

  it("prices the five-second card examples and fails closed on invalid hdr or durations", () => {
    expect(
      computeEstimate({ provider: "fal", endpoint, payload: {} }).usd
    ).toBeCloseTo(1.4);
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: { resolution: "4k" },
      }).usd
    ).toBeCloseTo(2.55);
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: { resolution: "4k", hdr: true },
      }).usd
    ).toBeCloseTo(2.95);
    for (const payload of [
      { hdr: true },
      { resolution: "480p", hdr: true },
      { resolution: "720p", hdr: true },
      { resolution: "1080p", hdr: true },
      { resolution: "4k", hdr: "yes" },
      { resolution: "8k" },
    ]) {
      const est = computeEstimate({ provider: "fal", endpoint, payload });
      expect(est.usd).toBe(0);
      expect(est.warnings.length).toBeGreaterThan(0);
    }
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: { duration: null },
      }).warnings
    ).toEqual([expect.stringContaining("could not derive units")]);
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: { resolution: "480p", duration: null },
        costHints: { durationSeconds: 3 },
      }).usd
    ).toBeCloseTo(0.204);
    for (const duration of [1, 2.5, 46]) {
      expect(
        computeEstimate({ provider: "fal", endpoint, payload: { duration } })
          .warnings
      ).toEqual([expect.stringContaining("could not derive units")]);
    }
  });
});
