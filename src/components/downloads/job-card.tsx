import { AlertCircle, ArrowDownToLine, Ban, CheckCircle2, Pause, Play, RotateCcw, X } from 'lucide-react-native';
import { Image } from 'expo-image';
import { memo, useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';


import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ProgressBar } from '@/components/ui/progress-bar';
import { Text } from '@/components/ui/text';
import { isActiveStatus, mediaTypeLabel, progressFraction } from '@/features/downloader/job';
import { jobStatusLabel, platformLabel } from '@/features/downloader/status-copy';
import { useResolvedTheme } from '@/lib/theme/use-resolved-theme';
import { formatBytes, formatEta, formatSpeed } from '@/lib/utils/format';
import type { DownloadJob, DownloadProgress } from '@/types/download';

export interface JobCardProps {
  job: DownloadJob;
  progress: DownloadProgress | null;
  onPause: () => void;
  onResume: () => void;
  onCancel: () => void;
  onRetry: () => void;
  onDismiss: () => void;
}

function DownloadingIcon({ color }: { color: string }): React.ReactElement {
  const y = useSharedValue(0);
  const opacity = useSharedValue(1);
  useEffect(() => {
    y.value = withRepeat(
      withSequence(
        withTiming(4, { duration: 500, easing: Easing.inOut(Easing.quad) }),
        withTiming(-2, { duration: 350, easing: Easing.out(Easing.quad) }),
        withTiming(0, { duration: 250, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      false,
    );
    opacity.value = withRepeat(
      withSequence(
        withTiming(0.45, { duration: 500, easing: Easing.inOut(Easing.quad) }),
        withTiming(1, { duration: 600, easing: Easing.out(Easing.quad) }),
      ),
      -1,
      false,
    );
  }, [opacity, y]);
  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: y.value }],
    opacity: opacity.value,
  }));
  return (
    <Animated.View style={style}>
      <ArrowDownToLine size={14} color={color} />
    </Animated.View>
  );
}

export const JobCard = memo(function JobCard({ job, progress, onPause, onResume, onCancel, onRetry, onDismiss }: JobCardProps): React.ReactElement {
  const { palette } = useResolvedTheme();
  const active = isActiveStatus(job.status);
  const [thumbLoadedUrl, setThumbLoadedUrl] = useState<string | null>(null);
  const thumbLoaded = !!job.thumbnailUrl && thumbLoadedUrl === job.thumbnailUrl;
  const paused = job.status === 'paused';

  const downloadedBytes = Math.max(0, progress?.downloadedBytes ?? job.downloadedBytes);
  const rawTotalBytes = progress?.totalBytes ?? null;
  // Guard against bad/partial total estimates (e.g. per-stream total shown as overall).
  const totalBytes = rawTotalBytes && rawTotalBytes >= downloadedBytes ? rawTotalBytes : null;
  const speed = paused ? null : formatSpeed(progress?.speedBytesPerSecond ?? null);
  const eta = paused ? null : formatEta(progress?.etaSeconds ?? null);
  const transferred = formatBytes(downloadedBytes > 0 ? downloadedBytes : null);
  const total = formatBytes(totalBytes);

  const fraction = progress
    ? totalBytes && totalBytes > 0
      ? Math.min(1, downloadedBytes / totalBytes)
      : null
    : progressFraction(job);

  const title = job.title ?? 'Preparing download';
  const label = jobStatusLabel(job.status);

  const statusIcon = active && !paused ? (
    <DownloadingIcon color={palette.primary} />
  ) : paused ? (
    <Pause size={13} color={palette.warning} />
  ) : job.status === 'failed' ? (
    <AlertCircle size={13} color={palette.danger} />
  ) : job.status === 'completed' ? (
    <CheckCircle2 size={13} color={palette.primary} />
  ) : (
    <Ban size={13} color={palette.fgMuted} />
  );

  return (
    <Card className="gap-3">
      <View className="flex-row items-start gap-3">
        <View
          className="items-center justify-center overflow-hidden rounded-control bg-surface-alt"
          style={{ width: 100, height: 52 }}
        >
          {!thumbLoaded ? (
            <View className="absolute inset-0 items-center justify-center">
              {statusIcon}
            </View>
          ) : null}
          {job.thumbnailUrl ? (
            <Image
              source={{ uri: job.thumbnailUrl }}
              style={{ width: 100, height: 52 }}
              contentFit="cover"
              transition={150}
              recyclingKey={job.id}
              onLoad={() => setThumbLoadedUrl(job.thumbnailUrl ?? null)}
              onError={() => setThumbLoadedUrl(null)}
            />
          ) : null}
        </View>
        <View className="flex-1 gap-1">
          <View className="flex-row items-start justify-between gap-2">
            <Text variant="body" className="font-medium flex-1" numberOfLines={2} ellipsizeMode="tail">
              {title}
            </Text>
          </View>
          <View className="flex-row items-center gap-1.5">
            {statusIcon}
            <Text variant="caption" tone="muted" numberOfLines={1} ellipsizeMode="tail" className="min-w-0 shrink">
              {label}
            </Text>
            {job.uploader ? (
              <Text variant="caption" tone="muted" numberOfLines={1} ellipsizeMode="tail" className="ml-auto min-w-0 max-w-[45%] shrink pl-3 text-right">
                {job.uploader}
              </Text>
            ) : null}
          </View>
        </View>
      </View>

      {(active || paused) ? (
        <View className="gap-2">
          <ProgressBar
            value={fraction}
            accessibilityLabel={`${label}${fraction === null ? '' : `, ${Math.round(fraction * 100)} percent`}`}
          />
          {(() => {
            const pct = fraction !== null ? Math.round(fraction * 100) : null;
            const finalizing = !paused && (pct === 100 || job.status === 'merging' || job.status === 'finalizing');
            if (finalizing) {
              return (
                <Text variant="numeric" tone="muted">
                  Finalizing...
                </Text>
              );
            }
            return (
              <View className="flex-row items-center justify-between gap-2">
                <Text variant="numeric" tone="muted">
                  {transferred && total
                    ? `${transferred} of ${total}${pct !== null ? ` (${pct}%)` : ''}`
                    : (transferred
                        ? `${transferred} downloaded`
                        : (paused ? 'Paused - tap Resume to continue' : 'Starting...'))}
                </Text>
                <Text variant="numeric" tone="muted">
                  {speed ?? ''}
                  {speed && eta ? ' • ' : ''}
                  {eta ?? ''}
                </Text>
              </View>
            );
          })()}
        </View>
      ) : null}

      {job.status === 'failed' ? (
        <Text variant="caption" tone="danger">
          {job.errorMessage ?? 'Something went wrong.'}
        </Text>
      ) : null}

      {paused && job.errorMessage ? (
        <Text variant="caption" tone="muted">
          {job.errorMessage}
        </Text>
      ) : null}

      {active && !paused ? (
        <View className="flex-row items-center justify-between gap-2">
          <View className="flex-row gap-2">
            <Button label="Pause" variant="secondary" size="sm" icon={<Pause size={15} color={palette.fg} />} onPress={onPause} className="self-start px-2 min-h-[34px] py-1" />
            <Button label="Cancel" variant="ghost" size="sm" icon={<X size={15} color={palette.fgMuted} />} onPress={onCancel} className="self-start px-2 min-h-[34px] py-1" />
          </View>
          <View className="rounded-full bg-surface-alt px-2 py-0.5"><Text variant="caption" tone="muted">{platformLabel(job.platform)} · {mediaTypeLabel(job)}</Text></View>
        </View>
      ) : null}

      {paused ? (
        <View className="flex-row items-center justify-between gap-2">
          <View className="flex-row gap-2">
            <Button label="Resume" size="sm" icon={<Play size={15} color={palette.onPrimary} />} onPress={onResume} className="self-start px-2 min-h-[34px] py-1" />
            <Button label="Cancel" variant="ghost" size="sm" icon={<X size={15} color={palette.fgMuted} />} onPress={onCancel} className="self-start px-2 min-h-[34px] py-1" />
          </View>
          <View className="rounded-full bg-surface-alt px-2 py-0.5"><Text variant="caption" tone="muted">{platformLabel(job.platform)} · {mediaTypeLabel(job)}</Text></View>
        </View>
      ) : null}

      {job.status === 'failed' ? (
        <View className="flex-row items-center justify-between gap-2">
          <View className="flex-row gap-2">
            <Button label="Retry" size="sm" icon={<RotateCcw size={15} color={palette.onPrimary} />} onPress={onRetry} className="self-start px-2 min-h-[34px] py-1" />
            <Button label="Dismiss" variant="ghost" size="sm" icon={<X size={15} color={palette.fgMuted} />} onPress={onDismiss} className="self-start bg-surface-alt px-2 min-h-[34px] py-1" />
          </View>
          <View className="rounded-full bg-surface-alt px-2 py-0.5"><Text variant="caption" tone="muted">{platformLabel(job.platform)} · {mediaTypeLabel(job)}</Text></View>
        </View>
      ) : null}

      {job.status === 'cancelled' ? (
        <View className="flex-row items-center justify-between gap-2">
          <View className="flex-row gap-2">
            <Button label="Retry" size="sm" icon={<RotateCcw size={15} color={palette.onPrimary} />} onPress={onRetry} className="self-start px-2 min-h-[34px] py-1" />
            <Button label="Dismiss" variant="ghost" size="sm" icon={<X size={15} color={palette.fgMuted} />} onPress={onDismiss} className="self-start bg-surface-alt px-2 min-h-[34px] py-1" />
          </View>
          <View className="rounded-full bg-surface-alt px-2 py-0.5"><Text variant="caption" tone="muted">{platformLabel(job.platform)} · {mediaTypeLabel(job)}</Text></View>
        </View>
      ) : null}
    </Card>
  );
});


