import { memo, useCallback } from 'react';

import { JobCard } from '@/components/downloads/job-card';
import { useDownloadStore } from '@/stores/download-store';
import type { DownloadJob } from '@/types/download';

export interface JobRowProps {
  job: DownloadJob;
  onPause: (jobId: string) => void;
  onResume: (jobId: string) => void;
  onCancel: (jobId: string) => void;
  onRetry: (jobId: string) => void;
  onDismiss: (jobId: string) => void;
}

export const JobRow = memo(function JobRow({ job, onPause, onResume, onCancel, onRetry, onDismiss }: JobRowProps): React.ReactElement {
  const progress = useDownloadStore((state) => state.progress[job.id]);
  const handlePause = useCallback(() => onPause(job.id), [onPause, job.id]);
  const handleResume = useCallback(() => onResume(job.id), [onResume, job.id]);
  const handleCancel = useCallback(() => onCancel(job.id), [onCancel, job.id]);
  const handleRetry = useCallback(() => onRetry(job.id), [onRetry, job.id]);
  const handleDismiss = useCallback(() => onDismiss(job.id), [onDismiss, job.id]);

  return (
    <JobCard
      job={job}
      progress={progress ?? null}
      onPause={handlePause}
      onResume={handleResume}
      onCancel={handleCancel}
      onRetry={handleRetry}
      onDismiss={handleDismiss}
    />
  );
});
