import { Capacitor } from '@capacitor/core';
import type { PluginListenerHandle } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { AeroCore, AndroidData, ShizukuBridge } from './nativePlugins';
import type { AccessTierStatus, ProgressCallback } from './types';

let lastStatusBarTheme: 'light' | 'dark' | null = null;

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform();
}

export async function setNativeStatusBarStyle(
  resolvedTheme: 'light' | 'dark'
): Promise<void> {
  if (!isNativeAndroid() || lastStatusBarTheme === resolvedTheme) return;
  lastStatusBarTheme = resolvedTheme;
  try {
    await StatusBar.setStyle({
      style: resolvedTheme === 'dark' ? Style.Dark : Style.Light,
    });
  } catch {
    // Ignore safely if StatusBar plugin is unavailable on specific WebViews.
  }
}

export async function mergeTierStatus(
  base?: Partial<AccessTierStatus>
): Promise<AccessTierStatus> {
  const tier = base ?? (await AndroidData.getTierStatus());
  const shizuku = await ShizukuBridge.getStatus().catch(() => ({
    installed: false,
    running: false,
    granted: false,
  }));
  return {
    tier1Granted: Boolean(tier.tier1Granted),
    allFilesGranted: Boolean(tier.allFilesGranted),
    smsGranted: shizuku.granted,
    callsGranted: Boolean(tier.callsGranted),
    contactsGranted: Boolean(tier.contactsGranted),
    calendarGranted: Boolean(tier.calendarGranted),
    shizukuInstalled: shizuku.installed,
    shizukuGranted: shizuku.granted,
    activeTier: shizuku.granted ? 2 : 1,
    deviceModel: tier.deviceModel,
    androidSdk: tier.androidSdk,
    totalCapacityBytes: tier.totalCapacityBytes,
    usedBytes: tier.usedBytes,
    freeBytes: tier.freeBytes,
    usageStatsGranted: Boolean(tier.usageStatsGranted),
  };
}

export async function withProgressListener<T>(
  jobId: string,
  onProgress: ProgressCallback | undefined,
  run: () => Promise<T>
): Promise<T> {
  const handle: PluginListenerHandle | null = onProgress
    ? await AeroCore.addListener('jobProgress', (ev) => {
        if (ev.jobId === jobId) onProgress(ev);
      })
    : null;
  try {
    return await run();
  } finally {
    await handle?.remove();
  }
}

export function parseJsonArray(raw: string): unknown[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
