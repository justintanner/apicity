import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { computeEstimate, PRICING } from "@apicity/cost";
import type { CostHints } from "@apicity/cost";

const estimate = (
  endpoint: string,
  payload: Record<string, unknown>,
  costHints?: CostHints
) => computeEstimate({ provider: "wavespeed", endpoint, payload, costHints });

const PROMPT = "A red paper boat drifts across a calm pond at sunrise.";

describe("wavespeed alibaba/wan-3.0/text-to-video", () => {
  const model = "alibaba/wan-3.0/text-to-video";

  it("prices the recorded payload at the 0.10 USD list quote", () => {
    const result = estimate(model, {
      prompt: PROMPT,
      resolution: "480p",
      duration: 2,
      generate_audio: false,
    });

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.1, 9);
  });

  it("bills 1080p at twice the 720p rate, up to 30 s", () => {
    expect(
      estimate(model, { prompt: PROMPT, resolution: "1080p", duration: 30 }).usd
    ).toBeCloseTo(6, 9);
  });

  it("bills the 2 s floor at the 720p default", () => {
    expect(estimate(model, { prompt: PROMPT, duration: 1 }).usd).toBeCloseTo(
      0.2,
      9
    );
  });

  it("fails closed on a duration that is not a number", () => {
    const result = estimate(model, { prompt: PROMPT, duration: "5" });

    expect(result.usd).toBe(0);
    expect(result.warnings).toHaveLength(1);
  });
});

describe("wavespeed heygen/video-1.0/image-to-video", () => {
  const model = "heygen/video-1.0/image-to-video";
  const base = { prompt: PROMPT, image: "https://example.com/cat.jpg" };

  it.each([
    ["480p", 0.125],
    ["768p", 0.225],
    ["1080p", 0.6],
    ["2k", 0.6],
  ] as const)("matches the five-second %s quote", (resolution, quoted) => {
    const result = estimate(model, { ...base, resolution, duration: 5 });
    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(quoted, 9);
  });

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

  it("bills 768p at 0.045 USD/s", () => {
    expect(
      estimate(model, { prompt: PROMPT, resolution: "768p", duration: 15 }).usd
    ).toBeCloseTo(0.675, 9);
  });
});

describe("wavespeed minimax/h3/text-to-video", () => {
  const model = "minimax/h3/text-to-video";

  it("prices the recorded payload at the 0.40 USD list quote", () => {
    const result = estimate(model, {
      prompt: PROMPT,
      resolution: "768p",
      duration: 4,
    });

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.4, 9);
  });

  it("bills 2k at 1.4 times the 768p rate", () => {
    expect(
      estimate(model, { prompt: PROMPT, resolution: "2k", duration: 15 }).usd
    ).toBeCloseTo(2.1, 9);
  });
});

describe("wavespeed bytedance/seedance-2.5/text-to-video", () => {
  const model = "bytedance/seedance-2.5/text-to-video";
  const video = "https://example.com/reference.mp4";

  it("prices the recorded payload at the 0.72 USD list quote", () => {
    const result = estimate(model, {
      prompt: PROMPT,
      resolution: "480p",
      duration: 4,
      generate_audio: false,
    });

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.72, 9);
  });

  it("bills a reference video's length on top of the output", () => {
    const result = estimate(
      model,
      {
        prompt: PROMPT,
        resolution: "720p",
        duration: 5,
        reference_videos: [video],
      },
      { inputDurationSeconds: 6 }
    );

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.22 * (6 + 5), 9);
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

describe("wavespeed black-forest-labs/flux-3/text-to-video", () => {
  const model = "black-forest-labs/flux-3/text-to-video";

  it("prices the recorded payload at the 0.85 USD list quote", () => {
    const result = estimate(model, {
      prompt: PROMPT,
      resolution: "720p",
      duration: 5,
      generate_audio: false,
    });

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.85, 9);
  });

  it("bills 1080p at 29/17 of the 720p rate", () => {
    expect(
      estimate(model, { prompt: PROMPT, resolution: "1080p", duration: 20 }).usd
    ).toBeCloseTo(5.8, 9);
  });
});

describe("wavespeed bytedance/seedance-2.0/text-to-video", () => {
  const model = "bytedance/seedance-2.0/text-to-video";
  const video = "https://example.com/reference.mp4";

  it("prices the recorded payload at the 0.48 USD list quote", () => {
    const result = estimate(model, {
      prompt: PROMPT,
      resolution: "480p",
      duration: 4,
      generate_audio: false,
    });

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.48, 9);
  });

  it("bills a reference video's length on top of the output", () => {
    const result = estimate(
      model,
      {
        prompt: PROMPT,
        resolution: "720p",
        duration: 5,
        reference_videos: [video],
      },
      { inputDurationSeconds: 6 }
    );

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.15 * (6 + 5), 9);
  });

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

  it("matches the three-second 360p list quote", () => {
    const result = estimate(model, {
      prompt: PROMPT,
      resolution: "360p",
      duration: 3,
    });

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.105, 9);
  });

  it("bills 8 s at 720p by default", () => {
    expect(estimate(model, { prompt: PROMPT }).usd).toBeCloseTo(0.8, 9);
  });
});

describe("wavespeed google/gemini-omni-1.2-flash/text-to-video", () => {
  const model = "google/gemini-omni-1.2-flash/text-to-video";

  it.each([
    ["360p", 0.069],
    ["720p", 0.21],
    ["1080p", 0.315],
    ["4k", 0.63],
  ] as const)("matches the three-second %s quote", (resolution, quoted) => {
    const result = estimate(model, { prompt: PROMPT, resolution, duration: 3 });
    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(quoted, 9);
  });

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

  it("bills 2k at 1.4 times the 768p rate", () => {
    expect(
      estimate(model, { prompt: PROMPT, image, resolution: "2k", duration: 15 })
        .usd
    ).toBeCloseTo(2.1, 9);
  });
});

describe("wavespeed bytedance/seedance-2.5/image-to-video", () => {
  const model = "bytedance/seedance-2.5/image-to-video";
  const image = "https://example.com/cat.jpg";

  it("prices the recorded payload at the 0.72 USD list quote", () => {
    const result = estimate(model, {
      prompt: PROMPT,
      image,
      resolution: "480p",
      duration: 4,
      generate_audio: false,
    });

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.72, 9);
  });

  it("bills 4k at ten times the 480p rate", () => {
    expect(
      estimate(model, { prompt: PROMPT, image, resolution: "4k", duration: 10 })
        .usd
    ).toBeCloseTo(18, 9);
  });
});

describe("wavespeed google/gemini-omni-1.1-flash/image-to-video", () => {
  const model = "google/gemini-omni-1.1-flash/image-to-video";
  const image = "https://example.com/cat.jpg";

  it("matches the three-second 360p list quote", () => {
    const result = estimate(model, {
      image,
      prompt: PROMPT,
      resolution: "360p",
      duration: 3,
    });

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.105, 9);
  });

  it("bills 8 s at 720p by default", () => {
    expect(estimate(model, { image, prompt: PROMPT }).usd).toBeCloseTo(0.8, 9);
  });
});

describe("wavespeed alibaba/wan-3.0/image-to-video", () => {
  const model = "alibaba/wan-3.0/image-to-video";
  const image = "https://example.com/cat.jpg";

  it("prices the recorded payload at the 0.10 USD list quote", () => {
    const result = estimate(model, {
      prompt: PROMPT,
      image,
      resolution: "480p",
      duration: 2,
      generate_audio: false,
    });

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.1, 9);
  });

  it("bills 1080p at twice the 720p rate, up to 30 s", () => {
    expect(
      estimate(model, {
        prompt: PROMPT,
        image,
        resolution: "1080p",
        duration: 30,
      }).usd
    ).toBeCloseTo(6, 9);
  });
});

describe("wavespeed bytedance/seedance-2.0/image-to-video", () => {
  const model = "bytedance/seedance-2.0/image-to-video";
  const image = "https://example.com/cat.jpg";

  it("prices the recorded payload at the 0.48 USD list quote", () => {
    const result = estimate(model, {
      prompt: PROMPT,
      image,
      resolution: "480p",
      duration: 4,
      generate_audio: false,
    });

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.48, 9);
  });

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

  it("prices the recorded payload at the 0.85 USD list quote", () => {
    const result = estimate(model, {
      prompt: PROMPT,
      image,
      resolution: "720p",
      duration: 5,
      generate_audio: false,
    });

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.85, 9);
  });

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

  it("prices the recorded payload at the 0.09 USD list quote", () => {
    const result = estimate(model, {
      prompt: PROMPT,
      image,
      duration: 1,
      resolution: "480p",
    });

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.09, 9);
  });

  it("bills 6 s at 720p plus the input image by default", () => {
    expect(estimate(model, { prompt: PROMPT, image }).usd).toBeCloseTo(0.85, 9);
  });
});

describe("wavespeed alibaba/happyhorse-1.1/image-to-video", () => {
  const model = "alibaba/happyhorse-1.1/image-to-video";
  const image = "https://example.com/cat.jpg";

  it("prices the recorded payload at the 0.21 USD list quote", () => {
    const result = estimate(model, {
      prompt: PROMPT,
      image,
      resolution: "480p",
      duration: 3,
    });

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.21, 9);
  });

  it("bills 1080p at 0.18 USD/s", () => {
    expect(
      estimate(model, {
        prompt: PROMPT,
        image,
        resolution: "1080p",
        duration: 15,
      }).usd
    ).toBeCloseTo(2.7, 9);
  });
});

describe("wavespeed alibaba/wan-3.0/video-edit", () => {
  const model = "alibaba/wan-3.0/video-edit";
  const video = "https://example.com/cat.mp4";
  // The recorded clip, tests/fixtures/cat1-kling-o3-3s.mp4, runs 3.0 s.
  const clip = { inputDurationSeconds: 3 };

  it("prices the recorded payload at the 0.25 USD list quote", () => {
    const result = estimate(
      model,
      {
        prompt: "Make the cat's fur bright orange.",
        video,
        resolution: "480p",
        duration: 2,
        generate_audio: false,
      },
      clip
    );

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo((3 + 2) * 0.05, 9);
  });

  it("bills the input's length again as the default output", () => {
    expect(
      estimate(model, { prompt: PROMPT, video, resolution: "720p" }, clip).usd
    ).toBeCloseTo((3 + 3) * 0.1, 9);
  });

  it("fails closed without the input video's length", () => {
    const result = estimate(model, { prompt: PROMPT, video });

    expect(result.usd).toBe(0);
    expect(result.warnings.join(" ")).toContain(
      "costHints.inputDurationSeconds"
    );
  });
});

describe("wavespeed alibaba/wan-3.0/reference-to-video", () => {
  const model = "alibaba/wan-3.0/reference-to-video";
  const video = "https://example.com/ref.mp4";

  it("prices the recorded payload at the 0.10 USD list quote", () => {
    const result = estimate(model, {
      prompt:
        "The cat from the reference image walks across a sunlit wooden floor.",
      reference_images: ["https://example.com/cat.jpg"],
      resolution: "480p",
      duration: 2,
      generate_audio: false,
    });

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.1, 9);
  });

  it("bills a reference video's length on top of the output", () => {
    const result = estimate(
      model,
      { prompt: PROMPT, reference_videos: [video], duration: 5 },
      { inputDurationSeconds: 4 }
    );

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo((5 + 4) * 0.1, 9);
  });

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

  it("bills 1080p at twice the 720p rate, up to 30 s", () => {
    expect(
      estimate(model, { prompt: PROMPT, resolution: "1080p", duration: 30 }).usd
    ).toBeCloseTo(6, 9);
  });

  // Free quotes (POST /api/v3/model/price) on 2026-11-02 priced these at
  // 0.50 and 1.20 USD list.
  it("bills 5 s at the 720p default", () => {
    expect(
      estimate(model, {
        prompt: PROMPT,
        reference_images: ["https://example.com/cat.jpg"],
      }).usd
    ).toBeCloseTo(0.5, 9);
  });

  it("bills several reference videos by their total length", () => {
    expect(
      estimate(
        model,
        { prompt: PROMPT, reference_videos: [video, video], duration: 5 },
        { inputDurationSeconds: 7 }
      ).usd
    ).toBeCloseTo((5 + 7) * 0.1, 9);
  });
});

describe("wavespeed bytedance/seedance-2.5/video-edit", () => {
  const model = "bytedance/seedance-2.5/video-edit";
  const video = "https://example.com/cat.mp4";

  it("prices the recorded payload at the 0.88 USD list quote", () => {
    // The recorded clip, tests/fixtures/cat1-kling-o3-3s.mp4, runs 3.0 s and
    // bills at the 4 s floor, twice: source and output.
    const result = estimate(
      model,
      {
        prompt: "Make the cat's fur bright orange.",
        video,
        resolution: "480p",
        generate_audio: false,
      },
      { inputDurationSeconds: 3 }
    );

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(8 * 0.11, 9);
  });

  it("bills a longer source twice at its rounded-up length", () => {
    expect(
      estimate(
        model,
        { prompt: PROMPT, video, resolution: "720p" },
        { inputDurationSeconds: 10 }
      ).usd
    ).toBeCloseTo(20 * 0.22, 9);
  });

  it("trims the source to 30 s", () => {
    expect(
      estimate(
        model,
        { prompt: PROMPT, video, resolution: "4k" },
        { inputDurationSeconds: 45 }
      ).usd
    ).toBeCloseTo(60 * 1.1, 9);
  });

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

  it("prices the recorded payload at the 0.425 USD list quote", () => {
    const result = estimate(model, {
      prompt:
        "The cat from the reference image walks across a sunlit wooden floor.",
      reference_images: [image],
      duration: 5,
      resolution: "480p",
    });

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.425, 9);
  });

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

  it("prices the recorded payload at the 0.18 USD list quote", () => {
    // The recorded clip, tests/fixtures/cat1-kling-o3-3s.mp4, runs 3.0 s:
    // 0.02 USD/s to read it, then 3 output seconds at 0.04.
    const result = estimate(
      model,
      {
        video,
        prompt: "Make the cat's fur bright orange.",
        resolution: "360p",
      },
      { inputDurationSeconds: 3 }
    );

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.06 + 3 * 0.04, 9);
  });

  it("bills the output at the source's length, 720p by default", () => {
    expect(
      estimate(model, { video, prompt: PROMPT }, { inputDurationSeconds: 8 })
        .usd
    ).toBeCloseTo(0.16 + 8 * 0.12, 9);
  });

  it("bills at least 3 output seconds and at most a 10 s source", () => {
    expect(
      estimate(
        model,
        { video, prompt: PROMPT, resolution: "4k" },
        { inputDurationSeconds: 1.2 }
      ).usd
    ).toBeCloseTo(0.04 + 3 * 0.36, 9);
    expect(
      estimate(
        model,
        { video, prompt: PROMPT, resolution: "1080p" },
        { inputDurationSeconds: 25 }
      ).usd
    ).toBeCloseTo(0.2 + 10 * 0.18, 9);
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

  it("prices the recorded payload at the 0.144 USD list quote", () => {
    // The recorded clip, tests/fixtures/cat1-kling-o3-3s.mp4, runs 3.0 s:
    // 0.02 USD/s to read it, then 3 output seconds at 0.028.
    const result = estimate(
      model,
      {
        video,
        prompt: "Make the cat's fur bright orange.",
        resolution: "360p",
      },
      { inputDurationSeconds: 3 }
    );

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.06 + 3 * 0.028, 9);
  });

  it("bills the output at the source's length, 720p by default", () => {
    expect(
      estimate(model, { video, prompt: PROMPT }, { inputDurationSeconds: 8 })
        .usd
    ).toBeCloseTo(0.16 + 8 * 0.084, 9);
  });

  it("bills at least 3 output seconds and at most a 10 s source", () => {
    expect(
      estimate(
        model,
        { video, prompt: PROMPT, resolution: "4k" },
        { inputDurationSeconds: 1.2 }
      ).usd
    ).toBeCloseTo(0.04 + 3 * 0.252, 9);
    expect(
      estimate(
        model,
        { video, prompt: PROMPT, resolution: "1080p" },
        { inputDurationSeconds: 25 }
      ).usd
    ).toBeCloseTo(0.2 + 10 * 0.126, 9);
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

  it("prices the recorded payload at the 0.40 USD list quote", () => {
    const result = estimate(model, {
      prompt:
        "The cat from the reference image walks across a sunlit wooden floor.",
      reference_images: [image],
      resolution: "768p",
      duration: 4,
    });

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.4, 9);
  });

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

  it("bills at most 15 s of source and of output", () => {
    expect(
      estimate(
        model,
        { prompt: PROMPT, video, resolution: "1080p" },
        { inputDurationSeconds: 40 }
      ).usd
    ).toBeCloseTo((15 + 15) * 0.2, 9);
  });

  it("fails closed without the input video's length", () => {
    const result = estimate(model, { prompt: PROMPT, video });

    expect(result.usd).toBe(0);
    expect(result.warnings.join(" ")).toContain(
      "costHints.inputDurationSeconds"
    );
  });

  it("prices every 2026-11-30 quote at list, whatever enable_prompt_expansion says", () => {
    const evidence = JSON.parse(
      readFileSync(
        "tests/fixtures/wavespeed-evidence/wavespeed-ai-minimax-h3-video-edit-2026-11-30.json",
        "utf8"
      )
    ) as {
      page: { base_price_micros: number; price_inputs: string[] };
      quotes: {
        inputs: Record<string, unknown>;
        price: number;
        discount_rate: number;
      }[];
    };
    expect(evidence.page.base_price_micros).toBe(100000);
    expect(evidence.page.price_inputs).not.toContain("enable_prompt_expansion");
    expect(
      evidence.quotes.map((quote) => quote.inputs.enable_prompt_expansion)
    ).toEqual([true, false, undefined]);
    for (const quote of evidence.quotes) {
      const result = estimate(model, quote.inputs, clip);
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(quote.price, 9);
    }
  });
});

describe("wavespeed bytedance/seedance-2.5/reference-to-video", () => {
  const model = "bytedance/seedance-2.5/reference-to-video";
  const video = "https://example.com/ref.mp4";

  it("prices the recorded payload at the 0.72 USD list quote", () => {
    const result = estimate(model, {
      prompt:
        "The cat from the reference image walks across a sunlit wooden floor.",
      reference_images: ["https://example.com/cat.jpg"],
      resolution: "480p",
      duration: 4,
      generate_audio: false,
    });

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.72, 9);
  });

  it("bills a reference video's length on top of the output", () => {
    const result = estimate(
      model,
      {
        prompt: PROMPT,
        resolution: "720p",
        duration: 5,
        reference_videos: [video],
      },
      { inputDurationSeconds: 6 }
    );

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.22 * (6 + 5), 9);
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

  it("prices the recorded payload at the 0.84 USD list quote", () => {
    const result = estimate(
      model,
      {
        prompt: "Make the cat's fur bright orange.",
        video,
        resolution: "720p",
      },
      clip
    );

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.84, 9);
  });

  it("bills 1080p at 0.48 USD/s and defaults to 720p", () => {
    expect(
      estimate(model, { prompt: PROMPT, video, resolution: "1080p" }, clip).usd
    ).toBeCloseTo(1.44, 9);
    expect(estimate(model, { prompt: PROMPT, video }, clip).usd).toBeCloseTo(
      0.84,
      9
    );
  });

  it("rounds the source up, from a 3 s floor to a 60 s cap", () => {
    for (const [seconds, billed] of [
      [1, 3],
      [3.2, 4],
      [4, 4],
      [90, 60],
    ] as const) {
      expect(
        estimate(
          model,
          { prompt: PROMPT, video },
          { inputDurationSeconds: seconds }
        ).usd,
        String(seconds)
      ).toBeCloseTo(billed * 0.28, 9);
    }
  });

  it("adds nothing for reference images", () => {
    const image = "https://example.com/ref.jpg";

    expect(
      estimate(model, { prompt: PROMPT, video, images: [image, image] }, clip)
        .usd
    ).toBeCloseTo(0.84, 9);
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

  it("prices the recorded payload at the 0.525 USD list quote", () => {
    const result = estimate(
      model,
      {
        prompt: "Make the cat's fur bright orange.",
        video,
        resolution: "480p",
        duration: 4,
        generate_audio: false,
      },
      clip
    );

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo((3 + 4) * 0.075, 9);
  });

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

  it("bills a set duration on top of the source", () => {
    expect(
      estimate(
        model,
        { prompt: PROMPT, video, resolution: "480p", duration: 15 },
        clip
      ).usd
    ).toBeCloseTo((3 + 15) * 0.075, 9);
    expect(
      estimate(
        model,
        { prompt: PROMPT, video, resolution: "4k", duration: 15 },
        { inputDurationSeconds: 4 }
      ).usd
    ).toBeCloseTo((4 + 15) * 0.75, 9);
  });

  it("reads the source between 2 and 15 s, rounded up", () => {
    for (const [seconds, read] of [
      [1, 2],
      [3.2, 4],
      [40, 15],
    ] as const) {
      expect(
        estimate(
          model,
          { prompt: PROMPT, video, duration: 4 },
          { inputDurationSeconds: seconds }
        ).usd,
        String(seconds)
      ).toBeCloseTo((read + 4) * 0.15, 9);
    }
  });

  it("adds nothing for reference images and audio", () => {
    const url = "https://example.com/ref.jpg";

    expect(
      estimate(
        model,
        {
          prompt: PROMPT,
          video,
          resolution: "480p",
          duration: 4,
          reference_images: [url, url],
          reference_audios: [url],
        },
        clip
      ).usd
    ).toBeCloseTo((3 + 4) * 0.075, 9);
  });

  it("fails closed without the input video's length", () => {
    const result = estimate(model, { prompt: PROMPT, video });

    expect(result.usd).toBe(0);
    expect(result.warnings.join(" ")).toContain(
      "costHints.inputDurationSeconds"
    );
  });
});

describe("wavespeed bytedance/seedance-2.0/reference-to-video", () => {
  const model = "bytedance/seedance-2.0/reference-to-video";
  const video = "https://example.com/ref.mp4";

  it("prices the recorded payload at the 0.48 USD list quote", () => {
    const result = estimate(model, {
      prompt:
        "The cat from the reference image walks across a sunlit wooden floor.",
      reference_images: ["https://example.com/cat.jpg"],
      resolution: "480p",
      duration: 4,
      generate_audio: false,
    });

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.48, 9);
  });

  it("bills 5 s at the 720p default and 4k at ten times 480p", () => {
    expect(estimate(model, { prompt: PROMPT }).usd).toBeCloseTo(1.2, 9);
    expect(
      estimate(model, { prompt: PROMPT, resolution: "4k", duration: 5 }).usd
    ).toBeCloseTo(6, 9);
  });

  it("bills a reference video's length on top of the output", () => {
    const result = estimate(
      model,
      {
        prompt: PROMPT,
        resolution: "720p",
        duration: 5,
        reference_videos: [video],
      },
      { inputDurationSeconds: 4 }
    );

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(1.35, 9);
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

// WaveSpeed prices an omitted duration at the catalog's default, 5 s, so the
// output does not follow the references. Free quotes, 2026-11-06: the 3 s cat
// clip and the same clip plus the 4 s colour bars, at 480p.
describe("wavespeed Seedance reference videos without a duration", () => {
  it.each([
    ["bytedance/seedance-2.0/text-to-video", 0.6, 0.9],
    ["bytedance/seedance-2.0/reference-to-video", 0.6, 0.9],
    ["bytedance/seedance-2.5/text-to-video", 0.88, 1.32],
    ["bytedance/seedance-2.5/reference-to-video", 0.88, 1.32],
  ])("%s matches the quotes", (model, threeSeconds, sevenSeconds) => {
    const payload = {
      prompt: PROMPT,
      resolution: "480p",
      reference_videos: ["https://example.com/ref.mp4"],
    };

    expect(
      estimate(model, payload, { inputDurationSeconds: 3 }).usd
    ).toBeCloseTo(threeSeconds, 9);
    expect(
      estimate(model, payload, { inputDurationSeconds: 7 }).usd
    ).toBeCloseTo(sevenSeconds, 9);
  });
});

describe("wavespeed alibaba/wan-2.7/video-edit", () => {
  const model = "alibaba/wan-2.7/video-edit";
  const video = "https://example.com/cat.mp4";
  // The recorded clip, tests/fixtures/cat1-kling-o3-3s.mp4, runs 3.0 s.
  const clip = { inputDurationSeconds: 3 };

  it("prices the recorded payload at the 0.40 USD list quote, with no hint", () => {
    const result = estimate(model, {
      prompt: "Make the cat's fur bright orange.",
      video,
      resolution: "720p",
      duration: 2,
      audio_setting: "origin",
    });

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.4, 9);
  });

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

  it("rounds a following source up, from a 2 s floor to a 10 s cap", () => {
    for (const [seconds, billed] of [
      [1, 2],
      [3.2, 4],
      [40, 10],
    ] as const) {
      expect(
        estimate(
          model,
          { prompt: PROMPT, video },
          { inputDurationSeconds: seconds }
        ).usd,
        String(seconds)
      ).toBeCloseTo(billed * 0.2, 9);
    }
  });

  it("adds nothing for reference images", () => {
    expect(
      estimate(model, {
        prompt: PROMPT,
        video,
        duration: 2,
        reference_images: ["https://example.com/ref.jpg"],
      }).usd
    ).toBeCloseTo(0.4, 9);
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
  const image = "https://example.com/cat.jpg";

  it("matches the three-second 360p list quote", () => {
    const result = estimate(model, {
      prompt:
        "The cat from the reference image walks across a sunlit wooden floor.",
      images: [image],
      resolution: "360p",
      duration: 3,
    });

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.105, 9);
  });

  it("bills 8 s at the 720p default", () => {
    expect(estimate(model, { prompt: PROMPT }).usd).toBeCloseTo(0.8, 9);
  });

  it("bills 1080p and 4k at their rates", () => {
    expect(
      estimate(model, { prompt: PROMPT, resolution: "1080p", duration: 4 }).usd
    ).toBeCloseTo(0.6, 9);
    expect(
      estimate(model, { prompt: PROMPT, resolution: "4k", duration: 10 }).usd
    ).toBeCloseTo(3, 9);
  });

  it("adds nothing for references, and needs no hint for them", () => {
    const result = estimate(model, {
      prompt: PROMPT,
      images: [image, image, image],
      reference_videos: ["https://example.com/ref.mp4"],
      resolution: "720p",
      duration: 3,
    });

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.3, 9);
  });
});

describe("wavespeed google/gemini-omni-1.2-flash/reference-to-video", () => {
  const model = "google/gemini-omni-1.2-flash/reference-to-video";
  const IMAGE = "https://example.com/cat.jpg";

  it("prices the recorded payload at the 0.069 USD list quote", () => {
    const result = estimate(model, {
      prompt: PROMPT,
      images: [IMAGE],
      resolution: "360p",
      duration: 3,
    });

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.069, 9);
  });

  // Free quotes (POST /api/v3/model/price) on 2026-11-18, list price.
  it("bills the quoted rate per second by resolution", () => {
    for (const [resolution, duration, usd] of [
      ["360p", 3, 0.069],
      ["360p", 5, 0.115],
      ["720p", 3, 0.21],
      ["720p", 15, 1.05],
      ["1080p", 3, 0.315],
      ["4k", 3, 0.63],
    ] as const) {
      expect(
        estimate(model, {
          prompt: PROMPT,
          images: [IMAGE],
          resolution,
          duration,
        }).usd,
        `${resolution} ${duration} s`
      ).toBeCloseTo(usd, 9);
    }
  });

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

  it("fails closed on a resolution WaveSpeed does not price", () => {
    const result = estimate(model, { prompt: PROMPT, resolution: "480p" });

    expect(result.usd).toBe(0);
    expect(result.warnings).toHaveLength(1);
  });
});
describe("wavespeed runwayml/aleph-2", () => {
  const model = "runwayml/aleph-2";
  const video = "https://example.com/cat.mp4";
  // The recorded clip, tests/fixtures/cat1-kling-o3-3s.mp4, runs 3.0 s.
  const clip = { inputDurationSeconds: 3 };

  it("prices the recorded payload at the 1.11 USD list quote", () => {
    const result = estimate(
      model,
      { prompt: "Make the cat's fur bright orange.", video },
      clip
    );

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(1.11, 9);
  });

  it("rounds the source up, from a 2 s floor to a 30 s cap", () => {
    for (const [seconds, billed] of [
      [1, 2],
      [3.2, 4],
      [4, 4],
      [40, 30],
    ] as const) {
      expect(
        estimate(
          model,
          { prompt: PROMPT, video },
          { inputDurationSeconds: seconds }
        ).usd,
        String(seconds)
      ).toBeCloseTo(billed * 0.37, 9);
    }
  });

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

  it("prices the recorded payload at the 0.09 USD list quote", () => {
    const result = estimate(model, {
      prompt:
        "The cat from the reference image walks across a sunlit wooden floor.",
      reference_images: [image],
      duration: 1,
      resolution: "480p",
    });

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.09, 9);
  });

  it("bills 6 s at the 720p default, plus the image", () => {
    expect(
      estimate(model, { prompt: PROMPT, reference_images: [image] }).usd
    ).toBeCloseTo(0.85, 9);
  });

  it("bills the rate per second up to 15 s", () => {
    expect(
      estimate(model, {
        prompt: PROMPT,
        reference_images: [image],
        resolution: "720p",
        duration: 15,
      }).usd
    ).toBeCloseTo(2.11, 9);
    expect(
      estimate(model, {
        prompt: PROMPT,
        reference_images: [image],
        resolution: "480p",
        duration: 20,
      }).usd
    ).toBeCloseTo(1.21, 9);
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
  // The recorded clip, tests/fixtures/cat1-kling-o3-3s.mp4, runs 3.0 s.
  const clip = { inputDurationSeconds: 3 };

  it("prices the recorded payload at the 0.504 USD list quote", () => {
    const result = estimate(
      model,
      {
        prompt: "Make the cat's fur bright orange.",
        video,
        keep_original_sound: true,
      },
      clip
    );

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.504, 9);
  });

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

  it("adds nothing for sound, reference images or elements", () => {
    expect(
      estimate(
        model,
        {
          prompt: PROMPT,
          video,
          keep_original_sound: false,
          images: ["https://example.com/ref.jpg"],
          element_list: [{ element_id: "element-1" }],
        },
        clip
      ).usd
    ).toBeCloseTo(0.504, 9);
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

  it("prices the recorded payload at the 0.21 USD list quote", () => {
    const result = estimate(model, {
      prompt:
        "The cat from the reference image walks across a sunlit wooden floor.",
      images: [image],
      resolution: "480p",
      duration: 3,
    });

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.21, 9);
  });

  it("bills 5 s at the 720p default", () => {
    expect(
      estimate(model, { prompt: PROMPT, images: [image] }).usd
    ).toBeCloseTo(0.7, 9);
  });

  it("bills 720p and 1080p at their rates", () => {
    expect(
      estimate(model, {
        prompt: PROMPT,
        images: [image],
        resolution: "720p",
        duration: 15,
      }).usd
    ).toBeCloseTo(2.1, 9);
    expect(
      estimate(model, {
        prompt: PROMPT,
        images: [image],
        resolution: "1080p",
        duration: 4,
      }).usd
    ).toBeCloseTo(0.72, 9);
  });

  it("adds nothing for more reference images", () => {
    expect(
      estimate(model, {
        prompt: PROMPT,
        images: [image, image, image],
        resolution: "480p",
        duration: 3,
      }).usd
    ).toBeCloseTo(0.21, 9);
  });
});

describe("wavespeed openai/gpt-image-2.6-sunburst/text-to-image", () => {
  const model = "openai/gpt-image-2.6-sunburst/text-to-image";

  it("prices the recorded payload at the 0.03 USD list quote", () => {
    const result = estimate(model, {
      prompt: PROMPT,
      quality: "low",
      resolution: "1k",
    });

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.03, 9);
  });

  it("bills one medium 1k image by default", () => {
    expect(estimate(model, { prompt: PROMPT }).usd).toBeCloseTo(0.05, 9);
  });

  // Free quotes (POST /api/v3/model/price) on 2026-11-16, list price.
  it("bills every quality at every resolution", () => {
    const quoted: Record<string, readonly [number, number, number]> = {
      low: [0.03, 0.06, 0.1],
      medium: [0.05, 0.1, 0.18],
      high: [0.06, 0.12, 0.21],
      xhigh: [0.11, 0.21, 0.38],
      max: [0.25, 0.47, 0.85],
    };
    for (const [quality, row] of Object.entries(quoted)) {
      ["1k", "2k", "4k"].forEach((resolution, index) => {
        expect(
          estimate(model, { prompt: PROMPT, quality, resolution }).usd,
          `${quality} ${resolution}`
        ).toBeCloseTo(row[index], 9);
      });
    }
  });

  it("adds 0.02 USD for svg and nothing for the other formats", () => {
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
    for (const output_format of ["png", "jpeg", "webp", "gif"]) {
      expect(
        estimate(model, { prompt: PROMPT, output_format, frame_count: 16 }).usd,
        output_format
      ).toBeCloseTo(0.05, 9);
    }
  });

  it("adds nothing for aspect ratio or complexity", () => {
    expect(
      estimate(model, {
        prompt: PROMPT,
        quality: "high",
        resolution: "2k",
        aspect_ratio: "21:9",
        complexity: "low",
      }).usd
    ).toBeCloseTo(0.12, 9);
  });
});

describe("wavespeed openai/gpt-image-2.6-sunburst/edit", () => {
  const model = "openai/gpt-image-2.6-sunburst/edit";
  const image = "https://example.com/cat.jpg";

  it("prices the recorded payload at the 0.045 USD list quote", () => {
    const result = estimate(model, {
      prompt: PROMPT,
      images: [image],
      quality: "low",
      resolution: "1k",
    });

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.045, 9);
  });

  // Free quotes (POST /api/v3/model/price) on 2026-11-16, list price.
  it("bills every quality at every resolution for one input image", () => {
    const quoted: Record<string, readonly [number, number, number]> = {
      low: [0.045, 0.075, 0.115],
      medium: [0.065, 0.115, 0.195],
      high: [0.075, 0.135, 0.225],
      xhigh: [0.125, 0.225, 0.395],
      max: [0.265, 0.485, 0.865],
    };
    for (const [quality, row] of Object.entries(quoted)) {
      ["1k", "2k", "4k"].forEach((resolution, index) => {
        expect(
          estimate(model, {
            prompt: PROMPT,
            images: [image],
            quality,
            resolution,
          }).usd,
          `${quality} ${resolution}`
        ).toBeCloseTo(row[index], 9);
      });
    }
  });

  it("adds 0.015 USD per input image", () => {
    for (const [count, usd] of [
      [2, 0.08],
      [4, 0.11],
      [16, 0.29],
    ] as const) {
      expect(
        estimate(model, { prompt: PROMPT, images: Array(count).fill(image) })
          .usd,
        `${count} images`
      ).toBeCloseTo(usd, 9);
    }
    expect(
      estimate(model, {
        prompt: PROMPT,
        images: [image, image],
        quality: "max",
        resolution: "4k",
      }).usd
    ).toBeCloseTo(0.88, 9);
  });

  it("adds 0.015 USD once for a mask or a markup image", () => {
    const base = { prompt: PROMPT, images: [image] };
    expect(estimate(model, { ...base, mask_image: image }).usd).toBeCloseTo(
      0.08,
      9
    );
    expect(estimate(model, { ...base, markup_image: image }).usd).toBeCloseTo(
      0.08,
      9
    );
    expect(
      estimate(model, { ...base, mask_image: image, markup_image: image }).usd
    ).toBeCloseTo(0.08, 9);
    expect(
      estimate(model, {
        prompt: PROMPT,
        images: [image, image, image],
        mask_image: image,
        quality: "xhigh",
        resolution: "2k",
      }).usd
    ).toBeCloseTo(0.27, 9);
  });

  it("adds nothing for the output format", () => {
    expect(
      estimate(model, {
        prompt: PROMPT,
        images: [image],
        output_format: "gif",
      }).usd
    ).toBeCloseTo(0.065, 9);
  });

  it("fails closed without an images list", () => {
    const result = estimate(model, { prompt: PROMPT });

    expect(result.usd).toBe(0);
    expect(result.warnings).toHaveLength(1);
  });
});

describe("wavespeed openai/gpt-image-2.6-flare/text-to-image", () => {
  const model = "openai/gpt-image-2.6-flare/text-to-image";

  it("prices the recorded payload at the 0.03 USD list quote", () => {
    const result = estimate(model, {
      prompt: PROMPT,
      quality: "low",
      resolution: "1k",
    });

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.03, 9);
  });

  // Free quotes (POST /api/v3/model/price) on 2026-11-16, list price.
  it("bills every quality at every resolution", () => {
    const quoted: Record<string, readonly [number, number, number]> = {
      low: [0.03, 0.06, 0.1],
      medium: [0.05, 0.1, 0.18],
      high: [0.06, 0.12, 0.21],
      xhigh: [0.11, 0.21, 0.38],
      max: [0.25, 0.47, 0.85],
    };
    for (const [quality, row] of Object.entries(quoted)) {
      ["1k", "2k", "4k"].forEach((resolution, index) => {
        expect(
          estimate(model, { prompt: PROMPT, quality, resolution }).usd,
          `${quality} ${resolution}`
        ).toBeCloseTo(row[index], 9);
      });
    }
  });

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

describe("wavespeed openai/gpt-image-2.6-flare/edit", () => {
  const model = "openai/gpt-image-2.6-flare/edit";
  const image = "https://example.com/cat.jpg";

  it("prices the recorded payload at the 0.045 USD list quote", () => {
    const result = estimate(model, {
      prompt: PROMPT,
      images: [image],
      quality: "low",
      resolution: "1k",
    });

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.045, 9);
  });

  // Free quotes (POST /api/v3/model/price) on 2026-11-16, list price.
  it("bills every quality at every resolution for one input image", () => {
    const quoted: Record<string, readonly [number, number, number]> = {
      low: [0.045, 0.075, 0.115],
      medium: [0.065, 0.115, 0.195],
      high: [0.075, 0.135, 0.225],
      xhigh: [0.125, 0.225, 0.395],
      max: [0.265, 0.485, 0.865],
    };
    for (const [quality, row] of Object.entries(quoted)) {
      ["1k", "2k", "4k"].forEach((resolution, index) => {
        expect(
          estimate(model, {
            prompt: PROMPT,
            images: [image],
            quality,
            resolution,
          }).usd,
          `${quality} ${resolution}`
        ).toBeCloseTo(row[index], 9);
      });
    }
  });

  it("adds 0.015 USD per input image and once for a mask or markup", () => {
    const base = { prompt: PROMPT, images: [image] };
    expect(
      estimate(model, { prompt: PROMPT, images: [image, image] }).usd
    ).toBeCloseTo(0.08, 9);
    expect(
      estimate(model, { prompt: PROMPT, images: Array(4).fill(image) }).usd
    ).toBeCloseTo(0.11, 9);
    expect(estimate(model, { ...base, mask_image: image }).usd).toBeCloseTo(
      0.08,
      9
    );
    expect(
      estimate(model, { ...base, mask_image: image, markup_image: image }).usd
    ).toBeCloseTo(0.08, 9);
    expect(
      estimate(model, {
        prompt: PROMPT,
        images: [image, image],
        quality: "max",
        resolution: "4k",
      }).usd
    ).toBeCloseTo(0.88, 9);
  });

  it("fails closed without an images list", () => {
    const result = estimate(model, { prompt: PROMPT });

    expect(result.usd).toBe(0);
    expect(result.warnings).toHaveLength(1);
  });
});

describe("wavespeed google/nano-banana-2.1/text-to-image", () => {
  const model = "google/nano-banana-2.1/text-to-image";

  it("prices the recorded payload at the 0.04 USD list quote", () => {
    const result = estimate(model, { prompt: PROMPT, resolution: "1k" });

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.04, 9);
  });

  // Free quotes (POST /api/v3/model/price) on 2026-11-16, list price.
  it("bills by resolution, 1k by default", () => {
    expect(estimate(model, { prompt: PROMPT }).usd).toBeCloseTo(0.04, 9);
    expect(
      estimate(model, { prompt: PROMPT, resolution: "2k" }).usd
    ).toBeCloseTo(0.06, 9);
    expect(
      estimate(model, { prompt: PROMPT, resolution: "4k" }).usd
    ).toBeCloseTo(0.135, 9);
  });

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

  it("adds nothing for format or aspect ratio", () => {
    expect(
      estimate(model, {
        prompt: PROMPT,
        output_format: "jpeg",
        aspect_ratio: "8:1",
      }).usd
    ).toBeCloseTo(0.04, 9);
  });

  it("fails closed on a search flag that is not a boolean", () => {
    const result = estimate(model, {
      prompt: PROMPT,
      enable_web_search: "true",
    });

    expect(result.usd).toBe(0);
    expect(result.warnings).toHaveLength(1);
  });
});

describe("wavespeed google/nano-banana-2.1/edit", () => {
  const model = "google/nano-banana-2.1/edit";
  const image = "https://example.com/cat.jpg";

  it("prices the recorded payload at the 0.042 USD list quote", () => {
    const result = estimate(model, {
      prompt: PROMPT,
      images: [image],
      resolution: "1k",
    });

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.042, 9);
  });

  // Free quotes (POST /api/v3/model/price) on 2026-11-16, list price.
  it("bills by resolution plus 0.002 USD per input image", () => {
    const one = { prompt: PROMPT, images: [image] };
    expect(estimate(model, { ...one, resolution: "2k" }).usd).toBeCloseTo(
      0.062,
      9
    );
    expect(estimate(model, { ...one, resolution: "4k" }).usd).toBeCloseTo(
      0.137,
      9
    );
    expect(
      estimate(model, { prompt: PROMPT, images: [image, image] }).usd
    ).toBeCloseTo(0.044, 9);
    expect(
      estimate(model, { prompt: PROMPT, images: Array(14).fill(image) }).usd
    ).toBeCloseTo(0.068, 9);
  });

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

describe("wavespeed openai/gpt-image-2.5-sunburst/text-to-image", () => {
  const model = "openai/gpt-image-2.5-sunburst/text-to-image";

  it("prices the recorded payload at the 0.01 USD list quote", () => {
    const result = estimate(model, {
      prompt: PROMPT,
      quality: "low",
      resolution: "1k",
    });

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.01, 9);
  });

  it("bills one medium 1k image by default", () => {
    expect(estimate(model, { prompt: PROMPT }).usd).toBeCloseTo(0.024, 9);
  });

  // Free quotes (POST /api/v3/model/price) on 2026-11-16, list price.
  it("bills every quality at every resolution", () => {
    const quoted: Record<string, readonly [number, number, number]> = {
      low: [0.01, 0.02, 0.03],
      medium: [0.024, 0.04, 0.07],
      high: [0.09, 0.15, 0.27],
      xhigh: [0.16, 0.27, 0.48],
      max: [0.36, 0.6, 1],
    };
    for (const [quality, row] of Object.entries(quoted)) {
      ["1k", "2k", "4k"].forEach((resolution, index) => {
        expect(
          estimate(model, { prompt: PROMPT, quality, resolution }).usd,
          `${quality} ${resolution}`
        ).toBeCloseTo(row[index], 9);
      });
    }
  });

  it("adds nothing for the output format or aspect ratio", () => {
    expect(
      estimate(model, {
        prompt: PROMPT,
        output_format: "webp",
        aspect_ratio: "21:9",
      }).usd
    ).toBeCloseTo(0.024, 9);
  });
});

describe("wavespeed openai/gpt-image-2.5-sunburst/edit", () => {
  const model = "openai/gpt-image-2.5-sunburst/edit";
  const image = "https://example.com/cat.jpg";

  it("prices the recorded payload at the 0.025 USD list quote", () => {
    const result = estimate(model, {
      prompt: PROMPT,
      images: [image],
      quality: "low",
      resolution: "1k",
    });

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.025, 9);
  });

  it("bills one medium 1k image by default", () => {
    expect(
      estimate(model, { prompt: PROMPT, images: [image] }).usd
    ).toBeCloseTo(0.039, 9);
  });

  // Free quotes (POST /api/v3/model/price) on 2026-11-20, list price.
  it("bills every quality at every resolution for one input image", () => {
    const quoted: Record<string, readonly [number, number, number]> = {
      low: [0.025, 0.035, 0.045],
      medium: [0.039, 0.055, 0.085],
      high: [0.105, 0.165, 0.285],
      xhigh: [0.175, 0.285, 0.495],
      max: [0.375, 0.615, 1.015],
    };
    for (const [quality, row] of Object.entries(quoted)) {
      ["1k", "2k", "4k"].forEach((resolution, index) => {
        expect(
          estimate(model, {
            prompt: PROMPT,
            images: [image],
            quality,
            resolution,
          }).usd,
          `${quality} ${resolution}`
        ).toBeCloseTo(row[index], 9);
      });
    }
  });

  it("adds 0.015 USD per input image", () => {
    for (const [count, usd] of [
      [2, 0.04],
      [4, 0.07],
      [16, 0.25],
    ] as const) {
      expect(
        estimate(model, {
          prompt: PROMPT,
          images: Array(count).fill(image),
          quality: "low",
        }).usd,
        `${count} images`
      ).toBeCloseTo(usd, 9);
    }
  });

  it("adds 0.015 USD once for a mask image", () => {
    expect(
      estimate(model, {
        prompt: PROMPT,
        images: [image],
        quality: "low",
        mask_image: image,
      }).usd
    ).toBeCloseTo(0.04, 9);
    expect(
      estimate(model, {
        prompt: PROMPT,
        images: [image, image],
        quality: "max",
        resolution: "4k",
        mask_image: image,
      }).usd
    ).toBeCloseTo(1.045, 9);
  });

  it("adds nothing for the output format or aspect ratio", () => {
    expect(
      estimate(model, {
        prompt: PROMPT,
        images: [image],
        quality: "low",
        output_format: "jpeg",
        aspect_ratio: "21:9",
      }).usd
    ).toBeCloseTo(0.025, 9);
  });

  it("fails closed without an images list", () => {
    const result = estimate(model, { prompt: PROMPT });

    expect(result.usd).toBe(0);
    expect(result.warnings).toHaveLength(1);
  });
});

describe("wavespeed openai/gpt-image-2.5-flare/text-to-image", () => {
  const model = "openai/gpt-image-2.5-flare/text-to-image";

  it("prices the recorded payload at the 0.01 USD list quote", () => {
    const result = estimate(model, {
      prompt: PROMPT,
      quality: "low",
      resolution: "1k",
    });

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.01, 9);
  });

  // Free quotes (POST /api/v3/model/price) on 2026-11-16, list price: the
  // Sunburst rates at every quality and resolution.
  it("bills the Sunburst rates", () => {
    const sunburst = "openai/gpt-image-2.5-sunburst/text-to-image";
    for (const quality of ["low", "medium", "high", "xhigh", "max"]) {
      for (const resolution of ["1k", "2k", "4k"]) {
        const payload = { prompt: PROMPT, quality, resolution };
        expect(estimate(model, payload).usd, `${quality} ${resolution}`).toBe(
          estimate(sunburst, payload).usd
        );
      }
    }
    expect(estimate(model, { prompt: PROMPT }).usd).toBeCloseTo(0.024, 9);
    expect(
      estimate(model, { prompt: PROMPT, quality: "max", resolution: "4k" }).usd
    ).toBeCloseTo(1, 9);
  });
});

describe("wavespeed openai/gpt-image-2.5-flare/edit", () => {
  const model = "openai/gpt-image-2.5-flare/edit";
  const image = "https://example.com/cat.jpg";

  it("prices the recorded payload at the 0.025 USD list quote", () => {
    const result = estimate(model, {
      prompt: PROMPT,
      images: [image],
      quality: "low",
      resolution: "1k",
    });

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.025, 9);
  });

  // Free quotes (POST /api/v3/model/price) on 2026-11-20, list price: the
  // same grid as the Sunburst edit.
  it("matches the Sunburst edit quotes", () => {
    const quoted: Record<string, readonly [number, number, number]> = {
      low: [0.025, 0.035, 0.045],
      medium: [0.039, 0.055, 0.085],
      high: [0.105, 0.165, 0.285],
      xhigh: [0.175, 0.285, 0.495],
      max: [0.375, 0.615, 1.015],
    };
    for (const [quality, row] of Object.entries(quoted)) {
      ["1k", "2k", "4k"].forEach((resolution, index) => {
        expect(
          estimate(model, {
            prompt: PROMPT,
            images: [image],
            quality,
            resolution,
          }).usd,
          `${quality} ${resolution}`
        ).toBeCloseTo(row[index], 9);
      });
    }
    expect(
      estimate(model, { prompt: PROMPT, images: [image] }).usd
    ).toBeCloseTo(0.039, 9);
    expect(
      estimate(model, {
        prompt: PROMPT,
        images: Array(16).fill(image),
        quality: "low",
      }).usd
    ).toBeCloseTo(0.25, 9);
    expect(
      estimate(model, {
        prompt: PROMPT,
        images: [image, image],
        quality: "max",
        resolution: "4k",
        mask_image: image,
      }).usd
    ).toBeCloseTo(1.045, 9);
  });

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

  it("prices the recorded payload at the 0.05 USD list quote", () => {
    const result = estimate(model, {
      prompt: PROMPT,
      image: IMAGE,
      duration: 5,
      resolution: "480p",
      mode: "cost",
    });

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.05, 9);
  });

  // Free quotes (POST /api/v3/model/price) on 2026-11-18, list price.
  it("bills the quoted rate per second by mode and resolution", () => {
    for (const [mode, resolution, duration, usd] of [
      ["speed", "480p", 5, 0.1],
      ["speed", "480p", 9, 0.18],
      ["speed", "768p", 6, 0.21],
      ["speed", "768p", 10, 0.35],
      ["speed", "768p", 15, 0.525],
      ["quality", "480p", 5, 0.2],
      ["quality", "480p", 7, 0.28],
      ["quality", "768p", 5, 0.375],
      ["quality", "768p", 15, 1.125],
      ["cost", "480p", 15, 0.15],
      ["cost", "768p", 5, 0.125],
      ["cost", "768p", 12, 0.3],
    ] as const) {
      expect(
        estimate(model, {
          prompt: PROMPT,
          image: IMAGE,
          mode,
          resolution,
          duration,
        }).usd,
        `${mode} ${resolution} ${duration} s`
      ).toBeCloseTo(usd, 9);
    }
  });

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

  it("fails closed on a mode WaveSpeed does not price", () => {
    const result = estimate(model, {
      prompt: PROMPT,
      image: IMAGE,
      mode: "turbo",
    });

    expect(result.usd).toBe(0);
    expect(result.warnings).toHaveLength(1);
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

describe("wavespeed openai/gpt-image-2/text-to-image", () => {
  const model = "openai/gpt-image-2/text-to-image";

  it("prices the recorded payload at the 0.01 USD list quote", () => {
    const result = estimate(model, {
      prompt: PROMPT,
      quality: "low",
      resolution: "1k",
    });

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.01, 9);
  });

  it("bills one medium 1k image by default", () => {
    expect(estimate(model, { prompt: PROMPT }).usd).toBeCloseTo(0.06, 9);
  });

  // Free quotes (POST /api/v3/model/price) on 2026-11-16, list price.
  it("bills every quality at every resolution", () => {
    const quoted: Record<string, readonly [number, number, number]> = {
      low: [0.01, 0.02, 0.03],
      medium: [0.06, 0.1, 0.18],
      high: [0.22, 0.4, 0.72],
    };
    for (const [quality, row] of Object.entries(quoted)) {
      ["1k", "2k", "4k"].forEach((resolution, index) => {
        expect(
          estimate(model, { prompt: PROMPT, quality, resolution }).usd,
          `${quality} ${resolution}`
        ).toBeCloseTo(row[index], 9);
      });
    }
  });

  it("adds nothing for the output format or aspect ratio", () => {
    expect(
      estimate(model, {
        prompt: PROMPT,
        output_format: "jpeg",
        aspect_ratio: "21:9",
      }).usd
    ).toBeCloseTo(0.06, 9);
  });

  it("quotes nothing for a quality the model does not offer", () => {
    const result = estimate(model, { prompt: PROMPT, quality: "max" });

    expect(result.usd).toBe(0);
    expect(result.warnings).toEqual([
      "wavespeed 'openai/gpt-image-2/text-to-image': no rate for variant 'max|1k' (selectors: quality, resolution)",
    ]);
  });
});

describe("wavespeed x-ai/grok-imagine-image-v2.0/text-to-image", () => {
  const model = "x-ai/grok-imagine-image-v2.0/text-to-image";

  it("prices the recorded payload at the 0.04 USD list quote", () => {
    const result = estimate(model, {
      prompt: PROMPT,
      quality: "low",
      resolution: "1k",
    });

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.04, 9);
  });

  it("bills the medium 2k default, the most expensive request", () => {
    expect(estimate(model, { prompt: PROMPT }).usd).toBeCloseTo(0.08, 9);
  });

  // Free quotes (POST /api/v3/model/price) on 2026-11-16, list price.
  it("bills every quality at every resolution", () => {
    for (const [quality, resolution, usd] of [
      ["low", "1k", 0.04],
      ["low", "2k", 0.06],
      ["medium", "1k", 0.06],
      ["medium", "2k", 0.08],
    ] as const) {
      expect(
        estimate(model, { prompt: PROMPT, quality, resolution }).usd,
        `${quality} ${resolution}`
      ).toBeCloseTo(usd, 9);
    }
  });

  it("adds nothing for the aspect ratio", () => {
    expect(
      estimate(model, { prompt: PROMPT, aspect_ratio: "20:9" }).usd
    ).toBeCloseTo(0.08, 9);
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
  it.each(["4k", null, 2])(
    "declines an unpriced resolution %j",
    (resolution) => {
      const result = estimate(evidence.model, { resolution });
      expect(result.warnings).toHaveLength(1);
      expect(result.usd).toBe(0);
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

  it.each([
    { mode: "turbo" },
    { mode: 1 },
    { resolution: "8k" },
    { resolution: 1024 },
  ])("declines an unsupported request %o", (change) => {
    const result = estimate(evidence.model, { prompt: PROMPT, ...change });
    expect(result.warnings).toHaveLength(1);
    expect(result.usd).toBe(0);
  });
});

describe("wavespeed black-forest-labs/flux-3.1-image/edit", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/black-forest-labs-flux-3.1-image-edit-2026-12-06.json",
      "utf8"
    )
  ) as {
    model: string;
    discount_rate: number;
    quotes: {
      image_count: number;
      mask?: boolean;
      mode?: string;
      resolution?: string;
      output_format?: string;
      aspect_ratio?: string;
      bounding_boxes?: unknown[];
      price: number;
      discounted_price: number;
    }[];
  };
  const image = "https://example.com/cat.jpg";

  it.each(evidence.quotes)(
    "matches the $price list quote for mode=$mode resolution=$resolution images=$image_count",
    ({ image_count, mask, price, discounted_price, ...settings }) => {
      const result = estimate(evidence.model, {
        prompt: PROMPT,
        images: Array.from({ length: image_count }, () => image),
        ...(mask ? { mask_image: "https://example.com/mask.png" } : {}),
        ...settings,
      });
      expect(result.warnings).toEqual([]);
      expect(result.usd).toBeCloseTo(price, 9);
      expect((result.usd * evidence.discount_rate) / 100).toBeCloseTo(
        discounted_price,
        9
      );
    }
  );

  it.each([
    { mode: "turbo" },
    { mode: 1 },
    { resolution: "8k" },
    { resolution: 1024 },
  ])("declines an unsupported request %o", (change) => {
    const result = estimate(evidence.model, {
      prompt: PROMPT,
      images: [image],
      ...change,
    });
    expect(result.warnings).toHaveLength(1);
    expect(result.usd).toBe(0);
  });
});

describe("wavespeed bytedance/seedream-v5.5/edit", () => {
  const model = "bytedance/seedream-v5.5/edit";
  const image = "https://example.com/cat.jpg";
  const images = (n: number) => Array.from({ length: n }, () => image);

  it("prices the recorded payload at the 0.028 USD list quote", () => {
    const result = estimate(model, {
      prompt: PROMPT,
      images: [image],
      resolution: "1k",
    });

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.028, 9);
  });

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

  it("adds nothing for the aspect ratio, format or background", () => {
    expect(
      estimate(model, {
        prompt: PROMPT,
        images: [image],
        aspect_ratio: "21:9",
        output_format: "jpeg",
        background: "transparent",
      }).usd
    ).toBeCloseTo(0.028, 9);
  });

  it("fails closed without an images list", () => {
    const result = estimate(model, { prompt: PROMPT });
    expect(result.usd).toBe(0);
    expect(result.warnings).not.toEqual([]);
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

  it("prices the recorded payload at the 0.066 USD list quote", () => {
    const result = estimate(model, {
      prompt: PROMPT,
      images: [image],
    });

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.066, 9);
  });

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

  it("adds nothing for the aspect ratio or the output format", () => {
    expect(
      estimate(model, {
        prompt: PROMPT,
        images: [image],
        aspect_ratio: "21:9",
        output_format: "webp",
      }).usd
    ).toBeCloseTo(0.066, 9);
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

  it("prices a prompt-only request at the 0.063 USD 2k quote", () => {
    const result = estimate(model, { prompt: PROMPT });

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.063, 9);
  });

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

  it("adds nothing for the aspect ratio or the output format", () => {
    expect(
      estimate(model, {
        prompt: PROMPT,
        aspect_ratio: "21:9",
        output_format: "webp",
      }).usd
    ).toBeCloseTo(0.063, 9);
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

  it("prices the recorded payload at the 0.24 USD list quote", () => {
    const result = estimate(model, {
      prompt: PROMPT,
      duration: 3,
      resolution: "480p",
      sound: false,
      mode: "fast",
    });

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.24, 9);
  });

  // Free quotes (POST /api/v3/model/price) on 2026-11-18, list price.
  it("bills the quoted rate per second by mode and resolution", () => {
    for (const [mode, resolution, duration, usd] of [
      ["std", "480p", 3, 0.33],
      ["std", "480p", 5, 0.55],
      ["std", "480p", 15, 1.65],
      ["std", "720p", 3, 0.42],
      ["std", "720p", 5, 0.7],
      ["std", "720p", 15, 2.1],
      ["std", "1080p", 15, 5.25],
      ["fast", "480p", 5, 0.4],
      ["fast", "480p", 15, 1.2],
      ["fast", "720p", 3, 0.33],
      ["fast", "720p", 5, 0.55],
      ["fast", "1080p", 5, 1.375],
    ] as const) {
      expect(
        estimate(model, { prompt: PROMPT, mode, resolution, duration }).usd,
        `${mode} ${resolution} ${duration} s`
      ).toBeCloseTo(usd, 9);
    }
  });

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

  it("fails closed on a mode WaveSpeed does not price", () => {
    const result = estimate(model, { prompt: PROMPT, mode: "turbo" });

    expect(result.usd).toBe(0);
    expect(result.warnings).toHaveLength(1);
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

  it("keeps the 1.2 prices", () => {
    const t2v = "google/gemini-omni-1.2-flash/text-to-video";
    expect(
      estimate(t2v, { prompt: PROMPT, resolution: "360p", duration: 3 }).usd
    ).toBeCloseTo(0.069, 9);
    expect(estimate(t2v, { prompt: PROMPT }).usd).toBeCloseTo(0.56, 9);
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

  it("prices the recorded payload at the 0.24 USD list quote", () => {
    const result = estimate(model, {
      prompt: PROMPT,
      image: IMAGE,
      duration: 3,
      resolution: "480p",
      sound: false,
      mode: "fast",
    });

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.24, 9);
  });

  // Free quotes (POST /api/v3/model/price) on 2026-11-20, list price.
  it("bills the quoted rate per second by mode and resolution", () => {
    for (const [mode, resolution, duration, usd] of [
      ["std", "480p", 3, 0.33],
      ["std", "480p", 15, 1.65],
      ["std", "720p", 5, 0.7],
      ["std", "1080p", 3, 1.05],
      ["fast", "720p", 4, 0.44],
      ["fast", "1080p", 6, 1.65],
    ] as const) {
      expect(
        estimate(model, {
          prompt: PROMPT,
          image: IMAGE,
          mode,
          resolution,
          duration,
        }).usd,
        `${mode} ${resolution} ${duration} s`
      ).toBeCloseTo(usd, 9);
    }
  });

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

  it("fails closed on a mode WaveSpeed does not price", () => {
    const result = estimate(model, {
      prompt: PROMPT,
      image: IMAGE,
      mode: "turbo",
    });

    expect(result.usd).toBe(0);
    expect(result.warnings).toHaveLength(1);
  });
});

describe("wavespeed microsoft/mai-image-2.7/edit", () => {
  const model = "microsoft/mai-image-2.7/edit";
  const IMAGE = "https://example.com/cat1.jpg";

  // Free quotes (POST /api/v3/model/price) read 2026-11-25, list price
  // (discount_rate 100): 0.035 USD base plus 0.0082 USD per input image.
  it("prices the recorded payload at the 0.0432 USD list quote", () => {
    const result = estimate(model, {
      prompt: PROMPT,
      images: [IMAGE],
    });

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.0432, 9);
  });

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

  it("warns on unsupported resolution tiers", () => {
    for (const resolution of ["4k", 2]) {
      const result = estimate(model, { prompt: PROMPT, resolution });
      expect(result.usd).toBe(0);
      expect(result.warnings).toHaveLength(1);
    }
  });
});

describe("wavespeed bytedance/seedance-2.5-flash/image-to-video", () => {
  const model = "bytedance/seedance-2.5-flash/image-to-video";
  const image = "https://example.com/cat.jpg";

  it("prices the recorded payload at the 0.48 USD list quote", () => {
    const result = estimate(model, {
      prompt: PROMPT,
      image,
      resolution: "480p",
      duration: 4,
      generate_audio: false,
    });

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.48, 9);
  });

  it("bills 5 s at 720p by default", () => {
    expect(estimate(model, { prompt: PROMPT, image }).usd).toBeCloseTo(1.2, 9);
  });

  it("bills 4k at ten times the 480p rate", () => {
    const clip = { prompt: PROMPT, image, duration: 4 };
    expect(estimate(model, { ...clip, resolution: "4k" }).usd).toBeCloseTo(
      4.8,
      9
    );
    expect(estimate(model, { ...clip, resolution: "480p" }).usd).toBeCloseTo(
      0.48,
      9
    );
  });

  it("ignores audio and output format", () => {
    const priced = estimate(model, {
      prompt: PROMPT,
      image,
      resolution: "480p",
      duration: 4,
    }).usd;
    for (const payload of [
      {
        prompt: PROMPT,
        image,
        resolution: "480p",
        duration: 4,
        generate_audio: true,
      },
      {
        prompt: PROMPT,
        image,
        resolution: "480p",
        duration: 4,
        generate_audio: false,
        output_format: "mov",
      },
    ]) {
      expect(estimate(model, payload).usd).toBeCloseTo(priced, 9);
    }
  });

  it("fails closed on a resolution WaveSpeed does not price", () => {
    const result = estimate(model, {
      prompt: PROMPT,
      image,
      resolution: "2k",
      duration: 4,
    });

    expect(result.usd).toBe(0);
    expect(result.warnings).toHaveLength(1);
  });
});

describe("wavespeed bytedance/seedance-2.5-flash/reference-to-video", () => {
  const model = "bytedance/seedance-2.5-flash/reference-to-video";
  const image = "https://example.com/cat.jpg";
  const video = "https://example.com/ref.mp4";

  it("prices the recorded payload at the 0.48 USD list quote", () => {
    const result = estimate(model, {
      prompt: PROMPT,
      reference_images: [image],
      resolution: "480p",
      duration: 4,
      generate_audio: false,
    });

    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.48, 9);
  });

  it("bills 5 s at 720p by default", () => {
    expect(
      estimate(model, { prompt: PROMPT, reference_images: [image] }).usd
    ).toBeCloseTo(1.2, 9);
  });

  it("matches the free quotes at every resolution without a video", () => {
    const clip = { prompt: PROMPT, reference_images: [image], duration: 4 };
    for (const [resolution, usd] of [
      ["720p", 0.96],
      ["1080p", 2.4],
      ["4k", 4.8],
    ] as const) {
      expect(estimate(model, { ...clip, resolution }).usd).toBeCloseTo(usd, 9);
    }
  });

  it("ignores reference images, audio, generate_audio and output format", () => {
    expect(
      estimate(model, {
        prompt: PROMPT,
        reference_images: [image, image, image],
        reference_audios: ["https://example.com/a.mp3"],
        resolution: "480p",
        duration: 4,
        generate_audio: true,
        output_format: "mov",
      }).usd
    ).toBeCloseTo(0.48, 9);
  });

  it("bills reference video seconds plus output seconds", () => {
    const clip = { prompt: PROMPT, reference_videos: [video] };
    // 3 s reference + 4 s output at 0.075 USD/s.
    expect(
      estimate(
        model,
        { ...clip, resolution: "480p", duration: 4 },
        { inputDurationSeconds: 3 }
      ).usd
    ).toBeCloseTo(0.525, 9);
    // 4 s reference + 5 s output at 0.15 USD/s.
    expect(
      estimate(
        model,
        { ...clip, resolution: "720p", duration: 5 },
        { inputDurationSeconds: 4 }
      ).usd
    ).toBeCloseTo(1.35, 9);
    // 3 s + 4 s references + 4 s output at 0.075 USD/s.
    expect(
      estimate(
        model,
        {
          ...clip,
          reference_videos: [video, video],
          resolution: "480p",
          duration: 4,
        },
        { inputDurationSeconds: 7 }
      ).usd
    ).toBeCloseTo(0.825, 9);
    // An omitted duration is 5 s: 3 s + 5 s at 0.075 USD/s.
    expect(
      estimate(
        model,
        { ...clip, resolution: "480p" },
        { inputDurationSeconds: 3 }
      ).usd
    ).toBeCloseTo(0.6, 9);
  });

  it("fails closed on a reference video without its length", () => {
    const result = estimate(model, {
      prompt: PROMPT,
      reference_videos: [video],
      resolution: "480p",
      duration: 4,
    });

    expect(result.usd).toBe(0);
    expect(result.warnings.join(" ")).toContain(
      "costHints.inputDurationSeconds"
    );
  });

  it("fails closed on a resolution WaveSpeed does not price", () => {
    const result = estimate(model, {
      prompt: PROMPT,
      reference_images: [image],
      resolution: "2k",
      duration: 4,
    });

    expect(result.usd).toBe(0);
    expect(result.warnings).toHaveLength(1);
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
  it.each(["4k", null, 2])(
    "declines an unknown resolution %j",
    (resolution) => {
      const result = estimate(evidence.model, { resolution });
      expect(result.warnings).toHaveLength(1);
      expect(result.usd).toBe(0);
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

  it("adds 0.0026 USD for each input image from 1 to 5", () => {
    for (const [count, usd] of [
      [1, 0.0129],
      [2, 0.0155],
      [3, 0.0181],
      [4, 0.0207],
      [5, 0.0233],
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

describe("wavespeed skywork-ai/skyreels-v4/reference-to-video", () => {
  const model = "skywork-ai/skyreels-v4/reference-to-video";
  const video = "https://example.com/cat.mp4";
  it("prices the default five seconds with and without a video reference", () => {
    expect(estimate(model, { prompt: PROMPT }).usd).toBeCloseTo(1.75);
    expect(
      estimate(model, { prompt: PROMPT, ref_videos: [video] }).usd
    ).toBeCloseTo(3.125, 9);
  });

  it.each([
    ["std", "480p", 0.33, 0.54],
    ["std", "720p", 0.42, 0.75],
    ["std", "1080p", 1.05, 1.875],
    ["fast", "480p", 0.24, 0.45],
    ["fast", "720p", 0.33, 0.6],
    ["fast", "1080p", 0.825, 1.5],
  ] as const)(
    "prices three seconds in %s mode at %s",
    (mode, resolution, imagesOnly, withVideo) => {
      const payload = {
        prompt: PROMPT,
        mode,
        resolution,
        duration: 3,
        images: ["https://example.com/cat.jpg"],
      };
      expect(estimate(model, { ...payload, ref_videos: [] }).usd).toBeCloseTo(
        imagesOnly,
        9
      );
      expect(
        estimate(model, { ...payload, ref_videos: [video] }).usd
      ).toBeCloseTo(withVideo, 9);
    }
  );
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

describe.each(["image-to-video", "text-to-video", "reference-to-video"])(
  "wavespeed sand-ai/magi-2/%s",
  (task) => {
    const evidence = JSON.parse(
      readFileSync(
        `tests/fixtures/wavespeed-evidence/sand-ai-magi-2-${task}-2026-11-30.json`,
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
  }
);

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

it("caps the Kling 4.0 Flash edit at twenty source seconds", () => {
  expect(
    estimate(
      "kwaivgi/kling-v4.0-flash/video-edit",
      { video: "clip.mp4" },
      { inputDurationSeconds: 26 }
    ).usd
  ).toBeCloseTo(2.52, 9);
});

it.each([
  { source: 1, duration: undefined, usd: 0.564 },
  { source: 45, duration: 3, usd: 3.102 },
  { source: 45, duration: undefined, usd: 5.64 },
])(
  "clamps Kling 4.0 edit source length at $source seconds",
  ({ source, duration, usd }) => {
    expect(
      estimate(
        "kwaivgi/kling-v4.0/video-edit",
        { video: "clip.mp4", duration },
        { inputDurationSeconds: source }
      ).usd
    ).toBeCloseTo(usd, 9);
  }
);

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

  describe.each(["image-to-video", "image-to-video-spicy", "text-to-video"])(
    "%s",
    (route) => {
      const modelId = `alibaba/wan-3.0-prime/${route}`;
      const model = byModel.get(modelId)!;

      it.each(model.quotes)(
        "matches the list quote of $price USD",
        ({ inputs, price, discounted_price, discount_rate }) => {
          const result = estimate(modelId, inputs);
          expect(result.warnings).toEqual([]);
          expect(result.usd).toBeCloseTo(price, 9);
          expect(discount_rate).toBe(90);
          expect(discounted_price).toBeCloseTo(price * 0.9, 9);
        }
      );

      it.each([
        [1, 0.28],
        [2.5, 0.42],
        [31, 4.2],
      ])("rounds and clamps %s seconds at 720p", (duration, usd) => {
        expect(estimate(modelId, { duration }).usd).toBeCloseTo(usd, 9);
      });
    }
  );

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

    it.each([
      { sourceSeconds: 0.4, duration: undefined, usd: 0.42 },
      { sourceSeconds: 16, duration: undefined, usd: 4.2 },
      { sourceSeconds: 16, duration: 2, usd: 2.38 },
    ])(
      "prices the Wan Prime video edit with $sourceSeconds source seconds",
      ({ sourceSeconds, duration, usd }) => {
        const result = estimate(
          modelId,
          { video: "source.mp4", duration },
          { inputDurationSeconds: sourceSeconds }
        );
        expect(result.warnings).toEqual([]);
        expect(result.usd).toBeCloseTo(usd, 9);
      }
    );
  });
});

describe("WaveSpeed Wan 3.0 Spicy image-to-video pricing", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/alibaba-wan-3.0-image-to-video-spicy-2026-12-01.json",
      "utf8"
    )
  ) as {
    model: string;
    quotes: { inputs: Record<string, unknown>; price: number }[];
    publishedRates: { resolution: string; usdPerSecond: number }[];
  };

  it.each(evidence.publishedRates)(
    "prices $resolution at its published list rate",
    ({ resolution, usdPerSecond }) => {
      for (const [duration, seconds] of [
        [1, 2],
        [2.5, 3],
        [30, 30],
        [31, 30],
      ]) {
        const result = estimate(evidence.model, { resolution, duration });
        expect(result.warnings).toEqual([]);
        expect(result.usd).toBeCloseTo(seconds * usdPerSecond, 9);
      }
    }
  );

  it("uses five seconds at 720p by default and matches the recorded payload's list quote", () => {
    expect(estimate(evidence.model, {}).usd).toBeCloseTo(0.5, 9);
    const [quote] = evidence.quotes;
    expect(estimate(evidence.model, quote.inputs).usd).toBeCloseTo(
      quote.price,
      9
    );
  });
});

describe("wavespeed google/nano-banana-3/text-to-image", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/google-nano-banana-3-text-to-image-2026-12-09.json",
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

  it.each(evidence.quotes)(
    "matches the $price list quote for resolution=$resolution background=$background web=$enable_web_search image=$enable_image_search",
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
      "tests/fixtures/wavespeed-evidence/google-nano-banana-3-edit-2026-12-09.json",
      "utf8"
    )
  ) as {
    model: string;
    discount_rate: number;
    quotes: {
      image_count: number;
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

  // Free quotes (POST /api/v3/model/price) on 2026-12-09, list price.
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
      expect((result.usd * evidence.discount_rate) / 100).toBeCloseTo(
        discounted_price,
        9
      );
    }
  );

  it("prices the recorded payload at the 0.055 USD list quote", () => {
    const result = estimate(evidence.model, {
      prompt: "Give the cat a small red knitted scarf.",
      images: [image],
      resolution: "1k",
    });
    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.055, 9);
  });

  it.each([
    { images: undefined },
    { images: image },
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
      "tests/fixtures/wavespeed-evidence/google-nano-banana-3-text-to-vector-2026-12-10.json",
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
  const image = "https://example.com/cat.jpg";

  it("prices one SVG at the page's flat base price", () => {
    expect(evidence.page.price_inputs).toEqual([]);
    expect(evidence.page.base_price / 1e6).toBe(0.16);
    expect(PRICING.wavespeed[evidence.model]?.source).toEqual({
      url: "https://wavespeed.ai/models/google/nano-banana-3/text-to-vector",
      asOf: "2026-12-10",
    });
  });

  // Free quotes (POST /api/v3/model/price) on 2026-12-10, list price.
  it.each(evidence.quotes)(
    "matches the $price list quote for $image_count image(s) at aspect_ratio=$aspect_ratio",
    ({ price, discounted_price, image_count, empty_images, aspect_ratio }) => {
      const result = estimate(evidence.model, {
        prompt: PROMPT,
        ...(image_count > 0 || empty_images
          ? { images: Array(image_count).fill(image) }
          : {}),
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

  it("prices the recorded payload at the 0.16 USD list quote", () => {
    const result = estimate(evidence.model, {
      prompt:
        'A minimalist flat logo of a sitting cat above the word "apicity".',
    });
    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.16, 9);
    expect((result.usd * evidence.discount_rate) / 100).toBeCloseTo(0.144, 9);
  });
});

describe("wavespeed google/nano-banana-3/layer-decomposition", () => {
  const evidence = JSON.parse(
    readFileSync(
      "tests/fixtures/wavespeed-evidence/google-nano-banana-3-layer-decomposition-2026-12-10.json",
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
    expect(evidence.page.base_price / 1e6).toBe(0.05);
    expect(PRICING.wavespeed[evidence.model]?.source).toEqual({
      url: "https://wavespeed.ai/models/google/nano-banana-3/layer-decomposition",
      asOf: "2026-12-10",
    });
  });

  // Free quotes (POST /api/v3/model/price) on 2026-12-10, list price.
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

  it("prices the recorded payload at the 0.20 USD list quote", () => {
    const result = estimate(evidence.model, {
      image:
        "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg",
    });
    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.2, 9);
    expect((result.usd * evidence.discount_rate) / 100).toBeCloseTo(0.18, 9);
  });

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
      "tests/fixtures/wavespeed-evidence/google-nano-banana-3-upscale-2026-12-10.json",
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
    expect(evidence.page.base_price / 1e6).toBe(0.06);
    expect(PRICING.wavespeed[evidence.model]?.source).toEqual({
      url: "https://wavespeed.ai/models/google/nano-banana-3/upscale",
      asOf: "2026-12-10",
    });
  });

  // Free quotes (POST /api/v3/model/price) on 2026-12-10, list price.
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

  it("prices the recorded payload at the 0.06 USD list quote", () => {
    const result = estimate(evidence.model, {
      image:
        "https://raw.githubusercontent.com/justintanner/apicity/ba051beeb8de3c82a9893f65b610653c32616e94/tests/fixtures/cat1.jpg",
    });
    expect(result.warnings).toEqual([]);
    expect(result.usd).toBeCloseTo(0.06, 9);
    expect((result.usd * evidence.discount_rate) / 100).toBeCloseTo(0.054, 9);
  });

  it.each([{ resolution: "1k" }, { resolution: "16k" }, { resolution: 4 }])(
    "fails closed on an unsupported request %o",
    (change) => {
      const result = estimate(evidence.model, { image, ...change });
      expect(result.warnings).toHaveLength(1);
      expect(result.usd).toBe(0);
    }
  );
});
