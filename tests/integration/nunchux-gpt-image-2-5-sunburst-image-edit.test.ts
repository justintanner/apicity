import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { computeEstimate } from "@apicity/cost";
import { createNunchux } from "@apicity/nunchux";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import { scaleTimeout } from "../time-scale";

describe("nunchux v2.openai.images.edits gpt-image-2.5-sunburst", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "edits one cat photo and prices the recorded usage",
    async () => {
      ctx = setupPolly("nunchux/gpt-image-2-5-sunburst-image-edit");
      const client = createNunchux({
        apiKey: process.env.NUNCHUX_API_KEY ?? "nunchux-test-key",
        timeout: 120_000,
      });
      const cat = readFileSync(
        new URL("../fixtures/cat1.jpg", import.meta.url)
      );
      const payload = {
        model: "gpt-image-2.5-sunburst",
        prompt: "add a small red bow tie",
        images: [
          { image_url: `data:image/jpeg;base64,${cat.toString("base64")}` },
        ],
        size: "1024x1024",
        quality: "low" as const,
        n: 1,
      };
      const before = await client.v1.credits();
      const response = await client.v2.openai.images.edits(payload);
      const after = await client.v1.credits();

      expect(response.data).toHaveLength(1);
      expect(response.data[0]?.b64_json.length).toBeGreaterThan(100);
      expect(response.size).toBe(payload.size);
      expect(response.quality).toBe(payload.quality);
      const usage = response.usage;
      expect(usage?.input_tokens_details?.image_tokens).toBeGreaterThan(0);
      expect(usage?.output_tokens_details?.image_tokens).toBeGreaterThan(0);
      const estimate = computeEstimate({
        provider: "nunchux",
        payload,
        costHints: {
          inputTokens: usage?.input_tokens,
          imageInputTokens: usage?.input_tokens_details?.image_tokens,
          imageOutputTokens: usage?.output_tokens_details?.image_tokens,
          outputTokens: usage?.output_tokens,
        },
      });
      expect(estimate.warnings).toEqual([]);
      expect(estimate.usd).toBeCloseTo(
        before.credits_remaining - after.credits_remaining,
        9
      );
    },
    scaleTimeout(180_000)
  );
});
