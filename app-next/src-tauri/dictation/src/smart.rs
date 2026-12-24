//! Smart cleanup on the Mac, as the phone's `LocalSmartEngine.kt` runs it: a take's heard words go
//! through `smart_pass::prepare`, then into Coot Scribe 0.8B (its Q4_K_M GGUF through llama.cpp) with
//! the prompt the phone and the bench send, greedy and thinking off, and the reply back through
//! `smart_pass::settle`. Each call is a fresh single turn, so one take never sees another's words.
//!
//! Nothing here may cost a take its words: a missing model, a failed load or an empty reply answers
//! `None`, and the caller pastes the words as they were heard.

use std::path::Path;
#[cfg(feature = "smart")]
use std::path::PathBuf;

use crate::catalogue;
#[cfg(feature = "smart")]
use crate::catalogue::CLEANUP_CONTEXT_SIZE;
use crate::smart_pass;

/// The system prompt, read from the one file the phone and the prompt bench read.
pub const SYSTEM_PROMPT: &str =
    include_str!("../../../android/app/src/main/res/raw/smart_cleanup_prompt.txt");

/// The exact turn the phone sends for Coot Scribe (`SmartTurn.kt`, and `phone_turn` in
/// `bench/smart_cleanup/__main__.py`): its system prompt, the model card's `<transcript>` wrapper and
/// Qwen3.5's assistant turn with thinking off, which keeps Coot Scribe from answering with a thinking
/// trace.
pub fn prompt(words: &str) -> String {
    format!(
        "<|im_start|>system\n{}<|im_end|>\n<|im_start|>user\n<transcript>\n{words}\n</transcript>\n\n\
         Output only the cleaned transcript.<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n",
        SYSTEM_PROMPT.trim()
    )
}

/// Tidies `words` given a way to ask the model: prepare, ask, settle. `None` where the model answered
/// nothing, so the caller keeps the heard words.
pub fn clean_with(
    words: &str,
    ask: impl FnOnce(&str, usize) -> Result<String, String>,
) -> Result<Option<String>, String> {
    if words.trim().is_empty() {
        return Ok(None);
    }
    let shaped = smart_pass::prepare(words);
    let reply = ask(
        &prompt(&shaped.text),
        catalogue::cleanup_tokens(&shaped.text),
    )?;
    let reply = reply.trim();
    if reply.is_empty() {
        return Ok(None);
    }
    Ok(Some(smart_pass::settle(words, &shaped, reply)))
}

#[cfg(feature = "smart")]
mod engine {
    use std::num::NonZeroU32;
    use std::path::Path;
    use std::sync::OnceLock;

    use llama_cpp_2::context::params::LlamaContextParams;
    use llama_cpp_2::llama_backend::LlamaBackend;
    use llama_cpp_2::llama_batch::LlamaBatch;
    use llama_cpp_2::model::LlamaModel;
    use llama_cpp_2::model::params::LlamaModelParams;
    use llama_cpp_2::sampling::LlamaSampler;

    use super::CLEANUP_CONTEXT_SIZE;

    fn backend() -> Result<&'static LlamaBackend, String> {
        static BACKEND: OnceLock<Result<LlamaBackend, String>> = OnceLock::new();
        BACKEND
            .get_or_init(|| {
                let mut backend = LlamaBackend::init().map_err(|error| error.to_string())?;
                backend.void_logs();
                Ok(backend)
            })
            .as_ref()
            .map_err(Clone::clone)
    }

    pub struct Loaded(LlamaModel);

    pub fn load(path: &Path, gpu: bool) -> Result<Loaded, String> {
        let params = LlamaModelParams::default().with_n_gpu_layers(if gpu { 999 } else { 0 });
        LlamaModel::load_from_file(backend()?, path, &params)
            .map(Loaded)
            .map_err(|error| format!("Couldn't load Smart cleanup: {error}"))
    }

    fn threads() -> i32 {
        std::thread::available_parallelism()
            .map_or(4, |n| n.get())
            .clamp(2, 8) as i32
    }

    impl Loaded {
        /// Greedy completion of `prompt`, at most `max_tokens` long, in a context of its own.
        pub fn complete(&self, prompt: &str, max_tokens: usize) -> Result<String, String> {
            let model = &self.0;
            let params = LlamaContextParams::default()
                .with_n_ctx(NonZeroU32::new(CLEANUP_CONTEXT_SIZE))
                .with_n_batch(CLEANUP_CONTEXT_SIZE)
                .with_n_threads(threads())
                .with_n_threads_batch(threads());
            let mut context = model
                .new_context(backend()?, params)
                .map_err(|error| error.to_string())?;
            let vocab = model.vocab();
            let tokens = vocab.tokenize(prompt.as_bytes(), vocab.should_add_bos(), true);
            let room = CLEANUP_CONTEXT_SIZE as usize;
            if tokens.is_empty() || tokens.len() + max_tokens > room {
                return Err(format!(
                    "The take is too long to clean ({} tokens).",
                    tokens.len()
                ));
            }
            let mut batch = LlamaBatch::new(room, 1);
            let last = tokens.len() - 1;
            for (at, token) in tokens.iter().enumerate() {
                batch
                    .add(*token, at as i32, &[0], at == last)
                    .map_err(|error| error.to_string())?;
            }
            context
                .decode(&mut batch)
                .map_err(|error| error.to_string())?;
            let mut sampler = LlamaSampler::greedy();
            let mut bytes = Vec::new();
            for position in (tokens.len() as i32..).take(max_tokens) {
                let token = sampler.sample(&context, batch.n_tokens() - 1);
                sampler.accept(token);
                if vocab.is_eog(token) {
                    break;
                }
                vocab.token_to_piece_into(token, &mut bytes, false, None);
                batch.clear();
                batch
                    .add(token, position, &[0], true)
                    .map_err(|error| error.to_string())?;
                context
                    .decode(&mut batch)
                    .map_err(|error| error.to_string())?;
            }
            Ok(String::from_utf8_lossy(&bytes).into_owned())
        }
    }
}

/// Holds Coot Scribe, once loaded.
pub struct Smart {
    #[cfg(feature = "smart")]
    loaded: Option<engine::Loaded>,
    #[cfg(feature = "smart")]
    path: Option<PathBuf>,
}

impl Default for Smart {
    fn default() -> Self {
        Self::new()
    }
}

impl Smart {
    pub fn new() -> Self {
        Self {
            #[cfg(feature = "smart")]
            loaded: None,
            #[cfg(feature = "smart")]
            path: None,
        }
    }

    pub fn is_loaded(&self) -> bool {
        #[cfg(feature = "smart")]
        return self.loaded.is_some();
        #[cfg(not(feature = "smart"))]
        false
    }

    pub fn close(&mut self) {
        #[cfg(feature = "smart")]
        {
            self.loaded = None;
            self.path = None;
        }
    }

    /// Tidies `words` with the GGUF at `path`. A failure closes the engine, so the next take loads it
    /// again rather than reusing one that just failed.
    pub fn clean(&mut self, path: &Path, words: &str) -> Result<Option<String>, String> {
        #[cfg(feature = "smart")]
        {
            if self.path.as_deref() != Some(path) {
                self.close();
            }
            if self.loaded.is_none() {
                // The GPU first on a Mac; the CPU-only load the phone uses where Metal can't take it.
                let loaded = engine::load(path, cfg!(target_os = "macos"))
                    .or_else(|_| engine::load(path, false))?;
                self.loaded = Some(loaded);
                self.path = Some(path.to_path_buf());
            }
            let loaded = self.loaded.as_ref().unwrap();
            let result = clean_with(words, |prompt, tokens| loaded.complete(prompt, tokens));
            if result.is_err() {
                self.close();
            }
            result
        }
        #[cfg(not(feature = "smart"))]
        {
            let _ = (path, words);
            Err("This build has no Smart cleanup.".into())
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_prompt_is_the_phone_s() {
        let rendered = prompt("hello there");
        assert!(
            rendered.starts_with("<|im_start|>system\nYou are a text filter, not an assistant.")
        );
        assert!(rendered.contains("<transcript>\nhello there\n</transcript>"));
        assert!(rendered.ends_with(
            "cleaned transcript.<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n"
        ));
        assert_eq!(rendered.matches("<|im_start|>assistant").count(), 1);
    }

    #[test]
    fn an_empty_reply_keeps_the_heard_words() {
        assert_eq!(clean_with("hello", |_, _| Ok("  ".into())).unwrap(), None);
    }

    #[test]
    fn the_reply_is_settled_by_the_pass() {
        let cleaned = clean_with("add twenty five dollars", |_, _| {
            Ok("add twenty five dollars".into())
        })
        .unwrap();
        assert_eq!(cleaned.as_deref(), Some("Add twenty five dollars."));
    }
}
