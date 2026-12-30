import { isNativeAndroid } from './nativeHelpers';
import { BiometricVault } from './nativePlugins';
import type { BiometricAvailability } from './types';

// In-memory web preview fallback (never persisted to localStorage).
let demoSavedPassphrase: string | null = null;

export const biometricBridge = {
  async isAvailable(): Promise<BiometricAvailability> {
    if (!isNativeAndroid()) {
      return { available: true, enrolled: true, reason: 'demo_ready' };
    }
    try {
      return await BiometricVault.isAvailable();
    } catch {
      return { available: false, enrolled: false, reason: 'unavailable' };
    }
  },

  async hasSavedPassphrase(): Promise<boolean> {
    if (!isNativeAndroid()) {
      return demoSavedPassphrase !== null && demoSavedPassphrase.length > 0;
    }
    try {
      const res = await BiometricVault.hasSavedPassphrase();
      return Boolean(res.hasSaved);
    } catch {
      return false;
    }
  },

  async savePassphrase(passphrase: string): Promise<boolean> {
    if (!passphrase) throw new Error('Password is required.');
    if (!isNativeAndroid()) {
      demoSavedPassphrase = passphrase;
      return true;
    }
    const res = await BiometricVault.savePassphrase({ passphrase });
    return Boolean(res.saved);
  },

  async unlockPassphrase(): Promise<string> {
    if (!isNativeAndroid()) {
      if (!demoSavedPassphrase) throw new Error('No saved password found.');
      return demoSavedPassphrase;
    }
    const res = await BiometricVault.unlockPassphrase();
    if (!res.passphrase) throw new Error('Fingerprint unlock returned an empty password.');
    return res.passphrase;
  },

  async clearPassphrase(): Promise<boolean> {
    if (!isNativeAndroid()) {
      demoSavedPassphrase = null;
      return true;
    }
    const res = await BiometricVault.clearPassphrase();
    return Boolean(res.cleared);
  },
};
