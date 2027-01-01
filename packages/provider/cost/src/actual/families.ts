import type { ProviderExchange } from "../types";
import type { Extracted, Extractor } from "./shared";
import {
  SUBMIT_PENDING,
  asFiniteNumber,
  framesOf,
  get,
  headerNumber,
  modelFrom,
  numberAt,
  pathOf,
  setNumber,
} from "./shared";
import {
  findUsage,
  readTokenUsage,
  readUsageMetadata,
  usageEvidence,
} from "./tokens";

const USD_PER_KIE_CREDIT = 0.005;
const XAI_TICKS_PER_USD = 1e10;
const MICROS_PER_USD = 1e6;

function blank(exchange: ProviderExchange): Extracted {
  return { usage: {}, evidence: [], model: modelFrom(exchange), warnings: [] };
}

function warn(out: Extracted, warning: string): void {
  (out.warnings ??= []).push(warning);
}

function settleBackgroundResponse(
  exchange: ProviderExchange,
  out: Extracted
): void {
  const status = framesOf(exchange.responseBody)
    .map((frame) => get(frame, "status") ?? get(frame, "response.status"))
    .filter((value) => typeof value === "string")
    .at(-1);
  if (status === "queued" || status === "in_progress") {
    out.settled = false;
    warn(out, SUBMIT_PENDING);
  }
}

const BILLED_TOOL_CALLS: ReadonlySet<string> = new Set([
  "web_search_call",
  "file_search_call",
  "code_interpreter_call",
  "image_generation_call",
]);

// Charges on top of the token rate, which a usage object does not price. Each
// one fails the derived figure closed: a token-only figure can understate by
// orders of magnitude (one web search call is 0.01 USD, far above its tokens).
function uncoveredChargeOf(
  exchange: ProviderExchange,
  usage: Record<string, unknown> | undefined
): string | undefined {
  for (const frame of framesOf(exchange.responseBody)) {
    const output = get(frame, "output") ?? get(frame, "response.output");
    if (!Array.isArray(output)) continue;
    for (const item of output) {
      const type = get(item, "type");
      if (typeof type === "string" && BILLED_TOOL_CALLS.has(type)) {
        return `this call used ${type}, whose per-call fee has no bundled rate`;
      }
    }
  }
  if (usage) {
    const serverTools = get(usage, "server_tool_use");
    const paidServerTool =
      numberAt(serverTools, "web_search_requests") ||
      numberAt(serverTools, "code_execution_requests");
    if (paidServerTool) {
      return "this call used a server tool, whose per-call fee has no bundled rate";
    }
    if (numberAt(usage, "num_server_side_tools_used")) {
      return "this call used a server-side tool, whose fee has no bundled rate";
    }
    if (usage.inference_geo === "us") {
      return "US-only inference bills a multiplier that is not bundled";
    }
    if (usage.speed === "fast") {
      return "fast mode bills rates that are not bundled";
    }
    for (const detailsPath of [
      "input_tokens_details.cache_write_tokens_details",
      "prompt_tokens_details.cache_write_tokens_details",
    ]) {
      const details = get(usage, detailsPath);
      if (details !== undefined && details !== null) {
        if (typeof details !== "object" || Array.isArray(details)) {
          return "openai: invalid cache_write_tokens_details; no figure is derived";
        }
        for (const [key, value] of Object.entries(
          details as Record<string, unknown>
        )) {
          if (value === undefined || value === null) continue;
          if (
            typeof value !== "number" ||
            !Number.isSafeInteger(value) ||
            value < 0
          ) {
            return "openai: invalid cache_write_tokens_details; no figure is derived";
          }
          if (key !== "ttl_30m_tokens" && value > 0) {
            return "openai: extended cache writes (12h/24h) are not bundled; the table stores the 30m write rate";
          }
        }
      }
    }
  }
  if (exchange.requestBody?.speed === "fast") {
    return "fast mode bills rates that are not bundled";
  }
  // xAI's documented US models are validated and repriced by deriveFromTokens.
  // Every other regional host still has no bundled uplift.
  if (
    /^https?:\/\/[a-z]{2}\.api\.(openai\.com|x\.ai)\//.test(exchange.url) &&
    !(
      exchange.provider === "xai" &&
      /^https:\/\/us\.api\.x\.ai\//.test(exchange.url)
    )
  ) {
    return "a regional endpoint bills an uplift that is not bundled";
  }
  return undefined;
}

function serviceTierOf(exchange: ProviderExchange): string | undefined {
  for (const frame of [...framesOf(exchange.responseBody)].reverse()) {
    for (const path of ["service_tier", "response.service_tier"]) {
      const value = get(frame, path);
      if (typeof value === "string") return value;
    }
    const nested = get(frame, "usage.service_tier");
    if (typeof nested === "string") return nested;
  }
  return undefined;
}

const tokenFamily: Extractor = (exchange) => {
  const out = blank(exchange);
  const found = findUsage(exchange.responseBody);
  if (found) readTokenUsage(found, out, exchange.provider === "anthropic");
  out.serviceTier = serviceTierOf(exchange);
  out.uncoveredCharge ??= uncoveredChargeOf(exchange, found?.usage);
  settleBackgroundResponse(exchange, out);
  return out;
};

const xai: Extractor = (exchange) => {
  const out = tokenFamily(exchange);
  const found = findUsage(exchange.responseBody);
  const ticks = found ? numberAt(found.usage, "cost_in_usd_ticks") : undefined;
  if (ticks !== undefined && found) {
    out.statedUsd = ticks / XAI_TICKS_PER_USD;
    out.evidence.push(usageEvidence(found, "cost_in_usd_ticks"));
  }
  const path = pathOf(exchange.url);
  if (/\/v1\/videos\//.test(path) && exchange.method === "GET") {
    const body = exchange.responseBody;
    setNumber(
      out,
      "seconds",
      numberAt(body, "video.duration"),
      "video.duration"
    );
    if (get(body, "status") === "pending") {
      out.settled = false;
      warn(out, SUBMIT_PENDING);
    }
  } else if (/\/v1\/videos\//.test(path) && exchange.method === "POST") {
    out.settled = false;
    warn(out, SUBMIT_PENDING);
  }
  return out;
};

// Words KIE's poll routes use for a task that is not over. Anything else is
// final, including a sync route's "成功" and each route's own failure wording.
const KIE_UNFINISHED =
  /^(pending|wait.*|queu.*|generating|running|processing|processing_validate|text_success|first_success)$/i;

// A poll's own answer to "is this task over", or undefined when the response is
// not a poll. Market routes report state. Older routes report successFlag: a
// number (0 generating, 1 success, 2 and 3 failed), except on Suno cover, where
// 2 is generating; or a word on the wav, mp4 and vocal-removal routes. Other
// Suno routes report status.
function kieTaskFinished(exchange: ProviderExchange): boolean | undefined {
  const body = exchange.responseBody;
  const state = get(body, "data.state");
  if (typeof state === "string") {
    return state === "success" || state === "fail" || state === "failed";
  }
  const flag = get(body, "data.successFlag");
  if (typeof flag === "number") {
    const isCover = /\/suno\/cover\//.test(pathOf(exchange.url));
    return flag !== 0 && !(isCover && flag === 2);
  }
  const word = flag ?? get(body, "data.status");
  return typeof word === "string" ? !KIE_UNFINISHED.test(word) : undefined;
}

const kie: Extractor = (exchange) => {
  const out = blank(exchange);
  const body = exchange.responseBody;
  const found = findUsage(body);
  if (found) readTokenUsage(found, out);
  readUsageMetadata(body, out);
  // A pass-through usage.cost_in_usd_ticks on the grok routes is xAI's figure,
  // not KIE's bill, so it is not read.
  const frames = framesOf(body);
  const chatCredits = frames
    .map((frame) => asFiniteNumber(get(frame, "credits_consumed")))
    .filter((value) => value !== undefined)
    .at(-1);
  if (chatCredits !== undefined) {
    setNumber(out, "credits", chatCredits, "credits_consumed");
    out.statedUsd = chatCredits * USD_PER_KIE_CREDIT;
  }
  const imageTool = (path: string) => numberAt(get(body, "tool_usage"), path);
  setNumber(
    out,
    "imageOutputTokens",
    imageTool("image_gen.output_tokens_details.image_tokens"),
    "tool_usage.image_gen.output_tokens_details.image_tokens"
  );
  setNumber(
    out,
    "imageInputTokens",
    imageTool("image_gen.input_tokens_details.image_tokens"),
    "tool_usage.image_gen.input_tokens_details.image_tokens"
  );

  const taskCredits = numberAt(body, "data.creditsConsumed");
  if (taskCredits !== undefined) {
    setNumber(out, "credits", taskCredits, "data.creditsConsumed");
    out.statedUsd = taskCredits * USD_PER_KIE_CREDIT;
  }
  const responseResultDuration = numberAt(
    body,
    "data.response.resultObject.duration"
  );
  if (responseResultDuration !== undefined && responseResultDuration > 0) {
    setNumber(
      out,
      "seconds",
      responseResultDuration,
      "data.response.resultObject.duration"
    );
  } else {
    const rawResultJson = get(body, "data.resultJson");
    if (typeof rawResultJson === "string" && rawResultJson.length > 0) {
      try {
        const parsed = JSON.parse(rawResultJson) as unknown;
        const resultDuration = numberAt(parsed, "resultObject.duration");
        if (resultDuration !== undefined && resultDuration > 0) {
          setNumber(
            out,
            "seconds",
            resultDuration,
            "data.resultJson.resultObject.duration"
          );
        }
      } catch {
        // Ignore non-JSON resultJson payloads.
      }
    }
  }
  const taskModel = get(body, "data.model");
  if (typeof taskModel === "string") out.model ??= taskModel;

  const finished = kieTaskFinished(exchange);
  if (finished !== undefined) {
    out.settled = finished;
    if (!finished) warn(out, SUBMIT_PENDING);
  } else if (
    exchange.method === "POST" &&
    get(body, "data.taskId") !== undefined
  ) {
    out.settled = false;
    warn(out, SUBMIT_PENDING);
  }
  return out;
};

const MACHGEN_RUNNING = new Set(["PENDING", "QUEUED", "RUNNING", "PROCESSING"]);

const machgen: Extractor = (exchange) => {
  const out = blank(exchange);
  const body = exchange.responseBody;
  const path = pathOf(exchange.url);
  // A response may name an alias of the model the caller sent, which stays the
  // pricing key.
  const model = get(body, "metadata.model");
  if (typeof model === "string") out.model ??= model;
  const billingMatch = /\/api\/v0\/tasks\/([^/]+)\/billing/.exec(path);
  if (billingMatch) {
    const taskId = get(body, "task_id");
    out.taskId =
      typeof taskId === "string" && taskId.length > 0
        ? taskId
        : billingMatch[1];
    // The receipt answers 409 until the task ends.
    if (exchange.status >= 400) {
      out.settled = false;
      out.stillPending = true;
      warn(out, SUBMIT_PENDING);
      return out;
    }
    const list = numberAt(body, "generation_cost_micros");
    const net = numberAt(body, "net_cost_micros");
    if (list !== undefined) {
      out.statedListUsd = list / MICROS_PER_USD;
      out.evidence.push("generation_cost_micros");
    }
    if (net !== undefined) {
      out.statedUsd = net / MICROS_PER_USD;
      out.evidence.push("net_cost_micros");
    }
    return out;
  }
  // -1 means the length follows the source clip, which this field does not say.
  const seconds = numberAt(body, "metadata.duration_secs");
  if (seconds !== undefined && seconds > 0) {
    setNumber(out, "seconds", seconds, "metadata.duration_secs");
  }
  if (/\/api\/v0\/upscale\/quote/.test(path)) {
    warn(out, "a quote states a price before the call; it is not a charge");
    return out;
  }
  if (/\/api\/v0\/generate/.test(path)) {
    const rawIds = get(body, "task_ids");
    if (Array.isArray(rawIds)) {
      const taskIds = rawIds.filter(
        (id): id is string => typeof id === "string" && id.length > 0
      );
      if (taskIds.length > 1) out.taskIds = taskIds;
    }
    out.settled = false;
    warn(out, SUBMIT_PENDING);
  } else {
    const taskMatch = /\/api\/v0\/tasks\/([^/]+)/.exec(path);
    if (taskMatch) {
      const taskId = get(body, "task_id");
      out.taskId =
        typeof taskId === "string" && taskId.length > 0 ? taskId : taskMatch[1];
      const status = get(body, "status");
      out.settled = typeof status === "string" && !MACHGEN_RUNNING.has(status);
      if (!out.settled) warn(out, SUBMIT_PENDING);
    }
  }
  return out;
};

const fal: Extractor = (exchange) => {
  const out = blank(exchange);
  const body = exchange.responseBody;
  const url = new URL(exchange.url, "https://fal.run");
  const isQueue = url.host === "queue.fal.run";
  // fal payloads name no model: the endpoint id on a submit is the pricing key.
  if (exchange.method === "POST") out.model = url.pathname.replace(/^\//, "");

  setNumber(
    out,
    "billableUnits",
    headerNumber(exchange, "x-fal-billable-units"),
    "header:x-fal-billable-units"
  );
  const found = findUsage(body);
  if (found) {
    readTokenUsage(found, out);
    const cost = numberAt(found.usage, "cost");
    if (cost !== undefined) {
      out.statedUsd = cost;
      out.evidence.push(usageEvidence(found, "cost"));
    }
  }
  for (const path of [
    "video.duration",
    "audio.duration",
    "audio_duration",
    "output_duration",
  ]) {
    const seconds = numberAt(body, path);
    if (seconds !== undefined && out.usage.seconds === undefined) {
      setNumber(out, "seconds", seconds, path);
    }
  }
  // A queue submit or status read says nothing about the bill. Only the
  // finished result carries the unit header.
  const finished = !isQueue || exchange.status === 200;
  const isStatusRead =
    isQueue && (url.pathname.endsWith("/status") || exchange.method === "POST");
  if (isStatusRead || !finished) {
    out.settled = false;
    warn(out, SUBMIT_PENDING);
  } else if (out.statedUsd === undefined) {
    warn(
      out,
      out.usage.billableUnits === undefined
        ? "no x-fal-billable-units header on this response"
        : "x-fal-billable-units is in fal's own unit, so no USD figure is derived"
    );
  }
  return out;
};

const elevenlabs: Extractor = (exchange) => {
  const out = blank(exchange);
  const body = exchange.responseBody;
  setNumber(
    out,
    "credits",
    headerNumber(exchange, "character-cost"),
    "header:character-cost"
  );
  // Inside a plan's quota this reads 0, which says no overage was billed, not
  // that the call was free, so 0 is not a stated charge.
  const fiat = headerNumber(exchange, "fiat-cost-before-overages");
  if (fiat !== undefined) {
    out.evidence.push("header:fiat-cost-before-overages");
    if (fiat > 0) {
      out.statedUsd = fiat;
    } else {
      warn(out, "fiat-cost-before-overages reads 0 inside a plan's quota");
    }
  }
  setNumber(
    out,
    "seconds",
    numberAt(body, "audio_duration_secs"),
    "audio_duration_secs"
  );
  // Conversation records report agent usage after the call.
  const metadata = get(body, "metadata");
  if (metadata !== undefined) {
    setNumber(out, "credits", numberAt(metadata, "cost"), "metadata.cost");
    setNumber(
      out,
      "seconds",
      numberAt(metadata, "call_duration_secs"),
      "metadata.call_duration_secs"
    );
    setNumber(
      out,
      "characters",
      numberAt(metadata, "charging.tts_usage.total_characters"),
      "metadata.charging.tts_usage.total_characters"
    );
  }
  if (out.usage.credits !== undefined && out.statedUsd === undefined) {
    warn(
      out,
      "character-cost is credits, whose USD value depends on the plan, so it is not a stated charge"
    );
  }
  return out;
};

// Firecrawl states an Alexandria answer's charge as data.creditsCost, the sum
// over its successful calls. Credits have no single USD value: a free-plan
// credit costs nothing, a paid plan's costs a share of its subscription.
const firecrawl: Extractor = (exchange) => {
  const out = blank(exchange);
  setNumber(
    out,
    "credits",
    numberAt(exchange.responseBody, "data.creditsCost"),
    "data.creditsCost"
  );
  if (out.usage.credits !== undefined) {
    warn(
      out,
      "data.creditsCost is Firecrawl credits, whose USD value depends on the plan, so it is not a stated charge"
    );
  }
  return out;
};

const alibaba: Extractor = (exchange) => {
  const out = tokenFamily(exchange);
  const usage = findUsage(exchange.responseBody)?.usage;
  if (usage) {
    setNumber(out, "seconds", numberAt(usage, "duration"), "usage.duration");
    setNumber(
      out,
      "images",
      numberAt(usage, "image_count"),
      "usage.image_count"
    );
    setNumber(
      out,
      "characters",
      numberAt(usage, "characters"),
      "usage.characters"
    );
  }
  const path = pathOf(exchange.url);
  if (/\/api\/v1\/tasks\//.test(path)) {
    const status = get(exchange.responseBody, "output.task_status");
    out.settled = status !== "PENDING" && status !== "RUNNING";
    if (!out.settled) warn(out, SUBMIT_PENDING);
  } else if (
    exchange.method === "POST" &&
    get(exchange.responseBody, "output.task_id") !== undefined &&
    usage === undefined
  ) {
    out.settled = false;
    warn(out, SUBMIT_PENDING);
  }
  return out;
};

const FIREWORKS_JOB_DONE: ReadonlySet<string> = new Set([
  "JOB_STATE_COMPLETED",
  "JOB_STATE_FAILED",
  "JOB_STATE_CANCELLED",
  "JOB_STATE_EXPIRED",
  "JOB_STATE_EARLY_STOPPED",
]);

const fireworks: Extractor = (exchange) => {
  const out = tokenFamily(exchange);
  if (out.usage.inputTokens === undefined) {
    setNumber(
      out,
      "inputTokens",
      headerNumber(exchange, "fireworks-prompt-tokens"),
      "header:fireworks-prompt-tokens"
    );
  } else if (
    exchange.responseHeaders["fireworks-prompt-tokens"] !== undefined
  ) {
    out.evidence.push("header:fireworks-prompt-tokens");
  }
  if (out.usage.cacheReadInputTokens === undefined) {
    setNumber(
      out,
      "cacheReadInputTokens",
      headerNumber(exchange, "fireworks-cached-prompt-tokens"),
      "header:fireworks-cached-prompt-tokens"
    );
  } else if (
    exchange.responseHeaders["fireworks-cached-prompt-tokens"] !== undefined
  ) {
    out.evidence.push("header:fireworks-cached-prompt-tokens");
  }
  const body = exchange.responseBody;
  const state = get(body, "state");
  if (
    typeof state === "string" &&
    state.startsWith("JOB_STATE_") &&
    !FIREWORKS_JOB_DONE.has(state)
  ) {
    out.settled = false;
    warn(out, SUBMIT_PENDING);
  }
  setNumber(
    out,
    "seconds",
    numberAt(body, "acceleratorSeconds"),
    "acceleratorSeconds"
  );
  if (out.usage.inputTokens === undefined) {
    setNumber(
      out,
      "inputTokens",
      numberAt(body, "jobProgress.inputTokens"),
      "jobProgress.inputTokens"
    );
    setNumber(
      out,
      "outputTokens",
      numberAt(body, "jobProgress.outputTokens"),
      "jobProgress.outputTokens"
    );
    setNumber(
      out,
      "cacheReadInputTokens",
      numberAt(body, "jobProgress.cachedInputTokenCount"),
      "jobProgress.cachedInputTokenCount"
    );
  }
  return out;
};

interface GoogleModalityCounts {
  seenImage: boolean;
  image: number;
  seenAudio: boolean;
  audio: number;
  text: number;
  present: boolean;
  unsupported: boolean;
}

function lastUsageMetadataList(
  frames: readonly unknown[],
  key: string
): unknown {
  let list: unknown;
  for (const frame of frames) {
    const next = get(frame, `usageMetadata.${key}`);
    if (next !== undefined) list = next;
  }
  return list;
}

function sumGoogleModalityTokens(list: unknown): GoogleModalityCounts {
  let seenImage = false;
  let image = 0;
  let seenAudio = false;
  let audio = 0;
  let text = 0;
  let present = false;
  let unsupported = false;
  if (!Array.isArray(list)) {
    return { seenImage, image, seenAudio, audio, text, present, unsupported };
  }
  for (const item of list) {
    if (typeof item !== "object" || item === null || !("modality" in item)) {
      continue;
    }
    const modality = (item as { modality?: unknown }).modality;
    const rawCount = (item as { tokenCount?: unknown }).tokenCount;
    const count =
      typeof rawCount === "number" && Number.isFinite(rawCount) && rawCount >= 0
        ? rawCount
        : undefined;
    if (modality === "TEXT") {
      if (count !== undefined) {
        present = true;
        text += count;
      }
      continue;
    }
    if (modality === "IMAGE" || modality === "AUDIO") {
      if (count === undefined) {
        unsupported = true;
        continue;
      }
      present = true;
      if (modality === "IMAGE") {
        seenImage = true;
        image += count;
      } else {
        seenAudio = true;
        audio += count;
      }
      continue;
    }
    unsupported = true;
  }
  return { seenImage, image, seenAudio, audio, text, present, unsupported };
}

function sumInteractionModalities(list: unknown): {
  text: number;
  image: number;
  audio: number;
  video: number;
  unsupported: boolean;
  present: boolean;
} {
  let text = 0;
  let image = 0;
  let audio = 0;
  let video = 0;
  let unsupported = false;
  let present = false;
  if (!Array.isArray(list)) {
    return { text, image, audio, video, unsupported, present };
  }
  for (const item of list) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    const count = asFiniteNumber(rec.tokens);
    if (count === undefined || count === 0) continue;
    present = true;
    const mod =
      typeof rec.modality === "string" ? rec.modality.toLowerCase() : "";
    if (mod === "text") text += count;
    else if (mod === "image") image += count;
    else if (mod === "audio") audio += count;
    else if (mod === "video") video += count;
    else unsupported = true;
  }
  return { text, image, audio, video, unsupported, present };
}

function readGoogleInteractionUsage(
  exchange: ProviderExchange,
  out: Extracted
): boolean {
  const found = findUsage(exchange.responseBody);
  if (!found) return false;
  const { usage } = found;
  const totalIn = asFiniteNumber(usage.total_input_tokens);
  const totalOut = asFiniteNumber(usage.total_output_tokens);
  const totalCached = asFiniteNumber(usage.total_cached_tokens);
  const totalThought = asFiniteNumber(usage.total_thought_tokens);
  const totalAll = asFiniteNumber(usage.total_tokens);
  if (
    totalIn === undefined &&
    totalOut === undefined &&
    totalThought === undefined
  ) {
    return false;
  }
  setNumber(
    out,
    "inputTokens",
    totalIn,
    usageEvidence(found, "total_input_tokens")
  );
  setNumber(
    out,
    "cacheReadInputTokens",
    totalCached,
    usageEvidence(found, "total_cached_tokens")
  );
  setNumber(
    out,
    "reasoningTokens",
    totalThought,
    usageEvidence(found, "total_thought_tokens")
  );
  const inMods = sumInteractionModalities(usage.input_tokens_by_modality);
  const outMods = sumInteractionModalities(usage.output_tokens_by_modality);
  const cachedMods = sumInteractionModalities(usage.cached_tokens_by_modality);
  if (inMods.unsupported || outMods.unsupported || cachedMods.unsupported) {
    out.uncoveredCharge =
      "google: unsupported Interactions usage modality is not bundled";
  }
  const outModSum =
    outMods.text + outMods.image + outMods.audio + outMods.video;
  const thoughtAdd =
    totalThought !== undefined &&
    totalOut !== undefined &&
    (outMods.present
      ? totalOut === outModSum
      : totalAll !== undefined &&
        totalIn !== undefined &&
        totalIn + totalOut + totalThought <= totalAll)
      ? totalThought
      : 0;
  if (totalOut !== undefined || totalThought !== undefined) {
    setNumber(
      out,
      "outputTokens",
      (totalOut ?? 0) + thoughtAdd,
      usageEvidence(found, "total_output_tokens")
    );
  }
  if (
    inMods.image > 0 ||
    inMods.audio > 0 ||
    inMods.video > 0 ||
    outMods.image > 0 ||
    outMods.audio > 0 ||
    outMods.video > 0 ||
    inMods.present ||
    outMods.present
  ) {
    out.usage.imageInputTokens = inMods.image;
    out.usage.audioInputTokens = inMods.audio;
    out.usage.videoInputTokens = inMods.video;
    if (outMods.image > 0) out.usage.imageOutputTokens = outMods.image;
    if (outMods.audio > 0) out.usage.audioOutputTokens = outMods.audio;
    out.usage.videoOutputTokens = outMods.video;
  }
  return true;
}

const google: Extractor = (exchange) => {
  const out = blank(exchange);
  const hasMetadata = readUsageMetadata(exchange.responseBody, out);
  if (!hasMetadata) {
    settleBackgroundResponse(exchange, out);
    readGoogleInteractionUsage(exchange, out);
  } else {
    const frames = framesOf(exchange.responseBody);
    const promptMods = sumGoogleModalityTokens(
      lastUsageMetadataList(frames, "promptTokensDetails")
    );
    const candidateMods = sumGoogleModalityTokens(
      lastUsageMetadataList(frames, "candidatesTokensDetails")
    );
    const cacheMods = sumGoogleModalityTokens(
      lastUsageMetadataList(frames, "cacheTokensDetails")
    );
    if (
      promptMods.unsupported ||
      candidateMods.unsupported ||
      cacheMods.unsupported
    ) {
      out.uncoveredCharge =
        "google: non-text usageMetadata modality rates are not bundled";
    } else {
      const cacheTotal = out.usage.cacheReadInputTokens ?? 0;
      const cacheAccounted =
        cacheTotal === 0 ||
        (cacheMods.present &&
          cacheMods.text + cacheMods.image + cacheMods.audio === cacheTotal);
      if (
        promptMods.seenImage ||
        candidateMods.seenImage ||
        cacheMods.seenImage
      ) {
        out.usage.imageInputTokens = promptMods.image;
        out.usage.imageOutputTokens = candidateMods.image;
        if (cacheMods.seenImage) {
          out.usage.cacheReadImageInputTokens = cacheMods.image;
        } else if (cacheAccounted) {
          out.usage.cacheReadImageInputTokens = 0;
        }
      }
      if (
        promptMods.seenAudio ||
        candidateMods.seenAudio ||
        cacheMods.seenAudio
      ) {
        out.usage.audioInputTokens = promptMods.audio;
        out.usage.audioOutputTokens = candidateMods.audio;
        if (cacheMods.seenAudio) {
          out.usage.cacheReadAudioInputTokens = cacheMods.audio;
        } else if (cacheAccounted) {
          out.usage.cacheReadAudioInputTokens = 0;
        }
      }
    }
  }
  setNumber(
    out,
    "characters",
    numberAt(exchange.responseBody, "totalBillableCharacters"),
    "totalBillableCharacters"
  );
  const fromPath = /\/models\/([^/:]+):/.exec(pathOf(exchange.url))?.[1];
  if (fromPath) out.model = fromPath;
  return out;
};

const wavespeed: Extractor = (exchange) => {
  const out = blank(exchange);
  const body = exchange.responseBody;
  const model = get(body, "data.model");
  if (typeof model === "string") out.model = model;
  const status = get(body, "data.status");
  if (status === "completed" || status === "failed") {
    out.settled = true;
  } else if (status !== undefined) {
    out.settled = false;
    warn(out, SUBMIT_PENDING);
  }
  if (get(body, "data.timings.inference") !== undefined) {
    out.evidence.push("data.timings.inference");
  }
  warn(
    out,
    "wavespeed states no charge in its responses; POST /api/v3/billings/search has it"
  );
  return out;
};

const nothingToRead =
  (why: string): Extractor =>
  (exchange) => {
    const out = blank(exchange);
    warn(out, why);
    return out;
  };

// Flat plans report usage but bill nothing per call.
const planFamily =
  (plan: string): Extractor =>
  (exchange) => {
    const out = tokenFamily(exchange);
    warn(out, `${plan} is a flat plan, so usage carries no per-call charge`);
    return out;
  };

const EXTRACTORS: Readonly<Record<string, Extractor>> = {
  alibaba,
  anthropic: tokenFamily,
  elevenlabs,
  fal,
  firecrawl,
  fireworks,
  google,
  kie,
  kimicoding: planFamily("the Kimi Code plan"),
  machgen,
  openai: tokenFamily,
  quo: nothingToRead(
    "quo states no charge in its response; one segment is the unit"
  ),
  s3: nothingToRead(
    "s3 states no charge in its response; one request is the unit"
  ),
  wavespeed,
  x: nothingToRead(
    "x states no charge in its response; one request or returned resource is the unit"
  ),
  xai,
  zaicoding: planFamily("the GLM Coding Plan"),
};

export function extractorFor(provider: string): Extractor {
  return (
    EXTRACTORS[provider] ??
    nothingToRead(`no billing fields are known for provider '${provider}'`)
  );
}
