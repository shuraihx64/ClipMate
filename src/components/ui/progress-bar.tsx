import { useEffect, useState } from 'react';
import { Animated, Easing, View } from 'react-native';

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
 * Determinate bar for known totals, sliding bar when the server does not report a
 * total. Never implies progress that was not measured: `value === null` is the
 * only indeterminate state.
 */
export function ProgressBar({ value, accessibilityLabel, height = 6, className }: ProgressBarProps) {
  const [slide] = useState(() => new Animated.Value(0));
  const indeterminate = value === null;

  useEffect(() => {
    if (!indeterminate) {
      slide.stopAnimation();
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(slide, {
          toValue: 1,
          duration: 1100,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(slide, {
          toValue: 0,
          duration: 1100,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [indeterminate, slide]);

  const clamped = value === null ? 0 : Math.min(1, Math.max(0, value));

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={indeterminate ? undefined : { min: 0, max: 100, now: Math.round(clamped * 100) }}
      className={cn('w-full overflow-hidden rounded-full bg-surface-alt', className)}
      style={{ height }}
    >
      {indeterminate ? (
        <Animated.View
          className="h-full w-1/3 rounded-full bg-primary"
          style={{
            transform: [
              {
                translateX: slide.interpolate({
                  inputRange: [0, 1],
                  outputRange: ['0%', '200%'],
                }),
              },
            ],
          }}
        />
      ) : (
        <View className="h-full rounded-full bg-primary" style={{ width: `${clamped * 100}%` }} />
      )}
    </View>
  );
}
