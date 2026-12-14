import { Check, ChevronRight, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Modal, Pressable, View } from 'react-native';
import Animated, { Easing, FadeIn, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { SettingRow } from '@/components/settings/setting-row';
import { IconButton } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { useResolvedTheme } from '@/lib/theme/use-resolved-theme';

export interface PickerOption<T extends string | number> {
  value: T;
  label: string;
  hint?: string;
  icon?: (selected: boolean) => React.ReactNode;
}

export interface PickerRowProps<T extends string | number> {
  title: string;
  description: string;
  sheetSubtitle?: string;
  icon?: React.ReactNode;
  options: readonly PickerOption<T>[];
  value: T;
  onChange: (value: T) => void;
  divider?: boolean;
}

export function PickerRow<T extends string | number>({
  title,
  description,
  sheetSubtitle,
  icon,
  options,
  value,
  onChange,
  divider = false,
}: PickerRowProps<T>): React.ReactElement {
  const { palette } = useResolvedTheme();
  const [open, setOpen] = useState(false);
  const sheetY = useSharedValue(400);
  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: sheetY.value }] }));

  useEffect(() => {
    if (open) {
      sheetY.value = 400;
      sheetY.value = withTiming(0, { duration: 260, easing: Easing.out(Easing.cubic) });
    } else {
      sheetY.value = 400;
    }
  }, [open, sheetY]);

  const current = options.find((opt) => opt.value === value);

  return (
    <>
      <SettingRow
        divider={divider}
        icon={icon}
        title={title}
        description={description}
        onPress={() => setOpen(true)}
        accessory={
          <View className="flex-row items-center gap-1.5">
            <Text variant="label" tone="primary">
              {current?.label ?? String(value)}
            </Text>
            <ChevronRight size={18} color={palette.fgMuted} />
          </View>
        }
      />

      <Modal
        visible={open}
        transparent
        animationType="none"
        onRequestClose={() => setOpen(false)}
      >
        <View className="flex-1 justify-end">
          <Animated.View entering={FadeIn.duration(180)} className="absolute inset-0">
            <Pressable
              className="flex-1"
              style={{ backgroundColor: 'rgba(0,0,0,0.25)' }}
              onPress={() => setOpen(false)}
            />
          </Animated.View>
          <Animated.View
            style={sheetStyle}
            className="rounded-t-card border-t border-line bg-surface px-5 pb-8 pt-4"
          >
            <Pressable onPress={(event) => event.stopPropagation()}>
            <View className="mb-3 flex-row items-center justify-between">
              <View className="flex-1 pr-2">
                <Text variant="section">{title}</Text>
                {sheetSubtitle ? (
                  <Text variant="caption" tone="muted">
                    {sheetSubtitle}
                  </Text>
                ) : null}
              </View>
              <IconButton
                accessibilityLabel={`Close ${title.toLowerCase()} picker`}
                onPress={() => setOpen(false)}
                icon={<X size={20} color={palette.fgMuted} />}
              />
            </View>

            <View className="overflow-hidden rounded-card border border-line bg-bg">
              {options.map((option, index) => {
                const selected = option.value === value;
                return (
                  <Pressable
                    key={String(option.value)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    accessibilityLabel={option.hint ? `${option.label} ${option.hint}` : option.label}
                    onPress={() => {
                      onChange(option.value);
                      setOpen(false);
                    }}
                    className={`min-h-[48px] flex-row items-center justify-between px-4 py-3 ${
                      index > 0 ? 'border-t border-line' : ''
                    } ${selected ? 'bg-surface-alt' : 'bg-transparent'}`}
                  >
                    <View className="flex-row items-center gap-2.5">
                      {option.icon ? option.icon(selected) : null}
                      <Text variant="body" className="font-medium" tone={selected ? 'primary' : 'default'}>
                        {option.label}
                      </Text>
                      {option.hint ? <Text variant="caption" tone="muted">{option.hint}</Text> : null}
                    </View>
                    {selected ? <Check size={18} color={palette.primary} /> : null}
                  </Pressable>
                );
              })}
            </View>
            </Pressable>
          </Animated.View>
        </View>
      </Modal>
    </>
  );
}
