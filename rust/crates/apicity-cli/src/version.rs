//! The version `apicity version` and `--version` print.

/// The package version: the workspace version, which tracks `@apicity/cli`.
pub fn package_version() -> &'static str {
    env!("CARGO_PKG_VERSION")
}
