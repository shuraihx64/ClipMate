import {
  heightFromQuality,
  isActiveStatus,
  isTerminalStatus,
  progressFraction,
  qualityFromHeight,
} from '@/features/downloader/job';
import type { QualityCeiling } from '@/types/download';

describe('quality ceilings', () => {
  it('maps every pixel height to its token', () => {
    const heights = [2160, 1440, 1080, 720, 480, 360];
    for (const height of heights) {
      expect(heightFromQuality(qualityFromHeight(height))).toBe(height);
    }
  });

  it('has no pixel height for "best"', () => {
    expect(heightFromQuality('best')).toBeNull();
  });

  it('falls back to 1080 for an unexpected height', () => {
    expect(qualityFromHeight(999)).toBe('1080');
  });

  it('never returns a ceiling above the chosen token', () => {
    const qualities: QualityCeiling[] = ['2160', '1440', '1080', '720', '480', '360'];
    for (const quality of qualities) {
      expect(heightFromQuality(quality)).toBe(Number(quality));
    }
  });
});

describe('status groups', () => {
  it('treats queued work as active and finished work as terminal', () => {
    expect(isActiveStatus('queued')).toBe(true);
    expect(isActiveStatus('merging')).toBe(true);
    expect(isActiveStatus('completed')).toBe(false);

    expect(isTerminalStatus('completed')).toBe(true);
    expect(isTerminalStatus('cancelled')).toBe(true);
    expect(isTerminalStatus('downloading')).toBe(false);
  });
});

describe('progressFraction', () => {
  it('returns null before any bytes arrive', () => {
    expect(progressFraction({ status: 'downloading', progress: 0 })).toBeNull();
  });

  it('converts a percentage to 0..1', () => {
    expect(progressFraction({ status: 'downloading', progress: 50 })).toBe(0.5);
  });

  it('treats merging and finalizing as complete', () => {
    expect(progressFraction({ status: 'merging', progress: 97 })).toBe(1);
    expect(progressFraction({ status: 'finalizing', progress: 99 })).toBe(1);
  });

  it('never exceeds one', () => {
    expect(progressFraction({ status: 'downloading', progress: 250 })).toBe(1);
  });
});
