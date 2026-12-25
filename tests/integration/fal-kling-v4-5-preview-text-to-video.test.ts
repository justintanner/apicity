import { afterEach, describe, expect, it } from "vitest";
import {
  createFal,
  FalError,
  type FalKlingV4p5PreviewTextToVideoRequest,
} from "@apicity/fal";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";

describe("fal Kling 4.5 Preview text-to-video", () => {
  let ctx: PollyContext | undefined;
  afterEach(async () => {
    if (ctx) await teardownPolly(ctx);
    ctx = undefined;
  });

  // The queue keys status on the app id (kling/v4.5-preview), and a request id
  // it never issued returns 404.
  it("reads a queue request that does not exist without a paid call", async () => {
    ctx = setupPolly("fal/kling-v4-5-preview-text-to-video-status-not-found");
    const provider = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
    });
    const err = await provider.v1.queue
      .status({
        endpoint_id: "kling/v4.5-preview",
        request_id: "00000000-0000-4000-8000-000000000002",
      })
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(FalError);
    expect((err as FalError).status).toBe(404);
    expect((err as FalError).body).toEqual({ status: "NOT_FOUND" });
  });

  // 720p is not a Kling 4.5 Preview resolution, so fal refuses the body before
  // it generates (x-fal-billable-units: 0).
  it("surfaces fal's 422 for a resolution outside the enum", async () => {
    ctx = setupPolly("fal/kling-v4-5-preview-text-to-video-invalid-resolution");
    const provider = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
    });
    const payload = { prompt: "A cat blinks.", resolution: "720p" };
    const { textToVideo } = provider.run.kling.v4p5Preview;
    expect(textToVideo.schema.safeParse(payload).success).toBe(false);
    const err = await textToVideo(
      payload as unknown as FalKlingV4p5PreviewTextToVideoRequest
    ).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(FalError);
    expect((err as FalError).status).toBe(422);
    expect((err as FalError).body).toMatchObject({
      detail: [
        {
          loc: ["body", "resolution"],
          msg: "Input should be '480p' or '1080p'",
          type: "literal_error",
        },
      ],
    });
  });

  // Minimal recording: 3 s at 480p (Draft Mode).
  it("renders a three-second 480p draft clip from a prompt", async () => {
    ctx = setupPolly("fal/kling-v4-5-preview-text-to-video");
    const provider = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
      timeout: 1800000,
    });
    const payload = {
      prompt:
        "A lighthouse beam sweeps across a calm sea at dusk, slow aerial push-in.",
      duration: 3,
      resolution: "480p",
      aspect_ratio: "16:9",
    } satisfies FalKlingV4p5PreviewTextToVideoRequest;
    const { textToVideo } = provider.run.kling.v4p5Preview;
    expect(textToVideo.schema.safeParse(payload).success).toBe(true);
    const result = await textToVideo(payload);
    expect(result.video.url).toMatch(/^https:\/\//);
    expect(result.video.content_type).toBe("video/mp4");
    expect(result.draft_id).toEqual(expect.stringMatching(/.+/));
    expect(result.draft_expires_at).toBeGreaterThan(0);
  }, 1800000);
});
