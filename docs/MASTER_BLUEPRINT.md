# AeroBackup — Master Architecture & Product Blueprint (v1.0-beta Android First)

> **Purpose of this document:** Any Reviewer AI (Neon), Executor AI (Helium Medium), or human contributor reading this file immediately understands the complete product vision, locked brainstorming decisions, confirmed tech stack, binary archive format, Android permission tiers, UI contract, and phased delivery roadmap of **AeroBackup**.

---

## 1. Product Vision & Confirmed Decisions

**AeroBackup** (`io.github.krrish1411.aerobackup`) is an open-source, production-grade, 100% local-first, zero-telemetry **highest-compression yet lightweight and low-resource A-to-Z backup + built-in storage analyzer & cleaner** app.

### Locked Brainstorming Decisions
| Decision Area | Locked Choice | Notes |
| :--- | :--- | :--- |
| **App Name & Repo** | `AeroBackup` (`krrish1411/AeroBackup`) | Public/production-grade GitHub Releases distribution |
| **Archive Extension** | `.aerobackup` | Single portable lossless archive in v1.0 |
| **Primary Target (v1.0-beta)** | **Android First** (Beta testing on physical Android device) | PC Companion (Tauri v2) planned in Phase 2 / v2.0 reusing the exact same Rust core |
| **Backup Destinations (v1)** | Phone Internal Storage (`Internal Storage/AeroBackup/`) + **PC over USB** (MTP copy OR high-speed `adb forward` loopback link) | Cloud/NAS optional later; zero mandatory cloud |
| **Android Access Level** | **Non-Root First** + **Shizuku Ready** + **PC USB ADB Ready** | Graceful 3-tier auto-detection; never requires root |
| **Compression Philosophy** | **100% Strict Lossless** | Includes **Lossless JPEG → JPEG XL (`libjxl`) in v1** with mandatory byte-exact round-trip `BLAKE3` guard |
| **Encryption** | Deferred to **v1.1** (`ChaCha20-Poly1305`) | Header flag bit 2 reserved in v1.0 format so v1.1 stays cleanly versioned |
| **Daily Incremental Snapshots** | Deferred to **v2.0** | Header flag bit 3 reserved in v1.0; v1.0 ships single portable `.aerobackup` with intra-archive deduplication |
| **Core Engine Language** | **Rust (`core/aerobackup-core`)** | Built as `rlib` + `cdylib` (JNI on Android via `cargo-ndk`; direct Rust crate on future Tauri v2 PC) |
| **UI Theme & Accents** | Light Mode default + Semantic Dark Mode + **5 User-Customizable WCAG-AA Accents** | Zero generic AI styling; strictly locked in `DESIGN.md` |
| **Storage Permissions** | **`MANAGE_EXTERNAL_STORAGE` (All Files Access)** enabled | Distributed via GitHub Releases APK (no Play Store restriction) for true A-to-Z backup & cleaner |
| **Web Deployment** | **GitHub Pages** (`krrish1411.github.io/AeroBackup/`) | Serves Welcome & APK Download landing page + `public/version.json` |
| **Notice & Update Popup** | **GrowLedger-style** static `version.json` check | Mirrors `krrish1411/GrowLedger` pattern (see `memory/growledger-notice-ref.md`) |

---

## 2. Complete Tech Stack & Architecture Layers

```text
┌────────────────────────────────────────────────────────────────────────────┐
│  SHARED PRESENTATION LAYER (React 19 + TypeScript + Vite + Tailwind CSS)   │
│  - Zustand selector stores (~3 KB) for live progress & scanner slices      │
│  - Approved UI Primitives: sonner, vaul, @number-flow/react, @radix-ui/*   │
│  - Custom Responsive SVG Charts (useContainerWidth ResizeObserver)         │
│  - Latin-only .woff2 fonts (Plus Jakarta Sans + JetBrains Mono, <=180 KB)  │
│  - Dual-Surface Boot: Web -> Welcome Site | Native -> Android App          │
└───────────────────────────────┬────────────────────────────────────────────┘
                                │ Typed Capacitor Bridge (Paths & JSON ONLY — ZERO file bytes!)
┌───────────────────────────────▼────────────────────────────────────────────┐
│  ANDROID NATIVE SHELL (Capacitor 8 + Custom Kotlin Plugins)                │
│  - MainActivity.java (Clean Cap 8 — NO duplicate WindowInsets listener)    │
│  - AeroBackupService.kt (ForegroundService dataSync — survives screen-off) │
│  - AeroCorePlugin.kt (JNI Bridge -> libaerobackup_core.so)                 │
│  - AndroidDataPlugin.kt (SMS, Call Logs, Contacts, APKs, Blueprints, SAF)  │
│  - ShizukuBridgePlugin.kt (Tier 2: Android/data, Android/obb, Silent APK)  │
│  - UsbLinkPlugin.kt (127.0.0.1:47821 PIN-gated PC USB ADB pull/push)       │
└───────────────────────────────┬────────────────────────────────────────────┘
                                │ C-ABI JNI (`libaerobackup_core.so`, arm64-v8a)
┌───────────────────────────────▼────────────────────────────────────────────┐
│  SHARED RUST CORE ENGINE (`core/aerobackup-core`)                          │
│  - Streaming `.aerobackup` v1 Container (`ABK1` / `1KBA`, <= 35 MB RAM)    │
│  - FastCDC Content-Defined Chunking + BLAKE3 Intra-Archive Deduplication   │
│  - Smart File-Aware Codec Router:                                          │
│      0x00 RAW_PASSTHROUGH (.mp4, .mkv, .zip, .apk, .webp, .heic, .mp3)     │
│      0x01 ZSTD_STREAM (Docs, DBs, Text, APKs raw metadata)                 │
│      0x02 ZSTD_DICT (Tiny structured SMS/Contacts/Call Logs JSON)          │
│      0x03 JXL_LOSSLESS_JPEG (libjxl + mandatory BLAKE3 byte-exact guard)   │
│  - Parallel Storage Analyzer + 3-Stage Exact Duplicate Finder (walkdir+rayon)│
└────────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Monorepo Directory Layout

```text
AeroBackup/
├── core/
│   └── aerobackup-core/
│       ├── Cargo.toml
│       ├── src/
│       │   ├── lib.rs
│       │   ├── error.rs
│       │   ├── format.rs
│       │   ├── codec.rs
│       │   ├── jxl_codec.rs
│       │   ├── archive_writer.rs
│       │   ├── archive_reader.rs
│       │   ├── scanner.rs
│       │   └── jni_bridge.rs
│       └── tests/
│           └── roundtrip_test.rs
├── src/
│   ├── main.tsx
│   ├── App.tsx
│   ├── lib/
│   │   ├── version.ts
│   │   ├── formatBytes.ts
│   │   └── useContainerWidth.ts
│   ├── styles/
│   │   ├── fonts.css
│   │   └── tokens.css
│   ├── store/
│   │   ├── useThemeStore.ts
│   │   ├── useAppStore.ts
│   │   ├── useBackupStore.ts
│   │   └── useCleanerStore.ts
│   ├── bridge/
│   │   ├── types.ts
│   │   ├── mockBridge.ts
│   │   └── aeroBridge.ts
│   ├── components/
│   │   ├── ui/
│   │   │   ├── BottomSheet.tsx
│   │   │   ├── KpiNumber.tsx
│   │   │   ├── SlidingTabs.tsx
│   │   │   ├── HoldConfirmButton.tsx
│   │   │   └── StatusBadge.tsx
│   │   ├── AppShell.tsx
│   │   └── UpdateNoticeModal.tsx
│   └── features/
│       ├── welcome/              # GitHub Pages Welcome Site + Interactive Compression Visualizer
│       ├── onboarding/           # Android 3-Step First-Run Onboarding
│       ├── dashboard/            # KPI Overview, Device Tier Status, Recent Archives, Quick Backup
│       ├── backup/               # A-to-Z Category Wizard, Compression Settings, Live Progress Sheet
│       ├── restore/              # .aerobackup Inspector, Verify, Single-File & Full Restore
│       ├── cleaner/              # Custom SVG Charts, Duplicate Hunter, Junk Tabs, Verify-Then-Purge
│       └── settings/             # Theme/5 Accents, Shizuku Diagnostics, PC USB ADB Link, About
├── android/
│   └── app/
│       ├── build.gradle
│       ├── proguard-rules.pro
│       └── src/main/
│           ├── AndroidManifest.xml
│           ├── res/raw/keep.xml
│           └── java/io/github/krrish1411/aerobackup/
│               ├── MainActivity.java
│               ├── AeroCoreNative.kt
│               ├── AeroBackupService.kt
│               ├── AeroCorePlugin.kt
│               ├── AndroidDataPlugin.kt
│               ├── SmsCallCollector.kt
│               ├── ContactsApkCollector.kt
│               ├── ShizukuBridgePlugin.kt
│               └── UsbLinkPlugin.kt
├── public/
│   └── version.json
├── docs/
│   └── MASTER_BLUEPRINT.md
├── memory/
│   ├── README.md
│   ├── project-state.md
│   ├── architecture-decisions.md
│   ├── aerobackup-format-spec.md
│   ├── known-gotchas.md
│   └── growledger-notice-ref.md
├── scripts/
│   └── check-lines.mjs
├── .github/workflows/
│   ├── ci.yml
│   ├── pages.yml
│   ├── android-release.yml
│   └── cleanup-runs.yml
├── AGENTS.md
├── DESIGN.md
└── README.md
```

---

## 4. A-to-Z Android Backup Capability Matrix

| Category | Data Covered | Tier Required | Restore Strategy |
| :--- | :--- | :--- | :--- |
| **SMS & MMS** | Full message thread JSON + timestamps + addresses | Tier 1 (`READ_SMS`) | Exportable JSON + default-SMS-handler restore guide/flow |
| **Call Logs** | Incoming/Outgoing/Missed history JSON | Tier 1 (`READ_CALL_LOG`, `WRITE_CALL_LOG`) | Native ContentResolver batch insert |
| **Contacts** | Structured JSON + standard `.vcf` (vCard 3.0) | Tier 1 (`READ_CONTACTS`, `WRITE_CONTACTS`) | Native Contacts provider / vCard import |
| **Photos & Videos** | Camera, Screenshots, Albums (`.jpg` lossless JXL; `.mp4`/`.heic` passthrough) | Tier 1 (`MANAGE_EXTERNAL_STORAGE`) | Byte-exact restore to original paths + MediaScanner refresh |
| **Documents & Downloads** | PDFs, Office files, ZIPs, custom folders | Tier 1 (`MANAGE_EXTERNAL_STORAGE`) | Byte-exact restore preserving folder hierarchy |
| **Installed APKs & Blueprints** | Base + split APK files + Play/F-Droid/GitHub metadata JSON | Tier 1 (`QUERY_ALL_PACKAGES`) | Tier 1: PackageInstaller intent · Tier 2 (Shizuku): Silent batch install |
| **App Media & External Data** | `Android/data/<pkg>` & `Android/obb/<pkg>` | Tier 2 (**Shizuku**) | Restored cleanly via Shizuku privileged file service |
| **Private `/data/data`** | Locked sandbox app databases | Tier 3 (Root — Future) | Transparently labeled as Root-only; App Blueprint reminds user of built-in app exports |

---

## 5. Built-in Storage Analyzer & Verify-Then-Purge Cleaner

1. **Zero-Lag Rust Scanner:** Single-pass parallel walk (`walkdir` + `rayon`) produces category totals (`Photos`, `Videos`, `Audio`, `Documents`, `APKs`, `Archives`, `WhatsApp/Telegram`, `Other`), top-50 largest files, old `.apk` installers, empty/corpse folders, and WhatsApp/Telegram Sent vs Received media splits.
2. **3-Stage Exact Duplicate Hunter:**
   - Stage 1: Group by exact byte size (eliminates 95%+ files with 0 I/O).
   - Stage 2: Hash first 4 KB + last 4 KB with `BLAKE3` (eliminates remaining non-matches).
   - Stage 3: Full streaming `BLAKE3` hash only on collisions (100% mathematically exact duplicates).
3. **Verify-Then-Purge (Flagship Safety Flow):**
   - User selects old videos, screenshots, WhatsApp media, or duplicates.
   - Step 1: Rust packs selected files into a verified `.aerobackup` archive.
   - Step 2: Rust runs cryptographic `BLAKE3` verification against the written archive.
   - Step 3: Only after `100% VERIFIED`, UI unlocks **Hold-to-Confirm (`1.2s` crimson fill)** to permanently delete the local originals and animate reclaimed GBs.

---

## 6. Performance, Memory & Security Budgets

- **Rust Core Peak RAM:** `<= 35 MB` via 64 KB streaming buffers (no full-file `Vec<u8>` reads on media).
- **Archive Inspect Latency:** `< 15 ms` on a 20 GB `.aerobackup` file via 48-byte tail footer seek.
- **Web Font Budget:** `<= 180 KB` total Latin `.woff2` (zero legacy `.woff`, zero Cyrillic/Vietnamese subsets).
- **Code Modularity:** `<= 300` lines soft target / **`350` lines hard cap** per source file (`npm run check:lines`).
- **Mobile Reflow Floor:** Zero horizontal overflow at `360px` width; `>= 44px` touch targets; WCAG AA `>= 4.5:1` contrast across Light, Dark, and all 5 accent presets.
- **Zero Telemetry:** No analytics, crash trackers, or third-party SDKs. The only network call is an optional, user-toggleable fetch of static `public/version.json` from GitHub Pages.
- **PC USB Link Security:** `UsbLinkPlugin.kt` binds strictly to `127.0.0.1:47821` (loopback only — never exposed on Wi-Fi LAN) and requires a rotating 6-digit session PIN displayed on phone.

---

## 7. Delivery Roadmap (7 Waves / 26 Small Phases)

- **Wave 0 (Phases 01–04):** Repo Bootstrap, Latin Fonts, Semantic Tokens (Light/Dark + 5 Accents), UI Primitives & Base CI
- **Wave 1 (Phases 05–10):** Rust Core Engine (`aerobackup-core`: Format, Codecs, Lossless JXL, FastCDC Dedup Writer, Reader/Verifier, Parallel Scanner, JNI & CI)
- **Wave 2 (Phases 11–15):** Android Capacitor 8 Shell, Foreground Service, Kotlin JNI, Tier 1 Collectors, Tier 2 Shizuku & `cargo-ndk` Signed APK Release CI
- **Wave 3 (Phases 16–19):** Core Android UI (Shell, Onboarding, Dashboard, A-to-Z Backup Wizard, Archive Inspector & Single-File/Full Restore)
- **Wave 4 (Phases 20–23):** Custom SVG Storage Analyzer, Exact Duplicate Hunter, Junk Views, Verify-Then-Purge & Settings/Accent Customizer
- **Wave 5 (Phases 24–25):** PC USB ADB Link Mode, GitHub Pages Welcome/Download Site & GrowLedger-Style Update/Notice Popup
- **Wave 6 (Phase 26):** Full 10-Gate Pre-Release QA Hardening, Version Parity & `v0.1.0-beta.1` Release Prep
