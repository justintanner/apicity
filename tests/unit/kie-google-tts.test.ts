import { describe, expect, it } from "vitest";

import {
  type GoogleGemini25ProTtsRequest,
  type GoogleGemini31FlashTtsRequest,
  type GoogleGeminiTtsInput,
  type MediaGenerationRequest,
} from "@apicity/kie";
import {
  CreateTaskRequestSchema,
  GoogleGemini25ProTtsRequestSchema,
  GoogleGemini31FlashTtsRequestSchema,
  GoogleGeminiTtsAccentSchema,
  GoogleGeminiTtsDialogueTextMaxLength,
  GoogleGeminiTtsPaceSchema,
  GoogleGeminiTtsStyleSchema,
  GoogleGeminiTtsTemperatureContract,
  GoogleGeminiTtsVoiceNameSchema,
} from "@apicity/kie/zod";

import { modelInputSchemas } from "../../packages/provider/kie/src/model-schemas";

const MODELS = [
  "google/gemini-2-5-pro-tts",
  "google/gemini-3-1-flash-tts",
] as const;

const MAX_TEXT = "t".repeat(GoogleGeminiTtsDialogueTextMaxLength);

const BASE_INPUT = {
  speakers: [
    {
      speaker_id: "Speaker 1",
      voice_name: "Fenrir",
      accent: "British (RP)",
    },
  ],
  dialogue_turns: [
    {
      speaker_id: "Speaker 1",
      text: "Hello from the quiet valley.",
    },
  ],
} as const satisfies GoogleGeminiTtsInput;

const FULL_INPUT = {
  temperature: 1,
  scene: "A dark, crumbling dungeon...",
  sample_context: "Fantasy RPG style...",
  speakers: [
    {
      speaker_id: "Speaker 1",
      voice_name: "Fenrir",
      audio_profile: "A stern and weary gatekeeper",
      accent: "British (RP)",
      style: "Deadpan",
      pace: "Natural",
    },
    {
      speaker_id: "Speaker 2",
      voice_name: "Puck",
      audio_profile: "A determined and courageous traveler seeking answers.",
      accent: "American (Gen)",
      style: "Empathetic",
      pace: "Staccato",
    },
  ],
  dialogue_turns: [
    {
      speaker_id: "Speaker 1",
      text: "[shouting] Halt, traveler! The northern pass is sealed.",
    },
    {
      speaker_id: "Speaker 2",
      text: "[determination] I carry a message for the elder.",
    },
  ],
} as const satisfies GoogleGeminiTtsInput;

function expectAccepted(request: MediaGenerationRequest): void {
  const result = CreateTaskRequestSchema.safeParse(request);

  expect(result.success).toBe(true);
  if (!result.success) throw result.error;
  expect(result.data).toEqual(request);
}

describe("KIE Google Gemini TTS createTask contracts", () => {
  describe("accepted payloads", () => {
    it.each(MODELS)("accepts the minimal required payload for %s", (model) => {
      const request = {
        model,
        input: BASE_INPUT,
      } as MediaGenerationRequest;

      expectAccepted(request);
    });

    it.each(MODELS)("accepts the full documented example for %s", (model) => {
      const request = {
        model,
        callBackUrl: "https://your-domain.com/api/callback",
        input: FULL_INPUT,
      } as MediaGenerationRequest;

      expectAccepted(request);
    });

    it.each(MODELS)(
      "accepts temperature bounds and max dialogue text for %s",
      (model) => {
        for (const temperature of [
          GoogleGeminiTtsTemperatureContract.minimum,
          GoogleGeminiTtsTemperatureContract.default,
          GoogleGeminiTtsTemperatureContract.maximum,
        ]) {
          expectAccepted({
            model,
            input: {
              ...BASE_INPUT,
              temperature,
              dialogue_turns: [{ speaker_id: "Speaker 1", text: MAX_TEXT }],
            },
          } as MediaGenerationRequest);
        }
      }
    );

    it.each(GoogleGeminiTtsVoiceNameSchema.options)(
      "accepts voice_name %s on google/gemini-2-5-pro-tts",
      (voiceName) => {
        expectAccepted({
          model: "google/gemini-2-5-pro-tts",
          input: {
            speakers: [
              {
                speaker_id: "Speaker 1",
                voice_name: voiceName,
                accent: "Neutral",
              },
            ],
            dialogue_turns: BASE_INPUT.dialogue_turns,
          },
        } satisfies GoogleGemini25ProTtsRequest);
      }
    );

    it.each(GoogleGeminiTtsAccentSchema.options)(
      "accepts accent %s on google/gemini-3-1-flash-tts",
      (accent) => {
        expectAccepted({
          model: "google/gemini-3-1-flash-tts",
          input: {
            speakers: [
              {
                speaker_id: "Speaker 1",
                voice_name: "Zephyr",
                accent,
              },
            ],
            dialogue_turns: BASE_INPUT.dialogue_turns,
          },
        } satisfies GoogleGemini31FlashTtsRequest);
      }
    );

    it.each(GoogleGeminiTtsStyleSchema.options)("accepts style %s", (style) => {
      expectAccepted({
        model: "google/gemini-2-5-pro-tts",
        input: {
          speakers: [
            {
              speaker_id: "Speaker 1",
              voice_name: "Zephyr",
              accent: "Neutral",
              style,
            },
          ],
          dialogue_turns: BASE_INPUT.dialogue_turns,
        },
      } satisfies GoogleGemini25ProTtsRequest);
    });

    it.each(GoogleGeminiTtsPaceSchema.options)("accepts pace %s", (pace) => {
      expectAccepted({
        model: "google/gemini-3-1-flash-tts",
        input: {
          speakers: [
            {
              speaker_id: "Speaker 1",
              voice_name: "Zephyr",
              accent: "Neutral",
              pace,
            },
          ],
          dialogue_turns: BASE_INPUT.dialogue_turns,
        },
      } satisfies GoogleGemini31FlashTtsRequest);
    });
  });

  it("keeps documented temperature default in metadata without injecting parse output", () => {
    const proRequest = {
      model: "google/gemini-2-5-pro-tts",
      input: BASE_INPUT,
    } satisfies GoogleGemini25ProTtsRequest;
    const flashRequest = {
      model: "google/gemini-3-1-flash-tts",
      input: BASE_INPUT,
    } satisfies GoogleGemini31FlashTtsRequest;

    const parsedPro = GoogleGemini25ProTtsRequestSchema.parse(proRequest);
    const parsedFlash = GoogleGemini31FlashTtsRequestSchema.parse(flashRequest);

    expect(parsedPro.input).not.toHaveProperty("temperature");
    expect(parsedFlash.input).not.toHaveProperty("temperature");
    expect(parsedPro.input).not.toHaveProperty("scene");
    expect(parsedPro.input).not.toHaveProperty("sample_context");

    expect(
      modelInputSchemas["google/gemini-2-5-pro-tts"].fields.temperature.default
    ).toBe(GoogleGeminiTtsTemperatureContract.default);
    expect(
      modelInputSchemas["google/gemini-3-1-flash-tts"].fields.temperature
        .default
    ).toBe(GoogleGeminiTtsTemperatureContract.default);
  });
});
