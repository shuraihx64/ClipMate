import { useMemo } from 'react';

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
 * each card subscribes only to its own id (RULES.md §6.4).
 */
export function JobRow({ job, onCancel, onRetry, onDismiss }: JobRowProps): React.ReactElement {
  const progress = useDownloadStore((state) => state.progress[job.id] ?? null);
  const handlers = useMemo(
    () => ({ onCancel, onRetry, onDismiss }),
    [onCancel, onRetry, onDismiss],
  );

  return <JobCard job={job} progress={progress} {...handlers} />;
}
