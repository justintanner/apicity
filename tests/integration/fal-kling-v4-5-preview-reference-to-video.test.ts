import { afterEach, describe, expect, it } from "vitest";
import {
  createFal,
  FalError,
  type FalKlingV4p5PreviewReferenceToVideoRequest,
} from "@apicity/fal";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";

// tests/fixtures/cat1.jpg (768x1024) at its pinned raw URL.
const CAT =
  "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg";

describe("fal Kling 4.5 Preview reference-to-video", () => {
  let ctx: PollyContext | undefined;
  afterEach(async () => {
    if (ctx) await teardownPolly(ctx);
    ctx = undefined;
  });

  // The queue keys status on the app id (kling/v4.5-preview), and a request id
  // it never issued returns 404.
  it("reads a queue request that does not exist without a paid call", async () => {
    ctx = setupPolly(
      "fal/kling-v4-5-preview-reference-to-video-status-not-found"
    );
    const provider = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
    });
    const err = await provider.v1.queue
      .status({
        endpoint_id: "kling/v4.5-preview",
        request_id: "00000000-0000-4000-8000-000000000001",
      })
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(FalError);
    expect((err as FalError).status).toBe(404);
    expect((err as FalError).body).toEqual({ status: "NOT_FOUND" });
  });

  // Minimal recording: 3 s at 480p (Draft Mode), one reference image, no other
  // optional inputs.
  it("animates cat1.jpg as @Image1 in a three-second 480p draft clip", async () => {
    ctx = setupPolly("fal/kling-v4-5-preview-reference-to-video");
    const provider = createFal({
      apiKey: process.env.FAL_API_KEY ?? "fal-test-key",
      timeout: 1800000,
    });
    const payload = {
      prompt: "The cat in @Image1 blinks slowly and tilts its head.",
      image_urls: [CAT],
      duration: 3,
      resolution: "480p",
    } satisfies FalKlingV4p5PreviewReferenceToVideoRequest;
    expect(
      provider.run.kling.v4p5Preview.referenceToVideo.schema.safeParse(payload)
        .success
    ).toBe(true);
    const result =
      await provider.run.kling.v4p5Preview.referenceToVideo(payload);
    expect(result.video.url).toMatch(/^https:\/\//);
    expect(result.video.content_type).toBe("video/mp4");
    expect(typeof result.draft_id).toBe("string");
    expect(result.draft_id!.length).toBeGreaterThan(0);
    expect(typeof result.draft_expires_at).toBe("number");
    expect(result.draft_expires_at).toBeGreaterThan(0);
  }, 1800000);
});
