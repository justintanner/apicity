// Puts a trimmed clip on a temporary host just before a recording and prints
// what its TIKTOK_TRIMS entry needs (tests/tiktok-clip-helpers.ts).
//
//   pnpm exec tsx tests/tiktok-clip-upload.ts <trim.mp4> [litterbox|uguu|tflink]
//
// The link is public but unguessable and stops answering within hours (one
// hour on litterbox, the default), which is long enough for a provider to
// fetch it during `dev:record`. The file is sent as `clip.mp4`: nothing about
// the post, the project or the operator goes to the host.
//
// The trim itself stays outside the repository: tiktok-clip-trim.sh refuses
// to write one inside it.

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

import {
  createFreeMediaUpload,
  uploadToAnyHost,
  type FreeMediaUploadHost,
} from "../packages/provider/free-media-upload/src/index";

const HOSTS: readonly FreeMediaUploadHost[] = ["litterbox", "uguu", "tflink"];

/** The name the host sees: generic on purpose. */
const UPLOAD_NAME = "clip.mp4";

const UPLOAD_TIMEOUT_MS = 120_000;

export interface TrimUpload {
  readonly bytes: number;
  readonly sha256: string;
  readonly url: string;
  readonly uploadedAt: string;
}

function sha256(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function isHost(value: string): value is FreeMediaUploadHost {
  return HOSTS.some((host) => host === value);
}

function parseHost(value: string | undefined): FreeMediaUploadHost {
  if (value === undefined) return "litterbox";
  if (isHost(value)) return value;
  throw new Error(`unknown host ${value}: use one of ${HOSTS.join(", ")}`);
}

/** Fetches the link the way a provider will and returns the body's hash. */
async function fetchedSha256(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return sha256(new Uint8Array(await res.arrayBuffer()));
}

export async function uploadTrim(
  file: string,
  host: FreeMediaUploadHost
): Promise<TrimUpload> {
  const bytes = readFileSync(file);
  const expected = sha256(bytes);
  const url = await uploadToAnyHost(
    createFreeMediaUpload({ timeout: UPLOAD_TIMEOUT_MS }),
    {
      file: new Blob([bytes], { type: "video/mp4" }),
      filename: UPLOAD_NAME,
      hosts: [host],
      time: "1h",
    }
  );
  const uploadedAt = new Date().toISOString();

  const fetched = await fetchedSha256(url.trim());
  if (fetched !== expected) {
    throw new Error(`${url} serves other bytes: ${fetched}, not ${expected}`);
  }
  return { bytes: bytes.length, sha256: expected, url: url.trim(), uploadedAt };
}

async function main(args: readonly string[]): Promise<void> {
  const [file, host] = args;
  if (file === undefined || args.length > 2) {
    throw new Error(
      `usage: tsx tests/tiktok-clip-upload.ts <trim.mp4> [${HOSTS.join("|")}]`
    );
  }
  const upload = await uploadTrim(file, parseHost(host));
  console.log(JSON.stringify(upload, null, 2));
}

const invokedPath = process.argv[1] ? pathToFileURL(process.argv[1]).href : "";

if (import.meta.url === invokedPath) {
  main(process.argv.slice(2)).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
