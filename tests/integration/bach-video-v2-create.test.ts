import { appendFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, assert, describe, expect, it } from "vitest";

import {
  BachError,
  createBach,
  type BachVideoTaskResponse,
  type BachVideoV2Request,
} from "@apicity/bach";
import { computeEstimate } from "@apicity/cost";
import {
  lastExchangeWasLive,
  setupPolly,
  teardownPolly,
  type PollyContext,
} from "../harness";
import {
  stillClipPrompt,
  stillUrl,
  textClipPrompt,
} from "../street-scene-helpers";

// A video from a street still (ac-netblw): the soi's still is the first
// frame, so the man, the street and the monitor lizards are in the picture
// before the prompt starts, and the prompt is the soi's wordless beat. `i2v`
// takes no aspect ratio: the clip keeps the still's 4:5 frame.
const I2V_PAYLOAD = {
  model_name: "Bach-1.0-Pro",
  input: {
    task: "i2v",
    prompt: stillClipPrompt("soiWires"),
    duration: 5,
    resolution: "480p",
    image_url: stillUrl("soiWires"),
  },
} satisfies BachVideoV2Request;

const T2V_PAYLOAD = {
  model_name: "Bach-1.0-Pro",
  input: {
    task: "t2v",
    prompt: textClipPrompt("floodStreet"),
    duration: 5,
    resolution: "480p",
    aspect_ratio: "9:16",
  },
} satisfies BachVideoV2Request;

// Bach numbers images in reference_inputs from @Image1. The street still
// supplies the only reference, so only output seconds are billed.
const R2V_PAYLOAD = {
  model_name: "Bach-1.0-Pro",
  input: {
    task: "r2v",
    prompt: stillClipPrompt("floodSoi", { still: "@Image1" }),
    duration: 4,
    resolution: "480p",
    aspect_ratio: "9:16",
    reference_inputs: [{ type: "image", url: stillUrl("floodSoi") }],
  },
} satisfies BachVideoV2Request;

const BACH_480P_USD_PER_SECOND = 0.03;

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

  it.each([
    {
      mode: "image-to-video",
      setup: () => setupPolly("bach/video-v2-i2v"),
      payload: I2V_PAYLOAD,
    },
    {
      mode: "text-to-video",
      setup: () => setupPolly("bach/video-v2-t2v"),
      payload: T2V_PAYLOAD,
    },
    {
      mode: "reference-to-video",
      setup: () => setupPolly("bach/video-v2-r2v"),
      payload: R2V_PAYLOAD,
    },
  ])(
    "creates a $payload.input.duration s 480p Bach 1.0 Pro $mode task and polls to completion",
    { timeout: TEST_TIMEOUT_MS },
    async ({ setup, payload }) => {
      ctx = setup();
      const recording = ctx.polly.recordingName;
      const bach = createBach({
        apiKey: process.env.BACH_API_KEY ?? "bach-test-key",
      });

      expect(bach.api.vdr.video.v2.schema.safeParse(payload).success).toBe(
        true
      );

      const created = await bach.api.vdr.video.v2(payload);
      let live = lastExchangeWasLive(recording);
      if (live) {
        appendFileSync(
          process.env.BACH_RECORDING_LEDGER ??
            join(tmpdir(), "apicity-bach-submissions.jsonl"),
          JSON.stringify({
            utc: new Date().toISOString(),
            recording,
            model_name: payload.model_name,
            task: payload.input.task,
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

      assert.isDefined(task);
      expect(task.code).toBe(200);
      expect(task.data.task_id).toBe(created.data.task_id);
      expect(task.data.status).toBe("TASK_SUCCEEDED");
      expect(task.data.video_url).toMatch(/^https:\/\//);

      assert.isDefined(task.data.usage);
      const billedSeconds = task.data.usage.video_output;
      expect(billedSeconds).toBe(payload.input.duration);
      const estimate = computeEstimate({ provider: "bach", payload });
      expect(estimate.warnings).toEqual([]);
      expect(estimate.usd).toBeCloseTo(
        billedSeconds * BACH_480P_USD_PER_SECOND,
        9
      );
    }
  );
});
