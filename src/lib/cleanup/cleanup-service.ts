import type { TemporaryStorageService } from '../storage/temporary-storage.ts';

export class CleanupScheduler {
  private timer: NodeJS.Timeout | null = null;
  private readonly storage: TemporaryStorageService;
  private readonly intervalMs: number;

  constructor(storage: TemporaryStorageService, intervalMs: number) {
    this.storage = storage;
    this.intervalMs = intervalMs;
  }

  start(): void {
    if (this.timer) return;
    void this.storage.sweepExpiredJobs();
    this.timer = setInterval(() => {
      void this.storage.sweepExpiredJobs();
    }, this.intervalMs);
    this.timer.unref();
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}
