/**
 * Functions the packages offer and the CLI's catalog has no row for, other
 * than the streaming ones `extract.mjs` finds beside their endpoint. The
 * bindings have them. The CLI goes by the catalog and does not.
 *
 * A row says what a row of the catalog would, as the comment above the
 * function in the package does: its method, its place on the client, its URL
 * and the page that documents it. `takes` is what the function takes after
 * the parameters of its path: a `request`, or nothing. A function that
 * `isLocal` sends nothing and takes only a request; one that `onlyRefuses`
 * does not even give a result. `accessPath` is its place on the client where
 * that is not its dot path, and `deprecated` says what to call instead of it.
 */

const ELEVENLABS = {
  api: "https://api.elevenlabs.io",
  docs: "https://elevenlabs.io/docs/api-reference",
};

/** One row of ElevenLabs. */
const elevenlabs = (method, dotPath, url, page, takes) => ({
  method,
  dotPath,
  fullUrl: `${ELEVENLABS.api}${url}`,
  docsUrl: `${ELEVENLABS.docs}/${page}`,
  takes,
});

/** The provider bills a call, as it does those of the catalog like it. */
const billed = (row) => ({ ...row, isBilled: true });

/** The four functions that sign the URL of an object, for a storage host. */
const presigners = (host) =>
  ["DELETE", "GET", "HEAD", "PUT"].map((method) => ({
    method,
    dotPath: `presign.${method.toLowerCase()}Object`,
    fullUrl: `https://${host}/{bucket}/{key}`,
    docsUrl:
      "https://docs.aws.amazon.com/AmazonS3/latest/API/sigv4-query-string-auth.html",
    takes: "request",
    isLocal: true,
  }));

const ROWS = {
  b2: presigners("s3.{region}.backblazeb2.com"),
  fal: [
    {
      // Up to 0.34.5 it sent the DELETE of its namesake.
      method: "GET",
      dotPath: "v1.models.requests.payloads",
      accessPath: "get.v1.models.requests.payloads",
      fullUrl: "https://api.fal.ai/v1/models/requests/{param}/payloads",
      docsUrl: "https://docs.fal.ai",
      takes: "request",
      onlyRefuses: true,
      deprecated:
        "fal has no GET here, so this only raises an error and sends " +
        "nothing. To erase a request's stored input and output for good, " +
        "call `v1.models.requests.payloads`, which sends DELETE.",
    },
  ],
  fireworks: [
    billed({
      method: "WS",
      dotPath: "inference.v1.audio.transcriptions.streaming",
      fullUrl:
        "wss://audio-streaming.api.fireworks.ai/v1/audio/transcriptions/streaming",
      docsUrl: "https://docs.fireworks.ai/api-reference",
      takes: "request",
    }),
    {
      // The same request as `users.update`, by an older name.
      method: "PATCH",
      dotPath: "inference.v1.accounts.users.update.post",
      accessPath: "post.inference.v1.accounts.users.update.post",
      fullUrl:
        "https://api.fireworks.ai/v1/accounts/{accountId}/users/{userId}",
      docsUrl: "https://docs.fireworks.ai/api-reference",
      takes: "request",
    },
  ],
  kie: [
    billed({
      method: "POST",
      dotPath: "chat.completions",
      fullUrl: "https://api.kie.ai/gpt-5.5/v1/chat/completions",
      docsUrl: "https://docs.kie.ai/market/chat/gpt-5-5",
      takes: "request",
    }),
  ],
  // Of clients that other factories make: lib/providers.mjs.
  openligadb: [
    {
      method: "GET",
      dotPath: "createOpenLigaDBRequest",
      fullUrl: "https://api.openligadb.de/",
      docsUrl: "https://api.openligadb.de/swagger/index.html",
      takes: "request",
    },
  ],
  s3: presigners("s3.{region}.amazonaws.com"),
  x: [
    {
      method: "POST",
      dotPath: "createXOAuth.post.v2.oauth2.token",
      fullUrl: "https://api.x.com/2/oauth2/token",
      docsUrl:
        "https://docs.x.com/x-api/fundamentals/authentication/oauth-2-0/user-access-token",
      takes: "request",
    },
  ],
  xai: [
    billed({
      method: "WS",
      dotPath: "v1.realtime",
      accessPath: "ws.v1.realtime",
      fullUrl: "wss://api.x.ai/v1/realtime",
      docsUrl:
        "https://docs.x.ai/developers/model-capabilities/audio/speech-to-speech",
      takes: "request",
    }),
  ],
  elevenlabs: [
    elevenlabs(
      "GET",
      "v1.history.list",
      "/v1/history",
      "history/get-generated-items",
      "request"
    ),
    elevenlabs(
      "GET",
      "v1.history.get",
      "/v1/history/{historyItemId}",
      "history/get-history-item-by-id"
    ),
    elevenlabs(
      "DELETE",
      "v1.history.delete",
      "/v1/history/{historyItemId}",
      "history/delete"
    ),
    elevenlabs(
      "GET",
      "v1.history.audio",
      "/v1/history/{historyItemId}/audio",
      "history/get-audio-from-history-item"
    ),
    elevenlabs(
      "POST",
      "v1.history.download",
      "/v1/history/download",
      "history/download-history-items",
      "request"
    ),
    billed(
      elevenlabs(
        "POST",
        "v1.textToDialogue.withTimestamps",
        "/v1/text-to-dialogue/with-timestamps",
        "text-to-dialogue/convert-with-timestamps",
        "request"
      )
    ),
    billed(
      elevenlabs(
        "POST",
        "v1.textToDialogue.stream.withTimestamps",
        "/v1/text-to-dialogue/stream/with-timestamps",
        "text-to-dialogue/stream-with-timestamps",
        "request"
      )
    ),
    elevenlabs(
      "POST",
      "v1.voices.pvc.edit",
      "/v1/voices/pvc/{voiceId}",
      "voices/pvc/edit",
      "request"
    ),
    elevenlabs(
      "POST",
      "v1.voices.pvc.samples.add",
      "/v1/voices/pvc/{voiceId}/samples",
      "voices/pvc/samples/create",
      "request"
    ),
    elevenlabs(
      "GET",
      "v1.voices.pvc.samples.audio",
      "/v1/voices/pvc/{voiceId}/samples/{sampleId}/audio",
      "voices/pvc/samples/audio",
      "request"
    ),
    elevenlabs(
      "GET",
      "v1.voices.pvc.samples.speakers",
      "/v1/voices/pvc/{voiceId}/samples/{sampleId}/speakers",
      "voices/pvc/samples/speakers"
    ),
  ],
};

/** The shape `apicity describe` gives a function with a path to fill in. */
function shapeOf(provider, { method, dotPath, takes }, pathParams) {
  return {
    provider,
    method,
    dotPath,
    positional: pathParams.map((name) => ({
      placeholder: name,
      param: name,
      optional: false,
    })),
    fields: [],
    injected: [],
    derived: [],
    ...(takes === undefined && { body: "none" }),
  };
}

/** One row as `describeEndpoint` of the CLI describes a row of the catalog. */
function describe(provider, row) {
  const { method, dotPath, accessPath, fullUrl, docsUrl, deprecated } = row;
  const { isBilled = false, isLocal = false, onlyRefuses = false } = row;
  const inUrl = [...fullUrl.matchAll(/\{(\w+)\}/g)].map(([, name]) => name);
  const pathParams = isLocal || onlyRefuses ? [] : inUrl;
  return {
    provider,
    dotPath,
    ...(accessPath !== undefined && { accessPath }),
    method,
    fullUrl,
    docsUrl,
    pathParams,
    requestParams: [],
    paid: isBilled,
    gated: isBilled,
    gate: isBilled ? "cli" : "none",
    billing: isBilled ? "metered" : "free",
    ...(pathParams.length > 0 && {
      callShape: shapeOf(provider, row, pathParams),
    }),
    ...(isLocal && { isLocal }),
    ...(onlyRefuses && { onlyRefuses }),
    ...(deprecated !== undefined && { deprecated }),
  };
}

/** The unlisted functions of `provider`, described. */
export function unlistedOf(provider) {
  return (ROWS[provider] ?? []).map((row) => describe(provider, row));
}
