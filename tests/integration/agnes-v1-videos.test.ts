import { appendFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  AgnesError,
  createAgnes,
  type AgnesV1VideosRequest,
  type AgnesVideoCreateResponse,
  type AgnesVideoTask,
} from "@apicity/agnes";
import {
  lastExchangeWasLive,
  setupPolly,
  teardownPolly,
  type PollyContext,
} from "../harness";

const MODEL = "agnes-video-3.0-preview";

const PAYLOAD = {
  model: MODEL,
  prompt:
    "A silver car driving along a coastal road at sunset, smooth tracking shot, warm cinematic lighting.",
  mode: "text",
  seconds: "5",
  size: "1080P",
  aspect_ratio: "16:9",
} satisfies AgnesV1VideosRequest;

// A task can wait in Agnes's queue for a long time: on 2026-12-12 two
// recorded ones each sat at `pending` until Agnes failed them 45 min after
// the create. Live queries run every 10 s for the first 3 min, then every
// 30 s, for at most 50 min. Replay reads the recorded queries at once.
const LIVE_WINDOW_MS = 50 * 60_000;
const liveDelayMs = (elapsedMs: number) =>
  elapsedMs < 3 * 60_000 ? 10_000 : 30_000;
const MAX_REPLAY_POLLS = 2000;
const RETRY = new Set([429, 500, 502, 503, 504]);
const TEST_TIMEOUT_MS = LIVE_WINDOW_MS + 5 * 60_000;

interface Outcome {
  created: AgnesVideoCreateResponse;
  task: AgnesVideoTask;
}

/**
 * Creates one task and queries it until it is terminal. The create is never
 * retried: one whose answer was lost may still have created, and billed, a
 * task. The harness saves each exchange as it arrives, so rerunning
 * dev:record replays the create and the queries so far and resumes querying
 * from the first one that is live.
 */
async function createAndQuery(recording: string): Promise<Outcome> {
  const agnes = createAgnes({
    apiKey: process.env.AGNES_AI_API_KEY ?? "agnes-test-key",
  });
  expect(agnes.v1.videos.schema.safeParse(PAYLOAD).success).toBe(true);

  const created = await agnes.v1.videos(PAYLOAD);
  // False when the create replayed: a resumed run sent nothing.
  let live = lastExchangeWasLive(recording);
  if (live) {
    // Recovery journal for paid recording sessions; never written in replay.
    appendFileSync(
      process.env.AGNES_RECORDING_LEDGER ??
        join(tmpdir(), "apicity-agnes-submissions.jsonl"),
      JSON.stringify({
        utc: new Date().toISOString(),
        recording,
        model: MODEL,
        id: created.id,
        video_id: created.video_id,
      }) + "\n"
    );
  }
  // Only what the queries need is checked before them, so a failed check
  // cannot leave a recording that holds the create alone.
  expect(created.video_id).toBeTruthy();

  let task: AgnesVideoTask = { id: created.id, status: created.status };
  let started = Date.now();
  for (let poll = 0; poll < MAX_REPLAY_POLLS; poll++) {
    // Recorded queries replay at once; wait only after one that was live.
    if (lastExchangeWasLive(recording)) {
      if (!live) started = Date.now();
      live = true;
      const elapsedMs = Date.now() - started;
      if (elapsedMs >= LIVE_WINDOW_MS) break;
      await new Promise((resolve) =>
        setTimeout(resolve, liveDelayMs(elapsedMs))
      );
    }
    try {
      task = await agnes.agnesapi({
        video_id: created.video_id,
        model_name: MODEL,
      });
    } catch (error) {
      // A 429 or 5xx does not fail the task: query it again (docs).
      if (error instanceof AgnesError && RETRY.has(error.status)) continue;
      throw error;
    }
    if (task.status === "completed" || task.status === "failed") break;
  }

  expect(created).toMatchObject({
    object: "video",
    model: MODEL,
    seconds: "5",
    size: "1080P",
  });
  // The docs show a `video_…` id; 3.0 Preview answered with the task id.
  expect(created.video_id).toBe(created.id);
  expect(["queued", "pending", "in_progress"]).toContain(created.status);
  expect(task.id).toBe(created.id);
  return { created, task };
}

describe("agnes v1.videos integration", () => {
  let ctx: PollyContext;

  afterEach(async () => {
    await teardownPolly(ctx);
  });

  it(
    "renders five seconds at 1080P from a prompt",
    async () => {
      const recording = "agnes/agnes-video-3-0-preview-text-to-video";
      ctx = setupPolly(recording);

      const { task } = await createAndQuery(recording);

      expect(task).toMatchObject({
        status: "completed",
        seconds: "5",
        size: "1080P",
      });
      expect(task.url).toMatch(/^https:\/\//);
    },
    TEST_TIMEOUT_MS
  );

  // 2026-12-12: the task sat at `pending` for 45 min while the video queue
  // was full, then Agnes failed it with `task_failed`, "执行超时" (execution
  // timed out), and no video.
  it(
    "reports the task Agnes failed after it timed out in the queue",
    async () => {
      const recording = "agnes/agnes-video-3-0-preview-timeout";
      ctx = setupPolly(recording);

      const { task } = await createAndQuery(recording);

      expect(task).toMatchObject({
        status: "failed",
        progress: 100,
        url: "",
        error: { code: "task_failed" },
      });
      expect(task.completed_at).toBeGreaterThan(task.created_at ?? 0);
    },
    TEST_TIMEOUT_MS
  );
});
