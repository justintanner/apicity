import { describe, expect, expectTypeOf, it } from "vitest";
import { z } from "zod";
import {
  createFal,
  type FalBytedanceSeedance2p5FlashTextToVideoRequest,
  type FalBytedanceSeedance2p5FlashTextToVideoParsedRequest,
} from "@apicity/fal";
import {
  FAL_ENDPOINT_REQUEST_SCHEMAS,
  FalBytedanceSeedance2p5FlashTextToVideoRequestSchema as schema,
} from "@apicity/fal/zod";
import { computeEstimate } from "../../packages/provider/cost/src/compute";
import {
  MODEL_DISPLAY,
  MODEL_SLUGS,
} from "../../packages/provider/cost/src/slugs";

const endpoint = "bytedance/seedance-2.5/flash/text-to-video";

describe("Seedance 2.5 Flash text-to-video", () => {
  it("exposes the same schema and callable through both public paths", () => {
    const fal = createFal({ apiKey: "test-key" });
    const call = fal.run.bytedance.seedance2p5.flash.textToVideo;
    expect(call).toBe(fal.post.run.bytedance.seedance2p5.flash.textToVideo);
    expect(call.schema).toBe(schema);
    expect(FAL_ENDPOINT_REQUEST_SCHEMAS[endpoint]).toBe(schema);
    expectTypeOf<FalBytedanceSeedance2p5FlashTextToVideoRequest>().toEqualTypeOf<
      z.input<typeof schema>
    >();
    expectTypeOf<FalBytedanceSeedance2p5FlashTextToVideoParsedRequest>().toEqualTypeOf<
      z.output<typeof schema>
    >();
  });

  it("requires a prompt and applies the documented defaults", () => {
    expect(schema.safeParse({}).success).toBe(false);
    expect(schema.parse({ prompt: "A paper boat." })).toEqual({
      prompt: "A paper boat.",
      resolution: "720p",
      duration: "auto",
      aspect_ratio: "auto",
      generate_audio: true,
      bitrate_mode: "standard",
      codec: "auto",
      output_format: "mp4",
      return_last_frame: false,
    });
    expect(
      schema.safeParse({
        prompt: "A paper boat.",
        resolution: "480p",
        duration: "30",
        aspect_ratio: "21:9",
        generate_audio: false,
        bitrate_mode: "high",
        codec: "H265",
        output_format: "mov",
        return_last_frame: true,
        end_user_id: null,
      }).success
    ).toBe(true);
    for (const payload of [
      { prompt: "A paper boat.", resolution: "1080p" },
      { prompt: "A paper boat.", duration: "3" },
      { prompt: "A paper boat.", aspect_ratio: "5:4" },
      { prompt: "A paper boat.", output_format: "webm" },
      { prompt: "A paper boat.", codec: "h264" },
    ]) {
      expect(schema.safeParse(payload).success).toBe(false);
    }
  });

  it("prices 480p and 720p tokens and fails closed otherwise", () => {
    expect(MODEL_SLUGS.fal[endpoint]).toBe("sd2p5flash");
    expect(MODEL_DISPLAY.fal[endpoint]).toBe("Seedance 2.5 Flash");
    const estimate = (payload: Record<string, unknown>) =>
      computeEstimate({ provider: "fal", endpoint, payload });
    // 640 x 640 x (24 * 4 + 1) / 1024 = 38,800 tokens at $0.014 / 1,000.
    expect(
      estimate({
        prompt: "A paper boat.",
        resolution: "480p",
        duration: "4",
        aspect_ratio: "1:1",
      }).usd
    ).toBeCloseTo(38.8 * 0.014, 10);
    // 1280 x 720 x 97 / 1024 = 87,300 tokens.
    expect(
      estimate({
        prompt: "A paper boat.",
        resolution: "720p",
        duration: "4",
        aspect_ratio: "16:9",
      }).usd
    ).toBeCloseTo(87.3 * 0.014, 10);
    expect(
      estimate({ prompt: "A paper boat.", duration: "4", aspect_ratio: "1:1" })
        .usd
    ).toBeCloseTo(87.3 * 0.014, 10);
    expect(
      estimate({
        prompt: "A paper boat.",
        resolution: "480p",
        aspect_ratio: "1:1",
      }).warnings[0]
    ).toContain('duration "auto"');
    expect(
      estimate({
        prompt: "A paper boat.",
        resolution: "480p",
        duration: "4",
      }).warnings[0]
    ).toContain("aspect_ratio");
    expect(
      estimate({
        prompt: "A paper boat.",
        resolution: "1080p",
        duration: "4",
        aspect_ratio: "1:1",
      }).warnings[0]
    ).toContain("no published rate");
  });
});
