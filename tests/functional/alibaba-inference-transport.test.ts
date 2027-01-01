import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { once } from "node:events";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { WebSocketServer } from "ws";
import {
  AlibabaError,
  AlibabaFunAsrRealtimeModelSchema,
  AlibabaInferenceContinueTaskRequestSchema,
  AlibabaInferenceRunTaskRequestSchema,
  AlibabaQwenAsrMessageModelSchema,
  createAlibaba,
  type AlibabaInferenceClientEvent,
  type AlibabaInferenceConnection,
  type AlibabaInferenceRunTaskRequest,
  type AlibabaInferenceServerEvent,
} from "@apicity/alibaba";
import {
  alibabaInferenceURL,
  connectAlibabaInference,
} from "../../packages/provider/alibaba/src/realtime";

interface TranscriptFixture {
  source: string;
  capturedOn: string;
  model: string;
  audio: {
    fixture: string;
    format: string;
    sample_rate: number;
    bytes: number;
  } | null;
  client: Array<
    AlibabaInferenceClientEvent | { binary: { frames: number; bytes: number } }
  >;
  server: AlibabaInferenceServerEvent[];
  scrubbed: string[];
}

const FIXTURES_DIR = path.resolve(process.cwd(), "tests/fixtures");

function loadTranscript(name: string): TranscriptFixture {
  return JSON.parse(
    readFileSync(path.join(FIXTURES_DIR, name), "utf8")
  ) as TranscriptFixture;
}

describe("Alibaba DashScope inference WebSocket transport", () => {
  const connections: AlibabaInferenceConnection[] = [];
  const servers: WebSocketServer[] = [];

  afterEach(async () => {
    for (const connection of connections.splice(0)) connection.close();
    for (const server of servers.splice(0)) {
      for (const socket of server.clients) socket.terminate();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  async function startSocketServer() {
    const socket = new WebSocketServer({ port: 0, host: "127.0.0.1" });
    servers.push(socket);
    await once(socket, "listening");
    const address = socket.address();
    if (!address || typeof address === "string") {
      throw new Error("Expected TCP address");
    }
    return {
      socket,
      port: address.port,
      wsBaseURL: `ws://127.0.0.1:${address.port}`,
      httpBaseURL: `http://127.0.0.1:${address.port}/compatible-mode/v1`,
    };
  }

  it("maps default, regional, workspace, and explicit WebSocket URLs", () => {
    expect(alibabaInferenceURL()).toBe(
      "wss://dashscope.aliyuncs.com/api-ws/v1/inference"
    );
    expect(
      alibabaInferenceURL(
        "https://dashscope-intl.aliyuncs.com/compatible-mode/v1"
      )
    ).toBe("wss://dashscope-intl.aliyuncs.com/api-ws/v1/inference");
    expect(
      alibabaInferenceURL(
        "https://ws-1.cn-beijing.maas.aliyuncs.com/compatible-mode/v1"
      )
    ).toBe("wss://ws-1.cn-beijing.maas.aliyuncs.com/api-ws/v1/inference");
    expect(alibabaInferenceURL("http://127.0.0.1:9999/api/v1")).toBe(
      "ws://127.0.0.1:9999/api-ws/v1/inference"
    );
    expect(alibabaInferenceURL("ws://127.0.0.1:9")).toBe(
      "ws://127.0.0.1:9/api-ws/v1/inference"
    );
    expect(alibabaInferenceURL("ws://127.0.0.1:9/")).toBe(
      "ws://127.0.0.1:9/api-ws/v1/inference"
    );
    expect(alibabaInferenceURL("ws://127.0.0.1:9/custom/socket?x=1")).toBe(
      "ws://127.0.0.1:9/custom/socket?x=1"
    );

    for (const bad of ["ftp://dashscope.aliyuncs.com", "not a url"]) {
      expect(() => alibabaInferenceURL(bad)).toThrow(AlibabaError);
      try {
        alibabaInferenceURL(bad);
      } catch (err) {
        expect(err).toMatchObject({
          status: 400,
          message: "Invalid inference baseURL",
        });
      }
    }
  });

  it("replays the captured fun-asr-realtime transcript over alibaba.ws.apiWs.v1.inference", async () => {
    const fixture = loadTranscript(
      "alibaba-inference-fun-asr-realtime.transcript.json"
    );
    expect(fixture.scrubbed).toEqual([]);
    expect(JSON.stringify(fixture)).not.toMatch(/\bsk-[a-z0-9]{8,}|Bearer\s/i);

    const runTask = fixture.client[0] as AlibabaInferenceRunTaskRequest;
    const finishTask = fixture.client[2] as AlibabaInferenceClientEvent;
    expect(
      AlibabaInferenceRunTaskRequestSchema.safeParse(runTask).success
    ).toBe(true);

    const { socket, httpBaseURL } = await startSocketServer();
    let authorization = "";
    let requestPath = "";
    const receivedControl: unknown[] = [];
    let receivedAudioBytes = 0;

    socket.once("connection", (peer, request) => {
      authorization = request.headers.authorization ?? "";
      requestPath = request.url ?? "";
      peer.on("message", (data, isBinary) => {
        if (isBinary) {
          const buf = Buffer.isBuffer(data)
            ? data
            : Buffer.concat(Array.isArray(data) ? data : [Buffer.from(data)]);
          receivedAudioBytes += buf.byteLength;
          return;
        }
        const parsed = JSON.parse(data.toString()) as {
          header?: { action?: string };
        };
        receivedControl.push(parsed);
        if (parsed.header?.action === "run-task") {
          peer.send(JSON.stringify(fixture.server[0]));
        } else if (parsed.header?.action === "finish-task") {
          for (const event of fixture.server.slice(1)) {
            peer.send(JSON.stringify(event));
          }
          peer.close();
        }
      });
    });

    const alibaba = createAlibaba({
      apiKey: "sk-fixture",
      baseURL: httpBaseURL,
    });
    expect(alibaba.ws.apiWs.v1.inference.schema).toBe(
      AlibabaInferenceRunTaskRequestSchema
    );

    const events: AlibabaInferenceServerEvent[] = [];
    const connection = await alibaba.ws.apiWs.v1.inference({
      onEvent: (event) => events.push(event),
    });
    connections.push(connection);

    connection.send(runTask);
    await expect
      .poll(() => events.some((event) => event.header.event === "task-started"))
      .toBe(true);

    connection.sendAudio(new Uint8Array([0xff, 0xf3, 0x44, 0xc4]));
    connection.send(finishTask);

    await connection.closed;

    expect(authorization).toBe("Bearer sk-fixture");
    expect(requestPath).toBe("/api-ws/v1/inference");
    expect(receivedControl).toEqual([runTask, finishTask]);
    expect(receivedAudioBytes).toBe(4);
    expect(events).toEqual(fixture.server);

    const finalSentenceEvent = events.find(
      (event) =>
        event.header.event === "result-generated" &&
        event.payload?.output?.sentence?.sentence_end === true
    );
    expect(finalSentenceEvent?.payload?.output?.sentence?.text).toBe(
      "Hello, welcome to the meeting. Today we will discuss the project timeline and deliverables. "
    );

    const finishedEvent = events[events.length - 1];
    expect(finishedEvent?.header.event).toBe("task-finished");
    expect(finishedEvent?.payload?.usage?.duration).toBe(6);

    expect(() => connection.send(finishTask)).toThrow(AlibabaError);
    expect(() => connection.sendAudio(new Uint8Array([0]))).toThrow("closed");
  });

  it("replays the captured task-failed transcript for an unknown model", async () => {
    const fixture = loadTranscript(
      "alibaba-inference-task-failed.transcript.json"
    );
    expect(fixture.scrubbed).toEqual([]);
    expect(JSON.stringify(fixture)).not.toMatch(/\bsk-[a-z0-9]{8,}|Bearer\s/i);

    const runTask = fixture.client[0] as AlibabaInferenceClientEvent;
    const finishTask = fixture.client[1] as AlibabaInferenceClientEvent;

    const { socket, wsBaseURL } = await startSocketServer();
    socket.once("connection", (peer) => {
      peer.on("message", (data, isBinary) => {
        if (isBinary) return;
        const parsed = JSON.parse(data.toString()) as {
          header?: { action?: string };
        };
        if (parsed.header?.action === "run-task") {
          peer.send(JSON.stringify(fixture.server[0]));
        } else if (parsed.header?.action === "finish-task") {
          peer.send(JSON.stringify(fixture.server[1]));
          peer.close();
        }
      });
    });

    const events: AlibabaInferenceServerEvent[] = [];
    const connection = await connectAlibabaInference({
      apiKey: "sk-fixture",
      baseURL: wsBaseURL,
      onEvent: (event) => events.push(event),
    });
    connections.push(connection);

    connection.send(runTask);
    await expect
      .poll(() => events.some((event) => event.header.event === "task-started"))
      .toBe(true);
    connection.send(finishTask);

    await connection.closed;

    expect(events).toEqual(fixture.server);
    expect(events[1]?.header).toMatchObject({
      event: "task-failed",
      error_code: "InvalidParameter",
      error_message: "Model not exist.",
    });
  });

  async function replayQwenSession(model: string) {
    const fixture = loadTranscript(
      `alibaba-inference-${model.replaceAll(".", "-")}.transcript.json`
    );
    expect(fixture.scrubbed).toEqual([]);
    expect(JSON.stringify(fixture)).not.toMatch(/\bsk-[a-z0-9]{8,}|Bearer\s/i);
    expect(fixture.model).toBe(model);
    expect(fixture.audio).toMatchObject({ format: "pcm", sample_rate: 16000 });

    const runTask = fixture.client[0] as AlibabaInferenceRunTaskRequest;
    const finishTask = fixture.client[2] as AlibabaInferenceClientEvent;
    expect(
      AlibabaInferenceRunTaskRequestSchema.safeParse(runTask).success
    ).toBe(true);
    expect(runTask.payload.model).toBe(model);

    const { socket, httpBaseURL } = await startSocketServer();
    let requestPath = "";
    const receivedControl: unknown[] = [];
    let receivedAudioBytes = 0;
    let receivedAudioFrames = 0;

    socket.once("connection", (peer, request) => {
      requestPath = request.url ?? "";
      peer.on("message", (data, isBinary) => {
        if (isBinary) {
          const buf = Buffer.isBuffer(data)
            ? data
            : Buffer.concat(Array.isArray(data) ? data : [Buffer.from(data)]);
          receivedAudioBytes += buf.byteLength;
          receivedAudioFrames += 1;
          return;
        }
        const parsed = JSON.parse(data.toString()) as {
          header?: { action?: string };
        };
        receivedControl.push(parsed);
        if (parsed.header?.action === "run-task") {
          peer.send(JSON.stringify(fixture.server[0]));
        } else if (parsed.header?.action === "finish-task") {
          for (const event of fixture.server.slice(1)) {
            peer.send(JSON.stringify(event));
          }
          peer.close();
        }
      });
    });

    const alibaba = createAlibaba({
      apiKey: "sk-fixture",
      baseURL: httpBaseURL,
    });
    const events: AlibabaInferenceServerEvent[] = [];
    const connection = await alibaba.ws.apiWs.v1.inference({
      onEvent: (event) => events.push(event),
    });
    connections.push(connection);

    connection.send(runTask);
    await expect
      .poll(() => events.some((event) => event.header.event === "task-started"))
      .toBe(true);

    // Exercise context replacement locally between audio frames. It does
    // not require a separate reply from DashScope.
    const update = AlibabaInferenceContinueTaskRequestSchema.parse({
      header: { ...runTask.header, action: "continue-task" },
      payload: {
        input: {
          context: [
            {
              role: "user",
              content: [{ type: "input_text", text: "timeline" }],
            },
            {
              role: "assistant",
              content: [{ type: "text", text: "Project timeline" }],
            },
          ],
        },
      },
    });
    const wav = readFileSync(path.join(FIXTURES_DIR, "dialog-16k-mono.wav"));
    const data = wav.indexOf("data");
    expect(data).toBeGreaterThan(0);
    const pcm = wav.subarray(data + 8, data + 8 + wav.readUInt32LE(data + 4));
    // Replay the original 100 ms PCM frames without sleeping between them.
    for (let offset = 0; offset < pcm.length; offset += 3200) {
      connection.sendAudio(pcm.subarray(offset, offset + 3200));
      if (offset === 0) connection.send(update);
    }
    connection.send(finishTask);

    await connection.closed;

    expect(requestPath).toBe("/api-ws/v1/inference");
    expect(receivedControl).toEqual([runTask, update, finishTask]);
    expect(receivedAudioBytes).toBe(fixture.audio?.bytes);
    expect(fixture.client[1]).toEqual({
      binary: { frames: receivedAudioFrames, bytes: receivedAudioBytes },
    });
    expect(events).toEqual(fixture.server);

    const finalSentenceEvent = events.find(
      (event) =>
        event.header.event === "result-generated" &&
        event.payload?.output?.sentence?.sentence_end === true
    );
    const finishedEvent = events[events.length - 1];
    expect(finishedEvent?.header.event).toBe("task-finished");
    expect(finalSentenceEvent?.payload?.usage).toEqual(
      finishedEvent?.payload?.usage
    );
    return {
      output: finalSentenceEvent?.payload?.output,
      usage: finishedEvent?.payload?.usage,
    };
  }

  it("replays the captured qwen-audio-3.1-asr-flash-message transcript over alibaba.ws.apiWs.v1.inference", async () => {
    const { output, usage } = await replayQwenSession(
      "qwen-audio-3.1-asr-flash-message"
    );
    const sentence = output?.sentence;
    expect(sentence?.text).toBe(
      "Hello, welcome to the meeting. Today we will discuss the project timeline and deliverables. "
    );
    expect(sentence?.stash).toMatchObject({ sentence_id: 2, text: "" });

    // The session states billed tokens (and audio seconds) on the final
    // sentence and again on task-finished.
    expect(usage).toEqual({
      duration: 6,
      input_tokens: 75,
      output_tokens: 18,
      total_tokens: 93,
    });
  });

  it("replays qwen-audio-4-asr-streaming with a final language and cumulative audio seconds", async () => {
    const { output, usage } = await replayQwenSession(
      "qwen-audio-4-asr-streaming"
    );
    expect(output?.sentence?.language).toBe("en");
    expect(output?.sentence?.text).toBe(
      "Hello, welcome to the meeting. Today, we will discuss the project timeline and deliverables. "
    );
    expect(output?.sentence?.end_time).toBe(5950);
    expect(output?.usage).toEqual(usage);
    expect(usage).toEqual({
      duration: 6,
      input_tokens: 0,
      output_tokens: 0,
      total_tokens: 0,
    });
  });

  it.each(["message", "streaming"])(
    "replays the captured qwen-audio-asr-%s refusal for an unknown model",
    async (family) => {
      const fixture = loadTranscript(
        `alibaba-inference-qwen-asr-${family}-unknown-model.transcript.json`
      );
      expect(fixture.scrubbed).toEqual([]);
      expect(JSON.stringify(fixture)).not.toMatch(
        /\bsk-[a-z0-9]{8,}|Bearer\s/i
      );
      expect(fixture.audio).toBeNull();

      const runTask = fixture.client[0] as AlibabaInferenceRunTaskRequest;
      const finishTask = fixture.client[1] as AlibabaInferenceClientEvent;
      // The id fits the family grammar, so local validation passes it; the
      // server accepts the task and refuses the model only at finish-task.
      expect(
        AlibabaInferenceRunTaskRequestSchema.safeParse(runTask).success
      ).toBe(true);

      const { socket, wsBaseURL } = await startSocketServer();
      socket.once("connection", (peer) => {
        peer.on("message", (data, isBinary) => {
          if (isBinary) return;
          const parsed = JSON.parse(data.toString()) as {
            header?: { action?: string };
          };
          if (parsed.header?.action === "run-task") {
            peer.send(JSON.stringify(fixture.server[0]));
          } else if (parsed.header?.action === "finish-task") {
            peer.send(JSON.stringify(fixture.server[1]));
            peer.close(1011, "Model not exist.");
          }
        });
      });

      const events: AlibabaInferenceServerEvent[] = [];
      const connection = await connectAlibabaInference({
        apiKey: "sk-fixture",
        baseURL: wsBaseURL,
        onEvent: (event) => events.push(event),
      });
      connections.push(connection);

      connection.send(runTask);
      await expect
        .poll(() =>
          events.some((event) => event.header.event === "task-started")
        )
        .toBe(true);
      connection.send(finishTask);

      await connection.closed;

      expect(events).toEqual(fixture.server);
      expect(events[1]?.header).toMatchObject({
        event: "task-failed",
        error_code: "InvalidParameter",
        error_message: "Model not exist.",
      });
    }
  );

  it("preserves rejected handshake HTTP status and parsed JSON body", async () => {
    const http = createServer();
    http.on("upgrade", (_request, socket) => {
      const body = JSON.stringify({
        code: "InvalidApiKey",
        message: "private key error",
      });
      socket.end(
        `HTTP/1.1 401 Unauthorized\r\nContent-Type: application/json\r\nContent-Length: ${Buffer.byteLength(body)}\r\nConnection: close\r\n\r\n${body}`
      );
    });
    http.listen(0, "127.0.0.1");
    await once(http, "listening");
    const address = http.address();
    if (!address || typeof address === "string") {
      throw new Error("Expected TCP address");
    }
    try {
      await expect(
        connectAlibabaInference({
          apiKey: "sk-bad",
          baseURL: `ws://127.0.0.1:${address.port}`,
          onEvent: () => undefined,
        })
      ).rejects.toMatchObject({
        status: 401,
        message: "Inference handshake failed with HTTP 401",
        body: { code: "InvalidApiKey", message: "private key error" },
      });
    } finally {
      http.closeAllConnections();
      await new Promise<void>((resolve) => http.close(() => resolve()));
    }
  });

  it("aborts both an established connection and a pre-aborted signal with 499", async () => {
    const { wsBaseURL } = await startSocketServer();
    const controller = new AbortController();
    const connection = await connectAlibabaInference({
      apiKey: "sk-fixture",
      baseURL: wsBaseURL,
      signal: controller.signal,
      onEvent: () => undefined,
    });
    connections.push(connection);

    controller.abort();
    await connection.closed;

    await expect(
      connectAlibabaInference({
        apiKey: "sk-fixture",
        baseURL: wsBaseURL,
        signal: controller.signal,
        onEvent: () => undefined,
      })
    ).rejects.toMatchObject({
      status: 499,
      message: "Inference connection cancelled",
    });
  });

  it("closes malformed text and binary server frames with a redacted 502 error", async () => {
    const cases = [
      {
        label: "malformed JSON",
        send: (peer: import("ws").WebSocket) => peer.send("private invalid"),
      },
      {
        label: "binary frame",
        send: (peer: import("ws").WebSocket) =>
          peer.send(Buffer.from([0x01, 0x02]), { binary: true }),
      },
    ];

    for (const testCase of cases) {
      const { socket, wsBaseURL } = await startSocketServer();
      socket.once("connection", (peer) => testCase.send(peer));

      const errors: Error[] = [];
      const connection = await connectAlibabaInference({
        apiKey: "sk-fixture",
        baseURL: wsBaseURL,
        onEvent: () => {
          throw new Error(`Invalid event (${testCase.label}) must not fire`);
        },
        onError: (error) => errors.push(error),
      });
      connections.push(connection);

      await connection.closed;
      expect(errors, testCase.label).toHaveLength(1);
      expect(errors[0], testCase.label).toBeInstanceOf(AlibabaError);
      expect(errors[0], testCase.label).toMatchObject({
        status: 502,
        message: "Invalid inference event",
      });
    }
  });

  it("validates Fun-ASR-Realtime model ids and run-task parameter bounds", () => {
    for (const accepted of [
      "fun-asr-realtime",
      "fun-asr-realtime-2026-02-28",
      "fun-asr-flash-8k-realtime",
      "fun-asr-flash-8k-realtime-2026-01-28",
      "fun-asr-mtl-realtime-2025-12-10",
    ]) {
      expect(
        AlibabaFunAsrRealtimeModelSchema.safeParse(accepted).success,
        accepted
      ).toBe(true);
    }

    for (const rejected of [
      "fun-asr",
      "fun-asr-realtim",
      "qwen3-asr-flash-realtime",
      "",
    ]) {
      expect(
        AlibabaFunAsrRealtimeModelSchema.safeParse(rejected).success,
        rejected
      ).toBe(false);
    }

    const baseRequest = {
      header: {
        action: "run-task" as const,
        task_id: "0123456789abcdef0123456789abcdef",
        streaming: "duplex" as const,
      },
      payload: {
        task_group: "audio" as const,
        task: "asr" as const,
        function: "recognition" as const,
        model: "fun-asr-realtime" as const,
        parameters: {
          format: "pcm" as const,
          sample_rate: 16000,
        },
        input: {},
      },
    };
    expect(
      AlibabaInferenceRunTaskRequestSchema.safeParse(baseRequest).success
    ).toBe(true);

    expect(
      AlibabaInferenceRunTaskRequestSchema.safeParse({
        ...baseRequest,
        payload: {
          ...baseRequest.payload,
          parameters: {
            ...baseRequest.payload.parameters,
            max_sentence_silence: 100,
          },
        },
      }).success
    ).toBe(false);

    expect(
      AlibabaInferenceRunTaskRequestSchema.safeParse({
        ...baseRequest,
        payload: {
          ...baseRequest.payload,
          parameters: {
            ...baseRequest.payload.parameters,
            speech_noise_threshold: 1.5,
          },
        },
      }).success
    ).toBe(false);
  });

  it("validates Qwen-Audio-ASR-Message model ids, parameters, context and continue-task", () => {
    for (const accepted of [
      "qwen-audio-3.1-asr-flash-message",
      "qwen-audio-3.1-asr-flash-message-2026-12-18",
      "qwen-audio-3.2-asr-plus-message",
      "qwen-audio-4-asr-message",
    ]) {
      expect(
        AlibabaQwenAsrMessageModelSchema.safeParse(accepted).success,
        accepted
      ).toBe(true);
      expect(
        AlibabaFunAsrRealtimeModelSchema.safeParse(accepted).success,
        accepted
      ).toBe(false);
    }

    for (const rejected of [
      "qwen-audio-3.1-asr-flash",
      "qwen-audio-3.1-tts-flash",
      "qwen3-asr-flash-realtime",
      "fun-asr-realtime",
      "",
    ]) {
      expect(
        AlibabaQwenAsrMessageModelSchema.safeParse(rejected).success,
        rejected
      ).toBe(false);
    }

    const baseRequest = {
      header: {
        action: "run-task" as const,
        task_id: "0123456789abcdef0123456789abcdef",
        streaming: "duplex" as const,
      },
      payload: {
        task_group: "audio" as const,
        task: "asr" as const,
        function: "recognition" as const,
        model: "qwen-audio-3.1-asr-flash-message",
        parameters: {
          format: "pcm" as const,
          sample_rate: 16000 as const,
        },
        input: {},
      },
    };
    const withParameters = (parameters: Record<string, unknown>) => ({
      ...baseRequest,
      payload: {
        ...baseRequest.payload,
        parameters: { ...baseRequest.payload.parameters, ...parameters },
      },
    });
    const withContext = (context: unknown) => ({
      ...baseRequest,
      payload: { ...baseRequest.payload, input: { context } },
    });
    const accepts = (request: unknown) =>
      AlibabaInferenceRunTaskRequestSchema.safeParse(request).success;

    expect(accepts(baseRequest)).toBe(true);
    expect(
      accepts(
        withParameters({
          disfluency_removal_enabled: true,
          intermediate_result_enabled: true,
          keep_dialect: false,
          vad_model: "near_meeting_16k",
          max_sentence_silence: 800,
          speech_noise_threshold: -0.2,
          vocabulary_id: "vocab-123",
          vocabulary: { "quarterly report": 5, Kellera: 50 },
          language_hints: ["en", "zh"],
          heartbeat: true,
        })
      )
    ).toBe(true);

    // Only 16 kHz is served; Fun-ASR's other rates stay valid for fun-asr ids.
    expect(accepts(withParameters({ sample_rate: 8000 }))).toBe(false);
    expect(
      accepts({
        ...withParameters({ sample_rate: 8000 }),
        payload: {
          ...withParameters({ sample_rate: 8000 }).payload,
          model: "fun-asr-flash-8k-realtime",
        },
      })
    ).toBe(true);
    expect(accepts(withParameters({ vad_model: "far_field" }))).toBe(false);
    expect(accepts(withParameters({ vocabulary: { report: 7 } }))).toBe(false);
    expect(accepts(withParameters({ language_hints: ["xx"] }))).toBe(false);
    expect(accepts(withParameters({ max_sentence_silence: 100 }))).toBe(false);

    const userTurn = {
      role: "user",
      content: [
        {
          type: "input_text",
          text: "We were discussing the quarterly report.",
        },
      ],
    };
    const assistantTurn = {
      role: "assistant",
      content: [
        {
          type: "text",
          text: "Please send the quarterly report to the project lead.",
        },
      ],
    };
    expect(accepts(withContext([userTurn, assistantTurn]))).toBe(true);
    expect(
      accepts(
        withContext([{ role: "user", content: [{ type: "text", text: "x" }] }])
      )
    ).toBe(false);

    expect(
      AlibabaInferenceContinueTaskRequestSchema.safeParse({
        header: {
          action: "continue-task",
          task_id: "0123456789abcdef0123456789abcdef",
          streaming: "duplex",
        },
        payload: { input: { context: [userTurn, assistantTurn] } },
      }).success
    ).toBe(true);
  });
});
