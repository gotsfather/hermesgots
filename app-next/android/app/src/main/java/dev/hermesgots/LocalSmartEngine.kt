package dev.hermesgots

import android.content.Context
import dev.ffmpegkit.llama.Llama
import dev.ffmpegkit.llama.LlamaConfig
import dev.ffmpegkit.llama.LlamaModel
import kotlinx.coroutines.runBlocking
import java.io.File

/**
 * Smart cleanup on the phone: a local take's words, heard by Fluid Speech Pro, go straight into
 * Coot Scribe 0.8B (its Q4_K_M GGUF run through llama.cpp) with the prompt the model card publishes
 * and the model's reply is returned unchanged. The engine loads once, runs CPU-only with greedy
 * decoding, and each call starts a fresh single turn so one take never sees another's words.
 *
 * Nothing here is allowed to cost a take its words: a missing model, a failed load or an empty
 * reply answers `null`, and the caller types the words as they were heard.
 */
object LocalSmartEngine {
    private const val CONTEXT_SIZE = 4096
    private const val TRANSCRIPT_OPEN = "<transcript>\n"
    private const val TRANSCRIPT_CLOSE = "\n</transcript>\n\nOutput only the cleaned transcript."
    // Qwen3.5's own template writes a closed think block when thinking is off, but llama-android's
    // ChatML wrapper ends at `<|im_start|>assistant\n`; closing the turn and writing that block in
    // the user text keeps Coot Scribe from answering with a thinking trace.
    private const val THINK_OFF =
        "<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n"

    /** The app and the prompt bench read this one file, so a prompt change is tested where it lands. */
    private fun systemPrompt(context: Context): String =
        context.resources.openRawResource(R.raw.smart_cleanup_prompt)
            .bufferedReader()
            .use { it.readText() }
            .trim()

    private var engine: LlamaModel? = null

    /** Whether the engine is loaded right now. */
    @Synchronized
    fun isLoaded(): Boolean = engine != null

    /** Releases the engine; safe to call from a teardown thread. */
    @Synchronized
    fun close() {
        engine?.let { runCatching { Llama.releaseModel(it) } }
        engine = null
    }

    /**
     * Tidies `words` with Coot Scribe. Returns the model's reply exactly as it came back, or `null`
     * when the model cannot answer or answers nothing.
     */
    @Synchronized
    fun clean(context: Context, words: String): String? {
        if (words.isBlank() || !LocalModelStore.isReady(context, LocalSttModels.SMART_ID)) return null
        return try {
            val active = ensureLoaded(context)
            val tokens = (words.trim().split(Regex("\\s+")).size * 2 + 64).coerceIn(64, 1024)
            val reply = runBlocking {
                Llama.complete(
                    model = active,
                    prompt = TRANSCRIPT_OPEN + words + TRANSCRIPT_CLOSE + THINK_OFF,
                    systemPrompt = systemPrompt(context),
                    maxTokens = tokens,
                )
            }
            reply.text.ifEmpty { null }
        } catch (error: Throwable) {
            close()
            null
        }
    }

    private fun ensureLoaded(context: Context): LlamaModel {
        engine?.let { return it }
        val model = LocalModelStore.dir(context, LocalSttModels.SMART_ID)
            .let { File(it, LocalSttModels.model(LocalSttModels.SMART_ID)!!.files.single().name) }
        if (!model.isFile) throw IllegalStateException("Smart model is missing.")
        val built = runBlocking {
            Llama.loadModel(
                modelPath = model.path,
                config = LlamaConfig(
                    contextSize = CONTEXT_SIZE,
                    threads = Runtime.getRuntime().availableProcessors().coerceIn(2, 8),
                    gpuLayers = 0,
                    temperature = 0f,
                    topP = 1f,
                    topK = 1,
                    seed = 0,
                ),
            )
        }
        engine = built
        return built
    }
}
