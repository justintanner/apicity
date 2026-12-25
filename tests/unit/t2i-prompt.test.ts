import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { REPO_ROOT } from "../../scripts/lib/provider-inventory.mjs";
import {
  BRAND,
  DEFAULT_LLM_MODELS,
  DEFAULT_MAX_CHARS,
  DEFAULT_T2I_FORMAT,
  LEGACY_BOILERPLATE_PROMPTS,
  LLM_PROVIDER_ORDER,
  MAX_COPY_PIECES,
  T2I_FORMATS,
  buildApicityLlmRequest,
  buildStep1Messages,
  buildStep2Messages,
  collectCodebaseContext,
  collectExistingT2iPrompts,
  enforcePromptBudget,
  extractJsonObject,
  extractLlmResponseText,
  formatDossierMarkdown,
  parseTsv,
  quotedCopy,
  resolveT2iFormat,
  runTwoStepT2iPrompt,
} from "../../scripts/lib/t2i-prompt.mjs";

describe("t2i HAR prompt 2-step generator library", () => {
  it("parses TSV rows cleanly", () => {
    const rows = parseTsv(
      "provider\tdotPath\tmethod\nfal\tnanoBanana3.textToImage\tPOST\n\nopenai\tv1.images.generations\tPOST\n"
    );
    expect(rows).toEqual([
      {
        provider: "fal",
        dotPath: "nanoBanana3.textToImage",
        method: "POST",
      },
      {
        provider: "openai",
        dotPath: "v1.images.generations",
        method: "POST",
      },
    ]);
  });

  it("collects verified real metrics for the entire codebase", () => {
    const ctx = collectCodebaseContext(REPO_ROOT, { scope: "codebase" });
    expect(ctx.resolvedScope).toBe("codebase");
    expect(ctx.provider).toBeNull();
    expect(ctx.codebase.apiProviderCount).toBeGreaterThanOrEqual(30);
    expect(ctx.codebase.totalEndpoints).toBeGreaterThan(1500);
    expect(ctx.codebase.totalHarRecordings).toBeGreaterThan(500);
    expect(ctx.codebase.frontier.boardCount).toBeGreaterThanOrEqual(10);
    expect(ctx.codebase.frontier.totalBridges).toBeGreaterThan(100);
    expect(ctx.codebase.sharedHelpers).toContain("transport.ts");
  });

  it("collects detailed module, namespace, billing, and HAR metrics for a provider", () => {
    const ctx = collectCodebaseContext(REPO_ROOT, {
      provider: "fal",
      model: "nano-banana-3",
      endpoint: "nanoBanana3.textToImage",
    });
    expect(ctx.resolvedScope).toBe("provider-in-codebase");
    expect(ctx.provider).not.toBeNull();
    expect(ctx.provider?.name).toBe("fal");
    expect(ctx.provider?.endpointCount).toBeGreaterThan(200);
    expect(ctx.provider?.harRecordings).toBeGreaterThan(50);
    expect(ctx.provider?.topNamespaces.length).toBeGreaterThan(0);
    expect(ctx.provider?.source?.packageName).toBe("@apicity/fal");
    expect(ctx.codebase.frontier.providerBoards.length).toBeGreaterThan(0);

    const dossier = formatDossierMarkdown(ctx);
    expect(dossier).toContain("# Apicity Codebase Dossier");
    expect(dossier).toContain("## Target Provider: `fal`");
    expect(dossier).toContain("nano-banana-3");
    expect(dossier).toContain(LEGACY_BOILERPLATE_PROMPTS[0]);
  });

  it("gives the copy product facts that the repository backs", () => {
    const ctx = collectCodebaseContext(REPO_ROOT, { scope: "codebase" });
    const cli = JSON.parse(
      fs.readFileSync(
        path.join(REPO_ROOT, "packages", "cli", "package.json"),
        "utf8"
      )
    ) as { name: string; version: string };
    expect(ctx.product.cli).toMatchObject({
      name: cli.name,
      version: cli.version,
      command: "apicity",
    });

    const readme = fs.readFileSync(path.join(REPO_ROOT, "README.md"), "utf8");
    expect(ctx.product.install).toBe("npm install -g @apicity/cli");
    expect(readme).toContain(ctx.product.install);
    // Each command the copy may show, and the README text that backs it.
    const backedBy: Record<string, string> = {
      "apicity providers": "apicity providers",
      "apicity commands --provider <provider>": "apicity commands --provider ",
      "apicity describe <provider> <dotPath>": "apicity describe xai v1.",
      "apicity <provider> <dotPath> --data '{...}'":
        "apicity xai v1.tokenizeText --data '{",
      "apicity frontier <type>": "apicity frontier i2v",
    };
    expect(ctx.product.commands).toEqual(Object.keys(backedBy));
    for (const readmeText of Object.values(backedBy)) {
      expect(readme).toContain(readmeText);
    }

    const dossier = formatDossierMarkdown(ctx);
    expect(dossier).toContain(
      "## Product and Brand Facts (for the sales copy)"
    );
    expect(dossier).toContain(`\`${cli.name}\` v${cli.version}`);
    expect(dossier).toContain("npm install -g @apicity/cli");
    expect(dossier).toContain(BRAND.tagline);
  });

  it("tells a creative the brand the README banner shows", () => {
    const banner = fs.readFileSync(
      path.join(REPO_ROOT, "docs", "images", "readme", "banner.svg"),
      "utf8"
    );
    expect(banner).toContain(`>${BRAND.wordmark}</text>`);
    expect(banner).toContain(`>${BRAND.tagline}</text>`);
    expect(banner).toContain(BRAND.typeface);
    for (const colour of [
      BRAND.background,
      BRAND.accent,
      BRAND.secondary,
      BRAND.text,
    ]) {
      expect(banner).toContain(colour);
    }
  });

  it("offers a vertical and a square frame and refuses any other", () => {
    expect(Object.keys(T2I_FORMATS)).toEqual(["9:16", "1:1"]);
    expect(DEFAULT_T2I_FORMAT).toBe("9:16");
    expect(resolveT2iFormat()).toMatchObject({
      id: "9:16",
      shape: "vertical 9:16",
    });
    expect(resolveT2iFormat("1:1")).toMatchObject({
      id: "1:1",
      shape: "square 1:1",
    });
    expect(() => resolveT2iFormat("16:9")).toThrow(/Invalid --format "16:9"/);
  });

  it("rejects unknown providers and invalid scope combinations", () => {
    expect(() =>
      collectCodebaseContext(REPO_ROOT, {
        provider: "nonexistent-provider-xyz",
      })
    ).toThrow(/Unknown provider/);
    expect(() =>
      collectCodebaseContext(REPO_ROOT, {
        scope: "invalid" as unknown as "auto",
      })
    ).toThrow(/Invalid --scope/);
    expect(() =>
      collectCodebaseContext(REPO_ROOT, { scope: "provider" })
    ).toThrow(/requires --provider/);
  });

  it("scans existing T2I integration prompts and counts legacy boilerplate", () => {
    const found = collectExistingT2iPrompts(REPO_ROOT, { provider: "fal" });
    expect(found.boilerplateCount).toBeGreaterThan(0);
    for (const item of [...found.providerPrompts, ...found.codebasePrompts]) {
      expect(
        LEGACY_BOILERPLATE_PROMPTS.map((p) => p.toLowerCase())
      ).not.toContain(item.prompt.toLowerCase());
    }
  });

  it("parses JSON objects from raw, fenced, and prose-wrapped LLM outputs", () => {
    expect(extractJsonObject('{"a":1,"b":"ok"}')).toEqual({ a: 1, b: "ok" });
    expect(
      extractJsonObject('Here is the JSON:\n```json\n{"title":"Atlas"}\n```')
    ).toEqual({ title: "Atlas" });
    expect(
      extractJsonObject('Sure! {"prompt":"A square card"} Thanks.')
    ).toEqual({ prompt: "A square card" });
    expect(() => extractJsonObject("")).toThrow(/empty response/);
    expect(() => extractJsonObject("no json here")).toThrow(
      /Could not parse a JSON object/
    );
  });

  it("builds apicity CLI requests and extracts responses for every supported LLM provider", () => {
    for (const llmProvider of LLM_PROVIDER_ORDER) {
      const req = buildApicityLlmRequest({
        llmProvider,
        system: "sys",
        user: "usr",
        timeoutMs: 60000,
      });
      expect(req.args[0]).toBe(llmProvider);
      expect(req.args).toContain("--json");
      expect(req.args).toContain("60000");
      expect(
        DEFAULT_LLM_MODELS[llmProvider as keyof typeof DEFAULT_LLM_MODELS]
      ).toBeTruthy();
    }

    expect(() =>
      buildApicityLlmRequest({
        llmProvider: "unsupported",
        system: "sys",
        user: "usr",
      })
    ).toThrow(/Unsupported --llm/);

    expect(
      extractLlmResponseText("anthropic", {
        content: [{ type: "text", text: '{"ok":true}' }],
      })
    ).toBe('{"ok":true}');
    expect(
      extractLlmResponseText("openai", {
        choices: [{ message: { content: '{"ok":true}' } }],
      })
    ).toBe('{"ok":true}');
    expect(
      extractLlmResponseText("xai", {
        choices: [{ message: { content: '{"ok":true}' } }],
      })
    ).toBe('{"ok":true}');
    expect(
      extractLlmResponseText("google", {
        candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }],
      })
    ).toBe('{"ok":true}');

    expect(() =>
      extractLlmResponseText("anthropic", {
        stop_reason: "max_tokens",
        content: [{ type: "text", text: '{"partial":' }],
      })
    ).toThrow(/truncated/);
  });

  it("enforces prompt character budgets on clean boundaries", () => {
    const short = enforcePromptBudget("  A crisp   square card.  ", 100);
    expect(short).toEqual({
      prompt: "A crisp square card.",
      truncated: false,
    });

    const longPrompt =
      "A square 1:1 poster for the fal provider on a near-black green ground. " +
      "Mint monospace type sets the headline over three short proof lines. " +
      "Extra trailing words that push past the hard character budget.";
    const clamped = enforcePromptBudget(longPrompt, 160);
    expect(clamped.truncated).toBe(true);
    expect(clamped.prompt.length).toBeLessThanOrEqual(160);
    expect(clamped.prompt.endsWith(".")).toBe(true);
  });

  it("executes the full 2-step LLM workflow deterministically", async () => {
    const ctx = collectCodebaseContext(REPO_ROOT, {
      provider: "wavespeed",
      model: "nano-banana-3",
    });
    const calls: Array<{ step: 1 | 2; system: string; user: string }> = [];

    const result = await runTwoStepT2iPrompt({
      context: ctx,
      maxChars: 500,
      direction: "an itemised receipt",
      format: "1:1",
      callLlm: async (req) => {
        calls.push(req);
        if (req.step === 1) {
          return JSON.stringify({
            candidates: [
              {
                title: "WAVESPEED RECEIPT",
                buyerProblem: "No idea what a call costs before it runs",
                proof: "158 metered endpoints",
                visualTreatment: "A till receipt on a near-black green ground",
              },
            ],
            selectedIndex: 0,
            selected: {
              title: "WAVESPEED RECEIPT",
              buyerProblem: "No idea what a call costs before it runs",
              headline: "Know the bill before the call",
              proofLines: ["159 endpoints", "158 metered"],
              callToAction: "npm install -g @apicity/cli",
              visualTreatment: "A paper till receipt lit from the left",
              layout: "Headline on top, receipt in the middle, command below",
              paletteAndType: "Mint monospace on near-black green",
              usefulness: "Shows that every call has a priced estimate",
              verifiedMetrics: ["159 endpoints"],
            },
          });
        }
        return JSON.stringify({
          title: "WAVESPEED RECEIPT",
          conceptSummary:
            "A square receipt that sells cost estimates to engineers.",
          prompt:
            "A square 1:1 advertisement for @apicity/wavespeed: a paper till receipt on a near-black green ground, mint monospace headline 'Know the bill before the call', the lines '159 endpoints' and '158 metered', and the command 'npm install -g @apicity/cli' below.",
        });
      },
    });

    expect(calls).toHaveLength(2);
    expect(calls[0].step).toBe(1);
    expect(calls[0].system).toContain("square 1:1");
    expect(calls[0].user).toContain("## Target Provider: `wavespeed`");
    expect(calls[0].user).toContain("an itemised receipt");
    expect(calls[1].step).toBe(2);
    expect(calls[1].system).toContain("square 1:1");
    expect(calls[1].system).toContain("at most 500 characters");
    expect(calls[1].user).toContain("WAVESPEED RECEIPT");

    expect(result.format).toBe("1:1");
    expect(result.copy).toEqual([
      "Know the bill before the call",
      "159 endpoints",
      "158 metered",
      "npm install -g @apicity/cli",
    ]);
    expect(result.warnings).toEqual([]);
    expect(result.title).toBe("WAVESPEED RECEIPT");
    expect(result.charCount).toBeLessThanOrEqual(500);
    expect(result.truncated).toBe(false);
    expect(result.prompt).toContain("@apicity/wavespeed");
  });

  it("counts the text a prompt asks for and warns past the limit", async () => {
    expect(MAX_COPY_PIECES).toBe(6);
    expect(
      quotedCopy(
        "An engineer's card: headline 'Know the bill', then 'Know the bill' again and the command 'npm install -g @apicity/cli'."
      )
    ).toEqual(["Know the bill", "npm install -g @apicity/cli"]);

    const ctx = collectCodebaseContext(REPO_ROOT, { scope: "codebase" });
    const labels = ["t2i 9", "i2v 9", "t2v 11", "i2i 12", "r2v 14", "v2v 14"];
    const busy = await runTwoStepT2iPrompt({
      context: ctx,
      format: "1:1",
      callLlm: async ({ step }) =>
        step === 1
          ? JSON.stringify({ selected: { title: "GRID" } })
          : JSON.stringify({
              prompt: `A square 1:1 card with the headline 'Ten leaderboards' over a grid of pills reading ${labels
                .map((label) => `'${label}'`)
                .join(", ")}.`,
            }),
    });
    expect(busy.copy).toHaveLength(7);
    expect(busy.warnings).toEqual([
      "The prompt asks for 7 pieces of text; the limit is 6. Run the generator again.",
    ]);
  });

  it("refuses a frame it does not offer before any LLM call", async () => {
    const ctx = collectCodebaseContext(REPO_ROOT, { scope: "codebase" });
    let called = 0;
    await expect(
      runTwoStepT2iPrompt({
        context: ctx,
        format: "16:9",
        callLlm: async () => {
          called += 1;
          return "{}";
        },
      })
    ).rejects.toThrow(/Invalid --format/);
    expect(called).toBe(0);
  });

  it("builds Step 1 and Step 2 prompt payloads for the requested frame", () => {
    const ctx = collectCodebaseContext(REPO_ROOT, { scope: "codebase" });
    const step1 = buildStep1Messages(ctx);
    expect(step1.system).toContain("Step 1 of a 2-step workflow");
    expect(step1.system).toContain("technical sales creative for Apicity");
    expect(step1.system).toContain("vertical 9:16");
    expect(step1.system).toContain("no third-party logos, no people");
    expect(step1.user).toContain("entire Apicity monorepo");
    expect(step1.user).toContain(T2I_FORMATS["9:16"].layout);
    expect(step1.user).toContain(
      "## Product and Brand Facts (for the sales copy)"
    );

    const square = buildStep1Messages(ctx, { format: "1:1" });
    expect(square.system).toContain("square 1:1");
    expect(square.system).toContain(T2I_FORMATS["1:1"].placement);
    expect(square.user).toContain(T2I_FORMATS["1:1"].layout);

    const step2 = buildStep2Messages(
      ctx,
      { selected: { title: "TEST CARD" } },
      { maxChars: DEFAULT_MAX_CHARS, format: "1:1" }
    );
    expect(step2.system).toContain("Step 2 of a 2-step workflow");
    expect(step2.system).toContain(String(DEFAULT_MAX_CHARS));
    expect(step2.system).toContain('"A square 1:1 ..."');
    expect(step2.system).toContain(T2I_FORMATS["1:1"].layout);
    expect(step2.user).toContain("TEST CARD");

    for (const messages of [step1, square, step2]) {
      expect(`${messages.system}\n${messages.user}`).not.toMatch(
        /3D landscape/i
      );
    }
  });

  it("supports offline --context-only --json and --help in the CLI script", () => {
    const scriptPath = path.join(REPO_ROOT, "scripts", "gen-t2i-prompt.mjs");
    const help = spawnSync(process.execPath, [scriptPath, "--help"], {
      cwd: REPO_ROOT,
      encoding: "utf8",
    });
    expect(help.status).toBe(0);
    expect(help.stdout).toContain("gen:t2i-prompt");
    expect(help.stdout).toContain("--format <frame>");
    expect(help.stdout).toContain("9:16 | 1:1");

    const offline = spawnSync(
      process.execPath,
      [
        scriptPath,
        "--provider",
        "fal",
        "--model",
        "nano-banana-3",
        "--context-only",
        "--json",
      ],
      {
        cwd: REPO_ROOT,
        encoding: "utf8",
      }
    );
    expect(offline.status).toBe(0);
    const parsed = JSON.parse(offline.stdout);
    expect(parsed.mode).toBe("context-only");
    expect(parsed.context.provider.name).toBe("fal");
    expect(parsed.step1.system).toContain("Step 1");
    expect(parsed.step1.system).toContain("vertical 9:16");
  });

  it("asks for the frame before it spends an LLM call", () => {
    const scriptPath = path.join(REPO_ROOT, "scripts", "gen-t2i-prompt.mjs");
    const run = (args: string[]) =>
      spawnSync(process.execPath, [scriptPath, ...args], {
        cwd: REPO_ROOT,
        encoding: "utf8",
      });

    const missing = run(["--provider", "fal"]);
    expect(missing.status).toBe(1);
    expect(missing.stdout).toBe("");
    expect(missing.stderr).toContain("--format is required: 9:16 | 1:1");
    expect(missing.stderr).not.toContain("Running 2-step LLM");

    const unknown = run(["--provider", "fal", "--format", "4:5"]);
    expect(unknown.status).toBe(1);
    expect(unknown.stderr).toContain('Invalid --format "4:5"');
  });

  it("documents the 2-step T2I HAR prompt policy in CLAUDE.md and AGENTS.md", () => {
    const claude = fs.readFileSync(
      path.join(REPO_ROOT, ".claude", "CLAUDE.md"),
      "utf8"
    );
    const agents = fs.readFileSync(path.join(REPO_ROOT, "AGENTS.md"), "utf8");
    for (const doc of [claude, agents]) {
      expect(doc).toContain(
        "**Text-to-image (T2I) HAR prompts (operator, 2026-12-25).**"
      );
      expect(doc).toContain("**technical sales creative for Apicity**");
      expect(doc).toContain("**9:16**");
      expect(doc).toContain("**1:1**");
      expect(doc).toContain(
        "pnpm run gen:t2i-prompt -- --provider <provider> --format <9:16|1:1>"
      );
      expect(doc).toMatch(/2-step\s+LLM/i);
      expect(doc).toContain(
        "`tests/integration/wavespeed-google-nano-banana-3-text-to-image-sales.test.ts`"
      );
      // The rule this one replaced must not read as current anywhere.
      expect(doc).not.toContain("(operator, 2026-12-21)");
      expect(doc).not.toMatch(/3D codebase landscape/i);
    }
  });

  it("keeps the model test to the rule it is the example of", () => {
    const source = fs.readFileSync(
      path.join(
        REPO_ROOT,
        "tests",
        "integration",
        "wavespeed-google-nano-banana-3-text-to-image-sales.test.ts"
      ),
      "utf8"
    );
    const promptOf = (name: string): string => {
      const match = source.match(
        new RegExp(`const ${name} =\\s*"((?:[^"\\\\]|\\\\.)+)"`)
      );
      if (match === null) throw new Error(`${name} is not a string literal`);
      return match[1];
    };
    const frames = [
      { name: "VERTICAL_PROMPT", format: "9:16" },
      { name: "SQUARE_PROMPT", format: "1:1" },
    ] as const;
    for (const { name, format } of frames) {
      const prompt = promptOf(name);
      expect(prompt.startsWith(`A ${T2I_FORMATS[format].shape} `)).toBe(true);
      expect(prompt.length).toBeLessThanOrEqual(DEFAULT_MAX_CHARS);
      const copy = quotedCopy(prompt);
      expect(copy.length).toBeLessThanOrEqual(MAX_COPY_PIECES);
      expect(copy).toContain(BRAND.wordmark);
      expect(prompt).toContain(BRAND.background);
      expect(source).toContain(`aspect_ratio: "${format}"`);
      expect(source).toContain(`--format ${format}`);
    }
    expect(promptOf("VERTICAL_PROMPT")).not.toBe(promptOf("SQUARE_PROMPT"));
  });
});
