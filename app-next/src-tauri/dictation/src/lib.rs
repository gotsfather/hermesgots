//! On-device dictation for the Mac app: the phone's pipeline, the same models and the same rules,
//! in Rust. `Dictation` is what the shell holds: the model store, the transcription engine and the
//! Smart cleanup engine, one model in memory at a time as the phone keeps them (ADR 0284).

pub mod audio;
pub mod catalogue;
pub mod hold;
pub mod litert;
pub mod settings;
pub mod smart;
pub mod smart_pass;
pub mod store;
pub mod stt;
pub mod tdt;
pub mod tokenizer;

use std::path::PathBuf;
use std::sync::Mutex;

pub use store::{ModelsState, Store};

/// What a finished cleanup answers: the words, and whether the Smart model answered at all — a reply
/// that is the words it was given is cleanup having run, not cleanup having failed.
#[derive(Debug, Clone, serde::Serialize)]
pub struct Cleaned {
    pub text: String,
    pub smart: bool,
}

pub struct Dictation {
    pub store: Store,
    engines: Mutex<Engines>,
}

struct Engines {
    stt: stt::Engine,
    smart: smart::Smart,
}

impl Dictation {
    /// `models` is where downloads go; `runtime` is the folder holding `libLiteRt` and its
    /// accelerators (the app bundle's Frameworks).
    pub fn new(models: PathBuf, runtime: PathBuf, total_memory: u64) -> Self {
        Self {
            store: Store::new(models, total_memory),
            engines: Mutex::new(Engines {
                stt: stt::Engine::new(runtime),
                smart: smart::Smart::new(),
            }),
        }
    }

    /// Whether this computer can run the transcription model at all.
    pub fn available(&self) -> bool {
        self.engines.lock().unwrap().stt.available()
    }

    /// Why a take can't be heard here, or `None` when it can.
    pub fn problem(&self) -> Option<String> {
        if !self.available() {
            return Some("Local transcription isn’t available on this Mac.".into());
        }
        if self.store.selected().is_none() {
            return Some("Choose a transcription model first.".into());
        }
        None
    }

    /// Hears one 16 kHz mono 16-bit WAV.
    pub fn transcribe_wav(&self, wav: &[u8]) -> Result<String, String> {
        let samples = audio::float_from_wav(wav)?;
        self.transcribe(&samples)
    }

    pub fn transcribe(&self, samples: &[f32]) -> Result<String, String> {
        let model = self
            .store
            .selected()
            .ok_or("Choose a transcription model first.")?;
        let mut engines = self.engines.lock().unwrap();
        // One model in memory at a time: Coot Scribe goes before the transcription model loads.
        if engines.smart.is_loaded() {
            engines.smart.close();
        }
        let folder = self.store.dir(model.id);
        Ok(engines.stt.transcribe(model.id, &folder, samples)?.text)
    }

    /// Tidies a finished take's words when Smart is switched on, chosen and ready; otherwise, or when
    /// the model fails or answers nothing, the words as heard.
    pub fn clean(&self, words: &str) -> Cleaned {
        let heard = Cleaned {
            text: words.to_string(),
            smart: false,
        };
        if words.trim().is_empty() || self.store.cleanup() != "smart" {
            return heard;
        }
        let path = self
            .store
            .dir(catalogue::SMART_ID)
            .join(catalogue::SMART_FILE.name);
        let mut engines = self.engines.lock().unwrap();
        if engines.stt.is_loaded() {
            engines.stt.close();
        }
        match engines.smart.clean(&path, words) {
            Ok(Some(text)) => Cleaned { text, smart: true },
            Ok(None) => heard,
            Err(error) => {
                eprintln!("[gots] Smart cleanup failed; the take keeps its heard words: {error}");
                heard
            }
        }
    }

    /// Releases both models, as the app does when dictation is turned off.
    pub fn release(&self) {
        let mut engines = self.engines.lock().unwrap();
        engines.stt.close();
        engines.smart.close();
    }
}
