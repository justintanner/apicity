//! Polymarket's signed CLOB endpoints, and the public ones whose query the
//! spec cannot describe.
//!
//! A signature depends on the caller's key, clock or random bytes, which a
//! declarative binding has no words for. The driver keeps to the TypeScript
//! provider statement by statement, because the golden vectors compare whole
//! requests, signature included:
//!
//! - `table` names every endpoint that is one request, with the function
//!   that builds it; `place_order` is the one call that is three;
//! - `request` puts a request together: `l2` signs it with an HMAC over
//!   the time, method, path and body, and `l1` passes on what the
//!   caller's wallet has signed;
//! - `order` builds an order from a price and a size, which `amounts`
//!   rounds to what the exchange takes; `typed_data` checks it as viem
//!   does and signs it, with the hashes of `eip712` and the key of
//!   `signer`;
//! - `reply` reads an answer, and `errors` builds every error;
//! - `js`, `number`, `bigint`, `address`, `url`, `query`,
//!   `headers` and `zod` are the rules of JavaScript, viem, `fetch` and
//!   zod the rest leans on, and `options` reads the factory's options.
//!
//! Nothing here reads a clock or a source of randomness. Both come with the
//! call, and an order is refused without them.

mod address;
mod amounts;
mod bigint;
mod eip712;
mod errors;
mod headers;
mod js;
mod l1;
mod l2;
mod number;
mod options;
mod order;
mod place_order;
mod query;
pub(crate) mod reply;
mod request;
mod signer;
mod table;
#[cfg(test)]
mod testing;
mod typed_data;
mod zod;

use crate::call::Driver;
use crate::spec::EndpointSpec;

use place_order::PlaceOrder;

static PLACE_ORDER: PlaceOrder = PlaceOrder;

/// The driver for one endpoint of this transport.
pub fn driver(endpoint: &EndpointSpec) -> Option<&'static dyn Driver> {
    if endpoint.dot_path == "clob.placeOrder" {
        return Some(&PLACE_ORDER);
    }
    let operation = table::find(&endpoint.method, &endpoint.dot_path)?;
    Some(operation)
}
