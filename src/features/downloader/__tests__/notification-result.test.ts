import { resultKindForStatus } from '@/features/downloader/notification-result';
import type { JobStatus } from '@/types/download';

const NON_TERMINAL: JobStatus[] = [
  'queued',
  'extracting',
  'downloading',
  'merging',
  'finalizing',
  'paused',
];

describe('resultKindForStatus', () => {
  it('uses a tick for success, a cross for failure and an exclamation for a cancellation', () => {
    expect(resultKindForStatus('completed')).toBe('success');
    expect(resultKindForStatus('failed')).toBe('error');
    expect(resultKindForStatus('cancelled')).toBe('warning');
  });

  it('posts no result notification while the job is still in flight or paused', () => {
    for (const status of NON_TERMINAL) {
      expect(resultKindForStatus(status)).toBeNull();
    }
  });
});
