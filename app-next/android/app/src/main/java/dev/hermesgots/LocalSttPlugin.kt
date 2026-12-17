package dev.hermesgots

import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import org.json.JSONObject

/**
 * The page's side of on-device transcription: which model this phone recommends and picked,
 * whether each is downloaded, and the writes that download, delete or choose one. A download runs
 * in a foreground service with an ongoing notification, progress and Cancel.
 */
@CapacitorPlugin(name = "LocalStt")
class LocalSttPlugin : Plugin() {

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
        if (LocalModelDownloadService.isBusy() ||
            LocalModelStore.state(context).models.any { it.phase == "downloading" }
        ) {
            call.reject("A model download is already running.")
            return
        }
        LocalModelDownloadService.start(context, id)
        // The page polls `state` for progress; the download answers in the notification.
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
        val model = LocalSttModels.model(id)
        if (model == null) {
            call.reject("Unknown transcription model.")
            return
        }
        if (model.kind != "speech") {
            call.reject("${model.title} is a cleanup model, not a transcription model.")
            return
        }
        if (!LocalModelStore.setSelected(context, id)) {
            call.reject("Download ${model.title} first.")
            return
        }
        call.resolve()
    }

    @PluginMethod
    fun setCleanup(call: PluginCall) {
        val mode = call.getString("mode").orEmpty()
        if (mode != "normal" && mode != "smart") {
            call.reject("Unknown cleanup mode.")
            return
        }
        if (!LocalModelStore.setCleanup(context, mode)) {
            call.reject("Download Smart first.")
            return
        }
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
            .put("selected", state.selected ?: JSONObject.NULL)
            .put("models", models)
            .put("cleanup", state.cleanup)
    }
}
