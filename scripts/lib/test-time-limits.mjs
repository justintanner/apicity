import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";

/**
 * Static scan for the wall-clock limits the replay suite sets on itself, so
 * every one of them goes through `scaleTimeout()` from `tests/time-scale.ts`
 * and `APICITY_TEST_TIME_SCALE` can widen them on a loaded machine (ac-uqr6dv).
 *
 * A limit site is one of:
 *
 *   - `test`:  the timeout of `it` / `test` / `describe` / `suite` (and any
 *     chain of them, such as `it.each(table)` or `it.skipIf(cond)`), given as a
 *     non-function argument or as the `timeout` of an options object;
 *   - `hook`:  the same for `beforeAll` / `beforeEach` / `afterAll` /
 *     `afterEach`;
 *   - `child-process`: the `timeout` option of `exec`, `execFile`, `spawn`,
 *     `fork` and their `*Sync` / `promisify(...)` forms;
 *   - `poll`:  the timeout of `expect.poll`, `vi.waitFor` and `vi.waitUntil`;
 *   - `config`: a `testTimeout` / `hookTimeout` / `teardownTimeout` property.
 *
 * Provider timeouts under test (`createFal({ timeout })`, `kieRequest(...)`)
 * are none of these, so they are never reported: scaling them would change the
 * behaviour a test asserts on.
 *
 * A site is unscaled when its expression, or the same-file `const` it names,
 * is not a `scaleTimeout(...)` call and evaluates statically to a number above
 * the threshold. Values that cannot be evaluated in the file (an imported
 * constant, a function parameter) are not reported; wrap them where they are
 * declared.
 */

export const TIME_LIMIT_THRESHOLD_MS = 1000;
export const SCALE_FUNCTION = "scaleTimeout";

const TEST_FUNCTIONS = new Set(["it", "test", "describe", "suite"]);
const HOOK_FUNCTIONS = new Set([
  "beforeAll",
  "beforeEach",
  "afterAll",
  "afterEach",
]);
const CHILD_PROCESS_FUNCTIONS = new Set([
  "exec",
  "execSync",
  "execFile",
  "execFileSync",
  "spawn",
  "spawnSync",
  "fork",
]);
const POLL_CALLEES = new Set(["expect.poll", "vi.waitFor", "vi.waitUntil"]);
const CONFIG_PROPERTIES = new Set([
  "testTimeout",
  "hookTimeout",
  "teardownTimeout",
]);
const SOURCE_EXTENSIONS = /\.(ts|tsx|mts|cts)$/;
const SKIPPED_DIRECTORIES = new Set(["recordings", "fixtures", "node_modules"]);

/** Every TypeScript source under `tests/`, minus recordings and fixtures. */
export function listTestSources(repoRoot) {
  const files = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (!SKIPPED_DIRECTORIES.has(entry.name)) {
          walk(path.join(dir, entry.name));
        }
      } else if (SOURCE_EXTENSIONS.test(entry.name)) {
        files.push(path.join(dir, entry.name));
      }
    }
  };
  walk(path.join(repoRoot, "tests"));
  return files
    .map((file) => path.relative(repoRoot, file).split(path.sep).join("/"))
    .sort();
}

function unwrap(node) {
  let current = node;
  while (
    ts.isParenthesizedExpression(current) ||
    ts.isAsExpression(current) ||
    ts.isSatisfiesExpression(current) ||
    ts.isNonNullExpression(current)
  ) {
    current = current.expression;
  }
  return current;
}

function isScaleCall(node) {
  const inner = unwrap(node);
  return (
    ts.isCallExpression(inner) &&
    ts.isIdentifier(inner.expression) &&
    inner.expression.text === SCALE_FUNCTION
  );
}

function isFunctionLike(node) {
  const inner = unwrap(node);
  return ts.isArrowFunction(inner) || ts.isFunctionExpression(inner);
}

function collectConstants(sourceFile) {
  const constants = new Map();
  const visit = (node) => {
    if (ts.isVariableDeclarationList(node) && node.flags & ts.NodeFlags.Const) {
      for (const declaration of node.declarations) {
        if (ts.isIdentifier(declaration.name) && declaration.initializer) {
          // The first declaration wins; a shadowing inner `const` with the
          // same name is rare enough in tests not to resolve scopes for.
          if (!constants.has(declaration.name.text)) {
            constants.set(declaration.name.text, declaration.initializer);
          }
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return constants;
}

/**
 * Evaluate a limit expression. Returns `{ scaled: true, value }` when it goes
 * through `scaleTimeout` (`value` is the unscaled base, or null), `{ value }`
 * when it is a static number, or `null`.
 */
function evaluate(node, constants, seen = new Set()) {
  const inner = unwrap(node);
  if (isScaleCall(inner)) {
    const base =
      inner.arguments.length > 0
        ? evaluate(inner.arguments[0], constants, seen)
        : null;
    return { scaled: true, value: base && !base.scaled ? base.value : null };
  }
  if (ts.isNumericLiteral(inner)) {
    return { value: Number(inner.text.replace(/_/g, "")) };
  }
  if (
    ts.isPrefixUnaryExpression(inner) &&
    inner.operator === ts.SyntaxKind.MinusToken
  ) {
    const operand = evaluate(inner.operand, constants, seen);
    return operand && "value" in operand ? { value: -operand.value } : null;
  }
  if (ts.isBinaryExpression(inner)) {
    const left = evaluate(inner.left, constants, seen);
    const right = evaluate(inner.right, constants, seen);
    if (!left || !right) return null;
    if (left.scaled || right.scaled) return { scaled: true, value: null };
    switch (inner.operatorToken.kind) {
      case ts.SyntaxKind.PlusToken:
        return { value: left.value + right.value };
      case ts.SyntaxKind.MinusToken:
        return { value: left.value - right.value };
      case ts.SyntaxKind.AsteriskToken:
        return { value: left.value * right.value };
      case ts.SyntaxKind.SlashToken:
        return { value: left.value / right.value };
      default:
        return null;
    }
  }
  if (ts.isConditionalExpression(inner)) {
    const whenTrue = evaluate(inner.whenTrue, constants, seen);
    const whenFalse = evaluate(inner.whenFalse, constants, seen);
    if (whenTrue?.scaled && whenFalse?.scaled) {
      return { scaled: true, value: null };
    }
    const values = [whenTrue, whenFalse].filter(
      (result) => result?.value && !result.scaled
    );
    if (values.length === 0) return null;
    return { value: Math.max(...values.map((result) => result.value)) };
  }
  if (ts.isIdentifier(inner)) {
    const initializer = constants.get(inner.text);
    if (!initializer || seen.has(inner.text)) return null;
    seen.add(inner.text);
    return evaluate(initializer, constants, seen);
  }
  return null;
}

function rootIdentifier(expression) {
  let current = expression;
  while (
    ts.isPropertyAccessExpression(current) ||
    ts.isCallExpression(current) ||
    ts.isElementAccessExpression(current)
  ) {
    current = current.expression;
  }
  return ts.isIdentifier(current) ? current.text : null;
}

function calleeName(expression) {
  if (ts.isIdentifier(expression)) return expression.text;
  if (ts.isPropertyAccessExpression(expression)) return expression.name.text;
  return null;
}

function isChildProcessCall(call) {
  const name = calleeName(call.expression);
  if (name && CHILD_PROCESS_FUNCTIONS.has(name)) return true;
  // promisify(execFile)(...)
  const callee = call.expression;
  if (
    ts.isCallExpression(callee) &&
    calleeName(callee.expression) === "promisify" &&
    callee.arguments.length > 0
  ) {
    const wrapped = calleeName(callee.arguments[0]);
    return Boolean(wrapped && CHILD_PROCESS_FUNCTIONS.has(wrapped));
  }
  return false;
}

function timeoutProperty(objectLiteral) {
  for (const property of objectLiteral.properties) {
    if (
      (ts.isPropertyAssignment(property) ||
        ts.isShorthandPropertyAssignment(property)) &&
      ts.isIdentifier(property.name) &&
      property.name.text === "timeout"
    ) {
      return property;
    }
  }
  return null;
}

function propertyValue(property) {
  return ts.isShorthandPropertyAssignment(property)
    ? property.name
    : property.initializer;
}

/**
 * Report every limit site in one source text. Each site carries the
 * expression text, its static value (or null), whether it is scaled, and the
 * node range a codemod would wrap (the same-file `const` initializer when the
 * site names one).
 */
export function scanSource(fileName, text) {
  const sourceFile = ts.createSourceFile(
    fileName,
    text,
    ts.ScriptTarget.Latest,
    false,
    fileName.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  );
  const constants = collectConstants(sourceFile);
  const sites = [];

  const record = (kind, expression) => {
    const result = evaluate(expression, constants);
    let target = unwrap(expression);
    if (ts.isIdentifier(target) && constants.has(target.text)) {
      target = constants.get(target.text);
    }
    const { line } = sourceFile.getLineAndCharacterOfPosition(
      expression.getStart(sourceFile)
    );
    sites.push({
      kind,
      line: line + 1,
      text: expression.getText(sourceFile).replace(/\s+/g, " "),
      value: result?.value ?? null,
      scaled: Boolean(result?.scaled),
      fix: {
        start: target.getStart(sourceFile),
        end: target.getEnd(),
        text: target.getText(sourceFile),
      },
    });
  };

  const visit = (node) => {
    if (ts.isCallExpression(node)) {
      const root = rootIdentifier(node.expression);
      const calleeText = node.expression
        .getText(sourceFile)
        .replace(/\s+/g, "");
      if (root && (TEST_FUNCTIONS.has(root) || HOOK_FUNCTIONS.has(root))) {
        const kind = HOOK_FUNCTIONS.has(root) ? "hook" : "test";
        // Hooks take (fn, timeout); tests take (name, fn | options, ...).
        const first = kind === "hook" ? 0 : 1;
        node.arguments.forEach((argument, index) => {
          if (index < first || isFunctionLike(argument)) return;
          const inner = unwrap(argument);
          if (ts.isObjectLiteralExpression(inner)) {
            const property = timeoutProperty(inner);
            if (property) record(kind, propertyValue(property));
          } else if (
            !ts.isStringLiteral(inner) &&
            !ts.isNoSubstitutionTemplateLiteral(inner) &&
            !ts.isTemplateExpression(inner) &&
            !ts.isArrayLiteralExpression(inner)
          ) {
            record(kind, argument);
          }
        });
      } else if (isChildProcessCall(node)) {
        for (const argument of node.arguments) {
          const inner = unwrap(argument);
          if (ts.isObjectLiteralExpression(inner)) {
            const property = timeoutProperty(inner);
            if (property) record("child-process", propertyValue(property));
          }
        }
      } else if (POLL_CALLEES.has(calleeText)) {
        node.arguments.slice(1).forEach((argument) => {
          const inner = unwrap(argument);
          if (ts.isObjectLiteralExpression(inner)) {
            const property = timeoutProperty(inner);
            if (property) record("poll", propertyValue(property));
          } else if (!isFunctionLike(argument)) {
            record("poll", argument);
          }
        });
      }
    } else if (
      ts.isPropertyAssignment(node) &&
      ts.isIdentifier(node.name) &&
      CONFIG_PROPERTIES.has(node.name.text)
    ) {
      record("config", node.initializer);
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return sites;
}

/** Sites a fixed number above the threshold reaches without the helper. */
export function unscaledSites(
  sites,
  { threshold = TIME_LIMIT_THRESHOLD_MS } = {}
) {
  return sites.filter(
    (site) => !site.scaled && site.value !== null && site.value > threshold
  );
}

/** Scan every test source; returns `{ file, ...site }` for unscaled sites. */
export function findUnscaledLimits(
  repoRoot,
  { threshold = TIME_LIMIT_THRESHOLD_MS } = {}
) {
  const found = [];
  for (const file of listTestSources(repoRoot)) {
    const text = readFileSync(path.join(repoRoot, file), "utf8");
    // Cheap pre-filter: a file with no candidate word cannot hold a site.
    if (!/timeout|Timeout|\b(it|test|describe|before|after)/.test(text)) {
      continue;
    }
    for (const site of unscaledSites(scanSource(file, text), { threshold })) {
      found.push({ file, ...site });
    }
  }
  return found;
}
