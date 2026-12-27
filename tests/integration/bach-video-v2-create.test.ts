import { appendFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  BachError,
  createBach,
  type BachVideoTaskResponse,
  type BachVideoV2Request,
} from "@apicity/bach";
import {
  lastExchangeWasLive,
  setupPolly,
  teardownPolly,
  type PollyContext,
} from "../harness";
import { stillClipPrompt, stillUrl } from "../street-scene-helpers";

// A video from a street still (ac-netblw): the soi's still is the first
// frame, so the man, the street and the monitor lizards are in the picture
// before the prompt starts, and the prompt is the soi's wordless beat. `i2v`
// takes no aspect ratio: the clip keeps the still's 4:5 frame.
const I2V_PAYLOAD: BachVideoV2Request = {
  model_name: "Bach-1.0-Pro",
  input: {
    task: "i2v",
    prompt: stillClipPrompt("soiWires"),
    duration: 5,
    resolution: "480p",
    image_url: stillUrl("soiWires"),
  },
};

const LIVE_WINDOW_MS = 20 * 60_000;
const LIVE_POLL_INTERVAL_MS = 10_000;
const MAX_REPLAY_POLLS = 500;
const RETRY_STATUSES = new Set([429, 500, 502, 503, 504]);
const TEST_TIMEOUT_MS = LIVE_WINDOW_MS + 60_000;

describe("bach api.vdr.video.v2 integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  // The docs do not specify the HTTP status or envelope code for a refused
  // create; this free recording pins both (400, code 1000).
  it("surfaces Bach's 400 validation refusal for an invalid resolution", async () => {
    ctx = setupPolly("bach/video-v2-invalid-resolution");
    const bach = createBach({
      apiKey: process.env.BACH_API_KEY ?? "bach-test-key",
    });

    const error = await bach.api.vdr.video
      .v2({
        ...I2V_PAYLOAD,
        input: {
          ...I2V_PAYLOAD.input,
          resolution: "bogus" as never,
        },
      })
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(BachError);
    expect(error).toMatchObject({
      name: "BachError",
      status: 400,
      code: 1000,
    });
  });

  it(
    "creates a 5 s 480p Bach 1.0 Pro image-to-video task and polls to completion",
    async () => {
      const recording = "bach/video-v2-i2v";
      ctx = setupPolly(recording);
      const bach = createBach({
        apiKey: process.env.BACH_API_KEY ?? "bach-test-key",
      });

      expect(bach.api.vdr.video.v2.schema.safeParse(I2V_PAYLOAD).success).toBe(
        true
      );

      const created = await bach.api.vdr.video.v2(I2V_PAYLOAD);
      let live = lastExchangeWasLive(recording);
      if (live) {
        appendFileSync(
          process.env.BACH_RECORDING_LEDGER ??
            join(tmpdir(), "apicity-bach-submissions.jsonl"),
          JSON.stringify({
            utc: new Date().toISOString(),
            recording,
            model_name: I2V_PAYLOAD.model_name,
            task_id: created.data.task_id,
            status: created.data.status,
          }) + "\n"
        );
      }

      // Check only the task id before polling so an assertion cannot strand
      // the recording before the terminal receipt arrives.
      expect(created.data.task_id).toBeTruthy();

      let task: BachVideoTaskResponse | undefined;
      let started = Date.now();
      for (let poll = 0; poll < MAX_REPLAY_POLLS; poll++) {
        if (lastExchangeWasLive(recording)) {
          if (!live) started = Date.now();
          live = true;
          if (Date.now() - started >= LIVE_WINDOW_MS) break;
          await new Promise((resolve) =>
            setTimeout(resolve, LIVE_POLL_INTERVAL_MS)
          );
        }
        try {
          task = await bach.api.vdr.video.v2.retrieve(created.data.task_id);
        } catch (error) {
          if (error instanceof BachError && RETRY_STATUSES.has(error.status)) {
            continue;
          }
          throw error;
        }
        if (
          task.data.status === "TASK_SUCCEEDED" ||
          task.data.status === "TASK_FAILED"
        ) {
          break;
        }
      }

      expect(created.code).toBe(200);
      expect(created.data.status).toBe("TASK_PENDING");
      expect(created.data.created_at).toBeGreaterThan(0);

      expect(task).toBeDefined();
      expect(task!.code).toBe(200);
      expect(task!.data.task_id).toBe(created.data.task_id);
      expect(task!.data.status).toBe("TASK_SUCCEEDED");
      expect(task!.data.video_url).toMatch(/^https:\/\//);
      expect(task!.data.usage).toMatchObject({ video_output: 5 });
    },
    TEST_TIMEOUT_MS
  );
});
