import { describe, it, expect, afterEach } from "vitest";
import {
  setupPolly,
  teardownPolly,
  getPollyMode,
  recordingExists,
  type PollyContext,
} from "../harness";
import { createMeta } from "@apicity/meta";

const recordingName = "meta/media-create";

describe("meta post.v25.media", () => {
  let ctx: PollyContext | undefined;

  afterEach(async () => {
    if (ctx) {
      await teardownPolly(ctx);
      ctx = undefined;
    }
  });

  it("creates a REELS container from a public video_url", async () => {
    if (getPollyMode() === "replay" && !recordingExists(recordingName)) {
      return;
    }

    ctx = setupPolly(recordingName);

    const provider = createMeta({
      accessToken: process.env.IG_ACCESS_TOKEN ?? "ig-test-token",
    });

    const igUserId = process.env.IG_USER_ID ?? "17841468656422628";
    const videoUrl =
      process.env.IG_TEST_VIDEO_URL ??
      "https://files.catbox.moe/example-reel.mp4";

    const res = await provider.post.v25.media(igUserId, {
      media_type: "REELS",
      video_url: videoUrl,
      caption: "hello from @apicity/meta",
    });

    expect(typeof res.id).toBe("string");
    expect(res.id).toMatch(/^[0-9]+$/);
  });
});
