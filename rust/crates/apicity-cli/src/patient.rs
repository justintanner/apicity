//! A stream that waits where others give up.
//!
//! A terminal or a pipe is shared with the programs around this one, and one
//! of them may have set it not to block. A write to it is then refused while
//! it is full, and what was to be written would be lost.

use std::io::{self, Write};
use std::thread;
use std::time::Duration;

/// How long to leave the reader alone before the next attempt.
const PAUSE: Duration = Duration::from_millis(1);

pub struct Patient<W>(pub W);

impl<W: Write> Patient<W> {
    fn insist<T>(&mut self, mut attempt: impl FnMut(&mut W) -> io::Result<T>) -> io::Result<T> {
        loop {
            match attempt(&mut self.0) {
                Err(error) if error.kind() == io::ErrorKind::WouldBlock => thread::sleep(PAUSE),
                done => return done,
            }
        }
    }
}

impl<W: Write> Write for Patient<W> {
    fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
        self.insist(|stream| stream.write(bytes))
    }

    fn flush(&mut self) -> io::Result<()> {
        self.insist(|stream| stream.flush())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Takes three bytes at a time, and refuses every other attempt.
    #[derive(Default)]
    struct Busy {
        taken: Vec<u8>,
        attempts: usize,
    }

    impl Write for Busy {
        fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
            self.attempts += 1;
            if self.attempts % 2 == 1 {
                return Err(io::ErrorKind::WouldBlock.into());
            }
            let count = bytes.len().min(3);
            self.taken.extend(&bytes[..count]);
            Ok(count)
        }

        fn flush(&mut self) -> io::Result<()> {
            Err(io::ErrorKind::StorageFull.into())
        }
    }

    #[test]
    fn nothing_is_lost_to_a_full_pipe() {
        let mut stream = Patient(Busy::default());
        stream
            .write_all(b"ten bytes!")
            .expect("it takes them all in the end");
        assert_eq!(stream.0.taken, b"ten bytes!");
    }

    #[test]
    fn any_other_failure_is_passed_on() {
        let failure = Patient(Busy::default()).flush().expect_err("a full disk");
        assert_eq!(failure.kind(), io::ErrorKind::StorageFull);
    }
}
