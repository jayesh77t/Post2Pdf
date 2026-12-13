import { expect, test } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';

async function createMinimalValidPdfBytes(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.addPage([595.28, 841.89]);
  doc.addPage([595.28, 841.89]);
  return doc.save();
}

test.describe('Post2PDF End-to-End User Flows', () => {
  test('homepage interactive preview, invalid URL guidance, and full conversion workflow', async ({ page }) => {
    const samplePdfBytes = await createMinimalValidPdfBytes();
    const tinyPngBase64 =
      'iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mNk+M9Qz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC';
    const tinyPngBuf = Buffer.from(tinyPngBase64, 'base64');

    // Intercept API endpoints with deterministic mocked responses
    await page.route('**/api/extract', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          jobId: '11111111-1111-4111-8111-111111111111',
          jobToken: 'e2e-test-token',
          expiresAt: new Date(Date.now() + 600_000).toISOString(),
          status: 'partially-extracted',
          post: {
            originalUrl: 'https://www.linkedin.com/posts/elena-rostova_notes-activity-7248192041182000123',
            normalizedUrl: 'https://www.linkedin.com/posts/elena-rostova_notes-activity-7248192041182000123',
            postIdentifier: 'urn:li:activity:7248192041182000123',
            sourceMethod: 'public_html',
            author: {
              name: 'Elena Rostova',
              headline: 'Principal Systems Architect',
              profileUrl: 'https://www.linkedin.com/in/elena-rostova',
            },
            publishedAt: '2026-10-14T09:30:00.000Z',
            text: 'Controlled E2E verification post body with multi-image support.',
            images: [
              {
                id: 'img-1',
                order: 1,
                mimeType: 'image/png',
                originalFormat: 'png',
                pdfFormat: 'png',
                width: 800,
                height: 600,
                sizeBytes: tinyPngBuf.length,
                status: 'ready',
                previewUrl: '/api/jobs/11111111-1111-4111-8111-111111111111/images/img-1',
                alt: 'Diagram 1',
              },
              {
                id: 'img-2',
                order: 2,
                mimeType: 'image/jpeg',
                originalFormat: 'jpeg',
                pdfFormat: 'jpeg',
                width: 0,
                height: 0,
                sizeBytes: 0,
                status: 'failed',
                errorReason: 'CDN timed out',
                previewUrl: null,
                alt: 'Diagram 2',
              },
            ],
            totalDiscoveredImages: 2,
            failedImageCount: 1,
            warnings: [
              {
                code: 'PARTIAL_EXTRACTION',
                message: 'Post information was extracted, but 1 of 2 images could not be retrieved.',
              },
            ],
            extractedAt: new Date().toISOString(),
          },
        }),
      });
    });

    await page.route('**/api/jobs/*/images/*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'image/png',
        body: tinyPngBuf,
      });
    });

    await page.route('**/api/generate-pdf', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          jobId: '11111111-1111-4111-8111-111111111111',
          pdfId: '22222222-2222-4222-8222-222222222222',
          filename: 'Post2PDF_LinkedIn_2026-11-11.pdf',
          pageCount: 2,
          sizeBytes: samplePdfBytes.length,
          previewUrl: '/api/pdf/22222222-2222-4222-8222-222222222222',
          downloadUrl: '/api/pdf/22222222-2222-4222-8222-222222222222?download=1',
          generatedAt: new Date().toISOString(),
        }),
      });
    });

    await page.route('**/api/pdf/*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/pdf',
        headers: {
          'content-disposition': 'inline; filename="Post2PDF_LinkedIn_2026-11-11.pdf"',
        },
        body: Buffer.from(samplePdfBytes),
      });
    });

    await page.route('**/api/cleanup/*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ deleted: true }),
      });
    });

    // 1. Load Homepage
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Save LinkedIn Posts as PDFs.' })).toBeVisible();

    // 2. Interactive side-by-side Example Conversion Preview (Auto default + A4/Letter switching)
    await expect(page.getByText('AUTO · MATCHED')).toBeVisible();
    await expect(page.getByText('Page 1 of 4')).toBeVisible();
    await page.getByRole('button', { name: 'Letter' }).click();
    await page.getByRole('button', { name: 'landscape' }).click();
    await page.getByRole('button', { name: '4 / page' }).click();
    await expect(page.getByText('Page 1 of 1')).toBeVisible();
    await page.getByRole('button', { name: '1 / page' }).click();
    await expect(page.getByText('Page 1 of 4')).toBeVisible();

    // 3. Invalid URL displays clear error + troubleshooting guidance
    const urlInput = page.getByLabel('LinkedIn post URL');
    await urlInput.fill('https://example.com/not-linkedin');
    await page.getByRole('button', { name: 'Convert to PDF' }).click();
    await expect(page.getByRole('alert')).toContainText('Unsupported LinkedIn Link');
    await expect(page.getByText('Troubleshooting guidance')).toBeVisible();

    // 4. Valid URL advances to Preview & PDF Settings
    await urlInput.fill(
      'https://www.linkedin.com/posts/elena-rostova_notes-activity-7248192041182000123'
    );
    await page.getByRole('button', { name: 'Convert to PDF' }).click();

    await expect(page.getByRole('heading', { name: /Inspect post content/i })).toBeVisible();
    await expect(page.getByText('Partial Extraction Notice')).toBeVisible();
    // On-screen preview preserves author & text for user reference
    await expect(page.getByText('Elena Rostova')).toBeVisible();
    await expect(page.getByText('Controlled E2E verification post body')).toBeVisible();
    await expect(page.getByText('Image could not be retrieved')).toBeVisible();

    // Verify Document sections checkboxes remain removed cleanly
    await expect(page.getByText('Document sections')).toHaveCount(0);
    await expect(page.getByLabel('Include post text')).toHaveCount(0);

    // Verify Auto is selected by default and locks manual orientation buttons cleanly
    await expect(page.getByRole('radio', { name: 'Auto' })).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByRole('radio', { name: 'portrait' })).toBeDisabled();
    await expect(page.getByText(/Automatic in Auto mode/i)).toBeVisible();

    // Switching to A4 unlocks orientation controls
    await page.getByRole('radio', { name: 'A4' }).click();
    await expect(page.getByRole('radio', { name: 'landscape' })).toBeEnabled();
    await page.getByRole('radio', { name: 'Auto' }).click();

    // 5. Configure PDF settings & Generate PDF in Auto mode
    await page.getByRole('radio', { name: /2 images per page/i }).click();
    await page.getByRole('button', { name: 'Generate PDF' }).click();

    await expect(page.getByText('Post2PDF_LinkedIn_2026-11-11.pdf')).toBeVisible();
    await expect(page.getByText(/Auto image size/i)).toBeVisible();
    await expect(page.getByText('Page 1 of 2')).toBeVisible();

    // 6. Verify Back to Settings retains state & Generate Another PDF resets
    await page.getByRole('button', { name: 'Back to Settings' }).click();
    await expect(page.getByRole('radio', { name: 'Auto' })).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByRole('radio', { name: /2 images per page/i })).toHaveAttribute(
      'aria-checked',
      'true'
    );
    await page.getByRole('button', { name: 'Generate PDF' }).click();
    await expect(page.getByRole('button', { name: 'Download PDF' })).toBeVisible();

    await page.getByRole('button', { name: 'Generate Another PDF' }).click();
    await expect(page.getByRole('heading', { name: 'Save LinkedIn Posts as PDFs.' })).toBeVisible();
  });

  test('renders Privacy Policy and Terms of Service pages cleanly', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: 'Privacy Policy' }).click();
    await expect(page.getByRole('heading', { name: 'Privacy Policy' })).toBeVisible();

    await page.getByRole('button', { name: 'Back to Post2PDF' }).click();
    await page.getByRole('link', { name: 'Terms of Service' }).click();
    await expect(page.getByRole('heading', { name: 'Terms of Service' })).toBeVisible();
  });

  test('accepts direct lnkd.in/p/... share URLs in browser workflow', async ({ page }) => {
    const tinyPngBase64 =
      'iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mNk+M9Qz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC';
    const tinyPngBuf = Buffer.from(tinyPngBase64, 'base64');

    let capturedSubmittedUrl = '';
    await page.route('**/api/extract', async (route) => {
      const payload = JSON.parse(route.request().postData() || '{}') as { url?: string };
      capturedSubmittedUrl = payload.url || '';
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          jobId: '33333333-3333-4333-8333-333333333333',
          jobToken: 'e2e-short-token',
          expiresAt: new Date(Date.now() + 600_000).toISOString(),
          status: 'extracted',
          post: {
            originalUrl: 'https://lnkd.in/p/dAPHVygP',
            normalizedUrl:
              'https://www.linkedin.com/posts/elena-rostova_notes-ugcPost-7523950644781727744-EnKL',
            postIdentifier: 'urn:li:ugcPost:7523950644781727744',
            sourceMethod: 'public_html',
            author: {
              name: 'Elena Rostova',
              headline: 'Principal Systems Architect',
              profileUrl: 'https://www.linkedin.com/in/elena-rostova',
            },
            publishedAt: '2026-10-14T09:30:00.000Z',
            text: 'Resolved from lnkd.in share link cleanly.',
            images: [
              {
                id: 'img-1',
                order: 1,
                mimeType: 'image/png',
                originalFormat: 'png',
                pdfFormat: 'png',
                width: 800,
                height: 600,
                sizeBytes: tinyPngBuf.length,
                status: 'ready',
                previewUrl: '/api/jobs/33333333-3333-4333-8333-333333333333/images/img-1',
                alt: 'Slide 1',
              },
            ],
            totalDiscoveredImages: 1,
            failedImageCount: 0,
            warnings: [],
            extractedAt: new Date().toISOString(),
          },
        }),
      });
    });

    await page.route('**/api/jobs/*/images/*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'image/png',
        body: tinyPngBuf,
      });
    });

    await page.goto('/');
    await page.getByLabel('LinkedIn post URL').fill('https://lnkd.in/p/dAPHVygP');
    await page.getByRole('button', { name: 'Convert to PDF' }).click();

    await expect(page.getByRole('heading', { name: /Inspect post content/i })).toBeVisible();
    await expect(page.getByText('Resolved from lnkd.in share link cleanly.')).toBeVisible();
    expect(capturedSubmittedUrl).toBe('https://lnkd.in/p/dAPHVygP');
  });

  test('explains non-JSON API responses instead of showing a generic network error', async ({ page }) => {
    let attempt = 0;
    await page.route('**/api/extract', async (route) => {
      attempt += 1;
      if (attempt === 1) {
        // A hosting gateway timeout page
        await route.fulfill({ status: 504, contentType: 'text/html', body: '<html><body>504 Gateway Time-out</body></html>' });
      } else {
        // A static host that answers every path with the web app
        await route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><html><body>app shell</body></html>' });
      }
    });

    await page.goto('/');
    await page
      .getByLabel('LinkedIn post URL')
      .fill('https://www.linkedin.com/posts/elena-rostova_notes-activity-7248192041182000123');

    await page.getByRole('button', { name: 'Convert to PDF' }).click();
    await expect(page.getByRole('alert')).toContainText('The server did not answer in time (HTTP 504)');

    await page.getByRole('button', { name: 'Convert to PDF' }).click();
    await expect(page.getByRole('alert')).toContainText('unexpected response (HTTP 200)');
  });

  test('shows loading animations while extracting a post and generating the PDF', async ({ page }) => {
    const jobId = '44444444-4444-4444-8444-444444444444';
    const pdfId = '55555555-5555-4555-8555-555555555555';
    const postUrl = 'https://www.linkedin.com/posts/elena-rostova_notes-activity-7248192041182000123';
    const pdfBytes = await createMinimalValidPdfBytes();
    const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

    await page.route('**/api/extract', async (route) => {
      await delay(800);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          jobId,
          jobToken: 'e2e-loading-token',
          expiresAt: new Date(Date.now() + 600_000).toISOString(),
          status: 'extracted',
          post: {
            originalUrl: postUrl,
            normalizedUrl: postUrl,
            postIdentifier: 'urn:li:activity:7248192041182000123',
            sourceMethod: 'public_html',
            author: { name: 'Elena Rostova', headline: null, profileUrl: null },
            publishedAt: null,
            text: 'Loading animation verification post.',
            images: [],
            totalDiscoveredImages: 0,
            failedImageCount: 0,
            warnings: [],
            extractedAt: new Date().toISOString(),
          },
        }),
      });
    });

    await page.route('**/api/generate-pdf', async (route) => {
      await delay(800);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          jobId,
          pdfId,
          filename: 'Post2PDF_LinkedIn_2026-11-11.pdf',
          pageCount: 2,
          sizeBytes: pdfBytes.length,
          previewUrl: `/api/pdf/${pdfId}`,
          downloadUrl: `/api/pdf/${pdfId}?download=1`,
          generatedAt: new Date().toISOString(),
        }),
      });
    });

    await page.route('**/api/pdf/*', (route) =>
      route.fulfill({ status: 200, contentType: 'application/pdf', body: Buffer.from(pdfBytes) })
    );
    await page.route('**/api/cleanup/*', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ deleted: true }) })
    );

    await page.goto('/');
    await page.getByLabel('LinkedIn post URL').fill(postUrl);
    await page.getByRole('button', { name: 'Convert to PDF' }).click();

    // Extraction: the animated progress panel is visible until the API answers
    const extractionPanel = page.getByRole('status').filter({ hasText: 'Processing public post' });
    await expect(extractionPanel.getByTestId('loading-bar')).toBeVisible();
    await expect(page.getByRole('heading', { name: /Inspect post content/i })).toBeVisible();
    await expect(extractionPanel).toHaveCount(0);

    // PDF generation: the settings panel shows the loading bar until the PDF is ready
    await page.getByRole('button', { name: 'Generate PDF' }).click();
    await expect(page.getByText('Assembling your PDF')).toBeVisible();
    await expect(page.getByTestId('loading-bar')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Download PDF' })).toBeVisible();
  });
});
