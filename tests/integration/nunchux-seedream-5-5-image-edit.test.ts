import { describe, expect, it } from "vitest";
import { estimateEndpoint } from "@apicity/cost";
import type { NunchuxSeedream55Request } from "@apicity/nunchux";
import { setupPolly, teardownPolly } from "../harness";
import { NUNCHUX_IMAGE, nunchuxClient } from "../nunchux-helpers";
import { scaleTimeout } from "../time-scale";

describe("Nunchux Seedream 5.5 image editing", () => {
  it(
    "rejects an unknown model without charging",
    async () => {
      const ctx = setupPolly("nunchux/seedream-5-5-unknown-model");
      try {
        const client = nunchuxClient();
        const before = await client.v1.credits();
        await expect(
          client.v2.bytedance.images.generations({
            model:
              "apicity-unknown-seedream-model" as NunchuxSeedream55Request["model"],
            prompt: "Paint a cat",
          })
        ).rejects.toMatchObject({ status: 400, code: "unpriced_request" });
        expect((await client.v1.credits()).credits_remaining).toBe(
          before.credits_remaining
        );
      } finally {
        await teardownPolly(ctx);
      }
    },
    scaleTimeout(180_000)
  );

  it(
    "edits one cat photo at 1K",
    async () => {
      const ctx = setupPolly("nunchux/seedream-5-5-image-edit");
      try {
        const client = nunchuxClient();
        const before = await client.v1.credits();
        const payload = {
          model: "dola-seedream-5-5-261028",
          prompt: "Paint the cat as a watercolor, keeping the composition.",
          image: NUNCHUX_IMAGE,
          size: "1K",
          watermark: false,
        } satisfies NunchuxSeedream55Request;
        const response = await client.v2.bytedance.images.generations(payload);
        const after = await client.v1.credits();
        expect(response.data).toHaveLength(1);
        expect(response.data[0]?.url).toMatch(/^https:\/\//);
        expect(response.data[0]?.size).toMatch(/^\d+x\d+$/);
        expect(response.data[0]?.output_format).toBe("png");
        expect(response.usage).toMatchObject({
          generated_images: 1,
          input_images: 1,
        });
        const quote = estimateEndpoint({
          provider: "nunchux",
          method: "POST",
          dotPath: "v2.bytedance.images.generations",
          payload,
        });
        expect(quote).toMatchObject({
          status: "priced",
          usd: 0.028,
          warnings: [],
        });
        expect(quote.usd).toBeCloseTo(
          before.credits_remaining - after.credits_remaining,
          9
        );
      } finally {
        await teardownPolly(ctx);
      }
    },
    scaleTimeout(180_000)
  );
});
