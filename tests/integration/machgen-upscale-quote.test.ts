import { describe, expect, it } from "vitest";
import {
  createMachGen,
  type MachGenUpscaleQuoteRequest,
} from "@apicity/machgen";
import { setupPolly, teardownPolly } from "../harness";
import { MACHGEN_UPSCALE_SOURCE } from "../machgen-helpers";

describe("MachGen upscale quote", () => {
  // The quote is free and creates no task. MachGen's REST docs do not list
  // the endpoint; this recording is the dated capture of a real answer.
  it("prices a Topaz upscale of an owned video", async () => {
    const ctx = setupPolly("machgen/topaz-video-generative-fast-upscale-quote");
    try {
      const machgen = createMachGen({
        apiKey: process.env.MACHGEN_API_KEY ?? "test-key",
      });
      const request: MachGenUpscaleQuoteRequest = {
        prompt: "",
        model: "Topaz-Video-Generative-Fast",
        task_type: "UPSCALE",
        src_task_ids: [MACHGEN_UPSCALE_SOURCE],
        upscale_config: { engine: "starlight-fast-2" },
        video_config: { height: 2160, duration_secs: 4 },
      };
      expect(
        machgen.api.v0.upscale.quote.schema.safeParse(request).success
      ).toBe(true);
      // 0.596 USD on 2026-10-26, as on 2026-10-25 for the same request.
      expect(await machgen.api.v0.upscale.quote(request)).toEqual({
        cost_micros: 596000,
      });
    } finally {
      await teardownPolly(ctx);
    }
  });
});
