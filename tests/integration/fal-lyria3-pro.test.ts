import { afterEach, describe, expect, it } from "vitest";
import { createFal, FalError } from "@apicity/fal";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";

describe("fal Google Lyria 3 Pro", () => {
  let ctx: PollyContext;
  afterEach(async () => {
    await teardownPolly(ctx);
  });

  // The queue keys status on the app id (fal-ai/lyria3), and a request id it
  // never issued is a 404.
  it("reads a queue request that does not exist without a paid call", async () => {
    ctx = setupPolly("fal/lyria3-pro-status-not-found");
    const provider = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
    });
    const err = await provider.v1.queue
      .status({
        endpoint_id: "fal-ai/lyria3",
        request_id: "00000000-0000-4000-8000-000000000001",
      })
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(FalError);
    expect((err as FalError).status).toBe(404);
    expect((err as FalError).body).toEqual({ status: "NOT_FOUND" });
  });

  // The minimal call: short instrumental prompt with every optional field at
  // its default.
  it("generates instrumental music from a minimal prompt", async () => {
    ctx = setupPolly("fal/lyria3-pro");
    const provider = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
      timeout: 900000,
    });
    const result = await provider.run.falAi.lyria3.pro({
      prompt: "Calm solo piano instrumental",
    });
    expect(result.audio.url).toMatch(/^https:\/\//);
  }, 900000);
});
