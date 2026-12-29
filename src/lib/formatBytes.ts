const BYTE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'] as const;

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 B';
  }

  let value = bytes;
  let unitIndex = 0;

  while (value >= 1024 && unitIndex < BYTE_UNITS.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }

  const decimals = unitIndex === 0 ? 0 : value >= 100 ? 0 : 1;
  return `${value.toFixed(decimals)} ${BYTE_UNITS[unitIndex]}`;
}

export function formatRatio(original: number, stored: number): string {
  if (
    !Number.isFinite(original) ||
    !Number.isFinite(stored) ||
    original <= 0 ||
    stored < 0
  ) {
    return '0.0%';
  }

  const deltaPercent = ((stored - original) / original) * 100;
  if (Math.abs(deltaPercent) < 0.05) {
    return '0.0%';
  }

  const prefix = deltaPercent > 0 ? '+' : '';
  return `${prefix}${deltaPercent.toFixed(1)}%`;
}

export function middleTruncate(text: string, maxLen = 36): string {
  if (!text) {
    return '';
  }

  const safeMax = Number.isFinite(maxLen) ? Math.floor(maxLen) : 36;
  if (safeMax <= 3 || text.length <= safeMax) {
    return text;
  }

  const available = safeMax - 1;
  const startLen = Math.ceil(available / 2);
  const endLen = Math.floor(available / 2);

  return `${text.slice(0, startLen)}…${text.slice(text.length - endLen)}`;
}
