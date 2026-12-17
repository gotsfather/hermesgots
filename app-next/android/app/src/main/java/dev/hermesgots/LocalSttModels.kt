package dev.hermesgots

/**
 * The Fluid Speech Pro model sets Settings › Dictation offers: the files, their sizes and SHA-256
 * checksums, and which set a phone should download. No Android imports, so the JVM unit tests pin
 * the catalogue and the recommendation without a device.
 *
 * The publisher ships two sets: the `f16` encoder set for the GPU and the NPU, and the `i8`
 * encoder set for the CPU. The `i8` set is half the size and is the Lite model older phones get.
 */
object LocalSttModels {
    const val REPO = "litert-community/fluid-speech-pro"
    const val REVISION = "main"

    data class SttFile(val name: String, val bytes: Long, val sha256: String)

    data class SttModel(
        val id: String,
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
        SttFile("fluid_speech_pro_mel_10s.tflite", 1_608_068L, "89cdd51d80f1fb829584b6d8d24e188a8f0c880b1aefae070245b71dc8977ccd"),
        SttFile("fluid_speech_pro_mel_20s.tflite", 2_252_068L, "7684c1444fd4d1dfd6bf51c33d9548312fd2322ead7bcfd269ee3218f45ba28a"),
        SttFile("fluid_speech_pro_mel_30s.tflite", 2_896_076L, "7deaca292363096375bcf1a64904dd1891ca9409ddba2e067a88e121803f10cc"),
    )

    private val ENCODERS_I8 = listOf(
        SttFile("fluid_speech_pro_encoder_10s_i8.tflite", 616_306_528L, "1769f48f6f5d8523faf56529aa460a45984b78d1380ecbb681aa9153e4e04a74"),
        SttFile("fluid_speech_pro_encoder_20s_i8.tflite", 640_882_528L, "4706e10d44c457ad0135e3ac42f73371cea72aeb9fa4122da36ca664f299adcd"),
        SttFile("fluid_speech_pro_encoder_30s_i8.tflite", 665_458_528L, "35dbae8e711bd24fcbfd9c648bebe4b05d01030047c5921a49df5738bc41c1f4"),
    )

    private val ENCODERS_F16 = listOf(
        SttFile("fluid_speech_pro_encoder_10s_f16.tflite", 1_194_680_704L, "21048424b2b5758d1226a27282881687b87dfc074c8a043b78d1e1ca4246edac"),
        SttFile("fluid_speech_pro_encoder_20s_f16.tflite", 1_219_256_704L, "b11618955cf618bb2a4f6a04bca1bee88db1af50f881fb76f3816d2f3a3ec3cc"),
        SttFile("fluid_speech_pro_encoder_30s_f16.tflite", 1_243_832_704L, "ec8367ef3a4ed3786c7126cd46176df5af7134e928054b7c57145d330d0c08b3"),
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

    val MODELS: List<SttModel> = listOf(
        SttModel(
            id = "full",
            title = "Fluid Speech Pro",
            detail = "Full model for newer phones. Runs on the GPU or NPU.",
            sizeLabel = "3.7 GB",
            files = MEL + ENCODERS_F16 + listOf(DECODER_FILE, TOKENIZER_FILE),
            encoders = ENCODERS_F16.map { it.name },
        ),
        SttModel(
            id = "lite",
            title = "Fluid Speech Pro Lite",
            detail = "Lite model for older phones. Runs on the CPU.",
            sizeLabel = "1.9 GB",
            files = MEL + ENCODERS_I8 + listOf(DECODER_FILE, TOKENIZER_FILE),
            encoders = ENCODERS_I8.map { it.name },
        ),
    )

    /** The `f16` set runs on GPU/NPU and the `i8` set on the CPU. */
    val isGpu: (SttModel) -> Boolean = { it.id == "full" }

    fun model(id: String?): SttModel? = MODELS.firstOrNull { it.id == id }

    fun recommendedId(totalMemoryBytes: Long): String =
        if (totalMemoryBytes > 0 && totalMemoryBytes < LITE_UNDER_BYTES) "lite" else "full"

    fun totalBytes(model: SttModel): Long = model.files.sumOf { it.bytes }

    fun url(file: SttFile): String {
        val encoded = java.net.URLEncoder.encode(file.name, "UTF-8").replace("+", "%20")
        return "https://huggingface.co/$REPO/resolve/$REVISION/$encoded"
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
    )
}
