//! The crate's one error type.

use std::fmt;

/// An error the TypeScript package throws, with the same name and message.
///
/// The TypeScript reports a request it cannot price as an estimate with
/// warnings, not as an error; it throws only for a caller's mistake (an
/// unhandled provider, a slug that is not registered) or when a pricing rule
/// trips over a payload it cannot read. `message` is the thrown `Error`'s
/// message, word for word.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CostError {
    /// JavaScript's name for the kind of error: `Error`, `TypeError` or
    /// `RangeError`.
    pub name: &'static str,
    pub message: String,
}

impl CostError {
    fn named(name: &'static str, message: impl Into<String>) -> Self {
        Self {
            name,
            message: message.into(),
        }
    }

    /// A plain `Error` with this message.
    pub fn new(message: impl Into<String>) -> Self {
        Self::named("Error", message)
    }

    /// A `TypeError`: a value of the wrong kind.
    pub fn type_error(message: impl Into<String>) -> Self {
        Self::named("TypeError", message)
    }

    /// A `RangeError`: a number outside what is allowed.
    pub fn range_error(message: impl Into<String>) -> Self {
        Self::named("RangeError", message)
    }

    /// What `new URL(text)` throws for text that is not a URL.
    pub fn invalid_url() -> Self {
        Self::type_error("Invalid URL")
    }

    /// `String(error)`: how a caught error is written into a warning.
    pub fn to_js_string(&self) -> String {
        if self.message.is_empty() {
            return self.name.to_string();
        }
        format!("{}: {}", self.name, self.message)
    }
}

impl fmt::Display for CostError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(&self.message)
    }
}

impl std::error::Error for CostError {}
