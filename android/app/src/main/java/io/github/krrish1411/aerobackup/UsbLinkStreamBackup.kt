package io.github.krrish1411.aerobackup

import android.content.Context
import org.json.JSONArray
import java.io.BufferedOutputStream
import java.io.File
import java.io.FileInputStream
import java.io.OutputStream
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.zip.Deflater
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

/**
 * Streams selected phone categories directly over HTTP/1.1 chunked encoding into a PC browser
 * `.zip` download using ~0 MB of phone storage (only tiny metadata JSON/VCF staged briefly).
 */
object UsbLinkStreamBackup {
    private const val IO_BUF = 64 * 1024
    private val ALLOWED = setOf(
        "photos",
        "videos",
        "docs",
        "downloads",
        "recordings",
        "whatsapp",
        "custom_folders",
        "calls",
        "contacts",
        "calendar",
        "apks"
    )

    fun streamBackupZip(
        context: Context,
        output: BufferedOutputStream,
        categoriesCsv: String,
        customFolders: List<String> = emptyList()
    ) {
        val requested = categoriesCsv
            .split(",")
            .map { it.trim().lowercase(Locale.US) }
            .filter { it in ALLOWED }
            .toSet()
            .ifEmpty { ALLOWED }

        val dateStr = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
        val zipName = "AeroBackup_DirectPC_$dateStr.zip"
        val head = "HTTP/1.1 200 OK\r\n" +
            "Content-Type: application/zip\r\n" +
            "Content-Disposition: attachment; filename=\"$zipName\"\r\n" +
            "Transfer-Encoding: chunked\r\n" +
            "Connection: close\r\n\r\n"
        output.write(head.toByteArray(Charsets.US_ASCII))
        output.flush()

        val tempDir = File(context.cacheDir, "usb_stream_${System.currentTimeMillis()}").apply { mkdirs() }
        val chunked = ChunkedOutputStream(output)
        try {
            val entries = JSONArray()
            if ("calls" in requested) {
                val out = File(tempDir, "call_logs.json")
                if (SmsCallCollector.exportCallLogsToJson(context, out) > 0) {
                    entries.put(org.json.JSONObject().apply {
                        put("source_path", out.absolutePath)
                        put("archive_path", "meta/call_logs.json")
                    })
                }
            }
            if ("contacts" in requested) {
                val outJson = File(tempDir, "contacts.json")
                val outVcf = File(tempDir, "contacts.vcf")
                if (ContactsApkCollector.exportContacts(context, outJson, outVcf) > 0) {
                    entries.put(org.json.JSONObject().apply {
                        put("source_path", outJson.absolutePath)
                        put("archive_path", "meta/contacts.json")
                    })
                    entries.put(org.json.JSONObject().apply {
                        put("source_path", outVcf.absolutePath)
                        put("archive_path", "meta/contacts.vcf")
                    })
                }
            }
            if ("calendar" in requested) {
                val outCal = File(tempDir, "calendar_events.json")
                if (CalendarCollector.exportCalendarEventsToJson(context, outCal) > 0) {
                    entries.put(org.json.JSONObject().apply {
                        put("source_path", outCal.absolutePath)
                        put("archive_path", "meta/calendar_events.json")
                    })
                }
            }
            if ("apks" in requested) {
                val bp = File(tempDir, "app_blueprints.json")
                val apkEntries = ContactsApkCollector.collectInstalledUserApps(context, bp, true)
                for (i in 0 until apkEntries.length()) {
                    entries.put(apkEntries.getJSONObject(i))
                }
            }
            for (mediaCat in listOf("photos", "videos", "docs", "downloads", "recordings", "whatsapp")) {
                if (mediaCat in requested) {
                    StorageCategoryCollector.collectCategoryFiles(mediaCat, entries)
                }
            }
            if (("custom_folders" in requested || customFolders.isNotEmpty()) && customFolders.isNotEmpty()) {
                StorageCategoryCollector.collectCustomFolders(customFolders, entries)
            }

            val seen = HashSet<String>()
            val buf = ByteArray(IO_BUF)
            ZipOutputStream(BufferedOutputStream(chunked, IO_BUF)).use { zos ->
                zos.setLevel(Deflater.BEST_SPEED)
                for (i in 0 until entries.length()) {
                    val obj = entries.optJSONObject(i) ?: continue
                    val srcPath = obj.optString("source_path", "")
                    val rawArc = obj.optString("archive_path", "").replace('\\', '/').trimStart('/')
                    if (srcPath.isBlank() || rawArc.isBlank() || !seen.add(rawArc)) continue
                    val file = File(srcPath)
                    if (!file.exists() || !file.isFile || !file.canRead()) continue
                    try {
                        val zipEntry = ZipEntry(rawArc).apply { time = file.lastModified() }
                        zos.putNextEntry(zipEntry)
                        FileInputStream(file).use { fis ->
                            while (true) {
                                val read = fis.read(buf)
                                if (read <= 0) break
                                zos.write(buf, 0, read)
                            }
                        }
                        zos.closeEntry()
                    } catch (_: Exception) {
                        // Skip unreadable files so the stream keeps going cleanly.
                    }
                }
                zos.finish()
            }
            chunked.finish()
        } finally {
            tempDir.deleteRecursively()
        }
    }

    private class ChunkedOutputStream(private val target: OutputStream) : OutputStream() {
        private val single = ByteArray(1)

        override fun write(b: Int) {
            single[0] = b.toByte()
            write(single, 0, 1)
        }

        override fun write(b: ByteArray, off: Int, len: Int) {
            if (len <= 0) return
            val sizeLine = "${Integer.toHexString(len)}\r\n".toByteArray(Charsets.US_ASCII)
            target.write(sizeLine)
            target.write(b, off, len)
            target.write(CRLF)
        }

        override fun flush() {
            target.flush()
        }

        fun finish() {
            target.write(ZERO_CHUNK)
            target.flush()
        }

        companion object {
            private val CRLF = "\r\n".toByteArray(Charsets.US_ASCII)
            private val ZERO_CHUNK = "0\r\n\r\n".toByteArray(Charsets.US_ASCII)
        }
    }
}
