//! A real number for fal's dynamically priced endpoints (`fal-dynamic.ts`).
//!
//! `FAL_DYNAMIC_PRICING_ENDPOINTS` lists endpoints whose price cannot be
//! derived from the request: compute seconds, delivered output, or tokens
//! with no published constant. [`crate::compute::compute_estimate`] reports
//! those as `usd: 0` and names the call that would answer, which is honest
//! but not a number.
//!
//! The call it names is fal's `POST /v1/models/pricing/estimate`. That API
//! prices a quantity, never a request payload: a unit price times the billed
//! units the caller supplies (typically a finished call's
//! `x-fal-billable-units` header), or fal's historical average per call
//! times a number of calls. Without a quantity nothing is asked, except that
//! the H3 Max endpoints return their per-second floor from the tables.
//!
//! The network stays with the caller. This module never performs I/O and
//! knows nothing of fal's transport or credentials: it takes the estimator
//! as a closure and only knows the shape of an answer it can turn into a
//! [`CostEstimate`]. The TypeScript resolver is `async` only because it
//! awaits that injected call; the crate has no async runtime, so here the
//! closure is an ordinary one that returns the parsed response or the
//! failure's message, and a caller on an async runtime makes its request
//! before or inside it. The bundled cache reads the time through a clock the
//! caller passes in, where the TypeScript reads `Date.now()`.
//!
//! The pricing API lives on `api.fal.ai` and needs the admin key, not the
//! generation-scoped one.

use std::cmp::Ordering;
use std::collections::HashSet;
use std::sync::OnceLock;

use indexmap::IndexMap;
use serde_json::Value;

use crate::compute::compute_estimate;
use crate::error::CostError;
use crate::js::{self, JsonObject};
use crate::js_value::JsValue;
use crate::pricing::{self, PRICING_AS_OF};
use crate::types::{CostBreakdown, CostEstimate, CostHints, CostSource, Currency, EstimateRequest};

/// Endpoints that got local rates after first shipping on the dynamic list.
/// A caller with billed units from a finished request can still resolve
/// those units with fal.
const PREVIOUSLY_DYNAMIC: [&str; 7] = [
    "blackforestlabs/flux-3/edit-image",
    "blackforestlabs/flux-3/text-to-image",
    "bytedance/seedance-2.5/image-to-video",
    "bytedance/seedance-2.5/us/image-to-video",
    "kling/v4/image-to-image",
    "kling/v4/text-to-image",
    "kling/v4/video-to-video/edit",
];

/// fal's smallest accepted unit quantity.
const MIN_UNIT_QUANTITY: f64 = 0.000001;

/// The entries the bundled cache keeps when the caller sets no cap.
const DEFAULT_MAX_ENTRIES: f64 = 256.0;

fn dynamic_endpoints() -> &'static HashSet<&'static str> {
    static ENDPOINTS: OnceLock<HashSet<&'static str>> = OnceLock::new();
    ENDPOINTS.get_or_init(|| {
        pricing::required_constant("fal", "FAL_DYNAMIC_PRICING_ENDPOINTS")
            .as_array()
            .expect("FAL_DYNAMIC_PRICING_ENDPOINTS is a list")
            .iter()
            .filter_map(Value::as_str)
            .collect()
    })
}

/// Whether an endpoint is deliberately unpriced rather than unknown.
pub fn is_fal_dynamic_pricing_endpoint(endpoint: &str) -> bool {
    dynamic_endpoints().contains(endpoint)
}

/// Which of fal's two estimates is asked for.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum FalEstimateType {
    /// The endpoint's unit price times billed units.
    UnitPrice,
    /// fal's historical average per call times a number of calls.
    HistoricalApiPrice,
}

impl FalEstimateType {
    /// The name fal's API uses.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::UnitPrice => "unit_price",
            Self::HistoricalApiPrice => "historical_api_price",
        }
    }

    /// The field that carries the quantity in fal's request.
    fn quantity_field(self) -> &'static str {
        match self {
            Self::UnitPrice => "unit_quantity",
            Self::HistoricalApiPrice => "call_quantity",
        }
    }
}

/// What the estimator is asked: one quantity for one endpoint.
#[derive(Debug, Clone, PartialEq)]
pub struct FalEstimateRequest {
    pub estimate_type: FalEstimateType,
    pub endpoint: String,
    pub quantity: f64,
}

impl FalEstimateRequest {
    /// The body `POST /v1/models/pricing/estimate` takes for this request.
    pub fn to_json(&self) -> Value {
        let mut quantity = JsonObject::new();
        quantity.insert(
            self.estimate_type.quantity_field().to_string(),
            js::number_value(self.quantity),
        );
        let mut endpoints = JsonObject::new();
        endpoints.insert(self.endpoint.clone(), Value::Object(quantity));
        let mut body = JsonObject::new();
        body.insert(
            "estimate_type".to_string(),
            Value::String(self.estimate_type.as_str().to_string()),
        );
        body.insert("endpoints".to_string(), Value::Object(endpoints));
        Value::Object(body)
    }
}

/// fal's estimate response as it was parsed: `JsValue::from_json(&body)`.
///
/// It is kept as the value that arrived, not as a typed struct, because the
/// resolver's job includes an answer that is not what fal documents: a
/// missing or non-numeric `total_cost`, or a quote in another currency,
/// degrades to the local estimate with a warning. This module reads
/// `total_cost` and `currency` and nothing else.
pub type FalEstimateAnswer = JsValue;

/// A cache [`resolve_fal_dynamic_estimate`] can consult, supplied by the
/// caller.
///
/// It is an argument and not a store inside this crate: the crate is
/// otherwise stateless, and a built-in cache would make two unrelated callers
/// in one process share a store neither asked for. The caller owns the
/// policy; the resolver only reads and writes through these two methods.
pub trait FalEstimateCache {
    /// The cached answer for a key, or `None` for a miss.
    fn get(&mut self, key: &str) -> Option<FalEstimateAnswer>;

    /// Keep an answer under a key.
    fn set(&mut self, key: &str, value: FalEstimateAnswer);
}

/// Options for [`create_fal_estimate_cache`].
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct FalEstimateCacheOptions {
    /// How long an entry stays fresh, in milliseconds. Required, with no
    /// default: fal moves these rates on its own cadence, and how stale an
    /// advisory number may be is the caller's decision.
    pub ttl_ms: f64,
    /// Hard cap on retained entries; the oldest insert is evicted at the
    /// cap. `None` is 256. The key can include the payload, so an unbounded
    /// map in a long-lived process would grow without limit.
    pub max_entries: Option<f64>,
}

/// One kept answer and the time, in milliseconds, it stops being fresh.
struct CachedAnswer {
    value: FalEstimateAnswer,
    expires: f64,
}

/// A bounded in-memory [`FalEstimateCache`] whose entries expire.
///
/// Provided so callers need not write one, not because this policy suits
/// everybody: a caller with other needs passes its own cache. Eviction is
/// oldest-insert-first, which is enough for entries that expire anyway.
pub struct TtlFalEstimateCache<Clock: Fn() -> f64> {
    ttl_ms: f64,
    max_entries: f64,
    /// In insertion order; replacing an entry keeps its place.
    entries: IndexMap<String, CachedAnswer>,
    now_ms: Clock,
}

impl<Clock: Fn() -> f64> FalEstimateCache for TtlFalEstimateCache<Clock> {
    fn get(&mut self, key: &str) -> Option<FalEstimateAnswer> {
        let expires = self.entries.get(key)?.expires;
        if expires <= (self.now_ms)() {
            self.entries.shift_remove(key);
            return None;
        }
        self.entries.get(key).map(|hit| hit.value.clone())
    }

    fn set(&mut self, key: &str, value: FalEstimateAnswer) {
        let full = self.entries.len() as f64 >= self.max_entries;
        if full && !self.entries.contains_key(key) {
            self.entries.shift_remove_index(0);
        }
        let expires = (self.now_ms)() + self.ttl_ms;
        self.entries
            .insert(key.to_string(), CachedAnswer { value, expires });
    }
}

/// The current time in milliseconds since the Unix epoch, `Date.now()`: the
/// clock to pass to [`create_fal_estimate_cache`] outside of tests.
pub fn system_now_ms() -> f64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0.0, |elapsed| elapsed.as_millis() as f64)
}

/// Build the bundled cache. `now_ms` is the clock: milliseconds since the
/// Unix epoch, read once per hit and once per write.
///
/// An error is what the TypeScript throws for a `ttl_ms` or a `max_entries`
/// that is not a positive finite number.
pub fn create_fal_estimate_cache<Clock: Fn() -> f64>(
    options: FalEstimateCacheOptions,
    now_ms: Clock,
) -> Result<TtlFalEstimateCache<Clock>, CostError> {
    let ttl_ms = options.ttl_ms;
    if !ttl_ms.is_finite() || ttl_ms <= 0.0 {
        return Err(CostError::new(
            "createFalEstimateCache: ttlMs must be a positive number",
        ));
    }
    let max_entries = options.max_entries.unwrap_or(DEFAULT_MAX_ENTRIES);
    if !max_entries.is_finite() || max_entries <= 0.0 {
        return Err(CostError::new(
            "createFalEstimateCache: maxEntries must be a positive number",
        ));
    }
    Ok(TtlFalEstimateCache {
        ttl_ms,
        max_entries,
        entries: IndexMap::new(),
        now_ms,
    })
}

/// The order JavaScript's default `sort` gives strings: by UTF-16 code unit.
fn utf16_order(left: &str, right: &str) -> Ordering {
    left.encode_utf16().cmp(right.encode_utf16())
}

fn canonical_record(record: &JsonObject) -> String {
    let mut keys: Vec<&String> = record.keys().collect();
    keys.sort_by(|left, right| utf16_order(left, right));
    let members: Vec<String> = keys
        .into_iter()
        .map(|key| {
            format!(
                "{}:{}",
                js::json_stringify(&Value::String(key.clone())),
                canonical(&record[key.as_str()])
            )
        })
        .collect();
    format!("{{{}}}", members.join(","))
}

/// One fixed text for a JSON value: object keys sorted, nothing else moved.
fn canonical(value: &Value) -> String {
    match value {
        Value::Array(items) => {
            let items: Vec<String> = items.iter().map(canonical).collect();
            format!("[{}]", items.join(","))
        }
        Value::Object(record) => canonical_record(record),
        primitive => js::json_stringify(primitive),
    }
}

/// A payload-sensitive cache key: the endpoint plus a canonical form of the
/// payload, for a caller whose `key_for` wants one.
///
/// It is not the resolver's default. fal's answer depends on the endpoint,
/// the estimate type and the quantity, never on the payload, so the default
/// key is exactly those three; whatever `key_for` returns gets the estimate
/// type and quantity appended, so a cached answer is never served for
/// another quantity. Object keys are sorted so key order in the payload does
/// not fragment the cache.
pub fn fal_estimate_cache_key(endpoint: &str, payload: &JsonObject) -> String {
    format!("{endpoint}\u{0}{}", canonical_record(payload))
}

/// Names a lookup in the cache from the endpoint and the payload.
pub type CacheKeyPrefix<'a> = &'a dyn Fn(&str, &JsonObject) -> String;

/// Options for [`resolve_fal_dynamic_estimate`].
#[derive(Default)]
pub struct ResolveFalDynamicEstimateOptions<'a> {
    /// Cost-only hints, forwarded to the local path.
    pub hints: Option<&'a CostHints>,
    /// Billed units to price with fal's unit price, in the endpoint's own
    /// unit: seconds, megapixels, images or 1000-token units, for example a
    /// finished call's `x-fal-billable-units` header. Finite and at least
    /// 0.000001, as fal requires, except exactly 0: fal billed nothing, and
    /// the result is 0 USD with a `zero_reason` and no request. A positive
    /// quantity is that exact quantity priced, with no warning, and it wins
    /// over an H3 Max per-second floor. Exclusive with `call_quantity`.
    pub unit_quantity: Option<f64>,
    /// Calls to price with fal's historical average per call. A whole number
    /// of at least 1. The average comes from fal's past usage of the
    /// endpoint, not from this request, so the answer always carries a
    /// warning that it ignores the payload. Exclusive with `unit_quantity`.
    /// On an H3 Max endpoint whose payload or duration hint fixes the
    /// per-second floor, this is ignored and the floor is returned.
    pub call_quantity: Option<f64>,
    /// Optional cache; `None` means every priced lookup reaches the
    /// estimator.
    pub cache: Option<&'a mut dyn FalEstimateCache>,
    /// Prefix for the cache key, replacing the endpoint. The estimate type
    /// and quantity are always appended.
    pub key_for: Option<CacheKeyPrefix<'a>>,
}

/// The estimate to ask fal for, and the quantity it prices.
struct FalEstimateBasis {
    estimate_type: FalEstimateType,
    quantity: f64,
}

/// Which estimate the caller asked for, or why none can be asked.
enum BasisChoice {
    Ask(FalEstimateBasis),
    /// An unusable request for a quantity, in words. No call is made.
    Refused(String),
    /// Neither quantity was given: no remote call, by design.
    NotAsked,
}

fn unit_basis(endpoint: &str, quantity: f64) -> BasisChoice {
    if quantity.is_finite() && quantity >= MIN_UNIT_QUANTITY {
        return BasisChoice::Ask(FalEstimateBasis {
            estimate_type: FalEstimateType::UnitPrice,
            quantity,
        });
    }
    BasisChoice::Refused(format!(
        "fal pricing estimate for '{endpoint}' not requested: unitQuantity {} must be a finite number of at least 0.000001",
        js::number_to_string(quantity)
    ))
}

fn call_basis(endpoint: &str, quantity: f64) -> BasisChoice {
    if js::is_integer(quantity) && quantity >= 1.0 {
        return BasisChoice::Ask(FalEstimateBasis {
            estimate_type: FalEstimateType::HistoricalApiPrice,
            quantity,
        });
    }
    BasisChoice::Refused(format!(
        "fal pricing estimate for '{endpoint}' not requested: callQuantity {} must be an integer of at least 1",
        js::number_to_string(quantity)
    ))
}

fn pick_basis(
    endpoint: &str,
    unit_quantity: Option<f64>,
    call_quantity: Option<f64>,
) -> BasisChoice {
    match (unit_quantity, call_quantity) {
        (Some(_), Some(_)) => BasisChoice::Refused(format!(
            "fal pricing estimate for '{endpoint}' not requested: pass unitQuantity or callQuantity, not both"
        )),
        (Some(quantity), None) => unit_basis(endpoint, quantity),
        (None, Some(quantity)) => call_basis(endpoint, quantity),
        (None, None) => BasisChoice::NotAsked,
    }
}

/// The local estimate with one more warning. A warned estimate always has a
/// date: the tables' own when the estimate had none.
fn with_warning(estimate: CostEstimate, warning: String) -> CostEstimate {
    let mut warnings = estimate.warnings;
    warnings.push(warning);
    CostEstimate {
        rate_as_of: estimate
            .rate_as_of
            .or_else(|| Some(PRICING_AS_OF.to_string())),
        warnings,
        ..estimate
    }
}

/// Drop a local floor so a refusal cannot quote it.
fn without_floor(estimate: CostEstimate) -> CostEstimate {
    CostEstimate {
        usd: 0.0,
        breakdown: CostBreakdown::default(),
        warnings: Vec::new(),
        ..estimate
    }
}

/// `x-fal-billable-units: 0` is a call fal billed nothing for.
fn nothing_billed(endpoint: &str) -> CostEstimate {
    CostEstimate {
        usd: 0.0,
        currency: Currency::Usd,
        source: CostSource::Free,
        breakdown: CostBreakdown::default(),
        rate_as_of: None,
        warnings: Vec::new(),
        notes: None,
        zero_reason: Some(format!(
            "unitQuantity is 0: x-fal-billable-units for '{endpoint}' reported no billed units, so the call is 0 USD"
        )),
    }
}

/// A remote answer as an estimate, and whether it is worth caching.
struct Resolved {
    estimate: CostEstimate,
    usable: bool,
}

fn degraded(local: CostEstimate, warning: String) -> Resolved {
    Resolved {
        estimate: with_warning(local, warning),
        usable: false,
    }
}

/// The currency the answer quotes when it is not US dollars. An answer with
/// no currency is taken as dollars. The error is JavaScript's, for a
/// `currency` that is set and is not text.
fn foreign_currency(answer: &FalEstimateAnswer) -> Result<Option<&str>, CostError> {
    let currency = answer.get("currency");
    if !currency.truthy() {
        return Ok(None);
    }
    let Some(code) = currency.as_str() else {
        return Err(CostError::new(
            "answer.currency.toUpperCase is not a function",
        ));
    };
    Ok((code.to_uppercase() != "USD").then_some(code))
}

fn remote_estimate(total_cost: f64, endpoint: &str, basis: &FalEstimateBasis) -> CostEstimate {
    let warnings = match basis.estimate_type {
        FalEstimateType::HistoricalApiPrice => vec![format!(
            "fal pricing estimate for '{endpoint}' is fal's historical average per call x {}; it ignores this request's payload",
            js::number_to_string(basis.quantity)
        )],
        FalEstimateType::UnitPrice => Vec::new(),
    };
    CostEstimate {
        usd: total_cost,
        currency: Currency::Usd,
        source: CostSource::PerUnitTable,
        breakdown: CostBreakdown::default(),
        // The remote answer is priced as of now, not as of a table pull.
        rate_as_of: None,
        warnings,
        notes: None,
        zero_reason: None,
    }
}

/// Convert a remote answer into an estimate, or degrade to the local one.
fn from_answer(
    answer: &FalEstimateAnswer,
    endpoint: &str,
    local: CostEstimate,
    basis: &FalEstimateBasis,
) -> Result<Resolved, CostError> {
    let total_cost = answer
        .get("total_cost")
        .as_number()
        .filter(|total| total.is_finite());
    let Some(total_cost) = total_cost else {
        return Ok(degraded(
            local,
            format!("fal pricing estimate for '{endpoint}' returned no usable total_cost"),
        ));
    };
    if let Some(code) = foreign_currency(answer)? {
        return Ok(degraded(
            local,
            format!("fal pricing estimate for '{endpoint}' quoted {code}, not USD"),
        ));
    }
    Ok(Resolved {
        estimate: remote_estimate(total_cost, endpoint, basis),
        usable: true,
    })
}

/// The local estimate of a fal endpoint, from the bundled tables.
fn local_estimate(
    endpoint: &str,
    payload: &JsonObject,
    hints: Option<&CostHints>,
) -> Result<CostEstimate, CostError> {
    compute_estimate(&EstimateRequest {
        provider: "fal".to_string(),
        payload: payload.clone(),
        endpoint: Some(endpoint.to_string()),
        base_url: None,
        cost_hints: hints.cloned(),
    })
}

/// The cache key of one lookup. fal's answer depends on the endpoint, the
/// estimate type and the quantity, never on the payload; the type and the
/// quantity are always part of the key.
fn cache_key(
    endpoint: &str,
    payload: &JsonObject,
    basis: &FalEstimateBasis,
    key_for: Option<CacheKeyPrefix<'_>>,
) -> String {
    let prefix = key_for.map_or_else(
        || endpoint.to_string(),
        |key_for| key_for(endpoint, payload),
    );
    format!(
        "{prefix}\u{0}{}\u{0}{}",
        basis.estimate_type.as_str(),
        js::number_to_string(basis.quantity)
    )
}

/// Ask fal, through the cache when there is one, and convert the answer.
fn ask_fal(
    endpoint: &str,
    payload: &JsonObject,
    local: CostEstimate,
    basis: FalEstimateBasis,
    estimate: impl FnOnce(&FalEstimateRequest) -> Result<FalEstimateAnswer, String>,
    options: ResolveFalDynamicEstimateOptions<'_>,
) -> Result<CostEstimate, CostError> {
    let mut cache = options.cache;
    let key = cache
        .is_some()
        .then(|| cache_key(endpoint, payload, &basis, options.key_for));
    if let (Some(cache), Some(key)) = (cache.as_deref_mut(), key.as_deref()) {
        // Anything falsy a cache hands back is a miss, as in the TypeScript.
        if let Some(cached) = cache.get(key).filter(JsValue::truthy) {
            return Ok(from_answer(&cached, endpoint, local, &basis)?.estimate);
        }
    }
    let request = FalEstimateRequest {
        estimate_type: basis.estimate_type,
        endpoint: endpoint.to_string(),
        quantity: basis.quantity,
    };
    let answer = match estimate(&request) {
        Ok(answer) => answer,
        Err(message) => {
            return Ok(with_warning(
                local,
                format!("fal pricing estimate failed for '{endpoint}': {message}"),
            ));
        }
    };
    let resolved = from_answer(&answer, endpoint, local, &basis)?;
    // Cache only a usable answer. A failure, a missing total or a non-USD
    // quote all degrade to the local warning, and pinning that for the TTL
    // would turn a blip into minutes of silently unpriced estimates.
    if let (Some(cache), Some(key), true) = (cache, key.as_deref(), resolved.usable) {
        cache.set(key, answer);
    }
    Ok(resolved.estimate)
}

/// Resolve a fal estimate, using the remote pricing API only where the local
/// table deliberately has no rate.
///
/// Statically priced endpoints never reach the estimator: they fall through
/// to `compute_estimate` unchanged, so wiring this in does not turn every
/// estimate into a request.
///
/// A dynamic endpoint reaches fal only with a positive `unit_quantity`,
/// which prices those billed units exactly, or with a `call_quantity`, which
/// asks for fal's historical average per call and says in a warning that it
/// ignores the payload. When the local estimate is an H3 Max per-second
/// floor (`usd > 0`; a dynamic local estimate is otherwise always 0), a
/// missing quantity or any `call_quantity` returns that floor and does not
/// call. `unit_quantity` of exactly 0 is 0 USD with a `zero_reason` and no
/// call, floor or not. With neither quantity and no floor, nothing is called
/// and the local `usd: 0` comes back with a warning naming both options. An
/// unusable quantity is a refusal with no call, and does not return a floor.
///
/// A failed or malformed remote answer degrades to the local estimate,
/// `usd: 0` plus a warning naming the call, and is not an error: an estimate
/// is advisory, and a caller's cost preview should not fail because a
/// pricing lookup timed out. Only usable answers are cached.
///
/// `estimate` is fal's estimator: it gets the request to make and returns
/// the parsed response, or the failure's message. An error from this
/// function is what the TypeScript throws: a pricing rule that tripped over
/// the payload, or an answer whose `currency` is set and is not text.
pub fn resolve_fal_dynamic_estimate(
    endpoint: &str,
    payload: &JsonObject,
    estimate: impl FnOnce(&FalEstimateRequest) -> Result<FalEstimateAnswer, String>,
    options: ResolveFalDynamicEstimateOptions<'_>,
) -> Result<CostEstimate, CostError> {
    if !is_fal_dynamic_pricing_endpoint(endpoint) && !PREVIOUSLY_DYNAMIC.contains(&endpoint) {
        return local_estimate(endpoint, payload, options.hints);
    }
    // -0 is 0 here too. A call quantity beside it stays the "not both"
    // refusal below.
    if options.unit_quantity == Some(0.0) && options.call_quantity.is_none() {
        return Ok(nothing_billed(endpoint));
    }
    let local = local_estimate(endpoint, payload, options.hints)?;
    // A positive local figure is the H3 Max floor. A historical average, or
    // no quantity at all, must not replace it or call fal. A positive unit
    // quantity still goes on: billed units can include the surcharge the
    // floor leaves out. An unusable quantity must not come back beside it.
    let has_floor = local.usd > 0.0;
    match pick_basis(endpoint, options.unit_quantity, options.call_quantity) {
        BasisChoice::Refused(reason) if has_floor => Ok(with_warning(without_floor(local), reason)),
        BasisChoice::Refused(reason) => Ok(with_warning(local, reason)),
        BasisChoice::NotAsked if has_floor => Ok(local),
        BasisChoice::NotAsked => Ok(with_warning(
            local,
            format!(
                "fal pricing estimate for '{endpoint}' not requested: pass options.unitQuantity (the billed units, e.g. a finished call's x-fal-billable-units header) for an exact number, or options.callQuantity for fal's historical average per call, which ignores the payload"
            ),
        )),
        BasisChoice::Ask(basis)
            if has_floor && basis.estimate_type == FalEstimateType::HistoricalApiPrice =>
        {
            Ok(local)
        }
        BasisChoice::Ask(basis) => ask_fal(endpoint, payload, local, basis, estimate, options),
    }
}
