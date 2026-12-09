import { Activity } from 'lucide-react-native';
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

export default function HomeScreen(): React.ReactElement {
  const { palette } = useResolvedTheme();
  const { status } = useEngineStatus();
  const { jobs, loading, dismiss } = useActivity();
  const { cancel, retry } = useDownloadAction();

  const activeCount = jobs.filter((job) => isActiveStatus(job.status)).length;

  return (
    <Screen>
      <FlatList
        data={jobs}
        keyExtractor={(job) => job.id}
        contentContainerStyle={{ paddingBottom: 32, gap: 12 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View className="gap-4">
            <AppHeader title="Grabber" subtitle="Paste a link. That's it." />
            <DownloadComposer />
            {status === 'unavailable' ? <EngineNotice /> : null}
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
        renderItem={({ item }) => (
          <JobRow
            job={item}
            onCancel={(id) => void cancel(id)}
            onRetry={(id) => void retry(id)}
            onDismiss={(id) => void dismiss(id)}
          />
        )}
        ListEmptyComponent={
          loading ? undefined : (
            <Card className="items-center gap-2 py-6">
              <Activity size={20} color={palette.fgMuted} />
              <Text variant="body" tone="muted" className="text-center">
                Downloads in progress show up here with live progress and a cancel action.
              </Text>
            </Card>
          )
        }
      />
    </Screen>
  );
}
