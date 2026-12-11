import { Activity, Clapperboard, Monitor, Moon, Sun, TestTube2 } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { FlatList, Image, Modal, Pressable, Text as RNText, View } from 'react-native';

import { JobRow } from '@/components/downloads/job-row';
import { DownloadComposer } from '@/components/home/download-composer';
import { EngineNotice } from '@/components/home/engine-notice';
import { AppHeader } from '@/components/layout/app-header';
import { Screen } from '@/components/layout/screen';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { isActiveStatus } from '@/features/downloader/job';
import { useActivity } from '@/features/downloader/use-activity';
import { useDownloadAction } from '@/hooks/use-download-action';
import { useThemeStore } from '@/stores/theme-store';
import { useEngineStatus } from '@/hooks/use-engine-status';
import { useResolvedTheme } from '@/lib/theme/use-resolved-theme';
import type { DownloadJob } from '@/types/download';

export default function HomeScreen(): React.ReactElement {
  const { palette } = useResolvedTheme();
  const applyMode = useThemeStore((s) => s.applyMode);
  const mode = useThemeStore((s) => s.mode);
  const cycleTheme = () => {
    const next = mode === 'system' ? 'light' : mode === 'light' ? 'dark' : mode === 'dark' ? 'amoled' : 'system';
    applyMode(next);
  };
  const ThemeIcon = mode === 'system' ? Monitor : mode === 'light' ? Sun : mode === 'dark' ? Moon : Sun;
  const { status, reason } = useEngineStatus();
  const { jobs, loading, dismiss } = useActivity();
  const { pause, resume, cancel, retry } = useDownloadAction();
  const [showSplash, setShowSplash] = useState(false);

  const activeCount = useMemo(() => jobs.filter((job) => isActiveStatus(job.status)).length, [jobs]);
  const handlePause = useCallback((id: string) => { void pause(id); }, [pause]);
  const handleResume = useCallback((id: string) => { void resume(id); }, [resume]);
  const handleCancel = useCallback((id: string) => { void cancel(id); }, [cancel]);
  const handleRetry = useCallback((id: string) => { void retry(id); }, [retry]);
  const handleDismiss = useCallback((id: string) => { void dismiss(id); }, [dismiss]);
  const renderItem = useCallback(({ item }: { item: DownloadJob }) => (
    <JobRow job={item} onPause={handlePause} onResume={handleResume} onCancel={handleCancel} onRetry={handleRetry} onDismiss={handleDismiss} />
  ), [handlePause, handleResume, handleCancel, handleRetry, handleDismiss]);

  return (
    <Screen>
      <AppHeader
        title="ClipMate"
        subtitle="Paste a link. That's it."
        accessory={
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pressable
              onPress={() => setShowSplash(true)}
              accessibilityRole="button"
              accessibilityLabel="Test splash screen"
              style={{ width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.surfaceAlt, borderWidth: 1, borderColor: palette.line }}
            >
              <TestTube2 size={18} color={palette.fg} />
            </Pressable>
            <Pressable
              onPress={cycleTheme}
              accessibilityRole="button"
              accessibilityLabel="Toggle theme"
              style={{ width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.surfaceAlt, borderWidth: 1, borderColor: palette.line }}
            >
              <ThemeIcon size={18} color={palette.fg} />
            </Pressable>
          </View>
        }
      />
      <FlatList
        data={jobs}
        keyExtractor={(job) => job.id}
        contentContainerStyle={{ paddingBottom: 32, gap: 12 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={8}
        maxToRenderPerBatch={6}
        windowSize={7}
        removeClippedSubviews
        ListHeaderComponent={
          <View className="gap-4">
            {!loading ? (
              <View
                className="rounded-card border px-4 py-4"
                style={{ borderColor: palette.line, backgroundColor: palette.surfaceAlt }}
              >
                <View className="flex-row items-center gap-3">
                  <View
                    className="mt-0.5 h-10 w-10 items-center justify-center rounded-2xl"
                    style={{ backgroundColor: palette.primary + '18' }}
                  >
                    <Clapperboard size={22} color={palette.primary} />
                  </View>
                  <View className="flex-1">
                    <Text variant="caption" tone="muted">
                      Download videos and audio from{' '}
                      <Text variant="caption" className="font-semibold" style={{ color: palette.primary }}>
                        1,000+
                      </Text>{' '}
                      sites, including YouTube, Facebook, Instagram, and TikTok, without watermarks.
                    </Text>
                  </View>
                </View>
              </View>
            ) : null}
            <DownloadComposer />
            {status === 'unavailable' ? <EngineNotice reason={reason} /> : null}
            <View className="flex-row items-center justify-between pt-1">
              <Text variant="section">Activity</Text>
              <Text variant="caption" tone="muted">
                {activeCount > 0
                  ? `${activeCount} active`
                  : jobs.length > 0
                    ? 'Nothing active'
                    : 'Empty'}
              </Text>
            </View>
          </View>
        }
        renderItem={renderItem}
        ListEmptyComponent={
          loading ? undefined : (
            <Card className="items-center gap-2 py-20">
              <Activity size={20} color={palette.fgMuted} />
              <Text variant="body" tone="muted" className="text-center">
                Downloads in progress show up here.
              </Text>
            </Card>
          )
        }
      />

      <Modal visible={showSplash} animationType="fade" onRequestClose={() => setShowSplash(false)}>
        <Pressable
          style={{ flex: 1, backgroundColor: palette.bg, alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 32, paddingVertical: 48 }}
          onPress={() => setShowSplash(false)}
          accessibilityRole="button"
          accessibilityLabel="Close splash preview"
        >
          <View style={{ flex: 1 }} />
          <View style={{ alignItems: 'center', gap: 16 }}>
            <Image
              source={require('../../../assets/images/icon.png')}
              style={{ width: 112, height: 112, borderRadius: 24 }}
              resizeMode="contain"
            />
            <RNText style={{ color: palette.fg, fontSize: 28, lineHeight: 34, fontWeight: '700', textAlign: 'center' }}>
              ClipMate
            </RNText>
          </View>
          <View style={{ flex: 1, justifyContent: 'flex-end' }}>
            <RNText style={{ color: palette.fgMuted, fontSize: 15, lineHeight: 22, textAlign: 'center' }}>
              Made with ❤️ from Sri Lanka
            </RNText>
          </View>
        </Pressable>
      </Modal>
    </Screen>
  );
}
