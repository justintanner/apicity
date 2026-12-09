import { GoogleError } from "./types";
import type { z } from "zod";
import type {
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
  GoogleCountTokensRequestSchema,
  GoogleFetchPredictOperationRequestSchema,
  GoogleInteractionCreateRequestSchema,
  GooglePredictLongRunningRequestSchema,
  GoogleRetrieveUserQuotaRequestSchema,
  GoogleRetrieveUserQuotaSummaryRequestSchema,
  GoogleGenerateContentRequestSchema,
} from "./zod";
import { attachExamples } from "./example";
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
const VERTEX_LOCATION_RE = /^[a-z0-9-]+$/;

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
      "Google Vertex location must be a non-empty region or 'global' (e.g. 'us-central1')",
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

  // Regional publisher-model routes (such as Veo predictLongRunning and
  // fetchPredictOperation) accept x-goog-api-key on regional hosts
  // (`{location}-aiplatform.googleapis.com`) and OAuth2 Bearer tokens on both
  // regional and global hosts. Prefer OAuth when an explicit oauthToken was
  // provided; otherwise use the API key header.
  const regionalTransport = hasOAuthToken ? oauthTransport : transport;

  function resolveLocationBaseURL(location: string): string {
    if (hasCustomBaseURL || location === "global") {
      return normalizedBaseURL;
    }
    return `https://${encodeURIComponent(location)}-aiplatform.googleapis.com/v1`;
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
                { signal }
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

  return attachExamples({
    v1: postV1,
    v1internal,
    post: {
      v1: postV1,
    },
    get: {
      v1: getV1,
    },
  });
}
