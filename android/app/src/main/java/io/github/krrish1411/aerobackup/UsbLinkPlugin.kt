package io.github.krrish1411.aerobackup

import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.net.URLDecoder
import java.security.SecureRandom
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger

/**
 * Localhost-only HTTP/1.1 bridge for high-speed USB transfer via `adb forward tcp:47821 tcp:47821`.
 * Strictly binds to loopback 127.0.0.1 and enforces a per-session 6-digit SecureRandom PIN.
 */
@CapacitorPlugin(name = "UsbLink")
class UsbLinkPlugin : Plugin() {

    private val pool = Executors.newCachedThreadPool()
    private val activeTransfers = AtomicInteger(0)
    private val secureRandom = SecureRandom()

    @Volatile
    private var serverSocket: ServerSocket? = null

    @Volatile
    private var sessionPin: String = ""

    @Volatile
    private var running: Boolean = false

    override fun handleOnDestroy() {
        stopServerInternal()
        pool.shutdownNow()
        super.handleOnDestroy()
    }

    private fun statusJson(): JSObject = JSObject().apply {
        put("running", running)
        put("port", PORT)
        put("pin", if (running) sessionPin else "")
        put("adbCommand", "adb forward tcp:$PORT tcp:$PORT")
        put("activeTransfers", activeTransfers.get())
    }

    private fun archiveDir(): File {
        val dir = File(AeroCorePlugin.DEFAULT_ARCHIVE_DIR)
        if (!dir.exists()) dir.mkdirs()
        return dir
    }

    private fun stopServerInternal() {
        running = false
        try {
            serverSocket?.close()
        } catch (_: Exception) {
        }
        serverSocket = null
        sessionPin = ""
    }

    @PluginMethod
    fun startUsbLink(call: PluginCall) {
        if (running) {
            call.resolve(statusJson())
            return
        }
        try {
            sessionPin = String.format("%06d", secureRandom.nextInt(1_000_000))
            val loopback = InetAddress.getByName("127.0.0.1")
            val server = ServerSocket(PORT, 8, loopback)
            serverSocket = server
            running = true
            pool.execute {
                while (running && !server.isClosed) {
                    try {
                        val client = server.accept()
                        pool.execute { handleClient(client) }
                    } catch (_: Exception) {
                        if (!running) break
                    }
                }
            }
            call.resolve(statusJson())
        } catch (err: Exception) {
            stopServerInternal()
            call.reject("Failed to start USB Link: ${err.message}")
        }
    }

    @PluginMethod
    fun stopUsbLink(call: PluginCall) {
        stopServerInternal()
        call.resolve(statusJson())
    }

    @PluginMethod
    fun getUsbLinkStatus(call: PluginCall) {
        call.resolve(statusJson())
    }

    private fun handleClient(socket: Socket) {
        socket.use { sock ->
            sock.soTimeout = 30_000
            val input = BufferedInputStream(sock.getInputStream(), IO_BUF)
            val output = BufferedOutputStream(sock.getOutputStream(), IO_BUF)
            val requestLine = readAsciiLine(input) ?: return
            val parts = requestLine.split(" ")
            if (parts.size < 2) return
            val method = parts[0].uppercase()
            val rawTarget = parts[1]

            val headers = HashMap<String, String>()
            while (true) {
                val line = readAsciiLine(input) ?: break
                if (line.isEmpty()) break
                val colon = line.indexOf(':')
                if (colon > 0) {
                    headers[line.substring(0, colon).trim().lowercase()] =
                        line.substring(colon + 1).trim()
                }
            }

            val qIdx = rawTarget.indexOf('?')
            val path = if (qIdx >= 0) rawTarget.substring(0, qIdx) else rawTarget
            val query = if (qIdx >= 0) rawTarget.substring(qIdx + 1) else ""
            val queryPin = query.split("&")
                .firstOrNull { it.startsWith("pin=") }
                ?.substringAfter("pin=")
                ?: ""
            val headerPin = headers["x-aero-pin"] ?: ""

            if (sessionPin.isEmpty() || (headerPin != sessionPin && queryPin != sessionPin)) {
                sendJson(output, 401, "Unauthorized", """{"ok":false,"error":"Invalid PIN"}""")
                return
            }

            when {
                method == "GET" && (path == "/" || path == "/index.html") ->
                    handleHtmlIndex(output, sessionPin)
                method == "GET" && path == "/api/stream-backup" -> {
                    sock.soTimeout = 300_000
                    handleStreamBackup(output, query)
                }
                method == "GET" && path == "/api/archives" -> handleList(output)
                method == "GET" && path.startsWith("/api/download/") ->
                    handleDownload(output, path.removePrefix("/api/download/"))
                method == "PUT" && path.startsWith("/api/upload/") ->
                    handleUpload(input, output, headers, path.removePrefix("/api/upload/"))
                else -> sendJson(output, 404, "Not Found", """{"ok":false,"error":"Not found"}""")
            }
        }
    }

    private fun handleHtmlIndex(output: BufferedOutputStream, pin: String) {
        UsbLinkHtmlPage.send(output, archiveDir(), pin)
    }

    private fun handleStreamBackup(output: BufferedOutputStream, query: String) {
        val rawCats = query.split("&")
            .firstOrNull { it.startsWith("categories=") }
            ?.substringAfter("categories=")
            ?: ""
        val decodedCats = URLDecoder.decode(rawCats, "UTF-8")
        activeTransfers.incrementAndGet()
        try {
            UsbLinkStreamBackup.streamBackupZip(context, output, decodedCats)
        } finally {
            activeTransfers.decrementAndGet()
        }
    }

    private fun handleList(output: BufferedOutputStream) {
        val arr = JSONArray()
        val files = archiveDir().listFiles { f -> f.isFile && f.name.endsWith(".aerobackup") } ?: emptyArray()
        for (f in files) {
            arr.put(JSONObject().apply {
                put("fileName", f.name)
                put("sizeBytes", f.length())
                put("modifiedUnixMs", f.lastModified())
            })
        }
        sendJson(output, 200, "OK", JSONObject().put("ok", true).put("archives", arr).toString())
    }

    private fun safeFileName(encoded: String): String? {
        val decoded = URLDecoder.decode(encoded, "UTF-8")
        if (decoded.isBlank() || decoded.contains("/") || decoded.contains("\\") || decoded.contains("..")) {
            return null
        }
        if (!decoded.endsWith(".aerobackup", ignoreCase = true)) return null
        return decoded
    }

    private fun handleDownload(output: BufferedOutputStream, rawName: String) {
        val name = safeFileName(rawName)
            ?: return sendJson(output, 400, "Bad Request", """{"ok":false,"error":"Invalid filename"}""")
        val file = File(archiveDir(), name)
        if (!file.exists() || !file.isFile) {
            return sendJson(output, 404, "Not Found", """{"ok":false,"error":"Archive not found"}""")
        }
        activeTransfers.incrementAndGet()
        try {
            val head = "HTTP/1.1 200 OK\r\n" +
                "Content-Type: application/octet-stream\r\n" +
                "Content-Length: ${file.length()}\r\n" +
                "Content-Disposition: attachment; filename=\"$name\"\r\n" +
                "Connection: close\r\n\r\n"
            output.write(head.toByteArray(Charsets.US_ASCII))
            FileInputStream(file).use { fis ->
                val buf = ByteArray(IO_BUF)
                while (true) {
                    val read = fis.read(buf)
                    if (read <= 0) break
                    output.write(buf, 0, read)
                }
            }
            output.flush()
        } finally {
            activeTransfers.decrementAndGet()
        }
    }

    private fun handleUpload(
        input: BufferedInputStream,
        output: BufferedOutputStream,
        headers: Map<String, String>,
        rawName: String
    ) {
        val name = safeFileName(rawName)
            ?: return sendJson(output, 400, "Bad Request", """{"ok":false,"error":"Invalid filename"}""")
        val contentLength = headers["content-length"]?.toLongOrNull() ?: -1L
        if (contentLength < 4L) {
            return sendJson(output, 400, "Bad Request", """{"ok":false,"error":"Content-Length required"}""")
        }
        val dest = File(archiveDir(), name)
        val tmp = File(archiveDir(), "$name.tmp")
        activeTransfers.incrementAndGet()
        try {
            var remaining = contentLength
            val buf = ByteArray(IO_BUF)
            FileOutputStream(tmp).use { fos ->
                while (remaining > 0) {
                    val toRead = minOf(buf.size.toLong(), remaining).toInt()
                    val read = input.read(buf, 0, toRead)
                    if (read <= 0) break
                    fos.write(buf, 0, read)
                    remaining -= read
                }
            }
            val magic = ByteArray(4)
            val magicRead = FileInputStream(tmp).use { it.read(magic) }
            val validMagic = magicRead == 4 && magic.contentEquals(ABK1_MAGIC)
            if (remaining != 0L || !validMagic) {
                tmp.delete()
                return sendJson(output, 400, "Bad Request", """{"ok":false,"error":"Invalid ABK1 header or truncated upload"}""")
            }
            if (dest.exists()) dest.delete()
            if (!tmp.renameTo(dest)) {
                tmp.delete()
                return sendJson(output, 500, "Internal Server Error", """{"ok":false,"error":"Failed to finalize uploaded archive"}""")
            }
            sendJson(output, 200, "OK", JSONObject().put("ok", true).put("fileName", name).toString())
        } finally {
            activeTransfers.decrementAndGet()
        }
    }

    private fun sendJson(output: BufferedOutputStream, code: Int, reason: String, body: String) {
        val bytes = body.toByteArray(Charsets.UTF_8)
        val head = "HTTP/1.1 $code $reason\r\n" +
            "Content-Type: application/json\r\n" +
            "Content-Length: ${bytes.size}\r\n" +
            "Connection: close\r\n\r\n"
        output.write(head.toByteArray(Charsets.US_ASCII))
        output.write(bytes)
        output.flush()
    }

    private fun readAsciiLine(input: BufferedInputStream): String? {
        val sb = StringBuilder()
        while (sb.length < 4096) {
            val ch = input.read()
            if (ch == -1) return if (sb.isEmpty()) null else sb.toString()
            if (ch == '\n'.code) break
            if (ch != '\r'.code) sb.append(ch.toChar())
        }
        return sb.toString()
    }

    companion object {
        const val PORT = 47821
        private const val IO_BUF = 64 * 1024
        private val ABK1_MAGIC = byteArrayOf(0x41, 0x42, 0x4B, 0x31)
    }
}
