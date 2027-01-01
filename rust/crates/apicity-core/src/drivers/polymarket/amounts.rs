//! An order's two amounts, from the price and size the caller named.
//!
//! The exchange takes whole base units (six decimals), so the provider
//! rounds the price to the market's tick, the size to two decimals, and the
//! product to a tick-dependent number of decimals, all in double arithmetic
//! and through `Number.prototype.toFixed`. The amounts are signed, so every
//! step here is the provider's step on the same double.
//!
//! The provider never checks that price and size are numbers. A string or
//! an array therefore travels through its arithmetic the way JavaScript
//! coerces it, sometimes to a valid order and sometimes to a `TypeError`;
//! [`Operand`] keeps such a value as written until an operation turns it
//! into a number, so both outcomes come out the same here.

use serde_json::Value;

use crate::error::Result;
use crate::json::js_coerce;

use super::errors::{cannot_read, js_error, not_a_function, plain_error};
use super::js::{self, Js};
use super::number;

/// The decimals each quantity is rounded to on one tick size.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Rounding {
    price: u32,
    size: u32,
    amount: u32,
}

/// A tick size the exchange uses, with its rounding.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Tick {
    /// The tick as `ROUNDING_CONFIG` spells it.
    text: &'static str,
    /// `Number(text)`: the lowest price, and one minus it the highest.
    min: f64,
    rounding: Rounding,
}

/// `ROUNDING_CONFIG`.
const TICKS: [Tick; 4] = [
    Tick {
        text: "0.1",
        min: 0.1,
        rounding: Rounding {
            price: 1,
            size: 2,
            amount: 3,
        },
    },
    Tick {
        text: "0.01",
        min: 0.01,
        rounding: Rounding {
            price: 2,
            size: 2,
            amount: 4,
        },
    },
    Tick {
        text: "0.001",
        min: 0.001,
        rounding: Rounding {
            price: 3,
            size: 2,
            amount: 5,
        },
    },
    Tick {
        text: "0.0001",
        min: 0.0001,
        rounding: Rounding {
            price: 4,
            size: 2,
            amount: 6,
        },
    },
];

/// `canonicalTickSize(value)`: the tick whose spelling `value.toString()`
/// gives.
///
/// The provider tests `s in ROUNDING_CONFIG`, which is also true for names
/// every object inherits (`"constructor"`); such a tick is refused here.
pub fn tick(value: Js) -> Result<&'static Tick> {
    if let Some(name) = js::nullish_name(value) {
        return Err(cannot_read(name, "toString"));
    }
    let text = js::text(value);
    TICKS
        .iter()
        .find(|tick| tick.text == text)
        .ok_or_else(|| plain_error(format!("Unsupported Polymarket tick size: {text}")))
}

/// A value inside the provider's arithmetic.
#[derive(Debug, Clone, Copy)]
enum Operand<'a> {
    /// Still what the caller wrote: a string, a boolean, an array or an
    /// object.
    Raw(&'a Value),
    Number(f64),
}

/// The price or size as the arithmetic first meets it. Its first use is
/// always `num.toString()`, which is where a missing or `null` one fails.
fn operand<'a>(value: Js<'a>) -> Result<Operand<'a>> {
    match value {
        None => Err(cannot_read("undefined", "toString")),
        Some(Value::Null) => Err(cannot_read("null", "toString")),
        Some(Value::Number(number)) => Ok(Operand::Number(number::from_json(number))),
        Some(other) => Ok(Operand::Raw(other)),
    }
}

/// What multiplication and comparison make of an operand.
fn as_number(operand: Operand) -> f64 {
    match operand {
        Operand::Number(value) => value,
        Operand::Raw(value) => number::from_value(Some(value)),
    }
}

/// `String(operand)`.
fn as_text(operand: Operand) -> String {
    match operand {
        Operand::Number(value) => number::to_text(value),
        Operand::Raw(value) => js_coerce(value),
    }
}

/// `decimalPlaces(num)`: how long the text after the first point of
/// `num.toString()` is; an integer has none.
fn decimal_places(operand: Operand) -> usize {
    if matches!(operand, Operand::Number(value) if number::is_integer(value)) {
        return 0;
    }
    as_text(operand).split('.').nth(1).map_or(0, js::length)
}

/// `roundNormal(num, decimals)`.
///
/// What is not a number only gets here with more decimals than allowed,
/// and `num + Number.EPSILON` then joins two texts that are no number.
fn round_normal(operand: Operand, decimals: u32) -> Operand {
    if decimal_places(operand) <= decimals as usize {
        return operand;
    }
    let Operand::Number(value) = operand else {
        return Operand::Number(f64::NAN);
    };
    let scale = number::power_of_ten(decimals);
    Operand::Number(number::round((value + f64::EPSILON) * scale) / scale)
}

/// `roundDown(num, decimals)`.
fn round_down(operand: Operand, decimals: u32) -> Operand {
    if decimal_places(operand) <= decimals as usize {
        return operand;
    }
    let scale = number::power_of_ten(decimals);
    Operand::Number((as_number(operand) * scale).floor() / scale)
}

/// `roundUp(num, decimals)`.
fn round_up(operand: Operand, decimals: u32) -> Operand {
    if decimal_places(operand) <= decimals as usize {
        return operand;
    }
    let scale = number::power_of_ten(decimals);
    Operand::Number((as_number(operand) * scale).ceil() / scale)
}

/// `assertPrice(price, tickSize)`.
fn assert_price(price: Operand, tick: &Tick) -> Result<()> {
    let value = as_number(price);
    let max = 1.0 - tick.min;
    if value < tick.min || value > max {
        return Err(plain_error(format!(
            "invalid price ({}), min: {} - max: {}",
            as_text(price),
            number::to_text(tick.min),
            number::to_text(max)
        )));
    }
    Ok(())
}

/// The product of the rounded size and price, cut to `decimals`: left
/// alone when it fits, else rounded up four decimals further out and, if
/// that still does not fit, rounded down.
fn fit(product: f64, decimals: u32) -> Operand<'static> {
    let product = Operand::Number(product);
    if decimal_places(product) <= decimals as usize {
        return product;
    }
    let raised = round_up(product, decimals + 4);
    if decimal_places(raised) <= decimals as usize {
        return raised;
    }
    round_down(raised, decimals)
}

/// `text.replace(/\.?0+$/, "")`: trailing zeros go, and a point they
/// leave bare goes with them.
fn without_trailing_zeros(text: &str) -> &str {
    let trimmed = text.trim_end_matches('0');
    if trimmed.len() == text.len() {
        return text;
    }
    trimmed.strip_suffix('.').unwrap_or(trimmed)
}

/// `decimalString(num, decimals)`. What is not a number has no `toFixed`.
fn decimal_string(operand: Operand, decimals: u32) -> Result<String> {
    let Operand::Number(value) = operand else {
        return Err(not_a_function("num.toFixed"));
    };
    let fixed = number::to_fixed(value, decimals);
    let short = without_trailing_zeros(&fixed);
    Ok(if short.is_empty() { "0" } else { short }.to_string())
}

fn all_digits(text: &str) -> bool {
    text.bytes().all(|byte| byte.is_ascii_digit())
}

/// ox's `/^-?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)$/`.
fn is_decimal_number(text: &str) -> bool {
    let unsigned = text.strip_prefix('-').unwrap_or(text);
    match unsigned.split_once('.') {
        None => !unsigned.is_empty() && all_digits(unsigned),
        Some((whole, fraction)) => {
            all_digits(whole) && all_digits(fraction) && !(whole.is_empty() && fraction.is_empty())
        }
    }
}

/// `parseUnits(text, 6).toString()` for a text with at most six decimals,
/// which is all `decimalString` produces: the amount in base units.
fn base_units(text: &str) -> Result<String> {
    if !is_decimal_number(text) {
        return Err(js_error(
            "Value.InvalidDecimalNumberError",
            format!("Value `{text}` is not a valid decimal number."),
        ));
    }
    let negative = text.starts_with('-');
    let unsigned = text.strip_prefix('-').unwrap_or(text);
    let (whole, fraction) = unsigned.split_once('.').unwrap_or((unsigned, ""));
    let fraction = fraction.trim_end_matches('0');
    let digits = format!("{whole}{fraction:0<6}");
    let digits = digits.trim_start_matches('0');
    if digits.is_empty() {
        return Ok("0".to_string());
    }
    Ok(format!("{}{digits}", if negative { "-" } else { "" }))
}

/// One amount: `parseUnits(decimalString(num, decimals), 6).toString()`.
fn amount(operand: Operand, decimals: u32) -> Result<String> {
    base_units(&decimal_string(operand, decimals)?)
}

/// What `orderAmounts` returns.
#[derive(Debug, Clone, PartialEq)]
pub struct Amounts {
    /// `"BUY"`, or `"SELL"` for anything else the caller wrote.
    pub side: &'static str,
    pub maker_amount: String,
    pub taker_amount: String,
}

/// `orderAmounts(req, tickSize)`.
///
/// A buy pays the product and receives the size; a sell is the reverse.
/// The price is checked before the size is read, and the maker amount is
/// computed before the taker amount, which decides the error a bad
/// request raises.
pub fn amounts(request: Js, tick: &Tick) -> Result<Amounts> {
    let rounding = tick.rounding;
    let price = round_normal(operand(js::get(request, "price"))?, rounding.price);
    assert_price(price, tick)?;
    let size = round_down(operand(js::get(request, "size"))?, rounding.size);
    let product = fit(as_number(size) * as_number(price), rounding.amount);
    let is_buy = js::get(request, "side").and_then(Value::as_str) == Some("BUY");
    if is_buy {
        return Ok(Amounts {
            side: "BUY",
            maker_amount: amount(product, rounding.amount)?,
            taker_amount: amount(size, rounding.size)?,
        });
    }
    Ok(Amounts {
        side: "SELL",
        maker_amount: amount(size, rounding.size)?,
        taker_amount: amount(product, rounding.amount)?,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn on_tick(size: Value) -> &'static Tick {
        tick(Some(&size)).unwrap()
    }

    /// `(maker, taker)` of an order on a one-cent market.
    fn cents(side: &str, price: Value, size: Value) -> Result<(String, String)> {
        let request = json!({"side": side, "price": price, "size": size});
        amounts(Some(&request), on_tick(json!(0.01)))
            .map(|found| (found.maker_amount, found.taker_amount))
    }

    /// The size as a caller's JSON text holds it: a number read one bit off
    /// would be cut to the next hundredth and signed as such.
    #[test]
    fn a_size_is_read_from_text_to_its_last_bit() {
        let size: Value = serde_json::from_str("93.19999999999999").unwrap();
        let (maker, taker) = cents("SELL", json!(0.5), size).unwrap();
        assert_eq!((maker.as_str(), taker.as_str()), ("93190000", "46595000"));
    }

    fn error_text(result: Result<(String, String)>) -> String {
        let error = result.unwrap_err();
        format!("{}: {}", error.name.unwrap_or_default(), error.message)
    }

    /// The oracle's amounts for each tick size and side, in the three ways a
    /// product is handled: it fits, it fits once rounded up further out, or
    /// it has to be cut.
    #[test]
    fn amounts_are_rounded_as_the_provider_rounds_them() {
        let rows = [
            // It fits.
            (0.1, "BUY", 0.24, 7875.7352, "1575146000", "7875730000"),
            (0.1, "SELL", 0.37089, 87.08, "87080000", "34832000"),
            (0.01, "BUY", 0.348, 0.5, "175000", "500000"),
            (0.01, "SELL", 0.803, 639.5, "639500000", "511600000"),
            (0.001, "BUY", 0.119, 0.59, "70210", "590000"),
            (0.001, "SELL", 0.6686, 7445.11, "7445110000", "4980778590"),
            (0.0001, "BUY", 0.59, 0.4637, "271400", "460000"),
            (0.0001, "SELL", 0.51866, 614.4, "614400000", "318689280"),
            // Rounding it up four decimals further out takes the error of
            // the multiplication away.
            (0.1, "BUY", 0.69, 7.0, "4900000", "7000000"),
            (0.1, "SELL", 0.6, 639.8, "639800000", "383880000"),
            (0.01, "BUY", 0.9619, 476.83, "457756800", "476830000"),
            (0.01, "SELL", 0.05395, 8.1774, "8170000", "408500"),
            (0.001, "BUY", 0.837, 9.53, "7976610", "9530000"),
            (0.001, "SELL", 0.3813, 194.2331, "194230000", "74001630"),
            (0.0001, "BUY", 0.2939, 44.3724, "13040343", "44370000"),
            (0.0001, "SELL", 0.48, 959.8, "959800000", "460704000"),
            // Rounding up leaves an error of its own, and it is cut.
            (0.1, "BUY", 0.24003, 41.0, "8200000", "41000000"),
            (0.1, "SELL", 0.58, 43.38, "43380000", "26028000"),
            (0.01, "BUY", 0.6325, 7.2, "4536000", "7200000"),
            (0.01, "SELL", 0.67114, 9.166, "9160000", "6137200"),
            (0.001, "BUY", 0.8, 757.9799, "606376000", "757970000"),
            (0.001, "SELL", 0.6703, 478.994, "478990000", "320923300"),
            (0.0001, "BUY", 0.4, 0.4428, "176000", "440000"),
            (0.0001, "SELL", 0.41562, 694.7, "694700000", "288717320"),
        ];
        for (tick_size, side, price, size, maker, taker) in rows {
            let request = json!({"side": side, "price": price, "size": size});
            let found = amounts(Some(&request), on_tick(json!(tick_size))).unwrap();
            let expected = Amounts {
                side,
                maker_amount: maker.to_string(),
                taker_amount: taker.to_string(),
            };
            assert_eq!(found, expected, "{side} {size} at {price} on {tick_size}");
        }
    }

    /// The price is rounded to the tick before it is compared, so a price
    /// just outside the range can be moved into it, or out of it.
    #[test]
    fn a_price_is_checked_after_it_is_rounded() {
        let accepted = [
            (0.01, 0.994, "9900000"),
            (0.01, 0.005, "100000"),
            (0.01, 0.0149, "100000"),
            (0.1, 0.94, "9000000"),
            (0.0001, 0.9999, "9999000"),
            (0.0001, 0.00005, "1000"),
            // Halves whose double lies just below them: the provider adds
            // `Number.EPSILON`, and they round up.
            (0.01, 0.145, "1500000"),
            (0.01, 0.285, "2900000"),
            (0.001, 0.5005, "5010000"),
            (0.0001, 0.00145, "15000"),
        ];
        for (tick_size, price, maker) in accepted {
            let request = json!({"side": "BUY", "price": price, "size": 10});
            let found = amounts(Some(&request), on_tick(json!(tick_size))).unwrap();
            assert_eq!(found.maker_amount, maker, "{price} on {tick_size}");
        }
        let refused = [
            (
                0.01,
                json!(0.001),
                "invalid price (0), min: 0.01 - max: 0.99",
            ),
            (0.01, json!(0), "invalid price (0), min: 0.01 - max: 0.99"),
            (0.01, json!(1), "invalid price (1), min: 0.01 - max: 0.99"),
            (
                0.01,
                json!(0.995),
                "invalid price (1), min: 0.01 - max: 0.99",
            ),
            (
                0.01,
                json!(-0.5),
                "invalid price (-0.5), min: 0.01 - max: 0.99",
            ),
            (
                0.01,
                json!(1e-7),
                "invalid price (1e-7), min: 0.01 - max: 0.99",
            ),
            (
                0.01,
                json!(1e21),
                "invalid price (1e+21), min: 0.01 - max: 0.99",
            ),
            (0.1, json!(0.95), "invalid price (1), min: 0.1 - max: 0.9"),
            (
                0.001,
                json!(0.9995),
                "invalid price (1), min: 0.001 - max: 0.999",
            ),
            (
                0.0001,
                json!(0.99995),
                "invalid price (1), min: 0.0001 - max: 0.9999",
            ),
        ];
        for (tick_size, price, message) in refused {
            let request = json!({"side": "BUY", "price": price, "size": 10});
            let error = amounts(Some(&request), on_tick(json!(tick_size))).unwrap_err();
            assert_eq!(error.message, message);
            assert_eq!(error.name.as_deref(), Some("Error"));
        }
    }

    /// A size too small to trade makes an order for nothing, a negative one
    /// a negative amount, and one that prints with an exponent no amount.
    #[test]
    fn a_size_is_not_checked() {
        let pair = |maker: &str, taker: &str| (maker.to_string(), taker.to_string());
        let rows = [
            (json!(0), pair("0", "0")),
            (json!(1e-7), pair("0", "0")),
            (json!(0.004), pair("0", "0")),
            (json!(1.005), pair("500000", "1000000")),
            (json!(-10), pair("-5000000", "-10000000")),
            (json!(-0.004), pair("-5000", "-10000")),
            (
                json!(1e20),
                pair("50000000000000000000000000", "100000000000000000000000000"),
            ),
        ];
        for (size, expected) in rows {
            assert_eq!(
                cents("BUY", json!(0.5), size.clone()).unwrap(),
                expected,
                "{size}"
            );
        }
        let too_large = [
            (1e21, "1e+21"),
            (1e22, "5e+21"),
            (f64::MAX, "8.988465674311579e+307"),
        ];
        for (size, shown) in too_large {
            assert_eq!(
                error_text(cents("BUY", json!(0.5), json!(size))),
                format!("Value.InvalidDecimalNumberError: Value `{shown}` is not a valid decimal number.")
            );
        }
    }

    /// Only `"BUY"` buys. The provider sells for everything else.
    #[test]
    fn any_other_side_sells() {
        for side in [json!("SELL"), json!("buy"), json!(null), json!(0)] {
            let request = json!({"side": side, "price": 0.5, "size": 10});
            let found = amounts(Some(&request), on_tick(json!(0.01))).unwrap();
            assert_eq!(found.side, "SELL");
            assert_eq!(
                (found.maker_amount.as_str(), found.taker_amount.as_str()),
                ("10000000", "5000000")
            );
        }
    }

    /// The oracle's outcome for each price and size that is no number.
    #[test]
    fn what_is_no_number_is_coerced_as_javascript_coerces_it() {
        let half = Ok(("5000000".to_string(), "10000000".to_string()));
        for price in [json!("0.5"), json!(" 0.5 "), json!("5e-1"), json!([0.5])] {
            assert_eq!(
                cents("BUY", price, json!(10)).map_err(|error| error.message),
                half
            );
        }
        let not_a_number =
            "Value.InvalidDecimalNumberError: Value `NaN` is not a valid decimal number.";
        for price in [
            json!("0.555"),
            json!("abc"),
            json!([0.555]),
            json!({}),
            json!("0.5.1"),
        ] {
            assert_eq!(error_text(cents("BUY", price, json!(10))), not_a_number);
        }
        for (price, shown) in [
            (json!(""), ""),
            (json!("0x0"), "0x0"),
            (json!(true), "true"),
            (json!("Infinity"), "Infinity"),
        ] {
            assert_eq!(
                error_text(cents("BUY", price, json!(10))),
                format!("Error: invalid price ({shown}), min: 0.01 - max: 0.99")
            );
        }
        // A size with too many decimals is rounded, which makes it a number;
        // any other text stays text, and text has no `toFixed`.
        for size in [json!("10.555"), json!([10.555])] {
            let expected = ("5275000".to_string(), "10550000".to_string());
            assert_eq!(cents("BUY", json!(0.5), size).unwrap(), expected);
        }
        for size in [json!("10"), json!(true), json!([10])] {
            assert_eq!(
                error_text(cents("SELL", json!(0.5), size)),
                "TypeError: num.toFixed is not a function"
            );
        }
        for size in [json!("abc"), json!("a.bcd"), json!({})] {
            assert_eq!(error_text(cents("BUY", json!(0.5), size)), not_a_number);
        }
        let of_null = "TypeError: Cannot read properties of null (reading 'toString')";
        assert_eq!(error_text(cents("BUY", json!(null), json!(10))), of_null);
        assert_eq!(error_text(cents("BUY", json!(0.5), json!(null))), of_null);
        let missing = amounts(
            Some(&json!({"side": "BUY", "size": 10})),
            on_tick(json!(0.01)),
        );
        assert_eq!(
            missing.unwrap_err().message,
            "Cannot read properties of undefined (reading 'toString')"
        );
    }

    #[test]
    fn a_tick_is_known_by_its_spelling() {
        let spelled = [
            (json!(0.1), "0.1"),
            (json!(0.0001), "0.0001"),
            (json!(1e-4), "0.0001"),
            (json!("0.01"), "0.01"),
            (json!([0.01]), "0.01"),
        ];
        for (value, text) in spelled {
            assert_eq!(on_tick(value).text, text);
        }
        let unknown = [
            (json!(0.05), "0.05"),
            (json!(1), "1"),
            (json!("0.010"), "0.010"),
            (json!(true), "true"),
            (json!({}), "[object Object]"),
        ];
        for (value, shown) in unknown {
            assert_eq!(
                tick(Some(&value)).unwrap_err().message,
                format!("Unsupported Polymarket tick size: {shown}")
            );
        }
        assert_eq!(
            tick(None).unwrap_err().message,
            "Cannot read properties of undefined (reading 'toString')"
        );
        assert_eq!(
            tick(Some(&Value::Null)).unwrap_err().message,
            "Cannot read properties of null (reading 'toString')"
        );
    }
}
