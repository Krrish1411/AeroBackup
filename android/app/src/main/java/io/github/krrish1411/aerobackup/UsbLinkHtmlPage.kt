package io.github.krrish1411.aerobackup

import java.io.BufferedOutputStream
import java.io.File
import java.net.URLEncoder
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Renders a lightweight, self-contained HTML page (no external CDNs) for PC browsers
 * accessing `http://127.0.0.1:47821/?pin=...` via `adb forward`.
 */
object UsbLinkHtmlPage {
    private fun escapeHtml(text: String): String =
        text.replace("&", "&amp;")
            .replace("<", "&lt;")
            .replace(">", "&gt;")
            .replace("\"", "&quot;")

    private fun formatBytes(bytes: Long): String {
        if (bytes < 1024L) return "$bytes B"
        val kb = bytes / 1024.0
        if (kb < 1024.0) return String.format(Locale.US, "%.1f KB", kb)
        val mb = kb / 1024.0
        if (mb < 1024.0) return String.format(Locale.US, "%.1f MB", mb)
        return String.format(Locale.US, "%.2f GB", mb / 1024.0)
    }

    fun send(output: BufferedOutputStream, archiveDir: File, pin: String) {
        val files = archiveDir
            .listFiles { f -> f.isFile && f.name.endsWith(".aerobackup", ignoreCase = true) }
            ?.sortedByDescending { it.lastModified() }
            ?: emptyList()
        val fmt = SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.US)
        val encodedPin = URLEncoder.encode(pin, "UTF-8")

        val rows = if (files.isEmpty()) {
            """<p class="empty">No .aerobackup archives found on device yet.</p>"""
        } else {
            files.joinToString("\n") { f ->
                val name = escapeHtml(f.name)
                val hrefName = URLEncoder.encode(f.name, "UTF-8").replace("+", "%20")
                val size = formatBytes(f.length())
                val date = fmt.format(Date(f.lastModified()))
                """<div class="row"><div><strong>$name</strong><div class="meta">$size &middot; $date</div></div>""" +
                    """<a class="btn" href="/api/download/$hrefName?pin=$encodedPin" download>Download</a></div>"""
            }
        }

        val html = """<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>AeroBackup USB Link</title>
<style>
body{font-family:system-ui,-apple-system,sans-serif;background:#f8fafc;color:#0f172a;margin:0;padding:24px}
.wrap{max-width:720px;margin:0 auto}
.card{background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:20px;margin-bottom:16px}
h1{font-size:20px;margin:0 0 6px}h2{font-size:15px;margin:0 0 12px}
.meta{font-size:12px;color:#475569;margin-top:2px}.empty{font-size:13px;color:#64748b}
.row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 0;border-top:1px solid #e2e8f0}
.row:first-of-type{border-top:0}
.btn{display:inline-block;background:#0d9488;color:#fff;text-decoration:none;font-size:13px;font-weight:600;padding:9px 14px;border-radius:10px;border:0;cursor:pointer}
.status{font-size:13px;color:#0f766e;margin-top:10px}
</style></head><body><div class="wrap">
<div class="card"><h1>AeroBackup USB Link</h1><div class="meta">Localhost ADB transfer &middot; Zero internet</div></div>
<div class="card"><h2>Archives on Phone (${files.size})</h2>$rows</div>
<div class="card"><h2>Upload Archive to Phone</h2>
<input id="f" type="file" accept=".aerobackup,*/*">
<button class="btn" id="u">Upload</button><div class="status" id="s"></div></div>
</div><script>
document.getElementById('u').onclick=async function(){
const inp=document.getElementById('f'),st=document.getElementById('s'),file=inp.files&&inp.files[0];
if(!file){st.textContent='Choose a .aerobackup file first.';return;}
st.textContent='Uploading '+file.name+'...';
try{const r=await fetch('/api/upload/'+encodeURIComponent(file.name)+'?pin=$encodedPin',{method:'PUT',body:file});
const j=await r.json();st.textContent=j.ok?'Uploaded! Reload to see it listed.':'Error: '+(j.error||r.status);}
catch(e){st.textContent='Upload failed: '+e.message;}};
</script></body></html>"""

        val bytes = html.toByteArray(Charsets.UTF_8)
        val head = "HTTP/1.1 200 OK\r\n" +
            "Content-Type: text/html; charset=utf-8\r\n" +
            "Content-Length: ${bytes.size}\r\n" +
            "Connection: close\r\n\r\n"
        output.write(head.toByteArray(Charsets.US_ASCII))
        output.write(bytes)
        output.flush()
    }
}
