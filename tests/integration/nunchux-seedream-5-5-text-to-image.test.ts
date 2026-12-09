import { describe, expect, it } from "vitest";
import { estimateEndpoint } from "@apicity/cost";
import type { NunchuxSeedream55Request } from "@apicity/nunchux";
import { setupPolly, teardownPolly } from "../harness";
import { nunchuxClient } from "../nunchux-helpers";
import { scaleTimeout } from "../time-scale";

describe("Nunchux Seedream 5.5 text-to-image", () => {
  it(
    "generates one 1K image from a prompt for the output-only price",
    async () => {
      const ctx = setupPolly("nunchux/seedream-5-5-text-to-image");
      try {
        const client = nunchuxClient();
        const payload = {
          model: "dola-seedream-5-5-261028",
          prompt: "A watercolor of a red pear on a white plate.",
          size: "1K",
          watermark: false,
        } satisfies NunchuxSeedream55Request;
        const generate = client.v2.bytedance.images.generations;
        expect(generate.schema.parse(payload)).toEqual(payload);
        const quote = estimateEndpoint({
          provider: "nunchux",
          method: "POST",
          dotPath: "v2.bytedance.images.generations",
          payload,
        });
        expect(quote).toMatchObject({
          status: "priced",
          usd: 0.02,
          warnings: [],
        });

        const before = await client.v1.credits();
        const response = await generate(payload);
        const after = await client.v1.credits();
        expect(response.data).toMatchObject([
          {
            url: expect.stringMatching(/^https:\/\//),
            size: expect.stringMatching(/^\d+x\d+$/),
            output_format: "png",
          },
        ]);
        expect(response.usage).toMatchObject({
          generated_images: 1,
          input_images: 0,
        });
        expect(before.credits_remaining - after.credits_remaining).toBeCloseTo(
          0.02,
          9
        );
      } finally {
        await teardownPolly(ctx);
      }
    },
    scaleTimeout(180_000)
  );
});
