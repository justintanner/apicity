# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- `v2.bytedance.contents.generations.tasks` accepts Seedance 2.6 Flash (`dreamina-seedance-2-6-flash-261215`) for text-to-video, image-to-video (with an optional last frame) and reference-to-video, at `720p` or `1080p` and 4-30 s. The resolutions come from the API's own 400 answers, as its docs page did not list the model on 2026-12-23. The `/v1` schema now refuses the three Seedance ids that Nunchux serves on `/v2` only (2.6, 2.6 Flash and 2.5 Flash) and names the `/v2` route; Nunchux's `/v1` does not know 2.6 or 2.6 Flash. The recorded 4 s, 720p call on a 3:4 first frame billed 87,850 video tokens, $0.412895 (ac-l0b3cp).

- `v2.bytedance.contents.generations.tasks` accepts Seedance 2.6 (`dreamina-seedance-2-6-261215`) for text-to-video, image-to-video (with an optional last frame) and reference-to-video, at `720p`, `1080p` or `4k` and 4-30 s. Seedance 2.5 Flash stays at `480p` and `720p`. Nunchux serves 2.6 on `/v2` only, and its docs page did not list the model on 2026-12-23: the resolutions come from the API's own 400 answers. The recorded 4 s, 720p call on a 3:4 first frame billed 87,850 video tokens, $1.027845 (ac-bxhiin).

- Generate with Nano Banana 3 (`gemini-nano-banana-3`) on `v2.google.v1beta.interactions`. Nunchux serves this model on `/v2` only, so the `/v1` schema refuses it with the route's own message. The request fields are Nano Banana 2.1's; use `image_size` `1K`, `2K` or `4K`, since `512` is refused and an omitted size bills at 4K. The recorded 1K, 1:1 request returned one JPEG for 0.0336 credits (ac-od75ts).

- Generate an image from a text prompt with `dola-seedream-5-5-261028` by omitting `image` on `v2.bytedance.images.generations`. The recorded 1K request returned one PNG for $0.020 (ac-zi9jrv).

- Use `gpt-image-2` on `v2.openai.images.edits` with `low`, `medium` or `auto` quality. The default `auto` renders at `medium`. Omit `complexity` for this model (ac-7hm5sj).

- Edit up to ten images with `dola-seedream-5-5-261028` on `v2.bytedance.images.generations`. A single request returns the finished image URL and usage. (ac-mmg6b6).

- Record prompt-only Kling Image 4.0 generation. Omitting `settings` produced one 2K image for $0.063 (ac-8ccu60).

- Submit Kling Image 4.0 requests with `v2.klingai.imageGeneration.klingImage4p0`. Supply a prompt and up to ten image or element references. Read the resulting images with `v2.klingai.imageTasks` (ac-gi8h8f).

- Poll a Nunchux Kling Image 4.0 task with `v2.klingai.imageTasks(taskId)` to read its status and completed image URLs. Polling is free (ac-gi8h8f).

- Generate images with `gpt-image-2` on `v2.openai.images.generations`. Set `quality` to `low`, `medium` or `auto` (`auto` renders at `medium`). `high` is rejected, and `complexity` is valid on GPT Image 2.6 only. A recorded low `1024x1024` image billed 0.005930 USD (ac-t3zpd9).

- `v2.openai.images.edits` lists `gpt-image-2.5-flare`. Use `low`, `medium`, `high` or `auto` quality and omit `complexity` for this model (ac-8hbzxp).

- Generate images with `gpt-image-2.5-flare` on `v2.openai.images.generations`. Set `quality` to `low`, `medium`, `high` or `auto` and omit `complexity` for this model (ac-pofog4).

- `v2.openai.images.edits` lists `gpt-image-2.5-sunburst`. Omit `complexity` on 2.5 Sunburst. The edit schema reserves that field for GPT Image 2.6 (ac-h4ovh0).

- `v2.openai.images.generations` accepts `gpt-image-2.5-sunburst`. `complexity` is valid on GPT Image 2.6 only; GPT Image 2.5 and GPT Image 2 reject it. A recorded low `1024x1024` image billed 0.005930 USD (ac-61qwpl).

- Add Kling 4.0 text-to-video with a top-level prompt, six aspect ratios and optional callback delivery. (ac-4gmvud).

- Add Kling 4.0 Omni Video with named images, reference clips, base video, elements and voices. (ac-vd8hvp).

- Add Kling 4.0 image-to-video with up to 10 ordered frames, a motion prompt and optional callback delivery. (ac-luzz7c).

- Support MiniMax H3 Fast reference-to-video on `v1.videos.generations` with up to nine images, three clips and three audio tracks. (ac-nj9ztv).

- Verify MiniMax H3 Fast prompt-only generation with `v1.videos.generations` at the 480-pixel Radical Value tier. (ac-lewdes).

- Add `v1.videos.generations` for synchronous MiniMax H3 Fast clips, with optional first and last frames, at 480 or 768 pixels. (ac-6fwqso).

- Verify prompt-only text-to-video with Seedance 2.5 Flash on `v2.bytedance.contents.generations.tasks`. (ac-v2l9uo).

- Verify Seedance 2.5 Flash reference-to-video with a single `reference_image` on `v2.bytedance.contents.generations.tasks`. (ac-x2kti7).

- Add `v2.bytedance.contents.generations.tasks` to animate a first frame with Seedance 2.5 Flash at 480p or 720p for 4–30 seconds. (ac-ken4jb).

- `v2.openai.images.edits` edits images with GPT Image 2.6 Sunburst or Flare (`POST /v2/openai/images/edits`). The request takes 1–16 `images`, each an https URL or a `data:image` URI, and an optional `mask` or `markup` (not both). Quality is `low`, `medium`, `high` or `auto` (`auto` renders at `high`). OpenAI's `xhigh` and `max` are not offered, so the Artificial Analysis (max) ranking cannot be reproduced. A recorded Flare edit of `cat1.jpg` at `low` and `1024x1024` billed 0.030974 USD (ac-die87i).

- `v2.openai.images.generations` generates one image with GPT Image 2.6 Sunburst or Flare (`POST /v2/openai/images/generations`). Quality is `low`, `medium`, `high` or `auto` (`auto` renders at `high`). OpenAI's `xhigh` and `max` are not offered, so the Artificial Analysis (max) ranking cannot be reproduced. A recorded Flare image at `low` and `1024x1024` billed 0.02477 USD (ac-qggnrr).

### Fixed

- Requests whose raw address path contains a `.` or `..` segment (including percent-encoded `%2e` / `%2E` forms) are now refused before `fetch` resolves them, so an id of `.` or `..` cannot move a call onto another resource (ac-pa5rn5).

- An error no longer quotes a credential that has a line break or NUL character inside, such as an API key read from a file with two lines. Node's `fetch` quotes such a header value, and this package copied its text. The request is now refused before `fetch` sees it, with an error that names the header only (ac-xe33p6).

- Validate the documented Wan 3.0 and Wan 3.0 Prime media limits on the Alibaba video synthesis endpoint: up to 10 reference images and 5 reference audio items, no `driving_audio` or `video` item (Wan 2.7 only), and no reference video with `duration` 30, which Nunchux answers with 400 (ac-uckbq4).

- Validate the Wan 2.7 generation tiers (720P and 1080P), duration (2–15 whole seconds) and five-reference-image limit on the Alibaba video synthesis endpoint (ac-mhe4t0).

- `v1.bytedance.contents.generations.tasks` lists `dreamina-seedance-2-0-fast-260128` and `dreamina-seedance-2-0-mini-260615` and accepts `resolution: "1080p"` for `dreamina-seedance-2-0-260128`. Free probes on 2026-11-30 showed that Nunchux forwards 1080p for that model and answers `400 unpriced_request` for it on 2.5, 2.0 Fast and 2.0 Mini, so the schema refuses those three at 1080p. An id that arrives through the alias keeps its own resolutions (ac-x7o161).

- The `v1.alibaba.services.aigc.videoGeneration.videoSynthesis` schema descriptions now give HappyHorse's `watermark` default (true, unlike Wan's false) and its media limits: one `first_frame`, or 1 to 9 `reference_image`s, and no clip or audio (ac-kyvbsd).

- The Wan media field documents reference video inputs and billing limits for Wan 3.0 and Wan 3.0 Prime (ac-757evu).
