import { afterEach, describe, expect, it } from "vitest";

import { BachError, createBach } from "@apicity/bach";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  STREET_PHOTO_MIME_TYPE,
  STREET_STILLS,
  stillBytes,
  stillUrl,
} from "../street-scene-helpers";

// Bach keeps an upload for 30 days behind a link, so these free recordings
// send only the repo's own street stills.
describe("bach api.vdr.batchUpload.commit integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  function provider() {
    return createBach({ apiKey: process.env.BACH_API_KEY ?? "bach-test-key" });
  }

  it("uploads a street still by URL", async () => {
    ctx = setupPolly("bach/batch-upload-commit-url");
    const { commit } = provider().api.vdr.batchUpload;
    const payload = {
      upload_type: "url" as const,
      images: [
        {
          image_data: stillUrl("floodStreet"),
          image_name: STREET_STILLS.floodStreet.file,
        },
      ],
    };
    expect(commit.schema.safeParse(payload).success).toBe(true);

    const res = await commit(payload);

    expect(res.code).toBe(200);
    expect(res.message).toBeUndefined();
    expect(res.data.batch_id).toBeTruthy();
    expect(res.data).toMatchObject({ total_count: 1, status: "TASK_PENDING" });
  });

  it("uploads the bytes of a street still as a local file", async () => {
    ctx = setupPolly("bach/batch-upload-commit-file");
    const { commit } = provider().api.vdr.batchUpload;
    const payload = {
      files: [
        new File(
          [new Uint8Array(stillBytes("floodAlley"))],
          STREET_STILLS.floodAlley.file,
          {
            type: STREET_PHOTO_MIME_TYPE,
          }
        ),
      ],
      image_names: [STREET_STILLS.floodAlley.file],
    };
    expect(commit.schema.safeParse(payload).success).toBe(true);

    const res = await commit(payload);

    expect(res.code).toBe(200);
    expect(res.data.batch_id).toBeTruthy();
    expect(res.data).toMatchObject({ total_count: 1, status: "TASK_PENDING" });
  });

  it("surfaces the refusal of an empty asset list", async () => {
    ctx = setupPolly("bach/batch-upload-commit-empty-images");

    const error = await provider()
      .api.vdr.batchUpload.commit({ upload_type: "url", images: [] })
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(BachError);
    expect(error).toMatchObject({
      status: 400,
      code: 10004,
      body: { data: { reason: "EMPTY_IMAGE_LIST" } },
    });
  });
});
