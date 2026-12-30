package io.github.krrish1411.aerobackup

import android.content.Context
import android.net.Uri
import java.io.File
import java.io.FileOutputStream

/**
 * Manages temporary copies of externally picked `.aerobackup` archives in `cacheDir/picked`.
 */
object PickedArchiveCache {
    private const val MAX_AGE_MS = 60 * 60 * 1000L // 1 hour
    private const val PROGRESS_STEP_BYTES = 4L * 1024L * 1024L
    private val ABK1_MAGIC = byteArrayOf(0x41, 0x42, 0x4B, 0x31)

    fun dir(context: Context): File = File(context.cacheDir, "picked")

    fun pruneAll(context: Context) {
        val pickedDir = dir(context)
        if (!pickedDir.exists()) return
        pickedDir.listFiles()?.forEach { f ->
            try {
                if (f.isFile) f.delete() else f.deleteRecursively()
            } catch (_: Exception) {
                // Ignore best-effort cleanup errors.
            }
        }
    }

    fun pruneOlderThanOneHour(context: Context) {
        val pickedDir = dir(context)
        if (!pickedDir.exists()) return
        val cutoff = System.currentTimeMillis() - MAX_AGE_MS
        pickedDir.listFiles()?.forEach { f ->
            if (f.lastModified() < cutoff) {
                try {
                    if (f.isFile) f.delete() else f.deleteRecursively()
                } catch (_: Exception) {
                    // Ignore best-effort cleanup errors.
                }
            }
        }
    }

    /**
     * Validates `ABK1` magic bytes and streams the picked archive into `cacheDir/picked`,
     * invoking `onProgress(copiedBytes, totalBytes)` every 4 MB. Returns destination file or error string.
     */
    fun copyExternalArchive(
        context: Context,
        uri: Uri,
        safeName: String,
        totalBytes: Long,
        onProgress: (Long, Long) -> Unit
    ): Pair<File?, String?> {
        pruneAll(context)
        val dest = File(dir(context).apply { mkdirs() }, safeName)
        return try {
            val input = context.contentResolver.openInputStream(uri)
                ?: return Pair(null, "Could not open selected archive file")
            input.use { stream ->
                val magic = ByteArray(4)
                if (stream.read(magic) != 4 || !magic.contentEquals(ABK1_MAGIC)) {
                    return Pair(null, "Selected file is not a valid ABK1 .aerobackup archive")
                }
                FileOutputStream(dest).use { out ->
                    out.write(magic)
                    var copied = 4L
                    var lastEmit = 0L
                    val buf = ByteArray(64 * 1024)
                    while (true) {
                        val n = stream.read(buf)
                        if (n <= 0) break
                        out.write(buf, 0, n)
                        copied += n
                        if (copied - lastEmit >= PROGRESS_STEP_BYTES) {
                            lastEmit = copied
                            onProgress(copied, totalBytes)
                        }
                    }
                    onProgress(copied, totalBytes)
                }
            }
            Pair(dest, null)
        } catch (err: Exception) {
            dest.delete()
            Pair(null, "Failed to import archive: ${err.message}")
        }
    }
}
