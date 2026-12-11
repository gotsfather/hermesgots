package dev.hermesgots

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.UUID

/**
 * Per-widget bindings mirrored out of the WebView's IndexedDB so `CanvasWidgetProvider` and
 * `CanvasWidgetWorker` keep working while Gots is closed (mirrors `BubbleConfig.kt`).
 */
object WidgetConfig {
    private const val FILE = "gots-canvas-widgets"
    private const val PREFIX_WIDGET = "widget:"
    private const val PREFIX_PENDING = "pending:"
    private const val WIDGET_DIR = "widgets"

    /** Fields shared by a bound widget and a pending pin before Android assigns an `appWidgetId`. */
    data class Spec(
        val canvasId: String,
        val botId: String,
        val title: String,
        val botRoot: String,
        val apiKey: String,
        val sizeClass: String,
        val supportedSizes: List<String>,
        val refreshMinutes: Int,
    )

    data class Binding(
        val appWidgetId: Int,
        val canvasId: String,
        val botId: String,
        val title: String,
        val botRoot: String,
        val apiKey: String,
        val sizeClass: String,
        val supportedSizes: List<String> = WidgetRules.ALL_SIZES,
        val refreshMinutes: Int,
        val lastEtag: String? = null,
        val lastMode: String? = null,
        val removed: Boolean = false,
    ) {
        fun withRemoved(nextRemoved: Boolean): Binding =
            if (nextRemoved) copy(removed = true, lastEtag = null, lastMode = null)
            else copy(removed = false)
    }

    data class PendingPin(
        val spec: Spec,
        val previewBase64: String?,
        val previewMode: String?,
        val createdAt: Long,
    )

    private fun parseSpec(json: JSONObject): Spec? {
        val canvasId = json.optString("canvasId").trim()
        val botRoot = json.optString("botRoot").trim().trimEnd('/')
        if (canvasId.isEmpty() || botRoot.isEmpty()) return null
        val sizesJson = json.optJSONArray("supportedSizes")
        val rawSizes = if (sizesJson != null) {
            (0 until sizesJson.length()).mapNotNull { sizesJson.optString(it).takeIf(String::isNotBlank) }
        } else {
            null
        }
        val supported = WidgetRules.normalizeSizes(rawSizes)
        val size = WidgetRules.clampSizeClass(json.optString("sizeClass"), supported)
        return Spec(
            canvasId = canvasId,
            botId = json.optString("botId").trim(),
            title = json.optString("title").trim().ifEmpty { WidgetRules.DEFAULT_TITLE },
            botRoot = botRoot,
            apiKey = json.optString("apiKey"),
            sizeClass = size,
            supportedSizes = supported,
            refreshMinutes = WidgetRules.clampRefreshMinutes(
                json.optInt("refreshMinutes", WidgetRules.DEFAULT_REFRESH_MINUTES),
            ),
        )
    }

    private fun writeSpec(target: JSONObject, spec: Spec): JSONObject = target
        .put("canvasId", spec.canvasId)
        .put("botId", spec.botId)
        .put("title", spec.title)
        .put("botRoot", spec.botRoot.trimEnd('/'))
        .put("apiKey", spec.apiKey)
        .put("sizeClass", WidgetRules.clampSizeClass(spec.sizeClass, spec.supportedSizes))
        .put("supportedSizes", JSONArray(WidgetRules.normalizeSizes(spec.supportedSizes)))
        .put("refreshMinutes", WidgetRules.clampRefreshMinutes(spec.refreshMinutes))

    fun serializeBinding(binding: Binding): String = writeSpec(
        JSONObject(),
        Spec(
            canvasId = binding.canvasId,
            botId = binding.botId,
            title = binding.title,
            botRoot = binding.botRoot,
            apiKey = binding.apiKey,
            sizeClass = binding.sizeClass,
            supportedSizes = binding.supportedSizes,
            refreshMinutes = binding.refreshMinutes,
        ),
    )
        .put("appWidgetId", binding.appWidgetId)
        .put("lastEtag", binding.lastEtag ?: JSONObject.NULL)
        .put("lastMode", binding.lastMode ?: JSONObject.NULL)
        .put("removed", binding.removed)
        .toString()

    fun parseBinding(raw: String?): Binding? {
        if (raw.isNullOrBlank()) return null
        val json = runCatching { JSONObject(raw) }.getOrNull() ?: return null
        val appWidgetId = json.optInt("appWidgetId", -1)
        if (appWidgetId < 0) return null
        val spec = parseSpec(json) ?: return null
        val etag = if (json.isNull("lastEtag")) null else json.optString("lastEtag").takeIf(String::isNotBlank)
        val mode = if (json.isNull("lastMode")) null else json.optString("lastMode").takeIf(String::isNotBlank)
        return Binding(
            appWidgetId = appWidgetId,
            canvasId = spec.canvasId,
            botId = spec.botId,
            title = spec.title,
            botRoot = spec.botRoot,
            apiKey = spec.apiKey,
            sizeClass = spec.sizeClass,
            supportedSizes = spec.supportedSizes,
            refreshMinutes = spec.refreshMinutes,
            lastEtag = etag,
            lastMode = mode,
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

    fun updateBotCredentials(context: Context, botId: String, botRoot: String, apiKey: String): List<Int> {
        val cleanRoot = botRoot.trim().trimEnd('/')
        if (botId.isBlank() || cleanRoot.isEmpty()) return emptyList()
        val matching = all(context).filter { it.botId == botId && !it.removed }
        if (matching.isEmpty()) return emptyList()
        val editor = prefs(context).edit()
        for (binding in matching) {
            val next = binding.copy(botRoot = cleanRoot, apiKey = apiKey)
            editor.putString("$PREFIX_WIDGET${binding.appWidgetId}", serializeBinding(next))
        }
        editor.apply()
        return matching.map { it.appWidgetId }
    }

    fun updateCanvasMeta(
        context: Context,
        canvasId: String,
        title: String?,
        refreshMinutes: Int?,
    ): List<Binding> {
        val matching = forCanvas(context, canvasId)
        if (matching.isEmpty()) return emptyList()
        val editor = prefs(context).edit()
        val updated = matching.map { binding ->
            val next = binding.copy(
                title = title?.trim()?.takeIf { it.isNotEmpty() } ?: binding.title,
                refreshMinutes = refreshMinutes?.let(WidgetRules::clampRefreshMinutes)
                    ?: binding.refreshMinutes,
            )
            editor.putString("$PREFIX_WIDGET${binding.appWidgetId}", serializeBinding(next))
            next
        }
        editor.apply()
        return updated
    }

    private fun prunePending(
        allPrefs: Map<String, *>,
        editor: android.content.SharedPreferences.Editor,
        keepKey: String? = null,
    ) {
        val cutoff = System.currentTimeMillis() - WidgetRules.STALE_PIN_MS
        for ((key, value) in allPrefs) {
            if (!key.startsWith(PREFIX_PENDING) || key == keepKey) continue
            val existing = (value as? String)?.let { runCatching { JSONObject(it) }.getOrNull() }
            if (existing == null || existing.optLong("createdAt", 0L) < cutoff) {
                editor.remove(key)
            }
        }
    }

    fun savePendingPin(context: Context, pin: PendingPin): String {
        val token = UUID.randomUUID().toString()
        val key = "$PREFIX_PENDING$token"
        val json = writeSpec(JSONObject(), pin.spec)
            .put("previewBase64", pin.previewBase64 ?: JSONObject.NULL)
            .put("previewMode", pin.previewMode ?: JSONObject.NULL)
            .put("createdAt", pin.createdAt)
        val store = prefs(context)
        val editor = store.edit().putString(key, json.toString())
        prunePending(store.all, editor, keepKey = key)
        editor.apply()
        return token
    }

    fun consumePendingPin(context: Context, token: String?): PendingPin? {
        if (token.isNullOrBlank()) return null
        val key = "$PREFIX_PENDING$token"
        val store = prefs(context)
        val raw = store.getString(key, null) ?: return null
        val editor = store.edit().remove(key)
        prunePending(store.all, editor)
        editor.apply()
        val json = runCatching { JSONObject(raw) }.getOrNull() ?: return null
        val spec = parseSpec(json) ?: return null
        val preview = if (json.isNull("previewBase64")) null else json.optString("previewBase64").takeIf(String::isNotBlank)
        val mode = if (json.isNull("previewMode")) null else json.optString("previewMode").takeIf(String::isNotBlank)
        return PendingPin(
            spec = spec,
            previewBase64 = preview,
            previewMode = mode,
            createdAt = json.optLong("createdAt", 0L),
        )
    }

    /** Pure path to the cached PNG for [appWidgetId]; writers call [ensureImageDir] first. */
    fun imageFile(context: Context, appWidgetId: Int): File =
        File(File(context.filesDir, WIDGET_DIR), "$appWidgetId.png")

    fun ensureImageDir(context: Context): File =
        File(context.filesDir, WIDGET_DIR).apply { if (!exists()) mkdirs() }

    fun deleteImage(context: Context, appWidgetId: Int) {
        runCatching { imageFile(context, appWidgetId).delete() }
    }
}
