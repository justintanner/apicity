//! Whom an HTTPS connection trusts.
//!
//! `ureq` brings the certificate authorities Node brings. Node also takes the
//! ones in the file `NODE_EXTRA_CA_CERTS` names, and a company that inspects
//! its traffic has everybody set that. Without it none of their calls would
//! get through, so it counts here too.

use std::sync::{Arc, OnceLock};
use std::{env, fs, io};

use ureq::rustls::crypto::ring;
use ureq::rustls::pki_types::pem::PemObject;
use ureq::rustls::pki_types::CertificateDer;
use ureq::rustls::version::{TLS12, TLS13};
use ureq::rustls::{ClientConfig, RootCertStore};
use ureq::{ReadWrite, TlsConnector};

const VARIABLE: &str = "NODE_EXTRA_CA_CERTS";

/// A failed read in the words of OpenSSL, which reads the file for Node.
fn read_failure(error: &io::Error) -> String {
    let text = error.to_string();
    let reason = text.split(" (os error").next().unwrap_or_default();
    format!(
        "error:8{:07X}:system library::{reason}",
        error.raw_os_error().unwrap_or_default()
    )
}

/// Trust the certificates in this file, up to the first that is broken. Text
/// between them does not matter, and a file without any is no failure, nor is
/// a folder.
fn trust_file(store: &mut RootCertStore, path: &str) -> Result<(), String> {
    let pem = match fs::read(path) {
        Err(error) if error.kind() == io::ErrorKind::IsADirectory => Vec::new(),
        #[cfg(windows)]
        Err(error)
            if error.kind() == io::ErrorKind::PermissionDenied
                && apicity_node::fs::is_directory(path) =>
        {
            Vec::new()
        }
        read => read.map_err(|error| read_failure(&error))?,
    };
    for certificate in CertificateDer::pem_slice_iter(&pem) {
        let certificate = certificate.map_err(|error| error.to_string())?;
        store.add(certificate).map_err(|error| error.to_string())?;
    }
    Ok(())
}

fn client_config() -> Arc<ClientConfig> {
    let mut store = RootCertStore {
        roots: webpki_roots::TLS_SERVER_ROOTS.to_vec(),
    };
    let named = env::var(VARIABLE).ok().filter(|path| !path.is_empty());
    if let Some(path) = named {
        if let Err(reason) = trust_file(&mut store, &path) {
            eprintln!("Warning: Ignoring extra certs from `{path}`, load failed: {reason}");
        }
    }
    // Deprecated for a lack of post-quantum algorithms, but it is the one
    // `ureq` 2 brings and uses itself.
    #[allow(deprecated)]
    let provider = ring::default_provider();
    let config = ClientConfig::builder_with_provider(provider.into())
        .with_protocol_versions(&[&TLS12, &TLS13])
        .expect("ring speaks both versions")
        .with_root_certificates(store)
        .with_no_client_auth();
    Arc::new(config)
}

/// Opens HTTPS connections. The first one reads the certificates, so nothing
/// else pays for them.
pub struct Trust;

impl TlsConnector for Trust {
    fn connect(
        &self,
        host: &str,
        stream: Box<dyn ReadWrite>,
    ) -> Result<Box<dyn ReadWrite>, ureq::Error> {
        static CONFIG: OnceLock<Arc<ClientConfig>> = OnceLock::new();
        CONFIG.get_or_init(client_config).connect(host, stream)
    }
}
