//! Variables: a chain of scopes that ends at the names the code was written
//! among.

use std::cell::RefCell;
use std::rc::Rc;

use super::ast::Name;
use super::value::{Res, Value};

/// The names in reach of a whole piece of code: a module's own items, or the
/// variables a function was made among.
pub trait Names {
    /// The value a name has.
    fn lookup(&self, name: &str) -> Res<Value>;
}

/// Where a scope looks for a name it does not declare.
enum Parent {
    Scope(Rc<Scope>),
    Names(Rc<dyn Names>),
}

/// The variables one block, one call or one pass of a loop declares.
pub struct Scope {
    names: RefCell<Vec<(Name, Value)>>,
    parent: Parent,
}

impl Scope {
    /// The outermost scope of a piece of code.
    pub fn among(names: Rc<dyn Names>) -> Rc<Self> {
        Rc::new(Self {
            names: RefCell::default(),
            parent: Parent::Names(names),
        })
    }

    /// An empty scope inside another.
    pub fn inside(parent: &Rc<Self>) -> Rc<Self> {
        Rc::new(Self {
            names: RefCell::default(),
            parent: Parent::Scope(parent.clone()),
        })
    }

    /// A scope beside this one with the same variables, for the next pass of
    /// a `for` loop: a function made in one pass keeps that pass's values.
    pub fn next_pass(&self) -> Rc<Self> {
        let parent = match &self.parent {
            Parent::Scope(scope) => Parent::Scope(scope.clone()),
            Parent::Names(names) => Parent::Names(names.clone()),
        };
        Rc::new(Self {
            names: RefCell::new(self.names.borrow().clone()),
            parent,
        })
    }

    /// Declare a variable here.
    pub fn declare(&self, name: &Name, value: Value) {
        self.names.borrow_mut().push((name.clone(), value));
    }

    fn own(&self, name: &str) -> Option<Value> {
        self.names
            .borrow()
            .iter()
            .rev()
            .find(|(declared, _)| declared.as_ref() == name)
            .map(|(_, value)| value.clone())
    }

    /// A variable's value, from the nearest scope that declares it.
    pub fn get(&self, name: &str) -> Res<Value> {
        if let Some(value) = self.own(name) {
            return Ok(value);
        }
        match &self.parent {
            Parent::Scope(scope) => scope.get(name),
            Parent::Names(names) => names.lookup(name),
        }
    }

    fn set_own(&self, name: &str, value: &Value) -> bool {
        let mut names = self.names.borrow_mut();
        let slot = names
            .iter_mut()
            .rev()
            .find(|(declared, _)| declared.as_ref() == name);
        match slot {
            Some((_, held)) => {
                *held = value.clone();
                true
            }
            None => false,
        }
    }

    /// Give a declared variable a new value.
    pub fn assign(&self, name: &str, value: &Value) -> Res<()> {
        if self.set_own(name, value) {
            return Ok(());
        }
        match &self.parent {
            Parent::Scope(scope) => scope.assign(name, value),
            Parent::Names(_) => Err(format!("unsupported: assigning the name {name}")),
        }
    }
}
