import express, { type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { appConfig as defaultConfig, type AppConfig } from '../config/app-config.ts';
import { CleanupScheduler } from '../lib/cleanup/cleanup-service.ts';
import { downloadAndProcessImages } from '../lib/image/image-downloader.ts';
import { ExtractionError, extractLinkedInPost, type ExtractionDependencies } from '../lib/linkedin/extractor.ts';
import { generatePostPdf } from '../lib/pdf/pdf-generator.ts';
import { ConcurrencyLimiter, extractClientIp, SlidingWindowRateLimiter } from '../lib/security/rate-limiter.ts';
import type { DnsLookupFn } from '../lib/security/ssrf-protection.ts';
import { TemporaryStorageService } from '../lib/storage/temporary-storage.ts';
import { buildErrorDescriptor } from '../lib/utils/error-catalog.ts';
import type { PublicImageAsset, StoredImageRecord } from '../types/image.ts';
import { pdfSettingsInputSchema, type GeneratePdfResponse } from '../types/pdf.ts';
import type { ApiErrorPayload, ExtractApiResponse, ExtractionErrorCode, ExtractionWarning } from '../types/post.ts';

export interface Post2PdfAppOptions {
  config?: AppConfig;
  fetchFn?: typeof fetch;
  lookupFn?: DnsLookupFn;
  startCleanupTimer?: boolean;
}

const extractRequestSchema = z.object({
  url: z.string().trim().min(1, 'LinkedIn post URL is required.').max(2048),
});

const generatePdfRequestSchema = z.object({
  jobId: z.string().uuid('Invalid job identifier.'),
  settings: pdfSettingsInputSchema,
});

function sendJsonError(
  res: Response,
  code: ExtractionErrorCode,
  overrideMessage?: string,
  overrideGuidance?: string[]
): void {
  const descriptor = buildErrorDescriptor(code, overrideMessage, overrideGuidance);
  const payload: ApiErrorPayload = {
    error: {
      code: descriptor.code,
      message: descriptor.message,
      guidance: descriptor.guidance,
    },
  };
  res.status(descriptor.httpStatus).json(payload);
}

function readTokenFromRequest(req: Request): string {
  const headerToken = req.headers['x-job-token'];
  if (typeof headerToken === 'string' && headerToken.trim()) {
    return headerToken.trim();
  }
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice('Bearer '.length).trim();
  }
  const queryToken = req.query.token;
  if (typeof queryToken === 'string' && queryToken.trim()) {
    return queryToken.trim();
  }
  return '';
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function createPost2PdfApp(options: Post2PdfAppOptions = {}) {
  const config = options.config ?? defaultConfig;
  const app = express();
  const storage = new TemporaryStorageService(config.tempStoragePath);
  const cleanupScheduler = new CleanupScheduler(storage, config.cleanupIntervalMs);

  const extractRateLimiter = new SlidingWindowRateLimiter(
    config.rateLimitWindowMs,
    config.rateLimitMaxRequests
  );
  const pdfRateLimiter = new SlidingWindowRateLimiter(
    config.rateLimitWindowMs,
    config.rateLimitMaxRequests * 2
  );
  const concurrencyLimiter = new ConcurrencyLimiter(config.maxConcurrentJobs);

  if (options.startCleanupTimer !== false) {
    cleanupScheduler.start();
  }

  const extractionDeps: ExtractionDependencies = {
    fetchFn: options.fetchFn,
    lookupFn: options.lookupFn,
  };

  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // SEO: robots.txt and sitemap.xml
  app.get('/robots.txt', (req, res) => {
    const baseUrl = config.appUrl.replace(/\/+$/, '') || `${req.protocol}://${req.get('host')}`;
    res.type('text/plain').send(
      [
        'User-agent: *',
        'Allow: /',
        'Allow: /privacy',
        'Allow: /terms',
        'Disallow: /preview',
        'Disallow: /download',
        'Disallow: /api/',
        `Sitemap: ${baseUrl}/sitemap.xml`,
      ].join('\n')
    );
  });

  app.get('/sitemap.xml', (req, res) => {
    const baseUrl = config.appUrl.replace(/\/+$/, '') || `${req.protocol}://${req.get('host')}`;
    const pages = ['/', '/privacy', '/terms'];
    const urlsXml = pages
      .map(
        (route) =>
          `  <url>\n    <loc>${escapeXml(`${baseUrl}${route}`)}</loc>\n    <changefreq>weekly</changefreq>\n  </url>`
      )
      .join('\n');

    res
      .type('application/xml')
      .send(
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlsXml}\n</urlset>`
      );
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // POST /api/extract
  app.post('/api/extract', async (req, res) => {
    const clientIp = extractClientIp(req);
    const rate = extractRateLimiter.check(clientIp);
    res.setHeader('X-RateLimit-Limit', String(rate.limit));
    res.setHeader('X-RateLimit-Remaining', String(rate.remaining));
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSeconds));
      return sendJsonError(res, 'RATE_LIMIT_EXCEEDED');
    }

    const parsedBody = extractRequestSchema.safeParse(req.body);
    if (!parsedBody.success) {
      const msg = parsedBody.error.issues[0]?.message || 'Invalid request payload.';
      return sendJsonError(res, 'INVALID_URL', msg);
    }

    if (!concurrencyLimiter.tryAcquire()) {
      return sendJsonError(
        res,
        'RATE_LIMIT_EXCEEDED',
        'Processing capacity is temporarily busy. Please try again in a few seconds.'
      );
    }

    try {
      const rawPost = await extractLinkedInPost(parsedBody.data.url, config, extractionDeps);
      const imageBatch = await downloadAndProcessImages(
        rawPost.imageCandidates,
        config,
        extractionDeps
      );

      const readyCount = imageBatch.images.filter((i) => i.status === 'ready').length;
      const failedCount = imageBatch.images.filter((i) => i.status === 'failed').length;

      if (readyCount === 0) {
        if (imageBatch.totalDiscovered > 0 && failedCount > 0) {
          return sendJsonError(res, 'IMAGE_DOWNLOAD_FAILED');
        }
        return sendJsonError(res, 'NO_ACCESSIBLE_IMAGES');
      }

      const warnings: ExtractionWarning[] = [];
      if (failedCount > 0) {
        warnings.push({
          code: 'PARTIAL_EXTRACTION',
          message: `Post information was extracted, but ${failedCount} of ${imageBatch.images.length} images could not be retrieved.`,
        });
      }
      if (imageBatch.truncatedByCountLimit) {
        warnings.push({
          code: 'IMAGE_LIMIT_REACHED',
          message: `Only the first ${config.maxImagesPerPost} images were processed per configured safety limits.`,
        });
      }

      const storedInputs: Array<{ record: StoredImageRecord; buffer?: Buffer }> =
        imageBatch.images.map((item) => ({
          record: {
            id: item.id,
            order: item.order,
            mimeType: item.mimeType,
            originalFormat: item.originalFormat,
            pdfFormat: item.pdfFormat,
            width: item.width,
            height: item.height,
            sizeBytes: item.sizeBytes,
            status: item.status,
            errorReason: item.errorReason,
            previewUrl: null,
            alt: item.alt,
            filePath: null,
          },
          buffer: item.buffer,
        }));

      // Create job first so public preview URLs reference the assigned jobId cleanly
      const placeholderPost = {
        originalUrl: rawPost.originalUrl,
        normalizedUrl: rawPost.normalizedUrl,
        postIdentifier: rawPost.postIdentifier,
        sourceMethod: rawPost.sourceMethod,
        author: rawPost.author,
        publishedAt: rawPost.publishedAt,
        text: rawPost.text,
        images: [] as PublicImageAsset[],
        totalDiscoveredImages: imageBatch.totalDiscovered,
        failedImageCount: failedCount,
        warnings,
        extractedAt: new Date().toISOString(),
      };

      const created = await storage.createJob({
        post: placeholderPost,
        images: storedInputs,
        ttlMs: config.jobTtlMs,
      });

      const publicImages: PublicImageAsset[] = storedInputs.map(({ record }) => ({
        id: record.id,
        order: record.order,
        mimeType: record.mimeType,
        originalFormat: record.originalFormat,
        pdfFormat: record.pdfFormat,
        width: record.width,
        height: record.height,
        sizeBytes: record.sizeBytes,
        status: record.status,
        errorReason: record.errorReason,
        previewUrl:
          record.status === 'ready'
            ? `/api/jobs/${created.jobId}/images/${record.id}`
            : null,
        alt: record.alt,
      }));

      const finalPost = {
        ...placeholderPost,
        images: publicImages,
      };

      // Persist updated publicImages inside job record
      const jobRecord = await storage.getAuthorizedJob(created.jobId, created.jobToken);
      if (jobRecord) {
        jobRecord.post = finalPost;
        const fsPromises = await import('node:fs/promises');
        const { resolveSafeStoragePath } = await import('../lib/security/file-security.ts');
        const metaPath = resolveSafeStoragePath(config.tempStoragePath, created.jobId, 'job.json');
        await fsPromises.writeFile(metaPath, JSON.stringify(jobRecord, null, 2), 'utf8');
      }

      const responsePayload: ExtractApiResponse = {
        jobId: created.jobId,
        jobToken: created.jobToken,
        expiresAt: created.expiresAt,
        status: failedCount > 0 ? 'partially-extracted' : 'extracted',
        post: finalPost,
      };

      return res.status(200).json(responsePayload);
    } catch (err) {
      if (err instanceof ExtractionError) {
        return sendJsonError(res, err.code, err.message === err.code ? undefined : err.message);
      }
      return sendJsonError(res, 'INTERNAL_ERROR');
    } finally {
      concurrencyLimiter.release();
    }
  });

  // GET /api/jobs/:jobId/images/:imageId
  app.get('/api/jobs/:jobId/images/:imageId', async (req, res) => {
    const token = readTokenFromRequest(req);
    const { jobId, imageId } = req.params;
    if (!token || !jobId || !imageId) {
      return sendJsonError(res, 'EXPIRED_SESSION');
    }

    const asset = await storage.getImageAssetBuffer(jobId, imageId, token);
    if (!asset) {
      return sendJsonError(res, 'EXPIRED_SESSION');
    }

    res.setHeader('Content-Type', asset.mimeType);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Content-Length', String(asset.buffer.length));
    return res.status(200).send(asset.buffer);
  });

  // POST /api/generate-pdf
  app.post('/api/generate-pdf', async (req, res) => {
    const clientIp = extractClientIp(req);
    const rate = pdfRateLimiter.check(clientIp);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSeconds));
      return sendJsonError(res, 'RATE_LIMIT_EXCEEDED');
    }

    const token = readTokenFromRequest(req);
    const parsed = generatePdfRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return sendJsonError(res, 'PDF_GENERATION_FAILED', 'Invalid PDF configuration parameters.');
    }

    const { jobId, settings } = parsed.data;
    const job = await storage.getAuthorizedJob(jobId, token);
    if (!job) {
      return sendJsonError(res, 'EXPIRED_SESSION');
    }

    try {
      const readyImages = await storage.getReadyImagesForPdf(jobId, token);
      if (readyImages.length === 0) {
        return sendJsonError(res, 'NO_ACCESSIBLE_IMAGES');
      }

      const timeoutPromise = new Promise<never>((_, reject) => {
        const handle = setTimeout(() => reject(new Error('PDF_TIMEOUT')), config.pdfGenerationTimeoutMs);
        handle.unref();
      });

      const generated = await Promise.race([
        generatePostPdf(job.post, readyImages, settings, config.maxPdfSizeBytes),
        timeoutPromise,
      ]);

      const storedPdf = await storage.saveGeneratedPdf(jobId, token, generated.buffer, {
        filename: generated.filename,
        pageCount: generated.pageCount,
        sizeBytes: generated.sizeBytes,
      });

      if (!storedPdf) {
        return sendJsonError(res, 'EXPIRED_SESSION');
      }

      const payload: GeneratePdfResponse = {
        jobId,
        pdfId: storedPdf.pdfId,
        filename: storedPdf.filename,
        pageCount: storedPdf.pageCount,
        sizeBytes: storedPdf.sizeBytes,
        previewUrl: `/api/pdf/${storedPdf.pdfId}`,
        downloadUrl: `/api/pdf/${storedPdf.pdfId}?download=1`,
        generatedAt: storedPdf.generatedAt,
      };

      return res.status(200).json(payload);
    } catch (err) {
      if (err instanceof Error && err.message === 'PDF_TIMEOUT') {
        return sendJsonError(res, 'NETWORK_TIMEOUT', 'PDF generation timed out. Please try again.');
      }
      return sendJsonError(res, 'PDF_GENERATION_FAILED');
    }
  });

  // GET /api/pdf/:id
  app.get('/api/pdf/:id', async (req, res) => {
    const token = readTokenFromRequest(req);
    const pdfId = req.params.id;
    if (!token || !pdfId) {
      return sendJsonError(res, 'EXPIRED_SESSION');
    }

    const found = await storage.getAuthorizedPdfById(pdfId, token);
    if (!found) {
      return sendJsonError(res, 'EXPIRED_SESSION');
    }

    const isDownload = req.query.download === '1' || req.query.download === 'true';
    const disposition = isDownload ? 'attachment' : 'inline';

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `${disposition}; filename="${found.meta.filename}"`);
    res.setHeader('Content-Length', String(found.buffer.length));
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    return res.status(200).send(found.buffer);
  });

  // DELETE /api/cleanup/:id
  app.delete('/api/cleanup/:id', async (req, res) => {
    const token = readTokenFromRequest(req);
    const jobId = req.params.id;
    if (!token || !jobId) {
      return sendJsonError(res, 'EXPIRED_SESSION');
    }

    const deleted = await storage.deleteJob(jobId, token);
    if (!deleted) {
      return sendJsonError(res, 'EXPIRED_SESSION');
    }

    return res.status(200).json({ deleted: true, jobId });
  });

  // Return clean JSON 404 for unknown API paths
  app.use('/api', (_req, res) => {
    return sendJsonError(res, 'NOT_FOUND', 'Requested API endpoint does not exist.');
  });

  // Global error handler — never expose stack traces
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof SyntaxError && 'body' in err) {
      return sendJsonError(res, 'INVALID_URL', 'Malformed JSON request body.');
    }
    return sendJsonError(res, 'INTERNAL_ERROR');
  });

  return {
    app,
    storage,
    cleanupScheduler,
    extractRateLimiter,
    pdfRateLimiter,
  };
}
