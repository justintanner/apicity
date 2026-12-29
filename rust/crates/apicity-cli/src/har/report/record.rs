//! What a report says of one endpoint, or of one variant of it. Port of
//! `har-report-record.ts`; every section has a module of its own.

use std::collections::HashSet;

use apicity_har::js::json::cmp_utf16;
use apicity_har::outcome::exchange_succeeded;
use serde::Serialize;
use serde_json::Value;

use crate::har::corpus::{Call, Outcome, Rows};
use crate::har::report::bodies::{bodies_of, body_member, Body};
use crate::har::report::defaults::{
    factory_defaults, schema_defaults, FactoryDefaults, SchemaDefaults,
};
use crate::har::report::drift::{response_drift, Drift};
use crate::har::report::errors::{failures, group_errors, ErrorGroup};
use crate::har::report::local::{local_failures, LocalFailures};
use crate::har::report::schema::{selected_schema, SchemaInfo, Selected, Variant};
use crate::har::report::too_loose::{too_loose, TooLoose};
use crate::har::report::too_strict::{too_strict, TooStrict};
use crate::har::report::volume::{volume, Volume};
use crate::har::values::request_body;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SchemaSummary {
    status: &'static str,
    variant_key: Option<&'static str>,
    option: Option<&'static str>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ProviderErrors {
    groups: Vec<ErrorGroup>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Defaults {
    schema_defaults: SchemaDefaults,
    factory_defaults: FactoryDefaults,
}

/// Captures good enough to become committed recordings.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Promotion {
    candidates: Vec<String>,
    committed_files: Option<usize>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EndpointRecord {
    pub provider: String,
    pub method: String,
    pub dot_path: String,
    pub variant: Option<Variant>,
    schema: SchemaSummary,
    pub volume: Volume,
    provider_errors: ProviderErrors,
    schema_too_loose: TooLoose,
    schema_too_strict: TooStrict,
    defaults: Defaults,
    response_drift: Drift,
    local_failures: LocalFailures,
    promotion: Promotion,
}

/// The variant a call asked for: what its first JSON request holds under
/// the key that tells variants apart, or else what its caller passed.
pub fn variant_of(call: &Call, info: &SchemaInfo) -> Option<Variant> {
    let key = info.variant_key?;
    let sent = call
        .primary
        .iter()
        .find_map(|sent| request_body(&sent.exchange.entry));
    let value = match &sent {
        Some(sent) => sent.get(key),
        None => call.meta.as_ref()?.get("input")?.get(key),
    };
    let value = value?.as_str()?.to_string();
    Some(Variant {
        key: key.to_string(),
        value,
    })
}

/// Why a part of the report has nothing to say, one reason for each kind
/// of thing it may lack.
struct Reasons {
    /// Requests cannot be held against the schema.
    unchecked: Option<&'static str>,
    /// What the schema names cannot be told.
    opaque: Option<&'static str>,
    /// Nothing is known of what callers passed.
    unannotated: Option<&'static str>,
}

fn reasons(calls: &[&Call], bodies: &[Body], info: &SchemaInfo, has_node: bool) -> Reasons {
    let no_bodies = bodies
        .is_empty()
        .then(|| match body_member(calls[0].endpoint) {
            Some(_) => "no annotated input",
            None => "no JSON request bodies",
        });
    let schema = no_bodies.or(info.reason());
    let is_annotated = calls.iter().any(|call| call.meta.is_some());
    Reasons {
        unchecked: schema,
        opaque: schema.or((!has_node).then_some("no schema option for this variant")),
        unannotated: (!is_annotated).then_some("no _apicity block"),
    }
}

/// Whether every exchange of a captured call worked, and there was one.
fn is_candidate(call: &Call) -> bool {
    let provider = &call.endpoint.provider;
    let mut entries: Vec<&Value> = call
        .primary
        .iter()
        .map(|sent| &sent.exchange.entry)
        .collect();
    entries.extend(&call.auxiliary);
    call.outcome == Outcome::Ok
        && !entries.is_empty()
        && entries
            .iter()
            .all(|entry| exchange_succeeded(provider, entry))
}

/// How many committed files hold a call of this variant that worked.
fn committed_files(baseline: &[&Call], info: &SchemaInfo, variant: Option<&Variant>) -> usize {
    let worked = |call: &Call| {
        let provider = &call.endpoint.provider;
        call.primary
            .iter()
            .any(|sent| exchange_succeeded(provider, &sent.exchange.entry))
    };
    let files: HashSet<&str> = baseline
        .iter()
        .filter(|call| variant_of(call, info).as_ref() == variant && worked(call))
        .map(|call| call.file.as_str())
        .collect();
    files.len()
}

fn promotion(
    captured: &[&Call],
    baseline: Option<&[&Call]>,
    info: &SchemaInfo,
    variant: Option<&Variant>,
) -> Promotion {
    let good = captured.iter().filter(|call| is_candidate(call));
    let mut candidates: Vec<String> = good.map(|call| call.file.clone()).collect();
    candidates.sort_by(|left, right| cmp_utf16(left, right));
    Promotion {
        candidates,
        committed_files: baseline.map(|baseline| committed_files(baseline, info, variant)),
    }
}

/// Report on calls that are of one endpoint and one variant. `baseline` are
/// the endpoint's committed calls, when there is a baseline.
pub fn record(calls: &[&Call], baseline: Option<&[&Call]>, rows: &Rows) -> EndpointRecord {
    let endpoint = calls[0].endpoint;
    let info = SchemaInfo::of(endpoint);
    let variant = variant_of(calls[0], &info);
    let Selected { node, .. } = selected_schema(&info, variant.as_ref());
    let captured: Vec<&Call> = calls
        .iter()
        .copied()
        .filter(|call| call.meta.is_some())
        .collect();
    let bodies = bodies_of(calls, &info, variant.as_ref());
    let failures = failures(calls);
    let Reasons {
        unchecked,
        opaque,
        unannotated,
    } = reasons(calls, &bodies, &info, node.is_some());
    EndpointRecord {
        provider: endpoint.provider.clone(),
        method: endpoint.method.clone(),
        dot_path: endpoint.dot_path.clone(),
        schema: SchemaSummary {
            status: info.status(),
            variant_key: info.variant_key,
            option: variant
                .as_ref()
                .map(|_| if node.is_some() { "selected" } else { "none" }),
        },
        volume: volume(calls, &captured, rows, unannotated),
        provider_errors: ProviderErrors {
            groups: group_errors(&failures),
        },
        schema_too_loose: too_loose(&failures, &bodies, unchecked),
        schema_too_strict: too_strict(&bodies, node, unchecked, unchecked.or(opaque)),
        defaults: Defaults {
            schema_defaults: schema_defaults(&bodies, node, opaque),
            factory_defaults: factory_defaults(&captured, unannotated),
        },
        response_drift: response_drift(calls, baseline),
        local_failures: local_failures(&captured, unannotated),
        promotion: promotion(&captured, baseline, &info, variant.as_ref()),
        variant,
    }
}
