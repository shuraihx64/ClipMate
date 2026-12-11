import { z } from 'zod';

import {
  DOWNLOAD_ERROR_CODES,
  JOB_STATUSES,
  type DownloadError,
  type DownloadFinished,
  type DownloadProgress,
  type ExtractedVideo,
} from '@/types/download';

/**
 * Every payload crossing the Kotlin bridge is parsed here before it reaches
 * app state (RULES.md Â§5.3). Objects are strict: an unexpected field is a
 * contract mismatch, not something to silently drop.
 */

export const engineInfoSchema = z
  .object({
    pythonVersion: z.string().min(1),
    ytdlpVersion: z.string().min(1),
    ffmpegVersion: z.string().nullable(),
  })
  .strict();

export const formatSummarySchema = z
  .object({
    formatId: z.string(),
    ext: z.string(),
    height: z.number().int().positive().nullable(),
    width: z.number().int().positive().nullable(),
    fps: z.number().positive().nullable(),
    videoCodec: z.string().nullable(),
    audioCodec: z.string().nullable(),
    bitrate: z.number().nonnegative().nullable(),
    filesizeBytes: z.number().nonnegative().nullable(),
    language: z.string().nullable().optional().default(null),
  })
  .strict();

export const chapterSchema = z
  .object({
    startTime: z.number().nonnegative(),
    endTime: z.number().nonnegative(),
    title: z.string(),
  })
  .strict();

export const videoMetadataSchema = z
  .object({
    id: z.string().nullable(),
    title: z.string(),
    uploader: z.string().nullable(),
    durationSeconds: z.number().nonnegative().nullable(),
    thumbnailUrl: z.string().url().nullable(),
    webpageUrl: z.string().url(),
    platform: z.string().min(1),
    chapters: z.array(chapterSchema).optional().default([]),
  })
  .strict();

export const extractedVideoSchema = z
  .object({
    metadata: videoMetadataSchema,
    formats: z.array(formatSummarySchema),
  })
  .strict();

export const downloadProgressSchema = z
  .object({
    jobId: z.string().min(1),
    status: z.enum(JOB_STATUSES),
    downloadedBytes: z.number().nonnegative(),
    totalBytes: z.number().nonnegative().nullable(),
    speedBytesPerSecond: z.number().nonnegative().nullable(),
    etaSeconds: z.number().nonnegative().nullable(),
  })
  .strict();

export const downloadErrorSchema = z
  .object({
    code: z.enum(DOWNLOAD_ERROR_CODES),
    message: z.string(),
    retryable: z.boolean(),
  })
  .strict();

export const publishedFileSchema = z
  .object({
    jobId: z.string().min(1),
    fileUri: z.string().min(1),
    displayName: z.string().min(1),
    fileSize: z.number().positive(),
    fileExtension: z.string().min(1),
    resolution: z.string().nullable(),
    codec: z.string().nullable(),
  })
  .strict();

export const downloadFinishedSchema = z
  .object({
    jobId: z.string().min(1),
    outcome: z.enum(['completed', 'failed', 'cancelled']),
    file: publishedFileSchema.nullable(),
    error: downloadErrorSchema.nullable(),
  })
  .strict();

export const startResultSchema = z.object({ jobId: z.string().min(1) }).strict();

export const jobSnapshotSchema = z
  .object({
    jobId: z.string().min(1),
    status: z.enum(JOB_STATUSES),
  })
  .strict();

export const deletedSchema = z.object({ deleted: z.boolean() }).strict();

export function parseExtracted(payload: unknown): ExtractedVideo {
  return extractedVideoSchema.parse(payload);
}

export function parseProgress(payload: unknown): DownloadProgress {
  return downloadProgressSchema.parse(payload);
}

export function parseFinished(payload: unknown): DownloadFinished {
  return downloadFinishedSchema.parse(payload);
}

export function parseError(payload: unknown): DownloadError {
  return downloadErrorSchema.parse(payload);
}

