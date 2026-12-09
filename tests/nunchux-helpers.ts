import { expect } from "vitest";
import {
  createNunchux,
  type NunchuxKlingTaskCreateResponse,
  type NunchuxKlingImageTask,
  type NunchuxKlingTask,
  type NunchuxAlibabaVideoSynthesisRequest,
  type NunchuxBytedanceGenerationTasksRequest,
  type NunchuxBytedanceV2GenerationTasksRequest,
  type NunchuxBytedanceTaskResponse,
} from "@apicity/nunchux";
import type { PollyContext } from "./harness";
import { scaleTimeout } from "./time-scale";

const fixtures =
  "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures";
export const NUNCHUX_IMAGE = fixtures + "/cat1.jpg";
export const NUNCHUX_MAN_IMAGE = fixtures + "/man.jpg";
export const NUNCHUX_VIDEO = fixtures + "/cat1-kling-o3-3s.mp4";

const LIVE_WINDOW_MS = 60 * 60_000;
export const NUNCHUX_TEST_TIMEOUT_MS = scaleTimeout(
  LIVE_WINDOW_MS + 5 * 60_000
);

export function nunchuxClient(timeout?: number) {
  return createNunchux({
    apiKey: process.env.NUNCHUX_API_KEY ?? "nunchux-test-key",
    timeout,
  });
}

/** H3 Fast returns the rendered clip in its synchronous response. */
export function nunchuxVideoGenerations() {
  return nunchuxClient(180_000).v1.videos.generations;
}

interface TaskAdapter<T> {
  submit: () => Promise<string>;
  poll: (id: string) => Promise<T>;
  status: (task: T) => string;
  isSuccess: (status: string) => boolean;
  isFailure: (status: string) => boolean;
  outputUrl: (task: T) => string | undefined;
}

export async function recordNunchuxTask<T>(
  adapter: TaskAdapter<T>,
  ctx: PollyContext
): Promise<T> {
  // A partial HAR replays its submit and existing polls immediately. Start
  // backing off once Polly reaches the live tail of the same task.
  let live = ctx.mode !== "replay";
  ctx.polly.server.any().on("response", (req) => {
    live = req.action !== "replay";
  });
  const id = await adapter.submit();
  expect(id).toBeTruthy();
  if (live) process.stdout.write(`Nunchux task ${id}\n`);
  const start = Date.now();
  for (let i = 0; i < 2000; i++) {
    if (live) {
      const elapsed = Date.now() - start;
      if (elapsed >= LIVE_WINDOW_MS) break;
      const delay =
        elapsed < 120_000 ? 5000 : elapsed < 600_000 ? 15_000 : 30_000;
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
    const task = await adapter.poll(id);
    const status = adapter.status(task);
    if (adapter.isFailure(status))
      throw new Error(`Nunchux task ${id} ended with ${status}`);
    if (adapter.isSuccess(status)) {
      expect(adapter.outputUrl(task)).toMatch(/^https:\/\//);
      return task;
    }
  }
  throw new Error(
    `Nunchux task ${id} is still pending. Keep its task ID and HAR, then rerun dev:record in record-missing mode to resume polling.`
  );
}

export async function recordNunchuxAlibabaTask(
  body: NunchuxAlibabaVideoSynthesisRequest,
  ctx: PollyContext
) {
  const alibaba = nunchuxClient().v1.alibaba;
  const task = await recordNunchuxTask(
    {
      submit: async () => {
        const submitted =
          await alibaba.services.aigc.videoGeneration.videoSynthesis(body);
        expect(submitted.output.task_status).toBe("PENDING");
        return submitted.output.task_id;
      },
      poll: alibaba.tasks,
      status: (task) => task.output.task_status,
      isSuccess: (status) => status === "SUCCEEDED",
      isFailure: (status) => status === "FAILED" || status === "CANCELED",
      outputUrl: (task) => task.output.video_url,
    },
    ctx
  );
  expect(task.output.model).toBe(body.model);
  return task;
}

export function recordNunchuxBytedanceTask(
  body: NunchuxBytedanceGenerationTasksRequest,
  ctx: PollyContext
) {
  const tasks = nunchuxClient().v1.bytedance.contents.generations.tasks;
  return recordBytedanceResult(
    () => tasks(body),
    tasks.retrieve,
    body.model,
    ctx
  );
}

export function recordNunchuxBytedanceV2Task(
  body: NunchuxBytedanceV2GenerationTasksRequest,
  ctx: PollyContext
) {
  const tasks = nunchuxClient().v2.bytedance.contents.generations.tasks;
  return recordBytedanceResult(
    () => tasks(body),
    tasks.retrieve,
    body.model,
    ctx
  );
}

async function recordBytedanceResult(
  submit: () => Promise<{ id: string }>,
  poll: (id: string) => Promise<NunchuxBytedanceTaskResponse>,
  model: string,
  ctx: PollyContext
) {
  const task = await recordNunchuxTask(
    {
      submit: async () => (await submit()).id,
      poll,
      status: (task) => task.status,
      isSuccess: (status) => status === "succeeded",
      isFailure: (status) =>
        ["failed", "cancelled", "expired"].includes(status),
      outputUrl: (task) => task.content?.video_url,
    },
    ctx
  );
  expect(task.model).toBe(model);
  return task;
}

// minimax adapter (ac-1zu8fr.14)
export async function recordNunchuxMinimaxTask(
  body: import("@apicity/nunchux").NunchuxMinimaxVideoGenerationRequest,
  ctx: PollyContext
) {
  const v2 = nunchuxClient().v1.minimax.v2;
  return recordNunchuxTask(
    {
      submit: async () => (await v2.videoGeneration(body)).task_id,
      poll: v2.query.videoGeneration,
      status: (task) => task.task.status,
      isSuccess: (status) => status === "succeeded",
      isFailure: (status) => status === "failed" || status === "cancelled",
      outputUrl: (task) => task.task.content?.url,
    },
    ctx
  );
}

export function recordNunchuxKlingTask<
  T extends NunchuxKlingTask | NunchuxKlingImageTask,
>(
  submit: () => Promise<NunchuxKlingTaskCreateResponse>,
  poll: (id: string) => Promise<{ code: number; data: T[] }>,
  ctx: PollyContext
) {
  return recordNunchuxTask(
    {
      submit: async () => {
        const result = await submit();
        expect(result.code).toBe(0);
        expect(result.data.status).toBe("submitted");
        return result.data.id;
      },
      poll: async (id) => {
        const result = await poll(id);
        expect(result.code).toBe(0);
        const task = result.data[0];
        if (!task) throw new Error("Kling returned an empty task list.");
        expect(task.id).toBe(id);
        return task;
      },
      status: (task) => task.status,
      isSuccess: (status) => status === "succeeded",
      isFailure: (status) => status === "failed",
      outputUrl: (task) => task.outputs?.[0]?.url,
    },
    ctx
  );
}
