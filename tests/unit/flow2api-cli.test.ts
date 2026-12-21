import { afterEach, describe, expect, it, vi } from "vitest";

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
