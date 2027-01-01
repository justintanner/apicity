import {
  ApicitySchema,
  AlibabaOptions,
  AlibabaChatRequest,
  AlibabaChatResponse,
  AlibabaChatStreamChunk,
  AlibabaModelListResponse,
  AlibabaProvider,
  AlibabaError,
  AlibabaVideoSynthesisRequest,
  AlibabaVideoSynthesisSubmitResponse,
  AlibabaTaskStatusResponse,
  AlibabaImageGenerationRequest,
  AlibabaImageGenerationSubmitResponse,
  AlibabaMultimodalGenerationRequest,
  AlibabaMultimodalGenerationResponse,
  AlibabaQwenAudioAsrRequest,
  AlibabaQwenAudioAsrResponse,
  AlibabaUploadPolicyParams,
  AlibabaUploadPolicyResponse,
  AlibabaInferenceConnection,
  AlibabaInferenceSessionOptions,
  AlibabaRealtimeConnection,
  AlibabaRealtimeSessionOptions,
  AlibabaLiveConnection,
  AlibabaLiveSessionOptions,
  AlibabaSpeechSynthesizerRequest,
  AlibabaSpeechSynthesizerResponse,
  AlibabaVoiceEnrollmentRequest,
  AlibabaVoiceEnrollmentResponse,
} from "./types";
import {
  AlibabaChatRequestSchema,
  AlibabaVideoSynthesisRequestSchema,
  AlibabaImageGenerationRequestSchema,
  AlibabaMultimodalGenerationEndpointSchema,
  AlibabaInferenceRunTaskRequestSchema,
  AlibabaRealtimeParamsSchema,
  AlibabaLiveParamsSchema,
  AlibabaSpeechSynthesizerRequestSchema,
  AlibabaVoiceEnrollmentRequestSchema,
} from "./zod";
import { sseToIterable } from "./sse";
import { attachExamples } from "./example";
import { guardHeaders } from "./guard-headers";
import { createTransport } from "./transport";

const providerFetch = new WeakMap<object, typeof fetch>();

export function createAlibaba(opts: AlibabaOptions): AlibabaProvider {
  const baseURL =
    opts.baseURL ?? "https://dashscope.aliyuncs.com/compatible-mode/v1";
  const nativeBaseURL = (() => {
    const u = new URL(baseURL);
    return `${u.origin}/api/v1`;
  })();
  const timeout = opts.timeout ?? 30000;

  function buildHeaders(): Record<string, string> {
    return { Authorization: `Bearer ${opts.apiKey}` };
  }

  // DashScope returns either OpenAI-compat `{error: {message}}` (compatible-mode
  // endpoints) or the native shape `{code, message, request_id}` (aigc/*
  // endpoints). Surface whichever the server actually returned so callers see
  // the real reason (e.g. `DataInspectionFailed`) instead of a bare status.
  function parseErrorBody(
    status: number,
    body: unknown
  ): { message: string; code?: string } {
    if (typeof body === "object" && body !== null) {
      if ("error" in body) {
        const err = (body as { error?: { message?: unknown; code?: unknown } })
          .error;
        if (typeof err?.message === "string") {
          const message = `Alibaba API error ${status}: ${err.message}`;
          return typeof err.code === "string"
            ? { message, code: err.code }
            : { message };
        }
      }
      const native = body as { code?: unknown; message?: unknown };
      if (
        typeof native.code === "string" &&
        typeof native.message === "string"
      ) {
        return {
          message: `Alibaba API error ${status}: ${native.code}: ${native.message}`,
          code: native.code,
        };
      }
      if (typeof native.message === "string") {
        return { message: `Alibaba API error ${status}: ${native.message}` };
      }
    }
    return { message: `Alibaba API error: ${status}` };
  }

  const transport = createTransport({
    baseUrl: baseURL,
    timeoutMs: timeout,
    fetchImpl: opts.fetch,
    defaultHeaders: buildHeaders,
    parseErrorBody,
    errorClass: AlibabaError,
  });

  async function makeRequest<T>(
    path: string,
    body: unknown,
    signal?: AbortSignal,
    options: {
      baseOverride?: string;
      extraHeaders?: Record<string, string>;
    } = {}
  ): Promise<T> {
    return await transport.postJson<T>(path, body, {
      signal,
      baseUrl: options.baseOverride,
      headers: options.extraHeaders,
    });
  }

  async function* makeStreamRequest<T>(
    path: string,
    body: unknown,
    signal?: AbortSignal
  ): AsyncIterable<T> {
    const { response: res, release } = await transport.open(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });

    try {
      for await (const { data } of sseToIterable(res)) {
        if (data === "[DONE]") {
          break;
        }

        try {
          yield JSON.parse(data) as T;
        } catch {
          // ignore non-JSON lines
        }
      }
    } finally {
      release();
    }
  }

  async function makeGetRequest<T>(
    path: string,
    signal?: AbortSignal,
    options: {
      baseOverride?: string;
      query?: Record<string, string>;
    } = {}
  ): Promise<T> {
    const qs = options.query
      ? `?${new URLSearchParams(options.query).toString()}`
      : "";

    return await transport.getJson<T>(`${path}${qs}`, {
      signal,
      baseUrl: options.baseOverride,
    });
  }

  // -- Namespace construction -----------------------------------------------

  const postV1 = {
    chat: {
      // sig-ok: dashscope subdomain hoisted by walker
      // POST https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions
      // Docs: https://help.aliyun.com/zh/model-studio
      completions: Object.assign(
        async (
          req: AlibabaChatRequest,
          signal?: AbortSignal
        ): Promise<AlibabaChatResponse> => {
          return makeRequest<AlibabaChatResponse>(
            "/chat/completions",
            req,
            signal
          );
        },
        {
          schema: AlibabaChatRequestSchema,
        }
      ),
    },
  };

  const postStreamV1 = {
    chat: {
      completions: Object.assign(
        (
          req: AlibabaChatRequest,
          signal?: AbortSignal
        ): AsyncIterable<AlibabaChatStreamChunk> => {
          return makeStreamRequest<AlibabaChatStreamChunk>(
            "/chat/completions",
            { ...req, stream: true },
            signal
          );
        },
        {
          schema: AlibabaChatRequestSchema,
        }
      ),
    },
  };

  const getV1 = {
    // sig-ok: dashscope subdomain hoisted by walker
    // GET https://dashscope.aliyuncs.com/compatible-mode/v1/models
    // Docs: https://help.aliyun.com/zh/model-studio
    models: async (signal?: AbortSignal): Promise<AlibabaModelListResponse> => {
      return makeGetRequest<AlibabaModelListResponse>("/models", signal);
    },
  };

  const postApiV1 = {
    services: {
      aigc: {
        videoGeneration: {
          // sig-ok: dashscope subdomain hoisted by walker
          // POST https://dashscope.aliyuncs.com/api/v1/services/aigc/video-generation/video-synthesis
          // Docs: https://help.aliyun.com/zh/model-studio
          videoSynthesis: Object.assign(
            async (
              req: AlibabaVideoSynthesisRequest,
              signal?: AbortSignal
            ): Promise<AlibabaVideoSynthesisSubmitResponse> => {
              return makeRequest<AlibabaVideoSynthesisSubmitResponse>(
                "/services/aigc/video-generation/video-synthesis",
                req,
                signal,
                {
                  baseOverride: nativeBaseURL,
                  extraHeaders: {
                    "X-DashScope-Async": "enable",
                    // Required for any oss:// URI in the body to be resolved
                    // server-side. Harmless when no oss:// URIs are present.
                    "X-DashScope-OssResourceResolve": "enable",
                  },
                }
              );
            },
            {
              schema: AlibabaVideoSynthesisRequestSchema,
            }
          ),
        },
        imageGeneration: {
          // sig-ok: dashscope subdomain hoisted by walker
          // POST https://dashscope.aliyuncs.com/api/v1/services/aigc/image-generation/generation
          // Docs: https://www.alibabacloud.com/help/en/model-studio/image-generation
          generation: Object.assign(
            async (
              req: AlibabaImageGenerationRequest,
              signal?: AbortSignal
            ): Promise<AlibabaImageGenerationSubmitResponse> => {
              return makeRequest<AlibabaImageGenerationSubmitResponse>(
                "/services/aigc/image-generation/generation",
                req,
                signal,
                {
                  baseOverride: nativeBaseURL,
                  extraHeaders: { "X-DashScope-Async": "enable" },
                }
              );
            },
            {
              schema: AlibabaImageGenerationRequestSchema,
            }
          ),
        },
        multimodalGeneration: {
          // sig-ok: dashscope subdomain hoisted by walker
          // POST https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation
          // Docs: https://www.alibabacloud.com/help/en/model-studio/qwen-image-edit
          generation: Object.assign(
            // The response follows the model: AlibabaMultimodalGenerationMethod
            // types each family, and the intersection satisfies all of them.
            async (
              req:
                | AlibabaMultimodalGenerationRequest
                | AlibabaQwenAudioAsrRequest,
              signal?: AbortSignal
            ): Promise<
              AlibabaMultimodalGenerationResponse & AlibabaQwenAudioAsrResponse
            > => {
              return makeRequest<
                AlibabaMultimodalGenerationResponse &
                  AlibabaQwenAudioAsrResponse
              >(
                "/services/aigc/multimodal-generation/generation",
                req,
                signal,
                { baseOverride: nativeBaseURL }
              );
            },
            {
              schema:
                AlibabaMultimodalGenerationEndpointSchema as ApicitySchema<AlibabaMultimodalGenerationRequest>,
            }
          ),
        },
      },
      audio: {
        tts: {
          // sig-ok: dashscope subdomain hoisted by walker
          // POST https://dashscope.aliyuncs.com/api/v1/services/audio/tts/SpeechSynthesizer
          // Docs: https://www.alibabacloud.com/help/en/model-studio/qwen-audio-tts-http-api
          speechSynthesizer: Object.assign(
            async (
              req: AlibabaSpeechSynthesizerRequest,
              signal?: AbortSignal
            ): Promise<AlibabaSpeechSynthesizerResponse> => {
              return makeRequest<AlibabaSpeechSynthesizerResponse>(
                "/services/audio/tts/SpeechSynthesizer",
                req,
                signal,
                { baseOverride: nativeBaseURL }
              );
            },
            {
              schema: AlibabaSpeechSynthesizerRequestSchema,
            }
          ),
          // sig-ok: dashscope subdomain hoisted by walker
          // POST https://dashscope.aliyuncs.com/api/v1/services/audio/tts/customization
          // Docs: https://www.alibabacloud.com/help/en/model-studio/voice-clone-design-http-api
          customization: Object.assign(
            async (
              req: AlibabaVoiceEnrollmentRequest,
              signal?: AbortSignal
            ): Promise<AlibabaVoiceEnrollmentResponse> => {
              return makeRequest<AlibabaVoiceEnrollmentResponse>(
                "/services/audio/tts/customization",
                req,
                signal,
                { baseOverride: nativeBaseURL }
              );
            },
            {
              schema: AlibabaVoiceEnrollmentRequestSchema,
            }
          ),
        },
      },
    },
  };

  const getApiV1 = {
    // sig-ok: dashscope subdomain hoisted by walker
    // GET https://dashscope.aliyuncs.com/api/v1/tasks/{taskId}
    // Docs: https://help.aliyun.com/zh/model-studio
    tasks: async (
      taskId: string,
      signal?: AbortSignal
    ): Promise<AlibabaTaskStatusResponse> => {
      return makeGetRequest<AlibabaTaskStatusResponse>(
        `/tasks/${encodeURIComponent(taskId)}`,
        signal,
        { baseOverride: nativeBaseURL }
      );
    },
    // sig-ok: dashscope subdomain hoisted by walker
    // GET https://dashscope.aliyuncs.com/api/v1/uploads
    // Docs: https://help.aliyun.com/zh/model-studio
    uploads: async (
      params: AlibabaUploadPolicyParams,
      signal?: AbortSignal
    ): Promise<AlibabaUploadPolicyResponse> => {
      return makeGetRequest<AlibabaUploadPolicyResponse>("/uploads", signal, {
        baseOverride: nativeBaseURL,
        query: { action: params.action, model: params.model },
      });
    },
  };

  const wsApiWsV1 = {
    // WS wss://dashscope.aliyuncs.com/api-ws/v1/inference
    // Docs: https://www.alibabacloud.com/help/en/model-studio/fun-asr-realtime-websocket-api
    inference: Object.assign(
      async (
        options: AlibabaInferenceSessionOptions
      ): Promise<AlibabaInferenceConnection> => {
        // Loaded on first use so the main entry point never imports `ws`.
        const { connectAlibabaInference } = await import("./realtime");
        return connectAlibabaInference({
          ...options,
          apiKey: opts.apiKey,
          baseURL,
        });
      },
      { schema: AlibabaInferenceRunTaskRequestSchema }
    ),
    // WS wss://dashscope.aliyuncs.com/api-ws/v1/realtime
    // Docs: https://www.alibabacloud.com/help/en/model-studio/audio-realtime-websocket-access
    realtime: Object.assign(
      async (
        options: AlibabaRealtimeSessionOptions
      ): Promise<AlibabaRealtimeConnection> => {
        // Loaded on first use so the main entry point never imports `ws`.
        const { connectAlibabaRealtime } = await import("./realtime");
        return connectAlibabaRealtime({
          ...options,
          apiKey: opts.apiKey,
          baseURL,
        });
      },
      { schema: AlibabaRealtimeParamsSchema }
    ),
    // WS wss://{WorkspaceId}.cn-beijing.maas.aliyuncs.com/api-ws/v1/live
    // Docs: https://www.alibabacloud.com/help/en/model-studio/qwen-audio-live-websocket-access
    live: Object.assign(
      async (
        options: AlibabaLiveSessionOptions
      ): Promise<AlibabaLiveConnection> => {
        // Loaded on first use so the main entry point never imports `ws`.
        const { connectAlibabaLive } = await import("./realtime");
        return connectAlibabaLive({
          ...options,
          apiKey: opts.apiKey,
          baseURL,
        });
      },
      { schema: AlibabaLiveParamsSchema }
    ),
  };

  providerFetch.set(getApiV1.uploads, guardHeaders(opts.fetch ?? fetch));
  return attachExamples({
    post: {
      compatibleMode: { v1: postV1 },
      stream: { compatibleMode: { v1: postStreamV1 } },
      api: { v1: postApiV1 },
    },
    get: {
      compatibleMode: { v1: getV1 },
      api: { v1: getApiV1 },
    },
    ws: {
      apiWs: { v1: wsApiWsV1 },
    },
  });
}

// Upload a file to DashScope's model-scoped OSS bucket via the
// `getPolicy` + OSS PostObject flow. Returns an `oss://{key}` URI that the
// matching aigc/* endpoints (e.g. video-synthesis) can resolve server-side.
// Falls through whatever fetch implementation `provider` was constructed with.
export async function uploadFile(
  provider: AlibabaProvider,
  args: {
    model: string;
    data: Uint8Array | Buffer;
    filename: string;
    contentType: string;
  }
): Promise<string> {
  const policyRes = await provider.get.api.v1.uploads({
    action: "getPolicy",
    model: args.model,
  });
  const p = policyRes.data;

  const uploadDir = p.upload_dir.replace(/^\/+|\/+$/g, "");
  const key = `${uploadDir}/${args.filename}`;

  const form = new FormData();
  form.append("key", key);
  form.append("OSSAccessKeyId", p.oss_access_key_id);
  form.append("policy", p.policy);
  form.append("Signature", p.signature);
  form.append("x-oss-object-acl", p.x_oss_object_acl);
  form.append("x-oss-forbid-overwrite", p.x_oss_forbid_overwrite);
  form.append("Content-Type", args.contentType);
  form.append("success_action_status", "200");
  // `file` MUST be last — OSS PostObject spec.
  form.append(
    "file",
    new Blob([new Uint8Array(args.data)], { type: args.contentType }),
    args.filename
  );

  const endpoint = p.upload_host.startsWith("http")
    ? p.upload_host
    : `https://${p.upload_host}`;
  const res = await (providerFetch.get(provider.get.api.v1.uploads) ?? fetch)(
    endpoint,
    {
      method: "POST",
      body: form,
    }
  );
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new AlibabaError(
      `OSS PostObject failed: ${res.status} ${res.statusText} ${body}`,
      res.status,
      body
    );
  }

  return `oss://${key}`;
}
