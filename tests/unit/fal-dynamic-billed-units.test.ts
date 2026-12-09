import { describe, expect, it } from "vitest";
import { computeEstimate } from "../../packages/provider/cost/src/compute";
import {
  FAL_DYNAMIC_BILLED_UNITS,
  FAL_DYNAMIC_PRICING_ENDPOINTS,
  falDynamicBilledUnit,
} from "../../packages/provider/cost/src/pricing/fal";

// Includes the reframe-video card checked on 2026-10-21.
// The ten 0.15.0 fal endpoints ac-j3d6ki.4 re-checked on 2026-10-17. Each card,
// OpenAPI and pricing-API row matched the 2026-10-15 reads behind its
// recording, and each recorded bill shows the request cannot fix the billed
// quantity, so each stays dynamic with its billed unit named.
const CHECKED = [
  "blackforestlabs/flux-3/klein/base/edit-image/lora",
  "blackforestlabs/flux-3/klein/base/text-to-image/lora",
  "blackforestlabs/flux-3/klein/base/trainer/edit",
  "blackforestlabs/flux-3/klein/edit-image",
  "blackforestlabs/flux-3/klein/edit-image/lora",
  "blackforestlabs/flux-3/klein/text-to-image",
  "blackforestlabs/flux-3/klein/text-to-image/lora",
  // Card and pricing API read 2026-11-25: $0.014 per 1,000 tokens; the
  // recorded 4 s 480p call follows the 3:4 input image.
  "bytedance/seedance-2.5/flash/image-to-video",
  "fal-ai/flux-2-flex",
  "fal-ai/heygen/avatar3/digital-twin",
  "fal-ai/heygen/avatar4/digital-twin",
  "fal-ai/heygen/avatar4/image-to-video",
  "fal-ai/heygen/avatar5/digital-twin",
  "fal-ai/heygen/v2/translate/precision",
  "fal-ai/heygen/v2/translate/speed",
  "fal-ai/heygen/v2/video-agent",
  "fal-ai/heygen/v3/filler-word-removal",
  "fal-ai/heygen/v3/lipsync/precision",
  "fal-ai/heygen/v3/lipsync/speed",
  "fal-ai/heygen/v3/video-agent",
  "fal-ai/kandinsky6-lite/image-to-video",
  "fal-ai/kandinsky6-lite/text-to-video",
  "fal-ai/kandinsky6-pro/image-to-video",
  "fal-ai/kandinsky6-pro/text-to-video",
  "fal-ai/kandinsky6-vsr",
  "fal-ai/kandinsky6-vsr/lite",
  // Card read 2026-11-11; the recorded 360p edit billed 7.137917 seconds.
  "google/gemini-omni-flash/v1.2/edit",
  // Card read 2026-11-11; the recorded 3 s, 360p extension billed 4.956952
  // seconds.
  "google/gemini-omni-flash/v1.2/extend",
  // Card read 2026-11-11; the recorded 3 s, 360p call billed 3.277456 seconds.
  "google/gemini-omni-flash/v1.2/image-to-video",
  // Card read 2026-11-11; the recorded 3 s, 360p call billed 3.401161 seconds.
  "google/gemini-omni-flash/v1.2/reference-to-video",
  // Card read 2026-11-11; the recorded 3 s, 360p call billed 3.252469 seconds.
  "google/gemini-omni-flash/v1.2/text-to-video",
  // Card read 2026-11-11; the recorded 360p-to-720p upscale of a 3 s clip
  // billed 4.543215 units.
  "google/gemini-omni-flash/v1.2/upscale",
  "google/nano-banana-2.1",
  "google/nano-banana-2.1/edit",
  // Card read 2026-12-09; recorded 1K minimal-thinking call billed 0.041770316
  // units.
  "google/nano-banana-3",
  // Card read 2026-12-09; the recorded 1K minimal-thinking metric depth map
  // of cat1.jpg billed 0.049230278 units.
  "google/nano-banana-3/dense-perception",
  // Card read 2026-12-09; the recorded 1K minimal-thinking edit of cat1.jpg
  // billed 0.044024801 units.
  "google/nano-banana-3/edit",
  // Card read 2026-12-09; the recorded 1K minimal-thinking split of cat1.jpg
  // into three layers billed 0.127531866 units.
  "google/nano-banana-3/layer-decomposition",
  // Card read 2026-12-09; the recorded 1K minimal-thinking cutout of one
  // object from cat1.jpg billed 0.044190656 units.
  "google/nano-banana-3/segment",
  // Card read 2026-12-09; the recorded 1K minimal-thinking layered SVG of a
  // short prompt billed 0.015609645 units.
  "google/nano-banana-3/svg-layering",
  // Card read 2026-12-09; the recorded 2K upsample of cat1.jpg billed
  // 0.059293920 units (1680 output image tokens, no input charge).
  "google/nano-banana-3/upsample",
  // Card read 2026-12-09; the recorded 1K minimal-thinking image from the 3 s
  // cat1 clip billed 0.048937988 units.
  "google/nano-banana-3/video-to-image",
  // Cards read 2026-11-20; see each recording's x-fal-billable-units.
  "microsoft/mai-image-2.7/edit",
  "microsoft/mai-image-2.7/flash/edit",
  "microsoft/mai-image-2.7/flash/text-to-image",
  "microsoft/mai-image-2.7/text-to-image",
  "minimax/h3-max/reframe-video",
  "mirelo-ai/sfx2.0/video-to-video",
  "openai/gpt-image-2",
  // Cards read 2026-11-11; see each recording's x-fal-billable-units.
  "openai/gpt-image-2.6/flare/edit",
  "openai/gpt-image-2.6/flare/text-to-image",
  "openai/gpt-image-2.6/sunburst/edit",
  // The recorded low-quality call billed 0.0217 units.
  "openai/gpt-image-2.6/sunburst/text-to-image",
  "openai/gpt-image-2/edit",
];

// The substrings every dynamic fal warning keeps (fal-pricing-estimate pins
// them for every dynamic id; ac-ytg1l1 added the last two).
const PINNED = [
  "POST https://api.fal.ai/v1/models/pricing/estimate",
  "fal.v1.models.pricing.estimate",
  "FAL_ADMIN_API_KEY",
  "x-fal-billable-units",
  "unitQuantity",
];

describe("billed units of dynamically priced fal endpoints", () => {
  it("names exactly the checked endpoints, all still dynamic", () => {
    expect(Object.keys(FAL_DYNAMIC_BILLED_UNITS).sort()).toEqual(CHECKED);
    for (const endpoint of CHECKED) {
      expect(FAL_DYNAMIC_PRICING_ENDPOINTS, endpoint).toContain(endpoint);
    }
  });

  it.each(CHECKED)("names the billed unit and why in %s's warning", (id) => {
    const billed = falDynamicBilledUnit(id);
    expect(billed, id).toBeDefined();
    const estimate = computeEstimate({
      provider: "fal",
      endpoint: id,
      payload: {},
    });
    expect(estimate.usd).toBe(0);
    expect(estimate.warnings).toHaveLength(1);
    const [warning] = estimate.warnings;
    expect(warning).toContain(`fal '${id}' bills ${billed?.unit}.`);
    expect(warning).toContain(`payload: ${billed?.why}, so no local rate`);
    for (const fragment of PINNED) expect(warning).toContain(fragment);
    expect(warning).not.toContain("is billed on a unit");
  });

  it("keeps the generic warning for a dynamic endpoint without an entry", () => {
    const endpoint = "google/gemini-omni-flash/v1.1/text-to-video";
    expect(falDynamicBilledUnit(endpoint)).toBeUndefined();
    const [warning] = computeEstimate({
      provider: "fal",
      endpoint,
      payload: {},
    }).warnings;
    expect(warning).toContain(
      `fal '${endpoint}' is billed on a unit this estimator cannot derive`
    );
    for (const fragment of PINNED) expect(warning).toContain(fragment);
  });

  it("finds no entry for an unknown id or an inherited key", () => {
    expect(falDynamicBilledUnit("fal-ai/not-a-model")).toBeUndefined();
    expect(falDynamicBilledUnit("constructor")).toBeUndefined();
    expect(falDynamicBilledUnit("toString")).toBeUndefined();
  });
});
