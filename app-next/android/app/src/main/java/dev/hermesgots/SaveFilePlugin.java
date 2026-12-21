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
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Saves a file where the reader chooses: the page hands over a file's name, its type and either
 * its web address or its bytes, and Android's own save picker (Storage Access Framework) asks where
 * they go. A file with an address streams straight from the host into the chosen document, so the
 * page never holds a large clip in memory; bytes already in the page cross as base64. The plugin
 * answers whether the reader saved or cancelled.
 */
@CapacitorPlugin(name = "SaveFile")
public class SaveFilePlugin extends Plugin {

    private static final int SAVE_TIMEOUT_MS = 15_000;

    @PluginMethod
    public void save(PluginCall call) {
        String url = call.getString("url");
        boolean fromUrl = url != null && !url.isEmpty();
        String data = call.getString("dataBase64");
        if (!fromUrl && (data == null || data.isEmpty())) {
            call.reject("No file");
            return;
        }
        if (fromUrl && !isWebAddress(url)) {
            call.reject("Only an http or https address can be saved");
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

    private static boolean isWebAddress(String url) {
        return url.regionMatches(true, 0, "https://", 0, 8)
            || url.regionMatches(true, 0, "http://", 0, 7);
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
        String remoteUrl = call.getString("url");
        boolean fromUrl = remoteUrl != null && !remoteUrl.isEmpty();
        String bytes = call.getString("dataBase64");
        if (uri == null || (!fromUrl && (bytes == null || bytes.isEmpty()))) {
            call.reject("No place chosen");
            return;
        }
        new Thread(() -> write(call, uri, fromUrl ? remoteUrl : null, bytes)).start();
    }

    private void write(PluginCall call, Uri uri, String remoteUrl, String bytes) {
        HttpURLConnection connection = null;
        try {
            InputStream source = null;
            if (remoteUrl != null) {
                connection = (HttpURLConnection) new URL(remoteUrl).openConnection();
                connection.setConnectTimeout(SAVE_TIMEOUT_MS);
                connection.setReadTimeout(SAVE_TIMEOUT_MS);
                int status = connection.getResponseCode();
                if (status < 200 || status >= 300) {
                    throw new IOException("The host refused the file (" + status + ")");
                }
                source = connection.getInputStream();
            }
            try (OutputStream out = getContext().getContentResolver().openOutputStream(uri, "wt")) {
                if (out == null) throw new IllegalStateException("No stream for the chosen file");
                if (source != null) {
                    copy(source, out);
                } else {
                    out.write(Base64.decode(bytes, Base64.DEFAULT));
                }
                out.flush();
            } finally {
                if (source != null) source.close();
            }
            JSObject answer = new JSObject();
            answer.put("saved", true);
            call.resolve(answer);
        } catch (Exception error) {
            Logger.error("SaveFile", "Couldn't save the file", error);
            call.reject("Couldn't save the file");
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private static void copy(InputStream source, OutputStream out) throws IOException {
        byte[] buffer = new byte[16 * 1024];
        int read;
        while ((read = source.read(buffer)) != -1) out.write(buffer, 0, read);
    }
}
