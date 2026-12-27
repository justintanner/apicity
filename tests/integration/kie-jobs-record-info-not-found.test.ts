import { afterEach, describe, expect, it } from "vitest";
import { createKie } from "@apicity/kie";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";

describe("kie jobs.recordInfo", () => {
  let ctx: PollyContext;
  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("reports a missing task for a bogus id (free)", async () => {
    ctx = setupPolly("kie/jobs-record-info-not-found");
    const provider = createKie({
      apiKey: process.env.KIE_API_KEY ?? "test-key",
    });
    const result = await provider.get.api.v1.jobs.recordInfo(
      "apicity-nonexistent-task-id"
    );
    expect(result).toMatchObject({
      code: 422,
      msg: "recordInfo is null",
      data: null,
    });
  });
});
