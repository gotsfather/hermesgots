package dev.hermesgots

import android.content.Context
import android.graphics.Bitmap
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.security.MessageDigest

/** One last-known local widget snapshot in app-private storage. It is bound to the credentials
 * that fetched it; an old worker or the next bot cannot read or overwrite another bot's data. */
object LocalWidgetCache {
    private const val MAX_BYTES = 2L * 1024 * 1024
    data class Saved(val body:JSONObject,val at:Long,val source:LocalWidgetModel.Source)
    private fun file(context:Context,id:Int)=File(WidgetConfig.imageFile(context,id).parentFile,"$id.source.json")
    private fun fingerprint(binding:WidgetConfig.Binding):String=MessageDigest.getInstance("SHA-256")
        .digest("${binding.botId}\u0000${binding.botRoot}\u0000${binding.apiKey}\u0000${binding.canvasId}".toByteArray(Charsets.UTF_8)).joinToString(""){"%02x".format(it.toInt() and 0xff)}
    fun get(context:Context,binding:WidgetConfig.Binding):Saved?=runCatching {
        val f=file(context,binding.appWidgetId)
        if(!f.isFile||f.length()>MAX_BYTES)return null
        val saved=JSONObject(f.readText())
        if(saved.optString("identity")!=fingerprint(binding))return null
        val body=saved.optJSONObject("body")?:return null
        val source=LocalWidgetModel.parse(body,binding.canvasId)?:return null
        Saved(body,saved.optLong("at"),source)
    }.getOrNull()
    fun delete(context:Context,id:Int){runCatching{file(context,id).delete()};runCatching{pageFile(context,id).delete()}}

    /** The whole source a widget's own HTML is drawn from (ADR 0315), beside the layout's cut one. */
    private fun pageFile(context: Context, id: Int) = File(WidgetConfig.imageFile(context, id).parentFile, "$id.page.json")

    fun page(context: Context, binding: WidgetConfig.Binding): JSONObject? = runCatching {
        val kept = pageFile(context, binding.appWidgetId)
        if (!kept.isFile || kept.length() > MAX_BYTES) return null
        JSONObject(kept.readText()).takeIf { it.optString("identity") == fingerprint(binding) }?.optJSONObject("body")
    }.getOrNull()

    /** A source past the budget is not kept, and takes the older one with it rather than leave it to pass for new. */
    fun keepPage(context: Context, binding: WidgetConfig.Binding, body: JSONObject) {
        val target = pageFile(context, binding.appWidgetId)
        val bytes = JSONObject().put("identity", fingerprint(binding)).put("body", body).toString().toByteArray(Charsets.UTF_8)
        val part = File.createTempFile("widget-page-", ".json", target.parentFile)
        try {
            if (bytes.size > MAX_BYTES) target.delete()
            else { part.writeBytes(bytes); part.renameTo(target) }
        } finally {
            part.delete()
        }
    }

    /** The host no longer answers for this widget: its picture and its copies go. */
    @Synchronized fun clear(context: Context, binding: WidgetConfig.Binding) {
        if (current(context, binding) == null) return
        val updated = binding.withRemoved(true)
        WidgetConfig.deleteImage(context, binding.appWidgetId)
        WidgetConfig.put(context, updated)
        CanvasWidgetProvider.renderWidget(context, binding.appWidgetId, binding = updated)
    }

    /** Auth, resize and deletion may race with workers. Commit only to the same current binding. */
    internal fun current(context:Context,binding:WidgetConfig.Binding):WidgetConfig.Binding? {
        val now=WidgetConfig.get(context,binding.appWidgetId)?:return null
        return now.takeIf{fingerprint(it)==fingerprint(binding)&&it.sizeClass==binding.sizeClass&&it.removed==binding.removed}
    }
    @Synchronized fun render(context:Context,binding:WidgetConfig.Binding,body:JSONObject?,saved:Saved?,size:String,mode:String,cell:WidgetFit.Cell?=null,extras:List<WidgetFit.Cell> = emptyList()):Boolean {
        val source=if(body!=null)LocalWidgetModel.parse(body,binding.canvasId) else saved?.source
        if(source==null)return false
        if(current(context,binding)==null)return false
        if(body==null && get(context,binding)?.at!=saved?.at)return false
        WidgetConfig.ensureImageDir(context)
        val target=WidgetConfig.imageFile(context,binding.appWidgetId)
        val tmp=File.createTempFile("widget-${binding.appWidgetId}-",".png",target.parentFile)
        try {
            val bitmap=LocalWidgetRenderer.draw(source,size,mode,body==null,cell)
            try{FileOutputStream(tmp).use{if(!bitmap.compress(Bitmap.CompressFormat.PNG,100,it))return false}} finally {bitmap.recycle()}
            if(current(context,binding)==null)return false
            if(body!=null){
                // The native renderer never needs (or executes) the HTML. Keep only the schema and data.
                val limited=JSONObject().put("id",body.optString("id")).put("version",body.opt("version"))
                    .put("widget",JSONObject().put("layout",body.optJSONObject("widget")?.optJSONObject("layout")))
                    .put("documents",body.optJSONArray("documents")).put("partial",body.optBoolean("partial"))
                val bytes=JSONObject().put("identity",fingerprint(binding)).put("at",System.currentTimeMillis()).put("body",limited).toString().toByteArray(Charsets.UTF_8)
                if(bytes.size<=MAX_BYTES){
                    val sourceFile=file(context,binding.appWidgetId)
                    val temp=File.createTempFile("widget-source-",".json",sourceFile.parentFile)
                    try{temp.writeBytes(bytes);if(!temp.renameTo(sourceFile))return false}finally{temp.delete()}
                }else delete(context,binding.appWidgetId)
            }
            if(!tmp.renameTo(target))return false
            // The launcher's other cells (landscape beside portrait) from the same snapshot.
            WidgetConfig.pruneCellImages(context,binding.appWidgetId,listOfNotNull(cell)+extras)
            if(cell!=null)runCatching{target.copyTo(WidgetConfig.cellImageFile(context,binding.appWidgetId,cell),overwrite=true)}
            for(extra in extras){
                val picture=LocalWidgetRenderer.draw(source,size,mode,body==null,extra)
                val file=WidgetConfig.cellImageFile(context,binding.appWidgetId,extra)
                val part=File.createTempFile("widget-${binding.appWidgetId}-",".png",file.parentFile)
                try{
                    FileOutputStream(part).use{picture.compress(Bitmap.CompressFormat.PNG,100,it)}
                    part.renameTo(file)
                }finally{picture.recycle();part.delete()}
            }
            val now=current(context,binding)?:return false
            val updated=now.withRemoved(false).copy(lastMode=mode,lastEtag=null,sizeClass=size)
            WidgetConfig.put(context,updated)
            CanvasWidgetProvider.renderWidget(context,binding.appWidgetId,binding=updated)
            return true
        }finally{tmp.delete()}
    }
}
