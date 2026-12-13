import { describe, it, expect, afterEach } from "vitest";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  createKie,
  type KieAnthropicMessagesRequest,
  type KieAnthropicTextContent,
} from "@apicity/kie";

/**
 * `output_config.effort` through KIE's Claude Code proxy
 * (`POST https://api.kie.ai/anthropic/v1/messages`). KIE says the proxy
 * serves the Anthropic Messages protocol as is
 * (https://docs.kie.ai/ai-agent/claude-code); this one paid turn is the
 * evidence that it forwards `output_config` (ac-y6evl8). The body mirrors
 * the @apicity/anthropic recording anthropic/messages-effort, plus
 * `stream: false`, which every shipped KIE Claude recording sends.
 */
const REQUEST: KieAnthropicMessagesRequest = {
  model: "claude-opus-5-5",
  max_tokens: 512,
  thinking: { type: "adaptive" },
  output_config: { effort: "low" },
  messages: [{ role: "user", content: "Reply with exactly one word: ready" }],
  stream: false,
};

describe("kie anthropic v1 messages output_config.effort", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "forwards an effort level alongside adaptive thinking",
    { timeout: 150_000 },
    async () => {
      ctx = setupPolly("kie/anthropic-messages-effort");
      const provider = createKie({
        apiKey: process.env.KIE_API_KEY ?? "sk-test-key",
        // A paid turn must not be lost to the 30 s default while recording.
        timeout: 120_000,
      });

      expect(
        provider.post.anthropic.v1.messages.schema.safeParse(REQUEST).success
      ).toBe(true);

      const message = await provider.post.anthropic.v1.messages(REQUEST);

      expect(message.type).toBe("message");
      expect(message.role).toBe("assistant");
      expect(message.model).toContain("claude-opus-5-5");
      expect(message.stop_reason).toBe("end_turn");
      const text = message.content
        .filter(
          (block): block is KieAnthropicTextContent => block.type === "text"
        )
        .map((block) => block.text)
        .join("");
      expect(text.toLowerCase()).toContain("ready");
      expect(message.usage.input_tokens).toBeGreaterThan(0);
      expect(message.usage.output_tokens).toBeGreaterThan(0);
    }
  );
});
