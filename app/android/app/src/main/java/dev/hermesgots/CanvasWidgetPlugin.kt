package dev.hermesgots

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Intent
import android.os.Build
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * Capacitor bridge for pinning live Canvas home-screen widgets and syncing bot credentials or
 * widget settings from the WebView into Android's `WidgetConfig` / `WorkManager` layer
 * (sibling to `HomeShortcutPlugin.kt`).
 */
@CapacitorPlugin(name = "CanvasWidget")
class CanvasWidgetPlugin : Plugin() {

    @PluginMethod
    fun canPinWidget(call: PluginCall) {
        val supported = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
            AppWidgetManager.getInstance(context).isRequestPinAppWidgetSupported
        call.resolve(JSObject().put("supported", supported))
    }

    @PluginMethod
    fun pinWidget(call: PluginCall) {
        val canvasId = call.getString("canvasId")?.trim()
        val botRoot = call.getString("botRoot")?.trim()?.trimEnd('/')
        if (canvasId.isNullOrEmpty() || botRoot.isNullOrEmpty()) {
            call.reject("A widget needs a canvas and a bot host.")
            return
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            call.reject("This Android version doesn't support pinning home-screen widgets.")
            return
        }
        val appWidgetManager = AppWidgetManager.getInstance(context)
        if (!appWidgetManager.isRequestPinAppWidgetSupported) {
            call.reject("This launcher doesn't support pinning home-screen widgets.")
            return
        }

        val title = call.getString("title")?.trim()?.take(80)?.ifEmpty { "Canvas" } ?: "Canvas"
        val botId = call.getString("botId")?.trim().orEmpty()
        val apiKey = call.getString("apiKey").orEmpty()
        val size = WidgetConfig.normalizeSizeClass(call.getString("size"))
        val refreshMinutes = WidgetConfig.clampRefreshMinutes(
            call.getInt("refreshMinutes", WidgetConfig.DEFAULT_REFRESH_MINUTES)
                ?: WidgetConfig.DEFAULT_REFRESH_MINUTES,
        )
        val previewPng = call.getString("previewPng")?.takeIf { it.isNotBlank() }
        val previewMode = call.getString("previewMode")?.takeIf { it == "light" || it == "dark" }

        val token = WidgetConfig.savePendingPin(
            context,
            WidgetConfig.PendingPin(
                canvasId = canvasId,
                botId = botId,
                title = title,
                botRoot = botRoot,
                apiKey = apiKey,
                sizeClass = size,
                refreshMinutes = refreshMinutes,
                previewBase64 = previewPng,
                previewMode = previewMode,
                createdAt = System.currentTimeMillis(),
            ),
        )

        val callbackIntent = Intent(context, CanvasWidgetPinReceiver::class.java).apply {
            putExtra(CanvasWidgetPinReceiver.EXTRA_PIN_TOKEN, token)
        }
        val flags = PendingIntent.FLAG_UPDATE_CURRENT or
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0
        val successCallback = PendingIntent.getBroadcast(
            context,
            token.hashCode(),
            callbackIntent,
            flags,
        )

        val provider = ComponentName(context, CanvasWidgetProvider::class.java)
        val requested = appWidgetManager.requestPinAppWidget(provider, null, successCallback)
        if (!requested) {
            WidgetConfig.consumePendingPin(context, token)
            call.reject("This launcher doesn't support pinning home-screen widgets.")
            return
        }
        call.resolve()
    }

    @PluginMethod
    fun syncBotCredentials(call: PluginCall) {
        val botId = call.getString("botId")?.trim().orEmpty()
        val botRoot = call.getString("botRoot")?.trim().orEmpty()
        val apiKey = call.getString("apiKey").orEmpty()
        val updated = WidgetConfig.updateBotCredentials(context, botId, botRoot, apiKey)
        for (appWidgetId in updated) {
            CanvasWidgetWorker.enqueueNow(context, appWidgetId)
        }
        call.resolve(JSObject().put("updated", updated.size))
    }

    @PluginMethod
    fun syncCanvasWidget(call: PluginCall) {
        val canvasId = call.getString("canvasId")?.trim().orEmpty()
        if (canvasId.isEmpty()) {
            call.resolve(JSObject().put("updated", 0))
            return
        }
        val title = call.getString("title")
        val refreshMinutes = if (call.hasOption("refreshMinutes")) {
            call.getInt("refreshMinutes")
        } else {
            null
        }
        val updated = WidgetConfig.updateCanvasMeta(context, canvasId, title, refreshMinutes)
        for (binding in updated) {
            CanvasWidgetWorker.schedulePeriodic(context, binding.appWidgetId, binding.refreshMinutes)
            CanvasWidgetProvider.renderWidget(context, binding.appWidgetId)
        }
        call.resolve(JSObject().put("updated", updated.size))
    }
}
