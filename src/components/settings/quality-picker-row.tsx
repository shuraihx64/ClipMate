import { Check, ChevronRight, SlidersHorizontal, X } from 'lucide-react-native';
import { useState } from 'react';
import { Modal, Pressable, View } from 'react-native';
import Animated, { FadeIn, SlideInDown } from 'react-native-reanimated';

import { SettingRow } from '@/components/settings/setting-row';
import { IconButton } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { useResolvedTheme } from '@/lib/theme/use-resolved-theme';
import { CEILING_OPTIONS } from '@/stores/settings-store';

const QUALITY_META: Record<number, { label: string; hint: string }> = {
  2160: { label: '2160p', hint: '4K Ultra HD' },
  1440: { label: '1440p', hint: '2K QHD' },
  1080: { label: '1080p', hint: 'Full HD' },
  720: { label: '720p', hint: 'HD' },
  480: { label: '480p', hint: 'SD' },
  360: { label: '360p', hint: 'Data saver' },
};

export interface QualityPickerRowProps {
  value: number;
  onChange: (height: number) => void;
}

export function QualityPickerRow({ value, onChange }: QualityPickerRowProps): React.ReactElement {
  const { palette } = useResolvedTheme();
  const [open, setOpen] = useState(false);

  const current = QUALITY_META[value] ?? { label: `${value}p`, hint: '' };

  return (
    <>
      <SettingRow
        icon={<SlidersHorizontal size={18} color={palette.fgMuted} />}
        title="Quality ceiling"
        description="Never downloads above this resolution"
        onPress={() => setOpen(true)}
        accessory={
          <View className="flex-row items-center gap-1.5">
            <Text variant="label" tone="primary">
              {current.label}
            </Text>
            <ChevronRight size={18} color={palette.fgMuted} />
          </View>
        }
      />

      <Modal visible={open} transparent animationType="none" onRequestClose={() => setOpen(false)}>
        <View className="flex-1 justify-end">
          <Animated.View entering={FadeIn.duration(180)} className="absolute inset-0">
            <Pressable className="flex-1" style={{ backgroundColor: 'rgba(0,0,0,0.25)' }} onPress={() => setOpen(false)} />
          </Animated.View>
          <Animated.View entering={SlideInDown.duration(220)} className="rounded-t-card border-t border-line bg-surface px-5 pb-8 pt-4">
            <Pressable onPress={(event) => event.stopPropagation()}>
              <View className="mb-3 flex-row items-center justify-between">
                <View>
                  <Text variant="section">Quality ceiling</Text>
                  <Text variant="caption" tone="muted">If nothing fits, the download fails instead of going higher.</Text>
                </View>
                <IconButton accessibilityLabel="Close quality picker" onPress={() => setOpen(false)} icon={<X size={20} color={palette.fgMuted} />} />
              </View>

              <View className="overflow-hidden rounded-card border border-line bg-bg">
                {CEILING_OPTIONS.map((height, index) => {
                  const selected = height === value;
                  const meta = QUALITY_META[height] ?? { label: `${height}p`, hint: '' };
                  return (
                    <Pressable
                      key={height}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      accessibilityLabel={`${meta.label} ${meta.hint}`}
                      onPress={() => { onChange(height); setOpen(false); }}
                      className={`min-h-[48px] flex-row items-center justify-between px-4 py-3 ${index > 0 ? 'border-t border-line' : ''} ${selected ? 'bg-surface-alt' : 'bg-transparent'}`}
                    >
                      <View className="flex-row items-center gap-2.5">
                        <Text variant="body" className="font-medium" tone={selected ? 'primary' : 'default'}>{meta.label}</Text>
                        {meta.hint ? <Text variant="caption" tone="muted">{meta.hint}</Text> : null}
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
