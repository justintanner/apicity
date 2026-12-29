import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";

import { createTelegram, TelegramError } from "@apicity/telegram";
import type { TelegramProvider } from "@apicity/telegram";

describe("Telegram requests", () => {
  const servers: Server[] = [];

  afterEach(async () => {
    for (const server of servers.splice(0)) {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    }
  });

  async function telegramAnswering(
    status: number,
    body: string
  ): Promise<TelegramProvider> {
    const server = createServer((req, res) =>
      res.writeHead(status).end(body.replace("{url}", req.url ?? ""))
    );
    servers.push(server);
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve)
    );
    const { port } = server.address() as AddressInfo;
    return createTelegram({
      botToken: "123:made-up",
      baseURL: `http://127.0.0.1:${port}/bot{token}`,
    });
  }

  it.each([
    ["HTML", 502, "<h1>Bad Gateway</h1>", "<h1>Bad Gateway</h1>"],
    ["nothing", 504, "", null],
    ["JSON without a description", 500, "{}", {}],
  ])("keeps the status of an error with %s in it", async (...row) => {
    const [, status, sent, body] = row;
    const telegram = await telegramAnswering(status, sent);

    const error = await telegram.getMe().catch((reason: unknown) => reason);

    expect(error).toBeInstanceOf(TelegramError);
    expect(error).toMatchObject({
      status,
      body,
      message: `Telegram API error: ${status}`,
    });
  });

  it.each([
    ["text", "Cannot POST {url}"],
    ["JSON", '{"description":"no route for {url}"}'],
  ])(
    "hides the token when %s in an error repeats the address",
    async (...row) => {
      const telegram = await telegramAnswering(404, row[1]);

      const error = await telegram.getMe().catch((reason: unknown) => reason);

      expect(error).toMatchObject({ status: 404 });
      const { message, body } = error as TelegramError;
      const shown = message + JSON.stringify(body);
      expect(shown).toContain("/bot[REDACTED]/getMe");
      expect(shown).not.toContain("made-up");
    }
  );

  it("gives Telegram's own description and code", async () => {
    const answer = {
      ok: false,
      error_code: 429,
      description: "Too Many Requests: retry after 5",
      parameters: { retry_after: 5 },
    };
    const telegram = await telegramAnswering(429, JSON.stringify(answer));

    await expect(telegram.getMe()).rejects.toMatchObject({
      status: 429,
      body: answer,
      code: "429",
      message: "Telegram API error 429: Too Many Requests: retry after 5",
    });
  });
});
