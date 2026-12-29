import { attachExamples } from "./example";
import { guardHeaders } from "./guard-headers";
import { MachGenError } from "./types";
import type {
  MachGenAdapterCreateRequest,
  MachGenAdapterDeleteResponse,
  MachGenAdapterList,
  MachGenAdapterUpload,
  MachGenUploadRequest,
  MachGenUploadResponse,
  MachGenOptions,
  MachGenProvider,
  MachGenGenerateRequest,
  MachGenGenerateResponse,
  MachGenTaskBillingResponse,
  MachGenTaskStatusResponse,
  MachGenUpscaleQuoteRequest,
  MachGenUpscaleQuoteResponse,
} from "./types";
import {
  MachGenAdapterCreateRequestSchema,
  MachGenUploadRequestSchema,
  MachGenGenerateRequestSchema,
  MachGenUpscaleQuoteRequestSchema,
} from "./zod";

export function createMachGen(options: MachGenOptions = {}): MachGenProvider {
  const baseURL = (options.baseURL ?? "https://api.machgen.ai").replace(
    /\/+$/,
    ""
  );
  const doFetch = guardHeaders(options.fetch ?? fetch);
  const timeout = options.timeout ?? 30000;

  async function request<T>(
    method: "GET" | "POST" | "DELETE",
    path: string,
    body?: object,
    signal?: AbortSignal,
    binary = false
  ): Promise<T> {
    const key = options.apiKey ?? process.env.MACHGEN_API_KEY;
    if (!key)
      throw new MachGenError(
        "MachGen API key is required. Pass apiKey or set MACHGEN_API_KEY.",
        401
      );
    const controller = new AbortController();
    const relayAbort = () => controller.abort();
    if (signal?.aborted) controller.abort();
    else signal?.addEventListener("abort", relayAbort, { once: true });
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const response = await doFetch(`${baseURL}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${key}`,
          ...(body && !(body instanceof FormData)
            ? { "Content-Type": "application/json" }
            : {}),
        },
        ...(body
          ? { body: body instanceof FormData ? body : JSON.stringify(body) }
          : {}),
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
        const detail =
          errorBody && typeof errorBody === "object" && "detail" in errorBody
            ? errorBody.detail
            : errorBody;
        throw new MachGenError(
          `MachGen API error ${response.status}: ${typeof detail === "string" ? detail : JSON.stringify(detail)}`,
          response.status,
          errorBody,
          detail
        );
      }
      return (
        binary ? await response.arrayBuffer() : await response.json()
      ) as T;
    } catch (error) {
      if (error instanceof MachGenError) throw error;
      if (signal?.aborted)
        throw new MachGenError("MachGen request aborted by caller", 499);
      if (controller.signal.aborted)
        throw new MachGenError("MachGen request timed out", 408);
      throw new MachGenError("MachGen request failed", 500);
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", relayAbort);
    }
  }

  return attachExamples({
    api: {
      v0: {
        // POST https://api.machgen.ai/api/v0/upload
        // Docs: https://www.machgen.ai/docs/rest_api/models/h3#upscale-your-own-video-to-2k
        upload: Object.assign(
          async (body: MachGenUploadRequest, signal?: AbortSignal) => {
            const form = new FormData();
            const file = body.file.type
              ? body.file
              : new Blob([body.file], { type: "application/octet-stream" });
            form.append("file", file, body.filename);
            return request<MachGenUploadResponse>(
              "POST",
              "/api/v0/upload",
              form,
              signal
            );
          },
          { schema: MachGenUploadRequestSchema }
        ),
        // POST https://api.machgen.ai/api/v0/generate
        // Docs: https://www.machgen.ai/docs/rest_api#submit-a-task
        generate: Object.assign(
          async (body: MachGenGenerateRequest, signal?: AbortSignal) =>
            request<MachGenGenerateResponse>(
              "POST",
              "/api/v0/generate",
              body,
              signal
            ),
          { schema: MachGenGenerateRequestSchema }
        ),
        // GET https://api.machgen.ai/api/v0/tasks/{taskId}
        // Docs: https://www.machgen.ai/docs/reference#taskstatusresponse
        tasks: Object.assign(
          async (taskId: string, signal?: AbortSignal) =>
            request<MachGenTaskStatusResponse>(
              "GET",
              `/api/v0/tasks/${encodeURIComponent(taskId)}`,
              undefined,
              signal
            ),
          {
            // GET https://api.machgen.ai/api/v0/tasks/{taskId}/billing
            // Docs: https://www.machgen.ai/docs/rest_api#check-what-a-task-cost
            billing: async (taskId: string, signal?: AbortSignal) =>
              request<MachGenTaskBillingResponse>(
                "GET",
                `/api/v0/tasks/${encodeURIComponent(taskId)}/billing`,
                undefined,
                signal
              ),
          }
        ),
        // GET https://api.machgen.ai/api/v0/assets/{taskId}
        // Docs: https://www.machgen.ai/docs/rest_api#check-status-and-download
        assets: async (taskId: string, signal?: AbortSignal) =>
          request<ArrayBuffer>(
            "GET",
            `/api/v0/assets/${encodeURIComponent(taskId)}`,
            undefined,
            signal,
            true
          ),
        upscale: {
          // Not in MachGen's REST docs (read 2026-10-26). MachGen's web app
          // prices an upscale with it before submitting, and the MCP server's
          // quote_video_upscale tool is the documented form of the same check.
          // POST https://api.machgen.ai/api/v0/upscale/quote
          // Docs: https://www.machgen.ai/docs/mcp#tools
          quote: Object.assign(
            async (body: MachGenUpscaleQuoteRequest, signal?: AbortSignal) =>
              request<MachGenUpscaleQuoteResponse>(
                "POST",
                "/api/v0/upscale/quote",
                body,
                signal
              ),
            { schema: MachGenUpscaleQuoteRequestSchema }
          ),
        },
        adapters: {
          // POST https://api.machgen.ai/api/v0/adapters?model={model}
          // Docs: https://www.machgen.ai/docs/rest_api/custom-loras#1-reserve
          create: Object.assign(
            async (
              { model, ...upload }: MachGenAdapterCreateRequest,
              signal?: AbortSignal
            ) => {
              // A block body, so the endpoint walker resolves this leaf and
              // lint:endpoints checks the URL comment against the code.
              return request<MachGenAdapterUpload>(
                "POST",
                `/api/v0/adapters?model=${encodeURIComponent(model)}`,
                upload,
                signal
              );
            },
            { schema: MachGenAdapterCreateRequestSchema }
          ),
          // schema-ok: body-less POST (no request payload)
          // POST https://api.machgen.ai/api/v0/adapters/{adapterId}/commit
          // Docs: https://www.machgen.ai/docs/rest_api/custom-loras#3-commit
          commit: async (adapterId: string, signal?: AbortSignal) => {
            return request<MachGenAdapterUpload>(
              "POST",
              `/api/v0/adapters/${encodeURIComponent(adapterId)}/commit`,
              undefined,
              signal
            );
          },
          // GET https://api.machgen.ai/api/v0/adapters/{adapterId}
          // Docs: https://www.machgen.ai/docs/rest_api/custom-loras#manage
          retrieve: async (adapterId: string, signal?: AbortSignal) => {
            return request<MachGenAdapterUpload>(
              "GET",
              `/api/v0/adapters/${encodeURIComponent(adapterId)}`,
              undefined,
              signal
            );
          },
          // GET https://api.machgen.ai/api/v0/adapters
          // Docs: https://www.machgen.ai/docs/rest_api/custom-loras#manage
          list: async (signal?: AbortSignal) => {
            return request<MachGenAdapterList>(
              "GET",
              "/api/v0/adapters",
              undefined,
              signal
            );
          },
          // DELETE https://api.machgen.ai/api/v0/adapters/{adapterId}
          // Docs: https://www.machgen.ai/docs/rest_api/custom-loras#manage
          del: async (adapterId: string, signal?: AbortSignal) => {
            return request<MachGenAdapterDeleteResponse>(
              "DELETE",
              `/api/v0/adapters/${encodeURIComponent(adapterId)}`,
              undefined,
              signal
            );
          },
        },
      },
    },
  });
}
