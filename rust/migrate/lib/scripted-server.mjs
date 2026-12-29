// A WebSocket server that does what a scenario says, and notes what it saw.
import http from "node:http";

import { WebSocketServer } from "ws";

/**
 * What every client sends that opens a socket, and says nothing of ours; then
 * what Node's own `WebSocket` adds.
 */
const OF_THE_PROTOCOL = new Set([
  "host",
  "connection",
  "upgrade",
  "sec-websocket-version",
  "sec-websocket-key",
  "sec-websocket-extensions",
  "accept",
  "accept-encoding",
  "accept-language",
  "cache-control",
  "pragma",
  "sec-fetch-mode",
  "user-agent",
]);

function ownHeaders(headers) {
  const own = Object.entries(headers).filter(
    ([name]) => !OF_THE_PROTOCOL.has(name)
  );
  return Object.fromEntries(own);
}

/** A random id, which is another one every time. */
const RANDOM_ID =
  /[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}/g;

function frameOf(data, isBinary) {
  if (isBinary) return { base64: Buffer.from(data).toString("base64") };
  return { text: data.toString().replaceAll(RANDOM_ID, "<random id>") };
}

/**
 * How long the client gets to read what the server says before it resets the
 * connection. macOS throws away what nobody has read by then, and Node on
 * Linux takes a reset that comes along with it for the end.
 */
const TIME_TO_READ_MS = 200;

const bytesOf = ({ text, base64 }) =>
  text ?? Buffer.from(base64 ?? "", "base64");

/** What a server can do once the socket is open. */
const DEEDS = {
  send: (socket, step) => socket.send(bytesOf(step)),
  raw: (socket, step) => socket._socket.write(bytesOf(step)),
  close: (socket, { code, reason }) => socket.close(code, reason),
  // The end of the bytes, without a goodbye.
  drop: (socket) => socket._socket.end(),
  reset: (socket) => socket._socket.resetAndDestroy(),
};

export class ScriptedServer {
  /**
   * `answer` is what it says to the handshake: `{accept}` opens the socket,
   * with more headers and with the first protocol on offer, unless that is to
   * be `mute`; `{says, then}` is raw HTTP. Neither is silence.
   */
  constructor(answer) {
    this.answer = answer;
    this.frames = [];
    this.server = http.createServer();
    this.server.on("upgrade", (...asked) => this.meet(...asked));
    this.sockets = new Set();
    this.server.on("connection", (socket) => this.sockets.add(socket));
  }

  /** Listen on a free port, and answer it. */
  async listen() {
    await new Promise((resolve) => {
      this.server.listen(0, "127.0.0.1", resolve);
    });
    return this.server.address().port;
  }

  meet(request, socket, head) {
    this.path = request.url;
    this.headers = ownHeaders(request.headers);
    socket.on("error", () => {});
    const { accept, says, then } = this.answer;
    if (accept !== undefined) this.accept(accept, request, socket, head);
    else if (says !== undefined) socket.write(says);
    if (then === "end") socket.end();
    if (then === "reset") this.reset(socket, says ? TIME_TO_READ_MS : 0);
  }

  reset(socket, afterMs) {
    const timer = setTimeout(() => socket.resetAndDestroy(), afterMs);
    socket.on("close", () => clearTimeout(timer));
  }

  accept(added, request, socket, head) {
    const sockets = new WebSocketServer({
      noServer: true,
      perMessageDeflate: false,
      handleProtocols: (offered) =>
        this.answer.mute ? false : [...offered][0],
    });
    sockets.on("headers", (headers) => {
      for (const [name, value] of added) headers.push(`${name}: ${value}`);
    });
    sockets.handleUpgrade(request, socket, head, (open) => {
      this.socket = open;
      open.on("error", () => {});
      open.on("message", (data, isBinary) =>
        this.frames.push(frameOf(data, isBinary))
      );
      open.on("pong", (data) => this.frames.push({ pong: data.toString() }));
      open.on("close", (code, reason) => {
        this.left = { code, reason: reason.toString() };
      });
    });
  }

  /** Take one step of the scenario: `{server: <deed>, …}`. */
  act(step) {
    DEEDS[step.server](this.socket, step);
  }

  /** What it saw, as the vectors have it. */
  seen() {
    const { path, headers, frames, left } = this;
    return { path, headers, frames, left };
  }

  async stop() {
    for (const socket of this.sockets) socket.destroy();
    await new Promise((resolve) => {
      this.server.close(resolve);
    });
  }
}
