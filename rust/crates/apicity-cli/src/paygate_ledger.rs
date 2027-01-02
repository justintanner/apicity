//! The on-disk ledger of spent one-time passwords.
//!
//! One marker file per spent password, named by the SHA-256 of its `jti` so
//! a token's own text can never choose a path. A marker is created with
//! exclusive-create, which is what stops two calls racing on one password.
//! Port of `paygate-ledger.ts`.

use std::fs;
use std::io::Write;
use std::path::Path;

use apicity_core::node_base64::decode_lenient;
use apicity_core::paygate::{replayed, GateKey, PayGateError, ReplayStore};
use serde_json::{Number, Value};
use sha2::{Digest, Sha256};

use crate::json_text::js_number;
use crate::jstext::node_join;
use crate::v8_json;
use apicity_node::fs::{
    can_access, make_directories_io, open_create_new, set_mode_io, EXECUTABLE, READABLE, WRITABLE,
};

const DEFAULT_OTP_TTL_SECONDS: i64 = 600;
const MARKER_EXT: &str = ".consumed";

/// The marker file of one `jti`: its SHA-256 in hex, plus `.consumed`.
pub fn ledger_marker_name(jti: &str) -> String {
    format!(
        "{}{MARKER_EXT}",
        hex::encode(Sha256::digest(jti.as_bytes()))
    )
}

/// The `exp` a one-time password claims, read without checking anything
/// else, so a spent marker can record when it may be pruned. The signature
/// is checked before any marker is written.
pub fn read_otp_expiry_seconds(otp: Option<&str>) -> Option<Number> {
    let otp = otp.filter(|otp| !otp.is_empty())?;
    let parts: Vec<&str> = otp.split('.').collect();
    if parts.len() != 2 || parts[0].is_empty() {
        return None;
    }
    let json = String::from_utf8_lossy(&decode_lenient(parts[0])).into_owned();
    let parsed = v8_json::parse(&json).ok()?;
    parsed.as_object()?.get("exp")?.as_number().cloned()
}

/// What a ledger is opened with.
pub struct PaygateLedgerOptions {
    pub ledger_dir: String,
    pub provider: String,
    pub method: String,
    pub dot_path: String,
    /// The password's own `exp`, when it could be read.
    pub token_exp_seconds: Option<Number>,
    pub now_ms: i64,
}

/// A file-backed store that touches the disk only when asked about a `jti`.
pub struct PaygateLedgerStore {
    options: PaygateLedgerOptions,
}

/// Remove a marker whose recorded `exp` has passed. One that cannot be read
/// or parsed is kept: it may belong to a password that is still live.
fn prune_marker(path: &Path, now_seconds: i64) {
    let Ok(text) = fs::read_to_string(path) else {
        return;
    };
    let Ok(parsed) = v8_json::parse(&text) else {
        return;
    };
    let expired = parsed
        .get("exp")
        .and_then(Value::as_f64)
        .is_some_and(|exp| exp < now_seconds as f64);
    if expired {
        let _ = fs::remove_file(path);
    }
}

impl PaygateLedgerStore {
    pub fn new(options: PaygateLedgerOptions) -> Self {
        Self { options }
    }

    fn key(&self) -> GateKey<'_> {
        GateKey {
            provider: &self.options.provider,
            method: &self.options.method,
            dot_path: &self.options.dot_path,
        }
    }

    fn unwritable(&self) -> PayGateError {
        self.key().refuse(
            "paygate-ledger-unwritable",
            format!(
                "Cannot access or write pay-gate ledger directory {}",
                self.options.ledger_dir
            ),
        )
    }

    fn now_seconds(&self) -> i64 {
        self.options.now_ms.div_euclid(1000)
    }

    /// Create the directory if needed, check it can be used, and prune.
    fn try_prepare(&self) -> std::io::Result<()> {
        let directory = &self.options.ledger_dir;
        let existed = Path::new(directory).exists();
        make_directories_io(directory, 0o700)?;
        if !existed {
            set_mode_io(directory, 0o700)?;
        }
        if !can_access(directory, READABLE | WRITABLE | EXECUTABLE) {
            return Err(std::io::Error::from(std::io::ErrorKind::PermissionDenied));
        }
        for entry in fs::read_dir(directory)? {
            let entry = entry?;
            let name = entry.file_name();
            if name.to_string_lossy().ends_with(MARKER_EXT) {
                prune_marker(&entry.path(), self.now_seconds());
            }
        }
        Ok(())
    }

    fn prepare(&self) -> Result<(), PayGateError> {
        self.try_prepare().map_err(|_| self.unwritable())
    }

    fn marker_path(&self, jti: &str) -> String {
        node_join(&[&self.options.ledger_dir, &ledger_marker_name(jti)])
    }

    fn marker_text(&self) -> String {
        let exp = match &self.options.token_exp_seconds {
            Some(exp) => js_number(exp),
            None => (self.now_seconds() + DEFAULT_OTP_TTL_SECONDS).to_string(),
        };
        format!("{{\"v\":1,\"exp\":{exp}}}\n")
    }
}

impl ReplayStore for PaygateLedgerStore {
    fn has(&mut self, jti: &str) -> Result<bool, PayGateError> {
        self.prepare()?;
        Ok(Path::new(&self.marker_path(jti)).exists())
    }

    fn add(&mut self, jti: &str) -> Result<(), PayGateError> {
        self.prepare()?;
        let opened = open_create_new(&self.marker_path(jti), 0o600);
        let mut file = match opened {
            Ok(file) => file,
            Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => {
                return Err(replayed(&self.key(), jti));
            }
            Err(_) => return Err(self.unwritable()),
        };
        file.write_all(self.marker_text().as_bytes())
            .map_err(|_| self.unwritable())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn store(directory: &str, now_ms: i64) -> PaygateLedgerStore {
        PaygateLedgerStore::new(PaygateLedgerOptions {
            ledger_dir: directory.to_string(),
            provider: "openai".to_string(),
            method: "POST".to_string(),
            dot_path: "v1.images.generations".to_string(),
            token_exp_seconds: Some(Number::from(2000)),
            now_ms,
        })
    }

    fn scratch(name: &str) -> String {
        let path = std::env::temp_dir().join(format!(
            "apicity-ledger-{name}-{}-{}",
            std::process::id(),
            crate::random::temp_suffix()
        ));
        path.to_string_lossy().into_owned()
    }

    #[test]
    fn a_password_is_spent_once_and_pruned_after_it_expires() {
        let directory = scratch("spend");
        let mut ledger = store(&directory, 1_000_000);
        assert_eq!(ledger.has("abc"), Ok(false));
        assert_eq!(ledger.add("abc"), Ok(()));
        assert_eq!(ledger.has("abc"), Ok(true));
        assert_eq!(ledger.add("abc").unwrap_err().code, "otp-replayed");
        let marker = fs::read_to_string(ledger.marker_path("abc")).unwrap();
        assert_eq!(marker, "{\"v\":1,\"exp\":2000}\n");
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let mode = fs::metadata(&directory).unwrap().permissions().mode() & 0o777;
            assert_eq!(mode, 0o700);
        }
        // Past its `exp`, the marker is pruned by the next call.
        let mut later = store(&directory, 2_001_000);
        assert_eq!(later.has("abc"), Ok(false));
        let _ = fs::remove_dir_all(&directory);
    }

    /// The password's own end counts, to the second; the file's age does not.
    #[test]
    fn a_marker_goes_after_its_password_has_ended() {
        let directory = scratch("age");
        let until = |exp: i64, now_ms: i64| {
            let mut ledger = store(&directory, now_ms);
            ledger.options.token_exp_seconds = Some(Number::from(exp));
            ledger
        };
        for (exp, jti) in [(2000, "short"), (86_400, "long")] {
            let mut ledger = until(exp, 1_000_000);
            assert_eq!(ledger.add(jti), Ok(()));
            let marker = fs::File::options()
                .write(true)
                .open(ledger.marker_path(jti))
                .unwrap();
            marker.set_modified(std::time::UNIX_EPOCH).unwrap();
        }
        assert_eq!(until(2000, 2_000_000).has("short"), Ok(true));
        assert_eq!(until(86_400, 2_000_000).has("long"), Ok(true));
        assert_eq!(until(86_400, 2_001_000).has("long"), Ok(true));
        let short = until(2000, 2_001_000).marker_path("short");
        assert!(!Path::new(&short).exists());
        let _ = fs::remove_dir_all(&directory);
    }

    #[test]
    fn a_directory_that_cannot_be_made_is_refused() {
        let blocker = scratch("blocker");
        fs::write(&blocker, b"not a directory").unwrap();
        let nested = node_join(&[&blocker, "ledger"]);
        let mut ledger = store(&nested, 1_000_000);
        assert_eq!(
            ledger.has("abc").unwrap_err().code,
            "paygate-ledger-unwritable"
        );
        let _ = fs::remove_file(&blocker);
    }

    #[test]
    fn the_expiry_is_read_from_a_password() {
        use base64::Engine;
        let segment = base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(br#"{"exp":1234}"#);
        let exp = read_otp_expiry_seconds(Some(&format!("{segment}.sig")));
        assert_eq!(exp, Some(Number::from(1234)));
        assert_eq!(read_otp_expiry_seconds(Some("nodot")), None);
        assert_eq!(read_otp_expiry_seconds(None), None);
    }
}
