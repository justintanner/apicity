import { describe, it, expect, afterEach } from "vitest";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import { createAnthropic } from "@apicity/anthropic";
import type {
  AnthropicMessageRequest,
  AnthropicMessageResponse,
  AnthropicTextBlock,
} from "@apicity/anthropic";

describe("anthropic v1.messages output_config.effort", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("sends an effort level alongside adaptive thinking", async () => {
    ctx = setupPolly("anthropic/messages-effort");
    const provider = createAnthropic({
      apiKey: process.env.ANTHROPIC_API_KEY ?? "sk-test-key",
    });

    const req: AnthropicMessageRequest = {
      model: "claude-opus-5-5",
      max_tokens: 512,
      thinking: { type: "adaptive" },
      output_config: { effort: "low" },
      messages: [
        {
          role: "user",
          content: "Reply with exactly one word: ready",
        },
      ],
    };
    expect(provider.v1.messages.schema.safeParse(req).success).toBe(true);

    const result: AnthropicMessageResponse = await provider.v1.messages(req);

    expect(result.role).toBe("assistant");
    expect(result.model).toContain("claude-opus-5-5");
    expect(result.stop_reason).toBe("end_turn");

    const text = result.content
      .filter(
        (b): b is AnthropicTextBlock =>
          typeof b === "object" &&
          b !== null &&
          "type" in b &&
          b.type === "text"
      )
      .map((b) => b.text)
      .join("");
    expect(text.toLowerCase()).toContain("ready");

    expect(result.usage.input_tokens).toBeGreaterThan(0);
    expect(result.usage.output_tokens).toBeGreaterThan(0);
  });
});
