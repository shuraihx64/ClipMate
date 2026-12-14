import { Check, Moon, MoonStar, Smartphone, Sun } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { PALETTES, type ThemeMode } from '@/lib/theme/tokens';
import { useResolvedTheme } from '@/lib/theme/use-resolved-theme';

interface ThemeCardOption {
  value: ThemeMode;
  label: string;
  previewBg: string;
  previewSurface: string;
  previewPrimary: string;
}

const OPTIONS: readonly ThemeCardOption[] = [
  {
    value: 'light',
    label: 'Light',
    previewBg: PALETTES.light.bg,
    previewSurface: PALETTES.light.surface,
    previewPrimary: PALETTES.light.primary,
  },
  {
    value: 'dark',
    label: 'Dark',
    previewBg: PALETTES.dark.bg,
    previewSurface: PALETTES.dark.surface,
    previewPrimary: PALETTES.dark.primary,
  },
  {
    value: 'amoled',
    label: 'AMOLED',
    previewBg: PALETTES.amoled.bg,
    previewSurface: PALETTES.amoled.surface,
    previewPrimary: PALETTES.amoled.primary,
  },
  {
    value: 'system',
    label: 'System',
    previewBg: PALETTES.dark.bg,
    previewSurface: PALETTES.light.surface,
    previewPrimary: PALETTES.light.primary,
  },
];

export interface ThemeSelectorProps {
  value: ThemeMode;
  onChange: (mode: ThemeMode) => void;
}

/** 2×2 grid of theme cards with mini palette swatches. */
export function ThemeSelector({ value, onChange }: ThemeSelectorProps): React.ReactElement {
  const { palette } = useResolvedTheme();

  function renderIcon(mode: ThemeMode, selected: boolean) {
    const color = selected ? palette.primary : palette.fgMuted;
    switch (mode) {
      case 'light':
        return <Sun size={16} color={color} />;
      case 'dark':
        return <Moon size={16} color={color} />;
      case 'amoled':
        return <MoonStar size={16} color={color} />;
      case 'system':
        return <Smartphone size={16} color={color} />;
    }
  }

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel="Theme"
      className="flex-row flex-wrap gap-2.5"
    >
      {OPTIONS.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            accessibilityLabel={option.label}
            onPress={() => onChange(option.value)}
            className={`min-h-[48px] w-[48%] flex-grow rounded-control border p-3 ${
              selected ? 'border-primary bg-surface-alt' : 'border-line bg-surface'
            }`}
          >
            <View className="mb-2.5 flex-row items-center justify-between">
              <View
                className="h-7 w-12 flex-row items-center justify-between overflow-hidden rounded-md border border-line px-1.5"
                style={{ backgroundColor: option.previewBg }}
              >
                <View
                  className="h-3.5 w-3.5 rounded-sm"
                  style={{ backgroundColor: option.previewSurface }}
                />
                <View
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: option.previewPrimary }}
                />
              </View>
              {selected ? (
                <Check size={16} color={palette.primary} />
              ) : (
                renderIcon(option.value, false)
              )}
            </View>

            <View className="flex-row items-center gap-1.5">
              {selected ? renderIcon(option.value, true) : null}
              <Text
                variant="label"
                tone={selected ? 'primary' : 'default'}
                numberOfLines={1}
              >
                {option.label}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}
