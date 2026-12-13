import { Check } from 'lucide-react';
import * as React from 'react';
import { cn } from '../../lib/utils/cn.ts';

export interface CheckboxFieldProps {
  id: string;
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}

export function CheckboxField({
  id,
  label,
  description,
  checked,
  onChange,
  disabled = false,
}: CheckboxFieldProps) {
  return (
    <label
      htmlFor={id}
      className={cn(
        'flex items-start gap-3 rounded-lg border border-zinc-200 bg-white p-3.5 transition-colors duration-150 cursor-pointer select-none min-h-[44px]',
        checked ? 'border-zinc-900 bg-zinc-50/70' : 'hover:border-zinc-300',
        disabled && 'opacity-50 cursor-not-allowed'
      )}
    >
      <span className="relative flex h-5 w-5 shrink-0 items-center justify-center mt-0.5">
        <input
          id={id}
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
          className="peer sr-only"
        />
        <span
          aria-hidden="true"
          className={cn(
            'flex h-5 w-5 items-center justify-center rounded border transition-colors duration-150 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-zinc-900',
            checked
              ? 'border-zinc-900 bg-zinc-900 text-white'
              : 'border-zinc-300 bg-white text-transparent'
          )}
        >
          <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
        </span>
      </span>
      <span className="flex flex-col">
        <span className="text-sm font-medium text-zinc-900">{label}</span>
        {description ? (
          <span className="text-xs text-zinc-500 mt-0.5 leading-relaxed">{description}</span>
        ) : null}
      </span>
    </label>
  );
}
