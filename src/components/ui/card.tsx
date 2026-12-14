import { View, type ViewProps } from 'react-native';

import { cn } from '@/lib/utils/cn';

export interface CardProps extends ViewProps {
  className?: string;
  /** Removes internal padding for edge-to-edge content such as lists. */
  flush?: boolean;
}

/** Surface container with the standard radius and hairline border. */
export function Card({ className, flush = false, children, ...props }: CardProps) {
  return (
    <View
      className={cn(
        'rounded-card border border-line bg-surface',
        flush ? 'overflow-hidden' : 'p-4',
        className,
      )}
      {...props}
    >
      {children}
    </View>
  );
}
