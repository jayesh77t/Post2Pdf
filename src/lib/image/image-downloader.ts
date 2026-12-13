import crypto from 'node:crypto';
import type { AppConfig } from '../../config/app-config.ts';
import type { DiscoveredImageCandidate } from '../../types/image.ts';
import { safeFetchWithRedirects, SsrfSecurityError, type DnsLookupFn } from '../security/ssrf-protection.ts';
import { processImageForPdf } from './image-processor.ts';
import { validateDownloadedImage } from './image-validator.ts';

export interface DownloadedImageOutput {
  id: string;
  order: number;
  status: 'ready' | 'failed';
  originalFormat: 'jpeg' | 'png' | 'webp';
  pdfFormat: 'jpeg' | 'png';
  mimeType: string;
  width: number;
  height: number;
  sizeBytes: number;
  buffer?: Buffer;
  errorReason?: string;
  alt: string | null;
}

export interface ImageBatchDownloadResult {
  images: DownloadedImageOutput[];
  truncatedByCountLimit: boolean;
  totalDiscovered: number;
}

async function readStreamWithByteLimit(response: Response, maxBytes: number): Promise<Buffer> {
  const declaredLen = response.headers.get('content-length');
  if (declaredLen) {
    const parsedLen = Number.parseInt(declaredLen, 10);
    if (Number.isFinite(parsedLen) && parsedLen > maxBytes) {
      throw new Error('Image exceeds maximum allowed file size.');
    }
  }

  if (!response.body) {
    const arrayBuf = await response.arrayBuffer();
    if (arrayBuf.byteLength > maxBytes) {
      throw new Error('Image exceeds maximum allowed file size.');
    }
    return Buffer.from(arrayBuf);
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel();
        throw new Error('Image exceeds maximum allowed file size.');
      }
      chunks.push(value);
    }
  }

  return Buffer.concat(chunks.map((c) => Buffer.from(c)));
}

/**
 * Downloads, validates, and normalizes post image candidates with bounded concurrency,
 * SSRF CDN domain checks, per-image & total byte limits, and partial failure isolation.
 */
export async function downloadAndProcessImages(
  candidates: DiscoveredImageCandidate[],
  config: AppConfig,
  deps?: { fetchFn?: typeof fetch; lookupFn?: DnsLookupFn }
): Promise<ImageBatchDownloadResult> {
  const truncatedByCountLimit = candidates.length > config.maxImagesPerPost;
  const boundedCandidates = candidates.slice(0, config.maxImagesPerPost);

  const results: DownloadedImageOutput[] = new Array(boundedCandidates.length);
  let nextIndex = 0;
  let cumulativeBytes = 0;

  async function processSingle(candidate: DiscoveredImageCandidate, slotIndex: number): Promise<void> {
    const imageId = crypto.randomUUID();
    try {
      const { response } = await safeFetchWithRedirects(candidate.url, {
        mode: 'image-cdn',
        timeoutMs: config.imageDownloadTimeoutMs,
        headers: {
          Accept: 'image/webp,image/png,image/jpeg,image/*;q=0.8',
        },
        fetchFn: deps?.fetchFn,
        lookupFn: deps?.lookupFn,
      });

      if (!response.ok) {
        throw new Error(`CDN returned HTTP ${response.status}.`);
      }

      const rawBuffer = await readStreamWithByteLimit(response, config.maxImageSizeBytes);
      const validation = await validateDownloadedImage(
        rawBuffer,
        response.headers.get('content-type'),
        config.maxImageSizeBytes,
        config.maxInputImagePixels
      );

      if (!validation.valid || !validation.format) {
        throw new Error(validation.reason || 'Image failed security validation.');
      }

      const processed = await processImageForPdf(
        rawBuffer,
        validation.format,
        config.maxInputImagePixels
      );

      if (cumulativeBytes + processed.sizeBytes > config.maxTotalImageSizeBytes) {
        throw new Error('Total extracted image volume exceeded maximum limit.');
      }
      cumulativeBytes += processed.sizeBytes;

      results[slotIndex] = {
        id: imageId,
        order: candidate.order,
        status: 'ready',
        originalFormat: validation.format,
        pdfFormat: processed.pdfFormat,
        mimeType: processed.mimeType,
        width: processed.width,
        height: processed.height,
        sizeBytes: processed.sizeBytes,
        buffer: processed.buffer,
        alt: candidate.alt ?? null,
      };
    } catch (err) {
      let reason = 'Unable to retrieve image from CDN.';
      if (err instanceof SsrfSecurityError) {
        reason = 'Image domain blocked by security policy.';
      } else if (err instanceof Error && err.name === 'AbortError') {
        reason = 'Image download timed out.';
      } else if (err instanceof Error && err.message) {
        reason = err.message;
      }

      results[slotIndex] = {
        id: imageId,
        order: candidate.order,
        status: 'failed',
        originalFormat: 'jpeg',
        pdfFormat: 'jpeg',
        mimeType: 'image/jpeg',
        width: 0,
        height: 0,
        sizeBytes: 0,
        errorReason: reason,
        alt: candidate.alt ?? null,
      };
    }
  }

  const workerCount = Math.min(config.imageDownloadConcurrency, boundedCandidates.length);
  const workers = Array.from({ length: workerCount }, async () => {
    while (nextIndex < boundedCandidates.length) {
      const idx = nextIndex;
      nextIndex += 1;
      const candidate = boundedCandidates[idx];
      if (candidate) {
        await processSingle(candidate, idx);
      }
    }
  });

  await Promise.all(workers);

  return {
    images: results,
    truncatedByCountLimit,
    totalDiscovered: candidates.length,
  };
}
