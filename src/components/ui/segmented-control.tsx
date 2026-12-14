import { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { Text } from '@/components/ui/text';
import { useResolvedTheme } from '@/lib/theme/use-resolved-theme';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  icon?: (selected: boolean) => React.ReactNode;
}

export interface SegmentedControlProps<T extends string> {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Accessible group label, e.g. "Theme". */
  accessibilityLabel: string;
  disabled?: boolean;
}

/**
 * Segmented picker. Used where the option set is small and always visible;
 * anything larger belongs in a sheet.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
  disabled = false,
}: SegmentedControlProps<T>) {
  const { palette, theme } = useResolvedTheme();
  const [width, setWidth] = useState(0);
  const selectedIndex = Math.max(0, options.findIndex((option) => option.value === value));
  const x = useSharedValue(0);

  const segmentWidth = useMemo(() => {
    const inner = Math.max(0, width - 8); // p-1 on both sides
    return options.length > 0 ? inner / options.length : 0;
  }, [width, options.length]);

  useEffect(() => {
    x.value = withTiming(selectedIndex * segmentWidth, { duration: 180 });
  }, [selectedIndex, segmentWidth, x]);

  const indicatorStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }],
  }));

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      className="flex-row rounded-control bg-surface-alt p-1"
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
    >
      {segmentWidth > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              left: 4,
              top: 4,
              bottom: 4,
              width: segmentWidth,
              borderRadius: 7,
              backgroundColor: theme === 'light' ? `${palette.primary}2E` : `${palette.primary}1A`,
            },
            indicatorStyle,
          ]}
        />
      ) : null}
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ selected, disabled }}
            accessibilityLabel={option.label}
            disabled={disabled}
            onPress={() => onChange(option.value)}
            className={`min-h-[40px] flex-1 flex-row items-center justify-center gap-1.5 rounded-[7px] px-2 ${disabled ? 'opacity-50' : ''}`}
          >
            {option.icon ? option.icon(selected) : null}
            <Text
              variant="label"
              tone={selected ? 'primary' : 'muted'}
              numberOfLines={1}
              style={selected && theme === 'light' ? { color: palette.primaryPressed } : undefined}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
