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
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger

/**
 * Localhost-only HTTP/1.1 bridge for high-speed USB transfer via `adb forward tcp:47821 tcp:47821`.
 * Strictly binds to loopback 127.0.0.1 and enforces constant-time PIN + session cookie/header auth.
 */
@CapacitorPlugin(name = "UsbLink")
class UsbLinkPlugin : Plugin() {

    private val pool = Executors.newCachedThreadPool()
    private val activeTransfers = AtomicInteger(0)
    private val auth = UsbLinkAuth()

    @Volatile
    private var serverSocket: ServerSocket? = null

    @Volatile
    private var running: Boolean = false

    @Volatile
    private var activeMode: String = "usb"

    @Volatile
    private var boundHost: String = "127.0.0.1"

    override fun handleOnDestroy() {
        stopServerInternal()
        pool.shutdownNow()
        super.handleOnDestroy()
    }

    private fun statusJson(): JSObject = JSObject().apply {
        put("running", running)
        put("mode", activeMode)
        put("host", boundHost)
        put("url", if (running) "http://$boundHost:$PORT/" else "")
        put("port", PORT)
        put("pin", if (running) auth.sessionPin else "")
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
        boundHost = "127.0.0.1"
        auth.clearSession()
    }

    @PluginMethod
    fun startUsbLink(call: PluginCall) {
        val requestedMode = if (call.getString("mode") == "wifi") "wifi" else "usb"
        if (running && activeMode == requestedMode) {
            call.resolve(statusJson())
            return
        }
        if (running) {
            stopServerInternal()
        }
        val targetHost = if (requestedMode == "wifi") {
            LocalIpResolver.findPrivateIpv4()
                ?: return call.reject("Connect to Wi-Fi or turn on Personal Hotspot first.")
        } else {
            "127.0.0.1"
        }
        try {
            auth.startSession()
            val bindAddr = InetAddress.getByName(targetHost)
            val server = ServerSocket(PORT, 8, bindAddr)
            serverSocket = server
            activeMode = requestedMode
            boundHost = targetHost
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
            call.reject("Failed to start PC Link: ${err.message}")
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

            if (method == "POST" && path == "/api/auth") {
                auth.handleAuthRequest(input, output, headers, ::sendJson)
                return
            }
            if (method == "GET" && (path == "/" || path == "/index.html")) {
                val authed = auth.isAuthorized(headers)
                UsbLinkHtmlPage.send(output, archiveDir(), authed)
                return
            }
            if (auth.isLockedOut()) {
                sendJson(output, 429, "Too Many Requests", """{"ok":false,"error":"Too many failed attempts. Wait 60s."}""")
                return
            }
            if (!auth.isAuthorized(headers)) {
                sendJson(output, 401, "Unauthorized", """{"ok":false,"error":"Authentication required"}""")
                return
            }

            when {
                method == "GET" && path == "/api/stream-backup" -> {
                    sock.soTimeout = 0
                    handleStreamBackup(output, query)
                }
                method == "GET" && path == "/api/archives" -> handleList(output)
                method == "GET" && path.startsWith("/api/download/") -> {
                    sock.soTimeout = 0
                    handleDownload(output, path.removePrefix("/api/download/"))
                }
                method == "PUT" && path.startsWith("/api/upload/") -> {
                    sock.soTimeout = 0
                    handleUpload(input, output, headers, path.removePrefix("/api/upload/"))
                }
                else -> sendJson(output, 404, "Not Found", """{"ok":false,"error":"Not found"}""")
            }
        }
    }

    private fun handleStreamBackup(output: BufferedOutputStream, query: String) {
        val params = query.split("&").associate {
            val kv = it.split("=", limit = 2)
            kv[0] to if (kv.size > 1) URLDecoder.decode(kv[1], "UTF-8") else ""
        }
        val decodedCats = params["categories"] ?: ""
        val customFolders = (params["customFolders"] ?: "")
            .split("|")
            .map { it.trim() }
            .filter { it.isNotBlank() }
        activeTransfers.incrementAndGet()
        try {
            UsbLinkStreamBackup.streamBackupZip(context, output, decodedCats, customFolders)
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
