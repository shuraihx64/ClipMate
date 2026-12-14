import { cva, type VariantProps } from 'class-variance-authority';
import { ActivityIndicator, Pressable, View, type PressableProps } from 'react-native';

import { Text } from '@/components/ui/text';
import { useResolvedTheme } from '@/lib/theme/use-resolved-theme';
import { cn } from '@/lib/utils/cn';

const buttonVariants = cva(
  'flex-row items-center justify-center gap-2 rounded-control px-5 active:opacity-80 disabled:opacity-60',
  {
    variants: {
      variant: {
        primary: 'bg-primary active:bg-primary-pressed',
        secondary: 'bg-surface-alt',
        ghost: 'bg-transparent',
        danger: 'bg-danger',
      },
      size: {
        /** 48dp floor — the accessibility minimum from the UI guidelines. */
        md: 'min-h-[48px]',
        sm: 'min-h-[40px] px-3',
        icon: 'h-11 w-11 px-0',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

export interface ButtonProps
  extends Omit<PressableProps, 'children' | 'disabled'>,
    VariantProps<typeof buttonVariants> {
  label: string;
  /** Shows a spinner and blocks input; the label stays visible for screen readers. */
  loading?: boolean;
  disabled?: boolean;
  icon?: React.ReactNode;
  className?: string;
}

export function Button({
  label,
  variant,
  size,
  loading = false,
  disabled = false,
  icon,
  className,
  ...props
}: ButtonProps) {
  const { palette } = useResolvedTheme();
  const isBlocked = disabled || loading;
  const resolvedVariant = variant ?? 'primary';
  const tone =
    resolvedVariant === 'primary' || resolvedVariant === 'danger' ? 'onPrimary' : 'default';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isBlocked, busy: loading }}
      disabled={isBlocked}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    >
      {loading ? (
        <ActivityIndicator size="small" color={tone === 'onPrimary' ? palette.onPrimary : palette.fg} />
      ) : (
        icon
      )}
      <Text
        variant="label"
        tone={tone}
        className="text-sm"
        style={{ color: tone === 'onPrimary' ? '#FFFFFF' : palette.fg }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/** Icon-only pressable for rows and headers, with an accessible name. */
export function IconButton({
  accessibilityLabel,
  icon,
  onPress,
  disabled,
  className,
}: {
  accessibilityLabel: string;
  icon: React.ReactNode;
  onPress: () => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: Boolean(disabled) }}
      hitSlop={8}
      disabled={disabled}
      onPress={onPress}
      className={cn(
        'h-11 w-11 items-center justify-center rounded-full active:bg-surface-alt',
        disabled && 'opacity-40',
        className,
      )}
    >
      {icon}
    </Pressable>
  );
}

/** Vertical divider used between grouped actions. */
export function ButtonGroupDivider() {
  return <View className="h-6 w-px bg-line" />;
}
