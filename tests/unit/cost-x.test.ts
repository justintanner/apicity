import { describe, expect, it } from "vitest";
import {
  computeEstimate,
  estimateEndpoint,
  MODEL_DISPLAY,
  MODEL_SLUGS,
  PRICING,
  type CostHints,
} from "@apicity/cost";

const estimate = (
  method: string,
  dotPath: string,
  payload = {},
  costHints?: CostHints
) => estimateEndpoint({ provider: "x", method, dotPath, payload, costHints });

describe("X pay-per-usage pricing", () => {
  it("prices a media-only post at the ordinary write rate", () => {
    expect(
      estimate("POST", "v2.tweets", { media: { media_ids: ["123"] } }).usd
    ).toBe(0.015);
    expect(
      computeEstimate({
        provider: "x",
        endpoint: "post",
        payload: { text: "https://example.com" },
      }).usd
    ).toBe(0.2);
  });

  it("does not infer resource counts from a request id or mutate the payload", () => {
    const payload = Object.freeze({ id: "123", resources: 5 });
    expect(estimate("GET", "v2.tweets", payload).status).toBe("unavailable");
    expect(estimate("GET", "v2.tweets", payload, { resources: 2 }).usd).toBe(
      0.01
    );
    expect(payload).toEqual({ id: "123", resources: 5 });
  });

  it("does not borrow the Media Metadata rate for media uploads", () => {
    const result = computeEstimate({
      provider: "x",
      endpoint: "media-upload",
      payload: {},
    });
    expect(result.warnings.join(" ")).toContain("console rate needed");
    expect(result.breakdown.perUnitUsd).toBeUndefined();
    expect(PRICING.x["media-upload"]).toBeUndefined();
  });

  it("registers every X pricing key for display", () => {
    expect(Object.keys(MODEL_SLUGS.x).sort()).toEqual(
      Object.keys(PRICING.x).sort()
    );
    expect(Object.keys(MODEL_DISPLAY.x).sort()).toEqual(
      Object.keys(PRICING.x).sort()
    );
  });
});
