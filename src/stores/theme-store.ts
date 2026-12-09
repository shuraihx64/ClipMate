import { create } from 'zustand';

import type { ThemeMode } from '@/lib/theme/tokens';

/**
 * Mirror of `app_settings.theme`. Hydrated before the first paint so the app
 * never flashes the wrong theme (docs/ARCHITECTURE.md §5).
 */

interface ThemeState {
  /** User preference. `system` follows the OS appearance. */
  mode: ThemeMode;
  hydrated: boolean;
  applyMode: (mode: ThemeMode) => void;
}

export const useThemeStore = create<ThemeState>((set) => ({
  mode: 'system',
  hydrated: false,
  applyMode: (mode) => set({ mode, hydrated: true }),
}));
