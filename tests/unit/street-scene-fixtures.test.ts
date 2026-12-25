import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  PORTRAIT_CLIP_PROMPT,
  STREET_FIRST_LAST_FRAMES,
  STREET_PHOTO_MAX_BYTES,
  STREET_PHOTO_MIME_TYPE,
  STREET_PHOTOS,
  STREET_SCENES,
  photoBytes,
  photoDataUrl,
  photoPath,
  photoUrl,
  pinnedUrlOf,
  sceneAmbientPrompt,
  sceneClipPrompt,
  scenePhotoPrompt,
  type StreetId,
  type StreetPhoto,
  type StreetPhotoId,
  type StreetSceneRefs,
} from "../street-scene-helpers";

const REPO_ROOT = path.resolve(import.meta.dirname, "..", "..");
const FIXTURES_DIR = path.join(REPO_ROOT, "tests", "fixtures");
const PHOTOS_DIR = path.join(FIXTURES_DIR, "photos");

const PHOTO_IDS = Object.keys(STREET_PHOTOS) as StreetPhotoId[];
const STREET_IDS = Object.keys(STREET_SCENES) as StreetId[];

const IMAGE_FILE = /\.(avif|gif|heic|jpe?g|png|webp)$/i;

/** A raw GitHub URL of a photo at a full commit; group 1 is the file name. */
const PINNED_URL =
  /^https:\/\/raw\.githubusercontent\.com\/justintanner\/apicity\/[0-9a-f]{40}\/tests\/fixtures\/photos\/([a-z0-9.-]+)$/;

/** The recording the instruction files tell a new test to copy. */
const MODEL_TEST =
  "tests/integration/wavespeed-google-nano-banana-3-edit-street-scene.test.ts";

// JPEG markers a stripped baseline file may carry before its scan data.
// APP1 (Exif, XMP), APP2 (ICC), APP13 (IPTC) and COM are deliberately absent.
const JPEG_APP0 = 0xe0;
const JPEG_DQT = 0xdb;
const JPEG_SOF0 = 0xc0;
const JPEG_DHT = 0xc4;
const JPEG_DRI = 0xdd;
const JPEG_SOS = 0xda;
const ALLOWED_MARKERS = new Set([
  JPEG_APP0,
  JPEG_DQT,
  JPEG_SOF0,
  JPEG_DHT,
  JPEG_DRI,
  JPEG_SOS,
]);

interface JpegSegment {
  marker: number;
  /** Offset of the segment's first payload byte, after marker and length. */
  payload: number;
  length: number;
}

interface JpegSize {
  width: number;
  height: number;
}

/** Every segment from the start of the file up to and including SOS. */
function jpegSegments(bytes: Buffer): JpegSegment[] {
  const segments: JpegSegment[] = [];
  let offset = 2;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) {
      throw new Error(`no JPEG marker at byte ${offset}`);
    }
    const marker = bytes[offset + 1];
    const length = bytes.readUInt16BE(offset + 2);
    segments.push({ marker, payload: offset + 4, length });
    if (marker === JPEG_SOS) break;
    offset += 2 + length;
  }
  return segments;
}

function jpegSize(bytes: Buffer, segments: JpegSegment[]): JpegSize {
  const frame = segments.find((segment) => segment.marker === JPEG_SOF0);
  if (!frame) throw new Error("no baseline frame header");
  return {
    height: bytes.readUInt16BE(frame.payload + 1),
    width: bytes.readUInt16BE(frame.payload + 3),
  };
}

function sha256(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function topLevelImages(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && IMAGE_FILE.test(entry.name))
    .map((entry) => entry.name)
    .sort();
}

describe("street-scene input photos", () => {
  it("holds exactly the listed photos, their README and the prepare script", () => {
    const listed = PHOTO_IDS.map((id) => STREET_PHOTOS[id].file);
    // Finder leaves a .DS_Store behind; git never sees it.
    const present = readdirSync(PHOTOS_DIR).filter(
      (name) => !name.startsWith(".")
    );
    expect(present.sort()).toEqual(
      [...listed, "README.md", "prepare.sh"].sort()
    );
  });

  it("keeps one person and eight streets", () => {
    const people = PHOTO_IDS.filter(
      (id) => STREET_PHOTOS[id].role === "person"
    );
    expect(people).toEqual(["danang"]);
    expect(STREET_IDS).toHaveLength(8);
    expect([...STREET_IDS].sort()).toEqual(
      PHOTO_IDS.filter((id) => STREET_PHOTOS[id].role === "street").sort()
    );
  });

  it.each(PHOTO_IDS)("%s matches its pinned bytes", (id) => {
    const photo = STREET_PHOTOS[id];
    const bytes = photoBytes(id);
    expect(path.basename(photoPath(id))).toBe(photo.file);
    expect(bytes.length).toBe(photo.bytes);
    expect(bytes.length).toBeLessThanOrEqual(STREET_PHOTO_MAX_BYTES);
    expect(sha256(bytes)).toBe(photo.sha256);
  });

  it.each(PHOTO_IDS)("%s is a baseline JPEG with no metadata", (id) => {
    const photo = STREET_PHOTOS[id];
    const bytes = photoBytes(id);
    expect(bytes.subarray(0, 2)).toEqual(Buffer.from([0xff, 0xd8]));
    expect(bytes.subarray(-2)).toEqual(Buffer.from([0xff, 0xd9]));

    const segments = jpegSegments(bytes);
    const markers = segments.map((segment) => segment.marker);
    expect(markers.at(-1)).toBe(JPEG_SOS);
    expect(markers.filter((marker) => !ALLOWED_MARKERS.has(marker))).toEqual(
      []
    );
    expect(jpegSize(bytes, segments)).toEqual({
      width: photo.width,
      height: photo.height,
    });
  });

  it("builds a data URL from the photo's own bytes", () => {
    const prefix = `data:${STREET_PHOTO_MIME_TYPE};base64,`;
    const url = photoDataUrl("danang");
    expect(url.startsWith(prefix)).toBe(true);
    expect(sha256(Buffer.from(url.slice(prefix.length), "base64"))).toBe(
      STREET_PHOTOS.danang.sha256
    );
  });

  it("pins each landed photo's public URL to a full commit", () => {
    // null only between the pull request that adds a photo and the one that
    // pins it.
    const landed = PHOTO_IDS.filter((id) => {
      const photo: StreetPhoto = STREET_PHOTOS[id];
      return photo.commit !== null;
    });
    expect(landed).toContain("danang");
    for (const id of landed) {
      const match = PINNED_URL.exec(photoUrl(id));
      expect(match?.[1]).toBe(STREET_PHOTOS[id].file);
    }
    // A recorded request body holds this exact string.
    expect(photoUrl("danang")).toBe(
      "https://raw.githubusercontent.com/justintanner/apicity/e7d427fbb854333f79f2c609674ce65646ee7f76/tests/fixtures/photos/danang.jpg"
    );
  });

  it("has no public URL for a photo that is not on main yet", () => {
    const added: StreetPhoto = { ...STREET_PHOTOS.danang, commit: null };
    expect(() => pinnedUrlOf(added)).toThrow(
      "danang.jpg is not on main yet: set its commit in STREET_PHOTOS once it has landed"
    );
  });

  it("leaves no other input image at the top of tests/fixtures", () => {
    // red.png is a 334-byte synthetic square, not a photo.
    expect(topLevelImages(FIXTURES_DIR)).toEqual(["red.png"]);
  });
});

describe("street scenes", () => {
  const refs: StreetSceneRefs = { person: "@Image1", street: "@Image2" };

  it.each(STREET_IDS)("%s puts monitor lizards in every prompt", (street) => {
    const scene = STREET_SCENES[street];
    for (const text of [scene.still, scene.clip, scene.ambient]) {
      expect(text).toMatch(/water monitor lizards?/);
    }
  });

  it.each(STREET_IDS)("%s names both inputs the provider's way", (street) => {
    const still = scenePhotoPrompt(street, refs);
    expect(still).toContain("Put the man from @Image1 into the street in");
    expect(still).toContain("@Image2");
    expect(still).toContain(STREET_SCENES[street].still);
    expect(still).toContain("olive-green crew-neck T-shirt");
    expect(still).toContain("Keep the street exactly as photographed");
    expect(still.length).toBeLessThanOrEqual(900);

    const clip = sceneClipPrompt(street, refs);
    expect(clip).toContain("The man from @Image1 is in the street shown in");
    expect(clip).toContain("@Image2");
    expect(clip).toContain(STREET_SCENES[street].clip);
    expect(clip.length).toBeLessThanOrEqual(900);
  });

  it.each(STREET_IDS)("%s adds nobody to a single first frame", (street) => {
    const ambient = sceneAmbientPrompt(street);
    expect(ambient).toContain(STREET_SCENES[street].ambient);
    expect(ambient).not.toMatch(/\bthe man\b|\bHe \b|olive-green/);
    expect(ambient.length).toBeLessThanOrEqual(600);
  });

  it("names the inputs by position when no refs are given", () => {
    const prompt = scenePhotoPrompt("floodStreet");
    expect(prompt).toContain(
      "Put the man from the first image into the street in the second image."
    );
  });

  it("pairs one soi dry and flooded for first-and-last-frame calls", () => {
    expect(STREET_FIRST_LAST_FRAMES.first).toBe("soiAlley");
    expect(STREET_FIRST_LAST_FRAMES.last).toBe("floodAlley");
    expect(STREET_FIRST_LAST_FRAMES.prompt).toMatch(/water monitor lizard/);
    expect(PORTRAIT_CLIP_PROMPT).toContain("cable-car window");
  });
});

describe("street-scene rule in the instruction files", () => {
  it("names a model test that exists and uses the helper", () => {
    const source = readFileSync(path.join(REPO_ROOT, MODEL_TEST), "utf8");
    expect(source).toContain('from "../street-scene-helpers"');
    expect(source).toContain("scenePhotoPrompt(");
    expect(source).toContain("photoUrl(");
  });

  it.each([".claude/CLAUDE.md", "AGENTS.md"])(
    "%s sends new recordings to the photos folder",
    (file) => {
      const doc = readFileSync(path.join(REPO_ROOT, file), "utf8");
      const text = doc.replace(/\s+/g, " ");
      expect(text).toContain(
        "**Media-to-media input images (operator, 2026-12-25).**"
      );
      expect(text).toContain("`tests/fixtures/photos/`");
      expect(text).toContain("`tests/street-scene-helpers.ts`");
      expect(text).toContain("monitor lizards");
      expect(text).toContain("`photoUrl(id)`");
      expect(text).toContain(`\`${MODEL_TEST}\``);
      expect(text).toContain("`tests/fixtures/legacy/`");
      expect(text).not.toContain("uses `tests/fixtures/cat1.jpg`");
    }
  );
});
