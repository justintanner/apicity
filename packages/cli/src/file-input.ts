import { createHash } from "node:crypto";
import {
  closeSync,
  constants,
  fstatSync,
  openSync,
  readSync,
  realpathSync,
  statSync,
} from "node:fs";
import {
  basename,
  dirname,
  extname,
  isAbsolute,
  join,
  relative,
  resolve,
  sep,
} from "node:path";
import type { CallShape } from "./call-shapes.js";
import { defaultEnvFilePath, type CredentialSources } from "./credentials.js";
import { CliError } from "./errors.js";
import { isRecord } from "./internal.js";

const MAX_BYTES = 512 * 1024 * 1024;
const TYPES: Record<string, string> = {
  ".txt": "text/plain",
  ".md": "text/markdown",
  ".csv": "text/csv",
  ".json": "application/json",
  ".jsonl": "application/jsonl",
  ".pdf": "application/pdf",
  ".zip": "application/zip",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
};

interface FileReference {
  $file: string;
  name?: string;
  type?: string;
}

interface FileOptions {
  cwd: string;
  sources: CredentialSources;
  paygateSecretFile?: string;
}

interface Upload {
  file: File;
  description: {
    $file: { sha256: string; bytes: number; name: string; type: string };
  };
}

// An empty multipart filename can turn a file part into a text field in a
// capture. A skill path may include subdirectories but must name a file.
function validPartName(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    !/[\p{Cc}]|[\\/]$/u.test(value)
  );
}

function reference(value: unknown, slot: string): FileReference {
  if (
    !isRecord(value) ||
    typeof value.$file !== "string" ||
    !value.$file ||
    Object.keys(value).some(
      (key) => !["$file", "name", "type"].includes(key)
    ) ||
    (value.name !== undefined &&
      (!validPartName(value.name) || /[\\/]/.test(value.name))) ||
    (value.type !== undefined &&
      (typeof value.type !== "string" || /[^\x20-\x7e]/.test(value.type)))
  ) {
    throw new CliError("usage", `${slot} needs a local file`, {
      hint: 'pass {"$file":"<path>"} with optional string fields "name" and "type"',
    });
  }
  return { $file: value.$file, name: value.name, type: value.type };
}

// Check the original JSON as well as the normalized fields. An overriding
// flag should never turn a misplaced $file into a silently ignored value.
function rejectOtherReferences(body: unknown, declared: Set<unknown>): void {
  const todo = [body];
  while (todo.length) {
    const value = todo.pop();
    if (value === null || typeof value !== "object" || declared.has(value))
      continue;
    if (Object.hasOwn(value, "$file")) {
      throw new CliError(
        "usage",
        "$file is allowed only at a declared file argument",
        {
          hint: "check callShape.arguments in apicity describe --json",
        }
      );
    }
    for (const child of Object.values(value)) todo.push(child);
  }
}

function inside(path: string, dir: string): boolean {
  const rel = relative(dir, path);
  return rel !== ".." && !rel.startsWith(".." + sep) && !isAbsolute(rel);
}

function protectedLocations(options: FileOptions) {
  const {
    sources: { env, envFile },
    cwd,
  } = options;
  const config = dirname(defaultEnvFilePath(env));
  const directories = [
    config,
    env.APICITY_PAYGATE_GRANT_DIR || join(config, "paygate-grants"),
    env.APICITY_PAYGATE_LEDGER_DIR || join(config, "paygate-consumed"),
    env.APICITY_HAR_DIR || join(config, "har"),
  ];
  const files = [
    envFile.path,
    options.paygateSecretFile ?? env.APICITY_PAYGATE_SECRET_FILE,
  ];
  function existing(paths: (string | undefined)[]): string[] {
    const result = new Set<string>();
    for (const path of paths) {
      if (!path) continue;
      for (const absolute of new Set([resolve(cwd, path), resolve(path)])) {
        try {
          result.add(realpathSync.native(absolute));
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
            throw new CliError(
              "usage",
              `cannot verify protected location ${path}`
            );
          }
        }
      }
    }
    return [...result];
  }
  const roots = existing(directories);
  const credentials = existing(files).map((path) =>
    statSync(path, { bigint: true })
  );
  return (path: string, dev: bigint, ino: bigint) =>
    roots.some((root) => inside(path, root)) ||
    credentials.some((file) => file.dev === dev && file.ino === ino);
}

function readUpload(
  ref: FileReference,
  cwd: string,
  isProtected: ReturnType<typeof protectedLocations>
): Upload {
  const fail = (reason: string) =>
    new CliError("usage", `cannot upload ${ref.$file}. ${reason}`);
  let fd: number | undefined;
  try {
    const path = realpathSync.native(resolve(cwd, ref.$file));
    const stat = statSync(path, { bigint: true });
    if (isProtected(path, stat.dev, stat.ino))
      throw fail("This is a protected Apicity file or directory");
    if (!stat.isFile()) throw fail("A regular file is required");
    if ((stat.mode & 0o444n) === 0n) throw fail("The file is unreadable");
    if (stat.size > MAX_BYTES) throw fail("The file exceeds the 512 MiB limit");
    const name = ref.name ?? basename(ref.$file);
    if (!validPartName(name)) throw fail("A valid filename is required");

    // Check before opening a possible FIFO or device, then verify the open
    // descriptor still names the checked regular file. Bound the read even
    // if a writer appends data while it is in progress.
    fd = openSync(
      path,
      constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK
    );
    const opened = fstatSync(fd, { bigint: true });
    if (
      !opened.isFile() ||
      opened.dev !== stat.dev ||
      opened.ino !== stat.ino ||
      opened.size !== stat.size
    ) {
      throw fail("The file changed while opening it");
    }
    const bytes = new Uint8Array(Number(opened.size));
    let offset = 0;
    while (offset < bytes.length) {
      const n = readSync(fd, bytes, offset, bytes.length - offset, null);
      if (!n) throw fail("The file changed while reading it");
      offset += n;
    }
    if (fstatSync(fd).size !== bytes.length)
      throw fail("The file changed while reading it");
    const type = ref.type ?? TYPES[extname(ref.$file).toLowerCase()] ?? "";
    const file = new File([bytes], name, { type });
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    return {
      file,
      description: {
        $file: { sha256, bytes: file.size, name: file.name, type: file.type },
      },
    };
  } catch (error) {
    if (error instanceof CliError) throw error;
    throw fail("The path is missing or unreadable");
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}

export interface FileInputs {
  /** The only value that goes to the SDK. */
  body: unknown;
  /** A path-free request for approval, capture and output. */
  request?: Record<string, unknown>;
  /** Verbose logs show file metadata without logging the rest of the body. */
  descriptors?: Upload["description"][];
}

/** Resolve only the declared file slots. All shape checks precede file I/O. */
export function resolveFileInputs(
  shape: CallShape | undefined,
  raw: unknown,
  normalized: unknown,
  options: FileOptions
): FileInputs {
  const declared = new Set<unknown>();
  const pending: { ref: FileReference; apply: (upload: Upload) => void }[] = [];
  if (!isRecord(normalized) || !shape?.arguments) {
    rejectOtherReferences(raw, declared);
    return { body: normalized };
  }
  const body = { ...normalized };
  const request = { ...normalized };

  function add(value: unknown, slot: string, apply: (upload: Upload) => void) {
    const ref = reference(value, slot);
    declared.add(value);
    pending.push({ ref, apply });
  }
  for (const arg of shape.arguments) {
    const value = normalized[arg.param];
    if (value === undefined && arg.optional) continue;
    if (arg.type === "file") {
      add(value, arg.param, ({ file, description }) => {
        body[arg.param] = file;
        request[arg.param] = description;
      });
    }
    if (arg.files?.includes("[].data")) {
      if (!Array.isArray(value) || !value.length) {
        throw new CliError(
          "usage",
          `${arg.param} must be a non-empty array of files`
        );
      }
      const parts: unknown[] = [];
      const summaries: unknown[] = [];
      value.forEach((item, i) => {
        const slot = `${arg.param}[${i}]`;
        if (!isRecord(item) || !validPartName(item.path)) {
          throw new CliError("usage", `${slot}.path must name a file`);
        }
        add(item.data, slot + ".data", ({ file, description }) => {
          parts.push({ ...item, data: file });
          summaries.push({ ...item, data: description });
        });
      });
      body[arg.param] = parts;
      request[arg.param] = summaries;
    }
  }
  rejectOtherReferences(raw, declared);
  if (!pending.length) return { body: normalized };
  if ("filename" in normalized && !validPartName(normalized.filename))
    throw new CliError("usage", "filename must name a file");
  const isProtected = protectedLocations(options);
  const descriptors = pending.map(({ ref, apply }) => {
    const upload = readUpload(ref, options.cwd, isProtected);
    apply(upload);
    return upload.description;
  });
  return { body, request, descriptors };
}
