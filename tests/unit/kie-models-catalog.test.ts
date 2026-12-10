import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createKie, KieError, withRetry } from "@apicity/kie";
import { KIE_MODEL_TASK_TYPES } from "@apicity/kie/zod";

/**
 * `get.api.v1.models` with an injected fetch: no network, no recording. Pins
 * the request line, the credential header and each way the leaf must reject
 * rather than resolve (ac-cygxx7 REQ-001, REQ-006, REQ-007 item 5). The
 * envelopes are the ones KIE returned to the requirements-stage probes.
 */
interface Seen {
  url: string;
  method: string;
  headers: Record<string, string>;
}

// Answers the i-th call with the i-th responder (the last one repeats).
function stub(...responders: Array<() => Response>) {
  const seen: Seen[] = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const headers: Record<string, string> = {};
    for (const [name, value] of Object.entries(
      (init?.headers ?? {}) as Record<string, string>
    )) {
      headers[name.toLowerCase()] = value;
    }
    seen.push({ url: String(input), method: init?.method ?? "GET", headers });
    return responders[Math.min(seen.length, responders.length) - 1]();
  }) as typeof fetch;
  return {
    seen,
    provider: createKie({ apiKey: "test-key", fetch: fetchImpl }),
  };
}

function json(body: unknown, status = 200): () => Response {
  return () =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    });
}

const CATALOG = {
  code: 200,
  msg: "success",
  data: {
    total: 1,
    models: [
      {
        model: "kling/v2-1-master-text-to-video",
        slug: "kling/v2-1-master-text-to-video",
        title: "Kling 2.1 Master",
        provider: "Kling",
        taskType: ["Text to Video"],
        description: null,
        pricingDesc: "A 5-second video costs 160 credits ($0.80).",
      },
    ],
  },
};

const RATE_LIMITED = {
  code: 429,
  msg: "Your call frequency is too high. Please try again later.",
  data: null,
};

// The committed recording KIE_MODEL_TASK_TYPES was filled from (OQ-4).
const CATALOG_HAR =
  "tests/recordings/kie_2079838932/models-catalog_3489975681/recording.har";

describe("kie get.api.v1.models (injected fetch)", () => {
  it("sends one comma-joined taskType, then provider and q, encoded", async () => {
    const { seen, provider } = stub(json(CATALOG));
    await provider.get.api.v1.models({ taskType: "Text to Video" });
    await provider.get.api.v1.models({
      q: "master & more",
      provider: "Black Forest Labs",
      taskType: ["Text to Video", "Image to Video"],
    });
    await provider.get.api.v1.models({ taskType: ["", "Chat"] });

    expect(seen.map((call) => call.url)).toEqual([
      "https://api.kie.ai/api/v1/models?taskType=Text%20to%20Video",
      "https://api.kie.ai/api/v1/models?taskType=Text%20to%20Video,Image%20to%20Video&provider=Black%20Forest%20Labs&q=master%20%26%20more",
      "https://api.kie.ai/api/v1/models?taskType=Chat",
    ]);
    for (const call of seen) expect(call.url).not.toContain(" ");
  });

  it("enumerates the recorded catalog's task types in first-appearance order", () => {
    const har = JSON.parse(readFileSync(CATALOG_HAR, "utf8")) as {
      log: { entries: Array<{ response: { content: { text: string } } }> };
    };
    const body = JSON.parse(har.log.entries[0].response.content.text) as {
      data: { models: Array<{ taskType: string[] }> };
    };
    const recorded: string[] = [];
    for (const model of body.data.models) {
      for (const type of model.taskType) {
        if (!recorded.includes(type)) recorded.push(type);
      }
    }

    // Same members first, so a reorder-only change fails only the ordered
    // pin below (REQ-001 item 5 is an ordered clause; ac-cygxx7 A-1).
    expect(new Set(KIE_MODEL_TASK_TYPES)).toEqual(new Set(recorded));
    expect([...KIE_MODEL_TASK_TYPES]).toEqual(recorded);
  });

  it("carries the key only as `Authorization: Bearer`", async () => {
    const { seen, provider } = stub(json(CATALOG));
    await provider.get.api.v1.models();

    expect(seen[0].headers.authorization).toBe("Bearer test-key");
    expect(seen[0].headers.apikey).toBeUndefined();
    expect(seen[0].headers["x-api-key"]).toBeUndefined();
  });

  it("rejects the 429 envelope, which withRetry retries", async () => {
    const { provider } = stub(json(RATE_LIMITED));
    await expect(provider.get.api.v1.models()).rejects.toMatchObject({
      name: "KieError",
      status: 429,
    } satisfies Partial<KieError>);

    const retried = stub(json(RATE_LIMITED), json(CATALOG));
    const models = withRetry(retried.provider.get.api.v1.models, {
      retries: 1,
      baseMs: 0,
      jitter: false,
    });
    await expect(models({})).resolves.toEqual(CATALOG);
    expect(retried.seen).toHaveLength(2);
  });

  it("rejects a success envelope that is missing its payload", async () => {
    const { provider } = stub(json({ code: 200, msg: "success", data: null }));
    const error = await provider.get.api.v1.models().catch((e: unknown) => e);

    expect(error).toBeInstanceOf(KieError);
    expect((error as KieError).message).toContain("missing its payload");
    expect((error as KieError).status).toBe(500);

    const codeless = stub(json({ msg: "success", data: CATALOG.data }));
    await expect(codeless.provider.get.api.v1.models()).rejects.toMatchObject({
      name: "KieError",
      status: 500,
    } satisfies Partial<KieError>);

    for (const data of [{ total: 0 }, { total: 0, models: null }]) {
      const partial = stub(json({ code: 200, msg: "success", data }));
      await expect(partial.provider.get.api.v1.models()).rejects.toThrow(
        "missing its payload"
      );
    }
  });
});
