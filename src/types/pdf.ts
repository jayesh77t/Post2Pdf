import { z } from 'zod';

export type PdfPageSize = 'Auto' | 'A4' | 'Letter';
export type FixedPdfPageSize = 'A4' | 'Letter';
export type PdfOrientation = 'portrait' | 'landscape';
export type ImagesPerPageOption = 1 | 2 | 4;

export const pdfSettingsSchema = z.object({
  pageSize: z.enum(['Auto', 'A4', 'Letter']),
  orientation: z.enum(['portrait', 'landscape']),
  imagesPerPage: z.union([z.literal(1), z.literal(2), z.literal(4)]),
});

export const pdfSettingsInputSchema = z.object({
  pageSize: z.enum(['Auto', 'A4', 'Letter']).default('Auto'),
  orientation: z.enum(['portrait', 'landscape']).default('portrait'),
  imagesPerPage: z.union([z.literal(1), z.literal(2), z.literal(4)]).default(1),
});

export type PdfSettings = z.infer<typeof pdfSettingsSchema>;

export const DEFAULT_PDF_SETTINGS: PdfSettings = {
  pageSize: 'Auto',
  orientation: 'portrait',
  imagesPerPage: 1,
};

export interface GeneratePdfRequest {
  jobId: string;
  settings: PdfSettings;
}

export interface GeneratePdfResponse {
  jobId: string;
  pdfId: string;
  filename: string;
  pageCount: number;
  sizeBytes: number;
  previewUrl: string;
  downloadUrl: string;
  generatedAt: string;
}
