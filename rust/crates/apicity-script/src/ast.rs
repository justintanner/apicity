//! The expression trees `rust/migrate/lib/tree.mjs` writes, as types.
//!
//! A tree arrives as JSON: a node is a scalar or an array whose first item
//! names it (the exporter documents every node). The readers here turn that
//! into the types the evaluator walks, and refuse a node they do not know
//! with an error that names it, so a construct the exporter starts to write
//! cannot be evaluated wrong.
//!
//! A function's body stays raw text until the function is first called:
//! reading a table row does not read the bodies of the functions in it.

use std::cell::OnceCell;
use std::fmt;
use std::rc::Rc;

use serde::de::{self, Deserialize, Deserializer, SeqAccess, Visitor};
use serde_json::value::RawValue;

/// An identifier or property name, shared instead of copied.
pub type Name = Rc<str>;

/// A binary operator that always evaluates both sides.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum BinaryOp {
    StrictEq,
    StrictNe,
    LooseEq,
    LooseNe,
    Lt,
    Gt,
    Le,
    Ge,
    Add,
    Sub,
    Mul,
    Div,
    Rem,
    Pow,
    In,
    InstanceOf,
}

impl BinaryOp {
    fn parse(text: &str) -> Option<Self> {
        Some(match text {
            "===" => Self::StrictEq,
            "!==" => Self::StrictNe,
            "==" => Self::LooseEq,
            "!=" => Self::LooseNe,
            "<" => Self::Lt,
            ">" => Self::Gt,
            "<=" => Self::Le,
            ">=" => Self::Ge,
            "+" => Self::Add,
            "-" => Self::Sub,
            "*" => Self::Mul,
            "/" => Self::Div,
            "%" => Self::Rem,
            "**" => Self::Pow,
            "in" => Self::In,
            "instanceof" => Self::InstanceOf,
            _ => return None,
        })
    }

    /// The operator as JavaScript writes it.
    pub fn symbol(self) -> &'static str {
        match self {
            Self::StrictEq => "===",
            Self::StrictNe => "!==",
            Self::LooseEq => "==",
            Self::LooseNe => "!=",
            Self::Lt => "<",
            Self::Gt => ">",
            Self::Le => "<=",
            Self::Ge => ">=",
            Self::Add => "+",
            Self::Sub => "-",
            Self::Mul => "*",
            Self::Div => "/",
            Self::Rem => "%",
            Self::Pow => "**",
            Self::In => "in",
            Self::InstanceOf => "instanceof",
        }
    }
}

/// An operator that may leave its right side unevaluated.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum LogicalOp {
    And,
    Or,
    Nullish,
}

impl LogicalOp {
    /// The operator as JavaScript writes it.
    pub fn symbol(self) -> &'static str {
        match self {
            Self::And => "&&",
            Self::Or => "||",
            Self::Nullish => "??",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum UnaryOp {
    Not,
    Neg,
    Pos,
    Typeof,
}

/// `=` and the compound assignments.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AssignOp {
    Set,
    Add,
    Sub,
    Mul,
    Div,
    Nullish,
    Or,
    And,
}

impl AssignOp {
    fn parse(text: &str) -> Option<Self> {
        Some(match text {
            "=" => Self::Set,
            "+=" => Self::Add,
            "-=" => Self::Sub,
            "*=" => Self::Mul,
            "/=" => Self::Div,
            "??=" => Self::Nullish,
            "||=" => Self::Or,
            "&&=" => Self::And,
            _ => return None,
        })
    }
}

/// An item of an array literal or an argument list.
#[derive(Debug)]
pub enum Element {
    Item(Expr),
    Spread(Expr),
    Hole,
}

/// One property of an object literal.
#[derive(Debug)]
pub enum Property {
    Named(Name, Expr),
    Computed(Expr, Expr),
    Spread(Expr),
}

#[derive(Debug)]
pub enum Expr {
    Number(f64),
    Text(Name),
    Bool(bool),
    Null,
    Ident(Name),
    Template(Name, Vec<(Expr, Name)>),
    Array(Vec<Element>),
    Object(Vec<Property>),
    Function(Rc<FunctionDef>),
    Member {
        object: Box<Expr>,
        name: Name,
        optional: bool,
    },
    Index {
        object: Box<Expr>,
        index: Box<Expr>,
        optional: bool,
    },
    Call {
        callee: Box<Expr>,
        args: Vec<Element>,
        optional: bool,
    },
    /// Parentheses that end an optional chain: `(a?.b).c`.
    Paren(Box<Expr>),
    New(Name, Vec<Element>),
    Binary(BinaryOp, Box<Expr>, Box<Expr>),
    Logical(LogicalOp, Box<Expr>, Box<Expr>),
    Unary(UnaryOp, Box<Expr>),
    Conditional(Box<Expr>, Box<Expr>, Box<Expr>),
    Assign(AssignOp, Box<Expr>, Box<Expr>),
    Update {
        target: Box<Expr>,
        prefix: bool,
        delta: f64,
    },
    Regex(Name, Name),
}

#[derive(Debug)]
pub enum Stmt {
    Var(Vec<(Pattern, Option<Expr>)>),
    Return(Option<Expr>),
    If(Expr, Box<Stmt>, Option<Box<Stmt>>),
    Block(Vec<Stmt>),
    Expr(Expr),
    ForOf(Pattern, Expr, Box<Stmt>),
    For(Option<Box<Stmt>>, Option<Expr>, Option<Expr>, Box<Stmt>),
    Continue,
    Break,
    Function(Name, Rc<FunctionDef>),
    /// A block, and the one that runs when it throws.
    Try(Box<Stmt>, Box<Stmt>),
    Throw(Expr),
}

/// What a declaration, a parameter or a loop binds.
#[derive(Debug)]
pub enum Pattern {
    Ident(Name),
    Array(Vec<ArrayPatternItem>),
    Object(Vec<ObjectPatternItem>),
}

#[derive(Debug)]
pub enum ArrayPatternItem {
    Item(Pattern, Option<Expr>),
    Rest(Pattern),
    Hole,
}

#[derive(Debug)]
pub enum ObjectPatternItem {
    Key(Name, Pattern, Option<Expr>),
    Rest(Pattern),
}

#[derive(Debug)]
pub enum Param {
    Item(Pattern, Option<Expr>),
    Rest(Pattern),
}

/// A function body: one expression, or statements.
#[derive(Debug)]
pub enum Body {
    Expr(Expr),
    Block(Vec<Stmt>),
}

/// A function as written: its parameters, and its body as raw text until the
/// first call needs it.
pub struct FunctionDef {
    pub params: Vec<Param>,
    raw_body: &'static RawValue,
    body: OnceCell<Body>,
}

impl fmt::Debug for FunctionDef {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("FunctionDef")
            .field("params", &self.params)
            .finish_non_exhaustive()
    }
}

impl FunctionDef {
    /// The body, read from its text the first time it is asked for.
    pub fn body(&self) -> Result<&Body, String> {
        if let Some(body) = self.body.get() {
            return Ok(body);
        }
        let body: Body = serde_json::from_str(self.raw_body.get())
            .map_err(|error| format!("a function body does not read: {error}"))?;
        Ok(self.body.get_or_init(|| body))
    }
}

/// Read one tree from its text.
pub fn parse_expr(text: &'static str) -> Result<Expr, String> {
    serde_json::from_str(text).map_err(|error| format!("an expression does not read: {error}"))
}

/// Read one statement from its text.
pub fn parse_stmt(text: &'static str) -> Result<Stmt, String> {
    serde_json::from_str(text).map_err(|error| format!("a statement does not read: {error}"))
}

/// Read a function (`["f", params, body]`) from its text.
pub fn parse_function(text: &'static str) -> Result<Rc<FunctionDef>, String> {
    match parse_expr(text)? {
        Expr::Function(def) => Ok(def),
        other => Err(format!("expected a function, found {other:?}")),
    }
}

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

/// The first item of a node: its name.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Tag {
    Null,
    I,
    Template,
    Array,
    Object,
    Function,
    Member,
    OptionalMember,
    Index,
    OptionalIndex,
    Call,
    OptionalCall,
    Paren,
    New,
    Binary,
    And,
    Or,
    Nullish,
    Not,
    Neg,
    Pos,
    Typeof,
    Conditional,
    Assign,
    Update,
    Regex,
    Spread,
    Hole,
    P,
    C,
    S,
    E,
    Block,
    Var,
    Return,
    If,
    X,
    ForOf,
    For,
    Continue,
    Break,
    Fn,
    Try,
    Throw,
    ArrayPattern,
    ObjectPattern,
    R,
    H,
    K,
}

impl Tag {
    fn parse(text: &str) -> Option<Self> {
        Some(match text {
            "null" => Self::Null,
            "i" => Self::I,
            "t" => Self::Template,
            "a" => Self::Array,
            "o" => Self::Object,
            "f" => Self::Function,
            "." => Self::Member,
            "?." => Self::OptionalMember,
            "[]" => Self::Index,
            "?[]" => Self::OptionalIndex,
            "()" => Self::Call,
            "?()" => Self::OptionalCall,
            "paren" => Self::Paren,
            "new" => Self::New,
            "bin" => Self::Binary,
            "&&" => Self::And,
            "||" => Self::Or,
            "??" => Self::Nullish,
            "!" => Self::Not,
            "neg" => Self::Neg,
            "pos" => Self::Pos,
            "typeof" => Self::Typeof,
            "?:" => Self::Conditional,
            "=" => Self::Assign,
            "++" => Self::Update,
            "re" => Self::Regex,
            "..." => Self::Spread,
            "hole" => Self::Hole,
            "p" => Self::P,
            "c" => Self::C,
            "s" => Self::S,
            "e" => Self::E,
            "blk" => Self::Block,
            "var" => Self::Var,
            "ret" => Self::Return,
            "if" => Self::If,
            "x" => Self::X,
            "forof" => Self::ForOf,
            "for" => Self::For,
            "cont" => Self::Continue,
            "brk" => Self::Break,
            "fn" => Self::Fn,
            "try" => Self::Try,
            "throw" => Self::Throw,
            "pa" => Self::ArrayPattern,
            "po" => Self::ObjectPattern,
            "r" => Self::R,
            "h" => Self::H,
            "k" => Self::K,
            _ => return None,
        })
    }
}

struct TagVisitor;

impl Visitor<'_> for TagVisitor {
    type Value = Tag;

    fn expecting(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("the name of a node")
    }

    fn visit_str<E: de::Error>(self, text: &str) -> Result<Tag, E> {
        Tag::parse(text).ok_or_else(|| E::custom(format!("unknown node {text:?}")))
    }
}

impl<'de> Deserialize<'de> for Tag {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        deserializer.deserialize_str(TagVisitor)
    }
}

/// The next item of a node, which must be there.
fn item<'de, A, T>(seq: &mut A, what: &str) -> Result<T, A::Error>
where
    A: SeqAccess<'de>,
    T: Deserialize<'de>,
{
    seq.next_element::<T>()?
        .ok_or_else(|| de::Error::custom(format!("a node is missing {what}")))
}

fn name<'de, A: SeqAccess<'de>>(seq: &mut A, what: &str) -> Result<Name, A::Error> {
    let text: String = item(seq, what)?;
    Ok(Rc::from(text))
}

fn boxed<'de, A, T>(seq: &mut A, what: &str) -> Result<Box<T>, A::Error>
where
    A: SeqAccess<'de>,
    T: Deserialize<'de>,
{
    Ok(Box::new(item(seq, what)?))
}

fn unexpected<E: de::Error, T>(tag: Tag, place: &str) -> Result<T, E> {
    Err(E::custom(format!("{tag:?} is not {place}")))
}

/// A template literal's spans: an expression and the text after it.
struct Span(Expr, Name);

impl<'de: 'static> Deserialize<'de> for Span {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        let (expr, text): (Expr, String) = Deserialize::deserialize(deserializer)?;
        Ok(Span(expr, Rc::from(text)))
    }
}

fn member<'de: 'static, A: SeqAccess<'de>>(seq: &mut A, optional: bool) -> Result<Expr, A::Error> {
    Ok(Expr::Member {
        object: boxed(seq, "an object")?,
        name: name(seq, "a property name")?,
        optional,
    })
}

fn index<'de: 'static, A: SeqAccess<'de>>(seq: &mut A, optional: bool) -> Result<Expr, A::Error> {
    Ok(Expr::Index {
        object: boxed(seq, "an object")?,
        index: boxed(seq, "an index")?,
        optional,
    })
}

fn call<'de: 'static, A: SeqAccess<'de>>(seq: &mut A, optional: bool) -> Result<Expr, A::Error> {
    Ok(Expr::Call {
        callee: boxed(seq, "a callee")?,
        args: item(seq, "arguments")?,
        optional,
    })
}

fn logical<'de: 'static, A: SeqAccess<'de>>(seq: &mut A, op: LogicalOp) -> Result<Expr, A::Error> {
    Ok(Expr::Logical(
        op,
        boxed(seq, "a left side")?,
        boxed(seq, "a right side")?,
    ))
}

fn unary<'de: 'static, A: SeqAccess<'de>>(seq: &mut A, op: UnaryOp) -> Result<Expr, A::Error> {
    Ok(Expr::Unary(op, boxed(seq, "an operand")?))
}

fn binary<'de: 'static, A: SeqAccess<'de>>(seq: &mut A) -> Result<Expr, A::Error> {
    let symbol: String = item(seq, "an operator")?;
    let op = BinaryOp::parse(&symbol)
        .ok_or_else(|| de::Error::custom(format!("unknown operator {symbol:?}")))?;
    Ok(Expr::Binary(
        op,
        boxed(seq, "a left side")?,
        boxed(seq, "a right side")?,
    ))
}

fn assign<'de: 'static, A: SeqAccess<'de>>(seq: &mut A) -> Result<Expr, A::Error> {
    let symbol: String = item(seq, "an operator")?;
    let op = AssignOp::parse(&symbol)
        .ok_or_else(|| de::Error::custom(format!("unknown assignment {symbol:?}")))?;
    Ok(Expr::Assign(
        op,
        boxed(seq, "a target")?,
        boxed(seq, "a value")?,
    ))
}

fn template<'de: 'static, A: SeqAccess<'de>>(seq: &mut A) -> Result<Expr, A::Error> {
    let head = name(seq, "a template head")?;
    let spans: Vec<Span> = item(seq, "template spans")?;
    let spans = spans
        .into_iter()
        .map(|Span(expr, text)| (expr, text))
        .collect();
    Ok(Expr::Template(head, spans))
}

fn function<'de: 'static, A: SeqAccess<'de>>(seq: &mut A) -> Result<Rc<FunctionDef>, A::Error> {
    let params: Vec<Param> = item(seq, "parameters")?;
    let raw_body: &'static RawValue = item::<A, &'de RawValue>(seq, "a body")?;
    Ok(Rc::new(FunctionDef {
        params,
        raw_body,
        body: OnceCell::new(),
    }))
}

/// The rest of an expression node whose name has been read.
fn expr_node<'de: 'static, A: SeqAccess<'de>>(tag: Tag, seq: &mut A) -> Result<Expr, A::Error> {
    match tag {
        Tag::Null => Ok(Expr::Null),
        Tag::I => Ok(Expr::Ident(name(seq, "an identifier")?)),
        Tag::Template => template(seq),
        Tag::Array => Ok(Expr::Array(item(seq, "array items")?)),
        Tag::Object => Ok(Expr::Object(item(seq, "properties")?)),
        Tag::Function => Ok(Expr::Function(function(seq)?)),
        Tag::Member => member(seq, false),
        Tag::OptionalMember => member(seq, true),
        Tag::Index => index(seq, false),
        Tag::OptionalIndex => index(seq, true),
        Tag::Call => call(seq, false),
        Tag::OptionalCall => call(seq, true),
        Tag::Paren => Ok(Expr::Paren(boxed(seq, "an expression")?)),
        Tag::New => Ok(Expr::New(
            name(seq, "a constructor")?,
            item(seq, "arguments")?,
        )),
        Tag::Binary => binary(seq),
        Tag::And => logical(seq, LogicalOp::And),
        Tag::Or => logical(seq, LogicalOp::Or),
        Tag::Nullish => logical(seq, LogicalOp::Nullish),
        Tag::Not => unary(seq, UnaryOp::Not),
        Tag::Neg => unary(seq, UnaryOp::Neg),
        Tag::Pos => unary(seq, UnaryOp::Pos),
        Tag::Typeof => unary(seq, UnaryOp::Typeof),
        Tag::Conditional => Ok(Expr::Conditional(
            boxed(seq, "a condition")?,
            boxed(seq, "a value")?,
            boxed(seq, "a value")?,
        )),
        Tag::Assign => assign(seq),
        Tag::Update => Ok(Expr::Update {
            target: boxed(seq, "a target")?,
            prefix: item(seq, "a prefix flag")?,
            delta: item(seq, "a step")?,
        }),
        Tag::Regex => Ok(Expr::Regex(name(seq, "a pattern")?, name(seq, "flags")?)),
        other => unexpected(other, "an expression"),
    }
}

struct ExprVisitor;

impl<'de: 'static> Visitor<'de> for ExprVisitor {
    type Value = Expr;

    fn expecting(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("an expression")
    }

    fn visit_bool<E: de::Error>(self, flag: bool) -> Result<Expr, E> {
        Ok(Expr::Bool(flag))
    }

    fn visit_f64<E: de::Error>(self, number: f64) -> Result<Expr, E> {
        Ok(Expr::Number(number))
    }

    fn visit_i64<E: de::Error>(self, number: i64) -> Result<Expr, E> {
        Ok(Expr::Number(number as f64))
    }

    fn visit_u64<E: de::Error>(self, number: u64) -> Result<Expr, E> {
        Ok(Expr::Number(number as f64))
    }

    fn visit_str<E: de::Error>(self, text: &str) -> Result<Expr, E> {
        Ok(Expr::Text(Rc::from(text)))
    }

    fn visit_seq<A: SeqAccess<'de>>(self, mut seq: A) -> Result<Expr, A::Error> {
        let tag: Tag = item(&mut seq, "a name")?;
        expr_node(tag, &mut seq)
    }
}

impl<'de: 'static> Deserialize<'de> for Expr {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        deserializer.deserialize_any(ExprVisitor)
    }
}

struct ElementVisitor;

impl<'de: 'static> Visitor<'de> for ElementVisitor {
    type Value = Element;

    fn expecting(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("an array item or an argument")
    }

    fn visit_bool<E: de::Error>(self, flag: bool) -> Result<Element, E> {
        Ok(Element::Item(Expr::Bool(flag)))
    }

    fn visit_f64<E: de::Error>(self, number: f64) -> Result<Element, E> {
        Ok(Element::Item(Expr::Number(number)))
    }

    fn visit_i64<E: de::Error>(self, number: i64) -> Result<Element, E> {
        Ok(Element::Item(Expr::Number(number as f64)))
    }

    fn visit_u64<E: de::Error>(self, number: u64) -> Result<Element, E> {
        Ok(Element::Item(Expr::Number(number as f64)))
    }

    fn visit_str<E: de::Error>(self, text: &str) -> Result<Element, E> {
        Ok(Element::Item(Expr::Text(Rc::from(text))))
    }

    fn visit_seq<A: SeqAccess<'de>>(self, mut seq: A) -> Result<Element, A::Error> {
        let tag: Tag = item(&mut seq, "a name")?;
        match tag {
            Tag::Spread => Ok(Element::Spread(item(&mut seq, "a spread value")?)),
            Tag::Hole => Ok(Element::Hole),
            other => Ok(Element::Item(expr_node(other, &mut seq)?)),
        }
    }
}

impl<'de: 'static> Deserialize<'de> for Element {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        deserializer.deserialize_any(ElementVisitor)
    }
}

/// A reader for a type that is always a named node.
macro_rules! node_reader {
    ($type:ty, $visitor:ident, $what:literal, |$tag:ident, $seq:ident| $body:expr) => {
        struct $visitor;

        impl<'de: 'static> Visitor<'de> for $visitor {
            type Value = $type;

            fn expecting(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
                formatter.write_str($what)
            }

            fn visit_seq<A: SeqAccess<'de>>(self, mut seq: A) -> Result<$type, A::Error> {
                let $tag: Tag = item(&mut seq, "a name")?;
                let $seq = &mut seq;
                $body
            }
        }

        impl<'de: 'static> Deserialize<'de> for $type {
            fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
                deserializer.deserialize_seq($visitor)
            }
        }
    };
}

node_reader!(
    Property,
    PropertyVisitor,
    "an object property",
    |tag, seq| {
        match tag {
            Tag::P => Ok(Property::Named(name(seq, "a key")?, item(seq, "a value")?)),
            Tag::C => Ok(Property::Computed(
                item(seq, "a key")?,
                item(seq, "a value")?,
            )),
            Tag::S => Ok(Property::Spread(item(seq, "a spread value")?)),
            other => unexpected(other, "an object property"),
        }
    }
);

node_reader!(Pattern, PatternVisitor, "a binding pattern", |tag, seq| {
    match tag {
        Tag::I => Ok(Pattern::Ident(name(seq, "a name")?)),
        Tag::ArrayPattern => Ok(Pattern::Array(item(seq, "pattern items")?)),
        Tag::ObjectPattern => Ok(Pattern::Object(item(seq, "pattern items")?)),
        other => unexpected(other, "a binding pattern"),
    }
});

node_reader!(
    ArrayPatternItem,
    ArrayPatternItemVisitor,
    "an array pattern item",
    |tag, seq| {
        match tag {
            Tag::E => Ok(ArrayPatternItem::Item(
                item(seq, "a pattern")?,
                item(seq, "a default")?,
            )),
            Tag::R => Ok(ArrayPatternItem::Rest(item(seq, "a pattern")?)),
            Tag::H => Ok(ArrayPatternItem::Hole),
            other => unexpected(other, "an array pattern item"),
        }
    }
);

node_reader!(
    ObjectPatternItem,
    ObjectPatternItemVisitor,
    "an object pattern item",
    |tag, seq| {
        match tag {
            Tag::K => Ok(ObjectPatternItem::Key(
                name(seq, "a key")?,
                item(seq, "a pattern")?,
                item(seq, "a default")?,
            )),
            Tag::R => Ok(ObjectPatternItem::Rest(item(seq, "a pattern")?)),
            other => unexpected(other, "an object pattern item"),
        }
    }
);

node_reader!(Param, ParamVisitor, "a parameter", |tag, seq| {
    match tag {
        Tag::E => Ok(Param::Item(
            item(seq, "a pattern")?,
            item(seq, "a default")?,
        )),
        Tag::R => Ok(Param::Rest(item(seq, "a pattern")?)),
        other => unexpected(other, "a parameter"),
    }
});

node_reader!(Body, BodyVisitor, "a function body", |tag, seq| {
    match tag {
        Tag::E => Ok(Body::Expr(item(seq, "an expression")?)),
        Tag::Block => Ok(Body::Block(item(seq, "statements")?)),
        other => unexpected(other, "a function body"),
    }
});

fn optional_stmt<'de: 'static, A: SeqAccess<'de>>(
    seq: &mut A,
    what: &str,
) -> Result<Option<Box<Stmt>>, A::Error> {
    let stmt: Option<Stmt> = item(seq, what)?;
    Ok(stmt.map(Box::new))
}

node_reader!(Stmt, StmtVisitor, "a statement", |tag, seq| {
    match tag {
        Tag::Var => Ok(Stmt::Var(item(seq, "declarations")?)),
        Tag::Return => Ok(Stmt::Return(item(seq, "a value")?)),
        Tag::If => Ok(Stmt::If(
            item(seq, "a condition")?,
            boxed(seq, "a branch")?,
            optional_stmt(seq, "an else branch")?,
        )),
        Tag::Block => Ok(Stmt::Block(item(seq, "statements")?)),
        Tag::X => Ok(Stmt::Expr(item(seq, "an expression")?)),
        Tag::ForOf => Ok(Stmt::ForOf(
            item(seq, "a binding")?,
            item(seq, "an iterable")?,
            boxed(seq, "a body")?,
        )),
        Tag::For => Ok(Stmt::For(
            optional_stmt(seq, "an initializer")?,
            item(seq, "a condition")?,
            item(seq, "a step")?,
            boxed(seq, "a body")?,
        )),
        Tag::Continue => Ok(Stmt::Continue),
        Tag::Break => Ok(Stmt::Break),
        Tag::Try => Ok(Stmt::Try(boxed(seq, "a block")?, boxed(seq, "a block")?)),
        Tag::Throw => Ok(Stmt::Throw(item(seq, "an error")?)),
        Tag::Fn => {
            let name = name(seq, "a function name")?;
            match item::<_, Expr>(seq, "a function")? {
                Expr::Function(def) => Ok(Stmt::Function(name, def)),
                _ => Err(de::Error::custom(
                    "a function declaration without a function",
                )),
            }
        }
        other => unexpected(other, "a statement"),
    }
});
