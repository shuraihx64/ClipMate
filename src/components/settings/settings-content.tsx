import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import * as LegacyFileSystem from 'expo-file-system/legacy';
import * as Linking from 'expo-linking';
import {
  AudioLines,
  Bookmark,
  Captions,
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronRight,
  Download,
  ExternalLink,
  Cpu,
  Eraser,
  FileAudio,
  FileVideo,
  FolderOpen,
  HardDrive,
  Heart,
  Image as ImageIcon,
  Info,
  Layers,
  MonitorPlay,
  Moon,
  MoonStar,
  Palette,
  RefreshCw,
  Scale,
  ScrollText,
  ShieldCheck,
  Smartphone,
  Sun,
  Tags,
  Trash2,
  Type,
  Wifi,
  X,
} from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Button as PaperButton, Dialog, Portal } from 'react-native-paper';
import { Switch } from '@/components/ui/switch';
import { ProgressBar } from '@/components/ui/progress-bar';

import { PickerRow, type PickerOption } from '@/components/settings/picker-row';
import { SettingRow } from '@/components/settings/setting-row';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { useLibraryTotals } from '@/features/saved/use-library-totals';
import { useSettingsActions } from '@/features/settings/use-settings-actions';
import { useEngineStatus } from '@/hooks/use-engine-status';
import { checkAppUpdate } from '@/features/settings/update-check';
import type { ThemeMode } from '@/lib/theme/tokens';
import { useResolvedTheme } from '@/lib/theme/use-resolved-theme';
import { formatBytes } from '@/lib/utils/format';
import { useSettingsStore } from '@/stores/settings-store';
import { type FontScale, useThemeStore } from '@/stores/theme-store';

const THEME_PICKER_LABELS: readonly { value: ThemeMode; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'amoled', label: 'AMOLED' },
  { value: 'system', label: 'System' },
];

const FONT_SCALE_OPTIONS: readonly PickerOption<FontScale>[] = [
  { value: 'compact', label: 'Compact (90%)' },
  { value: 'default', label: 'Default (100%)' },
  { value: 'large', label: 'Large (120%)' },
];

const QUALITY_OPTIONS: readonly PickerOption<number>[] = [
  { value: 0, label: 'Best', hint: 'Highest available' },
  { value: 2160, label: '2160p', hint: '4K Ultra HD' },
  { value: 1440, label: '1440p', hint: '2K QHD' },
  { value: 1080, label: '1080p', hint: 'Full HD' },
  { value: 720, label: '720p', hint: 'HD' },
  { value: 480, label: '480p', hint: 'SD' },
  { value: 360, label: '360p', hint: 'Data saver' },
];

const AUDIO_QUALITY_OPTIONS: readonly PickerOption<'best' | '320' | '192' | '128' | '64'>[] = [
  { value: 'best', label: 'Best', hint: 'Highest available' },
  { value: '320', label: '320 kbps', hint: 'High' },
  { value: '192', label: '192 kbps', hint: 'Good' },
  { value: '128', label: '128 kbps', hint: 'Standard' },
  { value: '64', label: '64 kbps', hint: 'Small size' },
];

const AUDIO_FORMAT_OPTIONS: readonly PickerOption<'m4a' | 'mp3' | 'opus'>[] = [
  { value: 'm4a', label: 'M4A', hint: 'Best compatibility' },
  { value: 'mp3', label: 'MP3', hint: 'Universal' },
  { value: 'opus', label: 'Opus', hint: 'Smaller files' },
];

const CONTAINER_PICKER_OPTIONS: readonly PickerOption<'mp4' | 'mkv'>[] = [
  { value: 'mp4', label: 'MP4', hint: 'Most compatible' },
  { value: 'mkv', label: 'MKV', hint: 'Holds any codec unchanged' },
];

const CONCURRENCY_PICKER_OPTIONS: readonly PickerOption<1 | 2 | 3>[] = [
  { value: 1, label: '1', hint: 'One at a time' },
  { value: 2, label: '2', hint: 'Two at once' },
  { value: 3, label: '3', hint: 'Three at once' },
];

type ConfirmState = { title: string; message: string; confirmLabel: string; onConfirm: () => void; destructive?: boolean; hideCancel?: boolean } | null;

type UpdateModalState = {
  kind: 'app';
  phase: 'checking' | 'available' | 'up-to-date' | 'error';
  progress: number;
  title: string;
  message: string;
  versionLabel?: string;
  url?: string;
} | null;

export function SettingsContent(): React.ReactElement {
  const router = useRouter();
  const { palette } = useResolvedTheme();
  const themeMode = useThemeStore((state) => state.mode);
  const fontScale = useThemeStore((state) => state.fontScale);
  const applyFontScale = useThemeStore((state) => state.applyFontScale);
  const ceiling = useSettingsStore((state) => state.ceiling);
  const audioQuality = useSettingsStore((state) => state.audioQuality);
  const audioFormat = useSettingsStore((state) => state.audioFormat);
  const container = useSettingsStore((state) => state.container);
  const wifiOnly = useSettingsStore((state) => state.wifiOnly);
  const downloadSubtitles = useSettingsStore((state) => state.downloadSubtitles);
  const includeChapters = useSettingsStore((state) => state.includeChapters);
  const embedMetadata = useSettingsStore((state) => state.embedMetadata);
  const embedThumbnail = useSettingsStore((state) => state.embedThumbnail);
  const maxConcurrentDownloads = useSettingsStore((state) => state.maxConcurrentDownloads);
  const downloadLocation = useSettingsStore((state) => state.downloadLocation);
  const normalizedDownloadLocation = (downloadLocation || '').trim().replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  const isDefaultDownloadBase =
    !normalizedDownloadLocation ||
    normalizedDownloadLocation.toLowerCase() === 'download/clipmate' ||
    normalizedDownloadLocation.toLowerCase() === 'downloads/clipmate' ||
    normalizedDownloadLocation.toLowerCase() === 'movies/clipmate';
  const videoSavePath = isDefaultDownloadBase
    ? 'Download/ClipMate/Video'
    : normalizedDownloadLocation.toLowerCase().endsWith('/audio')
      ? normalizedDownloadLocation.slice(0, -'/audio'.length) + '/Video'
      : normalizedDownloadLocation.toLowerCase().endsWith('/video')
        ? normalizedDownloadLocation
        : normalizedDownloadLocation.toLowerCase().endsWith('/clipmate')
          ? `${normalizedDownloadLocation}/Video`
          : normalizedDownloadLocation;
  const audioSavePath = isDefaultDownloadBase
    ? 'Download/ClipMate/Audio'
    : normalizedDownloadLocation.toLowerCase().endsWith('/video')
      ? normalizedDownloadLocation.slice(0, -'/video'.length) + '/Audio'
      : normalizedDownloadLocation.toLowerCase().endsWith('/audio')
        ? normalizedDownloadLocation
        : normalizedDownloadLocation.toLowerCase().endsWith('/clipmate')
          ? `${normalizedDownloadLocation}/Audio`
          : normalizedDownloadLocation;
  const actions = useSettingsActions();
  const totals = useLibraryTotals();
  const engine = useEngineStatus();
  const [confirm, setConfirm] = useState<ConfirmState>(null);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmState>(null);
  useEffect(() => { if (confirm) setConfirmDialog(confirm); }, [confirm]);
  const [checkingAppUpdate, setCheckingAppUpdate] = useState(false);
  const [updateModal, setUpdateModal] = useState<UpdateModalState>(null);
  const [updateModalContent, setUpdateModalContent] = useState<UpdateModalState>(null);
  useEffect(() => { if (updateModal) setUpdateModalContent(updateModal); }, [updateModal]);
  const modal = updateModal ?? updateModalContent;

  const version = Constants.expoConfig?.version ?? '0.1.0';
  const engineLabel =
    engine.status === 'ready' && engine.info
      ? 'Ready'
      : engine.status === 'checking'
        ? 'Checking...'
        : engine.reason === 'start-failed'
          ? 'Failed to start'
          : 'Not installed';

  const themePickerOptions: PickerOption<ThemeMode>[] = THEME_PICKER_LABELS.map((option) => ({
    ...option,
    icon: (selected: boolean) => {
      const color = selected ? palette.primary : palette.fgMuted;
      switch (option.value) {
        case 'light':
          return <Sun size={18} color={color} />;
        case 'dark':
          return <Moon size={18} color={color} />;
        case 'amoled':
          return <MoonStar size={18} color={color} />;
        case 'system':
          return <Smartphone size={18} color={color} />;
      }
    },
  }));

  return (
    <>
      <ScrollView contentContainerStyle={{ paddingBottom: 16 }} showsVerticalScrollIndicator={false}>
        <View className="gap-4">
        {actions.error ? (
          <Text variant="caption" tone="danger">
            {actions.error}
          </Text>
        ) : null}

        <Section label="Appearance">
          <Card flush>
            <PickerRow
              icon={<Palette size={18} color={palette.fgMuted} />}
              title="Theme"
              description="App colour palette"
              options={themePickerOptions}
              value={themeMode}
              onChange={(value) => void actions.setTheme(value)}
            />
            <PickerRow
              divider
              icon={<Type size={18} color={palette.fgMuted} />}
              title="Font size"
              description="Text scale across the app"
              options={FONT_SCALE_OPTIONS}
              value={fontScale}
              onChange={applyFontScale}
            />
          </Card>
        </Section>

        <Section label="Downloading">
          <Card flush>
            <PickerRow
              icon={<MonitorPlay size={18} color={palette.fgMuted} />}
              title="Preferred video quality"
              description="Used as default when downloading video"
              options={QUALITY_OPTIONS}
              value={ceiling}
              onChange={(height) => void actions.setCeiling(height)}
            />
            <PickerRow
              divider
              icon={<FileVideo size={18} color={palette.fgMuted} />}
              title="Video format"
              description="Preferred video file format"
              sheetSubtitle="ClipMate falls back to MKV when MP4 cannot hold the streams unchanged."
              options={CONTAINER_PICKER_OPTIONS}
              value={container}
              onChange={(next) => void actions.setContainer(next)}
            />
            <PickerRow
              divider
              icon={<AudioLines size={18} color={palette.fgMuted} />}
              title="Preferred audio quality"
              description="Used as default when downloading audio"
              options={AUDIO_QUALITY_OPTIONS}
              value={audioQuality}
              onChange={(value) => void actions.setAudioQuality(value as any)}
            />
            <PickerRow
              divider
              icon={<FileAudio size={18} color={palette.fgMuted} />}
              title="Audio format"
              description="Preferred audio file format"
              sheetSubtitle="Used when saving audio-only downloads."
              options={AUDIO_FORMAT_OPTIONS}
              value={audioFormat}
              onChange={(value) => void actions.setAudioFormat(value as any)}
            />
            <PickerRow
              divider
              icon={<Layers size={18} color={palette.fgMuted} />}
              title="Simultaneous downloads"
              description="Active downloads at the same time"
              sheetSubtitle="How many videos can download concurrently."
              options={CONCURRENCY_PICKER_OPTIONS}
              value={maxConcurrentDownloads}
              onChange={(count) => void actions.setMaxConcurrentDownloads(count)}
            />
          </Card>

          <Card flush>
            <SettingRow
              icon={<Wifi size={18} color={palette.fgMuted} />}
              title="Wi-Fi only"
              description="Pause or refuse downloads on cellular data"
              accessory={
                <Switch
                  accessibilityLabel="Wi-Fi only"
                  checked={wifiOnly}
                  onCheckedChange={(value) => void actions.setWifiOnly(value)}
                />
              }
            />
            <SettingRow
              divider
              icon={<Captions size={18} color={palette.fgMuted} />}
              title="Download subtitles"
              description="Save captions when the platform provides them"
              accessory={
                <Switch
                  accessibilityLabel="Download subtitles"
                  checked={downloadSubtitles}
                  onCheckedChange={(value) => void actions.setDownloadSubtitles(value)}
                />
              }
            />
            <SettingRow
              divider
              icon={<Bookmark size={18} color={palette.fgMuted} />}
              title="Include chapters"
              description="Embed chapter markers when the platform provides them"
              accessory={
                <Switch
                  accessibilityLabel="Include chapters"
                  checked={includeChapters}
                  onCheckedChange={(value) => void actions.setIncludeChapters(value)}
                />
              }
            />
            <SettingRow
              divider
              icon={<Tags size={18} color={palette.fgMuted} />}
              title="Embed metadata"
              description="Write title and uploader tags into the file"
              accessory={
                <Switch
                  accessibilityLabel="Embed metadata"
                  checked={embedMetadata}
                  onCheckedChange={(value) => void actions.setEmbedMetadata(value)}
                />
              }
            />
            <SettingRow
              divider
              icon={<ImageIcon size={18} color={palette.fgMuted} />}
              title="Embed thumbnail"
              description="Attach the cover frame when supported"
              accessory={
                <Switch
                  accessibilityLabel="Embed thumbnail"
                  checked={embedThumbnail}
                  onCheckedChange={(value) => void actions.setEmbedThumbnail(value)}
                />
              }
            />
          </Card>
        </Section>

        <Section label="Storage">
          <Card flush>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Save location"
              onPress={() => {
                void (async () => {
                  try {
                    const saf = (LegacyFileSystem as any).StorageAccessFramework;
                    if (!saf?.requestDirectoryPermissionsAsync) {
                      setConfirm({
                        title: 'Save location unavailable',
                        message: 'Folder picker is not available in this build.',
                        confirmLabel: 'OK',
                        hideCancel: true,
                        onConfirm: () => undefined,
                      });
                      return;
                    }
                    const perm = await saf.requestDirectoryPermissionsAsync();
                    if (!perm.granted) return;
                    const uri: string = perm.directoryUri ?? '';
                    const decoded = decodeURIComponent(uri);
                    const match = decoded.match(/tree\/(.+)$/);
                    const picked = (match?.[1] ? match[1].replace(/^primary:/, '').replace(/:/g, '/') : uri)
                      .trim()
                      .replace(/\\/g, '/')
                      .replace(/\/+$/, '');
                    let base = picked || 'Download/ClipMate';
                    const lower = base.toLowerCase();
                    if (lower.endsWith('/clipmate/video') || lower.endsWith('/clipmate/audio')) {
                      base = base.replace(/\/(video|audio)$/i, '');
                    } else if (lower === 'download/clipmate' || lower === 'downloads/clipmate') {
                      base = 'Download/ClipMate';
                    } else if (!lower.endsWith('/clipmate')) {
                      base = `${base}/ClipMate`;
                    }
                    await actions.setDownloadLocation(base);
                  } catch {
                    setConfirm({
                      title: 'Could not change save location',
                      message: 'Please try again.',
                      confirmLabel: 'OK',
                      hideCancel: true,
                      onConfirm: () => undefined,
                    });
                  }
                })();
              }}
              className="active:bg-surface-alt"
            >
              <View className="flex-row items-start gap-3 px-4 py-3.5">
                <View className="mt-0.5 items-center justify-center">
                  <FolderOpen size={18} color={palette.fgMuted} />
                </View>
                <View className="flex-1 gap-1">
                  <View className="flex-row items-center justify-between gap-2">
                    <Text variant="body" className="font-medium">Save location</Text>
                    <View className="flex-row items-center gap-1.5 shrink">
                      <Text variant="caption" tone="muted" numberOfLines={1}>{downloadLocation}</Text>
                      <ChevronRight size={18} color={palette.fgMuted} />
                    </View>
                  </View>
                  <View className="mt-1 gap-0.5 rounded-md bg-surface-alt px-2 py-1.5">
                    <Text variant="caption" tone="muted" numberOfLines={1}>{`Video: ${videoSavePath}`}</Text>
                    <Text variant="caption" tone="muted" numberOfLines={1}>{`Audio: ${audioSavePath}`}</Text>
                  </View>
                </View>
              </View>
            </Pressable>
            <SettingRow
              divider
              icon={<Eraser size={18} color={palette.fgMuted} />}
              title="Clear failed jobs"
              description="Remove failed and cancelled entries from Activity"
              onPress={() =>
                setConfirm({
                  title: 'Clear failed jobs?',
                  message: 'Failed and cancelled entries will be removed from Activity.',
                  confirmLabel: 'Clear',
                  destructive: true,
                  onConfirm: () => void actions.clearFailedJobs(),
                })
              }
            />
            <SettingRow
              divider
              icon={<Trash2 size={18} color={palette.fgMuted} />}
              title="Clear saved history"
              description="Remove entries from Saved. Video files stay in your gallery"
              onPress={() =>
                setConfirm({
                  title: 'Clear saved history?',
                  message: 'History entries are removed from ClipMate. Your video files stay in your gallery.',
                  confirmLabel: 'Clear',
                  destructive: true,
                  onConfirm: () => void actions.clearSavedHistory(),
                })
              }
            />
          </Card>
        </Section>

        <Section label="About">
          <Card flush>
            <SettingRow
              icon={<Info size={18} color={palette.fgMuted} />}
              title="Version"
              description="Current app version"
              accessory={<Text variant="caption" tone="muted">{version}</Text>}
            />
            <SettingRow
              divider
              icon={<RefreshCw size={18} color={palette.fgMuted} />}
              title="Check for app update"
              description={checkingAppUpdate ? 'Checking for updates...' : 'See if a newer app version is available'}
              onPress={() => {
                if (checkingAppUpdate) return;
                setCheckingAppUpdate(true);
                setUpdateModal({ kind: 'app', phase: 'checking', progress: 0.15, title: 'Checking for app update', message: 'Contacting GitHub releases...', versionLabel: version });
                void (async () => {
                  try {
                    setUpdateModal((m) => m?.kind === 'app' ? { ...m, progress: 0.6, message: 'Comparing versions...' } : m);
                    const info = await checkAppUpdate();
                    if (!info.updateAvailable) {
                      setUpdateModal({ kind: 'app', phase: 'up-to-date', progress: 1, title: 'App is up to date', message: "You're on the latest available version.", versionLabel: `Current: ${info.currentVersion}`, url: info.url });
                      return;
                    }
                    setUpdateModal({ kind: 'app', phase: 'available', progress: 1, title: 'App update available', message: 'A newer version is available. Open the release page to download the update.', versionLabel: `Current: ${info.currentVersion}  ·  Latest: ${info.latestVersion}`, url: info.url });
                  } catch {
                    setUpdateModal({ kind: 'app', phase: 'error', progress: 1, title: 'Could not check for updates', message: 'Check your connection and try again.' });
                  } finally {
                    setCheckingAppUpdate(false);
                  }
                })();
              }}
              accessory={<ChevronRight size={18} color={palette.fgMuted} />}
            />
            <SettingRow
              divider
              icon={<Cpu size={18} color={palette.fgMuted} />}
              title="Download engine"
              description="yt-dlp and FFmpeg, bundled"
              accessory={<Text variant="caption" tone="muted">{engineLabel}</Text>}
            />
            <SettingRow
              divider
              icon={<ScrollText size={18} color={palette.fgMuted} />}
              title="Licences"
              description="Open source libraries and notices"
              onPress={() => router.push('/licences')}
              accessory={<ChevronRight size={18} color={palette.fgMuted} />}
            />
          </Card>
        </Section>

        <View className="flex-row items-center justify-center gap-1.5 pb-2 pt-3">
          <Text variant="caption" tone="muted">Made with</Text>
          <Heart size={13} color={palette.danger} fill={palette.danger} />
          <Text variant="caption" tone="muted">from Sri Lanka</Text>
        </View>
      </View>
      </ScrollView>

      <Portal>
        <Dialog visible={!!updateModal} onDismiss={() => { if (updateModal?.phase !== 'checking') setUpdateModal(null); }}>
          <Dialog.Title>{modal?.title ?? ''}</Dialog.Title>
          <Dialog.Content style={{ paddingHorizontal: 20, paddingBottom: 8 }}>
            <View className="gap-3">
              <View className="flex-row items-center gap-3">
                <View className="h-10 w-10 items-center justify-center rounded-control bg-bg">
                  {modal?.phase === 'checking' ? <RefreshCw size={20} color={palette.primary} /> : null}
                  {modal?.phase === 'available' ? <Download size={20} color={palette.primary} /> : null}
                  {modal?.phase === 'up-to-date' ? <CheckCircle2 size={20} color={palette.primary} /> : null}
                  {modal?.phase === 'error' ? <AlertCircle size={20} color={palette.danger} /> : null}
                </View>
                <View className="flex-1">
                  <Text variant="body" tone="muted">{modal?.message ?? ''}</Text>
                </View>
              </View>

              {modal?.versionLabel ? (
                <Text variant="caption" tone="muted">{modal?.versionLabel}</Text>
              ) : null}

              <View className="gap-1.5">
                <ProgressBar value={modal?.progress ?? 0} accessibilityLabel={modal?.title} />
                <Text variant="caption" tone="muted">
                  {modal?.phase === 'checking'
                    ? `Checking... ${Math.round((modal?.progress ?? 0) * 100)}%`
                    : modal?.phase === 'available'
                      ? 'Update found'
                      : modal?.phase === 'up-to-date'
                        ? 'No update needed'
                        : modal?.phase === 'error'
                          ? 'Check failed'
                          : ''}
                </Text>
              </View>
            </View>
          </Dialog.Content>
          <Dialog.Actions style={{ paddingLeft: 20, paddingRight: 24, paddingBottom: 24, paddingTop: 16, gap: 12 }}>
            {modal && modal.phase !== 'checking' ? (
              <PaperButton style={{ borderRadius: 999 }} buttonColor={palette.surfaceAlt} contentStyle={{ paddingHorizontal: 8 }} icon={({ size, color }) => <X size={size} color={color} />} textColor={palette.fg} onPress={() => setUpdateModal(null)}>Close</PaperButton>
            ) : null}
            {modal && modal.phase !== 'checking' && updateModal?.url && (modal.phase === 'available' || modal.phase === 'up-to-date') ? (
              <PaperButton
                style={{ borderRadius: 999 }}
                buttonColor={palette.surfaceAlt}
                contentStyle={{ paddingHorizontal: 8 }}
                icon={({ size, color }) => <ExternalLink size={size} color={color} />}
                textColor={palette.primary}
                onPress={() => {
                  const url = updateModal?.url;
                  setUpdateModal(null);
                  if (url) void Linking.openURL(url);
                }}
              >
                {modal?.phase === 'available' ? 'Open release' : 'Open releases'}
              </PaperButton>
            ) : null}
          </Dialog.Actions>
        </Dialog>
      </Portal>

      <Portal>
        <Dialog visible={!!confirm} onDismiss={() => setConfirm(null)}>
          <Dialog.Title>{confirmDialog?.title ?? ''}</Dialog.Title>
          <Dialog.Content style={{ paddingHorizontal: 20, paddingBottom: 8 }}>
            <Text variant="body" tone="muted">{confirmDialog?.message ?? ''}</Text>
          </Dialog.Content>
          <Dialog.Actions style={{ paddingLeft: 20, paddingRight: 24, paddingBottom: 24, paddingTop: 16, gap: 12 }}>
            {!confirmDialog?.hideCancel ? (
              <PaperButton style={{ borderRadius: 999 }} buttonColor={palette.surfaceAlt} contentStyle={{ paddingHorizontal: 8 }} icon={({ size, color }) => <X size={size} color={color} />} textColor={palette.fg} onPress={() => setConfirm(null)}>
                Cancel
              </PaperButton>
            ) : null}
            <PaperButton
              style={{ borderRadius: 999 }}
              buttonColor={palette.surfaceAlt}
              contentStyle={{ paddingHorizontal: 8 }}
              icon={({ size, color }) => {
                const label = confirmDialog?.confirmLabel ?? 'OK';
                if (label === 'Open') return <ExternalLink size={size} color={color} />;
                if (label === 'Clear' || label === 'Delete') return <Trash2 size={size} color={color} />;
                return <Check size={size} color={color} />;
              }}
              textColor={confirmDialog?.destructive ? palette.danger : palette.primary}
              onPress={() => {
                const action = confirm?.onConfirm;
                setConfirm(null);
                action?.();
              }}
            >
              {confirmDialog?.confirmLabel ?? 'OK'}
            </PaperButton>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </>
  );
}

function Section({ label, children }: { label: string; children: React.ReactNode }): React.ReactElement {
  return (
    <View className="gap-2">
      <Text variant="label" tone="muted" className="px-1 uppercase tracking-[0.8px]">
        {label}
      </Text>
      {children}
    </View>
  );
}


