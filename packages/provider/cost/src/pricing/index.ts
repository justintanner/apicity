// Single source of truth for bundled pricing rates. Each provider lives in
// its own file under pricing/ — adding or updating a model means editing
// exactly one file.
//
// Refresh procedure: re-fetch the upstream pricing page named in the
// affected entry's `source.url`, update the rate, and set `source.asOf` to
// that date. Every row carries its own; PRICING_AS_OF dates the estimates that
// have no row to cite, such as an unknown model.
//
// fal rates are bundled here like every other provider. @apicity/fal does
// expose upstream pricing endpoints (`fal.v1.models.pricing()` and
// `fal.v1.models.pricing.estimate()`), but computeEstimate never calls them —
// it is a dependency-free local lookup with no network access at all, so fal
// resolves against the bundled table in pricing/fal.ts keyed by endpoint id.

import { agnes } from "./agnes";
import { alibaba } from "./alibaba";
import { anthropic } from "./anthropic";
import { bach } from "./bach";
import { elevenlabs } from "./elevenlabs";
import { fal } from "./fal";
import { fireworks } from "./fireworks";
import { google } from "./google";
import { googleflow } from "./googleflow";
import { kie } from "./kie";
import { kimicoding } from "./kimicoding";
import { machgen } from "./machgen";
import { nunchux } from "./nunchux";
import { openai } from "./openai";
import { wavespeed } from "./wavespeed";
import { s3 } from "./s3";
import { x } from "./x";
import { zaicoding } from "./zaicoding";
import { quo } from "./quo";
import { xai } from "./xai";

export const PRICING_AS_OF = "2026-04-30";

export const PRICING = {
  agnes,
  alibaba,
  anthropic,
  bach,
  elevenlabs,
  fal,
  fireworks,
  google,
  googleflow,
  kie,
  kimicoding,
  zaicoding,
  quo,
  machgen,
  nunchux,
  openai,
  wavespeed,
  s3,
  x,
  xai,
} as const;

export type PricedProviderId = keyof typeof PRICING;

export type {
  CostUnit,
  ModalityRate,
  ModelPricing,
  PerUnitPricing,
  RateSource,
  TokenPricing,
  TokenRate,
} from "./types";
