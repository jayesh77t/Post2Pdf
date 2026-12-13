import path from 'node:path';
import type { ImageValidationResult, SupportedInputImageFormat } from '../../types/image.ts';

const ALLOWED_MIME_MAP: Record<SupportedInputImageFormat, string[]> = {
  jpeg: ['image/jpeg', 'image/jpg'],
  png: ['image/png'],
  webp: ['image/webp'],
};

/**
 * Inspects binary file signatures (magic bytes) to verify true image format
 * independent of HTTP headers or file extensions.
 */
export function detectImageSignature(buffer: Buffer): SupportedInputImageFormat | null {
  if (buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'png';
  }

  // WebP: "RIFF" .... "WEBP"
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }

  return null;
}

export function validateImageBufferAndMime(
  buffer: Buffer,
  contentTypeHeader: string | null,
  maxBytes: number
): ImageValidationResult {
  if (buffer.length === 0) {
    return { valid: false, reason: 'Downloaded image payload is empty.' };
  }

  if (buffer.length > maxBytes) {
    return { valid: false, reason: 'Image exceeds maximum allowed byte size.' };
  }

  const detected = detectImageSignature(buffer);
  if (!detected) {
    return { valid: false, reason: 'Unsupported or invalid binary image signature.' };
  }

  if (contentTypeHeader) {
    const normalizedHeader = contentTypeHeader.split(';')[0]?.trim().toLowerCase();
    // Allow application/octet-stream only when magic bytes strictly matched above;
    // reject explicit text/html, image/svg+xml, or mismatched image types.
    if (
      normalizedHeader &&
      normalizedHeader !== 'application/octet-stream' &&
      !ALLOWED_MIME_MAP[detected].includes(normalizedHeader)
    ) {
      return {
        valid: false,
        reason: `Content-Type "${normalizedHeader}" does not match image signature (${detected}).`,
      };
    }
  }

  return {
    valid: true,
    format: detected,
    mimeType: detected === 'jpeg' ? 'image/jpeg' : detected === 'png' ? 'image/png' : 'image/webp',
  };
}

/**
 * Ensures any dynamically resolved path stays strictly inside the base storage directory.
 */
export function resolveSafeStoragePath(baseDir: string, ...segments: string[]): string {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, ...segments);
  if (resolvedTarget !== resolvedBase && !resolvedTarget.startsWith(resolvedBase + path.sep)) {
    throw new Error('Unsafe path traversal attempt blocked.');
  }
  return resolvedTarget;
}
