import { useEffect } from 'react';

import { consumeSharedUrl, subscribeSharedUrl } from '@/features/downloader/native';

/**
 * Listens for Android `ACTION_SEND` links (cold start and `onNewIntent`) and
 * passes them to the Home composer.
 */
export function useSharedUrl(onUrl: (url: string) => void): void {
  useEffect(() => {
    let active = true;

    void consumeSharedUrl().then((shared) => {
      if (active && shared) {
        onUrl(shared);
      }
    });

    const unsubscribe = subscribeSharedUrl((shared) => {
      if (active) {
        onUrl(shared);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [onUrl]);
}
