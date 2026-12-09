import { useRouter } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { ScrollView, View } from 'react-native';

import { AppHeader } from '@/components/layout/app-header';
import { Screen } from '@/components/layout/screen';
import { IconButton } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { useResolvedTheme } from '@/lib/theme/use-resolved-theme';

const NOTICES = [
  { name: 'Python (Chaquopy runtime 3.14)', licence: 'PSF', note: 'Embedded Python interpreter.' },
  { name: 'Chaquopy 17.2.0', licence: 'MIT', note: 'Android Python build plugin and JNI bridge.' },
  { name: 'yt-dlp 2026.12.6', licence: 'Unlicense', note: 'Public video extractor.' },
  {
    name: 'FFmpegKit (ffmpeg-kit-min 9.0.2)',
    licence: 'LGPL-3.0',
    note: 'LGPL stream-copy remuxing (-c copy) without static GPL libraries.',
  },
  { name: 'Expo SDK 58 & React Native 0.88', licence: 'MIT', note: 'Application runtime.' },
  { name: 'NativeWind, Zod, Zustand', licence: 'MIT', note: 'Styling, validation, and state.' },
  { name: 'lucide-react-native', licence: 'ISC', note: 'Interface icons.' },
] as const;

export default function LicencesScreen(): React.ReactElement {
  const router = useRouter();
  const { palette } = useResolvedTheme();

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }} showsVerticalScrollIndicator={false}>
        <View className="gap-4">
          <View className="flex-row items-center gap-2">
            <IconButton
              accessibilityLabel="Back"
              onPress={() => router.back()}
              icon={<ArrowLeft size={20} color={palette.fg} />}
            />
            <View className="flex-1">
              <AppHeader title="Licences" subtitle="Open-source software used by Grabber" />
            </View>
          </View>

          <Card flush>
            {NOTICES.map((item, index) => (
              <View
                key={item.name}
                className={`gap-1 px-4 py-3.5 ${index > 0 ? 'border-t border-line' : ''}`}
              >
                <View className="flex-row items-center justify-between gap-2">
                  <Text variant="body" className="flex-1 font-medium">
                    {item.name}
                  </Text>
                  <Text variant="caption" tone="muted">
                    {item.licence}
                  </Text>
                </View>
                <Text variant="caption" tone="muted">
                  {item.note}
                </Text>
              </View>
            ))}
          </Card>
        </View>
      </ScrollView>
    </Screen>
  );
}
