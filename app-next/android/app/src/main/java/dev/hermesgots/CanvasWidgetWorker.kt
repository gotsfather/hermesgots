package dev.hermesgots

import android.content.Context
import android.content.res.Configuration
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.Build
import android.os.SystemClock
import org.json.JSONObject
import java.io.ByteArrayOutputStream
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
import java.io.FileOutputStream
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.util.concurrent.TimeUnit

/**
 * Refreshes one pinned Canvas home-screen widget off the main thread. With Developer › Draw on this
 * device on, the phone draws it (`PhoneWidgetRefresh`) and nothing below that branch runs. Otherwise it
 * fetches a host-rendered PNG (`GET canvases/{id}/widget/render?size=...&mode=...`, with the
 * launcher's cell, density and the app's palette) for one pinned Canvas home-screen widget, caches it in app-private storage, and updates `RemoteViews` off the
 * main thread.
 */
class CanvasWidgetWorker(
    context: Context,
    params: WorkerParameters,
) : Worker(context, params) {

    override fun doWork(): Result {
        val appWidgetId = inputData.getInt(KEY_WIDGET_ID, -1)
        if (appWidgetId < 0) return Result.success()

        val binding = WidgetConfig.get(applicationContext, appWidgetId) ?: return Result.success()
        val mode = currentMode(applicationContext)
        val size = WidgetRules.clampSizeClass(binding.sizeClass, binding.supportedSizes)
        val targetFile = WidgetConfig.imageFile(applicationContext, appWidgetId)

        val encodedId = URLEncoder.encode(binding.canvasId, "UTF-8").replace("+", "%20")
        if (WidgetConfig.drawsHere(applicationContext)) {
            val offline = inputData.getBoolean(KEY_LOCAL_ONLY, false)
            if (offline && (connected(applicationContext) || binding.removed)) return Result.success()
            return drawHere(PhoneWidgetRefresh(applicationContext, binding, encodedId, size, mode, offline), binding)
        }
        // Independent local redraw work has no connected-network constraint. It only uses a known
        // declarative snapshot while offline; the original connected worker still syncs on schedule.
        if (inputData.getBoolean(KEY_LOCAL_ONLY, false)) {
            if (connected(applicationContext) || binding.removed) return Result.success()
            val saved=LocalWidgetCache.get(applicationContext,binding) ?: return Result.success()
            val cells=WidgetFit.cells(applicationContext,appWidgetId)
            return if (runCatching { LocalWidgetCache.render(applicationContext,binding,null,saved,size,mode,cells.firstOrNull(),cells.drop(1)) }.getOrDefault(false)) Result.success() else Result.retry()
        }
        val cells = WidgetFit.cells(applicationContext, appWidgetId)
        val cell = cells.firstOrNull()
        val extras = cells.drop(1)
        val local = tryLocal(binding,encodedId,size,mode,cell,extras)
        if (local != null) return local
        // The launcher's own cell, density and the app's palette: an older plugin ignores them and
        // answers the size class's fixed picture, which the provider letterboxes rather than crops.
        val fit = WidgetFit.query(cell, WidgetConfig.theme(applicationContext, mode))
        val endpoint = "${binding.botRoot}/canvases/$encodedId/widget/render?size=$size&mode=$mode$fit"

        val connection = try {
            (URL(endpoint).openConnection() as HttpURLConnection).apply {
                instanceFollowRedirects = false
                requestMethod = "GET"
                connectTimeout = CONNECT_MS
                readTimeout = READ_MS
                useCaches = false
                setRequestProperty("Accept", "image/png")
                if (binding.apiKey.isNotBlank()) {
                    setRequestProperty("Authorization", "Bearer ${binding.apiKey}")
                }
                if (!binding.removed &&
                    !binding.lastEtag.isNullOrBlank() &&
                    binding.lastMode == mode &&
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
                    val contentLength = connection.contentLengthLong
                    if (contentLength > MAX_PNG_BYTES) return Result.failure()
                    if (!stillCurrent(binding)) return Result.success()
                    if (!streamToFile(connection,targetFile,binding,size,mode)) return Result.retry()
                    keepAsCell(binding,targetFile,cell)
                    fetchCells(binding,encodedId,size,mode,cells,missingOnly=false)
                    Result.success()
                }
                HttpURLConnection.HTTP_NOT_MODIFIED -> {
                    keepAsCell(binding,targetFile,cell)
                    fetchCells(binding,encodedId,size,mode,cells,missingOnly=true)
                    Result.success()
                }
                HttpURLConnection.HTTP_NOT_FOUND -> {
                    // Keep periodic polling alive for restoration but purge the removed image/source.
                    clear(binding)
                    Result.success()
                }
                HttpURLConnection.HTTP_UNAUTHORIZED, HttpURLConnection.HTTP_FORBIDDEN -> { clear(binding); Result.failure() }
                else -> if (code >= 500 || code == 429) Result.retry() else Result.failure()
            }
        } catch (_: IOException) {
            Result.retry()
        } finally {
            runCatching { connection.disconnect() }
        }
    }

    /** Draws on the phone and never asks the host for a picture, whatever comes of it (ADR 0315). */
    private fun drawHere(refresh: PhoneWidgetRefresh, binding: WidgetConfig.Binding): Result {
        val began = SystemClock.elapsedRealtime()
        val outcome = runCatching { refresh.run() }
            .getOrElse { PhoneWidgetRefresh.Outcome("kept: ${it.javaClass.simpleName}", Result.retry()) }
        val stopped = if (!isStopped) "" else
            " (Android stopped it" + (if (Build.VERSION.SDK_INT >= 31) ", reason $stopReason)" else ")")
        WidgetRefreshLog.add(
            applicationContext, binding.title, binding.refreshMinutes, inputData.getBoolean(KEY_CLOCK, false),
            outcome.said + stopped, SystemClock.elapsedRealtime() - began,
        )
        // A few tries, then the widget's own clock: a page that can't be drawn isn't worth the battery.
        return if (outcome.result == Result.retry() && runAttemptCount >= 3) Result.failure() else outcome.result
    }

    private fun stillCurrent(binding: WidgetConfig.Binding): Boolean {
        val now=WidgetConfig.get(applicationContext,binding.appWidgetId)?:return false
        return now.botId==binding.botId&&now.canvasId==binding.canvasId&&now.botRoot==binding.botRoot&&now.apiKey==binding.apiKey&&now.sizeClass==binding.sizeClass&&now.removed==binding.removed
    }

    private fun clear(binding: WidgetConfig.Binding) = LocalWidgetCache.clear(applicationContext, binding)

    /** Null explicitly means this host/widget uses the original PNG renderer. */
    private fun tryLocal(binding:WidgetConfig.Binding, encodedId:String,size:String,mode:String,cell:WidgetFit.Cell?,extras:List<WidgetFit.Cell>):Result? {
        val saved=if(!binding.removed)LocalWidgetCache.get(applicationContext,binding)else null
        fun retryLocal():Result? {
            if(saved==null)return null
            runCatching { LocalWidgetCache.render(applicationContext,binding,null,saved,size,mode,cell,extras) }
            return Result.retry()
        }
        val connection=try {
            (URL("${binding.botRoot}/canvases/$encodedId/widget/source").openConnection() as HttpURLConnection).apply {
                instanceFollowRedirects=false;requestMethod="GET";connectTimeout=CONNECT_MS;readTimeout=READ_MS;useCaches=false
                setRequestProperty("Accept","application/json")
                if(binding.apiKey.isNotBlank())setRequestProperty("Authorization","Bearer ${binding.apiKey}")
            }
        }catch(_:Exception){return retryLocal()}
        return try {
            when(val code=connection.responseCode){
                200->{
                    if(connection.contentLengthLong>MAX_SOURCE_BYTES)return retryLocal()
                    val bytes=ByteArrayOutputStream()
                    connection.inputStream.use{input->val buffer=ByteArray(8192);var total=0L;while(true){val n=input.read(buffer);if(n<0)break;if(n==0)continue;total+=n;if(total>MAX_SOURCE_BYTES)return retryLocal();bytes.write(buffer,0,n)}}
                    val body=JSONObject(bytes.toString("UTF-8")).optJSONObject("widget")?:return retryLocal()
                    if(LocalWidgetModel.parse(body,binding.canvasId)==null){
                        // A legacy or unsupported layout must keep its old background rendering route.
                        if(stillCurrent(binding)){LocalWidgetCache.delete(applicationContext,binding.appWidgetId); WorkManager.getInstance(applicationContext).cancelUniqueWork(localName(binding.appWidgetId))}
                        return null
                    }
                    if(!stillCurrent(binding))return Result.success()
                    if(LocalWidgetCache.render(applicationContext,binding,body,null,size,mode,cell,extras)){
                        scheduleLocal(applicationContext,binding.appWidgetId,binding.refreshMinutes)
                        Result.success()
                    }else retryLocal()?:Result.retry()
                }
                401,403->{clear(binding);Result.failure()}
                404->{if(stillCurrent(binding))LocalWidgetCache.delete(applicationContext,binding.appWidgetId);null}
                else->if(code>=500||code==429)retryLocal() else null
            }
        }catch(_:Exception){retryLocal()}finally{runCatching{connection.disconnect()}}
    }

    /**
     * One picture for each other cell the launcher may show (landscape beside portrait), so a turn
     * or a resize switches at once and offline. Best effort: a cell that fails keeps its last picture
     * and the main one still shows. `missingOnly` after a 304, when the canvas didn't move.
     */
    private fun fetchCells(binding:WidgetConfig.Binding,encodedId:String,size:String,mode:String,cells:List<WidgetFit.Cell>,missingOnly:Boolean) {
        WidgetConfig.pruneCellImages(applicationContext,binding.appWidgetId,cells)
        var changed=false
        for(cell in cells.drop(1)){
            val target=WidgetConfig.cellImageFile(applicationContext,binding.appWidgetId,cell)
            if(missingOnly&&target.isFile)continue
            val fit=WidgetFit.query(cell,WidgetConfig.theme(applicationContext,mode))
            val connection=runCatching{
                (URL("${binding.botRoot}/canvases/$encodedId/widget/render?size=$size&mode=$mode$fit").openConnection() as HttpURLConnection).apply {
                    instanceFollowRedirects=false;requestMethod="GET";connectTimeout=CONNECT_MS;readTimeout=READ_MS;useCaches=false
                    setRequestProperty("Accept","image/png")
                    if(binding.apiKey.isNotBlank())setRequestProperty("Authorization","Bearer ${binding.apiKey}")
                }
            }.getOrNull()?:continue
            try{
                if(connection.responseCode!=HttpURLConnection.HTTP_OK||connection.contentLengthLong>MAX_PNG_BYTES)continue
                val bytes=connection.inputStream.use{input->
                    val out=ByteArrayOutputStream();val buffer=ByteArray(8192);var total=0L
                    while(true){val n=input.read(buffer);if(n<0)break;total+=n;if(total>MAX_PNG_BYTES)return@use null;out.write(buffer,0,n)}
                    out.toByteArray()
                }?:continue
                if(bytes.isEmpty())continue
                synchronized(LocalWidgetCache){
                    if(!stillCurrent(binding))return
                    val tmp=File.createTempFile("widget-${binding.appWidgetId}-",".png",target.parentFile)
                    try{tmp.writeBytes(bytes);if(tmp.renameTo(target))changed=true}finally{tmp.delete()}
                }
            }catch(_:IOException){
            }finally{runCatching{connection.disconnect()}}
        }
        if(changed)synchronized(LocalWidgetCache){
            if(stillCurrent(binding))CanvasWidgetProvider.renderWidget(applicationContext,binding.appWidgetId)
        }
    }

    /** The main picture under its own cell's name too, so a turn of the phone still finds it by size. */
    private fun keepAsCell(binding:WidgetConfig.Binding,target:File,cell:WidgetFit.Cell?) {
        if(cell==null||!target.isFile)return
        synchronized(LocalWidgetCache){
            if(!stillCurrent(binding))return
            runCatching{target.copyTo(WidgetConfig.cellImageFile(applicationContext,binding.appWidgetId,cell),overwrite=true)}
            CanvasWidgetProvider.renderWidget(applicationContext,binding.appWidgetId)
        }
    }

    private fun streamToFile(connection: HttpURLConnection, target: File, binding:WidgetConfig.Binding,size:String,mode:String): Boolean {
        WidgetConfig.ensureImageDir(applicationContext)
        val tmp = File.createTempFile("widget-${binding.appWidgetId}-", ".png", target.parentFile)
        var total = 0L
        try {
            connection.inputStream.use { input ->
                FileOutputStream(tmp).use { output ->
                    val buffer = ByteArray(8 * 1024)
                    while (true) {
                        val read = input.read(buffer)
                        if (read <= 0) break
                        total += read
                        if (total > MAX_PNG_BYTES) {
                            runCatching { tmp.delete() }
                            return false
                        }
                        output.write(buffer, 0, read)
                    }
                }
            }
            if (total <= 0L) {
                runCatching { tmp.delete() }
                return false
            }
            return synchronized(LocalWidgetCache){
                // Data and RemoteViews are committed against the same current binding. A stale
                // worker (credential rotation, forget, resize or deletion) cannot repaint it.
                if(!stillCurrent(binding) || !tmp.renameTo(target))return@synchronized false
                val now=WidgetConfig.get(applicationContext,binding.appWidgetId)?:return@synchronized false
                val etag=connection.getHeaderField("ETag")?.trim()?.takeIf{it.isNotEmpty()}
                val updated=now.withRemoved(false).copy(sizeClass=size,lastEtag=etag,lastMode=mode)
                WidgetConfig.put(applicationContext,updated)
                CanvasWidgetProvider.renderWidget(applicationContext,binding.appWidgetId,binding=updated)
                true
            }
        } catch (error: IOException) {
            runCatching { tmp.delete() }
            throw error
        } finally { tmp.delete() }
    }

    companion object {
        private const val KEY_WIDGET_ID = "appWidgetId"
        private const val KEY_LOCAL_ONLY = "localOnly"
        private const val KEY_CLOCK = "clock"
        private const val MAX_SOURCE_BYTES = 8L * 1024 * 1024
        private const val CONNECT_MS = 15_000
        private const val READ_MS = 45_000
        private const val MAX_PNG_BYTES = 6L * 1024L * 1024L

        private fun periodicName(appWidgetId: Int) = "canvas-widget-$appWidgetId"
        private fun immediateName(appWidgetId: Int) = "canvas-widget-now-$appWidgetId"
        private fun localName(appWidgetId:Int)="canvas-widget-local-$appWidgetId"
        private fun localNowName(appWidgetId:Int)="canvas-widget-local-now-$appWidgetId"
        private fun connected(context: Context):Boolean {
            val manager=context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager ?: return false
            return manager.getNetworkCapabilities(manager.activeNetwork)?.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)==true
        }

        fun currentMode(context: Context): String {
            val night = context.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK
            return if (night == Configuration.UI_MODE_NIGHT_YES) "dark" else "light"
        }

        private fun connectedConstraints(): Constraints =
            Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()

        private fun inputFor(appWidgetId: Int,localOnly:Boolean=false,clock:Boolean=false): Data =
            Data.Builder().putInt(KEY_WIDGET_ID, appWidgetId).putBoolean(KEY_LOCAL_ONLY,localOnly).putBoolean(KEY_CLOCK,clock).build()

        fun schedulePeriodic(context: Context, appWidgetId: Int, refreshMinutes: Int) {
            val manager = WorkManager.getInstance(context)
            val clamped = WidgetRules.clampRefreshMinutes(refreshMinutes)
            if (clamped <= 0) {
                manager.cancelUniqueWork(periodicName(appWidgetId))
                manager.cancelUniqueWork(localName(appWidgetId))
                return
            }
            val request = PeriodicWorkRequestBuilder<CanvasWidgetWorker>(
                clamped.toLong(),
                TimeUnit.MINUTES,
            )
                .setConstraints(connectedConstraints())
                .setInputData(inputFor(appWidgetId,clock=true))
                .build()
            manager.enqueueUniquePeriodicWork(
                periodicName(appWidgetId),
                ExistingPeriodicWorkPolicy.UPDATE,
                request,
            )
            val binding=WidgetConfig.get(context,appWidgetId)
            if(binding!=null&&LocalWidgetCache.get(context,binding)!=null)scheduleLocal(context,appWidgetId,clamped)
        }

        private fun scheduleLocal(context:Context,appWidgetId:Int,minutes:Int){
            if(minutes<=0)return
            // Only declarative widgets need this offline-only redraw. Legacy widgets keep the
            // original single connected job, unchanged.
            val local=PeriodicWorkRequestBuilder<CanvasWidgetWorker>(minutes.toLong(),TimeUnit.MINUTES)
                .setInputData(inputFor(appWidgetId,true,clock=true)).build()
            WorkManager.getInstance(context).enqueueUniquePeriodicWork(localName(appWidgetId),ExistingPeriodicWorkPolicy.UPDATE,local)
        }

        fun enqueueNow(context: Context, appWidgetId: Int) {
            val request = OneTimeWorkRequestBuilder<CanvasWidgetWorker>()
                .setConstraints(connectedConstraints())
                .setInputData(inputFor(appWidgetId))
                .build()
            val manager=WorkManager.getInstance(context)
            manager.enqueueUniqueWork(
                immediateName(appWidgetId),
                ExistingWorkPolicy.REPLACE,
                request,
            )
            val binding=WidgetConfig.get(context,appWidgetId)
            val kept=binding!=null&&(LocalWidgetCache.get(context,binding)!=null||WidgetConfig.drawsHere(context)&&LocalWidgetCache.page(context,binding)!=null)
            if(kept&&!connected(context)){
                val local=OneTimeWorkRequestBuilder<CanvasWidgetWorker>().setInputData(inputFor(appWidgetId,true)).build()
                manager.enqueueUniqueWork(localNowName(appWidgetId),ExistingWorkPolicy.REPLACE,local)
            }
        }

        fun cancel(context: Context, appWidgetId: Int) {
            val manager = WorkManager.getInstance(context)
            manager.cancelUniqueWork(periodicName(appWidgetId))
            manager.cancelUniqueWork(immediateName(appWidgetId))
            manager.cancelUniqueWork(localName(appWidgetId))
            manager.cancelUniqueWork(localNowName(appWidgetId))
        }
    }
}
