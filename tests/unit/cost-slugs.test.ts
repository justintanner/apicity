import { describe, it, expect } from "vitest";
import {
  modelSlug,
  modelDisplay,
  MODEL_SLUGS,
  MODEL_DISPLAY,
  type SlugModelId,
} from "../../packages/provider/cost/src/slugs";
import { PRICING } from "../../packages/provider/cost/src/pricing/index";
import { FAL_DYNAMIC_PRICING_ENDPOINTS } from "../../packages/provider/cost/src/pricing/fal";
import { FAL_ENDPOINT_REQUEST_SCHEMAS } from "../../packages/provider/fal/src/zod";

describe("MODEL_SLUGS", () => {
  it("has all expected providers", () => {
    expect(Object.keys(MODEL_SLUGS)).toEqual(
      expect.arrayContaining([
        "kie",
        "kimicoding",
        "anthropic",
        "openai",
        "xai",
        "alibaba",
        "fireworks",
        "elevenlabs",
        "fal",
      ])
    );
  });

  it("has fal models keyed by endpoint id", () => {
    expect(MODEL_SLUGS.fal).toMatchObject({
      "fal-ai/flux/dev": "fluxd",
      "fal-ai/flux/schnell": "fluxs",
      "fal-ai/qwen-image": "qwenimg",
      "fal-ai/nano-banana": "nb",
      "fal-ai/nano-banana-2": "nb2",
      "fal-ai/nano-banana-pro": "nbp",
      "fal-ai/bytedance/seedream/v5/lite/text-to-image": "sd5",
      "fal-ai/bytedance/seed-speech/tts/v2": "seedtts2",
      "fal-ai/elevenlabs/speech-to-text/scribe-v2": "scribe2",
      "fal-ai/lyria3/pro": "lyria3pro",
      "fal-ai/minimax-music/v2.5": "mmmusic25",
      "fal-ai/elevenlabs/music": "elmusic",
      "elevenlabs/music/v2": "elmusic2",
      "xai/grok-imagine-video/edit-video": "grok",
    });
    expect(modelDisplay("fal", "fal-ai/lyria3/pro")).toBe("Lyria 3 Pro");
    expect(modelDisplay("fal", "fal-ai/minimax-music/v2.5")).toBe(
      "MiniMax Music 2.5+"
    );
    expect(modelDisplay("fal", "fal-ai/elevenlabs/music")).toBe("Eleven Music");
    expect(modelDisplay("fal", "elevenlabs/music/v2")).toBe("Eleven Music v2");
  });

  it("shares slugs with kie for models both providers resell", () => {
    expect(MODEL_SLUGS.fal["fal-ai/nano-banana"]).toBe(
      MODEL_SLUGS.kie["nano-banana"]
    );
    expect(
      MODEL_SLUGS.fal["fal-ai/bytedance/seedream/v5/lite/text-to-image"]
    ).toBe(MODEL_SLUGS.kie["seedream/5-lite-text-to-image"]);
    expect(MODEL_SLUGS.fal["fal-ai/bytedance/seedream/v5/lite/edit"]).toBe(
      MODEL_SLUGS.kie["seedream/5-lite-image-to-image"]
    );
    expect(MODEL_SLUGS.fal["xai/grok-imagine-image"]).toBe(
      MODEL_SLUGS.kie["grok-imagine/text-to-image"]
    );
    expect(MODEL_SLUGS.fal["xai/grok-imagine-image/edit"]).toBe(
      MODEL_SLUGS.kie["grok-imagine/image-to-image"]
    );
    expect(MODEL_SLUGS.fal["fal-ai/wan/v2.7/text-to-image"]).toBe(
      MODEL_SLUGS.kie["wan/2-7-image"]
    );
    expect(MODEL_SLUGS.fal["fal-ai/wan/v2.7/pro/text-to-image"]).toBe(
      MODEL_SLUGS.kie["wan/2-7-image-pro"]
    );
  });

  it("shares the GPT Image slugs between openai and kie", () => {
    expect(MODEL_SLUGS.openai["gpt-image-2"]).toBe(
      MODEL_SLUGS.kie["gpt-image-2-text-to-image"]
    );
    expect(MODEL_SLUGS.nunchux["gpt-image-2"]).toBe(
      MODEL_SLUGS.openai["gpt-image-2"]
    );
    expect(MODEL_DISPLAY.nunchux["gpt-image-2"]).toBe("GPT Image 2");
    expect(MODEL_SLUGS.openai["gpt-image-2.5-sunburst"]).toBe(
      MODEL_SLUGS.kie["gpt-image-2-5-sunburst-text-to-image"]
    );
    expect(MODEL_SLUGS.openai["gpt-image-2.5-flare"]).toBe(
      MODEL_SLUGS.kie["gpt-image-2-5-flare-text-to-image"]
    );
    expect(MODEL_DISPLAY.openai["gpt-image-2.5-flare"]).toBe(
      "GPT Image 2.5 Flare"
    );
    expect(MODEL_SLUGS.openai["gpt-image-2.6-sunburst"]).toBe(
      MODEL_SLUGS.kie["gpt-image-2-6/sunburst-text-to-image"]
    );
    expect(MODEL_SLUGS.openai["gpt-image-2.6-flare"]).toBe(
      MODEL_SLUGS.kie["gpt-image-2-6/flare-text-to-image"]
    );
    expect(MODEL_DISPLAY.openai["gpt-image-2.6-sunburst"]).toBe(
      "GPT Image 2.6 Sunburst"
    );
    expect(MODEL_DISPLAY.openai["gpt-image-2.6-flare"]).toBe(
      "GPT Image 2.6 Flare"
    );
  });

  it("registers a slug for every fal pricing entry", () => {
    expect(Object.keys(MODEL_SLUGS.fal).sort()).toEqual(
      Object.keys(PRICING.fal).sort()
    );
  });

  it("registers a slug for every wavespeed pricing entry", () => {
    expect(Object.keys(MODEL_SLUGS.wavespeed).sort()).toEqual(
      Object.keys(PRICING.wavespeed).sort()
    );
    expect(Object.keys(MODEL_DISPLAY.wavespeed).sort()).toEqual(
      Object.keys(PRICING.wavespeed).sort()
    );
    expect(
      MODEL_SLUGS.wavespeed["google/gemini-3.8-flash/text-to-speech"]
    ).toBe(MODEL_SLUGS.google["gemini-3.8-flash-tts"]);
    expect(
      MODEL_DISPLAY.wavespeed["google/gemini-3.8-flash/text-to-speech"]
    ).toBe(MODEL_DISPLAY.google["gemini-3.8-flash-tts"]);
    expect(MODEL_SLUGS.wavespeed["elevenlabs/eleven-v4"]).toBe(
      MODEL_SLUGS.elevenlabs.eleven_v4
    );
    expect(MODEL_DISPLAY.wavespeed["elevenlabs/eleven-v4"]).toBe("Eleven v4");
    expect(MODEL_SLUGS.wavespeed["alibaba/happywan/image-to-video"]).toBe(
      MODEL_SLUGS.kie["happywan/video"]
    );
    expect(MODEL_DISPLAY.wavespeed["alibaba/happywan/image-to-video"]).toBe(
      MODEL_DISPLAY.kie["happywan/video"]
    );
    expect(MODEL_SLUGS.wavespeed["alibaba/happywan/image-to-video-spicy"]).toBe(
      "hws"
    );
    expect(
      MODEL_DISPLAY.wavespeed["alibaba/happywan/image-to-video-spicy"]
    ).toBe("HappyWan Spicy");
    expect(MODEL_SLUGS.wavespeed["alibaba/happywan/text-to-video"]).toBe(
      MODEL_SLUGS.kie["happywan/video"]
    );
    expect(MODEL_DISPLAY.wavespeed["alibaba/happywan/text-to-video"]).toBe(
      MODEL_DISPLAY.kie["happywan/video"]
    );
    expect(MODEL_SLUGS.wavespeed["alibaba/happywan-prime/text-to-video"]).toBe(
      MODEL_SLUGS.kie["happywan/video-prime"]
    );
    expect(
      MODEL_DISPLAY.wavespeed["alibaba/happywan-prime/text-to-video"]
    ).toBe(MODEL_DISPLAY.kie["happywan/video-prime"]);
    expect(MODEL_SLUGS.wavespeed["alibaba/happywan-prime/image-to-video"]).toBe(
      MODEL_SLUGS.kie["happywan/video-prime"]
    );
    expect(
      MODEL_DISPLAY.wavespeed["alibaba/happywan-prime/image-to-video"]
    ).toBe(MODEL_DISPLAY.kie["happywan/video-prime"]);
    expect(
      MODEL_SLUGS.wavespeed["alibaba/happywan-prime/image-to-video-spicy"]
    ).toBe("hwps");
    expect(
      MODEL_DISPLAY.wavespeed["alibaba/happywan-prime/image-to-video-spicy"]
    ).toBe("HappyWan Prime Spicy");
    expect(
      MODEL_SLUGS.wavespeed["bytedance/seedance-2.5-flash/image-to-video-spicy"]
    ).toBe("sd2p5flashs");
    expect(
      MODEL_DISPLAY.wavespeed[
        "bytedance/seedance-2.5-flash/image-to-video-spicy"
      ]
    ).toBe("Seedance 2.5 Flash Spicy");
    expect(
      MODEL_SLUGS.wavespeed["bytedance/seedance-2.5-flash/image-to-video-turbo"]
    ).toBe("sd2p5flasht");
    expect(
      MODEL_DISPLAY.wavespeed[
        "bytedance/seedance-2.5-flash/image-to-video-turbo"
      ]
    ).toBe("Seedance 2.5 Flash Turbo");
    expect(
      MODEL_SLUGS.wavespeed["bytedance/seedance-2.5-flash/motion-control"]
    ).toBe("sd2p5flash");
    expect(
      MODEL_DISPLAY.wavespeed["bytedance/seedance-2.5-flash/motion-control"]
    ).toBe("Seedance 2.5 Flash Motion Control");
    expect(MODEL_SLUGS.kie["muse/image-2-0"]).toBe(
      MODEL_SLUGS.machgen["Muse-Image-2.0"]
    );
    expect(MODEL_DISPLAY.kie["muse/image-2-0"]).toBe(
      MODEL_DISPLAY.machgen["Muse-Image-2.0"]
    );
    expect(MODEL_SLUGS.wavespeed["meta/muse-image-2/text-to-image"]).toBe(
      MODEL_SLUGS.machgen["Muse-Image-2.0"]
    );
    expect(MODEL_DISPLAY.wavespeed["meta/muse-image-2/text-to-image"]).toBe(
      MODEL_DISPLAY.machgen["Muse-Image-2.0"]
    );
    expect(MODEL_SLUGS.wavespeed["alibaba/qwen-audio-4/tts"]).toBe(
      MODEL_SLUGS.alibaba["qwen-audio-4-tts"]
    );
    expect(MODEL_DISPLAY.wavespeed["alibaba/qwen-audio-4/tts"]).toBe(
      MODEL_DISPLAY.alibaba["qwen-audio-4-tts"]
    );
    expect(MODEL_SLUGS.wavespeed["alibaba/qwen-image-3.5/edit"]).toBe(
      "qwenimg3p5"
    );
    expect(MODEL_DISPLAY.wavespeed["alibaba/qwen-image-3.5/edit"]).toBe(
      "Qwen Image 3.5 Edit"
    );
    expect(MODEL_SLUGS.fal["alibaba/qwen-image-3.5/edit"]).toBe(
      MODEL_SLUGS.wavespeed["alibaba/qwen-image-3.5/edit"]
    );
    expect(MODEL_DISPLAY.fal["alibaba/qwen-image-3.5/edit"]).toBe(
      MODEL_DISPLAY.wavespeed["alibaba/qwen-image-3.5/edit"]
    );
    expect(MODEL_SLUGS.wavespeed["alibaba/qwen-image-3.5/text-to-image"]).toBe(
      "qwenimg3p5"
    );
    expect(
      MODEL_DISPLAY.wavespeed["alibaba/qwen-image-3.5/text-to-image"]
    ).toBe("Qwen Image 3.5");
    expect(MODEL_SLUGS.fal["alibaba/qwen-image-3.5/text-to-image"]).toBe(
      MODEL_SLUGS.wavespeed["alibaba/qwen-image-3.5/text-to-image"]
    );
    expect(MODEL_DISPLAY.fal["alibaba/qwen-image-3.5/text-to-image"]).toBe(
      MODEL_DISPLAY.wavespeed["alibaba/qwen-image-3.5/text-to-image"]
    );
    expect(MODEL_SLUGS.wavespeed["meta/muse-video-2/text-to-video"]).toBe(
      MODEL_SLUGS.fal["meta/muse-video-2/text-to-video"]
    );
    expect(MODEL_DISPLAY.wavespeed["meta/muse-video-2/text-to-video"]).toBe(
      MODEL_DISPLAY.fal["meta/muse-video-2/text-to-video"]
    );
    expect(MODEL_SLUGS.wavespeed["meta/muse-video-2/reference-to-video"]).toBe(
      MODEL_SLUGS.fal["meta/muse-video-2/reference-to-video"]
    );
    expect(
      MODEL_DISPLAY.wavespeed["meta/muse-video-2/reference-to-video"]
    ).toBe(MODEL_DISPLAY.fal["meta/muse-video-2/reference-to-video"]);
    expect(MODEL_SLUGS.wavespeed["meta/muse-video-2/video-edit"]).toBe(
      MODEL_SLUGS.fal["meta/muse-video-2/video-to-video"]
    );
    expect(MODEL_DISPLAY.wavespeed["meta/muse-video-2/video-edit"]).toBe(
      MODEL_DISPLAY.fal["meta/muse-video-2/video-to-video"]
    );
    // KIE's Kling 4.5 Preview is the model fal and MachGen sell.
    expect(MODEL_SLUGS.kie["kling-4.5-preview/text-to-video"]).toBe(
      MODEL_SLUGS.fal["kling/v4.5-preview/text-to-video"]
    );
    expect(MODEL_DISPLAY.kie["kling-4.5-preview/text-to-video"]).toBe(
      MODEL_DISPLAY.fal["kling/v4.5-preview/text-to-video"]
    );
    expect(MODEL_SLUGS.kie["kling-4.5-preview/image-to-video"]).toBe(
      MODEL_SLUGS.fal["kling/v4.5-preview/image-to-video"]
    );
    expect(MODEL_DISPLAY.kie["kling-4.5-preview/image-to-video"]).toBe(
      MODEL_DISPLAY.fal["kling/v4.5-preview/image-to-video"]
    );
    expect(MODEL_SLUGS.kie["kling-4.5-preview/reference-to-video"]).toBe(
      MODEL_SLUGS.fal["kling/v4.5-preview/reference-to-video"]
    );
    expect(MODEL_DISPLAY.kie["kling-4.5-preview/reference-to-video"]).toBe(
      MODEL_DISPLAY.fal["kling/v4.5-preview/reference-to-video"]
    );
    // KIE's MAGI-2 is the model fal and WaveSpeed sell.
    for (const task of ["image-to-video", "reference-to-video"] as const) {
      expect(MODEL_SLUGS.kie[`magi-2/${task}`]).toBe(
        MODEL_SLUGS.fal[`sand-ai/magi-2/${task}`]
      );
      expect(MODEL_DISPLAY.kie[`magi-2/${task}`]).toBe(
        MODEL_DISPLAY.fal[`sand-ai/magi-2/${task}`]
      );
    }
    // KIE sells the same model as one muse/video-2-0 id for every usage.
    expect(MODEL_SLUGS.kie["muse/video-2-0"]).toBe(
      MODEL_SLUGS.fal["meta/muse-video-2/image-to-video"]
    );
    expect(MODEL_DISPLAY.kie["muse/video-2-0"]).toBe(
      MODEL_DISPLAY.fal["meta/muse-video-2/image-to-video"]
    );
    expect(MODEL_SLUGS.wavespeed["alibaba/happywan/reference-to-video"]).toBe(
      MODEL_SLUGS.fal["alibaba/happy-wan/reference-to-video"]
    );
    expect(MODEL_DISPLAY.wavespeed["alibaba/happywan/reference-to-video"]).toBe(
      MODEL_DISPLAY.fal["alibaba/happy-wan/reference-to-video"]
    );
    expect(
      MODEL_SLUGS.wavespeed["alibaba/happywan-prime/reference-to-video"]
    ).toBe(MODEL_SLUGS.fal["alibaba/happy-wan/prime/reference-to-video"]);
    expect(
      MODEL_DISPLAY.wavespeed["alibaba/happywan-prime/reference-to-video"]
    ).toBe(MODEL_DISPLAY.fal["alibaba/happy-wan/prime/reference-to-video"]);
    expect(MODEL_SLUGS.wavespeed["alibaba/happywan/video-edit"]).toBe(
      MODEL_SLUGS.fal["alibaba/happy-wan/edit-video"]
    );
    expect(MODEL_DISPLAY.wavespeed["alibaba/happywan/video-edit"]).toBe(
      MODEL_DISPLAY.fal["alibaba/happy-wan/edit-video"]
    );
    expect(MODEL_SLUGS.wavespeed["alibaba/happywan-prime/video-edit"]).toBe(
      MODEL_SLUGS.fal["alibaba/happy-wan/prime/edit-video"]
    );
    expect(MODEL_DISPLAY.wavespeed["alibaba/happywan-prime/video-edit"]).toBe(
      MODEL_DISPLAY.fal["alibaba/happy-wan/prime/edit-video"]
    );
    expect(MODEL_SLUGS.wavespeed["alibaba/happywan/video-extend"]).toBe(
      MODEL_SLUGS.fal["alibaba/happy-wan/extend-video"]
    );
    expect(MODEL_DISPLAY.wavespeed["alibaba/happywan/video-extend"]).toBe(
      MODEL_DISPLAY.fal["alibaba/happy-wan/extend-video"]
    );
    expect(MODEL_SLUGS.wavespeed["alibaba/happywan-prime/video-extend"]).toBe(
      MODEL_SLUGS.fal["alibaba/happy-wan/prime/extend-video"]
    );
    expect(MODEL_DISPLAY.wavespeed["alibaba/happywan-prime/video-extend"]).toBe(
      MODEL_DISPLAY.fal["alibaba/happy-wan/prime/extend-video"]
    );
    expect(MODEL_SLUGS.wavespeed["alibaba/wan-3.0-prime/video-extend"]).toBe(
      MODEL_SLUGS.wavespeed["alibaba/wan-3.0-prime/text-to-video"]
    );
    expect(MODEL_DISPLAY.wavespeed["alibaba/wan-3.0-prime/video-extend"]).toBe(
      "Wan 3.0 Prime Extend"
    );
    expect(MODEL_SLUGS.wavespeed["alibaba/wan-3.0/video-extend"]).toBe(
      MODEL_SLUGS.wavespeed["alibaba/wan-3.0/text-to-video"]
    );
    expect(MODEL_DISPLAY.wavespeed["alibaba/wan-3.0/video-extend"]).toBe(
      "Wan 3.0 Extend"
    );
    expect(MODEL_SLUGS.wavespeed["minimax/h3-highspeed/image-to-video"]).toBe(
      "mmh3hs"
    );
    expect(MODEL_DISPLAY.wavespeed["minimax/h3-highspeed/image-to-video"]).toBe(
      "MiniMax H3 Highspeed"
    );
    expect(MODEL_SLUGS.wavespeed["minimax/h3-highspeed/text-to-video"]).toBe(
      "mmh3hs"
    );
    expect(MODEL_DISPLAY.wavespeed["minimax/h3-highspeed/text-to-video"]).toBe(
      "MiniMax H3 Highspeed"
    );
    expect(
      MODEL_SLUGS.wavespeed["minimax/h3-highspeed/reference-to-video"]
    ).toBe("mmh3hs");
    expect(
      MODEL_DISPLAY.wavespeed["minimax/h3-highspeed/reference-to-video"]
    ).toBe("MiniMax H3 Highspeed");
    expect(MODEL_SLUGS.wavespeed["minimax/h3-lite/text-to-video"]).toBe(
      "mmh3lite"
    );
    expect(MODEL_DISPLAY.wavespeed["minimax/h3-lite/text-to-video"]).toBe(
      "MiniMax H3 Lite"
    );
    expect(MODEL_SLUGS.wavespeed["minimax/h3-lite/image-to-video"]).toBe(
      "mmh3lite"
    );
    expect(MODEL_DISPLAY.wavespeed["minimax/h3-lite/image-to-video"]).toBe(
      "MiniMax H3 Lite"
    );
    expect(MODEL_SLUGS.wavespeed["minimax/h3-lite/reference-to-video"]).toBe(
      "mmh3lite"
    );
    expect(MODEL_DISPLAY.wavespeed["minimax/h3-lite/reference-to-video"]).toBe(
      "MiniMax H3 Lite"
    );
    expect(
      MODEL_SLUGS.wavespeed[
        "wavespeed-ai/minimax-h3-singularity/image-to-video"
      ]
    ).toBe("mmh3singularity");
    expect(
      MODEL_DISPLAY.wavespeed[
        "wavespeed-ai/minimax-h3-singularity/image-to-video"
      ]
    ).toBe("MiniMax H3 Singularity");
    expect(
      MODEL_SLUGS.wavespeed[
        "wavespeed-ai/minimax-h3-singularity/reference-to-video"
      ]
    ).toBe(
      MODEL_SLUGS.wavespeed[
        "wavespeed-ai/minimax-h3-singularity/image-to-video"
      ]
    );
    expect(
      MODEL_DISPLAY.wavespeed[
        "wavespeed-ai/minimax-h3-singularity/reference-to-video"
      ]
    ).toBe("MiniMax H3 Singularity");
    expect(
      MODEL_SLUGS.wavespeed["wavespeed-ai/minimax-h3/image-to-video"]
    ).toBe(MODEL_SLUGS.wavespeed["wavespeed-ai/minimax-h3/video-edit"]);
    expect(
      MODEL_DISPLAY.wavespeed["wavespeed-ai/minimax-h3/image-to-video"]
    ).toBe("MiniMax H3 Open Weights");
    expect(MODEL_SLUGS.wavespeed["wavespeed-ai/minimax-h3/text-to-video"]).toBe(
      MODEL_SLUGS.wavespeed["wavespeed-ai/minimax-h3/video-edit"]
    );
    expect(
      MODEL_DISPLAY.wavespeed["wavespeed-ai/minimax-h3/text-to-video"]
    ).toBe("MiniMax H3 Open Weights");
    expect(
      MODEL_SLUGS.wavespeed["wavespeed-ai/minimax-h3/reference-to-video"]
    ).toBe(MODEL_SLUGS.wavespeed["wavespeed-ai/minimax-h3/video-edit"]);
    expect(
      MODEL_DISPLAY.wavespeed["wavespeed-ai/minimax-h3/reference-to-video"]
    ).toBe("MiniMax H3 Open Weights");
    expect(MODEL_SLUGS.wavespeed["alibaba/happywan/motion-control"]).toBe(
      MODEL_SLUGS.kie["happywan/video"]
    );
    expect(MODEL_DISPLAY.wavespeed["alibaba/happywan/motion-control"]).toBe(
      "HappyWan Motion Control"
    );
    expect(MODEL_SLUGS.wavespeed["alibaba/happywan-prime/motion-control"]).toBe(
      MODEL_SLUGS.kie["happywan/video-prime"]
    );
    expect(
      MODEL_DISPLAY.wavespeed["alibaba/happywan-prime/motion-control"]
    ).toBe("HappyWan Prime Motion Control");
    expect(MODEL_SLUGS.wavespeed["alibaba/happywan/talking-avatar"]).toBe(
      MODEL_SLUGS.kie["happywan/video"]
    );
    expect(MODEL_DISPLAY.wavespeed["alibaba/happywan/talking-avatar"]).toBe(
      "HappyWan Talking Avatar"
    );
    expect(MODEL_SLUGS.wavespeed["alibaba/happywan-prime/talking-avatar"]).toBe(
      MODEL_SLUGS.kie["happywan/video-prime"]
    );
    expect(
      MODEL_DISPLAY.wavespeed["alibaba/happywan-prime/talking-avatar"]
    ).toBe("HappyWan Prime Talking Avatar");
    expect(MODEL_SLUGS.wavespeed["pixverse/pixverse-v7/text-to-video"]).toBe(
      MODEL_SLUGS.fal["pixverse/v7/text-to-video"]
    );
    expect(MODEL_SLUGS.wavespeed["pixverse/pixverse-v7/text-to-video"]).toBe(
      MODEL_SLUGS.kie["pixverse-v7/text-to-video"]
    );
    expect(MODEL_DISPLAY.wavespeed["pixverse/pixverse-v7/text-to-video"]).toBe(
      MODEL_DISPLAY.fal["pixverse/v7/text-to-video"]
    );
    expect(MODEL_SLUGS.wavespeed["pixverse/pixverse-v7/image-to-video"]).toBe(
      MODEL_SLUGS.fal["pixverse/v7/image-to-video"]
    );
    expect(MODEL_SLUGS.wavespeed["pixverse/pixverse-v7/image-to-video"]).toBe(
      MODEL_SLUGS.kie["pixverse-v7/image-to-video"]
    );
    expect(MODEL_DISPLAY.wavespeed["pixverse/pixverse-v7/image-to-video"]).toBe(
      MODEL_DISPLAY.fal["pixverse/v7/image-to-video"]
    );
    expect(
      MODEL_SLUGS.wavespeed["pixverse/pixverse-v7/reference-to-video"]
    ).toBe(MODEL_SLUGS.fal["pixverse/v7/reference-to-video"]);
    expect(
      MODEL_SLUGS.wavespeed["pixverse/pixverse-v7/reference-to-video"]
    ).toBe(MODEL_SLUGS.kie["pixverse-v7/reference-to-video"]);
    expect(
      MODEL_DISPLAY.wavespeed["pixverse/pixverse-v7/reference-to-video"]
    ).toBe(MODEL_DISPLAY.fal["pixverse/v7/reference-to-video"]);
    expect(
      MODEL_SLUGS.wavespeed["black-forest-labs/flux-3.1-video/video-edit"]
    ).toBe(MODEL_SLUGS.fal["blackforestlabs/flux-3.1/reference-to-video"]);
    expect(
      MODEL_DISPLAY.wavespeed["black-forest-labs/flux-3.1-video/video-edit"]
    ).toBe("FLUX 3.1 Video Edit");
    expect(
      MODEL_SLUGS.wavespeed["black-forest-labs/flux-3.1-video/text-to-video"]
    ).toBe(MODEL_SLUGS.fal["blackforestlabs/flux-3.1/text-to-video"]);
    expect(
      MODEL_DISPLAY.wavespeed["black-forest-labs/flux-3.1-video/text-to-video"]
    ).toBe(MODEL_DISPLAY.fal["blackforestlabs/flux-3.1/text-to-video"]);
    expect(
      MODEL_SLUGS.wavespeed["black-forest-labs/flux-3.1-video/image-to-video"]
    ).toBe(MODEL_SLUGS.fal["blackforestlabs/flux-3.1/image-to-video"]);
    expect(
      MODEL_DISPLAY.wavespeed["black-forest-labs/flux-3.1-video/image-to-video"]
    ).toBe(MODEL_DISPLAY.fal["blackforestlabs/flux-3.1/image-to-video"]);
    expect(
      MODEL_SLUGS.wavespeed[
        "black-forest-labs/flux-3.1-video/reference-to-video"
      ]
    ).toBe(MODEL_SLUGS.fal["blackforestlabs/flux-3.1/reference-to-video"]);
    expect(
      MODEL_DISPLAY.wavespeed[
        "black-forest-labs/flux-3.1-video/reference-to-video"
      ]
    ).toBe(MODEL_DISPLAY.fal["blackforestlabs/flux-3.1/reference-to-video"]);
    expect(MODEL_SLUGS.wavespeed["elevenlabs/eleven-v4-turbo"]).toBe(
      MODEL_SLUGS.elevenlabs.eleven_v4_turbo
    );
    expect(MODEL_DISPLAY.wavespeed["elevenlabs/eleven-v4-turbo"]).toBe(
      "Eleven v4 Turbo"
    );
    expect(MODEL_SLUGS.wavespeed["elevenlabs/music"]).toBe(
      MODEL_SLUGS.elevenlabs.music
    );
    expect(MODEL_DISPLAY.wavespeed["elevenlabs/music"]).toBe("Eleven Music");
    expect(MODEL_SLUGS.wavespeed["elevenlabs/music-v2"]).toBe(
      MODEL_SLUGS.fal["elevenlabs/music/v2"]
    );
    expect(MODEL_DISPLAY.wavespeed["elevenlabs/music-v2"]).toBe(
      "Eleven Music v2"
    );
    expect(MODEL_SLUGS.wavespeed["elevenlabs/scribe-v3"]).toBe(
      MODEL_SLUGS.elevenlabs.scribe_v3
    );
    expect(MODEL_DISPLAY.wavespeed["elevenlabs/scribe-v3"]).toBe("Scribe v3");
    expect(MODEL_SLUGS.wavespeed["heygen/voice"]).toBe(
      MODEL_SLUGS.fal["heygen/heygen-voice"]
    );
    expect(MODEL_DISPLAY.wavespeed["heygen/voice"]).toBe("HeyGen Voice");
    expect(MODEL_SLUGS.wavespeed["heygen/voice/turbo"]).toBe(
      MODEL_SLUGS.fal["heygen/heygen-voice/turbo"]
    );
    expect(MODEL_DISPLAY.wavespeed["heygen/voice/turbo"]).toBe(
      "HeyGen Voice Turbo"
    );
    expect(MODEL_SLUGS.wavespeed["mureka-ai/mureka-v9/generate-bgm"]).toBe(
      MODEL_SLUGS.fal["mureka/api/generate/song"]
    );
    expect(MODEL_DISPLAY.wavespeed["mureka-ai/mureka-v9/generate-bgm"]).toBe(
      "Mureka V9 BGM"
    );
    expect(MODEL_SLUGS.wavespeed["mureka-ai/mureka-v9/generate-song"]).toBe(
      MODEL_SLUGS.fal["mureka/api/generate/song"]
    );
    expect(MODEL_DISPLAY.wavespeed["mureka-ai/mureka-v9/generate-song"]).toBe(
      "Mureka V9 Song"
    );
    expect(MODEL_SLUGS.wavespeed["google/lyria-3-pro/music"]).toBe(
      MODEL_SLUGS.fal["fal-ai/lyria3/pro"]
    );
    expect(MODEL_DISPLAY.wavespeed["google/lyria-3-pro/music"]).toBe(
      "Lyria 3 Pro"
    );
    expect(MODEL_SLUGS.wavespeed["google/lyria-3.5/music"]).toBe(
      MODEL_SLUGS.fal["google/lyria-3.5"]
    );
    expect(MODEL_DISPLAY.wavespeed["google/lyria-3.5/music"]).toBe(
      MODEL_DISPLAY.fal["google/lyria-3.5"]
    );
    expect(MODEL_SLUGS.wavespeed["ace-music/ace-music-v1"]).toBe("acemusicv1");
    expect(MODEL_DISPLAY.wavespeed["ace-music/ace-music-v1"]).toBe(
      "ACE Music v1"
    );
    expect(MODEL_SLUGS.wavespeed["google/lyria-4/music"]).toBe("lyria4");
    expect(MODEL_DISPLAY.wavespeed["google/lyria-4/music"]).toBe("Lyria 4");
    expect(MODEL_SLUGS.fal["google/lyria-4"]).toBe("lyria4");
    expect(MODEL_DISPLAY.fal["google/lyria-4"]).toBe("Lyria 4");
    expect(MODEL_SLUGS.wavespeed["mureka-ai/mureka-v9.5/generate-bgm"]).toBe(
      MODEL_SLUGS.fal["mureka/api/generate/song"]
    );
    expect(MODEL_DISPLAY.wavespeed["mureka-ai/mureka-v9.5/generate-bgm"]).toBe(
      "Mureka V9.5 BGM"
    );
    expect(MODEL_SLUGS.wavespeed["mureka-ai/mureka-v9.5/generate-song"]).toBe(
      MODEL_SLUGS.fal["mureka/api/generate/song"]
    );
    expect(MODEL_DISPLAY.wavespeed["mureka-ai/mureka-v9.5/generate-song"]).toBe(
      "Mureka V9.5 Song"
    );
    expect(MODEL_SLUGS.wavespeed["mureka-ai/mureka-v9.5/prompt-to-song"]).toBe(
      MODEL_SLUGS.fal["mureka/api/generate/song"]
    );
    expect(
      MODEL_DISPLAY.wavespeed["mureka-ai/mureka-v9.5/prompt-to-song"]
    ).toBe("Mureka V9.5 Prompt-to-Song");
    expect(MODEL_SLUGS.wavespeed["mureka-ai/mureka-v9.6/generate-bgm"]).toBe(
      MODEL_SLUGS.fal["mureka/v9.6/generate/instrumental"]
    );
    expect(MODEL_DISPLAY.wavespeed["mureka-ai/mureka-v9.6/generate-bgm"]).toBe(
      "Mureka V9.6 BGM"
    );
    expect(MODEL_SLUGS.wavespeed["mureka-ai/mureka-v9.6/generate-song"]).toBe(
      MODEL_SLUGS.fal["mureka/v9.6/generate/song"]
    );
    expect(MODEL_DISPLAY.wavespeed["mureka-ai/mureka-v9.6/generate-song"]).toBe(
      "Mureka V9.6 Song"
    );
  });

  it("registers a slug for every nunchux pricing entry", () => {
    expect(Object.keys(MODEL_SLUGS.nunchux).sort()).toEqual(
      Object.keys(PRICING.nunchux).sort()
    );
    expect(Object.keys(MODEL_DISPLAY.nunchux).sort()).toEqual(
      Object.keys(PRICING.nunchux).sort()
    );
  });

  it("has kie models", () => {
    expect(MODEL_SLUGS.kie).toMatchObject({
      "bytedance/seedance-2": "sd2",
      "bytedance/seedance-2-fast": "sd2f",
      "bytedance/seedance-2-mini": "sd2m",
      "kling-3.0/video": "kling3",
      "kling-3.0/video/std": "kling3s",
      "kling-3.0/video/pro": "kling3p",
      "kling-3.0/motion-control": "kling3mc",
      "kling/v3-turbo-image-to-video": "kling3t",
      "kling/v3-turbo-text-to-video": "kling3t",
      "kling-3.0-omni/text-to-video": "klingo3",
      "kling-3.0-omni/image-to-video": "klingo3",
      "kling-3.0-omni/reference-to-video": "klingo3r",
      "kling-3.0-omni/transformation": "klingo3x",
      "wan/2-2-a14b-text-to-video-turbo": "wan2p2",
      "wan/2-2-a14b-image-to-video-turbo": "wan2p2",
      "wan/2-2-a14b-speech-to-video-turbo": "wan2p2",
      "wan/2-2-animate-move": "wan2p2",
      "wan/2-2-animate-replace": "wan2p2",
      "wan/2-5-text-to-video": "wan2p5",
      "wan/2-5-image-to-video": "wan2p5",
      // Standard and Flash have different rates and family slugs.
      "wan/2-6-flash-image-to-video": "wan2p6f",
      "wan/2-6-flash-video-to-video": "wan2p6f",
      "wan/2-6-text-to-video": "wan2p6",
      "wan/2-6-image-to-video": "wan2p6",
      "wan/2-6-video-to-video": "wan2p6",
      "wan/2-7-text-to-video": "wan2p7",
      "grok-imagine/text-to-video": "grok",
      "happyhorse/text-to-video": "hh",
      "happyhorse-1-1/text-to-video": "hh1p1",
      "minimax-h3/text-to-video": "mmh3",
      "minimax-h3/image-to-video": "mmh3",
      "minimax-h3/reference-to-video": "mmh3",
      "omnihuman-1-5": "oh1p5",
      "volcengine/video-to-video-lip-sync": "vlipsync",
      "nano-banana": "nb",
      "nano-banana-2": "nb2",
      "nano-banana-pro": "nbp",
      "suno/generate": "suno",
    });
  });

  it("has openai models", () => {
    expect(MODEL_SLUGS.openai).toMatchObject({
      "gpt-6.3-astra": "gpt6p3astra",
      "gpt-5.6-sol": "gpt5p6sol",
      "gpt-realtime-2.1": "gptrt2p1",
      "gpt-5": "gpt5",
      "gpt-5-mini": "gpt5m",
      "gpt-5-nano": "gpt5n",
      "gpt-4.1": "gpt4p1",
      "gpt-4o": "gpt4o",
      "gpt-4o-mini": "gpt4om",
      o3: "o3",
      "o4-mini": "o4m",
    });
  });

  it("has anthropic models", () => {
    expect(MODEL_SLUGS.anthropic).toMatchObject({
      "claude-fable-5-2": "fable5p2",
      "claude-opus-4": "opus4",
      "claude-sonnet-4": "sonnet4",
      "claude-haiku-3-5": "haiku3p5",
    });
  });

  it("has xai models", () => {
    expect(MODEL_SLUGS.xai).toMatchObject({
      "grok-build-0.1": "grokbuild01",
      "grok-code-fast-1": "grokbuild01",
      "grok-3": "grok3",
      "grok-4": "grok4",
      "grok-4-fast": "grok4f",
      "grok-voice-3.0": "grokvoice3p0",
      "speech-to-text-streaming": "speechtotextstreaming",
    });
  });

  it("has alibaba models", () => {
    expect(MODEL_SLUGS.alibaba).toMatchObject({
      "qwen3.5-0.8b": "qwen3p5",
      "qwen3.6-plus": "qwen3p6",
      "qwen-image-2.0": "qwen2",
      "wan2.7-image": "wan2p7",
      "wan2.7-image-pro": "wan2p7p",
      "wan2.7-i2v": "wan2p7",
      "wan2.7-i2v-2026-04-25": "wan2p7",
      "wan2.7-videoedit": "wan2p7",
      "fun-asr-realtime": "funasrrealtime",
      "qwen-audio-3.1-asr-flash-message": "qwenaudio3p1asrflashmessage",
      "qwen-audio-4-asr-streaming": "qwenaudio4asrstreaming",
      "qwen-audio-4-asr": "qwenaudio4asr",
      "qwen-audio-4-tts": "qwenaudio4tts",
      "qwen-audio-3.1-tts-plus": "qwenaudio3p1ttsplus",
      "qwen-audio-3.1-tts-flash": "qwenaudio3p1ttsflash",
      "qwen-audio-3.0-realtime-plus": "qwenaudio3p0realtimeplus",
      "qwen-audio-4-live": "qwenaudio4live",
    });
    expect(modelSlug("alibaba", "qwen-audio-4-live")).toBe("qwenaudio4live");
    expect(modelDisplay("alibaba", "qwen-audio-4-live")).toBe(
      "Qwen Audio 4 Live"
    );
    expect(modelSlug("alibaba", "qwen-audio-3.0-realtime-plus")).toBe(
      "qwenaudio3p0realtimeplus"
    );
    expect(modelDisplay("alibaba", "qwen-audio-3.0-realtime-plus")).toBe(
      "Qwen Audio 3.0 Realtime Plus"
    );
    expect(modelSlug("alibaba", "qwen-audio-3.1-asr-flash-message")).toBe(
      "qwenaudio3p1asrflashmessage"
    );
    expect(modelDisplay("alibaba", "qwen-audio-3.1-asr-flash-message")).toBe(
      "Qwen Audio 3.1 ASR Flash Message"
    );
    expect(modelSlug("alibaba", "qwen-audio-4-asr-streaming")).toBe(
      "qwenaudio4asrstreaming"
    );
    expect(modelDisplay("alibaba", "qwen-audio-4-asr-streaming")).toBe(
      "Qwen Audio 4 ASR Streaming"
    );
    expect(modelSlug("alibaba", "qwen-audio-4-asr")).toBe("qwenaudio4asr");
    expect(modelDisplay("alibaba", "qwen-audio-4-asr")).toBe(
      "Qwen Audio 4 ASR"
    );
    expect(modelSlug("alibaba", "fun-asr-realtime")).toBe("funasrrealtime");
    expect(modelDisplay("alibaba", "fun-asr-realtime")).toBe(
      "Fun-ASR-Realtime"
    );
    expect(modelSlug("alibaba", "qwen-audio-4-tts")).toBe("qwenaudio4tts");
    expect(modelDisplay("alibaba", "qwen-audio-4-tts")).toBe(
      "Qwen-Audio-4-TTS"
    );
    expect(modelSlug("alibaba", "qwen-audio-3.1-tts-plus")).toBe(
      "qwenaudio3p1ttsplus"
    );
    expect(modelDisplay("alibaba", "qwen-audio-3.1-tts-plus")).toBe(
      "Qwen-Audio-3.1-TTS-Plus"
    );
    expect(modelSlug("alibaba", "qwen-audio-3.1-tts-flash")).toBe(
      "qwenaudio3p1ttsflash"
    );
    expect(modelDisplay("alibaba", "qwen-audio-3.1-tts-flash")).toBe(
      "Qwen-Audio-3.1-TTS-Flash"
    );
    expect(modelSlug("fal", "alibaba/qwen-audio-3.1-tts/plus")).toBe(
      "qwenaudio3p1ttsplus"
    );
    expect(modelDisplay("fal", "alibaba/qwen-audio-3.1-tts/plus")).toBe(
      "Qwen-Audio-3.1-TTS-Plus"
    );
  });

  it("has fireworks models", () => {
    expect(MODEL_SLUGS.fireworks).toMatchObject({
      "deepseek-v3": "ds3",
      "deepseek-v4-pro": "ds4p",
      "glm-5": "glm5",
      "kimi-k2.6": "kimi2p6",
    });
  });

  it("has elevenlabs models", () => {
    expect(MODEL_SLUGS.elevenlabs).toMatchObject({
      eleven_flash_v2_5: "elf2p5",
      eleven_turbo_v2_5: "elt2p5",
      eleven_multilingual_v2: "elml2",
      eleven_multilingual_v3: "elml3",
      scribe_v3: "scribe3",
      scribe_v2: "scribe2",
      scribe_v2_medical: "scribe2m",
      scribe_v2_realtime: "scribe2rt",
      scribe_v3_live: "scribe3live",
      eleven_realtime_v1_max: "elrt1max",
      eleven_realtime_v1_mini: "elrt1mini",
    });
    expect(MODEL_SLUGS.elevenlabs.scribe_v2).toBe(
      MODEL_SLUGS.fal["fal-ai/elevenlabs/speech-to-text/scribe-v2"]
    );
  });

  it("has kimicoding models", () => {
    expect(MODEL_SLUGS.kimicoding).toMatchObject({
      "kimi-k2": "kimi2",
      "kimi-k2.5": "kimi2p5",
      "kimi-k2.6": "kimi2p6",
    });
  });
});

describe("modelSlug", () => {
  it("returns correct slug for openai gpt-5", () => {
    expect(modelSlug("openai", "gpt-5")).toBe("gpt5");
  });

  it("returns correct slug for anthropic claude-opus-4", () => {
    expect(modelSlug("anthropic", "claude-opus-4")).toBe("opus4");
  });

  it("returns correct slug for xai grok-4", () => {
    expect(modelSlug("xai", "grok-4")).toBe("grok4");
  });

  it("returns correct slug for xai grok-4.6", () => {
    expect(modelSlug("xai", "grok-4.6")).toBe("grok4p6");
  });

  it("returns shared slug for xai grok build aliases", () => {
    expect(modelSlug("xai", "grok-build-0.1")).toBe("grokbuild01");
    expect(modelSlug("xai", "grok-code-fast-1")).toBe("grokbuild01");
  });

  it.each(["veo3", "veo3_fast"] as const)(
    "rejects retired KIE model %s",
    (model) => {
      expect(() =>
        // @ts-expect-error — retired ids are absent from the model union
        modelSlug("kie", model)
      ).toThrow(`No slug registered for kie/${model}`);
    }
  );

  it("returns shared slug for kie Kling 3.0 Turbo variants", () => {
    expect(modelSlug("kie", "kling/v3-turbo-image-to-video")).toBe("kling3t");
    expect(modelSlug("kie", "kling/v3-turbo-text-to-video")).toBe("kling3t");
  });

  it.each([
    {
      model: "kling-3.0-omni/text-to-video",
      slug: "klingo3",
      display: "Kling 3.0 Omni Text-to-Video",
    },
    {
      model: "kling-3.0-omni/image-to-video",
      slug: "klingo3",
      display: "Kling 3.0 Omni Image-to-Video",
    },
    {
      model: "kling-3.0-omni/reference-to-video",
      slug: "klingo3r",
      display: "Kling 3.0 Omni Reference-to-Video",
    },
    {
      model: "kling-3.0-omni/transformation",
      slug: "klingo3x",
      display: "Kling 3.0 Omni Transformation",
    },
  ])("resolves $model slug and display", ({ model, slug, display }) => {
    expect(modelSlug("kie", model as never)).toBe(slug);
    expect(modelDisplay("kie", model as never)).toBe(display);
  });

  it.each([
    {
      model: "gpt-image-2-5-flare-text-to-image",
      slug: "gi2p5fl",
      display: "GPT Image 2.5 Flare",
    },
    {
      model: "gpt-image-2-5-flare-image-to-image",
      slug: "gi2p5fl",
      display: "GPT Image 2.5 Flare Edit",
    },
    {
      model: "gpt-image-2-5-sunburst-text-to-image",
      slug: "gi2p5sb",
      display: "GPT Image 2.5 Sunburst",
    },
    {
      model: "gpt-image-2-5-sunburst-image-to-image",
      slug: "gi2p5sb",
      display: "GPT Image 2.5 Sunburst Edit",
    },
    {
      model: "google/gemini-omni-flash-1-1",
      slug: "geminiomni1p1f",
      display: "Gemini Omni 1.1 Flash",
    },
    {
      model: "google/gemini-omni-flash-1-2",
      slug: "geminiomni1p2f",
      display: "Gemini Omni 1.2 Flash",
    },
    {
      model: "bytedance/seedance-2-5-flash",
      slug: "sd2p5flash",
      display: "Seedance 2.5 Flash",
    },
    {
      model: "bytedance/seedance-2-6",
      slug: "sd2p6",
      display: "Seedance 2.6",
    },
    {
      model: "bytedance/seedance-2-6-flash",
      slug: "sd2p6flash",
      display: "Seedance 2.6 Flash",
    },
    {
      model: "ltx/2-5-fast-text-to-video",
      slug: "ltx2p5fast",
      display: "LTX 2.5 Fast",
    },
    {
      model: "ltx/2-5-fast-image-to-video",
      slug: "ltx2p5fast",
      display: "LTX 2.5 Fast",
    },
    {
      model: "ltx/2-5-fast-audio-to-video",
      slug: "ltx2p5fast",
      display: "LTX 2.5 Fast",
    },
    {
      model: "ltx/2-5-pro-text-to-video",
      slug: "ltx2p5pro",
      display: "LTX 2.5 Pro",
    },
    {
      model: "happywan/video",
      slug: "hw",
      display: "HappyWan",
    },
    {
      model: "happywan/video-prime",
      slug: "hwp",
      display: "HappyWan Prime",
    },
    {
      model: "ltx/2-5-pro-image-to-video",
      slug: "ltx2p5pro",
      display: "LTX 2.5 Pro",
    },
    {
      model: "longcat/avatar-1-6",
      slug: "longcatav1p6",
      display: "LongCat Avatar 1.6",
    },
    {
      model: "nvidia/nemotron-3-5-transcribe",
      slug: "nemotron3p5transcribe",
      display: "Nemotron 3.5 Transcribe",
    },
    {
      model: "bytedance/seed-audio-1-5-text-to-audio",
      slug: "seedaudio1p5tta",
      display: "Seed Audio 1.5 Text to Audio",
    },
    {
      model: "seedream/5-5-image-to-image",
      slug: "sd5p5",
      display: "Seedream 5.5 Edit",
    },
    {
      model: "seedream/5-5-text-to-image",
      slug: "sd5p5",
      display: "Seedream 5.5",
    },
    {
      model: "seedream/5-5-layer-decomposition",
      slug: "sd5p5",
      display: "Seedream 5.5 Layer Decomposition",
    },
    {
      model: "minimax-h3/text-to-image",
      slug: "mmh3i",
      display: "MiniMax H3 Image",
    },
    {
      model: "minimax-h3/image-edit",
      slug: "mmh3i",
      display: "MiniMax H3 Image Edit",
    },
    {
      model: "kling-4.0/flash-keyframe-to-video",
      slug: "kling4f",
      display: "Kling 4.0 Flash Keyframe-to-Video",
    },
    {
      model: "kling-4.0/flash-reference-to-video",
      slug: "kling4f",
      display: "Kling 4.0 Flash Reference-to-Video",
    },
    {
      model: "gpt-image-2-6/economy-text-to-image",
      slug: "gi2p6ec",
      display: "GPT Image 2.6 Economy",
    },
    {
      model: "gpt-image-2-6/economy-image-to-image",
      slug: "gi2p6ec",
      display: "GPT Image 2.6 Economy Edit",
    },
    // The slug and name fal, WaveSpeed, Nunchux and Google already give
    // Nano Banana 3.
    { model: "nano-banana-3", slug: "nb3", display: "Nano Banana 3" },
    {
      model: "nano-banana-3-layer-decomposition",
      slug: "nb3",
      display: "Nano Banana 3 Layer Decomposition",
    },
    {
      model: "nano-banana-3-upscale",
      slug: "nb3",
      display: "Nano Banana 3 Upscale",
    },
    {
      model: "pixverse-v7/text-to-video",
      slug: "pixv7",
      display: "PixVerse V7",
    },
    {
      model: "pixverse-v7/image-to-video",
      slug: "pixv7",
      display: "PixVerse V7",
    },
    {
      model: "pixverse-v7/reference-to-video",
      slug: "pixv7",
      display: "PixVerse V7",
    },
    {
      model: "nano-banana-3-segment",
      slug: "nb3",
      display: "Nano Banana 3 Segment",
    },
  ])("resolves $model slug and display", ({ model, slug, display }) => {
    expect(modelSlug("kie", model as never)).toBe(slug);
    expect(modelDisplay("kie", model as never)).toBe(display);
  });

  it("resolves kie lip-sync models without throwing", () => {
    expect(() => modelSlug("kie", "omnihuman-1-5")).not.toThrow();
    expect(modelSlug("kie", "omnihuman-1-5")).toBe("oh1p5");
    expect(modelSlug("kie", "volcengine/video-to-video-lip-sync")).toBe(
      "vlipsync"
    );
  });

  it("returns correct slug for alibaba qwen3.6-plus", () => {
    expect(modelSlug("alibaba", "qwen3.6-plus")).toBe("qwen3p6");
  });

  it("shares Wan 2.7 image and Wan 3.0 video slugs across Alibaba and KIE", () => {
    expect(modelSlug("alibaba", "wan2.7-image")).toBe(
      modelSlug("kie", "wan/2-7-image")
    );
    expect(modelSlug("alibaba", "wan2.7-image-pro")).toBe(
      modelSlug("kie", "wan/2-7-image-pro")
    );
    expect(modelSlug("alibaba", "wan3.0-video")).toBe(
      modelSlug("kie", "wan/3-0-video")
    );
    expect(modelSlug("alibaba", "wan3.0-video-prime")).toBe(
      modelSlug("kie", "wan/3-0-video-prime")
    );
    expect(modelSlug("alibaba", "happywan")).toBe("hw");
    expect(modelSlug("alibaba", "happywan")).toBe(
      modelSlug("kie", "happywan/video")
    );
    expect(modelSlug("alibaba", "happywan-prime-us")).toBe("hwp");
    expect(modelSlug("alibaba", "happywan-prime-us")).toBe(
      modelSlug("fal", "alibaba/happy-wan/us/prime/text-to-video")
    );
    expect(modelSlug("alibaba", "happywan-prime")).toBe("hwp");
    expect(modelSlug("alibaba", "happywan-prime")).toBe(
      modelSlug("kie", "happywan/video-prime")
    );
    expect(modelSlug("alibaba", "happyhorse-1.0-video-edit")).toBe("hh");
    expect(modelSlug("alibaba", "happyhorse-1.0-video-edit")).toBe(
      modelSlug("nunchux", "happyhorse-1.0-video-edit")
    );
  });

  it("returns distinct slugs for xai grok imagine media models", () => {
    expect(modelSlug("xai", "grok-imagine-video")).toBe("grokimgv");
    expect(modelSlug("xai", "grok-imagine-video-1.5")).toBe("grokimgv1p5");
    // The preview id is the same model variant, so it shares the slug.
    expect(modelSlug("xai", "grok-imagine-video-1.5-preview")).toBe(
      "grokimgv1p5"
    );
    expect(modelSlug("xai", "grok-imagine-image")).toBe("grokimgi");
    expect(modelSlug("xai", "grok-imagine-image-quality")).toBe("grokimgiq");
    expect(modelSlug("xai", "grok-imagine-image-2.0")).toBe("grokimgi2p0");
    // The lite model shares its slug with fal's resale of it.
    expect(modelSlug("xai", "grok-imagine-video-1.5-lite")).toBe(
      MODEL_SLUGS.fal["xai/grok-imagine-video/v1.5/lite/text-to-video"]
    );
  });

  it("returns correct slug for fireworks deepseek-v3", () => {
    expect(modelSlug("fireworks", "deepseek-v3")).toBe("ds3");
  });

  it("returns correct slug for elevenlabs eleven_flash_v2_5", () => {
    expect(modelSlug("elevenlabs", "eleven_flash_v2_5")).toBe("elf2p5");
  });

  it("returns correct slug for kimicoding kimi-k2.6", () => {
    expect(modelSlug("kimicoding", "kimi-k2.6")).toBe("kimi2p6");
  });

  it("throws for unknown provider", () => {
    expect(() =>
      // @ts-expect-error — testing invalid input
      modelSlug("unknown-provider", "some-model")
    ).toThrow();
  });

  it("throws for unknown model within valid provider", () => {
    expect(() =>
      // @ts-expect-error — testing invalid input
      modelSlug("openai", "nonexistent-model")
    ).toThrow(/No slug registered/);
  });

  it("throws message includes provider and model", () => {
    expect(() =>
      // @ts-expect-error — testing invalid input
      modelSlug("openai", "fake-model")
    ).toThrow(
      "No slug registered for openai/fake-model — add it to packages/provider/cost/src/slugs.ts"
    );
  });
});

describe("MODEL_DISPLAY", () => {
  it("mirrors MODEL_SLUGS provider keys", () => {
    expect(Object.keys(MODEL_DISPLAY)).toEqual(Object.keys(MODEL_SLUGS));
  });

  it("has openai display names", () => {
    expect(MODEL_DISPLAY.openai).toMatchObject({
      "gpt-6.3-astra": "GPT-6.3 Astra",
      "gpt-5.6-sol": "GPT-5.6 Sol",
      "gpt-realtime-2.1": "GPT Realtime 2.1",
      "gpt-5": "GPT-5",
      "gpt-5-mini": "GPT-5 Mini",
      "gpt-5-nano": "GPT-5 Nano",
      "gpt-4.1": "GPT-4.1",
      "gpt-4o": "GPT-4o",
      "gpt-4o-mini": "GPT-4o Mini",
      o3: "o3",
      "o4-mini": "o4 Mini",
    });
  });

  it("has kie display names", () => {
    expect(MODEL_DISPLAY.kie).toMatchObject({
      "bytedance/seedance-2": "Seedance 2",
      "bytedance/seedance-2-mini": "Seedance 2 Mini",
      "kling-3.0/video": "Kling 3.0",
      "kling-3.0/video/pro": "Kling 3.0 Pro",
      "kling/v3-turbo-image-to-video": "Kling 3.0 Turbo",
      "kling/v3-turbo-text-to-video": "Kling 3.0 Turbo",
      "kling-3.0-omni/text-to-video": "Kling 3.0 Omni Text-to-Video",
      "kling-3.0-omni/image-to-video": "Kling 3.0 Omni Image-to-Video",
      "kling-3.0-omni/reference-to-video": "Kling 3.0 Omni Reference-to-Video",
      "kling-3.0-omni/transformation": "Kling 3.0 Omni Transformation",
      // The turbo trio and the animate pair share the wan2p2 slug; display
      // carries the op the slug deliberately drops.
      "wan/2-2-a14b-text-to-video-turbo": "Wan 2.2",
      "wan/2-2-a14b-speech-to-video-turbo": "Wan 2.2",
      "wan/2-2-animate-move": "Wan 2.2 Animate",
      "wan/2-2-animate-replace": "Wan 2.2 Animate",
      "wan/2-5-text-to-video": "Wan 2.5",
      "wan/2-5-image-to-video": "Wan 2.5",
      "wan/2-6-text-to-video": "Wan 2.6",
      "wan/2-6-image-to-video": "Wan 2.6",
      "wan/2-6-video-to-video": "Wan 2.6",
      "happyhorse-1-1/text-to-video": "HappyHorse 1.1",
      "minimax-h3/text-to-video": "MiniMax H3",
      "minimax-h3/image-to-video": "MiniMax H3",
      "minimax-h3/reference-to-video": "MiniMax H3",
      "omnihuman-1-5": "OmniHuman 1.5",
      "volcengine/video-to-video-lip-sync": "Volcengine Lip Sync",
      "suno/generate": "Suno",
    });
  });

  it("has anthropic display names", () => {
    expect(MODEL_DISPLAY.anthropic).toMatchObject({
      "claude-fable-5-2": "Claude Fable 5.2",
      "claude-opus-4": "Claude Opus 4",
      "claude-sonnet-4": "Claude Sonnet 4",
      "claude-haiku-3-5": "Claude Haiku 3.5",
    });
  });

  it("has xai display names", () => {
    expect(MODEL_DISPLAY.xai).toMatchObject({
      "grok-build-0.1": "Grok Build 0.1",
      "grok-code-fast-1": "Grok Build 0.1",
      "grok-3": "Grok 3",
      "grok-4": "Grok 4",
      "grok-4-fast": "Grok 4 Fast",
      "grok-voice-3.0": "Grok Voice 3.0",
      "speech-to-text-streaming": "xAI speech to text streaming",
    });
  });

  it("has elevenlabs display names", () => {
    expect(MODEL_DISPLAY.elevenlabs).toMatchObject({
      eleven_flash_v2_5: "Eleven Flash 2.5",
      eleven_turbo_v2_5: "Eleven Turbo 2.5",
      eleven_multilingual_v2: "Eleven Multilingual 2",
      scribe_v3: "Scribe v3",
      scribe_v2: "Scribe v2",
      scribe_v2_medical: "Scribe v2 Medical",
      scribe_v2_realtime: "Scribe v2 Realtime",
      scribe_v3_live: "Scribe v3 Live",
      eleven_realtime_v1_max: "Eleven Realtime v1 Max",
      eleven_realtime_v1_mini: "Eleven Realtime v1 Mini",
    });
  });

  it("has fal display names", () => {
    expect(MODEL_DISPLAY.fal).toMatchObject({
      "fal-ai/flux/dev": "FLUX.1 Dev",
      "fal-ai/nano-banana": "Nano Banana",
      "fal-ai/nano-banana/edit": "Nano Banana Edit",
      "fal-ai/nano-banana-pro": "Nano Banana Pro",
      "fal-ai/bytedance/seedream/v5/lite/text-to-image": "Seedream 5",
      "fal-ai/bytedance/seed-speech/tts/v2": "Seed Speech TTS 2",
      "fal-ai/elevenlabs/speech-to-text/scribe-v2": "ElevenLabs Scribe V2",
      "xai/grok-imagine-video/edit-video": "Grok Imagine Video Edit",
    });
  });

  it("every model in SLUGS has a matching display entry", () => {
    for (const [provider, models] of Object.entries(MODEL_SLUGS)) {
      for (const model of Object.keys(models)) {
        expect(
          (MODEL_DISPLAY as Record<string, Record<string, string>>)[provider]?.[
            model
          ]
        ).toBeDefined();
      }
    }
  });
});

describe("modelDisplay", () => {
  it("returns correct display for openai gpt-5", () => {
    expect(modelDisplay("openai", "gpt-5")).toBe("GPT-5");
  });

  it("returns correct display for anthropic claude-opus-4", () => {
    expect(modelDisplay("anthropic", "claude-opus-4")).toBe("Claude Opus 4");
  });

  it("returns correct display for xai grok-4-fast", () => {
    expect(modelDisplay("xai", "grok-4-fast")).toBe("Grok 4 Fast");
  });

  it("returns correct display for xai grok-4.6", () => {
    expect(modelDisplay("xai", "grok-4.6")).toBe("Grok 4.6");
  });

  it("returns correct display for xai grok imagine media models", () => {
    expect(modelDisplay("xai", "grok-imagine-video")).toBe(
      "Grok Imagine Video"
    );
    expect(modelDisplay("xai", "grok-imagine-image")).toBe(
      "Grok Imagine Image"
    );
    expect(modelDisplay("xai", "grok-imagine-image-2.0")).toBe(
      "Grok Imagine Image 2.0"
    );
    expect(modelDisplay("xai", "grok-imagine-video-1.5-lite")).toBe(
      "Grok Imagine Video 1.5 Lite"
    );
  });

  it.each(["veo3", "veo3_fast"] as const)(
    "rejects retired KIE model %s",
    (model) => {
      expect(() =>
        // @ts-expect-error — retired ids are absent from the model union
        modelDisplay("kie", model)
      ).toThrow(`No display name registered for kie/${model}`);
    }
  );

  it("returns correct display for alibaba qwen3.6-plus and wan3.0 video", () => {
    expect(modelDisplay("alibaba", "qwen3.6-plus")).toBe("Qwen 3.6 Plus");
    expect(modelDisplay("alibaba", "wan3.0-video")).toBe("Wan 3.0");
    expect(modelDisplay("alibaba", "wan3.0-video-prime")).toBe("Wan 3.0 Prime");
    expect(modelDisplay("alibaba", "happywan")).toBe("HappyWan");
    expect(modelDisplay("alibaba", "happywan")).toBe(
      modelDisplay("kie", "happywan/video")
    );
    expect(modelDisplay("alibaba", "happywan-prime-us")).toBe(
      "HappyWan Prime US"
    );
    expect(modelDisplay("alibaba", "happywan-prime-us")).toBe(
      modelDisplay("fal", "alibaba/happy-wan/us/prime/text-to-video")
    );
    expect(modelDisplay("alibaba", "happywan-prime")).toBe("HappyWan Prime");
    expect(modelDisplay("alibaba", "happywan-prime")).toBe(
      modelDisplay("kie", "happywan/video-prime")
    );
    expect(modelDisplay("alibaba", "happyhorse-1.0-video-edit")).toBe(
      "HappyHorse Edit"
    );
  });

  it("returns correct display for fireworks deepseek-v4-pro", () => {
    expect(modelDisplay("fireworks", "deepseek-v4-pro")).toBe(
      "DeepSeek V4 Pro"
    );
  });

  it("returns correct display for elevenlabs eleven_multilingual_v3", () => {
    expect(modelDisplay("elevenlabs", "eleven_multilingual_v3")).toBe(
      "Eleven Multilingual 3"
    );
  });

  it("throws for unknown provider", () => {
    expect(() =>
      // @ts-expect-error — testing invalid input
      modelDisplay("unknown-provider", "some-model")
    ).toThrow();
  });

  it("throws for unknown model within valid provider", () => {
    expect(() =>
      // @ts-expect-error — testing invalid input
      modelDisplay("openai", "nonexistent-model")
    ).toThrow(/No display name registered/);
  });

  it("throws message includes provider and model", () => {
    expect(() =>
      // @ts-expect-error — testing invalid input
      modelDisplay("openai", "fake-model")
    ).toThrow(
      "No display name registered for openai/fake-model — add it to packages/provider/cost/src/slugs.ts"
    );
  });
});

describe("googleflow slugs", () => {
  const models = [
    "veo-3.1-quality",
    "veo-3.1-fast",
    "veo-3.1-lite",
    "veo-3.1-lite-low-priority",
    "omni-flash",
    "omni-flash-1.2",
    "nano-banana-3",
    "nano-banana-2-lite",
    "nano-banana-2",
    "nano-banana-pro",
    "nano-banana",
    "imagen-4",
  ] as const;

  it("resolves a slug for every registered Google Flow model", () => {
    for (const model of models) {
      expect(modelSlug("googleflow", model), model).toBeTruthy();
    }
    expect(modelSlug("googleflow", "veo-3.1-lite")).toBe("veo3p1l");
    expect(modelSlug("googleflow", "veo-3.1-lite-low-priority")).toBe(
      "veo3p1llp"
    );
  });

  // Google retired Veo 3.1 Quality, Veo 3.1 Fast and Omni 1.1 Flash in Flow
  // on 2026-12-05; upstream runs each id on a live model, so each takes that
  // model's slug and name, as the deprecated image aliases do (ac-w03y60).
  it("names each retired video id for the model it runs", () => {
    const runs: Array<[(typeof models)[number], (typeof models)[number]]> = [
      ["veo-3.1-fast", "veo-3.1-lite"],
      ["veo-3.1-quality", "omni-flash-1.2"],
      ["omni-flash", "omni-flash-1.2"],
    ];
    for (const [retired, live] of runs) {
      expect(modelSlug("googleflow", retired), retired).toBe(
        modelSlug("googleflow", live)
      );
      expect(modelDisplay("googleflow", retired), retired).toBe(
        modelDisplay("googleflow", live)
      );
    }
    expect(modelSlug("googleflow", "veo-3.1-fast")).toBe("veo3p1l");
    expect(modelDisplay("googleflow", "veo-3.1-fast")).toBe("Veo 3.1 Lite");
    expect(modelSlug("googleflow", "veo-3.1-quality")).toBe("geminiomni1p2f");
    expect(modelSlug("googleflow", "omni-flash")).toBe("geminiomni1p2f");
  });

  it("shares the Gemini Omni 1.2 Flash slug with kie", () => {
    expect(modelSlug("googleflow", "omni-flash-1.2")).toBe(
      modelSlug("kie", "google/gemini-omni-flash-1-2")
    );
    expect(modelDisplay("googleflow", "omni-flash-1.2")).toBe(
      "Gemini Omni 1.2 Flash"
    );
  });

  // Flow's nano-banana-2 runs Nano Banana 2.1, and each deprecated alias
  // takes the slug and name of the model it runs.
  it("shares kie's slugs and names for the models each image id runs", () => {
    const runs: Array<[(typeof models)[number], SlugModelId<"kie">]> = [
      ["nano-banana-3", "nano-banana-3"],
      ["nano-banana-2-lite", "nano-banana-2-lite"],
      ["nano-banana-2", "nano-banana-2-1"],
      ["nano-banana-pro", "nano-banana-pro"],
      ["nano-banana", "nano-banana-2-1"],
      ["imagen-4", "nano-banana-2-lite"],
    ];
    for (const [flowModel, kieModel] of runs) {
      expect(modelSlug("googleflow", flowModel), flowModel).toBe(
        modelSlug("kie", kieModel)
      );
      expect(modelDisplay("googleflow", flowModel), flowModel).toBe(
        modelDisplay("kie", kieModel)
      );
    }
    expect(modelSlug("googleflow", "nano-banana-2")).toBe("nb21");
    expect(modelDisplay("googleflow", "imagen-4")).toBe("Nano Banana 2 Lite");
    expect(modelSlug("googleflow", "nano-banana-3")).toBe("nb3");
    expect(modelDisplay("googleflow", "nano-banana-3")).toBe("Nano Banana 3");
  });

  it("resolves a display name for every registered Google Flow model", () => {
    for (const model of models) {
      expect(modelDisplay("googleflow", model), model).toBeTruthy();
    }
    expect(modelDisplay("googleflow", "veo-3.1-quality")).toBe(
      "Gemini Omni 1.2 Flash"
    );
    expect(modelDisplay("googleflow", "omni-flash")).toBe(
      "Gemini Omni 1.2 Flash"
    );
  });

  it("keys MODEL_SLUGS.googleflow exactly to MODEL_DISPLAY.googleflow", () => {
    expect(Object.keys(MODEL_DISPLAY.googleflow)).toEqual(
      Object.keys(MODEL_SLUGS.googleflow)
    );
  });
});

// Slug + display coverage for the keys the 2026-08-06 kie pricing pull added
// (REQ-007). Variants of one product share the family slug; the op — extend,
// resolution upgrade — is metadata, per the grammar at the top of slugs.ts.
describe("kie pricing-refresh slugs (REQ-007)", () => {
  it.each([
    { model: "veo3_lite", slug: "veo3l", display: "Veo 3 Lite" },
    { model: "veo/extend", slug: "veo3", display: "Veo 3 Extend" },
    {
      model: "veo/get-1080p-video",
      slug: "veo3",
      display: "Veo 3 1080p Upgrade",
    },
    { model: "veo/get-4k-video", slug: "veo3", display: "Veo 3 4K Upgrade" },
    { model: "runway/generate", slug: "runway", display: "Runway" },
    { model: "runway/extend", slug: "runway", display: "Runway Extend" },
    { model: "gpt4o-image/generate", slug: "gi4o", display: "GPT-4o Image" },
    {
      model: "flux-kontext-pro",
      slug: "fluxkp",
      display: "Flux Kontext Pro",
    },
    {
      model: "flux-kontext-max",
      slug: "fluxkm",
      display: "Flux Kontext Max",
    },
    {
      model: "suno/timestamped-lyrics",
      slug: "suno",
      display: "Suno Timestamped Lyrics",
    },
    {
      model: "suno/cover-generate",
      slug: "suno",
      display: "Suno Cover Image",
    },
    { model: "suno/persona-generate", slug: "suno", display: "Suno Persona" },
    { model: "suno/midi-generate", slug: "suno", display: "Suno MIDI" },
    { model: "ai-music-api/generate", slug: "suno", display: "Suno" },
    { model: "ai-music-api/speech", slug: "suno", display: "Suno Speech" },
    // createTask image families (WI-4).
    {
      model: "seedream/5-pro-text-to-image",
      slug: "sd5p",
      display: "Seedream 5 Pro",
    },
    {
      model: "seedream/5-pro-image-to-image",
      slug: "sd5p",
      display: "Seedream 5 Pro Edit",
    },
    {
      model: "seedream/4.5-text-to-image",
      slug: "sd4p5",
      display: "Seedream 4.5",
    },
    { model: "seedream/4.5-edit", slug: "sd4p5", display: "Seedream 4.5 Edit" },
    {
      model: "nano-banana-2-lite",
      slug: "nb2l",
      display: "Nano Banana 2 Lite",
    },
    { model: "google/nano-banana", slug: "nb", display: "Nano Banana" },
    {
      model: "google/nano-banana-edit",
      slug: "nb",
      display: "Nano Banana Edit",
    },
    {
      model: "gpt-image/1.5-text-to-image",
      slug: "gi1p5",
      display: "GPT Image 1.5",
    },
    {
      model: "gpt-image/1.5-image-to-image",
      slug: "gi1p5",
      display: "GPT Image 1.5 Edit",
    },
    { model: "google/imagen4", slug: "imagen4", display: "Imagen 4" },
    {
      model: "google/imagen4-fast",
      slug: "imagen4f",
      display: "Imagen 4 Fast",
    },
    {
      model: "google/imagen4-ultra",
      slug: "imagen4u",
      display: "Imagen 4 Ultra",
    },
    { model: "z-image", slug: "zimg", display: "Z-Image" },
    {
      model: "flux-2/flex-text-to-image",
      slug: "flux2f",
      display: "Flux 2 Flex",
    },
    {
      model: "flux-2/flex-image-to-image",
      slug: "flux2f",
      display: "Flux 2 Flex Edit",
    },
    {
      model: "flux-2/pro-text-to-image",
      slug: "flux2p",
      display: "Flux 2 Pro",
    },
    {
      model: "flux-2/pro-image-to-image",
      slug: "flux2p",
      display: "Flux 2 Pro Edit",
    },
    {
      model: "ideogram/v3-text-to-image",
      slug: "ideo3",
      display: "Ideogram V3",
    },
    { model: "ideogram/v3-edit", slug: "ideo3", display: "Ideogram V3 Edit" },
    { model: "ideogram/v3-remix", slug: "ideo3", display: "Ideogram V3 Remix" },
    {
      model: "ideogram/character",
      slug: "ideochar",
      display: "Ideogram Character",
    },
    {
      model: "ideogram/character-edit",
      slug: "ideochar",
      display: "Ideogram Character Edit",
    },
    {
      model: "ideogram/character-remix",
      slug: "ideochar",
      display: "Ideogram Character Remix",
    },
    {
      model: "recraft/crisp-upscale",
      slug: "recraftcu",
      display: "Recraft Crisp Upscale",
    },
    {
      model: "recraft/remove-background",
      slug: "recraftrb",
      display: "Recraft Remove Background",
    },
    {
      model: "topaz/image-upscale",
      slug: "topazimg",
      display: "Topaz Image Upscale",
    },
    {
      model: "kie/image-upscale",
      slug: "kieimgup",
      display: "KIE Image Upscale",
    },
    {
      model: "video/upscale",
      slug: "kievidup",
      display: "KIE Video Upscale",
    },
    { model: "qwen/text-to-image", slug: "qwenimg", display: "Qwen Image" },
    { model: "qwen/image-to-image", slug: "qwenimg", display: "Qwen Image" },
    {
      model: "qwen/image-edit",
      slug: "qwenimg",
      display: "Qwen Image Edit",
    },
  ])(
    "resolves $model through modelSlug/modelDisplay",
    ({ model, slug, display }) => {
      expect(modelSlug("kie", model as never)).toBe(slug);
      expect(modelDisplay("kie", model as never)).toBe(display);
    }
  );

  // Cross-provider parity: kie and fal run the same upstream models, so the
  // same model must not get two different slugs.
  it.each([
    { kieModel: "qwen/text-to-image", falModel: "fal-ai/qwen-image" },
    { kieModel: "qwen/image-edit", falModel: "fal-ai/qwen-image-edit" },
    { kieModel: "google/nano-banana", falModel: "fal-ai/nano-banana" },
  ])(
    "shares $kieModel's slug with fal's $falModel",
    ({ kieModel, falModel }) => {
      expect(modelSlug("kie", kieModel as never)).toBe(
        modelSlug("fal", falModel as never)
      );
    }
  );

  // Same rule against the elevenlabs provider: kie resells these two TTS
  // models, so the resold key must not mint a second slug for them.
  it.each([
    {
      kieModel: "elevenlabs/text-to-speech-multilingual-v2",
      elevenlabsModel: "eleven_multilingual_v2",
    },
    {
      kieModel: "elevenlabs/text-to-speech-turbo-2-5",
      elevenlabsModel: "eleven_turbo_v2_5",
    },
    {
      kieModel: "elevenlabs/text-to-speech-v4",
      elevenlabsModel: "eleven_v4",
    },
    {
      kieModel: "elevenlabs/text-to-speech-v4-turbo",
      elevenlabsModel: "eleven_v4_turbo",
    },
  ])(
    "shares $kieModel's slug with elevenlabs' $elevenlabsModel",
    ({ kieModel, elevenlabsModel }) => {
      expect(modelSlug("kie", kieModel as never)).toBe(
        modelSlug("elevenlabs", elevenlabsModel as never)
      );
    }
  );

  it.each([
    {
      model: "hailuo/02-text-to-video-standard",
      slug: "hailuo02s",
      display: "Hailuo 02",
    },
    {
      model: "hailuo/02-image-to-video-standard",
      slug: "hailuo02s",
      display: "Hailuo 02",
    },
    {
      model: "hailuo/02-text-to-video-pro",
      slug: "hailuo02p",
      display: "Hailuo 02 Pro",
    },
    {
      model: "hailuo/02-image-to-video-pro",
      slug: "hailuo02p",
      display: "Hailuo 02 Pro",
    },
    {
      model: "hailuo/2-3-image-to-video-standard",
      slug: "hailuo2p3s",
      display: "Hailuo 2.3",
    },
    {
      model: "hailuo/2-3-image-to-video-pro",
      slug: "hailuo2p3p",
      display: "Hailuo 2.3 Pro",
    },
  ])(
    "resolves $model through modelSlug/modelDisplay",
    ({ model, slug, display }) => {
      expect(modelSlug("kie", model as never)).toBe(slug);
      expect(modelDisplay("kie", model as never)).toBe(display);
    }
  );

  // REQ-007 repo-wide, in one walk: every priced kie model must resolve
  // through BOTH resolvers, which throw rather than fall back. This is a
  // superset relation, not equality — MODEL_SLUGS deliberately carries extra
  // keys (e.g. the "kling-3.0/video/std" variant spellings) that no pricing
  // key names.
  it("resolves every PRICING.kie key through modelSlug and modelDisplay", () => {
    const unresolved: string[] = [];
    for (const model of Object.keys(PRICING.kie)) {
      try {
        expect(modelSlug("kie", model as never)).toBeTruthy();
        expect(modelDisplay("kie", model as never)).toBeTruthy();
      } catch {
        unresolved.push(model);
      }
    }
    expect(unresolved, "kie priced-but-unslugged").toEqual([]);

    // The registries are a superset of the pricing table, never the reverse.
    for (const model of Object.keys(PRICING.kie)) {
      expect(
        (MODEL_SLUGS.kie as Record<string, string>)[model],
        `${model} slug`
      ).toBeDefined();
      expect(
        (MODEL_DISPLAY.kie as Record<string, string>)[model],
        `${model} display`
      ).toBeDefined();
    }
  });
});

describe("fal display-only names (ac-j3d6ki.6)", () => {
  const display = MODEL_DISPLAY.fal as Record<string, string>;
  const slugs = MODEL_SLUGS.fal as Record<string, string>;

  it("names every FAL_ENDPOINT_REQUEST_SCHEMAS key", () => {
    const unnamed = Object.keys(FAL_ENDPOINT_REQUEST_SCHEMAS).filter(
      (endpoint) => !display[endpoint]
    );
    expect(unnamed).toEqual([]);
  });

  it("names only schema keys and priced ids", () => {
    const known = new Set([
      ...Object.keys(FAL_ENDPOINT_REQUEST_SCHEMAS),
      ...Object.keys(PRICING.fal),
    ]);
    expect(Object.keys(display).filter((k) => !known.has(k))).toEqual([]);
  });

  it("keeps display-only rows exactly the dynamic ids", () => {
    const displayOnly = Object.keys(display).filter((k) => !(k in slugs));
    expect(displayOnly.sort()).toEqual(
      [...FAL_DYNAMIC_PRICING_ENDPOINTS].sort()
    );
  });

  it("allows display-only rows on fal alone", () => {
    for (const [provider, models] of Object.entries(MODEL_SLUGS)) {
      if (provider === "fal") continue;
      expect(
        Object.keys(
          (MODEL_DISPLAY as Record<string, Record<string, string>>)[provider]
        ).sort(),
        provider
      ).toEqual(Object.keys(models).sort());
    }
  });

  it("names the dynamic endpoints Videobook reported", () => {
    expect(display).toMatchObject({
      "bytedance/seedance-2.5/us/image-to-video": "Seedance 2.5 US",
      "fal-ai/flux-2-flex": "Flux 2 Flex",
      "fal-ai/kandinsky6-pro/text-to-video": "Kandinsky 6.0 Pro",
      "fal-ai/kandinsky6-pro/image-to-video": "Kandinsky 6.0 Pro",
      "google/nano-banana-2.1": "Nano Banana 2.1",
      "google/nano-banana-2.1/edit": "Nano Banana 2.1 Edit",
      "mirelo-ai/sfx2.0/video-to-video": "Mirelo SFX 2.0",
      "mirelo-ai/sfx2.0/video-to-audio": "Mirelo SFX 2.0",
      "mirelo-ai/sfx2.0/text-to-audio": "Mirelo SFX 2.0",
      "mureka/api/generate/podcast": "Mureka Podcast",
      "mureka/api/generate/instrumental": "Mureka Instrumental",
      "xai/grok-voice": "Grok Voice",
      "openrouter/router/decisions": "OpenRouter Router",
    });
  });

  it("resolves a dynamic id through modelDisplay but not modelSlug", () => {
    expect(modelDisplay("fal", "google/nano-banana-2.1")).toBe(
      "Nano Banana 2.1"
    );
    expect(modelSlug("google", "gemini-nano-banana-2.1")).toBe("nb21");
    expect(modelSlug("google", "gemini-nano-banana-3")).toBe("nb3");
    expect(modelDisplay("google", "gemini-nano-banana-3")).toBe(
      "Nano Banana 3"
    );
    expect(modelDisplay("google", "gemini-nano-banana-2.1")).toBe(
      "Nano Banana 2.1"
    );
    expect(modelSlug("google", "gemini-omni-1.2-flash")).toBe("geminiomni1p2f");
    expect(modelDisplay("google", "gemini-omni-1.2-flash")).toBe(
      "Gemini Omni 1.2 Flash"
    );
    expect(modelSlug("google", "gemini-omni-1.1-flash-preview")).toBe(
      "geminiomni1p1f"
    );
    expect(modelDisplay("google", "gemini-omni-1.1-flash-preview")).toBe(
      "Gemini Omni 1.1 Flash"
    );
    // The same model as fal-ai/lyria3/pro and WaveSpeed's google/lyria-3-pro.
    expect(modelSlug("google", "lyria-3-pro-preview")).toBe("lyria3pro");
    expect(modelDisplay("google", "lyria-3-pro-preview")).toBe("Lyria 3 Pro");
    expect(modelSlug("google", "gemini-transcribe-1")).toBe(
      "geminitranscribe1"
    );
    expect(modelDisplay("google", "gemini-transcribe-1")).toBe(
      "Gemini Transcribe 1"
    );
    expect(modelSlug("google", "gemini-transcribe-live-1")).toBe(
      "geminitranscribelive1"
    );
    expect(modelDisplay("google", "gemini-transcribe-live-1")).toBe(
      "Gemini Transcribe Live 1"
    );
    expect(modelSlug("openai", "gpt-live-1.2")).toBe("gptlive1p2");
    expect(modelDisplay("openai", "gpt-live-1.2")).toBe("GPT-live 1.2");
    expect(modelSlug("google", "gemini-3.5-transcribe-live")).toBe(
      "gemini3p5transcribelive"
    );
    expect(modelDisplay("google", "gemini-3.5-transcribe-live")).toBe(
      "Gemini 3.5 Transcribe Live"
    );
    expect(modelSlug("google", "gemini-3.8-live")).toBe("gemini3p8live");
    expect(modelDisplay("google", "gemini-3.8-live")).toBe("Gemini 3.8 Live");
    expect(modelSlug("kie", "gpt-6-3-astra")).toBe("gpt6p3astra");
    expect(modelDisplay("kie", "gpt-6-3-astra")).toBe("GPT-6.3 Astra");
    expect(modelSlug("kie", "gemini-4-neon-openai")).toBe("gem4neon");
    expect(modelDisplay("kie", "gemini-4-neon-openai")).toBe("Gemini 4 Neon");
    // @ts-expect-error a dynamic id has no slug, so modelSlug rejects it
    expect(() => modelSlug("fal", "google/nano-banana-2.1")).toThrow(
      "No slug registered for fal/google/nano-banana-2.1"
    );
  });
});
