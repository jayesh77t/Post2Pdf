import type { PDFFont } from 'pdf-lib';
import type { FixedPdfPageSize, ImagesPerPageOption, PdfOrientation } from '../../types/pdf.ts';

export interface PageDimensions {
  width: number;
  height: number;
}

export interface RectBox {
  x: number;
  y: number; // Bottom-left Y coordinate in PDF space
  width: number;
  height: number;
}

export interface ImagePlacement {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ImageDimensionInput {
  width: number;
  height: number;
}

export interface AutoPageLayout {
  dimensions: PageDimensions;
  placements: ImagePlacement[];
}

const PAGE_SIZES_PT: Record<FixedPdfPageSize, PageDimensions> = {
  A4: { width: 595.28, height: 841.89 },
  Letter: { width: 612.0, height: 792.0 },
};

const PX_TO_PT = 0.75; // 72 pt / 96 CSS px
const MIN_AUTO_LONG_EDGE_PT = 420;
const MAX_AUTO_LONG_EDGE_PT = 1200;
const MAX_AUTO_COMPOSITE_HEIGHT_PT = 1440;

export function getPageDimensions(
  pageSize: FixedPdfPageSize,
  orientation: PdfOrientation
): PageDimensions {
  const base = PAGE_SIZES_PT[pageSize];
  if (orientation === 'landscape') {
    return { width: base.height, height: base.width };
  }
  return { ...base };
}

/**
 * Converts pixel dimensions into PDF points while clamping extreme image sizes
 * into comfortable PDF reader bounds and strictly preserving original aspect ratio.
 */
export function normalizeImageDimensionsPt(
  imageWidth: number,
  imageHeight: number
): PageDimensions {
  const safeW = Math.max(1, imageWidth);
  const safeH = Math.max(1, imageHeight);
  let widthPt = safeW * PX_TO_PT;
  let heightPt = safeH * PX_TO_PT;
  const longEdge = Math.max(widthPt, heightPt);

  if (longEdge < MIN_AUTO_LONG_EDGE_PT) {
    const scale = MIN_AUTO_LONG_EDGE_PT / longEdge;
    widthPt *= scale;
    heightPt *= scale;
  } else if (longEdge > MAX_AUTO_LONG_EDGE_PT) {
    const scale = MAX_AUTO_LONG_EDGE_PT / longEdge;
    widthPt *= scale;
    heightPt *= scale;
  }

  return {
    width: Math.max(1, Number(widthPt.toFixed(2))),
    height: Math.max(1, Number(heightPt.toFixed(2))),
  };
}

/**
 * Computes tightly fitted PDF page dimensions and image placements in Auto mode
 * with zero outer margins. Single-image batches match the exact image aspect ratio
 * edge-to-edge; multi-image batches form a snug zero-outer-margin grid.
 */
export function computeAutoPageLayout(
  batchDimensions: ImageDimensionInput[],
  imagesPerPage: ImagesPerPageOption,
  innerGap: number = 8
): AutoPageLayout {
  if (batchDimensions.length === 0) {
    return {
      dimensions: { ...PAGE_SIZES_PT.A4 },
      placements: [],
    };
  }

  if (batchDimensions.length === 1 || imagesPerPage === 1) {
    const dims = normalizeImageDimensionsPt(
      batchDimensions[0]!.width,
      batchDimensions[0]!.height
    );
    return {
      dimensions: dims,
      placements: [
        {
          x: 0,
          y: 0,
          width: dims.width,
          height: dims.height,
        },
      ],
    };
  }

  const avgAspect =
    batchDimensions.reduce(
      (sum, img) => sum + Math.max(1, img.width) / Math.max(1, img.height),
      0
    ) / batchDimensions.length;

  const cols =
    imagesPerPage === 2
      ? avgAspect >= 1
        ? 1
        : 2
      : 2;

  const colWidth = cols === 1 ? 720 : 480;
  const pageWidth = cols === 1 ? colWidth : cols * colWidth + (cols - 1) * innerGap;

  const rows: ImageDimensionInput[][] = [];
  for (let i = 0; i < batchDimensions.length; i += cols) {
    rows.push(batchDimensions.slice(i, i + cols));
  }

  const rowSpecs = rows.map((row) => {
    const scaled = row.map((item) => {
      const safeW = Math.max(1, item.width);
      const safeH = Math.max(1, item.height);
      const drawW = colWidth;
      const drawH = (colWidth * safeH) / safeW;
      return { width: drawW, height: drawH };
    });
    const maxRowHeight = Math.max(...scaled.map((s) => s.height));
    return { items: scaled, rowHeight: maxRowHeight };
  });

  const rawPageHeight =
    rowSpecs.reduce((sum, r) => sum + r.rowHeight, 0) +
    Math.max(0, rowSpecs.length - 1) * innerGap;

  const scaleFactor =
    rawPageHeight > MAX_AUTO_COMPOSITE_HEIGHT_PT
      ? MAX_AUTO_COMPOSITE_HEIGHT_PT / rawPageHeight
      : 1;

  const finalWidth = Number((pageWidth * scaleFactor).toFixed(2));
  const finalHeight = Number((rawPageHeight * scaleFactor).toFixed(2));
  const scaledGap = innerGap * scaleFactor;
  const scaledColWidth = colWidth * scaleFactor;

  const placements: ImagePlacement[] = [];
  let cursorTopY = finalHeight;

  for (const rowSpec of rowSpecs) {
    const scaledRowH = rowSpec.rowHeight * scaleFactor;
    const rowBottomY = cursorTopY - scaledRowH;

    rowSpec.items.forEach((item, colIdx) => {
      const slotBox: RectBox = {
        x: colIdx * (scaledColWidth + scaledGap),
        y: rowBottomY,
        width: scaledColWidth,
        height: scaledRowH,
      };
      placements.push(fitImageIntoBox(item.width, item.height, slotBox));
    });

    cursorTopY = rowBottomY - scaledGap;
  }

  return {
    dimensions: {
      width: Math.max(1, finalWidth),
      height: Math.max(1, finalHeight),
    },
    placements,
  };
}

/**
 * Computes evenly spaced image slot rectangles within a content box for
 * 1, 2, or 4 images per page while respecting portrait vs. landscape proportions.
 */
export function computeImageGridSlots(
  contentBox: RectBox,
  imagesPerPage: ImagesPerPageOption,
  orientation: PdfOrientation,
  gap: number = 8
): RectBox[] {
  if (imagesPerPage === 1) {
    return [{ ...contentBox }];
  }

  let cols = 1;
  let rows = 1;

  if (imagesPerPage === 2) {
    if (orientation === 'landscape') {
      cols = 2;
      rows = 1;
    } else {
      cols = 1;
      rows = 2;
    }
  } else if (imagesPerPage === 4) {
    cols = 2;
    rows = 2;
  }

  const slotWidth = (contentBox.width - gap * (cols - 1)) / cols;
  const slotHeight = (contentBox.height - gap * (rows - 1)) / rows;
  const slots: RectBox[] = [];

  // PDF Y origin is bottom-left; iterate top row first so visual reading order is top-to-bottom, left-to-right
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x = contentBox.x + col * (slotWidth + gap);
      const y = contentBox.y + contentBox.height - (row + 1) * slotHeight - row * gap;
      slots.push({
        x,
        y,
        width: slotWidth,
        height: slotHeight,
      });
    }
  }

  return slots;
}

/**
 * Scales and centers an image proportionally inside its available slot box
 * without stretching or overflowing boundaries.
 */
export function fitImageIntoBox(
  imageWidth: number,
  imageHeight: number,
  box: RectBox
): ImagePlacement {
  const safeW = Math.max(1, imageWidth);
  const safeH = Math.max(1, imageHeight);
  const scale = Math.min(box.width / safeW, box.height / safeH);
  const drawWidth = safeW * scale;
  const drawHeight = safeH * scale;
  const x = box.x + (box.width - drawWidth) / 2;
  const y = box.y + (box.height - drawHeight) / 2;

  return {
    x,
    y,
    width: drawWidth,
    height: drawHeight,
  };
}

/**
 * Filters characters that cannot be encoded by the embedded PDF font (e.g., color emoji)
 * so Unicode text renders safely without throwing pdf-lib encoding exceptions.
 */
export function sanitizeTextForFont(text: string, font: PDFFont): string {
  const normalized = text.replace(/\r\n/g, '\n').replace(/\t/g, '  ');
  // Quick fast-path when entire line encodes cleanly
  try {
    font.encodeText(normalized.replace(/\n/g, ' '));
    return normalized;
  } catch {
    const out: string[] = [];
    for (const ch of normalized) {
      if (ch === '\n') {
        out.push(ch);
        continue;
      }
      try {
        font.encodeText(ch);
        out.push(ch);
      } catch {
        // Skip unencodable emoji/variation-selector codepoints cleanly without leaving ugly tofu boxes
      }
    }
    return out.join('').replace(/[ ]{2,}/g, ' ');
  }
}

/**
 * Wraps multi-paragraph text cleanly within maxWidth, including breaking
 * overly long unbroken URLs or hashtags when necessary.
 */
export function wrapTextToWidth(
  rawText: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number
): string[] {
  const safeText = sanitizeTextForFont(rawText, font);
  const paragraphs = safeText.split('\n');
  const lines: string[] = [];

  for (const paragraph of paragraphs) {
    const trimmedParagraph = paragraph.trimEnd();
    if (trimmedParagraph.length === 0) {
      lines.push('');
      continue;
    }

    const words = trimmedParagraph.split(/\s+/).filter(Boolean);
    let currentLine = '';

    for (const word of words) {
      const candidate = currentLine ? `${currentLine} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        currentLine = candidate;
        continue;
      }

      if (currentLine) {
        lines.push(currentLine);
        currentLine = '';
      }

      if (font.widthOfTextAtSize(word, fontSize) <= maxWidth) {
        currentLine = word;
      } else {
        // Hard-break long unbroken strings such as URLs
        let chunk = '';
        for (const ch of word) {
          if (font.widthOfTextAtSize(chunk + ch, fontSize) > maxWidth && chunk.length > 0) {
            lines.push(chunk);
            chunk = ch;
          } else {
            chunk += ch;
          }
        }
        currentLine = chunk;
      }
    }

    if (currentLine) {
      lines.push(currentLine);
    }
  }

  return lines;
}
