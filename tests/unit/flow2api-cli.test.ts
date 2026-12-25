import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";

import { runEndpoint } from "../../packages/cli/src/main";
import {
  instantiateProvider,
  PROVIDERS,
  type ProviderOverrides,
} from "../../packages/cli/src/providers";

afterEach(() => {
  vi.unstubAllEnvs();
});

// The URL the instantiated provider's catalog read goes to.
async function catalogUrl(overrides: ProviderOverrides = {}): Promise<string> {
  const urls: string[] = [];
  const fetch: typeof globalThis.fetch = async (url) => {
    urls.push(String(url));
    return new Response(JSON.stringify({ object: "list", data: [] }), {
      headers: { "Content-Type": "application/json" },
    });
  };
  const provider = (await instantiateProvider(
    "flow2api",
    PROVIDERS.flow2api,
    undefined,
    { ...overrides, fetch }
  )) as { v1: { models(): Promise<unknown> } } | null;
  expect(provider).not.toBeNull();
  await provider!.v1.models();
  return urls[0];
}

describe("apicity flow2api base URL", () => {
  it("lists FLOW2API_BASE_URL as a setting, not a credential", () => {
    expect(PROVIDERS.flow2api).toMatchObject({
      envVar: "FLOW2API_API_KEY",
      settingsEnvVars: ["FLOW2API_BASE_URL"],
    });
  });

  it("passes FLOW2API_BASE_URL to the factory", async () => {
    vi.stubEnv("FLOW2API_API_KEY", "f2a-key");
    vi.stubEnv("FLOW2API_BASE_URL", "http://flow2api.example.test:8000");
    expect(await catalogUrl()).toBe(
      "http://flow2api.example.test:8000/v1/models"
    );
  });

  it("lets --base-url win over FLOW2API_BASE_URL", async () => {
    vi.stubEnv("FLOW2API_API_KEY", "f2a-key");
    vi.stubEnv("FLOW2API_BASE_URL", "http://flow2api.example.test:8000");
    expect(await catalogUrl({ baseURL: "http://override.example.test" })).toBe(
      "http://override.example.test/v1/models"
    );
  });

  it("falls back to the factory default when the setting is unset", async () => {
    vi.stubEnv("FLOW2API_API_KEY", "f2a-key");
    vi.stubEnv("FLOW2API_BASE_URL", "");
    expect(await catalogUrl()).toBe("http://localhost:8000/v1/models");
  });

  it("is not configured without FLOW2API_API_KEY", async () => {
    vi.stubEnv("FLOW2API_API_KEY", "");
    vi.stubEnv("FLOW2API_BASE_URL", "http://flow2api.example.test:8000");
    await expect(
      instantiateProvider("flow2api", PROVIDERS.flow2api)
    ).resolves.toBeNull();
  });
});

describe("apicity flow2api UNKNOWN_MODEL_KEY", () => {
  it("prints the provider's hint in the error envelope", async () => {
    vi.stubEnv("FLOW2API_API_KEY", "f2a-key");
    // Stands in for the server; --base-url wins over any FLOW2API_BASE_URL in
    // the environment, so no generation reaches a real one.
    const server = createServer((_req, res) => {
      res.writeHead(500, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          error: {
            code: 500,
            message:
              "Generation failed: Flow frontend RPC rejected: rpc=ogiZ0b, " +
              "code=[5, None, [['type.googleapis.com/google.rpc.ErrorInfo', " +
              "['UNKNOWN_MODEL_KEY']]]]",
            status: "INTERNAL",
          },
        })
      );
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const { port } = server.address() as AddressInfo;
    const out: string[] = [];
    const err: string[] = [];
    try {
      const exit = await runEndpoint(
        "flow2api",
        [
          "v1beta.models.generateContent",
          "--base-url",
          `http://127.0.0.1:${port}`,
          "--model",
          "nano-banana-3",
          "--data",
          JSON.stringify({
            contents: [{ role: "user", parts: [{ text: "a lake" }] }],
            generationConfig: {
              imageConfig: { aspectRatio: "16:9", imageSize: "4K" },
              thinkingConfig: { thinkingLevel: "HIGH" },
            },
          }),
        ],
        { out: (text) => out.push(text), err: (text) => err.push(text) },
        {
          stdoutIsTTY: false,
        }
      );

      expect(exit).toBe(7);
      expect(out).toEqual([]);
      expect(JSON.parse(err.join(""))).toMatchObject({
        ok: false,
        code: "api",
        error: expect.stringContaining("UNKNOWN_MODEL_KEY"),
        hint: expect.stringContaining(
          "model nano-banana-3, thinkingLevel HIGH, imageSize 4K"
        ),
        meta: { status: 500 },
      });
    } finally {
      server.closeAllConnections();
      server.close();
    }
  });
});
