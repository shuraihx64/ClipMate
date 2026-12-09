import { AlertTriangle, Cpu } from 'lucide-react-native';
import { View } from 'react-native';

import { Text } from '@/components/ui/text';
import type { EngineUnavailableReason } from '@/hooks/use-engine-status';
import { useResolvedTheme } from '@/lib/theme/use-resolved-theme';

interface EngineNoticeProps {
  reason?: EngineUnavailableReason | null;
}

/**
 * Shown while the native engine cannot run.
 *
 * This is deliberately loud and specific: the app must never imply it can
 * download when it cannot. It disappears by itself once the native module
 * reports in.
 */
export function EngineNotice({ reason = 'not-in-build' }: EngineNoticeProps) {
  const { palette } = useResolvedTheme();
  const missingFromBuild = reason !== 'start-failed';

  return (
    <View className="gap-2 rounded-card border border-warning/40 bg-surface p-4">
      <View className="flex-row items-center gap-2">
        <AlertTriangle size={16} color={palette.warning} />
        <Text variant="section">Downloading is not available yet</Text>
      </View>
      <Text variant="caption" tone="muted">
        {missingFromBuild
          ? 'The media engine (yt-dlp, FFmpeg) is not built into this version. Validation and the interface are finished, but nothing will download until it is.'
          : 'The media engine is installed but did not start in this session. Downloads stay disabled until it answers.'}
      </Text>
      <View className="mt-1 flex-row items-center gap-2">
        <Cpu size={13} color={palette.fgMuted} />
        <Text variant="caption" tone="muted">
          {missingFromBuild ? 'Engine status: not installed' : 'Engine status: failed to start'}
        </Text>
      </View>
    </View>
  );
}
