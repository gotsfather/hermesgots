package dev.hermesgots

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.Bundle
import android.view.View
import android.widget.RemoteViews
import java.io.File

/**
 * Android `AppWidgetProvider` for dynamic Gots Canvas widgets.
 *
 * Displays the host-rendered PNG cached in app-private storage (falling back to a clean placeholder
 * before the first fetch or after removal), adapts to launcher resizes (`2x2` / `4x2` / `4x4`), and
 * opens the full Canvas in standalone mode via `gots://canvas?id=<id>` (ADR 0233) on tap.
 */
class CanvasWidgetProvider : AppWidgetProvider() {

    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray,
    ) {
        for (appWidgetId in appWidgetIds) {
            renderWidget(context, appWidgetId, appWidgetManager)
            val binding = WidgetConfig.get(context, appWidgetId) ?: continue
            if (!binding.removed) {
                CanvasWidgetWorker.enqueueNow(context, appWidgetId)
                CanvasWidgetWorker.schedulePeriodic(context, appWidgetId, binding.refreshMinutes)
            }
        }
    }

    override fun onAppWidgetOptionsChanged(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetId: Int,
        newOptions: Bundle,
    ) {
        val binding = WidgetConfig.get(context, appWidgetId) ?: return
        val minW = newOptions.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0)
        val minH = newOptions.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0)
        val nextSize = WidgetConfig.sizeClassForDp(minW, minH)
        if (nextSize != binding.sizeClass) {
            WidgetConfig.put(context, binding.copy(sizeClass = nextSize))
            if (!binding.removed) {
                CanvasWidgetWorker.enqueueNow(context, appWidgetId)
            }
        }
        renderWidget(context, appWidgetId, appWidgetManager)
    }

    override fun onDeleted(context: Context, appWidgetIds: IntArray) {
        for (appWidgetId in appWidgetIds) {
            CanvasWidgetWorker.cancel(context, appWidgetId)
            WidgetConfig.deleteImage(context, appWidgetId)
            WidgetConfig.remove(context, appWidgetId)
        }
    }

    companion object {
        /** Upper bound on decoded bitmap edge length to stay well below Android's binder IPC cap. */
        private const val MAX_BITMAP_EDGE = 1024

        fun renderWidget(
            context: Context,
            appWidgetId: Int,
            manager: AppWidgetManager = AppWidgetManager.getInstance(context),
        ) {
            val views = RemoteViews(context.packageName, R.layout.canvas_widget)
            val binding = WidgetConfig.get(context, appWidgetId)

            if (binding != null) {
                views.setOnClickPendingIntent(
                    android.R.id.background,
                    openCanvasIntent(context, appWidgetId, binding.canvasId),
                )
            }

            val file = WidgetConfig.imageFile(context, appWidgetId)
            val bitmap = if (binding != null && !binding.removed && file.exists()) {
                decodeBounded(file)
            } else {
                null
            }

            if (bitmap != null) {
                views.setImageViewBitmap(R.id.widget_image, bitmap)
                views.setContentDescription(R.id.widget_image, binding?.title ?: context.getString(R.string.canvas_widget_label))
                views.setViewVisibility(R.id.widget_image, View.VISIBLE)
                views.setViewVisibility(R.id.widget_placeholder, View.GONE)
            } else {
                views.setViewVisibility(R.id.widget_image, View.GONE)
                views.setViewVisibility(R.id.widget_placeholder, View.VISIBLE)
                views.setTextViewText(
                    R.id.widget_title,
                    binding?.title ?: context.getString(R.string.canvas_widget_label),
                )
                views.setTextViewText(
                    R.id.widget_status,
                    if (binding?.removed == true) {
                        context.getString(R.string.canvas_widget_removed)
                    } else {
                        context.getString(R.string.canvas_widget_loading)
                    },
                )
            }

            manager.updateAppWidget(appWidgetId, views)
        }

        private fun openCanvasIntent(
            context: Context,
            appWidgetId: Int,
            canvasId: String,
        ): PendingIntent {
            val link = Uri.Builder()
                .scheme("gots")
                .authority("canvas")
                .appendQueryParameter("id", canvasId)
                .build()
            val intent = Intent(Intent.ACTION_VIEW, link, context, MainActivity::class.java).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            }
            return PendingIntent.getActivity(
                context,
                appWidgetId,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
        }

        private fun decodeBounded(file: File): Bitmap? = runCatching {
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeFile(file.absolutePath, bounds)
            val maxDim = maxOf(bounds.outWidth, bounds.outHeight)
            var sample = 1
            while (maxDim / sample > MAX_BITMAP_EDGE) {
                sample *= 2
            }
            val opts = BitmapFactory.Options().apply { inSampleSize = sample }
            BitmapFactory.decodeFile(file.absolutePath, opts)
        }.getOrNull()
    }
}
