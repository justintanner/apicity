import { afterEach, describe, expect, it } from "vitest";
import { createNunchux } from "@apicity/nunchux";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import { scaleTimeout } from "../time-scale";

describe("nunchux v2.openai.images.generations gpt-image-2.5-sunburst", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "draws one low 1024 image on Sunburst 2.5",
    async () => {
      ctx = setupPolly("nunchux/gpt-image-2-5-sunburst-text-to-image");
      const client = createNunchux({
        apiKey: process.env.NUNCHUX_API_KEY ?? "nunchux-test-key",
        timeout: 120_000,
      });
      const before = await client.v1.credits();
      const response = await client.v2.openai.images.generations({
        model: "gpt-image-2.5-sunburst",
        prompt: "a red paper lantern",
        size: "1024x1024",
        quality: "low",
        n: 1,
      });
      const after = await client.v1.credits();
      expect(response.data).toHaveLength(1);
      expect(response.data[0]?.b64_json.length).toBeGreaterThan(100);
      expect(response.size).toBe("1024x1024");
      expect(response.quality).toBe("low");
      expect(response.usage?.output_tokens).toBeGreaterThan(0);
      expect(response.usage?.input_tokens_details?.image_tokens).toBe(0);
      expect(after.credits_remaining).toBeLessThan(before.credits_remaining);
    },
    scaleTimeout(180_000)
  );
});
