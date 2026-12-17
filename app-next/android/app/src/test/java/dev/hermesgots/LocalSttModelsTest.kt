package dev.hermesgots

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class LocalSttModelsTest {

    @Test
    fun olderPhonesRecommendLiteAndNewerPhonesRecommendFull() {
        assertEquals("lite", LocalSttModels.recommendedId(4L * 1024 * 1024 * 1024))
        assertEquals("lite", LocalSttModels.recommendedId(LocalSttModels.LITE_UNDER_BYTES - 1))
        assertEquals("full", LocalSttModels.recommendedId(LocalSttModels.LITE_UNDER_BYTES))
        assertEquals("full", LocalSttModels.recommendedId(12L * 1024 * 1024 * 1024))
        assertEquals("full", LocalSttModels.recommendedId(0))
    }

    @Test
    fun theCatalogueHoldsTheLiteAndFullSetsWithEveryFile() {
        assertEquals(listOf("full", "lite"), LocalSttModels.MODELS.map { it.id })
        val lite = LocalSttModels.model("lite")
        val full = LocalSttModels.model("full")
        assertNotNull(lite)
        assertNotNull(full)
        assertNull(LocalSttModels.model("nope"))
        assertTrue(lite!!.files.any { it.name.endsWith("_20s_i8.tflite") })
        assertFalse(lite.files.any { it.name.contains("_f16") })
        assertTrue(full!!.files.any { it.name.endsWith("_20s_f16.tflite") })
        assertFalse(full.files.any { it.name.contains("_i8.tflite") && it.name.contains("encoder") })
        for (model in LocalSttModels.MODELS) {
            assertEquals(4, model.files.size)
            assertEquals(4, model.files.map { it.name }.toSet().size)
            assertTrue(model.files.any { it.name.contains("_20s_") })
            assertFalse(model.files.any { it.name.contains("_10s_") || it.name.contains("_30s_") })
            assertTrue(model.files.all { it.bytes > 0 })
            assertTrue(model.files.all { it.sha256.matches(Regex("[0-9a-f]{64}")) })
            assertEquals(model.files.sumOf { it.bytes }, LocalSttModels.totalBytes(model))
        }
        assertTrue(LocalSttModels.totalBytes(lite) < LocalSttModels.totalBytes(full))
    }

    @Test
    fun theDownloadUrlPointsAtTheModelRepository() {
        val encoder = LocalSttModels.model("lite")!!.files.first { it.name.endsWith("20s_i8.tflite") }
        assertEquals(
            "https://huggingface.co/litert-community/fluid-speech-pro/resolve/main/fluid_speech_pro_encoder_20s_i8.tflite",
            LocalSttModels.url(encoder),
        )
    }
}
