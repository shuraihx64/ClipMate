import { useEffect, useState } from 'react';
import { Animated, Easing, Pressable } from 'react-native';

import { useResolvedTheme } from '@/lib/theme/use-resolved-theme';
import { cn } from '@/lib/utils/cn';

export interface SwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  accessibilityLabel: string;
  className?: string;
}

/**
 * Shadcn-style toggle switch (track + thumb), themed via NativeWind tokens.
 * Keeps a 48dp touch target while rendering a compact control.
 */
export function Switch({
  checked,
  onCheckedChange,
  disabled = false,
  accessibilityLabel,
  className,
}: SwitchProps) {
  const { theme } = useResolvedTheme();
  const [progress] = useState(() => new Animated.Value(checked ? 1 : 0));

  useEffect(() => {
    Animated.timing(progress, {
      toValue: checked ? 1 : 0,
      duration: 180,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [checked, progress]);

  const translateX = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [2, 22],
  });

  const thumbColor = checked ? '#FFFFFF' : theme === 'light' ? '#000000' : '#FFFFFF';

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={() => onCheckedChange(!checked)}
      hitSlop={8}
      className={cn(
        'h-[48px] w-[52px] justify-center',
        disabled && 'opacity-40',
        className,
      )}
    >
      <Animated.View
        className={cn(
          'h-[28px] w-[48px] rounded-full border',
          checked ? 'border-primary bg-primary' : 'border-line bg-surface-alt',
        )}
      >
        <Animated.View
          style={{ transform: [{ translateX }], backgroundColor: thumbColor }}
          className="mt-[2px] h-[22px] w-[22px] rounded-full shadow-sm"
        />
      </Animated.View>
    </Pressable>
  );
}