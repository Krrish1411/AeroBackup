package io.github.krrish1411.aerobackup

import java.security.MessageDigest
import java.security.SecureRandom
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicLong

/**
 * Constant-time PIN verification, rate-limiting (5 attempts -> 60s HTTP 429 lockout),
 * and HttpOnly cookie / X-Aero-Token session management for USB Link.
 */
class UsbLinkAuth {
    private val secureRandom = SecureRandom()
    private val failedAttempts = AtomicInteger(0)
    private val lockoutUntilMs = AtomicLong(0L)
    private val validTokens = ConcurrentHashMap.newKeySet<String>()

    @Volatile
    var sessionPin: String = ""
        private set

    fun startSession(): String {
        failedAttempts.set(0)
        lockoutUntilMs.set(0L)
        validTokens.clear()
        val pin = String.format("%06d", secureRandom.nextInt(1_000_000))
        sessionPin = pin
        return pin
    }

    fun clearSession() {
        sessionPin = ""
        validTokens.clear()
        failedAttempts.set(0)
        lockoutUntilMs.set(0L)
    }

    fun isLockedOut(nowMs: Long = System.currentTimeMillis()): Boolean {
        val until = lockoutUntilMs.get()
        if (until <= 0L) return false
        if (nowMs >= until) {
            lockoutUntilMs.set(0L)
            failedAttempts.set(0)
            return false
        }
        return true
    }

    fun constantTimeEquals(a: String, b: String): Boolean {
        if (a.isEmpty() || b.isEmpty()) return false
        return MessageDigest.isEqual(a.toByteArray(Charsets.UTF_8), b.toByteArray(Charsets.UTF_8))
    }

    /**
     * Verifies a PIN from `POST /api/auth`. Returns a random 32-byte hex session token on success,
     * or `null` on failure (incrementing the lockout counter).
     */
    fun authenticatePin(provided: String): String? {
        if (sessionPin.isEmpty() || isLockedOut()) return null
        if (!constantTimeEquals(sessionPin, provided)) {
            if (failedAttempts.incrementAndGet() >= MAX_FAILURES) {
                lockoutUntilMs.set(System.currentTimeMillis() + LOCKOUT_MS)
            }
            return null
        }
        failedAttempts.set(0)
        lockoutUntilMs.set(0L)
        val bytes = ByteArray(32)
        secureRandom.nextBytes(bytes)
        val token = bytes.joinToString("") { "%02x".format(it) }
        validTokens.add(token)
        return token
    }

    fun extractCookieToken(headers: Map<String, String>): String {
        val cookieHeader = headers["cookie"] ?: return ""
        return cookieHeader.split(";")
            .map { it.trim() }
            .firstOrNull { it.startsWith("$COOKIE_NAME=") }
            ?.substringAfter("$COOKIE_NAME=")
            ?: ""
    }

    fun isAuthorized(headers: Map<String, String>): Boolean {
        if (sessionPin.isEmpty() || isLockedOut()) return false
        val headerPin = headers["x-aero-pin"] ?: ""
        if (headerPin.isNotEmpty()) {
            return if (constantTimeEquals(sessionPin, headerPin)) {
                failedAttempts.set(0)
                true
            } else {
                if (failedAttempts.incrementAndGet() >= MAX_FAILURES) {
                    lockoutUntilMs.set(System.currentTimeMillis() + LOCKOUT_MS)
                }
                false
            }
        }
        val token = headers["x-aero-token"]?.takeIf { it.isNotEmpty() } ?: extractCookieToken(headers)
        if (token.isEmpty()) return false
        return validTokens.any { constantTimeEquals(it, token) }
    }

    fun handleAuthRequest(
        input: java.io.BufferedInputStream,
        output: java.io.BufferedOutputStream,
        headers: Map<String, String>,
        sendJson: (java.io.BufferedOutputStream, Int, String, String) -> Unit
    ) {
        if (isLockedOut()) {
            sendJson(output, 429, "Too Many Requests", """{"ok":false,"error":"Too many failed attempts. Wait 60s."}""")
            return
        }
        val len = (headers["content-length"]?.toIntOrNull() ?: 0).coerceIn(0, 4096)
        val bodyBytes = ByteArray(len)
        var readTotal = 0
        while (readTotal < len) {
            val n = input.read(bodyBytes, readTotal, len - readTotal)
            if (n <= 0) break
            readTotal += n
        }
        val pin = try {
            org.json.JSONObject(String(bodyBytes, 0, readTotal, Charsets.UTF_8)).optString("pin", "")
        } catch (_: Exception) {
            ""
        }
        val token = authenticatePin(pin)
        if (token == null) {
            val code = if (isLockedOut()) 429 else 401
            val reason = if (code == 429) "Too Many Requests" else "Unauthorized"
            sendJson(output, code, reason, """{"ok":false,"error":"Invalid PIN"}""")
            return
        }
        val payload = org.json.JSONObject().put("ok", true).put("token", token).toString().toByteArray(Charsets.UTF_8)
        val head = "HTTP/1.1 200 OK\r\n" +
            "Content-Type: application/json\r\n" +
            "Set-Cookie: $COOKIE_NAME=$token; HttpOnly; SameSite=Strict; Path=/\r\n" +
            "Content-Length: ${payload.size}\r\n" +
            "Connection: close\r\n\r\n"
        output.write(head.toByteArray(Charsets.US_ASCII))
        output.write(payload)
        output.flush()
    }

    companion object {
        const val COOKIE_NAME = "aero_session"
        private const val MAX_FAILURES = 5
        private const val LOCKOUT_MS = 60_000L
    }
}
