package io.github.krrish1411.aerobackup

import java.io.BufferedOutputStream
import java.io.File
import java.net.URLEncoder
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Renders a self-contained HTML page (no external CDNs, no PIN in URLs) for PC browsers
 * accessing `http://127.0.0.1:47821/` via `adb forward`. Authenticates via `POST /api/auth`
 * which sets an `HttpOnly; SameSite=Strict` session cookie.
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

    fun send(output: BufferedOutputStream, archiveDir: File, authenticated: Boolean) {
        val styles = """body{font-family:system-ui,-apple-system,sans-serif;background:#f8fafc;color:#0f172a;margin:0;padding:24px}
.wrap{max-width:720px;margin:0 auto}
.card{background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:20px;margin-bottom:16px}
h1{font-size:20px;margin:0 0 6px}h2{font-size:15px;margin:0 0 12px}
.meta{font-size:12px;color:#475569;margin-top:2px}.empty{font-size:13px;color:#64748b}
.row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 0;border-top:1px solid #e2e8f0}
.row:first-of-type{border-top:0}
.btn{display:inline-block;background:#0d9488;color:#fff;text-decoration:none;font-size:13px;font-weight:600;padding:9px 14px;border-radius:10px;border:0;cursor:pointer}
.inp{padding:9px 12px;border:1px solid #cbd5e1;border-radius:10px;font-size:14px;letter-spacing:0.2em;width:140px}
.cats{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0 14px}.chip{display:inline-flex;align-items:center;gap:6px;background:#f1f5f9;border:1px solid #cbd5e1;border-radius:999px;padding:6px 10px;font-size:12px;cursor:pointer}
.status{font-size:13px;color:#0f766e;margin-top:10px}.err{color:#b91c1c}"""

        val bodyHtml = if (!authenticated) {
            """<div class="card"><h1>AeroBackup USB Link</h1><div class="meta">Enter the 6-digit PIN shown on your phone to unlock local USB transfer.</div>
<form id="authForm" style="margin-top:14px;display:flex;gap:10px;align-items:center">
<input id="pinInp" class="inp" type="password" inputmode="numeric" maxlength="6" placeholder="••••••" autocomplete="off" required>
<button class="btn" type="submit">Unlock</button></form>
<div class="status err" id="authErr"></div></div>
<script>
document.getElementById('authForm').onsubmit=async function(e){
e.preventDefault();const err=document.getElementById('authErr');err.textContent='';
const pin=document.getElementById('pinInp').value.trim();
try{const r=await fetch('/api/auth',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pin})});
if(r.ok){window.location.reload();}else{const j=await r.json().catch(()=>({}));err.textContent=j.error||'Invalid PIN';}}
catch(ex){err.textContent='Connection failed: '+ex.message;}};
</script>"""
        } else {
            val files = archiveDir
                .listFiles { f -> f.isFile && f.name.endsWith(".aerobackup", ignoreCase = true) }
                ?.sortedByDescending { it.lastModified() }
                ?: emptyList()
            val fmt = SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.US)
            val rows = if (files.isEmpty()) {
                """<p class="empty">No .aerobackup archives found on device yet.</p>"""
            } else {
                files.joinToString("\n") { f ->
                    val name = escapeHtml(f.name)
                    val hrefName = URLEncoder.encode(f.name, "UTF-8").replace("+", "%20")
                    val size = formatBytes(f.length())
                    val date = fmt.format(Date(f.lastModified()))
                    """<div class="row"><div><strong>$name</strong><div class="meta">$size &middot; $date</div></div>""" +
                        """<a class="btn" href="/api/download/$hrefName" download>Download</a></div>"""
                }
            }
            """<div class="card"><h1>AeroBackup USB Link</h1><div class="meta">Localhost ADB transfer &middot; Authenticated session &middot; Zero internet</div></div>
<div class="card"><h2>Direct-to-PC Live Backup (0 MB Phone Space)</h2>
<div class="meta">Streams selected folders straight over USB into a .zip on your PC without saving a copy on your phone.</div>
<div class="cats" id="cats">
<label class="chip"><input type="checkbox" value="photos" checked>Photos</label>
<label class="chip"><input type="checkbox" value="videos" checked>Videos</label>
<label class="chip"><input type="checkbox" value="docs" checked>Documents</label>
<label class="chip"><input type="checkbox" value="downloads" checked>Downloads</label>
<label class="chip"><input type="checkbox" value="recordings" checked>Recordings</label>
<label class="chip"><input type="checkbox" value="whatsapp">WhatsApp</label>
<label class="chip"><input type="checkbox" value="calls" checked>Call Logs</label>
<label class="chip"><input type="checkbox" value="contacts" checked>Contacts</label>
<label class="chip"><input type="checkbox" value="calendar" checked>Calendar</label>
<label class="chip"><input type="checkbox" value="apks" checked>APKs</label>
</div>
<button class="btn" id="streamBtn">Stream Backup Directly to PC (.zip)</button>
<div class="status" id="streamStatus"></div></div>
<div class="card"><h2>Archives on Phone (${files.size})</h2>$rows</div>
<div class="card"><h2>Upload Archive to Phone</h2>
<input id="f" type="file" accept=".aerobackup,*/*">
<button class="btn" id="u">Upload</button><div class="status" id="s"></div></div>
<script>
document.getElementById('streamBtn').onclick=function(){
const boxes=Array.from(document.querySelectorAll('#cats input:checked')).map(b=>b.value);
const st=document.getElementById('streamStatus');
if(!boxes.length){st.textContent='Select at least one category first.';return;}
st.textContent='Streaming .zip download directly to your PC Downloads folder...';
window.location.href='/api/stream-backup?categories='+encodeURIComponent(boxes.join(','));};
document.getElementById('u').onclick=async function(){
const inp=document.getElementById('f'),st=document.getElementById('s'),file=inp.files&&inp.files[0];
if(!file){st.textContent='Choose a .aerobackup file first.';return;}
st.textContent='Uploading '+file.name+'...';
try{const r=await fetch('/api/upload/'+encodeURIComponent(file.name),{method:'PUT',body:file});
const j=await r.json();st.textContent=j.ok?'Uploaded! Reload to see it listed.':'Error: '+(j.error||r.status);}
catch(e){st.textContent='Upload failed: '+e.message;}};
</script>"""
        }

        val html = """<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>AeroBackup USB Link</title>
<style>$styles</style></head><body><div class="wrap">$bodyHtml</div></body></html>"""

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
