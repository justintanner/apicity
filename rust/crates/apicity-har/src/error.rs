//! The one error type of the crate.

/// Why a HAR operation failed.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum HarError {
    /// The text is not JSON, or not the JSON shape a HAR has.
    Json(String),
    /// A URL could not be parsed the way the caller's rule parses it.
    Url(String),
    /// A recorded value cannot be turned into what was asked for.
    Shape(String),
    /// An option is outside its allowed range.
    Range(String),
    /// A file could not be read or written.
    Io(String),
}

impl std::fmt::Display for HarError {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            HarError::Json(message) => write!(formatter, "invalid HAR JSON: {message}"),
            HarError::Url(message) => write!(formatter, "invalid URL: {message}"),
            HarError::Shape(message) => write!(formatter, "unusable HAR value: {message}"),
            HarError::Range(message) => write!(formatter, "{message}"),
            HarError::Io(message) => write!(formatter, "{message}"),
        }
    }
}

impl std::error::Error for HarError {}

impl From<serde_json::Error> for HarError {
    fn from(error: serde_json::Error) -> Self {
        HarError::Json(error.to_string())
    }
}

impl From<crate::js::json::JsonError> for HarError {
    fn from(error: crate::js::json::JsonError) -> Self {
        HarError::Json(error.to_string())
    }
}

impl From<std::io::Error> for HarError {
    fn from(error: std::io::Error) -> Self {
        HarError::Io(error.to_string())
    }
}
