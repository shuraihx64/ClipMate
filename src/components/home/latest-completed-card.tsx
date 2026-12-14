import { Image } from 'expo-image';
import { Check, Film, Link, Play, Share2, X } from 'lucide-react-native';
import { memo } from 'react';
import { View } from 'react-native';

import { Button, IconButton } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { platformLabel } from '@/features/downloader/status-copy';
import { mediaTypeLabel } from '@/features/downloader/job';
import { useResolvedTheme } from '@/lib/theme/use-resolved-theme';
import { formatBytes, formatDuration, formatResolution } from '@/lib/utils/format';
import type { DownloadJob } from '@/types/download';

export interface LatestCompletedCardProps {
  job: DownloadJob;
  onPlay: (job: DownloadJob) => void;
  onShare: (job: DownloadJob) => void;
  onCopyUrl: (job: DownloadJob) => void;
  onDismiss: (job: DownloadJob) => void;
}

/** Latest successful download, shown on Home below the activity/progress area. */
export const LatestCompletedCard = memo(function LatestCompletedCard({
  job,
  onPlay,
  onShare,
  onCopyUrl,
  onDismiss,
}: LatestCompletedCardProps): React.ReactElement {
  const { palette } = useResolvedTheme();

  const meta = [
    platformLabel(job.platform),
    mediaTypeLabel(job),
    formatResolution(job.actualResolution),
    formatDuration(job.durationSeconds),
    formatBytes(job.fileSize),
  ].filter((part): part is string => Boolean(part));

  return (
    <Card className="gap-3 pt-4">
      <View className="flex-row items-start justify-between">
        <View className="flex-row items-center gap-2">
          <View
            className="h-5 w-5 items-center justify-center rounded-full"
            style={{ backgroundColor: '#22C55E' }}
          >
            <Check size={11} color="#FFFFFF" strokeWidth={2.5} />
          </View>
          <Text variant="section">Recently saved</Text>
        </View>
        <IconButton
          accessibilityLabel="Dismiss"
          onPress={() => onDismiss(job)}
          icon={<X size={16} color={palette.fgMuted} />}
          className="h-8 w-8 bg-surface-alt active:bg-surface"
        />
      </View>

      <View className="flex-row gap-3">
        <View
          className="items-center justify-center overflow-hidden rounded-thumb bg-surface-alt"
          style={{ width: 100, height: 52 }}
        >
          {job.thumbnailUrl ? (
            <Image
              source={{ uri: job.thumbnailUrl }}
              style={{ width: '100%', height: '100%' }}
              contentFit="cover"
              accessibilityIgnoresInvertColors
              transition={150}
            />
          ) : (
            <Film size={22} color={palette.fgMuted} />
          )}
        </View>

        <View className="flex-1 gap-1">
          <Text variant="body" className="font-medium" numberOfLines={2} ellipsizeMode="tail">
            {job.displayName ?? job.title ?? 'Untitled video'}
          </Text>
          <Text variant="caption" tone="muted">
            {meta.join(' · ')}
          </Text>
        </View>
      </View>

      <View className="flex-row items-center justify-between">
        <Button
          label="Play"
          size="sm"
          icon={<Play size={16} color={palette.onPrimary} />}
          onPress={() => onPlay(job)}
          className="self-center min-h-0 h-10 px-3 py-2"
        />
        <View className="flex-row items-center gap-1 rounded-full bg-surface-alt p-1">
          <IconButton
            accessibilityLabel="Copy source link"
            onPress={() => onCopyUrl(job)}
            icon={<Link size={18} color={palette.fg} />}
            className="h-9 w-9 bg-surface active:bg-surface-alt"
          />
          <IconButton
            accessibilityLabel="Share"
            onPress={() => onShare(job)}
            icon={<Share2 size={18} color={palette.fg} />}
            className="h-9 w-9 bg-surface active:bg-surface-alt"
          />
        </View>
      </View>
    </Card>
  );
});
