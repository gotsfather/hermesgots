package dev.hermesgots

/**
 * The models Settings › Dictation offers: the Fluid Speech Pro sets that hear a take (f16 for the
 * GPU and NPU, i8 for the CPU) and the Smart cleanup model that tidies the words. Each carries its
 * files, sizes and SHA-256 checksums, the repository each downloads from and which set a phone
 * should download. No Android imports, so the JVM unit tests pin the catalogue without a device.
 */
object LocalSttModels {
    const val REPO = "litert-community/fluid-speech-pro"
    const val COOT_REPO = "Coot-AI/coot-scribe-0.8b"
    const val REVISION = "main"
    const val SMART_ID = "smart"
    private const val ENGINE_PREFIX = "$SMART_ID:"
    const val CLEANUP_CONTEXT_SIZE = 4096
    const val CLEANUP_MIN_TOKENS = 64
    const val CLEANUP_MAX_TOKENS = 2048

    data class SttFile(
        val name: String,
        val bytes: Long,
        val sha256: String,
        val repo: String = REPO,
    )

    data class SttModel(
        val id: String,
        /** "speech" hears the take; "cleanup" tidies the words it heard. */
        val kind: String,
        val title: String,
        val detail: String,
        val sizeLabel: String,
        val files: List<SttFile>,
        val encoders: List<String>,
    )

    /** Under this much RAM the phone gets the CPU set. */
    const val LITE_UNDER_BYTES = 8L * 1024 * 1024 * 1024

    private const val TOKENIZER = "tokenizer.json"
    private const val DECODER = "fluid_speech_pro_decoder_i8.tflite"

    private val MEL = listOf(
        SttFile("fluid_speech_pro_mel_20s.tflite", 2_252_068L, "7684c1444fd4d1dfd6bf51c33d9548312fd2322ead7bcfd269ee3218f45ba28a"),
    )

    private val ENCODERS_I8 = listOf(
        SttFile("fluid_speech_pro_encoder_20s_i8.tflite", 640_882_528L, "4706e10d44c457ad0135e3ac42f73371cea72aeb9fa4122da36ca664f299adcd"),
    )

    private val ENCODERS_F16 = listOf(
        SttFile("fluid_speech_pro_encoder_20s_f16.tflite", 1_219_256_704L, "b11618955cf618bb2a4f6a04bca1bee88db1af50f881fb76f3816d2f3a3ec3cc"),
    )

    private val TOKENIZER_FILE = SttFile(
        TOKENIZER,
        1_159_960L,
        "45a7f44c5e012cfd09e72b333274370ba7785740d27fb1486364e0bb7bbf8b1a",
    )
    private val DECODER_FILE = SttFile(
        DECODER,
        17_866_768L,
        "f33850b82dc81f16978b13158027d1be708129db09115a4300b76cac68f594be",
    )

    /**
     * A model Smart cleanup can run, picked in Settings › Developer: Smart stays one row wherever a
     * reader sees it, and this decides which weights and which prompt format stand behind it. Each
     * keeps its own folder, so switching back to one already downloaded is instant.
     */
    data class SmartEngine(
        val id: String,
        val title: String,
        val detail: String,
        val sizeLabel: String,
        /** The folder its file lives in: Coot keeps `smart`, where it was before there was a choice. */
        val folder: String,
        val file: SttFile,
        /**
         * What it holds in memory once loaded and answering, at the engine's 4096 context: the peak
         * resident size `smart_cli` measured on a host, rounded up. The output buffer for Qwen3.5's
         * 248k-token vocabulary is most of what Coot and Muesli hold beyond their weights.
         */
        val residentBytes: Long,
    )

    const val COOT = "coot"
    const val MUESLI = "muesli"
    const val EMBERON = "emberon"
    const val SPEAKOFLOW = "speakoflow"
    const val DEFAULT_SMART_ENGINE = MUESLI

    /** Coot Scribe 0.8B, a dictation-cleanup fine-tune of Qwen3.5-0.8B, as a Q4_K_M GGUF. */
    private val COOT_FILE = SttFile(
        "coot-scribe-0.8b-Q4_K_M.gguf",
        534_701_696L,
        "1793963f204f8a48ad712afe02f2ff90e957e010006654800a142cf4a1095175",
        COOT_REPO,
    )

    val SMART_ENGINES: List<SmartEngine> = listOf(
        SmartEngine(
            MUESLI,
            "Muesli Cleanup 0.8B",
            "Qwen3.5-0.8B fine-tune, Apache-2.0",
            "0.5 GB",
            "smart-muesli",
            SttFile(
                "qwen35-0.8b-muesli-v12-Q4_K_M.gguf",
                529_296_832L,
                "3e3eabc91542e66f672230b7361917f5fa3a1e06ace61e8157c7a34d121abf8a",
                "Muesli-HQ/qwen35-0.8b-muesli-cleanup-v12-gguf",
            ),
            1_300L * 1024 * 1024,
        ),
        SmartEngine(
            COOT,
            "Coot Scribe 0.8B",
            "Qwen3.5-0.8B fine-tune, MIT",
            "0.5 GB",
            SMART_ID,
            COOT_FILE,
            1_300L * 1024 * 1024,
        ),
        SmartEngine(
            EMBERON,
            "Emberon-2 350M",
            "LFM2.5-350M fine-tune, LFM licence",
            "0.2 GB",
            "smart-emberon",
            SttFile(
                "Emberon-2-Q4_K_M.gguf",
                199_996_928L,
                "18fead8b8df3808ed47a84cd41a5a0617e3374d1a62dd52e3ba4bfb839810ffd",
                "PromethicLabs/Emberon-2",
            ),
            500L * 1024 * 1024,
        ),
        SmartEngine(
            SPEAKOFLOW,
            "SpeakoFlow Mini 0.8B",
            "Qwen3.5-0.8B fine-tune, Apache-2.0",
            "0.5 GB",
            "smart-speakoflow",
            SttFile(
                "SpeakoFlow-Mini-0.8B-Q4_K_M.gguf",
                541_903_616L,
                "530e0a5d4e9314e3bae2c92aecf3ab39ca48e8cfecac41372058f9fcb742329d",
                "SpeakoFlow/speakoflow-mini",
            ),
            1_300L * 1024 * 1024,
        ),
    )

    /** The engine `id` names, or the default for an unknown or unset one. */
    fun smartEngine(id: String?): SmartEngine =
        SMART_ENGINES.firstOrNull { it.id == id } ?: SMART_ENGINES.first { it.id == DEFAULT_SMART_ENGINE }

    /** The Smart catalogue row with the chosen engine's file in place of the default's. */
    fun smartModel(engine: SmartEngine): SttModel =
        model(SMART_ID)!!.copy(sizeLabel = engine.sizeLabel, files = listOf(engine.file))

    val MODELS: List<SttModel> = listOf(
        SttModel(
            id = "full",
            kind = "speech",
            title = "Fluid Speech Pro",
            detail = "Slower, more accurate transcription",
            sizeLabel = "1.2 GB",
            files = MEL + ENCODERS_F16 + listOf(DECODER_FILE, TOKENIZER_FILE),
            encoders = ENCODERS_F16.map { it.name },
        ),
        SttModel(
            id = "lite",
            kind = "speech",
            title = "Fluid Speech Pro Lite",
            detail = "Faster, good for everyday use",
            sizeLabel = "0.7 GB",
            files = MEL + ENCODERS_I8 + listOf(DECODER_FILE, TOKENIZER_FILE),
            encoders = ENCODERS_I8.map { it.name },
        ),
        SttModel(
            id = SMART_ID,
            kind = "cleanup",
            title = "Smart",
            detail = "Cleans up filler words and punctuation.",
            sizeLabel = "0.5 GB",
            files = listOf(smartEngine(null).file),
            encoders = emptyList(),
        ),
    )

    /** The transcription models, in the order the picker lists them. */
    val SPEECH_MODELS: List<SttModel> = MODELS.filter { it.kind == "speech" }

    /** The `f16` set runs on GPU/NPU and the `i8` set on the CPU. */
    val isGpu: (SttModel) -> Boolean = { it.id == "full" }

    /** The engine an id like `smart:coot` names, whichever engine Smart is on; null for any other id. */
    fun engineOf(id: String?): SmartEngine? =
        id?.takeIf { it.startsWith(ENGINE_PREFIX) }
            ?.removePrefix(ENGINE_PREFIX)
            ?.let { name -> SMART_ENGINES.firstOrNull { it.id == name } }

    /** The id one Smart engine is downloaded, deleted and read by, whichever engine Smart is on. */
    fun engineModelId(engine: SmartEngine): String = ENGINE_PREFIX + engine.id

    fun model(id: String?): SttModel? =
        engineOf(id)?.let { smartModel(it).copy(id = engineModelId(it), title = it.title) }
            ?: MODELS.firstOrNull { it.id == id }

    fun recommendedId(totalMemoryBytes: Long): String =
        if (totalMemoryBytes > 0 && totalMemoryBytes < LITE_UNDER_BYTES) "lite" else "full"

    /** What tidies a local take's words: Smart only while its flag is on, chosen and downloaded. */
    fun cleanupMode(smartCleanup: Boolean, chosen: String, ready: Boolean): String =
        if (smartCleanup && chosen == "smart" && ready) "smart" else "normal"

    /** One finished local take as its History row keeps it: the words, what cleaned them, whether they changed. */
    data class RecordedTake(val text: String, val level: String?, val cleaned: Boolean)

    /**
     * A finished local take's row: the Smart model's reply where it answered, the words as heard
     * where it did not. A reply that repeats the words it was given is cleanup having run and found
     * nothing to change, so the level names Smart and `cleaned` says only that the words did not move.
     */
    fun recordedTake(cleaned: String?, heard: String): RecordedTake {
        val reply = cleaned?.takeIf { it.isNotBlank() } ?: return RecordedTake(heard, null, false)
        return RecordedTake(reply, "smart", reply != heard)
    }

    /** The output budget a take of `words` asks the cleanup model for, bounded for the context. */
    fun cleanupTokens(words: String): Int =
        (words.trim().split(Regex("\\s+")).size * 2 + 64)
            .coerceIn(CLEANUP_MIN_TOKENS, CLEANUP_MAX_TOKENS)

    /** Files left in a model's folder by an older download that this catalogue no longer names. */
    fun staleModelFiles(model: SttModel, present: Collection<String>): List<String> {
        val kept = model.files.map { it.name }.toSet()
        val parts = model.files.map { "${it.name}.part" }.toSet()
        return present.filter { it !in kept && it !in parts }
    }

    fun totalBytes(model: SttModel): Long = model.files.sumOf { it.bytes }

    fun url(file: SttFile): String {
        val encoded = java.net.URLEncoder.encode(file.name, "UTF-8").replace("+", "%20")
        return "https://huggingface.co/${file.repo}/resolve/$REVISION/$encoded"
    }

    data class ModelStatus(
        val id: String,
        val phase: String,
        val progress: Int? = null,
        val error: String? = null,
    )

    data class ModelsState(
        val recommended: String,
        val selected: String?,
        val models: List<ModelStatus>,
        val cleanup: String,
        /** Every Smart engine by its own id, whichever one Smart is on. */
        val engines: List<ModelStatus>,
    )
}
