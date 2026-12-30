# Project State — AeroBackup

- **Repository:** `krrish1411/AeroBackup`
- **Current Version:** `0.1.0-beta.1` (`versionCode: 2`)
- **Current Stage:** Ready for Neon Final Audit Checkpoint #6 -> `v0.1.0-beta.1` Tag
- **Active Target:** Android Beta APK (`arm64-v8a` + universal) + GitHub Pages Welcome Site
- **Deferred to v1.1:** Optional `ChaCha20-Poly1305` archive encryption (header flag bit 2 reserved)
- **Deferred to v2.0:** Daily incremental snapshots (flag bit 3 reserved) + PC Tauri v2 Desktop Companion

---

## 26-Phase Execution & Neon Checkpoint Tracker

### Wave 0: Repo Bootstrap, Design System & Base CI
- [x] Phase 01: Repo Hygiene, Dependencies, Version Source & Line-Cap Script (`commit: 945060d`)
- [x] Phase 02: Latin-Only Fonts & Semantic Design Tokens (Light/Dark + 5 WCAG-AA Accents) (`89.79 kB` total `.woff2`, `commit: 5ed921c`)
- [x] Phase 03: Theme/Accent Store & Typed Native Bridge + Dev Mock (`commit: b218352`)
- [x] Phase 04: Approved UI Primitive Wrappers, Preview Shell & Base CI (`commit: a453afc`)
- **[x] NEON REVIEWER CHECKPOINT #1 (Score: 98/100 — GO)**

### Wave 1: Rust Core Engine (`core/aerobackup-core`)
- [x] Phase 05: Rust Crate Scaffold (`rlib` + `cdylib`) & Typed `AeroError` (`commit: 676ea3c`)
- [x] Phase 06: `.aerobackup` v1 Binary Format (`ABK1`/`1KBA`) & Zstd/Raw Codec Router (`commit: 22c2090`)
- [x] Phase 07: Lossless JPEG -> JPEG XL (`libjxl`) Module with Byte-Exact `BLAKE3` Guard (`commit: 4cd0871`)
- [x] Phase 08: Streaming `FastCDC` + `BLAKE3` Deduplicating Archive Writer (`commit: 8915db4`)
- [x] Phase 09: Instant Footer-Seek Archive Inspector, Verifier & Single-File Extractor (`commit: 8d2f41a`)
- [x] Phase 10: Parallel Rust Storage Scanner, 3-Stage Duplicate Finder, JNI Bridge, Tests & Rust CI (`commit: e372f0c`, hardened: `8f55358`)
- **[x] NEON REVIEWER CHECKPOINT #2 (Score: 97/100 — GO)**

### Wave 2: Android Capacitor 8, Kotlin Plugins, Shizuku & Release CI
- [x] Phase 11: Capacitor 8 Android Shell, Clean `MainActivity.java`, Manifest, R8 & Keep Rules (`commit: d1ab841`)
- [x] Phase 12: Kotlin JNI Bridge (`AeroCoreNative`), Foreground Service & `AeroCorePlugin` (`commit: 464d368`)
- [x] Phase 13: Tier 1 Android Data Collectors (SMS, Call Logs, Contacts, APKs, App Blueprints) (`commit: 3f0a267`)
- [x] Phase 14: Tier 2 Shizuku Bridge (`Android/data`, `Android/obb`, Silent Batch APK Install) (`commit: d5ee881`)
- [x] Phase 15: Live Capacitor Bridge Wiring & `android-release.yml` (`cargo-ndk` + `libjxl` Signed APK) (`commit: d7e2187`, hardened: `94f9bfd`)
- **[x] NEON REVIEWER CHECKPOINT #3 (Score: 97/100 — GO, commit 94f9bfd)**

### Wave 3: Core Android UI (Shell, Onboarding, Backup & Restore)
- [x] Phase 16: Responsive App Shell, Lazy Routing & 3-Step Android Onboarding (`commit: a1bf191`)
- [x] Phase 17: Dashboard Screen (KPI Cards, Device Tier Status, Recent Archives) (`commit: 43763fa`)
- [x] Phase 18: A-to-Z Backup Wizard & Live Progress Bottom Sheet (`commit: 75655ad`)
- [x] Phase 19: Archive Inspector, Integrity Verify & Single-File / Full Restore (`commit: 8af763b`, hardened: `1afc918`)
- **[x] NEON REVIEWER CHECKPOINT #4 (Score: 97/100 — GO, commit 1afc918)**

### Wave 4: Built-in Storage Analyzer, Cleaner & Verify-Then-Purge
- [x] Phase 20: Custom Responsive SVG Storage Charts (`useContainerWidth`) & Analyzer Hub (`commit: 19b62de`)
- [x] Phase 21: Exact Duplicate Hunter & Junk Tabs (Large Files, APKs, Corpses, WhatsApp/Telegram) (`commit: 324309a`)
- [x] Phase 22: Verify-Then-Purge Cryptographic Workflow with Hold-to-Confirm (`commit: 76c5740`)
- [x] Phase 23: Settings Screen, 5-Accent Customizer & Shizuku Diagnostics (`commit: 635eacc`, hardened: `b8f26ab`)
- **[x] NEON REVIEWER CHECKPOINT #5 (Score: 98/100 — GO, commit b8f26ab)**

### Wave 5: PC USB ADB Link, GitHub Pages Welcome Site & Update/Notice Popup
- [x] Phase 24: `UsbLinkPlugin.kt` (Loopback `127.0.0.1:47821` + Session PIN) & PC USB Link UI (`commit: 55fec5c`)
- [x] Phase 25: GitHub Pages Welcome/Download Page, `pages.yml` & GrowLedger-Style Update/Notice Popup (`commit: b36687c`)

### Wave 6: Final QA Hardening & Beta Release
- [x] Phase 26: 10-Gate Pre-Release QA Hardening, README, Version Sync & `v0.1.0-beta.1` Prep (`commit: chore(phase-26)`)
- **[x] NEON FINAL RELEASE AUDIT CHECKPOINT #6 (Score: 97/100 — FULL GO, commit d9e3bbb)**

### 95+/100 Surgical Hardening Pass (`0.1.0-beta.1` / `versionCode: 2` kept unchanged)
- [x] Phase 1: Core Rust Engine — `XChaCha20-Poly1305` + Argon2id encryption, compact base64 chunk index (backward-compatible), bounded min-heap scanner RAM, exact WhatsApp path-segment filter, Folder Mode `mtime_ms` restore, 32 MiB JXL cap (`commit: 93c9886`, `22/22` Rust tests green)
- [x] Phase 2: Android Native Backup & Restore Completeness — JNI passphrase wiring + `MediaScannerConnection` cleanup (`AeroCoreArgs.kt`), `purged/` + true `skip`/`rename` SHA-256 restore, email-only contacts + vCard 3.0 escaping + tail-10 dedup, `body`-last SMS parser + `SmsRestoreEngine.kt`, sequential `CountDownLatch` APK queue, Shizuku `chown`/`restorecon`, `ConcurrentHashMap` multi-job service (`commit: d25678f`, `check:lines` green; Gradle skipped locally — no Android SDK on host)
- [x] Phase 3: Android External Picker Cache Hygiene & USB Link Security + Streaming Hardening — `PickedArchiveCache.kt` (`clearPickedCache`, 1h prune on `load()`, 4 MB copy progress), `UsbLinkAuth.kt` (constant-time PIN, 5-fail 60s HTTP 429 lockout, `POST /api/auth` `HttpOnly; SameSite=Strict` cookie + `X-Aero-Token`/`X-Aero-Pin`), zero `?pin=` URLs, `soTimeout = 0` streaming routes, `calendar`/`recordings`/`whatsapp`/`custom_folders` live stream backup (`commit: 08f3cca`, `check:lines` green; Gradle skipped locally — no Android SDK on host)
- [x] Phase 4: Frontend Bridge, Stores & Internal Feature Interconnectivity — Telegram 0-byte fix, end-to-end `XChaCha20-Poly1305` passphrase UI (`cryptoBridge.ts`, `BackupEncryptionCard.tsx`, `PassphrasePromptSheet`), live Verify/Restore progress + Cancel (`RestoreProgressSheet.tsx`), SMS Threads (Tier 2) restore toggle & receipt, single-pass Verify-Then-Purge (`purgeBridge.ts`), real Cleaner scan Cancel (no fake `setTimeout` progress), full `backupEstimate.ts` + 90% free-space warning, live `SettingsView` `getEngineInfo()` (`commit: d42d5d9`, `tsc`, `eslint`, `vite build`, `check:lines` 100% green)
- [x] Phase 5: UI/UX Polish, Dialog Accessibility & Honest Tier 1/Tier 2 Copy — aligned Tier 1 (Contacts, Call Logs & Calendar) vs. Tier 2 Shizuku (SMS Threads & `Android/data`) copy across `DashboardView`, `OnboardingFlow`, `WelcomePage`; migrated `FilePreviewSheet` & `CategoryDrilldownSheet` to Vaul `Drawer` with `44px` (`h-11 w-11`) buttons & explanatory empty state; added Onboarding Back buttons & expandable 3-step Shizuku guide (`commit: fb8ba46`, `tsc`, `eslint`, `vite build`, `check:lines` 100% green)
- [x] Phase 6: Vitest Unit Suite, PR CI Hardening & Single Final Push — added `vitest` (`4/4` tests green in `nativeMappers.test.ts` & `backupEstimate.test.ts`), added `npm test` + `android-compile` Gradle job to `.github/workflows/ci.yml`; version kept at `0.1.0-beta.1` (`versionCode: 2`) per user request
