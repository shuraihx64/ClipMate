import { Check, ChevronRight, X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Modal, Portal } from 'react-native-paper';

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

      <Portal>
        <Modal
          visible={open}
          onDismiss={() => setOpen(false)}
          contentContainerStyle={{ justifyContent: 'flex-end', margin: 0, flex: 1 }}
        >
          <Pressable className="flex-1 justify-end" onPress={() => setOpen(false)}>
            <Pressable
              onPress={(event) => event.stopPropagation()}
              className="rounded-t-card border-t border-line bg-surface px-5 pb-8 pt-4"
            >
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
          </Pressable>
        </Modal>
      </Portal>
    </>
  );
}
