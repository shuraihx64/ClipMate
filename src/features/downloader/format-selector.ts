import type { FormatSummary } from '@/features/downloader/types';

/**
 * Pure format selection. No network, no native calls, no persistence of
 * format ids (they are extraction-scoped tokens).
 *
 * Rules, in order, from docs/DOWNLOAD_ENGINE.md Â§3:
 *   1. A format must have a known height at or below the ceiling.
 *   2. Prefer the highest resolution available.
 *   3. At equal resolution prefer a combined A/V stream over merging.
 *   4. Break remaining ties by container match, then bitrate, then format id.
 */

export type Container = 'mp4' | 'mkv';
export type MediaType = 'video' | 'audio';

export interface SelectionRequest {
  formats: FormatSummary[];
  /** Maximum height in pixels. The ceiling is never exceeded. */
  ceiling: number;
  preferredContainer: Container;
  ffmpegAvailable: boolean;
  mediaType?: MediaType;
  preferredAudioFormat?: 'm4a' | 'mp3' | 'opus';
}

export type SelectionErrorCode =
  | 'NO_FORMAT_BELOW_CEILING'
  | 'NO_AUDIO_STREAM'
  | 'MERGE_UNAVAILABLE';

export type SelectionResult =
  | { kind: 'combined'; format: FormatSummary; container: Container }
  | { kind: 'merge'; video: FormatSummary; audio: FormatSummary; container: Container }
  | { kind: 'audio'; format: FormatSummary; container: 'm4a' }
  | { kind: 'error'; code: SelectionErrorCode };

const NONE_CODECS = new Set(['none', '', null]);

export function hasVideo(format: FormatSummary): boolean {
  return !NONE_CODECS.has(format.videoCodec);
}

export function hasAudio(format: FormatSummary): boolean {
  return !NONE_CODECS.has(format.audioCodec);
}

function isCombined(format: FormatSummary): boolean {
  return hasVideo(format) && hasAudio(format);
}

function isEnglishAudio(format: FormatSummary): boolean {
  const lang = (format.language ?? '').toLowerCase();
  if (!lang) return false;
  return lang === 'en' || lang.startsWith('en-') || lang.startsWith('en_') || lang === 'eng' || lang === 'english';
}

export function preferEnglishAudio(formats: FormatSummary[]): FormatSummary[] {
  const english = formats.filter((f) => isEnglishAudio(f));
  return english.length > 0 ? english : formats;
}

function rank(a: FormatSummary, b: FormatSummary, preferred: Container): number {
  const height = (b.height ?? 0) - (a.height ?? 0);
  if (height !== 0) return height;

  const container = Number(b.ext === preferred) - Number(a.ext === preferred);
  if (container !== 0) return container;

  const bitrate = (b.bitrate ?? 0) - (a.bitrate ?? 0);
  if (bitrate !== 0) return bitrate;

  return a.formatId.localeCompare(b.formatId);
}

/** Merged container that `-c copy` can actually produce. */
function mergeContainer(video: FormatSummary, audio: FormatSummary, preferred: Container): Container {
  if (preferred === 'mkv') return 'mkv';

  const videoIsMp4Safe = /^(avc|h264)/i.test(video.videoCodec ?? '') || video.ext === 'mp4';
  const audioIsMp4Safe = /^(aac|mp4a)/i.test(audio.audioCodec ?? '') || audio.ext === 'm4a';
  return videoIsMp4Safe && audioIsMp4Safe ? 'mp4' : 'mkv';
}

function audioExtMatches(format: FormatSummary, preferred: 'm4a' | 'mp3' | 'opus'): boolean {
  const ext = (format.ext ?? '').toLowerCase();
  const codec = (format.audioCodec ?? '').toLowerCase();
  if (preferred === 'm4a') return ext === 'm4a' || ext === 'mp4' || codec.includes('mp4a') || codec.includes('aac');
  if (preferred === 'mp3') return ext === 'mp3' || codec.includes('mp3');
  return ext === 'opus' || ext === 'webm' || ext === 'ogg' || codec.includes('opus');
}

function selectAudioFormat(formats: FormatSummary[], preferredAudioFormat: 'm4a' | 'mp3' | 'opus' = 'mp3'): SelectionResult {
  const audioFormats = preferEnglishAudio(
    formats.filter((format) => hasAudio(format) && !hasVideo(format)),
  ).sort((a, b) => {
    const bitrate = (b.bitrate ?? 0) - (a.bitrate ?? 0);
    if (bitrate !== 0) return bitrate;
    return a.formatId.localeCompare(b.formatId);
  });

  const preferred = audioFormats.find((f) => audioExtMatches(f, preferredAudioFormat));
  const audio = preferred ?? audioFormats[0];

  if (!audio) {
    return { kind: 'error', code: 'NO_AUDIO_STREAM' };
  }

  const container = audioExtMatches(audio, 'mp3') ? 'm4a' : audioExtMatches(audio, 'opus') ? 'm4a' : 'm4a';
  // Keep container as m4a for native publish path; preferred format is used for stream selection.
  return { kind: 'audio', format: audio, container };
}

export function selectFormat(request: SelectionRequest): SelectionResult {
  const { formats, ceiling, preferredContainer, ffmpegAvailable, mediaType = 'video' } = request;

  if (mediaType === 'audio') {
    return selectAudioFormat(formats, request.preferredAudioFormat ?? 'mp3');
  }

  const candidates = formats
    .filter((format) => hasVideo(format) && format.height !== null && format.height <= ceiling)
    .sort((a, b) => rank(a, b, preferredContainer));

  const best = candidates[0];
  if (!best) {
    return { kind: 'error', code: 'NO_FORMAT_BELOW_CEILING' };
  }

  // Everything at the best resolution is equal on height; prefer combined now.
  const tier = candidates.filter((format) => format.height === best.height);
  const combined = preferEnglishAudio(tier.filter((format) => isCombined(format)))[0] ?? tier.find((format) => isCombined(format));
  if (combined) {
    return {
      kind: 'combined',
      format: combined,
      container: combined.ext === 'mkv' ? 'mkv' : 'mp4',
    };
  }

  const video = tier[0];
  if (!video) {
    return { kind: 'error', code: 'NO_FORMAT_BELOW_CEILING' };
  }

  const audioFormats = preferEnglishAudio(
    formats.filter((format) => hasAudio(format) && !hasVideo(format)),
  ).sort((a, b) => {
    const bitrate = (b.bitrate ?? 0) - (a.bitrate ?? 0);
    if (bitrate !== 0) return bitrate;
    return a.formatId.localeCompare(b.formatId);
  });
  const audio = audioFormats[0];

  if (!audio) {
    // No separate audio stream to merge; try any lower combined format.
    const lowerCombined = preferEnglishAudio(candidates.filter((format) => isCombined(format)))[0] ?? candidates.find((format) => isCombined(format));
    if (lowerCombined) {
      return { kind: 'combined', format: lowerCombined, container: lowerCombined.ext === 'mkv' ? 'mkv' : 'mp4' };
    }
    return { kind: 'error', code: 'NO_AUDIO_STREAM' };
  }
  if (!ffmpegAvailable) {
    // Merge unavailable (e.g. no FFmpeg on ABI). Fall back to best combined format under ceiling.
    const lowerCombined = preferEnglishAudio(candidates.filter((format) => isCombined(format)))[0] ?? candidates.find((format) => isCombined(format));
    if (lowerCombined) {
      return { kind: 'combined', format: lowerCombined, container: lowerCombined.ext === 'mkv' ? 'mkv' : 'mp4' };
    }
    return { kind: 'error', code: 'MERGE_UNAVAILABLE' };
  }

  return {
    kind: 'merge',
    video,
    audio,
    container: mergeContainer(video, audio, preferredContainer),
  };
}




