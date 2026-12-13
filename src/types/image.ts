export type SupportedInputImageFormat = 'jpeg' | 'png' | 'webp';
export type PdfCompatibleImageFormat = 'jpeg' | 'png';

export interface DiscoveredImageCandidate {
  url: string;
  order: number;
  alt?: string;
}

export interface PublicImageAsset {
  id: string;
  order: number;
  mimeType: string;
  originalFormat: SupportedInputImageFormat;
  pdfFormat: PdfCompatibleImageFormat;
  width: number;
  height: number;
  sizeBytes: number;
  status: 'ready' | 'failed';
  errorReason?: string;
  previewUrl: string | null;
  alt: string | null;
}

export interface StoredImageRecord extends PublicImageAsset {
  filePath: string | null;
}

export interface ImageValidationResult {
  valid: boolean;
  format?: SupportedInputImageFormat;
  mimeType?: string;
  reason?: string;
}
