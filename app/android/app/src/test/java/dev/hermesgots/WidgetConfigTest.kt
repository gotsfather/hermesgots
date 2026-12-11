package dev.hermesgots

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class WidgetConfigTest {

    @Test
    fun sizeClassForDpMapsSmallWideAndLargeDimensions() {
        assertEquals(WidgetConfig.SIZE_2X2, WidgetConfig.sizeClassForDp(110, 110))
        assertEquals(WidgetConfig.SIZE_2X2, WidgetConfig.sizeClassForDp(180, 170))
        assertEquals(WidgetConfig.SIZE_4X2, WidgetConfig.sizeClassForDp(250, 110))
        assertEquals(WidgetConfig.SIZE_4X2, WidgetConfig.sizeClassForDp(320, 180))
        assertEquals(WidgetConfig.SIZE_4X4, WidgetConfig.sizeClassForDp(250, 240))
        assertEquals(WidgetConfig.SIZE_4X4, WidgetConfig.sizeClassForDp(360, 360))
        assertEquals(WidgetConfig.DEFAULT_SIZE, WidgetConfig.sizeClassForDp(0, 0))
    }

    @Test
    fun clampRefreshMinutesAllowsManualZeroAndClampsPositiveRange() {
        assertEquals(0, WidgetConfig.clampRefreshMinutes(0))
        assertEquals(0, WidgetConfig.clampRefreshMinutes(-10))
        assertEquals(15, WidgetConfig.clampRefreshMinutes(5))
        assertEquals(15, WidgetConfig.clampRefreshMinutes(15))
        assertEquals(60, WidgetConfig.clampRefreshMinutes(60))
        assertEquals(1440, WidgetConfig.clampRefreshMinutes(1440))
        assertEquals(1440, WidgetConfig.clampRefreshMinutes(9999))
    }

    @Test
    fun normalizeSizeClassFallsBackToDefault() {
        assertEquals("2x2", WidgetConfig.normalizeSizeClass("2x2"))
        assertEquals("4x2", WidgetConfig.normalizeSizeClass(" 4X2 "))
        assertEquals("4x4", WidgetConfig.normalizeSizeClass("4x4"))
        assertEquals("4x2", WidgetConfig.normalizeSizeClass("3x3"))
        assertEquals("4x2", WidgetConfig.normalizeSizeClass(null))
    }

    @Test
    fun bindingSerializationRoundTripsAllFields() {
        val original = WidgetConfig.Binding(
            appWidgetId = 42,
            canvasId = "cv-habits",
            botId = "bot-1",
            title = "Daily Habits",
            botRoot = "https://hermes.example/api/plugins/gots",
            apiKey = "secret-token",
            sizeClass = "4x2",
            refreshMinutes = 30,
            lastEtag = "\"abc123\"",
            lastRenderKey = "4x2:dark",
            lastRenderedAt = 1_700_000_000_000L,
            removed = false,
        )
        val encoded = WidgetConfig.serializeBinding(original)
        val decoded = WidgetConfig.parseBinding(encoded)
        assertEquals(original, decoded)
    }

    @Test
    fun parseBindingRejectsMalformedOrIncompleteJson() {
        assertNull(WidgetConfig.parseBinding(null))
        assertNull(WidgetConfig.parseBinding(""))
        assertNull(WidgetConfig.parseBinding("{not json"))
        assertNull(WidgetConfig.parseBinding("""{"appWidgetId": 1, "canvasId": ""}"""))
        assertNull(WidgetConfig.parseBinding("""{"appWidgetId": -1, "canvasId": "c1", "botRoot": "https://x"}"""))
    }
}
