// Record what the functions do that the packages export beside their clients
// and that send requests: the upload helpers, and KIE's `submitMediaJob`. The
// bindings write them by hand (crates/apicity-codegen/templates/beside).
//
//   node rust/migrate/beside-vectors.mjs
//
// rust/spec/beside-vectors.jsonl, one line a call:
//
//   {provider, name, about, args, script: [answer…], requests, outcome}
//
// `args` come after the client. `script` has the answer to each request; the
// last one answers every request after it.
import {
  loadFactory,
  loadModule,
  probeOptions,
  PROVIDERS,
} from "./lib/providers.mjs";

import fs from "node:fs";
import path from "node:path";

import {
  answerAt,
  createCapture,
  describeError,
  describeValue,
  installDeterminism,
  makeResponse,
  outcomeOf,
  resetDeterminism,
} from "./lib/capture.mjs";
import { valueFrom } from "./lib/requests.mjs";

const REPO = path.resolve(import.meta.dirname, "../..");
const SPEC = process.env.APICITY_SPEC_OUT ?? path.join(REPO, "rust/spec");

const json = (body, status = 200) => ({
  status,
  headers: { "content-type": "application/json" },
  text: JSON.stringify(body),
});
const text = (body, status = 200, statusText = "") => ({
  status,
  statusText,
  headers: { "content-type": "text/plain" },
  text: body,
});

const BYTES = Buffer.from("zz bytes é").toString("base64");
const PICTURE = { $blob: { base64: BYTES, type: "image/png" } };
const NAMED = { $blob: { base64: BYTES, type: "", filename: "own.png" } };
const DATA = { $bytes: { base64: BYTES } };

const STORED = {
  file_url: "https://v3.example.com/files/a.png",
  upload_url: "https://upload.example.com/put?signature=zz",
};
const FAL_ASKED = {
  data: DATA,
  filename: "a b.png",
  contentType: "image/png",
};

const POLICY = {
  data: {
    policy: "zz-policy",
    signature: "zz-signature",
    upload_dir: "//dashscope/2026/zz/",
    upload_host: "https://bucket.oss.example.com",
    oss_access_key_id: "zz-id",
    x_oss_object_acl: "private",
    x_oss_forbid_overwrite: "true",
  },
};
const withPolicy = (fields) => ({ data: { ...POLICY.data, ...fields } });
const ALIBABA_ASKED = {
  model: "wan3.0-i2v",
  data: DATA,
  filename: "first frame.png",
  contentType: "image/png",
};

const KIE_FILE = { fileName: "a.png", downloadUrl: "https://k.example/a.png" };
const KIE_JOB = { model: "zz/model", input: { prompt: "p" } };

const TO_ANY = { file: PICTURE, filename: "a.png" };
const UGUU = { success: true, files: [{ url: "https://u.example/a.png" }] };
const TFLINK = { downloadLink: "https://t.example/a.png" };
const LITTERBOX = text("https://l.example/a.png");

/** Calls by provider and function: `{about: [args, script]}`. */
const SCENARIOS = {
  alibaba: {
    uploadFile: {
      stored: [[ALIBABA_ASKED], [json(POLICY), text("")]],
      "bare host": [
        [ALIBABA_ASKED],
        [json(withPolicy({ upload_host: "bucket.example.com" })), text("")],
      ],
      "no folder": [
        [ALIBABA_ASKED],
        [json(withPolicy({ upload_dir: "" })), text("")],
      ],
      "fields missing": [
        [ALIBABA_ASKED],
        [json(withPolicy({ policy: undefined, signature: null })), text("")],
      ],
      refused: [
        [ALIBABA_ASKED],
        [json(POLICY), text("<Error>AccessDenied</Error>", 403, "Forbidden")],
      ],
      "no policy": [[ALIBABA_ASKED], [json({ message: "no", code: "x" }, 401)]],
      "odd answer": [[ALIBABA_ASKED], [json({ request_id: "zz" })]],
    },
  },
  fal: {
    uploadFile: {
      stored: [[FAL_ASKED], [json(STORED), text("")]],
      "from a blob": [
        [{ ...FAL_ASKED, data: PICTURE }],
        [json(STORED), text("")],
      ],
      "from a file of no type": [
        [{ ...FAL_ASKED, data: NAMED }],
        [json(STORED), text("")],
      ],
      "with options": [
        [
          {
            ...FAL_ASKED,
            storage_type: "fal-cdn-v3",
            lifecycle: { expiration_duration_seconds: 60 },
          },
        ],
        [json(STORED), text("")],
      ],
      refused: [[FAL_ASKED], [json(STORED), text("no", 403, "Forbidden")]],
      "not begun": [[FAL_ASKED], [json({ detail: "no" }, 401)]],
      "no address": [[FAL_ASKED], [json({ file_url: STORED.file_url })]],
    },
  },
  "free-media-upload": {
    uploadToAnyHost: {
      litterbox: [[{ ...TO_ANY, hosts: ["litterbox"] }], [LITTERBOX]],
      "for a day": [
        [{ ...TO_ANY, hosts: ["litterbox"], time: "24h" }],
        [LITTERBOX],
      ],
      uguu: [[{ ...TO_ANY, hosts: ["uguu"] }], [json(UGUU)]],
      "uguu without a file": [
        [{ ...TO_ANY, hosts: ["uguu"] }],
        [json({ success: true, files: [] })],
      ],
      tflink: [[{ ...TO_ANY, hosts: ["tflink"] }], [json(TFLINK)]],
      "the second one": [
        [{ ...TO_ANY, hosts: ["uguu", "litterbox", "tflink"] }],
        [text("no", 500, "Oops"), LITTERBOX],
      ],
      "none of them": [
        [{ ...TO_ANY, hosts: ["tflink", "uguu", "litterbox"] }],
        [text("no", 500, "Oops")],
      ],
      "no host": [[{ ...TO_ANY, hosts: [] }], [LITTERBOX]],
    },
  },
  kie: {
    submitMediaJob: {
      taken: [[KIE_JOB], [json({ code: 200, data: { taskId: "task-1" } })]],
      "without an id": [[KIE_JOB], [json({ code: 200, msg: "ok", data: {} })]],
      "without a word": [[KIE_JOB], [json({ code: 200, data: null })]],
      refused: [[KIE_JOB], [json({ code: 422, msg: "no such model" })]],
    },
    uploadFile: {
      stored: [[PICTURE, "a.png"], [json({ code: 200, data: KIE_FILE })]],
      "in a folder": [
        [PICTURE, "a.png", "zz/folder"],
        [json({ code: 200, data: KIE_FILE })],
      ],
      "without an address": [
        [PICTURE, "a.png"],
        [json({ code: 200, data: { fileName: "a.png" } })],
      ],
      refused: [[PICTURE, "a.png"], [json({ code: 401, msg: "no" }, 401)]],
    },
  },
};

/** One call: the requests it sent, and what it came to. */
async function record(capture, { fn, client, args, script }) {
  resetDeterminism();
  capture.begin((_, index) => makeResponse(answerAt({ script }, index)));
  let outcome;
  try {
    const value = await fn(client, ...args.map(valueFrom));
    outcome = outcomeOf(await describeValue(value));
  } catch (error) {
    outcome = { ok: false, error: describeError(error) };
  }
  return { requests: capture.requests(), outcome };
}

async function main() {
  installDeterminism();
  const capture = createCapture();
  const lines = [];
  for (const [provider, functions] of Object.entries(SCENARIOS)) {
    const spec = PROVIDERS[provider];
    const exported = await loadModule(spec, "index");
    const options = { ...probeOptions(provider, spec), fetch: capture.fetch };
    const client = (await loadFactory(spec))(options);
    for (const [name, scenarios] of Object.entries(functions)) {
      for (const [about, [args, script]] of Object.entries(scenarios)) {
        const call = { fn: exported[name], client, args, script };
        const seen = await record(capture, call);
        lines.push({ provider, name, about, args, script, ...seen });
      }
    }
  }
  const text = lines.map((line) => `${JSON.stringify(line)}\n`).join("");
  fs.writeFileSync(path.join(SPEC, "beside-vectors.jsonl"), text);
  const failed = lines.filter(({ outcome }) => !outcome.ok).length;
  console.log(`${lines.length} calls, ${failed} of them fail`);
}

await main();
