//! The HTTP client underneath: the limits of Node's `fetch`, and no redirect
//! followed on its own. And whom a connection trusts.

use std::sync::{Arc, OnceLock};
use std::time::Duration;

use ureq::rustls::crypto::ring;
use ureq::rustls::version::{TLS12, TLS13};
use ureq::rustls::{ClientConfig, RootCertStore};

/// Node's `fetch` gives a connection ten seconds to open and an answer five
/// minutes to start or to continue.
const CONNECT_TIMEOUT: Duration = Duration::from_secs(10);
const SILENCE_TIMEOUT: Duration = Duration::from_secs(300);

/// A client that behaves like Node's `fetch` where a caller can tell. Give it
/// a TLS connector, a proxy or other limits before it is built, but leave
/// redirects off: [`crate::follow`] asks for one answer at a time.
pub fn agent_builder() -> ureq::AgentBuilder {
    ureq::AgentBuilder::new()
        .timeout_connect(CONNECT_TIMEOUT)
        .timeout_read(SILENCE_TIMEOUT)
        .redirects(0)
}

/// The encryption of a socket whose caller names none: the certificate
/// authorities and the algorithms that `ureq` uses.
pub(crate) fn default_trust() -> Arc<ClientConfig> {
    static TRUST: OnceLock<Arc<ClientConfig>> = OnceLock::new();
    let make = || {
        let roots = RootCertStore {
            roots: webpki_roots::TLS_SERVER_ROOTS.to_vec(),
        };
        // Deprecated for a lack of post-quantum algorithms, but it is the one
        // `ureq` 2 brings and uses itself.
        #[allow(deprecated)]
        let provider = ring::default_provider();
        let config = ClientConfig::builder_with_provider(provider.into())
            .with_protocol_versions(&[&TLS12, &TLS13])
            .expect("ring speaks both versions")
            .with_root_certificates(roots)
            .with_no_client_auth();
        Arc::new(config)
    };
    Arc::clone(TRUST.get_or_init(make))
}
