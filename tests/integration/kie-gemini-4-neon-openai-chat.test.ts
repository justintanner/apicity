import { describe, it, expect } from "vitest";
import {
  createKie,
  KieError,
  KieGemini4NeonOpenaiChatCompletionsRequestSchema,
  type KieGemini4NeonOpenaiChatCompletionChunk,
  type KieGemini4NeonOpenaiChatCompletionsResult,
} from "@apicity/kie";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function assertAsyncIterable(
  value: KieGemini4NeonOpenaiChatCompletionsResult
): asserts value is AsyncIterable<KieGemini4NeonOpenaiChatCompletionChunk> {
  expect(typeof value).toBe("object");
  expect(value).not.toBeNull();
  expect(Symbol.asyncIterator in value).toBe(true);
}

describe("kie gemini 4 neon openai chat completions", () => {
  it("accepts the documented example and leaves undocumented defaults unset", () => {
    // The request example from docs.kie.ai/market/gemini/gemini-4-neon-openai.
    const documented =
      KieGemini4NeonOpenaiChatCompletionsRequestSchema.safeParse({
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: "What is in this image?" },
              {
                type: "image_url",
                image_url: {
                  url: "https://file.aiquickdraw.com/custom-page/akr/section-images/1759055072437dqlsclj2.png",
                },
              },
            ],
          },
        ],
        tools: [{ type: "function", function: { name: "googleSearch" } }],
        stream: true,
        include_thoughts: true,
        reasoning_effort: "high",
        response_format: {
          type: "json_schema",
          json_schema: {
            name: "structured_output",
            strict: true,
            schema: {
              type: "object",
              properties: { response: { type: "string" } },
              required: ["response"],
            },
          },
        },
      });
    expect(documented.success).toBe(true);

    const minimal = KieGemini4NeonOpenaiChatCompletionsRequestSchema.safeParse({
      messages: [{ role: "user", content: [{ type: "text", text: "Hi" }] }],
    });
    expect(minimal.success).toBe(true);
    if (!minimal.success) throw new Error("expected success");
    // The docs default stream to false and leave reasoning_effort optional on the wire.
    expect(minimal.data.stream).toBe(false);
    expect(minimal.data.include_thoughts).toBeUndefined();
    expect(minimal.data.reasoning_effort).toBeUndefined();
    expect("model" in minimal.data).toBe(false);
  });

  it("accepts custom function tools, all documented roles, and all four reasoning levels", () => {
    for (const effort of ["low", "medium", "high", "xhigh"] as const) {
      const parsed = KieGemini4NeonOpenaiChatCompletionsRequestSchema.safeParse(
        {
          messages: [
            {
              role: "developer",
              content: [{ type: "text", text: "Be brief." }],
            },
            { role: "system", content: [{ type: "text", text: "Use tools." }] },
            { role: "user", content: [{ type: "text", text: "Weather?" }] },
            {
              role: "assistant",
              content: [{ type: "text", text: "Checking." }],
            },
            { role: "tool", content: [{ type: "text", text: "Sunny, 21C" }] },
          ],
          tools: [
            {
              type: "function",
              function: {
                name: "get_current_weather",
                description: "Get the current weather in a given location",
                parameters: {
                  type: "object",
                  properties: {
                    location: { type: "string" },
                    unit: { type: "string", enum: ["celsius", "fahrenheit"] },
                  },
                  required: ["location"],
                },
              },
            },
          ],
          stream: false,
          include_thoughts: false,
          reasoning_effort: effort,
        }
      );
      expect(parsed.success, `reasoning_effort=${effort}`).toBe(true);
    }
  });

  it("rejects payloads outside the documented request body", () => {
    const parses = (payload: unknown) =>
      KieGemini4NeonOpenaiChatCompletionsRequestSchema.safeParse(payload)
        .success;

    expect(parses({ messages: [] })).toBe(false);
    expect(
      parses({
        messages: [
          { role: "invalid", content: [{ type: "text", text: "hi" }] },
        ],
      })
    ).toBe(false);
    expect(parses({ messages: [{ role: "user", content: [] }] })).toBe(false);
    // The docs define content as an array of text and image_url parts only.
    expect(parses({ messages: [{ role: "user", content: "hi" }] })).toBe(false);
    // Upstream docs note `minimal` is ignored and list low/medium/high/xhigh only.
    expect(
      parses({
        messages: [{ role: "user", content: [{ type: "text", text: "hi" }] }],
        reasoning_effort: "minimal",
      })
    ).toBe(false);
    expect(
      parses({
        messages: [{ role: "user", content: [{ type: "text", text: "hi" }] }],
        tools: [{ type: "function" }],
      })
    ).toBe(false);
  });

  it("posts requests with bearer auth and preserves usage details", async () => {
    let capturedUrl = "";
    let capturedInit: RequestInit | undefined;
    const provider = createKie({
      apiKey: "kie-gemini-4-neon-openai-test-key",
      fetch: async (input, init) => {
        capturedUrl = String(input);
        capturedInit = init;
        return jsonResponse({
          choices: [
            {
              finish_reason: "stop",
              index: 0,
              message: { content: "pong", role: "assistant" },
            },
          ],
          created: 1797150000,
          credits_consumed: 0.05,
          id: "chatcmpl-test",
          object: "chat.completion",
          usage: {
            completion_tokens: 5,
            completion_tokens_details: { reasoning_tokens: 0 },
            prompt_tokens: 170,
            prompt_tokens_details: { cached_tokens: 0 },
            total_tokens: 175,
          },
        });
      },
    });

    const result = await provider.gemini4NeonOpenai.post.v1.chat.completions({
      messages: [
        {
          role: "developer",
          content: [{ type: "text", text: "Be concise." }],
        },
        {
          role: "user",
          content: [{ type: "text", text: "Reply with the single word: pong" }],
        },
      ],
      stream: false,
      include_thoughts: false,
      reasoning_effort: "low",
    });

    const headers = new Headers(capturedInit?.headers);
    const body = JSON.parse(String(capturedInit?.body)) as {
      stream?: boolean;
      include_thoughts?: boolean;
      reasoning_effort?: string;
      messages?: unknown[];
    };

    expect(capturedUrl).toBe(
      "https://api.kie.ai/gemini-4-neon-openai/v1/chat/completions"
    );
    expect(capturedInit?.method).toBe("POST");
    expect(headers.get("Authorization")).toBe(
      "Bearer kie-gemini-4-neon-openai-test-key"
    );
    expect(headers.get("Content-Type")).toBe("application/json");
    expect(body.stream).toBe(false);
    expect(body.include_thoughts).toBe(false);
    expect(body.reasoning_effort).toBe("low");
    expect(body.messages).toHaveLength(2);
    expect("choices" in result).toBe(true);
    if (!("choices" in result)) throw new Error("expected non-stream result");
    expect(result.choices?.[0]?.message?.content).toBe("pong");
    expect(result.credits_consumed).toBe(0.05);
    expect(result.usage?.total_tokens).toBe(175);
    expect(result.usage?.prompt_tokens_details?.cached_tokens).toBe(0);
    expect(result.usage?.completion_tokens_details?.reasoning_tokens).toBe(0);
  });

  it("returns async chunks for event-stream responses", async () => {
    const provider = createKie({
      apiKey: "kie-gemini-4-neon-openai-test-key",
      fetch: async () =>
        new Response(
          [
            'data: {"id":"chunk-1","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"role":"assistant","content":"Hello"}}]}',
            "",
            'data: {"id":"chunk-1","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"content":" there"},"finish_reason":"stop"}]}',
            "",
            'data: {"id":"chunk-1","object":"chat.completion.chunk","choices":[],"usage":{"prompt_tokens":4,"completion_tokens":8,"total_tokens":12},"credits_consumed":0.01}',
            "",
            "data: [DONE]",
            "",
          ].join("\n"),
          {
            status: 200,
            headers: { "content-type": "text/event-stream" },
          }
        ),
    });

    const result = await provider.gemini4NeonOpenai.post.v1.chat.completions({
      messages: [{ role: "user", content: [{ type: "text", text: "Hi" }] }],
      stream: true,
    });

    assertAsyncIterable(result);
    const chunks: KieGemini4NeonOpenaiChatCompletionChunk[] = [];
    for await (const chunk of result) {
      chunks.push(chunk);
    }

    expect(chunks).toHaveLength(3);
    expect(chunks[0].choices?.[0]?.delta?.content).toBe("Hello");
    expect(chunks[1].choices?.[0]?.finish_reason).toBe("stop");
    expect(chunks[2].usage?.total_tokens).toBe(12);
    expect(chunks[2].credits_consumed).toBe(0.01);
  });

  it("surfaces openai-style and kie HTTP-200 error envelopes with status and code", async () => {
    const openaiErrProvider = createKie({
      apiKey: "bad-key",
      fetch: async () =>
        jsonResponse(
          {
            error: {
              message: "Invalid API key",
              type: "authentication_error",
            },
          },
          401
        ),
    });

    await expect(
      openaiErrProvider.gemini4NeonOpenai.post.v1.chat.completions({
        messages: [
          { role: "user", content: [{ type: "text", text: "Hello" }] },
        ],
      })
    ).rejects.toMatchObject({
      name: "KieError",
      status: 401,
      code: "authentication_error",
    } satisfies Partial<KieError>);

    const kieEnvelopeProvider = createKie({
      apiKey: "bad-key",
      fetch: async () =>
        jsonResponse(
          {
            code: 401,
            msg: "Unauthorized",
          },
          200
        ),
    });

    await expect(
      kieEnvelopeProvider.gemini4NeonOpenai.post.v1.chat.completions({
        messages: [
          { role: "user", content: [{ type: "text", text: "Hello" }] },
        ],
      })
    ).rejects.toMatchObject({
      name: "KieError",
      status: 401,
      code: "401",
    } satisfies Partial<KieError>);
  });
});
