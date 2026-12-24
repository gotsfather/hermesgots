package dev.hermesgots

import org.json.JSONArray
import org.json.JSONObject
import java.text.DecimalFormat
import java.text.DecimalFormatSymbols
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** Same bounded, read-only layout grammar as app-next's widget-layout.ts. No executed code. */
object LocalWidgetModel {
    private val accents = setOf("blue", "teal", "green", "amber", "rose", "violet")
    private val fieldName = Regex("[a-zA-Z0-9_]{1,64}")
    data class Source(val title: String, val accent: String, val blocks: List<JSONObject>, val docs: List<Doc>, val partial: Boolean)
    data class Doc(val collection: String, val id: String, val at: Long, val value: JSONObject?)
    data class Block(val type: String, val label: String, val value: String? = null, val detail: String? = null,
        val progress: Double? = null, val points: List<Double>? = null, val list: List<String>? = null, val missing: Boolean = false)
    data class Cell(val x: Float, val y: Float, val w: Float, val h: Float)

    private fun text(v: Any?, max: Int): String? = (v as? String)?.takeIf { it.isNotBlank() && it.length <= max }
    private fun field(v: Any?): String? = (v as? String)?.takeIf { fieldName.matches(it) }
    private fun number(v: Any?): Double? = (v as? Number)?.toDouble()?.takeIf { it.isFinite() && kotlin.math.abs(it) <= 1e15 }
    private fun scalar(v: Any?): Any? = when (v) { is Boolean -> v; is Number -> number(v); is String -> text(v,160); else -> null }
    private fun selection(r: JSONObject): Boolean {
        if (text(r.opt("collection"),128) == null) return false
        if (!r.has("where")) return true
        val w = r.optJSONObject("where") ?: return false
        return field(w.opt("field")) != null && ((w.opt("today") == true && !w.has("equals")) || (!w.has("today") && scalar(w.opt("equals")) != null))
    }
    private fun binding(v: Any?): Boolean {
        if (v !is JSONObject) return scalar(v) != null
        if (!selection(v)) return false
        return when (v.opt("op")) { "count" -> true; "sum", "average", "latest" -> field(v.opt("field")) != null; else -> false }
    }
    fun parse(body: JSONObject, canvasId: String): Source? {
        if (body.opt("id") != canvasId || body.opt("version") !is Number || body.opt("partial") !is Boolean) return null
        val layout = body.optJSONObject("widget")?.optJSONObject("layout") ?: return null
        if (layout.opt("version") != 1) return null
        val title = text(layout.opt("title"),64) ?: return null
        val accent = text(layout.opt("accent"),8)?.takeIf { it in accents } ?: return null
        val raw = layout.optJSONArray("blocks") ?: return null
        if (raw.length() !in 1..4) return null
        val blocks = mutableListOf<JSONObject>()
        for (i in 0 until raw.length()) {
            val b = raw.optJSONObject(i) ?: return null
            if (text(b.opt("label"),48) == null) return null
            val valid = when (b.opt("type")) {
                "metric" -> binding(b.opt("value")) && (!b.has("suffix") || text(b.opt("suffix"),12) != null)
                "text" -> binding(b.opt("value"))
                "progress" -> binding(b.opt("value")) && binding(b.opt("total"))
                "sparkline", "list" -> selection(b) && field(b.opt("field")) != null && b.opt("limit") is Number && b.optInt("limit") in 1..(if (b.opt("type")=="list") 5 else 24)
                else -> false
            }
            if (!valid) return null
            blocks.add(b)
        }
        val rows = body.optJSONArray("documents") ?: return null
        val docs = mutableListOf<Doc>()
        for (i in 0 until rows.length()) {
            val row=rows.optJSONObject(i)?:return null
            val collection=text(row.opt("collection"),128)?:return null
            val id=text(row.opt("id"),512)?:return null
            if(row.opt("at") !is Number || !row.has("doc"))return null
            docs.add(Doc(collection,id,row.optLong("at"),row.optJSONObject("doc")))
        }
        return Source(title,accent,blocks,docs,body.optBoolean("partial"))
    }
    private fun selected(r: JSONObject, docs: List<Doc>, today:String): List<Doc> {
        val where=r.optJSONObject("where")
        return docs.filter { d ->
            d.collection==r.optString("collection") && (where==null || run {
                val actual=scalar(d.value?.opt(where.optString("field")))
                val expected=if(where.optBoolean("today"))today else scalar(where.opt("equals"))
                actual==expected
            })
        }
    }
    private fun recent(rows: List<Doc>)=rows.sortedWith(compareBy<Doc>{it.at}.thenBy{it.id})
    private fun resolve(v: Any?, source: Source, today:String): Any? {
        if(v !is JSONObject) return scalar(v)
        if(source.partial)return null
        val rows=selected(v,source.docs,today)
        val op=v.optString("op")
        if(op=="count")return rows.size.toDouble()
        val field=v.optString("field")
        if(op=="latest")return scalar(recent(rows).lastOrNull()?.value?.opt(field))
        val values=rows.mapNotNull{number(it.value?.opt(field))}
        if(values.size!=rows.size || (op=="average"&&values.isEmpty()))return null
        return number(if(op=="average")values.average() else values.sum())
    }
    private fun display(value:Any?):String=when(value){
        is Number -> DecimalFormat("#,##0.##", DecimalFormatSymbols(Locale.US)).format(value)
        is Boolean -> if(value) "Yes" else "No"
        is String -> value
        else -> "—"
    }
    fun models(source:Source, now:Date=Date()): List<Block> {
        val today=SimpleDateFormat("yyyy-MM-dd",Locale.US).format(now)
        return source.blocks.map { b ->
            val type=b.optString("type");val label=b.optString("label")
            when(type){
                "metric","text"->{val v=resolve(b.opt("value"),source,today);Block(type,label,value=display(v),detail=if(type=="metric"&&v!=null)text(b.opt("suffix"),12)else null,missing=v==null)}
                "progress"->{val v=number(resolve(b.opt("value"),source,today));val t=number(resolve(b.opt("total"),source,today));if(v==null||t==null||v<0||t<=0)Block(type,label,value="—",missing=true) else Block(type,label,value=display(v),detail="of ${display(t)}",progress=(v/t).coerceIn(0.0,1.0))}
                else -> if(source.partial)Block(type,label,missing=true)else{
                    val rows=recent(selected(b,source.docs,today)).takeLast(b.optInt("limit"))
                    val values=rows.map{it.value?.opt(b.optString("field"))}
                    if(type=="list")Block(type,label,list=values.mapNotNull(::scalar).map(::display).reversed(),missing=values.any{scalar(it)==null})
                    else Block(type,label,points=values.mapNotNull(::number),missing=values.any{number(it)==null})
                }
            }
        }
    }
    fun dimensions(size:String):Pair<Int,Int> = Pair(if(size=="2x2")170 else 356,if(size=="4x4")356 else 170)
    fun cells(size:String,count:Int,w:Int=dimensions(size).first,h:Int=dimensions(size).second):List<Cell>{
        val width=w-24f;val height=h-52f
        val n=count.coerceIn(0,if(size=="2x2")1 else if(size=="4x2")2 else 4)
        if(n==0)return emptyList()
        if(n==1)return listOf(Cell(12f,38f,width,height))
        if(size=="4x2")return (0..1).map{Cell(12f+it*((width+8)/2),38f,(width-8)/2,height)}
        if(n==2)return (0..1).map{Cell(12f,38f+it*((height+8)/2),width,(height-8)/2)}
        val cw=(width-8)/2;val ch=(height-8)/2
        if(n==3)return listOf(Cell(12f,38f,width,ch),Cell(12f,46+ch,cw,ch),Cell(20+cw,46+ch,cw,ch))
        return (0..3).map{Cell(12f+(it%2)*(cw+8),38f+(it/2)*(ch+8),cw,ch)}
    }
}
