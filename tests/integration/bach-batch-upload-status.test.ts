import { afterEach, describe, expect, it } from "vitest";

import {
  BachError,
  createBach,
  type BachBatchUploadStatusData,
} from "@apicity/bach";
import {
  lastExchangeWasLive,
  setupPollyWithPersistScrubber,
  teardownPolly,
  type PersistedHarRecording,
  type PollyContext,
} from "../harness";
import { STREET_STILLS, stillUrl } from "../street-scene-helpers";

const LIVE_POLL_INTERVAL_MS = 2_000;
const MAX_POLLS = 60;
const TEST_TIMEOUT_MS = 150_000;

// The harness removes the signature from an asset's link. The number of the
// account that uploaded it is in the path, so take that out as well.
function maskAccount(recording: PersistedHarRecording): void {
  const content = recording.response?.content;
  if (content?.text) {
    content.text = content.text.replace(/\/images\/\d+\//g, "/images/00000/");
  }
}

// Bach keeps an upload for 30 days behind a link, so these free recordings
// send only the repo's own street stills.
describe("bach api.vdr.batchUpload.status integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  function provider() {
    return createBach({ apiKey: process.env.BACH_API_KEY ?? "bach-test-key" });
  }

  async function uploadAndWait(
    images: Array<{ image_data: string; image_name?: string }>
  ): Promise<BachBatchUploadStatusData> {
    const { commit, status } = provider().api.vdr.batchUpload;
    const { data } = await commit({ upload_type: "url", images });
    for (let poll = 0; poll < MAX_POLLS; poll++) {
      if (lastExchangeWasLive(ctx.polly.recordingName)) {
        await new Promise((resolve) =>
          setTimeout(resolve, LIVE_POLL_INTERVAL_MS)
        );
      }
      const upload = await status(data.batch_id);
      expect(upload.code).toBe(200);
      expect(upload.data.batch_id).toBe(data.batch_id);
      if (upload.data.status === "TASK_SUCCEEDED") return upload.data;
    }
    throw new Error(`Bach did not finish the batch in ${MAX_POLLS} polls`);
  }

  it(
    "reads the link of an uploaded street still",
    async () => {
      ctx = setupPollyWithPersistScrubber(
        "bach/batch-upload-status-finished",
        maskAccount
      );
      const image_name = STREET_STILLS.motorbikeLane.file;

      const batch = await uploadAndWait([
        { image_data: stillUrl("motorbikeLane"), image_name },
      ]);

      expect(batch).toMatchObject({
        total_count: 1,
        processed_count: 1,
        success_count: 1,
        failed_count: 0,
        pending_count: 0,
      });
      expect(batch.results).toHaveLength(1);
      expect(batch.results?.[0]).toMatchObject({
        index: 0,
        image_name,
        status: "TASK_SUCCEEDED",
      });
      const link = new URL(batch.results?.[0].image_url ?? "");
      expect(link.hostname).toBe("assets.bach.art");
      expect(link.searchParams.has("Expires")).toBe(true);
    },
    TEST_TIMEOUT_MS
  );

  it(
    "finishes a batch in which one file failed",
    async () => {
      ctx = setupPollyWithPersistScrubber(
        "bach/batch-upload-status-one-failed",
        maskAccount
      );
      const missing = "no-such-still.jpg";

      const batch = await uploadAndWait([
        { image_data: stillUrl("floodSoi") },
        {
          image_data: stillUrl("floodSoi").replace(
            STREET_STILLS.floodSoi.file,
            missing
          ),
          image_name: missing,
        },
      ]);

      // The batch succeeded; only the results say which file did not.
      expect(batch).toMatchObject({
        status: "TASK_SUCCEEDED",
        total_count: 2,
        success_count: 1,
        failed_count: 1,
      });
      const uploaded = batch.results?.find((result) => result.index === 0);
      expect(uploaded?.status).toBe("TASK_SUCCEEDED");
      expect(uploaded?.image_url).toBeTruthy();
      expect(uploaded?.image_name).toBeUndefined();
      const failed = batch.results?.find((result) => result.index === 1);
      expect(failed).toMatchObject({
        image_name: missing,
        status: "TASK_FAILED",
        error_message: expect.stringContaining("404"),
      });
      expect(failed?.image_url).toBeUndefined();
    },
    TEST_TIMEOUT_MS
  );

  it("surfaces the refusal of an unknown batch", async () => {
    ctx = setupPollyWithPersistScrubber(
      "bach/batch-upload-status-not-found",
      maskAccount
    );

    const error = await provider()
      .api.vdr.batchUpload.status("00000000000000000000000000000000")
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(BachError);
    expect(error).toMatchObject({ status: 404, code: 1200 });
  });
});
