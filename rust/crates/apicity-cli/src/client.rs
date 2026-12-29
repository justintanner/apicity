//! The HTTP client of this build: the transport's own, trusting whom
//! [`Trust`] trusts.

use std::sync::Arc;
use std::time::Duration;

use apicity_transport::{agent_builder, Transport};

use crate::trust::Trust;

fn builder() -> ureq::AgentBuilder {
    agent_builder().tls_connector(Arc::new(Trust))
}

/// What carries an endpoint call.
pub fn transport() -> Transport {
    Transport::with_agent(builder().build())
}

/// A client for a download, which gives up after `silence` without progress.
pub fn downloader(silence: Duration) -> ureq::Agent {
    builder()
        .timeout_connect(silence)
        .timeout_read(silence)
        .build()
}
