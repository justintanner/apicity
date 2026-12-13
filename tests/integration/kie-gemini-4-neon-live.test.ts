import { describe, it, expect, afterEach } from "vitest";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  createKie,
  KieError,
  type KieGemini4NeonStreamGenerateContentRequest,
} from "@apicity/kie";
import { computeEstimate } from "@apicity/cost";

/**
 * Live Polly recordings for Gemini 4 Neon on KIE's native Gemini route
 * (`POST /gemini/v1/models/gemini-4-neon:streamGenerateContent`): one billed
 * non-streaming call at thinkingLevel `xhigh`, and the free invalid-key path.
 */
describe("kie gemini 4 neon live", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("thinks at xhigh and bills credits_consumed at the Neon rate", async () => {
    ctx = setupPolly("kie/gemini-4-neon-xhigh");
    const provider = createKie({
      apiKey: process.env.KIE_API_KEY ?? "test-key",
      timeout: 180_000,
    });

    const request: KieGemini4NeonStreamGenerateContentRequest = {
      stream: false,
      contents: [
        {
          role: "user",
          parts: [
            {
              text: "How many positive integers below 1000 are divisible by 7 or by 11, but not by both? Reply with the number only.",
            },
          ],
        },
      ],
      generationConfig: {
        maxOutputTokens: 4096,
        thinkingConfig: { thinkingLevel: "xhigh" },
      },
    };
    expect(
      provider.gemini.post.v1.models.gemini4Neon.streamGenerateContent.schema.safeParse(
        request
      ).success
    ).toBe(true);

    const result =
      await provider.gemini.post.v1.models.gemini4Neon.streamGenerateContent(
        request
      );
    if (!("candidates" in result)) throw new Error("expected a JSON response");

    // xhigh returns a thought-summary part (`thought: true`) before the
    // answer even without includeThoughts.
    const parts = result.candidates?.[0]?.content?.parts ?? [];
    const answer = parts
      .filter((part) => part.thought !== true)
      .map((part) => part.text ?? "")
      .join("");
    expect(answer.trim()).toBe("208");
    expect(parts.some((part) => part.thought === true)).toBe(true);
    expect(result.modelVersion).toBe("gemini-4-neon");

    // KIE reports thinking as `thoughtsTokenCount` here (its docs name it
    // `thinkingTokenCount`) and bills it as output.
    const usage = result.usageMetadata;
    const inputTokens = usage?.promptTokenCount ?? 0;
    const thinkingTokens =
      usage?.thoughtsTokenCount ?? usage?.thinkingTokenCount ?? 0;
    const outputTokens = (usage?.candidatesTokenCount ?? 0) + thinkingTokens;
    expect(inputTokens).toBeGreaterThan(0);
    expect(thinkingTokens).toBeGreaterThan(0);
    expect(usage?.totalTokenCount).toBe(inputTokens + outputTokens);

    // 240 credits/1M input and 1,200/1M output, stated to two decimals.
    const credits = (inputTokens * 240 + outputTokens * 1200) / 1_000_000;
    expect(result.credits_consumed).toBeCloseTo(credits, 2);

    const estimate = computeEstimate({
      provider: "kie",
      payload: { model: "gemini-4-neon" },
      costHints: { inputTokens, outputTokens },
    });
    expect(estimate.warnings).toEqual([]);
    expect(estimate.usd).toBeCloseTo(credits * 0.005, 10);
  }, 180_000);

  it("rejects an invalid API key with KieError", async () => {
    ctx = setupPolly("kie/gemini-4-neon-auth-error");
    const provider = createKie({
      // Intentionally invalid: free 401 path for the HAR fixture.
      apiKey: "sk-invalid-kie-gemini-4-neon",
    });

    await expect(
      provider.gemini.post.v1.models.gemini4Neon.streamGenerateContent({
        stream: false,
        contents: [{ role: "user", parts: [{ text: "ping" }] }],
      })
    ).rejects.toMatchObject({
      name: "KieError",
      status: 401,
    } satisfies Partial<KieError>);
  });
});
