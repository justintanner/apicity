import { spawn } from "node:child_process";
import { once } from "node:events";
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import {
  FLOW_KEY,
  FLOW_RECORDING,
  type FlowOptions,
  type FlowResult,
} from "../fixtures/interrupted-recording/flow";
import {
  lastExchangeWasLive,
  PARTIAL_MARKER,
  recordingState,
  openRecordingSandbox,
  teardownPolly,
  type PartialMarker,
  type PersistedHarRecording,
  type PollyContext,
} from "../harness";

// A stand-in provider: one paid submit, then free polls of the task. Every
// request is counted, so a second submit cannot hide. It answers "processing"
// to the first two polls it sees and "completed" from the third on.
const hits = { POST: 0, GET: 0 };
let holdSubmits = false;
let onSubmitReceived: (() => void) | undefined;
// Submits the stand-in provider took and has not answered yet.
const held: Array<() => void> = [];
let server: Server;
let base = "";

function answer(req: IncomingMessage, res: ServerResponse): void {
  const method = req.method as "POST" | "GET";
  hits[method]++;
  req.resume();
  req.on("end", () => {
    if (method === "POST") {
      const accept = () =>
        res
          .writeHead(200, {
            "content-type": "application/json",
            "x-request-id": "req-submit-1",
          })
          .end(JSON.stringify({ id: "task-1", status: "created" }));
      if (holdSubmits) held.push(accept);
      else accept();
      onSubmitReceived?.();
      return;
    }
    const status = hits.GET <= 2 ? "processing" : "completed";
    res.writeHead(200, { "content-type": "application/json" }).end(
      JSON.stringify({
        id: "task-1",
        status,
        outputs:
          status === "completed" ? ["https://example.invalid/a.mp4"] : [],
      })
    );
  });
}

beforeAll(async () => {
  server = createServer(answer);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  server.closeAllConnections();
  server.close();
  await once(server, "close");
});
const sandboxes: string[] = [];
const abandoned: PollyContext[] = [];

function sandbox(): string {
  const dir = mkdtempSync(path.join(tmpdir(), "apicity-interrupted-"));
  sandboxes.push(dir);
  hits.POST = 0;
  hits.GET = 0;
  holdSubmits = false;
  onSubmitReceived = undefined;
  held.length = 0;
  return dir;
}

afterEach(() => {
  // A context left without teardown stands in for a dead process in the
  // in-process tests; give its fetch patch and dispatcher hold back.
  for (const ctx of abandoned.splice(0)) {
    ctx.polly.disconnect();
    ctx.releaseDispatcher?.();
  }
  // No submit stays held past its test.
  for (const accept of held.splice(0)) accept();
  for (const dir of sandboxes.splice(0))
    rmSync(dir, { recursive: true, force: true });
});

function recordingDir(root: string): string {
  const [dir] = readdirSync(root);
  const [leaf] = readdirSync(path.join(root, dir));
  return path.join(root, dir, leaf);
}

interface Entry extends PersistedHarRecording {
  _order: number;
  request: PersistedHarRecording["request"] & { method: string; url: string };
}

function cassette(root: string): { text: string; entries: Entry[] } {
  const text = readFileSync(
    path.join(recordingDir(root), "recording.har"),
    "utf8"
  );
  const har = JSON.parse(text) as { log: { entries: Entry[] } };
  return { text, entries: har.log.entries };
}

function marker(root: string): PartialMarker {
  return JSON.parse(
    readFileSync(path.join(recordingDir(root), PARTIAL_MARKER), "utf8")
  ) as PartialMarker;
}

const shape = (entries: Entry[]) =>
  entries.map(
    (entry) =>
      `${entry.request.method} ${new URL(entry.request.url).pathname} #${entry._order}`
  );

function expectSanitized(root: string): void {
  const { text, entries } = cassette(root);
  expect(text).not.toContain(FLOW_KEY);
  for (const entry of entries) {
    const auth = entry.request.headers?.find(
      (header) => header.name?.toLowerCase() === "authorization"
    );
    expect(auth?.value).toBe("Bearer ***");
  }
}

const flowPath = path.resolve(
  import.meta.dirname,
  "../fixtures/interrupted-recording/flow.ts"
);

interface ChildRun {
  code: number | null;
  signal: NodeJS.Signals | null;
  result: FlowResult | null;
  stderr: string;
}

// The flow in a process of its own, so it can really die. spawn, not
// spawnSync: this process has to keep answering as the stand-in provider.
async function child(
  options: FlowOptions,
  onSpawn?: (kill: () => void) => void
): Promise<ChildRun> {
  const proc = spawn(
    process.execPath,
    ["--import", "tsx", flowPath, JSON.stringify(options)],
    {
      cwd: path.resolve(import.meta.dirname, "../.."),
      env: {
        ...process.env,
        TSX_TSCONFIG_PATH: path.resolve(
          import.meta.dirname,
          "../tsconfig.json"
        ),
      },
      stdio: ["ignore", "pipe", "pipe"],
    }
  );
  let stdout = "";
  let stderr = "";
  proc.stdout.on("data", (chunk) => (stdout += String(chunk)));
  proc.stderr.on("data", (chunk) => (stderr += String(chunk)));
  onSpawn?.(() => proc.kill("SIGKILL"));
  const [code, signal] = (await once(proc, "close")) as [
    number | null,
    NodeJS.Signals | null,
  ];
  const line = stdout.trim().split("\n").pop() ?? "";
  return {
    code,
    signal,
    result: line.startsWith("{") ? (JSON.parse(line) as FlowResult) : null,
    stderr,
  };
}

const CHILD_TIMEOUT_MS = 120_000;

describe("an interrupted recording", () => {
  it(
    "keeps a submit accepted before SIGKILL and resumes without a second one",
    async () => {
      const recordingsDir = sandbox();
      const options: FlowOptions = {
        base,
        sandbox: { mode: "record-missing", recordingsDir },
      };

      // 1. The recorder dies the instant the submit's response is in hand.
      const killed = await child({ ...options, dieAfterSubmit: true });
      expect(killed.signal).toBe("SIGKILL");
      expect(hits).toEqual({ POST: 1, GET: 0 });
      expect(recordingState(FLOW_RECORDING, recordingsDir)).toBe("partial");
      expect(shape(cassette(recordingsDir).entries)).toEqual([
        "POST /v1/submit #0",
      ]);
      expectSanitized(recordingsDir);
      expect(marker(recordingsDir)).toMatchObject({
        unanswered: [],
        recorded: [{ method: "POST", order: 0, url: `${base}/v1/submit` }],
      });

      // 2. record-missing again: the submit replays, the polls are recorded.
      const resumed = await child(options);
      expect(resumed.stderr).toContain("resuming the interrupted recording");
      expect(resumed.code).toBe(0);
      expect(resumed.result).toEqual({
        taskId: "task-1",
        status: "completed",
        polls: 3,
        live: [false, true, true, true],
      });
      expect(hits).toEqual({ POST: 1, GET: 3 });
      expect(recordingState(FLOW_RECORDING, recordingsDir)).toBe("complete");
      expect(shape(cassette(recordingsDir).entries)).toEqual([
        "POST /v1/submit #0",
        "GET /v1/result/task-1 #0",
        "GET /v1/result/task-1 #1",
        "GET /v1/result/task-1 #2",
      ]);
      expectSanitized(recordingsDir);

      // 3. Pure replay: the same flow, and the provider hears nothing.
      const replayed = await child({
        ...options,
        sandbox: { mode: "replay", recordingsDir },
      });
      expect(replayed.code).toBe(0);
      expect(replayed.result).toEqual({
        taskId: "task-1",
        status: "completed",
        polls: 3,
        live: [false, false, false, false],
      });
      expect(hits).toEqual({ POST: 1, GET: 3 });
    },
    CHILD_TIMEOUT_MS
  );

  it(
    "replays the polls a killed run recorded and records the rest",
    async () => {
      const recordingsDir = sandbox();
      const options: FlowOptions = {
        base,
        sandbox: { mode: "record-missing", recordingsDir },
      };
      const killed = await child({ ...options, dieAfterPolls: 2 });
      expect(killed.signal).toBe("SIGKILL");
      expect(hits).toEqual({ POST: 1, GET: 2 });
      expect(shape(cassette(recordingsDir).entries)).toHaveLength(3);

      const resumed = await child(options);
      expect(resumed.code).toBe(0);
      expect(resumed.result?.live).toEqual([false, false, false, true]);
      expect(hits).toEqual({ POST: 1, GET: 3 });
      expect(recordingState(FLOW_RECORDING, recordingsDir)).toBe("complete");
    },
    CHILD_TIMEOUT_MS
  );

  it(
    "refuses a submit that no longer matches the accepted one",
    async () => {
      const recordingsDir = sandbox();
      const options: FlowOptions = {
        base,
        sandbox: { mode: "record-missing", recordingsDir },
      };
      await child({ ...options, dieAfterSubmit: true });

      const drifted = await child({ ...options, prompt: "a blue paper boat" });
      expect(drifted.code).not.toBe(0);
      expect(drifted.stderr).toContain("Refusing to send POST");
      expect(drifted.stderr).toContain("already recorded POST");
      expect(hits).toEqual({ POST: 1, GET: 0 });
      // The refusal keeps the marker: a plain rerun is refused again.
      expect(recordingState(FLOW_RECORDING, recordingsDir)).toBe("partial");

      const resumed = await child(options);
      expect(resumed.code).toBe(0);
      expect(hits).toEqual({ POST: 1, GET: 3 });
    },
    CHILD_TIMEOUT_MS
  );

  it(
    "refuses to resend a submit whose answer never arrived",
    async () => {
      const recordingsDir = sandbox();
      const options: FlowOptions = {
        base,
        sandbox: { mode: "record-missing", recordingsDir },
      };
      // The provider takes the submit and stays silent; the recorder dies.
      holdSubmits = true;
      const killed = await child(options, (kill) => {
        onSubmitReceived = kill;
      });
      expect(killed.signal).toBe("SIGKILL");
      expect(hits).toEqual({ POST: 1, GET: 0 });
      expect(recordingState(FLOW_RECORDING, recordingsDir)).toBe("partial");
      expect(
        existsSync(path.join(recordingDir(recordingsDir), "recording.har"))
      ).toBe(false);
      expect(marker(recordingsDir).unanswered).toMatchObject([
        { method: "POST", order: 0, url: `${base}/v1/submit` },
      ]);

      holdSubmits = false;
      onSubmitReceived = undefined;
      const refused = await child(options);
      expect(refused.code).not.toBe(0);
      expect(refused.stderr).toContain(
        "the cassette does not hold the response"
      );
      expect(hits).toEqual({ POST: 1, GET: 0 });
      expect(recordingState(FLOW_RECORDING, recordingsDir)).toBe("partial");

      // The operator checked the provider and discards the dead session.
      rmSync(path.join(recordingDir(recordingsDir), PARTIAL_MARKER));
      const fresh = await child(options);
      expect(fresh.code).toBe(0);
      expect(hits).toEqual({ POST: 2, GET: 3 });
    },
    CHILD_TIMEOUT_MS
  );
});

describe("recording checkpoints", () => {
  const SUBMIT = {
    method: "POST",
    headers: {
      authorization: `Bearer ${FLOW_KEY}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ prompt: "a red paper boat" }),
  };

  // Stands in for a dead process: the context never reaches teardownPolly.
  function abandon(ctx: PollyContext): void {
    ctx.polly.disconnect();
    ctx.releaseDispatcher?.();
    abandoned.splice(abandoned.indexOf(ctx), 1);
  }

  function open(
    recordingsDir: string,
    mode: "record" | "record-missing" | "replay" = "record-missing",
    beforePersist?: (recording: PersistedHarRecording) => void
  ): PollyContext {
    const ctx = openRecordingSandbox(
      FLOW_RECORDING,
      { mode, recordingsDir },
      beforePersist
    );
    abandoned.push(ctx);
    return ctx;
  }

  async function close(ctx: PollyContext): Promise<void> {
    abandoned.splice(abandoned.indexOf(ctx), 1);
    await teardownPolly(ctx);
  }

  it("writes each exchange before the caller sees its response", async () => {
    const recordingsDir = sandbox();
    const scrubbed: string[] = [];
    const ctx = open(recordingsDir, "record-missing", (recording) => {
      // A custom scrubber runs on every checkpoint, as it does at teardown.
      scrubbed.push(new URL(recording.request?.url ?? "").pathname);
      const content = recording.response?.content;
      if (content?.text)
        content.text = content.text.replace("task-1", "task-x");
    });
    expect(recordingState(FLOW_RECORDING, recordingsDir)).toBe("missing");
    expect(lastExchangeWasLive(FLOW_RECORDING)).toBe(true);

    const submitted = await fetch(`${base}/v1/submit`, SUBMIT);
    // No await sits between the response and these reads.
    expect(recordingState(FLOW_RECORDING, recordingsDir)).toBe("partial");
    const first = cassette(recordingsDir);
    expect(shape(first.entries)).toEqual(["POST /v1/submit #0"]);
    expect(first.entries[0].response?.content?.text).toContain("task-x");
    expectSanitized(recordingsDir);
    expect(marker(recordingsDir)).toMatchObject({
      version: 1,
      recording: FLOW_RECORDING,
      mode: "record-missing",
      pid: process.pid,
      unanswered: [],
      recorded: [{ method: "POST", order: 0 }],
    });
    // The caller still gets the provider's own bytes.
    expect(await submitted.json()).toEqual({ id: "task-1", status: "created" });

    await Promise.all([1, 2, 3].map(() => fetch(`${base}/v1/result/task-1`)));
    expect(shape(cassette(recordingsDir).entries)).toHaveLength(4);

    await close(ctx);
    expect(recordingState(FLOW_RECORDING, recordingsDir)).toBe("complete");
    // Each exchange is scrubbed at its checkpoint and again at teardown.
    expect(scrubbed.filter((p) => p === "/v1/submit")).toHaveLength(2);

    // A finished cassette is byte for byte what Polly's own writer produces:
    // sorted keys, two-space indent, one trailing newline, no extra log keys,
    // and nothing else left in its directory.
    const { text } = cassette(recordingsDir);
    const har = JSON.parse(text) as { log: Record<string, unknown> };
    expect(text).toBe(JSON.stringify(har, null, 2) + "\n");
    expect(Object.keys(har.log)).toEqual([
      "_recordingName",
      "creator",
      "entries",
      "pages",
      "version",
    ]);
    expect(readdirSync(recordingDir(recordingsDir))).toEqual(["recording.har"]);
  });

  it("does not deliver a response it could not save", async () => {
    const recordingsDir = sandbox();
    const ctx = open(recordingsDir, "record-missing", () => {
      throw new Error("scrubber failed");
    });
    await expect(fetch(`${base}/v1/submit`, SUBMIT)).rejects.toThrow(
      "scrubber failed"
    );
    expect(hits).toEqual({ POST: 1, GET: 0 });
    abandon(ctx);
    // The accepted submit is not on disk, so a rerun must not send it again.
    expect(marker(recordingsDir).unanswered).toMatchObject([
      { method: "POST" },
    ]);
    const resumed = open(recordingsDir);
    await expect(fetch(`${base}/v1/submit`, SUBMIT)).rejects.toThrow(
      "the cassette does not hold the response"
    );
    expect(hits).toEqual({ POST: 1, GET: 0 });
    await expect(close(resumed)).rejects.toThrow("Refusing to send POST");
  });

  it("journals a request under its cassette identity, with no URL secret", async () => {
    const recordingsDir = sandbox();
    const SIGNATURE = "sig-live-secret-do-not-persist";
    const signed = `${base}/v1/submit?X-Amz-Signature=${SIGNATURE}&part=1`;
    const dead = open(recordingsDir);
    holdSubmits = true;
    const received = new Promise<void>((resolve) => {
      onSubmitReceived = resolve;
    });
    const pending = fetch(signed, SUBMIT);
    await received;
    // In flight: the journal names the request, and holds no secret.
    const markerFile = path.join(recordingDir(recordingsDir), PARTIAL_MARKER);
    const inFlight = readFileSync(markerFile, "utf8");
    expect(inFlight).not.toContain(SIGNATURE);
    expect(inFlight).not.toContain(FLOW_KEY);
    const [journaled] = marker(recordingsDir).unanswered;
    // The harness drops a signed-URL credential from the URL it persists.
    expect(journaled.url).toBe(`${base}/v1/submit?part=1`);
    for (const accept of held.splice(0)) accept();
    await pending;
    holdSubmits = false;
    const [entry] = cassette(recordingsDir).entries as Array<
      Entry & { _id: string }
    >;
    expect(journaled).toMatchObject({
      id: entry._id,
      order: entry._order,
      url: entry.request.url,
    });
    // The process dies after the cassette write and before the journal
    // entry is cleared: the journal still lists a request that is on disk.
    writeFileSync(markerFile, inFlight);
    abandon(dead);

    const resumed = open(recordingsDir);
    const replayed = await fetch(`${base}/v1/submit?part=1`, SUBMIT);
    expect(replayed.status).toBe(200);
    expect(lastExchangeWasLive(FLOW_RECORDING)).toBe(false);
    await close(resumed);
    expect(hits.POST).toBe(1);
    expect(recordingState(FLOW_RECORDING, recordingsDir)).toBe("complete");
  });
});
