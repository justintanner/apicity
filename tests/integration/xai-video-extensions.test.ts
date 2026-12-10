import { describe, it, expect, afterEach } from "vitest";
import {
  setupPolly,
  teardownPolly,
  type PollyContext,
  mintXaiOtp,
} from "../harness";
import { createXaiProvider } from "../xai-provider";

describe("xai video extensions integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it("should extend a video from a source video URL", async () => {
    ctx = setupPolly("xai/video-extensions-basic");
    const provider = createXaiProvider();

    // Extend a sample video with a new prompt
    const req = {
      model: "grok-imagine-video" as const,
      prompt:
        "The scene continues with the character walking into a magical forest",
      video: {
        url: "https://vidgen.x.ai/xai-vidgen-bucket/xai-video-sample.mp4",
      },
      duration: 5 as const,
    };
    const result = await provider.post.v1.videos.extensions(
      req,
      mintXaiOtp("v1.videos.extensions", req)
    );

    expect(result.request_id).toBeTruthy();
    expect(typeof result.request_id).toBe("string");
  });
});
