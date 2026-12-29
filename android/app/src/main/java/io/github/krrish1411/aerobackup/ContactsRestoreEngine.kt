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

    private fun normalizePhone(raw: String): String =
        raw.replace(Regex("[^0-9+]"), "")

    fun restoreContactsFromJson(context: Context, jsonFile: File): RestoreCounts {
        if (ContextCompat.checkSelfPermission(context, Manifest.permission.WRITE_CONTACTS)
            != PackageManager.PERMISSION_GRANTED || !jsonFile.exists()
        ) {
            return RestoreCounts(0, 0)
        }

        val existingPhones = HashSet<String>()
        val existingNames = HashSet<String>()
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
                val p = normalizePhone(cursor.getString(1) ?: "")
                if (n.isNotBlank()) existingNames.add(n)
                if (p.isNotBlank()) existingPhones.add(p)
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
                val firstNormPhone = phones.firstOrNull()?.let { normalizePhone(it.first) } ?: ""
                val isDup = (firstNormPhone.isNotBlank() && existingPhones.contains(firstNormPhone)) ||
                    (firstNormPhone.isBlank() && normName.isNotBlank() && existingNames.contains(normName))
                if (isDup || (name.isBlank() && phones.isEmpty())) {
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
                    if (normName.isNotBlank()) existingNames.add(normName)
                    for ((num, _) in phones) {
                        val np = normalizePhone(num)
                        if (np.isNotBlank()) existingPhones.add(np)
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
