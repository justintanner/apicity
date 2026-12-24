import { describe, expect, it } from "vitest";
import {
  MACHGEN_VIDEO_GRIDS,
  MachGenGenerateRequestSchema,
} from "@apicity/machgen";

// 0.33.8 (#1132) applied Kling-v4 R2V's element, voice, audio_source and
// image_roles rules to every model and task. Only a grid that declares
// maxElements takes those rules; everywhere else the schema checks what 0.33.7
// did: at most 3 element_ids and 3 element_handles.
const img = "https://example.com/cat.jpg";
const vid = "https://example.com/cat.mp4";

// One payload each that the schema accepts, on grids without maxElements and
// on an unregistered alias.
const legacy = {
  "Seedance-2.5 R2V": {
    model: "Seedance-2.5",
    task_type: "R2V",
    src_image_urls: [img],
    video_config: { height: 480, duration_secs: 4 },
  },
  "Kling-o3 R2V": {
    model: "Kling-o3",
    task_type: "R2V",
    src_image_urls: [img],
    video_config: { height: 720, duration_secs: 3 },
  },
  "Kling-v3 I2V": {
    model: "Kling-v3",
    task_type: "I2V",
    src_image_urls: [img],
    video_config: { height: 720, duration_secs: 3 },
  },
  "Kling-v4 I2V": {
    model: "Kling-v4",
    task_type: "I2V",
    src_image_urls: [img],
    video_config: { height: 720, duration_secs: 3 },
  },
  "MiniMax-H3 T2V": {
    model: "MiniMax-H3",
    task_type: "T2V",
    video_config: { height: 480, duration_secs: 1 },
  },
  "Acme-Video-v9 R2V": {
    model: "Acme-Video-v9",
    task_type: "R2V",
    src_image_urls: [img],
    video_config: { height: 720, duration_secs: 5 },
  },
} as const;
type Base = (typeof legacy)[keyof typeof legacy];
const cases = Object.entries(legacy);

const kling = {
  model: "Kling-v4",
  task_type: "R2V",
  src_image_urls: [img],
  video_config: { height: 720, duration_secs: 3 },
};

const issues = (
  base: Base | typeof kling,
  videoConfig: Record<string, unknown> = {},
  top: Record<string, unknown> = {}
) => {
  const result = MachGenGenerateRequestSchema.safeParse({
    prompt: "The cat walks across the floor.",
    ...base,
    ...top,
    video_config: { ...base.video_config, ...videoConfig },
  });
  return result.success
    ? []
    : result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
};

describe("MachGen element and reference fields outside Kling-v4 R2V", () => {
  it("applies the Kling reference rules only where a grid declares maxElements", () => {
    const declared = Object.entries(MACHGEN_VIDEO_GRIDS).flatMap(
      ([model, tasks]) =>
        Object.entries(tasks)
          .filter(([, grid]) => grid?.maxElements !== undefined)
          .map(([task]) => `${model} ${task}`)
    );
    expect(declared).toEqual(["Kling-v4 R2V"]);
    for (const [label, base] of cases) expect(issues(base), label).toEqual([]);
    expect(issues(kling)).toEqual([]);
  });

  it.each(cases)(
    "accepts element_ids without handles again on %s",
    (_, base) => {
      expect(issues(base, { element_ids: [1] })).toEqual([]);
      expect(issues(base, { element_ids: [1, 2, 3] })).toEqual([]);
    }
  );

  it.each(cases)(
    "accepts element_handles without IDs again on %s",
    (_, base) => {
      expect(issues(base, { element_handles: ["hero"] })).toEqual([]);
      expect(issues(base, { element_handles: ["a", "b", "c"] })).toEqual([]);
    }
  );

  it.each(cases)(
    "accepts element_ids and element_handles of unequal length again on %s",
    (_, base) => {
      expect(
        issues(base, { element_ids: [1, 2], element_handles: ["a"] })
      ).toEqual([]);
      expect(
        issues(base, { element_ids: [1], element_handles: ["a", "b", "c"] })
      ).toEqual([]);
    }
  );

  it.each(cases)(
    "accepts the IDs and handle names Kling-v4 refuses again on %s",
    (_, base) => {
      for (const videoConfig of [
        { element_ids: [1, 1], element_handles: ["a", "b"] },
        { element_ids: [0], element_handles: ["a"] },
        { element_ids: [-2], element_handles: ["a"] },
        { element_ids: [1], element_handles: ["a b"] },
        { element_ids: [1], element_handles: ["@a"] },
        { element_ids: [1], element_handles: [" "] },
        { element_ids: [1, 2], element_handles: ["a", "a"] },
      ])
        expect(issues(base, videoConfig), JSON.stringify(videoConfig)).toEqual(
          []
        );
      // A handle may repeat a subject name.
      if ("src_image_urls" in base)
        expect(
          issues(
            base,
            { element_ids: [1], element_handles: ["hero"] },
            { subject_to_image_ids: { hero: [0] } }
          )
        ).toEqual([]);
    }
  );

  it.each(cases)(
    "still refuses more than 3 element_ids or element_handles on %s",
    (_, base) => {
      const ids = `video_config.element_ids: ${base.model} accepts at most 3 element_ids; got 4`;
      const handles = `video_config.element_handles: ${base.model} accepts at most 3 element_handles; got 4`;
      expect(issues(base, { element_ids: [1, 2, 3, 4] })).toEqual([ids]);
      expect(issues(base, { element_handles: ["a", "b", "c", "d"] })).toEqual([
        handles,
      ]);
      expect(
        issues(base, {
          element_ids: [1, 2, 3, 4],
          element_handles: ["a", "b", "c", "d"],
        })
      ).toEqual([ids, handles]);
    }
  );

  it.each(cases)(
    "leaves voice_references, audio_source and image_roles unchecked on %s",
    (_, base) => {
      for (const videoConfig of [
        { voice_references: { a: "1", b: "2", c: "3", d: "4" } },
        { voice_references: { a: " " } },
        { voice_references: { "a b": "1", "@c": "2" } },
        {
          element_ids: [1],
          element_handles: ["v"],
          voice_references: { v: "1" },
        },
        { audio_source: "native", audio: false },
        { audio_source: "original" },
        { audio_source: "original", voice_references: { a: "1" } },
        { image_roles: ["reference_image", "reference_image"] },
        { image_roles: ["last_frame", "first_frame", "first_frame"] },
      ])
        expect(issues(base, videoConfig), JSON.stringify(videoConfig)).toEqual(
          []
        );
    }
  );

  it("keeps the Kling-v4 R2V refusals", () => {
    const pairing =
      "video_config.element_ids: Provide one handle per unique positive element ID";
    const names =
      "video_config.element_handles: Reference names must be unique without spaces or @";
    expect(issues(kling, { element_ids: [1] })).toEqual([pairing]);
    expect(issues(kling, { element_handles: ["hero"] })).toEqual([pairing]);
    expect(
      issues(kling, { element_ids: [1, 2], element_handles: ["a"] })
    ).toEqual([pairing]);
    expect(
      issues(kling, { element_ids: [1, 1], element_handles: ["a", "b"] })
    ).toEqual([pairing]);
    expect(issues(kling, { element_ids: [0], element_handles: ["a"] })).toEqual(
      [pairing]
    );
    expect(
      issues(kling, { element_ids: [1], element_handles: ["a b"] })
    ).toEqual([names]);
    expect(
      issues(
        kling,
        { element_ids: [1], element_handles: ["cat"] },
        { subject_to_image_ids: { cat: [0] } }
      )
    ).toEqual([names]);
    expect(
      issues(kling, {
        element_ids: [1, 2, 3, 4, 5, 6, 7, 8],
        element_handles: ["a", "b", "c", "d", "e", "f", "g", "h"],
      })
    ).toEqual([
      "video_config.element_ids: Kling-v4 accepts at most 7 elements; got 8",
    ]);
    expect(
      issues(kling, { voice_references: { a: "1", b: "2", c: "3", d: "4" } })
    ).toEqual([
      "video_config.voice_references: At most 3 voice references are supported",
    ]);
    expect(issues(kling, { audio_source: "native", audio: false })).toEqual([
      "video_config.audio_source: Audio source conflicts with disabled audio",
    ]);
    expect(issues(kling, { audio_source: "original" })).toEqual([
      "video_config.audio_source: Original audio requires a video and cannot be combined with voices",
    ]);
    expect(
      issues(kling, { image_roles: ["reference_image", "reference_image"] })
    ).toEqual([
      "video_config.image_roles: Supply one image role per source image without keyframe_indices",
    ]);
  });

  it("keeps the 3-video cap on every task without its own R2V video cap", () => {
    // #1132 moved the cap off the src_video_urls field; every task (including
    // T2I/I2I image tasks, restored in 0.34.0) keeps the 3-video ceiling unless
    // an R2V grid declares its own (Kling-v4's 5, Seedance-2.6's 10).
    const four = { src_video_urls: [vid, vid, vid, vid] };
    expect(issues(legacy["MiniMax-H3 T2V"], {}, four)).toEqual([
      "src_video_urls: T2V accepts at most 3 source videos; got 4",
    ]);
    expect(issues(legacy["Kling-v3 I2V"], {}, four)).toContain(
      "src_video_urls: I2V accepts at most 3 source videos; got 4"
    );
    expect(issues(legacy["Acme-Video-v9 R2V"], {}, four)).toEqual([
      "src_video_urls: R2V accepts at most 3 reference videos; got 4",
    ]);
    expect(issues(legacy["Seedance-2.5 R2V"], {}, four)).not.toEqual([]);
    expect(
      issues(kling, {}, { src_video_urls: [vid, vid, vid, vid, vid] })
    ).toEqual([]);
    const t2iFour = MachGenGenerateRequestSchema.safeParse({
      model: "GPT-Image-2",
      task_type: "T2I",
      prompt: "The cat walks across the floor.",
      image_config: { width: 1024, height: 1024 },
      ...four,
    });
    expect(t2iFour.success).toBe(false);
    if (!t2iFour.success) {
      expect(
        t2iFour.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`)
      ).toEqual(["src_video_urls: T2I accepts at most 3 source videos; got 4"]);
    }
  });
});
