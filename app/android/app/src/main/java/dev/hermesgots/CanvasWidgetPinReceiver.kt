package dev.hermesgots

import android.appwidget.AppWidgetManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Base64

/**
 * Receives Android's `requestPinAppWidget` success callback once the user confirms adding a Canvas
 * widget to their home screen, binds the assigned `appWidgetId`, writes any pre-fetched preview
 * PNG immediately (zero blank flash), and schedules periodic background refreshes.
 */
class CanvasWidgetPinReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        val appWidgetId = intent.getIntExtra(
            AppWidgetManager.EXTRA_APPWIDGET_ID,
            AppWidgetManager.INVALID_APPWIDGET_ID,
        )
        if (appWidgetId == AppWidgetManager.INVALID_APPWIDGET_ID) return

        val token = intent.getStringExtra(EXTRA_PIN_TOKEN)
        val pending = WidgetConfig.consumePendingPin(context, token) ?: return

        val previewMode = pending.previewMode ?: CanvasWidgetWorker.currentMode(context)
        var wrotePreview = false
        val payload = pending.previewBase64?.substringAfter(",", pending.previewBase64)
        if (!payload.isNullOrBlank()) {
            val bytes = runCatching { Base64.decode(payload, Base64.DEFAULT) }.getOrNull()
            if (bytes != null && bytes.isNotEmpty()) {
                runCatching {
                    val file = WidgetConfig.imageFile(context, appWidgetId)
                    file.parentFile?.mkdirs()
                    file.writeBytes(bytes)
                    wrotePreview = true
                }
            }
        }

        val binding = WidgetConfig.Binding(
            appWidgetId = appWidgetId,
            canvasId = pending.canvasId,
            botId = pending.botId,
            title = pending.title,
            botRoot = pending.botRoot,
            apiKey = pending.apiKey,
            sizeClass = pending.sizeClass,
            refreshMinutes = pending.refreshMinutes,
            lastRenderKey = if (wrotePreview) "${pending.sizeClass}:$previewMode" else null,
            lastRenderedAt = if (wrotePreview) System.currentTimeMillis() else 0L,
            removed = false,
        )
        WidgetConfig.put(context, binding)
        CanvasWidgetProvider.renderWidget(context, appWidgetId)
        CanvasWidgetWorker.schedulePeriodic(context, appWidgetId, binding.refreshMinutes)
        if (!wrotePreview) {
            CanvasWidgetWorker.enqueueNow(context, appWidgetId)
        }
    }

    companion object {
        const val EXTRA_PIN_TOKEN = "dev.hermesgots.EXTRA_WIDGET_PIN_TOKEN"
    }
}
