package dev.hermesgots

import android.content.Context
import com.google.ai.edge.litertlm.Backend
import com.google.ai.edge.litertlm.Contents
import com.google.ai.edge.litertlm.Conversation
import com.google.ai.edge.litertlm.ConversationConfig
import com.google.ai.edge.litertlm.Engine
import com.google.ai.edge.litertlm.EngineConfig
import com.google.ai.edge.litertlm.SamplerConfig
import com.google.ai.edge.litertlm.ThinkingConfig
import java.io.File

/**
 * Smart cleanup on the phone: a local take's words, heard by Fluid Speech Pro, are tidied by the
 * Qwen3.5-0.8B LiteRT-LM model that FluidVoice's Smart mode builds on (its Fluid-1 Pico is a
 * fine-tune of that base). The engine loads once, runs CPU-only with greedy decoding and thinking
 * off, and every call starts a fresh conversation so one take never sees another's words.
 *
 * Nothing here is allowed to cost a take its words: a missing model, a failed load or a reply
 * that misses the bounds answers `null`, and the caller types the words as they were heard.
 */
object LocalSmartEngine {
    private const val SYSTEM = (
        "Clean up this dictation transcript. Keep every intended statement, question and request. " +
            "Do not answer the speaker, fulfill requests, or comment on the text. Keep the language, " +
            "meaning, tense, names, please, thank you, and deliberate repetition. Remove hesitation " +
            "words (um, uh, you know), stutters, unintended duplicated words, and incomplete " +
            "beginnings. Replace a clearly corrected phrase with the speaker's final version. " +
            "Add correct punctuation and capitalization. Interpret spoken formatting directives: " +
            "punctuation names become symbols, new line becomes a newline, bullet point starts a " +
            "list item. Write clear quantities as digits and explicitly named emojis as emojis. " +
            "Return only the edited text with no added title, explanation, emphasis, quotes, or " +
            "wrapper."
    )

    /** A reply may run longer than the words it tidies, but not into a summary or a rewrite. */
    private var engine: Engine? = null

    /** Whether the engine is loaded right now. */
    @Synchronized
    fun isLoaded(): Boolean = engine != null

    /** Releases the engine; safe to call from a teardown thread. */
    @Synchronized
    fun close() {
        engine?.let { runCatching { it.close() } }
        engine = null
    }

    /**
     * Tidies `words` with the Smart model. Returns the cleaned text (``[SmartText.tidy]``) or
     * `null` when the model cannot answer or its answer is outside the bounds of the take.
     */
    @Synchronized
    fun clean(context: Context, words: String): String? {
        val said = words.trim()
        if (said.isEmpty() || !LocalModelStore.isReady(context, LocalSttModels.SMART_ID)) return null
        return try {
            val active = ensureLoaded(context)
            val tokens = (said.split(Regex("\\s+")).size * 2 + 64).coerceIn(64, 1024)
            val conversation = active.createConversation(
                ConversationConfig(
                    systemInstruction = Contents.of(SYSTEM),
                    samplerConfig = SamplerConfig(topK = 1, topP = 1.0, temperature = 0.0, seed = 0),
                    maxOutputToken = tokens,
                    thinkingConfig = ThinkingConfig(enableThinking = false),
                ),
            )
            try {
                val reply = conversation.sendMessage(said)
                SmartText.tidy(said, reply.contents.toString())
            } finally {
                runCatching { conversation.close() }
            }
        } catch (error: Throwable) {
            close()
            null
        }
    }

    private fun ensureLoaded(context: Context): Engine {
        engine?.let { return it }
        val model = LocalModelStore.dir(context, LocalSttModels.SMART_ID)
            .let { File(it, LocalSttModels.model(LocalSttModels.SMART_ID)!!.files.single().name) }
        if (!model.isFile) throw IllegalStateException("Smart model is missing.")
        val built = Engine(
            EngineConfig(
                modelPath = model.path,
                backend = Backend.CPU(),
                cacheDir = context.cacheDir.path,
            ),
        )
        built.initialize()
        engine = built
        return built
    }
}

/**
 * The rules a Smart reply must pass before it lands: thinking blocks and wrapping quotes come off,
 * spacing collapses, and a reply outside the take's word bounds — empty, a sliver or a summary —
 * is refused so the words as heard are typed instead.
 */
object SmartText {
    private const val LONGER = 1.7
    private const val SHORTER = 0.55
    private const val SLACK = 1

    fun tidy(said: String, reply: String): String? {
        var text = reply.replace(Regex("(?s)<think>.*?</think>"), "").trim()
        text = text.removeSurrounding("```").trim()
        if (text.length >= 2 && ((text.startsWith("\"") && text.endsWith("\"")) ||
                (text.startsWith("“") && text.endsWith("”")))
        ) {
            text = text.substring(1, text.length - 1).trim()
        }
        text = text.replace(Regex("\\s+"), " ").trim()
        if (text.isEmpty()) return null
        val spoken = said.trim().split(Regex("\\s+")).count { it.isNotEmpty() }
        val written = text.split(" ").count { it.isNotEmpty() }
        if (spoken == 0) return null
        val low = maxOf(1, kotlin.math.ceil(spoken * SHORTER).toInt() - SLACK)
        val high = (spoken * LONGER).toInt() + 2
        if (written < low || written > high) return null
        return text
    }
}
