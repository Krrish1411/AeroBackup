export type HelpTopicId =
  | 'offline_vault'
  | 'encryption_password'
  | 'off_phone_copy'
  | 'access_mode'
  | 'lossless_compression'
  | 'smart_dedupe'
  | 'usb_transfer'
  | 'whatsapp_backup'
  | 'verify_purge'
  | 'app_cache_vs_data';

export interface HelpTopic {
  id: HelpTopicId;
  title: string;
  summary: string;
  bullets: string[];
  reassurance: string;
}

export const HELP_GLOSSARY: Record<HelpTopicId, HelpTopic> = {
  offline_vault: {
    id: 'offline_vault',
    title: 'What is a Local Backup Vault?',
    summary:
      'AeroBackup packs your chosen photos, chats, contacts, and apps into one protected backup file saved directly on your phone — never uploaded to any cloud server.',
    bullets: [
      'Works 100% without internet, Google account, or monthly subscription.',
      'You own the backup file and can copy it to your PC, USB drive, or SD card.',
    ],
    reassurance: 'Nothing ever leaves your phone unless you copy it yourself.',
  },
  encryption_password: {
    id: 'encryption_password',
    title: 'Why set a Backup Password?',
    summary:
      'A password locks your backup file with bank-grade encryption so nobody can read your photos, messages, or contacts even if they get the file.',
    bullets: [
      'Keep your password written down or saved on a Recovery Card.',
      'AeroBackup cannot reset or recover a forgotten password — only you hold the key.',
    ],
    reassurance: 'Zero backdoors: even the app creator cannot unlock your file.',
  },
  off_phone_copy: {
    id: 'off_phone_copy',
    title: 'Why copy the backup off your phone before formatting?',
    summary:
      'A Factory Reset wipes your phone’s entire internal storage — including the AeroBackup folder.',
    bullets: [
      'Always copy your backup file to a PC, pen drive, or SD card BEFORE resetting.',
      'After the reset, copy that file back onto the phone and tap Restore.',
    ],
    reassurance: 'If your backup is safely on your PC, your data survives any reset.',
  },
  access_mode: {
    id: 'access_mode',
    title: 'Standard Mode vs. Advanced Mode (Shizuku)',
    summary:
      'Android allows normal apps to back up photos, videos, documents, WhatsApp media, contacts, call logs, calendar, and installable app files.',
    bullets: [
      'Standard Mode works immediately on every Android phone with no computer needed.',
      'Advanced Mode (via Shizuku) unlocks deeper system items like SMS text threads, app data folders, and faster silent app installs.',
    ],
    reassurance: 'Most users are well-protected in Standard Mode — Advanced Mode is optional.',
  },
  lossless_compression: {
    id: 'lossless_compression',
    title: 'Does compression reduce photo or video quality?',
    summary:
      'No. AeroBackup uses lossless compression — every single pixel, photo date, and file byte comes back 100% identical after restore.',
    bullets: [
      'Saves storage space by packing redundant patterns without blurring or shrinking photos.',
      'Every restored file is checked automatically to confirm zero corruption.',
    ],
    reassurance: 'Your original camera quality stays untouched.',
  },
  smart_dedupe: {
    id: 'smart_dedupe',
    title: 'How does Smart Deduplication save space?',
    summary:
      'If the same photo or document appears in multiple folders (like Camera and WhatsApp), AeroBackup stores the file data only once while remembering all original locations.',
    bullets: [
      'Shrinks backup size without deleting anything from your phone.',
      'Restores every copy back to its exact folder automatically.',
    ],
    reassurance: 'Faster backups and smaller files with zero data loss.',
  },
  usb_transfer: {
    id: 'usb_transfer',
    title: 'How do I copy my backup to a PC?',
    summary:
      'You can plug in a normal USB cable and copy the Internal Storage/AeroBackup folder, or use High-Speed PC Link to transfer straight into a Chromium-based browser.',
    bullets: [
      'Direct-to-PC mode can back up your phone straight to your computer without using phone storage.',
      'Every transfer session is protected by a one-time 6-digit PIN.',
    ],
    reassurance: 'Transfers stay strictly between your phone and your own computer.',
  },
  whatsapp_backup: {
    id: 'whatsapp_backup',
    title: 'How does WhatsApp backup & restore work?',
    summary:
      'AeroBackup saves your WhatsApp photos, videos, voice notes, and local encrypted chat database folder.',
    bullets: [
      'Before backing up, open WhatsApp → Settings → Chats → Chat backup → tap Back Up locally.',
      'After formatting your phone, restore with AeroBackup FIRST, then install and verify WhatsApp so it detects your local chats.',
    ],
    reassurance: 'Works completely offline without Google Drive storage limits.',
  },
  verify_purge: {
    id: 'verify_purge',
    title: 'What is Verify & Free Space?',
    summary:
      'It checks that your selected files are safely stored and verified inside a healthy backup archive before deleting the original copies from your phone.',
    bullets: [
      'Never deletes a file unless its exact digital fingerprint matches the backup.',
      'Requires a deliberate press-and-hold confirmation to prevent accidental taps.',
    ],
    reassurance: 'You can restore purged items back onto your phone anytime.',
  },
  app_cache_vs_data: {
    id: 'app_cache_vs_data',
    title: 'App Cache vs. App Data',
    summary:
      'Cache is temporary clutter (thumbnails, preview files) that apps rebuild automatically. App Data holds your logins and personal settings.',
    bullets: [
      'Clearing cache frees space safely without logging you out.',
      'AeroBackup never wipes private app logins without your explicit choice.',
    ],
    reassurance: 'Safe cleaning keeps your accounts and personal files intact.',
  },
};
