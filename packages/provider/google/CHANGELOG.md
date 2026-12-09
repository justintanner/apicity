# @apicity/google

## Unreleased

### Added

- Added Vertex AI Veo long-running video generation routes `v1.projects.locations.publishers.google.models.predictLongRunning` and `v1.projects.locations.publishers.google.models.fetchPredictOperation` with regional host routing (`{location}-aiplatform.googleapis.com` for regional locations, `aiplatform.googleapis.com` for `global`), supporting `x-goog-api-key` on regional hosts and OAuth2 Bearer auth (`oauthToken`) on regional and global hosts, along with `GOOGLE_VEO_MODELS`, `GoogleVeoModelSchema`, `GooglePredictLongRunningRequestSchema`, `GoogleFetchPredictOperationRequestSchema`, and `GoogleLongRunningOperation` types (jt-h1k8.2).
- `GoogleImageConfigSchema` adds Nano Banana 3's `background` (`GoogleImageBackgroundSchema`: `"AUTO"`, `"TRANSPARENT"`, `"OPAQUE"`) and `task` (`GoogleImageTaskSchema`: `"UPSCALE"`, `"SVG_LAYERING"`), and `GooglePartSchema` adds `imageMetadata.referenceType` (`GoogleImageReferenceTypeSchema`: `"BASE_IMAGE"`, `"MASK"`) for binary-mask editing, spelled as Vertex's REST samples show them. `v1.projects.locations.global.publishers.google.models.generateContent` refuses the three fields for every model but `gemini-nano-banana-3`, and refuses before fetch the requests Google documents as HTTP 400: `TRANSPARENT` with JPEG output; `UPSCALE` with no input image, `imageSize` `"1K"`, `aspectRatio`, `systemInstruction`, `tools`, non-image media or a text prompt in the upsampling turn; and mask edits with a `task`, `systemInstruction`, `imageSize` `"4K"`/`"8K"`, more than one `BASE_IMAGE` or `MASK` per turn, a `BASE_IMAGE` without a `MASK`, a `MASK` beside several untagged images, or a tag on a part that carries no image (ac-8m24kv).
- `v1.projects.locations.global.publishers.google.models.generateContent` supports Gemini Nano Banana 3 (`gemini-nano-banana-3`): `GoogleImageSizeSchema` accepts `"8K"` (refused before fetch for every other model), and the pre-fetch 14-input-image limit covers Nano Banana 3 as well as Nano Banana 2.1 (ac-lxt0db).
- Added project-scoped Vertex AI global Interactions API routes `v1.projects.locations.global.interactions` (`POST https://aiplatform.googleapis.com/v1/projects/{project}/locations/global/interactions`) and `get.v1.projects.locations.global.interactions` (`GET https://aiplatform.googleapis.com/v1/projects/{project}/locations/global/interactions/{id}`) using OAuth2 Bearer auth (`oauthToken`), typed `GoogleInteractionCreateRequestSchema` / `GoogleInteractionVideoResponseFormatSchema` / `GOOGLE_INTERACTION_MODELS` supporting `gemini-omni-1.2-flash` (3–15 s) and `gemini-omni-1.1-flash-preview` (3–10 s) across `360p`/`720p`/`1080p`/`4k` and `16:9`/`9:16` with inline or GCS URI delivery and pre-fetch input limit checks (max 10 images, max 3 videos, no `system_instruction`/`tools`), and string `error.code` parsing on `GoogleError` (ac-phvsmq).
- Added project-scoped Vertex AI global generateContent route `v1.projects.locations.global.publishers.google.models.generateContent` (`POST https://aiplatform.googleapis.com/v1/projects/{project}/locations/global/publishers/google/models/{model}:generateContent`) supporting `gemini-nano-banana-2.1`, along with typed `GoogleImageConfigSchema` (14 aspect ratios, `1K`/`2K`/`4K` sizes, `personGeneration`, `prominentPeople`, `imageOutputOptions`), `GoogleModalitySchema` (`responseModalities`), `GoogleThinkingConfigSchema` (`thinkingLevel`, `thinkingBudget`, `includeThoughts`), and pre-fetch 14-image input limit enforcement for `gemini-nano-banana-2.1` (ac-hvvd6d).

### Fixed

- Published `.d.ts` files give every relative import an explicit `.js`
  extension, including the 1 inline `import("./x")` types, so a
  `moduleResolution: node16` or `nodenext` consumer with `skipLibCheck: false`
  no longer gets TS2835 from them (ac-0su9ax).

## 0.2.5

- Initial Google Gemini express-mode provider with generateContent support.
