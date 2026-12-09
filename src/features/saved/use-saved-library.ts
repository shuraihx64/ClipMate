import { useCallback, useState } from 'react';
import { Alert } from 'react-native';

import { openVideo, shareVideo } from '@/features/saved/media-actions';
import { useSavedVideos } from '@/features/saved/use-saved-videos';
import type { DownloadJob } from '@/types/download';

/**
 * Saved-tab behaviour: playback, sharing, and the two distinct destructive
 * actions from docs/DATABASE_SCHEMA.md §6 — delete the file, or remove only the
 * history row.
 */

export interface SavedLibrary extends ReturnType<typeof useSavedVideos> {
  error: string | null;
  clearError: () => void;
  play: (job: DownloadJob) => void;
  share: (job: DownloadJob) => void;
  confirmDelete: (job: DownloadJob) => void;
  confirmRemoveFromHistory: (job: DownloadJob) => void;
}

export function useSavedLibrary(): SavedLibrary {
  const library = useSavedVideos();
  const [error, setError] = useState<string | null>(null);

  const play = useCallback((job: DownloadJob): void => {
    if (!job.fileUri) {
      setError('This video is missing from your gallery.');
      return;
    }
    void openVideo(job.fileUri, job.fileExtension).catch(() => {
      setError('No app on this device can play that video.');
    });
  }, []);

  const share = useCallback((job: DownloadJob): void => {
    if (!job.fileUri) {
      setError('This video is missing from your gallery.');
      return;
    }
    void shareVideo(job.fileUri, job.fileExtension).catch(() => {
      setError('Sharing is not available right now.');
    });
  }, []);

  const confirmDelete = useCallback(
    (job: DownloadJob): void => {
      Alert.alert(
        'Delete video?',
        'The file is removed from your gallery and from Grabber. This cannot be undone.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Delete',
            style: 'destructive',
            onPress: () => {
              void library
                .deleteVideo(job)
                .then(() => setError(null))
                .catch(() => setError('Could not delete the video.'));
            },
          },
        ],
      );
    },
    [library],
  );

  const confirmRemoveFromHistory = useCallback(
    (job: DownloadJob): void => {
      Alert.alert('Remove from history?', 'The video stays in your gallery.', [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            void library
              .removeFromHistory(job.id)
              .then(() => setError(null))
              .catch(() => setError('Could not update your history.'));
          },
        },
      ]);
    },
    [library],
  );

  return {
    ...library,
    error,
    clearError: () => setError(null),
    play,
    share,
    confirmDelete,
    confirmRemoveFromHistory,
  };
}
