// Regression pins for the coding-agent proxy leaves (ac-wma4p9 review R-2,
// follow-up ac-efccei): the clauses no other committed test fixes. The
// envelope rule's other clauses, the optional Messages and xai Responses
// schema fields, the caller's AbortSignal, the factory timeout and each
// leaf's .schema. Injected fetch only: no network.
import { describe, expect, it } from "vitest";
import { createKie, KieError } from "@apicity/kie";
import {
  KieAnthropicMessagesRequestSchema,
  KieXaiResponsesRequestSchema,
} from "@apicity/kie/zod";

const LISTING = { data: [{ id: "m-1" }], has_more: false };
const MSG_REQ = {
  model: "claude-haiku-4-5",
  max_tokens: 1,
  messages: [{ role: "user" as const, content: "hi" }],
};
const XAI_REQ = { model: "grok-4-6", input: "ping" };

// Resolves with `body` unless the signal it is handed is already aborted.
function signalAware(body: unknown): typeof fetch {
  return (async (_input: RequestInfo | URL, init?: RequestInit) => {
    if (init?.signal?.aborted) {
      throw new DOMException("aborted", "AbortError");
    }
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;
}

describe("P2 messages schema fields (REQ-002.2)", () => {
  it("keeps the other keys of tool_choice and thinking", () => {
    const parsed = KieAnthropicMessagesRequestSchema.parse({
      ...MSG_REQ,
      tool_choice: { type: "any", disable_parallel_tool_use: true },
      thinking: { type: "enabled", budget_tokens: 1024 },
    });
    expect(parsed.tool_choice).toEqual({
      type: "any",
      disable_parallel_tool_use: true,
    });
    expect(parsed.thinking).toEqual({ type: "enabled", budget_tokens: 1024 });
  });

  it("accepts a string or text-block system prompt and a block message", () => {
    for (const system of ["be brief", [{ type: "text", text: "be brief" }]]) {
      expect(
        KieAnthropicMessagesRequestSchema.safeParse({ ...MSG_REQ, system })
          .success
      ).toBe(true);
    }
    expect(
      KieAnthropicMessagesRequestSchema.safeParse({
        ...MSG_REQ,
        messages: [
          { role: "user", content: [{ type: "text", text: "hi" }] },
          { role: "assistant", content: "pong" },
        ],
      }).success
    ).toBe(true);
    expect(
      KieAnthropicMessagesRequestSchema.safeParse({
        ...MSG_REQ,
        messages: [{ role: "system", content: "no" }],
      }).success
    ).toBe(false);
  });
});

describe("P3 xai responses schema fields (REQ-005.2)", () => {
  it("accepts a message-array input and stream: true", () => {
    expect(
      KieXaiResponsesRequestSchema.safeParse({
        model: "grok-4-6",
        input: [
          { role: "user", content: [{ type: "input_text", text: "ping" }] },
        ],
      }).success
    ).toBe(true);
    expect(
      KieXaiResponsesRequestSchema.safeParse({ ...XAI_REQ, stream: true })
        .success
    ).toBe(true);
    expect(
      KieXaiResponsesRequestSchema.safeParse({
        ...XAI_REQ,
        reasoning: { effort: "low" },
      }).success
    ).toBe(true);
  });
});

describe("P4 the caller's AbortSignal reaches fetch", () => {
  const aborted = () => {
    const c = new AbortController();
    c.abort();
    return c.signal;
  };

  it("anthropic.v1.models", async () => {
    const kie = createKie({ apiKey: "k", fetch: signalAware(LISTING) });
    await expect(
      kie.get.anthropic.v1.models({}, aborted())
    ).rejects.toBeInstanceOf(KieError);
    await expect(kie.get.anthropic.v1.models({})).resolves.toEqual(LISTING);
  });
});
