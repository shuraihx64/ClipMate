import Constants from 'expo-constants';

export interface AppUpdateInfo {
  currentVersion: string;
  latestVersion: string;
  updateAvailable: boolean;
  url: string;
}

export interface YtdlpUpdateInfo {
  currentVersion: string;
  latestVersion: string;
  updateAvailable: boolean;
  url: string;
}

function normalizeVersion(v: string): string {
  return v.trim().replace(/^v/i, '');
}

function compareVersions(a: string, b: string): number {
  const pa = normalizeVersion(a).split(/[.+-]/).map((n) => parseInt(n, 10) || 0);
  const pb = normalizeVersion(b).split(/[.+-]/).map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const da = pa[i] ?? 0;
    const db = pb[i] ?? 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  return 0;
}

export async function checkAppUpdate(): Promise<AppUpdateInfo> {
  const currentVersion = normalizeVersion(Constants.expoConfig?.version ?? '0.0.0');
  const url = 'https://api.github.com/repos/shuraihx64/clipmate/releases/latest';
  const res = await fetch(url, {
    headers: { Accept: 'application/vnd.github+json' },
  });
  if (res.status === 404) {
    return {
      currentVersion,
      latestVersion: currentVersion,
      updateAvailable: false,
      url: 'https://github.com/shuraihx64/clipmate/releases',
    };
  }
  if (!res.ok) throw new Error(`Update check failed (${res.status})`);
  const data = (await res.json()) as { tag_name?: string; html_url?: string; name?: string };
  const latestVersion = normalizeVersion(data.tag_name ?? data.name ?? currentVersion);
  return {
    currentVersion,
    latestVersion,
    updateAvailable: compareVersions(latestVersion, currentVersion) > 0,
    url: data.html_url ?? 'https://github.com/shuraihx64/clipmate/releases/latest',
  };
}

export async function checkYtdlpUpdate(currentVersionRaw: string): Promise<YtdlpUpdateInfo> {
  const currentVersion = normalizeVersion(currentVersionRaw || '0.0.0');
  const res = await fetch('https://pypi.org/pypi/yt-dlp/json');
  if (!res.ok) throw new Error(`yt-dlp update check failed (${res.status})`);
  const data = (await res.json()) as { info?: { version?: string } };
  const latestVersion = normalizeVersion(data.info?.version ?? currentVersion);
  return {
    currentVersion,
    latestVersion,
    updateAvailable: compareVersions(latestVersion, currentVersion) > 0,
    url: 'https://github.com/yt-dlp/yt-dlp/releases/latest',
  };
}
