import { afterEach, describe, expect, it } from "vitest";

import { BachError, createBach } from "@apicity/bach";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";

describe("bach api.vdr.video.v2.retrieve integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  // The docs do not say what an unknown task answers; this recording does.
  it("surfaces Bach's 404 for an unknown video task", async () => {
    ctx = setupPolly("bach/video-task-not-found");
    const bach = createBach({
      apiKey: process.env.BACH_API_KEY ?? "bach-test-key",
    });

    const error = await bach.api.vdr.video.v2
      .retrieve("00000000-0000-4000-8000-000000000000")
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(BachError);
    expect(error).toMatchObject({
      name: "BachError",
      status: 404,
      code: 1200,
      message:
        "Bach API error 404: Invalid request. The requested resource does not exist or is not available",
      body: { code: 1200, data: {} },
    });
  });

  it("surfaces Bach's 401 for an invalid key", async () => {
    ctx = setupPolly("bach/invalid-key");
    const bach = createBach({ apiKey: "sk-bach-invalid" });

    const error = await bach.api.vdr.video.v2
      .retrieve("11111111-1111-4111-8111-111111111111")
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(BachError);
    expect(error).toMatchObject({
      name: "BachError",
      status: 401,
      code: 1100,
      message: "Bach API error 401: Authentication Failed.",
    });
  });
});
