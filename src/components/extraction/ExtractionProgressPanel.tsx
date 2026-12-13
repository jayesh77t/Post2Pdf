import { Check, Loader2 } from 'lucide-react';
import type { ConversionState } from '../../types/post.ts';
import { LoadingBar } from '../ui/loading-bar.tsx';

export function ExtractionProgressPanel({
  state,
  url,
}: {
  state: ConversionState;
  url: string;
}) {
  if (state !== 'validating' && state !== 'extracting') {
    return null;
  }

  const steps = [
    {
      id: 'validate',
      label: 'Validating LinkedIn URL format and domain safety',
      done: state === 'extracting',
      active: state === 'validating',
    },
    {
      id: 'fetch',
      label: 'Requesting permitted public post content',
      done: false,
      active: state === 'extracting',
    },
    {
      id: 'images',
      label: 'Normalizing accessible post text and ordered images',
      done: false,
      active: state === 'extracting',
    },
  ];

  return (
    <div
      role="status"
      aria-live="polite"
      className="mt-5 rounded-xl border border-zinc-200 bg-zinc-50/80 p-5"
    >
      <div className="flex items-center justify-between gap-4 pb-3 border-b border-zinc-200">
        <div className="flex shrink-0 items-center gap-2.5">
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-zinc-900" aria-hidden="true" />
          <p className="text-sm font-medium text-zinc-900">
            {state === 'validating' ? 'Validating post link' : 'Processing public post'}
          </p>
        </div>
        <span className="font-mono text-xs text-zinc-500 truncate max-w-[240px]">{url}</span>
      </div>

      <LoadingBar className="mt-3.5" />

      <ol className="mt-3.5 space-y-2.5">
        {steps.map((step, index) => (
          <li key={step.id} className="flex items-center gap-3 text-sm">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center font-mono text-xs tabular-nums">
              {step.done ? (
                <Check className="h-4 w-4 text-[#16A36A]" aria-hidden="true" />
              ) : step.active ? (
                <span className="animate-pulse font-semibold text-zinc-900">0{index + 1}</span>
              ) : (
                <span className="text-zinc-400">0{index + 1}</span>
              )}
            </span>
            <span className={step.active || step.done ? 'text-zinc-900' : 'text-zinc-500'}>
              {step.label}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
