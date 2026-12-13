import sharp from 'sharp';
import type { ImageValidationResult } from '../../types/image.ts';
import { validateImageBufferAndMime } from '../security/file-security.ts';

export interface ValidatedImageMetadata {
  valid: boolean;
  width?: number;
  height?: number;
  format?: 'jpeg' | 'png' | 'webp';
  mimeType?: string;
  reason?: string;
}

/**
 * Validates binary signature, MIME type, byte limit, and decoded image geometry
 * while guarding against decompression bombs using Sharp pixel ceilings.
 */
export async function validateDownloadedImage(
  buffer: Buffer,
  contentType: string | null,
  maxBytes: number,
  maxInputPixels: number
): Promise<ValidatedImageMetadata> {
  const signatureCheck: ImageValidationResult = validateImageBufferAndMime(
    buffer,
    contentType,
    maxBytes
  );
  if (!signatureCheck.valid || !signatureCheck.format) {
    return { valid: false, reason: signatureCheck.reason };
  }

  try {
    const metadata = await sharp(buffer, { limitInputPixels: maxInputPixels }).metadata();
    const width = metadata.width ?? 0;
    const height = metadata.height ?? 0;

    if (width <= 0 || height <= 0) {
      return { valid: false, reason: 'Image has invalid zero dimensions.' };
    }

    if (width * height > maxInputPixels) {
      return { valid: false, reason: 'Image pixel dimensions exceed safe processing limit.' };
    }

    // Reject obvious 1x1 or tiny tracking sprites (< 32px in both dimensions)
    if (width < 32 && height < 32) {
      return { valid: false, reason: 'Image appears to be a tiny tracking icon rather than post media.' };
    }

    return {
      valid: true,
      width,
      height,
      format: signatureCheck.format,
      mimeType: signatureCheck.mimeType,
    };
  } catch {
    return {
      valid: false,
      reason: 'Image could not be safely decoded or exceeds pixel safety ceiling.',
    };
  }
}
