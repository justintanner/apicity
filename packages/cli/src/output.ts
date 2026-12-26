import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

const URL_KEYS = new Set([
  "url",
  "downloadUrl",
  "download_url",
  "audio_url",
  "audioUrl",
  "video_url",
  "videoUrl",
  "image_url",
  "imageUrl",
  "fileUrl",
  "file_url",
  "maskUrl",
]);

// Leave out these KIE keys until a recorded task shows a distinct output.
// resultUrl (Veo 1080p) has no recorded result.
// originUrls (Veo) may duplicate a clip already in resultUrls.
// fullResultUrls (Veo) may be another version of a clip in resultUrls.
// imageUrls (Veo 4K) has no recorded result and can also name inputs.
// resultImageUrl (Flux Kontext) has no recorded result.
// stream_audio_url (Suno) streams the same song as audio_url.

/**
 * Keys that hold a list of links to finished media: `resultUrls` (KIE) and
 * `outputs` (WaveSpeed predictions). Request echoes such as `image_urls` and
 * `images` are lists of the caller's own inputs, so they are left out.
 */
const URL_LIST_KEYS = new Set(["resultUrls", "outputs"]);

/**
 * Keys that hold a task's result as a JSON string: `resultJson` (KIE). KIE's
 * `param` and `paramJson` are JSON strings too, but they echo the request.
 */
const JSON_RESULT_KEYS = new Set(["resultJson"]);

/**
 * The keys that mark an upload ticket. fal's `storage.upload.initiate`
 * answers `{ file_url, upload_url }`, and nothing exists at that `file_url`
 * until the caller PUTs the bytes to `upload_url` — fal's CDN holds a GET on
 * it open without answering. So an object carrying one of these is returned
 * as sent, and none of its URLs is fetched.
 */
const UPLOAD_TARGET_KEYS = ["upload_url", "uploadUrl"];

/**
 * Content types that mark a web page, not a file. A `url` can be a link to
 * read: an OpenAI web-search citation, a docs link in an ElevenLabs answer, a
 * TikTok video or an X search. Its download stops once the headers arrive and
 * the URL comes back as sent. Every other type is saved, because fal returns
 * captions, configs and 3D models under `url` as `text/plain`,
 * `application/json` and `model/*`.
 */
const PAGE_CONTENT_TYPES = new Set(["text/html", "application/xhtml+xml"]);

/**
 * How long one download may go without progress — no response headers yet,
 * or no body bytes since the last chunk — before it is abandoned and reported
 * in its `_savedTo` sibling. It measures silence, not total time, so a large
 * file that keeps arriving is never cut off.
 */
export const DOWNLOAD_STALL_TIMEOUT_MS = 60_000;

export interface DownloadOptions {
  /** Overrides {@link DOWNLOAD_STALL_TIMEOUT_MS}. */
  stallTimeoutMs?: number;
  /** Optional OAuth2 Bearer token used when fetching `gs://` URIs via GCS JSON API. */
  gcsAuthToken?: string;
  /**
   * Format requested by the caller (such as ElevenLabs' `output_format`,
   * e.g. `"pcm_16000"` or `"wav_44100"`), used when an inline audio payload
   * carries no media type of its own.
   */
  outputFormat?: string;
}

const GCS_URI_KEYS = new Set(["gcsUri"]);
const INTERACTIONS_MEDIA_TYPES = new Set(["image", "video", "audio"]);
const AUDIO_BASE64_KEYS = new Set(["audio_base64", "audio_base_64"]);

const EXT_BY_HINT: Array<[RegExp, string]> = [
  [/(speech|tts|audio|voice|sound|stt|transcrib|translat)/i, "mp3"],
  [/video/i, "mp4"],
  [/image/i, "png"],
];

export function guessExtension(dotPath: string): string {
  for (const [re, ext] of EXT_BY_HINT) if (re.test(dotPath)) return ext;
  return "bin";
}

export async function writeBinary(
  buf: ArrayBuffer | Uint8Array | Buffer,
  baseName: string,
  outDir: string
): Promise<{ savedTo: string; bytes: number }> {
  const absDir = resolve(outDir);
  await mkdir(absDir, { recursive: true });
  const safeName = baseName.replace(/[^A-Za-z0-9._-]/g, "_");
  const file = join(absDir, safeName);
  const bytes = toBuffer(buf);
  await writeFile(file, bytes);
  return { savedTo: file, bytes: bytes.byteLength };
}

function toBuffer(buf: ArrayBuffer | Uint8Array | Buffer): Buffer {
  if (Buffer.isBuffer(buf)) return buf;
  if (buf instanceof Uint8Array) return Buffer.from(buf);
  return Buffer.from(new Uint8Array(buf as ArrayBuffer));
}

export function isBinary(value: unknown): value is ArrayBuffer | Uint8Array {
  return value instanceof ArrayBuffer || value instanceof Uint8Array;
}

/** Inline base64 media found by the walk, with the extension it saves under. */
interface Base64Media {
  parent: Record<string, unknown>;
  key: string;
  data: string;
  ext: string;
}

/**
 * The inline base64 media `key` holds on `parent`, or `null`:
 *
 * - `bytesBase64Encoded` (Vertex AI), typed by the `mimeType` beside it.
 * - `inlineData: { mimeType, data }` (Gemini `generateContent`). The base64
 *   sits under `data`, a key envelopes and list responses also use, so the
 *   `inlineData` object is matched rather than the key.
 * - `{ type: "image" | "video" | "audio", mime_type, data }` (Gemini
 *   Interactions `steps[].content[]`), requiring both a media `type` and a
 *   matching `image/`, `video/` or `audio/` `mime_type` so generic `data`
 *   strings stay untouched.
 * - `b64_json` (OpenAI Images), typed by {@link b64JsonExtension}.
 * - `audio_base64` (ElevenLabs speech/dialogue with timestamps) and
 *   `audio_base_64` (ElevenLabs voice design/remix previews), typed by
 *   {@link audioBase64Extension}.
 */
function findBase64Media(
  parent: Record<string, unknown>,
  key: string,
  value: unknown,
  ancestors: readonly Record<string, unknown>[],
  baseHint: string,
  outputFormat?: string
): Base64Media | null {
  if (key === "inlineData" && isRecord(value)) {
    const { data, mimeType } = value;
    if (!isFilledString(data) || typeof mimeType !== "string") return null;
    const ext = extFromContentType(mimeType) ?? guessExtension(baseHint);
    return { parent: value, key: "data", data, ext };
  }
  if (!isFilledString(value)) return null;
  if (key === "data" && isInteractionsMedia(parent)) {
    const ext = extFromMimeField(parent.mime_type);
    if (ext !== null) return { parent, key, data: value, ext };
  }
  if (key === "bytesBase64Encoded") {
    const ext = extFromMimeField(parent.mimeType) ?? guessExtension(baseHint);
    return { parent, key, data: value, ext };
  }
  if (key === "b64_json") {
    const ext = b64JsonExtension(parent, ancestors, baseHint);
    return { parent, key, data: value, ext };
  }
  if (AUDIO_BASE64_KEYS.has(key)) {
    const ext = audioBase64Extension(parent, ancestors, outputFormat);
    return { parent, key, data: value, ext };
  }
  return null;
}

function isInteractionsMedia(node: Record<string, unknown>): boolean {
  return (
    typeof node.type === "string" &&
    INTERACTIONS_MEDIA_TYPES.has(node.type) &&
    typeof node.mime_type === "string" &&
    /^(image|video|audio)\//i.test(node.mime_type.trim())
  );
}

/**
 * ElevenLabs voice design/remix previews carry `media_type` beside
 * `audio_base_64`; speech and dialogue with timestamps put `audio_base64` on
 * the response with no media type, so its format comes from the request's
 * `output_format` (such as `pcm_16000` or `wav_44100`), falling back to
 * ElevenLabs' default MP3.
 */
function audioBase64Extension(
  item: Record<string, unknown>,
  ancestors: readonly Record<string, unknown>[],
  outputFormat?: string
): string {
  const fromMime =
    extFromMimeField(item.media_type) ??
    extFromMimeField(item.mime_type) ??
    extFromMimeField(item.mimeType);
  if (fromMime !== null) return fromMime;
  for (const node of [item, ...ancestors]) {
    const fromNode = extFromOutputFormat(node.output_format);
    if (fromNode !== null) return fromNode;
  }
  return extFromOutputFormat(outputFormat) ?? "mp3";
}

/**
 * Extract a file extension from a format string such as `"mp3_44100_128"`,
 * `"pcm_16000"`, `"wav_44100"`, `"webp"`, or a media type like `"audio/mpeg"`.
 */
export function extFromOutputFormat(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  const fromMime = extFromContentType(trimmed);
  if (fromMime !== null) return fromMime;
  const match = /^([a-z0-9]+)(?:_[a-z0-9_]+)?$/i.exec(trimmed);
  return match ? match[1].toLowerCase() : null;
}

/**
 * OpenAI states the format once, as `output_format` on the response root; xAI
 * puts a `mime_type` on each item instead. With neither, the endpoint decides
 * (Nunchux `v1.videos.generations` returns MP4s under `b64_json`), and then
 * OpenAI's default, PNG.
 */
function b64JsonExtension(
  item: Record<string, unknown>,
  ancestors: readonly Record<string, unknown>[],
  baseHint: string
): string {
  const format = [item, ...ancestors]
    .map((node) => node.output_format)
    .find((value) => typeof value === "string" && /^[a-z0-9]+$/i.test(value));
  if (typeof format === "string") return format.toLowerCase();
  const fromMime = extFromMimeField(item.mime_type);
  if (fromMime !== null) return fromMime;
  const guessed = guessExtension(baseHint);
  return guessed === "bin" ? "png" : guessed;
}

/**
 * The media links inside a JSON string, each once, in the order they appear.
 * Its keys follow the same rules as the result's own.
 */
function linksInJson(text: string): string[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return [];
  }
  const links = new Set<string>();
  walk(parsed, (parent, key, value) => {
    if (isUploadTicket(parent)) return;
    if (URL_KEYS.has(key) && isHttpUrl(value)) links.add(value);
    if (URL_LIST_KEYS.has(key) && Array.isArray(value)) {
      for (const item of value) if (isHttpUrl(item)) links.add(item);
    }
  });
  return [...links];
}

/**
 * Walk a JSON-shaped result, find URL strings under known keys (and under
 * Gemini's `fileData.fileUri`), inline base64 media (see
 * {@link findBase64Media}), and GCS URIs under `gcsUri`, and persist each into
 * outDir. Returns a deep-cloned result with sibling `_savedTo` keys inserted
 * next to the original fields (replacing inline base64 payloads with a compact
 * `<saved: N bytes>` summary once written). A key that holds several links (see
 * `URL_LIST_KEYS` and `JSON_RESULT_KEYS`) gets a list of paths in the order of
 * its links, with `null` for an item that was not saved. A link the result
 * repeats is fetched once and reported everywhere it appears. Best-effort —
 * network, auth, write failures and stalls leave the original field untouched
 * and don't throw. An upload ticket's URLs are never fetched (see
 * `UPLOAD_TARGET_KEYS`), and a web page is not saved (see
 * `PAGE_CONTENT_TYPES`).
 */
export async function downloadUrlsInResult(
  result: unknown,
  outDir: string,
  baseHint: string,
  options: DownloadOptions = {}
): Promise<unknown> {
  const stallTimeoutMs = options.stallTimeoutMs ?? DOWNLOAD_STALL_TIMEOUT_MS;
  const cloned = deepClone(result);
  type PersistTask =
    | {
        kind: "http";
        url: string;
        /** The media type the result states, when it states one. */
        mimeType?: unknown;
        /** Writes the saved path, or the error, at each place the link is. */
        reports: Array<(savedTo: string) => void>;
      }
    | ({ kind: "base64" } & Base64Media)
    | {
        kind: "gcs";
        parent: Record<string, unknown>;
        key: string;
        gcsUri: string;
      };
  const found: PersistTask[] = [];
  const reportsByLink = new Map<string, Array<(savedTo: string) => void>>();
  const addLink = (
    url: string,
    report: (savedTo: string) => void,
    mimeType?: unknown
  ): void => {
    // The stated type names the file, so it is part of the link's identity.
    const id = JSON.stringify([url, mimeType]);
    const known = reportsByLink.get(id);
    if (known) {
      known.push(report);
      return;
    }
    const reports = [report];
    reportsByLink.set(id, reports);
    found.push({ kind: "http", url, mimeType, reports });
  };
  const addLinkList = (
    parent: Record<string, unknown>,
    key: string,
    items: readonly unknown[]
  ): void => {
    const paths: Array<string | null> = items.map(() => null);
    items.forEach((item, index) => {
      if (!isHttpUrl(item)) return;
      addLink(item, (savedTo) => {
        paths[index] = savedTo;
        parent[`${key}_savedTo`] = paths;
      });
    });
  };
  walk(cloned, (parent, key, value, ancestors) => {
    if (URL_KEYS.has(key) && isHttpUrl(value)) {
      if (isUploadTicket(parent)) return;
      addLink(value, (savedTo) => {
        parent[`${key}_savedTo`] = savedTo;
      });
      return;
    }
    if (URL_LIST_KEYS.has(key) && Array.isArray(value)) {
      if (!isUploadTicket(parent)) addLinkList(parent, key, value);
      return;
    }
    if (JSON_RESULT_KEYS.has(key) && isFilledString(value)) {
      if (!isUploadTicket(parent)) addLinkList(parent, key, linksInJson(value));
      return;
    }
    if (key === "fileData" && isRecord(value) && isHttpUrl(value.fileUri)) {
      addLink(
        value.fileUri,
        (savedTo) => {
          value.fileUri_savedTo = savedTo;
        },
        value.mimeType
      );
      return;
    }
    const media = findBase64Media(
      parent,
      key,
      value,
      ancestors,
      baseHint,
      options.outputFormat
    );
    if (media !== null) {
      found.push({ kind: "base64", ...media });
      return;
    }
    if (GCS_URI_KEYS.has(key) && isGcsUri(value)) {
      found.push({ kind: "gcs", parent, key, gcsUri: value });
    }
  });
  // The saves run at once, so their millisecond timestamps can match:
  // when there are several, each name also carries the item's number.
  await Promise.all(
    found.map((task, index) => {
      const suffix = found.length > 1 ? `-${index + 1}` : "";
      if (task.kind === "base64") {
        return saveBase64One(task.data, task.ext, baseHint, suffix, outDir)
          .then(({ savedTo, bytes }) => {
            task.parent[`${task.key}_savedTo`] = savedTo;
            task.parent[`${task.key}_bytes`] = bytes;
            task.parent[task.key] = `<saved: ${bytes} bytes>`;
          })
          .catch((err) => {
            task.parent[`${task.key}_savedTo`] =
              `error: ${(err as Error).message}`;
          });
      }
      if (task.kind === "gcs") {
        return downloadGcsOne(
          task.parent,
          task.gcsUri,
          baseHint,
          suffix,
          outDir,
          stallTimeoutMs,
          options.gcsAuthToken
        )
          .then((path) => {
            if (path !== null) task.parent[`${task.key}_savedTo`] = path;
          })
          .catch((err) => {
            task.parent[`${task.key}_savedTo`] =
              `error: ${(err as Error).message}`;
          });
      }
      return downloadOne(
        task.url,
        baseHint,
        suffix,
        outDir,
        stallTimeoutMs,
        task.mimeType
      )
        .catch((err) => `error: ${(err as Error).message}`)
        .then((savedTo) => {
          if (savedTo !== null)
            for (const report of task.reports) report(savedTo);
        });
    })
  );
  return cloned;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isFilledString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function isHttpUrl(value: unknown): value is string {
  return typeof value === "string" && /^https?:\/\//.test(value);
}

function isGcsUri(value: unknown): value is string {
  return typeof value === "string" && /^gs:\/\/[^/]+\/.+/.test(value);
}

function gcsUriToDownloadUrl(gcsUri: string): string {
  const withoutScheme = gcsUri.slice("gs://".length);
  const slash = withoutScheme.indexOf("/");
  const bucket = withoutScheme.slice(0, slash);
  const objectPath = withoutScheme.slice(slash + 1);
  return (
    `https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(bucket)}` +
    `/o/${encodeURIComponent(objectPath)}?alt=media`
  );
}

function extFromGcsUri(gcsUri: string): string | null {
  const withoutScheme = gcsUri.slice("gs://".length);
  const slash = withoutScheme.indexOf("/");
  if (slash < 0) return null;
  const path = withoutScheme.slice(slash + 1);
  const dot = path.lastIndexOf(".");
  if (dot < 0) return null;
  const ext = path.slice(dot + 1).toLowerCase();
  return /^[a-z0-9]{2,5}$/.test(ext) ? ext : null;
}

async function saveBase64One(
  data: string,
  ext: string,
  baseHint: string,
  suffix: string,
  outDir: string
): Promise<{ savedTo: string; bytes: number }> {
  const bytes = Buffer.from(data, "base64");
  const ts = new Date().toISOString().replace(/[:.]/g, "-");
  const baseName = `${baseHint}__${ts}${suffix}.${ext}`;
  return writeBinary(bytes, baseName, outDir);
}

async function downloadGcsOne(
  parent: Record<string, unknown>,
  gcsUri: string,
  baseHint: string,
  suffix: string,
  outDir: string,
  stallTimeoutMs: number,
  gcsAuthToken?: string
): Promise<string | null> {
  const url = gcsUriToDownloadUrl(gcsUri);
  const headers = gcsAuthToken
    ? { Authorization: `Bearer ${gcsAuthToken}` }
    : undefined;
  const body = await fetchBody(url, stallTimeoutMs, headers);
  if (body === null) return null;
  const { bytes, contentType } = body;
  const ext =
    extFromContentType(contentType) ??
    extFromMimeField(parent.mimeType) ??
    extFromGcsUri(gcsUri) ??
    "bin";
  const ts = new Date().toISOString().replace(/[:.]/g, "-");
  const baseName = `${baseHint}__${ts}${suffix}.${ext}`;
  const out = await writeBinary(bytes, baseName, outDir);
  return out.savedTo;
}

function isUploadTicket(node: Record<string, unknown>): boolean {
  return UPLOAD_TARGET_KEYS.some((key) => isHttpUrl(node[key]));
}

/** Resolves to the saved path, or `null` when the URL answered a web page. */
async function downloadOne(
  url: string,
  baseHint: string,
  suffix: string,
  outDir: string,
  stallTimeoutMs: number,
  mimeType?: unknown
): Promise<string | null> {
  const body = await fetchBody(url, stallTimeoutMs);
  if (body === null) return null;
  const { bytes, contentType } = body;
  const ext =
    extFromMimeField(mimeType) ??
    extFromContentType(contentType) ??
    extFromUrl(url) ??
    "bin";
  const ts = new Date().toISOString().replace(/[:.]/g, "-");
  const baseName = `${baseHint}__${ts}${suffix}.${ext}`;
  const out = await writeBinary(bytes, baseName, outDir);
  return out.savedTo;
}

/**
 * GET `url` and buffer its body, abandoning the transfer once it has gone
 * `stallTimeoutMs` without progress. The timer restarts when the headers
 * arrive and after every chunk. The stall message names no URL, so a signed
 * query string never reaches it. A web page resolves to `null` with its body
 * cancelled unread.
 */
async function fetchBody(
  url: string,
  stallTimeoutMs: number,
  headers?: Record<string, string>
): Promise<{ bytes: Buffer; contentType: string } | null> {
  const controller = new AbortController();
  let stalled = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const restartStallTimer = (): void => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      stalled = true;
      controller.abort();
    }, stallTimeoutMs);
  };

  restartStallTimer();
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      ...(headers ? { headers } : {}),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${url}`);
    const contentType = res.headers.get("content-type") ?? "";
    if (isPage(contentType)) {
      await res.body?.cancel();
      return null;
    }
    const chunks: Uint8Array[] = [];
    if (res.body) {
      const reader = res.body.getReader();
      for (;;) {
        restartStallTimer();
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
      }
    }
    return { bytes: Buffer.concat(chunks), contentType };
  } catch (err) {
    if (stalled) {
      throw new Error(`download stalled: no data for ${stallTimeoutMs} ms`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function isPage(contentType: string): boolean {
  return PAGE_CONTENT_TYPES.has(contentType.split(";")[0].trim().toLowerCase());
}

function extFromContentType(ct: string): string | null {
  const mime = ct.split(";")[0].trim().toLowerCase();
  if (mime === "audio/mpeg") return "mp3";
  if (mime === "application/pdf") return "pdf";
  if (
    mime.startsWith("image/") ||
    mime.startsWith("video/") ||
    mime.startsWith("audio/")
  ) {
    const sub = mime.slice(mime.indexOf("/") + 1);
    return sub.length > 0 ? sub : null;
  }
  return null;
}

function extFromMimeField(value: unknown): string | null {
  return typeof value === "string" ? extFromContentType(value) : null;
}

function extFromUrl(url: string): string | null {
  try {
    const path = new URL(url).pathname;
    const dot = path.lastIndexOf(".");
    if (dot < 0) return null;
    const ext = path.slice(dot + 1).toLowerCase();
    if (/^[a-z0-9]{2,5}$/.test(ext)) return ext;
    return null;
  } catch {
    return null;
  }
}

function deepClone<T>(value: T): T {
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value))
    return value.map((v) => deepClone(v)) as unknown as T;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out[k] = deepClone(v);
  }
  return out as unknown as T;
}

/** Visit every key of every object; `ancestors` are those above it, nearest first. */
function walk(
  node: unknown,
  visit: (
    parent: Record<string, unknown>,
    key: string,
    value: unknown,
    ancestors: readonly Record<string, unknown>[]
  ) => void,
  ancestors: readonly Record<string, unknown>[] = []
): void {
  if (Array.isArray(node)) {
    for (const item of node) walk(item, visit, ancestors);
    return;
  }
  if (!isRecord(node)) return;
  const inner = [node, ...ancestors];
  for (const [key, value] of Object.entries(node)) {
    visit(node, key, value, ancestors);
    walk(value, visit, inner);
  }
}
