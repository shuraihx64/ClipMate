import * as Clipboard from 'expo-clipboard';
import { Activity, Clapperboard } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';
import { Button, Dialog, Portal } from 'react-native-paper';
import { Check, Trash2 } from 'lucide-react-native';
import * as FileSystem from 'expo-file-system/legacy';

import { JobRow } from '@/components/downloads/job-row';
import { DownloadComposer } from '@/components/home/download-composer';
import { EngineNotice } from '@/components/home/engine-notice';
import { LatestCompletedCard } from '@/components/home/latest-completed-card';
import { AppHeader } from '@/components/layout/app-header';
import { Screen } from '@/components/layout/screen';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { isActiveStatus, isAudioJob } from '@/features/downloader/job';
import { useActivity } from '@/features/downloader/use-activity';
import { useDownloadAction } from '@/hooks/use-download-action';
import { deleteJob } from '@/lib/database/repositories/download-jobs';
import { useDownloadStore } from '@/stores/download-store';
import { isMediaMissing, missingMediaMessage, openVideo, shareVideo } from '@/features/saved/media-actions';
import { useLatestCompleted } from '@/features/saved/use-latest-completed';
import { useEngineStatus } from '@/hooks/use-engine-status';
import { useResolvedTheme } from '@/lib/theme/use-resolved-theme';
import type { DownloadJob } from '@/types/download';

type NoticeState = { title: string; message: string; secondaryLabel?: string; onSecondary?: () => void } | null;

export default function HomeScreen(): React.ReactElement {
  const { palette } = useResolvedTheme();
  const { status, reason } = useEngineStatus();
  const { jobs, loading, dismiss } = useActivity();
  const { pause, resume, cancel, retry } = useDownloadAction();
  const latestCompleted = useLatestCompleted();
  const [notice, setNotice] = useState<NoticeState>(null);
  const [dismissedCompletedId, setDismissedCompletedId] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    const path = (FileSystem.documentDirectory ?? '') + 'dismissed-recent.txt';
    void FileSystem.readAsStringAsync(path)
      .then((v) => setDismissedCompletedId(v.trim() || null))
      .catch(() => setDismissedCompletedId(null));
  }, []);
  const visibleLatestCompleted =
    latestCompleted && dismissedCompletedId !== undefined && latestCompleted.id !== dismissedCompletedId
      ? latestCompleted
      : null;
  const activeCount = useMemo(() => jobs.filter((job) => isActiveStatus(job.status)).length, [jobs]);
  const handlePause = useCallback((id: string) => { void pause(id); }, [pause]);
  const handleResume = useCallback((id: string) => { void resume(id); }, [resume]);
  const handleCancel = useCallback((id: string) => { void cancel(id); }, [cancel]);
  const handleRetry = useCallback((id: string) => { void retry(id); }, [retry]);
  const handleDismiss = useCallback((id: string) => { void dismiss(id); }, [dismiss]);
  const handlePlayCompleted = useCallback((job: DownloadJob) => {
    const mediaType = isAudioJob(job) ? 'Audio' : 'Video';
    const showMissing = () => setNotice({
      title: `${mediaType} not found`,
      message: missingMediaMessage(mediaType),
      secondaryLabel: 'Remove from list',
      onSecondary: () => {
        void (async () => {
          await deleteJob(job.id).catch(() => undefined);
          useDownloadStore.getState().bumpRevision();
          setDismissedCompletedId(job.id);
          const path = (FileSystem.documentDirectory ?? '') + 'dismissed-recent.txt';
          void FileSystem.writeAsStringAsync(path, job.id).catch(() => undefined);
        })();
      },
    });
    if (!job.fileUri) {
      showMissing();
      return;
    }
    void (async () => {
      if (await isMediaMissing(job.fileUri!)) {
        showMissing();
        return;
      }
      try {
        await openVideo(job.fileUri!, job.fileExtension);
      } catch {
        if (await isMediaMissing(job.fileUri!)) {
          showMissing();
          return;
        }
        setNotice({ title: 'Cannot play', message: `No app on this device can play this ${mediaType.toLowerCase()}.` });
      }
    })();
  }, []);
  const handleShareCompleted = useCallback((job: DownloadJob) => {
    if (!job.fileUri) return;
    void shareVideo(job.fileUri, job.fileExtension).catch(() => undefined);
  }, []);
  const handleCopyCompleted = useCallback((job: DownloadJob) => {
    void Clipboard.setStringAsync(job.sourceUrl).catch(() => undefined);
  }, []);
  const handleDismissCompleted = useCallback((job: DownloadJob) => {
    setDismissedCompletedId(job.id);
    const path = (FileSystem.documentDirectory ?? '') + 'dismissed-recent.txt';
    void FileSystem.writeAsStringAsync(path, job.id).catch(() => undefined);
  }, []);
  const renderItem = useCallback(({ item }: { item: DownloadJob }) => (
    <JobRow job={item} onPause={handlePause} onResume={handleResume} onCancel={handleCancel} onRetry={handleRetry} onDismiss={handleDismiss} />
  ), [handlePause, handleResume, handleCancel, handleRetry, handleDismiss]);

  return (
    <Screen>
      <AppHeader
        title="ClipMate"
        subtitle="Paste a link. That's it."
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
        ListFooterComponent={
          visibleLatestCompleted ? (
            <View className="pt-2">
              <LatestCompletedCard
                job={visibleLatestCompleted}
                onPlay={handlePlayCompleted}
                onShare={handleShareCompleted}
                onCopyUrl={handleCopyCompleted}
                onDismiss={handleDismissCompleted}
              />
            </View>
          ) : undefined
        }
      />

      <Portal>
        <Dialog visible={!!notice} onDismiss={() => setNotice(null)}>
          <Dialog.Title>{notice?.title ?? ''}</Dialog.Title>
          <Dialog.Content style={{ paddingHorizontal: 20, paddingBottom: 8 }}>
            <Text variant="body" tone="muted">{notice?.message ?? ''}</Text>
          </Dialog.Content>
          <Dialog.Actions style={{ paddingLeft: 20, paddingRight: 24, paddingBottom: 24, paddingTop: 16, gap: 12 }}>
            {notice?.secondaryLabel ? (
              <Button
                style={{ borderRadius: 999 }}
                buttonColor={palette.surfaceAlt}
                contentStyle={{ paddingHorizontal: 8 }}
                icon={({ size, color }) => <Trash2 size={size} color={color} />}
                textColor={palette.danger}
                onPress={() => {
                  const action = notice.onSecondary;
                  setNotice(null);
                  action?.();
                }}
              >
                {notice.secondaryLabel}
              </Button>
            ) : null}
            <Button
              style={{ borderRadius: 999 }}
              buttonColor={palette.surfaceAlt}
              contentStyle={{ paddingHorizontal: 8 }}
              icon={({ size, color }) => <Check size={size} color={color} />}
              textColor={palette.primary}
              onPress={() => setNotice(null)}
            >
              OK
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </Screen>
  );
}
