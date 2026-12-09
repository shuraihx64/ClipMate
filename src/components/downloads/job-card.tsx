import { AlertCircle, Ban, CheckCircle2, Loader2, RotateCcw, X } from 'lucide-react-native';
import { memo, useCallback } from 'react';
import { View } from 'react-native';

import { SpinningIcon } from '@/components/ui/animated-icon';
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
  onCancel: () => void;
  onRetry: () => void;
  onDismiss: () => void;
}

/**
 * One row in Activity. Reads its own progress slice so a byte tick re-renders
 * this card only, never the whole screen (RULES.md Â§9.4).
 */
export const JobCard = memo(function JobCard({ job, progress, onCancel, onRetry, onDismiss }: JobCardProps): React.ReactElement {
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

  const statusIcon = active ? (
    <SpinningIcon>
      <Loader2 size={13} color={palette.primary} />
    </SpinningIcon>
  ) : job.status === 'failed' ? (
    <AlertCircle size={13} color={palette.danger} />
  ) : job.status === 'completed' ? (
    <CheckCircle2 size={13} color={palette.primary} />
  ) : (
    <Ban size={13} color={palette.fgMuted} />
  );

  return (
    <Card className="gap-3">
      <View className="flex-row items-start justify-between gap-3">
        <View className="flex-1 gap-1">
          <Text variant="body" className="font-medium" numberOfLines={2}>
            {title}
          </Text>
          <View className="flex-row items-center gap-1.5">
            {statusIcon}
            <Text variant="caption" tone="muted">
              {label}
              {job.uploader ? ` Â· ${job.uploader}` : ''}
            </Text>
          </View>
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
              {transferred && total ? `${transferred} of ${total}` : (transferred ?? 'Startingâ€¦')}
            </Text>
            <Text variant="numeric" tone="muted">
              {speed ?? ''}
              {speed && eta ? ' Â· ' : ''}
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
          onPress={onCancel}
          className="self-start"
        />
      ) : null}

      {job.status === 'failed' ? (
        <View className="flex-row gap-2">
          <Button
            label="Retry"
            size="sm"
            icon={<RotateCcw size={15} color={palette.onPrimary} />}
            onPress={onRetry}
            className="self-start"
          />
          <Button
            label="Dismiss"
            variant="ghost"
            size="sm"
            icon={<X size={15} color={palette.fgMuted} />}
            onPress={onDismiss}
            className="self-start"
          />
        </View>
      ) : null}

      {job.status === 'cancelled' ? (
        <Button
          label="Dismiss"
          variant="ghost"
          size="sm"
          icon={<X size={15} color={palette.fgMuted} />}
          onPress={onDismiss}
          className="self-start"
        />
      ) : null}
    </Card>
  );
});





