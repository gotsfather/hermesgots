package dev.hermesgots

import org.junit.Assert.assertEquals
import org.junit.Test

class LocalSttCleanTest {

    @Test
    fun dropsFillersAndRepeatedWords() {
        assertEquals("I think we should go now.", LocalSttClean.clean("Um, I I think we should go go now."))
        assertEquals("The thing is fine.", LocalSttClean.clean("Uh the thing is is fine."))
        assertEquals("This is fine.", LocalSttClean.clean("This is, uh, fine."))
    }

    @Test
    fun leavesCleanTextAlone() {
        val words = "Ask not what your country can do for you."
        assertEquals(words, LocalSttClean.clean(words))
        assertEquals("", LocalSttClean.clean(""))
    }

    @Test
    fun keepsWordsAcrossSentenceEnds() {
        assertEquals("No. No.", LocalSttClean.clean("No. No."))
        assertEquals("No, I had enough.", LocalSttClean.clean("No no, I had had enough."))
    }
}
