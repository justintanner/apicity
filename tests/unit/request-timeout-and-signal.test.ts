import { getEventListeners } from "node:events";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createTelegram } from "@apicity/telegram";
import { createZaiCoding } from "@apicity/zaicoding";

// `timeout` and the caller's own signal both end a request. The default
// timeout is only for a call without a signal: a caller that passes one says
// how long it may take, for a long poll or a long completion.

interface ClientOptions {
  timeout?: number;
  fetch: typeof fetch;
}
type Call = (options: ClientOptions, signal?: AbortSignal) => Promise<unknown>;

const CALLS: Array<[string, Call]> = [
  [
    "telegram",
    (options, signal) =>
      createTelegram({ botToken: "1:made-up", ...options }).getMe({}, signal),
  ],
  [
    "zaicoding",
    (options, signal) =>
      createZaiCoding({
        apiKey: "made-up",
        ...options,
      }).get.api.monitor.usage.quota.limit({ signal }),
  ],
];

// Never answers, and ends as fetch does when its signal aborts.
const neverAnswers: typeof fetch = (_input, init) =>
  new Promise((_resolve, reject) => {
    const signal = init?.signal;
    if (signal?.aborted) reject(signal.reason);
    signal?.addEventListener("abort", () => reject(signal.reason));
  });

// Answers at once, but its body ends only when the signal aborts.
const neverEnds: typeof fetch = async (_input, init) => {
  const signal = init?.signal;
  const body = new ReadableStream({
    start: (stream) =>
      signal?.addEventListener("abort", () => stream.error(signal.reason)),
  });
  return new Response(body);
};

// Answers at once, with a body that takes five seconds.
const answersSlowly =
  (status: number): typeof fetch =>
  async (_input, init) => {
    const body = new ReadableStream({
      start(stream) {
        const text = new TextEncoder().encode('{"message":"slow down"}');
        const timer = setTimeout(() => {
          stream.enqueue(text);
          stream.close();
        }, 5000);
        init?.signal?.addEventListener("abort", () => {
          clearTimeout(timer);
          stream.error(init.signal?.reason);
        });
      },
    });
    return new Response(body, { status });
  };

/** Resolves to "waiting" while the call has not ended after `ms`. */
async function stateAfter(ms: number, call: Promise<unknown>): Promise<string> {
  let state = "waiting";
  call.catch((error: unknown) => {
    state = String(error);
  });
  await vi.advanceTimersByTimeAsync(ms);
  return state;
}

describe("a request that gets no answer", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  describe.each(CALLS)("%s", (_name, call) => {
    it("ends on a timeout that is set, also with a signal", async () => {
      const { signal } = new AbortController();
      const options = { timeout: 1000, fetch: neverAnswers };

      const pending = call(options, signal);

      expect(await stateAfter(999, pending)).toBe("waiting");
      expect(await stateAfter(1, pending)).toMatch(/abort/i);
    });

    it("ends on the caller's signal before the timeout", async () => {
      const controller = new AbortController();
      const options = { timeout: 1000, fetch: neverAnswers };

      const pending = call(options, controller.signal);
      setTimeout(() => controller.abort(new Error("caller is done")), 500);

      expect(await stateAfter(499, pending)).toBe("waiting");
      expect(await stateAfter(1, pending)).toContain("caller is done");
    });

    it("ends on the caller's signal while the answer is read", async () => {
      const controller = new AbortController();

      const pending = call(
        { timeout: 1000, fetch: neverEnds },
        controller.signal
      );

      expect(await stateAfter(500, pending)).toBe("waiting");
      controller.abort(new Error("caller is done"));
      expect(await stateAfter(0, pending)).toContain("caller is done");
    });

    it("leaves nothing on the caller's signal", async () => {
      const { signal } = new AbortController();
      const answers = async (): Promise<Response> =>
        Response.json({ ok: true, result: {} });

      await call({ timeout: 1000, fetch: answers }, signal);

      expect(getEventListeners(signal, "abort")).toEqual([]);
    });

    it("does not start with a signal that has aborted", async () => {
      const signal = AbortSignal.abort(new Error("caller is done"));
      const options = { timeout: 1000, fetch: neverAnswers };

      expect(await stateAfter(0, call(options, signal))).toContain(
        "caller is done"
      );
    });

    it.each([2 ** 31, Number.MAX_SAFE_INTEGER])(
      "does not end at once on a timeout of %d",
      async (timeout) => {
        const { signal } = new AbortController();

        const pending = call({ timeout, fetch: neverAnswers }, signal);

        expect(await stateAfter(600_000, pending)).toBe("waiting");
      }
    );

    it("ends after 30 seconds without a signal or a timeout", async () => {
      const pending = call({ fetch: neverAnswers });

      expect(await stateAfter(29_999, pending)).toBe("waiting");
      expect(await stateAfter(1, pending)).toMatch(/abort/i);
    });

    it("has no default timeout with a signal", async () => {
      const controller = new AbortController();

      const pending = call({ fetch: neverAnswers }, controller.signal);

      expect(await stateAfter(600_000, pending)).toBe("waiting");
      controller.abort();
      expect(await stateAfter(0, pending)).toMatch(/abort/i);
    });
  });

  it.each([0, Infinity])(
    "has no limit in zaicoding for %d",
    async (timeout) => {
      const { signal } = new AbortController();
      const zaicoding = createZaiCoding({
        apiKey: "made-up",
        timeout,
        fetch: neverAnswers,
      });

      const pending = zaicoding.get.api.monitor.usage.quota.limit({ signal });

      expect(await stateAfter(600_000, pending)).toBe("waiting");
    }
  );

  // Its timeout is for the start of an answer, not for the time to read it.
  it.each([200, 429])(
    "reads all of a slow answer in zaicoding with status %d",
    async (status) => {
      const zaicoding = createZaiCoding({
        apiKey: "made-up",
        timeout: 1000,
        fetch: answersSlowly(status),
      });

      const outcome = zaicoding.get.api.monitor.usage.quota
        .limit()
        .then(JSON.stringify, String);
      await vi.advanceTimersByTimeAsync(5000);

      expect(await outcome).toContain("slow down");
    }
  );

  it("does not end a Telegram long poll at once on the longest timeout", async () => {
    const telegram = createTelegram({
      botToken: "1:made-up",
      timeout: 2 ** 31 - 1,
      fetch: neverAnswers,
    });

    const pending = telegram.getUpdates({ timeout: 50 });

    expect(await stateAfter(600_000, pending)).toBe("waiting");
  });

  it.each([
    ["the default timeout", undefined, 30_000],
    ["a timeout that is set", 1000, 1000],
  ])("gives a Telegram long poll %s on top", async (_what, timeout, ms) => {
    const telegram = createTelegram({
      botToken: "1:made-up",
      timeout,
      fetch: neverAnswers,
    });

    const pending = telegram.getUpdates({ timeout: 50 });

    expect(await stateAfter(50_000 + ms - 1, pending)).toBe("waiting");
    expect(await stateAfter(1, pending)).toMatch(/abort/i);
  });
});
