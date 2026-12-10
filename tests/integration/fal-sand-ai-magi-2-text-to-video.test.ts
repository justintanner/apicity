import { afterEach, describe, expect, it } from "vitest";
import { createFal, FalError } from "@apicity/fal";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";

describe("fal MAGI-2 text-to-video", () => {
  let ctx: PollyContext;
  afterEach(async () => {
    await teardownPolly(ctx);
  });

  // The queue keys status on the app id (sand-ai/magi-2), and a request id
  // it never issued is a 404.
  it("reads a queue request that does not exist without a paid call", async () => {
    ctx = setupPolly("fal/sand-ai-magi-2-text-to-video-status-not-found");
    const provider = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
    });
    const err = await provider.v1.queue
      .status({
        endpoint_id: "sand-ai/magi-2",
        request_id: "00000000-0000-4000-8000-000000000002",
      })
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(FalError);
    expect((err as FalError).status).toBe(404);
    expect((err as FalError).body).toEqual({ status: "NOT_FOUND" });
  });

  // The minimal call: the required prompt and the shortest duration, every
  // other field at its default (16:9, generated audio on).
  it("renders the shortest 4 s clip at 1080p from a short prompt", async () => {
    ctx = setupPolly("fal/sand-ai-magi-2-text-to-video");
    const provider = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
      timeout: 900000,
    });
    const result = await provider.run.sandAi.magi2.textToVideo({
      prompt: "A cat slowly blinks.",
      duration: 4,
    });
    expect(result.video.url).toMatch(/^https:\/\//);
    expect(typeof result.seed).toBe("number");
  }, 900000);
});
