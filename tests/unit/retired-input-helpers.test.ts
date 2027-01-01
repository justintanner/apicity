import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  fixtureInputPath,
  isRetiredInput,
  RETIRED_INPUTS,
  retiredInputPath,
  type RetiredInputId,
} from "../retired-input-helpers";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const FIXTURES_DIR = path.join(ROOT, "tests", "fixtures");
const TEST_DIRS = ["tests/integration", "tests/unit", "tests/functional"];
/** The tests of the two helpers, which name them without using a cassette. */
const SELVES = [
  "tests/unit/harness-stored-body.test.ts",
  "tests/unit/retired-input-helpers.test.ts",
];
const IDS = Object.keys(RETIRED_INPUTS) as RetiredInputId[];
const DELETED = IDS.filter((id) => RETIRED_INPUTS[id].deleted);
const ON_DISK = IDS.filter((id) => !RETIRED_INPUTS[id].deleted);
const MEDIA_FILE = /\.(jpe?g|png|webp|gif|mp4|mov|m4v|webm)$/i;
const ASKS_FOR_A_RETIRED_INPUT = 'from "../retired-input-helpers"';
const LOOKS_UP_BY_STORED_BODY = "setupPollyByStoredBody";

/**
 * The cat pictures and clips left under tests/fixtures. The last three went
 * when their recordings were keyed to the stored body (ac-vldugz), and none
 * comes back.
 */
const CATS_STILL_ON_DISK: string[] = [];

/**
 * The tests that ask for a retired input: the ones that read a cat file on
 * the day the cat was retired (ac-yvec0c). The list only shrinks. A test
 * leaves it when it is recorded again from a street scene, and no test joins
 * it: a new test takes its inputs from tests/street-scene-helpers.ts.
 */
const RETIRED_INPUT_TESTS = [
  "tests/integration/alibaba-uploads-policy.test.ts",
  "tests/integration/alibaba-wan-i2v.test.ts",
  "tests/integration/fal-alibaba-happy-horse-image-to-video.test.ts",
  "tests/integration/fal-alibaba-happy-horse-reference-to-video.test.ts",
  "tests/integration/fal-alibaba-happy-horse-video-edit.test.ts",
  "tests/integration/fal-alibaba-happy-wan-edit-video.test.ts",
  "tests/integration/fal-alibaba-happy-wan-extend-video.test.ts",
  "tests/integration/fal-alibaba-happy-wan-image-to-video.test.ts",
  "tests/integration/fal-alibaba-happy-wan-prime-edit-video.test.ts",
  "tests/integration/fal-alibaba-happy-wan-prime-extend-video.test.ts",
  "tests/integration/fal-alibaba-happy-wan-prime-image-to-video.test.ts",
  "tests/integration/fal-alibaba-happy-wan-us-prime-edit-video.test.ts",
  "tests/integration/fal-alibaba-happy-wan-us-prime-extend-video.test.ts",
  "tests/integration/fal-alibaba-happy-wan-us-prime-image-to-video.test.ts",
  "tests/integration/fal-alibaba-qwen-image-3-edit.test.ts",
  "tests/integration/fal-bria-fibo-2-edit.test.ts",
  "tests/integration/fal-bria-fibo-edit-1-5-expand.test.ts",
  "tests/integration/fal-bria-guided-remove-background.test.ts",
  "tests/integration/fal-bytedance-seedance-2-0-mini-image-to-video.test.ts",
  "tests/integration/fal-bytedance-seedance-2-0-mini-reference-to-video.test.ts",
  "tests/integration/fal-bytedance-seedance2p0-fast-image-to-video.test.ts",
  "tests/integration/fal-bytedance-seedance2p0-image-to-video.test.ts",
  "tests/integration/fal-bytedance-seedance2p0-us-image-to-video.test.ts",
  "tests/integration/fal-bytedance-seedance2p0-us-reference-to-video.test.ts",
  "tests/integration/fal-bytedance-seedance2p5-image-to-video.test.ts",
  "tests/integration/fal-bytedance-seedance2p5-reference-to-video.test.ts",
  "tests/integration/fal-bytedance-seedance2p5-us-image-to-video.test.ts",
  "tests/integration/fal-bytedance-seedance2p5-us-reference-to-video.test.ts",
  "tests/integration/fal-flux-3-1-edit-image.test.ts",
  "tests/integration/fal-flux-3-1-fast-edit-image.test.ts",
  "tests/integration/fal-flux-3-extend-video.test.ts",
  "tests/integration/fal-flux-3-first-last-frame-to-video.test.ts",
  "tests/integration/fal-flux-3-keyframes-to-video.test.ts",
  "tests/integration/fal-flux-3-klein-base-edit-image-lora.test.ts",
  "tests/integration/fal-flux-3-klein-edit-image-lora.test.ts",
  "tests/integration/fal-flux-3-klein-edit-image.test.ts",
  "tests/integration/fal-flux-3-max-image-to-video.test.ts",
  "tests/integration/fal-flux-3-max-keyframes-to-video.test.ts",
  "tests/integration/fal-flux-video-upscale.test.ts",
  "tests/integration/fal-flux3-first-last-frame-to-video-draft.test.ts",
  "tests/integration/fal-flux3-image-to-video-draft.test.ts",
  "tests/integration/fal-flux3-keyframes-to-video-draft.test.ts",
  "tests/integration/fal-google-gemini-omni-flash-v1-2-image-to-video.test.ts",
  "tests/integration/fal-google-gemini-omni-flash-v1-2-reference-to-video.test.ts",
  "tests/integration/fal-google-nano-banana-2-1-edit.test.ts",
  "tests/integration/fal-heygen-avatar4-image-to-video.test.ts",
  "tests/integration/fal-heygen-heygen-video-image-to-video.test.ts",
  "tests/integration/fal-heygen-heygen-video-reference-to-video.test.ts",
  "tests/integration/fal-hunyuan-image-v3-instruct-edit.test.ts",
  "tests/integration/fal-kandinsky6-pro-image-to-video.test.ts",
  "tests/integration/fal-kling-v4-image-to-image.test.ts",
  "tests/integration/fal-kling-v4-image-to-video.test.ts",
  "tests/integration/fal-kling-v4-long-image.test.ts",
  "tests/integration/fal-kling-v4-reference-to-video.test.ts",
  "tests/integration/fal-kling-video-o3-pro-image-to-video.test.ts",
  "tests/integration/fal-kling-video-o3-pro-reference-to-video.test.ts",
  "tests/integration/fal-kling-video-o3-pro-video-to-video-edit.test.ts",
  "tests/integration/fal-kling-video-o3-pro-video-to-video-reference.test.ts",
  "tests/integration/fal-kling-video-o3-standard-image-to-video.test.ts",
  "tests/integration/fal-krea-v3-edit.test.ts",
  "tests/integration/fal-microsoft-mai-image-2-7-edit.test.ts",
  "tests/integration/fal-microsoft-mai-image-2-7-flash-edit.test.ts",
  "tests/integration/fal-minimax-h3-image-to-video-lora.test.ts",
  "tests/integration/fal-minimax-h3-max-turbo-reference-to-video.test.ts",
  "tests/integration/fal-minimax-h3-reference-to-video-lora.test.ts",
  "tests/integration/fal-openai-gpt-image-2-6-flare-edit.test.ts",
  "tests/integration/fal-openai-gpt-image-2-6-sunburst-edit.test.ts",
  "tests/integration/fal-openai-gpt-image-2-edit.test.ts",
  "tests/integration/fal-pixelcut-looping-video.test.ts",
  "tests/integration/fal-seedream-v55-edit.test.ts",
  "tests/integration/fal-storage-upload-initiate.test.ts",
  "tests/integration/fal-vidu-q4-image-to-video.test.ts",
  "tests/integration/fal-vidu-q4-reference-to-video.test.ts",
  "tests/integration/fal-wan-v2p7-image-to-video.test.ts",
  "tests/integration/fal-wan3p0-image-to-video.test.ts",
  "tests/integration/fal-wan3p0-prime-image-to-video.test.ts",
  "tests/integration/fal-wan3p0-prime-reference-to-video.test.ts",
  "tests/integration/fal-wan3p0-reference-to-video.test.ts",
  "tests/integration/fal-xai-grok-imagine-image-v2p0-edit.test.ts",
  "tests/integration/fal-xai-grok-imagine-video-edit-video.test.ts",
  "tests/integration/fal-xai-grok-imagine-video-extend-video.test.ts",
  "tests/integration/flow2api-generate-content.test.ts",
  "tests/integration/free-media-upload-catbox.test.ts",
  "tests/integration/free-media-upload-filebin.test.ts",
  "tests/integration/free-media-upload-gofile.test.ts",
  "tests/integration/free-media-upload-litterbox.test.ts",
  "tests/integration/free-media-upload-tempsh.test.ts",
  "tests/integration/free-media-upload-tmpfiles.test.ts",
  "tests/integration/free-media-upload-uguu.test.ts",
  "tests/integration/google-omni-interactions.test.ts",
  "tests/integration/googleflow-i2v.test.ts",
  "tests/integration/googleflow-omni-i2v.test.ts",
  "tests/integration/kie-bytedance-seedance-2-5-cat-reference.test.ts",
  "tests/integration/kie-bytedance-seedance-2-6-flash.test.ts",
  "tests/integration/kie-bytedance-seedance-2-6.test.ts",
  "tests/integration/kie-bytedance-seedance-2-fast-reference-bakeoff.test.ts",
  "tests/integration/kie-bytedance-seedance-2-first-frame.test.ts",
  "tests/integration/kie-bytedance-seedance-2-first-last-frame.test.ts",
  "tests/integration/kie-bytedance-seedance-2-mini-i2v.test.ts",
  "tests/integration/kie-bytedance-seedance-2-multimodal.test.ts",
  "tests/integration/kie-flux3-klein.test.ts",
  "tests/integration/kie-gpt-image-2-6-economy-image-to-image.test.ts",
  "tests/integration/kie-gpt-image-2-6-flare-image-to-image.test.ts",
  "tests/integration/kie-gpt-image-2-6-sunburst-image-to-image.test.ts",
  "tests/integration/kie-grok-imagine-image-2-image-edit.test.ts",
  "tests/integration/kie-grok-imagine-image-2-segment-map-image-url.test.ts",
  "tests/integration/kie-grok-imagine-reference-bakeoff.test.ts",
  "tests/integration/kie-happyhorse-reference-bakeoff.test.ts",
  "tests/integration/kie-kie-image-upscale.test.ts",
  "tests/integration/kie-kling-30-omni-image-to-video.test.ts",
  "tests/integration/kie-kling-30-omni-reference-to-video.test.ts",
  "tests/integration/kie-kling-30-reference-bakeoff.test.ts",
  "tests/integration/kie-kling-30-turbo-upload-cat-man.test.ts",
  "tests/integration/kie-kling-4-0-long-image.test.ts",
  "tests/integration/kie-kling-40-flash-keyframe-to-video.test.ts",
  "tests/integration/kie-kling-40-flash-reference-to-video.test.ts",
  "tests/integration/kie-kling-40-keyframe-to-video.test.ts",
  "tests/integration/kie-kling-40-reference-to-video.test.ts",
  "tests/integration/kie-ltx-2-5-fast-image-to-video.test.ts",
  "tests/integration/kie-ltx-2-5-pro-image-to-video.test.ts",
  "tests/integration/kie-minimax-h3-image-edit.test.ts",
  "tests/integration/kie-muse-video-2-0.test.ts",
  "tests/integration/kie-nano-banana-3-layer-decomposition.test.ts",
  "tests/integration/kie-nano-banana-3-segment.test.ts",
  "tests/integration/kie-nano-banana-3-upscale.test.ts",
  "tests/integration/kie-pixverse-v6-image-to-video.test.ts",
  "tests/integration/kie-pixverse-v6-max-image-to-video.test.ts",
  "tests/integration/kie-pixverse-v7-image-to-video.test.ts",
  "tests/integration/kie-pixverse-v7-reference-to-video.test.ts",
  "tests/integration/kie-seedream-5-5-image-to-image.test.ts",
  "tests/integration/kie-seedream-5-5-layer-decomposition.test.ts",
  "tests/integration/kie-video-upscale.test.ts",
  "tests/integration/kie-vidu-q4-image-to-video.test.ts",
  "tests/integration/kie-vidu-q4-reference-to-video.test.ts",
  "tests/integration/kie-wan-27-first-last-frame.test.ts",
  "tests/integration/kie-wan-27-r2v-reference-bakeoff.test.ts",
  "tests/integration/kie-wan-27-videoedit.test.ts",
  "tests/integration/meta-post-video.test.ts",
  "tests/integration/nunchux-gpt-image-2-image-edit.test.ts",
  "tests/integration/nunchux-nano-banana-2-1-edit.test.ts",
  "tests/integration/telegram-send-all-types.test.ts",
  "tests/integration/x-post-video.test.ts",
  "tests/integration/youtube-videos-insert.test.ts",
  "tests/unit/fal-bria-fibo-edit-1-5-expand.test.ts",
  "tests/unit/fal-bria-guided-remove-background.test.ts",
  "tests/unit/nunchux.test.ts",
];

/** Every file under `dir`, as a path relative to it. */
function filesUnder(dir: string, prefix = ""): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const relative = path.posix.join(prefix, entry.name);
    return entry.isDirectory()
      ? filesUnder(path.join(dir, entry.name), relative)
      : [relative];
  });
}

function testsUnder(dir: string): string[] {
  return filesUnder(path.join(ROOT, dir))
    .filter((file) => /\.test\.tsx?$/.test(file))
    .map((file) => path.posix.join(dir, file));
}

function testsThatSay(text: string): string[] {
  return TEST_DIRS.flatMap(testsUnder).filter(
    (file) =>
      !SELVES.includes(file) &&
      readFileSync(path.join(ROOT, file), "utf8").includes(text)
  );
}

function sha256(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

describe("retired inputs", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("leaves no cat picture or clip under tests/fixtures", () => {
    const cats = filesUnder(FIXTURES_DIR).filter(
      (file) => MEDIA_FILE.test(file) && /^cat/i.test(path.basename(file))
    );

    expect(cats.sort()).toEqual(CATS_STILL_ON_DISK);
    expect([...ON_DISK].sort()).toEqual(CATS_STILL_ON_DISK);
  });

  it.each(DELETED)("%s is no longer under tests/fixtures", (id) => {
    expect(existsSync(path.join(FIXTURES_DIR, id))).toBe(false);
  });

  it.each(DELETED)("%s has a blank stand-in of the same length", (id) => {
    vi.stubEnv("POLLY_MODE", "replay");

    const file = retiredInputPath(id);
    const bytes = readFileSync(file);

    expect(path.relative(ROOT, file).startsWith("..")).toBe(true);
    expect(bytes.length).toBe(RETIRED_INPUTS[id].bytes);
    expect(bytes.every((byte) => byte === 0)).toBe(true);
  });

  it.each(ON_DISK)("%s is still the file its recordings are keyed to", (id) => {
    vi.stubEnv("POLLY_MODE", "replay");

    const file = retiredInputPath(id);
    const bytes = readFileSync(file);

    expect(file).toBe(path.join(FIXTURES_DIR, id));
    expect(bytes.length).toBe(RETIRED_INPUTS[id].bytes);
    expect(sha256(bytes)).toBe(RETIRED_INPUTS[id].sha256);
  });

  it("gives a retired input while committed recordings replay", () => {
    vi.stubEnv("POLLY_MODE", "record-missing");

    expect(() => IDS.map(retiredInputPath)).not.toThrow();
  });

  it.each(["record", "passthrough"])(
    "refuses every retired input in %s mode, where it would be sent",
    (mode) => {
      vi.stubEnv("POLLY_MODE", mode);

      for (const id of IDS) {
        expect(() => retiredInputPath(id)).toThrow(
          /retired input, for replay only.*street scene/
        );
        expect(() => fixtureInputPath(id)).toThrow(/retired input/);
      }
    }
  );

  it("answers with the path of a file that is not a retired input", () => {
    vi.stubEnv("POLLY_MODE", "record");

    expect(isRetiredInput("legacy/man.jpg")).toBe(false);
    expect(fixtureInputPath("legacy/man.jpg")).toBe(
      path.join(FIXTURES_DIR, "legacy", "man.jpg")
    );
    expect(existsSync(fixtureInputPath("legacy/man.jpg"))).toBe(true);
  });

  it("lets only the listed tests ask for a retired input", () => {
    const asking = testsThatSay(ASKS_FOR_A_RETIRED_INPUT);

    expect(asking.sort()).toEqual([...RETIRED_INPUT_TESTS].sort());
  });

  // Every other test keeps the exact lookup, which notices another picture.
  it("lets only those tests look a recording up by its stored body", () => {
    const lookingUp = testsThatSay(LOOKS_UP_BY_STORED_BODY);

    expect(lookingUp.length).toBeGreaterThan(0);
    expect(
      lookingUp.filter((file) => !RETIRED_INPUT_TESTS.includes(file))
    ).toEqual([]);
  });
});
