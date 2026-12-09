import * as Clipboard from 'expo-clipboard';
import { Check, Download, Music2, Video, X } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { Modal, Pressable, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { IconButton } from '@/components/ui/button';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Text } from '@/components/ui/text';
import { UrlInput } from '@/components/ui/url-input';
import { errorTitle } from '@/features/downloader/errors';
import { parseVideoUrl } from '@/features/downloader/url-validation';
import { useDownloadAction } from '@/hooks/use-download-action';
import { useEngineStatus } from '@/hooks/use-engine-status';
import { useSharedUrl } from '@/hooks/use-shared-url';
import { useResolvedTheme } from '@/lib/theme/use-resolved-theme';
import { useSettingsStore } from '@/stores/settings-store';
import type { ExtractedVideo, FormatSummary } from '@/types/download';

type MediaType = 'video' | 'audio';

interface QualityOption {
  id: string;
  label: string;
  hint?: string;
  formatId: string;
}

function audioLabel(format: FormatSummary): string {
  const kb = format.bitrate ? Math.round(format.bitrate) : null;
  if (kb) return `${kb} kbps`;
  if (format.audioCodec) return format.audioCodec.toUpperCase();
  return 'Audio';
}

function buildVideoOptions(formats: FormatSummary[]): QualityOption[] {
  const byHeight = new Map<number, FormatSummary>();
  for (const f of formats) {
    if (!f.height || f.videoCodec === 'none' || !f.videoCodec) continue;
    const existing = byHeight.get(f.height);
    if (!existing || (f.bitrate ?? 0) > (existing.bitrate ?? 0) || (!!f.audioCodec && f.audioCodec !== 'none' && !(existing.audioCodec && existing.audioCodec !== 'none'))) {
      byHeight.set(f.height, f);
    }
  }
  return [...byHeight.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([height, f]) => ({
      id: String(height),
      label: `${height}p`,
      hint: f.fps ? `${Math.round(f.fps)} fps` : undefined,
      formatId: f.formatId,
    }));
}

function buildAudioOptions(formats: FormatSummary[]): QualityOption[] {
  const audio = formats
    .filter((f) => f.audioCodec && f.audioCodec !== 'none' && (!f.videoCodec || f.videoCodec === 'none'))
    .sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0));
  const seen = new Set<string>();
  const options: QualityOption[] = [];
  for (const f of audio) {
    const label = audioLabel(f);
    if (seen.has(label)) continue;
    seen.add(label);
    options.push({ id: f.formatId, label, hint: f.ext?.toUpperCase(), formatId: f.formatId });
  }
  return options;
}

export function DownloadComposer() {
  const { palette } = useResolvedTheme();
  const { status } = useEngineStatus();
  const { inspect, start } = useDownloadAction();
  const preferredCeiling = useSettingsStore((state) => state.ceiling);
  const preferredAudio = useSettingsStore((state) => state.audioQuality);
  const container = useSettingsStore((state) => state.container);

  const [url, setUrl] = useState('');
  const [mediaType, setMediaType] = useState<MediaType>('video');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [options, setOptions] = useState<QualityOption[]>([]);
  const [selectedFormatId, setSelectedFormatId] = useState<string | null>(null);
  const [pendingUrl, setPendingUrl] = useState<string | null>(null);

  const handleSharedUrl = useCallback((shared: string) => {
    setUrl(shared);
    setError(null);
  }, []);

  useSharedUrl(handleSharedUrl);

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
    try {
      const extracted = await inspect(parsed.url);
      const opts = mediaType === 'audio' ? buildAudioOptions(extracted.formats) : buildVideoOptions(extracted.formats);
      if (opts.length === 0) {
        setError(mediaType === 'audio' ? 'No audio formats found for this video.' : 'No video qualities found for this video.');
        return;
      }
      const preferred =
        mediaType === 'audio'
          ? pickPreferredAudio(opts, preferredAudio)
          : pickPreferredVideo(opts, preferredCeiling);
      setOptions(opts);
      setSelectedFormatId(preferred?.formatId ?? opts[0]?.formatId ?? null);
      setPendingUrl(parsed.url);
      setPickerOpen(true);
    } catch (e) {
      setError('Could not fetch available qualities. Check the link and try again.');
    } finally {
      setBusy(false);
    }
  }

  async function confirmDownload() {
    if (!pendingUrl || !selectedFormatId) return;
    setBusy(true);
    setPickerOpen(false);
    const outcome = await start(pendingUrl, preferredCeiling, container, mediaType, { formatId: selectedFormatId });
    setBusy(false);
    if (!outcome.ok) {
      setError(errorTitle(outcome.error.code));
      return;
    }
    setUrl('');
    setPendingUrl(null);
    setSelectedFormatId(null);
    setOptions([]);
  }

  return (
    <Card className="gap-3">
      <View className="gap-1">
        <Text variant="section">Download media</Text>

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

      <SegmentedControl<MediaType>
        accessibilityLabel="Media type"
        value={mediaType}
        onChange={setMediaType}
        options={[
          {
            value: 'video',
            label: 'Video',
            icon: (selected) => <Video size={16} color={selected ? palette.primary : palette.fgMuted} />,
          },
          {
            value: 'audio',
            label: 'Audio',
            icon: (selected) => <Music2 size={16} color={selected ? palette.primary : palette.fgMuted} />,
          },
        ]}
      />

      <Button
        label={busy ? 'Fetching qualities…' : mediaType === 'audio' ? 'Download audio' : 'Download video'}
        onPress={handleSubmit}
        loading={busy}
        disabled={!engineReady || url.trim().length === 0}
        icon={<Download size={18} color="#FFFFFF" />}
      />

      <Modal visible={pickerOpen} transparent animationType="fade" onRequestClose={() => setPickerOpen(false)}>
        <Pressable className="flex-1 justify-end bg-black/60" onPress={() => setPickerOpen(false)}>
          <Pressable onPress={(e) => e.stopPropagation()} className="rounded-t-card border-t border-line bg-surface px-5 pb-8 pt-4">
            <View className="mb-3 flex-row items-center justify-between">
              <View>
                <Text variant="section">{mediaType === 'audio' ? 'Select audio quality' : 'Select video quality'}</Text>
                <Text variant="caption" tone="muted">
                  {mediaType === 'audio' ? 'Choose an audio format to download.' : 'Choose a quality to download.'}
                </Text>
              </View>
              <IconButton accessibilityLabel="Close quality picker" onPress={() => setPickerOpen(false)} icon={<X size={20} color={palette.fgMuted} />} />
            </View>

            <View className="gap-2">
              {options.map((option) => {
                const selected = option.formatId === selectedFormatId;
                return (
                  <Pressable
                    key={option.id + option.formatId}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    accessibilityLabel={option.label}
                    onPress={() => setSelectedFormatId(option.formatId)}
                    className={`min-h-[48px] flex-row items-center justify-between rounded-control border px-4 py-3 ${
                      selected ? 'border-primary bg-surface-alt' : 'border-line bg-bg'
                    }`}
                  >
                    <View className="flex-row items-center gap-2.5">
                      <Text variant="body" className="font-medium" tone={selected ? 'primary' : 'default'}>
                        {option.label}
                      </Text>
                      {option.hint ? <Text variant="caption" tone="muted">{option.hint}</Text> : null}
                    </View>
                    {selected ? <Check size={18} color={palette.primary} /> : null}
                  </Pressable>
                );
              })}
            </View>

            <View className="mt-4">
              <Button label="Download" onPress={() => void confirmDownload()} icon={<Download size={18} color="#FFFFFF" />} />
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </Card>
  );
}

function pickPreferredVideo(options: QualityOption[], preferredHeight: number): QualityOption | undefined {
  if (preferredHeight <= 0) return options[0]; // Best = highest available
  const exact = options.find((o) => Number(o.id) === preferredHeight);
  if (exact) return exact;
  const lower = options.find((o) => Number(o.id) <= preferredHeight);
  return lower ?? options[0];
}

function pickPreferredAudio(options: QualityOption[], preferred: string): QualityOption | undefined {
  if (preferred === 'best') return options[0];
  const target = Number(preferred);
  if (!Number.isFinite(target)) return options[0];
  let best: QualityOption | undefined;
  let bestDiff = Infinity;
  for (const opt of options) {
    const kb = Number(opt.label.replace(/[^0-9]/g, ''));
    if (!Number.isFinite(kb) || kb === 0) continue;
    const diff = Math.abs(kb - target);
    if (diff < bestDiff) { bestDiff = diff; best = opt; }
  }
  return best ?? options[0];
}





