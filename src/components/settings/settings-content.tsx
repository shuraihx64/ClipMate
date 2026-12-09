import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import * as LegacyFileSystem from 'expo-file-system/legacy';
import * as Linking from 'expo-linking';
import {
  AudioLines,
  Bookmark,
  Captions,
  ChevronRight,
  Cpu,
  Eraser,
  FileAudio,
  FileVideo,
  FolderOpen,
  HardDrive,
  Image as ImageIcon,
  Info,
  Layers,
  MonitorPlay,
  Moon,
  MoonStar,
  Palette,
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
import { useState } from 'react';
import { Modal, Pressable, ScrollView, TextInput, View } from 'react-native';
import { Switch } from '@/components/ui/switch';

import { PickerRow, type PickerOption } from '@/components/settings/picker-row';
import { SettingRow } from '@/components/settings/setting-row';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { useLibraryTotals } from '@/features/saved/use-library-totals';
import { useSettingsActions } from '@/features/settings/use-settings-actions';
import { useEngineStatus } from '@/hooks/use-engine-status';
import { checkAppUpdate, checkYtdlpUpdate } from '@/features/settings/update-check';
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

function ConfirmModal({
  visible,
  title,
  message,
  confirmLabel,
  onConfirm,
  onClose,
  destructive = false,
}: {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
  destructive?: boolean;
}) {
  const { palette } = useResolvedTheme();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable className="flex-1 items-center justify-center bg-black/60 px-6" onPress={onClose}>
        <Pressable onPress={(e) => e.stopPropagation()} className="w-full rounded-card border border-line bg-surface p-5">
          <View className="mb-4 gap-1">
            <Text variant="section">{title}</Text>
            <Text variant="caption" tone="muted">{message}</Text>
          </View>
          <View className="flex-row justify-end gap-2">
            <Button label="Cancel" variant="ghost" onPress={onClose} />
            <Button
              label={confirmLabel}
              variant={destructive ? 'secondary' : 'primary'}
              onPress={() => {
                onClose();
                onConfirm();
              }}
              icon={destructive ? <Trash2 size={16} color={palette.fg} /> : undefined}
            />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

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
  const actions = useSettingsActions();
  const totals = useLibraryTotals();
  const engine = useEngineStatus();
  const [confirm, setConfirm] = useState<{ title: string; message: string; confirmLabel: string; onConfirm: () => void } | null>(null);
  const [checkingAppUpdate, setCheckingAppUpdate] = useState(false);
  const [checkingYtdlpUpdate, setCheckingYtdlpUpdate] = useState(false);

  const version = Constants.expoConfig?.version ?? '0.1.0';
  const engineLabel =
    engine.status === 'ready' && engine.info
      ? `yt-dlp `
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
    <ScrollView contentContainerStyle={{ paddingBottom: 32 }} showsVerticalScrollIndicator={false}>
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
              sheetSubtitle="If nothing fits, the download fails instead of going higher."
              options={QUALITY_OPTIONS}
              value={ceiling}
              onChange={(height) => void actions.setCeiling(height)}
            />
            <PickerRow
              divider
              icon={<FileVideo size={18} color={palette.fgMuted} />}
              title="Video format"
              description="Preferred video file format"
              sheetSubtitle="Grabber falls back to MKV when MP4 cannot hold the streams unchanged."
              options={CONTAINER_PICKER_OPTIONS}
              value={container}
              onChange={(next) => void actions.setContainer(next)}
            />
            <PickerRow
              divider
              icon={<AudioLines size={18} color={palette.fgMuted} />}
              title="Preferred audio quality"
              description="Used as default when downloading audio"
              sheetSubtitle="The closest available audio quality will be selected."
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
            <SettingRow
              icon={<FolderOpen size={18} color={palette.fgMuted} />}
              title="Save location"
              description="Choose a folder on this device"
              onPress={() => {
                void (async () => {
                  try {
                    const saf = (LegacyFileSystem as any).StorageAccessFramework;
                    if (!saf?.requestDirectoryPermissionsAsync) {
                      setConfirm({
                        title: 'Save location unavailable',
                        message: 'Folder picker is not available in this build.',
                        confirmLabel: 'OK',
                        onConfirm: () => undefined,
                      });
                      return;
                    }
                    const perm = await saf.requestDirectoryPermissionsAsync();
                    if (!perm.granted) return;
                    const uri: string = perm.directoryUri ?? '';
                    const decoded = decodeURIComponent(uri);
                    const match = decoded.match(/tree\/(.+)$/);
                    const picked = match?.[1] ? match[1].replace(/^primary:/, '').replace(/:/g, '/') : uri;
                    await actions.setDownloadLocation(picked || 'Movies/Grabber');
                  } catch {
                    setConfirm({
                      title: 'Could not change save location',
                      message: 'Please try again.',
                      confirmLabel: 'OK',
                      onConfirm: () => undefined,
                    });
                  }
                })();
              }}
              accessory={
                <View className="flex-row items-center gap-1.5">
                  <Text variant="caption" tone="muted" numberOfLines={1}>
                    {downloadLocation}
                  </Text>
                  <ChevronRight size={18} color={palette.fgMuted} />
                </View>
              }
            />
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
                  onConfirm: () => void actions.clearFailedJobs(),
                })
              }
            />
            <SettingRow
              divider
              icon={<Trash2 size={18} color={palette.fgMuted} />}
              title="Clear saved history"
              description="Remove entries from Saved; video files stay in your gallery"
              onPress={() =>
                setConfirm({
                  title: 'Clear saved history?',
                  message: 'History entries are removed from Grabber. Your video files stay in your gallery.',
                  confirmLabel: 'Clear',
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
              description={checkingAppUpdate ? 'Checking for updates...' : 'Tap to check for app updates'}
              onPress={() => {
                if (checkingAppUpdate) return;
                setCheckingAppUpdate(true);
                void (async () => {
                  try {
                    const info = await checkAppUpdate();
                    if (!info.updateAvailable) {
                      setConfirm({
                        title: 'App is up to date',
                        message: `You're on the latest version (${info.currentVersion}).`,
                        confirmLabel: 'OK',
                        onConfirm: () => undefined,
                      });
                      return;
                    }
                    setConfirm({
                      title: 'App update available',
                      message: `Current: ${info.currentVersion}\nLatest: ${info.latestVersion}`,
                      confirmLabel: 'Open',
                      onConfirm: () => {
                        void Linking.openURL(info.url);
                      },
                    });
                  } catch {
                    setConfirm({
                      title: 'Could not check for updates',
                      message: 'Check your connection and try again.',
                      confirmLabel: 'OK',
                      onConfirm: () => undefined,
                    });
                  } finally {
                    setCheckingAppUpdate(false);
                  }
                })();
              }}
              accessory={<Text variant="caption" tone="muted">{version}</Text>}
            />
            <SettingRow
              divider
              icon={<Cpu size={18} color={palette.fgMuted} />}
              title="Download engine"
              description={checkingYtdlpUpdate ? 'Checking for yt-dlp updates...' : 'yt-dlp and FFmpeg, bundled (tap to check yt-dlp)'}
              onPress={() => {
                if (checkingYtdlpUpdate) return;
                const current = engine.info?.ytdlpVersion;
                if (!current) {
                  setConfirm({
                    title: 'Engine not available',
                    message: 'The download engine is not ready in this build.',
                    confirmLabel: 'OK',
                    onConfirm: () => undefined,
                  });
                  return;
                }
                setCheckingYtdlpUpdate(true);
                void (async () => {
                  try {
                    const info = await checkYtdlpUpdate(current);
                    if (!info.updateAvailable) {
                      setConfirm({
                        title: 'yt-dlp is up to date',
                        message: `Installed version: ${info.currentVersion}`,
                        confirmLabel: 'OK',
                        onConfirm: () => undefined,
                      });
                      return;
                    }
                    setConfirm({
                      title: 'yt-dlp update available',
                      message: `Installed: ${info.currentVersion}\nLatest: ${info.latestVersion}\n\nIn-app yt-dlp updates are not installed automatically in this build. Open the release page to update the bundled engine in a new app build.`,
                      confirmLabel: 'Open',
                      onConfirm: () => {
                        void Linking.openURL(info.url);
                      },
                    });
                  } catch {
                    setConfirm({
                      title: 'Could not check yt-dlp updates',
                      message: 'Check your connection and try again.',
                      confirmLabel: 'OK',
                      onConfirm: () => undefined,
                    });
                  } finally {
                    setCheckingYtdlpUpdate(false);
                  }
                })();
              }}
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
      </View>



      <ConfirmModal
        visible={!!confirm}
        title={confirm?.title ?? ''}
        message={confirm?.message ?? ''}
        confirmLabel={confirm?.confirmLabel ?? 'Confirm'}
        onClose={() => setConfirm(null)}
        onConfirm={() => confirm?.onConfirm()}
        destructive
      />
    </ScrollView>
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















