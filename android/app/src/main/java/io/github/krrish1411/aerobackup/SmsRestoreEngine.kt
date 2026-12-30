package io.github.krrish1411.aerobackup

import android.content.pm.PackageManager
import android.util.JsonReader
import rikka.shizuku.Shizuku
import java.io.File
import java.io.FileInputStream
import java.io.InputStreamReader

/**
 * Tier 2 SMS restorer powered by Shizuku `content insert`.
 * Deduplicates against existing `(address, date, type)` tuples before inserting missing messages.
 */
object SmsRestoreEngine {
    data class SmsRestoreResult(
        val supported: Boolean,
        val restored: Int,
        val skipped: Int,
        val reason: String? = null
    )

    private fun isShizukuGranted(): Boolean = try {
        Shizuku.pingBinder() &&
            !Shizuku.isPreV11() &&
            Shizuku.checkSelfPermission() == PackageManager.PERMISSION_GRANTED
    } catch (_: Throwable) {
        false
    }

    private fun runShizukuShell(command: Array<String>): Pair<Int, String> {
        return try {
            val method = Shizuku::class.java.getDeclaredMethod(
                "newProcess",
                Array<String>::class.java,
                Array<String>::class.java,
                String::class.java
            )
            method.isAccessible = true
            val process = method.invoke(null, command, null, null) as Process
            val output = process.inputStream.bufferedReader().readText()
            val code = process.waitFor()
            Pair(code, output)
        } catch (err: Throwable) {
            Pair(-1, err.message ?: "shizuku_failed")
        }
    }

    private fun shellQuote(raw: String): String = "'" + raw.replace("'", "'\\''") + "'"

    private fun loadExistingTuples(): HashSet<String> {
        val existing = HashSet<String>()
        val (code, output) = runShizukuShell(
            arrayOf("content", "query", "--uri", "content://sms", "--projection", "address:date:type")
        )
        if (code != 0) return existing
        val rowPrefix = Regex("""^Row:\s+\d+\s+""")
        for (line in output.lineSequence()) {
            val m = rowPrefix.find(line) ?: continue
            val content = line.substring(m.range.last + 1)
            val dateIdx = content.indexOf(", date=")
            val typeIdx = content.indexOf(", type=")
            if (dateIdx < 0 || typeIdx < 0 || typeIdx <= dateIdx) continue
            val addr = content.substringAfter("address=").substringBefore(", date=")
            val date = content.substring(dateIdx + ", date=".length, typeIdx)
            val type = content.substring(typeIdx + ", type=".length).trim()
            existing.add("$addr|$date|$type")
        }
        return existing
    }

    fun restore(smsJsonFile: File): SmsRestoreResult {
        if (!isShizukuGranted()) {
            return SmsRestoreResult(
                supported = false,
                restored = 0,
                skipped = 0,
                reason = "Shizuku required for SMS restore"
            )
        }
        if (!smsJsonFile.exists()) {
            return SmsRestoreResult(supported = true, restored = 0, skipped = 0)
        }

        val existing = loadExistingTuples()
        var restored = 0
        var skipped = 0

        JsonReader(InputStreamReader(FileInputStream(smsJsonFile), Charsets.UTF_8)).use { reader ->
            reader.beginArray()
            while (reader.hasNext()) {
                var address = ""
                var body = ""
                var date = 0L
                var type = 1
                var read = 1

                reader.beginObject()
                while (reader.hasNext()) {
                    when (reader.nextName()) {
                        "address" -> address = reader.nextString()
                        "body" -> body = reader.nextString()
                        "date" -> date = reader.nextLong()
                        "type" -> type = reader.nextInt()
                        "read" -> read = reader.nextInt()
                        else -> reader.skipValue()
                    }
                }
                reader.endObject()

                val key = "$address|$date|$type"
                if (address.isBlank() || existing.contains(key)) {
                    skipped += 1
                    continue
                }

                val cmd = buildString {
                    append("content insert --uri content://sms")
                    append(" --bind address:s:").append(shellQuote(address))
                    append(" --bind body:s:").append(shellQuote(body))
                    append(" --bind date:l:").append(date)
                    append(" --bind type:i:").append(type)
                    append(" --bind read:i:").append(read)
                }
                val (code, _) = runShizukuShell(arrayOf("sh", "-c", cmd))
                if (code == 0) {
                    existing.add(key)
                    restored += 1
                } else {
                    skipped += 1
                }
            }
            reader.endArray()
        }

        return SmsRestoreResult(supported = true, restored = restored, skipped = skipped)
    }
}
