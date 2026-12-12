import { useEffect, useState } from 'react';

import { getDownloadManager } from '@/features/downloader/manager-instance';
import { applySettingsToStores, loadSettings } from '@/features/settings/settings-service';
import { DatabaseMigrationError, initDatabase } from '@/lib/database';

/**
 * Boot sequence from docs/ARCHITECTURE.md §7: open SQLite, migrate, hydrate the
 * mirrors, attach native events, reconcile stale jobs. The UI does not render
 * until it completes, so a stale progress value is never shown as active.
 */

export type BootstrapStatus =
  | { status: 'loading'; step?: string }
  | { status: 'ready' }
  | { status: 'failed'; message: string };

export function useAppBootstrap(): BootstrapStatus {
  const [state, setState] = useState<BootstrapStatus>({ status: 'loading', step: 'starting' });

  useEffect(() => {
    let cancelled = false;

    async function boot(): Promise<void> {
      try {
        setState({ status: 'loading', step: 'database' });
        await initDatabase();
        setState({ status: 'loading', step: 'settings' });
        const settings = await loadSettings();
        applySettingsToStores(settings);

        setState({ status: 'loading', step: 'downloads' });
        const manager = getDownloadManager();
        manager.attach();
        await manager.reconcile();

        if (!cancelled) setState({ status: 'ready' });
      } catch (cause) {
        if (cancelled) return;
        const message =
          cause instanceof DatabaseMigrationError
            ? 'Your download history could not be upgraded. Reinstalling the app clears local history.'
            : 'Local storage could not be opened.';
        setState({ status: 'failed', message });
      }
    }

    void boot();
    return () => {
      cancelled = true;
    };
  }, []);

  return state;
}
