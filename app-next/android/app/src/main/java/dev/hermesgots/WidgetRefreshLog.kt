package dev.hermesgots

import android.app.usage.UsageStatsManager
import android.content.Context
import android.os.Build
import android.os.PowerManager
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/**
 * What became of each refresh drawn on the phone (ADR 0315), so a day's trial shows what ran, what
 * Android stopped and what never came: one line a refresh, the newest [MAX] kept, in the app's own
 * storage. Titles and outcomes only: no key, address or widget data.
 */
object WidgetRefreshLog {
    private const val MAX = 400
    private fun file(context: Context) = File(WidgetConfig.ensureImageDir(context), "refresh-log.jsonl")

    @Synchronized
    fun add(context: Context, title: String, everyMinutes: Int, clock: Boolean, outcome: String, tookMs: Long) {
        runCatching {
            val awake = (context.getSystemService(Context.POWER_SERVICE) as? PowerManager)?.isInteractive == true
            val entry = JSONObject()
                .put("at", System.currentTimeMillis()).put("title", title).put("every", everyMinutes)
                .put("clock", clock).put("outcome", outcome).put("ms", tookMs).put("screenOn", awake)
            if (Build.VERSION.SDK_INT >= 28) {
                // How freely Android lets the app run now: 10 active, 20 working set, 30 frequent, 40 rare, 45 restricted.
                val stats = context.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager
                stats?.let { entry.put("bucket", it.appStandbyBucket) }
            }
            val log = file(context)
            val lines = (if (log.isFile) log.readLines() else emptyList()) + entry.toString()
            log.writeText(lines.takeLast(MAX).joinToString("\n", postfix = "\n"))
        }
    }

    @Synchronized
    fun all(context: Context): JSONArray {
        val entries = JSONArray()
        runCatching {
            val log = file(context)
            if (log.isFile) log.readLines().forEach { line ->
                runCatching { JSONObject(line) }.getOrNull()?.let(entries::put)
            }
        }
        return entries
    }
}
