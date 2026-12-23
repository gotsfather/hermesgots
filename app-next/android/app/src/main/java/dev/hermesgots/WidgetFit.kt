package dev.hermesgots

import android.appwidget.AppWidgetManager
import android.content.Context
import android.content.res.Configuration
import java.net.URLEncoder
import java.util.Locale

/**
 * The cell a launcher really gives one widget, in dp, and the phone's density: what a picture is
 * drawn for so Android shows it as drawn, with nothing cropped off and nothing stretched. A size
 * class (2×2, 4×2, 4×4) is only which layout the widget picks; the cell is its shape.
 */
object WidgetFit {
    const val MIN_DP = 80
    const val MAX_DP = 800
    /** A launcher bitmap's longest edge: RemoteViews caps a widget's bitmaps near 1.5 screens. */
    const val MAX_EDGE_PX = 1440

    data class Cell(val widthDp: Int, val heightDp: Int, val density: Float) {
        val widthPx: Int get() = Math.round(widthDp * density)
        val heightPx: Int get() = Math.round(heightDp * density)
    }

    /**
     * A launcher reports a range: in portrait a widget is its min width by its max height, in
     * landscape its max width by its min height (AppWidgetManager's own documented reading).
     */
    fun pick(minW: Int, minH: Int, maxW: Int, maxH: Int, portrait: Boolean, density: Float): Cell? {
        val w = if (portrait) minW else maxOf(maxW, minW)
        val h = if (portrait) maxOf(maxH, minH) else minH
        if (w <= 0 || h <= 0) return null
        val wd = w.coerceIn(MIN_DP, MAX_DP)
        val hd = h.coerceIn(MIN_DP, MAX_DP)
        // Quarter steps, as the host keys its renders, and never past the bitmap edge.
        val fits = MAX_EDGE_PX.toFloat() / maxOf(wd, hd)
        val scale = (Math.floor(minOf(density, fits).toDouble() * 4) / 4).toFloat().coerceIn(1f, 4f)
        return Cell(wd, hd, scale)
    }

    fun of(context: Context, appWidgetId: Int, manager: AppWidgetManager = AppWidgetManager.getInstance(context)): Cell? {
        val opts = runCatching { manager.getAppWidgetOptions(appWidgetId) }.getOrNull() ?: return null
        val portrait = context.resources.configuration.orientation != Configuration.ORIENTATION_LANDSCAPE
        return pick(
            opts.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0),
            opts.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0),
            opts.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, 0),
            opts.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0),
            portrait,
            context.resources.displayMetrics.density,
        )
    }

    /** The render query's cell and palette, after `size` and `mode`; empty when the launcher named no cell. */
    fun query(cell: Cell?, tokens: String?): String {
        if (cell == null) return ""
        val scale = String.format(Locale.US, "%.2f", cell.density)
        val palette = tokens?.takeIf { it.isNotBlank() }
            ?.let { "&tokens=" + URLEncoder.encode(it, "UTF-8").replace("+", "%20") }.orEmpty()
        return "&width=${cell.widthDp}&height=${cell.heightDp}&scale=$scale$palette"
    }
}
