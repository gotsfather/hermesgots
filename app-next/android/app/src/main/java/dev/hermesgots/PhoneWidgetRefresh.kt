package dev.hermesgots

import android.content.Context
import android.graphics.Bitmap
import androidx.work.ListenableWorker.Result
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL

/**
 * One refresh of a pinned widget with Developer › Draw on this device on (ADR 0315): its source is
 * read from the host, or from the copy kept here while the host is away, and drawn by the phone for
 * each of the launcher's cells. The host is never asked for a picture; a refresh that can't be drawn
 * keeps the last one that was.
 */
class PhoneWidgetRefresh(
    private val context: Context,
    private val binding: WidgetConfig.Binding,
    encodedId: String,
    private val size: String,
    private val mode: String,
    private val offline: Boolean,
) {
    /** What to log, and what WorkManager is told. */
    class Outcome(val said: String, val result: Result)

    private val root = "${binding.botRoot}/canvases/$encodedId"

    fun run(): Outcome {
        val cells = WidgetFit.cells(context, binding.appWidgetId)
            .ifEmpty { listOf(WidgetFit.ofSizeClass(size, context.resources.displayMetrics.density)) }
        val kept = if (binding.removed) null else LocalWidgetCache.page(context, binding)
        if (offline) return if (kept == null) saved(cells) else draw(kept, cells, fresh = false)

        val connection = try {
            open("$root/widget/source?data=whole", "GET")
        } catch (_: Exception) {
            return Outcome("kept: the host's address can't be read", Result.failure())
        }
        try {
            val code = connection.responseCode
            if (code == HttpURLConnection.HTTP_OK) {
                val body = runCatching { JSONObject(read(connection.inputStream)).optJSONObject("widget") }.getOrNull()
                    ?: return Outcome("kept: the source couldn't be read", Result.retry())
                val layout = body.optJSONObject("widget")?.optJSONObject("layout")
                // An older plugin cuts a layout widget's documents to what its layout names, which its
                // HTML can't be drawn from: the layout still can, on the phone all the same.
                if (layout != null && !body.optBoolean("whole")) {
                    val drawn = LocalWidgetCache.render(context, binding, body, null, size, mode, cells.first(), cells.drop(1))
                    return if (drawn) Outcome("drawn from its layout", Result.success())
                    else Outcome("kept: its layout couldn't be drawn", Result.failure())
                }
                return draw(body, cells, fresh = true)
            }
            val ours = runCatching { JSONObject(read(connection.errorStream)).has("error") }.getOrDefault(false)
            return when {
                code == 401 || code == 403 -> {
                    LocalWidgetCache.clear(context, binding)
                    Outcome("removed: the host refused the key", Result.failure())
                }
                code == 404 && ours -> {
                    // Success keeps the clock running, so a widget made again comes back.
                    LocalWidgetCache.clear(context, binding)
                    Outcome("removed: no such widget on the host", Result.success())
                }
                code == 404 -> Outcome("kept: the Gots plugin on the host is too old", Result.failure())
                code >= 500 || code == 429 -> Outcome("kept: the host answered $code", Result.retry())
                else -> Outcome("kept: the host answered $code", Result.failure())
            }
        } catch (_: IOException) {
            // Without its host a widget that has a picture keeps it; one that has none tries its copy.
            if (kept != null && !WidgetConfig.imageFile(context, binding.appWidgetId).isFile) draw(kept, cells, fresh = false)
            return Outcome("kept: the host can't be reached", Result.retry())
        } finally {
            connection.disconnect()
        }
    }

    private fun saved(cells: List<WidgetFit.Cell>): Outcome {
        val layout = LocalWidgetCache.get(context, binding)
        val drawn = layout != null && runCatching {
            LocalWidgetCache.render(context, binding, null, layout, size, mode, cells.first(), cells.drop(1))
        }.getOrDefault(false)
        return Outcome(if (drawn) "drawn offline from its layout" else "kept: offline", Result.success())
    }

    private fun draw(source: JSONObject, cells: List<WidgetFit.Cell>, fresh: Boolean): Outcome {
        val tokens = WidgetConfig.theme(context, mode)
        for ((index, cell) in cells.withIndex()) {
            val drawing = LocalWidgetWeb.draw(context, binding.canvasId, source, size, mode, tokens, cell) { shape, args ->
                if (fresh) call(shape, args) else throw IOException("offline")
            }
            val bitmap = drawing.bitmap
            try {
                val hasPicture = WidgetConfig.imageFile(context, binding.appWidgetId).isFile
                if (bitmap == null) return Outcome("kept: ${drawing.error}", Result.retry())
                if (drawing.missed && hasPicture)
                    return Outcome("kept: a read never reached the host", if (fresh) Result.retry() else Result.success())
                if (!keep(bitmap, source.takeIf { fresh && index == 0 }, cell, cells, first = index == 0))
                    return Outcome("dropped: the widget changed meanwhile", Result.success())
            } finally {
                bitmap?.recycle()
            }
        }
        return Outcome(if (fresh) "drawn" else "drawn offline", Result.success())
    }

    /** Files one cell's picture and shows it, only while the widget is still the one it was drawn for. */
    private fun keep(bitmap: Bitmap, source: JSONObject?, cell: WidgetFit.Cell, cells: List<WidgetFit.Cell>, first: Boolean): Boolean {
        val folder = WidgetConfig.ensureImageDir(context)
        val part = File.createTempFile("widget-${binding.appWidgetId}-", ".png", folder)
        try {
            FileOutputStream(part).use { if (!bitmap.compress(Bitmap.CompressFormat.PNG, 100, it)) throw IllegalStateException("no space") }
            return synchronized(LocalWidgetCache) {
                // The switch may have gone off while this drew: its picture is the host's again.
                if (!WidgetConfig.drawsHere(context)) return@synchronized false
                val now = LocalWidgetCache.current(context, binding) ?: return@synchronized false
                val main = WidgetConfig.imageFile(context, binding.appWidgetId)
                val own = WidgetConfig.cellImageFile(context, binding.appWidgetId, cell)
                if (first) {
                    WidgetConfig.pruneCellImages(context, binding.appWidgetId, cells)
                    part.copyTo(main, overwrite = true)
                    if (source != null) LocalWidgetCache.keepPage(context, binding, source)
                }
                if (!part.renameTo(own)) return@synchronized false
                val updated = now.withRemoved(false).copy(lastMode = mode, lastEtag = null, sizeClass = size)
                WidgetConfig.put(context, updated)
                CanvasWidgetProvider.renderWidget(context, binding.appWidgetId, binding = updated)
                true
            }
        } finally {
            part.delete()
        }
    }

    /** A read the widget's page made. The host's own rules answer it: a tool only where the reader allowed it. */
    private fun call(shape: String, args: JSONObject): JSONObject {
        val connection = open("$root/call", "POST")
        try {
            connection.doOutput = true
            connection.setRequestProperty("Content-Type", "application/json")
            connection.outputStream.use {
                it.write(JSONObject().put("shape", shape).put("args", args).toString().toByteArray(Charsets.UTF_8))
            }
            val ok = connection.responseCode == HttpURLConnection.HTTP_OK
            val body = runCatching { JSONObject(read(if (ok) connection.inputStream else connection.errorStream)) }
                .getOrElse { if (it is IOException) throw it else JSONObject() }
            if (ok) return JSONObject().put("ok", true).put("value", body.opt("result") ?: JSONObject.NULL)
            val error = body.optJSONObject("error")
            return JSONObject().put("ok", false)
                .put("error", error?.optString("message").orEmpty().ifEmpty { "The host refused." })
                .apply { error?.optString("code")?.takeIf { it.isNotEmpty() }?.let { put("code", it) } }
        } finally {
            connection.disconnect()
        }
    }

    private fun open(url: String, method: String) = (URL(url).openConnection() as HttpURLConnection).apply {
        instanceFollowRedirects = false
        requestMethod = method
        connectTimeout = 10_000
        readTimeout = 15_000
        useCaches = false
        setRequestProperty("Accept", "application/json")
        if (binding.apiKey.isNotBlank()) setRequestProperty("Authorization", "Bearer ${binding.apiKey}")
    }

    private fun read(input: InputStream?): String {
        val bytes = ByteArrayOutputStream()
        input?.use {
            val buffer = ByteArray(8192)
            while (true) {
                val n = it.read(buffer)
                if (n < 0) break
                if (bytes.size() + n > MAX_BYTES) throw IllegalStateException("too large")
                bytes.write(buffer, 0, n)
            }
        }
        return bytes.toString("UTF-8")
    }

    private companion object {
        const val MAX_BYTES = 8 * 1024 * 1024
    }
}
