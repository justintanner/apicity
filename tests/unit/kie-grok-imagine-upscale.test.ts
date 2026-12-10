import { describe, expect, it } from "vitest";
import { modelInputSchemas } from "../../packages/provider/kie/src/model-schemas";
import {
  GrokVideoUpscaleRequestSchema,
  GrokVideoUpscaleResolutionSchema,
} from "../../packages/provider/kie/src/zod";

// grok-imagine/upscale's resolution input, from
// https://docs.kie.ai/market/grok-imagine/upscale.md as read on 2026-11-19
// (ac-xnzcl4): the target resolution, 720p (default) or 1080p. The source is
// the referenced grok-imagine video task's resolution, which the request does
// not carry.
const model = "grok-imagine/upscale";

const parse = (input: Record<string, unknown>) =>
  GrokVideoUpscaleRequestSchema.safeParse({ model, input });

describe("Grok Imagine upscale resolution", () => {
  it("names the two documented targets", () => {
    expect(GrokVideoUpscaleResolutionSchema.options).toEqual(["720p", "1080p"]);
  });

  it("defaults the target to 720p when omitted", () => {
    const result = parse({ task_id: "task_grok_12345678" });
    expect(result.success).toBe(true);
    expect(result.data?.input.resolution).toBe("720p");
  });

  it.each(["720p", "1080p"])("accepts the %s target", (resolution) => {
    const result = parse({ task_id: "task_grok_12345678", resolution });
    expect(result.success).toBe(true);
    expect(result.data?.input.resolution).toBe(resolution);
  });

  it.each(["480p", "1080P", "4k", 1080, null])(
    "rejects the undocumented target %s",
    (resolution) => {
      const result = parse({ task_id: "task_grok_12345678", resolution });
      expect(result.success).toBe(false);
      expect(result.error?.issues[0]?.path).toEqual(["input", "resolution"]);
    }
  );

  it("still requires task_id", () => {
    expect(parse({ resolution: "1080p" }).success).toBe(false);
  });

  it("describes the target in the model descriptor", () => {
    const fields = modelInputSchemas[model]?.fields;
    expect(fields?.resolution).toMatchObject({
      type: "string",
      enum: ["720p", "1080p"],
    });
    expect(fields?.resolution?.required).toBeUndefined();
    expect(fields?.resolution?.description).toContain("default 720p");
    expect(Object.keys(fields ?? {})).toEqual(["task_id", "resolution"]);
  });
});
