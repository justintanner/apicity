import { describe, expect, it } from "vitest";
import {
  OpenLigaDBError,
  buildOpenLigaDBPath,
  createOpenLigaDB,
  createOpenLigaDBRequest,
} from "../../packages/provider/openligadb/src/index";

describe("OpenLigaDB provider core", () => {
  it("encodes path segments", () => {
    expect(buildOpenLigaDBPath("getmatchdata", "bl 1/ä")).toBe(
      "/getmatchdata/bl%201%2F%C3%A4"
    );
  });

  it("returns null for empty success bodies by default", async () => {
    const request = createOpenLigaDBRequest({
      fetch: async () => new Response("", { status: 200 }),
    });

    await expect(request({ path: "/empty" })).resolves.toBeNull();
  });

  it("propagates caller aborts to the injected fetch signal", async () => {
    const controller = new AbortController();
    controller.abort();

    const provider = createOpenLigaDB({
      fetch: async (_input, init) => {
        expect(init?.signal).toBeDefined();
        expect(init?.signal?.aborted).toBe(true);
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      },
    });

    await provider.swagger.v1.swaggerJson(controller.signal);
  });

  it("aborts requests when the timeout elapses", async () => {
    let aborted = false;
    const request = createOpenLigaDBRequest({
      timeout: 1,
      fetch: async (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener(
            "abort",
            () => {
              aborted = true;
              reject(
                new DOMException("The operation was aborted.", "AbortError")
              );
            },
            { once: true }
          );
        }),
    });

    await expect(request({ path: "/slow" })).rejects.toBeInstanceOf(
      OpenLigaDBError
    );
    expect(aborted).toBe(true);
  });
});
