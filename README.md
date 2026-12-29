# AeroBackup

**Lossless A-to-Z Android Backup, Storage Analyzer & Verify-Then-Purge Cleaner — Powered by Rust.**

- **Welcome & Download Site:** [krrish1411.github.io/AeroBackup](https://krrish1411.github.io/AeroBackup/)
- **Current Version:** `v0.1.0-beta.1` (`versionCode: 2`)
- **Privacy Guarantee:** 100% local-first, zero telemetry, zero analytics, zero cloud SDKs. The only optional network request is a user-toggleable check of static `version.json` on GitHub Pages.

---

## Capability Matrix

| Capability | Tier 1 (Standard, Non-Root) | Tier 2 (Shizuku, Non-Root) | PC USB Transfer |
| :--- | :---: | :---: | :---: |
| Photos, Videos, Docs, Downloads | Yes | Yes | MTP + ADB Link |
| SMS, Call Logs, Contacts (JSON + `.vcf`) | Yes | Yes | MTP + ADB Link |
| Installed APKs & App Blueprints | Yes (Intent install) | Yes (Silent batch install) | MTP + ADB Link |
| `Android/data` & `Android/obb` | — | Yes | MTP + ADB Link |
| Storage Analyzer & Exact Duplicates | Yes | Yes | — |
| Verify-Then-Purge (Hold-to-Confirm) | Yes | Yes | — |

## `.aerobackup` v1 Lossless Archive Format

- Single portable binary file (`ABK1` 64-byte header / `1KBA` 48-byte tail footer).
- **Streaming Rust core (`core/aerobackup-core`)** with `<= 35 MB` peak RAM via `64 KB` I/O buffers.
- **FastCDC + `BLAKE3` intra-archive deduplication** eliminates redundant WhatsApp/Telegram copies automatically.
- **Smart file-aware codec router:**
  - `0x00 RAW_PASSTHROUGH` for already-compressed videos/audio/archives/HEIC/WebP/PNG.
  - `0x01 ZSTD_STREAM` & `0x02 ZSTD_DICT` for documents, SMS, Call Logs, Contacts, and App Blueprints.
  - `0x03 JXL_LOSSLESS_JPEG` with **mandatory round-trip `BLAKE3` parity guard** (falls back to raw passthrough on any mismatch).
- **Instant footer-seek inspection (`< 15 ms`)** and atomic `.tmp` write + `sync_all()` + rename.

## Architecture & Security

- **Frontend:** React 18 + TypeScript + Vite + Tailwind CSS + Zustand + Latin-only `.woff2` fonts (`~90 KB`).
- **Native Shell:** Capacitor 8 Android (`io.github.krrish1411.aerobackup`) with R8 minification, `dataSync` Foreground Service, and strict IME inset hygiene.
- **PC USB ADB Link:** `UsbLinkPlugin.kt` binds strictly to `127.0.0.1:47821` (never exposed on Wi-Fi LAN) with a rotating 6-digit `SecureRandom` PIN.
- **Licensing Note:** Core crate is MIT-licensed. Enabling optional feature `jxl-vendored` (`build_jxl=true` in CI) links `jpegxl-rs` (`GPL-3.0-or-later`).

## Local Development

```bash
npm install
npm run typecheck && npm run lint && npm run check:lines && npm run build
```

Rust core verification:

```bash
cd core/aerobackup-core
cargo fmt --check
cargo clippy --all-targets -- -D warnings
cargo test
cargo check --features android-jni
```

Android release APKs are built in GitHub Actions (`.github/workflows/android-release.yml`). See [docs/ANDROID_SIGNING_SETUP.md](docs/ANDROID_SIGNING_SETUP.md) for signing secrets setup.

## Roadmap

- **v1.0-beta (Current):** Android Beta APK (`arm64-v8a`) + GitHub Pages site.
- **v1.1:** Optional `ChaCha20-Poly1305` archive encryption (header flag bit 2 reserved).
- **v2.0:** Daily incremental snapshots (flag bit 3 reserved) + PC Companion (Tauri v2) reusing `core/aerobackup-core`.
