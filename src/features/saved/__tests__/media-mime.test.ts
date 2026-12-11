import { isAudioUri, mimeForMedia, shareExtension } from '@/features/saved/media-mime';

describe('media mime', () => {
  it('detects the MediaStore collection from the URI', () => {
    expect(isAudioUri('content://media/external/audio/media/12')).toBe(true);
    expect(isAudioUri('content://media/external/video/media/12')).toBe(false);
    expect(isAudioUri(null)).toBe(false);
  });

  it('uses the URI to disambiguate audio and video webm', () => {
    expect(mimeForMedia('webm', 'content://media/external/audio/media/12')).toBe('audio/webm');
    expect(mimeForMedia('webm', 'content://media/external/video/media/12')).toBe('video/webm');
  });

  it('maps audio extensions when no URI is available', () => {
    expect(mimeForMedia('m4a', null)).toBe('audio/mp4');
    expect(mimeForMedia('mp3', null)).toBe('audio/mpeg');
    expect(mimeForMedia('opus', null)).toBe('audio/ogg');
    expect(mimeForMedia('flac', null)).toBe('audio/flac');
  });

  it('maps video extensions', () => {
    expect(mimeForMedia('mkv', 'content://media/external/video/media/1')).toBe('video/x-matroska');
    expect(mimeForMedia('mp4', 'content://media/external/video/media/1')).toBe('video/mp4');
    expect(mimeForMedia('mov', null)).toBe('video/quicktime');
  });

  it('keeps a real extension for the share copy', () => {
    expect(shareExtension('webm')).toBe('webm');
    expect(shareExtension('m4a')).toBe('m4a');
    expect(shareExtension(null)).toBe('mp4');
    expect(shareExtension('../evil')).toBe('mp4');
  });
});
