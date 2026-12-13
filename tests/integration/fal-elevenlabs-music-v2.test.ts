import { afterEach, describe, expect, it } from "vitest";
import { createFal, FalError } from "@apicity/fal";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";

describe("fal ElevenLabs Music v2", () => {
  let ctx: PollyContext;
  afterEach(async () => {
    await teardownPolly(ctx);
  });

  // The queue keys status on the app id (elevenlabs/music), and a request id
  // it never issued is a 404.
  it("reads a queue request that does not exist without a paid call", async () => {
    ctx = setupPolly("fal/elevenlabs-music-v2-status-not-found");
    const provider = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
    });
    const err = await provider.v1.queue
      .status({
        endpoint_id: "elevenlabs/music",
        request_id: "00000000-0000-4000-8000-000000000001",
      })
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(FalError);
    expect((err as FalError).status).toBe(404);
    expect((err as FalError).body).toEqual({ status: "NOT_FOUND" });
  });

  // The minimal call: the shortest length (3000 ms, billed as one rounded-up
  // minute) with the instrumental switch on.
  it("generates a 3 s instrumental from a short prompt", async () => {
    ctx = setupPolly("fal/elevenlabs-music-v2");
    const provider = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
      timeout: 900000,
    });
    const result = await provider.run.elevenlabs.music.v2({
      prompt: "Calm solo piano instrumental",
      music_length_ms: 3000,
      force_instrumental: true,
    });
    expect(result.audio.url).toMatch(/^https:\/\//);
  }, 900000);
});
