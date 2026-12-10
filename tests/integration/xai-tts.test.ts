import { describe, it, expect, afterEach } from "vitest";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import { createXai } from "@apicity/xai";

describe("xAI text-to-speech integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("should synthesize speech audio from text", async () => {
    ctx = setupPolly("xai/tts-welcome");

    const provider = createXai({
      apiKey: process.env.XAI_API_KEY ?? "xai-test-key",
    });

    const result = await provider.post.v1.tts({
      text: "Welcome to xAI. How can I help you today?",
      voice_id: "eve",
      language: "en",
    });

    expect(result).toBeInstanceOf(ArrayBuffer);
    expect(result.byteLength).toBeGreaterThan(0);
  });
});
