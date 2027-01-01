//! The Markdown tables of `har report` and `har cost`.

use apicity_core::json::f64_to_js_string;

/// One cell: a text, a number as JavaScript prints it, or nothing.
#[derive(Debug, Clone, PartialEq)]
pub enum Cell {
    Text(String),
    Number(f64),
    Missing,
}

impl From<&str> for Cell {
    fn from(text: &str) -> Self {
        Self::Text(text.to_string())
    }
}

impl From<String> for Cell {
    fn from(text: String) -> Self {
        Self::Text(text)
    }
}

impl From<f64> for Cell {
    fn from(number: f64) -> Self {
        Self::Number(number)
    }
}

impl From<usize> for Cell {
    fn from(count: usize) -> Self {
        Self::Number(count as f64)
    }
}

impl<Inner: Into<Cell>> From<Option<Inner>> for Cell {
    fn from(value: Option<Inner>) -> Self {
        value.map_or(Self::Missing, Into::into)
    }
}

impl Cell {
    fn text(&self) -> String {
        match self {
            Self::Text(text) => text.replace('|', "\\|").replace('\n', " "),
            Self::Number(number) => f64_to_js_string(*number),
            Self::Missing => "n/a".to_string(),
        }
    }
}

fn line(cells: &[Cell]) -> String {
    let cells: Vec<String> = cells.iter().map(Cell::text).collect();
    format!("| {} |", cells.join(" | "))
}

/// A Markdown table: the header, its rule, then the rows.
pub fn table(headers: &[&str], rows: &[Vec<Cell>]) -> String {
    let header: Vec<Cell> = headers.iter().map(|name| Cell::from(*name)).collect();
    let rule: Vec<Cell> = headers.iter().map(|_| Cell::from("---")).collect();
    let mut lines = vec![line(&header), line(&rule)];
    lines.extend(rows.iter().map(|row| line(row)));
    lines.join("\n")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_cell_stays_on_its_line_and_in_its_column() {
        let rows = [vec!["a|b\nc".into(), 1.50.into(), None::<f64>.into()]];
        let text = table(&["x", "y", "z"], &rows);
        assert_eq!(
            text,
            "| x | y | z |\n| --- | --- | --- |\n| a\\|b c | 1.5 | n/a |"
        );
    }
}
