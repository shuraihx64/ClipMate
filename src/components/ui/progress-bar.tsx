import { View } from 'react-native';
import { ProgressBar as PaperProgressBar } from 'react-native-paper';

import { useResolvedTheme } from '@/lib/theme/use-resolved-theme';
import { cn } from '@/lib/utils/cn';

export interface ProgressBarProps {
  /** 0..1, or `null` when the total size is unknown (indeterminate). */
  value: number | null;
  /** Accessible description, e.g. "Downloading 42 percent". */
  accessibilityLabel?: string;
  height?: number;
  className?: string;
}

/**
 * Download progress indicator backed by react-native-paper's ProgressBar.
 * `value === null` means indeterminate (unknown total) — never fake progress.
 */
export function ProgressBar({ value, accessibilityLabel, height = 6, className }: ProgressBarProps) {
  const { palette } = useResolvedTheme();
  const indeterminate = value === null;
  const clamped = value === null ? 0 : Math.min(1, Math.max(0, value));

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={indeterminate ? undefined : { min: 0, max: 100, now: Math.round(clamped * 100) }}
      className={cn('w-full overflow-hidden rounded-full', className)}
    >
      <PaperProgressBar
        progress={indeterminate ? 0 : clamped}
        indeterminate={indeterminate}
        color={palette.primary}
        style={{ height, borderRadius: 999, backgroundColor: palette.surfaceAlt }}
      />
    </View>
  );
}
