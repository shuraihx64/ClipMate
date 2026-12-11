import { Check, FolderDown, Trash2, X } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, View } from 'react-native';
import { Button, Dialog, Portal } from 'react-native-paper';

import { AppHeader } from '@/components/layout/app-header';
import { Screen } from '@/components/layout/screen';
import { SavedVideoCard } from '@/components/saved/saved-video-card';
import { EmptyState } from '@/components/shared/empty-state';
import { Text } from '@/components/ui/text';
import { useSavedLibrary } from '@/features/saved/use-saved-library';
import { useResolvedTheme } from '@/lib/theme/use-resolved-theme';
import { formatBytes } from '@/lib/utils/format';
import type { DownloadJob } from '@/types/download';

export default function SavedScreen(): React.ReactElement {
  const { palette } = useResolvedTheme();
  const library = useSavedLibrary();
  const [dialog, setDialog] = useState(library.confirm);
  useEffect(() => {
    if (library.confirm) setDialog(library.confirm);
  }, [library.confirm]);

  const totalLabel = formatBytes(library.totals.bytes);
  const renderItem = useCallback(({ item }: { item: DownloadJob }) => (
    <SavedVideoCard
      job={item}
      onPlay={library.play}
      onShare={library.share}
      onCopyUrl={library.copyUrl}
      onDelete={library.confirmDelete}
      onRemoveFromHistory={library.confirmRemoveFromHistory}
    />
  ), [library.play, library.share, library.copyUrl, library.confirmDelete, library.confirmRemoveFromHistory]);

  return (
    <Screen>
      <FlatList
        data={library.videos}
        keyExtractor={(job) => job.id}
        contentContainerStyle={{ paddingBottom: 32, gap: 12, flexGrow: 1 }}
        showsVerticalScrollIndicator={false}
        initialNumToRender={8}
        maxToRenderPerBatch={6}
        windowSize={7}
        removeClippedSubviews
        ListHeaderComponent={
          <View className="gap-3 pb-1">
            <AppHeader title="Saved" />
            {library.error ? (
              <Text variant="caption" tone="danger">
                {library.error}
              </Text>
            ) : null}
            {library.totals.videos > 0 ? (
              <Text variant="caption" tone="muted">
                {library.totals.videos} {library.totals.videos === 1 ? 'video' : 'videos'}
                {totalLabel ? ` • ${totalLabel}` : ''}
              </Text>
            ) : null}
          </View>
        }
        renderItem={renderItem}
        ListEmptyComponent={
          !library.loading ? (
            <View className="flex-1 justify-center py-10">
              <EmptyState
                icon={<FolderDown size={24} color={palette.fgMuted} />}
                title="Nothing saved yet"
                description="Videos you save will show up here."
              />
            </View>
          ) : undefined
        }
      />

      <Portal>
        <Dialog visible={!!library.confirm} onDismiss={library.closeConfirm}>
          <Dialog.Title>{dialog?.title ?? ''}</Dialog.Title>
          <Dialog.Content>
            <Text variant="body" tone="muted">{dialog?.message ?? ''}</Text>
          </Dialog.Content>
          <Dialog.Actions>
            <Button style={{ borderRadius: 999 }} buttonColor={palette.surfaceAlt} contentStyle={{ paddingHorizontal: 8 }} icon={({ size, color }) => <X size={size} color={color} />} textColor={palette.fg} onPress={library.closeConfirm}>Cancel</Button>
            <Button
              style={{ borderRadius: 999 }}
              buttonColor={palette.surfaceAlt}
              contentStyle={{ paddingHorizontal: 8 }}
              icon={({ size, color }) => (dialog?.destructive ? <Trash2 size={size} color={color} /> : <Check size={size} color={color} />)}
              textColor={dialog?.destructive ? palette.danger : palette.primary}
              onPress={() => {
                const action = library.confirm?.onConfirm;
                library.closeConfirm();
                action?.();
              }}
            >
              {dialog?.confirmLabel ?? 'OK'}
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </Screen>
  );
}
