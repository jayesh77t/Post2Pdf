import path from 'node:path';

export interface AppConfig {
  nodeEnv: string;
  port: number;
  appUrl: string;
  tempStoragePath: string;
  jobTtlMs: number;
  cleanupIntervalMs: number;
  maxImagesPerPost: number;
  maxImageSizeBytes: number;
  maxTotalImageSizeBytes: number;
  maxPdfSizeBytes: number;
  maxInputImagePixels: number;
  extractionTimeoutMs: number;
  imageDownloadTimeoutMs: number;
  pdfGenerationTimeoutMs: number;
  rateLimitWindowMs: number;
  rateLimitMaxRequests: number;
  maxConcurrentJobs: number;
  imageDownloadConcurrency: number;
  linkedinClientId: string;
  linkedinClientSecret: string;
  linkedinRedirectUri: string;
  linkedinAccessToken: string;
  redisUrl: string;
}

function parsePositiveInt(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function resolveServerPort(env: NodeJS.ProcessEnv): number {
  const explicitPort = parsePositiveInt(env.PORT, 0);
  const nginxPort = parsePositiveInt(env.NGINX_PORT, 0);
  const defaultAppPort = parsePositiveInt(env.DEFAULT_APP_PORT, 3000);

  if (explicitPort > 0 && explicitPort !== nginxPort) {
    return explicitPort;
  }
  return defaultAppPort;
}

export function loadAppConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const maxImageSizeMb = parsePositiveInt(env.MAX_IMAGE_SIZE_MB, 15);
  const maxTotalImageSizeMb = parsePositiveInt(env.MAX_TOTAL_IMAGE_SIZE_MB, 100);
  const maxPdfSizeMb = parsePositiveInt(env.MAX_PDF_SIZE_MB, 100);

  return {
    nodeEnv: env.NODE_ENV || 'development',
    port: resolveServerPort(env),
    appUrl: env.APP_URL || env.VITE_APP_URL || 'http://localhost:3000',
    tempStoragePath: path.resolve(env.TEMP_STORAGE_PATH || './tmp/post2pdf'),
    jobTtlMs: parsePositiveInt(env.JOB_TTL_MS, 30 * 60 * 1000),
    cleanupIntervalMs: parsePositiveInt(env.CLEANUP_INTERVAL_MS, 5 * 60 * 1000),
    maxImagesPerPost: parsePositiveInt(env.MAX_IMAGES_PER_POST, 20),
    maxImageSizeBytes: maxImageSizeMb * 1024 * 1024,
    maxTotalImageSizeBytes: maxTotalImageSizeMb * 1024 * 1024,
    maxPdfSizeBytes: maxPdfSizeMb * 1024 * 1024,
    maxInputImagePixels: parsePositiveInt(env.MAX_INPUT_IMAGE_PIXELS, 80_000_000),
    extractionTimeoutMs: parsePositiveInt(env.EXTRACTION_TIMEOUT_MS, 20_000),
    imageDownloadTimeoutMs: parsePositiveInt(env.IMAGE_DOWNLOAD_TIMEOUT_MS, 15_000),
    pdfGenerationTimeoutMs: parsePositiveInt(env.PDF_GENERATION_TIMEOUT_MS, 30_000),
    rateLimitWindowMs: parsePositiveInt(env.RATE_LIMIT_WINDOW_MS, 60_000),
    rateLimitMaxRequests: parsePositiveInt(env.RATE_LIMIT_MAX_REQUESTS, 10),
    maxConcurrentJobs: parsePositiveInt(env.MAX_CONCURRENT_JOBS, 10),
    imageDownloadConcurrency: parsePositiveInt(env.IMAGE_DOWNLOAD_CONCURRENCY, 3),
    linkedinClientId: env.LINKEDIN_CLIENT_ID || '',
    linkedinClientSecret: env.LINKEDIN_CLIENT_SECRET || '',
    linkedinRedirectUri: env.LINKEDIN_REDIRECT_URI || '',
    linkedinAccessToken: env.LINKEDIN_API_ACCESS_TOKEN || '',
    redisUrl: env.REDIS_URL || '',
  };
}

export const appConfig = loadAppConfig();
