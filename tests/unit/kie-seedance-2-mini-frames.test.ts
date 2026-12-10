import { describe, expect, it } from "vitest";
import { Seedance2MiniRequestSchema } from "../../packages/provider/kie/src/zod";
import { CREATE_TASK_GUARDS } from "../../packages/provider/kie/src/kie";
import { modelInputSchemas } from "../../packages/provider/kie/src/model-schemas";

// Seedance 2.0 Mini's first and last frames, from
// https://docs.kie.ai/market/bytedance/seedance-2-mini.md as read on
// 2026-11-19 (ac-7cp4o7).
const model = "bytedance/seedance-2-mini";
const IMAGE = "https://example.com/first.png";

const parse = (input: Record<string, unknown>) =>
  Seedance2MiniRequestSchema.safeParse({ model, input });

const messages = (input: Record<string, unknown>) => {
  const result = parse(input);
  return result.success ? [] : result.error.issues.map((i) => i.message);
};

describe("Seedance 2.0 Mini frames", () => {
  it("is the createTask guard for the model", () => {
    expect(CREATE_TASK_GUARDS[model]).toBe(Seedance2MiniRequestSchema);
  });

  it.each([
    ["reference_image_urls", "https://example.com/ref.png"],
    ["reference_video_urls", "https://example.com/ref.mp4"],
    ["reference_audio_urls", "https://example.com/ref.mp3"],
  ] as const)("refuses a frame with %s", (field, url) => {
    for (const frame of ["first_frame_url", "last_frame_url"] as const) {
      expect(
        messages({ prompt: "x", [frame]: IMAGE, [field]: [url] }),
        frame
      ).toEqual([
        `${field} cannot be combined with first_frame_url or last_frame_url`,
      ]);
    }
  });

  it("describes the same fields it parses", () => {
    const descriptor = modelInputSchemas[model];
    expect(Object.keys(descriptor.fields).sort()).toEqual(
      Object.keys(Seedance2MiniRequestSchema.shape.input.shape).sort()
    );
    expect(descriptor.fields.first_frame_url.type).toBe("string");
    expect(descriptor.fields.last_frame_url.type).toBe("string");
  });
});
