package dev.hermesgots

import android.content.Context
import org.json.JSONObject
import java.io.File
import java.util.UUID

/**
 * Per-widget bindings and cached PNG paths for Canvas home-screen widgets, mirrored out of the
 * WebView's IndexedDB so `CanvasWidgetProvider` and `CanvasWidgetWorker` keep working while Gots
 * is closed (mirrors `BubbleConfig.kt`).
 *
 * Pure helpers ([sizeClassForDp], [clampRefreshMinutes], [normalizeSizeClass], [serializeBinding],
 * [parseBinding]) stay free of Android framework types so they run directly in JVM unit tests.
 */
object WidgetConfig {
    private const val FILE = "gots-canvas-widgets"
    private const val PREFIX_WIDGET = "widget:"
    private const val PREFIX_PENDING = "pending:"
    private const val WIDGET_DIR = "widgets"

    const val SIZE_2X2 = "2x2"
    const val SIZE_4X2 = "4x2"
    const val SIZE_4X4 = "4x4"
    const val DEFAULT_SIZE = SIZE_4X2
    const val MIN_REFRESH_MINUTES = 15
    const val MAX_REFRESH_MINUTES = 1440
    const val DEFAULT_REFRESH_MINUTES = 30

    /** One pinned home-screen widget bound to a Canvas on a bot host. */
    data class Binding(
        val appWidgetId: Int,
        val canvasId: String,
        val botId: String,
        val title: String,
        val botRoot: String,
        val apiKey: String,
        val sizeClass: String,
        val refreshMinutes: Int,
        val lastEtag: String? = null,
        val lastRenderKey: String? = null,
        val lastRenderedAt: Long = 0L,
        val removed: Boolean = false,
    )

    /** A pin request waiting for Android's `requestPinAppWidget` callback to assign an `appWidgetId`. */
    data class PendingPin(
        val canvasId: String,
        val botId: String,
        val title: String,
        val botRoot: String,
        val apiKey: String,
        val sizeClass: String,
        val refreshMinutes: Int,
        val previewBase64: String?,
        val previewMode: String?,
        val createdAt: Long,
    )

    /**
     * Maps Android launcher widget dimensions in dp (`OPTION_APPWIDGET_MIN_WIDTH` /
     * `OPTION_APPWIDGET_MIN_HEIGHT`) to the closest host-rendered widget size class.
     */
    fun sizeClassForDp(minWidthDp: Int, minHeightDp: Int): String {
        if (minWidthDp <= 0 || minHeightDp <= 0) return DEFAULT_SIZE
        return when {
            minWidthDp < 220 -> SIZE_2X2
            minHeightDp < 220 -> SIZE_4X2
            else -> SIZE_4X4
        }
    }

    /** Normalizes a widget size string to one of `2x2`, `4x2`, `4x4`. */
    fun normalizeSizeClass(size: String?): String = when (size?.trim()?.lowercase()) {
        SIZE_2X2 -> SIZE_2X2
        SIZE_4X2 -> SIZE_4X2
        SIZE_4X4 -> SIZE_4X4
        else -> DEFAULT_SIZE
    }

    /**
     * Clamps a refresh interval in minutes: `0` means manual-only (no periodic WorkManager job);
     * positive values are clamped to `[15, 1440]` to match Android's WorkManager floor and the
     * plugin's validation rules.
     */
    fun clampRefreshMinutes(minutes: Int): Int {
        if (minutes <= 0) return 0
        return minutes.coerceIn(MIN_REFRESH_MINUTES, MAX_REFRESH_MINUTES)
    }

    fun serializeBinding(binding: Binding): String = JSONObject()
        .put("appWidgetId", binding.appWidgetId)
        .put("canvasId", binding.canvasId)
        .put("botId", binding.botId)
        .put("title", binding.title)
        .put("botRoot", binding.botRoot)
        .put("apiKey", binding.apiKey)
        .put("sizeClass", normalizeSizeClass(binding.sizeClass))
        .put("refreshMinutes", clampRefreshMinutes(binding.refreshMinutes))
        .put("lastEtag", binding.lastEtag ?: JSONObject.NULL)
        .put("lastRenderKey", binding.lastRenderKey ?: JSONObject.NULL)
        .put("lastRenderedAt", binding.lastRenderedAt)
        .put("removed", binding.removed)
        .toString()

    fun parseBinding(raw: String?): Binding? {
        if (raw.isNullOrBlank()) return null
        val json = runCatching { JSONObject(raw) }.getOrNull() ?: return null
        val appWidgetId = json.optInt("appWidgetId", -1)
        val canvasId = json.optString("canvasId").trim()
        val botRoot = json.optString("botRoot").trim()
        if (appWidgetId < 0 || canvasId.isEmpty() || botRoot.isEmpty()) return null
        return Binding(
            appWidgetId = appWidgetId,
            canvasId = canvasId,
            botId = json.optString("botId").trim(),
            title = json.optString("title").trim().ifEmpty { "Canvas" },
            botRoot = botRoot.trimEnd('/'),
            apiKey = json.optString("apiKey"),
            sizeClass = normalizeSizeClass(json.optString("sizeClass")),
            refreshMinutes = clampRefreshMinutes(json.optInt("refreshMinutes", DEFAULT_REFRESH_MINUTES)),
            lastEtag = if (json.isNull("lastEtag")) null else json.optString("lastEtag").takeIf { it.isNotBlank() },
            lastRenderKey = if (json.isNull("lastRenderKey")) null else json.optString("lastRenderKey").takeIf { it.isNotBlank() },
            lastRenderedAt = json.optLong("lastRenderedAt", 0L),
            removed = json.optBoolean("removed", false),
        )
    }

    private fun prefs(context: Context) = context.getSharedPreferences(FILE, Context.MODE_PRIVATE)

    fun get(context: Context, appWidgetId: Int): Binding? =
        parseBinding(prefs(context).getString("$PREFIX_WIDGET$appWidgetId", null))

    fun put(context: Context, binding: Binding) {
        prefs(context).edit()
            .putString("$PREFIX_WIDGET${binding.appWidgetId}", serializeBinding(binding))
            .apply()
    }

    fun remove(context: Context, appWidgetId: Int) {
        prefs(context).edit().remove("$PREFIX_WIDGET$appWidgetId").apply()
    }

    fun all(context: Context): List<Binding> =
        prefs(context).all.entries
            .filter { (key, _) -> key.startsWith(PREFIX_WIDGET) }
            .mapNotNull { (_, value) -> parseBinding(value as? String) }

    fun forCanvas(context: Context, canvasId: String): List<Binding> =
        all(context).filter { it.canvasId == canvasId }

    /** Updates host URL and API key on every pinned widget belonging to [botId]. */
    fun updateBotCredentials(context: Context, botId: String, botRoot: String, apiKey: String): List<Int> {
        val cleanRoot = botRoot.trim().trimEnd('/')
        if (botId.isBlank() || cleanRoot.isEmpty()) return emptyList()
        val updated = mutableListOf<Int>()
        for (binding in all(context)) {
            if (binding.botId != botId) continue
            put(
                context,
                binding.copy(
                    botRoot = cleanRoot,
                    apiKey = apiKey,
                    removed = false,
                ),
            )
            updated.add(binding.appWidgetId)
        }
        return updated
    }

    /** Updates title and/or refresh interval on every pinned widget for [canvasId]. */
    fun updateCanvasMeta(
        context: Context,
        canvasId: String,
        title: String?,
        refreshMinutes: Int?,
    ): List<Binding> {
        val updated = mutableListOf<Binding>()
        for (binding in forCanvas(context, canvasId)) {
            val next = binding.copy(
                title = title?.trim()?.takeIf { it.isNotEmpty() } ?: binding.title,
                refreshMinutes = refreshMinutes?.let(::clampRefreshMinutes) ?: binding.refreshMinutes,
            )
            put(context, next)
            updated.add(next)
        }
        return updated
    }

    /** Stores a pending pin payload until Android's pin callback delivers the new `appWidgetId`. */
    fun savePendingPin(context: Context, pin: PendingPin): String {
        val token = UUID.randomUUID().toString()
        val json = JSONObject()
            .put("canvasId", pin.canvasId)
            .put("botId", pin.botId)
            .put("title", pin.title)
            .put("botRoot", pin.botRoot.trimEnd('/'))
            .put("apiKey", pin.apiKey)
            .put("sizeClass", normalizeSizeClass(pin.sizeClass))
            .put("refreshMinutes", clampRefreshMinutes(pin.refreshMinutes))
            .put("previewBase64", pin.previewBase64 ?: JSONObject.NULL)
            .put("previewMode", pin.previewMode ?: JSONObject.NULL)
            .put("createdAt", pin.createdAt)
        val editor = prefs(context).edit().putString("$PREFIX_PENDING$token", json.toString())
        // Prune stale pending pins older than 10 minutes so abandoned launcher prompts don't pile up.
        val cutoff = System.currentTimeMillis() - 10 * 60 * 1000L
        for ((key, value) in prefs(context).all) {
            if (!key.startsWith(PREFIX_PENDING) || key == "$PREFIX_PENDING$token") continue
            val existing = (value as? String)?.let { runCatching { JSONObject(it) }.getOrNull() }
            if (existing == null || existing.optLong("createdAt", 0L) < cutoff) {
                editor.remove(key)
            }
        }
        editor.apply()
        return token
    }

    /** Reads and removes a pending pin by [token]. */
    fun consumePendingPin(context: Context, token: String?): PendingPin? {
        if (token.isNullOrBlank()) return null
        val key = "$PREFIX_PENDING$token"
        val raw = prefs(context).getString(key, null) ?: return null
        prefs(context).edit().remove(key).apply()
        val json = runCatching { JSONObject(raw) }.getOrNull() ?: return null
        val canvasId = json.optString("canvasId").trim()
        val botRoot = json.optString("botRoot").trim()
        if (canvasId.isEmpty() || botRoot.isEmpty()) return null
        return PendingPin(
            canvasId = canvasId,
            botId = json.optString("botId").trim(),
            title = json.optString("title").trim().ifEmpty { "Canvas" },
            botRoot = botRoot.trimEnd('/'),
            apiKey = json.optString("apiKey"),
            sizeClass = normalizeSizeClass(json.optString("sizeClass")),
            refreshMinutes = clampRefreshMinutes(json.optInt("refreshMinutes", DEFAULT_REFRESH_MINUTES)),
            previewBase64 = if (json.isNull("previewBase64")) null else json.optString("previewBase64").takeIf { it.isNotBlank() },
            previewMode = if (json.isNull("previewMode")) null else json.optString("previewMode").takeIf { it.isNotBlank() },
            createdAt = json.optLong("createdAt", 0L),
        )
    }

    /** App-private PNG file cached for [appWidgetId]. */
    fun imageFile(context: Context, appWidgetId: Int): File {
        val dir = File(context.filesDir, WIDGET_DIR)
        if (!dir.exists()) dir.mkdirs()
        return File(dir, "$appWidgetId.png")
    }

    fun deleteImage(context: Context, appWidgetId: Int) {
        runCatching { imageFile(context, appWidgetId).delete() }
    }
}
