import { describe, expect, it } from "vitest";
import {
  createKie,
  KieError,
  type KieResponsesStreamEvent,
} from "@apicity/kie";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function sseResponse(events: string[]): Response {
  const encoder = new TextEncoder();
  return new Response(
    new ReadableStream<Uint8Array>({
      start(controller) {
        for (const event of events) {
          controller.enqueue(encoder.encode(`data: ${event}\n\n`));
        }
        controller.close();
      },
    }),
    {
      headers: { "content-type": "text/event-stream" },
    }
  );
}

describe("kie api v1 responses (unified GPT Codex)", () => {
  it("rejects mixed web_search and function tools in schema metadata", () => {
    const provider = createKie({ apiKey: "sk-test-key" });
    const parsed = provider.post.api.v1.responses.schema.safeParse({
      model: "gpt-5.2-codex",
      input: "Search and call a function.",
      tools: [
        { type: "web_search" },
        {
          type: "function",
          name: "get_weather",
          description: "Return current weather for a city.",
          parameters: {},
        },
      ],
    });

    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues[0]?.message).toContain("mutually exclusive");
    }
  });

  it("parses streaming responses events", async () => {
    const provider = createKie({
      apiKey: "sk-test-key",
      fetch: async (_input, init) => {
        const headers = new Headers(init?.headers);
        expect(headers.get("accept")).toBe("text/event-stream");
        return sseResponse([
          JSON.stringify({
            type: "response.output_text.delta",
            delta: "Hel",
          }),
          JSON.stringify({
            type: "response.function_call_arguments.delta",
            delta: '{"city"',
          }),
          JSON.stringify({
            type: "response.completed",
            response: { status: "completed" },
          }),
          "[DONE]",
        ]);
      },
    });

    const stream = await provider.post.api.v1.responses({
      model: "gpt-5.3-codex",
      input: "Stream a response.",
      stream: true,
    });
    const events: KieResponsesStreamEvent[] = [];
    for await (const event of stream) {
      events.push(event);
    }

    expect(events).toEqual([
      { type: "response.output_text.delta", delta: "Hel" },
      {
        type: "response.function_call_arguments.delta",
        delta: '{"city"',
      },
      {
        type: "response.completed",
        response: { status: "completed" },
      },
      { type: "done" },
    ]);
  });

  it("surfaces upstream error payloads with KieError code", async () => {
    const provider = createKie({
      apiKey: "sk-test-key",
      fetch: async () =>
        jsonResponse(
          {
            error: {
              message: "Invalid bearer token.",
              type: "authentication_error",
            },
          },
          401
        ),
    });

    await expect(
      provider.post.api.v1.responses({
        model: "gpt-5.4-codex",
        input: "Hello.",
      })
    ).rejects.toMatchObject({
      name: "KieError",
      status: 401,
      code: "authentication_error",
      message: "Kie Responses API error 401: Invalid bearer token.",
    } satisfies Partial<KieError>);
  });

  it("wraps a non-JSON success body as KieError 500", async () => {
    const provider = createKie({
      apiKey: "sk-test-key",
      fetch: async () =>
        new Response("<html>not json</html>", {
          status: 200,
          headers: { "content-type": "text/html" },
        }),
    });

    await expect(
      provider.post.api.v1.responses({
        model: "gpt-5-codex",
        input: "Hello.",
      })
    ).rejects.toMatchObject({
      name: "KieError",
      status: 500,
      message: "Failed to parse responses response",
    } satisfies Partial<KieError>);
  });

  it("accepts a valid request via schema safeParse", () => {
    const provider = createKie({ apiKey: "sk-test-key" });
    const parsed = provider.post.api.v1.responses.schema.safeParse({
      model: "gpt-5.1-codex",
      input: "What is the weather?",
      reasoning: { effort: "high" },
      tools: [{ type: "web_search" }],
    });

    expect(parsed.success).toBe(true);
  });
});
