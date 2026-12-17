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
}
