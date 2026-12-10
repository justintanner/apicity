import { describe, it, expect } from "vitest";

import {
  createReplayStore,
  mintOtp,
  type PayGateConfig,
} from "../../packages/provider/cost/src/paygate";
import { withPaidGate } from "../../packages/provider/cost/src/with-paid-gate";
import { withPaidGate as withPaidGateFromIndex } from "@apicity/cost";

// Re-export sanity: the package index reaches the same symbol.
describe("withPaidGate — module wiring", () => {
  it("re-exports through the package index", () => {
    expect(withPaidGateFromIndex).toBe(withPaidGate);
  });
});

const SECRET = "test-secret";

/**
 * A configured pay gate with its own replay store. With a valid secret, a
 * paid-leaf invocation that lacks an OTP throws `PayGateError("otp-missing")`,
 * and one with a valid OTP passes through to the underlying leaf — exactly
 * what we need to assert "the leaf was routed through the gate".
 */
function makeConfig(): PayGateConfig {
  return { secret: SECRET, replayStore: createReplayStore() };
}

const schema = { __schemaTag: "createTask" } as const;

function buildKieLikeTree() {
  const createTask = Object.assign(
    async (_req: unknown) => ({ data: { taskId: "stub" } }),
    { schema }
  );
  const downloadUrl = Object.assign(
    async (_req: unknown) => ({ data: { url: "stub" } }),
    { schema: { __schemaTag: "downloadUrl" } as const }
  );
  const recordInfo = async (_taskId: string) => ({ data: { status: "ok" } });
  return {
    veo: { generate: async () => ({}) },
    modelInputSchemas: { foo: { type: "image" } },
    post: {
      api: {
        v1: {
          jobs: { createTask },
          common: { downloadUrl },
        },
      },
    },
    get: {
      api: {
        v1: {
          jobs: { recordInfo },
        },
      },
    },
  };
}

describe("withPaidGate — walker", () => {
  it("passes a paid leaf through the gate with a valid OTP", async () => {
    const tree = buildKieLikeTree();
    const wrapped = withPaidGate("kie", tree, { config: makeConfig() });
    const request = { model: "x" };
    const otp = mintOtp(SECRET, {
      dotPath: "api.v1.jobs.createTask",
      request,
    });
    const out = await (
      wrapped.post.api.v1.jobs.createTask as unknown as (
        req: unknown,
        approval: { otp: string }
      ) => Promise<unknown>
    )(request, { otp });
    expect(out).toEqual({ data: { taskId: "stub" } });
  });

  it("preserves callable-namespace children (root callable + nested fns)", async () => {
    // Synthetic: a callable namespace where the function itself is the leaf
    // and its `.list` child is a separate callable.
    const list = Object.assign(async () => ["a", "b"], {
      schema: { __schemaTag: "list" } as const,
    });
    const root = Object.assign(async (_req: unknown) => ({ ok: true }), {
      schema: { __schemaTag: "root" } as const,
      list,
    });
    const tree = { post: { v1: { models: root } } };
    const wrapped = withPaidGate("openai", tree, { config: makeConfig() });
    // root is free → still callable and identity-equivalent in behavior
    const out = await wrapped.post.v1.models({});
    expect(out).toEqual({ ok: true });
    // child preserved and callable
    const items = await (
      wrapped.post.v1.models as unknown as { list: () => Promise<string[]> }
    ).list();
    expect(items).toEqual(["a", "b"]);
    // .schema preserved on both root and child
    expect(
      (wrapped.post.v1.models as unknown as { schema: unknown }).schema
    ).toBeDefined();
    expect(
      (
        wrapped.post.v1.models as unknown as {
          list: { schema: unknown };
        }
      ).list.schema
    ).toBeDefined();
  });
});
