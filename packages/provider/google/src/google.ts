import { GoogleError } from "./types";
import type { z } from "zod";
import type {
  GoogleBidiGenerateContentConnection,
  GoogleBidiGenerateContentSessionOptions,
  GoogleCountTokensRequest,
  GoogleCountTokensResponse,
  GoogleFetchPredictOperationRequest,
  GoogleGenerateContentRequest,
  GoogleGenerateContentResponse,
  GoogleInteractionCreateRequest,
  GoogleInteractionResponse,
  GoogleLongRunningOperation,
  GoogleOptions,
  GooglePredictLongRunningRequest,
  GoogleProvider,
  GoogleRetrieveUserQuotaRequest,
  GoogleRetrieveUserQuotaResponse,
  GoogleRetrieveUserQuotaSummaryRequest,
  GoogleRetrieveUserQuotaSummaryResponse,
} from "./types";
import {
  GoogleBidiGenerateContentSetupMessageSchema,
  GoogleCountTokensRequestSchema,
  GoogleFetchPredictOperationRequestSchema,
  GoogleInteractionCreateRequestSchema,
  GooglePredictLongRunningRequestSchema,
  GoogleRetrieveUserQuotaRequestSchema,
  GoogleRetrieveUserQuotaSummaryRequestSchema,
  GoogleGenerateContentRequestSchema,
} from "./zod";
import { attachExamples } from "./example";
import { VERTEX_LOCATION_RE, vertexLocationHost } from "./location";
import { createTransport } from "./transport";

interface GoogleErrorBody {
  error?:
    | {
        code?: number | string;
        message?: string;
        status?: string;
      }
    | string;
  message?: string;
}

function isGoogleErrorBody(value: unknown): value is GoogleErrorBody {
  return (
    typeof value === "object" &&
    value !== null &&
    ("error" in value || "message" in value)
  );
}

function formatErrorMessage(status: number, body: unknown): string {
  if (isGoogleErrorBody(body)) {
    if (typeof body.error === "string") {
      return `Google API error ${status}: ${body.error}`;
    }
    if (body.error?.message) {
      return `Google API error ${status}: ${body.error.message}`;
    }
    if (body.message) {
      return `Google API error ${status}: ${body.message}`;
    }
  }
  return `Google API error: ${status}`;
}

// Lyria calls without this header came back "completed" with no steps and no
// audio; a later call with it returned the song. Probably Vertex otherwise
// answers Lyria in the retired `outputs` schema, which v1 does not return.
const LYRIA_INTERACTION_HEADERS = { "Api-Revision": "2026-05-20" };

// Google surfaces a machine-readable status string (e.g. RESOURCE_EXHAUSTED)
// under `error.status` on generateContent, or a string `error.code` (e.g.
// "not_found", "invalid_request") on the Vertex Interactions API; carry it
// through as the error code when present.
function parseGoogleErrorBody(
  status: number,
  body: unknown
): { message: string; code?: string } {
  const code =
    isGoogleErrorBody(body) &&
    typeof body.error === "object" &&
    body.error !== null
      ? (body.error.status ??
        (typeof body.error.code === "string" ? body.error.code : undefined))
      : undefined;
  return { message: formatErrorMessage(status, body), code };
}

function parseWithSchema<TReq>(schema: z.ZodType<TReq>, req: TReq): TReq {
  const result = schema.safeParse(req);
  if (result.success) return result.data;
  const message = result.error.issues
    .map((issue) => {
      const path = issue.path.length ? `${issue.path.join(".")}: ` : "";
      return `${path}${issue.message}`;
    })
    .join("; ");
  throw new GoogleError(`Invalid Google request: ${message}`, 400, {
    issues: result.error.issues,
  });
}

const GOOGLE_NANO_BANANA_2_1_MODEL_ID = "gemini-nano-banana-2.1";

/**
 * The resource name a Live API setup message names its model by:
 * `projects/{project}/locations/{location}/publishers/google/models/{model}`
 * for an OAuth session, `publishers/google/models/{model}` for an
 * express-mode API key. The location must be the one the session dials.
 */
export function googleLiveModelName(
  model: string,
  scope?: { project: string; location: string }
): string {
  if (!model.trim() || model.includes("/")) {
    throw new GoogleError(
      "Google Live model ID must be a non-empty id such as 'gemini-transcribe-live-1'",
      400
    );
  }
  if (scope === undefined) return `publishers/google/models/${model}`;
  if (!scope.project.trim() || scope.project.includes("/")) {
    throw new GoogleError("Google Vertex project ID must not be empty", 400);
  }
  if (!VERTEX_LOCATION_RE.test(scope.location)) {
    throw new GoogleError(
      "Google Vertex location must be a non-empty region, multi-region or 'global' (e.g. 'us', 'us-central1')",
      400
    );
  }
  return `projects/${scope.project}/locations/${scope.location}/publishers/google/models/${model}`;
}

function assertValidProjectLocationModel(
  project: string,
  location: string,
  model: string
): void {
  if (!project.trim()) {
    throw new GoogleError("Google Vertex project ID must not be empty", 400);
  }
  if (!location.trim() || !VERTEX_LOCATION_RE.test(location)) {
    throw new GoogleError(
      "Google Vertex location must be a non-empty region, multi-region or 'global' (e.g. 'us', 'us-central1')",
      400
    );
  }
  if (!model.trim()) {
    throw new GoogleError("Google Vertex model ID must not be empty", 400);
  }
}
const GOOGLE_NANO_BANANA_3_MODEL_ID = "gemini-nano-banana-3";
// Nano Banana 2.1 and 3 both accept at most 14 input images per prompt.
const GOOGLE_NANO_BANANA_MAX_IMAGES = 14;
const GOOGLE_NANO_BANANA_IMAGE_LIMIT_MODELS: ReadonlySet<string> = new Set([
  GOOGLE_NANO_BANANA_2_1_MODEL_ID,
  GOOGLE_NANO_BANANA_3_MODEL_ID,
]);
// 8K output is documented only for Nano Banana 3.
const GOOGLE_8K_IMAGE_SIZE_MODELS: ReadonlySet<string> = new Set([
  GOOGLE_NANO_BANANA_3_MODEL_ID,
]);

function isImagePart(part: {
  inlineData?: { mimeType: string };
  fileData?: { mimeType?: string };
}): boolean {
  if (part.inlineData?.mimeType.toLowerCase().startsWith("image/")) {
    return true;
  }
  return Boolean(part.fileData?.mimeType?.toLowerCase().startsWith("image/"));
}

type GoogleRequestPart =
  GoogleGenerateContentRequest["contents"][number]["parts"][number];

function partMimeType(part: GoogleRequestPart): string | undefined {
  return (part.inlineData?.mimeType ?? part.fileData?.mimeType)?.toLowerCase();
}

// A media part whose MIME type is unset (fileData may omit it) can still be
// an image, so the guards below do not refuse it.
function isPossibleImagePart(part: GoogleRequestPart): boolean {
  if (!part.inlineData && !part.fileData) return false;
  const mimeType = partMimeType(part);
  return mimeType === undefined || mimeType.startsWith("image/");
}

function invalidImageRequest(message: string): GoogleError {
  return new GoogleError(message, 400);
}

// Transparent backgrounds, direct upsampling, layered SVG and binary-mask
// editing are documented for gemini-nano-banana-3 only, and each Vertex
// page lists the requests it answers with HTTP 400 INVALID_ARGUMENT:
// https://docs.cloud.google.com/gemini/platform/models/capabilities/transparent-images
// https://docs.cloud.google.com/gemini/platform/models/capabilities/upscale-images
// https://docs.cloud.google.com/gemini/platform/models/capabilities/svg-layering
// https://docs.cloud.google.com/gemini/platform/models/capabilities/mask-edit-images
function assertNanoBanana3ImageFeatures(
  model: string,
  req: GoogleGenerateContentRequest
): void {
  const imageConfig = req.generationConfig?.imageConfig;
  const task = imageConfig?.task;
  const background = imageConfig?.background;
  const taggedParts = req.contents.flatMap((content) =>
    content.parts.filter(
      (part) => part.imageMetadata?.referenceType !== undefined
    )
  );

  if (model !== GOOGLE_NANO_BANANA_3_MODEL_ID) {
    const field =
      task !== undefined
        ? "imageConfig.task"
        : background !== undefined
          ? "imageConfig.background"
          : taggedParts.length > 0
            ? "imageMetadata.referenceType"
            : undefined;
    if (field) {
      throw invalidImageRequest(
        `${field} is only supported by ${GOOGLE_NANO_BANANA_3_MODEL_ID} (received model ${model})`
      );
    }
    return;
  }

  if (
    background === "TRANSPARENT" &&
    imageConfig?.imageOutputOptions?.mimeType?.toLowerCase() === "image/jpeg"
  ) {
    throw invalidImageRequest(
      'imageConfig.background "TRANSPARENT" needs PNG output; imageOutputOptions.mimeType "image/jpeg" is refused (use "image/png" or leave it unset)'
    );
  }

  for (const part of taggedParts) {
    if (!isPossibleImagePart(part)) {
      throw invalidImageRequest(
        "imageMetadata.referenceType is only valid on a part that carries an image (inlineData or fileData)"
      );
    }
  }

  if (taggedParts.length > 0) {
    if (task !== undefined) {
      throw invalidImageRequest(
        `imageMetadata.referenceType (binary-mask editing) cannot be combined with imageConfig.task "${task}"`
      );
    }
    if (req.systemInstruction) {
      throw invalidImageRequest(
        "imageMetadata.referenceType (binary-mask editing) cannot be combined with systemInstruction"
      );
    }
    const size = imageConfig?.imageSize;
    if (size === "4K" || size === "8K") {
      throw invalidImageRequest(
        `imageMetadata.referenceType (binary-mask editing) does not support imageConfig.imageSize "${size}"; outputs match the BASE_IMAGE dimensions (up to 2K)`
      );
    }
    req.contents.forEach((content, turn) => {
      let baseImages = 0;
      let masks = 0;
      let untaggedImages = 0;
      for (const part of content.parts) {
        const referenceType = part.imageMetadata?.referenceType;
        if (referenceType === "BASE_IMAGE") baseImages++;
        else if (referenceType === "MASK") masks++;
        else if (isImagePart(part)) untaggedImages++;
      }
      if (baseImages > 1 || masks > 1) {
        throw invalidImageRequest(
          `contents[${turn}] accepts at most one BASE_IMAGE and one MASK part per turn (received ${baseImages} BASE_IMAGE, ${masks} MASK)`
        );
      }
      if (baseImages === 1 && masks === 0) {
        throw invalidImageRequest(
          `contents[${turn}] tags a BASE_IMAGE without a MASK part`
        );
      }
      if (masks === 1 && baseImages === 0 && untaggedImages > 1) {
        throw invalidImageRequest(
          `contents[${turn}] sends a MASK with ${untaggedImages} untagged images; tag the image to edit as BASE_IMAGE`
        );
      }
    });
  }

  if (task === "UPSCALE") {
    const inputImages = req.contents.reduce(
      (count, content) =>
        count + content.parts.filter(isPossibleImagePart).length,
      0
    );
    if (inputImages === 0) {
      throw invalidImageRequest(
        `imageConfig.task "UPSCALE" needs 1 to ${GOOGLE_NANO_BANANA_MAX_IMAGES} input images (received 0)`
      );
    }
    if (imageConfig?.imageSize === "1K") {
      throw invalidImageRequest(
        'imageConfig.task "UPSCALE" does not support imageConfig.imageSize "1K" (use "2K", the default, "4K" or "8K")'
      );
    }
    if (imageConfig?.aspectRatio !== undefined) {
      throw invalidImageRequest(
        'imageConfig.task "UPSCALE" keeps the input aspect ratio and refuses imageConfig.aspectRatio'
      );
    }
    if (req.systemInstruction) {
      throw invalidImageRequest(
        'imageConfig.task "UPSCALE" refuses systemInstruction'
      );
    }
    if (req.tools && req.tools.length > 0) {
      throw invalidImageRequest('imageConfig.task "UPSCALE" refuses tools');
    }
    for (const content of req.contents) {
      for (const part of content.parts) {
        const mimeType = partMimeType(part);
        if (mimeType !== undefined && !mimeType.startsWith("image/")) {
          throw invalidImageRequest(
            `imageConfig.task "UPSCALE" accepts image inputs only (received ${mimeType})`
          );
        }
      }
    }
    const upsamplingTurn = req.contents[req.contents.length - 1];
    if (
      upsamplingTurn?.parts.some(
        (part) => typeof part.text === "string" && part.text.trim() !== ""
      )
    ) {
      throw invalidImageRequest(
        'imageConfig.task "UPSCALE" refuses text prompts; send only the images in the upsampling turn'
      );
    }
  }
}

function assertValidGenerateContentModelRequest(
  model: string,
  req: GoogleGenerateContentRequest
): void {
  if (GOOGLE_NANO_BANANA_IMAGE_LIMIT_MODELS.has(model)) {
    let imageCount = 0;
    for (const content of req.contents) {
      for (const part of content.parts) {
        if (isImagePart(part)) imageCount++;
      }
    }
    if (imageCount > GOOGLE_NANO_BANANA_MAX_IMAGES) {
      throw new GoogleError(
        `${model} accepts at most ${GOOGLE_NANO_BANANA_MAX_IMAGES} input images per prompt (received ${imageCount})`,
        400
      );
    }
  }
  if (
    req.generationConfig?.imageConfig?.imageSize === "8K" &&
    !GOOGLE_8K_IMAGE_SIZE_MODELS.has(model)
  ) {
    throw new GoogleError(
      `imageConfig.imageSize "8K" is only supported by ${GOOGLE_NANO_BANANA_3_MODEL_ID} (received model ${model})`,
      400
    );
  }
  assertNanoBanana3ImageFeatures(model, req);
}

function assertValidProjectGenerateContentRequest(
  project: string,
  model: string,
  req: GoogleGenerateContentRequest
): void {
  if (!project.trim()) {
    throw new GoogleError("Google Vertex project ID must not be empty", 400);
  }
  if (!model.trim()) {
    throw new GoogleError("Google Vertex model ID must not be empty", 400);
  }
  assertValidGenerateContentModelRequest(model, req);
}

export function createGoogle(opts: GoogleOptions): GoogleProvider {
  const baseURL = opts.baseURL ?? "https://aiplatform.googleapis.com/v1";
  const normalizedBaseURL = baseURL.replace(/\/+$/, "");
  const hasCustomBaseURL = opts.baseURL !== undefined;
  // Antigravity / Cloud Code usage surface (un-versioned, OAuth-authed).
  const cloudCodeBaseURL = (
    opts.cloudCodeBaseURL ?? "https://cloudcode-pa.googleapis.com"
  ).replace(/\/+$/, "");
  const hasOAuthToken =
    typeof opts.oauthToken === "string" && opts.oauthToken.length > 0;
  const oauthToken = opts.oauthToken ?? opts.apiKey;
  const timeout = opts.timeout ?? 30000;

  // Express-mode surface: x-goog-api-key auth against the aiplatform host.
  const transport = createTransport({
    baseUrl: normalizedBaseURL,
    timeoutMs: timeout,
    fetchImpl: opts.fetch,
    defaultHeaders: () => ({ "x-goog-api-key": opts.apiKey }),
    parseErrorBody: parseGoogleErrorBody,
    errorClass: GoogleError,
  });

  // OAuth2 bearer surface on the aiplatform host (required by the Vertex AI
  // Interactions API, which rejects API keys with 401 UNAUTHENTICATED).
  const oauthTransport = createTransport({
    baseUrl: normalizedBaseURL,
    timeoutMs: timeout,
    fetchImpl: opts.fetch,
    defaultHeaders: () => ({ Authorization: `Bearer ${oauthToken}` }),
    parseErrorBody: parseGoogleErrorBody,
    errorClass: GoogleError,
  });

  // Regional and multi-region publisher-model routes (generateContent, Veo
  // predictLongRunning, and fetchPredictOperation) accept x-goog-api-key on
  // regional (`{location}-aiplatform.googleapis.com`) and multi-region rep
  // (`aiplatform.{us,eu}.rep.googleapis.com`) hosts and OAuth2 Bearer tokens on
  // regional, multi-region, and global hosts. Prefer OAuth when an explicit
  // oauthToken was provided; otherwise use the API key header.
  const regionalTransport = hasOAuthToken ? oauthTransport : transport;

  function resolveLocationBaseURL(location: string): string {
    if (hasCustomBaseURL || location === "global") {
      return normalizedBaseURL;
    }
    return `https://${vertexLocationHost(location)}/v1`;
  }

  // Cloud Code backend (cloudcode-pa.googleapis.com). Unlike the rest of the
  // factory this authenticates with an OAuth bearer token (the Antigravity
  // login), not the x-goog-api-key header.
  const cloudCodeTransport = createTransport({
    baseUrl: cloudCodeBaseURL,
    timeoutMs: timeout,
    fetchImpl: opts.fetch,
    defaultHeaders: () => ({ Authorization: `Bearer ${oauthToken}` }),
    parseErrorBody: parseGoogleErrorBody,
    errorClass: GoogleError,
  });

  async function makeCloudCodeRequest<T>(
    path: string,
    body: unknown,
    signal?: AbortSignal
  ): Promise<T> {
    return cloudCodeTransport.postJson<T>(path, body, { signal });
  }

  async function makeRequest<T>(
    path: string,
    body: unknown,
    signal?: AbortSignal
  ): Promise<T> {
    return transport.postJson<T>(path, body, { signal });
  }

  const postV1 = {
    publishers: {
      google: {
        models: {
          // sig-ok: aiplatform service host omitted from provider namespace
          // POST https://aiplatform.googleapis.com/v1/publishers/google/models/{model}:countTokens
          // Docs: https://docs.cloud.google.com/gemini-enterprise-agent-platform/reference/express-mode/rest/v1/publishers.models/countTokens
          countTokens: Object.assign(
            async (
              model: string,
              req: GoogleCountTokensRequest,
              signal?: AbortSignal
            ): Promise<GoogleCountTokensResponse> => {
              return makeRequest<GoogleCountTokensResponse>(
                `/publishers/google/models/${encodeURIComponent(model)}:countTokens`,
                req,
                signal
              );
            },
            {
              schema: GoogleCountTokensRequestSchema,
            }
          ),
          // sig-ok: aiplatform service host omitted from provider namespace
          // POST https://aiplatform.googleapis.com/v1/publishers/google/models/{model}:generateContent
          // Docs: https://docs.cloud.google.com/vertex-ai/generative-ai/docs/reference/express-mode/rest/v1/publishers.models/generateContent
          generateContent: Object.assign(
            async (
              model: string,
              req: GoogleGenerateContentRequest,
              signal?: AbortSignal
            ): Promise<GoogleGenerateContentResponse> => {
              return makeRequest<GoogleGenerateContentResponse>(
                `/publishers/google/models/${encodeURIComponent(model)}:generateContent`,
                req,
                signal
              );
            },
            {
              schema: GoogleGenerateContentRequestSchema,
            }
          ),
        },
      },
    },
    projects: {
      locations: {
        global: {
          publishers: {
            google: {
              models: {
                // sig-ok: aiplatform service host omitted from provider namespace
                // POST https://aiplatform.googleapis.com/v1/projects/{project}/locations/global/publishers/google/models/{model}:generateContent
                // Docs: https://docs.cloud.google.com/vertex-ai/generative-ai/docs/reference/rest/v1/projects.locations.publishers.models/generateContent
                generateContent: Object.assign(
                  async (
                    project: string,
                    model: string,
                    req: GoogleGenerateContentRequest,
                    signal?: AbortSignal
                  ): Promise<GoogleGenerateContentResponse> => {
                    const parsed = parseWithSchema(
                      GoogleGenerateContentRequestSchema,
                      req
                    );
                    assertValidProjectGenerateContentRequest(
                      project,
                      model,
                      parsed
                    );
                    return makeRequest<GoogleGenerateContentResponse>(
                      `/projects/${encodeURIComponent(project)}/locations/global/publishers/google/models/${encodeURIComponent(model)}:generateContent`,
                      parsed,
                      signal
                    );
                  },
                  {
                    schema: GoogleGenerateContentRequestSchema,
                  }
                ),
              },
            },
          },
          // sig-ok: aiplatform service host omitted from provider namespace
          // POST https://aiplatform.googleapis.com/v1/projects/{project}/locations/global/interactions
          // Docs: https://docs.cloud.google.com/gemini-enterprise-agent-platform/reference/models/interactions-api
          interactions: Object.assign(
            async (
              project: string,
              req: GoogleInteractionCreateRequest,
              signal?: AbortSignal
            ): Promise<GoogleInteractionResponse> => {
              if (!project.trim()) {
                throw new GoogleError(
                  "Google Vertex project ID must not be empty",
                  400
                );
              }
              const parsed = parseWithSchema(
                GoogleInteractionCreateRequestSchema,
                req
              );
              return oauthTransport.postJson<GoogleInteractionResponse>(
                `/projects/${encodeURIComponent(project)}/locations/global/interactions`,
                parsed,
                {
                  signal,
                  headers: parsed.model?.startsWith("lyria-")
                    ? LYRIA_INTERACTION_HEADERS
                    : undefined,
                }
              );
            },
            {
              schema: GoogleInteractionCreateRequestSchema,
            }
          ),
        },
        publishers: {
          google: {
            models: {
              // sig-ok: aiplatform service host omitted from provider namespace
              // POST https://{region}-aiplatform.googleapis.com/v1/projects/{project}/locations/{location}/publishers/google/models/{model}:generateContent
              // Docs: https://docs.cloud.google.com/vertex-ai/generative-ai/docs/reference/rest/v1/projects.locations.publishers.models/generateContent
              generateContent: Object.assign(
                async (
                  project: string,
                  location: string,
                  model: string,
                  req: GoogleGenerateContentRequest,
                  signal?: AbortSignal
                ): Promise<GoogleGenerateContentResponse> => {
                  assertValidProjectLocationModel(project, location, model);
                  const parsed = parseWithSchema(
                    GoogleGenerateContentRequestSchema,
                    req
                  );
                  assertValidGenerateContentModelRequest(model, parsed);
                  return regionalTransport.postJson<GoogleGenerateContentResponse>(
                    `/projects/${encodeURIComponent(project)}/locations/${encodeURIComponent(location)}/publishers/google/models/${encodeURIComponent(model)}:generateContent`,
                    parsed,
                    { signal, baseUrl: resolveLocationBaseURL(location) }
                  );
                },
                {
                  schema: GoogleGenerateContentRequestSchema,
                }
              ),
              // sig-ok: aiplatform service host omitted from provider namespace
              // POST https://{region}-aiplatform.googleapis.com/v1/projects/{project}/locations/{location}/publishers/google/models/{model}:predictLongRunning
              // Docs: https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/video/generate-videos-from-text
              predictLongRunning: Object.assign(
                async (
                  project: string,
                  location: string,
                  model: string,
                  req: GooglePredictLongRunningRequest,
                  signal?: AbortSignal
                ): Promise<GoogleLongRunningOperation> => {
                  assertValidProjectLocationModel(project, location, model);
                  const parsed = parseWithSchema(
                    GooglePredictLongRunningRequestSchema,
                    req
                  );
                  return regionalTransport.postJson<GoogleLongRunningOperation>(
                    `/projects/${encodeURIComponent(project)}/locations/${encodeURIComponent(location)}/publishers/google/models/${encodeURIComponent(model)}:predictLongRunning`,
                    parsed,
                    { signal, baseUrl: resolveLocationBaseURL(location) }
                  );
                },
                {
                  schema: GooglePredictLongRunningRequestSchema,
                }
              ),
              // sig-ok: aiplatform service host omitted from provider namespace
              // POST https://{region}-aiplatform.googleapis.com/v1/projects/{project}/locations/{location}/publishers/google/models/{model}:fetchPredictOperation
              // Docs: https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/video/generate-videos-from-text
              fetchPredictOperation: Object.assign(
                async (
                  project: string,
                  location: string,
                  model: string,
                  req: GoogleFetchPredictOperationRequest,
                  signal?: AbortSignal
                ): Promise<GoogleLongRunningOperation> => {
                  assertValidProjectLocationModel(project, location, model);
                  const parsed = parseWithSchema(
                    GoogleFetchPredictOperationRequestSchema,
                    req
                  );
                  return regionalTransport.postJson<GoogleLongRunningOperation>(
                    `/projects/${encodeURIComponent(project)}/locations/${encodeURIComponent(location)}/publishers/google/models/${encodeURIComponent(model)}:fetchPredictOperation`,
                    parsed,
                    { signal, baseUrl: resolveLocationBaseURL(location) }
                  );
                },
                {
                  schema: GoogleFetchPredictOperationRequestSchema,
                }
              ),
            },
          },
        },
      },
    },
  };

  const getV1 = {
    projects: {
      locations: {
        global: {
          // sig-ok: aiplatform service host omitted from provider namespace
          // GET https://aiplatform.googleapis.com/v1/projects/{project}/locations/global/interactions/{id}
          // Docs: https://docs.cloud.google.com/gemini-enterprise-agent-platform/reference/models/interactions-api
          interactions: async (
            project: string,
            id: string,
            signal?: AbortSignal
          ): Promise<GoogleInteractionResponse> => {
            if (!project.trim()) {
              throw new GoogleError(
                "Google Vertex project ID must not be empty",
                400
              );
            }
            if (!id.trim()) {
              throw new GoogleError(
                "Google Vertex interaction ID must not be empty",
                400
              );
            }
            return oauthTransport.getJson<GoogleInteractionResponse>(
              `/projects/${encodeURIComponent(project)}/locations/global/interactions/${encodeURIComponent(id)}`,
              { signal }
            );
          },
        },
      },
    },
  };

  const v1internal = {
    // sig-ok: cloudcode-pa service host omitted from provider namespace
    // POST https://cloudcode-pa.googleapis.com/v1internal:retrieveUserQuota
    // Docs: https://cloud.google.com/gemini/docs/quotas
    retrieveUserQuota: Object.assign(
      async (
        _req: GoogleRetrieveUserQuotaRequest = {},
        signal?: AbortSignal
      ): Promise<GoogleRetrieveUserQuotaResponse> => {
        // The endpoint requires a strictly empty JSON body — sending any keys
        // 400s — so the validated request is ignored and `{}` is always sent.
        parseWithSchema(GoogleRetrieveUserQuotaRequestSchema, _req ?? {});
        return makeCloudCodeRequest<GoogleRetrieveUserQuotaResponse>(
          "/v1internal:retrieveUserQuota",
          {},
          signal
        );
      },
      { schema: GoogleRetrieveUserQuotaRequestSchema }
    ),
    // sig-ok: cloudcode-pa service host omitted from provider namespace
    // POST https://cloudcode-pa.googleapis.com/v1internal:retrieveUserQuotaSummary
    // Docs: https://cloud.google.com/gemini/docs/quotas
    retrieveUserQuotaSummary: Object.assign(
      async (
        _req: GoogleRetrieveUserQuotaSummaryRequest = {},
        signal?: AbortSignal
      ): Promise<GoogleRetrieveUserQuotaSummaryResponse> => {
        // Like retrieveUserQuota, this RPC requires a strictly empty JSON body.
        parseWithSchema(
          GoogleRetrieveUserQuotaSummaryRequestSchema,
          _req ?? {}
        );
        return makeCloudCodeRequest<GoogleRetrieveUserQuotaSummaryResponse>(
          "/v1internal:retrieveUserQuotaSummary",
          {},
          signal
        );
      },
      { schema: GoogleRetrieveUserQuotaSummaryRequestSchema }
    ),
  };

  const wsV1LlmBidiService = {
    // WS wss://{location}-aiplatform.googleapis.com/ws/google.cloud.aiplatform.v1.LlmBidiService/BidiGenerateContent
    // Docs: https://docs.cloud.google.com/gemini/platform/models/live-api/start-manage-session
    bidiGenerateContent: Object.assign(
      async (
        location: string,
        options: GoogleBidiGenerateContentSessionOptions
      ): Promise<GoogleBidiGenerateContentConnection> => {
        // Loaded on first use so the main entry point never imports `ws`.
        const { connectGoogleBidiGenerateContent } = await import("./realtime");
        return connectGoogleBidiGenerateContent({
          ...options,
          location,
          apiKey: opts.apiKey,
          oauthToken: hasOAuthToken ? opts.oauthToken : undefined,
          baseURL: opts.baseURL,
        });
      },
      { schema: GoogleBidiGenerateContentSetupMessageSchema }
    ),
  };

  return attachExamples({
    v1: postV1,
    v1internal,
    post: {
      v1: postV1,
    },
    get: {
      v1: getV1,
    },
    ws: {
      google: {
        cloud: {
          aiplatform: { v1: { llmBidiService: wsV1LlmBidiService } },
        },
      },
    },
  });
}
