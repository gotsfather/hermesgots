package dev.hermesgots

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Typeface
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min

/** Renders the bounded layout directly to a bitmap at the launcher's own cell and density (2x of the
 * size class's fixed box when the launcher named none). No WebView, browser process or server PNG. */
object LocalWidgetRenderer {
    private val accents=mapOf("blue" to Pair("#2563eb","#93c5fd"),"teal" to Pair("#0d9488","#5eead4"),"green" to Pair("#16803f","#86efac"),"amber" to Pair("#b45309","#fcd34d"),"rose" to Pair("#be123c","#fda4af"),"violet" to Pair("#7c3aed","#c4b5fd"))
    private fun color(value:String)=Color.parseColor(value)
    fun draw(source:LocalWidgetModel.Source,size:String,mode:String,stale:Boolean,cell:WidgetFit.Cell?=null):Bitmap {
        val(w,h)=if(cell!=null)Pair(cell.widthDp,cell.heightDp) else LocalWidgetModel.dimensions(size)
        val density=cell?.density?:2f
        val output=Bitmap.createBitmap(Math.round(w*density),Math.round(h*density),Bitmap.Config.ARGB_8888)
        val canvas=Canvas(output);canvas.scale(density,density)
        val p=Paint(Paint.ANTI_ALIAS_FLAG)
        val dark=mode=="dark"
        val pair=accents[source.accent]?:accents.getValue("blue")
        val accent=color(if(dark)pair.second else pair.first)
        val ink=color(if(dark)"#f1f5f9" else "#172033")
        val muted=color(if(dark)"#94a3b8" else "#64748b")
        val surface=color(if(dark)"#202735" else "#f0f3f8")
        val bg=color(if(dark)"#10151f" else "#ffffff")
        fun fill(c:Int){p.color=c;p.style=Paint.Style.FILL}
        fun rounded(x:Float,y:Float,width:Float,height:Float,r:Float,c:Int){fill(c);canvas.drawRoundRect(RectF(x,y,x+width,y+height),r,r,p)}
        fun text(value:String,x:Float,y:Float,width:Float,font:Float,c:Int,bold:Boolean=false){
            fill(c);p.textSize=font;p.typeface=Typeface.create("sans-serif",if(bold)Typeface.BOLD else Typeface.NORMAL)
            if(width<=0)return
            var shown=value
            if(p.measureText(shown)>width){
                val maxChars=p.breakText(shown,true,(width-p.measureText("…")).coerceAtLeast(0f),null)
                var end=maxChars.coerceIn(0,shown.length)
                if(end>0&&end<shown.length&&Character.isHighSurrogate(shown[end-1]))end--
                shown=shown.substring(0,end)+"…"
            }
            canvas.drawText(shown,x,y,p)
        }
        canvas.drawColor(bg);fill(accent);canvas.drawCircle(18f,20f,4f,p)
        text(source.title,29f,25f,w-41f,15f,ink,true)
        val models=LocalWidgetModel.models(source)
        LocalWidgetModel.cells(size,models.size,w,h).forEachIndexed{i,c->
            val b=models[i];val x=c.x+12;val y=c.y+12;val cw=c.w-24;val ch=c.h-24
            rounded(c.x,c.y,c.w,c.h,14f,surface)
            text(b.label,x,y+11,cw,11f,muted,true)
            if(b.missing&&b.value==null)text("Unavailable",x,y+38,cw,14f,muted)
            when(b.type){
                "metric","text","progress"->{
                    val f=min(32f,max(20f,cw/4))
                    text(b.value?:"—",x,y+if(b.type=="text")38 else 49,cw,if(b.type=="text")16f else f,ink,true)
                    b.detail?.let{text(it,x,y+65,cw,11f,muted)}
                    b.progress?.let{rounded(x,c.y+c.h-17,cw,5f,2.5f,color(if(dark)"#394455" else "#d5dde8"));rounded(x,c.y+c.h-17,(cw*it).toFloat(),5f,2.5f,accent)}
                }
                "sparkline"->if(!b.missing){
                    val points=b.points.orEmpty();val ph=max(12f,ch-24)
                    if(points.isEmpty())text("No data yet",x,y+38,cw,13f,muted)
                    else{
                        val low=points.min();val high=points.max();val path=Path()
                        points.forEachIndexed{j,v->val px=x+j*cw/max(1,points.size-1);val py=y+19+ph-((if(high==low) 0.5 else (v-low)/(high-low))*ph).toFloat();if(j==0)path.moveTo(px,py)else path.lineTo(px,py)}
                        p.color=accent;p.style=Paint.Style.STROKE;p.strokeWidth=2.4f;p.strokeCap=Paint.Cap.ROUND;p.strokeJoin=Paint.Join.ROUND;canvas.drawPath(path,p)
                        if(points.size==1){fill(accent);canvas.drawCircle(x,y+19+ph/2,3f,p)}
                    }
                }
                "list"->if(!b.missing){
                    val list=b.list.orEmpty()
                    if(list.isEmpty())text("No items yet",x,y+38,cw,13f,muted)
                    else list.take(max(1,floor((ch-17)/24).toInt())).forEachIndexed{j,line->fill(accent);canvas.drawCircle(x+3,y+29+24*j,3f,p);text(line,x+12,y+33+24*j,cw-12,14f,ink)}
                }
            }
        }
        if(stale||source.partial){rounded(8f,h-14f,96f,13f,6f,bg);text(if(source.partial)"Partial data" else "Saved data",12f,h-4f,88f,10f,muted)}
        return output
    }
}
