//! The pricing modules, loaded one at a time and evaluated piece by piece.
//!
//! JavaScript runs a module from top to bottom when it is imported. Here an
//! item is evaluated the first time something needs it, because an estimate
//! reads one row of a table that may hold hundreds. The two agree as long as
//! an item's value does not depend on when it is evaluated, and only a
//! statement that changes something at load time could make it: a module that
//! has such statements is run in order up to the last of them before
//! anything is read from it.

use std::cell::{Cell, OnceCell, RefCell};
use std::collections::HashMap;
use std::rc::Rc;

use serde::Deserialize;
use serde_json::value::RawValue;

use apicity_script::{
    closure, entries_of, eval, exec, get_property, global, has_own, parse_expr, parse_function,
    parse_stmt, Expr, Names, ObjectMap, Res, Scope, Value,
};

use crate::data;

type Raw = &'static RawValue;

/// What a top-level item is, as the exporter names it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
enum ItemKind {
    /// A function declaration.
    Fn,
    /// A declaration with a plain name.
    Const,
    /// A large object literal, read one property at a time.
    Table,
    /// A statement run for its effect.
    Do,
}

/// One top-level item, its body not read yet.
#[derive(Deserialize)]
struct Item<'a>(ItemKind, String, #[serde(borrow)] &'a RawValue);

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
enum RowKind {
    #[serde(rename = "p")]
    Named,
    #[serde(rename = "s")]
    Spread,
}

/// One property of a table: its key and its unread value, or a spread of
/// another object into the table.
#[derive(Deserialize)]
struct Row<'a>(RowKind, String, #[serde(borrow)] &'a RawValue);

#[derive(Deserialize)]
struct ModuleFile<'a> {
    /// The local name, then the module it is from and its name there.
    imports: HashMap<String, (String, String)>,
    #[serde(borrow)]
    items: Vec<Item<'a>>,
}

struct LoadedItem {
    kind: ItemKind,
    name: String,
    body: Raw,
    /// A table's properties, split the first time the table is used.
    rows: OnceCell<Vec<Row<'static>>>,
}

/// One pricing module.
pub(super) struct Module {
    imports: HashMap<String, (String, String)>,
    items: Vec<LoadedItem>,
    by_name: HashMap<String, usize>,
    /// The items evaluated so far, by name.
    values: RefCell<HashMap<String, Value>>,
    /// The table properties evaluated so far, by table and key.
    rows: RefCell<HashMap<(String, String), Value>>,
    ran_effects: Cell<bool>,
}

/// The names in reach of a module's own code.
struct ModuleNames(Rc<Module>);

impl Names for ModuleNames {
    fn lookup(&self, name: &str) -> Res<Value> {
        self.0.lookup(name)
    }
}

thread_local! {
    static MODULES: RefCell<HashMap<String, Rc<Module>>> = RefCell::default();
}

/// A module by the name its importers use, e.g. `pricing/fal`.
pub(super) fn module(name: &str) -> Res<Rc<Module>> {
    if let Some(loaded) = MODULES.with_borrow(|modules| modules.get(name).cloned()) {
        return Ok(loaded);
    }
    let loaded = Rc::new(Module::load(name)?);
    MODULES.with_borrow_mut(|modules| modules.insert(name.to_string(), loaded.clone()));
    Ok(loaded)
}

fn read<T: Deserialize<'static>>(what: &str, text: &'static str) -> Res<T> {
    serde_json::from_str(text)
        .map_err(|error| format!("unsupported: {what} does not read: {error}"))
}

impl Module {
    fn load(name: &str) -> Res<Self> {
        let stem = name.rsplit('/').next().unwrap_or(name);
        let text = data::text(&format!("script/{stem}.json"))
            .ok_or_else(|| format!("unsupported: there is no module {name}"))?;
        let file: ModuleFile<'static> = read(name, text)?;
        let items: Vec<LoadedItem> = file
            .items
            .into_iter()
            .map(|Item(kind, name, body)| LoadedItem {
                kind,
                name,
                body,
                rows: OnceCell::new(),
            })
            .collect();
        let by_name = items
            .iter()
            .enumerate()
            .filter(|(_, item)| item.kind != ItemKind::Do)
            .map(|(index, item)| (item.name.clone(), index))
            .collect();
        Ok(Self {
            imports: file.imports,
            items,
            by_name,
            values: RefCell::default(),
            rows: RefCell::default(),
            ran_effects: Cell::new(false),
        })
    }

    fn scope(self: &Rc<Self>) -> Rc<Scope> {
        Scope::among(Rc::new(ModuleNames(self.clone())))
    }

    /// Run the module in order up to its last load-time statement, once.
    /// Most modules have none, and this does nothing.
    fn run_effects(self: &Rc<Self>) -> Res<()> {
        // Set first: the items evaluated here look names up in this module.
        if self.ran_effects.replace(true) {
            return Ok(());
        }
        let Some(last) = self
            .items
            .iter()
            .rposition(|item| item.kind == ItemKind::Do)
        else {
            return Ok(());
        };
        for item in &self.items[..=last] {
            if item.kind == ItemKind::Do {
                exec(&parse_stmt(item.body.get())?, &self.scope())?;
            } else {
                self.own(&item.name)?;
            }
        }
        Ok(())
    }

    fn table_rows<'a>(&self, item: &'a LoadedItem) -> Res<&'a [Row<'static>]> {
        if let Some(rows) = item.rows.get() {
            return Ok(rows);
        }
        let rows: Vec<Row<'static>> = read(&item.name, item.body.get())?;
        Ok(item.rows.get_or_init(|| rows))
    }

    /// One named property of a table, evaluated once and kept.
    fn table_value(self: &Rc<Self>, table: &str, row: &Row<'static>) -> Res<Value> {
        let id = (table.to_string(), row.1.clone());
        if let Some(value) = self.rows.borrow().get(&id).cloned() {
            return Ok(value);
        }
        let value = eval(&parse_expr(row.2.get())?, &self.scope())?;
        self.rows.borrow_mut().insert(id, value.clone());
        Ok(value)
    }

    fn whole_table(self: &Rc<Self>, item: &LoadedItem) -> Res<Value> {
        let mut built = ObjectMap::new();
        for row in self.table_rows(item)? {
            match row.0 {
                RowKind::Named => {
                    let value = self.table_value(&item.name, row)?;
                    built.insert(Rc::from(row.1.as_str()), value);
                }
                RowKind::Spread => {
                    let source = eval(&parse_expr(row.2.get())?, &self.scope())?;
                    built.extend(entries_of(&source));
                }
            }
        }
        Ok(Value::object(built))
    }

    fn evaluate(self: &Rc<Self>, item: &LoadedItem) -> Res<Value> {
        match item.kind {
            ItemKind::Fn => parse_function(item.body.get()).map(|def| closure(&def, &self.scope())),
            ItemKind::Const if item.body.get() == "null" => Ok(Value::Undefined),
            ItemKind::Const => eval(&parse_expr(item.body.get())?, &self.scope()),
            ItemKind::Table => self.whole_table(item),
            ItemKind::Do => Err("unsupported: a load-time statement read as a value".to_string()),
        }
    }

    /// The value of an item this module declares, or `None` when it has no
    /// item of that name.
    fn own(self: &Rc<Self>, name: &str) -> Res<Option<Value>> {
        if let Some(value) = self.values.borrow().get(name).cloned() {
            return Ok(Some(value));
        }
        let Some(index) = self.by_name.get(name) else {
            return Ok(None);
        };
        let value = self.evaluate(&self.items[*index])?;
        self.values
            .borrow_mut()
            .insert(name.to_string(), value.clone());
        Ok(Some(value))
    }

    /// The value a name has in this module: an item, an import or a global.
    pub(super) fn lookup(self: &Rc<Self>, name: &str) -> Res<Value> {
        self.run_effects()?;
        if let Some(value) = self.own(name)? {
            return Ok(value);
        }
        if let Some((source, exported)) = self.imports.get(name) {
            return module(source)?.lookup(exported);
        }
        global(name).ok_or_else(|| format!("{name} is not defined"))
    }

    /// `table[key]` for an object this module declares, without evaluating
    /// the rest of the object. `None` when it has no property of its own
    /// under the key.
    pub(super) fn property(self: &Rc<Self>, table: &str, key: &str) -> Res<Option<Value>> {
        self.run_effects()?;
        if let Some((source, exported)) = self.imports.get(table) {
            return module(source)?.property(exported, key);
        }
        let item = self.by_name.get(table).map(|index| &self.items[*index]);
        match item.filter(|item| item.kind == ItemKind::Table) {
            Some(item) => self.row(item, key),
            None => own_property(&self.lookup(table)?, key),
        }
    }

    /// The last property of a table that sets `key`, which is the one an
    /// object literal keeps.
    fn row(self: &Rc<Self>, item: &LoadedItem, key: &str) -> Res<Option<Value>> {
        for row in self.table_rows(item)?.iter().rev() {
            let found = match row.0 {
                RowKind::Named if row.1 == key => Some(self.table_value(&item.name, row)?),
                RowKind::Named => None,
                RowKind::Spread => self.spread_property(row, key)?,
            };
            if found.is_some() {
                return Ok(found);
            }
        }
        Ok(None)
    }

    /// A property that reaches a table through `...source`.
    fn spread_property(self: &Rc<Self>, row: &Row<'static>, key: &str) -> Res<Option<Value>> {
        match parse_expr(row.2.get())? {
            Expr::Ident(source) => self.property(&source, key),
            other => own_property(&eval(&other, &self.scope())?, key),
        }
    }
}

fn own_property(object: &Value, key: &str) -> Res<Option<Value>> {
    if !has_own(object, &Rc::from(key))? {
        return Ok(None);
    }
    get_property(object, key).map(Some)
}
