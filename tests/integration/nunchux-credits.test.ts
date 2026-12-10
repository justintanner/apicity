import { afterEach, describe, expect, it } from "vitest";
import { createNunchux, NunchuxError } from "@apicity/nunchux";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";

describe("nunchux v1.credits integration", () => {
  let ctx: PollyContext;
  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("reports an invalid key with the provider error code", async () => {
    ctx = setupPolly("nunchux/invalid-key");
    const client = createNunchux({
      apiKey:
        "sk-nunchux-invalid0000000000000000000000000000000000000000000000000",
    });
    const error = await client.v1.credits().catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(NunchuxError);
    expect(error).toMatchObject({ status: 401, code: "invalid_api_key" });
  });
});
