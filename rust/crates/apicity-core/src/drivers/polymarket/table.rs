//! The thirty-five endpoints that are one request each.
//!
//! A row names the endpoint, its path and the function that builds its
//! request. Each of those functions is the body the TypeScript endpoints of
//! that shape share, so what an odd argument does is decided there and not
//! row by row.

use serde_json::{Map, Value};

use crate::call::{CallState, Driver, Step};
use crate::encode::encode_uri_component;
use crate::error::Result;
use crate::request::PreparedRequest;
use crate::response::HttpResponse;

use super::js::Js;
use super::options::{clob_base, gamma_base};
use super::query;
use super::reply;
use super::request::{plain_get, signed, with_wallet_headers};

/// Builds an endpoint's request: its TypeScript function up to the `fetch`.
type Builder = fn(&Operation, &CallState) -> Result<PreparedRequest>;

/// One endpoint.
pub struct Operation {
    method: &'static str,
    dot_path: &'static str,
    /// The path after the base URL, without what the argument adds to it.
    path: &'static str,
    build: Builder,
}

impl Operation {
    /// The endpoint's URL on the CLOB host, with `rest` after the path.
    fn clob_url(&self, state: &CallState, rest: &str) -> String {
        format!("{}{}{rest}", clob_base(&state.context.options), self.path)
    }

    /// The signed request without a body for the URL that ends in `rest`.
    fn signed_url(&self, state: &CallState, rest: &str) -> Result<PreparedRequest> {
        let url = self.clob_url(state, rest);
        signed(&state.context, self.method, url, None)
    }
}

/// The endpoint function's first argument; without one it is `undefined`.
fn argument<'a>(state: &'a CallState) -> Js<'a> {
    state.input.body.as_ref()
}

/// Signed, and the function takes no argument.
fn bare(operation: &Operation, state: &CallState) -> Result<PreparedRequest> {
    operation.signed_url(state, "")
}

/// Signed, with every field of the argument in the query.
fn any_query(operation: &Operation, state: &CallState) -> Result<PreparedRequest> {
    operation.signed_url(state, &query::build_query(argument(state)))
}

/// The query of a balance: the argument, and the wallet's configured
/// signature type unless the argument names one. Without it the exchange
/// reads the signer's balance and not the funder's.
fn balance_query_text(params: Js, options: &Map<String, Value>) -> String {
    match query::with_signature_type(params, options) {
        Some(merged) => query::build_query(Some(&merged)),
        None => query::build_query(params),
    }
}

/// Signed, with [`balance_query_text`] as the query.
fn balance_query(operation: &Operation, state: &CallState) -> Result<PreparedRequest> {
    let query = balance_query_text(argument(state), &state.context.options);
    operation.signed_url(state, &query)
}

/// Signed, with the ids of the notifications to drop in the query.
fn notification_ids(operation: &Operation, state: &CallState) -> Result<PreparedRequest> {
    let query = query::notification_ids(argument(state))?;
    operation.signed_url(state, &query)
}

/// Signed, with the order id as the last segment of the path. A missing id
/// is sent as the text `undefined`, as the template string prints it.
fn order_id(operation: &Operation, state: &CallState) -> Result<PreparedRequest> {
    let id = state.input.positional.get("orderID");
    let segment = encode_uri_component(id.map_or("undefined", String::as_str));
    operation.signed_url(state, &segment)
}

/// Signed, with the argument as the JSON body.
fn json_body(operation: &Operation, state: &CallState) -> Result<PreparedRequest> {
    let url = operation.clob_url(state, "");
    signed(&state.context, operation.method, url, argument(state))
}

/// Not signed here: the argument is the wallet's own signature.
fn wallet_headers(operation: &Operation, state: &CallState) -> Result<PreparedRequest> {
    let url = operation.clob_url(state, "");
    with_wallet_headers(&state.context, operation.method, url, argument(state))
}

/// Public market data by token id.
fn token_ids(operation: &Operation, state: &CallState) -> Result<PreparedRequest> {
    let query = query::token_ids(argument(state))?;
    Ok(plain_get(operation.clob_url(state, &query)))
}

/// Public prices: token ids and, for each, the side.
fn token_ids_and_sides(operation: &Operation, state: &CallState) -> Result<PreparedRequest> {
    let query = query::token_ids_and_sides(argument(state))?;
    Ok(plain_get(operation.clob_url(state, &query)))
}

/// Public price history.
fn price_history(operation: &Operation, state: &CallState) -> Result<PreparedRequest> {
    let query = query::price_history(argument(state))?;
    Ok(plain_get(operation.clob_url(state, &query)))
}

/// Public search, the one endpoint here on the Gamma host.
fn gamma_search(operation: &Operation, state: &CallState) -> Result<PreparedRequest> {
    let query = query::search(argument(state))?;
    let base = gamma_base(&state.context.options);
    Ok(plain_get(format!("{base}{}{query}", operation.path)))
}

const fn row(
    method: &'static str,
    dot_path: &'static str,
    path: &'static str,
    build: Builder,
) -> Operation {
    Operation {
        method,
        dot_path,
        path,
        build,
    }
}

static OPERATIONS: [Operation; 35] = [
    // Account and API keys.
    row("POST", "clob.auth.apiKey", "/auth/api-key", wallet_headers),
    row("DELETE", "clob.auth.apiKey", "/auth/api-key", bare),
    row(
        "GET",
        "clob.auth.banStatus.closedOnly",
        "/auth/ban-status/closed-only",
        bare,
    ),
    row(
        "GET",
        "clob.auth.builderApiKey",
        "/auth/builder-api-key",
        bare,
    ),
    row(
        "POST",
        "clob.auth.builderApiKey",
        "/auth/builder-api-key",
        bare,
    ),
    row(
        "DELETE",
        "clob.auth.builderApiKey",
        "/auth/builder-api-key",
        bare,
    ),
    row(
        "GET",
        "clob.balanceAllowance",
        "/balance-allowance",
        balance_query,
    ),
    row(
        "PUT",
        "clob.balanceAllowance",
        "/balance-allowance",
        balance_query,
    ),
    row(
        "GET",
        "clob.balanceAllowance.update",
        "/balance-allowance/update",
        balance_query,
    ),
    row("GET", "clob.notifications", "/notifications", any_query),
    row(
        "DELETE",
        "clob.notifications",
        "/notifications",
        notification_ids,
    ),
    // Orders.
    row("POST", "clob.order", "/order", json_body),
    row("DELETE", "clob.order", "/order", json_body),
    row("POST", "clob.orders", "/orders", json_body),
    row("DELETE", "clob.orders", "/orders", json_body),
    row("DELETE", "clob.cancelAll", "/cancel-all", bare),
    row(
        "DELETE",
        "clob.cancelMarketOrders",
        "/cancel-market-orders",
        json_body,
    ),
    row("GET", "clob.data.order", "/data/order/", order_id),
    row("GET", "clob.data.orders", "/data/orders", any_query),
    row("GET", "clob.data.trades", "/data/trades", any_query),
    row("GET", "clob.orderScoring", "/order-scoring", any_query),
    row("GET", "clob.ordersScoring", "/orders-scoring", any_query),
    row("POST", "clob.ordersScoring", "/orders-scoring", json_body),
    row("POST", "clob.heartbeats", "/heartbeats", bare),
    row("POST", "clob.v1.heartbeats", "/v1/heartbeats", json_body),
    // Rewards.
    row("GET", "clob.rewards.user", "/rewards/user", any_query),
    row(
        "GET",
        "clob.rewards.userTotal",
        "/rewards/user/total",
        any_query,
    ),
    row(
        "GET",
        "clob.rewards.userPercentages",
        "/rewards/user/percentages",
        any_query,
    ),
    row(
        "GET",
        "clob.rewards.userMarkets",
        "/rewards/user/markets",
        any_query,
    ),
    // Public data whose query the declarative binding cannot describe.
    row("GET", "clob.books", "/books", token_ids),
    row("GET", "clob.midpoints", "/midpoints", token_ids),
    row(
        "GET",
        "clob.lastTradesPrices",
        "/last-trades-prices",
        token_ids,
    ),
    row("GET", "clob.prices", "/prices", token_ids_and_sides),
    row(
        "GET",
        "clob.pricesHistory",
        "/prices-history",
        price_history,
    ),
    row("GET", "gamma.search", "/public-search", gamma_search),
];

/// The row of one endpoint. A dot path alone is not enough: `clob.order`
/// is both a POST and a DELETE.
pub fn find(method: &str, dot_path: &str) -> Option<&'static Operation> {
    OPERATIONS
        .iter()
        .find(|operation| operation.method == method && operation.dot_path == dot_path)
}

impl Driver for Operation {
    fn start(&self, state: &mut CallState) -> Result<PreparedRequest> {
        (self.build)(self, state)
    }

    fn advance(&self, _state: &mut CallState, response: HttpResponse) -> Result<Step> {
        reply::read(&response).map(Step::Done)
    }
}

#[cfg(test)]
mod tests {
    use super::super::testing::{
        body, context, endpoint, header, json_answer, probe_options, probe_options_with,
        probe_options_without, provider, run, Run, PROBE_ADDRESS,
    };
    use super::*;
    use crate::json::stringify;
    use crate::request::{Body, Context, Input};
    use crate::response::Output;
    use serde_json::json;

    /// A token id as the exchange writes them.
    const LONG_TOKEN: &str =
        "78433024518676680431174478322854148606578065650008220678402966840627347604025";

    fn call(endpoint: (&str, &str), argument: Value, options: Map<String, Value>) -> Run {
        call_in(endpoint, body(argument), context(options))
    }

    fn call_in(endpoint: (&str, &str), input: Input, context: Context) -> Run {
        run(endpoint, input, context, |_| {
            json_answer(200, "{\"ok\":true}")
        })
    }

    fn url_of(endpoint: (&str, &str), argument: Value) -> String {
        call(endpoint, argument, probe_options())
            .only_request()
            .url
            .clone()
    }

    fn signature_of(run: &Run) -> &str {
        header(run.only_request(), "poly_signature").unwrap()
    }

    /// Every endpoint the spec leaves to this driver has a row, but for
    /// `placeOrder`, and every row is such an endpoint. It fails when the
    /// spec comes to bind one itself, which loses the errors raised here.
    #[test]
    fn the_table_is_the_specs_list() {
        let mut in_spec: Vec<(&str, &str)> = provider()
            .endpoints
            .iter()
            .filter(|endpoint| endpoint.transport == "polymarket")
            .map(|endpoint| (endpoint.method.as_str(), endpoint.dot_path.as_str()))
            .collect();
        let mut in_table: Vec<(&str, &str)> = OPERATIONS
            .iter()
            .map(|operation| (operation.method, operation.dot_path))
            .collect();
        in_table.push(("POST", "clob.placeOrder"));
        in_spec.sort_unstable();
        in_table.sort_unstable();
        assert_eq!(in_table, in_spec);
        for (method, dot_path) in in_table {
            assert!(super::super::driver(endpoint(method, dot_path)).is_some());
        }
    }

    /// The spec writes each URL out with `{query}` or `{orderID}` where the
    /// argument goes.
    #[test]
    fn every_path_is_the_specs_path() {
        for operation in &OPERATIONS {
            let endpoint = endpoint(operation.method, operation.dot_path);
            let host = if operation.dot_path.starts_with("gamma.") {
                gamma_base(&Map::new())
            } else {
                clob_base(&Map::new())
            };
            let fixed = endpoint.full_url.split('{').next().unwrap();
            assert_eq!(format!("{host}{}", operation.path), fixed);
        }
    }

    /// A public batch joins its lists with commas into one plain GET.
    #[test]
    fn a_public_batch_sends_its_lists_in_the_query() {
        assert_eq!(
            url_of(
                ("GET", "clob.books"),
                json!({"token_ids": [LONG_TOKEN, "2 &é"]})
            ),
            format!("https://clob.polymarket.com/books?token_ids={LONG_TOKEN}%2C2%20%26%C3%A9")
        );
        assert_eq!(
            url_of(("GET", "clob.midpoints"), json!({"token_ids": ["1", "2"]})),
            "https://clob.polymarket.com/midpoints?token_ids=1%2C2"
        );
        assert_eq!(
            url_of(
                ("GET", "clob.lastTradesPrices"),
                json!({"token_ids": ["1", "2"]})
            ),
            "https://clob.polymarket.com/last-trades-prices?token_ids=1%2C2"
        );
        assert_eq!(
            url_of(
                ("GET", "clob.prices"),
                json!({"token_ids": ["1", "2"], "sides": ["BUY", "SELL"]})
            ),
            "https://clob.polymarket.com/prices?token_ids=1%2C2&sides=BUY%2CSELL"
        );
        assert_eq!(
            url_of(("GET", "clob.books"), json!({"token_ids": []})),
            "https://clob.polymarket.com/books?token_ids="
        );
        // Public data needs no key, and says nothing about the caller.
        let keyless = call(
            ("GET", "clob.books"),
            json!({"token_ids": ["1"]}),
            Map::new(),
        );
        assert!(keyless.only_request().headers.is_empty());
        assert_eq!(keyless.only_request().body, Body::None);
    }

    /// The other batches send their list as the signed body, or as a signed
    /// query. The body, URL and signature are the oracle's.
    #[test]
    fn a_signed_batch_sends_its_list_under_a_signature() {
        let ids = json!(["0xorder-1", "0xorder-2"]);
        let rows = [
            (
                ("DELETE", "clob.orders"),
                "/orders",
                "Zu2vpAkhpSK64imL3apbi495Br0_w0VaLIsofguAzZ0=",
            ),
            (
                ("POST", "clob.ordersScoring"),
                "/orders-scoring",
                "cJMRrni4YpWPIZAHpElHwjOeER_sNPYpjVB_GhxqikQ=",
            ),
        ];
        for (endpoint, path, signature) in rows {
            let run = call(endpoint, ids.clone(), probe_options());
            let request = run.only_request();
            assert_eq!(request.method, endpoint.0);
            assert_eq!(request.url, format!("https://clob.polymarket.com{path}"));
            assert_eq!(
                request.body,
                Body::Text("[\"0xorder-1\",\"0xorder-2\"]".to_string())
            );
            assert_eq!(header(request, "content-type"), Some("application/json"));
            assert_eq!(signature_of(&run), signature);
        }
        let dropped = call(
            ("DELETE", "clob.notifications"),
            json!({"ids": ["11", "22,33", "a b/c"]}),
            probe_options(),
        );
        assert_eq!(
            dropped.only_request().url,
            "https://clob.polymarket.com/notifications?ids=11%2C22%2C33%2Ca%20b%2Fc"
        );
        assert_eq!(
            signature_of(&dropped),
            "UZnch5G70YTnyMMdqp8aqdLMcpkQmo-EJetUiNtXMlA="
        );
        let scoring = call(
            ("GET", "clob.ordersScoring"),
            json!({"order_ids": ["0xorder-1", "0xorder 2"]}),
            probe_options(),
        );
        assert_eq!(
            scoring.only_request().url,
            "https://clob.polymarket.com/orders-scoring?order_ids=0xorder-1&order_ids=0xorder+2"
        );
        assert_eq!(
            signature_of(&scoring),
            "yHcBxLfI2rbDxZ5j9my5YrN2oPVk_XrZxEa5P4CXepE="
        );
    }

    /// `POST /orders`, two orders signed elsewhere.
    #[test]
    fn a_batch_of_orders_is_posted_as_given() {
        let zero = format!("0x{}", "0".repeat(64));
        let order = |side: &str| {
            json!({
                "salt": 479249096354i64,
                "maker": PROBE_ADDRESS,
                "signer": PROBE_ADDRESS,
                "tokenId": LONG_TOKEN,
                "makerAmount": "5000000",
                "takerAmount": "10000000",
                "side": side,
                "signatureType": 0,
                "timestamp": "1767323045678",
                "expiration": "0",
                "metadata": zero,
                "builder": zero,
                "signature": "0xabcd",
            })
        };
        let owner = "00000000-0000-4000-8000-0000000000aa";
        let orders = json!([
            {"order": order("BUY"), "owner": owner, "orderType": "GTC"},
            {"order": order("SELL"), "owner": owner, "orderType": "FOK", "postOnly": false},
        ]);
        let run = call(("POST", "clob.orders"), orders.clone(), probe_options());
        assert_eq!(
            signature_of(&run),
            "SuXJpJYcq9HxWN3CM5M1j3dX3QO-HpZtZ0TgevZrhEo="
        );
        assert_eq!(run.only_request().body, Body::Text(stringify(&orders)));
    }

    /// A list that is no list fails as `join` fails, before the credentials
    /// are looked at and before anything is sent.
    #[test]
    fn a_missing_list_is_a_type_error() {
        let no_secret = probe_options_without("clobApiSecret");
        let rows = [
            (
                ("GET", "clob.books"),
                json!({"token_ids": null}),
                "Cannot read properties of null (reading 'join')",
            ),
            (
                ("GET", "clob.books"),
                json!({"token_ids": "abc"}),
                "params.token_ids.join is not a function",
            ),
            (
                ("GET", "clob.midpoints"),
                json!({}),
                "Cannot read properties of undefined (reading 'join')",
            ),
            (
                ("GET", "clob.lastTradesPrices"),
                json!(null),
                "Cannot read properties of null (reading 'token_ids')",
            ),
            (
                ("GET", "clob.prices"),
                json!({"token_ids": ["1"]}),
                "Cannot read properties of undefined (reading 'join')",
            ),
            (
                ("GET", "clob.prices"),
                json!({"token_ids": ["1"], "sides": "BUY"}),
                "params.sides.join is not a function",
            ),
            (
                ("DELETE", "clob.notifications"),
                json!({}),
                "Cannot read properties of undefined (reading 'join')",
            ),
            (
                ("DELETE", "clob.notifications"),
                json!({"ids": 5}),
                "params.ids.join is not a function",
            ),
        ];
        for (endpoint, argument, message) in rows {
            let run = call(endpoint, argument, no_secret.clone());
            assert_eq!(run.error(), format!("TypeError: {message}"));
            assert!(run.requests.is_empty());
        }
        for dot_path in ["clob.books", "clob.pricesHistory", "gamma.search"] {
            let run = call_in(
                ("GET", dot_path),
                Input::default(),
                context(no_secret.clone()),
            );
            assert!(run
                .error()
                .starts_with("TypeError: Cannot read properties of undefined"));
        }
        let refused = call(
            ("DELETE", "clob.notifications"),
            json!({"ids": ["1"]}),
            no_secret,
        );
        assert_eq!(
            refused.error(),
            "PolymarketError: Polymarket CLOB L2 credentials and clobAddress are required"
        );
    }

    /// The configured signature type goes out with a balance request, unless
    /// the caller names one or none is configured.
    #[test]
    fn a_balance_request_names_the_wallets_signature_type() {
        let asset = json!({"asset_type": "X"});
        let rows = [
            (
                "GET",
                "clob.balanceAllowance",
                json!({"signature_type": 2, "asset_type": "X"}),
                json!(0),
                "/balance-allowance?signature_type=2&asset_type=X",
            ),
            (
                "GET",
                "clob.balanceAllowance.update",
                asset.clone(),
                json!(3),
                "/balance-allowance/update?asset_type=X&signature_type=3",
            ),
            (
                "PUT",
                "clob.balanceAllowance",
                asset.clone(),
                json!("1"),
                "/balance-allowance?asset_type=X&signature_type=1",
            ),
        ];
        for (method, dot_path, argument, configured, path) in rows {
            let options = probe_options_with(json!({"clobSignatureType": configured}));
            let run = call((method, dot_path), argument, options);
            assert_eq!(run.only_request().method, method);
            assert_eq!(
                run.only_request().url,
                format!("https://clob.polymarket.com{path}")
            );
            assert_eq!(run.only_request().body, Body::None);
        }
        let unconfigured = probe_options_without("clobSignatureType");
        let run = call(("GET", "clob.balanceAllowance"), asset, unconfigured);
        assert_eq!(
            run.only_request().url,
            "https://clob.polymarket.com/balance-allowance?asset_type=X"
        );
    }

    #[test]
    fn an_order_id_is_the_last_segment_of_the_path() {
        let by_id = |id: Option<&str>| {
            let mut input = Input::default();
            if let Some(id) = id {
                input
                    .positional
                    .insert("orderID".to_string(), id.to_string());
            }
            call_in(("GET", "clob.data.order"), input, context(probe_options()))
        };
        let odd = by_id(Some("a!~*'()b c/d?e#f%g"));
        assert_eq!(
            odd.only_request().url,
            "https://clob.polymarket.com/data/order/a!~*'()b%20c%2Fd%3Fe%23f%25g"
        );
        assert_eq!(
            signature_of(&odd),
            "OIQ37Cj-IFosnX99UKyrrsQAAHvszl48xMDR-0-_pmg="
        );
        let missing = by_id(None);
        assert_eq!(
            missing.only_request().url,
            "https://clob.polymarket.com/data/order/undefined"
        );
    }

    /// The wallet's signature comes from the argument or the options and is
    /// passed through; no API key is needed.
    #[test]
    fn an_api_key_is_created_with_the_wallets_headers() {
        let wallet = json!({"address": 5, "signature": true, "timestamp": 12345, "nonce": 7});
        let run = call(("POST", "clob.auth.apiKey"), wallet, Map::new());
        let request = run.only_request();
        assert_eq!(request.method, "POST");
        assert_eq!(request.url, "https://clob.polymarket.com/auth/api-key");
        assert_eq!(request.body, Body::None);
        let expected = [
            ("poly_address", "5"),
            ("poly_nonce", "7"),
            ("poly_signature", "true"),
            ("poly_timestamp", "12345"),
        ]
        .map(|(name, value)| (name.to_string(), value.to_string()));
        assert_eq!(request.headers, expected);
        let refused = call_in(
            ("POST", "clob.auth.apiKey"),
            Input::default(),
            context(Map::new()),
        );
        assert_eq!(
            refused.error(),
            "PolymarketError: Polymarket CLOB L1 headers are required for this endpoint"
        );
    }

    /// `createPolymarket` reads `clobBaseURL` and `gammaBaseURL`, and has no
    /// `baseURL`: setting that one changes nothing.
    #[test]
    fn only_the_providers_own_options_move_the_host() {
        let options = probe_options_with(json!({
            "clobBaseURL": "http://localhost:8080/proxy",
            "gammaBaseURL": "http://localhost:1234/g",
            "baseURL": "https://base.probe.example/root",
        }));
        let moved = call(
            ("GET", "clob.auth.banStatus.closedOnly"),
            Value::Null,
            options.clone(),
        );
        assert_eq!(
            moved.only_request().url,
            "http://localhost:8080/proxy/auth/ban-status/closed-only"
        );
        assert_eq!(
            signature_of(&moved),
            "D7fxQdEVt8JsZXs-JV3xJOWnYjvydn23P3xRiEiADFc="
        );
        let search = call(("GET", "gamma.search"), json!({"q": "x"}), options);
        assert_eq!(
            search.only_request().url,
            "http://localhost:1234/g/public-search?q=x"
        );
        let ignored = Context {
            base_url: Some("https://base.probe.example/root".to_string()),
            ..context(probe_options())
        };
        let run = call_in(("DELETE", "clob.cancelAll"), Input::default(), ignored);
        assert_eq!(
            run.only_request().url,
            "https://clob.polymarket.com/cancel-all"
        );
    }

    #[test]
    fn the_answer_is_read_as_the_provider_reads_it() {
        let cancel = |response: fn() -> HttpResponse| {
            let answered = move |_: &PreparedRequest| response();
            run(
                ("DELETE", "clob.cancelAll"),
                Input::default(),
                context(probe_options()),
                answered,
            )
        };
        let ok = cancel(|| json_answer(200, "{\"canceled\":[]}"));
        assert_eq!(ok.result.unwrap(), Output::Json(json!({"canceled": []})));
        let text = cancel(|| HttpResponse::new(200, Vec::new(), b"OK".to_vec()));
        assert_eq!(text.result.unwrap(), Output::Text("OK".to_string()));
        let refused = cancel(|| json_answer(401, "{\"error\":\"Unauthorized/Invalid api key\"}"));
        assert_eq!(
            refused.error(),
            "PolymarketError: Polymarket API error 401: Unauthorized/Invalid api key"
        );
    }
}
