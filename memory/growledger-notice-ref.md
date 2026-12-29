# GrowLedger Notice & Update Popup Reference (`krrish1411/GrowLedger`)

## Day-0 Action for User (Before Phase 25)
Open your local `GrowLedger` repository and paste:
1. Its `public/version.json` file contents
2. Its Update & Notice Popup React component (and version-comparison hook/utility)

inside the fenced sections below so Helium Medium mirrors GrowLedger's exact visual and behavioral pattern in **Phase 25**.

---

## Pasted GrowLedger `version.json` Reference
```json
// PASTE GrowLedger's public/version.json HERE (or leave empty to use the fallback spec below)
```

## Pasted GrowLedger Update & Notice Popup Component Reference
```tsx
// PASTE GrowLedger's Notice & Update Popup component HERE (or leave empty to use the fallback spec below)
```

---

## Fallback Spec (Used ONLY if the sections above are still empty during Phase 25)

If no pasted GrowLedger code is present above, Phase 25 MUST implement this exact GrowLedger-compatible contract:

### `public/version.json` Schema
```json
{
  "version": "0.1.0-beta.1",
  "versionCode": 2,
  "releasedAt": "2026-12-30",
  "downloadUrl": "https://github.com/krrish1411/AeroBackup/releases/latest",
  "apkUrl": "https://github.com/krrish1411/AeroBackup/releases/latest/download/AeroBackup-arm64-v8a.apk",
  "changelog": [
    "Initial Android Beta with Rust lossless engine (Zstd + FastCDC + Lossless JPEG XL)",
    "A-to-Z Tier 1 + Shizuku Tier 2 backup and Verify-Then-Purge cleaner"
  ],
  "notice": {
    "id": "welcome-beta-1",
    "enabled": true,
    "severity": "info",
    "title": "Welcome to AeroBackup Beta",
    "message": "Always verify your first .aerobackup archive before using Verify-Then-Purge. Report bugs on GitHub Issues.",
    "actionLabel": "View Release Notes",
    "actionUrl": "https://github.com/krrish1411/AeroBackup/releases"
  }
}
```

### Popup Behavior Rules
1. Fetch `https://krrish1411.github.io/AeroBackup/version.json?t=<timestamp>` with a 5-second `AbortController` timeout ONLY when the user has "Check for updates & notices" enabled (default ON, toggleable in Settings, fails silently when offline with zero error spam).
2. Compare semver + `versionCode` against `src/lib/version.ts`:
   - If remote `versionCode > APP_VERSION_CODE`: open accessible `@radix-ui/react-dialog` Update Modal displaying current vs new version badge, bullet changelog, **"Download APK"** CTA, and **"Later"** dismiss (remembers skipped version in `localStorage` until a newer version arrives).
   - If `notice.enabled === true` and `notice.id` is not in `localStorage` (`aerobackup_dismissed_notices`): display the styled Notice banner/modal with severity icon (`info` / `warn` / `critical`), message, optional action link, and **"Dismiss"** button.
3. Also expose a manual **"Check for Updates"** button in Settings that shows a `sonner` toast (`"You're on the latest version"` or opens the Update Modal).
