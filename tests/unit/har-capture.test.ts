import { afterEach, describe, expect, it, vi } from "vitest";
import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import v8 from "node:v8";
import { runInNewContext } from "node:vm";
import { createHarCapture, type Har, type HarCapture } from "@apicity/har";
import { createDropbox } from "@apicity/dropbox";
import { createXOAuth } from "@apicity/x";
import { runHarCommand } from "../../packages/cli/src/har";

const dirs: string[] = [];
const captures: HarCapture[] = [];
const meta = {
  provider: "kie",
  endpoint: "api.v1.jobs.recordInfo",
  input: { prompt: "hello" },
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
async function setup(
  options: Partial<Parameters<typeof createHarCapture>[0]> = {}
) {
  const dir = await mkdtemp(join(tmpdir(), "apicity-capture-"));
  dirs.push(dir);
  let id = 0;
  const capture = createHarCapture({
    dir,
    mode: "all",
    clock: () => Date.UTC(2026, 9, 24),
    idFactory: () => `call-${++id}`,
    ...options,
  });
  captures.push(capture);
  return { dir, capture };
}
async function read(dir: string) {
  const lines = (await readFile(join(dir, "index.jsonl"), "utf8"))
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
  const hars: Har[] = await Promise.all(
    lines.map(async (line) =>
      JSON.parse(await readFile(join(dir, line.file), "utf8"))
    )
  );
  return { lines, hars };
}
afterEach(async () => {
  await Promise.all(captures.splice(0).map((capture) => capture.close()));
  vi.unstubAllGlobals();
  await Promise.all(
    dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true }))
  );
});

describe("HAR capture runtime", () => {
  it("writes one scrubbed file per call, collapses repeated polls and preserves the result", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json({ state: "pending" }))
    );
    const { dir, capture } = await setup({
      context: { attemptId: "attempt-1", signature: "context-secret" },
    });
    const result = await capture.call(meta, async () => {
      for (let i = 0; i < 3; i++) {
        const response = await capture.fetch(
          "https://api.kie.ai/task?X-Amz-Signature=fake-presign",
          {
            headers: {
              Authorization: "Bearer fake-token",
              Cookie: "secret=cookie",
            },
          }
        );
        expect(await response.json()).toEqual({ state: "pending" });
      }
      return 42;
    });
    expect(result).toBe(42);
    await capture.flush();
    const { lines, hars } = await read(dir);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      callId: "call-1",
      provider: "kie",
      outcome: "ok",
      status: 200,
      context: { attemptId: "attempt-1", signature: "***" },
      file: "kie/api.v1.jobs.recordInfo/2026-10-24T00-00-00.000Z-call-1.har",
    });
    expect(hars[0].log.entries).toHaveLength(1);
    expect(hars[0].log.entries[0]._apicity?.pollRepeat).toBe(2);
    const bytes = JSON.stringify(hars);
    expect(bytes).not.toContain("fake-token");
    expect(JSON.stringify(lines)).not.toContain("context-secret");
    expect(bytes).not.toContain("context-secret");
    expect(bytes).not.toContain("fake-presign");
    expect(bytes).not.toContain("secret=cookie");
    expect(hars[0].log._apicity).toMatchObject({
      input: meta.input,
      outcome: "ok",
      durationMs: 0,
    });
  });
  it("does not retry or disable capture for a rejected filtered request", async () => {
    const error = new Error("app failure");
    const base = vi.fn(async () => {
      throw error;
    });
    vi.stubGlobal("fetch", base);
    const onError = vi.fn();
    const { capture } = await setup({ providers: ["kie"], onError });
    capture.install();
    await expect(
      capture.call(meta, () => fetch("https://app.example/"))
    ).rejects.toBe(error);
    await capture.flush();
    expect(base).toHaveBeenCalledTimes(1);
    expect(onError).not.toHaveBeenCalled();
  });
  it.each(["text/plain", "application/octet-stream"])(
    "replaces capped %s bodies with placeholders",
    async (contentType) => {
      vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
        expect(await (input as Request).text()).toBe("request body");
        return new Response("response body", {
          headers: { "content-type": contentType },
        });
      });
      const { dir, capture } = await setup({ maxBodyBytes: 2 });
      const response = await capture.fetch("https://api.kie.ai/body", {
        method: "POST",
        body: "request body",
        headers: { "content-type": contentType },
      });
      expect(await response.text()).toBe("response body");
      await capture.flush();
      const { hars } = await read(dir);
      expect(hars[0].log._apicity?.endpoint).toBe("unscoped");
      expect(
        JSON.parse(hars[0].log.entries[0].response.content.text!)
      ).toMatchObject({ _apicity_placeholder: { bytes: 13, contentType } });
      expect(
        JSON.parse(hars[0].log.entries[0].request.postData!.text!)
      ).toMatchObject({ _apicity_placeholder: { bytes: 12 } });
    }
  );
  it("does not collapse different wire bodies that scrub to the same text", async () => {
    let id = 0;
    vi.stubGlobal("fetch", async () =>
      json({ checkpoint: { signature: `secret-${++id}` } })
    );
    const { dir, capture } = await setup();
    await capture.call(meta, async () => {
      await capture.fetch("https://fal.run/task");
      await capture.fetch("https://fal.run/task");
    });
    await capture.flush();
    const { hars } = await read(dir);
    expect(hars[0].log.entries).toHaveLength(2);
    expect(hars[0].log.entries[0].response.content.text).toBe(
      hars[0].log.entries[1].response.content.text
    );
    expect(JSON.stringify(hars)).not.toContain("secret-");
  });
  it("repeated installation does not duplicate exchanges and close restores fetch", async () => {
    const base = vi.fn(async () => json({ ok: true }));
    vi.stubGlobal("fetch", base);
    const { dir, capture } = await setup();
    capture.install();
    capture.install();
    await capture.call(meta, () => fetch("https://api.kie.ai/task"));
    await capture.close();
    expect(globalThis.fetch).toBe(base);
    const { hars } = await read(dir);
    expect(hars[0].log.entries).toHaveLength(1);
    expect(base).toHaveBeenCalledTimes(1);
    await capture.fetch("https://api.kie.ai/after-close");
    expect((await read(dir)).hars).toHaveLength(1);
  });
  it("merges each concurrent call's own context over the capture context", async () => {
    let release!: () => void;
    const bothActive = new Promise<void>((resolve) => {
      release = resolve;
    });
    let started = 0;
    vi.stubGlobal("fetch", async () => {
      // Hold every exchange until both call scopes are in flight.
      if (++started === 2) release();
      await bothActive;
      return json({ ok: true });
    });
    const context = { app: "videobook", attemptId: "default" };
    const { dir, capture } = await setup({ context });
    await Promise.all(
      ["book-1", "book-2"].map((book) =>
        capture.call(
          {
            ...meta,
            input: book,
            context: {
              book,
              attemptId: `${book}-attempt`,
              api_key: "per-call-secret",
            },
          },
          () =>
            capture.call(
              { ...meta, endpoint: "inner", context: { book: "nested" } },
              () => capture.fetch(`https://api.kie.ai/${book}`)
            )
        )
      )
    );
    await capture.call({ ...meta, input: "default" }, () =>
      capture.fetch("https://api.kie.ai/default")
    );
    await capture.flush();
    const { lines, hars } = await read(dir);
    const expected: Record<string, Record<string, unknown>> = {
      "book-1": {
        app: "videobook",
        attemptId: "book-1-attempt",
        book: "book-1",
        api_key: "***",
      },
      "book-2": {
        app: "videobook",
        attemptId: "book-2-attempt",
        book: "book-2",
        api_key: "***",
      },
      default: context,
    };
    expect(hars).toHaveLength(3);
    for (const [i, har] of hars.entries()) {
      const call = har.log._apicity!;
      const input = call.input as string;
      expect(har.log.entries.map((e) => e.request.url)).toEqual([
        `https://api.kie.ai/${input}`,
      ]);
      expect(call.context).toEqual(expected[input]);
      expect(lines[i].callId).toBe(call.callId);
      expect(lines[i].context).toEqual(expected[input]);
    }
    expect(hars.map((har) => har.log._apicity?.input).sort()).toEqual([
      "book-1",
      "book-2",
      "default",
    ]);
    expect(context).toEqual({ app: "videobook", attemptId: "default" });
    expect(JSON.stringify({ lines, hars })).not.toContain("per-call-secret");
  });
});

// One chunk per pull, each on a later tick as a socket's events are, then an error. A
// stream drops what nobody has read when it errors, so that tick is what a real
// connection gives a reader to keep up.
function dyingBody(
  chunks: Array<string | Uint8Array>,
  error: unknown = new Error("socket hang up")
) {
  const queue = chunks.map((chunk) =>
    typeof chunk === "string" ? new TextEncoder().encode(chunk) : chunk
  );
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      await new Promise((resolve) => setImmediate(resolve));
      const next = queue.shift();
      if (next) controller.enqueue(next);
      else controller.error(error);
    },
  });
}
const sha256 = (bytes: Uint8Array | string) =>
  createHash("sha256").update(bytes).digest("hex");

describe("a body that fails mid-read", () => {
  // The first call's body dies, and the second call is a normal one.
  async function firstDies(
    body: ReadableStream<Uint8Array>,
    contentType: string,
    options: Partial<Parameters<typeof createHarCapture>[0]> = {}
  ) {
    let calls = 0;
    vi.stubGlobal("fetch", async () =>
      ++calls === 1
        ? new Response(body, { headers: { "content-type": contentType } })
        : json({ ok: true })
    );
    const onError = vi.fn();
    const { dir, capture } = await setup({ onError, ...options });
    await capture.call(meta, async () => {
      const response = await capture.fetch("https://api.kie.ai/task");
      await response.text().catch(() => undefined);
    });
    await capture.call(meta, () =>
      capture.fetch("https://api.kie.ai/task").then((r) => r.text())
    );
    await capture.flush();
    const { lines, hars } = await read(dir);
    expect(onError).not.toHaveBeenCalled();
    expect(lines).toHaveLength(2);
    expect(hars[1]!.log.entries[0]!.response.content.text).toBe('{"ok":true}');
    return { line: lines[0], har: hars[0]!, entry: hars[0]!.log.entries[0]! };
  }

  it.each(["xmlX", "jsonX", "textX"])(
    "reads a cut form as a form, with %s for a boundary",
    async (boundary) => {
      const contentType = `multipart/form-data; boundary=${boundary}`;
      const arrived = `--${boundary}\r\nContent-Disposition: form-data; name="password"\r\n\r\nLIVE-SECRET\r\n--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="a.png"\r\nContent-Type: image/png\r\n\r\nRAWFILEBYTES`;
      const { entry } = await firstDies(dyingBody([arrived]), contentType);
      expect(entry.response.content.text).not.toMatch(
        /LIVE-SECRET|RAWFILEBYTES/
      );
      expect(JSON.parse(entry.response.content.text!)).toHaveProperty(
        "_apicity_placeholder"
      );
    }
  );

  it.each(["multipart/form-data; boundary=xmlX", "image/png; name=a.json"])(
    "does not take a type from a parameter, whole or cut: %s",
    async (contentType) => {
      vi.stubGlobal("fetch", async () => json({ ok: true }));
      const { dir, capture } = await setup();
      await capture.call(meta, () =>
        capture.fetch("https://api.kie.ai/task", {
          method: "POST",
          headers: { "content-type": contentType },
          body: "LIVE-SECRET not a form",
        })
      );
      await capture.flush();
      const { hars } = await read(dir);
      const text = hars[0]!.log.entries[0]!.request.postData!.text!;
      expect(text).not.toContain("LIVE-SECRET");
      expect(JSON.parse(text)).toHaveProperty("_apicity_placeholder");
    }
  );

  // Each of these rules reads a whole document, so a cut one would pass them all.
  it.each([
    ["a credential", '"api_key":"LIVE-SECRET-cut-in-tw'],
    ["a credential after a backslash", '"api_key":"LIVE-SECRET\\'],
    ["a guest token", '"guestToken":"LIVE-SECRET-cut-in-tw'],
    ["an account key id", '"create_api_key_id":"LIVE-SECRET-cut-in-tw'],
    [
      "a checkpoint signature",
      '"checkpoint":{"url":"https://v3.fal.media/x.safetensors","signature":"LIVE-SECRET-cut-in-tw',
    ],
    ["a Fireworks key", '"apiKeys":[{"key":"LIVE-SECRET-cut-in-tw'],
    ["a whole field before the cut", '"guestToken":"LIVE-SECRET","a":"b'],
  ])("does not store %s from the frame or body it cut", async (_, field) => {
    for (const [type, arrived] of [
      ["text/event-stream", `data: {"a":1}\n\ndata: {${field}`],
      ["application/json", `{${field}`],
      ["text/plain", `{${field}`],
      ["text/plain", `data: {"a":1}\n\ndata: {${field}`],
      ["text/plain", `event: x\ndata: {${field}`],
      ["text/plain", `)]}'\n{${field}`],
      ["text/plain", `{"a":1}\n{${field}`],
      ["text/html", `<pre>{${field}`],
      ["application/xml", `<a>{${field}`],
    ] as const) {
      const { entry } = await firstDies(dyingBody([arrived]), type);
      expect(entry.response.content.text).not.toContain("LIVE-SECRET");
    }
  });

  it("passes the caller's abort to a body once its Request copies could be collected", async () => {
    const server = createServer((_, res) => {
      res.writeHead(200, { "content-type": "application/json" });
      res.write('{"partial":'); // and never finishes
    });
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve)
    );
    v8.setFlagsFromString("--expose-gc");
    const gc = runInNewContext("gc") as () => void;
    v8.setFlagsFromString("--no-expose-gc");
    try {
      const { port } = server.address() as AddressInfo;
      const url = `http://127.0.0.1:${port}/`;
      for (const input of [url, new Request(url)]) {
        const controller = new AbortController();
        const { capture } = await setup();
        const response = await capture.call(meta, () =>
          input instanceof Request
            ? capture.fetch(new Request(input, { signal: controller.signal }))
            : capture.fetch(input, { signal: controller.signal })
        );
        for (let i = 0; i < 4; i += 1) {
          gc();
          await new Promise((resolve) => setImmediate(resolve));
        }
        const reading = response.text().then(
          () => "finished",
          (error: Error) => error.name
        );
        controller.abort();
        const outcome = await Promise.race([
          reading,
          new Promise((resolve) => setTimeout(() => resolve("pending"), 3000)),
        ]);
        expect(outcome).toBe("AbortError");
        await capture.flush();
      }
    } finally {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    }
  }, 30_000);

  it("leaves captures the CLI reads, whichever body died", async () => {
    let call = 0;
    const bodies: Array<[string, string]> = [
      [
        "text/event-stream",
        'data: {"type":"response.output_text.delta"}\n\nda',
      ],
      ["application/json", '{"model":"gpt-5","usage":{"input_tokens":1'],
      ["text/plain", "words"],
      ["image/png", "bytes"],
      ["multipart/form-data; boundary=X", "--X\r\ncut"],
      ["text/event-stream", ""],
    ];
    vi.stubGlobal("fetch", async () => {
      const [contentType, arrived] = bodies[call++]!;
      return new Response(dyingBody(arrived ? [arrived] : []), {
        headers: { "content-type": contentType },
      });
    });
    const { dir, capture } = await setup();
    for (let i = 0; i < bodies.length; i += 1) {
      await capture.call(
        { provider: "openai", endpoint: "v1.responses", input: {} },
        async () => {
          const response = await capture.fetch(
            "https://api.openai.com/v1/responses",
            { method: "POST", body: "{}" }
          );
          await response.text().catch(() => undefined);
        }
      );
    }
    await capture.flush();
    const { lines } = await read(dir);
    expect(lines).toHaveLength(bodies.length);
    const out: string[] = [];
    const writer = {
      out: (line: string) => out.push(line),
      err: (line: string) => out.push(line),
    };
    for (const line of lines) {
      const file = join(dir, line.file);
      expect(await runHarCommand(["scrub", "--check", file], writer)).toBe(0);
    }
    expect(await runHarCommand(["report", dir, "--json"], writer)).toBe(0);
    expect(JSON.parse(out.at(-1)!).data.inputs.files).toBe(bodies.length);
    expect(await runHarCommand(["cost", dir, "--json"], writer)).toBe(0);
  }, 120_000);
});

describe("media in a call's input", () => {
  async function captured(
    input: unknown,
    options: Partial<Parameters<typeof createHarCapture>[0]> = {}
  ) {
    vi.stubGlobal("fetch", async () => json({ ok: true }));
    const onError = vi.fn();
    const { dir, capture } = await setup({ onError, ...options });
    await capture.call({ ...meta, input }, () =>
      capture.fetch("https://api.kie.ai/task")
    );
    await capture.flush();
    expect(onError).not.toHaveBeenCalled();
    const { lines, hars } = await read(dir);
    return {
      file: join(dir, lines[0].file),
      stored: hars[0]!.log._apicity?.input,
    };
  }
  const placeholder = (bytes: Uint8Array, contentType: string) => ({
    _apicity_placeholder: {
      sha256: sha256(bytes),
      bytes: bytes.byteLength,
      contentType,
    },
  });
  const OCTETS = "application/octet-stream";

  it("replaces a large image and keeps what a cost report reads", async () => {
    const image = randomBytes(1_200_000);
    const dataUrl = `data:image/jpeg;base64,${image.toString("base64")}`;
    const input = {
      model: "gpt-5.6-sol",
      max_output_tokens: 900,
      input: [
        {
          role: "user",
          content: [
            { type: "input_text", text: "what is in this frame?" },
            { type: "input_image", image_url: dataUrl, detail: "low" },
          ],
        },
      ],
    };
    const before = JSON.stringify(input);
    const { file, stored } = await captured(input);
    expect(stored).toEqual({
      model: "gpt-5.6-sol",
      max_output_tokens: 900,
      input: [
        {
          role: "user",
          content: [
            { type: "input_text", text: "what is in this frame?" },
            {
              type: "input_image",
              image_url: placeholder(image, "image/jpeg"),
              detail: "low",
            },
          ],
        },
      ],
    });
    expect((await stat(file)).size).toBeLessThan(10_000);
    // The caller's value is left as it was.
    expect(JSON.stringify(input)).toBe(before);
    const errors: string[] = [];
    const exit = await runHarCommand(["scrub", "--check", file], {
      out: () => {},
      err: (line: string) => errors.push(line),
    });
    expect(exit, errors.join("")).toBe(0);
  });

  it("still sends the media to the provider", async () => {
    const dataUrl = `data:image/png;base64,${"A".repeat(4000)}`;
    let sent = "";
    vi.stubGlobal("fetch", async (request: Request) => {
      sent = await request.text();
      return json({ ok: true });
    });
    const { capture } = await setup();
    const input = { image: dataUrl };
    await capture.call({ ...meta, input }, () =>
      capture.fetch("https://api.kie.ai/task", {
        method: "POST",
        body: JSON.stringify(input),
      })
    );
    await capture.flush();
    expect(JSON.parse(sent)).toEqual(input);
  });

  const words = "cat dog tree house ";
  it.each<[string, string]>([
    ["a short data URL", `data:image/png;base64,${"A".repeat(100)}`],
    ["a data URL at the cap", `data:,${"a".repeat(1018)}`],
    ["base64 at the cap", "A".repeat(1024)],
    ["unpunctuated prose", words.repeat(100)],
    ["prose after data:", `data: ${words.repeat(100)}`],
    ["prose shaped like a data URL", `data:note, ${words.repeat(100)}`],
    ["prose with a slash and a comma", `data: a/b, ${words.repeat(100)}`],
    ["a word before a comma", `data:note,${"a".repeat(2000)}`],
    ["a long URL", `https://example.com/${"a/".repeat(1000)}`],
    ["words one to a line", "cat\ndog\ntree\nhouse\n".repeat(100)],
    [
      "ids one to a line",
      `${"123e4567-e89b-12d3-a456-426614174000\n".repeat(60)}`,
    ],
    ["paths one to a line", "packages/provider/har/src/capture\n".repeat(60)],
    [
      "lines of one width too short for a wrap",
      `${"A".repeat(59)}\n`.repeat(40),
    ],
    [
      "lines of uneven width",
      `${"A".repeat(76)}\n${"A".repeat(40)}\n`.repeat(20),
    ],
    [
      "a last line longer than the rest",
      `${`${"A".repeat(76)}\n`.repeat(20)}${"A".repeat(80)}`,
    ],
    ["base64 wrapped on spaces", `${"A".repeat(76)} `.repeat(20)],
  ])("keeps %s", async (_, value) => {
    const { stored } = await captured({ value });
    expect(stored).toEqual({ value });
  });

  const fileBytes = Buffer.from(
    Array.from({ length: 3000 }, (_, i) => i % 256)
  );
  const base64 = fileBytes.toString("base64");
  it.each<[string, string, Uint8Array, string]>([
    ["a data URL", `data:image/png;base64,${base64}`, fileBytes, "image/png"],
    ["bare base64", base64, fileBytes, OCTETS],
    [
      "base64 wrapped on line feeds",
      base64.replace(/(.{76})/g, "$1\n"),
      fileBytes,
      OCTETS,
    ],
    [
      "base64 wrapped on CRLF",
      base64.replace(/(.{76})/g, "$1\r\n"),
      fileBytes,
      OCTETS,
    ],
    ["base64 with a space after it", `${base64} `, fileBytes, OCTETS],
    ["base64 with a line end after it", `${base64}\r\n`, fileBytes, OCTETS],
    [
      "a data URL with a space in its parameters",
      `data:audio/webm; codecs=opus;base64,${base64}`,
      fileBytes,
      "audio/webm",
    ],
    [
      "a data URL with only its flag",
      `data:base64,${base64}`,
      fileBytes,
      "base64",
    ],
    [
      "a data URL with a space before its flag",
      `data:audio/mpeg; base64,${base64}`,
      fileBytes,
      "audio/mpeg",
    ],
    [
      "a data URL with a space before its type",
      `data: image/png;base64,${base64}`,
      fileBytes,
      "image/png",
    ],
    [
      "a data URL with a space before it",
      ` data:image/png;base64,${base64}`,
      fileBytes,
      "image/png",
    ],
    [
      "a data URL with a long header",
      `data:image/png;name=${"a".repeat(1100)};base64,${base64}`,
      fileBytes,
      "image/png",
    ],
    [
      "URL-safe base64",
      base64.replace(/\+/g, "-").replace(/\//g, "_"),
      fileBytes,
      OCTETS,
    ],
    [
      "a data URL with parameters",
      `DATA:audio/mpeg;name=a.mp3;BASE64,${base64}`,
      fileBytes,
      "audio/mpeg",
    ],
    [
      "a data URL with no media type",
      `data:;base64,${base64}`,
      fileBytes,
      OCTETS,
    ],
    [
      "a data URL that is not base64",
      `data:image/svg+xml,${"%3Csvg%3E".repeat(200)}`,
      Buffer.from("%3Csvg%3E".repeat(200)),
      "image/svg+xml",
    ],
    [
      "text in a data URL with no media type",
      `data:,${"a".repeat(2000)}`,
      Buffer.from("a".repeat(2000)),
      OCTETS,
    ],
  ])("replaces %s", async (_, value, bytes, contentType) => {
    const { stored } = await captured({ deep: [{ value }] });
    expect(stored).toEqual({
      deep: [{ value: placeholder(bytes, contentType) }],
    });
  });

  it("replaces a string that is the whole input", async () => {
    const { stored } = await captured(`data:image/png;base64,${base64}`);
    expect(stored).toEqual(placeholder(fileBytes, "image/png"));
  });

  it("replaces bytes, counting only what a view covers", async () => {
    const all = Uint8Array.from({ length: 2000 }, (_, i) => i % 256);
    const view = all.subarray(100, 1100);
    const { stored } = await captured({
      buffer: Buffer.from(all),
      view,
      arrayBuffer: all.buffer,
      words: new Uint16Array(all.buffer, 0, 10),
    });
    expect(stored).toEqual({
      buffer: placeholder(all, OCTETS),
      view: placeholder(view, OCTETS),
      arrayBuffer: placeholder(all, OCTETS),
      words: placeholder(all.subarray(0, 20), OCTETS),
    });
  });

  it("keeps a buffer transferred away during the call, as JSON reads it", async () => {
    const buffer = new ArrayBuffer(4000);
    const views = {
      typed: new Uint8Array(buffer),
      data: new DataView(buffer),
    };
    vi.stubGlobal("fetch", async () => json({ ok: true }));
    const onError = vi.fn();
    const { dir, capture } = await setup({ onError });
    await capture.call({ ...meta, input: { buffer, ...views } }, async () => {
      structuredClone(buffer, { transfer: [buffer] });
      return capture.fetch("https://api.kie.ai/task");
    });
    await capture.flush();
    expect(onError).not.toHaveBeenCalled();
    const { hars } = await read(dir);
    expect(hars[0]!.log._apicity?.input).toEqual({
      buffer: {},
      typed: {},
      data: {},
    });
  });

  it("keeps what serializes to something else, and an old placeholder", async () => {
    const earlier = { _apicity_placeholder: { sha256: "ab", bytes: 3 } };
    const { stored } = await captured({
      at: new Date(Date.UTC(2026, 10, 4)),
      earlier,
      count: 3,
      on: true,
      none: null,
      dropped: undefined,
    });
    expect(stored).toEqual({
      at: "2026-11-04T00:00:00.000Z",
      earlier,
      count: 3,
      on: true,
      none: null,
    });
  });

  it("keeps a credential field redacted, not hashed", async () => {
    const { stored } = await captured({ api_key: "A".repeat(2000) });
    expect(stored).toEqual({ api_key: "***" });
  });
});

describe("an OAuth token call", () => {
  it.each([
    [
      "dropbox",
      async (fetch: typeof globalThis.fetch) =>
        createDropbox({
          clientId: "id",
          clientSecret: "LIVE-CLIENT-SECRET",
          fetch,
        } as Parameters<typeof createDropbox>[0]).oauth2.token({
          grant_type: "refresh_token",
          refresh_token: "LIVE-REFRESH-TOKEN",
        }),
      "client_id=id&grant_type=refresh_token&refresh_token=***&client_secret=***",
    ],
    [
      "x",
      async (fetch: typeof globalThis.fetch) =>
        createXOAuth({
          clientId: "id",
          clientSecret: "LIVE-CLIENT-SECRET",
          fetch,
        }).post.v2.oauth2.token({
          grant_type: "refresh_token",
          refresh_token: "LIVE-REFRESH-TOKEN",
        }),
      undefined,
    ],
  ])(
    "through %s keeps no credential on disk, and sends it all",
    async (_, call, expected) => {
      let sent = "";
      vi.stubGlobal("fetch", async (input: Request) => {
        sent = await input.text();
        return json({
          access_token: "LIVE-ACCESS-TOKEN",
          token_type: "bearer",
          expires_in: 1,
        });
      });
      const onError = vi.fn();
      const { dir, capture } = await setup({ onError });
      await capture.call(
        {
          provider: "dropbox",
          endpoint: "oauth2.token",
          input: { grant_type: "refresh_token" },
        },
        () => call(capture.fetch)
      );
      await capture.flush();
      expect(onError).not.toHaveBeenCalled();
      expect(sent).toContain("LIVE-REFRESH-TOKEN");
      const { lines, hars } = await read(dir);
      const file = join(dir, lines[0].file);
      const onDisk = await readFile(file, "utf8");
      expect(onDisk).not.toContain("LIVE-");
      const { request } = hars[0]!.log.entries[0]!;
      expect(request.bodySize).toBe(Buffer.byteLength(sent));
      if (expected) expect(request.postData!.text).toBe(expected);
      const silent = { out: () => {}, err: () => {} };
      expect(await runHarCommand(["scrub", "--check", file], silent)).toBe(0);
    }
  );

  it("fails har scrub --check on an old capture that holds one, until it is scrubbed", async () => {
    const dir = await mkdtemp(join(tmpdir(), "apicity-capture-form-"));
    dirs.push(dir);
    const file = join(dir, "old.har");
    const har: Har = {
      log: {
        version: "1.2",
        creator: { name: "apicity", version: "0" },
        entries: [
          {
            startedDateTime: "2026-11-04T00:00:00.000Z",
            time: 1,
            request: {
              method: "POST",
              url: "https://api.dropboxapi.com/oauth2/token",
              httpVersion: "HTTP/1.1",
              cookies: [],
              headers: [],
              queryString: [],
              headersSize: -1,
              bodySize: 40,
              postData: {
                mimeType: "application/x-www-form-urlencoded",
                text: "client_id=id&client_secret=LIVE-CLIENT-SECRET",
              },
            },
            response: {
              status: 200,
              statusText: "OK",
              httpVersion: "HTTP/1.1",
              cookies: [],
              headers: [],
              content: { size: 2, mimeType: "application/json", text: "{}" },
              redirectURL: "",
              headersSize: -1,
              bodySize: 2,
            },
            cache: {},
            timings: { send: 0, wait: 1, receive: 0 },
          },
        ],
      },
    };
    await writeFile(file, JSON.stringify(har, null, 2));
    const silent = { out: () => {}, err: () => {} };
    expect(await runHarCommand(["scrub", "--check", file], silent)).toBe(1);
    expect(await readFile(file, "utf8")).toContain("LIVE-CLIENT-SECRET");
    expect(await runHarCommand(["scrub", file], silent)).toBe(0);
    expect(await readFile(file, "utf8")).not.toContain("LIVE-CLIENT-SECRET");
    expect(await runHarCommand(["scrub", "--check", file], silent)).toBe(0);
  });
});
