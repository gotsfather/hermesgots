package dev.hermesgots

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * The shapes the pass writes, carried as the same cases `bench/smart_cleanup/fixtures.json` holds.
 * The reply is the prepared words, which is a model that changed nothing, so each case is the pass's
 * own rule and no model's choice.
 */
class SmartPassTest {

    private fun tidied(said: String): String {
        val prepared = SmartPass.prepare(said)
        return SmartPass.settle(said, prepared, prepared.text)
    }

    @Test
    fun countedNumbersReadAsDigits() {
        assertEquals(
            "Alright, so the question is, does this work? Testing 1, 2, 3.",
            tidied("Alright, so the question is, does this work? Testing one, two, three."),
        )
    }

    @Test
    fun aNamedListIsOneItemALine() {
        assertEquals(
            "Grocery list:\n- Apples\n- Mangoes\n- Bananas\n- Greens",
            tidied("Grocery list. Apples, mangoes, bananas. Milk. Oh no. Uh Greens."),
        )
    }

    @Test
    fun aNumberedListCountsItsItems() {
        assertEquals(
            "1. Do this\n2. Do that.",
            tidied("Number one. Do this. Number Two. Do that."),
        )
    }

    @Test
    fun aBareCommaListStaysProse() {
        val said = "Milk, eggs, bread."
        assertFalse(SmartPass.prepare(said).changed)
        assertEquals(said, tidied(said))
    }

    @Test
    fun aListWithoutTwoItemsStaysProse() {
        val said = "Grocery list. Milk."
        assertFalse(SmartPass.prepare(said).changed)
    }

    @Test
    fun aCorrectionReplacesTheItemBeforeIt() {
        assertEquals(
            "Shopping list:\n- Apples\n- Plums",
            SmartPass.prepare("Shopping list. Apples. Pears. No wait. Plums.").text,
        )
    }

    @Test
    fun aRequestKeepsItsVerb() {
        assertTrue(tidied("summarize this: the meeting moved to Friday").startsWith("Summarize this:"))
    }

    @Test
    fun anOrdinarySentenceKeepsItsOwnNumberWord() {
        assertEquals("The meeting is at three o'clock.", tidied("the meeting is at three o'clock"))
    }
}
