import { Image } from 'expo-image';
import { View } from 'react-native';

import { Text } from '@/components/ui/text';

const HEADER_LOGO = require('../../../assets/images/icon.png');

export interface AppHeaderProps {
  title: string;
  subtitle?: string;
  /** Small count/status chip on the right, e.g. saved video count. */
  accessory?: React.ReactNode;
}

export function AppHeader({ title, subtitle, accessory }: AppHeaderProps) {
  return (
    <View className="flex-row items-center gap-3 pb-3 pt-4">
      <View className="h-11 w-11 overflow-hidden rounded-control">
        <Image
          source={HEADER_LOGO}
          style={{ width: '100%', height: '100%' }}
          contentFit="cover"
          accessibilityIgnoresInvertColors
        />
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
