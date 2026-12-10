import { describe, expect, it } from "vitest";
import { FalBytedanceSeedreamV5FlashLayerizeRequestSchema as schema } from "@apicity/fal/zod";
import { computeEstimate } from "../../packages/provider/cost/src/compute";

const endpoint = "bytedance/seedream/v5/flash/layerize";
const payload = {
  image_url:
    "https://v3b.fal.media/files/b/0a8b90e0/BFLE9VDlZqsryU-UA3BoD_image_004.png",
  prompt: "A red panda waves once, then holds still.",
};

describe("Bytedance Seedream V5 Flash Layerize", () => {
  it("accepts the minimal documented request and keeps an unknown field", () => {
    expect(schema.safeParse(payload).success).toBe(true);
    expect(schema.safeParse({ ...payload, legacy: true }).success).toBe(true);
  });

  it("bills each returned image and does not invent a count", () => {
    const missing = computeEstimate({ provider: "fal", endpoint, payload });
    expect(missing.usd).toBe(0);
    expect(missing.warnings[0]).toContain("outputImages");
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload,
        costHints: { outputImages: 2 },
      }).usd
    ).toBeCloseTo(0.027 * 2);
  });
});
