import { createHash } from "node:crypto";
import {
  chmodSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  truncateSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { canonicalHash } from "@apicity/cost";
import { createAnthropic } from "../../packages/provider/anthropic/src/index";
import { createXai } from "../../packages/provider/xai/src/index";
import { runEndpoint } from "../../packages/cli/src/main";
import type { InstantiatedProvider } from "../../packages/cli/src/providers";
import { runDescribe } from "../../packages/cli/src/discovery";

let home: string;
const bytes = "only the upload should see these bytes";
const sha256 = createHash("sha256").update(bytes).digest("hex");
const file = { $file: "local/report.txt" };
const xaiFile = { file, filename: "remote.txt", purpose: "assistants" };
const descriptor = {
  $file: {
    sha256,
    bytes: Buffer.byteLength(bytes),
    name: "report.txt",
    type: "text/plain",
  },
};
const files = [
  { path: "reports/SKILL.md", data: file },
  { path: "reports/notes.txt", data: { $file: "local/notes.txt" } },
];

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "apicity-input-"));
  mkdirSync(join(home, "local"));
  writeFileSync(join(home, file.$file), bytes);
  writeFileSync(join(home, "local/notes.txt"), "second");
});
afterEach(() => {
  vi.unstubAllGlobals();
  rmSync(home, { recursive: true, force: true });
});

async function call(
  provider: string,
  path: string,
  data: unknown,
  flags: string[] = [],
  extra: NodeJS.ProcessEnv = {}
) {
  const err: string[] = [];
  const out: string[] = [];
  const sent: { url: string; form: FormData }[] = [];
  const env = {
    HOME: home,
    ANTHROPIC_API_KEY: "fake",
    XAI_API_KEY: "fake",
    ...extra,
  };
  const fetcher: typeof fetch = async (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    const form =
      init?.body instanceof FormData
        ? init.body
        : await new Request(input, init).formData();
    sent.push({ url, form });
    return Response.json({ id: "uploaded" });
  };
  vi.stubGlobal("fetch", fetcher);
  const instantiate = vi.fn(
    (
      _name: string,
      _spec: unknown,
      _secret: unknown,
      options: { fetch?: typeof fetch }
    ) => {
      const opts = { apiKey: "fake", fetch: options.fetch ?? globalThis.fetch };
      const sdk =
        provider === "anthropic" ? createAnthropic(opts) : createXai(opts);
      return Promise.resolve(sdk as unknown as InstantiatedProvider);
    }
  );
  const injectSecrets = vi.fn(async () => {
    throw new Error("unexpected credential resolution");
  });
  const code = await runEndpoint(
    provider,
    [
      path,
      "--method",
      "POST",
      "--data",
      JSON.stringify(data),
      "--json",
      ...flags,
    ],
    { out: (line) => out.push(line), err: (line) => err.push(line) },
    { env, cwd: home, instantiate, injectSecrets, stdoutIsTTY: false }
  );
  const envelope = JSON.parse(
    (code === 0 ? out : err.filter((line) => line.startsWith("{"))).join("")
  );
  return { code, err, out, envelope, sent, instantiate, injectSecrets };
}

async function part(
  value: FormDataEntryValue | null,
  name: string,
  expected: string,
  type = "text/plain"
) {
  expect(value).toBeInstanceOf(File);
  const item = value as File;
  expect(item.name).toBe(name);
  expect(item.type).toBe(type);
  expect(await item.text()).toBe(expected);
}

describe("CLI file arguments", () => {
  it("uses the basename and extension, or a supplied name and media type", async () => {
    const result = await call("anthropic", "v1.files", { file });
    expect(result.code).toBe(0);
    expect(result.sent).toHaveLength(1);
    expect(result.sent[0].url).toBe("https://api.anthropic.com/v1/files");
    await part(result.sent[0].form.get("file"), "report.txt", bytes);
    const other = await call("anthropic", "v1.files", {
      file: { ...file, name: "other.md", type: "text/markdown" },
    });
    await part(
      other.sent[0].form.get("file"),
      "other.md",
      bytes,
      "text/markdown"
    );
  });

  it("reads a binary file through a symlink without guessing an unknown type", async () => {
    const binary = new Uint8Array([0, 0xff, 0x80, 10, 0]);
    writeFileSync(join(home, "binary"), binary);
    symlinkSync(join(home, "binary"), join(home, "local/upload.raw"));
    const result = await call("anthropic", "v1.files", {
      file: { $file: "local/upload.raw" },
    });
    expect(result.code).toBe(0);
    const sent = result.sent[0].form.get("file") as File;
    expect(new Uint8Array(await sent.arrayBuffer())).toEqual(binary);
    expect(result.envelope.meta.request.file.$file).toEqual({
      name: "upload.raw",
      bytes: binary.length,
      type: "",
      sha256: createHash("sha256").update(binary).digest("hex"),
    });
  });

  it.each(["displayTitle", "display_title"])(
    "binds %s and two named skill files",
    async (key) => {
      const result = await call("anthropic", "v1.skills.create", {
        [key]: "Reports",
        files,
      });
      expect(result.code).toBe(0);
      const [{ url, form }] = result.sent;
      expect(url).toBe("https://api.anthropic.com/v1/skills");
      expect(form.get("display_title")).toBe("Reports");
      const parts = form.getAll("files[]");
      expect(parts).toHaveLength(2);
      await part(parts[0], files[0].path, bytes);
      await part(parts[1], files[1].path, "second");
    }
  );

  it("keeps the positional skill ID before the version files", async () => {
    const result = await call(
      "anthropic",
      "v1.skills.versions.create",
      { files },
      ["--skillId", "skill_1"]
    );
    expect(result.code).toBe(0);
    const [{ url, form }] = result.sent;
    expect(url).toBe("https://api.anthropic.com/v1/skills/skill_1/versions");
    await part(form.get("files[]"), files[0].path, bytes);
  });

  it("honours xAI's separate filename and purpose arguments", async () => {
    const result = await call("xai", "v1.files", xaiFile);
    expect(result.code).toBe(0);
    const [{ url, form }] = result.sent;
    expect(url).toBe("https://api.x.ai/v1/files");
    await part(form.get("file"), xaiFile.filename, bytes);
    expect(form.get("purpose")).toBe("assistants");
  });

  it.each([
    [{ file: { ...file, name: "a" } }, []],
    [{ file, filename: "" }, []],
    [{ file, filename: "folder/" }, []],
    [{ file, filename: file }, ["--filename", "ok.txt"]],
  ] as const)(
    "requires a separate xAI filename and checks markers before flag overrides (%j)",
    async (data, flags) => {
      const result = await call("xai", "v1.files", data, [...flags]);
      expect(result.code).toBe(1);
      expect(result.instantiate).not.toHaveBeenCalled();
      expect(result.sent).toEqual([]);
    }
  );

  it.each([
    ["v1.files", { file: "@local/report.txt" }],
    ["v1.files", { file: { ...file, another: true } }],
    ["v1.files", { file: { ...file, name: "" } }],
    ["v1.files", { file: { ...file, name: "local/note.txt" } }],
    ["v1.files", { file: { ...file, type: "text/plain\r\n" } }],
    ["v1.files", { file: { ...file, type: 3 } }],
    ["v1.files", { file: { $file: 42 } }],
    ["v1.skills.create", { display_title: "T", files: "path" }],
    [
      "v1.skills.create",
      { display_title: "T", files: [{ path: "", data: file }] },
    ],
    [
      "v1.skills.create",
      { display_title: "T", files: [{ path: 3, data: file }] },
    ],
    [
      "v1.skills.create",
      {
        display_title: "T",
        files: [{ path: "file", extra: file, data: file }],
      },
    ],
    ["v1.messages", { messages: [{ content: [file] }] }],
  ] as const)(
    "rejects an invalid or misplaced marker on %s (%j)",
    async (path, data) => {
      const result = await call("anthropic", path, data);
      expect(result.code).toBe(1);
      expect(result.envelope.code).toBe("usage");
      expect(result.instantiate).not.toHaveBeenCalled();
      expect(result.sent).toHaveLength(0);
    }
  );

  it("blocks directory, missing, oversized and protected inputs before credentials", async () => {
    const secret = join(home, "secret");
    const envFile = join(home, "settings");
    const config = join(home, ".config", "apicity");
    mkdirSync(config, { recursive: true });
    const privateFile = join(config, "private");
    const oversized = join(home, "large");
    for (const name of [secret, envFile, privateFile, oversized])
      writeFileSync(name, "private-test-value");
    truncateSync(oversized, 512 * 1024 * 1024 + 1);
    const alias = join(home, "alias");
    symlinkSync(privateFile, alias);
    const hardlink = join(home, "hardlink");
    linkSync(secret, hardlink);
    const unreadable = join(home, "unreadable");
    writeFileSync(unreadable, "private-test-value");
    chmodSync(unreadable, 0);
    const settings = {
      ANTHROPIC_API_KEY: "op://test/no-read/value",
      APICITY_ENV_FILE: envFile,
      APICITY_PAYGATE_SECRET_FILE: secret,
    };
    for (const path of [
      "missing",
      "local",
      unreadable,
      hardlink,
      ...(process.platform === "win32" ? [] : ["/dev/null"]),
      oversized,
      envFile,
      secret,
      privateFile,
      alias,
    ]) {
      const result = await call(
        "anthropic",
        "v1.files",
        { file: { $file: path } },
        [],
        settings
      );
      expect(result.code, path).toBe(1);
      expect(result.envelope.error).toContain(path);
      expect(result.err.join("")).not.toContain("private-test-value");
      expect(result.injectSecrets).not.toHaveBeenCalled();
      expect(result.instantiate).not.toHaveBeenCalled();
      expect(result.sent).toEqual([]);
    }
  });

  it("protects the capture directory set in the selected env file", async () => {
    const settings = join(home, "settings");
    writeFileSync(settings, "APICITY_HAR_DIR=" + join(home, "local"));
    const result = await call("anthropic", "v1.files", { file }, [
      "--env-file",
      settings,
    ]);
    expect(result.code).toBe(1);
    expect(result.envelope.error).toContain("protected");
    expect(result.instantiate).not.toHaveBeenCalled();
  });

  it.each(["--env-file", "--paygate-secret-file"])(
    "protects the file selected by %s via a symlink",
    async (flag) => {
      const alias = join(home, "alias");
      symlinkSync(join(home, file.$file), alias);
      const result = await call("anthropic", "v1.files", { file }, [
        flag,
        alias,
      ]);
      expect(result.code).toBe(1);
      expect(result.instantiate).not.toHaveBeenCalled();
    }
  );

  it.each([
    "APICITY_PAYGATE_GRANT_DIR",
    "APICITY_PAYGATE_LEDGER_DIR",
    "APICITY_HAR_DIR",
  ])("resolves %s through symlinks", async (key) => {
    const alias = join(home, "alias");
    symlinkSync(join(home, "local"), alias, "dir");
    const result = await call("anthropic", "v1.files", { file }, [], {
      [key]: alias,
    });
    expect(result.code).toBe(1);
    expect(result.instantiate).not.toHaveBeenCalled();
  });

  it("hashes the bytes and metadata, independently of local directory", async () => {
    const secret = join(home, "test.secret");
    writeFileSync(secret, "fake-paygate-test-key");
    const flags = [
      "--paygate-secret-file",
      secret,
      "--verbose",
      "--capture-har=all",
    ];
    const safe = { ...xaiFile, file: descriptor };
    async function refusal(path: string) {
      const result = await call(
        "xai",
        "v1.files",
        { ...xaiFile, file: { $file: path } },
        flags
      );
      expect(result.code).toBe(4);
      expect(result.sent).toEqual([]);
      const { meta } = result.envelope;
      const capture = readFileSync(meta.har, "utf8");
      expect(JSON.parse(capture).log._apicity.input).toEqual(meta.request);
      const output = [...result.out, ...result.err, capture].join("");
      expect(output).not.toContain(path);
      expect(output).not.toContain(bytes);
      expect(output).not.toContain(Buffer.from(bytes).toString("base64"));
      return meta;
    }
    const original = await refusal(file.$file);
    expect(original.request).toEqual(safe);
    expect(original.requestHash).toBe(canonicalHash(safe));
    const copy = join(home, "report.txt");
    writeFileSync(copy, bytes);
    expect((await refusal(copy)).requestHash).toBe(original.requestHash);
    writeFileSync(copy, bytes.slice(0, -1) + "!");
    expect((await refusal(copy)).requestHash).not.toBe(original.requestHash);
  });

  it("captures a multipart request without persisting its bytes or local path", async () => {
    const result = await call("xai", "v1.files", xaiFile, [
      "--capture-har=all",
      "--verbose",
    ]);
    expect(result.code).toBe(0);
    await part(result.sent[0].form.get("file"), "remote.txt", bytes);
    const { meta } = result.envelope;
    const capture = readFileSync(meta.har, "utf8");
    const { log } = JSON.parse(capture);
    expect(log._apicity.input.file).toEqual(descriptor);
    expect(meta.request.file).toEqual(descriptor);
    expect(result.err.join("")).toContain(sha256);
    expect(JSON.parse(log.entries[0].request.postData.text).file).toMatchObject(
      { _file: true, filename: "remote.txt", size: bytes.length }
    );
    const output = [...result.out, ...result.err, capture].join("");
    expect(output).not.toContain(file.$file);
    expect(output).not.toContain(bytes);
    expect(output).not.toContain(Buffer.from(bytes).toString("base64"));
  });

  it("keeps skill paths and normalized titles but omits both local files from capture", async () => {
    const result = await call(
      "anthropic",
      "v1.skills.create",
      { display_title: "Reports", files },
      ["--capture-har=all", "--verbose"]
    );
    expect(result.code).toBe(0);
    const { meta } = result.envelope;
    const capture = readFileSync(meta.har, "utf8");
    const { log } = JSON.parse(capture);
    expect(log._apicity.input).toEqual(meta.request);
    expect(meta.request.displayTitle).toBe("Reports");
    expect(result.err.join("")).not.toContain("Reports");
    expect(meta.request.files[0]).toEqual({
      path: files[0].path,
      data: descriptor,
    });
    expect(meta.request.files[1].data.$file.bytes).toBe(6);
    const output = [...result.out, ...result.err, capture].join("");
    for (const part of files) expect(output).not.toContain(part.data.$file);
    expect(output).not.toContain(bytes);
    expect(output).not.toContain('"second"');
  });

  it.each([
    ["v1.files", "file"],
    ["v1.skills.create", "files[].data"],
  ])("shows the marker for %s", async (path, slot) => {
    const lines: string[] = [];
    await runDescribe(
      { out: (line) => lines.push(line), err: (line) => lines.push(line) },
      "anthropic",
      path,
      { method: "POST", env: { HOME: home }, stdoutIsTTY: true }
    );
    expect(lines.join("\n")).toContain(slot + ' = {"$file":"<path>"}');
  });
});
