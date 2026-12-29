// How each package makes an error of an answer, in its own words.
//
// What a package says of an answer that is no success is a few lines in the
// middle of its request helper: which fields it reads, in what order, and
// what counts as a message. Those lines cannot be called by themselves, so
// they are written here once more, around the functions and the error class
// the package has for it, which come out of its closures.
//
// `failures.mjs` checks every maker against all recorded answers and writes
// the ones that explain them as data, which Rust runs. A maker gets
//
//   answer = { status, statusText, type, text, isJson, body, input }
//
// where `type` is the content type, `body` the JSON of a `text` that is
// JSON, and `input` what the caller gave: `{ positional, body }`. It gives
// the error, or `undefined` where the answer is a result after all.
import { visibleFrom } from "./lib/closures.mjs";
import { thrownBy } from "./lib/library.mjs";

// ---------------------------------------------------------------------------
// What packages take for the body of an answer that is no JSON
// ---------------------------------------------------------------------------

const orNull = ({ isJson, body }) => (isJson ? body : null);
const orText = ({ isJson, body, text }) => (isJson ? body : text);
const orTextOrNull = ({ isJson, body, text }) =>
  isJson ? body : text === "" ? null : text;

// ---------------------------------------------------------------------------
// The shared transport
// ---------------------------------------------------------------------------

/** transport.ts `parseError` of the transport the package calls `name`. */
const transport = (name) => (seen) => {
  const { errorClass, parseErrorBody } = visibleFrom(seen[name].postJson).cfg;
  return (answer) => {
    const body = orNull(answer);
    const { message, code } = parseErrorBody(answer.status, body, answer.text);
    return new errorClass(message, answer.status, body, code);
  };
};

const transports = (...names) => ({ failure: names.map(transport) });

// ---------------------------------------------------------------------------
// Packages with a request helper of their own
// ---------------------------------------------------------------------------

const agnes =
  ({ AgnesError, errorFields }) =>
  (answer) => {
    const { status, text } = answer;
    const body = orText(answer);
    const { code, message, type } = errorFields(body);
    return new AgnesError(
      `Agnes API error ${status}: ${message ?? text.slice(0, 200)}`,
      status,
      body,
      code,
      type
    );
  };

const bach =
  ({ BachError, isBachErrorBody }) =>
  (answer) => {
    const { status, text } = answer;
    const body = orText(answer);
    const { code, message } = isBachErrorBody(body)
      ? body
      : { message: text.slice(0, 200) };
    return new BachError(
      `Bach API error ${status}: ${message}`,
      status,
      body,
      code
    );
  };

const binance =
  ({ BinanceError, formatErrorMessage, errorCode }) =>
  (answer) => {
    const { status } = answer;
    const body = orNull(answer);
    const message = formatErrorMessage(status, body);
    return new BinanceError(message, status, body, errorCode(body));
  };

const dolthub =
  ({ DoltHubError, formatErrorMessage }) =>
  (answer) => {
    const body = orNull(answer);
    const message = formatErrorMessage(answer.status, body);
    return new DoltHubError(message, answer.status, body);
  };

const dolthubV2 =
  ({ v2Error }) =>
  (answer) =>
    v2Error(answer.status, orNull(answer));

const dropbox =
  ({ DropboxError, errorDetails, errorMessage }) =>
  (answer) => {
    const { status } = answer;
    const body = orTextOrNull(answer);
    const { errorSummary, error } = errorDetails(body);
    const message = errorMessage(status, body);
    return new DropboxError(message, status, body, errorSummary, error);
  };

/** `helper` is one of transport.ts, which the endpoint's module has. */
const elevenlabs = (helper) => (seen) => {
  const { ElevenLabsError, extractErrorCode, formatErrorMessage } = visibleFrom(
    seen[helper]
  );
  return (answer) => {
    const { status } = answer;
    const body = orNull(answer);
    const message = formatErrorMessage(status, body);
    return new ElevenLabsError(message, status, body, extractErrorCode(body));
  };
};

const endless =
  ({ EndlessError, isEndlessErrorBody }) =>
  (answer) => {
    const { status, text } = answer;
    const body = orText(answer);
    const known = isEndlessErrorBody(body) ? body : undefined;
    const code = known?.data?.code;
    return new EndlessError(
      `Endless API error ${status}: ${known?.message ?? text}`,
      status,
      body,
      typeof code === "string" ? code : undefined
    );
  };

const fal =
  ({ FalError, isFalApiErrorResponse }) =>
  (answer) => {
    const { status } = answer;
    const body = orNull(answer);
    if (isFalApiErrorResponse(body)) {
      const { message, type, request_id, docs_url } = body.error;
      return new FalError(message, status, type, request_id, docs_url, body);
    }
    return new FalError(
      `Fal API error: ${status}`,
      status,
      "server_error",
      undefined,
      undefined,
      body
    );
  };

const falStorage =
  ({ FalError }) =>
  ({ status }) =>
    new FalError(`Fal storage error: ${status}`, status, "server_error");

const firecrawl =
  ({ FirecrawlError, isFirecrawlErrorBody }) =>
  (answer) => {
    const { status, text } = answer;
    const body = orText(answer);
    const envelope = isFirecrawlErrorBody(body) ? body : undefined;
    return new FirecrawlError(
      `Firecrawl API error ${status}: ${envelope?.error ?? text.slice(0, 200)}`,
      status,
      body,
      typeof envelope?.code === "string" ? envelope.code : undefined
    );
  };

/** `httpError`, for a call that chose a model and for one that did not. */
const flow2api =
  (choiceOf) =>
  ({ Flow2ApiError, errorText, unknownModelKeyHint }) =>
  (answer) => {
    const { status, text } = answer;
    const body = orText(answer);
    const choice = choiceOf(answer.input);
    return new Flow2ApiError(
      `Flow2API error ${status}: ${errorText(body, text)}`,
      status,
      body,
      choice && text.includes("UNKNOWN_MODEL_KEY")
        ? unknownModelKeyHint(choice)
        : undefined
    );
  };

const flow2apiChoices = [
  () => undefined,
  ({ body }) => body,
  ({ body, positional }) => ({ ...body, model: positional.model }),
].map(flow2api);

/** An event of a stream, read like an answer with a status of its own. */
const flow2apiEvent = (makerOf) => (seen) => {
  const { eventStatus, isFlow2ApiErrorBody } = seen;
  const made = makerOf(seen);
  return (answer) =>
    isFlow2ApiErrorBody(answer.body)
      ? made({ ...answer, status: eventStatus(answer.body) })
      : undefined;
};

const freeMediaUpload =
  (bodyOf) =>
  ({ FreeMediaUploadError }) =>
  (answer) =>
    new FreeMediaUploadError(
      `Free API error: ${answer.status}`,
      answer.status,
      bodyOf(answer)
    );

const googleflow =
  ({ GoogleFlowError, formatErrorMessage, isGoogleFlowErrorBody }) =>
  (answer) => {
    const { status } = answer;
    const body = orNull(answer);
    const code =
      isGoogleFlowErrorBody(body) &&
      typeof body.error === "object" &&
      body.error !== null
        ? body.error.status
        : undefined;
    const message = formatErrorMessage(status, body);
    return new GoogleFlowError(message, status, body, code);
  };

const machgen =
  ({ MachGenError }) =>
  (answer) => {
    const { status } = answer;
    const body = orText(answer);
    const detail =
      body && typeof body === "object" && "detail" in body ? body.detail : body;
    const told = typeof detail === "string" ? detail : JSON.stringify(detail);
    return new MachGenError(
      `MachGen API error ${status}: ${told}`,
      status,
      body,
      detail
    );
  };

const nunchux =
  ({ NunchuxError, errorEnvelope }) =>
  (answer) => {
    const { status, text } = answer;
    const body = orText(answer);
    const { code, message } = errorEnvelope(body);
    return new NunchuxError(
      `Nunchux API error ${status}: ${message ?? text.slice(0, 200)}`,
      status,
      body,
      code
    );
  };

const omkar =
  ({ OmkarError, errorDetails }) =>
  (answer) => {
    const { status, text } = answer;
    const body = orText(answer);
    const { code, message } = errorDetails(body);
    return new OmkarError(
      `Omkar API error ${status}: ${message ?? code ?? text.slice(0, 200)}`,
      status,
      body,
      code
    );
  };

const openf1 =
  ({ OpenF1Error, formatErrorMessage }) =>
  (answer) => {
    const body = orTextOrNull(answer);
    const message = formatErrorMessage(answer.status, body);
    return new OpenF1Error(message, answer.status, body);
  };

/** `emptyOf` gives what the endpoint takes for the body of an empty answer. */
const openligadb =
  (emptyOf) =>
  ({ OpenLigaDBError, formatErrorMessage }) =>
  (answer) => {
    const { status, text } = answer;
    const body = text === "" ? emptyOf() : orText(answer);
    return new OpenLigaDBError(formatErrorMessage(status, body), status, body);
  };

/** Without the private values, which `readers/quo.rs` takes out after it. */
const quo =
  ({ QuoError, errorDetails }) =>
  (answer) => {
    const { status } = answer;
    const body = orTextOrNull(answer);
    const { code, message } = errorDetails(body);
    const told = message ? `: ${message}` : code ? `: ${code}` : "";
    return new QuoError(`Quo API error ${status}${told}`, status, body, code);
  };

const simplefunctions =
  ({ SimpleFunctionsError, formatErrorMessage }) =>
  (answer) => {
    const body = orNull(answer);
    const message = formatErrorMessage(answer.status, body);
    return new SimpleFunctionsError(message, answer.status, body);
  };

/** Reading the text after the JSON fails, except where there is no body. */
const telegram =
  ({ TelegramError, errorCode, errorMessage }) =>
  ({ status, isJson, body: json }) => {
    if (!isJson && status !== 304) {
      return new TelegramError(
        "Telegram request failed: TypeError: Body is unusable: " +
          "Body has already been read",
        500
      );
    }
    const body = isJson ? json : "";
    const message = errorMessage(status, body);
    return new TelegramError(message, status, body, errorCode(body));
  };

const thesportsdb =
  ({ TheSportsDBError, formatErrorMessage }) =>
  (answer) => {
    const body = orTextOrNull(answer);
    const message = formatErrorMessage(answer.status, body);
    return new TheSportsDBError(message, answer.status, body);
  };

const tiktokCreativeCenter =
  ({ TiktokCreativeCenterError }) =>
  (answer) => {
    const { status, text } = answer;
    return new TiktokCreativeCenterError(
      `TikTok Creative Center error ${status}: ${text.slice(0, 200)}`,
      status,
      orText(answer)
    );
  };

const wavespeed =
  ({ WaveSpeedError, errorEnvelope }) =>
  (answer) => {
    const { status, text } = answer;
    const body = orText(answer);
    const { code, message } = errorEnvelope(body);
    return new WaveSpeedError(
      `WaveSpeed API error ${status}: ${message ?? text.slice(0, 200)}`,
      status,
      body,
      code
    );
  };

const youtube =
  ({ YouTubeError, formatErrorMessage }) =>
  (answer) => {
    const body = orNull(answer);
    const message = formatErrorMessage(answer.status, body);
    return new YouTubeError(message, answer.status, body);
  };

const youtubeOEmbed =
  ({ YouTubeError }) =>
  (answer) =>
    new YouTubeError(
      `oEmbed request failed: ${answer.status}`,
      answer.status,
      orNull(answer)
    );

const zaicoding =
  ({ ZaiCodingError }) =>
  ({ status, statusText, isJson, body }) =>
    new ZaiCodingError(
      `HTTP ${status}: ${isJson ? JSON.stringify(body) : statusText}`,
      status,
      body
    );

// ---------------------------------------------------------------------------
// A failure inside HTTP 200
// ---------------------------------------------------------------------------

/** The error a failed answer would make, where `isFailure` says it is one. */
const told = (makerOf, isFailure) => (seen) => {
  const isOne = seen[isFailure];
  const made = makerOf(seen);
  return (answer) => (isOne(answer.body) ? made(answer) : undefined);
};

/** kie.ts `credit`: the usual error under a name of its own. */
const kieCredit = (seen) => {
  const { KieError } = seen;
  const usual = transport("transport")(seen);
  return (answer) => {
    const { status, body, code } = usual(answer);
    const message = `Failed to get credits: ${status}`;
    return new KieError(message, status, body, code);
  };
};

/** chat.ts: `withFallback` over functions that have the transport. */
const kieFallback = ({ fns }) =>
  transport("transport")(visibleFrom(fns.at(-1)));

/** The check a chat module has of its own. */
const kieChat = ({ throwIfKieErrorEnvelope }) => {
  const failureOf = thrownBy(throwIfKieErrorEnvelope);
  return ({ body }) => failureOf(body);
};

/** request.ts `throwIfKieEnvelope`, with what counts as a payload. */
const kiePayload = (hasPayload) => (seen) => {
  const { throwIfKieEnvelope } = visibleFrom(seen.kieRequest);
  const failureOf = thrownBy(throwIfKieEnvelope);
  return ({ body }) => failureOf(body, hasPayload);
};

/** request.ts `requireKieEnvelopeData`, with what the data must hold. */
const kieData = (hasData) => (seen) => {
  const { requireKieEnvelopeData } = visibleFrom(seen.kieRequest);
  const failureOf = thrownBy(requireKieEnvelopeData);
  return ({ body }) => failureOf(body, hasData);
};

/**
 * For each provider the makers its endpoints use. `failure` makes the error
 * of an answer that is no 2xx, `result` that of a 2xx answer in JSON and
 * `event` that of one event of a stream. An endpoint gets the first that
 * explains all its recorded answers, but for those named in `apart`, which
 * the endpoint's reader in Rust sees to.
 */
export const ERROR_MAKERS = {
  agnes: { failure: [agnes] },
  alibaba: transports("transport"),
  anthropic: transports("transport", "oauthTransport"),
  bach: { failure: [bach], result: [told(bach, "isBachErrorBody")] },
  binance: { failure: [binance] },
  dolthub: { failure: [dolthub, dolthubV2] },
  dropbox: { failure: [dropbox] },
  elevenlabs: {
    failure: ["makeJsonRequest", "makeMultipartBinaryRequest"].map(elevenlabs),
  },
  endless: { failure: [endless] },
  fal: { failure: [fal, falStorage] },
  firecrawl: {
    failure: [firecrawl],
    result: [told(firecrawl, "isFirecrawlErrorBody")],
  },
  fireworks: transports(
    "transport",
    "audioTransport",
    "audioBatchTransport",
    "modelsTransport"
  ),
  flow2api: {
    failure: flow2apiChoices,
    event: flow2apiChoices.map(flow2apiEvent),
  },
  "free-media-upload": {
    failure: [orNull, ({ text }) => text].map(freeMediaUpload),
  },
  google: transports("oauthTransport", "cloudCodeTransport"),
  googleflow: { failure: [googleflow] },
  kie: {
    failure: [
      transport("transport"),
      transport("uploadTransport"),
      kieCredit,
      kieFallback,
    ],
    result: [
      kieChat,
      kiePayload(({ type, content }) => {
        return type === "message" || Array.isArray(content);
      }),
      kiePayload(({ data }) => Array.isArray(data)),
      kieData(({ models }) => Array.isArray(models)),
      kieData((data) => typeof data.model === "string" && "openapi" in data),
      kieData((data) => "pricingDesc" in data),
      kieData(({ points }) => Array.isArray(points)),
    ],
  },
  kimicoding: transports("transport"),
  machgen: { failure: [machgen] },
  meta: transports("transport"),
  nunchux: { failure: [nunchux] },
  omkar: { failure: [omkar] },
  openai: transports("transport", "codexTransport"),
  openf1: { failure: [openf1] },
  openligadb: { failure: [() => null, () => []].map(openligadb) },
  quo: { failure: [quo], apart: ["-said"] },
  simplefunctions: { failure: [simplefunctions] },
  telegram: { failure: [telegram] },
  thesportsdb: { failure: [thesportsdb] },
  // `readers/tiktok.rs` keeps the ids JavaScript numbers cannot hold.
  "tiktok-creative-center": {
    failure: [tiktokCreativeCenter],
    apart: ["answer@refused-ids"],
  },
  wavespeed: { failure: [wavespeed] },
  x: transports("transport"),
  xai: transports(
    "transport",
    "managementTransport",
    "managementRootTransport"
  ),
  youtube: { failure: [youtube, youtubeOEmbed] },
  zaicoding: { failure: [zaicoding] },
};
