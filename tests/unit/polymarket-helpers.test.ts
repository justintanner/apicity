import { describe, it, expect } from "vitest";
import {
  formatErrorMessage,
  readErrorBody,
} from "../../packages/provider/polymarket/src/_helpers";

describe("formatErrorMessage", () => {
  it("formats string body", () => {
    const result = formatErrorMessage(404, "Not found");
    expect(result).toBe("Polymarket API error 404: Not found");
  });

  it("formats object body with error field", () => {
    const result = formatErrorMessage(500, { error: "Server error" });
    expect(result).toBe("Polymarket API error 500: Server error");
  });

  it("returns generic message for empty string body", () => {
    const result = formatErrorMessage(500, "");
    expect(result).toBe("Polymarket API error: 500");
  });

  it("returns generic message for object without error or message", () => {
    const result = formatErrorMessage(500, { code: 123 });
    expect(result).toBe("Polymarket API error: 500");
  });
});

describe("readErrorBody", () => {
  it("returns null when text parsing fails", async () => {
    const response = {
      headers: new Headers(),
      json: () => Promise.resolve({}),
      text: () => Promise.reject(new Error("Read error")),
    } as unknown as Response;
    const result = await readErrorBody(response);
    expect(result).toBe(null);
  });
});
