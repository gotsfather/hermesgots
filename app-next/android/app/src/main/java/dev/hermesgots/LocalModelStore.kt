package dev.hermesgots

import android.app.ActivityManager
import android.content.Context
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.ConcurrentHashMap

/**
 * The phone's copy of the Fluid Speech Pro files: downloads them from the model repository into
 * app-private storage, checks each file's byte count and SHA-256 before it is kept, and answers
 * which models are downloaded or on their way. The APK carries no model weights.
 */
object LocalModelStore {
    private const val DIR = "local-stt"
    private const val VERIFIED = ".verified"

    private val progress = ConcurrentHashMap<String, Int>()
    private val failures = ConcurrentHashMap<String, String>()
    private val locks = ConcurrentHashMap<String, Any>()
    private val cancelled = ConcurrentHashMap.newKeySet<String>()
    private val active = ConcurrentHashMap<String, HttpURLConnection>()

    fun totalMemoryBytes(context: Context): Long {
        val manager = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
        val info = ActivityManager.MemoryInfo()
        manager.getMemoryInfo(info)
        return info.totalMem
    }

    fun recommended(context: Context): String = LocalSttModels.recommendedId(totalMemoryBytes(context))

    fun selected(context: Context): String {
        val saved = BubbleConfig.localModel(context)
        return LocalSttModels.model(saved)?.id ?: recommended(context)
    }

    fun setSelected(context: Context, id: String) {
        if (LocalSttModels.model(id) != null) BubbleConfig.setLocalModel(context, id)
    }

    fun dir(context: Context, id: String): File =
        File(File(context.filesDir, DIR), id)

    /** Whether every file is present at its stated size and the set was fully verified. */
    fun isReady(context: Context, id: String): Boolean {
        val model = LocalSttModels.model(id) ?: return false
        val folder = dir(context, id)
        if (!File(folder, VERIFIED).isFile) return false
        return model.files.all { File(folder, it.name).let { file -> file.isFile && file.length() == it.bytes } }
    }

    fun status(context: Context, id: String): LocalSttModels.ModelStatus {
        return when {
            isReady(context, id) -> LocalSttModels.ModelStatus(id, "ready")
            failures[id] != null -> LocalSttModels.ModelStatus(id, "error", error = failures[id])
            progress.containsKey(id) -> LocalSttModels.ModelStatus(id, "downloading", progress[id])
            else -> LocalSttModels.ModelStatus(id, "missing")
        }
    }

    fun state(context: Context): LocalSttModels.ModelsState {
        val recommended = recommended(context)
        val selected = selected(context)
        return LocalSttModels.ModelsState(
            recommended = recommended,
            selected = selected,
            models = LocalSttModels.MODELS.map { status(context, it.id) },
        )
    }

    /** Deletes a model's files, stopping a download that is still in flight instead of waiting it out. */
    fun remove(context: Context, id: String) {
        if (LocalSttModels.model(id) == null) return
        cancelled.add(id)
        active[id]?.let { runCatching { it.disconnect() } }
        val lock = locks.computeIfAbsent(id) { Any() }
        synchronized(lock) {
            cancelled.remove(id)
            active.remove(id)
            progress.remove(id)
            failures.remove(id)
            dir(context, id).deleteRecursively()
        }
    }

    /**
     * Downloads and verifies every file of a model. Runs on the caller's thread; a second call for
     * the same model returns at once because the first already holds the model's lock.
     */
    fun download(context: Context, id: String, onProgress: ((Int) -> Unit)? = null) {
        val model = LocalSttModels.model(id) ?: return
        val lock = locks.computeIfAbsent(id) { Any() }
        synchronized(lock) {
            if (isReady(context, id)) return
            cancelled.remove(id)
            failures.remove(id)
            progress[id] = 0
            onProgress?.invoke(0)
            val folder = dir(context, id)
            if (!folder.exists() && !folder.mkdirs()) {
                fail(id, "Couldn't create the model folder.")
                return
            }
            val total = LocalSttModels.totalBytes(model)
            var completed = 0L
            try {
                for (file in model.files) {
                    val target = File(folder, file.name)
                    if (valid(target, file)) {
                        completed += file.bytes
                        report(id, completed, total, onProgress)
                        continue
                    }
                    if (target.exists()) target.delete()
                    val part = File(folder, "${file.name}.part")
                    if (part.exists()) part.delete()
                    copyChunked(id, file, part, completed, total, onProgress)
                    if (!valid(part, file)) {
                        part.delete()
                        throw IOException("${file.name} didn't match its checksum.")
                    }
                    if (!part.renameTo(target)) {
                        part.delete()
                        throw IOException("Couldn't keep ${file.name}.")
                    }
                    completed += file.bytes
                    report(id, completed, total, onProgress)
                }
                File(folder, VERIFIED).writeText("${model.id}\n")
                progress.remove(id)
                onProgress?.invoke(100)
            } catch (error: Exception) {
                progress.remove(id)
                if (!cancelled.contains(id)) fail(id, error.message ?: "The download didn't finish.")
            }
        }
    }

    private fun report(id: String, done: Long, total: Long, onProgress: ((Int) -> Unit)?) {
        val percent = if (total <= 0) 0 else ((done * 100) / total).toInt().coerceIn(0, 100)
        progress[id] = percent
        onProgress?.invoke(percent)
    }

    private fun fail(id: String, message: String) {
        progress.remove(id)
        failures[id] = message
    }

    private fun valid(file: File, expected: LocalSttModels.SttFile): Boolean {
        if (!file.isFile || file.length() != expected.bytes) return false
        return sha256(file) == expected.sha256
    }

    private fun copyChunked(
        id: String,
        file: LocalSttModels.SttFile,
        part: File,
        base: Long,
        total: Long,
        onProgress: ((Int) -> Unit)?,
    ) {
        val connection = URL(LocalSttModels.url(file)).openConnection() as HttpURLConnection
        connection.connectTimeout = 30_000
        connection.readTimeout = 60_000
        connection.instanceFollowRedirects = true
        connection.setRequestProperty("User-Agent", "Gots-Android")
        active[id] = connection
        val digest = MessageDigest.getInstance("SHA-256")
        try {
            if (cancelled.contains(id)) throw IOException("Download cancelled.")
            val code = connection.responseCode
            if (code !in 200..299) throw IOException("The model server answered $code.")
            val buffer = ByteArray(64 * 1024)
            var written = 0L
            var lastPercent = -1
            connection.inputStream.use { input ->
                FileOutputStream(part).use { output ->
                    while (true) {
                        if (cancelled.contains(id)) throw IOException("Download cancelled.")
                        val read = input.read(buffer)
                        if (read < 0) break
                        output.write(buffer, 0, read)
                        digest.update(buffer, 0, read)
                        written += read
                        val percent = ((base + written) * 100 / total.coerceAtLeast(1)).toInt()
                        if (percent != lastPercent) {
                            lastPercent = percent
                            progress[id] = percent
                            onProgress?.invoke(percent)
                        }
                    }
                }
            }
            if (written != file.bytes) {
                throw IOException("${file.name} was ${written} bytes, expected ${file.bytes}.")
            }
            val got = digest.digest().joinToString("") { "%02x".format(it) }
            if (got != file.sha256) throw IOException("${file.name} didn't match its checksum.")
        } finally {
            active.remove(id, connection)
            runCatching { connection.disconnect() }
        }
    }

    private fun sha256(file: File): String {
        val digest = MessageDigest.getInstance("SHA-256")
        file.inputStream().use { input ->
            val buffer = ByteArray(64 * 1024)
            while (true) {
                val read = input.read(buffer)
                if (read < 0) break
                digest.update(buffer, 0, read)
            }
        }
        return digest.digest().joinToString("") { "%02x".format(it) }
    }
}
