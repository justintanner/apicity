//! Functions of a package by their place in a table, as
//! `rust/migrate/lib/library.mjs` writes them.
//!
//! A function's variables are found by name in its own row of the table. The
//! tree of a variable names other functions `#place`, shared objects `@place`
//! and schemas, which the program around the evaluator has, `$place`;
//! everything else in it is a plain value. Nothing is read before it is used,
//! and what was read is kept: a table lives as long as the program.

use std::cell::RefCell;
use std::collections::HashMap;
use std::rc::Rc;
use std::sync::OnceLock;

use serde::{Deserialize, Deserializer, Serialize, Serializer};
use serde_json::value::RawValue;

use crate::ast::{parse_expr, parse_function};
use crate::builtins::global;
use crate::interp::{call_value, closure, eval};
use crate::scope::{Names, Scope};
use crate::value::{Res, Value};

type Raw = &'static RawValue;

/// Where a function is in its library.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(transparent)]
pub struct FunctionId(pub usize);

/// A function: its tree, and the variables around it as trees.
#[derive(Debug, Deserialize)]
#[serde(bound(deserialize = "'de: 'static"))]
pub struct Function {
    pub names: HashMap<&'static str, Raw>,
    pub code: Raw,
}

/// The functions of one package, and the values several of them share.
#[derive(Debug, Default, Deserialize)]
#[serde(bound(deserialize = "'de: 'static"))]
pub struct Library {
    pub functions: Vec<Function>,
    pub values: Vec<Raw>,
}

/// A library that is read when the first of its functions is called.
#[derive(Debug, Clone, Copy)]
pub struct LibrarySource(&'static Unread);

#[derive(Debug)]
struct Unread {
    text: Box<str>,
    read: OnceLock<Res<Library>>,
}

impl LibrarySource {
    /// Never freed: calls and streams borrow from it.
    pub fn new(text: Box<str>) -> Self {
        let read = OnceLock::new();
        Self(Box::leak(Box::new(Unread { text, read })))
    }

    pub fn library(self) -> Res<&'static Library> {
        let unread = |problem| format!("unsupported: the functions do not read: {problem}");
        self.0
            .read
            .get_or_init(|| serde_json::from_str(&self.0.text).map_err(|error| error.to_string()))
            .as_ref()
            .map_err(unread)
    }
}

impl<'de> Deserialize<'de> for LibrarySource {
    fn deserialize<D: Deserializer<'de>>(source: D) -> Result<Self, D::Error> {
        Box::<RawValue>::deserialize(source).map(|text| Self::new(text.into()))
    }
}

impl Serialize for LibrarySource {
    fn serialize<S: Serializer>(&self, target: S) -> Result<S::Ok, S::Error> {
        let text: &RawValue =
            serde_json::from_str(&self.0.text).map_err(serde::ser::Error::custom)?;
        text.serialize(target)
    }
}

/// Gives what a function sees of the schema at a place.
type SeenSchema = dyn Fn(usize) -> Value;

/// What has been evaluated of one library.
pub struct Code {
    library: &'static Library,
    functions: RefCell<HashMap<usize, Value>>,
    values: RefCell<HashMap<usize, Value>>,
    schema: Option<Box<SeenSchema>>,
}

thread_local! {
    /// The code of each library, by where the library is.
    static LOADED: RefCell<HashMap<*const Library, Rc<Code>>> = RefCell::default();
}

/// The names a variable's tree may use.
struct Places(Rc<Code>);

impl Names for Places {
    fn lookup(&self, name: &str) -> Res<Value> {
        let unknown = || format!("{name} is not defined");
        let place = |digits: &str| digits.parse::<usize>().map_err(|_| unknown());
        if let Some(digits) = name.strip_prefix('#') {
            return self.0.function(FunctionId(place(digits)?));
        }
        if let Some(digits) = name.strip_prefix('@') {
            return self.0.shared(place(digits)?);
        }
        if let (Some(digits), Some(schema)) = (name.strip_prefix('$'), &self.0.schema) {
            return Ok(schema(place(digits)?));
        }
        global(name).ok_or_else(unknown)
    }
}

/// The names in reach of one function.
struct Around {
    code: Rc<Code>,
    function: &'static Function,
    found: RefCell<HashMap<&'static str, Value>>,
}

impl Names for Around {
    fn lookup(&self, name: &str) -> Res<Value> {
        if let Some(value) = self.found.borrow().get(name) {
            return Ok(value.clone());
        }
        let Some((known, tree)) = self.function.names.get_key_value(name) else {
            return global(name).ok_or_else(|| format!("{name} is not defined"));
        };
        let value = self.code.evaluate(tree)?;
        self.found.borrow_mut().insert(*known, value.clone());
        Ok(value)
    }
}

impl Code {
    pub fn of(library: &'static Library) -> Rc<Self> {
        Self::loaded(library, None)
    }

    /// The code of a library whose functions may ask schemas: `schema` gives
    /// what they see of the one at a place.
    pub fn with_schemas(
        library: &'static Library,
        schema: impl Fn(usize) -> Value + 'static,
    ) -> Rc<Self> {
        Self::loaded(library, Some(Box::new(schema)))
    }

    fn loaded(library: &'static Library, schema: Option<Box<SeenSchema>>) -> Rc<Self> {
        let key: *const Library = library;
        LOADED.with_borrow_mut(|loaded| {
            let new = || {
                Rc::new(Self {
                    library,
                    functions: RefCell::default(),
                    values: RefCell::default(),
                    schema,
                })
            };
            loaded.entry(key).or_insert_with(new).clone()
        })
    }

    /// The value of a tree that stands outside every function.
    #[cfg(not(feature = "code"))]
    pub fn evaluate(self: &Rc<Self>, tree: Raw) -> Res<Value> {
        crate::host::ask(tree.get())
    }

    /// The value of a tree that stands outside every function.
    #[cfg(feature = "code")]
    pub fn evaluate(self: &Rc<Self>, tree: Raw) -> Res<Value> {
        let scope = Scope::among(Rc::new(Places(self.clone())));
        eval(&parse_expr(tree.get())?, &scope)
    }

    fn shared(self: &Rc<Self>, place: usize) -> Res<Value> {
        if let Some(value) = self.values.borrow().get(&place) {
            return Ok(value.clone());
        }
        let missing = || format!("unsupported: there is no value {place}");
        let tree = self.library.values.get(place).ok_or_else(missing)?;
        let value = self.evaluate(tree)?;
        self.values.borrow_mut().insert(place, value.clone());
        Ok(value)
    }

    fn function(self: &Rc<Self>, FunctionId(place): FunctionId) -> Res<Value> {
        if let Some(function) = self.functions.borrow().get(&place) {
            return Ok(function.clone());
        }
        let missing = || format!("unsupported: there is no function {place}");
        let function = self.library.functions.get(place).ok_or_else(missing)?;
        let around = Around {
            code: self.clone(),
            function,
            found: RefCell::default(),
        };
        let made = closure(
            &parse_function(function.code.get())?,
            &Scope::among(Rc::new(around)),
        );
        self.functions.borrow_mut().insert(place, made.clone());
        Ok(made)
    }

    /// Call a function of the library.
    #[cfg(not(feature = "code"))]
    pub fn call(self: &Rc<Self>, id: FunctionId, args: &[Value]) -> Res<Value> {
        let mut asked = vec![serde_json::Value::from(id.0)];
        for arg in args {
            asked.push(crate::value::to_json(arg)?.unwrap_or_default());
        }
        crate::host::ask(&serde_json::Value::from(asked).to_string())
    }

    /// Call a function of the library.
    #[cfg(feature = "code")]
    pub fn call(self: &Rc<Self>, id: FunctionId, args: &[Value]) -> Res<Value> {
        call_value(&self.function(id)?, args)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// `add(n) = n + step()`, where `step` gives a shared value.
    const TEXT: &str = r##"{
        "functions": [
            {"names": {"step": ["i", "#1"]},
             "code": ["f", [["e", ["i", "n"], null]],
                      ["e", ["bin", "+", ["i", "n"], ["()", ["i", "step"], []]]]]},
            {"names": {"held": ["i", "@0"]},
             "code": ["f", [], ["e", [".", ["i", "held"], "by"]]]}
        ],
        "values": [["o", [["p", "by", 2]]]]
    }"##;

    #[test]
    fn a_function_reaches_the_others_and_the_shared_values() {
        let source: LibrarySource = serde_json::from_str(TEXT).unwrap();
        let code = Code::of(source.library().unwrap());
        let answer = code.call(FunctionId(0), &[Value::Number(3.0)]).unwrap();
        assert_eq!(answer.to_number(), Ok(5.0));
        let missing = code.call(FunctionId(9), &[]).err().unwrap();
        assert_eq!(missing, "unsupported: there is no function 9");
    }

    #[test]
    fn a_source_is_written_as_it_was_read() {
        let source: LibrarySource = serde_json::from_str(TEXT).unwrap();
        assert_eq!(serde_json::to_string(&source).unwrap(), TEXT);
        let broken = LibrarySource::new("{}".into());
        assert!(broken
            .library()
            .unwrap_err()
            .starts_with("unsupported: the functions"));
    }
}
