import { afterEach, describe, expect, it } from "vitest";
import { createNunchux, NunchuxError } from "@apicity/nunchux";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";

// A well-formed task ID that names no task. The poll is free.
const TASK_ID = "982809bf-2666-48ac-b603-ec05ed8d9466";

describe("nunchux v2.bytedance.contents.generations.tasks.retrieve integration", () => {
  let ctx: PollyContext;
  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("reports an unknown Seedance Flash task without submitting a job", async () => {
    ctx = setupPolly("nunchux/bytedance-v2-task-not-found");
    const client = createNunchux({
      apiKey: process.env.NUNCHUX_API_KEY ?? "nunchux-test-key",
    });
    const error = await client.v2.bytedance.contents.generations.tasks
      .retrieve(TASK_ID)
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(NunchuxError);
    expect(error).toMatchObject({
      status: 401,
      body: { detail: "Invalid task handle", request_id: expect.any(String) },
    });
  });
});
