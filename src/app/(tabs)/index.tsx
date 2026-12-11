import { Activity, Globe2 } from 'lucide-react-native';
import { useCallback, useMemo } from 'react';
import { FlatList, View } from 'react-native';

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
import { useEngineStatus } from '@/hooks/use-engine-status';
import { useResolvedTheme } from '@/lib/theme/use-resolved-theme';
import type { DownloadJob } from '@/types/download';

export default function HomeScreen(): React.ReactElement {
  const { palette } = useResolvedTheme();
  const { status, reason } = useEngineStatus();
  const { jobs, loading, dismiss } = useActivity();
  const { pause, resume, cancel, retry } = useDownloadAction();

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
            <AppHeader title="ClipMate" subtitle="Paste a link. That's it." />
            <DownloadComposer />
            {status === 'unavailable' ? <EngineNotice reason={reason} /> : null}
            {!loading ? (
              <View className="items-center pt-1">
                <View
                  className="flex-row items-center gap-3 rounded-full border px-5 py-3"
                  style={{ borderColor: palette.line, backgroundColor: palette.surfaceAlt }}
                >
                  <View
                    className="h-8 w-8 items-center justify-center rounded-xl"
                    style={{ backgroundColor: palette.primary + '18' }}
                  >
                    <Globe2 size={16} color={palette.primary} />
                  </View>
                  <Text variant="body" tone="muted">
                    Works with <Text variant="body" className="font-semibold" style={{ color: palette.primary }}>1000+</Text> sites
                  </Text>
                </View>
              </View>
            ) : null}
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
    </Screen>
  );
}
