import { describe, it, expect } from "vitest";
import {
  z,
  OpenAiChatRequestSchema,
  OpenAiSpeechRequestSchema,
  OpenAiEmbeddingRequestSchema,
  OpenAiImageEditRequestSchema,
  OpenAiImageGenerationRequestSchema,
  OpenAiImageVariationRequestSchema,
  OpenAiModerationRequestSchema,
  OpenAiBatchCreateRequestSchema,
  OpenAiResponseRequestSchema,
  OpenAiResponseReasoningEffortSchema,
  OpenAiResponseReasoningSchema,
  OpenAiResponseInputItemSchema,
  OpenAiResponseReasoningItemSchema,
  OpenAiFineTuningJobCreateRequestSchema,
  OpenAiCheckpointPermissionCreateRequestSchema,
  OpenAiFileUploadRequestSchema,
  OpenAiOptionsSchema,
  OpenAiMessageSchema,
  OpenAiToolSchema,
  OpenAiStoredCompletionUpdateRequestSchema,
  OpenAiResponseCompactRequestSchema,
  OpenAiResponseInputTokensRequestSchema,
  OpenAiOrganizationUsageQuerySchema,
  OpenAiOrganizationCostsQuerySchema,
  OpenAiOrganizationProjectListQuerySchema,
  OpenAiOrganizationProjectRateLimitListQuerySchema,
  OpenAiLiveSessionCreateRequestSchema,
  OpenAiLiveSessionStartEventSchema,
} from "@apicity/openai/zod";

describe("OpenAI Zod schemas", () => {
  describe("OpenAiChatRequestSchema", () => {
    it("accepts a valid chat request", () => {
      const result = OpenAiChatRequestSchema.safeParse({
        messages: [{ role: "user", content: "Hello" }],
      });
      expect(result.success).toBe(true);
    });

    it("accepts chat request with all optional fields", () => {
      const result = OpenAiChatRequestSchema.safeParse({
        model: "gpt-4o",
        messages: [{ role: "user", content: "Hello" }],
        temperature: 0.7,
        max_tokens: 100,
        store: true,
        metadata: { key: "value" },
      });
      expect(result.success).toBe(true);
    });

    it("rejects missing messages", () => {
      const result = OpenAiChatRequestSchema.safeParse({
        model: "gpt-4o",
      });
      expect(result.success).toBe(false);
    });

    it("enforces temperature range 0-2", () => {
      const tooHigh = OpenAiChatRequestSchema.safeParse({
        messages: [{ role: "user", content: "Hi" }],
        temperature: 3.0,
      });
      expect(tooHigh.success).toBe(false);

      const negative = OpenAiChatRequestSchema.safeParse({
        messages: [{ role: "user", content: "Hi" }],
        temperature: -0.1,
      });
      expect(negative.success).toBe(false);

      const valid = OpenAiChatRequestSchema.safeParse({
        messages: [{ role: "user", content: "Hi" }],
        temperature: 2.0,
      });
      expect(valid.success).toBe(true);
    });

    it("validates message role enum", () => {
      const result = OpenAiChatRequestSchema.safeParse({
        messages: [{ role: "invalid", content: "Hi" }],
      });
      expect(result.success).toBe(false);
    });

    it("accepts vision content parts", () => {
      const result = OpenAiChatRequestSchema.safeParse({
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: "What is this?" },
              {
                type: "image_url",
                image_url: { url: "https://example.com/img.png" },
              },
            ],
          },
        ],
      });
      expect(result.success).toBe(true);
    });

    it("accepts tool_choice as string or object", () => {
      const auto = OpenAiChatRequestSchema.safeParse({
        messages: [{ role: "user", content: "Hi" }],
        tool_choice: "auto",
      });
      expect(auto.success).toBe(true);

      const specific = OpenAiChatRequestSchema.safeParse({
        messages: [{ role: "user", content: "Hi" }],
        tool_choice: {
          type: "function",
          function: { name: "get_weather" },
        },
      });
      expect(specific.success).toBe(true);
    });
  });

  describe("OpenAiSpeechRequestSchema", () => {
    it("accepts a valid speech request", () => {
      const result = OpenAiSpeechRequestSchema.safeParse({
        model: "tts-1",
        input: "Hello world",
        voice: "alloy",
      });
      expect(result.success).toBe(true);
    });

    it("enforces voice enum", () => {
      const result = OpenAiSpeechRequestSchema.safeParse({
        model: "tts-1",
        input: "Hello",
        voice: "invalid_voice",
      });
      expect(result.success).toBe(false);
    });

    it("enforces speed range 0.25-4.0", () => {
      const tooSlow = OpenAiSpeechRequestSchema.safeParse({
        model: "tts-1",
        input: "Hello",
        voice: "alloy",
        speed: 0.1,
      });
      expect(tooSlow.success).toBe(false);

      const tooFast = OpenAiSpeechRequestSchema.safeParse({
        model: "tts-1",
        input: "Hello",
        voice: "alloy",
        speed: 5.0,
      });
      expect(tooFast.success).toBe(false);
    });

    it("enforces input max length 4096", () => {
      const result = OpenAiSpeechRequestSchema.safeParse({
        model: "tts-1",
        input: "x".repeat(4097),
        voice: "alloy",
      });
      expect(result.success).toBe(false);
    });
  });

  describe("OpenAiEmbeddingRequestSchema", () => {
    it("accepts string input", () => {
      const result = OpenAiEmbeddingRequestSchema.safeParse({
        input: "Hello world",
        model: "text-embedding-3-small",
      });
      expect(result.success).toBe(true);
    });

    it("accepts array of strings input", () => {
      const result = OpenAiEmbeddingRequestSchema.safeParse({
        input: ["Hello", "World"],
        model: "text-embedding-3-small",
      });
      expect(result.success).toBe(true);
    });

    it("validates encoding_format enum", () => {
      const result = OpenAiEmbeddingRequestSchema.safeParse({
        input: "test",
        model: "text-embedding-3-small",
        encoding_format: "invalid",
      });
      expect(result.success).toBe(false);
    });
  });

  describe("OpenAiImageGenerationRequestSchema", () => {
    it("accepts a valid generation request", () => {
      const result = OpenAiImageGenerationRequestSchema.safeParse({
        prompt: "A cat sitting on a mat",
      });
      expect(result.success).toBe(true);
    });

    it("rejects empty prompt", () => {
      const result = OpenAiImageGenerationRequestSchema.safeParse({
        prompt: "",
      });
      expect(result.success).toBe(false);
    });

    it("validates output_compression range 0-100", () => {
      const result = OpenAiImageGenerationRequestSchema.safeParse({
        prompt: "A cat",
        output_compression: 150,
      });
      expect(result.success).toBe(false);
    });

    it("accepts GPT Image 2.6 complexity, gif/svg formats, and safety_identifier", () => {
      for (const complexity of ["low", "medium", "high"] as const) {
        expect(
          OpenAiImageGenerationRequestSchema.safeParse({
            model: "gpt-image-2.6-sunburst",
            prompt: "A paper scene",
            complexity,
          }).success
        ).toBe(true);
      }
      expect(
        OpenAiImageGenerationRequestSchema.safeParse({
          model: "gpt-image-2.6-flare",
          prompt: "An icon",
          output_format: "svg",
          n: 1,
          safety_identifier: "user_hash_1",
        }).success
      ).toBe(true);
      expect(
        OpenAiImageGenerationRequestSchema.safeParse({
          model: "gpt-image-2.6-sunburst",
          prompt: "A glowing lantern",
          output_format: "gif",
          frame_count: 9,
          frame_duration_ms: 200,
        }).success
      ).toBe(true);
      expect(
        OpenAiImageGenerationRequestSchema.safeParse({
          model: "gpt-image-2.6-flare",
          prompt: "x",
          complexity: "ultra",
        }).success
      ).toBe(false);
    });
  });

  // gpt-image-2 and the 2.5 models take custom WIDTHxHEIGHT sizes, and the
  // 2.5 models add xhigh and max (image generation guide, 2026-10-31).
  describe("OpenAiImageEditRequestSchema", () => {
    const edit = (body: Record<string, unknown>) =>
      OpenAiImageEditRequestSchema.safeParse({
        image: new Blob(["fake-image"]),
        prompt: "Make it a watercolor",
        ...body,
      });

    it.each(["xhigh", "max", "low", "medium", "high", "standard", "auto"])(
      "accepts quality %s",
      (quality) => {
        expect(edit({ model: "gpt-image-2.5-sunburst", quality }).success).toBe(
          true
        );
      }
    );

    it.each([
      "2048x2048",
      "2048x1152",
      "3840x2160",
      "2160x3840",
      "1536x864",
      "1024x1024",
      "256x256",
      "auto",
    ])("accepts size %s", (size) => {
      expect(edit({ model: "gpt-image-2", size }).success).toBe(true);
    });

    it.each(["ultra", "XHIGH", ""])("rejects quality %j", (quality) => {
      expect(edit({ quality }).success).toBe(false);
    });

    it.each(["2048X2048", "2048x", "x2048", "0x1024", "2048 x 2048", "big"])(
      "rejects size %j",
      (size) => {
        expect(edit({ size }).success).toBe(false);
      }
    );

    it("documents both fields in its JSON Schema", () => {
      const json = JSON.stringify(
        z.toJSONSchema(OpenAiImageEditRequestSchema, { unrepresentable: "any" })
      );
      expect(json).toContain("xhigh");
      expect(json).toContain("WIDTHxHEIGHT");
    });

    it("accepts edit state through the documented length limit", () => {
      const state = "a".repeat(33_555_456);
      expect(edit({ encrypted_edit_state: state }).success).toBe(true);
      expect(edit({ encrypted_edit_state: state + "a" }).success).toBe(false);
      expect(edit({ encrypted_edit_state: 1 }).success).toBe(false);
    });

    it("accepts GPT Image 2.6 complexity, markup, gif frames, and rejects svg", () => {
      expect(
        edit({
          model: "gpt-image-2.6-flare",
          quality: "max",
          complexity: "medium",
          markup: new Blob(["overlay"]),
          output_format: "gif",
          frame_count: 4,
          frame_duration_ms: 200,
          moderation: "low",
          safety_identifier: "user_hash_1",
        }).success
      ).toBe(true);
      expect(
        edit({ model: "gpt-image-2.6-flare", output_format: "svg" }).success
      ).toBe(false);
      expect(
        edit({ model: "gpt-image-2.6-sunburst", complexity: "ultra" }).success
      ).toBe(false);
    });
  });

  describe("OpenAiImageVariationRequestSchema", () => {
    it("accepts a valid variation request", () => {
      const result = OpenAiImageVariationRequestSchema.safeParse({
        image: new Blob(["fake-image"]),
      });
      expect(result.success).toBe(true);
    });

    it("rejects missing image", () => {
      const result = OpenAiImageVariationRequestSchema.safeParse({
        n: 2,
      });
      expect(result.success).toBe(false);
    });

    it("validates size enum", () => {
      const valid = OpenAiImageVariationRequestSchema.safeParse({
        image: new Blob(["fake-image"]),
        size: "1024x1024",
      });
      expect(valid.success).toBe(true);

      const invalid = OpenAiImageVariationRequestSchema.safeParse({
        image: new Blob(["fake-image"]),
        size: "256x256",
      });
      expect(invalid.success).toBe(false);
    });

    it("validates n range 1-10", () => {
      const tooHigh = OpenAiImageVariationRequestSchema.safeParse({
        image: new Blob(["fake-image"]),
        n: 11,
      });
      expect(tooHigh.success).toBe(false);

      const valid = OpenAiImageVariationRequestSchema.safeParse({
        image: new Blob(["fake-image"]),
        n: 1,
      });
      expect(valid.success).toBe(true);
    });

    it("validates response_format enum", () => {
      const valid = OpenAiImageVariationRequestSchema.safeParse({
        image: new Blob(["fake-image"]),
        response_format: "url",
      });
      expect(valid.success).toBe(true);

      const invalid = OpenAiImageVariationRequestSchema.safeParse({
        image: new Blob(["fake-image"]),
        response_format: "json",
      });
      expect(invalid.success).toBe(false);
    });
  });

  describe("OpenAiModerationRequestSchema", () => {
    it("accepts string input", () => {
      const result = OpenAiModerationRequestSchema.safeParse({
        input: "Hello world",
      });
      expect(result.success).toBe(true);
    });

    it("accepts array of strings", () => {
      const result = OpenAiModerationRequestSchema.safeParse({
        input: ["Hello", "World"],
      });
      expect(result.success).toBe(true);
    });

    it("accepts multimodal input", () => {
      const result = OpenAiModerationRequestSchema.safeParse({
        input: [
          { type: "text", text: "Hello" },
          {
            type: "image_url",
            image_url: { url: "https://example.com/a.png" },
          },
        ],
      });
      expect(result.success).toBe(true);
    });
  });

  describe("OpenAiBatchCreateRequestSchema", () => {
    it("accepts a valid batch request", () => {
      const result = OpenAiBatchCreateRequestSchema.safeParse({
        input_file_id: "file-abc123",
        endpoint: "/v1/chat/completions",
        completion_window: "24h",
      });
      expect(result.success).toBe(true);
    });

    it("rejects missing required fields", () => {
      const result = OpenAiBatchCreateRequestSchema.safeParse({});
      expect(result.success).toBe(false);
    });
  });

  describe("OpenAiResponseRequestSchema", () => {
    it("accepts a simple string input", () => {
      const result = OpenAiResponseRequestSchema.safeParse({
        model: "gpt-4o",
        input: "Hello",
      });
      expect(result.success).toBe(true);
    });

    it("accepts array of input items", () => {
      const result = OpenAiResponseRequestSchema.safeParse({
        model: "gpt-4o",
        input: [{ role: "user", content: "Hello" }],
      });
      expect(result.success).toBe(true);
    });

    it("rejects missing model", () => {
      const result = OpenAiResponseRequestSchema.safeParse({
        input: "Hello",
      });
      expect(result.success).toBe(false);
    });

    it("accepts reasoning items in input, compact, input-tokens and input-item schemas", () => {
      const minimal = {
        type: "reasoning" as const,
        id: "rs_1",
        summary: [],
      };
      const full = {
        type: "reasoning" as const,
        id: "rs_2",
        summary: [
          { type: "summary_text" as const, text: "Checked arithmetic" },
        ],
        content: [{ type: "reasoning_text" as const, text: "17 * 3 = 51" }],
        encrypted_content: "opaque-ciphertext",
        status: "completed" as const,
      };
      const nullEncrypted = {
        type: "reasoning" as const,
        id: "rs_3",
        summary: [],
        encrypted_content: null,
      };

      for (const item of [minimal, full, nullEncrypted]) {
        expect(OpenAiResponseReasoningItemSchema.safeParse(item).success).toBe(
          true
        );
        expect(OpenAiResponseInputItemSchema.safeParse(item).success).toBe(
          true
        );
        expect(
          OpenAiResponseRequestSchema.safeParse({
            model: "gpt-6-luna",
            store: false,
            input: [{ role: "user", content: "Hi" }, item],
          }).success
        ).toBe(true);
        expect(
          OpenAiResponseCompactRequestSchema.safeParse({
            model: "gpt-6-luna",
            input: [item],
          }).success
        ).toBe(true);
        expect(
          OpenAiResponseInputTokensRequestSchema.safeParse({
            model: "gpt-6-luna",
            input: [item],
          }).success
        ).toBe(true);
      }

      // Reject malformed reasoning items.
      expect(
        OpenAiResponseReasoningItemSchema.safeParse({
          type: "reasoning",
          summary: [],
        }).success
      ).toBe(false);
      expect(
        OpenAiResponseReasoningItemSchema.safeParse({
          type: "reasoning",
          id: "rs_bad",
        }).success
      ).toBe(false);
      expect(
        OpenAiResponseReasoningItemSchema.safeParse({
          type: "reasoning",
          id: "rs_bad",
          summary: [],
          status: "failed",
        }).success
      ).toBe(false);
      expect(
        OpenAiResponseReasoningItemSchema.safeParse({
          type: "reasoning",
          id: "rs_bad",
          summary: [{ type: "output_text", text: "wrong" }],
        }).success
      ).toBe(false);

      // JSON Schema generation (used by `apicity describe`) includes reasoning input items.
      const json = JSON.stringify(
        z.toJSONSchema(OpenAiResponseRequestSchema, { unrepresentable: "any" })
      );
      expect(json).toContain("encrypted_content");
      expect(json).toContain("summary_text");
      expect(json).toContain("reasoning_text");
    });

    it.each(["none", "minimal", "low", "medium", "high", "xhigh", "max"])(
      "accepts documented reasoning.effort %s on responses and input-tokens schemas",
      (effort) => {
        expect(
          OpenAiResponseReasoningEffortSchema.safeParse(effort).success
        ).toBe(true);
        expect(
          OpenAiResponseReasoningSchema.safeParse({ effort }).success
        ).toBe(true);
        expect(
          OpenAiResponseRequestSchema.safeParse({
            model: "gpt-6.3-astra",
            input: "Hello",
            reasoning: { effort },
          }).success
        ).toBe(true);
        expect(
          OpenAiResponseInputTokensRequestSchema.safeParse({
            model: "gpt-6.3-astra",
            input: "Hello",
            reasoning: { effort },
          }).success
        ).toBe(true);
      }
    );

    it.each(["ultra", "XHIGH", ""])(
      "rejects invalid reasoning.effort %j",
      (effort) => {
        expect(
          OpenAiResponseReasoningEffortSchema.safeParse(effort).success
        ).toBe(false);
        expect(
          OpenAiResponseRequestSchema.safeParse({
            model: "gpt-6.3-astra",
            input: "Hello",
            reasoning: { effort },
          }).success
        ).toBe(false);
      }
    );

    it("documents widened reasoning.effort values in JSON Schema", () => {
      const json = JSON.stringify(
        z.toJSONSchema(OpenAiResponseRequestSchema, { unrepresentable: "any" })
      );
      expect(json).toContain('"xhigh"');
      expect(json).toContain('"max"');
    });
  });

  describe("OpenAiFineTuningJobCreateRequestSchema", () => {
    it("accepts a valid fine-tuning request", () => {
      const result = OpenAiFineTuningJobCreateRequestSchema.safeParse({
        model: "gpt-4o-mini-2024-07-18",
        training_file: "file-abc123",
      });
      expect(result.success).toBe(true);
    });

    it("rejects missing training_file", () => {
      const result = OpenAiFineTuningJobCreateRequestSchema.safeParse({
        model: "gpt-4o-mini",
      });
      expect(result.success).toBe(false);
    });

    it("enforces suffix max length 64", () => {
      const result = OpenAiFineTuningJobCreateRequestSchema.safeParse({
        model: "gpt-4o-mini",
        training_file: "file-abc",
        suffix: "x".repeat(65),
      });
      expect(result.success).toBe(false);
    });
  });

  describe("OpenAiCheckpointPermissionCreateRequestSchema", () => {
    it("accepts valid project_ids", () => {
      const result = OpenAiCheckpointPermissionCreateRequestSchema.safeParse({
        project_ids: ["proj-1", "proj-2"],
      });
      expect(result.success).toBe(true);
    });

    it("rejects missing project_ids", () => {
      const result = OpenAiCheckpointPermissionCreateRequestSchema.safeParse(
        {}
      );
      expect(result.success).toBe(false);
    });
  });

  describe("OpenAiFileUploadRequestSchema", () => {
    it("accepts a valid file upload", () => {
      const result = OpenAiFileUploadRequestSchema.safeParse({
        file: new Blob(["test"]),
        purpose: "fine-tune",
      });
      expect(result.success).toBe(true);
    });

    it("validates purpose enum", () => {
      const result = OpenAiFileUploadRequestSchema.safeParse({
        file: new Blob(["test"]),
        purpose: "invalid",
      });
      expect(result.success).toBe(false);
    });
  });

  describe("OpenAiOptionsSchema", () => {
    it("accepts valid options", () => {
      const result = OpenAiOptionsSchema.safeParse({
        apiKey: "sk-test-key",
      });
      expect(result.success).toBe(true);
    });

    it("rejects empty apiKey", () => {
      const result = OpenAiOptionsSchema.safeParse({
        apiKey: "",
      });
      expect(result.success).toBe(false);
    });

    it("validates baseURL format", () => {
      const result = OpenAiOptionsSchema.safeParse({
        apiKey: "sk-test",
        baseURL: "not-a-url",
      });
      expect(result.success).toBe(false);
    });
  });

  describe("Sub-schemas", () => {
    it("OpenAiMessageSchema validates role enum", () => {
      const result = OpenAiMessageSchema.safeParse({
        role: "invalid",
        content: "Hi",
      });
      expect(result.success).toBe(false);
    });

    it("OpenAiToolSchema requires function type", () => {
      const result = OpenAiToolSchema.safeParse({
        type: "function",
        function: { name: "get_weather" },
      });
      expect(result.success).toBe(true);
    });
  });

  describe("Composability", () => {
    it("schemas support .pick()", () => {
      const PickedSchema = OpenAiChatRequestSchema.pick({
        model: true,
        messages: true,
      });
      const result = PickedSchema.safeParse({
        model: "gpt-4o",
        messages: [{ role: "user", content: "Hi" }],
      });
      expect(result.success).toBe(true);
    });

    it("schemas support .partial()", () => {
      const PartialSchema = OpenAiChatRequestSchema.partial();
      const result = PartialSchema.safeParse({});
      expect(result.success).toBe(true);
    });

    it("schemas support .extend()", () => {
      const ExtendedSchema = OpenAiChatRequestSchema.extend({
        custom_field: z.string(),
      });
      const result = ExtendedSchema.safeParse({
        messages: [{ role: "user", content: "Hi" }],
        custom_field: "hello",
      });
      expect(result.success).toBe(true);
    });
  });

  describe("StoredCompletionUpdateRequestSchema", () => {
    it("accepts valid metadata", () => {
      const result = OpenAiStoredCompletionUpdateRequestSchema.safeParse({
        metadata: { key: "value" },
      });
      expect(result.success).toBe(true);
    });

    it("rejects missing metadata", () => {
      const result = OpenAiStoredCompletionUpdateRequestSchema.safeParse({});
      expect(result.success).toBe(false);
    });
  });

  describe("ResponseCompactRequestSchema", () => {
    it("accepts a valid compact request", () => {
      const result = OpenAiResponseCompactRequestSchema.safeParse({
        model: "gpt-5",
        input: "Hello",
      });
      expect(result.success).toBe(true);
    });
  });

  describe("ResponseInputTokensRequestSchema", () => {
    it("accepts a valid input tokens request", () => {
      const result = OpenAiResponseInputTokensRequestSchema.safeParse({
        model: "gpt-5",
        input: "Hello",
      });
      expect(result.success).toBe(true);
    });
  });

  describe("Organization usage schemas", () => {
    it("accepts valid usage query filters", () => {
      const result = OpenAiOrganizationUsageQuerySchema.safeParse({
        start_time: 1700000000,
        end_time: 1700086400,
        bucket_width: "1d",
        models: ["gpt-5"],
        group_by: ["model"],
        batch: true,
      });

      expect(result.success).toBe(true);
    });

    it("rejects usage queries without start_time", () => {
      const result = OpenAiOrganizationUsageQuerySchema.safeParse({
        bucket_width: "1d",
      });

      expect(result.success).toBe(false);
    });

    it("accepts valid costs query filters", () => {
      const result = OpenAiOrganizationCostsQuerySchema.safeParse({
        start_time: 1700000000,
        end_time: 1700086400,
        bucket_width: "1d",
        project_ids: ["proj_123"],
        group_by: ["project_id"],
      });

      expect(result.success).toBe(true);
    });

    it("accepts project list and rate limit pagination options", () => {
      const projects = OpenAiOrganizationProjectListQuerySchema.safeParse({
        after: "proj_123",
        include_archived: true,
        limit: 20,
      });
      const rateLimits =
        OpenAiOrganizationProjectRateLimitListQuerySchema.safeParse({
          after: "rl_123",
          before: "rl_456",
          limit: 20,
        });

      expect(projects.success).toBe(true);
      expect(rateLimits.success).toBe(true);
    });
  });

  describe("OpenAiLiveSessionCreateRequestSchema", () => {
    const webrtc = { type: "webrtc", sdp: "v=0" } as const;
    const parse = (session: Record<string, unknown>, transport: unknown) =>
      OpenAiLiveSessionCreateRequestSchema.safeParse({ session, transport });

    it("takes the listed GPT-Live ids and later versioned ones, not other models", () => {
      for (const model of [
        "gpt-live-1",
        "gpt-live-1.1",
        "gpt-live-1.2",
        "gpt-live-2",
        "gpt-live-1.1-2027-01-15",
      ])
        expect(parse({ model }, webrtc).success, model).toBe(true);
      for (const model of [
        "gpt-live-transcribe",
        "gpt-realtime-2.1",
        "gpt-live",
        "gpt-live-1.1-preview",
      ])
        expect(parse({ model }, webrtc).success, model).toBe(false);
      expect(parse({}, webrtc).success).toBe(false);
    });

    it("accepts the documented delegation, standby, and history settings", () => {
      expect(
        parse(
          {
            model: "gpt-live-1.1",
            instructions: "Be concise.",
            audio: { output: { voice: { id: "voice_123" } } },
            delegation: {
              type: "responses",
              acknowledgement_delay_ms: 800,
              responses: {
                model: "gpt-6.2-sol",
                reasoning: { effort: "low", summary: "auto" },
                max_output_tokens: 16,
                service_tier: "priority",
                tools: [
                  { type: "web_search" },
                  { type: "function", name: "lookup_order" },
                  { type: "mcp", server_url: "https://example.com/mcp" },
                ],
                tool_choice: {
                  type: "allowed_tools",
                  mode: "auto",
                  tools: [{ type: "function", name: "lookup_order" }],
                },
              },
            },
            wake_policy: { type: "speech", vad_threshold: 0.5 },
            idle_timeout_s: 5,
            input: [
              { role: "user", content: [{ type: "input_text", text: "Hi" }] },
              {
                role: "assistant",
                content: [{ type: "output_text", text: "Hello" }],
              },
            ],
            client: {
              data_channel: {
                allowed_client_events: ["session.input_audio.mute"],
                allowed_server_events: [
                  { type: "response.event", response_event: "response.done" },
                ],
              },
            },
          },
          webrtc
        ).success
      ).toBe(true);
      expect(
        parse({ model: "gpt-live-1", delegation: null }, webrtc).success
      ).toBe(true);
      expect(
        parse(
          {
            model: "gpt-live-1",
            delegation: {
              type: "decisions",
              decisions: {
                model: "gpt-6-luna",
                questions: [{ type: "predicate", instructions: "Is it?" }],
              },
            },
          },
          webrtc
        ).success
      ).toBe(true);
    });

    // GPT-Live-1.2 (changelog 2026-12-18): startup speech eagerness and the
    // caller's audio for a Responses backend, on WebRTC and the WebSocket.
    it("takes gpt-live-1.2 speech eagerness and caller audio for Responses on both transports", () => {
      const session = (extra: Record<string, unknown>) => ({
        model: "gpt-live-1.2",
        audio: { output: { voice: "tanyang" } },
        delegation: {
          type: "responses",
          responses: { model: "gpt-6.3-astra", include_input_audio: true },
        },
        ...extra,
      });
      const start = (extra: Record<string, unknown>) =>
        OpenAiLiveSessionStartEventSchema.safeParse({
          type: "session.start",
          session: session(extra),
        });
      for (const speech_eagerness of ["low", "medium", "high"]) {
        expect(
          parse(session({ speech_eagerness }), webrtc).success,
          speech_eagerness
        ).toBe(true);
        expect(start({ speech_eagerness }).success, speech_eagerness).toBe(
          true
        );
      }
      for (const extra of [
        { speech_eagerness: "eager" },
        { speech_eagerness: null },
        {
          delegation: {
            type: "responses",
            responses: { model: "gpt-6.3-astra", include_input_audio: "yes" },
          },
        },
      ]) {
        expect(
          parse(session(extra), webrtc).success,
          JSON.stringify(extra)
        ).toBe(false);
        expect(start(extra).success, JSON.stringify(extra)).toBe(false);
      }
      expect(
        OpenAiLiveSessionCreateRequestSchema.parse({
          session: session({ speech_eagerness: "low" }),
          transport: webrtc,
        }).session
      ).toMatchObject({
        speech_eagerness: "low",
        delegation: { responses: { include_input_audio: true } },
      });
    });

    it("refuses out-of-range settings the reference bounds", () => {
      const refused: Array<Record<string, unknown>> = [
        { idle_timeout_s: 4 },
        { idle_timeout_s: 61 },
        { wake_policy: { type: "speech", vad_threshold: 1.5 } },
        { delegation: { type: "client", acknowledgement_delay_ms: 801 } },
        {
          delegation: {
            type: "responses",
            responses: { model: "gpt-6.2-astra", max_output_tokens: 15 },
          },
        },
        {
          input: [
            {
              role: "user",
              content: [{ text: "one" }, { text: "two" }],
            },
          ],
        },
        { safety_identifier: "x".repeat(129) },
      ];
      for (const extra of refused)
        expect(
          parse({ model: "gpt-live-1", ...extra }, webrtc).success,
          JSON.stringify(extra)
        ).toBe(false);
      expect(
        parse({ model: "gpt-live-1" }, { type: "webrtc", sdp: "" }).success
      ).toBe(false);
    });

    it("validates an outbound SIP call's E.164 numbers and sips trunk", () => {
      const sip = (overrides: Record<string, unknown> = {}) => ({
        type: "sip",
        destination: "+14155550123",
        trunk: {
          provider_url: "sips:sip.example.com:5061",
          auth: { type: "digest", username: "u", password: "p" },
          caller_number: "+14155550100",
          audio_codec_preferences: ["opus", "PCMU"],
        },
        ...overrides,
      });
      expect(parse({ model: "gpt-live-1.1" }, sip()).success).toBe(true);
      expect(
        parse({ model: "gpt-live-1.1" }, sip({ destination: "4155550123" }))
          .success
      ).toBe(false);
      expect(
        parse(
          { model: "gpt-live-1.1" },
          sip({
            trunk: {
              provider_url: "sip:sip.example.com",
              auth: { type: "digest", username: "u", password: "p" },
              caller_number: "+14155550100",
            },
          })
        ).success
      ).toBe(false);
    });
  });
});
