import * as Clipboard from 'expo-clipboard';
import { useCallback, useState } from 'react';

import { isAudioJob } from '@/features/downloader/job';
import { isMediaMissing, missingMediaMessage, openVideo, shareVideo } from '@/features/saved/media-actions';
import { useSavedVideos } from '@/features/saved/use-saved-videos';
import type { DownloadJob } from '@/types/download';

export type ConfirmDialogState = {
  title: string;
  message: string;
  confirmLabel: string;
  destructive?: boolean;
  hideCancel?: boolean;
  secondaryLabel?: string;
  onSecondary?: () => void;
  onConfirm: () => void;
} | null;

export interface SavedLibrary extends ReturnType<typeof useSavedVideos> {
  error: string | null;
  clearError: () => void;
  confirm: ConfirmDialogState;
  closeConfirm: () => void;
  play: (job: DownloadJob) => void;
  share: (job: DownloadJob) => void;
  copyUrl: (job: DownloadJob) => void;
  confirmDelete: (job: DownloadJob) => void;
  confirmRemoveFromHistory: (job: DownloadJob) => void;
}

export function useSavedLibrary(): SavedLibrary {
  const library = useSavedVideos();
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<ConfirmDialogState>(null);

  const play = useCallback((job: DownloadJob): void => {
    const mediaType = isAudioJob(job) ? 'Audio' : 'Video';
    const showMissing = () => {
      setConfirm({
        title: `${mediaType} not found`,
        message: missingMediaMessage(mediaType),
        confirmLabel: 'OK',
        hideCancel: true,
        secondaryLabel: 'Remove from list',
        onSecondary: () => { void library.removeFromHistory(job.id).catch(() => undefined); },
        onConfirm: () => undefined,
      });
    };
    if (!job.fileUri) {
      showMissing();
      return;
    }
    void (async () => {
      if (await isMediaMissing(job.fileUri!)) {
        showMissing();
        return;
      }
      try {
        await openVideo(job.fileUri!, job.fileExtension);
      } catch {
        // If the file was deleted, the open intent can fail; show a clear message.
        if (await isMediaMissing(job.fileUri!)) {
          showMissing();
          return;
        }
        setError(`No app on this device can play this ${mediaType.toLowerCase()}.`);
      }
    })();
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

  const copyUrl = useCallback((job: DownloadJob): void => {
    void Clipboard.setStringAsync(job.sourceUrl)
      .then(() => setError(null))
      .catch(() => setError('Could not copy the link.'));
  }, []);

  const confirmDelete = useCallback((job: DownloadJob): void => {
    setConfirm({
      title: 'Delete video?',
      message: 'The file is removed from your gallery and from ClipMate. This cannot be undone.',
      confirmLabel: 'Delete',
      destructive: true,
      onConfirm: () => {
        void library
          .deleteVideo(job)
          .then(() => setError(null))
          .catch(() => setError('Could not delete the video.'));
      },
    });
  }, [library.deleteVideo]);

  const confirmRemoveFromHistory = useCallback((job: DownloadJob): void => {
    setConfirm({
      title: 'Remove from history?',
      message: 'The video stays in your gallery.',
      confirmLabel: 'Remove',
      destructive: true,
      onConfirm: () => {
        void library
          .removeFromHistory(job.id)
          .then(() => setError(null))
          .catch(() => setError('Could not update your history.'));
      },
    });
  }, [library.removeFromHistory]);

  return {
    ...library,
    error,
    clearError: () => setError(null),
    confirm,
    closeConfirm: () => setConfirm(null),
    play,
    share,
    copyUrl,
    confirmDelete,
    confirmRemoveFromHistory,
  };
}
