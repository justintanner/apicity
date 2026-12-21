import { createServer, type Server, type ServerResponse } from "node:http";
import net, { type AddressInfo } from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";

import { redactPersistedHarSecrets } from "../harness";
import {
  flow2ApiForwardTarget,
  scrubFlow2ApiGeneration,
  startFlow2ApiForwarder,
  type Flow2ApiForwarder,
} from "../flow2api-helpers";

const cleanups: Array<() => Promise<void>> = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

function closeServer(server: net.Server): Promise<void> {
  return new Promise((resolve) => server.close(() => resolve()));
}

function listen(server: net.Server, host: string, port = 0): Promise<number> {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen({ host, port, exclusive: true }, () =>
      resolve((server.address() as AddressInfo).port)
    );
  });
}

async function freePort(): Promise<number> {
  const probe = net.createServer();
  const port = await listen(probe, "127.0.0.1");
  await closeServer(probe);
  return port;
}

async function ipv6Loopback(): Promise<boolean> {
  const probe = net.createServer();
  try {
    await listen(probe, "::1");
    await closeServer(probe);
    return true;
  } catch {
    return false;
  }
}

// The upstream: echoes the Host header and path, and holds /stream open
// until `release` is called.
async function startUpstream() {
  const held: ServerResponse[] = [];
  const server: Server = createServer((req, res) => {
    if (req.url === "/stream") {
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      res.write("data: first\n\n");
      held.push(res);
      return;
    }
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ host: req.headers.host, path: req.url }));
  });
  const port = await listen(server, "127.0.0.1");
  cleanups.push(async () => {
    server.closeAllConnections();
    await closeServer(server);
  });
  return {
    port,
    release: () => {
      for (const res of held.splice(0)) res.end("data: done\n\n");
    },
  };
}

async function forward(targetPort: number, localPort: number) {
  const forwarder: Flow2ApiForwarder = await startFlow2ApiForwarder(
    { host: "127.0.0.1", port: targetPort },
    localPort
  );
  cleanups.push(() => forwarder.close());
  return forwarder;
}

describe("flow2ApiForwardTarget", () => {
  it("forwards nothing when the base URL is unset or already local", () => {
    expect(flow2ApiForwardTarget(undefined)).toBeUndefined();
    expect(flow2ApiForwardTarget("")).toBeUndefined();
    expect(flow2ApiForwardTarget("http://localhost:8000")).toBeUndefined();
    expect(flow2ApiForwardTarget("http://127.0.0.1:8000/")).toBeUndefined();
    expect(flow2ApiForwardTarget("http://[::1]:8000")).toBeUndefined();
  });

  it("names the host and port of any other server", () => {
    expect(flow2ApiForwardTarget("http://flow2api.internal:8000")).toEqual({
      host: "flow2api.internal",
      port: 8000,
    });
    expect(flow2ApiForwardTarget("http://10.0.0.5")).toEqual({
      host: "10.0.0.5",
      port: 80,
    });
    expect(flow2ApiForwardTarget("http://localhost:9000")).toEqual({
      host: "localhost",
      port: 9000,
    });
    expect(flow2ApiForwardTarget("http://[::1]:9000")).toEqual({
      host: "::1",
      port: 9000,
    });
  });

  it("refuses an https origin, which a byte pipe cannot serve", () => {
    expect(() => flow2ApiForwardTarget("https://flow2api.example")).toThrow(
      /http:\/\/ origin/
    );
  });
});

describe("startFlow2ApiForwarder", () => {
  it("pipes localhost to the target and keeps the Host header", async () => {
    const upstream = await startUpstream();
    const port = await freePort();
    await forward(upstream.port, port);

    const response = await fetch(`http://localhost:${port}/v1/models`);
    expect(await response.json()).toEqual({
      host: `localhost:${port}`,
      path: "/v1/models",
    });
  });

  it("answers on both loopback addresses", async () => {
    const upstream = await startUpstream();
    const port = await freePort();
    await forward(upstream.port, port);

    const hosts = ["127.0.0.1", ...((await ipv6Loopback()) ? ["[::1]"] : [])];
    for (const host of hosts) {
      const response = await fetch(`http://${host}:${port}/health`);
      expect(await response.json()).toMatchObject({ path: "/health" });
    }
  });

  it("passes an event stream through unbuffered", async () => {
    const upstream = await startUpstream();
    const port = await freePort();
    await forward(upstream.port, port);

    const response = await fetch(`http://localhost:${port}/stream`);
    const reader = response.body!.getReader();
    const first = await reader.read();
    expect(new TextDecoder().decode(first.value)).toBe("data: first\n\n");
    upstream.release();
    let rest = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      rest += new TextDecoder().decode(value);
    }
    expect(rest).toBe("data: done\n\n");
  });

  it("names the port when it is taken", async () => {
    const occupier = net.createServer();
    const port = await listen(occupier, "127.0.0.1");
    cleanups.push(() => closeServer(occupier));

    await expect(
      startFlow2ApiForwarder({ host: "127.0.0.1", port: 1 }, port)
    ).rejects.toThrow(`port ${port} on 127.0.0.1 is taken`);
  });

  it("frees the port on close, open connections included", async () => {
    const upstream = await startUpstream();
    const port = await freePort();
    const forwarder = await startFlow2ApiForwarder(
      { host: "127.0.0.1", port: upstream.port },
      port
    );
    const open = net.connect({ host: "127.0.0.1", port });
    await new Promise((resolve) => open.once("connect", resolve));

    await forwarder.close();

    const reuse = net.createServer();
    await expect(listen(reuse, "127.0.0.1", port)).resolves.toBe(port);
    await closeServer(reuse);
    open.destroy();
  });
});

describe("scrubFlow2ApiGeneration", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  const MEDIA = "3f2b6c1e-9a4d-4e8b-b1c2-7d5e9f0a1b2c";
  const PROJECT = "A1B2C3D4-0000-4111-8222-333344445555";

  function scrub(text: string): string | undefined {
    const recording = { response: { content: { text } } };
    scrubFlow2ApiGeneration(recording);
    return recording.response.content.text;
  }

  it("replaces Flow ids, keeping one synthetic id per real id", () => {
    vi.stubEnv("FLOW2API_BASE_URL", "");
    expect(scrub(`${MEDIA} ${PROJECT} ${MEDIA.toUpperCase()}`)).toBe(
      "00000000-0000-4000-8000-000000000001 " +
        "00000000-0000-4000-8000-000000000002 " +
        "00000000-0000-4000-8000-000000000001"
    );
  });

  it("rewrites the recording server's origin and host to localhost", () => {
    vi.stubEnv("FLOW2API_BASE_URL", "http://flow2api.internal:8000");
    expect(
      scrub(
        '{"fileUri":"http://flow2api.internal:8000/tmp/a.mp4",' +
          '"message":"flow2api.internal refused"}'
      )
    ).toBe(
      '{"fileUri":"http://localhost:8000/tmp/a.mp4",' +
        '"message":"localhost refused"}'
    );
  });

  it("blanks emails and GoogleAccessId", () => {
    vi.stubEnv("FLOW2API_BASE_URL", "");
    expect(
      scrub(
        "https://storage.googleapis.com/b/o?GoogleAccessId=svc@p.iam.gserviceaccount.com&Expires=1 owner@example.org"
      )
    ).toBe(
      "https://storage.googleapis.com/b/o?GoogleAccessId=***&Expires=1 account@example.com"
    );
  });

  it("drops a Flow link's Signature before the harness pass, keeping the markdown's closing parenthesis", () => {
    vi.stubEnv("FLOW2API_BASE_URL", "");
    const link =
      "https://flow-content.google/image/" +
      MEDIA +
      "?Expires=1797890747&KeyName=labs-flow-prod-cdn-key";
    const reply = (url: string) =>
      JSON.stringify({
        choices: [{ message: { content: `![Generated Image](${url})` } }],
      });
    const recording = {
      response: {
        content: {
          text: reply(`${link}&Signature=AbC-_0123456789xyz=`),
        },
      },
    };
    scrubFlow2ApiGeneration(recording);
    redactPersistedHarSecrets(recording);
    expect(recording.response.content.text).toBe(
      reply(link.replace(MEDIA, "00000000-0000-4000-8000-000000000001"))
    );
  });

  it("leaves base64 media alone", () => {
    vi.stubEnv("FLOW2API_BASE_URL", "");
    const data = '{"data":"/9j/4AAQSkZJRgABAQEBLAEsAAD+abc=="}';
    expect(scrub(data)).toBe(data);
  });
});
