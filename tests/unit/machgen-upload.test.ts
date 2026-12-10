import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import { once } from "node:events";
import { describe, expect, it } from "vitest";
import {
  createMachGen,
  MachGenUpscaleQuoteRequestSchema,
} from "@apicity/machgen";

async function withServer(
  handler: (req: IncomingMessage, res: ServerResponse) => void,
  run: (baseURL: string) => Promise<void>
) {
  const server = createServer(handler);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("No address");
  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

describe("MachGen upload transport", () => {
  it("accepts a returned upload reference in an upscale quote", () => {
    const request = {
      model: "Topaz-Video-Precision",
      task_type: "UPSCALE",
      prompt: "",
      src_video_urls: ["@input/owner/id__seedance-ref.mp4"],
      video_config: { height: 1080, duration_secs: 4 },
      upscale_config: { engine: "proteus" },
    };
    expect(MachGenUpscaleQuoteRequestSchema.safeParse(request).success).toBe(
      true
    );
    expect(
      MachGenUpscaleQuoteRequestSchema.safeParse({
        ...request,
        src_video_urls: ["@input/"],
      }).success
    ).toBe(false);
  });

  it("retains status/detail and redacts upstream key echoes", async () => {
    await withServer(
      (_req, res) => {
        res.writeHead(413, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ detail: "too large local-secret" }));
      },
      async (baseURL) => {
        const client = createMachGen({ baseURL, apiKey: "local-secret" });
        await expect(
          client.api.v0.upload({ file: new Blob(["x"]), filename: "x" })
        ).rejects.toMatchObject({
          status: 413,
          detail: "too large [REDACTED]",
          body: { detail: "too large [REDACTED]" },
        });
      }
    );
  });

  it.each(["timeout", "abort"])("maps %s without retrying", async (mode) => {
    let calls = 0;
    await withServer(
      (_req, _res) => {
        calls++;
      },
      async (baseURL) => {
        const client = createMachGen({
          baseURL,
          apiKey: "local-key",
          timeout: mode === "timeout" ? 100 : 10000,
        });
        const controller = new AbortController();
        const timer =
          mode === "abort"
            ? setTimeout(() => controller.abort(), 100)
            : undefined;
        try {
          await expect(
            client.api.v0.upload(
              { file: new Blob(["x"]), filename: "x" },
              controller.signal
            )
          ).rejects.toMatchObject({ status: mode === "timeout" ? 408 : 499 });
          expect(calls).toBe(1);
        } finally {
          clearTimeout(timer);
        }
      }
    );
  });
});
