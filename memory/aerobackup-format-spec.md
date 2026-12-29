# `.aerobackup` v1 Portable Archive Specification

A single-file, streaming-friendly, deduplicated lossless container designed for identical byte-for-byte read/write across Android (JNI) and PC (Tauri v2).

## Byte Order
All multi-byte integers are **Little-Endian**.

## File Layout

### 1. Fixed Header (64 bytes, offset `0`)
| Offset | Size | Field | Value / Meaning |
| :--- | :--- | :--- | :--- |
| `0` | `4` | `magic` | ASCII `b"ABK1"` |
| `4` | `2` | `version_major` | `1u16` |
| `6` | `2` | `version_minor` | `0u16` |
| `8` | `4` | `flags` | Bit 0: `HAS_JXL_CHUNKS` · Bit 1: `HAS_ZSTD_DICT` · Bit 2: `ENCRYPTED_CHACHA20` (reserved `0` in v1.0) · Bit 3: `INCREMENTAL_LINK` (reserved `0` in v1.0) |
| `12` | `8` | `created_unix_ms` | UTC epoch milliseconds (`u64`) |
| `20` | `8` | `dict_offset` | Byte offset of optional Zstd dictionary (`0` if unused) |
| `28` | `4` | `dict_len` | Byte length of dictionary (`0` if unused) |
| `32` | `8` | `chunk_index_offset` | Byte offset of Chunk Index block (patched on finalize) |
| `40` | `8` | `manifest_offset` | Byte offset of Manifest block (patched on finalize) |
| `48` | `16` | `reserved` | Zero-filled `[0u8; 16]` for future v1.1/v2.0 fields |

### 2. Optional Zstd Dictionary Block (at `dict_offset`, length `dict_len`)
Raw trained Zstd dictionary bytes used by codec `0x02` (`ZSTD_DICT`) for tiny repetitive JSON records (SMS, Call Logs, Contacts, App Blueprints).

### 3. Deduplicated Chunk Data Stream (starts after Header + optional Dict)
Concatenated unique chunk frames keyed by the 32-byte `BLAKE3` digest of the **uncompressed** chunk bytes.
Each chunk frame layout:
- `codec (u8)`:
  - `0x00` = `RAW_PASSTHROUGH` (already compressed media/archives or JXL fallback)
  - `0x01` = `ZSTD_STREAM` (compressible documents, DBs, text)
  - `0x02` = `ZSTD_DICT` (small structured metadata `<= 64 KB` when dictionary present)
  - `0x03` = `JXL_LOSSLESS_JPEG` (lossless JPEG -> JXL; MUST pass round-trip `BLAKE3` verification at write time)
- `raw_len (u32)`: Uncompressed chunk byte length
- `stored_len (u32)`: Stored payload byte length
- `payload[stored_len]`: Encoded bytes

### 4. Chunk Index Table (at `chunk_index_offset`)
Framed as `index_stored_len (u32)` + Zstd-compressed payload containing serialized array of:
- `hash: [u8; 32]` (`BLAKE3` of uncompressed chunk)
- `offset: u64` (file offset of chunk frame)
- `stored_len: u32`
- `raw_len: u32`
- `codec: u8`

### 5. Manifest Block (at `manifest_offset`)
Framed as `manifest_stored_len (u32)` + Zstd-compressed UTF-8 JSON (`ArchiveManifest`):
- `archive_id`, `created_unix_ms`, `app_version`, `device_model`, `android_sdk`, `tier_used` (`1` or `2`)
- `total_original_bytes`, `total_stored_bytes`, `dedup_saved_bytes`, `jxl_saved_bytes`, `entry_count`
- `entries[]`: `{ archive_path, category, original_size, mtime_ms, file_blake3_hex, chunk_hashes_hex[] }`
- Allowed `category` values: `"sms"`, `"calls"`, `"contacts"`, `"photos"`, `"videos"`, `"docs"`, `"downloads"`, `"apks"`, `"app_blueprint"`, `"app_data"`, `"other"`.

### 6. Fixed Footer (48 bytes, at `file_len - 48`)
| Offset (from footer start) | Size | Field | Meaning |
| :--- | :--- | :--- | :--- |
| `0` | `8` | `chunk_index_offset` | Mirrors header `chunk_index_offset` |
| `8` | `8` | `manifest_offset` | Mirrors header `manifest_offset` |
| `16` | `4` | `manifest_stored_len` | Stored byte length of Manifest block |
| `20` | `24` | `footer_blake3` | First 24 bytes of `BLAKE3(header[0..64] || index_bytes || manifest_bytes)` |
| `44` | `4` | `tail_magic` | ASCII `b"1KBA"` |

## Instant Open & Atomic Write Guarantee
- Writers always stream to `<target>.aerobackup.tmp`, `sync_all()`, and atomically rename to `<target>.aerobackup`.
- Readers seek directly to `file_len - 48`, validate `1KBA`, load the Manifest only (`< 15 ms` on 20 GB files), and extract any single entry without touching unrelated chunks.
