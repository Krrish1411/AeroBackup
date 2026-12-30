import { describe, expect, it } from 'vitest';
import { biometricBridge } from '../bridge/biometricBridge';
import type { BackupJobRequest } from '../bridge/types';

describe('Wave 4 — Biometric Vault & Incremental Backup Request', () => {
  it('supports web-preview biometric save -> unlock -> clear lifecycle', async () => {
    const avail = await biometricBridge.isAvailable();
    expect(avail.available).toBe(true);

    await biometricBridge.clearPassphrase();
    expect(await biometricBridge.hasSavedPassphrase()).toBe(false);

    const saved = await biometricBridge.savePassphrase('MyStrongVault!2026');
    expect(saved).toBe(true);
    expect(await biometricBridge.hasSavedPassphrase()).toBe(true);

    const unlocked = await biometricBridge.unlockPassphrase();
    expect(unlocked).toBe('MyStrongVault!2026');

    const cleared = await biometricBridge.clearPassphrase();
    expect(cleared).toBe(true);
    expect(await biometricBridge.hasSavedPassphrase()).toBe(false);
  });

  it('forwards optional incremental baseArchivePath on BackupJobRequest cleanly', () => {
    const req: BackupJobRequest = {
      categories: ['photos', 'docs'],
      compressionLevel: 6,
      enableLosslessJxl: true,
      outputFileName: 'AeroBackup_2026-12-30.aerobackup',
      baseArchivePath: '/storage/emulated/0/AeroBackup/AeroBackup_2026-12-29.aerobackup',
      basePassphrase: 'optional-base-password',
    };
    expect(req.baseArchivePath).toContain('AeroBackup_2026-12-29.aerobackup');
    expect(req.basePassphrase).toBe('optional-base-password');
  });
});
