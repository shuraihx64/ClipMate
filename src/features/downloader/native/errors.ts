import { downloadErrorSchema } from '@/features/downloader/native/schemas';
import type { DownloadError } from '@/types/download';

/**
 * Normalises a rejected native call into the shared error vocabulary.
 * Pure: no native import, so tests and the manager can use it directly.
 *
 * Expo surfaces `CodedException` to JS as an `Error` with an extra `code`
 * property; anything unrecognised becomes `UNKNOWN` and is never displayed raw.
 */
export function mapNativeError(cause: unknown): DownloadError {
  if (cause && typeof cause === 'object') {
    const candidate = cause as { code?: unknown; message?: unknown; retryable?: unknown };
    if (typeof candidate.code === 'string') {
      const parsed = downloadErrorSchema.safeParse({
        code: candidate.code,
        message: typeof candidate.message === 'string' ? candidate.message : '',
        retryable: candidate.retryable === true,
      });
      if (parsed.success) return parsed.data;
    }
  }

  return {
    code: 'UNKNOWN',
    message: cause instanceof Error ? cause.message : 'Native call failed.',
    retryable: true,
  };
}
