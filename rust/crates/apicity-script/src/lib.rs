//! Runs the JavaScript the packages keep in their data.
//!
//! A rate table and a request schema are not only data: they carry small
//! functions that read a request. Those are exported from the TypeScript as
//! expression trees (`rust/migrate/lib/tree.mjs` documents the format) and
//! run here, so an edit upstream needs no Rust change.
//!
//! `ast` reads the trees, `interp` walks them, `scope` finds names, `value`
//! and `ops` hold JavaScript's rules for values, `builtins` and `regex` the
//! parts of its library in use, `library` finds a package's functions by
//! their place in a table, `render` words errors the way Node does and
//! `survey` lists what a tree uses that nothing here knows.

mod ast;
mod builtins;
pub mod date;
mod interp;
pub mod js;
pub mod js_value;
mod library;
mod ops;
#[cfg(not(feature = "own"))]
pub mod host;
#[cfg(feature = "own")]
mod regex;
#[cfg(not(feature = "own"))]
use host as regex;
mod render;
mod scope;
pub mod survey;
mod value;

pub use ast::{parse_expr, parse_function, parse_stmt, Expr, FunctionDef, Name, Stmt};
pub use builtins::{global, TO_FIXED_RANGE};
pub use interp::{call_value, closure, eval, exec};
pub use js_value::JsValue;
pub use library::{Code, Function, FunctionId, Library, LibrarySource};
pub use regex::Regex;
pub use scope::{Names, Scope};
pub use value::{
    entries_of, from_javascript, from_js, from_json, from_json_object, from_request, get_property,
    has_own, has_property, is_instance, iterate, looped_keys, ordered_entries, own_keys,
    parsed_type, same_value_zero, set_property, strict_eq, to_js, to_json, BlobValue, Global,
    ObjectMap, Res, Value,
};
