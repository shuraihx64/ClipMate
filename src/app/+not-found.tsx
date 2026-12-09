import { Link } from 'expo-router';
import { Compass } from 'lucide-react-native';
import { View } from 'react-native';

import { Screen } from '@/components/layout/screen';
import { Text } from '@/components/ui/text';
import { useResolvedTheme } from '@/lib/theme/use-resolved-theme';

export default function NotFoundScreen() {
  const { palette } = useResolvedTheme();

  return (
    <Screen>
      <View className="flex-1 items-center justify-center gap-3">
        <View className="h-12 w-12 items-center justify-center rounded-full bg-surface-alt">
          <Compass size={24} color={palette.fgMuted} />
        </View>
        <Text variant="title">This screen does not exist.</Text>
        <Link href="/(tabs)" className="text-primary">
          <Text variant="body" tone="primary">
            Go to Home
          </Text>
        </Link>
      </View>
    </Screen>
  );
}
