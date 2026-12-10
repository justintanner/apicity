import { describe, it, expect, afterEach } from "vitest";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import { createOpenAi } from "@apicity/openai";
import type {
  OpenAiResponseOutputMessage,
  OpenAiResponseOutputText,
} from "@apicity/openai";

describe("openai responses integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("should create a response with string input", async () => {
    ctx = setupPolly("openai/responses-hello");
    const provider = createOpenAi({
      apiKey: process.env.OPENAI_API_KEY ?? "sk-test-key",
    });
    const result = await provider.post.v1.responses({
      model: "gpt-4o-mini",
      input: "Say hello in one sentence.",
      temperature: 0,
      max_output_tokens: 100,
    });
    expect(result.id).toBeTruthy();
    expect(result.object).toBe("response");
    expect(result.status).toBe("completed");
    expect(result.output.length).toBeGreaterThan(0);
    expect(result.output[0].type).toBe("message");
    expect(result.usage?.total_tokens).toBeGreaterThan(0);
  });

  it("should create a response with web search tool", async () => {
    ctx = setupPolly("openai/responses-web-search");
    const provider = createOpenAi({
      apiKey: process.env.OPENAI_API_KEY ?? "sk-test-key",
    });
    const result = await provider.post.v1.responses({
      model: "gpt-4o-mini",
      input: "What is the current population of Tokyo?",
      temperature: 0,
      tools: [
        {
          type: "web_search_preview",
          search_context_size: "low",
        },
      ],
    });
    expect(result.id).toBeTruthy();
    expect(result.status).toBe("completed");
    // Should have web_search_call and message items in output
    const hasWebSearch = result.output.some(
      (item) => item.type === "web_search_call"
    );
    const hasMessage = result.output.some((item) => item.type === "message");
    expect(hasWebSearch).toBe(true);
    expect(hasMessage).toBe(true);
    // The message should contain annotations (citations)
    const message = result.output.find(
      (item) => item.type === "message"
    ) as OpenAiResponseOutputMessage;
    const text = message.content[0] as OpenAiResponseOutputText;
    expect(text.text).toBeTruthy();
    expect(text.annotations).toBeDefined();
    expect(text.annotations!.length).toBeGreaterThan(0);
  });
});
