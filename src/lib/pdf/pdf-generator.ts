import { PDFDocument, type PDFImage } from 'pdf-lib';
import type { PdfCompatibleImageFormat } from '../../types/image.ts';
import type { PdfSettings } from '../../types/pdf.ts';
import type { ExtractedPostData } from '../../types/post.ts';
import {
  computeAutoPageLayout,
  computeImageGridSlots,
  fitImageIntoBox,
  getPageDimensions,
} from './pdf-layout.ts';
import { validateGeneratedPdf } from './pdf-validator.ts';

export interface PdfInputImage {
  id: string;
  order: number;
  pdfFormat: PdfCompatibleImageFormat;
  width: number;
  height: number;
  buffer: Buffer;
}

export interface GeneratedPdfOutput {
  buffer: Buffer;
  pageCount: number;
  sizeBytes: number;
  filename: string;
}

export function buildPdfFilename(date: Date = new Date()): string {
  const yyyy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');
  return `Post2PDF_LinkedIn_${yyyy}-${mm}-${dd}.pdf`;
}

/**
 * Generates a pure image-only archival PDF containing exclusively the extracted post images
 * in their original order, with zero outer margins, text, headers, footers, or captions.
 */
export async function generatePostPdf(
  _post: ExtractedPostData,
  images: PdfInputImage[],
  settings: PdfSettings,
  maxPdfSizeBytes: number
): Promise<GeneratedPdfOutput> {
  const orderedImages = [...images].sort((a, b) => a.order - b.order);
  if (orderedImages.length === 0) {
    throw new Error('No accessible post images are available to generate a PDF.');
  }

  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle('Post2PDF Images');
  pdfDoc.setCreator('Post2PDF');
  pdfDoc.setProducer('Post2PDF Image Archive Engine');

  const embeddedImages: Array<{ meta: PdfInputImage; embedded: PDFImage }> = [];
  for (const img of orderedImages) {
    const embedded =
      img.pdfFormat === 'png'
        ? await pdfDoc.embedPng(img.buffer)
        : await pdfDoc.embedJpg(img.buffer);
    embeddedImages.push({ meta: img, embedded });
  }

  for (let i = 0; i < embeddedImages.length; i += settings.imagesPerPage) {
    const batch = embeddedImages.slice(i, i + settings.imagesPerPage);

    if (settings.pageSize === 'Auto') {
      const autoLayout = computeAutoPageLayout(
        batch.map((item) => ({ width: item.meta.width, height: item.meta.height })),
        settings.imagesPerPage,
        8
      );
      const page = pdfDoc.addPage([autoLayout.dimensions.width, autoLayout.dimensions.height]);
      batch.forEach((item, idx) => {
        const placement = autoLayout.placements[idx];
        if (!placement) return;
        page.drawImage(item.embedded, {
          x: placement.x,
          y: placement.y,
          width: placement.width,
          height: placement.height,
        });
      });
      continue;
    }

    const dims = getPageDimensions(settings.pageSize, settings.orientation);
    const contentBox = {
      x: 0,
      y: 0,
      width: dims.width,
      height: dims.height,
    };
    const page = pdfDoc.addPage([dims.width, dims.height]);
    const slots = computeImageGridSlots(
      contentBox,
      settings.imagesPerPage,
      settings.orientation,
      8
    );

    batch.forEach((item, idx) => {
      const slot = slots[idx];
      if (!slot) return;

      const placement = fitImageIntoBox(item.meta.width, item.meta.height, slot);
      page.drawImage(item.embedded, {
        x: placement.x,
        y: placement.y,
        width: placement.width,
        height: placement.height,
      });
    });
  }

  const pdfBytes = await pdfDoc.save();
  const validation = await validateGeneratedPdf(pdfBytes, maxPdfSizeBytes);
  if (!validation.valid) {
    throw new Error(validation.reason || 'Generated PDF validation failed.');
  }

  return {
    buffer: Buffer.from(pdfBytes),
    pageCount: validation.pageCount,
    sizeBytes: validation.sizeBytes,
    filename: buildPdfFilename(),
  };
}
