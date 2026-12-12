import { asString, hintSeconds } from "./helpers";
import type { ModelPricing } from "./types";

// Agnes AI international list prices, read 2026-12-12 from the pricing page
// and the model page. Agnes Video 3.0 Preview bills output seconds x
// USD 0.08 at 1080P, its only resolution ("A 5-second video has a
// list-price cost of $0.40"). Agent Plan usage converts the same list price
// into Credits (6,600 Credits = USD 1) before any plan discount.
//
// `seconds` is a whole-number string on the wire ("5"). The docs publish no
// default for this model, so an absent `seconds` prices only from
// costHints.durationSeconds and otherwise fails closed.
const WHOLE_SECONDS = /^[1-9]\d*$/;

function outputSeconds(
  payload: Record<string, unknown>,
  hints?: Parameters<typeof hintSeconds>[0]
): number | undefined {
  const seconds = asString(payload.seconds);
  if (seconds !== undefined)
    return WHOLE_SECONDS.test(seconds) ? Number(seconds) : undefined;
  return hintSeconds(hints);
}

export const agnes: Record<string, ModelPricing> = {
  "agnes-video-3.0-preview": {
    kind: "perUnit",
    unit: "seconds",
    units: outputSeconds,
    select: [
      {
        name: "size",
        pick: (p) => (p.size === undefined ? "1080P" : asString(p.size)),
        required: true,
      },
    ],
    rates: { "1080P": 0.08 },
    source: {
      url: "https://wiki.agnes-ai.com/en/docs/pricing",
      asOf: "2026-12-12",
    },
  },
};
