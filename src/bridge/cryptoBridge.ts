import type { BackupCategoryId } from './types';

export const SENSITIVE_CATEGORIES: ReadonlyArray<BackupCategoryId> = [
  'contacts',
  'calls',
  'calendar',
  'sms',
  'whatsapp',
];

export type PassphraseStrength = 'empty' | 'weak' | 'fair' | 'strong';

export function hasSensitiveCategories(selected: BackupCategoryId[]): boolean {
  return selected.some((c) => SENSITIVE_CATEGORIES.includes(c));
}

export function measurePassphraseStrength(passphrase: string): PassphraseStrength {
  if (!passphrase) return 'empty';
  let score = 0;
  if (passphrase.length >= 8) score += 1;
  if (passphrase.length >= 12) score += 1;
  if (/[A-Z]/.test(passphrase) && /[a-z]/.test(passphrase)) score += 1;
  if (/\d/.test(passphrase) || /[^A-Za-z0-9]/.test(passphrase)) score += 1;
  if (score <= 1) return 'weak';
  if (score <= 2) return 'fair';
  return 'strong';
}

export function isPassphraseRequiredError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return /passphrase required/i.test(msg) || /code["']?\s*[:=]\s*-11/i.test(msg);
}

export function isInvalidPassphraseError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return /invalid passphrase/i.test(msg) || /code["']?\s*[:=]\s*-12/i.test(msg);
}

export function normalizeCryptoError(err: unknown): string {
  if (isPassphraseRequiredError(err)) {
    return 'This archive is encrypted. Enter its passphrase to unlock it.';
  }
  if (isInvalidPassphraseError(err)) {
    return 'Incorrect passphrase or corrupted encrypted block.';
  }
  return err instanceof Error ? err.message : 'Operation failed';
}
