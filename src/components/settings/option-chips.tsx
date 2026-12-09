import { Pressable, View } from 'react-native';

import { Text } from '@/components/ui/text';

export interface OptionChipsProps<T extends string | number> {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel: string;
}

/**
 * Wrapping pill group for option sets that are too wide for a segmented
 * control (quality ceilings). Selection is conveyed by fill plus weight, so
 * colour is never the only cue.
 */
export function OptionChips<T extends string | number>({
  options,
  value,
  onChange,
  accessibilityLabel,
}: OptionChipsProps<T>) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={accessibilityLabel} className="flex-row flex-wrap gap-2">
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={String(option.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            accessibilityLabel={option.label}
            onPress={() => onChange(option.value)}
            className={`min-h-[40px] min-w-[64px] items-center justify-center rounded-full px-4 ${
              selected ? 'bg-primary' : 'bg-surface-alt'
            }`}
          >
            <Text variant="label" tone={selected ? 'onPrimary' : 'muted'}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
