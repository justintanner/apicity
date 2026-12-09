import { describe, it, expect } from "vitest";

import {
  zodToJsonSchema,
  type JsonSchema,
} from "../../packages/cli/src/schema";
import {
  GoogleFlowAssetUploadRequestSchema,
  GoogleFlowCharactersListRequestSchema,
  GoogleFlowEmailRequestSchema,
  GoogleFlowImagesRequestSchema,
  GoogleFlowVideosExtendRequestSchema,
  GoogleFlowVideosRequestSchema,
  GoogleFlowVideosUpscaleRequestSchema,
  GoogleFlowVoicesCreateRequestSchema,
  GoogleFlowVoicesListRequestSchema,
} from "../../packages/provider/googleflow/src/zod";

// The model union on POST /videos and POST /videos/extend used to end in
// `.or(z.string())`, which accepted every string and defeated the enum. The
// escape hatch is now narrowed to versioned Veo aliases, so typos are
// rejected while deprecated/newer Veo point releases still validate.

const videosBase = { prompt: "a cat riding a bicycle" };
const extendBase = { mediaGenerationId: "media-1", prompt: "keep going" };

const videosModels = [
  "veo-3.1-quality",
  "veo-3.1-fast",
  "veo-3.1-lite",
  "veo-3.1-lite-low-priority",
  "omni-flash",
  "omni-flash-1.2",
];

// Omni 1.2 Flash is the only model that extends since Google removed the Veo
// models from Flow's Extend on 2026-11-18.
const extendModels = ["omni-flash-1.2"];

// Forward-looking Omni Flash identifiers the extend hatch accepts, so the
// next Omni point release does not break callers.
const omniFlashAliases = [
  "omni-flash-1.3",
  "omni-flash-2",
  "omni-flash-1.2-lite",
];

// Upstream answers 400 for every Veo id on POST /videos/extend.
const extendRejectedVeoModels = [
  "veo-3.1-fast",
  "veo-3.1-quality",
  "veo-3.1-lite",
  "veo-3.1-lite-low-priority",
];

// Deprecated and forward-looking Veo identifiers the narrowed hatch keeps
// accepting, so an upstream point release does not break callers.
const veoAliases = ["veo-2", "veo-3.0", "veo-3.0-fast", "veo-3.2-quality"];

const rejectedModels = [
  "veo-typo",
  "veo",
  "veo-",
  "nano-banana-2",
  "omni-flesh",
  "VEO-3.1-FAST",
  "veo-3.1-Fast",
  "sora-2",
  "",
];

describe("googleflow video model schemas", () => {
  describe("GoogleFlowVideosRequestSchema", () => {
    it.each(videosModels)("should accept the listed model %s", (model) => {
      const result = GoogleFlowVideosRequestSchema.safeParse({
        ...videosBase,
        model,
      });
      expect(result.success).toBe(true);
    });

    it.each(veoAliases)("should accept the Veo alias %s", (model) => {
      const result = GoogleFlowVideosRequestSchema.safeParse({
        ...videosBase,
        model,
      });
      expect(result.success).toBe(true);
    });

    it.each(rejectedModels)("should reject the model %j", (model) => {
      const result = GoogleFlowVideosRequestSchema.safeParse({
        ...videosBase,
        model,
      });
      expect(result.success).toBe(false);
      expect(result.error?.issues.length).toBeGreaterThan(0);
    });

    it("should still allow model to be omitted", () => {
      const result = GoogleFlowVideosRequestSchema.safeParse(videosBase);
      expect(result.success).toBe(true);
    });

    it("should reject a non-string model", () => {
      const result = GoogleFlowVideosRequestSchema.safeParse({
        ...videosBase,
        model: 31,
      });
      expect(result.success).toBe(false);
    });
  });

  describe("GoogleFlowVideosExtendRequestSchema", () => {
    it.each(extendModels)("should accept the listed model %s", (model) => {
      const result = GoogleFlowVideosExtendRequestSchema.safeParse({
        ...extendBase,
        model,
      });
      expect(result.success).toBe(true);
    });

    it.each(omniFlashAliases)(
      "should accept the Omni Flash alias %s",
      (model) => {
        const result = GoogleFlowVideosExtendRequestSchema.safeParse({
          ...extendBase,
          model,
        });
        expect(result.success).toBe(true);
      }
    );

    it.each([...extendRejectedVeoModels, ...veoAliases])(
      "should reject the Veo model %s",
      (model) => {
        const result = GoogleFlowVideosExtendRequestSchema.safeParse({
          ...extendBase,
          model,
        });
        expect(result.success).toBe(false);
        expect(result.error?.issues[0]?.path).toEqual(["model"]);
      }
    );

    it.each(rejectedModels)("should reject the model %j", (model) => {
      const result = GoogleFlowVideosExtendRequestSchema.safeParse({
        ...extendBase,
        model,
      });
      expect(result.success).toBe(false);
      expect(result.error?.issues.length).toBeGreaterThan(0);
    });

    // Omni 1.1 Flash (bare omni-flash) does not extend.
    it("should reject omni-flash", () => {
      const result = GoogleFlowVideosExtendRequestSchema.safeParse({
        ...extendBase,
        model: "omni-flash",
      });
      expect(result.success).toBe(false);
    });

    it("should reject a non-string model", () => {
      const result = GoogleFlowVideosExtendRequestSchema.safeParse({
        ...extendBase,
        model: 31,
      });
      expect(result.success).toBe(false);
    });

    it("should still allow model to be omitted", () => {
      expect(
        GoogleFlowVideosExtendRequestSchema.safeParse(extendBase).success
      ).toBe(true);
    });

    it.each([3, 8, 10])("should accept duration %d", (duration) => {
      expect(
        GoogleFlowVideosExtendRequestSchema.safeParse({
          ...extendBase,
          duration,
        }).success
      ).toBe(true);
    });

    it.each([2, 11, 15, 4.5, "8"])("should reject duration %j", (duration) => {
      const result = GoogleFlowVideosExtendRequestSchema.safeParse({
        ...extendBase,
        duration,
      });
      expect(result.success).toBe(false);
      expect(result.error?.issues[0]?.path).toEqual(["duration"]);
    });

    it.each(["360p", "720p"])("should accept resolution %s", (resolution) => {
      expect(
        GoogleFlowVideosExtendRequestSchema.safeParse({
          ...extendBase,
          resolution,
        }).success
      ).toBe(true);
    });

    it.each(["1080p", "480p", "4K", 720])(
      "should reject resolution %j",
      (resolution) => {
        const result = GoogleFlowVideosExtendRequestSchema.safeParse({
          ...extendBase,
          resolution,
        });
        expect(result.success).toBe(false);
        expect(result.error?.issues[0]?.path).toEqual(["resolution"]);
      }
    );

    it("should accept the documented references, count and returnSilentVideos", () => {
      const request = {
        ...extendBase,
        model: "omni-flash-1.2",
        duration: 10,
        resolution: "360p",
        referenceImage_1: "image-1",
        character_2: "character-2",
        referenceAudio_3: "Charon",
        count: 2,
        returnSilentVideos: true,
        async: true,
      };
      const result = GoogleFlowVideosExtendRequestSchema.safeParse(request);
      expect(result.success).toBe(true);
      expect(result.data).toEqual(request);
    });

    it.each(["referenceImage_4", "character_4"])(
      "should reject the over-budget slot %s",
      (slot) => {
        const result = GoogleFlowVideosExtendRequestSchema.safeParse({
          ...extendBase,
          [slot]: "media-4",
        });
        expect(result.success).toBe(false);
        expect(result.error?.issues[0]?.path).toEqual([slot]);
      }
    );

    // `seed` is no longer documented for extend, so it is no longer declared.
    // Like every undeclared field it still passes through unchanged.
    it("should pass an undeclared seed through", () => {
      const result = GoogleFlowVideosExtendRequestSchema.safeParse({
        ...extendBase,
        seed: 7,
      });
      expect(result.success).toBe(true);
      expect(result.data).toMatchObject({ seed: 7 });
    });

    it("should describe model as the listed id plus the Omni Flash alias", () => {
      const schema = zodToJsonSchema(
        GoogleFlowVideosExtendRequestSchema
      ) as JsonSchema & { properties: Record<string, JsonSchema> };
      expect(JSON.stringify(schema.properties.model)).toContain(
        "omni-flash-1.2"
      );
      expect(JSON.stringify(schema.properties.model)).not.toContain("veo-");
      expect(Object.keys(schema.properties)).toEqual(
        expect.arrayContaining([
          "duration",
          "resolution",
          "referenceImage_3",
          "character_3",
          "referenceAudio_3",
          "returnSilentVideos",
        ])
      );
      expect(Object.keys(schema.properties)).not.toContain("seed");
    });
  });

  // GF-S3: with `model` omitted the request routes to the default branch,
  // veo-3.1-lite since Google retired Veo 3.1 Fast on 2026-12-05 (ac-w03y60),
  // which accepts 4/6/8 and rejects 10. duration 10 is omni-only among the
  // enumerated models.
  describe("GoogleFlowVideosRequestSchema duration", () => {
    it.each([4, 6, 8])(
      "accepts duration %i when model is omitted (routes to veo-3.1-lite)",
      (duration) => {
        const result = GoogleFlowVideosRequestSchema.safeParse({
          ...videosBase,
          duration,
        });
        expect(result.success).toBe(true);
      }
    );

    it("rejects duration 10 when model is omitted (lite branch caps at 8)", () => {
      const result = GoogleFlowVideosRequestSchema.safeParse({
        ...videosBase,
        duration: 10,
      });
      expect(result.success).toBe(false);
    });

    it("accepts duration 10 on omni-flash", () => {
      const result = GoogleFlowVideosRequestSchema.safeParse({
        ...videosBase,
        model: "omni-flash",
        duration: 10,
      });
      expect(result.success).toBe(true);
    });

    it.each([0, 5, 12, 8.5])("should reject duration %s", (duration) => {
      const result = GoogleFlowVideosRequestSchema.safeParse({
        ...videosBase,
        duration,
      });
      expect(result.success).toBe(false);
    });
  });
});

// GF-S3: GoogleFlowVideosRequestSchema is now an ordered per-model z.union.
// Each row pins one routing/narrowing invariant. safeParse cases are spread
// onto the prompt-bearing base — `prompt` stays required, so a bare {model,…}
// would otherwise fail on the missing-prompt issue instead of the intended one
// (plan-review note N1).
const videosMatrix: Array<[Record<string, unknown>, boolean]> = [
  // duration truth table
  [{ model: "veo-3.1-quality", duration: 8 }, true],
  [{ model: "veo-3.1-quality", duration: 4 }, false],
  [{ duration: 10 }, false], // model omitted ⇒ lite default rejects 10
  [{ model: "omni-flash", duration: 10 }, true],
  // aspectRatio: omni-flash closed enum vs the Veo numeric hatch
  [{ model: "omni-flash", aspectRatio: "1:1" }, false],
  [{ model: "omni-flash", aspectRatio: "landscape" }, true],
  [{ model: "veo-3.1-fast", aspectRatio: "16:9" }, true],
  [{ model: "veo-3.1-fast", aspectRatio: "landscap" }, false],
  // model routing: unlisted alias parses; enumerated id cannot launder through
  // the fallback (routing invariant 2)
  [{ model: "veo-3.2-fast", duration: 10 }, true],
  [{ model: "veo-3.1-fast", duration: 10 }, false],
  [{ model: "veo-typo" }, false],
  // reference-slot budgets (plan-review finding F1)
  [{ model: "veo-3.1-quality", referenceImage_1: "x" }, false],
  [{ model: "veo-3.1-fast", referenceImage_4: "x" }, false],
  [{ model: "veo-3.1-fast", referenceImage_3: "x" }, true],
  [{ model: "omni-flash", referenceImage_7: "x" }, true],
  [{ model: "omni-flash", referenceImage_8: "x" }, false],
  // R2V duration (F2): an absent duration is valid; an explicit non-8 rejected
  [{ model: "veo-3.1-fast", referenceImage_1: "x" }, true],
  [{ model: "veo-3.1-fast", referenceImage_1: "x", duration: 8 }, true],
  [{ model: "veo-3.1-fast", referenceImage_1: "x", duration: 4 }, false],
  // keyframe pairing + reference/keyframe exclusivity
  [{ endImage: "y" }, false],
  [{ startImage: "s", endImage: "y" }, true],
  [{ model: "veo-3.1-fast", referenceImage_1: "x", startImage: "s" }, false],
  // omni V2V: explicit duration forbidden alongside referenceVideo_1
  [{ model: "omni-flash", referenceVideo_1: "v" }, true],
  [{ model: "omni-flash", referenceVideo_1: "v", duration: 8 }, false],
  // omni frame-index window: requires referenceVideo_1, end > start
  [
    {
      model: "omni-flash",
      referenceVideo_1: "v",
      startFrameIndex_1: 10,
      endFrameIndex_1: 20,
    },
    true,
  ],
  [
    {
      model: "omni-flash",
      referenceVideo_1: "v",
      startFrameIndex_1: 20,
      endFrameIndex_1: 10,
    },
    false,
  ],
  [{ model: "omni-flash", startFrameIndex_1: 10, endFrameIndex_1: 20 }, false],
  // resolution (ac-benilg): omni-flash declares 360p | 720p, so a typo is
  // caught locally. Veo publishes no 360p variant and upstream rejects it on a
  // Veo model, so every enumerated Veo branch rejects it too, the default
  // (model omitted) included. Other values pass through Veo like any
  // undeclared field, and the alias fallback stays permissive.
  [{ model: "omni-flash", resolution: "360p" }, true],
  [{ model: "omni-flash", resolution: "720p" }, true],
  [{ model: "omni-flash", resolution: "1080p" }, false],
  [{ model: "omni-flash", resolution: "360" }, false],
  [{ resolution: "360p" }, false],
  [{ model: "veo-3.1-fast", resolution: "360p" }, false],
  [{ model: "veo-3.1-quality", resolution: "360p" }, false],
  [{ model: "veo-3.1-lite", resolution: "360p" }, false],
  [{ model: "veo-3.1-lite-low-priority", resolution: "360p" }, false],
  [{ model: "veo-3.1-fast", resolution: "720p" }, true],
  [{ model: "veo-3.2-fast", resolution: "360p" }, true],
  // omni-flash-1.2 (ac-5kldja): 3..15 s whole seconds (3..10 s in I2V-FL),
  // closed landscape/portrait enum, resolution 360p|720p, up to 10 references,
  // V2V trim window 0-359 / 1-360 (15 s at 24 fps), returnSilentVideos.
  [{ model: "omni-flash-1.2", duration: 3 }, true],
  [{ model: "omni-flash-1.2", duration: 5 }, true],
  [{ model: "omni-flash-1.2", duration: 8 }, true],
  [{ model: "omni-flash-1.2", duration: 10 }, true],
  [{ model: "omni-flash-1.2", duration: 15 }, true],
  [{ model: "omni-flash-1.2", duration: 2 }, false],
  [{ model: "omni-flash-1.2", duration: 16 }, false],
  [{ model: "omni-flash-1.2", duration: 7.5 }, false],
  [
    {
      model: "omni-flash-1.2",
      startImage: "s",
      endImage: "e",
      duration: 10,
    },
    true,
  ],
  [
    {
      model: "omni-flash-1.2",
      startImage: "s",
      endImage: "e",
      duration: 11,
    },
    false,
  ],
  [{ model: "omni-flash-1.2", aspectRatio: "landscape" }, true],
  [{ model: "omni-flash-1.2", aspectRatio: "portrait" }, true],
  [{ model: "omni-flash-1.2", aspectRatio: "1:1" }, false],
  [{ model: "omni-flash-1.2", resolution: "360p" }, true],
  [{ model: "omni-flash-1.2", resolution: "720p" }, true],
  [{ model: "omni-flash-1.2", resolution: "1080p" }, false],
  [{ model: "omni-flash-1.2", referenceImage_10: "x" }, true],
  [{ model: "omni-flash-1.2", character_10: "c" }, true],
  [{ model: "omni-flash-1.2", referenceImage_11: "x" }, false],
  [{ model: "omni-flash-1.2", character_11: "c" }, false],
  [{ model: "omni-flash-1.2", referenceVideo_1: "v" }, true],
  [{ model: "omni-flash-1.2", referenceVideo_1: "v", duration: 8 }, false],
  [
    {
      model: "omni-flash-1.2",
      referenceVideo_1: "v",
      startImage: "s",
    },
    false,
  ],
  [
    {
      model: "omni-flash-1.2",
      referenceVideo_1: "v",
      startFrameIndex_1: 0,
      endFrameIndex_1: 360,
    },
    true,
  ],
  [
    {
      model: "omni-flash-1.2",
      referenceVideo_1: "v",
      startFrameIndex_1: 0,
      endFrameIndex_1: 361,
    },
    false,
  ],
  [
    {
      model: "omni-flash-1.2",
      referenceVideo_1: "v",
      startFrameIndex_1: 120,
      endFrameIndex_1: 120,
    },
    false,
  ],
  [
    { model: "omni-flash-1.2", startFrameIndex_1: 0, endFrameIndex_1: 72 },
    false,
  ],
  [{ model: "omni-flash-1.2", returnSilentVideos: true }, true],
];

// Both committed POST /videos recordings must still parse unchanged (REQ-012).
const recordedVideosRequests: Array<[string, Record<string, unknown>]> = [
  [
    "google-flow_3038927025/i2v_2225424348",
    {
      model: "veo-3.1-quality",
      aspectRatio: "16:9",
      startImage: "test-asset-123",
    },
  ],
  [
    "google-flow_3038927025/omni-i2v_568603646",
    {
      model: "omni-flash",
      aspectRatio: "landscape",
      startImage: "test-omni-asset-123",
    },
  ],
];

describe("GoogleFlowVideosRequestSchema per-model union (GF-S3)", () => {
  it.each(videosMatrix)("safeParse(%j) success === %s", (input, expected) => {
    const result = GoogleFlowVideosRequestSchema.safeParse({
      ...videosBase,
      ...input,
    });
    expect(result.success).toBe(expected);
  });

  it.each(recordedVideosRequests)(
    "parses the committed recorded request %s",
    (_name, body) => {
      const result = GoogleFlowVideosRequestSchema.safeParse({
        ...videosBase,
        ...body,
      });
      expect(result.success).toBe(true);
    }
  );

  // REQ-013 / OQ-3: the union renders as JSON-Schema `anyOf` with a per-model
  // `const` model on each enumerated branch (so agent autocomplete in
  // `apicity describe` keeps every listed id), plus the alias-fallback pattern
  // branch.
  it("renders as anyOf with per-model const model values (apicity describe)", () => {
    const json = zodToJsonSchema(GoogleFlowVideosRequestSchema);
    const branches = json.anyOf as JsonSchema[] | undefined;
    expect(Array.isArray(branches)).toBe(true);
    const modelConsts = (branches ?? [])
      .map((branch) => {
        const props = (branch.properties ?? {}) as Record<string, JsonSchema>;
        return props.model?.const;
      })
      .filter((value): value is string => typeof value === "string");
    expect(modelConsts).toEqual(
      expect.arrayContaining([
        "veo-3.1-fast",
        "veo-3.1-quality",
        "veo-3.1-lite",
        "veo-3.1-lite-low-priority",
        "omni-flash",
        "omni-flash-1.2",
      ])
    );
  });

  // ac-w03y60 AC-3: Google retired veo-3.1-fast, veo-3.1-quality and
  // omni-flash on 2026-12-05, and upstream still runs all three, so their
  // branches stay. The default moved to veo-3.1-lite: its branch is the only
  // one whose model is optional (routing invariant 1), and nothing injects it.
  it("makes model optional on the veo-3.1-lite branch only", () => {
    const json = zodToJsonSchema(GoogleFlowVideosRequestSchema);
    const branches = (json.anyOf as JsonSchema[] | undefined) ?? [];
    const optional = branches
      .filter(
        (branch) => !((branch.required ?? []) as string[]).includes("model")
      )
      .map((branch) => {
        const props = (branch.properties ?? {}) as Record<string, JsonSchema>;
        return props.model?.const;
      });
    expect(optional).toEqual(["veo-3.1-lite"]);
    const parsed = GoogleFlowVideosRequestSchema.parse({ prompt: "a cat" });
    expect(parsed).toEqual({ prompt: "a cat" });
    expect("model" in parsed).toBe(false);
    for (const model of [
      "veo-3.1-fast",
      "veo-3.1-quality",
      "veo-3.1-lite",
      "veo-3.1-lite-low-priority",
      "omni-flash",
      "omni-flash-1.2",
      "veo-3.2-fast",
    ]) {
      expect(
        GoogleFlowVideosRequestSchema.safeParse({ prompt: "a cat", model })
          .success,
        model
      ).toBe(true);
    }
  });

  // ac-benilg / ac-5kldja: `apicity describe` shows resolution on the Omni
  // branches only, with its values and each model's documented cost note.
  it("describes resolution on the omni-flash and omni-flash-1.2 branches only", () => {
    const json = zodToJsonSchema(GoogleFlowVideosRequestSchema);
    const branches = (json.anyOf as JsonSchema[] | undefined) ?? [];
    const byModel = new Map(
      branches.map((branch) => {
        const props = (branch.properties ?? {}) as Record<string, JsonSchema>;
        return [props.model?.const, props] as const;
      })
    );
    const omni = byModel.get("omni-flash");
    expect(omni?.resolution?.enum).toEqual(["360p", "720p"]);
    expect(omni?.resolution?.description).toContain("default 720p");
    // omni-flash runs as omni-flash-1.2 since 2026-12-05 (ac-w03y60).
    expect(omni?.resolution?.description).toContain("a third of the credits");
    const omni12 = byModel.get("omni-flash-1.2");
    expect(omni12?.resolution?.enum).toEqual(["360p", "720p"]);
    expect(omni12?.resolution?.description).toContain("default 720p");
    expect(omni12?.resolution?.description).toContain("a third of the credits");
    for (const model of [
      "veo-3.1-fast",
      "veo-3.1-quality",
      "veo-3.1-lite",
      "veo-3.1-lite-low-priority",
    ]) {
      expect(byModel.get(model)?.resolution, model).toBeUndefined();
    }
  });

  it("points the Veo 360p rejection at the resolution field", () => {
    const result = GoogleFlowVideosRequestSchema.safeParse({
      ...videosBase,
      model: "veo-3.1-quality",
      resolution: "360p",
    });
    expect(result.success).toBe(false);
    // zod 4 nests each union branch's issues under `errors`.
    interface Issue {
      path: PropertyKey[];
      message: string;
      errors?: Issue[][];
    }
    const flatten = (issues: Issue[]): Issue[] =>
      issues.flatMap((issue) => [
        issue,
        ...flatten((issue.errors ?? []).flat()),
      ]);
    const issues = flatten((result.error?.issues ?? []) as Issue[]);
    expect(
      issues.some(
        (issue) =>
          issue.path.join(".") === "resolution" &&
          issue.message.includes("omni-flash only")
      )
    ).toBe(true);
  });
});

// GF-S2 tightens GoogleFlowImagesRequestSchema: `model` now uses the open-enum
// + nano-banana family-alias hatch (a typo like "nano-banna-2" no longer slips
// through a bare `.or(z.string())`, and foreign families like "gpt-image-1" /
// "veo-3.1-fast" are rejected), `seed` carries the documented `>= 0` bound, and
// `aspectRatio: "auto"` is rejected unless an image-to-image reference input
// (reference_* or character_*) is present.
const imagesCases: Array<[Record<string, unknown>, boolean]> = [
  // model: listed ids, a well-formed unlisted alias, and deprecated aliases
  [{ prompt: "x", model: "nano-banana-pro" }, true],
  [{ prompt: "x", model: "nano-banana-3" }, true],
  [{ prompt: "x", model: "nano-banana" }, true],
  [{ prompt: "x", model: "imagen-4" }, true],
  // model: a misspelled stem and foreign families are rejected
  [{ prompt: "x", model: "nano-banna-2" }, false],
  [{ prompt: "x", model: "gpt-image-1" }, false],
  [{ prompt: "x", model: "veo-3.1-fast" }, false],
  // seed: documented lower bound of 0
  [{ prompt: "x", seed: 0 }, true],
  [{ prompt: "x", seed: 5 }, true],
  [{ prompt: "x", seed: -1 }, false],
  // aspectRatio "auto" requires a reference_* or character_* input
  [{ prompt: "x", aspectRatio: "auto" }, false],
  [{ prompt: "x", aspectRatio: "auto", reference_1: "m" }, true],
  [{ prompt: "x", aspectRatio: "auto", character_1: "c" }, true],
];

describe("GoogleFlowImagesRequestSchema strictness (GF-S2)", () => {
  it.each(imagesCases)("safeParse(%j) success === %s", (input, expected) => {
    const result = GoogleFlowImagesRequestSchema.safeParse(input);
    expect(result.success).toBe(expected);
  });
});

// Nano Banana 3 (ac-fi1oz2, docs dated 2026-12-08): `resolution` is
// nano-banana-3 only, `thinkingLevel` is nano-banana-2 and nano-banana-3 only,
// and reference_11..reference_14 are nano-banana-3 only. Each guard names the
// field and, for an omitted model, the default it falls back to.
const fourteenReferences = Object.fromEntries(
  Array.from({ length: 14 }, (_, i) => [`reference_${i + 1}`, `m${i + 1}`])
);

describe("GoogleFlowImagesRequestSchema Nano Banana 3 fields", () => {
  const issues = (input: Record<string, unknown>) => {
    const result = GoogleFlowImagesRequestSchema.safeParse(input);
    return result.success
      ? []
      : result.error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        }));
  };

  it("accepts nano-banana-3 with every field it adds", () => {
    for (const resolution of ["1k", "2k"]) {
      for (const thinkingLevel of ["low", "medium", "high"]) {
        expect(
          issues({
            prompt: "x",
            model: "nano-banana-3",
            resolution,
            thinkingLevel,
            ...fourteenReferences,
          })
        ).toEqual([]);
      }
    }
  });

  it("rejects a resolution or thinkingLevel outside the documented values", () => {
    expect(
      issues({ prompt: "x", model: "nano-banana-3", resolution: "4k" })
    ).toHaveLength(1);
    expect(
      issues({ prompt: "x", model: "nano-banana-3", thinkingLevel: "max" })
    ).toHaveLength(1);
  });

  it.each([
    ["nano-banana-2-lite", "nano-banana-2-lite"],
    ["nano-banana-2", "nano-banana-2"],
    ["nano-banana-pro", "nano-banana-pro"],
    ["nano-banana", "nano-banana"],
    ["imagen-4", "imagen-4"],
    [undefined, "nano-banana-2-lite (the default)"],
  ])("refuses resolution on %s", (model, label) => {
    expect(issues({ prompt: "x", model, resolution: "1k" })).toEqual([
      {
        path: "resolution",
        message: `resolution is supported by model 'nano-banana-3' only, not ${label}`,
      },
    ]);
  });

  it.each([
    ["nano-banana-2-lite", "nano-banana-2-lite"],
    ["nano-banana-pro", "nano-banana-pro"],
    ["imagen-4", "imagen-4"],
    [undefined, "nano-banana-2-lite (the default)"],
  ])("refuses thinkingLevel on %s", (model, label) => {
    expect(issues({ prompt: "x", model, thinkingLevel: "high" })).toEqual([
      {
        path: "thinkingLevel",
        message: `thinkingLevel is supported by models 'nano-banana-2' and 'nano-banana-3' only, not ${label}`,
      },
    ]);
  });

  // nano-banana runs nano-banana-2, which takes thinkingLevel.
  it.each(["nano-banana-2", "nano-banana-3", "nano-banana"])(
    "accepts thinkingLevel on %s",
    (model) => {
      expect(issues({ prompt: "x", model, thinkingLevel: "high" })).toEqual([]);
    }
  );

  it.each([
    ["nano-banana-2-lite", "nano-banana-2-lite"],
    ["nano-banana-2", "nano-banana-2"],
    ["nano-banana-pro", "nano-banana-pro"],
    [undefined, "nano-banana-2-lite (the default)"],
  ])("refuses reference_11..reference_14 on %s", (model, label) => {
    expect(issues({ prompt: "x", model, ...fourteenReferences })).toEqual(
      [11, 12, 13, 14].map((n) => ({
        path: `reference_${n}`,
        message: `reference_${n} needs nano-banana-3: ${label} takes up to 10 references (reference_1..reference_10)`,
      }))
    );
    const ten = Object.fromEntries(
      Object.entries(fourteenReferences).slice(0, 10)
    );
    expect(issues({ prompt: "x", model, ...ten })).toEqual([]);
  });

  // A well-formed alias the enum does not list yet is left to upstream.
  it("leaves an unlisted nano-banana alias to upstream", () => {
    expect(
      issues({
        prompt: "x",
        model: "nano-banana-3.1",
        resolution: "2k",
        thinkingLevel: "low",
        ...fourteenReferences,
      })
    ).toEqual([]);
  });
});

const EMAIL = "user@example.com";

describe("googleflow email requirement split", () => {
  describe("required: email names the resource, not an account preference", () => {
    it("rejects a missing email on the account path schema", () => {
      const result = GoogleFlowEmailRequestSchema.safeParse({});
      expect(result.success).toBe(false);
    });

    it("accepts a present email on the account path schema", () => {
      const result = GoogleFlowEmailRequestSchema.safeParse({ email: EMAIL });
      expect(result.success).toBe(true);
    });

    it("rejects an empty email on the account path schema", () => {
      const result = GoogleFlowEmailRequestSchema.safeParse({ email: "" });
      expect(result.success).toBe(false);
    });

    it("rejects a missing email when listing characters", () => {
      const result = GoogleFlowCharactersListRequestSchema.safeParse({});
      expect(result.success).toBe(false);
    });

    it("accepts a present email when listing characters", () => {
      const result = GoogleFlowCharactersListRequestSchema.safeParse({
        email: EMAIL,
      });
      expect(result.success).toBe(true);
    });

    it("rejects a missing email when creating a voice", () => {
      const result = GoogleFlowVoicesCreateRequestSchema.safeParse({
        voice: "Achernar",
        displayName: "Cheerful Narrator",
        dialog: "Hello, this is a test voice.",
        voicePerformance: "Cheerful, energetic delivery",
      });
      expect(result.success).toBe(false);
    });

    it("accepts a present email when creating a voice", () => {
      const result = GoogleFlowVoicesCreateRequestSchema.safeParse({
        email: EMAIL,
        voice: "Achernar",
        displayName: "Cheerful Narrator",
        dialog: "Hello, this is a test voice.",
        voicePerformance: "Cheerful, energetic delivery",
      });
      expect(result.success).toBe(true);
    });

    // Upstream documents GET /voices email as "required" and returns
    // 400 "Parameter email is required" when it is absent, so listing voices
    // stays required even though the generation endpoints do not.
    it("rejects a missing email when listing voices", () => {
      const result = GoogleFlowVoicesListRequestSchema.safeParse({
        source: "user",
      });
      expect(result.success).toBe(false);
    });

    it("accepts a present email when listing voices", () => {
      const result = GoogleFlowVoicesListRequestSchema.safeParse({
        email: EMAIL,
        source: "user",
      });
      expect(result.success).toBe(true);
    });
  });

  describe("optional: the API selects an account when email is omitted", () => {
    it("accepts an asset upload without an email", () => {
      const result = GoogleFlowAssetUploadRequestSchema.safeParse({
        body: "raw-bytes",
        contentType: "image/png",
      });
      expect(result.success).toBe(true);
    });

    it("accepts an asset upload with an email", () => {
      const result = GoogleFlowAssetUploadRequestSchema.safeParse({
        body: "raw-bytes",
        contentType: "image/png",
        email: EMAIL,
      });
      expect(result.success).toBe(true);
    });

    it("accepts an image generation without an email", () => {
      const result = GoogleFlowImagesRequestSchema.safeParse({
        prompt: "a cat",
      });
      expect(result.success).toBe(true);
    });

    it("accepts an image generation with an email", () => {
      const result = GoogleFlowImagesRequestSchema.safeParse({
        prompt: "a cat",
        email: EMAIL,
      });
      expect(result.success).toBe(true);
    });

    it("accepts a video generation without an email", () => {
      const result = GoogleFlowVideosRequestSchema.safeParse({
        prompt: "a cat",
      });
      expect(result.success).toBe(true);
    });

    it("accepts a video generation with an email", () => {
      const result = GoogleFlowVideosRequestSchema.safeParse({
        prompt: "a cat",
        email: EMAIL,
      });
      expect(result.success).toBe(true);
    });
  });

  // ac-igkhq3 AC-1: POST /videos/upscale supports 720p, 1080p (default), and 4K.
  describe("GoogleFlowVideosUpscaleRequestSchema resolution (ac-igkhq3)", () => {
    const upscaleBase = { mediaGenerationId: "media-1" };

    it.each([undefined, "720p", "1080p", "4K"])(
      "accepts resolution %j",
      (resolution) => {
        const payload =
          resolution === undefined
            ? upscaleBase
            : { ...upscaleBase, resolution };
        const result = GoogleFlowVideosUpscaleRequestSchema.safeParse(payload);
        expect(result.success).toBe(true);
      }
    );

    it.each(["2K", "480p", 1080])(
      "rejects resolution %j at path ['resolution']",
      (resolution) => {
        const result = GoogleFlowVideosUpscaleRequestSchema.safeParse({
          ...upscaleBase,
          resolution,
        });
        expect(result.success).toBe(false);
        expect(result.error?.issues[0]?.path).toEqual(["resolution"]);
      }
    );

    it("lists 720p in the JSON Schema built by zodToJsonSchema", () => {
      const schema = zodToJsonSchema(
        GoogleFlowVideosUpscaleRequestSchema
      ) as JsonSchema & { properties: Record<string, JsonSchema> };
      expect(schema.properties.resolution?.enum).toEqual([
        "720p",
        "1080p",
        "4K",
      ]);
    });
  });

  // ac-igkhq3 AC-2: returnSilentVideos is accepted on every v1.videos model
  // branch (declared once in videosTailFields).
  describe("GoogleFlowVideosRequestSchema returnSilentVideos (ac-igkhq3)", () => {
    const cases: Array<[string, Record<string, unknown>]> = [
      ["model omitted", {}],
      ["veo-3.1-fast", { model: "veo-3.1-fast" }],
      ["veo-3.1-quality", { model: "veo-3.1-quality" }],
      ["veo-3.1-lite", { model: "veo-3.1-lite" }],
      ["veo-3.1-lite-low-priority", { model: "veo-3.1-lite-low-priority" }],
      ["omni-flash", { model: "omni-flash" }],
      ["omni-flash-1.2", { model: "omni-flash-1.2" }],
      ["alias veo-3.2-quality", { model: "veo-3.2-quality" }],
    ];

    it.each(cases)(
      "accepts boolean returnSilentVideos and rejects 'yes' for %s",
      (_label, modelField) => {
        expect(
          GoogleFlowVideosRequestSchema.safeParse({
            ...videosBase,
            ...modelField,
            returnSilentVideos: true,
          }).success
        ).toBe(true);
        expect(
          GoogleFlowVideosRequestSchema.safeParse({
            ...videosBase,
            ...modelField,
            returnSilentVideos: false,
          }).success
        ).toBe(true);
        expect(
          GoogleFlowVideosRequestSchema.safeParse({
            ...videosBase,
            ...modelField,
            returnSilentVideos: "yes",
          }).success
        ).toBe(false);
      }
    );

    it("exposes returnSilentVideos on every branch in zodToJsonSchema", () => {
      const schema = zodToJsonSchema(GoogleFlowVideosRequestSchema) as {
        anyOf?: Array<{ properties?: Record<string, JsonSchema> }>;
      };
      expect(schema.anyOf).toHaveLength(7);
      for (const branch of schema.anyOf ?? []) {
        expect(branch.properties?.returnSilentVideos?.type).toBe("boolean");
      }
    });
  });
});
