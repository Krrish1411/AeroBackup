package io.github.krrish1411.aerobackup

import android.Manifest
import android.content.ContentValues
import android.content.Context
import android.content.pm.PackageManager
import android.provider.CallLog
import android.provider.Telephony
import android.util.JsonReader
import android.util.JsonWriter
import androidx.core.content.ContextCompat
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.InputStreamReader
import java.io.OutputStreamWriter

/**
 * Streaming ContentResolver collectors for SMS and Call Logs.
 * Uses Android `JsonWriter` / `JsonReader` to avoid OOM on 50,000+ message histories.
 */
object SmsCallCollector {

    fun exportSmsToJson(context: Context, outFile: File): Int {
        if (!hasPermission(context, Manifest.permission.READ_SMS)) return 0
        val projection = arrayOf(
            Telephony.Sms.ADDRESS,
            Telephony.Sms.BODY,
            Telephony.Sms.DATE,
            Telephony.Sms.TYPE,
            Telephony.Sms.READ,
            Telephony.Sms.THREAD_ID
        )
        var count = 0
        JsonWriter(OutputStreamWriter(FileOutputStream(outFile), Charsets.UTF_8)).use { writer ->
            writer.beginArray()
            context.contentResolver.query(
                Telephony.Sms.CONTENT_URI,
                projection,
                null,
                null,
                "${Telephony.Sms.DATE} ASC"
            )?.use { cursor ->
                val addrIdx = cursor.getColumnIndex(Telephony.Sms.ADDRESS)
                val bodyIdx = cursor.getColumnIndex(Telephony.Sms.BODY)
                val dateIdx = cursor.getColumnIndex(Telephony.Sms.DATE)
                val typeIdx = cursor.getColumnIndex(Telephony.Sms.TYPE)
                val readIdx = cursor.getColumnIndex(Telephony.Sms.READ)
                val threadIdx = cursor.getColumnIndex(Telephony.Sms.THREAD_ID)
                while (cursor.moveToNext()) {
                    writer.beginObject()
                    writer.name("address").value(if (addrIdx >= 0) cursor.getString(addrIdx) ?: "" else "")
                    writer.name("body").value(if (bodyIdx >= 0) cursor.getString(bodyIdx) ?: "" else "")
                    writer.name("date").value(if (dateIdx >= 0) cursor.getLong(dateIdx) else 0L)
                    writer.name("type").value(if (typeIdx >= 0) cursor.getInt(typeIdx) else 0)
                    writer.name("read").value(if (readIdx >= 0) cursor.getInt(readIdx) else 1)
                    writer.name("threadId").value(if (threadIdx >= 0) cursor.getLong(threadIdx) else 0L)
                    writer.endObject()
                    count += 1
                }
            }
            writer.endArray()
        }
        return count
    }

    fun exportCallLogsToJson(context: Context, outFile: File): Int {
        if (!hasPermission(context, Manifest.permission.READ_CALL_LOG)) return 0
        val projection = arrayOf(
            CallLog.Calls.NUMBER,
            CallLog.Calls.DATE,
            CallLog.Calls.DURATION,
            CallLog.Calls.TYPE,
            CallLog.Calls.CACHED_NAME
        )
        var count = 0
        JsonWriter(OutputStreamWriter(FileOutputStream(outFile), Charsets.UTF_8)).use { writer ->
            writer.beginArray()
            context.contentResolver.query(
                CallLog.Calls.CONTENT_URI,
                projection,
                null,
                null,
                "${CallLog.Calls.DATE} ASC"
            )?.use { cursor ->
                val numIdx = cursor.getColumnIndex(CallLog.Calls.NUMBER)
                val dateIdx = cursor.getColumnIndex(CallLog.Calls.DATE)
                val durIdx = cursor.getColumnIndex(CallLog.Calls.DURATION)
                val typeIdx = cursor.getColumnIndex(CallLog.Calls.TYPE)
                val nameIdx = cursor.getColumnIndex(CallLog.Calls.CACHED_NAME)
                while (cursor.moveToNext()) {
                    writer.beginObject()
                    writer.name("number").value(if (numIdx >= 0) cursor.getString(numIdx) ?: "" else "")
                    writer.name("date").value(if (dateIdx >= 0) cursor.getLong(dateIdx) else 0L)
                    writer.name("duration").value(if (durIdx >= 0) cursor.getLong(durIdx) else 0L)
                    writer.name("type").value(if (typeIdx >= 0) cursor.getInt(typeIdx) else 0)
                    writer.name("cachedName").value(if (nameIdx >= 0) cursor.getString(nameIdx) ?: "" else "")
                    writer.endObject()
                    count += 1
                }
            }
            writer.endArray()
        }
        return count
    }

    fun restoreCallLogsFromJson(context: Context, jsonFile: File): Int {
        if (!hasPermission(context, Manifest.permission.WRITE_CALL_LOG) || !jsonFile.exists()) {
            return 0
        }
        val existingKeys = HashSet<String>()
        context.contentResolver.query(
            CallLog.Calls.CONTENT_URI,
            arrayOf(CallLog.Calls.NUMBER, CallLog.Calls.DATE),
            null,
            null,
            null
        )?.use { cursor ->
            while (cursor.moveToNext()) {
                existingKeys.add("${cursor.getString(0) ?: ""}:${cursor.getLong(1)}")
            }
        }

        val batch = ArrayList<ContentValues>(100)
        var inserted = 0
        JsonReader(InputStreamReader(FileInputStream(jsonFile), Charsets.UTF_8)).use { reader ->
            reader.beginArray()
            while (reader.hasNext()) {
                var number = ""
                var date = 0L
                var duration = 0L
                var type = CallLog.Calls.INCOMING_TYPE
                var cachedName = ""
                reader.beginObject()
                while (reader.hasNext()) {
                    when (reader.nextName()) {
                        "number" -> number = reader.nextString()
                        "date" -> date = reader.nextLong()
                        "duration" -> duration = reader.nextLong()
                        "type" -> type = reader.nextInt()
                        "cachedName" -> cachedName = reader.nextString()
                        else -> reader.skipValue()
                    }
                }
                reader.endObject()
                val key = "$number:$date"
                if (number.isNotBlank() && existingKeys.add(key)) {
                    batch.add(ContentValues().apply {
                        put(CallLog.Calls.NUMBER, number)
                        put(CallLog.Calls.DATE, date)
                        put(CallLog.Calls.DURATION, duration)
                        put(CallLog.Calls.TYPE, type)
                        if (cachedName.isNotBlank()) put(CallLog.Calls.CACHED_NAME, cachedName)
                    })
                    if (batch.size >= 100) {
                        inserted += context.contentResolver.bulkInsert(
                            CallLog.Calls.CONTENT_URI,
                            batch.toTypedArray()
                        )
                        batch.clear()
                    }
                }
            }
            reader.endArray()
        }
        if (batch.isNotEmpty()) {
            inserted += context.contentResolver.bulkInsert(
                CallLog.Calls.CONTENT_URI,
                batch.toTypedArray()
            )
        }
        return inserted
    }

    private fun hasPermission(context: Context, permission: String): Boolean =
        ContextCompat.checkSelfPermission(context, permission) == PackageManager.PERMISSION_GRANTED
}
