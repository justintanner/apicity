// Flow2API is self-hosted, so recordings must not name the server they were
// made against. Tests call the factory's default origin, localhost:8000, in
// every mode; outside replay this forwarder pipes that port to the server
// FLOW2API_BASE_URL names. It works on TCP bytes, not HTTP: the request keeps
// `Host: localhost:8000`, an event stream passes unbuffered, and a long
// synchronous generation meets no second timeout here.
import net from "node:net";
import {
  recordingExists,
  type PersistedHarRecording,
  type PollyContext,
} from "./harness";

/** The origin every Flow2API test calls: the factory's default baseURL. */
export const FLOW2API_LOCAL_ORIGIN = "http://localhost:8000";
export const FLOW2API_LOCAL_PORT = 8000;

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

export interface Flow2ApiForwardTarget {
  host: string;
  port: number;
}

/**
 * Where the forwarder should send bytes, or undefined when nothing needs
 * forwarding: FLOW2API_BASE_URL is unset (a server already listens on the
 * upstream default) or already names a loopback server on the local port.
 */
export function flow2ApiForwardTarget(
  baseURL: string | undefined,
  localPort = FLOW2API_LOCAL_PORT
): Flow2ApiForwardTarget | undefined {
  if (!baseURL) return undefined;
  const url = new URL(baseURL);
  if (url.protocol !== "http:") {
    throw new Error(
      `FLOW2API_BASE_URL must be an http:// origin for the recording ` +
        `forwarder; got ${url.protocol}//`
    );
  }
  const port = url.port === "" ? 80 : Number(url.port);
  if (LOOPBACK_HOSTS.has(url.hostname) && port === localPort) return undefined;
  const host = url.hostname.replace(/^\[(.*)\]$/, "$1");
  return { host, port };
}

export interface Flow2ApiForwarder {
  close(): Promise<void>;
}

function listen(server: net.Server, host: string, port: number) {
  return new Promise<void>((resolve, reject) => {
    const onError = (error: Error) => {
      server.off("listening", onListening);
      reject(error);
    };
    const onListening = () => {
      server.off("error", onError);
      resolve();
    };
    server.once("error", onError);
    server.once("listening", onListening);
    server.listen({ host, port, exclusive: true });
  });
}

/**
 * Listens on both loopback addresses, since Node 22 may resolve `localhost`
 * to either, and pipes every connection to `target`. Rejects with a message
 * that names the port when it is taken.
 */
export async function startFlow2ApiForwarder(
  target: Flow2ApiForwardTarget,
  localPort = FLOW2API_LOCAL_PORT
): Promise<Flow2ApiForwarder> {
  const sockets = new Set<net.Socket>();
  const servers: net.Server[] = [];
  const pipe = (client: net.Socket) => {
    const upstream = net.connect({ host: target.host, port: target.port });
    for (const socket of [client, upstream]) {
      sockets.add(socket);
      socket.on("close", () => sockets.delete(socket));
    }
    client.on("error", () => upstream.destroy());
    upstream.on("error", () => client.destroy());
    client.pipe(upstream);
    upstream.pipe(client);
  };
  const close = async () => {
    for (const socket of sockets) socket.destroy();
    await Promise.all(
      servers.map(
        (server) =>
          new Promise<void>((resolve) => server.close(() => resolve()))
      )
    );
  };

  for (const host of ["127.0.0.1", "::1"]) {
    const server = net.createServer(pipe);
    try {
      await listen(server, host, localPort);
      servers.push(server);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      // A host without IPv6 loopback still answers on 127.0.0.1.
      if (
        host === "::1" &&
        (code === "EADDRNOTAVAIL" || code === "EAFNOSUPPORT")
      )
        continue;
      await close();
      if (code === "EADDRINUSE") {
        throw new Error(
          `Flow2API recording forwarder: port ${localPort} on ${host} is ` +
            `taken. Stop what listens there, or unset FLOW2API_BASE_URL to ` +
            `record against it directly.`
        );
      }
      throw error;
    }
  }
  return { close };
}

/**
 * Starts the forwarder when this test will reach the network (recording, or
 * record-missing without a finished cassette) and FLOW2API_BASE_URL names
 * another server. Returns undefined otherwise; close the result after
 * teardownPolly.
 */
export async function openFlow2ApiForwarder(
  ctx: PollyContext,
  recordingName: string = ctx.polly.recordingName
): Promise<Flow2ApiForwarder | undefined> {
  const live =
    ctx.mode === "record" ||
    ctx.mode === "passthrough" ||
    (ctx.mode === "record-missing" && !recordingExists(recordingName));
  if (!live) return undefined;
  const target = flow2ApiForwardTarget(process.env.FLOW2API_BASE_URL);
  return target ? startFlow2ApiForwarder(target) : undefined;
}

const UUID_RE =
  /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;

/**
 * Persist scrubber for generation recordings. A reply names the account's
 * Flow media, project and workflow ids (UUIDs) and may link to the server by
 * the origin it was recorded against; the repo is public, so every UUID
 * becomes a synthetic one (the same id maps to the same synthetic id), the
 * recording server's origin becomes localhost:8000, and an email or a
 * GoogleAccessId becomes a placeholder. A Flow media link is a Cloud CDN
 * signed URL (?Expires=…&KeyName=…&Signature=…, Signature last); its
 * Signature is dropped here, because the harness's own signed-URL pass, which
 * runs afterwards, reads a URL up to the next quote or space, and in a chat
 * reply's markdown ("![Generated Image](<link>)") it would drop the closing
 * parenthesis along with the parameter.
 */
export function scrubFlow2ApiGeneration(
  recording: PersistedHarRecording
): void {
  const content = recording.response?.content;
  if (!content?.text) return;
  const synthetic = new Map<string, string>();
  let text = content.text.replace(UUID_RE, (id) => {
    const key = id.toLowerCase();
    let replacement = synthetic.get(key);
    if (!replacement) {
      const n = String(synthetic.size + 1).padStart(12, "0");
      replacement = `00000000-0000-4000-8000-${n}`;
      synthetic.set(key, replacement);
    }
    return replacement;
  });
  const recordedAgainst = process.env.FLOW2API_BASE_URL;
  if (recordedAgainst) {
    const { origin, hostname } = new URL(recordedAgainst);
    if (origin !== FLOW2API_LOCAL_ORIGIN) {
      text = text.split(origin).join(FLOW2API_LOCAL_ORIGIN);
      if (!LOOPBACK_HOSTS.has(hostname)) {
        text = text.split(hostname).join("localhost");
      }
    }
  }
  content.text = text
    .replace(/&Signature=[^&)"\\\s]*/g, "")
    .replace(/GoogleAccessId=[^&"\\\s]+/g, "GoogleAccessId=***")
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "account@example.com");
}
