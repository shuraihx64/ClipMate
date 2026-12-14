/**
 * Design tokens. Single source of truth for every colour used in the app.
 * Components read semantic Tailwind classes (`bg-surface`, `text-fg`) which
 * resolve to the CSS variables below; no component may hardcode a hex value.
 *
 * Keep in sync with docs/UI_UX_GUIDELINES.md §3.
 */

export const THEME_MODES = ['light', 'dark', 'amoled', 'system'] as const;
export type ThemeMode = (typeof THEME_MODES)[number];
export type ResolvedTheme = Exclude<ThemeMode, 'system'>;

export interface Palette {
  bg: string;
  surface: string;
  surfaceAlt: string;
  line: string;
  fg: string;
  fgMuted: string;
  primary: string;
  primaryPressed: string;
  onPrimary: string;
  success: string;
  warning: string;
  danger: string;
}

export const PALETTES: Record<ResolvedTheme, Palette> = {
  light: {
    bg: '#F8FAFC',
    surface: '#FFFFFF',
    surfaceAlt: '#F1F5F9',
    line: '#E2E8F0',
    fg: '#0F172A',
    fgMuted: '#64748B',
    primary: '#F97316',
    primaryPressed: '#EA580C',
    onPrimary: '#FFFFFF',
    success: '#10B981',
    warning: '#F59E0B',
    danger: '#EF4444',
  },
  dark: {
    bg: '#111111',
    surface: '#1C1C1C',
    surfaceAlt: '#242424',
    line: '#333333',
    fg: '#F8FAFC',
    fgMuted: '#A1A1AA',
    primary: '#F97316',
    primaryPressed: '#EA580C',
    onPrimary: '#FFFFFF',
    success: '#34D399',
    warning: '#FBBF24',
    danger: '#F87171',
  },
  amoled: {
    bg: '#000000',
    surface: '#0A0A0A',
    surfaceAlt: '#141414',
    line: '#292929',
    fg: '#FFFFFF',
    fgMuted: '#A1A1AA',
    primary: '#F97316',
    primaryPressed: '#EA580C',
    onPrimary: '#FFFFFF',
    success: '#34D399',
    warning: '#FBBF24',
    danger: '#F87171',
  },
};

export const THEME_LABELS: Record<ThemeMode, string> = {
  light: 'Light',
  dark: 'Dark',
  amoled: 'AMOLED',
  system: 'Follow system',
};

/** Maps a palette to the CSS custom properties consumed by tailwind.config.js. */
export function paletteVars(palette: Palette): Record<`--color-${string}`, string> {
  return {
    '--color-bg': palette.bg,
    '--color-surface': palette.surface,
    '--color-surface-alt': palette.surfaceAlt,
    '--color-line': palette.line,
    '--color-fg': palette.fg,
    '--color-fg-muted': palette.fgMuted,
    '--color-primary': palette.primary,
    '--color-primary-pressed': palette.primaryPressed,
    '--color-on-primary': palette.onPrimary,
    '--color-success': palette.success,
    '--color-warning': palette.warning,
    '--color-danger': palette.danger,
  };
}

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const RADIUS = {
  card: 12,
  control: 10,
  thumb: 8,
  pill: 999,
} as const;

export const MIN_TOUCH_TARGET = 48;
