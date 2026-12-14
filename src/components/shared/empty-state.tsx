import { View } from 'react-native';

import { Text } from '@/components/ui/text';

export interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <View className="flex-1 items-center justify-center gap-3 px-6 pb-16">
      <View className="h-14 w-14 items-center justify-center rounded-full bg-surface-alt">
        {icon}
      </View>
      <Text variant="section" className="text-center">
        {title}
      </Text>
      {description ? (
        <Text variant="body" tone="muted" className="text-center">
          {description}
        </Text>
      ) : null}
      {action ? <View className="pt-2">{action}</View> : null}
    </View>
  );
}
