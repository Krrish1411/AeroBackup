package io.github.krrish1411.aerobackup

import android.content.Context
import android.media.MediaScannerConnection
import android.os.Environment
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream

/**
 * Moves extracted archive media/files back into their original `/storage/emulated/0/...` folders,
 * preserving timestamps (`mtime`) and syncing Android's Gallery via `MediaScannerConnection`.
 */
object MediaInPlaceRestorer {
    data class MediaRestoreStats(val restored: Int, val skipped: Int, val scanned: Int)

    private val MEDIA_PREFIXES = listOf(
        "photos/",
        "videos/",
        "docs/",
        "downloads/",
        "recordings/",
        "custom/",
        "whatsapp/"
    )

    private fun resolveTarget(storageRoot: File, archivePath: String): File? {
        val normalized = archivePath.replace('\\', '/').trimStart('/')
        val prefix = MEDIA_PREFIXES.firstOrNull { normalized.startsWith(it) } ?: return null
        val rel = normalized.removePrefix(prefix)
        if (rel.isBlank()) return null
        val target = File(storageRoot, rel)
        val safeRoot = storageRoot.canonicalPath + File.separator
        val canonicalTarget = try {
            target.canonicalPath
        } catch (_: Exception) {
            return null
        }
        return if (canonicalTarget.startsWith(safeRoot)) target else null
    }

    private fun uniqueRenameTarget(target: File): File {
        val parent = target.parentFile ?: return target
        val name = target.name
        val dot = name.lastIndexOf('.')
        val stem = if (dot > 0) name.substring(0, dot) else name
        val ext = if (dot > 0) name.substring(dot) else ""
        var counter = 1
        while (true) {
            val candidate = File(parent, "$stem ($counter)$ext")
            if (!candidate.exists()) return candidate
            counter += 1
        }
    }

    private fun moveFile(src: File, dest: File): Boolean {
        if (dest.exists()) dest.delete()
        if (src.renameTo(dest)) return true
        return try {
            FileInputStream(src).use { input ->
                FileOutputStream(dest).use { output ->
                    val buf = ByteArray(64 * 1024)
                    while (true) {
                        val read = input.read(buf)
                        if (read <= 0) break
                        output.write(buf, 0, read)
                    }
                }
            }
            src.delete()
            true
        } catch (_: Exception) {
            false
        }
    }

    fun restoreExtractedMediaInPlace(
        context: Context,
        stagingDir: File,
        archivePaths: List<String>,
        mtimeMap: Map<String, Long>,
        conflictPolicy: String
    ): MediaRestoreStats {
        val storageRoot = Environment.getExternalStorageDirectory()
        val policy = conflictPolicy.lowercase()
        var restored = 0
        var skipped = 0
        val toScan = ArrayList<String>()

        for (archivePath in archivePaths) {
            val normalized = archivePath.replace('\\', '/').trimStart('/')
            val src = File(stagingDir, normalized)
            if (!src.exists() || !src.isFile) continue
            val initialTarget = resolveTarget(storageRoot, normalized) ?: continue
            initialTarget.parentFile?.mkdirs()

            val finalTarget = when {
                !initialTarget.exists() -> initialTarget
                policy == "overwrite" -> initialTarget
                policy == "rename" -> uniqueRenameTarget(initialTarget)
                else -> {
                    if (initialTarget.length() == src.length()) {
                        skipped += 1
                        continue
                    }
                    uniqueRenameTarget(initialTarget)
                }
            }

            if (moveFile(src, finalTarget)) {
                val mtime = mtimeMap[archivePath] ?: mtimeMap[normalized] ?: 0L
                if (mtime > 0L) {
                    finalTarget.setLastModified(mtime)
                }
                toScan.add(finalTarget.absolutePath)
                restored += 1
            } else {
                skipped += 1
            }
        }

        if (toScan.isNotEmpty()) {
            MediaScannerConnection.scanFile(context, toScan.toTypedArray(), null, null)
        }
        return MediaRestoreStats(restored, skipped, toScan.size)
    }
}
