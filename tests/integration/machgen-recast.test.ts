import { describe, expect, it } from "vitest";
import { createMachGen } from "@apicity/machgen";
import { setupPolly, teardownPolly } from "../harness";
import {
  MACHGEN_SHARPEN_SOURCE,
  machgenRecastPayload,
  recordMachgenRecast,
} from "../machgen-helpers";

describe("MachGen RECAST", () => {
  // A made-up source id is refused before the task is accepted, so it is free.
  it("refuses an unknown source task", async () => {
    const ctx = setupPolly("machgen/minimax-h3-recast-unknown-source");
    try {
      const machgen = createMachGen({
        apiKey: process.env.MACHGEN_API_KEY ?? "test-key",
      });
      const unknown = "00000000-0000-4000-8000-000000000000";
      await expect(
        machgen.api.v0.generate(machgenRecastPayload(unknown, 1))
      ).rejects.toMatchObject({
        status: 404,
        detail: `Source asset ${unknown} not found`,
      });
    } finally {
      await teardownPolly(ctx);
    }
  });

  // MiniMax-H3 replaces the paper boat in its own 1 s 480p T2V with the cat
  // photo, at 768p and the source's length.
  it("recasts a MiniMax-H3 video with one reference image", async () => {
    await recordMachgenRecast(
      "machgen/minimax-h3-recast",
      () => setupPolly("machgen/minimax-h3-recast"),
      { sourceTaskId: MACHGEN_SHARPEN_SOURCE, sourceSecs: 1 }
    );
  }, 2400000);
});
