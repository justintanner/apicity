import type {
  ElevenLabsSpeechToTextRealtimeConnection,
  ElevenLabsSpeechToTextRealtimeSessionOptions,
} from "./types";
import { ElevenLabsSpeechToTextRealtimeParamsSchema } from "./zod";

export interface ElevenLabsSpeechToTextRealtimeCredentials {
  apiKey: string;
  baseURL: string;
}

export function createSpeechToTextRealtimeEndpoints(
  credentials: ElevenLabsSpeechToTextRealtimeCredentials
) {
  // WS wss://api.elevenlabs.io/v1/speech-to-text/realtime
  // Docs: https://elevenlabs.io/docs/api-reference/speech-to-text/v-1-speech-to-text-realtime
  const realtime = Object.assign(
    async function realtime(
      options: ElevenLabsSpeechToTextRealtimeSessionOptions
    ): Promise<ElevenLabsSpeechToTextRealtimeConnection> {
      // Loaded on first use so the main entry point never imports `ws`.
      const { connectElevenLabsSpeechToTextRealtime } =
        await import("./realtime");
      return connectElevenLabsSpeechToTextRealtime({
        ...options,
        apiKey: credentials.apiKey,
        baseURL: credentials.baseURL,
      });
    },
    { schema: ElevenLabsSpeechToTextRealtimeParamsSchema }
  );

  return {
    ws: { v1: { speechToText: { realtime } } },
  };
}
