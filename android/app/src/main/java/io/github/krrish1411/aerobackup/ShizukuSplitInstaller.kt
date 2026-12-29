package io.github.krrish1411.aerobackup

import java.io.File

/**
 * Tier 2 silent atomic Split-APK installer via Shizuku (`pm install-create/write/commit`).
 */
object ShizukuSplitInstaller {
    private val SESSION_ID_REGEX = Regex("""\[(\d+)]""")

    fun installBundleSilent(
        apkFiles: List<File>,
        runShell: (Array<String>) -> Pair<Int, String>
    ): Boolean {
        if (apkFiles.isEmpty()) return false
        if (apkFiles.size == 1) {
            val (code, _) = runShell(arrayOf("pm", "install", "-r", apkFiles[0].absolutePath))
            return code == 0
        }

        val totalBytes = apkFiles.sumOf { it.length() }
        val (createCode, createOut) = runShell(
            arrayOf("pm", "install-create", "-r", "-S", totalBytes.toString())
        )
        if (createCode != 0) return false
        val sessionId = SESSION_ID_REGEX.find(createOut)?.groupValues?.getOrNull(1) ?: return false

        for ((idx, file) in apkFiles.withIndex()) {
            val safeName = file.name.replace(Regex("[^a-zA-Z0-9._-]"), "_").ifBlank { "split_$idx.apk" }
            val (writeCode, _) = runShell(
                arrayOf(
                    "sh",
                    "-c",
                    """pm install-write -S "$1" "$2" "$3" "$4"""",
                    "_",
                    file.length().toString(),
                    sessionId,
                    safeName,
                    file.absolutePath
                )
            )
            if (writeCode != 0) {
                runShell(arrayOf("pm", "install-abandon", sessionId))
                return false
            }
        }

        val (commitCode, _) = runShell(arrayOf("pm", "install-commit", sessionId))
        return commitCode == 0
    }
}
