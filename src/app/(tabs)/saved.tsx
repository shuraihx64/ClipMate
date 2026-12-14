import { Check, Download, FolderDown, List, Music, Trash2, Video, X } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { Button, Dialog, Portal } from 'react-native-paper';

import { AppHeader } from '@/components/layout/app-header';
import { Screen } from '@/components/layout/screen';
import { SavedVideoCard } from '@/components/saved/saved-video-card';
import { EmptyState } from '@/components/shared/empty-state';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Text } from '@/components/ui/text';
import { isAudioJob } from '@/features/downloader/job';
import { useSavedLibrary } from '@/features/saved/use-saved-library';
import { useSettingsActions } from '@/features/settings/use-settings-actions';
import { useResolvedTheme } from '@/lib/theme/use-resolved-theme';
import { formatBytes } from '@/lib/utils/format';
import type { DownloadJob } from '@/types/download';

export default function SavedScreen(): React.ReactElement {
  const { palette, theme } = useResolvedTheme();
  const library = useSavedLibrary();
  const actions = useSettingsActions();
  const [dialog, setDialog] = useState(library.confirm);
  const [filter, setFilter] = useState<'all' | 'video' | 'audio'>('all');
  useEffect(() => {
    if (library.confirm) setDialog(library.confirm);
  }, [library.confirm]);
  const filteredVideos = useMemo(() => {
    if (filter === 'all') return library.videos;
    return library.videos.filter((job) => (filter === 'audio' ? isAudioJob(job) : !isAudioJob(job)));
  }, [filter, library.videos]);
  const filteredBytes = useMemo(
    () => filteredVideos.reduce((sum, job) => sum + (job.fileSize ?? 0), 0),
    [filteredVideos],
  );
  const filteredSizeLabel = formatBytes(filteredBytes);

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
      <AppHeader
        title="Saved"
        gap={4}
        icon={<Download size={24} color={palette.primary} strokeWidth={2} />}
        accessory={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear saved history"
            disabled={library.totals.items === 0}
            onPress={() => {
              const next = {
                title: 'Clear saved history?',
                message: 'This removes saved history entries from the app. Files already in your gallery are not deleted.',
                confirmLabel: 'Clear',
                destructive: true,
                onConfirm: () => void actions.clearSavedHistory(),
              };
              setDialog(next);
            }}
            className={`flex-row items-center gap-1.5 rounded-full bg-surface-alt px-3 py-2 active:bg-surface ${library.totals.items === 0 ? 'opacity-40' : ''}`}
          >
            <X size={14} color={palette.fg} />
            <Text variant="caption" className="font-medium">Clear list</Text>
          </Pressable>
        }
      />
      {library.error ? (
        <Text variant="caption" tone="danger" className="pb-2">
          {library.error}
        </Text>
      ) : null}
      <Text variant="caption" tone="muted" className="pb-2">
        {filteredVideos.length} {filteredVideos.length === 1 ? 'item' : 'items'}
        {filteredSizeLabel ? ` · ${filteredSizeLabel}` : ''}
      </Text>
      <View className="pb-3">
        <SegmentedControl
          accessibilityLabel="Saved filter"
          options={[
            { value: 'all', label: 'All', icon: (selected) => <List size={14} color={selected ? (theme === 'light' ? palette.primaryPressed : palette.primary) : palette.fgMuted} /> },
            { value: 'video', label: 'Video', icon: (selected) => <Video size={14} color={selected ? (theme === 'light' ? palette.primaryPressed : palette.primary) : palette.fgMuted} /> },
            { value: 'audio', label: 'Audio', icon: (selected) => <Music size={14} color={selected ? (theme === 'light' ? palette.primaryPressed : palette.primary) : palette.fgMuted} /> },
          ]}
          value={filter}
          onChange={setFilter}
        />
      </View>
      <FlatList
        data={filteredVideos}
        keyExtractor={(job) => job.id}
        contentContainerStyle={{ paddingBottom: 32, gap: 12, flexGrow: 1 }}
        showsVerticalScrollIndicator={false}
        initialNumToRender={8}
        maxToRenderPerBatch={6}
        windowSize={7}
        removeClippedSubviews
        renderItem={renderItem}
        ListEmptyComponent={
          !library.loading ? (
            <View className="flex-1 justify-center py-10">
              <EmptyState
                icon={<FolderDown size={24} color={palette.fgMuted} />}
                title="Nothing saved yet"
              />
            </View>
          ) : undefined
        }
      />

      <Portal>
        <Dialog visible={!!dialog} onDismiss={() => { library.closeConfirm(); setDialog(null); }}>
          <Dialog.Title>{dialog?.title ?? ''}</Dialog.Title>
          <Dialog.Content style={{ paddingHorizontal: 20, paddingBottom: 8 }}>
            <Text variant="body" tone="muted">{dialog?.message ?? ''}</Text>
          </Dialog.Content>
          <Dialog.Actions style={{ paddingLeft: 20, paddingRight: 24, paddingBottom: 24, paddingTop: 16, gap: 12 }}>
            {!dialog?.hideCancel ? (
              <Button style={{ borderRadius: 999 }} buttonColor={palette.surfaceAlt} contentStyle={{ paddingHorizontal: 8 }} icon={({ size, color }) => <X size={size} color={color} />} textColor={palette.fg} onPress={() => { library.closeConfirm(); setDialog(null); }}>Cancel</Button>
            ) : null}
            {dialog?.secondaryLabel ? (
              <Button
                style={{ borderRadius: 999 }}
                buttonColor={palette.surfaceAlt}
                contentStyle={{ paddingHorizontal: 8 }}
                icon={({ size, color }) => <Trash2 size={size} color={color} />}
                textColor={palette.danger}
                onPress={() => {
                  const action = dialog?.onSecondary;
                  library.closeConfirm();
                  setDialog(null);
                  action?.();
                }}
              >
                {dialog.secondaryLabel}
              </Button>
            ) : null}
            <Button
              style={{ borderRadius: 999 }}
              buttonColor={palette.surfaceAlt}
              contentStyle={{ paddingHorizontal: 8 }}
              icon={({ size, color }) => (dialog?.destructive ? <Trash2 size={size} color={color} /> : <Check size={size} color={color} />)}
              textColor={dialog?.destructive ? palette.danger : palette.primary}
              onPress={() => {
                const action = dialog?.onConfirm;
                library.closeConfirm();
                setDialog(null);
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