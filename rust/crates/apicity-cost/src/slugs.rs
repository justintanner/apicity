//! Compact slugs and display names for priced models.
//!
//! A slug marks a model's local price tier in asset names and telemetry; a
//! display name is what a UI shows. Both tables are keyed by provider and
//! then by the upstream model id.

use std::sync::OnceLock;

use indexmap::IndexMap;

use crate::data;
use crate::error::CostError;
use crate::pricing::is_object_prototype_key;

/// Provider, then model id, then the slug or the name.
pub type NameTable = IndexMap<String, IndexMap<String, String>>;

/// `MODEL_SLUGS`: the slug of every priced model.
pub fn model_slugs() -> &'static NameTable {
    static TABLE: OnceLock<NameTable> = OnceLock::new();
    TABLE.get_or_init(|| data::parse("slugs.json"))
}

/// `MODEL_DISPLAY`: the display name of every model that has one.
pub fn model_display_names() -> &'static NameTable {
    static TABLE: OnceLock<NameTable> = OnceLock::new();
    TABLE.get_or_init(|| data::parse("display.json"))
}

/// What JavaScript throws for `undefined[model]`: the provider has no table.
fn unknown_provider(model: &str) -> CostError {
    CostError::type_error(format!(
        "Cannot read properties of undefined (reading '{model}')"
    ))
}

fn unregistered(what: &str, provider: &str, model: &str) -> CostError {
    CostError::new(format!(
        "No {what} registered for {provider}/{model} \u{2014} add it to packages/provider/cost/src/slugs.ts"
    ))
}

/// What JavaScript throws for a provider named after a member every object
/// inherits. The table lookup finds that member, and the model is then read
/// from it: a function refuses two names, and has none of the others.
fn no_model_in_member(what: &str, provider: &str, model: &str) -> CostError {
    if provider != "__proto__" && matches!(model, "arguments" | "caller") {
        return CostError::type_error(
            "'caller', 'callee', and 'arguments' properties may not be accessed on strict mode \
             functions or the arguments objects for calls to them",
        );
    }
    unregistered(what, provider, model)
}

fn lookup(
    table: &'static NameTable,
    what: &str,
    provider: &str,
    model: &str,
) -> Result<&'static str, CostError> {
    match table.get(provider) {
        Some(models) => models
            .get(model)
            .filter(|name| !name.is_empty())
            .map(String::as_str)
            .ok_or_else(|| unregistered(what, provider, model)),
        None if is_object_prototype_key(provider) => Err(no_model_in_member(what, provider, model)),
        None => Err(unknown_provider(model)),
    }
}

/// The compact slug of a provider's model. An unknown model is an error:
/// a slug is written into names, where a silent fallback would drift.
pub fn model_slug(provider: &str, model: &str) -> Result<&'static str, CostError> {
    lookup(model_slugs(), "slug", provider, model)
}

/// The display name of a provider's model. An unknown model is an error.
pub fn model_display(provider: &str, model: &str) -> Result<&'static str, CostError> {
    lookup(model_display_names(), "display name", provider, model)
}
