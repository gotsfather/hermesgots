package dev.hermesgots

/**
 * The deterministic half of Smart cleanup, mirrored in Python (`bench/smart_cleanup/pipeline.py`).
 *
 * Directives and guards the local 0.8B model cannot do reliably are handled here: spoken punctuation,
 * new lines, bullet points, numbered lists, self-corrections, counted numbers, request prefixes and
 * loose model replies. The model still cleans ordinary dictation; this layer keeps the fixed shapes
 * fixed.
 *
 * A list becomes lines only when the speaker names one: "Grocery list", "make a list" or "bullet
 * point". A bare comma list in ordinary speech stays a sentence, because bulleting every one of them
 * turned prose into a list.
 *
 * `prepare` runs before Coot Scribe and `settle` after it. Coot keeps a list it is given and never
 * makes one from prose, and it writes a counted run back to words, so the shape goes in first and the
 * digits come out last.
 */
object SmartPass {

    /** The words a cleanup is about to send, and whether the pass changed them. */
    data class Prepared(val text: String, val changed: Boolean)

    private val PUNCT: Map<String, String> =
        linkedMapOf(
            "question mark" to "?",
            "exclamation mark" to "!",
            "comma" to ",",
            "period" to ".",
            "colon" to ":",
            "semicolon" to ";",
        )

    private val ONES: Map<String, Int> =
        (
            "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen " +
                "fifteen sixteen seventeen eighteen nineteen"
            )
            .split(" ")
            .withIndex()
            .associate { (index, word) -> word to index }

    private val TENS: Map<String, Int> =
        "twenty thirty forty fifty sixty seventy eighty ninety"
            .split(" ")
            .withIndex()
            .associate { (index, word) -> word to (index + 2) * 10 }

    private val UNITS =
        setOf(
            "dollars", "dollar", "minutes", "minute", "hours", "hour", "days", "day", "weeks",
            "week", "months", "month", "years", "year", "items", "item", "people", "person",
        )

    private val FILLERS = setOf("um", "uh", "er", "erm", "ah")

    private val REQUEST_VERB =
        Regex(
            "^\\s*please\\s+(tell|remind|ask|email|message|text|call|send|book|buy|order)\\s+",
            RegexOption.IGNORE_CASE,
        )
    private val REQUEST_COMMAND =
        Regex(
            "^\\s*(summarize|translate|rewrite|explain|proofread|fix)\\s+this\\s*:?\\s*",
            RegexOption.IGNORE_CASE,
        )
    private val BULLET_DIRECTIVE = Regex("\\bbullet points?\\b", RegexOption.IGNORE_CASE)
    private val LIST_CUE = Regex("\\b(list|lists)\\b", RegexOption.IGNORE_CASE)
    private val NO_WAIT = Regex("\\bno[\\s,.;:!?\\-\u2013\u2014]*wait\\b", RegexOption.IGNORE_CASE)
    private val NEW_LINE = Regex("\\s*\\bnew line\\b\\s*", RegexOption.IGNORE_CASE)

    /** A spoken correction between two items of a named list: the item after it replaces the one before. */
    private val CORRECTION =
        Regex("^(?:oh no|no wait|scratch that|i mean|actually|sorry)[.!,]?$", RegexOption.IGNORE_CASE)
    private val ORDINAL_WORD = "(?:" + (ONES.keys + TENS.keys).joinToString("|") + ")"
    private val ORDINAL = Regex("\\bnumber\\s+($ORDINAL_WORD)\\b", RegexOption.IGNORE_CASE)
    private val COUNTED = Regex(
        "\\b$ORDINAL_WORD\\b(?:\\s*(?:,|and)\\s*\\b$ORDINAL_WORD\\b)+",
        RegexOption.IGNORE_CASE,
    )
    private val NUMBERED_LINE = Regex("^\\d+[.)]\\s+")
    private val SENTENCE = Regex("[^.!?]+[.!?]*")
    private val FILENAME = Regex("^[\\w./-]*[./][\\w./-]*$")

    private fun sentences(text: String): List<String> =
        SENTENCE.findAll(text).map { it.value }.filter { it.isNotBlank() }.toList()

    private fun spoken(sentence: String): String = sentence.trim().trim(',', '.', ';', ':')

    /** A run of counted numbers said as words reads as digits: "one, two, three" reads "1, 2, 3". */
    private fun countedRun(text: String): String =
        COUNTED.replace(text) { match ->
            val found = match.value.split(Regex(",|\\band\\b")).map { it.trim() }
            val numbers = found.map { ONES[it.lowercase()] }
            if (numbers.size < 2 || numbers.any { it == null }) {
                match.value
            } else {
                numbers.joinToString(", ") { it.toString() }
            }
        }

    private fun numberWords(text: String): String {
        val words = text.split(" ").filter { it.isNotEmpty() }
        val out = mutableListOf<String>()
        var index = 0
        while (index < words.size) {
            val raw = words[index]
            val word = raw.lowercase().replace(Regex("[^a-z]"), "")
            val next = words.getOrNull(index + 1)?.lowercase()?.replace(Regex("[^a-z]"), "") ?: ""
            val ones = ONES[word]
            val tens = TENS[word]
            if (tens != null && ONES[next] != null && ONES[next]!! < 10) {
                out.add((tens + ONES[next]!!).toString())
                index += 2
                continue
            }
            if (ones != null && ones in 1..12 && TENS[next] != null) {
                out.add("$ones:${TENS[next]}")
                index += 2
                continue
            }
            if (tens != null) {
                out.add(tens.toString())
                index += 1
                continue
            }
            if (ones != null && ones in 1..19 && UNITS.contains(next)) {
                out.add(ones.toString())
                index += 1
                continue
            }
            out.add(raw)
            index += 1
        }
        return out.joinToString(" ")
    }

    /** The items a named list says, with a correction dropping the item it replaces. */
    private fun items(text: String): List<String> {
        val said = mutableListOf<String>()
        for (sentence in sentences(text)) {
            val line = spoken(sentence)
            if (line.isBlank()) continue
            if (CORRECTION.matches(line)) {
                said.add(REPLACED)
                continue
            }
            for (part in line.split(Regex(",|\\band\\b"))) {
                var item = part.trim().trim(',', '.', ';', ':')
                while (item.isNotEmpty() && FILLERS.contains(item.split(" ").first().lowercase())) {
                    item = item.split(" ", limit = 2).getOrElse(1) { "" }.trim()
                }
                if (item.isNotEmpty()) said.add(item)
            }
        }
        val listed = mutableListOf<String>()
        var replaced = false
        for (item in said) {
            if (item == REPLACED) {
                replaced = true
                continue
            }
            if (replaced && listed.isNotEmpty()) listed[listed.size - 1] = item else listed.add(item)
            replaced = false
        }
        return listed
    }

    private const val REPLACED = "\u0000"

    /** A list the speaker numbers: "Number one. Do this. Number two. Do that." reads "1. …". */
    private fun numberedList(text: String): String? {
        val lines = mutableListOf<String>()
        var current: String? = null
        for (sentence in sentences(text)) {
            val line = sentence.trim()
            if (line.isBlank()) continue
            val found = ORDINAL.find(line)
            if (found != null) {
                current?.let { lines.add(it.trim(',', '.', ';', ':')) }
                val word = found.groupValues[1].lowercase()
                val number = ONES[word] ?: TENS[word]
                val rest = line.substring(found.range.last + 1).trim(',', '.', ';', ':')
                current = if (rest.isNotEmpty()) "$number. $rest" else "$number."
                continue
            }
            if (current == null) return null
            current = "$current $line".trim()
        }
        current?.let { lines.add(it.trim(',', '.', ';', ':')) }
        if (lines.size < 2) return null
        return lines.joinToString("\n")
    }

    /** A list the speaker names: "Grocery list. Apples, mangoes." reads a heading and one item a line. */
    private fun namedList(text: String): String? {
        val said = sentences(text).map { it.trim() }.filter { it.isNotEmpty() }
        if (said.size < 2) return null
        val heading = spoken(said[0])
        if (!LIST_CUE.containsMatchIn(heading)) return null
        if (heading.lowercase().startsWith("make") ||
            heading.lowercase().startsWith("create") ||
            heading.lowercase().startsWith("write")
        ) {
            return null
        }
        val listed = items(said.drop(1).joinToString(" "))
        if (listed.size < 2) return null
        return heading + ":\n" + listed.joinToString("\n") { "- $it" }
    }

    fun prepare(said: String): Prepared {
        val original = said.split(Regex("\\s+")).filter { it.isNotEmpty() }.joinToString(" ")
        var text = original
        numberedList(text)?.let { return Prepared(it, it != original) }
        if (BULLET_DIRECTIVE.containsMatchIn(text)) {
            val parts = BULLET_DIRECTIVE.split(text)
            var prefix = parts.firstOrNull().orEmpty().trim(' ', ':', ',', '.')
            if (Regex("(?i)(make|create|give me|write)\\s+a\\s+list").matches(prefix)) prefix = ""
            val listed = parts.drop(1).map { it.trim(' ', ',', '.') }.filter { it.isNotEmpty() }
            if (listed.isNotEmpty()) {
                val body = listed.joinToString("\n") { "- $it" }
                text = if (prefix.isNotEmpty()) "$prefix\n$body" else body
            }
        } else {
            namedList(text)?.let { return Prepared(it, it != original) }
            // A correction in prose keeps only what was said after it; a list's own correction is
            // the item that replaces another, which `items` has already read.
            val corrections = NO_WAIT.findAll(text).toList()
            if (corrections.isNotEmpty()) {
                text = text.substring(corrections.last().range.last + 1).trim(',', '.', ';', ':')
            }
            for ((name, symbol) in PUNCT.entries.sortedByDescending { it.key.length }) {
                val pattern = Regex("\\s*\\b" + name.replace(" ", "\\s+") + "\\b\\s*", RegexOption.IGNORE_CASE)
                text = pattern.replace(text) { "$symbol " }
            }
            text = text.replace(Regex("[ ]+"), " ").trim()
            text = text.replace(Regex("\\s+([,.;:!?])"), "$1").trim()
            text = NEW_LINE.replace(text, "\n")
            text = text.split("\n").joinToString("\n") { numberWords(it) }
        }
        return Prepared(text, text != original)
    }

    /** The model's reply as the pass accepts it, or null when it is not this take's own words. */
    private fun sane(prepared: String, reply: String): String? {
        val expected =
            prepared.split("\n").map { it.trim().replace(Regex("\\s+"), " ") }.filter { it.isNotEmpty() }
        val got =
            reply.trim().replace("\r\n", "\n").split("\n")
                .map { it.trim().replace(Regex("\\s+"), " ") }
                .filter { it.isNotEmpty() }
                .filter { it.replace(Regex("[-*\u2022\\s]"), "").isNotEmpty() }
        if (got.size != expected.size) return null
        if (got.size != got.toSet().size) return null
        for ((want, have) in expected.zip(got)) {
            if (want.startsWith("- ") && !have.startsWith("- ")) return null
            if (!want.startsWith("- ") && have.startsWith("- ")) return null
            if (NUMBERED_LINE.containsMatchIn(want) && !NUMBERED_LINE.containsMatchIn(have)) return null
            val wantWords = Regex("[a-z0-9]+").findAll(want.lowercase()).map { it.value }.toSet()
            val haveWords = Regex("[a-z0-9]+").findAll(have.lowercase()).map { it.value }.toSet()
            if (wantWords.isNotEmpty() && haveWords.isNotEmpty() && wantWords.intersect(haveWords).isEmpty()) {
                return null
            }
        }
        return got.joinToString("\n")
    }

    private fun capitalize(line: String): String {
        val at = line.indexOfFirst { it.isLetter() }
        if (at < 0) return line
        return line.substring(0, at) + line[at].uppercaseChar() + line.substring(at + 1)
    }

    /** A line's first letter in capitals, and a list item's too: "mangoes" reads "Mangoes". */
    private fun head(line: String): String {
        if (!line.startsWith("- ")) return capitalize(line)
        val item = line.substring(2)
        val first = item.split(" ").firstOrNull().orEmpty()
        if (FILENAME.matches(first) || (first.isNotEmpty() && first == first.uppercase())) return line
        return "- " + capitalize(item)
    }

    fun settle(said: String, prepared: Prepared, reply: String): String {
        val chosen = if (prepared.changed) sane(prepared.text, reply) ?: prepared.text else reply
        val lines =
            chosen.trim().replace("\r\n", "\n").split("\n")
                .map { it.trim().replace(Regex("\\s+"), " ") }
                .filter { it.isNotEmpty() }
                .map { head(it) }
        val fixed = mutableListOf<String>()
        for ((index, line) in lines.withIndex()) {
            val last = index == lines.size - 1
            if (line.startsWith("- ") || Regex("[.!?:;]$").containsMatchIn(line)) {
                fixed.add(line)
                continue
            }
            // A numbered item keeps its own punctuation until the list ends, where the sentence does.
            if (NUMBERED_LINE.containsMatchIn(line) && !last) {
                fixed.add(line)
                continue
            }
            fixed.add("$line.")
        }
        var text = fixed.joinToString("\n") { countedRun(it) }
        REQUEST_COMMAND.find(said)?.let { command ->
            val verb = command.groupValues[1].lowercase()
            if (!text.lowercase().contains(verb)) {
                var prefix = command.value.trim()
                if (!prefix.endsWith(":")) prefix += ":"
                val body = if (text.isNotEmpty()) text[0].lowercaseChar() + text.substring(1) else text
                text = (capitalize(prefix) + " " + body).trim()
            }
        }
        REQUEST_VERB.find(said)?.let { request ->
            val verb = request.groupValues[1].lowercase()
            if (!text.lowercase().contains(verb)) text = "Please $verb $text".trim()
        }
        return text
    }
}
