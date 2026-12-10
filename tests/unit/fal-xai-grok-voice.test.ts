import { describe, expect, it } from "vitest";
import { type FalXaiGrokVoiceRequest } from "@apicity/fal";
import { FalXaiGrokVoiceRequestSchema as schema } from "@apicity/fal/zod";
const payload = {
  audio_url: "data:audio/mpeg;base64,YXVkaW8=",
  prompt: "You are a concise Apicity route-test assistant.",
} satisfies FalXaiGrokVoiceRequest;
const valid = (extra: Record<string, unknown>) =>
  schema.safeParse({ ...payload, ...extra }).success;

describe("Grok Voice", () => {
  it("bounds domain and handle lists and rejects untyped tools", () => {
    for (const [tool, field, max] of [
      ["web_search", "allowed_domains", 5],
      ["web_search", "excluded_domains", 5],
      ["x_search", "allowed_x_handles", 20],
      ["x_search", "excluded_x_handles", 20],
    ] as const) {
      for (const n of [1, max])
        expect(
          valid({ tools: { [tool]: { [field]: Array(n).fill("example") } } })
        ).toBe(true);
      for (const n of [0, max + 1])
        expect(
          valid({ tools: { [tool]: { [field]: Array(n).fill("example") } } })
        ).toBe(false);
      expect(valid({ tools: { [tool]: { [field]: null } } })).toBe(true);
      expect(valid({ tools: { [tool]: { extra: true } } })).toBe(false);
    }
    expect(valid({ tools: { file_search: {} } })).toBe(false);
    expect(
      valid({
        tools: {
          x_search: {
            from_date: "2026-10-15",
            to_date: null,
            enable_video_understanding: true,
            enable_image_understanding: false,
          },
        },
      })
    ).toBe(true);
    expect(valid({ tools: { x_search: { from_date: "2026-02-30" } } })).toBe(
      false
    );
  });
  it("requires MCP server URL and label and mirrors nested bounds and defaults", () => {
    const server = {
      server_url: "https://example.com/mcp",
      server_label: "test",
    };
    const tool = (value: Record<string, unknown>) =>
      valid({ tools: { mcp_servers: [value] } });
    expect(tool(server)).toBe(true);
    for (const bad of [
      {},
      { server_url: server.server_url },
      { server_label: "test" },
      { ...server, server_label: "" },
      { ...server, server_label: "x".repeat(129) },
      { ...server, server_url: "invalid" },
      { ...server, allowed_tools: [] },
      { ...server, server_description: "x".repeat(2001) },
      { ...server, headers: { sample: 1 } },
      { ...server, extra: 1 },
    ])
      expect(tool(bad)).toBe(false);
    expect(
      tool({
        ...server,
        server_label: "x".repeat(128),
        server_description: "x".repeat(2000),
        allowed_tools: ["search"],
        headers: { sample: "test" },
        authorization: null,
        enabled: false,
      })
    ).toBe(true);
    const parsed = schema.parse({
      ...payload,
      tools: { mcp_servers: [server] },
    });
    expect(parsed.tools.mcp_servers?.[0].enabled).toBe(true);
    expect(parsed.tools.mcp_servers?.[0].headers).toBeNull();
  });
  it("rejects domain protocols/paths and reversed date ranges from free probes", () => {
    for (const domain of ["https://example.com", "example.com/path"])
      expect(
        valid({ tools: { web_search: { allowed_domains: [domain] } } })
      ).toBe(false);
    expect(
      valid({
        tools: { x_search: { from_date: "2026-10-16", to_date: "2026-10-15" } },
      })
    ).toBe(false);
    expect(
      valid({
        tools: { x_search: { from_date: "2026-10-15", to_date: "2026-10-15" } },
      })
    ).toBe(true);
  });
});
