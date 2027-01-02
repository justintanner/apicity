# Moving from Zod to generated package schemas

The generated packages are private. This guide describes the proposed breaking
change from the 0.34.10 packages. A generated `/zod` export and a method's
`.schema` are instances of the same JavaScript `Schema` class. Rust checks
the value. The module name stays the same.

```ts
import {
  BinanceAvgPriceRequestSchema as s,
  type SchemaTypes,
} from "@apicity/binance/zod";

type Input = SchemaTypes<typeof s>["input"];
type Output = SchemaTypes<typeof s>["output"];
const order: Input = { symbol: "ETH" };
const result = s.safeParse(order);
if (result.success) {
  const priceRequest: Output = result.data;
} else {
  for (const issue of result.error.issues) {
    console.warn(issue.path, issue.code, issue.message);
  }
}
```

## How to read the counts

Counts are **Apicity tests / Videobook** before migration. They count source
sites, so a table-driven test can fail many times at one site. Apicity uses the
TypeScript checker on the tests project plus the compatibility fixture at
`019929b3b`. This includes aliases, fields, method schemas and local Zod
fixtures. Where a builder is used locally, the package-only subset is given
separately. The member inventory covers the Zod 4.6.7 prototypes and own
properties reached from provider schemas, plus declaration-only fields.

Videobook at `31570354` uses the first member after each imported schema in
the planner's `vb-uses.tsv`. Nested accesses and additional diagnostics from
`tsc-vb-on-bindings.txt` are called out separately. **0** means zero observed
sites in that census. **—** means the evidence does not count that operation
(for example, the survey skips `typeof`). No estimate of zero is implied.
A count on a group applies to **each** name unless individually marked.

## Imports and type inference

- **Package names.** Keep `import { BinanceAvgPriceRequestSchema } from "@apicity/binance/zod"`.
  The generator also makes 1,744 previously declared index schemas available
  as values. This includes 202 Telegram type-only re-exports. The published
  Telegram index has just two JavaScript exports. For a value on both versions,
  import from `"@apicity/telegram/zod"`. The 202 are part of the 1,744, not
  another 202 missing values. The index also now exports
  `ElevenLabsPhoneNumberProvider`, a schema without a `Schema` suffix.
- **OpenAI's z export** (4 references in one test file / 0 imports).
  `import { z } from "zod"` replaces `import { z } from "@apicity/openai/zod"`.
  Declare Zod in your app if you use it. The generated provider manifests
  retain the published Zod dependency range for declaration compatibility.
  Validating a request loads the shared core and runs no Zod validator.
- **Type inference.** `z.input<typeof s>` (16 / —) becomes
  `SchemaTypes<typeof s>["input"]`. `z.output<typeof s>` (16 / —) and
  `z.infer<typeof s>` (0 / —) become `SchemaTypes<typeof s>["output"]` or
  `ReturnType<typeof s.parse>`. Keep existing named type imports. A default
  may make a field required only on output. The old `_input` and `_output`
  (0 / 0) have the same replacements. Parsing accepts untrusted `unknown`.
- **Identity.** For `instanceof z.ZodType`, subclasses, `constructor` and
  annotations such as `z.ZodObject`, use the operation you need, for example
  `function read(schema: Pick<typeof s, "parse">) { return schema.parse(order); }`.
  Each check on the class or constructor has 0 / 0 direct sites. Repeated
  reads of a shape or options can allocate fresh containers. Compare
  `s.shape.symbol` or its data, never the container by identity.

## Validation and errors

- **Judgment.** Keep `s.safeParse(x)` (4,242 / 114), `s.parse(x)` (541 / 17),
  `await s.safeParseAsync(x)` and `await s.parseAsync(x)` (0 / 0 each).
  The async methods wrap the same synchronous check. Call methods with their
  receiver, for example `rows.map(x => s.parse(x))`. Extra parse settings
  such as custom error maps are unavailable. Use
  `result.error?.issues.map(i => translate(i.code))` after the check.
  Supply JSON-compatible data or supported binary inputs. Cycles, bigint,
  functions, class identity and custom serialization have no general
  round-trip through the core. Convert explicitly, e.g. `s.parse({ symbol: String(id) })`.
- **Shortcuts and codecs** (0 / 0). Replace `spa` with `s.safeParseAsync(x)`,
  `validate` with `s.safeParse(x).success`, `validateAsync` with
  `(await s.safeParseAsync(x)).success`. For `decode`, `safeDecode`,
  `decodeAsync`, `safeDecodeAsync` use the corresponding parse methods.
  For `encode`, `safeEncode`, `encodeAsync`, `safeEncodeAsync` write the
  reverse conversion in the application, e.g. `encodeRequest(s.parse(x))`.
  Validation supplies no inverse and no Zod type predicate.
- **Errors.** `error instanceof z.ZodError` (0 / —) is false. The thrown
  error extends `Error`, is named `ZodError` and carries a non-enumerable
  `issues` array. Use `if (!result.success) result.error.issues` (556
  ZodError reads / —). Each issue has `code`, `path`, `message` and may have
  further details typed as unknown. Do not rely on Zod's discriminated issue
  types, identity or exact formatting. For `format`, `flatten`, `isEmpty`,
  `addIssue` and `addIssues` (0 / —), use `issues.map(i => [i.path, i.message])`,
  `issues.length === 0` and a separate array such as `[...issues, extra]`.

## Passing schemas to other libraries

Videobook passes **310** bare values from **221** schema names. This total
includes introspection and composition. The evidence does not partition it by
operation. Direct calls passing package schemas to the following Zod builders
in Apicity tests number zero. Each example uses a value already validated
by the package or validates a component separately.

- **Objects and arrays.** For `z.object({ request: s })` use
  `{ request: s.parse(x.request) }`. For `z.array(s)` use
  `rows.map(row => s.parse(row))`. Check the envelope first if untrusted.
- **Union members.** For `z.union([s, other])` or `s.or(other)`, use
  `const r = s.safeParse(x); const data = r.success ? r.data : other.parse(x);`.
- **Standard Schema v1 stays** (0 / 0 direct). Hand `s` to a Standard Schema
  consumer unchanged. `s["~standard"].validate(x)` uses the same synchronous
  Rust check and returns `{ value }` or `{ issues }` with messages and paths.
  The vendor is `"apicity"`. Input and output inference follow
  `StandardSchemaV1` from `@standard-schema/spec` 1.1.0, checked at compile
  time. The separate Standard JSON Schema converter is unavailable.
  Use `s.toJSONSchema()` for the CLI document.
- **Zod-only consumers.** For libraries requiring a real Zod instance, keep
  an application schema for the envelope, e.g.
  `const envelope = z.object({ request: z.unknown() }).parse(x)`,
  then call `s.parse(envelope.request)`. No package builder or runtime
  schema factory is provided.

## Object builders

- **Projection.** `pick` (5 / 0), `omit` (3 / 1), `partial` (5 / 0),
  `exactPartial`, `required` and `keyof` (0 / 0). Use
  `const { symbol } = s.parse(x)`, `const { secret, ...rest } = parsed`,
  `if ("symbol" in patch) s.shape.symbol.parse(patch.symbol)`, and
  `Object.keys(s.shape)`. For a required field, test presence before parsing.
  For a partial form, validate supplied fields separately and run the complete
  check before submission. A projection does not run whole-object refinements.
- **Extension.** `extend` (1 / 0), `safeExtend`, `merge`, `and` (0 / 0).
  Use `{ ...s.parse(base), ...extra.parse(additions) }` and resolve conflicting
  fields explicitly. Keep extra keys outside a strict request.
- **Unknown keys.** `strict` (2 / 0, one package call), `strip`, `loose`,
  `passthrough`, `catchall` (0 / 0). For example,
  `const extra = Object.keys(x).filter(k => !Object.hasOwn(s.shape, k))`.
  Reject extras, check their values, or retain them separately. Pass
  `{ symbol: x.symbol }` to restrict the object.

## Wrappers, checks and transforms

- **Missing values.** `optional` (8 / 5, one package call),
  `nullable` (3 / 0, local only), `nullish`, `exactOptional`, `nonoptional`
  (0 / 0). Use `x === undefined ? undefined : s.parse(x)`,
  `x === null ? null : s.parse(x)`, or `x == null ? x : s.parse(x)`.
  Distinguish an absent key with `Object.hasOwn(obj, key)`.
- **Fallbacks.** `default` (3 / 4, local only in Apicity, one more nested
  Videobook use), `prefault`, `catch`, `removeDefault` (0 / 0).
  Use `x === undefined ? outputDefault : s.parse(x)`,
  `s.parse(x === undefined ? inputDefault : x)`,
  `r.success ? r.data : fallback` and `field.unwrap().parse(x)` respectively.
- **Composition.** `array` (0 / 0), `or` (2 / 0, local only), `rest`,
  `pipe`, `transform`, `overwrite`, `apply`, `readonly`, `brand`, `clone`
  (0 / 0). Use the array and union examples above, `items.slice(n).map(parseItem)`,
  `next.parse(s.parse(x))`, `convert(s.parse(x))`, `fn(s)`,
  `Object.freeze(s.parse(x))`, an application type alias, or reuse `s`.
- **Rules.** `refine` (1 / 0, local only), `superRefine` (0 / 1, three
  Videobook compiler sites including indirect uses), `with`, `check` (0 / 0).
  Use `const data = s.parse(x); if (!allowed(data)) throw new Error("Invalid combination");`.
  Collect application issues separately if more than one can apply.
- **Enum subsets.** `exclude` (0 / 1), `extract` (0 / 0).
  Use `const v = field.parse(x); if (blocked.has(v)) throw new Error("Excluded");`
  or require `allowed.has(v)` instead.
- **Function schemas.** `input`, `output`, `implement`, `implementAsync`
  (0 / 0). Wrap calls in ordinary functions, e.g.
  `async x => response.parse(await fn(s.parse(x)))`.

## String and numeric builders

- **Bounds.** `min` (8 / 0), `max` (7 / 0, one additional indirect
  Videobook diagnostic), `int` (7 / 0), `regex` (1 / 0) occur only on local
  fixtures in Apicity. `gt`, `gte`, `lt`, `lte`, `positive`, `negative`,
  `nonnegative`, `nonpositive`, `safe`, `finite`, `multipleOf`, `step`,
  `length`, `nonempty` (0 / 0). Check the parsed value, e.g.
  `Number.isSafeInteger(n) && n > 0 && n % 2 === 0`,
  `Number.isFinite(n) && n <= limit`, `text.length >= 1 && pattern.test(text)`.
- **Text.** `includes`, `startsWith`, `endsWith`, `lowercase`, `uppercase`,
  `trim`, `normalize`, `toLowerCase`, `toUpperCase`, `slugify` (0 / 0).
  Use string operations such as `text.startsWith(prefix)`,
  `text === text.toLowerCase()`, `text.trim().normalize()` or `slugify(text)`.
- **Formats.** `email`, `url`, `jwt`, `emoji`, `guid`, `uuid`, `uuidv4`,
  `uuidv6`, `uuidv7`, `nanoid`, `cuid`, `cuid2`, `ulid`, `base64`,
  `base64url`, `xid`, `ksuid`, `ipv4`, `ipv6`, `cidrv4`, `cidrv6`, `e164`,
  `datetime`, `date`, `time`, `duration` (0 / 0). Check the result with your
  own format checker, e.g. `z.email().parse(field.parse(x))` for apps using Zod.

## Reading schemas and JSON Schema

- **Documents.** Replace `z.toJSONSchema(s)` (108 / —) with
  `s.toJSONSchema()` (0 / 0). The core emits the CLI document. Options
  like `target`, `io`, `override` or a custom registry cannot be passed.
  Transform a copy instead, e.g. `{ ...s.toJSONSchema(), title: "Price" }`.
- **Fields.** Keep `s.shape` (890 / 55), `field.options` (201 / 3),
  `field.element` (4 / 0), `field.value` (1 / 0), `field.unwrap()` (97 / 0,
  one nested Videobook use), `field.isOptional()` (0 / 0) and
  `field.description` (437 / 0). Inspect only the members meaningful for the
  kind. Enum options are values, union options are schemas. The current
  declarations mark kind-specific fields optional. In TypeScript, guard
  them first, e.g. `if (s.shape) s.shape.symbol.parse("ETH")`.
- **Metadata.** `describe` (0 / 0, one nested Videobook call), `register`
  and `meta` (0 / 0). Store application metadata separately, e.g.
  `labels.set(s, "Price request")` with `const labels = new WeakMap()`.
- **Internals.** `type`, `def`, `_def`, `_zod`, `properties`, `isNullable`
  (0 / 0 direct). Videobook's `server/src/zod-slots.ts` separately reads
  `_def.type` and `_def.checks[]._zod.def` on passed values. The public
  inspection contract for the caller migration is `field.kind`, `field.rules`
  (each check and its values), `field.defaultValue` and `field.isNullable()`.
  Until available, use `field.toJSONSchema()`, `field.safeParse(null).success`
  and `field.safeParse(undefined)` for the effective behavior. JSON Schema
  cannot describe every refinement.
- **Specialized properties.** `format`, `minLength`, `maxLength`,
  `minValue`, `maxValue`, `isFinite`, `isInt`, `enum`, `values`, `keyType`,
  `valueType`, `in`, `out` (0 / 0, one nested Videobook `maxLength`).
  Use `field.toJSONSchema().maxLength`, `field.toJSONSchema().minimum`,
  `field.toJSONSchema().format`, `field.toJSONSchema().type === "integer"`,
  `new Set(field.options)`, `[field.value]`, `doc.propertyNames` and
  `doc.additionalProperties`. For a pipeline inspect its rules and use
  `SchemaTypes<typeof field>` for the two types.

## Browser startup and bundle size

A bundle judging one `BinanceAvgPriceRequestSchema` value carries the core
once. Videobook's browser client reaches six `/zod` entries and checks its
bundle size. In the [A3 runner measurement](https://github.com/justintanner/apicity/actions/runs/53222930697)
Chromium 148.0.7778.96 compiled the 2,501,434-byte core on the first synchronous
check on both the main thread and a module worker. Both bundles accepted
ETH and rejected an empty symbol. Chromium's 8 MiB synchronous compilation
limit applies on the main thread. In a stricter browser, use
`import { init } from "@apicity/core"; await init();` before `s.parse(order)`.

| Browser bundle | Published bytes | Published gzip | Generated bytes | Generated gzip |
| --- | ---: | ---: | ---: | ---: |
| esbuild | 463,445 | 94,500 | 3,447,223 | 1,187,323 |
| Vite | 132,631 | 30,175 | 3,450,050 | 1,188,080 |

That is about 12 times the gzip size with esbuild and 39 times with Vite.
To omit the core from a browser bundle, import only types there
(`import type { SchemaTypes } from "@apicity/binance/zod"`) and validate
on the server.
