//! `URLSearchParams`, as far as a request needs it.

use crate::encode::{form_decode, form_encode};

/// A `URLSearchParams`: its pairs in order.
#[derive(Debug, Default, Clone, PartialEq)]
pub struct SearchParams {
    pairs: Vec<(String, String)>,
}

impl SearchParams {
    pub fn new() -> Self {
        Self::default()
    }

    /// `new URLSearchParams(query)`: split on `&`, then on the first `=`,
    /// and form-decode each side; empty pieces are dropped.
    pub fn parse(query: &str) -> Self {
        let pairs = query
            .split('&')
            .filter(|piece| !piece.is_empty())
            .map(|piece| {
                let (name, value) = piece.split_once('=').unwrap_or((piece, ""));
                (form_decode(name), form_decode(value))
            })
            .collect();
        Self { pairs }
    }

    /// `append(name, value)`.
    pub fn append(&mut self, name: &str, value: String) {
        self.pairs.push((name.to_string(), value));
    }

    /// `set(name, value)`: the first pair of that name takes the value and
    /// the others go; with none, the pair is appended.
    pub fn set(&mut self, name: &str, value: String) {
        let Some(first) = self.pairs.iter().position(|(key, _)| key == name) else {
            self.append(name, value);
            return;
        };
        self.pairs[first].1 = value;
        let mut index = 0;
        self.pairs.retain(|(key, _)| {
            let keep = index == first || key != name;
            index += 1;
            keep
        });
    }

    /// `delete(name)`: every pair of that name goes.
    pub fn delete(&mut self, name: &str) {
        self.pairs.retain(|(key, _)| key != name);
    }

    pub fn is_empty(&self) -> bool {
        self.pairs.is_empty()
    }

    /// `toString()`: `name=value` pairs, form-encoded, joined by `&`.
    pub fn to_text(&self) -> String {
        self.pairs
            .iter()
            .map(|(name, value)| format!("{}={}", form_encode(name), form_encode(value)))
            .collect::<Vec<_>>()
            .join("&")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn search_params_set_and_append_like_the_dom() {
        let mut search = SearchParams::parse("a=1&token_id=9+9&b=+x+y&c=&=d&e=%25zz&token_id=2&&");
        search.set("token_id", "1234567890".to_string());
        assert_eq!(
            search.to_text(),
            "a=1&token_id=1234567890&b=+x+y&c=&=d&e=%25zz"
        );
        let mut fresh = SearchParams::new();
        fresh.set("token_id", "zz_tokenID q&r=s/t".to_string());
        assert_eq!(fresh.to_text(), "token_id=zz_tokenID+q%26r%3Ds%2Ft");
    }
}
