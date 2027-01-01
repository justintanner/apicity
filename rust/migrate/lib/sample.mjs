// Build a request from the JSON Schema `apicity describe` prints.
//
// Every leaf gets a value that names where it sits (`zz_input_prompt`), so the
// probe can find it again in the URL, a header or the body of the request the
// endpoint built.

const STRING_PREFIX = "zz";

export function sentinelString(path) {
  const tail = path
    .map((part) => String(part).replace(/[^A-Za-z0-9]/g, ""))
    .join("_");
  return tail ? `${STRING_PREFIX}_${tail}` : STRING_PREFIX;
}

function fitLength(text, schema) {
  let out = text;
  const min = typeof schema.minLength === "number" ? schema.minLength : 0;
  const max =
    typeof schema.maxLength === "number" ? schema.maxLength : Infinity;
  while (out.length < min) out += "x";
  if (out.length > max) out = out.slice(0, Math.max(0, max));
  return out;
}

function sampleString(schema, path) {
  if (schema.format === "uri") {
    return `https://probe.example/${path.map((p) => encodeURIComponent(String(p))).join("/")}`;
  }
  if (schema.format === "email") return "probe@probe.example";
  return fitLength(sentinelString(path), schema);
}

function sampleNumber(schema, context) {
  context.counter += 1;
  const integer = schema.type === "integer";
  const min =
    typeof schema.minimum === "number"
      ? schema.minimum
      : typeof schema.exclusiveMinimum === "number"
        ? schema.exclusiveMinimum + 1
        : undefined;
  const max =
    typeof schema.maximum === "number"
      ? schema.maximum
      : typeof schema.exclusiveMaximum === "number"
        ? schema.exclusiveMaximum - 1
        : undefined;
  let value = 2 + context.counter;
  if (min !== undefined && max !== undefined) {
    const span = Math.max(0, Math.floor(max - min));
    value = min + (span === 0 ? 0 : context.counter % (span + 1));
  } else if (min !== undefined && value < min) {
    value = min + context.counter;
  } else if (max !== undefined && value > max) {
    value = max;
  }
  if (typeof schema.multipleOf === "number" && schema.multipleOf > 0) {
    value = Math.round(value / schema.multipleOf) * schema.multipleOf;
  }
  return integer ? Math.round(value) : value;
}

function isNullSchema(schema) {
  return schema && typeof schema === "object" && schema.type === "null";
}

function mergeAllOf(parts) {
  const merged = { type: "object", properties: {}, required: [] };
  for (const part of parts) {
    if (!part || typeof part !== "object") continue;
    Object.assign(merged.properties, part.properties ?? {});
    merged.required.push(...(part.required ?? []));
    if (part.additionalProperties !== undefined) {
      merged.additionalProperties = part.additionalProperties;
    }
  }
  return merged;
}

/**
 * `mode` is `full` (every property), or `min` (required properties only).
 * `context.counter` keeps numbers distinct across one sample.
 */
export function sampleFromSchema(schema, path, context) {
  if (schema === undefined || schema === null || typeof schema !== "object") {
    return sampleAny(path, context);
  }
  if (path.length > 12) return sentinelString(path);
  if (Object.keys(schema).every((key) => key === "description")) {
    return sampleAny(path, context);
  }
  if ("const" in schema) return schema.const;
  if (Array.isArray(schema.enum) && schema.enum.length > 0) {
    return schema.enum[0];
  }
  if (Array.isArray(schema.anyOf) && schema.anyOf.length > 0) {
    const options = schema.anyOf.filter((option) => !isNullSchema(option));
    // `z.instanceof(Blob)` has no JSON Schema: a branch that says nothing.
    const untyped = options.findIndex(
      (option) => Object.keys(option).length === 0
    );
    if (context.anyAs === "blob" && untyped !== -1) return sampleFile(path);
    const index = Math.min(context.unionIndex ?? 0, options.length - 1);
    return sampleFromSchema(options[index] ?? schema.anyOf[0], path, context);
  }
  if (Array.isArray(schema.allOf) && schema.allOf.length > 0) {
    return sampleFromSchema(mergeAllOf(schema.allOf), path, context);
  }
  switch (schema.type) {
    case "object": {
      const out = {};
      const required = new Set(schema.required ?? []);
      for (const [key, sub] of Object.entries(schema.properties ?? {})) {
        if (context.mode === "min" && !required.has(key)) continue;
        out[key] = sampleFromSchema(sub, [...path, key], context);
      }
      const extra = schema.additionalProperties;
      if (
        extra &&
        typeof extra === "object" &&
        Object.keys(out).length === 0 &&
        context.mode !== "min"
      ) {
        out.probeKey = sampleFromSchema(extra, [...path, "probeKey"], context);
      }
      return out;
    }
    case "array": {
      if (Array.isArray(schema.items)) {
        return schema.items.map((item, index) =>
          sampleFromSchema(item, [...path, index], context)
        );
      }
      const min = typeof schema.minItems === "number" ? schema.minItems : 0;
      const max =
        typeof schema.maxItems === "number" ? schema.maxItems : Infinity;
      const wanted =
        context.mode === "min" ? Math.max(min, 1) : Math.max(min, 2);
      const count = Math.min(wanted, max);
      const out = [];
      for (let index = 0; index < count; index++) {
        out.push(sampleFromSchema(schema.items, [...path, index], context));
      }
      return out;
    }
    case "string":
      return sampleString(schema, path);
    case "number":
    case "integer":
      return sampleNumber(schema, context);
    case "boolean":
      return true;
    case "null":
      return null;
    default:
      return sampleAny(path, context);
  }
}

/** An untyped leaf: a sentinel string, or a small file on the file retry. */
function sampleAny(path, context) {
  return context.anyAs === "file" ? sampleFile(path) : sentinelString(path);
}

function sampleFile(path) {
  const label = sentinelString(path);
  return new File([Buffer.from(`bytes of ${label}`)], `${label}.bin`, {
    type: "application/octet-stream",
  });
}

export function newSampleContext(mode, unionIndex = 0) {
  return { mode, counter: 0, unionIndex };
}
