import { describe, it, expect } from "vitest";

import {
  zodToJsonSchema,
  type JsonSchema,
} from "../../packages/cli/src/schema";
import {
  AlibabaChatRequestSchema,
  AlibabaInferenceRunTaskRequestSchema,
  AlibabaInferenceContinueTaskRequestSchema,
  AlibabaLiveParamsSchema,
  AlibabaLiveSessionUpdateEventSchema,
  AlibabaQwenAsrStreamingModelSchema,
  AlibabaQwenAsrStreamingParametersSchema,
  AlibabaVideoSynthesisModelSchema,
  AlibabaVideoSynthesisRequestSchema,
  AlibabaImageGenerationRequestSchema,
  AlibabaQwenImageGenerationModelSchema,
  AlibabaQwenImageGenerationStableModelSchema,
  AlibabaQwenImageEditModelSchema,
  AlibabaQwenImageEditStableModelSchema,
  AlibabaQwenImageModelSchema,
  AlibabaQwenImageStableModelSchema,
  AlibabaQwenImageGenerationSlotsSchema,
  AlibabaQwenImageEditSlotsSchema,
  AlibabaMultimodalGenerationRequestSchema,
  AlibabaQwenAudioTtsModelSchema,
  AlibabaSpeechSynthesizerRequestSchema,
  AlibabaOptionsSchema,
} from "../../packages/provider/alibaba/src/zod";

// The Wan and Qwen model enums are open: each is `z.enum([...]).or(<alias>)`,
// so `.options` yields branch *schemas* rather than id strings. The enumerated
// ids are read back out of the JSON Schema `apicity describe` emits instead,
// the same way tests/unit/elevenlabs-zod.test.ts pins its opened enum.
function enumBranchOf(schema: unknown): unknown[] {
  const branches = zodToJsonSchema(schema).anyOf as JsonSchema[];
  expect(branches).toHaveLength(2);
  // The second branch is the hatch; without it the enum would be closed.
  expect(branches[1].type).toBe("string");
  expect(branches[1].pattern).toBeDefined();
  return branches[0].enum as unknown[];
}

// The alias branch of an opened schema, read back as a RegExp so a test can
// ask what the hatch actually accepts.
function hatchPatternOf(schema: unknown): RegExp {
  const branches = zodToJsonSchema(schema).anyOf as JsonSchema[];
  expect(branches).toHaveLength(2);
  const pattern = branches[1].pattern;
  expect(typeof pattern).toBe("string");
  return new RegExp(pattern as string);
}

interface NestedIssue {
  readonly path?: readonly PropertyKey[];
  readonly errors?: readonly (readonly NestedIssue[])[];
}

// Dotted paths of every leaf issue, descending into a failed union's branch
// `errors`. An over-max array aborts its branch (see "union error paths"), so
// those paths can reach the caller only nested inside one root invalid_union.
function issueLeafPaths(issues: readonly NestedIssue[] = []): string[] {
  return issues.flatMap((issue) =>
    issue.errors
      ? issueLeafPaths(issue.errors.flat())
      : [(issue.path ?? []).map(String).join(".")]
  );
}

describe("Alibaba Zod schema validation", () => {
  describe("null and undefined handling", () => {
    it("should reject null payload for chat", () => {
      const result = AlibabaChatRequestSchema.safeParse(null);
      expect(result.success).toBe(false);
      expect(result.error?.issues.length).toBeGreaterThan(0);
    });

    it("should reject undefined payload for chat", () => {
      const result = AlibabaChatRequestSchema.safeParse(undefined);
      expect(result.success).toBe(false);
      expect(result.error?.issues.length).toBeGreaterThan(0);
    });

    it("should reject array as payload for chat", () => {
      const result = AlibabaChatRequestSchema.safeParse([]);
      expect(result.success).toBe(false);
      expect(result.error?.issues.length).toBeGreaterThan(0);
    });

    it("should reject string as payload for chat", () => {
      const result = AlibabaChatRequestSchema.safeParse("string");
      expect(result.success).toBe(false);
      expect(result.error?.issues.length).toBeGreaterThan(0);
    });

    it("should reject number as payload for chat", () => {
      const result = AlibabaChatRequestSchema.safeParse(123);
      expect(result.success).toBe(false);
      expect(result.error?.issues.length).toBeGreaterThan(0);
    });
  });

  describe("AlibabaChatRequestSchema", () => {
    it("should accept minimal valid chat request", () => {
      const result = AlibabaChatRequestSchema.safeParse({
        model: "qwen-turbo",
        messages: [{ role: "user", content: "Hello" }],
      });
      expect(result.success).toBe(true);
    });

    it("should accept chat request with all optional fields", () => {
      const result = AlibabaChatRequestSchema.safeParse({
        model: "qwen-plus",
        messages: [
          { role: "system", content: "Be helpful" },
          { role: "user", content: [{ type: "text", text: "Hi" }] },
          {
            role: "assistant",
            content: "Hello!",
            tool_calls: [
              {
                id: "call_1",
                type: "function",
                function: { name: "get_weather", arguments: "{}" },
              },
            ],
          },
        ],
        temperature: 0.7,
        top_p: 0.9,
        max_tokens: 512,
        n: 1,
        stop: ["end"],
        stream: true,
        seed: 42,
        presence_penalty: 0.5,
        tools: [
          {
            type: "function",
            function: {
              name: "get_weather",
              description: "Get weather",
              parameters: { type: "object" },
            },
          },
        ],
        tool_choice: "auto",
        stream_options: { include_usage: true },
        response_format: { type: "json_object" },
        enable_search: true,
      });
      expect(result.success).toBe(true);
    });

    it("should reject chat request missing model", () => {
      const result = AlibabaChatRequestSchema.safeParse({
        messages: [{ role: "user", content: "Hello" }],
      });
      expect(result.success).toBe(false);
      expect(result.error?.issues.some((i) => i.path.includes("model"))).toBe(
        true
      );
    });

    it("should reject chat request missing messages", () => {
      const result = AlibabaChatRequestSchema.safeParse({
        model: "qwen-turbo",
      });
      expect(result.success).toBe(false);
      expect(
        result.error?.issues.some((i) => i.path.includes("messages"))
      ).toBe(true);
    });

    it("should reject invalid message role", () => {
      const result = AlibabaChatRequestSchema.safeParse({
        model: "qwen-turbo",
        messages: [{ role: "bot", content: "Hello" }],
      });
      expect(result.success).toBe(false);
      expect(result.error?.issues.length).toBeGreaterThan(0);
    });

    it("should reject invalid tool type", () => {
      const result = AlibabaChatRequestSchema.safeParse({
        model: "qwen-turbo",
        messages: [{ role: "user", content: "Hello" }],
        tools: [
          {
            type: "invalid",
            function: { name: "test" },
          },
        ],
      });
      expect(result.success).toBe(false);
      expect(result.error?.issues.length).toBeGreaterThan(0);
    });

    it("should reject invalid content part type", () => {
      const result = AlibabaChatRequestSchema.safeParse({
        model: "qwen-turbo",
        messages: [
          {
            role: "user",
            content: [{ type: "video", url: "http://example.com" }],
          },
        ],
      });
      expect(result.success).toBe(false);
      expect(result.error?.issues.length).toBeGreaterThan(0);
    });

    it("should accept image_url content part", () => {
      const result = AlibabaChatRequestSchema.safeParse({
        model: "qwen-vl",
        messages: [
          {
            role: "user",
            content: [
              {
                type: "image_url",
                image_url: {
                  url: "https://example.com/img.jpg",
                  detail: "high",
                },
              },
              { type: "text", text: "Describe this" },
            ],
          },
        ],
      });
      expect(result.success).toBe(true);
    });

    it("should reject string where number expected for temperature", () => {
      const result = AlibabaChatRequestSchema.safeParse({
        model: "qwen-turbo",
        messages: [{ role: "user", content: "Hello" }],
        temperature: "hot",
      });
      expect(result.success).toBe(false);
      expect(result.error?.issues.length).toBeGreaterThan(0);
    });

    it("should accept empty messages array", () => {
      const result = AlibabaChatRequestSchema.safeParse({
        model: "qwen-turbo",
        messages: [],
      });
      expect(result.success).toBe(true);
    });
  });

  describe("AlibabaVideoSynthesisRequestSchema", () => {
    it("should accept valid wan2.7-i2v request with first_frame", () => {
      const result = AlibabaVideoSynthesisRequestSchema.safeParse({
        model: "wan2.7-i2v",
        input: {
          prompt: "A cat playing",
          media: [{ type: "first_frame", url: "https://example.com/img.jpg" }],
        },
        parameters: {
          resolution: "720P",
          duration: 5,
          seed: 123,
        },
      });
      expect(result.success).toBe(true);
    });

    it("should accept valid wan2.7-videoedit request", () => {
      const result = AlibabaVideoSynthesisRequestSchema.safeParse({
        model: "wan2.7-videoedit",
        input: {
          prompt: "Make it blue",
          media: [
            { type: "video", url: "https://example.com/vid.mp4" },
            { type: "reference_image", url: "https://example.com/ref1.jpg" },
          ],
        },
        parameters: {
          ratio: "16:9",
          duration: 8,
          audio_setting: "auto",
        },
      });
      expect(result.success).toBe(true);
    });

    it("should apply the wan2.7-i2v media and parameter rules to its dated snapshot", () => {
      const model = "wan2.7-i2v-2026-04-25";
      expect(
        AlibabaVideoSynthesisRequestSchema.safeParse({
          model,
          input: {
            media: [
              { type: "first_clip", url: "https://example.com/clip.mp4" },
            ],
          },
          parameters: { duration: 15 },
        }).success
      ).toBe(true);
      for (const [input, parameters, rule] of [
        [
          { media: [{ type: "video", url: "https://example.com/vid.mp4" }] },
          undefined,
          "wan2.7-i2v only accepts media of type first_frame, last_frame, driving_audio, or first_clip",
        ],
        [
          {
            media: [
              { type: "first_clip", url: "https://example.com/clip.mp4" },
              { type: "first_frame", url: "https://example.com/img.jpg" },
            ],
          },
          undefined,
          "wan2.7-i2v does not accept first_clip combined with first_frame or last_frame",
        ],
        [
          {
            media: [{ type: "first_frame", url: "https://example.com/a.jpg" }],
          },
          { ratio: "16:9" },
          "ratio is not supported by wan2.7-i2v",
        ],
        [
          {
            media: [{ type: "first_frame", url: "https://example.com/a.jpg" }],
          },
          { resolution: "480P" },
          "480P resolution is not supported by wan2.7 video models",
        ],
      ] as const) {
        const result = AlibabaVideoSynthesisRequestSchema.safeParse({
          model,
          input,
          parameters,
        });
        expect(result.success).toBe(false);
        expect(result.error?.issues.map((i) => i.message)).toContain(rule);
      }
    });

    it("should enforce wan3.0 input, media combination, and parameter rules", () => {
      // Neither prompt nor media
      expect(
        AlibabaVideoSynthesisRequestSchema.safeParse({
          model: "wan3.0-video",
          input: {},
        }).success
      ).toBe(false);

      // Disallowed wan2.7-only media types
      for (const type of ["video", "driving_audio", "first_clip"] as const) {
        expect(
          AlibabaVideoSynthesisRequestSchema.safeParse({
            model: "wan3.0-video",
            input: { media: [{ type, url: "https://example.com/asset" }] },
          }).success
        ).toBe(false);
      }

      // first_frame / last_frame cannot mix with reference / file / link
      expect(
        AlibabaVideoSynthesisRequestSchema.safeParse({
          model: "wan3.0-video",
          input: {
            media: [
              { type: "first_frame", url: "https://example.com/a.jpg" },
              { type: "reference_audio", url: "https://example.com/a.mp3" },
            ],
          },
        }).success
      ).toBe(false);

      // last_frame requires first_frame on wan3.0
      expect(
        AlibabaVideoSynthesisRequestSchema.safeParse({
          model: "wan3.0-video-prime",
          input: {
            media: [{ type: "last_frame", url: "https://example.com/b.jpg" }],
          },
        }).success
      ).toBe(false);

      // file and link are mutually exclusive
      expect(
        AlibabaVideoSynthesisRequestSchema.safeParse({
          model: "wan3.0-video",
          input: {
            media: [
              { type: "file", url: "https://example.com/doc.pdf" },
              { type: "link", url: "https://example.com/article" },
            ],
          },
        }).success
      ).toBe(false);

      // file or link requires prompt_extend not to be false
      expect(
        AlibabaVideoSynthesisRequestSchema.safeParse({
          model: "wan3.0-video",
          input: {
            media: [{ type: "link", url: "https://example.com/article" }],
          },
          parameters: { prompt_extend: false },
        }).success
      ).toBe(false);

      // duration: 0 and audio_setting belong only to wan2.7
      expect(
        AlibabaVideoSynthesisRequestSchema.safeParse({
          model: "wan3.0-video",
          input: { prompt: "hi" },
          parameters: { duration: 0 },
        }).success
      ).toBe(false);
      expect(
        AlibabaVideoSynthesisRequestSchema.safeParse({
          model: "wan3.0-video",
          input: { prompt: "hi" },
          parameters: { audio_setting: "auto" },
        }).success
      ).toBe(false);

      // Per-type reference limits: > 10 images, > 5 videos, > 5 audios
      expect(
        AlibabaVideoSynthesisRequestSchema.safeParse({
          model: "wan3.0-video",
          input: {
            media: Array.from({ length: 11 }, (_, i) => ({
              type: "reference_image" as const,
              url: `https://example.com/${i}.jpg`,
            })),
          },
        }).success
      ).toBe(false);
      expect(
        AlibabaVideoSynthesisRequestSchema.safeParse({
          model: "wan3.0-video",
          input: {
            media: Array.from({ length: 6 }, (_, i) => ({
              type: "reference_video" as const,
              url: `https://example.com/${i}.mp4`,
            })),
          },
        }).success
      ).toBe(false);
      expect(
        AlibabaVideoSynthesisRequestSchema.safeParse({
          model: "wan3.0-video",
          input: {
            media: Array.from({ length: 6 }, (_, i) => ({
              type: "reference_audio" as const,
              url: `https://example.com/${i}.mp3`,
            })),
          },
        }).success
      ).toBe(false);

      // Rejects audio on wan2.7
      expect(
        AlibabaVideoSynthesisRequestSchema.safeParse({
          model: "wan2.7-i2v",
          input: {
            media: [{ type: "first_frame", url: "https://example.com/a.jpg" }],
          },
          parameters: { audio: true },
        }).success
      ).toBe(false);

      // The shared duration and prompt ceilings rose for happywan. Wan 3.0
      // keeps its own caps, and happywan-only parameters stay closed.
      expect(
        AlibabaVideoSynthesisRequestSchema.safeParse({
          model: "wan3.0-video",
          input: { prompt: "hi" },
          parameters: { duration: 31 },
        }).success
      ).toBe(false);
      expect(
        AlibabaVideoSynthesisRequestSchema.safeParse({
          model: "wan3.0-video",
          input: { prompt: "a".repeat(20001) },
        }).success
      ).toBe(false);
      expect(
        AlibabaVideoSynthesisRequestSchema.safeParse({
          model: "wan3.0-video",
          input: { prompt: "hi" },
          parameters: { reference_task_type: "auto" },
        }).success
      ).toBe(false);
    });

    it.each(["happywan", "happywan-prime", "happywan-prime-us"] as const)(
      "should enforce %s input, media combination, and parameter rules",
      (model) => {
        const parse = (value: unknown) =>
          AlibabaVideoSynthesisRequestSchema.safeParse(value);

        expect(
          parse({
            model,
            input: { prompt: "A red cube rotates" },
            parameters: {
              resolution: "480P",
              duration: 2,
              audio: true,
              return_last_frame: true,
              output_format: "mp4",
              reference_task_type: "auto",
            },
          }).success
        ).toBe(true);
        expect(
          parse({
            model,
            input: { prompt: "a".repeat(25000) },
            parameters: { duration: 45 },
          }).success
        ).toBe(true);
        expect(
          parse({
            model,
            input: { prompt: "hi" },
            parameters: { duration: -1 },
          }).success
        ).toBe(true);
        expect(
          parse({
            model,
            input: {
              media: [{ type: "last_frame", url: "https://example.com/b.jpg" }],
            },
          }).success
        ).toBe(true);
        expect(
          parse({
            model,
            input: {
              prompt: "hi",
              media: [
                { type: "first_frame", url: "https://example.com/a.jpg" },
              ],
            },
          }).success
        ).toBe(true);
        expect(
          parse({
            model,
            input: {
              prompt: "hi",
              media: [
                {
                  type: "reference_image",
                  url: "https://example.com/ref.png",
                },
              ],
            },
          }).success
        ).toBe(true);
        expect(
          parse({
            model,
            input: {
              prompt: "hi",
              media: [
                {
                  type: "reference_video",
                  url: "https://example.com/clip.mp4",
                },
              ],
            },
          }).success
        ).toBe(true);
        expect(
          parse({
            model,
            input: {
              media: Array.from({ length: 50 }, (_, i) => ({
                type: "reference_image" as const,
                url: `https://example.com/${i}.jpg`,
              })),
            },
          }).success
        ).toBe(true);

        expect(parse({ model, input: {} }).success).toBe(false);
        expect(
          parse({
            model,
            input: { prompt: "a".repeat(25001) },
          }).success
        ).toBe(false);
        for (const duration of [0, 1, 46]) {
          expect(
            parse({
              model,
              input: { prompt: "hi" },
              parameters: { duration },
            }).success
          ).toBe(false);
        }
        expect(
          parse({
            model,
            input: {
              media: [
                { type: "first_frame", url: "https://example.com/a.jpg" },
                { type: "reference_image", url: "https://example.com/r.png" },
              ],
            },
          }).success
        ).toBe(false);
        for (const type of [
          "file",
          "link",
          "video",
          "driving_audio",
        ] as const) {
          expect(
            parse({
              model,
              input: { media: [{ type, url: "https://example.com/asset" }] },
            }).success
          ).toBe(false);
        }
        expect(
          parse({
            model,
            input: { prompt: "hi" },
            parameters: { reference_task_type: "edit" },
          }).success
        ).toBe(false);
        expect(
          parse({
            model,
            input: {
              media: [
                {
                  type: "reference_video",
                  url: "https://example.com/clip.mp4",
                },
              ],
            },
            parameters: { reference_task_type: "edit", duration: 5 },
          }).success
        ).toBe(false);
        expect(
          parse({
            model,
            input: {
              media: [
                { type: "first_frame", url: "https://example.com/a.jpg" },
              ],
            },
            parameters: { reference_task_type: "extend" },
          }).success
        ).toBe(false);
        expect(
          parse({
            model,
            input: { prompt: "hi", negative_prompt: "blurry" },
          }).success
        ).toBe(false);
        expect(
          parse({
            model,
            input: { prompt: "hi" },
            parameters: { prompt_extend: true },
          }).success
        ).toBe(false);
        expect(
          parse({
            model,
            input: { prompt: "hi" },
            parameters: { seed: 1 },
          }).success
        ).toBe(false);
        expect(
          parse({
            model,
            input: { prompt: "hi" },
            parameters: { audio_setting: "auto" },
          }).success
        ).toBe(false);
        expect(
          parse({
            model,
            input: {
              media: Array.from({ length: 51 }, (_, i) => ({
                type: "reference_image" as const,
                url: `https://example.com/${i}.jpg`,
              })),
            },
          }).success
        ).toBe(false);

        // Alias ids stay open for the new optional fields.
        expect(
          parse({
            model: "wan3.0-i2v",
            input: { prompt: "hi" },
            parameters: { reference_task_type: "auto", output_format: "mov" },
          }).success
        ).toBe(true);

        // Shared HappyWan rules: sdr is the default dynamic range, hdr and
        // the UHD / DCI ratios need 4K, and extend keeps ratio adaptive.
        expect(
          parse({
            model,
            input: { prompt: "hi" },
            parameters: { resolution: "1080P", dynamic_range: "sdr" },
          }).success
        ).toBe(true);
        expect(
          parse({
            model,
            input: { prompt: "hi" },
            parameters: { resolution: "1080P", dynamic_range: "hdr" },
          }).success
        ).toBe(false);
        for (const ratio of ["UHD", "DCI"] as const) {
          expect(
            parse({
              model,
              input: { prompt: "hi" },
              parameters: { ratio },
            }).success
          ).toBe(false);
        }
        expect(
          parse({
            model,
            input: {
              media: [
                {
                  type: "reference_video",
                  url: "https://example.com/clip.mp4",
                },
              ],
            },
            parameters: { reference_task_type: "extend", ratio: "16:9" },
          }).success
        ).toBe(false);
        expect(
          parse({
            model,
            input: {
              media: [
                {
                  type: "reference_video",
                  url: "https://example.com/clip.mp4",
                },
              ],
            },
            parameters: { reference_task_type: "extend", ratio: "adaptive" },
          }).success
        ).toBe(true);
      }
    );

    it.each(["happywan-prime", "happywan-prime-us"] as const)(
      "should accept 4K, HDR, and the UHD / DCI ratios on %s",
      (model) => {
        const parse = (value: unknown) =>
          AlibabaVideoSynthesisRequestSchema.safeParse(value);
        const issueMessages = (value: unknown) => {
          const result = parse(value);
          return result.success
            ? []
            : result.error.issues.map((i) => i.message);
        };

        // Text-to-video at 4K, dynamic range omitted (sdr).
        expect(
          parse({
            model,
            input: { prompt: "A red cube rotates" },
            parameters: { resolution: "4K", duration: 2 },
          }).success
        ).toBe(true);
        for (const parameters of [
          { resolution: "4K", dynamic_range: "hdr" },
          { resolution: "4K", dynamic_range: "sdr", ratio: "UHD" },
          { resolution: "4K", dynamic_range: "hdr", ratio: "DCI" },
          { resolution: "4K", ratio: "9:16", output_format: "mp4" },
          // A 4K mov is ProRes 4444, or H.265 with a watermark.
          { resolution: "4K", output_format: "mov" },
          { resolution: "4K", output_format: "mov", watermark: true },
        ] as const) {
          expect(
            parse({
              model,
              input: { prompt: "hi" },
              parameters,
            }).success
          ).toBe(true);
        }
        // 4K reference-to-video keeps the standard ratios and UHD / DCI.
        expect(
          parse({
            model,
            input: {
              prompt: "hi",
              media: [
                { type: "reference_image", url: "https://example.com/r.png" },
              ],
            },
            parameters: { resolution: "4K", ratio: "DCI" },
          }).success
        ).toBe(true);
        // On image-to-video, UHD and DCI override the source image's ratio.
        for (const type of ["first_frame", "last_frame"] as const) {
          for (const ratio of ["16:9", "UHD", "DCI"] as const) {
            expect(
              issueMessages({
                model,
                input: {
                  prompt: "hi",
                  media: [{ type, url: "https://example.com/a.jpg" }],
                },
                parameters: { resolution: "4K", ratio },
              })
            ).toEqual([]);
          }
        }

        expect(
          issueMessages({
            model,
            input: { prompt: "hi" },
            parameters: { resolution: "720P", dynamic_range: "hdr" },
          })
        ).toEqual(["dynamic_range hdr requires resolution 4K"]);
        expect(
          issueMessages({
            model,
            input: { prompt: "hi" },
            parameters: { resolution: "1080P", ratio: "UHD" },
          })
        ).toEqual(["ratio UHD and DCI require resolution 4K"]);
        expect(
          parse({
            model,
            input: { prompt: "hi" },
            parameters: { resolution: "4K", dynamic_range: "bogus" },
          }).success
        ).toBe(false);
      }
    );

    it("should reject 4K and dynamic_range on every other listed model", () => {
      const parse = (value: unknown) =>
        AlibabaVideoSynthesisRequestSchema.safeParse(value);
      const issueMessages = (value: unknown) => {
        const result = parse(value);
        return result.success ? [] : result.error.issues.map((i) => i.message);
      };

      expect(
        issueMessages({
          model: "happywan",
          input: { prompt: "hi" },
          parameters: { resolution: "4K" },
        })
      ).toEqual([
        "4K resolution is only supported by happywan-prime and happywan-prime-us",
      ]);
      for (const model of [
        "wan3.0-video",
        "wan3.0-video-prime",
        "wan2.7-videoedit",
        "happyhorse-1.0-video-edit",
      ]) {
        const input =
          model === "wan3.0-video" || model === "wan3.0-video-prime"
            ? { prompt: "hi" }
            : {
                prompt: "hi",
                media: [{ type: "video", url: "https://example.com/v.mp4" }],
              };
        expect(
          issueMessages({ model, input, parameters: { resolution: "4K" } })
        ).toContain(
          "4K resolution is only supported by happywan-prime and happywan-prime-us"
        );
        expect(
          issueMessages({
            model,
            input,
            parameters: { dynamic_range: "sdr" },
          })
        ).toContain(
          "dynamic_range is only supported by happywan, happywan-prime, and happywan-prime-us"
        );
      }
      expect(
        issueMessages({
          model: "wan2.7-i2v",
          input: {
            media: [{ type: "first_frame", url: "https://example.com/a.jpg" }],
          },
          parameters: { resolution: "4K" },
        })
      ).toContain(
        "4K resolution is only supported by happywan-prime and happywan-prime-us"
      );

      // Alias ids stay open for 4K and dynamic_range.
      expect(
        parse({
          model: "wan3.1-video",
          input: { prompt: "hi" },
          parameters: { resolution: "4K", dynamic_range: "hdr" },
        }).success
      ).toBe(true);
    });

    it("should enforce happyhorse-1.0-video-edit input, media, and parameter rules", () => {
      const validVideo = {
        type: "video" as const,
        url: "https://example.com/clip.mp4",
      };
      const validRef = {
        type: "reference_image" as const,
        url: "https://example.com/style.png",
      };

      expect(
        AlibabaVideoSynthesisRequestSchema.safeParse({
          model: "happyhorse-1.0-video-edit",
          input: {
            prompt: "Make the cat wear the sweater from the reference image",
            media: [validVideo, validRef],
          },
          parameters: {
            resolution: "720P",
            watermark: false,
            audio_setting: "origin",
            seed: 42,
          },
        }).success
      ).toBe(true);

      // Missing or empty prompt rejected
      expect(
        AlibabaVideoSynthesisRequestSchema.safeParse({
          model: "happyhorse-1.0-video-edit",
          input: { media: [validVideo] },
        }).success
      ).toBe(false);
      expect(
        AlibabaVideoSynthesisRequestSchema.safeParse({
          model: "happyhorse-1.0-video-edit",
          input: { prompt: "", media: [validVideo] },
        }).success
      ).toBe(false);

      // Prompt > 5000 chars rejected
      expect(
        AlibabaVideoSynthesisRequestSchema.safeParse({
          model: "happyhorse-1.0-video-edit",
          input: { prompt: "a".repeat(5001), media: [validVideo] },
        }).success
      ).toBe(false);

      // Requires exactly 1 video and 0-5 reference_image entries
      expect(
        AlibabaVideoSynthesisRequestSchema.safeParse({
          model: "happyhorse-1.0-video-edit",
          input: { prompt: "hi" },
        }).success
      ).toBe(false);
      expect(
        AlibabaVideoSynthesisRequestSchema.safeParse({
          model: "happyhorse-1.0-video-edit",
          input: {
            prompt: "hi",
            media: [{ type: "first_frame", url: "https://example.com/a.jpg" }],
          },
        }).success
      ).toBe(false);
      expect(
        AlibabaVideoSynthesisRequestSchema.safeParse({
          model: "happyhorse-1.0-video-edit",
          input: {
            prompt: "hi",
            media: [validVideo, ...Array.from({ length: 6 }, () => validRef)],
          },
        }).success
      ).toBe(false);

      // Rejects 480P, ratio, duration, audio, prompt_extend, negative_prompt, and seed -1
      for (const patch of [
        { parameters: { resolution: "480P" as const } },
        { parameters: { ratio: "16:9" as const } },
        { parameters: { duration: 5 } },
        { parameters: { audio: true } },
        { parameters: { prompt_extend: true } },
        { parameters: { seed: -1 as const } },
      ]) {
        expect(
          AlibabaVideoSynthesisRequestSchema.safeParse({
            model: "happyhorse-1.0-video-edit",
            input: { prompt: "hi", media: [validVideo] },
            ...patch,
          }).success
        ).toBe(false);
      }
      expect(
        AlibabaVideoSynthesisRequestSchema.safeParse({
          model: "happyhorse-1.0-video-edit",
          input: {
            prompt: "hi",
            negative_prompt: "blurry",
            media: [validVideo],
          },
        }).success
      ).toBe(false);
    });
  });

  describe("AlibabaImageGenerationRequestSchema", () => {
    it("should accept valid image generation request", () => {
      const result = AlibabaImageGenerationRequestSchema.safeParse({
        model: "wan2.7-image-pro",
        input: {
          messages: [
            {
              role: "user",
              content: [{ text: "A beautiful landscape" }],
            },
          ],
        },
        parameters: {
          size: "2K",
          n: 4,
          seed: 42,
        },
      });
      expect(result.success).toBe(true);
    });

    it("should accept valid image generation request with custom size", () => {
      const result = AlibabaImageGenerationRequestSchema.safeParse({
        model: "wan2.7-image",
        input: {
          messages: [
            {
              role: "user",
              content: [
                { text: "A portrait" },
                { image: "https://example.com/ref.jpg" },
              ],
            },
          ],
        },
        parameters: {
          size: "1024*1024",
          n: 1,
          color_palette: [
            { hex: "#FF0000", ratio: "0.3" },
            { hex: "#00FF00", ratio: "0.3" },
            { hex: "#0000FF", ratio: "0.4" },
          ],
        },
      });
      expect(result.success).toBe(true);
    });

    it("should accept prompt extension and validate negative prompt bounds", () => {
      const valid = AlibabaImageGenerationRequestSchema.safeParse({
        model: "wan2.7-image-pro",
        input: {
          messages: [{ role: "user", content: [{ text: "A cat" }] }],
        },
        parameters: {
          negative_prompt: "blurry, low quality, watermark",
          prompt_extend: true,
        },
      });
      expect(valid.success).toBe(true);

      const tooLong = AlibabaImageGenerationRequestSchema.safeParse({
        model: "wan2.7-image-pro",
        input: {
          messages: [{ role: "user", content: [{ text: "A cat" }] }],
        },
        parameters: {
          negative_prompt: "x".repeat(501),
        },
      });
      expect(tooLong.success).toBe(false);
    });

    it("should reject image generation missing input", () => {
      const result = AlibabaImageGenerationRequestSchema.safeParse({
        model: "wan2.7-image-pro",
      });
      expect(result.success).toBe(false);
      expect(result.error?.issues.some((i) => i.path.includes("input"))).toBe(
        true
      );
    });

    it("should reject image generation with invalid model", () => {
      const result = AlibabaImageGenerationRequestSchema.safeParse({
        model: "invalid-model",
        input: {
          messages: [
            {
              role: "user",
              content: [{ text: "A landscape" }],
            },
          ],
        },
      });
      expect(result.success).toBe(false);
      expect(result.error?.issues.length).toBeGreaterThan(0);
    });

    it("should reject image generation with wrong message role", () => {
      const result = AlibabaImageGenerationRequestSchema.safeParse({
        model: "wan2.7-image",
        input: {
          messages: [
            {
              role: "assistant",
              content: [{ text: "A landscape" }],
            },
          ],
        },
      });
      expect(result.success).toBe(false);
      expect(result.error?.issues.length).toBeGreaterThan(0);
    });

    it("should reject image generation with more than one message", () => {
      const result = AlibabaImageGenerationRequestSchema.safeParse({
        model: "wan2.7-image",
        input: {
          messages: [
            { role: "user", content: [{ text: "A" }] },
            { role: "user", content: [{ text: "B" }] },
          ],
        },
      });
      expect(result.success).toBe(false);
      expect(result.error?.issues.length).toBeGreaterThan(0);
    });

    it("should reject n > 12", () => {
      const result = AlibabaImageGenerationRequestSchema.safeParse({
        model: "wan2.7-image",
        input: {
          messages: [{ role: "user", content: [{ text: "A landscape" }] }],
        },
        parameters: { n: 13 },
      });
      expect(result.success).toBe(false);
      expect(result.error?.issues.length).toBeGreaterThan(0);
    });

    it("should reject invalid size format", () => {
      const result = AlibabaImageGenerationRequestSchema.safeParse({
        model: "wan2.7-image",
        input: {
          messages: [{ role: "user", content: [{ text: "A landscape" }] }],
        },
        parameters: { size: "invalid" },
      });
      expect(result.success).toBe(false);
      expect(result.error?.issues.length).toBeGreaterThan(0);
    });

    it("should reject color palette with too few items", () => {
      const result = AlibabaImageGenerationRequestSchema.safeParse({
        model: "wan2.7-image",
        input: {
          messages: [{ role: "user", content: [{ text: "A landscape" }] }],
        },
        parameters: {
          color_palette: [{ hex: "#FF0000", ratio: "1.0" }],
        },
      });
      expect(result.success).toBe(false);
      expect(result.error?.issues.length).toBeGreaterThan(0);
    });

    it("should reject color palette with too many items", () => {
      const result = AlibabaImageGenerationRequestSchema.safeParse({
        model: "wan2.7-image",
        input: {
          messages: [{ role: "user", content: [{ text: "A landscape" }] }],
        },
        parameters: {
          color_palette: Array.from({ length: 11 }, (_, _i) => ({
            hex: "#FF0000",
            ratio: "0.1",
          })),
        },
      });
      expect(result.success).toBe(false);
      expect(result.error?.issues.length).toBeGreaterThan(0);
    });
  });

  describe("AlibabaMultimodalGenerationRequestSchema", () => {
    it("should expose qwen generation and edit slot limits", () => {
      expect(
        AlibabaQwenImageGenerationSlotsSchema.safeParse({
          text: ["Draw a lantern"],
          images: [],
        }).success
      ).toBe(true);
      expect(
        AlibabaQwenImageGenerationSlotsSchema.safeParse({
          text: ["Draw a lantern"],
          images: ["1", "2", "3", "4"],
        }).success
      ).toBe(false);
      expect(
        AlibabaQwenImageEditSlotsSchema.safeParse({
          text: ["Make it blue"],
          images: ["1"],
        }).success
      ).toBe(true);
      expect(
        AlibabaQwenImageEditSlotsSchema.safeParse({
          text: ["Make it blue"],
          images: [],
        }).success
      ).toBe(false);
      expect(
        AlibabaQwenImageEditSlotsSchema.safeParse({
          text: ["First", "Second"],
          images: ["1"],
        }).success
      ).toBe(false);
    });

    it("should accept dated qwen-image generation snapshot IDs", () => {
      const result = AlibabaMultimodalGenerationRequestSchema.safeParse({
        model: "qwen-image-2.0-pro-2026-03-03",
        input: {
          messages: [
            {
              role: "user",
              content: [{ text: "A cyberpunk storefront" }],
            },
          ],
        },
      });
      expect(result.success).toBe(true);
    });

    it("should accept valid qwen-image-edit request", () => {
      const result = AlibabaMultimodalGenerationRequestSchema.safeParse({
        model: "qwen-image-edit",
        input: {
          messages: [
            {
              role: "user",
              content: [
                { text: "Remove the background" },
                { image: "https://example.com/img.jpg" },
              ],
            },
          ],
        },
      });
      expect(result.success).toBe(true);
    });

    it.each(["qwen-image-2.0-pro", "qwen-image-edit"])(
      "should reject an empty messages array for %s",
      (model) => {
        const result = AlibabaMultimodalGenerationRequestSchema.safeParse({
          model,
          input: { messages: [] },
        });
        expect(result.success).toBe(false);
        expect(issueLeafPaths(result.error?.issues)).toEqual([
          "input.messages",
        ]);
      }
    );

    it("should reject more than 3 images in content", () => {
      const result = AlibabaMultimodalGenerationRequestSchema.safeParse({
        model: "qwen-image-2.0-pro",
        input: {
          messages: [
            {
              role: "user",
              content: [
                { text: "Make it blue" },
                { image: "https://example.com/img1.jpg" },
                { image: "https://example.com/img2.jpg" },
                { image: "https://example.com/img3.jpg" },
                { image: "https://example.com/img4.jpg" },
              ],
            },
          ],
        },
      });
      expect(result.success).toBe(false);
      expect(issueLeafPaths(result.error?.issues)).toContain(
        "input.messages.0.content"
      );
    });

    it("should reject more than 3 images for qwen-image-edit models", () => {
      const result = AlibabaMultimodalGenerationRequestSchema.safeParse({
        model: "qwen-image-edit-plus",
        input: {
          messages: [
            {
              role: "user",
              content: [
                { text: "Blend these references" },
                { image: "https://example.com/img1.jpg" },
                { image: "https://example.com/img2.jpg" },
                { image: "https://example.com/img3.jpg" },
                { image: "https://example.com/img4.jpg" },
              ],
            },
          ],
        },
      });
      expect(result.success).toBe(false);
      expect(issueLeafPaths(result.error?.issues)).toContain(
        "input.messages.0.content"
      );
    });

    it("should reject invalid model", () => {
      const result = AlibabaMultimodalGenerationRequestSchema.safeParse({
        model: "invalid-model",
        input: {
          messages: [
            {
              role: "user",
              content: [
                { text: "Hello" },
                { image: "https://example.com/img.jpg" },
              ],
            },
          ],
        },
      });
      expect(result.success).toBe(false);
      expect(result.error?.issues.length).toBeGreaterThan(0);
    });
  });

  // Opening the two Qwen enums forced z.discriminatedUnion("model", …) down to
  // a plain z.union, and the comment above
  // AlibabaMultimodalGenerationRequestSchema is otherwise the only description
  // of what that costs. These pin both halves of it so a future edit to the
  // aliases, the refinements, or the union itself cannot regress path
  // reporting silently.
  describe("union error paths", () => {
    // The documented boundary: a wrong-typed `input` is invalid_type on an
    // object, which is fatal, so no branch survives and the union collapses to
    // one pathless issue at the root — for a listed id as much as an aliased
    // one. Anything relying on `input.*` paths must not assume they appear.
    it.each([
      ["listed", "qwen-image-2.0"],
      ["aliased", "qwen-image-3.0"],
    ])(
      "collapses to a pathless invalid_union for a %s id whose input aborts",
      (_label, model) => {
        const result = AlibabaMultimodalGenerationRequestSchema.safeParse({
          model,
          input: "not-an-object",
        });
        expect(result.success).toBe(false);
        expect(result.error?.issues).toHaveLength(1);
        expect(result.error?.issues[0].code).toBe("invalid_union");
        expect(result.error?.issues[0].path).toEqual([]);
      }
    );

    // The same boundary from an over-max array: since zod 4.6.6 a container
    // longer than its `max` fails before any element is parsed, and that issue
    // aborts. Five parts break every branch's `max(4)`, so the union collapses
    // the same way, and the content path survives only in the branch errors.
    it.each([
      ["listed", "qwen-image-2.0"],
      ["aliased", "qwen-image-3.0"],
    ])(
      "collapses to a pathless invalid_union for a %s id over the content max",
      (_label, model) => {
        const result = AlibabaMultimodalGenerationRequestSchema.safeParse({
          model,
          input: {
            messages: [
              {
                role: "user",
                content: [
                  { text: "A koi pond" },
                  { image: "https://example.com/1.jpg" },
                  { image: "https://example.com/2.jpg" },
                  { image: "https://example.com/3.jpg" },
                  { image: "https://example.com/4.jpg" },
                ],
              },
            ],
          },
        });
        expect(result.success).toBe(false);
        expect(result.error?.issues).toHaveLength(1);
        expect(result.error?.issues[0].code).toBe("invalid_union");
        expect(result.error?.issues[0].path).toEqual([]);
        expect(issueLeafPaths(result.error?.issues)).toContain(
          "input.messages.0.content"
        );
      }
    );
  });

  // The Wan and Qwen model enums used to be closed, so an id upstream shipped
  // before this package caught up failed validation even though the API served
  // it. Each enum now carries a narrow per-family alias hatch. These pin the
  // three things a hatch has to do at once: keep every listed id valid, accept
  // a plausible unlisted id from the same family, and still reject near-miss
  // typos and ids belonging to another family.
  describe("model alias hatches", () => {
    const imageGenerationBase = {
      input: {
        messages: [{ role: "user", content: [{ text: "A koi pond" }] }],
      },
    };

    describe("AlibabaVideoSynthesisModelSchema", () => {
      it.each([
        "wan3.0-video",
        "wan3.0-video-prime",
        "wan2.7-i2v",
        "wan2.7-videoedit",
        "happyhorse-1.0-video-edit",
        "happywan",
        "happywan-prime",
        "happywan-prime-us",
      ])("accepts the listed id %j", (model) => {
        expect(AlibabaVideoSynthesisModelSchema.safeParse(model).success).toBe(
          true
        );
      });

      it.each(["wan3.0-i2v", "wan2.8-image-pro", "happyhorse-1.1-video-edit"])(
        "accepts the Wan or HappyHorse alias %j",
        (model) => {
          expect(
            AlibabaVideoSynthesisModelSchema.safeParse(model).success
          ).toBe(true);
        }
      );

      it.each([
        "wan2.7",
        "wan-2.7-i2v",
        "wan2.7-",
        "qwen-image-2.0",
        "happyhorse-1.0",
        "happyhorse-video-edit",
        "happy-horse-1.0-video-edit",
        "happywan-bogus",
        "happywan-us",
        "happywan-prime-eu",
      ])("rejects %j", (model) => {
        expect(AlibabaVideoSynthesisModelSchema.safeParse(model).success).toBe(
          false
        );
      });
    });

    describe("AlibabaImageGenerationRequestSchema.model", () => {
      it.each(["wan2.7-image-pro", "wan2.7-image"])(
        "accepts the listed id %j",
        (model) => {
          expect(
            AlibabaImageGenerationRequestSchema.safeParse({
              ...imageGenerationBase,
              model,
            }).success
          ).toBe(true);
        }
      );

      it.each(["wan2.8-image-pro", "wan3.0-image"])(
        "accepts the Wan alias %j",
        (model) => {
          expect(
            AlibabaImageGenerationRequestSchema.safeParse({
              ...imageGenerationBase,
              model,
            }).success
          ).toBe(true);
        }
      );

      it.each([
        "wan2.7",
        "wan-2.7-image",
        "wan2.7-",
        "qwen-image-2.0",
        "happyhorse-1.0-video-edit",
        "happyhorse-2.0-image",
      ])("rejects %j", (model) => {
        expect(
          AlibabaImageGenerationRequestSchema.safeParse({
            ...imageGenerationBase,
            model,
          }).success
        ).toBe(false);
      });
    });

    describe("AlibabaQwenImageGenerationModelSchema", () => {
      it.each([
        "qwen-image-2.0-pro",
        "qwen-image-2.0-pro-2026-03-03",
        "qwen-image-2.0",
        "qwen-image-2.0-2026-03-03",
      ])("accepts the listed id %j", (model) => {
        expect(
          AlibabaQwenImageGenerationModelSchema.safeParse(model).success
        ).toBe(true);
      });

      it.each(["qwen-image-3.0", "qwen-image-2.1-pro"])(
        "accepts the qwen-image alias %j",
        (model) => {
          expect(
            AlibabaQwenImageGenerationModelSchema.safeParse(model).success
          ).toBe(true);
        }
      );

      // `qwen-image-edit-max` is a real upstream id — just not a generation
      // one. Requiring a digit right after `qwen-image-` is what keeps the two
      // capability surfaces apart.
      it.each([
        "qwen-image-edit-max",
        "qwen-image",
        "qwen-image-pro",
        "wan2.7-image",
      ])("rejects %j", (model) => {
        expect(
          AlibabaQwenImageGenerationModelSchema.safeParse(model).success
        ).toBe(false);
      });
    });

    describe("AlibabaQwenImageEditModelSchema", () => {
      it.each([
        "qwen-image-edit-max",
        "qwen-image-edit-max-2026-01-16",
        "qwen-image-edit-plus",
        "qwen-image-edit-plus-2025-12-15",
        "qwen-image-edit-plus-2025-10-30",
        "qwen-image-edit",
      ])("accepts the listed id %j", (model) => {
        expect(AlibabaQwenImageEditModelSchema.safeParse(model).success).toBe(
          true
        );
      });

      it("accepts the qwen-image-edit alias qwen-image-edit-ultra", () => {
        expect(
          AlibabaQwenImageEditModelSchema.safeParse("qwen-image-edit-ultra")
            .success
        ).toBe(true);
      });

      it.each(["qwen-image-2.0", "qwen-image-editx", "qwen-image-edi"])(
        "rejects %j",
        (model) => {
          expect(AlibabaQwenImageEditModelSchema.safeParse(model).success).toBe(
            false
          );
        }
      );
    });

    // AlibabaQwenImageModelSchema is a union of the two enums above and has no
    // direct edit of its own — it opens purely as a consequence of them. Its
    // closed twin AlibabaQwenImageStableModelSchema is a union of the two
    // curated *stable* subsets and must stay closed for the same reason: an
    // alias there would readmit precisely the preview and dated-snapshot ids
    // those subsets exist to exclude.
    describe("union model schemas", () => {
      it.each(["qwen-image-3.0", "qwen-image-edit-ultra"])(
        "AlibabaQwenImageModelSchema opens transitively for %j",
        (model) => {
          expect(AlibabaQwenImageModelSchema.safeParse(model).success).toBe(
            true
          );
        }
      );

      it.each(["qwen-image-editx", "wan2.7-image"])(
        "AlibabaQwenImageModelSchema still rejects %j",
        (model) => {
          expect(AlibabaQwenImageModelSchema.safeParse(model).success).toBe(
            false
          );
        }
      );

      it.each([
        "qwen-image-2.0-pro",
        "qwen-image-2.0",
        "qwen-image-edit-max",
        "qwen-image-edit-plus",
        "qwen-image-edit",
      ])("AlibabaQwenImageStableModelSchema accepts %j", (model) => {
        expect(AlibabaQwenImageStableModelSchema.safeParse(model).success).toBe(
          true
        );
      });

      it.each([
        "qwen-image-3.0",
        "qwen-image-edit-ultra",
        "qwen-image-2.0-2026-03-03",
        "qwen-image-edit-plus-2025-12-15",
      ])("AlibabaQwenImageStableModelSchema still rejects %j", (model) => {
        expect(AlibabaQwenImageStableModelSchema.safeParse(model).success).toBe(
          false
        );
      });

      it.each(["qwen-image-3.0", "qwen-image-2.0-2026-03-03"])(
        "AlibabaQwenImageGenerationStableModelSchema still rejects %j",
        (model) => {
          expect(
            AlibabaQwenImageGenerationStableModelSchema.safeParse(model).success
          ).toBe(false);
        }
      );

      it.each(["qwen-image-edit-ultra", "qwen-image-edit-plus-2025-12-15"])(
        "AlibabaQwenImageEditStableModelSchema still rejects %j",
        (model) => {
          expect(
            AlibabaQwenImageEditStableModelSchema.safeParse(model).success
          ).toBe(false);
        }
      );
    });

    // Every listed id also matches its family's alias regex, so the enum branch
    // carries no validation weight — its only job is agent autocomplete in
    // `apicity describe`. Nothing else pins that, so a future "dead code"
    // cleanup could delete the enum branch and leave the suite green while
    // silently dropping every completion. These are that pin.
    describe("enum branches are autocomplete-only", () => {
      it("AlibabaImageGenerationRequestSchema.model: the alias alone accepts every listed id", () => {
        const modelSchema = AlibabaImageGenerationRequestSchema.shape.model;
        const hatch = hatchPatternOf(modelSchema);

        expect(enumBranchOf(modelSchema)).toEqual([
          "wan2.7-image-pro",
          "wan2.7-image",
        ]);
        for (const id of ["wan2.7-image-pro", "wan2.7-image"]) {
          expect(hatch.test(id)).toBe(true);
        }
      });
      it("AlibabaQwenAudioTtsModelSchema: lists 4, 3.1 plus and 3.1 flash alongside the family alias hatch", () => {
        const hatch = hatchPatternOf(AlibabaQwenAudioTtsModelSchema);

        expect(enumBranchOf(AlibabaQwenAudioTtsModelSchema)).toEqual([
          "qwen-audio-4-tts",
          "qwen-audio-3.1-tts-plus",
          "qwen-audio-3.1-tts-flash",
        ]);
        for (const id of [
          "qwen-audio-4-tts",
          "qwen-audio-3.1-tts-plus",
          "qwen-audio-3.1-tts-flash",
          "qwen-audio-3.0-tts-flash",
          "qwen-audio-3.1-tts-flash-2026-12-01",
        ]) {
          expect(hatch.test(id)).toBe(true);
          expect(AlibabaQwenAudioTtsModelSchema.safeParse(id).success).toBe(
            true
          );
        }
        expect(
          AlibabaSpeechSynthesizerRequestSchema.safeParse({
            model: "qwen-audio-3.1-tts-flash",
            input: { text: "Hello.", voice: "longanhuan_v3.1" },
          }).success
        ).toBe(true);
        for (const bad of ["cosyvoice-v3-flash", "qwen3-tts-flash", ""]) {
          expect(AlibabaQwenAudioTtsModelSchema.safeParse(bad).success).toBe(
            false
          );
        }
      });
      it("AlibabaSpeechSynthesizerRequestSchema: bounds the qwen-audio-4-tts fields without tying them to the model", () => {
        const parses = (
          fields: Record<string, unknown>,
          model = "qwen-audio-4-tts"
        ) =>
          AlibabaSpeechSynthesizerRequestSchema.safeParse({
            model,
            input: { text: "Hello.", voice: "longanhuan_v4", ...fields },
          }).success;

        const controls = {
          speaker_timbre: "qwen-audio-4-tts-apicity-a",
          speaker_prosody: "qwen-audio-4-tts-apicity-b",
          speech_mode: "similarity",
          duration: 12.5,
        };
        expect(parses({})).toBe(true);
        expect(parses(controls)).toBe(true);
        expect(parses(controls, "qwen-audio-3.1-tts-plus")).toBe(true);
        expect(parses({ speech_mode: "prosody" })).toBe(true);
        expect(parses({ duration: 0 })).toBe(true);
        expect(parses({ duration: 60 })).toBe(true);

        expect(parses({ speech_mode: "bogus" })).toBe(false);
        expect(parses({ duration: -1 })).toBe(false);
        expect(parses({ duration: 60.5 })).toBe(false);
        expect(parses({ speaker_timbre: "" })).toBe(false);

        // A refinement would make these throw for callers who derive schemas.
        expect(() =>
          AlibabaSpeechSynthesizerRequestSchema.pick({ model: true })
        ).not.toThrow();
        expect(() =>
          AlibabaSpeechSynthesizerRequestSchema.shape.input.partial()
        ).not.toThrow();
      });
      it("AlibabaSpeechSynthesizerRequestSchema: accepts optional enable_llm_tn boolean without a default", () => {
        const parse = (
          fields: Record<string, unknown>,
          model = "qwen-audio-3.1-tts-plus"
        ) =>
          AlibabaSpeechSynthesizerRequestSchema.safeParse({
            model,
            input: { text: "Hello.", voice: "longanhuan_v3.1", ...fields },
          });

        const withTrue = parse({ enable_llm_tn: true });
        expect(withTrue.success).toBe(true);
        if (withTrue.success) {
          expect(withTrue.data.input.enable_llm_tn).toBe(true);
        }

        const withFalse = parse({ enable_llm_tn: false });
        expect(withFalse.success).toBe(true);
        if (withFalse.success) {
          expect(withFalse.data.input.enable_llm_tn).toBe(false);
        }

        const omitted = parse({});
        expect(omitted.success).toBe(true);
        if (omitted.success) {
          expect(omitted.data.input.enable_llm_tn).toBeUndefined();
          expect("enable_llm_tn" in omitted.data.input).toBe(false);
        }

        expect(
          parse({ enable_llm_tn: false }, "qwen-audio-4-tts").success
        ).toBe(true);
        expect(parse({ enable_llm_tn: "true" }).success).toBe(false);
        expect(parse({ enable_llm_tn: "false" }).success).toBe(false);

        const desc =
          AlibabaSpeechSynthesizerRequestSchema.shape.input.shape.enable_llm_tn
            .description;
        expect(desc).toContain("default true");
        expect(desc).toContain("false");
      });
    });
  });

  describe("AlibabaOptionsSchema", () => {
    it("should accept minimal valid options", () => {
      const result = AlibabaOptionsSchema.safeParse({
        apiKey: "sk-test",
      });
      expect(result.success).toBe(true);
    });

    it("should reject empty apiKey", () => {
      const result = AlibabaOptionsSchema.safeParse({
        apiKey: "",
      });
      expect(result.success).toBe(false);
      expect(result.error?.issues.length).toBeGreaterThan(0);
    });

    it("should accept options with baseURL", () => {
      const result = AlibabaOptionsSchema.safeParse({
        apiKey: "sk-test",
        baseURL: "https://api.example.com",
        timeout: 30000,
      });
      expect(result.success).toBe(true);
    });

    it("should reject invalid baseURL", () => {
      const result = AlibabaOptionsSchema.safeParse({
        apiKey: "sk-test",
        baseURL: "not-a-url",
      });
      expect(result.success).toBe(false);
      expect(result.error?.issues.length).toBeGreaterThan(0);
    });

    it("should reject negative timeout", () => {
      const result = AlibabaOptionsSchema.safeParse({
        apiKey: "sk-test",
        timeout: -1,
      });
      expect(result.success).toBe(false);
      expect(result.error?.issues.length).toBeGreaterThan(0);
    });
  });
});

describe("Qwen Audio 4 streaming speech recognition", () => {
  const model = "qwen-audio-4-asr-streaming";
  const header = { action: "run-task", task_id: "asr", streaming: "duplex" };
  const audio = { format: "pcm", sample_rate: 44100 };
  const payload = {
    task_group: "audio",
    task: "asr",
    function: "recognition",
    model,
    parameters: audio,
    input: {},
  };
  const accepts = (overrides: Record<string, unknown>) =>
    AlibabaQwenAsrStreamingParametersSchema.safeParse({
      ...audio,
      ...overrides,
    }).success;

  it("lists the GA id and confines aliases to the streaming family", () => {
    expect(AlibabaQwenAsrStreamingModelSchema.options[0].options).toEqual([
      model,
    ]);
    for (const id of [
      model,
      model + "-2026-12-30",
      "qwen-audio-3.1-asr-flash-streaming",
    ]) {
      expect(AlibabaQwenAsrStreamingModelSchema.safeParse(id).success).toBe(
        true
      );
    }
    for (const id of [
      "qwen-audio-4-asr",
      "qwen-audio-3.1-asr-flash-message",
      "qwen-audio-4-asr-streaming-preview",
      "fun-asr-realtime",
    ]) {
      expect(AlibabaQwenAsrStreamingModelSchema.safeParse(id).success).toBe(
        false
      );
    }
    expect(
      AlibabaInferenceRunTaskRequestSchema.parse({ header, payload })
    ).toEqual({ header, payload });
    expect(
      AlibabaInferenceRunTaskRequestSchema.safeParse({
        header,
        payload: { ...payload, model: "qwen-audio-3.1-asr-flash-message" },
      }).success
    ).toBe(false);
  });

  it("preserves the streaming options and validates both audio and segmentation bounds", () => {
    const parameters = {
      ...audio,
      keep_dialect: true,
      max_sentence_silence: 200,
      multi_threshold_mode_enabled: true,
      speech_noise_threshold: -1,
      vocabulary_id: "meeting",
      vocabulary: { project: 1, Apicity: 50, agenda: 5 },
      language_hints: ["en", "zh"],
      heartbeat: true,
      special_word_filter: "{}",
      intermediate_result_enabled: true,
      disfluency_removal_enabled: true,
      smooth_level: 4,
    };
    expect(AlibabaQwenAsrStreamingParametersSchema.parse(parameters)).toEqual(
      parameters
    );
    for (const format of ["pcm", "wav", "mp3", "opus", "speex", "aac", "amr"]) {
      expect(
        accepts({
          format,
          sample_rate: 8000,
          max_sentence_silence: 6000,
          speech_noise_threshold: 1,
        })
      ).toBe(true);
    }
    for (const fields of [
      { format: undefined },
      { format: "flac" },
      { sample_rate: undefined },
      { sample_rate: 0 },
      { sample_rate: 1.5 },
      { max_sentence_silence: 199 },
      { max_sentence_silence: 6001 },
      { speech_noise_threshold: -1.1 },
      { speech_noise_threshold: 1.1 },
      { vocabulary: { word: 6 } },
      { vocabulary: { word: 2.5 } },
      {
        vocabulary: Object.fromEntries(
          Array.from({ length: 51 }, (_, i) => [`word${i}`, 50])
        ),
      },
      { smooth_level: 5 },
      { smooth_level: 1.5 },
    ])
      expect(accepts(fields), JSON.stringify(fields)).toBe(false);
  });

  it("checks incompatible speaker and refinement settings only when enabled", () => {
    const refine = { disfluency_removal_enabled: true };
    expect(accepts({ speaker_diarization_enabled: true })).toBe(true);
    expect(accepts({ ...refine, speaker_diarization_enabled: true })).toBe(
      false
    );
    expect(accepts({ ...refine, smooth_prompt: "Keep names." })).toBe(true);
    expect(accepts({ ...refine, smooth_level: 1, smooth_prompt: " " })).toBe(
      true
    );
    expect(
      accepts({ ...refine, smooth_level: 1, smooth_prompt: "Keep names." })
    ).toBe(false);
    expect(accepts({ smooth_level: 1, smooth_prompt: "Keep names." })).toBe(
      true
    );
  });

  it("pairs roles with content types on run-task and continue-task", () => {
    const context = [
      { role: "user", content: [{ type: "input_text", text: "Apicity" }] },
      { role: "assistant", content: [{ type: "text", text: "Meeting notes" }] },
    ];
    for (const turns of [
      context,
      [{ ...context[0], role: "assistant" }],
      [{ ...context[1], role: "user" }],
    ]) {
      const input = { context: turns };
      expect(
        AlibabaInferenceRunTaskRequestSchema.safeParse({
          header,
          payload: { ...payload, input },
        }).success
      ).toBe(turns === context);
      expect(
        AlibabaInferenceContinueTaskRequestSchema.safeParse({
          header: { ...header, action: "continue-task" },
          payload: { input },
        }).success
      ).toBe(turns === context);
    }
  });
});

describe("Qwen-Audio-Live session", () => {
  const issuesOf = (
    session: Record<string, unknown>,
    event: Record<string, unknown> = {}
  ) => {
    const parsed = AlibabaLiveSessionUpdateEventSchema.safeParse({
      type: "session.update",
      event_id: "evt_update",
      session: { delegation: { type: "none" }, ...session },
      ...event,
    });
    return parsed.success
      ? []
      : parsed.error.issues.map((issue) => issue.path.join("."));
  };

  it("lists qwen-audio-4-live, accepts later Live ids and refuses the other Qwen-Audio families", () => {
    const accepts = (model: string) =>
      AlibabaLiveParamsSchema.safeParse({ model }).success;
    for (const model of [
      "qwen-audio-4-live",
      "qwen-audio-4.1-live",
      "qwen-audio-5-live-flash",
      "qwen-audio-10-live-2027-06-01",
    ]) {
      expect(accepts(model)).toBe(true);
    }
    for (const model of [
      // Shares the socket, with other session fields.
      "qwen-audio-3.1-live",
      "qwen-audio-3.0-realtime-plus",
      "qwen-audio-4-asr",
      "qwen-audio-4-lives",
      "alpha",
      "",
    ]) {
      expect(accepts(model)).toBe(false);
    }
    expect(JSON.stringify(zodToJsonSchema(AlibabaLiveParamsSchema))).toContain(
      "qwen-audio-4-live"
    );
  });

  it("requires an event_id of up to 128 characters and a delegation type", () => {
    expect(issuesOf({})).toEqual([]);
    expect(issuesOf({}, { event_id: "e".repeat(128) })).toEqual([]);
    for (const event_id of [undefined, "", "e".repeat(129)]) {
      expect(issuesOf({}, { event_id })).toEqual(["event_id"]);
    }
    expect(issuesOf({ delegation: undefined })).toEqual(["session.delegation"]);
    expect(issuesOf({ delegation: { type: "responses" } })).toEqual([
      "session.delegation.responses",
    ]);
    expect(
      issuesOf({
        delegation: {
          type: "responses",
          responses: {
            model: "qwen4-max",
            tools: [
              { type: "web_search", search_context_size: "low" },
              { type: "function", name: "lookup_stock" },
            ],
          },
        },
      })
    ).toEqual([]);
  });

  it("accepts a full first configuration and checks each documented bound", () => {
    expect(
      issuesOf({
        model: "beta",
        voice: "zhixia",
        instructions: "",
        modalities: ["audio", "text"],
        input: [
          {
            type: "message",
            role: "user",
            content: [{ type: "input_text", text: "Hi" }],
          },
          {
            type: "message",
            role: "assistant",
            content: [{ type: "output_text", text: "Hello" }],
          },
        ],
        wake_policy: { type: "speech", vad_threshold: 0.5 },
        idle_timeout_s: 10,
        input_audio_format: "pcm",
        output_audio_format: "pcm",
        tools: [
          {
            type: "function",
            name: "lookup_stock",
            parameters: { type: "object", properties: {} },
          },
        ],
      })
    ).toEqual([]);
    const message = (role: string, type: string, text: string) => ({
      input: [{ type: "message", role, content: [{ type, text }] }],
    });
    for (const [session, path] of [
      [{ model: "gamma" }, "session.model"],
      [{ model: "alpha", voice: "zhixia" }, "session.voice"],
      [{ idle_timeout_s: 10 }, "session.wake_policy"],
      [{ wake_policy: {}, idle_timeout_s: 4 }, "session.idle_timeout_s"],
      [{ wake_policy: {}, idle_timeout_s: 61 }, "session.idle_timeout_s"],
      [
        { wake_policy: { vad_threshold: 1.1 } },
        "session.wake_policy.vad_threshold",
      ],
      [message("user", "output_text", "Hi"), "session.input.0.content.0.type"],
      [message("user", "input_text", " "), "session.input.0.content.0.text"],
      [
        {
          input: Array.from(
            { length: 129 },
            () => message("user", "input_text", "Hi").input[0]
          ),
        },
        "session.input",
      ],
      [{ transport: { type: "rtc" } }, "session.transport.sdp"],
    ] as const) {
      expect(issuesOf(session)).toEqual([path]);
    }
    // The alpha version takes a cloned voice, and the default is beta.
    expect(issuesOf({ model: "alpha", voice: "my-cloned-voice" })).toEqual([]);
    expect(issuesOf({ voice: "nanchuan" })).toEqual([]);
  });
});
