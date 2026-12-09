import { Download } from 'lucide-react-native';
import { View } from 'react-native';

import { Text } from '@/components/ui/text';
import { useResolvedTheme } from '@/lib/theme/use-resolved-theme';

export interface AppHeaderProps {
  title: string;
  subtitle?: string;
  /** Small count/status chip on the right, e.g. saved video count. */
  accessory?: React.ReactNode;
}

export function AppHeader({ title, subtitle, accessory }: AppHeaderProps) {
  const { palette } = useResolvedTheme();

  return (
    <View className="flex-row items-center gap-3 pb-5 pt-2">
      <View className="h-11 w-11 items-center justify-center rounded-control bg-primary">
        <Download size={22} color={palette.onPrimary} strokeWidth={2.5} />
      </View>
      <View className="flex-1">
        <Text variant="title" accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? (
          <Text variant="caption">{subtitle}</Text>
        ) : null}
      </View>
      {accessory}
    </View>
  );
}
