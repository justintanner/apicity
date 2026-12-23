import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import {
  createMachGen,
  MachGenError,
  MACHGEN_VIDEO_GRIDS,
  MACHGEN_VIDEO_MODEL_TASK_TYPES,
  MACHGEN_VIDEO_RECAST,
  MACHGEN_VIDEO_SHARPEN,
  MACHGEN_VIDEO_UPSCALE,
  MachGenEditConfigSchema,
  MachGenGenerateRequestSchema,
  type MachGenGenerateRequest,
} from "@apicity/machgen";
import { setupPolly, teardownPolly } from "../harness";
import {
  CAT,
  machgenPayload,
  MACHGEN_CASES,
  MACHGEN_REF_VIDEO,
  MACHGEN_SHARPEN_SOURCE,
  MACHGEN_UPSCALE_SOURCE,
  machgenRecastPayload,
} from "../machgen-helpers";

// Allowed values copied from MachGen's 400 responses on 2026-10-25.
const evidence = JSON.parse(
  readFileSync(
    "tests/fixtures/machgen-evidence/machgen-grids-2026-10-25.json",
    {
      encoding: "utf8",
    }
  )
) as {
  grids: Record<
    string,
    Record<
      string,
      { heights: number[]; durations: number[]; aspectRatios?: string[] }
    >
  >;
  taskTypes: Record<string, string[]>;
  upscale: Record<string, { heights: number[]; engines?: string[] }>;
};

// MiniMax-H3-Turbo's 1-15 s grids from the model list and 400s on 2026-11-11;
// they replace the 2026-10-25 entry (4-15 s).
const turboEvidence = JSON.parse(
  readFileSync(
    "tests/fixtures/machgen-evidence/machgen-turbo-durations-2026-11-11.json",
    { encoding: "utf8" }
  )
) as Pick<typeof evidence, "grids"> & {
  probes: Array<{
    label: string;
    status: number;
    response: { detail: string };
  }>;
};

// MiniMax-H3's and MiniMax-H3-Turbo's heights with 540 from MachGen's 400s on
// 2026-11-18; they replace the earlier entries' heights.
const heightsEvidence = JSON.parse(
  readFileSync(
    "tests/fixtures/machgen-evidence/machgen-h3-heights-2026-11-18.json",
    { encoding: "utf8" }
  )
) as Pick<typeof evidence, "grids"> & {
  probes: Array<{
    label: string;
    request: { model: string; task_type: string };
    status: number;
    response: { detail: string };
  }>;
  accessProbes: Array<{
    label: string;
    request: MachGenGenerateRequest;
    status: number;
    response: { detail: string };
  }>;
  modelList: { heights: Record<string, Record<string, number[]>> };
};

// Gemini-Omni-1.2-Flash from this account's model list on 2026-11-19.
const geminiOmniEvidence = JSON.parse(
  readFileSync(
    "tests/fixtures/machgen-evidence/machgen-gemini-omni-2026-11-19.json",
    { encoding: "utf8" }
  )
) as Pick<typeof evidence, "grids" | "taskTypes" | "upscale">;

// Seedance-2.5-Flash from this account's model list on 2026-11-25.
const seedanceFlashEvidence = JSON.parse(
  readFileSync(
    "tests/fixtures/machgen-evidence/machgen-seedance-2-5-flash-2026-11-25.json",
    { encoding: "utf8" }
  )
) as Pick<typeof evidence, "grids" | "taskTypes"> & {
  modelList: Record<
    string,
    { r2vReferences: { images: number; videos: number; audios: number } }
  >;
};

// Seedance-2.6 from this account's model list and 400s on 2026-12-23.
const seedance26Evidence = JSON.parse(
  readFileSync(
    "tests/fixtures/machgen-evidence/machgen-seedance-2-6-2026-12-23.json",
    { encoding: "utf8" }
  )
) as Pick<typeof evidence, "grids" | "taskTypes">;

// Kling-v4.5-preview from this account's model list and 400s on 2026-12-23.
const kling45Evidence = JSON.parse(
  readFileSync(
    "tests/fixtures/machgen-evidence/machgen-kling-v4-5-preview-2026-12-23.json",
    { encoding: "utf8" }
  )
) as Pick<typeof evidence, "grids" | "taskTypes">;

// Seedance-2.5 2160p from this account's model list and one height 400
// on 2026-11-25. The 2026-10-25 grid stopped at 1080.
const seedance2160Evidence = JSON.parse(
  readFileSync(
    "tests/fixtures/machgen-evidence/machgen-seedance-2-5-2160-2026-11-25.json",
    { encoding: "utf8" }
  )
) as Pick<typeof evidence, "grids"> & {
  probes: Array<{
    label: string;
    status: number;
    request: { model: string; task_type: string };
    response: { detail: string };
  }>;
  wallet: {
    before: { balance_micros: number };
    after: { balance_micros: number };
  };
  modelList: { heights: Record<string, Record<string, number[]>> };
};

// Kling-v4 I2V from this account's model list, MachGen's 400s and 403s, the
// pricebook and the web app's contract on 2026-12-17.
const klingV4Evidence = JSON.parse(
  readFileSync(
    "tests/fixtures/machgen-evidence/machgen-kling-v4-i2v-2026-12-17.json",
    { encoding: "utf8" }
  )
) as Pick<typeof evidence, "grids" | "taskTypes"> & {
  fps: number[];
  promptChars: { ascii: number; nonAscii: number };
  modelList: {
    surfaces: string[];
    i2v: {
      heights: number[];
      durations: number[];
      aspect_ratios: string[];
      supports_last_frame: boolean;
      max_prompt_chars: number;
    };
  };
  wallet: {
    before: { balance_micros: number };
    after: { balance_micros: number };
  };
  probes: Array<{
    label: string;
    request: Record<string, unknown>;
    promptRuns?: Array<[string, number]>;
    status: number;
    response: string;
  }>;
};

// Kling-v4 R2V from this account's model list, MachGen's 400s and 403s, the
// pricebook and the web app's contract on 2026-12-17.
const klingV4R2vEvidence = JSON.parse(
  readFileSync(
    "tests/fixtures/machgen-evidence/machgen-kling-v4-r2v-2026-12-17.json",
    { encoding: "utf8" }
  )
) as Pick<typeof evidence, "grids" | "taskTypes"> & {
  modelList: {
    surfaces: string[];
    r2v: {
      heights: number[];
      durations: number[];
      aspect_ratios: string[];
      max_prompt_chars: number;
      max_reference_images: number;
      max_reference_videos: number;
      max_reference_audios: number | null;
      min_reference_inputs: number;
      max_reference_inputs: number;
      operations: string[];
      edit_duration: string;
    };
  };
  wallet: {
    before: { balance_micros: number };
    after: { balance_micros: number };
  };
  probes: Array<{
    label: string;
    request: Record<string, unknown>;
    promptRuns?: Array<[string, number]>;
    status: number;
    response: string;
  }>;
};

// SHARPEN rules and heights from MachGen's quote on 2026-10-31.
const sharpenEvidence = JSON.parse(
  readFileSync(
    "tests/fixtures/machgen-evidence/machgen-sharpen-2026-10-31.json",
    { encoding: "utf8" }
  )
) as {
  sharpen: Record<string, { heights: number[] }>;
  probes: Array<{ label: string; status: number; response: unknown }>;
};

// RECAST rules from MachGen's generate 400s and model list on 2026-12-17.
const recastEvidence = JSON.parse(
  readFileSync(
    "tests/fixtures/machgen-evidence/machgen-recast-2026-12-17.json",
    { encoding: "utf8" }
  )
) as {
  recast: Record<
    string,
    {
      heights: number[];
      durations: number[];
      fps: number[];
      maxPromptChars: number;
    }
  >;
  editScopes: string[];
  targetMaxChars: number;
  pricebook: { task_type: string; height: number; unit_price_micros: number };
  modelList: {
    taskTypes: string[];
    recast: {
      heights: number[];
      durations: number[];
      max_reference_videos: number;
      max_prompt_chars: number;
    };
  };
  wallet: {
    before: { balance_micros: number };
    after: { balance_micros: number };
  };
  probes: Array<{
    label: string;
    endpoint?: string;
    status: number;
    request: Record<string, unknown>;
    response: string;
  }>;
};

const issues = (overrides: Record<string, unknown>, index = 0) => {
  const result = MachGenGenerateRequestSchema.safeParse({
    ...machgenPayload(index, "I2V"),
    ...overrides,
  });
  return result.success
    ? []
    : result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
};

describe("MachGen", () => {
  it("pins every T2V, I2V and R2V grid to MachGen's own 400 responses", () => {
    const grids = {
      ...evidence.grids,
      ...turboEvidence.grids,
      ...heightsEvidence.grids,
      ...geminiOmniEvidence.grids,
      ...seedanceFlashEvidence.grids,
      ...seedance2160Evidence.grids,
      ...seedance26Evidence.grids,
      ...kling45Evidence.grids,
      "Kling-v4": {
        ...klingV4Evidence.grids["Kling-v4"],
        ...klingV4R2vEvidence.grids["Kling-v4"],
      },
    };
    // Each Turbo 400 names the grid the fixture pins.
    for (const probe of turboEvidence.probes)
      expect(probe.response.detail, probe.label).toContain(
        "allowed durations: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]"
      );
    // Each height 400 names the heights the fixture pins.
    const heightProbes = heightsEvidence.probes.filter((p) => p.status === 400);
    expect(heightProbes).toHaveLength(6);
    for (const probe of heightProbes) {
      const { model, task_type } = probe.request;
      expect(probe.response.detail, probe.label).toContain(
        `does not support ${task_type} height=999; allowed heights: ` +
          `[${heightsEvidence.grids[model]![task_type]!.heights.join(", ")}]`
      );
    }
    expect(seedance2160Evidence.probes).toHaveLength(1);
    const seedance2160 = seedance2160Evidence.probes[0]!;
    expect(seedance2160.status).toBe(400);
    expect(seedance2160.response.detail).toContain(
      "allowed heights: [" +
        seedance2160Evidence.grids["Seedance-2.5"]!.T2V!.heights.join(", ") +
        "]"
    );
    expect(seedance2160Evidence.wallet.before.balance_micros).toBe(
      seedance2160Evidence.wallet.after.balance_micros
    );
    for (const task of ["T2V", "I2V", "R2V"]) {
      expect(
        seedance2160Evidence.modelList.heights["Seedance-2.5"]![task]
      ).toEqual(seedance2160Evidence.grids["Seedance-2.5"]![task]!.heights);
    }
    for (const task of ["T2V", "I2V", "R2V"] as const) {
      const payload = machgenPayload(1, task);
      payload.video_config = { ...payload.video_config, height: 2160 };
      expect(
        MachGenGenerateRequestSchema.safeParse(payload).success,
        task
      ).toBe(true);
    }
    expect(Object.keys(MACHGEN_VIDEO_GRIDS).sort()).toEqual(
      Object.keys(grids).sort()
    );
    for (const [model, tasks] of Object.entries(grids))
      for (const [task, grid] of Object.entries(tasks)) {
        const ours = MACHGEN_VIDEO_GRIDS[model]?.[task as "T2V" | "I2V"];
        expect(ours?.heights, `${model} ${task}`).toEqual(grid.heights);
        expect(ours?.durations, `${model} ${task}`).toEqual(grid.durations);
        expect(ours?.aspectRatios, `${model} ${task}`).toEqual(
          grid.aspectRatios
        );
      }
    const endFrame = Object.entries(MACHGEN_VIDEO_GRIDS)
      .filter(([, grid]) => grid.I2V?.endFrame)
      .map(([model]) => model);
    expect(endFrame).toEqual([
      "LTX-2.3-Pro",
      "Vidu-Q3-Turbo",
      "Vidu-Q3-Pro",
      "MiniMax-H3",
      "MiniMax-H3-Turbo",
      "Seedance-2.5",
      "Seedance-2.0",
      "Seedance-2.0-Fast",
      "Seedance-2.0-Mini",
      "Kling-v3",
      "Alibaba-Wan-3.0",
      "Gemini-Omni-1.2-Flash",
      "Seedance-2.5-Flash",
      "Kling-v4",
      "Seedance-2.6",
      "Kling-v4.5-preview",
    ]);
    const loneEndFrame = Object.entries(MACHGEN_VIDEO_GRIDS)
      .filter(([, grid]) => grid.I2V?.loneEndFrame)
      .map(([model]) => model);
    expect(loneEndFrame).toEqual([
      "MiniMax-H3",
      "MiniMax-H3-Turbo",
      "Kling-v4",
      "Kling-v4.5-preview",
    ]);
    const r2v = Object.entries(MACHGEN_VIDEO_MODEL_TASK_TYPES)
      .filter(([, tasks]) => (tasks as readonly string[]).includes("R2V"))
      .map(([model]) => model);
    expect(r2v).toHaveLength(20);
    for (const model of r2v)
      expect(MACHGEN_VIDEO_GRIDS[model]?.R2V, model).toBeDefined();
    // Upscale tiers and engines from the quote's 400s.
    expect(MACHGEN_VIDEO_UPSCALE).toEqual({
      ...evidence.upscale,
      ...geminiOmniEvidence.upscale,
    });
    expect(MACHGEN_VIDEO_SHARPEN).toEqual(sharpenEvidence.sharpen);
    // RECAST settings from the model list, the 400s and the docs' fps.
    expect(MACHGEN_VIDEO_RECAST).toEqual(recastEvidence.recast);
    const recastList = recastEvidence.modelList.recast;
    expect(MACHGEN_VIDEO_RECAST["MiniMax-H3"]).toMatchObject({
      heights: recastList.heights,
      durations: recastList.durations,
      maxPromptChars: recastList.max_prompt_chars,
    });
    expect(recastList.max_reference_videos).toBe(1);
    const recastModels = Object.entries(MACHGEN_VIDEO_MODEL_TASK_TYPES)
      .filter(([, tasks]) => (tasks as readonly string[]).includes("RECAST"))
      .map(([model]) => model);
    expect(recastModels).toEqual(Object.keys(MACHGEN_VIDEO_RECAST));
    expect(recastEvidence.modelList.taskTypes).toContain("RECAST");
  });
  it("restates MachGen's R2V and UPSCALE rules", () => {
    const image = machgenPayload(0, "I2V").src_image_urls![0]!;
    const audio = "https://example.com/voice.mp3";
    const r2v = (overrides: Record<string, unknown>, index = 0) => {
      const result = MachGenGenerateRequestSchema.safeParse({
        ...machgenPayload(index, "R2V"),
        ...overrides,
      });
      return result.success
        ? []
        : result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
    };
    // Pixverse-V6 (case 16) takes up to three images and nothing else.
    expect(r2v({ src_image_urls: [image, image, image, image] }, 16)).toEqual([
      "src_image_urls: Pixverse-V6 R2V accepts at most 3 reference images; got 4",
    ]);
    expect(r2v({ src_video_urls: [MACHGEN_REF_VIDEO] }, 16)).toEqual([
      "src_video_urls: Pixverse-V6 R2V accepts at most 0 reference videos; got 1",
    ]);
    expect(r2v({ src_audio_urls: [audio] }, 16)).toEqual([
      "src_audio_urls: Pixverse-V6 R2V accepts at most 0 reference audio clips; got 1",
    ]);
    // Seedance-2.0-Mini (case 12).
    expect(
      r2v(
        {
          src_image_urls: Array(9).fill(image),
          src_video_urls: Array(3).fill(MACHGEN_REF_VIDEO),
          src_audio_urls: [audio],
        },
        12
      )
    ).toEqual([
      "src_image_urls: Seedance-2.0-Mini R2V accepts at most 12 reference files; got 13",
    ]);
    expect(
      r2v({ src_image_urls: undefined, src_audio_urls: [audio] }, 12)
    ).toEqual([
      "src_audio_urls: Seedance-2.0-Mini R2V audio references require at least one image or video reference",
    ]);
    expect(
      r2v(
        {
          src_image_urls: undefined,
          src_video_urls: [MACHGEN_REF_VIDEO],
          reference_video_start_secs: [1],
        },
        12
      )
    ).toEqual([
      "reference_video_start_secs: Seedance-2.0-Mini R2V reads every reference video from its start; it does not support reference_video_start_secs",
    ]);
    expect(
      r2v(
        {
          src_video_urls: [MACHGEN_REF_VIDEO],
          reference_video_operation: "edit",
        },
        12
      )
    ).toEqual([
      "reference_video_operation: Seedance-2.0-Mini R2V does not support reference_video_operation='edit'; allowed operations: reference",
    ]);
    // MiniMax-H3 (case 0) reads from an offset and takes audio alone.
    expect(
      r2v({
        src_image_urls: undefined,
        src_video_urls: [MACHGEN_REF_VIDEO],
        reference_video_start_secs: [0, 0],
      })
    ).toEqual([
      "reference_video_start_secs: reference_video_start_secs has 2 entries for 1 reference videos; they must align",
    ]);
    expect(
      r2v({
        src_video_urls: [MACHGEN_REF_VIDEO],
        reference_video_start_secs: [1],
      })
    ).toEqual([]);
    expect(r2v({ src_image_urls: undefined, src_audio_urls: [audio] })).toEqual(
      []
    );
    expect(r2v({ src_video_urls: ["ftp://example.com/clip.mp4"] })).toEqual([
      "src_video_urls.0: src_video_urls takes public http(s) URLs; reference a MachGen output with src_task_ids",
    ]);
    // An edit matches its source's length, so duration_secs is not checked.
    expect(
      r2v(
        {
          src_image_urls: undefined,
          src_video_urls: [MACHGEN_REF_VIDEO],
          reference_video_operation: "edit",
          video_config: { height: 480, duration_secs: 999 },
        },
        1
      )
    ).toEqual([]);
    expect(
      r2v(
        {
          src_video_urls: [MACHGEN_REF_VIDEO],
          subject_to_image_ids: { cat: [0] },
          subject_to_video_ids: { cat: [0] },
        },
        2
      )
    ).toEqual([
      "subject_to_video_ids.cat: subject cat appears in both subject_to_image_ids and subject_to_video_ids; a name may appear in only one map",
    ]);
    expect(r2v({ subject_to_image_ids: { cat: [3] } }, 2)).toEqual([
      "subject_to_image_ids.cat: subject_to_image_ids cat points at index 3, but there are 1 references",
    ]);
    const upscale = (overrides: Record<string, unknown>) => {
      const result = MachGenGenerateRequestSchema.safeParse({
        prompt: "",
        model: "Topaz-Video-Precision",
        task_type: "UPSCALE",
        src_task_ids: [MACHGEN_UPSCALE_SOURCE],
        video_config: { height: 1080, duration_secs: 4 },
        ...overrides,
      });
      return result.success
        ? []
        : result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
    };
    expect(upscale({})).toEqual([]);
    expect(upscale({ src_task_ids: undefined })).toEqual([
      "src_task_ids: a source video or image is required for UPSCALE",
    ]);
    expect(upscale({ video_config: { height: 1, duration_secs: 4 } })).toEqual([
      "video_config.height: Topaz-Video-Precision does not support UPSCALE height=1; allowed heights: 1080, 1440, 2160, 4320",
    ]);
    expect(upscale({ upscale_config: { engine: "starlight-hq" } })).toEqual([
      "upscale_config.engine: Topaz-Video-Precision does not support UPSCALE engine=starlight-hq; allowed engines: artemis-hq, artemis-lq, artemis-mq, gaia-cg, gaia-hq, proteus",
    ]);
    // Topaz's tuning knobs pass through untouched.
    expect(
      MachGenGenerateRequestSchema.parse({
        prompt: "",
        model: "Topaz-Video-Precision",
        task_type: "UPSCALE",
        src_task_ids: [MACHGEN_UPSCALE_SOURCE],
        upscale_config: { engine: "proteus", details: 0.2 },
        video_config: { height: 1080, duration_secs: 4 },
      }).upscale_config
    ).toEqual({ engine: "proteus", details: 0.2 });
    expect(upscale({ model: "Pixverse-V6" })).toEqual([
      "task_type: Pixverse-V6 does not support task_type=UPSCALE; allowed task types: T2V, I2V, R2V",
    ]);
    expect(
      issues({
        video_config: { height: 480, duration_secs: 1, num_frames: 22 },
      })
    ).toEqual([
      "video_config: set exactly one of duration_secs and num_frames",
    ]);
  });
  it("restates MachGen's SHARPEN rules", () => {
    const sharpen = (overrides: Record<string, unknown>) => {
      const result = MachGenGenerateRequestSchema.safeParse({
        prompt: "",
        model: "MiniMax-H3",
        task_type: "SHARPEN",
        src_task_ids: [MACHGEN_SHARPEN_SOURCE],
        video_config: { height: 480, duration_secs: 1 },
        ...overrides,
      });
      return result.success
        ? []
        : result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
    };
    // Each rule below restates a quote 400 in the evidence.
    const quoted = (label: string) =>
      sharpenEvidence.probes.find((probe) => probe.label === label)?.response;
    expect(sharpen({})).toEqual([]);
    expect(quoted("Q1-pin-480-d1")).toEqual({ cost_micros: 15000 });
    expect(
      sharpen({ video_config: { height: 768, duration_secs: 1 } })
    ).toEqual([]);
    expect(
      sharpen({ video_config: { height: 720, duration_secs: 1 } })
    ).toEqual([
      "video_config.height: MiniMax-H3 does not support SHARPEN height=720; allowed heights: 480, 768",
    ]);
    expect(quoted("Q2-height-720")).toBe(
      "MiniMax-H3 does not support SHARPEN height=720; allowed heights: [480, 768]"
    );
    expect(sharpen({ model: "Seedance-2.5" })).toEqual([
      "task_type: Seedance-2.5 does not support task_type=SHARPEN; allowed task types: T2V, I2V, R2V",
    ]);
    expect(sharpen({ src_task_ids: undefined })).toEqual([
      "src_task_ids: SHARPEN requires an owned uploaded or generated video",
    ]);
    expect(quoted("Q4-no-source")).toBe(
      "SHARPEN requires an owned uploaded or generated video"
    );
    expect(
      sharpen({ src_task_ids: undefined, src_video_urls: [MACHGEN_REF_VIDEO] })
    ).toEqual([
      "src_video_urls: SHARPEN requires an owned uploaded or generated video",
    ]);
    expect(quoted("Q15-public-video-url")).toBe(
      "SHARPEN requires an owned uploaded or generated video"
    );
    // An upload is owned: MachGen references it as @input/<artifact_path>.
    expect(
      sharpen({ src_task_ids: undefined, src_video_urls: ["@input/clip.mp4"] })
    ).toEqual([]);
    expect(
      sharpen({
        src_task_ids: [MACHGEN_SHARPEN_SOURCE, MACHGEN_UPSCALE_SOURCE],
      })
    ).toEqual(["src_task_ids: SHARPEN accepts one source video"]);
    expect(quoted("Q17-two-sources")).toBe("SHARPEN accepts one source video");
    expect(sharpen({ video_config: { height: 480, num_frames: 22 } })).toEqual([
      "video_config.num_frames: MiniMax-H3 SHARPEN does not accept num_frames",
    ]);
    expect(quoted("Q18-num-frames")).toBe(
      "MiniMax-H3 SHARPEN does not accept num_frames"
    );
  });
  it("restates MachGen's RECAST rules", () => {
    const base = machgenRecastPayload(MACHGEN_SHARPEN_SOURCE, 1);
    const recast = (overrides: Record<string, unknown>) => {
      const result = MachGenGenerateRequestSchema.safeParse({
        ...base,
        ...overrides,
      });
      return result.success
        ? []
        : result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
    };
    const config = (video: Record<string, unknown>) => ({
      video_config: { ...base.video_config, ...video },
    });
    // Each refusal below restates a generate 400 or 404 in the evidence, and
    // MachGen accepted none of the probes, so the wallet did not move.
    const probe = (label: string) => {
      const found = recastEvidence.probes.find((p) => p.label === label);
      expect(found, label).toBeDefined();
      return found!;
    };
    const said = (label: string) => probe(label).response;
    for (const p of recastEvidence.probes)
      expect([400, 404], p.label).toContain(p.status);
    expect(recastEvidence.wallet.after.balance_micros).toBe(
      recastEvidence.wallet.before.balance_micros
    );
    // The probes used this payload, varying one field each (here the height).
    expect({
      ...probe("h480").request,
      video_config: base.video_config,
    }).toEqual(base);
    expect(recast({})).toEqual([]);
    // An upload or a public URL can stand in for the task id.
    expect(
      recast({ src_task_ids: undefined, src_video_urls: ["@input/clip.mp4"] })
    ).toEqual([]);
    expect(said("input-video-bogus")).toBe("Upload not found");
    expect(
      recast({ src_task_ids: undefined, src_video_urls: [MACHGEN_REF_VIDEO] })
    ).toEqual([]);
    expect(
      recast({ src_task_ids: undefined, src_video_urls: ["@input/"] })
    ).toEqual([
      "src_video_urls.0: RECAST src_video_urls takes public http(s) URLs or nonempty @input/ references",
    ]);
    expect(said("bogus-src")).toBe(
      "Source asset 00000000-0000-4000-8000-000000000000 not found"
    );
    expect(recast({ src_task_ids: undefined })).toEqual([
      "src_video_urls: Recast requires one source video",
    ]);
    expect(said("no-source")).toBe("Recast requires one source video");
    expect(
      recast({ src_task_ids: [MACHGEN_SHARPEN_SOURCE, MACHGEN_UPSCALE_SOURCE] })
    ).toEqual(["src_video_urls: Recast requires one source video"]);
    expect(said("two-task-src")).toBe("Recast requires one source video");
    expect(recast({ src_image_urls: undefined })).toEqual([
      "src_image_urls: MiniMax-H3 RECAST accepts exactly 1 source images; got 0",
    ]);
    expect(said("bogus-src+0img")).toBe(
      "MiniMax-H3 RECAST accepts exactly 1 source images; got 0"
    );
    const image = base.src_image_urls![0]!;
    expect(recast({ src_image_urls: [image, image] })).toEqual([
      "src_image_urls: MiniMax-H3 RECAST accepts exactly 1 source images; got 2",
    ]);
    expect(said("bogus-src+2img")).toBe(
      "MiniMax-H3 RECAST accepts exactly 1 source images; got 2"
    );
    // Ten images report the RECAST cap alone, not the 9-image ceiling.
    expect(recast({ src_image_urls: Array(10).fill(image) })).toEqual([
      "src_image_urls: MiniMax-H3 RECAST accepts exactly 1 source images; got 10",
    ]);
    expect(recast({ edit_config: undefined })).toEqual([
      "edit_config: MiniMax-H3 RECAST requires edit_config",
    ]);
    expect(said("no-edit-config+h480")).toBe(
      "MiniMax-H3 RECAST requires edit_config"
    );
    expect(MachGenEditConfigSchema.shape.scope.options).toEqual(
      recastEvidence.editScopes
    );
    for (const scope of recastEvidence.editScopes)
      expect(recast({ edit_config: { scope } }), scope).toEqual([]);
    expect(recast({ edit_config: { scope: "hat" } })).toHaveLength(1);
    expect(said("bogus-scope+h480")).toBe(
      "edit_config.scope: Input should be 'person', 'head', 'clothing', 'object' or 'background'"
    );
    expect(recast({ edit_config: {} })).toHaveLength(1);
    expect(said("bogus-src+no-scope")).toBe(
      "edit_config.scope: Field required"
    );
    const limit = recastEvidence.targetMaxChars;
    expect(
      recast({ edit_config: { scope: "object", target: "t".repeat(limit) } })
    ).toEqual([]);
    expect(
      recast({
        edit_config: { scope: "object", target: "t".repeat(limit + 1) },
      })
    ).toHaveLength(1);
    expect(said("target5000")).toBe(
      `edit_config.target: String should have at most ${limit} characters`
    );
    expect(recast({ prompt: "" })).toEqual([
      "prompt: MiniMax-H3 RECAST requires a non-empty prompt",
    ]);
    expect(said("bogus-src+empty-prompt")).toBe(
      "MiniMax-H3 RECAST requires a non-empty prompt"
    );
    expect(recast({ prompt: "a".repeat(4000) })).toEqual([]);
    expect(recast({ prompt: "a".repeat(4001) })).toEqual([
      "prompt: MiniMax-H3 RECAST accepts at most 4000 prompt characters; got 4001",
    ]);
    expect(said("prompt4001")).toBe(
      "MiniMax-H3 RECAST accepts at most 4000 prompt characters; got 4001"
    );
    // Characters, not UTF-16 code units: 4000 emoji pass.
    expect(recast({ prompt: "🐈".repeat(4000) })).toEqual([]);
    expect(recast(config({ height: 480 }))).toEqual([
      "video_config.height: MiniMax-H3 does not support RECAST height=480; allowed heights: 768",
    ]);
    expect(said("h480")).toBe(
      "MiniMax-H3 does not support RECAST height=480; allowed heights: [768]"
    );
    expect(recast(config({ duration_secs: 30 }))).toEqual([]);
    expect(recast(config({ duration_secs: 999 }))).toEqual([
      `video_config.duration_secs: MiniMax-H3 does not support RECAST duration_secs=999; allowed durations: ${MACHGEN_VIDEO_RECAST["MiniMax-H3"]!.durations.join(", ")}`,
    ]);
    expect(said("bogus-src+d999")).toBe(
      `MiniMax-H3 does not support RECAST duration_secs=999; allowed durations: [${MACHGEN_VIDEO_RECAST["MiniMax-H3"]!.durations.join(", ")}]`
    );
    expect(recast(config({ fps: 30 }))).toEqual([
      "video_config.fps: MiniMax-H3 RECAST does not support fps=30; allowed frame rates: 24",
    ]);
    expect(said("bogus-src+fps30")).toBe(
      "MiniMax-H3 RECAST does not support fps=30; allowed frame rates: [24]"
    );
    expect(recast(config({ fps: undefined }))).toEqual([]);
    expect(recast(config({ aspect_ratio: "16:9" }))).toEqual([
      "video_config.aspect_ratio: MiniMax-H3 does not support configurable aspect_ratio for RECAST",
    ]);
    expect(said("bogus-src+ar169")).toBe(
      "MiniMax-H3 does not support configurable aspect_ratio for RECAST"
    );
    expect(
      recast({ video_config: { height: 768, fps: 24, num_frames: 24 } })
    ).toEqual([
      "video_config.num_frames: MiniMax-H3 RECAST does not accept num_frames",
    ]);
    expect(said("bogus-src+nf24")).toBe(
      "MiniMax-H3 RECAST does not accept num_frames"
    );
    // MachGen reached the source check with width and audio set.
    expect(said("bogus-src+w1366")).toBe(said("bogus-src"));
    expect(said("recast-audio-true")).toBe(said("bogus-src"));
    // RECAST is MiniMax-H3's alone, and edit_config belongs to RECAST.
    expect(recast({ model: "MiniMax-H3-Turbo" })).toEqual([
      "task_type: MiniMax-H3-Turbo does not support task_type=RECAST; allowed task types: T2V, I2V, R2V",
    ]);
    expect(said("turbo")).toBe(
      "MiniMax-H3-MultiMax RECAST does not accept edit_config"
    );
    expect(
      issues(
        {
          task_type: "T2V",
          src_image_urls: undefined,
          edit_config: { scope: "object" },
        },
        0
      )
    ).toEqual(["edit_config: MiniMax-H3 T2V does not accept edit_config"]);
    expect(said("t2v-edit-config-d999")).toBe(
      "MiniMax-H3 T2V does not accept edit_config"
    );
    // The upscale quote does not price RECAST.
    expect(said("q-task-d1")).toBe(
      "This endpoint prices video upscale and sharpen requests only"
    );
    expect(probe("q-task-d1").endpoint).toBe("/api/v0/upscale/quote");
  });
  it("restates MachGen's Kling-v4 I2V rules", () => {
    const kling = MACHGEN_VIDEO_GRIDS["Kling-v4"]!.I2V!;
    const list = klingV4Evidence.modelList.i2v;
    expect(MACHGEN_VIDEO_MODEL_TASK_TYPES["Kling-v4"]).toEqual(
      expect.arrayContaining(klingV4Evidence.taskTypes["Kling-v4"]!)
    );
    expect(klingV4Evidence.modelList.surfaces).toEqual(["I2V", "R2V", "T2V"]);
    expect(kling.heights).toEqual(list.heights);
    expect(kling.durations).toEqual(list.durations);
    expect(kling.aspectRatios).toEqual(list.aspect_ratios);
    expect(list.supports_last_frame).toBe(true);
    expect(kling).toMatchObject({
      endFrame: true,
      loneEndFrame: true,
      fps: klingV4Evidence.fps,
      promptChars: klingV4Evidence.promptChars,
    });
    expect(kling.promptChars!.ascii).toBe(list.max_prompt_chars);
    // Each probe paired the value under test with an off-grid height or
    // duration_secs 999. MachGen accepted none, so the wallet did not move.
    expect(klingV4Evidence.wallet.after.balance_micros).toBe(
      klingV4Evidence.wallet.before.balance_micros
    );
    const probe = (label: string) => {
      const found = klingV4Evidence.probes.find((p) => p.label === label);
      expect(found, label).toBeDefined();
      return found!;
    };
    // MachGen lists allowed values in brackets; the schema's list has none.
    const said = (label: string) => probe(label).response.replace(/[[\]]/g, "");
    const issuesOf = (label: string) => {
      const { request, promptRuns } = probe(label);
      const result = MachGenGenerateRequestSchema.safeParse({
        ...request,
        prompt: promptRuns
          ? promptRuns.map(([char, count]) => char.repeat(count)).join("")
          : request.prompt,
      });
      return result.success
        ? []
        : result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
    };
    expect(klingV4Evidence.probes).toHaveLength(21);
    for (const p of klingV4Evidence.probes)
      expect([400, 403], p.label).toContain(p.status);
    const d999 = `video_config.duration_secs: ${said("i2v-h720-d999")}`;
    // MachGen reports its first failing check; the schema reports each rule.
    expect(issuesOf("i2v-h999-d999")).toEqual([
      `video_config.height: ${said("i2v-h999-d999")}`,
      d999,
    ]);
    expect(issuesOf("i2v-h720-d2")).toEqual([
      `video_config.duration_secs: ${said("i2v-h720-d2")}`,
    ]);
    for (const label of [
      "i2v-h720-d999",
      "i2v-h2160-d999",
      // MachGen does not check audio before the duration.
      "i2v-h720-audio-d999",
      // Within the prompt limit: 26,000 ASCII, 11,000 non-ASCII code points
      // (emoji included), or 13,000 and 5,500 together.
      "i2v-prompt-a26000-d999",
      "i2v-prompt-e11000-d999",
      "i2v-prompt-a13000-e5500-d999",
      "i2v-prompt-emoji11000-d999",
    ]) {
      expect(said(label), label).toBe(said("i2v-h720-d999"));
      expect(issuesOf(label), label).toEqual([d999]);
    }
    for (const label of ["i2v-h720-ar16x9-d999", "i2v-h720-adaptive-d999"])
      expect(issuesOf(label), label).toEqual([
        `video_config.aspect_ratio: ${said(label)}`,
        d999,
      ]);
    expect(issuesOf("i2v-h720-fps30-d999")).toEqual([
      `video_config.fps: ${said("i2v-h720-fps30-d999")}`,
      d999,
    ]);
    for (const label of [
      "i2v-prompt26001-d999",
      "i2v-prompt-e11001-d999",
      "i2v-prompt-a13001-e5500-d999",
      "i2v-prompt-emoji11001-d999",
    ]) {
      expect(said(label), label).toBe(
        "Prompt exceeds the combined character limit"
      );
      const [prompt, ...rest] = issuesOf(label);
      expect(prompt, label).toMatch(
        /^prompt: Prompt exceeds the combined character limit: /
      );
      expect(rest, label).toEqual([d999]);
    }
    expect(issuesOf("i2v-3img-d999")).toEqual([
      `src_image_urls: ${said("i2v-3img-d999")}`,
      d999,
    ]);
    // MachGen checks a missing image after the duration; the schema still
    // names it.
    expect(said("i2v-0img-d999")).toBe(said("i2v-h720-d999"));
    expect(issuesOf("i2v-0img-d999")).toEqual([
      d999,
      "src_image_urls: Kling-v4 I2V accepts one source image, or two to pin a start and end frame; got 0",
    ]);
    // HDR is gated per account, so the schema accepts it as documented.
    for (const label of ["i2v-h720-hdr-d999", "i2v-h1080-hdr-d999"]) {
      expect(probe(label).status, label).toBe(403);
      expect(said(label), label).toBe(
        "Kling-v4 with dynamic_range='hdr' is not available for your account."
      );
      expect(issuesOf(label), label).toEqual([d999]);
    }
    // MachGen did not refuse an unknown dynamic range before the duration;
    // its docs allow only sdr and hdr. The field error skips the grid checks.
    expect(said("i2v-h720-dr-bogus-d999")).toBe(said("i2v-h720-d999"));
    const [range, ...others] = issuesOf("i2v-h720-dr-bogus-d999");
    expect(range).toMatch(/^video_config\.dynamic_range: /);
    expect(others).toEqual([]);
    // Both frame forms pass; MachGen checks them only on an accepted request.
    const frames = probe("i2v-h720-d999").request;
    const valid = {
      ...frames,
      video_config: { height: 720, duration_secs: 3 },
    };
    expect(MachGenGenerateRequestSchema.safeParse(valid).success).toBe(true);
    expect(
      MachGenGenerateRequestSchema.safeParse({
        ...valid,
        keyframe_indices: [-1],
      }).success
    ).toBe(true);
    expect(
      MachGenGenerateRequestSchema.safeParse({
        ...valid,
        src_image_urls: [CAT, CAT],
        keyframe_indices: [0, -1],
      }).success
    ).toBe(true);
  });
  it("restates MachGen's Kling-v4 R2V rules", () => {
    const kling = MACHGEN_VIDEO_GRIDS["Kling-v4"]!.R2V!;
    const list = klingV4R2vEvidence.modelList.r2v;
    expect(MACHGEN_VIDEO_MODEL_TASK_TYPES["Kling-v4"]).toEqual(
      klingV4R2vEvidence.taskTypes["Kling-v4"]
    );
    expect(klingV4R2vEvidence.modelList.surfaces).toEqual([
      "I2V",
      "R2V",
      "T2V",
    ]);
    expect(kling.heights).toEqual(list.heights);
    expect(kling.durations).toEqual(list.durations);
    expect(kling.aspectRatios).toEqual(list.aspect_ratios);
    expect(kling).toMatchObject({
      references: {
        images: list.max_reference_images,
        videos: list.max_reference_videos,
        audios: 0,
        total: list.max_reference_inputs,
      },
      operations: ["reference", "edit"],
      editDuration: "requested",
      maxElements: 7,
      fps: [24],
      promptChars: { ascii: 26000, nonAscii: 11000 },
    });
    expect(list.operations).toEqual(["edit", "reference"]);
    expect(list.edit_duration).toBe("requested");
    expect(klingV4R2vEvidence.wallet.after.balance_micros).toBe(
      klingV4R2vEvidence.wallet.before.balance_micros
    );
    expect(klingV4R2vEvidence.probes).toHaveLength(50);
    for (const p of klingV4R2vEvidence.probes)
      expect([400, 403], p.label).toContain(p.status);
    const probe = (label: string) => {
      const found = klingV4R2vEvidence.probes.find((p) => p.label === label);
      expect(found, label).toBeDefined();
      return found!;
    };
    const said = (label: string) => probe(label).response.replace(/[[\]]/g, "");
    const issuesOf = (label: string) => {
      const { request, promptRuns } = probe(label);
      const result = MachGenGenerateRequestSchema.safeParse({
        ...request,
        prompt: promptRuns
          ? promptRuns.map(([char, count]) => char.repeat(count)).join("")
          : request.prompt,
      });
      return result.success
        ? []
        : result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
    };
    const d999 = `video_config.duration_secs: ${said("r2v-h720-d999")}`;
    expect(issuesOf("r2v-h999-d999")).toEqual([
      `video_config.height: ${said("r2v-h999-d999")}`,
      d999,
    ]);
    expect(issuesOf("r2v-h720-d2")).toEqual([
      `video_config.duration_secs: ${said("r2v-h720-d2")}`,
    ]);
    // Edit mode on Kling-v4 still checks duration_secs.
    expect(issuesOf("r2v-op-edit-0ref-d999")).toEqual([d999]);
    expect(issuesOf("r2v-op-edit-h999-d999")).toEqual([
      `video_config.height: ${said("r2v-op-edit-h999-d999")}`,
      d999,
    ]);
    for (const label of [
      "r2v-h720-d999",
      "r2v-h2160-d999",
      "r2v-h720-ar-adaptive-d999",
      "r2v-10img-d999",
      "r2v-5vid-clean-d999",
      "r2v-10img-5vid-d999",
      "r2v-image-roles-valid-d999",
      "r2v-image-roles-first-last-only-d999",
      "r2v-image-roles-only-first-frame-d999",
      "r2v-image-roles-first-frame-plus-vid-d999",
      "r2v-image-roles-first-middle-d999",
      "r2v-image-roles-two-middle-d999",
      "r2v-voices-3-d999",
      "r2v-elements-7-d999",
      "r2v-audio-source-orig-vid-d999",
    ]) {
      expect(said(label), label).toBe(said("r2v-h720-d999"));
      expect(issuesOf(label), label).toEqual([d999]);
    }
    expect(issuesOf("r2v-h720-fps30-d999")).toEqual([
      `video_config.fps: ${said("r2v-h720-fps30-d999")}`,
      d999,
    ]);
    expect(issuesOf("r2v-prompt26001-d999")[0]).toMatch(
      /^prompt: Prompt exceeds the combined character limit: /
    );
    expect(issuesOf("r2v-11img-d999")).toEqual([
      d999,
      "src_image_urls: Kling-v4 R2V accepts at most 10 reference images; got 11",
    ]);
    expect(issuesOf("r2v-6vid-clean-d999")).toEqual([
      d999,
      "src_video_urls: Kling-v4 R2V accepts at most 5 reference videos; got 6",
    ]);
    expect(issuesOf("r2v-1aud-d999")).toEqual([
      d999,
      "src_audio_urls: Kling-v4 R2V accepts at most 0 reference audio clips; got 1",
    ]);
    expect(issuesOf("r2v-op-extend-d999")).toEqual([
      d999,
      "reference_video_operation: Kling-v4 R2V does not support reference_video_operation='extend'; allowed operations: reference, edit",
    ]);
    expect(issuesOf("r2v-start-offset-d999")).toEqual([
      d999,
      "reference_video_start_secs: Kling-v4 R2V reads every reference video from its start; it does not support reference_video_start_secs",
    ]);
    for (const label of [
      "r2v-audio-source-orig-novid-d999",
      "r2v-audio-source-orig-voice-d999",
    ])
      expect(issuesOf(label), label).toEqual([
        `video_config.audio_source: ${said(label)}`,
        d999,
      ]);
    expect(issuesOf("r2v-audio-false-source-d999")).toEqual([
      `video_config.audio_source: ${said("r2v-audio-false-source-d999")}`,
      d999,
    ]);
    expect(issuesOf("r2v-audio-source-bogus-d999")[0]).toMatch(
      /^video_config\.audio_source: /
    );
    expect(issuesOf("r2v-image-roles-mismatch-d999")).toEqual([
      `video_config.image_roles: ${said("r2v-image-roles-mismatch-d999")}`,
      d999,
    ]);
    expect(issuesOf("r2v-image-roles-bogus-d999")[0]).toMatch(
      /^video_config\.image_roles\.0: /
    );
    for (const label of [
      "r2v-image-roles-dup-first-d999",
      "r2v-image-roles-order-d999",
    ])
      expect(issuesOf(label), label).toEqual([
        `video_config.image_roles: ${said(label)}`,
        d999,
      ]);
    expect(issuesOf("r2v-voices-4-d999")).toEqual([
      `video_config.voice_references: ${said("r2v-voices-4-d999")}`,
      d999,
    ]);
    expect(issuesOf("r2v-voices-empty-id-d999")).toEqual([
      `video_config.voice_references.narrator: ${said("r2v-voices-empty-id-d999")}`,
      d999,
    ]);
    expect(issuesOf("r2v-voices-dup-handle-d999")).toEqual([
      `video_config.voice_references.cat: ${said("r2v-voices-dup-handle-d999")}`,
      d999,
    ]);
    for (const label of [
      "r2v-elements-mismatch-d999",
      "r2v-elements-zero-d999",
      "r2v-elements-dup-d999",
    ])
      expect(issuesOf(label), label).toEqual([
        `video_config.element_ids: ${said(label)}`,
        d999,
      ]);
    expect(issuesOf("r2v-elements-8-d999")).toEqual([
      "video_config.element_ids: Kling-v4 accepts at most 7 elements; got 8",
      d999,
    ]);
    expect(probe("r2v-h720-hdr-d999").status).toBe(403);
    expect(issuesOf("r2v-h720-hdr-d999")).toEqual([d999]);
    // Valid R2V payloads pass cleanly.
    const valid = {
      model: "Kling-v4",
      task_type: "R2V",
      prompt: "The cat in @cat walks across the floor.",
      src_image_urls: [CAT],
      subject_to_image_ids: { cat: [0] },
      video_config: { height: 720, aspect_ratio: "16:9", duration_secs: 3 },
    };
    expect(MachGenGenerateRequestSchema.safeParse(valid).success).toBe(true);
    expect(
      MachGenGenerateRequestSchema.safeParse({
        ...valid,
        src_video_urls: Array(5).fill(MACHGEN_REF_VIDEO),
        video_config: {
          height: 1080,
          aspect_ratio: "adaptive",
          duration_secs: 5,
          audio_source: "original",
          element_ids: [1, 2, 3, 4, 5, 6, 7],
          element_handles: ["e1", "e2", "e3", "e4", "e5", "e6", "e7"],
        },
        reference_video_operation: "edit",
      }).success
    ).toBe(true);
  });
  it("keeps MachGen's 9-image ceiling on every video task", () => {
    const image = machgenPayload(0, "I2V").src_image_urls![0]!;
    const withImages = (payload: MachGenGenerateRequest, count: number) => {
      const result = MachGenGenerateRequestSchema.safeParse({
        ...payload,
        src_image_urls: Array(count).fill(image),
      });
      return result.success
        ? []
        : result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
    };
    // R2V grids without an image cap fall back to the documented 9.
    const uncapped = Object.entries(MACHGEN_VIDEO_GRIDS)
      .filter(
        ([, grids]) => grids.R2V && grids.R2V.references?.images === undefined
      )
      .map(([model]) => model);
    expect(uncapped).toEqual([
      "Seedance-2.5",
      "Vidu-Q4-Preview",
      "Alibaba-Wan-3.0",
      "HappyHorse-1.1",
      "HappyHorse-1.0",
      "Seedance-2.5-Flash",
    ]);
    const payloads: MachGenGenerateRequest[] = [
      ...MACHGEN_CASES.flatMap(([, model], i) =>
        uncapped.includes(model) ? [machgenPayload(i, "R2V")] : []
      ),
      // An id outside the matrix, T2V, UPSCALE and SHARPEN keep it too.
      { ...machgenPayload(0, "R2V"), model: "Vidu-Q9-Max" },
      machgenPayload(0, "T2V"),
      {
        prompt: "",
        model: "Topaz-Video-Precision",
        task_type: "UPSCALE",
        src_task_ids: [MACHGEN_UPSCALE_SOURCE],
        video_config: { height: 1080, duration_secs: 4 },
      },
      {
        prompt: "",
        model: "MiniMax-H3",
        task_type: "SHARPEN",
        src_task_ids: [MACHGEN_SHARPEN_SOURCE],
        video_config: { height: 480, duration_secs: 1 },
      },
    ];
    expect(payloads).toHaveLength(9);
    for (const payload of payloads) {
      const { model, task_type } = payload;
      const noun = task_type === "R2V" ? "reference" : "source";
      expect(withImages(payload, 9), `${model} ${task_type}`).toEqual([]);
      expect(withImages(payload, 10), `${model} ${task_type}`).toEqual([
        `src_image_urls: ${task_type} accepts at most 9 ${noun} images; got 10`,
      ]);
    }
    // A lower cap reports alone: I2V's two images, or an R2V grid's own cap.
    expect(withImages(machgenPayload(0, "I2V"), 10)).toEqual([
      "src_image_urls: I2V accepts at most 2 source images; got 10",
    ]);
    expect(withImages(machgenPayload(9, "R2V"), 10)).toEqual([
      "src_image_urls: Vidu-Q3-Turbo R2V accepts at most 7 reference images; got 10",
    ]);
  });
  it("preserves the upstream invalid-key error", async () => {
    const ctx = setupPolly("machgen/invalid-key");
    try {
      const provider = createMachGen({ apiKey: "invalid-test-key" });
      let captured: unknown;
      try {
        await provider.api.v0.tasks("invalid-task-id");
      } catch (error) {
        captured = error;
      }
      expect(captured).toBeInstanceOf(MachGenError);
      expect((captured as MachGenError).status).toBe(401);
      expect((captured as MachGenError).detail).toBe("Invalid JWT");
    } finally {
      await teardownPolly(ctx);
    }
  });
});
