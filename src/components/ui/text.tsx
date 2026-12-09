import { cva, type VariantProps } from 'class-variance-authority';
import { Text as RNText, type TextProps } from 'react-native';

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
export function Text({ variant, tone, className, ...props }: TextProps_) {
  return <RNText className={textVariants({ variant, tone, className })} {...props} />;
}
