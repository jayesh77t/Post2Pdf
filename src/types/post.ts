import type { PublicImageAsset } from './image.ts';

export type ConversionState =
  | 'idle'
  | 'validating'
  | 'extracting'
  | 'partially-extracted'
  | 'extracted'
  | 'generating-pdf'
  | 'pdf-ready'
  | 'failed';

export type ExtractionErrorCode =
  | 'INVALID_URL'
  | 'UNSUPPORTED_URL'
  | 'PRIVATE_OR_RESTRICTED'
  | 'LOGIN_REQUIRED'
  | 'NOT_FOUND'
  | 'ACCESS_RESTRICTED'
  | 'NO_ACCESSIBLE_CONTENT'
  | 'NO_ACCESSIBLE_IMAGES'
  | 'PARTIAL_EXTRACTION'
  | 'IMAGE_DOWNLOAD_FAILED'
  | 'NETWORK_TIMEOUT'
  | 'PDF_GENERATION_FAILED'
  | 'EXPIRED_SESSION'
  | 'RATE_LIMIT_EXCEEDED'
  | 'SSRF_BLOCKED'
  | 'INTERNAL_ERROR';

export interface PostAuthor {
  name: string | null;
  headline: string | null;
  profileUrl: string | null;
}

export interface ExtractionWarning {
  code: 'PARTIAL_EXTRACTION' | 'NO_ACCESSIBLE_IMAGES' | 'IMAGE_LIMIT_REACHED' | 'METADATA_UNAVAILABLE';
  message: string;
}

export interface ExtractedPostData {
  originalUrl: string;
  normalizedUrl: string;
  postIdentifier: string;
  sourceMethod: 'authorized_api' | 'public_html';
  author: PostAuthor;
  publishedAt: string | null;
  text: string;
  images: PublicImageAsset[];
  totalDiscoveredImages: number;
  failedImageCount: number;
  warnings: ExtractionWarning[];
  extractedAt: string;
}

export interface ExtractApiResponse {
  jobId: string;
  jobToken: string;
  expiresAt: string;
  status: 'extracted' | 'partially-extracted';
  post: ExtractedPostData;
}

export interface ApiErrorPayload {
  error: {
    code: ExtractionErrorCode;
    message: string;
    guidance?: string[];
  };
}

export interface ParsedPostMetadata {
  author: PostAuthor;
  publishedAt: string | null;
  text: string;
}
