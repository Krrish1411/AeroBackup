# AGENTS.md — AeroBackup Engineering & Execution Contract

Read `DESIGN.md`, `docs/MASTER_BLUEPRINT.md`, and `memory/README.md` BEFORE planning or editing any file.

---

## 1. Project Identity & Core Architecture

- **App Name:** AeroBackup (`io.github.krrish1411.aerobackup`)
- **Archive Format:** `.aerobackup` (v1 single portable lossless deduplicated binary archive)
- **Target Phase 1 (Beta):** Android (Capacitor 8 + Kotlin Plugins + Rust `aerobackup-core` via `cargo-ndk` JNI) + GitHub Pages Welcome/Download Site.
- **Target Phase 2 (Future):** PC Companion (Tauri v2) reusing `core/aerobackup-core` and React UI.
- **Privacy Guarantee:** 100% local-first, zero telemetry, zero analytics, zero third-party cloud SDKs. The ONLY optional network request in the entire app is the user-controllable GitHub Pages `version.json` Update & Notice check.

---

## 2. Hard Engineering Guardrails (DO NOT VIOLATE)

1. **File Line Cap:** `<= 300` lines soft target, **`350` lines hard cap** per source file (`.ts`, `.tsx`, `.css`, `.rs`, `.kt`, `.java`). Run `npm run check:lines` before every commit. Split clean modules early.
2. **8 GB RAM Host Rule:** NEVER run heavy local `./gradlew assembleRelease` or full Android NDK cross-compiles locally unless explicitly requested by the user. Locally run `cargo fmt --check`, `cargo clippy`, `cargo test`, `npm run typecheck`, `npm run lint`, `npm run build`, and `npm run check:lines`. Offload Android APK + `cargo-ndk` packaging to GitHub Actions CI.
3. **Lockfile Hygiene:** Use `npm` (`package-lock.json`) ONLY. NEVER create `bun.lock`, `yarn.lock`, or `pnpm-lock.yaml`.
4. **Capacitor 8 Android Rules:**
   - Keep `MainActivity.java` minimal (only `registerPlugin(...)` + `super.onCreate`). NEVER add a manual `ViewCompat.setOnApplyWindowInsetsListener` to `android.R.id.content` (prevents Capacitor 8 double-IME blank slab bug).
   - Keep `android:windowSoftInputMode="adjustNothing"` in `AndroidManifest.xml`, `viewport-fit=cover` in `index.html`, and `SystemBars: { insetsHandling: 'css' }` in `capacitor.config.ts`.
   - On Android WebView file pickers for `.aerobackup`, ALWAYS set `accept="*/*"` and validate `ABK1` magic bytes + extension in code.
   - Call `StatusBar.setStyle()` ONLY when theme mode changes, never on every route navigation.
   - Enable `minifyEnabled true` + `shrinkResources true` in release `build.gradle` with explicit R8 keep rules for `@CapacitorPlugin`, `@PluginMethod`, custom `*Plugin` classes, JNI native methods in `AeroCoreNative`, Shizuku AIDL stubs, and `res/raw/keep.xml` for launcher/notification drawables.
   - Never commit `.jks`, `.keystore`, or `keystore.properties` (decode strictly from GitHub Secrets in CI).
5. **Rust Engine Safety & Memory Rules:**
   - Peak RAM during backup/restore MUST stay `<= 35 MB` via streaming buffers (`64 KB` I/O chunks). Never read whole media files into a `Vec<u8>`.
   - Lossless JPEG -> JPEG XL (`0x03`) MUST verify byte-exact reconstruction (`BLAKE3(decoded_jpg) == BLAKE3(original_jpg)`) or automatically fall back to `0x00` `RAW_PASSTHROUGH`. Zero lossy compression, zero silent corruption.
   - Never `.unwrap()` or `.expect()` in production Rust or JNI paths; return structured `AeroError` + stable integer codes.
   - Never pass raw file bytes or base64 blobs across the Capacitor JS bridge—pass ONLY file paths/URIs and compact JSON events (`<= 1 KB`).
6. **React & Bundle Performance Rules:**
   - Never pass fresh inline objects to React Context providers; use Zustand selector stores (`~3 KB`) for high-frequency progress/scanner slices.
   - Progressive slicing (`visibleCount = 100` + Load More) for large file/duplicate lists (500+ rows).
   - True `React.lazy()` on heavy routes/sheets (grep to ensure zero accidental static sibling imports).
   - Latin `.woff2` fonts only (`src/styles/fonts.css`, `<= 180 KB` total), custom responsive SVG charts (`useContainerWidth`, NO `recharts`/`chart.js`), `allowMixedContent: false`.
7. **GitHub Pages, Security & Release Hygiene:**
   - Official 2-job Pages pattern (`upload-pages-artifact@v4` in `build`, `deploy-pages@v4` in `deploy`).
   - `UsbLinkPlugin.kt` MUST bind strictly to `127.0.0.1` (loopback) with a rotating 6-digit PIN—never `0.0.0.0`.
   - Sync version numbers across `package.json`, `src/lib/version.ts`, `public/version.json`, and `android/app/build.gradle` (`versionName` + incremented `versionCode`).
   - Gitignore `local-prompts/` and scratch folders so they NEVER bundle into `dist/` or APKs.

---

## 3. Mandatory Phase Execution, Self-Audit, Commit & Push Protocol (Helium Medium Workflow)

This repository is built in **26 small, focused phases** so execution stays surgical and reviewer checkpoints stay clean. For EVERY single phase prompt you receive:

1. **Read First (Exact Scope):** Open and read ONLY the `Memory Files to Read` and `Repo Files to Open First` listed at the top of that phase `.md` file.
2. **Execute Zero-Skip:** Complete every Task ID and Sub-Task in the phase cleanly. Do not leave unwired UI buttons, TODO stubs, or skipped edge cases.
3. **Mandatory End-of-Phase Full-MD Re-Read & Verification Loop (REPEAT UNTIL 100% SATISFIED):**
   - **Step A (Re-Read Phase Prompt):** Re-read the ENTIRE current phase `.md` file from line 1 to the end. Check off every single Task (`A to Z`) against your actual created/modified files.
   - **Step B (Hard Shell Gate):** Run EVERY shell assertion and build/lint/test/line-cap command specified in that phase's Verification Block (`npm run typecheck`, `npm run lint`, `npm run check:lines`, `npm run build`, and `cargo fmt/clippy/test` when Rust was touched).
   - **Step C (Loop Condition):** If ANY task, assertion, warning, line cap, or edge case fails or looks incomplete, **DO NOT COMMIT OR PUSH**—fix it immediately and re-run Steps A & B from the top until 100% clean.
4. **Update Memory Files:** Update `memory/project-state.md` (check off the phase, record commit message/status) and append any new architectural discovery or gotcha to `memory/known-gotchas.md` or `memory/architecture-decisions.md` ONLY if relevant.
5. **Commit Locally AND Push to `origin main`:**
   - Once the verification loop exits 100% green:
     ```bash
     git add -A
     git commit -m "<exact phase commit message>"
     git push origin main
     ```
   - **NEVER create or push a release `git tag` (`v*`)** unless explicitly executing the Final Release step in Phase 26 after Neon Reviewer AI approval.
6. **Report Cleanly:** Reply with: (a) Files Created/Modified, (b) Exact Commit SHA + Push status, (c) Verification Gate outputs, and (d) Ready for next Phase (or Neon Checkpoint reminder!).
