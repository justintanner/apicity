import { describe, it, expect, afterEach } from "vitest";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import { createKimiCoding } from "@apicity/kimicoding";

describe("kimicoding integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("should complete a chat request with k2p5", async () => {
    ctx = setupPolly("kimicoding/chat-hi");
    const provider = createKimiCoding({
      apiKey: process.env.KIMI_CODING_API_KEY ?? "sk-test-key",
    });
    const result = await provider.post.coding.v1.messages({
      model: "k2p5",
      max_tokens: 32768,
      messages: [{ role: "user", content: "hi" }],
      temperature: 0,
    });
    expect(result.content).toBeTruthy();
    expect(result.model).toBeTruthy();
    expect(
      result.usage.input_tokens + result.usage.output_tokens
    ).toBeGreaterThan(0);
    expect(result.stop_reason).toBeTruthy();
  });
});
