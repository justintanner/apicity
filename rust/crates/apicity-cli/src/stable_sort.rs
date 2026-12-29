//! `Array.prototype.sort` for a comparison that contradicts itself.
//!
//! A JavaScript comparison of values that may be missing can call both
//! orders "greater". Rust's own sort may panic on that; V8 gives the same
//! order every time, and for a list shorter than 64 this is how: it takes
//! the run the list starts with and inserts the rest by binary search.

use std::cmp::Ordering;

/// How many items at the start are in order already. A strictly descending
/// run is turned around.
fn leading_run<Item>(items: &mut [Item], compare: impl Fn(&Item, &Item) -> Ordering) -> usize {
    if items.len() < 2 {
        return items.len();
    }
    let is_descending = compare(&items[1], &items[0]).is_lt();
    let mut length = 2;
    while length < items.len()
        && compare(&items[length], &items[length - 1]).is_lt() == is_descending
    {
        length += 1;
    }
    if is_descending {
        items[..length].reverse();
    }
    length
}

/// Sort in place, equal items keeping their order.
pub fn sort_like_v8<Item>(items: &mut [Item], compare: impl Fn(&Item, &Item) -> Ordering) {
    let sorted = leading_run(items, &compare);
    for place in sorted..items.len() {
        let (mut left, mut right) = (0, place);
        while left < right {
            let middle = left + (right - left) / 2;
            match compare(&items[place], &items[middle]).is_lt() {
                true => right = middle,
                false => left = middle + 1,
            }
        }
        items[left..=place].rotate_right(1);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn it_sorts_and_keeps_equal_items_in_order() {
        let mut items = vec![(3, 'a'), (1, 'b'), (2, 'c'), (1, 'd'), (3, 'e')];
        sort_like_v8(&mut items, |left, right| left.0.cmp(&right.0));
        assert_eq!(items, [(1, 'b'), (1, 'd'), (2, 'c'), (3, 'a'), (3, 'e')]);
    }

    #[test]
    fn an_item_that_is_always_greater_stays_where_it_is() {
        let mut items = vec![Some(2), None, Some(1)];
        sort_like_v8(&mut items, |left, right| match (left, right) {
            (Some(left), Some(right)) => left.cmp(right),
            _ => Ordering::Greater,
        });
        assert_eq!(items, [Some(2), None, Some(1)]);
    }
}
