/**
 * The WebSocket sessions of the packages, by the function that opens one: the
 * names `crates/apicity-core/src/session` knows them by. What a session does
 * is written there by hand, after `realtime.ts` of its package.
 */
const SESSIONS = {
  "alibaba apiWs.v1.inference": "alibaba-inference",
  "alibaba apiWs.v1.realtime": "alibaba-realtime",
  "alibaba apiWs.v1.live": "alibaba-live",
  "elevenlabs v1.speechToText.realtime": "elevenlabs-stt",
  "fal microsoft.maiTranscribe2Streaming.realtime": "fal-transcribe",
  "fireworks inference.v1.audio.transcriptions.streaming":
    "fireworks-transcription",
  "google google.cloud.aiplatform.v1.llmBidiService.bidiGenerateContent":
    "google-bidi",
  "openai v1.live.sessions": "openai-live",
  "xai v1.realtime": "xai-feed",
  "xai v1.stt": "xai-stt",
};

/** The session a `WS` endpoint opens; every one has to be known. */
export function sessionOf({ provider, dotPath }) {
  const session = SESSIONS[`${provider} ${dotPath}`];
  if (session !== undefined) return session;
  throw new Error(`no session is known for ${provider} ${dotPath}`);
}
