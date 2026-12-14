/**
 * Display formatting. Pure, unit-tested, no i18n framework yet — the strings
 * are English and re-used verbatim by the cards and Settings.
 */

const UNITS = ['B', 'KB', 'MB', 'GB', 'TB'] as const;

export function formatBytes(bytes: number | null): string | null {
  if (bytes === null || !Number.isFinite(bytes) || bytes < 0) return null;
  if (bytes < 1024) return `${Math.round(bytes)} B`;

  let value = bytes;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < UNITS.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }

  const decimals = value >= 100 ? 0 : value >= 10 ? 1 : 2;
  return `${value.toFixed(decimals)} ${UNITS[unitIndex]}`;
}

export function formatSpeed(bytesPerSecond: number | null): string | null {
  const formatted = formatBytes(bytesPerSecond);
  return formatted ? `${formatted}/s` : null;
}

export function formatEta(seconds: number | null): string | null {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) return null;
  const total = Math.round(seconds);
  if (total < 60) return `${total}s left`;
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  if (minutes < 60) return `${minutes}m ${rest}s left`;
  const hours = Math.floor(minutes / 60);
  return `${hours}h ${minutes % 60}m left`;
}

export function formatDuration(seconds: number | null): string | null {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) return null;
  const total = Math.round(seconds);
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${rest.toString().padStart(2, '0')}`;
}

export function formatResolution(resolution: string | null): string | null {
  if (!resolution) return null;
  const trimmed = resolution.trim();
  if (!trimmed) return null;
  if (/^\d{3,4}p$/i.test(trimmed)) return trimmed.toLowerCase();
  const match = trimmed.match(/(\d{2,5})\s*[x?]\s*(\d{2,5})/i);
  if (match) {
    const h = Math.max(Number(match[1]), Number(match[2]));
    if (Number.isFinite(h) && h > 0) return `${h}p`;
  }
  const n = Number(trimmed);
  if (Number.isFinite(n) && n > 0) return `${Math.round(n)}p`;
  return trimmed;
}
