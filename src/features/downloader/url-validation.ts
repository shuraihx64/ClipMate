import type { Platform } from '@/features/downloader/types';

/**
 * URL intake. Rules live here and nowhere else: screens call `parseVideoUrl`
 * and render its result.
 *
 * See docs/SECURITY_AND_PRIVACY.md §3 and docs/DOWNLOAD_ENGINE.md §2.
 */

export type ParseFailureCode = 'INVALID_URL' | 'UNSUPPORTED_URL';

export interface ParsedVideoUrl {
  ok: true;
  /** Normalised URL, safe to pass to the native engine. */
  url: string;
  /**
   * Dedupe key: same platform video regardless of tracking parameters,
   * subdomain or trailing slash.
   */
  canonicalUrl: string;
  platform: Platform;
}

export interface ParseFailure {
  ok: false;
  code: ParseFailureCode;
}

export type ParseResult = ParsedVideoUrl | ParseFailure;

/** Hosts accepted without the leading `www.`. */
const FACEBOOK_HOSTS = new Set(['facebook.com', 'm.facebook.com', 'web.facebook.com', 'fb.watch']);
const TIKTOK_HOSTS = new Set(['tiktok.com', 'm.tiktok.com', 'vm.tiktok.com', 'vt.tiktok.com']);

/** Query parameters that identify a share, not a video. */
const TRACKING_PARAMS = new Set(['fbclid', '_r', '_t', 'is_from_webapp', 'ref', 'refer']);
const TRACKING_PREFIXES = ['utm_'];

const CONTROL_CHARS = /[\u0000-\u001F\u007F]/;

function platformFor(host: string): Platform | null {
  if (FACEBOOK_HOSTS.has(host)) return 'facebook';
  if (TIKTOK_HOSTS.has(host)) return 'tiktok';
  return null;
}

function isTracking(key: string): boolean {
  return TRACKING_PARAMS.has(key) || TRACKING_PREFIXES.some((prefix) => key.startsWith(prefix));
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
    // Fragment never identifies the video and could carry junk.
    parsed.hash = '';
  }

  const host = parsed.hostname.toLowerCase().replace(/\.$/, '').replace(/^www\./, '');
  const platform = platformFor(host);
  if (!platform) {
    return { ok: false, code: 'UNSUPPORTED_URL' };
  }

  // Drop tracking parameters while preserving the ones that identify the video.
  const kept = new URLSearchParams();
  parsed.searchParams.forEach((value, key) => {
    if (!isTracking(key)) kept.append(key, value);
  });

  const pathname = parsed.pathname.replace(/\/+$/, '');
  const search = kept.size > 0 ? `?${kept.toString()}` : '';
  const url = `${parsed.protocol}//${host}${pathname}${search}`;

  // Dedupe key: mobile and desktop subdomains are the same video. Short-link
  // hosts (fb.watch, vm./vt.tiktok.com) are kept because the path alone is the
  // identifier there.
  const canonicalHost = host.replace(/^m\./, '').replace(/^web\./, '');
  const canonicalUrl = `${parsed.protocol}//${canonicalHost}${pathname}${search}`;

  return {
    ok: true,
    url,
    canonicalUrl,
    platform,
  };
}
