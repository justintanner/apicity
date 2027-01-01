//! What the module remembers between calls from its host: the provider
//! specs it was given, and the calls in flight.

use std::cell::RefCell;
use std::collections::HashMap;

use apicity_core::spec::SchemaSource;
use apicity_core::{Call, ProviderSpec, StreamDecoder};

/// One call in flight, and the decoder of its body once it streams.
pub struct Live {
    pub call: Call<'static>,
    pub decoder: Option<StreamDecoder>,
}

#[derive(Default)]
pub struct State {
    /// Specs live for as long as the module does: calls borrow them.
    providers: Vec<&'static ProviderSpec>,
    calls: HashMap<u32, Live>,
    /// The readers of streams that belong to no call; they are numbered with
    /// the calls.
    readers: HashMap<u32, StreamDecoder>,
    next_call: u32,
}

impl State {
    /// `schemas` is what the provider's requests are held against, read when
    /// the first of them is.
    pub fn add_provider(&mut self, mut provider: ProviderSpec, schemas: Option<String>) -> usize {
        provider.schemas = schemas.map(|text| {
            let source = SchemaSource::new(Box::leak(text.into_boxed_str()));
            &*Box::leak(Box::new(source))
        });
        self.providers.push(Box::leak(Box::new(provider)));
        self.providers.len() - 1
    }

    pub fn provider(&self, id: u64) -> Option<&'static ProviderSpec> {
        self.providers.get(usize::try_from(id).ok()?).copied()
    }

    fn next_id(&mut self) -> u32 {
        self.next_call = self.next_call.wrapping_add(1);
        self.next_call
    }

    pub fn add_call(&mut self, call: Call<'static>) -> u32 {
        let id = self.next_id();
        self.calls.insert(
            id,
            Live {
                call,
                decoder: None,
            },
        );
        id
    }

    pub fn add_reader(&mut self, reader: StreamDecoder) -> u32 {
        let id = self.next_id();
        self.readers.insert(id, reader);
        id
    }

    /// What reads the stream `id`: a call's, or one of no call.
    pub fn decoder_mut(&mut self, id: u32) -> Option<&mut StreamDecoder> {
        let of_call = self
            .calls
            .get_mut(&id)
            .and_then(|live| live.decoder.as_mut());
        of_call.or_else(|| self.readers.get_mut(&id))
    }

    /// The same, and forget the call.
    pub fn take_decoder(&mut self, id: u32) -> Option<StreamDecoder> {
        let of_call = self.calls.remove(&id).and_then(|live| live.decoder);
        of_call.or_else(|| self.readers.remove(&id))
    }

    pub fn forget(&mut self, id: u32) {
        self.calls.remove(&id);
        self.readers.remove(&id);
    }

    pub fn call_mut(&mut self, id: u32) -> Option<&mut Live> {
        self.calls.get_mut(&id)
    }

    pub fn take_call(&mut self, id: u32) -> Option<Live> {
        self.calls.remove(&id)
    }

    pub fn put_call(&mut self, id: u32, live: Live) {
        self.calls.insert(id, live);
    }
}

thread_local! {
    static STATE: RefCell<State> = RefCell::new(State::default());
}

/// Run `work` with the module's state. WebAssembly runs one thread, so this
/// is the whole of the synchronisation.
pub fn with_state<T>(work: impl FnOnce(&mut State) -> T) -> T {
    STATE.with(|state| work(&mut state.borrow_mut()))
}

/// Provider specs and their lazy schemas live for the lifetime of the
/// module. During native replay, share that immutable allocation for equal
/// input bytes instead of leaking another copy for every Vitest file.
/// The provider numbers, calls, decoders and sessions remain per thread.
#[cfg(all(feature = "replay", not(target_arch = "wasm32")))]
pub(super) fn load_module(spec: &[u8], schemas: &[u8]) -> serde_json::Value {
    use std::sync::{LazyLock, Mutex};

    type Providers = HashMap<Vec<u8>, (Vec<u8>, &'static ProviderSpec)>;
    static LOADED: LazyLock<Mutex<Providers>> = LazyLock::new(Mutex::default);
    let mut known = LOADED.lock().unwrap();
    if let Some((saved, provider)) = known.get(spec) {
        if saved == schemas {
            let id = with_state(|state| {
                state.providers.push(provider);
                state.providers.len() - 1
            });
            return serde_json::json!({ "ok": true, "provider": id });
        }
    }
    let answer = super::load(spec, schemas);
    if let Some(provider) = answer["provider"]
        .as_u64()
        .and_then(|id| with_state(|state| state.provider(id)))
    {
        known.insert(spec.to_vec(), (schemas.to_vec(), provider));
    }
    answer
}
