//! A small regular-expression engine with JavaScript's meaning.
//!
//! The exported code holds some dozens of regular expressions. This engine
//! covers what they are written with and refuses anything else when a pattern is
//! compiled, so an unsupported feature is an error and never a wrong match:
//! literals, `.`, classes and negated classes with ranges, `\d \D \s \S \w
//! \W`, `\b`, `\xHH`, `\uHHHH`, `\p{L}`, `\p{N}`, `\p{Script=Han}`, groups
//! (capturing and not), alternation, greedy quantifiers, `^`, `$`, a
//! lookahead, lookbehind of one character, and the flags `i`, `u` and `g`, the last only
//! for finding every match.
//!
//! It matches by backtracking over code points. A pattern without the `u`
//! flag sees UTF-16 units in JavaScript; for the patterns in use the two
//! agree (none of them captures or counts a character outside the BMP).
//!
//! A pattern becomes a list of steps, and the places to go back to are kept
//! in a list of their own and not on the call stack: the text comes from a
//! request, and a long one must not exhaust the stack.

use std::collections::HashMap;
use std::ops::Range;
use std::sync::OnceLock;

use crate::js;

type Ranges = Vec<(u32, u32)>;

/// The code-point ranges of the Unicode properties the patterns name.
fn unicode_properties() -> &'static HashMap<String, Ranges> {
    static PROPERTIES: OnceLock<HashMap<String, Ranges>> = OnceLock::new();
    PROPERTIES.get_or_init(|| {
        let text = include_str!("../../../spec/unicode.json");
        serde_json::from_str(text).expect("spec/unicode.json parses")
    })
}

fn in_ranges(ranges: &[(u32, u32)], c: char) -> bool {
    let code = c as u32;
    ranges
        .binary_search_by(|(low, high)| {
            if code < *low {
                std::cmp::Ordering::Greater
            } else if code > *high {
                std::cmp::Ordering::Less
            } else {
                std::cmp::Ordering::Equal
            }
        })
        .is_ok()
}

#[derive(Debug, Clone)]
enum ClassItem {
    Range(char, char),
    Digit(bool),
    Space(bool),
    Word(bool),
    Property(&'static [(u32, u32)], bool),
}

#[derive(Debug, Clone)]
enum Node {
    Char(char),
    Any,
    Class {
        negated: bool,
        items: Vec<ClassItem>,
    },
    Start,
    End,
    WordBoundary,
    Group(Box<Node>, Option<usize>),
    Alt(Vec<Node>),
    Concat(Vec<Node>),
    Repeat {
        node: Box<Node>,
        min: usize,
        max: usize,
    },
    LookBehind {
        node: Box<Node>,
        negated: bool,
    },
    LookAhead {
        node: Box<Node>,
        negated: bool,
    },
}

/// One group's span, in code points; `None` when the group took no part.
pub type Span = Option<(usize, usize)>;

/// One instruction of a compiled pattern. Each is tried at a place in the
/// text; when it does not fit, the match goes back to the last choice.
#[derive(Debug)]
enum Step {
    /// One character.
    Take(Taken),
    /// A run of characters, the longest first.
    Run {
        taken: Taken,
        min: usize,
        max: usize,
    },
    Start,
    End,
    WordBoundary,
    /// Whether the character before this place is one of these.
    Behind {
        taken: Taken,
        negated: bool,
    },
    /// Whether what follows this place fits these steps.
    Ahead {
        steps: Vec<Step>,
        negated: bool,
    },
    /// Remember this place as the start or the end of a group.
    Save(usize),
    /// Forget the groups inside one that is about to be matched again.
    Forget(Range<usize>),
    /// Go on with the first step, and with the second when that fails.
    Fork(usize, usize),
    Jump(usize),
}

/// The characters a step takes.
#[derive(Debug, Clone)]
enum Taken {
    Char(char),
    Any,
    Class {
        negated: bool,
        items: Vec<ClassItem>,
    },
}

/// A compiled pattern.
#[derive(Debug)]
pub struct Regex {
    pub source: String,
    pub flags: String,
    steps: Vec<Step>,
    groups: usize,
    ignore_case: bool,
}

/// The two characters outside ASCII that case folding turns into a letter of
/// it: the long s and the Kelvin sign. With the flags `i` and `u` they count
/// as word characters.
const FOLDS_TO_ASCII: [(char, char); 2] = [('\u{17f}', 's'), ('\u{212a}', 'k')];

fn is_word(c: char) -> bool {
    c.is_ascii_alphanumeric() || c == '_'
}

fn is_line_terminator(c: char) -> bool {
    matches!(c, '\n' | '\r' | '\u{2028}' | '\u{2029}')
}

/// The one character of a case mapping, or the character itself when the
/// mapping gives several: JavaScript folds one character to one.
fn single(mut mapped: impl Iterator<Item = char>, c: char) -> char {
    match (mapped.next(), mapped.next()) {
        (Some(only), None) => only,
        _ => c,
    }
}

/// The character two letters share when only their case differs.
fn lower(c: char) -> char {
    FOLDS_TO_ASCII
        .iter()
        .find(|(from, _)| *from == c)
        .map_or_else(|| single(c.to_lowercase(), c), |(_, to)| *to)
}

fn upper(c: char) -> char {
    single(c.to_uppercase(), c)
}

fn item_matches(item: &ClassItem, c: char) -> bool {
    match item {
        ClassItem::Range(low, high) => *low <= c && c <= *high,
        ClassItem::Digit(wanted) => c.is_ascii_digit() == *wanted,
        ClassItem::Space(wanted) => js::is_js_whitespace(c) == *wanted,
        ClassItem::Word(wanted) => is_word(c) == *wanted,
        ClassItem::Property(ranges, wanted) => in_ranges(ranges, c) == *wanted,
    }
}

// ---------------------------------------------------------------------------
// Reading a pattern
// ---------------------------------------------------------------------------

struct Parser<'a> {
    chars: Vec<char>,
    pos: usize,
    groups: usize,
    source: &'a str,
}

impl Parser<'_> {
    fn fail<T>(&self, what: &str) -> Result<T, String> {
        Err(format!(
            "unsupported regular expression /{}/: {what} at {}",
            self.source, self.pos
        ))
    }

    fn peek(&self) -> Option<char> {
        self.chars.get(self.pos).copied()
    }

    fn eat(&mut self, c: char) -> bool {
        if self.peek() == Some(c) {
            self.pos += 1;
            return true;
        }
        false
    }

    fn next(&mut self) -> Result<char, String> {
        match self.peek() {
            Some(c) => {
                self.pos += 1;
                Ok(c)
            }
            None => self.fail("the pattern ends early"),
        }
    }

    fn alternation(&mut self) -> Result<Node, String> {
        let mut branches = vec![self.concat()?];
        while self.eat('|') {
            branches.push(self.concat()?);
        }
        Ok(if branches.len() == 1 {
            branches.remove(0)
        } else {
            Node::Alt(branches)
        })
    }

    fn concat(&mut self) -> Result<Node, String> {
        let mut nodes: Vec<Node> = Vec::new();
        while !matches!(self.peek(), None | Some('|') | Some(')')) {
            let atom = self.atom()?;
            nodes.push(self.quantified(atom)?);
        }
        Ok(Node::Concat(nodes))
    }

    fn number(&mut self) -> Result<usize, String> {
        let start = self.pos;
        while self.peek().is_some_and(|c| c.is_ascii_digit()) {
            self.pos += 1;
        }
        let text: String = self.chars[start..self.pos].iter().collect();
        text.parse()
            .or_else(|_| self.fail("a repeat count was expected"))
    }

    fn braces(&mut self) -> Result<(usize, usize), String> {
        let min = self.number()?;
        if self.eat('}') {
            return Ok((min, min));
        }
        if !self.eat(',') {
            return self.fail("a repeat range was expected");
        }
        if self.eat('}') {
            return Ok((min, usize::MAX));
        }
        let max = self.number()?;
        if !self.eat('}') {
            return self.fail("a repeat range was expected");
        }
        Ok((min, max))
    }

    fn quantified(&mut self, atom: Node) -> Result<Node, String> {
        let (min, max) = match self.peek() {
            Some('*') => (0, usize::MAX),
            Some('+') => (1, usize::MAX),
            Some('?') => (0, 1),
            Some('{') => {
                self.pos += 1;
                let range = self.braces()?;
                self.pos -= 1;
                range
            }
            _ => return Ok(atom),
        };
        self.pos += 1;
        if self.peek() == Some('?') {
            return self.fail("a lazy quantifier");
        }
        Ok(Node::Repeat {
            node: Box::new(atom),
            min,
            max,
        })
    }

    fn group(&mut self) -> Result<Node, String> {
        if !self.eat('?') {
            self.groups += 1;
            let index = self.groups;
            let inner = self.alternation()?;
            return self.close(Node::Group(Box::new(inner), Some(index)));
        }
        match self.next()? {
            ':' => {
                let inner = self.alternation()?;
                self.close(Node::Group(Box::new(inner), None))
            }
            '<' => {
                let negated = match self.next()? {
                    '!' => true,
                    '=' => false,
                    _ => return self.fail("a named group"),
                };
                let inner = self.alternation()?;
                self.close(Node::LookBehind {
                    node: Box::new(inner),
                    negated,
                })
            }
            sign @ ('=' | '!') => {
                let inner = self.alternation()?;
                self.close(Node::LookAhead {
                    node: Box::new(inner),
                    negated: sign == '!',
                })
            }
            _ => self.fail("a group of this kind"),
        }
    }

    fn close(&mut self, node: Node) -> Result<Node, String> {
        if !self.eat(')') {
            return self.fail("a closing parenthesis was expected");
        }
        Ok(node)
    }

    fn hex(&mut self, digits: usize) -> Result<char, String> {
        let mut code = 0u32;
        for _ in 0..digits {
            let digit = self.next()?.to_digit(16);
            match digit {
                Some(digit) => code = code * 16 + digit,
                None => return self.fail("a hexadecimal digit was expected"),
            }
        }
        char::from_u32(code).map_or_else(|| self.fail("a code point"), Ok)
    }

    fn property(&mut self, wanted: bool) -> Result<ClassItem, String> {
        if !self.eat('{') {
            return self.fail("a property name was expected");
        }
        let start = self.pos;
        while self.peek().is_some_and(|c| c != '}') {
            self.pos += 1;
        }
        let name: String = self.chars[start..self.pos].iter().collect();
        self.pos += 1;
        match unicode_properties().get(&name) {
            Some(ranges) => Ok(ClassItem::Property(ranges.as_slice(), wanted)),
            None => self.fail("an unknown Unicode property"),
        }
    }

    /// What follows a backslash: a class of characters, or one character.
    fn escape(&mut self) -> Result<Result<ClassItem, char>, String> {
        Ok(match self.next()? {
            'd' => Ok(ClassItem::Digit(true)),
            'D' => Ok(ClassItem::Digit(false)),
            's' => Ok(ClassItem::Space(true)),
            'S' => Ok(ClassItem::Space(false)),
            'w' => Ok(ClassItem::Word(true)),
            'W' => Ok(ClassItem::Word(false)),
            'p' => Ok(self.property(true)?),
            'P' => Ok(self.property(false)?),
            'x' => Err(self.hex(2)?),
            'u' => Err(self.hex(4)?),
            'n' => Err('\n'),
            'r' => Err('\r'),
            't' => Err('\t'),
            'f' => Err('\u{c}'),
            'v' => Err('\u{b}'),
            '0' => Err('\0'),
            c if c.is_ascii_alphanumeric() => return self.fail("an escape"),
            c => Err(c),
        })
    }

    fn class_member(&mut self) -> Result<Result<ClassItem, char>, String> {
        match self.next()? {
            '\\' => self.escape(),
            c => Ok(Err(c)),
        }
    }

    fn class(&mut self) -> Result<Node, String> {
        let negated = self.eat('^');
        let mut items: Vec<ClassItem> = Vec::new();
        while !self.eat(']') {
            let low = match self.class_member()? {
                Ok(item) => {
                    items.push(item);
                    continue;
                }
                Err(c) => c,
            };
            let is_range = self.peek() == Some('-') && self.chars.get(self.pos + 1) != Some(&']');
            if !is_range {
                items.push(ClassItem::Range(low, low));
                continue;
            }
            self.pos += 1;
            match self.class_member()? {
                Err(high) => items.push(ClassItem::Range(low, high)),
                Ok(_) => return self.fail("a range that ends in a class"),
            }
        }
        Ok(Node::Class { negated, items })
    }

    fn atom(&mut self) -> Result<Node, String> {
        Ok(match self.next()? {
            '(' => self.group()?,
            '[' => self.class()?,
            '.' => Node::Any,
            '^' => Node::Start,
            '$' => Node::End,
            '\\' if self.peek() == Some('b') => {
                self.pos += 1;
                Node::WordBoundary
            }
            '\\' => match self.escape()? {
                Ok(item) => Node::Class {
                    negated: false,
                    items: vec![item],
                },
                Err(c) => Node::Char(c),
            },
            '*' | '+' | '?' | '{' => return self.fail("a quantifier with nothing to repeat"),
            c => Node::Char(c),
        })
    }
}

// ---------------------------------------------------------------------------
// Compiling
// ---------------------------------------------------------------------------

/// The characters a node takes when it always takes exactly one.
fn one_character(node: &Node) -> Option<Taken> {
    match node {
        Node::Char(c) => Some(Taken::Char(*c)),
        Node::Any => Some(Taken::Any),
        Node::Class { negated, items } => Some(Taken::Class {
            negated: *negated,
            items: items.clone(),
        }),
        Node::Group(inner, None) => one_character(inner),
        Node::Concat(nodes) if nodes.len() == 1 => one_character(&nodes[0]),
        _ => None,
    }
}

/// The fewest characters a node can match.
fn least_width(node: &Node) -> usize {
    match node {
        Node::Char(_) | Node::Any | Node::Class { .. } => 1,
        Node::Start | Node::End | Node::WordBoundary => 0,
        Node::LookBehind { .. } | Node::LookAhead { .. } => 0,
        Node::Group(inner, _) => least_width(inner),
        Node::Alt(branches) => branches.iter().map(least_width).min().unwrap_or(0),
        Node::Concat(nodes) => nodes.iter().map(least_width).sum(),
        Node::Repeat { node, min, .. } => least_width(node) * min,
    }
}

/// The numbers of the groups in a node. They follow one another.
fn groups_in(node: &Node) -> Vec<usize> {
    match node {
        Node::Group(inner, index) => index.iter().copied().chain(groups_in(inner)).collect(),
        Node::Alt(nodes) | Node::Concat(nodes) => nodes.iter().flat_map(groups_in).collect(),
        Node::Repeat { node, .. }
        | Node::LookBehind { node, .. }
        | Node::LookAhead { node, .. } => groups_in(node),
        _ => Vec::new(),
    }
}

/// Write one pass of a repeated node. Each forgets what the groups in it
/// matched the last time.
fn compile_pass(node: &Node, steps: &mut Vec<Step>) -> Result<(), String> {
    let groups = groups_in(node);
    if let (Some(first), Some(last)) = (groups.first(), groups.last()) {
        steps.push(Step::Forget(first * 2..(last + 1) * 2));
    }
    compile(node, steps)
}

/// Write a node's steps after those already there.
fn compile(node: &Node, steps: &mut Vec<Step>) -> Result<(), String> {
    match node {
        Node::Char(_) | Node::Any | Node::Class { .. } => {
            steps.extend(one_character(node).map(Step::Take));
        }
        Node::Start => steps.push(Step::Start),
        Node::End => steps.push(Step::End),
        Node::WordBoundary => steps.push(Step::WordBoundary),
        Node::LookBehind { node, negated } => {
            let taken = one_character(node).ok_or("a lookbehind of more than one character")?;
            steps.push(Step::Behind {
                taken,
                negated: *negated,
            });
        }
        Node::LookAhead { node, .. } if !groups_in(node).is_empty() => {
            return Err("a group in a lookahead".to_string());
        }
        Node::LookAhead { node, negated } => {
            let mut inner: Vec<Step> = Vec::new();
            compile(node, &mut inner)?;
            steps.push(Step::Ahead {
                steps: inner,
                negated: *negated,
            });
        }
        Node::Group(inner, None) => compile(inner, steps)?,
        Node::Group(inner, Some(index)) => {
            steps.push(Step::Save(index * 2));
            compile(inner, steps)?;
            steps.push(Step::Save(index * 2 + 1));
        }
        Node::Alt(branches) => compile_branches(branches, steps)?,
        Node::Concat(nodes) => {
            for node in nodes {
                compile(node, steps)?;
            }
        }
        Node::Repeat { node, min, max } => compile_repeat(node, *min, *max, steps)?,
    }
    Ok(())
}

/// Each branch but the last is a fork to it or to the branches after it.
fn compile_branches(branches: &[Node], steps: &mut Vec<Step>) -> Result<(), String> {
    let mut leaving: Vec<usize> = Vec::new();
    for (index, branch) in branches.iter().enumerate() {
        if index + 1 == branches.len() {
            compile(branch, steps)?;
            break;
        }
        let fork = steps.len();
        steps.push(Step::Fork(fork + 1, 0));
        compile(branch, steps)?;
        leaving.push(steps.len());
        steps.push(Step::Jump(0));
        steps[fork] = Step::Fork(fork + 1, steps.len());
    }
    let end = steps.len();
    for jump in leaving {
        steps[jump] = Step::Jump(end);
    }
    Ok(())
}

/// The required passes written out, then a loop or the optional passes.
fn compile_repeat(
    node: &Node,
    min: usize,
    max: usize,
    steps: &mut Vec<Step>,
) -> Result<(), String> {
    if let Some(taken) = one_character(node) {
        steps.push(Step::Run { taken, min, max });
        return Ok(());
    }
    if least_width(node) == 0 {
        return Err("a repeated group that can match nothing".to_string());
    }
    for _ in 0..min {
        compile_pass(node, steps)?;
    }
    let mut forks: Vec<usize> = Vec::new();
    if max == usize::MAX {
        let fork = steps.len();
        forks.push(fork);
        steps.push(Step::Fork(fork + 1, 0));
        compile_pass(node, steps)?;
        steps.push(Step::Jump(fork));
    } else {
        for _ in min..max {
            forks.push(steps.len());
            steps.push(Step::Fork(0, 0));
            compile_pass(node, steps)?;
        }
    }
    let end = steps.len();
    for fork in forks {
        steps[fork] = Step::Fork(fork + 1, end);
    }
    Ok(())
}

// ---------------------------------------------------------------------------
// Matching
// ---------------------------------------------------------------------------

/// What to do when the match cannot go on.
enum Retry {
    /// Go on with another step, from an earlier place.
    At { step: usize, pos: usize },
    /// Go on after a run that is one character shorter, down to `low`.
    Shorter { step: usize, low: usize, pos: usize },
    /// Forget a group's place, then look further back.
    Restore { slot: usize, place: Option<usize> },
}

/// Where one attempt has got to.
struct Attempt {
    pos: usize,
    slots: Vec<Option<usize>>,
    retries: Vec<Retry>,
}

impl Attempt {
    fn from(pos: usize, groups: usize) -> Self {
        Self {
            pos,
            slots: vec![None; groups * 2],
            retries: Vec::new(),
        }
    }

    /// The step to go on with after a failure, or `None` when every choice
    /// has been tried.
    fn back(&mut self) -> Option<usize> {
        while let Some(retry) = self.retries.pop() {
            match retry {
                Retry::At { step, pos } => {
                    self.pos = pos;
                    return Some(step);
                }
                Retry::Shorter { step, low, pos } => {
                    self.pos = pos;
                    self.remember_shorter(step, low);
                    return Some(step);
                }
                Retry::Restore { slot, place } => self.slots[slot] = place,
            }
        }
        None
    }

    /// Note that the run that ends here may also end one character earlier.
    fn remember_shorter(&mut self, step: usize, low: usize) {
        if self.pos > low {
            self.retries.push(Retry::Shorter {
                step,
                low,
                pos: self.pos - 1,
            });
        }
    }

    fn set(&mut self, slot: usize, new: Option<usize>) {
        let place = std::mem::replace(&mut self.slots[slot], new);
        self.retries.push(Retry::Restore { slot, place });
    }
}

impl Regex {
    /// Compile `/source/flags`.
    pub fn new(source: &str, flags: &str) -> Result<Self, String> {
        let refusal =
            |what: &str| format!("unsupported regular expression /{source}/{flags}: {what}");
        if let Some(flag) = flags.chars().find(|flag| !matches!(flag, 'i' | 'u' | 'g')) {
            return Err(refusal(&format!("the flag {flag}")));
        }
        let mut parser = Parser {
            chars: source.chars().collect(),
            pos: 0,
            groups: 0,
            source,
        };
        let node = parser.alternation()?;
        if parser.pos != parser.chars.len() {
            return parser.fail("an unmatched parenthesis");
        }
        let mut steps: Vec<Step> = Vec::new();
        compile(&node, &mut steps).map_err(|what| refusal(&what))?;
        Ok(Self {
            source: source.to_string(),
            flags: flags.to_string(),
            steps,
            groups: parser.groups,
            ignore_case: flags.contains('i'),
        })
    }

    fn in_class(&self, items: &[ClassItem], c: char) -> bool {
        let holds = |c: char| items.iter().any(|item| item_matches(item, c));
        holds(c) || (self.ignore_case && (holds(lower(c)) || holds(upper(c))))
    }

    fn takes(&self, taken: &Taken, c: char) -> bool {
        match taken {
            Taken::Char(wanted) => *wanted == c || (self.ignore_case && lower(*wanted) == lower(c)),
            Taken::Any => !is_line_terminator(c),
            Taken::Class { negated, items } => self.in_class(items, c) != *negated,
        }
    }

    /// Whether `\b` counts a character as part of a word.
    fn in_word(&self, c: char) -> bool {
        let folds = self.ignore_case && self.flags.contains('u');
        is_word(c) || (folds && is_word(lower(c)))
    }

    fn at_word_boundary(&self, text: &[char], pos: usize) -> bool {
        let before = pos > 0 && self.in_word(text[pos - 1]);
        let after = text.get(pos).is_some_and(|c| self.in_word(*c));
        before != after
    }

    /// How many characters from `pos` on a run can take, up to `max`.
    fn run_length(&self, taken: &Taken, max: usize, text: &[char], pos: usize) -> usize {
        text[pos..]
            .iter()
            .take(max)
            .take_while(|c| self.takes(taken, **c))
            .count()
    }

    /// Do one step: the step to go on with, or `None` when it does not fit.
    fn advance(
        &self,
        steps: &[Step],
        index: usize,
        text: &[char],
        at: &mut Attempt,
    ) -> Option<usize> {
        let next = index + 1;
        let fits = match &steps[index] {
            Step::Take(taken) => {
                let fits = text.get(at.pos).is_some_and(|c| self.takes(taken, *c));
                at.pos += usize::from(fits);
                fits
            }
            Step::Run { taken, min, max } => {
                let length = self.run_length(taken, *max, text, at.pos);
                let low = at.pos + min;
                at.pos += length;
                if length >= *min {
                    at.remember_shorter(next, low);
                }
                length >= *min
            }
            Step::Start => at.pos == 0,
            Step::End => at.pos == text.len(),
            Step::WordBoundary => self.at_word_boundary(text, at.pos),
            Step::Behind { taken, negated } => {
                let found = at.pos > 0 && self.takes(taken, text[at.pos - 1]);
                found != *negated
            }
            Step::Ahead { steps, negated } => {
                let mut ahead = Attempt::from(at.pos, 0);
                self.run(steps, text, &mut ahead) != *negated
            }
            Step::Save(slot) => {
                at.set(*slot, Some(at.pos));
                true
            }
            Step::Forget(slots) => {
                for slot in slots.clone() {
                    at.set(slot, None);
                }
                true
            }
            Step::Fork(first, second) => {
                at.retries.push(Retry::At {
                    step: *second,
                    pos: at.pos,
                });
                return Some(*first);
            }
            Step::Jump(target) => return Some(*target),
        };
        fits.then_some(next)
    }

    /// Do all steps from where the attempt is: whether they fit in the end.
    fn run(&self, steps: &[Step], text: &[char], at: &mut Attempt) -> bool {
        let mut index = 0;
        while index < steps.len() {
            let next = self.advance(steps, index, text, at).or_else(|| at.back());
            let Some(next) = next else {
                return false;
            };
            index = next;
        }
        true
    }

    /// The match that starts exactly at `start`, if there is one.
    fn match_at(&self, text: &[char], start: usize) -> Option<Vec<Span>> {
        let mut at = Attempt::from(start, self.groups + 1);
        if !self.run(&self.steps, text, &mut at) {
            return None;
        }
        at.slots[0] = Some(start);
        at.slots[1] = Some(at.pos);
        Some(
            at.slots
                .chunks(2)
                .map(|pair| pair[0].zip(pair[1]))
                .collect(),
        )
    }

    /// The first match in `text` from `from` on.
    fn first_from(&self, text: &[char], from: usize) -> Option<Vec<Span>> {
        // A pattern that starts with `^` fits nowhere but at the start.
        let last = match self.steps.first() {
            Some(Step::Start) => from,
            _ => text.len(),
        };
        (from..=last).find_map(|start| self.match_at(text, start))
    }

    /// The first match in `text`: the span of the whole match, then of each
    /// group, in code points.
    pub fn exec(&self, text: &[char]) -> Option<Vec<Span>> {
        self.first_from(text, 0)
    }

    /// Whether the pattern has the flag `g`.
    pub fn is_global(&self) -> bool {
        self.flags.contains('g')
    }

    /// Every match, each from where the one before it ended.
    pub fn all(&self, text: &[char]) -> Vec<Vec<Span>> {
        let mut found: Vec<Vec<Span>> = Vec::new();
        let mut from = 0;
        while from <= text.len() {
            let Some(spans) = self.first_from(text, from) else {
                break;
            };
            let (start, end) = spans[0].unwrap_or((from, from));
            from = if end == start { end + 1 } else { end };
            found.push(spans);
        }
        found
    }

    /// `regex.test(text)`.
    pub fn test(&self, text: &str) -> bool {
        let chars: Vec<char> = text.chars().collect();
        self.exec(&chars).is_some()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The texts of the groups `exec` finds, as Node prints them.
    fn groups(source: &str, text: &str) -> Option<Vec<Option<String>>> {
        let chars: Vec<char> = text.chars().collect();
        let spans = Regex::new(source, "").expect("a pattern").exec(&chars)?;
        let texts = spans
            .into_iter()
            .map(|span| span.map(|(from, to)| chars[from..to].iter().collect()));
        Some(texts.collect())
    }

    fn texts(found: &[Option<&str>]) -> Option<Vec<Option<String>>> {
        Some(found.iter().map(|text| text.map(str::to_string)).collect())
    }

    #[test]
    fn looks_ahead_without_moving() {
        let retired = Regex::new(r"^(?!veo3(?:_fast)?$)veo\d+(?:_[a-z0-9]+)*$", "").unwrap();
        let verdicts = ["veo3", "veo3_fast", "veo3_lite", "veo4_fast"].map(|id| retired.test(id));
        assert_eq!(verdicts, [false, false, true, true]);
        assert_eq!(
            groups(r"a(?=b)(.)", "acab"),
            texts(&[Some("ab"), Some("b")])
        );
    }

    #[test]
    fn a_new_pass_forgets_the_groups_of_the_last() {
        let found = groups(r"(?:(a)|(b))+", "ab");
        assert_eq!(found, texts(&[Some("ab"), None, Some("b")]));
        let found = groups(r"^(-[a-z]+)?(\d)*$", "-x12");
        assert_eq!(found, texts(&[Some("-x12"), Some("-x"), Some("2")]));
    }

    #[test]
    fn a_failed_pass_gives_the_groups_back() {
        let found = groups(r"(?:(a)b|(a)c)+(ad)?", "abacad");
        assert_eq!(found, texts(&[Some("abacad"), None, Some("a"), Some("ad")]));
        let found = groups(r"(?:(a)b?)+c?(ad)", "abad");
        assert_eq!(found, texts(&[Some("abad"), Some("a"), Some("ad")]));
    }

    #[test]
    fn finds_every_match() {
        let marks = Regex::new(r"@(Image|Video)(\d+)", "g").unwrap();
        let text: Vec<char> = "@Image1 and @Video12".chars().collect();
        let spans: Vec<Span> = marks.all(&text).iter().map(|groups| groups[2]).collect();
        assert_eq!(spans, [Some((6, 7)), Some((18, 20))]);
    }
}
