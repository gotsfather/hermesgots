package dev.hermesgots

import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
import java.util.Calendar

class LocalWidgetModelTest {
    private fun payload(partial:Boolean=false)=JSONObject("""{
      "id":"c1","version":3,"partial":$partial,"widget":{"layout":{"version":1,"title":"Habits","accent":"teal","blocks":[
        {"type":"progress","label":"Today","value":{"op":"count","collection":"log","where":{"field":"date","today":true}},"total":4},
        {"type":"metric","label":"Minutes","value":{"op":"sum","collection":"log","field":"minutes"},"suffix":"min"},
        {"type":"list","label":"Latest","collection":"log","field":"name","limit":2},
        {"type":"sparkline","label":"Trend","collection":"log","field":"minutes","limit":3}
      ]}},"documents":[
        {"collection":"log","id":"a","at":1,"doc":{"name":"Walk","minutes":20,"date":"2026-12-23"}},
        {"collection":"log","id":"b","at":2,"doc":{"name":"Read","minutes":10,"date":"2026-12-23"}},
        {"collection":"log","id":"c","at":3,"doc":{"name":"Rest","minutes":5,"date":"2026-12-22"}}
      ]}""")
    @Test fun resolvesTheSameBindingsAsTheWebRenderer(){
        val now=Calendar.getInstance().apply{set(2026,Calendar.DECEMBER,23,12,0)}.time
        val source=LocalWidgetModel.parse(payload(),"c1")!!
        val models=LocalWidgetModel.models(source,now)
        assertEquals("2",models[0].value);assertEquals("of 4",models[0].detail);assertEquals(0.5,models[0].progress!!,0.0)
        assertEquals("35",models[1].value);assertEquals(listOf("Rest","Read"),models[2].list)
        assertEquals(listOf(20.0,10.0,5.0),models[3].points)
        val tomorrow=Calendar.getInstance().apply{set(2026,Calendar.DECEMBER,24,12,0)}.time
        assertEquals("0",LocalWidgetModel.models(source,tomorrow)[0].value)
    }
    @Test fun missingOrUntrustedSourceNeverLooksLikeRealData(){
        assertNull(LocalWidgetModel.parse(payload(),"different"))
        val p=payload();p.getJSONObject("widget").getJSONObject("layout").put("version",2)
        assertNull(LocalWidgetModel.parse(p,"c1"))
        assertTrue(LocalWidgetModel.models(LocalWidgetModel.parse(payload(true),"c1")!!).all{it.missing})
    }
    @Test fun textBoundsCountUtf16Units(){
        val p=payload()
        val layout=p.getJSONObject("widget").getJSONObject("layout")
        layout.put("title","😀".repeat(32))
        val metric=layout.getJSONArray("blocks").getJSONObject(1)
        metric.put("label","😀".repeat(24)).put("suffix","😀".repeat(6)).put("value","😀".repeat(80))
        assertNotNull(LocalWidgetModel.parse(p,"c1"))
        for ((key,count) in listOf("label" to 24,"suffix" to 6,"value" to 80)){
            metric.put(key,"😀".repeat(count+1))
            assertNull(LocalWidgetModel.parse(p,"c1"))
            metric.put(key,"😀".repeat(count))
        }
        layout.put("title","😀".repeat(33))
        assertNull(LocalWidgetModel.parse(p,"c1"))
    }
    @Test fun allSizeClassesKeepCellsInsideTheirViewport(){
        for((size,count) in listOf("2x2" to 1,"4x2" to 2,"4x4" to 4)){
            val(w,h)=LocalWidgetModel.dimensions(size);val cells=LocalWidgetModel.cells(size,4)
            assertEquals(count,cells.size)
            cells.forEach{assertTrue(it.x>=0 && it.y>=0 && it.x+it.w<=w && it.y+it.h<=h)}
        }
    }
}
