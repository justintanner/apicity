import { afterEach, describe, expect, it } from "vitest";

import { AgnesError, createAgnes } from "@apicity/agnes";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";

describe("agnes agnesapi integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("surfaces Agnes's 404 for an unknown video task", async () => {
    ctx = setupPolly("agnes/video-task-not-found");
    const agnes = createAgnes({
      apiKey: process.env.AGNES_AI_API_KEY ?? "agnes-test-key",
    });

    const error = await agnes
      .agnesapi({
        video_id: "video_00000000000000000000",
        model_name: "agnes-video-3.0-preview",
      })
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(AgnesError);
    expect(error).toMatchObject({
      name: "AgnesError",
      status: 404,
      code: 404,
    });
    expect((error as AgnesError).message).toContain("task not found");
  });

  it("surfaces Agnes's 401 for an invalid key", async () => {
    ctx = setupPolly("agnes/invalid-key");
    const agnes = createAgnes({ apiKey: "invalid-agnes-key" });

    const error = await agnes
      .agnesapi({
        video_id: "video_11111111111111111111",
        model_name: "agnes-video-3.0-preview",
      })
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(AgnesError);
    expect(error).toMatchObject({
      name: "AgnesError",
      status: 401,
      code: undefined,
      type: "AgnesAI_error",
    });
    expect((error as AgnesError).message).toContain("Invalid token");
  });
});
