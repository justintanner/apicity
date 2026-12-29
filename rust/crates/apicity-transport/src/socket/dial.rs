//! A connection until its socket is open: nothing in it may stay silent for
//! longer than the caller has patience.

use std::io::{self, ErrorKind, Read, Write};
use std::net::{TcpStream, ToSocketAddrs};
use std::sync::Arc;
use std::time::{Duration, Instant};

use ureq::rustls::pki_types::ServerName;
use ureq::rustls::{ClientConfig, ClientConnection, Stream};

use super::place::Place;

/// A connection to a server, encrypted when its place asks for that.
pub(super) struct Dialed {
    tcp: TcpStream,
    tls: Option<ClientConnection>,
}

/// The time there still is before `end`.
fn left_until(end: Instant) -> io::Result<Duration> {
    let left = end.saturating_duration_since(Instant::now());
    (!left.is_zero())
        .then_some(left)
        .ok_or_else(|| ErrorKind::TimedOut.into())
}

/// A connection to the first of the host's addresses that answers. One that
/// says nothing uses up the time of the others.
fn reach(place: &Place, patience: Option<Duration>) -> io::Result<TcpStream> {
    let end = patience.map(|length| Instant::now() + length);
    let mut failure = io::Error::from(ErrorKind::AddrNotAvailable);
    for address in (place.host.as_str(), place.port).to_socket_addrs()? {
        let tried = match end {
            Some(end) => TcpStream::connect_timeout(&address, left_until(end)?),
            None => TcpStream::connect(address),
        };
        match tried {
            Ok(tcp) => return Ok(tcp),
            Err(error) => failure = error,
        }
    }
    Err(failure)
}

fn encryption(place: &Place, trust: Arc<ClientConfig>) -> io::Result<ClientConnection> {
    let name = ServerName::try_from(place.host.clone()).map_err(io::Error::other)?;
    ClientConnection::new(trust, name).map_err(io::Error::other)
}

impl Dialed {
    pub fn to(
        place: &Place,
        trust: impl FnOnce() -> Arc<ClientConfig>,
        patience: Option<Duration>,
    ) -> io::Result<Self> {
        let tcp = reach(place, patience)?;
        tcp.set_nodelay(true)?;
        tcp.set_read_timeout(patience)?;
        tcp.set_write_timeout(patience)?;
        let tls = place
            .is_secure
            .then(|| encryption(place, trust()))
            .transpose()?;
        Ok(Self { tcp, tls })
    }

    /// The connection for good, which may be silent as long as it likes.
    pub fn into_parts(self) -> io::Result<(TcpStream, Option<ClientConnection>)> {
        self.tcp.set_read_timeout(None)?;
        self.tcp.set_write_timeout(None)?;
        Ok((self.tcp, self.tls))
    }
}

impl Read for Dialed {
    fn read(&mut self, bytes: &mut [u8]) -> io::Result<usize> {
        match &mut self.tls {
            Some(tls) => Stream::new(tls, &mut self.tcp).read(bytes),
            None => self.tcp.read(bytes),
        }
    }
}

impl Write for Dialed {
    fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
        match &mut self.tls {
            Some(tls) => Stream::new(tls, &mut self.tcp).write(bytes),
            None => self.tcp.write(bytes),
        }
    }

    fn flush(&mut self) -> io::Result<()> {
        match &mut self.tls {
            Some(tls) => Stream::new(tls, &mut self.tcp).flush(),
            None => self.tcp.flush(),
        }
    }
}
