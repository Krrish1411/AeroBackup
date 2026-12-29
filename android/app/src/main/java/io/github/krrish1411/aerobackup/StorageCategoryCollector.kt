package io.github.krrish1411.aerobackup

import android.os.Environment
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/**
 * Zero-copy file enumerator for media, document, voice recording, and custom storage categories.
 * Returns direct `source_path` + `archive_path` descriptors without copying into cache.
 */
object StorageCategoryCollector {

    private val IMAGE_EXTS = setOf("jpg", "jpeg", "png", "webp", "heic", "heif", "gif", "dng")
    private val VIDEO_EXTS = setOf("mp4", "mkv", "mov", "avi", "webm", "3gp")
    private val AUDIO_EXTS = setOf("m4a", "mp3", "wav", "ogg", "opus", "aac", "amr", "3gp", "flac")
    private val RECORDING_DIRS = listOf(
        "Recordings",
        "Music/Recordings",
        "Sounds",
        "MIUI/sound_recorder",
        "Voice Recorder",
        "CallRecordings"
    )
    private val WHATSAPP_DIRS = listOf(
        "Android/media/com.whatsapp/WhatsApp",
        "Android/media/com.whatsapp.w4b/WhatsApp Business",
        "WhatsApp"
    )
    private val WHATSAPP_SKIP_DIRS = setOf(".Thumbs", ".Trash", ".Links", ".Shared")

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
            "recordings" -> {
                for (sub in RECORDING_DIRS) {
                    val dir = File(root, sub)
                    if (!dir.exists() || !dir.isDirectory) continue
                    dir.walkTopDown()
                        .onEnter { d -> !d.name.startsWith(".") }
                        .filter { f -> f.isFile && f.canRead() && AUDIO_EXTS.contains(f.extension.lowercase()) }
                        .forEach { file ->
                            val rel = file.relativeTo(root).path.replace('\\', '/')
                            out.put(JSONObject().apply {
                                put("source_path", file.absolutePath)
                                put("archive_path", "recordings/$rel")
                                put("category", "recordings")
                            })
                        }
                }
            }
            "whatsapp" -> {
                val seenCanonical = HashSet<String>()
                for (sub in WHATSAPP_DIRS) {
                    val dir = File(root, sub)
                    if (!dir.exists() || !dir.isDirectory) continue
                    val canonical = try {
                        dir.canonicalPath
                    } catch (_: Exception) {
                        continue
                    }
                    if (!seenCanonical.add(canonical)) continue
                    dir.walkTopDown()
                        .onEnter { d -> !WHATSAPP_SKIP_DIRS.contains(d.name) }
                        .filter { f -> f.isFile && f.canRead() }
                        .forEach { file ->
                            val rel = file.relativeTo(root).path.replace('\\', '/')
                            out.put(JSONObject().apply {
                                put("source_path", file.absolutePath)
                                put("archive_path", "whatsapp/$rel")
                                put("category", "whatsapp")
                            })
                        }
                }
            }
        }
    }

    fun collectCustomFolders(folderPaths: List<String>, out: JSONArray) {
        val root = Environment.getExternalStorageDirectory()
        val canonicalRoot = root.canonicalPath + File.separator
        val selfBackupDir = File(root, "AeroBackup").canonicalPath

        for (rawPath in folderPaths) {
            if (rawPath.isBlank()) continue
            val dir = File(rawPath)
            val canonicalDir = try {
                dir.canonicalPath
            } catch (_: Exception) {
                continue
            }
            if (!canonicalDir.startsWith(canonicalRoot) || !dir.exists() || !dir.isDirectory) continue
            if (canonicalDir == selfBackupDir || canonicalDir.startsWith(selfBackupDir + File.separator)) {
                continue
            }
            dir.walkTopDown()
                .onEnter { d -> !d.name.startsWith(".") && d.canonicalPath != selfBackupDir }
                .filter { f -> f.isFile && f.canRead() }
                .forEach { file ->
                    val rel = file.relativeTo(root).path.replace('\\', '/')
                    out.put(JSONObject().apply {
                        put("source_path", file.absolutePath)
                        put("archive_path", "custom/$rel")
                        put("category", "custom_folders")
                    })
                }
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
                val rel = file.relativeTo(dir).path.replace('\\', '/')
                out.put(JSONObject().apply {
                    put("source_path", file.absolutePath)
                    put("archive_path", "$category/$dirName/$rel")
                    put("category", category)
                })
            }
    }
}
