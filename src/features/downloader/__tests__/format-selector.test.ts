import { selectFormat, type SelectionRequest } from '@/features/downloader/format-selector';
import type { FormatSummary } from '@/features/downloader/types';

const format = (overrides: Partial<FormatSummary> & Pick<FormatSummary, 'formatId'>): FormatSummary => ({
  ext: 'mp4',
  height: null,
  width: null,
  fps: null,
  videoCodec: 'avc1.640028',
  audioCodec: 'none',
  bitrate: 1000,
  filesizeBytes: null,
  language: null,
  ...overrides,
});

const combined = (id: string, height: number, extra: Partial<FormatSummary> = {}) =>
  format({ formatId: id, height, audioCodec: 'mp4a.40.2', ...extra });

const videoOnly = (id: string, height: number, extra: Partial<FormatSummary> = {}) =>
  format({ formatId: id, height, audioCodec: 'none', ...extra });

const audioOnly = (id: string, extra: Partial<FormatSummary> = {}) =>
  format({ formatId: id, videoCodec: 'none', audioCodec: 'mp4a.40.2', ext: 'm4a', ...extra });

const request = (formats: FormatSummary[], overrides: Partial<SelectionRequest> = {}): SelectionRequest => ({
  formats,
  ceiling: 1080,
  preferredContainer: 'mp4',
  ffmpegAvailable: true,
  ...overrides,
});

describe('selectFormat', () => {
  it('picks the best combined stream at or below the ceiling', () => {
    const result = selectFormat(
      request([
        combined('a-2160', 2160),
        combined('a-1080', 1080),
        combined('a-720', 720),
        combined('a-480', 480),
      ]),
    );
    expect(result).toMatchObject({ kind: 'combined', container: 'mp4' });
    if (result.kind !== 'combined') return;
    expect(result.format.formatId).toBe('a-1080');
  });

  it.each([2160, 1440, 1080, 720, 480, 360])('never exceeds a %ip ceiling', (ceiling) => {
    const result = selectFormat(
      request(
        [combined('2160', 2160), combined('1440', 1440), combined('1080', 1080), combined('720', 720), combined('480', 480), combined('360', 360)],
        { ceiling },
      ),
    );
    expect(result.kind).toBe('combined');
    if (result.kind !== 'combined') return;
    expect(result.format.height).toBe(ceiling);
  });

  it('fails rather than going above the ceiling', () => {
    const result = selectFormat(request([combined('720', 720)], { ceiling: 360 }));
    expect(result).toEqual({ kind: 'error', code: 'NO_FORMAT_BELOW_CEILING' });
  });

  it('excludes formats with unknown height', () => {
    const result = selectFormat(request([combined('unknown', 0, { height: null })]));
    expect(result).toEqual({ kind: 'error', code: 'NO_FORMAT_BELOW_CEILING' });
  });

  it('merges split streams when the video stream is taller than any combined one', () => {
    const result = selectFormat(
      request([
        combined('combined-720', 720),
        videoOnly('video-1080', 1080),
        audioOnly('audio-128', { bitrate: 128 }),
      ]),
    );
    expect(result.kind).toBe('merge');
    if (result.kind !== 'merge') return;
    expect(result.video.formatId).toBe('video-1080');
    expect(result.audio.formatId).toBe('audio-128');
    expect(result.container).toBe('mp4');
  });

  it('prefers a combined stream at the same resolution', () => {
    const result = selectFormat(
      request([
        videoOnly('video-1080', 1080, { bitrate: 4000 }),
        combined('combined-1080', 1080, { bitrate: 2500 }),
        audioOnly('audio', {}),
      ]),
    );
    expect(result.kind).toBe('combined');
    if (result.kind !== 'combined') return;
    expect(result.format.formatId).toBe('combined-1080');
  });

  it('picks the highest bitrate audio track for merging', () => {
    const result = selectFormat(
      request([
        videoOnly('v', 720),
        audioOnly('audio-low', { bitrate: 64 }),
        audioOnly('audio-high', { bitrate: 192 }),
      ]),
    );
    expect(result.kind).toBe('merge');
    if (result.kind !== 'merge') return;
    expect(result.audio.formatId).toBe('audio-high');
  });

  it('reports NO_AUDIO_STREAM when only video exists', () => {
    const result = selectFormat(request([videoOnly('v', 720)]));
    expect(result).toEqual({ kind: 'error', code: 'NO_AUDIO_STREAM' });
  });

  it('reports MERGE_UNAVAILABLE when FFmpeg is missing and merging is required', () => {
    const result = selectFormat(
      request([videoOnly('v', 720), audioOnly('a')], { ffmpegAvailable: false }),
    );
    expect(result).toEqual({ kind: 'error', code: 'MERGE_UNAVAILABLE' });
  });

  it('still works without FFmpeg when a combined stream exists', () => {
    const result = selectFormat(request([combined('c', 720)], { ffmpegAvailable: false }));
    expect(result.kind).toBe('combined');
  });

  it('falls back to MKV when MP4 cannot hold the streams unchanged', () => {
    const result = selectFormat(
      request([
        videoOnly('vp9', 1080, { videoCodec: 'vp9', ext: 'webm' }),
        audioOnly('opus', { audioCodec: 'opus', ext: 'webm' }),
      ]),
    );
    expect(result.kind).toBe('merge');
    if (result.kind !== 'merge') return;
    expect(result.container).toBe('mkv');
  });

  it('breaks ties deterministically by format id', () => {
    const result = selectFormat(
      request([combined('b', 720), combined('a', 720)]),
    );
    expect(result.kind).toBe('combined');
    if (result.kind !== 'combined') return;
    expect(result.format.formatId).toBe('a');
  });

  it('prefers English audio when merging separate streams', () => {
    const result = selectFormat(
      request([
        videoOnly('v', 1080),
        audioOnly('es', { language: 'es', bitrate: 192 }),
        audioOnly('en', { language: 'en-US', bitrate: 128 }),
      ]),
    );
    expect(result.kind).toBe('merge');
    if (result.kind !== 'merge') return;
    expect(result.audio.formatId).toBe('en');
  });

  it('prefers English audio in audio-only mode', () => {
    const result = selectFormat(
      request([
        audioOnly('es', { language: 'es', bitrate: 256, ext: 'm4a' }),
        audioOnly('en', { language: 'en', bitrate: 128, ext: 'm4a' }),
      ], { mediaType: 'audio', preferredAudioFormat: 'm4a' }),
    );
    expect(result.kind).toBe('audio');
    if (result.kind !== 'audio') return;
    expect(result.format.formatId).toBe('en');
  });

  it('handles an empty format list', () => {
    expect(selectFormat(request([]))).toEqual({ kind: 'error', code: 'NO_FORMAT_BELOW_CEILING' });
  });
});
