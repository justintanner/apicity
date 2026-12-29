//! JavaScript's operators over the evaluator's values.

use std::cmp::Ordering;

use super::ast::{BinaryOp, UnaryOp};
use super::value::{has_property, instance_of, loose_eq, strict_eq, to_primitive, Res, Value};

/// `left + right`: text when either side is text, else a sum.
fn add(left: &Value, right: &Value) -> Res<Value> {
    let (left, right) = (to_primitive(left)?, to_primitive(right)?);
    if matches!(left, Value::Str(_)) || matches!(right, Value::Str(_)) {
        let text = format!("{}{}", left.to_text()?, right.to_text()?);
        return Ok(Value::str(&text));
    }
    Ok(Value::Number(left.to_number()? + right.to_number()?))
}

/// The order `<` and its relatives compare by: two texts by their UTF-16
/// units, anything else as numbers. `None` when a side is NaN.
fn order(left: &Value, right: &Value) -> Res<Option<Ordering>> {
    let (left, right) = (to_primitive(left)?, to_primitive(right)?);
    if let (Value::Str(a), Value::Str(b)) = (&left, &right) {
        return Ok(Some(a.encode_utf16().cmp(b.encode_utf16())));
    }
    Ok(left.to_number()?.partial_cmp(&right.to_number()?))
}

fn compare(left: &Value, right: &Value, accepts: fn(Ordering) -> bool) -> Res<Value> {
    order(left, right).map(|order| Value::Bool(order.is_some_and(accepts)))
}

fn arithmetic(left: &Value, right: &Value, apply: fn(f64, f64) -> f64) -> Res<Value> {
    Ok(Value::Number(apply(left.to_number()?, right.to_number()?)))
}

/// `left op right`, both sides already evaluated.
pub fn binary(op: BinaryOp, left: &Value, right: &Value) -> Res<Value> {
    match op {
        BinaryOp::StrictEq => Ok(Value::Bool(strict_eq(left, right))),
        BinaryOp::StrictNe => Ok(Value::Bool(!strict_eq(left, right))),
        BinaryOp::LooseEq => loose_eq(left, right).map(Value::Bool),
        BinaryOp::LooseNe => loose_eq(left, right).map(|equal| Value::Bool(!equal)),
        BinaryOp::Lt => compare(left, right, Ordering::is_lt),
        BinaryOp::Gt => compare(left, right, Ordering::is_gt),
        BinaryOp::Le => compare(left, right, Ordering::is_le),
        BinaryOp::Ge => compare(left, right, Ordering::is_ge),
        BinaryOp::Add => add(left, right),
        BinaryOp::Sub => arithmetic(left, right, |a, b| a - b),
        BinaryOp::Mul => arithmetic(left, right, |a, b| a * b),
        BinaryOp::Div => arithmetic(left, right, |a, b| a / b),
        BinaryOp::Rem => arithmetic(left, right, |a, b| a % b),
        BinaryOp::Pow => arithmetic(left, right, f64::powf),
        BinaryOp::In => has_property(right, left).map(Value::Bool),
        BinaryOp::InstanceOf => instance_of(left, right).map(Value::Bool),
    }
}

/// `op operand`.
pub fn unary(op: UnaryOp, operand: &Value) -> Res<Value> {
    Ok(match op {
        UnaryOp::Not => Value::Bool(!operand.truthy()),
        UnaryOp::Neg => Value::Number(-operand.to_number()?),
        UnaryOp::Pos => Value::Number(operand.to_number()?),
        UnaryOp::Typeof => Value::str(operand.type_of()),
    })
}
