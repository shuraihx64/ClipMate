import { parseVideoUrl } from '@/features/downloader/url-validation';

describe('parseVideoUrl', () => {
  describe('accepts supported links', () => {
    it.each([
      ['https://www.facebook.com/watch/?v=1234567890', 'facebook'],
      ['https://facebook.com/reel/1234567890', 'facebook'],
      ['https://m.facebook.com/watch?v=987', 'facebook'],
      ['https://web.facebook.com/share/v/abc123/', 'facebook'],
      ['https://fb.watch/abcDEF123/', 'facebook'],
      ['https://www.tiktok.com/@creator/video/7300000000000000000', 'tiktok'],
      ['https://tiktok.com/@creator/video/7300000000000000000', 'tiktok'],
      ['https://m.tiktok.com/@creator/video/7300000000000000000', 'tiktok'],
      ['https://vm.tiktok.com/ZMabcdef/', 'tiktok'],
      ['https://vt.tiktok.com/ZSabcdef/', 'tiktok'],
      ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'youtube'],
      ['https://youtu.be/dQw4w9WgXcQ', 'youtube'],
      ['https://www.instagram.com/reel/abc123/', 'instagram'],
      ['https://x.com/user/status/123', 'x'],
      ['https://www.reddit.com/r/videos/comments/abc/title/', 'reddit'],
      ['https://example.com/video/123', 'example'],
    ])('%s', (input, platform) => {
      const result = parseVideoUrl(input);
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.platform).toBe(platform);
      expect(result.url.startsWith('https://')).toBe(true);
    });
  });

  it('trims surrounding whitespace and strips a fragment', () => {
    const result = parseVideoUrl('  https://www.tiktok.com/@a/video/1#comments  ');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.url).toBe('https://tiktok.com/@a/video/1');
  });

  it('removes tracking parameters but keeps video-identifying ones', () => {
    const result = parseVideoUrl(
      'https://www.facebook.com/watch/?v=42&utm_source=share&fbclid=abc&is_from_webapp=1&_r=9',
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.url).toBe('https://facebook.com/watch?v=42');
    expect(result.canonicalUrl).toBe(result.url);
  });

  it('normalises subdomains and trailing slashes to one canonical form', () => {
    const a = parseVideoUrl('https://m.tiktok.com/@x/video/7/');
    const b = parseVideoUrl('https://www.tiktok.com/@x/video/7');
    expect(a.ok && b.ok).toBe(true);
    if (!a.ok || !b.ok) return;
    expect(a.canonicalUrl).toBe(b.canonicalUrl);
  });

  describe('rejects', () => {
    it.each([
      ['', 'INVALID_URL'],
      ['   ', 'INVALID_URL'],
      ['not a url', 'INVALID_URL'],
      ['ftp://facebook.com/v/1', 'INVALID_URL'],
      ['http://www.tiktok.com/@a/video/1', 'INVALID_URL'],
      ['https://user:pass@facebook.com/v/1', 'INVALID_URL'],
      ['https://facebook.com:8080/v/1', 'INVALID_URL'],
      ['https://facebook.com/v/1\nDROP TABLE', 'INVALID_URL'],
      ['https://localhost/video/1', 'UNSUPPORTED_URL'],
    ])('%s -> %s', (input, code) => {
      const result = parseVideoUrl(input);
      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.code).toBe(code);
    });
  });
});

