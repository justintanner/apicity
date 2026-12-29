import { describe, expect, it } from "vitest";
import {
  createGoogle,
  GOOGLE_INTERACTION_MODELS,
  GOOGLE_TRANSCRIBE_MODELS,
  GOOGLE_VEO_MODELS,
  GoogleAudioTranscriptionConfigSchema,
  GoogleAudioTranscriptionModeSchema,
  GoogleError,
  GoogleFetchPredictOperationRequestSchema,
  GoogleGenerateContentRequestSchema,
  GoogleImageConfigSchema,
  GoogleInteractionCreateRequestSchema,
  GooglePartSchema,
  GooglePredictLongRunningRequestSchema,
  GoogleThinkingConfigSchema,
  GoogleVeoModelSchema,
} from "@apicity/google";
import type { GoogleGenerateContentRequest } from "@apicity/google";

describe("Google Nano Banana 2.1 schemas and global project route", () => {
  it("accepts all 14 Nano Banana 2.1 aspect ratios and 1K/2K/4K sizes", () => {
    for (const aspectRatio of [
      "1:1",
      "2:3",
      "3:2",
      "3:4",
      "4:3",
      "1:4",
      "4:1",
      "4:5",
      "5:4",
      "1:8",
      "8:1",
      "9:16",
      "16:9",
      "21:9",
    ] as const) {
      expect(
        GoogleImageConfigSchema.safeParse({
          aspectRatio,
          imageSize: "1K",
          personGeneration: "ALLOW_ALL",
          prominentPeople: "ALLOW_PROMINENT_PEOPLE",
          imageOutputOptions: { mimeType: "image/png" },
        }).success
      ).toBe(true);
    }

    for (const imageSize of ["1K", "2K", "4K"] as const) {
      expect(GoogleImageConfigSchema.safeParse({ imageSize }).success).toBe(
        true
      );
    }
  });

  it("rejects unsupported image sizes and aspect ratios", () => {
    expect(
      GoogleImageConfigSchema.safeParse({ imageSize: "512" }).success
    ).toBe(false);
    expect(
      GoogleImageConfigSchema.safeParse({ aspectRatio: "16:10" }).success
    ).toBe(false);
  });

  it("parses responseModalities, imageConfig, and thinkingConfig", () => {
    const parsed = GoogleGenerateContentRequestSchema.safeParse({
      contents: [{ role: "user", parts: [{ text: "A red origami crane" }] }],
      generationConfig: {
        responseModalities: ["IMAGE"],
        imageConfig: { aspectRatio: "1:1", imageSize: "1K" },
        thinkingConfig: { thinkingLevel: "MINIMAL", includeThoughts: false },
      },
    });
    expect(parsed.success).toBe(true);
    expect(
      GoogleThinkingConfigSchema.safeParse({ thinkingLevel: "EXTREME" }).success
    ).toBe(false);
  });

  it("accepts thinkingLevel XHIGH (gemini-4-neon) and keeps the enum closed", () => {
    expect(
      GoogleGenerateContentRequestSchema.safeParse({
        contents: [{ role: "user", parts: [{ text: "17 * 23?" }] }],
        generationConfig: { thinkingConfig: { thinkingLevel: "XHIGH" } },
      }).success
    ).toBe(true);
    expect(
      GoogleThinkingConfigSchema.safeParse({ thinkingLevel: "xhigh" }).success
    ).toBe(false);
  });

  it("enforces the 14 input-image limit for gemini-nano-banana-2.1 before fetch", async () => {
    let called = false;
    const google = createGoogle({
      apiKey: "test-key",
      fetch: (async () => {
        called = true;
        return new Response(JSON.stringify({ candidates: [] }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }) as typeof fetch,
    });

    const imagePart = {
      inlineData: { mimeType: "image/png", data: "AAAA" },
    };

    // 14 images succeeds and invokes fetch.
    await expect(
      google.v1.projects.locations.global.publishers.google.models.generateContent(
        "my-project",
        "gemini-nano-banana-2.1",
        {
          contents: [
            {
              role: "user",
              parts: [
                { text: "Combine these" },
                ...Array.from({ length: 14 }, () => imagePart),
              ],
            },
          ],
        }
      )
    ).resolves.toEqual({ candidates: [] });
    expect(called).toBe(true);

    // 15 images fails pre-fetch with GoogleError 400.
    called = false;
    await expect(
      google.v1.projects.locations.global.publishers.google.models.generateContent(
        "my-project",
        "gemini-nano-banana-2.1",
        {
          contents: [
            {
              role: "user",
              parts: [
                { text: "Combine these" },
                ...Array.from({ length: 15 }, () => imagePart),
              ],
            },
          ],
        }
      )
    ).rejects.toMatchObject({
      name: "GoogleError",
      status: 400,
    } satisfies Partial<GoogleError>);
    expect(called).toBe(false);
  });
});

describe("Google Nano Banana 3 global project route guards", () => {
  function recordingFetch(): { fetch: typeof fetch; calls: string[] } {
    const calls: string[] = [];
    return {
      calls,
      fetch: (async (input: string | URL | Request) => {
        calls.push(
          String(
            typeof input === "string" || input instanceof URL
              ? input
              : input.url
          )
        );
        return new Response(JSON.stringify({ candidates: [] }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }) as typeof fetch,
    };
  }

  it("accepts the 8K image size in the shared ImageConfig schema", () => {
    expect(GoogleImageConfigSchema.safeParse({ imageSize: "8K" }).success).toBe(
      true
    );
  });

  it("rejects 8K output for models other than gemini-nano-banana-3 before fetch", async () => {
    const { fetch, calls } = recordingFetch();
    const google = createGoogle({ apiKey: "test-key", fetch });

    await expect(
      google.v1.projects.locations.global.publishers.google.models.generateContent(
        "my-project",
        "gemini-nano-banana-2.1",
        {
          contents: [
            { role: "user", parts: [{ text: "A red origami crane" }] },
          ],
          generationConfig: {
            responseModalities: ["IMAGE"],
            imageConfig: { imageSize: "8K" },
          },
        }
      )
    ).rejects.toMatchObject({
      name: "GoogleError",
      status: 400,
    } satisfies Partial<GoogleError>);
    expect(calls).toEqual([]);
  });
});

describe("Google Nano Banana 3 background, task and imageMetadata", () => {
  const NB3 = "gemini-nano-banana-3";
  const image = (mimeType = "image/png", name = "a.png") => ({
    fileData: { mimeType, fileUri: `gs://bucket/${name}` },
  });
  const base = { ...image("image/png", "base.png") };
  const tagged = (
    referenceType: "BASE_IMAGE" | "MASK",
    part: ReturnType<typeof image> = image()
  ) => ({ ...part, imageMetadata: { referenceType } });

  function capturingFetch(): {
    fetch: typeof fetch;
    bodies: unknown[];
  } {
    const bodies: unknown[] = [];
    return {
      bodies,
      fetch: (async (_input: string | URL | Request, init?: RequestInit) => {
        bodies.push(JSON.parse(String(init?.body)));
        return new Response(JSON.stringify({ candidates: [] }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }) as typeof fetch,
    };
  }

  function generate(
    model: string,
    req: GoogleGenerateContentRequest,
    fetchImpl: typeof fetch
  ) {
    const google = createGoogle({ apiKey: "test-key", fetch: fetchImpl });
    return google.v1.projects.locations.global.publishers.google.models.generateContent(
      "my-project",
      model,
      req
    );
  }

  it("accepts the Vertex enum spellings and refuses others", () => {
    for (const background of ["AUTO", "TRANSPARENT", "OPAQUE"] as const) {
      expect(GoogleImageConfigSchema.safeParse({ background }).success).toBe(
        true
      );
    }
    for (const task of ["UPSCALE", "SVG_LAYERING"] as const) {
      expect(GoogleImageConfigSchema.safeParse({ task }).success).toBe(true);
    }
    for (const referenceType of ["BASE_IMAGE", "MASK"] as const) {
      expect(
        GooglePartSchema.safeParse({
          ...image(),
          imageMetadata: { referenceType },
        }).success
      ).toBe(true);
    }
    for (const background of ["transparent", "BACKGROUND_UNSPECIFIED"]) {
      expect(GoogleImageConfigSchema.safeParse({ background }).success).toBe(
        false
      );
    }
    for (const task of ["upscale", "svg_layering", "TASK_UNSPECIFIED"]) {
      expect(GoogleImageConfigSchema.safeParse({ task }).success).toBe(false);
    }
    expect(
      GooglePartSchema.safeParse({
        ...image(),
        imageMetadata: { referenceType: "mask" },
      }).success
    ).toBe(false);
  });

  it("sends the documented Vertex request bodies unchanged", async () => {
    const requests: GoogleGenerateContentRequest[] = [
      // transparent-images: isolated asset as a 4-channel RGBA PNG.
      {
        contents: [{ role: "user", parts: [{ text: "A ceramic bonsai pot" }] }],
        generationConfig: {
          responseModalities: ["IMAGE"],
          thinkingConfig: { thinkingLevel: "MEDIUM" },
          imageConfig: {
            aspectRatio: "1:1",
            imageSize: "2K",
            background: "TRANSPARENT",
            imageOutputOptions: { mimeType: "image/png" },
          },
        },
      },
      // upscale-images: one 2K input straight to 8K, no text part.
      {
        contents: [{ role: "user", parts: [image("image/png", "in-2k.png")] }],
        generationConfig: {
          responseModalities: ["IMAGE"],
          imageConfig: {
            task: "UPSCALE",
            imageSize: "8K",
            imageOutputOptions: { mimeType: "image/png" },
          },
        },
      },
      // svg-layering: text-to-SVG at 3:4 2K.
      {
        contents: [{ role: "user", parts: [{ text: "A layered poster" }] }],
        generationConfig: {
          responseModalities: ["TEXT", "IMAGE"],
          imageConfig: {
            task: "SVG_LAYERING",
            aspectRatio: "3:4",
            imageSize: "2K",
          },
        },
      },
      // mask-edit-images: BASE_IMAGE + MASK + edit prompt.
      {
        contents: [
          {
            role: "user",
            parts: [
              tagged("BASE_IMAGE", base),
              tagged("MASK", image("image/png", "mask.png")),
              { text: "Replace the masked area with a brass floor lamp." },
            ],
          },
        ],
        generationConfig: {
          responseModalities: ["TEXT", "IMAGE"],
          thinkingConfig: { thinkingLevel: "MEDIUM" },
          imageConfig: { imageOutputOptions: { mimeType: "image/png" } },
        },
      },
      // A single untagged image beside a MASK is picked as the edit target.
      {
        contents: [
          {
            role: "user",
            parts: [base, tagged("MASK"), { text: "Make it brass" }],
          },
        ],
      },
    ];

    const { fetch, bodies } = capturingFetch();
    for (const req of requests) {
      await expect(generate(NB3, req, fetch)).resolves.toEqual({
        candidates: [],
      });
    }
    expect(bodies).toEqual(requests);
  });

  const refusals: Array<
    [
      name: string,
      model: string,
      req: GoogleGenerateContentRequest,
      message: string,
    ]
  > = [
    [
      "task on another model",
      "gemini-nano-banana-2.1",
      {
        contents: [{ parts: [image()] }],
        generationConfig: { imageConfig: { task: "UPSCALE" } },
      },
      "imageConfig.task is only supported by gemini-nano-banana-3 (received model gemini-nano-banana-2.1)",
    ],
    [
      "background on another model",
      "gemini-nano-banana-2.1",
      {
        contents: [{ parts: [{ text: "A cup" }] }],
        generationConfig: { imageConfig: { background: "TRANSPARENT" } },
      },
      "imageConfig.background is only supported by gemini-nano-banana-3",
    ],
    [
      "imageMetadata on another model",
      "gemini-nano-banana-2.1",
      {
        contents: [
          {
            parts: [tagged("BASE_IMAGE", base), tagged("MASK"), { text: "x" }],
          },
        ],
      },
      "imageMetadata.referenceType is only supported by gemini-nano-banana-3",
    ],
    [
      "TRANSPARENT with JPEG output",
      NB3,
      {
        contents: [{ parts: [{ text: "A cup" }] }],
        generationConfig: {
          imageConfig: {
            background: "TRANSPARENT",
            imageOutputOptions: { mimeType: "image/jpeg" },
          },
        },
      },
      'imageConfig.background "TRANSPARENT" needs PNG output',
    ],
    [
      "imageMetadata on a text part",
      NB3,
      {
        contents: [
          {
            parts: [
              { text: "x", imageMetadata: { referenceType: "MASK" } },
              base,
            ],
          },
        ],
      },
      "imageMetadata.referenceType is only valid on a part that carries an image",
    ],
    [
      "imageMetadata on a PDF part",
      NB3,
      {
        contents: [
          {
            parts: [tagged("MASK", image("application/pdf", "a.pdf")), base],
          },
        ],
      },
      "imageMetadata.referenceType is only valid on a part that carries an image",
    ],
    [
      "mask edit with a task",
      NB3,
      {
        contents: [{ parts: [tagged("BASE_IMAGE", base), tagged("MASK")] }],
        generationConfig: { imageConfig: { task: "SVG_LAYERING" } },
      },
      'binary-mask editing) cannot be combined with imageConfig.task "SVG_LAYERING"',
    ],
    [
      "mask edit with systemInstruction",
      NB3,
      {
        contents: [{ parts: [tagged("BASE_IMAGE", base), tagged("MASK")] }],
        systemInstruction: { parts: [{ text: "Be precise" }] },
      },
      "cannot be combined with systemInstruction",
    ],
    [
      "mask edit at 4K",
      NB3,
      {
        contents: [{ parts: [tagged("BASE_IMAGE", base), tagged("MASK")] }],
        generationConfig: { imageConfig: { imageSize: "4K" } },
      },
      'does not support imageConfig.imageSize "4K"',
    ],
    [
      "two MASK parts in one turn",
      NB3,
      {
        contents: [
          {
            parts: [tagged("BASE_IMAGE", base), tagged("MASK"), tagged("MASK")],
          },
        ],
      },
      "contents[0] accepts at most one BASE_IMAGE and one MASK part per turn (received 1 BASE_IMAGE, 2 MASK)",
    ],
    [
      "BASE_IMAGE without a MASK",
      NB3,
      {
        contents: [
          { parts: [{ text: "Edit" }] },
          { parts: [tagged("BASE_IMAGE", base), { text: "x" }] },
        ],
      },
      "contents[1] tags a BASE_IMAGE without a MASK part",
    ],
    [
      "MASK with two untagged images",
      NB3,
      {
        contents: [
          { parts: [base, image("image/jpeg", "ref.jpg"), tagged("MASK")] },
        ],
      },
      "contents[0] sends a MASK with 2 untagged images; tag the image to edit as BASE_IMAGE",
    ],
    [
      "UPSCALE with no image",
      NB3,
      {
        contents: [{ parts: [{ text: "" }] }],
        generationConfig: { imageConfig: { task: "UPSCALE" } },
      },
      'imageConfig.task "UPSCALE" needs 1 to 14 input images (received 0)',
    ],
    [
      "UPSCALE to 1K",
      NB3,
      {
        contents: [{ parts: [image()] }],
        generationConfig: { imageConfig: { task: "UPSCALE", imageSize: "1K" } },
      },
      'does not support imageConfig.imageSize "1K"',
    ],
    [
      "UPSCALE with aspectRatio",
      NB3,
      {
        contents: [{ parts: [image()] }],
        generationConfig: {
          imageConfig: { task: "UPSCALE", aspectRatio: "16:9" },
        },
      },
      "refuses imageConfig.aspectRatio",
    ],
    [
      "UPSCALE with systemInstruction",
      NB3,
      {
        contents: [{ parts: [image()] }],
        systemInstruction: { parts: [{ text: "Sharpen" }] },
        generationConfig: { imageConfig: { task: "UPSCALE" } },
      },
      'imageConfig.task "UPSCALE" refuses systemInstruction',
    ],
    [
      "UPSCALE with tools",
      NB3,
      {
        contents: [{ parts: [image()] }],
        tools: [{ googleSearch: {} }],
        generationConfig: { imageConfig: { task: "UPSCALE" } },
      },
      'imageConfig.task "UPSCALE" refuses tools',
    ],
    [
      "UPSCALE with a video input",
      NB3,
      {
        contents: [{ parts: [image(), image("video/mp4", "clip.mp4")] }],
        generationConfig: { imageConfig: { task: "UPSCALE" } },
      },
      'imageConfig.task "UPSCALE" accepts image inputs only (received video/mp4)',
    ],
    [
      "UPSCALE with a text prompt",
      NB3,
      {
        contents: [{ parts: [image(), { text: "make it sharper" }] }],
        generationConfig: { imageConfig: { task: "UPSCALE" } },
      },
      'imageConfig.task "UPSCALE" refuses text prompts',
    ],
  ];

  it.each(refusals)(
    "refuses %s before fetch",
    async (_name, model, req, message) => {
      const { fetch, bodies } = capturingFetch();
      await expect(generate(model, req, fetch)).rejects.toMatchObject({
        name: "GoogleError",
        status: 400,
        message: expect.stringContaining(message),
      });
      expect(bodies).toEqual([]);
    }
  );
});

describe("Google Vertex Interactions API schemas and global routes", () => {
  it("lists Gemini Omni 1.2 and 1.1 Flash in GOOGLE_INTERACTION_MODELS", () => {
    expect(GOOGLE_INTERACTION_MODELS).toContain("gemini-omni-1.2-flash");
    expect(GOOGLE_INTERACTION_MODELS).toContain(
      "gemini-omni-1.1-flash-preview"
    );
  });

  it("lists gemini-4-neon and accepts generation_config.thinking_level xhigh", () => {
    expect(GOOGLE_INTERACTION_MODELS).toContain("gemini-4-neon");
    const request = {
      model: "gemini-4-neon",
      store: false,
      input: "Design a lock-free ring buffer in Rust.",
      generation_config: { thinking_level: "xhigh" },
    };
    expect(
      GoogleInteractionCreateRequestSchema.safeParse(request).success
    ).toBe(true);
    expect(
      GoogleInteractionCreateRequestSchema.safeParse({
        ...request,
        generation_config: { thinking_level: "XHIGH" },
      }).success
    ).toBe(false);
  });

  it("does not throw on a null in a Gemini Omni step", () => {
    const request = {
      model: "gemini-omni-1.2-flash",
      input: [{ type: "user_input", content: [null] }],
    };

    expect(() =>
      GoogleInteractionCreateRequestSchema.safeParse(request)
    ).not.toThrow();
  });

  it("validates Gemini Omni 1.2/1.1 video generation, edit, delivery, and limit rules", () => {
    // Minimal 1.2 T2V inline 3s 360p
    expect(
      GoogleInteractionCreateRequestSchema.safeParse({
        model: "gemini-omni-1.2-flash",
        store: false,
        input: [
          {
            type: "user_input",
            content: [{ type: "text", text: "A red paper boat on a pond." }],
          },
        ],
        response_format: [
          {
            type: "video",
            delivery: "inline",
            aspect_ratio: "16:9",
            resolution: "360p",
            duration: "3s",
          },
        ],
      }).success
    ).toBe(true);

    // 1.2 accepts 15s; rejects 16s and 2s
    expect(
      GoogleInteractionCreateRequestSchema.safeParse({
        model: "gemini-omni-1.2-flash",
        input: "A sunset",
        response_format: [
          { type: "video", delivery: "inline", duration: "15s" },
        ],
      }).success
    ).toBe(true);
    expect(
      GoogleInteractionCreateRequestSchema.safeParse({
        model: "gemini-omni-1.2-flash",
        input: "A sunset",
        response_format: [
          { type: "video", delivery: "inline", duration: "16s" },
        ],
      }).success
    ).toBe(false);
    expect(
      GoogleInteractionCreateRequestSchema.safeParse({
        model: "gemini-omni-1.2-flash",
        input: "A sunset",
        response_format: [
          { type: "video", delivery: "inline", duration: "2s" },
        ],
      }).success
    ).toBe(false);

    // 1.1 preview accepts 10s; rejects 11s
    expect(
      GoogleInteractionCreateRequestSchema.safeParse({
        model: "gemini-omni-1.1-flash-preview",
        input: "A sunset",
        response_format: [
          { type: "video", delivery: "inline", duration: "10s" },
        ],
      }).success
    ).toBe(true);
    expect(
      GoogleInteractionCreateRequestSchema.safeParse({
        model: "gemini-omni-1.1-flash-preview",
        input: "A sunset",
        response_format: [
          { type: "video", delivery: "inline", duration: "11s" },
        ],
      }).success
    ).toBe(false);

    // delivery="uri" requires gcs_uri; delivery="inline" forbids gcs_uri
    expect(
      GoogleInteractionCreateRequestSchema.safeParse({
        model: "gemini-omni-1.2-flash",
        input: "A sunset",
        response_format: [{ type: "video", delivery: "uri" }],
      }).success
    ).toBe(false);
    expect(
      GoogleInteractionCreateRequestSchema.safeParse({
        model: "gemini-omni-1.2-flash",
        input: "A sunset",
        response_format: [
          { type: "video", delivery: "uri", gcs_uri: "gs://bucket/out/" },
        ],
      }).success
    ).toBe(true);
    expect(
      GoogleInteractionCreateRequestSchema.safeParse({
        model: "gemini-omni-1.2-flash",
        input: "A sunset",
        response_format: [
          { type: "video", delivery: "inline", gcs_uri: "gs://bucket/out/" },
        ],
      }).success
    ).toBe(false);

    // v1 rejects flat Content blocks at input[0] (must wrap in user_input step)
    expect(
      GoogleInteractionCreateRequestSchema.safeParse({
        model: "gemini-omni-1.2-flash",
        input: [{ type: "text", text: "A sunset" }],
      }).success
    ).toBe(false);

    // Unsupported system_instruction, tools, >10 images, >3 videos rejected
    expect(
      GoogleInteractionCreateRequestSchema.safeParse({
        model: "gemini-omni-1.2-flash",
        input: "A sunset",
        system_instruction: "Be cinematic",
      }).success
    ).toBe(false);
    expect(
      GoogleInteractionCreateRequestSchema.safeParse({
        model: "gemini-omni-1.2-flash",
        input: [
          {
            type: "user_input",
            content: Array.from({ length: 11 }, () => ({
              type: "image" as const,
              data: "AAAA",
              mime_type: "image/jpeg" as const,
            })),
          },
        ],
      }).success
    ).toBe(false);
    expect(
      GoogleInteractionCreateRequestSchema.safeParse({
        model: "gemini-omni-1.1-flash-preview",
        input: [
          {
            type: "user_input",
            content: Array.from({ length: 4 }, () => ({
              type: "video" as const,
              data: "AAAA",
              mime_type: "video/mp4" as const,
            })),
          },
        ],
      }).success
    ).toBe(false);
  });

  it("routes POST/GET interactions with OAuth2 Bearer auth and parses string error codes", async () => {
    const calls: Array<{ url: string; method?: string; auth?: string | null }> =
      [];
    const google = createGoogle({
      apiKey: "unused-api-key",
      oauthToken: "oauth-token-123",
      fetch: (async (input: string | URL | Request, init?: RequestInit) => {
        const url = String(
          typeof input === "string" || input instanceof URL ? input : input.url
        );
        const headers = new Headers(init?.headers);
        calls.push({
          url,
          method: init?.method,
          auth: headers.get("authorization"),
        });
        if (url.endsWith("/missing-id")) {
          return new Response(
            JSON.stringify({
              error: {
                message: "Requested entity was not found.",
                code: "not_found",
              },
            }),
            { status: 404, headers: { "content-type": "application/json" } }
          );
        }
        return new Response(
          JSON.stringify({ id: "int-1", status: "completed" }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }) as typeof fetch,
    });

    const created = await google.v1.projects.locations.global.interactions(
      "my-project",
      {
        model: "gemini-omni-1.2-flash",
        store: false,
        input: "A boat on a pond",
      }
    );
    expect(created).toEqual({ id: "int-1", status: "completed" });

    const fetched = await google.get.v1.projects.locations.global.interactions(
      "my-project",
      "int-1"
    );
    expect(fetched).toEqual({ id: "int-1", status: "completed" });

    await expect(
      google.get.v1.projects.locations.global.interactions(
        "my-project",
        "missing-id"
      )
    ).rejects.toMatchObject({
      name: "GoogleError",
      status: 404,
      code: "not_found",
    } satisfies Partial<GoogleError>);

    expect(calls[0]).toEqual({
      url: "https://aiplatform.googleapis.com/v1/projects/my-project/locations/global/interactions",
      method: "POST",
      auth: "Bearer oauth-token-123",
    });
    expect(calls[1]).toEqual({
      url: "https://aiplatform.googleapis.com/v1/projects/my-project/locations/global/interactions/int-1",
      method: "GET",
      auth: "Bearer oauth-token-123",
    });
  });
});

describe("Google Vertex AI Veo predictLongRunning and fetchPredictOperation", () => {
  it("lists current Veo models and accepts future Veo model aliases", () => {
    expect(GOOGLE_VEO_MODELS).toContain("veo-3.1-generate-001");
    expect(GOOGLE_VEO_MODELS).toContain("veo-3.1-fast-generate-001");
    expect(GOOGLE_VEO_MODELS).toContain("veo-3.1-lite-generate-001");
    expect(
      GoogleVeoModelSchema.safeParse("veo-3.1-lite-generate-001").success
    ).toBe(true);
    expect(GoogleVeoModelSchema.safeParse("veo-4.0-generate-001").success).toBe(
      true
    );
    expect(GoogleVeoModelSchema.safeParse("gemini-2.5-flash").success).toBe(
      false
    );
  });

  it("validates Veo instance constraints, parameters, and fetchPredictOperation", () => {
    // Valid minimal text-to-video request
    expect(
      GooglePredictLongRunningRequestSchema.safeParse({
        instances: [{ prompt: "A red paper boat drifts on a pond." }],
        parameters: {
          aspectRatio: "16:9",
          durationSeconds: 4,
          resolution: "720p",
          generateAudio: false,
          sampleCount: 1,
        },
      }).success
    ).toBe(true);

    // Valid GCS output and image-to-video with lastFrame
    expect(
      GooglePredictLongRunningRequestSchema.safeParse({
        instances: [
          {
            prompt: "Smooth camera push in.",
            image: { gcsUri: "gs://bucket/start.png", mimeType: "image/png" },
            lastFrame: {
              bytesBase64Encoded: "AAAA",
              mimeType: "image/png",
            },
            cameraControl: "push_in",
          },
        ],
        parameters: { storageUri: "gs://bucket/out/" },
      }).success
    ).toBe(true);

    // Rejects mutually exclusive bytesBase64Encoded + gcsUri
    expect(
      GooglePredictLongRunningRequestSchema.safeParse({
        instances: [
          {
            prompt: "test",
            image: {
              bytesBase64Encoded: "AAAA",
              gcsUri: "gs://bucket/start.png",
            },
          },
        ],
      }).success
    ).toBe(false);

    // Rejects lastFrame without image
    expect(
      GooglePredictLongRunningRequestSchema.safeParse({
        instances: [
          {
            prompt: "test",
            lastFrame: { bytesBase64Encoded: "AAAA", mimeType: "image/png" },
          },
        ],
      }).success
    ).toBe(false);

    // Rejects non-gs:// storageUri
    expect(
      GooglePredictLongRunningRequestSchema.safeParse({
        instances: [{ prompt: "test" }],
        parameters: { storageUri: "https://example.com/out" },
      }).success
    ).toBe(false);

    // Validates fetchPredictOperation
    expect(
      GoogleFetchPredictOperationRequestSchema.safeParse({
        operationName:
          "projects/p/locations/us-central1/publishers/google/models/veo-3.1-lite-generate-001/operations/op-1",
      }).success
    ).toBe(true);
    expect(
      GoogleFetchPredictOperationRequestSchema.safeParse({
        operationName: "",
      }).success
    ).toBe(false);
  });

  it("routes regional locations to {location}-aiplatform.googleapis.com with API key or OAuth token", async () => {
    const calls: Array<{
      url: string;
      apiKey: string | null;
      auth: string | null;
    }> = [];
    const mockFetch = (async (
      input: string | URL | Request,
      init?: RequestInit
    ) => {
      const url = String(
        typeof input === "string" || input instanceof URL ? input : input.url
      );
      const headers = new Headers(init?.headers);
      calls.push({
        url,
        apiKey: headers.get("x-goog-api-key"),
        auth: headers.get("authorization"),
      });
      return new Response(
        JSON.stringify({
          name: "projects/p/locations/us-central1/publishers/google/models/veo-3.1-lite-generate-001/operations/op-1",
          done: true,
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    }) as typeof fetch;

    // 1. API key only -> x-goog-api-key + regional host
    const withApiKey = createGoogle({ apiKey: "key-123", fetch: mockFetch });
    await withApiKey.v1.projects.locations.publishers.google.models.predictLongRunning(
      "my-project",
      "us-central1",
      "veo-3.1-lite-generate-001",
      { instances: [{ prompt: "A boat" }] }
    );
    await withApiKey.v1.projects.locations.publishers.google.models.fetchPredictOperation(
      "my-project",
      "us-central1",
      "veo-3.1-lite-generate-001",
      {
        operationName:
          "projects/my-project/locations/us-central1/publishers/google/models/veo-3.1-lite-generate-001/operations/op-1",
      }
    );

    // 2. OAuth token + global location -> Bearer auth + aiplatform.googleapis.com
    const withOAuth = createGoogle({
      apiKey: "",
      oauthToken: "oauth-456",
      fetch: mockFetch,
    });
    await withOAuth.v1.projects.locations.publishers.google.models.predictLongRunning(
      "my-project",
      "global",
      "veo-3.1-lite-generate-001",
      { instances: [{ prompt: "A boat" }] }
    );

    // 3. Rejects invalid location characters before fetch
    await expect(
      withApiKey.v1.projects.locations.publishers.google.models.predictLongRunning(
        "my-project",
        "bad.host/evil",
        "veo-3.1-lite-generate-001",
        { instances: [{ prompt: "A boat" }] }
      )
    ).rejects.toMatchObject({ name: "GoogleError", status: 400 });

    expect(calls).toEqual([
      {
        url: "https://us-central1-aiplatform.googleapis.com/v1/projects/my-project/locations/us-central1/publishers/google/models/veo-3.1-lite-generate-001:predictLongRunning",
        apiKey: "key-123",
        auth: null,
      },
      {
        url: "https://us-central1-aiplatform.googleapis.com/v1/projects/my-project/locations/us-central1/publishers/google/models/veo-3.1-lite-generate-001:fetchPredictOperation",
        apiKey: "key-123",
        auth: null,
      },
      {
        url: "https://aiplatform.googleapis.com/v1/projects/my-project/locations/global/publishers/google/models/veo-3.1-lite-generate-001:predictLongRunning",
        apiKey: null,
        auth: "Bearer oauth-456",
      },
    ]);
  });
});

describe("Google Gemini TTS speechConfig and speechMetadata", () => {
  const speech = (
    generationConfig: Record<string, unknown>,
    part: Record<string, unknown> = {}
  ) =>
    GoogleGenerateContentRequestSchema.safeParse({
      contents: [{ role: "user", parts: [{ text: "Hello.", ...part }] }],
      generationConfig: { responseModalities: ["AUDIO"], ...generationConfig },
    }).success;

  it("accepts the Vertex sample: voiceConfig.voice plus speechMetadata.style", () => {
    expect(
      speech(
        { speechConfig: { voiceConfig: { voice: "Kore" } } },
        { speechMetadata: { style: "cheerful and friendly" } }
      )
    ).toBe(true);
    expect(
      speech({
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName: "Orus" } },
          languageCode: "en",
          textNormalization: "AUTO",
        },
      })
    ).toBe(true);
  });

  it("accepts 2 to 10 multi-speaker voices and refuses them beside voiceConfig", () => {
    const speakers = (n: number) =>
      Array.from({ length: n }, (_, i) => ({
        speaker: `S${i}`,
        voiceConfig: { voice: "Kore" },
      }));
    const multi = (n: number) => ({
      speechConfig: {
        multiSpeakerVoiceConfig: { speakerVoiceConfigs: speakers(n) },
      },
    });
    expect(speech(multi(2), { speechMetadata: { speaker: "S0" } })).toBe(true);
    expect(speech(multi(10))).toBe(true);
    expect(speech(multi(1))).toBe(false);
    expect(speech(multi(11))).toBe(false);
    expect(
      speech({
        speechConfig: {
          voiceConfig: { voice: "Kore" },
          multiSpeakerVoiceConfig: { speakerVoiceConfigs: speakers(2) },
        },
      })
    ).toBe(false);
  });

  it("keeps textNormalization closed and refuses an empty voice", () => {
    expect(speech({ speechConfig: { textNormalization: "SOMETIMES" } })).toBe(
      false
    );
    expect(
      speech({
        speechConfig: { textNormalization: "TEXT_NORMALIZATION_UNSPECIFIED" },
      })
    ).toBe(false);
    expect(speech({ speechConfig: { voiceConfig: { voice: "" } } })).toBe(
      false
    );
  });
});

describe("Google Gemini Transcribe 1 schemas and regional generateContent route", () => {
  const transcribeReq = (
    audioTranscriptionConfig?: Record<string, unknown>
  ) => ({
    contents: [
      {
        role: "user",
        parts: [{ inlineData: { mimeType: "audio/wav", data: "UklGRg==" } }],
      },
    ],
    ...(audioTranscriptionConfig === undefined
      ? {}
      : { generationConfig: { audioTranscriptionConfig } }),
  });

  it("lists gemini-transcribe-1 and validates audioTranscriptionConfig and part.audioTranscription", () => {
    expect(GOOGLE_TRANSCRIBE_MODELS).toContain("gemini-transcribe-1");
    expect(
      GoogleAudioTranscriptionModeSchema.safeParse("VERBATIM").success
    ).toBe(true);
    expect(GoogleAudioTranscriptionModeSchema.safeParse("SMART").success).toBe(
      true
    );
    expect(
      GoogleAudioTranscriptionModeSchema.safeParse("MODE_UNSPECIFIED").success
    ).toBe(false);

    // Valid VERBATIM configuration with timestamps, diarization, language hints, custom vocabulary
    expect(
      GoogleGenerateContentRequestSchema.safeParse(
        transcribeReq({
          mode: "VERBATIM",
          wordTimestamp: true,
          diarization: true,
          languageCodes: ["en-US", "es-ES"],
          customVocabulary: ["apicity", "Vertex AI"],
        })
      ).success
    ).toBe(true);

    // Valid SMART configuration with sourceText, plus sourceText without explicit mode
    expect(
      GoogleGenerateContentRequestSchema.safeParse(
        transcribeReq({
          mode: "SMART",
          sourceText: "Draft notes to revise.",
        })
      ).success
    ).toBe(true);
    expect(
      GoogleAudioTranscriptionConfigSchema.safeParse({
        sourceText: "Draft notes.",
        adaptationPhrases: ["legacy"],
      }).success
    ).toBe(true);

    // SMART mode refuses wordTimestamp and diarization
    expect(
      GoogleAudioTranscriptionConfigSchema.safeParse({
        mode: "SMART",
        wordTimestamp: true,
      }).success
    ).toBe(false);
    expect(
      GoogleAudioTranscriptionConfigSchema.safeParse({
        mode: "SMART",
        diarization: true,
      }).success
    ).toBe(false);

    // Empty hint strings rejected
    expect(
      GoogleAudioTranscriptionConfigSchema.safeParse({
        languageCodes: [""],
      }).success
    ).toBe(false);
    expect(
      GoogleAudioTranscriptionConfigSchema.safeParse({
        customVocabulary: [""],
      }).success
    ).toBe(false);

    // Response part audioTranscription shape parses cleanly
    const parsedPart = GooglePartSchema.parse({
      text: "Hello, world.",
      audioTranscription: {
        text: "Hello, world.",
        languageCode: "en",
        speakerLabel: "spk_1",
        words: [
          { word: "Hello,", startOffset: "0.120s", endOffset: "0.520s" },
          { word: "world.", startOffset: "0.520s", endOffset: "0.960s" },
        ],
      },
    });
    expect(parsedPart.audioTranscription?.languageCode).toBe("en");
    expect(parsedPart.audioTranscription?.speakerLabel).toBe("spk_1");
    expect(parsedPart.audioTranscription?.words).toHaveLength(2);
  });

  it("routes us/eu to rep hosts, single regions to {location}-aiplatform, global to aiplatform, and honors baseURL and auth", async () => {
    const calls: Array<{
      url: string;
      apiKey: string | null;
      auth: string | null;
    }> = [];
    const mockFetch = (async (
      input: string | URL | Request,
      init?: RequestInit
    ) => {
      const url = String(
        typeof input === "string" || input instanceof URL ? input : input.url
      );
      const headers = new Headers(init?.headers);
      calls.push({
        url,
        apiKey: headers.get("x-goog-api-key"),
        auth: headers.get("authorization"),
      });
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                role: "model",
                parts: [{ text: "ok", audioTranscription: { text: "ok" } }],
              },
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    }) as typeof fetch;

    const req = transcribeReq({ mode: "VERBATIM", wordTimestamp: true });

    const withApiKey = createGoogle({ apiKey: "key-123", fetch: mockFetch });
    await withApiKey.v1.projects.locations.publishers.google.models.generateContent(
      "my-project",
      "us",
      "gemini-transcribe-1",
      req
    );
    await withApiKey.v1.projects.locations.publishers.google.models.generateContent(
      "my-project",
      "eu",
      "gemini-transcribe-1",
      req
    );
    await withApiKey.v1.projects.locations.publishers.google.models.generateContent(
      "my-project",
      "us-central1",
      "gemini-2.5-flash",
      req
    );
    await withApiKey.v1.projects.locations.publishers.google.models.generateContent(
      "my-project",
      "global",
      "gemini-2.5-flash",
      req
    );

    const withOAuth = createGoogle({
      apiKey: "unused-key",
      oauthToken: "oauth-789",
      fetch: mockFetch,
    });
    await withOAuth.v1.projects.locations.publishers.google.models.generateContent(
      "my-project",
      "us",
      "gemini-transcribe-1",
      req
    );

    const withCustomBase = createGoogle({
      apiKey: "key-custom",
      baseURL: "https://proxy.example/vertex/v1",
      fetch: mockFetch,
    });
    await withCustomBase.v1.projects.locations.publishers.google.models.generateContent(
      "my-project",
      "us",
      "gemini-transcribe-1",
      req
    );

    // Multi-region rep routing also applies to predictLongRunning
    await withApiKey.v1.projects.locations.publishers.google.models.predictLongRunning(
      "my-project",
      "us",
      "veo-3.1-lite-generate-001",
      { instances: [{ prompt: "A boat" }] }
    );

    expect(calls).toEqual([
      {
        url: "https://aiplatform.us.rep.googleapis.com/v1/projects/my-project/locations/us/publishers/google/models/gemini-transcribe-1:generateContent",
        apiKey: "key-123",
        auth: null,
      },
      {
        url: "https://aiplatform.eu.rep.googleapis.com/v1/projects/my-project/locations/eu/publishers/google/models/gemini-transcribe-1:generateContent",
        apiKey: "key-123",
        auth: null,
      },
      {
        url: "https://us-central1-aiplatform.googleapis.com/v1/projects/my-project/locations/us-central1/publishers/google/models/gemini-2.5-flash:generateContent",
        apiKey: "key-123",
        auth: null,
      },
      {
        url: "https://aiplatform.googleapis.com/v1/projects/my-project/locations/global/publishers/google/models/gemini-2.5-flash:generateContent",
        apiKey: "key-123",
        auth: null,
      },
      {
        url: "https://aiplatform.us.rep.googleapis.com/v1/projects/my-project/locations/us/publishers/google/models/gemini-transcribe-1:generateContent",
        apiKey: null,
        auth: "Bearer oauth-789",
      },
      {
        url: "https://proxy.example/vertex/v1/projects/my-project/locations/us/publishers/google/models/gemini-transcribe-1:generateContent",
        apiKey: "key-custom",
        auth: null,
      },
      {
        url: "https://aiplatform.us.rep.googleapis.com/v1/projects/my-project/locations/us/publishers/google/models/veo-3.1-lite-generate-001:predictLongRunning",
        apiKey: "key-123",
        auth: null,
      },
    ]);
  });

  it("rejects invalid project, location, model, and Nano Banana guards on the regional leaf before fetch", async () => {
    let fetched = false;
    const google = createGoogle({
      apiKey: "key-123",
      fetch: (async () => {
        fetched = true;
        return new Response("{}");
      }) as typeof fetch,
    });
    const req = transcribeReq();

    await expect(
      google.v1.projects.locations.publishers.google.models.generateContent(
        " ",
        "us",
        "gemini-transcribe-1",
        req
      )
    ).rejects.toMatchObject({ name: "GoogleError", status: 400 });

    await expect(
      google.v1.projects.locations.publishers.google.models.generateContent(
        "my-project",
        "bad.host/evil",
        "gemini-transcribe-1",
        req
      )
    ).rejects.toMatchObject({ name: "GoogleError", status: 400 });

    await expect(
      google.v1.projects.locations.publishers.google.models.generateContent(
        "my-project",
        "us",
        "",
        req
      )
    ).rejects.toMatchObject({ name: "GoogleError", status: 400 });

    // Nano Banana 8K guard applies on regional generateContent too
    await expect(
      google.v1.projects.locations.publishers.google.models.generateContent(
        "my-project",
        "us",
        "gemini-transcribe-1",
        {
          contents: [{ role: "user", parts: [{ text: "hi" }] }],
          generationConfig: { imageConfig: { imageSize: "8K" } },
        }
      )
    ).rejects.toMatchObject({ name: "GoogleError", status: 400 });

    // Nano Banana 3 task guard rejects non-NB3 models
    await expect(
      google.v1.projects.locations.publishers.google.models.generateContent(
        "my-project",
        "us",
        "gemini-transcribe-1",
        {
          contents: [{ role: "user", parts: [{ text: "hi" }] }],
          generationConfig: { imageConfig: { task: "UPSCALE" } },
        }
      )
    ).rejects.toMatchObject({ name: "GoogleError", status: 400 });

    // Schema superRefine rejects SMART + wordTimestamp before fetch
    await expect(
      google.v1.projects.locations.publishers.google.models.generateContent(
        "my-project",
        "us",
        "gemini-transcribe-1",
        transcribeReq({ mode: "SMART", wordTimestamp: true })
      )
    ).rejects.toMatchObject({ name: "GoogleError", status: 400 });

    expect(fetched).toBe(false);
  });
});
