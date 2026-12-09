import { Link } from 'expo-router';
import { View } from 'react-native';

import { Screen } from '@/components/layout/screen';
import { Text } from '@/components/ui/text';

export default function NotFoundScreen() {
  return (
    <Screen>
      <View className="flex-1 items-center justify-center gap-3">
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
