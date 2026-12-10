import { afterEach, describe, expect, it } from "vitest";

import { createDropbox } from "@apicity/dropbox";
import {
  recordingExists,
  setupPolly,
  teardownPolly,
  type PollyContext,
} from "../harness";

const RECORDING_NAME = "dropbox/check-user";

function shouldUseLiveToken(ctx: PollyContext): boolean {
  if (ctx.mode === "record" || ctx.mode === "passthrough") return true;
  if (ctx.mode === "record-missing") return !recordingExists(RECORDING_NAME);
  return false;
}

function tokenForMode(ctx: PollyContext): string {
  if (!shouldUseLiveToken(ctx)) return "***";
  const token = process.env.DROPBOX_OAUTH_TOKEN;
  if (!token) {
    throw new Error("DROPBOX_OAUTH_TOKEN is required to record Dropbox HARs");
  }
  return token;
}

describe("dropbox check user integration", () => {
  let ctx: PollyContext | undefined;

  afterEach(async () => {
    if (ctx) {
      await teardownPolly(ctx);
      ctx = undefined;
    }
  });

  it("checks a query with the OAuth token", async () => {
    ctx = setupPolly(RECORDING_NAME);
    const dropbox = createDropbox({
      oauthToken: tokenForMode(ctx),
    });

    const checked = await dropbox.check.user({ query: "justin" });

    expect(checked.result).toBe("justin");
  });
});
