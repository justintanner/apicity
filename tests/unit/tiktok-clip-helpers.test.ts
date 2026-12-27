import { spawnSync } from "node:child_process";
import {
  accessSync,
  constants,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";

import { NOBODY_SPEAKS, OUTFIT } from "../street-scene-helpers";
import {
  TIKTOK_CLIPS,
  TIKTOK_TRIM_HEIGHT,
  TIKTOK_TRIM_WIDTH,
  TIKTOK_TRIMS,
  remakePrompt,
  trimUrl,
  type RemakeRefs,
  type TikTokClip,
  type TikTokClipId,
  type TikTokTrim,
  type TikTokTrimId,
} from "../tiktok-clip-helpers";

const REPO_ROOT = path.resolve(import.meta.dirname, "..", "..");
const FIXTURES_DIR = path.join(REPO_ROOT, "tests", "fixtures");
const TRIM_SCRIPT = path.join(REPO_ROOT, "tests", "tiktok-clip-trim.sh");

const CLIP_IDS = Object.keys(TIKTOK_CLIPS) as TikTokClipId[];
const TRIM_IDS = Object.keys(TIKTOK_TRIMS) as TikTokTrimId[];

/** A TikTok post; group 1 is the creator's handle. */
const POST_URL = /^https:\/\/www\.tiktok\.com\/(@[a-z0-9._]+)\/video\/\d+$/;

/** The hosts tests/tiktok-clip-upload.ts can put a trim on: all temporary. */
const TEMPORARY_HOSTS =
  /^(litter\.catbox\.moe|d\.tmpfile\.link|[a-z0-9]+\.uguu\.se)$/;

/**
 * The video files that were fixtures before the rule and are still here, and
 * nothing else. `jump.mp4` was deleted with the cat (ac-yvec0c).
 */
const VIDEO_FIXTURES = ["cat1-kling-o3-3s.mp4", "seedance-ref.mp4"];
const VIDEO_FILE = /\.(mp4|mov|m4v|webm|mkv|avi|flv)$/i;

/** The first remakes: the recordings the rule tells a new one to copy. */
const MODEL_TESTS = [
  "tests/integration/wavespeed-kwaivgi-kling-v4-0-flash-video-edit-tiktok-remake.test.ts",
  "tests/integration/wavespeed-google-gemini-omni-1-2-flash-reference-to-video-tiktok-remake.test.ts",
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

function hasTool(tool: string): boolean {
  return spawnSync(tool, ["-version"], { stdio: "ignore" }).status === 0;
}

interface ProbedStream {
  codec_type: string;
  width?: number;
  height?: number;
  avg_frame_rate?: string;
  nb_frames?: string;
}

interface Probed {
  streams: ProbedStream[];
  format: { tags?: Record<string, string> };
}

function probe(file: string): Probed {
  const result = spawnSync(
    "ffprobe",
    ["-v", "error", "-show_streams", "-show_format", "-of", "json", file],
    { encoding: "utf8" }
  );
  expect(result.status).toBe(0);
  return JSON.parse(result.stdout);
}

describe("tiktok clips", () => {
  it.each(CLIP_IDS)("%s says where it came from", (id) => {
    const clip: TikTokClip = TIKTOK_CLIPS[id];
    expect(POST_URL.exec(clip.post)?.[1]).toBe(clip.creator);
    expect(clip.pickedFrom).toMatch(/^apicity (omkar|endless) /);
    expect(clip.pickedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(clip.shows.length).toBeGreaterThan(40);
  });

  it.each(CLIP_IDS)("%s gives the remake a wordless action", (id) => {
    const clip: TikTokClip = TIKTOK_CLIPS[id];
    for (const text of [clip.person, clip.remake, clip.lizards]) {
      expect(text.length).toBeGreaterThan(0);
      expect(text).not.toMatch(
        /\b(says?|tells?|asks?|shouts?|sings?|whispers?|speaks?|talks?)\b|["\u201c\u201d]/
      );
    }
  });
});

describe("tiktok trims", () => {
  it.each(TRIM_IDS)("%s is a trim of a listed clip", (id) => {
    const trim: TikTokTrim = TIKTOK_TRIMS[id];
    expect(CLIP_IDS).toContain(trim.clip);
    expect(trim.start).toBeGreaterThanOrEqual(0);
    expect(trim.seconds).toBeGreaterThan(0);
    expect(trim.seconds).toBeLessThanOrEqual(20);
    expect(trim.bytes).toBeGreaterThan(0);
    expect(trim.sha256).toMatch(/^[0-9a-f]{64}$/);
  });

  it.each(TRIM_IDS)("%s was put on a temporary host", (id) => {
    const trim: TikTokTrim = TIKTOK_TRIMS[id];
    const url = new URL(trimUrl(id));
    expect(url.protocol).toBe("https:");
    expect(url.hostname).toMatch(TEMPORARY_HOSTS);
    expect(url.search).toBe("");
    expect(new Date(trim.uploadedAt).toISOString()).toBe(trim.uploadedAt);
  });

  it("gives every upload its own entry", () => {
    const urls = TRIM_IDS.map((id) => trimUrl(id));
    expect(new Set(urls).size).toBe(urls.length);
  });
});

describe("remake prompt", () => {
  const edit: RemakeRefs = { video: "the video", still: "@Image1" };
  const refer: RemakeRefs = {
    video: "<VIDEO_REF_0>",
    still: "<IMAGE_REF_0>",
    face: "<IMAGE_REF_1>",
  };

  it.each(CLIP_IDS)("%s swaps the man in and keeps the shot", (id) => {
    const clip: TikTokClip = TIKTOK_CLIPS[id];
    const prompt = remakePrompt(id, edit);
    expect(prompt).toContain(
      `Replace ${clip.person} in the video with the man from @Image1`
    );
    expect(prompt).toContain(OUTFIT);
    expect(prompt).toContain(clip.remake);
    expect(prompt).toContain(
      `Two water monitor lizards like the ones in @Image1 ${clip.lizards}.`
    );
    expect(prompt).toContain("Keep everything else as it is in the video");
    expect(prompt).toContain("Take nothing else from @Image1.");
    expect(prompt).toContain(NOBODY_SPEAKS);
    expect(prompt).not.toContain("His face is shown close up");
    expect(prompt.length).toBeLessThanOrEqual(900);
  });

  it.each(CLIP_IDS)("%s names every input the provider's way", (id) => {
    const prompt = remakePrompt(id, refer);
    expect(prompt).toContain(
      "in <VIDEO_REF_0> with the man from <IMAGE_REF_0>"
    );
    expect(prompt).toContain("His face is shown close up in <IMAGE_REF_1>.");
    expect(prompt).not.toMatch(/@Image|the video\b/);
    expect(prompt.length).toBeLessThanOrEqual(1000);
  });

  it.each(CLIP_IDS)("%s keeps the creator out of the prompt", (id) => {
    const clip: TikTokClip = TIKTOK_CLIPS[id];
    const prompt = remakePrompt(id, refer);
    expect(prompt).not.toContain(clip.creator);
    expect(prompt).not.toContain(clip.creator.slice(1));
    expect(prompt).not.toMatch(/tiktok/i);
  });
});

describe("footage stays out of the repository", () => {
  const scratch = mkdtempSync(path.join(tmpdir(), "tiktok-clip-trim-"));

  afterAll(() => {
    rmSync(scratch, { recursive: true, force: true });
  });

  it("holds no video fixture but the two that predate the rule", () => {
    const videos = filesUnder(FIXTURES_DIR).filter(
      (file) => VIDEO_FILE.test(file) && !file.startsWith("harness-generated/")
    );
    expect(videos.sort()).toEqual(VIDEO_FIXTURES);
  });

  it("ships an executable trim script", () => {
    expect(() => accessSync(TRIM_SCRIPT, constants.X_OK)).not.toThrow();
  });

  it("refuses to write a trim inside the repository", () => {
    const result = spawnSync(
      "bash",
      [TRIM_SCRIPT, TRIM_SCRIPT, "0", "1", path.join(FIXTURES_DIR, "trim.mp4")],
      { encoding: "utf8" }
    );
    expect(result.status).toBe(2);
    expect(result.stderr).toContain(
      "refusing to write footage inside the repository"
    );
    expect(filesUnder(FIXTURES_DIR)).not.toContain("trim.mp4");
  });

  it.skipIf(!hasTool("ffmpeg") || !hasTool("ffprobe"))(
    "cuts a silent 720x1280 trim with no metadata",
    () => {
      const source = path.join(scratch, "source.mp4");
      const made = spawnSync(
        "ffmpeg",
        [
          ...["-v", "error", "-y"],
          ...["-f", "lavfi", "-i", "testsrc=size=540x960:rate=25:duration=3"],
          ...["-f", "lavfi", "-i", "sine=frequency=440:duration=3"],
          ...["-metadata", "comment=vid:0000", "-metadata", "title=a post"],
          ...["-pix_fmt", "yuv420p", "-shortest", source],
        ],
        { encoding: "utf8" }
      );
      expect(made.stderr).toBe("");
      expect(probe(source).streams).toHaveLength(2);

      const trim = path.join(scratch, "trim.mp4");
      const cut = spawnSync("bash", [TRIM_SCRIPT, source, "0.5", "2", trim], {
        encoding: "utf8",
      });
      expect(cut.stderr).toBe("");
      expect(cut.status).toBe(0);
      expect(cut.stdout).toMatch(/^sha256=[0-9a-f]{64}$/m);
      expect(cut.stdout).toContain(
        `sheet=${path.join(scratch, "trim-frames.jpg")}`
      );

      const probed = probe(trim);
      expect(probed.streams).toHaveLength(1);
      expect(probed.streams[0]).toMatchObject({
        codec_type: "video",
        width: TIKTOK_TRIM_WIDTH,
        height: TIKTOK_TRIM_HEIGHT,
        avg_frame_rate: "30/1",
        nb_frames: "60",
      });
      const tags = Object.keys(probed.format.tags ?? {});
      expect(tags.sort()).toEqual([
        "compatible_brands",
        "major_brand",
        "minor_version",
      ]);
    }
  );
});

describe("tiktok footage rule in the instruction files", () => {
  it.each(MODEL_TESTS)("%s uses the helper", (file) => {
    const source = readFileSync(path.join(REPO_ROOT, file), "utf8");
    expect(source).toContain('from "../tiktok-clip-helpers"');
    expect(source).toContain("remakePrompt(");
    expect(source).toContain("trimUrl(");
    expect(source).toContain("stillUrl(");
  });

  it.each([".claude/CLAUDE.md", "AGENTS.md"])(
    "%s keeps footage out of the repository",
    (file) => {
      const doc = readFileSync(path.join(REPO_ROOT, file), "utf8");
      const text = doc.replace(/\s+/g, " ");
      expect(text).toContain(
        "**Thai TikTok footage for video inputs (operator, 2026-12-25).**"
      );
      expect(text).toContain("**No footage is committed**");
      expect(text).toContain("apicity omkar feed.explore");
      expect(text).toContain("`tests/tiktok-clip-trim.sh`");
      expect(text).toContain("`tests/tiktok-clip-upload.ts`");
      expect(text).toContain("`tests/tiktok-clip-helpers.ts`");
      expect(text).toContain("`remakePrompt(clip, refs)`");
      expect(text).toContain("`stillUrl(street)`");
      for (const test of MODEL_TESTS) {
        expect(text).toContain(`\`${test}\``);
      }
    }
  );
});
