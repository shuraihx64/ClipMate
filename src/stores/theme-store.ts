import { create } from 'zustand';

import type { ThemeMode } from '@/lib/theme/tokens';

/**
 * Mirror of `app_settings.theme`. Hydrated before the first paint so the app
 * never flashes the wrong theme (docs/ARCHITECTURE.md Â§5).
 */

export type FontScale = 'compact' | 'default' | 'large';

export const FONT_SCALE_MULTIPLIER: Record<FontScale, number> = {
  compact: 0.9,
  default: 1.05,
  large: 1.2,
};

interface ThemeState {
  /** User preference. `system` follows the OS appearance. */
  mode: ThemeMode;
  fontScale: FontScale;
  hydrated: boolean;
  applyMode: (mode: ThemeMode) => void;
  applyFontScale: (fontScale: FontScale) => void;
}

export const useThemeStore = create<ThemeState>((set) => ({
  mode: 'system',
  fontScale: 'default',
  hydrated: false,
  applyMode: (mode) => set({ mode, hydrated: true }),
  applyFontScale: (fontScale) => set({ fontScale }),
}));

