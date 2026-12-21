export const SCHEMA_FRAGMENT_EXCLUDED = ["kie", "fal", "xai"];

export const sharedSrcEntries = [
  {
    id: "exchange-succeeded",
    class: "helper",
    source: "packages/provider/har/src/exchange-succeeded.mjs",
    targets: ["scripts/lib/exchange-succeeded.mjs"],
  },
  {
    id: "match-har-to-endpoint",
    class: "helper",
    source: "packages/provider/har/src/match-har-to-endpoint.mjs",
    targets: ["scripts/lib/match-har-to-endpoint.mjs"],
  },

  {
    id: "har-secrets",
    class: "helper",
    source: "packages/provider/har/src/har-secrets.mjs",
    targets: ["scripts/lib/har-secrets.mjs"],
  },
  {
    id: "provider-middleware",
    class: "helper",
    source: "shared/provider-src/middleware.ts",
    targets: [
      "packages/provider/alibaba/src/middleware.ts",
      "packages/provider/anthropic/src/middleware.ts",
      "packages/provider/fal/src/middleware.ts",
      "packages/provider/fireworks/src/middleware.ts",
      "packages/provider/free-media-upload/src/middleware.ts",
      "packages/provider/kie/src/middleware.ts",
      "packages/provider/kimicoding/src/middleware.ts",
      "packages/provider/openai/src/middleware.ts",
      "packages/provider/s3/src/middleware.ts",
      "packages/provider/xai/src/middleware.ts",
      "packages/provider/zaicoding/src/middleware.ts",
    ],
  },
  {
    id: "provider-sse",
    class: "helper",
    source: "shared/provider-src/sse.ts",
    targets: [
      "packages/provider/alibaba/src/sse.ts",
      "packages/provider/anthropic/src/sse.ts",
      "packages/provider/fireworks/src/sse.ts",
      "packages/provider/flow2api/src/sse.ts",
      "packages/provider/free-media-upload/src/sse.ts",
      "packages/provider/kie/src/sse.ts",
      "packages/provider/kimicoding/src/sse.ts",
    ],
  },
  {
    id: "paygate",
    class: "helper",
    source: "packages/provider/cost/src/paygate.ts",
    targets: [
      "packages/provider/kie/src/paygate.ts",
      "packages/provider/xai/src/paygate.ts",
    ],
  },
  {
    id: "with-paid-gate",
    class: "helper",
    source: "packages/provider/cost/src/with-paid-gate.ts",
    targets: [
      "packages/provider/kie/src/with-paid-gate.ts",
      "packages/provider/xai/src/with-paid-gate.ts",
    ],
  },
  {
    id: "paid-endpoints",
    class: "helper",
    source: "packages/provider/cost/src/paid-endpoints.ts",
    targets: [
      "packages/provider/kie/src/paid-endpoints.ts",
      "packages/provider/xai/src/paid-endpoints.ts",
    ],
  },
  {
    id: "cost-tier",
    class: "helper",
    source: "packages/provider/cost/src/cost-tier.ts",
    targets: [
      "packages/provider/kie/src/cost-tier.ts",
      "packages/provider/xai/src/cost-tier.ts",
    ],
  },
  {
    id: "s3-b2-factory",
    class: "helper",
    source: "packages/provider/s3/src/s3.ts",
    targets: ["packages/provider/b2/src/s3.ts"],
    transforms: [
      { find: '"./types"', replace: '"./s3-types"' },
      { find: '"./zod"', replace: '"./s3-zod"' },
    ],
  },
  {
    id: "s3-b2-types",
    class: "helper",
    source: "packages/provider/s3/src/types.ts",
    targets: ["packages/provider/b2/src/s3-types.ts"],
    transforms: [
      { find: '"./types"', replace: '"./s3-types"' },
      { find: '"./zod"', replace: '"./s3-zod"' },
    ],
  },
  {
    id: "s3-b2-zod",
    class: "helper",
    source: "packages/provider/s3/src/zod.ts",
    targets: ["packages/provider/b2/src/s3-zod.ts"],
    transforms: [
      { find: '"./types"', replace: '"./s3-types"' },
      { find: '"./zod"', replace: '"./s3-zod"' },
    ],
  },
  {
    id: "chat-fragments-zod",
    class: "schema-fragment",
    source: "shared/provider-src/chat-fragments-zod.ts",
    targets: [
      "packages/provider/alibaba/src/chat-fragments-zod.ts",
      "packages/provider/fireworks/src/chat-fragments-zod.ts",
      "packages/provider/openai/src/chat-fragments-zod.ts",
    ],
  },
  {
    id: "chat-fragments-types",
    class: "schema-fragment",
    source: "shared/provider-src/chat-fragments-types.ts",
    targets: [
      "packages/provider/fireworks/src/chat-fragments-types.ts",
      "packages/provider/openai/src/chat-fragments-types.ts",
    ],
  },
  {
    id: "provider-transport",
    class: "helper",
    source: "shared/provider-src/transport.ts",
    targets: [
      "packages/provider/kimicoding/src/transport.ts",
      "packages/provider/alibaba/src/transport.ts",
      "packages/provider/xai/src/transport.ts",
      "packages/provider/openai/src/transport.ts",
      "packages/provider/fireworks/src/transport.ts",
      "packages/provider/kie/src/transport.ts",
      "packages/provider/anthropic/src/transport.ts",
      "packages/provider/meta/src/transport.ts",
      "packages/provider/x/src/transport.ts",
      "packages/provider/google/src/transport.ts",
    ],
  },
];
