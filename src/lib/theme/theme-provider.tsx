import { vars } from 'nativewind';
import { View } from 'react-native';

import { PALETTES, paletteVars } from '@/lib/theme/tokens';
import { useResolvedTheme } from '@/lib/theme/use-resolved-theme';

/**
 * Applies the active palette as CSS custom properties so every `bg-surface` /
 * `text-fg` class resolves to the same tokens. Must wrap the whole app.
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const { theme } = useResolvedTheme();

  return (
    <View style={vars(paletteVars(PALETTES[theme]))} className="flex-1">
      {children}
    </View>
  );
}
