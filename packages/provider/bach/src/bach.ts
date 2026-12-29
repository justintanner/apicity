import { guardHeaders } from "./guard-headers";
import { attachExamples } from "./example";
import { BachError, isBachErrorBody } from "./types";
import type {
  BachBatchUploadCommitRequest,
  BachBatchUploadCommitResponse,
  BachBatchUploadFormRequest,
  BachBatchUploadStatusResponse,
  BachOptions,
  BachProvider,
  BachVideoTaskCreateResponse,
  BachVideoTaskResponse,
  BachVideoV2Request,
} from "./types";
import {
  BachBatchUploadCommitRequestSchema,
  BachVideoV2RequestSchema,
} from "./zod";

// Drops trailing slashes in one linear pass. A `/\/+$/` replace backtracks
// quadratically on a caller's long run of slashes (CodeQL js/polynomial-redos).
function trimTrailingSlashes(url: string): string {
  let end = url.length;
  while (end > 0 && url.charCodeAt(end - 1) === 47) end--;
  return url.slice(0, end);
}

function uploadForm(req: BachBatchUploadFormRequest): FormData {
  const form = new FormData();
  for (const file of req.files ?? []) form.append("files", file);
  if (req.items) form.append("items", JSON.stringify(req.items));
  for (const name of req.image_names ?? []) form.append("image_names", name);
  if (req.batch_id !== undefined) form.append("batch_id", req.batch_id);
  return form;
}

export function createBach(options: BachOptions = {}): BachProvider {
  const baseURL = trimTrailingSlashes(
    options.baseURL ?? "https://api-gen-na.bach.art/api/vdr"
  );
  const doFetch = guardHeaders(options.fetch ?? fetch);
  const timeout = options.timeout ?? 60000;

  function apiKey(): string {
    const key = options.apiKey ?? process.env.BACH_API_KEY;
    if (!key) {
      throw new BachError(
        "Bach API key is required. Pass apiKey or set BACH_API_KEY.",
        401
      );
    }
    return key;
  }

  async function request<T>(
    method: "GET" | "POST",
    path: string,
    body?: unknown,
    signal?: AbortSignal
  ): Promise<T> {
    const key = apiKey();
    const controller = new AbortController();
    const relayAbort = () => controller.abort();
    if (signal?.aborted) controller.abort();
    else signal?.addEventListener("abort", relayAbort, { once: true });
    const timer = setTimeout(() => controller.abort(), timeout);
    // fetch sets a form's Content-Type itself, with the boundary: Bach ignores
    // the files of a request that says application/json.
    const isForm = body instanceof FormData;
    try {
      const response = await doFetch(`${baseURL}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${key}`,
          ...(body === undefined || isForm
            ? {}
            : { "Content-Type": "application/json" }),
        },
        ...(body === undefined
          ? {}
          : { body: isForm ? body : JSON.stringify(body) }),
        signal: controller.signal,
      });
      const raw = (await response.text()).replaceAll(key, "[REDACTED]");
      let parsed: unknown = raw;
      try {
        parsed = JSON.parse(raw) as unknown;
      } catch {
        /* Keep non-JSON answers as text. */
      }
      // The envelope `code` is the documented success signal, so a code other
      // than 200 rejects whatever the HTTP status says.
      if (!response.ok || isBachErrorBody(parsed)) {
        const { code, message } = isBachErrorBody(parsed)
          ? parsed
          : { code: undefined, message: raw.slice(0, 200) };
        throw new BachError(
          `Bach API error ${response.status}: ${message}`,
          response.status,
          parsed,
          code
        );
      }
      if (
        parsed === null ||
        typeof parsed !== "object" ||
        Array.isArray(parsed)
      ) {
        throw new BachError(
          "Bach API returned invalid JSON",
          response.status,
          parsed
        );
      }
      return parsed as T;
    } catch (error) {
      if (error instanceof BachError) throw error;
      if (signal?.aborted)
        throw new BachError("Bach request aborted by caller", 499);
      if (controller.signal.aborted)
        throw new BachError("Bach request timed out", 408);
      throw new BachError(
        `Bach request failed: ${(error instanceof Error ? error.message : String(error)).replaceAll(key, "[REDACTED]")}`,
        500
      );
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", relayAbort);
    }
  }

  return attachExamples({
    api: {
      vdr: {
        batchUpload: {
          // POST https://api-gen-na.bach.art/api/vdr/batch-upload/commit
          // Docs: https://www.bach.art/api/docs/upload_references
          commit: Object.assign(
            async (req: BachBatchUploadCommitRequest, signal?: AbortSignal) => {
              return request<BachBatchUploadCommitResponse>(
                "POST",
                "/batch-upload/commit",
                req.files || req.items ? uploadForm(req) : req,
                signal
              );
            },
            { schema: BachBatchUploadCommitRequestSchema }
          ),
          // GET https://api-gen-na.bach.art/api/vdr/batch-upload/status/{batchId}
          // Docs: https://www.bach.art/api/docs/upload_references
          status: async (batchId: string, signal?: AbortSignal) => {
            return request<BachBatchUploadStatusResponse>(
              "GET",
              `/batch-upload/status/${encodeURIComponent(batchId)}`,
              undefined,
              signal
            );
          },
        },
        video: {
          // POST https://api-gen-na.bach.art/api/vdr/video/v2
          // Docs: https://www.bach.art/api/docs/create_task
          v2: Object.assign(
            async (req: BachVideoV2Request, signal?: AbortSignal) => {
              return request<BachVideoTaskCreateResponse>(
                "POST",
                "/video/v2",
                req,
                signal
              );
            },
            {
              schema: BachVideoV2RequestSchema,
              // GET https://api-gen-na.bach.art/api/vdr/video/v2/{taskId}
              // Docs: https://www.bach.art/api/docs/query_task
              retrieve: async (taskId: string, signal?: AbortSignal) => {
                return request<BachVideoTaskResponse>(
                  "GET",
                  `/video/v2/${encodeURIComponent(taskId)}`,
                  undefined,
                  signal
                );
              },
            }
          ),
        },
      },
    },
  });
}
