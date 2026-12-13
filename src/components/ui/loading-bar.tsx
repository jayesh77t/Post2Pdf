import { cn } from '../../lib/utils/cn.ts';

/**
 * Decorative indeterminate progress bar. It is hidden from assistive technology,
 * so pair it with visible text that says what is loading.
 */
export function LoadingBar({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      data-testid="loading-bar"
      className={cn('relative h-1 w-full overflow-hidden rounded-full bg-zinc-200', className)}
    >
      <div className="absolute inset-y-0 left-0 w-[30%] animate-indeterminate rounded-full bg-zinc-900" />
    </div>
  );
}
