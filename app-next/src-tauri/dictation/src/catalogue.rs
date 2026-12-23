//! The models Settings › Dictation offers the Mac: the same Fluid Speech Pro sets and Smart cleanup
//! model the phone downloads (`LocalSttModels.kt`, `src/lib/local-model.ts`), file for file, with the
//! same checksums. Pure data, so the tests pin the catalogue against the phone's.

pub const SPEECH_REPO: &str = "litert-community/fluid-speech-pro";
pub const SMART_REPO: &str = "Coot-AI/coot-scribe-0.8b";
pub const REVISION: &str = "main";
pub const SMART_ID: &str = "smart";
/// Apple Speech: macOS's own model, which the system downloads and keeps (`apple.rs`).
pub const APPLE_ID: &str = "apple";
pub const CLEANUP_CONTEXT_SIZE: u32 = 4096;
pub const CLEANUP_MIN_TOKENS: usize = 64;
pub const CLEANUP_MAX_TOKENS: usize = 2048;
pub const TOKENIZER: &str = "tokenizer.json";
pub const DECODER: &str = "fluid_speech_pro_decoder_i8.tflite";
pub const MEL: &str = "fluid_speech_pro_mel_20s.tflite";

/// Under this much memory the Mac is pointed at the CPU set, as a phone is.
pub const LITE_UNDER_BYTES: u64 = 8 * 1024 * 1024 * 1024;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct File {
    pub name: &'static str,
    pub bytes: u64,
    pub sha256: &'static str,
    pub repo: &'static str,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    /// Hears the take.
    Speech,
    /// Tidies the words it heard.
    Cleanup,
}

#[derive(Debug, Clone, Copy)]
pub struct Model {
    pub id: &'static str,
    pub kind: Kind,
    pub title: &'static str,
    pub files: &'static [File],
    /// The encoder graph; the f16 one runs on the GPU, the i8 one on the CPU.
    pub encoder: Option<&'static str>,
}

const MEL_FILE: File = File {
    name: MEL,
    bytes: 2_252_068,
    sha256: "7684c1444fd4d1dfd6bf51c33d9548312fd2322ead7bcfd269ee3218f45ba28a",
    repo: SPEECH_REPO,
};
const ENCODER_I8: File = File {
    name: "fluid_speech_pro_encoder_20s_i8.tflite",
    bytes: 640_882_528,
    sha256: "4706e10d44c457ad0135e3ac42f73371cea72aeb9fa4122da36ca664f299adcd",
    repo: SPEECH_REPO,
};
const ENCODER_F16: File = File {
    name: "fluid_speech_pro_encoder_20s_f16.tflite",
    bytes: 1_219_256_704,
    sha256: "b11618955cf618bb2a4f6a04bca1bee88db1af50f881fb76f3816d2f3a3ec3cc",
    repo: SPEECH_REPO,
};
const DECODER_FILE: File = File {
    name: DECODER,
    bytes: 17_866_768,
    sha256: "f33850b82dc81f16978b13158027d1be708129db09115a4300b76cac68f594be",
    repo: SPEECH_REPO,
};
const TOKENIZER_FILE: File = File {
    name: TOKENIZER,
    bytes: 1_159_960,
    sha256: "45a7f44c5e012cfd09e72b333274370ba7785740d27fb1486364e0bb7bbf8b1a",
    repo: SPEECH_REPO,
};
/// Coot Scribe 0.8B, a dictation-cleanup fine-tune of Qwen3.5-0.8B, as a Q4_K_M GGUF.
pub const SMART_FILE: File = File {
    name: "coot-scribe-0.8b-Q4_K_M.gguf",
    bytes: 534_701_696,
    sha256: "1793963f204f8a48ad712afe02f2ff90e957e010006654800a142cf4a1095175",
    repo: SMART_REPO,
};

pub const MODELS: &[Model] = &[
    Model {
        id: "full",
        kind: Kind::Speech,
        title: "Fluid Speech Pro",
        files: &[MEL_FILE, ENCODER_F16, DECODER_FILE, TOKENIZER_FILE],
        encoder: Some(ENCODER_F16.name),
    },
    Model {
        id: "lite",
        kind: Kind::Speech,
        title: "Fluid Speech Pro Lite",
        files: &[MEL_FILE, ENCODER_I8, DECODER_FILE, TOKENIZER_FILE],
        encoder: Some(ENCODER_I8.name),
    },
    Model {
        id: SMART_ID,
        kind: Kind::Cleanup,
        title: "Smart",
        files: &[SMART_FILE],
        encoder: None,
    },
];

/// Apple Speech has no files of ours: the system downloads its model and keeps it. It is not in
/// `MODELS`, which is the phone's catalogue file for file; the store lists it only where it runs.
pub const APPLE: Model = Model {
    id: APPLE_ID,
    kind: Kind::Speech,
    title: "Apple Speech",
    files: &[],
    encoder: None,
};

pub fn model(id: &str) -> Option<&'static Model> {
    if id == APPLE_ID {
        return Some(&APPLE);
    }
    MODELS.iter().find(|one| one.id == id)
}

/// The f16 set is the one worth a GPU; the i8 set runs on the CPU.
pub fn is_gpu(model: &Model) -> bool {
    model.id == "full"
}

pub fn recommended_id(total_memory_bytes: u64) -> &'static str {
    if total_memory_bytes > 0 && total_memory_bytes < LITE_UNDER_BYTES {
        "lite"
    } else {
        "full"
    }
}

/// What tidies a local take's words: Smart only while its switch is on, chosen and downloaded.
pub fn cleanup_mode(smart_cleanup: bool, chosen: &str, ready: bool) -> &'static str {
    if smart_cleanup && chosen == "smart" && ready {
        "smart"
    } else {
        "normal"
    }
}

/// The output budget a take of `words` asks the cleanup model for, bounded for the context.
pub fn cleanup_tokens(words: &str) -> usize {
    (words.split_whitespace().count() * 2 + 64).clamp(CLEANUP_MIN_TOKENS, CLEANUP_MAX_TOKENS)
}

pub fn total_bytes(model: &Model) -> u64 {
    model.files.iter().map(|file| file.bytes).sum()
}

/// Files left in a model's folder by an older download that this catalogue no longer names.
pub fn stale_files<'a>(model: &Model, present: impl IntoIterator<Item = &'a str>) -> Vec<String> {
    present
        .into_iter()
        .filter(|name| {
            !model
                .files
                .iter()
                .any(|file| file.name == *name || format!("{}.part", file.name) == *name)
        })
        .map(str::to_string)
        .collect()
}

pub fn url(file: &File) -> String {
    let mut encoded = String::new();
    for byte in file.name.bytes() {
        match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                encoded.push(byte as char)
            }
            _ => encoded.push_str(&format!("%{byte:02X}")),
        }
    }
    format!(
        "https://huggingface.co/{}/resolve/{REVISION}/{encoded}",
        file.repo
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The phone's catalogue in TypeScript, read as text: a file renamed or re-hashed on one side and
    /// not the other fails here rather than as a checksum error on someone's Mac.
    #[test]
    fn matches_the_phone_catalogue() {
        let ts = include_str!("../../../src/lib/local-model.ts");
        for model in MODELS {
            for file in model.files {
                assert!(
                    ts.contains(&format!("\"{}\"", file.name)),
                    "{} is not in local-model.ts",
                    file.name
                );
                assert!(
                    ts.contains(file.sha256),
                    "{}'s checksum differs from local-model.ts",
                    file.name
                );
                let bytes = file.bytes.to_string();
                let grouped: String = bytes
                    .chars()
                    .rev()
                    .collect::<Vec<_>>()
                    .chunks(3)
                    .map(|chunk| chunk.iter().collect::<String>())
                    .collect::<Vec<_>>()
                    .join("_")
                    .chars()
                    .rev()
                    .collect();
                assert!(
                    ts.contains(&grouped),
                    "{}'s size differs from local-model.ts",
                    file.name
                );
            }
        }
    }

    #[test]
    fn a_take_asks_for_a_bounded_budget() {
        assert_eq!(cleanup_tokens("one two"), 68);
        assert_eq!(cleanup_tokens(&"word ".repeat(5000)), CLEANUP_MAX_TOKENS);
    }

    #[test]
    fn only_files_the_catalogue_no_longer_names_are_stale() {
        let lite = model("lite").unwrap();
        let stale = stale_files(
            lite,
            [
                MEL,
                "fluid_speech_pro_encoder_20s_i8.tflite.part",
                "old.tflite",
            ],
        );
        assert_eq!(stale, vec!["old.tflite".to_string()]);
    }

    #[test]
    fn smart_runs_only_when_switched_on_chosen_and_ready() {
        assert_eq!(cleanup_mode(true, "smart", true), "smart");
        assert_eq!(cleanup_mode(false, "smart", true), "normal");
        assert_eq!(cleanup_mode(true, "smart", false), "normal");
    }

    #[test]
    fn a_url_points_at_the_pinned_revision() {
        assert_eq!(
            url(&SMART_FILE),
            "https://huggingface.co/Coot-AI/coot-scribe-0.8b/resolve/main/coot-scribe-0.8b-Q4_K_M.gguf"
        );
    }
}
