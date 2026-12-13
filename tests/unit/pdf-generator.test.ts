import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { generatePostPdf, type PdfInputImage } from '../../src/lib/pdf/pdf-generator.ts';
import {
  computeAutoPageLayout,
  computeImageGridSlots,
  fitImageIntoBox,
  getPageDimensions,
  normalizeImageDimensionsPt,
} from '../../src/lib/pdf/pdf-layout.ts';
import {
  DEFAULT_PDF_SETTINGS,
  type ImagesPerPageOption,
  type PdfOrientation,
  type PdfPageSize,
} from '../../src/types/pdf.ts';
import type { ExtractedPostData } from '../../src/types/post.ts';
import { createFixtureImage } from '../fixtures/linkedin-fixtures.ts';

function buildSamplePost(overrides: Partial<ExtractedPostData> = {}): ExtractedPostData {
  return {
    originalUrl: 'https://www.linkedin.com/posts/test-activity-7248192041182000123',
    normalizedUrl: 'https://www.linkedin.com/posts/test-activity-7248192041182000123',
    postIdentifier: 'urn:li:activity:7248192041182000123',
    sourceMethod: 'public_html',
    author: {
      name: 'Søren Kierkegaard — Archival Test',
      headline: 'Systems Design & Typographic Integrity',
      profileUrl: 'https://www.linkedin.com/in/soren-test',
    },
    publishedAt: '2026-10-14T09:30:00.000Z',
    text: 'Post text shown on screen only — excluded from generated PDF.',
    images: [],
    totalDiscoveredImages: 0,
    failedImageCount: 0,
    warnings: [],
    extractedAt: new Date().toISOString(),
    ...overrides,
  };
}

describe('PDF layout geometry & pure image-only generation engine', () => {
  it('defaults to Auto page size with 1 image per page', () => {
    expect(DEFAULT_PDF_SETTINGS).toEqual({
      pageSize: 'Auto',
      orientation: 'portrait',
      imagesPerPage: 1,
    });
  });

  it('fits images edge-to-edge on fixed A4/Letter boxes with zero outer margins and preserves aspect ratios', () => {
    const a4Portrait = getPageDimensions('A4', 'portrait');
    const wideFit = fitImageIntoBox(1200, 800, {
      x: 0,
      y: 0,
      width: a4Portrait.width,
      height: a4Portrait.height,
    });
    expect(wideFit.x).toBeCloseTo(0, 2);
    expect(wideFit.width).toBeCloseTo(a4Portrait.width, 2);
    expect(wideFit.width / wideFit.height).toBeCloseTo(1.5, 4);

    const tallFit = fitImageIntoBox(600, 1200, {
      x: 0,
      y: 0,
      width: a4Portrait.width,
      height: a4Portrait.height,
    });
    expect(tallFit.y).toBeCloseTo(0, 2);
    expect(tallFit.height).toBeCloseTo(a4Portrait.height, 2);
    expect(tallFit.width / tallFit.height).toBeCloseTo(0.5, 4);

    const twoSlots = computeImageGridSlots(
      { x: 0, y: 0, width: a4Portrait.width, height: a4Portrait.height },
      2,
      'portrait',
      8
    );
    expect(twoSlots).toHaveLength(2);
    expect(twoSlots[0]!.y).toBeGreaterThan(twoSlots[1]!.y);
    expect(twoSlots[1]!.y).toBeCloseTo(0, 2);

    const fourSlots = computeImageGridSlots({ x: 0, y: 0, width: 700, height: 500 }, 4, 'landscape', 8);
    expect(fourSlots).toHaveLength(4);
  });

  it('normalizes image points cleanly and builds snug Auto layouts with zero outer margins', () => {
    const tinySquare = normalizeImageDimensionsPt(100, 100);
    expect(tinySquare.width).toBe(420);
    expect(tinySquare.height).toBe(420);

    const hugeLandscape = normalizeImageDimensionsPt(4000, 2000);
    expect(hugeLandscape.width).toBe(1200);
    expect(hugeLandscape.height).toBe(600);

    const singleAuto = computeAutoPageLayout([{ width: 1080, height: 1350 }], 1);
    expect(singleAuto.dimensions.width).toBeCloseTo(810, 2);
    expect(singleAuto.dimensions.height).toBeCloseTo(1012.5, 2);
    expect(singleAuto.placements[0]).toEqual({
      x: 0,
      y: 0,
      width: 810,
      height: 1012.5,
    });

    const dualPortraitAuto = computeAutoPageLayout(
      [
        { width: 600, height: 900 },
        { width: 600, height: 900 },
      ],
      2,
      8
    );
    expect(dualPortraitAuto.dimensions.width).toBeCloseTo(968, 2);
    expect(dualPortraitAuto.dimensions.height).toBeCloseTo(720, 2);
    expect(dualPortraitAuto.placements[0]!.x).toBe(0);
    expect(dualPortraitAuto.placements[1]!.x + dualPortraitAuto.placements[1]!.width).toBeCloseTo(
      968,
      2
    );
  });

  it('generates image-only PDFs with exact page counts and geometry across Auto, A4, and Letter', async () => {
    const img1 = await createFixtureImage('jpeg', 1200, 800, 30, 50, 90);
    const img2 = await createFixtureImage('png', 600, 900, 80, 90, 100);
    const img3 = await createFixtureImage('jpeg', 1000, 1000, 120, 120, 120);
    const img4 = await createFixtureImage('png', 800, 600, 50, 70, 90);

    const inputImages: PdfInputImage[] = [
      { id: '1', order: 1, pdfFormat: 'jpeg', width: 1200, height: 800, buffer: img1 },
      { id: '2', order: 2, pdfFormat: 'png', width: 600, height: 900, buffer: img2 },
      { id: '3', order: 3, pdfFormat: 'jpeg', width: 1000, height: 1000, buffer: img3 },
      { id: '4', order: 4, pdfFormat: 'png', width: 800, height: 600, buffer: img4 },
    ];

    const pageSizes: PdfPageSize[] = ['Auto', 'A4', 'Letter'];
    const orientations: PdfOrientation[] = ['portrait', 'landscape'];
    const layouts: ImagesPerPageOption[] = [1, 2, 4];

    for (const pageSize of pageSizes) {
      for (const orientation of orientations) {
        for (const imagesPerPage of layouts) {
          const out = await generatePostPdf(
            buildSamplePost(),
            inputImages,
            { pageSize, orientation, imagesPerPage },
            50 * 1024 * 1024
          );

          expect(out.filename).toMatch(/^Post2PDF_LinkedIn_\d{4}-\d{2}-\d{2}\.pdf$/);
          expect(out.pageCount).toBe(Math.ceil(inputImages.length / imagesPerPage));

          const parsed = await PDFDocument.load(out.buffer);
          expect(parsed.getPageCount()).toBe(out.pageCount);

          if (pageSize === 'Auto' && imagesPerPage === 1) {
            const p0 = parsed.getPage(0).getSize();
            const p1 = parsed.getPage(1).getSize();
            const p2 = parsed.getPage(2).getSize();
            expect(p0.width / p0.height).toBeCloseTo(1.5, 2);
            expect(p1.width / p1.height).toBeCloseTo(600 / 900, 2);
            expect(p2.width).toBeCloseTo(p2.height, 2);
          } else if (pageSize !== 'Auto') {
            const firstPage = parsed.getPage(0).getSize();
            if (orientation === 'landscape') {
              expect(firstPage.width).toBeGreaterThan(firstPage.height);
            } else {
              expect(firstPage.height).toBeGreaterThan(firstPage.width);
            }
          }

          // Confirm zero embedded text/URL metadata streams exist inside pure image-only PDF
          const pdfAscii = out.buffer.toString('latin1');
          expect(pdfAscii).not.toContain('POST2PDF ARCHIVE');
          expect(pdfAscii).not.toContain('Generated by Post2PDF');
          expect(pdfAscii).not.toContain('Søren');
          expect(pdfAscii).not.toContain('https://www.linkedin.com/posts/');
        }
      }
    }
  });

  it('rejects PDF generation when zero images are provided', async () => {
    await expect(
      generatePostPdf(buildSamplePost(), [], DEFAULT_PDF_SETTINGS, 50 * 1024 * 1024)
    ).rejects.toThrow(/No accessible post images/i);
  });
});
