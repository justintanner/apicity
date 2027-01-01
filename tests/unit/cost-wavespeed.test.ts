import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  classifyCostUsd,
  classifyEndpoint,
  computeEstimate,
  PRICING,
} from "@apicity/cost";
import type { CostHints } from "@apicity/cost";
import aceMusic from "../fixtures/wavespeed-evidence/ace-music-ace-music-v1-2026-12-28.json";
import murekaV9p6Bgm from "../fixtures/wavespeed-evidence/mureka-ai-mureka-v9-6-generate-bgm-2026-12-29.json";
import murekaV9p6Song from "../fixtures/wavespeed-evidence/mureka-ai-mureka-v9-6-generate-song-2026-12-29.json";

const estimate = (
  endpoint: string,
  payload: Record<string, unknown>,
  costHints?: CostHints
) => computeEstimate({ provider: "wavespeed", endpoint, payload, costHints });

const PROMPT = "A red paper boat drifts across a calm pond at sunrise.";

describe("wavespeed ace-music/ace-music-v1", () => {
  it("bills one generation at the published flat rate", () => {
    expect(aceMusic.page).toMatchObject({
      base_price: 150000,
      variable_price: false,
      price_unit: "run",
      price_inputs: [],
    });
    expect(PRICING.wavespeed[aceMusic.model]).toMatchObject({
      unit: "generations",
      source: { url: aceMusic.pageUrl, asOf: aceMusic.asOf },
    });
    expect(
      classifyEndpoint("wavespeed", "POST", "api.v3.aceMusic.aceMusicV1")
    ).toBe("expensive");
  });

  it.each(aceMusic.quotes)(
    "matches the quote for $case",
    ({ inputs, price, discounted_price }) => {
      expect(price).toBe(aceMusic.page.base_price / 1_000_000);
      expect(discounted_price).toBe(price);
      expect(estimate(aceMusic.model, inputs)).toMatchObject({
        usd: price,
        warnings: [],
      });
    }
  );
});

describe("wavespeed alibaba/wan-3.0/text-to-video", () => {
  const model = "alibaba/wan-3.0/text-to-video";

  it("fails closed on a duration that is not a number", () => {
    const result = estimate(model, { prompt: PROMPT, duration: "5" });

    expect(result.usd).toBe(0);
    expect(result.warnings).toHaveLength(1);
  });
});

describe("wavespeed heygen/video-1.0/image-to-video", () => {
  const model = "heygen/video-1.0/image-to-video";
  const base = { prompt: PROMPT, image: "https://example.com/cat.jpg" };

  it("matches the default quote and scales with duration", () => {
    expect(estimate(model, base).usd).toBeCloseTo(0.225, 9);
    expect(
      estimate(model, { ...base, resolution: "480p", duration: 15 }).usd
    ).toBeCloseTo(0.375, 9);
  });
});

describe("wavespeed heygen/video-1.0/text-to-video", () => {
  const model = "heygen/video-1.0/text-to-video";

  it("prices the recorded payload at the 0.125 USD list quote", () => {
    const result = estimate(model, {
      prompt: PROMPT,
      duration: 5,
      resolution: "480p",
    });

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.125, 9);
  });
});

describe("wavespeed minimax/h3/text-to-video", () => {
  const model = "minimax/h3/text-to-video";

  it("bills 2k at 1.4 times the 768p rate", () => {
    expect(
      estimate(model, { prompt: PROMPT, resolution: "2k", duration: 15 }).usd
    ).toBeCloseTo(2.1, 9);
  });
});

describe("wavespeed bytedance/seedance-2.0/text-to-video", () => {
  const model = "bytedance/seedance-2.0/text-to-video";
  const video = "https://example.com/reference.mp4";

  it("caps the reference length at 15 s", () => {
    expect(
      estimate(
        model,
        { prompt: PROMPT, duration: 4, reference_videos: [video] },
        { inputDurationSeconds: 40 }
      ).usd
    ).toBeCloseTo(0.15 * (15 + 4), 9);
  });

  it("fails closed on reference videos without their length", () => {
    const result = estimate(model, {
      prompt: PROMPT,
      reference_videos: [video],
    });

    expect(result.usd).toBe(0);
    expect(result.warnings.join(" ")).toContain(
      "costHints.inputDurationSeconds"
    );
  });
});

describe("wavespeed google/gemini-omni-1.1-flash/text-to-video", () => {
  const model = "google/gemini-omni-1.1-flash/text-to-video";

  it("bills 8 s at 720p by default", () => {
    expect(estimate(model, { prompt: PROMPT }).usd).toBeCloseTo(0.8, 9);
  });
});

describe("wavespeed google/gemini-omni-1.2-flash/text-to-video", () => {
  const model = "google/gemini-omni-1.2-flash/text-to-video";

  it("matches the default and maximum-duration quotes", () => {
    expect(estimate(model, { prompt: PROMPT }).usd).toBeCloseTo(0.56, 9);
    expect(
      estimate(model, { prompt: PROMPT, resolution: "360p", duration: 15 }).usd
    ).toBeCloseTo(0.345, 9);
  });
});

describe("wavespeed minimax/h3/image-to-video", () => {
  const model = "minimax/h3/image-to-video";
  const image = "https://example.com/cat.jpg";

  it("prices the recorded payload at the 0.40 USD list quote", () => {
    const result = estimate(model, {
      prompt: PROMPT,
      image,
      resolution: "768p",
      duration: 4,
    });

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.4, 9);
  });
});

describe("wavespeed google/gemini-omni-1.1-flash/image-to-video", () => {
  const model = "google/gemini-omni-1.1-flash/image-to-video";
  const image = "https://example.com/cat.jpg";

  it("bills 8 s at 720p by default", () => {
    expect(estimate(model, { image, prompt: PROMPT }).usd).toBeCloseTo(0.8, 9);
  });
});

describe("wavespeed bytedance/seedance-2.0/image-to-video", () => {
  const model = "bytedance/seedance-2.0/image-to-video";
  const image = "https://example.com/cat.jpg";

  it("bills 1080p at five times the 480p rate", () => {
    expect(
      estimate(model, {
        prompt: PROMPT,
        image,
        resolution: "1080p",
        duration: 15,
      }).usd
    ).toBeCloseTo(9, 9);
  });
});

describe("wavespeed black-forest-labs/flux-3/image-to-video", () => {
  const model = "black-forest-labs/flux-3/image-to-video";
  const image = "https://example.com/cat.jpg";

  it("bills 1080p at 29/17 of the 720p rate", () => {
    expect(
      estimate(model, {
        prompt: PROMPT,
        image,
        resolution: "1080p",
        duration: 20,
      }).usd
    ).toBeCloseTo(5.8, 9);
  });
});

describe("wavespeed x-ai/grok-imagine-video-v1.5/image-to-video", () => {
  const model = "x-ai/grok-imagine-video-v1.5/image-to-video";
  const image = "https://example.com/cat.jpg";

  it("bills 6 s at 720p plus the input image by default", () => {
    expect(estimate(model, { prompt: PROMPT, image }).usd).toBeCloseTo(0.85, 9);
  });
});

describe("wavespeed alibaba/wan-3.0/reference-to-video", () => {
  const model = "alibaba/wan-3.0/reference-to-video";
  const video = "https://example.com/ref.mp4";

  it("fails closed on reference videos without their length", () => {
    const result = estimate(model, {
      prompt: PROMPT,
      reference_videos: [video],
      duration: 5,
    });

    expect(result.usd).toBe(0);
    expect(result.warnings.join(" ")).toContain(
      "costHints.inputDurationSeconds"
    );
  });
});

describe("wavespeed bytedance/seedance-2.5/video-edit", () => {
  const model = "bytedance/seedance-2.5/video-edit";
  const video = "https://example.com/cat.mp4";

  it("fails closed without the input video's length", () => {
    const result = estimate(model, { prompt: PROMPT, video });

    expect(result.usd).toBe(0);
    expect(result.warnings.join(" ")).toContain(
      "costHints.inputDurationSeconds"
    );
  });
});

describe("wavespeed heygen/video-1.0/reference-to-video", () => {
  const model = "heygen/video-1.0/reference-to-video";
  const image = "https://example.com/cat.jpg";
  const video = "https://example.com/ref.mp4";

  it("adds 0.05 USD for each reference image past the second", () => {
    expect(
      estimate(model, {
        prompt: PROMPT,
        reference_images: Array(5).fill(image),
        resolution: "768p",
        duration: 5,
      }).usd
    ).toBeCloseTo(0.6 + 3 * 0.05, 9);
  });

  it("bills a reference video's full length on top of the output", () => {
    const result = estimate(
      model,
      { prompt: PROMPT, reference_videos: [video], duration: 5 },
      { inputDurationSeconds: 4 }
    );

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo((5 + 4) * 0.12, 9);
  });

  it("fails closed on reference videos without their length", () => {
    const result = estimate(model, {
      prompt: PROMPT,
      reference_videos: [video],
    });

    expect(result.usd).toBe(0);
    expect(result.warnings.join(" ")).toContain(
      "costHints.inputDurationSeconds"
    );
  });
});

describe("wavespeed google/gemini-omni-1.1-flash/video-edit", () => {
  const model = "google/gemini-omni-1.1-flash/video-edit";
  const video = "https://example.com/cat.mp4";

  it("bills the output at the source's length, 720p by default", () => {
    expect(
      estimate(model, { video, prompt: PROMPT }, { inputDurationSeconds: 8 })
        .usd
    ).toBeCloseTo(0.16 + 8 * 0.12, 9);
  });

  it("fails closed without the input video's length", () => {
    const result = estimate(model, { video, prompt: PROMPT });

    expect(result.usd).toBe(0);
    expect(result.warnings.join(" ")).toContain(
      "costHints.inputDurationSeconds"
    );
  });
});

describe("wavespeed google/gemini-omni-1.2-flash/video-edit", () => {
  const model = "google/gemini-omni-1.2-flash/video-edit";
  const video = "https://example.com/cat.mp4";

  it("bills the output at the source's length, 720p by default", () => {
    expect(
      estimate(model, { video, prompt: PROMPT }, { inputDurationSeconds: 8 })
        .usd
    ).toBeCloseTo(0.16 + 8 * 0.084, 9);
  });

  it("fails closed without the input video's length", () => {
    const result = estimate(model, { video, prompt: PROMPT });

    expect(result.usd).toBe(0);
    expect(result.warnings.join(" ")).toContain(
      "costHints.inputDurationSeconds"
    );
  });
});

describe("wavespeed minimax/h3/reference-to-video", () => {
  const model = "minimax/h3/reference-to-video";
  const image = "https://example.com/cat.jpg";
  const video = "https://example.com/ref.mp4";

  it("adds 0.05 USD for each reference image past the fifth", () => {
    expect(
      estimate(model, {
        prompt: PROMPT,
        reference_images: Array(7).fill(image),
        duration: 4,
      }).usd
    ).toBeCloseTo(0.4 + 2 * 0.05, 9);
  });

  it("bills reference videos' length, at least 2 s, on top of the output", () => {
    const result = estimate(
      model,
      { prompt: PROMPT, reference_videos: [video], resolution: "2k" },
      { inputDurationSeconds: 1.5 }
    );

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo((5 + 2) * 0.14, 9);
  });

  it("fails closed on reference videos without their length", () => {
    const result = estimate(model, {
      prompt: PROMPT,
      reference_videos: [video],
    });

    expect(result.usd).toBe(0);
    expect(result.warnings.join(" ")).toContain(
      "costHints.inputDurationSeconds"
    );
  });
});

describe("wavespeed wavespeed-ai/minimax-h3/video-edit", () => {
  const model = "wavespeed-ai/minimax-h3/video-edit";
  const video = "https://example.com/cat.mp4";
  const image = "https://example.com/ref.jpg";
  // The recorded clip, tests/fixtures/cat1-kling-o3-3s.mp4, runs 3.0 s.
  const clip = { inputDurationSeconds: 3 };

  it("prices the recorded payload at the 0.30 USD list quote", () => {
    const result = estimate(
      model,
      {
        prompt: "Make the cat's fur bright orange.",
        video,
        resolution: "480p",
        duration: 3,
        generate_audio: false,
      },
      clip
    );

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo((3 + 3) * 0.05, 9);
  });

  it("adds 0.02 USD per reference and follows the source by default", () => {
    expect(
      estimate(
        model,
        { prompt: PROMPT, video, reference_images: [image, image] },
        clip
      ).usd
    ).toBeCloseTo(0.6 + 2 * 0.02, 9);
  });

  it("fails closed without the input video's length", () => {
    const result = estimate(model, { prompt: PROMPT, video });

    expect(result.usd).toBe(0);
    expect(result.warnings.join(" ")).toContain(
      "costHints.inputDurationSeconds"
    );
  });
});

describe("wavespeed Seedance 2.5 re-read 2026-11-30", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/bytedance-seedance-2-5-2026-11-30.json",
      "utf8"
    )
  ) as {
    models: {
      id: string;
      prior_discount_rate?: number;
      output_format: { enum: string[]; default: string };
      page: { discount_rate: number; price_inputs: string[] };
      quotes: {
        inputs: Record<string, unknown>;
        hints?: { inputDurationSeconds: number };
        price: number;
        discounted_price: number;
        discount_rate: number;
      }[];
    }[];
  };

  it("keeps the list cells and leaves output_format unpriced", () => {
    expect(evidence.models.map((model) => model.id)).toEqual([
      "bytedance/seedance-2.5/image-to-video",
      "bytedance/seedance-2.5/text-to-video",
      "bytedance/seedance-2.5/video-edit",
      "bytedance/seedance-2.5/reference-to-video",
    ]);
    const reference = evidence.models[3];
    expect(reference.prior_discount_rate).toBe(100);
    expect(reference.page.discount_rate).toBe(90);
    for (const model of evidence.models) {
      expect(model.output_format).toEqual({
        enum: ["mp4", "mov"],
        default: "mp4",
      });
      expect(model.page.price_inputs).not.toContain("output_format");
      expect(model.page.discount_rate).toBe(90);
      for (const quote of model.quotes) {
        const result = estimate(model.id, quote.inputs, quote.hints);
        expect(result.warnings, model.id).toEqual([]);
        expect(result.usd, model.id).toBeCloseTo(quote.price, 9);
        expect(quote.discount_rate).toBe(90);
        expect(quote.discounted_price).toBeCloseTo(quote.price * 0.9, 9);
      }
    }
  });
});

describe("wavespeed alibaba/happyhorse-1.0/video-edit", () => {
  const model = "alibaba/happyhorse-1.0/video-edit";
  const video = "https://example.com/cat.mp4";
  // The recorded clip, tests/fixtures/cat1-kling-o3-3s.mp4, runs 3.0 s.
  const clip = { inputDurationSeconds: 3 };

  it("bills 1080p at 0.48 USD/s and defaults to 720p", () => {
    expect(
      estimate(model, { prompt: PROMPT, video, resolution: "1080p" }, clip).usd
    ).toBeCloseTo(1.44, 9);
    expect(estimate(model, { prompt: PROMPT, video }, clip).usd).toBeCloseTo(
      0.84,
      9
    );
  });

  it("fails closed without the input video's length", () => {
    const result = estimate(model, { prompt: PROMPT, video });

    expect(result.usd).toBe(0);
    expect(result.warnings.join(" ")).toContain(
      "costHints.inputDurationSeconds"
    );
  });
});

describe("wavespeed bytedance/seedance-2.0/video-edit", () => {
  const model = "bytedance/seedance-2.0/video-edit";
  const video = "https://example.com/cat.mp4";
  // The recorded clip, tests/fixtures/cat1-kling-o3-3s.mp4, runs 3.0 s.
  const clip = { inputDurationSeconds: 3 };

  it("follows the source, at least 4 s of output, at the 720p default", () => {
    expect(estimate(model, { prompt: PROMPT, video }, clip).usd).toBeCloseTo(
      (3 + 4) * 0.15,
      9
    );
    expect(
      estimate(
        model,
        { prompt: PROMPT, video, resolution: "1080p" },
        { inputDurationSeconds: 4 }
      ).usd
    ).toBeCloseTo((4 + 4) * 0.375, 9);
    expect(
      estimate(model, { prompt: PROMPT, video }, { inputDurationSeconds: 10 })
        .usd
    ).toBeCloseTo((10 + 10) * 0.15, 9);
  });

  it("fails closed without the input video's length", () => {
    const result = estimate(model, { prompt: PROMPT, video });

    expect(result.usd).toBe(0);
    expect(result.warnings.join(" ")).toContain(
      "costHints.inputDurationSeconds"
    );
  });
});

describe("wavespeed alibaba/wan-2.7/video-edit", () => {
  const model = "alibaba/wan-2.7/video-edit";
  const video = "https://example.com/cat.mp4";
  // The recorded clip, tests/fixtures/cat1-kling-o3-3s.mp4, runs 3.0 s.
  const clip = { inputDurationSeconds: 3 };

  it("follows the source when duration is 0 or omitted", () => {
    for (const payload of [
      { prompt: PROMPT, video, duration: 0 },
      { prompt: PROMPT, video },
    ]) {
      const result = estimate(model, payload, clip);

      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(0.6, 9);
    }
    expect(
      estimate(
        model,
        { prompt: PROMPT, video, resolution: "1080p" },
        { inputDurationSeconds: 4 }
      ).usd
    ).toBeCloseTo(1.2, 9);
  });

  it("bills a set duration, 2 to 10 s, whatever the source's length", () => {
    expect(
      estimate(model, { prompt: PROMPT, video, duration: 1 }).usd
    ).toBeCloseTo(0.4, 9);
    expect(
      estimate(model, { prompt: PROMPT, video, duration: 10 }).usd
    ).toBeCloseTo(2, 9);
    expect(
      estimate(model, {
        prompt: PROMPT,
        video,
        resolution: "1080p",
        duration: 5,
      }).usd
    ).toBeCloseTo(1.5, 9);
  });

  it("fails closed when it must follow a source of unknown length", () => {
    for (const payload of [
      { prompt: PROMPT, video },
      { prompt: PROMPT, video, duration: 0 },
    ]) {
      const result = estimate(model, payload);

      expect(result.usd).toBe(0);
      expect(result.warnings.join(" ")).toContain(
        "costHints.inputDurationSeconds"
      );
    }
  });
});

describe("wavespeed google/gemini-omni-1.1-flash/reference-to-video", () => {
  const model = "google/gemini-omni-1.1-flash/reference-to-video";

  it("bills 8 s at the 720p default", () => {
    expect(estimate(model, { prompt: PROMPT }).usd).toBeCloseTo(0.8, 9);
  });
});

describe("wavespeed google/gemini-omni-1.2-flash/reference-to-video", () => {
  const model = "google/gemini-omni-1.2-flash/reference-to-video";
  const IMAGE = "https://example.com/cat.jpg";

  it("defaults to 8 s at 720p; references and aspect ratio add nothing", () => {
    expect(
      estimate(model, { prompt: PROMPT, images: [IMAGE] }).usd
    ).toBeCloseTo(0.56, 9);
    for (const payload of [
      { prompt: PROMPT, duration: 3, resolution: "360p" },
      {
        prompt: PROMPT,
        images: [IMAGE, IMAGE],
        duration: 3,
        resolution: "360p",
      },
      {
        prompt: PROMPT,
        reference_videos: ["https://example.com/ref.mp4"],
        duration: 3,
        resolution: "360p",
      },
      { prompt: PROMPT, aspect_ratio: "9:16", duration: 3, resolution: "360p" },
    ]) {
      expect(estimate(model, payload).usd).toBeCloseTo(0.069, 9);
    }
  });
});
describe("wavespeed runwayml/aleph-2", () => {
  const model = "runwayml/aleph-2";
  const video = "https://example.com/cat.mp4";
  // The recorded clip, tests/fixtures/cat1-kling-o3-3s.mp4, runs 3.0 s.
  const clip = { inputDurationSeconds: 3 };

  it("adds nothing for keyframes", () => {
    const image = "https://example.com/key.jpg";

    expect(
      estimate(
        model,
        {
          prompt: PROMPT,
          video,
          keyframe_images: [image, image],
          keyframe_positions: ["first", "last"],
        },
        clip
      ).usd
    ).toBeCloseTo(1.11, 9);
  });

  it("fails closed without the input video's length", () => {
    const result = estimate(model, { prompt: PROMPT, video });

    expect(result.usd).toBe(0);
    expect(result.warnings.join(" ")).toContain(
      "costHints.inputDurationSeconds"
    );
  });
});

describe("wavespeed x-ai/grok-imagine-video-v1.5/reference-to-video", () => {
  const model = "x-ai/grok-imagine-video-v1.5/reference-to-video";
  const image = "https://example.com/cat.jpg";

  it("bills 6 s at the 720p default, plus the image", () => {
    expect(
      estimate(model, { prompt: PROMPT, reference_images: [image] }).usd
    ).toBeCloseTo(0.85, 9);
  });

  it("adds 0.01 USD per reference image, at least one", () => {
    expect(
      estimate(model, {
        prompt: PROMPT,
        reference_images: [image, image, image],
        resolution: "480p",
        duration: 1,
      }).usd
    ).toBeCloseTo(0.11, 9);
    expect(
      estimate(model, { prompt: PROMPT, resolution: "480p", duration: 1 }).usd
    ).toBeCloseTo(0.09, 9);
  });
});

describe("wavespeed kwaivgi/kling-video-o3-pro/video-edit", () => {
  const model = "kwaivgi/kling-video-o3-pro/video-edit";
  const video = "https://example.com/cat.mp4";

  it("rounds the source up, from a 3 s floor to a 15 s cap", () => {
    for (const [seconds, billed] of [
      [1, 3],
      [3.2, 4],
      [4, 4],
      [40, 15],
    ] as const) {
      expect(
        estimate(
          model,
          { prompt: PROMPT, video },
          { inputDurationSeconds: seconds }
        ).usd,
        String(seconds)
      ).toBeCloseTo(billed * 0.168, 9);
    }
  });

  it("fails closed without the input video's length", () => {
    const result = estimate(model, { prompt: PROMPT, video });

    expect(result.usd).toBe(0);
    expect(result.warnings.join(" ")).toContain(
      "costHints.inputDurationSeconds"
    );
  });
});

describe("wavespeed alibaba/happyhorse-1.1/reference-to-video", () => {
  const model = "alibaba/happyhorse-1.1/reference-to-video";
  const image = "https://example.com/cat.jpg";

  it("bills 5 s at the 720p default", () => {
    expect(
      estimate(model, { prompt: PROMPT, images: [image] }).usd
    ).toBeCloseTo(0.7, 9);
  });
});

describe("wavespeed openai/gpt-image-2.6-flare/text-to-image", () => {
  const model = "openai/gpt-image-2.6-flare/text-to-image";

  it("bills the medium 1k default, and 0.02 USD more for svg", () => {
    expect(estimate(model, { prompt: PROMPT }).usd).toBeCloseTo(0.05, 9);
    expect(
      estimate(model, { prompt: PROMPT, output_format: "gif" }).usd
    ).toBeCloseTo(0.05, 9);
    expect(
      estimate(model, { prompt: PROMPT, output_format: "svg" }).usd
    ).toBeCloseTo(0.07, 9);
    expect(
      estimate(model, {
        prompt: PROMPT,
        quality: "max",
        resolution: "4k",
        output_format: "svg",
      }).usd
    ).toBeCloseTo(0.87, 9);
  });
});

describe("wavespeed google/nano-banana-2.1/text-to-image", () => {
  const model = "google/nano-banana-2.1/text-to-image";

  it("adds 0.014 USD for each enabled search", () => {
    expect(
      estimate(model, { prompt: PROMPT, enable_web_search: true }).usd
    ).toBeCloseTo(0.054, 9);
    expect(
      estimate(model, { prompt: PROMPT, enable_image_search: true }).usd
    ).toBeCloseTo(0.054, 9);
    expect(
      estimate(model, {
        prompt: PROMPT,
        enable_web_search: true,
        enable_image_search: true,
      }).usd
    ).toBeCloseTo(0.068, 9);
    expect(
      estimate(model, {
        prompt: PROMPT,
        resolution: "4k",
        enable_web_search: true,
        enable_image_search: true,
      }).usd
    ).toBeCloseTo(0.163, 9);
    expect(
      estimate(model, { prompt: PROMPT, enable_web_search: false }).usd
    ).toBeCloseTo(0.04, 9);
  });
});

describe("wavespeed google/nano-banana-2.1/edit", () => {
  const model = "google/nano-banana-2.1/edit";
  const image = "https://example.com/cat.jpg";

  it("adds 0.014 USD for each enabled search", () => {
    const one = { prompt: PROMPT, images: [image] };
    expect(
      estimate(model, { ...one, enable_web_search: true }).usd
    ).toBeCloseTo(0.056, 9);
    expect(
      estimate(model, { ...one, enable_image_search: true }).usd
    ).toBeCloseTo(0.056, 9);
    expect(
      estimate(model, {
        prompt: PROMPT,
        images: [image, image],
        resolution: "4k",
        enable_web_search: true,
        enable_image_search: true,
      }).usd
    ).toBeCloseTo(0.167, 9);
  });

  it("fails closed without an images list", () => {
    const result = estimate(model, { prompt: PROMPT });

    expect(result.usd).toBe(0);
    expect(result.warnings).toHaveLength(1);
  });
});

describe("wavespeed openai/gpt-image-2.5-flare/edit", () => {
  const model = "openai/gpt-image-2.5-flare/edit";

  it("fails closed without an images list", () => {
    const result = estimate(model, { prompt: PROMPT });

    expect(result.usd).toBe(0);
    expect(result.warnings).toHaveLength(1);
  });
});

describe("wavespeed GPT Image 2.5 background", () => {
  const image = "https://example.com/cat.jpg";

  // The 2026-12-03 catalog adds background without a new price cell. These
  // twelve estimates are the archived list quotes with each enum value.
  it("leaves the archived list quotes unchanged", () => {
    const cases: ReadonlyArray<[string, Record<string, unknown>, number]> = [
      [
        "openai/gpt-image-2.5-sunburst/text-to-image",
        { prompt: PROMPT, quality: "low", resolution: "1k" },
        0.01,
      ],
      ["openai/gpt-image-2.5-flare/text-to-image", { prompt: PROMPT }, 0.024],
      [
        "openai/gpt-image-2.5-sunburst/edit",
        { prompt: PROMPT, images: [image], quality: "low", resolution: "1k" },
        0.025,
      ],
      [
        "openai/gpt-image-2.5-flare/edit",
        {
          prompt: PROMPT,
          images: [image, image],
          quality: "max",
          resolution: "4k",
          mask_image: image,
        },
        1.045,
      ],
    ];
    for (const [model, payload, usd] of cases) {
      for (const background of ["auto", "transparent", "opaque"]) {
        const result = estimate(model, { ...payload, background });
        expect(result.warnings, `${model} ${background}`).toEqual([]);
        expect(result.usd, `${model} ${background}`).toBeCloseTo(usd, 9);
      }
    }
  });
});

describe("wavespeed pruna-ai/p-video-2-pro/image-to-video", () => {
  const model = "pruna-ai/p-video-2-pro/image-to-video";
  const IMAGE = "https://example.com/cat.jpg";

  it("defaults to 5 s at 768p in speed mode; the extras add nothing", () => {
    expect(estimate(model, { prompt: PROMPT, image: IMAGE }).usd).toBeCloseTo(
      0.175,
      9
    );
    for (const extra of [
      { last_image: IMAGE },
      { prompt_upsampler: "max" },
      { seed: 7 },
    ]) {
      expect(
        estimate(model, { prompt: PROMPT, image: IMAGE, ...extra }).usd
      ).toBeCloseTo(0.175, 9);
    }
  });
});

describe("wavespeed openai/gpt-image-2/edit", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/openai-gpt-image-2-edit-2026-12-05.json",
      "utf8"
    )
  ) as {
    model: string;
    quotes: {
      quality?: string;
      resolution?: string;
      images: number;
      price: number;
    }[];
  };

  it.each(evidence.quotes)(
    "matches the $price USD list quote for $images input(s)",
    ({ images, quality, resolution, price }) => {
      const result = estimate(evidence.model, {
        images: Array<string>(images).fill("https://example.com/cat.jpg"),
        quality,
        resolution,
      });
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
    }
  );

  it.each(
    [undefined, [], Array<string>(17).fill("https://example.com/cat.jpg")].map(
      (images) => ({ images })
    )
  )("requires a valid source image count for an estimate", ({ images }) => {
    const result = estimate(evidence.model, { images });
    expect(result.usd).toBe(0);
    expect(result.warnings).toHaveLength(1);
  });
});

describe("wavespeed x-ai/grok-imagine-image-v2.0/text-to-image", () => {
  const model = "x-ai/grok-imagine-image-v2.0/text-to-image";

  it("bills the medium 2k default, the most expensive request", () => {
    expect(estimate(model, { prompt: PROMPT }).usd).toBeCloseTo(0.08, 9);
  });
});

describe("wavespeed bytedance/seedream-v5.5", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/bytedance-seedream-v5.5-2026-12-05.json",
      "utf8"
    )
  ) as {
    model: string;
    discount_rate: number;
    quotes: {
      resolution?: string;
      aspect_ratio?: string;
      output_format?: string;
      background?: string;
      price: number;
      discounted_price: number;
    }[];
  };
  it.each(evidence.quotes)(
    "prices one image at its $price list rate",
    ({ price, discounted_price, ...settings }) => {
      const result = estimate(evidence.model, { prompt: PROMPT, ...settings });
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBe(price);
      expect((result.usd * evidence.discount_rate) / 100).toBeCloseTo(
        discounted_price,
        9
      );
    }
  );
});

describe("wavespeed bytedance/seedream-v5.5/layer-decomposition", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/bytedance-seedream-v5.5-layer-decomposition-2026-12-05.json",
      "utf8"
    )
  ) as {
    model: string;
    discount_rate: number;
    quotes: {
      resolution?: string;
      max_images?: number;
      price: number;
      discounted_price: number;
    }[];
  };
  const image = "https://example.com/cat.jpg";
  it.each(evidence.quotes)(
    "matches the $price list quote including the input photo",
    ({ price, discounted_price, ...settings }) => {
      const result = estimate(evidence.model, { image, ...settings });
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
      expect((result.usd * evidence.discount_rate) / 100).toBeCloseTo(
        discounted_price,
        9
      );
    }
  );
  it.each([
    { image: undefined },
    { resolution: "3k" },
    { max_images: 1 },
    { max_images: 101 },
    { max_images: "2" },
    { max_images: 7.5 },
  ])("declines an unsupported request %o", (change) => {
    const result = estimate(evidence.model, { image, ...change });
    expect(result.warnings).toHaveLength(1);
    expect(result.usd).toBe(0);
  });
});

describe("wavespeed black-forest-labs/flux-3.1-image/text-to-image", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/black-forest-labs-flux-3.1-image-text-to-image-2026-12-06.json",
      "utf8"
    )
  ) as {
    model: string;
    discount_rate: number;
    quotes: {
      mode?: string;
      resolution?: string;
      output_format?: string;
      aspect_ratio?: string;
      bounding_boxes?: unknown[];
      price: number;
      discounted_price: number;
    }[];
  };

  it.each(evidence.quotes)(
    "matches the $price list quote for mode=$mode resolution=$resolution",
    ({ price, discounted_price, ...settings }) => {
      const result = estimate(evidence.model, { prompt: PROMPT, ...settings });
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
      expect((result.usd * evidence.discount_rate) / 100).toBeCloseTo(
        discounted_price,
        9
      );
    }
  );
});

describe("wavespeed bytedance/seedream-v5.5/edit", () => {
  const model = "bytedance/seedream-v5.5/edit";
  const image = "https://example.com/cat.jpg";
  const images = (n: number) => Array.from({ length: n }, () => image);

  it("bills the resolution rate plus 0.008 USD per input image", () => {
    for (const [resolution, count, usd] of [
      [undefined, 1, 0.028],
      ["1.5k", 1, 0.028],
      ["1k", 2, 0.036],
      ["1k", 5, 0.06],
      ["1k", 10, 0.1],
      ["2k", 1, 0.043],
      ["2k", 2, 0.051],
      ["2k", 10, 0.115],
      ["3k", 1, 0.087],
      ["3k", 2, 0.095],
    ] as const) {
      expect(
        estimate(model, { prompt: PROMPT, images: images(count), resolution })
          .usd,
        `${resolution} x${count}`
      ).toBeCloseTo(usd, 9);
    }
  });

  it("fails closed without an images list", () => {
    const result = estimate(model, { prompt: PROMPT });
    expect(result.usd).toBe(0);
    expect(result.warnings).toHaveLength(1);
  });
});

describe("wavespeed kwaivgi/kling-image-v4.0/image-set", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/kwaivgi-kling-image-v4.0-image-set-2026-12-05.json",
      "utf8"
    )
  ) as {
    model: string;
    quotes: {
      resolution?: string;
      num_images?: number;
      references?: number;
      price: number;
    }[];
  };
  it.each(evidence.quotes)(
    "matches the free quote of $price USD",
    ({ resolution, num_images, references, price }) => {
      const result = estimate(evidence.model, {
        resolution,
        num_images,
        images:
          references === undefined
            ? undefined
            : Array<string>(references).fill("https://example.com/boat.png"),
      });
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
    }
  );

  it.each([
    { num_images: 1 },
    { num_images: 11 },
    { num_images: 2.5 },
    { num_images: "2" },
    { resolution: "1k" },
    { images: "boat.png" },
    { images: Array<string>(11).fill("boat.png") },
  ])("declines to estimate an unsupported request %o", (payload) => {
    const result = estimate(evidence.model, payload);
    expect(result.usd).toBe(0);
    expect(result.warnings).toHaveLength(1);
  });
});

describe("wavespeed kwaivgi/kling-image-v4.0/long-image", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/kwaivgi-kling-image-v4.0-long-image-2026-12-05.json",
      "utf8"
    )
  ) as {
    model: string;
    quotes: {
      page_type: string;
      resolution?: string;
      length?: string;
      references?: number;
      price: number;
    }[];
  };
  const image = "https://example.com/product.png";

  it.each(evidence.quotes)(
    "matches the $page_type quote of $price USD",
    ({ page_type, resolution, length, references, price }) => {
      const result = estimate(evidence.model, {
        page_type,
        resolution,
        length,
        images:
          references === undefined
            ? undefined
            : Array<string>(references).fill(image),
      });
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
    }
  );

  it.each([
    {},
    { page_type: "blog" },
    { page_type: "ecommerce" },
    { page_type: "ecommerce", length: "any", images: [image] },
    { page_type: "webpage", resolution: "4k" },
    { page_type: "webpage", images: "image" },
    { page_type: "webpage", images: Array<string>(4).fill(image) },
  ])("declines to estimate unsupported pricing inputs %o", (payload) => {
    const result = estimate(evidence.model, payload);
    expect(result.usd).toBe(0);
    expect(result.warnings).toHaveLength(1);
  });
});

describe("wavespeed kwaivgi/kling-image-v4.0/edit", () => {
  const model = "kwaivgi/kling-image-v4.0/edit";
  const image = "https://example.com/cat.jpg";
  const images = (n: number) => Array.from({ length: n }, () => image);

  // Free quotes (POST /api/v3/model/price) on 2026-11-20, list price.
  it("bills the resolution rate per output plus 0.003 USD per input", () => {
    for (const [resolution, outputs, inputs, usd] of [
      [undefined, undefined, 1, 0.066],
      ["2k", 1, 1, 0.066],
      ["4k", 1, 1, 0.097],
      ["8k", 1, 1, 0.16],
      ["2k", 2, 1, 0.129],
      ["2k", 9, 1, 0.57],
      ["2k", 1, 2, 0.069],
      ["4k", 2, 3, 0.197],
      ["8k", 1, 10, 0.187],
    ] as const) {
      expect(
        estimate(model, {
          prompt: PROMPT,
          images: images(inputs),
          resolution,
          num_images: outputs,
        }).usd,
        `${String(resolution)} x${String(outputs)} in ${inputs}`
      ).toBeCloseTo(usd, 9);
    }
  });

  it("fails closed without an images list or on a count off the grid", () => {
    expect(estimate(model, { prompt: PROMPT }).usd).toBe(0);
    expect(estimate(model, { prompt: PROMPT }).warnings).not.toEqual([]);
    for (const num_images of [0, 10, 1.5]) {
      const result = estimate(model, {
        prompt: PROMPT,
        images: [image],
        num_images,
      });
      expect(result.usd, String(num_images)).toBe(0);
      expect(result.warnings, String(num_images)).not.toEqual([]);
    }
  });
});

describe("wavespeed kwaivgi/kling-image-v4.0/text-to-image", () => {
  const model = "kwaivgi/kling-image-v4.0/text-to-image";

  // Free quotes (POST /api/v3/model/price) on 2026-11-20, list price.
  it("bills the resolution rate per output image", () => {
    for (const [resolution, outputs, usd] of [
      [undefined, undefined, 0.063],
      ["2k", 1, 0.063],
      ["4k", 1, 0.094],
      ["8k", 1, 0.157],
      ["2k", 2, 0.126],
      ["2k", 9, 0.567],
      ["4k", 4, 0.376],
      ["8k", 9, 1.413],
    ] as const) {
      expect(
        estimate(model, {
          prompt: PROMPT,
          resolution,
          num_images: outputs,
        }).usd,
        `${String(resolution)} x${String(outputs)}`
      ).toBeCloseTo(usd, 9);
    }
  });

  it("fails closed on a count off the grid", () => {
    for (const num_images of [0, 10, 1.5]) {
      const result = estimate(model, { prompt: PROMPT, num_images });
      expect(result.usd, String(num_images)).toBe(0);
      expect(result.warnings, String(num_images)).not.toEqual([]);
    }
  });
});

describe("wavespeed skywork-ai/skyreels-v4/text-to-video", () => {
  const model = "skywork-ai/skyreels-v4/text-to-video";

  it("defaults to 5 s at 1080p in std mode; sound and aspect ratio add nothing", () => {
    expect(estimate(model, { prompt: PROMPT }).usd).toBeCloseTo(1.75, 9);
    for (const duration of [3, 4, 6, 10]) {
      expect(
        estimate(model, { prompt: PROMPT, duration }).usd,
        `${duration} s`
      ).toBeCloseTo(0.35 * duration, 9);
    }
    for (const extra of [
      { sound: true },
      { aspect_ratio: "9:16" },
      { aspect_ratio: "1:1" },
    ]) {
      expect(estimate(model, { prompt: PROMPT, ...extra }).usd).toBeCloseTo(
        1.75,
        9
      );
    }
    expect(
      estimate(model, { prompt: PROMPT, mode: "fast", sound: true }).usd
    ).toBeCloseTo(1.375, 9);
  });
});

// ac-x41dxy: the Gemini Omni 1.2 rows were verified by free quotes on
// 2026-11-18, not on the 2026-11-02 date of the shared source() helper.
describe("wavespeed Gemini Omni 1.2 verification dates", () => {
  it("dates every 1.2 row 2026-11-18", () => {
    for (const operation of [
      "text-to-video",
      "video-edit",
      "reference-to-video",
    ]) {
      const model = `google/gemini-omni-1.2-flash/${operation}`;
      expect(PRICING.wavespeed[model]?.source, model).toEqual({
        url: `https://wavespeed.ai/models/${model}`,
        asOf: "2026-11-18",
      });
    }
  });
});

describe("wavespeed Gemini Omni 1.1 generation rate sources", () => {
  it.each(["text-to-video", "image-to-video", "reference-to-video"])(
    "dates the %s model page to the price check",
    (operation) => {
      const model = `google/gemini-omni-1.1-flash/${operation}`;
      expect(PRICING.wavespeed[model]?.source).toEqual({
        url: `https://wavespeed.ai/models/${model}`,
        asOf: "2026-12-05",
      });
    }
  );
});

describe("wavespeed skywork-ai/skyreels-v4/image-to-video", () => {
  const model = "skywork-ai/skyreels-v4/image-to-video";
  const IMAGE = "https://example.com/cat1.jpg";

  it("defaults to 5 s at 1080p in std mode; sound and extra frames add nothing", () => {
    expect(estimate(model, { prompt: PROMPT, image: IMAGE }).usd).toBeCloseTo(
      1.75,
      9
    );
    const fast = {
      prompt: PROMPT,
      image: IMAGE,
      duration: 3,
      resolution: "480p",
      mode: "fast",
    };
    for (const extra of [
      { last_image: IMAGE },
      { images: [IMAGE, IMAGE] },
      { sound: false },
    ]) {
      expect(estimate(model, { ...fast, ...extra }).usd).toBeCloseTo(0.24, 9);
    }
    expect(
      estimate(model, {
        prompt: PROMPT,
        image: IMAGE,
        duration: 3,
        resolution: "480p",
        mode: "std",
        sound: true,
      }).usd
    ).toBeCloseTo(0.33, 9);
  });
});

describe("wavespeed microsoft/mai-image-2.7/edit", () => {
  const model = "microsoft/mai-image-2.7/edit";
  const IMAGE = "https://example.com/cat1.jpg";

  it("adds 0.0082 USD for each input image from 1 to 5", () => {
    for (const [count, usd] of [
      [1, 0.0432],
      [2, 0.0514],
      [3, 0.0596],
      [4, 0.0678],
      [5, 0.076],
    ] as const) {
      const result = estimate(model, {
        prompt: PROMPT,
        images: Array.from({ length: count }, () => IMAGE),
      });
      expect(result.warnings, `${count} image(s)`).toEqual([]);
      expect(result.usd, `${count} image(s)`).toBeCloseTo(usd, 9);
    }
  });

  it("fails closed when images are missing, empty, non-array, or exceed 5", () => {
    for (const payload of [
      { prompt: PROMPT },
      { prompt: PROMPT, images: [] },
      { prompt: PROMPT, images: IMAGE },
      { prompt: PROMPT, images: Array.from({ length: 6 }, () => IMAGE) },
    ]) {
      const result = estimate(model, payload);
      expect(result.usd, JSON.stringify(payload)).toBe(0);
      expect(result.warnings, JSON.stringify(payload)).toHaveLength(1);
    }
  });
});

describe("wavespeed microsoft/mai-image-2.7/text-to-image", () => {
  const model = "microsoft/mai-image-2.7/text-to-image";

  it("prices one image by resolution, defaulting to 1k", () => {
    for (const [options, usd] of [
      [{}, 0.07],
      [{ resolution: "1k" }, 0.07],
      [{ resolution: "2k", aspect_ratio: "4:1" }, 0.14],
    ] as const) {
      const result = estimate(model, { prompt: PROMPT, ...options });
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(usd, 9);
    }
  });
});

describe("wavespeed bytedance/seedance-2.5-flash/image-to-video", () => {
  const model = "bytedance/seedance-2.5-flash/image-to-video";
  const image = "https://example.com/cat.jpg";

  it("bills 5 s at 720p by default", () => {
    expect(estimate(model, { prompt: PROMPT, image }).usd).toBeCloseTo(1.2, 9);
  });
});

describe("wavespeed microsoft/mai-image-2.7-flash/text-to-image", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/microsoft-mai-image-2.7-flash-text-to-image-2026-12-05.json",
      "utf8"
    )
  ) as {
    model: string;
    quotes: { resolution?: string; aspect_ratio?: string; price: number }[];
  };
  it.each(evidence.quotes)(
    "matches the free quote of $price USD",
    ({ resolution, aspect_ratio, price }) => {
      const result = estimate(evidence.model, {
        prompt: PROMPT,
        resolution,
        aspect_ratio,
      });
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBe(price);
    }
  );
});

describe("wavespeed microsoft/mai-image-2.7-flash/edit", () => {
  const model = "microsoft/mai-image-2.7-flash/edit";
  const IMAGE = "https://example.com/cat1.jpg";

  // Free quotes (POST /api/v3/model/price) read 2026-11-25, list price
  // (discount_rate 100): 0.0103 USD base plus 0.0026 USD per input image.
  it("prices the recorded payload at the 0.0129 USD list quote", () => {
    const result = estimate(model, {
      prompt: PROMPT,
      images: [IMAGE],
    });

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.0129, 9);
  });

  it("fails closed when images are missing, empty, non-array, or exceed 5", () => {
    for (const payload of [
      { prompt: PROMPT },
      { prompt: PROMPT, images: [] },
      { prompt: PROMPT, images: IMAGE },
      { prompt: PROMPT, images: Array.from({ length: 6 }, () => IMAGE) },
    ]) {
      const result = estimate(model, payload);
      expect(result.usd, JSON.stringify(payload)).toBe(0);
      expect(result.warnings, JSON.stringify(payload)).toHaveLength(1);
    }
  });
});

describe("wavespeed skywork-ai/skyreels-v4/reference-to-video", () => {
  const model = "skywork-ai/skyreels-v4/reference-to-video";
  const video = "https://example.com/cat.mp4";
  it("prices the default five seconds with and without a video reference", () => {
    expect(estimate(model, { prompt: PROMPT }).usd).toBeCloseTo(1.75);
    expect(
      estimate(model, { prompt: PROMPT, ref_videos: [video] }).usd
    ).toBeCloseTo(3.125, 9);
  });
});

// ac-m7ityt: every Wan 3.0 page moved its promotion to discount_rate 90 by
// 2026-11-30 (95, 95, 95 and 100 on 2026-11-02) with no end date, and the
// list cells did not change. The rows keep pricing the list.
describe("wavespeed Wan 3.0 re-read 2026-11-30", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/alibaba-wan-3-0-2026-11-30.json",
      "utf8"
    )
  ) as {
    models: {
      id: string;
      prior_discount_rate: number;
      page: {
        base_price_micros: number;
        discount_rate: number;
        price_inputs: string[];
      };
      quotes: {
        inputs: Record<string, unknown>;
        hints?: CostHints;
        price: number;
        discounted_price: number;
        discount_rate: number;
      }[];
    }[];
  };

  it("moves every promotion to 90% of an unchanged list", () => {
    expect(
      evidence.models.map((model) => [
        model.id,
        model.prior_discount_rate,
        model.page.discount_rate,
        model.page.base_price_micros,
      ])
    ).toEqual([
      ["alibaba/wan-3.0/text-to-video", 95, 90, 100000],
      ["alibaba/wan-3.0/image-to-video", 95, 90, 100000],
      ["alibaba/wan-3.0/reference-to-video", 95, 90, 300000],
      ["alibaba/wan-3.0/video-edit", 100, 90, 100000],
    ]);
  });

  it("prices each quote at its list amount, not the payable one", () => {
    let quotes = 0;
    for (const model of evidence.models) {
      for (const quote of model.quotes) {
        const result = estimate(model.id, quote.inputs, quote.hints);
        const label = `${model.id} ${JSON.stringify(quote.inputs)}`;
        expect(result.warnings, label).toEqual([]);
        expect(result.usd, label).toBeCloseTo(quote.price, 9);
        expect(quote.discount_rate, label).toBe(90);
        expect(quote.discounted_price, label).toBeCloseTo(quote.price * 0.9, 9);
        quotes += 1;
      }
    }
    expect(quotes).toBe(40);
  });

  it("bills only the page's price inputs", () => {
    expect(
      Object.fromEntries(
        evidence.models.map((model) => [model.id, model.page.price_inputs])
      )
    ).toEqual({
      "alibaba/wan-3.0/text-to-video": ["duration", "resolution"],
      "alibaba/wan-3.0/image-to-video": ["duration", "resolution"],
      "alibaba/wan-3.0/reference-to-video": [
        "duration",
        "reference_videos",
        "resolution",
      ],
      "alibaba/wan-3.0/video-edit": ["duration", "resolution", "video"],
    });
  });

  it("dates the four rows 2026-11-30", () => {
    for (const model of evidence.models) {
      expect(PRICING.wavespeed[model.id]?.source, model.id).toEqual({
        url: `https://wavespeed.ai/models/${model.id}`,
        asOf: "2026-11-30",
      });
    }
  });
});

describe.each([
  "kling-v4.0-flash-image-to-video-2026-11-30",
  "kling-v4.0-image-to-video-2026-11-30",
  "kling-v4.0-flash-text-to-video-2026-11-30",
  "kling-v4.0-flash-reference-to-video-2026-11-30",
  "kling-v4.0-text-to-video-2026-11-30",
  "kling-v4.0-video-extend-2026-12-01",
])("WaveSpeed %s pricing", (fixture) => {
  const evidence = JSON.parse(
    readFileSync(
      `tests/fixtures/wavespeed-evidence/kwaivgi-${fixture}.json`,
      "utf8"
    )
  ) as {
    model: string;
    quotes: { inputs: Record<string, unknown>; price: number }[];
  };

  it.each(evidence.quotes)(
    "matches the published quote of $price USD",
    ({ inputs, price }) => {
      const result = estimate(evidence.model, inputs);
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
    }
  );
});

describe("WaveSpeed Kling 4.0 reference-to-video pricing", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/kwaivgi-kling-v4.0-reference-to-video-2026-11-30.json",
      "utf8"
    )
  ) as {
    model: string;
    inputVideoSecondsByUrl: Record<string, number>;
    quotes: {
      inputs: Record<string, unknown> & { videos?: string[] };
      price: number;
    }[];
  };

  it.each(evidence.quotes)(
    "matches the list quote of $price USD",
    ({ inputs, price }) => {
      // ffprobe durations of the public, commit-pinned input clips.
      const inputDurationSeconds = inputs.videos?.reduce(
        (total, url) => total + evidence.inputVideoSecondsByUrl[url],
        0
      );
      const result = estimate(evidence.model, inputs, { inputDurationSeconds });
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
    }
  );

  it("requests a duration hint when a reference video needs pricing", () => {
    const result = estimate(evidence.model, { videos: ["clip.mp4"] });
    expect(result.usd).toBe(0);
    expect(result.warnings.join(" ")).toContain(
      "costHints.inputDurationSeconds"
    );
  });
});

describe.each([
  { model: "kwaivgi-kling-v4.0-flash-video-edit", date: "2026-11-30" },
  { model: "kwaivgi-kling-v4.0-video-edit", date: "2026-12-01" },
])("WaveSpeed $model pricing", ({ model, date }) => {
  const evidence = JSON.parse(
    readFileSync(
      `tests/fixtures/wavespeed-evidence/${model}-${date}.json`,
      "utf8"
    )
  ) as {
    model: string;
    inputVideoSecondsByUrl: Record<string, number>;
    quotes: {
      inputs: Record<string, unknown> & { video: string };
      price: number;
    }[];
  };

  it.each(evidence.quotes)(
    "matches the list quote of $price USD",
    ({ inputs, price }) => {
      const inputDurationSeconds =
        evidence.inputVideoSecondsByUrl[inputs.video];
      const result = estimate(evidence.model, inputs, { inputDurationSeconds });
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
    }
  );

  it("requires the input length when estimating an edit", () => {
    const unknown = estimate(evidence.model, {
      video: "clip.mp4",
      duration: 3,
    });
    expect(unknown.usd).toBe(0);
    expect(unknown.warnings.join(" ")).toContain(
      "costHints.inputDurationSeconds"
    );
  });
});

// ac-hih2zr: WaveSpeed cut Wan 3.0 Prime list rates from 0.075/0.15/0.30 to
// 0.07/0.14/0.28 USD/s at 480p/720p/1080p (discount_rate 90 unchanged).
describe("WaveSpeed Wan 3.0 Prime pricing (re-quoted 2026-12-09)", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/alibaba-wan-3-0-prime-2026-12-09.json",
      "utf8"
    )
  ) as {
    inputVideoSecondsByUrl: Record<string, number>;
    models: {
      id: string;
      base_price: number;
      quotes: {
        inputs: Record<string, unknown> & {
          video?: string;
          reference_videos?: string[];
        };
        price: number;
        discounted_price: number;
        discount_rate: number;
      }[];
    }[];
  };
  const byModel = new Map(evidence.models.map((m) => [m.id, m]));

  it("records the updated catalog base_price and 2026-12-09 source dates", () => {
    expect(evidence.models.map((m) => [m.id, m.base_price])).toEqual([
      ["alibaba/wan-3.0-prime/image-to-video", 0.14],
      ["alibaba/wan-3.0-prime/image-to-video-spicy", 0.14],
      ["alibaba/wan-3.0-prime/reference-to-video", 0.42],
      ["alibaba/wan-3.0-prime/text-to-video", 0.14],
      ["alibaba/wan-3.0-prime/video-edit", 0.14],
    ]);
    for (const model of evidence.models) {
      expect(PRICING.wavespeed[model.id]?.source, model.id).toEqual({
        url: `https://wavespeed.ai/models/${model.id}`,
        asOf: "2026-12-09",
      });
    }
  });

  describe("reference-to-video", () => {
    const modelId = "alibaba/wan-3.0-prime/reference-to-video";
    const model = byModel.get(modelId)!;

    it.each(model.quotes)(
      "matches the list quote of $price USD",
      ({ inputs, price, discounted_price, discount_rate }) => {
        const inputDurationSeconds = inputs.reference_videos?.reduce(
          (total, url) => total + evidence.inputVideoSecondsByUrl[url],
          0
        );
        const result = estimate(modelId, inputs, { inputDurationSeconds });
        expect(result.warnings).toEqual([]);
        expect(result.usd).toBeCloseTo(price, 9);
        expect(discount_rate).toBe(90);
        expect(discounted_price).toBeCloseTo(price * 0.9, 9);
      }
    );

    it("requires a video-length hint, caps reference billing and checks the combined limit", () => {
      const payload = { reference_videos: ["ref.mp4"], duration: 15 };
      const unknown = estimate(modelId, payload);
      expect(unknown.usd).toBe(0);
      expect(unknown.warnings.join(" ")).toContain(
        "costHints.inputDurationSeconds"
      );
      expect(
        estimate(modelId, payload, { inputDurationSeconds: 16 }).usd
      ).toBeCloseTo(4.2, 9);
      expect(
        estimate(
          modelId,
          { ...payload, duration: 16 },
          { inputDurationSeconds: 15 }
        ).usd
      ).toBe(0);
      expect(
        estimate(
          modelId,
          { ...payload, duration: 2 },
          { inputDurationSeconds: 0.5 }
        ).usd
      ).toBeCloseTo(0.42, 9);
    });
  });

  describe("video-edit", () => {
    const modelId = "alibaba/wan-3.0-prime/video-edit";
    const model = byModel.get(modelId)!;

    it.each(model.quotes)(
      "matches the list quote of $price USD",
      ({ inputs, price, discounted_price, discount_rate }) => {
        const inputDurationSeconds =
          evidence.inputVideoSecondsByUrl[inputs.video!];
        const result = estimate(modelId, inputs, { inputDurationSeconds });
        expect(result.warnings).toEqual([]);
        expect(result.usd).toBeCloseTo(price, 9);
        expect(discount_rate).toBe(90);
        expect(discounted_price).toBeCloseTo(price * 0.9, 9);
      }
    );

    it("requires the input length when estimating an edit", () => {
      const unknown = estimate(modelId, { video: "clip.mp4", duration: 3 });
      expect(unknown.usd).toBe(0);
      expect(unknown.warnings.join(" ")).toContain(
        "costHints.inputDurationSeconds"
      );
    });
  });
});

describe("wavespeed google/nano-banana-2.1 search surcharge", () => {
  const image = "https://example.com/cat.jpg";

  // Free quotes (POST /api/v3/model/price) read 2026-12-13, list price: when
  // WaveSpeed moved Nano Banana 3 searches to 0.015 USD, Nano Banana 2.1
  // searches stayed at 0.014 USD.
  it.each([
    ["text-to-image", {}, 0.04],
    ["text-to-image", { enable_web_search: true }, 0.054],
    [
      "text-to-image",
      { enable_web_search: true, enable_image_search: true },
      0.068,
    ],
    [
      "text-to-image",
      { resolution: "4k", enable_web_search: true, enable_image_search: true },
      0.163,
    ],
    ["edit", { images: [image] }, 0.042],
    ["edit", { images: [image], enable_web_search: true }, 0.056],
    [
      "edit",
      {
        images: [image, image],
        resolution: "4k",
        enable_web_search: true,
        enable_image_search: true,
      },
      0.167,
    ],
  ] as const)("prices %s %o at the %s list quote", (leaf, settings, price) => {
    const result = estimate(`google/nano-banana-2.1/${leaf}`, {
      prompt: PROMPT,
      ...settings,
    });
    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(price, 9);
  });
});

describe("wavespeed google/nano-banana-3/text-to-image", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/google-nano-banana-3-text-to-image-2026-12-13.json",
      "utf8"
    )
  ) as {
    model: string;
    discount_rate: number;
    quotes: {
      resolution?: string;
      background?: string;
      output_format?: string;
      aspect_ratio?: string;
      enable_web_search?: boolean;
      enable_image_search?: boolean;
      price: number;
      discounted_price: number;
    }[];
  };

  // Free quotes (POST /api/v3/model/price) on 2026-12-13, list price, after
  // WaveSpeed's price cut (0.04/0.06/0.12/0.35 USD, 0.015 USD per search).
  it.each(evidence.quotes)(
    "matches the $price list quote at resolution=$resolution web=$enable_web_search image=$enable_image_search",
    ({ price, discounted_price, ...settings }) => {
      const result = estimate(evidence.model, { prompt: PROMPT, ...settings });
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
      expect(result.rateAsOf).toBe("2026-12-13");
      expect((result.usd * evidence.discount_rate) / 100).toBeCloseTo(
        discounted_price,
        9
      );
    }
  );

  it.each([
    { resolution: "16k" },
    { resolution: 1024 },
    { enable_web_search: "true" },
    { enable_image_search: 1 },
  ])("fails closed on an unsupported request %o", (change) => {
    const result = estimate(evidence.model, { prompt: PROMPT, ...change });
    expect(result.warnings).toHaveLength(1);
    expect(result.usd).toBe(0);
  });
});

describe("wavespeed google/nano-banana-3/edit", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/google-nano-banana-3-edit-2026-12-13.json",
      "utf8"
    )
  ) as {
    model: string;
    discount_rate: number;
    quotes: {
      image_count: number;
      mask_image?: string;
      resolution?: string;
      background?: string;
      output_format?: string;
      aspect_ratio?: string;
      enable_web_search?: boolean;
      enable_image_search?: boolean;
      price: number;
      discounted_price: number;
    }[];
  };
  const image = "https://example.com/cat.jpg";

  // Free quotes (POST /api/v3/model/price) on 2026-12-13, list price, after
  // WaveSpeed's price cut: a non-empty mask_image adds +$0.002 list, the same
  // as one more input image, while an empty string "" adds nothing.
  it.each(evidence.quotes)(
    "matches the $price list quote for $image_count image(s) at resolution=$resolution web=$enable_web_search image=$enable_image_search",
    ({ price, discounted_price, image_count, ...settings }) => {
      const result = estimate(evidence.model, {
        prompt: PROMPT,
        images: Array(image_count).fill(image),
        ...settings,
      });
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
      expect(result.rateAsOf).toBe("2026-12-13");
      expect((result.usd * evidence.discount_rate) / 100).toBeCloseTo(
        discounted_price,
        9
      );
    }
  );

  it.each([
    { images: undefined },
    { images: image },
    { mask_image: 123 },
    { mask_image: true },
    { mask_image: null },
    { resolution: "16k" },
    { resolution: 1024 },
    { enable_web_search: "true" },
    { enable_image_search: 1 },
  ])("fails closed on an unsupported request %o", (change) => {
    const result = estimate(evidence.model, {
      prompt: PROMPT,
      images: [image],
      ...change,
    });
    expect(result.warnings).toHaveLength(1);
    expect(result.usd).toBe(0);
  });
});

describe("wavespeed google/nano-banana-3/text-to-vector", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/google-nano-banana-3-text-to-vector-2026-12-13.json",
      "utf8"
    )
  ) as {
    model: string;
    discount_rate: number;
    page: { base_price: number; price_inputs: string[] };
    quotes: {
      image_count: number;
      empty_images?: boolean;
      aspect_ratio?: string;
      price: number;
      discounted_price: number;
    }[];
  };

  it("prices one SVG at the page's flat base price", () => {
    expect(evidence.page.price_inputs).toEqual([]);
    expect(evidence.page.base_price / 1e6).toBe(0.12);
    expect(PRICING.wavespeed[evidence.model]?.source).toEqual({
      url: "https://wavespeed.ai/models/google/nano-banana-3/text-to-vector",
      asOf: "2026-12-13",
    });
  });

  // Free quotes (POST /api/v3/model/price) on 2026-12-13, list price.
  it.each(evidence.quotes)(
    "matches the $price list quote for $image_count image(s) at aspect_ratio=$aspect_ratio",
    ({ price, discounted_price, image_count, empty_images, aspect_ratio }) => {
      const images = Array(image_count).fill("https://example.com/cat.jpg");
      const result = estimate(evidence.model, {
        prompt: PROMPT,
        ...(image_count > 0 || empty_images ? { images } : {}),
        ...(aspect_ratio === undefined ? {} : { aspect_ratio }),
      });
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
      expect((result.usd * evidence.discount_rate) / 100).toBeCloseTo(
        discounted_price,
        9
      );
    }
  );
});

describe("wavespeed google/nano-banana-3/layer-decomposition", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/google-nano-banana-3-layer-decomposition-2026-12-13.json",
      "utf8"
    )
  ) as {
    model: string;
    discount_rate: number;
    page: { base_price: number; price_inputs: string[] };
    quotes: {
      num_layers?: number;
      resolution?: string;
      price: number;
      discounted_price: number;
    }[];
  };
  const image = "https://example.com/cat.jpg";

  it("prices the page's two price inputs from the published 1k base", () => {
    expect(evidence.page.price_inputs).toEqual(["num_layers", "resolution"]);
    expect(evidence.page.base_price / 1e6).toBe(0.04);
    expect(PRICING.wavespeed[evidence.model]?.source).toEqual({
      url: "https://wavespeed.ai/models/google/nano-banana-3/layer-decomposition",
      asOf: "2026-12-13",
    });
  });

  // Free quotes (POST /api/v3/model/price) on 2026-12-13, list price.
  it.each(evidence.quotes)(
    "matches the $price list quote at num_layers=$num_layers resolution=$resolution",
    ({ price, discounted_price, ...settings }) => {
      const result = estimate(evidence.model, { image, ...settings });
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
      expect((result.usd * evidence.discount_rate) / 100).toBeCloseTo(
        discounted_price,
        9
      );
    }
  );

  it.each([
    { num_layers: 2 },
    { num_layers: 7 },
    { num_layers: 3.5 },
    { num_layers: "four" },
    { resolution: "8k" },
    { resolution: 1024 },
  ])("fails closed on an unsupported request %o", (change) => {
    const result = estimate(evidence.model, { image, ...change });
    expect(result.warnings).toHaveLength(1);
    expect(result.usd).toBe(0);
  });
});

describe("wavespeed google/nano-banana-3/upscale", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/google-nano-banana-3-upscale-2026-12-13.json",
      "utf8"
    )
  ) as {
    model: string;
    discount_rate: number;
    page: { base_price: number; price_inputs: string[] };
    quotes: {
      resolution?: string;
      output_format?: string;
      price: number;
      discounted_price: number;
    }[];
  };
  const image = "https://example.com/cat.jpg";

  it("prices the page's one price input from the published 2k base", () => {
    expect(evidence.page.price_inputs).toEqual(["resolution"]);
    expect(evidence.page.base_price / 1e6).toBe(0.05);
    expect(PRICING.wavespeed[evidence.model]?.source).toEqual({
      url: "https://wavespeed.ai/models/google/nano-banana-3/upscale",
      asOf: "2026-12-13",
    });
  });

  // Free quotes (POST /api/v3/model/price) on 2026-12-13, list price.
  it.each(evidence.quotes)(
    "matches the $price list quote at resolution=$resolution output_format=$output_format",
    ({ price, discounted_price, ...settings }) => {
      const result = estimate(evidence.model, { image, ...settings });
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
      expect((result.usd * evidence.discount_rate) / 100).toBeCloseTo(
        discounted_price,
        9
      );
    }
  );
});

describe("wavespeed elevenlabs/eleven-v4", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/elevenlabs-eleven-v4-2026-12-25.json",
      "utf8"
    )
  ) as {
    model: string;
    asOf: string;
    discount_rate: number;
    page: { base_price: number; price_inputs: string[] };
    quotes: {
      text?: string;
      repeat?: string;
      characters: number;
      voice_id: string;
      stability?: number;
      similarity?: number;
      price: number;
      discounted_price: number;
    }[];
  };

  it("prices the page's sole price input at $0.12 per 1,000 characters", () => {
    expect(evidence.page.price_inputs).toEqual(["text"]);
    expect(evidence.page.base_price / 1e6).toBe(0.12);
    expect(PRICING.wavespeed[evidence.model]?.source).toEqual({
      url: "https://wavespeed.ai/models/elevenlabs/eleven-v4",
      asOf: "2026-12-21",
    });
  });

  // Free quotes (POST /api/v3/model/price) read 2026-12-25, list price.
  it.each(evidence.quotes)(
    "matches the $price quote for $characters character(s) with voice_id=$voice_id",
    ({ text, repeat, characters, price, discounted_price, ...rest }) => {
      const resolvedText = text ?? repeat!.repeat(characters);
      const result = estimate(evidence.model, {
        text: resolvedText,
        ...rest,
      });
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
      expect((result.usd * evidence.discount_rate) / 100).toBeCloseTo(
        discounted_price,
        9
      );
    }
  );

  // The 2026-12-12 recording billed $0.00048, at the $0.08 rate of that day.
  it("prices the recorded payload at $0.00072", () => {
    const result = estimate(evidence.model, {
      text: "Hello.",
      voice_id: "Alicia",
    });
    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.00072, 9);
  });

  it("takes its cost tier from the longest text WaveSpeed accepts", () => {
    const { usd } = estimate(evidence.model, {
      text: "a".repeat(10000),
      voice_id: "Alicia",
    });
    expect(usd).toBeCloseTo(1.2, 9);
    expect(classifyCostUsd(usd)).toBe("prohibitive");
    expect(
      classifyEndpoint("wavespeed", "POST", "api.v3.elevenlabs.elevenV4")
    ).toBe("prohibitive");
  });

  it.each([
    ["missing text", { voice_id: "Alicia" }],
    ["empty text", { text: "", voice_id: "Alicia" }],
    ["non-string text", { text: 42, voice_id: "Alicia" }],
    ["10001 ASCII chars", { text: "a".repeat(10001), voice_id: "Alicia" }],
    [
      "10001 emoji code points",
      { text: "😀".repeat(10001), voice_id: "Alicia" },
    ],
  ])("fails closed on %s", (_label, payload) => {
    const result = estimate(evidence.model, payload);
    expect(result.warnings).toHaveLength(1);
    expect(result.usd).toBe(0);
  });
});

describe("wavespeed elevenlabs/eleven-v4-turbo", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/elevenlabs-eleven-v4-turbo-2026-12-25.json",
      "utf8"
    )
  ) as {
    model: string;
    asOf: string;
    discount_rate: number;
    page: { base_price: number; price_inputs: string[] };
    quotes: {
      text?: string;
      repeat?: string;
      characters: number;
      voice_id: string;
      stability?: number;
      similarity?: number;
      price: number;
      discounted_price: number;
    }[];
  };

  it("prices the page's sole price input at $0.06 per 1,000 characters", () => {
    expect(evidence.page.price_inputs).toEqual(["text"]);
    expect(evidence.page.base_price / 1e6).toBe(0.06);
    expect(PRICING.wavespeed[evidence.model]?.source).toEqual({
      url: "https://wavespeed.ai/models/elevenlabs/eleven-v4-turbo",
      asOf: "2026-12-21",
    });
  });

  // Free quotes (POST /api/v3/model/price) read 2026-12-25, list price.
  it.each(evidence.quotes)(
    "matches the $price quote for $characters character(s) with voice_id=$voice_id",
    ({ text, repeat, characters, price, discounted_price, ...rest }) => {
      const resolvedText = text ?? repeat!.repeat(characters);
      const result = estimate(evidence.model, {
        text: resolvedText,
        ...rest,
      });
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
      expect((result.usd * evidence.discount_rate) / 100).toBeCloseTo(
        discounted_price,
        9
      );
    }
  );

  // The 2026-12-12 recording billed $0.00024, at the $0.04 rate of that day.
  it("prices the recorded payload at $0.00036", () => {
    const result = estimate(evidence.model, {
      text: "Hello.",
      voice_id: "Alicia",
    });
    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.00036, 9);
  });

  it("takes its cost tier from the longest text WaveSpeed accepts", () => {
    const { usd } = estimate(evidence.model, {
      text: "a".repeat(10000),
      voice_id: "Alicia",
    });
    expect(usd).toBeCloseTo(0.6, 9);
    expect(classifyCostUsd(usd)).toBe("expensive");
    expect(
      classifyEndpoint("wavespeed", "POST", "api.v3.elevenlabs.elevenV4Turbo")
    ).toBe("expensive");
  });

  it.each([
    ["missing text", { voice_id: "Alicia" }],
    ["empty text", { text: "", voice_id: "Alicia" }],
    ["non-string text", { text: 42, voice_id: "Alicia" }],
    ["10001 ASCII chars", { text: "a".repeat(10001), voice_id: "Alicia" }],
    [
      "10001 emoji code points",
      { text: "😀".repeat(10001), voice_id: "Alicia" },
    ],
  ])("fails closed on %s", (_label, payload) => {
    const result = estimate(evidence.model, payload);
    expect(result.warnings).toHaveLength(1);
    expect(result.usd).toBe(0);
  });
});

describe("wavespeed heygen/voice", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/heygen-voice-2026-12-12.json",
      "utf8"
    )
  ) as {
    model: string;
    asOf: string;
    discount_rate: number;
    page: { base_price: number; price_inputs: string[] };
    quotes: {
      text?: string;
      repeat?: string;
      characters: number;
      voice?: string;
      reference_audio?: string;
      language?: string;
      expressiveness_boost?: number;
      price: number;
      discounted_price: number;
    }[];
  };

  it("prices the page's sole price input at $0.035 per 1,000 characters with a 1,000-character minimum", () => {
    expect(evidence.page.price_inputs).toEqual(["text"]);
    expect(evidence.page.base_price / 1e6).toBe(0.035);
    expect(PRICING.wavespeed[evidence.model]?.source).toEqual({
      url: "https://wavespeed.ai/models/heygen/voice",
      asOf: "2026-12-11",
    });
  });

  // Free quotes (POST /api/v3/model/price) read 2026-12-12, list price.
  it.each(evidence.quotes)(
    "matches the $price quote for $characters character(s)",
    ({ text, repeat, characters, price, discounted_price, ...rest }) => {
      const resolvedText = text ?? repeat!.repeat(characters);
      const result = estimate(evidence.model, {
        text: resolvedText,
        ...rest,
      });
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
      expect((result.usd * evidence.discount_rate) / 100).toBeCloseTo(
        discounted_price,
        9
      );
    }
  );

  it("prices the recorded payload at $0.035 (matching the wallet delta)", () => {
    const result = estimate(evidence.model, { text: "Hello." });
    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.035, 9);
  });

  it.each([
    ["missing text", {}],
    ["empty text", { text: "" }],
    ["non-string text", { text: 42 }],
    ["5001 ASCII chars", { text: "a".repeat(5001) }],
    ["5001 emoji code points", { text: "😀".repeat(5001) }],
  ])("fails closed on %s", (_label, payload) => {
    const result = estimate(evidence.model, payload);
    expect(result.warnings).toHaveLength(1);
    expect(result.usd).toBe(0);
  });
});

describe("wavespeed mureka-ai/mureka-v9.5/generate-bgm", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/mureka-ai-mureka-v9-5-generate-bgm-2026-12-29.json",
      "utf8"
    )
  ) as {
    model: string;
    discount_rate: number;
    page: {
      base_price: number;
      min_price: number;
      variable_price: boolean;
      price_inputs: string[];
    };
    quotes: {
      case: string;
      prompt?: string;
      repeat?: string;
      characters?: number;
      duration?: number;
      output_format?: string;
      price: number;
      discounted_price: number;
    }[];
  };

  it("prices one track at the page's flat base price", () => {
    expect(evidence.page).toMatchObject({
      base_price: 225000,
      min_price: 225000,
      variable_price: false,
      price_inputs: [],
    });
    expect(evidence.page.base_price / 1e6).toBe(0.225);
    expect(PRICING.wavespeed[evidence.model]?.source).toEqual({
      url: "https://wavespeed.ai/models/mureka-ai/mureka-v9.5/generate-bgm",
      asOf: "2026-12-29",
    });
  });

  // Free quotes (POST /api/v3/model/price) read 2026-12-29, list price.
  it.each(evidence.quotes)(
    "matches the $price quote for $case",
    ({
      prompt,
      repeat,
      characters,
      duration,
      output_format,
      price,
      discounted_price,
    }) => {
      const result = estimate(evidence.model, {
        prompt: prompt ?? repeat!.repeat(characters!),
        ...(duration === undefined ? {} : { duration }),
        ...(output_format === undefined ? {} : { output_format }),
      });
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
      expect((result.usd * evidence.discount_rate) / 100).toBeCloseTo(
        discounted_price,
        9
      );
    }
  );

  it("prices the recorded payload at $0.225", () => {
    const result = estimate(evidence.model, { prompt: "Calm piano" });
    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.225, 9);
  });
});

describe("wavespeed heygen/voice/turbo", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/heygen-voice-turbo-2026-12-12.json",
      "utf8"
    )
  ) as {
    model: string;
    asOf: string;
    discount_rate: number;
    page: { base_price: number; formula_shape: string; price_inputs: string[] };
    quotes: {
      text?: string;
      repeat?: string;
      characters: number;
      voice?: string;
      reference_audio?: string;
      language?: string;
      expressiveness_boost?: number;
      price: number;
      discounted_price: number;
    }[];
  };

  it("prices the page's sole price input at $0.005 per 1,000 characters with a 1,000-character minimum", () => {
    expect(evidence.page.price_inputs).toEqual(["text"]);
    expect(evidence.page.formula_shape).toBe("08eaa13d0b86b95e");
    expect(evidence.page.base_price / 1e6).toBe(0.005);
    expect(PRICING.wavespeed[evidence.model]?.source).toEqual({
      url: "https://wavespeed.ai/models/heygen/voice/turbo",
      asOf: "2026-12-11",
    });
  });

  // Free quotes (POST /api/v3/model/price) read 2026-12-12, list price.
  it.each(evidence.quotes)(
    "matches the $price quote for $characters character(s)",
    ({ text, repeat, characters, price, discounted_price, ...rest }) => {
      const resolvedText = text ?? repeat!.repeat(characters);
      const result = estimate(evidence.model, {
        text: resolvedText,
        ...rest,
      });
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
      expect((result.usd * evidence.discount_rate) / 100).toBeCloseTo(
        discounted_price,
        9
      );
    }
  );

  it("prices the recorded payload at $0.005 (matching the wallet delta)", () => {
    const result = estimate(evidence.model, { text: "Hello." });
    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.005, 9);
  });

  it.each([
    ["missing text", {}],
    ["empty text", { text: "" }],
    ["non-string text", { text: 42 }],
    ["5001 ASCII chars", { text: "a".repeat(5001) }],
    ["5001 emoji code points", { text: "😀".repeat(5001) }],
  ])("fails closed on %s", (_label, payload) => {
    const result = estimate(evidence.model, payload);
    expect(result.warnings).toHaveLength(1);
    expect(result.usd).toBe(0);
  });
});

describe("wavespeed mureka-ai/mureka-v9.5/generate-song", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/mureka-ai-mureka-v9-5-generate-song-2026-12-29.json",
      "utf8"
    )
  ) as {
    model: string;
    discount_rate: number;
    page: {
      base_price: number;
      min_price: number;
      variable_price: boolean;
      price_inputs: string[];
    };
    quotes: {
      case: string;
      lyrics?: string;
      repeat?: string;
      characters?: number;
      prompt?: string;
      promptRepeat?: string;
      promptCharacters?: number;
      duration?: number;
      gender?: string;
      output_format?: string;
      reference_id?: string;
      vocal_id?: string;
      melody_id?: string;
      price: number;
      discounted_price: number;
    }[];
  };

  it("prices one song at the page's flat base price", () => {
    expect(evidence.page).toMatchObject({
      base_price: 225000,
      min_price: 225000,
      variable_price: false,
      price_inputs: [],
    });
    expect(evidence.page.base_price / 1e6).toBe(0.225);
    expect(PRICING.wavespeed[evidence.model]?.source).toEqual({
      url: "https://wavespeed.ai/models/mureka-ai/mureka-v9.5/generate-song",
      asOf: "2026-12-29",
    });
  });

  // Free quotes (POST /api/v3/model/price) read 2026-12-29, list price.
  it.each(evidence.quotes)(
    "matches the $price quote for $case",
    ({
      lyrics,
      repeat,
      characters,
      prompt,
      promptRepeat,
      promptCharacters,
      duration,
      gender,
      output_format,
      reference_id,
      vocal_id,
      melody_id,
      price,
      discounted_price,
    }) => {
      const resolvedPrompt =
        prompt ??
        (promptRepeat !== undefined
          ? promptRepeat.repeat(promptCharacters!)
          : undefined);
      const result = estimate(evidence.model, {
        lyrics: lyrics ?? repeat!.repeat(characters!),
        ...(resolvedPrompt === undefined ? {} : { prompt: resolvedPrompt }),
        ...(duration === undefined ? {} : { duration }),
        ...(gender === undefined ? {} : { gender }),
        ...(output_format === undefined ? {} : { output_format }),
        ...(reference_id === undefined ? {} : { reference_id }),
        ...(vocal_id === undefined ? {} : { vocal_id }),
        ...(melody_id === undefined ? {} : { melody_id }),
      });
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
      expect((result.usd * evidence.discount_rate) / 100).toBeCloseTo(
        discounted_price,
        9
      );
    }
  );

  it("prices the recorded payload at $0.225", () => {
    const result = estimate(evidence.model, { lyrics: "La la la" });
    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.225, 9);
  });
});

describe("wavespeed mureka-ai/mureka-v9.5/prompt-to-song", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/mureka-ai-mureka-v9-5-prompt-to-song-2026-12-29.json",
      "utf8"
    )
  ) as {
    model: string;
    discount_rate: number;
    page: {
      base_price: number;
      min_price: number;
      variable_price: boolean;
      price_inputs: string[];
    };
    quotes: {
      case: string;
      prompt?: string;
      promptRepeat?: string;
      promptCharacters?: number;
      styles?: string[];
      duration?: number;
      output_format?: string;
      reference_id?: string;
      vocal_id?: string;
      price: number;
      discounted_price: number;
    }[];
  };

  it("prices one song at the page's flat base price", () => {
    expect(evidence.page).toMatchObject({
      base_price: 750000,
      min_price: 750000,
      variable_price: false,
      price_inputs: [],
    });
    expect(evidence.page.base_price / 1e6).toBe(0.75);
    expect(PRICING.wavespeed[evidence.model]?.source).toEqual({
      url: "https://wavespeed.ai/models/mureka-ai/mureka-v9.5/prompt-to-song",
      asOf: "2026-12-29",
    });
  });

  // Free quotes (POST /api/v3/model/price) read 2026-12-29, list price.
  it.each(evidence.quotes)(
    "matches the $price quote for $case",
    ({
      prompt,
      promptRepeat,
      promptCharacters,
      styles,
      duration,
      output_format,
      reference_id,
      vocal_id,
      price,
      discounted_price,
    }) => {
      const resolvedPrompt =
        prompt ??
        (promptRepeat !== undefined
          ? promptRepeat.repeat(promptCharacters!)
          : undefined);
      const result = estimate(evidence.model, {
        ...(resolvedPrompt === undefined ? {} : { prompt: resolvedPrompt }),
        ...(styles === undefined ? {} : { styles }),
        ...(duration === undefined ? {} : { duration }),
        ...(output_format === undefined ? {} : { output_format }),
        ...(reference_id === undefined ? {} : { reference_id }),
        ...(vocal_id === undefined ? {} : { vocal_id }),
      });
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
      expect((result.usd * evidence.discount_rate) / 100).toBeCloseTo(
        discounted_price,
        9
      );
    }
  );

  it("prices the recorded payload at $0.75", () => {
    const result = estimate(evidence.model, { prompt: "Calm pop song" });
    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.75, 9);
  });
});

describe("wavespeed mureka-ai/mureka-v9.6/generate-bgm", () => {
  const { model, page, pageUrl, asOf, quotes } = murekaV9p6Bgm;

  it("bills one track at the published flat rate", () => {
    expect(page).toMatchObject({
      base_price: 225000,
      min_price: 225000,
      discount_rate: 100,
      variable_price: false,
      price_unit: "run",
      price_inputs: [],
    });
    expect(PRICING.wavespeed[model]).toMatchObject({
      unit: "generations",
      source: { url: pageUrl, asOf },
    });
    expect(
      classifyEndpoint(
        "wavespeed",
        "POST",
        "api.v3.murekaAi.murekaV9p6.generateBgm"
      )
    ).toBe("expensive");
  });

  // Free quotes (POST /api/v3/model/price) read 2026-12-29, list price.
  it.each(quotes)(
    "matches the $price quote for $case",
    ({ inputs, price, discounted_price }) => {
      expect(price).toBe(page.base_price / 1_000_000);
      expect(discounted_price).toBe(price);
      expect(estimate(model, inputs)).toMatchObject({
        usd: price,
        warnings: [],
      });
    }
  );
});

describe("wavespeed mureka-ai/mureka-v9.6/generate-song", () => {
  const { model, page, pageUrl, asOf, quotes } = murekaV9p6Song;

  it("bills one song at the published flat rate", () => {
    expect(page).toMatchObject({
      base_price: 225000,
      min_price: 225000,
      discount_rate: 100,
      variable_price: false,
      price_unit: "run",
      price_inputs: [],
    });
    expect(PRICING.wavespeed[model]).toMatchObject({
      unit: "generations",
      source: { url: pageUrl, asOf },
    });
    expect(
      classifyEndpoint(
        "wavespeed",
        "POST",
        "api.v3.murekaAi.murekaV9p6.generateSong"
      )
    ).toBe("expensive");
  });

  // Free quotes (POST /api/v3/model/price) read 2026-12-29, list price.
  it.each(quotes)(
    "matches the $price quote for $case",
    ({ inputs, price, discounted_price }) => {
      expect(price).toBe(page.base_price / 1_000_000);
      expect(discounted_price).toBe(price);
      expect(estimate(model, inputs)).toMatchObject({
        usd: price,
        warnings: [],
      });
    }
  );
});

describe("wavespeed mureka-ai/mureka-v9/generate-bgm", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/mureka-ai-mureka-v9-generate-bgm-2026-12-12.json",
      "utf8"
    )
  ) as {
    model: string;
    discount_rate: number;
    page: {
      base_price: number;
      min_price: number;
      variable_price: boolean;
      price_inputs: string[];
    };
    quotes: {
      case: string;
      prompt?: string;
      repeat?: string;
      characters?: number;
      number_of_songs?: number;
      output_format?: string;
      instrumental_id?: string;
      price: number;
      discounted_price: number;
    }[];
    refused: {
      case: string;
      number_of_songs: unknown;
      status: number;
      code: number;
      message: string;
    }[];
  };

  it("prices per generated track from the page's base price and price_inputs", () => {
    expect(evidence.page).toMatchObject({
      base_price: 70000,
      min_price: 70000,
      variable_price: true,
      price_inputs: ["number_of_songs"],
    });
    expect(evidence.page.base_price / 1e6).toBe(0.07);
    expect(PRICING.wavespeed[evidence.model]?.source).toEqual({
      url: "https://wavespeed.ai/models/mureka-ai/mureka-v9/generate-bgm",
      asOf: "2026-12-11",
    });
  });

  // Free quotes (POST /api/v3/model/price) read 2026-12-12, list price.
  it.each(evidence.quotes)(
    "matches the $price quote for $case",
    ({
      prompt,
      repeat,
      characters,
      number_of_songs,
      output_format,
      instrumental_id,
      price,
      discounted_price,
    }) => {
      const result = estimate(evidence.model, {
        prompt: prompt ?? repeat!.repeat(characters!),
        ...(number_of_songs === undefined ? {} : { number_of_songs }),
        ...(output_format === undefined ? {} : { output_format }),
        ...(instrumental_id === undefined ? {} : { instrumental_id }),
      });
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
      expect((result.usd * evidence.discount_rate) / 100).toBeCloseTo(
        discounted_price,
        9
      );
    }
  );

  it.each(evidence.refused)(
    "fails closed when the quote endpoint refused $case",
    ({ number_of_songs }) => {
      const result = estimate(evidence.model, {
        prompt: "Calm piano",
        number_of_songs,
      });
      expect(result.usd).toBe(0);
      expect(result.warnings.length).toBeGreaterThan(0);
    }
  );

  it("prices the recorded payload at $0.07", () => {
    const result = estimate(evidence.model, { prompt: "Calm piano" });
    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.07, 9);
  });
});

describe("wavespeed mureka-ai/mureka-v9/generate-song", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/mureka-ai-mureka-v9-generate-song-2026-12-12.json",
      "utf8"
    )
  ) as {
    model: string;
    discount_rate: number;
    page: {
      base_price: number;
      min_price: number;
      variable_price: boolean;
      price_inputs: string[];
    };
    quotes: {
      case: string;
      lyrics?: string;
      repeat?: string;
      characters?: number;
      prompt?: string;
      promptRepeat?: string;
      promptCharacters?: number;
      number_of_songs?: number;
      output_format?: string;
      reference_id?: string;
      vocal_id?: string;
      melody_id?: string;
      price: number;
      discounted_price: number;
    }[];
    refused: {
      case: string;
      number_of_songs: unknown;
      status: number;
      code: number;
      message: string;
    }[];
  };

  it("prices per generated song from the page's base price and price_inputs", () => {
    expect(evidence.page).toMatchObject({
      base_price: 70000,
      min_price: 70000,
      variable_price: true,
      price_inputs: ["number_of_songs"],
    });
    expect(evidence.page.base_price / 1e6).toBe(0.07);
    expect(PRICING.wavespeed[evidence.model]?.source).toEqual({
      url: "https://wavespeed.ai/models/mureka-ai/mureka-v9/generate-song",
      asOf: "2026-12-11",
    });
  });

  // Free quotes (POST /api/v3/model/price) read 2026-12-12, list price.
  it.each(evidence.quotes)(
    "matches the $price quote for $case",
    ({
      lyrics,
      repeat,
      characters,
      prompt,
      promptRepeat,
      promptCharacters,
      number_of_songs,
      output_format,
      reference_id,
      vocal_id,
      melody_id,
      price,
      discounted_price,
    }) => {
      const resolvedPrompt =
        prompt ??
        (promptRepeat && promptCharacters
          ? promptRepeat.repeat(promptCharacters)
          : undefined);
      const result = estimate(evidence.model, {
        lyrics: lyrics ?? repeat!.repeat(characters!),
        ...(resolvedPrompt === undefined ? {} : { prompt: resolvedPrompt }),
        ...(number_of_songs === undefined ? {} : { number_of_songs }),
        ...(output_format === undefined ? {} : { output_format }),
        ...(reference_id === undefined ? {} : { reference_id }),
        ...(vocal_id === undefined ? {} : { vocal_id }),
        ...(melody_id === undefined ? {} : { melody_id }),
      });
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
      expect((result.usd * evidence.discount_rate) / 100).toBeCloseTo(
        discounted_price,
        9
      );
    }
  );

  it.each(evidence.refused)(
    "fails closed when the quote endpoint refused $case",
    ({ number_of_songs }) => {
      const result = estimate(evidence.model, {
        lyrics: "La la la",
        number_of_songs,
      });
      expect(result.usd).toBe(0);
      expect(result.warnings.length).toBeGreaterThan(0);
    }
  );

  it("prices the recorded payload at $0.07", () => {
    const result = estimate(evidence.model, { lyrics: "La la la" });
    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.07, 9);
  });
});

describe("wavespeed google/lyria-3-pro/music", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/google-lyria-3-pro-music-2026-12-12.json",
      "utf8"
    )
  ) as {
    model: string;
    discount_rate: number;
    page: {
      base_price: number;
      min_price: number;
      variable_price: boolean;
      price_unit: string;
      price_inputs: string[];
    };
    llmsPricing: string;
    quotes: {
      case: string;
      prompt?: string;
      promptRepeat?: string;
      promptCharacters?: number;
      image?: string;
      price: number;
      discounted_price: number;
    }[];
    unvalidated: { case: string; status: number; price: number }[];
  };

  it("prices one track at the page's flat base price", () => {
    expect(evidence.page).toMatchObject({
      base_price: 80000,
      min_price: 80000,
      variable_price: false,
      price_unit: "run",
      price_inputs: [],
    });
    expect(evidence.page.base_price / 1e6).toBe(0.08);
    expect(evidence.llmsPricing).toContain("$0.08");
    expect(evidence.llmsPricing).toContain(
      "Adding an optional reference image does not change the price."
    );
    expect(PRICING.wavespeed[evidence.model]?.source).toEqual({
      url: "https://wavespeed.ai/models/google/lyria-3-pro/music",
      asOf: "2026-12-11",
    });
  });

  // Free quotes (POST /api/v3/model/price) read 2026-12-12, list price.
  it.each(evidence.quotes)(
    "matches the $price quote for $case",
    ({
      prompt,
      promptRepeat,
      promptCharacters,
      image,
      price,
      discounted_price,
    }) => {
      const result = estimate(evidence.model, {
        prompt: prompt ?? promptRepeat!.repeat(promptCharacters!),
        ...(image === undefined ? {} : { image }),
      });
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
      expect((result.usd * evidence.discount_rate) / 100).toBeCloseTo(
        discounted_price,
        9
      );
    }
  );

  it("quoted the flat price for bodies the schema refuses", () => {
    expect(evidence.unvalidated).toHaveLength(7);
    for (const item of evidence.unvalidated) {
      expect(item, item.case).toMatchObject({ status: 200, price: 0.08 });
    }
  });

  it("prices the recorded payload at $0.08", () => {
    const result = estimate(evidence.model, { prompt: "Calm piano" });
    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.08, 9);
  });
});

describe("wavespeed google/lyria-3.5/music", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/google-lyria-3p5-music-2026-12-12.json",
      "utf8"
    )
  ) as {
    model: string;
    discount_rate: number;
    page: {
      base_price: number;
      min_price: number;
      variable_price: boolean;
      price_unit: string;
      price_inputs: string[];
    };
    llmsPricing: string;
    quotes: {
      case: string;
      prompt?: string;
      promptRepeat?: string;
      promptCharacters?: number;
      image?: string;
      price: number;
      discounted_price: number;
    }[];
    unvalidated: { case: string; status: number; price: number }[];
  };

  it("prices one song at the page's flat base price", () => {
    expect(evidence.page).toMatchObject({
      base_price: 100000,
      min_price: 100000,
      variable_price: false,
      price_unit: "run",
      price_inputs: [],
    });
    expect(evidence.page.base_price / 1e6).toBe(0.1);
    expect(evidence.llmsPricing).toContain("$0.10 per generated song");
    expect(evidence.llmsPricing).toContain(
      "Billed per generation, not per second or token."
    );
    expect(PRICING.wavespeed[evidence.model]?.source).toEqual({
      url: "https://wavespeed.ai/models/google/lyria-3.5/music",
      asOf: "2026-12-11",
    });
  });

  // Free quotes (POST /api/v3/model/price) read 2026-12-12, list price.
  it.each(evidence.quotes)(
    "matches the $price quote for $case",
    ({
      prompt,
      promptRepeat,
      promptCharacters,
      image,
      price,
      discounted_price,
    }) => {
      const result = estimate(evidence.model, {
        prompt: prompt ?? promptRepeat!.repeat(promptCharacters!),
        ...(image === undefined ? {} : { image }),
      });
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
      expect((result.usd * evidence.discount_rate) / 100).toBeCloseTo(
        discounted_price,
        9
      );
    }
  );

  it("quoted the flat price for bodies the schema refuses", () => {
    expect(evidence.unvalidated).toHaveLength(8);
    for (const item of evidence.unvalidated) {
      expect(item, item.case).toMatchObject({ status: 200, price: 0.1 });
    }
  });

  it("prices the recorded payload at $0.10", () => {
    const result = estimate(evidence.model, { prompt: "Calm piano" });
    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.1, 9);
  });
});

describe("wavespeed elevenlabs/music", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/elevenlabs-music-2026-12-13.json",
      "utf8"
    )
  ) as {
    model: string;
    discount_rate: number;
    page: {
      base_price: number;
      min_price: number;
      variable_price: boolean;
      price_unit: string;
      price_inputs: string[];
    };
    llmsPricing: string;
    quotes: {
      case: string;
      prompt?: string;
      repeat?: string;
      characters?: number;
      music_length_ms?: number;
      force_instrumental?: boolean;
      output_format?: string;
      price: number;
      discounted_price: number;
    }[];
    refused: {
      case: string;
      music_length_ms: unknown;
      status: number;
      code: number;
      message: string;
    }[];
    unvalidated: { case: string; status: number; price: number }[];
  };

  it("prices per second from music_length_ms matching the page metadata", () => {
    expect(evidence.page).toMatchObject({
      base_price: 100000,
      min_price: 50000,
      variable_price: true,
      price_unit: "run",
      price_inputs: ["music_length_ms"],
    });
    expect(evidence.page.base_price / 1e6).toBe(0.1);
    expect(evidence.page.min_price / 1e6).toBe(0.05);
    expect(PRICING.wavespeed[evidence.model]?.source).toEqual({
      url: "https://wavespeed.ai/models/elevenlabs/music",
      asOf: "2026-12-11",
    });
  });

  // Free quotes (POST /api/v3/model/price) read 2026-12-13, list price.
  it.each(evidence.quotes)(
    "matches the $price quote for $case",
    ({
      prompt,
      repeat,
      characters,
      music_length_ms,
      force_instrumental,
      output_format,
      price,
      discounted_price,
    }) => {
      const result = estimate(evidence.model, {
        prompt: prompt ?? repeat!.repeat(characters!),
        ...(music_length_ms === undefined ? {} : { music_length_ms }),
        ...(force_instrumental === undefined ? {} : { force_instrumental }),
        ...(output_format === undefined ? {} : { output_format }),
      });
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
      expect((result.usd * evidence.discount_rate) / 100).toBeCloseTo(
        discounted_price,
        9
      );
    }
  );

  it.each(evidence.refused)(
    "fails closed when the quote endpoint refused $case",
    ({ music_length_ms }) => {
      const result = estimate(evidence.model, {
        prompt: "Calm piano",
        music_length_ms,
      });
      expect(result.usd).toBe(0);
      expect(result.warnings.length).toBeGreaterThan(0);
    }
  );

  it("prices the recorded payload at $0.05", () => {
    const result = estimate(evidence.model, {
      prompt: "Calm piano",
      music_length_ms: 5000,
      force_instrumental: true,
    });
    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.05, 9);
  });
});

describe("wavespeed google/gemini-3.8-flash/text-to-speech", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/google-gemini-3p8-flash-text-to-speech-2026-12-13.json",
      "utf8"
    )
  ) as {
    model: string;
    asOf: string;
    discount_rate: number;
    page: { base_price: number; min_price: number; price_inputs: string[] };
    llmsPricing: { characters: number; price: number }[];
    quotes: {
      case: string;
      inputs: Record<string, unknown>;
      characters: number;
      price: number;
      discounted_price: number;
    }[];
  };
  // The fixture stores long strings as { repeat, count } and long arrays as
  // { cycle, count }; expand them back into the quoted request body.
  const expand = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(expand);
    if (value !== null && typeof value === "object") {
      const record = value as Record<string, unknown>;
      if (typeof record.repeat === "string" && typeof record.count === "number")
        return record.repeat.repeat(record.count);
      if (Array.isArray(record.cycle) && typeof record.count === "number") {
        const cycle = record.cycle.map(expand);
        return Array.from(
          { length: record.count },
          (_, index) => cycle[index % cycle.length]
        );
      }
      return Object.fromEntries(
        Object.entries(record).map(([key, item]) => [key, expand(item)])
      );
    }
    return value;
  };
  const NOTHING_TO_SPEAK = "style_instructions only 1500";

  it("prices billable characters at $0.05 per 1,000 with a 1,000-character minimum", () => {
    expect(evidence.page.price_inputs).toEqual([
      "style_instructions",
      "text",
      "turns",
    ]);
    expect(evidence.page.base_price / 1e6).toBe(0.05);
    expect(evidence.page.min_price / 1e6).toBe(0.05);
    expect(PRICING.wavespeed[evidence.model]?.source).toEqual({
      url: "https://wavespeed.ai/models/google/gemini-3.8-flash/text-to-speech",
      asOf: "2026-12-11",
    });
    for (const { characters, price } of evidence.llmsPricing) {
      const result = estimate(evidence.model, { text: "a".repeat(characters) });
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
    }
  });

  // Free quotes (POST /api/v3/model/price) read 2026-12-13, list price.
  it.each(evidence.quotes.filter((quote) => quote.case !== NOTHING_TO_SPEAK))(
    "matches the $price quote for $case",
    ({ inputs, characters, price, discounted_price }) => {
      const result = estimate(
        evidence.model,
        expand(inputs) as Record<string, unknown>
      );
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(Math.max(characters, 1000) * 0.00005, 9);
      expect(result.usd).toBeCloseTo(price, 9);
      expect((result.usd * evidence.discount_rate) / 100).toBeCloseTo(
        discounted_price,
        9
      );
    }
  );

  it("prices the recorded payload at the $0.05 minimum (matching the bill)", () => {
    const result = estimate(evidence.model, { text: "Hello." });
    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.05, 9);
  });

  it("counts every dialogue turn and an empty text as zero characters", () => {
    const speakers = [
      { speaker_id: "Alice", voice: "Kore" },
      { speaker_id: "Bob", voice: "Puck" },
    ];
    const result = estimate(evidence.model, {
      text: "",
      speakers,
      turns: [
        { speaker_id: "Alice", text: "a".repeat(700) },
        {
          speaker_id: "Bob",
          text: "b".repeat(700),
          style_instructions: "c".repeat(100),
        },
      ],
      style_instructions: "d".repeat(100),
    });
    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(1600 * 0.00005, 9);
  });

  it.each([
    [
      "nothing to speak (style_instructions only, quoted at $0.075)",
      expand(
        evidence.quotes.find((quote) => quote.case === NOTHING_TO_SPEAK)?.inputs
      ) as Record<string, unknown>,
    ],
    ["an empty body", {}],
    ["empty text and no turns", { text: "" }],
    ["empty text and an empty turns array", { text: "", turns: [] }],
    ["non-string text", { text: 42 }],
    ["8001-character text", { text: "a".repeat(8001) }],
    ["8001 emoji code points", { text: "😀".repeat(8001) }],
    [
      "2001-character style_instructions",
      { text: "Hello.", style_instructions: "b".repeat(2001) },
    ],
    ["non-array turns", { turns: "Alice: hi" }],
    [
      "101 turns",
      {
        turns: Array.from({ length: 101 }, () => ({
          speaker_id: "Alice",
          text: "a",
        })),
      },
    ],
    ["a turn without speaker_id", { turns: [{ text: "a".repeat(1500) }] }],
    [
      "a turn with an empty text",
      { turns: [{ speaker_id: "Alice", text: "" }] },
    ],
    [
      "a turn with 8001-character text",
      { turns: [{ speaker_id: "Alice", text: "a".repeat(8001) }] },
    ],
    [
      "a turn with 2001-character style_instructions",
      {
        turns: [
          {
            speaker_id: "Alice",
            text: "a",
            style_instructions: "b".repeat(2001),
          },
        ],
      },
    ],
    ["a non-object turn", { turns: ["Alice: hi"] }],
  ])("fails closed on %s", (_label, payload) => {
    const result = estimate(evidence.model, payload);
    expect(result.warnings).toHaveLength(1);
    expect(result.usd).toBe(0);
  });
});

describe("wavespeed elevenlabs/music-v2", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/elevenlabs-music-v2-2026-12-13.json",
      "utf8"
    )
  ) as {
    model: string;
    discount_rate: number;
    page: {
      base_price: number;
      min_price: number;
      variable_price: boolean;
      price_unit: string;
      price_inputs: string[];
    };
    llmsPricing: string;
    quotes: {
      case: string;
      prompt?: string;
      repeat?: string;
      characters?: number;
      music_length_ms?: number;
      force_instrumental?: boolean;
      output_format?: string;
      price: number;
      discounted_price: number;
    }[];
    refused: {
      case: string;
      music_length_ms: unknown;
      status: number;
      code: number;
      message: string;
    }[];
    unvalidated: { case: string; status: number; price: number }[];
  };

  it("prices per started minute from music_length_ms matching the page metadata", () => {
    expect(evidence.page).toMatchObject({
      base_price: 750000,
      min_price: 750000,
      variable_price: true,
      price_unit: "run",
      price_inputs: ["music_length_ms"],
    });
    expect(evidence.page.base_price / 1e6).toBe(0.75);
    expect(evidence.llmsPricing).toContain(
      "rounded up to the next whole minute"
    );
    expect(PRICING.wavespeed[evidence.model]?.source).toEqual({
      url: "https://wavespeed.ai/models/elevenlabs/music-v2",
      asOf: "2026-12-11",
    });
  });

  // Free quotes (POST /api/v3/model/price) read 2026-12-13, list price.
  it.each(evidence.quotes)(
    "matches the $price quote for $case",
    ({
      prompt,
      repeat,
      characters,
      music_length_ms,
      force_instrumental,
      output_format,
      price,
      discounted_price,
    }) => {
      const result = estimate(evidence.model, {
        prompt: prompt ?? repeat!.repeat(characters!),
        ...(music_length_ms === undefined ? {} : { music_length_ms }),
        ...(force_instrumental === undefined ? {} : { force_instrumental }),
        ...(output_format === undefined ? {} : { output_format }),
      });
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
      expect((result.usd * evidence.discount_rate) / 100).toBeCloseTo(
        discounted_price,
        9
      );
    }
  );

  it("covers every started-minute step the quotes priced", () => {
    expect(
      [...new Set(evidence.quotes.map(({ price }) => price))].sort(
        (a, b) => a - b
      )
    ).toEqual([0.75, 1.5, 2.25, 3.75, 7.5]);
    expect(evidence.unvalidated.map(({ price }) => price)).toEqual(
      evidence.unvalidated.map(() => 0.75)
    );
  });

  it.each(evidence.refused)(
    "fails closed when the quote endpoint refused $case",
    ({ music_length_ms }) => {
      const result = estimate(evidence.model, {
        prompt: "Calm piano",
        music_length_ms,
      });
      expect(result.usd).toBe(0);
      expect(result.warnings.length).toBeGreaterThan(0);
    }
  );

  it("prices the recorded payload at $0.75", () => {
    const result = estimate(evidence.model, {
      prompt: "Calm piano",
      music_length_ms: 3000,
      force_instrumental: true,
    });
    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.75, 9);
  });
});

describe("wavespeed elevenlabs/scribe-v3", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/elevenlabs-scribe-v3-2026-12-25.json",
      "utf8"
    )
  ) as {
    model: string;
    asOf: string;
    discount_rate: number;
    page: {
      base_price: number;
      min_price: number;
      price_unit: string;
      price_inputs: string[];
    };
    quotes: {
      case: string;
      audio: string;
      keyterms?: string[];
      language_code?: string;
      secondary_language_codes?: string[];
      numbers_format?: string;
      diarize?: boolean;
      tag_audio_events?: boolean;
      durationSeconds: number;
      price: number;
      discounted_price: number;
    }[];
  };

  it("prices audio and keyterms at $0.01/min ($0.012/min with keyterms)", () => {
    expect(evidence.page.price_inputs).toEqual(["audio", "keyterms"]);
    expect(evidence.page.base_price / 1e6).toBe(0.01);
    expect(evidence.page.price_unit).toBe("second");
    expect(PRICING.wavespeed[evidence.model]?.source).toEqual({
      url: "https://wavespeed.ai/models/elevenlabs/scribe-v3",
      asOf: "2026-12-25",
    });
  });

  // Free quotes (POST /api/v3/model/price) read 2026-12-25, list price.
  // WaveSpeed rounds quotes to micro-USD (e.g. 10 s = $0.001667 vs 10/6000).
  it.each(evidence.quotes)(
    "matches the $price quote for $case",
    ({ case: _case, durationSeconds, price, discounted_price, ...payload }) => {
      const result = estimate(evidence.model, payload, { durationSeconds });
      expect(result.warnings).toEqual([]);
      expect(Math.abs(result.usd - price)).toBeLessThanOrEqual(1e-6);
      expect(
        Math.abs((result.usd * evidence.discount_rate) / 100 - discounted_price)
      ).toBeLessThanOrEqual(1e-6);
    }
  );

  it("applies the 10 s floor, proportional scaling, 1.2x keyterms surcharge, and 60 min cap", () => {
    const audio = evidence.quotes[0].audio;
    expect(
      estimate(evidence.model, { audio }, { durationSeconds: 2 }).usd
    ).toBeCloseTo(0.01 / 6, 9);
    expect(
      estimate(
        evidence.model,
        { audio, keyterms: ["a"] },
        { durationSeconds: 2 }
      ).usd
    ).toBeCloseTo(0.002, 9);
    expect(
      estimate(evidence.model, { audio }, { durationSeconds: 30 }).usd
    ).toBeCloseTo(0.005, 9);
    expect(
      estimate(
        evidence.model,
        { audio, keyterms: ["a"] },
        { durationSeconds: 30 }
      ).usd
    ).toBeCloseTo(0.006, 9);
    expect(
      estimate(evidence.model, { audio }, { durationSeconds: 60 }).usd
    ).toBeCloseTo(0.01, 9);
    expect(
      estimate(
        evidence.model,
        { audio, keyterms: ["a", "b"] },
        { durationSeconds: 60 }
      ).usd
    ).toBeCloseTo(0.012, 9);
    expect(
      estimate(evidence.model, { audio }, { durationSeconds: 3600 }).usd
    ).toBeCloseTo(0.6, 9);
    expect(
      estimate(
        evidence.model,
        { audio, keyterms: ["a"] },
        { durationSeconds: 7200 }
      ).usd
    ).toBeCloseTo(0.72, 9);
  });

  it("prices the recorded dialog.mp3 payload at the $0.001667 wallet delta", () => {
    const result = estimate(
      evidence.model,
      { audio: evidence.quotes[0].audio },
      { durationSeconds: 5.9520625 }
    );
    expect(result.warnings).toEqual([]);
    expect(Math.abs(result.usd - 0.001667)).toBeLessThanOrEqual(1e-6);
  });

  it.each([
    ["omitted costHints", undefined],
    ["zero durationSeconds", { durationSeconds: 0 }],
    ["negative durationSeconds", { durationSeconds: -5 }],
    ["NaN durationSeconds", { durationSeconds: Number.NaN }],
  ])("fails closed on %s", (_label, hints) => {
    const result = estimate(
      evidence.model,
      { audio: evidence.quotes[0].audio },
      hints
    );
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toContain("costHints.durationSeconds");
    expect(result.usd).toBe(0);
  });
});

describe("WaveSpeed HappyWan image-to-video pricing", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/alibaba-happywan-image-to-video-2026-12-15.json",
      "utf8"
    )
  ) as {
    model: string;
    quotes: { case: string; inputs: Record<string, unknown>; price: number }[];
    unvalidated: {
      case: string;
      inputs: Record<string, unknown>;
      price: number;
    }[];
  };

  it.each(evidence.quotes)(
    "matches the list quote for $case",
    ({ inputs, price }) => {
      const result = estimate(evidence.model, inputs);
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
    }
  );

  it("prices an empty body at the catalog defaults, as the quote did", () => {
    const empty = evidence.unvalidated.find(
      ({ case: label }) => label === "empty body"
    );
    expect(empty?.price).toBe(0.5);
    expect(estimate(evidence.model, {}).usd).toBeCloseTo(0.5, 9);
  });

  it("fails closed on a duration that is not a number", () => {
    const result = estimate(evidence.model, { duration: "5" });
    expect(result.usd).toBe(0);
    expect(result.warnings).toHaveLength(1);
  });
});

describe("WaveSpeed HappyWan Prime image-to-video pricing", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/alibaba-happywan-prime-image-to-video-2026-12-15.json",
      "utf8"
    )
  ) as {
    model: string;
    quotes: { case: string; inputs: Record<string, unknown>; price: number }[];
    unvalidated: {
      case: string;
      inputs: Record<string, unknown>;
      price: number;
    }[];
  };

  it.each(evidence.quotes)(
    "matches the list quote for $case",
    ({ inputs, price }) => {
      const result = estimate(evidence.model, inputs);
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
    }
  );

  it("prices an empty body at the catalog defaults, as the quote did", () => {
    const empty = evidence.unvalidated.find(
      ({ case: label }) => label === "empty body"
    );
    expect(empty?.price).toBe(0.7);
    expect(estimate(evidence.model, {}).usd).toBeCloseTo(0.7, 9);
  });

  it("prices 4k SDR at 0.51 and 4k HDR at 0.59 USD/s list (2026-12-26 free quotes and model page)", () => {
    const twoSec = estimate(evidence.model, { resolution: "4k", duration: 2 });
    expect(twoSec.warnings).toEqual([]);
    expect(twoSec.rateAsOf).toBe("2026-12-26");
    expect(twoSec.usd).toBeCloseTo(1.02, 9);
    for (const [duration, expected] of [
      [2, 1.02],
      [5, 2.55],
      [10, 5.1],
      [45, 22.95],
    ] as const) {
      expect(
        estimate(evidence.model, { resolution: "4k", duration }).usd,
        `4k default ${duration} s`
      ).toBeCloseTo(expected, 9);
      expect(
        estimate(evidence.model, {
          resolution: "4k",
          dynamic_range: "sdr",
          duration,
        }).usd,
        `4k sdr ${duration} s`
      ).toBeCloseTo(expected, 9);
    }
    for (const [duration, expected] of [
      [2, 1.18],
      [5, 2.95],
      [10, 5.9],
      [45, 26.55],
    ] as const) {
      const hdr = estimate(evidence.model, {
        resolution: "4k",
        dynamic_range: "hdr",
        duration,
      });
      expect(hdr.warnings, `4k hdr ${duration} s`).toEqual([]);
      expect(hdr.rateAsOf).toBe("2026-12-26");
      expect(hdr.usd, `4k hdr ${duration} s`).toBeCloseTo(expected, 9);
    }
    // Plain HappyWan stays 480p-1080p and fails closed on 4k.
    const plain = estimate("alibaba/happywan/image-to-video", {
      resolution: "4k",
      duration: 2,
    });
    expect(plain.usd).toBe(0);
    expect(plain.warnings).not.toEqual([]);
    // Spicy stays unchanged at 0.51 USD/s with no HDR tier.
    const spicy = estimate("alibaba/happywan-prime/image-to-video-spicy", {
      resolution: "4k",
      dynamic_range: "hdr",
      duration: 2,
    });
    expect(spicy.rateAsOf).toBe("2026-12-17");
    expect(spicy.usd).toBeCloseTo(1.02, 9);
  });

  it("fails closed on hdr below 4k or invalid duration, resolution or dynamic_range", () => {
    for (const params of [
      { duration: "5" },
      { resolution: "4K", duration: 2 },
      { resolution: "2k", duration: 2 },
      { resolution: 720, duration: 2 },
      { resolution: "", duration: 2 },
      { dynamic_range: "hdr", duration: 2 },
      { resolution: "480p", dynamic_range: "hdr", duration: 2 },
      { resolution: "720p", dynamic_range: "hdr", duration: 2 },
      { resolution: "1080p", dynamic_range: "hdr", duration: 2 },
      { resolution: "4k", dynamic_range: "bogus", duration: 2 },
      { resolution: "4k", dynamic_range: "HDR", duration: 2 },
      { resolution: "4k", dynamic_range: "", duration: 2 },
      { resolution: "4k", dynamic_range: true, duration: 2 },
      { resolution: "720p", dynamic_range: "bogus", duration: 2 },
    ]) {
      const result = estimate(evidence.model, params);
      expect(result.usd, JSON.stringify(params)).toBe(0);
      expect(result.warnings, JSON.stringify(params)).toHaveLength(1);
    }
  });
});

describe("WaveSpeed HappyWan video edit pricing", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/alibaba-happywan-video-edit-2026-12-15.json",
      "utf8"
    )
  ) as {
    model: string;
    llmsPricing: string;
    quotes: {
      case: string;
      inputs: Record<string, unknown>;
      inputDurationSeconds: number;
      price: number;
    }[];
    unvalidated: {
      case: string;
      inputs: Record<string, unknown>;
      inputDurationSeconds?: number;
      price: number;
    }[];
  };
  const base = {
    prompt: "Make the cat's fur bright orange.",
    video: "https://example.com/cat.mp4",
  };

  it.each(evidence.quotes)(
    "matches the list quote for $case",
    ({ inputs, inputDurationSeconds, price }) => {
      const result = estimate(evidence.model, inputs, {
        inputDurationSeconds,
      });
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
    }
  );

  it("ignores an unknown duration field, as the quote did", () => {
    const unknown = evidence.unvalidated.find(
      ({ case: label }) => label === "unknown field"
    );
    expect(unknown?.price).toBe(0.3);
    expect(
      estimate(evidence.model, unknown?.inputs ?? {}, {
        inputDurationSeconds: unknown?.inputDurationSeconds,
      }).usd
    ).toBeCloseTo(0.3, 9);
  });

  it("matches every list price in the llms.txt table", () => {
    // | Resolution | 2 s input | 5 s input | 10 s input | 45 s input |
    const lines = evidence.llmsPricing.split("\n");
    const header = lines.find((line) => line.startsWith("| Resolution"));
    const inputs = [...(header ?? "").matchAll(/(\d+) s input/g)].map((match) =>
      Number(match[1])
    );
    expect(inputs).toEqual([2, 5, 10, 45]);
    let cells = 0;
    for (const resolution of ["480p", "720p", "1080p"]) {
      const row = lines.find((line) => line.startsWith(`| ${resolution} |`));
      const list = [...(row ?? "").matchAll(/~~\$([\d.]+)~~/g)].map((match) =>
        Number(match[1])
      );
      expect(list, resolution).toHaveLength(inputs.length);
      inputs.forEach((seconds, i) => {
        expect(
          estimate(
            evidence.model,
            { ...base, resolution },
            { inputDurationSeconds: seconds }
          ).usd,
          `${resolution} ${seconds} s`
        ).toBeCloseTo(list[i] ?? NaN, 9);
        cells += 1;
      });
    }
    expect(cells).toBe(12);
  });

  it("rounds the input up and holds it to 2-45 s", () => {
    const at480 = (seconds: number) =>
      estimate(
        evidence.model,
        { ...base, resolution: "480p" },
        { inputDurationSeconds: seconds }
      ).usd;
    // llms.txt: a 5.01 s input bills 6 s per portion, 12 s in all.
    expect(at480(5.01)).toBeCloseTo(12 * 0.05, 9);
    expect(at480(1)).toBeCloseTo(4 * 0.05, 9);
    expect(at480(60)).toBeCloseTo(90 * 0.05, 9);
  });

  it("fails closed without the input's length or on an unknown resolution", () => {
    const missing = estimate(evidence.model, base);
    expect(missing.usd).toBe(0);
    expect(missing.warnings).toHaveLength(1);
    const offEnum = estimate(
      evidence.model,
      { ...base, resolution: "4k" },
      { inputDurationSeconds: 3 }
    );
    expect(offEnum.usd).toBe(0);
    expect(offEnum.warnings).not.toEqual([]);
  });
});

describe("WaveSpeed HappyWan Prime video edit pricing", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/alibaba-happywan-prime-video-edit-2026-12-16.json",
      "utf8"
    )
  ) as {
    model: string;
    llmsPricing: string;
    quotes: {
      case: string;
      inputs: Record<string, unknown>;
      inputDurationSeconds: number;
      price: number;
    }[];
    unvalidated: {
      case: string;
      inputs: Record<string, unknown>;
      inputDurationSeconds?: number;
      price: number;
    }[];
  };
  const base = {
    prompt: "Make the cat's fur bright orange.",
    video: "https://example.com/cat.mp4",
  };

  it.each(evidence.quotes)(
    "matches the list quote for $case",
    ({ inputs, inputDurationSeconds, price }) => {
      const result = estimate(evidence.model, inputs, {
        inputDurationSeconds,
      });
      expect(result.warnings).toEqual([]);
      // WaveSpeed quoted the 8.04 s clip (9 billed seconds, 1.008 USD) as
      // 1.007999; every other quote matches to the micro-dollar.
      expect(result.usd).toBeCloseTo(price, 5);
    }
  );

  it("ignores an unknown duration field, as the quote did", () => {
    const unknown = evidence.unvalidated.find(
      ({ case: label }) => label === "unknown field"
    );
    expect(unknown?.price).toBe(0.336);
    expect(
      estimate(evidence.model, unknown?.inputs ?? {}, {
        inputDurationSeconds: unknown?.inputDurationSeconds,
      }).usd
    ).toBeCloseTo(0.336, 9);
  });

  it("matches every list price in the llms.txt table", () => {
    // | Resolution | 2 s input | 5 s input | 10 s input | 45 s input |
    const lines = evidence.llmsPricing.split("\n");
    const header = lines.find((line) => line.startsWith("| Resolution"));
    const inputs = [...(header ?? "").matchAll(/(\d+) s input/g)].map((match) =>
      Number(match[1])
    );
    expect(inputs).toEqual([2, 5, 10, 45]);
    let cells = 0;
    for (const resolution of ["480p", "720p", "1080p"]) {
      const row = lines.find((line) => line.startsWith(`| ${resolution} |`));
      const list = [...(row ?? "").matchAll(/~~\$([\d.]+)~~/g)].map((match) =>
        Number(match[1])
      );
      expect(list, resolution).toHaveLength(inputs.length);
      inputs.forEach((seconds, i) => {
        expect(
          estimate(
            evidence.model,
            { ...base, resolution },
            { inputDurationSeconds: seconds }
          ).usd,
          `${resolution} ${seconds} s`
        ).toBeCloseTo(list[i] ?? NaN, 9);
        cells += 1;
      });
    }
    expect(cells).toBe(12);
  });

  it("bills the input at 0.6 times and the output once, rounded up and held to 2-45 s", () => {
    const at480 = (seconds: number) =>
      estimate(
        evidence.model,
        { ...base, resolution: "480p" },
        { inputDurationSeconds: seconds }
      ).usd;
    // llms.txt: a 5.01 s input bills 6 s per portion, 9.6 billed seconds.
    expect(evidence.llmsPricing).toContain("9.6 billed seconds in total");
    expect(at480(5.01)).toBeCloseTo(9.6 * 0.07, 9);
    expect(at480(1)).toBeCloseTo(3.2 * 0.07, 9);
    expect(at480(60)).toBeCloseTo(72 * 0.07, 9);
  });

  it("prices 4k at 0.51 output + 0.31 input USD/s (not the 1.6x shortcut)", () => {
    // 2026-12-17 free quote: 3 s cat clip at 4k = 2.46 list (2.337 at 95%),
    // equal to 3 x 0.51 + 3 x 0.31 (whereas 1.6 x 3 x 0.51 = 2.448).
    const cat = estimate(
      evidence.model,
      { ...base, resolution: "4k" },
      { inputDurationSeconds: 3 }
    );
    expect(cat.warnings).toEqual([]);
    expect(cat.rateAsOf).toBe("2026-12-17");
    expect(cat.usd).toBeCloseTo(2.46, 9);
    expect(cat.usd).not.toBeCloseTo(1.6 * 3 * 0.51, 3);
    // 2026-12-17 page table: 2/5/10/45 s at 4K = 1.64/4.10/8.20/36.90 list.
    for (const [seconds, expected] of [
      [2, 1.64],
      [5, 4.1],
      [10, 8.2],
      [45, 36.9],
    ] as const) {
      expect(
        estimate(
          evidence.model,
          { ...base, resolution: "4k" },
          { inputDurationSeconds: seconds }
        ).usd,
        `4k ${seconds} s`
      ).toBeCloseTo(expected, 9);
    }
  });

  it("fails closed without the input's length or on an unknown resolution", () => {
    const missing = estimate(evidence.model, base);
    expect(missing.usd).toBe(0);
    expect(missing.warnings).toHaveLength(1);
    for (const resolution of ["4K", "2k", 720]) {
      const offEnum = estimate(
        evidence.model,
        { ...base, resolution },
        { inputDurationSeconds: 3 }
      );
      expect(offEnum.usd, String(resolution)).toBe(0);
      expect(offEnum.warnings, String(resolution)).not.toEqual([]);
    }
  });
});

describe("WaveSpeed HappyWan text-to-video pricing", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/alibaba-happywan-text-to-video-2026-12-16.json",
      "utf8"
    )
  ) as {
    model: string;
    llmsPricing: string;
    page: { formula_shape: string; price_inputs: string[] };
    quotes: { case: string; inputs: Record<string, unknown>; price: number }[];
    unvalidated: {
      case: string;
      inputs: Record<string, unknown>;
      price: number;
    }[];
  };

  it.each(evidence.quotes)(
    "matches the list quote for $case",
    ({ inputs, price }) => {
      const result = estimate(evidence.model, inputs);
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
    }
  );

  it("shares the image-to-video page record and rates", () => {
    const i2v = JSON.parse(
      readFileSync(
        "tests/fixtures/wavespeed-evidence/alibaba-happywan-image-to-video-2026-12-15.json",
        "utf8"
      )
    ) as { page: { formula_shape: string; price_inputs: string[] } };
    expect(evidence.page.formula_shape).toBe(i2v.page.formula_shape);
    expect(evidence.page.price_inputs).toEqual(i2v.page.price_inputs);
    for (const resolution of ["480p", "720p", "1080p"]) {
      for (const duration of [2, 5, 45]) {
        expect(
          estimate(evidence.model, { resolution, duration }).usd,
          `${resolution} ${duration} s`
        ).toBeCloseTo(
          estimate("alibaba/happywan/image-to-video", { resolution, duration })
            .usd,
          9
        );
      }
    }
  });

  it("matches every list price in the llms.txt table", () => {
    const lines = evidence.llmsPricing.split("\n");
    expect(lines).toContain("| Resolution | Per second | 5 s | 10 s | 45 s |");
    let cells = 0;
    for (const resolution of ["480p", "720p", "1080p"]) {
      const row = lines.find((line) => line.startsWith(`| ${resolution} |`));
      const [perSecond, ...totals] = [
        ...(row ?? "").matchAll(/~~\$([\d.]+)~~/g),
      ].map((match) => Number(match[1]));
      // The shortest render is 2 s, so the rate is half of its price.
      expect(
        estimate(evidence.model, { resolution, duration: 2 }).usd / 2,
        `${resolution} per second`
      ).toBeCloseTo(perSecond ?? NaN, 9);
      cells += 1;
      [5, 10, 45].forEach((duration, i) => {
        expect(
          estimate(evidence.model, { resolution, duration }).usd,
          `${resolution} ${duration} s`
        ).toBeCloseTo(totals[i] ?? NaN, 9);
        cells += 1;
      });
    }
    expect(cells).toBe(12);
  });

  it("prices an empty body at the catalog defaults, as the quote did", () => {
    const empty = evidence.unvalidated.find(
      ({ case: label }) => label === "empty body"
    );
    expect(empty?.price).toBe(0.5);
    expect(estimate(evidence.model, {}).usd).toBeCloseTo(0.5, 9);
  });

  it("fails closed on a duration that is not a number", () => {
    const result = estimate(evidence.model, { duration: "5" });
    expect(result.usd).toBe(0);
    expect(result.warnings).toHaveLength(1);
  });
});

describe("WaveSpeed HappyWan Prime text-to-video pricing", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/alibaba-happywan-prime-text-to-video-2026-12-16.json",
      "utf8"
    )
  ) as {
    model: string;
    llmsPricing: string;
    page: { formula_shape: string; price_inputs: string[] };
    quotes: { case: string; inputs: Record<string, unknown>; price: number }[];
    unvalidated: {
      case: string;
      inputs: Record<string, unknown>;
      price: number;
    }[];
  };

  it.each(evidence.quotes)(
    "matches the list quote for $case",
    ({ inputs, price }) => {
      const result = estimate(evidence.model, inputs);
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
    }
  );

  it("shares the Prime image-to-video page record shape and rates", () => {
    const i2v = JSON.parse(
      readFileSync(
        "tests/fixtures/wavespeed-evidence/alibaba-happywan-prime-image-to-video-2026-12-15.json",
        "utf8"
      )
    ) as { page: { formula_shape: string; price_inputs: string[] } };
    expect(evidence.page.formula_shape).toBe(i2v.page.formula_shape);
    expect(evidence.page.price_inputs).toEqual(i2v.page.price_inputs);
    for (const resolution of ["480p", "720p", "1080p", "4k"]) {
      for (const duration of [2, 5, 45]) {
        expect(
          estimate(evidence.model, { resolution, duration }).usd,
          `${resolution} ${duration} s`
        ).toBeCloseTo(
          estimate("alibaba/happywan-prime/image-to-video", {
            resolution,
            duration,
          }).usd,
          9
        );
      }
    }
  });

  it("matches every list price in the llms.txt table", () => {
    const lines = evidence.llmsPricing.split("\n");
    expect(lines).toContain("| Resolution | Per second | 5 s | 10 s | 45 s |");
    let cells = 0;
    for (const resolution of ["480p", "720p", "1080p"]) {
      const row = lines.find((line) => line.startsWith(`| ${resolution} |`));
      const [perSecond, ...totals] = [
        ...(row ?? "").matchAll(/~~\$([\d.]+)~~/g),
      ].map((match) => Number(match[1]));
      // The shortest render is 2 s, so the rate is half of its price.
      expect(
        estimate(evidence.model, { resolution, duration: 2 }).usd / 2,
        `${resolution} per second`
      ).toBeCloseTo(perSecond ?? NaN, 9);
      cells += 1;
      [5, 10, 45].forEach((duration, i) => {
        expect(
          estimate(evidence.model, { resolution, duration }).usd,
          `${resolution} ${duration} s`
        ).toBeCloseTo(totals[i] ?? NaN, 9);
        cells += 1;
      });
    }
    expect(cells).toBe(12);
  });

  it("prices an empty body at the catalog defaults, as the quote did", () => {
    const empty = evidence.unvalidated.find(
      ({ case: label }) => label === "empty body"
    );
    expect(empty?.price).toBe(0.7);
    expect(estimate(evidence.model, {}).usd).toBeCloseTo(0.7, 9);
  });

  it("prices 4k SDR at 0.51 and 4k HDR at 0.59 USD/s list (2026-12-26 free quotes and model page)", () => {
    const twoSec = estimate(evidence.model, { resolution: "4k", duration: 2 });
    expect(twoSec.warnings).toEqual([]);
    expect(twoSec.rateAsOf).toBe("2026-12-26");
    expect(twoSec.usd).toBeCloseTo(1.02, 9);
    for (const [duration, expected] of [
      [2, 1.02],
      [5, 2.55],
      [10, 5.1],
      [45, 22.95],
    ] as const) {
      expect(
        estimate(evidence.model, { resolution: "4k", duration }).usd,
        `4k default ${duration} s`
      ).toBeCloseTo(expected, 9);
      expect(
        estimate(evidence.model, {
          resolution: "4k",
          dynamic_range: "sdr",
          duration,
        }).usd,
        `4k sdr ${duration} s`
      ).toBeCloseTo(expected, 9);
    }
    for (const [duration, expected] of [
      [2, 1.18],
      [5, 2.95],
      [10, 5.9],
      [45, 26.55],
    ] as const) {
      const hdr = estimate(evidence.model, {
        resolution: "4k",
        dynamic_range: "hdr",
        duration,
      });
      expect(hdr.warnings, `4k hdr ${duration} s`).toEqual([]);
      expect(hdr.rateAsOf).toBe("2026-12-26");
      expect(hdr.usd, `4k hdr ${duration} s`).toBeCloseTo(expected, 9);
    }
    const plain = estimate("alibaba/happywan/text-to-video", {
      resolution: "4k",
      duration: 2,
    });
    expect(plain.usd).toBe(0);
    expect(plain.warnings).not.toEqual([]);
  });

  it("fails closed on hdr below 4k or invalid duration, resolution or dynamic_range", () => {
    for (const params of [
      { duration: "5" },
      { resolution: "4K", duration: 2 },
      { resolution: "2k", duration: 2 },
      { resolution: 720, duration: 2 },
      { resolution: "", duration: 2 },
      { dynamic_range: "hdr", duration: 2 },
      { resolution: "480p", dynamic_range: "hdr", duration: 2 },
      { resolution: "720p", dynamic_range: "hdr", duration: 2 },
      { resolution: "1080p", dynamic_range: "hdr", duration: 2 },
      { resolution: "4k", dynamic_range: "bogus", duration: 2 },
      { resolution: "4k", dynamic_range: "HDR", duration: 2 },
      { resolution: "4k", dynamic_range: "", duration: 2 },
      { resolution: "4k", dynamic_range: true, duration: 2 },
      { resolution: "720p", dynamic_range: "bogus", duration: 2 },
    ]) {
      const result = estimate(evidence.model, params);
      expect(result.usd, JSON.stringify(params)).toBe(0);
      expect(result.warnings, JSON.stringify(params)).toHaveLength(1);
    }
  });
});

describe("WaveSpeed HappyWan reference-to-video pricing", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/alibaba-happywan-reference-to-video-2026-12-16.json",
      "utf8"
    )
  ) as {
    model: string;
    llmsPricing: string;
    page: { price_inputs: string[] };
    quotes: {
      case: string;
      inputs: Record<string, unknown>;
      inputDurationSeconds?: number;
      price: number;
    }[];
    unvalidated: {
      case: string;
      inputs: Record<string, unknown>;
      price: number;
    }[];
  };
  const base = {
    prompt: "Image 1 is a cat.",
    reference_images: ["https://example.com/cat.jpg"],
  };
  const videos = {
    prompt: "Video 1 shows the motion.",
    reference_videos: ["https://example.com/ref.mp4"],
  };

  it.each(evidence.quotes)(
    "matches the list quote for $case",
    ({ inputs, inputDurationSeconds, price }) => {
      const result = estimate(evidence.model, inputs, {
        inputDurationSeconds,
      });
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
    }
  );

  it("bills the reference videos' combined length, rounded up once", () => {
    expect(evidence.page.price_inputs).toEqual([
      "duration",
      "reference_videos",
      "resolution",
    ]);
    const combined = evidence.quotes.find(({ case: label }) =>
      label.includes("combined, then rounded")
    );
    // 8.04 s + 5.06 s = 13.1 s bills 14 s, not 9 s + 6 s.
    expect(combined?.inputDurationSeconds).toBe(13.1);
    expect(combined?.price).toBe(0.8);
    const capped = evidence.quotes.find(({ case: label }) =>
      label.includes("over 45")
    );
    // 48.24 s of reference video bills the 45 s cap.
    expect(capped?.price).toBeCloseTo((2 + 45) * 0.05, 9);
  });

  it("matches every list price in the llms.txt tables", () => {
    const lines = evidence.llmsPricing.split("\n");
    expect(lines).toContain("| Resolution | Per second | 5 s | 10 s | 45 s |");
    let cells = 0;
    for (const resolution of ["480p", "720p", "1080p"]) {
      const row = lines.find((line) => line.startsWith(`| ${resolution} | ~~`));
      const [perSecond, ...totals] = [
        ...(row ?? "").matchAll(/~~\$([\d.]+)~~/g),
      ].map((match) => Number(match[1]));
      // The shortest render is 2 s, so the rate is half of its price.
      expect(
        estimate(evidence.model, { ...base, resolution, duration: 2 }).usd / 2,
        `${resolution} per second`
      ).toBeCloseTo(perSecond ?? NaN, 9);
      cells += 1;
      [5, 10, 45].forEach((duration, i) => {
        expect(
          estimate(evidence.model, { ...base, resolution, duration }).usd,
          `${resolution} ${duration} s`
        ).toBeCloseTo(totals[i] ?? NaN, 9);
        cells += 1;
      });
      // | 480p | 5 s | 5 s | ~~$0.50~~ $0.475 |
      const example = lines.find((line) =>
        line.startsWith(`| ${resolution} | 5 s | 5 s |`)
      );
      const total = Number(/~~\$([\d.]+)~~/.exec(example ?? "")?.[1]);
      expect(
        estimate(
          evidence.model,
          { ...videos, resolution, duration: 5 },
          { inputDurationSeconds: 5 }
        ).usd,
        `${resolution} 5 s reference + 5 s output`
      ).toBeCloseTo(total, 9);
      cells += 1;
    }
    expect(cells).toBe(15);
  });

  it("prices an empty body at the catalog defaults, as the quote did", () => {
    const empty = evidence.unvalidated.find(
      ({ case: label }) => label === "empty body"
    );
    expect(empty?.price).toBe(0.5);
    expect(estimate(evidence.model, {}).usd).toBeCloseTo(0.5, 9);
  });

  it("fails closed on reference videos without their length", () => {
    const result = estimate(evidence.model, { ...videos, resolution: "480p" });
    expect(result.usd).toBe(0);
    expect(result.warnings.join(" ")).toContain(
      "costHints.inputDurationSeconds"
    );
    // Images and audio bill nothing, so they need no hint.
    expect(
      estimate(evidence.model, {
        ...base,
        reference_audios: ["https://example.com/a.mp3"],
        resolution: "480p",
        duration: 2,
      }).warnings
    ).toEqual([]);
  });

  it("fails closed on a duration that is not a number", () => {
    const result = estimate(evidence.model, { ...base, duration: "5" });
    expect(result.usd).toBe(0);
    expect(result.warnings).toHaveLength(1);
  });
});

describe("WaveSpeed HappyWan Prime reference-to-video pricing", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/alibaba-happywan-prime-reference-to-video-2026-12-16.json",
      "utf8"
    )
  ) as {
    model: string;
    llmsPricing: string;
    page: { formula_shape: string; price_inputs: string[] };
    quotes: {
      case: string;
      inputs: Record<string, unknown>;
      inputDurationSeconds?: number;
      price: number;
    }[];
    unvalidated: {
      case: string;
      inputs: Record<string, unknown>;
      price: number;
    }[];
  };
  const base = {
    prompt: "Image 1 is a cat.",
    reference_images: ["https://example.com/cat.jpg"],
  };
  const videos = {
    prompt: "Video 1 shows the motion.",
    reference_videos: ["https://example.com/ref.mp4"],
  };

  it.each(evidence.quotes)(
    "matches the list quote for $case",
    ({ inputs, inputDurationSeconds, price }) => {
      const result = estimate(evidence.model, inputs, {
        inputDurationSeconds,
      });
      expect(result.warnings).toEqual([]);
      // WaveSpeed quoted the 8.04 s clip (2 s out + 9 s x 0.6 in = 7.4 billed
      // seconds, 0.518 USD at 480p) as 0.517999; every other quote matches to
      // the micro-dollar.
      expect(result.usd).toBeCloseTo(price, 5);
    }
  );

  it("bills the reference videos' combined length at 60%, rounded up once", () => {
    expect(evidence.page.price_inputs).toEqual([
      "duration",
      "reference_videos",
      "resolution",
    ]);
    const combined = evidence.quotes.find(({ case: label }) =>
      label.includes("combined, then rounded")
    );
    // 8.04 s + 5.06 s = 13.1 s bills 14 s at 0.6x (8.4 billed s + 2 s out =
    // 10.4 billed s -> 0.728 USD at 480p), not 9 s + 6 s = 15 s (0.77 USD).
    expect(combined?.inputDurationSeconds).toBe(13.1);
    expect(combined?.price).toBe(0.728);
    const capped = evidence.quotes.find(({ case: label }) =>
      label.includes("over 45")
    );
    // 48.24 s of reference video bills the 45 s cap at 0.6x (2 + 27 = 29 s).
    expect(capped?.price).toBeCloseTo((2 + 0.6 * 45) * 0.07, 9);
  });

  it("matches every list price in the llms.txt tables", () => {
    const lines = evidence.llmsPricing.split("\n");
    expect(lines).toContain("| Resolution | Per second | 5 s | 10 s | 45 s |");
    let cells = 0;
    for (const resolution of ["480p", "720p", "1080p"]) {
      const row = lines.find((line) => line.startsWith(`| ${resolution} | ~~`));
      const [perSecond, ...totals] = [
        ...(row ?? "").matchAll(/~~\$([\d.]+)~~/g),
      ].map((match) => Number(match[1]));
      // The shortest render is 2 s, so the rate is half of its price.
      expect(
        estimate(evidence.model, { ...base, resolution, duration: 2 }).usd / 2,
        `${resolution} per second`
      ).toBeCloseTo(perSecond ?? NaN, 9);
      cells += 1;
      [5, 10, 45].forEach((duration, i) => {
        expect(
          estimate(evidence.model, { ...base, resolution, duration }).usd,
          `${resolution} ${duration} s`
        ).toBeCloseTo(totals[i] ?? NaN, 9);
        cells += 1;
      });
      // | 480p | 5 s | 5 s | ~~$0.56~~ $0.532 |
      const example = lines.find((line) =>
        line.startsWith(`| ${resolution} | 5 s | 5 s |`)
      );
      const total = Number(/~~\$([\d.]+)~~/.exec(example ?? "")?.[1]);
      expect(
        estimate(
          evidence.model,
          { ...videos, resolution, duration: 5 },
          { inputDurationSeconds: 5 }
        ).usd,
        `${resolution} 5 s reference + 5 s output`
      ).toBeCloseTo(total, 9);
      cells += 1;
    }
    expect(cells).toBe(15);
  });

  it("prices an empty body at the catalog defaults, as the quote did", () => {
    const empty = evidence.unvalidated.find(
      ({ case: label }) => label === "empty body"
    );
    expect(empty?.price).toBe(0.7);
    expect(estimate(evidence.model, {}).usd).toBeCloseTo(0.7, 9);
  });

  it("fails closed on reference videos without their length", () => {
    const result = estimate(evidence.model, { ...videos, resolution: "480p" });
    expect(result.usd).toBe(0);
    expect(result.warnings.join(" ")).toContain(
      "costHints.inputDurationSeconds"
    );
    // Images and audio bill nothing, so they need no hint.
    expect(
      estimate(evidence.model, {
        ...base,
        reference_audios: ["https://example.com/a.mp3"],
        resolution: "480p",
        duration: 2,
      }).warnings
    ).toEqual([]);
  });

  it("prices 4k SDR at 0.51 and 4k HDR at 0.59 output + 0.31 reference-video USD/s (2026-12-26 quotes and page)", () => {
    // Prompt and image only: 2 s at 4k = 1.02 SDR / 1.18 HDR list.
    const noVideo = estimate(evidence.model, {
      ...base,
      resolution: "4k",
      duration: 2,
    });
    expect(noVideo.warnings).toEqual([]);
    expect(noVideo.rateAsOf).toBe("2026-12-26");
    expect(noVideo.usd).toBeCloseTo(1.02, 9);
    for (const [duration, expected] of [
      [2, 1.02],
      [5, 2.55],
      [10, 5.1],
      [45, 22.95],
    ] as const) {
      expect(
        estimate(evidence.model, { ...base, resolution: "4k", duration }).usd,
        `4k default ${duration} s`
      ).toBeCloseTo(expected, 9);
      expect(
        estimate(evidence.model, {
          ...base,
          resolution: "4k",
          dynamic_range: "sdr",
          duration,
        }).usd,
        `4k sdr ${duration} s`
      ).toBeCloseTo(expected, 9);
    }
    for (const [duration, expected] of [
      [2, 1.18],
      [5, 2.95],
      [10, 5.9],
      [45, 26.55],
    ] as const) {
      const hdr = estimate(evidence.model, {
        ...base,
        resolution: "4k",
        dynamic_range: "hdr",
        duration,
      });
      expect(hdr.warnings, `4k hdr ${duration} s`).toEqual([]);
      expect(hdr.rateAsOf).toBe("2026-12-26");
      expect(hdr.usd, `4k hdr ${duration} s`).toBeCloseTo(expected, 9);
    }
    // With reference video: 2026-12-17/26 pages list 5 s ref + 5 s output at
    // 4K = 4.10 SDR (5 x 0.51 + 5 x 0.31) and 4.50 HDR (5 x 0.59 + 5 x 0.31),
    // and 3 s ref + 2 s out SDR = 1.95 (2 x 0.51 + 3 x 0.31).
    const fiveAndFive = estimate(
      evidence.model,
      { ...videos, resolution: "4k", duration: 5 },
      { inputDurationSeconds: 5 }
    );
    expect(fiveAndFive.warnings).toEqual([]);
    expect(fiveAndFive.usd).toBeCloseTo(4.1, 9);
    expect(fiveAndFive.usd).not.toBeCloseTo(8 * 0.51, 3);
    const fiveAndFiveHdr = estimate(
      evidence.model,
      { ...videos, resolution: "4k", dynamic_range: "hdr", duration: 5 },
      { inputDurationSeconds: 5 }
    );
    expect(fiveAndFiveHdr.warnings).toEqual([]);
    expect(fiveAndFiveHdr.usd).toBeCloseTo(4.5, 9);
    // 2026-12-26 free quotes with one 9 s reference clip: 3.81 SDR / 3.97 HDR
    // for 2 s, 5.34 SDR / 5.74 HDR for 5 s (+0.08 per output second only).
    for (const [duration, dynamic_range, expected] of [
      [2, "sdr", 3.81],
      [2, "hdr", 3.97],
      [5, "sdr", 5.34],
      [5, "hdr", 5.74],
    ] as const) {
      const quoted = estimate(
        evidence.model,
        { ...videos, resolution: "4k", dynamic_range, duration },
        { inputDurationSeconds: 9 }
      );
      expect(quoted.warnings, `${duration} s ${dynamic_range}`).toEqual([]);
      expect(quoted.usd, `${duration} s ${dynamic_range}`).toBeCloseTo(
        expected,
        9
      );
    }
    expect(
      estimate(
        evidence.model,
        { ...videos, resolution: "4k", duration: 2 },
        { inputDurationSeconds: 3 }
      ).usd
    ).toBeCloseTo(1.95, 9);
    // Reference-video 45 s cap still applies with 4k HDR (2 x 0.59 + 45 x 0.31).
    expect(
      estimate(
        evidence.model,
        { ...videos, resolution: "4k", dynamic_range: "hdr", duration: 2 },
        { inputDurationSeconds: 48.24 }
      ).usd
    ).toBeCloseTo(2 * 0.59 + 45 * 0.31, 9);
    // Missing reference-video length still fails closed at 4k SDR and HDR.
    for (const dynamic_range of [undefined, "hdr"]) {
      const missing = estimate(evidence.model, {
        ...videos,
        resolution: "4k",
        ...(dynamic_range ? { dynamic_range } : {}),
      });
      expect(missing.usd).toBe(0);
      expect(missing.warnings.join(" ")).toContain(
        "costHints.inputDurationSeconds"
      );
    }
    // Plain HappyWan stays unchanged on 480p-1080p and fails closed on 4k.
    const plain = estimate("alibaba/happywan/reference-to-video", {
      ...base,
      resolution: "4k",
      duration: 2,
    });
    expect(plain.usd).toBe(0);
    expect(plain.warnings).not.toEqual([]);
  });

  it("fails closed on hdr below 4k or invalid duration, resolution or dynamic_range", () => {
    for (const params of [
      { ...base, duration: "5" },
      { ...base, resolution: "4K", duration: 2 },
      { ...base, resolution: "2k", duration: 2 },
      { ...base, resolution: 720, duration: 2 },
      { ...base, resolution: "", duration: 2 },
      { ...base, dynamic_range: "hdr", duration: 2 },
      { ...base, resolution: "480p", dynamic_range: "hdr", duration: 2 },
      { ...base, resolution: "720p", dynamic_range: "hdr", duration: 2 },
      { ...base, resolution: "1080p", dynamic_range: "hdr", duration: 2 },
      { ...base, resolution: "4k", dynamic_range: "bogus", duration: 2 },
      { ...base, resolution: "4k", dynamic_range: "HDR", duration: 2 },
      { ...base, resolution: "4k", dynamic_range: "", duration: 2 },
      { ...base, resolution: "4k", dynamic_range: true, duration: 2 },
      { ...base, resolution: "720p", dynamic_range: "bogus", duration: 2 },
    ]) {
      const result = estimate(evidence.model, params);
      expect(result.usd, JSON.stringify(params)).toBe(0);
      expect(result.warnings, JSON.stringify(params)).toHaveLength(1);
    }
    // hdr below 4k with a reference video also fails closed.
    const refBelow4k = estimate(
      evidence.model,
      { ...videos, resolution: "1080p", dynamic_range: "hdr", duration: 2 },
      { inputDurationSeconds: 5 }
    );
    expect(refBelow4k.usd).toBe(0);
    expect(refBelow4k.warnings).toHaveLength(1);
  });
});

describe("WaveSpeed HappyWan video extend pricing", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/alibaba-happywan-video-extend-2026-12-16.json",
      "utf8"
    )
  ) as {
    model: string;
    llmsPricing: string;
    quotes: {
      case: string;
      inputs: Record<string, unknown>;
      inputDurationSeconds: number;
      price: number;
    }[];
  };
  const base = {
    prompt: "Continue the scene: the cat slowly blinks.",
    video: "https://example.com/cat.mp4",
  };
  const at480 = (seconds: number, extra: Record<string, unknown> = {}) =>
    estimate(
      evidence.model,
      { ...base, resolution: "480p", ...extra },
      { inputDurationSeconds: seconds }
    ).usd;

  it.each(evidence.quotes)(
    "matches the list quote for $case",
    ({ inputs, inputDurationSeconds, price }) => {
      const result = estimate(evidence.model, inputs, {
        inputDurationSeconds,
      });
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
    }
  );

  it("matches every list price in the llms.txt table", () => {
    // | Resolution | Forward / backward: +5 s | ... | Both: +10 s total |
    expect(evidence.llmsPricing).toContain(
      "an input measured at exactly **5 seconds**"
    );
    const lines = evidence.llmsPricing.split("\n");
    const header = lines.find((line) => line.startsWith("| Resolution"));
    const columns = [
      ...(header ?? "").matchAll(/(Forward \/ backward|Both): \+(\d+) s/g),
    ].map((match) => ({
      direction: match[1] === "Both" ? "both" : "forward",
      duration: Number(match[2]),
    }));
    expect(columns).toEqual([
      { direction: "forward", duration: 5 },
      { direction: "forward", duration: 10 },
      { direction: "both", duration: 5 },
      { direction: "both", duration: 10 },
    ]);
    let cells = 0;
    for (const resolution of ["480p", "720p", "1080p"]) {
      const row = lines.find((line) => line.startsWith(`| ${resolution} |`));
      const list = [...(row ?? "").matchAll(/~~\$([\d.]+)~~/g)].map((match) =>
        Number(match[1])
      );
      expect(list, resolution).toHaveLength(columns.length);
      columns.forEach((column, i) => {
        expect(
          estimate(
            evidence.model,
            { ...base, resolution, ...column },
            { inputDurationSeconds: 5 }
          ).usd,
          `${resolution} ${column.direction} +${column.duration} s`
        ).toBeCloseTo(list[i] ?? NaN, 9);
        cells += 1;
      });
    }
    expect(cells).toBe(12);
  });

  it("rounds the source up, holds it to 2-45 s and counts it twice for both", () => {
    // llms.txt: a 5.01 s input with 5 new seconds bills 11 s, or 17 s with
    // both.
    expect(at480(5.01)).toBeCloseTo(11 * 0.05, 9);
    expect(at480(5.01, { direction: "both" })).toBeCloseTo(17 * 0.05, 9);
    expect(at480(5.01, { direction: "backward" })).toBeCloseTo(11 * 0.05, 9);
    expect(at480(1, { duration: 2 })).toBeCloseTo(4 * 0.05, 9);
    expect(at480(60)).toBeCloseTo(50 * 0.05, 9);
    expect(at480(60, { direction: "both" })).toBeCloseTo(95 * 0.05, 9);
  });

  it("fails closed without the source's length or on an unknown resolution", () => {
    const missing = estimate(evidence.model, base);
    expect(missing.usd).toBe(0);
    expect(missing.warnings).toHaveLength(1);
    const offEnum = estimate(
      evidence.model,
      { ...base, resolution: "4k" },
      { inputDurationSeconds: 3 }
    );
    expect(offEnum.usd).toBe(0);
    expect(offEnum.warnings).not.toEqual([]);
  });
});

describe("WaveSpeed HappyWan Prime video extend pricing", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/alibaba-happywan-prime-video-extend-2026-12-16.json",
      "utf8"
    )
  ) as {
    model: string;
    llmsPricing: string;
    quotes: {
      case: string;
      inputs: Record<string, unknown>;
      inputDurationSeconds: number;
      price: number;
    }[];
  };
  const base = {
    prompt: "Continue the scene: the cat slowly blinks.",
    video: "https://example.com/cat.mp4",
  };
  const at480 = (seconds: number, extra: Record<string, unknown> = {}) =>
    estimate(
      evidence.model,
      { ...base, resolution: "480p", ...extra },
      { inputDurationSeconds: seconds }
    ).usd;

  it.each(evidence.quotes)(
    "matches the list quote for $case",
    ({ inputs, inputDurationSeconds, price }) => {
      const result = estimate(evidence.model, inputs, {
        inputDurationSeconds,
      });
      expect(result.warnings).toEqual([]);
      // WaveSpeed quoted the 8.04 s clip (7.4 billed seconds, 0.518 USD) as
      // 0.517999; every other quote matches to the micro-dollar.
      expect(result.usd).toBeCloseTo(price, 5);
    }
  );

  it("matches every list price in the llms.txt table", () => {
    // | Resolution | Forward / backward: +5 s | ... | Both: +10 s total |
    expect(evidence.llmsPricing).toContain(
      "an input measured at exactly **5 seconds**"
    );
    const lines = evidence.llmsPricing.split("\n");
    const header = lines.find((line) => line.startsWith("| Resolution"));
    const columns = [
      ...(header ?? "").matchAll(/(Forward \/ backward|Both): \+(\d+) s/g),
    ].map((match) => ({
      direction: match[1] === "Both" ? "both" : "forward",
      duration: Number(match[2]),
    }));
    expect(columns).toEqual([
      { direction: "forward", duration: 5 },
      { direction: "forward", duration: 10 },
      { direction: "both", duration: 5 },
      { direction: "both", duration: 10 },
    ]);
    let cells = 0;
    for (const resolution of ["480p", "720p", "1080p"]) {
      const row = lines.find((line) => line.startsWith(`| ${resolution} |`));
      const list = [...(row ?? "").matchAll(/~~\$([\d.]+)~~/g)].map((match) =>
        Number(match[1])
      );
      expect(list, resolution).toHaveLength(columns.length);
      columns.forEach((column, i) => {
        expect(
          estimate(
            evidence.model,
            { ...base, resolution, ...column },
            { inputDurationSeconds: 5 }
          ).usd,
          `${resolution} ${column.direction} +${column.duration} s`
        ).toBeCloseTo(list[i] ?? NaN, 9);
        cells += 1;
      });
    }
    expect(cells).toBe(12);
  });

  it("rounds the source up, holds it to 2-45 s, and bills 0.6x or 1.6x for both", () => {
    // llms.txt: a 5.01 s input with 5 new seconds bills 8.6 s (5 + 6 * 0.6),
    // or 14.6 s with both (5 + 6 * 1.6).
    expect(at480(5.01)).toBeCloseTo(8.6 * 0.07, 9);
    expect(at480(5.01, { direction: "both" })).toBeCloseTo(14.6 * 0.07, 9);
    expect(at480(5.01, { direction: "backward" })).toBeCloseTo(8.6 * 0.07, 9);
    expect(at480(1, { duration: 2 })).toBeCloseTo((2 * 0.6 + 2) * 0.07, 9);
    expect(at480(60)).toBeCloseTo((45 * 0.6 + 5) * 0.07, 9);
    expect(at480(60, { direction: "both" })).toBeCloseTo(
      (45 * 1.6 + 5) * 0.07,
      9
    );
  });

  it("prices 4k at 0.51 output + 0.31 input USD/s (not the 0.6x/1.6x shortcut)", () => {
    // 2026-12-17 free quote: 3 s cat clip + 2 s at 4k = 1.95 list (1.8525 at
    // 95%), equal to 2 x 0.51 + 3 x 0.31 (whereas (0.6 x 3 + 2) x 0.51 =
    // 1.938). With direction "both", output includes the 3 s source: 5 x 0.51
    // + 3 x 0.31 = 3.48.
    const catForward = estimate(
      evidence.model,
      { ...base, resolution: "4k", duration: 2 },
      { inputDurationSeconds: 3 }
    );
    expect(catForward.warnings).toEqual([]);
    expect(catForward.rateAsOf).toBe("2026-12-17");
    expect(catForward.usd).toBeCloseTo(1.95, 9);
    expect(catForward.usd).not.toBeCloseTo((0.6 * 3 + 2) * 0.51, 3);
    expect(
      estimate(
        evidence.model,
        { ...base, resolution: "4k", direction: "both", duration: 2 },
        { inputDurationSeconds: 3 }
      ).usd
    ).toBeCloseTo(3.48, 9);
    // 2026-12-17 page table for a 5 s source at 4K: 4.10, 6.65, 6.65, 9.20.
    for (const [direction, duration, expected] of [
      ["forward", 5, 4.1],
      ["backward", 10, 6.65],
      ["both", 5, 6.65],
      ["both", 10, 9.2],
    ] as const) {
      expect(
        estimate(
          evidence.model,
          { ...base, resolution: "4k", direction, duration },
          { inputDurationSeconds: 5 }
        ).usd,
        `4k ${direction} +${duration} s`
      ).toBeCloseTo(expected, 9);
    }
  });

  it("fails closed without the source's length or on an unknown resolution", () => {
    const missing = estimate(evidence.model, base);
    expect(missing.usd).toBe(0);
    expect(missing.warnings).toHaveLength(1);
    for (const resolution of ["4K", "2k", 720]) {
      const offEnum = estimate(
        evidence.model,
        { ...base, resolution },
        { inputDurationSeconds: 3 }
      );
      expect(offEnum.usd, String(resolution)).toBe(0);
      expect(offEnum.warnings, String(resolution)).not.toEqual([]);
    }
  });
});

describe("WaveSpeed HappyWan motion control pricing", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/alibaba-happywan-motion-control-2026-12-16.json",
      "utf8"
    )
  ) as {
    model: string;
    llmsPricing: string;
    quotes: {
      case: string;
      inputs: Record<string, unknown>;
      inputDurationSeconds: number;
      price: number;
    }[];
  };
  const base = {
    video: "https://example.com/motion.mp4",
    prompt: "A knight in silver armor.",
  };
  const at480 = (seconds: number, extra: Record<string, unknown> = {}) =>
    estimate(
      evidence.model,
      { ...base, resolution: "480p", ...extra },
      { inputDurationSeconds: seconds }
    ).usd;

  it.each(evidence.quotes)(
    "matches the list quote for $case",
    ({ inputs, inputDurationSeconds, price }) => {
      const result = estimate(evidence.model, inputs, {
        inputDurationSeconds,
      });
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
    }
  );

  it("matches every list price in the llms.txt table", () => {
    const lines = evidence.llmsPricing.split("\n");
    const header = lines.find((line) => line.startsWith("| Resolution"));
    const durations = [...(header ?? "").matchAll(/(\d+) seconds/g)].map(
      (match) => Number(match[1])
    );
    expect(durations).toEqual([5, 10, 45]);
    const perSecondRates: Record<string, number> = {
      "480p": 0.1,
      "720p": 0.2,
      "1080p": 0.4,
    };
    let cells = 0;
    for (const resolution of ["480p", "720p", "1080p"]) {
      const row = lines.find((line) => line.startsWith(`| ${resolution} |`));
      const list = [...(row ?? "").matchAll(/~~\$([\d.]+)~~/g)].map((match) =>
        Number(match[1])
      );
      expect(list, resolution).toHaveLength(1 + durations.length);
      expect(list[0]).toBeCloseTo(perSecondRates[resolution] ?? NaN, 9);
      cells += 1;
      durations.forEach((seconds, i) => {
        expect(
          estimate(
            evidence.model,
            { ...base, resolution },
            { inputDurationSeconds: seconds }
          ).usd,
          `${resolution} ${seconds} s`
        ).toBeCloseTo(list[i + 1] ?? NaN, 9);
        cells += 1;
      });
    }
    expect(cells).toBe(12);
  });

  it("rounds the reference video up and holds it to 2-45 s", () => {
    // llms.txt: 5 s bills 5 s, 8.04 s bills 9 s, min 2 s, max 45 s.
    expect(at480(1)).toBeCloseTo(2 * 0.1, 9);
    expect(at480(5)).toBeCloseTo(5 * 0.1, 9);
    expect(at480(8.04)).toBeCloseTo(9 * 0.1, 9);
    expect(at480(60)).toBeCloseTo(45 * 0.1, 9);
  });

  it("fails closed without the reference video length or on an unknown resolution", () => {
    const missing = estimate(evidence.model, base);
    expect(missing.usd).toBe(0);
    expect(missing.warnings).toHaveLength(1);
    const offEnum = estimate(
      evidence.model,
      { ...base, resolution: "4k" },
      { inputDurationSeconds: 3 }
    );
    expect(offEnum.usd).toBe(0);
    expect(offEnum.warnings).not.toEqual([]);
  });
});

describe("WaveSpeed HappyWan Prime motion control pricing", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/alibaba-happywan-prime-motion-control-2026-12-16.json",
      "utf8"
    )
  ) as {
    model: string;
    llmsPricing: string;
    quotes: {
      case: string;
      inputs: Record<string, unknown>;
      inputDurationSeconds: number;
      price: number;
    }[];
  };
  const base = {
    video: "https://example.com/motion.mp4",
    prompt: "A knight in silver armor.",
  };
  const at480 = (seconds: number, extra: Record<string, unknown> = {}) =>
    estimate(
      evidence.model,
      { ...base, resolution: "480p", ...extra },
      { inputDurationSeconds: seconds }
    ).usd;

  it.each(evidence.quotes)(
    "matches the list quote for $case",
    ({ inputs, inputDurationSeconds, price }) => {
      const result = estimate(evidence.model, inputs, {
        inputDurationSeconds,
      });
      expect(result.warnings).toEqual([]);
      // The 8.04 s clip quotes 1.007999 and 2.015999 for 1.008 and 2.016.
      expect(result.usd).toBeCloseTo(price, 5);
    }
  );

  it("matches every list price in the llms.txt table", () => {
    const lines = evidence.llmsPricing.split("\n");
    const header = lines.find((line) => line.startsWith("| Resolution"));
    const durations = [...(header ?? "").matchAll(/(\d+) seconds/g)].map(
      (match) => Number(match[1])
    );
    expect(durations).toEqual([5, 10, 45]);
    const perSecondRates: Record<string, number> = {
      "480p": 0.112,
      "720p": 0.224,
      "1080p": 0.448,
    };
    let cells = 0;
    for (const resolution of ["480p", "720p", "1080p"]) {
      const row = lines.find((line) => line.startsWith(`| ${resolution} |`));
      const list = [...(row ?? "").matchAll(/~~\$([\d.]+)~~/g)].map((match) =>
        Number(match[1])
      );
      expect(list, resolution).toHaveLength(1 + durations.length);
      expect(list[0]).toBeCloseTo(perSecondRates[resolution] ?? NaN, 9);
      cells += 1;
      durations.forEach((seconds, i) => {
        expect(
          estimate(
            evidence.model,
            { ...base, resolution },
            { inputDurationSeconds: seconds }
          ).usd,
          `${resolution} ${seconds} s`
        ).toBeCloseTo(list[i + 1] ?? NaN, 9);
        cells += 1;
      });
    }
    expect(cells).toBe(12);
  });

  it("bills 1.6 times the Prime image-to-video rate per reference second", () => {
    for (const [resolution, rate] of [
      ["480p", 0.07],
      ["720p", 0.14],
      ["1080p", 0.28],
    ] as const) {
      expect(
        estimate(
          evidence.model,
          { ...base, resolution },
          { inputDurationSeconds: 3 }
        ).usd
      ).toBeCloseTo(1.6 * 3 * rate, 9);
    }
  });

  it("rounds the reference video up and holds it to 2-45 s", () => {
    // llms.txt: 5 s bills 5 s, 8.04 s bills 9 s, min 2 s, max 45 s.
    expect(at480(1)).toBeCloseTo(2 * 0.112, 9);
    expect(at480(5)).toBeCloseTo(5 * 0.112, 9);
    expect(at480(8.04)).toBeCloseTo(9 * 0.112, 9);
    expect(at480(60)).toBeCloseTo(45 * 0.112, 9);
  });

  it("prices 4k at 0.82 USD/s (0.51 output + 0.31 input, not 1.6x 0.51)", () => {
    // 2026-12-17 free quote: 3 s cat clip at 4k = 2.46 list (2.337 at 95%),
    // equal to 3 x (0.51 + 0.31) (whereas 1.6 x 3 x 0.51 = 2.448).
    const cat = estimate(
      evidence.model,
      { ...base, resolution: "4k" },
      { inputDurationSeconds: 3 }
    );
    expect(cat.warnings).toEqual([]);
    expect(cat.rateAsOf).toBe("2026-12-17");
    expect(cat.usd).toBeCloseTo(2.46, 9);
    expect(cat.usd).not.toBeCloseTo(1.6 * 3 * 0.51, 3);
    // 2026-12-17 page table: 0.82/s, 5/10/45 s = 4.10/8.20/36.90 list.
    for (const [seconds, expected] of [
      [5, 4.1],
      [10, 8.2],
      [45, 36.9],
    ] as const) {
      expect(
        estimate(
          evidence.model,
          { ...base, resolution: "4k" },
          { inputDurationSeconds: seconds }
        ).usd,
        `4k ${seconds} s`
      ).toBeCloseTo(expected, 9);
    }
  });

  it("fails closed without the reference video length or on an unknown resolution", () => {
    const missing = estimate(evidence.model, base);
    expect(missing.usd).toBe(0);
    expect(missing.warnings).toHaveLength(1);
    for (const resolution of ["4K", "2k", 720]) {
      const offEnum = estimate(
        evidence.model,
        { ...base, resolution },
        { inputDurationSeconds: 3 }
      );
      expect(offEnum.usd, String(resolution)).toBe(0);
      expect(offEnum.warnings, String(resolution)).not.toEqual([]);
    }
  });
});

describe("WaveSpeed HappyWan talking avatar pricing", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/alibaba-happywan-talking-avatar-2026-12-16.json",
      "utf8"
    )
  ) as {
    model: string;
    llmsPricing: string;
    quotes: {
      case: string;
      inputs: Record<string, unknown>;
      durationSeconds: number;
      price: number;
    }[];
  };
  const base = {
    image: "https://example.com/portrait.jpg",
    audio: "https://example.com/speech.mp3",
  };
  const at480 = (seconds: number, extra: Record<string, unknown> = {}) =>
    estimate(
      evidence.model,
      { ...base, resolution: "480p", ...extra },
      { durationSeconds: seconds }
    ).usd;

  it.each(evidence.quotes)(
    "matches the list quote for $case",
    ({ inputs, durationSeconds, price }) => {
      const result = estimate(evidence.model, inputs, { durationSeconds });
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
    }
  );

  it("matches every list price in the llms.txt table", () => {
    const lines = evidence.llmsPricing.split("\n");
    const header = lines.find((line) => line.startsWith("| Resolution"));
    const durations = [...(header ?? "").matchAll(/(\d+) seconds/g)].map(
      (match) => Number(match[1])
    );
    expect(durations).toEqual([2, 10, 30, 45]);
    let cells = 0;
    for (const resolution of ["480p", "720p", "1080p"]) {
      const row = lines.find((line) => line.startsWith(`| ${resolution} |`));
      const list = [...(row ?? "").matchAll(/~~\$([\d.]+)~~/g)].map((match) =>
        Number(match[1])
      );
      expect(list, resolution).toHaveLength(durations.length);
      durations.forEach((seconds, i) => {
        expect(
          estimate(
            evidence.model,
            { ...base, resolution },
            { durationSeconds: seconds }
          ).usd,
          `${resolution} ${seconds} s`
        ).toBeCloseTo(list[i] ?? NaN, 9);
        cells += 1;
      });
    }
    expect(cells).toBe(12);
  });

  it("rounds the audio up and holds it to 2-45 s", () => {
    // llms.txt: just over 4 s bills 5 s, 60 s bills the first 45 s.
    expect(at480(0.5)).toBeCloseTo(2 * 0.05, 9);
    expect(at480(2)).toBeCloseTo(2 * 0.05, 9);
    expect(at480(4.01)).toBeCloseTo(5 * 0.05, 9);
    expect(at480(45)).toBeCloseTo(45 * 0.05, 9);
    expect(at480(60)).toBeCloseTo(45 * 0.05, 9);
    expect(at480(6, { prompt: "He nods." })).toBeCloseTo(6 * 0.05, 9);
  });

  it("prices the default resolution at 720p", () => {
    expect(
      estimate(evidence.model, base, { durationSeconds: 5.95 }).usd
    ).toBeCloseTo(6 * 0.1, 9);
  });

  it("fails closed without the audio length or on an unknown resolution", () => {
    const missing = estimate(evidence.model, base);
    expect(missing.usd).toBe(0);
    expect(missing.warnings).toEqual([
      "wavespeed 'alibaba/happywan/talking-avatar': the input audio bills by its length; pass costHints.durationSeconds",
    ]);
    const offEnum = estimate(
      evidence.model,
      { ...base, resolution: "4k" },
      { durationSeconds: 6 }
    );
    expect(offEnum.usd).toBe(0);
    expect(offEnum.warnings).not.toEqual([]);
  });
});

describe("WaveSpeed HappyWan Prime talking avatar pricing", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/alibaba-happywan-prime-talking-avatar-2026-12-16.json",
      "utf8"
    )
  ) as {
    model: string;
    llmsPricing: string;
    quotes: {
      case: string;
      inputs: Record<string, unknown>;
      durationSeconds: number;
      price: number;
    }[];
  };
  const base = {
    image: "https://example.com/portrait.jpg",
    audio: "https://example.com/speech.mp3",
  };
  const at480 = (seconds: number, extra: Record<string, unknown> = {}) =>
    estimate(
      evidence.model,
      { ...base, resolution: "480p", ...extra },
      { durationSeconds: seconds }
    ).usd;

  it.each(evidence.quotes)(
    "matches the list quote for $case",
    ({ inputs, durationSeconds, price }) => {
      const result = estimate(evidence.model, inputs, { durationSeconds });
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
    }
  );

  it("matches every list price in the llms.txt table", () => {
    const lines = evidence.llmsPricing.split("\n");
    const header = lines.find((line) => line.startsWith("| Resolution"));
    const durations = [...(header ?? "").matchAll(/(\d+) seconds/g)].map(
      (match) => Number(match[1])
    );
    expect(durations).toEqual([2, 10, 30, 45]);
    let cells = 0;
    for (const resolution of ["480p", "720p", "1080p"]) {
      const row = lines.find((line) => line.startsWith(`| ${resolution} |`));
      const list = [...(row ?? "").matchAll(/~~\$([\d.]+)~~/g)].map((match) =>
        Number(match[1])
      );
      expect(list, resolution).toHaveLength(durations.length);
      durations.forEach((seconds, i) => {
        expect(
          estimate(
            evidence.model,
            { ...base, resolution },
            { durationSeconds: seconds }
          ).usd,
          `${resolution} ${seconds} s`
        ).toBeCloseTo(list[i] ?? NaN, 9);
        cells += 1;
      });
    }
    expect(cells).toBe(12);
  });

  it("rounds the audio up and holds it to 2-45 s", () => {
    // llms.txt: just over 4 s bills 5 s, 60 s bills the first 45 s.
    expect(at480(0.5)).toBeCloseTo(2 * 0.07, 9);
    expect(at480(2)).toBeCloseTo(2 * 0.07, 9);
    expect(at480(4.01)).toBeCloseTo(5 * 0.07, 9);
    expect(at480(45)).toBeCloseTo(45 * 0.07, 9);
    expect(at480(60)).toBeCloseTo(45 * 0.07, 9);
    expect(at480(6, { prompt: "He nods." })).toBeCloseTo(6 * 0.07, 9);
  });

  it("prices the default resolution at 720p", () => {
    expect(
      estimate(evidence.model, base, { durationSeconds: 5.95 }).usd
    ).toBeCloseTo(6 * 0.14, 9);
  });

  it("prices 4k at 0.51 USD/s list (2026-12-17 free quote and model page)", () => {
    // 2026-12-17 free quote: 5.95 s dialog clip (6 s) at 4k = 3.06 list
    // (2.907 at 95%).
    const dialog = estimate(
      evidence.model,
      { ...base, resolution: "4k" },
      { durationSeconds: 5.95 }
    );
    expect(dialog.warnings).toEqual([]);
    expect(dialog.rateAsOf).toBe("2026-12-17");
    expect(dialog.usd).toBeCloseTo(3.06, 9);
    // 2026-12-17 page table: 2/10/30/45 s at 4K = 1.02/5.10/15.30/22.95 list.
    for (const [seconds, expected] of [
      [2, 1.02],
      [10, 5.1],
      [30, 15.3],
      [45, 22.95],
    ] as const) {
      expect(
        estimate(
          evidence.model,
          { ...base, resolution: "4k" },
          { durationSeconds: seconds }
        ).usd,
        `4k ${seconds} s`
      ).toBeCloseTo(expected, 9);
    }
  });

  it("fails closed without the audio length or on an unknown resolution", () => {
    const missing = estimate(evidence.model, base);
    expect(missing.usd).toBe(0);
    expect(missing.warnings).toEqual([
      "wavespeed 'alibaba/happywan-prime/talking-avatar': the input audio bills by its length; pass costHints.durationSeconds",
    ]);
    for (const resolution of ["4K", "2k", 720]) {
      const offEnum = estimate(
        evidence.model,
        { ...base, resolution },
        { durationSeconds: 6 }
      );
      expect(offEnum.usd, String(resolution)).toBe(0);
      expect(offEnum.warnings, String(resolution)).not.toEqual([]);
    }
  });
});

describe("WaveSpeed PixVerse V7 text-to-video pricing", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/pixverse-pixverse-v7-text-to-video-2026-12-16.json",
      "utf8"
    )
  ) as {
    model: string;
    llmsPricing: string;
    page: { price_inputs: string[]; discount_rate: number };
    quotes: { case: string; inputs: Record<string, unknown>; price: number }[];
    unvalidated: {
      case: string;
      inputs: Record<string, unknown>;
      price: number;
    }[];
  };

  it.each(evidence.quotes)(
    "matches the list quote for $case",
    ({ inputs, price }) => {
      const result = estimate(evidence.model, inputs);
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
    }
  );

  it("bills only duration and resolution, with no promotion", () => {
    expect(evidence.page.price_inputs).toEqual(["duration", "resolution"]);
    expect(evidence.page.discount_rate).toBe(100);
  });

  it("matches every list price in the llms.txt tables", () => {
    const lines = evidence.llmsPricing.split("\n");
    expect(lines).toContain("| Resolution | Price per second |");
    expect(lines).toContain("| Resolution | 5 s | 15 s | 30 s | 60 s |");
    let cells = 0;
    for (const resolution of ["480p", "720p", "1080p", "2k"]) {
      const [rateRow, totalsRow] = lines.filter((line) =>
        line.startsWith(`| ${resolution} |`)
      );
      const perSecond = Number(/\$([\d.]+)\/s/.exec(rateRow ?? "")?.[1]);
      // The shortest render is 3 s, so the rate is a third of its price.
      expect(
        estimate(evidence.model, { resolution, duration: 3 }).usd / 3,
        `${resolution} per second`
      ).toBeCloseTo(perSecond, 9);
      cells += 1;
      const totals = [...(totalsRow ?? "").matchAll(/\$([\d.]+)/g)].map(
        (match) => Number(match[1])
      );
      expect(totals).toHaveLength(4);
      [5, 15, 30, 60].forEach((duration, i) => {
        expect(
          estimate(evidence.model, { resolution, duration }).usd,
          `${resolution} ${duration} s`
        ).toBeCloseTo(totals[i] ?? NaN, 9);
        cells += 1;
      });
    }
    expect(cells).toBe(20);
  });

  it("prices an empty body at the catalog defaults, as the quote did", () => {
    const empty = evidence.unvalidated.find(
      ({ case: label }) => label === "empty body"
    );
    expect(empty?.price).toBe(0.4);
    expect(estimate(evidence.model, {}).usd).toBeCloseTo(0.4, 9);
  });

  it("fails closed on a duration that is not a number", () => {
    const result = estimate(evidence.model, { duration: "5" });
    expect(result.usd).toBe(0);
    expect(result.warnings).toHaveLength(1);
  });
});

describe("WaveSpeed PixVerse V7 image-to-video pricing", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/pixverse-pixverse-v7-image-to-video-2026-12-16.json",
      "utf8"
    )
  ) as {
    model: string;
    llmsPricing: string;
    page: { price_inputs: string[]; discount_rate: number };
    quotes: { case: string; inputs: Record<string, unknown>; price: number }[];
    unvalidated: {
      case: string;
      inputs: Record<string, unknown>;
      price: number;
    }[];
  };

  it.each(evidence.quotes)(
    "matches the list quote for $case",
    ({ inputs, price }) => {
      const result = estimate(evidence.model, inputs);
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
    }
  );

  it("bills only duration and resolution, with no promotion", () => {
    expect(evidence.page.price_inputs).toEqual(["duration", "resolution"]);
    expect(evidence.page.discount_rate).toBe(100);
  });

  it("matches every list price in the llms.txt tables", () => {
    const lines = evidence.llmsPricing.split("\n");
    expect(lines).toContain("| Resolution | Price per second |");
    expect(lines).toContain("| Resolution | 5 s | 15 s | 30 s | 60 s |");
    let cells = 0;
    for (const resolution of ["480p", "720p", "1080p", "2k"]) {
      const [rateRow, totalsRow] = lines.filter((line) =>
        line.startsWith(`| ${resolution} |`)
      );
      const perSecond = Number(/\$([\d.]+)\/s/.exec(rateRow ?? "")?.[1]);
      // The shortest render is 3 s, so the rate is a third of its price.
      expect(
        estimate(evidence.model, { resolution, duration: 3 }).usd / 3,
        `${resolution} per second`
      ).toBeCloseTo(perSecond, 9);
      cells += 1;
      const totals = [...(totalsRow ?? "").matchAll(/\$([\d.]+)/g)].map(
        (match) => Number(match[1])
      );
      expect(totals).toHaveLength(4);
      [5, 15, 30, 60].forEach((duration, i) => {
        expect(
          estimate(evidence.model, { resolution, duration }).usd,
          `${resolution} ${duration} s`
        ).toBeCloseTo(totals[i] ?? NaN, 9);
        cells += 1;
      });
    }
    expect(cells).toBe(20);
  });

  it("prices an empty body at the catalog defaults, as the quote did", () => {
    const empty = evidence.unvalidated.find(
      ({ case: label }) => label === "empty body"
    );
    expect(empty?.price).toBe(0.4);
    expect(estimate(evidence.model, {}).usd).toBeCloseTo(0.4, 9);
  });

  it("fails closed on a duration that is not a number", () => {
    const result = estimate(evidence.model, { duration: "5" });
    expect(result.usd).toBe(0);
    expect(result.warnings).toHaveLength(1);
  });
});

describe("WaveSpeed PixVerse V7 reference-to-video pricing", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/pixverse-pixverse-v7-reference-to-video-2026-12-16.json",
      "utf8"
    )
  ) as {
    model: string;
    llmsPricing: string;
    page: { price_inputs: string[]; discount_rate: number };
    quotes: {
      case: string;
      inputs: Record<string, unknown>;
      inputDurationSeconds?: number;
      price: number;
    }[];
    unvalidated: {
      case: string;
      inputs: Record<string, unknown>;
      price: number;
    }[];
  };
  const images = {
    prompt: "@cat slowly blinks.",
    images: [{ image: "https://example.com/cat.jpg", ref_name: "cat" }],
  };
  const videos = {
    prompt: "@video1 motion.",
    videos: ["https://example.com/ref.mp4"],
  };

  it.each(evidence.quotes)(
    "matches the list quote for $case",
    ({ inputs, inputDurationSeconds, price }) => {
      const result = estimate(evidence.model, inputs, {
        inputDurationSeconds,
      });
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
    }
  );

  it("bills the reference videos' combined length, rounded up once, to 30 s", () => {
    expect(evidence.page.price_inputs).toEqual([
      "duration",
      "resolution",
      "videos",
    ]);
    expect(evidence.page.discount_rate).toBe(100);
    const quote = (label: string) =>
      evidence.quotes.find(({ case: name }) => name.includes(label));
    // 8.04 s + 5.06 s = 13.1 s bills 14 s, not 9 s + 6 s.
    const combined = quote("combined, then rounded");
    expect(combined?.inputDurationSeconds).toBe(13.1);
    expect(combined?.price).toBeCloseTo((3 + 14) * 0.04, 9);
    // 32.16 s and 40.2 s of reference video bill the 30 s cap.
    expect(quote("jump x4")?.price).toBeCloseTo((3 + 30) * 0.04, 9);
    expect(quote("jump x5")?.price).toBeCloseTo((60 + 30) * 0.04, 9);
  });

  it("matches every list price in the llms.txt tables", () => {
    const lines = evidence.llmsPricing.split("\n");
    expect(lines).toContain("| Resolution | Price per second |");
    expect(lines).toContain("| Resolution | 5 s | 15 s | 30 s | 60 s |");
    expect(lines).toContain(
      "**With a 10 s reference video** (5 s output, billed as 15 s)"
    );
    let cells = 0;
    for (const resolution of ["480p", "720p", "1080p", "2k"]) {
      const [rateRow, totalsRow, referenceRow] = lines.filter((line) =>
        line.startsWith(`| ${resolution} |`)
      );
      const perSecond = Number(/\$([\d.]+)\/s/.exec(rateRow ?? "")?.[1]);
      // The shortest render is 3 s, so the rate is a third of its price.
      expect(
        estimate(evidence.model, { ...images, resolution, duration: 3 }).usd /
          3,
        `${resolution} per second`
      ).toBeCloseTo(perSecond, 9);
      cells += 1;
      const totals = [...(totalsRow ?? "").matchAll(/\$([\d.]+)/g)].map(
        (match) => Number(match[1])
      );
      expect(totals).toHaveLength(4);
      [5, 15, 30, 60].forEach((duration, i) => {
        expect(
          estimate(evidence.model, { ...images, resolution, duration }).usd,
          `${resolution} ${duration} s`
        ).toBeCloseTo(totals[i] ?? NaN, 9);
        cells += 1;
      });
      const withReference = Number(/\$([\d.]+)/.exec(referenceRow ?? "")?.[1]);
      expect(
        estimate(
          evidence.model,
          { ...videos, resolution, duration: 5 },
          { inputDurationSeconds: 10 }
        ).usd,
        `${resolution} 10 s reference + 5 s output`
      ).toBeCloseTo(withReference, 9);
      cells += 1;
    }
    expect(cells).toBe(24);
    // "A 720p, 5 s video with image references costs $0.40."
    expect(evidence.llmsPricing).toContain(
      "A 720p, 5 s video with image references costs $0.40."
    );
    expect(estimate(evidence.model, images).usd).toBeCloseTo(0.4, 9);
  });

  it("prices the unvalidated bodies as the quote did", () => {
    // Without reference videos the price is the output alone, whatever the
    // images, audio, aspect ratio or prompt; an empty body is 720p, 5 s.
    for (const { case: label, inputs, price } of evidence.unvalidated) {
      const result = estimate(evidence.model, inputs);
      expect(result.warnings, label).toEqual([]);
      expect(result.usd, label).toBeCloseTo(price, 9);
    }
    const empty = evidence.unvalidated.find(
      ({ case: label }) => label === "empty body"
    );
    expect(empty?.price).toBe(0.4);
  });

  it("fails closed on reference videos without their length", () => {
    const result = estimate(evidence.model, { ...videos, resolution: "480p" });
    expect(result.usd).toBe(0);
    expect(result.warnings.join(" ")).toContain(
      "videos bill by their length; pass costHints.inputDurationSeconds"
    );
    // Images and audio bill nothing, so they need no hint.
    const free = estimate(evidence.model, {
      ...images,
      audios: ["https://example.com/a.mp3"],
      resolution: "480p",
      duration: 3,
    });
    expect(free.warnings).toEqual([]);
    expect(free.usd).toBeCloseTo(0.12, 9);
  });

  it("fails closed on a duration that is not a number", () => {
    const result = estimate(evidence.model, { duration: "5" });
    expect(result.usd).toBe(0);
    expect(result.warnings).toHaveLength(1);
  });
});

describe("WaveSpeed FLUX 3.1 Video video edit pricing", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/black-forest-labs-flux-3.1-video-video-edit-2026-12-16.json",
      "utf8"
    )
  ) as {
    model: string;
    page: {
      base_price: number;
      min_price: number;
      discount_rate: number;
      price_inputs: string[];
    };
    llmsPricing: string;
    quotes: {
      case: string;
      inputs: Record<string, unknown>;
      inputDurationSeconds: number;
      price: number;
    }[];
    unvalidated: {
      case: string;
      inputs: Record<string, unknown>;
      inputDurationSeconds?: number;
      price: number;
    }[];
  };
  const base = {
    video: "https://example.com/cat.mp4",
    prompt: "Make the cat's fur bright orange.",
  };

  it.each(evidence.quotes)(
    "matches the list quote for $case",
    ({ inputs, inputDurationSeconds, price }) => {
      const result = estimate(evidence.model, inputs, {
        inputDurationSeconds,
      });
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
    }
  );

  it("matches every cell in the llms.txt table across 5 s, 10 s and 20 s", () => {
    expect(evidence.page.price_inputs).toEqual(["mode", "resolution", "video"]);
    expect(evidence.page.discount_rate).toBe(100);
    const lines = evidence.llmsPricing.split("\n");
    expect(lines).toContain("| Resolution | Quality | Fast |");
    let cells = 0;
    for (const [label, resolution] of [
      ["720p", "720p"],
      ["1080p", "1080p"],
      ["2K", "2k"],
      ["4K", "4k"],
    ] as const) {
      const row = lines.find((line) => line.startsWith(`| ${label} |`));
      const prices = [...(row ?? "").matchAll(/\$([\d.]+)/g)].map((match) =>
        Number(match[1])
      );
      expect(prices, label).toHaveLength(2);
      const [quality5s, fast5s] = prices;
      for (const [mode, fiveSec] of [
        ["quality", quality5s],
        ["fast", fast5s],
      ] as const) {
        for (const [seconds, mult] of [
          [5, 1],
          [10, 2],
          [20, 4],
        ] as const) {
          expect(
            estimate(
              evidence.model,
              { ...base, resolution, mode },
              { inputDurationSeconds: seconds }
            ).usd,
            `${mode} ${resolution} ${seconds} s`
          ).toBeCloseTo((fiveSec ?? NaN) * mult, 9);
          cells += 1;
        }
      }
    }
    expect(cells).toBe(24);
  });

  it("rounds input duration up to whole seconds and clamps it to 5-20 s", () => {
    const fast720 = (seconds: number) =>
      estimate(
        evidence.model,
        { ...base, resolution: "720p", mode: "fast" },
        { inputDurationSeconds: seconds }
      ).usd;
    expect(fast720(1)).toBeCloseTo(5 * 0.11, 9);
    expect(fast720(3)).toBeCloseTo(5 * 0.11, 9);
    expect(fast720(5)).toBeCloseTo(5 * 0.11, 9);
    expect(fast720(5.06)).toBeCloseTo(6 * 0.11, 9);
    expect(fast720(8.04)).toBeCloseTo(9 * 0.11, 9);
    expect(fast720(20)).toBeCloseTo(20 * 0.11, 9);
    expect(fast720(35)).toBeCloseTo(20 * 0.11, 9);
  });

  it("ignores unknown fields such as duration, as the quote did", () => {
    const unknown = evidence.unvalidated.find(
      ({ case: label }) => label === "unknown field"
    );
    expect(unknown?.price).toBe(0.55);
    expect(
      estimate(evidence.model, unknown?.inputs ?? {}, {
        inputDurationSeconds: unknown?.inputDurationSeconds,
      }).usd
    ).toBeCloseTo(0.55, 9);
  });

  it("fails closed without inputDurationSeconds or on invalid mode/resolution", () => {
    const missing = estimate(evidence.model, base);
    expect(missing.usd).toBe(0);
    expect(missing.warnings.join(" ")).toContain(
      "pass costHints.inputDurationSeconds"
    );
    for (const [label, extra] of [
      ["off-enum resolution", { resolution: "480p" }],
      ["uppercase resolution", { resolution: "2K" }],
      ["non-string resolution", { resolution: 720 }],
      ["off-enum mode", { mode: "standard" }],
      ["uppercase mode", { mode: "FAST" }],
      ["non-string mode", { mode: 1 }],
    ] as const) {
      const res = estimate(
        evidence.model,
        { ...base, ...extra },
        { inputDurationSeconds: 5 }
      );
      expect(res.usd, label).toBe(0);
      expect(res.warnings, label).not.toEqual([]);
    }
  });
});

describe("WaveSpeed HappyWan Spicy image-to-video pricing", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/alibaba-happywan-image-to-video-spicy-2026-12-16.json",
      "utf8"
    )
  ) as {
    model: string;
    page: {
      formula_shape: string;
      price_inputs: string[];
      discount_rate: number;
    };
    llmsPricing: string;
    quotes: {
      case: string;
      inputs: Record<string, unknown>;
      price: number;
      discounted_price: number;
    }[];
    unvalidated: {
      case: string;
      inputs: Record<string, unknown>;
      price: number;
    }[];
  };

  it.each(evidence.quotes)(
    "matches the list quote for $case",
    ({ inputs, price, discounted_price }) => {
      expect(discounted_price).toBe(price);
      const result = estimate(evidence.model, inputs);
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
    }
  );

  it("shares the HappyWan image-to-video page formula and rates with no discount", () => {
    expect(evidence.page.discount_rate).toBe(100);
    const i2v = JSON.parse(
      readFileSync(
        "tests/fixtures/wavespeed-evidence/alibaba-happywan-image-to-video-2026-12-15.json",
        "utf8"
      )
    ) as { page: { formula_shape: string; price_inputs: string[] } };
    expect(evidence.page.formula_shape).toBe(i2v.page.formula_shape);
    expect(evidence.page.price_inputs).toEqual(i2v.page.price_inputs);
    for (const resolution of ["480p", "720p", "1080p"]) {
      for (const duration of [2, 5, 10, 45]) {
        expect(
          estimate(evidence.model, { resolution, duration }).usd,
          `${resolution} ${duration} s`
        ).toBeCloseTo(
          estimate("alibaba/happywan/image-to-video", { resolution, duration })
            .usd,
          9
        );
      }
    }
  });

  it("matches every price cell in the llms.txt table", () => {
    const lines = evidence.llmsPricing.split("\n");
    expect(lines).toContain("| Resolution | Per second | 5 s | 10 s | 45 s |");
    let cells = 0;
    for (const resolution of ["480p", "720p", "1080p"]) {
      const row = lines.find((line) => line.startsWith(`| ${resolution} |`));
      const [perSecond, ...totals] = [
        ...(row ?? "").matchAll(/\$([\d.]+)/g),
      ].map((match) => Number(match[1]));
      expect(
        estimate(evidence.model, { resolution, duration: 2 }).usd / 2,
        `${resolution} per second`
      ).toBeCloseTo(perSecond ?? NaN, 9);
      cells += 1;
      for (const [index, duration] of [5, 10, 45].entries()) {
        expect(
          estimate(evidence.model, { resolution, duration }).usd,
          `${resolution} ${duration} s`
        ).toBeCloseTo(totals[index] ?? NaN, 9);
        cells += 1;
      }
    }
    expect(cells).toBe(12);
  });

  it("prices an empty body at the catalog defaults, as the quote did", () => {
    const empty = evidence.unvalidated.find(
      ({ case: label }) => label === "empty body"
    );
    expect(empty?.price).toBe(0.5);
    expect(estimate(evidence.model, {}).usd).toBeCloseTo(0.5, 9);
  });

  it("fails closed on invalid duration or resolution", () => {
    for (const [label, params] of [
      ["non-numeric duration", { duration: "5" }],
      ["off-enum resolution", { resolution: "4k", duration: 2 }],
      ["non-string resolution", { resolution: 720, duration: 2 }],
    ] as const) {
      const result = estimate(evidence.model, params);
      expect(result.usd, label).toBe(0);
      expect(result.warnings, label).not.toEqual([]);
    }
  });
});

describe("WaveSpeed HappyWan Prime Spicy image-to-video pricing", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/alibaba-happywan-prime-image-to-video-spicy-2026-12-16.json",
      "utf8"
    )
  ) as {
    model: string;
    page: {
      formula_shape: string;
      price_inputs: string[];
      discount_rate: number;
    };
    llmsPricing: string;
    quotes: {
      case: string;
      inputs: Record<string, unknown>;
      price: number;
      discounted_price: number;
    }[];
    unvalidated: {
      case: string;
      inputs: Record<string, unknown>;
      price: number;
    }[];
  };

  it.each(evidence.quotes)(
    "matches the list quote for $case",
    ({ inputs, price, discounted_price }) => {
      expect(discounted_price).toBe(price);
      const result = estimate(evidence.model, inputs);
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
    }
  );

  it("shares the HappyWan Prime image-to-video page formula and rates with no discount", () => {
    expect(evidence.page.discount_rate).toBe(100);
    const i2v = JSON.parse(
      readFileSync(
        "tests/fixtures/wavespeed-evidence/alibaba-happywan-prime-image-to-video-2026-12-15.json",
        "utf8"
      )
    ) as { page: { formula_shape: string; price_inputs: string[] } };
    expect(evidence.page.formula_shape).toBe(i2v.page.formula_shape);
    expect(evidence.page.price_inputs).toEqual(i2v.page.price_inputs);
    for (const resolution of ["480p", "720p", "1080p", "4k"]) {
      for (const duration of [2, 5, 10, 45]) {
        expect(
          estimate(evidence.model, { resolution, duration }).usd,
          `${resolution} ${duration} s`
        ).toBeCloseTo(
          estimate("alibaba/happywan-prime/image-to-video", {
            resolution,
            duration,
          }).usd,
          9
        );
      }
    }
  });

  it("matches every price cell in the llms.txt table", () => {
    const lines = evidence.llmsPricing.split("\n");
    expect(lines).toContain("| Resolution | Per second | 5 s | 10 s | 45 s |");
    let cells = 0;
    for (const resolution of ["480p", "720p", "1080p"]) {
      const row = lines.find((line) => line.startsWith(`| ${resolution} |`));
      const [perSecond, ...totals] = [
        ...(row ?? "").matchAll(/\$([\d.]+)/g),
      ].map((match) => Number(match[1]));
      expect(
        estimate(evidence.model, { resolution, duration: 2 }).usd / 2,
        `${resolution} per second`
      ).toBeCloseTo(perSecond ?? NaN, 9);
      cells += 1;
      for (const [index, duration] of [5, 10, 45].entries()) {
        expect(
          estimate(evidence.model, { resolution, duration }).usd,
          `${resolution} ${duration} s`
        ).toBeCloseTo(totals[index] ?? NaN, 9);
        cells += 1;
      }
    }
    expect(cells).toBe(12);
  });

  it("prices an empty body at the catalog defaults, as the quote did", () => {
    const empty = evidence.unvalidated.find(
      ({ case: label }) => label === "empty body"
    );
    expect(empty?.price).toBe(0.7);
    expect(estimate(evidence.model, {}).usd).toBeCloseTo(0.7, 9);
  });

  it("prices 4k at 0.51 USD/s list with no discount (2026-12-17 free quote)", () => {
    const twoSec = estimate(evidence.model, { resolution: "4k", duration: 2 });
    expect(twoSec.warnings).toEqual([]);
    expect(twoSec.rateAsOf).toBe("2026-12-17");
    expect(twoSec.usd).toBeCloseTo(1.02, 9);
    const plain = estimate("alibaba/happywan/image-to-video-spicy", {
      resolution: "4k",
      duration: 2,
    });
    expect(plain.usd).toBe(0);
    expect(plain.warnings).not.toEqual([]);
  });

  it("fails closed on invalid duration or resolution", () => {
    for (const [label, params] of [
      ["non-numeric duration", { duration: "5" }],
      ["uppercase 4K resolution", { resolution: "4K", duration: 2 }],
      ["off-enum resolution", { resolution: "2k", duration: 2 }],
      ["non-string resolution", { resolution: 720, duration: 2 }],
    ] as const) {
      const result = estimate(evidence.model, params);
      expect(result.usd, label).toBe(0);
      expect(result.warnings, label).not.toEqual([]);
    }
  });
});

describe("WaveSpeed FLUX 3.1 Video text-to-video pricing", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/black-forest-labs-flux-3.1-video-text-to-video-2026-12-16.json",
      "utf8"
    )
  ) as {
    model: string;
    page: {
      base_price: number;
      min_price: number;
      discount_rate: number;
      price_inputs: string[];
    };
    llmsPricing: string;
    quotes: { case: string; inputs: Record<string, unknown>; price: number }[];
    unvalidated: {
      case: string;
      inputs: Record<string, unknown>;
      price: number;
    }[];
  };
  const base = {
    prompt:
      "A red fox trots across a snowy meadow at dawn, camera tracking alongside.",
  };

  it.each(evidence.quotes)(
    "matches the list quote for $case",
    ({ inputs, price }) => {
      const result = estimate(evidence.model, inputs);
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
    }
  );

  it("prices an empty body at the defaults (quality, 720p, 5 s), as the quote did", () => {
    const [empty] = evidence.unvalidated;
    expect(empty?.price).toBe(0.6);
    expect(estimate(evidence.model, empty?.inputs ?? {}).usd).toBeCloseTo(
      0.6,
      9
    );
  });

  it("matches every cell in the llms.txt table across 5 s, 10 s and 20 s", () => {
    expect(evidence.page.price_inputs).toEqual([
      "duration",
      "mode",
      "resolution",
    ]);
    expect(evidence.page.discount_rate).toBe(100);
    const lines = evidence.llmsPricing.split("\n");
    expect(lines).toContain("| Resolution | Quality | Fast |");
    let cells = 0;
    for (const [label, resolution] of [
      ["720p", "720p"],
      ["1080p", "1080p"],
      ["2K", "2k"],
      ["4K", "4k"],
    ] as const) {
      const row = lines.find((line) => line.startsWith(`| ${label} |`));
      const prices = [...(row ?? "").matchAll(/\$([\d.]+)/g)].map((match) =>
        Number(match[1])
      );
      expect(prices, label).toHaveLength(2);
      const [quality5s, fast5s] = prices;
      for (const [mode, fiveSec] of [
        ["quality", quality5s],
        ["fast", fast5s],
      ] as const) {
        for (const [duration, mult] of [
          [5, 1],
          [10, 2],
          [20, 4],
        ] as const) {
          expect(
            estimate(evidence.model, { ...base, resolution, mode, duration })
              .usd,
            `${mode} ${resolution} ${duration} s`
          ).toBeCloseTo((fiveSec ?? NaN) * mult, 9);
          cells += 1;
        }
      }
    }
    expect(cells).toBe(24);
  });

  it("fails closed on invalid mode, resolution or duration", () => {
    for (const [label, extra] of [
      ["off-enum resolution", { resolution: "480p" }],
      ["uppercase resolution", { resolution: "2K" }],
      ["non-string resolution", { resolution: 720 }],
      ["off-enum mode", { mode: "turbo" }],
      ["uppercase mode", { mode: "FAST" }],
      ["non-string mode", { mode: 1 }],
      ["non-number duration", { duration: "5" }],
    ] as const) {
      const res = estimate(evidence.model, { ...base, ...extra });
      expect(res.usd, label).toBe(0);
      expect(res.warnings, label).not.toEqual([]);
    }
  });
});

describe("WaveSpeed FLUX 3.1 Video image-to-video pricing", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/black-forest-labs-flux-3.1-video-image-to-video-2026-12-17.json",
      "utf8"
    )
  ) as {
    model: string;
    page: {
      base_price: number;
      min_price: number;
      discount_rate: number;
      price_inputs: string[];
    };
    llmsPricing: string;
    quotes: { case: string; inputs: Record<string, unknown>; price: number }[];
    unvalidated: {
      case: string;
      inputs: Record<string, unknown>;
      price: number;
    }[];
  };
  const base = {
    image:
      "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg",
    prompt:
      "The cat slowly blinks and tilts its head as soft sunlight shifts across the room.",
  };

  it.each(evidence.quotes)(
    "matches the list quote for $case",
    ({ inputs, price }) => {
      const result = estimate(evidence.model, inputs);
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
    }
  );

  it("prices missing-required bodies at the defaults (quality, 720p, 5 s), as the quote did", () => {
    expect(evidence.unvalidated).toHaveLength(3);
    for (const row of evidence.unvalidated) {
      expect(row.price, row.case).toBe(0.6);
      expect(estimate(evidence.model, row.inputs).usd, row.case).toBeCloseTo(
        0.6,
        9
      );
    }
  });

  it("matches every cell in the llms.txt table across 5 s, 10 s and 20 s", () => {
    expect(evidence.page.price_inputs).toEqual([
      "duration",
      "mode",
      "resolution",
    ]);
    expect(evidence.page.discount_rate).toBe(100);
    const lines = evidence.llmsPricing.split("\n");
    expect(lines).toContain("| Resolution | Quality | Fast |");
    let cells = 0;
    for (const [label, resolution] of [
      ["720p", "720p"],
      ["1080p", "1080p"],
      ["2K", "2k"],
      ["4K", "4k"],
    ] as const) {
      const row = lines.find((line) => line.startsWith(`| ${label} |`));
      const prices = [...(row ?? "").matchAll(/\$([\d.]+)/g)].map((match) =>
        Number(match[1])
      );
      expect(prices, label).toHaveLength(2);
      const [quality5s, fast5s] = prices;
      for (const [mode, fiveSec] of [
        ["quality", quality5s],
        ["fast", fast5s],
      ] as const) {
        for (const [duration, mult] of [
          [5, 1],
          [10, 2],
          [20, 4],
        ] as const) {
          expect(
            estimate(evidence.model, { ...base, resolution, mode, duration })
              .usd,
            `${mode} ${resolution} ${duration} s`
          ).toBeCloseTo((fiveSec ?? NaN) * mult, 9);
          cells += 1;
        }
      }
    }
    expect(cells).toBe(24);
  });

  it("fails closed on invalid mode, resolution or duration", () => {
    for (const [label, extra] of [
      ["off-enum resolution", { resolution: "480p" }],
      ["uppercase resolution", { resolution: "2K" }],
      ["non-string resolution", { resolution: 720 }],
      ["off-enum mode", { mode: "turbo" }],
      ["uppercase mode", { mode: "FAST" }],
      ["non-string mode", { mode: 1 }],
      ["non-number duration", { duration: "5" }],
    ] as const) {
      const res = estimate(evidence.model, { ...base, ...extra });
      expect(res.usd, label).toBe(0);
      expect(res.warnings, label).not.toEqual([]);
    }
  });
});

describe("WaveSpeed FLUX 3.1 Video reference-to-video pricing", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/black-forest-labs-flux-3.1-video-reference-to-video-2026-12-17.json",
      "utf8"
    )
  ) as {
    model: string;
    page: {
      base_price: number;
      min_price: number;
      discount_rate: number;
      price_inputs: string[];
    };
    llmsPricing: string;
    quotes: { case: string; inputs: Record<string, unknown>; price: number }[];
    unvalidated: {
      case: string;
      inputs: Record<string, unknown>;
      price: number;
    }[];
  };
  const base = {
    prompt:
      "The cat from image 1 slowly blinks and tilts its head as soft sunlight shifts across the room.",
    images: [
      "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg",
    ],
  };

  it.each(evidence.quotes)(
    "matches the list quote for $case",
    ({ inputs, price }) => {
      const result = estimate(evidence.model, inputs);
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
    }
  );

  it("prices the bodies the quote did not validate as the quote did", () => {
    expect(evidence.unvalidated).toHaveLength(7);
    for (const row of evidence.unvalidated) {
      expect(estimate(evidence.model, row.inputs).usd, row.case).toBeCloseTo(
        row.price,
        9
      );
    }
    // The empty body quoted the defaults (quality, 720p, 5 s); the rest are
    // fast 720p 5 s.
    expect(evidence.unvalidated.map((row) => row.price)).toEqual([
      0.65, 0.55, 0.55, 0.55, 0.55, 0.55, 0.55,
    ]);
  });

  it("charges nothing for references, as llms.txt says", () => {
    expect(evidence.llmsPricing).toContain("references add no separate charge");
    const plain = { prompt: base.prompt, resolution: "720p", mode: "fast" };
    const quoted = new Map(
      evidence.quotes.map((row) => [row.case, row.price] as const)
    );
    expect(quoted.get("prompt only, no references (defaults)")).toBe(0.65);
    for (const label of [
      "minimal recording payload (fast 720p 5 s, one reference image)",
      "one 3 s reference video (fast 720p 5 s)",
      "three reference videos (fast 720p 5 s)",
      "two reference audios (fast 720p 5 s)",
      "eight reference images (fast 720p 5 s)",
    ]) {
      expect(quoted.get(label), label).toBe(0.55);
    }
    expect(estimate(evidence.model, plain).usd).toBeCloseTo(0.55, 9);
  });

  it("matches every cell in the llms.txt table across 5 s, 10 s and 20 s", () => {
    expect(evidence.page.price_inputs).toEqual([
      "duration",
      "mode",
      "resolution",
    ]);
    expect(evidence.page.discount_rate).toBe(100);
    expect(evidence.page.base_price).toBe(130000);
    expect(evidence.page.min_price).toBe(110000);
    const lines = evidence.llmsPricing.split("\n");
    expect(lines).toContain("| Resolution | Quality | Fast |");
    let cells = 0;
    for (const [label, resolution] of [
      ["720p", "720p"],
      ["1080p", "1080p"],
      ["2K", "2k"],
      ["4K", "4k"],
    ] as const) {
      const row = lines.find((line) => line.startsWith(`| ${label} |`));
      const prices = [...(row ?? "").matchAll(/\$([\d.]+)/g)].map((match) =>
        Number(match[1])
      );
      expect(prices, label).toHaveLength(2);
      const [quality5s, fast5s] = prices;
      for (const [mode, fiveSec] of [
        ["quality", quality5s],
        ["fast", fast5s],
      ] as const) {
        for (const [duration, mult] of [
          [5, 1],
          [10, 2],
          [20, 4],
        ] as const) {
          expect(
            estimate(evidence.model, { ...base, resolution, mode, duration })
              .usd,
            `${mode} ${resolution} ${duration} s`
          ).toBeCloseTo((fiveSec ?? NaN) * mult, 9);
          cells += 1;
        }
      }
    }
    expect(cells).toBe(24);
  });

  it("fails closed on invalid mode, resolution or duration", () => {
    for (const [label, extra] of [
      ["off-enum resolution", { resolution: "480p" }],
      ["uppercase resolution", { resolution: "2K" }],
      ["non-string resolution", { resolution: 720 }],
      ["off-enum mode", { mode: "turbo" }],
      ["uppercase mode", { mode: "FAST" }],
      ["non-string mode", { mode: 1 }],
      ["non-number duration", { duration: "5" }],
    ] as const) {
      const res = estimate(evidence.model, { ...base, ...extra });
      expect(res.usd, label).toBe(0);
      expect(res.warnings, label).not.toEqual([]);
    }
  });
});

describe("WaveSpeed Wan 3.0 Prime video extend pricing", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/alibaba-wan-3.0-prime-video-extend-2026-12-17.json",
      "utf8"
    )
  ) as {
    model: string;
    page: {
      base_price: number;
      min_price: number;
      discount_rate: number;
      price_inputs: string[];
      formula_shape: string;
    };
    llmsPricing: string;
    quotes: {
      case: string;
      inputs: Record<string, unknown>;
      inputDurationSeconds?: number;
      price: number;
      discounted_price: number;
    }[];
  };
  const base = {
    prompt: "Continue the scene: the cat slowly blinks.",
    video: "https://example.com/cat.mp4",
  };

  it("pins the page metadata and source date", () => {
    expect(evidence.page.price_inputs).toEqual(["duration", "resolution"]);
    expect(evidence.page.base_price).toBe(140000);
    expect(evidence.page.min_price).toBe(70000);
    expect(evidence.page.discount_rate).toBe(90);
    expect(evidence.page.formula_shape).toBe("7455abfba686eec1");
    expect(PRICING.wavespeed[evidence.model]?.source).toEqual({
      url: "https://wavespeed.ai/models/alibaba/wan-3.0-prime/video-extend",
      asOf: "2026-12-17",
    });
  });

  it.each(evidence.quotes)(
    "matches the list quote for $case",
    ({ inputs, price, discounted_price }) => {
      const result = estimate(evidence.model, inputs);
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
      expect(discounted_price).toBeCloseTo(price * 0.9, 9);
    }
  );

  it("matches every list cell in the llms.txt Example Costs table", () => {
    const lines = evidence.llmsPricing.split("\n");
    expect(lines).toContain("| Extension Duration | 480p | 720p | 1080p |");
    let cells = 0;
    for (const duration of [2, 5, 10, 20, 30]) {
      const row = lines.find((line) => line.startsWith(`| ${duration}s |`));
      const listPrices = [...(row ?? "").matchAll(/~~\$([\d.]+)~~/g)].map(
        (match) => Number(match[1])
      );
      expect(listPrices, `${duration}s`).toHaveLength(3);
      for (const [index, resolution] of ["480p", "720p", "1080p"].entries()) {
        const result = estimate(evidence.model, {
          ...base,
          resolution,
          duration,
        });
        expect(result.warnings).toEqual([]);
        expect(result.usd, `${duration}s ${resolution}`).toBeCloseTo(
          listPrices[index] ?? NaN,
          9
        );
        cells += 1;
      }
    }
    expect(cells).toBe(15);
  });

  it("bills only the new extension seconds and ignores source length", () => {
    for (const hints of [
      undefined,
      { inputDurationSeconds: 3 },
      { inputDurationSeconds: 8.04 },
      { inputDurationSeconds: 120 },
    ]) {
      const result = estimate(
        evidence.model,
        { ...base, resolution: "480p", duration: 2 },
        hints
      );
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(0.14, 9);
    }
    expect(estimate(evidence.model, base).usd).toBeCloseTo(0.7, 9);
    expect(
      estimate(evidence.model, { ...base, resolution: "480p", duration: 2.5 })
        .usd
    ).toBeCloseTo(0.21, 9);
    expect(
      estimate(evidence.model, { ...base, resolution: "480p", duration: 1 }).usd
    ).toBeCloseTo(0.14, 9);
    expect(
      estimate(evidence.model, { ...base, resolution: "480p", duration: 40 })
        .usd
    ).toBeCloseTo(2.1, 9);
  });

  it("fails closed on unknown resolution or non-numeric duration", () => {
    for (const [label, extra] of [
      ["off-enum resolution", { resolution: "4k" }],
      ["non-number duration", { duration: "5" }],
    ] as const) {
      const res = estimate(evidence.model, { ...base, ...extra });
      expect(res.usd, label).toBe(0);
      expect(res.warnings, label).not.toEqual([]);
    }
  });
});

describe("WaveSpeed Wan 3.0 video extend pricing", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/alibaba-wan-3.0-video-extend-2026-12-17.json",
      "utf8"
    )
  ) as {
    model: string;
    page: {
      base_price: number;
      min_price: number;
      discount_rate: number;
      price_inputs: string[];
      formula_shape: string;
    };
    llmsPricing: string;
    quotes: {
      case: string;
      inputs: Record<string, unknown>;
      inputDurationSeconds?: number;
      price: number;
      discounted_price: number;
    }[];
    unvalidated: {
      case: string;
      inputs: Record<string, unknown>;
      price: number;
    }[];
  };
  const base = {
    prompt: "Continue the scene: the cat slowly blinks.",
    video: "https://example.com/cat.mp4",
  };

  it("pins the page metadata and source date", () => {
    expect(evidence.model).toBe("alibaba/wan-3.0/video-extend");
    expect(evidence.page.price_inputs).toEqual(["duration", "resolution"]);
    expect(evidence.page.base_price).toBe(100000);
    expect(evidence.page.min_price).toBe(50000);
    expect(evidence.page.discount_rate).toBe(90);
    expect(evidence.page.formula_shape).toBe("7455abfba686eec1");
    expect(PRICING.wavespeed[evidence.model]?.source).toEqual({
      url: "https://wavespeed.ai/models/alibaba/wan-3.0/video-extend",
      asOf: "2026-12-17",
    });
  });

  it.each(evidence.quotes)(
    "matches the list quote for $case",
    ({ inputs, inputDurationSeconds, price, discounted_price }) => {
      const result = estimate(
        evidence.model,
        inputs,
        inputDurationSeconds === undefined
          ? undefined
          : { inputDurationSeconds }
      );
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
      expect(discounted_price).toBeCloseTo(price * 0.9, 9);
    }
  );

  it("prices the unvalidated quotes at the catalog defaults they fill in", () => {
    // The quote fills omitted fields from the catalog (720p, 5 s), so an empty
    // body quotes 0.50 and every other unvalidated case keeps 480p 2 s.
    expect(
      evidence.unvalidated.map(({ case: label, price }) => [label, price])
    ).toEqual([
      ["no video", 0.1],
      ["no prompt", 0.1],
      ["empty body", 0.5],
      ["unknown field direction", 0.1],
      ["seed -2", 0.1],
      ["seed 2147483648", 0.1],
    ]);
    for (const { case: label, inputs, price } of evidence.unvalidated) {
      expect(estimate(evidence.model, inputs).usd, label).toBeCloseTo(price, 9);
    }
  });

  it("matches every list cell in the llms.txt Example Costs table", () => {
    const lines = evidence.llmsPricing.split("\n");
    expect(lines).toContain("| Extension Duration | 480p | 720p | 1080p |");
    let cells = 0;
    for (const duration of [2, 5, 10, 20, 30]) {
      const row = lines.find((line) => line.startsWith(`| ${duration}s |`));
      const listPrices = [...(row ?? "").matchAll(/~~\$([\d.]+)~~/g)].map(
        (match) => Number(match[1])
      );
      expect(listPrices, `${duration}s`).toHaveLength(3);
      for (const [index, resolution] of ["480p", "720p", "1080p"].entries()) {
        const result = estimate(evidence.model, {
          ...base,
          resolution,
          duration,
        });
        expect(result.warnings).toEqual([]);
        expect(result.usd, `${duration}s ${resolution}`).toBeCloseTo(
          listPrices[index] ?? NaN,
          9
        );
        cells += 1;
      }
    }
    expect(cells).toBe(15);
  });

  it("bills only the new extension seconds and ignores source length", () => {
    for (const hints of [
      undefined,
      { inputDurationSeconds: 3 },
      { inputDurationSeconds: 8.04 },
      { inputDurationSeconds: 120 },
    ]) {
      const result = estimate(
        evidence.model,
        { ...base, resolution: "480p", duration: 2 },
        hints
      );
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(0.1, 9);
    }
    expect(estimate(evidence.model, base).usd).toBeCloseTo(0.5, 9);
    expect(
      estimate(evidence.model, { ...base, resolution: "480p", duration: 2.5 })
        .usd
    ).toBeCloseTo(0.15, 9);
    expect(
      estimate(evidence.model, { ...base, resolution: "480p", duration: 1 }).usd
    ).toBeCloseTo(0.1, 9);
    expect(
      estimate(evidence.model, { ...base, resolution: "480p", duration: 40 })
        .usd
    ).toBeCloseTo(1.5, 9);
  });

  it("bills 5/7 of the Prime rate at every resolution", () => {
    for (const resolution of ["480p", "720p", "1080p"]) {
      const request = { ...base, resolution, duration: 7 };
      expect(estimate(evidence.model, request).usd, resolution).toBeCloseTo(
        (estimate("alibaba/wan-3.0-prime/video-extend", request).usd * 5) / 7,
        9
      );
    }
  });

  it("fails closed on unknown resolution or non-numeric duration", () => {
    for (const [label, extra] of [
      ["off-enum resolution", { resolution: "4k" }],
      ["non-number duration", { duration: "5" }],
    ] as const) {
      const res = estimate(evidence.model, { ...base, ...extra });
      expect(res.usd, label).toBe(0);
      expect(res.warnings, label).not.toEqual([]);
    }
  });
});

describe("WaveSpeed MiniMax H3 Highspeed image-to-video pricing", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/minimax-h3-highspeed-image-to-video-2026-12-17.json",
      "utf8"
    )
  ) as {
    model: string;
    page: {
      base_price: number;
      min_price: number;
      discount_rate: number;
      price_inputs: string[];
      formula_shape: string;
    };
    llmsPricing: string;
    quotes: {
      case: string;
      inputs: Record<string, unknown>;
      price: number;
      discounted_price: number;
    }[];
  };
  const base = {
    prompt: "The cat slowly blinks and turns its head toward the window.",
    image: "https://example.com/cat.jpg",
  };

  it("pins the page metadata and source date", () => {
    expect(evidence.model).toBe("minimax/h3-highspeed/image-to-video");
    expect(evidence.page.price_inputs).toEqual(["duration"]);
    expect(evidence.page.base_price).toBe(60000);
    expect(evidence.page.min_price).toBe(60000);
    expect(evidence.page.discount_rate).toBe(100);
    expect(evidence.page.formula_shape).toBe("4bf315dbf181df1b");
    expect(PRICING.wavespeed[evidence.model]?.source).toEqual({
      url: "https://wavespeed.ai/models/minimax/h3-highspeed/image-to-video",
      asOf: "2026-12-17",
    });
  });

  it.each(evidence.quotes)(
    "matches the list quote for $case",
    ({ inputs, price, discounted_price }) => {
      expect(discounted_price).toBeCloseTo(price, 9);
      const res = estimate(evidence.model, inputs);
      expect(res.warnings).toEqual([]);
      expect(res.usd).toBeCloseTo(price, 9);
    }
  );

  it("matches every published cell in llms.txt ($0.06/s at 768p, 4-15 s)", () => {
    expect(evidence.llmsPricing).toContain("$0.06 per second");
    expect(evidence.llmsPricing).toContain("$0.30 per run");
    expect(estimate(evidence.model, base).usd).toBeCloseTo(0.3, 9);
    for (let duration = 4; duration <= 15; duration++) {
      const res = estimate(evidence.model, {
        ...base,
        resolution: "768p",
        duration,
      });
      expect(res.warnings, `${duration}s`).toEqual([]);
      expect(res.usd, `${duration}s`).toBeCloseTo(0.06 * duration, 9);
    }
  });

  it("fails closed on unpublished resolutions or non-numeric duration", () => {
    for (const [label, extra] of [
      ["unpublished 2k resolution", { resolution: "2k" }],
      ["unpublished 480p resolution", { resolution: "480p" }],
      ["unpublished 1080p resolution", { resolution: "1080p" }],
      ["non-number duration", { duration: "5" }],
    ] as const) {
      const res = estimate(evidence.model, { ...base, ...extra });
      expect(res.usd, label).toBe(0);
      expect(res.warnings, label).not.toEqual([]);
    }
  });
});

describe("WaveSpeed MiniMax H3 Lite image-to-video pricing", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/minimax-h3-lite-image-to-video-2026-12-17.json",
      "utf8"
    )
  ) as {
    model: string;
    page: {
      base_price: number;
      min_price: number;
      discount_rate: number;
      price_inputs: string[];
      formula_shape: string;
    };
    llmsPricing: string;
    quotes: {
      case: string;
      inputs: Record<string, unknown>;
      price: number;
      discounted_price: number;
    }[];
  };
  const base = {
    prompt: "The cat slowly blinks and turns its head toward the window.",
    image: "https://example.com/cat.jpg",
  };

  it("pins the page metadata and source date", () => {
    expect(evidence.model).toBe("minimax/h3-lite/image-to-video");
    expect(evidence.page.price_inputs).toEqual(["duration", "resolution"]);
    expect(evidence.page.base_price).toBe(40000);
    expect(evidence.page.min_price).toBe(25000);
    expect(evidence.page.discount_rate).toBe(100);
    expect(evidence.page.formula_shape).toBe("a91750340917d168");
    expect(PRICING.wavespeed[evidence.model]?.source).toEqual({
      url: "https://wavespeed.ai/models/minimax/h3-lite/image-to-video",
      asOf: "2026-12-17",
    });
  });

  it.each(evidence.quotes)(
    "matches the list quote for $case",
    ({ inputs, price, discounted_price }) => {
      expect(discounted_price).toBeCloseTo(price, 9);
      const res = estimate(evidence.model, inputs);
      expect(res.warnings).toEqual([]);
      expect(res.usd).toBeCloseTo(price, 9);
    }
  );

  it("matches every published cell in llms.txt ($0.025/s 480p, $0.04/s 768p)", () => {
    expect(evidence.llmsPricing).toContain("| 480p | $0.025 |");
    expect(evidence.llmsPricing).toContain("| 768p | $0.04 |");
    expect(evidence.llmsPricing).toContain("(768p, 5 seconds): $0.20 per run");
    expect(estimate(evidence.model, base).usd).toBeCloseTo(0.2, 9);
    for (const [duration, at480p, at768p] of [
      [5, "$0.125", "$0.20"],
      [10, "$0.25", "$0.40"],
      [15, "$0.375", "$0.60"],
    ] as const) {
      expect(evidence.llmsPricing).toContain(
        `| ${duration}s | ${at480p} | ${at768p} |`
      );
      for (const [resolution, cell] of [
        ["480p", at480p],
        ["768p", at768p],
      ] as const) {
        const res = estimate(evidence.model, { ...base, resolution, duration });
        expect(res.warnings, `${resolution} ${duration}s`).toEqual([]);
        expect(res.usd, `${resolution} ${duration}s`).toBeCloseTo(
          Number(cell.slice(1)),
          9
        );
      }
    }
    for (let duration = 4; duration <= 15; duration++) {
      for (const [resolution, rate] of [
        ["480p", 0.025],
        ["768p", 0.04],
      ] as const) {
        const res = estimate(evidence.model, { ...base, resolution, duration });
        expect(res.warnings, `${resolution} ${duration}s`).toEqual([]);
        expect(res.usd, `${resolution} ${duration}s`).toBeCloseTo(
          rate * duration,
          9
        );
      }
    }
  });

  it("fails closed on unpublished resolutions or non-numeric duration", () => {
    for (const [label, extra] of [
      ["unpublished 2k resolution", { resolution: "2k" }],
      ["unpublished 720p resolution", { resolution: "720p" }],
      ["unpublished 1080p resolution", { resolution: "1080p" }],
      ["non-number duration", { duration: "5" }],
    ] as const) {
      const res = estimate(evidence.model, { ...base, ...extra });
      expect(res.usd, label).toBe(0);
      expect(res.warnings, label).not.toEqual([]);
    }
  });
});

describe("WaveSpeed MiniMax H3 Singularity image-to-video pricing", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/wavespeed-ai-minimax-h3-singularity-image-to-video-2026-12-17.json",
      "utf8"
    )
  ) as {
    model: string;
    page: {
      base_price: number;
      min_price: number;
      discount_rate: number;
      price_inputs: string[];
      formula_shape: string;
    };
    llmsPricing: string;
    quotes: {
      case: string;
      inputs: Record<string, unknown>;
      price: number;
      discounted_price: number;
    }[];
    unvalidated: {
      case: string;
      inputs: Record<string, unknown>;
      price: number;
      discounted_price: number;
    }[];
  };
  const base = {
    prompt: "The cat slowly blinks and turns its head toward the window.",
    image: "https://example.com/cat.jpg",
  };

  it("pins the page metadata and source date", () => {
    expect(evidence.model).toBe(
      "wavespeed-ai/minimax-h3-singularity/image-to-video"
    );
    expect(evidence.page.price_inputs).toEqual(["duration", "resolution"]);
    expect(evidence.page.base_price).toBe(100000);
    expect(evidence.page.min_price).toBe(50000);
    expect(evidence.page.discount_rate).toBe(50);
    expect(evidence.page.formula_shape).toBe("ac7f16e0e99b8326");
    expect(PRICING.wavespeed[evidence.model]?.source).toEqual({
      url: "https://wavespeed.ai/models/wavespeed-ai/minimax-h3-singularity/image-to-video",
      asOf: "2026-12-17",
    });
  });

  it.each(evidence.quotes)(
    "matches the list quote for $case",
    ({ inputs, price, discounted_price }) => {
      expect(discounted_price).toBeCloseTo(price * 0.5, 9);
      const res = estimate(evidence.model, inputs);
      expect(res.warnings).toEqual([]);
      expect(res.usd).toBeCloseTo(price, 9);
    }
  );

  it("matches every published cell in llms.txt ($0.05/$0.075/$0.10/$0.20 per second list)", () => {
    const lines = evidence.llmsPricing.split("\n");
    expect(lines).toContain(
      "| Resolution | Per second | 3 s | 5 s | 10 s | 15 s |"
    );
    expect(evidence.llmsPricing).toContain(
      "(`768p`, `5` seconds) costs ~~$0.50~~ $0.25 per run"
    );
    expect(estimate(evidence.model, base).usd).toBeCloseTo(0.5, 9);

    let cells = 0;
    for (const [resolution, expectedRate] of [
      ["480p", 0.05],
      ["540p", 0.075],
      ["768p", 0.1],
      ["1080p", 0.2],
    ] as const) {
      const row = lines.find((line) => line.startsWith(`| ${resolution} |`));
      const listPrices = [...(row ?? "").matchAll(/~~\$([\d.]+)~~/g)].map(
        (match) => Number(match[1])
      );
      expect(listPrices, resolution).toHaveLength(5);
      expect(listPrices[0], `${resolution} per second`).toBeCloseTo(
        expectedRate,
        9
      );
      for (const [index, duration] of [3, 5, 10, 15].entries()) {
        const res = estimate(evidence.model, { ...base, resolution, duration });
        expect(res.warnings, `${resolution} ${duration}s`).toEqual([]);
        expect(res.usd, `${resolution} ${duration}s`).toBeCloseTo(
          listPrices[index + 1] ?? NaN,
          9
        );
        cells += 1;
      }
    }
    expect(cells).toBe(16);

    for (let duration = 3; duration <= 15; duration++) {
      for (const [resolution, rate] of [
        ["480p", 0.05],
        ["540p", 0.075],
        ["768p", 0.1],
        ["1080p", 0.2],
      ] as const) {
        const res = estimate(evidence.model, { ...base, resolution, duration });
        expect(res.warnings, `${resolution} ${duration}s`).toEqual([]);
        expect(res.usd, `${resolution} ${duration}s`).toBeCloseTo(
          rate * duration,
          9
        );
      }
    }
  });

  it("prices the unvalidated quotes at the catalog defaults they fill in", () => {
    expect(
      evidence.unvalidated.map(({ case: label, price }) => [label, price])
    ).toEqual([
      ["no image", 0.15],
      ["no prompt", 0.15],
      ["empty body", 0.5],
      ["empty prompt", 0.15],
      ["unknown field aspect_ratio", 0.15],
      ["seed -2", 0.15],
      ["seed 2147483648", 0.15],
      ["seed 1.5", 0.15],
      ["enable_prompt_expansion string true", 0.15],
    ]);
    for (const {
      case: label,
      inputs,
      price,
      discounted_price,
    } of evidence.unvalidated) {
      expect(discounted_price, label).toBeCloseTo(price * 0.5, 9);
      expect(estimate(evidence.model, inputs).usd, label).toBeCloseTo(price, 9);
    }
  });

  it("fails closed on unpublished resolutions or non-numeric duration", () => {
    for (const [label, extra] of [
      ["unpublished 2k resolution", { resolution: "2k" }],
      ["unpublished 720p resolution", { resolution: "720p" }],
      ["non-number duration", { duration: "5" }],
    ] as const) {
      const res = estimate(evidence.model, { ...base, ...extra });
      expect(res.usd, label).toBe(0);
      expect(res.warnings, label).not.toEqual([]);
    }
  });
});

describe("WaveSpeed open-weights MiniMax H3 image-to-video pricing", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/wavespeed-ai-minimax-h3-image-to-video-2026-12-17.json",
      "utf8"
    )
  ) as {
    model: string;
    page: {
      base_price: number;
      min_price: number;
      discount_rate: number;
      price_inputs: string[];
      formula_shape: string;
    };
    llmsPricing: string;
    quotes: {
      case: string;
      inputs: Record<string, unknown>;
      price: number;
      discounted_price: number;
    }[];
    unvalidated: {
      case: string;
      inputs: Record<string, unknown>;
      price: number;
      discounted_price: number;
    }[];
  };
  const base = {
    prompt: "The cat slowly blinks and turns its head toward the window.",
    image: "https://example.com/cat.jpg",
  };

  it("pins the page metadata and source date", () => {
    expect(evidence.model).toBe("wavespeed-ai/minimax-h3/image-to-video");
    expect(evidence.page.price_inputs).toEqual(["duration", "resolution"]);
    expect(evidence.page.base_price).toBe(80000);
    expect(evidence.page.min_price).toBe(40000);
    expect(evidence.page.discount_rate).toBe(50);
    expect(evidence.page.formula_shape).toBe("ac7f16e0e99b8326");
    expect(PRICING.wavespeed[evidence.model]?.source).toEqual({
      url: "https://wavespeed.ai/models/wavespeed-ai/minimax-h3/image-to-video",
      asOf: "2026-12-17",
    });
  });

  it.each(evidence.quotes)(
    "matches the list quote for $case",
    ({ inputs, price, discounted_price }) => {
      expect(discounted_price).toBeCloseTo(price * 0.5, 9);
      const res = estimate(evidence.model, inputs);
      expect(res.warnings).toEqual([]);
      expect(res.usd).toBeCloseTo(price, 9);
    }
  );

  it("matches every published cell in llms.txt ($0.04/$0.06/$0.08/$0.16 per second list)", () => {
    const lines = evidence.llmsPricing.split("\n");
    expect(lines).toContain(
      "| Resolution | Price per second | 3 s | 5 s | 10 s | 15 s |"
    );
    expect(evidence.llmsPricing).toContain(
      "The default request (768p, 5 s) costs ~~$0.40~~ $0.20 per run."
    );
    expect(estimate(evidence.model, base).usd).toBeCloseTo(0.4, 9);

    let cells = 0;
    for (const [resolution, expectedRate] of [
      ["480p", 0.04],
      ["540p", 0.06],
      ["768p", 0.08],
      ["1080p", 0.16],
    ] as const) {
      const row = lines.find((line) => line.startsWith(`| ${resolution} |`));
      const listPrices = [...(row ?? "").matchAll(/~~\$([\d.]+)~~/g)].map(
        (match) => Number(match[1])
      );
      expect(listPrices, resolution).toHaveLength(5);
      expect(listPrices[0], `${resolution} per second`).toBeCloseTo(
        expectedRate,
        9
      );
      for (const [index, duration] of [3, 5, 10, 15].entries()) {
        const res = estimate(evidence.model, { ...base, resolution, duration });
        expect(res.warnings, `${resolution} ${duration}s`).toEqual([]);
        expect(res.usd, `${resolution} ${duration}s`).toBeCloseTo(
          listPrices[index + 1] ?? NaN,
          9
        );
        cells += 1;
      }
    }
    expect(cells).toBe(16);

    for (let duration = 3; duration <= 15; duration++) {
      for (const [resolution, rate] of [
        ["480p", 0.04],
        ["540p", 0.06],
        ["768p", 0.08],
        ["1080p", 0.16],
      ] as const) {
        const res = estimate(evidence.model, { ...base, resolution, duration });
        expect(res.warnings, `${resolution} ${duration}s`).toEqual([]);
        expect(res.usd, `${resolution} ${duration}s`).toBeCloseTo(
          rate * duration,
          9
        );
      }
    }
  });

  it("prices the unvalidated quotes at the catalog defaults they fill in", () => {
    expect(
      evidence.unvalidated.map(({ case: label, price }) => [label, price])
    ).toEqual([
      ["no image", 0.12],
      ["no prompt", 0.12],
      ["empty body", 0.4],
      ["empty prompt", 0.12],
      ["unknown field aspect_ratio", 0.12],
      ["seed -2", 0.12],
      ["seed 2147483648", 0.12],
      ["seed 1.5", 0.12],
      ["enable_prompt_expansion string true", 0.12],
    ]);
    for (const {
      case: label,
      inputs,
      price,
      discounted_price,
    } of evidence.unvalidated) {
      expect(discounted_price, label).toBeCloseTo(price * 0.5, 9);
      expect(estimate(evidence.model, inputs).usd, label).toBeCloseTo(price, 9);
    }
  });

  it("fails closed on unpublished resolutions or non-numeric duration", () => {
    for (const [label, extra] of [
      ["unpublished 2k resolution", { resolution: "2k" }],
      ["unpublished 720p resolution", { resolution: "720p" }],
      ["non-number duration", { duration: "5" }],
    ] as const) {
      const res = estimate(evidence.model, { ...base, ...extra });
      expect(res.usd, label).toBe(0);
      expect(res.warnings, label).not.toEqual([]);
    }
  });
});

describe("WaveSpeed MiniMax H3 Highspeed text-to-video pricing", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/minimax-h3-highspeed-text-to-video-2026-12-17.json",
      "utf8"
    )
  ) as {
    model: string;
    page: {
      base_price: number;
      min_price: number;
      discount_rate: number;
      price_inputs: string[];
      formula_shape: string;
    };
    llmsPricing: string;
    quotes: {
      case: string;
      inputs: Record<string, unknown>;
      price: number;
      discounted_price: number;
    }[];
  };
  const base = {
    prompt: "A red paper boat drifts across a calm pond at sunrise.",
  };

  it("pins the page metadata and source date", () => {
    expect(evidence.model).toBe("minimax/h3-highspeed/text-to-video");
    expect(evidence.page.price_inputs).toEqual(["duration"]);
    expect(evidence.page.base_price).toBe(60000);
    expect(evidence.page.min_price).toBe(60000);
    expect(evidence.page.discount_rate).toBe(100);
    expect(evidence.page.formula_shape).toBe("4bf315dbf181df1b");
    expect(PRICING.wavespeed[evidence.model]?.source).toEqual({
      url: "https://wavespeed.ai/models/minimax/h3-highspeed/text-to-video",
      asOf: "2026-12-17",
    });
  });

  it.each(evidence.quotes)(
    "matches the list quote for $case",
    ({ inputs, price, discounted_price }) => {
      expect(discounted_price).toBeCloseTo(price, 9);
      const res = estimate(evidence.model, inputs);
      expect(res.warnings).toEqual([]);
      expect(res.usd).toBeCloseTo(price, 9);
    }
  );

  it("matches every published cell in llms.txt ($0.06/s at 768p, 4-15 s)", () => {
    expect(evidence.llmsPricing).toContain("$0.06 per second");
    expect(evidence.llmsPricing).toContain("$0.30 per run");
    expect(estimate(evidence.model, base).usd).toBeCloseTo(0.3, 9);
    for (let duration = 4; duration <= 15; duration++) {
      const res = estimate(evidence.model, {
        ...base,
        resolution: "768p",
        duration,
      });
      expect(res.warnings, `${duration}s`).toEqual([]);
      expect(res.usd, `${duration}s`).toBeCloseTo(0.06 * duration, 9);
    }
    for (const aspect_ratio of ["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"]) {
      const res = estimate(evidence.model, {
        ...base,
        aspect_ratio,
        resolution: "768p",
        duration: 4,
      });
      expect(res.warnings, aspect_ratio).toEqual([]);
      expect(res.usd, aspect_ratio).toBeCloseTo(0.24, 9);
    }
  });

  it("fails closed on unpublished resolutions or non-numeric duration", () => {
    for (const [label, extra] of [
      ["unpublished 2k resolution", { resolution: "2k" }],
      ["unpublished 480p resolution", { resolution: "480p" }],
      ["unpublished 1080p resolution", { resolution: "1080p" }],
      ["non-number duration", { duration: "5" }],
    ] as const) {
      const res = estimate(evidence.model, { ...base, ...extra });
      expect(res.usd, label).toBe(0);
      expect(res.warnings, label).not.toEqual([]);
    }
  });
});

describe("WaveSpeed MiniMax H3 Lite text-to-video pricing", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/minimax-h3-lite-text-to-video-2026-12-17.json",
      "utf8"
    )
  ) as {
    model: string;
    page: {
      base_price: number;
      min_price: number;
      discount_rate: number;
      price_inputs: string[];
      formula_shape: string;
    };
    llmsPricing: string;
    quotes: {
      case: string;
      inputs: Record<string, unknown>;
      price: number;
      discounted_price: number;
    }[];
  };
  const base = {
    prompt: "A red paper boat drifts across a calm pond at sunrise.",
  };

  it("pins the page metadata and source date", () => {
    expect(evidence.model).toBe("minimax/h3-lite/text-to-video");
    expect(evidence.page.price_inputs).toEqual(["duration", "resolution"]);
    expect(evidence.page.base_price).toBe(40000);
    expect(evidence.page.min_price).toBe(25000);
    expect(evidence.page.discount_rate).toBe(100);
    expect(evidence.page.formula_shape).toBe("a91750340917d168");
    expect(PRICING.wavespeed[evidence.model]?.source).toEqual({
      url: "https://wavespeed.ai/models/minimax/h3-lite/text-to-video",
      asOf: "2026-12-17",
    });
  });

  it.each(evidence.quotes)(
    "matches the list quote for $case",
    ({ inputs, price, discounted_price }) => {
      expect(discounted_price).toBeCloseTo(price, 9);
      const res = estimate(evidence.model, inputs);
      expect(res.warnings).toEqual([]);
      expect(res.usd).toBeCloseTo(price, 9);
    }
  );

  it("matches every published cell in llms.txt ($0.025/s 480p, $0.04/s 768p)", () => {
    expect(evidence.llmsPricing).toContain("| 480p | $0.025 |");
    expect(evidence.llmsPricing).toContain("| 768p | $0.04 |");
    expect(evidence.llmsPricing).toContain(
      "A default request (5 seconds, 768p) costs $0.20 per run."
    );
    expect(estimate(evidence.model, base).usd).toBeCloseTo(0.2, 9);
    for (const [duration, at480p, at768p] of [
      [4, "$0.10", "$0.16"],
      [5, "$0.125", "$0.20"],
      [6, "$0.15", "$0.24"],
      [8, "$0.20", "$0.32"],
      [10, "$0.25", "$0.40"],
      [12, "$0.30", "$0.48"],
      [15, "$0.375", "$0.60"],
    ] as const) {
      expect(evidence.llmsPricing).toContain(
        `| ${duration}s | ${at480p} | ${at768p} |`
      );
      for (const [resolution, cell] of [
        ["480p", at480p],
        ["768p", at768p],
      ] as const) {
        const res = estimate(evidence.model, { ...base, resolution, duration });
        expect(res.warnings, `${resolution} ${duration}s`).toEqual([]);
        expect(res.usd, `${resolution} ${duration}s`).toBeCloseTo(
          Number(cell.slice(1)),
          9
        );
      }
    }
    for (let duration = 4; duration <= 15; duration++) {
      for (const [resolution, rate] of [
        ["480p", 0.025],
        ["768p", 0.04],
      ] as const) {
        const res = estimate(evidence.model, { ...base, resolution, duration });
        expect(res.warnings, `${resolution} ${duration}s`).toEqual([]);
        expect(res.usd, `${resolution} ${duration}s`).toBeCloseTo(
          rate * duration,
          9
        );
      }
    }
    for (const aspect_ratio of ["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"]) {
      const res = estimate(evidence.model, {
        ...base,
        aspect_ratio,
        resolution: "480p",
        duration: 4,
      });
      expect(res.warnings, aspect_ratio).toEqual([]);
      expect(res.usd, aspect_ratio).toBeCloseTo(0.1, 9);
    }
  });

  it("fails closed on unpublished resolutions or non-numeric duration", () => {
    for (const [label, extra] of [
      ["unpublished 2k resolution", { resolution: "2k" }],
      ["unpublished 720p resolution", { resolution: "720p" }],
      ["unpublished 1080p resolution", { resolution: "1080p" }],
      ["non-number duration", { duration: "5" }],
    ] as const) {
      const res = estimate(evidence.model, { ...base, ...extra });
      expect(res.usd, label).toBe(0);
      expect(res.warnings, label).not.toEqual([]);
    }
  });
});

describe("WaveSpeed open-weights MiniMax H3 text-to-video pricing", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/wavespeed-ai-minimax-h3-text-to-video-2026-12-17.json",
      "utf8"
    )
  ) as {
    model: string;
    page: {
      base_price: number;
      min_price: number;
      discount_rate: number;
      price_inputs: string[];
      formula_shape: string;
    };
    llmsPricing: string;
    quotes: {
      case: string;
      inputs: Record<string, unknown>;
      price: number;
      discounted_price: number;
    }[];
    unvalidated: {
      case: string;
      inputs: Record<string, unknown>;
      price: number;
      discounted_price: number;
    }[];
  };
  const base = {
    prompt: "A red paper boat drifts across a calm pond at sunrise.",
  };

  it("pins the page metadata and source date", () => {
    expect(evidence.model).toBe("wavespeed-ai/minimax-h3/text-to-video");
    expect(evidence.page.price_inputs).toEqual(["duration", "resolution"]);
    expect(evidence.page.base_price).toBe(80000);
    expect(evidence.page.min_price).toBe(40000);
    expect(evidence.page.discount_rate).toBe(50);
    expect(evidence.page.formula_shape).toBe("ac7f16e0e99b8326");
    expect(PRICING.wavespeed[evidence.model]?.source).toEqual({
      url: "https://wavespeed.ai/models/wavespeed-ai/minimax-h3/text-to-video",
      asOf: "2026-12-17",
    });
  });

  it.each(evidence.quotes)(
    "matches the list quote for $case",
    ({ inputs, price, discounted_price }) => {
      expect(discounted_price).toBeCloseTo(price * 0.5, 9);
      const res = estimate(evidence.model, inputs);
      expect(res.warnings).toEqual([]);
      expect(res.usd).toBeCloseTo(price, 9);
    }
  );

  it("matches every published cell in llms.txt ($0.04/$0.06/$0.08/$0.16 per second list)", () => {
    const lines = evidence.llmsPricing.split("\n");
    expect(lines).toContain(
      "| Resolution | Price per second | 3s | 5s | 10s | 15s |"
    );
    expect(evidence.llmsPricing).toContain(
      "A run with default settings (768p, 5 s) costs ~~$0.40~~ $0.20 per run."
    );
    expect(estimate(evidence.model, base).usd).toBeCloseTo(0.4, 9);

    let cells = 0;
    for (const [resolution, expectedRate] of [
      ["480p", 0.04],
      ["540p", 0.06],
      ["768p", 0.08],
      ["1080p", 0.16],
    ] as const) {
      const row = lines.find((line) => line.startsWith(`| ${resolution} |`));
      const listPrices = [...(row ?? "").matchAll(/~~\$([\d.]+)~~/g)].map(
        (match) => Number(match[1])
      );
      expect(listPrices, resolution).toHaveLength(5);
      expect(listPrices[0], `${resolution} per second`).toBeCloseTo(
        expectedRate,
        9
      );
      for (const [index, duration] of [3, 5, 10, 15].entries()) {
        const res = estimate(evidence.model, { ...base, resolution, duration });
        expect(res.warnings, `${resolution} ${duration}s`).toEqual([]);
        expect(res.usd, `${resolution} ${duration}s`).toBeCloseTo(
          listPrices[index + 1] ?? NaN,
          9
        );
        cells += 1;
      }
    }
    expect(cells).toBe(16);

    for (let duration = 3; duration <= 15; duration++) {
      for (const [resolution, rate] of [
        ["480p", 0.04],
        ["540p", 0.06],
        ["768p", 0.08],
        ["1080p", 0.16],
      ] as const) {
        const res = estimate(evidence.model, { ...base, resolution, duration });
        expect(res.warnings, `${resolution} ${duration}s`).toEqual([]);
        expect(res.usd, `${resolution} ${duration}s`).toBeCloseTo(
          rate * duration,
          9
        );
      }
    }

    for (const aspect_ratio of [
      "16:9",
      "9:16",
      "1:1",
      "4:3",
      "3:4",
      "21:9",
      "9:21",
    ]) {
      const res = estimate(evidence.model, {
        ...base,
        aspect_ratio,
        resolution: "480p",
        duration: 3,
      });
      expect(res.warnings, aspect_ratio).toEqual([]);
      expect(res.usd, aspect_ratio).toBeCloseTo(0.12, 9);
    }
  });

  it("prices the unvalidated quotes at the catalog defaults they fill in", () => {
    expect(
      evidence.unvalidated.map(({ case: label, price }) => [label, price])
    ).toEqual([
      ["no prompt", 0.12],
      ["empty body", 0.4],
      ["empty prompt", 0.12],
      ["off-enum aspect_ratio 2:1", 0.12],
      ["unknown field image", 0.12],
      ["seed -2", 0.12],
      ["seed 2147483648", 0.12],
      ["seed 1.5", 0.12],
      ["enable_prompt_expansion string true", 0.12],
    ]);
    for (const {
      case: label,
      inputs,
      price,
      discounted_price,
    } of evidence.unvalidated) {
      expect(discounted_price, label).toBeCloseTo(price * 0.5, 9);
      expect(estimate(evidence.model, inputs).usd, label).toBeCloseTo(price, 9);
    }
  });

  it("fails closed on unpublished resolutions or non-numeric duration", () => {
    for (const [label, extra] of [
      ["unpublished 2k resolution", { resolution: "2k" }],
      ["unpublished 720p resolution", { resolution: "720p" }],
      ["non-number duration", { duration: "5" }],
    ] as const) {
      const res = estimate(evidence.model, { ...base, ...extra });
      expect(res.usd, label).toBe(0);
      expect(res.warnings, label).not.toEqual([]);
    }
  });
});

describe("WaveSpeed MiniMax H3 Highspeed reference-to-video pricing", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/minimax-h3-highspeed-reference-to-video-2026-12-17.json",
      "utf8"
    )
  ) as {
    model: string;
    page: {
      base_price: number;
      min_price: number;
      discount_rate: number;
      price_inputs: string[];
      formula_shape: string;
    };
    llmsPricing: string;
    quotes: {
      case: string;
      inputs: Record<string, unknown>;
      inputDurationSeconds?: number;
      price: number;
      discounted_price: number;
    }[];
  };
  const image = "https://example.com/cat.jpg";
  const video = "https://example.com/ref.mp4";
  const base = {
    prompt: "Image 1 is a cat. The cat slowly blinks.",
    reference_images: [image],
  };

  it("pins the page metadata and source date", () => {
    expect(evidence.model).toBe("minimax/h3-highspeed/reference-to-video");
    expect(evidence.page.price_inputs).toEqual([
      "duration",
      "reference_images",
      "reference_videos",
    ]);
    expect(evidence.page.base_price).toBe(60000);
    expect(evidence.page.min_price).toBe(60000);
    expect(evidence.page.discount_rate).toBe(100);
    expect(evidence.page.formula_shape).toBe("c4780e2e9aaa55fb");
    expect(PRICING.wavespeed[evidence.model]?.source).toEqual({
      url: "https://wavespeed.ai/models/minimax/h3-highspeed/reference-to-video",
      asOf: "2026-12-17",
    });
  });

  it.each(evidence.quotes)(
    "matches the list quote for $case",
    ({ inputs, inputDurationSeconds, price, discounted_price }) => {
      expect(discounted_price).toBeCloseTo(price, 9);
      const res = estimate(
        evidence.model,
        inputs,
        inputDurationSeconds === undefined
          ? undefined
          : { inputDurationSeconds }
      );
      expect(res.warnings).toEqual([]);
      expect(res.usd).toBeCloseTo(price, 9);
    }
  );

  it("matches every published cell in llms.txt", () => {
    expect(evidence.llmsPricing).toContain("$0.30 per run");
    expect(evidence.llmsPricing).toContain(
      "Each additional reference image (6th and beyond) | $0.03"
    );
    // Rows: output seconds; columns: no reference video, then reference
    // videos of 2 s or less, 5 s, 10 s and 15 s or more (up to five images).
    const table: [number, (number | undefined)[], number[]][] = [
      [4, [undefined, 1.5, 5, 10, 20], [0.24, 0.36, 0.54, 0.84, 1.14]],
      [5, [undefined, 1.5, 5, 10, 20], [0.3, 0.42, 0.6, 0.9, 1.2]],
      [10, [undefined, 1.5, 5, 10, 20], [0.6, 0.72, 0.9, 1.2, 1.5]],
      [15, [undefined, 1.5, 5, 10, 20], [0.9, 1.02, 1.2, 1.5, 1.8]],
    ];
    for (const [duration, references, prices] of table) {
      references.forEach((seconds, i) => {
        const cell = `$${prices[i]?.toFixed(2)}`;
        expect(evidence.llmsPricing).toContain(cell);
        const res = estimate(
          evidence.model,
          seconds === undefined
            ? { ...base, reference_images: Array(5).fill(image), duration }
            : { ...base, reference_videos: [video], duration },
          seconds === undefined ? undefined : { inputDurationSeconds: seconds }
        );
        expect(res.warnings, `${duration}s/${seconds}`).toEqual([]);
        expect(res.usd, `${duration}s/${seconds}`).toBeCloseTo(
          prices[i] ?? Number.NaN,
          9
        );
      });
    }
    // "a 10 s video with 6 reference images and a 10 s reference video
    // costs $1.23."
    expect(
      estimate(
        evidence.model,
        {
          ...base,
          reference_images: Array(6).fill(image),
          reference_videos: [video],
          duration: 10,
        },
        { inputDurationSeconds: 10 }
      ).usd
    ).toBeCloseTo(1.23, 9);
    expect(estimate(evidence.model, base).usd).toBeCloseTo(0.3, 9);
  });

  it("fails closed on unpublished inputs or a missing reference length", () => {
    for (const [label, payload] of [
      ["unpublished 1080p resolution", { ...base, resolution: "1080p" }],
      ["unpublished 480p resolution", { ...base, resolution: "480p" }],
      ["non-number duration", { ...base, duration: "5" }],
      ["non-array reference_images", { ...base, reference_images: image }],
      [
        "reference video without its length",
        { ...base, reference_videos: [video] },
      ],
    ] as const) {
      const res = estimate(evidence.model, payload);
      expect(res.usd, label).toBe(0);
      expect(res.warnings, label).not.toEqual([]);
    }
    expect(
      estimate(evidence.model, {
        ...base,
        reference_videos: [video],
      }).warnings.join(" ")
    ).toContain("costHints.inputDurationSeconds");
  });
});

describe("WaveSpeed MiniMax H3 Lite reference-to-video pricing", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/minimax-h3-lite-reference-to-video-2026-12-17.json",
      "utf8"
    )
  ) as {
    model: string;
    page: {
      base_price: number;
      min_price: number;
      discount_rate: number;
      price_inputs: string[];
      formula_shape: string;
    };
    llmsPricing: string;
    quotes: {
      case: string;
      inputs: Record<string, unknown>;
      inputDurationSeconds?: number;
      price: number;
      discounted_price: number;
    }[];
  };
  const image = "https://example.com/cat.jpg";
  const video = "https://example.com/ref.mp4";
  const base = {
    prompt: "Image 1 is a cat. The cat slowly blinks.",
    reference_images: [image],
  };

  it("pins the page metadata and source date", () => {
    expect(evidence.model).toBe("minimax/h3-lite/reference-to-video");
    expect(evidence.page.price_inputs).toEqual([
      "duration",
      "reference_images",
      "reference_videos",
      "resolution",
    ]);
    expect(evidence.page.base_price).toBe(40000);
    expect(evidence.page.min_price).toBe(25000);
    expect(evidence.page.discount_rate).toBe(100);
    expect(evidence.page.formula_shape).toBe("018a59e408054cdc");
    expect(PRICING.wavespeed[evidence.model]?.source).toEqual({
      url: "https://wavespeed.ai/models/minimax/h3-lite/reference-to-video",
      asOf: "2026-12-17",
    });
  });

  it.each(evidence.quotes)(
    "matches the list quote for $case",
    ({ inputs, inputDurationSeconds, price, discounted_price }) => {
      expect(discounted_price).toBeCloseTo(price, 9);
      const res = estimate(
        evidence.model,
        inputs,
        inputDurationSeconds === undefined
          ? undefined
          : { inputDurationSeconds }
      );
      expect(res.warnings).toEqual([]);
      expect(res.usd).toBeCloseTo(price, 9);
    }
  );

  it("matches every published cell in llms.txt", () => {
    expect(evidence.llmsPricing).toContain("| 480p | $0.025 |");
    expect(evidence.llmsPricing).toContain("| 768p | $0.04 |");
    expect(evidence.llmsPricing).toContain("$0.20 per run");
    expect(evidence.llmsPricing).toContain(
      "Each additional reference image (6 reference images minus 5 reference images) | $0.02"
    );
    // Table 1: reference images only (no reference video) across 5, 10, 15 s.
    const noRefTable: [string, [number, number, string][]][] = [
      [
        "480p",
        [
          [5, 0.125, "$0.125"],
          [10, 0.25, "$0.25"],
          [15, 0.375, "$0.375"],
        ],
      ],
      [
        "768p",
        [
          [5, 0.2, "$0.20"],
          [10, 0.4, "$0.40"],
          [15, 0.6, "$0.60"],
        ],
      ],
    ];
    for (const [resolution, cells] of noRefTable) {
      for (const [duration, expected, cell] of cells) {
        expect(evidence.llmsPricing).toContain(cell);
        const res = estimate(evidence.model, {
          ...base,
          reference_images: Array(5).fill(image),
          resolution,
          duration,
        });
        expect(res.warnings, `${resolution}/${duration}s`).toEqual([]);
        expect(res.usd, `${resolution}/${duration}s`).toBeCloseTo(expected, 9);
      }
    }
    // Table 2: 5 s requested duration + one reference video (2, 5, 10, 15 s).
    const refVideoTable: [string, [number, number, string][]][] = [
      [
        "480p",
        [
          [1.5, 0.175, "$0.175"],
          [5, 0.25, "$0.25"],
          [10, 0.375, "$0.375"],
          [20, 0.5, "$0.50"],
        ],
      ],
      [
        "768p",
        [
          [1.5, 0.28, "$0.28"],
          [5, 0.4, "$0.40"],
          [10, 0.6, "$0.60"],
          [20, 0.8, "$0.80"],
        ],
      ],
    ];
    for (const [resolution, cells] of refVideoTable) {
      for (const [refSeconds, expected, cell] of cells) {
        expect(evidence.llmsPricing).toContain(cell);
        const res = estimate(
          evidence.model,
          { ...base, reference_videos: [video], resolution, duration: 5 },
          { inputDurationSeconds: refSeconds }
        );
        expect(res.warnings, `${resolution}/ref=${refSeconds}s`).toEqual([]);
        expect(res.usd, `${resolution}/ref=${refSeconds}s`).toBeCloseTo(
          expected,
          9
        );
      }
    }
    // Default settings (768p, 5 s, up to five images) = $0.20; 6 images adds $0.02 at both resolutions.
    expect(estimate(evidence.model, base).usd).toBeCloseTo(0.2, 9);
    expect(
      estimate(evidence.model, {
        ...base,
        reference_images: Array(6).fill(image),
        resolution: "480p",
        duration: 4,
      }).usd
    ).toBeCloseTo(0.12, 9);
    expect(
      estimate(evidence.model, {
        ...base,
        reference_images: Array(6).fill(image),
        resolution: "768p",
        duration: 4,
      }).usd
    ).toBeCloseTo(0.18, 9);
  });

  it("fails closed on unpublished inputs or a missing reference length", () => {
    for (const [label, payload] of [
      ["unpublished 1080p resolution", { ...base, resolution: "1080p" }],
      ["unpublished 720p resolution", { ...base, resolution: "720p" }],
      ["unpublished 540p resolution", { ...base, resolution: "540p" }],
      ["non-number duration", { ...base, duration: "5" }],
      ["non-array reference_images", { ...base, reference_images: image }],
      [
        "reference video without its length",
        { ...base, reference_videos: [video] },
      ],
    ] as const) {
      const res = estimate(evidence.model, payload);
      expect(res.usd, label).toBe(0);
      expect(res.warnings, label).not.toEqual([]);
    }
    expect(
      estimate(evidence.model, {
        ...base,
        reference_videos: [video],
      }).warnings.join(" ")
    ).toContain("costHints.inputDurationSeconds");
  });
});

describe("WaveSpeed MiniMax H3 Singularity reference-to-video pricing", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/wavespeed-ai-minimax-h3-singularity-reference-to-video-2026-12-17.json",
      "utf8"
    )
  ) as {
    model: string;
    page: {
      base_price: number;
      min_price: number;
      discount_rate: number;
      price_inputs: string[];
      formula_shape: string;
    };
    llmsPricing: string;
    quotes: {
      case: string;
      inputs: Record<string, unknown>;
      inputDurationSeconds?: number;
      price: number;
      discounted_price: number;
    }[];
    unvalidated: {
      case: string;
      inputs: Record<string, unknown>;
      price: number;
      discounted_price: number;
    }[];
  };
  const image = "https://example.com/cat.jpg";
  const audio = "https://example.com/ref.mp3";
  const video = "https://example.com/ref.mp4";
  const base = {
    prompt: "Picture 1 is a cat. The cat slowly blinks.",
    reference_images: [image],
  };

  it("pins the page metadata and source date", () => {
    expect(evidence.model).toBe(
      "wavespeed-ai/minimax-h3-singularity/reference-to-video"
    );
    expect(evidence.page.price_inputs).toEqual([
      "duration",
      "reference_audios",
      "reference_images",
      "reference_videos",
      "resolution",
    ]);
    expect(evidence.page.base_price).toBe(300000);
    expect(evidence.page.min_price).toBe(50000);
    expect(evidence.page.discount_rate).toBe(50);
    expect(evidence.page.formula_shape).toBe("73613d68d23ba0ed");
    expect(PRICING.wavespeed[evidence.model]?.source).toEqual({
      url: "https://wavespeed.ai/models/wavespeed-ai/minimax-h3-singularity/reference-to-video",
      asOf: "2026-12-17",
    });
  });

  it.each(evidence.quotes)(
    "matches the list quote for $case",
    ({ inputs, inputDurationSeconds, price, discounted_price }) => {
      expect(discounted_price).toBeCloseTo(price / 2, 9);
      const res = estimate(
        evidence.model,
        inputs,
        inputDurationSeconds === undefined
          ? undefined
          : { inputDurationSeconds }
      );
      expect(res.warnings).toEqual([]);
      expect(res.usd).toBeCloseTo(price, 9);
    }
  );

  it("prices the requests the quote priced without checking alike", () => {
    // The quote priced a request with no reference (the field docs require
    // one), audio alone, empty lists, an empty body and an off-list aspect
    // ratio the same way the estimator does: output seconds plus 0.02 USD per
    // image or audio clip.
    expect(evidence.unvalidated).toHaveLength(9);
    for (const quote of evidence.unvalidated) {
      const res = estimate(evidence.model, quote.inputs);
      expect(res.warnings, quote.case).toEqual([]);
      expect(res.usd, quote.case).toBeCloseTo(quote.price, 9);
    }
  });

  it("matches every published cell in llms.txt", () => {
    // Output video: 3, 5, 10 and 15 s, plus the per-second rate.
    const outputTable: [string, [number, string][]][] = [
      [
        "480p",
        [
          [3, "~~$0.15~~"],
          [5, "~~$0.25~~"],
          [10, "~~$0.50~~"],
          [15, "~~$0.75~~"],
          [1, "~~$0.05~~"],
        ],
      ],
      [
        "540p",
        [
          [3, "~~$0.225~~"],
          [5, "~~$0.375~~"],
          [10, "~~$0.75~~"],
          [15, "~~$1.125~~"],
          [1, "~~$0.075~~"],
        ],
      ],
      [
        "768p",
        [
          [3, "~~$0.30~~"],
          [5, "~~$0.50~~"],
          [10, "~~$1.00~~"],
          [15, "~~$1.50~~"],
          [1, "~~$0.10~~"],
        ],
      ],
      [
        "1080p",
        [
          [3, "~~$0.60~~"],
          [5, "~~$1.00~~"],
          [10, "~~$2.00~~"],
          [15, "~~$3.00~~"],
          [1, "~~$0.20~~"],
        ],
      ],
    ];
    for (const [resolution, cells] of outputTable) {
      const row = evidence.llmsPricing
        .split("\n")
        .find((line) => line.startsWith(`| ${resolution} | ~~$`));
      for (const [seconds, cell] of cells) {
        expect(row, resolution).toContain(cell);
        const usd = Number(cell.slice(3, -2));
        // Output only: no references (the default-settings example). The
        // per-second column is pinned through 3 s divided by 3.
        const duration = seconds === 1 ? 3 : seconds;
        const res = estimate(evidence.model, {
          prompt: base.prompt,
          resolution,
          duration,
        });
        expect(res.warnings, `${resolution}/${seconds}s`).toEqual([]);
        expect(
          res.usd / (seconds === 1 ? 3 : 1),
          `${resolution}/${seconds}s`
        ).toBeCloseTo(usd, 9);
      }
    }
    // Reference video at 5, 10 and 15 s on top of a 3 s output.
    const refTable: [string, number, [number, string][]][] = [
      [
        "480p",
        0.05,
        [
          [5, "~~$0.25~~"],
          [10, "~~$0.50~~"],
          [15, "~~$0.75~~"],
        ],
      ],
      [
        "540p",
        0.075,
        [
          [5, "~~$0.375~~"],
          [10, "~~$0.75~~"],
          [15, "~~$1.125~~"],
        ],
      ],
      [
        "768p",
        0.1,
        [
          [5, "~~$0.50~~"],
          [10, "~~$1.00~~"],
          [15, "~~$1.50~~"],
        ],
      ],
      [
        "1080p",
        0.2,
        [
          [5, "~~$1.00~~"],
          [10, "~~$2.00~~"],
          [15, "~~$3.00~~"],
        ],
      ],
    ];
    const refSection = evidence.llmsPricing.slice(
      evidence.llmsPricing.indexOf("### Pricing: references")
    );
    for (const [resolution, rate, cells] of refTable) {
      const row = refSection
        .split("\n")
        .find((line) => line.startsWith(`| ${resolution} | ~~$`));
      for (const [seconds, cell] of cells) {
        expect(row, resolution).toContain(cell);
        const res = estimate(
          evidence.model,
          {
            prompt: base.prompt,
            reference_videos: [video],
            resolution,
            duration: 3,
          },
          { inputDurationSeconds: seconds }
        );
        expect(res.warnings, `${resolution}/ref=${seconds}s`).toEqual([]);
        expect(res.usd, `${resolution}/ref=${seconds}s`).toBeCloseTo(
          3 * rate + Number(cell.slice(3, -2)),
          9
        );
      }
    }
    expect(evidence.llmsPricing).toContain(
      "Each reference image adds ~~$0.02~~ $0.01, and each standalone reference audio adds ~~$0.02~~ $0.01."
    );
    expect(evidence.llmsPricing).toContain(
      "Total reference-video duration is capped at `15` seconds for billing and rounded up to the next whole second."
    );
    // Default settings (768p, 5 s, no references) = $0.50.
    expect(evidence.llmsPricing).toContain(
      "A request with default settings (768p, 5 s, no references) costs ~~$0.50~~ $0.25 per run."
    );
    expect(estimate(evidence.model, { prompt: base.prompt }).usd).toBeCloseTo(
      0.5,
      9
    );
    // Worked example: 10 s at 768p, two images and one 5 s reference video.
    expect(evidence.llmsPricing).toContain("**~~$1.54~~ $0.77**");
    expect(
      estimate(
        evidence.model,
        {
          ...base,
          reference_images: [image, image],
          reference_videos: [video],
          resolution: "768p",
          duration: 10,
        },
        { inputDurationSeconds: 5 }
      ).usd
    ).toBeCloseTo(1.54, 9);
    // Images and audio clips bill by count at every resolution.
    expect(
      estimate(evidence.model, {
        ...base,
        reference_audios: [audio, audio, audio],
        resolution: "1080p",
        duration: 3,
      }).usd
    ).toBeCloseTo(0.68, 9);
  });

  it("bills reference footage with no minimum, rounded up and capped at 15 s", () => {
    const at = (inputDurationSeconds: number) =>
      estimate(
        evidence.model,
        {
          prompt: base.prompt,
          reference_videos: [video],
          resolution: "480p",
          duration: 3,
        },
        { inputDurationSeconds }
      ).usd;
    // 0.4 s rounds up to 1 s (a 2 s minimum would bill 0.25 USD).
    expect(at(0.4)).toBeCloseTo(0.2, 9);
    expect(at(1.2)).toBeCloseTo(0.25, 9);
    expect(at(13.1)).toBeCloseTo(0.85, 9);
    expect(at(24.12)).toBeCloseTo(0.9, 9);
  });

  it("fails closed on unpublished inputs or a missing reference length", () => {
    for (const [label, payload] of [
      ["unpublished 720p resolution", { ...base, resolution: "720p" }],
      ["unpublished 2k resolution", { ...base, resolution: "2k" }],
      ["non-number duration", { ...base, duration: "5" }],
      ["non-array reference_images", { ...base, reference_images: image }],
      ["non-array reference_audios", { ...base, reference_audios: audio }],
      [
        "reference video without its length",
        { ...base, reference_videos: [video] },
      ],
    ] as const) {
      const res = estimate(evidence.model, payload);
      expect(res.usd, label).toBe(0);
      expect(res.warnings, label).not.toEqual([]);
    }
    expect(
      estimate(evidence.model, {
        ...base,
        reference_videos: [video],
      }).warnings.join(" ")
    ).toContain("costHints.inputDurationSeconds");
  });
});

describe("WaveSpeed MiniMax H3 Open Weights reference-to-video pricing", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/wavespeed-ai-minimax-h3-reference-to-video-2026-12-17.json",
      "utf8"
    )
  ) as {
    model: string;
    page: {
      base_price: number;
      min_price: number;
      discount_rate: number;
      price_inputs: string[];
      formula_shape: string;
    };
    llmsPricing: string;
    quotes: {
      case: string;
      inputs: Record<string, unknown>;
      inputDurationSeconds?: number;
      price: number;
      discounted_price: number;
    }[];
    unvalidated: {
      case: string;
      inputs: Record<string, unknown>;
      price: number;
      discounted_price: number;
    }[];
  };
  const image = "https://example.com/cat.jpg";
  const audio = "https://example.com/ref.mp3";
  const video = "https://example.com/ref.mp4";
  const base = {
    prompt: "Picture 1 is a cat. The cat slowly blinks.",
    reference_images: [image],
  };

  it("pins the page metadata and source date", () => {
    expect(evidence.model).toBe("wavespeed-ai/minimax-h3/reference-to-video");
    expect(evidence.page.price_inputs).toEqual([
      "duration",
      "reference_audios",
      "reference_images",
      "reference_videos",
      "resolution",
    ]);
    expect(evidence.page.base_price).toBe(300000);
    expect(evidence.page.min_price).toBe(50000);
    expect(evidence.page.discount_rate).toBe(50);
    expect(evidence.page.formula_shape).toBe("73613d68d23ba0ed");
    expect(PRICING.wavespeed[evidence.model]?.source).toEqual({
      url: "https://wavespeed.ai/models/wavespeed-ai/minimax-h3/reference-to-video",
      asOf: "2026-12-17",
    });
  });

  it.each(evidence.quotes)(
    "matches the list quote for $case",
    ({ inputs, inputDurationSeconds, price, discounted_price }) => {
      expect(discounted_price).toBeCloseTo(price / 2, 9);
      const res = estimate(
        evidence.model,
        inputs,
        inputDurationSeconds === undefined
          ? undefined
          : { inputDurationSeconds }
      );
      expect(res.warnings).toEqual([]);
      expect(res.usd).toBeCloseTo(price, 9);
    }
  );

  it("prices the requests the quote priced without checking alike", () => {
    // The quote priced a request with no reference (the field docs require
    // one), audio alone, empty lists, an empty body and an off-list aspect
    // ratio the same way the estimator does: output seconds plus 0.02 USD per
    // image or audio clip.
    expect(evidence.unvalidated).toHaveLength(9);
    for (const quote of evidence.unvalidated) {
      const res = estimate(evidence.model, quote.inputs);
      expect(res.warnings, quote.case).toEqual([]);
      expect(res.usd, quote.case).toBeCloseTo(quote.price, 9);
    }
  });

  it("matches every published cell in llms.txt", () => {
    // Output video: 3, 5, 10 and 15 s, plus the per-second rate.
    const outputTable: [string, [number, string][]][] = [
      [
        "480p",
        [
          [3, "~~$0.15~~"],
          [5, "~~$0.25~~"],
          [10, "~~$0.50~~"],
          [15, "~~$0.75~~"],
          [1, "~~$0.05~~"],
        ],
      ],
      [
        "540p",
        [
          [3, "~~$0.225~~"],
          [5, "~~$0.375~~"],
          [10, "~~$0.75~~"],
          [15, "~~$1.125~~"],
          [1, "~~$0.075~~"],
        ],
      ],
      [
        "768p",
        [
          [3, "~~$0.30~~"],
          [5, "~~$0.50~~"],
          [10, "~~$1.00~~"],
          [15, "~~$1.50~~"],
          [1, "~~$0.10~~"],
        ],
      ],
      [
        "1080p",
        [
          [3, "~~$0.60~~"],
          [5, "~~$1.00~~"],
          [10, "~~$2.00~~"],
          [15, "~~$3.00~~"],
          [1, "~~$0.20~~"],
        ],
      ],
    ];
    for (const [resolution, cells] of outputTable) {
      const row = evidence.llmsPricing
        .split("\n")
        .find((line) => line.startsWith(`| ${resolution} | ~~$`));
      for (const [seconds, cell] of cells) {
        expect(row, resolution).toContain(cell);
        const usd = Number(cell.slice(3, -2));
        // Output only: no references. The per-second column is pinned through
        // 3 s divided by 3.
        const duration = seconds === 1 ? 3 : seconds;
        const res = estimate(evidence.model, {
          prompt: base.prompt,
          resolution,
          duration,
        });
        expect(res.warnings, `${resolution}/${seconds}s`).toEqual([]);
        expect(
          res.usd / (seconds === 1 ? 3 : 1),
          `${resolution}/${seconds}s`
        ).toBeCloseTo(usd, 9);
      }
    }
    // Reference video per-second table (1 s and 2 s minus 1 s) on top of 3 s.
    const refTable: [string, number, string][] = [
      ["480p", 0.05, "~~$0.05~~"],
      ["540p", 0.075, "~~$0.075~~"],
      ["768p", 0.1, "~~$0.10~~"],
      ["1080p", 0.2, "~~$0.20~~"],
    ];
    const refSection = evidence.llmsPricing.slice(
      evidence.llmsPricing.indexOf("**Reference video**")
    );
    for (const [resolution, rate, cell] of refTable) {
      const row = refSection
        .split("\n")
        .find((line) => line.startsWith(`| ${resolution} | ~~$`));
      expect(row, resolution).toContain(cell);
      const oneSec = estimate(
        evidence.model,
        {
          prompt: base.prompt,
          reference_videos: [video],
          resolution,
          duration: 3,
        },
        { inputDurationSeconds: 1 }
      );
      const twoSec = estimate(
        evidence.model,
        {
          prompt: base.prompt,
          reference_videos: [video],
          resolution,
          duration: 3,
        },
        { inputDurationSeconds: 2 }
      );
      expect(oneSec.warnings, `${resolution}/ref=1s`).toEqual([]);
      expect(twoSec.warnings, `${resolution}/ref=2s`).toEqual([]);
      expect(oneSec.usd, `${resolution}/ref=1s`).toBeCloseTo(4 * rate, 9);
      expect(twoSec.usd - oneSec.usd, `${resolution}/ref=2s-1s`).toBeCloseTo(
        Number(cell.slice(3, -2)),
        9
      );
    }
    expect(evidence.llmsPricing).toContain(
      "| Each additional reference image (`reference_images.count=2` minus `reference_images.count=1`) | ~~$0.02~~ $0.01 |"
    );
    expect(evidence.llmsPricing).toContain(
      "| Each additional reference audio (`reference_audios.count=2` minus `reference_audios.count=1`) | ~~$0.02~~ $0.01 |"
    );
    expect(evidence.llmsPricing).toContain(
      "rounded up to whole seconds and counted up to 15 seconds in total"
    );
    // Default settings (768p, 5 s, no references) = $0.50.
    expect(evidence.llmsPricing).toContain(
      "Default settings (768p, 5 s) cost ~~$0.50~~ $0.25 per run."
    );
    expect(estimate(evidence.model, { prompt: base.prompt }).usd).toBeCloseTo(
      0.5,
      9
    );
    // Worked example: 10 s at 480p, two images and one 5 s reference video.
    expect(evidence.llmsPricing).toContain("costs ~~$0.79~~ $0.395.");
    expect(
      estimate(
        evidence.model,
        {
          ...base,
          reference_images: [image, image],
          reference_videos: [video],
          resolution: "480p",
          duration: 10,
        },
        { inputDurationSeconds: 5 }
      ).usd
    ).toBeCloseTo(0.79, 9);
    // Images and audio clips bill by count at every resolution.
    expect(
      estimate(evidence.model, {
        ...base,
        reference_audios: [audio, audio, audio],
        resolution: "1080p",
        duration: 3,
      }).usd
    ).toBeCloseTo(0.68, 9);
  });

  it("bills reference footage with no minimum, rounded up and capped at 15 s", () => {
    const at = (inputDurationSeconds: number) =>
      estimate(
        evidence.model,
        {
          prompt: base.prompt,
          reference_videos: [video],
          resolution: "480p",
          duration: 3,
        },
        { inputDurationSeconds }
      ).usd;
    // 0.4 s rounds up to 1 s (a 2 s minimum would bill 0.25 USD).
    expect(at(0.4)).toBeCloseTo(0.2, 9);
    expect(at(1.2)).toBeCloseTo(0.25, 9);
    expect(at(13.1)).toBeCloseTo(0.85, 9);
    expect(at(24.12)).toBeCloseTo(0.9, 9);
  });

  it("fails closed on unpublished inputs or a missing reference length", () => {
    for (const [label, payload] of [
      ["unpublished 720p resolution", { ...base, resolution: "720p" }],
      ["unpublished 2k resolution", { ...base, resolution: "2k" }],
      ["non-number duration", { ...base, duration: "5" }],
      ["non-array reference_images", { ...base, reference_images: image }],
      ["non-array reference_audios", { ...base, reference_audios: audio }],
      [
        "reference video without its length",
        { ...base, reference_videos: [video] },
      ],
    ] as const) {
      const res = estimate(evidence.model, payload);
      expect(res.usd, label).toBe(0);
      expect(res.warnings, label).not.toEqual([]);
    }
    expect(
      estimate(evidence.model, {
        ...base,
        reference_videos: [video],
      }).warnings.join(" ")
    ).toContain("costHints.inputDurationSeconds");
  });
});

describe("WaveSpeed Seedance 2.5 Flash Spicy image-to-video pricing", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/bytedance-seedance-2.5-flash-image-to-video-spicy-2026-12-17.json",
      "utf8"
    )
  ) as {
    model: string;
    page: {
      base_price: number;
      min_price: number;
      formula_shape: string;
      price_inputs: string[];
      discount_rate: number;
    };
    llmsPricing: string;
    quotes: {
      case: string;
      inputs: Record<string, unknown>;
      price: number;
      discounted_price: number;
    }[];
    unvalidated: {
      case: string;
      inputs: Record<string, unknown>;
      price: number;
      discounted_price: number;
    }[];
  };

  it.each(evidence.quotes)(
    "matches the list quote for $case",
    ({ inputs, price, discounted_price }) => {
      expect(discounted_price).toBeCloseTo(
        price * (evidence.page.discount_rate / 100),
        9
      );
      const result = estimate(evidence.model, inputs);
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
    }
  );

  it("matches the Seedance 2.5 Flash 480p and 720p rates at 90% payable discount", () => {
    expect(evidence.page.discount_rate).toBe(90);
    expect(evidence.page.base_price).toBe(240000);
    expect(evidence.page.min_price).toBe(120000);
    expect(evidence.page.price_inputs).toEqual(["duration", "resolution"]);
    for (const resolution of ["480p", "720p"]) {
      for (const duration of [4, 5, 10, 30]) {
        expect(
          estimate(evidence.model, { resolution, duration }).usd,
          `${resolution} ${duration} s`
        ).toBeCloseTo(
          estimate("bytedance/seedance-2.5-flash/image-to-video", {
            resolution,
            duration,
          }).usd,
          9
        );
      }
    }
  });

  it("matches every list price cell in the llms.txt table", () => {
    const lines = evidence.llmsPricing.split("\n");
    expect(lines).toContain(
      "| Resolution | 4 seconds | 5 seconds | 10 seconds | 30 seconds |"
    );
    let cells = 0;
    for (const resolution of ["480p", "720p"]) {
      const perSecRow = lines.find(
        (line) => line.startsWith(`| ${resolution} |`) && line.includes("~~$")
      );
      const perSecList = Number(
        (perSecRow ?? "").match(/~~\$([\d.]+)~~/)?.[1] ?? NaN
      );
      expect(
        estimate(evidence.model, { resolution, duration: 10 }).usd / 10,
        `${resolution} per second`
      ).toBeCloseTo(perSecList, 9);
      cells += 1;

      const totalRow = lines.find(
        (line) =>
          line.startsWith(`| ${resolution} |`) && line.split("|").length === 7
      );
      const listTotals = [...(totalRow ?? "").matchAll(/~~\$([\d.]+)~~/g)].map(
        (match) => Number(match[1])
      );
      for (const [index, duration] of [4, 5, 10, 30].entries()) {
        expect(
          estimate(evidence.model, { resolution, duration }).usd,
          `${resolution} ${duration} s`
        ).toBeCloseTo(listTotals[index] ?? NaN, 9);
        cells += 1;
      }
    }
    expect(cells).toBe(10);
  });

  it("prices an empty body at the catalog defaults, as the quote did", () => {
    const empty = evidence.unvalidated.find(
      ({ case: label }) => label === "empty body"
    );
    expect(empty?.price).toBe(1.2);
    expect(estimate(evidence.model, {}).usd).toBeCloseTo(1.2, 9);
  });

  it("fails closed on invalid duration or unsupported resolution", () => {
    for (const [label, params] of [
      ["non-numeric duration", { duration: "5" }],
      ["unpublished 1080p resolution", { resolution: "1080p", duration: 4 }],
      ["unpublished 4k resolution", { resolution: "4k", duration: 4 }],
      ["non-string resolution", { resolution: 720, duration: 4 }],
    ] as const) {
      const result = estimate(evidence.model, params);
      expect(result.usd, label).toBe(0);
      expect(result.warnings, label).not.toEqual([]);
    }
  });
});

describe("WaveSpeed Seedance 2.5 Flash Turbo image-to-video pricing", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/bytedance-seedance-2.5-flash-image-to-video-turbo-2026-12-17.json",
      "utf8"
    )
  ) as {
    model: string;
    page: {
      base_price: number;
      min_price: number;
      formula_shape: string;
      price_inputs: string[];
      discount_rate: number;
    };
    llmsPricing: string;
    quotes: {
      case: string;
      inputs: Record<string, unknown>;
      price: number;
      discounted_price: number;
    }[];
    unvalidated: {
      case: string;
      inputs: Record<string, unknown>;
      price: number;
      discounted_price: number;
    }[];
  };

  it.each(evidence.quotes)(
    "matches the list quote for $case",
    ({ inputs, price, discounted_price }) => {
      expect(discounted_price).toBeCloseTo(
        price * (evidence.page.discount_rate / 100),
        9
      );
      const result = estimate(evidence.model, inputs);
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
    }
  );

  it("pins the page record: 0.14 USD/s base at 90% payable", () => {
    expect(evidence.page.discount_rate).toBe(90);
    expect(evidence.page.base_price).toBe(140000);
    expect(evidence.page.min_price).toBe(140000);
    expect(evidence.page.formula_shape).toBe("5c63a729a79a6cbc");
    expect(evidence.page.price_inputs).toEqual(["duration", "resolution"]);
    expect(
      estimate(evidence.model, { resolution: "720p", duration: 10 }).usd / 10
    ).toBeCloseTo(evidence.page.base_price / 1_000_000, 9);
  });

  it("matches every list price cell in the llms.txt tables", () => {
    const lines = evidence.llmsPricing.split("\n");
    expect(lines).toContain(
      "| Resolution | 4 seconds | 5 seconds (default duration) | 10 seconds | 30 seconds |"
    );
    let cells = 0;
    for (const resolution of ["720p", "1080p"]) {
      const perSecRow = lines.find(
        (line) =>
          line.startsWith(`| ${resolution} |`) && line.split("|").length === 4
      );
      const perSecList = Number(
        (perSecRow ?? "").match(/~~\$([\d.]+)~~/)?.[1] ?? NaN
      );
      expect(
        estimate(evidence.model, { resolution, duration: 10 }).usd / 10,
        `${resolution} per second`
      ).toBeCloseTo(perSecList, 9);
      cells += 1;

      const totalRow = lines.find(
        (line) =>
          line.startsWith(`| ${resolution} |`) && line.split("|").length === 7
      );
      const listTotals = [...(totalRow ?? "").matchAll(/~~\$([\d.]+)~~/g)].map(
        (match) => Number(match[1])
      );
      for (const [index, duration] of [4, 5, 10, 30].entries()) {
        expect(
          estimate(evidence.model, { resolution, duration }).usd,
          `${resolution} ${duration} s`
        ).toBeCloseTo(listTotals[index] ?? NaN, 9);
        cells += 1;
      }
    }
    expect(cells).toBe(10);
    expect(lines).toContain(
      "A request with default settings (720p, 5 seconds) costs ~~$0.70~~ $0.63 per run."
    );
  });

  it("prices an empty body at the catalog defaults, as the quote did", () => {
    const empty = evidence.unvalidated.find(
      ({ case: label }) => label === "empty body"
    );
    expect(empty?.price).toBe(0.7);
    expect(estimate(evidence.model, {}).usd).toBeCloseTo(0.7, 9);
  });

  it("fails closed on invalid duration or unsupported resolution", () => {
    for (const [label, params] of [
      ["non-numeric duration", { duration: "5" }],
      ["unpublished 480p resolution", { resolution: "480p", duration: 4 }],
      ["unpublished 4k resolution", { resolution: "4k", duration: 4 }],
      ["non-string resolution", { resolution: 720, duration: 4 }],
    ] as const) {
      const result = estimate(evidence.model, params);
      expect(result.usd, label).toBe(0);
      expect(result.warnings, label).not.toEqual([]);
    }
  });
});

describe("WaveSpeed Muse Video 2 text-to-video pricing", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/meta-muse-video-2-text-to-video-2026-12-18.json",
      "utf8"
    )
  ) as {
    model: string;
    llmsPricing: string;
    page: { price_inputs: string[]; discount_rate: number; base_price: number };
    quotes: { case: string; inputs: Record<string, unknown>; price: number }[];
    unvalidated: {
      case: string;
      inputs: Record<string, unknown>;
      price: number;
    }[];
  };

  it.each(evidence.quotes)(
    "matches the list quote for $case",
    ({ inputs, price }) => {
      const result = estimate(evidence.model, inputs);
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
    }
  );

  it("bills only the duration, with no promotion", () => {
    expect(evidence.page.price_inputs).toEqual(["duration"]);
    expect(evidence.page.discount_rate).toBe(100);
    expect(evidence.page.base_price).toBe(80000);
  });

  it("matches every list price in the llms.txt table", () => {
    const lines = evidence.llmsPricing.split("\n");
    expect(lines).toContain("| Per second | 5 s | 10 s | 20 s | 30 s |");
    const row = lines.find((line) => line.startsWith("| $"));
    const cells = [...(row ?? "").matchAll(/\$([\d.]+)/g)].map((match) =>
      Number(match[1])
    );
    expect(cells).toHaveLength(5);
    const [perSecond, ...totals] = cells;
    // The shortest render is 4 s, so the rate is a quarter of its price.
    expect(
      estimate(evidence.model, { duration: 4 }).usd / 4,
      "per second"
    ).toBeCloseTo(perSecond ?? NaN, 9);
    [5, 10, 20, 30].forEach((duration, i) => {
      expect(
        estimate(evidence.model, { duration }).usd,
        `${duration} s`
      ).toBeCloseTo(totals[i] ?? NaN, 9);
    });
  });

  it("prices an empty body at the catalog default, as the quote did", () => {
    const empty = evidence.unvalidated.find(
      ({ case: label }) => label === "empty body"
    );
    expect(empty?.price).toBe(0.4);
    expect(estimate(evidence.model, {}).usd).toBeCloseTo(0.4, 9);
  });

  it("fails closed on a duration that is not a number", () => {
    const result = estimate(evidence.model, { duration: "5" });
    expect(result.usd).toBe(0);
    expect(result.warnings).toHaveLength(1);
  });
});
describe("WaveSpeed Seedance 2.5 Flash motion control pricing", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/bytedance-seedance-2.5-flash-motion-control-2026-12-17.json",
      "utf8"
    )
  ) as {
    model: string;
    page: {
      base_price: number;
      min_price: number;
      formula_shape: string;
      price_inputs: string[];
      discount_rate: number;
    };
    llmsPricing: string;
    quotes: {
      case: string;
      inputs: Record<string, unknown>;
      inputDurationSeconds: number;
      price: number;
      discounted_price: number;
    }[];
  };
  const base = {
    video: "https://example.com/motion.mp4",
    prompt: "A knight in silver armor.",
  };
  const at480 = (seconds: number, extra: Record<string, unknown> = {}) =>
    estimate(
      evidence.model,
      { ...base, resolution: "480p", ...extra },
      { inputDurationSeconds: seconds }
    ).usd;

  it.each(evidence.quotes)(
    "matches the list quote for $case",
    ({ inputs, inputDurationSeconds, price, discounted_price }) => {
      expect(discounted_price).toBeCloseTo(
        price * (evidence.page.discount_rate / 100),
        9
      );
      const result = estimate(evidence.model, inputs, {
        inputDurationSeconds,
      });
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
    }
  );

  it("pins the page record: 0.30 USD/s base, 0.15 USD/s min, 90% payable", () => {
    expect(evidence.page.discount_rate).toBe(90);
    expect(evidence.page.base_price).toBe(300000);
    expect(evidence.page.min_price).toBe(150000);
    expect(evidence.page.formula_shape).toBe("71161fc871ed10ad");
    expect(evidence.page.price_inputs).toEqual(["resolution", "video"]);
    expect(
      estimate(evidence.model, base, { inputDurationSeconds: 10 }).usd / 10
    ).toBeCloseTo(evidence.page.base_price / 1_000_000, 9);
    expect(at480(10) / 10).toBeCloseTo(evidence.page.min_price / 1_000_000, 9);
  });

  it("matches every list price in the llms.txt table", () => {
    const lines = evidence.llmsPricing.split("\n");
    const header = lines.find((line) => line.startsWith("| Resolution"));
    const durations = [...(header ?? "").matchAll(/(\d+) seconds/g)].map(
      (match) => Number(match[1])
    );
    expect(durations).toEqual([5, 10, 30]);
    const perSecondRates: Record<string, number> = {
      "480p": 0.15,
      "720p": 0.3,
      "1080p": 0.75,
    };
    let cells = 0;
    for (const resolution of ["480p", "720p", "1080p"]) {
      const row = lines.find((line) => line.startsWith(`| ${resolution} |`));
      const list = [...(row ?? "").matchAll(/~~\$([\d.]+)~~/g)].map((match) =>
        Number(match[1])
      );
      expect(list, resolution).toHaveLength(1 + durations.length);
      expect(list[0]).toBeCloseTo(perSecondRates[resolution] ?? NaN, 9);
      cells += 1;
      durations.forEach((seconds, i) => {
        expect(
          estimate(
            evidence.model,
            { ...base, resolution },
            { inputDurationSeconds: seconds }
          ).usd,
          `${resolution} ${seconds} s`
        ).toBeCloseTo(list[i + 1] ?? NaN, 9);
        cells += 1;
      });
    }
    expect(cells).toBe(12);
  });

  it("rounds the reference video up and holds it to 4-30 s", () => {
    // llms.txt: 3.2 s bills 4 s (min 4 s), 8.04 s bills 9 s, max 30 s.
    expect(at480(1)).toBeCloseTo(4 * 0.15, 9);
    expect(at480(3.2)).toBeCloseTo(4 * 0.15, 9);
    expect(at480(5)).toBeCloseTo(5 * 0.15, 9);
    expect(at480(8.04)).toBeCloseTo(9 * 0.15, 9);
    expect(at480(45)).toBeCloseTo(30 * 0.15, 9);
  });

  it("fails closed without the reference video length or on an unsupported resolution", () => {
    const missing = estimate(evidence.model, base);
    expect(missing.usd).toBe(0);
    expect(missing.warnings).toHaveLength(1);
    for (const [label, params] of [
      ["unpublished 4k resolution", { ...base, resolution: "4k" }],
      ["non-string resolution", { ...base, resolution: 720 }],
    ] as const) {
      const result = estimate(evidence.model, params, {
        inputDurationSeconds: 4,
      });
      expect(result.usd, label).toBe(0);
      expect(result.warnings, label).not.toEqual([]);
    }
  });
});

describe("WaveSpeed Muse Video 2 reference-to-video pricing", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/meta-muse-video-2-reference-to-video-2026-12-18.json",
      "utf8"
    )
  ) as {
    model: string;
    llmsPricing: string;
    page: { price_inputs: string[]; discount_rate: number; base_price: number };
    quotes: { case: string; inputs: Record<string, unknown>; price: number }[];
    unvalidated: {
      case: string;
      inputs: Record<string, unknown>;
      price: number;
    }[];
  };

  it.each(evidence.quotes)(
    "matches the list quote for $case",
    ({ inputs, price }) => {
      const result = estimate(evidence.model, inputs);
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
    }
  );

  it("bills only the duration, with no promotion", () => {
    expect(evidence.page.price_inputs).toEqual(["duration"]);
    expect(evidence.page.discount_rate).toBe(100);
    expect(evidence.page.base_price).toBe(80000);
    expect(evidence.llmsPricing).toContain(
      "Reference images and audio add no separate charge."
    );
  });

  it("matches every list price in the llms.txt table", () => {
    const lines = evidence.llmsPricing.split("\n");
    expect(lines).toContain("| Per second | 5 s | 10 s | 20 s | 30 s |");
    const row = lines.find((line) => line.startsWith("| $"));
    const cells = [...(row ?? "").matchAll(/\$([\d.]+)/g)].map((match) =>
      Number(match[1])
    );
    expect(cells).toHaveLength(5);
    const [perSecond, ...totals] = cells;
    // The shortest render is 4 s, so the rate is a quarter of its price.
    expect(
      estimate(evidence.model, { duration: 4 }).usd / 4,
      "per second"
    ).toBeCloseTo(perSecond ?? NaN, 9);
    [5, 10, 20, 30].forEach((duration, i) => {
      expect(
        estimate(evidence.model, { duration }).usd,
        `${duration} s`
      ).toBeCloseTo(totals[i] ?? NaN, 9);
    });
  });

  it("prices what the quote priced without checking, as the quote did", () => {
    // Over-limit reference lists, a missing reference list and an empty body
    // all quoted at the requested (or default) duration alone.
    expect(evidence.unvalidated).toHaveLength(9);
    for (const { case: label, inputs, price } of evidence.unvalidated) {
      expect(estimate(evidence.model, inputs).usd, label).toBeCloseTo(price, 9);
    }
    const empty = evidence.unvalidated.find(
      ({ case: label }) => label === "empty body"
    );
    expect(empty?.price).toBe(0.4);
  });

  it("fails closed on a duration that is not a number", () => {
    const result = estimate(evidence.model, { duration: "5" });
    expect(result.usd).toBe(0);
    expect(result.warnings).toHaveLength(1);
  });
});

describe("WaveSpeed Muse Video 2 video-edit pricing", () => {
  interface Quote {
    case: string;
    inputs: Record<string, unknown>;
    inputDurationSeconds?: number;
    price: number;
  }
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/meta-muse-video-2-video-edit-2026-12-18.json",
      "utf8"
    )
  ) as {
    model: string;
    llmsPricing: string;
    page: {
      price_inputs: string[];
      discount_rate: number;
      base_price: number;
    };
    quotes: (Quote & { inputDurationSeconds: number })[];
    unvalidated: Quote[];
    rejected: unknown[];
  };
  const base = {
    video: "https://example.com/clip.mp4",
    prompt: "Make @Video1 look like a watercolor painting.",
  };
  const at = (inputDurationSeconds: number) =>
    estimate(evidence.model, base, { inputDurationSeconds }).usd;

  it.each(evidence.quotes)(
    "matches the list quote for $case",
    ({ inputs, inputDurationSeconds, price }) => {
      const result = estimate(evidence.model, inputs, {
        inputDurationSeconds,
      });
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
    }
  );

  it("bills only the source video, with no promotion", () => {
    expect(evidence.page.price_inputs).toEqual(["video"]);
    expect(evidence.page.discount_rate).toBe(100);
    expect(evidence.page.base_price).toBe(80000);
    expect(evidence.llmsPricing).toContain(
      "Reference images and audio carry no extra charge."
    );
  });

  it("matches every list price in the llms.txt table", () => {
    const lines = evidence.llmsPricing.split("\n");
    expect(lines).toContain(
      "| 5 s video | 10 s video | 20 s video | 30 s video |"
    );
    const row = lines.find((line) => line.startsWith("| $"));
    const cells = [...(row ?? "").matchAll(/\$([\d.]+)/g)].map((match) =>
      Number(match[1])
    );
    expect(cells).toHaveLength(4);
    [5, 10, 20, 30].forEach((seconds, i) => {
      expect(at(seconds), `${seconds} s`).toBeCloseTo(cells[i] ?? NaN, 9);
    });
  });

  it("ignores a fraction of up to 0.1 s and holds the length to 4-30 s", () => {
    // llms.txt: 10.04 s counts as 10 seconds and 10.20 s as 11, billed once
    // for the source and once for the edit.
    expect(at(10.04)).toBeCloseTo(2 * 10 * 0.08, 9);
    expect(at(10.1)).toBeCloseTo(2 * 10 * 0.08, 9);
    expect(at(10.2)).toBeCloseTo(2 * 11 * 0.08, 9);
    expect(at(1)).toBeCloseTo(2 * 4 * 0.08, 9);
    expect(at(29.5)).toBeCloseTo(2 * 30 * 0.08, 9);
    expect(at(120)).toBeCloseTo(2 * 30 * 0.08, 9);
  });

  it("prices the unchecked quotes that carry a measured length", () => {
    // The quote refused nothing. It priced a body with no video, an empty
    // body and an image as the 4 s minimum, which the estimator cannot see
    // without the source's length.
    expect(evidence.rejected).toEqual([]);
    expect(evidence.unvalidated).toHaveLength(12);
    const measured = evidence.unvalidated.filter(
      ({ inputDurationSeconds }) => inputDurationSeconds !== undefined
    );
    expect(measured).toHaveLength(9);
    for (const { case: label, inputs, inputDurationSeconds, price } of measured)
      expect(
        estimate(evidence.model, inputs, { inputDurationSeconds }).usd,
        label
      ).toBeCloseTo(price, 9);
    const unmeasured = evidence.unvalidated.filter(
      ({ inputDurationSeconds }) => inputDurationSeconds === undefined
    );
    expect(unmeasured.map(({ case: label }) => label)).toEqual([
      "no video (required)",
      "empty body",
      "image URL as video",
    ]);
    for (const { price } of unmeasured) expect(price).toBe(0.64);
  });

  it("fails closed without the source's length", () => {
    const result = estimate(evidence.model, base);
    expect(result.usd).toBe(0);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toContain("inputDurationSeconds");
  });
});

describe("wavespeed google/lyria-4/music", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/google-lyria-4-music-2026-12-25.json",
      "utf8"
    )
  ) as {
    model: string;
    page: Record<string, unknown> & { base_price: number };
    llmsPricing: string;
    quotes: {
      case: string;
      prompt?: string;
      promptRepeat?: string;
      promptCharacters?: number;
      audio?: string;
      output_format?: string;
      price: number;
      discounted_price: number;
    }[];
    unvalidated: { case: string; status: number; price: number }[];
  };

  it("prices one song at the page's flat base price", () => {
    expect(evidence.page).toMatchObject({
      base_price: 125000,
      min_price: 125000,
      discount_rate: 100,
      variable_price: false,
      price_unit: "run",
      price_inputs: [],
    });
    expect(evidence.llmsPricing).toBe(
      "**$0.125 per generated song**, whatever its length."
    );
    expect(PRICING.wavespeed[evidence.model]?.source).toEqual({
      url: "https://wavespeed.ai/models/google/lyria-4/music",
      asOf: "2026-12-25",
    });
  });

  // Free quotes (POST /api/v3/model/price) read 2026-12-25, list price.
  it.each(evidence.quotes)(
    "matches the $price quote for $case",
    ({
      prompt,
      promptRepeat,
      promptCharacters,
      audio,
      output_format,
      price,
      discounted_price,
    }) => {
      const result = estimate(evidence.model, {
        prompt: prompt ?? promptRepeat!.repeat(promptCharacters!),
        ...(audio === undefined ? {} : { audio }),
        ...(output_format === undefined ? {} : { output_format }),
      });
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
      expect(discounted_price).toBe(price);
    }
  );

  it("quoted the flat price for bodies the schema refuses", () => {
    expect(evidence.unvalidated).toHaveLength(9);
    for (const item of evidence.unvalidated) {
      expect(item, item.case).toMatchObject({ status: 200, price: 0.125 });
    }
  });
});
