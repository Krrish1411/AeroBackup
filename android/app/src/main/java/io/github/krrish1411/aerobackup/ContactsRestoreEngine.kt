package io.github.krrish1411.aerobackup

import android.Manifest
import android.content.ContentProviderOperation
import android.content.Context
import android.content.pm.PackageManager
import android.provider.ContactsContract
import android.util.JsonReader
import androidx.core.content.ContextCompat
import java.io.File
import java.io.FileInputStream
import java.io.InputStreamReader
import java.util.Locale

/**
 * Deduplicating OS Contacts restorer supporting both legacy `{id, name, phone}`
 * and rich `{name, phone, phones, emails, org, note}` JSON records.
 */
object ContactsRestoreEngine {
    data class RestoreCounts(val inserted: Int, val skipped: Int)

    private fun normalizePhoneTail(raw: String): String {
        val digits = raw.replace(Regex("[^0-9]"), "")
        return if (digits.length >= 10) digits.takeLast(10) else digits
    }

    private fun dedupKey(normName: String, firstPhone: String, firstEmail: String): String {
        val phoneTail = normalizePhoneTail(firstPhone)
        return when {
            phoneTail.isNotBlank() -> "$phoneTail|$normName"
            firstEmail.isNotBlank() -> "${firstEmail.trim().lowercase(Locale.US)}|$normName"
            normName.isNotBlank() -> "name|$normName"
            else -> ""
        }
    }

    fun restoreContactsFromJson(context: Context, jsonFile: File): RestoreCounts {
        if (ContextCompat.checkSelfPermission(context, Manifest.permission.WRITE_CONTACTS)
            != PackageManager.PERMISSION_GRANTED || !jsonFile.exists()
        ) {
            return RestoreCounts(0, 0)
        }

        val existingKeys = HashSet<String>()
        context.contentResolver.query(
            ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
            arrayOf(
                ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
                ContactsContract.CommonDataKinds.Phone.NUMBER
            ),
            null,
            null,
            null
        )?.use { cursor ->
            while (cursor.moveToNext()) {
                val n = (cursor.getString(0) ?: "").trim().lowercase(Locale.US)
                val p = cursor.getString(1) ?: ""
                val key = dedupKey(n, p, "")
                if (key.isNotBlank()) existingKeys.add(key)
            }
        }
        context.contentResolver.query(
            ContactsContract.CommonDataKinds.Email.CONTENT_URI,
            arrayOf(
                ContactsContract.CommonDataKinds.Email.DISPLAY_NAME,
                ContactsContract.CommonDataKinds.Email.ADDRESS
            ),
            null,
            null,
            null
        )?.use { cursor ->
            while (cursor.moveToNext()) {
                val n = (cursor.getString(0) ?: "").trim().lowercase(Locale.US)
                val em = cursor.getString(1) ?: ""
                val key = dedupKey(n, "", em)
                if (key.isNotBlank()) existingKeys.add(key)
            }
        }

        var inserted = 0
        var skipped = 0
        JsonReader(InputStreamReader(FileInputStream(jsonFile), Charsets.UTF_8)).use { reader ->
            reader.beginArray()
            while (reader.hasNext()) {
                var name = ""
                var primaryPhone = ""
                val phones = ArrayList<Pair<String, Int>>()
                val emails = ArrayList<String>()
                var org = ""
                var note = ""

                reader.beginObject()
                while (reader.hasNext()) {
                    when (reader.nextName()) {
                        "name" -> name = reader.nextString()
                        "phone" -> primaryPhone = reader.nextString()
                        "org" -> org = reader.nextString()
                        "note" -> note = reader.nextString()
                        "phones" -> {
                            reader.beginArray()
                            while (reader.hasNext()) {
                                var num = ""
                                var type = ContactsContract.CommonDataKinds.Phone.TYPE_MOBILE
                                reader.beginObject()
                                while (reader.hasNext()) {
                                    when (reader.nextName()) {
                                        "number" -> num = reader.nextString()
                                        "type" -> type = reader.nextInt()
                                        else -> reader.skipValue()
                                    }
                                }
                                reader.endObject()
                                if (num.isNotBlank()) phones.add(num to type)
                            }
                            reader.endArray()
                        }
                        "emails" -> {
                            reader.beginArray()
                            while (reader.hasNext()) {
                                val em = reader.nextString()
                                if (em.isNotBlank()) emails.add(em)
                            }
                            reader.endArray()
                        }
                        else -> reader.skipValue()
                    }
                }
                reader.endObject()

                if (phones.isEmpty() && primaryPhone.isNotBlank()) {
                    phones.add(primaryPhone to ContactsContract.CommonDataKinds.Phone.TYPE_MOBILE)
                }
                val normName = name.trim().lowercase(Locale.US)
                val firstPhone = phones.firstOrNull()?.first ?: ""
                val firstEmail = emails.firstOrNull() ?: ""
                val key = dedupKey(normName, firstPhone, firstEmail)
                if (key.isBlank() || existingKeys.contains(key)) {
                    skipped += 1
                    continue
                }

                try {
                    val ops = ArrayList<ContentProviderOperation>()
                    ops.add(
                        ContentProviderOperation.newInsert(ContactsContract.RawContacts.CONTENT_URI)
                            .withValue(ContactsContract.RawContacts.ACCOUNT_TYPE, null)
                            .withValue(ContactsContract.RawContacts.ACCOUNT_NAME, null)
                            .build()
                    )
                    if (name.isNotBlank()) {
                        ops.add(
                            ContentProviderOperation.newInsert(ContactsContract.Data.CONTENT_URI)
                                .withValueBackReference(ContactsContract.Data.RAW_CONTACT_ID, 0)
                                .withValue(
                                    ContactsContract.Data.MIMETYPE,
                                    ContactsContract.CommonDataKinds.StructuredName.CONTENT_ITEM_TYPE
                                )
                                .withValue(ContactsContract.CommonDataKinds.StructuredName.DISPLAY_NAME, name)
                                .build()
                        )
                    }
                    for ((num, type) in phones) {
                        ops.add(
                            ContentProviderOperation.newInsert(ContactsContract.Data.CONTENT_URI)
                                .withValueBackReference(ContactsContract.Data.RAW_CONTACT_ID, 0)
                                .withValue(
                                    ContactsContract.Data.MIMETYPE,
                                    ContactsContract.CommonDataKinds.Phone.CONTENT_ITEM_TYPE
                                )
                                .withValue(ContactsContract.CommonDataKinds.Phone.NUMBER, num)
                                .withValue(ContactsContract.CommonDataKinds.Phone.TYPE, type)
                                .build()
                        )
                    }
                    for (email in emails) {
                        ops.add(
                            ContentProviderOperation.newInsert(ContactsContract.Data.CONTENT_URI)
                                .withValueBackReference(ContactsContract.Data.RAW_CONTACT_ID, 0)
                                .withValue(
                                    ContactsContract.Data.MIMETYPE,
                                    ContactsContract.CommonDataKinds.Email.CONTENT_ITEM_TYPE
                                )
                                .withValue(ContactsContract.CommonDataKinds.Email.ADDRESS, email)
                                .build()
                        )
                    }
                    if (org.isNotBlank()) {
                        ops.add(
                            ContentProviderOperation.newInsert(ContactsContract.Data.CONTENT_URI)
                                .withValueBackReference(ContactsContract.Data.RAW_CONTACT_ID, 0)
                                .withValue(
                                    ContactsContract.Data.MIMETYPE,
                                    ContactsContract.CommonDataKinds.Organization.CONTENT_ITEM_TYPE
                                )
                                .withValue(ContactsContract.CommonDataKinds.Organization.COMPANY, org)
                                .build()
                        )
                    }
                    if (note.isNotBlank()) {
                        ops.add(
                            ContentProviderOperation.newInsert(ContactsContract.Data.CONTENT_URI)
                                .withValueBackReference(ContactsContract.Data.RAW_CONTACT_ID, 0)
                                .withValue(
                                    ContactsContract.Data.MIMETYPE,
                                    ContactsContract.CommonDataKinds.Note.CONTENT_ITEM_TYPE
                                )
                                .withValue(ContactsContract.CommonDataKinds.Note.NOTE, note)
                                .build()
                        )
                    }
                    context.contentResolver.applyBatch(ContactsContract.AUTHORITY, ops)
                    existingKeys.add(key)
                    for ((num, _) in phones) {
                        val pk = dedupKey(normName, num, "")
                        if (pk.isNotBlank()) existingKeys.add(pk)
                    }
                    for (em in emails) {
                        val ek = dedupKey(normName, "", em)
                        if (ek.isNotBlank()) existingKeys.add(ek)
                    }
                    inserted += 1
                } catch (_: Exception) {
                    skipped += 1
                }
            }
            reader.endArray()
        }
        return RestoreCounts(inserted, skipped)
    }
}
