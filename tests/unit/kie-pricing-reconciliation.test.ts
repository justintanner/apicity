import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Project } from "ts-morph";
import type { SourceFile } from "ts-morph";
import { beforeAll, describe, expect, it } from "vitest";
import { computeEstimate, PRICING } from "../../packages/provider/cost/src";
import type {
  CostEstimate,
  CostHints,
  ModelPricing,
} from "../../packages/provider/cost/src";
import { CREATE_TASK_GUARDS } from "../../packages/provider/kie/src/kie";
import { modelInputSchemas } from "../../packages/provider/kie/src/model-schemas";
import type { PayloadFieldSchema } from "../../packages/provider/kie/src/types";
import {
  KIE_PRICING_MANIFEST_PATH,
  KIE_PRICING_METADATA_PATH,
  KIE_PRICING_SNAPSHOT_PATH,
} from "../../scripts/lib/kie-pricing-evidence-paths.mjs";
import {
  buildReconciliationManifest,
  checkReconciliation,
  collectApiCityInventories,
  RUNTIME_VARIANT_EXCEPTIONS,
  renderReconciliationMarkdown,
} from "../../scripts/lib/kie-pricing-reconciliation.mjs";
import { MODEL_FAMILY_REGISTRATIONS } from "../../scripts/lib/kie-pricing-reconciliation-rules.mjs";
import { feedDrift } from "../../scripts/lib/kie-feed-drift.mjs";

const root = process.cwd();
const snapshotPath = path.resolve(root, KIE_PRICING_SNAPSHOT_PATH);
const metadataPath = path.resolve(root, KIE_PRICING_METADATA_PATH);
const manifestPath = path.resolve(root, KIE_PRICING_MANIFEST_PATH);

interface TestRow {
  occurrenceId: string;
  disposition: string;
  mappedApiCityKeys: string[];
  official: Record<string, unknown>;
  selectorValues?: Record<string, unknown>;
  rateBasis?: { usdPrice: string; creditUnit?: string };
  unit?: string;
  officialUnit?: string;
  officialUnitQuantity?: number;
  unitAudit?: string;
  billingBasis?: string;
  billingComponent?: string;
  representativePayload?: Record<string, unknown>;
  representativeCases?: Array<Record<string, unknown>>;
  representativePricingMetadata?: Record<string, unknown>;
  rationale?: string;
  evidenceConflict?: {
    kind: string;
    queryModel?: string;
    officialUsd?: string;
    runtimeUsd?: string;
    runtimeKey?: string;
    runtimeVariant?: string;
  };
  canonicalKey?: string;
  technicalBlocker?: string;
  followUpBead?: string;
}

interface InventoryMembership {
  id?: string;
  key?: string;
  pricingKey?: string | null;
  linkedRows?: string[];
  disposition?: string;
  rationale?: string;
}

interface TestManifest {
  rows: TestRow[];
  apiCity: {
    models: InventoryMembership[];
    pricingKeys: InventoryMembership[];
    schemaWithoutPricing: InventoryMembership[];
    pricingOnly: Array<{ key: string; disposition?: string }>;
  };
  snapshot: { sha256: string; metadataSha256: string };
  source: { hashes: Record<string, string> };
  inventory: {
    baseline: {
      models: number;
      pricingKeys: number;
      slugKeys: number;
      displayKeys: number;
      schemaWithoutPricing: number;
      pricingOnly: number;
      endpoints: number;
    };
    final: {
      models: number;
      pricingKeys: number;
      slugKeys: number;
      displayKeys: number;
      schemaWithoutPricing: number;
      pricingOnly: number;
      endpoints: number;
    };
  };
  summary: {
    rows: {
      evidenceConflicts: {
        count: number;
        byKind: Record<string, number>;
        occurrenceIds: string[];
      };
    };
  };
}

interface TestInventory {
  models: string[];
  descriptors: string[];
  guards: string[];
  pricingKeys: string[];
  slugKeys: string[];
  displayKeys: string[];
  endpoints: Array<{ method: string }>;
  descriptorFields: Record<string, Record<string, DescriptorField>>;
}

interface DescriptorField {
  type: string | null;
  enum: Array<string | number | boolean> | null;
  required: boolean;
}

type DescriptorInventory = Record<string, Record<string, DescriptorField>>;

function fieldProjection(field: PayloadFieldSchema): DescriptorField {
  return {
    type: field.type,
    enum: field.enum ? [...field.enum] : null,
    required: field.required === true,
  };
}

function fieldKey(field: DescriptorField): string {
  return JSON.stringify([field.type, field.enum, field.required]);
}

interface RuntimeCase {
  row: TestRow;
  key: string;
  payload: Record<string, unknown>;
  endpoint?: string;
  hints?: CostHints;
  estimate: CostEstimate;
  variant: string;
  perUnitUsd: number;
  units: number | undefined;
}

type CheckOptions = {
  root: string;
  manifest?: TestManifest;
  manifestPath?: string;
  snapshotPath?: string;
  metadataPath?: string;
};

const runCheck = checkReconciliation as unknown as (
  options: CheckOptions
) => Promise<Record<string, unknown>>;

async function readManifest(): Promise<TestManifest> {
  return JSON.parse(await readFile(manifestPath, "utf8")) as TestManifest;
}

async function buildManifest(): Promise<TestManifest> {
  return (await buildReconciliationManifest({
    root,
    snapshotPath,
    metadataPath,
    generatedAt: "2026-08-22T08:03:47.658Z",
  })) as unknown as TestManifest;
}

function perUnitEntry(key: string): Extract<ModelPricing, { kind: "perUnit" }> {
  const entry = PRICING.kie[key];
  if (!entry || entry.kind !== "perUnit") {
    throw new Error(`expected per-unit Kie entry: ${key}`);
  }
  return entry;
}

function recordValue(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("expected an object");
  }
  return value as Record<string, unknown>;
}

function rowHints(row: TestRow): CostHints | undefined {
  const metadata = row.representativePricingMetadata;
  const hints = metadata?.costHints;
  return hints ? (recordValue(hints) as CostHints) : undefined;
}

function runtimeCase(row: TestRow): RuntimeCase {
  const key = row.mappedApiCityKeys[0];
  if (!key || !row.representativePayload) {
    throw new Error(
      `${row.occurrenceId} lacks an executable representative case`
    );
  }
  const entry = perUnitEntry(key);
  const { endpoint: endpointMetadata, ...payload } = row.representativePayload;
  const endpoint =
    typeof endpointMetadata === "string" ? endpointMetadata : undefined;
  const hints = rowHints(row);
  const estimate = computeEstimate({
    provider: "kie",
    payload,
    ...(endpoint ? { endpoint } : {}),
    ...(hints ? { costHints: hints } : {}),
  });
  const values = entry.select.map((selector) => selector.pick(payload, hints));
  const variant = values
    .filter((value): value is string => Boolean(value))
    .join("|");
  return {
    row,
    key,
    payload,
    endpoint,
    hints,
    estimate,
    variant,
    perUnitUsd: entry.rates[variant],
    units: entry.units(payload, hints),
  };
}

function runtimeCases(row: TestRow): RuntimeCase[] {
  return [
    runtimeCase(row),
    ...(row.representativeCases ?? []).map((payload) =>
      runtimeCase({ ...row, representativePayload: payload })
    ),
  ];
}

function implementedRows(manifest: TestManifest): TestRow[] {
  return manifest.rows.filter(
    (row) =>
      row.disposition === "implemented" || row.disposition === "canonical-alias"
  );
}

function executableRows(manifest: TestManifest): TestRow[] {
  return manifest.rows.filter(
    (row) =>
      (row.disposition === "implemented" ||
        row.disposition === "canonical-alias" ||
        row.disposition === "free-nonbillable") &&
      row.representativePayload !== undefined
  );
}

describe("Kie pricing reconciliation", () => {
  let generatedManifest: TestManifest;

  beforeAll(async () => {
    generatedManifest = await buildManifest();
  });

  it("requires every family rule to declare its reconciliation strategies", () => {
    expect(MODEL_FAMILY_REGISTRATIONS.length).toBeGreaterThan(0);
    expect(
      MODEL_FAMILY_REGISTRATIONS.every(
        (registration) =>
          registration.mapping.length > 0 &&
          registration.payloadStrategy.length > 0 &&
          registration.exceptionDisposition.length > 0
      )
    ).toBe(true);
    expect(
      new Set(
        MODEL_FAMILY_REGISTRATIONS.map((registration) => registration.family)
      ).size
    ).toBe(MODEL_FAMILY_REGISTRATIONS.length);
  });

  it("derives the authoritative source inventory counts", async () => {
    const inventory = (await collectApiCityInventories(
      root
    )) as unknown as TestInventory;

    expect(inventory.models).toHaveLength(208);
    expect(inventory.descriptors).toHaveLength(208);
    expect(inventory.guards).toHaveLength(208);
    expect(inventory.pricingKeys).toHaveLength(274);
    expect(inventory.slugKeys).toHaveLength(276);
    expect(inventory.displayKeys).toHaveLength(276);
    expect(inventory.endpoints).toHaveLength(81);
    expect(
      inventory.endpoints.filter((entry) => entry.method === "POST")
    ).toHaveLength(57);
    expect(
      inventory.endpoints.filter((entry) => entry.method === "GET")
    ).toHaveLength(24);
  });

  it("reads every descriptor field the runtime object exposes", async () => {
    const inventory = (await collectApiCityInventories(
      root
    )) as unknown as TestInventory;
    const mismatches: string[] = [];
    for (const model of Object.keys(modelInputSchemas)) {
      if (!Object.hasOwn(inventory.descriptorFields, model)) {
        mismatches.push(`${model}: missing from the static inventory`);
      }
    }
    for (const model of Object.keys(inventory.descriptorFields)) {
      if (!Object.hasOwn(modelInputSchemas, model)) {
        mismatches.push(`${model}: not a runtime model`);
      }
    }
    for (const [model, schema] of Object.entries(modelInputSchemas)) {
      const staticFields = inventory.descriptorFields[model];
      if (!staticFields) continue;
      for (const [name, field] of Object.entries(schema.fields)) {
        const expected = fieldProjection(field);
        const actual = staticFields[name];
        if (!actual) {
          mismatches.push(
            `${model}.${name}: missing from the static inventory`
          );
        } else if (fieldKey(actual) !== fieldKey(expected)) {
          mismatches.push(
            `${model}.${name}: static ${fieldKey(actual)} != runtime ${fieldKey(expected)}`
          );
        }
      }
      for (const name of Object.keys(staticFields)) {
        if (!Object.hasOwn(schema.fields, name)) {
          mismatches.push(`${model}.${name}: not a runtime field`);
        }
      }
    }
    expect(mismatches).toEqual([]);
    expect(Object.keys(inventory.descriptorFields)).toHaveLength(208);

    const fields = inventory.descriptorFields;
    expect(fields["minimax-h3/text-to-video"].resolution).toEqual({
      type: "string",
      enum: ["768P", "2K"],
      required: false,
    });
    expect(fields["google/gemini-omni-flash-1-1"].resolution.enum).toEqual([
      "360p",
      "720p",
      "1080p",
      "4k",
    ]);
    expect(fields["gpt-image-2-5-flare-text-to-image"].resolution.enum).toEqual(
      ["1K", "2K", "4K"]
    );
    expect(
      fields["gpt-image-2-5-flare-text-to-image"].aspect_ratio.enum
    ).toHaveLength(13);
    expect(fields["gpt-image-2-5-flare-text-to-image"].background.enum).toEqual(
      ["transparent", "opaque", "auto"]
    );
    expect(fields["minimax-h3/reference-to-video"].aspect_ratio.enum).toEqual([
      "adaptive",
      "21:9",
      "16:9",
      "4:3",
      "1:1",
      "3:4",
      "9:16",
    ]);
    expect(fields["kling-3.0-omni/image-to-video"].resolution.enum).toEqual([
      "720p",
      "1080p",
      "4k",
    ]);
    expect(fields["kling-3.0-omni/image-to-video"].aspect_ratio.enum).toEqual([
      "16:9",
      "9:16",
      "1:1",
      "auto",
    ]);
    expect(fields["google/gemini-2-5-pro-tts"].speakers).toEqual({
      type: "array",
      enum: null,
      required: true,
    });
    expect(fields["bytedance/seedance-2-5"].duration.enum?.slice(0, 2)).toEqual(
      [-1, 4]
    );
    expect(
      Object.values(fields)
        .flatMap((model) => Object.values(model))
        .filter((field) => field.type === null)
    ).toEqual([]);
  });

  it("keeps mapped chat rows in the token audit, not the media audit", () => {
    const rows = generatedManifest.rows.filter(
      (row) => row.official.interfaceType === "chat"
    );
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((row) => row.disposition === "token-billed")).toBe(true);
    expect(
      rows.some((row) => row.mappedApiCityKeys.includes("gpt-6-astra"))
    ).toBe(true);
  });

  it("passes the committed zero-unclassified manifest", async () => {
    const result = await runCheck({ root, manifestPath });

    expect(result).toMatchObject({
      status: "ok",
      rows: 483,
      models: 208,
      endpoints: 81,
      pricingKeys: 274,
      slugs: 276,
      displays: 276,
      zeroUnclassifiedRows: true,
      zeroUnclassifiedApiCityKeys: true,
    });
  });

  it("emits explicit memberships and one canonical key per implemented row", async () => {
    const manifest = await readManifest();
    const implemented = manifest.rows.filter(
      (row) =>
        row.disposition === "implemented" ||
        row.disposition === "canonical-alias"
    );

    expect(manifest.apiCity.schemaWithoutPricing).toHaveLength(4);
    expect(manifest.apiCity.pricingOnly).toHaveLength(70);
    expect(manifest.inventory.baseline).toEqual({
      models: 127,
      pricingKeys: 135,
      slugKeys: 137,
      displayKeys: 137,
      schemaWithoutPricing: 23,
      pricingOnly: 31,
      endpoints: 71,
    });
    expect(manifest.inventory.final).toEqual({
      models: 208,
      pricingKeys: 274,
      slugKeys: 276,
      displayKeys: 276,
      schemaWithoutPricing: 4,
      pricingOnly: 70,
      endpoints: 81,
    });
    expect(implemented.length).toBeGreaterThan(0);
    expect(implemented.every((row) => row.mappedApiCityKeys.length === 1)).toBe(
      true
    );
    expect(
      manifest.rows.some((row) => row.disposition === "canonical-alias")
    ).toBe(true);
    expect(manifest.snapshot.metadataSha256).not.toBe(manifest.snapshot.sha256);
  });

  it("describes a priced model missing from the frozen snapshot separately from an unpriced model", () => {
    const missingFromSnapshot =
      "The model has a populated runtime pricing key and is missing from the frozen official snapshot.";
    const unpriced =
      "The final WI6 inventory records the model without a current runtime pricing key as an explicit audit membership.";
    const reconciled =
      "Current schema, runtime guard, and pricing key are reconciled to frozen official evidence.";
    const models = generatedManifest.apiCity.models;
    const pricedWithoutFrozenRow = models.filter(
      (model) => model.pricingKey && (model.linkedRows ?? []).length === 0
    );
    const unpricedIds = [
      "elevenlabs/audio-isolation",
      "elevenlabs/sound-effect-v2",
      "omnihuman-1-5/human-identification",
      "omnihuman-1-5/subject-detection",
    ];

    expect(pricedWithoutFrozenRow.length).toBeGreaterThan(0);
    expect(
      pricedWithoutFrozenRow.every(
        (model) =>
          model.disposition === "upstream-unmappable" &&
          model.rationale === missingFromSnapshot
      )
    ).toBe(true);
    for (const id of [
      "muse/video-2-0",
      "muse/image-2-0",
      "magi-2/image-to-video",
    ]) {
      expect(pricedWithoutFrozenRow).toContainEqual(
        expect.objectContaining({
          id,
          pricingKey: id,
          linkedRows: [],
          disposition: "upstream-unmappable",
          rationale: missingFromSnapshot,
        })
      );
      expect(
        generatedManifest.apiCity.pricingKeys.find((entry) => entry.key === id)
      ).toMatchObject({
        linkedRows: [],
        disposition: "upstream-unmappable",
        rationale:
          "Legacy/current pricing key has no matching row in the frozen official pull and requires a later evidence decision.",
      });
    }

    const linked = models.find(
      (model) =>
        model.id !== "bytedance/seedance-2-5" &&
        model.pricingKey &&
        (model.linkedRows ?? []).length > 0
    );
    expect(linked).toMatchObject({
      disposition: "supported",
      rationale: reconciled,
    });
    expect(
      models.find((model) => model.id === "bytedance/seedance-2-5")
    ).toMatchObject({
      pricingKey: "bytedance/seedance-2-5",
      disposition: "supported",
      rationale:
        "WI6 reconciles the required Seedance 2.5 matrix against the still-current official cells.",
    });

    expect(
      generatedManifest.apiCity.schemaWithoutPricing
        .map((model) => model.id)
        .sort()
    ).toEqual([...unpricedIds].sort());
    expect(
      generatedManifest.apiCity.schemaWithoutPricing.every(
        (model) =>
          model.disposition === "upstream-unmappable" &&
          model.rationale === unpriced
      )
    ).toBe(true);
    expect(
      models
        .filter((model) => unpricedIds.includes(model.id ?? ""))
        .every(
          (model) => model.pricingKey == null && model.rationale === unpriced
        )
    ).toBe(true);

    const markdown = renderReconciliationMarkdown(generatedManifest);
    for (const id of [
      "muse/video-2-0",
      "muse/image-2-0",
      "magi-2/image-to-video",
    ]) {
      expect(markdown).toContain(
        `| \`${id}\` | upstream-unmappable | ${missingFromSnapshot} | none |`
      );
    }
    for (const id of unpricedIds) {
      expect(markdown).toContain(
        `| \`${id}\` | upstream-unmappable | ${unpriced} | none |`
      );
    }
  });

  it("types the wan 2.5 duration selectors as the descriptor's string enum", async () => {
    const manifest = await readManifest();
    const rows = manifest.rows.filter((row) =>
      (row.mappedApiCityKeys[0] ?? "").startsWith("wan/2-5-")
    );

    expect(rows).toHaveLength(8);
    for (const row of rows) {
      const duration = row.selectorValues?.duration;
      expect(["5", "10"], row.occurrenceId).toContain(duration);
      expect(
        recordValue(row.representativePayload?.input).duration,
        row.occurrenceId
      ).toBe(duration);
    }
  });

  it("builds the mandatory Seedance 2.5 matrix from official cells", async () => {
    const manifest = generatedManifest;
    const seedance = manifest.rows.filter((row) =>
      row.mappedApiCityKeys.includes("bytedance/seedance-2-5")
    );

    expect(seedance).toHaveLength(4);
    // The page's columns are keyed on video input (ac-u8y5xg): the cheaper
    // "with video" cell bills (input + output) seconds.
    expect(
      seedance.map((row) => [row.selectorValues, row.rateBasis?.usdPrice])
    ).toEqual([
      [{ resolution: "720p", videoInput: "video" }, "0.190"],
      [{ resolution: "720p", videoInput: "no-video" }, "0.315"],
      [{ resolution: "480p", videoInput: "video" }, "0.085"],
      [{ resolution: "480p", videoInput: "no-video" }, "0.140"],
    ]);
  });

  // The entries on the "(input video duration + output video duration) x
  // rate" rule fail a reference-video request closed unless the clips'
  // length is declared, so every executed row whose representative payload
  // carries clips must carry costHints.inputDurationSeconds — the only
  // channel runtimeCase reads (ac-u8y5xg). Nine rows: seedance-2
  // 720p/1080p/4K, seedance-2-fast 480p/720p, seedance-2-mini 480P/720P and
  // the two frozen Seedance 2.5 "with video" cells; each bills 5 + 5 seconds.
  it("declares the input video duration for every executed reference-video row", async () => {
    const manifest = generatedManifest;
    const rows = implementedRows(manifest).filter((row) => {
      const input = row.representativePayload?.input;
      if (!input || typeof input !== "object" || Array.isArray(input)) {
        return false;
      }
      const clips = (input as Record<string, unknown>).reference_video_urls;
      return Array.isArray(clips) && clips.length > 0;
    });
    expect(rows.map((row) => row.official.modelDescription).sort()).toEqual([
      "bytedance/seedance-2 fast, 480p with video input",
      "bytedance/seedance-2 fast, 720p with video input",
      "bytedance/seedance-2, 1080p with video input",
      "bytedance/seedance-2, 4K with video input",
      "bytedance/seedance-2, 720p with video input",
      "bytedance/seedance-2-5, 480p with video",
      "bytedance/seedance-2-5, 720p with video",
      "bytedance/seedance-2-mini, 480P with video",
      "bytedance/seedance-2-mini, 720P with video",
    ]);
    for (const row of rows) {
      const runtime = runtimeCase(row);
      expect(runtime.hints, row.occurrenceId).toEqual({
        inputDurationSeconds: 5,
      });
      expect(runtime.units, row.occurrenceId).toBe(10);
      expect(runtime.estimate.warnings, row.occurrenceId).toEqual([]);
    }
  });

  it("executes every implemented official cell against its live Kie rate", async () => {
    const manifest = generatedManifest;
    const failures: string[] = [];
    for (const row of implementedRows(manifest)) {
      try {
        const runtime = runtimeCase(row);
        const officialUsd = Number(row.rateBasis?.usdPrice);
        if (!Number.isFinite(runtime.perUnitUsd)) {
          failures.push(
            `${row.occurrenceId}: no runtime rate for ${runtime.key}|${runtime.variant}`
          );
          continue;
        }
        if (runtime.estimate.warnings.length) {
          failures.push(
            `${row.occurrenceId}: warnings ${runtime.estimate.warnings.join("; ")}`
          );
          continue;
        }
        if (row.billingComponent === "extra") {
          if (runtime.key.startsWith("qwen3/")) {
            if (
              Math.abs(
                (runtime.estimate.breakdown.extraUsd ?? 0) - officialUsd
              ) > 1e-12
            ) {
              failures.push(
                `${row.occurrenceId}: extraUsd ${runtime.estimate.breakdown.extraUsd} != official ${officialUsd}`
              );
            }
            continue;
          }
          const input = recordValue(runtime.payload.input);
          const baseInput = { ...input };
          const freeControl = runtime.key === "minimax-h3/reference-to-video";
          if (freeControl) {
            // The page's first five input images are free, so the free
            // control keeps exactly five of the six representative images
            // and the additive delta is the sixth image's official charge.
            const images = input.reference_image_urls;
            if (!Array.isArray(images) || images.length !== 6) {
              failures.push(
                `${row.occurrenceId}: expected six reference images, got ${JSON.stringify(images)}`
              );
              continue;
            }
            baseInput.reference_image_urls = images.slice(0, 5);
          } else {
            baseInput.image_urls = ["https://example.com/a.png"];
          }
          const basePayload = { ...runtime.payload, input: baseInput };
          const base = computeEstimate({
            provider: "kie",
            payload: basePayload,
            ...(runtime.endpoint ? { endpoint: runtime.endpoint } : {}),
            ...(runtime.hints ? { costHints: runtime.hints } : {}),
          });
          if (freeControl) {
            if (base.warnings.length) {
              failures.push(
                `${row.occurrenceId}: free control warnings ${base.warnings.join("; ")}`
              );
              continue;
            }
            if (base.breakdown.extraUsd !== undefined) {
              failures.push(
                `${row.occurrenceId}: free control extraUsd ${base.breakdown.extraUsd} != none`
              );
            }
          }
          if (Math.abs(runtime.estimate.usd - base.usd - officialUsd) > 1e-12) {
            failures.push(
              `${row.occurrenceId}: additive delta ${runtime.estimate.usd - base.usd} != official ${officialUsd}`
            );
          }
          if (
            Math.abs((runtime.estimate.breakdown.extraUsd ?? 0) - officialUsd) >
            1e-12
          ) {
            failures.push(
              `${row.occurrenceId}: extraUsd ${runtime.estimate.breakdown.extraUsd} != official ${officialUsd}`
            );
          }
          continue;
        }
        const additiveUsd = runtime.estimate.breakdown.extraUsd ?? 0;
        const primaryUsd = runtime.estimate.usd - additiveUsd;
        const quantity = row.officialUnitQuantity ?? 1;
        const expectedPerUnit =
          row.billingBasis === "fixed-bundle"
            ? officialUsd
            : officialUsd / quantity;
        if (Math.abs(runtime.perUnitUsd - expectedPerUnit) > 1e-12) {
          failures.push(
            `${row.occurrenceId}: perUnitUsd ${runtime.perUnitUsd} != normalized ${expectedPerUnit}`
          );
        }
        if (runtime.units === undefined) {
          failures.push(`${row.occurrenceId}: runtime units are undefined`);
        } else if (
          Math.abs(primaryUsd - runtime.units * runtime.perUnitUsd) > 1e-12
        ) {
          failures.push(
            `${row.occurrenceId}: primary total ${primaryUsd} != units ${runtime.units} × rate ${runtime.perUnitUsd}`
          );
        }
        if (row.billingBasis === "fixed-bundle") {
          if (Math.abs(primaryUsd - officialUsd) > 1e-12) {
            failures.push(
              `${row.occurrenceId}: fixed bundle total ${runtime.estimate.usd} != official ${officialUsd}`
            );
          }
        } else if (runtime.units !== undefined) {
          const expectedTotal = runtime.units * expectedPerUnit;
          if (Math.abs(primaryUsd - expectedTotal) > 1e-12) {
            failures.push(
              `${row.occurrenceId}: exact primary total ${primaryUsd} != normalized total ${expectedTotal}`
            );
          }
          if (row.officialUnitQuantity === 1_000) {
            if (runtime.units !== 1_000) {
              failures.push(
                `${row.occurrenceId}: character representative uses ${runtime.units} units, expected 1000`
              );
            }
            if (Math.abs(primaryUsd - officialUsd) > 1e-12) {
              failures.push(
                `${row.occurrenceId}: 1000-character total ${primaryUsd} != official ${officialUsd}`
              );
            }
          }
        }
      } catch (error) {
        failures.push(
          `${row.occurrenceId}: ${error instanceof Error ? error.message : String(error)}`
        );
      }
    }
    expect(failures).toEqual([]);
  });

  it("safe-parses every createTask representative payload and variant case", async () => {
    const manifest = generatedManifest;
    const failures: string[] = [];
    for (const row of executableRows(manifest)) {
      const key = row.mappedApiCityKeys[0];
      if (!key || !Object.hasOwn(CREATE_TASK_GUARDS, key)) continue;
      const guard = CREATE_TASK_GUARDS[key as keyof typeof CREATE_TASK_GUARDS];
      for (const [index, runtime] of runtimeCases(row).entries()) {
        const parsed = guard.safeParse(runtime.payload);
        if (!parsed.success) {
          failures.push(
            `${row.occurrenceId}[${index}] ${key}: ${parsed.error.issues
              .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
              .join("; ")}`
          );
        }
      }
    }
    expect(failures).toEqual([]);
  });

  it("executes the MiniMax H3 image-input cell across the five-image free threshold", () => {
    const manifest = generatedManifest;
    const row = manifest.rows.find(
      (candidate) =>
        candidate.official.modelDescription ===
        "MiniMax H3, image input, 768p, 2k"
    );
    expect(row).toBeDefined();
    if (!row) return;
    expect(row.occurrenceId).toBe(
      "sha256:fa6f16320c423cb0d3c63f8b4ab22be7ad19669a7307872efdb33a74deaed174#1"
    );
    expect(row.disposition).toBe("canonical-alias");
    expect(row.mappedApiCityKeys).toEqual(["minimax-h3/reference-to-video"]);
    expect(row.canonicalKey).toBe("minimax-h3/reference-to-video");
    expect(row.billingComponent).toBe("extra");
    expect(row.unit).toBe("images");
    expect(row.rateBasis?.usdPrice).toBe("0.02");
    const runtime = runtimeCase(row);
    const input = recordValue(runtime.payload.input);
    const images = input.reference_image_urls;
    expect(Array.isArray(images) ? images.length : images).toBe(6);
    if (!Array.isArray(images)) return;
    const control = computeEstimate({
      provider: "kie",
      payload: {
        ...runtime.payload,
        input: { ...input, reference_image_urls: images.slice(0, 5) },
      },
    });
    expect(control.warnings).toEqual([]);
    expect(control.breakdown.extraUsd).toBeUndefined();
    expect(control.usd).toBeCloseTo(0.2, 12);
    expect(runtime.estimate.warnings).toEqual([]);
    expect(runtime.estimate.breakdown.extraUsd).toBeCloseTo(0.02, 12);
    expect(runtime.estimate.usd).toBeCloseTo(0.22, 12);
    expect(runtime.estimate.usd - control.usd).toBeCloseTo(0.02, 12);
  });

  it("executes mapped free rows as evidenced zero-cost estimates", async () => {
    const manifest = generatedManifest;
    const freeRows = executableRows(manifest).filter(
      (row) => row.disposition === "free-nonbillable"
    );
    expect(freeRows.length).toBeGreaterThan(0);
    for (const row of freeRows) {
      for (const runtime of runtimeCases(row)) {
        expect(runtime.estimate.source).toBe("per-unit-table");
        expect(runtime.estimate.breakdown.perUnitUsd).toBe(0);
        expect(runtime.estimate.usd).toBe(0);
        expect(runtime.estimate.warnings).toEqual([]);
      }
    }
  });

  it("proves Wan speech duration from frames divided by frames_per_second", async () => {
    const manifest = generatedManifest;
    const rows = implementedRows(manifest).filter((row) =>
      row.mappedApiCityKeys.includes("wan/2-2-a14b-speech-to-video-turbo")
    );
    expect(rows).toHaveLength(3);
    for (const row of rows) {
      const runtime = runtimeCase(row);
      const input = recordValue(runtime.payload.input);
      expect(input.duration).toBeUndefined();
      expect(input.num_frames).toBe(80);
      expect(input.frames_per_second).toBe(16);
      expect(runtime.units).toBe(5);
      const doubled = {
        ...runtime.payload,
        input: { ...input, num_frames: 160, frames_per_second: 32 },
      };
      const doubledEstimate = computeEstimate({
        provider: "kie",
        payload: doubled,
      });
      expect(doubledEstimate.breakdown.units).toBe(5);
      expect(doubledEstimate.usd).toBe(runtime.estimate.usd);
    }
  });

  it("covers every reachable live Kie rate variant from official evidence", async () => {
    const manifest = generatedManifest;
    const cases = executableRows(manifest).flatMap(runtimeCases);
    const covered = new Set(
      cases.map((runtime) => `${runtime.key}|${runtime.variant}`)
    );
    const missing: string[] = [];
    for (const [key, entry] of Object.entries(PRICING.kie)) {
      if (entry.kind !== "perUnit") continue;
      for (const variant of Object.keys(entry.rates)) {
        const identity = `${key}|${variant}`;
        if (!covered.has(identity)) missing.push(identity);
      }
    }
    const liveIdentities = new Set(
      Object.entries(PRICING.kie).flatMap(([key, entry]) =>
        entry.kind === "perUnit"
          ? Object.keys(entry.rates).map((variant) => `${key}|${variant}`)
          : []
      )
    );
    expect(
      [...covered].filter((identity) => !liveIdentities.has(identity))
    ).toEqual([]);
    const exceptionIdentities = RUNTIME_VARIANT_EXCEPTIONS.map(
      (exception) => `${exception.key}|${exception.variant}`
    );
    expect(new Set(exceptionIdentities).size).toBe(exceptionIdentities.length);
    expect(
      exceptionIdentities.filter((identity) => !liveIdentities.has(identity))
    ).toEqual([]);
    expect(
      exceptionIdentities.filter((identity) => covered.has(identity))
    ).toEqual([]);
    expect(new Set(missing)).toEqual(new Set(exceptionIdentities));
    expect(
      RUNTIME_VARIANT_EXCEPTIONS.every(
        (exception) =>
          ["pricing-only", "legacy", "unreachable"].includes(
            exception.status
          ) &&
          exception.provenance.length > 0 &&
          exception.rationale.length > 0
      )
    ).toBe(true);
  });

  it("ties every rate-conflict runtimeUsd to its live Kie rate", () => {
    const failures: string[] = [];
    const checked: string[] = [];
    for (const row of generatedManifest.rows) {
      const conflict = row.evidenceConflict;
      if (conflict?.kind !== "rate-conflict") continue;
      const { runtimeKey, runtimeVariant, runtimeUsd } = conflict;
      const identity = `${runtimeKey}|${runtimeVariant}`;
      checked.push(identity);
      const entry =
        runtimeKey === undefined ? undefined : PRICING.kie[runtimeKey];
      if (!entry || entry.kind !== "perUnit") {
        failures.push(
          `${row.occurrenceId}: ${identity} has no per-unit PRICING.kie entry`
        );
        continue;
      }
      const live =
        runtimeVariant !== undefined &&
        Object.hasOwn(entry.rates, runtimeVariant)
          ? entry.rates[runtimeVariant]
          : undefined;
      if (live === undefined || !Number.isFinite(live)) {
        failures.push(
          `${row.occurrenceId}: ${identity} has no live PRICING.kie rate`
        );
        continue;
      }
      if (Number(runtimeUsd) !== live) {
        failures.push(
          `${row.occurrenceId}: ${identity} runtimeUsd ${runtimeUsd} != live PRICING.kie rate ${live}`
        );
      }
    }
    expect(
      failures,
      "update the branch in runtimeRateConflict (scripts/lib/kie-pricing-reconciliation.mjs), then run pnpm run gen:kie-pricing-manifest"
    ).toEqual([]);
    expect(checked.sort()).toEqual([
      "bytedance/seedance-2|480p|video",
      "grok-imagine/image-to-video|1080p",
      "pixverse-v6/extend|540p|audio",
      "wan/3-0-video|720P",
    ]);
  });

  it("audits each runtime exception against the frozen official rows", async () => {
    const manifest = generatedManifest;
    const description = (row: TestRow) =>
      String(row.official.modelDescription ?? "");
    const rowsMatching = (pattern: RegExp) =>
      manifest.rows.filter((row) => pattern.test(description(row)));
    const rowMatching = (pattern: RegExp) => {
      const matches = rowsMatching(pattern);
      expect(matches, pattern.source).toHaveLength(1);
      return matches[0];
    };

    const retiredVeo = rowsMatching(/^google veo 3\.1,.*\b(fast|quality)\b/i);
    expect(retiredVeo).toHaveLength(17);
    for (const row of retiredVeo) {
      expect(row).toMatchObject({
        disposition: "upstream-unmappable",
        mappedApiCityKeys: [],
        technicalBlocker: expect.stringContaining(
          "retired Veo 3.1 Fast and Quality on 2026-12-09"
        ),
      });
    }

    const grok1080 = rowMatching(/^grok-imagine, image-to-video, 1080p$/i);
    expect(grok1080).toMatchObject({
      disposition: "upstream-unmappable",
      mappedApiCityKeys: [],
      official: { usdPrice: "0.004", creditUnit: "per second" },
    });

    const qwen = rowMatching(/^Qwen Image, image-to-image$/);
    expect(qwen).toMatchObject({
      disposition: "upstream-unmappable",
      mappedApiCityKeys: [],
      official: { creditUnit: "per megapixel" },
    });
    expect(qwen.representativePayload).toBeUndefined();

    const seedance = rowMatching(
      /^bytedance\/seedance-2, 480p with video input$/
    );
    expect(seedance).toMatchObject({
      disposition: "upstream-unmappable",
      mappedApiCityKeys: [],
      official: { usdPrice: "0.057" },
    });

    const wan720 = rowMatching(/^wan 3\.0 video, 720p, video$/i);
    expect(wan720).toMatchObject({
      disposition: "upstream-unmappable",
      mappedApiCityKeys: [],
      official: { usdPrice: "0.09", creditPrice: "16" },
    });

    const pixverseExtend540pAudio = rowMatching(
      /^pixverse-v6, Extend, 540p\(with aiduo\)$/i
    );
    expect(pixverseExtend540pAudio).toMatchObject({
      disposition: "upstream-unmappable",
      mappedApiCityKeys: [],
      official: { usdPrice: "0.028", creditPrice: "7.2" },
      technicalBlocker: expect.stringContaining("$0.036/s"),
    });
    expect(pixverseExtend540pAudio.representativePayload).toBeUndefined();

    // Grok upscale rows name a source and a target. The request carries the
    // target (input.resolution) and the source travels as
    // costHints.inputResolution (ac-xnzcl4). The frozen 360p→720p row names a
    // source no grok-imagine video has; the 2026-11-19 feed prices that tier
    // as 480p→720p, a pricing-only cell.
    const grokUpscale = rowsMatching(/^grok-imagine, upscale/i);
    expect(grokUpscale).toHaveLength(3);
    expect(
      grokUpscale.map((row) => ({
        description: description(row),
        disposition: row.disposition,
        keys: row.mappedApiCityKeys,
        input: (
          row.representativePayload?.input as
            | { resolution?: string }
            | undefined
        )?.resolution,
        source: (
          row.representativePricingMetadata?.costHints as
            | { inputResolution?: string }
            | undefined
        )?.inputResolution,
      }))
    ).toEqual([
      {
        description: "grok-imagine, upscale, 720P → 1080P",
        disposition: "implemented",
        keys: ["grok-imagine/upscale"],
        input: "1080p",
        source: "720p",
      },
      {
        description: "grok-imagine, upscale, 480P → 1080P",
        disposition: "implemented",
        keys: ["grok-imagine/upscale"],
        input: "1080p",
        source: "480p",
      },
      {
        description: "grok-imagine, upscale, 360p→720p",
        disposition: "upstream-unmappable",
        keys: [],
        input: undefined,
        source: undefined,
      },
    ]);
    expect(rowsMatching(/^Topaz Image Upscaler, image-upscale/i)).toHaveLength(
      3
    );
    expect(
      rowsMatching(/^Topaz Image Upscaler, image-upscale/i).every(
        (row) => row.disposition === "upstream-unmappable"
      )
    ).toBe(true);

    const nanoRows = rowsMatching(/^Google nano banana/i);
    expect(nanoRows.length).toBeGreaterThan(0);
    expect(
      nanoRows.every((row) => !row.mappedApiCityKeys.includes("nano-banana"))
    ).toBe(true);
    expect(
      RUNTIME_VARIANT_EXCEPTIONS.find(
        (exception) => exception.key === "nano-banana"
      )?.status
    ).toBe("legacy");

    expect(
      rowsMatching(/^hailuo 02, image-to-video, Standard-6\.0s-512p$/i)
    ).toHaveLength(1);
    expect(
      rowsMatching(/^hailuo 02, image-to-video, Standard-10\.0s-768p$/i)
    ).toHaveLength(1);
    expect(
      rowsMatching(/^hailuo 02, image-to-video, Standard-6\.0s-768p$/i)
    ).toHaveLength(0);
    expect(rowsMatching(/runway.*extend/i)).toHaveLength(0);
    expect(rowsMatching(/sora.*watermark/i)).toHaveLength(0);
  });

  it("pins all Ideogram V3 Reframe rows to the unsupported handoff", async () => {
    const manifest = await readManifest();
    const reframeRows = manifest.rows.filter((row) =>
      /^Ideogram V3 Reframe, image to image, /i.test(
        String(row.official.modelDescription ?? "")
      )
    );
    const expectedBlocker =
      "Kie advertises and prices Ideogram V3 Reframe, but no current official API model slug or complete request/response contract is published for a callable ApiCity mapping.";
    const expectedRows = [
      ["Turbo", "0.0175"],
      ["Balanced", "0.035"],
      ["Quality", "0.05"],
    ] as const;

    expect(reframeRows).toHaveLength(3);
    expect(
      reframeRows
        .map((row) => [
          String(row.official.modelDescription).replace(
            /^Ideogram V3 Reframe, image to image, /i,
            ""
          ),
          String(row.official.usdPrice),
        ])
        .sort(([left], [right]) => left.localeCompare(right))
    ).toEqual(
      [...expectedRows].sort(([left], [right]) => left.localeCompare(right))
    );
    for (const row of reframeRows) {
      expect(row).toMatchObject({
        disposition: "unsupported-endpoint",
        mappedApiCityKeys: [],
        official: { anchor: "https://kie.ai/ideogram-reframe" },
        evidence: {
          url: "https://kie.ai/ideogram-reframe",
          source: "frozen official Kie snapshot",
        },
        technicalBlocker: expectedBlocker,
        followUpBead: "ac-flqhcu",
      });
    }

    const missingBlocker = await readManifest();
    const missingRow = missingBlocker.rows.find(
      (row) =>
        row.official.modelDescription ===
        "Ideogram V3 Reframe, image to image, Turbo"
    );
    if (!missingRow) throw new Error("missing Reframe Turbo row");
    delete missingRow.technicalBlocker;
    await expect(
      runCheck({ root, manifest: missingBlocker })
    ).rejects.toMatchObject({ code: "unsupported-without-blocker" });

    const weakenedBlocker = await readManifest();
    const weakenedRow = weakenedBlocker.rows.find(
      (row) =>
        row.official.modelDescription ===
        "Ideogram V3 Reframe, image to image, Turbo"
    );
    if (!weakenedRow) throw new Error("missing Reframe Turbo row");
    weakenedRow.technicalBlocker = "No API mapping.";
    await expect(
      runCheck({ root, manifest: weakenedBlocker })
    ).rejects.toMatchObject({ code: "classification-drift" });
  });

  it("keeps representativeCases distinct from their primary payload", async () => {
    const manifest = generatedManifest;
    for (const row of executableRows(manifest)) {
      const primary = JSON.stringify(row.representativePayload);
      const cases = (row.representativeCases ?? []).map((payload) =>
        JSON.stringify(payload)
      );
      expect(new Set(cases).size).toBe(cases.length);
      expect(cases).not.toContain(primary);
    }
  });

  it("uses explicit operation mappings before family names and rejects query conflicts", async () => {
    const manifest = generatedManifest;
    const expected = [
      ["Google veo 3.1, Extend, Lite", "veo/extend"],
      ["Google veo 3.1, Get 1080P Video", "veo/get-1080p-video"],
      ["google imagen4, text-to-image, Fast", "google/imagen4-fast"],
      ["google imagen4, text-to-image, Ultra", "google/imagen4-ultra"],
      ["Suno, Generate Persona", "suno/persona-generate"],
      ["Suno, Generate Midi From Audio", "suno/midi-generate"],
      ["Suno, Generate sounds", "suno/sounds-generate"],
    ] as const;

    for (const [description, key] of expected) {
      const row = manifest.rows.find(
        (candidate) => candidate.official.modelDescription === description
      );
      expect(row?.mappedApiCityKeys, description).toEqual([key]);
    }

    const conflicts = manifest.rows.filter(
      (row) =>
        row.evidenceConflict?.kind === "query-description-operation-conflict"
    );
    expect(conflicts).toHaveLength(1);
    expect(conflicts.map((row) => row.official.modelDescription)).toEqual([
      "grok-imagine, text-to-image",
    ]);
    const rateConflicts = manifest.rows.filter(
      (row) => row.evidenceConflict?.kind === "rate-conflict"
    );
    expect(rateConflicts).toHaveLength(4);
    for (const identity of [
      "bytedance/seedance-2|480p|video",
      "grok-imagine/image-to-video|1080p",
      "wan/3-0-video|720P",
      "pixverse-v6/extend|540p|audio",
    ]) {
      expect(
        RUNTIME_VARIANT_EXCEPTIONS.find(
          (exception) => `${exception.key}|${exception.variant}` === identity
        )?.status
      ).toBe("pricing-only");
    }
    expect(rateConflicts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          official: expect.objectContaining({
            modelDescription: "bytedance/seedance-2, 480p with video input",
          }),
          evidenceConflict: expect.objectContaining({
            officialUsd: "0.057",
            runtimeUsd: "0.0575",
            runtimeKey: "bytedance/seedance-2",
            runtimeVariant: "480p|video",
          }),
        }),
        expect.objectContaining({
          official: expect.objectContaining({
            modelDescription: "grok-imagine, image-to-video, 1080p",
          }),
          evidenceConflict: expect.objectContaining({
            officialUsd: "0.004",
            runtimeUsd: "0.04",
            runtimeKey: "grok-imagine/image-to-video",
            runtimeVariant: "1080p",
          }),
        }),
        expect.objectContaining({
          official: expect.objectContaining({
            modelDescription: "wan 3.0 video, 720p, video",
          }),
          evidenceConflict: expect.objectContaining({
            officialUsd: "0.09",
            runtimeUsd: "0.08",
            runtimeKey: "wan/3-0-video",
            runtimeVariant: "720P",
          }),
        }),
        expect.objectContaining({
          official: expect.objectContaining({
            modelDescription: "pixverse-v6, Extend, 540p(with aiduo)",
          }),
          evidenceConflict: expect.objectContaining({
            officialUsd: "0.028",
            runtimeUsd: "0.036",
            runtimeKey: "pixverse-v6/extend",
            runtimeVariant: "540p|audio",
          }),
        }),
      ])
    );
    expect(manifest.summary.rows.evidenceConflicts.count).toBe(5);
    expect(manifest.summary.rows.evidenceConflicts.byKind).toEqual({
      "query-description-operation-conflict": 1,
      "rate-conflict": 4,
    });
    expect(manifest.summary.rows.evidenceConflicts.occurrenceIds).toEqual(
      expect.arrayContaining([
        conflicts[0].occurrenceId,
        ...rateConflicts.map((row) => row.occurrenceId),
      ])
    );
    const conflict = conflicts[0];
    expect(conflict).toMatchObject({
      disposition: "upstream-unmappable",
      mappedApiCityKeys: [],
      evidenceConflict: {
        kind: "query-description-operation-conflict",
      },
    });
  });

  // The Qwen-Image-2.1 text-to-image rows anchor on https://kie.ai/qwen-image-2.1
  // with no model query, and "seedream 3.0" on https://kie.ai/seedream, so
  // neither names its key; two family rules map them (ac-616jau). The rows
  // are built here because no committed pull carries them: they appeared in
  // the live feed (first seen 2026-11-19, still there 2026-11-20).
  it("maps the Qwen-Image-2.1 text-to-image and seedream 3.0 feed rows to their cells", async () => {
    const row = (
      modelDescription: string,
      creditPrice: string,
      usdPrice: string,
      anchor: string,
      provider = "Alibaba"
    ) => ({
      occurrenceId: `sha256:${modelDescription}#1`,
      rowHash: `sha256:${modelDescription}`,
      semanticKey: `sha256:${modelDescription}`,
      raw: {
        modelDescription,
        interfaceType: "image",
        provider,
        creditPrice,
        creditUnit: "per image",
        usdPrice,
        anchor,
      },
    });
    const qwenAnchor = "https://kie.ai/qwen-image-2.1";
    const rows = [
      row("Qwen-Image-2.1, text to image, 1K", "4", "0.02", qwenAnchor),
      row("Qwen-Image-2.1, text to image, 2K", "8", "0.04", qwenAnchor),
      row(
        "Qwen-Image-2.1, image to image, 1K",
        "4",
        "0.02",
        `${qwenAnchor}?model=qwen2-1%2Fimage-to-image`
      ),
      row(
        "seedream 3.0",
        "3.5",
        "0.0175",
        "https://kie.ai/seedream",
        "ByteDance"
      ),
    ];
    const fixture = path.resolve(
      root,
      "tests/fixtures/kie-pricing-evidence/feed-drift-2026-11-05.json"
    );
    const dir = await mkdtemp(path.join(tmpdir(), "kie-family-rows-"));
    try {
      const build = async (records: ReturnType<typeof row>[]) => {
        const file = path.join(dir, "snapshot.json");
        await writeFile(
          file,
          JSON.stringify({
            ...JSON.parse(await readFile(fixture, "utf8")),
            records,
          })
        );
        return (await buildReconciliationManifest({
          root,
          snapshotPath: file,
          metadataPath: file,
          generatedAt: "2026-11-20T00:00:00.000Z",
          live: true,
        })) as unknown as TestManifest;
      };
      const manifest = await build(rows);
      const keyOf = (description: string) =>
        manifest.rows.find(
          (candidate) => candidate.official.modelDescription === description
        )?.mappedApiCityKeys;
      expect(keyOf("Qwen-Image-2.1, text to image, 1K")).toEqual([
        "qwen2-1/text-to-image",
      ]);
      expect(keyOf("Qwen-Image-2.1, text to image, 2K")).toEqual([
        "qwen2-1/text-to-image",
      ]);
      expect(keyOf("Qwen-Image-2.1, image to image, 1K")).toEqual([
        "qwen2-1/image-to-image",
      ]);
      expect(keyOf("seedream 3.0")).toEqual(["bytedance/seedream"]);

      const report = feedDrift({ manifest, pricing: PRICING.kie }) as {
        compared: number;
        same: number;
        differ: Array<{ key: string; variant: string; tableUsd: number }>;
        notCompared: unknown[];
      };
      expect(report.notCompared).toEqual([]);
      expect(report.compared).toBe(4);
      expect(report.same).toBe(4);

      const moved = await build([
        row("Qwen-Image-2.1, text to image, 2K", "9", "0.045", qwenAnchor),
        row(
          "seedream 3.0",
          "4",
          "0.02",
          "https://kie.ai/seedream",
          "ByteDance"
        ),
      ]);
      expect(
        feedDrift({ manifest: moved, pricing: PRICING.kie }).differ
      ).toEqual([
        expect.objectContaining({
          key: "qwen2-1/text-to-image",
          variant: "2K",
          tableUsd: 0.04,
        }),
        expect.objectContaining({
          key: "bytedance/seedream",
          tableUsd: 0.0175,
        }),
      ]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }

    // The older Qwen Image rows keep their own key: the new rule needs the
    // hyphenated "Qwen-Image-2.1" and "text to image".
    const olderQwen = generatedManifest.rows.filter((candidate) =>
      /^Qwen Image\s*,\s*text-to-image/i.test(
        String(candidate.official.modelDescription)
      )
    );
    expect(olderQwen.length).toBeGreaterThan(0);
    for (const candidate of olderQwen)
      expect(candidate.mappedApiCityKeys).not.toContain(
        "qwen2-1/text-to-image"
      );
  });

  it("rejects mutated operation mappings and unsupported memberships without hand-waving", async () => {
    const mutations = [
      ["Google veo 3.1, Extend, Lite", "veo3_lite"],
      ["Google veo 3.1, Get 1080P Video", "veo3_lite"],
      ["google imagen4, text-to-image, Fast", "google/imagen4"],
      ["Suno, Generate Persona", "suno/generate"],
    ] as const;
    for (const [description, wrongKey] of mutations) {
      const manifest = await readManifest();
      const row = manifest.rows.find(
        (candidate) => candidate.official.modelDescription === description
      );
      if (!row) throw new Error(`missing operation row: ${description}`);
      row.mappedApiCityKeys = [wrongKey];
      row.canonicalKey = wrongKey;
      await expect(runCheck({ root, manifest })).rejects.toThrow();
    }

    const conflictManifest = await readManifest();
    const conflict = conflictManifest.rows.find(
      (row) => row.official.modelDescription === "grok-imagine, text-to-image"
    );
    if (!conflict) throw new Error("missing grok conflict row");
    conflict.mappedApiCityKeys = ["grok-imagine/text-to-image"];
    await expect(
      runCheck({ root, manifest: conflictManifest })
    ).rejects.toMatchObject({
      code: "invalid-evidence-conflict",
    });

    const wi6Manifest = await readManifest();
    const unsupported = wi6Manifest.apiCity.models.find(
      (entry) => entry.id === "qwen/image-to-image"
    );
    if (!unsupported) throw new Error("missing unsupported membership");
    unsupported.disposition = "supported";
    await expect(runCheck({ root, manifest: wi6Manifest })).rejects.toThrow();
  });

  it("rejects an orphaned or substituted raw occurrence", async () => {
    const manifest = await readManifest();
    manifest.rows[0].official.modelDescription = "substituted";

    await expect(runCheck({ root, manifest })).rejects.toMatchObject({
      code: "manifest-row-drift",
    });
  });

  it("rejects a newly added source model without a manifest disposition", async () => {
    const manifest = await readManifest();
    manifest.apiCity.models.pop();

    await expect(runCheck({ root, manifest })).rejects.toMatchObject({
      code: "stale-inventory",
    });
  });

  it("rejects a changed source snapshot checksum", async () => {
    const manifest = await readManifest();
    manifest.snapshot.sha256 = "sha256:changed";

    await expect(runCheck({ root, manifest })).rejects.toMatchObject({
      code: "snapshot-checksum-mismatch",
    });
  });

  it("rejects metadata hashes that do not hash metadata bytes", async () => {
    const manifest = await readManifest();
    manifest.snapshot.metadataSha256 = "sha256:changed";

    await expect(runCheck({ root, manifest })).rejects.toMatchObject({
      code: "metadata-bytes-checksum-mismatch",
    });
  });

  it("rejects a changed endpoint-docs source checksum", async () => {
    const manifest = await readManifest();
    manifest.source.hashes["scripts/endpoint-docs.tsv"] = "sha256:changed";

    await expect(runCheck({ root, manifest })).rejects.toMatchObject({
      code: "source-checksum-mismatch",
    });
  });

  it("rejects a changed shared-slug source checksum", async () => {
    const manifest = await readManifest();
    manifest.source.hashes["packages/provider/cost/src/slugs.ts"] =
      "sha256:changed";

    await expect(runCheck({ root, manifest })).rejects.toMatchObject({
      code: "source-checksum-mismatch",
    });
  });

  it("rejects selector fields outside the declared schema", async () => {
    const manifest = await readManifest();
    const row = manifest.rows.find(
      (candidate) => candidate.disposition === "implemented"
    );
    if (!row) throw new Error("expected an implemented row");
    if (!row.selectorValues) throw new Error("expected selector values");
    row.selectorValues.unknown_selector = "invalid";

    await expect(runCheck({ root, manifest })).rejects.toMatchObject({
      code: "selector-field-unmapped",
    });
  });

  it("renders human-readable coverage and audit-queue sections", async () => {
    const manifest = await readManifest();
    const markdown = renderReconciliationMarkdown(manifest);

    expect(markdown).toContain("## Seedance 2.5");
    expect(markdown).toContain("## Explicit Audit Queue");
    expect(markdown).toContain("## Runtime Variant Coverage");
    expect(markdown).toContain("| Schema model IDs | 127 | 208 |");
    expect(markdown).toContain("| Documented endpoints | 71 | 81 |");
    expect(markdown).toContain("| Runtime pricing keys | 135 | 274 |");
    expect(markdown).toContain("| Schema-without-pricing inventory | 23 | 4 |");
    expect(markdown).toContain("| Pricing-only inventory | 31 | 70 |");
    expect(markdown).toContain("| Slug keys | 137 | 276 |");
    expect(markdown).toContain("| Display keys | 137 | 276 |");
    expect(markdown).toContain("Zero unclassified raw rows");
    expect(markdown).toContain("Zero unclassified ApiCity keys");
  });

  it("resolves every descriptor enum form and keeps unresolvable forms null", async () => {
    const reconciliation =
      (await import("../../scripts/lib/kie-pricing-reconciliation.mjs")) as {
        descriptorFieldInventory?: (source: SourceFile) => unknown;
      };
    const inventoryOf = reconciliation.descriptorFieldInventory;
    if (!inventoryOf) {
      throw new Error("descriptorFieldInventory is not exported");
    }

    const project = new Project({ useInMemoryFileSystem: true });
    project.createSourceFile(
      "/src/zod.ts",
      `import { z } from "zod";
export const Names = ["a", "b"] as const;
export const NameSchema = z.enum(Names);
export const BaseSchema = z.enum(["x", "y"]);
export const WideSchema = z.enum(["w", ...BaseSchema.options]);
export const Numbers = [0, 2, 3] as const;
export const Contract = { values: [0, 0.5, 1], default: 0.5 } as const;
export const NotAnEnum = z.string();
`
    );
    const source = project.createSourceFile(
      "/src/model-schemas.ts",
      `import { BaseSchema, Contract, NameSchema, Numbers, NotAnEnum, WideSchema } from "./zod";
const localRatios = ["16:9", "9:16"] as const;
const sharedField = { type: "string", enum: BaseSchema.options, default: "x" } as const;
const sharedFields = { flag: { type: "boolean" }, nested: sharedField } as const;
const cycleA = cycleB;
const cycleB = cycleA;
export const modelInputSchemas = {
  "m/options": { type: "video", fields: { a: { type: "string", enum: NameSchema.options }, b: { type: "string", enum: WideSchema.options, required: true } } },
  "m/arrays": { type: "video", fields: { c: { type: "integer", enum: Numbers }, d: { type: "string", enum: localRatios }, e: { type: "number", enum: Contract.values }, f: { type: "integer", enum: [-1, 4] } } },
  "m/identifiers": { type: "video", fields: { prompt: { type: "string", required: true }, ...sharedFields, g: sharedField } },
  "m/fields-ident": { type: "audio", fields: sharedFields },
  "m/unresolvable": { type: "image", fields: { h: { type: "string", enum: NotAnEnum.options }, i: missingConst, j: { type: "string", enum: missingArray }, k: cycleA, ...missingSpread } },
  "m/fields-missing": { type: "image", fields: missingFields },
} as const;
`
    );

    const nullField = { type: null, enum: null, required: false };
    expect(inventoryOf(source) as DescriptorInventory).toEqual({
      "m/options": {
        a: { type: "string", enum: ["a", "b"], required: false },
        b: { type: "string", enum: ["w", "x", "y"], required: true },
      },
      "m/arrays": {
        c: { type: "integer", enum: [0, 2, 3], required: false },
        d: { type: "string", enum: ["16:9", "9:16"], required: false },
        e: { type: "number", enum: [0, 0.5, 1], required: false },
        f: { type: "integer", enum: [-1, 4], required: false },
      },
      "m/identifiers": {
        prompt: { type: "string", enum: null, required: true },
        flag: { type: "boolean", enum: null, required: false },
        nested: { type: "string", enum: ["x", "y"], required: false },
        g: { type: "string", enum: ["x", "y"], required: false },
      },
      "m/fields-ident": {
        flag: { type: "boolean", enum: null, required: false },
        nested: { type: "string", enum: ["x", "y"], required: false },
      },
      "m/unresolvable": {
        h: { type: "string", enum: null, required: false },
        i: nullField,
        j: { type: "string", enum: null, required: false },
        k: nullField,
      },
    });
  });
});
