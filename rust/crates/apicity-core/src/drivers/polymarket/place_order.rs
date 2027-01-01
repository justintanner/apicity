//! `placeOrder`: the one call that is more than one request.
//!
//! The provider asks the exchange for the market's tick size and whether it
//! is a negative-risk market, both at once, then signs the order and posts
//! it. Requests leave this core one at a time, so the two questions are
//! asked in turn. The second is asked even when the first failed, as the
//! provider does, and a failure is raised once both are answered.

use serde_json::{json, Value};

use crate::call::{CallState, Driver, Step};
use crate::error::{Error, ErrorKind, Result};
use crate::request::PreparedRequest;
use crate::response::HttpResponse;

use super::amounts::{tick, Tick};
use super::js::{self, Js};
use super::options::clob_base;
use super::order::{check_context, draft, post_body, trader};
use super::reply;
use super::request::{plain_get, signed};
use super::typed_data::sign;
use crate::web::url;

/// The driver of `clob.placeOrder`.
pub struct PlaceOrder;

/// What the exchange says about the market an order is for.
struct Market {
    tick: &'static Tick,
    neg_risk: bool,
}

/// The endpoint function's argument.
fn argument<'a>(state: &'a CallState) -> Js<'a> {
    state.input.body.as_ref()
}

/// One question about the market of the order's token. The provider builds
/// this URL with `URL.searchParams`, so it goes out normalized.
fn market_question(state: &CallState, path: &str) -> Result<PreparedRequest> {
    let base = clob_base(&state.context.options);
    let mut url = url::special(&format!("{base}{path}"))?;
    let token_id = js::text(js::get(argument(state), "tokenID"));
    url.set_search_param("token_id", token_id);
    Ok(plain_get(url.href()))
}

/// An answer as JSON, to keep between two steps.
fn remember(answer: &HttpResponse) -> Value {
    json!([answer.status, answer.headers, hex::encode(&answer.body)])
}

/// The answer [`remember`] kept.
fn recall(kept: &Value) -> Result<HttpResponse> {
    let lost = || {
        Error::new(
            ErrorKind::Spec,
            "the tick-size answer of this order is lost",
        )
    };
    let (status, headers, body): (u16, Vec<(String, String)>, String) =
        serde_json::from_value(kept.clone()).map_err(|_| lost())?;
    let body = hex::decode(body).map_err(|_| lost())?;
    Ok(HttpResponse::new(status, headers, body))
}

/// How much of a failed answer is still to be read before its failure is
/// raised: whether it has a body, then whether the body goes into an error
/// message. A 204, 205 or 304 has none.
fn reading_left(answer: &HttpResponse) -> (bool, bool) {
    let has_body = !matches!(answer.status, 204 | 205 | 304);
    (has_body, !answer.is_success())
}

/// `Promise.all` over the two questions: both answers, or the error that
/// rejects it. When both fail and both answers are at hand, the one with
/// less left to read fails first, and on a tie the one asked first.
fn both(first: &HttpResponse, second: &HttpResponse) -> Result<(Value, Value)> {
    match (reply::read_json(first), reply::read_json(second)) {
        (Ok(first), Ok(second)) => Ok((first, second)),
        (Err(_), Err(error)) if reading_left(second) < reading_left(first) => Err(error),
        (Err(error), _) | (_, Err(error)) => Err(error),
    }
}

/// `marketOrderMetadata`: what the two answers say.
fn market(tick_answer: &HttpResponse, risk_answer: &HttpResponse) -> Result<Market> {
    let (tick_size, risk) = both(tick_answer, risk_answer)?;
    Ok(Market {
        tick: tick(js::read(Some(&tick_size), "minimum_tick_size")?)?,
        neg_risk: js::truthy(js::read(Some(&risk), "neg_risk")?),
    })
}

/// The signed order's `POST /order`.
fn order_request(state: &CallState, market: &Market) -> Result<PreparedRequest> {
    let context = &state.context;
    let request = argument(state);
    let trader = trader(request, &context.options)?;
    let order = draft(request, market.tick, &trader, context)?;
    let signature = sign(&trader.account, &order, market.neg_risk)?;
    let body = post_body(request, &trader, &order, signature);
    let url = format!("{}/order", clob_base(&context.options));
    signed(context, "POST", url, Some(&body))
}

impl Driver for PlaceOrder {
    fn start(&self, state: &mut CallState) -> Result<PreparedRequest> {
        trader(argument(state), &state.context.options)?;
        check_context(&state.context)?;
        market_question(state, "/tick-size")
    }

    fn advance(&self, state: &mut CallState, response: HttpResponse) -> Result<Step> {
        match state.step {
            0 => {
                state.scratch = remember(&response);
                market_question(state, "/neg-risk").map(Step::Send)
            }
            1 => {
                let market = market(&recall(&state.scratch)?, &response)?;
                order_request(state, &market).map(Step::Send)
            }
            _ => reply::read(&response).map(Step::Done),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::super::testing::{
        body, context, json_answer, probe_options, probe_options_with, run, Run,
    };
    use super::*;
    use crate::request::{Body, Context};
    use crate::response::Output;
    use serde_json::Map;

    fn buy() -> Value {
        json!({"tokenID": "1234567890", "side": "BUY", "price": 0.5, "size": 10})
    }

    fn plain(status: u16, text: &str) -> HttpResponse {
        HttpResponse::new(status, Vec::new(), text.as_bytes().to_vec())
    }

    fn one_cent() -> HttpResponse {
        json_answer(200, "{\"minimum_tick_size\":0.01}")
    }

    fn ordinary() -> HttpResponse {
        json_answer(200, "{\"neg_risk\":false}")
    }

    fn accepted() -> HttpResponse {
        json_answer(200, "{\"success\":true}")
    }

    /// Place `request` while the exchange gives these three answers.
    fn place(request: Value, context: Context, answers: [HttpResponse; 3]) -> Run {
        let [tick, risk, post] = answers;
        run(
            ("POST", "clob.placeOrder"),
            body(request),
            context,
            |sent| {
                if sent.url.contains("/tick-size") {
                    return tick.clone();
                }
                if sent.url.contains("/neg-risk") {
                    return risk.clone();
                }
                post.clone()
            },
        )
    }

    /// A buy under these options, everything the exchange says being fine.
    fn place_with(options: Map<String, Value>) -> Run {
        place(
            buy(),
            context(options),
            [one_cent(), ordinary(), accepted()],
        )
    }

    /// A buy after these two answers about its market.
    fn place_on(tick: HttpResponse, risk: HttpResponse) -> Run {
        place(buy(), context(probe_options()), [tick, risk, accepted()])
    }

    fn urls(run: &Run) -> Vec<&str> {
        run.requests
            .iter()
            .map(|request| request.url.as_str())
            .collect()
    }

    /// The whole exchange, byte for byte as the oracle sent it.
    #[test]
    fn an_order_is_two_questions_and_a_post() {
        let run = place_with(probe_options());
        assert_eq!(
            run.result.as_ref().unwrap(),
            &Output::Json(json!({"success": true}))
        );
        assert_eq!(
            urls(&run),
            [
                "https://clob.polymarket.com/tick-size?token_id=1234567890",
                "https://clob.polymarket.com/neg-risk?token_id=1234567890",
                "https://clob.polymarket.com/order",
            ]
        );
        for question in &run.requests[..2] {
            assert_eq!(question.method, "GET");
            assert_eq!(question.body, Body::None);
            assert!(question.headers.is_empty());
        }
        let post = &run.requests[2];
        assert_eq!(post.method, "POST");
        let headers = [
            ("content-type", "application/json"),
            ("poly_address", "0x19E7E376E7C213B7E7e7e46cc70A5dD086DAff2A"),
            ("poly_api_key", "00000000-0000-4000-8000-0000000000aa"),
            ("poly_passphrase", "probe-passphrase"),
            (
                "poly_signature",
                "L1gilT3k2Eyv7b8_0lgXaPmHoZMhbcuqczBvVCBuRv4=",
            ),
            ("poly_timestamp", "1767323045"),
        ]
        .map(|(name, value)| (name.to_string(), value.to_string()));
        assert_eq!(post.headers, headers);
        let text = r#"{"order":{"salt":1564020097008,"maker":"0x19E7E376E7C213B7E7e7e46cc70A5dD086DAff2A","signer":"0x19E7E376E7C213B7E7e7e46cc70A5dD086DAff2A","tokenId":"1234567890","side":"BUY","makerAmount":"5000000","takerAmount":"10000000","signatureType":0,"timestamp":"1767323045678","expiration":"0","metadata":"0x0000000000000000000000000000000000000000000000000000000000000000","builder":"0x0000000000000000000000000000000000000000000000000000000000000000","signature":"0xc6fe93eec34c67b50df2d0b88d7b3c84cc0fac23feeddc86ba93127af1ab6df74c9624e117493d170374d859dc795d71d43a5cc22bccb4d3d394ff563143a32c1c"},"owner":"00000000-0000-4000-8000-0000000000aa","orderType":"GTC","deferExec":false,"postOnly":false}"#;
        assert_eq!(post.body, Body::Text(text.to_string()));
    }

    /// What is wrong with the request or the options costs no request.
    #[test]
    fn nothing_is_sent_for_an_order_that_cannot_be_signed() {
        let rows = [
            (
                json!(null),
                json!({}),
                "TypeError: Cannot read properties of null (reading 'builder')",
            ),
            (
                buy(),
                json!({"clobPrivateKey": ""}),
                "Error: Polymarket order signing requires clobPrivateKey",
            ),
            (
                buy(),
                json!({"clobPrivateKey": 5}),
                "TypeError: privateKey.slice is not a function",
            ),
            (
                buy(),
                json!({"clobApiKey": ""}),
                "Error: Polymarket order signing requires clobApiKey",
            ),
            (
                buy(),
                json!({"clobBaseURL": "not a url"}),
                "TypeError: Invalid URL",
            ),
        ];
        for (request, overrides, message) in rows {
            let options = probe_options_with(overrides);
            let run = place(
                request,
                context(options),
                [one_cent(), ordinary(), accepted()],
            );
            assert_eq!(run.error(), message);
            assert!(run.requests.is_empty());
        }
        let predictable = Context {
            entropy: Vec::new(),
            ..context(probe_options())
        };
        let run = place(buy(), predictable, [one_cent(), ordinary(), accepted()]);
        assert!(run.error().contains("random bytes"), "{}", run.error());
        assert!(run.requests.is_empty());
    }

    /// The questions go to the URL as `URL` normalizes it, the order to the
    /// base as it was written.
    #[test]
    fn a_base_override_moves_all_three_requests() {
        let rows = [
            ("http://localhost:8080/proxy", "http://localhost:8080/proxy"),
            ("http://localhost:8080/", "http://localhost:8080/"),
            ("HTTP://LocalHost:80/b/c d", "http://localhost/b/c%20d"),
        ];
        for (base, normal) in rows {
            let run = place_with(probe_options_with(json!({"clobBaseURL": base})));
            let expected = [
                format!("{normal}/tick-size?token_id=1234567890"),
                format!("{normal}/neg-risk?token_id=1234567890"),
                format!("{base}/order"),
            ];
            assert_eq!(urls(&run), expected);
        }
    }

    /// `URL` takes a step in the base's path for the questions. The order
    /// goes to the base as it was written, and is refused with one in it.
    #[test]
    fn an_order_is_not_sent_past_a_step_in_the_base() {
        let base = "http://localhost/a/../b";
        let run = place_with(probe_options_with(json!({"clobBaseURL": base})));
        let asked = ["tick-size", "neg-risk"]
            .map(|what| format!("http://localhost/b/{what}?token_id=1234567890"));
        assert_eq!(urls(&run), asked);
        assert!(run.error().contains("path segment"), "{}", run.error());
    }

    /// The order names no exchange; its signature shows which one it is for.
    #[test]
    fn a_truthy_answer_is_a_negative_risk_market() {
        let signature = |risk: &str| {
            let run = place_on(one_cent(), json_answer(200, risk));
            let Body::Text(text) = &run.requests[2].body else {
                panic!("the order has no body");
            };
            let sent: Value = serde_json::from_str(text).unwrap();
            sent["order"]["signature"].as_str().unwrap()[..10].to_string()
        };
        for risk in [
            "{\"neg_risk\":true}",
            "{\"neg_risk\":1}",
            "{\"neg_risk\":\"false\"}",
            "{\"neg_risk\":{}}",
        ] {
            assert_eq!(signature(risk), "0xc03ae2c4", "{risk}");
        }
        for risk in [
            "{\"neg_risk\":false}",
            "{\"neg_risk\":0}",
            "{\"neg_risk\":\"\"}",
            "{\"neg_risk\":null}",
            "{}",
            "5",
            "[]",
        ] {
            assert_eq!(signature(risk), "0xc6fe93ee", "{risk}");
        }
    }

    /// An answer that names no usable tick size ends the call after the two
    /// questions; the order is never posted.
    #[test]
    fn a_market_without_a_known_tick_takes_no_order() {
        let rows = [
            (json_answer(200, "{\"minimum_tick_size\":0.05}"), "Error: Unsupported Polymarket tick size: 0.05"),
            (json_answer(200, "{\"minimum_tick_size\":null}"), "TypeError: Cannot read properties of null (reading 'toString')"),
            (json_answer(200, "\"text\""), "TypeError: Cannot read properties of undefined (reading 'toString')"),
            (json_answer(200, "null"), "TypeError: Cannot read properties of null (reading 'minimum_tick_size')"),
            (json_answer(200, ""), "PolymarketError: Polymarket request failed: SyntaxError: Unexpected end of JSON input"),
            (plain(204, ""), "PolymarketError: Polymarket request failed: SyntaxError: Unexpected end of JSON input"),
        ];
        for (tick, message) in rows {
            let run = place_on(tick, ordinary());
            assert_eq!(run.error(), message);
            assert_eq!(run.requests.len(), 2);
        }
        // `text/plain` is no matter: the provider parses this answer anyway.
        let untyped = place_on(plain(200, "{\"minimum_tick_size\":0.01}"), ordinary());
        assert_eq!(untyped.requests.len(), 3);
        let null = place_on(one_cent(), json_answer(200, "null"));
        assert_eq!(
            null.error(),
            "TypeError: Cannot read properties of null (reading 'neg_risk')"
        );
    }

    /// Both questions are always asked. When both fail, the oracle raises
    /// the failure that has less left to read, and else the first.
    #[test]
    fn a_failed_question_fails_the_order() {
        let boom = |status: u16| json_answer(status, "{\"error\":\"boom\"}");
        let first = "PolymarketError: Polymarket API error 501: boom";
        let second = "PolymarketError: Polymarket API error 502: boom";
        let no_json =
            "PolymarketError: Polymarket request failed: SyntaxError: Unexpected end of JSON input";
        let rows = [
            (boom(501), ordinary(), first),
            (one_cent(), boom(502), second),
            (boom(501), boom(502), first),
            (boom(501), json_answer(200, ""), no_json),
            (json_answer(200, ""), boom(502), no_json),
            (boom(501), plain(204, ""), no_json),
            (
                plain(304, ""),
                json_answer(200, ""),
                "PolymarketError: Polymarket API error: 304",
            ),
            (
                json_answer(200, ""),
                plain(304, ""),
                "PolymarketError: Polymarket API error: 304",
            ),
            // A bad tick size is only looked at once both have answered.
            (
                json_answer(200, "{\"minimum_tick_size\":0.05}"),
                boom(502),
                second,
            ),
        ];
        for (tick, risk, message) in rows {
            let run = place_on(tick, risk);
            assert_eq!(run.error(), message);
            assert_eq!(run.requests.len(), 2);
        }
    }

    /// The posted order is answered like any other signed request, and its
    /// L2 credentials are only looked at when it is posted.
    #[test]
    fn the_answer_to_the_order_is_the_answer_to_the_call() {
        let answered = |post: HttpResponse| {
            place(
                buy(),
                context(probe_options()),
                [one_cent(), ordinary(), post],
            )
        };
        let refused = answered(json_answer(400, "{\"error\":\"not enough balance\"}"));
        assert_eq!(
            refused.error(),
            "PolymarketError: Polymarket API error 400: not enough balance"
        );
        assert_eq!(refused.requests.len(), 3);
        assert_eq!(
            answered(plain(200, "queued")).result.unwrap(),
            Output::Text("queued".to_string())
        );
        let no_address = place_with(probe_options_with(json!({"clobAddress": ""})));
        assert_eq!(
            no_address.error(),
            "PolymarketError: Polymarket CLOB L2 credentials and clobAddress are required"
        );
        assert_eq!(no_address.requests.len(), 2);
    }

    /// The answer kept between two steps is the answer that came in, with
    /// bytes that are no text.
    #[test]
    fn a_kept_answer_comes_back_whole() {
        let headers = vec![("content-type".to_string(), "application/json".to_string())];
        let answer = HttpResponse::new(200, headers, vec![0xef, 0xbb, 0xbf, 0x00, 0xff]);
        let back = recall(&remember(&answer)).unwrap();
        assert_eq!(back.status, answer.status);
        assert_eq!(back.headers, answer.headers);
        assert_eq!(back.body, answer.body);
        assert!(recall(&Value::Null).is_err());
    }
}
