// Take schema inputs and outputs from the built declarations. A JSON Schema
// document loses defaults, transforms, open literals and non-JSON input types.
// Only data types are written here. No validation code or Zod object travels
// with them. Run after export-schemas.mjs.
import { declarationsOf, PROVIDERS } from "./lib/providers.mjs";
import { Declarations, openDeclarations } from "./lib/declarations.mjs";
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const SPEC =
  process.env.APICITY_SPEC_OUT ?? path.resolve(import.meta.dirname, "../spec");
const OUT = path.join(SPEC, "schema-types");
const { factory } = ts;

class SchemaDeclarations extends Declarations {
  replaceReference(node) {
    // The checker can flatten an object and its catchall into an invalid
    // literal when a named property does not satisfy the index signature
    // (e.g. SimpleFunctions' query). Preserve both as an intersection.
    if (ts.isTypeLiteralNode(node)) {
      const indices = node.members.filter(ts.isIndexSignatureDeclaration);
      if (indices.length && indices.length !== node.members.length) {
        const fields = node.members.filter(
          (m) => !ts.isIndexSignatureDeclaration(m)
        );
        return {
          expanded: factory.createIntersectionTypeNode([
            factory.createTypeLiteralNode(fields),
            factory.createTypeLiteralNode(indices),
          ]),
        };
      }
    }
    // Keep references to public schemas, including
    // z.input<(typeof FAL_ENDPOINT_REQUEST_SCHEMAS)[K]> in the fal map.
    // Expand references to private validators into their data types.
    if (ts.isTypeQueryNode(node) && this.exported.has(node.exprName.getText()))
      return { named: () => node };
    if (!ts.isTypeReferenceNode(node) || !ts.isQualifiedName(node.typeName))
      return;
    const { left, right } = node.typeName;
    if (left.text !== "z" || !["infer", "input", "output"].includes(right.text))
      return;
    const [arg] = node.typeArguments;
    if (ts.isTypeQueryNode(arg) && !this.exported.has(arg.exprName.getText()))
      return;
    return {
      named: () =>
        factory.createIndexedAccessTypeNode(
          factory.createTypeReferenceNode("SchemaTypes", node.typeArguments),
          factory.createLiteralTypeNode(
            factory.createStringLiteral(
              right.text === "input" ? "input" : "output"
            )
          )
        ),
    };
  }

  schema(schema) {
    const input = this.dataType(this.memberOf(schema, ["_input"]));
    const output = this.dataType(this.memberOf(schema, ["_output"]));
    return { input, ...(input !== output && { output }) };
  }
}

function layout(entries) {
  return (
    "{\n" +
    entries
      .map(
        ([name, value]) => JSON.stringify(name) + ":" + JSON.stringify(value)
      )
      .join(",\n") +
    "\n}"
  );
}

function collect(name, opened, index, module) {
  const folder = path.dirname(module);
  const declared = new SchemaDeclarations(opened, module, folder);
  const root = new Declarations(opened, index, folder);
  const { named, endpoints } = JSON.parse(
    fs.readFileSync(path.join(SPEC, "schemas", name + ".json"))
  );
  const schemas = Object.keys(named).map((key) => {
    // KIE's callback schemas live on the index only.
    const symbol = declared.exported.get(key) ?? root.exported.get(key);
    if (!symbol) throw new Error(name + " has no " + key);
    try {
      const type = declared.checker.getTypeOfSymbol(symbol);
      const schema = declared.schema(type);
      // Some methods accept a public interface even though their validator
      // has a catchall. The index signature would reject that very interface.
      const alias = key.replace(/Schema$/, "");
      const request = root.exported.get(alias);
      if (
        alias.endsWith("Request") &&
        !declared.exported.has(alias) &&
        request?.flags & ts.SymbolFlags.Interface &&
        !root.checker.isTypeAssignableTo(
          root.checker.getDeclaredTypeOfSymbol(request),
          declared.memberOf(type, ["_input"])
        )
      ) {
        declared.copyExports([request]);
        schema.request = alias;
      }
      return [key, schema];
    } catch (error) {
      throw new Error(name + " " + key, { cause: error });
    }
  });
  // B2's bucket listing has a schema on the method only. Do not invent
  // a public export for an unnamed validator.
  const places = new Set(Object.values(named));
  const methods = Object.keys(endpoints).filter(
    (key) => !places.has(endpoints[key])
  );
  const unnamed = methods.map((key) => {
    const spec = JSON.parse(
      fs.readFileSync(path.join(SPEC, "providers", name + ".json"))
    );
    const { accessPath } = spec.endpoints.find(
      ({ method, dotPath }) => key === method + " " + dotPath
    );
    const client = root.madeBy(PROVIDERS[name].factoryName);
    return [
      key,
      declared.schema(
        root.memberOf(client, [...accessPath.split("."), "schema"])
      ),
    ];
  });
  declared.copyExports();
  const types = [...declared.copied].sort(([a], [b]) => (a < b ? -1 : 1));
  const declarations = types.map(([key, { text, symbol }]) => {
    if (
      declared.exported.get(key) !== symbol &&
      root.exported.get(key) !== symbol
    )
      text = text.replace(/^export /m, "");
    return [key, text];
  });
  fs.writeFileSync(
    path.join(OUT, name + ".json"),
    `{"schemas":${layout(schemas)},\n` +
      (unnamed.length ? `"unnamed":${layout(unnamed)},\n` : "") +
      `"types":${layout(declarations)}}\n`
  );
  console.log(name, schemas.length, "schemas,", types.length, "types");
}

const wanted = process.argv.slice(2);
const entries = Object.entries(PROVIDERS)
  .filter(([name]) => !wanted.length || wanted.includes(name))
  .map(([name, spec]) => [
    name,
    declarationsOf(spec),
    declarationsOf(spec, "zod"),
  ]);
const opened = openDeclarations(
  entries.flatMap(([, index, module]) => [index, module])
);
fs.mkdirSync(OUT, { recursive: true });
for (const [name, index, module] of entries)
  collect(name, opened, index, module);
