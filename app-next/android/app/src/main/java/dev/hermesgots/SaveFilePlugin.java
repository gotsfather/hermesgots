package dev.hermesgots;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Logger;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.OutputStream;

/**
 * Saves a file where the reader chooses: the page hands over the bytes, the file's name and its
 * type, and Android's own save picker (Storage Access Framework) asks where they go. The plugin
 * writes the bytes to the chosen document and answers whether the reader saved or cancelled.
 */
@CapacitorPlugin(name = "SaveFile")
public class SaveFilePlugin extends Plugin {

    @PluginMethod
    public void save(PluginCall call) {
        String data = call.getString("dataBase64");
        if (data == null || data.isEmpty()) {
            call.reject("No file");
            return;
        }
        String name = call.getString("name");
        // Only the leaf: the name comes from the page and goes on disk.
        name = name == null ? "" : new File(name).getName();
        if (name.isEmpty()) name = "file";
        String type = call.getString("type");
        String mime = type == null || type.isEmpty() ? "application/octet-stream" : type;

        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(mime);
        intent.putExtra(Intent.EXTRA_TITLE, name);
        startActivityForResult(call, intent, "saveTo");
    }

    @ActivityCallback
    private void saveTo(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK) {
            JSObject answer = new JSObject();
            answer.put("saved", false);
            call.resolve(answer);
            return;
        }
        Intent data = result.getData();
        Uri uri = data == null ? null : data.getData();
        String bytes = call.getString("dataBase64");
        if (uri == null || bytes == null || bytes.isEmpty()) {
            call.reject("No place chosen");
            return;
        }
        new Thread(() -> {
            try (OutputStream out = getContext().getContentResolver().openOutputStream(uri, "wt")) {
                if (out == null) throw new IllegalStateException("No stream for the chosen file");
                out.write(Base64.decode(bytes, Base64.DEFAULT));
                out.flush();
                JSObject answer = new JSObject();
                answer.put("saved", true);
                call.resolve(answer);
            } catch (Exception error) {
                Logger.error("SaveFile", "Couldn't save the file", error);
                call.reject("Couldn't save the file");
            }
        }).start();
    }
}
