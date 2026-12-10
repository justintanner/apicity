import { describe, expect, it } from "vitest";
import { exchangeSucceeded } from "../../scripts/lib/exchange-succeeded.mjs";

function entry(status: unknown, body?: unknown, encoding?: string) {
  const text = typeof body === "string" ? body : JSON.stringify(body);
  return { response: { status, content: { text, encoding } } };
}

describe("exchangeSucceeded", () => {
  it.each([199, 301, 404, 429, 500, undefined, "invalid"])(
    "rejects HTTP %s even with a success envelope",
    (status) => {
      expect(exchangeSucceeded("kie", entry(status, { code: 200 }))).toBe(
        false
      );
    }
  );
  it.each([undefined, "data: [DONE]", "not JSON", null, [], 42])(
    "does not invent an envelope for %j",
    (body) => {
      expect(exchangeSucceeded("kie", entry(200, body))).toBe(true);
    }
  );
});
