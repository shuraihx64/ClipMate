import * as Clipboard from 'expo-clipboard';
import { Download } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { UrlInput } from '@/components/ui/url-input';
import { errorTitle } from '@/features/downloader/errors';
import { parseVideoUrl } from '@/features/downloader/url-validation';
import { useDownloadAction } from '@/hooks/use-download-action';
import { useEngineStatus } from '@/hooks/use-engine-status';
import { useResolvedTheme } from '@/lib/theme/use-resolved-theme';
import { useSettingsStore } from '@/stores/settings-store';

/**
 * The one gesture: paste, tap Download.
 *
 * There is no format screen and no confirmation step. The button is disabled
 * only when the engine genuinely is not in the build, and the reason is always
 * visible next to it.
 */
export function DownloadComposer() {
  const { palette } = useResolvedTheme();
  const { status } = useEngineStatus();
  const { start } = useDownloadAction();
  const ceiling = useSettingsStore((state) => state.ceiling);
  const container = useSettingsStore((state) => state.container);

  const [url, setUrl] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const engineReady = status !== 'unavailable';

  async function handlePaste() {
    try {
      const text = await Clipboard.getStringAsync();
      if (!text) return;
      setUrl(text);
      setError(null);
    } catch {
      setError('Could not read the clipboard.');
    }
  }

  async function handleSubmit() {
    const parsed = parseVideoUrl(url);
    if (!parsed.ok) {
      setError(errorTitle(parsed.code));
      return;
    }

    setError(null);
    setBusy(true);
    const outcome = await start(parsed.url, ceiling, container);
    setBusy(false);

    if (!outcome.ok) {
      setError(errorTitle(outcome.error.code));
      return;
    }

    // Phase 6: the job appears in Activity through the download manager.
    setUrl('');
  }

  return (
    <Card className="gap-3">
      <View className="gap-1">
        <Text variant="section">Download a video</Text>
        <Text variant="caption" tone="muted">
          Public Facebook and TikTok videos only.
        </Text>
      </View>

      <UrlInput
        value={url}
        onChangeText={(next) => {
          setUrl(next);
          if (error) setError(null);
        }}
        onPastePress={handlePaste}
        onClearPress={() => {
          setUrl('');
          setError(null);
        }}
        error={error}
        onSubmitEditing={handleSubmit}
        editable={!busy}
      />

      <Button
        label={busy ? 'Starting…' : 'Download'}
        onPress={handleSubmit}
        loading={busy}
        disabled={!engineReady || url.trim().length === 0}
        icon={<Download size={18} color={palette.onPrimary} />}
      />

      <Text variant="caption" tone="muted">
        Saves at up to {ceiling}p as {container.toUpperCase()} · change in Settings
      </Text>
    </Card>
  );
}
