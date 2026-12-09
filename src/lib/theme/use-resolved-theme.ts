import { vars } from 'nativewind';
import { useColorScheme } from 'react-native';

import {
  PALETTES,
  paletteVars,
  type Palette,
  type ResolvedTheme,
} from '@/lib/theme/tokens';
import { useThemeStore } from '@/stores/theme-store';

export interface ResolvedThemeInfo {
  /** Concrete mode actually applied (never `system`). */
  theme: ResolvedTheme;
  palette: Palette;
  isDark: boolean;
}

/** Resolves the stored preference against the OS appearance. */
export function useResolvedTheme(): ResolvedThemeInfo {
  const systemScheme = useColorScheme();
  const mode = useThemeStore((state) => state.mode);

  const theme: ResolvedTheme =
    mode === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : mode;

  return {
    theme,
    palette: PALETTES[theme],
    isDark: theme !== 'light',
  };
}

/** NativeWind style that exposes the active palette as CSS variables. */
export function useThemeVars() {
  const { theme } = useResolvedTheme();
  return vars(paletteVars(PALETTES[theme]));
}
