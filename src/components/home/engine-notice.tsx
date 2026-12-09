import { AlertTriangle, Cpu } from 'lucide-react-native';
import { View } from 'react-native';

import { Text } from '@/components/ui/text';
import { useResolvedTheme } from '@/lib/theme/use-resolved-theme';

/**
 * Shown while the native engine is not part of the build.
 *
 * This is deliberately loud and specific: the app must never imply it can
 * download when it cannot. It disappears by itself once the native module
 * reports in.
 */
export function EngineNotice() {
  const { palette } = useResolvedTheme();

  return (
    <View className="gap-2 rounded-card border border-warning/40 bg-surface p-4">
      <View className="flex-row items-center gap-2">
        <AlertTriangle size={16} color={palette.warning} />
        <Text variant="section">Downloading is not available yet</Text>
      </View>
      <Text variant="caption" tone="muted">
        The media engine (yt-dlp, FFmpeg) is not built into this version. Validation and the
        interface are finished, but nothing will download until it is.
      </Text>
      <View className="mt-1 flex-row items-center gap-2">
        <Cpu size={13} color={palette.fgMuted} />
        <Text variant="caption" tone="muted">
          Engine status: not installed
        </Text>
      </View>
    </View>
  );
}
