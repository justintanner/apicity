import { describe, it, expect, afterEach } from "vitest";
import {
  setupPolly,
  teardownPolly,
  getPollyMode,
  recordingExists,
  type PollyContext,
} from "../harness";
import { createMeta } from "@apicity/meta";

const recordingName = "meta/media-publish";

describe("meta post.v25.mediaPublish", () => {
  let ctx: PollyContext | undefined;

  afterEach(async () => {
    if (ctx) {
      await teardownPolly(ctx);
      ctx = undefined;
    }
  });

  it("publishes a finished container and returns the post id", async () => {
    if (getPollyMode() === "replay" && !recordingExists(recordingName)) {
      return;
    }

    ctx = setupPolly(recordingName);

    const provider = createMeta({
      accessToken: process.env.IG_ACCESS_TOKEN ?? "ig-test-token",
    });

    const igUserId = process.env.IG_USER_ID ?? "17841468656422628";
    const containerId = process.env.IG_TEST_CONTAINER_ID ?? "17927223327288548";

    const res = await provider.post.v25.mediaPublish(igUserId, {
      creation_id: containerId,
    });

    expect(typeof res.id).toBe("string");
    expect(res.id).toMatch(/^[0-9]+$/);
  });
});
