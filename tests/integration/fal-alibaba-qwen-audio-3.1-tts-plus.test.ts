import { afterEach, describe, expect, it } from "vitest";
import { createFal, FalError } from "@apicity/fal";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";

describe("fal Alibaba Qwen-Audio-3.1-TTS Plus", () => {
  let ctx: PollyContext;
  afterEach(async () => {
    await teardownPolly(ctx);
  });

  // The queue keys status on the app id (alibaba/qwen-audio-3.1-tts), and a
  // request id it never issued is a 404.
  it("reads a queue request that does not exist without a paid call", async () => {
    ctx = setupPolly("fal/alibaba-qwen-audio-3.1-tts-plus-status-not-found");
    const provider = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
    });
    const err = await provider.v1.queue
      .status({
        endpoint_id: "alibaba/qwen-audio-3.1-tts",
        request_id: "00000000-0000-4000-8000-000000000001",
      })
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(FalError);
    expect((err as FalError).status).toBe(404);
    expect((err as FalError).body).toEqual({ status: "NOT_FOUND" });
  });

  // The minimal call: short text ("Hello.", 6 chars) with every optional field
  // at its default (voice longanhuan_v3.1, language Auto).
  it("synthesizes speech from a short text prompt", async () => {
    ctx = setupPolly("fal/alibaba-qwen-audio-3.1-tts-plus");
    const provider = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
      timeout: 900000,
    });
    const result = await provider.run.alibaba.qwenAudio3p1Tts.plus({
      text: "Hello.",
    });
    expect(result.audio.url).toMatch(/^https:\/\//);
  }, 900000);
});
