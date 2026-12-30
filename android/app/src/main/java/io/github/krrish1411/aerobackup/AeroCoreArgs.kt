package io.github.krrish1411.aerobackup

import android.content.Context
import android.media.MediaScannerConnection
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import org.json.JSONObject
import java.io.File

/**
 * Helper utilities for `AeroCorePlugin` (passphrase injection & verified file deletion
 * with immediate MediaStore cache cleanup).
 */
object AeroCoreArgs {
    fun injectPassphrase(optionsJson: String, passphrase: String?): String =
        injectCreateOptions(optionsJson, passphrase, null, null)

    fun injectCreateOptions(
        optionsJson: String,
        passphrase: String?,
        baseArchivePath: String?,
        basePassphrase: String?
    ): String {
        if (passphrase.isNullOrEmpty() && baseArchivePath.isNullOrBlank()) return optionsJson
        return try {
            val obj = JSONObject(optionsJson)
            if (!passphrase.isNullOrEmpty()) obj.put("passphrase", passphrase)
            if (!baseArchivePath.isNullOrBlank()) {
                obj.put("base_archive_path", baseArchivePath)
                if (!basePassphrase.isNullOrBlank()) {
                    obj.put("base_passphrase", basePassphrase)
                }
            }
            obj.toString()
        } catch (_: Exception) {
            optionsJson
        }
    }

    fun deleteVerifiedPaths(context: Context, paths: JSArray): JSObject {
        var purgedCount = 0
        var reclaimedBytes = 0L
        val failed = JSArray()
        val deletedPaths = ArrayList<String>()
        val safeRoot = File("/storage/emulated/0").canonicalPath + File.separator

        for (i in 0 until paths.length()) {
            val p = paths.optString(i, "")
            if (p.isBlank()) continue
            val f = File(p)
            val canonical = try {
                f.canonicalPath
            } catch (_: Exception) {
                ""
            }
            if (!canonical.startsWith(safeRoot) || canonical.endsWith(".aerobackup", ignoreCase = true)) {
                failed.put(p)
                continue
            }
            val len = if (f.exists()) f.length() else 0L
            if (f.exists() && f.delete()) {
                purgedCount += 1
                reclaimedBytes += len
                deletedPaths.add(canonical)
            } else {
                failed.put(p)
            }
        }

        if (deletedPaths.isNotEmpty()) {
            MediaScannerConnection.scanFile(context, deletedPaths.toTypedArray(), null, null)
        }

        return JSObject().apply {
            put("purgedCount", purgedCount)
            put("reclaimedBytes", reclaimedBytes)
            put("failedPaths", failed)
        }
    }
}
