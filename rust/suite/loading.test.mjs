import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { moduleAt } from "../bindings/js/runtime/module.js";

// CI rebuilds the Workers binaries on a different host. Check the
// committed pairs before substituting the runner's output in both places.
test("inline source matches the static Workers import", async () => {
  for (const kind of ["core", "cost", "har"]) {
    const dir = kind === "core" ? "runtime" : kind;
    const base = new URL(`../bindings/js/${dir}/`, import.meta.url);
    const file = new URL(`apicity_${kind}.wasm`, base);
    const { default: encoded } = await import(new URL("inline.js", base));
    assert.ok(encoded === fs.readFileSync(file, "base64"), kind);
  }
});

// Observe actual synchronous compilations without replacing the module.
test("clients, schemas, constants and errors stay cold until first use", async () => {
  const Module = WebAssembly.Module;
  let compiled = 0;
  WebAssembly.Module = new Proxy(Module, {
    construct(target, args) {
      compiled++;
      return Reflect.construct(target, args);
    },
  });
  try {
    const { createBinance, BinanceError } =
      await import("../bindings/js/binance/index.js");
    const { BinanceAvgPriceRequestSchema } =
      await import("../bindings/js/binance/zod.js");
    const { XAI_GROK_IMAGINE_VIDEO } =
      await import("../bindings/js/xai/zod.js");
    const cost = await import("../bindings/js/cost/index.js");
    const har = await import("../bindings/js/har/index.js");
    const client = createBinance();
    assert.ok(new BinanceError("test") instanceof Error);
    assert.equal(XAI_GROK_IMAGINE_VIDEO, "grok-imagine-video");
    assert.equal(typeof client.api.v3.time, "function");
    assert.equal(typeof cost.GRANT_TOKEN_PREFIX, "string");
    assert.equal(typeof har.REDACTED_HAR_VALUE, "string");
    assert.equal(compiled, 0);
    assert.equal(BinanceAvgPriceRequestSchema.safeParse({}).success, false);
    assert.equal(
      BinanceAvgPriceRequestSchema.parse({ symbol: "ETH" }).symbol,
      "ETH"
    );
    assert.equal(compiled, 1);
    assert.equal(cost.parseTtl("1h"), 3600);
    assert.equal(compiled, 2);
    assert.equal(
      har.responseObject({ response: { content: { text: "{}" } } }) instanceof
        Object,
      true
    );
    assert.equal(compiled, 3);
    await Promise.all([har.init(), cost.init()]);
    assert.equal(compiled, 3);
  } finally {
    WebAssembly.Module = Module;
  }
});

test("optional initialization accepts bytes or a compiled module and retries failures", async () => {
  const bytes = Uint8Array.of(0, 97, 115, 109, 1, 0, 0, 0);
  const compiled = new WebAssembly.Module(bytes);
  for (const supplied of [bytes, compiled]) {
    const bridge = moduleAt("test", "invalid");
    await assert.rejects(
      bridge.init(new Uint8Array()),
      WebAssembly.CompileError
    );
    const loading = bridge.init(supplied);
    assert.equal(bridge.init(), loading);
    assert.equal(bridge.loadNow(), false);
    await loading;
    assert.equal(bridge.loadNow(), true);
  }
  assert.equal(moduleAt("test", compiled).loadNow(), true);
});
