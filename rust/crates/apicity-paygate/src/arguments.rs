//! The options of a command: `--name value` or `--name=value`.

/// What was given for each option, in the order of the command line. An
/// option at the very end has no value.
#[derive(Debug, Default)]
pub struct Options {
    given: Vec<(&'static str, Option<String>)>,
    /// The arguments that are none of the options.
    pub unknown: Vec<String>,
}

/// The option an argument names, and the value that is part of it.
fn option_in(argument: &str, names: &[&'static str]) -> Option<(&'static str, Option<String>)> {
    names.iter().find_map(|name| {
        let rest = argument.strip_prefix(name)?;
        match rest.strip_prefix('=') {
            Some(value) => Some((*name, Some(value.to_string()))),
            None => rest.is_empty().then_some((*name, None)),
        }
    })
}

impl Options {
    pub fn read(arguments: &[String], names: &[&'static str]) -> Self {
        let mut options = Self::default();
        let mut rest = arguments.iter();
        while let Some(argument) = rest.next() {
            match option_in(argument, names) {
                Some((name, Some(value))) => options.given.push((name, Some(value))),
                Some((name, None)) => options.given.push((name, rest.next().cloned())),
                None => options.unknown.push(argument.clone()),
            }
        }
        options
    }

    /// The same, where an argument that is no option is an error.
    pub fn read_all(arguments: &[String], names: &[&'static str]) -> Result<Self, String> {
        let options = Self::read(arguments, names);
        match options.unknown.first() {
            Some(argument) => Err(format!("Unknown argument: {argument}")),
            None => Ok(options),
        }
    }

    /// The last value given for an option.
    pub fn value(&self, name: &str) -> Option<&str> {
        let last = self.given.iter().rev().find(|(given, _)| *given == name);
        last.and_then(|(_, value)| value.as_deref())
    }

    /// The value of an option that has to be given.
    pub fn required(&self, name: &str) -> Result<&str, String> {
        self.value(name).ok_or_else(|| missing(name))
    }

    /// The same for one that may not be empty either.
    pub fn filled(&self, name: &str) -> Result<&str, String> {
        self.value(name)
            .filter(|value| !value.is_empty())
            .ok_or_else(|| missing(name))
    }
}

fn missing(name: &str) -> String {
    format!("Missing required argument: {name}")
}
