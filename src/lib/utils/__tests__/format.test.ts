import { formatBytes, formatDuration, formatEta, formatSpeed } from '@/lib/utils/format';

describe('formatBytes', () => {
  it('returns null when the size is unknown', () => {
    expect(formatBytes(null)).toBeNull();
  });

  it('keeps small values in bytes', () => {
    expect(formatBytes(512)).toBe('512 B');
  });

  it('scales through the units', () => {
    expect(formatBytes(1024)).toBe('1.00 KB');
    expect(formatBytes(1024 * 1024)).toBe('1.00 MB');
    expect(formatBytes(1536 * 1024 * 1024)).toBe('1.50 GB');
  });

  it('drops decimals for large values', () => {
    expect(formatBytes(200 * 1024 * 1024)).toBe('200 MB');
  });

  it('rejects negatives and non-finite input', () => {
    expect(formatBytes(-1)).toBeNull();
    expect(formatBytes(Number.POSITIVE_INFINITY)).toBeNull();
  });
});

describe('formatSpeed', () => {
  it('appends per-second', () => {
    expect(formatSpeed(1024)).toBe('1.00 KB/s');
  });

  it('returns null when unknown', () => {
    expect(formatSpeed(null)).toBeNull();
  });
});

describe('formatEta', () => {
  it('formats seconds and minutes', () => {
    expect(formatEta(45)).toBe('45s left');
    expect(formatEta(90)).toBe('1m 30s left');
    expect(formatEta(3700)).toBe('1h 1m left');
  });

  it('returns null when unknown', () => {
    expect(formatEta(null)).toBeNull();
  });
});

describe('formatDuration', () => {
  it('formats m:ss', () => {
    expect(formatDuration(5)).toBe('0:05');
    expect(formatDuration(125)).toBe('2:05');
  });

  it('returns null when unknown', () => {
    expect(formatDuration(null)).toBeNull();
  });
});
