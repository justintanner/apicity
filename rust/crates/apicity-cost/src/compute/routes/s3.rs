//! S3: one request, priced for us-east-1 in the storage class the operation
//! implies. Storage, egress and other regions are out of scope, and every
//! answer says so.

use crate::compute::common::{failed, is_text};
use crate::compute::per_unit::{evaluate_per_unit, PerUnitKey};
use crate::error::CostError;
use crate::pricing::required_constant;
use crate::types::{CostEstimate, CostSource, EstimateRequest};

pub(super) fn estimate(request: &EstimateRequest) -> Result<CostEstimate, CostError> {
    let payload = &request.payload;
    let endpoint = request.endpoint.as_deref();
    let express = endpoint == Some("express-rename");
    let storage_class = if express {
        "EXPRESS_ONEZONE"
    } else {
        "STANDARD"
    };
    let mut warnings: Vec<String> = Vec::new();
    let region = payload.get("region");
    if region.is_some() && !is_text(region, "us-east-1") {
        warnings.push("s3: region is not priced; only us-east-1 is bundled".to_string());
    }
    let requested_class = payload.get("storageClass");
    if requested_class.is_some() && !is_text(requested_class, storage_class) {
        warnings.push(format!(
            "s3: storageClass is not priced for this request; only {storage_class} is bundled"
        ));
    }
    let mut estimate = if warnings.is_empty() {
        evaluate_per_unit(
            "s3",
            payload,
            PerUnitKey::Endpoint(endpoint),
            request.cost_hints.as_ref(),
        )?
    } else {
        failed(CostSource::PerUnitTable, warnings)
    };
    let exclusions = required_constant("s3", "S3_EXCLUSIONS")
        .as_str()
        .unwrap_or_default();
    estimate.warnings.push(exclusions.to_string());
    let class_name = if express {
        "S3 Express One Zone"
    } else {
        "S3 Standard"
    };
    estimate.notes = Some(vec![format!(
        "S3 request baseline: us-east-1, {class_name}; one request."
    )]);
    Ok(estimate)
}
