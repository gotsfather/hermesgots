package dev.hermesgots

import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import java.util.concurrent.Executors

/**
 * The page's side of on-device transcription: which model this phone recommends and picked,
 * whether each is downloaded, and the two writes that download or delete one. Downloads run on a
 * single background thread so a second press cannot start another copy of the same model.
 */
@CapacitorPlugin(name = "LocalStt")
class LocalSttPlugin : Plugin() {
    private val worker = Executors.newSingleThreadExecutor()

    @PluginMethod
    fun state(call: PluginCall) {
        call.resolve(stateObject())
    }

    @PluginMethod
    fun download(call: PluginCall) {
        val id = call.getString("model").orEmpty()
        if (LocalSttModels.model(id) == null) {
            call.reject("Unknown transcription model.")
            return
        }
        worker.execute {
            LocalModelStore.download(context, id)
        }
        // The page polls `state` for progress; this call answers as soon as the work is queued.
        call.resolve()
    }

    @PluginMethod
    fun remove(call: PluginCall) {
        val id = call.getString("model").orEmpty()
        if (LocalSttModels.model(id) == null) {
            call.reject("Unknown transcription model.")
            return
        }
        LocalModelStore.remove(context, id)
        call.resolve()
    }

    @PluginMethod
    fun select(call: PluginCall) {
        val id = call.getString("model").orEmpty()
        if (LocalSttModels.model(id) == null) {
            call.reject("Unknown transcription model.")
            return
        }
        LocalModelStore.setSelected(context, id)
        call.resolve()
    }

    private fun stateObject(): JSObject {
        val state = LocalModelStore.state(context)
        val models = JSArray()
        for (one in state.models) {
            val item = JSObject().put("id", one.id).put("phase", one.phase)
            one.progress?.let { item.put("progress", it) }
            one.error?.let { item.put("error", it) }
            models.put(item)
        }
        return JSObject()
            .put("recommended", state.recommended)
            .put("selected", state.selected)
            .put("models", models)
    }
}
