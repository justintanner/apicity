import { Project, SyntaxKind } from "ts-morph";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..", "..");

/**
 * Per-provider configuration for the walker.
 * `entryFiles` are absolute paths to factory source files.
 * `factoryNames` are the names of the exported functions whose `return { ... }`
 * is the root of the endpoint tree.
 * `defaultBaseURL` is the fallback if the factory doesn't have a local
 * `baseURL = opts.baseURL ?? "..."` pattern.
 */
const PROVIDERS = [
  {
    name: "machgen",
    entryFiles: ["packages/provider/machgen/src/machgen.ts"],
    factoryNames: ["createMachGen"],
  },
  {
    name: "openai",
    entryFiles: ["packages/provider/openai/src/openai.ts"],
    factoryNames: ["createOpenAi"],
  },
  {
    name: "xai",
    entryFiles: ["packages/provider/xai/src/xai.ts"],
    factoryNames: ["createXai"],
  },
  {
    name: "anthropic",
    entryFiles: ["packages/provider/anthropic/src/anthropic.ts"],
    factoryNames: ["createAnthropic"],
  },
  {
    name: "fireworks",
    entryFiles: ["packages/provider/fireworks/src/fireworks.ts"],
    factoryNames: ["createFireworks"],
  },
  {
    name: "fal",
    entryFiles: ["packages/provider/fal/src/fal.ts"],
    factoryNames: ["createFal"],
  },
  {
    name: "kimicoding",
    entryFiles: ["packages/provider/kimicoding/src/kimicoding.ts"],
    factoryNames: ["createKimiCoding"],
  },
  {
    name: "zaicoding",
    entryFiles: ["packages/provider/zaicoding/src/zaicoding.ts"],
    factoryNames: ["createZaiCoding"],
  },
  {
    name: "google",
    entryFiles: ["packages/provider/google/src/google.ts"],
    factoryNames: ["createGoogle"],
  },
  {
    name: "googleflow",
    entryFiles: ["packages/provider/googleflow/src/google.ts"],
    factoryNames: ["createGoogleFlow"],
  },
  {
    name: "alibaba",
    entryFiles: ["packages/provider/alibaba/src/alibaba.ts"],
    factoryNames: ["createAlibaba"],
  },
  {
    name: "binance",
    entryFiles: ["packages/provider/binance/src/binance.ts"],
    factoryNames: ["createBinance"],
  },
  {
    name: "dropbox",
    entryFiles: ["packages/provider/dropbox/src/dropbox.ts"],
    factoryNames: ["createDropbox"],
  },
  {
    name: "openligadb",
    entryFiles: ["packages/provider/openligadb/src/openligadb.ts"],
    factoryNames: ["createOpenLigaDB"],
  },
  {
    name: "openf1",
    entryFiles: ["packages/provider/openf1/src/openf1.ts"],
    factoryNames: ["createOpenF1"],
  },
  {
    name: "s3",
    entryFiles: ["packages/provider/s3/src/s3.ts"],
    factoryNames: ["createS3"],
  },
  {
    name: "kie",
    entryFiles: [
      "packages/provider/kie/src/kie.ts",
      "packages/provider/kie/src/chat.ts",
      "packages/provider/kie/src/claude.ts",
      "packages/provider/kie/src/gemini.ts",
      "packages/provider/kie/src/responses.ts",
      "packages/provider/kie/src/gemini-31-pro.ts",
      "packages/provider/kie/src/gemini-36-flash-openai.ts",
      "packages/provider/kie/src/gemini-37-flash-openai.ts",
      "packages/provider/kie/src/gemini-38-flash-openai.ts",
      "packages/provider/kie/src/gemini-4-argon-openai.ts",
      "packages/provider/kie/src/gemini-4-neon-openai.ts",
      "packages/provider/kie/src/gemini-3-pro.ts",
      "packages/provider/kie/src/suno.ts",
      "packages/provider/kie/src/veo.ts",
      "packages/provider/kie/src/anthropic.ts",
      "packages/provider/kie/src/gpt-52.ts",
    ],
    factoryNames: [
      "createKie",
      "createChatProvider",
      "createClaudeProvider",
      "createGeminiProvider",
      "createResponsesProvider",
      "createGemini31ProProvider",
      "createGemini36FlashOpenaiProvider",
      "createGemini37FlashOpenaiProvider",
      "createGemini38FlashOpenaiProvider",
      "createGemini4ArgonOpenaiProvider",
      "createGemini4NeonOpenaiProvider",
      "createGemini3ProProvider",
      "createSunoProvider",
      "createVeoProvider",
      "createAnthropicProvider",
      "createGpt52Provider",
    ],
  },
  {
    name: "free-media-upload",
    entryFiles: ["packages/provider/free-media-upload/src/freeMediaUpload.ts"],
    factoryNames: ["createFreeMediaUpload"],
  },
  {
    name: "elevenlabs",
    entryFiles: [
      "packages/provider/elevenlabs/src/elevenlabs.ts",
      "packages/provider/elevenlabs/src/transport.ts",
      "packages/provider/elevenlabs/src/pronunciation-dictionaries.ts",
      "packages/provider/elevenlabs/src/models.ts",
      "packages/provider/elevenlabs/src/voices.ts",
      "packages/provider/elevenlabs/src/audio.ts",
      "packages/provider/elevenlabs/src/speech-to-text.ts",
      "packages/provider/elevenlabs/src/speech-to-text-realtime.ts",
      "packages/provider/elevenlabs/src/music.ts",
      "packages/provider/elevenlabs/src/speech-engine.ts",
      "packages/provider/elevenlabs/src/productions.ts",
      "packages/provider/elevenlabs/src/text-to-speech.ts",
      "packages/provider/elevenlabs/src/dubbing.ts",
      "packages/provider/elevenlabs/src/studio.ts",
      "packages/provider/elevenlabs/src/speech-to-speech.ts",
      "packages/provider/elevenlabs/src/user.ts",
      "packages/provider/elevenlabs/src/workspace.ts",
      "packages/provider/elevenlabs/src/service-accounts.ts",
      "packages/provider/elevenlabs/src/convai.ts",
      "packages/provider/elevenlabs/src/history.ts",
    ],
    factoryNames: [
      "createElevenLabs",
      "createPronunciationDictionariesEndpoints",
      "createModelsEndpoints",
      "createVoicesEndpoints",
      "createAudioEndpoints",
      "createSpeechToTextEndpoints",
      "createSpeechToTextRealtimeEndpoints",
      "createMusicEndpoints",
      "createSpeechEngineEndpoints",
      "createProductionsEndpoints",
      "createTextToSpeechEndpoints",
      "createDubbingEndpoints",
      "createStudioEndpoints",
      "createSpeechToSpeechEndpoints",
      "createUserEndpoints",
      "createWorkspaceEndpoints",
      "createServiceAccountsEndpoints",
      "createConvaiEndpoints",
      "createHistoryEndpoints",
    ],
  },
  {
    name: "x",
    entryFiles: ["packages/provider/x/src/x.ts"],
    factoryNames: ["createX"],
  },
  {
    name: "meta",
    entryFiles: ["packages/provider/meta/src/meta.ts"],
    factoryNames: ["createMeta"],
  },
  {
    name: "polymarket",
    entryFiles: [
      "packages/provider/polymarket/src/clob.ts",
      "packages/provider/polymarket/src/gamma.ts",
      "packages/provider/polymarket/src/data.ts",
    ],
    factoryNames: [
      "createClobProvider",
      "createGammaProvider",
      "createDataProvider",
    ],
  },
  {
    name: "youtube",
    entryFiles: ["packages/provider/youtube/src/youtube.ts"],
    factoryNames: ["createYouTube"],
  },
  {
    name: "telegram",
    entryFiles: ["packages/provider/telegram/src/telegram.ts"],
    factoryNames: ["createTelegram"],
  },
  {
    name: "quo",
    entryFiles: ["packages/provider/quo/src/quo.ts"],
    factoryNames: ["createQuo"],
  },
  {
    name: "dolthub",
    entryFiles: ["packages/provider/dolthub/src/dolthub.ts"],
    factoryNames: ["createDoltHub"],
  },
  {
    name: "simplefunctions",
    entryFiles: ["packages/provider/simplefunctions/src/simplefunctions.ts"],
    factoryNames: ["createSimpleFunctions"],
  },
  {
    name: "thesportsdb",
    entryFiles: ["packages/provider/thesportsdb/src/thesportsdb.ts"],
    factoryNames: ["createTheSportsDB"],
  },
  {
    name: "endless",
    entryFiles: ["packages/provider/endless/src/endless.ts"],
    factoryNames: ["createEndless"],
  },
  {
    name: "tiktok-creative-center",
    entryFiles: [
      "packages/provider/tiktok-creative-center/src/tiktokCreativeCenter.ts",
    ],
    factoryNames: ["createTiktokCreativeCenter"],
  },
  {
    name: "omkar",
    entryFiles: ["packages/provider/omkar/src/omkar.ts"],
    factoryNames: ["createOmkar"],
  },
  {
    name: "nunchux",
    entryFiles: ["packages/provider/nunchux/src/nunchux.ts"],
    factoryNames: ["createNunchux"],
  },
  {
    name: "wavespeed",
    entryFiles: ["packages/provider/wavespeed/src/wavespeed.ts"],
    factoryNames: ["createWaveSpeed"],
  },
  {
    name: "agnes",
    entryFiles: ["packages/provider/agnes/src/agnes.ts"],
    factoryNames: ["createAgnes"],
  },
  {
    name: "bach",
    entryFiles: ["packages/provider/bach/src/bach.ts"],
    factoryNames: ["createBach"],
  },
  {
    name: "firecrawl",
    entryFiles: ["packages/provider/firecrawl/src/firecrawl.ts"],
    factoryNames: ["createFirecrawl"],
  },
  {
    name: "flow2api",
    entryFiles: ["packages/provider/flow2api/src/flow2api.ts"],
    factoryNames: ["createFlow2Api"],
  },
];

const TSV_ONLY_PROVIDERS = ["b2"];

export const METHOD_KEYS = new Set([
  "post",
  "get",
  "put",
  "delete",
  "patch",
  "head",
]);

export const STREAM_KEYS = new Set(["stream", "ws", "run"]);

function selectProviders(providerNames = []) {
  if (providerNames.length === 0) return PROVIDERS;

  const requested = new Set(providerNames);
  return PROVIDERS.filter((provider) => requested.has(provider.name));
}

function loadProject(providerNames = []) {
  const project = new Project({
    useInMemoryFileSystem: false,
    skipAddingFilesFromTsConfig: true,
    compilerOptions: {
      target: 99, // ES2022+
      module: 99, // ESNext
      moduleResolution: 2, // Node
      strict: true,
      esModuleInterop: true,
      skipLibCheck: true,
      allowJs: false,
    },
  });
  for (const p of selectProviders(providerNames)) {
    for (const f of p.entryFiles) {
      project.addSourceFileAtPath(path.join(REPO_ROOT, f));
    }
  }
  return project;
}

function findFactory(sourceFile, name) {
  for (const fn of sourceFile.getFunctions()) {
    if (fn.getName() === name && fn.isExported()) return fn;
  }
  for (const v of sourceFile.getVariableDeclarations()) {
    if (v.getName() !== name) continue;
    const init = v.getInitializer();
    if (
      init &&
      (init.getKind() === SyntaxKind.ArrowFunction ||
        init.getKind() === SyntaxKind.FunctionExpression)
    ) {
      return init;
    }
  }
  return null;
}

function extractBaseURLs(factoryFn) {
  const body = factoryFn.getBody();
  const urls = new Map();
  if (!body) return urls;
  for (const stmt of body.getStatements()) {
    if (stmt.getKind() !== SyntaxKind.VariableStatement) continue;
    for (const decl of stmt.getDeclarations()) {
      if (!BASE_URL_IDENTIFIERS.has(decl.getName())) continue;
      const init = decl.getInitializer();
      if (!init) continue;
      const base = evalUrlExpr(init);
      if (base) urls.set(decl.getName(), base);
    }
  }
  return urls;
}

/**
 * Best-effort evaluation of a URL-like TS expression. Recognizes:
 *   "literal"
 *   (x ?? "literal")
 *   expr + "suffix"
 *   "prefix" + expr
 *   (x ?? "a") + "/v1"
 */
function evalUrlExpr(node) {
  if (!node) return null;
  const k = node.getKind();
  if (
    k === SyntaxKind.StringLiteral ||
    k === SyntaxKind.NoSubstitutionTemplateLiteral
  ) {
    return node.getLiteralText();
  }
  if (k === SyntaxKind.ParenthesizedExpression) {
    return evalUrlExpr(node.getExpression());
  }
  if (k === SyntaxKind.BinaryExpression) {
    const op = node.getOperatorToken().getText();
    if (op === "??" || op === "||") {
      // Prefer the right-hand fallback literal when the left is opts.baseURL
      return evalUrlExpr(node.getRight()) ?? evalUrlExpr(node.getLeft());
    }
    if (op === "+") {
      const l = evalUrlExpr(node.getLeft()) ?? "";
      const r = evalUrlExpr(node.getRight()) ?? "";
      if (!l && !r) return null;
      return l + r;
    }
  }
  // Fallback: any string literal descendant
  const literal = node.getFirstDescendantByKind(SyntaxKind.StringLiteral);
  if (literal) return literal.getLiteralText();
  return null;
}

function getReturnObject(factoryFn) {
  const body = factoryFn.getBody();
  if (!body) return null;
  for (const stmt of body.getStatements()) {
    if (stmt.getKind() !== SyntaxKind.ReturnStatement) continue;
    const expr = stmt.getExpression();
    if (!expr) continue;
    return expr;
  }
  return null;
}

/**
 * Resolve a node to its "endpoint-or-object" form.
 * - If it's an identifier, follow to the variable's initializer.
 * - If it's `Object.assign(base, extra, ...)`, unwrap to merge all args.
 * - Returns a list of nodes that represent the effective contents at this position:
 *   either ObjectLiteralExpressions (to descend into) or callable nodes (endpoints).
 */
function resolveNode(node, visited = new Set()) {
  if (!node || visited.has(node)) return [];
  visited.add(node);

  const kind = node.getKind();

  if (kind === SyntaxKind.ParenthesizedExpression) {
    return resolveNode(node.getExpression(), visited);
  }

  if (kind === SyntaxKind.AsExpression) {
    return resolveNode(node.getExpression(), visited);
  }

  if (kind === SyntaxKind.Identifier) {
    const name = node.getText();
    const out = [];
    // Try ts-morph's definition resolution first
    let defs = [];
    try {
      defs = node.getDefinitionNodes();
    } catch {
      defs = [];
    }
    // Fallback: syntactic name lookup in the enclosing source file
    if (!defs.length) {
      defs = findDeclarationsByName(node, name);
    }
    for (const def of defs) {
      if (def.getKind() === SyntaxKind.VariableDeclaration) {
        const init = def.getInitializer();
        if (init) out.push(...resolveNode(init, visited));
      } else if (
        def.getKind() === SyntaxKind.FunctionDeclaration ||
        def.getKind() === SyntaxKind.FunctionExpression ||
        def.getKind() === SyntaxKind.ArrowFunction
      ) {
        out.push(def);
      } else if (def.getKind() === SyntaxKind.Parameter) {
        // Parameter reference (e.g., baseURL in a sub-factory) — opaque.
      }
    }
    return out;
  }

  if (kind === SyntaxKind.PropertyAccessExpression) {
    // e.g., postV1.chat.completions — follow to the referenced leaf
    const sym = node.getSymbol();
    if (!sym) return [node];
    const decls = sym.getDeclarations();
    const out = [];
    for (const d of decls) {
      if (d.getKind() === SyntaxKind.PropertyAssignment) {
        const init = d.getInitializer();
        if (init) out.push(...resolveNode(init, visited));
      } else if (d.getKind() === SyntaxKind.ShorthandPropertyAssignment) {
        out.push(d);
      } else {
        out.push(d);
      }
    }
    return out.length ? out : [node];
  }

  if (kind === SyntaxKind.CallExpression) {
    const expr = node.getExpression();
    // Object.assign(base, { extra... })
    if (
      expr.getKind() === SyntaxKind.PropertyAccessExpression &&
      expr.getName() === "assign" &&
      expr.getExpression().getText() === "Object"
    ) {
      const args = node.getArguments();
      const merged = [];
      for (const a of args) {
        merged.push(...resolveNode(a, visited));
      }
      return merged;
    }
    // attachExamples(provider) — generated wrapper that hangs HAR-derived
    // examples off endpoint functions and returns the same provider object.
    // Unwrap it so the walker sees the underlying object literal.
    if (
      expr.getKind() === SyntaxKind.Identifier &&
      expr.getText() === "attachExamples"
    ) {
      const args = node.getArguments();
      if (args.length > 0) return resolveNode(args[0], visited);
    }
    // withPaidGate(name, tree, opts) unwraps the 2nd arg
    if (
      expr.getKind() === SyntaxKind.Identifier &&
      expr.getText() === "withPaidGate"
    ) {
      const args = node.getArguments();
      if (args.length >= 2) return resolveNode(args[1], visited);
    }
    // Spread factory call like `...createClaudeProvider(...)` — handled by caller
    // via spread expression resolution; here we treat as opaque.
    return [node];
  }

  if (
    kind === SyntaxKind.ArrowFunction ||
    kind === SyntaxKind.FunctionExpression ||
    kind === SyntaxKind.FunctionDeclaration
  ) {
    return [node];
  }

  if (kind === SyntaxKind.ObjectLiteralExpression) {
    return [node];
  }

  return [node];
}

/**
 * Given an async-function leaf node, find the node that should carry the URL
 * comment. The comment belongs at the endpoint's DEFINITION site. Priority:
 *
 *   1. The innermost enclosing PropertyAssignment (inline definition inside
 *      an object literal — e.g., `completions: Object.assign(async (...), ...)`)
 *   2. The enclosing standalone FunctionDeclaration (e.g., `async function chatImpl`)
 *   3. The enclosing standalone VariableStatement (e.g., `const messages = Object.assign(...)`)
 *
 * (1) takes precedence over (3) so we don't collapse dozens of endpoints that
 * live inside a single `const postV1 = { ... }` onto the same anchor.
 */
function findCommentAnchor(leafNode) {
  let cur = leafNode;
  let innerPropertyAssignment = null;
  while (cur) {
    const k = cur.getKind();
    if (k === SyntaxKind.PropertyAssignment && !innerPropertyAssignment) {
      innerPropertyAssignment = cur;
      // Keep walking — want the innermost property assignment but also want
      // to know if we exit without finding one at all.
    }
    if (k === SyntaxKind.FunctionDeclaration) {
      return innerPropertyAssignment ?? cur;
    }
    if (k === SyntaxKind.VariableStatement) {
      return innerPropertyAssignment ?? cur;
    }
    cur = cur.getParent?.();
  }
  return innerPropertyAssignment ?? leafNode;
}

function findDeclarationsByName(fromNode, name) {
  const results = [];
  const sourceFile = fromNode.getSourceFile();
  const seen = new Set();
  const visit = (stmt) => {
    const k = stmt.getKind();
    if (k === SyntaxKind.VariableStatement) {
      for (const decl of stmt.getDeclarations()) {
        if (decl.getName() === name && !seen.has(decl)) {
          results.push(decl);
          seen.add(decl);
        }
      }
    } else if (
      k === SyntaxKind.FunctionDeclaration &&
      stmt.getName() === name &&
      !seen.has(stmt)
    ) {
      results.push(stmt);
      seen.add(stmt);
    }
  };
  // 1) Walk enclosing blocks from innermost out
  let ancestor = fromNode.getParent();
  while (ancestor) {
    if (ancestor.getKind() === SyntaxKind.Block) {
      for (const s of ancestor.getStatements()) visit(s);
    }
    ancestor = ancestor.getParent();
  }
  // 2) Top-level source file statements
  for (const s of sourceFile.getStatements()) visit(s);
  return results;
}

function isAsyncCallable(node) {
  if (!node) return false;
  if (node.getKind() === SyntaxKind.CallExpression) {
    return !!extractEndpointFactoryCall(node);
  }
  const k = node.getKind();
  if (
    k === SyntaxKind.ArrowFunction ||
    k === SyntaxKind.FunctionExpression ||
    k === SyntaxKind.FunctionDeclaration
  ) {
    return node.isAsync
      ? node.isAsync()
      : !!node.getModifier?.(SyntaxKind.AsyncKeyword);
  }
  return false;
}

const HTTP_METHODS = ["GET", "POST", "PUT", "DELETE", "PATCH", "HEAD"];

const ENDPOINT_FACTORY_HELPERS = new Set([
  "jsonGet",
  "jsonBody",
  "jsonOptionalBody",
]);

// Helper-function name → implied HTTP method when first arg is a path.
const HELPER_METHOD_HINTS = {
  // GET family
  makeGetRequest: "GET",
  makeGetTextRequest: "GET",
  makeGetBinaryRequest: "GET",
  makeCodexGetRequest: "GET",
  getRequest: "GET",
  // DELETE family
  makeDeleteRequest: "DELETE",
  deleteRequest: "DELETE",
  // PUT / PATCH family
  makePutRequest: "PUT",
  makePatchRequest: "PATCH",
  // POST family (default)
  makeRequest: "POST",
  makeBinaryRequest: "POST",
  makeEmptyPostRequest: "POST",
  makeJsonRequest: "POST",
  makeFormRequest: "POST",
  makeFormRequestText: "POST",
  makeBinaryPostRequest: "POST",
  makeManagementRequest: "POST",
  makeManagementRootRequest: "POST",
  makeStreamRequest: "POST",
  makeSSERequest: "POST",
  makeAudioRequest: "POST",
  makeAudioBatchRequest: "POST",
  makeStreamPostWithQuery: "POST",
  makeStreamPost: "POST",
  makePostWithQuery: "POST",
  streamRequest: "POST",
  sseRequest: "POST",
  jsonRequest: "POST",
  postRequest: "POST",
  makeMultipartRequest: "POST",
  makeMultipartJsonRequest: "POST",
  makeMultipartBinaryRequest: "POST",
  makeUploadRequest: "POST",
  makeCloudCodeRequest: "POST",
};

// Helpers whose first arg is always a full absolute URL (free only).
// `makeFormRequest` means something different per-provider — some pass a
// relative path, some pass an absolute URL — so we DON'T hard-code it here and
// instead inspect the argument: if it starts with `http(s)://`, it's absolute.
const ABSOLUTE_URL_HELPERS = new Set([]);

// Helper-function name → base URL override when the helper constructs its own
// full URL internally (e.g. YouTube upload endpoints that swap /youtube/v3 for
// /upload/youtube/v3). Used only when the call site does not pass an explicit
// baseOverride option.
const HELPER_BASE_URLS = {
  makeUploadRequest: "https://www.googleapis.com/upload/youtube/v3",
  makeManagementRequest: "https://management-api.x.ai/v1",
  makeManagementRootRequest: "https://management-api.x.ai",
  makeModelsRequest: "https://api.fireworks.ai",
  // openai Codex usage lives on the ChatGPT backend, not api.openai.com.
  makeCodexGetRequest: "https://chatgpt.com/backend-api",
  // google Antigravity usage lives on the Cloud Code backend, not aiplatform.
  makeCloudCodeRequest: "https://cloudcode-pa.googleapis.com",
};

/**
 * Detect an endpoint function that overloads one parameter on `typeof x === "string"`
 * (or `!== "string"`) to dispatch between a collection/create call and a by-id call.
 *
 * Returns `{ param, inverted, thenStatement }` when the guard sits directly in the
 * function body, or `null` otherwise.
 */
function findStringOverloadGuard(fnNode) {
  if (!fnNode.getParameters) return null;
  const body = fnNode.getBody?.();
  if (!body || body.getKind() !== SyntaxKind.Block) return null;
  const paramNames = new Set(fnNode.getParameters().map((p) => p.getName()));
  for (const stmt of body.getStatements()) {
    if (stmt.getKind() !== SyntaxKind.IfStatement) continue;
    const cond = stmt.getExpression().getText().trim();
    const eq = cond.match(/^typeof\s+(\w+)\s*===\s*["']string["']$/);
    if (eq && paramNames.has(eq[1])) {
      return {
        param: eq[1],
        inverted: false,
        thenStatement: stmt.getThenStatement(),
      };
    }
    const neq = cond.match(/^typeof\s+(\w+)\s*!==\s*["']string["']$/);
    if (neq && paramNames.has(neq[1])) {
      return {
        param: neq[1],
        inverted: true,
        thenStatement: stmt.getThenStatement(),
      };
    }
  }
  return null;
}

function isDescendantOf(node, ancestor) {
  let cur = node;
  while (cur) {
    if (cur === ancestor) return true;
    cur = cur.getParent?.();
  }
  return false;
}

function extractFirstRequestCall(calls) {
  for (const call of calls) {
    const expr = call.getExpression();
    const name = expr.getText();
    const args = call.getArguments();
    if (!args.length) continue;

    // Shape A: helper("METHOD", "/path", ...) — method is first arg string literal
    if (args[0].getKind() === SyntaxKind.StringLiteral) {
      const first = args[0].getLiteralText().toUpperCase();
      if (HTTP_METHODS.includes(first) && args.length > 1) {
        const p = extractPath(args[1]);
        if (p) {
          let baseOverride = null;
          for (let i = args.length - 1; i >= 2; i--) {
            const bo = extractBaseOverride(args[i]);
            if (bo) {
              baseOverride = bo;
              break;
            }
            if (args[i].getKind() === SyntaxKind.Identifier) {
              const idName = args[i].getText();
              if (BASE_URL_IDENTIFIERS.has(idName)) {
                baseOverride = `{${idName}}`;
                break;
              }
            }
          }
          return {
            method: first,
            path: p,
            baseOverride: baseOverride ?? HELPER_BASE_URLS[name] ?? null,
          };
        }
      }
    }

    // Shape B: doFetch(`${baseURL}/path`, { method: "POST", ... })
    //  or:     kieRequest(`${baseURL}/path`, { method: "POST", body, ... })
    if (name === "doFetch" || name === "fetch" || name === "kieRequest") {
      const p = extractPath(args[0]);
      const m = extractMethodFromOptions(args[1]);
      const baseIdentifier = extractLeadingBaseIdentifier(args[0]);
      if (p) {
        return {
          method: m || "POST",
          path: p,
          baseOverride: baseIdentifier ? `{${baseIdentifier}}` : null,
        };
      }
    }

    // Shape C: helper("/path", body?, signal?, options?) — method inferred from helper name
    if (HELPER_METHOD_HINTS[name]) {
      const p = extractPath(args[0]);
      if (p) {
        // Check for baseOverride in the last argument (could be index 2 or 3 depending on helper)
        let baseOverride = null;
        for (let i = args.length - 1; i >= 2; i--) {
          const bo = extractBaseOverride(args[i]);
          if (bo) {
            baseOverride = bo;
            break;
          }
        }
        if (!baseOverride && HELPER_BASE_URLS[name]) {
          baseOverride = HELPER_BASE_URLS[name];
        }
        return {
          method: HELPER_METHOD_HINTS[name],
          path: p,
          absolute: ABSOLUTE_URL_HELPERS.has(name) || /^https?:\/\//i.test(p),
          baseOverride,
        };
      }
    }

    // Shape D: absolute URL passed to any fetch-like helper
    if (args.length >= 1) {
      const p = extractPath(args[0]);
      if (p && /^https?:\/\//i.test(p)) {
        const m = extractMethodFromOptions(args[1]) || "POST";
        return { method: m, path: p, absolute: true };
      }
    }
  }
  return null;
}

/**
 * Extract (method, path) from an async function body by scanning call
 * expressions. Returns the first confident match. For overloaded endpoints
 * that guard a by-id branch with `if (typeof x === "string")`, prefers the
 * default (collection/create) branch and attaches `stringOverload`.
 */
function extractMethodAndPath(fnNode, visited = new Set()) {
  if (visited.has(fnNode)) return { method: null, path: null };
  visited.add(fnNode);
  if (fnNode.getKind() === SyntaxKind.CallExpression) {
    const helper = extractEndpointFactoryCall(fnNode);
    if (helper) return helper;
  }
  const body = fnNode.getBody?.();
  if (!body) return { method: null, path: null };

  const calls = body.getDescendantsOfKind(SyntaxKind.CallExpression);
  // First pass: known request helpers. When the function overloads a string ID
  // parameter via `if (typeof x === "string")`, pick the default (collection /
  // create) call as the endpoint's canonical URL and record the by-id overload.
  const guard = findStringOverloadGuard(fnNode);
  if (guard) {
    const inThen = calls.filter((c) => isDescendantOf(c, guard.thenStatement));
    const outsideThen = calls.filter(
      (c) => !isDescendantOf(c, guard.thenStatement)
    );
    const defaultCalls = guard.inverted ? inThen : outsideThen;
    const overloadCalls = guard.inverted ? outsideThen : inThen;
    const defaultMatch = extractFirstRequestCall(defaultCalls);
    const overloadMatch = extractFirstRequestCall(overloadCalls);
    if (defaultMatch) {
      return {
        ...defaultMatch,
        stringOverload: overloadMatch
          ? { param: guard.param, path: overloadMatch.path }
          : null,
      };
    }
    if (overloadMatch) return overloadMatch;
  } else {
    const direct = extractFirstRequestCall(calls);
    if (direct) return direct;
  }

  // Second pass: proxy calls — `return await someLocalFn(...)` where the
  // local function is itself an endpoint. Recursively resolve.
  for (const call of calls) {
    const expr = call.getExpression();
    const ek = expr.getKind();
    let targetName = null;
    if (ek === SyntaxKind.Identifier) {
      targetName = expr.getText();
    } else if (
      ek === SyntaxKind.PropertyAccessExpression &&
      expr.getExpression().getKind() === SyntaxKind.Identifier
    ) {
      // `postMessages.countTokens(req, signal)` — follow to the base identifier
      targetName = expr.getExpression().getText();
    }
    if (!targetName) continue;
    // Skip helper-like names (they're handled above)
    if (
      HELPER_METHOD_HINTS[targetName] ||
      targetName === "doFetch" ||
      targetName === "fetch"
    ) {
      continue;
    }
    const decls = findDeclarationsByName(fnNode, targetName);
    for (const d of decls) {
      let candidate = null;
      if (d.getKind() === SyntaxKind.FunctionDeclaration) {
        candidate = d;
      } else if (d.getKind() === SyntaxKind.VariableDeclaration) {
        const init = d.getInitializer();
        if (!init) continue;
        const resolved = resolveNode(init, new Set());
        candidate = resolved.find((n) => isAsyncCallable(n));
      }
      if (!candidate || !isAsyncCallable(candidate)) continue;
      const sub = extractMethodAndPath(candidate, visited);
      if (sub.method && sub.path) {
        // For property-access proxies (`postMessages.countTokens`), we want
        // the nested endpoint — but resolving only the base function gives us
        // the TOP-level endpoint. In that case, try to resolve the child.
        if (
          ek === SyntaxKind.PropertyAccessExpression &&
          d.getKind() === SyntaxKind.VariableDeclaration
        ) {
          const childName = expr.getName();
          const subEndpoint = findChildEndpoint(d, childName);
          if (subEndpoint) {
            const sub2 = extractMethodAndPath(subEndpoint, visited);
            if (sub2.method && sub2.path) return sub2;
          }
        }
        return sub;
      }
    }
  }

  return { method: null, path: null };
}

function extractEndpointFactoryCall(call) {
  const expr = call.getExpression();
  if (expr.getKind() !== SyntaxKind.Identifier) return null;
  const helper = expr.getText();
  if (!ENDPOINT_FACTORY_HELPERS.has(helper)) return null;

  const args = call.getArguments();
  let method = null;
  let pathBuilder = null;
  let pathArg = null;

  if (helper === "jsonGet") {
    method = "GET";
    pathBuilder = args[1] ?? null;
    pathArg = args[2] ?? null;
  } else {
    const methodArg = args[0];
    if (methodArg?.getKind() === SyntaxKind.StringLiteral) {
      method = methodArg.getLiteralText().toUpperCase();
    }
    pathBuilder = args[2] ?? null;
    pathArg = args[3] ?? null;
  }

  let path = extractPath(pathArg);
  if (path && pathBuilder?.getText().match(/queryFrom|buildQuery/)) {
    path += "{query}";
  }
  return { method, path };
}

/**
 * Given a VariableDeclaration whose initializer is an Object.assign(fn, {kids}),
 * find the child callable with the given name.
 */
function findChildEndpoint(varDecl, childName) {
  const init = varDecl.getInitializer();
  if (!init || init.getKind() !== SyntaxKind.CallExpression) return null;
  const expr = init.getExpression();
  if (
    expr.getKind() !== SyntaxKind.PropertyAccessExpression ||
    expr.getName() !== "assign" ||
    expr.getExpression().getText() !== "Object"
  ) {
    return null;
  }
  for (const arg of init.getArguments().slice(1)) {
    if (arg.getKind() !== SyntaxKind.ObjectLiteralExpression) continue;
    for (const prop of arg.getProperties()) {
      if (prop.getKind() !== SyntaxKind.PropertyAssignment) continue;
      if (prop.getName() !== childName) continue;
      const pi = prop.getInitializer();
      if (!pi) continue;
      const resolved = resolveNode(pi, new Set());
      const callable = resolved.find((n) => isAsyncCallable(n));
      if (callable) return callable;
    }
  }
  return null;
}

// Identifier names that represent a factory-level base URL (should NOT be
// emitted as path placeholders — the URL constructor will prepend baseURL).
const BASE_URL_IDENTIFIERS = new Set([
  "baseURL",
  "base",
  "baseUrl",
  "apiBase",
  "apiBaseURL",
  "v1BaseURL",
  "v2BaseURL",
  "dataBaseURL",
  "eapiBaseURL",
  "coinMBaseURL",
  "spotBaseURL",
  "spotDataBaseURL",
  "fapiBaseURL",
  "futuresDataBaseURL",
  "dapiBaseURL",
  "uploadBaseURL",
  "uploadBaseURL",
  "uploadBase",
  "nativeBaseURL", // alibaba uses this for /api/v1 vs /compatible-mode/v1
  "queueBaseURL", // fal's queue.fal.run submit/status/result host
]);

function extractPath(argNode) {
  if (!argNode) return null;
  const k = argNode.getKind();
  if (k === SyntaxKind.StringLiteral) {
    return argNode.getLiteralText();
  }
  if (k === SyntaxKind.NoSubstitutionTemplateLiteral) {
    return argNode.getLiteralText();
  }
  if (k === SyntaxKind.TemplateExpression) {
    let result = "";
    const head = argNode.getHead().getLiteralText();
    result += head;
    const spans = argNode.getTemplateSpans();
    for (let i = 0; i < spans.length; i++) {
      const span = spans[i];
      const expr = span.getExpression();
      // Skip the `baseURL` placeholder when it appears as the first span with
      // an empty head — the URL builder will re-prepend baseURL itself.
      if (
        i === 0 &&
        head === "" &&
        expr.getKind() === SyntaxKind.Identifier &&
        BASE_URL_IDENTIFIERS.has(expr.getText())
      ) {
        result += span.getLiteral().getLiteralText();
        continue;
      }
      result += synthesizePlaceholder(expr);
      result += span.getLiteral().getLiteralText();
    }
    return result || null;
  }
  return null;
}

function extractLeadingBaseIdentifier(argNode) {
  if (!argNode) return null;
  const k = argNode.getKind();
  if (k === SyntaxKind.TemplateExpression) {
    const head = argNode.getHead().getLiteralText();
    const firstSpan = argNode.getTemplateSpans()[0];
    if (!firstSpan || head !== "") return null;
    const expr = firstSpan.getExpression();
    if (
      expr.getKind() === SyntaxKind.Identifier &&
      BASE_URL_IDENTIFIERS.has(expr.getText())
    ) {
      return expr.getText();
    }
  }
  if (k === SyntaxKind.BinaryExpression) {
    const left = argNode.getLeft();
    if (
      left.getKind() === SyntaxKind.Identifier &&
      BASE_URL_IDENTIFIERS.has(left.getText())
    ) {
      return left.getText();
    }
  }
  return null;
}

function synthesizePlaceholder(expr) {
  const text = expr.getText();
  // encodeURIComponent(foo) → {foo}, but encodeURIComponent(req.foo) → {param}
  const m = text.match(/^encodeURIComponent\(\s*(\w+)\s*\)$/);
  if (m) return `{${m[1]}}`;
  // Simple identifier like `id` → {id}
  if (expr.getKind() === SyntaxKind.Identifier) {
    return `{${text}}`;
  }
  // Otherwise generic placeholder
  return `{param}`;
}

function extractMethodFromOptions(argNode) {
  if (!argNode) return null;
  if (argNode.getKind() !== SyntaxKind.ObjectLiteralExpression) return null;
  for (const prop of argNode.getProperties()) {
    if (prop.getKind() !== SyntaxKind.PropertyAssignment) continue;
    const name = prop.getName?.();
    if (name !== "method") continue;
    const init = prop.getInitializer();
    if (init && init.getKind() === SyntaxKind.StringLiteral) {
      return init.getLiteralText().toUpperCase();
    }
  }
  return null;
}

function extractBaseOverride(optionsNode) {
  if (!optionsNode) return null;
  if (optionsNode.getKind() === SyntaxKind.Identifier) {
    const idName = optionsNode.getText();
    if (BASE_URL_IDENTIFIERS.has(idName)) {
      return `{${idName}}`;
    }
  }
  if (optionsNode.getKind() !== SyntaxKind.ObjectLiteralExpression) return null;
  for (const prop of optionsNode.getProperties()) {
    if (prop.getKind() !== SyntaxKind.PropertyAssignment) continue;
    const name = prop.getName?.();
    if (name !== "baseOverride") continue;
    const init = prop.getInitializer();
    if (!init) continue;
    const evaluated = evalUrlLikeExpr(init);
    if (evaluated) return evaluated;
    // Identifier like nativeBaseURL — resolve it if possible
    if (init.getKind() === SyntaxKind.Identifier) {
      const idName = init.getText();
      if (BASE_URL_IDENTIFIERS.has(idName)) {
        return `{${idName}}`;
      }
    }
  }
  return null;
}

function evalUrlLikeExpr(node) {
  if (!node) return null;
  const k = node.getKind();
  if (
    k === SyntaxKind.StringLiteral ||
    k === SyntaxKind.NoSubstitutionTemplateLiteral ||
    k === SyntaxKind.TemplateExpression
  ) {
    return extractPath(node);
  }
  if (k === SyntaxKind.ParenthesizedExpression) {
    return evalUrlLikeExpr(node.getExpression());
  }
  if (k === SyntaxKind.BinaryExpression) {
    const op = node.getOperatorToken().getText();
    if (op === "??" || op === "||") {
      return (
        evalUrlLikeExpr(node.getRight()) ?? evalUrlLikeExpr(node.getLeft())
      );
    }
    if (op === "+") {
      const l = evalUrlLikeExpr(node.getLeft()) ?? "";
      const r = evalUrlLikeExpr(node.getRight()) ?? "";
      return l || r ? l + r : null;
    }
  }
  return null;
}

/**
 * Walk an object literal or resolved-endpoint node, yielding { dotPath, leafNode } pairs.
 * - Descends through nested ObjectLiteralExpressions.
 * - Resolves identifier references via resolveNode.
 * - Treats async callables as leaves.
 */
function* walkReturnTree(node, pathStack, visited) {
  const resolved = resolveNode(node, new Set(visited));
  for (const n of resolved) {
    const k = n.getKind();
    if (
      k === SyntaxKind.ArrowFunction ||
      k === SyntaxKind.FunctionExpression ||
      k === SyntaxKind.FunctionDeclaration
    ) {
      yield { dotPath: pathStack.slice(), leafNode: n };
      continue;
    }
    if (k === SyntaxKind.CallExpression && extractEndpointFactoryCall(n)) {
      yield { dotPath: pathStack.slice(), leafNode: n };
      continue;
    }
    if (k === SyntaxKind.ObjectLiteralExpression) {
      for (const prop of n.getProperties()) {
        const pk = prop.getKind();
        if (pk === SyntaxKind.PropertyAssignment) {
          const name = prop.getName();
          // Skip attached metadata (schema, payloadSchema, validatePayload) on Object.assign endpoints
          if (
            name === "schema" ||
            name === "payloadSchema" ||
            name === "validatePayload" ||
            name === "modelInputSchemas"
          ) {
            continue;
          }
          const init = prop.getInitializer();
          if (!init) continue;
          yield* walkReturnTree(
            init,
            [...pathStack, { key: name, propNode: prop }],
            visited
          );
        } else if (pk === SyntaxKind.ShorthandPropertyAssignment) {
          const name = prop.getName();
          // Resolve the identifier to its declaration (prefer syntactic lookup)
          const decls = findDeclarationsByName(prop, name);
          for (const d of decls) {
            if (d.getKind() === SyntaxKind.VariableDeclaration) {
              const init = d.getInitializer();
              if (init) {
                yield* walkReturnTree(
                  init,
                  [...pathStack, { key: name, propNode: prop }],
                  visited
                );
              }
            } else if (d.getKind() === SyntaxKind.FunctionDeclaration) {
              yield {
                dotPath: [...pathStack, { key: name, propNode: prop }],
                leafNode: d,
              };
            }
          }
        } else if (pk === SyntaxKind.SpreadAssignment) {
          const expr = prop.getExpression();
          yield* walkReturnTree(expr, pathStack, visited);
        } else if (pk === SyntaxKind.MethodDeclaration) {
          const name = prop.getName();
          yield {
            dotPath: [...pathStack, { key: name, propNode: prop }],
            leafNode: prop,
          };
        }
      }
      continue;
    }
    // Unknown node shape — skip silently
  }
}

function methodFromPathStack(pathStack) {
  // Look for the first top-level key that matches a method name exactly,
  // or a "postV1" / "getApiV1" style intermediate-namespace name.
  for (const seg of pathStack) {
    const k = String(seg.key);
    const lower = k.toLowerCase();
    if (METHOD_KEYS.has(lower)) return lower.toUpperCase();
    // Match `postV1`, `getApiV1`, `deleteV1ModelsRequests`, `postStreamV1`,
    // etc. — only when the verb is followed by a namespace marker like
    // `V<digit>` or `Api`/`Stream`. Avoid false matches like `getResult`.
    const m = k.match(
      /^(post|get|put|delete|patch)(?=(V\d|Api|Stream|Ws|Sse|Management|Binary|Empty|Form|Json|Multipart|Get|Post))/
    );
    if (m) return m[1].toUpperCase();
  }
  return null;
}

function logicalDotPath(pathStack, providerName) {
  // Drop HTTP-method segments from the user-facing dotted path.
  // Also drop "stream"/"ws"/"run" pseudo-method segments.
  const keys = pathStack.map((s) => String(s.key));
  const filtered = keys.filter((k) => {
    const l = k.toLowerCase();
    if (providerName !== "s3" && METHOD_KEYS.has(l)) return false;
    if (STREAM_KEYS.has(l)) return false;
    return true;
  });
  return filtered.join(".");
}

function fullDotPath(pathStack) {
  return pathStack.map((s) => String(s.key)).join(".");
}

/**
 * Wrapper that dedupes walker output by (file, anchor node start position),
 * preferring the emission with the most complete metadata (method + fullUrl).
 * The raw walker can visit the same endpoint via multiple alias paths in the
 * return tree (e.g., `postV1.messages` and `legacyV1.messages`); this collapses
 * them to a single record per definition site.
 */
export async function* walkAllEndpoints(project, options = {}) {
  const byAnchor = new Map();
  for await (const ep of walkAllEndpointsRaw(project, options)) {
    const anchor = ep.commentNode ?? ep.propNode;
    if (!anchor) {
      yield ep;
      continue;
    }
    const key = `${anchor.getSourceFile().getFilePath()}:${anchor.getStart()}`;
    const prev = byAnchor.get(key);
    if (!prev) {
      byAnchor.set(key, ep);
      continue;
    }
    // Prefer the emission with method AND fullUrl set
    const score = (e) =>
      (e.method ? 2 : 0) + (e.fullUrl && e.fullUrl !== "?" ? 1 : 0);
    if (score(ep) > score(prev)) byAnchor.set(key, ep);
  }
  for (const ep of byAnchor.values()) yield ep;
}

async function* walkAllEndpointsRaw(project, options = {}) {
  const providerNames = options.providers ?? [];
  for (const provider of selectProviders(providerNames)) {
    const providerBaseURLs = new Map(); // factoryName → baseURL literal
    const providerBaseURLMaps = new Map(); // factoryName → local base var map
    // First pass: resolve baseURL per factory
    for (const file of provider.entryFiles) {
      const sf = project.getSourceFile(path.join(REPO_ROOT, file));
      if (!sf) continue;
      for (const name of provider.factoryNames) {
        const fn = findFactory(sf, name);
        if (!fn) continue;
        const baseURLs = extractBaseURLs(fn);
        if (baseURLs.size) providerBaseURLMaps.set(name, baseURLs);
        const base = baseURLs.get("baseURL");
        if (base) providerBaseURLs.set(name, base);
      }
    }

    for (const file of provider.entryFiles) {
      const sf = project.getSourceFile(path.join(REPO_ROOT, file));
      if (!sf) continue;
      for (const name of provider.factoryNames) {
        const fn = findFactory(sf, name);
        if (!fn) continue;
        const retExpr = getReturnObject(fn);
        if (!retExpr) continue;
        const baseURL =
          providerBaseURLs.get(name) ??
          [...providerBaseURLs.values()][0] ??
          null;
        const baseURLMap = providerBaseURLMaps.get(name) ?? new Map();
        for (const { dotPath, leafNode } of walkReturnTree(
          retExpr,
          [],
          new Set()
        )) {
          if (!isAsyncCallable(leafNode)) continue;
          const {
            method: methodFromBody,
            path: rawPath,
            absolute,
            baseOverride,
            stringOverload,
          } = extractMethodAndPath(leafNode);
          const methodFromPath = methodFromPathStack(dotPath);
          const method =
            provider.name === "dropbox" && methodFromBody
              ? methodFromBody
              : methodFromPath || methodFromBody;
          const pth = rawPath;
          const logical = logicalDotPath(dotPath, provider.name);
          const full = fullDotPath(dotPath);
          let fullUrl;
          if (!pth) {
            fullUrl = null;
          } else if (absolute || /^https?:\/\//i.test(pth)) {
            fullUrl = pth;
          } else if (
            provider.name === "fireworks" &&
            pth.startsWith("/v1/accounts")
          ) {
            const p = pth.startsWith("/") ? pth : "/" + pth;
            fullUrl = `https://api.fireworks.ai${p}`;
          } else if (baseOverride) {
            // Handle baseOverride like {nativeBaseURL} or literal URL
            let b = baseOverride;
            if (b.startsWith("{") && b.endsWith("}")) {
              const baseName = b.slice(1, -1);
              const mappedBase = baseURLMap.get(baseName);
              if (mappedBase) {
                b = mappedBase;
              } else if (baseName === "nativeBaseURL" && baseURL) {
                const u = new URL(baseURL);
                b = `${u.origin}/api/v1`;
              } else {
                b = baseURL || "";
              }
            }
            b = b.replace(/\/$/, "");
            const p = pth.startsWith("/") ? pth : "/" + pth;
            fullUrl = b + p;
          } else if (baseURL) {
            const b = baseURL.replace(/\/$/, "");
            const p = pth.startsWith("/") ? pth : "/" + pth;
            fullUrl = b + p;
          } else {
            fullUrl = pth;
          }
          const commentNode = findCommentAnchor(leafNode);
          yield {
            provider: provider.name,
            file: path.relative(REPO_ROOT, sf.getFilePath()),
            factory: name,
            dotPath: logical,
            fullDotPath: full,
            method: method || null,
            bodyMethod: methodFromBody || null,
            path: pth || null,
            fullUrl,
            stringOverload: stringOverload ?? null,
            propNode: dotPath[dotPath.length - 1]?.propNode ?? null,
            commentNode,
            leafNode,
          };
        }
      }
    }
  }
}

export { loadProject, PROVIDERS, TSV_ONLY_PROVIDERS };
