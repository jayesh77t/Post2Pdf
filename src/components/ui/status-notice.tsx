import { AlertCircle, AlertTriangle, CheckCircle2 } from 'lucide-react';
import type * as React from 'react';
import { cn } from '../../lib/utils/cn.ts';

interface StatusNoticeProps {
  tone: 'error' | 'warning' | 'success';
  title: string;
  message: string;
  guidance?: string[];
  action?: React.ReactNode;
  className?: string;
}

export function StatusNotice({
  tone,
  title,
  message,
  guidance,
  action,
  className,
}: StatusNoticeProps) {
  const toneStyles = {
    error: 'border-red-200 bg-red-50/70 text-red-950',
    warning: 'border-amber-200 bg-amber-50/70 text-amber-950',
    success: 'border-emerald-200 bg-emerald-50/70 text-emerald-950',
  }[tone];

  const Icon =
    tone === 'error' ? AlertCircle : tone === 'warning' ? AlertTriangle : CheckCircle2;

  const iconColor =
    tone === 'error'
      ? 'text-[#DC3545]'
      : tone === 'warning'
        ? 'text-amber-700'
        : 'text-[#16A36A]';

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn('rounded-xl border p-5', toneStyles, className)}
    >
      <div className="flex items-start gap-3">
        <Icon className={cn('h-5 w-5 shrink-0 mt-0.5', iconColor)} aria-hidden="true" />
        <div className="min-w-0 flex-1 space-y-2">
          <p className="text-sm font-semibold">{title}</p>
          <p className="text-sm leading-relaxed opacity-90">{message}</p>
          {guidance && guidance.length > 0 ? (
            <div className="pt-2 border-t border-black/10">
              <p className="text-xs font-medium uppercase tracking-wider opacity-75 mb-1.5">
                Troubleshooting guidance
              </p>
              <ul className="space-y-1 text-xs leading-relaxed opacity-90 list-disc pl-4">
                {guidance.map((tip) => (
                  <li key={tip}>{tip}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {action ? <div className="pt-2">{action}</div> : null}
        </div>
      </div>
    </div>
  );
}
