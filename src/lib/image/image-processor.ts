import sharp from 'sharp';
import type { PdfCompatibleImageFormat, SupportedInputImageFormat } from '../../types/image.ts';

export interface ProcessedImageResult {
  buffer: Buffer;
  pdfFormat: PdfCompatibleImageFormat;
  mimeType: string;
  width: number;
  height: number;
  sizeBytes: number;
}

/**
 * Normalizes extracted images with Sharp:
 * - Applies EXIF orientation cleanly (.rotate())
 * - Preserves aspect ratio and visual quality without stretching
 * - Converts WebP to PNG/JPEG so pdf-lib can embed all images reliably
 * - Strips potentially unsafe metadata chunks
 */
export async function processImageForPdf(
  inputBuffer: Buffer,
  sourceFormat: SupportedInputImageFormat,
  maxInputPixels: number
): Promise<ProcessedImageResult> {
  const pipeline = sharp(inputBuffer, { limitInputPixels: maxInputPixels }).rotate();
  const meta = await pipeline.metadata();

  let targetFormat: PdfCompatibleImageFormat;
  let outputBuffer: Buffer;

  if (sourceFormat === 'png') {
    targetFormat = 'png';
    outputBuffer = await pipeline.png({ compressionLevel: 6 }).toBuffer();
  } else if (sourceFormat === 'webp') {
    // Convert WebP to PNG when alpha transparency is present, otherwise high-quality JPEG
    if (meta.hasAlpha) {
      targetFormat = 'png';
      outputBuffer = await pipeline.png({ compressionLevel: 6 }).toBuffer();
    } else {
      targetFormat = 'jpeg';
      outputBuffer = await pipeline.jpeg({ quality: 92, mozjpeg: true }).toBuffer();
    }
  } else {
    targetFormat = 'jpeg';
    outputBuffer = await pipeline.jpeg({ quality: 92, mozjpeg: true }).toBuffer();
  }

  const normalizedMeta = await sharp(outputBuffer, { limitInputPixels: maxInputPixels }).metadata();

  return {
    buffer: outputBuffer,
    pdfFormat: targetFormat,
    mimeType: targetFormat === 'png' ? 'image/png' : 'image/jpeg',
    width: normalizedMeta.width ?? meta.width ?? 1,
    height: normalizedMeta.height ?? meta.height ?? 1,
    sizeBytes: outputBuffer.length,
  };
}
