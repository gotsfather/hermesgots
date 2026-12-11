package dev.hermesgots

import android.content.Context
import android.content.res.Configuration
import androidx.work.Constraints
import androidx.work.Data
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.util.concurrent.TimeUnit

/**
 * Fetches a host-rendered PNG (`GET canvases/{id}/widget/render?size=...&mode=...`) for one pinned
 * Canvas home-screen widget, caches it in app-private storage, and pushes updated `RemoteViews` to
 * `AppWidgetManager`.
 *
 * Uses `If-None-Match` so unchanged renders return `304 Not Modified`, keeps the last good PNG
 * visible when the host is unreachable, and switches to a "Widget removed" placeholder if the host
 * returns `404`.
 */
class CanvasWidgetWorker(
    context: Context,
    params: WorkerParameters,
) : Worker(context, params) {

    override fun doWork(): Result {
        val appWidgetId = inputData.getInt(KEY_WIDGET_ID, -1)
        if (appWidgetId < 0) return Result.success()

        val binding = WidgetConfig.get(applicationContext, appWidgetId) ?: return Result.success()
        if (binding.removed) return Result.success()

        val mode = currentMode(applicationContext)
        val size = WidgetConfig.normalizeSizeClass(binding.sizeClass)
        val renderKey = "$size:$mode"
        val targetFile = WidgetConfig.imageFile(applicationContext, appWidgetId)

        val encodedId = URLEncoder.encode(binding.canvasId, "UTF-8").replace("+", "%20")
        val endpoint = "${binding.botRoot}/canvases/$encodedId/widget/render?size=$size&mode=$mode"

        val connection = try {
            (URL(endpoint).openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = CONNECT_MS
                readTimeout = READ_MS
                useCaches = false
                setRequestProperty("Accept", "image/png")
                if (binding.apiKey.isNotBlank()) {
                    setRequestProperty("Authorization", "Bearer ${binding.apiKey}")
                }
                if (!binding.lastEtag.isNullOrBlank() &&
                    binding.lastRenderKey == renderKey &&
                    targetFile.exists()
                ) {
                    setRequestProperty("If-None-Match", binding.lastEtag)
                }
            }
        } catch (_: Exception) {
            return Result.retry()
        }

        return try {
            when (val code = connection.responseCode) {
                HttpURLConnection.HTTP_OK -> {
                    val bytes = connection.inputStream.use { it.readBytes() }
                    if (bytes.isEmpty()) return Result.retry()
                    writeAtomically(targetFile, bytes)
                    val etag = connection.getHeaderField("ETag")?.trim()?.takeIf { it.isNotEmpty() }
                    val renderedAt = connection.getHeaderField("X-Widget-Rendered-At")
                        ?.toLongOrNull()
                        ?: System.currentTimeMillis()
                    WidgetConfig.put(
                        applicationContext,
                        binding.copy(
                            sizeClass = size,
                            lastEtag = etag,
                            lastRenderKey = renderKey,
                            lastRenderedAt = renderedAt,
                            removed = false,
                        ),
                    )
                    CanvasWidgetProvider.renderWidget(applicationContext, appWidgetId)
                    Result.success()
                }
                HttpURLConnection.HTTP_NOT_MODIFIED -> {
                    CanvasWidgetProvider.renderWidget(applicationContext, appWidgetId)
                    Result.success()
                }
                HttpURLConnection.HTTP_NOT_FOUND -> {
                    WidgetConfig.put(applicationContext, binding.copy(removed = true))
                    WidgetConfig.deleteImage(applicationContext, appWidgetId)
                    cancel(applicationContext, appWidgetId)
                    CanvasWidgetProvider.renderWidget(applicationContext, appWidgetId)
                    Result.success()
                }
                HttpURLConnection.HTTP_UNAUTHORIZED, HttpURLConnection.HTTP_FORBIDDEN -> {
                    // Keep the last good image on screen until the user refreshes bot credentials.
                    Result.failure()
                }
                else -> {
                    if (code >= 500 || code == 429) Result.retry() else Result.failure()
                }
            }
        } catch (_: IOException) {
            // Host offline or transient drop: preserve the last good cached PNG and retry later.
            Result.retry()
        } finally {
            runCatching { connection.disconnect() }
        }
    }

    private fun writeAtomically(target: File, bytes: ByteArray) {
        target.parentFile?.mkdirs()
        val tmp = File(target.parentFile, "${target.name}.tmp")
        tmp.writeBytes(bytes)
        if (!tmp.renameTo(target)) {
            target.writeBytes(bytes)
            runCatching { tmp.delete() }
        }
    }

    companion object {
        private const val KEY_WIDGET_ID = "appWidgetId"
        private const val CONNECT_MS = 15_000
        private const val READ_MS = 45_000

        private fun periodicName(appWidgetId: Int) = "canvas-widget-$appWidgetId"
        private fun immediateName(appWidgetId: Int) = "canvas-widget-now-$appWidgetId"

        fun currentMode(context: Context): String {
            val night = context.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK
            return if (night == Configuration.UI_MODE_NIGHT_YES) "dark" else "light"
        }

        private fun connectedConstraints(): Constraints =
            Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()

        private fun inputFor(appWidgetId: Int): Data =
            Data.Builder().putInt(KEY_WIDGET_ID, appWidgetId).build()

        /** Schedules (or cancels, when `refreshMinutes <= 0`) periodic refreshes for one widget. */
        fun schedulePeriodic(context: Context, appWidgetId: Int, refreshMinutes: Int) {
            val manager = WorkManager.getInstance(context)
            val clamped = WidgetConfig.clampRefreshMinutes(refreshMinutes)
            if (clamped <= 0) {
                manager.cancelUniqueWork(periodicName(appWidgetId))
                return
            }
            val request = PeriodicWorkRequestBuilder<CanvasWidgetWorker>(
                clamped.toLong(),
                TimeUnit.MINUTES,
            )
                .setConstraints(connectedConstraints())
                .setInputData(inputFor(appWidgetId))
                .build()
            manager.enqueueUniquePeriodicWork(
                periodicName(appWidgetId),
                ExistingPeriodicWorkPolicy.UPDATE,
                request,
            )
        }

        /** Enqueues an immediate one-shot refresh for one widget. */
        fun enqueueNow(context: Context, appWidgetId: Int) {
            val request = OneTimeWorkRequestBuilder<CanvasWidgetWorker>()
                .setConstraints(connectedConstraints())
                .setInputData(inputFor(appWidgetId))
                .build()
            WorkManager.getInstance(context).enqueueUniqueWork(
                immediateName(appWidgetId),
                ExistingWorkPolicy.REPLACE,
                request,
            )
        }

        /** Cancels all scheduled and queued refreshes for [appWidgetId]. */
        fun cancel(context: Context, appWidgetId: Int) {
            val manager = WorkManager.getInstance(context)
            manager.cancelUniqueWork(periodicName(appWidgetId))
            manager.cancelUniqueWork(immediateName(appWidgetId))
        }
    }
}
