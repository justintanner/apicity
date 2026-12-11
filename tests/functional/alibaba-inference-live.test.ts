import { expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { createAlibaba } from "@apicity/alibaba";
import type {
  AlibabaInferenceConnection,
  AlibabaInferenceFinishTaskRequest,
  AlibabaInferenceRunTaskRequest,
  AlibabaInferenceServerEvent,
} from "@apicity/alibaba";

const LIVE_ENABLED = process.env.ALIBABA_RUN_INFERENCE_LIVE === "1";
const WRITE_FIXTURES = process.env.ALIBABA_WRITE_FIXTURES === "1";
const EVIDENCE_DIR = process.env.ALIBABA_INFERENCE_EVIDENCE_DIR;

const SOURCE_URL = "wss://dashscope.aliyuncs.com/api-ws/v1/inference";
const AUDIO_FIXTURE_REL = "tests/fixtures/dialog.mp3";
const AUDIO_CHUNK_BYTES = 800;
const AUDIO_CHUNK_INTERVAL_MS = 100;

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForCondition(
  predicate: () => boolean,
  timeoutMs: number
): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return true;
    await sleep(50);
  }
  return predicate();
}

async function writeEvidence(name: string, data: unknown): Promise<void> {
  if (!EVIDENCE_DIR) return;
  await writeFile(
    path.join(EVIDENCE_DIR, name),
    JSON.stringify(data, null, 2) + "\n",
    "utf8"
  );
}

it.runIf(LIVE_ENABLED)(
  "verifies free DashScope probes: models list, WebSocket handshake, and bogus-model task-failed",
  { timeout: 60_000 },
  async () => {
    const apiKey = process.env.DASHSCOPE_API_KEY;
    if (!apiKey) {
      throw new Error("DASHSCOPE_API_KEY is required for the live test");
    }
    const provider = createAlibaba({ apiKey });

    // Step 1: confirm API key works via free models list
    const models = await provider.get.compatibleMode.v1.models();
    expect(Array.isArray(models.data)).toBe(true);
    expect(models.data.length).toBeGreaterThan(0);
    await writeEvidence("ac-z6wrqi-step1-models.json", {
      timestamp: new Date().toISOString(),
      modelCount: models.data.length,
      hasFunAsrRealtime: models.data.some((m) => m.id === "fun-asr-realtime"),
    });

    // Step 2: open socket and close immediately without sending any frame
    const step2Errors: string[] = [];
    const handshakeConn = await provider.ws.apiWs.v1.inference({
      onEvent: () => undefined,
      onError: (err) => step2Errors.push(err.message),
    });
    handshakeConn.close();
    await handshakeConn.closed;
    await writeEvidence("ac-z6wrqi-step2-handshake.json", {
      timestamp: new Date().toISOString(),
      source: SOURCE_URL,
      opened: true,
      errors: step2Errors,
    });
    expect(step2Errors).toEqual([]);

    // Step 3: run-task with bogus model and no audio -> expect task-failed
    const taskId = randomUUID().replace(/-/g, "");
    const events: AlibabaInferenceServerEvent[] = [];
    const errors: string[] = [];
    let closedFlag = false;
    let conn: AlibabaInferenceConnection | undefined;

    const runTask: AlibabaInferenceRunTaskRequest = {
      header: {
        action: "run-task",
        task_id: taskId,
        streaming: "duplex",
      },
      payload: {
        task_group: "audio",
        task: "asr",
        function: "recognition",
        model: "fun-asr-realtime-bogus",
        parameters: {
          format: "mp3",
          sample_rate: 22050,
        },
        input: {},
      },
    };

    const finishTask: AlibabaInferenceFinishTaskRequest = {
      header: {
        action: "finish-task",
        task_id: taskId,
        streaming: "duplex",
      },
      payload: { input: {} },
    };
    const clientEvents: Array<
      AlibabaInferenceRunTaskRequest | AlibabaInferenceFinishTaskRequest
    > = [runTask];

    try {
      conn = await provider.ws.apiWs.v1.inference({
        onEvent: (event) => events.push(event),
        onError: (err) => errors.push(err.message),
        onClose: () => {
          closedFlag = true;
        },
      });
      conn.send(runTask);
      await waitForCondition(
        () =>
          closedFlag ||
          events.some(
            (e) =>
              e.header.event === "task-failed" ||
              e.header.event === "task-started"
          ),
        15_000
      );
      if (
        !closedFlag &&
        events.some((e) => e.header.event === "task-started") &&
        !events.some((e) => e.header.event === "task-failed")
      ) {
        clientEvents.push(finishTask);
        conn.send(finishTask);
        await waitForCondition(
          () =>
            closedFlag ||
            events.some(
              (e) =>
                e.header.event === "task-failed" ||
                e.header.event === "task-finished"
            ),
          15_000
        );
      }
    } finally {
      conn?.close();
      await conn?.closed;
    }

    const transcript = {
      source: SOURCE_URL,
      capturedOn: new Date().toISOString().slice(0, 10),
      model: "fun-asr-realtime-bogus",
      audio: null,
      client: clientEvents,
      server: events,
      scrubbed: [] as string[],
    };

    await writeEvidence("ac-z6wrqi-step3-task-failed.json", {
      timestamp: new Date().toISOString(),
      errors,
      transcript,
    });

    if (WRITE_FIXTURES) {
      await writeFile(
        new URL(
          "../fixtures/alibaba-inference-task-failed.transcript.json",
          import.meta.url
        ),
        JSON.stringify(transcript, null, 2) + "\n",
        "utf8"
      );
    }

    expect(errors).toEqual([]);
    const failed = events.find((e) => e.header.event === "task-failed");
    expect(failed).toBeDefined();
    expect(
      failed?.header.error_code || failed?.header.error_message
    ).toBeTruthy();
  }
);

it.runIf(LIVE_ENABLED)(
  "captures a guarded fun-asr-realtime recognition session on dialog.mp3",
  { timeout: 60_000 },
  async () => {
    const apiKey = process.env.DASHSCOPE_API_KEY;
    if (!apiKey) {
      throw new Error("DASHSCOPE_API_KEY is required for the live test");
    }
    const provider = createAlibaba({ apiKey });
    const audio = await readFile(
      new URL("../fixtures/dialog.mp3", import.meta.url)
    );
    const taskId = randomUUID().replace(/-/g, "");
    const runTask: AlibabaInferenceRunTaskRequest = {
      header: {
        action: "run-task",
        task_id: taskId,
        streaming: "duplex",
      },
      payload: {
        task_group: "audio",
        task: "asr",
        function: "recognition",
        model: "fun-asr-realtime",
        parameters: {
          format: "mp3",
          sample_rate: 22050,
        },
        input: {},
      },
    };
    const finishTask: AlibabaInferenceFinishTaskRequest = {
      header: {
        action: "finish-task",
        task_id: taskId,
        streaming: "duplex",
      },
      payload: { input: {} },
    };

    const events: AlibabaInferenceServerEvent[] = [];
    const errors: string[] = [];
    let closedFlag = false;
    let framesSent = 0;
    let bytesSent = 0;
    let conn: AlibabaInferenceConnection | undefined;

    try {
      conn = await provider.ws.apiWs.v1.inference({
        onEvent: (event) => events.push(event),
        onError: (err) => errors.push(err.message),
        onClose: () => {
          closedFlag = true;
        },
      });
      conn.send(runTask);

      // Guard: wait for task-started before sending any audio frame.
      await waitForCondition(
        () =>
          closedFlag ||
          events.some(
            (e) =>
              e.header.event === "task-started" ||
              e.header.event === "task-failed"
          ),
        15_000
      );

      const started = events.some((e) => e.header.event === "task-started");
      const earlyFailed = events.find((e) => e.header.event === "task-failed");

      if (!started || earlyFailed || closedFlag) {
        await writeEvidence("ac-z6wrqi-step4-run-task-stopped.json", {
          timestamp: new Date().toISOString(),
          started,
          closedFlag,
          errors,
          events,
        });
        throw new Error(
          `STOP RULE: run-task did not return task-started (audio sent: 0 bytes). Events: ${JSON.stringify(events)}`
        );
      }

      // Stream audio at ~real-time pace (800 bytes every 100 ms)
      for (let offset = 0; offset < audio.length; offset += AUDIO_CHUNK_BYTES) {
        if (
          closedFlag ||
          events.some((e) => e.header.event === "task-failed")
        ) {
          break;
        }
        const chunk = audio.subarray(
          offset,
          Math.min(offset + AUDIO_CHUNK_BYTES, audio.length)
        );
        conn.sendAudio(chunk);
        framesSent += 1;
        bytesSent += chunk.length;
        if (offset + AUDIO_CHUNK_BYTES < audio.length) {
          await sleep(AUDIO_CHUNK_INTERVAL_MS);
        }
      }

      if (
        !closedFlag &&
        !events.some((e) => e.header.event === "task-failed")
      ) {
        conn.send(finishTask);
      }

      await waitForCondition(
        () =>
          closedFlag ||
          events.some(
            (e) =>
              e.header.event === "task-finished" ||
              e.header.event === "task-failed"
          ),
        30_000
      );
    } finally {
      conn?.close();
      await conn?.closed;
    }

    const transcript = {
      source: SOURCE_URL,
      capturedOn: new Date().toISOString().slice(0, 10),
      model: "fun-asr-realtime",
      audio: {
        fixture: AUDIO_FIXTURE_REL,
        format: "mp3",
        sample_rate: 22050,
        bytes: audio.length,
      },
      client: [
        runTask,
        { binary: { frames: framesSent, bytes: bytesSent } },
        finishTask,
      ],
      server: events,
      scrubbed: [] as string[],
    };

    await writeEvidence("ac-z6wrqi-step4-billed-session.json", {
      timestamp: new Date().toISOString(),
      errors,
      transcript,
    });

    if (WRITE_FIXTURES) {
      await writeFile(
        new URL(
          "../fixtures/alibaba-inference-fun-asr-realtime.transcript.json",
          import.meta.url
        ),
        JSON.stringify(transcript, null, 2) + "\n",
        "utf8"
      );
    }

    expect(errors).toEqual([]);
    expect(events.some((e) => e.header.event === "task-started")).toBe(true);
    expect(events.some((e) => e.header.event === "task-finished")).toBe(true);
    const finalResult = events.find(
      (e) =>
        e.header.event === "result-generated" &&
        e.payload?.output?.sentence?.sentence_end === true &&
        typeof e.payload?.usage?.duration === "number"
    );
    expect(finalResult).toBeDefined();
    expect(finalResult?.payload?.usage?.duration).toBeGreaterThan(0);
  }
);
