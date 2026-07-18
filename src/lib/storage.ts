import type { StorageReport } from '../types';

export async function getStorageReport(): Promise<StorageReport> {
  if (!navigator.storage) return {};
  const [estimate, isPersistent] = await Promise.all([
    navigator.storage.estimate?.(),
    navigator.storage.persisted?.(),
  ]);
  return {
    usageBytes: estimate?.usage,
    quotaBytes: estimate?.quota,
    isPersistent,
  };
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (!navigator.storage?.persist) return false;
  return navigator.storage.persist();
}

export function formatBytes(bytes?: number): string {
  if (bytes === undefined) return 'Unavailable';
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unitIndex = 0;
  while (value >= 1_024 && unitIndex < units.length - 1) {
    value /= 1_024;
    unitIndex += 1;
  }
  return `${value.toFixed(unitIndex > 1 ? 1 : 0)} ${units[unitIndex]}`;
}
