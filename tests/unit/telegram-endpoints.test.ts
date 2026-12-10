import { describe, expect, it, vi } from "vitest";

import { createTelegram } from "../../packages/provider/telegram/src";

function telegramResponse(result: unknown): Response {
  return new Response(JSON.stringify({ ok: true, result }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

function jsonBody(init: RequestInit): Record<string, unknown> {
  expect(typeof init.body).toBe("string");
  return JSON.parse(init.body as string) as Record<string, unknown>;
}

describe("Telegram endpoint wiring", () => {
  it("posts JSON requests to the bot-token URL", async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      telegramResponse({
        message_id: 1,
        date: 1770300000,
        chat: { id: 42, type: "private" },
        text: "hello",
      })
    );
    const telegram = createTelegram({
      botToken: "123456:ABC-DEF",
      fetch: mockFetch,
    });

    const result = await telegram.sendMessage({
      chat_id: 42,
      text: "hello",
    });

    expect(result.result.text).toBe("hello");
    const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.telegram.org/bot123456:ABC-DEF/sendMessage");
    expect(init.method).toBe("POST");
    expect(init.headers).toEqual({ "Content-Type": "application/json" });
    expect(jsonBody(init)).toEqual({ chat_id: 42, text: "hello" });
  });

  it("posts no-parameter methods with empty JSON bodies", async () => {
    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce(telegramResponse({ first_name: "Apicity" }))
      .mockResolvedValueOnce(telegramResponse({ pending_update_count: 0 }))
      .mockResolvedValueOnce(telegramResponse(true))
      .mockResolvedValueOnce(telegramResponse(true));
    const telegram = createTelegram({
      botToken: "123456:ABC-DEF",
      baseURL: "https://telegram.local/bot{token}",
      fetch: mockFetch,
    });

    await telegram.getMe();
    await telegram.getWebhookInfo();
    await telegram.logOut();
    await telegram.close();

    expect(
      (mockFetch.mock.calls as Array<[string, RequestInit]>).map(([url]) => url)
    ).toEqual([
      "https://telegram.local/bot123456:ABC-DEF/getMe",
      "https://telegram.local/bot123456:ABC-DEF/getWebhookInfo",
      "https://telegram.local/bot123456:ABC-DEF/logOut",
      "https://telegram.local/bot123456:ABC-DEF/close",
    ]);
    for (const [, init] of mockFetch.mock.calls as Array<
      [string, RequestInit]
    >) {
      expect(init.headers).toEqual({ "Content-Type": "application/json" });
      expect(jsonBody(init)).toEqual({});
    }
  });

  it("uses multipart form data for top-level and nested Blob uploads", async () => {
    const mockFetch = vi.fn().mockResolvedValue(telegramResponse(true));
    const telegram = createTelegram({ botToken: "test", fetch: mockFetch });
    const photo = new Blob(["photo"], { type: "image/png" });
    const thumb = new Blob(["thumb"], { type: "image/jpeg" });

    await telegram.sendMediaGroup({
      chat_id: "@fixture",
      media: [
        { type: "photo", media: photo, thumbnail: thumb, caption: "local" },
        { type: "photo", media: "https://example.com/remote.png" },
      ],
    });

    const [, init] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(init.headers).toBeUndefined();
    expect(init.body).toBeInstanceOf(FormData);
    const form = init.body as FormData;
    expect(form.get("chat_id")).toBe("@fixture");
    expect(form.get("media_0_media")).toBeInstanceOf(Blob);
    expect(form.get("media_0_thumbnail")).toBeInstanceOf(Blob);
    expect(JSON.parse(String(form.get("media")))).toEqual([
      {
        type: "photo",
        media: "attach://media_0_media",
        thumbnail: "attach://media_0_thumbnail",
        caption: "local",
      },
      { type: "photo", media: "https://example.com/remote.png" },
    ]);
  });
});
