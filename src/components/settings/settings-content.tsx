import Constants from 'expo-constants';
import { ScrollView, View } from 'react-native';

import { OptionChips } from '@/components/settings/option-chips';
import { SettingRow } from '@/components/settings/setting-row';
import { Card } from '@/components/ui/card';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Text } from '@/components/ui/text';
import { useLibraryTotals } from '@/features/saved/use-library-totals';
import { useSettingsActions } from '@/features/settings/use-settings-actions';
import { useEngineStatus } from '@/hooks/use-engine-status';
import type { ThemeMode } from '@/lib/theme/tokens';
import { formatBytes } from '@/lib/utils/format';
import { CEILING_OPTIONS, CONTAINER_OPTIONS, useSettingsStore } from '@/stores/settings-store';
import { useThemeStore } from '@/stores/theme-store';

const THEME_OPTIONS: { value: ThemeMode; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'amoled', label: 'AMOLED' },
  { value: 'system', label: 'System' },
];

const CEILING_CHIPS = CEILING_OPTIONS.map((height) => ({
  value: height,
  label: `${height}p`,
}));

/** Settings body. The route renders this inside `Screen` with the header. */
export function SettingsContent(): React.ReactElement {
  const themeMode = useThemeStore((state) => state.mode);
  const ceiling = useSettingsStore((state) => state.ceiling);
  const container = useSettingsStore((state) => state.container);
  const actions = useSettingsActions();
  const totals = useLibraryTotals();
  const engine = useEngineStatus();

  const version = Constants.expoConfig?.version ?? '0.1.0';
  const engineLabel =
    engine.status === 'ready' && engine.info
      ? `yt-dlp ${engine.info.ytdlpVersion}`
      : engine.status === 'checking'
        ? 'Checking…'
        : 'Not installed';

  const storageLabel =
    totals.videos > 0
      ? `${totals.videos} ${totals.videos === 1 ? 'video' : 'videos'} · ${formatBytes(totals.bytes) ?? '0 B'}`
      : 'Empty';

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 32 }} showsVerticalScrollIndicator={false}>
      <View className="gap-4">
        {actions.error ? (
          <Text variant="caption" tone="danger">
            {actions.error}
          </Text>
        ) : null}

        <Section label="Appearance">
          <Card className="gap-3">
            <SegmentedControl
              accessibilityLabel="Theme"
              options={THEME_OPTIONS}
              value={themeMode}
              onChange={(value) => void actions.setTheme(value)}
            />
            <Text variant="caption" tone="muted">
              AMOLED is pure black for OLED screens. System follows the Android setting.
            </Text>
          </Card>
        </Section>

        <Section label="Downloading">
          <Card className="gap-4">
            <View className="gap-2">
              <Text variant="body" className="font-medium">
                Quality ceiling
              </Text>
              <Text variant="caption" tone="muted">
                Grabber never downloads above this. If nothing fits, the download fails instead of
                going higher.
              </Text>
              <OptionChips
                accessibilityLabel="Quality ceiling"
                options={CEILING_CHIPS}
                value={ceiling}
                onChange={(height) => void actions.setCeiling(height)}
              />
            </View>

            <View className="gap-2 border-t border-line pt-4">
              <Text variant="body" className="font-medium">
                Container
              </Text>
              <Text variant="caption" tone="muted">
                Preferred file type. Grabber falls back to MKV when MP4 cannot hold the streams
                unchanged.
              </Text>
              <OptionChips
                accessibilityLabel="Container"
                options={CONTAINER_OPTIONS}
                value={container}
                onChange={(next) => void actions.setContainer(next)}
              />
            </View>
          </Card>
        </Section>

        <Section label="Storage">
          <Card flush>
            <SettingRow
              title="Save location"
              description="Visible in your gallery"
              accessory={
                <Text variant="caption" tone="muted">
                  Movies/Grabber
                </Text>
              }
            />
            <SettingRow
              divider
              title="Saved videos"
              description="On this device"
              accessory={
                <Text variant="caption" tone="muted">
                  {storageLabel}
                </Text>
              }
            />
            <SettingRow
              divider
              title="Files stay on this device"
              description="No account, no upload, no telemetry"
            />
          </Card>
        </Section>

        <Section label="About">
          <Card flush>
            <SettingRow
              title="Version"
              accessory={
                <Text variant="caption" tone="muted">
                  {version}
                </Text>
              }
            />
            <SettingRow
              divider
              title="Download engine"
              description="yt-dlp and FFmpeg, bundled"
              accessory={
                <Text variant="caption" tone="muted">
                  {engineLabel}
                </Text>
              }
            />
            <SettingRow
              divider
              title="Supported sources"
              description="Public Facebook and TikTok links"
            />
          </Card>
        </Section>
      </View>
    </ScrollView>
  );
}

function Section({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <View className="gap-2">
      <Text variant="label" tone="muted" className="uppercase">
        {label}
      </Text>
      {children}
    </View>
  );
}
