import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import * as Linking from 'expo-linking';
import { ArrowLeft, BookOpen, Bug, ExternalLink, GitBranch, Scale, Tag } from 'lucide-react-native';
import { BackHandler, Pressable, ScrollView, View } from 'react-native';

import { Screen } from '@/components/layout/screen';
import { IconButton } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { useResolvedTheme } from '@/lib/theme/use-resolved-theme';

const REPO_URL = 'https://github.com/shuraihx64/clipmate';
const RELEASES_URL = 'https://github.com/shuraihx64/clipmate/releases';
const ISSUES_URL = 'https://github.com/shuraihx64/clipmate/issues';
const README_URL = 'https://github.com/shuraihx64/clipmate#readme';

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

const LINKS = [
  { title: 'GitHub repository', description: 'Source code and project files', url: REPO_URL, icon: GitBranch },
  { title: 'Releases', description: 'App releases and changelogs', url: RELEASES_URL, icon: Tag },
  { title: 'Report an issue', description: 'Bugs, requests, and feedback', url: ISSUES_URL, icon: Bug },
  { title: 'Documentation', description: 'README and usage notes', url: README_URL, icon: BookOpen },
] as const;

export default function LicencesScreen(): React.ReactElement {
  const router = useRouter();
  const { palette } = useResolvedTheme();

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/settings');
    }
  };

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace('/(tabs)/settings');
      }
      return true;
    });
    return () => sub.remove();
  }, [router]);

  return (
    <Screen>
      <View className="flex-row items-center gap-2 pb-1 pt-4">
        <IconButton
          accessibilityLabel="Back"
          onPress={handleBack}
          icon={<ArrowLeft size={20} color={palette.fg} />}
        />
        <View className="flex-1">
          <Text variant="title" accessibilityRole="header">Licences</Text>
          <Text variant="caption" tone="muted">Open-source software and project links</Text>
        </View>
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: 32, paddingTop: 8 }} showsVerticalScrollIndicator={false}>
        <View className="gap-4">

          <Card className="gap-2">
            <View className="flex-row items-center gap-2">
              <Scale size={18} color={palette.primary} />
              <Text variant="section">ClipMate</Text>
            </View>
            <Text variant="body" tone="muted">
              ClipMate is a local-first Android app for downloading public videos and audio from supported links.
            </Text>
            <Text variant="caption" tone="muted">
              Source code and project documentation are available on GitHub.
            </Text>
          </Card>

          <Card flush>
            {LINKS.map((item, index) => {
              const Icon = item.icon;
              return (
                <Pressable
                  key={item.title}
                  accessibilityRole="link"
                  accessibilityLabel={item.title}
                  onPress={() => void Linking.openURL(item.url)}
                  className={`min-h-[52px] flex-row items-center gap-3 px-4 py-3.5 ${index > 0 ? 'border-t border-line' : ''}`}
                >
                  <View className="h-9 w-9 items-center justify-center rounded-control bg-bg">
                    <Icon size={18} color={palette.fgMuted} />
                  </View>
                  <View className="flex-1">
                    <Text variant="body" className="font-medium">{item.title}</Text>
                    <Text variant="caption" tone="muted">{item.description}</Text>
                  </View>
                  <ExternalLink size={16} color={palette.fgMuted} />
                </Pressable>
              );
            })}
          </Card>

          <View className="gap-2">
            <Text variant="section">Open-source licences</Text>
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
            <Text variant="caption" tone="muted">
              Third-party components remain subject to their respective licences. See THIRD_PARTY_NOTICES.md in the repository for details.
            </Text>
          </View>
        </View>
      </ScrollView>
    </Screen>
  );
}
