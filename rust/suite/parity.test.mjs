import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  comparisonProgram,
  schemaConsumer,
  schemaGenerics,
} from "./declarations.mjs";
import { compare, schemaComparison, surface } from "./compare.mjs";
import { checkCounts, formatCounts, suiteCounts } from "./counts.mjs";

test("a gap may shrink or stay positive, but a different gap cannot grow", () => {
  const limits = formatCounts({ "types.missing": 2, "runtime.missing": 1 });
  checkCounts(limits, { "types.missing": 1, "runtime.missing": 1 });
  assert.throws(
    () =>
      checkCounts(limits, {
        "types.missing": 0,
        "runtime.missing": 2,
      }),
    /runtime\.missing 1 -> 2/
  );
});

test("incomplete or duplicated measurements fail closed", () => {
  const limits = formatCounts({ missing: 2 });
  assert.throws(() => checkCounts(limits, {}), /unmeasured/);
  assert.throws(
    () => checkCounts(limits, { missing: 1, other: 0 }),
    /No baseline/
  );
  assert.throws(
    () => checkCounts(limits + "missing\t3\n", { missing: 1 }),
    /Invalid/
  );
  assert.throws(() => checkCounts(limits, { missing: NaN }), /regressed/);
});

test("a blocked suite counts runnable cases, including duplicate names, just once", () => {
  const file = "tests/unit/example.test.ts";
  const ordinary = new Map([
    [
      file,
      {
        tests: [
          { name: "same", state: "passed" },
          { name: "same", state: "failed" },
          { name: "live", state: "skipped" },
        ],
      },
    ],
  ]);
  const row = {
    file,
    tests: [],
    error: "Package source unavailable: packages/cli/src/schema.ts",
  };
  assert.deepEqual(suiteCounts([row], ordinary), {
    failed: 2,
    blocked: 2,
    schemas: [],
  });
  assert.throws(() => suiteCounts([row]), /unavailable/);
  assert.throws(
    () => suiteCounts([{ ...row, error: "unrelated" }], ordinary),
    /unrelated/
  );
  assert.throws(
    () => suiteCounts([{ file, tests: [] }], ordinary),
    /Incomplete/
  );
});

test("schema failures are a subset of failed tests", () => {
  const tests = [
    {
      name: "composition",
      state: "failed",
      message: "BodySchema.pick is not a function",
    },
    { name: "status", state: "failed", message: "wrong status" },
    { name: "ok", state: "passed" },
  ];
  assert.deepEqual(suiteCounts([{ file: "a", tests }]), {
    failed: 2,
    blocked: 0,
    schemas: [["a", "composition"]],
  });
});

test("same-version packages retain distinct submodules and nested callable types", (t) => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "apicity-face-"));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  const files = [];
  for (const [dir, type] of [
    ["packages", "string"],
    ["generated", '"one"'],
  ]) {
    const pkg = path.join(temp, dir, "node_modules/@apicity/example");
    fs.mkdirSync(pkg, { recursive: true });
    fs.writeFileSync(
      path.join(pkg, "package.json"),
      JSON.stringify({
        name: "@apicity/example",
        version: "1.0.0",
        private: true,
        type: "module",
      })
    );
    const entry = path.join(pkg, "index.d.ts");
    fs.writeFileSync(entry, 'export * from "./detail.js";');
    fs.writeFileSync(
      path.join(pkg, "detail.d.ts"),
      "export type Body = " +
        type +
        ";\n" +
        "export declare function createExample(): { " +
        "send: { (): void; again(b: Body): void; }; };\n"
    );
    files.push(entry);
  }
  const program = comparisonProgram(files, path.join(temp, "generated"));
  const checker = program.getTypeChecker();
  const [a, b] = files.map((file) => surface(program, file, {}));
  assert.equal(compare(checker, a.get("Body"), b.get("Body")), "ok");
  assert.equal(compare(checker, b.get("Body"), a.get("Body")), "incompatible");
  const method = "createExample().send";
  assert.equal(compare(checker, a.get(method), b.get(method)), "ok");
  const child = method + ".again";
  assert.equal(
    compare(checker, a.get(child), b.get(child)),
    "narrower parameter 1"
  );
  assert.equal(compare(checker, b.get(child), a.get(child)), "ok");
});

test("generic schema aliases compare bound parameters and detect a changed literal", (t) => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "apicity-generic-"));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  const entries = [];
  const consumers = ["packages", "generated"].map((dir) => {
    const root = path.join(temp, dir);
    const pkg = path.join(root, "node_modules/@apicity");
    for (const name of ["fal", "openf1"]) {
      fs.mkdirSync(path.join(pkg, name), { recursive: true });
    }
    const filter = path.join(pkg, "openf1/index.d.ts");
    const queue = path.join(pkg, "fal/zod.d.ts");
    fs.writeFileSync(
      filter,
      "export interface OpenF1ComparisonFilter<F extends string = string> { field: F }"
    );
    fs.writeFileSync(
      queue,
      `
        export type FalEndpointId = "a" | "b";
        export type FalQueueSubmitRequest<I extends string = string> =
          I extends "a" ? ${dir === "packages" ? "string" : "number"} : unknown;
      `
    );
    entries.push(filter, queue);
    return schemaConsumer(root);
  });
  const program = comparisonProgram(
    [...entries, ...consumers],
    path.join(temp, "generated")
  );
  const bound = schemaGenerics(program, consumers);
  const [a, b, c, d] = entries.map((file) => surface(program, file, {}, bound));
  const checker = program.getTypeChecker();
  const filter = "OpenF1ComparisonFilter";
  const queue = "FalQueueSubmitRequest";
  assert.equal(compare(checker, a.get(filter), c.get(filter)), "ok");
  assert.equal(compare(checker, b.get(queue), d.get(queue)), "incompatible");
});

test("schema parity checks both directions, the default and every parse result", (t) => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "apicity-schema-"));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  const file = path.join(temp, "index.d.ts");
  fs.writeFileSync(
    file,
    `
      type Input = { enabled?: boolean };
      type Output = { enabled: boolean };
      type Result<T> = { success: true; data: T } | { success: false };
      export declare const original: {
        _zod: {};
        _input: Input;
        _output: Output;
        parse(value: unknown): Output;
      };
      interface Schema<I, O, S = O, A = Promise<O>> {
        "~standard": { types?: { input: I; output: O } };
        parse(value: unknown): O;
        safeParse(value: unknown): Result<S>;
        parseAsync(value: unknown): A;
        safeParseAsync(value: unknown): Promise<Result<O>>;
      }
      export declare const correct: Schema<Input, Output>;
      export declare const narrow: Schema<Output, Output>;
      export declare const wide: Schema<Input, Input>;
      export declare const unsafe: Schema<Input, Output, any>;
      export declare const sync: Schema<Input, Output, Output, Output>;
    `
  );
  const program = comparisonProgram([file], temp);
  const rows = surface(program, file, {});
  const check = (name) =>
    schemaComparison(
      program.getTypeChecker(),
      rows.get("original"),
      rows.get(name)
    );
  assert.deepEqual(check("correct"), [true, true, true, true]);
  assert.deepEqual(check("narrow"), [true, false, true, true]);
  assert.deepEqual(check("wide"), [true, true, false, true]);
  assert.deepEqual(check("unsafe"), [true, true, false, false]);
  assert.deepEqual(check("sync"), [true, true, false, false]);
  assert.deepEqual(check("missing"), [false, false, false, false]);
});

test("the source guard blocks native imports without changing CommonJS loading", async () => {
  await import("./without-source.mjs");
  const { Project } = await import("ts-morph");
  assert.equal(typeof Project, "function");
  await assert.rejects(
    import("../../packages/cli/src/schema.ts"),
    /Package source unavailable/
  );
  await assert.rejects(
    import("../../packages/provider/quo/src/index.ts"),
    /Package source unavailable/
  );
});
