import { afterEach, describe, expect, it } from "vitest";
import { createNunchux, NunchuxError } from "@apicity/nunchux";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";

// A well-formed task ID that names no task. The poll is free.
const TASK_ID = "4469b64a-6a5a-45b7-840d-875f8c059555";

describe("nunchux v2.klingai.imageTasks integration", () => {
  let ctx: PollyContext;
  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("reports a nonexistent Kling Image 4.0 task without submitting a job", async () => {
    ctx = setupPolly("nunchux/klingai-image-task-not-found");
    const client = createNunchux({
      apiKey: process.env.NUNCHUX_API_KEY ?? "nunchux-test-key",
    });
    const error = await client.v2.klingai
      .imageTasks(TASK_ID)
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(NunchuxError);
    expect(error).toMatchObject({
      status: 401,
      body: { detail: "Invalid task handle", request_id: expect.any(String) },
    });
  });
});
