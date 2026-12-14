import { cva, type VariantProps } from 'class-variance-authority';
import { View } from 'react-native';

import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils/cn';

const badgeVariants = cva('flex-row items-center gap-1 rounded-full px-2 py-0.5', {
  variants: {
    tone: {
      neutral: 'bg-surface-alt',
      primary: 'bg-primary',
      success: 'bg-success',
      warning: 'bg-warning',
      danger: 'bg-danger',
    },
  },
  defaultVariants: { tone: 'neutral' },
});

const badgeTextVariants = cva('text-[11px] font-semibold uppercase tracking-wide', {
  variants: {
    tone: {
      neutral: 'text-fg-muted',
      primary: 'text-on-primary',
      success: 'text-on-primary',
      warning: 'text-on-primary',
      danger: 'text-on-primary',
    },
  },
  defaultVariants: { tone: 'neutral' },
});

export interface BadgeProps extends VariantProps<typeof badgeVariants> {
  label: string;
  icon?: React.ReactNode;
  className?: string;
}

/** Compact status chip. Text-first so colour is never the only signal. */
export function Badge({ label, tone, icon, className }: BadgeProps) {
  return (
    <View className={cn(badgeVariants({ tone }), className)}>
      {icon}
      <Text className={badgeTextVariants({ tone })}>{label}</Text>
    </View>
  );
}
