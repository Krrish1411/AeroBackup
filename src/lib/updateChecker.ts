import { APP_VERSION_CODE, VERSION_JSON_URL } from './version';

export interface RemoteNotice {
  id: string;
  enabled: boolean;
  severity: 'info' | 'warn' | 'critical';
  title: string;
  message: string;
  actionLabel?: string;
  actionUrl?: string;
}

export interface RemoteVersionInfo {
  version: string;
  versionCode: number;
  releasedAt: string;
  downloadUrl: string;
  apkUrl: string;
  changelog: string[];
  notice?: RemoteNotice;
}

const SKIPPED_VERSION_KEY = 'aerobackup_skipped_version_code';
const DISMISSED_NOTICES_KEY = 'aerobackup_dismissed_notices';

export async function fetchRemoteVersion(): Promise<RemoteVersionInfo | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 5000);
  try {
    const url = `${VERSION_JSON_URL}?t=${Date.now()}`;
    const res = await fetch(url, { signal: controller.signal, cache: 'no-store' });
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<RemoteVersionInfo>;
    if (typeof data.version !== 'string' || typeof data.versionCode !== 'number') {
      return null;
    }
    return {
      version: data.version,
      versionCode: data.versionCode,
      releasedAt: typeof data.releasedAt === 'string' ? data.releasedAt : '',
      downloadUrl: typeof data.downloadUrl === 'string' ? data.downloadUrl : '',
      apkUrl: typeof data.apkUrl === 'string' ? data.apkUrl : '',
      changelog: Array.isArray(data.changelog)
        ? data.changelog.filter((c): c is string => typeof c === 'string')
        : [],
      notice: data.notice,
    };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

export function getSkippedVersionCode(): number {
  try {
    return Number(window.localStorage.getItem(SKIPPED_VERSION_KEY) ?? '0') || 0;
  } catch {
    return 0;
  }
}

export function skipVersionCode(code: number): void {
  try {
    window.localStorage.setItem(SKIPPED_VERSION_KEY, String(code));
  } catch {
    // Ignore storage errors safely.
  }
}

export function isNoticeDismissed(id: string): boolean {
  try {
    const raw = window.localStorage.getItem(DISMISSED_NOTICES_KEY);
    if (!raw) return false;
    const arr = JSON.parse(raw) as unknown;
    return Array.isArray(arr) && arr.includes(id);
  } catch {
    return false;
  }
}

export function dismissNotice(id: string): void {
  try {
    const raw = window.localStorage.getItem(DISMISSED_NOTICES_KEY);
    const list = raw ? (JSON.parse(raw) as string[]) : [];
    if (!list.includes(id)) {
      list.push(id);
      window.localStorage.setItem(DISMISSED_NOTICES_KEY, JSON.stringify(list));
    }
  } catch {
    // Ignore storage errors safely.
  }
}

export function hasNewerVersion(remote: RemoteVersionInfo): boolean {
  return remote.versionCode > APP_VERSION_CODE;
}
