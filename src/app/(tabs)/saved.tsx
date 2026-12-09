import { FolderDown } from 'lucide-react-native';
import { FlatList, View } from 'react-native';

import { AppHeader } from '@/components/layout/app-header';
import { Screen } from '@/components/layout/screen';
import { SavedVideoCard } from '@/components/saved/saved-video-card';
import { EmptyState } from '@/components/shared/empty-state';
import { Text } from '@/components/ui/text';
import { useSavedLibrary } from '@/features/saved/use-saved-library';
import { useResolvedTheme } from '@/lib/theme/use-resolved-theme';
import { formatBytes } from '@/lib/utils/format';

export default function SavedScreen(): React.ReactElement {
  const { palette } = useResolvedTheme();
  const library = useSavedLibrary();

  const totalLabel = formatBytes(library.totals.bytes);

  return (
    <Screen>
      <FlatList
        data={library.videos}
        keyExtractor={(job) => job.id}
        contentContainerStyle={{ paddingBottom: 32, gap: 12 }}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View className="gap-3 pb-1">
            <AppHeader title="Saved" subtitle="Videos on this device" />
            {library.error ? (
              <Text variant="caption" tone="danger">
                {library.error}
              </Text>
            ) : null}
            {library.totals.videos > 0 ? (
              <Text variant="caption" tone="muted">
                {library.totals.videos} {library.totals.videos === 1 ? 'video' : 'videos'}
                {totalLabel ? ` · ${totalLabel}` : ''} · Movies/Grabber
              </Text>
            ) : null}
          </View>
        }
        renderItem={({ item }) => (
          <SavedVideoCard
            job={item}
            onPlay={library.play}
            onShare={library.share}
            onDelete={library.confirmDelete}
            onRemoveFromHistory={library.confirmRemoveFromHistory}
          />
        )}
        ListEmptyComponent={
          library.loading ? undefined : (
            <EmptyState
              icon={<FolderDown size={24} color={palette.fgMuted} />}
              title="Nothing saved yet"
              description="Downloaded videos appear here and in your gallery under Movies/Grabber."
            />
          )
        }
      />
    </Screen>
  );
}
