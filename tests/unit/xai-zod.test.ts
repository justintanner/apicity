import { describe, it, expect } from "vitest";

import {
  XaiResponseRequestSchema,
  XaiVideoGenerateRequestSchema,
  collectXaiVideoReferenceIssues,
  type XaiVideoGenerateRequest,
} from "../../packages/provider/xai/src/zod";
const LEGACY_MODELS = ["grok-imagine-video", "grok-imagine-video-2026-01-01"];
const FRAME_MODELS = [
  undefined,
  "grok-imagine-video-1.5",
  "grok-imagine-video-1.5-preview",
  "grok-imagine-video-1.5-2026-05-30",
];

const reference = (index: number) => ({
  url: `https://example.com/reference-${index}.png`,
});

const fileId = (index: number) => `file-${index}`;

describe("XaiVideoGenerateRequestSchema reference constraints", () => {
  describe("reference_images", () => {
    it.each([undefined, "grok-imagine-video-1.5", ...LEGACY_MODELS])(
      "rejects fifteen reference images on %s",
      (model) => {
        const result = XaiVideoGenerateRequestSchema.safeParse({
          prompt: "a cat riding a skateboard",
          model,
          reference_images: Array.from({ length: 15 }, (_, i) => reference(i)),
        });

        expect(result.success).toBe(false);
        expect(
          result.error?.issues.some((issue) =>
            issue.path.includes("reference_images")
          )
        ).toBe(true);
      }
    );
  });

  describe("reference_image_file_ids", () => {
    it.each([...FRAME_MODELS, ...LEGACY_MODELS])(
      "rejects fifteen reference image file ids on %s",
      (model) => {
        const result = XaiVideoGenerateRequestSchema.safeParse({
          prompt: "a cat riding a skateboard",
          model,
          reference_image_file_ids: Array.from({ length: 15 }, (_, i) =>
            fileId(i)
          ),
        });

        expect(result.success).toBe(false);
        expect(
          result.error?.issues.some((issue) =>
            issue.path.includes("reference_image_file_ids")
          )
        ).toBe(true);
      }
    );
  });

  describe("duration", () => {
    it("rejects a duration above the documented 15-second range", () => {
      const result = XaiVideoGenerateRequestSchema.safeParse({
        prompt: "a cat riding a skateboard",
        duration: 16,
      });

      expect(result.success).toBe(false);
    });
  });

  describe("reference_audios", () => {
    it("rejects four voice references", () => {
      const result = XaiVideoGenerateRequestSchema.safeParse({
        prompt: "a singer walks onto a stage",
        reference_audios: Array.from({ length: 4 }, (_, index) => ({
          voice_id: `voice-${index}`,
        })),
      });

      expect(result.success).toBe(false);
      expect(
        result.error?.issues.some((issue) =>
          issue.path.includes("reference_audios")
        )
      ).toBe(true);
    });
  });

  // grok-imagine-video-1.5 pins frames: "`image` as the first frame alongside
  // references, `last_frame`, and up to **4** `keyframes`" (reference-to-video
  // doc, read 2026-11-01).
  describe("pinned frames", () => {
    const keyframe = (timestamp_s: number) => ({
      image: { url: `https://example.com/key-${timestamp_s}.png` },
      timestamp_s,
    });
    // The pre-fetch guard throws on any issue the shared helper reports.
    const verdicts = (body: Record<string, unknown>) => {
      const result = XaiVideoGenerateRequestSchema.safeParse(body);
      const issues = result.error?.issues ?? [];
      const keys = issues.map(
        (issue) => `${issue.path.join(".")}: ${issue.message}`
      );
      expect(new Set(keys).size, "each violation once").toBe(keys.length);
      return {
        schema: result.success,
        guard:
          collectXaiVideoReferenceIssues(body as XaiVideoGenerateRequest)
            .length === 0,
      };
    };

    it.each([
      ["one keyframe", [keyframe(2)], undefined, true],
      ["four keyframes", [1, 2, 3, 4].map(keyframe), undefined, true],
      ["five keyframes", [1, 2, 3, 4, 5].map(keyframe), undefined, false],
      ["a keyframe at 0", [keyframe(0)], undefined, false],
      ["a keyframe at -1", [keyframe(-1)], undefined, false],
      ["3.6 s in a 4 s clip", [keyframe(3.6)], 4, true],
      ["4 s in a 4 s clip", [keyframe(4)], 4, false],
      ["7.6 s at the 8 s default", [keyframe(7.6)], undefined, true],
      ["8 s at the 8 s default", [keyframe(8)], undefined, false],
      [
        "2.0 and 2.1 (one slot)",
        [keyframe(2), keyframe(2.1)],
        undefined,
        false,
      ],
      ["1.0 and 1.2", [keyframe(1), keyframe(1.2)], undefined, true],
      ["2.0 and 2.34", [keyframe(2), keyframe(2.34)], undefined, true],
    ] as const)(
      "gives %s the same verdict in the schema and the guard",
      (_label, keyframes, duration, valid) => {
        expect(
          verdicts({
            keyframes,
            ...(duration === undefined ? {} : { duration }),
          })
        ).toEqual({ schema: valid, guard: valid });
      }
    );
  });
});

// xAI retired Live Search. Probed live on 2026-07-20 with a valid key:
// `search_parameters` returns HTTP 410 ("Live search is deprecated. Please
// switch to the Agent Tools API") from both POST /v1/chat/completions and
// POST /v1/responses, while the same requests without it return 200. The
// field is therefore rejected outright rather than having its members
// tightened. See packages/provider/xai/src/zod.ts.

const base = {
  model: "grok-4-fast",
  input: "What is AI?",
};

describe("XaiResponseReasoningSchema effort vocabulary", () => {
  it("accepts xhigh reasoning effort", () => {
    const result = XaiResponseRequestSchema.safeParse({
      model: "grok-4.6",
      input: "ping",
      reasoning: { effort: "xhigh" },
    });

    expect(result.success).toBe(true);
  });

  it("rejects reasoning effort outside the closed vocabulary", () => {
    const result = XaiResponseRequestSchema.safeParse({
      model: "grok-4.6",
      input: "ping",
      reasoning: { effort: "ultra" },
    });

    expect(result.success).toBe(false);
    expect(
      result.error?.issues.some(
        (issue) =>
          issue.path.includes("reasoning") && issue.path.includes("effort")
      )
    ).toBe(true);
  });
});

describe("XaiResponseRequestSchema search contract", () => {
  describe("search_parameters is retired", () => {
    it("accepts a request that omits search_parameters", () => {
      const result = XaiResponseRequestSchema.safeParse(base);

      expect(result.success).toBe(true);
    });

    it("accepts an explicit undefined search_parameters", () => {
      const result = XaiResponseRequestSchema.safeParse({
        ...base,
        search_parameters: undefined,
      });

      expect(result.success).toBe(true);
    });

    it("rejects a previously valid search_parameters object", () => {
      const result = XaiResponseRequestSchema.safeParse({
        ...base,
        search_parameters: { mode: "auto", max_search_results: 5 },
      });

      expect(result.success).toBe(false);
      expect(
        result.error?.issues.some((issue) =>
          issue.path.includes("search_parameters")
        )
      ).toBe(true);
    });

    it("names the Agent Tools API replacement in the error message", () => {
      const result = XaiResponseRequestSchema.safeParse({
        ...base,
        search_parameters: { mode: "auto" },
      });

      const message = result.error?.issues.find((issue) =>
        issue.path.includes("search_parameters")
      )?.message;

      expect(message).toContain("410");
      expect(message).toContain("web_search");
    });

    // The previously loose members are the reason WI-18 existed. Each is now
    // rejected by the parent field rather than validated individually, which
    // is strictly stronger than the enum/date tightening the plan proposed.
    it.each([
      ["sources as bare strings", { sources: ["web", "x"] }],
      ["sources as objects", { sources: [{ type: "web" }] }],
      ["from_date", { from_date: "2026-01-01" }],
      ["to_date", { to_date: "not-a-date" }],
      ["return_citations", { return_citations: true }],
    ])("rejects search_parameters carrying %s", (_label, value) => {
      const result = XaiResponseRequestSchema.safeParse({
        ...base,
        search_parameters: value,
      });

      expect(result.success).toBe(false);
    });
  });

  describe("the replacement contract still validates", () => {
    it("accepts tools: [{ type: 'web_search' }]", () => {
      const result = XaiResponseRequestSchema.safeParse({
        ...base,
        tools: [{ type: "web_search" }],
      });

      expect(result.success).toBe(true);
    });

    it("accepts tools: [{ type: 'web_search_preview' }]", () => {
      const result = XaiResponseRequestSchema.safeParse({
        ...base,
        tools: [{ type: "web_search_preview" }],
      });

      expect(result.success).toBe(true);
    });

    it("rejects an unknown tool type", () => {
      const result = XaiResponseRequestSchema.safeParse({
        ...base,
        tools: [{ type: "live_search" }],
      });

      expect(result.success).toBe(false);
    });
  });
});
