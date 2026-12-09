import { X } from 'lucide-react-native';
import { View } from 'react-native';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ProgressBar } from '@/components/ui/progress-bar';
import { Text } from '@/components/ui/text';
import { isActiveStatus, progressFraction } from '@/features/downloader/job';
import { jobStatusLabel, platformLabel } from '@/features/downloader/status-copy';
import { useResolvedTheme } from '@/lib/theme/use-resolved-theme';
import { formatBytes, formatEta, formatSpeed } from '@/lib/utils/format';
import type { DownloadJob, DownloadProgress } from '@/types/download';

export interface JobCardProps {
  job: DownloadJob;
  /** Live event from the worker, when one is flowing. */
  progress: DownloadProgress | null;
  onCancel: (jobId: string) => void;
  onRetry: (jobId: string) => void;
  onDismiss: (jobId: string) => void;
}

/**
 * One row in Activity. Reads its own progress slice so a byte tick re-renders
 * this card only, never the whole screen (RULES.md §9.4).
 */
export function JobCard({ job, progress, onCancel, onRetry, onDismiss }: JobCardProps): React.ReactElement {
  const { palette } = useResolvedTheme();
  const active = isActiveStatus(job.status);

  const downloadedBytes = progress?.downloadedBytes ?? job.downloadedBytes;
  const totalBytes = progress?.totalBytes ?? null;
  const speed = formatSpeed(progress?.speedBytesPerSecond ?? null);
  const eta = formatEta(progress?.etaSeconds ?? null);
  const transferred = formatBytes(downloadedBytes > 0 ? downloadedBytes : null);
  const total = formatBytes(totalBytes);

  const fraction = progress
    ? totalBytes && totalBytes > 0
      ? Math.min(1, downloadedBytes / totalBytes)
      : null
    : progressFraction(job);

  const title = job.title ?? 'Preparing download';
  const label = jobStatusLabel(job.status);

  return (
    <Card className="gap-3">
      <View className="flex-row items-start justify-between gap-3">
        <View className="flex-1 gap-1">
          <Text variant="body" className="font-medium" numberOfLines={2}>
            {title}
          </Text>
          <Text variant="caption" tone="muted">
            {label}
            {job.uploader ? ` · ${job.uploader}` : ''}
          </Text>
        </View>
        <Badge label={platformLabel(job.platform)} />
      </View>

      {active ? (
        <View className="gap-2">
          <ProgressBar
            value={fraction}
            accessibilityLabel={`${label}${fraction === null ? '' : `, ${Math.round(fraction * 100)} percent`}`}
          />
          <View className="flex-row items-center justify-between gap-2">
            <Text variant="numeric" tone="muted">
              {transferred && total ? `${transferred} of ${total}` : (transferred ?? 'Starting…')}
            </Text>
            <Text variant="numeric" tone="muted">
              {speed ?? ''}
              {speed && eta ? ' · ' : ''}
              {eta ?? ''}
            </Text>
          </View>
        </View>
      ) : null}

      {job.status === 'failed' ? (
        <Text variant="caption" tone="danger">
          {job.errorMessage ?? 'Something went wrong.'}
        </Text>
      ) : null}

      {active ? (
        <Button
          label="Cancel"
          variant="secondary"
          size="sm"
          icon={<X size={16} color={palette.fg} />}
          onPress={() => onCancel(job.id)}
          className="self-start"
        />
      ) : null}

      {job.status === 'failed' ? (
        <View className="flex-row gap-2">
          <Button label="Retry" size="sm" onPress={() => onRetry(job.id)} className="self-start" />
          <Button
            label="Dismiss"
            variant="ghost"
            size="sm"
            onPress={() => onDismiss(job.id)}
            className="self-start"
          />
        </View>
      ) : null}

      {job.status === 'cancelled' ? (
        <Button
          label="Dismiss"
          variant="ghost"
          size="sm"
          onPress={() => onDismiss(job.id)}
          className="self-start"
        />
      ) : null}
    </Card>
  );
}
