# `memory/` — Persistent AI Engineering Memory Protocol

This folder keeps both **Helium Medium (Executor AI)** and **Neon (Reviewer AI)** 100% aligned across all 26 phases without losing context between chats.

## File Ownership & Read/Write Rules

| File | Purpose | Who Reads It | Who Updates It & When |
| :--- | :--- | :--- | :--- |
| `memory/project-state.md` | Live 26-Phase progress tracker, current version, completed commit SHAs, active blockers | Every AI at the start of EVERY phase & audit | Executor AI at the end of **EVERY phase** before commit; Reviewer AI notes blockers if NO-GO |
| `memory/architecture-decisions.md` | Locked ADRs (Rust core, lossless JXL, Capacitor 8, Shizuku, USB Link, Notice popup) | Executor AI during Wave 0, 1, 2, 5; Reviewer AI on every audit | Append-only when an engineering decision is locked or refined (never silently rewrite old ADRs) |
| `memory/aerobackup-format-spec.md` | Byte-level `.aerobackup` v1 binary specification (`ABK1` / `1KBA`) | Executor AI during Wave 1 (Phases 05–10), Wave 2 (Phase 12), Wave 3 (Phase 19); Reviewer AI | Only update if binary layout changes (requires Reviewer AI sign-off) |
| `memory/known-gotchas.md` | Battle-tested traps (Capacitor 8 double-IME, Android `accept="*/*"`, R8 JNI keep rules, `libjxl` NDK cache, WebView byte-passing ban) | Executor AI during Waves 1–6; Reviewer AI on every audit | Append whenever a real bug or CI gotcha is discovered and fixed |
| `memory/growledger-notice-ref.md` | Reference code & `version.json` schema copied from `krrish1411/GrowLedger` for the Notice & Update Popup | Executor AI during Phase 25 & Phase 26; Reviewer AI during Checkpoint #6 | User pastes GrowLedger code on Day 0; Executor AI never alters the reference |

## Golden Memory Rule
Never guess past decisions from memory or chat history—**read the exact `memory/*.md` file listed in your phase prompt**, and always keep `memory/project-state.md` truthful and synced with `git log`.
