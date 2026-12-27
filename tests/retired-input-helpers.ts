import { mkdirSync, renameSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

// The cat is leaving the repository (operator, 2026-12-27, ac-yvec0c): the
// pictures and clips that older tests sent to a provider. A test that read
// one asks here for it instead, and that fences the test: outside replay this
// throws, because a test that is recorded again moves to a street scene first
// (tests/street-scene-helpers.ts, tests/tiktok-clip-helpers.ts). No new test
// may ask: tests/unit/retired-input-helpers.test.ts lists the files that do.
//
// What a test gets depends on how its recording is keyed.
//
//   A deleted file: a stand-in of the same length, every byte zero.
//     Its tests upload the file, or replay without matching the body, so no
//     recording depends on the bytes and a size a test asserts still holds.
//
//   A file still on disk: the file itself.
//     Its tests put the bytes in a JSON body. The harness keys such a
//     recording to a hash of the whole body and stores a placeholder in place
//     of the data, so the bytes can be neither replaced nor recovered. The
//     file is deleted when the tests keyed to it have been recorded again.

export interface RetiredInput {
  /** Length of the file, and of its stand-in once it is deleted. */
  readonly bytes: number;
  /** The file's bytes, to tell which one an old upload receipt names. */
  readonly sha256: string;
  /** What it shows, for reading a recording that used it. */
  readonly shows: string;
  /**
   * False while committed recordings are keyed to these exact bytes: the file
   * stays under tests/fixtures until their tests are recorded again.
   */
  readonly deleted: boolean;
}

/** Keyed by the path the file has, or had, under tests/fixtures. */
export const RETIRED_INPUTS = {
  "legacy/cat1.jpg": {
    bytes: 83558,
    sha256: "561dbe5dcd0c931cd3b41705ebe00df9181560967cea8b17128373a06ab911a3",
    shows: "A cat, the first input image until 2026-10-27.",
    deleted: false,
  },
  "legacy/2026-12/cat1.jpg": {
    bytes: 370463,
    sha256: "7a89a7456b686a39e6668c086da8b0e0fa32fb69a5cbd59efb7784e5d490f66d",
    shows: "A cat, 768x1024, the input image until 2026-12-25.",
    deleted: false,
  },
  "legacy/2026-12/cat2.jpg": {
    bytes: 370463,
    sha256: "7a89a7456b686a39e6668c086da8b0e0fa32fb69a5cbd59efb7784e5d490f66d",
    shows: "The same bytes as legacy/2026-12/cat1.jpg, until 2026-12-25.",
    deleted: true,
  },
  "cat1-kling-o3-3s.mp4": {
    bytes: 215071,
    sha256: "b966e1aedaebffaf39bbfd8a6a6c7d11a14f068c4776838cff986cea8d85357b",
    shows: "The cat of cat1.jpg animated for 3.0 s, the input clip.",
    deleted: false,
  },
  "jump.mp4": {
    bytes: 1318021,
    sha256: "6f1e2c3db9b8ebe3977322d40b425549e0ca3304a61615e3a30dbac1651808b1",
    shows: "A white cat jumping at a table, 8.04 s at 848x480.",
    deleted: true,
  },
} as const satisfies Record<string, RetiredInput>;

export type RetiredInputId = keyof typeof RETIRED_INPUTS;

const FIXTURES_DIR = path.resolve(import.meta.dirname, "fixtures");

const STAND_IN_DIR = path.join(tmpdir(), "apicity-retired-inputs");

/** The modes in which nothing a test builds from a retired input is sent. */
const REPLAY_MODES = new Set(["replay", "record-missing"]);

export function isRetiredInput(relative: string): relative is RetiredInputId {
  return Object.hasOwn(RETIRED_INPUTS, relative);
}

function assertReplay(id: RetiredInputId): void {
  const mode = process.env.POLLY_MODE ?? "replay";
  if (REPLAY_MODES.has(mode)) return;
  throw new Error(
    `tests/fixtures/${id} is a retired input, for replay only: in ` +
      `POLLY_MODE=${mode} it would be sent to the provider. Move this test ` +
      `to a street scene (tests/street-scene-helpers.ts) before recording it.`
  );
}

function hasLength(file: string, bytes: number): boolean {
  const stat = statSync(file, { throwIfNoEntry: false });
  return stat !== undefined && stat.size === bytes;
}

/** Writes through a rename, so a parallel worker never reads a short file. */
function writeStandIn(file: string, bytes: number): void {
  mkdirSync(path.dirname(file), { recursive: true });
  const partial = `${file}.${process.pid}.partial`;
  writeFileSync(partial, Buffer.alloc(bytes));
  renameSync(partial, file);
}

/** A file outside the repository of the given length, every byte zero. */
function standInPath(id: RetiredInputId, bytes: number): string {
  const file = path.join(STAND_IN_DIR, id.replaceAll("/", "__"));
  if (!hasLength(file, bytes)) writeStandIn(file, bytes);
  return file;
}

/**
 * The path a test reads a retired input from: the file while it is still on
 * disk, a stand-in once it is deleted. Throws outside replay.
 */
export function retiredInputPath(id: RetiredInputId): string {
  assertReplay(id);
  const { bytes, deleted } = RETIRED_INPUTS[id];
  if (!deleted) return path.join(FIXTURES_DIR, id);
  return standInPath(id, bytes);
}

/**
 * For a helper that takes a file name under tests/fixtures: a retired input
 * as `retiredInputPath` gives it, or the path of any other file.
 */
export function fixtureInputPath(relative: string): string {
  if (isRetiredInput(relative)) return retiredInputPath(relative);
  return path.join(FIXTURES_DIR, relative);
}
