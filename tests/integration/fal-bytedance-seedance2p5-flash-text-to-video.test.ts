import { afterEach, describe, expect, it } from "vitest";
import {
  createFal,
  FalError,
  type FalBytedanceSeedance2p5FlashTextToVideoRequest,
} from "@apicity/fal";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import { scaleTimeout } from "../time-scale";

describe("fal Seedance 2.5 Flash text-to-video", () => {
  let ctx: PollyContext | undefined;
  afterEach(async () => {
    if (ctx) await teardownPolly(ctx);
    ctx = undefined;
  });

  // A free read: fal's queue keys requests by the app id
  // (bytedance/seedance-2.5), and a request id it never issued is a 404.
  it("reads a queue request that does not exist without a paid call", async () => {
    ctx = setupPolly(
      "fal/bytedance-seedance2p5-flash-text-to-video-status-not-found"
    );
    const provider = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
    });
    const err = await provider.v1.queue
      .status({
        endpoint_id: "bytedance/seedance-2.5",
        request_id: "00000000-0000-4000-8000-000000000000",
      })
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(FalError);
    expect((err as FalError).status).toBe(404);
    expect((err as FalError).body).toEqual({ status: "NOT_FOUND" });
  });

  // The cheapest call: the shortest duration (4 s) at 480p, prompt only.
  it(
    "generates 4 s at 480p from a prompt",
    async () => {
      ctx = setupPolly("fal/bytedance-seedance2p5-flash-text-to-video");
      const provider = createFal({
        apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
        timeout: 900000,
      });
      const payload = {
        prompt: "A paper boat drifts across a still pond.",
        resolution: "480p",
        duration: "4",
      } satisfies FalBytedanceSeedance2p5FlashTextToVideoRequest;
      expect(
        provider.run.bytedance.seedance2p5.flash.textToVideo.schema.safeParse(
          payload
        ).success
      ).toBe(true);
      const result =
        await provider.run.bytedance.seedance2p5.flash.textToVideo(payload);
      expect(result.video.url).toMatch(/^https?:\/\//);
      expect(typeof result.seed).toBe("number");
    },
    scaleTimeout(900000)
  );
});
