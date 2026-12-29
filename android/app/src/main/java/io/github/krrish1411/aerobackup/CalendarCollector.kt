package io.github.krrish1411.aerobackup

import android.Manifest
import android.content.ContentValues
import android.content.Context
import android.content.pm.PackageManager
import android.provider.CalendarContract
import android.util.JsonReader
import android.util.JsonWriter
import androidx.core.content.ContextCompat
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.util.Locale
import java.util.TimeZone

/**
 * Streaming collector and deduplicated OS restorer for Android `CalendarContract.Events`.
 */
object CalendarCollector {

    fun exportCalendarEventsToJson(context: Context, outFile: File): Int {
        if (!hasPermission(context, Manifest.permission.READ_CALENDAR)) return 0
        val projection = arrayOf(
            CalendarContract.Events.TITLE,
            CalendarContract.Events.DESCRIPTION,
            CalendarContract.Events.EVENT_LOCATION,
            CalendarContract.Events.DTSTART,
            CalendarContract.Events.DTEND,
            CalendarContract.Events.DURATION,
            CalendarContract.Events.ALL_DAY,
            CalendarContract.Events.RRULE,
            CalendarContract.Events.EVENT_TIMEZONE
        )
        var count = 0
        JsonWriter(OutputStreamWriter(FileOutputStream(outFile), Charsets.UTF_8)).use { writer ->
            writer.beginArray()
            context.contentResolver.query(
                CalendarContract.Events.CONTENT_URI,
                projection,
                "${CalendarContract.Events.DELETED} != 1",
                null,
                "${CalendarContract.Events.DTSTART} ASC"
            )?.use { cursor ->
                val titleIdx = cursor.getColumnIndex(CalendarContract.Events.TITLE)
                val descIdx = cursor.getColumnIndex(CalendarContract.Events.DESCRIPTION)
                val locIdx = cursor.getColumnIndex(CalendarContract.Events.EVENT_LOCATION)
                val startIdx = cursor.getColumnIndex(CalendarContract.Events.DTSTART)
                val endIdx = cursor.getColumnIndex(CalendarContract.Events.DTEND)
                val durIdx = cursor.getColumnIndex(CalendarContract.Events.DURATION)
                val allDayIdx = cursor.getColumnIndex(CalendarContract.Events.ALL_DAY)
                val rruleIdx = cursor.getColumnIndex(CalendarContract.Events.RRULE)
                val tzIdx = cursor.getColumnIndex(CalendarContract.Events.EVENT_TIMEZONE)
                while (cursor.moveToNext()) {
                    writer.beginObject()
                    writer.name("title").value(if (titleIdx >= 0) cursor.getString(titleIdx) ?: "" else "")
                    writer.name("description").value(if (descIdx >= 0) cursor.getString(descIdx) ?: "" else "")
                    writer.name("location").value(if (locIdx >= 0) cursor.getString(locIdx) ?: "" else "")
                    writer.name("dtStart").value(if (startIdx >= 0) cursor.getLong(startIdx) else 0L)
                    writer.name("dtEnd").value(if (endIdx >= 0) cursor.getLong(endIdx) else 0L)
                    writer.name("duration").value(if (durIdx >= 0) cursor.getString(durIdx) ?: "" else "")
                    writer.name("allDay").value(if (allDayIdx >= 0) cursor.getInt(allDayIdx) else 0)
                    writer.name("rrule").value(if (rruleIdx >= 0) cursor.getString(rruleIdx) ?: "" else "")
                    writer.name("timeZone").value(
                        if (tzIdx >= 0) cursor.getString(tzIdx) ?: TimeZone.getDefault().id
                        else TimeZone.getDefault().id
                    )
                    writer.endObject()
                    count += 1
                }
            }
            writer.endArray()
        }
        return count
    }

    private fun findPrimaryWritableCalendarId(context: Context): Long? {
        val projection = arrayOf(
            CalendarContract.Calendars._ID,
            CalendarContract.Calendars.IS_PRIMARY,
            CalendarContract.Calendars.CALENDAR_ACCESS_LEVEL
        )
        var fallbackId: Long? = null
        context.contentResolver.query(
            CalendarContract.Calendars.CONTENT_URI,
            projection,
            "${CalendarContract.Calendars.CALENDAR_ACCESS_LEVEL} >= ?",
            arrayOf(CalendarContract.Calendars.CAL_ACCESS_CONTRIBUTOR.toString()),
            null
        )?.use { cursor ->
            val idIdx = cursor.getColumnIndex(CalendarContract.Calendars._ID)
            val primaryIdx = cursor.getColumnIndex(CalendarContract.Calendars.IS_PRIMARY)
            while (cursor.moveToNext()) {
                val id = if (idIdx >= 0) cursor.getLong(idIdx) else continue
                val isPrimary = primaryIdx >= 0 && cursor.getInt(primaryIdx) == 1
                if (isPrimary) return id
                if (fallbackId == null) fallbackId = id
            }
        }
        return fallbackId
    }

    fun restoreCalendarEventsFromJson(context: Context, jsonFile: File): Int {
        if (!hasPermission(context, Manifest.permission.WRITE_CALENDAR) || !jsonFile.exists()) {
            return 0
        }
        val calendarId = findPrimaryWritableCalendarId(context) ?: return 0

        val existingKeys = HashSet<String>()
        context.contentResolver.query(
            CalendarContract.Events.CONTENT_URI,
            arrayOf(CalendarContract.Events.TITLE, CalendarContract.Events.DTSTART),
            "${CalendarContract.Events.DELETED} != 1",
            null,
            null
        )?.use { cursor ->
            while (cursor.moveToNext()) {
                val title = (cursor.getString(0) ?: "").trim().lowercase(Locale.US)
                val start = cursor.getLong(1)
                existingKeys.add("$title:$start")
            }
        }

        var inserted = 0
        JsonReader(InputStreamReader(FileInputStream(jsonFile), Charsets.UTF_8)).use { reader ->
            reader.beginArray()
            while (reader.hasNext()) {
                var title = ""
                var description = ""
                var location = ""
                var dtStart = 0L
                var dtEnd = 0L
                var duration = ""
                var allDay = 0
                var rrule = ""
                var timeZone = TimeZone.getDefault().id
                reader.beginObject()
                while (reader.hasNext()) {
                    when (reader.nextName()) {
                        "title" -> title = reader.nextString()
                        "description" -> description = reader.nextString()
                        "location" -> location = reader.nextString()
                        "dtStart" -> dtStart = reader.nextLong()
                        "dtEnd" -> dtEnd = reader.nextLong()
                        "duration" -> duration = reader.nextString()
                        "allDay" -> allDay = reader.nextInt()
                        "rrule" -> rrule = reader.nextString()
                        "timeZone" -> timeZone = reader.nextString().ifBlank { TimeZone.getDefault().id }
                        else -> reader.skipValue()
                    }
                }
                reader.endObject()

                val key = "${title.trim().lowercase(Locale.US)}:$dtStart"
                if (dtStart > 0L && existingKeys.add(key)) {
                    val values = ContentValues().apply {
                        put(CalendarContract.Events.CALENDAR_ID, calendarId)
                        put(CalendarContract.Events.TITLE, title)
                        if (description.isNotBlank()) put(CalendarContract.Events.DESCRIPTION, description)
                        if (location.isNotBlank()) put(CalendarContract.Events.EVENT_LOCATION, location)
                        put(CalendarContract.Events.DTSTART, dtStart)
                        if (duration.isNotBlank()) {
                            put(CalendarContract.Events.DURATION, duration)
                        } else {
                            put(CalendarContract.Events.DTEND, if (dtEnd > dtStart) dtEnd else dtStart + 3600_000L)
                        }
                        put(CalendarContract.Events.ALL_DAY, allDay)
                        if (rrule.isNotBlank()) put(CalendarContract.Events.RRULE, rrule)
                        put(CalendarContract.Events.EVENT_TIMEZONE, timeZone)
                    }
                    if (context.contentResolver.insert(CalendarContract.Events.CONTENT_URI, values) != null) {
                        inserted += 1
                    }
                }
            }
            reader.endArray()
        }
        return inserted
    }

    private fun hasPermission(context: Context, permission: String): Boolean =
        ContextCompat.checkSelfPermission(context, permission) == PackageManager.PERMISSION_GRANTED
}
