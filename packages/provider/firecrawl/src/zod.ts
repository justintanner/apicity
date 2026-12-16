import { z } from "zod";

// One Alexandria call. `options` passes through to the provider tool, whose
// contract (from Find Tools or the provider's OpenAPI) defines its fields.
export const FirecrawlAlexandriaCallSchema = z.object({
  provider: z
    .string()
    .min(1)
    .max(200)
    .describe(
      "Catalogued provider, e.g. `hirebase`. `firecrawl` with capability `find-tools` browses the catalogue for free."
    ),
  capability: z
    .string()
    .min(1)
    .max(200)
    .describe(
      "Provider-relative capability, e.g. `jobs/search`, `jobs/get` or `companies/search`."
    ),
  options: z
    .record(z.string(), z.unknown())
    .optional()
    .describe(
      "Capability options as its contract defines them. Hirebase `jobs/search` takes filters such as `job_titles`, `keywords`, `company_domain`, `location_types`, `geo_locations`, `job_types` and `days_ago`, plus `page` and `limit` (1 to 100, default 10), and bills 2 credits per job returned; an empty page bills nothing."
    ),
});

// The Alexandria form of POST /v2/scrape. Only `timeout`, `origin` and
// `integration` may sit beside `alexandria`; `url`, `formats` and the other
// scrape options answer 400. A batch of 21 calls answered 400 on 2026-12-16.
export const FirecrawlV2ScrapeRequestSchema = z.object({
  alexandria: z
    .union([
      FirecrawlAlexandriaCallSchema,
      z.array(FirecrawlAlexandriaCallSchema).min(1).max(20),
    ])
    .describe(
      "One Alexandria call, or a batch of 1 to 20 answered in request order. Each call bills its tool's listed credits."
    ),
  timeout: z
    .number()
    .int()
    .min(1000)
    .max(300000)
    .optional()
    .describe("Request timeout in milliseconds; Firecrawl defaults to 60000."),
  origin: z.string().optional().describe("Origin label for the request."),
  integration: z
    .string()
    .optional()
    .describe("Integration identifier for the request."),
});
