package io.github.krrish1411.aerobackup

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.os.Build
import android.provider.ContactsContract
import android.util.JsonWriter
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedWriter
import java.io.File
import java.io.FileOutputStream
import java.io.OutputStreamWriter

/**
 * Tier 1 collector for Contacts (JSON + vCard 3.0), User App Blueprints,
 * and direct base/split APK descriptors (zero unnecessary temp APK copying).
 */
object ContactsApkCollector {

    private data class RichContact(
        val id: Long,
        var name: String = "",
        val phones: MutableList<Pair<String, Int>> = ArrayList(),
        val emails: MutableList<String> = ArrayList(),
        var org: String = "",
        var note: String = ""
    )

    private fun escapeVcard(value: String): String = value
        .replace("\\", "\\\\")
        .replace("\r\n", "\\n")
        .replace("\n", "\\n")
        .replace(";", "\\;")
        .replace(",", "\\,")

    fun exportContacts(context: Context, outJsonFile: File, outVcfFile: File): Int {
        if (ContextCompat.checkSelfPermission(context, Manifest.permission.READ_CONTACTS)
            != PackageManager.PERMISSION_GRANTED
        ) {
            return 0
        }
        val contactsMap = LinkedHashMap<Long, RichContact>()
        // Seed from Contacts.CONTENT_URI first so email-only contacts are never dropped.
        context.contentResolver.query(
            ContactsContract.Contacts.CONTENT_URI,
            arrayOf(
                ContactsContract.Contacts._ID,
                ContactsContract.Contacts.DISPLAY_NAME
            ),
            null,
            null,
            "${ContactsContract.Contacts.DISPLAY_NAME} ASC"
        )?.use { cursor ->
            while (cursor.moveToNext()) {
                val id = cursor.getLong(0)
                val name = cursor.getString(1) ?: ""
                contactsMap.getOrPut(id) { RichContact(id = id, name = name) }
            }
        }

        context.contentResolver.query(
            ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
            arrayOf(
                ContactsContract.CommonDataKinds.Phone.CONTACT_ID,
                ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
                ContactsContract.CommonDataKinds.Phone.NUMBER,
                ContactsContract.CommonDataKinds.Phone.TYPE
            ),
            null,
            null,
            "${ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME} ASC"
        )?.use { cursor ->
            val idIdx = cursor.getColumnIndex(ContactsContract.CommonDataKinds.Phone.CONTACT_ID)
            val nameIdx = cursor.getColumnIndex(ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME)
            val numIdx = cursor.getColumnIndex(ContactsContract.CommonDataKinds.Phone.NUMBER)
            val typeIdx = cursor.getColumnIndex(ContactsContract.CommonDataKinds.Phone.TYPE)
            while (cursor.moveToNext()) {
                val id = if (idIdx >= 0) cursor.getLong(idIdx) else continue
                val name = if (nameIdx >= 0) cursor.getString(nameIdx) ?: "" else ""
                val number = if (numIdx >= 0) cursor.getString(numIdx) ?: "" else ""
                val type = if (typeIdx >= 0) cursor.getInt(typeIdx) else ContactsContract.CommonDataKinds.Phone.TYPE_MOBILE
                val entry = contactsMap.getOrPut(id) { RichContact(id = id, name = name) }
                if (entry.name.isBlank() && name.isNotBlank()) entry.name = name
                if (number.isNotBlank() && entry.phones.none { it.first == number }) {
                    entry.phones.add(number to type)
                }
            }
        }

        context.contentResolver.query(
            ContactsContract.Data.CONTENT_URI,
            arrayOf(
                ContactsContract.Data.CONTACT_ID,
                ContactsContract.Data.MIMETYPE,
                ContactsContract.Data.DATA1
            ),
            "${ContactsContract.Data.MIMETYPE} IN (?, ?, ?)",
            arrayOf(
                ContactsContract.CommonDataKinds.Email.CONTENT_ITEM_TYPE,
                ContactsContract.CommonDataKinds.Organization.CONTENT_ITEM_TYPE,
                ContactsContract.CommonDataKinds.Note.CONTENT_ITEM_TYPE
            ),
            null
        )?.use { cursor ->
            while (cursor.moveToNext()) {
                val id = cursor.getLong(0)
                val entry = contactsMap[id] ?: continue
                val mime = cursor.getString(1) ?: continue
                val val1 = cursor.getString(2) ?: ""
                if (val1.isBlank()) continue
                when (mime) {
                    ContactsContract.CommonDataKinds.Email.CONTENT_ITEM_TYPE ->
                        if (!entry.emails.contains(val1)) entry.emails.add(val1)
                    ContactsContract.CommonDataKinds.Organization.CONTENT_ITEM_TYPE ->
                        if (entry.org.isBlank()) entry.org = val1
                    ContactsContract.CommonDataKinds.Note.CONTENT_ITEM_TYPE ->
                        if (entry.note.isBlank()) entry.note = val1
                }
            }
        }

        JsonWriter(OutputStreamWriter(FileOutputStream(outJsonFile), Charsets.UTF_8)).use { json ->
            BufferedWriter(OutputStreamWriter(FileOutputStream(outVcfFile), Charsets.UTF_8)).use { vcf ->
                json.beginArray()
                for (c in contactsMap.values) {
                    val primaryPhone = c.phones.firstOrNull()?.first ?: ""
                    json.beginObject()
                    json.name("id").value(c.id)
                    json.name("name").value(c.name)
                    json.name("phone").value(primaryPhone)
                    json.name("phones").beginArray()
                    for ((num, type) in c.phones) {
                        json.beginObject()
                        json.name("number").value(num)
                        json.name("type").value(type)
                        json.endObject()
                    }
                    json.endArray()
                    json.name("emails").beginArray()
                    for (email in c.emails) json.value(email)
                    json.endArray()
                    if (c.org.isNotBlank()) json.name("org").value(c.org)
                    if (c.note.isNotBlank()) json.name("note").value(c.note)
                    json.endObject()

                    vcf.write("BEGIN:VCARD\r\nVERSION:3.0\r\nFN:${escapeVcard(c.name)}\r\n")
                    for ((num, _) in c.phones) vcf.write("TEL;TYPE=CELL:$num\r\n")
                    for (email in c.emails) vcf.write("EMAIL:${escapeVcard(email)}\r\n")
                    if (c.org.isNotBlank()) vcf.write("ORG:${escapeVcard(c.org)}\r\n")
                    if (c.note.isNotBlank()) vcf.write("NOTE:${escapeVcard(c.note)}\r\n")
                    vcf.write("END:VCARD\r\n")
                }
                json.endArray()
            }
        }
        return contactsMap.size
    }

    /**
     * Writes `app_blueprints.json` and returns `InputEntry` JSON objects pointing
     * straight at each user app's readable base & split APK paths.
     */
    fun collectInstalledUserApps(
        context: Context,
        outBlueprintJson: File,
        includeApkFiles: Boolean
    ): JSONArray {
        val pm = context.packageManager
        val entries = JSONArray()
        val apps = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            pm.getInstalledApplications(PackageManager.ApplicationInfoFlags.of(0))
        } else {
            @Suppress("DEPRECATION")
            pm.getInstalledApplications(0)
        }

        val blueprints = JSONArray()
        for (app in apps) {
            if ((app.flags and ApplicationInfo.FLAG_SYSTEM) != 0) continue
            val pkgInfo = try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    pm.getPackageInfo(app.packageName, PackageManager.PackageInfoFlags.of(0))
                } else {
                    @Suppress("DEPRECATION")
                    pm.getPackageInfo(app.packageName, 0)
                }
            } catch (_: PackageManager.NameNotFoundException) {
                continue
            }

            val label = pm.getApplicationLabel(app).toString()
            val versionName = pkgInfo.versionName ?: "0"
            val versionCode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                pkgInfo.longVersionCode
            } else {
                @Suppress("DEPRECATION")
                pkgInfo.versionCode.toLong()
            }
            val installer = try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    pm.getInstallSourceInfo(app.packageName).installingPackageName ?: ""
                } else {
                    @Suppress("DEPRECATION")
                    pm.getInstallerPackageName(app.packageName) ?: ""
                }
            } catch (_: Exception) {
                ""
            }
            val storeLink = when (installer) {
                "com.android.vending" -> "https://play.google.com/store/apps/details?id=${app.packageName}"
                "org.fdroid.fdroid" -> "https://f-droid.org/packages/${app.packageName}/"
                else -> ""
            }

            val splitPaths = app.splitSourceDirs?.toList() ?: emptyList()
            val splitArr = JSONArray()
            splitPaths.forEach { splitArr.put(it) }

            blueprints.put(JSONObject().apply {
                put("packageName", app.packageName)
                put("label", label)
                put("versionName", versionName)
                put("versionCode", versionCode)
                put("installer", installer)
                put("storeLink", storeLink)
                put("baseApkPath", app.sourceDir)
                put("splitApkPaths", splitArr)
            })

            if (includeApkFiles) {
                val baseFile = File(app.sourceDir)
                if (baseFile.exists() && baseFile.canRead()) {
                    entries.put(JSONObject().apply {
                        put("source_path", baseFile.absolutePath)
                        put("archive_path", "apks/${app.packageName}/base.apk")
                        put("category", "apks")
                    })
                }
                for (splitPath in splitPaths) {
                    val splitFile = File(splitPath)
                    if (splitFile.exists() && splitFile.canRead()) {
                        entries.put(JSONObject().apply {
                            put("source_path", splitFile.absolutePath)
                            put("archive_path", "apks/${app.packageName}/${splitFile.name}")
                            put("category", "apks")
                        })
                    }
                }
            }
        }

        outBlueprintJson.writeText(blueprints.toString(2), Charsets.UTF_8)
        entries.put(JSONObject().apply {
            put("source_path", outBlueprintJson.absolutePath)
            put("archive_path", "meta/app_blueprints.json")
            put("category", "app_blueprint")
        })
        return entries
    }

    fun promptInstallApk(context: Context, apkFile: File): Boolean {
        if (!apkFile.exists()) return false
        val uri = FileProvider.getUriForFile(
            context,
            "${context.packageName}.fileprovider",
            apkFile
        )
        val intent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(uri, "application/vnd.android.package-archive")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        return true
    }
}
