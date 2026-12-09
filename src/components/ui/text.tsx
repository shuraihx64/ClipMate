import { cva, type VariantProps } from 'class-variance-authority';
import { Text as RNText, type TextProps } from 'react-native';

import { FONT_SCALE_MULTIPLIER, useThemeStore } from '@/stores/theme-store';

const VARIANT_METRICS = {
  display: { fontSize: 28, lineHeight: 34 },
  title: { fontSize: 22, lineHeight: 28 },
  section: { fontSize: 16, lineHeight: 22 },
  body: { fontSize: 14, lineHeight: 20 },
  label: { fontSize: 12, lineHeight: 16 },
  caption: { fontSize: 12, lineHeight: 16 },
  numeric: { fontSize: 13, lineHeight: 18 },
} as const;

const FONT_FAMILY: Record<keyof typeof VARIANT_METRICS, string> = {
  display: 'Inter_700Bold',
  title: 'Inter_700Bold',
  section: 'Inter_600SemiBold',
  body: 'Inter_400Regular',
  label: 'Inter_500Medium',
  caption: 'Inter_400Regular',
  numeric: 'Inter_600SemiBold',
};

const textVariants = cva('text-fg', {
  variants: {
    variant: {
      display: 'text-[28px] leading-[34px] font-bold',
      title: 'text-[22px] leading-[28px] font-bold',
      section: 'text-base leading-[22px] font-semibold',
      body: 'text-sm leading-5 font-normal',
      label: 'text-xs leading-4 font-medium',
      caption: 'text-xs leading-4 font-normal text-fg-muted',
      numeric: 'text-[13px] leading-[18px] font-semibold tabular-nums',
    },
    tone: {
      default: 'text-fg',
      muted: 'text-fg-muted',
      primary: 'text-primary',
      danger: 'text-danger',
      onPrimary: 'text-on-primary',
    },
  },
  defaultVariants: { variant: 'body', tone: 'default' },
});

export interface TextProps_ extends TextProps, VariantProps<typeof textVariants> {
  className?: string;
}

/** Typography primitive. Every piece of text goes through this. */
export function Text({ variant, tone, className, style, ...props }: TextProps_) {
  const fontScale = useThemeStore((state) => state.fontScale);
  const multiplier = FONT_SCALE_MULTIPLIER[fontScale];
  const key = variant ?? 'body';
  const metrics = VARIANT_METRICS[key];
  const fontFamily = FONT_FAMILY[key];
  const scaledStyle = {
    fontFamily,
    ...(multiplier === 1
      ? {}
      : {
          fontSize: Math.round(metrics.fontSize * multiplier),
          lineHeight: Math.round(metrics.lineHeight * multiplier),
        }),
  };

  return (
    <RNText
      className={textVariants({ variant, tone, className })}
      style={[scaledStyle, style]}
      {...props}
    />
  );
}
