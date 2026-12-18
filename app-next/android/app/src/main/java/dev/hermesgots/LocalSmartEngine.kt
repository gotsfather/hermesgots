package dev.hermesgots

import android.content.Context
import android.util.Log
import dev.ffmpegkit.llama.Llama
import dev.ffmpegkit.llama.LlamaConfig
import dev.ffmpegkit.llama.LlamaModel
import kotlinx.coroutines.runBlocking
import java.io.File

/**
 * Smart cleanup on the phone: a local take's words, heard by Fluid Speech Pro, go through
 * [SmartPass] and then into Coot Scribe 0.8B (its Q4_K_M GGUF run through llama.cpp) with the prompt
 * the model card publishes, and its reply goes back through the pass. The model cleans the words; the
 * pass writes the shapes it cannot — a list on its own lines, a counted run as digits. The engine
 * loads once, runs CPU-only with greedy decoding, and each call starts a fresh single turn so one
 * take never sees another's words.
 *
 * Nothing here is allowed to cost a take its words: a missing model, a failed load or an empty
 * reply answers `null`, and the caller types the words as they were heard.
 */
object LocalSmartEngine {
    private const val TAG = "gots-smart"
    private const val CONTEXT_SIZE = LocalSttModels.CLEANUP_CONTEXT_SIZE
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

    /** Whether this process has already said what runtime it holds and how much room it has. */
    private var said = false

    private fun logRuntimeOnce(context: Context) {
        if (said) return
        said = true
        val runtime = runCatching { Llama.getSystemInfo() }.getOrNull() ?: "unknown"
        Log.i(TAG, "llama.cpp: $runtime")
        val free = LocalModelStore.availableMemoryBytes(context) / (1024 * 1024)
        Log.i(TAG, "available memory before the first load: $free MB")
    }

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
     * Tidies `words` with Coot Scribe, and the pass around it. Returns the tidied words, or `null`
     * when the model cannot answer or answers nothing. Every `null` says why in the log as it is
     * taken: a take types its heard words either way, and a cleanup that went missing with no line
     * written is the one failure nobody can see.
     */
    @Synchronized
    fun clean(context: Context, words: String): String? {
        if (words.isBlank()) return null
        if (!LocalModelStore.isReady(context, LocalSttModels.SMART_ID)) {
            Log.w(TAG, "Smart cleanup was asked for a take, but the model is not on this phone.")
            return null
        }
        return try {
            // The take's words are out before cleanup asks for anything, and this model needs about
            // 0.9 GB where the transcription model holds 0.6–1.2 GB: a phone already swapping its
            // native heap fails the load outright (ModelLoadFailed) with both in hand. The caller
            // releases the other model before calling here; this is the second line of defence, and
            // it logs so a phone that still cannot fit one model says so.
            if (LocalSttEngine.loaded()) {
                Log.i(TAG, "Releasing the transcription model to make room for Smart cleanup.")
                LocalSttEngine.close()
            }
            val active = try {
                ensureLoaded(context, gpuLayers = 0)
            } catch (first: Throwable) {
                // The bundled runtime's CPU-only path hands llama.cpp an empty device list, and the
                // other path leaves it at the default: if one cannot load this GGUF, the other may.
                Log.w(TAG, "Smart cleanup: the CPU-only load failed; trying the default device list.", first)
                ensureLoaded(context, gpuLayers = 1)
            }
            // The list a take names is written as lines before the model reads it: Coot keeps a
            // list it is given and never makes one from prose.
            val shaped = SmartPass.prepare(words)
            val tokens = LocalSttModels.cleanupTokens(shaped.text)
            val reply = runBlocking {
                Llama.complete(
                    model = active,
                    prompt = TRANSCRIPT_OPEN + shaped.text + TRANSCRIPT_CLOSE + THINK_OFF,
                    systemPrompt = systemPrompt(context),
                    maxTokens = tokens,
                )
            }
            val answered = reply.text
            if (answered.isEmpty()) {
                Log.w(TAG, "Smart cleanup answered nothing; the take keeps its heard words.")
                return null
            }
            // The digits come last: Coot writes a counted run back to words often enough that a
            // number written before it does not survive.
            SmartPass.settle(words, shaped, answered)
        } catch (error: Throwable) {
            // Nothing here may cost a take its words, so the failure is logged and the engine closed:
            // the next take loads the model again rather than reusing one that just failed.
            Log.w(TAG, "Smart cleanup failed; the take keeps its heard words.", error)
            close()
            null
        }
    }

    private fun ensureLoaded(context: Context, gpuLayers: Int): LlamaModel {
        engine?.let { return it }
        val model = LocalModelStore.dir(context, LocalSttModels.SMART_ID)
            .let { File(it, LocalSttModels.model(LocalSttModels.SMART_ID)!!.files.single().name) }
        if (!model.isFile) throw IllegalStateException("Smart model is missing: ${model.path}")
        // What the load has to land in, and what it is running on: a load that fails on a phone says
        // neither by itself, and llama.cpp's own reason goes to a stderr this app cannot read.
        logRuntimeOnce(context)
        Log.i(
            TAG,
            "Loading Smart cleanup: gpuLayers=$gpuLayers, context=$CONTEXT_SIZE, " +
                "file=${model.length() / (1024 * 1024)} MB",
        )
        val built = runBlocking {
            Llama.loadModel(
                modelPath = model.path,
                config = LlamaConfig(
                    contextSize = CONTEXT_SIZE,
                    threads = Runtime.getRuntime().availableProcessors().coerceIn(2, 8),
                    gpuLayers = gpuLayers,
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
