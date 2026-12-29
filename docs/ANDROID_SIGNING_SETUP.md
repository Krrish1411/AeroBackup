# Android Release Signing Keystore Setup

This guide explains how to sign AeroBackup release APKs built by `.github/workflows/android-release.yml` **without ever committing your private keystore to Git**.

## 1. Generate a Release Keystore (One-Time)

Run on your local PC and keep a backup copy offline (for example, in AegisVault):

```bash
keytool -genkey -v \
  -keystore aerobackup-release.jks \
  -keyalg RSA -keysize 4096 -validity 10000 \
  -alias aerobackup
```

## 2. Base64-Encode for GitHub Secrets (Linux / CachyOS)

```bash
base64 -w 0 aerobackup-release.jks > aerobackup-release.b64
```

## 3. Add the 4 GitHub Repository Secrets

Go to **GitHub → Repo Settings → Secrets and variables → Actions → New repository secret** and add:

| Secret Name | Value |
| :--- | :--- |
| `ANDROID_KEYSTORE_BASE64` | Full single-line contents of `aerobackup-release.b64` |
| `ANDROID_KEYSTORE_PASSWORD` | Your keystore password |
| `ANDROID_KEY_ALIAS` | `aerobackup` |
| `ANDROID_KEY_PASSWORD` | Your key password |

## 4. Safety Check

- `.gitignore` excludes `*.jks`, `*.keystore`, `*.b64`, and `keystore.properties` so private keys can never be committed.
- If `ANDROID_KEYSTORE_BASE64` is not set, `workflow_dispatch` builds cleanly fall back to an unsigned debug APK (`assembleDebug`) for testing.
