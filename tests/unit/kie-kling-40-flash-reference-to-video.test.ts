import { describe, expect, it } from "vitest";

import { Kling40FlashReferenceToVideoRequestSchema as RootKling40FlashReferenceToVideoRequestSchema } from "@apicity/kie";
import {
  KIE_MEDIA_MODELS,
  KieMediaModelSchema,
  Kling40FlashReferenceToVideoRequestSchema,
} from "@apicity/kie/zod";
import { CREATE_TASK_GUARDS } from "../../packages/provider/kie/src/kie";
import { modelInputSchemas } from "../../packages/provider/kie/src/model-schemas";

const MODEL = "kling-4.0/flash-reference-to-video" as const;
const IMAGE = "https://example.com/cat.jpg";
const VIDEO = "https://example.com/clip.mp4";

function issueAt(
  result: { success: boolean; error?: { issues: unknown[] } },
  path: Array<string | number>
) {
  if (result.success || !result.error) return false;
  return result.error.issues.some((issue) => {
    if (typeof issue !== "object" || issue === null || !("path" in issue)) {
      return false;
    }
    const issuePath = issue.path;
    return Array.isArray(issuePath) && issuePath.join(".") === path.join(".");
  });
}

function parseInput(input: Record<string, unknown>) {
  return Kling40FlashReferenceToVideoRequestSchema.safeParse({
    model: MODEL,
    input,
  });
}

describe("Kie Kling 4.0 Flash reference-to-video request contract", () => {
  it("matches each element's media to its type", () => {
    const cases: Array<[Record<string, unknown>, Array<string | number>]> = [
      [{ name: "A", video_url: VIDEO }, ["input", "elements", 0]],
      [
        { name: "A", type: "video", image_urls: [IMAGE, IMAGE] },
        ["input", "elements", 0],
      ],
      [
        { name: "A", type: "video", video_url: VIDEO, tag: "animal" },
        ["input", "elements", 0, "tag"],
      ],
      [
        {
          name: "A",
          image_urls: [IMAGE, IMAGE],
          tag: "prop",
          voice_url: "https://e.com/a.mp3",
        },
        ["input", "elements", 0, "voice_url"],
      ],
      [
        { name: "image_1", image_urls: [IMAGE, IMAGE] },
        ["input", "elements", 0, "name"],
      ],
    ];
    for (const [element, path] of cases) {
      const result = parseInput({ prompt: "x", elements: [element] });
      expect(result.success, JSON.stringify(element)).toBe(false);
      expect(issueAt(result, path), JSON.stringify(element)).toBe(true);
    }
  });

  it("enforces the video, element-name and material quotas", () => {
    const videoElement = (name: string) => ({
      name,
      type: "video",
      video_url: VIDEO,
    });
    const tooManyVideoElements = parseInput({
      prompt: "x",
      elements: ["A", "B", "C", "D"].map(videoElement),
    });
    expect(issueAt(tooManyVideoElements, ["input", "elements"])).toBe(true);
    const tooManyVideos = parseInput({
      prompt: "x",
      video_urls: [VIDEO, VIDEO, VIDEO, VIDEO],
      elements: [videoElement("A"), videoElement("B")],
    });
    expect(issueAt(tooManyVideos, ["input", "video_urls"])).toBe(true);
    const tooManyMaterials = parseInput({
      prompt: "x",
      image_urls: Array(10).fill(IMAGE),
      video_urls: [VIDEO],
      elements: ["A", "B", "C", "D", "E"].map((name) => ({
        name,
        image_urls: [IMAGE, IMAGE],
      })),
    });
    expect(issueAt(tooManyMaterials, ["input", "elements"])).toBe(true);
    const duplicate = parseInput({
      prompt: "x",
      elements: [
        { name: "Hero", image_urls: [IMAGE, IMAGE] },
        { name: "hero", image_urls: [IMAGE, IMAGE] },
      ],
    });
    expect(issueAt(duplicate, ["input", "elements", 1, "name"])).toBe(true);
  });
});

describe("Kie Kling 4.0 Flash reference-to-video model id", () => {
  it("lists the id, which the Kling alias also reads", () => {
    expect(KIE_MEDIA_MODELS).toContain(MODEL);
    expect(KieMediaModelSchema.safeParse(MODEL).success).toBe(true);
  });

  it("is registered in the guards and the descriptors", () => {
    expect(CREATE_TASK_GUARDS[MODEL]).toBe(
      Kling40FlashReferenceToVideoRequestSchema
    );
    const descriptor = modelInputSchemas[MODEL];
    expect(descriptor.type).toBe("video");
    expect(Object.keys(descriptor.fields)).toEqual([
      "prompt",
      "duration",
      "resolution",
      "aspect_ratio",
      "image_urls",
      "video_urls",
      "keep_original_sound",
      "elements",
    ]);
    // The Flash limits are the same objects the keyframe model uses.
    const keyframe =
      modelInputSchemas["kling-4.0/flash-keyframe-to-video"].fields;
    expect(descriptor.fields.duration).toBe(keyframe.duration);
    expect(descriptor.fields.resolution).toBe(keyframe.resolution);
    expect(descriptor.fields.aspect_ratio.enum).toContain("auto");
    expect(descriptor.fields.elements).toMatchObject({
      type: "array",
      maxItems: 7,
      items: {
        properties: { type: { enum: ["image", "video"], default: "image" } },
      },
    });
  });
});

describe("Kie Kling 4.0 Flash reference-to-video public exports", () => {
  it("keeps the root schema value identical to the zod subpath", () => {
    expect(RootKling40FlashReferenceToVideoRequestSchema).toBe(
      Kling40FlashReferenceToVideoRequestSchema
    );
  });
});
