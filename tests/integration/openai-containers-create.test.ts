import { afterEach, describe, expect, it } from "vitest";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import { createOpenAi } from "@apicity/openai";

const recordingName = "openai/containers-create";

describe("openai containers create integration", () => {
  let ctx: PollyContext | undefined;

  afterEach(async () => {
    if (ctx) {
      await teardownPolly(ctx);
      ctx = undefined;
    }
  });

  it("should create a container", async () => {
    ctx = setupPolly(recordingName);

    const provider = createOpenAi({
      apiKey: process.env.OPENAI_API_KEY ?? "sk-test-key",
    });

    const result = await provider.post.v1.containers({
      name: "apicity-container-create-test",
      expires_after: {
        anchor: "last_active_at",
        minutes: 20,
      },
      memory_limit: "1g",
      network_policy: {
        type: "disabled",
      },
    });

    expect(result.id).toMatch(/^cntr_/);
    expect(result.object).toBe("container");
    expect(result.name).toBe("apicity-container-create-test");
    expect(result.created_at).toBeGreaterThan(0);
    expect(typeof result.status).toBe("string");
  });
});
