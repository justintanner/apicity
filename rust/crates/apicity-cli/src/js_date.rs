//! `Date.parse`, as V8 does it.
//!
//! An ISO date is read by the rules of the language. Whatever else V8 reads
//! by its own older rules, which take a date apart word by word:
//! `2026-12-28 10:00`, `Dec 28 2026 10:00 UTC`, `12/28/2026`. The names here
//! are those of V8's `dateparser.cc`.

/// A digit string counts for its first nine digits only.
const SIGNIFICANT_DIGITS: usize = 9;
/// The furthest a JavaScript date reaches from 1970, in milliseconds.
const LIMIT_MS: i64 = 8_640_000_000_000_000;
/// Past every year a date can be in, with room for an offset.
const FURTHEST_YEAR: i64 = 1_000_000;
const DAY_MS: i64 = 86_400_000;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Word {
    /// 1 to 12.
    Month(i64),
    /// Hours to add: 0 or 12.
    HalfOfDay(i64),
    /// Hours east of UTC; `Z` alone also ends an ISO time.
    Zone {
        hours: i64,
        is_z: bool,
    },
    /// The `T` between a date and its time.
    TimeSeparator,
    Unknown,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Token {
    /// A run of digits: its value and how many characters it took.
    Number(i64, usize),
    /// One of `: - + . )`.
    Symbol(char),
    Word(Word),
    Space,
    /// A character that means nothing, or a remark in parentheses.
    Other,
    End,
}

impl Token {
    fn sign(self) -> Option<i64> {
        match self {
            Self::Symbol('+') => Some(1),
            Self::Symbol('-') => Some(-1),
            _ => None,
        }
    }

    /// The value of a number written with exactly this many digits.
    fn fixed(self, digits: usize) -> Option<i64> {
        match self {
            Self::Number(value, length) if length == digits => Some(value),
            _ => None,
        }
    }

    fn is_z(self) -> bool {
        matches!(self, Self::Word(Word::Zone { is_z: true, .. }))
    }
}

/// The words V8 knows. Only a month may be longer than its three letters.
fn word(letters: &[char]) -> Word {
    let prefix: String = letters
        .iter()
        .take(3)
        .map(char::to_ascii_lowercase)
        .collect();
    const MONTHS: [&str; 12] = [
        "jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec",
    ];
    if let Some(index) = MONTHS.iter().position(|month| *month == prefix) {
        return Word::Month(index as i64 + 1);
    }
    let zone = |hours: i64| Word::Zone {
        hours,
        is_z: letters.len() == 1,
    };
    match prefix.as_str() {
        _ if letters.len() > 3 => Word::Unknown,
        "am" => Word::HalfOfDay(0),
        "pm" => Word::HalfOfDay(12),
        "ut" | "utc" | "z" | "gmt" => zone(0),
        "edt" => zone(-4),
        "cdt" | "est" => zone(-5),
        "cst" | "mdt" => zone(-6),
        "mst" | "pdt" => zone(-7),
        "pst" => zone(-8),
        "t" => Word::TimeSeparator,
        _ => Word::Unknown,
    }
}

/// White space beyond ASCII. The line ends U+2028 and U+2029 are none: like
/// everything else from `A` on, V8 takes them for letters.
fn is_wide_space(letter: char) -> bool {
    matches!(
        letter,
        '\u{a0}' | '\u{1680}' | '\u{2000}'
            ..='\u{200a}' | '\u{202f}' | '\u{205f}' | '\u{3000}' | '\u{feff}'
    )
}

fn is_letter(letter: char) -> bool {
    letter >= 'A' && !is_wide_space(letter)
}

/// The text cut into tokens, with a look at the one to come.
struct Scanner {
    text: Vec<char>,
    at: usize,
    current: Token,
}

impl Scanner {
    fn new(text: &str) -> Self {
        // A zero character ends the text for V8.
        let text = text.chars().take_while(|letter| *letter != '\0').collect();
        let mut scanner = Self {
            text,
            at: 0,
            current: Token::End,
        };
        scanner.current = scanner.scan();
        scanner
    }

    fn take_while(&mut self, belongs: impl Fn(char) -> bool) -> &[char] {
        let start = self.at;
        while self
            .text
            .get(self.at)
            .is_some_and(|letter| belongs(*letter))
        {
            self.at += 1;
        }
        &self.text[start..self.at]
    }

    fn number(&mut self) -> Token {
        let digits = self.take_while(|letter| letter.is_ascii_digit());
        let value = digits
            .iter()
            .skip_while(|digit| **digit == '0')
            .take(SIGNIFICANT_DIGITS)
            .fold(0, |value, digit| {
                value * 10 + i64::from(*digit as u32 - '0' as u32)
            });
        Token::Number(value, digits.len())
    }

    /// Skip a remark, with the ones inside it.
    fn remark(&mut self) -> Token {
        let mut depth = 0;
        while let Some(letter) = self.text.get(self.at) {
            depth += i32::from(*letter == '(') - i32::from(*letter == ')');
            self.at += 1;
            if depth == 0 {
                break;
            }
        }
        Token::Other
    }

    fn scan(&mut self) -> Token {
        let Some(letter) = self.text.get(self.at).copied() else {
            return Token::End;
        };
        match letter {
            '0'..='9' => self.number(),
            '(' => self.remark(),
            _ if is_letter(letter) => Token::Word(word(self.take_while(is_letter))),
            _ => {
                self.at += 1;
                match letter {
                    ':' | '-' | '+' | '.' | ')' => Token::Symbol(letter),
                    '\t'..='\r' | ' ' => Token::Space,
                    _ if is_wide_space(letter) => Token::Space,
                    _ => Token::Other,
                }
            }
        }
    }

    fn next(&mut self) -> Token {
        let next = self.scan();
        std::mem::replace(&mut self.current, next)
    }

    fn skip(&mut self, symbol: char) -> bool {
        let is_there = self.current == Token::Symbol(symbol);
        if is_there {
            self.next();
        }
        is_there
    }

    /// The next token, when it is a number of two digits in this range.
    fn two_digits(&mut self, range: std::ops::RangeInclusive<i64>) -> Option<i64> {
        let value = self
            .current
            .fixed(2)
            .filter(|value| range.contains(value))?;
        self.next();
        Some(value)
    }
}

/// The digits after the dot of a second, as milliseconds.
fn milliseconds(value: i64, length: usize) -> i64 {
    match length {
        1 => value * 100,
        2 => value * 10,
        _ => value / 10_i64.pow(length.min(SIGNIFICANT_DIGITS) as u32 - 3),
    }
}

/// The numbers of a date, in the order they were written.
#[derive(Default)]
struct Day {
    parts: Vec<i64>,
    named_month: Option<i64>,
    is_iso: bool,
}

impl Day {
    fn add(&mut self, value: i64) -> Option<()> {
        (self.parts.len() < 3).then(|| self.parts.push(value))
    }

    /// Days since 1970.
    fn finish(mut self) -> Option<i64> {
        if self.parts.is_empty() {
            return None;
        }
        // What is missing is 1, the year too: `Dec 28` is in 2001.
        self.parts.resize(3, 1);
        let [first, second, third] = [self.parts[0], self.parts[1], self.parts[2]];
        let is_day = |value: i64| (1..=31).contains(&value);
        let (year, month, day) = match self.named_month {
            None if self.is_iso || !is_day(first) => (first, second, third),
            None => (third, first, second),
            Some(month) if !is_day(first) => (first, month, second),
            Some(month) => (second, month, first),
        };
        let year = match year {
            0..=49 if !self.is_iso => year + 2000,
            50..=99 if !self.is_iso => year + 1900,
            _ => year,
        };
        let is_date = year.abs() <= FURTHEST_YEAR && (1..=12).contains(&month) && is_day(day);
        is_date.then(|| days_from_civil(year, month, day))
    }
}

/// Hour, minute, second and millisecond, as far as they were written.
#[derive(Default)]
struct Time {
    parts: Vec<i64>,
    half_of_day: Option<i64>,
}

impl Time {
    fn expects(&self, value: i64) -> bool {
        match self.parts.len() {
            1 | 2 => value < 60,
            3 => value < 1000,
            _ => false,
        }
    }

    fn add(&mut self, value: i64) -> Option<()> {
        (self.parts.len() < 4).then(|| self.parts.push(value))
    }

    /// This is the last number of the time.
    fn add_final(&mut self, value: i64) {
        self.add(value);
        self.parts.resize(4, 0);
    }

    /// Milliseconds into the day.
    fn finish(mut self) -> Option<i64> {
        self.parts.resize(4, 0);
        let [mut hour, minute, second, ms] =
            [self.parts[0], self.parts[1], self.parts[2], self.parts[3]];
        if let Some(offset) = self.half_of_day {
            if hour > 12 {
                return None;
            }
            hour = hour % 12 + offset;
        }
        let is_time = hour < 24 && minute < 60 && second < 60 && ms < 1000;
        let is_midnight = (hour, minute, second, ms) == (24, 0, 0, 0);
        (is_time || is_midnight).then_some(((hour * 60 + minute) * 60 + second) * 1000 + ms)
    }
}

/// How far the written time is from UTC, as far as that was written.
#[derive(Default)]
struct Zone {
    sign: Option<i64>,
    hour: Option<i64>,
    minute: Option<i64>,
}

impl Zone {
    fn set(&mut self, hours: i64) {
        self.sign = Some(if hours < 0 { -1 } else { 1 });
        self.hour = Some(hours.abs());
        self.minute = Some(0);
    }

    fn expects(&self, value: i64) -> bool {
        self.hour.is_some() && self.minute.is_none() && value < 60
    }

    fn is_utc(&self) -> bool {
        self.hour == Some(0) && self.minute == Some(0)
    }

    /// Milliseconds east of UTC, or `Some(None)` for the time zone of this
    /// computer. V8 counts the seconds in 32 bits, and an absurd number of
    /// hours starts again at 0.
    fn finish(self) -> Option<Option<i64>> {
        let Some(sign) = self.sign else {
            return Some(None);
        };
        let hours = (self.hour.unwrap_or(0) as u32).wrapping_mul(3600);
        let minutes = (self.minute.unwrap_or(0) as u32).wrapping_mul(60);
        let seconds = i32::try_from(hours.wrapping_add(minutes)).ok()?;
        Some(Some(sign * i64::from(seconds) * 1000))
    }
}

#[derive(Default)]
struct Parts {
    day: Day,
    time: Time,
    zone: Zone,
}

/// The time and the zone of an ISO date, after its `T`.
fn iso_time(scanner: &mut Scanner, parts: &mut Parts) -> Option<()> {
    let hour = scanner.two_digits(0..=24)?;
    let last = |most: i64| if hour == 24 { 0 } else { most };
    parts.time.add(hour);
    scanner.skip(':').then_some(())?;
    parts.time.add(scanner.two_digits(0..=last(59))?);
    if scanner.skip(':') {
        parts.time.add(scanner.two_digits(0..=last(59))?);
        if scanner.skip('.') {
            let Token::Number(value, length) = scanner.next() else {
                return None;
            };
            (hour < 24 || value == 0).then_some(())?;
            parts.time.add(milliseconds(value, length));
        }
    }
    if scanner.current.is_z() {
        scanner.next();
        parts.zone.set(0);
    } else if let Some(sign) = scanner.current.sign() {
        scanner.next();
        parts.zone.sign = Some(sign);
        iso_offset(scanner, &mut parts.zone)?;
    }
    (scanner.current == Token::End).then_some(())
}

/// `hh:mm`, or `hhmm`, which only V8 allows.
fn iso_offset(scanner: &mut Scanner, zone: &mut Zone) -> Option<()> {
    let (hour, minute) = match scanner.current.fixed(4) {
        Some(both) => {
            scanner.next();
            (both / 100, both % 100)
        }
        None => {
            let hour = scanner.two_digits(0..=23)?;
            scanner.skip(':').then_some(())?;
            (hour, scanner.two_digits(0..=59)?)
        }
    };
    (zone.hour, zone.minute) = (Some(hour), Some(minute));
    (hour < 24 && minute < 60).then_some(())
}

/// Read an ISO date. The answer is the first token that does not fit one,
/// `End` when all of it did, and `None` when no other rules can save it.
fn iso_date(scanner: &mut Scanner, parts: &mut Parts) -> Option<Token> {
    if let Some(sign) = scanner.current.sign() {
        let token = scanner.next();
        let Some(year) = scanner.current.fixed(6) else {
            return Some(token);
        };
        scanner.next();
        if sign < 0 && year == 0 {
            return Some(token);
        }
        parts.day.add(sign * year);
    } else if let Some(year) = scanner.current.fixed(4) {
        scanner.next();
        parts.day.add(year);
    } else {
        return Some(scanner.next());
    }
    for range in [1..=12, 1..=31] {
        if !scanner.skip('-') {
            break;
        }
        let Some(value) = scanner.two_digits(range) else {
            return Some(scanner.next());
        };
        parts.day.add(value);
    }
    if scanner.current == Token::Word(Word::TimeSeparator) {
        scanner.next();
        iso_time(scanner, parts)?;
    } else if scanner.current != Token::End {
        return Some(scanner.next());
    } else {
        // A date alone is in UTC; one with a time is local.
        parts.zone.set(0);
    }
    parts.day.is_iso = true;
    Some(Token::End)
}

/// A number of a date that is not ISO: what stands around it says which.
fn number(scanner: &mut Scanner, parts: &mut Parts, value: i64) -> Option<()> {
    if scanner.skip(':') {
        if scanner.skip(':') {
            parts.time.parts.is_empty().then_some(())?;
            parts.time.add(value);
            return parts.time.add(0);
        }
        parts.time.add(value)?;
        scanner.skip('.');
        return Some(());
    }
    if scanner.skip('.') && parts.time.expects(value) {
        parts.time.add(value);
        let Token::Number(fraction, length) = scanner.next() else {
            return None;
        };
        parts.time.add_final(milliseconds(fraction, length));
        return Some(());
    }
    if parts.zone.expects(value) {
        parts.zone.minute = Some(value);
        return Some(());
    }
    if parts.time.expects(value) {
        parts.time.add_final(value);
        let next = scanner.current;
        let ends = matches!(next, Token::End | Token::Space) || next.is_z();
        return (ends || next.sign().is_some()).then_some(());
    }
    parts.day.add(value)?;
    scanner.skip('-');
    Some(())
}

/// The offset after a sign: `+7`, `+07`, `+0700`, or `+07:` with the minutes
/// still to come.
fn offset(scanner: &mut Scanner, zone: &mut Zone, sign: i64) -> Option<()> {
    let (value, length) = match scanner.current {
        Token::Number(value, length) => {
            scanner.next();
            (value, length)
        }
        _ => (0, 0),
    };
    zone.sign = Some(sign);
    (zone.hour, zone.minute) = match length {
        _ if scanner.current == Token::Symbol(':') => (Some(value), None),
        1 | 2 => (Some(value), Some(0)),
        3 | 4 => (Some(value / 100), Some(value % 100)),
        _ => return None,
    };
    Some(())
}

/// Read the rest by V8's older rules, from the token the ISO rules left.
fn older_rules(scanner: &mut Scanner, parts: &mut Parts, first: Token) -> Option<()> {
    let mut has_read_number = !parts.day.parts.is_empty();
    let mut token = first;
    while token != Token::End {
        let takes_offset = parts.zone.is_utc() || !parts.time.parts.is_empty();
        match (token, token.sign()) {
            (Token::Number(value, _), _) => {
                has_read_number = true;
                number(scanner, parts, value)?;
            }
            (Token::Word(Word::HalfOfDay(hours)), _) if !parts.time.parts.is_empty() => {
                parts.time.half_of_day = Some(hours);
            }
            (Token::Word(Word::Month(month)), _) => {
                parts.day.named_month = Some(month);
                scanner.skip('-');
            }
            (Token::Word(Word::Zone { hours, .. }), _) if has_read_number => parts.zone.set(hours),
            // A word that means nothing may only stand before the numbers,
            // and not right at one.
            (Token::Word(_), _) => {
                let touches = matches!(scanner.current, Token::Number(..));
                (!has_read_number && !touches).then_some(())?;
            }
            (_, Some(sign)) if takes_offset => {
                has_read_number = true;
                offset(scanner, &mut parts.zone, sign)?;
            }
            (Token::Symbol('+' | '-' | ')'), _) if has_read_number => return None,
            _ => {}
        }
        token = scanner.next();
    }
    Some(())
}

/// Days from 1970-01-01 to a date of the proleptic Gregorian calendar. A day
/// past the end of its month runs on into the next.
fn days_from_civil(year: i64, month: i64, day: i64) -> i64 {
    let shifted = if month <= 2 { year - 1 } else { year };
    let era = shifted.div_euclid(400);
    let year_of_era = shifted.rem_euclid(400);
    let month_index = (month + 9) % 12;
    let day_of_year = (153 * month_index + 2) / 5;
    let day_of_era = year_of_era * 365 + year_of_era / 4 - year_of_era / 100 + day_of_year;
    era * 146_097 + day_of_era - 719_468 + day - 1
}

/// How far this computer's clocks are ahead of UTC at an instant.
#[cfg(unix)]
fn offset_at(instant: i64) -> Option<i64> {
    let seconds = libc::time_t::try_from(instant.div_euclid(1000)).ok()?;
    // SAFETY: `localtime_r` reads the time and writes the `tm` it is given.
    let parts = unsafe {
        let mut parts: libc::tm = std::mem::zeroed();
        if libc::localtime_r(&seconds, &mut parts).is_null() {
            return None;
        }
        parts
    };
    // The field is as wide as a C `long`, which not every system has at 64 bits.
    #[allow(clippy::useless_conversion)]
    Some(i64::from(parts.tm_gmtoff) * 1000)
}

/// How far this computer's clocks are ahead of UTC at an instant.
#[cfg(windows)]
fn offset_at(instant: i64) -> Option<i64> {
    #[repr(C)]
    struct CrtTm {
        tm_sec: i32,
        tm_min: i32,
        tm_hour: i32,
        tm_mday: i32,
        tm_mon: i32,
        tm_year: i32,
        tm_wday: i32,
        tm_yday: i32,
        tm_isdst: i32,
    }
    extern "C" {
        fn _localtime64_s(tm: *mut CrtTm, time: *const i64) -> i32;
    }
    // Windows UCRT `_localtime64_s` accepts 0..=32_535_215_999 (years
    // 1970..=3000). Shift out-of-range instants by whole 400-year Gregorian
    // cycles so the calendar date and weekday stay identical.
    const MAX_CRT_SECONDS: i64 = 32_535_215_999;
    const CYCLE_400_YEARS_SECONDS: i64 = 146_097 * 86_400;
    let mut seconds = instant.div_euclid(1000);
    if !(0..=MAX_CRT_SECONDS).contains(&seconds) {
        let anchor = days_from_civil(2000, 1, 1) * 86_400;
        seconds = anchor + (seconds - anchor).rem_euclid(CYCLE_400_YEARS_SECONDS);
    }
    // SAFETY: `_localtime64_s` reads `seconds` and writes `local`.
    let local = unsafe {
        let mut local: CrtTm = std::mem::zeroed();
        if _localtime64_s(&mut local, &seconds) != 0 {
            return None;
        }
        local
    };
    let local_seconds = days_from_civil(
        i64::from(local.tm_year) + 1900,
        i64::from(local.tm_mon) + 1,
        i64::from(local.tm_mday),
    ) * 86_400
        + i64::from(local.tm_hour) * 3600
        + i64::from(local.tm_min) * 60
        + i64::from(local.tm_sec);
    Some((local_seconds - seconds) * 1000)
}

/// When the clocks here show this time. One they show twice is the first of
/// the two; for one they skip, the offset before the change counts.
fn local_to_utc(shown: i64) -> Option<i64> {
    let (before, after) = (offset_at(shown - DAY_MS)?, offset_at(shown + DAY_MS)?);
    let is_right = |offset: i64| offset_at(shown - offset) == Some(offset);
    let offset = if !is_right(before) && is_right(after) {
        after
    } else {
        before
    };
    Some(shown - offset)
}

/// Milliseconds since 1970, or `None` where `Date.parse` answers `NaN`.
pub fn parse_date(text: &str) -> Option<i64> {
    let mut scanner = Scanner::new(text);
    let mut parts = Parts::default();
    let left = iso_date(&mut scanner, &mut parts)?;
    older_rules(&mut scanner, &mut parts, left)?;
    let shown = parts.day.finish()? * DAY_MS + parts.time.finish()?;
    let instant = match parts.zone.finish()? {
        Some(offset) => shown - offset,
        None if shown.abs() <= LIMIT_MS + DAY_MS => local_to_utc(shown)?,
        None => return None,
    };
    (instant.abs() <= LIMIT_MS).then_some(instant)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// 2026-12-28T00:00Z.
    const MIDNIGHT: i64 = 1_798_416_000_000;
    const NOON: i64 = MIDNIGHT + DAY_MS / 2;

    #[test]
    fn an_iso_date_without_a_time_is_in_utc() {
        assert_eq!(parse_date("1970"), Some(0));
        assert_eq!(parse_date("1970-02"), Some(31 * DAY_MS));
        assert_eq!(parse_date("2026-12-28"), Some(MIDNIGHT));
        assert_eq!(parse_date("+002026-12-28"), Some(MIDNIGHT));
    }

    #[test]
    fn a_time_counts_from_its_offset() {
        let same_moment = [
            "2026-12-28T12:00Z",
            "2026-12-28t12:00:00z",
            "2026-12-28T19:00:00.000+07:00",
            "2026-12-28T05:00-0700",
            "2026-12-28 12:00Z",
            "2026-12-28 19:00 +07:00",
            "Mon, 28 Dec 2026 12:00:00 GMT",
            "Dec 28, 2026 7:00 AM EST",
            "12/28/2026 12:00 pm UTC",
            "28-December-26 14:00 UTC+2 (somewhere)",
        ];
        for text in same_moment {
            assert_eq!(parse_date(text), Some(NOON), "{text}");
        }
        assert_eq!(parse_date("2026-12-28T12:00:00.1239Z"), Some(NOON + 123));
        assert_eq!(parse_date("2026-12-28 12:00:00.5Z"), Some(NOON + 500));
        assert_eq!(parse_date("2026-12-27T24:00Z"), Some(MIDNIGHT));
    }

    #[test]
    fn what_is_not_written_is_filled_in() {
        assert_eq!(parse_date("Dec 28 UTC"), parse_date("2001-12-28"));
        assert_eq!(parse_date("1/2/49 UTC"), parse_date("2049-01-02"));
        assert_eq!(parse_date("1/2/50 UTC"), parse_date("1950-01-02"));
        assert_eq!(parse_date("2026-02-31"), parse_date("2026-03-03"));
    }

    /// ISO has no year -0. The older rules read this as the first of January.
    #[test]
    fn a_failed_iso_date_gets_a_second_chance() {
        assert_eq!(parse_date("-000000-01-01"), parse_date("1/1/2001"));
    }

    #[test]
    fn what_is_no_date_is_refused() {
        let refused = [
            "",
            " ",
            "yesterday",
            "x7",
            "2026-13-01",
            "2026-00",
            "2026-12-28T25:00Z",
            "2026-12-28T10",
            "2026-12-28T10:00x",
            "+999999-01-01",
            "2026-12-28 10:60",
            "Dec 28 2026 13:00 PM",
            "Dec 28 2026 noon",
            "Dec 28 2026)",
            "999999999 Dec",
            "1 2 3 4",
        ];
        for text in refused {
            assert_eq!(parse_date(text), None, "{text}");
        }
    }
}
