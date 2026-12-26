import { once } from "node:events";
import { mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { createServer, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { runEndpoint } from "../../packages/cli/src/main";
import {
  DOWNLOAD_STALL_TIMEOUT_MS,
  downloadUrlsInResult,
} from "../../packages/cli/src/output";
import type { InstantiatedProvider } from "../../packages/cli/src/providers";

// ac-xy195o: `apicity fal storage.upload.initiate` printed nothing until it
// was killed. Its answer, `{ file_url, upload_url }`, went through the media
// walk, which GETs every `file_url`. Nothing exists there until the caller
// PUTs the bytes, and fal's CDN holds that GET open without answering (a live
// probe saw no headers in 45 s), so the walk never settled. An upload ticket
// now comes back as sent, and any other download is abandoned once it stalls.

const HOME = mkdtempSync(join(tmpdir(), "apicity-cli-home-"));
const TRICKLE_CHUNKS = 30;
const CAPTIONS = "1\n00:00:00,000 --> 00:00:01,000\nA cat.\n";

/** A loopback server whose routes misbehave on purpose; no network involved. */
let server: Server;
let base: string;
const requested: string[] = [];

const ROUTES: Record<string, (res: ServerResponse) => void> = {
  "/preview.png": (res) => {
    res.writeHead(200, { "content-type": "image/png" });
    res.end(Buffer.from([1, 2, 3]));
  },
  "/one.png": (res) => {
    res.writeHead(200, { "content-type": "image/png" });
    res.end(Buffer.from([1]));
  },
  "/two.png": (res) => {
    res.writeHead(200, { "content-type": "image/png" });
    res.end(Buffer.from([2]));
  },
  "/three.png": (res) => {
    res.writeHead(200, { "content-type": "image/png" });
    res.end(Buffer.from([3]));
  },
  // fal returns captions, configs and 3D models under `url` as text/plain,
  // application/json and model/*.
  // Untyped, as a CDN that does not know the object answers.
  "/clip": (res) => {
    res.writeHead(200, { "content-type": "application/octet-stream" });
    res.end(Buffer.from([4, 5, 6]));
  },
  "/captions.srt": (res) => {
    res.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
    res.end(CAPTIONS);
  },
  // A web page whose body never ends: reading it would stall the download.
  "/page": (res) => {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.write("<!DOCTYPE html><html>");
  },
  // Takes the request and never answers, as fal's CDN does for an object
  // nobody has uploaded yet.
  "/silent": () => {},
  // Sends the headers and one chunk, then goes quiet.
  "/stalls": (res) => {
    res.writeHead(200, { "content-type": "video/mp4" });
    res.write(Buffer.from([0]));
  },
  // Slow but steady: chunks 50 ms apart, so the whole transfer outlasts the
  // 1 s stall budget its test uses while no single gap comes near it.
  "/trickle": (res) => {
    res.writeHead(200, { "content-type": "audio/mpeg" });
    let sent = 0;
    const tick = setInterval(() => {
      res.write(Buffer.from([sent]));
      sent += 1;
      if (sent === TRICKLE_CHUNKS) {
        clearInterval(tick);
        res.end();
      }
    }, 50);
    res.on("close", () => clearInterval(tick));
  },
};

beforeAll(async () => {
  server = createServer((req, res) => {
    const path = new URL(req.url ?? "/", "http://loopback").pathname;
    requested.push(path);
    const route = ROUTES[path];
    if (route) return route(res);
    res.writeHead(404).end();
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
});

afterEach(() => {
  requested.length = 0;
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

function outputDir(): string {
  return mkdtempSync(join(tmpdir(), "apicity-cli-out-"));
}

describe("an upload ticket", () => {
  const TICKET = {
    file_url: "https://v3b.fal.media/files/b/0a96d564/QR9a1l_cat1.jpg",
    upload_url:
      "https://v3b.fal.media/files/b/0a96d564/QR9a1l_cat1.jpg?signature=test",
  };
  const fal = {
    storage: {
      upload: { initiate: () => TICKET, initiateMultipart: () => TICKET },
    },
  } as unknown as InstantiatedProvider;

  for (const dotPath of [
    "storage.upload.initiate",
    "storage.upload.initiateMultipart",
  ]) {
    it(`comes back from fal ${dotPath} with neither URL fetched`, async () => {
      // Rejecting rather than hanging, so a regression fails here instead of
      // timing out.
      const fetchSpy = vi
        .spyOn(globalThis, "fetch")
        .mockRejectedValue(new Error("unexpected fetch"));
      const dir = outputDir();
      const out: string[] = [];
      const err: string[] = [];

      const exit = await runEndpoint(
        "fal",
        [
          dotPath,
          "--data",
          JSON.stringify({ file_name: "cat1.jpg", content_type: "image/jpeg" }),
          "--output-dir",
          dir,
          "--quiet",
        ],
        { out: (text) => out.push(text), err: (text) => err.push(text) },
        {
          env: { HOME, FAL_API_KEY: "fal-test" },
          stdoutIsTTY: false,
          instantiate: () => Promise.resolve(fal),
        }
      );

      expect(exit).toBe(0);
      expect(err).toEqual([]);
      expect(JSON.parse(out[0])).toEqual(TICKET);
      expect(fetchSpy).not.toHaveBeenCalled();
      expect(readdirSync(dir)).toEqual([]);
    });
  }
});

describe("a provider whose URLs are web pages", () => {
  // ac-cle0z4: every row of an Endless TikTok trends answer carries `url`, a
  // TikTok video page, and the walk fetched and saved each one as HTML.
  it("comes back from endless with no URL fetched", async () => {
    const trends = {
      region: "thailand",
      videos: [{ id: "1", url: `${base}/preview.png` }],
      longest: [{ video: { id: "1", url: `${base}/preview.png` } }],
    };
    const endless = {
      social: { tiktokTrends: { public: () => trends } },
    } as unknown as InstantiatedProvider;
    const dir = outputDir();
    const out: string[] = [];
    const err: string[] = [];

    const exit = await runEndpoint(
      "endless",
      [
        "social.tiktokTrends.public",
        "--region",
        "thailand",
        "--output-dir",
        dir,
        "--quiet",
      ],
      { out: (text) => out.push(text), err: (text) => err.push(text) },
      {
        env: { HOME },
        stdoutIsTTY: false,
        instantiate: () => Promise.resolve(endless),
      }
    );

    expect(exit).toBe(0);
    expect(err).toEqual([]);
    expect(JSON.parse(out[0])).toEqual(trends);
    expect(requested).toEqual([]);
    expect(readdirSync(dir)).toEqual([]);
  });
});

describe("a URL that answers with a web page", () => {
  // ac-ht9p12: OpenAI web-search citations, ElevenLabs docs links and Endless
  // trend rows put page links under `url`, and each was saved as `.bin` HTML.
  it("is left as sent, with its body unread", async () => {
    const dir = outputDir();
    const page = { citation: { url: `${base}/page` } };

    const result = await downloadUrlsInResult(
      page,
      dir,
      "openai__v1.responses",
      {
        stallTimeoutMs: 1_000,
      }
    );

    expect(result).toEqual(page);
    expect(requested).toEqual(["/page"]);
    expect(readdirSync(dir)).toEqual([]);
  });

  it("does not stop other text from saving", async () => {
    const result = (await downloadUrlsInResult(
      { captions: { url: `${base}/captions.srt` } },
      outputDir(),
      "fal__run.captions"
    )) as Record<string, Record<string, string>>;

    expect(result.captions.url_savedTo).toMatch(/\.srt$/);
    expect(readFileSync(result.captions.url_savedTo, "utf8")).toBe(CAPTIONS);
  });
});

describe("several downloads from one result", () => {
  // ac-ht9p12: names were timestamped to the millisecond, so parallel
  // downloads that finished together overwrote each other.
  it("keep one file per URL when they finish in the same millisecond", async () => {
    vi.spyOn(Date.prototype, "toISOString").mockReturnValue(
      "2026-10-28T10:00:00.000Z"
    );
    const dir = outputDir();

    const result = (await downloadUrlsInResult(
      {
        items: [
          { url: `${base}/one.png` },
          { url: `${base}/two.png` },
          { url: `${base}/three.png` },
        ],
      },
      dir,
      "test__several"
    )) as { items: Record<string, string>[] };

    const saved = result.items.map((item) => item.url_savedTo);
    expect(saved.map((path) => [...readFileSync(path)])).toEqual([
      [1],
      [2],
      [3],
    ]);
    expect(readdirSync(dir).sort()).toEqual([
      "test__several__2026-10-28T10-00-00-000Z-1.png",
      "test__several__2026-10-28T10-00-00-000Z-2.png",
      "test__several__2026-10-28T10-00-00-000Z-3.png",
    ]);
  });
});

describe("a download that stalls", () => {
  it("is abandoned when the body stops arriving", async () => {
    const dir = outputDir();

    const result = (await downloadUrlsInResult(
      { video_url: `${base}/stalls` },
      dir,
      "test__stalls",
      { stallTimeoutMs: 200 }
    )) as Record<string, string>;

    expect(result.video_url_savedTo).toBe(
      "error: download stalled: no data for 200 ms"
    );
    expect(readdirSync(dir)).toEqual([]);
  });

  it("is measured as silence, so a slow but steady transfer completes", async () => {
    const started = Date.now();

    const result = (await downloadUrlsInResult(
      { audio_url: `${base}/trickle` },
      outputDir(),
      "test__trickle",
      { stallTimeoutMs: 1_000 }
    )) as Record<string, string>;

    // The transfer outlasted the budget, so a cap on total time would have
    // cut it off; only the gaps between chunks are measured.
    expect(Date.now() - started).toBeGreaterThan(1_000);
    expect([...readFileSync(result.audio_url_savedTo)]).toEqual(
      Array.from({ length: TRICKLE_CHUNKS }, (_, i) => i)
    );
  });

  it("is bounded by default", () => {
    expect(DOWNLOAD_STALL_TIMEOUT_MS).toBe(60_000);
  });
});

describe("inline base64 and GCS media outputs (Veo)", () => {
  it("downloads a gcsUri via the GCS JSON media API with optional bearer auth", async () => {
    const dir = outputDir();
    const mp4Bytes = new Uint8Array([0x00, 0x00, 0x00, 0x20]);
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(mp4Bytes, {
        status: 200,
        headers: { "content-type": "video/mp4" },
      })
    );

    const result = (await downloadUrlsInResult(
      {
        done: true,
        response: {
          videos: [
            {
              gcsUri: "gs://my-bucket/veo/out/sample_0.mp4",
              mimeType: "video/mp4",
            },
          ],
        },
      },
      dir,
      "google__veo",
      { gcsAuthToken: "oauth-token-123" }
    )) as { response: { videos: Array<Record<string, string>> } };

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [calledUrl, calledInit] = fetchSpy.mock.calls[0];
    expect(calledUrl).toBe(
      "https://storage.googleapis.com/storage/v1/b/my-bucket/o/veo%2Fout%2Fsample_0.mp4?alt=media"
    );
    expect(calledInit?.headers).toEqual({
      Authorization: "Bearer oauth-token-123",
    });
    expect(result.response.videos[0].gcsUri).toBe(
      "gs://my-bucket/veo/out/sample_0.mp4"
    );
    expect(result.response.videos[0].gcsUri_savedTo).toMatch(/\.mp4$/);
    expect([...readFileSync(result.response.videos[0].gcsUri_savedTo)]).toEqual(
      [0x00, 0x00, 0x00, 0x20]
    );
  });

  it("records gcsUri_savedTo error without throwing when GCS download fails", async () => {
    const dir = outputDir();
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("Unauthorized", { status: 401 })
    );

    const result = (await downloadUrlsInResult(
      {
        response: {
          videos: [
            {
              gcsUri: "gs://private-bucket/clip.mp4",
              mimeType: "video/mp4",
            },
          ],
        },
      },
      dir,
      "google__veo"
    )) as { response: { videos: Array<Record<string, string>> } };

    expect(result.response.videos[0].gcsUri).toBe(
      "gs://private-bucket/clip.mp4"
    );
    expect(result.response.videos[0].gcsUri_savedTo).toMatch(
      /^error: HTTP 401/
    );
    expect(readdirSync(dir)).toEqual([]);
  });
});

// ac-1gbash: only `bytesBase64Encoded` was decoded, so a Gemini or OpenAI
// Images answer printed megabytes of base64 and saved nothing, and a Gemini
// video link was never downloaded.
const IMAGE = Buffer.from("not really an image");
const IMAGE_BASE64 = IMAGE.toString("base64");
const IMAGE_SUMMARY = `<saved: ${IMAGE.byteLength} bytes>`;

function geminiAnswer(part: Record<string, unknown>): Record<string, unknown> {
  return {
    candidates: [
      { content: { role: "model", parts: [part] }, finishReason: "STOP" },
    ],
  };
}

describe("Gemini inlineData", () => {
  interface GeminiAnswer {
    candidates: [{ content: { parts: [{ inlineData: SavedInlineData }] } }];
  }
  interface SavedInlineData {
    mimeType: string;
    data: string;
    data_savedTo: string;
    data_bytes: number;
  }

  for (const [mimeType, ext] of [
    ["image/jpeg", "jpeg"],
    ["image/png", "png"],
    ["audio/wav", "wav"],
  ]) {
    it(`is saved as .${ext} when it is ${mimeType}`, async () => {
      const dir = outputDir();
      const result = (await downloadUrlsInResult(
        geminiAnswer({ inlineData: { mimeType, data: IMAGE_BASE64 } }),
        dir,
        "google__generateContent"
      )) as GeminiAnswer;

      const { inlineData } = result.candidates[0].content.parts[0];
      expect(inlineData).toEqual({
        mimeType,
        data: IMAGE_SUMMARY,
        data_savedTo: expect.stringMatching(new RegExp(`\\.${ext}$`)),
        data_bytes: IMAGE.byteLength,
      });
      expect(readFileSync(inlineData.data_savedTo)).toEqual(IMAGE);
      expect(readdirSync(dir)).toHaveLength(1);
    });
  }

  it("does not make other `data` strings media", async () => {
    const dir = outputDir();
    const answer = {
      data: IMAGE_BASE64,
      item: { mimeType: "image/png", data: IMAGE_BASE64 },
      inlineData: { data: IMAGE_BASE64 },
    };

    expect(await downloadUrlsInResult(answer, dir, "test__data")).toEqual(
      answer
    );
    expect(readdirSync(dir)).toEqual([]);
  });
});

describe("OpenAI Images b64_json", () => {
  interface SavedImage {
    b64_json: string;
    b64_json_savedTo: string;
    b64_json_bytes: number;
  }

  async function saveImages(
    answer: Record<string, unknown>,
    baseHint = "openai__v1.images.generations"
  ): Promise<SavedImage[]> {
    const result = await downloadUrlsInResult(answer, outputDir(), baseHint);
    return (result as { data: SavedImage[] }).data;
  }

  it("saves every image with the response's output_format", async () => {
    const other = Buffer.from("another image");

    const saved = await saveImages({
      created: 1,
      output_format: "webp",
      data: [
        { b64_json: IMAGE_BASE64 },
        { b64_json: other.toString("base64") },
      ],
    });

    expect(saved).toEqual([
      {
        b64_json: IMAGE_SUMMARY,
        b64_json_savedTo: expect.stringMatching(/-1\.webp$/),
        b64_json_bytes: IMAGE.byteLength,
      },
      {
        b64_json: `<saved: ${other.byteLength} bytes>`,
        b64_json_savedTo: expect.stringMatching(/-2\.webp$/),
        b64_json_bytes: other.byteLength,
      },
    ]);
    expect(readFileSync(saved[0].b64_json_savedTo)).toEqual(IMAGE);
    expect(readFileSync(saved[1].b64_json_savedTo)).toEqual(other);
  });

  it("is a PNG when nothing states a format", async () => {
    const [saved] = await saveImages(
      { data: [{ b64_json: IMAGE_BASE64 }] },
      "repro"
    );
    expect(saved.b64_json_savedTo).toMatch(/\.png$/);
  });

  it("takes xAI's mime_type when there is no output_format", async () => {
    const [saved] = await saveImages(
      { data: [{ b64_json: IMAGE_BASE64, mime_type: "image/jpeg" }] },
      "xai__v1.images.generations"
    );
    expect(saved.b64_json_savedTo).toMatch(/\.jpeg$/);
  });

  // `v1.videos.generations` answers an MP4 as b64_json by default.
  it("is an MP4 from Nunchux's video endpoint", async () => {
    const [saved] = await saveImages(
      { data: [{ b64_json: IMAGE_BASE64, duration: 4 }] },
      "nunchux__v1.videos.generations"
    );
    expect(saved.b64_json_savedTo).toMatch(/\.mp4$/);
  });

  it("is left alone when null", async () => {
    const answer = { data: [{ b64_json: null, url: null }] };
    expect(await saveImages(answer)).toEqual(answer.data);
  });
});

describe("Gemini fileData.fileUri", () => {
  it("is downloaded and named by its mimeType", async () => {
    const fileUri = `${base}/clip`;

    const result = (await downloadUrlsInResult(
      geminiAnswer({ fileData: { mimeType: "video/mp4", fileUri } }),
      outputDir(),
      "flow2api__v1beta.models.generateContent"
    )) as {
      candidates: [
        { content: { parts: [{ fileData: Record<string, string> }] } },
      ];
    };

    const { fileData } = result.candidates[0].content.parts[0];
    expect(fileData).toEqual({
      mimeType: "video/mp4",
      fileUri,
      fileUri_savedTo: expect.stringMatching(/\.mp4$/),
    });
    expect([...readFileSync(fileData.fileUri_savedTo)]).toEqual([4, 5, 6]);
    expect(requested).toEqual(["/clip"]);
  });

  for (const fileUri of [
    "extend://media-id",
    "data:video/mp4;base64,AAAA",
    "gs://bucket/clip.mp4",
    "file:///etc/hostname",
  ]) {
    it(`is not fetched when it is ${fileUri}`, async () => {
      const fetchSpy = vi
        .spyOn(globalThis, "fetch")
        .mockRejectedValue(new Error("unexpected fetch"));
      const dir = outputDir();
      const answer = geminiAnswer({
        fileData: { mimeType: "video/mp4", fileUri },
      });

      expect(await downloadUrlsInResult(answer, dir, "test__uri")).toEqual(
        answer
      );
      expect(fetchSpy).not.toHaveBeenCalled();
      expect(readdirSync(dir)).toEqual([]);
    });
  }
});

describe("a flow2api image through the CLI", () => {
  const answer = geminiAnswer({
    inlineData: { mimeType: "image/jpeg", data: IMAGE_BASE64 },
  });
  async function* stream(): AsyncGenerator<unknown> {
    yield geminiAnswer({ text: "progress" });
    yield answer;
  }
  const flow2api = {
    v1beta: {
      models: {
        generateContent: () => Promise.resolve(answer),
        streamGenerateContent: () => Promise.resolve(stream()),
      },
    },
  } as unknown as InstantiatedProvider;

  for (const [leaf, path] of [
    ["generateContent", ["data"]],
    // Streamed events are buffered into an array; the image is in the last.
    ["streamGenerateContent", ["data", "1"]],
  ] as const) {
    it(`names a saved file and prints no base64 from ${leaf}`, async () => {
      const dir = outputDir();
      const out: string[] = [];
      const err: string[] = [];

      const exit = await runEndpoint(
        "flow2api",
        [
          `v1beta.models.${leaf}`,
          "--model",
          "nano-banana-3",
          "--data",
          JSON.stringify({ contents: [{ parts: [{ text: "a cat" }] }] }),
          "--output-dir",
          dir,
          "--json",
        ],
        { out: (text) => out.push(text), err: (text) => err.push(text) },
        {
          env: { HOME, FLOW2API_API_KEY: "flow2api-test" },
          stdoutIsTTY: false,
          instantiate: () => Promise.resolve(flow2api),
        }
      );

      expect(err).toEqual([]);
      expect(exit).toBe(0);
      expect(out.join("\n")).not.toContain(IMAGE_BASE64);
      const files = readdirSync(dir);
      expect(files).toHaveLength(1);
      const savedTo = join(dir, files[0]);
      expect(savedTo).toMatch(/\.jpeg$/);
      expect(readFileSync(savedTo)).toEqual(IMAGE);
      expect(JSON.parse(out[0])).toHaveProperty(
        [...path, "candidates", "0", "content", "parts", "0", "inlineData"],
        {
          mimeType: "image/jpeg",
          data: IMAGE_SUMMARY,
          data_savedTo: savedTo,
          data_bytes: IMAGE.byteLength,
        }
      );
    });
  }
});

// ac-g8p4b0: Gemini Interactions `steps[].content[]` items and ElevenLabs
// `audio_base64` / `audio_base_64` payloads were still printed whole on stdout.
describe("Gemini Interactions steps[].content[] media", () => {
  interface SavedContentItem {
    type: string;
    mime_type: string;
    data: string;
    data_savedTo: string;
    data_bytes: number;
  }
  interface InteractionsAnswer {
    steps: [
      { type: "thought"; signature: string },
      { type: "model_output"; content: [SavedContentItem] },
    ];
  }

  for (const [type, mimeType, ext, baseHint] of [
    [
      "video",
      "video/mp4",
      "mp4",
      "google__v1.projects.locations.global.interactions",
    ],
    [
      "audio",
      "audio/mpeg",
      "mp3",
      "google__v1.projects.locations.global.interactions",
    ],
    ["image", "image/jpeg", "jpeg", "nunchux__v2.google.v1beta.interactions"],
  ] as const) {
    it(`saves ${type} (${mimeType}) as .${ext} and keeps signatures untouched`, async () => {
      const dir = outputDir();
      const signature = "AY89a18iw9WMTFPGXSnYJF+wTX06Ve";
      const result = (await downloadUrlsInResult(
        {
          object: "interaction",
          steps: [
            { type: "thought", signature },
            {
              type: "model_output",
              content: [{ type, mime_type: mimeType, data: IMAGE_BASE64 }],
            },
          ],
        },
        dir,
        baseHint
      )) as InteractionsAnswer;

      expect(result.steps[0]).toEqual({ type: "thought", signature });
      const item = result.steps[1].content[0];
      expect(item).toEqual({
        type,
        mime_type: mimeType,
        data: IMAGE_SUMMARY,
        data_savedTo: expect.stringMatching(new RegExp(`\\.${ext}$`)),
        data_bytes: IMAGE.byteLength,
      });
      expect(readFileSync(item.data_savedTo)).toEqual(IMAGE);
      expect(readdirSync(dir)).toHaveLength(1);
    });
  }

  it("leaves non-media or untyped `data` items and signatures untouched", async () => {
    const dir = outputDir();
    const answer = {
      thoughtSignature: IMAGE_BASE64,
      steps: [
        { type: "thought", signature: IMAGE_BASE64 },
        {
          type: "model_output",
          content: [
            { type: "text", mime_type: "image/png", data: IMAGE_BASE64 },
            {
              type: "image",
              mime_type: "application/json",
              data: IMAGE_BASE64,
            },
            { type: "image", mime_type: "image/", data: IMAGE_BASE64 },
            { type: "image", data: IMAGE_BASE64 },
            { mime_type: "image/png", data: IMAGE_BASE64 },
            { type: "image", mime_type: "image/jpeg", data: "" },
          ],
        },
      ],
    };

    expect(
      await downloadUrlsInResult(
        answer,
        dir,
        "google__v1.projects.locations.global.interactions"
      )
    ).toEqual(answer);
    expect(readdirSync(dir)).toEqual([]);
  });

  it("prints no base64 through the CLI for Google Interactions", async () => {
    const dir = outputDir();
    const out: string[] = [];
    const err: string[] = [];
    const signature = "EvnQIgr10CIBWNUHe4GhQ61VPtpSys";
    const answer = {
      object: "interaction",
      status: "completed",
      steps: [
        { type: "thought", signature },
        {
          type: "model_output",
          content: [
            { type: "audio", mime_type: "audio/mpeg", data: IMAGE_BASE64 },
          ],
        },
      ],
    };
    const google = {
      v1: {
        projects: {
          locations: {
            global: {
              interactions: () => Promise.resolve(answer),
            },
          },
        },
      },
    } as unknown as InstantiatedProvider;

    const exit = await runEndpoint(
      "google",
      [
        "v1.projects.locations.global.interactions",
        "--method",
        "POST",
        "--project",
        "test-proj",
        "--data",
        JSON.stringify({ model: "lyria-3-pro-preview", input: "ambient" }),
        "--output-dir",
        dir,
        "--json",
      ],
      { out: (text) => out.push(text), err: (text) => err.push(text) },
      {
        env: { HOME, GOOGLE_API_KEY: "google-test" },
        stdoutIsTTY: false,
        instantiate: () => Promise.resolve(google),
      }
    );

    expect(err).toEqual([]);
    expect(exit).toBe(0);
    expect(out.join("\n")).not.toContain(IMAGE_BASE64);
    const files = readdirSync(dir);
    expect(files).toHaveLength(1);
    const savedTo = join(dir, files[0]);
    expect(savedTo).toMatch(/\.mp3$/);
    expect(readFileSync(savedTo)).toEqual(IMAGE);
    const parsed = JSON.parse(out[0]) as { data: InteractionsAnswer };
    expect(parsed.data.steps[0].signature).toBe(signature);
    expect(parsed.data.steps[1].content[0]).toEqual({
      type: "audio",
      mime_type: "audio/mpeg",
      data: IMAGE_SUMMARY,
      data_savedTo: savedTo,
      data_bytes: IMAGE.byteLength,
    });
  });
});

describe("ElevenLabs audio_base64 (speech/dialogue with timestamps)", () => {
  interface SavedSpeech {
    audio_base64: string;
    audio_base64_savedTo: string;
    audio_base64_bytes: number;
    alignment: { characters: string[] };
  }

  it("saves root audio_base64 as MP3 by default", async () => {
    const dir = outputDir();
    const result = (await downloadUrlsInResult(
      {
        audio_base64: IMAGE_BASE64,
        alignment: { characters: ["h", "i"] },
      },
      dir,
      "elevenlabs__v1.textToDialogue.withTimestamps"
    )) as SavedSpeech;

    expect(result).toEqual({
      audio_base64: IMAGE_SUMMARY,
      audio_base64_savedTo: expect.stringMatching(/\.mp3$/),
      audio_base64_bytes: IMAGE.byteLength,
      alignment: { characters: ["h", "i"] },
    });
    expect(readFileSync(result.audio_base64_savedTo)).toEqual(IMAGE);
    expect(readdirSync(dir)).toHaveLength(1);
  });

  for (const [outputFormat, ext] of [
    ["pcm_16000", "pcm"],
    ["wav_44100", "wav"],
    ["opus_48000_128", "opus"],
    ["ulaw_8000", "ulaw"],
    ["mp3_44100_128", "mp3"],
  ]) {
    it(`uses outputFormat ${outputFormat} to save as .${ext}`, async () => {
      const dir = outputDir();
      const result = (await downloadUrlsInResult(
        { audio_base64: IMAGE_BASE64, alignment: null },
        dir,
        "elevenlabs__v1.textToSpeech.withTimestamps",
        { outputFormat }
      )) as SavedSpeech;

      expect(result.audio_base64).toBe(IMAGE_SUMMARY);
      expect(result.audio_base64_savedTo).toMatch(new RegExp(`\\.${ext}$`));
      expect(result.audio_base64_bytes).toBe(IMAGE.byteLength);
      expect(readFileSync(result.audio_base64_savedTo)).toEqual(IMAGE);
    });
  }

  it("saves every streamed chunk without overwriting", async () => {
    const other = Buffer.from("second audio chunk");
    const dir = outputDir();
    const result = (await downloadUrlsInResult(
      [
        { audio_base64: IMAGE_BASE64, alignment: null },
        { audio_base64: other.toString("base64"), alignment: null },
      ],
      dir,
      "elevenlabs__v1.textToSpeech.stream.withTimestamps",
      { outputFormat: "wav_44100" }
    )) as SavedSpeech[];

    expect(result).toEqual([
      {
        audio_base64: IMAGE_SUMMARY,
        audio_base64_savedTo: expect.stringMatching(/-1\.wav$/),
        audio_base64_bytes: IMAGE.byteLength,
        alignment: null,
      },
      {
        audio_base64: `<saved: ${other.byteLength} bytes>`,
        audio_base64_savedTo: expect.stringMatching(/-2\.wav$/),
        audio_base64_bytes: other.byteLength,
        alignment: null,
      },
    ]);
    expect(readFileSync(result[0].audio_base64_savedTo)).toEqual(IMAGE);
    expect(readFileSync(result[1].audio_base64_savedTo)).toEqual(other);
  });

  it("passes request output_format through the CLI for ElevenLabs timestamps", async () => {
    const dir = outputDir();
    const out: string[] = [];
    const err: string[] = [];
    const elevenlabs = {
      v1: {
        textToSpeech: {
          withTimestamps: () =>
            Promise.resolve({
              audio_base64: IMAGE_BASE64,
              alignment: { characters: ["h", "i"] },
              normalized_alignment: null,
            }),
        },
      },
    } as unknown as InstantiatedProvider;

    const exit = await runEndpoint(
      "elevenlabs",
      [
        "v1.textToSpeech.withTimestamps",
        "--voiceId",
        "21m00Tcm4TlvDq8ikWAM",
        "--data",
        JSON.stringify({ text: "hi", output_format: "pcm_16000" }),
        "--output-dir",
        dir,
        "--json",
      ],
      { out: (text) => out.push(text), err: (text) => err.push(text) },
      {
        env: { HOME, ELEVENLABS_API_KEY: "elevenlabs-test" },
        stdoutIsTTY: false,
        instantiate: () => Promise.resolve(elevenlabs),
      }
    );

    expect(err).toEqual([]);
    expect(exit).toBe(0);
    expect(out.join("\n")).not.toContain(IMAGE_BASE64);
    const files = readdirSync(dir);
    expect(files).toHaveLength(1);
    const savedTo = join(dir, files[0]);
    expect(savedTo).toMatch(/\.pcm$/);
    expect(readFileSync(savedTo)).toEqual(IMAGE);
    expect(JSON.parse(out[0])).toHaveProperty("data", {
      audio_base64: IMAGE_SUMMARY,
      audio_base64_savedTo: savedTo,
      audio_base64_bytes: IMAGE.byteLength,
      alignment: { characters: ["h", "i"] },
      normalized_alignment: null,
    });
  });
});

describe("ElevenLabs previews[].audio_base_64 (voice design and remix)", () => {
  interface SavedPreview {
    audio_base_64: string;
    audio_base_64_savedTo?: string;
    audio_base_64_bytes?: number;
    generated_voice_id: string;
    media_type: string;
  }

  it("saves each preview typed by its media_type", async () => {
    const other = Buffer.from("second voice preview");
    const dir = outputDir();
    const result = (await downloadUrlsInResult(
      {
        previews: [
          {
            audio_base_64: IMAGE_BASE64,
            generated_voice_id: "voice-1",
            media_type: "audio/mpeg",
          },
          {
            audio_base_64: other.toString("base64"),
            generated_voice_id: "voice-2",
            media_type: "audio/wav",
          },
        ],
        text: "Hello there.",
      },
      dir,
      "elevenlabs__v1.textToVoice.design"
    )) as { previews: SavedPreview[]; text: string };

    expect(result).toEqual({
      previews: [
        {
          audio_base_64: IMAGE_SUMMARY,
          audio_base_64_savedTo: expect.stringMatching(/-1\.mp3$/),
          audio_base_64_bytes: IMAGE.byteLength,
          generated_voice_id: "voice-1",
          media_type: "audio/mpeg",
        },
        {
          audio_base_64: `<saved: ${other.byteLength} bytes>`,
          audio_base_64_savedTo: expect.stringMatching(/-2\.wav$/),
          audio_base_64_bytes: other.byteLength,
          generated_voice_id: "voice-2",
          media_type: "audio/wav",
        },
      ],
      text: "Hello there.",
    });
    expect(readFileSync(result.previews[0].audio_base_64_savedTo!)).toEqual(
      IMAGE
    );
    expect(readFileSync(result.previews[1].audio_base_64_savedTo!)).toEqual(
      other
    );
  });

  it("leaves empty audio_base_64 strings untouched", async () => {
    const dir = outputDir();
    const answer = {
      previews: [
        {
          audio_base_64: "",
          generated_voice_id: "voice-empty",
          media_type: "audio/mpeg",
        },
      ],
    };

    expect(
      await downloadUrlsInResult(
        answer,
        dir,
        "elevenlabs__v1.textToVoice.design"
      )
    ).toEqual(answer);
    expect(readdirSync(dir)).toEqual([]);
  });
});

// ac-24zt0r: KIE returns finished media as `resultUrls`, a list of links, and
// again inside `resultJson`, a JSON string; WaveSpeed returns it as `outputs`.
// Neither shape was walked, so the links were printed and nothing was saved.
describe("a list of result links", () => {
  for (const key of ["resultUrls", "outputs"]) {
    it(`saves every link under ${key}, in order`, async () => {
      const links = [`${base}/one.png`, `${base}/two.png`];

      const result = (await downloadUrlsInResult(
        { data: { [key]: links } },
        outputDir(),
        "test__list"
      )) as { data: Record<string, string[]> };

      expect(result.data).toEqual({
        [key]: links,
        [`${key}_savedTo`]: [
          expect.stringMatching(/-1\.png$/),
          expect.stringMatching(/-2\.png$/),
        ],
      });
      expect(
        result.data[`${key}_savedTo`].map((path) => [...readFileSync(path)])
      ).toEqual([[1], [2]]);
    });
  }

  it("keeps the place of a web page, a failed link and other values", async () => {
    const dir = outputDir();

    const result = await downloadUrlsInResult(
      {
        outputs: [`${base}/page`, "a caption", `${base}/gone`, `${base}/clip`],
      },
      dir,
      "test__list"
    );

    expect(result).toHaveProperty("outputs_savedTo", [
      null,
      null,
      `error: HTTP 404 fetching ${base}/gone`,
      expect.stringMatching(/\.bin$/),
    ]);
    expect(readdirSync(dir)).toHaveLength(1);
  });

  it("comes back as sent when every link is a web page or there is none", async () => {
    const dir = outputDir();
    const answer = {
      page: { outputs: [`${base}/page`] },
      json: { resultJson: JSON.stringify({ resultUrls: [`${base}/page`] }) },
      waiting: { outputs: [], resultJson: "" },
      broken: { resultJson: `{"resultUrls":["${base}/one.png"` },
      objects: { outputs: [{ type: "text", text: "hello" }] },
    };

    expect(await downloadUrlsInResult(answer, dir, "test__list")).toEqual(
      answer
    );
    expect(requested).toEqual(["/page"]);
    expect(readdirSync(dir)).toEqual([]);
  });

  it("is not fetched from an upload ticket", async () => {
    const dir = outputDir();
    const links = [`${base}/one.png`];
    const ticket = { upload_url: `${base}/put`, resultUrls: links };
    const answer = {
      ticket: { ...ticket, resultJson: JSON.stringify({ resultUrls: links }) },
      nested: { resultJson: JSON.stringify(ticket) },
    };

    expect(await downloadUrlsInResult(answer, dir, "test__list")).toEqual(
      answer
    );
    expect(requested).toEqual([]);
    expect(readdirSync(dir)).toEqual([]);
  });
});

describe("a result held as a JSON string", () => {
  it("leaves unconfirmed KIE outputs and Suno streams alone", async () => {
    const response = {
      resultUrl: `${base}/clip`,
      originUrls: [`${base}/clip`],
      fullResultUrls: [`${base}/clip`],
      imageUrls: [`${base}/one.png`],
      resultImageUrl: `${base}/two.png`,
      stream_audio_url: `${base}/stream`,
    };
    const answer = { response, resultJson: JSON.stringify(response) };

    expect(
      await downloadUrlsInResult(answer, outputDir(), "test__kie")
    ).toEqual(answer);
    expect(requested).toEqual([]);
  });

  it("stays as sent and lists one path per distinct link", async () => {
    const resultJson = JSON.stringify({
      data: [{ audio_url: `${base}/clip`, image_url: `${base}/one.png` }],
      resultUrls: [`${base}/one.png`, `${base}/two.png`],
    });
    // KIE echoes the request as a JSON string too; its links are inputs.
    const param = JSON.stringify({ image_url: `${base}/three.png` });

    const result = (await downloadUrlsInResult(
      { param, resultJson },
      outputDir(),
      "test__json"
    )) as { resultJson_savedTo: string[] };

    expect(result).toEqual({
      param,
      resultJson,
      resultJson_savedTo: [
        expect.stringMatching(/-1\.bin$/),
        expect.stringMatching(/-2\.png$/),
        expect.stringMatching(/-3\.png$/),
      ],
    });
    expect(
      result.resultJson_savedTo.map((path) => [...readFileSync(path)])
    ).toEqual([[4, 5, 6], [1], [2]]);
    expect(requested.sort()).toEqual(["/clip", "/one.png", "/two.png"]);
  });
});

describe("a finished task read through the CLI", () => {
  interface RecordedEntry {
    request: { url: string };
    response: { content: { text: string } };
  }

  /** Runs the CLI with the real provider, over the recorded exchange `finished` accepts. */
  async function replay(
    recording: string,
    finished: (data: Record<string, unknown>) => boolean,
    [provider, dotPath, ...flags]: [string, string, ...string[]]
  ): Promise<{
    recorded: Record<string, unknown>;
    printed: Record<string, unknown>;
    dir: string;
    downloaded: string[];
  }> {
    const har = JSON.parse(
      readFileSync(join("tests/recordings", recording, "recording.har"), "utf8")
    ) as { log: { entries: RecordedEntry[] } };
    const entry = har.log.entries.find(({ response }) => {
      const body = JSON.parse(response.content.text) as {
        data?: Record<string, unknown>;
      };
      return body.data !== undefined && finished(body.data);
    });
    if (!entry) throw new Error(`no finished task in ${recording}`);

    // The credential check reads `env`; the provider loader reads the process.
    const envVar = `${provider.toUpperCase()}_API_KEY`;
    vi.stubEnv(envVar, "test-key");
    const downloaded: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = input instanceof Request ? input.url : String(input);
      if (url === entry.request.url) {
        return new Response(entry.response.content.text, {
          headers: { "content-type": "application/json" },
        });
      }
      downloaded.push(url);
      return new Response(url, { headers: { "content-type": "image/png" } });
    });
    const dir = outputDir();
    const out: string[] = [];
    const err: string[] = [];

    const exit = await runEndpoint(
      provider,
      [dotPath, ...flags, "--output-dir", dir, "--json", "--quiet"],
      { out: (text) => out.push(text), err: (text) => err.push(text) },
      { env: { HOME, [envVar]: "test-key" }, stdoutIsTTY: false }
    );

    expect(err).toEqual([]);
    expect(exit).toBe(0);
    return {
      recorded: JSON.parse(entry.response.content.text),
      printed: JSON.parse(out[0]),
      dir,
      downloaded,
    };
  }

  /** The link each saved file came from: every download answers its own URL. */
  function sources(paths: string[]): string[] {
    return paths.map((path) => readFileSync(path, "utf8"));
  }

  it("saves each KIE resultUrls file once and reports it wherever it is linked", async () => {
    const { recorded, printed, dir, downloaded } = await replay(
      "kie_2079838932/seedream-5-5-layer-decomposition_3133817169",
      (data) => data.state === "success",
      [
        "kie",
        "api.v1.jobs.recordInfo",
        "--taskId",
        "ddd95074ec8264624aace805c1435993",
      ]
    );
    interface Answer {
      data: {
        resultJson: string;
        resultJson_savedTo: string[];
        response: {
          resultUrls: string[];
          resultUrls_savedTo: string[];
          resultObject: {
            layers_data: Array<{ url: string; url_savedTo: string }>;
          };
        };
      };
    }
    const { data } = printed as unknown as Answer;
    const { resultUrls, resultUrls_savedTo, resultObject } = data.response;

    expect(resultUrls).toHaveLength(2);
    expect(downloaded).toHaveLength(2);
    expect(readdirSync(dir)).toHaveLength(2);
    expect(sources(resultUrls_savedTo)).toEqual(resultUrls);
    expect(data.resultJson_savedTo).toEqual(resultUrls_savedTo);
    expect(resultObject.layers_data.map((layer) => layer.url_savedTo)).toEqual(
      resultUrls_savedTo
    );
    expect(printed).toMatchObject(recorded);
  });

  // The segment-edit recording has three successful polls. The segment-map
  // step supplies the masks for the edit. The older lifecycle recording
  // carries them only in resultJson.
  it.each([
    {
      recording: "grok-imagine-image-2-segment-edit_1829777927",
      taskId: "307f3813e6f11f5c709c2880945d8bdd",
      count: 10,
    },
    {
      recording: "grok-imagine-image-2-segment-map-image-url_4225565567",
      taskId: "a2714c68328b3780918a2592ed4f42c0",
      count: 36,
    },
    {
      recording: "grok-imagine-image-2-lifecycle_1692809741",
      taskId: "6251dd4cb45cc605f964799d9aa15c33",
      count: 9,
    },
  ])(
    "saves each KIE maskUrl once in $recording",
    async ({ recording, taskId, count }) => {
      const { recorded, printed, dir, downloaded } = await replay(
        `kie_2079838932/${recording}`,
        (data) => data.state === "success" && data.taskId === taskId,
        ["kie", "api.v1.jobs.recordInfo", "--taskId", taskId]
      );
      const { data } = printed as {
        data: {
          resultJson: string;
          resultJson_savedTo: string[];
          response?: unknown;
        };
      };
      const { resultObject } = JSON.parse(data.resultJson) as {
        resultObject: { segments: Array<{ maskUrl: string }> };
      };
      const links = resultObject.segments.map((segment) => segment.maskUrl);

      expect(printed).toMatchObject(recorded);
      expect(links).toHaveLength(count);
      expect(downloaded).toEqual(links);
      expect(readdirSync(dir)).toHaveLength(count);
      expect(sources(data.resultJson_savedTo)).toEqual(links);
      if (data.response) {
        expect(data.response).toMatchObject({
          resultObject: {
            segments: data.resultJson_savedTo.map((maskUrl_savedTo) => ({
              maskUrl_savedTo,
            })),
          },
        });
      }
    }
  );

  it("saves each WaveSpeed output in order", async () => {
    const { recorded, printed, dir, downloaded } = await replay(
      "wavespeed_3761835615/google-nano-banana-3-layer-decomposition_1307238209",
      (data) => data.status === "completed",
      [
        "wavespeed",
        "api.v3.predictions.result",
        "--id",
        "eb33365bcd1e491f894233474dd5c78e",
      ]
    );
    const { data } = printed as {
      data: { outputs: string[]; outputs_savedTo: string[] };
    };

    expect(data.outputs).toHaveLength(4);
    expect(downloaded).toEqual(data.outputs);
    expect(readdirSync(dir)).toHaveLength(4);
    expect(sources(data.outputs_savedTo)).toEqual(data.outputs);
    expect(printed).toMatchObject(recorded);
  });
});
