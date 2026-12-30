package io.github.krrish1411.aerobackup

import android.util.JsonWriter
import java.io.File
import java.io.FileOutputStream
import java.io.OutputStreamWriter

/**
 * Parses `content query --uri content://sms --projection _id:address:date:type:read:thread_id:body`
 * output (via Shizuku Tier 2) into streaming JSON. `body` is placed LAST so commas/keywords inside
 * message bodies never corrupt field parsing.
 */
object ShizukuSmsCollector {
    private val ROW_PREFIX = Regex("""^Row:\s+\d+\s+""")
    private val PREFIX_KEYS = listOf("_id", "address", "date", "type", "read", "thread_id")

    private fun parseRow(content: String): MutableMap<String, String> {
        val map = mutableMapOf(
            "address" to "",
            "body" to "",
            "date" to "0",
            "type" to "0",
            "read" to "1",
            "thread_id" to "0"
        )
        val bodyIdx = content.indexOf(", body=")
        val head = if (bodyIdx >= 0) content.substring(0, bodyIdx) else content
        if (bodyIdx >= 0) {
            val rawBody = content.substring(bodyIdx + ", body=".length)
            map["body"] = if (rawBody == "NULL") "" else rawBody
        }

        val positions = ArrayList<Triple<String, Int, Int>>()
        var searchFrom = 0
        for (key in PREFIX_KEYS) {
            val token = if (positions.isEmpty()) "$key=" else ", $key="
            val idx = head.indexOf(token, searchFrom)
            if (idx >= 0) {
                positions.add(Triple(key, idx, idx + token.length))
                searchFrom = idx + token.length
            }
        }
        for (i in positions.indices) {
            val (key, _, valueStart) = positions[i]
            val valueEnd = if (i + 1 < positions.size) positions[i + 1].second else head.length
            if (valueEnd >= valueStart) {
                val raw = head.substring(valueStart, valueEnd)
                map[key] = if (raw == "NULL") "" else raw
            }
        }
        return map
    }

    private fun writeRecord(writer: JsonWriter, row: Map<String, String>) {
        writer.beginObject()
        writer.name("address").value(row["address"] ?: "")
        writer.name("body").value(row["body"] ?: "")
        writer.name("date").value(row["date"]?.toLongOrNull() ?: 0L)
        writer.name("type").value(row["type"]?.toIntOrNull() ?: 0)
        writer.name("read").value(row["read"]?.toIntOrNull() ?: 1)
        writer.name("threadId").value(row["thread_id"]?.toLongOrNull() ?: 0L)
        writer.endObject()
    }

    fun parseContentQueryToJson(rawOutput: String, outFile: File): Int {
        var count = 0
        var current: MutableMap<String, String>? = null
        JsonWriter(OutputStreamWriter(FileOutputStream(outFile), Charsets.UTF_8)).use { writer ->
            writer.beginArray()
            for (line in rawOutput.lineSequence()) {
                val match = ROW_PREFIX.find(line)
                if (match != null) {
                    current?.let {
                        writeRecord(writer, it)
                        count += 1
                    }
                    current = parseRow(line.substring(match.range.last + 1))
                } else if (current != null) {
                    val prevBody = current["body"] ?: ""
                    current["body"] = "$prevBody\n$line"
                }
            }
            current?.let {
                writeRecord(writer, it)
                count += 1
            }
            writer.endArray()
        }
        return count
    }
}
