package io.github.krrish1411.aerobackup

import android.os.Environment
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/**
 * Zero-copy file enumerator for media and document storage categories.
 * Returns direct `source_path` + `archive_path` descriptors without copying into cache.
 */
object StorageCategoryCollector {

    private val IMAGE_EXTS = setOf("jpg", "jpeg", "png", "webp", "heic", "heif", "gif", "dng")
    private val VIDEO_EXTS = setOf("mp4", "mkv", "mov", "avi", "webm", "3gp")

    fun collectCategoryFiles(category: String, out: JSONArray) {
        val root = Environment.getExternalStorageDirectory()
        when (category) {
            "photos" -> {
                walkFiltered(File(root, "DCIM"), "photos", IMAGE_EXTS, out)
                walkFiltered(File(root, "Pictures"), "photos", IMAGE_EXTS, out)
            }
            "videos" -> {
                walkFiltered(File(root, "Movies"), "videos", VIDEO_EXTS, out)
                walkFiltered(File(root, "DCIM"), "videos", VIDEO_EXTS, out)
            }
            "docs" -> walkFiltered(File(root, "Documents"), "docs", null, out)
            "downloads" -> walkFiltered(File(root, "Download"), "downloads", null, out)
        }
    }

    private fun walkFiltered(
        dir: File,
        category: String,
        allowedExts: Set<String>?,
        out: JSONArray
    ) {
        if (!dir.exists() || !dir.isDirectory) return
        val dirName = dir.name
        dir.walkTopDown()
            .onEnter { d -> !d.name.startsWith(".") }
            .filter { f -> f.isFile && f.canRead() }
            .forEach { file ->
                if (allowedExts != null) {
                    val ext = file.extension.lowercase()
                    if (!allowedExts.contains(ext)) return@forEach
                }
                val rel = file.relativeTo(dir).path
                out.put(JSONObject().apply {
                    put("source_path", file.absolutePath)
                    put("archive_path", "$category/$dirName/$rel")
                    put("category", category)
                })
            }
    }
}
