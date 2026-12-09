import { Pressable, View } from 'react-native';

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
}: SegmentedControlProps<T>) {
  const { palette } = useResolvedTheme();

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      className="flex-row rounded-control bg-surface-alt p-1"
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            accessibilityLabel={option.label}
            onPress={() => onChange(option.value)}
            style={selected ? { backgroundColor: `${palette.primary}1A` } : undefined}
            className="min-h-[40px] flex-1 flex-row items-center justify-center gap-1.5 rounded-[7px] px-2"
          >
            {option.icon ? option.icon(selected) : null}
            <Text variant="label" tone={selected ? 'primary' : 'muted'} numberOfLines={1}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
