import { expect, it } from "vitest";

import { createXai, withRetry } from "../../packages/provider/xai/src/index";
import type { XaiGrokImagineVideo15ImageToVideoRequest } from "../../packages/provider/xai/src/index";

// The start may have been billed, so `withRetry` must not start another video.
it("reports a video start without a request_id, once", async () => {
  const answer = { message: "accepted" };
  const requests: string[] = [];
  const xai = createXai({
    apiKey: "made-up",
    fetch: async (input, init) => {
      requests.push(`${init?.method} ${String(input)}`);
      return Response.json(answer);
    },
  });

  const imageToVideo = withRetry(
    (req: XaiGrokImagineVideo15ImageToVideoRequest) =>
      xai.post.v1.videos.generations.imageToVideo(req),
    { baseMs: 0 }
  );

  await expect(
    imageToVideo({
      image: { url: "https://example.invalid/a.png" },
      pollIntervalMs: 0,
      maxPolls: 2,
    })
  ).rejects.toMatchObject({
    message: "XAI video generation started without a request_id",
    status: 200,
    body: answer,
  });

  expect(requests).toEqual(["POST https://api.x.ai/v1/videos/generations"]);
});
