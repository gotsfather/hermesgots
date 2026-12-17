package dev.hermesgots

/**
 * Fluid Speech Pro's clean mode, applied to the text the phone heard: repeated words collapse
 * ("I I think" → "I think") and hesitation fillers drop ("Um, ..." → "..."). The LiteRT files do
 * not carry the publisher's learned clean-mode adapter, so the same edits are made here, on the
 * phone, with no other model involved.
 */
object LocalSttClean {
    private val FILLERS = setOf(
        "um", "umm", "ummm", "uh", "uhh", "uhhh", "ah", "ahh", "hmm", "hmmm",
        "mm", "mmm", "mhm", "uhm", "erm", "euh", "ähm", "äh", "öhm", "öh",
    )
    private val WORD = Regex("""^([^\p{L}\p{N}]*)([\p{L}\p{N}][\p{L}\p{N}\p{M}'’]*)([^\p{L}\p{N}]*)$""")

    private data class Piece(val core: String, val lower: String, val prefix: String, var suffix: String)

    fun clean(text: String): String {
        if (text.isBlank()) return text
        val kept = ArrayList<Piece>()
        var capitalizeNext = false
        for (raw in text.trim().split(Regex("\\s+"))) {
            if (raw.isEmpty()) continue
            val match = WORD.matchEntire(raw)
            if (match == null) {
                kept.add(Piece(raw, raw.lowercase(), "", ""))
                continue
            }
            val (prefix, core, suffix) = match.destructured
            val lower = core.lowercase()
            if (lower in FILLERS) {
                val atStart = kept.isEmpty() || endsSentence(kept.last().suffix)
                if (suffix.any { it in SENTENCE_END }) {
                    if (kept.isNotEmpty()) kept.last().suffix += suffix
                    capitalizeNext = true
                } else if (atStart) {
                    capitalizeNext = true
                } else if (kept.isNotEmpty() && kept.last().suffix.endsWith(",")) {
                    kept.last().suffix = kept.last().suffix.dropLast(1)
                }
                continue
            }
            if (kept.isNotEmpty() && !endsSentence(kept.last().suffix) && lower == kept.last().lower) {
                if (suffix.isNotEmpty()) kept.last().suffix += suffix
                capitalizeNext = endsSentence(kept.last().suffix)
                continue
            }
            var out = core
            if (capitalizeNext && out.isNotEmpty() && out[0].isLowerCase()) {
                out = out.replaceFirstChar { it.uppercase() }
            }
            kept.add(Piece(out, lower, prefix, suffix))
            capitalizeNext = endsSentence(suffix)
        }
        return kept.joinToString(" ") { it.prefix + it.core + it.suffix }
    }

    private val SENTENCE_END = setOf('.', '!', '?', '…')

    private fun endsSentence(suffix: String) = suffix.any { it in SENTENCE_END }
}
