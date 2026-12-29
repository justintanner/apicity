//! Lists what a tree uses that the evaluator does not know.
//!
//! The evaluator covers the part of JavaScript the exported functions are
//! written in. An edit upstream can bring in a method, a global or a piece of
//! pattern syntax it does not know; that would show as a wrong error on the
//! one request that reaches it. The crates that hold exported code go through
//! all of it with this in a test, and so learn what is missing.

use std::collections::BTreeSet;

use crate::ast::{
    parse_expr, parse_function, ArrayPatternItem, Body, Element, Expr, FunctionDef,
    ObjectPatternItem, Param, Pattern, Property, Stmt,
};
use crate::builtins::{construct, global, knows_method, method_of};
use crate::library::Library;
use crate::regex::Regex;
use crate::value::{get_property, Value};

/// What trees use that the evaluator does not know, and the property names
/// their object literals define.
#[derive(Debug, Default)]
pub struct Survey {
    unknown: BTreeSet<String>,
    called: BTreeSet<String>,
    defined: BTreeSet<String>,
}

/// The names in reach at one place of a tree.
pub type Names = Vec<String>;

fn pattern_names(pattern: &Pattern, names: &mut Names) {
    match pattern {
        Pattern::Ident(name) => names.push(name.to_string()),
        Pattern::Array(items) => {
            for item in items {
                match item {
                    ArrayPatternItem::Item(inner, _) | ArrayPatternItem::Rest(inner) => {
                        pattern_names(inner, names)
                    }
                    ArrayPatternItem::Hole => {}
                }
            }
        }
        Pattern::Object(items) => {
            for item in items {
                match item {
                    ObjectPatternItem::Key(_, inner, _) | ObjectPatternItem::Rest(inner) => {
                        pattern_names(inner, names)
                    }
                }
            }
        }
    }
}

fn declared_names(statements: &[Stmt], names: &mut Names) {
    for statement in statements {
        match statement {
            Stmt::Var(declarations) => {
                for (pattern, _) in declarations {
                    pattern_names(pattern, names);
                }
            }
            Stmt::Function(name, _) => names.push(name.to_string()),
            _ => {}
        }
    }
}

/// Whether `new name(..)` is known. `new URL()` fails for want of an address.
fn is_constructor(name: &str) -> bool {
    match construct(name, &[]) {
        Ok(_) => true,
        Err(problem) => !problem.starts_with("unsupported"),
    }
}

impl Survey {
    /// A property some object literal outside these trees defines.
    pub fn define(&mut self, name: &str) {
        self.defined.insert(name.to_string());
    }

    fn name(&mut self, name: &str, names: &Names) {
        if !names.iter().any(|known| known == name) && global(name).is_none() {
            self.unknown.insert(format!("the name {name}"));
        }
    }

    fn elements(&mut self, items: &[Element], names: &Names) {
        for item in items {
            match item {
                Element::Item(expr) | Element::Spread(expr) => self.expr(expr, names),
                Element::Hole => {}
            }
        }
    }

    fn property(&mut self, property: &Property, names: &Names) {
        match property {
            Property::Named(name, value) => {
                self.defined.insert(name.to_string());
                self.expr(value, names);
            }
            Property::Computed(key, value) => {
                self.expr(key, names);
                self.expr(value, names);
            }
            Property::Spread(source) => self.expr(source, names),
        }
    }

    /// A static of a global object, such as `Math.max`.
    fn static_member(&mut self, object: &Expr, name: &str, names: &Names, called: bool) -> bool {
        let Expr::Ident(owner) = object else {
            return false;
        };
        if names.iter().any(|known| known.as_str() == owner.as_ref()) {
            return false;
        }
        let Some(value @ Value::Global(_)) = global(owner) else {
            return false;
        };
        let known = if called {
            method_of(&value, name).is_some()
        } else {
            get_property(&value, name).is_ok()
        };
        if !known {
            self.unknown.insert(format!("{owner}.{name}"));
        }
        true
    }

    fn callee(&mut self, callee: &Expr, names: &Names) {
        let Expr::Member { object, name, .. } = callee else {
            return self.expr(callee, names);
        };
        if self.static_member(object, name, names, true) {
            return;
        }
        self.called.insert(name.to_string());
        self.expr(object, names);
    }

    /// Go through an expression in reach of `names`.
    pub fn expr(&mut self, expr: &Expr, names: &Names) {
        match expr {
            Expr::Number(_) | Expr::Text(_) | Expr::Bool(_) | Expr::Null => {}
            Expr::Ident(name) => self.name(name, names),
            Expr::Template(_, spans) => spans.iter().for_each(|(part, _)| self.expr(part, names)),
            Expr::Array(items) => self.elements(items, names),
            Expr::Object(properties) => properties
                .iter()
                .for_each(|item| self.property(item, names)),
            Expr::Function(def) => self.function(def, names),
            Expr::Member { object, name, .. } => {
                if !self.static_member(object, name, names, false) {
                    self.expr(object, names);
                }
            }
            Expr::Index { object, index, .. } => {
                self.expr(object, names);
                self.expr(index, names);
            }
            Expr::Call { callee, args, .. } => {
                self.callee(callee, names);
                self.elements(args, names);
            }
            Expr::Paren(inner) | Expr::Unary(_, inner) => self.expr(inner, names),
            Expr::New(name, args) => {
                if !is_constructor(name) {
                    self.unknown.insert(format!("new {name}"));
                }
                self.elements(args, names);
            }
            Expr::Binary(_, left, right)
            | Expr::Logical(_, left, right)
            | Expr::Assign(_, left, right) => {
                self.expr(left, names);
                self.expr(right, names);
            }
            Expr::Conditional(test, yes, no) => [test, yes, no]
                .iter()
                .for_each(|part| self.expr(part, names)),
            Expr::Update { target, .. } => self.expr(target, names),
            Expr::Regex(source, flags) => {
                if let Err(problem) = Regex::new(source, flags) {
                    self.unknown.insert(problem);
                }
            }
        }
    }

    fn optional(&mut self, expr: Option<&Expr>, names: &Names) {
        if let Some(expr) = expr {
            self.expr(expr, names);
        }
    }

    fn pattern(&mut self, pattern: &Pattern, names: &Names) {
        match pattern {
            Pattern::Ident(_) => {}
            Pattern::Array(items) => {
                for item in items {
                    if let ArrayPatternItem::Item(inner, default) = item {
                        self.pattern(inner, names);
                        self.optional(default.as_ref(), names);
                    }
                }
            }
            Pattern::Object(items) => {
                for item in items {
                    if let ObjectPatternItem::Key(_, inner, default) = item {
                        self.pattern(inner, names);
                        self.optional(default.as_ref(), names);
                    }
                }
            }
        }
    }

    /// Go through a function written in reach of `outer`.
    pub fn function(&mut self, def: &FunctionDef, outer: &Names) {
        let mut names = outer.clone();
        for param in &def.params {
            let (Param::Item(pattern, _) | Param::Rest(pattern)) = param;
            pattern_names(pattern, &mut names);
        }
        for param in &def.params {
            if let Param::Item(pattern, default) = param {
                self.pattern(pattern, &names);
                self.optional(default.as_ref(), &names);
            }
        }
        match def.body().expect("a function body that reads") {
            Body::Expr(expr) => self.expr(expr, &names),
            Body::Block(statements) => self.block(statements, &names),
        }
    }

    /// Go through the statements of a block in reach of `outer`.
    pub fn block(&mut self, statements: &[Stmt], outer: &Names) {
        let mut names = outer.clone();
        declared_names(statements, &mut names);
        statements.iter().for_each(|item| self.stmt(item, &names));
    }

    fn stmt(&mut self, statement: &Stmt, names: &Names) {
        match statement {
            Stmt::Var(declarations) => {
                for (pattern, initial) in declarations {
                    self.pattern(pattern, names);
                    self.optional(initial.as_ref(), names);
                }
            }
            Stmt::Return(value) => self.optional(value.as_ref(), names),
            Stmt::If(test, yes, no) => {
                self.expr(test, names);
                self.stmt(yes, names);
                if let Some(no) = no {
                    self.stmt(no, names);
                }
            }
            Stmt::Block(statements) => self.block(statements, names),
            Stmt::Expr(expr) => self.expr(expr, names),
            Stmt::ForOf(pattern, items, body) => {
                self.expr(items, names);
                let mut inner = names.clone();
                pattern_names(pattern, &mut inner);
                self.stmt(body, &inner);
            }
            Stmt::For(init, test, step, body) => {
                let mut inner = names.clone();
                if let Some(init) = init {
                    declared_names(std::slice::from_ref(init), &mut inner);
                    self.stmt(init, &inner);
                }
                self.optional(test.as_ref(), &inner);
                self.optional(step.as_ref(), &inner);
                self.stmt(body, &inner);
            }
            Stmt::Continue | Stmt::Break => {}
            Stmt::Try(block, caught) => {
                self.stmt(block, names);
                self.stmt(caught, names);
            }
            Stmt::Throw(error) => self.expr(error, names),
            Stmt::Function(_, def) => self.function(def, names),
        }
    }

    /// Go through every function of a library, and the trees around them.
    pub fn library(&mut self, library: &Library) {
        self.library_beside(library, 0);
    }

    /// The same for a library whose functions may ask this many schemas.
    pub fn library_beside(&mut self, library: &Library, schemas: usize) {
        let functions = (0..library.functions.len()).map(|place| format!("#{place}"));
        let values = (0..library.values.len()).map(|place| format!("@{place}"));
        let schemas = (0..schemas).map(|place| format!("${place}"));
        let places: Names = functions.chain(values).chain(schemas).collect();
        let around = library.functions.iter().flat_map(|one| one.names.values());
        for tree in library.values.iter().chain(around) {
            self.expr(&parse_expr(tree.get()).expect("an expression"), &places);
        }
        for function in &library.functions {
            let names: Names = function.names.keys().map(|name| name.to_string()).collect();
            let code = parse_function(function.code.get()).expect("a function");
            self.function(&code, &names);
        }
    }

    /// The methods called that are neither standard ones the evaluator knows
    /// nor functions some object literal defines.
    fn unknown_methods(&self) -> Vec<String> {
        self.called
            .iter()
            .filter(|name| !knows_method(name) && !self.defined.contains(*name))
            .map(|name| format!("the method {name}"))
            .collect()
    }

    /// Everything that is missing.
    pub fn missing(&self) -> Vec<String> {
        self.unknown
            .iter()
            .cloned()
            .chain(self.unknown_methods())
            .collect()
    }
}
