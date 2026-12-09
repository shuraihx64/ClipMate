import { memo, useCallback } from 'react';

import { JobCard } from '@/components/downloads/job-card';
import { useDownloadStore } from '@/stores/download-store';
import type { DownloadJob } from '@/types/download';

export interface JobRowProps {
  job: DownloadJob;
  onCancel: (jobId: string) => void;
  onRetry: (jobId: string) => void;
  onDismiss: (jobId: string) => void;
}

/**
 * Binds one job to its live progress slice. Kept separate from the screen so
 * each card subscribes only to its own id.
 */
export const JobRow = memo(function JobRow({ job, onCancel, onRetry, onDismiss }: JobRowProps): React.ReactElement {
  const progress = useDownloadStore((state) => state.progress[job.id]);
  const handleCancel = useCallback(() => onCancel(job.id), [onCancel, job.id]);
  const handleRetry = useCallback(() => onRetry(job.id), [onRetry, job.id]);
  const handleDismiss = useCallback(() => onDismiss(job.id), [onDismiss, job.id]);

  return (
    <JobCard
      job={job}
      progress={progress ?? null}
      onCancel={handleCancel}
      onRetry={handleRetry}
      onDismiss={handleDismiss}
    />
  );
});
