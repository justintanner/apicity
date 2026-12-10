import { describe, expect, it } from "vitest";
import { type FalMinimaxH3Flf2vTrainerRequest } from "@apicity/fal";
import { FalMinimaxH3Flf2vTrainerRequestSchema as schema } from "@apicity/fal/zod";
import { computeEstimate } from "../../packages/provider/cost/src/compute";
import { FAL_DYNAMIC_PRICING_ENDPOINTS } from "../../packages/provider/cost/src/pricing/fal";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

const endpoint = "minimax/h3/flf2v/trainer";
const recorded = {
  training_data_url:
    "https://v3b.fal.media/files/b/0ab058c4/3llAgREfXZoh36mMnJYKX_h3-t2v-trainer.zip",
  number_of_steps: 1,
  auto_scale_input: true,
  trigger_phrase: "apct cat",
} satisfies FalMinimaxH3Flf2vTrainerRequest;

function accepts(body: Record<string, unknown>): boolean {
  return schema.safeParse({ ...recorded, ...body }).success;
}

describe("MiniMax H3 first-last-frame trainer", () => {
  it("describes the documented fields in order", () => {
    expect(Object.keys(schema.shape)).toEqual([
      "training_data_url",
      "rank",
      "number_of_steps",
      "learning_rate",
      "number_of_frames",
      "frame_rate",
      "resolution",
      "aspect_ratio",
      "trigger_phrase",
      "first_frame_conditioning_p",
      "auto_scale_input",
      "split_input_into_scenes",
      "split_input_duration_threshold",
      "debug_dataset",
      "strict_dataset",
      "last_frame_conditioning_p",
      "first_last_frame_conditioning_p",
    ]);
  });

  it("requires only the archive URL and keeps upstream defaults", () => {
    expect(schema.safeParse(recorded).success).toBe(true);
    const parsed = schema.safeParse({
      training_data_url: recorded.training_data_url,
    });
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.number_of_steps).toBe(2000);
    expect(parsed.data.rank).toBe(32);
    expect(parsed.data.number_of_frames).toBe(73);
    expect(parsed.data.resolution).toBe("medium");
    expect(parsed.data.aspect_ratio).toBe("16:9");
    expect(parsed.data.first_frame_conditioning_p).toBe(0.2);
    expect(parsed.data.last_frame_conditioning_p).toBe(0.2);
    expect(parsed.data.first_last_frame_conditioning_p).toBe(0.4);
    expect(parsed.data.auto_scale_input).toBe(false);
    expect(schema.safeParse({}).success).toBe(false);
    expect(accepts({ number_of_steps: 1 })).toBe(true);
    expect(accepts({ number_of_steps: 15000 })).toBe(true);
    expect(accepts({ number_of_steps: 0 })).toBe(false);
    expect(accepts({ number_of_steps: 15001 })).toBe(false);
    expect(accepts({ number_of_steps: 1.5 })).toBe(false);
    expect(accepts({ rank: 32 })).toBe(true);
    expect(accepts({ rank: 24 })).toBe(false);
    expect(accepts({ number_of_frames: 73 })).toBe(true);
    expect(accepts({ number_of_frames: 24 })).toBe(false);
    expect(accepts({ resolution: "low" })).toBe(true);
    expect(accepts({ resolution: "480P" })).toBe(false);
    expect(accepts({ aspect_ratio: "9:16" })).toBe(true);
    expect(accepts({ first_frame_conditioning_p: 0 })).toBe(true);
    expect(accepts({ last_frame_conditioning_p: 1 })).toBe(true);
    expect(accepts({ first_last_frame_conditioning_p: 1 })).toBe(true);
    expect(accepts({ first_last_frame_conditioning_p: 1.1 })).toBe(false);
    expect(accepts({ unknown_field: 1 })).toBe(true);
  });

  it("prices requested training steps and the documented default", () => {
    const estimate = computeEstimate({
      provider: "fal",
      endpoint,
      payload: recorded,
    });
    // steps=1 still bills the 100-step trainer floor observed on t2v.
    expect(estimate.usd).toBeCloseTo(1, 10);
    expect(estimate.breakdown).toMatchObject({
      units: 100,
      unit: "generations",
    });
    expect(estimate.warnings).toEqual([]);
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: { training_data_url: recorded.training_data_url },
      }).usd
    ).toBeCloseTo(20, 10);
    expect(
      computeEstimate({
        provider: "fal",
        endpoint,
        payload: { ...recorded, number_of_steps: 2 },
      }).usd
    ).toBeCloseTo(1, 10);
    expect(FAL_DYNAMIC_PRICING_ENDPOINTS).not.toContain(endpoint);
    expect(MODEL_SLUGS.fal[endpoint]).toBe("h3flf2vt");
    expect(MODEL_DISPLAY.fal[endpoint]).toBe("MiniMax H3 FLF2V Trainer");
  });
});
