import type { Platform } from '@/features/downloader/types';

/**
 * URL intake. Rules live here and nowhere else: screens call `parseVideoUrl`
 * and render its result.
 */

export type ParseFailureCode = 'INVALID_URL' | 'UNSUPPORTED_URL';

export interface ParsedVideoUrl {
  ok: true;
  /** Normalised URL, safe to pass to the native engine. */
  url: string;
  /** Dedupe key: normalized URL used to prevent duplicate active jobs. */
  canonicalUrl: string;
  platform: Platform;
}

export interface ParseFailure {
  ok: false;
  code: ParseFailureCode;
}

export type ParseResult = ParsedVideoUrl | ParseFailure;

/** Query parameters that identify tracking, not the media. */
const TRACKING_PARAMS = new Set(['fbclid', '_r', '_t', 'is_from_webapp', 'ref', 'refer', 'feature', 'si']);
const TRACKING_PREFIXES = ['utm_'];
const CONTROL_CHARS = /[\u0000-\u001F\u007F]/;

function isTracking(key: string): boolean {
  return TRACKING_PARAMS.has(key) || TRACKING_PREFIXES.some((prefix) => key.startsWith(prefix));
}

function platformForHost(host: string): Platform {
  const h = host.toLowerCase().replace(/^www\./, '');
  if (h === 'fb.watch' || h.endsWith('facebook.com')) return 'facebook';
  if (h.endsWith('tiktok.com')) return 'tiktok';
  if (h.endsWith('youtube.com') || h === 'youtu.be') return 'youtube';
  if (h.endsWith('instagram.com')) return 'instagram';
  if (h.endsWith('x.com') || h.endsWith('twitter.com')) return 'x';
  if (h.endsWith('reddit.com') || h === 'redd.it') return 'reddit';
  const parts = h.split('.').filter(Boolean);
  const label = parts.length >= 2 ? parts[parts.length - 2] : parts[0];
  return (label || 'web').slice(0, 40);
}

export function parseVideoUrl(raw: string): ParseResult {
  const input = raw.trim();

  if (input.length === 0 || input.length > 2048 || CONTROL_CHARS.test(input)) {
    return { ok: false, code: 'INVALID_URL' };
  }

  let parsed: URL;
  try {
    parsed = new URL(input);
  } catch {
    return { ok: false, code: 'INVALID_URL' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, code: 'INVALID_URL' };
  }
  // Require https for safety; allow http only by upgrading? Better reject plain http.
  if (parsed.protocol !== 'https:') {
    return { ok: false, code: 'INVALID_URL' };
  }
  if (parsed.username !== '' || parsed.password !== '') {
    return { ok: false, code: 'INVALID_URL' };
  }
  if (parsed.port !== '' && parsed.port !== '443') {
    return { ok: false, code: 'INVALID_URL' };
  }
  if (parsed.hash !== '') {
    parsed.hash = '';
  }

  const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
  if (!host) {
    return { ok: false, code: 'INVALID_URL' };
  }

  // Block local/private-looking hosts.
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal') || !host.includes('.')) {
    return { ok: false, code: 'UNSUPPORTED_URL' };
  }

  const kept = new URLSearchParams();
  parsed.searchParams.forEach((value, key) => {
    if (!isTracking(key.toLowerCase())) kept.append(key, value);
  });

  const pathname = parsed.pathname.replace(/\/+$/, '') || '/';
  const search = kept.size > 0 ? `?${kept.toString()}` : '';
  const cleanHost = host.replace(/^www\./, '');
  const url = `https://${cleanHost}${pathname}${search}`;

  const canonicalHost = cleanHost.replace(/^m\./, '').replace(/^web\./, '').replace(/^mobile\./, '');
  const canonicalUrl = `https://${canonicalHost}${pathname}${search}`;

  return {
    ok: true,
    url,
    canonicalUrl,
    platform: platformForHost(host),
  };
}


