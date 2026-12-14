import * as Clipboard from 'expo-clipboard';
import { Check, Download, Music2, Video, X } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, View } from 'react-native';
import Animated, { Easing, FadeIn, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { Button, IconButton } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Text } from '@/components/ui/text';
import { UrlInput } from '@/components/ui/url-input';
import { errorTitle } from '@/features/downloader/errors';
import { preferEnglishAudio } from '@/features/downloader/format-selector';
import { formatBytes } from '@/lib/utils/format';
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
  sizeBytes?: number | null;
  formatId: string;
}

function audioLabel(format: FormatSummary): string {
  const kb = format.bitrate ? Math.round(format.bitrate) : null;
  if (kb) return `${kb} kbps`;
  if (format.audioCodec) return format.audioCodec.toUpperCase();
  return 'Audio';
}

function estimateSizeBytes(
  format: FormatSummary,
  durationSeconds: number | null | undefined,
): number | null {
  if (format.filesizeBytes != null && format.filesizeBytes > 0) return format.filesizeBytes;
  const bitrateKbps = format.bitrate;
  if (!bitrateKbps || bitrateKbps <= 0 || !durationSeconds || durationSeconds <= 0) return null;
  // tbr is kbps (kilobits/s). Result is an estimate, not an exact file size.
  return Math.round((bitrateKbps * 1000 * durationSeconds) / 8);
}

function isEnglishAudio(format: FormatSummary): boolean {
  const lang = format.language?.toLowerCase();
  return !!lang && (lang === 'en' || lang.startsWith('en-'));
}

function audioPreferenceScore(format: FormatSummary): number {
  const hasAud = !!format.audioCodec && format.audioCodec !== 'none';
  if (!hasAud) return 0;
  if (isEnglishAudio(format)) return 3;
  if (!format.language || format.language === 'und') return 2;
  return 1;
}

function buildVideoOptions(
  formats: FormatSummary[],
  durationSeconds?: number | null,
): QualityOption[] {
  const byHeight = new Map<number, FormatSummary>();
  for (const f of formats) {
    if (!f.height || f.videoCodec === 'none' || !f.videoCodec) continue;
    const existing = byHeight.get(f.height);
    if (!existing) {
      byHeight.set(f.height, f);
      continue;
    }
    const score = audioPreferenceScore(f);
    const existingScore = audioPreferenceScore(existing);
    if (
      score > existingScore ||
      (score === existingScore && (f.bitrate ?? 0) > (existing.bitrate ?? 0))
    ) {
      byHeight.set(f.height, f);
    }
  }

  const bestAudio = preferEnglishAudio(
    formats.filter(
      (f) => f.audioCodec && f.audioCodec !== 'none' && (!f.videoCodec || f.videoCodec === 'none'),
    ),
  ).sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0))[0];

  return [...byHeight.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([height, f]) => {
      const isCombined = !!(
        f.audioCodec &&
        f.audioCodec !== 'none' &&
        f.videoCodec &&
        f.videoCodec !== 'none'
      );
      const videoSize = estimateSizeBytes(f, durationSeconds);
      const audioSize = bestAudio ? estimateSizeBytes(bestAudio, durationSeconds) : null;
      const totalSize = isCombined
        ? videoSize
        : videoSize != null && audioSize != null
          ? videoSize + audioSize
          : videoSize;
      return {
        id: String(height),
        label: `${height}p`,
        hint: f.fps ? `${Math.round(f.fps)} fps` : undefined,
        sizeBytes: totalSize,
        formatId: f.formatId,
      };
    });
}

function buildAudioOptions(
  formats: FormatSummary[],
  durationSeconds?: number | null,
): QualityOption[] {
  const audio = formats
    .filter(
      (f) => f.audioCodec && f.audioCodec !== 'none' && (!f.videoCodec || f.videoCodec === 'none'),
    )
    .sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0));
  if (audio.length === 0) return [];

  const maxBitrate = Math.max(...audio.map((f) => f.bitrate ?? 0), 0);
  const targets = [320, 192, 128, 64] as const;

  const available = targets.filter((target) => {
    if (maxBitrate <= 0) return target === 128; // unknown bitrate: show a sensible default
    return maxBitrate >= target - 16;
  });
  const selectedTargets = available.length > 0 ? available : [64];

  return selectedTargets.map((target) => {
    let best = audio[0]!;
    let bestScore = Number.POSITIVE_INFINITY;
    for (const f of audio) {
      const br = f.bitrate ?? 0;
      const score = br > 0 ? Math.abs(br - target) : Math.abs(128 - target) + 1000;
      if (score < bestScore) {
        bestScore = score;
        best = f;
      }
    }
    return {
      id: String(target),
      label: `${target} kbps`,
      hint: best.ext?.toUpperCase(),
      sizeBytes: estimateSizeBytes(best, durationSeconds),
      formatId: best.formatId,
    };
  });
}

export function DownloadComposer() {
  const { palette, theme } = useResolvedTheme();
  const { status } = useEngineStatus();
  const { inspect, start } = useDownloadAction();
  const preferredCeiling = useSettingsStore((state) => state.ceiling);
  const preferredAudio = useSettingsStore((state) => state.audioQuality);
  const container = useSettingsStore((state) => state.container);

  const [url, setUrl] = useState('');
  const [mediaType, setMediaType] = useState<MediaType>('video');
  const [busy, setBusy] = useState(false);
  const [actionPhase, setActionPhase] = useState<'idle' | 'fetching' | 'starting' | 'downloading'>(
    'idle',
  );
  const [message, setMessage] = useState<string | null>(null);
  const [tone, setTone] = useState<'muted' | 'error'>('muted');
  const [pickerOpen, setPickerOpen] = useState(false);
  const sheetY = useSharedValue(400);
  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: sheetY.value }] }));
  useEffect(() => {
    if (pickerOpen) {
      sheetY.value = 400;
      sheetY.value = withTiming(0, { duration: 260, easing: Easing.out(Easing.cubic) });
    } else {
      sheetY.value = 400;
    }
  }, [pickerOpen, sheetY]);
  const [options, setOptions] = useState<QualityOption[]>([]);
  const [selectedFormatId, setSelectedFormatId] = useState<string | null>(null);
  const [pendingUrl, setPendingUrl] = useState<string | null>(null);

  const handleSharedUrl = useCallback((sharedUrl: string) => {
    setUrl(sharedUrl);
    setMessage(null);
  }, []);
  useSharedUrl(handleSharedUrl);

  const engineReady = status === 'ready';
  const controlsBusy = busy || actionPhase === 'fetching' || actionPhase === 'starting';

  const helper = useMemo(() => {
    if (message) return message;
    return null;
  }, [message]);

  const handleSubmit = useCallback(async () => {
    const parsed = parseVideoUrl(url);
    if (!parsed.ok) {
      setTone('error');
      setMessage(
        parsed.code === 'INVALID_URL'
          ? 'Paste a valid https:// link.'
          : "That site or link isn't supported.",
      );
      return;
    }

    setBusy(true);
    setActionPhase('fetching');
    setMessage(null);
    try {
      const extracted = await inspect(parsed.url);
      const duration = extracted.metadata.durationSeconds;
      const opts =
        mediaType === 'audio'
          ? buildAudioOptions(extracted.formats, duration)
          : buildVideoOptions(extracted.formats, duration);
      if (opts.length === 0) {
        setTone('error');
        setMessage(
          mediaType === 'audio'
            ? 'No audio formats found for this link.'
            : 'No downloadable video qualities found for this link.',
        );
        return;
      }
      const preferred =
        mediaType === 'audio'
          ? pickPreferredAudio(opts, String(preferredAudio))
          : pickPreferredVideo(opts, preferredCeiling);
      setOptions(opts);
      setSelectedFormatId(preferred?.formatId ?? opts[0]!.formatId);
      setPendingUrl(parsed.url);
      setPickerOpen(true);
    } catch (cause) {
      setTone('error');
      setMessage(
        cause instanceof Error && cause.message === 'ENGINE_UNAVAILABLE'
          ? 'The download engine is not ready in this build.'
          : 'Could not fetch available qualities. Try again.',
      );
    } finally {
      setBusy(false);
      setActionPhase((prev) => (prev === 'fetching' ? 'idle' : prev));
    }
  }, [url, inspect, mediaType, preferredAudio, preferredCeiling]);

  const confirmDownload = useCallback(async () => {
    if (!pendingUrl || !selectedFormatId) return;
    setPickerOpen(false);
    setBusy(true);
    setActionPhase('starting');
    try {
      const outcome = await start(pendingUrl, preferredCeiling, container, mediaType, {
        formatId: selectedFormatId,
      });
      if (outcome.ok) {
        setActionPhase('idle');
        setTone('muted');
        setMessage('Download started. See progress below.');
        setUrl('');
      } else {
        setTone('error');
        setMessage(errorTitle(outcome.error.code));
        setActionPhase('idle');
      }
    } catch {
      setTone('error');
      setMessage('Could not start download. Try again.');
      setActionPhase('idle');
    } finally {
      setBusy(false);
    }
  }, [pendingUrl, selectedFormatId, start, preferredCeiling, container, mediaType]);

  const handlePaste = useCallback(async () => {
    const text = await Clipboard.getStringAsync();
    if (!text) return;
    setUrl(text.trim());
    setMessage(null);
  }, []);

  return (
    <Card className="gap-3">
      <View className="gap-1">
        <Text variant="section">Download video or audio</Text>
      </View>

      <UrlInput
        value={url}
        onChangeText={(next) => {
          setUrl(next);
          setMessage(null);
          setTone('muted');
        }}
        onPastePress={handlePaste}
        onClearPress={() => {
          setUrl('');
          setMessage(null);
          setTone('muted');
        }}
        placeholder="Paste a video or audio link"
        error={tone === 'error' ? (helper ?? undefined) : undefined}
        onSubmitEditing={() => void handleSubmit()}
        disabled={controlsBusy}
      />

      <SegmentedControl<MediaType>
        accessibilityLabel="Media type"
        value={mediaType}
        onChange={setMediaType}
        disabled={controlsBusy}
        options={[
          {
            value: 'video',
            label: 'Video',
            icon: (selected) => (
              <Video
                size={16}
                color={
                  selected
                    ? theme === 'light'
                      ? palette.primaryPressed
                      : palette.primary
                    : palette.fgMuted
                }
              />
            ),
          },
          {
            value: 'audio',
            label: 'Audio',
            icon: (selected) => (
              <Music2
                size={16}
                color={
                  selected
                    ? theme === 'light'
                      ? palette.primaryPressed
                      : palette.primary
                    : palette.fgMuted
                }
              />
            ),
          },
        ]}
      />

      <Button
        label={
          actionPhase === 'fetching'
            ? 'Fetching qualities...'
            : actionPhase === 'starting'
              ? 'Starting download...'
              : mediaType === 'audio'
                ? 'Download audio'
                : 'Download video'
        }
        onPress={() => void handleSubmit()}
        loading={busy}
        disabled={!engineReady || controlsBusy || url.trim().length === 0}
        icon={<Download size={18} color="#FFFFFF" />}
      />

      <Modal
        visible={pickerOpen}
        transparent
        animationType="none"
        onRequestClose={() => setPickerOpen(false)}
      >
        <View className="flex-1 justify-end">
          <Animated.View entering={FadeIn.duration(180)} className="absolute inset-0">
            <Pressable
              className="flex-1"
              style={{ backgroundColor: 'rgba(0,0,0,0.25)' }}
              onPress={() => setPickerOpen(false)}
            />
          </Animated.View>
          <Animated.View
            style={sheetStyle}
            className="rounded-t-card border-t border-line bg-surface px-5 pb-8 pt-4"
          >
            <Pressable onPress={(event) => event.stopPropagation()}>
            <View className="mb-3 flex-row items-center justify-between">
              <View>
                <Text variant="section">
                  {mediaType === 'audio' ? 'Select audio quality' : 'Select video quality'}
                </Text>
                <Text variant="caption" tone="muted">
                  {mediaType === 'audio'
                    ? 'Choose an audio format to download.'
                    : 'Choose a quality to download.'}
                </Text>
              </View>
              <IconButton
                accessibilityLabel="Close quality picker"
                onPress={() => setPickerOpen(false)}
                icon={<X size={20} color={palette.fgMuted} />}
              />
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
                      <Text
                        variant="body"
                        className="font-medium"
                        tone={selected ? 'primary' : 'default'}
                      >
                        {option.label}
                      </Text>
                      {option.hint ? (
                        <>
                          <Text variant="caption" tone="muted">
                            ·
                          </Text>
                          <Text variant="caption" tone="muted">
                            {option.hint}
                          </Text>
                        </>
                      ) : null}
                      {option.sizeBytes ? (
                        <>
                          <Text variant="caption" tone="muted">
                            ·
                          </Text>
                          <Text variant="caption" tone="muted">
                            {formatBytes(option.sizeBytes)}
                          </Text>
                        </>
                      ) : null}
                    </View>
                    {selected ? <Check size={18} color={palette.primary} /> : null}
                  </Pressable>
                );
              })}
            </View>

            <View className="mt-4">
              <Button
                label="Download"
                onPress={() => void confirmDownload()}
                icon={<Download size={18} color="#FFFFFF" />}
              />
            </View>
            </Pressable>
          </Animated.View>
        </View>
      </Modal>
    </Card>
  );
}

function pickPreferredVideo(
  options: QualityOption[],
  preferredHeight: number,
): QualityOption | undefined {
  if (preferredHeight <= 0) return options[0]; // Best = highest available
  const exact = options.find((o) => Number(o.id) === preferredHeight);
  if (exact) return exact;
  const lower = options.find((o) => Number(o.id) <= preferredHeight);
  return lower ?? options[0];
}

function pickPreferredAudio(
  options: QualityOption[],
  preferred: string,
): QualityOption | undefined {
  if (preferred === 'best') return options[0];
  const target = Number(preferred);
  if (!Number.isFinite(target)) return options[0];
  let best: QualityOption | undefined;
  let bestDiff = Infinity;
  for (const opt of options) {
    const kb = Number(opt.label.replace(/[^0-9]/g, ''));
    if (!Number.isFinite(kb) || kb === 0) continue;
    const diff = Math.abs(kb - target);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = opt;
    }
  }
  return best ?? options[0];
}
