import { afterEach, describe, expect, it } from "vitest";
import { createFlow2Api, Flow2ApiError } from "@apicity/flow2api";
import { setupPolly, teardownPolly, type PollyContext } from "../harness";
import {
  FLOW2API_LOCAL_ORIGIN,
  openFlow2ApiForwarder,
  type Flow2ApiForwarder,
} from "../flow2api-helpers";

// Both recordings call the factory's default origin, localhost:8000; outside
// replay the forwarder pipes it to FLOW2API_BASE_URL, so no cassette names
// the server they were recorded against.
describe("flow2api model catalog integration", () => {
  let ctx: PollyContext;
  let forwarder: Flow2ApiForwarder | undefined;
  afterEach(async () => {
    await teardownPolly(ctx);
    await forwarder?.close();
    forwarder = undefined;
  });

  it("lists the server's model catalog", async () => {
    ctx = setupPolly("flow2api/models");
    forwarder = await openFlow2ApiForwarder(ctx, "flow2api/models");
    const client = createFlow2Api({
      apiKey: process.env.FLOW2API_API_KEY ?? "flow2api-test-key",
    });
    const response = await client.v1.models();

    expect(response.object).toBe("list");
    expect(response.data.length).toBeGreaterThan(0);
    for (const model of response.data) {
      expect(typeof model.id).toBe("string");
      expect(model.object).toBe("model");
      expect(model.owned_by).toBe("flow2api");
      expect(typeof model.description).toBe("string");
    }
    const ids = response.data.map((model) => model.id);
    // The image model the operator's lanes use, and the Omni video model.
    expect(ids).toContain("nano-banana-3");
    expect(ids).toContain("omni-1.2-flash");
  });

  it("lists the base model aliases at v1.models.aliases", async () => {
    ctx = setupPolly("flow2api/models-aliases");
    forwarder = await openFlow2ApiForwarder(ctx);
    const client = createFlow2Api({
      apiKey: process.env.FLOW2API_API_KEY ?? "flow2api-test-key",
    });
    const response = await client.v1.models.aliases();

    expect(response.object).toBe("list");
    expect(response.data.length).toBeGreaterThan(0);
    for (const alias of response.data) {
      expect(typeof alias.id).toBe("string");
      expect(alias.object).toBe("model");
      expect(alias.owned_by).toBe("flow2api");
      expect(typeof alias.description).toBe("string");
      expect(alias.is_alias).toBe(true);
    }
    // The Omni video model is a canonical alias that takes durationSeconds.
    const omni = response.data.find((alias) => alias.id === "omni-1.2-flash");
    expect(omni?.description).toContain("durationSeconds");
  });

  it("lists the catalog in Gemini shape at v1beta.models", async () => {
    ctx = setupPolly("flow2api/v1beta-models");
    forwarder = await openFlow2ApiForwarder(ctx);
    const client = createFlow2Api({
      apiKey: process.env.FLOW2API_API_KEY ?? "flow2api-test-key",
    });
    const response = await client.v1beta.models();

    expect(response.models.length).toBeGreaterThan(0);
    for (const model of response.models) {
      expect(model.name).toBe(`models/${model.displayName}`);
      expect(typeof model.description).toBe("string");
      expect(model.version).toBe("flow2api");
      expect(model.inputTokenLimit).toBe(0);
      expect(model.outputTokenLimit).toBe(0);
      expect(model.supportedGenerationMethods).toEqual([
        "generateContent",
        "streamGenerateContent",
      ]);
    }
    expect(response.models.map((model) => model.name)).toContain(
      "models/nano-banana-3"
    );
  });

  it("retrieves one listed model at v1beta.models.retrieve", async () => {
    ctx = setupPolly("flow2api/v1beta-models-retrieve");
    forwarder = await openFlow2ApiForwarder(ctx);
    const client = createFlow2Api({
      apiKey: process.env.FLOW2API_API_KEY ?? "flow2api-test-key",
    });

    await expect(
      client.v1beta.models.retrieve("nano-banana-3")
    ).resolves.toEqual({
      name: "models/nano-banana-3",
      displayName: "nano-banana-3",
      description: "Nano Banana 3",
      version: "flow2api",
      inputTokenLimit: 0,
      outputTokenLimit: 0,
      supportedGenerationMethods: ["generateContent", "streamGenerateContent"],
    });
  });

  it("rejects an unknown model id with a Gemini-style 404", async () => {
    ctx = setupPolly("flow2api/v1beta-models-retrieve-unknown");
    forwarder = await openFlow2ApiForwarder(ctx);
    const client = createFlow2Api({
      apiKey: process.env.FLOW2API_API_KEY ?? "flow2api-test-key",
    });
    const error = await client.v1beta.models
      .retrieve("no-such-model")
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(Flow2ApiError);
    expect(error).toMatchObject({
      status: 404,
      body: {
        error: {
          code: 404,
          message: "Model not found: no-such-model",
          status: "NOT_FOUND",
        },
      },
      message: "Flow2API error 404: Model not found: no-such-model",
    });
  });

  it("rejects an invalid key with Flow2ApiError", async () => {
    ctx = setupPolly("flow2api/invalid-key");
    forwarder = await openFlow2ApiForwarder(ctx, "flow2api/invalid-key");
    const client = createFlow2Api({
      apiKey: "flow2api-invalid-key-0000000000",
      baseURL: FLOW2API_LOCAL_ORIGIN,
    });
    const error = await client.v1.models().catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(Flow2ApiError);
    expect(error).toMatchObject({
      status: 401,
      body: { detail: "Invalid API key" },
      message: "Flow2API error 401: Invalid API key",
    });
  });
});
