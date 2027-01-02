/**
 * The CI workflow's concurrency block: runs on main never cancel each other
 * and never wait behind each other; every other ref still cancels its stale
 * run (ac-jsg14i).
 *
 * On 2026-12-09 the block was `group: ${{ github.workflow }}-${{ github.ref }}`
 * with `cancel-in-progress: true`. PR 930's main run 48282950056 cancelled the
 * rerun of PR 925's main run 48280407684, and the delivery gate, which needs a
 * completed, successful push run on each merged commit, could not go green.
 *
 * The first test pins the text, so a revert fails here by name. The others
 * evaluate the pinned expressions for main and non-main refs with a small
 * evaluator of GitHub's expression syntax (string and boolean literals,
 * `github.*`, `==`, `!=`, `!`, `&&`, `||`, parentheses and `case()`), so the
 * meaning is checked as well as the text.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import yaml from "js-yaml";
import { describe, expect, it } from "vitest";
import { repoRoot } from "../../scripts/lib/provider-scope.mjs";

const workflow = readFileSync(
  path.join(repoRoot, ".github/workflows/ci.yml"),
  "utf8"
);

function concurrencyBlock(): string[] {
  const lines = workflow.split("\n");
  const start = lines.indexOf("concurrency:");
  if (start === -1) throw new Error("ci.yml has no top-level concurrency");
  const block = [lines[start]];
  for (const line of lines.slice(start + 1)) {
    if (!line.startsWith(" ")) break;
    block.push(line);
  }
  return block;
}

function blockValue(key: string): string {
  const prefix = `  ${key}: `;
  const line = concurrencyBlock().find((entry) => entry.startsWith(prefix));
  if (line === undefined) throw new Error(`concurrency has no ${key}`);
  return line.slice(prefix.length);
}

interface GithubContext {
  workflow: string;
  ref: string;
  sha: string;
}

type Value = string | boolean;

function truthy(value: Value): boolean {
  return value !== false && value !== "";
}

function evaluate(expression: string, github: GithubContext): Value {
  const pattern = /\s*('[^']*'|[A-Za-z_][\w.]*|==|!=|&&|\|\||[!(),])/y;
  const tokens: string[] = [];
  // A failed sticky exec resets lastIndex to 0, so keep the end separately.
  let end = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(expression)) !== null) {
    tokens.push(match[1]);
    end = pattern.lastIndex;
  }
  if (expression.slice(end).trim() !== "") {
    throw new Error(`cannot tokenize: ${expression}`);
  }
  let pos = 0;
  const peek = (): string | undefined => tokens[pos];
  const take = (expected?: string): string => {
    const token = tokens[pos++];
    if (token === undefined || (expected && token !== expected)) {
      throw new Error(`expected ${expected ?? "a token"} in: ${expression}`);
    }
    return token;
  };

  const or = (): Value => {
    let value = and();
    while (peek() === "||") {
      take();
      const right = and();
      value = truthy(value) ? value : right;
    }
    return value;
  };
  const and = (): Value => {
    let value = equality();
    while (peek() === "&&") {
      take();
      const right = equality();
      value = truthy(value) ? right : value;
    }
    return value;
  };
  const equality = (): Value => {
    let value = unary();
    while (peek() === "==" || peek() === "!=") {
      const operator = take();
      const right = unary();
      if (typeof value !== "string" || typeof right !== "string") {
        throw new Error(`only strings are compared in: ${expression}`);
      }
      // GitHub ignores case when comparing strings.
      const equal = value.toLowerCase() === right.toLowerCase();
      value = operator === "==" ? equal : !equal;
    }
    return value;
  };
  const unary = (): Value => {
    if (peek() === "!") {
      take();
      return !truthy(unary());
    }
    return primary();
  };
  const primary = (): Value => {
    const token = take();
    if (token.startsWith("'")) return token.slice(1, -1);
    if (token === "true" || token === "false") return token === "true";
    if (token === "(") {
      const value = or();
      take(")");
      return value;
    }
    if (token === "case") {
      take("(");
      const args = [or()];
      while (peek() === ",") {
        take();
        args.push(or());
      }
      take(")");
      // case(pred1, val1, ..., default): the first predicate that evaluates
      // to true picks its value, otherwise the last argument.
      for (let i = 0; i + 1 < args.length; i += 2) {
        if (args[i] === true) return args[i + 1];
      }
      return args[args.length - 1];
    }
    const field = /^github\.(workflow|ref|sha)$/.exec(token)?.[1];
    if (field === "workflow" || field === "ref" || field === "sha") {
      return github[field];
    }
    throw new Error(`unsupported token ${token} in: ${expression}`);
  };

  const value = or();
  if (pos !== tokens.length) throw new Error(`trailing tokens: ${expression}`);
  return value;
}

// A YAML value that is exactly one `${{ }}` keeps the expression's type;
// otherwise each interpolation is rendered into the surrounding string.
function render(template: string, github: GithubContext): string {
  return template.replace(/\$\{\{(.*?)\}\}/g, (_, expression: string) =>
    String(evaluate(expression, github))
  );
}

const SHA_A = "a2e7754e0000000000000000000000000000000a";
const SHA_B = "b0b0b0b00000000000000000000000000000000b";

function settings(ref: string, sha: string) {
  const github = { workflow: "CI", ref, sha };
  return {
    group: render(blockValue("group"), github),
    cancel: render(blockValue("cancel-in-progress"), github),
  };
}

describe("CI workflow concurrency", () => {
  it("pins the block, declared once at the workflow level", () => {
    expect(workflow).toMatch(/^name: CI$/m);
    // Both delivery and endpoint-telegram need push. Adding pull_request
    // would start a second test job with a different concurrency group.
    expect(yaml.load(workflow, { schema: yaml.CORE_SCHEMA })).toHaveProperty(
      "on",
      { push: { branches: "**" } }
    );
    expect(concurrencyBlock()).toEqual([
      "concurrency:",
      "  group: ${{ github.workflow }}-${{ case(github.ref == 'refs/heads/main', github.sha, github.ref) }}",
      "  cancel-in-progress: ${{ github.ref != 'refs/heads/main' }}",
    ]);
    // A job-level concurrency key would put the jobs back in a shared group.
    expect(workflow.match(/^\s*concurrency\s*:/gm)).toEqual(["concurrency:"]);
  });

  it("gives every main commit its own group and never cancels on main", () => {
    const first = settings("refs/heads/main", SHA_A);
    const second = settings("refs/heads/main", SHA_B);
    expect(first).toEqual({ group: `CI-${SHA_A}`, cancel: "false" });
    expect(second).toEqual({ group: `CI-${SHA_B}`, cancel: "false" });
    // A rerun of the first run (same commit) shares only its own group.
    expect(settings("refs/heads/main", SHA_A)).toEqual(first);
  });

  it("keeps the old per-ref group and cancellation everywhere else", () => {
    for (const ref of [
      "refs/heads/work/ac-jsg14i",
      "refs/pull/931/merge",
      "refs/heads/release/main",
    ]) {
      for (const sha of [SHA_A, SHA_B]) {
        // `${{ github.workflow }}-${{ github.ref }}`, unchanged.
        expect(settings(ref, sha)).toEqual({
          group: `CI-${ref}`,
          cancel: "true",
        });
      }
    }
  });

  it("evaluates the syntax the evaluator claims to support", () => {
    const github = { workflow: "CI", ref: "refs/heads/Main", sha: SHA_A };
    expect(evaluate("github.ref == 'refs/heads/main'", github)).toBe(true);
    expect(evaluate("!(github.ref != 'refs/heads/main')", github)).toBe(true);
    expect(
      evaluate(
        "github.ref == 'refs/heads/main' && github.sha || github.ref",
        github
      )
    ).toBe(SHA_A);
    expect(evaluate("case(false, 'x', true, 'y', 'z')", github)).toBe("y");
    expect(evaluate("case(false, 'x', 'z')", github)).toBe("z");
    expect(() => evaluate("github.actor", github)).toThrow("unsupported");
    expect(() => evaluate("github.ref ==", github)).toThrow("expected");
  });
});
