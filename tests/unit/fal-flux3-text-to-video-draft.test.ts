import { describe, expect, it } from "vitest";
import { FalFlux3TextToVideoDraftRequestSchema as schema } from "@apicity/fal/zod";
import { computeEstimate } from "../../packages/provider/cost/src/compute";

const endpoint = "blackforestlabs/flux-3/text-to-video/draft";

describe("FLUX 3 text-to-video draft", () => {
  it("uses auto defaults and validates numeric duration boundaries", () => {
    expect(schema.parse({ prompt: "A paper boat" })).toEqual({
      prompt: "A paper boat",
      duration: "auto",
      aspect_ratio: "auto",
      generate_audio: true,
      safety_tolerance: 2,
    });
    for (const duration of [5, 20, "auto"]) {
      expect(schema.safeParse({ prompt: "boat", duration }).success).toBe(true);
    }
    for (const duration of [4, 21, 5.5, "5"]) {
      expect(schema.safeParse({ prompt: "boat", duration }).success).toBe(
        false
      );
    }
    expect(
      schema.safeParse({ prompt: "boat", safety_tolerance: 5 }).success
    ).toBe(false);
    expect(schema.safeParse({}).success).toBe(false);
    expect(Object.keys(schema.shape)).not.toContain("resolution");
  });

  it("prices explicit duration and requires a hint for auto", () => {
    const estimate = (payload: Record<string, unknown>) =>
      computeEstimate({ provider: "fal", endpoint, payload });
    expect(estimate({ duration: 5, generate_audio: false }).usd).toBeCloseTo(
      0.3,
      10
    );
    expect(estimate({ duration: 20, generate_audio: true }).usd).toBeCloseTo(
      1.2,
      10
    );
    expect(estimate({ duration: "auto" }).warnings.length).toBeGreaterThan(0);
    expect(estimate({}).warnings.length).toBeGreaterThan(0);
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: { duration: "auto" },
        costHints: { durationSeconds: 5 },
      }).usd
    ).toBeCloseTo(0.3, 10);
  });
});
