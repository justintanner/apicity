import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import { createOpenAi } from "@apicity/openai";

describe("openai files integration", () => {
  let ctx: PollyContext;

  describe("retrieve file", () => {
    beforeEach(() => {
      ctx = setupPolly("openai/files-retrieve");
    });

    afterEach(async () => {
      await teardownPolly(ctx);
    });

    it("should retrieve file info", async () => {
      const provider = createOpenAi({
        apiKey: process.env.OPENAI_API_KEY ?? "sk-test-key",
      });

      // Use a file ID from a previously uploaded file
      const files = await provider.get.v1.files();
      if (files.data.length === 0) return; // skip if no files

      const result = await provider.get.v1.files(files.data[0].id);

      expect(result.id).toBe(files.data[0].id);
      expect(result.object).toBe("file");
      expect(result.bytes).toBeGreaterThanOrEqual(0);
      expect(result.filename).toBeDefined();
    });
  });
});
