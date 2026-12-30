package io.github.krrish1411.aerobackup

import java.net.Inet4Address
import java.net.NetworkInterface
import java.util.Collections

/**
 * Resolves the device's active private LAN IPv4 address (Wi-Fi or Personal Hotspot)
 * without requiring ACCESS_WIFI_STATE or Location permissions.
 */
object LocalIpResolver {

    private val PREFERRED_PREFIXES = listOf("wlan", "swlan", "ap", "softap", "eth")
    private val SKIP_PREFIXES = listOf("lo", "rmnet", "ccmni", "tun", "tap", "ppp", "dummy", "p2p")

    fun findPrivateIpv4(): String? {
        val candidates = mutableListOf<Pair<Int, String>>()
        val interfaces = try {
            Collections.list(NetworkInterface.getNetworkInterfaces())
        } catch (_: Exception) {
            return null
        }

        for (iface in interfaces) {
            val name = iface.name?.lowercase() ?: continue
            if (!iface.isUp || iface.isLoopback || iface.isVirtual) continue
            if (SKIP_PREFIXES.any { name.startsWith(it) }) continue

            val priority = PREFERRED_PREFIXES.indexOfFirst { name.startsWith(it) }
                .let { if (it >= 0) it else 100 }

            for (addr in Collections.list(iface.inetAddresses)) {
                if (addr !is Inet4Address || addr.isLoopbackAddress || addr.isLinkLocalAddress) continue
                val ip = addr.hostAddress ?: continue
                if (isPrivateIpv4(ip)) {
                    candidates.add(priority to ip)
                }
            }
        }
        return candidates.minByOrNull { it.first }?.second
    }

    internal fun isPrivateIpv4(ip: String): Boolean {
        val parts = ip.split('.')
        if (parts.size != 4) return false
        val a = parts[0].toIntOrNull() ?: return false
        val b = parts[1].toIntOrNull() ?: return false
        return a == 10 ||
            (a == 192 && b == 168) ||
            (a == 172 && b in 16..31)
    }
}
