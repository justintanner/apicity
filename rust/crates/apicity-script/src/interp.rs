//! Walks the trees: expressions, statements and calls, in JavaScript's order
//! of evaluation.
//!
//! An error is the message Node throws with, or the message of the error the
//! code throws itself. A message that starts with "unsupported:" is this
//! evaluator's own: the tree holds something it does not do, and it says so
//! and gives no value.

use std::rc::Rc;

use super::ast::BinaryOp;
use super::ast::{
    ArrayPatternItem, AssignOp, Body, Element, Expr, FunctionDef, LogicalOp, Name,
    ObjectPatternItem, Param, Pattern, Property, Stmt,
};
use super::builtins::{call_global, call_method, construct, method_of};
use super::ops::{binary, unary};
use super::regex::Regex;
use super::render;
use super::scope::Scope;
use super::value::{
    entries_of, get_property, iterate, set_property, Closure, ObjectMap, Res, Value,
};

/// How a statement ended.
pub enum Flow {
    /// The next statement runs.
    Next,
    Continue,
    Break,
    Return(Value),
}

// ---------------------------------------------------------------------------
// Expressions
// ---------------------------------------------------------------------------

/// A function as a value: the code, with the variables it can see.
pub fn closure(def: &Rc<FunctionDef>, scope: &Rc<Scope>) -> Value {
    Value::Closure(Rc::new(Closure {
        def: def.clone(),
        scope: scope.clone(),
    }))
}

fn template(head: &str, spans: &[(Expr, Name)], scope: &Rc<Scope>) -> Res<Value> {
    let mut text = head.to_string();
    for (expr, after) in spans {
        text.push_str(&eval(expr, scope)?.to_text()?);
        text.push_str(after);
    }
    Ok(Value::str(&text))
}

/// The items of a list literal or the arguments of a call. `refusal` words
/// the error for a spread over a value with no items.
fn elements(
    items: &[Element],
    scope: &Rc<Scope>,
    refusal: fn(&Expr, &Value) -> String,
) -> Res<Vec<Value>> {
    let mut values: Vec<Value> = Vec::with_capacity(items.len());
    for item in items {
        match item {
            Element::Item(expr) => values.push(eval(expr, scope)?),
            Element::Hole => values.push(Value::Undefined),
            Element::Spread(expr) => {
                let spread = eval(expr, scope)?;
                values.extend(iterate(&spread).ok_or_else(|| refusal(expr, &spread))?);
            }
        }
    }
    Ok(values)
}

fn arguments(items: &[Element], scope: &Rc<Scope>) -> Res<Vec<Value>> {
    elements(items, scope, render::arguments_not_iterable)
}

/// An object literal. A key written twice keeps its first place and its last
/// value, as in JavaScript.
fn object(properties: &[Property], scope: &Rc<Scope>) -> Res<Value> {
    let mut built = ObjectMap::with_capacity(properties.len());
    for property in properties {
        match property {
            Property::Named(name, value) => {
                built.insert(name.clone(), eval(value, scope)?);
            }
            Property::Computed(key, value) => {
                let key = eval(key, scope)?.to_key()?;
                built.insert(key, eval(value, scope)?);
            }
            Property::Spread(source) => built.extend(entries_of(&eval(source, scope)?)),
        }
    }
    Ok(Value::object(built))
}

fn logical(op: LogicalOp, left: &Expr, right: &Expr, scope: &Rc<Scope>) -> Res<Value> {
    let left = eval(left, scope)?;
    let settled = match op {
        LogicalOp::And => !left.truthy(),
        LogicalOp::Or => left.truthy(),
        LogicalOp::Nullish => !left.is_nullish(),
    };
    if settled {
        return Ok(left);
    }
    eval(right, scope)
}

fn conditional(test: &Expr, yes: &Expr, no: &Expr, scope: &Rc<Scope>) -> Res<Value> {
    if eval(test, scope)?.truthy() {
        return eval(yes, scope);
    }
    eval(no, scope)
}

/// Where an assignment writes: a variable, or a property of an object. The
/// object and the key are evaluated once, before the assigned value.
enum Place<'a> {
    Variable(&'a Name),
    Property(Value, Name),
}

fn place<'a>(target: &'a Expr, scope: &Rc<Scope>) -> Res<Place<'a>> {
    match target {
        Expr::Ident(name) => Ok(Place::Variable(name)),
        Expr::Member { object, name, .. } => {
            Ok(Place::Property(eval(object, scope)?, name.clone()))
        }
        Expr::Index { object, index, .. } => {
            let object = eval(object, scope)?;
            Ok(Place::Property(object, eval(index, scope)?.to_key()?))
        }
        other => Err(format!("unsupported: assigning to {}", render::code(other))),
    }
}

fn read(place: &Place<'_>, scope: &Rc<Scope>) -> Res<Value> {
    match place {
        Place::Variable(name) => scope.get(name),
        Place::Property(object, key) => get_property(object, key),
    }
}

fn write(place: &Place<'_>, value: &Value, scope: &Rc<Scope>) -> Res<()> {
    match place {
        Place::Variable(name) => scope.assign(name, value),
        Place::Property(object, key) => set_property(object, key, value.clone()),
    }
}

/// The value a compound assignment writes, or `None` when it writes nothing
/// because the target already settles it (`??=`, `||=`, `&&=`).
fn assigned(op: AssignOp, held: &Value, value: &Expr, scope: &Rc<Scope>) -> Res<Option<Value>> {
    let arithmetic = |op: BinaryOp| binary(op, held, &eval(value, scope)?).map(Some);
    match op {
        AssignOp::Set => eval(value, scope).map(Some),
        AssignOp::Add => arithmetic(BinaryOp::Add),
        AssignOp::Sub => arithmetic(BinaryOp::Sub),
        AssignOp::Mul => arithmetic(BinaryOp::Mul),
        AssignOp::Div => arithmetic(BinaryOp::Div),
        AssignOp::Nullish if !held.is_nullish() => Ok(None),
        AssignOp::Or if held.truthy() => Ok(None),
        AssignOp::And if !held.truthy() => Ok(None),
        AssignOp::Nullish | AssignOp::Or | AssignOp::And => eval(value, scope).map(Some),
    }
}

fn assign(op: AssignOp, target: &Expr, value: &Expr, scope: &Rc<Scope>) -> Res<Value> {
    let place = place(target, scope)?;
    let held = match op {
        AssignOp::Set => Value::Undefined,
        _ => read(&place, scope)?,
    };
    match assigned(op, &held, value, scope)? {
        None => Ok(held),
        Some(result) => {
            write(&place, &result, scope)?;
            Ok(result)
        }
    }
}

/// `++x`, `x++`, `--x`, `x--`.
fn update(target: &Expr, prefix: bool, delta: f64, scope: &Rc<Scope>) -> Res<Value> {
    let place = place(target, scope)?;
    let before = read(&place, scope)?.to_number()?;
    let after = Value::Number(before + delta);
    write(&place, &after, scope)?;
    Ok(if prefix { after } else { Value::Number(before) })
}

/// The value an expression has.
pub fn eval(expr: &Expr, scope: &Rc<Scope>) -> Res<Value> {
    match expr {
        Expr::Number(number) => Ok(Value::Number(*number)),
        Expr::Text(text) => Ok(Value::Str(text.clone())),
        Expr::Bool(flag) => Ok(Value::Bool(*flag)),
        Expr::Null => Ok(Value::Null),
        Expr::Ident(name) => scope.get(name),
        Expr::Template(head, spans) => template(head, spans, scope),
        Expr::Array(items) => elements(items, scope, render::not_iterable).map(Value::array),
        Expr::Object(properties) => object(properties, scope),
        Expr::Function(def) => Ok(closure(def, scope)),
        Expr::Member { .. } | Expr::Index { .. } | Expr::Call { .. } => {
            Ok(link(expr, scope)?.unwrap_or(Value::Undefined))
        }
        Expr::Paren(inner) => eval(inner, scope),
        Expr::New(name, args) => construct(name, &arguments(args, scope)?),
        Expr::Binary(op, left, right) => {
            let left = eval(left, scope)?;
            binary(*op, &left, &eval(right, scope)?)
        }
        Expr::Logical(op, left, right) => logical(*op, left, right, scope),
        Expr::Unary(op, operand) => unary(*op, &eval(operand, scope)?),
        Expr::Conditional(test, yes, no) => conditional(test, yes, no, scope),
        Expr::Assign(op, target, value) => assign(*op, target, value, scope),
        Expr::Update {
            target,
            prefix,
            delta,
        } => update(target, *prefix, *delta, scope),
        Expr::Regex(source, flags) => {
            Regex::new(source, flags).map(|regex| Value::Regex(Rc::new(regex)))
        }
    }
}

// ---------------------------------------------------------------------------
// Chains of members and calls
// ---------------------------------------------------------------------------

/// The value of a member, index or call node, or `None` when an optional
/// link (`?.`) found nothing: that ends the whole chain, not only the link.
fn link(expr: &Expr, scope: &Rc<Scope>) -> Res<Option<Value>> {
    match expr {
        Expr::Member {
            object,
            name,
            optional,
        } => match linked_object(object, *optional, scope)? {
            Some(object) => get_property(&object, name).map(Some),
            None => Ok(None),
        },
        Expr::Index {
            object,
            index,
            optional,
        } => match linked_object(object, *optional, scope)? {
            Some(object) => {
                let key = eval(index, scope)?.to_key()?;
                get_property(&object, &key).map(Some)
            }
            None => Ok(None),
        },
        Expr::Call {
            callee,
            args,
            optional,
        } => call(callee, args, *optional, scope),
        other => eval(other, scope).map(Some),
    }
}

/// The object a link reads from, or `None` when the chain ends before it or
/// at it.
fn linked_object(object: &Expr, optional: bool, scope: &Rc<Scope>) -> Res<Option<Value>> {
    let value = link(object, scope)?;
    Ok(value.filter(|value| !(optional && value.is_nullish())))
}

/// `object.name(..args)`: a standard method of the object's kind, or a
/// function the object holds.
fn call_member(
    callee: &Expr,
    object: &Value,
    name: &str,
    args: &[Element],
    optional: bool,
    scope: &Rc<Scope>,
) -> Res<Option<Value>> {
    if let Some(method) = method_of(object, name) {
        return call_method(method, object, &arguments(args, scope)?).map(Some);
    }
    let function = get_property(object, name)?;
    call_found(callee, &function, args, optional, scope)
}

fn call_found(
    callee: &Expr,
    function: &Value,
    args: &[Element],
    optional: bool,
    scope: &Rc<Scope>,
) -> Res<Option<Value>> {
    if optional && function.is_nullish() {
        return Ok(None);
    }
    let args = arguments(args, scope)?;
    if !function.is_callable() {
        return Err(render::not_a_function(callee));
    }
    call_value(function, &args).map(Some)
}

fn call(callee: &Expr, args: &[Element], optional: bool, scope: &Rc<Scope>) -> Res<Option<Value>> {
    let (object, name) = match callee {
        Expr::Member {
            object,
            name,
            optional: link_optional,
        } => match linked_object(object, *link_optional, scope)? {
            Some(object) => (object, name.clone()),
            None => return Ok(None),
        },
        Expr::Index {
            object,
            index,
            optional: link_optional,
        } => match linked_object(object, *link_optional, scope)? {
            Some(object) => (object, eval(index, scope)?.to_key()?),
            None => return Ok(None),
        },
        other => {
            return match link(other, scope)? {
                Some(function) => call_found(callee, &function, args, optional, scope),
                None => Ok(None),
            }
        }
    };
    call_member(callee, &object, &name, args, optional, scope)
}

/// `function(..args)`, for a value that is a function.
pub fn call_value(function: &Value, args: &[Value]) -> Res<Value> {
    match function {
        Value::Closure(closure) => call_closure(closure, args),
        Value::Global(global) => call_global(*global, args),
        Value::Native(native) => native(args),
        other => Err(render::callback_not_a_function(other)),
    }
}

fn call_closure(closure: &Closure, args: &[Value]) -> Res<Value> {
    let scope = Scope::inside(&closure.scope);
    parameters(&closure.def.params, args, &scope)?;
    match closure.def.body()? {
        Body::Expr(expr) => eval(expr, &scope),
        Body::Block(statements) => Ok(match exec_all(statements, &scope)? {
            Flow::Return(value) => value,
            _ => Value::Undefined,
        }),
    }
}

// ---------------------------------------------------------------------------
// Bindings
// ---------------------------------------------------------------------------

/// Where a destructured value came from, which is what the error quotes.
#[derive(Clone, Copy)]
enum Origin<'a> {
    /// `const {a} = expr`.
    Declared(&'a Expr),
    /// A parameter, or a part of a larger pattern: no code to quote.
    Unnamed,
    /// The item of a `for .. of` loop.
    LoopItem,
}

/// A value, or the default written beside it when the value is undefined.
fn or_default(value: Value, default: Option<&Expr>, scope: &Rc<Scope>) -> Res<Value> {
    match default {
        Some(default) if matches!(value, Value::Undefined) => eval(default, scope),
        _ => Ok(value),
    }
}

fn array_refusal(value: &Value, origin: Origin<'_>) -> String {
    match origin {
        Origin::Declared(expr) => render::array_pattern_not_iterable(expr, value),
        Origin::Unnamed => render::value_not_iterable(value),
        Origin::LoopItem => ".for is not iterable".to_string(),
    }
}

fn bind_array(
    items: &[ArrayPatternItem],
    value: &Value,
    origin: Origin<'_>,
    scope: &Rc<Scope>,
) -> Res<()> {
    let values = iterate(value).ok_or_else(|| array_refusal(value, origin))?;
    for (index, item) in items.iter().enumerate() {
        match item {
            ArrayPatternItem::Hole => {}
            ArrayPatternItem::Item(pattern, default) => {
                let found = values.get(index).cloned().unwrap_or(Value::Undefined);
                let found = or_default(found, default.as_ref(), scope)?;
                bind(pattern, found, Origin::Unnamed, scope)?;
            }
            ArrayPatternItem::Rest(pattern) => {
                let rest = values.get(index..).unwrap_or_default().to_vec();
                bind(pattern, Value::array(rest), Origin::Unnamed, scope)?;
            }
        }
    }
    Ok(())
}

/// Node names the first property of the pattern, unless that one has a
/// default: then the message is that of reading the property.
fn object_refusal(items: &[ObjectPatternItem], value: &Value, origin: Origin<'_>) -> Res<String> {
    let what = value.to_text()?;
    let source = match origin {
        Origin::Declared(expr) => render::code(expr),
        Origin::LoopItem => ".for".to_string(),
        Origin::Unnamed if matches!(value, Value::Null) => "object null".to_string(),
        Origin::Unnamed => what.clone(),
    };
    Ok(match items.first() {
        Some(ObjectPatternItem::Key(key, _, None)) => {
            format!("Cannot destructure property '{key}' of '{source}' as it is {what}.")
        }
        Some(ObjectPatternItem::Key(key, _, Some(_))) => {
            format!("Cannot read properties of {what} (reading '{key}')")
        }
        _ => format!("Cannot destructure '{source}' as it is {what}."),
    })
}

fn bind_object(
    items: &[ObjectPatternItem],
    value: &Value,
    origin: Origin<'_>,
    scope: &Rc<Scope>,
) -> Res<()> {
    if value.is_nullish() {
        return Err(object_refusal(items, value, origin)?);
    }
    let mut taken: Vec<&Name> = Vec::new();
    for item in items {
        match item {
            ObjectPatternItem::Key(key, pattern, default) => {
                let found = get_property(value, key)?;
                let found = or_default(found, default.as_ref(), scope)?;
                bind(pattern, found, Origin::Unnamed, scope)?;
                taken.push(key);
            }
            ObjectPatternItem::Rest(pattern) => {
                let rest: ObjectMap = entries_of(value)
                    .into_iter()
                    .filter(|(key, _)| !taken.contains(&key))
                    .collect();
                bind(pattern, Value::object(rest), Origin::Unnamed, scope)?;
            }
        }
    }
    Ok(())
}

/// Declare what a pattern names, taking it from a value.
fn bind(pattern: &Pattern, value: Value, origin: Origin<'_>, scope: &Rc<Scope>) -> Res<()> {
    match pattern {
        Pattern::Ident(name) => {
            scope.declare(name, value);
            Ok(())
        }
        Pattern::Array(items) => bind_array(items, &value, origin, scope),
        Pattern::Object(items) => bind_object(items, &value, origin, scope),
    }
}

fn parameters(params: &[Param], args: &[Value], scope: &Rc<Scope>) -> Res<()> {
    for (index, param) in params.iter().enumerate() {
        match param {
            Param::Item(pattern, default) => {
                let given = args.get(index).cloned().unwrap_or(Value::Undefined);
                let given = or_default(given, default.as_ref(), scope)?;
                bind(pattern, given, Origin::Unnamed, scope)?;
            }
            Param::Rest(pattern) => {
                let rest = args.get(index..).unwrap_or_default().to_vec();
                bind(pattern, Value::array(rest), Origin::Unnamed, scope)?;
            }
        }
    }
    Ok(())
}

// ---------------------------------------------------------------------------
// Statements
// ---------------------------------------------------------------------------

fn declare(declarations: &[(Pattern, Option<Expr>)], scope: &Rc<Scope>) -> Res<()> {
    for (pattern, initial) in declarations {
        match initial {
            Some(expr) => bind(pattern, eval(expr, scope)?, Origin::Declared(expr), scope)?,
            None => bind(pattern, Value::Undefined, Origin::Unnamed, scope)?,
        }
    }
    Ok(())
}

/// `for (const pattern of items) body`: each pass has its own variables.
fn for_of(pattern: &Pattern, items: &Expr, body: &Stmt, scope: &Rc<Scope>) -> Res<Flow> {
    let subject = eval(items, scope)?;
    let values = iterate(&subject).ok_or_else(|| render::not_iterable(items, &subject))?;
    for value in values {
        let pass = Scope::inside(scope);
        bind(pattern, value, Origin::LoopItem, &pass)?;
        match exec(body, &pass)? {
            Flow::Next | Flow::Continue => {}
            Flow::Break => break,
            returned => return Ok(returned),
        }
    }
    Ok(Flow::Next)
}

/// Whether a loop goes on: a condition left out always holds.
fn holds(test: Option<&Expr>, scope: &Rc<Scope>) -> Res<bool> {
    test.map_or(Ok(true), |test| Ok(eval(test, scope)?.truthy()))
}

/// `for (init; test; step) body`.
fn for_loop(
    init: Option<&Stmt>,
    test: Option<&Expr>,
    step: Option<&Expr>,
    body: &Stmt,
    scope: &Rc<Scope>,
) -> Res<Flow> {
    let mut pass = Scope::inside(scope);
    if let Some(init) = init {
        exec(init, &pass)?;
    }
    while holds(test, &pass)? {
        match exec(body, &pass)? {
            Flow::Next | Flow::Continue => {}
            Flow::Break => break,
            returned => return Ok(returned),
        }
        pass = pass.next_pass();
        if let Some(step) = step {
            eval(step, &pass)?;
        }
    }
    Ok(Flow::Next)
}

/// The statements of one block, function declarations first: JavaScript lets
/// a block call a function it declares further down.
fn exec_all(statements: &[Stmt], scope: &Rc<Scope>) -> Res<Flow> {
    for statement in statements {
        if let Stmt::Function(name, def) = statement {
            scope.declare(name, closure(def, scope));
        }
    }
    for statement in statements {
        match exec(statement, scope)? {
            Flow::Next => {}
            ended => return Ok(ended),
        }
    }
    Ok(Flow::Next)
}

/// `try { .. } catch { .. }`. What this evaluator cannot do is no error of
/// the code it runs, and nothing catches it.
fn attempt(block: &Stmt, caught: &Stmt, scope: &Rc<Scope>) -> Res<Flow> {
    match exec(block, scope) {
        Err(message) if !message.starts_with("unsupported") => exec(caught, scope),
        ended => ended,
    }
}

/// Run one statement.
pub fn exec(statement: &Stmt, scope: &Rc<Scope>) -> Res<Flow> {
    match statement {
        Stmt::Var(declarations) => declare(declarations, scope).map(|()| Flow::Next),
        Stmt::Return(None) => Ok(Flow::Return(Value::Undefined)),
        Stmt::Return(Some(value)) => eval(value, scope).map(Flow::Return),
        Stmt::If(test, yes, no) => {
            if eval(test, scope)?.truthy() {
                return exec(yes, scope);
            }
            no.as_ref().map_or(Ok(Flow::Next), |no| exec(no, scope))
        }
        Stmt::Block(statements) => exec_all(statements, &Scope::inside(scope)),
        Stmt::Expr(expr) => eval(expr, scope).map(|_| Flow::Next),
        Stmt::ForOf(pattern, items, body) => for_of(pattern, items, body, scope),
        Stmt::For(init, test, step, body) => {
            for_loop(init.as_deref(), test.as_ref(), step.as_ref(), body, scope)
        }
        Stmt::Continue => Ok(Flow::Continue),
        Stmt::Break => Ok(Flow::Break),
        Stmt::Try(block, caught) => attempt(block, caught, scope),
        Stmt::Throw(error) => {
            let error = eval(error, scope)?;
            Err(get_property(&error, "message")?.to_text()?)
        }
        // Declared before the block's first statement ran.
        Stmt::Function(..) => Ok(Flow::Next),
    }
}
