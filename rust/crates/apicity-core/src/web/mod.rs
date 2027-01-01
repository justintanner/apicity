//! What the web platform gives JavaScript and a provider leans on: `URL` and
//! `URLSearchParams`.

pub(crate) mod host;
mod search_params;
pub mod url;

pub use search_params::SearchParams;
