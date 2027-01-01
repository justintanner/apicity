//! What the CLI says of an endpoint its spec has no request for. The spec
//! has one for every endpoint today; `migrate/infer.mjs` leaves out what it
//! cannot explain, such as a new endpoint of an unusual kind.

use crate::errors::{CliError, CliErrorCode};

/// The failure of calling such an endpoint. Raised before the pay gate is
/// asked, so no approval is spent on it.
pub fn endpoint_not_carried(endpoint: &apicity_core::EndpointSpec) -> CliError {
    CliError::new(
        CliErrorCode::SetupIncomplete,
        format!(
            "{} {} ({}) cannot be called by the Rust apicity build: its spec has no request \
             for this endpoint",
            endpoint.provider, endpoint.dot_path, endpoint.method
        ),
    )
    .with_hint("use the TypeScript CLI (@apicity/cli) for this endpoint")
}
