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
    /** The app and the prompt bench read this one file, so a prompt change is tested where it lands. */
    private fun systemPrompt(context: Context): String =
        context.resources.openRawResource(R.raw.smart_cleanup_prompt)
            .bufferedReader()
            .use { it.readText() }
            .trim()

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
            val prepared = SmartText.prepare(said)
            val tokens = (prepared.text.split(Regex("\\s+")).size * 2 + 64).coerceIn(64, 1024)
            val conversation = active.createConversation(
                ConversationConfig(
                    systemInstruction = Contents.of(systemPrompt(context)),
                    samplerConfig = SamplerConfig(topK = 1, topP = 1.0, temperature = 0.0, seed = 0),
                    maxOutputToken = tokens,
                    thinkingConfig = ThinkingConfig(enableThinking = false),
                ),
            )
            try {
                val reply = conversation.sendMessage(prepared.text)
                SmartText.settle(said, prepared, reply.contents.toString())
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
 * The rules around a Smart reply: deterministic directives before the model (`prepare`), reply
 * cleanup and guards after it (`settle`), and the word-bound check a reply must pass before it lands.
 */
object SmartText {
    private const val LONGER = 1.7
    private const val SHORTER = 0.55
    private const val SLACK = 1
    private val SPACES = Regex("[ \\t]+")
    private val LIST_MARKER = Regex("^(?:[-*•]|\\d+[.)])\\s+")
    private val PUNCT = listOf(
        "question mark" to "?",
        "exclamation mark" to "!",
        "comma" to ",",
        "period" to ".",
        "colon" to ":",
        "semicolon" to ";",
    )
    private val ONES: Map<String, Int> =
        "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen"
            .split(" ").mapIndexed { index, word -> word to index }.toMap()
    private val TENS: Map<String, Int> =
        "twenty thirty forty fifty sixty seventy eighty ninety"
            .split(" ").mapIndexed { index, word -> word to (index + 2) * 10 }.toMap()
    private val UNITS = ("dollars dollar minutes minute hours hour days day weeks week months month " +
        "years year items item people person").split(" ").toSet()
    private val NON_LIST = """
        the a an to of in on at for and or but is are was were be been do does did can could will
        would should must have has had i you he she it we they my your his her its our their this that
        these those not no yes please hi hello thanks thank what when where who why how which up down
        out over new line call tell remind email message text send book buy order pick put get go come
        see make create write add move moved start stop open close read check ask answer say talk pay
        clean fix help need want know think feel take give find keep let show follow plan schedule
        reschedule summarize translate rewrite speak
    """.trimIndent().split(Regex("\\s+")).toSet()
    private val NO_WAIT = Regex("\\bno[\\s,.;:!?\\-–—]*wait\\b", RegexOption.IGNORE_CASE)
    private val BULLET_DIRECTIVE = Regex("\\bbullet points?\\b", RegexOption.IGNORE_CASE)
    private val NEW_LINE = Regex("\\s*\\bnew line\\b\\s*", RegexOption.IGNORE_CASE)
    private val REQUEST_VERB = Regex(
        "^\\s*please\\s+(tell|remind|ask|email|message|text|call|send|book|buy|order)\\s+",
        RegexOption.IGNORE_CASE,
    )
    private val REQUEST_COMMAND = Regex(
        "^\\s*(summarize|translate|rewrite|explain|proofread|fix)\\s+this\\s*:?\\s*",
        RegexOption.IGNORE_CASE,
    )

    data class Prepared(val text: String, val changed: Boolean)

    fun tidy(said: String, reply: String): String? = accept(said, normalize(reply))

    fun settle(said: String, prepared: Prepared, reply: String): String {
        val normalized = normalize(reply)
        val chosen = if (prepared.changed) sane(prepared.text, normalized) ?: prepared.text else normalized
        return accept(prepared.text, polish(said, chosen)) ?: polish(said, prepared.text)
    }

    fun prepare(said: String): Prepared {
        val original = said.trim().split(Regex("\\s+")).filter { it.isNotEmpty() }.joinToString(" ")
        var text = original
        val corrections = NO_WAIT.findAll(text).toList()
        if (corrections.isNotEmpty()) {
            text = text.substring(corrections.last().range.last + 1).trim(' ', ',', '.', ';', ':')
        }
        if (BULLET_DIRECTIVE.containsMatchIn(text)) {
            val parts = BULLET_DIRECTIVE.split(text)
            var prefix = parts.firstOrNull().orEmpty().trim(' ', ':', ',', '.')
            if (Regex("(?i)(make|create|give me|write)\\s+a\\s+list").matches(prefix)) prefix = ""
            val items = parts.drop(1).map { it.trim(' ', ',', '.') }.filter { it.isNotEmpty() }
            if (items.isNotEmpty()) {
                text = (if (prefix.isNotEmpty()) "$prefix\n" else "") +
                    items.joinToString("\n") { "- $it" }
            }
        } else {
            for ((name, symbol) in PUNCT) {
                val pattern = "\\s*\\b" + name.replace(" ", "\\s+") + "\\b\\s*"
                text = Regex(pattern, RegexOption.IGNORE_CASE).replace(text) { symbol + " " }
            }
            text = Regex("[ ]+").replace(text, " ").trim()
            text = Regex("\\s+([,.;:!?])").replace(text) { it.groupValues[1] }
            text = NEW_LINE.replace(text, "\n")
            text = text.split("\n").joinToString("\n") { numberWords(it) }
            if (!Regex("\\bcomma\\b|\\bperiod\\b", RegexOption.IGNORE_CASE).containsMatchIn(text)) {
                bareList(text)?.let { text = it }
            }
        }
        return Prepared(text, text != original)
    }

    private fun normalize(reply: String): String {
        var text = reply.replace(Regex("(?s)<think>.*?</think>"), "").trim()
        text = text.removeSurrounding("```").trim()
        if (text.length >= 2 && ((text.startsWith("\"") && text.endsWith("\"")) ||
                (text.startsWith("“") && text.endsWith("”")))
        ) {
            text = text.substring(1, text.length - 1).trim()
        }
        return text.replace("\r\n", "\n").replace('\r', '\n')
            .split('\n')
            .map { it.trim().replace(SPACES, " ") }
            .filter { it.isNotEmpty() }
            .joinToString("\n")
    }

    private fun accept(said: String, text: String): String? {
        if (text.isEmpty()) return null
        val spoken = said.trim().split(Regex("\\s+")).count { it.isNotEmpty() }
        val written = text.lines().sumOf { line ->
            line.replace(LIST_MARKER, "").trim().split(Regex("\\s+")).count { it.isNotEmpty() }
        }
        if (spoken == 0) return null
        val low = maxOf(1, kotlin.math.ceil(spoken * SHORTER).toInt() - SLACK)
        val high = (spoken * LONGER).toInt() + 2
        if (written < low || written > high) return null
        return text
    }

    private fun sane(prepared: String, reply: String): String? {
        val expectedLines = prepared.split("\n").map { it.trim().replace(SPACES, " ") }
            .filter { it.isNotEmpty() }
        var gotLines = reply.split("\n").map { it.trim().replace(SPACES, " ") }
            .filter { it.isNotEmpty() }
        gotLines = gotLines.filter { Regex("[-*•\\s]").replace(it, "").isNotEmpty() }
        if (gotLines.size != expectedLines.size) return null
        if (gotLines.toSet().size != gotLines.size) return null
        for (index in expectedLines.indices) {
            val expected = expectedLines[index]
            val got = gotLines[index]
            if (expected.startsWith("- ") && !got.startsWith("- ")) return null
            if (!expected.startsWith("- ") && got.startsWith("- ")) return null
            val expectedWords = wordsOf(expected)
            val gotWords = wordsOf(got)
            if (expectedWords.isNotEmpty() && gotWords.isNotEmpty() &&
                expectedWords.intersect(gotWords).isEmpty()
            ) return null
        }
        return gotLines.joinToString("\n")
    }

    private fun polish(said: String, reply: String): String {
        val lines = reply.replace("\r\n", "\n").split("\n")
            .map { it.trim().replace(SPACES, " ") }
            .filter { it.isNotEmpty() }
            .map { if (it.startsWith("- ")) it else capitalize(it) }
            .map { if (it.startsWith("- ") || Regex("[.!?]$").containsMatchIn(it)) it else "$it." }
        var text = lines.joinToString("\n")
        val command = REQUEST_COMMAND.find(said)
        if (command != null && !text.lowercase().contains(command.groupValues[1].lowercase())) {
            var prefix = command.value.trim()
            if (!prefix.endsWith(":")) prefix += ":"
            val body = if (text.isNotEmpty() && text[0].isUpperCase()) {
                text[0].lowercaseChar() + text.substring(1)
            } else {
                text
            }
            text = (capitalize(prefix) + " " + body).trim()
        }
        val request = REQUEST_VERB.find(said)
        if (request != null && !text.lowercase().contains(request.groupValues[1].lowercase())) {
            text = ("Please " + request.groupValues[1].lowercase() + " " + text).trim()
        }
        return text
    }

    private fun capitalize(line: String): String {
        val match = Regex("[A-Za-z]").find(line) ?: return line
        val at = match.range.first
        return line.substring(0, at) + line[at].uppercaseChar() + line.substring(at + 1)
    }

    private fun wordsOf(text: String): Set<String> =
        Regex("[a-z0-9]+").findAll(text.lowercase()).map { it.value }.toSet()

    private fun wordOf(raw: String): String = raw.lowercase().replace(Regex("[^a-z]"), "")

    private fun numberWords(text: String): String {
        val words = text.trim().split(" ").filter { it.isNotEmpty() }
        val out = ArrayList<String>()
        var index = 0
        while (index < words.size) {
            val raw = words[index]
            val word = wordOf(raw)
            val nextRaw = if (index + 1 < words.size) words[index + 1] else ""
            val next = wordOf(nextRaw)
            val tens = TENS[word]
            val one = ONES[word]
            val nextOne = ONES[next]
            val nextTens = TENS[next]
            if (tens != null && nextOne != null && nextOne < 10) {
                out.add((tens + nextOne).toString())
                index += 2
                continue
            }
            if (one != null && one in 1..12 && nextTens != null) {
                out.add("$one:$nextTens")
                index += 2
                continue
            }
            if (tens != null) {
                out.add(tens.toString())
                index += 1
                continue
            }
            if (one != null && one in 1..19 && next in UNITS) {
                out.add(one.toString())
                index += 1
                continue
            }
            out.add(raw)
            index += 1
        }
        return out.joinToString(" ")
    }

    private fun bareList(text: String): String? {
        if (text.contains('\n')) return null
        val clean = text.trim().trimEnd('.', '!', '?').trim()
        if (clean.isEmpty()) return null
        val comma = clean.contains(',')
        val raw = clean.split(Regex("[\\s,]+")).filter { it.isNotEmpty() }
        val items = raw.filterIndexed { index, word ->
            !(comma && index > 0 && word.equals("and", ignoreCase = true))
        }
        if (items.size < 2) return null
        if (items.any { !Regex("[A-Za-z]+").matches(it) }) return null
        if (items.any { it.lowercase() in NON_LIST }) return null
        val lowerFirst = items.drop(1).all { it[0].isLowerCase() }
        val shown = if (lowerFirst) items.map { it.lowercase() } else items
        return shown.joinToString("\n") { "- $it" }
    }
}
