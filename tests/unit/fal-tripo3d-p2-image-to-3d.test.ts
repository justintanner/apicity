import { describe, expect, it } from "vitest";
import { FalTripo3dP2ImageTo3dRequestSchema as schema } from "@apicity/fal/zod";
import { computeEstimate } from "../../packages/provider/cost/src/compute";

const endpoint = "tripo3d/p2/image-to-3d";
const payload = {
  image_url:
    "https://v3b.fal.media/files/b/0a8b90e0/BFLE9VDlZqsryU-UA3BoD_image_004.png",
};

describe("Tripo3d P2 Image To 3d", () => {
  it("accepts the minimal documented request and keeps an unknown field", () => {
    expect(schema.safeParse(payload).success).toBe(true);
    expect(schema.safeParse({ ...payload, legacy: true }).success).toBe(true);
  });

  it("prices each Tripo P2 texture tier per generated model", () => {
    expect(
      computeEstimate({ provider: "fal", endpoint, payload }).usd
    ).toBeCloseTo(1.1);
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: { ...payload, texture: false, pbr: false },
      }).usd
    ).toBeCloseTo(1);
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: { ...payload, texture_quality: "fast" },
      }).usd
    ).toBeCloseTo(1.1);
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: { ...payload, texture_quality: "detailed" },
      }).usd
    ).toBeCloseTo(1.2);
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: { ...payload, texture_quality: "extreme" },
      }).usd
    ).toBeCloseTo(1.3);
    // pbr alone enables textures, so omitting texture still bills the quality.
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: { ...payload, texture: false },
      }).usd
    ).toBeCloseTo(1.1);
    const unknown = computeEstimate({
      provider: "fal",
      endpoint,
      payload: { ...payload, texture_quality: "studio" },
    });
    expect(unknown.usd).toBe(0);
    expect(unknown.warnings[0]).toContain("no rate");
  });
});
