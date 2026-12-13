import { describe, it, expect } from "vitest";
import {
  createKie,
  KieGemini4NeonStreamGenerateContentRequestSchema,
  type KieGemini4NeonStreamGenerateContentChunk,
  type KieGemini4NeonStreamGenerateContentResult,
} from "@apicity/kie";
import { PRICING, MODEL_SLUGS, MODEL_DISPLAY } from "@apicity/cost";

function assertAsyncIterable(
  value: KieGemini4NeonStreamGenerateContentResult
): asserts value is AsyncIterable<KieGemini4NeonStreamGenerateContentChunk> {
  expect(typeof value).toBe("object");
  expect(value).not.toBeNull();
  expect(Symbol.asyncIterator in value).toBe(true);
}

describe("kie gemini 4 neon", () => {
  it("accepts the four documented thinking levels and rejects others", () => {
    for (const thinkingLevel of ["low", "medium", "high", "xhigh"] as const) {
      const parsed = KieGemini4NeonStreamGenerateContentRequestSchema.safeParse(
        {
          contents: [{ role: "user", parts: [{ text: "ping" }] }],
          generationConfig: {
            thinkingConfig: { includeThoughts: true, thinkingLevel },
          },
        }
      );
      expect(parsed.success, thinkingLevel).toBe(true);
      if (parsed.success) expect(parsed.data.stream).toBe(true);
    }
    for (const thinkingLevel of ["minimal", "max", "XHIGH"]) {
      expect(
        KieGemini4NeonStreamGenerateContentRequestSchema.safeParse({
          contents: [{ role: "user", parts: [{ text: "ping" }] }],
          generationConfig: { thinkingConfig: { thinkingLevel } },
        }).success,
        thinkingLevel
      ).toBe(false);
    }
  });

  it("streams event-stream chunks from the gemini-4-neon path", async () => {
    let capturedUrl = "";
    const provider = createKie({
      apiKey: "kie-gemini-test-key",
      fetch: async (input) => {
        capturedUrl = String(input);
        return new Response(
          [
            'data: {"candidates":[{"content":{"role":"model","parts":[{"text":"39"}]}}]}',
            "",
            'data: {"candidates":[{"content":{"role":"model","parts":[{"text":"1"}]},"finishReason":"STOP"}],"credits_consumed":0.12}',
            "",
            "data: [DONE]",
            "",
          ].join("\n"),
          { status: 200, headers: { "content-type": "text/event-stream" } }
        );
      },
    });

    const result =
      await provider.gemini.post.v1.models.gemini4Neon.streamGenerateContent({
        contents: [{ role: "user", parts: [{ text: "17 * 23?" }] }],
        generationConfig: { thinkingConfig: { thinkingLevel: "xhigh" } },
      });
    assertAsyncIterable(result);

    const texts: string[] = [];
    let credits: number | undefined;
    for await (const chunk of result) {
      texts.push(chunk.candidates?.[0]?.content?.parts?.[0]?.text ?? "");
      credits = chunk.credits_consumed ?? credits;
    }
    expect(capturedUrl).toBe(
      "https://api.kie.ai/gemini/v1/models/gemini-4-neon:streamGenerateContent"
    );
    expect(texts.join("")).toBe("391");
    expect(credits).toBe(0.12);
  });

  it("prices gemini-4-neon at the feed's input and output rates only", () => {
    expect(PRICING.kie["gemini-4-neon"]).toEqual({
      kind: "tokens",
      rate: { input: 1.2, output: 6 },
      source: { url: "https://kie.ai/gemini-4-neon", asOf: "2026-12-13" },
    });
    expect(MODEL_SLUGS.kie["gemini-4-neon"]).toBe("gem4neon");
    expect(MODEL_DISPLAY.kie["gemini-4-neon"]).toBe("Gemini 4 Neon");
  });
});
