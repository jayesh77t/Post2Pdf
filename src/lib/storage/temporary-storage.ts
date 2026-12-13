import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { PdfCompatibleImageFormat, StoredImageRecord } from '../../types/image.ts';
import type { ExtractedPostData } from '../../types/post.ts';
import { resolveSafeStoragePath } from '../security/file-security.ts';

export interface StoredPdfMetadata {
  pdfId: string;
  filename: string;
  pageCount: number;
  sizeBytes: number;
  filePath: string;
  generatedAt: string;
}

export interface TemporaryJobRecord {
  jobId: string;
  ownershipTokenHash: string;
  post: ExtractedPostData;
  images: StoredImageRecord[];
  pdf: StoredPdfMetadata | null;
  createdAt: string;
  expiresAt: string;
}

export interface CreateJobInput {
  post: ExtractedPostData;
  images: Array<{
    record: StoredImageRecord;
    buffer?: Buffer;
  }>;
  ttlMs: number;
}

export interface CreateJobOutput {
  jobId: string;
  jobToken: string;
  expiresAt: string;
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function constantTimeTokenMatch(expectedHash: string, candidateToken: string): boolean {
  if (!candidateToken) return false;
  const candidateHash = hashToken(candidateToken);
  const a = Buffer.from(expectedHash, 'hex');
  const b = Buffer.from(candidateHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Ephemeral local storage abstraction backed by unguessable random job IDs,
 * SHA-256 ownership tokens, path-traversal guards, and automatic TTL expiry.
 * Designed behind clear async operations so multi-instance cloud deployments
 * can swap in object storage / Redis metadata without changing route handlers.
 */
export class TemporaryStorageService {
  private readonly baseDir: string;
  private readonly pdfToJobIndex = new Map<string, string>();

  constructor(baseDir: string) {
    this.baseDir = path.resolve(baseDir);
  }

  async ensureBaseDir(): Promise<void> {
    await fs.mkdir(this.baseDir, { recursive: true });
  }

  async createJob(input: CreateJobInput): Promise<CreateJobOutput> {
    await this.ensureBaseDir();

    const jobId = crypto.randomUUID();
    const jobToken = crypto.randomBytes(32).toString('base64url');
    const now = new Date();
    const expiresAt = new Date(now.getTime() + input.ttlMs).toISOString();

    const jobDir = resolveSafeStoragePath(this.baseDir, jobId);
    const imagesDir = resolveSafeStoragePath(jobDir, 'images');
    await fs.mkdir(imagesDir, { recursive: true });

    const storedImages: StoredImageRecord[] = [];
    for (const item of input.images) {
      let filePath: string | null = null;
      if (item.record.status === 'ready' && item.buffer) {
        const ext = item.record.pdfFormat === 'png' ? 'png' : 'jpg';
        filePath = resolveSafeStoragePath(imagesDir, `${item.record.id}.${ext}`);
        await fs.writeFile(filePath, item.buffer);
      }

      storedImages.push({
        ...item.record,
        filePath,
      });
    }

    const jobRecord: TemporaryJobRecord = {
      jobId,
      ownershipTokenHash: hashToken(jobToken),
      post: input.post,
      images: storedImages,
      pdf: null,
      createdAt: now.toISOString(),
      expiresAt,
    };

    const metaPath = resolveSafeStoragePath(jobDir, 'job.json');
    await fs.writeFile(metaPath, JSON.stringify(jobRecord, null, 2), 'utf8');

    return {
      jobId,
      jobToken,
      expiresAt,
    };
  }

  private async readJobRecordRaw(jobId: string): Promise<TemporaryJobRecord | null> {
    if (!/^[0-9a-f-]{36}$/i.test(jobId)) {
      return null;
    }

    try {
      const jobDir = resolveSafeStoragePath(this.baseDir, jobId);
      const metaPath = resolveSafeStoragePath(jobDir, 'job.json');
      const raw = await fs.readFile(metaPath, 'utf8');
      const parsed = JSON.parse(raw) as TemporaryJobRecord;

      if (Date.now() > new Date(parsed.expiresAt).getTime()) {
        await this.deleteJob(jobId);
        return null;
      }

      return parsed;
    } catch {
      return null;
    }
  }

  async getAuthorizedJob(jobId: string, token: string): Promise<TemporaryJobRecord | null> {
    const record = await this.readJobRecordRaw(jobId);
    if (!record) return null;
    if (!constantTimeTokenMatch(record.ownershipTokenHash, token)) {
      return null;
    }
    return record;
  }

  async getImageAssetBuffer(
    jobId: string,
    imageId: string,
    token: string
  ): Promise<{ buffer: Buffer; mimeType: string; pdfFormat: PdfCompatibleImageFormat } | null> {
    const job = await this.getAuthorizedJob(jobId, token);
    if (!job) return null;

    const image = job.images.find((img) => img.id === imageId && img.status === 'ready');
    if (!image || !image.filePath) return null;

    try {
      const safePath = resolveSafeStoragePath(this.baseDir, jobId, 'images', path.basename(image.filePath));
      const buffer = await fs.readFile(safePath);
      return {
        buffer,
        mimeType: image.mimeType,
        pdfFormat: image.pdfFormat,
      };
    } catch {
      return null;
    }
  }

  async getReadyImagesForPdf(
    jobId: string,
    token: string
  ): Promise<Array<{ id: string; order: number; pdfFormat: PdfCompatibleImageFormat; width: number; height: number; buffer: Buffer }>> {
    const job = await this.getAuthorizedJob(jobId, token);
    if (!job) return [];

    const out: Array<{
      id: string;
      order: number;
      pdfFormat: PdfCompatibleImageFormat;
      width: number;
      height: number;
      buffer: Buffer;
    }> = [];

    for (const img of job.images) {
      if (img.status !== 'ready' || !img.filePath) continue;
      const safePath = resolveSafeStoragePath(this.baseDir, jobId, 'images', path.basename(img.filePath));
      const buffer = await fs.readFile(safePath);
      out.push({
        id: img.id,
        order: img.order,
        pdfFormat: img.pdfFormat,
        width: img.width,
        height: img.height,
        buffer,
      });
    }

    return out;
  }

  async saveGeneratedPdf(
    jobId: string,
    token: string,
    pdfBuffer: Buffer,
    meta: { filename: string; pageCount: number; sizeBytes: number }
  ): Promise<StoredPdfMetadata | null> {
    const job = await this.getAuthorizedJob(jobId, token);
    if (!job) return null;

    const jobDir = resolveSafeStoragePath(this.baseDir, jobId);
    const pdfDir = resolveSafeStoragePath(jobDir, 'pdf');
    await fs.mkdir(pdfDir, { recursive: true });

    // Remove previous PDF for this job if user re-generated with updated settings
    if (job.pdf?.pdfId) {
      this.pdfToJobIndex.delete(job.pdf.pdfId);
      try {
        await fs.unlink(job.pdf.filePath);
      } catch {
        // Ignore missing previous file
      }
    }

    const pdfId = crypto.randomUUID();
    const pdfPath = resolveSafeStoragePath(pdfDir, `${pdfId}.pdf`);
    await fs.writeFile(pdfPath, pdfBuffer);

    const pdfMeta: StoredPdfMetadata = {
      pdfId,
      filename: meta.filename,
      pageCount: meta.pageCount,
      sizeBytes: meta.sizeBytes,
      filePath: pdfPath,
      generatedAt: new Date().toISOString(),
    };

    const updatedJob: TemporaryJobRecord = {
      ...job,
      pdf: pdfMeta,
    };

    const metaPath = resolveSafeStoragePath(jobDir, 'job.json');
    await fs.writeFile(metaPath, JSON.stringify(updatedJob, null, 2), 'utf8');
    this.pdfToJobIndex.set(pdfId, jobId);

    return pdfMeta;
  }

  async getAuthorizedPdfById(
    pdfId: string,
    token: string
  ): Promise<{ buffer: Buffer; meta: StoredPdfMetadata; jobId: string } | null> {
    if (!/^[0-9a-f-]{36}$/i.test(pdfId)) {
      return null;
    }

    let jobId = this.pdfToJobIndex.get(pdfId);
    if (!jobId) {
      jobId = (await this.findJobIdByPdfId(pdfId)) ?? undefined;
    }
    if (!jobId) return null;

    const job = await this.getAuthorizedJob(jobId, token);
    if (!job || !job.pdf || job.pdf.pdfId !== pdfId) {
      return null;
    }

    try {
      const safePath = resolveSafeStoragePath(this.baseDir, jobId, 'pdf', `${pdfId}.pdf`);
      const buffer = await fs.readFile(safePath);
      return {
        buffer,
        meta: job.pdf,
        jobId,
      };
    } catch {
      return null;
    }
  }

  private async findJobIdByPdfId(pdfId: string): Promise<string | null> {
    try {
      const entries = await fs.readdir(this.baseDir, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        const job = await this.readJobRecordRaw(entry.name);
        if (job?.pdf?.pdfId === pdfId) {
          this.pdfToJobIndex.set(pdfId, entry.name);
          return entry.name;
        }
      }
    } catch {
      return null;
    }
    return null;
  }

  async deleteJob(jobId: string, token?: string): Promise<boolean> {
    if (!/^[0-9a-f-]{36}$/i.test(jobId)) {
      return false;
    }

    if (token !== undefined) {
      const record = await this.readJobRecordRaw(jobId);
      if (!record) return false;
      if (!constantTimeTokenMatch(record.ownershipTokenHash, token)) {
        return false;
      }
      if (record.pdf?.pdfId) {
        this.pdfToJobIndex.delete(record.pdf.pdfId);
      }
    }

    try {
      const jobDir = resolveSafeStoragePath(this.baseDir, jobId);
      await fs.rm(jobDir, { recursive: true, force: true });
      return true;
    } catch {
      return false;
    }
  }

  async sweepExpiredJobs(nowMs: number = Date.now()): Promise<number> {
    let cleaned = 0;
    try {
      const entries = await fs.readdir(this.baseDir, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        const jobId = entry.name;
        const jobDir = resolveSafeStoragePath(this.baseDir, jobId);
        const metaPath = resolveSafeStoragePath(jobDir, 'job.json');
        try {
          const raw = await fs.readFile(metaPath, 'utf8');
          const parsed = JSON.parse(raw) as TemporaryJobRecord;
          if (nowMs > new Date(parsed.expiresAt).getTime()) {
            if (parsed.pdf?.pdfId) {
              this.pdfToJobIndex.delete(parsed.pdf.pdfId);
            }
            await fs.rm(jobDir, { recursive: true, force: true });
            cleaned += 1;
          }
        } catch {
          // Remove orphaned job folders lacking valid metadata
          await fs.rm(jobDir, { recursive: true, force: true });
          cleaned += 1;
        }
      }
    } catch {
      // Base dir may not exist yet
    }
    return cleaned;
  }
}
