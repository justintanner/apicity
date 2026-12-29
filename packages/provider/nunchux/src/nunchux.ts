import { guardHeaders } from "./guard-headers";
import { attachExamples } from "./example";
import { NunchuxError, isNunchuxErrorBody } from "./types";
import type {
  NunchuxAlibabaVideoSynthesisResponse,
  NunchuxAlibabaTaskResponse,
  NunchuxBytedanceGenerationTaskCreateResponse,
  NunchuxBytedanceTaskResponse,
  NunchuxOptions,
  NunchuxCreditsResponse,
  NunchuxProvider,
  NunchuxGoogleInteractionsResponse,
  NunchuxKlingTaskCreateResponse,
  NunchuxSeedream55Response,
  NunchuxKlingImageTasksResponse,
  NunchuxKlingTasksResponse,
  NunchuxMinimaxTaskResponse,
  NunchuxMinimaxVideoGenerationResponse,
  NunchuxVideosGenerationsResponse,
  NunchuxOpenAiImagesGenerationsResponse,
} from "./types";

import {
  NunchuxSeedream55RequestSchema,
  type NunchuxSeedream55Request,
  NunchuxAlibabaVideoSynthesisRequestSchema,
  type NunchuxAlibabaVideoSynthesisRequest,
  NunchuxBytedanceGenerationTasksRequestSchema,
  NunchuxBytedanceV2GenerationTasksRequestSchema,
  type NunchuxBytedanceGenerationTasksRequest,
  type NunchuxBytedanceV2GenerationTasksRequest,
  NunchuxKlingImage4RequestSchema,
  NunchuxKling4FlashImageToVideoRequestSchema,
  NunchuxKling4ImageToVideoRequestSchema,
  NunchuxKling4FlashOmniVideoRequestSchema,
  NunchuxKling4OmniVideoRequestSchema,
  NunchuxKling4FlashTextToVideoRequestSchema,
  NunchuxKling4TextToVideoRequestSchema,
  type NunchuxKlingImage4Request,
  type NunchuxKling4FlashImageToVideoRequest,
  type NunchuxKling4ImageToVideoRequest,
  type NunchuxKling4FlashOmniVideoRequest,
  type NunchuxKling4OmniVideoRequest,
  type NunchuxKling4FlashTextToVideoRequest,
  type NunchuxKling4TextToVideoRequest,
  NunchuxGoogleInteractionsRequestSchema,
  type NunchuxGoogleInteractionsRequest,
  NunchuxGoogleV2InteractionsRequestSchema,
  type NunchuxGoogleV2InteractionsRequest,
  NunchuxMinimaxVideoGenerationRequestSchema,
  NunchuxVideosGenerationsRequestSchema,
  type NunchuxMinimaxVideoGenerationRequest,
  type NunchuxVideosGenerationsRequest,
  NunchuxOpenAiImagesEditsRequestSchema,
  type NunchuxOpenAiImagesEditsRequest,
  NunchuxOpenAiImagesGenerationsRequestSchema,
  type NunchuxOpenAiImagesGenerationsRequest,
} from "./zod";

function errorEnvelope(body: unknown): { code?: string; message?: string } {
  if (!isNunchuxErrorBody(body)) return {};
  const record = body as Record<string, unknown>;
  const detail = record.error ?? record.detail ?? record;
  if (typeof detail === "string") return { message: detail };
  const envelope = detail as { code: string; message: string };
  return { code: envelope.code, message: envelope.message };
}

export function createNunchux(options: NunchuxOptions = {}): NunchuxProvider {
  const baseURL = (options.baseURL ?? "https://api.nunchux.com").replace(
    /\/+$/,
    ""
  );
  const doFetch = guardHeaders(options.fetch ?? fetch);
  const timeout = options.timeout ?? 60000;

  async function request<T>(
    method: "GET" | "POST",
    path: string,
    body?: unknown,
    signal?: AbortSignal,
    requestTimeout = timeout
  ): Promise<T> {
    const key = options.apiKey ?? process.env.NUNCHUX_API_KEY;
    if (!key)
      throw new NunchuxError(
        "Nunchux API key is required. Pass apiKey or set NUNCHUX_API_KEY.",
        401
      );
    const controller = new AbortController();
    const relayAbort = () => controller.abort();
    if (signal?.aborted) controller.abort();
    else signal?.addEventListener("abort", relayAbort, { once: true });
    const timer = setTimeout(() => controller.abort(), requestTimeout);
    try {
      const response = await doFetch(`${baseURL}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${key}`,
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: controller.signal,
      });
      if (!response.ok) {
        const raw = (await response.text()).replaceAll(key, "[REDACTED]");
        let errorBody: unknown = raw;
        try {
          errorBody = JSON.parse(raw) as unknown;
        } catch {
          /* Keep non-JSON upstream errors. */
        }
        const { code, message } = errorEnvelope(errorBody);
        throw new NunchuxError(
          `Nunchux API error ${response.status}: ${message ?? raw.slice(0, 200)}`,
          response.status,
          errorBody,
          code
        );
      }
      return (await response.json()) as T;
    } catch (error) {
      if (error instanceof NunchuxError) throw error;
      if (signal?.aborted)
        throw new NunchuxError("Nunchux request aborted by caller", 499);
      if (controller.signal.aborted)
        throw new NunchuxError("Nunchux request timed out", 408);
      throw new NunchuxError(
        `Nunchux request failed: ${(error instanceof Error ? error.message : String(error)).replaceAll(key, "[REDACTED]")}`,
        500
      );
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", relayAbort);
    }
  }

  return attachExamples({
    v1: {
      alibaba: {
        services: {
          aigc: {
            videoGeneration: {
              // POST https://api.nunchux.com/v1/alibaba/services/aigc/video-generation/video-synthesis
              // Docs: https://docs.nunchux.ai/partner-models/wan
              videoSynthesis: Object.assign(
                async (
                  body: NunchuxAlibabaVideoSynthesisRequest,
                  signal?: AbortSignal
                ) => {
                  return request<NunchuxAlibabaVideoSynthesisResponse>(
                    "POST",
                    "/v1/alibaba/services/aigc/video-generation/video-synthesis",
                    body,
                    signal
                  );
                },
                { schema: NunchuxAlibabaVideoSynthesisRequestSchema }
              ),
            },
          },
        },
        // GET https://api.nunchux.com/v1/alibaba/tasks/{task_id}
        // Docs: https://docs.nunchux.ai/partner-models/wan
        tasks: async (taskId: string, signal?: AbortSignal) => {
          const task_id = taskId;
          return request<NunchuxAlibabaTaskResponse>(
            "GET",
            `/v1/alibaba/tasks/${encodeURIComponent(task_id)}`,
            undefined,
            signal
          );
        },
      },
      bytedance: {
        contents: {
          generations: {
            // POST https://api.nunchux.com/v1/bytedance/contents/generations/tasks
            // Docs: https://docs.nunchux.ai/partner-models/seedance
            tasks: Object.assign(
              async (
                body: NunchuxBytedanceGenerationTasksRequest,
                signal?: AbortSignal
              ) => {
                return request<NunchuxBytedanceGenerationTaskCreateResponse>(
                  "POST",
                  "/v1/bytedance/contents/generations/tasks",
                  body,
                  signal
                );
              },
              {
                schema: NunchuxBytedanceGenerationTasksRequestSchema,
                // GET https://api.nunchux.com/v1/bytedance/contents/generations/tasks/{task_id}
                // Docs: https://docs.nunchux.ai/partner-models/seedance
                retrieve: async (taskId: string, signal?: AbortSignal) => {
                  const task_id = taskId;
                  return request<NunchuxBytedanceTaskResponse>(
                    "GET",
                    `/v1/bytedance/contents/generations/tasks/${encodeURIComponent(task_id)}`,
                    undefined,
                    signal
                  );
                },
              }
            ),
          },
        },
      },
      // GET https://api.nunchux.com/v1/credits
      // Docs: https://docs.nunchux.ai/credits-pricing
      credits: async (signal?: AbortSignal) => {
        return request<NunchuxCreditsResponse>(
          "GET",
          "/v1/credits",
          undefined,
          signal
        );
      },
      google: {
        v1beta: {
          // POST https://api.nunchux.com/v1/google/v1beta/interactions
          // Docs: https://docs.nunchux.ai/partner-models/nano-banana
          interactions: Object.assign(
            async (
              body: NunchuxGoogleInteractionsRequest,
              signal?: AbortSignal
            ) => {
              return request<NunchuxGoogleInteractionsResponse>(
                "POST",
                "/v1/google/v1beta/interactions",
                body,
                signal
              );
            },
            { schema: NunchuxGoogleInteractionsRequestSchema }
          ),
        },
      },
      klingai: {
        imageToVideo: {
          // POST https://api.nunchux.com/v1/klingai/image-to-video/kling-4.0
          // Docs: https://docs.nunchux.ai/partner-models/kling
          kling4p0: Object.assign(
            async (
              body: NunchuxKling4ImageToVideoRequest,
              signal?: AbortSignal
            ) =>
              request<NunchuxKlingTaskCreateResponse>(
                "POST",
                "/v1/klingai/image-to-video/kling-4.0",
                body,
                signal
              ),
            { schema: NunchuxKling4ImageToVideoRequestSchema }
          ),
        },
        omniVideo: {
          // POST https://api.nunchux.com/v1/klingai/omni-video/kling-4.0
          // Docs: https://docs.nunchux.ai/partner-models/kling
          kling4p0: Object.assign(
            async (body: NunchuxKling4OmniVideoRequest, signal?: AbortSignal) =>
              request<NunchuxKlingTaskCreateResponse>(
                "POST",
                "/v1/klingai/omni-video/kling-4.0",
                body,
                signal
              ),
            { schema: NunchuxKling4OmniVideoRequestSchema }
          ),
        },
        // GET https://api.nunchux.com/v1/klingai/tasks?task_ids={task_ids}
        // Docs: https://docs.nunchux.ai/partner-models/kling
        tasks: async (taskIds: string, signal?: AbortSignal) => {
          const task_ids = taskIds;
          return request<NunchuxKlingTasksResponse>(
            "GET",
            `/v1/klingai/tasks?task_ids=${encodeURIComponent(task_ids)}`,
            undefined,
            signal
          );
        },
        textToVideo: {
          // POST https://api.nunchux.com/v1/klingai/text-to-video/kling-4.0
          // Docs: https://docs.nunchux.ai/partner-models/kling
          kling4p0: Object.assign(
            async (
              body: NunchuxKling4TextToVideoRequest,
              signal?: AbortSignal
            ) =>
              request<NunchuxKlingTaskCreateResponse>(
                "POST",
                "/v1/klingai/text-to-video/kling-4.0",
                body,
                signal
              ),
            { schema: NunchuxKling4TextToVideoRequestSchema }
          ),
        },
      },
      minimax: {
        v2: {
          query: {
            // GET https://api.nunchux.com/v1/minimax/v2/query/video_generation/{task_id}
            // Docs: https://docs.nunchux.ai/partner-models/minimax
            videoGeneration: async (taskId: string, signal?: AbortSignal) => {
              const task_id = taskId;
              return request<NunchuxMinimaxTaskResponse>(
                "GET",
                `/v1/minimax/v2/query/video_generation/${encodeURIComponent(task_id)}`,
                undefined,
                signal
              );
            },
          },
          // POST https://api.nunchux.com/v1/minimax/v2/video_generation
          // Docs: https://docs.nunchux.ai/partner-models/minimax
          videoGeneration: Object.assign(
            async (
              body: NunchuxMinimaxVideoGenerationRequest,
              signal?: AbortSignal
            ) => {
              return request<NunchuxMinimaxVideoGenerationResponse>(
                "POST",
                "/v1/minimax/v2/video_generation",
                body,
                signal
              );
            },
            { schema: NunchuxMinimaxVideoGenerationRequestSchema }
          ),
        },
      },
      videos: {
        // POST https://api.nunchux.com/v1/videos/generations
        // Docs: https://docs.nunchux.ai/nunchux-optimized/minimax-h3-fast
        generations: Object.assign(
          async (
            body: NunchuxVideosGenerationsRequest,
            signal?: AbortSignal
          ) => {
            return request<NunchuxVideosGenerationsResponse>(
              "POST",
              "/v1/videos/generations",
              body,
              signal,
              options.timeout ?? 120_000
            );
          },
          { schema: NunchuxVideosGenerationsRequestSchema }
        ),
      },
    },
    v2: {
      bytedance: {
        images: {
          // POST https://api.nunchux.com/v2/bytedance/images/generations
          // Docs: https://docs.nunchux.ai/partner-models/seedream
          generations: Object.assign(
            async (body: NunchuxSeedream55Request, signal?: AbortSignal) =>
              request<NunchuxSeedream55Response>(
                "POST",
                "/v2/bytedance/images/generations",
                body,
                signal,
                options.timeout ?? 120_000
              ),
            { schema: NunchuxSeedream55RequestSchema }
          ),
        },
        contents: {
          generations: {
            // POST https://api.nunchux.com/v2/bytedance/contents/generations/tasks
            // Docs: https://docs.nunchux.ai/partner-models/seedance
            tasks: Object.assign(
              async (
                body: NunchuxBytedanceV2GenerationTasksRequest,
                signal?: AbortSignal
              ) => {
                return request<NunchuxBytedanceGenerationTaskCreateResponse>(
                  "POST",
                  "/v2/bytedance/contents/generations/tasks",
                  body,
                  signal
                );
              },
              {
                schema: NunchuxBytedanceV2GenerationTasksRequestSchema,
                // GET https://api.nunchux.com/v2/bytedance/contents/generations/tasks/{task_id}
                // Docs: https://docs.nunchux.ai/partner-models/seedance
                retrieve: async (taskId: string, signal?: AbortSignal) => {
                  const task_id = taskId;
                  return request<NunchuxBytedanceTaskResponse>(
                    "GET",
                    `/v2/bytedance/contents/generations/tasks/${encodeURIComponent(task_id)}`,
                    undefined,
                    signal
                  );
                },
              }
            ),
          },
        },
      },
      google: {
        v1beta: {
          // POST https://api.nunchux.com/v2/google/v1beta/interactions
          // Docs: https://docs.nunchux.ai/partner-models/nano-banana
          interactions: Object.assign(
            async (
              body: NunchuxGoogleV2InteractionsRequest,
              signal?: AbortSignal
            ) => {
              return request<NunchuxGoogleInteractionsResponse>(
                "POST",
                "/v2/google/v1beta/interactions",
                body,
                signal
              );
            },
            { schema: NunchuxGoogleV2InteractionsRequestSchema }
          ),
        },
      },
      klingai: {
        imageGeneration: {
          // POST https://api.nunchux.com/v2/klingai/image-generation/kling-image-4.0
          // Docs: https://docs.nunchux.ai/partner-models/kling-image
          klingImage4p0: Object.assign(
            async (body: NunchuxKlingImage4Request, signal?: AbortSignal) =>
              request<NunchuxKlingTaskCreateResponse>(
                "POST",
                "/v2/klingai/image-generation/kling-image-4.0",
                body,
                signal
              ),
            { schema: NunchuxKlingImage4RequestSchema }
          ),
        },
        // GET https://api.nunchux.com/v2/klingai/image-tasks?task_ids={task_ids}
        // Docs: https://docs.nunchux.ai/partner-models/kling-image
        imageTasks: async (taskIds: string, signal?: AbortSignal) => {
          const task_ids = taskIds;
          return request<NunchuxKlingImageTasksResponse>(
            "GET",
            `/v2/klingai/image-tasks?task_ids=${encodeURIComponent(task_ids)}`,
            undefined,
            signal
          );
        },
        imageToVideo: {
          // POST https://api.nunchux.com/v2/klingai/image-to-video/kling-4.0-flash
          // Docs: https://docs.nunchux.ai/partner-models/kling
          kling4p0Flash: Object.assign(
            async (
              body: NunchuxKling4FlashImageToVideoRequest,
              signal?: AbortSignal
            ) =>
              request<NunchuxKlingTaskCreateResponse>(
                "POST",
                "/v2/klingai/image-to-video/kling-4.0-flash",
                body,
                signal
              ),
            { schema: NunchuxKling4FlashImageToVideoRequestSchema }
          ),
        },
        omniVideo: {
          // POST https://api.nunchux.com/v2/klingai/omni-video/kling-4.0-flash
          // Docs: https://docs.nunchux.ai/partner-models/kling
          kling4p0Flash: Object.assign(
            async (
              body: NunchuxKling4FlashOmniVideoRequest,
              signal?: AbortSignal
            ) =>
              request<NunchuxKlingTaskCreateResponse>(
                "POST",
                "/v2/klingai/omni-video/kling-4.0-flash",
                body,
                signal
              ),
            { schema: NunchuxKling4FlashOmniVideoRequestSchema }
          ),
        },
        // GET https://api.nunchux.com/v2/klingai/tasks?task_ids={task_ids}
        // Docs: https://docs.nunchux.ai/partner-models/kling
        tasks: async (taskIds: string, signal?: AbortSignal) => {
          const task_ids = taskIds;
          return request<NunchuxKlingTasksResponse>(
            "GET",
            `/v2/klingai/tasks?task_ids=${encodeURIComponent(task_ids)}`,
            undefined,
            signal
          );
        },
        textToVideo: {
          // POST https://api.nunchux.com/v2/klingai/text-to-video/kling-4.0-flash
          // Docs: https://docs.nunchux.ai/partner-models/kling
          kling4p0Flash: Object.assign(
            async (
              body: NunchuxKling4FlashTextToVideoRequest,
              signal?: AbortSignal
            ) =>
              request<NunchuxKlingTaskCreateResponse>(
                "POST",
                "/v2/klingai/text-to-video/kling-4.0-flash",
                body,
                signal
              ),
            { schema: NunchuxKling4FlashTextToVideoRequestSchema }
          ),
        },
      },
      openai: {
        images: {
          // POST https://api.nunchux.com/v2/openai/images/generations
          // Docs: https://docs.nunchux.ai/partner-models/gpt-image
          generations: Object.assign(
            async (
              body: NunchuxOpenAiImagesGenerationsRequest,
              signal?: AbortSignal
            ) => {
              return request<NunchuxOpenAiImagesGenerationsResponse>(
                "POST",
                "/v2/openai/images/generations",
                body,
                signal
              );
            },
            { schema: NunchuxOpenAiImagesGenerationsRequestSchema }
          ),
          // POST https://api.nunchux.com/v2/openai/images/edits
          // Docs: https://docs.nunchux.ai/partner-models/gpt-image
          edits: Object.assign(
            async (
              body: NunchuxOpenAiImagesEditsRequest,
              signal?: AbortSignal
            ) => {
              return request<NunchuxOpenAiImagesGenerationsResponse>(
                "POST",
                "/v2/openai/images/edits",
                body,
                signal
              );
            },
            { schema: NunchuxOpenAiImagesEditsRequestSchema }
          ),
        },
      },
    },
  });
}
