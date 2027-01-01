# Frontier models

Coverage policy (2026-10-22): each type lists the top 10 of its Artificial
Analysis leaderboard; reference-to-video is derived because no leaderboard
exists.

The 13 types rank by their board's metric: Elo, highest first, for `t2i`, `i2i`,
`t2v`, `i2v`, `v2v`, `r2v`, `tts`, `tts-clone`, `music-vocal` and
`music-instrumental`; word error rate, lowest first, for `stt` and
`stt-streaming`; and a 0-100 index, highest first, for `s2s`.

## text-to-image (`t2i`)

[AA-Image-T2I v2.1](https://artificialanalysis.ai/image/leaderboard/text-to-image),
captured 2026-12-30. Models are ranked using an Elo rating system derived from
blind comparisons judged by our validated private evaluators. Prices as of
2026-09-11, 2026-10-30, 2026-10-31, 2026-11-05, 2026-11-16, 2026-11-18,
2026-11-21, 2026-11-25, 2026-12-04, 2026-12-06, 2026-12-07, 2026-12-09,
2026-12-11, 2026-12-13, 2026-12-23, 2026-12-25, 2026-12-28 and 2026-12-31.

| Rank | Model                        | Creator           | Elo  | Price                                                                                                                      | apicity endpoints                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ---- | ---------------------------- | ----------------- | ---- | -------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | GPT Image 2.6 Sunburst (max) | OpenAI            | 1265 | dynamic, -, 0.000021 USD/token, 0.00003 USD/token, 0.03-0.85 USD/image, 0.000005-0.00003 USD/token                         | [fal `openai.gptImage2p6.sunburst.textToImage`](../packages/provider/fal/README.md#openai), [kie `gpt-image-2-6/sunburst-text-to-image`](../packages/provider/kie/README.md#jobs), [machgen `GPT-Image-2.6-Sunburst`](../packages/provider/machgen/README.md#generate), [openai `gpt-image-2.6-sunburst`](../packages/provider/openai/README.md#images), [wavespeed `api.v3.openai.gptImage2p6Sunburst.textToImage`](../packages/provider/wavespeed/README.md#openai), [nunchux `gpt-image-2.6-sunburst`](../packages/provider/nunchux/README.md#openai) |
| 2    | GPT Image 2.6 Flare (max)    | OpenAI            | 1229 | dynamic, -, 0.000021 USD/token, 0.00003 USD/token, 0.03-0.85 USD/image, 0.000005-0.00003 USD/token                         | [fal `openai.gptImage2p6.flare.textToImage`](../packages/provider/fal/README.md#openai), [kie `gpt-image-2-6/flare-text-to-image`](../packages/provider/kie/README.md#jobs), [machgen `GPT-Image-2.6-Flare`](../packages/provider/machgen/README.md#generate), [openai `gpt-image-2.6-flare`](../packages/provider/openai/README.md#images), [wavespeed `api.v3.openai.gptImage2p6Flare.textToImage`](../packages/provider/wavespeed/README.md#openai), [nunchux `gpt-image-2.6-flare`](../packages/provider/nunchux/README.md#openai)                   |
| 3    | GPT Image 2.5 Sunburst (max) | OpenAI            | 1229 | dynamic, 0.03-0.08 USD/image, 0.066-0.353 USD/image, 0.00003 USD/token, 0.01-1 USD/image, 0.000005-0.00003 USD/token       | [fal `openai.gptImage2p5.sunburst.textToImage`](../packages/provider/fal/README.md#openai), [kie `gpt-image-2-5-sunburst-text-to-image`](../packages/provider/kie/README.md#jobs), [machgen `GPT-Image-2.5-Sunburst`](../packages/provider/machgen/README.md#generate), [openai `gpt-image-2.5-sunburst`](../packages/provider/openai/README.md#images), [wavespeed `api.v3.openai.gptImage2p5Sunburst.textToImage`](../packages/provider/wavespeed/README.md#openai), [nunchux `gpt-image-2.5-sunburst`](../packages/provider/nunchux/README.md#openai) |
| 4    | GPT Image 2.5 Flare (max)    | OpenAI            | 1214 | dynamic, 0.03-0.08 USD/image, 0.066-0.353 USD/image, 0.00003 USD/token, 0.01-1 USD/image, 0.000005-0.00003 USD/token       | [fal `openai.gptImage2p5.flare.textToImage`](../packages/provider/fal/README.md#openai), [kie `gpt-image-2-5-flare-text-to-image`](../packages/provider/kie/README.md#jobs), [machgen `GPT-Image-2.5-Flare`](../packages/provider/machgen/README.md#generate), [openai `gpt-image-2.5-flare`](../packages/provider/openai/README.md#images), [wavespeed `api.v3.openai.gptImage2p5Flare.textToImage`](../packages/provider/wavespeed/README.md#openai), [nunchux `gpt-image-2.5-flare`](../packages/provider/nunchux/README.md#openai)                   |
| 5    | Nano Banana 3                | Google            | 1214 | dynamic, 0.02-0.09 USD/image, 0.04-0.35 USD/image, 0.0336-0.113 USD/image, -, 0 USD/image                                  | [fal `nanoBanana3.textToImage`](../packages/provider/fal/README.md#nanobanana3), [kie `nano-banana-3`](../packages/provider/kie/README.md#jobs), [wavespeed `api.v3.google.nanoBanana3.textToImage`](../packages/provider/wavespeed/README.md#google), [nunchux `gemini-nano-banana-3`](../packages/provider/nunchux/README.md#google), [google `gemini-nano-banana-3`](../packages/provider/google/README.md#projects), [googleflow `nano-banana-3`](../packages/provider/googleflow/README.md#images)                                                  |
| 6    | MAI-Image-2.7                | Microsoft AI      | 1206 | dynamic, 0.07-0.14 USD/image, 0.000005-0.000034 USD/token                                                                  | [fal `microsoft.maiImage2p7.textToImage`](../packages/provider/fal/README.md#microsoft), [wavespeed `api.v3.microsoft.maiImage2p7.textToImage`](../packages/provider/wavespeed/README.md#microsoft), [machgen `MAI-Image-2.7`](../packages/provider/machgen/README.md#generate)                                                                                                                                                                                                                                                                          |
| 7    | GPT Image 2 (high)           | OpenAI            | 1200 | dynamic, 0.03-0.08 USD/image, 0.001385-0.252 USD/image, 0.00003 USD/token, 0.01-0.72 USD/image, 0.000005-0.00003 USD/token | [fal `openai.gptImage2`](../packages/provider/fal/README.md#openai), [kie `gpt-image-2-text-to-image`](../packages/provider/kie/README.md#jobs), [machgen `GPT-Image-2`](../packages/provider/machgen/README.md#generate), [openai `gpt-image-2`](../packages/provider/openai/README.md#images), [wavespeed `api.v3.openai.gptImage2.textToImage`](../packages/provider/wavespeed/README.md#openai), [nunchux `gpt-image-2`](../packages/provider/nunchux/README.md#openai)                                                                              |
| 8    | Qwen-Image-3.5               | Alibaba           | 1190 | 0.012-0.024 USD/image, 0.012-0.024 USD/image                                                                               | [fal `alibaba.qwenImage3p5.textToImage`](../packages/provider/fal/README.md#alibaba), [wavespeed `api.v3.alibaba.qwenImage3p5.textToImage`](../packages/provider/wavespeed/README.md#alibaba)                                                                                                                                                                                                                                                                                                                                                            |
| 9    | Muse Image 2                 | Meta              | 1186 | 0.005 USD/image, 0.005 USD/image, 0.01 USD/image                                                                           | [kie `muse/image-2-0`](../packages/provider/kie/README.md#jobs), [machgen `Muse-Image-2.0`](../packages/provider/machgen/README.md#generate), [wavespeed `api.v3.meta.museImage2.textToImage`](../packages/provider/wavespeed/README.md#meta)                                                                                                                                                                                                                                                                                                            |
| 10   | FLUX 3.1 Image (Fast)        | Black Forest Labs | 1185 | 0.015-0.11 USD/image, 0.015-0.28 USD/image                                                                                 | [fal `blackforestlabs.flux3p1.fast.textToImage`](../packages/provider/fal/README.md#blackforestlabs), [wavespeed `api.v3.blackForestLabs.flux3p1Image.textToImage`](../packages/provider/wavespeed/README.md#blackforestlabs)                                                                                                                                                                                                                                                                                                                            |

GPT Image 2 (high): Nunchux caps gpt-image-2 at medium quality. auto renders at
medium, and high is rejected, so the board's high setting cannot be reproduced.

Muse Image 2: Set model to Muse-Image-2.0 and task_type to T2I. MachGen offers
it to accounts with early access; ten ratios at 1K or 2K cost the same.

FLUX 3.1 Image (Fast): WaveSpeed serves Quality and Fast on one endpoint. Pass
mode="fast" for Fast; omitting mode selects Quality.

## image-to-image (`i2i`)

[AA-Image-Editing v2.1](https://artificialanalysis.ai/image/leaderboard/editing),
captured 2026-12-31. Ranks image models on editing an image from a text
instruction, by Elo from pairwise human preference votes. Prices as of
2026-09-11, 2026-10-30, 2026-10-31, 2026-11-16, 2026-11-18, 2026-11-19,
2026-11-20, 2026-11-21, 2026-11-25, 2026-12-04, 2026-12-05, 2026-12-06,
2026-12-07, 2026-12-09, 2026-12-11, 2026-12-13, 2026-12-30 and 2026-12-31.

| Rank | Model                        | Creator           | Elo  | Price                                                                                                                                      | apicity endpoints                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ---- | ---------------------------- | ----------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | MAI-Image-2.7                | Microsoft AI      | 1219 | dynamic, 0.035 USD/image, 0.000005-0.000034 USD/token                                                                                      | [fal `microsoft.maiImage2p7.edit`](../packages/provider/fal/README.md#microsoft), [wavespeed `api.v3.microsoft.maiImage2p7.edit`](../packages/provider/wavespeed/README.md#microsoft), [machgen `MAI-Image-2.7`](../packages/provider/machgen/README.md#generate)                                                                                                                                                                                                                                                                                                    |
| 2    | GPT Image 2.6 Sunburst (max) | OpenAI            | 1215 | dynamic, -, 0.000021 USD/token, 0.00003 USD/token, 0.03-0.85 USD/image, 0.000005-0.00003 USD/token                                         | [fal `openai.gptImage2p6.sunburst.edit`](../packages/provider/fal/README.md#openai), [kie `gpt-image-2-6/sunburst-image-to-image`](../packages/provider/kie/README.md#jobs), [machgen `GPT-Image-2.6-Sunburst`](../packages/provider/machgen/README.md#generate), [openai `gpt-image-2.6-sunburst`](../packages/provider/openai/README.md#images), [wavespeed `api.v3.openai.gptImage2p6Sunburst.edit`](../packages/provider/wavespeed/README.md#openai), [nunchux `gpt-image-2.6-sunburst`](../packages/provider/nunchux/README.md#openai)                          |
| 3    | GPT Image 2.5 Sunburst (max) | OpenAI            | 1207 | dynamic, 0.03-0.08 USD/image, 0.066-0.353 USD/image, 0.00003 USD/token, 0.01-1 USD/image, 0.000005-0.00003 USD/token                       | [fal `openai.gptImage2p5.sunburst.edit`](../packages/provider/fal/README.md#openai), [kie `gpt-image-2-5-sunburst-image-to-image`](../packages/provider/kie/README.md#jobs), [machgen `GPT-Image-2.5-Sunburst`](../packages/provider/machgen/README.md#generate), [openai `gpt-image-2.5-sunburst`](../packages/provider/openai/README.md#images), [wavespeed `api.v3.openai.gptImage2p5Sunburst.edit`](../packages/provider/wavespeed/README.md#openai), [nunchux `gpt-image-2.5-sunburst`](../packages/provider/nunchux/README.md#openai)                          |
| 4    | GPT Image 2.6 Flare (max)    | OpenAI            | 1207 | dynamic, -, 0.000021 USD/token, 0.00003 USD/token, 0.03-0.85 USD/image, 0.000005-0.00003 USD/token                                         | [fal `openai.gptImage2p6.flare.edit`](../packages/provider/fal/README.md#openai), [kie `gpt-image-2-6/flare-image-to-image`](../packages/provider/kie/README.md#jobs), [machgen `GPT-Image-2.6-Flare`](../packages/provider/machgen/README.md#generate), [openai `gpt-image-2.6-flare`](../packages/provider/openai/README.md#images), [wavespeed `api.v3.openai.gptImage2p6Flare.edit`](../packages/provider/wavespeed/README.md#openai), [nunchux `gpt-image-2.6-flare`](../packages/provider/nunchux/README.md#openai)                                            |
| 5    | Qwen-Image-3.5               | Alibaba           | 1196 | 0.012-0.024 USD/image, 0.012-0.024 USD/image                                                                                               | [fal `alibaba.qwenImage3p5.edit`](../packages/provider/fal/README.md#alibaba), [wavespeed `api.v3.alibaba.qwenImage3p5.edit`](../packages/provider/wavespeed/README.md#alibaba)                                                                                                                                                                                                                                                                                                                                                                                      |
| 6    | GPT Image 2.5 Flare (max)    | OpenAI            | 1191 | dynamic, 0.03-0.08 USD/image, 0.066-0.353 USD/image, 0.00003 USD/token, 0.01-1 USD/image, 0.000005-0.00003 USD/token                       | [fal `openai.gptImage2p5.flare.edit`](../packages/provider/fal/README.md#openai), [kie `gpt-image-2-5-flare-image-to-image`](../packages/provider/kie/README.md#jobs), [machgen `GPT-Image-2.5-Flare`](../packages/provider/machgen/README.md#generate), [openai `gpt-image-2.5-flare`](../packages/provider/openai/README.md#images), [wavespeed `api.v3.openai.gptImage2p5Flare.edit`](../packages/provider/wavespeed/README.md#openai), [nunchux `gpt-image-2.5-flare`](../packages/provider/nunchux/README.md#openai)                                            |
| 7    | Nano Banana 3                | Google            | 1190 | dynamic, 0.02-0.09 USD/image, 0.04-0.35 USD/image, 0.0336-0.113 USD/image, -, 0 USD/image                                                  | [fal `nanoBanana3.edit`](../packages/provider/fal/README.md#nanobanana3), [kie `nano-banana-3`](../packages/provider/kie/README.md#jobs), [wavespeed `api.v3.google.nanoBanana3.edit`](../packages/provider/wavespeed/README.md#google), [nunchux `gemini-nano-banana-3`](../packages/provider/nunchux/README.md#google), [google `gemini-nano-banana-3`](../packages/provider/google/README.md#projects), [googleflow `nano-banana-3`](../packages/provider/googleflow/README.md#images)                                                                            |
| 8    | MAI-Image-2.7-Flash          | Microsoft AI      | 1181 | dynamic, 0.0103 USD/image, 0.00000175-0.00001 USD/token                                                                                    | [fal `microsoft.maiImage2p7.flash.edit`](../packages/provider/fal/README.md#microsoft), [wavespeed `api.v3.microsoft.maiImage2p7Flash.edit`](../packages/provider/wavespeed/README.md#microsoft), [machgen `MAI-Image-2.7-Flash`](../packages/provider/machgen/README.md#generate)                                                                                                                                                                                                                                                                                   |
| 9    | Kling Image 4.0              | KlingAI           | 1180 | 0.063-0.157 USD/image, 0.0565-0.1415 USD/image, 0.063-0.157 USD/image, 0.063-0.157 USD/image, 0.235-0.862 USD/image, 0.063-0.157 USD/image | [fal `kling.v4.imageToImage`](../packages/provider/fal/README.md#kling), [kie `kling-4-0/image`](../packages/provider/kie/README.md#jobs), [wavespeed `api.v3.kwaivgi.klingImageV4p0.edit`](../packages/provider/wavespeed/README.md#kwaivgi), [wavespeed `api.v3.kwaivgi.klingImageV4p0.imageSet`](../packages/provider/wavespeed/README.md#kwaivgi), [wavespeed `api.v3.kwaivgi.klingImageV4p0.longImage`](../packages/provider/wavespeed/README.md#kwaivgi), [nunchux `v2.klingai.imageGeneration.klingImage4p0`](../packages/provider/nunchux/README.md#klingai) |
| 10   | FLUX 3.1 Image (Quality)     | Black Forest Labs | 1167 | 0.03-0.28 USD/image, 0.015-0.28 USD/image                                                                                                  | [fal `blackforestlabs.flux3p1.editImage`](../packages/provider/fal/README.md#blackforestlabs), [wavespeed `api.v3.blackForestLabs.flux3p1Image.edit`](../packages/provider/wavespeed/README.md#blackforestlabs)                                                                                                                                                                                                                                                                                                                                                      |

Kling Image 4.0: Generates a coordinated set of 2–10 images with up to 10
optional references.

Kling Image 4.0: Creates a tall ecommerce page from 1–3 product photos, or a
webpage design with up to 3 references.

FLUX 3.1 Image (Quality): WaveSpeed serves Quality and Fast on one endpoint.
Omit mode or pass mode="quality" for Quality.

## text-to-video (`t2v`)

[AA-Video-T2V v2.1](https://artificialanalysis.ai/video/leaderboard/text-to-video),
captured 2026-12-30. Elo from blind comparisons by validated private evaluators.
Prices as of 2026-08-25, 2026-09-11, 2026-10-25, 2026-10-29, 2026-11-02,
2026-11-18, 2026-11-21, 2026-11-30, 2026-12-01, 2026-12-08, 2026-12-09,
2026-12-12, 2026-12-14, 2026-12-15, 2026-12-16, 2026-12-17, 2026-12-18,
2026-12-19, 2026-12-23, 2026-12-25, 2026-12-26, 2026-12-27, 2026-12-28 and
2027-01-01.

| Rank | Model                   | Creator        | Elo  | Price                                                                                                                                                                                         | apicity endpoints                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ---- | ----------------------- | -------------- | ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1    | Kling 4.5 Preview       | KlingAI        | 1270 | 0.066-0.246 USD/s, 0.059-0.221 USD/s, 0.066-0.246 USD/s                                                                                                                                       | [fal `kling.v4p5Preview.textToVideo`](../packages/provider/fal/README.md#kling), [kie `kling-4.5-preview/text-to-video`](../packages/provider/kie/README.md#jobs), [machgen `Kling-v4.5-preview`](../packages/provider/machgen/README.md#generate)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 2    | Muse Video 2 (720p)     | Meta           | 1262 | 0.08 USD/s, 0.08 USD/s, 0.03 USD/s                                                                                                                                                            | [fal `meta.museVideo2.textToVideo`](../packages/provider/fal/README.md#meta), [wavespeed `api.v3.meta.museVideo2.textToVideo`](../packages/provider/wavespeed/README.md#meta), [kie `muse/video-2-0`](../packages/provider/kie/README.md#jobs)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 3    | Dreamina Seedance 2.6   | ByteDance Seed | 1236 | 0.0000104-0.0000256 USD/token, 0.2025-1.335 USD/s, 0.1512-1.01088 USD/s, 0.23-1.52 USD/s, 0.0000032-0.0000128 USD/token                                                                       | [fal `bytedance.seedance2p6.textToVideo`](../packages/provider/fal/README.md#bytedance), [kie `bytedance/seedance-2-6`](../packages/provider/kie/README.md#jobs), [machgen `Seedance-2.6`](../packages/provider/machgen/README.md#generate), [wavespeed `api.v3.bytedance.seedance2p6.textToVideo`](../packages/provider/wavespeed/README.md#bytedance), [nunchux `dreamina-seedance-2-6-261215`](../packages/provider/nunchux/README.md#bytedance)                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 4    | PixVerse V7             | PixVerse       | 1207 | 0.036-0.267 USD/s, 0.03552-0.2664 USD/s, 0.04-0.3 USD/s                                                                                                                                       | [kie `pixverse-v7/text-to-video`](../packages/provider/kie/README.md#jobs), [fal `pixverse.v7.textToVideo`](../packages/provider/fal/README.md#pixverse), [wavespeed `api.v3.pixverse.pixverseV7.textToVideo`](../packages/provider/wavespeed/README.md#pixverse)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 5    | HappyWan                | Alibaba        | 1195 | 0.05-0.2 USD/s, 0.068-0.59 USD/s, 0.05-0.2 USD/s, 0.068-0.59 USD/s, 0.068-0.59 USD/s, 0.05-0.2 USD/s, 0.068-0.59 USD/s, 0.068-0.28 USD/s, 0.05-0.2 USD/s, 0.07-0.59 USD/s                     | [kie `happywan/video`](../packages/provider/kie/README.md#jobs), [kie `happywan/video-prime`](../packages/provider/kie/README.md#jobs), [alibaba `happywan`](../packages/provider/alibaba/README.md#services), [alibaba `happywan-prime`](../packages/provider/alibaba/README.md#services), [alibaba `happywan-prime-us`](../packages/provider/alibaba/README.md#services), [fal `alibaba.happyWan.textToVideo`](../packages/provider/fal/README.md#alibaba), [fal `alibaba.happyWan.prime.textToVideo`](../packages/provider/fal/README.md#alibaba), [fal `alibaba.happyWan.us.prime.textToVideo`](../packages/provider/fal/README.md#alibaba), [wavespeed `api.v3.alibaba.happywan.textToVideo`](../packages/provider/wavespeed/README.md#alibaba), [wavespeed `api.v3.alibaba.happywanPrime.textToVideo`](../packages/provider/wavespeed/README.md#alibaba)                                                           |
| 6    | Agnes Video 3.0 Preview | Sapiens AI     | 1175 | 0.08 USD/s                                                                                                                                                                                    | [agnes `agnes-video-3.0-preview`](../packages/provider/agnes/README.md#videos)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 7    | Utopai X                | Utopai Studios | 1173 | -                                                                                                                                                                                             | not yet in apicity                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 8    | Wan 3.0                 | Alibaba        | 1169 | 0.05-0.2 USD/s, 0.068-0.28 USD/s, 0.04-0.16 USD/s, 0.0612-0.252 USD/s, 0.049-0.191 USD/s, 0.05-0.2 USD/s, 0.07-0.28 USD/s, 0.05-0.2 USD/s, 0.068-0.28 USD/s, 0.05-0.2 USD/s, 0.068-0.28 USD/s | [fal `alibaba.wan3p0.textToVideo`](../packages/provider/fal/README.md#alibaba), [fal `alibaba.wan3p0Prime.textToVideo`](../packages/provider/fal/README.md#alibaba), [kie `wan/3-0-video`](../packages/provider/kie/README.md#jobs), [kie `wan/3-0-video-prime`](../packages/provider/kie/README.md#jobs), [machgen `Alibaba-Wan-3.0`](../packages/provider/machgen/README.md#generate), [wavespeed `api.v3.alibaba.wan3p0.textToVideo`](../packages/provider/wavespeed/README.md#alibaba), [wavespeed `api.v3.alibaba.wan3p0Prime.textToVideo`](../packages/provider/wavespeed/README.md#alibaba), [nunchux `wan3.0-video`](../packages/provider/nunchux/README.md#alibaba), [nunchux `wan3.0-video-prime`](../packages/provider/nunchux/README.md#alibaba), [alibaba `wan3.0-video`](../packages/provider/alibaba/README.md#services), [alibaba `wan3.0-video-prime`](../packages/provider/alibaba/README.md#services) |
| 9    | MiniMax H3 (768p)       | MiniMax        | 1161 | 0.05-0.16 USD/s, 0.04-0.065 USD/s, 0.015-0.15 USD/s, 0.1-0.14 USD/s, 0.06 USD/s, 0.025-0.04 USD/s, 0.04-0.16 USD/s, 0.08-0.13 USD/s, 0.018-0.03 USD/s                                         | [fal `minimax.h3.textToVideo`](../packages/provider/fal/README.md#minimax), [kie `minimax-h3/text-to-video`](../packages/provider/kie/README.md#jobs), [machgen `MiniMax-H3`](../packages/provider/machgen/README.md#generate), [wavespeed `api.v3.minimax.h3.textToVideo`](../packages/provider/wavespeed/README.md#minimax), [wavespeed `api.v3.minimax.h3Highspeed.textToVideo`](../packages/provider/wavespeed/README.md#minimax), [wavespeed `api.v3.minimax.h3Lite.textToVideo`](../packages/provider/wavespeed/README.md#minimax), [wavespeed `api.v3.wavespeedAi.minimaxH3.textToVideo`](../packages/provider/wavespeed/README.md#wavespeedai), [nunchux `MiniMax-H3`](../packages/provider/nunchux/README.md#minimax), [nunchux `nunchux-minimax-h3-fast-fl2va`](../packages/provider/nunchux/README.md#videos)                                                                                                 |
| 10   | Hyperflow H3            | Video Rebirth  | 1155 | 0.02 USD/s                                                                                                                                                                                    | [machgen `MiniMax-H3-Turbo adapter=hyperflow`](../packages/provider/machgen/README.md#generate)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |

Muse Video 2 (720p): List rate is $0.08/s at 720p (4-30 s, audio included). The
model page offers 50% off until 2027-01-01 ($0.04/s).

Muse Video 2 (720p): WaveSpeed renders 4-30 s from a prompt in six aspect ratios
at $0.08 per requested second (no promotion); it names no output resolution.

Muse Video 2 (720p): KIE's one muse/video-2-0 id covers every usage; text to
video means a prompt with no reference media. 6 credits ($0.03) per generated
second at 720p, sound included.

PixVerse V7: WaveSpeed renders 3-60 s from a prompt at 480p to 2k in eight
aspect ratios, billed per output second by resolution; audio is free.

HappyWan: Alibaba prices are International (Singapore) pay-as-you-go rates.
China (Beijing) and Global list a lower column. On Token Plan, happywan consumes
plan credits reported in Usage.

HappyWan: Alibaba deploys HappyWan Prime US in US (Virginia) only. It needs a US
workspace host and a key of that workspace. Added from the published
documentation, with no recorded call.

HappyWan: List rates by output resolution. The model card offers 50% off until
2027-01-14 at 00:00 UTC.

HappyWan: WaveSpeed renders 2-45 s from a prompt at 480p, 720p or 1080p in six
aspect ratios, billed per output second by resolution.

HappyWan: WaveSpeed's faster Prime tier renders 2-45 s from a prompt at 480p,
720p, 1080p or 4k (optional 10-bit HDR at 4k) in six aspect ratios, billed per
output second by resolution and dynamic range.

Wan 3.0: Alibaba prices are International pay-as-you-go rates. On Token Plan,
wan3.0-video consumes plan credits reported in Usage.

MiniMax H3 (768p): WaveSpeed's Highspeed MiniMax H3 text-to-video variant (768p
only, 4-15 s, $0.06/s list).

MiniMax H3 (768p): WaveSpeed's Lite MiniMax H3 text-to-video variant (480p or
768p, 4-15 s, $0.025/s or $0.04/s list).

MiniMax H3 (768p): WaveSpeed's open-weights MiniMax H3 text-to-video route
(480p/540p/768p/1080p, 3-15 s, $0.04-$0.16/s list).

MiniMax H3 (768p): Nunchux serves MiniMax H3 Fast on its own engine at 480 or
768 pixels.

Hyperflow H3: The open weights are the product, reached through MiniMax-H3-Turbo
at 480p and 768p. Video-to-video is reference-to-video with a video reference.

## image-to-video (`i2v`)

[AA-Video-I2V v2.1](https://artificialanalysis.ai/video/leaderboard/image-to-video),
captured 2026-12-24. Elo from blind comparisons by validated private evaluators.
Prices as of 2026-08-06, 2026-10-17, 2026-10-29, 2026-11-02, 2026-11-07,
2026-11-18, 2026-11-19, 2026-11-25, 2026-11-27, 2026-11-30, 2026-12-08,
2026-12-09, 2026-12-14, 2026-12-15, 2026-12-16, 2026-12-17, 2026-12-18,
2026-12-19, 2026-12-23, 2026-12-25, 2026-12-26, 2026-12-27 and 2026-12-28.

| Rank | Model                 | Creator        | Elo  | Price                                                                                                                                                                                                      | apicity endpoints                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ---- | --------------------- | -------------- | ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Kling 4.5 Preview     | KlingAI        | 1246 | 0.066-0.246 USD/s, 0.059-0.221 USD/s, 0.066-0.246 USD/s                                                                                                                                                    | [fal `kling.v4p5Preview.imageToVideo`](../packages/provider/fal/README.md#kling), [kie `kling-4.5-preview/image-to-video`](../packages/provider/kie/README.md#jobs), [machgen `Kling-v4.5-preview`](../packages/provider/machgen/README.md#generate)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 2    | Dreamina Seedance 2.6 | ByteDance Seed | 1217 | 0.0000104-0.0000256 USD/token, 0.2025-1.335 USD/s, 0.1512-1.01088 USD/s, 0.38-1.52 USD/s, 0.0000032-0.0000128 USD/token                                                                                    | [fal `bytedance.seedance2p6.imageToVideo`](../packages/provider/fal/README.md#bytedance), [kie `bytedance/seedance-2-6`](../packages/provider/kie/README.md#jobs), [machgen `Seedance-2.6`](../packages/provider/machgen/README.md#generate), [wavespeed `api.v3.bytedance.seedance2p6.imageToVideo`](../packages/provider/wavespeed/README.md#bytedance), [nunchux `dreamina-seedance-2-6-261215`](../packages/provider/nunchux/README.md#bytedance)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 3    | PixVerse V7           | PixVerse       | 1186 | 0.036-0.267 USD/s, 0.03552-0.2664 USD/s, 0.04-0.3 USD/s                                                                                                                                                    | [kie `pixverse-v7/image-to-video`](../packages/provider/kie/README.md#jobs), [fal `pixverse.v7.imageToVideo`](../packages/provider/fal/README.md#pixverse), [wavespeed `api.v3.pixverse.pixverseV7.imageToVideo`](../packages/provider/wavespeed/README.md#pixverse)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 4    | Muse Video 2 (720p)   | Meta           | 1185 | 0.08 USD/s, 0.03 USD/s                                                                                                                                                                                     | [fal `meta.museVideo2.imageToVideo`](../packages/provider/fal/README.md#meta), [kie `muse/video-2-0`](../packages/provider/kie/README.md#jobs)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 5    | HappyWan              | Alibaba        | 1184 | 0.05-0.2 USD/s, 0.068-0.59 USD/s, 0.05-0.2 USD/s, 0.068-0.59 USD/s, 0.068-0.59 USD/s, 0.05-0.2 USD/s, 0.068-0.59 USD/s, 0.068-0.28 USD/s, 0.05-0.2 USD/s, 0.05-0.2 USD/s, 0.07-0.59 USD/s, 0.07-0.51 USD/s | [kie `happywan/video`](../packages/provider/kie/README.md#jobs), [kie `happywan/video-prime`](../packages/provider/kie/README.md#jobs), [alibaba `happywan`](../packages/provider/alibaba/README.md#services), [alibaba `happywan-prime`](../packages/provider/alibaba/README.md#services), [alibaba `happywan-prime-us`](../packages/provider/alibaba/README.md#services), [fal `alibaba.happyWan.imageToVideo`](../packages/provider/fal/README.md#alibaba), [fal `alibaba.happyWan.prime.imageToVideo`](../packages/provider/fal/README.md#alibaba), [fal `alibaba.happyWan.us.prime.imageToVideo`](../packages/provider/fal/README.md#alibaba), [wavespeed `api.v3.alibaba.happywan.imageToVideo`](../packages/provider/wavespeed/README.md#alibaba), [wavespeed `api.v3.alibaba.happywan.imageToVideoSpicy`](../packages/provider/wavespeed/README.md#alibaba), [wavespeed `api.v3.alibaba.happywanPrime.imageToVideo`](../packages/provider/wavespeed/README.md#alibaba), [wavespeed `api.v3.alibaba.happywanPrime.imageToVideoSpicy`](../packages/provider/wavespeed/README.md#alibaba) |
| 6    | Dreamina Seedance 2.5 | ByteDance Seed | 1158 | 0.0000094-0.0000234116 USD/token, 0.0000094-0.0000234116 USD/token, 0.085-1.255 USD/s, 0.061488-0.91368 USD/s, 0.18-1.8 USD/s, 0.0000064-0.0000107 USD/token                                               | [fal `bytedance.seedance2p5.imageToVideo`](../packages/provider/fal/README.md#bytedance), [fal `bytedance.seedance2p5.us.imageToVideo`](../packages/provider/fal/README.md#bytedance), [kie `bytedance/seedance-2-5`](../packages/provider/kie/README.md#jobs), [machgen `Seedance-2.5`](../packages/provider/machgen/README.md#generate), [wavespeed `api.v3.bytedance.seedance2p5.imageToVideo`](../packages/provider/wavespeed/README.md#bytedance), [nunchux `dreamina-seedance-2-5-260628`](../packages/provider/nunchux/README.md#bytedance)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 7    | MAGI-2                | Sand.ai        | 1156 | 0.08 USD/s, 0.1 USD/s, 0.088 USD/s                                                                                                                                                                         | [wavespeed `api.v3.sandAi.magi2.imageToVideo`](../packages/provider/wavespeed/README.md#sandai), [fal `sandAi.magi2.imageToVideo`](../packages/provider/fal/README.md#sandai), [kie `magi-2/image-to-video`](../packages/provider/kie/README.md#jobs)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 8    | Bach 1.0 Pro          | Video Rebirth  | 1150 | 0.03-0.24 USD/s                                                                                                                                                                                            | [bach `Bach-1.0-Pro`](../packages/provider/bach/README.md#vdr)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 9    | Utopai X              | Utopai Studios | 1149 | -                                                                                                                                                                                                          | not yet in apicity                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 10   | Dreamina Seedance 2.0 | ByteDance Seed | 1139 | 0.000008-0.000014 USD/token, 0.000014 USD/token, 0.0575-1.04 USD/s, 0.043189-0.7776 USD/s, 0.12-1.2 USD/s, 0.0000043-0.0000077 USD/token                                                                   | [fal `bytedance.seedance2p0.imageToVideo`](../packages/provider/fal/README.md#bytedance), [fal `bytedance.seedance2p0.us.imageToVideo`](../packages/provider/fal/README.md#bytedance), [kie `bytedance/seedance-2`](../packages/provider/kie/README.md#jobs), [machgen `Seedance-2.0`](../packages/provider/machgen/README.md#generate), [wavespeed `api.v3.bytedance.seedance2p0.imageToVideo`](../packages/provider/wavespeed/README.md#bytedance), [nunchux `dreamina-seedance-2-0-260128`](../packages/provider/nunchux/README.md#bytedance)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |

PixVerse V7: WaveSpeed animates an image into a 3-60 s video at 480p to 2k
keeping its aspect ratio, billed per output second by resolution; audio is free.

Muse Video 2 (720p): List rate is $0.08/s at 720p (4-30 s, audio included). The
model page offers 50% off until 2027-01-01 ($0.04/s).

Muse Video 2 (720p): KIE's one muse/video-2-0 id covers every usage; image to
video means a reference_images entry named @Image1 in the prompt (for example
"use @Image1 as the first frame"). 6 credits ($0.03) per generated second at
720p, sound included.

HappyWan: Alibaba prices are International (Singapore) pay-as-you-go rates.
China (Beijing) and Global list a lower column. On Token Plan, happywan consumes
plan credits reported in Usage.

HappyWan: Alibaba deploys HappyWan Prime US in US (Virginia) only. It needs a US
workspace host and a key of that workspace. Added from the published
documentation, with no recorded call.

HappyWan: List rates by output resolution. The model card offers 50% off until
2027-01-14 at 00:00 UTC.

HappyWan: WaveSpeed takes a first frame, a last frame or both and renders 2-45 s
at 480p, 720p or 1080p, billed per output second by resolution.

HappyWan: WaveSpeed's spicy HappyWan image-to-video variant (required first
frame, optional prompt and last frame, 2-45 s at 480p, 720p or 1080p), billed
per output second by resolution.

HappyWan: WaveSpeed's HappyWan Prime, the faster version, with the same frame
and 2-45 s duration choices at 480p, 720p, 1080p or 4k (optional 10-bit HDR at
4k), billed per output second by resolution and dynamic range.

HappyWan: WaveSpeed's spicy HappyWan Prime image-to-video variant, the faster
version (required first frame, optional prompt and last frame, 2-45 s at 480p,
720p, 1080p or 4k), billed per output second by resolution.

Bach 1.0 Pro: Video Rebirth's own BACH API. Set input.task to "i2v" with
input.image_url and/or input.end_image_url; 5-16 s at 480p ($0.03/s), 1080p
($0.12/s) or 4k ($0.24/s), billed rounded up to whole seconds.

## video-to-video (`v2v`)

[AA-Video-Editing v1.2](https://artificialanalysis.ai/video/leaderboard/video-editing),
captured 2026-12-24. Ranks video models on editing a video from a text
instruction, audio kept, by Elo from pairwise human preference votes. Prices as
of 2026-08-25, 2026-09-11, 2026-11-02, 2026-11-12, 2026-11-18, 2026-11-19,
2026-11-21, 2026-11-22, 2026-11-25, 2026-11-27, 2026-11-30, 2026-12-08,
2026-12-09, 2026-12-14, 2026-12-15, 2026-12-16, 2026-12-17, 2026-12-18,
2026-12-23, 2026-12-26 and 2027-01-01.

| Rank | Model                 | Creator           | Elo  | Price                                                                                                                                                                                                                                                          | apicity endpoints                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ---- | --------------------- | ----------------- | ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Muse Video 2 (720p)   | Meta              | 1256 | 0.08 USD/s, 0.08 USD/s, 0.08 USD/s                                                                                                                                                                                                                             | [fal `meta.museVideo2.videoToVideo`](../packages/provider/fal/README.md#meta), [fal `meta.museVideo2.continueVideo`](../packages/provider/fal/README.md#meta), [wavespeed `api.v3.meta.museVideo2.videoEdit`](../packages/provider/wavespeed/README.md#meta)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 2    | HappyWan              | Alibaba           | 1244 | 0.05-0.2 USD/s, 0.068-0.59 USD/s, 0.05-0.2 USD/s, 0.068-0.59 USD/s, 0.068-0.59 USD/s, 0.05-0.2 USD/s, 0.068-0.59 USD/s, 0.068-0.28 USD/s, 0.05-0.2 USD/s, 0.068-0.59 USD/s, 0.068-0.28 USD/s, 0.05-0.2 USD/s, 0.07-0.51 USD/s, 0.05-0.2 USD/s, 0.07-0.51 USD/s | [kie `happywan/video`](../packages/provider/kie/README.md#jobs), [kie `happywan/video-prime`](../packages/provider/kie/README.md#jobs), [alibaba `happywan`](../packages/provider/alibaba/README.md#services), [alibaba `happywan-prime`](../packages/provider/alibaba/README.md#services), [alibaba `happywan-prime-us`](../packages/provider/alibaba/README.md#services), [fal `alibaba.happyWan.editVideo`](../packages/provider/fal/README.md#alibaba), [fal `alibaba.happyWan.prime.editVideo`](../packages/provider/fal/README.md#alibaba), [fal `alibaba.happyWan.us.prime.editVideo`](../packages/provider/fal/README.md#alibaba), [fal `alibaba.happyWan.extendVideo`](../packages/provider/fal/README.md#alibaba), [fal `alibaba.happyWan.prime.extendVideo`](../packages/provider/fal/README.md#alibaba), [fal `alibaba.happyWan.us.prime.extendVideo`](../packages/provider/fal/README.md#alibaba), [wavespeed `api.v3.alibaba.happywan.videoEdit`](../packages/provider/wavespeed/README.md#alibaba), [wavespeed `api.v3.alibaba.happywanPrime.videoEdit`](../packages/provider/wavespeed/README.md#alibaba), [wavespeed `api.v3.alibaba.happywan.videoExtend`](../packages/provider/wavespeed/README.md#alibaba), [wavespeed `api.v3.alibaba.happywanPrime.videoExtend`](../packages/provider/wavespeed/README.md#alibaba) |
| 3    | Dreamina Seedance 2.6 | ByteDance Seed    | 1218 | 0.0000064-0.0000256 USD/token, 0.46-1.84 USD/s, 0.2025-1.335 USD/s, 0.1512-1.01088 USD/s                                                                                                                                                                       | [fal `bytedance.seedance2p6.referenceToVideo`](../packages/provider/fal/README.md#bytedance), [wavespeed `api.v3.bytedance.seedance2p6.videoEdit`](../packages/provider/wavespeed/README.md#bytedance), [kie `bytedance/seedance-2-6`](../packages/provider/kie/README.md#jobs), [machgen `Seedance-2.6`](../packages/provider/machgen/README.md#generate)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 4    | Wan 3.0               | Alibaba           | 1218 | 0.05-0.2 USD/s, 0.07-0.28 USD/s, 0.05-0.2 USD/s, 0.07-0.28 USD/s, 0.04-0.16 USD/s, 0.0612-0.252 USD/s, 0.05-0.2 USD/s, 0.068-0.28 USD/s                                                                                                                        | [wavespeed `api.v3.alibaba.wan3p0.videoEdit`](../packages/provider/wavespeed/README.md#alibaba), [wavespeed `api.v3.alibaba.wan3p0Prime.videoEdit`](../packages/provider/wavespeed/README.md#alibaba), [wavespeed `api.v3.alibaba.wan3p0.videoExtend`](../packages/provider/wavespeed/README.md#alibaba), [wavespeed `api.v3.alibaba.wan3p0Prime.videoExtend`](../packages/provider/wavespeed/README.md#alibaba), [kie `wan/3-0-video`](../packages/provider/kie/README.md#jobs), [kie `wan/3-0-video-prime`](../packages/provider/kie/README.md#jobs), [alibaba `wan3.0-video`](../packages/provider/alibaba/README.md#services), [alibaba `wan3.0-video-prime`](../packages/provider/alibaba/README.md#services)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 5    | Bach 1.0 Pro          | Video Rebirth     | 1209 | -                                                                                                                                                                                                                                                              | not yet in apicity                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 6    | Gemini Omni Flash 1.2 | Google            | 1178 | dynamic, 0.028-0.252 USD/s, 0.02-0.11 USD/s, 0.023172-0.208512 USD/s, 0.008-1.5 USD/generation, -                                                                                                                                                              | [fal `geminiOmniFlash.v1p2.edit`](../packages/provider/fal/README.md#geminiomniflash), [wavespeed `api.v3.google.geminiOmni1p2Flash.videoEdit`](../packages/provider/wavespeed/README.md#google), [kie `google/gemini-omni-flash-1-2`](../packages/provider/kie/README.md#jobs), [machgen `Gemini-Omni-1.2-Flash`](../packages/provider/machgen/README.md#generate), [googleflow `omni-flash-1.2`](../packages/provider/googleflow/README.md#videos), [google `gemini-omni-1.2-flash`](../packages/provider/google/README.md#projects)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 7    | Dreamina Seedance 2.5 | ByteDance Seed    | 1168 | 0.0000058-0.0000234116 USD/token, 0.0000058-0.0000234116 USD/token, 0.11-1.1 USD/s, 0.085-1.255 USD/s, 0.061488-0.91368 USD/s                                                                                                                                  | [fal `bytedance.seedance2p5.referenceToVideo`](../packages/provider/fal/README.md#bytedance), [fal `bytedance.seedance2p5.us.referenceToVideo`](../packages/provider/fal/README.md#bytedance), [wavespeed `api.v3.bytedance.seedance2p5.videoEdit`](../packages/provider/wavespeed/README.md#bytedance), [kie `bytedance/seedance-2-5`](../packages/provider/kie/README.md#jobs), [machgen `Seedance-2.5`](../packages/provider/machgen/README.md#generate)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 8    | FLUX 3.1 (Quality)    | Black Forest Labs | 1167 | 0.13-0.44 USD/s, 0.11-0.44 USD/s                                                                                                                                                                                                                               | [fal `blackforestlabs.flux3p1.referenceToVideo`](../packages/provider/fal/README.md#blackforestlabs), [wavespeed `api.v3.blackForestLabs.flux3p1Video.videoEdit`](../packages/provider/wavespeed/README.md#blackforestlabs)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 9    | Hyperflow H3          | Video Rebirth     | 1165 | 0.02 USD/s                                                                                                                                                                                                                                                     | [machgen `MiniMax-H3-Turbo adapter=hyperflow`](../packages/provider/machgen/README.md#generate)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 10   | Gemini Omni Flash 1.1 | Google            | 1156 | dynamic, 0.04-0.36 USD/s, 0.02-0.11 USD/s, -                                                                                                                                                                                                                   | [fal `geminiOmniFlash.v1p1.edit`](../packages/provider/fal/README.md#geminiomniflash), [wavespeed `api.v3.google.geminiOmni1p1Flash.videoEdit`](../packages/provider/wavespeed/README.md#google), [kie `google/gemini-omni-flash-1-1`](../packages/provider/kie/README.md#jobs), [google `gemini-omni-1.1-flash-preview`](../packages/provider/google/README.md#projects)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |

Muse Video 2 (720p): List rates charge every input video second processed plus
every generated second. The model card offers 50% off until 2027-01-01.

Muse Video 2 (720p): Continue-video returns only the new clip, and list rates
charge it plus every input second processed (at most the input's last 30 s). The
model card offers 50% off until 2027-01-01.

Muse Video 2 (720p): WaveSpeed edits a source clip (only its first 30 s are
used) with a prompt and up to 20 reference images and 5 audio clips, keeping its
length; it bills the source and the edit for that length each, held to 4-30 s,
at $0.08 per second (no promotion; references are not billed).

HappyWan: Alibaba prices are International (Singapore) pay-as-you-go rates.
China (Beijing) and Global list a lower column. On Token Plan, happywan consumes
plan credits reported in Usage.

HappyWan: Alibaba deploys HappyWan Prime US in US (Virginia) only. It needs a US
workspace host and a key of that workspace. Added from the published
documentation, with no recorded call.

HappyWan: List rates by output resolution, charged on the output, the source and
any extra reference video seconds. The model card offers 50% off until
2027-01-14 at 00:00 UTC.

HappyWan: Prime edit-video on fal bills the output at the listed rate by
resolution (including 4K and 4K HDR), and the source and any extra reference
video at the lower input rate. The model card offers 50% off until 2027-01-14 at
00:00 UTC.

HappyWan: Prime US edit-video on fal runs in the US region at the Prime
edit-video rates: the output at the listed rate by resolution, and the source
and any extra reference video at 60% of it. The card dates its 50% offer's end
to 2026-12-14 at 00:00 UTC, but a 2026-12-15 call still billed half of list.

HappyWan: Extend-video on fal returns only the new segment, and bills it, the
source and any extra reference video at the listed rate by resolution. The model
card offers 50% off until 2027-01-14 at 00:00 UTC.

HappyWan: Prime extend-video on fal returns only the new segment and bills it at
the listed rate by resolution (including 4K and 4K HDR), and the source and any
extra reference video at the lower input rate. The model card offers 50% off
until 2027-01-14 at 00:00 UTC.

HappyWan: Prime extend-video on fal returns only the new segment and bills it at
the listed rate by resolution, and the source and any extra reference video at
60% of it. The model card offers 50% off until 2027-01-14 at 00:00 UTC.

HappyWan: WaveSpeed edits a 2-45 s source at 480p, 720p or 1080p and bills the
source's rounded-up seconds twice, once as input and once as output, by
resolution.

HappyWan: WaveSpeed's Prime edit edits a 2-45 s source at 480p, 720p, 1080p or
4k and bills the source's rounded-up seconds once at the output rate and once at
the lower input rate (60% up to 1080p, $0.31/s at 4k).

HappyWan: WaveSpeed extends a source forward, backward or both ways by 2-45 s at
480p, 720p or 1080p, and bills the source's rounded-up seconds (twice for both)
plus the new seconds, by resolution.

HappyWan: WaveSpeed's Prime extend extends a source forward, backward or both
ways by 2-45 s at 480p, 720p, 1080p or 4k, billing the output seconds (new
seconds, plus the source for both) at the output rate and the source's
rounded-up seconds at the lower input rate (60% up to 1080p, $0.31/s at 4k).

Wan 3.0: WaveSpeed's standard (non-Prime) extend appends 2-30 s to a source
video from its final frame, with optional last_image, at 480p, 720p or 1080p,
billing only the new seconds at 0.05-0.20 USD/s.

Wan 3.0: WaveSpeed extends a source video forward by 2-30 s from its final frame
(retaining up to the last 120 s of source), with optional last_image, at 480p,
720p or 1080p, billing only the new extension seconds at the Prime rates.

Wan 3.0: Alibaba prices are International pay-as-you-go rates. On Token Plan,
wan3.0-video consumes plan credits reported in Usage.

FLUX 3.1 (Quality): Video editing is reference-to-video with the clip in
video_urls; references are not billed. The model card offers 50% off until
2026-12-23 at 08:00 UTC, then 25% off until 2027-01-06 at 08:00 UTC.

FLUX 3.1 (Quality): WaveSpeed serves Quality and Fast on one endpoint. Omit mode
or pass mode="quality" for Quality. Bills input duration rounded up to whole
seconds (5-20 s) by mode and resolution; optional reference images (up to 7) add
no surcharge.

Hyperflow H3: The open weights are the product, reached through MiniMax-H3-Turbo
at 480p and 768p. Video-to-video is reference-to-video with a video reference.

## reference-to-video (`r2v`)

[AA-Video-T2V v2.1](https://artificialanalysis.ai/video/leaderboard/text-to-video)
and
[AA-Video-I2V v2.1](https://artificialanalysis.ai/video/leaderboard/image-to-video),
captured 2026-12-30. Derived: models from the text-to-video and image-to-video
top 10 with a reference-to-video endpoint, ordered by the better of their two
Elos; Artificial Analysis publishes no reference-to-video leaderboard. Prices as
of 2026-08-25, 2026-09-11, 2026-10-25, 2026-10-29, 2026-11-02, 2026-11-18,
2026-11-19, 2026-11-21, 2026-11-25, 2026-11-27, 2026-11-30, 2026-12-01,
2026-12-08, 2026-12-09, 2026-12-14, 2026-12-16, 2026-12-17, 2026-12-18,
2026-12-19, 2026-12-23, 2026-12-26, 2026-12-27 and 2027-01-01.

| Rank | Model                 | Creator        | Elo  | Price                                                                                                                                                                                         | apicity endpoints                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ---- | --------------------- | -------------- | ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Kling 4.5 Preview     | KlingAI        | 1270 | 0.066-0.246 USD/s, 0.059-0.221 USD/s                                                                                                                                                          | [fal `kling.v4p5Preview.referenceToVideo`](../packages/provider/fal/README.md#kling), [kie `kling-4.5-preview/reference-to-video`](../packages/provider/kie/README.md#jobs)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 2    | Muse Video 2 (720p)   | Meta           | 1262 | 0.08 USD/s, 0.08 USD/s, 0.03 USD/s                                                                                                                                                            | [fal `meta.museVideo2.referenceToVideo`](../packages/provider/fal/README.md#meta), [wavespeed `api.v3.meta.museVideo2.referenceToVideo`](../packages/provider/wavespeed/README.md#meta), [kie `muse/video-2-0`](../packages/provider/kie/README.md#jobs)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 3    | Dreamina Seedance 2.6 | ByteDance Seed | 1236 | 0.0000064-0.0000256 USD/token, 0.2025-1.335 USD/s, 0.1512-1.01088 USD/s, 0.23-1.52 USD/s, 0.0000032-0.0000128 USD/token                                                                       | [fal `bytedance.seedance2p6.referenceToVideo`](../packages/provider/fal/README.md#bytedance), [kie `bytedance/seedance-2-6`](../packages/provider/kie/README.md#jobs), [machgen `Seedance-2.6`](../packages/provider/machgen/README.md#generate), [wavespeed `api.v3.bytedance.seedance2p6.referenceToVideo`](../packages/provider/wavespeed/README.md#bytedance), [nunchux `dreamina-seedance-2-6-261215`](../packages/provider/nunchux/README.md#bytedance)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 4    | PixVerse V7           | PixVerse       | 1207 | 0.036-0.267 USD/s, 0.03552-0.2664 USD/s, 0.04-0.3 USD/s                                                                                                                                       | [kie `pixverse-v7/reference-to-video`](../packages/provider/kie/README.md#jobs), [fal `pixverse.v7.referenceToVideo`](../packages/provider/fal/README.md#pixverse), [wavespeed `api.v3.pixverse.pixverseV7.referenceToVideo`](../packages/provider/wavespeed/README.md#pixverse)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 5    | HappyWan              | Alibaba        | 1195 | 0.05-0.2 USD/s, 0.068-0.59 USD/s, 0.05-0.2 USD/s, 0.068-0.59 USD/s, 0.068-0.59 USD/s, 0.05-0.2 USD/s, 0.068-0.59 USD/s, 0.068-0.28 USD/s, 0.05-0.2 USD/s, 0.07-0.59 USD/s                     | [kie `happywan/video`](../packages/provider/kie/README.md#jobs), [kie `happywan/video-prime`](../packages/provider/kie/README.md#jobs), [alibaba `happywan`](../packages/provider/alibaba/README.md#services), [alibaba `happywan-prime`](../packages/provider/alibaba/README.md#services), [alibaba `happywan-prime-us`](../packages/provider/alibaba/README.md#services), [fal `alibaba.happyWan.referenceToVideo`](../packages/provider/fal/README.md#alibaba), [fal `alibaba.happyWan.prime.referenceToVideo`](../packages/provider/fal/README.md#alibaba), [fal `alibaba.happyWan.us.prime.referenceToVideo`](../packages/provider/fal/README.md#alibaba), [wavespeed `api.v3.alibaba.happywan.referenceToVideo`](../packages/provider/wavespeed/README.md#alibaba), [wavespeed `api.v3.alibaba.happywanPrime.referenceToVideo`](../packages/provider/wavespeed/README.md#alibaba)                                                                                               |
| 6    | Wan 3.0               | Alibaba        | 1169 | 0.05-0.2 USD/s, 0.068-0.28 USD/s, 0.04-0.16 USD/s, 0.0612-0.252 USD/s, 0.049-0.191 USD/s, 0.05-0.2 USD/s, 0.07-0.28 USD/s, 0.05-0.2 USD/s, 0.068-0.28 USD/s, 0.05-0.2 USD/s, 0.068-0.28 USD/s | [fal `alibaba.wan3p0.referenceToVideo`](../packages/provider/fal/README.md#alibaba), [fal `alibaba.wan3p0Prime.referenceToVideo`](../packages/provider/fal/README.md#alibaba), [kie `wan/3-0-video`](../packages/provider/kie/README.md#jobs), [kie `wan/3-0-video-prime`](../packages/provider/kie/README.md#jobs), [machgen `Alibaba-Wan-3.0`](../packages/provider/machgen/README.md#generate), [wavespeed `api.v3.alibaba.wan3p0.referenceToVideo`](../packages/provider/wavespeed/README.md#alibaba), [wavespeed `api.v3.alibaba.wan3p0Prime.referenceToVideo`](../packages/provider/wavespeed/README.md#alibaba), [nunchux `wan3.0-video`](../packages/provider/nunchux/README.md#alibaba), [nunchux `wan3.0-video-prime`](../packages/provider/nunchux/README.md#alibaba), [alibaba `wan3.0-video`](../packages/provider/alibaba/README.md#services), [alibaba `wan3.0-video-prime`](../packages/provider/alibaba/README.md#services)                                          |
| 7    | MiniMax H3 (768p)     | MiniMax        | 1161 | 0.05-0.16 USD/s, 0.04-0.065 USD/s, 0.015-0.15 USD/s, 0.1-0.14 USD/s, 0.06 USD/s, 0.025-0.04 USD/s, 0.05-0.2 USD/s, 0.05-0.2 USD/s, 0.08-0.13 USD/s, 0.018-0.03 USD/s                          | [fal `minimax.h3.referenceToVideo`](../packages/provider/fal/README.md#minimax), [kie `minimax-h3/reference-to-video`](../packages/provider/kie/README.md#jobs), [machgen `MiniMax-H3`](../packages/provider/machgen/README.md#generate), [wavespeed `api.v3.minimax.h3.referenceToVideo`](../packages/provider/wavespeed/README.md#minimax), [wavespeed `api.v3.minimax.h3Highspeed.referenceToVideo`](../packages/provider/wavespeed/README.md#minimax), [wavespeed `api.v3.minimax.h3Lite.referenceToVideo`](../packages/provider/wavespeed/README.md#minimax), [wavespeed `api.v3.wavespeedAi.minimaxH3Singularity.referenceToVideo`](../packages/provider/wavespeed/README.md#wavespeedai), [wavespeed `api.v3.wavespeedAi.minimaxH3.referenceToVideo`](../packages/provider/wavespeed/README.md#wavespeedai), [nunchux `MiniMax-H3`](../packages/provider/nunchux/README.md#minimax), [nunchux `nunchux-minimax-h3-fast-ref2va`](../packages/provider/nunchux/README.md#videos) |
| 8    | Dreamina Seedance 2.5 | ByteDance Seed | 1158 | 0.0000058-0.0000234116 USD/token, 0.0000058-0.0000234116 USD/token, 0.085-1.255 USD/s, 0.061488-0.91368 USD/s, 0.11-1.8 USD/s, 0.0000064-0.0000107 USD/token                                  | [fal `bytedance.seedance2p5.referenceToVideo`](../packages/provider/fal/README.md#bytedance), [fal `bytedance.seedance2p5.us.referenceToVideo`](../packages/provider/fal/README.md#bytedance), [kie `bytedance/seedance-2-5`](../packages/provider/kie/README.md#jobs), [machgen `Seedance-2.5`](../packages/provider/machgen/README.md#generate), [wavespeed `api.v3.bytedance.seedance2p5.referenceToVideo`](../packages/provider/wavespeed/README.md#bytedance), [nunchux `dreamina-seedance-2-5-260628`](../packages/provider/nunchux/README.md#bytedance)                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 9    | MAGI-2                | Sand.ai        | 1156 | 0.08 USD/s, 0.1 USD/s, 0.088 USD/s                                                                                                                                                            | [wavespeed `api.v3.sandAi.magi2.referenceToVideo`](../packages/provider/wavespeed/README.md#sandai), [fal `sandAi.magi2.referenceToVideo`](../packages/provider/fal/README.md#sandai), [kie `magi-2/reference-to-video`](../packages/provider/kie/README.md#jobs)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 10   | Hyperflow H3          | Video Rebirth  | 1155 | 0.02 USD/s                                                                                                                                                                                    | [machgen `MiniMax-H3-Turbo adapter=hyperflow`](../packages/provider/machgen/README.md#generate)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |

Muse Video 2 (720p): List rate is $0.08/s at 720p (4-30 s, audio included;
reference images and audio are not billed). The model page offers 50% off until
2027-01-01 ($0.04/s).

Muse Video 2 (720p): WaveSpeed renders 4-30 s from a prompt and 1-20 reference
images (up to 5 audio clips) in six aspect ratios at $0.08 per requested second
(no promotion; references are not billed); it names no output resolution.

Muse Video 2 (720p): KIE's one muse/video-2-0 id covers every usage; reference
to video means any mix of reference_images (up to 20), reference_videos (up to 5) and reference_audios (up to 5) named @ImageN, @VideoN or @AudioN in the
prompt. 6 credits ($0.03) per generated second at 720p, sound and reference
images included.

PixVerse V7: WaveSpeed takes up to 30 reference images, 5 videos and 5 audio
clips for a 3-60 s video at 480p to 2k, billed per second on the output plus the
reference videos' combined length (rounded up, capped at 30 s); images and audio
are free.

HappyWan: Alibaba prices are International (Singapore) pay-as-you-go rates.
China (Beijing) and Global list a lower column. On Token Plan, happywan consumes
plan credits reported in Usage.

HappyWan: Alibaba deploys HappyWan Prime US in US (Virginia) only. It needs a US
workspace host and a key of that workspace. Added from the published
documentation, with no recorded call.

HappyWan: List rates by output resolution, billed on the output and every
reference video second. The model card offers 50% off until 2027-01-14 at 00:00
UTC.

HappyWan: Prime list rates by output resolution. Every reference video second
bills at the lower input rate. The model card offers 50% off until 2027-01-14 at
00:00 UTC.

HappyWan: WaveSpeed renders 2-45 s from reference images, videos and audio at
480p, 720p or 1080p, billed per output second plus the combined reference video
length, rounded up, by resolution.

HappyWan: WaveSpeed's faster Prime tier renders 2-45 s from reference images,
videos and audio at 480p, 720p, 1080p or 4k (optional 10-bit HDR at 4k), billing
output seconds at the output rate (+$0.08/s for HDR) and the combined reference
video length, rounded up, at the lower input rate (60% up to 1080p, $0.31/s at
4k).

Wan 3.0: Alibaba prices are International pay-as-you-go rates. On Token Plan,
wan3.0-video consumes plan credits reported in Usage.

MiniMax H3 (768p): WaveSpeed's Highspeed MiniMax H3 reference-to-video variant
(768p only, 4-15 s, $0.06/s list plus reference-video seconds).

MiniMax H3 (768p): WaveSpeed's Lite MiniMax H3 reference-to-video variant (480p
or 768p, 4-15 s, $0.025/s or $0.04/s list plus reference-video seconds).

MiniMax H3 (768p): WaveSpeed's open-weights MiniMax H3 Singularity
reference-to-video variant (480p/540p/768p/1080p, 3-15 s, $0.05-$0.20/s list
plus reference-video seconds and $0.02 per reference image or audio clip).

MiniMax H3 (768p): WaveSpeed's open-weights MiniMax H3 reference-to-video route
(480p/540p/768p/1080p, 3-15 s, $0.05-$0.20/s list plus reference-video seconds
and $0.02 per reference image or audio clip).

MiniMax H3 (768p): Nunchux serves MiniMax H3 Fast on its own engine at 480 or
768 pixels.

Hyperflow H3: The open weights are the product, reached through MiniMax-H3-Turbo
at 480p and 768p. Video-to-video is reference-to-video with a video reference.

## speech-to-text (`stt`)

[AA-WER v2.2](https://artificialanalysis.ai/speech-to-text/non-streaming),
captured 2026-12-31. Ranks non-streaming speech-to-text models by word error
rate (%) across the Artificial Analysis AA-WER v2.2 transcription datasets;
lower is better. Prices as of 2026-12-11, 2026-12-23, 2026-12-24, 2026-12-25 and
2026-12-31.

| Rank | Model                                | Creator          | WER (%) | Price                                                      | apicity endpoints                                                                                                                                                               |
| ---- | ------------------------------------ | ---------------- | ------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Qwen-Audio-4-ASR                     | Alibaba          | 1.58%   | 0.00003 USD/s                                              | [alibaba `qwen-audio-4-asr`](../packages/provider/alibaba/README.md#services)                                                                                                   |
| 2    | Seed ASR 2.5                         | ByteDance Seed   | 1.59%   | -                                                          | not yet in apicity                                                                                                                                                              |
| 3    | Fun-Realtime-ASR-preview             | Alibaba          | 1.67%   | 0.00009 USD/s                                              | [alibaba `fun-asr-realtime`](../packages/provider/alibaba/README.md#apiws) (WebSocket)                                                                                          |
| 4    | Scribe v3                            | ElevenLabs       | 1.87%   | 0.0000555556-0.0000694444 USD/s, 0.0001666667-0.0002 USD/s | [elevenlabs `scribe_v3`](../packages/provider/elevenlabs/README.md#speechtotext), [wavespeed `api.v3.elevenlabs.scribeV3`](../packages/provider/wavespeed/README.md#elevenlabs) |
| 5    | MAI-Transcribe-2.5                   | Microsoft AI     | 1.88%   | -                                                          | not yet in apicity                                                                                                                                                              |
| 6    | Xing Audio ASR                       | China Telecom AI | 1.93%   | -                                                          | not yet in apicity                                                                                                                                                              |
| 7    | Mistral Voxtral Small Transcribe 3.1 | Mistral          | 1.96%   | -                                                          | not yet in apicity                                                                                                                                                              |
| 8    | MAI-Transcribe-2                     | Microsoft AI     | 1.97%   | 0.0000277778 USD/s                                         | [fal `microsoft.maiTranscribe2.speechToText`](../packages/provider/fal/README.md#microsoft)                                                                                     |
| 9    | Zoom Scribe V2.1 Pro                 | Zoom             | 1.98%   | -                                                          | not yet in apicity                                                                                                                                                              |
| 10   | Mistral Voxtral Mini Transcribe 3.1  | Mistral          | 1.98%   | -                                                          | not yet in apicity                                                                                                                                                              |

Qwen-Audio-4-ASR: Send one file as the input_audio part of the last user message
(public URL or Base64 data URI, up to 5 minutes) and name its type in
parameters.format. The transcript is in the top-level text, not under output.
Pass usage.duration as costHints.durationSeconds. The price shown is
International (Singapore) and Germany (Frankfurt), $0.00003/s; China (Beijing),
the default host, lists $0.000028/s.

Fun-Realtime-ASR-preview: WebSocket-only: open the session with
connectAlibabaInference from @apicity/alibaba/realtime (or
alibaba.ws.apiWs.v1.inference), send a run-task event for model
"fun-asr-realtime", stream binary mono audio frames after task-started, then
send finish-task; the CLI describes this row and does not open sessions. Price
is the International (Singapore) list rate ($0.00009/s); China (Beijing) lists
0.000047 USD/s.

## speech-to-text-streaming (`stt-streaming`)

[AA-WER Streaming](https://artificialanalysis.ai/speech-to-text/streaming),
captured 2026-12-23. Ranks streaming speech-to-text models by final word error
rate (%) across the Artificial Analysis AA-WER Streaming datasets (best host per
model); lower is better. Prices as of 2026-12-11, 2026-12-24 and 2026-12-30.

| Rank | Model                                     | Creator       | WER (%) | Price              | apicity endpoints                                                                                            |
| ---- | ----------------------------------------- | ------------- | ------- | ------------------ | ------------------------------------------------------------------------------------------------------------ |
| 1    | Qwen-Audio-4-ASR-Streaming-Preview        | Alibaba Cloud | 1.87%   | 0.00005 USD/s      | [alibaba `qwen-audio-4-asr-streaming`](../packages/provider/alibaba/README.md#apiws) (WebSocket)             |
| 2    | Zoom Scribe V2.1 Pro Live                 | Zoom          | 2.20%   | -                  | not yet in apicity                                                                                           |
| 3    | MAI-Transcribe-2-Streaming                | Microsoft AI  | 2.33%   | 0.00015 USD/s      | [fal `microsoft.maiTranscribe2Streaming.realtime`](../packages/provider/fal/README.md#microsoft) (WebSocket) |
| 4    | Gemini Transcribe Live 1                  | Google        | 2.43%   | -                  | [google `gemini-transcribe-live-1`](../packages/provider/google/README.md#google) (WebSocket)                |
| 5    | Grok Voice Transcribe 2.0 (Streaming)     | SpaceXAI      | 2.54%   | 0.0000555556 USD/s | [xai `grok-voice-transcribe-2.0`](../packages/provider/xai/README.md#stt) (WebSocket)                        |
| 6    | ElevenLabs Scribe v3 Live                 | ElevenLabs    | 2.66%   | 0.0000611111 USD/s | [elevenlabs `scribe_v3_live`](../packages/provider/elevenlabs/README.md#speechtotext) (WebSocket)            |
| 7    | Gemini 3.5 Transcribe Live                | Google        | 2.68%   | -                  | [google `gemini-3.5-transcribe-live`](../packages/provider/google/README.md#google) (WebSocket)              |
| 8    | Rumble-2 Realtime                         | Reson8        | 2.71%   | -                  | not yet in apicity                                                                                           |
| 9    | Muse Voice Transcribe                     | Meta          | 2.90%   | -                  | not yet in apicity                                                                                           |
| 10   | Cartesia Ink Preview (external endpoints) | Cartesia      | 2.91%   | -                  | not yet in apicity                                                                                           |

Qwen-Audio-4-ASR-Streaming-Preview: Open alibaba.ws.apiWs.v1.inference (or
connectAlibabaInference from @apicity/alibaba/realtime) on the server. For the
board’s Preview entry, send run-task with the GA model ID
"qwen-audio-4-asr-streaming". Wait for task-started, stream binary audio via
sendAudio, then send finish-task. Read payload.output.sentence.text on
result-generated. Pass the final task-finished payload.usage.duration once as
costHints.durationSeconds. Only audio is billed, at $0.000035/s in Beijing or
$0.00005/s in Singapore. The CLI describes the WebSocket session.

MAI-Transcribe-2-Streaming: WebSocket-only: open the session with
connectFalMaiTranscribe2StreamingRealtime from @apicity/fal/realtime (or
fal.ws.microsoft.maiTranscribe2Streaming.realtime) authenticating server-side
via Authorization: Key; send binary MessagePack events (optional session.update
for sample rate/language, base64 PCM16 mono audio via sendAudio /
input_audio_buffer.append, then commit() / input_audio_buffer.commit) and
receive conversation.item.input_audio_transcription.intermediate, .delta, and
.completed events; the CLI describes this row and does not open sessions. Billed
at $0.00015 per second of session time (pass costHints.durationSeconds).

Gemini Transcribe Live 1: WebSocket-only: open the session with
connectGoogleBidiGenerateContent from @apicity/google/realtime (or
google.ws.google.cloud.aiplatform.v1.llmBidiService.bidiGenerateContent) on
location "us" or "eu" with an OAuth token, send a setup message whose model is
googleLiveModelName("gemini-transcribe-live-1", { project, location }) with
responseModalities ["TEXT"] and inputAudioTranscription, wait for setupComplete,
stream 16 kHz mono PCM in realtimeInput.audio, then send audioStreamEnd; the CLI
describes this row and does not open sessions. Billed per token: $2.50/1M audio
input and $15.00/1M text output, stated in usageMetadata.

Grok Voice Transcribe 2.0 (Streaming): WebSocket-only: open the session with
connectXaiStt from @apicity/xai/realtime (or xai.ws.v1.stt) passing query params
such as model, encoding, and sample_rate, wait for transcript.created, stream
raw binary audio frames via sendAudio, then send {"type":"audio.done"} to flush
transcript.done; the CLI describes this row with --method WS and does not open
sessions. Billed at $0.20/hr (0.0000555556 USD/s; +$0.05/hr with redact).

ElevenLabs Scribe v3 Live: WebSocket-only: open the session with
connectElevenLabsSpeechToTextRealtime from @apicity/elevenlabs/realtime (or
elevenlabs.ws.v1.speechToText.realtime) passing query params such as model_id
and audio_format, wait for session_started, stream base64 PCM with sendAudio
(input_audio_chunk), then commit() for committed_transcript; the CLI describes
this row with --method WS and does not open sessions. Billed at $0.22/hr of
audio sent (0.0000611111 USD/s).

Gemini 3.5 Transcribe Live: WebSocket-only: open the session with
connectGoogleBidiGenerateContent from @apicity/google/realtime (or
google.ws.google.cloud.aiplatform.v1.llmBidiService.bidiGenerateContent) on
location "global", "us", or "eu" with an OAuth token, send a setup message whose
model is googleLiveModelName("gemini-3.5-transcribe-live", { project, location
}) with responseModalities ["TEXT"] and inputAudioTranscription, wait for
setupComplete, stream 16 kHz mono PCM in realtimeInput.audio, then send
audioStreamEnd; the CLI describes this row and does not open sessions. Billed
per token: $3.50/1M audio input and $21.00/1M text output, stated in
usageMetadata.

## text-to-speech (`tts`)

[AA-Speech-Arena Provider Voice](https://artificialanalysis.ai/text-to-speech/leaderboard/provider-voice),
captured 2026-12-31. Ranks text-to-speech models using each provider's own
voices, by Elo from blind pairwise user comparisons in the Speech Arena. Prices
as of 2026-10-05, 2026-12-11, 2026-12-18, 2026-12-21, 2026-12-30 and 2026-12-31.

| Rank | Model                         | Creator     | Elo  | Price                                                                                                              | apicity endpoints                                                                                                                                                                                                                                                                                                                                                                                                      |
| ---- | ----------------------------- | ----------- | ---- | ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Qwen-Audio-4-TTS              | Alibaba     | 1370 | 0.00002 USD/character, 0.000035 USD/character                                                                      | [alibaba `qwen-audio-4-tts`](../packages/provider/alibaba/README.md#services), [wavespeed `api.v3.alibaba.qwenAudio4.tts`](../packages/provider/wavespeed/README.md#alibaba)                                                                                                                                                                                                                                           |
| 2    | Qwen-Audio-3.1-TTS-Plus       | Alibaba     | 1366 | 0.00003 USD/character, 0.00003 USD/character                                                                       | [alibaba `qwen-audio-3.1-tts-plus`](../packages/provider/alibaba/README.md#services), [fal `alibaba.qwenAudio3p1Tts.plus`](../packages/provider/fal/README.md#alibaba)                                                                                                                                                                                                                                                 |
| 3    | Mistral Voxtral 3.1 TTS       | Mistral     | 1346 | -                                                                                                                  | not yet in apicity                                                                                                                                                                                                                                                                                                                                                                                                     |
| 4    | Fish Audio S3 Pro             | Fish Audio  | 1345 | 0.000015 USD/byte                                                                                                  | [machgen `Fish-S3-Pro`](../packages/provider/machgen/README.md#generate)                                                                                                                                                                                                                                                                                                                                               |
| 5    | Eleven v4 Turbo               | ElevenLabs  | 1344 | 0.00004 USD/character, 0.00004 USD/character, 0.000028 USD/character, 0.00006 USD/character                        | [fal `elevenlabs.tts.elevenV4Turbo`](../packages/provider/fal/README.md#elevenlabs), [elevenlabs `eleven_v4_turbo`](../packages/provider/elevenlabs/README.md#texttospeech), [kie `elevenlabs/text-to-speech-v4-turbo`](../packages/provider/kie/README.md#jobs), [wavespeed `api.v3.elevenlabs.elevenV4Turbo`](../packages/provider/wavespeed/README.md#elevenlabs)                                                   |
| 6    | Eleven v4                     | ElevenLabs  | 1343 | 0.00008 USD/character, 0.00008 USD/character, 0.000056 USD/character, 0.00008 USD/character, 0.00012 USD/character | [fal `elevenlabs.tts.elevenV4`](../packages/provider/fal/README.md#elevenlabs), [elevenlabs `eleven_v4`](../packages/provider/elevenlabs/README.md#texttospeech), [kie `elevenlabs/text-to-speech-v4`](../packages/provider/kie/README.md#jobs), [machgen `Eleven-v4`](../packages/provider/machgen/README.md#generate), [wavespeed `api.v3.elevenlabs.elevenV4`](../packages/provider/wavespeed/README.md#elevenlabs) |
| 7    | Gradium TTS                   | Gradium     | 1324 | -                                                                                                                  | not yet in apicity                                                                                                                                                                                                                                                                                                                                                                                                     |
| 8    | StepAudio 3 TTS               | StepFun     | 1309 | -                                                                                                                  | not yet in apicity                                                                                                                                                                                                                                                                                                                                                                                                     |
| 9    | MOSS-TTS-2.0-Pro-Preview      | MOSS AI     | 1309 | -                                                                                                                  | not yet in apicity                                                                                                                                                                                                                                                                                                                                                                                                     |
| 10   | Lightning V3.1 Pro (Oct 2026) | Smallest.ai | 1300 | -                                                                                                                  | not yet in apicity                                                                                                                                                                                                                                                                                                                                                                                                     |

Qwen-Audio-4-TTS: Pass a qwen-audio-4-tts system voice (e.g. longanhuan_v4) as
input.voice; the response returns an audio URL valid for 24 hours. Price is the
International (Singapore) list rate ($0.2 per 10,000 characters, a Chinese
character counting as 2); China (Beijing) lists $0.197866 per 10,000 characters.

Qwen-Audio-4-TTS: On WaveSpeed, choose one of 33 presets or omit voice for
longanlingxin_v4. Each Han character counts twice toward the price and the
20,000-character limit.

Qwen-Audio-3.1-TTS-Plus: Pass a system voice listed for the model (e.g.
longanhuan_v3.1) as input.voice; the response returns an audio URL valid for 24
hours. Price is the International (Singapore) list rate ($0.3 per 10,000
characters, a Chinese character counting as 2); China (Beijing) lists $0.2 per
10,000 characters.

Fish Audio S3 Pro: task_type T2S with audio_config.voice_id from the account's
Fish Audio voice library (premade voices such as
933563129e564b19a115bedd57b7406a); T2D takes up to 20 audio_config.turns across
up to 10 voices. Billed per UTF-8 byte of the spoken text (T2D prepends
<|speaker:N|> lines).

Eleven v4: task_type T2S with audio_config.voice_id from the account's voice
library (premade voices such as JBFqnCBsd6RMkjVDRZzb); T2D takes
audio_config.turns of up to 10 voices. Billed per character of the spoken text.

## text-to-speech-controlled-voice (`tts-clone`)

[AA-Speech-Arena Controlled Voice](https://artificialanalysis.ai/text-to-speech/leaderboard/controlled-voice),
captured 2026-12-29. Ranks voice cloning models on speaking from a controlled
reference voice, by Elo from blind pairwise user comparisons in the Speech
Arena. Prices as of 2026-10-23, 2026-12-11 and 2026-12-30.

| Rank | Model                    | Creator        | Elo  | Price                                          | apicity endpoints                                                                                                                                                     |
| ---- | ------------------------ | -------------- | ---- | ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Qwen-Audio-4-TTS         | Alibaba        | 1274 | 0.00002 USD/character                          | [alibaba `qwen-audio-4-tts`](../packages/provider/alibaba/README.md#services)                                                                                         |
| 2    | MOSS-TTS-2.0-Pro-Preview | MOSS AI        | 1245 | -                                              | not yet in apicity                                                                                                                                                    |
| 3    | Seed TTS 3.0             | ByteDance Seed | 1235 | -                                              | not yet in apicity                                                                                                                                                    |
| 4    | Qwen-Audio-3.1-TTS-Flash | Alibaba        | 1221 | -                                              | [alibaba `qwen-audio-3.1-tts-flash`](../packages/provider/alibaba/README.md#services)                                                                                 |
| 5    | Qwen-Audio-3.1-TTS-Plus  | Alibaba        | 1214 | 0.00003 USD/character                          | [alibaba `qwen-audio-3.1-tts-plus`](../packages/provider/alibaba/README.md#services)                                                                                  |
| 6    | HeyGen Voice             | HeyGen         | 1190 | 0.00003 USD/character, 0.000035 USD/character  | [fal `heygen.heygenVoice`](../packages/provider/fal/README.md#heygen), [wavespeed `api.v3.heygen.voice`](../packages/provider/wavespeed/README.md#heygen)             |
| 7    | HeyGen Voice Turbo       | HeyGen         | 1188 | 0.000004 USD/character, 0.000005 USD/character | [fal `heygen.heygenVoice.turbo`](../packages/provider/fal/README.md#heygen), [wavespeed `api.v3.heygen.voice.turbo`](../packages/provider/wavespeed/README.md#heygen) |
| 8    | Simba 3.5                | SpeechifyAI    | 1184 | -                                              | not yet in apicity                                                                                                                                                    |
| 9    | Fish Audio S3 Pro        | Fish Audio     | 1172 | -                                              | not yet in apicity                                                                                                                                                    |
| 10   | Mistral Voxtral 3.1 TTS  | Mistral        | 1164 | -                                              | not yet in apicity                                                                                                                                                    |

Qwen-Audio-4-TTS: Two-step cloning: create a voice with
api.v1.services.audio.tts.customization (model voice-enrollment, action
create_voice, target_model qwen-audio-4-tts, a 10-20 s reference recording as
audio; free), poll query_voice until status is OK, then pass its voice_id as
input.voice to api.v1.services.audio.tts.speechSynthesizer. Set
input.speech_mode to similarity to stay closest to the reference recording.
Price is the International (Singapore) list rate ($0.2 per 10,000 characters);
China (Beijing) lists $0.197866.

Qwen-Audio-3.1-TTS-Flash: Two-step cloning: create a voice with
api.v1.services.audio.tts.customization (model voice-enrollment, action
create_voice, target_model qwen-audio-3.1-tts-flash, a 10-20 s reference
recording as audio; free), poll query_voice until status is OK, then pass its
voice_id as input.voice to api.v1.services.audio.tts.speechSynthesizer.
Token-billed: China (Beijing) lists $0.212 / $1.696 per 1M input / output
tokens; International (Singapore) and EU (Frankfurt) list $0.23 / $1.87.

Qwen-Audio-3.1-TTS-Plus: Two-step cloning: create a voice with
api.v1.services.audio.tts.customization (model voice-enrollment, action
create_voice, target_model qwen-audio-3.1-tts-plus, a 10-20 s reference
recording as audio; free), poll query_voice until status is OK, then pass its
voice_id as input.voice to api.v1.services.audio.tts.speechSynthesizer. Price is
the International (Singapore) list rate ($0.3 per 10,000 characters); China
(Beijing) lists $0.2.

HeyGen Voice: Pass reference_audio_url to clone a single speaker (only the first
3 minutes are used); omitting it selects a public voice.

HeyGen Voice: Pass reference_audio to clone a single speaker (only the first 3
minutes are used); omitting it selects a public voice. Minimum charge is 1,000
characters ($0.035) per request.

HeyGen Voice Turbo: Pass reference_audio_url to clone a single speaker (only the
first 3 minutes are used); omitting it selects a public voice.

HeyGen Voice Turbo: Pass reference_audio to clone a single speaker (only the
first 3 minutes are used); omitting it selects a public voice. Minimum charge is
1,000 characters ($0.005) per request.

## speech-to-speech (`s2s`)

[AA-Speech-to-Speech Index v2](https://artificialanalysis.ai/speech-to-speech),
captured 2026-12-31. Ranks real-time speech-to-speech models on the Artificial
Analysis Speech-to-Speech Index v2 (0-100 composite score); higher is better.
Prices as of 2026-12-11, 2026-12-19 and 2027-01-01.

| Rank | Model                         | Creator       | Index | Price                       | apicity endpoints                                                                                                                              |
| ---- | ----------------------------- | ------------- | ----- | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Gemini Live Duplex 1 (Medium) | Google        | 90.9  | -                           | not yet in apicity                                                                                                                             |
| 2    | Phonic 1.1 (High)             | Phonic        | 90.2  | -                           | not yet in apicity                                                                                                                             |
| 3    | Gemini Live 1 (High)          | Google        | 89.6  | -                           | not yet in apicity                                                                                                                             |
| 4    | Qwen Audio 4 Live (alpha)     | Alibaba Cloud | 88.9  | 0.00065 USD/s               | [alibaba `qwen-audio-4-live`](../packages/provider/alibaba/README.md#apiws) (WebSocket)                                                        |
| 5    | GPT-Live-1.2 (Astra, high)    | OpenAI        | 88.3  | 0.0008333333 USD/s          | [openai `gpt-live-1.2`](../packages/provider/openai/README.md#live) (WebSocket)                                                                |
| 6    | Muse Realtime Voice           | Meta          | 86.6  | -                           | not yet in apicity                                                                                                                             |
| 7    | Grok Voice 3.0                | SpaceXAI      | 85.5  | 0.0013333333 USD/s, dynamic | [xai `grok-voice-3.0`](../packages/provider/xai/README.md#realtime) (WebSocket), [fal `xai.grokVoice`](../packages/provider/fal/README.md#xai) |
| 8    | Realtime1-Mini                | Fish Audio    | 84.9  | -                           | not yet in apicity                                                                                                                             |
| 9    | Eleven Realtime v1 Max        | ElevenLabs    | 80.2  | 0.0013333333 USD/s          | [elevenlabs `eleven_realtime_v1_max`](../packages/provider/elevenlabs/README.md#convai) (WebSocket)                                            |

Qwen Audio 4 Live (alpha): WebSocket-only, on a Model Studio workspace host:
open the session with connectAlibabaLive from @apicity/alibaba/realtime (or
alibaba.ws.apiWs.v1.live) with baseURL
https://{WorkspaceId}.cn-beijing.maas.aliyuncs.com (Singapore: ap-southeast-1)
and params { model: "qwen-audio-4-live" }; the shared dashscope hosts do not
serve it. Send session.update with session.model "alpha", the version the board
scores (the default is beta), and delegation { type: "none" }, wait for
session.updated, stream 16 kHz mono PCM with sendAudio, read 24 kHz PCM from
session.output_audio.delta and text from session.output_transcript.delta, then
send session.close and read usage.active_seconds from session.closed. The CLI
describes this row and does not open sessions. Billed per second: $0.000650
active and $0.000325 standby in Singapore, $0.000424 and $0.000212 in Beijing.

GPT-Live-1.2 (Astra, high): Open the GPT-Live primary WebSocket with
connectOpenAiLive from @apicity/openai/realtime (or openai.ws.v1.live.sessions),
send session.start { session: { model: "gpt-live-1.2", audio: { format } } },
wait for session.started, stream base64 PCM with session.input_audio.append,
then send session.close and read usage.seconds from session.closed; POST
v1.live.sessions opens the same session over WebRTC (SDP offer in, SDP answer
out), and the CLI describes the WS row with --method WS and does not open
sessions. The board scores gpt-live-1.2 delegating to an Astra Responses backend
at high effort: session.delegation { type: "responses", responses: { model,
reasoning: { effort: "high" } } }.

Grok Voice 3.0: Mints a client secret for browser Realtime WebSocket sessions;
server callers connect with connectXaiRealtime from @apicity/xai/realtime (model
"grok-voice-3.0").

Grok Voice 3.0: One-shot HTTP turn (audio_url in, WAV reply out) backed by xAI's
Grok Voice agent; not a multi-turn WebSocket session.

Eleven Realtime v1 Max: Mints an ephemeral client secret for Realtime WebSocket
sessions (session.model "eleven_realtime_v1_max"); connect to
wss://api.elevenlabs.io/v1/convai/realtime with connectElevenLabsRealtime from
@apicity/elevenlabs/realtime.

## music-generation-vocal (`music-vocal`)

[AA-Music-Vocal v1.1](https://artificialanalysis.ai/music/leaderboard/vocals),
captured 2026-12-28. Ranks music generation models on tracks with singing or
vocal elements, by Elo from blind pairwise comparisons of two tracks generated
from the same prompt, judged by validated private evaluators. Prices as of
2026-10-05, 2026-11-04, 2026-12-11, 2026-12-14, 2026-12-28 and 2026-12-29.

| Rank | Model           | Creator    | Elo  | Price                                                              | apicity endpoints                                                                                                                                                                                                                                                                               |
| ---- | --------------- | ---------- | ---- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Mureka V9.6     | Mureka     | 1167 | 0.15-0.5 USD/generation, 0.225 USD/generation                      | [fal `mureka.v9p6.generate.song`](../packages/provider/fal/README.md#mureka), [wavespeed `api.v3.murekaAi.murekaV9p6.generateSong`](../packages/provider/wavespeed/README.md#murekaai)                                                                                                          |
| 2    | ACE Music v1    | ACE Studio | 1155 | 0.15 USD/generation                                                | [wavespeed `api.v3.aceMusic.aceMusicV1`](../packages/provider/wavespeed/README.md#acemusic)                                                                                                                                                                                                     |
| 3    | Suno v6.1       | Suno       | 1150 | 0.06-0.12 USD/generation                                           | [kie `ai-music-api/generate`](../packages/provider/kie/README.md#jobs)                                                                                                                                                                                                                          |
| 4    | Suno v6         | Suno       | 1149 | 0.06-0.12 USD/generation                                           | [kie `ai-music-api/generate`](../packages/provider/kie/README.md#jobs)                                                                                                                                                                                                                          |
| 5    | Suno v6-mini    | Suno       | 1137 | 0.06-0.12 USD/generation                                           | [kie `ai-music-api/generate`](../packages/provider/kie/README.md#jobs)                                                                                                                                                                                                                          |
| 6    | Suno v6.1-wild  | Suno       | 1102 | 0.06-0.12 USD/generation                                           | [kie `ai-music-api/generate`](../packages/provider/kie/README.md#jobs)                                                                                                                                                                                                                          |
| 7    | Mureka V9.5     | Mureka     | 1101 | 0.03-0.5 USD/generation, 0.225 USD/generation, 0.75 USD/generation | [fal `mureka.api.generate.song`](../packages/provider/fal/README.md#mureka), [wavespeed `api.v3.murekaAi.murekaV9p5.generateSong`](../packages/provider/wavespeed/README.md#murekaai), [wavespeed `api.v3.murekaAi.murekaV9p5.promptToSong`](../packages/provider/wavespeed/README.md#murekaai) |
| 8    | Migu Music v1.0 | Migu       | 1087 | -                                                                  | not yet in apicity                                                                                                                                                                                                                                                                              |
| 9    | Mureka V9       | Mureka     | 1062 | 0.03-0.5 USD/generation, 0.07 USD/generation                       | [fal `mureka.api.generate.song`](../packages/provider/fal/README.md#mureka), [wavespeed `api.v3.murekaAi.murekaV9.generateSong`](../packages/provider/wavespeed/README.md#murekaai)                                                                                                             |
| 10   | Lyria 3.5       | Google     | 1054 | 0.1 USD/generation, 0.1 USD/generation                             | [fal `google.lyria3p5`](../packages/provider/fal/README.md#google), [wavespeed `api.v3.google.lyria3p5.music`](../packages/provider/wavespeed/README.md#google)                                                                                                                                 |

Mureka V9.6: Dedicated Mureka 9.6 vocal song route; supply lyrics ($0.15/song)
or prompt only ($0.50/song); num_outputs 1-3 billed per song.

Mureka V9.6: Lyrics-based song generation; set duration (120-300 seconds) for a
target length; one song per request at a flat price.

ACE Music v1: Describe the style in prompt and supply the sung lines in lyrics.
Omit lyrics for an instrumental. One flat price per song.

Suno v6.1: Set input.model to "V6_1" and input.instrumental to false.

Suno v6: Set input.model to "V6" and input.instrumental to false.

Suno v6-mini: Set input.model to "V6_MINI" and input.instrumental to false.

Suno v6.1-wild: Set input.model to "V6_1_WILD" and input.instrumental to false.

Mureka V9.5: Leave model at its default, "mureka-9.5".

Mureka V9.5: Lyrics-based song generation; one song per request at a flat price.

Mureka V9.5: Prompt-only song generation (no lyrics input; use generateSong to
supply lyrics); one song per request at a flat price.

Mureka V9: Set model to "mureka-9"; the default is "mureka-9.5".

Mureka V9: Lyrics-based song generation; set number_of_songs (1-3, default 1),
billed per song.

Lyria 3.5: Prompt only: describe the vocals and lyrics in the prompt; there is
no lyrics field.

Lyria 3.5: Put the lyrics or timestamps in the prompt (1-5,000 characters; there
is no lyrics field); optional reference image. One song per run at a flat price.

## music-generation-instrumental (`music-instrumental`)

[AA-Music-Instrumental v1.1](https://artificialanalysis.ai/music/leaderboard/instrumental),
captured 2026-12-28. Ranks music generation models on tracks without vocals, by
Elo from blind pairwise comparisons of two tracks generated from the same
prompt, judged by validated private evaluators. Prices as of 2026-10-05,
2026-12-11, 2026-12-14, 2026-12-24, 2026-12-25, 2026-12-28, 2026-12-29 and
2026-12-30.

| Rank | Model          | Creator | Elo  | Price                                                         | apicity endpoints                                                                                                                                                                                                                                |
| ---- | -------------- | ------- | ---- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1    | Suno v6.1      | Suno    | 1148 | 0.06-0.12 USD/generation                                      | [kie `ai-music-api/generate`](../packages/provider/kie/README.md#jobs)                                                                                                                                                                           |
| 2    | Suno v6        | Suno    | 1147 | 0.06-0.12 USD/generation                                      | [kie `ai-music-api/generate`](../packages/provider/kie/README.md#jobs)                                                                                                                                                                           |
| 3    | Mureka V9.6    | Mureka  | 1141 | 0.15 USD/generation, 0.225 USD/generation                     | [fal `mureka.v9p6.generate.instrumental`](../packages/provider/fal/README.md#mureka), [wavespeed `api.v3.murekaAi.murekaV9p6.generateBgm`](../packages/provider/wavespeed/README.md#murekaai)                                                    |
| 4    | Suno v6-mini   | Suno    | 1108 | 0.06-0.12 USD/generation                                      | [kie `ai-music-api/generate`](../packages/provider/kie/README.md#jobs)                                                                                                                                                                           |
| 5    | Suno v6.1-wild | Suno    | 1092 | 0.06-0.12 USD/generation                                      | [kie `ai-music-api/generate`](../packages/provider/kie/README.md#jobs)                                                                                                                                                                           |
| 6    | Mureka V9.5    | Mureka  | 1080 | dynamic, 0.225 USD/generation                                 | [fal `mureka.api.generate.instrumental`](../packages/provider/fal/README.md#mureka), [wavespeed `api.v3.murekaAi.murekaV9p5.generateBgm`](../packages/provider/wavespeed/README.md#murekaai)                                                     |
| 7    | Mureka V9      | Mureka  | 1077 | dynamic, 0.07 USD/generation                                  | [fal `mureka.api.generate.instrumental`](../packages/provider/fal/README.md#mureka), [wavespeed `api.v3.murekaAi.murekaV9.generateBgm`](../packages/provider/wavespeed/README.md#murekaai)                                                       |
| 8    | Lyria 3 Pro    | Google  | 1074 | 0.08 USD/generation, 0.08 USD/generation, 0.08 USD/generation | [fal `falAi.lyria3.pro`](../packages/provider/fal/README.md#falai), [google `lyria-3-pro-preview`](../packages/provider/google/README.md#projects), [wavespeed `api.v3.google.lyria3Pro.music`](../packages/provider/wavespeed/README.md#google) |
| 9    | Lyria 3.5      | Google  | 1071 | 0.1 USD/generation, 0.1 USD/generation                        | [fal `google.lyria3p5`](../packages/provider/fal/README.md#google), [wavespeed `api.v3.google.lyria3p5.music`](../packages/provider/wavespeed/README.md#google)                                                                                  |
| 10   | Lyria 4        | Google  | 1070 | 0.1 USD/generation, 0.125 USD/generation                      | [fal `google.lyria4`](../packages/provider/fal/README.md#google), [wavespeed `api.v3.google.lyria4.music`](../packages/provider/wavespeed/README.md#google)                                                                                      |

Suno v6.1: Set input.model to "V6_1" and input.instrumental to true.

Suno v6: Set input.model to "V6" and input.instrumental to true.

Mureka V9.6: Dedicated Mureka 9.6 instrumental route; supply prompt or
instrumental_id; flat $0.15 per track (num_outputs 1-3).

Mureka V9.6: Background music without vocals; set duration (120-300 seconds) for
a target length; one track per request at a flat price.

Suno v6-mini: Set input.model to "V6_MINI" and input.instrumental to true.

Suno v6.1-wild: Set input.model to "V6_1_WILD" and input.instrumental to true.

Mureka V9.5: Leave model at its default, "mureka-9.5".

Mureka V9.5: Background music without vocals; one track per request at a flat
price.

Mureka V9: Set model to "mureka-9"; the default is "mureka-9.5".

Mureka V9: Background music without vocals; set number_of_songs (1-3, default
1), billed per track.

Lyria 3 Pro: No instrumental switch: ask for no vocals in the prompt.

Lyria 3 Pro: Requires OAuth2 Bearer auth (oauthToken) and store: false; ask for
no vocals in the prompt (there is no instrumental switch).

Lyria 3 Pro: Optional reference image; ask for no vocals in the prompt (there is
no instrumental switch). One track per run at a flat price.

Lyria 3.5: No instrumental switch: ask for no vocals in the prompt.

Lyria 3.5: Request instrumental music in the prompt (1-5,000 characters; there
is no instrumental switch); optional reference image. One song per run at a flat
price.

Lyria 4: No instrumental switch: write 'Instrumental only, no vocals' in the
prompt (1-5,000 characters); mp3 or wav output. One track per run at a flat
price.

Lyria 4: Write 'Instrumental only, no vocals' in the prompt (1-20,000
characters; there is no instrumental switch); optional reference clip and mp3 or
wav output. One song per run at a flat price.

## Refresh

Run `pnpm run fetch:frontier` to download every leaderboard into
`scripts/frontier/<type>/leaderboard.json` (name types to refresh only those,
`--dry-run` to preview), or paste a new leaderboard by hand. The script gives a
new model an empty list in `scripts/frontier/<type>/endpoints.json` and drops a
model that left the board; fill in the empty lists so every model has an
endpoint list or an explicit empty list. A dedicated leaf sets pricingKey to its
PRICING key (for fal, the upstream endpoint id) or "unpriced". A shared callable
prices by modelId. Keep ranks contiguous from 1 and stop at 10, or list every
model when the board has fewer than 10. Bump the capture date, run `pnpm run
gen:frontier` and `pnpm run doc-gen`, and commit the JSON with the regenerated
registry and this file. A `t2v` or `i2v` refresh also re-derives `r2v`, which
the script does from the models already in the `r2v` endpoint map: list the
models of both top 10 that have a reference-to-video endpoint, better Elo first,
each with that Elo and that board's creator. The generator refuses a derived
list that no longer matches its sources. Each catalog entry names its metric and
the parser that reads its page. Elo boards keep `elo` on every entry; the
speech-to-text boards rank by word error rate, lowest first, and the
speech-to-speech board by a 0-100 index, highest first, and their entries carry
`score` and no `elo`. A new type with no directory yet shows no data. A full
refresh skips it; naming the type, as in `pnpm run fetch:frontier -- <type>`,
starts its snapshot, and its methodology needs a review before the commit. `pnpm
run fetch:frontier` is the only code that downloads a leaderboard, and only when
a person runs it: nothing in the build, tests, or CI may download a leaderboard
or a price. An adapter row sets adapter to the upstream selector and note to the
limitation that selector carries. A row whose call opens a realtime session sets
transport to "websocket" and note to how the session is used.
