package dev.hermesgots

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class SmartTextTest {

    @Test
    fun tidiesSpacingQuotesAndThinkingBlocks() {
        assertEquals(
            "Remind me to call the dentist.",
            SmartText.tidy("um remind me to call the dentist", "  Remind me to call the dentist.  "),
        )
        assertEquals(
            "Send Maya the invoice.",
            SmartText.tidy("send maya the invoice", "<think>plan</think> \"Send Maya the invoice.\""),
        )
        assertEquals(
            "Add milk, eggs and bread.",
            SmartText.tidy("add milk eggs and bread", "```Add milk, eggs and bread.```"),
        )
    }

    @Test
    fun refusesEmptyRunsAndSummaries() {
        assertNull(SmartText.tidy("send maya the invoice", ""))
        assertNull(SmartText.tidy("send maya the invoice", "Done."))
        assertNull(
            SmartText.tidy(
                "send maya the invoice for november",
                "I have sent Maya the invoice for November and noted it for the accountant.",
            ),
        )
    }

    @Test
    fun keepsAReasonableCleanupAndDropsFillers() {
        val said = "um so I I think we should call the dentist tomorrow and reschedule the cleaning for next week"
        val cleaned = "So I think we should call the dentist tomorrow and reschedule the cleaning for next week."
        assertEquals(cleaned, SmartText.tidy(said, cleaned))
    }

    @Test
    fun keepsABulletListOnSeparateLines() {
        val said = "milk eggs bread"
        val reply = "- milk\n- eggs\n- bread"
        assertEquals(reply, SmartText.tidy(said, reply))
    }

    @Test
    fun acceptsALongListOfShortItems() {
        val said = "milk eggs bread butter cheese apples bananas oranges"
        val reply = "- milk\n- eggs\n- bread\n- butter\n- cheese\n- apples\n- bananas\n- oranges"
        assertEquals(reply, SmartText.tidy(said, reply))
    }

    @Test
    fun preparesSpokenDirectivesAndCorrections() {
        assertEquals(
            "- milk\n- eggs\n- bread",
            SmartText.prepare("make a list bullet point milk bullet point eggs bullet point bread").text,
        )
        assertEquals("hello, world.", SmartText.prepare("hello comma world period").text)
        assertEquals("call mom\nbook the flight", SmartText.prepare("call mom new line book the flight").text)
        assertEquals("add 25 dollars to the budget", SmartText.prepare("add twenty five dollars to the budget").text)
        assertEquals("send it to Tom", SmartText.prepare("send it to Maya no wait send it to Tom").text)
    }

    @Test
    fun preparesPunctuatedCorrectionsAndLists() {
        assertEquals(
            "send it to Tom",
            SmartText.prepare("Send it to Maya. No, wait, send it to Tom.").text,
        )
        assertEquals(
            "Send it to Tom.",
            SmartText.settle(
                "Send it to Maya. No, wait, send it to Tom.",
                SmartText.prepare("Send it to Maya. No, wait, send it to Tom."),
                "Send it to Maya. No, wait, send it to Tom.",
            ),
        )
        assertEquals("- milk\n- eggs\n- bread", SmartText.prepare("Milk, eggs, bread.").text)
        assertEquals("- milk\n- eggs\n- bread", SmartText.prepare("milk, eggs, and bread").text)
    }

    @Test
    fun settlesGuardsAndFallsBackToPreparedText() {
        val punctuation = SmartText.prepare("hello comma world period")
        assertEquals("Hello, world.", SmartText.settle("hello comma world period", punctuation, "hello, world."))
        val correction = SmartText.prepare("send it to Maya no wait send it to Tom")
        assertEquals("Send it to Tom.", SmartText.settle("send it to Maya no wait send it to Tom", correction, "nonsense"))
        val summarize = SmartText.prepare("summarize this: the meeting moved to Friday")
        assertEquals(
            "Summarize this: the meeting moved to Friday.",
            SmartText.settle("summarize this: the meeting moved to Friday", summarize, "The meeting moved to Friday."),
        )
        val tell = SmartText.prepare("please tell Haseeb the invoice is ready")
        assertEquals(
            "Please tell Haseeb, the invoice is ready.",
            SmartText.settle("please tell Haseeb the invoice is ready", tell, "Haseeb, the invoice is ready."),
        )
    }
}
