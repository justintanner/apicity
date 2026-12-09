import { afterEach, describe, expect, it } from "vitest";
import {
  createGoogleFlow,
  GoogleFlowError,
  GoogleFlowImagesResponseSchema,
} from "@apicity/googleflow";
import {
  setupPollyWithPersistScrubber,
  teardownPolly,
  type PersistedHarRecording,
  type PollyContext,
} from "../harness";

const SCRUBBED_EMAIL_HEX = "6163636f756e74406578616d706c652e636f6d";

function scrubFlowResponse(recording: PersistedHarRecording): void {
  const content = recording.response?.content;
  if (content?.text) {
    content.text = content.text
      .replace(/[\w.+-]+@[\w.-]+\.[a-zA-Z]+/g, "account@example.com")
      .replace(/-email:[0-9a-f]{12,}-/g, `-email:${SCRUBBED_EMAIL_HEX}-`)
      .replace(/-u\d+-/g, "-u00000-")
      .replace(/user:\d+/g, "user:00000");
  }
}

describe("googleflow nano-banana-3 integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  // resolution 1k and thinkingLevel medium are both nano-banana-3 defaults,
  // allowed on every plan and free of Flow credits; sending them proves the
  // live API takes the two fields on this model.
  it("generates one 1k text-to-image picture with nano-banana-3", async () => {
    ctx = setupPollyWithPersistScrubber(
      "google-flow/nano-banana-3-t2i",
      scrubFlowResponse
    );

    const provider = createGoogleFlow({
      apiKey: process.env.GOOGLE_FLOW_API_KEY ?? "replay-key",
      timeout: 300000,
    });

    const req = {
      prompt: "A red paper boat on a still pond, soft morning light.",
      model: "nano-banana-3" as const,
      count: 1,
      resolution: "1k" as const,
      thinkingLevel: "medium" as const,
    };

    expect(provider.post.v1.images.schema.safeParse(req).success).toBe(true);

    const result = await provider.post.v1.images(req);
    const parsed = GoogleFlowImagesResponseSchema.safeParse(result);
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.jobId).toEqual(expect.any(String));
    expect(parsed.data.media).toHaveLength(1);
    const generated = parsed.data.media[0]?.image?.generatedImage;
    expect(generated?.mediaGenerationId).toEqual(expect.any(String));
    expect(generated?.fifeUrl).toEqual(expect.any(String));
  }, 300000);

  it("returns 404 when reading a nonexistent account", async () => {
    ctx = setupPollyWithPersistScrubber(
      "google-flow/nano-banana-3-not-found",
      scrubFlowResponse
    );

    const provider = createGoogleFlow({
      apiKey: process.env.GOOGLE_FLOW_API_KEY ?? "replay-key",
    });

    let caught: unknown;
    try {
      await provider.get.v1.accounts.retrieve({
        email: "nonexistent@example.com",
      });
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(GoogleFlowError);
    expect((caught as GoogleFlowError).status).toBe(404);
  });
});
