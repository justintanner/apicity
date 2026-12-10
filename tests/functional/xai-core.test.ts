// Unit tests for xAI core provider (xai.ts) — mocked fetch, no real API calls
import { describe, it, expect } from "vitest";
import { createXai, XaiError } from "../../packages/provider/xai/src/index";

describe("xAI provider core", () => {
  describe("provider initialization", () => {
    it("creates provider with apiKey", () => {
      const provider = createXai({ apiKey: "sk-test-key" });
      expect(provider.post).toBeDefined();
      expect(provider.get).toBeDefined();
      expect(provider.delete).toBeDefined();
      expect(provider.put).toBeDefined();
      expect(provider.patch).toBeDefined();
      expect(provider.ws).toBeDefined();
    });

    it("creates provider with managementApiKey", () => {
      const provider = createXai({
        apiKey: "sk-test-key",
        managementApiKey: "sk-mgmt-key",
      });
      expect(provider).toBeDefined();
    });
  });

  describe("makeRequest with mocked fetch", () => {
    it("throws XaiError on 401 unauthorized", async () => {
      const mockFetch = async () =>
        new Response(JSON.stringify({ error: { message: "Unauthorized" } }), {
          status: 401,
          headers: { "Content-Type": "application/json" },
        });

      const provider = createXai({ apiKey: "sk-my-key", fetch: mockFetch });
      await expect(provider.get.v1.models()).rejects.toThrow(XaiError);
    });
  });

  describe("management API requests", () => {
    it("sends management request with managementApiKey", async () => {
      let capturedHeaders: Record<string, string> = {};

      const mockFetch = async (
        input: RequestInfo | URL,
        init?: RequestInit
      ) => {
        capturedHeaders = Object.fromEntries(
          new Headers(init?.headers).entries()
        );
        return new Response(
          JSON.stringify({ collections: [], pagination_token: null }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }
        );
      };

      const provider = createXai({
        apiKey: "sk-api-key",
        managementApiKey: "sk-mgmt-key",
        fetch: mockFetch,
      });
      await provider.get.managementApi.v1.collections();

      expect(capturedHeaders["authorization"]).toBe("Bearer sk-mgmt-key");
    });

    it("uses apiKey as fallback for management requests", async () => {
      let capturedHeaders: Record<string, string> = {};

      const mockFetch = async (
        input: RequestInfo | URL,
        init?: RequestInit
      ) => {
        capturedHeaders = Object.fromEntries(
          new Headers(init?.headers).entries()
        );
        return new Response(
          JSON.stringify({ collections: [], pagination_token: null }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }
        );
      };

      const provider = createXai({
        apiKey: "sk-api-key",
        fetch: mockFetch,
      });
      await provider.get.managementApi.v1.collections();

      expect(capturedHeaders["authorization"]).toBe("Bearer sk-api-key");
    });
  });
});
