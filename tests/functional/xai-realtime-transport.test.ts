import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import { createServer, type IncomingHttpHeaders } from "node:http";
import { once } from "node:events";
import { WebSocketServer, WebSocket as WsWebSocket } from "ws";
import type {
  XaiRealtimeAudioConfig,
  XaiRealtimeConversationItem,
  XaiRealtimeConversationItemCreate,
  XaiRealtimeForceMessageItem,
} from "@apicity/xai";
import { createXai } from "../../packages/provider/xai/src/index";
import { connectXaiRealtime } from "../../packages/provider/xai/src/realtime";
import type {
  XaiRealtimeClientEvent,
  XaiRealtimeConnection,
  XaiRealtimeServerEvent,
} from "../../packages/provider/xai/src/realtime";

describe("xAI Realtime WebSocket transport", () => {
  const connections: XaiRealtimeConnection[] = [];
  const servers: WebSocketServer[] = [];

  afterEach(async () => {
    for (const connection of connections.splice(0)) connection.close();
    for (const server of servers.splice(0)) {
      for (const socket of server.clients) socket.terminate();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  async function server() {
    const socket = new WebSocketServer({ port: 0, host: "127.0.0.1" });
    servers.push(socket);
    await once(socket, "listening");
    const address = socket.address();
    if (!address || typeof address === "string")
      throw new Error("Expected TCP address");
    return { socket, baseURL: `ws://127.0.0.1:${address.port}/v1/realtime` };
  }

  it("authenticates a voice session and exchanges JSON events over a real socket", async () => {
    const { socket, baseURL } = await server();
    let authorization = "";
    let path = "";
    const received = new Promise<unknown>((resolve) =>
      socket.once("connection", (peer, request) => {
        authorization = request.headers.authorization ?? "";
        path = request.url ?? "";
        peer.on("message", (data) => {
          resolve(JSON.parse(data.toString()));
          peer.send(
            JSON.stringify({
              type: "session.updated",
              session: { id: "fixture" },
            })
          );
        });
      })
    );
    const events: XaiRealtimeServerEvent[] = [];
    const connection = await connectXaiRealtime({
      apiKey: "sk-fixture",
      baseURL,
      model: "grok-voice-think-fast-2.0",
      onEvent: (event) => events.push(event),
    });
    connections.push(connection);
    connection.send({ type: "response.create" });
    expect(await received).toEqual({ type: "response.create" });
    await expect
      .poll(() => events)
      .toEqual([{ type: "session.updated", session: { id: "fixture" } }]);
    expect(authorization).toBe("Bearer sk-fixture");
    expect(path).toBe("/v1/realtime?model=grok-voice-think-fast-2.0");
    connection.close();
    connection.close();
    await connection.closed;
    expect(() => connection.send({ type: "response.create" })).toThrow(
      "closed"
    );
  });

  it("types force_message items and audio.output.speed for both entry points", () => {
    expectTypeOf<
      NonNullable<XaiRealtimeAudioConfig["output"]>["speed"]
    >().toEqualTypeOf<number | undefined>();
    expectTypeOf<XaiRealtimeForceMessageItem>().toEqualTypeOf<{
      type: "force_message";
      role: "assistant";
      content: { type: "output_text"; text: string }[];
      interruptible?: boolean;
    }>();
    expectTypeOf<
      XaiRealtimeConversationItemCreate["item"]
    >().toEqualTypeOf<XaiRealtimeConversationItem>();
    expectTypeOf<
      Extract<
        XaiRealtimeClientEvent,
        { type: "conversation.item.create" }
      >["item"]
    >().toEqualTypeOf<XaiRealtimeConversationItem>();

    const rejected: XaiRealtimeClientEvent[] = [
      {
        type: "conversation.item.create",
        item: {
          type: "force_message",
          // @ts-expect-error force_message items are always assistant turns.
          role: "user",
          content: [{ type: "output_text", text: "Hello" }],
        },
      },
      {
        type: "conversation.item.create",
        item: {
          type: "force_message",
          role: "assistant",
          // @ts-expect-error force_message content parts are output_text.
          content: [{ type: "input_text", text: "Hello" }],
        },
      },
      {
        type: "session.update",
        // @ts-expect-error audio.output.speed is a numeric multiplier.
        session: { audio: { output: { speed: "fast" } } },
      },
    ];
    expect(rejected).toHaveLength(3);
  });

  it("closes malformed events and reports a redacted transport error", async () => {
    const { socket, baseURL } = await server();
    socket.once("connection", (peer) => peer.send("private invalid data"));
    const errors: string[] = [];
    const connection = await connectXaiRealtime({
      apiKey: "sk-fixture",
      baseURL,
      model: "grok-voice-think-fast-2.0",
      onEvent: () => {
        throw new Error("Invalid events must not be delivered");
      },
      onError: (error) => errors.push(error.message),
    });
    connections.push(connection);
    await connection.closed;
    expect(errors).toEqual(["Invalid Realtime event"]);
  });

  it("aborts both an established connection and an unopened one", async () => {
    const { baseURL } = await server();
    const controller = new AbortController();
    const connection = await connectXaiRealtime({
      apiKey: "sk-fixture",
      baseURL,
      model: "grok-voice-think-fast-2.0",
      signal: controller.signal,
      onEvent: () => undefined,
    });
    connections.push(connection);
    controller.abort();
    await connection.closed;
    await expect(
      connectXaiRealtime({
        apiKey: "sk-fixture",
        baseURL,
        model: "grok-voice-think-fast-2.0",
        signal: controller.signal,
        onEvent: () => undefined,
      })
    ).rejects.toThrow("cancelled");
  });

  it("preserves a rejected handshake status and body without copying details into its message", async () => {
    const http = createServer();
    http.on("upgrade", (_request, socket) => {
      const body = JSON.stringify({
        error: {
          code: "rate_limit_exceeded",
          message: "private provider details",
        },
      });
      socket.end(
        `HTTP/1.1 429 Too Many Requests\r\nContent-Type: application/json\r\nContent-Length: ${Buffer.byteLength(body)}\r\nConnection: close\r\n\r\n${body}`
      );
    });
    http.listen(0, "127.0.0.1");
    await once(http, "listening");
    const address = http.address();
    if (!address || typeof address === "string")
      throw new Error("Expected TCP address");
    try {
      await expect(
        connectXaiRealtime({
          apiKey: "sk-fixture",
          baseURL: `ws://127.0.0.1:${address.port}`,
          model: "grok-voice-think-fast-2.0",
          onEvent: () => undefined,
        })
      ).rejects.toMatchObject({
        status: 429,
        message: "Realtime handshake failed",
        body: { error: { code: "rate_limit_exceeded" } },
      });
    } finally {
      http.closeAllConnections();
      await new Promise<void>((resolve) => http.close(() => resolve()));
    }
  });
});

const NodeWebSocket = globalThis.WebSocket;

// Reads headers from the third argument only.
class ReactNativeWebSocket extends WsWebSocket {
  constructor(
    url: string,
    protocols?: unknown,
    options?: { headers: Record<string, string> }
  ) {
    super(
      url,
      Array.isArray(protocols) ? (protocols as string[]) : [],
      options
    );
  }
}

// Takes subprotocols only, and refuses anything else as a wrong subprotocol.
class BrowserWebSocket extends NodeWebSocket {
  constructor(url: string, protocols?: unknown) {
    super(
      url,
      Array.isArray(protocols) ? (protocols as string[]) : String(protocols)
    );
  }
}

describe("xai.ws.v1.realtime with a model", () => {
  const servers: WebSocketServer[] = [];

  afterEach(async () => {
    vi.unstubAllGlobals();
    for (const server of servers.splice(0)) {
      for (const socket of server.clients) socket.terminate();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  interface Handshake {
    url: string | undefined;
    headers: IncomingHttpHeaders;
  }

  async function handshakeOf(apiKey: string): Promise<Handshake> {
    const server = new WebSocketServer({ port: 0, host: "127.0.0.1" });
    servers.push(server);
    await once(server, "listening");
    const { port } = server.address() as { port: number };
    const connected = once(server, "connection");
    const connection = createXai({
      apiKey,
      baseURL: `http://127.0.0.1:${port}/v1`,
    }).ws.v1.realtime({ model: "grok-voice-latest" });
    const [socket, request] = (await connected) as [
      WsWebSocket,
      { url?: string; headers: IncomingHttpHeaders },
    ];
    socket.send(JSON.stringify({ type: "session.created" }));
    const { value } = await connection[Symbol.asyncIterator]().next();
    expect(value).toEqual({ type: "session.created" });
    connection.close();
    return { url: request.url, headers: request.headers };
  }

  it.each([
    ["the built-in WebSocket", NodeWebSocket],
    ["the ws package", WsWebSocket],
    ["React Native's WebSocket", ReactNativeWebSocket],
  ])("signs in with the Authorization header on %s", async (_name, Socket) => {
    vi.stubGlobal("WebSocket", Socket);

    const { url, headers } = await handshakeOf("made-up-key");

    expect(url).toBe("/v1/realtime?model=grok-voice-latest");
    expect(headers.authorization).toBe("Bearer made-up-key");
    expect(headers["sec-websocket-protocol"]).toBeUndefined();
  });

  it("signs in with xAI's subprotocol where headers cannot be set", async () => {
    vi.stubGlobal("WebSocket", BrowserWebSocket);

    const { url, headers } = await handshakeOf("made-up-secret");

    expect(url).toBe("/v1/realtime?model=grok-voice-latest");
    expect(headers["sec-websocket-protocol"]).toBe(
      "xai-client-secret.made-up-secret"
    );
  });

  it("does not quote a token that has a line break inside", () => {
    const { realtime } = createXai({ apiKey: "made-up\nkey" }).ws.v1;

    expect(() => realtime({ model: "grok-voice-latest" })).toThrow(
      /^The Authorization header was not sent/
    );
  });
});
