//! Numbers that look random and are the same in every run.

/// A small generator of repeatable random numbers (xorshift64*).
pub struct Dice(u64);

/// Set to a number, the random tests make other cases than they usually do.
const ROUND_VARIABLE: &str = "APICITY_TEST_ROUND";

pub fn round() -> u64 {
    let Ok(text) = std::env::var(ROUND_VARIABLE) else {
        return 0;
    };
    text.parse()
        .unwrap_or_else(|_| panic!("{ROUND_VARIABLE} is no whole number: {text}"))
}

impl Dice {
    /// `seed` must not be zero: a zero stays one for ever.
    pub fn new(seed: u64) -> Self {
        let round = round();
        if round != 0 {
            super::oracle::require_node_for_random_round();
        }
        let mixed = seed ^ round.wrapping_mul(0x9E37_79B9_7F4A_7C15);
        assert_ne!(mixed, 0, "a zero stays a zero");
        Self(mixed)
    }

    pub fn roll(&mut self, sides: usize) -> usize {
        self.0 ^= self.0 >> 12;
        self.0 ^= self.0 << 25;
        self.0 ^= self.0 >> 27;
        let number = self.0.wrapping_mul(0x2545_F491_4F6C_DD1D) >> 33;
        usize::try_from(number).expect("31 bits") % sides
    }

    pub fn one_in(&mut self, sides: usize) -> bool {
        self.roll(sides) == 0
    }

    pub fn pick<'a, Item: ?Sized>(&mut self, items: &[&'a Item]) -> &'a Item {
        items[self.roll(items.len())]
    }
}
