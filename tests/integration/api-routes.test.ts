import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { loadAppConfig } from '../../src/config/app-config.ts';
import { createPost2PdfApp } from '../../src/server/app.ts';
import {
  createFixtureImage,
  publicDnsLookup,
  SAMPLE_AUTHWALL_HTML,
  SAMPLE_PUBLIC_POST_HTML,
} from '../fixtures/linkedin-fixtures.ts';

describe('Post2PDF API integration flow', () => {
  const tempDirs: string[] = [];

  async function makeTempDir() {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'post2pdf-int-'));
    tempDirs.push(dir);
    return dir;
  }

  afterEach(async () => {
    await Promise.all(tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
  });

  it('executes full extract -> image proxy -> image-only generate-pdf -> download -> cleanup lifecycle', async () => {
    const tempDir = await makeTempDir();
    const jpg = await createFixtureImage('jpeg', 800, 500);
    const png = await createFixtureImage('png', 900, 600);
    const webp = await createFixtureImage('webp', 600, 600);

    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes('www.linkedin.com/posts/')) {
        return new Response(SAMPLE_PUBLIC_POST_HTML, { status: 200, headers: { 'content-type': 'text/html' } });
      }
      if (url.includes('post-img-1.jpg')) {
        return new Response(new Uint8Array(jpg), { status: 200, headers: { 'content-type': 'image/jpeg' } });
      }
      if (url.includes('post-img-2.png')) {
        return new Response(new Uint8Array(png), { status: 200, headers: { 'content-type': 'image/png' } });
      }
      if (url.includes('post-img-3.webp')) {
        return new Response(new Uint8Array(webp), { status: 200, headers: { 'content-type': 'image/webp' } });
      }
      return new Response(null, { status: 404 });
    };

    const { app } = createPost2PdfApp({
      config: loadAppConfig({ TEMP_STORAGE_PATH: tempDir, RATE_LIMIT_MAX_REQUESTS: '20' }),
      fetchFn: mockFetch,
      lookupFn: publicDnsLookup,
      startCleanupTimer: false,
    });

    // 1. Extract
    const extractRes = await request(app)
      .post('/api/extract')
      .send({
        url: 'https://www.linkedin.com/posts/elena-rostova_systems-notes-activity-7248192041182000123-AbCd',
      });

    expect(extractRes.status).toBe(200);
    expect(extractRes.body.jobId).toBeTruthy();
    expect(extractRes.body.jobToken).toBeTruthy();
    expect(extractRes.body.post.images).toHaveLength(3);

    const { jobId, jobToken, post } = extractRes.body;

    // 2. Image proxy access requires valid token
    const unauthImg = await request(app).get(post.images[0].previewUrl);
    expect(unauthImg.status).toBe(404);

    const authImg = await request(app)
      .get(post.images[0].previewUrl)
      .set('X-Job-Token', jobToken);
    expect(authImg.status).toBe(200);
    expect(authImg.headers['content-type']).toBe('image/jpeg');

    // 3a. Generate PDF with Auto image-matched page sizing
    const autoGenRes = await request(app)
      .post('/api/generate-pdf')
      .set('X-Job-Token', jobToken)
      .send({
        jobId,
        settings: {},
      });

    expect(autoGenRes.status).toBe(200);
    expect(autoGenRes.body.pageCount).toBe(3);

    // 3b. Generate image-only PDF with fixed Letter landscape (3 images at 2 per page => 2 pages)
    const genRes = await request(app)
      .post('/api/generate-pdf')
      .set('X-Job-Token', jobToken)
      .send({
        jobId,
        settings: {
          pageSize: 'Letter',
          orientation: 'landscape',
          imagesPerPage: 2,
        },
      });

    expect(genRes.status).toBe(200);
    expect(genRes.body.pageCount).toBe(2);
    expect(genRes.body.filename).toMatch(/^Post2PDF_LinkedIn_\d{4}-\d{2}-\d{2}\.pdf$/);

    // 4. Preview & Download PDF headers
    const inlinePdf = await request(app)
      .get(genRes.body.previewUrl)
      .set('X-Job-Token', jobToken);
    expect(inlinePdf.status).toBe(200);
    expect(inlinePdf.headers['content-type']).toBe('application/pdf');
    expect(inlinePdf.headers['content-disposition']).toContain('inline');

    const downloadPdf = await request(app)
      .get(genRes.body.downloadUrl)
      .set('X-Job-Token', jobToken);
    expect(downloadPdf.status).toBe(200);
    expect(downloadPdf.headers['content-type']).toBe('application/pdf');
    expect(downloadPdf.headers['content-disposition']).toContain('attachment');

    // 5. Cleanup deletes job & returns EXPIRED_SESSION thereafter
    const cleanupRes = await request(app)
      .delete(`/api/cleanup/${jobId}`)
      .set('X-Job-Token', jobToken);
    expect(cleanupRes.status).toBe(200);
    expect(cleanupRes.body.deleted).toBe(true);

    const afterCleanup = await request(app)
      .get(genRes.body.previewUrl)
      .set('X-Job-Token', jobToken);
    expect(afterCleanup.status).toBe(404);
    expect(afterCleanup.body.error.code).toBe('EXPIRED_SESSION');
  });

  it('rejects text-only LinkedIn posts containing zero accessible images with NO_ACCESSIBLE_IMAGES', async () => {
    const tempDir = await makeTempDir();
    const textOnlyHtml = `<!doctype html><html><head><title>Post</title></head><body><div class="attributed-text-segment-list__content"><p>Text only update without media attachments.</p></div></body></html>`;

    const { app } = createPost2PdfApp({
      config: loadAppConfig({ TEMP_STORAGE_PATH: tempDir, RATE_LIMIT_MAX_REQUESTS: '20' }),
      fetchFn: async () => new Response(textOnlyHtml, { status: 200, headers: { 'content-type': 'text/html' } }),
      lookupFn: publicDnsLookup,
      startCleanupTimer: false,
    });

    const res = await request(app)
      .post('/api/extract')
      .send({ url: 'https://www.linkedin.com/posts/text-only-activity-7248192041182000129' });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('NO_ACCESSIBLE_IMAGES');
  });

  it('resolves lnkd.in/p/... direct post share URLs through /api/extract and returns canonical post metadata', async () => {
    const tempDir = await makeTempDir();
    const jpg = await createFixtureImage('jpeg', 800, 500);
    const png = await createFixtureImage('png', 900, 600);
    const webp = await createFixtureImage('webp', 600, 600);

    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url === 'https://lnkd.in/p/dAPHVygP') {
        return new Response(null, {
          status: 301,
          headers: {
            location:
              'https://www.linkedin.com/posts/elena-rostova_systems-notes-ugcPost-7523950644781727744-EnKL/?utm_source=share',
          },
        });
      }
      if (url.includes('ugcPost-7523950644781727744-EnKL')) {
        return new Response(SAMPLE_PUBLIC_POST_HTML, {
          status: 200,
          headers: { 'content-type': 'text/html' },
        });
      }
      if (url.includes('post-img-1.jpg')) {
        return new Response(new Uint8Array(jpg), { status: 200, headers: { 'content-type': 'image/jpeg' } });
      }
      if (url.includes('post-img-2.png')) {
        return new Response(new Uint8Array(png), { status: 200, headers: { 'content-type': 'image/png' } });
      }
      if (url.includes('post-img-3.webp')) {
        return new Response(new Uint8Array(webp), { status: 200, headers: { 'content-type': 'image/webp' } });
      }
      return new Response(null, { status: 404 });
    };

    const { app } = createPost2PdfApp({
      config: loadAppConfig({ TEMP_STORAGE_PATH: tempDir, RATE_LIMIT_MAX_REQUESTS: '20' }),
      fetchFn: mockFetch,
      lookupFn: publicDnsLookup,
      startCleanupTimer: false,
    });

    const res = await request(app)
      .post('/api/extract')
      .send({ url: 'https://lnkd.in/p/dAPHVygP' });

    expect(res.status).toBe(200);
    expect(res.body.post.originalUrl).toBe('https://lnkd.in/p/dAPHVygP');
    expect(res.body.post.normalizedUrl).toBe(
      'https://www.linkedin.com/posts/elena-rostova_systems-notes-ugcPost-7523950644781727744-EnKL'
    );
    expect(res.body.post.postIdentifier).toBe('urn:li:ugcPost:7523950644781727744');
    expect(res.body.post.images).toHaveLength(3);
  });

  it('expires old jobs via TTL sweep and enforces per-IP rate limiting + SEO routes', async () => {
    const tempDir = await makeTempDir();
    const { app, storage } = createPost2PdfApp({
      config: loadAppConfig({
        TEMP_STORAGE_PATH: tempDir,
        JOB_TTL_MS: '1',
        RATE_LIMIT_MAX_REQUESTS: '2',
        RATE_LIMIT_WINDOW_MS: '60000',
      }),
      fetchFn: async () =>
        new Response(SAMPLE_AUTHWALL_HTML, { status: 200, headers: { 'content-type': 'text/html' } }),
      lookupFn: publicDnsLookup,
      startCleanupTimer: false,
    });

    // Trigger 2 authwall requests -> both return 403 LOGIN_REQUIRED
    const r1 = await request(app)
      .post('/api/extract')
      .send({ url: 'https://www.linkedin.com/posts/test-activity-7248192041182000123' });
    expect(r1.status).toBe(403);
    expect(r1.body.error.code).toBe('LOGIN_REQUIRED');

    const r2 = await request(app)
      .post('/api/extract')
      .send({ url: 'https://www.linkedin.com/posts/test-activity-7248192041182000124' });
    expect(r2.status).toBe(403);

    // 3rd request hits rate limiter cleanly
    const r3 = await request(app)
      .post('/api/extract')
      .send({ url: 'https://www.linkedin.com/posts/test-activity-7248192041182000125' });
    expect(r3.status).toBe(429);
    expect(r3.body.error.code).toBe('RATE_LIMIT_EXCEEDED');
    expect(r3.headers['retry-after']).toBeDefined();

    // Verify SEO routes exclude ephemeral paths
    const robots = await request(app).get('/robots.txt');
    expect(robots.status).toBe(200);
    expect(robots.text).toContain('Disallow: /preview');
    expect(robots.text).toContain('Disallow: /download');

    const sitemap = await request(app).get('/sitemap.xml');
    expect(sitemap.status).toBe(200);
    expect(sitemap.text).toContain('/privacy');

    // Verify sweep removes expired temporary job directories
    await storage.createJob({
      post: {
        originalUrl: 'https://www.linkedin.com/posts/expired-activity-7248192041182000123',
        normalizedUrl: 'https://www.linkedin.com/posts/expired-activity-7248192041182000123',
        postIdentifier: 'urn:li:activity:7248192041182000123',
        sourceMethod: 'public_html',
        author: { name: null, headline: null, profileUrl: null },
        publishedAt: null,
        text: 'Expired test',
        images: [],
        totalDiscoveredImages: 0,
        failedImageCount: 0,
        warnings: [],
        extractedAt: new Date().toISOString(),
      },
      images: [],
      ttlMs: 1,
    });
    await new Promise((resolve) => setTimeout(resolve, 25));
    const swept = await storage.sweepExpiredJobs();
    expect(swept).toBeGreaterThanOrEqual(1);
  });
});
